"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, PackageOpen, Pencil, Star, X } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { MemoryIntentSheet } from "@/components/MemoryIntentSheet";
import { useBrain } from "@/components/BrainProvider";
import { buildExportMarkdown, type ExportEntry } from "@/lib/export";
import { memoryTopicOptions, migrateTopic, normalizeIntentInput, type IntentInput } from "@/lib/memory";
import type { BrainState, MemoryCard, MemoryEmotion, MemoryIntent, RawItem, UserRating } from "@/lib/types";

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

function intentForMemory(state: BrainState, memory: MemoryCard): IntentInput {
  const intent = state.intents.find((candidate) => candidate.id === memory.intent_id || candidate.item_id === memory.item_id) as
    | Partial<MemoryIntent>
    | undefined;
  const legacyTopic = memory.related_topics?.map(migrateTopic).find(Boolean) ?? memory.value_tags?.map(migrateTopic).find(Boolean);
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

function MemoryArticle({
  entry,
  onEdit,
  selectMode,
  selected,
  onToggleSelect
}: {
  entry: SavedEntry;
  onEdit: () => void;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
}) {
  const { memory, intent, item } = entry;

  return (
    <article
      className={`rounded-card border bg-card p-5 shadow-card transition-colors ${selectMode ? "cursor-pointer" : ""} ${
        selectMode && selected ? "border-ink" : "border-line"
      }`}
      onClick={selectMode ? onToggleSelect : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-faint">
            {selectMode ? (
              <span
                className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border ${
                  selected ? "border-ink bg-ink text-paper" : "border-line bg-card"
                }`}
                aria-hidden="true"
              >
                {selected ? <Check style={{ width: 11, height: 11 }} /> : null}
              </span>
            ) : null}
            <Stars rating={intent.user_rating} />
            <span className="text-muted">{intent.topic}</span>
            {intent.emotion ? <span>{intent.emotion}</span> : null}
            <span>{formatSavedDate(memory.created_at)}</span>
          </div>
          <h2 className="mt-2 font-serif text-base font-semibold leading-6 text-ink">{memory.title}</h2>
        </div>
        {!selectMode ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onEdit();
            }}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-card border border-line text-faint transition-colors hover:text-ink"
            aria-label="编辑收藏备注"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <p className="mt-2.5 text-sm leading-6 text-muted">{intent.user_note || memory.why_i_saved_it}</p>

      {!selectMode && item?.source_url ? (
        <a href={item.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs text-faint transition-colors hover:text-ink">
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          打开原文
        </a>
      ) : null}
    </article>
  );
}

function ExportPreview({ markdown, onClose }: { markdown: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // 剪贴板不可用时退化为选中文本
    }
  }

  return (
    <div className="animate-overlay-in fixed inset-0 z-40 flex items-end bg-ink/30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" role="dialog" aria-modal="true" onClick={onClose}>
      <section
        className="animate-sheet-up mx-auto flex max-h-[85vh] w-full max-w-screen-sm flex-col rounded-card border border-line bg-paper p-5 shadow-sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif text-lg font-semibold text-ink">素材包</h2>
          <button type="button" onClick={onClose} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-card text-faint transition-colors hover:text-ink" aria-label="关闭">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1 text-xs text-faint">复制后粘贴给 Claude / ChatGPT，让 AI 基于你筛选过的判断工作。</p>
        <pre className="thin-scrollbar mt-4 flex-1 overflow-auto whitespace-pre-wrap rounded-card border border-line bg-card p-4 text-xs leading-5 text-muted">{markdown}</pre>
        <button
          type="button"
          onClick={copy}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-card bg-ink text-sm font-semibold text-paper transition-opacity hover:opacity-90"
        >
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? "已复制" : "复制 Markdown"}
        </button>
      </section>
    </div>
  );
}

export default function SavedPage() {
  const { state, getItem, getScore, hydrated, rememberItem } = useBrain();
  const [view, setView] = useState<SavedView>("time");
  const [editingMemoryId, setEditingMemoryId] = useState<string | undefined>();
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportMarkdown, setExportMarkdown] = useState<string | undefined>();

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

  function toggleSelect(memoryId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(memoryId)) next.delete(memoryId);
      else next.add(memoryId);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  function exportEntries(list: SavedEntry[]) {
    const exportList: ExportEntry[] = list.map(({ memory, intent, item }) => ({ memory, intent, item }));
    setExportMarkdown(buildExportMarkdown(exportList));
  }

  function exportSelected() {
    exportEntries(entries.filter((entry) => selectedIds.has(entry.memory.id)));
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
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-ink">收藏</h2>
              <p className="mt-1 text-sm text-muted">
                {entries.length} 条内容 · {activeTopicCount} 个主题
              </p>
            </div>
            <button
              type="button"
              onClick={selectMode ? exitSelectMode : () => setSelectMode(true)}
              className={`inline-flex h-8 items-center rounded-card border px-3 text-xs transition-colors ${
                selectMode ? "border-ink font-semibold text-ink" : "border-line text-muted hover:text-ink"
              }`}
            >
              {selectMode ? "取消" : "选择"}
            </button>
          </div>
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
                    <div className="flex shrink-0 items-baseline gap-3">
                      <p className="text-xs text-faint">
                        {group.entries.length} 条{highValue.length ? ` · ${highValue.length} 条高有用性` : ""}
                      </p>
                      {!selectMode ? (
                        <button
                          type="button"
                          onClick={() => exportEntries(group.entries)}
                          className="inline-flex items-center gap-1 text-xs text-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink"
                        >
                          <PackageOpen style={{ width: 13, height: 13 }} aria-hidden="true" />
                          导出
                        </button>
                      ) : null}
                    </div>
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
                      <MemoryArticle
                        key={entry.memory.id}
                        entry={entry}
                        onEdit={() => setEditingMemoryId(entry.memory.id)}
                        selectMode={selectMode}
                        selected={selectedIds.has(entry.memory.id)}
                        onToggleSelect={() => toggleSelect(entry.memory.id)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {[...entries].sort(view === "rating" ? byRatingDesc : byTimeDesc).map((entry) => (
              <MemoryArticle
                key={entry.memory.id}
                entry={entry}
                onEdit={() => setEditingMemoryId(entry.memory.id)}
                selectMode={selectMode}
                selected={selectedIds.has(entry.memory.id)}
                onToggleSelect={() => toggleSelect(entry.memory.id)}
              />
            ))}
          </div>
        )}
      </div>

      {selectMode ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="mx-auto flex max-w-screen-sm items-center justify-between gap-3">
            <span className="text-sm text-muted">已选 {selectedIds.size} 条</span>
            <button
              type="button"
              disabled={!selectedIds.size}
              onClick={exportSelected}
              className="inline-flex h-10 items-center gap-2 rounded-card bg-ink px-5 text-sm font-semibold text-paper transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <PackageOpen className="h-4 w-4" aria-hidden="true" />
              导出素材包
            </button>
          </div>
        </div>
      ) : null}

      {exportMarkdown ? <ExportPreview markdown={exportMarkdown} onClose={() => setExportMarkdown(undefined)} /> : null}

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
