import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  type DynamoDBClient,
  type GetItemCommand,
  PutItemCommand,
  type QueryCommand,
  ScanCommand,
  type UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import type { LambdaClient } from "@aws-sdk/client-lambda";
import type { S3Client } from "@aws-sdk/client-s3";
import type { SchedulerClient } from "@aws-sdk/client-scheduler";
import type { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { SFNClient } from "@aws-sdk/client-sfn";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  BroadcastsService,
  EngagementService,
  SubscribersService,
  SuppressionService,
  TemplatesService,
  type MailshotAdminConfig,
} from "../admin/index.js";

const baseConfig: MailshotAdminConfig = {
  region: "us-east-1",
  stackName: "mailshot-test",
  tableName: "mailshot-main",
  eventsTableName: "mailshot-events",
  templateBucketName: "mailshot-templates",
  eventBusName: "mailshot-bus",
  broadcastFnName: "mailshot-broadcast",
  tagsFnName: "mailshot-tags",
  sesConfigSetName: "mailshot-config-set",
};

function makeDynamoMock() {
  const send = vi.fn();
  return { send, client: { send } as unknown as DynamoDBClient };
}

describe("EngagementService pagination & unsubscribe/bounce tracking", () => {
  let dynamo: ReturnType<typeof makeDynamoMock>;
  let service: EngagementService;

  beforeEach(() => {
    dynamo = makeDynamoMock();
    service = new EngagementService(baseConfig, dynamo.client);
  });

  it("paginates getDeliveryStats across LastEvaluatedKey, tracks unsubscribes/replies, and excludes transient bounces from bounceRate", async () => {
    dynamo.send
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T10:00:00Z#delivery",
            eventType: "delivery",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m1",
            timestamp: "2026-04-01T10:00:00Z",
            ttl: 999999,
          }),
          marshall({
            PK: "SUB#b@example.com",
            SK: "EVT#2026-04-01T10:01:00Z#delivery",
            eventType: "delivery",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m2",
            timestamp: "2026-04-01T10:01:00Z",
            ttl: 999999,
          }),
          marshall({
            PK: "SUB#c@example.com",
            SK: "EVT#2026-04-01T10:02:00Z#bounce",
            eventType: "bounce",
            bounceType: "Transient",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m3",
            timestamp: "2026-04-01T10:02:00Z",
            ttl: 999999,
          }),
        ],
        LastEvaluatedKey: marshall({ PK: "SUB#c@example.com", SK: "EVT#page1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#d@example.com",
            SK: "EVT#2026-04-02T10:00:00Z#bounce",
            eventType: "bounce",
            bounceType: "Permanent",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m4",
            timestamp: "2026-04-02T10:00:00Z",
            ttl: 999999,
          }),
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-02T10:05:00Z#unsubscribe#abc",
            eventType: "unsubscribe",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m1",
            timestamp: "2026-04-02T10:05:00Z",
            ttl: 999999,
          }),
          marshall({
            PK: "SUB#b@example.com",
            SK: "EVT#2026-04-02T10:06:00Z#reply",
            eventType: "reply",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m2",
            timestamp: "2026-04-02T10:06:00Z",
            ttl: 999999,
          }),
        ],
      });

    const stats = await service.getDeliveryStats("2026-04-01", "2026-04-05");

    expect(dynamo.send).toHaveBeenCalledTimes(2);
    expect(dynamo.send.mock.calls[0][0]).toBeInstanceOf(ScanCommand);
    expect(dynamo.send.mock.calls[1][0]).toBeInstanceOf(ScanCommand);
    expect((dynamo.send.mock.calls[1][0] as ScanCommand).input.ExclusiveStartKey).toEqual(
      marshall({ PK: "SUB#c@example.com", SK: "EVT#page1" }),
    );

    expect(stats.counts.delivery).toBe(2);
    expect(stats.counts.bounce).toBe(1); // Only Permanent counted, Transient excluded
    expect(stats.counts.unsubscribe).toBe(1);
    expect(stats.counts.reply).toBe(1);
    expect(stats.unsubscribes).toBe(1);
    expect(stats.bounceRate).toBeCloseTo(1 / 3);
    expect(stats.unsubscribeRate).toBeCloseTo(1 / 2);
  });

  it("paginates getSubscriberEvents with FilterExpression without passing small Limit", async () => {
    dynamo.send
      .mockResolvedValueOnce({
        Items: [],
        LastEvaluatedKey: marshall({ PK: "SUB#a@example.com", SK: "EVT#1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-02T10:00:00Z#unsubscribe#1",
            eventType: "unsubscribe",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m1",
            timestamp: "2026-04-02T10:00:00Z",
            ttl: 999999,
          }),
        ],
        LastEvaluatedKey: marshall({ PK: "SUB#a@example.com", SK: "EVT#2" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T10:00:00Z#unsubscribe#2",
            eventType: "unsubscribe",
            templateKey: "welcome",
            sequenceId: "onboarding",
            subject: "Welcome",
            sesMessageId: "m2",
            timestamp: "2026-04-01T10:00:00Z",
            ttl: 999999,
          }),
        ],
      });

    const events = await service.getSubscriberEvents("A@Example.com ", {
      eventType: "unsubscribe",
      limit: 2,
    });

    expect(dynamo.send).toHaveBeenCalledTimes(3);
    const firstQuery = dynamo.send.mock.calls[0][0] as QueryCommand;
    expect(firstQuery.input.FilterExpression).toBe("eventType = :eventType");
    expect(firstQuery.input.Limit).toBeUndefined();
    expect(events).toHaveLength(2);
    expect(events[0].eventType).toBe("unsubscribe");
  });

  it("paginates getSequenceFunnel across all pages and populates unsubscribes", async () => {
    dynamo.send
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T10:00:00Z#delivery",
            eventType: "delivery",
            templateKey: "onboarding/welcome",
            sequenceId: "onboarding",
            subject: "Welcome!",
            sesMessageId: "m1",
            timestamp: "2026-04-01T10:00:00Z",
            ttl: 999999,
          }),
        ],
        LastEvaluatedKey: marshall({ PK: "SUB#a@example.com", SK: "EVT#1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T11:00:00Z#unsubscribe#xyz",
            eventType: "unsubscribe",
            templateKey: "onboarding/welcome",
            sequenceId: "onboarding",
            subject: "Welcome!",
            sesMessageId: "m1",
            timestamp: "2026-04-01T11:00:00Z",
            ttl: 999999,
          }),
        ],
      });

    const funnel = await service.getSequenceFunnel("onboarding");
    expect(dynamo.send).toHaveBeenCalledTimes(2);
    expect(funnel).toHaveLength(1);
    expect(funnel[0]).toMatchObject({
      templateKey: "onboarding/welcome",
      deliveries: 1,
      unsubscribes: 1,
    });
  });

  it("paginates getTimeSeries and getTopLinks across all scan pages and initializes unsubscribe bucket", async () => {
    dynamo.send
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T10:00:00Z#delivery",
            eventType: "delivery",
            templateKey: "t1",
            sequenceId: "s1",
            subject: "S",
            sesMessageId: "m1",
            timestamp: "2026-04-01T10:00:00Z",
            ttl: 999999,
          }),
        ],
        LastEvaluatedKey: marshall({ PK: "SUB#a@example.com", SK: "EVT#p1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T12:00:00Z#unsubscribe#u1",
            eventType: "unsubscribe",
            templateKey: "t1",
            sequenceId: "s1",
            subject: "S",
            sesMessageId: "m1",
            timestamp: "2026-04-01T12:00:00Z",
            ttl: 999999,
          }),
        ],
      });

    const series = await service.getTimeSeries({
      startDate: "2026-04-01",
      endDate: "2026-04-02",
    });

    expect(dynamo.send).toHaveBeenCalledTimes(2);
    expect(series).toEqual([
      {
        date: "2026-04-01",
        delivery: 1,
        open: 0,
        click: 0,
        bounce: 0,
        complaint: 0,
        reply: 0,
        unsubscribe: 1,
      },
    ]);

    dynamo.send.mockReset();
    dynamo.send
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T10:00:00Z#click",
            eventType: "click",
            linkUrl: "https://example.com/a",
            templateKey: "t1",
            sequenceId: "s1",
            subject: "S",
            sesMessageId: "m1",
            timestamp: "2026-04-01T10:00:00Z",
            ttl: 999999,
          }),
        ],
        LastEvaluatedKey: marshall({ PK: "SUB#a@example.com", SK: "EVT#p1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#b@example.com",
            SK: "EVT#2026-04-01T11:00:00Z#click",
            eventType: "click",
            linkUrl: "https://example.com/a",
            templateKey: "t1",
            sequenceId: "s1",
            subject: "S",
            sesMessageId: "m2",
            timestamp: "2026-04-01T11:00:00Z",
            ttl: 999999,
          }),
        ],
      });

    const links = await service.getTopLinks({
      startDate: "2026-04-01",
      endDate: "2026-04-02",
    });

    expect(dynamo.send).toHaveBeenCalledTimes(2);
    expect(links).toEqual([{ url: "https://example.com/a", clicks: 2, uniqueSubscribers: 2 }]);
  });

  it("includes fire_and_forget templates in getAllTemplatesFunnel across scan pages", async () => {
    dynamo.send
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T10:00:00Z#delivery",
            eventType: "delivery",
            templateKey: "transactional/receipt",
            sequenceId: "fire_and_forget",
            subject: "Your receipt",
            sesMessageId: "m1",
            timestamp: "2026-04-01T10:00:00Z",
            ttl: 999999,
          }),
        ],
        LastEvaluatedKey: marshall({ PK: "SUB#a@example.com", SK: "EVT#p1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#a@example.com",
            SK: "EVT#2026-04-01T11:00:00Z#unsubscribe#u1",
            eventType: "unsubscribe",
            templateKey: "unsubscribe",
            sequenceId: "studio",
            subject: "Unsubscribed via Studio",
            sesMessageId: "studio-unsubscribe",
            timestamp: "2026-04-01T11:00:00Z",
            ttl: 999999,
          }),
        ],
      });

    const rows = await service.getAllTemplatesFunnel({
      startDate: "2026-04-01",
      endDate: "2026-04-02",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      templateKey: "transactional/receipt",
      sequenceId: "fire_and_forget",
      deliveries: 1,
    });
  });
});

describe("SuppressionService and BroadcastsService pagination", () => {
  it("SuppressionService.list loops on LastEvaluatedKey when early scan pages have no matching items", async () => {
    const dynamo = makeDynamoMock();
    const ses = { send: vi.fn() } as unknown as SESv2Client;
    const service = new SuppressionService(baseConfig, dynamo.client, ses);

    dynamo.send
      .mockResolvedValueOnce({
        Items: [],
        LastEvaluatedKey: marshall({ PK: "SUB#row500", SK: "SENT#1" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "SUB#bounced@example.com",
            SK: "SUPPRESSION",
            reason: "bounce",
            bounceType: "Permanent",
            sesNotificationId: "n1",
            recordedAt: "2026-04-01T00:00:00Z",
          }),
        ],
      });

    const records = await service.list(50);
    expect(dynamo.send).toHaveBeenCalledTimes(2);
    expect(records).toHaveLength(1);
    expect(records[0].PK).toBe("SUB#bounced@example.com");
  });

  it("BroadcastsService.get loops on LastEvaluatedKey past 100 broadcasts", async () => {
    const dynamo = makeDynamoMock();
    const lambda = { send: vi.fn() } as unknown as LambdaClient;
    const scheduler = { send: vi.fn() } as unknown as SchedulerClient;
    const service = new BroadcastsService(baseConfig, dynamo.client, lambda, scheduler);

    dynamo.send
      .mockResolvedValueOnce({
        Items: [],
        LastEvaluatedKey: marshall({ PK: "BROADCAST", SK: "2026-03-01#bc-100" }),
      })
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "BROADCAST",
            SK: "2026-02-01#bc-old",
            broadcastId: "bc-old",
            templateKey: "newsletter/feb",
            subject: "Feb update",
            sender: { fromEmail: "hi@example.com", fromName: "Mailshot" },
            audienceSize: 200,
            sentAt: "2026-02-01T10:00:00Z",
          }),
        ],
      })
      .mockResolvedValueOnce({
        Item: marshall({
          PK: "STATS#bc-old",
          SK: "COUNTERS",
          sequenceId: "bc-old",
          deliveryCount: 198,
          openCount: 100,
          clickCount: 25,
          bounceCount: 2,
          complaintCount: 0,
          unsubscribeCount: 3,
        }),
      });

    const broadcast = await service.get("bc-old");
    expect(dynamo.send).toHaveBeenCalledTimes(3);
    expect(broadcast).not.toBeNull();
    expect(broadcast?.broadcastId).toBe("bc-old");
    expect(broadcast?.deliveryCount).toBe(198);
    expect(broadcast?.unsubscribeCount).toBe(3);
  });
});

describe("SubscribersService normalization & unsubscribe event tracking", () => {
  it("normalizes email on upsert and writes an unsubscribe event on unsubscribe()", async () => {
    const dynamo = makeDynamoMock();
    const sfn = { send: vi.fn() } as unknown as SFNClient;
    const service = new SubscribersService(baseConfig, dynamo.client, sfn);

    dynamo.send.mockResolvedValue({});
    await service.upsert({ email: "  Alice@Example.COM ", firstName: "Alice" });

    const updateCmd = dynamo.send.mock.calls[0][0] as UpdateItemCommand;
    expect(unmarshall(updateCmd.input.Key!)).toEqual({
      PK: "SUB#alice@example.com",
      SK: "PROFILE",
    });
    expect(unmarshall(updateCmd.input.ExpressionAttributeValues!)[":email"]).toBe(
      "alice@example.com",
    );

    dynamo.send.mockReset();
    dynamo.send
      .mockResolvedValueOnce({}) // UpdateItem PROFILE
      .mockResolvedValueOnce({ Items: [] }) // Query EXEC#
      .mockResolvedValueOnce({}); // PutItem eventsTable

    const res = await service.unsubscribe("  Alice@Example.COM ");
    expect(res).toEqual({ unsubscribed: true, executionsStopped: 0 });

    const putCmd = dynamo.send.mock.calls[2][0] as PutItemCommand;
    expect(putCmd).toBeInstanceOf(PutItemCommand);
    expect(putCmd.input.TableName).toBe("mailshot-events");
    const eventItem = unmarshall(putCmd.input.Item!);
    expect(eventItem).toMatchObject({
      PK: "SUB#alice@example.com",
      eventType: "unsubscribe",
      sequenceId: "studio",
      templateKey: "unsubscribe",
      subject: "Unsubscribed via Studio",
      sesMessageId: "studio-unsubscribe",
    });
    expect(String(eventItem.SK)).toMatch(/^EVT#.*#unsubscribe#[a-f0-9-]+$/);
  });
});

describe("TemplatesService.sendTestEmail suppression & ConfigurationSet enforcement", () => {
  it("blocks sending to an address with a SUPPRESSION record", async () => {
    const dynamo = makeDynamoMock();
    const s3 = { send: vi.fn() } as unknown as S3Client;
    const sesSend = vi.fn();
    const ses = { send: sesSend } as unknown as SESv2Client;
    const service = new TemplatesService(baseConfig, s3, dynamo.client, ses);

    dynamo.send.mockImplementation((cmd: GetItemCommand) => {
      const key = unmarshall(cmd.input.Key!);
      if (key.SK === "SUPPRESSION") {
        return Promise.resolve({
          Item: marshall({
            PK: "SUB#bounced@example.com",
            SK: "SUPPRESSION",
            reason: "bounce",
            bounceType: "Permanent",
            sesNotificationId: "n1",
            recordedAt: "2026-04-01T00:00:00Z",
          }),
        });
      }
      return Promise.resolve({});
    });

    await expect(
      service.sendTestEmail({
        to: " Bounced@Example.com ",
        subject: "Test",
        html: "<p>Hello</p>",
        sender: { fromEmail: "sender@example.com", fromName: "Mailshot" },
      }),
    ).rejects.toThrow(/suppressed/i);

    expect(sesSend).not.toHaveBeenCalled();
  });

  it("blocks sending when subscriber profile has suppressed === true", async () => {
    const dynamo = makeDynamoMock();
    const s3 = { send: vi.fn() } as unknown as S3Client;
    const sesSend = vi.fn();
    const ses = { send: sesSend } as unknown as SESv2Client;
    const service = new TemplatesService(baseConfig, s3, dynamo.client, ses);

    dynamo.send.mockImplementation((cmd: GetItemCommand) => {
      const key = unmarshall(cmd.input.Key!);
      if (key.SK === "PROFILE") {
        return Promise.resolve({
          Item: marshall({
            PK: "SUB#flagged@example.com",
            SK: "PROFILE",
            suppressed: true,
          }),
        });
      }
      return Promise.resolve({});
    });

    await expect(
      service.sendTestEmail({
        to: "flagged@example.com",
        subject: "Test",
        html: "<p>Hello</p>",
        sender: { fromEmail: "sender@example.com", fromName: "Mailshot" },
      }),
    ).rejects.toThrow(/suppressed/i);

    expect(sesSend).not.toHaveBeenCalled();
  });

  it("passes ConfigurationSetName and sanitizes/quotes fromName when sending", async () => {
    const dynamo = makeDynamoMock();
    const s3 = { send: vi.fn() } as unknown as S3Client;
    const sesSend = vi.fn().mockResolvedValueOnce({ MessageId: "msg-123" });
    const ses = { send: sesSend } as unknown as SESv2Client;
    const service = new TemplatesService(baseConfig, s3, dynamo.client, ses);

    dynamo.send.mockResolvedValue({});

    const res = await service.sendTestEmail({
      to: "ok@example.com",
      subject: "Hello {{ firstName }}",
      html: "<p>Hi {{ firstName }}</p>",
      sender: {
        fromEmail: "team@example.com",
        fromName: 'Acme "Ops"\r\nBcc: evil@example.com',
      },
      sampleData: { firstName: "Sam" },
    });

    expect(res).toEqual({ messageId: "msg-123" });
    expect(sesSend).toHaveBeenCalledTimes(1);
    const cmd = sesSend.mock.calls[0][0] as SendEmailCommand;
    expect(cmd.input.ConfigurationSetName).toBe("mailshot-config-set");
    expect(cmd.input.FromEmailAddress).toBe(
      '"Acme \\"Ops\\" Bcc: evil@example.com" <team@example.com>',
    );
    expect(cmd.input.FromEmailAddress).not.toMatch(/[\r\n]/);
  });
});
