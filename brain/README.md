# brain

brain 是一个移动端优先的个人信息筛选与认知沉淀工具。真实持续消费 AI HOT 公开 API，用浏览器 localStorage 保存“我为什么想记住它”，并允许一条收藏关联零个、一个或多个主题。

```text
AI HOT 公开 API
→ 移动端滑动 Feed（右滑记住 / 左滑略过）
→ 可选收藏 Sheet（备注 · 多主题 · 星级 · 情绪）
→ Saved（多主题 AND / OR 筛选 + 素材包导出）
→ 词云（每个主题一张独立词云，词 = 备注，点词看原文）
```

## Tech Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- PWA manifest
- localStorage 本地状态（零后端依赖）

## Local Run

```bash
cd brain
corepack enable
pnpm install
pnpm dev
```

Open `http://localhost:3000` on desktop or iPhone Safari.

## Environment Variables

Copy `.env.example` to `.env.local`.

```env
BRAIN_ACCESS_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

- `BRAIN_ACCESS_KEY`：全站访问口令。未配置时不拦截（本地开发便利）；线上部署必须配置，否则 `middleware.ts` 不会拦截任何访问。
- Supabase 三项目前未接入 UI，留作未来持久化扩展。

## AI HOT Data

服务端 `app/api/items/route.ts` 代理请求 AI HOT 公开 API（`lib/aihot.ts`）：

```text
https://aihot.virxact.com/api/public/items?mode=all&take=100
```

- 全量模式，取第一页 100 条，按 `publishedAt` 降序，不使用 Next fetch 缓存补丁（改用 undici 自定义连接超时后已绕开它，路由显式声明 `dynamic = "force-dynamic"` 保证每次都是新请求）。
- 用自报身份的 User-Agent（非浏览器 UA），符合 AIHOT 契约；伪装浏览器 UA 会被判定为盗采指纹，可能被静默断连。
- 实测从 Vercel（美区）到 aihot.virxact.com 经常出现跨境连接超时（`ConnectTimeoutError`），是会反复出现的网络链路问题，不是偶发抖动。关键坑：Node/undici 给"连接"阶段单独有一个约 10 秒的默认超时，普通的外层 `AbortController` 打不断它；`lib/aihot.ts` 改用 undici 自己的 `Agent` 把 `connect.timeout` 显式调到 4 秒，连不上时能快得多地放弃重试。
- 客户端（`components/BrainProvider.tsx`）挂载后立刻用本机 localStorage 里"上一次真实拉取成功"的数据同步渲染（`brain-v0.1-feed-cache`，24 小时内有效），不等网络请求；实时数据到了再无感替换，从未成功过时才展示 `data/mock-aihot-items.json` 的示例内容。Feed 顶部会区分提示"用的是缓存"还是"用的是示例"。失败原因会打到 `vercel logs` 方便排查。
- 收藏时把条目完整快照写入 localStorage，源站下架后 Saved/词云仍可用。

## Pages

- `/`：Feed，滑动信息流。
- `/saved`：收藏，支持多主题筛选、`同时满足 / 满足任一`切换、编辑主题关系和勾选导出 Markdown 素材包。筛选通过重复的 `topic` 参数和可选的 `mode=or` 参数保存在 URL 中。
- `/graph`：词云总览，9 个固定主题各一张紧凑卡片，只露出少量预览词（字号统一收小，不随收藏量爆炸），点整张卡片进入该主题。
- `/graph/[topic]`：单主题全屏词云，黄底白字，词 = 收藏时写的备注（没写备注兜底用标题），字号随有用性星级变化 + 随词数自动收缩，支持拖拽平移和双指/滚轮缩放，点词看原始收藏详情。
- `/profile`：我的画像，用于本地相关性计算和主题预判，不调用任何 AI。
- `/unlock`：访问口令页。

## 去 AI 依赖原则

全项目不调用任何 LLM API。相关性评分（`lib/scoring.ts`）、主题/情绪预判（`lib/memory.ts`）、词云布局、素材导出全部是确定性本地计算。

## 本地数据迁移

当前状态 schema version 为 2。首次读取旧版单主题收藏时，客户端会按 NFKC、首尾空格和大小写不敏感规则创建唯一主题，并建立收藏—主题关系。迁移可重复执行；解析或迁移失败时不会覆盖原始 localStorage 数据，页面会提供重新读取入口。

## Vercel Deploy

1. Push this `brain/` project to GitHub.
2. Import it in Vercel，或使用已链接的项目（`vercel link`）。
3. 配置环境变量 `BRAIN_ACCESS_KEY`（必须，否则站点对外公开无门禁）。
4. Deploy：`vercel --prod`。
