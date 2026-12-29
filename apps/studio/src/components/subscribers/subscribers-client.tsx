"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, RefreshCw, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import type { BulkImportResult, SubscriberDetail, TagSummary } from "@mailshot/sdk/admin";
import type {
  EmailEvent,
  EmailEventType,
  Subscriber,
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
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  type BadgeTone,
} from "@/components/ui";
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

type StatusFilter = "all" | "active" | "unsubscribed" | "suppressed";

interface SubscribersListResponse {
  configured: boolean;
  missing?: string[];
  error?: string;
  subscribers: SubscriberProfile[];
}

interface TagsResponse {
  configured: boolean;
  tags: TagSummary[];
}

interface SuppressionResponse {
  configured: boolean;
  suppressions: SuppressionRecord[];
  error?: string;
}

interface SubscriberDetailResponse {
  detail: SubscriberDetail;
  events: EmailEvent[];
  error?: string;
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

function getEventTone(type: EmailEventType): BadgeTone {
  switch (type) {
    case "delivery":
      return "neutral";
    case "open":
      return "success";
    case "click":
      return "accent";
    case "reply":
      return "accent";
    case "bounce":
      return "danger";
    case "complaint":
      return "danger";
    default:
      return "neutral";
  }
}

function extractEmailFromPk(pk: string): string {
  return pk.startsWith("SUB#") ? pk.slice(4) : pk;
}

function extractCustomAttributes(profile: SubscriberProfile): AttributeDraftRow[] {
  const rows: AttributeDraftRow[] = [];
  for (const [key, val] of Object.entries(profile)) {
    if (SYSTEM_PROFILE_KEYS.has(key) || val === undefined) continue;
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

/**
 * RFC-4180 aware lightweight CSV parser handling quoted fields and escaped quotes.
 */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function parseCsvSubscribers(
  csvText: string,
  defaultTags: string[],
): { headers: string[]; subscribers: Subscriber[]; error?: string } {
  const rows = parseCsvRows(csvText.trim());
  if (rows.length === 0) {
    return { headers: [], subscribers: [] };
  }

  const headers = rows[0]!.map((h) => h.trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());
  const emailIdx = lowerHeaders.findIndex((h) => h === "email");
  if (emailIdx === -1) {
    return {
      headers,
      subscribers: [],
      error: 'CSV header row must include an "email" column.',
    };
  }

  const firstNameIdx = lowerHeaders.findIndex(
    (h) => h === "firstname" || h === "first_name" || h === "name",
  );
  const tagsIdx = lowerHeaders.findIndex((h) => h === "tags");

  const subscribers: Subscriber[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r]!;
    const email = (cols[emailIdx] ?? "").trim().toLowerCase();
    if (!email) continue;

    const firstName = firstNameIdx >= 0 ? (cols[firstNameIdx] ?? "").trim() : "";

    const rowTags: string[] = [...defaultTags];
    if (tagsIdx >= 0 && cols[tagsIdx]) {
      const parsedTags = cols[tagsIdx]!.split(/[;|]/)
        .map((t) => t.trim())
        .filter(Boolean);
      rowTags.push(...parsedTags);
    }

    const attributes: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c += 1) {
      if (c === emailIdx || c === firstNameIdx || c === tagsIdx) continue;
      const key = headers[c];
      const val = cols[c];
      if (!key || !val) continue;
      attributes[key] = parseDraftAttributeValue(val);
    }

    const uniqueTags = [...new Set(rowTags)];
    subscribers.push({
      email,
      firstName,
      ...(uniqueTags.length > 0 ? { tags: uniqueTags } : {}),
      ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
    });
  }

  return { headers, subscribers };
}

export function SubscribersClient() {
  const [activeTab, setActiveTab] = React.useState<"directory" | "suppression">("directory");
  const [configured, setConfigured] = React.useState<boolean>(true);
  const [configError, setConfigError] = React.useState<string | null>(null);

  // Directory filters & data
  const [emailInput, setEmailInput] = React.useState("");
  const [debouncedEmail, setDebouncedEmail] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [tagFilter, setTagFilter] = React.useState<string>("__all__");
  const [subscribers, setSubscribers] = React.useState<SubscriberProfile[]>([]);
  const [tags, setTags] = React.useState<TagSummary[]>([]);
  const [dirLoading, setDirLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  // Suppression list data
  const [suppressions, setSuppressions] = React.useState<SuppressionRecord[]>([]);
  const [suppLoading, setSuppLoading] = React.useState(false);
  const [removeSuppTarget, setRemoveSuppTarget] = React.useState<string | null>(null);
  const [removingSupp, setRemovingSupp] = React.useState(false);

  // Add subscriber dialog
  const [addOpen, setAddOpen] = React.useState(false);
  const [addEmail, setAddEmail] = React.useState("");
  const [addFirstName, setAddFirstName] = React.useState("");
  const [addTags, setAddTags] = React.useState("");
  const [addAttrsJson, setAddAttrsJson] = React.useState("");
  const [addError, setAddError] = React.useState<string | null>(null);
  const [addSaving, setAddSaving] = React.useState(false);

  // Bulk CSV import dialog
  const [importOpen, setImportOpen] = React.useState(false);
  const [csvText, setCsvText] = React.useState("");
  const [defaultTagsInput, setDefaultTagsInput] = React.useState("");
  const [importing, setImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<BulkImportResult | null>(null);
  const [isDraggingFile, setIsDraggingFile] = React.useState(false);

  // Subscriber detail dialog
  const [selectedEmail, setSelectedEmail] = React.useState<string | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detail, setDetail] = React.useState<SubscriberDetail | null>(null);
  const [detailEvents, setDetailEvents] = React.useState<EmailEvent[]>([]);
  const [draftFirstName, setDraftFirstName] = React.useState("");
  const [draftTags, setDraftTags] = React.useState<string[]>([]);
  const [newTagInput, setNewTagInput] = React.useState("");
  const [draftAttrs, setDraftAttrs] = React.useState<AttributeDraftRow[]>([]);
  const [savingDetail, setSavingDetail] = React.useState(false);
  const [togglingSub, setTogglingSub] = React.useState(false);

  // GDPR delete confirmation dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = React.useState("");
  const [deletingSub, setDeletingSub] = React.useState(false);

  // 300ms debounce on email search
  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedEmail(emailInput.trim().toLowerCase());
    }, 300);
    return () => window.clearTimeout(handle);
  }, [emailInput]);

  const loadTags = React.useCallback(async () => {
    try {
      const res = await fetch("/api/tags", { cache: "no-store" });
      const json = (await res.json()) as TagsResponse;
      if (json.configured) {
        setTags(json.tags ?? []);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const loadDirectory = React.useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setDirLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedEmail) {
          params.set("email", debouncedEmail);
        } else {
          params.set("status", statusFilter);
          params.set("limit", "50");
          if (tagFilter !== "__all__") {
            params.set("tag", tagFilter);
          }
        }
        const res = await fetch(`/api/subscribers?${params.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as SubscribersListResponse;
        setConfigured(json.configured);
        setConfigError(json.error ?? null);
        setSubscribers(json.subscribers ?? []);
      } catch {
        toast.error("Unable to load subscribers.");
      } finally {
        setDirLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedEmail, statusFilter, tagFilter],
  );

  const loadSuppressions = React.useCallback(async () => {
    setSuppLoading(true);
    try {
      const res = await fetch("/api/suppression", { cache: "no-store" });
      const json = (await res.json()) as SuppressionResponse;
      if (!json.configured) {
        setConfigured(false);
        setConfigError(json.error ?? null);
      }
      setSuppressions(json.suppressions ?? []);
    } catch {
      toast.error("Unable to load suppression list.");
    } finally {
      setSuppLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadTags();
  }, [loadTags]);

  React.useEffect(() => {
    void loadDirectory(false);
  }, [loadDirectory]);

  React.useEffect(() => {
    if (activeTab === "suppression") {
      void loadSuppressions();
    }
  }, [activeTab, loadSuppressions]);

  const handleRefresh = async () => {
    await Promise.all([
      loadDirectory(true),
      loadTags(),
      activeTab === "suppression" ? loadSuppressions() : Promise.resolve(),
    ]);
  };

  // Add subscriber handler
  const handleAddSubscriber = async (event: React.FormEvent) => {
    event.preventDefault();
    setAddError(null);

    let parsedAttrs: Record<string, unknown> | undefined;
    if (addAttrsJson.trim()) {
      try {
        const parsed: unknown = JSON.parse(addAttrsJson);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setAddError("Attributes must be a valid JSON object.");
          return;
        }
        parsedAttrs = parsed as Record<string, unknown>;
      } catch {
        setAddError("Attributes JSON could not be parsed.");
        return;
      }
    }

    const parsedTags = addTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    setAddSaving(true);
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriber: {
            email: addEmail.trim().toLowerCase(),
            firstName: addFirstName.trim(),
            ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
            ...(parsedAttrs ? { attributes: parsedAttrs } : {}),
          },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAddError(json.error ?? "Failed to save subscriber.");
        return;
      }
      toast.success(`Saved ${addEmail.trim().toLowerCase()}.`);
      setAddOpen(false);
      setAddEmail("");
      setAddFirstName("");
      setAddTags("");
      setAddAttrsJson("");
      await Promise.all([loadDirectory(true), loadTags()]);
    } catch {
      setAddError("Network error while saving subscriber.");
    } finally {
      setAddSaving(false);
    }
  };

  // CSV parsing memo
  const parsedDefaultTags = React.useMemo(
    () =>
      defaultTagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [defaultTagsInput],
  );

  const csvPreview = React.useMemo(
    () => parseCsvSubscribers(csvText, parsedDefaultTags),
    [csvText, parsedDefaultTags],
  );

  const handleCsvFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result);
        setImportResult(null);
      }
    };
    reader.readAsText(file);
  };

  const handleBulkImport = async () => {
    if (csvPreview.subscribers.length === 0) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscribers: csvPreview.subscribers }),
      });
      const json = (await res.json()) as BulkImportResult & { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Bulk import failed.");
        return;
      }
      setImportResult({
        imported: json.imported ?? 0,
        failed: json.failed ?? [],
      });
      toast.success(`Imported ${formatNumber(json.imported ?? 0)} subscribers.`);
      await Promise.all([loadDirectory(true), loadTags()]);
    } catch {
      toast.error("Network error during CSV import.");
    } finally {
      setImporting(false);
    }
  };

  // Open subscriber detail
  const openDetail = async (email: string) => {
    setSelectedEmail(email);
    setDetail(null);
    setDetailEvents([]);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/subscribers/${encodeURIComponent(email)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as SubscriberDetailResponse;
      if (!res.ok || !json.detail?.profile) {
        toast.error(json.error ?? "Unable to load subscriber details.");
        setSelectedEmail(null);
        return;
      }
      setDetail(json.detail);
      setDetailEvents(json.events ?? []);
      setDraftFirstName(json.detail.profile.firstName ?? "");
      setDraftTags(getProfileTags(json.detail.profile));
      setDraftAttrs(extractCustomAttributes(json.detail.profile));
      setNewTagInput("");
    } catch {
      toast.error("Unable to load subscriber details.");
      setSelectedEmail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const addDraftTag = () => {
    const t = newTagInput.trim();
    if (!t) return;
    if (!draftTags.includes(t)) {
      setDraftTags((prev) => [...prev, t]);
    }
    setNewTagInput("");
  };

  const handleSaveDetail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedEmail) return;
    setSavingDetail(true);

    const attributes: Record<string, unknown> = {};
    for (const row of draftAttrs) {
      const k = row.key.trim();
      if (!k || SYSTEM_PROFILE_KEYS.has(k)) continue;
      attributes[k] = parseDraftAttributeValue(row.value);
    }

    try {
      const res = await fetch(`/api/subscribers/${encodeURIComponent(selectedEmail)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: draftFirstName,
          attributes,
          tags: draftTags,
        }),
      });
      const json = (await res.json()) as SubscriberDetailResponse;
      if (!res.ok) {
        toast.error(json.error ?? "Failed to update subscriber.");
        return;
      }
      if (json.detail) {
        setDetail(json.detail);
        if (json.detail.profile) {
          setDraftFirstName(json.detail.profile.firstName ?? "");
          setDraftTags(getProfileTags(json.detail.profile));
          setDraftAttrs(extractCustomAttributes(json.detail.profile));
        }
      }
      toast.success("Subscriber profile updated.");
      await Promise.all([loadDirectory(true), loadTags()]);
    } catch {
      toast.error("Network error while updating subscriber.");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleToggleSubscription = async () => {
    if (!selectedEmail || !detail?.profile) return;
    const action = detail.profile.unsubscribed ? "resubscribe" : "unsubscribe";
    setTogglingSub(true);
    try {
      const res = await fetch(`/api/subscribers/${encodeURIComponent(selectedEmail)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as {
        error?: string;
        executionsStopped?: number;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to update subscription status.");
        return;
      }
      toast.success(
        action === "unsubscribe"
          ? `Unsubscribed ${selectedEmail}.`
          : `Resubscribed ${selectedEmail}.`,
      );
      await Promise.all([openDetail(selectedEmail), loadDirectory(true)]);
    } catch {
      toast.error("Network error updating subscription status.");
    } finally {
      setTogglingSub(false);
    }
  };

  const handleConfirmGdprDelete = async () => {
    if (!selectedEmail || deleteConfirmEmail.trim().toLowerCase() !== selectedEmail) {
      return;
    }
    setDeletingSub(true);
    try {
      const res = await fetch(`/api/subscribers/${encodeURIComponent(selectedEmail)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as {
        error?: string;
        itemCount?: number;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to delete subscriber.");
        return;
      }
      toast.success(
        `Erased ${selectedEmail} (${formatNumber(json.itemCount ?? 0)} records deleted).`,
      );
      setDeleteDialogOpen(false);
      setDeleteConfirmEmail("");
      setSelectedEmail(null);
      await Promise.all([loadDirectory(true), loadTags()]);
    } catch {
      toast.error("Network error deleting subscriber.");
    } finally {
      setDeletingSub(false);
    }
  };

  const handleConfirmRemoveSuppression = async () => {
    if (!removeSuppTarget) return;
    setRemovingSupp(true);
    try {
      const res = await fetch(`/api/suppression?email=${encodeURIComponent(removeSuppTarget)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as {
        error?: string;
        sesCleared?: boolean;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to remove suppression.");
        return;
      }
      toast.success(
        json.sesCleared
          ? `Removed ${removeSuppTarget} from Mailshot and SES suppression lists.`
          : `Removed ${removeSuppTarget} from Mailshot suppression list.`,
      );
      setRemoveSuppTarget(null);
      await Promise.all([loadSuppressions(), loadDirectory(true)]);
    } catch {
      toast.error("Network error removing suppression.");
    } finally {
      setRemovingSupp(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Subscribers"
        description="Search profiles, manage tags and custom attributes, import CSV lists, and review suppressed addresses."
        action={
          <>
            <Button
              variant="secondary"
              size="md"
              iconSide="left"
              loading={refreshing}
              onClick={() => void handleRefresh()}
            >
              {!refreshing && <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="md"
              iconSide="left"
              disabled={!configured}
              onClick={() => {
                setCsvText("");
                setDefaultTagsInput("");
                setImportResult(null);
                setImportOpen(true);
              }}
            >
              <Upload className="size-4 shrink-0" aria-hidden="true" />
              Import CSV
            </Button>
            <Button
              variant="primary"
              size="md"
              iconSide="left"
              disabled={!configured}
              onClick={() => {
                setAddError(null);
                setAddOpen(true);
              }}
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              Add subscriber
            </Button>
          </>
        }
      />

      {!configured ? (
        <EmptyState
          title="Connect your AWS stack to manage subscribers"
          description={
            configError ??
            "Configure your Mailshot stack environment variables in Settings to query DynamoDB subscribers and suppression records."
          }
          action={
            <Button variant="primary" asChild>
              <Link href="/settings">Open settings</Link>
            </Button>
          }
        />
      ) : (
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val === "suppression" ? "suppression" : "directory")}
          className="flex flex-col gap-5"
        >
          <TabsList>
            <TabsTrigger value="directory">Directory</TabsTrigger>
            <TabsTrigger value="suppression">
              Suppression list
              {suppressions.length > 0 && (
                <span className="ml-1 text-xs text-content-tertiary tabular-nums">
                  {formatNumber(suppressions.length)}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Directory Tab */}
          <TabsContent value="directory" className="flex flex-col gap-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setDebouncedEmail(emailInput.trim().toLowerCase());
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-12"
            >
              <div className="flex flex-col gap-1.5 sm:col-span-6">
                <Label htmlFor="sub-search-email">Exact email lookup</Label>
                <Input
                  id="sub-search-email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="alice@example.com"
                  leadingIcon={<Search className="size-4 shrink-0" />}
                  trailingAction={
                    emailInput ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label="Clear search"
                        onClick={() => {
                          setEmailInput("");
                          setDebouncedEmail("");
                        }}
                      >
                        <X className="size-3.5 shrink-0" aria-hidden="true" />
                      </Button>
                    ) : undefined
                  }
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-3">
                <Label htmlFor="sub-status-filter">Status</Label>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v as StatusFilter)}
                  disabled={Boolean(debouncedEmail)}
                >
                  <SelectTrigger id="sub-status-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="unsubscribed">Unsubscribed</SelectItem>
                    <SelectItem value="suppressed">Suppressed</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-3">
                <Label htmlFor="sub-tag-filter">Tag</Label>
                <Select
                  value={tagFilter}
                  onValueChange={setTagFilter}
                  disabled={Boolean(debouncedEmail)}
                >
                  <SelectTrigger id="sub-tag-filter">
                    <SelectValue placeholder="All tags" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All tags</SelectItem>
                    {tags.map((t) => (
                      <SelectItem key={t.tag} value={t.tag}>
                        {t.tag} ({formatNumber(t.count)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </form>

            {dirLoading ? (
              <div className="flex flex-col gap-3">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-12 w-full" />
                ))}
              </div>
            ) : subscribers.length === 0 ? (
              <EmptyState
                title={
                  debouncedEmail
                    ? `No subscriber found for ${debouncedEmail}`
                    : "No matching subscribers"
                }
                description={
                  debouncedEmail
                    ? "Exact email lookup returned no profile in DynamoDB. Check spelling or add this subscriber."
                    : "Try clearing filters, or add subscribers individually or via CSV import."
                }
                action={
                  debouncedEmail || statusFilter !== "all" || tagFilter !== "__all__" ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEmailInput("");
                        setDebouncedEmail("");
                        setStatusFilter("all");
                        setTagFilter("__all__");
                      }}
                    >
                      Reset filters
                    </Button>
                  ) : (
                    <Button variant="primary" iconSide="left" onClick={() => setAddOpen(true)}>
                      <Plus className="size-4 shrink-0" aria-hidden="true" />
                      Add subscriber
                    </Button>
                  )
                }
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell>Email</TableHeaderCell>
                      <TableHeaderCell>First name</TableHeaderCell>
                      <TableHeaderCell>Status</TableHeaderCell>
                      <TableHeaderCell>Tags</TableHeaderCell>
                      <TableHeaderCell>Created</TableHeaderCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {subscribers.map((sub) => {
                      const statusMeta = getProfileStatusMeta(sub);
                      const subTags = getProfileTags(sub);
                      return (
                        <TableRow
                          key={sub.PK}
                          onClick={() => void openDetail(sub.email)}
                          className="cursor-pointer hover:bg-surface-hover/60"
                        >
                          <TableCell className="font-mono text-xs text-content-primary">
                            {sub.email}
                          </TableCell>
                          <TableCell className="text-content-primary">
                            {sub.firstName || "—"}
                          </TableCell>
                          <TableCell>
                            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          </TableCell>
                          <TableCell>
                            {subTags.length === 0 ? (
                              <span className="text-content-tertiary">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {subTags.slice(0, 4).map((tag) => (
                                  <Badge key={tag} tone="neutral">
                                    {tag}
                                  </Badge>
                                ))}
                                {subTags.length > 4 && (
                                  <Badge tone="neutral">+{subTags.length - 4}</Badge>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-content-secondary tabular-nums">
                            {formatDateTime(sub.createdAt, {
                              includeTime: false,
                            })}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </TabsContent>

          {/* Suppression List Tab */}
          <TabsContent value="suppression" className="flex flex-col gap-5">
            {suppLoading ? (
              <div className="flex flex-col gap-3">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-12 w-full" />
                ))}
              </div>
            ) : suppressions.length === 0 ? (
              <EmptyState
                title="Suppression list is clear"
                description="Hard bounces and spam complaints are automatically recorded here to protect your SES sender reputation."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell>Email</TableHeaderCell>
                      <TableHeaderCell>Reason</TableHeaderCell>
                      <TableHeaderCell>Bounce type</TableHeaderCell>
                      <TableHeaderCell>Recorded</TableHeaderCell>
                      <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {suppressions.map((rec) => {
                      const email = extractEmailFromPk(rec.PK);
                      return (
                        <TableRow key={rec.PK}>
                          <TableCell className="font-mono text-xs text-content-primary">
                            {email}
                          </TableCell>
                          <TableCell>
                            <Badge tone={rec.reason === "complaint" ? "danger" : "warning"}>
                              {rec.reason === "complaint" ? "Complaint" : "Bounce"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-content-secondary">
                            {rec.bounceType ?? "—"}
                          </TableCell>
                          <TableCell className="text-content-secondary tabular-nums">
                            {formatDateTime(rec.recordedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setRemoveSuppTarget(email)}
                            >
                              Remove suppression
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </TabsContent>
        </Tabs>
      )}

      {/* Add Subscriber Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add subscriber</DialogTitle>
            <DialogDescription>
              Create or update a subscriber profile in DynamoDB along with tags and custom LiquidJS
              attributes.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddSubscriber} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-email" required>
                Email address
              </Label>
              <Input
                id="add-sub-email"
                type="email"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="alex@company.com"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-firstname">First name</Label>
              <Input
                id="add-sub-firstname"
                value={addFirstName}
                onChange={(e) => setAddFirstName(e.target.value)}
                placeholder="Alex"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-tags" hint="Comma-separated">
                Tags
              </Label>
              <Input
                id="add-sub-tags"
                value={addTags}
                onChange={(e) => setAddTags(e.target.value)}
                placeholder="newsletter, beta, pro"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-attrs" hint="Optional JSON object">
                Custom attributes
              </Label>
              <Textarea
                id="add-sub-attrs"
                value={addAttrsJson}
                onChange={(e) => setAddAttrsJson(e.target.value)}
                placeholder='{"plan": "pro", "company": "Acme"}'
                className="font-mono text-xs"
              />
            </div>

            {addError && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {addError}
              </p>
            )}

            <DialogFooter>
              <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={addSaving}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={addSaving}>
                Save subscriber
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk CSV Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import subscribers from CSV</DialogTitle>
            <DialogDescription>
              Drop a <code className="font-mono">.csv</code> file or paste CSV rows with an{" "}
              <code className="font-mono">email</code> header. Extra columns become custom
              attributes.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const file = e.dataTransfer.files[0];
                if (file) handleCsvFile(file);
              }}
              className={cn(
                "flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center",
                isDraggingFile
                  ? "border-accent bg-accent-soft/40"
                  : "border-border-strong bg-surface-sunken/60",
              )}
            >
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium text-content-primary">Drop a CSV file here</p>
                <p className="text-xs text-content-secondary">
                  Example headers: <code className="font-mono">email,firstName,plan,tags</code>
                </p>
              </div>
              <label className="inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-lg bg-surface-raised px-2.5 text-sm font-medium text-content-primary shadow-raised hover:bg-surface-hover">
                <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                Choose file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleCsvFile(file);
                  }}
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="csv-textarea">CSV data</Label>
              <Textarea
                id="csv-textarea"
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setImportResult(null);
                }}
                placeholder={
                  "email,firstName,plan\nalice@example.com,Alice,pro\nbob@example.com,Bob,starter"
                }
                className="min-h-28 font-mono text-xs"
                submitOnModEnter={false}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="csv-default-tags" hint="Applied to all imported rows">
                Default tags
              </Label>
              <Input
                id="csv-default-tags"
                value={defaultTagsInput}
                onChange={(e) => setDefaultTagsInput(e.target.value)}
                placeholder="imported-2026, newsletter"
              />
            </div>

            {csvPreview.error && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {csvPreview.error}
              </p>
            )}

            {csvPreview.subscribers.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-content-secondary">
                    Preview (first {Math.min(5, csvPreview.subscribers.length)} of{" "}
                    <span className="tabular-nums">
                      {formatNumber(csvPreview.subscribers.length)}
                    </span>{" "}
                    rows)
                  </p>
                  <Badge tone="neutral">{formatNumber(csvPreview.subscribers.length)} ready</Badge>
                </div>
                <div className="overflow-x-auto rounded-lg border border-border-subtle">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell className="pl-3">Email</TableHeaderCell>
                        <TableHeaderCell>First name</TableHeaderCell>
                        <TableHeaderCell>Tags</TableHeaderCell>
                        <TableHeaderCell className="pr-3">Attributes</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {csvPreview.subscribers.slice(0, 5).map((row, idx) => (
                        <TableRow key={`${row.email}-${idx}`}>
                          <TableCell className="pl-3 font-mono text-xs">{row.email}</TableCell>
                          <TableCell className="text-xs">{row.firstName || "—"}</TableCell>
                          <TableCell className="text-xs text-content-secondary">
                            {row.tags?.join(", ") || "—"}
                          </TableCell>
                          <TableCell className="pr-3 font-mono text-xs text-content-secondary">
                            {row.attributes ? JSON.stringify(row.attributes) : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {importResult && (
              <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-sunken p-3.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success">{formatNumber(importResult.imported)} imported</Badge>
                  {importResult.failed.length > 0 && (
                    <Badge tone="danger">{formatNumber(importResult.failed.length)} failed</Badge>
                  )}
                </div>
                {importResult.failed.length > 0 && (
                  <ul className="mt-1 flex max-h-28 flex-col gap-1 overflow-y-auto font-mono text-xs text-danger">
                    {importResult.failed.map((f, i) => (
                      <li key={`${f.email}-${i}`}>
                        {f.email || "(empty)"}: {f.error}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={importing}>
              Close
            </Button>
            <Button
              variant="primary"
              loading={importing}
              disabled={csvPreview.subscribers.length === 0 || Boolean(csvPreview.error)}
              onClick={() => void handleBulkImport()}
            >
              Import {formatNumber(csvPreview.subscribers.length)}{" "}
              {csvPreview.subscribers.length === 1 ? "subscriber" : "subscribers"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Subscriber Detail Dialog */}
      <Dialog
        open={selectedEmail !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedEmail(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">{selectedEmail}</DialogTitle>
            <DialogDescription>
              Manage profile fields, tags, active sequences, and engagement history.
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !detail?.profile ? (
            <div className="flex flex-col gap-3 py-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {/* Status bar + subscribe/unsubscribe action */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-sunken px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={getProfileStatusMeta(detail.profile).tone}>
                    {getProfileStatusMeta(detail.profile).label}
                  </Badge>
                  {detail.suppression && (
                    <Badge tone="danger">
                      {detail.suppression.reason}
                      {detail.suppression.bounceType ? ` (${detail.suppression.bounceType})` : ""}
                    </Badge>
                  )}
                  <span className="text-xs text-content-tertiary tabular-nums">
                    Added {formatDateTime(detail.profile.createdAt, { includeTime: false })}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={togglingSub}
                  onClick={() => void handleToggleSubscription()}
                >
                  {detail.profile.unsubscribed ? "Resubscribe" : "Unsubscribe"}
                </Button>
              </div>

              {/* Editable Profile & Tags */}
              <form onSubmit={handleSaveDetail} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="detail-first-name">First name</Label>
                  <Input
                    id="detail-first-name"
                    value={draftFirstName}
                    onChange={(e) => setDraftFirstName(e.target.value)}
                  />
                </div>

                {/* Tags editor */}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="detail-new-tag">Tags</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {draftTags.length === 0 ? (
                      <span className="text-xs text-content-tertiary">No tags assigned</span>
                    ) : (
                      draftTags.map((tag) => (
                        <Badge
                          key={tag}
                          tone="accent"
                          trailingIcon={
                            <button
                              type="button"
                              aria-label={`Remove tag ${tag}`}
                              onClick={() => setDraftTags((prev) => prev.filter((t) => t !== tag))}
                              className="cursor-pointer rounded hover:text-content-primary"
                            >
                              <X className="size-3 shrink-0" aria-hidden="true" />
                            </button>
                          }
                        >
                          {tag}
                        </Badge>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Input
                        id="detail-new-tag"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addDraftTag();
                          }
                        }}
                        placeholder="Add tag…"
                      />
                    </div>
                    <Button
                      variant="secondary"
                      onClick={addDraftTag}
                      disabled={!newTagInput.trim()}
                    >
                      Add
                    </Button>
                  </div>
                </div>

                {/* Custom attributes editor */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-content-primary">
                      Custom attributes
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      iconSide="left"
                      onClick={() =>
                        setDraftAttrs((prev) => [
                          ...prev,
                          { id: `new-${Date.now()}`, key: "", value: "" },
                        ])
                      }
                    >
                      <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                      Add attribute
                    </Button>
                  </div>
                  {draftAttrs.length === 0 ? (
                    <p className="text-xs text-content-tertiary">
                      No custom attributes stored on this profile.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {draftAttrs.map((row, idx) => (
                        <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                          <div className="flex flex-col gap-1">
                            <Label htmlFor={`sub-attr-k-${row.id}`}>Key {idx + 1}</Label>
                            <Input
                              id={`sub-attr-k-${row.id}`}
                              value={row.key}
                              onChange={(e) =>
                                setDraftAttrs((prev) =>
                                  prev.map((item) =>
                                    item.id === row.id ? { ...item, key: e.target.value } : item,
                                  ),
                                )
                              }
                              className="font-mono"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <Label htmlFor={`sub-attr-v-${row.id}`}>Value</Label>
                            <Input
                              id={`sub-attr-v-${row.id}`}
                              value={row.value}
                              onChange={(e) =>
                                setDraftAttrs((prev) =>
                                  prev.map((item) =>
                                    item.id === row.id ? { ...item, value: e.target.value } : item,
                                  ),
                                )
                              }
                            />
                          </div>
                          <Button
                            variant="ghost"
                            iconOnly
                            aria-label="Remove attribute"
                            onClick={() =>
                              setDraftAttrs((prev) => prev.filter((item) => item.id !== row.id))
                            }
                          >
                            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={savingDetail}>
                    Save changes
                  </Button>
                </div>
              </form>

              {/* Active sequences */}
              <div className="flex flex-col gap-2 pt-4 hairline-t">
                <h3 className="text-sm font-medium text-content-primary">
                  Active sequences ({formatNumber(detail.executions.length)})
                </h3>
                {detail.executions.length === 0 ? (
                  <p className="text-xs text-content-tertiary">
                    Not currently enrolled in any running sequence.
                  </p>
                ) : (
                  <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
                    {detail.executions.map((exec) => (
                      <li
                        key={exec.SK}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-content-primary">
                            {exec.sequenceId}
                          </span>
                          {exec.transactional && <Badge tone="neutral">Transactional</Badge>}
                        </div>
                        <span className="text-xs text-content-tertiary tabular-nums">
                          Started {formatDateTime(exec.startedAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Recent send log */}
              <div className="flex flex-col gap-2 pt-4 hairline-t">
                <h3 className="text-sm font-medium text-content-primary">
                  Recent sends ({formatNumber(detail.sendLog.length)})
                </h3>
                {detail.sendLog.length === 0 ? (
                  <p className="text-xs text-content-tertiary">No send log entries yet.</p>
                ) : (
                  <ul className="max-h-40 divide-y divide-border-subtle overflow-y-auto rounded-lg border border-border-subtle">
                    {detail.sendLog.slice(0, 15).map((entry) => (
                      <li
                        key={entry.SK}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium text-content-primary">
                            {entry.subject}
                          </span>
                          <span className="truncate font-mono text-content-tertiary">
                            {entry.templateKey} · {entry.sequenceId}
                          </span>
                        </div>
                        <span className="shrink-0 text-content-tertiary tabular-nums">
                          {formatDateTime(entry.SK.replace(/^SENT#/, ""))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Engagement timeline */}
              <div className="flex flex-col gap-2 pt-4 hairline-t">
                <h3 className="text-sm font-medium text-content-primary">
                  Engagement timeline ({formatNumber(detailEvents.length)})
                </h3>
                {detailEvents.length === 0 ? (
                  <p className="text-xs text-content-tertiary">
                    No delivery, open, click, bounce, or reply events recorded.
                  </p>
                ) : (
                  <ul className="max-h-48 divide-y divide-border-subtle overflow-y-auto rounded-lg border border-border-subtle">
                    {detailEvents.map((evt) => (
                      <li
                        key={evt.SK}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge tone={getEventTone(evt.eventType)}>{evt.eventType}</Badge>
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate text-content-primary">
                              {evt.subject || evt.templateKey}
                            </span>
                            {evt.linkUrl && (
                              <span className="truncate font-mono text-content-tertiary">
                                {evt.linkUrl}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 text-content-tertiary tabular-nums">
                          {formatDateTime(evt.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Separated Danger Zone */}
              <div className="mt-2 flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-sunken p-4 pt-4">
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-medium text-danger">Danger zone</h3>
                  <p className="text-xs text-content-secondary">
                    Permanently erase this subscriber, their tag memberships, active sequence
                    executions, send logs, and engagement events (GDPR erasure).
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setDeleteConfirmEmail("");
                      setDeleteDialogOpen(true);
                    }}
                  >
                    Delete subscriber (GDPR)
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* GDPR Delete Typed Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete subscriber permanently</DialogTitle>
            <DialogDescription>
              This cannot be undone. All DynamoDB records, active Step Functions executions, and
              engagement history for{" "}
              <span className="font-mono text-content-primary">{selectedEmail}</span> will be
              permanently erased.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="gdpr-confirm-email" required>
              Type subscriber email to confirm
            </Label>
            <Input
              id="gdpr-confirm-email"
              value={deleteConfirmEmail}
              onChange={(e) => setDeleteConfirmEmail(e.target.value)}
              placeholder={selectedEmail ?? ""}
              className="font-mono"
            />
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deletingSub}
            >
              Cancel
            </Button>
            <Button
              variant="danger-solid"
              loading={deletingSub}
              disabled={deleteConfirmEmail.trim().toLowerCase() !== selectedEmail}
              onClick={() => void handleConfirmGdprDelete()}
            >
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Suppression Confirmation Dialog */}
      <Dialog
        open={removeSuppTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveSuppTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove suppression</DialogTitle>
            <DialogDescription>
              Remove <span className="font-mono text-content-primary">{removeSuppTarget}</span> from
              the Mailshot suppression list and attempt to clear it from your SES account-level
              suppression list. Only do this if the bounce or complaint has been resolved.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setRemoveSuppTarget(null)}
              disabled={removingSupp}
            >
              Cancel
            </Button>
            <Button
              variant="danger-solid"
              loading={removingSupp}
              onClick={() => void handleConfirmRemoveSuppression()}
            >
              Remove suppression
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
