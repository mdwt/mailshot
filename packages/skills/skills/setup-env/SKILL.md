---
description: Interactive wizard to configure the .env file with AWS credentials and resource names. Use when the user wants to set up the environment, configure AWS, create a .env file, or connect to AWS. Trigger phrases: "setup env", "configure AWS", "set up environment", "create .env", "connect to AWS".
---

# Setup environment

Configure the `.env` file by discovering real AWS resources from a chosen profile. This wizard queries STS, SES, and SNS to populate the account ID, region, verified domains, and configuration sets.

## Usage

```
/setup-env
```

## Instructions

Follow this workflow in order, using `AskUserQuestion` at each decision point.

### Step 1: Choose AWS profile

Run `aws configure list-profiles` to list available profiles. Use `AskUserQuestion` to ask whether to use an existing AWS profile or create a new profile with least-privilege permissions:

1. Use an existing profile. Present the available profiles (pick the most likely 3 to 4, or ask the user to type theirs if many exist).
2. Create a new profile. Create an IAM user with the minimum permissions required for CDK deploys, MCP tools, Mailshot Studio, and test events.

#### Option 1: Use an existing profile

Run:

```bash
aws sts get-caller-identity --profile <profile> --output json
aws configure get region --profile <profile>
```

Extract the account ID and region. If the STS call fails because of expired credentials or MFA requirements, tell the user and stop.

#### Option 2: Create a new profile with least-privilege permissions

Ask the user for an admin profile that has IAM permissions to create users and policies. Use this profile only during setup.

```bash
aws sts get-caller-identity --profile <admin-profile> --output json
aws configure get region --profile <admin-profile>
```

Extract the account ID and region. If the STS call fails, tell the user and stop.

Ask the user for a name for the new profile. Default to `mailshot`.

Do not create the IAM user yet. Complete Steps 2 through 5 first to collect all resource names so the policy scopes permissions tightly, then return here to create the user and policy:

```bash
aws iam create-policy \
  --profile <admin-profile> \
  --policy-name <new-profile-name>-policy \
  --policy-document '{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DynamoDB",
      "Effect": "Allow",
      "Action": [
        "dynamodb:GetItem",
        "dynamodb:BatchGetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:Scan"
      ],
      "Resource": [
        "arn:aws:dynamodb:<region>:<account>:table/<table-name>",
        "arn:aws:dynamodb:<region>:<account>:table/<table-name>/index/*",
        "arn:aws:dynamodb:<region>:<account>:table/<events-table-name>",
        "arn:aws:dynamodb:<region>:<account>:table/<events-table-name>/index/*"
      ]
    },
    {
      "Sid": "S3Templates",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::<template-bucket-name>",
        "arn:aws:s3:::<template-bucket-name>/*"
      ]
    },
    {
      "Sid": "StepFunctions",
      "Effect": "Allow",
      "Action": [
        "states:ListStateMachines",
        "states:DescribeStateMachine",
        "states:ListExecutions",
        "states:StopExecution"
      ],
      "Resource": "*"
    },
    {
      "Sid": "EventBridge",
      "Effect": "Allow",
      "Action": [
        "events:PutEvents",
        "events:ListRules",
        "events:DescribeRule",
        "events:ListTargetsByRule"
      ],
      "Resource": [
        "arn:aws:events:<region>:<account>:event-bus/<event-bus-name>",
        "arn:aws:events:<region>:<account>:rule/<event-bus-name>/*"
      ]
    },
    {
      "Sid": "LambdaControlPlane",
      "Effect": "Allow",
      "Action": [
        "lambda:InvokeFunction",
        "lambda:GetFunction"
      ],
      "Resource": "arn:aws:lambda:<region>:<account>:function:<stack-name>-*"
    },
    {
      "Sid": "EventBridgeScheduler",
      "Effect": "Allow",
      "Action": [
        "scheduler:CreateSchedule",
        "scheduler:DeleteSchedule",
        "scheduler:GetSchedule"
      ],
      "Resource": "arn:aws:scheduler:<region>:<account>:schedule/default/ms-<stack-name>-*"
    },
    {
      "Sid": "PassSchedulerRole",
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": "arn:aws:iam::<account>:role/<stack-name>-*",
      "Condition": {
        "StringEquals": {
          "iam:PassedToService": "scheduler.amazonaws.com"
        }
      }
    },
    {
      "Sid": "SES",
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail",
        "ses:GetAccount",
        "ses:ListEmailIdentities",
        "ses:ListConfigurationSets",
        "ses:DeleteSuppressedDestination"
      ],
      "Resource": "*"
    },
    {
      "Sid": "CloudFormationStatus",
      "Effect": "Allow",
      "Action": "cloudformation:DescribeStacks",
      "Resource": "arn:aws:cloudformation:<region>:<account>:stack/<stack-name>/*"
    },
    {
      "Sid": "STSIdentity",
      "Effect": "Allow",
      "Action": "sts:GetCallerIdentity",
      "Resource": "*"
    },
    {
      "Sid": "CDKBootstrap",
      "Effect": "Allow",
      "Action": "sts:AssumeRole",
      "Resource": "arn:aws:iam::<account>:role/cdk-hnb659fds-*-<account>-<region>"
    }
  ]
}' --output json
```

Extract the policy ARN from the response, then create the IAM user and attach the policy:

```bash
aws iam create-user --profile <admin-profile> --user-name <new-profile-name> --output json

aws iam attach-user-policy --profile <admin-profile> \
  --user-name <new-profile-name> \
  --policy-arn <policy-arn>

aws iam create-access-key --profile <admin-profile> --user-name <new-profile-name> --output json
```

Extract `AccessKeyId` and `SecretAccessKey` from the response and configure the new AWS profile:

```bash
aws configure set aws_access_key_id <access-key-id> --profile <new-profile-name>
aws configure set aws_secret_access_key <secret-access-key> --profile <new-profile-name>
aws configure set region <region> --profile <new-profile-name>
```

Verify the new profile:

```bash
aws sts get-caller-identity --profile <new-profile-name> --output json
```

Use `<new-profile-name>` for the remaining steps. Tell the user that the secret access key was shown once and is now saved in their AWS CLI profile.

### Step 2: Discover SES identities

```bash
aws sesv2 list-email-identities --profile <profile> --region <region> --output json
```

Keep only verified identities (`VerificationStatus: SUCCESS` and `SendingEnabled: true`) and group them into:

- Domains (`IdentityType: DOMAIN`)
- Email addresses (`IdentityType: EMAIL_ADDRESS`)

If no verified identities exist, warn the user that SES is not configured in this region. Ask whether to try another region or continue with manual values.

### Step 3: Discover existing SES configuration sets

```bash
aws sesv2 list-configuration-sets --profile <profile> --region <region> --output json
```

If configuration sets exist, ask whether to reuse an existing one or create a new one with the CDK stack. Use the selected name, or default to `<prefix>-config`.

### Step 4: Choose resource names

Ask the user for a project prefix to name resources. Default to `mailshot`. Generate these names from the prefix:

- `STACK_NAME` set to `<Prefix>` in PascalCase, such as `Mailshot`
- `TABLE_NAME` set to `<Prefix>` in PascalCase
- `EVENTS_TABLE_NAME` set to `<Prefix>-events`
- `TEMPLATE_BUCKET_NAME` set to `<prefix>-templates-<accountId>` in lowercase
- `EVENT_BUS_NAME` set to `<prefix>-bus`
- `SES_CONFIG_SET_NAME` from Step 3, or `<prefix>-config`
- `SNS_TOPIC_NAME` set to `<prefix>-ses-notifications`

Present the generated names and let the user confirm or adjust them.

### Step 5: Generate unsubscribe secret

Generate a random secret for HMAC-SHA256 unsubscribe token signing:

```bash
openssl rand -hex 32
```

### Step 6: Write the `.env` file

Check whether `.env` already exists. If it does, display the diff and ask for confirmation before overwriting.

Write `.env` with all values:

```
AWS_PROFILE=<profile>
ACCOUNT=<accountId>
REGION=<region>
STACK_NAME=<stackName>
TABLE_NAME=<tableName>
EVENTS_TABLE_NAME=<eventsTableName>
TEMPLATE_BUCKET_NAME=<templateBucketName>
EVENT_BUS_NAME=<eventBusName>
SES_CONFIG_SET_NAME=<sesConfigSetName>
SNS_TOPIC_NAME=<snsTopicName>
UNSUBSCRIBE_SECRET=<secret>
```

Sender settings (from email, display name, and reply-to) live per sequence in each `sequence.config.ts`, not in `.env`.

### Step 7: Register the MCP server

Register the MCP server in Claude Code so subscriber and engagement tools are available:

```bash
claude mcp add mailshot -e AWS_PROFILE=<profile> -- npx @mailshot/mcp
```

Tell the user to restart Claude Code to activate the MCP tools.

### Step 8: Verify

Run a quick check:

```bash
source .env && echo "Account: $ACCOUNT | Region: $REGION | Stack: $STACK_NAME"
```

Print a summary:

```
Environment configured:
- AWS Account: <accountId> (profile: <profile>)
- Region: <region>
- Stack: <stackName>
- SES Config Set: <sesConfigSetName> (existing or new)
- IAM user: <new-profile-name> (least-privilege, if created)
- MCP server: registered (restart Claude Code to activate)

Sender settings are defined per sequence in sequence.config.ts, not in .env.

Next steps:
1. Create a sequence: /create-sequence <describe your email flow>
2. Validate it: /validate-sequence
3. Deploy to AWS: /deploy
```
