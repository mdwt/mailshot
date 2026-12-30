---
description: Send a one-off broadcast email to filtered subscribers. Use when the user wants to send a broadcast, product update, announcement, newsletter, or one-off email to a group of subscribers. Trigger phrases: "send a broadcast", "send product update", "email all subscribers", "send announcement", "broadcast email", "send newsletter", "one-off email", "mass email".
---

# Send broadcast

Send a one-off broadcast email to a filtered subset of subscribers. `BroadcastFn` runs via direct Lambda invocation and fans out through SQS for reliable delivery.

## Usage

```
/send-broadcast <description of what you want to send>
```

Example: `/send-broadcast Send our April product update to all subscribers tagged "product-updates" who are on the pro plan`

## Instructions

Follow this workflow in order.

### Step 1: Parse the input

Extract these fields from the user's description:

- `broadcastId`, a unique kebab-case identifier such as `product-update-2026-04` (generate one from the description and date if omitted)
- `templateKey`, the S3 template key such as `broadcasts/product-update-april`
- `subject`, the email subject line, which supports Liquid variables such as `{{ firstName }}`
- `sender`, containing SES-verified `fromEmail`, `fromName`, optional `replyToEmail`, and optional `listUnsubscribe` (defaults to `true`)
- `filters`, containing optional `tags` (AND logic requiring all listed tags) and optional `attributes` (exact profile equality matches such as `{ plan: "pro" }`)

If critical fields such as sender or template are missing, ask the user before proceeding.

### Step 2: Check the template

Check whether the template exists in S3 or locally:

1. Call the `list_templates` MCP tool with prefix `broadcasts/`.
2. If the template does not exist, ask the user whether to create one.

When creating a new template:

- Save it under `sequences/<any-sequence>/src/emails/` or publish it through Mailshot Studio.
- Use LiquidJS variables: `{{ firstName }}`, `{{ email }}`, `{{ unsubscribeUrl }}`, `{{ currentYear }}`, and any custom subscriber attribute.
- Upload the template to S3 before sending using Mailshot Studio or `pnpm cdk:deploy`.

### Step 3: Estimate the audience

Run a dry run before sending:

1. Call `send_broadcast` with `dryRun: true` and the chosen filters. This invokes `BroadcastFn`, resolves matching subscribers, and returns the count without sending or writing a record.
2. Present a summary:

```
Broadcast summary:
- ID: product-update-2026-04
- Template: broadcasts/product-update-april
- Subject: What's new in April
- From: "Your Product" <updates@yourdomain.com>
- Filters: tag=product-updates, plan=pro
- Audience: X active subscribers (from dry run)
```

### Step 4: Confirm with the user

Ask for explicit confirmation before sending. Sent emails cannot be recalled. Present the full broadcast config and wait for approval.

### Step 5: Send the broadcast

Call the `send_broadcast` MCP tool:

```
send_broadcast(
  broadcastId: "product-update-2026-04",
  templateKey: "broadcasts/product-update-april",
  subject: "What's new in April",
  senderFromEmail: "updates@yourdomain.com",
  senderFromName: "Your Product",
  filterTags: ["product-updates"],
  filterAttributes: { plan: "pro" }
)
```

`BroadcastFn` performs these steps synchronously:

1. Queries subscribers matching the filters.
2. Writes a broadcast record to DynamoDB (`PK = BROADCAST`, `SK = <timestamp>#<broadcastId>`).
3. Enqueues one SQS message per subscriber.
4. Returns `{ broadcastId, audienceSize, dryRun: false }`, where `audienceSize` is the resolved recipient count. Live counters (`deliveryCount`, `openCount`, `clickCount`, `bounceCount`, `complaintCount`, `replyCount`, `unsubscribeCount`) merge into `get_broadcast` and `list_broadcasts` as SES notifications arrive.
5. `SendEmailFn` processes each SQS message with pre-send checks, Liquid rendering, and SES delivery.

### Step 6: Monitor delivery

Check the broadcast record and engagement after sending:

```
get_broadcast(broadcastId: "product-update-2026-04")
list_broadcasts(limit: 10)
get_sequence_events(sequenceId: "product-update-2026-04", eventType: "open")
get_template_events(templateKey: "broadcasts/product-update-april", eventType: "delivery")
```

## Important notes

- Broadcasts invoke `SendEmailFn`, so unsubscribed and suppressed subscribers are skipped automatically. Broadcasts are always marketing emails and have no transactional override.
- Every email includes an unsubscribe link and `List-Unsubscribe` headers unless `listUnsubscribe` is `false`.
- Engagement tracking (opens, clicks, bounces, complaints, replies, and unsubscribes) works through the existing SES configuration set.
- Use a unique `broadcastId` per broadcast so engagement metrics stay separate.
- Deploy templates to S3 before sending. Missing templates cause `SendEmailFn` to fail and route messages to the DLQ after 3 retries.
