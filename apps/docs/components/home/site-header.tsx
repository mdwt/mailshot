"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { MailshotLogo } from "@/components/brand-mark";

const NAV_LINKS = [
  { label: "Studio", href: "/#studio", external: false },
  { label: "Architecture", href: "/#architecture", external: false },
  { label: "Docs", href: "/docs", external: false },
  { label: "GitHub", href: "https://github.com/mdwt/mailshot", external: true },
] as const;

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 8);
    }
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <header
      className={
        scrolled || menuOpen
          ? "sticky top-0 z-40 border-b border-zinc-950/6 bg-white/90 backdrop-blur-md transition-colors duration-200"
          : "sticky top-0 z-40 border-b border-transparent bg-white/80 backdrop-blur-md transition-colors duration-200"
      }
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Homepage"
          onClick={() => setMenuOpen(false)}
          className="inline-flex shrink-0 items-center rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          <MailshotLogo size={26} />
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) =>
            item.external ? (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-950/4 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 transition-colors duration-150"
              >
                {item.label}
                <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 stroke-zinc-400" />
              </a>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                className="inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-950/4 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 transition-colors duration-150"
              >
                {item.label}
              </Link>
            ),
          )}

          <Link
            href="/docs/quickstart"
            className="ml-2 inline-flex h-8 items-center rounded-lg bg-zinc-950/5 px-3 text-sm font-medium text-zinc-900 hover:bg-zinc-950/10 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 transition-[background-color,transform] duration-150 ease-out"
          >
            Quickstart
          </Link>
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/docs"
            className="inline-flex h-8 items-center rounded-lg px-2.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            Docs
          </Link>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-900 hover:bg-zinc-950/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <span
              className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
              aria-hidden="true"
            />
            {menuOpen ? (
              <X aria-hidden="true" className="size-5 shrink-0 stroke-zinc-900" />
            ) : (
              <Menu aria-hidden="true" className="size-5 shrink-0 stroke-zinc-900" />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav-panel"
          aria-label="Mobile navigation"
          className="border-t border-zinc-950/6 bg-white px-4 pb-5 pt-2 lg:hidden"
        >
          <ul role="list" className="divide-y divide-zinc-950/6">
            {NAV_LINKS.map((item) => (
              <li key={item.label}>
                {item.external ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center justify-between py-3.5 text-base font-medium text-zinc-900 hover:text-zinc-600"
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 stroke-zinc-400" />
                  </a>
                ) : (
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="block py-3.5 text-base font-medium text-zinc-900 hover:text-zinc-600"
                  >
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-3 pt-2">
            <Link
              href="/docs/quickstart"
              onClick={() => setMenuOpen(false)}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-zinc-900 px-4 text-base font-medium text-white hover:bg-zinc-800"
            >
              Get started
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
