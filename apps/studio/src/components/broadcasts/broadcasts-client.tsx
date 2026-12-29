"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarClock, Check, Eye, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  BroadcastWithStats,
  SesIdentitySummary,
  TagSummary,
  TemplateListItem,
} from "@mailshot/sdk/admin";
import type { BroadcastStatus, StepFunnelMetric } from "@mailshot/shared";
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
  StatStrip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  type BadgeTone,
} from "@/components/ui";
import { cn, formatDateTime, formatNumber, formatPercent } from "@/lib/utils";

interface BroadcastsApiPayload {
  configured: boolean;
  schedulerConfigured: boolean;
  missing?: string[];
  error?: string;
  warnings?: string[];
  broadcasts: BroadcastWithStats[];
  templates: TemplateListItem[];
  tags: TagSummary[];
  identities: SesIdentitySummary[];
}

interface BroadcastDetailPayload {
  broadcast: BroadcastWithStats;
  funnel: StepFunnelMetric[];
}

interface AttributeFilterRow {
  id: string;
  key: string;
  value: string;
}

function slugifyBroadcastId(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base;
}

function getBroadcastStatusMeta(status?: BroadcastStatus): {
  label: string;
  tone: BadgeTone;
} {
  switch (status) {
    case "scheduled":
      return { label: "Scheduled", tone: "accent" };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "sending":
      return { label: "Sending", tone: "warning" };
    case "draft":
      return { label: "Draft", tone: "neutral" };
    case "sent":
    default:
      return { label: "Sent", tone: "success" };
  }
}

function getDefaultScheduleDateTime(): { date: string; time: string } {
  const target = new Date(Date.now() + 60 * 60 * 1000);
  target.setUTCMinutes(Math.ceil(target.getUTCMinutes() / 15) * 15, 0, 0);
  const iso = target.toISOString();
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
  };
}

function parseFilterAttributeValue(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

export function BroadcastsClient() {
  const [data, setData] = React.useState<BroadcastsApiPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  // Composer state
  const [composerOpen, setComposerOpen] = React.useState(false);
  const [subject, setSubject] = React.useState("");
  const [broadcastId, setBroadcastId] = React.useState("");
  const [idEditedManually, setIdEditedManually] = React.useState(false);
  const [templateKey, setTemplateKey] = React.useState("");
  const [fromName, setFromName] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState("");
  const [replyToEmail, setReplyToEmail] = React.useState("");
  const [selectedTags, setSelectedTags] = React.useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = React.useState("");
  const [attrRows, setAttrRows] = React.useState<AttributeFilterRow[]>([]);
  const [deliveryMode, setDeliveryMode] = React.useState<"now" | "schedule">("now");
  const [scheduleDate, setScheduleDate] = React.useState("");
  const [scheduleTime, setScheduleTime] = React.useState("");
  const [dryRunResult, setDryRunResult] = React.useState<{
    audienceSize: number;
    checkedAt: string;
  } | null>(null);
  const [dryRunLoading, setDryRunLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [composerError, setComposerError] = React.useState<string | null>(null);

  // Campaign detail dialog state
  const [selectedBroadcastId, setSelectedBroadcastId] = React.useState<string | null>(null);
  const [detailData, setDetailData] = React.useState<BroadcastDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

  // Cancel schedule confirmation dialog state
  const [cancelTarget, setCancelTarget] = React.useState<BroadcastWithStats | null>(null);
  const [cancelling, setCancelling] = React.useState(false);

  const loadData = React.useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/broadcasts", { cache: "no-store" });
      const json = (await res.json()) as BroadcastsApiPayload;
      setData(json);
    } catch {
      toast.error("Unable to load broadcasts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Reset dry run whenever audience-affecting fields change
  const invalidateDryRun = React.useCallback(() => {
    setDryRunResult(null);
    setComposerError(null);
  }, []);

  const openComposer = () => {
    const defaults = getDefaultScheduleDateTime();
    const verifiedEmails = (data?.identities ?? []).filter(
      (i) => i.verificationStatus === "SUCCESS" && i.identityName.includes("@"),
    );
    setSubject("");
    setBroadcastId("");
    setIdEditedManually(false);
    setTemplateKey(data?.templates[0]?.templateKey ?? "");
    setFromName("");
    setFromEmail(verifiedEmails[0]?.identityName ?? "");
    setReplyToEmail("");
    setSelectedTags([]);
    setCustomTagInput("");
    setAttrRows([]);
    setDeliveryMode("now");
    setScheduleDate(defaults.date);
    setScheduleTime(defaults.time);
    setDryRunResult(null);
    setComposerError(null);
    setComposerOpen(true);
  };

  const handleSubjectChange = (value: string) => {
    setSubject(value);
    if (!idEditedManually) {
      const slug = slugifyBroadcastId(value);
      const dateSuffix = new Date().toISOString().slice(0, 10);
      setBroadcastId(slug ? `${slug}-${dateSuffix}` : "");
    }
    setComposerError(null);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
    invalidateDryRun();
  };

  const addCustomTag = () => {
    const trimmed = customTagInput.trim();
    if (!trimmed) return;
    if (!selectedTags.includes(trimmed)) {
      setSelectedTags((prev) => [...prev, trimmed]);
      invalidateDryRun();
    }
    setCustomTagInput("");
  };

  const addAttrRow = () => {
    setAttrRows((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, key: "", value: "" }]);
    invalidateDryRun();
  };

  const updateAttrRow = (id: string, field: "key" | "value", nextValue: string) => {
    setAttrRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: nextValue } : row)),
    );
    invalidateDryRun();
  };

  const removeAttrRow = (id: string) => {
    setAttrRows((prev) => prev.filter((row) => row.id !== id));
    invalidateDryRun();
  };

  const buildPayload = () => {
    const attributes: Record<string, unknown> = {};
    for (const row of attrRows) {
      const k = row.key.trim();
      if (!k) continue;
      attributes[k] = parseFilterAttributeValue(row.value);
    }

    const filters =
      selectedTags.length > 0 || Object.keys(attributes).length > 0
        ? {
            ...(selectedTags.length > 0 ? { tags: selectedTags } : {}),
            ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
          }
        : undefined;

    return {
      broadcastId: broadcastId.trim(),
      templateKey: templateKey.trim(),
      subject: subject.trim(),
      sender: {
        fromName: fromName.trim(),
        fromEmail: fromEmail.trim(),
        ...(replyToEmail.trim() ? { replyToEmail: replyToEmail.trim() } : {}),
      },
      ...(filters ? { filters } : {}),
    };
  };

  const handleDryRun = async () => {
    setComposerError(null);
    const payload = buildPayload();
    if (!payload.broadcastId || !payload.templateKey || !payload.subject) {
      setComposerError(
        "Fill in broadcast ID, template, and subject before previewing the audience.",
      );
      return;
    }
    if (!payload.sender.fromName || !payload.sender.fromEmail) {
      setComposerError("Fill in sender name and sender email address.");
      return;
    }

    setDryRunLoading(true);
    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "dry_run", ...payload }),
      });
      const json = (await res.json()) as {
        error?: string;
        result?: { audienceSize: number };
      };
      if (!res.ok || !json.result) {
        setComposerError(json.error ?? "Dry run failed.");
        return;
      }
      setDryRunResult({
        audienceSize: json.result.audienceSize,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      setComposerError("Network error while calculating audience.");
    } finally {
      setDryRunLoading(false);
    }
  };

  const scheduledIso = React.useMemo(() => {
    if (!scheduleDate || !scheduleTime) return null;
    const parsed = new Date(`${scheduleDate}T${scheduleTime}:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }, [scheduleDate, scheduleTime]);

  const handleSubmitBroadcast = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dryRunResult) return;

    const payload = buildPayload();
    if (deliveryMode === "schedule" && !scheduledIso) {
      setComposerError("Choose a valid UTC date and time for scheduling.");
      return;
    }

    setComposerError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: deliveryMode === "schedule" ? "schedule" : "send",
          ...payload,
          ...(deliveryMode === "schedule" && scheduledIso ? { scheduledAt: scheduledIso } : {}),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setComposerError(json.error ?? "Failed to dispatch broadcast.");
        return;
      }

      toast.success(
        deliveryMode === "schedule"
          ? `Broadcast scheduled for ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}.`
          : `Broadcast queued for ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}.`,
      );
      setComposerOpen(false);
      await loadData(true);
    } catch {
      setComposerError("Network error while sending broadcast.");
    } finally {
      setSubmitting(false);
    }
  };

  const openCampaignDetail = async (id: string) => {
    setSelectedBroadcastId(id);
    setDetailData(null);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/broadcasts/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as BroadcastDetailPayload & {
        error?: string;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Unable to load campaign details.");
        setSelectedBroadcastId(null);
        return;
      }
      setDetailData(json);
    } catch {
      toast.error("Unable to load campaign details.");
      setSelectedBroadcastId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const confirmCancelSchedule = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/broadcasts/${encodeURIComponent(cancelTarget.broadcastId)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to cancel scheduled broadcast.");
        return;
      }
      toast.success(`Cancelled schedule for ${cancelTarget.broadcastId}.`);
      setCancelTarget(null);
      if (selectedBroadcastId === cancelTarget.broadcastId) {
        setSelectedBroadcastId(null);
      }
      await loadData(true);
    } catch {
      toast.error("Network error while cancelling schedule.");
    } finally {
      setCancelling(false);
    }
  };

  // KPI calculations
  const broadcasts = data?.broadcasts ?? [];
  const totalBroadcasts = broadcasts.length;
  const scheduledCount = broadcasts.filter((b) => b.status === "scheduled").length;
  const totalDelivered = broadcasts.reduce((acc, b) => acc + (b.deliveryCount ?? 0), 0);
  const sentWithDeliveries = broadcasts.filter((b) => (b.deliveryCount ?? 0) > 0);
  const avgOpenRate =
    sentWithDeliveries.length > 0
      ? sentWithDeliveries.reduce((acc, b) => acc + b.openCount / b.deliveryCount, 0) /
        sentWithDeliveries.length
      : 0;

  const verifiedIdentities = (data?.identities ?? []).filter(
    (i) => i.verificationStatus === "SUCCESS",
  );

  const canConfirmSend =
    dryRunResult !== null &&
    dryRunResult.audienceSize > 0 &&
    !submitting &&
    (deliveryMode === "now" || (Boolean(data?.schedulerConfigured) && Boolean(scheduledIso)));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Broadcasts"
        description="Send one-time campaigns or schedule EventBridge deliveries to targeted subscriber segments."
        action={
          <>
            <Button
              variant="secondary"
              size="md"
              iconSide="left"
              loading={refreshing}
              onClick={() => void loadData(true)}
            >
              {!refreshing && <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
              Refresh
            </Button>
            <Button
              variant="primary"
              size="md"
              iconSide="left"
              disabled={!data?.configured}
              onClick={openComposer}
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              New broadcast
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-6 hairline-b pb-6 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex flex-col gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-20" />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full" />
            ))}
          </div>
        </div>
      ) : !data?.configured ? (
        <EmptyState
          title="Connect your AWS stack to send broadcasts"
          description={
            data?.error ??
            "Configure your Mailshot stack environment variables in Settings before composing or scheduling broadcasts."
          }
          action={
            <Button variant="primary" asChild>
              <Link href="/settings">Open settings</Link>
            </Button>
          }
        />
      ) : (
        <>
          <StatStrip
            items={[
              {
                label: "Total broadcasts",
                value: formatNumber(totalBroadcasts),
              },
              {
                label: "Scheduled",
                value: formatNumber(scheduledCount),
                tone: scheduledCount > 0 ? "default" : "default",
              },
              {
                label: "Total delivered",
                value: formatNumber(totalDelivered),
              },
              {
                label: "Avg open rate",
                value: formatPercent(avgOpenRate, { isRatio: true }),
              },
            ]}
          />

          {data.warnings && data.warnings.length > 0 && (
            <div
              role="status"
              className="rounded-lg border border-border-subtle bg-warning-soft px-4 py-3 text-sm text-warning"
            >
              {data.warnings.join(" ")}
            </div>
          )}

          {broadcasts.length === 0 ? (
            <EmptyState
              title="No broadcasts sent yet"
              description="Compose a broadcast to reach your active subscribers with any published S3 template. Every send runs a mandatory audience dry run first."
              action={
                <Button variant="secondary" iconSide="left" onClick={openComposer}>
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  New broadcast
                </Button>
              }
            />
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Campaign</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right">Audience</TableHeaderCell>
                    <TableHeaderCell className="text-right">Delivered</TableHeaderCell>
                    <TableHeaderCell className="text-right">Open rate</TableHeaderCell>
                    <TableHeaderCell className="text-right">Click rate</TableHeaderCell>
                    <TableHeaderCell>Sent / scheduled</TableHeaderCell>
                    <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {broadcasts.map((item) => {
                    const statusMeta = getBroadcastStatusMeta(item.status);
                    const openRate =
                      item.deliveryCount > 0 ? item.openCount / item.deliveryCount : 0;
                    const clickRate =
                      item.deliveryCount > 0 ? item.clickCount / item.deliveryCount : 0;
                    const timestamp =
                      item.status === "scheduled" ? (item.scheduledAt ?? item.sentAt) : item.sentAt;

                    return (
                      <TableRow
                        key={item.SK}
                        onClick={() => void openCampaignDetail(item.broadcastId)}
                        className="cursor-pointer hover:bg-surface-hover/60"
                      >
                        <TableCell className="max-w-xs whitespace-normal">
                          <div className="flex flex-col gap-0.5">
                            <span className="truncate font-medium text-content-primary">
                              {item.subject}
                            </span>
                            <span className="truncate font-mono text-xs text-content-tertiary">
                              {item.broadcastId}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(item.audienceSize)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(item.deliveryCount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.deliveryCount > 0
                            ? formatPercent(openRate, { isRatio: true })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.deliveryCount > 0
                            ? formatPercent(clickRate, { isRatio: true })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-content-secondary tabular-nums">
                          {formatDateTime(timestamp)}
                        </TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          {item.status === "scheduled" ? (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setCancelTarget(item)}
                            >
                              Cancel schedule
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void openCampaignDetail(item.broadcastId)}
                            >
                              Inspect
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}

      {/* Broadcast Composer Dialog */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New broadcast</DialogTitle>
            <DialogDescription>
              Target subscribers by tags or attributes, run a mandatory dry run to confirm audience
              size, then send immediately or schedule in UTC.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitBroadcast} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="bc-subject" required hint="Supports LiquidJS e.g. {{ firstName }}">
                  Subject line
                </Label>
                <Input
                  id="bc-subject"
                  value={subject}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  placeholder="Product update for {{ firstName | default: 'there' }}"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bc-id" required hint="Lowercase kebab-case">
                  Broadcast ID
                </Label>
                <Input
                  id="bc-id"
                  value={broadcastId}
                  onChange={(e) => {
                    setIdEditedManually(true);
                    setBroadcastId(slugifyBroadcastId(e.target.value));
                    setComposerError(null);
                  }}
                  placeholder="spring-release-2026-04-01"
                  className="font-mono"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bc-template" required>
                  Template
                </Label>
                {(data?.templates ?? []).length > 0 ? (
                  <Select
                    value={templateKey}
                    onValueChange={(val) => {
                      setTemplateKey(val);
                      invalidateDryRun();
                    }}
                  >
                    <SelectTrigger id="bc-template">
                      <SelectValue placeholder="Select an S3 template" />
                    </SelectTrigger>
                    <SelectContent>
                      {(data?.templates ?? []).map((tpl) => (
                        <SelectItem key={tpl.templateKey} value={tpl.templateKey}>
                          {tpl.templateKey}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="bc-template"
                    value={templateKey}
                    onChange={(e) => {
                      setTemplateKey(e.target.value);
                      invalidateDryRun();
                    }}
                    placeholder="broadcasts/announcement"
                    className="font-mono"
                    required
                  />
                )}
              </div>
            </div>

            {/* Sender details */}
            <div className="flex flex-col gap-3 pt-4 hairline-t">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-content-primary">Sender identity</p>
                {verifiedIdentities.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-content-tertiary">Verified:</span>
                    {verifiedIdentities.slice(0, 4).map((ident) => {
                      const isDomain = !ident.identityName.includes("@");
                      const suggested = isDomain
                        ? `hello@${ident.identityName}`
                        : ident.identityName;
                      return (
                        <button
                          key={ident.identityName}
                          type="button"
                          onClick={() => setFromEmail(suggested)}
                          className="cursor-pointer rounded-md bg-surface-sunken px-2 py-0.5 font-mono text-xs text-content-secondary ring-1 ring-inset ring-border-subtle hover:bg-surface-hover hover:text-content-primary"
                        >
                          {ident.identityName}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bc-from-name" required>
                    From name
                  </Label>
                  <Input
                    id="bc-from-name"
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    placeholder="Acme Team"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bc-from-email" required>
                    From email
                  </Label>
                  <Input
                    id="bc-from-email"
                    type="email"
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    placeholder="news@example.com"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bc-reply-to" hint="Optional">
                    Reply-to email
                  </Label>
                  <Input
                    id="bc-reply-to"
                    type="email"
                    value={replyToEmail}
                    onChange={(e) => setReplyToEmail(e.target.value)}
                    placeholder="support@example.com"
                  />
                </div>
              </div>
            </div>

            {/* Audience filters */}
            <div className="flex flex-col gap-3 pt-4 hairline-t">
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium text-content-primary">Audience filters</p>
                <p className="text-xs text-content-tertiary">
                  Leave empty to target all active subscribers. Selected tags use AND logic
                  (subscribers must have all selected tags).
                </p>
              </div>

              {/* Multi-tag selector */}
              <div className="flex flex-col gap-2">
                <Label htmlFor="bc-custom-tag">Tags (AND match)</Label>
                {(data?.tags ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(data?.tags ?? []).map((t) => {
                      const active = selectedTags.includes(t.tag);
                      return (
                        <button
                          key={t.tag}
                          type="button"
                          onClick={() => toggleTag(t.tag)}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium tabular-nums ring-1 ring-inset",
                            active
                              ? "bg-accent-soft text-accent ring-accent/30"
                              : "bg-surface-sunken text-content-secondary ring-border-subtle hover:bg-surface-hover hover:text-content-primary",
                          )}
                        >
                          {active && <Check className="size-3 shrink-0" aria-hidden="true" />}
                          <span>{t.tag}</span>
                          <span className="text-content-tertiary">{formatNumber(t.count)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedTags.filter((tag) => !(data?.tags ?? []).some((t) => t.tag === tag))
                  .length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTags
                      .filter((tag) => !(data?.tags ?? []).some((t) => t.tag === tag))
                      .map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent ring-1 ring-inset ring-accent/30"
                        >
                          <span>{tag}</span>
                          <span aria-hidden="true">×</span>
                        </button>
                      ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      id="bc-custom-tag"
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomTag();
                        }
                      }}
                      placeholder="Add tag filter…"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={addCustomTag}
                    disabled={!customTagInput.trim()}
                  >
                    Add tag
                  </Button>
                </div>
              </div>

              {/* Attribute key=value filters */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-content-primary">
                    Attribute filters
                  </span>
                  <Button variant="ghost" size="sm" iconSide="left" onClick={addAttrRow}>
                    <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                    Add attribute
                  </Button>
                </div>

                {attrRows.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {attrRows.map((row, idx) => (
                      <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <div className="flex flex-col gap-1">
                          <Label htmlFor={`attr-key-${row.id}`}>Key {idx + 1}</Label>
                          <Input
                            id={`attr-key-${row.id}`}
                            value={row.key}
                            onChange={(e) => updateAttrRow(row.id, "key", e.target.value)}
                            placeholder="plan"
                            className="font-mono"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label htmlFor={`attr-val-${row.id}`}>Value</Label>
                          <Input
                            id={`attr-val-${row.id}`}
                            value={row.value}
                            onChange={(e) => updateAttrRow(row.id, "value", e.target.value)}
                            placeholder="pro"
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="md"
                          iconOnly
                          aria-label="Remove attribute filter"
                          onClick={() => removeAttrRow(row.id)}
                        >
                          <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Mandatory Dry Run */}
            <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-sunken p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium text-content-primary">Audience dry run</p>
                  <p className="text-xs text-content-secondary">
                    Required before sending or scheduling. Evaluates exact matching active
                    subscribers without sending any email.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  iconSide="left"
                  loading={dryRunLoading}
                  onClick={() => void handleDryRun()}
                >
                  {!dryRunLoading && <Eye className="size-3.5 shrink-0" aria-hidden="true" />}
                  Preview audience
                </Button>
              </div>

              {dryRunResult !== null && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-raised px-3.5 py-2.5 shadow-raised">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-semibold text-content-primary tabular-nums">
                      {formatNumber(dryRunResult.audienceSize)}
                    </span>
                    <span className="text-sm text-content-secondary">
                      {dryRunResult.audienceSize === 1
                        ? "matching active subscriber"
                        : "matching active subscribers"}
                    </span>
                  </div>
                  <Badge tone={dryRunResult.audienceSize > 0 ? "success" : "warning"}>
                    {dryRunResult.audienceSize > 0 ? "Verified" : "Empty audience"}
                  </Badge>
                </div>
              )}
            </div>

            {/* Delivery timing */}
            <div className="flex flex-col gap-3 pt-4 hairline-t">
              <p className="text-sm font-medium text-content-primary">Delivery timing</p>
              <div
                role="radiogroup"
                aria-label="Delivery timing"
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryMode === "now"}
                  onClick={() => setDeliveryMode("now")}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-left",
                    deliveryMode === "now"
                      ? "border-accent bg-accent-soft/50"
                      : "border-border-subtle bg-surface-page hover:bg-surface-hover/50",
                  )}
                >
                  <Send
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      deliveryMode === "now" ? "text-accent" : "text-content-tertiary",
                    )}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-content-primary">Send now</span>
                    <span className="text-xs text-content-secondary">
                      Invoke BroadcastFn immediately.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryMode === "schedule"}
                  onClick={() => setDeliveryMode("schedule")}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-left",
                    deliveryMode === "schedule"
                      ? "border-accent bg-accent-soft/50"
                      : "border-border-subtle bg-surface-page hover:bg-surface-hover/50",
                  )}
                >
                  <CalendarClock
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      deliveryMode === "schedule" ? "text-accent" : "text-content-tertiary",
                    )}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-content-primary">
                      Schedule for later
                    </span>
                    <span className="text-xs text-content-secondary">
                      One-shot EventBridge Scheduler rule (UTC).
                    </span>
                  </div>
                </button>
              </div>

              {deliveryMode === "schedule" && (
                <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-surface-sunken/60 p-3.5">
                  {!data?.schedulerConfigured && (
                    <div
                      role="alert"
                      className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning"
                    >
                      <span className="font-medium">SCHEDULER_ROLE_ARN is not configured yet.</span>{" "}
                      Deploy the updated Mailshot stack and set{" "}
                      <code className="font-mono">SCHEDULER_ROLE_ARN</code> in{" "}
                      <Link href="/settings" className="underline underline-offset-2">
                        Settings
                      </Link>{" "}
                      to enable scheduled broadcasts.
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bc-sched-date" required>
                        UTC date
                      </Label>
                      <Input
                        id="bc-sched-date"
                        type="date"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bc-sched-time" required>
                        UTC time (24h)
                      </Label>
                      <Input
                        id="bc-sched-time"
                        type="time"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                      />
                    </div>
                  </div>
                  {scheduledIso && (
                    <p className="font-mono text-xs text-content-tertiary tabular-nums">
                      Scheduled UTC timestamp: {scheduledIso}
                    </p>
                  )}
                </div>
              )}
            </div>

            {composerError && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {composerError}
              </p>
            )}

            <DialogFooter>
              <Button
                variant="secondary"
                onClick={() => setComposerOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
                disabled={!canConfirmSend}
              >
                {dryRunResult
                  ? deliveryMode === "schedule"
                    ? `Schedule for ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}`
                    : `Send to ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}`
                  : "Run preview first"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Campaign Detail Dialog */}
      <Dialog
        open={selectedBroadcastId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedBroadcastId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {detailData?.broadcast.subject ?? selectedBroadcastId ?? "Campaign"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {selectedBroadcastId}
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !detailData ? (
            <div className="flex flex-col gap-3 py-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={getBroadcastStatusMeta(detailData.broadcast.status).tone}>
                  {getBroadcastStatusMeta(detailData.broadcast.status).label}
                </Badge>
                <span className="text-xs text-content-secondary tabular-nums">
                  {detailData.broadcast.status === "scheduled"
                    ? `Scheduled for ${formatDateTime(detailData.broadcast.scheduledAt ?? detailData.broadcast.sentAt)}`
                    : `Sent ${formatDateTime(detailData.broadcast.sentAt)}`}
                </span>
              </div>

              <StatStrip
                items={[
                  {
                    label: "Audience",
                    value: formatNumber(detailData.broadcast.audienceSize),
                  },
                  {
                    label: "Delivered",
                    value: formatNumber(detailData.broadcast.deliveryCount),
                  },
                  {
                    label: "Opens",
                    value: formatNumber(detailData.broadcast.openCount),
                    detail:
                      detailData.broadcast.deliveryCount > 0
                        ? formatPercent(
                            detailData.broadcast.openCount / detailData.broadcast.deliveryCount,
                            { isRatio: true },
                          )
                        : undefined,
                  },
                  {
                    label: "Clicks",
                    value: formatNumber(detailData.broadcast.clickCount),
                    detail:
                      detailData.broadcast.deliveryCount > 0
                        ? formatPercent(
                            detailData.broadcast.clickCount / detailData.broadcast.deliveryCount,
                            { isRatio: true },
                          )
                        : undefined,
                  },
                ]}
              />

              {/* Metadata */}
              <dl className="grid grid-cols-1 gap-3 rounded-lg bg-surface-sunken p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Template</dt>
                  <dd className="mt-0.5 font-mono text-xs text-content-primary">
                    {detailData.broadcast.templateKey}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Sender</dt>
                  <dd className="mt-0.5 text-xs text-content-primary">
                    {detailData.broadcast.sender.fromName} &lt;
                    {detailData.broadcast.sender.fromEmail}&gt;
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Tag filters</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {detailData.broadcast.filters?.tags?.length ? (
                      detailData.broadcast.filters.tags.map((tag) => (
                        <Badge key={tag} tone="neutral">
                          {tag}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-content-tertiary">All active subscribers</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Attribute filters</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {detailData.broadcast.filters?.attributes &&
                    Object.keys(detailData.broadcast.filters.attributes).length > 0 ? (
                      Object.entries(detailData.broadcast.filters.attributes).map(([k, v]) => (
                        <Badge key={k} tone="neutral" className="font-mono">
                          {k}={String(v)}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-content-tertiary">None</span>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Engagement Funnel */}
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-content-primary">Engagement funnel</h3>
                {detailData.funnel.length === 0 ? (
                  <p className="text-sm text-content-tertiary">
                    No engagement events recorded yet for this broadcast.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border-subtle">
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableHeaderCell className="pl-3">Template</TableHeaderCell>
                          <TableHeaderCell className="text-right">Delivered</TableHeaderCell>
                          <TableHeaderCell className="text-right">Opens</TableHeaderCell>
                          <TableHeaderCell className="text-right">Clicks</TableHeaderCell>
                          <TableHeaderCell className="pr-3 text-right">Bounces</TableHeaderCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detailData.funnel.map((step) => (
                          <TableRow key={step.templateKey}>
                            <TableCell className="pl-3 font-mono text-xs">
                              {step.templateKey}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.deliveries)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.opens)} (
                              {formatPercent(step.openRate, { isRatio: true })})
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.clicks)} (
                              {formatPercent(step.clickRate, { isRatio: true })})
                            </TableCell>
                            <TableCell className="pr-3 text-right tabular-nums">
                              {formatNumber(step.bounces)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>

              {detailData.broadcast.status === "scheduled" && (
                <div className="flex items-center justify-between gap-4 pt-4 hairline-t">
                  <p className="text-xs text-content-secondary">
                    Cancelling removes the EventBridge Scheduler rule before it triggers.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setCancelTarget(detailData.broadcast)}
                  >
                    Cancel schedule
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel Schedule Confirmation Dialog */}
      <Dialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel scheduled broadcast</DialogTitle>
            <DialogDescription>
              This deletes the EventBridge Scheduler rule for{" "}
              <span className="font-mono text-content-primary">{cancelTarget?.broadcastId}</span>{" "}
              and marks it cancelled. Subscribers will not receive this email.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Keep schedule
            </Button>
            <Button
              variant="danger-solid"
              loading={cancelling}
              onClick={() => void confirmCancelSchedule()}
            >
              Cancel schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
