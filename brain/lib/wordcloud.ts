import { memoryTopicOptions, normalizeIntentInput, type IntentInput } from "@/lib/memory";
import type { BrainState, MemoryCard, MemoryTopic, RawItem, UserRating } from "@/lib/types";

export type WordEntry = {
  memory: MemoryCard;
  intent: IntentInput;
  item?: RawItem;
  legacyTopic?: MemoryTopic;
};

export type TopicCloud = {
  topic: MemoryTopic;
  entries: WordEntry[];
};

/** 从 state 派生每条收藏的展示用 intent（兼容旧字段），按主题分组供词云使用 */
export function buildWordEntries(state: BrainState, getItem: (itemId: string) => RawItem | undefined): WordEntry[] {
  return state.memories.map((memory) => {
    const intent = state.intents.find((candidate) => candidate.id === memory.intent_id || candidate.item_id === memory.item_id);
    return {
      memory,
      intent: normalizeIntentInput({
        topicIds: state.savedItemTopics.filter((relation) => relation.savedItemId === memory.id).map((relation) => relation.topicId),
        user_rating: intent?.user_rating ?? memory.user_rating,
        emotion: intent?.emotion ?? memory.emotion,
        user_note: intent?.user_note ?? memory.user_note
      }),
      legacyTopic: intent?.topic ?? memory.topic,
      item: getItem(memory.item_id)
    };
  });
}

function sortEntries(entries: WordEntry[]) {
  return [...entries].sort(
    (a, b) => (b.intent.user_rating ?? 0) - (a.intent.user_rating ?? 0) || new Date(b.memory.created_at).getTime() - new Date(a.memory.created_at).getTime()
  );
}

export function buildTopicClouds(entries: WordEntry[]): TopicCloud[] {
  return memoryTopicOptions
    .map((topic) => ({ topic, entries: sortEntries(entries.filter((entry) => entry.legacyTopic === topic)) }))
    .filter((cloud) => cloud.entries.length > 0);
}

export function wordLabel(entry: WordEntry) {
  return entry.intent.user_note?.trim() || entry.memory.title;
}

/** 用条目 id 派生稳定的小角度，词云有手写贴纸的自然感，同一条目每次渲染角度不变 */
export function stableTilt(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(hash) % 9) - 4) * 0.8;
}

/** 内容越多，单词字号整体收缩，避免几十条收藏时字都挤在一起看不清 */
export function densityScale(count: number) {
  return Math.max(0.42, Math.min(1, 10 / count));
}

const BASE_SIZE_REM: Record<UserRating, number> = {
  1: 0.85,
  2: 1,
  3: 1.2,
  4: 1.5,
  5: 1.85
};

export function wordFontSize(rating: UserRating, scale: number) {
  return `${(BASE_SIZE_REM[rating] * scale).toFixed(2)}rem`;
}

const COLOR_BY_RATING: Record<UserRating, string> = {
  1: "#a8a29e",
  2: "#8c8781",
  3: "#57534e",
  4: "#2b2825",
  5: "#141413"
};

export function wordColor(rating: UserRating) {
  return COLOR_BY_RATING[rating];
}
