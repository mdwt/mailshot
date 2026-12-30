---
description: Validate email sequence configs for correctness. Use when the user wants to check, validate, verify, or lint a sequence config. Trigger phrases: "validate sequence", "check my sequence", "is my sequence config correct", "verify the config".
---

# Validate sequence

Validate a sequence config for types, required fields, template references, and CDK synthesis.

## Usage

```
/validate-sequence              # validates all sequences in sequences/
/validate-sequence onboarding   # validates one sequence
```

## Instructions

Run each validation step in order. Stop at the first failure and report the file path and exact fix needed. When all steps pass, report success.

### Step 1: Verify config file exists

Confirm `sequences/<sequenceId>/sequence.config.ts` exists. When validating all sequences, scan `sequences/*/sequence.config.ts`.

### Step 2: Check required fields

Read the config file and verify:

- `id` is a non-empty string
- `sender.fromEmail` is a non-empty email address
- `sender.fromName` is a non-empty string
- `trigger.detailType` is a non-empty string
- `trigger.subscriberMapping.email` is a JSONPath string starting with `$.`
- `trigger.subscriberMapping.firstName` is a JSONPath string starting with `$.`
- `timeoutMinutes` is a positive number
- `steps` is a non-empty array

### Step 3: Validate steps recursively

Walk `steps` and any nested steps inside `choice` branches and `condition` `then` or `else` branches.

#### Send steps

A send step must use one of two mutually exclusive shapes:

- Single send: `templateKey` and `subject` are non-empty strings, and `variants` is not set.
- A/B variant send: `variants` is a non-empty array where each variant has non-empty `templateKey` and `subject` strings, and top-level `templateKey` and `subject` are not set.

#### Wait steps

- At least one of `days`, `hours`, or `minutes` is set and positive.
- No wait step has all duration fields missing or zero.

#### Choice steps

- `field` is a non-empty JSONPath string.
- `branches` is a non-empty array.
- Each branch has a string `value` and a non-empty `steps` array.
- `default`, when present, is a non-empty array.

#### Condition steps

- `check` is `has_been_sent`, `subscriber_field_exists`, or `subscriber_field_equals`.
- `has_been_sent` includes `templateKey`.
- `subscriber_field_exists` includes `field`.
- `subscriber_field_equals` includes both `field` and `value`.
- `then` is an array.

#### Events (when present)

- Each event includes non-empty `detailType`, `templateKey`, and `subject` strings.

### Step 4: Collect all template keys

Walk the entire config and collect every `templateKey` from:

- Single send steps (recursively, including inside choice branches and condition branches)
- Variant send steps (`step.variants[i].templateKey`, recursively)
- The `events` array

Report the full list of template keys found.

### Step 5: Verify rendered template HTML files exist

Each `templateKey` uses the format `<sequenceId>/<name>`. For each key, strip the `<sequenceId>/` prefix and verify that `build/<sequenceId>/templates/<name>.html` exists.

Report any missing template files. If files are missing, tell the user to build the sequence first:

```bash
pnpm --filter <sequenceId> build
```

### Step 6: Build and typecheck

Run:

```bash
pnpm build
```

Report any build or type errors.

### Step 7: Synthesize CDK stack

Run:

```bash
pnpm synth
```

This loads `.env` (including `AWS_PROFILE`) via `dotenv-cli`. Do not run raw `npx cdk synth`.

Report any synthesis errors. When synthesis succeeds, the config is valid and ready to deploy.

### Output

On success:

```
✓ Config file exists
✓ Required fields present
✓ All steps valid
✓ N template keys found, all HTML files present
✓ Build and typecheck passed
✓ CDK synth passed
Sequence "<sequenceId>" is valid and ready to deploy.
```

On failure, stop at the first failing step and report enough detail to fix the issue.
