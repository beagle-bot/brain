"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil, Star } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { MemoryIntentSheet } from "@/components/MemoryIntentSheet";
import { useBrain } from "@/components/BrainProvider";
import { memoryTopicOptions, normalizeIntentInput, type IntentInput } from "@/lib/memory";
import type { BrainState, MemoryCard, MemoryEmotion, MemoryIntent, MemoryTopic, RawItem, UserRating } from "@/lib/types";

type SavedView = "time" | "rating" | "topic";

type SavedEntry = {
  memory: MemoryCard;
  intent: IntentInput;
  item?: RawItem;
};

const viewLabels: Record<SavedView, string> = {
  time: "按时间",
  rating: "按有用性",
  topic: "按主题"
};

function asTimestamp(value: string) {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function formatSavedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知时间";
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function isTopic(value: unknown): value is MemoryTopic {
  return typeof value === "string" && memoryTopicOptions.includes(value as MemoryTopic);
}

function intentForMemory(state: BrainState, memory: MemoryCard): IntentInput {
  const intent = state.intents.find((candidate) => candidate.id === memory.intent_id || candidate.item_id === memory.item_id) as
    | Partial<MemoryIntent>
    | undefined;
  const legacyTopic = memory.related_topics?.find(isTopic) ?? memory.value_tags?.find(isTopic);
  const legacyEmotion = memory.emotion_tags?.find((tag): tag is MemoryEmotion => ["惊艳", "共鸣", "困惑", "怀疑"].includes(tag));

  return normalizeIntentInput({
    user_rating: intent?.user_rating ?? memory.user_rating,
    topic: intent?.topic ?? memory.topic ?? legacyTopic,
    emotion: intent?.emotion ?? memory.emotion ?? legacyEmotion,
    user_note: intent?.user_note ?? memory.user_note
  });
}

function byTimeDesc(first: SavedEntry, second: SavedEntry) {
  return asTimestamp(second.memory.created_at) - asTimestamp(first.memory.created_at);
}

function byRatingDesc(first: SavedEntry, second: SavedEntry) {
  return second.intent.user_rating - first.intent.user_rating || byTimeDesc(first, second);
}

function Stars({ rating }: { rating: UserRating }) {
  return (
    <span className="inline-flex items-center gap-px text-ink" aria-label={`${rating} 星`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} style={{ width: 12, height: 12 }} className={value <= rating ? "" : "text-line"} fill={value <= rating ? "currentColor" : "none"} aria-hidden="true" />
      ))}
    </span>
  );
}

function MemoryArticle({ entry, onEdit }: { entry: SavedEntry; onEdit: () => void }) {
  const { memory, intent, item } = entry;

  return (
    <article className="rounded-card border border-line bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-faint">
            <Stars rating={intent.user_rating} />
            <span className="text-muted">{intent.topic}</span>
            {intent.emotion ? <span>{intent.emotion}</span> : null}
            <span>{formatSavedDate(memory.created_at)}</span>
          </div>
          <h2 className="mt-2 font-serif text-base font-semibold leading-6 text-ink">{memory.title}</h2>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-card border border-line text-faint transition-colors hover:text-ink"
          aria-label="编辑收藏备注"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2.5 text-sm leading-6 text-muted">{intent.user_note || memory.why_i_saved_it}</p>

      {item?.source_url ? (
        <a href={item.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs text-faint transition-colors hover:text-ink">
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          打开原文
        </a>
      ) : null}
    </article>
  );
}

export default function SavedPage() {
  const { state, getItem, getScore, hydrated, rememberItem } = useBrain();
  const [view, setView] = useState<SavedView>("time");
  const [editingMemoryId, setEditingMemoryId] = useState<string | undefined>();
  const entries = useMemo<SavedEntry[]>(
    () =>
      state.memories.map((memory) => ({
        memory,
        intent: intentForMemory(state, memory),
        item: getItem(memory.item_id)
      })),
    [getItem, state]
  );
  const editingEntry = entries.find((entry) => entry.memory.id === editingMemoryId);
  const activeTopicCount = new Set(entries.map((entry) => entry.intent.topic)).size;

  const topicGroups = useMemo(
    () =>
      memoryTopicOptions
        .map((topic) => ({
          topic,
          entries: entries.filter((entry) => entry.intent.topic === topic).sort(byRatingDesc)
        }))
        .filter((group) => group.entries.length),
    [entries]
  );

  function confirmEdit(input: IntentInput) {
    if (!editingEntry) return;
    rememberItem(editingEntry.memory.item_id, input);
    setEditingMemoryId(undefined);
  }

  if (!hydrated) return null;

  if (!entries.length) {
    return (
      <EmptyState
        title="还没有记住内容"
        body="在首页右滑收藏后，会弹出轻量备注面板，确认后这里会保存你的星级、主题和备注。"
        action={
          <Link href="/" className="inline-flex h-10 items-center justify-center rounded-card bg-ink px-4 text-sm font-semibold text-paper">
            回到 Feed
          </Link>
        }
      />
    );
  }

  return (
    <>
      <div className="space-y-5">
        <section>
          <h2 className="font-serif text-xl font-semibold text-ink">收藏</h2>
          <p className="mt-1 text-sm text-muted">
            {entries.length} 条内容 · {activeTopicCount} 个主题
          </p>
          <div className="mt-4 flex gap-1 border-b border-line">
            {(Object.keys(viewLabels) as SavedView[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={`-mb-px border-b-2 px-3 pb-2.5 pt-1 text-sm transition-colors ${
                  view === key ? "border-ink font-semibold text-ink" : "border-transparent text-faint hover:text-muted"
                }`}
              >
                {viewLabels[key]}
              </button>
            ))}
          </div>
        </section>

        {view === "topic" ? (
          <div className="space-y-8">
            {topicGroups.map((group) => {
              const highValue = group.entries.filter((entry) => entry.intent.user_rating >= 4);
              return (
                <section key={group.topic}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-serif text-base font-semibold text-ink">{group.topic}</h3>
                    <p className="text-xs text-faint">
                      {group.entries.length} 条{highValue.length ? ` · ${highValue.length} 条高有用性` : ""}
                    </p>
                  </div>
                  {highValue.length ? (
                    <div className="mt-3 rounded-card border border-line bg-paper px-4 py-3">
                      <p className="text-xs font-semibold text-muted">高有用性</p>
                      <ul className="mt-2 space-y-1.5">
                        {highValue.map((entry) => (
                          <li key={entry.memory.id} className="flex items-center gap-2 text-sm text-ink">
                            <Stars rating={entry.intent.user_rating} />
                            <span className="truncate">{entry.memory.title}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="mt-3 space-y-3">
                    {group.entries.map((entry) => (
                      <MemoryArticle key={entry.memory.id} entry={entry} onEdit={() => setEditingMemoryId(entry.memory.id)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {[...entries].sort(view === "rating" ? byRatingDesc : byTimeDesc).map((entry) => (
              <MemoryArticle key={entry.memory.id} entry={entry} onEdit={() => setEditingMemoryId(entry.memory.id)} />
            ))}
          </div>
        )}
      </div>

      <MemoryIntentSheet
        mode="edit"
        item={editingEntry?.item}
        score={editingEntry?.item ? getScore(editingEntry.item.id) : undefined}
        initialInput={editingEntry?.intent}
        onClose={() => setEditingMemoryId(undefined)}
        onConfirm={confirmEdit}
      />
    </>
  );
}
