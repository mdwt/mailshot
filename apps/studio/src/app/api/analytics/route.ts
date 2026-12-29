import { type NextRequest, NextResponse } from "next/server";
import type { DeliveryStatsSummary, LinkClickStat } from "@mailshot/sdk/admin";
import type { EmailEventType, StepFunnelMetric, TimeSeriesPoint } from "@mailshot/shared";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";
import type {
  AnalyticsFunnelRow,
  AnalyticsPartialError,
  AnalyticsRangeDays,
  AnalyticsResponse,
  FunnelSortField,
  LinksSortField,
  PaginatedSlice,
  SortDirection,
} from "@/components/analytics/types";

export const dynamic = "force-dynamic";

const FUNNEL_SORT_FIELDS = new Set<FunnelSortField>([
  "templateKey",
  "deliveries",
  "opens",
  "openRate",
  "clicks",
  "clickRate",
  "bounces",
]);

const LINKS_SORT_FIELDS = new Set<LinksSortField>(["url", "clicks", "uniqueSubscribers"]);

function parseDays(raw: string | null): AnalyticsRangeDays {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

function parsePositiveInt(raw: string | null, fallback: number, max?: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return max ? Math.min(parsed, max) : parsed;
}

function parseSortDir(raw: string | null, fallback: SortDirection): SortDirection {
  if (raw === "asc" || raw === "desc") return raw;
  return fallback;
}

function parseFunnelSortBy(raw: string | null): FunnelSortField {
  if (raw && FUNNEL_SORT_FIELDS.has(raw as FunnelSortField)) {
    return raw as FunnelSortField;
  }
  return "deliveries";
}

function parseLinksSortBy(raw: string | null): LinksSortField {
  if (raw && LINKS_SORT_FIELDS.has(raw as LinksSortField)) {
    return raw as LinksSortField;
  }
  return "clicks";
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function fillTimeSeriesWindow(
  points: TimeSeriesPoint[],
  days: number,
  endDate: Date,
): TimeSeriesPoint[] {
  const byDate = new Map(points.map((p) => [p.date, p]));
  const filled: TimeSeriesPoint[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(endDate.getTime() - offset * 86_400_000);
    const key = toIsoDate(d);
    filled.push(
      byDate.get(key) ?? {
        date: key,
        delivery: 0,
        open: 0,
        click: 0,
        bounce: 0,
        complaint: 0,
        reply: 0,
      },
    );
  }

  return filled;
}

function computeStatsFromTimeSeries(
  points: TimeSeriesPoint[],
  startDate: string,
  endDate: string,
): DeliveryStatsSummary {
  const counts: Record<EmailEventType, number> = {
    delivery: 0,
    open: 0,
    click: 0,
    bounce: 0,
    complaint: 0,
    reply: 0,
  };

  for (const point of points) {
    counts.delivery += point.delivery;
    counts.open += point.open;
    counts.click += point.click;
    counts.bounce += point.bounce;
    counts.complaint += point.complaint;
    counts.reply += point.reply;
  }

  const delivered = counts.delivery;
  const totalSentApprox = delivered + counts.bounce;
  const total =
    counts.delivery + counts.open + counts.click + counts.bounce + counts.complaint + counts.reply;

  return {
    period: { startDate, endDate },
    counts,
    total,
    openRate: delivered > 0 ? counts.open / delivered : 0,
    clickRate: delivered > 0 ? counts.click / delivered : 0,
    bounceRate: totalSentApprox > 0 ? counts.bounce / totalSentApprox : 0,
    complaintRate: delivered > 0 ? counts.complaint / delivered : 0,
  };
}

function mergeFunnelRows(
  batches: Array<{ sourceId: string; rows: StepFunnelMetric[] }>,
): AnalyticsFunnelRow[] {
  const byKey = new Map<
    string,
    {
      sourceId: string;
      subject?: string;
      deliveries: number;
      opens: number;
      clicks: number;
      bounces: number;
      complaints: number;
    }
  >();

  for (const { sourceId, rows } of batches) {
    for (const row of rows) {
      const existing = byKey.get(row.templateKey);
      if (!existing) {
        byKey.set(row.templateKey, {
          sourceId,
          subject: row.subject,
          deliveries: row.deliveries,
          opens: row.opens,
          clicks: row.clicks,
          bounces: row.bounces,
          complaints: row.complaints,
        });
      } else {
        if (!existing.subject && row.subject) existing.subject = row.subject;
        existing.deliveries += row.deliveries;
        existing.opens += row.opens;
        existing.clicks += row.clicks;
        existing.bounces += row.bounces;
        existing.complaints += row.complaints;
      }
    }
  }

  return [...byKey.entries()].map(([templateKey, m]) => ({
    templateKey,
    sourceId: m.sourceId,
    subject: m.subject,
    deliveries: m.deliveries,
    opens: m.opens,
    clicks: m.clicks,
    bounces: m.bounces,
    complaints: m.complaints,
    openRate: m.deliveries > 0 ? m.opens / m.deliveries : 0,
    clickRate: m.deliveries > 0 ? m.clicks / m.deliveries : 0,
  }));
}

/**
 * Identify A/B sibling templates sharing a normalized prefix
 * (e.g. `onboarding/welcome-a` and `onboarding/welcome-b`, or `step-v1` / `step-v2`)
 * and annotate the leading variant by click rate (tie-breaking on open rate)
 * across the full funnel set before server-side pagination.
 */
function annotateAbVariants(rows: AnalyticsFunnelRow[]): AnalyticsFunnelRow[] {
  const variantPattern = /^(.+?)(?:[-_](?:variant[-_]?)?)(v?[1-9]|[a-d])$/i;
  const groups = new Map<string, Array<{ row: AnalyticsFunnelRow; variantLabel: string }>>();

  for (const row of rows) {
    const match = row.templateKey.match(variantPattern);
    if (!match) continue;
    const prefix = match[1].toLowerCase();
    const variantLabel = match[2].toUpperCase();
    const bucket = groups.get(prefix) ?? [];
    bucket.push({ row, variantLabel });
    groups.set(prefix, bucket);
  }

  const annotations = new Map<
    string,
    { variantGroup: string; variantLabel: string; isLeadingVariant: boolean }
  >();

  for (const [groupKey, members] of groups.entries()) {
    if (members.length < 2) continue;

    const scored = members
      .filter((m) => m.row.deliveries > 0)
      .sort((a, b) => {
        if (b.row.clickRate !== a.row.clickRate) {
          return b.row.clickRate - a.row.clickRate;
        }
        return b.row.openRate - a.row.openRate;
      });

    let leaderKey: string | null = null;
    if (scored.length >= 2) {
      const first = scored[0].row;
      const second = scored[1].row;
      if (first.clickRate > second.clickRate || first.openRate > second.openRate) {
        leaderKey = first.templateKey;
      }
    } else if (scored.length === 1) {
      leaderKey = scored[0].row.templateKey;
    }

    for (const member of members) {
      annotations.set(member.row.templateKey, {
        variantGroup: groupKey,
        variantLabel: member.variantLabel,
        isLeadingVariant: member.row.templateKey === leaderKey,
      });
    }
  }

  return rows.map((row) => {
    const ann = annotations.get(row.templateKey);
    return ann ? { ...row, ...ann } : row;
  });
}

function paginateSlice<T>(items: T[], requestedPage: number, pageSize: number): PaginatedSlice<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total,
    page,
    pageSize,
  };
}

function filterSortAndSliceFunnel(
  rows: AnalyticsFunnelRow[],
  options: {
    query: string;
    sortBy: FunnelSortField;
    sortDir: SortDirection;
    page: number;
    pageSize: number;
  },
): PaginatedSlice<AnalyticsFunnelRow> {
  const q = options.query.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (row) =>
          row.templateKey.toLowerCase().includes(q) ||
          (row.subject ?? "").toLowerCase().includes(q) ||
          (row.sourceId ?? "").toLowerCase().includes(q),
      )
    : [...rows];

  const dir = options.sortDir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const cmp =
      options.sortBy === "templateKey"
        ? a.templateKey.localeCompare(b.templateKey, undefined, { sensitivity: "base" })
        : a[options.sortBy] - b[options.sortBy];
    return cmp !== 0
      ? cmp * dir
      : a.templateKey.localeCompare(b.templateKey, undefined, { sensitivity: "base" });
  });

  return paginateSlice(filtered, options.page, options.pageSize);
}

function filterSortAndSliceLinks(
  rows: LinkClickStat[],
  options: {
    query: string;
    sortBy: LinksSortField;
    sortDir: SortDirection;
    page: number;
    pageSize: number;
  },
): PaginatedSlice<LinkClickStat> {
  const q = options.query.trim().toLowerCase();
  const filtered = q ? rows.filter((row) => row.url.toLowerCase().includes(q)) : [...rows];

  const dir = options.sortDir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const cmp =
      options.sortBy === "url"
        ? a.url.localeCompare(b.url, undefined, { sensitivity: "base" })
        : a[options.sortBy] - b[options.sortBy];
    return cmp !== 0 ? cmp * dir : a.url.localeCompare(b.url, undefined, { sensitivity: "base" });
  });

  return paginateSlice(filtered, options.page, options.pageSize);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const days = parseDays(searchParams.get("days"));
    const rawSequenceId = searchParams.get("sequenceId")?.trim() ?? "";
    const sequenceId = rawSequenceId.length > 0 && rawSequenceId !== "all" ? rawSequenceId : null;

    const funnelPageNum = parsePositiveInt(searchParams.get("funnelPage"), 1);
    const funnelPageSize = parsePositiveInt(searchParams.get("funnelPageSize"), 10, 50);
    const funnelQuery = searchParams.get("funnelQuery") ?? "";
    const funnelSortBy = parseFunnelSortBy(searchParams.get("funnelSortBy"));
    const funnelSortDir = parseSortDir(searchParams.get("funnelSortDir"), "desc");

    const linksPageNum = parsePositiveInt(searchParams.get("linksPage"), 1);
    const linksPageSize = parsePositiveInt(searchParams.get("linksPageSize"), 10, 50);
    const linksQuery = searchParams.get("linksQuery") ?? "";
    const linksSortBy = parseLinksSortBy(searchParams.get("linksSortBy"));
    const linksSortDir = parseSortDir(searchParams.get("linksSortDir"), "desc");

    const now = new Date();
    const endDate = toIsoDate(now);
    const startDate = toIsoDate(new Date(now.getTime() - (days - 1) * 86_400_000));

    const { admin, missing, error } = tryGetAdmin();

    if (!admin) {
      const payload: AnalyticsResponse = {
        configured: false,
        days,
        period: { startDate, endDate },
        sequenceId,
        missing,
        error: error ? formatFriendlyError(error, "connect to AWS") : null,
        sequences: [],
        broadcasts: [],
        stats: null,
        accountStats: null,
        timeSeries: [],
        funnelPage: { items: [], total: 0, page: 1, pageSize: funnelPageSize },
        linksPage: { items: [], total: 0, page: 1, pageSize: linksPageSize },
        totalLinkClicks: 0,
        partialErrors: [],
      };
      return NextResponse.json(payload);
    }

    const [
      sequencesRes,
      broadcastsRes,
      accountStatsRes,
      timeSeriesRes,
      topLinksRes,
      scopedFunnelRes,
    ] = await Promise.allSettled([
      admin.sequences.list(),
      admin.broadcasts.list(20),
      admin.engagement.getDeliveryStats(startDate, endDate),
      admin.engagement.getTimeSeries({
        sequenceId: sequenceId ?? undefined,
        startDate,
        endDate,
      }),
      admin.engagement.getTopLinks({
        sequenceId: sequenceId ?? undefined,
        startDate,
        endDate,
        limit: 200,
      }),
      sequenceId
        ? admin.engagement.getSequenceFunnel(sequenceId, { startDate, endDate })
        : Promise.resolve<StepFunnelMetric[]>([]),
    ]);

    const partialErrors: AnalyticsPartialError[] = [];

    const unwrap = <T>(
      res: PromiseSettledResult<T>,
      source: string,
      context: string,
      fallback: T,
    ): T => {
      if (res.status === "fulfilled") return res.value;
      partialErrors.push({
        source,
        message: formatFriendlyError(res.reason, context),
      });
      return fallback;
    };

    const sequences = unwrap(sequencesRes, "Workflows", "load workflows", []);
    const broadcasts = unwrap(broadcastsRes, "Broadcasts", "load broadcasts", []);
    const accountStats = unwrap(accountStatsRes, "Delivery stats", "load delivery metrics", null);
    const rawTimeSeries = unwrap(timeSeriesRes, "Engagement trend", "load engagement activity", []);
    const allTopLinks = unwrap(topLinksRes, "Top clicked links", "load clicked links", []);

    let rawFunnel: AnalyticsFunnelRow[] = [];

    if (sequenceId) {
      const rows = unwrap(scopedFunnelRes, "Sequence funnel", "load template funnel metrics", []);
      rawFunnel = rows.map((row) => ({ ...row, sourceId: sequenceId }));
    } else {
      const candidateSources = [
        ...sequences.map((seq) => ({
          id: seq.sequenceId,
          volume: seq.counters.deliveryCount + seq.activeExecutionCount,
        })),
        ...broadcasts.map((b) => ({
          id: b.broadcastId,
          volume: b.deliveryCount + b.audienceSize,
        })),
      ]
        .sort((a, b) => b.volume - a.volume)
        .slice(0, 8);

      if (candidateSources.length > 0) {
        const funnelResults = await Promise.allSettled(
          candidateSources.map(async (src) => ({
            sourceId: src.id,
            rows: await admin.engagement.getSequenceFunnel(src.id, {
              startDate,
              endDate,
            }),
          })),
        );

        const fulfilledBatches: Array<{
          sourceId: string;
          rows: StepFunnelMetric[];
        }> = [];

        for (const res of funnelResults) {
          if (res.status === "fulfilled") {
            fulfilledBatches.push(res.value);
          }
        }

        rawFunnel = mergeFunnelRows(fulfilledBatches);
      }
    }

    const annotatedFunnel = annotateAbVariants(rawFunnel);
    const funnelPage = filterSortAndSliceFunnel(annotatedFunnel, {
      query: funnelQuery,
      sortBy: funnelSortBy,
      sortDir: funnelSortDir,
      page: funnelPageNum,
      pageSize: funnelPageSize,
    });

    const totalLinkClicks = allTopLinks.reduce((sum, item) => sum + item.clicks, 0);
    const linksPage = filterSortAndSliceLinks(allTopLinks, {
      query: linksQuery,
      sortBy: linksSortBy,
      sortDir: linksSortDir,
      page: linksPageNum,
      pageSize: linksPageSize,
    });

    const filledTimeSeries =
      timeSeriesRes.status === "fulfilled" ? fillTimeSeriesWindow(rawTimeSeries, days, now) : [];

    const stats: DeliveryStatsSummary | null = sequenceId
      ? timeSeriesRes.status === "fulfilled"
        ? computeStatsFromTimeSeries(rawTimeSeries, startDate, endDate)
        : null
      : accountStats;

    const payload: AnalyticsResponse = {
      configured: true,
      days,
      period: { startDate, endDate },
      sequenceId,
      missing: [],
      error: null,
      sequences,
      broadcasts,
      stats,
      accountStats,
      timeSeries: filledTimeSeries,
      funnelPage,
      linksPage,
      totalLinkClicks,
      partialErrors,
    };

    return NextResponse.json(payload);
  } catch (err) {
    const friendly = toFriendlyError(err, "load analytics");
    return NextResponse.json(
      {
        title: friendly.title,
        error: friendly.message,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}
