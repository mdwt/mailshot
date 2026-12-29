import { NextResponse } from "next/server";
import type { TimeSeriesPoint } from "@mailshot/shared";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
import { listLocalSequences, type LocalSequenceEntry } from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";
import type {
  DashboardResponse,
  LocalSequenceSummary,
  PartialErrorInfo,
} from "@/components/dashboard/types";

export const dynamic = "force-dynamic";

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function summarizeLocalSequences(entries: LocalSequenceEntry[]): LocalSequenceSummary[] {
  return entries.map((entry) => ({
    id: entry.id,
    dir: entry.dir,
    stepCount: entry.definition?.steps.length ?? 0,
    templateCount: entry.templates.length,
    triggerDetailType: entry.definition?.trigger.detailType ?? null,
    fromEmail: entry.definition?.sender.fromEmail ?? null,
    transactional: Boolean(entry.definition?.transactional),
    canonical: entry.canonical,
    error: entry.error ? formatFriendlyError(entry.error, `read workflow ${entry.id}`) : undefined,
  }));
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
        unsubscribe: 0,
      },
    );
  }

  return filled;
}

async function readLocalSequencesSafe(projectDir: string | null): Promise<LocalSequenceSummary[]> {
  if (!projectDir) return [];
  try {
    const entries = await listLocalSequences(projectDir);
    return summarizeLocalSequences(entries);
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const mode = getStudioMode();
    const projectDir = getProjectDir();
    const { admin, config, missing, error } = tryGetAdmin();

    if (!admin) {
      const localSequences = await readLocalSequencesSafe(projectDir);
      const payload: DashboardResponse = {
        configured: false,
        mode,
        projectDir,
        stackName: config.stackName ?? null,
        region: config.region ?? "us-east-1",
        missing,
        error: error ? formatFriendlyError(error, "connect to AWS") : null,
        identity: null,
        stack: null,
        ses: null,
        sequences: [],
        broadcasts: [],
        stats: null,
        timeSeries: [],
        localSequences,
        recentEvents: [],
        partialErrors: [],
      };
      return NextResponse.json(payload);
    }

    const now = new Date();
    const today = toIsoDate(now);
    const thirtyDaysAgo = toIsoDate(new Date(now.getTime() - 29 * 86_400_000));

    const [
      identityRes,
      stackRes,
      sesRes,
      sequencesRes,
      broadcastsRes,
      statsRes,
      timeSeriesRes,
      localSeqRes,
    ] = await Promise.allSettled([
      admin.system.whoami(),
      admin.system.stackStatus(),
      admin.system.sesAccountSummary(),
      admin.sequences.list(),
      admin.broadcasts.list(10),
      admin.engagement.getDeliveryStats(thirtyDaysAgo, today),
      admin.engagement.getTimeSeries({
        startDate: thirtyDaysAgo,
        endDate: today,
      }),
      projectDir ? listLocalSequences(projectDir) : Promise.resolve([]),
    ]);

    const partialErrors: PartialErrorInfo[] = [];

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

    const identity = unwrap(identityRes, "AWS identity", "verify AWS identity", null);
    const stack = unwrap(
      stackRes,
      "CloudFormation stack",
      "inspect the CloudFormation stack",
      null,
    );
    const ses = unwrap(sesRes, "SES account", "check Amazon SES status", null);
    const sequences = unwrap(sequencesRes, "Workflows", "load workflows", []);
    const broadcasts = unwrap(broadcastsRes, "Broadcasts", "load broadcasts", []);
    const stats = unwrap(statsRes, "Delivery stats", "load delivery metrics", null);
    const rawTimeSeries = unwrap(timeSeriesRes, "Engagement trend", "load engagement activity", []);
    const rawLocalSequences = unwrap(
      localSeqRes,
      "Local workflows",
      "read local workflow files",
      [],
    );

    const payload: DashboardResponse = {
      configured: true,
      mode,
      projectDir,
      stackName: config.stackName ?? null,
      region: config.region ?? "us-east-1",
      missing: [],
      error: null,
      identity,
      stack,
      ses,
      sequences,
      broadcasts,
      stats,
      timeSeries:
        timeSeriesRes.status === "fulfilled" ? fillTimeSeriesWindow(rawTimeSeries, 30, now) : [],
      localSequences: summarizeLocalSequences(rawLocalSequences),
      recentEvents: [],
      partialErrors,
    };

    return NextResponse.json(payload);
  } catch (err) {
    const friendly = toFriendlyError(err, "load dashboard overview");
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
