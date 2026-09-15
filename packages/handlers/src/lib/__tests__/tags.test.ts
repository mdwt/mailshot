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
}));

const { addSubscriberTags, removeSubscriberTags, syncTags } = await import("../tags.js");

function profileWithTags(tags?: string[]) {
  return {
    Item: marshall({
      PK: "SUB#user@example.com",
      SK: "PROFILE",
      email: "user@example.com",
      firstName: "Jane",
      unsubscribed: false,
      suppressed: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      ...(tags ? { tags } : {}),
    }),
  };
}

beforeEach(() => {
  mockSend.mockReset();
});

describe("addSubscriberTags", () => {
  it("unions new tags into the existing set and writes index rows only for the delta", async () => {
    mockSend
      .mockResolvedValueOnce(profileWithTags(["existing"]))
      .mockResolvedValueOnce({}) // PutItem for "beta"
      .mockResolvedValueOnce({}); // UpdateItem PROFILE

    const result = await addSubscriberTags("TestTable", "user@example.com", ["existing", "beta"]);

    expect(result).toEqual(["existing", "beta"]);
    expect(mockSend.mock.calls[0][0]._type).toBe("GetItem");
    expect(mockSend.mock.calls[1][0]._type).toBe("PutItem");
    expect(unmarshall(mockSend.mock.calls[1][0].input.Item)).toMatchObject({
      PK: "TAG#beta",
      SK: "SUB#user@example.com",
      email: "user@example.com",
    });
    expect(mockSend.mock.calls[2][0]._type).toBe("UpdateItem");
    expect(unmarshall(mockSend.mock.calls[2][0].input.ExpressionAttributeValues)[":tags"]).toEqual([
      "existing",
      "beta",
    ]);
    expect(mockSend).toHaveBeenCalledTimes(3);
  });

  it("is a no-op when every tag is already present", async () => {
    mockSend.mockResolvedValueOnce(profileWithTags(["a", "b"]));

    const result = await addSubscriberTags("TestTable", "user@example.com", ["a"]);

    expect(result).toEqual(["a", "b"]);
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it("dedupes and trims the input tags", async () => {
    mockSend
      .mockResolvedValueOnce(profileWithTags())
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    const result = await addSubscriberTags("TestTable", "user@example.com", [" x ", "x", "x"]);

    expect(result).toEqual(["x"]);
    expect(mockSend).toHaveBeenCalledTimes(3);
  });

  it("throws when the subscriber does not exist", async () => {
    mockSend.mockResolvedValueOnce({});

    await expect(addSubscriberTags("TestTable", "nobody@example.com", ["a"])).rejects.toThrow(
      "Subscriber not found: nobody@example.com",
    );
  });

  it("throws when no tags are given", async () => {
    await expect(addSubscriberTags("TestTable", "user@example.com", [])).rejects.toThrow(
      "At least one tag is required",
    );
    expect(mockSend).not.toHaveBeenCalled();
  });
});

describe("removeSubscriberTags", () => {
  it("removes the given tags, deletes their index rows and keeps the rest", async () => {
    mockSend
      .mockResolvedValueOnce(profileWithTags(["a", "b", "c"]))
      .mockResolvedValueOnce({}) // DeleteItem "b"
      .mockResolvedValueOnce({}); // UpdateItem PROFILE

    const result = await removeSubscriberTags("TestTable", "user@example.com", ["b", "missing"]);

    expect(result).toEqual(["a", "c"]);
    expect(mockSend.mock.calls[1][0]._type).toBe("DeleteItem");
    expect(unmarshall(mockSend.mock.calls[1][0].input.Key)).toEqual({
      PK: "TAG#b",
      SK: "SUB#user@example.com",
    });
    expect(mockSend.mock.calls[2][0]._type).toBe("UpdateItem");
    expect(mockSend.mock.calls[2][0].input.UpdateExpression).toContain("SET #tags = :tags");
    expect(mockSend).toHaveBeenCalledTimes(3);
  });

  it("removes the tags attribute when the last tag is removed", async () => {
    mockSend
      .mockResolvedValueOnce(profileWithTags(["only"]))
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    const result = await removeSubscriberTags("TestTable", "user@example.com", ["only"]);

    expect(result).toEqual([]);
    expect(mockSend.mock.calls[2][0].input.UpdateExpression).toContain("REMOVE #tags");
  });

  it("is a no-op when none of the tags are present", async () => {
    mockSend.mockResolvedValueOnce(profileWithTags(["a"]));

    const result = await removeSubscriberTags("TestTable", "user@example.com", ["zzz"]);

    expect(result).toEqual(["a"]);
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it("throws when the subscriber does not exist", async () => {
    mockSend.mockResolvedValueOnce({});

    await expect(removeSubscriberTags("TestTable", "nobody@example.com", ["a"])).rejects.toThrow(
      "Subscriber not found: nobody@example.com",
    );
  });
});

describe("syncTags", () => {
  it("replaces the whole set: adds missing, removes extra", async () => {
    mockSend
      .mockResolvedValueOnce(profileWithTags(["old", "keep"]))
      .mockResolvedValueOnce({}) // PutItem "new"
      .mockResolvedValueOnce({}) // DeleteItem "old"
      .mockResolvedValueOnce({}); // UpdateItem

    await syncTags("TestTable", "user@example.com", ["keep", "new"]);

    expect(mockSend.mock.calls[1][0]._type).toBe("PutItem");
    expect(unmarshall(mockSend.mock.calls[1][0].input.Item).PK).toBe("TAG#new");
    expect(mockSend.mock.calls[2][0]._type).toBe("DeleteItem");
    expect(unmarshall(mockSend.mock.calls[2][0].input.Key).PK).toBe("TAG#old");
    expect(unmarshall(mockSend.mock.calls[3][0].input.ExpressionAttributeValues)[":tags"]).toEqual([
      "keep",
      "new",
    ]);
  });

  it("does not throw when the profile is missing (called right after upsert)", async () => {
    mockSend.mockResolvedValueOnce({}).mockResolvedValueOnce({}).mockResolvedValueOnce({});

    await expect(syncTags("TestTable", "user@example.com", ["a"])).resolves.toBeUndefined();
  });
});
