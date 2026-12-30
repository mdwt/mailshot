import type {
  BroadcastWithStats,
  DeliveryStatsSummary,
  LinkClickStat,
  SequenceInfo,
} from "@mailshot/sdk/admin";
import type { StepFunnelMetric, TimeSeriesPoint } from "@mailshot/shared";

export type AnalyticsRangeDays = 7 | 30 | 90;

export type FunnelSortField =
  | "templateKey"
  | "deliveries"
  | "opens"
  | "openRate"
  | "clicks"
  | "clickRate"
  | "bounces"
  | "unsubscribes";

export type LinksSortField = "url" | "clicks" | "uniqueSubscribers";

export type SortDirection = "asc" | "desc";

export interface AnalyticsPartialError {
  source: string;
  message: string;
}

export interface AnalyticsFunnelRow extends StepFunnelMetric {
  sourceId?: string;
  variantGroup?: string;
  variantLabel?: string;
  isLeadingVariant?: boolean;
}

export interface PaginatedSlice<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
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
  funnelPage: PaginatedSlice<AnalyticsFunnelRow>;
  linksPage: PaginatedSlice<LinkClickStat>;
  totalLinkClicks: number;
  partialErrors: AnalyticsPartialError[];
}
