"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { useBrain } from "@/components/BrainProvider";

const navLinks = [
  { href: "/", label: "Feed" },
  { href: "/saved", label: "收藏" },
  { href: "/graph", label: "词云" },
  { href: "/profile", label: "我" }
];

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resetDemo, retryStorageLoad, storageError } = useBrain();

  function confirmReset() {
    if (window.confirm("重置会清空本机浏览器里的 brain 数据（收藏、备注），确定继续吗？")) {
      resetDemo();
    }
  }

  if (pathname === "/unlock") {
    return <main className="mx-auto max-w-screen-sm px-5">{children}</main>;
  }

  if (pathname.startsWith("/graph/")) {
    return <main>{children}</main>;
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-screen-sm items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-serif text-xl font-semibold tracking-tight text-ink">brain</span>
            <span className="text-[11px] text-faint">v3.0</span>
          </Link>
          <div className="flex items-center gap-1">
            <nav className="flex items-center">
              {navLinks.map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`rounded-card px-3 py-1.5 text-sm transition-colors ${
                      active ? "font-semibold text-ink underline decoration-line decoration-2 underline-offset-8" : "text-muted hover:text-ink"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={confirmReset}
              className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-card text-faint transition-colors hover:text-ink"
              title="重置数据"
              aria-label="重置数据"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
      {storageError ? (
        <div className="mx-auto mt-4 flex max-w-screen-sm items-center justify-between gap-3 rounded-card border border-clay/30 bg-card px-4 py-3 text-xs text-muted">
          <span>{storageError}</span>
          <button type="button" onClick={retryStorageLoad} className="shrink-0 font-semibold text-ink underline decoration-line underline-offset-4">重新读取</button>
        </div>
      ) : null}
      <main className="mx-auto max-w-screen-sm px-5 pb-24 pt-6">{children}</main>
    </div>
  );
}
