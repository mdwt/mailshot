import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  type DynamoDBClient,
  DeleteItemCommand,
  type GetItemCommand,
  PutItemCommand,
  type QueryCommand,
  ScanCommand,
  type UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import type { EventBridgeClient } from "@aws-sdk/client-eventbridge";
import type { LambdaClient } from "@aws-sdk/client-lambda";
import type { S3Client } from "@aws-sdk/client-s3";
import type { SchedulerClient } from "@aws-sdk/client-scheduler";
import type { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { SFNClient } from "@aws-sdk/client-sfn";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  BroadcastsService,
  EngagementService,
  SequencesService,
  SubscribersService,
  SuppressionService,
  TemplatesService,
  renderLiquid,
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
      '"Acme \\"Ops\\"Bcc: evil@example.com" <team@example.com>',
    );
    expect(cmd.input.FromEmailAddress).not.toMatch(/[\r\n]/);
  });

  it("paginates ListObjectsV2 in listRaw and supports standalone renderLiquid", async () => {
    const dynamo = makeDynamoMock();
    const s3Send = vi
      .fn()
      .mockResolvedValueOnce({
        Contents: [{ Key: "onboarding/welcome.html", Size: 100 }],
        IsTruncated: true,
        NextContinuationToken: "tok-1",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "onboarding/followup.html", Size: 200 }],
        IsTruncated: false,
      });
    const s3 = { send: s3Send } as unknown as S3Client;
    const ses = { send: vi.fn() } as unknown as SESv2Client;
    const service = new TemplatesService(baseConfig, s3, dynamo.client, ses);

    const list = await service.list();
    expect(s3Send).toHaveBeenCalledTimes(2);
    expect(list.map((t) => t.templateKey)).toEqual(["onboarding/followup", "onboarding/welcome"]);

    const rendered = await renderLiquid("Hi {{ firstName }}!", { firstName: "Maya" });
    expect(rendered).toBe("Hi Maya!");
  });

  it("returns hosted: true only when mediaBaseUrl is configured on uploadMedia", async () => {
    const dynamo = makeDynamoMock();
    const s3Send = vi.fn().mockResolvedValue({});
    const s3 = { send: s3Send } as unknown as S3Client;
    const ses = { send: vi.fn() } as unknown as SESv2Client;

    const prevEnv = process.env.MEDIA_BASE_URL;
    delete process.env.MEDIA_BASE_URL;
    try {
      const privateService = new TemplatesService(baseConfig, s3, dynamo.client, ses);
      const privateRes = await privateService.uploadMedia({
        filename: "Hero Banner.png",
        contentType: "image/png",
        body: new Uint8Array([1, 2, 3]),
      });
      expect(privateRes.hosted).toBe(false);
      expect(privateRes.s3Uri).toBe(`s3://${baseConfig.templateBucketName}/${privateRes.key}`);
      expect(privateRes.url).toBe(privateRes.s3Uri);

      const cdnService = new TemplatesService(
        { ...baseConfig, mediaBaseUrl: "https://cdn.example.com/" },
        s3,
        dynamo.client,
        ses,
      );
      const cdnRes = await cdnService.uploadMedia({
        filename: "logo.png",
        contentType: "image/png",
        body: new Uint8Array([4, 5, 6]),
      });
      expect(cdnRes.hosted).toBe(true);
      expect(cdnRes.url).toBe(`https://cdn.example.com/${cdnRes.key}`);
    } finally {
      if (prevEnv !== undefined) process.env.MEDIA_BASE_URL = prevEnv;
    }
  });
});

describe("Audit hardening: sequences, subscribers, suppression, broadcasts, engagement", () => {
  it("SequencesService paginates state machines, S3 keys, and COUNT queries, and narrows stopExecution errors", async () => {
    const dynamo = makeDynamoMock();
    const s3Send = vi
      .fn()
      .mockResolvedValueOnce({
        CommonPrefixes: [{ Prefix: "onboarding/" }],
        IsTruncated: false,
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "onboarding/day1.html" }],
        IsTruncated: true,
        NextContinuationToken: "s3-tok-1",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "onboarding/day2.html" }],
        IsTruncated: false,
      });
    const sfnSend = vi
      .fn()
      .mockResolvedValueOnce({
        stateMachines: [{ name: "mailshot-test-OnboardingSequence", stateMachineArn: undefined }],
        nextToken: "sfn-tok-1",
      })
      .mockResolvedValueOnce({
        stateMachines: [
          {
            name: "mailshot-test-OnboardingSequence",
            stateMachineArn: "arn:aws:states:us-east-1:123:stateMachine:onboarding",
          },
        ],
      });
    dynamo.send
      .mockResolvedValueOnce({
        Count: 2,
        LastEvaluatedKey: marshall({ PK: "EXEC#onboarding", SK: "SUB#a@example.com" }),
      })
      .mockResolvedValueOnce({ Count: 3 })
      .mockResolvedValueOnce({ Responses: { "mailshot-main": [] } });

    const service = new SequencesService(
      baseConfig,
      { send: s3Send } as unknown as S3Client,
      { send: sfnSend } as unknown as SFNClient,
      { send: vi.fn() } as unknown as EventBridgeClient,
      dynamo.client,
    );

    const list = await service.list();
    expect(sfnSend).toHaveBeenCalledTimes(2);
    expect(list).toHaveLength(1);
    expect(list[0].templateKeys).toEqual(["onboarding/day1", "onboarding/day2"]);
    expect(list[0].activeExecutionCount).toBe(5);
    expect(list[0].stateMachineArn).toBe("arn:aws:states:us-east-1:123:stateMachine:onboarding");

    sfnSend.mockReset();
    dynamo.send.mockReset();
    sfnSend.mockRejectedValueOnce(
      Object.assign(new Error("gone"), { name: "ExecutionDoesNotExist" }),
    );
    dynamo.send.mockResolvedValueOnce({});
    await expect(
      service.stopExecution("a@example.com", "onboarding", "arn:exec:1"),
    ).resolves.toEqual({ stopped: true });

    sfnSend.mockRejectedValueOnce(
      Object.assign(new Error("denied"), { name: "AccessDeniedException" }),
    );
    await expect(
      service.stopExecution("a@example.com", "onboarding", "arn:exec:2"),
    ).rejects.toThrow("denied");
  });

  it("SequencesService.export reverse-parses typed ASL states into discriminated steps", async () => {
    const dynamo = makeDynamoMock();
    const s3Send = vi.fn().mockResolvedValue({ Contents: [], IsTruncated: false });
    const ebSend = vi.fn().mockResolvedValue({ Rules: [] });
    const sfnSend = vi
      .fn()
      .mockResolvedValueOnce({
        stateMachines: [
          {
            name: "mailshot-test-OnboardingSequence",
            stateMachineArn: "arn:aws:states:us-east-1:123:stateMachine:onboarding",
          },
        ],
      })
      .mockResolvedValueOnce({
        definition: JSON.stringify({
          TimeoutSeconds: 3600,
          States: {
            "Onboarding-Register": { Next: "Onboarding-Send1" },
            "Onboarding-Send1": {
              Parameters: {
                action: "send",
                sender: { fromEmail: "hi@example.com", fromName: "Mailshot" },
                variants: [
                  { templateKey: "onboarding/v1", subject: "Subj A" },
                  { templateKey: "onboarding/v2", subject: "Subj B" },
                ],
              },
              Next: "Onboarding-Wait1",
            },
            "Onboarding-Wait1": { Seconds: 3600, Next: "Onboarding-Check1" },
            "Onboarding-Check1": {
              Parameters: {
                check: "has_been_sent",
                templateKey: "onboarding/v1",
              },
              Next: "Onboarding-CondChoice1",
            },
            "Onboarding-CondChoice1": {
              Choices: [{ BooleanEquals: true, Next: "Onboarding-CondMerge1" }],
              Default: "Onboarding-Send2",
            },
            "Onboarding-Send2": {
              Parameters: {
                action: "send",
                templateKey: "onboarding/fallback",
                subject: "Fallback",
              },
              Next: "Onboarding-CondMerge1",
            },
            "Onboarding-CondMerge1": { Next: "Onboarding-Complete" },
            "Onboarding-Complete": { End: true },
          },
        }),
      });

    const service = new SequencesService(
      baseConfig,
      { send: s3Send } as unknown as S3Client,
      { send: sfnSend } as unknown as SFNClient,
      { send: ebSend } as unknown as EventBridgeClient,
      dynamo.client,
    );

    const exported = await service.export("onboarding");
    expect(exported.definition.timeoutMinutes).toBe(60);
    expect(exported.definition.sender).toEqual({
      fromEmail: "hi@example.com",
      fromName: "Mailshot",
    });
    expect(exported.definition.steps).toEqual([
      {
        type: "send",
        variants: [
          { templateKey: "onboarding/v1", subject: "Subj A" },
          { templateKey: "onboarding/v2", subject: "Subj B" },
        ],
      },
      { type: "wait", hours: 1 },
      {
        type: "condition",
        check: "has_been_sent",
        templateKey: "onboarding/v1",
        then: [],
        else: [{ type: "send", templateKey: "onboarding/fallback", subject: "Fallback" }],
      },
    ]);
  });

  it("SubscribersService uses indexed placeholders, skips SYSTEM_KEYS/undefined, syncs removed tags, and guards unsubscribe", async () => {
    const dynamo = makeDynamoMock();
    const sfnSend = vi.fn();
    const service = new SubscribersService(baseConfig, dynamo.client, {
      send: sfnSend,
    } as unknown as SFNClient);

    dynamo.send
      .mockResolvedValueOnce({}) // UpdateItem profile
      .mockResolvedValueOnce({ Item: marshall({ tags: ["old-tag", "keep-tag"] }) }) // GetItem existing tags
      .mockResolvedValueOnce({}) // PutItem new-tag
      .mockResolvedValueOnce({}) // DeleteItem old-tag
      .mockResolvedValueOnce({}); // UpdateItem profile tags

    await service.upsert({
      email: "user@example.com",
      firstName: "User",
      attributes: {
        "plan-tier": "pro",
        plan_tier: "enterprise",
        ignored: undefined,
      },
      tags: ["keep-tag", "new-tag"],
    });

    const upsertCmd = dynamo.send.mock.calls[0][0] as UpdateItemCommand;
    expect(upsertCmd.input.ExpressionAttributeNames).toEqual({
      "#attr_0": "plan-tier",
      "#attr_1": "plan_tier",
    });
    const deleteTagCmd = dynamo.send.mock.calls[3][0] as DeleteItemCommand;
    expect(deleteTagCmd).toBeInstanceOf(DeleteItemCommand);
    expect(unmarshall(deleteTagCmd.input.Key!)).toEqual({
      PK: "TAG#old-tag",
      SK: "SUB#user@example.com",
    });

    dynamo.send.mockReset();
    dynamo.send.mockResolvedValueOnce({});
    await service.update("user@example.com", {
      firstName: "Updated",
      "plan-tier": "a",
      plan_tier: "b",
      updatedAt: "hack",
      tags: ["hack"],
      empty: undefined,
    });
    const updateCmd = dynamo.send.mock.calls[0][0] as UpdateItemCommand;
    expect(updateCmd.input.ExpressionAttributeNames).toEqual({
      "#attr_0": "firstName",
      "#attr_1": "plan-tier",
      "#attr_2": "plan_tier",
    });

    dynamo.send.mockReset();
    dynamo.send
      .mockRejectedValueOnce(
        Object.assign(new Error("missing"), { name: "ConditionalCheckFailedException" }),
      )
      .mockResolvedValueOnce({ Items: [] });

    const unsubRes = await service.unsubscribe("ghost@example.com");
    expect(unsubRes).toEqual({ unsubscribed: true, executionsStopped: 0 });
    expect((dynamo.send.mock.calls[0][0] as UpdateItemCommand).input.ConditionExpression).toBe(
      "attribute_exists(PK)",
    );
    expect(dynamo.send).toHaveBeenCalledTimes(2);
  });

  it("SuppressionService.remove guards profile update and only ignores NotFoundException on SES", async () => {
    const dynamo = makeDynamoMock();
    const sesSend = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("not found"), { name: "NotFoundException" }));
    const service = new SuppressionService(baseConfig, dynamo.client, {
      send: sesSend,
    } as unknown as SESv2Client);

    dynamo.send
      .mockResolvedValueOnce({}) // DeleteItem SUPPRESSION
      .mockRejectedValueOnce(
        Object.assign(new Error("missing"), { name: "ConditionalCheckFailedException" }),
      );

    const res = await service.remove("ghost@example.com");
    expect(res).toEqual({ removed: true, sesCleared: false });
    expect((dynamo.send.mock.calls[1][0] as UpdateItemCommand).input.ConditionExpression).toBe(
      "attribute_exists(PK)",
    );

    dynamo.send.mockResolvedValue({});
    sesSend.mockRejectedValueOnce(
      Object.assign(new Error("throttled"), { name: "TooManyRequestsException" }),
    );
    await expect(service.remove("real@example.com")).rejects.toThrow("throttled");
  });

  it("BroadcastsService.cancelScheduled uses ConditionExpression to prevent TOCTOU overwrites", async () => {
    const dynamo = makeDynamoMock();
    const schedulerSend = vi.fn().mockResolvedValue({});
    const service = new BroadcastsService(
      baseConfig,
      dynamo.client,
      { send: vi.fn() } as unknown as LambdaClient,
      { send: schedulerSend } as unknown as SchedulerClient,
    );

    dynamo.send
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "BROADCAST",
            SK: "2026-05-01T00:00:00.000Z#bc-1",
            broadcastId: "bc-1",
            templateKey: "broadcasts/test",
            subject: "Hi",
            sender: { fromEmail: "hi@example.com", fromName: "Mailshot" },
            audienceSize: 10,
            sentAt: "2026-05-01T00:00:00.000Z",
            status: "scheduled",
            scheduleName: "ms-test-bc-1",
          }),
        ],
      })
      .mockResolvedValueOnce({}) // GetItem STATS
      .mockRejectedValueOnce(
        Object.assign(new Error("cond failed"), { name: "ConditionalCheckFailedException" }),
      );

    await expect(service.cancelScheduled("bc-1")).rejects.toThrow(/no longer scheduled/i);
    const updateCmd = dynamo.send.mock.calls[2][0] as UpdateItemCommand;
    expect(updateCmd.input.ConditionExpression).toBe("#status = :scheduled");
  });

  it("EngagementService ignores prototype/unknown keys in getDeliveryStats and getTimeSeries", async () => {
    const dynamo = makeDynamoMock();
    const service = new EngagementService(baseConfig, dynamo.client);

    dynamo.send.mockResolvedValueOnce({
      Items: [
        marshall({
          PK: "SUB#a@example.com",
          SK: "EVT#2026-04-01T10:00:00Z#weird",
          eventType: "date",
          templateKey: "t1",
          sequenceId: "s1",
          subject: "S",
          sesMessageId: "m1",
          timestamp: "2026-04-01T10:00:00Z",
          ttl: 999999,
        }),
      ],
    });

    const series = await service.getTimeSeries({
      startDate: "2026-04-01",
      endDate: "2026-04-02",
    });
    expect(series).toEqual([
      {
        date: "2026-04-01",
        delivery: 0,
        open: 0,
        click: 0,
        bounce: 0,
        complaint: 0,
        reply: 0,
        unsubscribe: 0,
      },
    ]);
  });
});
