"use client";

import { ExternalLink, Star, X } from "lucide-react";
import type { UserRating } from "@/lib/types";
import type { WordEntry } from "@/lib/wordcloud";

function Stars({ rating }: { rating: UserRating }) {
  return (
    <span className="inline-flex items-center gap-px text-ink" aria-label={`${rating} 星`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} style={{ width: 12, height: 12 }} className={value <= rating ? "" : "text-line"} fill={value <= rating ? "currentColor" : "none"} aria-hidden="true" />
      ))}
    </span>
  );
}

function formatSavedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知时间";
  return date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

export function MemoryWordSheet({ entry, onClose }: { entry: WordEntry; onClose: () => void }) {
  const sourceHref = entry.item?.source_url || entry.item?.permalink;

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-50 flex items-end bg-ink/30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <section
        className="animate-sheet-up mx-auto max-h-[70vh] w-full max-w-screen-sm overflow-y-auto rounded-card border border-line bg-paper p-5 shadow-sheet thin-scrollbar"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-faint">
            {entry.intent.user_rating ? <Stars rating={entry.intent.user_rating} /> : null}
            {entry.legacyTopic ? <span className="text-muted">{entry.legacyTopic}</span> : null}
            {entry.intent.emotion ? <span>{entry.intent.emotion}</span> : null}
            <span>{formatSavedDate(entry.memory.created_at)}</span>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-card text-faint transition-colors hover:text-ink" aria-label="关闭">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {entry.intent.user_note ? <p className="mt-2 text-sm font-semibold leading-6 text-ink">「{entry.intent.user_note}」</p> : null}
        <h2 className="mt-2 font-serif text-lg font-semibold leading-7 text-ink">{entry.memory.title}</h2>
        <p className="mt-2.5 text-sm leading-6 text-muted">{entry.memory.why_i_saved_it}</p>
        {sourceHref ? (
          <a
            href={sourceHref}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 text-xs text-faint transition-colors hover:text-ink"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            打开原文
          </a>
        ) : null}
      </section>
    </div>
  );
}
