export interface FriendlyError {
  title: string;
  message: string;
  action?: string;
}

export class StudioRequestError extends Error {
  readonly friendly: FriendlyError;
  readonly status?: number;

  constructor(friendly: FriendlyError, status?: number) {
    super(friendly.action ? `${friendly.message} ${friendly.action}` : friendly.message);
    this.name = "StudioRequestError";
    this.friendly = friendly;
    this.status = status;
  }
}

function extractRawMessage(err: unknown): { name: string; message: string } {
  if (err instanceof StudioRequestError) {
    return { name: "StudioRequestError", message: err.message };
  }
  if (err instanceof Error) {
    return { name: err.name || "Error", message: err.message || "" };
  }
  if (typeof err === "object" && err !== null) {
    const obj = err as Record<string, unknown>;
    const name =
      typeof obj.name === "string" ? obj.name : typeof obj.code === "string" ? obj.code : "";
    const message =
      typeof obj.message === "string"
        ? obj.message
        : typeof obj.error === "string"
          ? obj.error
          : "";
    return { name, message };
  }
  if (typeof err === "string") {
    return { name: "", message: err };
  }
  return { name: "", message: "" };
}

/**
 * Translates raw AWS SDK, AI SDK, network, and server errors into calm,
 * plain-English guidance telling the user what went wrong and what to do next.
 * Never exposes stack traces, internal error codes, or raw AWS ARNs.
 */
export function toFriendlyError(err: unknown, context?: string): FriendlyError {
  if (err instanceof StudioRequestError) {
    return err.friendly;
  }

  const { name, message } = extractRawMessage(err);
  const combined = `${name} ${message}`.toLowerCase();

  // Already-friendly validation or Studio messages (short, clean, no stack/SDK jargon)
  const looksTechnical =
    combined.includes("exception") ||
    combined.includes("arn:aws:") ||
    combined.includes("credential") ||
    combined.includes("econnrefused") ||
    combined.includes("enotfound") ||
    combined.includes("etimedout") ||
    combined.includes("syntaxerror") ||
    combined.includes("typeerror") ||
    combined.includes("http ") ||
    combined.includes("status code") ||
    combined.includes("dynamodb") ||
    combined.includes("cloudformation") ||
    combined.includes("stepfunctions") ||
    combined.includes("sesv2") ||
    combined.includes("stack:") ||
    combined.includes("at ") ||
    message.length > 220;

  // AWS credentials & session expiration
  if (
    combined.includes("credentialsprovidererror") ||
    combined.includes("could not load credentials") ||
    combined.includes("expiredtoken") ||
    combined.includes("security token included in the request is expired") ||
    combined.includes("sso session") ||
    combined.includes("token is expired")
  ) {
    return {
      title: "AWS session expired",
      message: "Your AWS credentials are missing or have expired.",
      action: "Sign in to AWS again (or refresh your AWS profile) and check Settings.",
    };
  }

  if (
    combined.includes("invalidclienttokenid") ||
    combined.includes("unrecognizedclientexception") ||
    combined.includes("invalidsignatureexception") ||
    combined.includes("signaturedoesnotmatch")
  ) {
    return {
      title: "AWS credentials rejected",
      message: "AWS could not verify the configured access credentials.",
      action: "Check your AWS profile, region, and access keys in Settings.",
    };
  }

  // IAM / Permissions
  if (
    combined.includes("accessdenied") ||
    combined.includes("not authorized to perform") ||
    combined.includes("unauthorizedoperation")
  ) {
    return {
      title: "Permission required",
      message: context
        ? `Your AWS account does not have permission to ${context}.`
        : "Your AWS credentials do not have permission to complete this action.",
      action: "Update your IAM role or profile permissions and try again.",
    };
  }

  // Missing resources (stack, bucket, table, template, subscriber)
  if (
    combined.includes("resourcenotfound") ||
    combined.includes("nosuchbucket") ||
    combined.includes("nosuchkey") ||
    combined.includes("does not exist")
  ) {
    return {
      title: "Resource not found",
      message: context
        ? `We couldn't find the AWS resource needed to ${context}.`
        : "The requested item or AWS resource could not be found.",
      action: "Verify your stack name and region in Settings, or deploy your stack first.",
    };
  }

  // Conditional write / not found on update
  if (combined.includes("conditionalcheckfailed")) {
    return {
      title: "Record changed or missing",
      message: "That record no longer exists or was updated elsewhere.",
      action: "Refresh the page and try your change again.",
    };
  }

  // Throttling / Rate limits
  if (
    combined.includes("throttling") ||
    combined.includes("toomanyrequests") ||
    combined.includes("rate exceeded") ||
    combined.includes("rate limit") ||
    combined.includes("provisionedthroughputexceeded") ||
    combined.includes("429")
  ) {
    return {
      title: "Temporarily busy",
      message: "Too many requests were sent in a short time.",
      action: "Wait a few seconds and try again.",
    };
  }

  // SES sending issues
  if (
    combined.includes("messagerejected") ||
    combined.includes("email address is not verified") ||
    combined.includes("mailfromdomainnotverified")
  ) {
    return {
      title: "Sender address not verified",
      message:
        "Amazon SES rejected the send because the sender or recipient address isn't verified.",
      action: "Verify your sending domain or email identity in Settings and try again.",
    };
  }

  if (combined.includes("accountsendingpaused")) {
    return {
      title: "Email sending is paused",
      message: "Sending is currently paused on your Amazon SES account.",
      action: "Check your SES account status in Settings or the AWS console.",
    };
  }

  // AI provider issues
  if (
    combined.includes("api key") ||
    combined.includes("anthropic_api_key") ||
    combined.includes("openai_api_key") ||
    combined.includes("google_generative_ai_api_key") ||
    combined.includes("authentication_error") ||
    combined.includes("incorrect api key")
  ) {
    return {
      title: "AI provider not configured",
      message: "Your AI provider key is missing or wasn't accepted.",
      action: "Open Settings → AI Provider Adapters to check your active provider and key.",
    };
  }

  if (combined.includes("model_not_found") || combined.includes("model not found")) {
    return {
      title: "AI model unavailable",
      message: "The selected AI model isn't available on your current provider account.",
      action: "Choose a different model in Settings → AI Provider Adapters.",
    };
  }

  // Scheduler not configured
  if (combined.includes("scheduler_role_arn")) {
    return {
      title: "Scheduling isn't enabled yet",
      message: "This workspace hasn't been deployed with scheduled broadcast support.",
      action: "Run a deploy from the Deploy page and save SCHEDULER_ROLE_ARN in Settings.",
    };
  }

  // Network / Connectivity
  if (
    combined.includes("failed to fetch") ||
    combined.includes("networkerror") ||
    combined.includes("econnrefused") ||
    combined.includes("enotfound") ||
    combined.includes("etimedout") ||
    combined.includes("network request failed")
  ) {
    return {
      title: "Connection interrupted",
      message: "Studio couldn't reach the server to finish this request.",
      action: "Check that Studio is running and your network connection is online, then try again.",
    };
  }

  // Clean domain messages authored by our API routes
  if (message.trim().length > 0 && !looksTechnical) {
    return {
      title: context ? `Couldn't ${context}` : "Action couldn't be completed",
      message: message.trim(),
    };
  }

  return {
    title: context ? `Couldn't ${context}` : "Something went wrong",
    message: context
      ? `We ran into an unexpected problem while trying to ${context}.`
      : "We ran into an unexpected problem completing that request.",
    action: "Try again in a moment, or review your connection details in Settings.",
  };
}

export function formatFriendlyError(err: unknown, context?: string): string {
  const friendly = toFriendlyError(err, context);
  return friendly.action ? `${friendly.message} ${friendly.action}` : friendly.message;
}

/**
 * Client-side JSON fetch wrapper that always resolves typed JSON or throws a
 * user-friendly StudioRequestError (never raw HTTP/JSON/network exceptions).
 */
export async function studioFetch<T>(
  input: string,
  init?: RequestInit,
  context?: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (err) {
    throw new StudioRequestError(toFriendlyError(err, context));
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const bodyObj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    const rawMsg =
      typeof bodyObj.error === "string"
        ? bodyObj.error
        : typeof bodyObj.message === "string"
          ? bodyObj.message
          : "";
    const hint = typeof bodyObj.action === "string" ? bodyObj.action : undefined;

    if (rawMsg) {
      const friendly = toFriendlyError(rawMsg, context);
      throw new StudioRequestError(
        {
          title: typeof bodyObj.title === "string" ? bodyObj.title : friendly.title,
          message: friendly.message,
          action: hint ?? friendly.action,
        },
        response.status,
      );
    }

    if (response.status === 404) {
      throw new StudioRequestError(
        {
          title: "Not found",
          message: context
            ? `We couldn't find what you were looking for while trying to ${context}.`
            : "The requested item could not be found.",
          action: "Check the address or refresh the list.",
        },
        404,
      );
    }

    throw new StudioRequestError(
      toFriendlyError(new Error(`HTTP ${response.status}`), context),
      response.status,
    );
  }

  return data as T;
}
