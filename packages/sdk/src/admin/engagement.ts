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

/**
 * Only hard/permanent (or undetermined/legacy untyped) bounces count toward
 * SES bounce-rate thresholds; transient soft bounces are excluded.
 */
function isHardBounce(event: EmailEvent): boolean {
  return (
    !event.bounceType || event.bounceType === "Permanent" || event.bounceType === "Undetermined"
  );
}

export interface DeliveryStatsSummary {
  period: { startDate: string; endDate: string };
  counts: Record<EmailEventType, number>;
  total: number;
  unsubscribes: number;
  openRate: number;
  clickRate: number;
  bounceRate: number;
  complaintRate: number;
  unsubscribeRate: number;
}

export interface LinkClickStat {
  url: string;
  clicks: number;
  uniqueSubscribers: number;
}

export interface TemplateFunnelWithSource extends StepFunnelMetric {
  sequenceId?: string;
}

export class EngagementService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
  ) {}

  private async queryEvents(params: {
    indexName?: string;
    keyConditionExpression: string;
    expressionValues: Record<string, unknown>;
    eventType?: EmailEventType;
    limit?: number;
  }): Promise<EmailEvent[]> {
    const filterValues: Record<string, unknown> = {};
    let filterExpression: string | undefined;

    if (params.eventType) {
      filterExpression = "eventType = :eventType";
      filterValues[":eventType"] = params.eventType;
    }

    const marshalledValues = marshall({
      ...params.expressionValues,
      ...filterValues,
    });

    const items: EmailEvent[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const remaining = params.limit !== undefined ? params.limit - items.length : undefined;
      // Never pass a small Limit alongside FilterExpression since DynamoDB
      // applies Limit before FilterExpression.
      const queryLimit = remaining !== undefined && !filterExpression ? remaining : undefined;

      const result = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.eventsTableName,
          ...(params.indexName ? { IndexName: params.indexName } : {}),
          KeyConditionExpression: params.keyConditionExpression,
          ...(filterExpression ? { FilterExpression: filterExpression } : {}),
          ExpressionAttributeValues: marshalledValues,
          ScanIndexForward: false,
          ...(queryLimit !== undefined ? { Limit: queryLimit } : {}),
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      for (const raw of result.Items ?? []) {
        items.push(unmarshall(raw) as EmailEvent);
        if (params.limit !== undefined && items.length >= params.limit) {
          return items;
        }
      }

      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    return items;
  }

  private async scanAllEvents(
    filterExpression: string,
    expressionValues: Record<string, unknown>,
  ): Promise<EmailEvent[]> {
    const items: EmailEvent[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;
    const marshalledValues = marshall(expressionValues);

    do {
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.eventsTableName,
          FilterExpression: filterExpression,
          ExpressionAttributeValues: marshalledValues,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      for (const raw of result.Items ?? []) {
        items.push(unmarshall(raw) as EmailEvent);
      }

      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    return items;
  }

  private aggregateFunnelEvents(
    events: EmailEvent[],
    options?: { skipStudioSyntheticUnsubscribe?: boolean },
  ): TemplateFunnelWithSource[] {
    const byTemplate = new Map<
      string,
      {
        sequenceId?: string;
        subject?: string;
        deliveries: number;
        opens: number;
        clicks: number;
        bounces: number;
        complaints: number;
        unsubscribes: number;
      }
    >();

    for (const evt of events) {
      if (
        options?.skipStudioSyntheticUnsubscribe &&
        evt.sequenceId === "studio" &&
        evt.templateKey === "unsubscribe"
      ) {
        continue;
      }

      const key = evt.templateKey || "unknown";
      const isRealEmailSubject = evt.eventType !== "unsubscribe" && Boolean(evt.subject);
      let entry = byTemplate.get(key);
      if (!entry) {
        entry = {
          sequenceId: evt.sequenceId || undefined,
          subject: isRealEmailSubject ? evt.subject : undefined,
          deliveries: 0,
          opens: 0,
          clicks: 0,
          bounces: 0,
          complaints: 0,
          unsubscribes: 0,
        };
        byTemplate.set(key, entry);
      }
      if (!entry.subject && isRealEmailSubject) entry.subject = evt.subject;
      if (!entry.sequenceId && evt.sequenceId) entry.sequenceId = evt.sequenceId;
      switch (evt.eventType) {
        case "delivery":
          entry.deliveries++;
          break;
        case "open":
          entry.opens++;
          break;
        case "click":
          entry.clicks++;
          break;
        case "bounce":
          if (isHardBounce(evt)) entry.bounces++;
          break;
        case "complaint":
          entry.complaints++;
          break;
        case "unsubscribe":
          entry.unsubscribes++;
          break;
        case "reply":
          break;
        default: {
          const _exhaustive: never = evt.eventType;
          void _exhaustive;
        }
      }
    }

    return [...byTemplate.entries()].map(([templateKey, m]) => ({
      templateKey,
      ...(m.sequenceId ? { sequenceId: m.sequenceId } : {}),
      subject: m.subject,
      deliveries: m.deliveries,
      opens: m.opens,
      clicks: m.clicks,
      bounces: m.bounces,
      complaints: m.complaints,
      unsubscribes: m.unsubscribes,
      openRate: m.deliveries > 0 ? m.opens / m.deliveries : 0,
      clickRate: m.deliveries > 0 ? m.clicks / m.deliveries : 0,
    }));
  }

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
    return this.queryEvents({
      keyConditionExpression: `PK = :pk AND ${skRange.expression}`,
      expressionValues: {
        ":pk": subscriberPK(email),
        ...skRange.values,
      },
      eventType: options?.eventType,
      limit: Math.min(options?.limit ?? 50, 200),
    });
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

    const MAX_PAGES = 15;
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
          Limit: filterExpression ? Math.max(limit * 4, 100) : limit - items.length,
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
      if (!lastKey) break;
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
    return this.queryEvents({
      indexName: TEMPLATE_INDEX,
      keyConditionExpression: `templateKey = :tk AND ${skRange.expression}`,
      expressionValues: {
        ":tk": templateKey,
        ...skRange.values,
      },
      eventType: options?.eventType,
      limit: Math.min(options?.limit ?? 100, 500),
    });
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
    return this.queryEvents({
      indexName: SEQUENCE_INDEX,
      keyConditionExpression: `sequenceId = :seqId AND ${skRange.expression}`,
      expressionValues: {
        ":seqId": sequenceId,
        ...skRange.values,
      },
      eventType: options?.eventType,
      limit: Math.min(options?.limit ?? 200, 1000),
    });
  }

  async getDeliveryStats(startDate: string, endDate: string): Promise<DeliveryStatsSummary> {
    const items = await this.scanAllEvents("SK BETWEEN :skStart AND :skEnd", {
      ":skStart": `${EVT_SK_PREFIX}${startDate}`,
      ":skEnd": `${EVT_SK_PREFIX}${endDate}~`,
    });

    const counts: Record<EmailEventType, number> = {
      delivery: 0,
      open: 0,
      click: 0,
      bounce: 0,
      complaint: 0,
      reply: 0,
      unsubscribe: 0,
    };

    for (const item of items) {
      switch (item.eventType) {
        case "delivery":
          counts.delivery++;
          break;
        case "open":
          counts.open++;
          break;
        case "click":
          counts.click++;
          break;
        case "bounce":
          if (isHardBounce(item)) counts.bounce++;
          break;
        case "complaint":
          counts.complaint++;
          break;
        case "reply":
          counts.reply++;
          break;
        case "unsubscribe":
          counts.unsubscribe++;
          break;
        default: {
          const _exhaustive: never = item.eventType;
          void _exhaustive;
        }
      }
    }

    const delivered = counts.delivery;
    const totalSentApprox = delivered + counts.bounce;

    return {
      period: { startDate, endDate },
      counts,
      total: items.length,
      unsubscribes: counts.unsubscribe,
      openRate: delivered > 0 ? counts.open / delivered : 0,
      clickRate: delivered > 0 ? counts.click / delivered : 0,
      bounceRate: totalSentApprox > 0 ? counts.bounce / totalSentApprox : 0,
      complaintRate: delivered > 0 ? counts.complaint / delivered : 0,
      unsubscribeRate: delivered > 0 ? counts.unsubscribe / delivered : 0,
    };
  }

  /** Aggregate per-template funnel metrics for a sequence or broadcast across all events. */
  async getSequenceFunnel(
    sequenceId: string,
    options?: { startDate?: string; endDate?: string },
  ): Promise<StepFunnelMetric[]> {
    const skRange = buildSkRange(options?.startDate, options?.endDate);
    const events = await this.queryEvents({
      indexName: SEQUENCE_INDEX,
      keyConditionExpression: `sequenceId = :seqId AND ${skRange.expression}`,
      expressionValues: {
        ":seqId": sequenceId,
        ...skRange.values,
      },
    });

    return this.aggregateFunnelEvents(events).map((row) => ({
      templateKey: row.templateKey,
      subject: row.subject,
      deliveries: row.deliveries,
      opens: row.opens,
      clicks: row.clicks,
      bounces: row.bounces,
      complaints: row.complaints,
      unsubscribes: row.unsubscribes ?? 0,
      openRate: row.openRate,
      clickRate: row.clickRate,
    }));
  }

  /**
   * Aggregate per-template funnel metrics across all sequences, broadcasts, and fire-and-forget
   * sends in a date window (paginating all events without truncating sequences).
   */
  async getAllTemplatesFunnel(options?: {
    startDate?: string;
    endDate?: string;
  }): Promise<TemplateFunnelWithSource[]> {
    const skRange = buildSkRange(options?.startDate, options?.endDate);
    const events = await this.scanAllEvents(skRange.expression, skRange.values);
    return this.aggregateFunnelEvents(events, { skipStudioSyntheticUnsubscribe: true });
  }

  /** Group engagement events by YYYY-MM-DD for stacked time-series charts. */
  async getTimeSeries(options: {
    sequenceId?: string;
    startDate: string;
    endDate: string;
  }): Promise<TimeSeriesPoint[]> {
    const skRange = buildSkRange(options.startDate, options.endDate);
    const events = options.sequenceId
      ? await this.queryEvents({
          indexName: SEQUENCE_INDEX,
          keyConditionExpression: `sequenceId = :seqId AND ${skRange.expression}`,
          expressionValues: {
            ":seqId": options.sequenceId,
            ...skRange.values,
          },
        })
      : await this.scanAllEvents(skRange.expression, skRange.values);

    const byDate = new Map<string, TimeSeriesPoint>();
    for (const evt of events) {
      const date = (evt.timestamp ?? "").slice(0, 10);
      if (!date) continue;
      let point = byDate.get(date);
      if (!point) {
        point = {
          date,
          delivery: 0,
          open: 0,
          click: 0,
          bounce: 0,
          complaint: 0,
          reply: 0,
          unsubscribe: 0,
        };
        byDate.set(date, point);
      }
      switch (evt.eventType) {
        case "delivery":
          point.delivery++;
          break;
        case "open":
          point.open++;
          break;
        case "click":
          point.click++;
          break;
        case "bounce":
          if (isHardBounce(evt)) point.bounce++;
          break;
        case "complaint":
          point.complaint++;
          break;
        case "reply":
          point.reply++;
          break;
        case "unsubscribe":
          point.unsubscribe++;
          break;
        default: {
          const _exhaustive: never = evt.eventType;
          void _exhaustive;
        }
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
    const skRange = buildSkRange(options.startDate, options.endDate);
    const events = options.sequenceId
      ? await this.queryEvents({
          indexName: SEQUENCE_INDEX,
          keyConditionExpression: `sequenceId = :seqId AND ${skRange.expression}`,
          expressionValues: {
            ":seqId": options.sequenceId,
            ...skRange.values,
          },
          eventType: "click",
        })
      : await this.scanAllEvents(`${skRange.expression} AND eventType = :click`, {
          ...skRange.values,
          ":click": "click",
        });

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
