import mockItems from "@/data/mock-aihot-items.json";
import { defaultProfile } from "@/lib/profile";
import { CURRENT_SCHEMA_VERSION, parseStoredBrainState, persistMigratedState } from "@/lib/state-migration";
import type { BrainState, RawItem } from "@/lib/types";

export const rawItems = mockItems as RawItem[];

const STORAGE_KEY = "brain-v0.1-state";

export function createInitialState(): BrainState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: defaultProfile,
    decisions: [],
    intents: [],
    memories: [],
    manuals: [],
    topics: [],
    topicRecords: [],
    savedItemTopics: []
  };
}

export function loadBrainState(): { state: BrainState; migrationError?: string } {
  const initialState = createInitialState();
  if (typeof window === "undefined") return { state: initialState };

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return { state: initialState };

  const result = parseStoredBrainState(raw, initialState);
  if (!result.migrationError) {
    result.migrationError = persistMigratedState(window.localStorage, STORAGE_KEY, raw, result.state);
  }
  return result;
}

export function saveBrainState(state: BrainState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearBrainState() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

const FEED_CACHE_KEY = "brain-v0.1-feed-cache";
/** 缓存的真实数据在这个时长内都当作"仍然可信"，跨会话兜底用，避免网络一抖就掉回静态 demo */
const FEED_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

type FeedCache = {
  items: RawItem[];
  fetchedAt: string;
};

/**
 * 跨会话缓存最近一次真实拉取成功的 AIHOT 数据。
 * 线上到 AIHOT 的跨境连接经常性超时失败，属于会反复出现的网络问题而非偶发；
 * 与其每次失败都回退到几条写死的 demo 数据，不如优先复用"上一次真实成功"的数据。
 */
export function saveFeedCache(items: RawItem[]) {
  if (typeof window === "undefined" || !items.length) return;
  const cache: FeedCache = { items, fetchedAt: new Date().toISOString() };
  window.localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(cache));
}

export function loadFeedCache(): FeedCache | undefined {
  if (typeof window === "undefined") return undefined;
  const raw = window.localStorage.getItem(FEED_CACHE_KEY);
  if (!raw) return undefined;

  try {
    const parsed = JSON.parse(raw) as FeedCache;
    if (!parsed.items?.length || !parsed.fetchedAt) return undefined;
    const age = Date.now() - new Date(parsed.fetchedAt).getTime();
    if (Number.isNaN(age) || age > FEED_CACHE_MAX_AGE_MS) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}
