---
description: Tear down a deployed stack and optionally delete retained resources (DynamoDB tables and S3 bucket). Use when the user wants to destroy, tear down, remove, delete the stack, clean up AWS, or undo a deployment. Trigger phrases: "teardown", "tear down", "destroy", "delete stack", "remove stack", "clean up AWS", "cdk destroy".
disable-model-invocation: true
---

# Teardown

Check for running executions, confirm with the user, destroy the CDK stack, and optionally delete retained data resources.

## Usage

```
/teardown
```

## Instructions

Run each phase in order. Stop at the first failure with a clear error message.

### Phase 1: Load config from `.env`

Read the root `.env` file and extract:

- `AWS_PROFILE`
- `STACK_NAME`
- `TABLE_NAME`
- `EVENTS_TABLE_NAME`
- `TEMPLATE_BUCKET_NAME`
- `REGION`

If `.env` is missing, tell the user to run `/setup-env` first and stop.

Verify AWS credentials:

```bash
AWS_PROFILE=<profile> aws sts get-caller-identity --region <region>
```

If credentials fail, report the error and stop.

### Phase 2: Check deployment status

```bash
AWS_PROFILE=<profile> aws cloudformation describe-stacks --stack-name <stackName> --region <region>
```

- If the stack is in a stable state (`CREATE_COMPLETE`, `UPDATE_COMPLETE`, or `UPDATE_ROLLBACK_COMPLETE`), proceed to Phase 3.
- If the stack is in a transitional state (`CREATE_IN_PROGRESS`, `DELETE_IN_PROGRESS`, or `UPDATE_IN_PROGRESS`), warn the user to wait and stop.
- If the stack does not exist, skip to Phase 5 to check for orphaned retained resources.

### Phase 3: Check for running Step Functions executions

List state machines:

```bash
AWS_PROFILE=<profile> aws stepfunctions list-state-machines --region <region>
```

Filter to state machines whose name starts with `<stackName>-`. For each match, check for running executions:

```bash
AWS_PROFILE=<profile> aws stepfunctions list-executions --state-machine-arn <arn> --status-filter RUNNING --region <region>
```

If running executions exist, report the count and state machine names, then ask the user to choose:

1. Stop all running executions first, then proceed with teardown.
2. Proceed with teardown anyway (running executions become orphaned and fail).
3. Cancel teardown.

When stopping executions, run:

```bash
AWS_PROFILE=<profile> aws stepfunctions stop-execution --execution-arn <arn> --cause "Stack teardown" --region <region>
```

### Phase 4: Choose teardown level and confirm

Present two options:

1. Stack only: destroys the CloudFormation stack and keeps the three retained data resources (`<TABLE_NAME>`, `<EVENTS_TABLE_NAME>`, and `<TEMPLATE_BUCKET_NAME>`).
2. Full teardown: destroys the stack and deletes all three retained data resources, permanently removing all subscriber data, engagement events, and uploaded templates.

Show exactly what will be deleted and what will remain for the chosen option.

Ask the user to type the exact `<STACK_NAME>` to confirm. Do not accept "yes", "y", or any shorthand. Proceed only on an exact match.

### Phase 5: Destroy the stack

If the stack exists from Phase 2, run:

```bash
dotenv -- npx cdk destroy --force
```

`--force` skips CDK's redundant prompt after the user confirmed by typing the stack name. `dotenv --` loads `.env` (including `AWS_PROFILE`). Never run `npx cdk destroy` without `dotenv --`.

Wait for completion. If destruction fails, report the error and stop.

### Phase 6: Delete retained resources (full teardown only)

Run this phase only when the user chose full teardown in Phase 4 (or when cleaning up orphaned resources after skipping from Phase 2). Handle missing resources gracefully.

Empty and delete the S3 bucket:

```bash
AWS_PROFILE=<profile> aws s3 rm s3://<TEMPLATE_BUCKET_NAME> --recursive --region <region>
AWS_PROFILE=<profile> aws s3 rb s3://<TEMPLATE_BUCKET_NAME> --region <region>
```

Delete both DynamoDB tables:

```bash
AWS_PROFILE=<profile> aws dynamodb delete-table --table-name <TABLE_NAME> --region <region>
AWS_PROFILE=<profile> aws dynamodb delete-table --table-name <EVENTS_TABLE_NAME> --region <region>
```

Wait for table deletion:

```bash
AWS_PROFILE=<profile> aws dynamodb wait table-not-exists --table-name <TABLE_NAME> --region <region>
AWS_PROFILE=<profile> aws dynamodb wait table-not-exists --table-name <EVENTS_TABLE_NAME> --region <region>
```

### Phase 7: Verify and report

Confirm the stack is deleted:

```bash
AWS_PROFILE=<profile> aws cloudformation describe-stacks --stack-name <stackName> --region <region>
```

This call should report that the stack does not exist. Warn the user if it still exists. For a full teardown, also confirm that the S3 bucket and DynamoDB tables are gone.

Print a final summary:

```
Teardown complete.
- Stack (<stackName>): deleted
- DynamoDB table (<TABLE_NAME>): deleted or retained
- DynamoDB events table (<EVENTS_TABLE_NAME>): deleted or retained
- S3 bucket (<TEMPLATE_BUCKET_NAME>): deleted or retained
- .env file: kept (run /setup-env to reconfigure, or /deploy to redeploy)
```

If any resources were retained, remind the user they can run `/teardown` again later to remove them.
