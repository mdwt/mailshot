"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Check,
  ChevronsUpDown,
  GitBranch,
  Keyboard,
  LayoutDashboard,
  Mail,
  Menu,
  Monitor,
  Moon,
  Rocket,
  Search,
  Send,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import type { StudioShellStatus } from "@/lib/studio-context";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { CommandPalette } from "@/components/shell/command-palette";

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
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className="size-7 shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="ms-shell-bg"
            x1="8"
            y1="4"
            x2="56"
            y2="60"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#ms-shell-bg)" />
        <path
          d="M15.5 19C15.5 16.4 18.2 14.8 20.5 15.9L48.6 29.2C50.9 30.3 50.9 33.6 48.6 34.7L20.5 48C18.2 49.1 15.5 47.4 15.5 44.8V35.4L35.2 31.9L15.5 28.4V19Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />
        <path d="M15.5 28.4L35.2 31.9L15.5 35.4V28.4Z" fill="#BFDBFE" />
      </svg>
      <span className="text-sm font-semibold tracking-tight text-content-primary">Mailshot</span>
    </Link>
  );
}

function WorkspaceFooterMenu({
  status,
  onOpenShortcuts,
  onNavigate,
}: {
  status: StudioShellStatus;
  onOpenShortcuts: () => void;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const currentTheme = mounted ? (theme ?? "system") : "system";
  const themeOptions = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ] as const;

  return (
    <DropdownMenuPrimitive.Root>
      <DropdownMenuPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label="Workspace menu and appearance"
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                status.awsConfigured ? "bg-success" : "bg-warning",
              )}
              aria-hidden="true"
            />
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-content-primary">
                {status.stackName ?? "Stack not configured"}
              </span>
              <span className="block truncate text-[11px] text-content-tertiary tabular-nums">
                {status.mode === "local" ? "Local" : "Cloud"} — {status.region}
              </span>
            </span>
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
        </button>
      </DropdownMenuPrimitive.Trigger>

      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          side="top"
          align="start"
          sideOffset={6}
          className="studio-popover-motion z-50 w-56 rounded-xl bg-surface-raised p-1.5 shadow-overlay focus:outline-none"
        >
          <div className="px-2 py-1.5">
            <p className="truncate text-xs font-medium text-content-primary">
              {status.stackName ?? "No AWS stack linked"}
            </p>
            <p className="text-[11px] text-content-tertiary tabular-nums">
              {status.mode === "local" ? "Local workspace" : "Cloud deployment"} ({status.region})
            </p>
          </div>

          <DropdownMenuPrimitive.Separator className="my-1 h-px bg-border-subtle" />

          <DropdownMenuPrimitive.Label className="px-2 py-1 text-[11px] font-medium text-content-tertiary">
            Appearance
          </DropdownMenuPrimitive.Label>
          {themeOptions.map(({ value, label, icon: Icon }) => {
            const active = currentTheme === value;
            return (
              <DropdownMenuPrimitive.Item
                key={value}
                onSelect={() => setTheme(value)}
                className="flex cursor-pointer items-center justify-between rounded-[calc(var(--radius-xl)-5px)] px-2 py-1.5 text-xs text-content-primary outline-none select-none data-[highlighted]:bg-surface-hover"
              >
                <span className="flex items-center gap-2">
                  <Icon className="size-3.5 text-content-tertiary" aria-hidden="true" />
                  <span>{label}</span>
                </span>
                {active && <Check className="size-3.5 text-accent" aria-hidden="true" />}
              </DropdownMenuPrimitive.Item>
            );
          })}

          <DropdownMenuPrimitive.Separator className="my-1 h-px bg-border-subtle" />

          <DropdownMenuPrimitive.Item
            onSelect={() => {
              onNavigate?.();
              router.push("/settings");
            }}
            className="flex cursor-pointer items-center gap-2 rounded-[calc(var(--radius-xl)-5px)] px-2 py-1.5 text-xs text-content-primary outline-none select-none data-[highlighted]:bg-surface-hover"
          >
            <Settings className="size-3.5 text-content-tertiary" aria-hidden="true" />
            <span>Workspace settings</span>
          </DropdownMenuPrimitive.Item>

          <DropdownMenuPrimitive.Item
            onSelect={() => {
              onNavigate?.();
              onOpenShortcuts();
            }}
            className="flex cursor-pointer items-center justify-between rounded-[calc(var(--radius-xl)-5px)] px-2 py-1.5 text-xs text-content-primary outline-none select-none data-[highlighted]:bg-surface-hover"
          >
            <span className="flex items-center gap-2">
              <Keyboard className="size-3.5 text-content-tertiary" aria-hidden="true" />
              <span>Keyboard shortcuts</span>
            </span>
            <kbd className="rounded border border-border-subtle bg-surface-sunken px-1 py-0.5 text-[10px] text-content-tertiary">
              ?
            </kbd>
          </DropdownMenuPrimitive.Item>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}

function SidebarContent({
  status,
  onNavigate,
  onOpenPalette,
  onOpenShortcuts,
}: {
  status: StudioShellStatus;
  onNavigate?: () => void;
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
}) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="flex flex-col gap-3.5">
        <div className="px-1 pt-0.5">
          <BrandMark />
        </div>

        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            onOpenPalette();
          }}
          className="flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-lg bg-surface-raised/90 px-2.5 text-xs text-content-tertiary transition-colors hover:bg-surface-raised hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Search…</span>
          </span>
          <kbd className="rounded border border-border-subtle bg-surface-sunken px-1.5 py-0.5 text-[11px] leading-none text-content-tertiary">
            ⌘K
          </kbd>
        </button>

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
                      "flex h-8 items-center justify-between gap-2 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors duration-150 select-none",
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
                          active ? "text-content-primary" : "text-content-tertiary",
                        )}
                        aria-hidden={true}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.localBadge && status.mode === "local" && (
                      <Badge tone="neutral" className="px-1.5 py-0 text-[11px]">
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

      <footer className="pt-2 hairline-t">
        <WorkspaceFooterMenu
          status={status}
          onOpenShortcuts={onOpenShortcuts}
          onNavigate={onNavigate}
        />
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
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);

  return (
    <div className="isolate flex min-h-dvh bg-surface-page text-content-primary">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-accent"
      >
        Skip to content
      </a>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        shortcutsOpen={shortcutsOpen}
        onShortcutsOpenChange={setShortcutsOpen}
      />

      {/* Desktop persistent left sidebar */}
      <aside
        aria-label="Studio navigation"
        className="hidden lg:flex w-56 shrink-0 flex-col bg-surface-sunken hairline-r"
      >
        <div className="sticky top-0 h-dvh overflow-y-auto">
          <SidebarContent
            status={status}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header bar below lg: */}
        <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-3 bg-surface-page px-4 hairline-b lg:hidden">
          <BrandMark />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Open command palette"
              onClick={() => setPaletteOpen(true)}
              className="relative inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-content-secondary hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span
                className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                aria-hidden="true"
              />
              <Search className="size-4 shrink-0" aria-hidden="true" />
            </button>

            <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
              <DialogPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  className="relative inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-content-secondary hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span
                    className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                    aria-hidden="true"
                  />
                  <Menu className="size-5 shrink-0" aria-hidden="true" />
                </button>
              </DialogPrimitive.Trigger>

              <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="studio-overlay-motion fixed inset-0 z-50 bg-surface-scrim" />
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
                    <SidebarContent
                      status={status}
                      onNavigate={() => setMobileOpen(false)}
                      onOpenPalette={() => setPaletteOpen(true)}
                      onOpenShortcuts={() => setShortcutsOpen(true)}
                    />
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
