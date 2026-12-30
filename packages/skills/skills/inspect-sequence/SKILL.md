---
description: Inspect a deployed sequence to show active subscribers, recent engagement, and recent failures. Use when the user wants to know what is running, who is in a sequence, sequence stats, or how a sequence is performing. Trigger phrases: "who is in sequence", "what's running", "sequence status", "inspect sequence", "sequence stats", "how is onboarding doing", "active subscribers".
---

# Inspect sequence

Read-only inspection of a deployed sequence. Combine four MCP tools into a single readout covering active subscribers, recent engagement, recent failures, and a one-paragraph summary.

## Usage

```
/inspect-sequence              # pick from deployed sequences interactively
/inspect-sequence <sequenceId> # inspect a specific sequence
```

## Prerequisites

This skill calls MCP tools from the `mailshot` server. If the server is not registered, run `/setup-env` first.

## Instructions

### Phase 1: Pick a sequence

If the user named a sequence, use it directly. Otherwise call `list_sequences` (which includes `activeExecutionCount` per sequence) and present choices with `AskUserQuestion`:

- Label each deployed sequence as `<sequenceId> (N active)`.
- If no sequences are deployed, stop and tell the user to run `/deploy` first.

Keep `stateMachineArn` from the selected sequence for Phase 4.

### Phase 2: List active subscribers

Call `list_sequence_subscribers` with the chosen `sequenceId` (default limit 50).

Render a compact table ordered newest first:

```
Active subscribers in <sequenceId>:

  email                          startedAt                  execution
  -----------------------------  -------------------------  ------------
  alice@example.com              2026-04-08T10:23:45.123Z   ...:abc123def
  bob@example.com                2026-04-08T09:15:02.445Z   ...:xyz789ghi
```

Truncate `executionArn` to the last 12 characters. When `activeCount` is `0`, state plainly: "No subscribers currently active in `<sequenceId>`."

Show this note once at the end of Phase 2: "Only executions started on Mailshot v1.7 or newer appear here. Older executions finish or time out within the sequence's `timeoutMinutes`."

### Phase 3: Summarize recent engagement

Call `get_sequence_events(sequenceId, limit=20)`.

Aggregate the returned events by `eventType` and render one line:

```
Last 20 events: 12 deliveries, 8 opens, 1 click, 0 bounces, 0 complaints, 0 replies, 0 unsubscribes
```

If there are no events, state "No recent engagement events."

### Phase 4: Check recent failures

Call `get_failed_executions(stateMachineArn, limit=5)` using the ARN from Phase 1. Skip this phase if `stateMachineArn` is absent.

Skip output when there are zero failures. Otherwise render:

```
Recent failures:
  - 2026-04-08T08:12:33Z  ...:exec:failed123  FAILED
  - 2026-04-07T22:04:11Z  ...:exec:failed456  FAILED
```

### Phase 5: Write summary

End with a single-paragraph summary combining all phases. Do not repeat the tables. Examples:

- "`onboarding` has 3 active subscribers, with the most recent starting 2 hours ago. Engagement looks healthy with 8 opens from 12 deliveries in the last 20 events, and no failures in the last 5 executions."
- "`winback` has 0 active subscribers, no events in the last 20, and no failures. The trigger event likely has not fired recently."
- "`onboarding` has 42 active subscribers (showing the 50 newest above), 18 opens from 38 deliveries, and 1 failure in the last 5 executions (`<executionArn>`)."

## What this skill does not do

- This skill performs no mutations. It never unsubscribes users, stops executions, or edits records.
- This skill does not drill into individual subscribers. Call `get_subscriber` separately when asked.
- This skill summarizes only the last 20 events rather than full historical trends.
