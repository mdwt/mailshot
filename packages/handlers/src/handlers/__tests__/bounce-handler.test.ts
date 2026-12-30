import { vi } from "vitest";
import type { SNSEvent } from "aws-lambda";

const mockResolveConfig = vi.fn();
const mockWriteSuppression = vi.fn();
const mockSetProfileFlag = vi.fn();
const mockStopAllExecutions = vi.fn();
const mockAddToSuppressionList = vi.fn();

vi.mock("../../lib/config.js", () => ({
  resolveConfig: () => mockResolveConfig(),
}));

vi.mock("../../lib/dynamo-client.js", () => ({
  writeSuppression: (...args: unknown[]) => mockWriteSuppression(...args),
  setProfileFlag: (...args: unknown[]) => mockSetProfileFlag(...args),
}));

vi.mock("../../lib/execution-stopper.js", () => ({
  stopAllExecutions: (...args: unknown[]) => mockStopAllExecutions(...args),
}));

vi.mock("../../lib/ses-suppression.js", () => ({
  addToSuppressionList: (...args: unknown[]) => mockAddToSuppressionList(...args),
}));

const { handler } = await import("../bounce-handler.js");

const CONFIG = { tableName: "TestTable" };

function snsEvent(message: unknown): SNSEvent {
  return {
    Records: [
      {
        Sns: { MessageId: "sns-1", Message: JSON.stringify(message) },
      },
    ],
  } as SNSEvent;
}

beforeEach(() => {
  mockResolveConfig.mockReset().mockReturnValue(CONFIG);
  mockWriteSuppression.mockReset().mockResolvedValue(undefined);
  mockSetProfileFlag.mockReset().mockResolvedValue(undefined);
  mockStopAllExecutions.mockReset().mockResolvedValue(undefined);
  mockAddToSuppressionList.mockReset().mockResolvedValue(undefined);
});

describe("bounce-handler", () => {
  it("suppresses subscriber on permanent bounce (legacy notificationType)", async () => {
    const event = snsEvent({
      notificationType: "Bounce",
      bounce: {
        bounceType: "Permanent",
        bounceSubType: "General",
        bouncedRecipients: [{ emailAddress: "Bounced@Example.com" }],
        feedbackId: "feedback-1",
      },
    });

    await handler(event);

    expect(mockWriteSuppression).toHaveBeenCalledWith(
      "TestTable",
      "bounced@example.com",
      "bounce",
      "Permanent",
      "feedback-1",
    );
    expect(mockSetProfileFlag).toHaveBeenCalledWith(
      "TestTable",
      "bounced@example.com",
      "suppressed",
    );
    expect(mockStopAllExecutions).toHaveBeenCalledWith("TestTable", "bounced@example.com", false);
    expect(mockAddToSuppressionList).toHaveBeenCalledWith("bounced@example.com", "BOUNCE");
  });

  it("suppresses subscriber on permanent bounce (SES Configuration Set eventType)", async () => {
    const event = snsEvent({
      eventType: "Bounce",
      bounce: {
        bounceType: "Permanent",
        bounceSubType: "NoEmail",
        bouncedRecipients: [{ emailAddress: "  Alice@Example.COM " }],
        feedbackId: "feedback-cs-1",
      },
    });

    await handler(event);

    expect(mockWriteSuppression).toHaveBeenCalledWith(
      "TestTable",
      "alice@example.com",
      "bounce",
      "Permanent",
      "feedback-cs-1",
    );
    expect(mockSetProfileFlag).toHaveBeenCalledWith("TestTable", "alice@example.com", "suppressed");
    expect(mockStopAllExecutions).toHaveBeenCalledWith("TestTable", "alice@example.com", false);
    expect(mockAddToSuppressionList).toHaveBeenCalledWith("alice@example.com", "BOUNCE");
  });

  it("suppresses subscriber on Undetermined bounce", async () => {
    const event = snsEvent({
      eventType: "Bounce",
      bounce: {
        bounceType: "Undetermined",
        bounceSubType: "Undetermined",
        bouncedRecipients: [{ emailAddress: "unknown@example.com" }],
        feedbackId: "feedback-undet",
      },
    });

    await handler(event);

    expect(mockWriteSuppression).toHaveBeenCalledWith(
      "TestTable",
      "unknown@example.com",
      "bounce",
      "Undetermined",
      "feedback-undet",
    );
    expect(mockSetProfileFlag).toHaveBeenCalledWith(
      "TestTable",
      "unknown@example.com",
      "suppressed",
    );
    expect(mockAddToSuppressionList).toHaveBeenCalledWith("unknown@example.com", "BOUNCE");
  });

  it("does not suppress transient bounces", async () => {
    const event = snsEvent({
      eventType: "Bounce",
      bounce: {
        bounceType: "Transient",
        bounceSubType: "MailboxFull",
        bouncedRecipients: [{ emailAddress: "user@example.com" }],
        feedbackId: "feedback-2",
      },
    });

    await handler(event);

    expect(mockWriteSuppression).not.toHaveBeenCalled();
    expect(mockSetProfileFlag).not.toHaveBeenCalled();
    expect(mockStopAllExecutions).not.toHaveBeenCalled();
    expect(mockAddToSuppressionList).not.toHaveBeenCalled();
  });

  it("suppresses subscriber on complaint (legacy notificationType and SES eventType)", async () => {
    const event = snsEvent({
      eventType: "Complaint",
      complaint: {
        complainedRecipients: [{ emailAddress: "Complainer@Example.com" }],
        feedbackId: "feedback-3",
      },
    });

    await handler(event);

    expect(mockWriteSuppression).toHaveBeenCalledWith(
      "TestTable",
      "complainer@example.com",
      "complaint",
      undefined,
      "feedback-3",
    );
    expect(mockSetProfileFlag).toHaveBeenCalledWith(
      "TestTable",
      "complainer@example.com",
      "suppressed",
    );
    expect(mockStopAllExecutions).toHaveBeenCalledWith(
      "TestTable",
      "complainer@example.com",
      false,
    );
    expect(mockAddToSuppressionList).toHaveBeenCalledWith("complainer@example.com", "COMPLAINT");
  });

  it("handles unrecognized SNS payload types gracefully without mutating", async () => {
    const event = snsEvent({
      eventType: "Delivery",
      delivery: { timestamp: "2026-01-01T00:00:00.000Z" },
    });

    await expect(handler(event)).resolves.toBeUndefined();
    expect(mockWriteSuppression).not.toHaveBeenCalled();
    expect(mockSetProfileFlag).not.toHaveBeenCalled();
  });

  it("handles multiple recipients in a bounce", async () => {
    const event = snsEvent({
      notificationType: "Bounce",
      bounce: {
        bounceType: "Permanent",
        bouncedRecipients: [{ emailAddress: "a@example.com" }, { emailAddress: "b@example.com" }],
        feedbackId: "feedback-4",
      },
    });

    await handler(event);

    expect(mockWriteSuppression).toHaveBeenCalledTimes(2);
    expect(mockSetProfileFlag).toHaveBeenCalledTimes(2);
    expect(mockStopAllExecutions).toHaveBeenCalledTimes(2);
  });

  it("handles multiple SNS records mixing eventType and notificationType", async () => {
    const event: SNSEvent = {
      Records: [
        {
          Sns: {
            MessageId: "sns-1",
            Message: JSON.stringify({
              eventType: "Bounce",
              bounce: {
                bounceType: "Permanent",
                bouncedRecipients: [{ emailAddress: "a@example.com" }],
                feedbackId: "f1",
              },
            }),
          },
        },
        {
          Sns: {
            MessageId: "sns-2",
            Message: JSON.stringify({
              notificationType: "Complaint",
              complaint: {
                complainedRecipients: [{ emailAddress: "b@example.com" }],
                feedbackId: "f2",
              },
            }),
          },
        },
      ],
    } as SNSEvent;

    await handler(event);

    expect(mockWriteSuppression).toHaveBeenCalledTimes(2);
  });

  it("skips malformed JSON and incomplete bounce/complaint payloads without throwing", async () => {
    const event = {
      Records: [
        { Sns: { MessageId: "sns-bad", Message: "{not-json" } },
        {
          Sns: {
            MessageId: "sns-incomplete",
            Message: JSON.stringify({ eventType: "Bounce", bounce: { bounceType: "Permanent" } }),
          },
        },
      ],
    } as SNSEvent;

    await expect(handler(event)).resolves.toBeUndefined();
    expect(mockWriteSuppression).not.toHaveBeenCalled();
  });
});
