"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Star, X } from "lucide-react";
import { useBrain } from "@/components/BrainProvider";
import { guessMemoryIntent, memoryEmotionOptions, memoryTopicOptions, normalizeIntentInput, ratingDescriptions, type IntentInput } from "@/lib/memory";
import type { ItemScore, MemoryEmotion, MemoryTopic, RawItem, UserRating } from "@/lib/types";

type MemoryIntentSheetProps = {
  item?: RawItem;
  score?: ItemScore;
  initialInput?: IntentInput;
  mode?: "create" | "edit";
  onClose: () => void;
  onConfirm: (input: IntentInput) => void;
};

function ChoiceButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center justify-center rounded-card border px-3 text-[13px] transition-colors ${
        active ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted hover:border-faint"
      }`}
    >
      {children}
    </button>
  );
}

function RatingPicker({ value, onChange }: { value: UserRating; onChange: (rating: UserRating) => void }) {
  const ratings: UserRating[] = [1, 2, 3, 4, 5];

  return (
    <div>
      <div className="flex items-center gap-0.5">
        {ratings.map((rating) => (
          <button
            key={rating}
            type="button"
            onClick={() => onChange(rating)}
            className="inline-flex h-9 w-9 items-center justify-center text-ink"
            aria-label={`${rating} 星`}
          >
            <Star className={`h-5.5 w-5.5 ${rating <= value ? "" : "text-line"}`} style={{ width: 22, height: 22 }} fill={rating <= value ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs leading-5 text-faint">{ratingDescriptions[value]}</p>
    </div>
  );
}

export function MemoryIntentSheet({ item, score, initialInput, mode = "create", onClose, onConfirm }: MemoryIntentSheetProps) {
  const { state } = useBrain();
  const guess = useMemo(() => (item && score ? guessMemoryIntent(item, score, state.profile) : null), [item, score, state.profile]);
  const startingInput = useMemo(() => normalizeIntentInput(initialInput ?? guess), [guess, initialInput]);
  const [rating, setRating] = useState<UserRating>(startingInput.user_rating);
  const [topic, setTopic] = useState<MemoryTopic>(startingInput.topic);
  const [emotion, setEmotion] = useState<MemoryEmotion | undefined>(startingInput.emotion);
  const [note, setNote] = useState(startingInput.user_note ?? "");

  useEffect(() => {
    const next = normalizeIntentInput(initialInput ?? guess);
    setRating(next.user_rating);
    setTopic(next.topic);
    setEmotion(next.emotion);
    setNote(next.user_note ?? "");
  }, [guess, initialInput, item?.id]);

  if (!item || !score) return null;

  const title = mode === "edit" ? "编辑这条记忆" : "已收藏。你想怎么记住它？";
  const confirmText = mode === "edit" ? "保存修改" : "确认保存";

  return (
    <div className="animate-overlay-in fixed inset-0 z-40 flex items-end bg-ink/30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" role="dialog" aria-modal="true" onClick={onClose}>
      <section
        className="animate-sheet-up mx-auto max-h-[88vh] w-full max-w-screen-sm overflow-y-auto rounded-card border border-line bg-paper p-5 shadow-sheet thin-scrollbar"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-semibold text-ink">{title}</h2>
            <p className="mt-1 truncate text-xs text-faint">{item.title}</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-card text-faint transition-colors hover:text-ink" aria-label="关闭">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-semibold text-ink">有用性</h3>
              <span className="text-xs text-faint">必填</span>
            </div>
            <div className="mt-2">
              <RatingPicker value={rating} onChange={setRating} />
            </div>
          </div>

          <div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-semibold text-ink">主题</h3>
              <span className="text-xs text-faint">单选 · 必选</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {memoryTopicOptions.map((option) => (
                <ChoiceButton key={option} active={topic === option} onClick={() => setTopic(option)}>
                  {option}
                </ChoiceButton>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-semibold text-ink">情绪</h3>
              <span className="text-xs text-faint">可选</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {memoryEmotionOptions.map((option) => (
                <ChoiceButton key={option} active={emotion === option} onClick={() => setEmotion(emotion === option ? undefined : option)}>
                  {option}
                </ChoiceButton>
              ))}
            </div>
          </div>

          <label className="block">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold text-ink">我的备注</span>
              <span className="text-xs text-faint">可选，建议写一句</span>
            </div>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="我为什么想记住它？"
              className="mt-2 min-h-24 w-full resize-none rounded-card border border-line bg-card px-3 py-2.5 text-sm leading-6 text-ink outline-none placeholder:text-faint focus:border-ink"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => onConfirm({ user_rating: rating, topic, emotion, user_note: note })}
          className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-card bg-ink px-3 text-sm font-semibold text-paper transition-opacity hover:opacity-90"
        >
          {confirmText}
        </button>
      </section>
    </div>
  );
}
