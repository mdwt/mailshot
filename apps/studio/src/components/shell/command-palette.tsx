"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTheme } from "next-themes";
import {
  ArrowRight,
  BarChart3,
  GitBranch,
  Keyboard,
  LayoutDashboard,
  Loader2,
  Mail,
  Monitor,
  Moon,
  Plus,
  Rocket,
  Search,
  Send,
  Settings,
  Sun,
  User,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface SubscriberSuggestion {
  email: string;
  firstName?: string;
  tags?: string[];
  unsubscribed?: boolean;
  suppressed?: boolean;
}

interface PaletteItem {
  id: string;
  group: "Subscribers" | "Navigate" | "Quick actions" | "Appearance";
  label: string;
  description?: string;
  shortcut?: string[];
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  keywords?: string;
  badge?: string;
  onSelect: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shortcutsOpen: boolean;
  onShortcutsOpenChange: (open: boolean) => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  shortcutsOpen,
  onShortcutsOpenChange,
}: CommandPaletteProps) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [subscribers, setSubscribers] = React.useState<SubscriberSuggestion[]>([]);
  const [searchingSubs, setSearchingSubs] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Reset state whenever palette opens
  React.useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setSubscribers([]);
      setSearchingSubs(false);
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Global keyboard shortcuts (Cmd/Ctrl+K, /, ?, and G + letter navigation chords)
  React.useEffect(() => {
    let chordPrefix: string | null = null;
    let chordTimer: number | null = null;

    const clearChord = () => {
      chordPrefix = null;
      if (chordTimer !== null) {
        window.clearTimeout(chordTimer);
        chordTimer = null;
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onShortcutsOpenChange(false);
        onOpenChange(!open);
        return;
      }

      if (open || shortcutsOpen) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      const key = event.key.toLowerCase();

      if (key === "/") {
        const searchInput = document.querySelector<HTMLInputElement>('[data-table-search="true"]');
        if (searchInput) {
          event.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
        return;
      }

      if (event.key === "?") {
        event.preventDefault();
        onShortcutsOpenChange(true);
        return;
      }

      if (chordPrefix === "g") {
        clearChord();
        const routeMap: Record<string, string> = {
          d: "/",
          e: "/studio",
          w: "/sequences",
          b: "/broadcasts",
          u: "/subscribers",
          a: "/analytics",
          s: "/settings",
          p: "/deploy",
        };
        const target = routeMap[key];
        if (target) {
          event.preventDefault();
          router.push(target);
        }
        return;
      }

      if (key === "g") {
        chordPrefix = "g";
        chordTimer = window.setTimeout(clearChord, 900);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearChord();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, shortcutsOpen, onOpenChange, onShortcutsOpenChange, router]);

  // Debounced server-side subscriber lookup when user types 2+ chars in Cmd+K
  React.useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setSubscribers([]);
      setSearchingSubs(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingSubs(true);
      try {
        const params = new URLSearchParams({ q: trimmed, limit: "5" });
        const res = await fetch(`/api/subscribers?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as { subscribers?: SubscriberSuggestion[] };
        setSubscribers(json.subscribers ?? []);
      } catch {
        // Ignore abort / network noise inside quick search
      } finally {
        if (!controller.signal.aborted) {
          setSearchingSubs(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const navigate = React.useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router],
  );

  const staticItems = React.useMemo<PaletteItem[]>(
    () => [
      {
        id: "nav-dashboard",
        group: "Navigate",
        label: "Dashboard",
        description: "Delivery pulse, active workflows, and quick actions",
        shortcut: ["G", "D"],
        icon: LayoutDashboard,
        keywords: "home overview pulse stats",
        onSelect: () => navigate("/"),
      },
      {
        id: "nav-studio",
        group: "Navigate",
        label: "Email studio",
        description: "AI email composer, components, and template library",
        shortcut: ["G", "E"],
        icon: Mail,
        keywords: "templates design ai react email",
        onSelect: () => navigate("/studio"),
      },
      {
        id: "nav-sequences",
        group: "Navigate",
        label: "Workflows",
        description: "Automated email sequences and visual flow editor",
        shortcut: ["G", "W"],
        icon: GitBranch,
        keywords: "sequences automations flows drip",
        onSelect: () => navigate("/sequences"),
      },
      {
        id: "nav-broadcasts",
        group: "Navigate",
        label: "Broadcasts",
        description: "Send or schedule one-off campaigns to segments",
        shortcut: ["G", "B"],
        icon: Send,
        keywords: "campaigns newsletter schedule",
        onSelect: () => navigate("/broadcasts"),
      },
      {
        id: "nav-subscribers",
        group: "Navigate",
        label: "Subscribers",
        description: "Search contacts, inspect profiles, tags, and suppression",
        shortcut: ["G", "U"],
        icon: Users,
        keywords: "contacts audience people directory",
        onSelect: () => navigate("/subscribers"),
      },
      {
        id: "nav-analytics",
        group: "Navigate",
        label: "Analytics",
        description: "Deliverability, engagement trends, and template funnels",
        shortcut: ["G", "A"],
        icon: BarChart3,
        keywords: "reports metrics opens clicks bounce",
        onSelect: () => navigate("/analytics"),
      },
      {
        id: "nav-settings",
        group: "Navigate",
        label: "Settings",
        description: "AWS stack, SES identities, AI adapters, and brand kit",
        shortcut: ["G", "S"],
        icon: Settings,
        keywords: "aws ses ai bedrock anthropic brand env",
        onSelect: () => navigate("/settings"),
      },
      {
        id: "nav-deploy",
        group: "Navigate",
        label: "Deploy",
        description: "Validate, build, diff, and deploy your Mailshot stack",
        shortcut: ["G", "P"],
        icon: Rocket,
        keywords: "cdk aws cloudformation pipeline",
        onSelect: () => navigate("/deploy"),
      },
      {
        id: "action-new-email",
        group: "Quick actions",
        label: "Create new email in Studio",
        description: "Open Email studio with a fresh template canvas",
        icon: Plus,
        keywords: "compose draft template",
        onSelect: () => navigate("/studio"),
      },
      {
        id: "action-compose-broadcast",
        group: "Quick actions",
        label: "Compose broadcast",
        description: "Send or schedule a campaign to a tagged segment",
        icon: Send,
        keywords: "blast send campaign",
        onSelect: () => navigate("/broadcasts?compose=1"),
      },
      {
        id: "action-shortcuts",
        group: "Quick actions",
        label: "View keyboard shortcuts",
        description: "Navigation chords and table search shortcuts",
        shortcut: ["?"],
        icon: Keyboard,
        keywords: "hotkeys help keys",
        onSelect: () => {
          onOpenChange(false);
          onShortcutsOpenChange(true);
        },
      },
      {
        id: "theme-light",
        group: "Appearance",
        label: "Switch to Light theme",
        icon: Sun,
        keywords: "color mode bright day",
        onSelect: () => {
          setTheme("light");
          onOpenChange(false);
        },
      },
      {
        id: "theme-dark",
        group: "Appearance",
        label: "Switch to Dark theme",
        icon: Moon,
        keywords: "color mode night",
        onSelect: () => {
          setTheme("dark");
          onOpenChange(false);
        },
      },
      {
        id: "theme-system",
        group: "Appearance",
        label: "Use System theme",
        icon: Monitor,
        keywords: "color mode auto os",
        onSelect: () => {
          setTheme("system");
          onOpenChange(false);
        },
      },
    ],
    [navigate, onOpenChange, onShortcutsOpenChange, setTheme],
  );

  const items = React.useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const subscriberItems: PaletteItem[] = subscribers.map((sub) => ({
      id: `sub-${sub.email}`,
      group: "Subscribers",
      label: sub.email,
      description:
        [sub.firstName, sub.tags?.slice(0, 3).join(", ")].filter(Boolean).join(" — ") ||
        "Open subscriber profile",
      badge: sub.suppressed ? "Suppressed" : sub.unsubscribed ? "Unsubscribed" : "Active",
      icon: User,
      onSelect: () => navigate(`/subscribers/${encodeURIComponent(sub.email)}`),
    }));

    const filteredStatic = !q
      ? staticItems
      : staticItems.filter((item) => {
          const haystack =
            `${item.label} ${item.description ?? ""} ${item.keywords ?? ""}`.toLowerCase();
          return haystack.includes(q);
        });

    return [...subscriberItems, ...filteredStatic];
  }, [navigate, query, staticItems, subscribers]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query, subscribers.length]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (items.length === 0 ? 0 : (prev - 1 + items.length) % items.length));
    } else if (event.key === "Enter" && items[activeIndex]) {
      event.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  // Group items preserving order
  const grouped = React.useMemo(() => {
    const map = new Map<PaletteItem["group"], Array<{ item: PaletteItem; index: number }>>();
    items.forEach((item, index) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, index });
      map.set(item.group, list);
    });
    return [...map.entries()];
  }, [items]);

  return (
    <>
      {/* Command Palette — intentionally ZERO open/close animation for instant ⌘K response */}
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-surface-scrim" />
          <DialogPrimitive.Content
            aria-label="Command palette"
            className="fixed top-[14vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-xl bg-surface-raised shadow-overlay focus:outline-none"
          >
            <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Jump to pages, run actions, or search subscribers by email or name.
            </DialogPrimitive.Description>

            <div className="flex items-center gap-2.5 px-3.5 py-2.5 hairline-b">
              {searchingSubs ? (
                <Loader2
                  className="size-4 shrink-0 animate-spin text-accent motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <Search className="size-4 shrink-0 text-content-tertiary" aria-hidden="true" />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search subscribers, pages, or actions…"
                aria-label="Search subscribers, pages, or actions"
                className="w-full bg-transparent text-sm text-content-primary placeholder:text-content-tertiary focus:outline-none"
              />
              <kbd className="rounded border border-border-subtle bg-surface-sunken px-1.5 py-0.5 text-[11px] text-content-tertiary">
                Esc
              </kbd>
            </div>

            <div
              role="listbox"
              aria-label="Command results"
              className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5"
            >
              {grouped.length === 0 ? (
                <div className="px-3 py-8 text-center text-sm text-content-secondary">
                  {searchingSubs
                    ? "Searching subscribers…"
                    : `No matching pages, actions, or subscribers for "${query.trim()}".`}
                </div>
              ) : (
                grouped.map(([groupName, entries]) => (
                  <div key={groupName} className="mb-1 last:mb-0">
                    <p className="px-2.5 py-1.5 text-xs font-medium text-content-tertiary">
                      {groupName}
                    </p>
                    {entries.map(({ item, index }) => {
                      const Icon = item.icon;
                      const isActive = index === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={item.onSelect}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-75",
                            isActive
                              ? "bg-surface-hover text-content-primary"
                              : "text-content-secondary hover:bg-surface-hover/60",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={cn(
                                "size-4 shrink-0",
                                isActive ? "text-content-primary" : "text-content-tertiary",
                              )}
                              aria-hidden={true}
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-[0.8125rem] font-medium text-content-primary">
                                {item.label}
                              </span>
                              {item.description && (
                                <span className="block truncate text-xs text-content-tertiary">
                                  {item.description}
                                </span>
                              )}
                            </span>
                          </span>

                          <span className="flex shrink-0 items-center gap-1.5">
                            {item.badge && (
                              <Badge
                                tone={
                                  item.badge === "Active"
                                    ? "success"
                                    : item.badge === "Suppressed"
                                      ? "danger"
                                      : "warning"
                                }
                              >
                                {item.badge}
                              </Badge>
                            )}
                            {item.shortcut ? (
                              <span className="flex items-center gap-1">
                                {item.shortcut.map((key) => (
                                  <kbd
                                    key={key}
                                    className="rounded border border-border-subtle bg-surface-sunken px-1.5 py-0.5 text-[11px] leading-none text-content-tertiary"
                                  >
                                    {key}
                                  </kbd>
                                ))}
                              </span>
                            ) : isActive ? (
                              <ArrowRight
                                className="size-3.5 text-content-tertiary"
                                aria-hidden="true"
                              />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between gap-2 bg-surface-sunken/70 px-3.5 py-2 text-[11px] text-content-tertiary hairline-t">
              <span>Type an email or name to open a subscriber profile</span>
              <span className="hidden items-center gap-2 sm:inline-flex">
                <span>↑↓ move</span>
                <span>↵ open</span>
              </span>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Keyboard shortcuts reference dialog */}
      <DialogPrimitive.Root open={shortcutsOpen} onOpenChange={onShortcutsOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="studio-overlay-motion fixed inset-0 z-50 bg-surface-scrim" />
          <DialogPrimitive.Content className="studio-dialog-motion fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface-raised p-5 shadow-overlay focus:outline-none">
            <DialogPrimitive.Title className="text-base font-semibold text-content-primary">
              Keyboard shortcuts
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 text-xs text-content-secondary">
              Navigate Studio and filter tables without leaving the keyboard.
            </DialogPrimitive.Description>

            <div className="mt-4 divide-y divide-border-subtle text-xs">
              {[
                { label: "Open command palette", keys: ["⌘", "K"] },
                { label: "Focus table search", keys: ["/"] },
                { label: "Show keyboard shortcuts", keys: ["?"] },
                { label: "Go to Dashboard", keys: ["G", "D"] },
                { label: "Go to Email studio", keys: ["G", "E"] },
                { label: "Go to Workflows", keys: ["G", "W"] },
                { label: "Go to Broadcasts", keys: ["G", "B"] },
                { label: "Go to Subscribers", keys: ["G", "U"] },
                { label: "Go to Analytics", keys: ["G", "A"] },
                { label: "Go to Settings", keys: ["G", "S"] },
                { label: "Go to Deploy", keys: ["G", "P"] },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-2">
                  <span className="text-content-secondary">{row.label}</span>
                  <span className="flex items-center gap-1">
                    {row.keys.map((k) => (
                      <kbd
                        key={k}
                        className="rounded border border-border-subtle bg-surface-sunken px-1.5 py-0.5 text-[11px] text-content-primary"
                      >
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
