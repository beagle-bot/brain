"use client";

import { useState } from "react";
import { MarkdownCopyButton } from "@/components/MarkdownCopyButton";
import { EmptyState } from "@/components/EmptyState";
import { useBrain } from "@/components/BrainProvider";
import { outputTypes } from "@/lib/output";
import type { GeneratedOutput, OutputType } from "@/lib/types";

export default function OutputPage() {
  const { state, createOutput, hydrated } = useBrain();
  const [outputType, setOutputType] = useState<OutputType>("文章大纲");
  const [output, setOutput] = useState<GeneratedOutput | undefined>(state.outputs.at(-1));

  function generate() {
    setOutput(createOutput(outputType));
  }

  if (!hydrated) return null;

  if (!state.memories.length) {
    return <EmptyState title="还没有可用于输出的记忆" body="先在首页记住几条内容，Output 会基于你的备注、主题和星级生成 Markdown。" />;
  }

  return (
    <div className="space-y-5">
      <section>
        <h2 className="font-serif text-xl font-semibold text-ink">输出</h2>
        <p className="mt-1 text-sm text-muted">基于你的备注、主题和星级生成可复用的 Markdown。</p>
        <div className="mt-4 flex gap-2">
          <select
            value={outputType}
            onChange={(event) => setOutputType(event.target.value as OutputType)}
            className="h-10 flex-1 rounded-card border border-line bg-card px-3 text-sm text-ink outline-none focus:border-ink"
          >
            {outputTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <button type="button" onClick={generate} className="inline-flex h-10 items-center justify-center rounded-card bg-ink px-4 text-sm font-semibold text-paper transition-opacity hover:opacity-90">
            生成
          </button>
        </div>
      </section>

      {output ? (
        <section className="rounded-card border border-line bg-card p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-serif text-sm font-semibold text-ink">{output.title}</h3>
            <MarkdownCopyButton markdown={output.content} />
          </div>
          <pre className="mt-4 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-card border border-line bg-paper p-4 text-[13px] leading-6 text-muted thin-scrollbar">
            {output.content}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
