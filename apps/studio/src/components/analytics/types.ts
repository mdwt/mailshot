import type {
  BroadcastWithStats,
  DeliveryStatsSummary,
  LinkClickStat,
  SequenceInfo,
} from "@mailshot/sdk/admin";
import type { StepFunnelMetric, TimeSeriesPoint } from "@mailshot/shared";

export type AnalyticsRangeDays = 7 | 30 | 90;

export interface AnalyticsPartialError {
  source: string;
  message: string;
}

export interface AnalyticsFunnelRow extends StepFunnelMetric {
  sourceId?: string;
}

export interface AnalyticsResponse {
  configured: boolean;
  days: AnalyticsRangeDays;
  period: {
    startDate: string;
    endDate: string;
  };
  sequenceId: string | null;
  missing: string[];
  error: string | null;
  sequences: SequenceInfo[];
  broadcasts: BroadcastWithStats[];
  stats: DeliveryStatsSummary | null;
  accountStats: DeliveryStatsSummary | null;
  timeSeries: TimeSeriesPoint[];
  funnel: AnalyticsFunnelRow[];
  topLinks: LinkClickStat[];
  partialErrors: AnalyticsPartialError[];
}
