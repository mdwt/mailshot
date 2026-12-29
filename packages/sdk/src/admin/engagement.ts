import {
  type DynamoDBClient,
  QueryCommand,
  ScanCommand,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { subscriberPK, EVT_SK_PREFIX, TEMPLATE_INDEX, SEQUENCE_INDEX } from "@mailshot/shared";
import type {
  EmailEvent,
  EmailEventType,
  StepFunnelMetric,
  TimeSeriesPoint,
} from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";
import { type PageResult, clampLimit, decodeCursor, encodeCursor } from "./pagination.js";

function buildSkRange(
  startDate?: string,
  endDate?: string,
): {
  expression: string;
  values: Record<string, unknown>;
} {
  if (startDate && endDate) {
    return {
      expression: "SK BETWEEN :skStart AND :skEnd",
      values: {
        ":skStart": `${EVT_SK_PREFIX}${startDate}`,
        ":skEnd": `${EVT_SK_PREFIX}${endDate}~`,
      },
    };
  }
  return {
    expression: "begins_with(SK, :skPrefix)",
    values: { ":skPrefix": EVT_SK_PREFIX },
  };
}

export interface DeliveryStatsSummary {
  period: { startDate: string; endDate: string };
  counts: Record<EmailEventType, number>;
  total: number;
  openRate: number;
  clickRate: number;
  bounceRate: number;
  complaintRate: number;
}

export interface LinkClickStat {
  url: string;
  clicks: number;
  uniqueSubscribers: number;
}

export class EngagementService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
  ) {}

  async getSubscriberEvents(
    email: string,
    options?: {
      eventType?: EmailEventType;
      startDate?: string;
      endDate?: string;
      limit?: number;
    },
  ): Promise<EmailEvent[]> {
    const skRange = buildSkRange(options?.startDate, options?.endDate);
    const filterValues: Record<string, unknown> = {};
    let filterExpression: string | undefined;

    if (options?.eventType) {
      filterExpression = "eventType = :eventType";
      filterValues[":eventType"] = options.eventType;
    }

    const result = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.eventsTableName,
        KeyConditionExpression: `PK = :pk AND ${skRange.expression}`,
        ...(filterExpression ? { FilterExpression: filterExpression } : {}),
        ExpressionAttributeValues: marshall({
          ":pk": subscriberPK(email),
          ...skRange.values,
          ...filterValues,
        }),
        ScanIndexForward: false,
        Limit: Math.min(options?.limit ?? 50, 200),
      }),
    );

    return (result.Items ?? []).map((i) => unmarshall(i) as EmailEvent);
  }

  async getSubscriberEventsPage(
    email: string,
    options?: {
      eventType?: EmailEventType;
      startDate?: string;
      endDate?: string;
      limit?: number;
      cursor?: string;
    },
  ): Promise<PageResult<EmailEvent>> {
    const limit = clampLimit(options?.limit, 25, 100);
    const skRange = buildSkRange(options?.startDate, options?.endDate);
    const filterValues: Record<string, unknown> = {};
    let filterExpression: string | undefined;

    if (options?.eventType) {
      filterExpression = "eventType = :eventType";
      filterValues[":eventType"] = options.eventType;
    }

    const MAX_PAGES = 5;
    let lastKey: Record<string, AttributeValue> | undefined = decodeCursor(options?.cursor);
    const items: EmailEvent[] = [];
    let pages = 0;

    while (items.length < limit && pages < MAX_PAGES) {
      pages++;
      const result = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.eventsTableName,
          KeyConditionExpression: `PK = :pk AND ${skRange.expression}`,
          ...(filterExpression ? { FilterExpression: filterExpression } : {}),
          ExpressionAttributeValues: marshall({
            ":pk": subscriberPK(email),
            ...skRange.values,
            ...filterValues,
          }),
          ScanIndexForward: false,
          Limit: limit,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      const rawItems = result.Items ?? [];
      for (let idx = 0; idx < rawItems.length; idx++) {
        const raw = rawItems[idx];
        items.push(unmarshall(raw) as EmailEvent);
        if (items.length === limit) {
          const nextKey =
            idx < rawItems.length - 1 ? { PK: raw.PK, SK: raw.SK } : result.LastEvaluatedKey;
          return { items, nextCursor: encodeCursor(nextKey) };
        }
      }

      lastKey = result.LastEvaluatedKey;
      if (!lastKey || !filterExpression) break;
    }

    return { items, nextCursor: encodeCursor(lastKey) };
  }

  async getTemplateEvents(
    templateKey: string,
    options?: {
      eventType?: EmailEventType;
      startDate?: string;
      endDate?: string;
      limit?: number;
    },
  ): Promise<EmailEvent[]> {
    const skRange = buildSkRange(options?.startDate, options?.endDate);
    const filterValues: Record<string, unknown> = {};
    let filterExpression: string | undefined;

    if (options?.eventType) {
      filterExpression = "eventType = :eventType";
      filterValues[":eventType"] = options.eventType;
    }

    const result = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.eventsTableName,
        IndexName: TEMPLATE_INDEX,
        KeyConditionExpression: `templateKey = :tk AND ${skRange.expression}`,
        ...(filterExpression ? { FilterExpression: filterExpression } : {}),
        ExpressionAttributeValues: marshall({
          ":tk": templateKey,
          ...skRange.values,
          ...filterValues,
        }),
        ScanIndexForward: false,
        Limit: Math.min(options?.limit ?? 100, 500),
      }),
    );

    return (result.Items ?? []).map((i) => unmarshall(i) as EmailEvent);
  }

  async getSequenceEvents(
    sequenceId: string,
    options?: {
      eventType?: EmailEventType;
      startDate?: string;
      endDate?: string;
      limit?: number;
    },
  ): Promise<EmailEvent[]> {
    const skRange = buildSkRange(options?.startDate, options?.endDate);
    const filterValues: Record<string, unknown> = {};
    let filterExpression: string | undefined;

    if (options?.eventType) {
      filterExpression = "eventType = :eventType";
      filterValues[":eventType"] = options.eventType;
    }

    const result = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.eventsTableName,
        IndexName: SEQUENCE_INDEX,
        KeyConditionExpression: `sequenceId = :seqId AND ${skRange.expression}`,
        ...(filterExpression ? { FilterExpression: filterExpression } : {}),
        ExpressionAttributeValues: marshall({
          ":seqId": sequenceId,
          ...skRange.values,
          ...filterValues,
        }),
        ScanIndexForward: false,
        Limit: Math.min(options?.limit ?? 200, 1000),
      }),
    );

    return (result.Items ?? []).map((i) => unmarshall(i) as EmailEvent);
  }

  async getDeliveryStats(startDate: string, endDate: string): Promise<DeliveryStatsSummary> {
    const result = await this.dynamo.send(
      new ScanCommand({
        TableName: this.config.eventsTableName,
        FilterExpression: "SK BETWEEN :skStart AND :skEnd",
        ExpressionAttributeValues: marshall({
          ":skStart": `${EVT_SK_PREFIX}${startDate}`,
          ":skEnd": `${EVT_SK_PREFIX}${endDate}~`,
        }),
      }),
    );

    const items = (result.Items ?? []).map((i) => unmarshall(i) as EmailEvent);
    const counts: Record<EmailEventType, number> = {
      delivery: 0,
      open: 0,
      click: 0,
      bounce: 0,
      complaint: 0,
      reply: 0,
    };

    for (const item of items) {
      if (item.eventType in counts) {
        counts[item.eventType]++;
      }
    }

    const delivered = counts.delivery;
    const totalSentApprox = delivered + counts.bounce;

    return {
      period: { startDate, endDate },
      counts,
      total: items.length,
      openRate: delivered > 0 ? counts.open / delivered : 0,
      clickRate: delivered > 0 ? counts.click / delivered : 0,
      bounceRate: totalSentApprox > 0 ? counts.bounce / totalSentApprox : 0,
      complaintRate: delivered > 0 ? counts.complaint / delivered : 0,
    };
  }

  /** Aggregate per-template funnel metrics for a sequence or broadcast. */
  async getSequenceFunnel(
    sequenceId: string,
    options?: { startDate?: string; endDate?: string },
  ): Promise<StepFunnelMetric[]> {
    const events = await this.getSequenceEvents(sequenceId, {
      ...options,
      limit: 1000,
    });

    const byTemplate = new Map<
      string,
      {
        subject?: string;
        deliveries: number;
        opens: number;
        clicks: number;
        bounces: number;
        complaints: number;
      }
    >();

    for (const evt of events) {
      const key = evt.templateKey || "unknown";
      let entry = byTemplate.get(key);
      if (!entry) {
        entry = {
          subject: evt.subject,
          deliveries: 0,
          opens: 0,
          clicks: 0,
          bounces: 0,
          complaints: 0,
        };
        byTemplate.set(key, entry);
      }
      if (!entry.subject && evt.subject) entry.subject = evt.subject;
      if (evt.eventType === "delivery") entry.deliveries++;
      else if (evt.eventType === "open") entry.opens++;
      else if (evt.eventType === "click") entry.clicks++;
      else if (evt.eventType === "bounce") entry.bounces++;
      else if (evt.eventType === "complaint") entry.complaints++;
    }

    return [...byTemplate.entries()].map(([templateKey, m]) => ({
      templateKey,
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

  /** Group engagement events by YYYY-MM-DD for stacked time-series charts. */
  async getTimeSeries(options: {
    sequenceId?: string;
    startDate: string;
    endDate: string;
  }): Promise<TimeSeriesPoint[]> {
    let events: EmailEvent[];
    if (options.sequenceId) {
      events = await this.getSequenceEvents(options.sequenceId, {
        startDate: options.startDate,
        endDate: options.endDate,
        limit: 1000,
      });
    } else {
      const res = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.eventsTableName,
          FilterExpression: "SK BETWEEN :skStart AND :skEnd",
          ExpressionAttributeValues: marshall({
            ":skStart": `${EVT_SK_PREFIX}${options.startDate}`,
            ":skEnd": `${EVT_SK_PREFIX}${options.endDate}~`,
          }),
        }),
      );
      events = (res.Items ?? []).map((i) => unmarshall(i) as EmailEvent);
    }

    const byDate = new Map<string, TimeSeriesPoint>();
    for (const evt of events) {
      const date = (evt.timestamp ?? "").slice(0, 10);
      if (!date) continue;
      let point = byDate.get(date);
      if (!point) {
        point = { date, delivery: 0, open: 0, click: 0, bounce: 0, complaint: 0, reply: 0 };
        byDate.set(date, point);
      }
      if (evt.eventType in point) {
        point[evt.eventType]++;
      }
    }

    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  /** Aggregate top clicked links for a sequence/broadcast or across a date window. */
  async getTopLinks(options: {
    sequenceId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }): Promise<LinkClickStat[]> {
    let events: EmailEvent[];
    if (options.sequenceId) {
      events = await this.getSequenceEvents(options.sequenceId, {
        eventType: "click",
        startDate: options.startDate,
        endDate: options.endDate,
        limit: 1000,
      });
    } else {
      const skRange = buildSkRange(options.startDate, options.endDate);
      const res = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.eventsTableName,
          FilterExpression: `${skRange.expression} AND eventType = :click`,
          ExpressionAttributeValues: marshall({
            ...skRange.values,
            ":click": "click",
          }),
        }),
      );
      events = (res.Items ?? []).map((i) => unmarshall(i) as EmailEvent);
    }

    const map = new Map<string, { clicks: number; subscribers: Set<string> }>();
    for (const evt of events) {
      if (!evt.linkUrl) continue;
      let entry = map.get(evt.linkUrl);
      if (!entry) {
        entry = { clicks: 0, subscribers: new Set() };
        map.set(evt.linkUrl, entry);
      }
      entry.clicks++;
      entry.subscribers.add(evt.PK);
    }

    return [...map.entries()]
      .map(([url, data]) => ({
        url,
        clicks: data.clicks,
        uniqueSubscribers: data.subscribers.size,
      }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, options.limit ?? 20);
  }
}
