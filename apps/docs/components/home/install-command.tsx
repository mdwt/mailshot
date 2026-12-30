"use client";

import { useState, useRef, useEffect } from "react";
import { Check, Copy, Terminal } from "lucide-react";

interface InstallCommandProps {
  command?: string;
  variant?: "primary" | "secondary";
}

export function InstallCommand({
  command = "npx create-mailshot my-app",
  variant = "primary",
}: InstallCommandProps) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = command;
      textarea.setAttribute("readonly", "");
      textarea.className = "sr-only";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    setCopied(true);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(() => {
      setCopied(false);
    }, 2000);
  }

  const isPrimary = variant === "primary";

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? `Copied ${command}` : `Copy command: ${command}`}
      className={
        isPrimary
          ? "group inline-flex h-11 cursor-pointer items-center gap-3 rounded-xl bg-zinc-900 py-2.5 pr-3.5 pl-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.12),0_4px_12px_rgba(15,23,42,0.12)] ring-1 ring-zinc-900 hover:bg-zinc-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-transform duration-150 ease-out"
          : "group inline-flex h-11 cursor-pointer items-center gap-3 rounded-xl bg-white py-2.5 pr-3.5 pl-4 text-sm font-medium text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/8 hover:bg-zinc-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-transform duration-150 ease-out"
      }
    >
      <Terminal
        aria-hidden="true"
        className={
          isPrimary ? "size-4 shrink-0 stroke-zinc-400" : "size-4 shrink-0 stroke-zinc-500"
        }
      />
      <code className="font-mono whitespace-nowrap">{command}</code>
      <span
        aria-live="polite"
        className={
          isPrimary
            ? "inline-flex min-w-16 items-center justify-end gap-1.5 border-l border-white/15 pl-3"
            : "inline-flex min-w-16 items-center justify-end gap-1.5 border-l border-black/8 pl-3"
        }
      >
        {copied ? (
          <>
            <Check
              aria-hidden="true"
              className={
                isPrimary
                  ? "size-4 shrink-0 stroke-emerald-400"
                  : "size-4 shrink-0 stroke-emerald-600"
              }
            />
            <span className={isPrimary ? "text-emerald-300" : "text-emerald-700"}>Copied</span>
          </>
        ) : (
          <>
            <Copy
              aria-hidden="true"
              className={
                isPrimary
                  ? "size-4 shrink-0 stroke-zinc-400 group-hover:stroke-white"
                  : "size-4 shrink-0 stroke-zinc-500 group-hover:stroke-zinc-900"
              }
            />
            <span
              className={
                isPrimary
                  ? "text-zinc-300 group-hover:text-white"
                  : "text-zinc-500 group-hover:text-zinc-900"
              }
            >
              Copy
            </span>
          </>
        )}
      </span>
    </button>
  );
}
