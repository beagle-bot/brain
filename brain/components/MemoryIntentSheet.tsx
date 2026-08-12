"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Plus, Star, X } from "lucide-react";
import { useBrain } from "@/components/BrainProvider";
import { memoryEmotionOptions, normalizeIntentInput, ratingDescriptions, type IntentInput } from "@/lib/memory";
import { sortTopicsForPicker } from "@/lib/topics";
import type { ItemScore, MemoryEmotion, RawItem, UserRating } from "@/lib/types";

type Props = {
  item?: RawItem;
  score?: ItemScore;
  initialInput?: IntentInput;
  mode?: "create" | "edit";
  onClose: () => void;
  onConfirm: (input: IntentInput) => void;
};

function ChoiceButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`inline-flex h-9 items-center rounded-card border px-3 text-[13px] transition-colors ${active ? "border-ink bg-ink text-paper" : "border-line bg-card text-muted hover:border-faint"}`}>
      {children}
    </button>
  );
}

export function MemoryIntentSheet({ item, score, initialInput, mode = "create", onClose, onConfirm }: Props) {
  const { state, createTopic } = useBrain();
  const startingInput = useMemo(() => normalizeIntentInput(initialInput), [initialInput, item?.id]);
  const [rating, setRating] = useState<UserRating | undefined>(startingInput.user_rating);
  const [topicIds, setTopicIds] = useState<string[]>(startingInput.topicIds);
  const [emotion, setEmotion] = useState<MemoryEmotion | undefined>(startingInput.emotion);
  const [note, setNote] = useState(startingInput.user_note ?? "");
  const [newTopicName, setNewTopicName] = useState("");
  const orderedTopics = useMemo(() => sortTopicsForPicker(state.topicRecords, state.savedItemTopics, topicIds), [state.savedItemTopics, state.topicRecords, topicIds]);

  useEffect(() => {
    // 仅在打开另一条收藏或切换模式时初始化；新建主题会更新全局 state，
    // 不能因此用旧关系覆盖当前面板里尚未保存的选择。
    const next = normalizeIntentInput(initialInput);
    setRating(next.user_rating);
    setTopicIds(next.topicIds);
    setEmotion(next.emotion);
    setNote(next.user_note ?? "");
    setNewTopicName("");
  }, [item?.id, mode]);

  if (!item || !score) return null;

  function submit() {
    onConfirm({ user_rating: rating, topicIds, emotion, user_note: note });
  }

  function addTopic() {
    const topic = createTopic(newTopicName);
    if (!topic) return;
    setTopicIds((current) => Array.from(new Set([...current, topic.id])));
    setNewTopicName("");
  }

  return (
    <div className="animate-overlay-in fixed inset-0 z-40 flex items-end bg-ink/30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" role="dialog" aria-modal="true" onClick={onClose}>
      <section
        className="animate-sheet-up mx-auto max-h-[88vh] w-full max-w-screen-sm overflow-y-auto rounded-card border border-line bg-paper p-5 shadow-sheet thin-scrollbar"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") submit();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-semibold text-ink">{mode === "edit" ? "编辑这条收藏" : "为什么想记住它？"}</h2>
            <p className="mt-1 truncate text-xs text-faint">{item.title}</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-faint hover:text-ink" aria-label="关闭"><X className="h-4 w-4" /></button>
        </div>

        <div className="mt-5 space-y-5">
          <label className="block">
            <span className="text-sm font-semibold text-ink">为什么想记住它？</span>
            <span className="ml-2 text-xs text-faint">可选</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="保留你此刻的原话" className="mt-2 min-h-20 w-full resize-none rounded-card border border-line bg-card px-3 py-2.5 text-sm leading-6 outline-none placeholder:text-faint focus:border-ink" />
          </label>

          <div>
            <div><span className="text-sm font-semibold text-ink">主题</span><span className="ml-2 text-xs text-faint">可多选，也可以不选</span></div>
            {orderedTopics.length ? <div className="mt-2 flex flex-wrap gap-2">{orderedTopics.map((topic) => <ChoiceButton key={topic.id} active={topicIds.includes(topic.id)} onClick={() => setTopicIds((current) => current.includes(topic.id) ? current.filter((id) => id !== topic.id) : [...current, topic.id])}>{topic.name}</ChoiceButton>)}</div> : <p className="mt-2 text-xs text-faint">还没有主题，可以在下面创建。</p>}
            <div className="mt-3 flex gap-2">
              <input value={newTopicName} onChange={(event) => setNewTopicName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) { event.preventDefault(); addTopic(); } }} placeholder="新主题名称" className="h-10 min-w-0 flex-1 rounded-card border border-line bg-card px-3 text-sm outline-none placeholder:text-faint focus:border-ink" />
              <button type="button" onClick={addTopic} disabled={!newTopicName.trim()} className="inline-flex h-10 items-center gap-1 rounded-card border border-line bg-card px-3 text-sm text-ink disabled:opacity-40"><Plus className="h-4 w-4" />新建</button>
            </div>
          </div>

          <div>
            <div><span className="text-sm font-semibold text-ink">有用性</span><span className="ml-2 text-xs text-faint">可选</span></div>
            <div className="mt-2 flex items-center gap-0.5">{([1, 2, 3, 4, 5] as UserRating[]).map((value) => <button key={value} type="button" onClick={() => setRating(rating === value ? undefined : value)} className="inline-flex h-9 w-9 items-center justify-center" aria-label={`${value} 星`}><Star style={{ width: 22, height: 22 }} className={rating && value <= rating ? "text-ink" : "text-line"} fill={rating && value <= rating ? "currentColor" : "none"} /></button>)}</div>
            {rating ? <p className="mt-1 text-xs text-faint">{ratingDescriptions[rating]}</p> : null}
          </div>

          <div>
            <div><span className="text-sm font-semibold text-ink">情绪</span><span className="ml-2 text-xs text-faint">可选</span></div>
            <div className="mt-2 flex flex-wrap gap-2">{memoryEmotionOptions.map((option) => <ChoiceButton key={option} active={emotion === option} onClick={() => setEmotion(emotion === option ? undefined : option)}>{option}</ChoiceButton>)}</div>
          </div>
        </div>

        <button type="button" onClick={submit} className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-card bg-ink text-sm font-semibold text-paper">{mode === "edit" ? "保存修改" : "确认保存"}</button>
        <p className="mt-2 text-center text-[11px] text-faint">⌘ / Ctrl + Enter</p>
      </section>
    </div>
  );
}
