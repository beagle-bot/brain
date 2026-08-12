import type { SavedItemTopic, Topic, TopicFilterMode } from "./types.ts";

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function normalizeTopicName(name: string) {
  return name.normalize("NFKC").trim().toLocaleLowerCase();
}

export function upsertTopic(topics: Topic[], name: string, timestamp = new Date().toISOString()) {
  const normalizedName = normalizeTopicName(name);
  if (!normalizedName) return { topics, topic: undefined };

  const existing = topics.find((topic) => topic.normalizedName === normalizedName);
  if (existing) return { topics, topic: existing };

  const cleanName = name.normalize("NFKC").trim();
  const topic: Topic = {
    id: `topic-${crypto.randomUUID()}`,
    name: cleanName,
    normalizedName,
    keywords: [],
    createdAt: timestamp,
    updatedAt: timestamp
  };
  return { topics: [...topics, topic], topic };
}

export function replaceSavedItemTopics(
  relations: SavedItemTopic[],
  savedItemId: string,
  topicIds: string[],
  timestamp = new Date().toISOString()
) {
  const untouched = relations.filter((relation) => relation.savedItemId !== savedItemId);
  const replacements = unique(topicIds).map<SavedItemTopic>((topicId) => ({
    savedItemId,
    topicId,
    source: "user",
    createdAt: timestamp
  }));
  return [...untouched, ...replacements];
}

export function sortTopicsForPicker(topics: Topic[], relations: SavedItemTopic[], selectedTopicIds: string[]) {
  const selected = new Set(selectedTopicIds);
  const usage = new Map<string, { count: number; lastUsed: number }>();
  for (const relation of relations) {
    const current = usage.get(relation.topicId) ?? { count: 0, lastUsed: 0 };
    usage.set(relation.topicId, {
      count: current.count + 1,
      lastUsed: Math.max(current.lastUsed, new Date(relation.createdAt).getTime() || 0)
    });
  }
  return [...topics].sort((first, second) => {
    const selectedDifference = Number(selected.has(second.id)) - Number(selected.has(first.id));
    if (selectedDifference) return selectedDifference;
    const firstUsage = usage.get(first.id) ?? { count: 0, lastUsed: 0 };
    const secondUsage = usage.get(second.id) ?? { count: 0, lastUsed: 0 };
    return secondUsage.lastUsed - firstUsage.lastUsed || secondUsage.count - firstUsage.count || first.createdAt.localeCompare(second.createdAt);
  });
}

export function filterSavedItemIds(
  savedItemIds: string[],
  relations: SavedItemTopic[],
  selectedTopicIds: string[],
  mode: TopicFilterMode
) {
  const selected = unique(selectedTopicIds);
  if (!selected.length) return savedItemIds;

  return savedItemIds.filter((savedItemId) => {
    const itemTopics = new Set(relations.filter((relation) => relation.savedItemId === savedItemId).map((relation) => relation.topicId));
    return mode === "or" ? selected.some((topicId) => itemTopics.has(topicId)) : selected.every((topicId) => itemTopics.has(topicId));
  });
}

export function parseTopicFilter(params: URLSearchParams, validTopicIds: Set<string>) {
  return {
    topicIds: unique(params.getAll("topic")).filter((topicId) => validTopicIds.has(topicId)),
    mode: params.get("mode") === "or" ? ("or" as const) : ("and" as const)
  };
}

export function buildTopicFilterQuery(topicIds: string[], mode: TopicFilterMode) {
  const params = new URLSearchParams();
  unique(topicIds).forEach((topicId) => params.append("topic", topicId));
  if (mode === "or") params.set("mode", "or");
  return params.toString();
}
