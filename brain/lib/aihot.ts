import { Agent, fetch as undiciFetch } from "undici";
import type { RawItem } from "@/lib/types";

/**
 * AIHOT 公开 API 接入（https://aihot.virxact.com/agent，OpenAPI: /openapi.yaml）
 * - OpenAPI 3.1，匿名只读，无需 token
 * - 必须用能识别自己的非浏览器 User-Agent；伪装 Chrome/Safari UA 会被判定为
 *   伪浏览器盗采指纹，可能被 444 静默断连（Node fetch 侧表现为 "fetch failed"，
 *   连 HTTP 状态码都拿不到）。
 * - 实测从 Vercel（美区）到 aihot.virxact.com 解析出的一批国内 IP 经常连接超时
 *   （ConnectTimeoutError，跨境网络链路问题，非我们代码可控）。这属于会反复出现、
 *   而不是一次性的失败，所以策略是"快速失败 + 客户端本地缓存上一次成功的真实数据"，
 *   而不是死等一个大概率不会成功的长超时。
 * - 关键坑：Node/undici 内部给"连接"阶段单独设了一个约 10s 的默认 connectTimeout，
 *   这个值不受我们外层 AbortController 的信号控制——外层 signal 只能打断整个请求的
 *   等待，打不断 undici 正在轮询 DNS 轮询解析出的多个 IP 的底层 connect 尝试。实测
 *   line 上失败请求全部卡在 "timeout: 10000ms" 才报错，跟我们自己设的超时值对不上，
 *   就是这个原因。要真正缩短连不上时的等待，必须用 undici 自己的 Agent 把
 *   connect.timeout 显式调小，而不是只加外层 AbortSignal。
 * - mode=all：全部 AI 动态（近 7 天、按 publishedAt 倒序、不含 arxiv、已过相关性筛选）
 * - take 上限 100；单次只取第一页，减少必需的往返次数（翻页需要顺序等待 ≥1s 间隔，
 *   在网络本就不稳定时只会放大失败概率、拖慢响应，性价比低）
 * - 单 IP 60 req/min，遇 429 退避
 */

type AihotItem = {
  id: string;
  title: string;
  title_en?: string | null;
  url: string;
  permalink: string;
  source: string;
  publishedAt?: string | null;
  summary?: string | null;
  category?: string | null;
  score?: number | null;
  selected?: boolean;
};

type AihotResponse = {
  count: number;
  hasNext: boolean;
  nextCursor?: string | null;
  items?: AihotItem[];
};

const AIHOT_BASE = "https://aihot.virxact.com/api/public/items";
/** 自报身份，遵循 AIHOT 契约：不伪装浏览器 UA */
const CLIENT_UA = "brain-personal-app/1.0 (+https://brain-six-omega.vercel.app)";
/** 连接阶段单独限时：真连得上时 AIHOT 本身几百毫秒内就有响应，4s 足够富余 */
const CONNECT_TIMEOUT_MS = 4000;
/** 整体请求限时（连接 + 读取响应体），比连接超时留一点余量兜住读取阶段 */
const REQUEST_TIMEOUT_MS = 6000;

/** 复用同一个 Agent：同一个热 Lambda 容器内的后续请求可以复用连接池 */
const aihotAgent = new Agent({ connect: { timeout: CONNECT_TIMEOUT_MS } });

/** category slug → 中文标签（对照 daily API section label） */
const categoryLabels: Record<string, string> = {
  "ai-models": "模型发布",
  "ai-products": "产品发布",
  industry: "行业动态",
  paper: "论文研究",
  tip: "技巧观点"
};

function toRawItem(item: AihotItem, index: number): RawItem {
  const tags = [item.category ? categoryLabels[item.category] ?? item.category : ""].filter(Boolean);

  return {
    id: item.id,
    source: "AI HOT",
    source_url: item.url || item.permalink,
    permalink: item.permalink,
    title: item.title,
    raw_summary: item.summary ?? item.title_en ?? "",
    author: item.source,
    published_at: item.publishedAt ?? undefined,
    aihot_rank: index + 1,
    aihot_score: typeof item.score === "number" ? item.score : undefined,
    aihot_selected: item.selected === true,
    raw_tags: tags,
    created_at: item.publishedAt ?? new Date().toISOString()
  };
}

async function fetchPage(): Promise<AihotResponse> {
  const url = new URL(AIHOT_BASE);
  url.searchParams.set("mode", "all");
  url.searchParams.set("take", "100");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await undiciFetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": CLIENT_UA
      },
      signal: controller.signal,
      dispatcher: aihotAgent
    });

    if (response.status === 429) {
      throw new Error("AIHOT rate limited (429)");
    }
    if (!response.ok) {
      throw new Error(`AIHOT request failed: ${response.status}`);
    }

    return (await response.json()) as AihotResponse;
  } catch (error) {
    // 附带真实底层原因（如 ConnectTimeoutError/ECONNRESET），方便在 vercel logs 里定位
    const cause = error instanceof Error && error.cause ? ` (cause: ${String(error.cause)})` : "";
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`AIHOT fetch error: ${message}${cause}`);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchAihotItems(): Promise<RawItem[]> {
  const payload = await fetchPage();
  const seen = new Set<string>();
  return (payload.items ?? [])
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .map(toRawItem);
}
