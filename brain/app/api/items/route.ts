import { NextResponse } from "next/server";
import { fetchAihotItems } from "@/lib/aihot";
import { rawItems } from "@/lib/storage";

// 内部改用 undici 自己的 fetch（为了自定义连接超时），绕开了 Next 的 fetch 缓存补丁，
// 必须显式声明动态路由，否则 Next 可能把这个 GET 当静态路由处理，拿到陈旧数据。
export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function GET() {
  try {
    const items = await fetchAihotItems();
    return NextResponse.json({ items, source: "aihot" });
  } catch (error) {
    console.error("[api/items] AIHOT fetch failed, falling back to mock:", error);
    return NextResponse.json(
      {
        items: rawItems,
        source: "mock",
        error: error instanceof Error ? error.message : "AIHOT request failed"
      },
      { status: 200 }
    );
  }
}
