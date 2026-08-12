"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { useBrain } from "@/components/BrainProvider";
import { MemoryWordSheet } from "@/components/MemoryWordSheet";
import { buildTopicClouds, buildWordEntries, densityScale, stableTilt, wordColor, wordFontSize, wordLabel, type WordEntry } from "@/lib/wordcloud";

/**
 * 单主题全屏词云：底色沿用全站纸感底色，保持视觉一致。
 * 拖拽平移、双指/滚轮缩放，字号仍按 densityScale 随词数收缩，缩放只是额外手动放大的能力。
 *
 * 手势与"点词开详情"统一在容器这一层用指针事件自己判定（而不是让浏览器原生 click 和
 * 平移用的 setPointerCapture 各管一段、互相打架）：按下时记录起点和落点下面的词 id，
 * 抬起时只要这根手指全程没有超过阈值的位移，就判定为"点击"，直接开详情——保证每次点词都稳定生效。
 */

const MIN_SCALE = 0.5;
const MAX_SCALE = 3.5;
const TAP_TOLERANCE = 8;

function clampScale(value: number) {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, value));
}

function distanceBetween(a: PointerEvent, b: PointerEvent) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function midpointOf(a: PointerEvent, b: PointerEvent) {
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
}

type Gesture = {
  moved: boolean;
  tapEntryId: string | null;
};

export default function TopicGraphPage() {
  const params = useParams<{ topic: string }>();
  const topic = decodeURIComponent(params.topic ?? "");
  const { state, getItem, hydrated } = useBrain();
  const [selectedMemoryId, setSelectedMemoryId] = useState<string | undefined>();
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const [gesturing, setGesturing] = useState(false);

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const pointers = useRef(new Map<number, PointerEvent>());
  const gesture = useRef<Gesture>({ moved: false, tapEntryId: null });
  const lastPan = useRef<{ x: number; y: number } | null>(null);
  const lastPinchDistance = useRef<number | null>(null);

  const entries = useMemo(() => buildWordEntries(state, getItem), [getItem, state]);
  const cloud = useMemo(() => buildTopicClouds(entries).find((candidate) => candidate.topic === topic), [entries, topic]);
  const scale = densityScale(cloud?.entries.length ?? 1);

  const selectedEntry: WordEntry | undefined = selectedMemoryId
    ? entries.find((entry) => entry.memory.id === selectedMemoryId)
    : undefined;

  const zoomBy = useCallback((factor: number) => {
    setView((current) => ({ ...current, scale: clampScale(current.scale * factor) }));
  }, []);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const isFirstPointer = pointers.current.size === 0;
    pointers.current.set(event.pointerId, event.nativeEvent);
    surfaceRef.current?.setPointerCapture(event.pointerId);

    if (isFirstPointer) {
      setGesturing(true);
      const wordTarget = (event.target as HTMLElement).closest<HTMLElement>("[data-entry-id]");
      gesture.current = { moved: false, tapEntryId: wordTarget?.dataset.entryId ?? null };
      lastPan.current = { x: event.clientX, y: event.clientY };
    } else if (pointers.current.size === 2) {
      gesture.current.moved = true;
      const [a, b] = Array.from(pointers.current.values());
      lastPinchDistance.current = distanceBetween(a, b);
      lastPan.current = midpointOf(a, b);
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, event.nativeEvent);

    if (pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = distanceBetween(a, b);
      const midpoint = midpointOf(a, b);
      gesture.current.moved = true;
      setView((current) => {
        const nextScale = lastPinchDistance.current ? clampScale(current.scale * (distance / lastPinchDistance.current)) : current.scale;
        const dx = lastPan.current ? midpoint.x - lastPan.current.x : 0;
        const dy = lastPan.current ? midpoint.y - lastPan.current.y : 0;
        return { scale: nextScale, x: current.x + dx, y: current.y + dy };
      });
      lastPinchDistance.current = distance;
      lastPan.current = midpoint;
      return;
    }

    if (pointers.current.size === 1 && lastPan.current) {
      const dx = event.clientX - lastPan.current.x;
      const dy = event.clientY - lastPan.current.y;
      if (Math.abs(dx) > TAP_TOLERANCE || Math.abs(dy) > TAP_TOLERANCE) gesture.current.moved = true;
      setView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
      lastPan.current = { x: event.clientX, y: event.clientY };
    }
  }

  function endPointer(event: React.PointerEvent<HTMLDivElement>, allowTap: boolean) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);

    if (pointers.current.size === 0) {
      if (allowTap && !gesture.current.moved && gesture.current.tapEntryId) {
        setSelectedMemoryId(gesture.current.tapEntryId);
      }
      gesture.current = { moved: false, tapEntryId: null };
      lastPan.current = null;
      lastPinchDistance.current = null;
      setGesturing(false);
    } else if (pointers.current.size === 1) {
      const [remaining] = Array.from(pointers.current.values());
      lastPan.current = { x: remaining.clientX, y: remaining.clientY };
      lastPinchDistance.current = null;
      gesture.current.moved = true;
    }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    endPointer(event, true);
  }

  function handlePointerCancel(event: React.PointerEvent<HTMLDivElement>) {
    endPointer(event, false);
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * 0.0015);
    zoomBy(factor);
  }

  if (!hydrated) return null;

  return (
    <div className="fixed inset-0 flex flex-col bg-paper text-ink">
      <div className="flex items-center justify-between border-b border-line px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link
          href="/graph"
          className="inline-flex h-9 items-center gap-1 rounded-card border border-line bg-card px-3 text-sm font-semibold text-ink transition-colors hover:bg-line/40"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          词云
        </Link>
        <span className="font-serif text-base font-semibold text-ink">{topic || "未知主题"}</span>
        <span className="w-[4.5rem] text-right text-xs text-faint">{cloud?.entries.length ?? 0} 条</span>
      </div>

      <div
        ref={surfaceRef}
        className="relative min-h-0 flex-1 touch-none select-none overflow-hidden"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onWheel={handleWheel}
      >
        <div
          className="absolute left-1/2 top-1/2 flex max-w-[90vw] flex-wrap items-baseline justify-center gap-x-4 gap-y-3"
          style={{
            transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            transition: gesturing ? "none" : "transform 120ms ease-out"
          }}
        >
          {cloud?.entries.length ? (
            cloud.entries.map((entry) => (
              <span
                key={entry.memory.id}
                data-entry-id={entry.memory.id}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") setSelectedMemoryId(entry.memory.id);
                }}
                className="max-w-[70vw] cursor-pointer truncate rounded px-1 leading-tight"
                style={{
                  fontSize: wordFontSize(entry.intent.user_rating ?? 1, scale),
                  fontWeight: (entry.intent.user_rating ?? 0) >= 4 ? 700 : 500,
                  color: wordColor(entry.intent.user_rating ?? 1),
                  transform: `rotate(${stableTilt(entry.memory.id)}deg)`
                }}
                title={wordLabel(entry)}
              >
                {wordLabel(entry)}
              </span>
            ))
          ) : (
            <p className="text-sm text-muted">这个主题还没有收藏</p>
          )}
        </div>
      </div>

      <div className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => zoomBy(1.25)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-card border border-line bg-card text-ink shadow-card transition-colors hover:bg-line/40"
          aria-label="放大"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.8)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-card border border-line bg-card text-ink shadow-card transition-colors hover:bg-line/40"
          aria-label="缩小"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {selectedEntry ? <MemoryWordSheet entry={selectedEntry} onClose={() => setSelectedMemoryId(undefined)} /> : null}
    </div>
  );
}
