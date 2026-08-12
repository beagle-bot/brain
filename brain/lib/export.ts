import type { IntentInput } from "@/lib/memory";
import type { MemoryCard, RawItem, Topic } from "@/lib/types";

export type ExportEntry = {
  memory: MemoryCard;
  intent: IntentInput;
  item?: RawItem;
  topics?: Topic[];
};

function starText(rating: number) {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

function asTimestamp(value: string) {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** 星级降序，同星级按收藏时间降序 */
export function sortForExport(entries: ExportEntry[]) {
  return [...entries].sort(
    (first, second) =>
      (second.intent.user_rating ?? 0) - (first.intent.user_rating ?? 0) ||
      asTimestamp(second.memory.created_at) - asTimestamp(first.memory.created_at)
  );
}

export function buildExportMarkdown(entries: ExportEntry[]): string {
  const sorted = sortForExport(entries);
  const today = new Date();
  const dateLabel = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const blocks = sorted.map((entry, index) => {
    const { memory, intent, item } = entry;
    const judgment = [intent.user_rating ? starText(intent.user_rating) : undefined, entry.topics?.map((topic) => topic.name).join("、"), intent.emotion]
      .filter(Boolean)
      .join(" · ");
    const lines = [`## ${index + 1}. ${memory.title}`, `- 我的判断：${judgment}`];
    if (intent.user_note) lines.push(`- 我的备注：${intent.user_note}`);
    const summary = item?.raw_summary ?? memory.core_insights[0];
    if (summary) lines.push(`- 摘要：${summary}`);
    const url = item?.source_url ?? memory.item_snapshot?.source_url;
    if (url) lines.push(`- 原文：${url}`);
    return lines.join("\n");
  });

  return [
    `# 我的素材包（${dateLabel} · ${sorted.length} 条）`,
    "",
    `> 以下内容是我人工筛选并标注过的素材。"我的备注"是我自己的判断，请优先参考。`,
    "",
    blocks.join("\n\n")
  ].join("\n");
}
