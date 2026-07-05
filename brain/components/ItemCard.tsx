"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { RawItem } from "@/lib/types";

type ItemCardProps = {
  item: RawItem;
  onRemember: () => void;
  onSkip: () => void;
};

const SWIPE_THRESHOLD = 72;
const SWIPE_LIMIT = 132;
const TAP_TOLERANCE = 6;

export function ItemCard({ item, onRemember, onSkip }: ItemCardProps) {
  const sourceName = item.author ?? item.source;
  const startX = useRef(0);
  const activePointerId = useRef<number | null>(null);
  const moved = useRef(false);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [expanded, setExpanded] = useState(false);

  function resetDrag() {
    setDragX(0);
    setIsDragging(false);
    activePointerId.current = null;
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (leaving) return;
    startX.current = event.clientX;
    activePointerId.current = event.pointerId;
    moved.current = false;
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (activePointerId.current !== event.pointerId) return;
    const delta = event.clientX - startX.current;
    if (Math.abs(delta) > TAP_TOLERANCE) moved.current = true;
    setDragX(Math.max(-SWIPE_LIMIT, Math.min(SWIPE_LIMIT, delta)));
  }

  function handlePointerEnd(event: PointerEvent<HTMLElement>) {
    if (activePointerId.current !== event.pointerId) return;
    event.currentTarget.releasePointerCapture(event.pointerId);

    if (dragX >= SWIPE_THRESHOLD) {
      setIsDragging(false);
      setDragX(SWIPE_LIMIT);
      window.setTimeout(() => {
        onRemember();
        resetDrag();
      }, 140);
      return;
    }

    if (dragX <= -SWIPE_THRESHOLD) {
      setIsDragging(false);
      setLeaving(true);
      window.setTimeout(onSkip, 220);
      return;
    }

    if (!moved.current && item.raw_content) {
      setExpanded((current) => !current);
    }
    resetDrag();
  }

  const revealOpacity = Math.min(1, Math.abs(dragX) / SWIPE_THRESHOLD);

  return (
    <div className="relative overflow-hidden rounded-card">
      <div className="absolute inset-0 flex items-center justify-between rounded-card border border-dashed border-line px-5 text-xs tracking-wide" style={{ opacity: revealOpacity }}>
        <span className={dragX > 0 ? "font-semibold text-ink" : "text-faint"}>记住</span>
        <span className={dragX < 0 ? "font-semibold text-ink" : "text-faint"}>略过</span>
      </div>
      <article
        className="swipe-card relative cursor-grab rounded-card border border-line bg-card p-5 shadow-card active:cursor-grabbing"
        aria-label="向右滑收藏，向左滑略过"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerCancel={resetDrag}
        onPointerUp={handlePointerEnd}
        style={
          leaving
            ? { transform: "translateX(-130%)", opacity: 0, transition: "transform 220ms ease-in, opacity 220ms ease-in" }
            : {
                transform: `translateX(${dragX}px)`,
                transition: isDragging ? "none" : "transform 180ms ease"
              }
        }
      >
        <div className="flex items-center justify-between gap-3 text-xs text-faint">
          <span className="truncate">
            {sourceName}
            {item.author && item.author !== item.source ? ` · ${item.source}` : ""}
          </span>
          {item.aihot_rank ? <span className="shrink-0">#{item.aihot_rank}</span> : null}
        </div>

        <h2 className="mt-2.5 font-serif text-lg font-semibold leading-7 text-ink">{item.title}</h2>
        <p className={`mt-2 text-sm leading-6 text-muted ${expanded ? "" : "feed-card-summary"}`}>{item.raw_summary}</p>
        {expanded && item.raw_content ? <p className="mt-2 text-sm leading-6 text-muted">{item.raw_content}</p> : null}

        {item.raw_tags.length ? (
          <div className="mt-3.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-faint">
            {item.raw_tags.slice(0, 3).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        ) : null}
      </article>
    </div>
  );
}
