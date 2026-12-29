"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { AlertCircle, ArrowRight, Download, Plus, RefreshCw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import type { BulkImportResult, TagSummary } from "@mailshot/sdk/admin";
import type { Subscriber, SubscriberProfile, SuppressionRecord } from "@mailshot/shared";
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
  Textarea,
  type BadgeTone,
} from "@/components/ui";
import {
  DataTable,
  type DataTableColumnDef,
  type RowSelectionState,
} from "@/components/ui/data-table";
import {
  formatFriendlyError,
  studioFetch,
  toFriendlyError,
  type FriendlyError,
} from "@/lib/errors";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

type StatusFilter = "all" | "active" | "unsubscribed" | "suppressed";
type SuppressionReasonFilter = "all" | "bounce" | "complaint";

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "unsubscribed", label: "Unsubscribed" },
  { value: "suppressed", label: "Suppressed" },
];

const REASON_OPTIONS: Array<{ value: SuppressionReasonFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "bounce", label: "Bounce" },
  { value: "complaint", label: "Complaint" },
];

interface SubscribersPageResponse {
  configured: boolean;
  missing?: string[];
  error?: string;
  title?: string;
  action?: string;
  subscribers: SubscriberProfile[];
  nextCursor: string | null;
  pageSize: number;
}

interface TagsResponse {
  configured: boolean;
  tags: TagSummary[];
}

interface SuppressionPageResponse {
  configured: boolean;
  missing?: string[];
  error?: string;
  title?: string;
  action?: string;
  suppressions: SuppressionRecord[];
  nextCursor: string | null;
  pageSize: number;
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

function extractEmailFromPk(pk: string): string {
  return pk.startsWith("SUB#") ? pk.slice(4) : pk;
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

function escapeCsvField(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function exportSubscribersCsv(rows: SubscriberProfile[]) {
  const header = ["email", "firstName", "status", "tags", "createdAt", "updatedAt"];
  const lines = [header.join(",")];
  for (const row of rows) {
    const status = row.suppressed ? "suppressed" : row.unsubscribed ? "unsubscribed" : "active";
    const tags = getProfileTags(row).join(";");
    lines.push(
      [row.email ?? "", row.firstName ?? "", status, tags, row.createdAt ?? "", row.updatedAt ?? ""]
        .map((v) => escapeCsvField(String(v)))
        .join(","),
    );
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `mailshot-subscribers-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function SubscribersClient() {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"directory" | "suppression">("directory");
  const [configured, setConfigured] = React.useState<boolean>(true);
  const [configError, setConfigError] = React.useState<string | null>(null);

  // Directory server-side query & cursor pagination state
  const [dirSearchInput, setDirSearchInput] = React.useState("");
  const [debouncedDirQuery, setDebouncedDirQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [tagFilter, setTagFilter] = React.useState<string>("__all__");
  const [dirPageSize, setDirPageSize] = React.useState<number>(25);
  const [dirCursorStack, setDirCursorStack] = React.useState<Array<string | undefined>>([
    undefined,
  ]);
  const [dirPageIndex, setDirPageIndex] = React.useState<number>(0);
  const [dirNextCursor, setDirNextCursor] = React.useState<string | null>(null);
  const [subscribers, setSubscribers] = React.useState<SubscriberProfile[]>([]);
  const [dirHasLoaded, setDirHasLoaded] = React.useState(false);
  const [dirFetching, setDirFetching] = React.useState(false);
  const [dirError, setDirError] = React.useState<FriendlyError | null>(null);
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [tags, setTags] = React.useState<TagSummary[]>([]);

  // Suppression server-side query & cursor pagination state
  const [suppSearchInput, setSuppSearchInput] = React.useState("");
  const [debouncedSuppQuery, setDebouncedSuppQuery] = React.useState("");
  const [reasonFilter, setReasonFilter] = React.useState<SuppressionReasonFilter>("all");
  const [suppPageSize, setSuppPageSize] = React.useState<number>(25);
  const [suppCursorStack, setSuppCursorStack] = React.useState<Array<string | undefined>>([
    undefined,
  ]);
  const [suppPageIndex, setSuppPageIndex] = React.useState<number>(0);
  const [suppNextCursor, setSuppNextCursor] = React.useState<string | null>(null);
  const [suppressions, setSuppressions] = React.useState<SuppressionRecord[]>([]);
  const [suppHasLoaded, setSuppHasLoaded] = React.useState(false);
  const [suppFetching, setSuppFetching] = React.useState(false);
  const [suppError, setSuppError] = React.useState<FriendlyError | null>(null);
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

  const dirFetchCounter = React.useRef(0);
  const suppFetchCounter = React.useRef(0);

  // Debounce directory search (300ms)
  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedDirQuery(dirSearchInput.trim());
    }, 300);
    return () => window.clearTimeout(handle);
  }, [dirSearchInput]);

  // Debounce suppression search (300ms)
  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSuppQuery(suppSearchInput.trim());
    }, 300);
    return () => window.clearTimeout(handle);
  }, [suppSearchInput]);

  // Reset directory cursor stack when query/filters/pageSize change
  React.useEffect(() => {
    setDirCursorStack([undefined]);
    setDirPageIndex(0);
    setRowSelection({});
  }, [debouncedDirQuery, statusFilter, tagFilter, dirPageSize]);

  // Reset suppression cursor stack when query/reason/pageSize change
  React.useEffect(() => {
    setSuppCursorStack([undefined]);
    setSuppPageIndex(0);
  }, [debouncedSuppQuery, reasonFilter, suppPageSize]);

  const loadTags = React.useCallback(async () => {
    try {
      const json = await studioFetch<TagsResponse>("/api/tags", { cache: "no-store" }, "load tags");
      if (json.configured) {
        setTags(json.tags ?? []);
      }
    } catch {
      // Non-fatal: tag dropdown falls back gracefully to "All tags"
    }
  }, []);

  const currentDirCursor = dirCursorStack[dirPageIndex];

  const loadDirectory = React.useCallback(async () => {
    const requestId = ++dirFetchCounter.current;
    setDirFetching(true);
    setDirError(null);
    try {
      const params = new URLSearchParams();
      params.set("status", statusFilter);
      params.set("limit", String(dirPageSize));
      if (debouncedDirQuery) {
        params.set("q", debouncedDirQuery);
      }
      if (tagFilter !== "__all__") {
        params.set("tag", tagFilter);
      }
      if (currentDirCursor) {
        params.set("cursor", currentDirCursor);
      }

      const json = await studioFetch<SubscribersPageResponse>(
        `/api/subscribers?${params.toString()}`,
        { cache: "no-store" },
        "load subscribers",
      );

      if (requestId !== dirFetchCounter.current) return;

      setConfigured(json.configured);
      setConfigError(json.error ?? null);
      setSubscribers(json.subscribers ?? []);
      setDirNextCursor(json.nextCursor ?? null);
      setDirHasLoaded(true);
    } catch (err) {
      if (requestId !== dirFetchCounter.current) return;
      setDirError(toFriendlyError(err, "load subscribers"));
      setDirHasLoaded(true);
    } finally {
      if (requestId === dirFetchCounter.current) {
        setDirFetching(false);
      }
    }
  }, [statusFilter, dirPageSize, debouncedDirQuery, tagFilter, currentDirCursor]);

  const currentSuppCursor = suppCursorStack[suppPageIndex];

  const loadSuppressions = React.useCallback(async () => {
    const requestId = ++suppFetchCounter.current;
    setSuppFetching(true);
    setSuppError(null);
    try {
      const params = new URLSearchParams();
      params.set("limit", String(suppPageSize));
      if (debouncedSuppQuery) {
        params.set("q", debouncedSuppQuery);
      }
      if (reasonFilter !== "all") {
        params.set("reason", reasonFilter);
      }
      if (currentSuppCursor) {
        params.set("cursor", currentSuppCursor);
      }

      const json = await studioFetch<SuppressionPageResponse>(
        `/api/suppression?${params.toString()}`,
        { cache: "no-store" },
        "load the suppression list",
      );

      if (requestId !== suppFetchCounter.current) return;

      if (!json.configured) {
        setConfigured(false);
        setConfigError(json.error ?? null);
      }
      setSuppressions(json.suppressions ?? []);
      setSuppNextCursor(json.nextCursor ?? null);
      setSuppHasLoaded(true);
    } catch (err) {
      if (requestId !== suppFetchCounter.current) return;
      setSuppError(toFriendlyError(err, "load the suppression list"));
      setSuppHasLoaded(true);
    } finally {
      if (requestId === suppFetchCounter.current) {
        setSuppFetching(false);
      }
    }
  }, [suppPageSize, debouncedSuppQuery, reasonFilter, currentSuppCursor]);

  React.useEffect(() => {
    void loadTags();
  }, [loadTags]);

  React.useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  React.useEffect(() => {
    if (activeTab === "suppression") {
      void loadSuppressions();
    }
  }, [activeTab, loadSuppressions]);

  const handleDirNextPage = React.useCallback(() => {
    if (!dirNextCursor) return;
    setDirCursorStack((prev) => {
      const next = prev.slice(0, dirPageIndex + 1);
      next.push(dirNextCursor);
      return next;
    });
    setDirPageIndex((prev) => prev + 1);
    setRowSelection({});
  }, [dirNextCursor, dirPageIndex]);

  const handleDirPrevPage = React.useCallback(() => {
    if (dirPageIndex <= 0) return;
    setDirPageIndex((prev) => prev - 1);
    setRowSelection({});
  }, [dirPageIndex]);

  const handleSuppNextPage = React.useCallback(() => {
    if (!suppNextCursor) return;
    setSuppCursorStack((prev) => {
      const next = prev.slice(0, suppPageIndex + 1);
      next.push(suppNextCursor);
      return next;
    });
    setSuppPageIndex((prev) => prev + 1);
  }, [suppNextCursor, suppPageIndex]);

  const handleSuppPrevPage = React.useCallback(() => {
    if (suppPageIndex <= 0) return;
    setSuppPageIndex((prev) => prev - 1);
  }, [suppPageIndex]);

  // Add subscriber handler
  const handleAddSubscriber = async (event: React.FormEvent) => {
    event.preventDefault();
    setAddError(null);

    const normalizedEmail = addEmail.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setAddError("Enter a valid email address.");
      return;
    }

    let parsedAttrs: Record<string, unknown> | undefined;
    if (addAttrsJson.trim()) {
      try {
        const parsed: unknown = JSON.parse(addAttrsJson);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setAddError('Custom attributes must be a JSON object, such as {"plan": "pro"}.');
          return;
        }
        parsedAttrs = parsed as Record<string, unknown>;
      } catch {
        setAddError("Custom attributes must be valid JSON.");
        return;
      }
    }

    const parsedTags = addTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    setAddSaving(true);
    const toastId = toast.loading(`Saving ${normalizedEmail}…`);
    try {
      await studioFetch<{ email: string }>(
        "/api/subscribers",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subscriber: {
              email: normalizedEmail,
              firstName: addFirstName.trim(),
              ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
              ...(parsedAttrs ? { attributes: parsedAttrs } : {}),
            },
          }),
        },
        "add this subscriber",
      );

      toast.success(`Saved ${normalizedEmail}.`, { id: toastId });
      setAddOpen(false);
      setAddEmail("");
      setAddFirstName("");
      setAddTags("");
      setAddAttrsJson("");
      await Promise.all([loadDirectory(), loadTags()]);
    } catch (err) {
      const msg = formatFriendlyError(err, "add this subscriber");
      setAddError(msg);
      toast.error(msg, { id: toastId });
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
    const totalCount = csvPreview.subscribers.length;
    const toastId = toast.loading(
      `Importing ${formatNumber(totalCount)} ${totalCount === 1 ? "subscriber" : "subscribers"}…`,
    );
    try {
      const json = await studioFetch<BulkImportResult>(
        "/api/subscribers",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscribers: csvPreview.subscribers }),
        },
        "import subscribers",
      );

      const importedCount = json.imported ?? 0;
      const failedList = json.failed ?? [];
      setImportResult({ imported: importedCount, failed: failedList });
      toast.success(
        failedList.length > 0
          ? `Imported ${formatNumber(importedCount)} subscribers (${formatNumber(failedList.length)} skipped).`
          : `Imported ${formatNumber(importedCount)} subscribers.`,
        { id: toastId },
      );
      await Promise.all([loadDirectory(), loadTags()]);
    } catch (err) {
      toast.error(formatFriendlyError(err, "import subscribers"), { id: toastId });
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmRemoveSuppression = async () => {
    if (!removeSuppTarget) return;
    const targetEmail = removeSuppTarget;
    setRemovingSupp(true);
    const toastId = toast.loading(`Removing suppression for ${targetEmail}…`);
    try {
      const json = await studioFetch<{ sesCleared?: boolean }>(
        `/api/suppression?email=${encodeURIComponent(targetEmail)}`,
        { method: "DELETE" },
        "remove suppression",
      );
      toast.success(
        json.sesCleared
          ? `Removed ${targetEmail} from Mailshot and SES suppression lists.`
          : `Removed ${targetEmail} from the Mailshot suppression list.`,
        { id: toastId },
      );
      setRemoveSuppTarget(null);
      await Promise.all([loadSuppressions(), loadDirectory()]);
    } catch (err) {
      toast.error(formatFriendlyError(err, "remove suppression"), { id: toastId });
    } finally {
      setRemovingSupp(false);
    }
  };

  const directoryColumns = React.useMemo<DataTableColumnDef<SubscriberProfile>[]>(
    () => [
      {
        id: "select",
        enableSorting: false,
        header: ({ table }) => (
          <input
            type="checkbox"
            aria-label="Select all subscribers on this page"
            checked={table.getIsAllRowsSelected()}
            ref={(el) => {
              if (el) el.indeterminate = table.getIsSomeRowsSelected();
            }}
            onChange={table.getToggleAllRowsSelectedHandler()}
            className="size-3.5 cursor-pointer rounded border-border-strong accent-primary align-middle"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            data-row-click-stop="true"
            aria-label={`Select ${row.original.email}`}
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            className="size-3.5 cursor-pointer rounded border-border-strong accent-primary align-middle"
          />
        ),
      },
      {
        id: "subscriber",
        header: "Subscriber",
        cell: ({ row }) => {
          const profile = row.original;
          return (
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-sans font-medium text-content-primary">
                {profile.email}
              </span>
              {profile.firstName ? (
                <span className="truncate text-xs text-content-secondary">{profile.firstName}</span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = getProfileStatusMeta(row.original);
          return <Badge tone={status.tone}>{status.label}</Badge>;
        },
      },
      {
        id: "tags",
        header: "Tags",
        cell: ({ row }) => {
          const profileTags = getProfileTags(row.original);
          if (profileTags.length === 0) {
            return <span className="text-content-tertiary">—</span>;
          }
          const visible = profileTags.slice(0, 3);
          const remaining = profileTags.length - visible.length;
          return (
            <div className="flex flex-wrap items-center gap-1">
              {visible.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-md bg-surface-sunken px-2 py-0.5 text-xs text-content-secondary"
                >
                  {tag}
                </span>
              ))}
              {remaining > 0 && (
                <span className="text-xs text-content-tertiary tabular-nums">+{remaining}</span>
              )}
            </div>
          );
        },
      },
      {
        id: "updatedAt",
        header: "Updated",
        cell: ({ row }) => (
          <span
            className="whitespace-nowrap font-sans text-xs text-content-secondary tabular-nums"
            title={formatDateTime(row.original.updatedAt)}
          >
            {formatDateTime(row.original.updatedAt, { includeTime: false })}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        meta: { align: "right" },
        cell: ({ row }) => (
          <Link
            href={`/subscribers/${encodeURIComponent(row.original.email)}`}
            data-row-click-stop="true"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Profile
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        ),
      },
    ],
    [],
  );

  const suppressionColumns = React.useMemo<DataTableColumnDef<SuppressionRecord>[]>(
    () => [
      {
        id: "email",
        header: "Email",
        cell: ({ row }) => {
          const email = extractEmailFromPk(row.original.PK);
          return (
            <Link
              href={`/subscribers/${encodeURIComponent(email)}`}
              className="font-sans font-medium text-content-primary hover:text-accent hover:underline"
            >
              {email}
            </Link>
          );
        },
      },
      {
        id: "reason",
        header: "Reason",
        cell: ({ row }) => (
          <Badge tone="danger">
            {row.original.reason === "complaint" ? "Complaint" : "Bounce"}
          </Badge>
        ),
      },
      {
        id: "recordedAt",
        header: "Suppressed",
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-sans text-xs text-content-secondary tabular-nums">
            {formatDateTime(row.original.recordedAt)}
          </span>
        ),
      },
      {
        id: "detail",
        header: "Detail",
        cell: ({ row }) => (
          <span className="text-xs text-content-secondary">{row.original.bounceType || "—"}</span>
        ),
      },
      {
        id: "actions",
        header: "",
        meta: { align: "right" },
        cell: ({ row }) => {
          const email = extractEmailFromPk(row.original.PK);
          return (
            <Button
              size="sm"
              variant="ghost"
              loading={removingSupp && removeSuppTarget === email}
              onClick={() => setRemoveSuppTarget(email)}
            >
              Remove
            </Button>
          );
        },
      },
    ],
    [removingSupp, removeSuppTarget],
  );

  const hasActiveDirFilters =
    debouncedDirQuery.length > 0 || statusFilter !== "all" || tagFilter !== "__all__";

  const hasActiveSuppFilters = debouncedSuppQuery.length > 0 || reasonFilter !== "all";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Subscribers"
        info="Search contacts, inspect subscriber profiles, manage tags, and review suppression."
        action={
          <>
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
              <Upload className="size-3.5 shrink-0" aria-hidden="true" />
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
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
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
        <TabsPrimitive.Root
          value={activeTab}
          onValueChange={(val) => setActiveTab(val === "suppression" ? "suppression" : "directory")}
          className="flex flex-col gap-5"
        >
          <TabsPrimitive.List
            aria-label="Subscriber views"
            className="flex items-center gap-6 hairline-b"
          >
            <TabsPrimitive.Trigger
              value="directory"
              className="relative -mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 border-transparent pb-2.5 text-sm font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=active]:border-content-primary data-[state=active]:text-content-primary"
            >
              Directory
            </TabsPrimitive.Trigger>
            <TabsPrimitive.Trigger
              value="suppression"
              className="relative -mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 border-transparent pb-2.5 text-sm font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=active]:border-content-primary data-[state=active]:text-content-primary"
            >
              Suppression
            </TabsPrimitive.Trigger>
          </TabsPrimitive.List>

          {/* Directory tab */}
          <TabsPrimitive.Content
            value="directory"
            className="flex flex-col gap-4 focus:outline-none"
          >
            {dirError && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-xl bg-danger-soft/75 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  <div className="flex flex-col gap-0.5">
                    <p className="font-medium text-content-primary">{dirError.title}</p>
                    <p className="text-xs text-content-secondary">
                      {dirError.message}
                      {dirError.action ? ` ${dirError.action}` : ""}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={dirFetching}
                  onClick={() => void loadDirectory()}
                >
                  Try again
                </Button>
              </div>
            )}

            <DataTable
              ariaLabel="Subscribers directory"
              columns={directoryColumns}
              data={subscribers}
              isLoading={!dirHasLoaded && dirFetching}
              isFetching={dirHasLoaded && dirFetching}
              skeletonRows={8}
              searchValue={dirSearchInput}
              onSearchChange={setDirSearchInput}
              searchPlaceholder="Search email or name…"
              filters={
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Filter by status"
                    className="inline-flex flex-wrap items-center gap-1"
                  >
                    {STATUS_OPTIONS.map((opt) => {
                      const active = statusFilter === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setStatusFilter(opt.value)}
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

                  <div className="w-40">
                    <Select value={tagFilter} onValueChange={setTagFilter}>
                      <SelectTrigger aria-label="Filter by tag">
                        <SelectValue placeholder="All tags" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all__">All tags</SelectItem>
                        {tags.map((item) => (
                          <SelectItem key={item.tag} value={item.tag}>
                            {item.tag} ({formatNumber(item.count)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              }
              actions={
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  aria-label="Refresh subscribers"
                  loading={dirFetching && dirHasLoaded}
                  onClick={() => {
                    void loadDirectory();
                    void loadTags();
                  }}
                >
                  {!(dirFetching && dirHasLoaded) && (
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
              }
              getRowId={(row) => row.email}
              rowSelection={rowSelection}
              onRowSelectionChange={setRowSelection}
              bulkActions={(selectedRows) => (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    iconSide="left"
                    onClick={() => {
                      exportSubscribersCsv(selectedRows);
                      toast.success(
                        `Exported ${formatNumber(selectedRows.length)} ${selectedRows.length === 1 ? "subscriber" : "subscribers"} to CSV.`,
                      );
                    }}
                  >
                    <Download className="size-3.5 shrink-0" aria-hidden="true" />
                    Export selected CSV
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRowSelection({})}>
                    Clear selection
                  </Button>
                </>
              )}
              onRowClick={(row) => {
                router.push(`/subscribers/${encodeURIComponent(row.email)}`);
              }}
              pagination={{
                mode: "cursor",
                pageIndex: dirPageIndex,
                pageSize: dirPageSize,
                hasNextPage: Boolean(dirNextCursor),
                hasPreviousPage: dirPageIndex > 0,
                onNextPage: handleDirNextPage,
                onPreviousPage: handleDirPrevPage,
                onPageSizeChange: setDirPageSize,
                pageSizeOptions: [15, 25, 50, 100],
                itemCount: subscribers.length,
              }}
              emptyState={
                hasActiveDirFilters ? (
                  <EmptyState
                    title="No matching subscribers"
                    description="No contacts match your current search or filter settings."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setDirSearchInput("");
                          setStatusFilter("all");
                          setTagFilter("__all__");
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    title="No subscribers yet"
                    description="Add your first contact or import a CSV list to start sending."
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        iconSide="left"
                        onClick={() => {
                          setAddError(null);
                          setAddOpen(true);
                        }}
                      >
                        <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                        Add subscriber
                      </Button>
                    }
                    secondaryAction={
                      <Button
                        variant="secondary"
                        size="sm"
                        iconSide="left"
                        onClick={() => {
                          setCsvText("");
                          setDefaultTagsInput("");
                          setImportResult(null);
                          setImportOpen(true);
                        }}
                      >
                        <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                        Import CSV
                      </Button>
                    }
                  />
                )
              }
            />
          </TabsPrimitive.Content>

          {/* Suppression tab */}
          <TabsPrimitive.Content
            value="suppression"
            className="flex flex-col gap-4 focus:outline-none"
          >
            {suppError && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-xl bg-danger-soft/75 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  <div className="flex flex-col gap-0.5">
                    <p className="font-medium text-content-primary">{suppError.title}</p>
                    <p className="text-xs text-content-secondary">
                      {suppError.message}
                      {suppError.action ? ` ${suppError.action}` : ""}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={suppFetching}
                  onClick={() => void loadSuppressions()}
                >
                  Try again
                </Button>
              </div>
            )}

            <DataTable
              ariaLabel="Suppression list"
              columns={suppressionColumns}
              data={suppressions}
              isLoading={!suppHasLoaded && suppFetching}
              isFetching={suppHasLoaded && suppFetching}
              skeletonRows={6}
              searchValue={suppSearchInput}
              onSearchChange={setSuppSearchInput}
              searchPlaceholder="Search suppressed email…"
              filters={
                <div
                  role="group"
                  aria-label="Filter by suppression reason"
                  className="inline-flex flex-wrap items-center gap-1"
                >
                  {REASON_OPTIONS.map((opt) => {
                    const active = reasonFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setReasonFilter(opt.value)}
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
              actions={
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  aria-label="Refresh suppression list"
                  loading={suppFetching && suppHasLoaded}
                  onClick={() => void loadSuppressions()}
                >
                  {!(suppFetching && suppHasLoaded) && (
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
              }
              pagination={{
                mode: "cursor",
                pageIndex: suppPageIndex,
                pageSize: suppPageSize,
                hasNextPage: Boolean(suppNextCursor),
                hasPreviousPage: suppPageIndex > 0,
                onNextPage: handleSuppNextPage,
                onPreviousPage: handleSuppPrevPage,
                onPageSizeChange: setSuppPageSize,
                pageSizeOptions: [15, 25, 50, 100],
                itemCount: suppressions.length,
              }}
              emptyState={
                hasActiveSuppFilters ? (
                  <EmptyState
                    title="No matching suppressed addresses"
                    description="No suppression records match your current search or reason filter."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSuppSearchInput("");
                          setReasonFilter("all");
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    title="No suppressed addresses"
                    description="Addresses that hard bounce or file spam complaints appear here automatically so future emails are skipped."
                  />
                )
              }
            />
          </TabsPrimitive.Content>
        </TabsPrimitive.Root>
      )}

      {/* Add Subscriber Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add subscriber</DialogTitle>
            <DialogDescription>
              Create a new contact or update an existing address in your directory.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleAddSubscriber(e)} className="flex flex-col gap-4">
            {addError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-danger-soft/75 px-3 py-2.5 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{addError}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-email" required>
                Email
              </Label>
              <Input
                id="add-sub-email"
                type="email"
                required
                autoFocus
                placeholder="alex@example.com"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-first-name">First name</Label>
              <Input
                id="add-sub-first-name"
                type="text"
                placeholder="Alex"
                value={addFirstName}
                onChange={(e) => setAddFirstName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-tags" hint="Comma-separated">
                Tags
              </Label>
              <Input
                id="add-sub-tags"
                type="text"
                placeholder="newsletter, beta"
                value={addTags}
                onChange={(e) => setAddTags(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="add-sub-attrs" hint="Optional JSON object">
                Custom attributes
              </Label>
              <Textarea
                id="add-sub-attrs"
                rows={3}
                placeholder='{"plan": "pro", "company": "Acme"}'
                value={addAttrsJson}
                onChange={(e) => setAddAttrsJson(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                variant="secondary"
                type="button"
                disabled={addSaving}
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={addSaving}>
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
              Include an email header column. Optional columns such as firstName, tags, and custom
              fields are imported automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <label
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
                "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl bg-surface-sunken/70 px-4 py-5 text-center transition-colors",
                isDraggingFile ? "bg-accent-soft/70 text-accent" : "hover:bg-surface-hover/70",
              )}
            >
              <Upload className="size-4 text-content-tertiary" aria-hidden="true" />
              <span className="text-sm font-medium text-content-primary">
                Drop a CSV file here or click to browse
              </span>
              <span className="text-xs text-content-secondary">
                Separate multiple tags in a cell with semicolons
              </span>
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

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="csv-paste">CSV content</Label>
              <Textarea
                id="csv-paste"
                rows={5}
                submitOnModEnter={false}
                placeholder={"email,firstName,tags,plan\nalex@example.com,Alex,beta;pro,annual"}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setImportResult(null);
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="csv-default-tags" hint="Applied to all imported rows">
                Default tags
              </Label>
              <Input
                id="csv-default-tags"
                type="text"
                placeholder="imported, newsletter"
                value={defaultTagsInput}
                onChange={(e) => setDefaultTagsInput(e.target.value)}
              />
            </div>

            {csvPreview.error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-danger-soft/75 px-3 py-2 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{csvPreview.error}</span>
              </div>
            )}

            {csvPreview.subscribers.length > 0 && !csvPreview.error && (
              <div className="flex flex-col gap-2 rounded-xl bg-surface-sunken/70 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-content-primary tabular-nums">
                    Ready to import {formatNumber(csvPreview.subscribers.length)}{" "}
                    {csvPreview.subscribers.length === 1 ? "contact" : "contacts"}
                  </span>
                  {csvText && (
                    <button
                      type="button"
                      onClick={() => {
                        setCsvText("");
                        setImportResult(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-content-secondary hover:text-content-primary"
                    >
                      <X className="size-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="hairline-b text-content-tertiary">
                        <th className="py-1.5 pr-3 font-medium">Email</th>
                        <th className="py-1.5 pr-3 font-medium">First name</th>
                        <th className="py-1.5 font-medium">Tags</th>
                      </tr>
                    </thead>
                    <tbody>
                      {csvPreview.subscribers.slice(0, 5).map((sub) => (
                        <tr key={sub.email} className="hairline-b last:border-b-0">
                          <td className="py-1.5 pr-3 font-sans text-content-primary">
                            {sub.email}
                          </td>
                          <td className="py-1.5 pr-3 text-content-secondary">
                            {sub.firstName || "—"}
                          </td>
                          <td className="py-1.5 text-content-secondary">
                            {sub.tags?.length ? sub.tags.join(", ") : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {csvPreview.subscribers.length > 5 && (
                  <p className="text-xs text-content-tertiary tabular-nums">
                    Showing first 5 of {formatNumber(csvPreview.subscribers.length)} contacts
                  </p>
                )}
              </div>
            )}

            {importResult && (
              <div className="flex flex-col gap-2 rounded-xl bg-success-soft/70 px-3.5 py-3 text-xs">
                <p className="font-medium text-content-primary tabular-nums">
                  Imported {formatNumber(importResult.imported)}{" "}
                  {importResult.imported === 1 ? "subscriber" : "subscribers"}
                  {importResult.failed.length > 0
                    ? `, ${formatNumber(importResult.failed.length)} failed`
                    : ""}
                </p>
                {importResult.failed.length > 0 && (
                  <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto text-danger">
                    {importResult.failed.map((item, idx) => (
                      <li key={`${item.email}-${idx}`}>
                        {item.email || "Blank row"}: {item.error}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              type="button"
              disabled={importing}
              onClick={() => setImportOpen(false)}
            >
              Close
            </Button>
            <Button
              variant="primary"
              type="button"
              loading={importing}
              disabled={csvPreview.subscribers.length === 0 || Boolean(csvPreview.error)}
              onClick={() => void handleBulkImport()}
            >
              Import{" "}
              {csvPreview.subscribers.length > 0 ? formatNumber(csvPreview.subscribers.length) : ""}{" "}
              {csvPreview.subscribers.length === 1 ? "subscriber" : "subscribers"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Suppression Confirmation Dialog */}
      <Dialog
        open={Boolean(removeSuppTarget)}
        onOpenChange={(open) => {
          if (!open && !removingSupp) setRemoveSuppTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove suppression</DialogTitle>
            <DialogDescription>
              This removes {removeSuppTarget} from the Mailshot suppression list and attempts to
              clear it from Amazon SES so future emails can be delivered.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              type="button"
              disabled={removingSupp}
              onClick={() => setRemoveSuppTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger-solid"
              type="button"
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
