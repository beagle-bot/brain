"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function UnlockPage() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!key.trim() || busy) return;
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: key.trim() })
      });

      if (response.ok) {
        router.replace("/");
        router.refresh();
      } else {
        setError("口令不正确");
      }
    } catch {
      setError("网络异常，请重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6">
      <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink">brain</h1>
      <p className="mt-2 text-sm text-muted">这是一个私人大脑，请输入访问口令。</p>
      <form onSubmit={submit} className="mt-8 w-full max-w-xs">
        <input
          type="password"
          value={key}
          onChange={(event) => {
            setKey(event.target.value);
            setError("");
          }}
          placeholder="访问口令"
          autoFocus
          className="h-11 w-full rounded-card border border-line bg-card px-3 text-center text-sm text-ink outline-none placeholder:text-faint focus:border-ink"
        />
        {error ? <p className="mt-2 text-center text-xs text-clay">{error}</p> : null}
        <button
          type="submit"
          disabled={busy || !key.trim()}
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-card bg-ink text-sm font-semibold text-paper transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "验证中…" : "进入"}
        </button>
      </form>
    </div>
  );
}
