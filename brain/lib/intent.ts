import type { MemoryEmotion, UserRating } from "./types.ts";

export type IntentInput = {
  user_rating?: UserRating;
  topicIds: string[];
  emotion?: MemoryEmotion;
  user_note?: string;
};

const emotions: MemoryEmotion[] = ["惊艳", "共鸣", "困惑", "怀疑"];

function isUserRating(value: unknown): value is UserRating {
  return typeof value === "number" && [1, 2, 3, 4, 5].includes(value);
}

function isMemoryEmotion(value: unknown): value is MemoryEmotion {
  return typeof value === "string" && emotions.includes(value as MemoryEmotion);
}

export function normalizeIntentInput(input?: Partial<IntentInput> | null): IntentInput {
  const topicIds = Array.from(new Set((input?.topicIds ?? []).filter((value): value is string => typeof value === "string" && Boolean(value))));
  const normalized: IntentInput = { topicIds };
  if (isUserRating(input?.user_rating)) normalized.user_rating = input.user_rating;
  if (isMemoryEmotion(input?.emotion)) normalized.emotion = input.emotion;
  const note = input?.user_note?.trim();
  if (note) normalized.user_note = note;
  return normalized;
}
