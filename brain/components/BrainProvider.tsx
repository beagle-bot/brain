"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createMemoryCard, createMemoryIntent, createMemoryManual, guessMemoryIntent, type IntentInput, upsertTopicPages } from "@/lib/memory";
import { scoreItem } from "@/lib/scoring";
import { clearBrainState, createInitialState, loadBrainState, loadFeedCache, rawItems, saveBrainState, saveFeedCache } from "@/lib/storage";
import type { BrainState, Decision, ItemScore, RawItem, UserProfile } from "@/lib/types";
import type { Topic } from "@/lib/types";
import { replaceSavedItemTopics, upsertTopic } from "@/lib/topics";
import { makeId, nowIso } from "@/lib/utils";

/** "cached" = 本次拉取实时失败，改用本机上一次真实成功的数据（不是写死的 demo） */
type FeedSource = "aihot" | "cached" | "mock" | "loading";

type BrainContextValue = {
  state: BrainState;
  hydrated: boolean;
  items: RawItem[];
  scores: ItemScore[];
  feedItems: RawItem[];
  feedSource: FeedSource;
  feedCachedAt?: string;
  storageError?: string;
  saveProfile: (profile: UserProfile) => void;
  createTopic: (name: string) => Topic | undefined;
  topicsForSavedItem: (savedItemId: string) => Topic[];
  retryStorageLoad: () => void;
  rememberItem: (itemId: string, intent?: IntentInput) => void;
  skipItem: (itemId: string) => void;
  resetDemo: () => void;
  getItem: (itemId: string) => RawItem | undefined;
  getScore: (itemId: string) => ItemScore | undefined;
};

const BrainContext = createContext<BrainContextValue | null>(null);

function upsertDecision(decisions: Decision[], decision: Decision) {
  return [...decisions.filter((item) => item.item_id !== decision.item_id), decision];
}

function itemTime(item: RawItem) {
  const date = new Date(item.published_at ?? item.created_at);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

/** 客户端自己也兜个超时：万一路由本身挂住，也不能让用户一直卡在加载态 */
const CLIENT_FETCH_TIMEOUT_MS = 8000;

async function fetchLiveItems(): Promise<{ items: RawItem[]; source: "aihot" | "mock" }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CLIENT_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch("/api/items", { signal: controller.signal });
    if (!response.ok) throw new Error(`/api/items ${response.status}`);
    const payload = (await response.json()) as { items?: RawItem[]; source?: string };
    if (!payload.items?.length) throw new Error("/api/items returned no items");
    return { items: payload.items, source: payload.source === "aihot" ? "aihot" : "mock" };
  } finally {
    clearTimeout(timeout);
  }
}

export function BrainProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<BrainState>(() => createInitialState());
  const [items, setItems] = useState<RawItem[]>([]);
  const [feedSource, setFeedSource] = useState<FeedSource>("loading");
  const [feedCachedAt, setFeedCachedAt] = useState<string | undefined>();
  const [storageError, setStorageError] = useState<string | undefined>();
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef(state);

  function applyLoadedState() {
    const result = loadBrainState();
    stateRef.current = result.state;
    setState(result.state);
    setStorageError(result.migrationError);
  }

  useEffect(() => {
    applyLoadedState();
    setHydrated(true);

    // 先用本机已有的数据（上一次真实成功的缓存，没有就用示例）立刻渲染出东西，
    // 不让用户对着空白/转圈等一次跨境请求——这个请求经常要好几秒才有结果。
    // 实时数据到了再无感替换，不阻塞首次渲染。
    const cached = loadFeedCache();
    if (cached) {
      setItems(cached.items);
      setFeedSource("cached");
      setFeedCachedAt(cached.fetchedAt);
    } else {
      setItems(rawItems);
      setFeedSource("mock");
    }

    fetchLiveItems()
      .then((result) => {
        if (result.source === "aihot") {
          saveFeedCache(result.items);
          setItems(result.items);
          setFeedSource("aihot");
        }
        // 实时拉取失败：已经在展示缓存/示例数据了，维持现状即可
      })
      .catch(() => {
        // 已经在展示缓存/示例数据了，静默失败即可
      });
  }, []);

  const scores = useMemo(() => items.map((item) => scoreItem(item, state.profile)), [items, state.profile]);

  const decisionMap = useMemo(() => new Map(state.decisions.map((decision) => [decision.item_id, decision])), [state.decisions]);

  const feedItems = useMemo(() => {
    return [...items]
      .filter((item) => !decisionMap.get(item.id))
      .sort((first, second) => itemTime(second) - itemTime(first));
  }, [decisionMap, items]);

  function commit(nextState: BrainState) {
    stateRef.current = nextState;
    setState(nextState);
    saveBrainState(nextState);
  }

  function saveProfile(profile: UserProfile) {
    commit({ ...stateRef.current, profile });
  }

  function createTopic(name: string) {
    const current = stateRef.current;
    const result = upsertTopic(current.topicRecords, name);
    if (!result.topic) return undefined;
    if (result.topics !== current.topicRecords) commit({ ...current, topicRecords: result.topics });
    return result.topic;
  }

  function topicsForSavedItem(savedItemId: string) {
    const topicIds = new Set(state.savedItemTopics.filter((relation) => relation.savedItemId === savedItemId).map((relation) => relation.topicId));
    return state.topicRecords.filter((topic) => topicIds.has(topic.id));
  }

  function rememberItem(itemId: string, input?: IntentInput) {
    const current = stateRef.current;
    const item = getItem(itemId);
    if (!item) return;

    const score = scoreItem(item, current.profile);
    const existingDecision = current.decisions.find((decision) => decision.item_id === itemId);
    const wasRemembered = existingDecision?.decision === "remembered";
    const decision: Decision = {
      id: existingDecision?.id ?? makeId("decision"),
      item_id: itemId,
      profile_id: current.profile.id,
      decision: "remembered",
      created_at: wasRemembered && existingDecision ? existingDecision.created_at : nowIso()
    };
    const guess = guessMemoryIntent(item, score, current.profile);
    const intentInput = input ?? guess;
    const intent = createMemoryIntent(item, decision.id, intentInput, guess.ai_guess_reason);
    const existingIntent = current.intents.find((candidate) => candidate.item_id === itemId);
    const existingMemory = current.memories.find((candidate) => candidate.item_id === itemId);
    if (existingIntent) {
      intent.id = existingIntent.id;
      intent.created_at = existingIntent.created_at;
    }
    const memory = createMemoryCard(item, score, current.profile, intent);
    if (existingMemory) {
      memory.id = existingMemory.id;
      memory.created_at = existingMemory.created_at;
    }
    intent.memory_id = memory.id;
    const manual = createMemoryManual(memory, item, score);

    const oldMemoryIds = current.memories.filter((candidate) => candidate.item_id === itemId).map((candidate) => candidate.id);
    const memoriesWithoutOld = current.memories.filter((candidate) => candidate.item_id !== itemId);
    const newMemories = [...memoriesWithoutOld, memory];
    const manualsWithoutOld = current.manuals.filter((candidate) => !oldMemoryIds.includes(candidate.memory_id));
    const topicsWithoutOldMemory = current.topics.map((topic) => ({
      ...topic,
      supporting_memory_ids: topic.supporting_memory_ids.filter((memoryId) => !oldMemoryIds.includes(memoryId))
    }));
    const nextState: BrainState = {
      ...current,
      decisions: upsertDecision(current.decisions, decision),
      intents: [...current.intents.filter((candidate) => candidate.item_id !== itemId), intent],
      memories: newMemories,
      manuals: [...manualsWithoutOld, manual],
      topics: upsertTopicPages(topicsWithoutOldMemory, newMemories, memory),
      savedItemTopics: replaceSavedItemTopics(current.savedItemTopics, memory.id, intentInput.topicIds)
    };

    commit(nextState);
  }

  function skipItem(itemId: string) {
    const existingDecision = state.decisions.find((decision) => decision.item_id === itemId);
    const decision: Decision = {
      id: existingDecision?.id ?? makeId("decision"),
      item_id: itemId,
      profile_id: state.profile.id,
      decision: "skipped",
      created_at: existingDecision?.created_at ?? nowIso()
    };

    commit({
      ...state,
      decisions: upsertDecision(state.decisions, decision)
    });
  }

  function resetDemo() {
    const nextState = createInitialState();
    clearBrainState();
    commit(nextState);
  }

  function getItem(itemId: string) {
    // 优先在线数据，其次收藏时的快照（源站下架后 Saved/Graph 仍可用），最后 mock
    return (
      items.find((item) => item.id === itemId) ??
      state.memories.find((memory) => memory.item_id === itemId)?.item_snapshot ??
      rawItems.find((item) => item.id === itemId)
    );
  }

  function getScore(itemId: string) {
    const found = scores.find((score) => score.item_id === itemId);
    if (found) return found;
    const item = getItem(itemId);
    return item ? scoreItem(item, state.profile) : undefined;
  }

  const value = useMemo<BrainContextValue>(
    () => ({
      state,
      hydrated,
      items,
      scores,
      feedItems,
      feedSource,
      feedCachedAt,
      storageError,
      saveProfile,
      createTopic,
      topicsForSavedItem,
      retryStorageLoad: applyLoadedState,
      rememberItem,
      skipItem,
      resetDemo,
      getItem,
      getScore
    }),
    [state, hydrated, items, scores, feedItems, feedSource, feedCachedAt, storageError]
  );

  return <BrainContext.Provider value={value}>{children}</BrainContext.Provider>;
}

export function useBrain() {
  const context = useContext(BrainContext);
  if (!context) throw new Error("useBrain must be used within BrainProvider");
  return context;
}
