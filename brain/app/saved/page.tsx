"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ExternalLink, PackageOpen, Pencil, Star } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { MemoryIntentSheet } from "@/components/MemoryIntentSheet";
import { useBrain } from "@/components/BrainProvider";
import { buildExportMarkdown, type ExportEntry } from "@/lib/export";
import { normalizeIntentInput, type IntentInput } from "@/lib/memory";
import { buildTopicFilterQuery, filterSavedItemIds, parseTopicFilter, sortTopicsForPicker } from "@/lib/topics";
import type { MemoryCard, RawItem, Topic, UserRating } from "@/lib/types";

type SavedEntry = { memory: MemoryCard; intent: IntentInput; item?: RawItem; topics: Topic[] };

function timestamp(value: string) {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function savedDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "未知时间" : date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

function Stars({ rating }: { rating: UserRating }) {
  return <span className="inline-flex gap-px" aria-label={`${rating} 星`}>{[1, 2, 3, 4, 5].map((value) => <Star key={value} style={{ width: 12, height: 12 }} className={value <= rating ? "text-ink" : "text-line"} fill={value <= rating ? "currentColor" : "none"} />)}</span>;
}

function MemoryArticle({ entry, selectMode, selected, onEdit, onToggle }: { entry: SavedEntry; selectMode: boolean; selected: boolean; onEdit: () => void; onToggle: () => void }) {
  return (
    <article onClick={selectMode ? onToggle : undefined} className={`rounded-card border bg-card p-5 shadow-card ${selectMode ? "cursor-pointer" : ""} ${selected ? "border-ink" : "border-line"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-faint">
            {selectMode ? <span className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border ${selected ? "border-ink bg-ink text-paper" : "border-line"}`}>{selected ? <Check style={{ width: 11, height: 11 }} /> : null}</span> : null}
            {entry.intent.user_rating ? <Stars rating={entry.intent.user_rating} /> : null}
            {entry.intent.emotion ? <span>{entry.intent.emotion}</span> : null}
            <span>{savedDate(entry.memory.created_at)}</span>
          </div>
          <h2 className="mt-2 font-serif text-base font-semibold leading-6 text-ink">{entry.memory.title}</h2>
        </div>
        {!selectMode ? <button type="button" onClick={(event) => { event.stopPropagation(); onEdit(); }} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-card border border-line text-faint hover:text-ink" aria-label="编辑收藏"><Pencil className="h-3.5 w-3.5" /></button> : null}
      </div>
      {entry.topics.length ? <div className="mt-3 flex flex-wrap gap-1.5">{entry.topics.map((topic) => <Link key={topic.id} href={`/saved?${buildTopicFilterQuery([topic.id], "and")}`} onClick={(event) => event.stopPropagation()} className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs text-muted hover:border-ink hover:text-ink">{topic.name}</Link>)}</div> : null}
      <p className="mt-3 text-sm leading-6 text-muted">{entry.intent.user_note || entry.memory.why_i_saved_it}</p>
      {!selectMode && entry.item?.source_url ? <a href={entry.item.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs text-faint hover:text-ink"><ExternalLink className="h-3.5 w-3.5" />打开原文</a> : null}
    </article>
  );
}

function SavedPageContent() {
  const { state, getItem, getScore, hydrated, rememberItem, topicsForSavedItem } = useBrain();
  const router = useRouter();
  const params = useSearchParams();
  const [editingId, setEditingId] = useState<string>();
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [moreTopics, setMoreTopics] = useState(false);
  const [sort, setSort] = useState<"time" | "rating">("time");
  const validIds = useMemo(() => new Set(state.topicRecords.map((topic) => topic.id)), [state.topicRecords]);
  const filter = parseTopicFilter(new URLSearchParams(params.toString()), validIds);
  const orderedTopics = useMemo(() => sortTopicsForPicker(state.topicRecords, state.savedItemTopics, filter.topicIds), [filter.topicIds, state.savedItemTopics, state.topicRecords]);
  const allEntries = useMemo<SavedEntry[]>(() => state.memories.map((memory) => {
    const intent = state.intents.find((candidate) => candidate.id === memory.intent_id || candidate.item_id === memory.item_id);
    const topics = topicsForSavedItem(memory.id);
    return { memory, topics, item: getItem(memory.item_id), intent: normalizeIntentInput({ user_rating: intent?.user_rating ?? memory.user_rating, topicIds: topics.map((topic) => topic.id), emotion: intent?.emotion ?? memory.emotion, user_note: intent?.user_note ?? memory.user_note }) };
  }), [getItem, state, topicsForSavedItem]);
  const matchingIds = new Set(filterSavedItemIds(allEntries.map((entry) => entry.memory.id), state.savedItemTopics, filter.topicIds, filter.mode));
  const entries = allEntries.filter((entry) => matchingIds.has(entry.memory.id)).sort((a, b) => sort === "rating" ? (b.intent.user_rating ?? 0) - (a.intent.user_rating ?? 0) || timestamp(b.memory.created_at) - timestamp(a.memory.created_at) : timestamp(b.memory.created_at) - timestamp(a.memory.created_at));
  const editing = allEntries.find((entry) => entry.memory.id === editingId);

  function navigate(topicIds: string[], mode = filter.mode) {
    const query = buildTopicFilterQuery(topicIds, mode);
    router.replace(query ? `/saved?${query}` : "/saved", { scroll: false });
  }

  function toggleTopic(topicId: string) {
    navigate(filter.topicIds.includes(topicId) ? filter.topicIds.filter((id) => id !== topicId) : [...filter.topicIds, topicId]);
  }

  if (!hydrated) return null;
  if (!allEntries.length) return <EmptyState title="还没有记住内容" body="在 Feed 右滑收藏后，这里会保存你的主题和原话。" action={<Link href="/" className="inline-flex h-10 items-center rounded-card bg-ink px-4 text-sm font-semibold text-paper">回到 Feed</Link>} />;

  return <>
    <div className="space-y-5">
      <section>
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="font-serif text-xl font-semibold text-ink">收藏</h2><p className="mt-1 text-sm text-muted">{entries.length} / {allEntries.length} 条 · {state.topicRecords.length} 个主题</p></div>
          <button type="button" onClick={() => { setSelectMode(!selectMode); setSelectedIds(new Set()); }} className="inline-flex h-8 items-center rounded-card border border-line px-3 text-xs text-muted">{selectMode ? "取消" : "选择"}</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate([])} className={`rounded-full border px-3 py-1.5 text-xs ${!filter.topicIds.length ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted"}`}>全部</button>
          {(moreTopics ? orderedTopics : orderedTopics.slice(0, 5)).map((topic) => <button key={topic.id} type="button" onClick={() => toggleTopic(topic.id)} className={`rounded-full border px-3 py-1.5 text-xs ${filter.topicIds.includes(topic.id) ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted"}`}>{topic.name}</button>)}
          {orderedTopics.length > 5 ? <button type="button" onClick={() => setMoreTopics(!moreTopics)} className="px-2 text-xs text-faint underline decoration-line underline-offset-4">{moreTopics ? "收起" : "更多主题"}</button> : null}
        </div>
        {filter.topicIds.length > 1 ? <div className="mt-3 inline-flex rounded-card border border-line bg-card p-0.5">{(["and", "or"] as const).map((mode) => <button key={mode} type="button" onClick={() => navigate(filter.topicIds, mode)} className={`rounded px-3 py-1.5 text-xs ${filter.mode === mode ? "bg-ink text-paper" : "text-muted"}`}>{mode === "and" ? "同时满足" : "满足任一"}</button>)}</div> : null}
        <div className="mt-4 flex gap-1 border-b border-line">{(["time", "rating"] as const).map((value) => <button key={value} type="button" onClick={() => setSort(value)} className={`-mb-px border-b-2 px-3 pb-2.5 text-sm ${sort === value ? "border-ink font-semibold text-ink" : "border-transparent text-faint"}`}>{value === "time" ? "按时间" : "按有用性"}</button>)}</div>
      </section>
      {entries.length ? <div className="space-y-3">{entries.map((entry) => <MemoryArticle key={entry.memory.id} entry={entry} selectMode={selectMode} selected={selectedIds.has(entry.memory.id)} onEdit={() => setEditingId(entry.memory.id)} onToggle={() => setSelectedIds((current) => { const next = new Set(current); next.has(entry.memory.id) ? next.delete(entry.memory.id) : next.add(entry.memory.id); return next; })} />)}</div> : <div className="rounded-card border border-dashed border-line px-5 py-12 text-center text-sm text-muted">没有符合当前主题组合的收藏。</div>}
    </div>
    {selectMode ? <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-5 py-3"><div className="mx-auto flex max-w-screen-sm items-center justify-between"><span className="text-sm text-muted">已选 {selectedIds.size} 条</span><button type="button" disabled={!selectedIds.size} onClick={() => { const list: ExportEntry[] = allEntries.filter((entry) => selectedIds.has(entry.memory.id)); navigator.clipboard.writeText(buildExportMarkdown(list)); }} className="inline-flex h-10 items-center gap-2 rounded-card bg-ink px-5 text-sm font-semibold text-paper disabled:opacity-40"><PackageOpen className="h-4 w-4" />复制素材包</button></div></div> : null}
    <MemoryIntentSheet mode="edit" item={editing?.item} score={editing?.item ? getScore(editing.item.id) : undefined} initialInput={editing?.intent} onClose={() => setEditingId(undefined)} onConfirm={(input) => { if (editing) rememberItem(editing.memory.item_id, input); setEditingId(undefined); }} />
  </>;
}

export default function SavedPage() {
  return <Suspense fallback={null}><SavedPageContent /></Suspense>;
}
