import { vi } from "vitest";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";

const mockSend = vi.fn();
class MockCommand {
  _type: string;
  input: unknown;
  constructor(type: string, input: unknown) {
    this._type = type;
    this.input = input;
  }
}
vi.mock("@aws-sdk/client-dynamodb", () => ({
  DynamoDBClient: class {
    send = mockSend;
  },
  GetItemCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("GetItem", input);
    }
  },
  PutItemCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("PutItem", input);
    }
  },
  UpdateItemCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("UpdateItem", input);
    }
  },
  DeleteItemCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("DeleteItem", input);
    }
  },
  QueryCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("Query", input);
    }
  },
  ScanCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("Scan", input);
    }
  },
  BatchGetItemCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("BatchGetItem", input);
    }
  },
  TransactWriteItemsCommand: class extends MockCommand {
    constructor(input: unknown) {
      super("TransactWriteItems", input);
    }
  },
}));

const {
  getSubscriberProfile,
  upsertSubscriberProfile,
  extractAttributes,
  getExecution,
  putExecution,
  deleteExecution,
  getAllExecutions,
  writeSendLog,
  getSendLogByMessageId,
  hasBeenSent,
  writeSuppression,
  setProfileFlag,
  writeEmailEvent,
  syncTags,
  getSubscriberEmailsByTag,
  batchGetSubscriberProfiles,
  scanActiveSubscribers,
  writeBroadcastRecord,
  markScheduledBroadcastSent,
  incrementSequenceCounter,
} = await import("../dynamo-client.js");

beforeEach(() => {
  mockSend.mockReset();
});

describe("getSubscriberProfile", () => {
  it("returns profile when item exists", async () => {
    const profile = {
      PK: "SUB#user@example.com",
      SK: "PROFILE",
      email: "user@example.com",
      firstName: "Jane",
      unsubscribed: false,
      suppressed: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    mockSend.mockResolvedValueOnce({ Item: marshall(profile) });

    const result = await getSubscriberProfile("TestTable", "user@example.com");
    expect(result).toEqual(profile);
  });

  it("returns null when item does not exist", async () => {
    mockSend.mockResolvedValueOnce({});

    const result = await getSubscriberProfile("TestTable", "nobody@example.com");
    expect(result).toBeNull();
  });

  it("normalizes mixed-case email on lookup", async () => {
    mockSend.mockResolvedValueOnce({});

    await getSubscriberProfile("TestTable", "  Alice@Example.COM ");

    const cmd = mockSend.mock.calls[0][0];
    expect(unmarshall(cmd.input.Key)).toEqual({
      PK: "SUB#alice@example.com",
      SK: "PROFILE",
    });
  });
});

describe("upsertSubscriberProfile", () => {
  it("sends UpdateItemCommand with correct key", async () => {
    mockSend.mockResolvedValueOnce({});

    await upsertSubscriberProfile("TestTable", {
      email: "user@example.com",
      firstName: "Jane",
    });

    expect(mockSend).toHaveBeenCalledOnce();
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("UpdateItem");
    expect(cmd.input.TableName).toBe("TestTable");
    // Verify key contains the correct PK
    const key = unmarshall(cmd.input.Key);
    expect(key.PK).toBe("SUB#user@example.com");
    expect(key.SK).toBe("PROFILE");
  });

  it("includes attribute expressions for subscriber attributes", async () => {
    mockSend.mockResolvedValueOnce({});

    await upsertSubscriberProfile("TestTable", {
      email: "user@example.com",
      firstName: "Jane",
      attributes: { platform: "web", plan: "pro" },
    });

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.input.UpdateExpression).toContain("#attr_platform = :attr_platform");
    expect(cmd.input.UpdateExpression).toContain("#attr_plan = :attr_plan");
    expect(cmd.input.UpdateExpression).not.toContain("attributes.#attr_");
    expect(cmd.input.ExpressionAttributeNames?.["#attr_platform"]).toBe("platform");
  });
});

describe("extractAttributes", () => {
  it("returns only non-system keys", () => {
    const result = extractAttributes({
      PK: "SUB#user@example.com",
      SK: "PROFILE",
      email: "user@example.com",
      firstName: "Jane",
      unsubscribed: false,
      suppressed: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      platform: "web",
      country: "US",
    });
    expect(result).toEqual({ platform: "web", country: "US" });
  });

  it("returns empty object when no custom attributes", () => {
    const result = extractAttributes({
      PK: "SUB#user@example.com",
      SK: "PROFILE",
      email: "user@example.com",
      firstName: "Jane",
      unsubscribed: false,
      suppressed: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result).toEqual({});
  });
});

describe("getExecution", () => {
  it("returns execution when found", async () => {
    const exec = {
      PK: "SUB#user@example.com",
      SK: "EXEC#onboarding",
      executionArn: "arn:aws:states:us-east-1:123:execution:abc",
      sequenceId: "onboarding",
      startedAt: "2026-01-01T00:00:00.000Z",
    };
    mockSend.mockResolvedValueOnce({ Item: marshall(exec) });

    const result = await getExecution("TestTable", "user@example.com", "onboarding");
    expect(result).toEqual(exec);
  });

  it("returns null when not found", async () => {
    mockSend.mockResolvedValueOnce({});

    const result = await getExecution("TestTable", "user@example.com", "onboarding");
    expect(result).toBeNull();
  });
});

describe("putExecution", () => {
  it("transactionally writes subscriber-side and sequence-side rows", async () => {
    mockSend.mockResolvedValueOnce({});

    await putExecution(
      "TestTable",
      "user@example.com",
      "onboarding",
      "arn:aws:states:us-east-1:123:execution:abc",
      false,
    );

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("TransactWriteItems");
    expect(cmd.input.TransactItems).toHaveLength(2);

    const subItem = unmarshall(cmd.input.TransactItems[0].Put.Item);
    expect(subItem.PK).toBe("SUB#user@example.com");
    expect(subItem.SK).toBe("EXEC#onboarding");
    expect(subItem.executionArn).toBe("arn:aws:states:us-east-1:123:execution:abc");
    expect(subItem.sequenceId).toBe("onboarding");
    expect(subItem.startedAt).toBeTruthy();
    expect(subItem.transactional).toBe(false);

    const seqItem = unmarshall(cmd.input.TransactItems[1].Put.Item);
    expect(seqItem.PK).toBe("EXEC#onboarding");
    expect(seqItem.SK).toBe("SUB#user@example.com");
    expect(seqItem.email).toBe("user@example.com");
    expect(seqItem.executionArn).toBe("arn:aws:states:us-east-1:123:execution:abc");
    expect(seqItem.startedAt).toBe(subItem.startedAt);
  });

  it("stores transactional=true on both rows when set", async () => {
    mockSend.mockResolvedValueOnce({});

    await putExecution(
      "TestTable",
      "user@example.com",
      "onboarding",
      "arn:aws:states:us-east-1:123:execution:abc",
      true,
    );

    const cmd = mockSend.mock.calls[0][0];
    const subItem = unmarshall(cmd.input.TransactItems[0].Put.Item);
    const seqItem = unmarshall(cmd.input.TransactItems[1].Put.Item);
    expect(subItem.transactional).toBe(true);
    expect(seqItem.transactional).toBe(true);
  });
});

describe("deleteExecution", () => {
  it("transactionally deletes both subscriber-side and sequence-side rows", async () => {
    mockSend.mockResolvedValueOnce({});

    await deleteExecution("TestTable", "user@example.com", "onboarding");

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("TransactWriteItems");
    expect(cmd.input.TransactItems).toHaveLength(2);

    const subKey = unmarshall(cmd.input.TransactItems[0].Delete.Key);
    expect(subKey.PK).toBe("SUB#user@example.com");
    expect(subKey.SK).toBe("EXEC#onboarding");

    const seqKey = unmarshall(cmd.input.TransactItems[1].Delete.Key);
    expect(seqKey.PK).toBe("EXEC#onboarding");
    expect(seqKey.SK).toBe("SUB#user@example.com");
  });
});

describe("getAllExecutions", () => {
  it("returns all executions for subscriber", async () => {
    const execs = [
      {
        PK: "SUB#user@example.com",
        SK: "EXEC#onboarding",
        executionArn: "arn:1",
        sequenceId: "onboarding",
        startedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        PK: "SUB#user@example.com",
        SK: "EXEC#win-back",
        executionArn: "arn:2",
        sequenceId: "win-back",
        startedAt: "2026-01-02T00:00:00.000Z",
      },
    ];
    mockSend.mockResolvedValueOnce({
      Items: execs.map((e) => marshall(e)),
    });

    const result = await getAllExecutions("TestTable", "user@example.com");
    expect(result).toHaveLength(2);
    expect(result[0].sequenceId).toBe("onboarding");
    expect(result[1].sequenceId).toBe("win-back");
  });

  it("returns empty array when no executions exist", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] });

    const result = await getAllExecutions("TestTable", "user@example.com");
    expect(result).toEqual([]);
  });
});

describe("writeSendLog", () => {
  it("writes send log with TTL", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeSendLog(
      "TestTable",
      "user@example.com",
      {
        templateKey: "onboarding/welcome",
        sequenceId: "onboarding",
        subject: "Welcome!",
        sesMessageId: "msg-123",
      },
      90,
    );

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("PutItem");
    const item = unmarshall(cmd.input.Item);
    expect(item.PK).toBe("SUB#user@example.com");
    expect(item.SK).toMatch(/^SENT#/);
    expect(item.templateKey).toBe("onboarding/welcome");
    expect(item.ttl).toBeGreaterThan(0);
  });

  it("omits ttl when ttlDays is not provided", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeSendLog("TestTable", "user@example.com", {
      templateKey: "onboarding/welcome",
      sequenceId: "onboarding",
      subject: "Welcome!",
      sesMessageId: "msg-123",
    });

    const cmd = mockSend.mock.calls[0][0];
    const item = unmarshall(cmd.input.Item);
    expect(item.ttl).toBeUndefined();
  });
});

describe("hasBeenSent", () => {
  it("returns true when matching send log exists and never passes Limit: 1 with FilterExpression", async () => {
    mockSend.mockResolvedValueOnce({ Count: 1, Items: [{}] });

    const result = await hasBeenSent("TestTable", "Alice@Example.com", "onboarding/welcome");
    expect(result).toBe(true);
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.input.Limit).toBeUndefined();
    expect(unmarshall(cmd.input.ExpressionAttributeValues)[":pk"]).toBe("SUB#alice@example.com");
  });

  it("paginates across multiple SENT# pages until a match is found", async () => {
    mockSend
      .mockResolvedValueOnce({
        Count: 0,
        Items: [],
        LastEvaluatedKey: marshall({ PK: "SUB#user@example.com", SK: "SENT#2026-01-01T00:00:00Z" }),
      })
      .mockResolvedValueOnce({
        Count: 1,
        Items: [
          marshall({
            PK: "SUB#user@example.com",
            SK: "SENT#2026-01-02T00:00:00Z",
            templateKey: "onboarding/day3",
          }),
        ],
      });

    const result = await hasBeenSent("TestTable", "user@example.com", "onboarding/day3");
    expect(result).toBe(true);
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend.mock.calls[1][0].input.ExclusiveStartKey).toBeDefined();
  });

  it("returns false when no matching send log across all pages", async () => {
    mockSend
      .mockResolvedValueOnce({
        Count: 0,
        Items: [],
        LastEvaluatedKey: marshall({ PK: "SUB#user@example.com", SK: "SENT#2026-01-01T00:00:00Z" }),
      })
      .mockResolvedValueOnce({ Count: 0, Items: [] });

    const result = await hasBeenSent("TestTable", "user@example.com", "onboarding/welcome");
    expect(result).toBe(false);
    expect(mockSend).toHaveBeenCalledTimes(2);
  });
});

describe("getSendLogByMessageId", () => {
  it("paginates across SENT# pages without Limit: 1 and returns first match", async () => {
    const expected = {
      PK: "SUB#alice@example.com",
      SK: "SENT#2026-01-02T00:00:00.000Z",
      templateKey: "onboarding/day2",
      sequenceId: "onboarding",
      subject: "Day 2",
      sesMessageId: "ses-target-id",
    };

    mockSend
      .mockResolvedValueOnce({
        Items: [],
        LastEvaluatedKey: marshall({
          PK: "SUB#alice@example.com",
          SK: "SENT#2026-01-01T00:00:00.000Z",
        }),
      })
      .mockResolvedValueOnce({
        Items: [marshall(expected)],
      });

    const result = await getSendLogByMessageId("TestTable", "Alice@Example.com", "ses-target-id");
    expect(result).toEqual(expected);
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend.mock.calls[0][0].input.Limit).toBeUndefined();
    expect(mockSend.mock.calls[1][0].input.ExclusiveStartKey).toBeDefined();
  });

  it("returns null when message ID is not found", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] });

    const result = await getSendLogByMessageId("TestTable", "user@example.com", "missing-id");
    expect(result).toBeNull();
  });
});

describe("writeSuppression", () => {
  it("writes bounce suppression record", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeSuppression(
      "TestTable",
      "user@example.com",
      "bounce",
      "Permanent",
      "feedback-id-123",
    );

    const cmd = mockSend.mock.calls[0][0];
    const item = unmarshall(cmd.input.Item);
    expect(item.PK).toBe("SUB#user@example.com");
    expect(item.SK).toBe("SUPPRESSION");
    expect(item.reason).toBe("bounce");
    expect(item.bounceType).toBe("Permanent");
    expect(item.sesNotificationId).toBe("feedback-id-123");
  });

  it("writes complaint suppression without bounceType", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeSuppression(
      "TestTable",
      "user@example.com",
      "complaint",
      undefined,
      "feedback-id-456",
    );

    const cmd = mockSend.mock.calls[0][0];
    const item = unmarshall(cmd.input.Item);
    expect(item.reason).toBe("complaint");
    expect(item.bounceType).toBeUndefined();
  });
});

describe("setProfileFlag", () => {
  it("sets unsubscribed flag and initializes default profile fields for unknown emails", async () => {
    mockSend.mockResolvedValueOnce({});

    await setProfileFlag("TestTable", "Alice@Example.com", "unsubscribed");

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("UpdateItem");
    expect(unmarshall(cmd.input.Key)).toEqual({ PK: "SUB#alice@example.com", SK: "PROFILE" });
    expect(cmd.input.ExpressionAttributeNames).toEqual({
      "#flag": "unsubscribed",
      "#otherFlag": "suppressed",
    });
    expect(cmd.input.UpdateExpression).toContain("email = if_not_exists(email, :email)");
    expect(cmd.input.UpdateExpression).toContain("createdAt = if_not_exists(createdAt, :now)");
    expect(cmd.input.UpdateExpression).toContain("#otherFlag = if_not_exists(#otherFlag, :false)");
    const values = unmarshall(cmd.input.ExpressionAttributeValues);
    expect(values[":val"]).toBe(true);
    expect(values[":false"]).toBe(false);
    expect(values[":email"]).toBe("alice@example.com");
  });

  it("sets suppressed flag and initializes unsubscribed to false if missing", async () => {
    mockSend.mockResolvedValueOnce({});

    await setProfileFlag("TestTable", "user@example.com", "suppressed");

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.input.ExpressionAttributeNames).toEqual({
      "#flag": "suppressed",
      "#otherFlag": "unsubscribed",
    });
  });
});

describe("writeEmailEvent", () => {
  it("writes normalized event item with optional suffix", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeEmailEvent("EventsTable", {
      email: "Alice@Example.com",
      eventType: "unsubscribe",
      sequenceId: "onboarding",
      templateKey: "onboarding/welcome",
      sesMessageId: "unsubscribe",
      subject: "Unsubscribed",
      timestamp: "2026-04-01T12:00:00.000Z",
      uniqueSuffix: "abc123",
    });

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("PutItem");
    expect(cmd.input.TableName).toBe("EventsTable");
    const item = unmarshall(cmd.input.Item);
    expect(item.PK).toBe("SUB#alice@example.com");
    expect(item.SK).toBe("EVT#2026-04-01T12:00:00.000Z#unsubscribe#abc123");
    expect(item.eventType).toBe("unsubscribe");
  });
});

// ── Tag operations ─────────────────────────────────────────────────────────

describe("syncTags", () => {
  it("writes inverted index items and updates PROFILE for new tags", async () => {
    // getSubscriberProfile returns profile with no existing tags
    mockSend
      .mockResolvedValueOnce({
        Item: marshall({
          PK: "SUB#user@example.com",
          SK: "PROFILE",
          email: "user@example.com",
          firstName: "Jane",
          unsubscribed: false,
          suppressed: false,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }),
      })
      // PutItem for tag 1
      .mockResolvedValueOnce({})
      // PutItem for tag 2
      .mockResolvedValueOnce({})
      // UpdateItem for PROFILE tags
      .mockResolvedValueOnce({});

    await syncTags("TestTable", "user@example.com", ["product-updates", "beta"]);

    // GetItem for profile
    expect(mockSend.mock.calls[0][0]._type).toBe("GetItem");
    // Two PutItems for inverted index
    expect(mockSend.mock.calls[1][0]._type).toBe("PutItem");
    expect(unmarshall(mockSend.mock.calls[1][0].input.Item).PK).toBe("TAG#product-updates");
    expect(mockSend.mock.calls[2][0]._type).toBe("PutItem");
    expect(unmarshall(mockSend.mock.calls[2][0].input.Item).PK).toBe("TAG#beta");
    // UpdateItem for PROFILE
    expect(mockSend.mock.calls[3][0]._type).toBe("UpdateItem");
  });

  it("removes old tags and adds new ones", async () => {
    mockSend
      .mockResolvedValueOnce({
        Item: marshall({
          PK: "SUB#user@example.com",
          SK: "PROFILE",
          email: "user@example.com",
          firstName: "Jane",
          unsubscribed: false,
          suppressed: false,
          tags: ["old-tag"],
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        }),
      })
      // PutItem for new-tag
      .mockResolvedValueOnce({})
      // DeleteItem for old-tag
      .mockResolvedValueOnce({})
      // UpdateItem for PROFILE tags
      .mockResolvedValueOnce({});

    await syncTags("TestTable", "user@example.com", ["new-tag"]);

    // PutItem for new tag
    expect(unmarshall(mockSend.mock.calls[1][0].input.Item).PK).toBe("TAG#new-tag");
    // DeleteItem for old tag
    expect(mockSend.mock.calls[2][0]._type).toBe("DeleteItem");
    expect(unmarshall(mockSend.mock.calls[2][0].input.Key).PK).toBe("TAG#old-tag");
  });
});

describe("getSubscriberEmailsByTag", () => {
  it("returns emails from inverted index query", async () => {
    mockSend.mockResolvedValueOnce({
      Items: [
        marshall({ PK: "TAG#beta", SK: "SUB#a@example.com", email: "a@example.com" }),
        marshall({ PK: "TAG#beta", SK: "SUB#b@example.com", email: "b@example.com" }),
      ],
    });

    const result = await getSubscriberEmailsByTag("TestTable", "beta");

    expect(result).toEqual(["a@example.com", "b@example.com"]);
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("Query");
  });

  it("paginates through results", async () => {
    mockSend
      .mockResolvedValueOnce({
        Items: [marshall({ PK: "TAG#x", SK: "SUB#a@example.com", email: "a@example.com" })],
        LastEvaluatedKey: marshall({ PK: "TAG#x", SK: "SUB#a@example.com" }),
      })
      .mockResolvedValueOnce({
        Items: [marshall({ PK: "TAG#x", SK: "SUB#b@example.com", email: "b@example.com" })],
      });

    const result = await getSubscriberEmailsByTag("TestTable", "x");

    expect(result).toEqual(["a@example.com", "b@example.com"]);
    expect(mockSend).toHaveBeenCalledTimes(2);
  });
});

describe("batchGetSubscriberProfiles", () => {
  it("returns profiles for given emails", async () => {
    const profiles = [
      marshall({
        PK: "SUB#a@example.com",
        SK: "PROFILE",
        email: "a@example.com",
        firstName: "Alice",
      }),
    ];
    mockSend.mockResolvedValueOnce({
      Responses: { TestTable: profiles },
    });

    const result = await batchGetSubscriberProfiles("TestTable", ["a@example.com"]);

    expect(result).toHaveLength(1);
    expect(result[0].email).toBe("a@example.com");
  });

  it("returns empty array for empty input", async () => {
    const result = await batchGetSubscriberProfiles("TestTable", []);
    expect(result).toEqual([]);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("deduplicates case-variant emails and retries UnprocessedKeys", async () => {
    const profileA = marshall({
      PK: "SUB#a@example.com",
      SK: "PROFILE",
      email: "a@example.com",
      firstName: "Alice",
    });
    const profileB = marshall({
      PK: "SUB#b@example.com",
      SK: "PROFILE",
      email: "b@example.com",
      firstName: "Bob",
    });
    const keyB = marshall({ PK: "SUB#b@example.com", SK: "PROFILE" });

    mockSend
      .mockResolvedValueOnce({
        Responses: { TestTable: [profileA] },
        UnprocessedKeys: { TestTable: { Keys: [keyB] } },
      })
      .mockResolvedValueOnce({
        Responses: { TestTable: [profileB] },
      });

    const result = await batchGetSubscriberProfiles("TestTable", [
      "A@Example.com",
      "a@example.com",
      "b@example.com",
    ]);

    expect(result).toHaveLength(2);
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend.mock.calls[0][0].input.RequestItems.TestTable.Keys).toHaveLength(2);
    expect(mockSend.mock.calls[1][0].input.RequestItems.TestTable.Keys).toHaveLength(1);
  });
});

describe("scanActiveSubscribers", () => {
  it("scans with active filter", async () => {
    mockSend.mockResolvedValueOnce({
      Items: [
        marshall({
          PK: "SUB#a@example.com",
          SK: "PROFILE",
          email: "a@example.com",
          firstName: "Alice",
          unsubscribed: false,
          suppressed: false,
        }),
      ],
    });

    const result = await scanActiveSubscribers("TestTable");

    expect(result).toHaveLength(1);
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("Scan");
    expect(cmd.input.FilterExpression).toContain("unsubscribed = :false");
    expect(cmd.input.FilterExpression).toContain("suppressed = :false");
  });

  it("includes attribute filters", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] });

    await scanActiveSubscribers("TestTable", { plan: "pro" });

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.input.FilterExpression).toContain("#flt_plan = :flt_plan");
    expect(cmd.input.ExpressionAttributeNames?.["#flt_plan"]).toBe("plan");
  });
});

describe("incrementSequenceCounter", () => {
  it("issues UpdateItem with ADD on the right counter field", async () => {
    mockSend.mockResolvedValueOnce({});

    await incrementSequenceCounter("TestTable", "onboarding", "delivery");

    expect(mockSend).toHaveBeenCalledOnce();
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("UpdateItem");
    expect(cmd.input.TableName).toBe("TestTable");
    const key = unmarshall(cmd.input.Key);
    expect(key).toEqual({ PK: "STATS#onboarding", SK: "COUNTERS" });
    expect(cmd.input.UpdateExpression).toContain("ADD #f :one");
    expect(cmd.input.ExpressionAttributeNames["#f"]).toBe("deliveryCount");
    const values = unmarshall(cmd.input.ExpressionAttributeValues);
    expect(values[":one"]).toBe(1);
    expect(values[":sid"]).toBe("onboarding");
  });

  it("maps each event type to its counter field", async () => {
    mockSend.mockResolvedValue({});
    const cases: Array<[string, string]> = [
      ["delivery", "deliveryCount"],
      ["open", "openCount"],
      ["click", "clickCount"],
      ["bounce", "bounceCount"],
      ["complaint", "complaintCount"],
      ["reply", "replyCount"],
      ["unsubscribe", "unsubscribeCount"],
    ];
    for (const [eventType, expected] of cases) {
      mockSend.mockClear();
      await incrementSequenceCounter("TestTable", "seq-1", eventType);
      const cmd = mockSend.mock.calls[0][0];
      expect(cmd.input.ExpressionAttributeNames["#f"]).toBe(expected);
    }
  });

  it("does nothing for unknown event types", async () => {
    await incrementSequenceCounter("TestTable", "seq-1", "weird");
    expect(mockSend).not.toHaveBeenCalled();
  });
});

describe("writeBroadcastRecord", () => {
  const baseParams = {
    broadcastId: "bc-1",
    templateKey: "broadcasts/spring",
    subject: "Spring update",
    sender: { fromEmail: "news@example.com", fromName: "News" },
    audienceSize: 42,
  };

  it("writes broadcast record with default status 'sent'", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeBroadcastRecord("TestTable", baseParams);

    expect(mockSend).toHaveBeenCalledOnce();
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd._type).toBe("PutItem");
    const item = unmarshall(cmd.input.Item);
    expect(item.PK).toBe("BROADCAST");
    expect(item.SK).toMatch(/#bc-1$/);
    expect(item.broadcastId).toBe("bc-1");
    expect(item.audienceSize).toBe(42);
    expect(item.status).toBe("sent");
    expect(item.sentAt).toBeTruthy();
  });

  it("respects explicit status parameter", async () => {
    mockSend.mockResolvedValueOnce({});

    await writeBroadcastRecord("TestTable", { ...baseParams, status: "scheduled" });

    const cmd = mockSend.mock.calls[0][0];
    const item = unmarshall(cmd.input.Item);
    expect(item.status).toBe("scheduled");
  });
});

describe("markScheduledBroadcastSent", () => {
  it("queries for scheduled broadcast and updates it to sent", async () => {
    mockSend
      .mockResolvedValueOnce({
        Items: [
          marshall({
            PK: "BROADCAST",
            SK: "2026-05-01T10:00:00.000Z#bc-sched",
            broadcastId: "bc-sched",
            status: "scheduled",
          }),
        ],
      })
      .mockResolvedValueOnce({});

    const updated = await markScheduledBroadcastSent("TestTable", "bc-sched", 150);

    expect(updated).toBe(true);
    expect(mockSend).toHaveBeenCalledTimes(2);
    const queryCmd = mockSend.mock.calls[0][0];
    expect(queryCmd._type).toBe("Query");
    expect(queryCmd.input.FilterExpression).toContain("broadcastId = :bid");
    expect(queryCmd.input.FilterExpression).toContain("#status = :scheduled");

    const updateCmd = mockSend.mock.calls[1][0];
    expect(updateCmd._type).toBe("UpdateItem");
    expect(unmarshall(updateCmd.input.Key)).toEqual({
      PK: "BROADCAST",
      SK: "2026-05-01T10:00:00.000Z#bc-sched",
    });
    const values = unmarshall(updateCmd.input.ExpressionAttributeValues);
    expect(values[":sent"]).toBe("sent");
    expect(values[":audienceSize"]).toBe(150);
    expect(values[":sentAt"]).toBeTruthy();
  });

  it("returns false when no scheduled broadcast record exists", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] });

    const updated = await markScheduledBroadcastSent("TestTable", "missing-id", 10);

    expect(updated).toBe(false);
    expect(mockSend).toHaveBeenCalledOnce();
  });
});
