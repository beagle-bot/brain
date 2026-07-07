"use client";

import { useState } from "react";
import { ItemCard } from "@/components/ItemCard";
import { MemoryIntentSheet } from "@/components/MemoryIntentSheet";
import { useBrain } from "@/components/BrainProvider";
import type { IntentInput } from "@/lib/memory";

function dateFor(itemDate?: string) {
  const date = itemDate ? new Date(itemDate) : new Date();
  if (Number.isNaN(date.getTime())) return new Date();
  return date;
}

function formatDateLabel(date: Date) {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatTimeLabel(date: Date) {
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function formatRelativeMinutes(iso?: string) {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  return `${Math.round(minutes / 60)} 小时前`;
}

export default function FeedPage() {
  const { feedItems, feedSource, feedCachedAt, getScore, hydrated, rememberItem, resetDemo, skipItem } = useBrain();
  const [pendingItemId, setPendingItemId] = useState<string | undefined>();
  const pendingItem = feedItems.find((item) => item.id === pendingItemId);
  const pendingScore = pendingItem ? getScore(pendingItem.id) : undefined;

  function confirmRemember(input: IntentInput) {
    if (!pendingItemId) return;
    rememberItem(pendingItemId, input);
    setPendingItemId(undefined);
  }

  if (!hydrated || feedSource === "loading") {
    return (
      <div className="flex flex-col items-center px-6 pt-28 text-center">
        <p className="text-sm text-faint">正在拉取 AI HOT 信息流…</p>
      </div>
    );
  }

  if (!feedItems.length) {
    return (
      <div className="animate-bingo flex flex-col items-center px-6 pt-28 text-center">
        <span className="animate-wave text-3xl" aria-hidden="true">
          👋
        </span>
        <h2 className="mt-5 font-serif text-xl font-semibold text-ink">Bingo，今天的内容已经刷完了。</h2>
        <p className="mt-2 text-sm leading-6 text-muted">已经刷完当前内容，等下一波信息吧。</p>
        <button type="button" onClick={resetDemo} className="mt-8 text-sm text-faint underline decoration-line underline-offset-4 transition-colors hover:text-ink">
          重置数据，重新刷一遍
        </button>
      </div>
    );
  }

  return (
    <>
      {feedSource === "mock" ? (
        <p className="mb-5 rounded-card border border-dashed border-line px-4 py-2.5 text-xs text-faint">数据源暂不可用，展示的是示例内容。</p>
      ) : null}
      {feedSource === "cached" ? (
        <p className="mb-5 rounded-card border border-dashed border-line px-4 py-2.5 text-xs text-faint">
          实时拉取暂时失败，展示{formatRelativeMinutes(feedCachedAt)}的最近一次真实数据。
        </p>
      ) : null}
      <div className="space-y-6">
        {feedItems.map((item, index) => {
          const itemDate = dateFor(item.published_at ?? item.created_at);
          const previousItem = feedItems[index - 1];
          const previousDate = previousItem ? dateFor(previousItem.published_at ?? previousItem.created_at) : undefined;
          const shouldShowDate = !previousDate || formatDateLabel(previousDate) !== formatDateLabel(itemDate);

          return (
            <div key={item.id}>
              {shouldShowDate ? (
                <div className="mb-4 font-serif text-sm font-semibold text-ink">{formatDateLabel(itemDate)}</div>
              ) : null}
              <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-4">
                <div className="relative flex justify-end pr-4 pt-5">
                  <div className="absolute right-0 top-0 h-[calc(100%+1.5rem)] w-px bg-line" />
                  <div className="absolute right-[-2.5px] top-[1.55rem] h-1.5 w-1.5 rounded-full bg-ink" />
                  <time className="text-xs tabular-nums leading-none text-muted" dateTime={itemDate.toISOString()}>
                    {formatTimeLabel(itemDate)}
                  </time>
                </div>
                <ItemCard item={item} onRemember={() => setPendingItemId(item.id)} onSkip={() => skipItem(item.id)} />
              </div>
            </div>
          );
        })}
        <p className="pt-2 text-center text-xs text-faint">右滑记住 · 左滑略过</p>
      </div>

      <MemoryIntentSheet item={pendingItem} score={pendingScore} onClose={() => setPendingItemId(undefined)} onConfirm={confirmRemember} />
    </>
  );
}
