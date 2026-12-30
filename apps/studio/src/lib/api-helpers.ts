import { NextResponse } from "next/server";
import type { TimeSeriesPoint } from "@mailshot/shared";
import { toFriendlyError } from "@/lib/errors";

export function errorJson(
  err: unknown,
  context: string,
  status = 500,
  extra?: Record<string, unknown>,
) {
  const friendly = toFriendlyError(err, context);
  return NextResponse.json(
    {
      ...extra,
      title: friendly.title,
      error: friendly.message,
      ...(friendly.action ? { action: friendly.action } : {}),
    },
    { status },
  );
}

export function decodeRouteParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fillTimeSeriesWindow(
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
