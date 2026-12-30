---
description: Create a new email sequence with templates and config. Use when the user wants to create, add, build, or set up a new email sequence, drip campaign, onboarding flow, A/B test, or any series of automated emails. Trigger phrases: "create a sequence", "add a sequence", "new sequence", "build an email flow", "set up emails", "I want to create a sequence", "make a drip campaign", "A/B test", "split test", "test variants".
---

# Create sequence

Create a complete email sequence from a natural language description. This skill generates a sequence config, React Email templates, and a render script. CDK discovers sequences automatically from `sequences/*/sequence.config.ts`.

## Usage

```
/create-sequence <description of your email sequence>
```

Example: `/create-sequence A trial expiring sequence triggered by trial.expiring that sends a "trial ending soon" email immediately, a "last chance" email after 2 days, and a "trial expired" email after 3 more days`

## Instructions

Follow this workflow in order.

### Step 1: Parse the input

Extract these details from the user's description:

- `sequenceId`, a unique kebab-case ID such as `trial-expiring` or `onboarding`
- `triggerEvent`, the EventBridge detail-type such as `trial.expiring` or `customer.created`
- `subscriberMapping`, the JSONPath mapping for subscriber fields (defaults to `$.detail.email`, `$.detail.firstName`, and `$.detail` for attributes)
- `timeoutMinutes`, how long a Step Functions execution can run before timing out
- `emails`, an ordered list where each entry has `templateName` (kebab-case slug), `subject`, `previewText`, `body`, and `delayBefore` (`0` for immediate, or a wait duration such as `2 days` or `1 week`)
- `variants` (optional), for A/B tests where the user mentions split tests or variant testing; note which emails have variants, how many variants each has, what differs between them, and name them with `-a`, `-b`, `-c` suffixes (`welcome-a`, `welcome-b`)
- `branching` (optional), any `choice` or `condition` logic
- `events` (optional), one-off fire-and-forget emails triggered by events during the sequence
- `sender`, the sending configuration for the sequence:
  - `fromEmail`, an SES-verified sender address
  - `fromName`, the display name shown in the From header
  - `replyToEmail` (optional), a normal email address or an SES-managed inbox
  - `captureReplies` (optional), set to `true` when `replyToEmail` is an SES-managed inbox that captures inbound replies through SES receipt rules, SNS, and Lambda
  - `forwardRepliesTo` (optional), an address that receives forwarded copies of captured replies
  - `listUnsubscribe` (optional, default `true`), set to `false` to omit `List-Unsubscribe` and `List-Unsubscribe-Post` headers for cold outreach
- `transactional` (optional, default `false`, set on the sequence root rather than `sender`), set to `true` only for genuinely transactional flows such as purchase receipts or account security notices; transactional sequences send to unsubscribed addresses and omit `List-Unsubscribe` headers, while still blocking bounce or complaint suppressions

Ask the user whether this sequence is transactional, marketing, or cold outreach. Set `transactional: true` only for genuinely transactional sequences. For cold outreach or reply tracking, confirm whether to set `captureReplies: true` and `listUnsubscribe: false`.

If any required field is missing or ambiguous, ask the user before generating code. Present your parsed interpretation and confirm before proceeding.

### Step 2: Create the sequence folder

Create `sequences/<sequenceId>/` with these files.

#### `sequences/<sequenceId>/package.json`

```json
{
  "name": "<sequenceId>",
  "version": "0.0.0",
  "private": true,
  "type": "commonjs",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc && pnpm render",
    "render": "tsx src/render.ts",
    "typecheck": "tsc --noEmit",
    "dev": "email dev --dir src/emails --port 3002",
    "test": "vitest run",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@react-email/components": "^1.0.9",
    "react": "^19.2.4",
    "react-dom": "^19.2.4"
  },
  "devDependencies": {
    "@react-email/render": "^2.0.4",
    "@mailshot/shared": "^1.0.0",
    "@types/node": "^22.0.0",
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "react-email": "^5.2.9",
    "tsx": "^4.21.0"
  }
}
```

#### `sequences/<sequenceId>/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "jsx": "react-jsx"
  },
  "include": ["src"]
}
```

### Step 3: Create `sequence.config.ts`

Place this file at `sequences/<sequenceId>/sequence.config.ts`, not inside `src/`. CDK discovers sequences by scanning `sequences/*/sequence.config.ts`.

The config must satisfy `SequenceDefinition` from `@mailshot/shared`:

```typescript
import type { SequenceDefinition } from "@mailshot/shared";

const id = "<sequenceId>";

export default {
  id,
  sender: {
    fromEmail: "<fromEmail>",
    fromName: "<fromName>",
    // replyToEmail: "<replyToEmail>",
    // captureReplies: true,
    // forwardRepliesTo: "team@example.com",
    // listUnsubscribe: false,
  },
  trigger: {
    detailType: "<triggerEvent>",
    subscriberMapping: {
      email: "$.detail.email",
      firstName: "$.detail.firstName",
      attributes: "$.detail",
    },
  },
  timeoutMinutes: 43200,
  steps: [{ type: "send", templateKey: `${id}/<templateName>`, subject: "..." }],
  events: [
    {
      detailType: "customer.first_sale",
      templateKey: `${id}/first-sale`,
      subject: "Congrats!",
    },
  ],
} satisfies SequenceDefinition;
```

#### Step types

A single send step invokes `SendEmailFn`:

```typescript
{ type: "send", templateKey: `${id}/<templateName>`, subject: "..." }
```

An A/B variant send step replaces `templateKey` and `subject` with a `variants` array. Variant assignment is deterministic per subscriber and sequence:

```typescript
{
  type: "send",
  variants: [
    { templateKey: `${id}/<templateName>-a`, subject: "Subject A" },
    { templateKey: `${id}/<templateName>-b`, subject: "Subject B" },
  ],
}
```

A wait step pauses the Step Functions execution:

```typescript
{ type: "wait", days: 2 }
{ type: "wait", hours: 12 }
{ type: "wait", minutes: 30 }
```

A choice step branches inside Step Functions on a field in the execution input without invoking Lambda. Nested choices converge automatically:

```typescript
{
  type: "choice",
  field: "$.subscriber.attributes.plan",
  branches: [
    { value: "pro", steps: [{ type: "send", templateKey: "...", subject: "..." }] },
    { value: "free", steps: [{ type: "send", templateKey: "...", subject: "..." }] },
  ],
  default: [{ type: "send", templateKey: "...", subject: "..." }],
}
```

A condition step runs a Lambda check against DynamoDB when the needed data is not in the execution input:

```typescript
{
  type: "condition",
  check: "has_been_sent",
  templateKey: `${id}/<templateName>`,
  then: [],
  else: [{ type: "send", templateKey: "...", subject: "..." }],
}
```

Supported condition checks:

- `has_been_sent` requires `templateKey` and checks whether the subscriber has already received that template.
- `subscriber_field_exists` requires `field` and checks whether that attribute exists on the DynamoDB profile.
- `subscriber_field_equals` requires `field` and `value` and checks whether the profile attribute matches `value`.

Use `choice` for data present in the triggering event, and use `condition` only when you need a runtime DynamoDB lookup.

### Step 4: Generate React Email templates

Create one file per email at `sequences/<sequenceId>/src/emails/<templateName>.tsx`.

For A/B variants, create a separate file for each variant, such as `welcome-a.tsx` and `welcome-b.tsx`, with distinct, testable copy or layout.

Each React Email template must:

- Import components from `@react-email/components`
- Accept Liquid placeholders (`firstName` and `unsubscribeUrl`) as props with defaults
- Include `<Preview>` with preheader text
- Include an unsubscribe link in the footer (for marketing sequences)

### Step 5: Create the render script

Create `sequences/<sequenceId>/src/render.ts`. Derive `OUT_DIR` from `config.id` and `__dirname` instead of hardcoding the sequence ID or relying on `process.cwd()`:

```typescript
import config from "../sequence.config.js";

const OUT_DIR = path.join(__dirname, `../../../build/${config.id}/templates`);
```

### Step 6: Install and verify

Run:

```bash
pnpm install
pnpm --filter <sequenceId> build
pnpm synth
```

All commands must succeed before finishing.

### What you do not need to edit

Do not edit CDK infrastructure files. CDK discovers sequences from `sequences/*/sequence.config.ts`.
