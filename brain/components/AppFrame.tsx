"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { useBrain } from "@/components/BrainProvider";

const navLinks = [
  { href: "/", label: "Feed" },
  { href: "/saved", label: "收藏" },
  { href: "/output", label: "输出" }
];

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resetDemo } = useBrain();

  function confirmReset() {
    if (window.confirm("重置 Demo 会清空本机浏览器里的 brain 数据，确定继续吗？")) {
      resetDemo();
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-screen-sm items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-serif text-xl font-semibold tracking-tight text-ink">brain</span>
            <span className="text-[11px] text-faint">v2.0</span>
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
              title="重置 Demo"
              aria-label="重置 Demo"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-screen-sm px-5 pb-24 pt-6">{children}</main>
    </div>
  );
}
