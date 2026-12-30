---
description: Deploy the full stack to AWS. ALWAYS use this skill when the user says "deploy" instead of running `pnpm deploy` or `npx cdk deploy` directly. Trigger phrases: "deploy", "deploy onboarding", "ship it", "push to AWS", "deploy to AWS", "cdk deploy", "go live", "deploy <sequenceId>".
disable-model-invocation: true
---

# Deploy

Validate all sequences, build the workspace, synthesize artifacts into `build/`, review the output with the user, and deploy to AWS.

## Usage

```
/deploy
```

## Instructions

Run each phase in order. Stop at the first failure with a clear error message. Ask for explicit confirmation before running `pnpm cdk:deploy`.

### Phase 1: Validate all sequences

Run `/validate-sequence` without arguments to validate every sequence. If any sequence fails validation, stop and report the errors.

### Phase 2: Build workspace packages

```bash
pnpm build
```

This builds all packages and renders sequence templates in dependency order.

### Phase 3: Verify all template HTML files

Collect every `templateKey` from every `sequence.config.ts` across single send steps, A/B `variants` arrays, and `events`. For each key (`<sequenceId>/<name>`), verify `build/<sequenceId>/templates/<name>.html` exists.

If any files are missing, report the missing template keys and sequence IDs. Missing files indicate an uncreated template file, a silent render failure, or a typo in `templateKey`.

### Phase 4: Synthesize CDK stack

```bash
pnpm synth
```

This loads `.env` (including `AWS_PROFILE`) via `dotenv-cli`. Do not run raw `npx cdk synth`.

Review the synthesis output for errors or warnings. If synthesis fails, report the error and stop.

### Phase 5: Review build artifacts with the user

Present a summary of all generated artifacts in `build/`:

- List the rendered files under `build/<sequenceId>/templates/` for each sequence.
- Confirm `build/cdk.out/` contains the synthesized CloudFormation templates.
- Report total sequence count, templates per sequence, and total template count.

Then present a deployment summary listing each sequence with its step count, event count, and detected changes.

Ask the user to review the artifacts and confirm before updating the live AWS stack. Proceed only after explicit approval.

### Phase 6: Deploy

```bash
pnpm cdk:deploy
```

This loads `.env` (including `AWS_PROFILE`) via `dotenv-cli`. Never run raw `npx cdk deploy` or `pnpm deploy` (`pnpm deploy` is a built-in pnpm command and fails).

This command updates DynamoDB tables, deploys Lambda functions, creates or updates Step Functions state machines and EventBridge rules, uploads rendered HTML templates from `build/<sequenceId>/templates/` to S3, and updates SES configuration.

### Phase 7: Verify post-deploy outputs

After deployment completes, report the stack outputs (table name, template bucket, unsubscribe URL, and event bus name) and any CloudFormation warnings:

```
Deploy complete.
- Stack: <stackName>
- Sequences: <list>
- Templates uploaded to: <bucketName>
```
