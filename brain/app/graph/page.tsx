"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useBrain } from "@/components/BrainProvider";
import { buildTopicClouds, buildWordEntries, wordLabel } from "@/lib/wordcloud";

/**
 * 词云总览：每个主题一张紧凑卡片，只露出少量预览词，字号统一收小，
 * 避免收藏越多、词云卡片越爆炸。点整张卡片进入该主题的全屏词云。
 */

const PREVIEW_LIMIT = 16;

export default function GraphPage() {
  const { state, getItem, hydrated } = useBrain();

  const entries = useMemo(() => buildWordEntries(state, getItem), [getItem, state]);
  const clouds = useMemo(() => buildTopicClouds(entries), [entries]);

  if (!hydrated) return null;

  if (!entries.length) {
    return (
      <div className="flex flex-col items-center px-6 pt-28 text-center">
        <h2 className="font-serif text-xl font-semibold text-ink">你的词云还是空的</h2>
        <p className="mt-2 text-sm leading-6 text-muted">去 Feed 收藏内容，每条备注都会变成一个可以点开的词。</p>
        <Link href="/" className="mt-8 inline-flex h-10 items-center justify-center rounded-card bg-ink px-4 text-sm font-semibold text-paper">
          回到 Feed
        </Link>
      </div>
    );
  }

  return (
    <>
      <section>
        <h2 className="font-serif text-xl font-semibold text-ink">词云</h2>
        <p className="mt-1 text-sm text-muted">{clouds.length} 个主题 · 点卡片进入该主题的全屏词云</p>
      </section>

      <div className="mt-4 space-y-3">
        {clouds.map((cloud) => {
          const preview = cloud.entries.slice(0, PREVIEW_LIMIT);
          const overflow = cloud.entries.length - preview.length;
          return (
            <Link
              key={cloud.topic}
              href={`/graph/${encodeURIComponent(cloud.topic)}`}
              className="block rounded-card border border-line bg-card p-5 shadow-card transition-opacity active:opacity-70"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-base font-semibold text-ink">{cloud.topic}</h3>
                <span className="shrink-0 text-xs text-faint">{cloud.entries.length} 条 ›</span>
              </div>
              <div className="mt-3 flex max-h-[3.6rem] flex-wrap gap-x-2 gap-y-1.5 overflow-hidden">
                {preview.map((entry) => (
                  <span
                    key={entry.memory.id}
                    className="max-w-[9rem] truncate rounded px-1 py-0.5 text-xs leading-tight text-muted"
                    style={{ fontWeight: (entry.intent.user_rating ?? 0) >= 4 ? 700 : 500 }}
                  >
                    {wordLabel(entry)}
                  </span>
                ))}
                {overflow > 0 ? <span className="px-1 py-0.5 text-xs text-faint">+{overflow}</span> : null}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
