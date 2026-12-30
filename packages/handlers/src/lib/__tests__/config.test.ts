import { describe, it, expect, beforeEach, afterEach } from "vitest";

const ORIGINAL_ENV = process.env;

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

afterEach(() => {
  process.env = ORIGINAL_ENV;
});

describe("resolveConfig", () => {
  async function loadConfigModule() {
    return import("../config.js");
  }

  it("reads all config from environment variables", async () => {
    process.env.TABLE_NAME = "MainTable";
    process.env.EVENTS_TABLE_NAME = "EventsTable";
    process.env.TEMPLATE_BUCKET = "my-bucket";
    process.env.SES_CONFIG_SET = "my-config-set";
    process.env.UNSUBSCRIBE_BASE_URL = "https://unsub.example.com";
    process.env.UNSUBSCRIBE_SECRET = "secret123";

    const { resolveConfig } = await loadConfigModule();
    const config = resolveConfig();

    expect(config).toEqual({
      tableName: "MainTable",
      eventsTableName: "EventsTable",
      templateBucket: "my-bucket",
      sesConfigSet: "my-config-set",
      unsubscribeBaseUrl: "https://unsub.example.com",
      unsubscribeSecret: "secret123",
      eventBusName: "",
      dataTtlDays: undefined,
      replyForwardTo: undefined,
    });
  });

  it("throws when a required variable is missing", async () => {
    process.env.EVENTS_TABLE_NAME = "EventsTable";
    process.env.TEMPLATE_BUCKET = "my-bucket";
    process.env.SES_CONFIG_SET = "my-config-set";
    process.env.UNSUBSCRIBE_BASE_URL = "https://unsub.example.com";
    process.env.UNSUBSCRIBE_SECRET = "secret123";
    delete process.env.TABLE_NAME;

    const { resolveConfig } = await loadConfigModule();
    expect(() => resolveConfig()).toThrow("Missing required environment variable: TABLE_NAME");
  });

  it("defaults unsubscribeBaseUrl and unsubscribeSecret to empty string when not set", async () => {
    process.env.TABLE_NAME = "MainTable";
    process.env.EVENTS_TABLE_NAME = "EventsTable";
    process.env.TEMPLATE_BUCKET = "my-bucket";
    process.env.SES_CONFIG_SET = "my-config-set";
    delete process.env.UNSUBSCRIBE_BASE_URL;
    delete process.env.UNSUBSCRIBE_SECRET;

    const { resolveConfig, requireUnsubscribeSecret } = await loadConfigModule();
    const config = resolveConfig();

    expect(config.unsubscribeBaseUrl).toBe("");
    expect(config.unsubscribeSecret).toBe("");
    expect(() => requireUnsubscribeSecret(config)).toThrow(
      "Missing required environment variable: UNSUBSCRIBE_SECRET",
    );
  });

  it("returns secret from requireUnsubscribeSecret when present", async () => {
    const { requireUnsubscribeSecret } = await loadConfigModule();
    expect(requireUnsubscribeSecret({ unsubscribeSecret: "s3cr3t" })).toBe("s3cr3t");
  });

  it("parses valid positive DATA_TTL_DAYS and ignores invalid or non-positive values", async () => {
    process.env.TABLE_NAME = "MainTable";
    process.env.EVENTS_TABLE_NAME = "EventsTable";
    process.env.TEMPLATE_BUCKET = "my-bucket";
    process.env.SES_CONFIG_SET = "my-config-set";

    const { resolveConfig } = await loadConfigModule();

    process.env.DATA_TTL_DAYS = "90";
    expect(resolveConfig().dataTtlDays).toBe(90);

    for (const invalid of ["", "abc", "0", "-10", "12.5", "NaN"]) {
      process.env.DATA_TTL_DAYS = invalid;
      expect(resolveConfig().dataTtlDays).toBeUndefined();
    }
  });
});
