import { EventBridgeClient, PutEventsCommand } from "@aws-sdk/client-eventbridge";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";
import type {
  BroadcastInput,
  BroadcastResult,
  Subscriber,
  TagsAction,
  TagsInput,
  TagsResult,
} from "@mailshot/shared";

export interface MailshotClientConfig {
  eventBusName: string;
  tagsFnName: string;
  broadcastFnName: string;
  region?: string;
  source?: string;
}

/**
 * Lightweight Mailshot runtime client for application backends and webhook plugins.
 * Takes explicit configuration — never reads .env or process.env implicitly.
 */
export class Mailshot {
  private readonly config: MailshotClientConfig;
  private readonly eb: EventBridgeClient;
  private readonly lambda: LambdaClient;
  private readonly source: string;

  constructor(config: MailshotClientConfig) {
    this.config = config;
    this.source = config.source ?? "mailshot";
    const clientCfg = config.region ? { region: config.region } : {};
    this.eb = new EventBridgeClient(clientCfg);
    this.lambda = new LambdaClient(clientCfg);
  }

  /** Emit a custom event onto the Mailshot EventBridge bus. */
  async emit(detailType: string, detail: Record<string, unknown>): Promise<void> {
    const res = await this.eb.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: this.config.eventBusName,
            Source: this.source,
            DetailType: detailType,
            Detail: JSON.stringify(detail),
          },
        ],
      }),
    );

    if ((res.FailedEntryCount ?? 0) > 0) {
      const firstError = res.Entries?.find((e) => e.ErrorCode);
      throw new Error(
        `EventBridge PutEvents failed (${firstError?.ErrorCode ?? "Unknown"}): ${firstError?.ErrorMessage ?? "unknown error"}`,
      );
    }
  }

  /** Register/upsert a subscriber via the subscriber.subscribed event rule. */
  async subscribe(subscriber: Subscriber): Promise<void> {
    await this.emit("subscriber.subscribed", subscriber as unknown as Record<string, unknown>);
  }

  /** Mutate a subscriber's tags via direct Lambda invocation. */
  async tags(email: string, action: TagsAction, tags: string[]): Promise<TagsResult> {
    const payload: TagsInput = { email, action, tags };
    return this.invokeJson<TagsResult>(this.config.tagsFnName, payload);
  }

  /** Trigger (or dry-run) a broadcast via direct Lambda invocation. */
  async broadcast(input: BroadcastInput): Promise<BroadcastResult> {
    return this.invokeJson<BroadcastResult>(this.config.broadcastFnName, input);
  }

  private async invokeJson<T>(functionName: string, payload: unknown): Promise<T> {
    const result = await this.lambda.send(
      new InvokeCommand({
        FunctionName: functionName,
        Payload: Buffer.from(JSON.stringify(payload)),
      }),
    );

    const decoded = result.Payload ? Buffer.from(result.Payload).toString("utf-8") : "{}";
    const parsed = decoded ? (JSON.parse(decoded) as Record<string, unknown>) : {};

    if (result.FunctionError) {
      const message =
        typeof parsed.errorMessage === "string" ? parsed.errorMessage : result.FunctionError;
      throw new Error(`Lambda ${functionName} failed: ${message}`);
    }

    return parsed as T;
  }
}
