import { describe, it, expect, vi, beforeEach } from "vitest";
import { Mailshot } from "../index.js";

const { sendEbMock, sendLambdaMock } = vi.hoisted(() => ({
  sendEbMock: vi.fn(),
  sendLambdaMock: vi.fn(),
}));

vi.mock("@aws-sdk/client-eventbridge", () => ({
  EventBridgeClient: class {
    send = sendEbMock;
  },
  PutEventsCommand: class {
    constructor(public input: unknown) {}
  },
}));

vi.mock("@aws-sdk/client-lambda", () => ({
  LambdaClient: class {
    send = sendLambdaMock;
  },
  InvokeCommand: class {
    constructor(public input: unknown) {}
  },
}));

describe("Mailshot runtime client", () => {
  beforeEach(() => {
    sendEbMock.mockReset();
    sendLambdaMock.mockReset();
  });

  const client = new Mailshot({
    eventBusName: "mailshot-bus",
    tagsFnName: "mailshot-tags",
    broadcastFnName: "mailshot-broadcast",
    region: "us-east-1",
  });

  it("emits events to EventBridge", async () => {
    sendEbMock.mockResolvedValueOnce({ FailedEntryCount: 0, Entries: [{}] });
    await client.emit("trial.expiring", { email: "a@example.com" });
    expect(sendEbMock).toHaveBeenCalledTimes(1);
    const cmd = sendEbMock.mock.calls[0][0] as {
      input: { Entries: Array<{ DetailType: string }> };
    };
    expect(cmd.input.Entries[0].DetailType).toBe("trial.expiring");
  });

  it("throws when EventBridge reports failed entries", async () => {
    sendEbMock.mockResolvedValueOnce({
      FailedEntryCount: 1,
      Entries: [{ ErrorCode: "InternalFailure", ErrorMessage: "boom" }],
    });
    await expect(client.emit("x", {})).rejects.toThrow("InternalFailure");
  });

  it("invokes TagsFn and parses TagsResult", async () => {
    sendLambdaMock.mockResolvedValueOnce({
      Payload: Buffer.from(JSON.stringify({ email: "a@example.com", tags: ["pro"] })),
    });
    const res = await client.tags("a@example.com", "add", ["pro"]);
    expect(res).toEqual({ email: "a@example.com", tags: ["pro"] });
  });

  it("surfaces Lambda FunctionError cleanly", async () => {
    sendLambdaMock.mockResolvedValueOnce({
      FunctionError: "Unhandled",
      Payload: Buffer.from(JSON.stringify({ errorMessage: "Subscriber not found" })),
    });
    await expect(client.tags("missing@example.com", "add", ["pro"])).rejects.toThrow(
      "Subscriber not found",
    );
  });
});
