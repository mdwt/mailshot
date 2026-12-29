"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { TagSummary } from "@mailshot/sdk/admin";
import type {
  ActiveExecution,
  EmailEvent,
  EmailEventType,
  SendLog,
  SubscriberProfile,
  SuppressionRecord,
} from "@mailshot/shared";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Skeleton,
  type BadgeTone,
} from "@/components/ui";
import { DataTable, type DataTableColumnDef } from "@/components/ui/data-table";
import {
  StudioRequestError,
  formatFriendlyError,
  studioFetch,
  toFriendlyError,
  type FriendlyError,
} from "@/lib/errors";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

const SYSTEM_PROFILE_KEYS = new Set([
  "PK",
  "SK",
  "email",
  "firstName",
  "unsubscribed",
  "suppressed",
  "createdAt",
  "updatedAt",
  "tags",
]);

type EventFilter =
  | "all"
  | "delivery"
  | "open"
  | "click"
  | "reply"
  | "unsubscribe"
  | "bounce"
  | "complaint";

const EVENT_FILTERS: Array<{ value: EventFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "delivery", label: "Delivered" },
  { value: "open", label: "Opened" },
  { value: "click", label: "Clicked" },
  { value: "reply", label: "Replied" },
  { value: "unsubscribe", label: "Unsubscribed" },
  { value: "bounce", label: "Bounced" },
  { value: "complaint", label: "Complained" },
];

interface SubscriberProfileResponse {
  profile: SubscriberProfile;
  executions: ActiveExecution[];
  suppression: SuppressionRecord | null;
  allTags: TagSummary[];
}

interface PatchSubscriberResponse {
  updated: boolean;
  profile: SubscriberProfile | null;
  executions: ActiveExecution[];
  suppression: SuppressionRecord | null;
}

interface ToggleSubscriptionResponse {
  unsubscribed?: boolean;
  resubscribed?: boolean;
  executionsStopped?: number;
  profile: SubscriberProfile | null;
  executions: ActiveExecution[];
  suppression: SuppressionRecord | null;
}

interface HistoryPageResponse<T> {
  items: T[];
  nextCursor: string | null;
  pageSize: number;
}

interface AttributeDraftRow {
  id: string;
  key: string;
  value: string;
}

function getProfileTags(profile: SubscriberProfile): string[] {
  return Array.isArray(profile.tags)
    ? profile.tags.filter((t): t is string => typeof t === "string")
    : [];
}

function getProfileStatusMeta(profile: SubscriberProfile): {
  label: string;
  tone: BadgeTone;
} {
  if (profile.suppressed) return { label: "Suppressed", tone: "danger" };
  if (profile.unsubscribed) return { label: "Unsubscribed", tone: "warning" };
  return { label: "Active", tone: "success" };
}

function extractCustomAttributes(profile: SubscriberProfile): AttributeDraftRow[] {
  const rows: AttributeDraftRow[] = [];
  for (const [key, val] of Object.entries(profile)) {
    if (SYSTEM_PROFILE_KEYS.has(key) || val === undefined || val === null) continue;
    rows.push({
      id: `attr-${key}`,
      key,
      value: typeof val === "string" ? val : JSON.stringify(val),
    });
  }
  return rows;
}

function parseDraftAttributeValue(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function getEventMeta(type: EmailEventType): { label: string; tone: BadgeTone } {
  switch (type) {
    case "delivery":
      return { label: "Delivered", tone: "neutral" };
    case "open":
      return { label: "Opened", tone: "success" };
    case "click":
      return { label: "Clicked", tone: "accent" };
    case "reply":
      return { label: "Replied", tone: "accent" };
    case "unsubscribe":
      return { label: "Unsubscribed", tone: "warning" };
    case "bounce":
      return { label: "Bounced", tone: "danger" };
    case "complaint":
      return { label: "Complained", tone: "danger" };
    default:
      return { label: type, tone: "neutral" };
  }
}

function parseSentTimestamp(sk: string): string {
  return sk.startsWith("SENT#") ? sk.slice(5) : "";
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function serializeAttributesForCompare(firstName: string, rows: AttributeDraftRow[]): string {
  const cleanRows = rows
    .map((r) => [r.key.trim(), r.value.trim()] as const)
    .filter(([k]) => k.length > 0 && !SYSTEM_PROFILE_KEYS.has(k))
    .sort((a, b) => a[0].localeCompare(b[0]));
  return JSON.stringify({ firstName: firstName.trim(), attrs: cleanRows });
}

export interface SubscriberProfileClientProps {
  email: string;
}

export function SubscriberProfileClient({ email }: SubscriberProfileClientProps) {
  const router = useRouter();

  // Profile state
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [loadError, setLoadError] = React.useState<FriendlyError | null>(null);
  const [profile, setProfile] = React.useState<SubscriberProfile | null>(null);
  const [executions, setExecutions] = React.useState<ActiveExecution[]>([]);
  const [suppression, setSuppression] = React.useState<SuppressionRecord | null>(null);
  const [allTags, setAllTags] = React.useState<TagSummary[]>([]);

  // Editable profile details state
  const [draftFirstName, setDraftFirstName] = React.useState("");
  const [draftAttrs, setDraftAttrs] = React.useState<AttributeDraftRow[]>([]);
  const [savingProfile, setSavingProfile] = React.useState(false);

  // Tags state
  const [newTagInput, setNewTagInput] = React.useState("");
  const [addingTag, setAddingTag] = React.useState(false);
  const [removingTag, setRemovingTag] = React.useState<string | null>(null);

  // Header & status mutations
  const [togglingSub, setTogglingSub] = React.useState(false);
  const [removeSuppOpen, setRemoveSuppOpen] = React.useState(false);
  const [removingSupp, setRemovingSupp] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = React.useState("");
  const [deletingSub, setDeletingSub] = React.useState(false);

  // History tabs state
  const [historyTab, setHistoryTab] = React.useState<"sent" | "events">("sent");

  // Emails sent pagination state
  const [sentItems, setSentItems] = React.useState<SendLog[]>([]);
  const [sentPageSize, setSentPageSize] = React.useState<number>(20);
  const [sentCursorStack, setSentCursorStack] = React.useState<Array<string | undefined>>([
    undefined,
  ]);
  const [sentPageIndex, setSentPageIndex] = React.useState<number>(0);
  const [sentNextCursor, setSentNextCursor] = React.useState<string | null>(null);
  const [sentHasLoaded, setSentHasLoaded] = React.useState(false);
  const [sentFetching, setSentFetching] = React.useState(false);
  const [sentError, setSentError] = React.useState<FriendlyError | null>(null);

  // Activity & engagement pagination state
  const [eventFilter, setEventFilter] = React.useState<EventFilter>("all");
  const [eventItems, setEventItems] = React.useState<EmailEvent[]>([]);
  const [eventPageSize, setEventPageSize] = React.useState<number>(20);
  const [eventCursorStack, setEventCursorStack] = React.useState<Array<string | undefined>>([
    undefined,
  ]);
  const [eventPageIndex, setEventPageIndex] = React.useState<number>(0);
  const [eventNextCursor, setEventNextCursor] = React.useState<string | null>(null);
  const [eventHasLoaded, setEventHasLoaded] = React.useState(false);
  const [eventFetching, setEventFetching] = React.useState(false);
  const [eventError, setEventError] = React.useState<FriendlyError | null>(null);

  const sentFetchCounter = React.useRef(0);
  const eventFetchCounter = React.useRef(0);

  const syncDraftsFromProfile = React.useCallback((nextProfile: SubscriberProfile) => {
    setDraftFirstName(nextProfile.firstName ?? "");
    setDraftAttrs(extractCustomAttributes(nextProfile));
  }, []);

  const loadProfile = React.useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setLoadError(null);
    try {
      const json = await studioFetch<SubscriberProfileResponse>(
        `/api/subscribers/${encodeURIComponent(email)}`,
        { cache: "no-store" },
        "load this subscriber profile",
      );
      setProfile(json.profile);
      setExecutions(json.executions ?? []);
      setSuppression(json.suppression ?? null);
      setAllTags(json.allTags ?? []);
      syncDraftsFromProfile(json.profile);
    } catch (err) {
      if (err instanceof StudioRequestError && err.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(toFriendlyError(err, "load this subscriber profile"));
      }
    } finally {
      setLoading(false);
    }
  }, [email, syncDraftsFromProfile]);

  React.useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  // Reset sent pagination when pageSize changes
  React.useEffect(() => {
    setSentCursorStack([undefined]);
    setSentPageIndex(0);
  }, [sentPageSize]);

  // Reset event pagination when filter or pageSize changes
  React.useEffect(() => {
    setEventCursorStack([undefined]);
    setEventPageIndex(0);
  }, [eventFilter, eventPageSize]);

  const currentSentCursor = sentCursorStack[sentPageIndex];

  const loadSentHistory = React.useCallback(async () => {
    if (!profile) return;
    const requestId = ++sentFetchCounter.current;
    setSentFetching(true);
    setSentError(null);
    try {
      const params = new URLSearchParams({
        tab: "sent",
        limit: String(sentPageSize),
      });
      if (currentSentCursor) {
        params.set("cursor", currentSentCursor);
      }
      const json = await studioFetch<HistoryPageResponse<SendLog>>(
        `/api/subscribers/${encodeURIComponent(email)}/history?${params.toString()}`,
        { cache: "no-store" },
        "load sent email history",
      );
      if (requestId !== sentFetchCounter.current) return;
      setSentItems(json.items ?? []);
      setSentNextCursor(json.nextCursor ?? null);
      setSentHasLoaded(true);
    } catch (err) {
      if (requestId !== sentFetchCounter.current) return;
      setSentError(toFriendlyError(err, "load sent email history"));
      setSentHasLoaded(true);
    } finally {
      if (requestId === sentFetchCounter.current) {
        setSentFetching(false);
      }
    }
  }, [profile, email, sentPageSize, currentSentCursor]);

  const currentEventCursor = eventCursorStack[eventPageIndex];

  const loadEventHistory = React.useCallback(async () => {
    if (!profile) return;
    const requestId = ++eventFetchCounter.current;
    setEventFetching(true);
    setEventError(null);
    try {
      const params = new URLSearchParams({
        tab: "events",
        limit: String(eventPageSize),
      });
      if (eventFilter !== "all") {
        params.set("eventType", eventFilter);
      }
      if (currentEventCursor) {
        params.set("cursor", currentEventCursor);
      }
      const json = await studioFetch<HistoryPageResponse<EmailEvent>>(
        `/api/subscribers/${encodeURIComponent(email)}/history?${params.toString()}`,
        { cache: "no-store" },
        "load subscriber activity",
      );
      if (requestId !== eventFetchCounter.current) return;
      setEventItems(json.items ?? []);
      setEventNextCursor(json.nextCursor ?? null);
      setEventHasLoaded(true);
    } catch (err) {
      if (requestId !== eventFetchCounter.current) return;
      setEventError(toFriendlyError(err, "load subscriber activity"));
      setEventHasLoaded(true);
    } finally {
      if (requestId === eventFetchCounter.current) {
        setEventFetching(false);
      }
    }
  }, [profile, email, eventPageSize, eventFilter, currentEventCursor]);

  React.useEffect(() => {
    if (profile && historyTab === "sent") {
      void loadSentHistory();
    }
  }, [profile, historyTab, loadSentHistory]);

  React.useEffect(() => {
    if (profile && historyTab === "events") {
      void loadEventHistory();
    }
  }, [profile, historyTab, loadEventHistory]);

  const isProfileDirty = React.useMemo(() => {
    if (!profile) return false;
    const saved = serializeAttributesForCompare(
      profile.firstName ?? "",
      extractCustomAttributes(profile),
    );
    const current = serializeAttributesForCompare(draftFirstName, draftAttrs);
    return saved !== current;
  }, [profile, draftFirstName, draftAttrs]);

  const currentTags = React.useMemo(() => (profile ? getProfileTags(profile) : []), [profile]);

  const tagSuggestions = React.useMemo(() => {
    const attached = new Set(currentTags);
    const q = newTagInput.trim().toLowerCase();
    return allTags
      .filter((t) => !attached.has(t.tag) && (!q || t.tag.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [allTags, currentTags, newTagInput]);

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile || !isProfileDirty) return;

    const attributes: Record<string, unknown> = {};
    const keptKeys = new Set<string>();
    for (const row of draftAttrs) {
      const k = row.key.trim();
      if (!k || SYSTEM_PROFILE_KEYS.has(k)) continue;
      keptKeys.add(k);
      attributes[k] = parseDraftAttributeValue(row.value);
    }

    const originalKeys = extractCustomAttributes(profile).map((r) => r.key);
    const removedAttributes = originalKeys.filter((k) => !keptKeys.has(k));

    setSavingProfile(true);
    const toastId = toast.loading("Saving profile changes…");
    try {
      const json = await studioFetch<PatchSubscriberResponse>(
        `/api/subscribers/${encodeURIComponent(email)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: draftFirstName.trim(),
            attributes,
            removedAttributes,
          }),
        },
        "save profile changes",
      );
      if (json.profile) {
        setProfile(json.profile);
        setExecutions(json.executions ?? []);
        setSuppression(json.suppression ?? null);
        syncDraftsFromProfile(json.profile);
      }
      toast.success("Subscriber profile updated.", { id: toastId });
    } catch (err) {
      toast.error(formatFriendlyError(err, "save profile changes"), { id: toastId });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddTag = async (tagToAdd: string) => {
    const clean = tagToAdd.trim();
    if (!clean || !profile) return;
    if (currentTags.includes(clean)) {
      setNewTagInput("");
      return;
    }

    const nextTags = [...currentTags, clean];
    setAddingTag(true);
    const toastId = toast.loading(`Adding tag "${clean}"…`);
    try {
      const json = await studioFetch<PatchSubscriberResponse>(
        `/api/subscribers/${encodeURIComponent(email)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tags: nextTags }),
        },
        "add this tag",
      );
      if (json.profile) {
        setProfile(json.profile);
        setExecutions(json.executions ?? []);
        setSuppression(json.suppression ?? null);
      }
      setAllTags((prev) => {
        if (prev.some((t) => t.tag === clean)) {
          return prev.map((t) => (t.tag === clean ? { ...t, count: t.count + 1 } : t));
        }
        return [...prev, { tag: clean, count: 1 }];
      });
      setNewTagInput("");
      toast.success(`Added tag "${clean}".`, { id: toastId });
    } catch (err) {
      toast.error(formatFriendlyError(err, "add this tag"), { id: toastId });
    } finally {
      setAddingTag(false);
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!profile) return;
    const nextTags = currentTags.filter((t) => t !== tagToRemove);
    setRemovingTag(tagToRemove);
    const toastId = toast.loading(`Removing tag "${tagToRemove}"…`);
    try {
      const json = await studioFetch<PatchSubscriberResponse>(
        `/api/subscribers/${encodeURIComponent(email)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tags: nextTags }),
        },
        "remove this tag",
      );
      if (json.profile) {
        setProfile(json.profile);
        setExecutions(json.executions ?? []);
        setSuppression(json.suppression ?? null);
      }
      toast.success(`Removed tag "${tagToRemove}".`, { id: toastId });
    } catch (err) {
      toast.error(formatFriendlyError(err, "remove this tag"), { id: toastId });
    } finally {
      setRemovingTag(null);
    }
  };

  const handleToggleSubscription = async () => {
    if (!profile) return;
    const action = profile.unsubscribed ? "resubscribe" : "unsubscribe";
    setTogglingSub(true);
    const toastId = toast.loading(
      action === "unsubscribe" ? `Unsubscribing ${email}…` : `Resubscribing ${email}…`,
    );
    try {
      const json = await studioFetch<ToggleSubscriptionResponse>(
        `/api/subscribers/${encodeURIComponent(email)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        },
        action === "unsubscribe" ? "unsubscribe this contact" : "resubscribe this contact",
      );
      if (json.profile) {
        setProfile(json.profile);
        setExecutions(json.executions ?? []);
        setSuppression(json.suppression ?? null);
      }
      toast.success(
        action === "unsubscribe"
          ? json.executionsStopped
            ? `Unsubscribed ${email} and stopped ${formatNumber(json.executionsStopped)} active ${json.executionsStopped === 1 ? "workflow" : "workflows"}.`
            : `Unsubscribed ${email}.`
          : `Resubscribed ${email}.`,
        { id: toastId },
      );
    } catch (err) {
      toast.error(formatFriendlyError(err, "update subscription status"), { id: toastId });
    } finally {
      setTogglingSub(false);
    }
  };

  const handleRemoveSuppression = async () => {
    setRemovingSupp(true);
    const toastId = toast.loading(`Removing suppression for ${email}…`);
    try {
      const json = await studioFetch<{ sesCleared?: boolean }>(
        `/api/suppression?email=${encodeURIComponent(email)}`,
        { method: "DELETE" },
        "remove suppression",
      );
      setRemoveSuppOpen(false);
      setSuppression(null);
      setProfile((prev) =>
        prev ? { ...prev, suppressed: false, updatedAt: new Date().toISOString() } : prev,
      );
      toast.success(
        json.sesCleared
          ? `Removed ${email} from Mailshot and SES suppression lists.`
          : `Removed ${email} from the Mailshot suppression list.`,
        { id: toastId },
      );
    } catch (err) {
      toast.error(formatFriendlyError(err, "remove suppression"), { id: toastId });
    } finally {
      setRemovingSupp(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteConfirmEmail.trim().toLowerCase() !== email) return;
    setDeletingSub(true);
    const toastId = toast.loading(`Deleting ${email}…`);
    try {
      const json = await studioFetch<{ itemCount?: number }>(
        `/api/subscribers/${encodeURIComponent(email)}`,
        { method: "DELETE" },
        "delete this subscriber",
      );
      toast.success(`Deleted ${email} (${formatNumber(json.itemCount ?? 0)} records removed).`, {
        id: toastId,
      });
      setDeleteDialogOpen(false);
      router.push("/subscribers");
    } catch (err) {
      toast.error(formatFriendlyError(err, "delete this subscriber"), { id: toastId });
    } finally {
      setDeletingSub(false);
    }
  };

  const sentColumns = React.useMemo<DataTableColumnDef<SendLog>[]>(
    () => [
      {
        id: "subject",
        header: "Subject / Template",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-medium text-content-primary">
                {item.subject || "Untitled email"}
              </span>
              {item.templateKey ? (
                <Link
                  href={`/studio/${encodeURIComponent(item.templateKey)}`}
                  className="truncate font-sans text-xs text-accent hover:underline"
                >
                  {item.templateKey}
                </Link>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "source",
        header: "Source",
        cell: ({ row }) => {
          const seqId = row.original.sequenceId;
          if (!seqId || seqId === "fire_and_forget") {
            return <Badge tone="neutral">One-off</Badge>;
          }
          if (seqId.startsWith("broadcast") || seqId.startsWith("bc-")) {
            return (
              <div className="flex items-center gap-1.5">
                <Badge tone="neutral">Broadcast</Badge>
                <span className="truncate font-sans text-xs text-content-secondary">{seqId}</span>
              </div>
            );
          }
          return (
            <Link
              href={`/sequences/${encodeURIComponent(seqId)}`}
              className="font-sans text-xs font-medium text-content-primary hover:text-accent hover:underline"
            >
              {seqId}
            </Link>
          );
        },
      },
      {
        id: "sentAt",
        header: "Sent",
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-sans text-xs text-content-secondary tabular-nums">
            {formatDateTime(parseSentTimestamp(row.original.SK))}
          </span>
        ),
      },
    ],
    [],
  );

  const eventColumns = React.useMemo<DataTableColumnDef<EmailEvent>[]>(
    () => [
      {
        id: "event",
        header: "Event",
        cell: ({ row }) => {
          const meta = getEventMeta(row.original.eventType);
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
      {
        id: "template",
        header: "Template",
        cell: ({ row }) => {
          const evt = row.original;
          const isSyntheticUnsubscribe =
            evt.eventType === "unsubscribe" &&
            (evt.sequenceId === "studio" || evt.templateKey === "unsubscribe");
          return (
            <div className="flex min-w-0 flex-col gap-0.5">
              {isSyntheticUnsubscribe ? (
                <span className="truncate font-sans text-xs font-medium text-content-primary">
                  {evt.sequenceId === "studio" ? "Studio" : "Unsubscribe"}
                </span>
              ) : evt.templateKey ? (
                <Link
                  href={`/studio/${encodeURIComponent(evt.templateKey)}`}
                  className="truncate font-sans text-xs font-medium text-accent hover:underline"
                >
                  {evt.templateKey}
                </Link>
              ) : (
                <span className="text-xs text-content-tertiary">—</span>
              )}
              {evt.subject ? (
                <span className="max-w-[220px] truncate text-xs text-content-secondary">
                  {evt.subject}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "details",
        header: "Details",
        cell: ({ row }) => {
          const evt = row.original;
          if (evt.linkUrl && isSafeHttpUrl(evt.linkUrl)) {
            return (
              <a
                href={evt.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={evt.linkUrl}
                className="inline-flex max-w-[210px] items-center gap-1 text-xs text-accent hover:underline"
              >
                <span className="truncate">{evt.linkUrl.replace(/^https?:\/\//, "")}</span>
                <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              </a>
            );
          }
          if (evt.linkUrl) {
            return (
              <span className="block max-w-[210px] truncate text-xs text-content-secondary">
                {evt.linkUrl}
              </span>
            );
          }
          if (evt.eventType === "bounce" && evt.bounceType) {
            return (
              <span className="block max-w-[210px] truncate text-xs text-content-secondary">
                {evt.bounceType}
              </span>
            );
          }
          if (evt.userAgent) {
            return (
              <span
                title={evt.userAgent}
                className="block max-w-[210px] truncate text-xs text-content-secondary"
              >
                {evt.userAgent}
              </span>
            );
          }
          return <span className="text-xs text-content-tertiary">—</span>;
        },
      },
      {
        id: "timestamp",
        header: "Timestamp",
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-sans text-xs text-content-secondary tabular-nums">
            {formatDateTime(row.original.timestamp)}
          </span>
        ),
      },
    ],
    [],
  );

  // Loading skeleton
  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 pb-4 hairline-b">
          <Skeleton className="h-4 w-24" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-7 w-72" />
              <Skeleton className="h-4 w-56" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-8 w-20" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-5">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <div className="flex flex-col gap-4 lg:col-span-7">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  // Not found or fatal load error
  if (notFound || loadError || !profile) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <Link
            href="/subscribers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary transition-colors hover:text-content-primary"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Subscribers
          </Link>
        </div>

        <EmptyState
          title={notFound ? "Subscriber not found" : (loadError?.title ?? "Unable to load profile")}
          description={
            notFound
              ? `We couldn't find a subscriber record for ${email}. They may have been deleted or haven't been added yet.`
              : `${loadError?.message ?? "We ran into a problem loading this subscriber."}${loadError?.action ? ` ${loadError.action}` : ""}`
          }
          action={
            <Button variant="primary" asChild>
              <Link href="/subscribers">Back to Subscribers</Link>
            </Button>
          }
          secondaryAction={
            !notFound ? (
              <Button variant="secondary" onClick={() => void loadProfile()}>
                Try again
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const statusMeta = getProfileStatusMeta(profile);
  const isSuppressed = Boolean(profile.suppressed || suppression);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-3 pb-4 hairline-b">
        <div>
          <Link
            href="/subscribers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary transition-colors hover:text-content-primary"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Subscribers
          </Link>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="break-all font-sans text-xl font-semibold tracking-tight text-content-primary sm:text-2xl">
                {profile.email}
              </h1>
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-xs text-content-secondary tabular-nums">
              <span>Joined {formatDateTime(profile.createdAt, { includeTime: false })}</span>
              <span>Updated {formatDateTime(profile.updatedAt)}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isSuppressed && (
              <Button
                variant="secondary"
                size="md"
                loading={removingSupp}
                onClick={() => setRemoveSuppOpen(true)}
              >
                Remove suppression
              </Button>
            )}
            <Button
              variant="secondary"
              size="md"
              loading={togglingSub}
              onClick={() => void handleToggleSubscription()}
            >
              {profile.unsubscribed ? "Resubscribe" : "Unsubscribe"}
            </Button>
            <Button
              variant="danger"
              size="md"
              iconSide="left"
              onClick={() => {
                setDeleteConfirmEmail("");
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
              Delete
            </Button>
          </div>
        </div>
      </header>

      {/* Suppressed callout */}
      {isSuppressed && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl bg-danger-soft/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            <div className="flex flex-col gap-0.5 text-sm">
              <p className="font-medium text-content-primary">
                Delivery is currently suppressed for this address
              </p>
              <p className="text-xs text-content-secondary tabular-nums">
                {suppression
                  ? `Recorded as ${suppression.reason === "complaint" ? "a spam complaint" : "a bounce"}${suppression.bounceType ? ` (${suppression.bounceType})` : ""} on ${formatDateTime(suppression.recordedAt)}.`
                  : "This contact is flagged as suppressed and will be skipped by future sends."}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="danger"
            loading={removingSupp}
            onClick={() => setRemoveSuppOpen(true)}
          >
            Remove suppression
          </Button>
        </div>
      )}

      {/* Main two-column layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left column: Profile details, Tags, Active workflows */}
        <div className="flex flex-col gap-7 lg:col-span-5">
          {/* Profile details in recessed soft well */}
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="flex flex-col gap-4 rounded-xl bg-surface-sunken/70 p-5"
          >
            <h2 className="text-sm font-semibold text-content-primary">Profile details</h2>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-first-name">First name</Label>
              <Input
                id="profile-first-name"
                type="text"
                placeholder="Add first name"
                value={draftFirstName}
                onChange={(e) => setDraftFirstName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-content-primary">Custom attributes</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  iconSide="left"
                  onClick={() =>
                    setDraftAttrs((prev) => [
                      ...prev,
                      { id: `new-${Date.now()}-${prev.length}`, key: "", value: "" },
                    ])
                  }
                >
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  Add attribute
                </Button>
              </div>

              {draftAttrs.length === 0 ? (
                <p className="text-xs text-content-secondary">No custom attributes set.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {draftAttrs.map((row) => (
                    <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                      <Input
                        type="text"
                        aria-label="Attribute key"
                        placeholder="Key"
                        value={row.key}
                        onChange={(e) =>
                          setDraftAttrs((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, key: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      <Input
                        type="text"
                        aria-label="Attribute value"
                        placeholder="Value"
                        value={row.value}
                        onChange={(e) =>
                          setDraftAttrs((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, value: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        iconOnly
                        aria-label={`Remove ${row.key || "attribute"}`}
                        onClick={() =>
                          setDraftAttrs((prev) => prev.filter((item) => item.id !== row.id))
                        }
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end pt-1">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={savingProfile}
                disabled={!isProfileDirty || savingProfile}
              >
                Save changes
              </Button>
            </div>
          </form>

          {/* Tags hairline section */}
          <section className="flex flex-col gap-3.5 pt-6 hairline-t">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-content-primary">Tags</h2>
              <span className="font-sans text-xs text-content-tertiary tabular-nums">
                {formatNumber(currentTags.length)}
              </span>
            </div>

            {currentTags.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {currentTags.map((tag) => {
                  const isRemovingThis = removingTag === tag;
                  return (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-md bg-surface-sunken py-1 pr-1.5 pl-2.5 text-xs font-medium text-content-primary"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        disabled={Boolean(removingTag) || addingTag}
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => void handleRemoveTag(tag)}
                        className="inline-flex size-4 cursor-pointer items-center justify-center rounded text-content-tertiary transition-colors hover:bg-surface-hover hover:text-content-primary disabled:pointer-events-none disabled:opacity-50"
                      >
                        {isRemovingThis ? (
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <X className="size-3" aria-hidden="true" />
                        )}
                      </button>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-content-secondary">No tags assigned yet.</p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddTag(newTagInput);
              }}
              className="flex items-center gap-2"
            >
              <div className="min-w-0 flex-1">
                <Input
                  type="text"
                  aria-label="Add tag"
                  placeholder="Add a tag…"
                  value={newTagInput}
                  disabled={addingTag}
                  onChange={(e) => setNewTagInput(e.target.value)}
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                loading={addingTag}
                disabled={!newTagInput.trim() || addingTag}
              >
                Add
              </Button>
            </form>

            {tagSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-content-tertiary">Suggestions:</span>
                {tagSuggestions.map((item) => (
                  <button
                    key={item.tag}
                    type="button"
                    disabled={addingTag}
                    onClick={() => void handleAddTag(item.tag)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-surface-sunken/70 px-2 py-0.5 text-xs text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary disabled:pointer-events-none disabled:opacity-50"
                  >
                    <Plus className="size-3 shrink-0" aria-hidden="true" />
                    {item.tag}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Active workflows hairline section */}
          <section className="flex flex-col gap-3 pt-6 hairline-t">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-content-primary">Active workflows</h2>
              {executions.length > 0 && (
                <span className="font-sans text-xs text-content-tertiary tabular-nums">
                  {formatNumber(executions.length)}
                </span>
              )}
            </div>

            {executions.length === 0 ? (
              <p className="text-sm text-content-secondary">
                Not enrolled in any active workflows.
              </p>
            ) : (
              <ul className="flex flex-col">
                {executions.map((exec) => (
                  <li
                    key={exec.SK}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 hairline-b last:border-b-0"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Link
                        href={`/sequences/${encodeURIComponent(exec.sequenceId)}`}
                        className="truncate font-sans text-sm font-medium text-content-primary hover:text-accent hover:underline"
                      >
                        {exec.sequenceId}
                      </Link>
                      {exec.transactional && <Badge tone="accent">Transactional</Badge>}
                    </div>
                    <span className="font-sans text-xs text-content-secondary tabular-nums">
                      Started {formatDateTime(exec.startedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right column: Paginated History */}
        <section className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-content-primary">History</h2>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label="Refresh history"
              loading={
                historyTab === "sent"
                  ? sentFetching && sentHasLoaded
                  : eventFetching && eventHasLoaded
              }
              onClick={() => {
                if (historyTab === "sent") void loadSentHistory();
                else void loadEventHistory();
              }}
            >
              {!(historyTab === "sent"
                ? sentFetching && sentHasLoaded
                : eventFetching && eventHasLoaded) && (
                <RefreshCw className="size-3.5" aria-hidden="true" />
              )}
            </Button>
          </div>

          <TabsPrimitive.Root
            value={historyTab}
            onValueChange={(val) => setHistoryTab(val === "events" ? "events" : "sent")}
            className="flex flex-col gap-4"
          >
            <TabsPrimitive.List
              aria-label="Subscriber history tabs"
              className="flex items-center gap-6 hairline-b"
            >
              <TabsPrimitive.Trigger
                value="sent"
                className="relative -mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 border-transparent pb-2.5 text-sm font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=active]:border-content-primary data-[state=active]:text-content-primary"
              >
                Emails sent
              </TabsPrimitive.Trigger>
              <TabsPrimitive.Trigger
                value="events"
                className="relative -mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 border-transparent pb-2.5 text-sm font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=active]:border-content-primary data-[state=active]:text-content-primary"
              >
                Activity & engagement
              </TabsPrimitive.Trigger>
            </TabsPrimitive.List>

            {/* Emails sent tab */}
            <TabsPrimitive.Content value="sent" className="flex flex-col gap-3 focus:outline-none">
              {sentError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-xl bg-danger-soft/75 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0 text-danger"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5">
                      <p className="font-medium text-content-primary">{sentError.title}</p>
                      <p className="text-xs text-content-secondary">
                        {sentError.message}
                        {sentError.action ? ` ${sentError.action}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={sentFetching}
                    onClick={() => void loadSentHistory()}
                  >
                    Try again
                  </Button>
                </div>
              )}

              <DataTable
                ariaLabel="Emails sent to subscriber"
                columns={sentColumns}
                data={sentItems}
                isLoading={!sentHasLoaded && sentFetching}
                isFetching={sentHasLoaded && sentFetching}
                skeletonRows={6}
                pagination={{
                  mode: "cursor",
                  pageIndex: sentPageIndex,
                  pageSize: sentPageSize,
                  hasNextPage: Boolean(sentNextCursor),
                  hasPreviousPage: sentPageIndex > 0,
                  onNextPage: () => {
                    if (!sentNextCursor) return;
                    setSentCursorStack((prev) => {
                      const next = prev.slice(0, sentPageIndex + 1);
                      next.push(sentNextCursor);
                      return next;
                    });
                    setSentPageIndex((prev) => prev + 1);
                  },
                  onPreviousPage: () => {
                    if (sentPageIndex <= 0) return;
                    setSentPageIndex((prev) => prev - 1);
                  },
                  onPageSizeChange: setSentPageSize,
                  pageSizeOptions: [10, 20, 50],
                  itemCount: sentItems.length,
                }}
                emptyState={
                  <EmptyState
                    title="No emails sent yet"
                    description="Emails sent through broadcasts, workflows, or one-off triggers will appear here."
                  />
                }
              />
            </TabsPrimitive.Content>

            {/* Activity & engagement tab */}
            <TabsPrimitive.Content
              value="events"
              className="flex flex-col gap-3 focus:outline-none"
            >
              {eventError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-xl bg-danger-soft/75 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0 text-danger"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5">
                      <p className="font-medium text-content-primary">{eventError.title}</p>
                      <p className="text-xs text-content-secondary">
                        {eventError.message}
                        {eventError.action ? ` ${eventError.action}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={eventFetching}
                    onClick={() => void loadEventHistory()}
                  >
                    Try again
                  </Button>
                </div>
              )}

              <DataTable
                ariaLabel="Subscriber engagement activity"
                columns={eventColumns}
                data={eventItems}
                isLoading={!eventHasLoaded && eventFetching}
                isFetching={eventHasLoaded && eventFetching}
                skeletonRows={6}
                filters={
                  <div
                    role="group"
                    aria-label="Filter by event type"
                    className="inline-flex flex-wrap items-center gap-1"
                  >
                    {EVENT_FILTERS.map((opt) => {
                      const active = eventFilter === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setEventFilter(opt.value)}
                          className={cn(
                            "inline-flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-xs font-medium transition-colors",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "bg-surface-sunken text-content-secondary hover:bg-surface-hover hover:text-content-primary",
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                }
                pagination={{
                  mode: "cursor",
                  pageIndex: eventPageIndex,
                  pageSize: eventPageSize,
                  hasNextPage: Boolean(eventNextCursor),
                  hasPreviousPage: eventPageIndex > 0,
                  onNextPage: () => {
                    if (!eventNextCursor) return;
                    setEventCursorStack((prev) => {
                      const next = prev.slice(0, eventPageIndex + 1);
                      next.push(eventNextCursor);
                      return next;
                    });
                    setEventPageIndex((prev) => prev + 1);
                  },
                  onPreviousPage: () => {
                    if (eventPageIndex <= 0) return;
                    setEventPageIndex((prev) => prev - 1);
                  },
                  onPageSizeChange: setEventPageSize,
                  pageSizeOptions: [10, 20, 50],
                  itemCount: eventItems.length,
                }}
                emptyState={
                  eventFilter !== "all" ? (
                    <EmptyState
                      title="No matching activity"
                      description="No events of this type have been recorded for this subscriber."
                      action={
                        <Button variant="secondary" size="sm" onClick={() => setEventFilter("all")}>
                          Show all events
                        </Button>
                      }
                    />
                  ) : (
                    <EmptyState
                      title="No engagement activity yet"
                      description="Deliveries, opens, clicks, replies, unsubscribes, bounces, and complaints appear here as events are recorded."
                    />
                  )
                }
              />
            </TabsPrimitive.Content>
          </TabsPrimitive.Root>
        </section>
      </div>

      {/* Remove Suppression Confirmation Dialog */}
      <Dialog
        open={removeSuppOpen}
        onOpenChange={(open) => {
          if (!open && !removingSupp) setRemoveSuppOpen(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove suppression</DialogTitle>
            <DialogDescription>
              This clears the suppression flag for {email} in Mailshot and attempts to remove it
              from Amazon SES so future emails can be delivered.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              type="button"
              disabled={removingSupp}
              onClick={() => setRemoveSuppOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger-solid"
              type="button"
              loading={removingSupp}
              onClick={() => void handleRemoveSuppression()}
            >
              Remove suppression
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Subscriber Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && !deletingSub) setDeleteDialogOpen(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete subscriber</DialogTitle>
            <DialogDescription>
              This permanently erases {email}, removes all tag memberships, stops active workflows,
              and deletes engagement history. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleConfirmDelete();
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delete-confirm-email">Type {email} to confirm</Label>
              <Input
                id="delete-confirm-email"
                type="email"
                autoFocus
                placeholder={email}
                value={deleteConfirmEmail}
                onChange={(e) => setDeleteConfirmEmail(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                variant="secondary"
                type="button"
                disabled={deletingSub}
                onClick={() => setDeleteDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="danger-solid"
                type="submit"
                loading={deletingSub}
                disabled={deleteConfirmEmail.trim().toLowerCase() !== email}
              >
                Delete permanently
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
