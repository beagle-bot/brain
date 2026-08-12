import { normalizeTopicName } from "./topics.ts";
import type { BrainState, SavedItemTopic, Topic } from "./types.ts";

export const CURRENT_SCHEMA_VERSION = 2;

const LEGACY_TOPIC_NAMES: Record<string, string> = {
  审美风格: "设计风格",
  增长方式: "用户增长",
  趋势信号: "行业趋势",
  技术突破: "Model",
  交互范式: "Harness",
  工作流改造: "Vibecoding 技巧",
  "Vibe Coding": "Vibecoding 技巧"
};

function stableTopicId(normalizedName: string) {
  let hash = 2166136261;
  for (const character of normalizedName) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return `topic-${(hash >>> 0).toString(36)}`;
}

function topicFromName(name: string, createdAt: string): Topic {
  const cleanName = (LEGACY_TOPIC_NAMES[name] ?? name).normalize("NFKC").trim();
  const normalizedName = normalizeTopicName(cleanName);
  return {
    id: stableTopicId(normalizedName),
    name: cleanName,
    normalizedName,
    keywords: [],
    createdAt,
    updatedAt: createdAt
  };
}

export function migrateState(input: Partial<BrainState>, initialState: BrainState): BrainState {
  const state: BrainState = {
    ...initialState,
    ...input,
    profile: { ...initialState.profile, ...input.profile },
    schemaVersion: CURRENT_SCHEMA_VERSION,
    topicRecords: [...(input.topicRecords ?? [])],
    savedItemTopics: [...(input.savedItemTopics ?? [])]
  };

  if ((input.schemaVersion ?? 0) >= CURRENT_SCHEMA_VERSION) return state;

  const topicsByName = new Map(state.topicRecords.map((topic) => [topic.normalizedName, topic]));
  const relations = new Map(state.savedItemTopics.map((relation) => [`${relation.savedItemId}:${relation.topicId}`, relation]));

  for (const memory of state.memories) {
    const intent = state.intents.find((candidate) => candidate.id === memory.intent_id || candidate.item_id === memory.item_id);
    const legacyName = memory.topic ?? intent?.topic;
    if (!legacyName) continue;

    const candidate = topicFromName(legacyName, memory.created_at);
    const topic = topicsByName.get(candidate.normalizedName) ?? candidate;
    topicsByName.set(topic.normalizedName, topic);
    const relation: SavedItemTopic = {
      savedItemId: memory.id,
      topicId: topic.id,
      source: "user",
      createdAt: memory.created_at
    };
    relations.set(`${relation.savedItemId}:${relation.topicId}`, relation);
  }

  return {
    ...state,
    topicRecords: Array.from(topicsByName.values()),
    savedItemTopics: Array.from(relations.values())
  };
}

export function parseStoredBrainState(raw: string, initialState: BrainState): { state: BrainState; migrationError?: string } {
  try {
    return { state: migrateState(JSON.parse(raw) as Partial<BrainState>, initialState) };
  } catch {
    return { state: initialState, migrationError: "无法读取原有收藏数据。原始数据仍保留在浏览器中，请重新读取或导出后恢复。" };
  }
}

export function persistMigratedState(
  storage: Pick<Storage, "setItem">,
  key: string,
  originalRaw: string,
  state: BrainState
) {
  const migratedRaw = JSON.stringify(state);
  if (migratedRaw === originalRaw) return undefined;
  try {
    storage.setItem(key, migratedRaw);
    return undefined;
  } catch {
    return "无法保存迁移后的收藏数据。原始数据仍保留在浏览器中，请释放存储空间后重新读取。";
  }
}
