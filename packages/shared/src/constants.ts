export const PROFILE_SK = "PROFILE" as const;
export const EXEC_SK_PREFIX = "EXEC#" as const;
export const SENT_SK_PREFIX = "SENT#" as const;
export const SUPPRESSION_SK = "SUPPRESSION" as const;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const subscriberPK = (email: string): string => `SUB#${normalizeEmail(email)}`;
// EXEC#<sequenceId> — used two ways:
//   - SK on subscriber-side rows (PK = SUB#<email>)
//   - PK on inverted sequence-side rows (SK = SUB#<email>) — see SequenceExecutionItem
export const executionSK = (sequenceId: string): string => `${EXEC_SK_PREFIX}${sequenceId}`;
export const sentSK = (isoTimestamp: string): string => `${SENT_SK_PREFIX}${isoTimestamp}`;

export const TEMPLATE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// ── Tags (inverted index) ─────────────────────────────────────────────────

export const TAG_PK_PREFIX = "TAG#" as const;
export const tagPK = (tag: string): string => `${TAG_PK_PREFIX}${tag}`;

// ── Broadcasts ────────────────────────────────────────────────────────────

export const BROADCAST_PK = "BROADCAST" as const;
export const broadcastSK = (isoTimestamp: string, broadcastId: string): string =>
  `${isoTimestamp}#${broadcastId}`;

// ── Stats counters (per sequence or broadcast) ────────────────────────────

export const STATS_PK_PREFIX = "STATS#" as const;
export const STATS_COUNTERS_SK = "COUNTERS" as const;
export const statsPK = (sequenceId: string): string => `${STATS_PK_PREFIX}${sequenceId}`;

// ── Events table ───────────────────────────────────────────────────────────

export const EVT_SK_PREFIX = "EVT#" as const;
export const TEMPLATE_INDEX = "TemplateIndex" as const;
export const SEQUENCE_INDEX = "SequenceIndex" as const;

export const eventSK = (isoTimestamp: string, eventType: string, uniqueSuffix?: string): string =>
  uniqueSuffix
    ? `${EVT_SK_PREFIX}${isoTimestamp}#${eventType}#${uniqueSuffix}`
    : `${EVT_SK_PREFIX}${isoTimestamp}#${eventType}`;

// ── Brand & settings records (main table) ─────────────────────────────────

export const CONFIG_PK = "CONFIG" as const;
export const BRAND_THEME_SK = "BRAND_THEME" as const;

// ── Plugin environment variable contract ──────────────────────────────────

export const MAILSHOT_ENV = {
  STACK_NAME: "MAILSHOT_STACK_NAME",
  EVENT_BUS_NAME: "MAILSHOT_EVENT_BUS_NAME",
  TABLE_NAME: "MAILSHOT_TABLE_NAME",
  EVENTS_TABLE_NAME: "MAILSHOT_EVENTS_TABLE_NAME",
  TAGS_FN_NAME: "MAILSHOT_TAGS_FN_NAME",
  BROADCAST_FN_NAME: "MAILSHOT_BROADCAST_FN_NAME",
  PLUGIN_ID: "MAILSHOT_PLUGIN_ID",
  PLUGIN_ENV_KEYS: "MAILSHOT_PLUGIN_ENV_KEYS",
} as const;
