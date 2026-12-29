"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTheme } from "next-themes";
import {
  BarChart3,
  GitBranch,
  LayoutDashboard,
  Mail,
  Menu,
  Monitor,
  Moon,
  Rocket,
  Send,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import type { StudioShellStatus } from "@/lib/studio-context";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  localBadge?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/studio", label: "Email studio", icon: Mail },
  { href: "/sequences", label: "Workflows", icon: GitBranch },
  { href: "/broadcasts", label: "Broadcasts", icon: Send },
  { href: "/subscribers", label: "Subscribers", icon: Users },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/deploy", label: "Deploy", icon: Rocket, localBadge: true },
];

function BrandMark() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 rounded-lg px-1 py-1 text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
        aria-hidden="true"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" className="size-4">
          <rect
            x="2.5"
            y="4.5"
            width="15"
            height="11"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <path
            d="M3.5 6L10 10.75L16.5 6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <div className="flex flex-col">
        <p className="text-sm font-semibold tracking-tight text-content-primary">Mailshot</p>
        <p className="text-[0.6875rem] font-medium text-content-tertiary">Studio</p>
      </div>
    </Link>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const current = mounted ? (theme ?? "system") : "system";
  const options = [
    { value: "light", label: "Light theme", icon: Sun },
    { value: "dark", label: "Dark theme", icon: Moon },
    { value: "system", label: "System theme", icon: Monitor },
  ] as const;

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="grid grid-cols-3 gap-0.5 rounded-lg bg-surface-page p-0.5 ring-1 ring-inset ring-border-subtle"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const active = current === value;
        return (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={active}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center justify-center rounded-[calc(var(--radius-lg)-2px)]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              active
                ? "bg-surface-hover text-content-primary"
                : "text-content-tertiary hover:text-content-primary",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

function SidebarContent({
  status,
  onNavigate,
}: {
  status: StudioShellStatus;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="flex flex-col gap-5">
        <div className="px-1 pt-0.5">
          <BrandMark />
        </div>

        <nav aria-label="Primary navigation">
          <ul role="list" className="flex flex-col gap-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center justify-between gap-2 rounded-lg px-2.5 text-sm font-medium select-none",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      active
                        ? "bg-surface-hover text-content-primary"
                        : "text-content-secondary hover:bg-surface-hover/60 hover:text-content-primary",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={cn(
                          "size-4 shrink-0",
                          active ? "text-accent" : "text-content-tertiary",
                        )}
                        aria-hidden={true}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.localBadge && status.mode === "local" && (
                      <Badge tone="accent" className="px-1.5 py-0.5 text-[0.6875rem]">
                        Local
                      </Badge>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <footer className="flex flex-col gap-3 pt-3 hairline-t">
        <div className="flex flex-col gap-1.5 px-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  status.awsConfigured ? "bg-success" : "bg-warning",
                )}
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-content-secondary">
                {status.mode === "local" ? "Local mode" : "Cloud mode"}
              </p>
            </div>
            <p className="font-mono text-[0.6875rem] text-content-tertiary">{status.region}</p>
          </div>
          <p
            title={status.stackName ?? "AWS stack not configured"}
            className="truncate font-mono text-[0.6875rem] text-content-tertiary"
          >
            {status.stackName ?? "Stack not configured"}
          </p>
        </div>

        <ThemeToggle />
      </footer>
    </div>
  );
}

export interface StudioShellProps {
  status: StudioShellStatus;
  children: React.ReactNode;
}

export function StudioShell({ status, children }: StudioShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="isolate flex min-h-dvh bg-surface-page text-content-primary">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-foreground focus:outline-2 focus:outline-offset-2 focus:outline-accent"
      >
        Skip to content
      </a>

      {/* Desktop persistent left sidebar */}
      <aside
        aria-label="Studio navigation"
        className="hidden lg:flex w-56 shrink-0 flex-col bg-surface-sunken hairline-r"
      >
        <div className="sticky top-0 h-dvh overflow-y-auto">
          <SidebarContent status={status} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header bar below lg: */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 bg-surface-page px-4 hairline-b lg:hidden">
          <BrandMark />

          <div className="flex items-center gap-2">
            <Badge tone={status.mode === "local" ? "accent" : "neutral"}>
              {status.mode === "local" ? "Local" : "Cloud"}
            </Badge>

            <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
              <DialogPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  className="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-content-secondary hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span
                    className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                    aria-hidden="true"
                  />
                  <Menu className="size-5 shrink-0" aria-hidden="true" />
                </button>
              </DialogPrimitive.Trigger>

              <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="studio-overlay-motion fixed inset-0 z-50 bg-black/45 dark:bg-black/65" />
                <DialogPrimitive.Content
                  aria-label="Navigation menu"
                  className="studio-drawer-motion fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface-sunken shadow-overlay focus:outline-none"
                >
                  <DialogPrimitive.Title className="sr-only">
                    Mailshot Studio navigation
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Close
                    type="button"
                    aria-label="Close navigation menu"
                    className="absolute top-3.5 right-3.5 z-10 inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-content-tertiary hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span
                      className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                      aria-hidden="true"
                    />
                    <X className="size-4 shrink-0" aria-hidden="true" />
                  </DialogPrimitive.Close>
                  <div className="h-full overflow-y-auto">
                    <SidebarContent status={status} onNavigate={() => setMobileOpen(false)} />
                  </div>
                </DialogPrimitive.Content>
              </DialogPrimitive.Portal>
            </DialogPrimitive.Root>
          </div>
        </header>

        {/* Main workspace canvas */}
        <main
          id="studio-main"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col focus:outline-none"
        >
          <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
