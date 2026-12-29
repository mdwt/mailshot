import { type NextRequest, NextResponse } from "next/server";
import type { DeliveryStatsSummary } from "@mailshot/sdk/admin";
import type { EmailEventType, StepFunnelMetric, TimeSeriesPoint } from "@mailshot/shared";
import { tryGetAdmin } from "@/lib/studio-context";
import type {
  AnalyticsFunnelRow,
  AnalyticsPartialError,
  AnalyticsRangeDays,
  AnalyticsResponse,
} from "@/components/analytics/types";

export const dynamic = "force-dynamic";

function parseDays(raw: string | null): AnalyticsRangeDays {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getErrorMessage(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  if (typeof reason === "string") return reason;
  return "Request failed";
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

  return [...byKey.entries()]
    .map(([templateKey, m]) => ({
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
    }))
    .sort((a, b) => b.deliveries - a.deliveries || a.templateKey.localeCompare(b.templateKey));
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const days = parseDays(searchParams.get("days"));
  const rawSequenceId = searchParams.get("sequenceId")?.trim() ?? "";
  const sequenceId = rawSequenceId.length > 0 && rawSequenceId !== "all" ? rawSequenceId : null;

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
      error: error ?? null,
      sequences: [],
      broadcasts: [],
      stats: null,
      accountStats: null,
      timeSeries: [],
      funnel: [],
      topLinks: [],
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
      limit: 15,
    }),
    sequenceId
      ? admin.engagement.getSequenceFunnel(sequenceId, { startDate, endDate })
      : Promise.resolve<StepFunnelMetric[]>([]),
  ]);

  const partialErrors: AnalyticsPartialError[] = [];

  const unwrap = <T>(res: PromiseSettledResult<T>, source: string, fallback: T): T => {
    if (res.status === "fulfilled") return res.value;
    partialErrors.push({ source, message: getErrorMessage(res.reason) });
    return fallback;
  };

  const sequences = unwrap(sequencesRes, "Workflows", []);
  const broadcasts = unwrap(broadcastsRes, "Broadcasts", []);
  const accountStats = unwrap(accountStatsRes, "Delivery stats", null);
  const rawTimeSeries = unwrap(timeSeriesRes, "Engagement time series", []);
  const topLinks = unwrap(topLinksRes, "Top clicked links", []);

  let funnel: AnalyticsFunnelRow[] = [];

  if (sequenceId) {
    const rows = unwrap(scopedFunnelRes, "Sequence funnel", []);
    funnel = rows
      .map((row) => ({ ...row, sourceId: sequenceId }))
      .sort((a, b) => b.deliveries - a.deliveries || a.templateKey.localeCompare(b.templateKey));
  } else {
    // Aggregate template funnels across the highest-volume workflows and recent broadcasts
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

      funnel = mergeFunnelRows(fulfilledBatches);
    }
  }

  const filledTimeSeries =
    timeSeriesRes.status === "fulfilled" ? fillTimeSeriesWindow(rawTimeSeries, days, now) : [];

  // When filtered by a workflow or broadcast, derive KPI stats from its scoped time series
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
    funnel,
    topLinks,
    partialErrors,
  };

  return NextResponse.json(payload);
}
