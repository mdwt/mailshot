import { type STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { type CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import {
  type SESv2Client,
  GetAccountCommand,
  ListEmailIdentitiesCommand,
} from "@aws-sdk/client-sesv2";
import type { MailshotAdminConfig } from "./config.js";

export interface CallerIdentityInfo {
  account: string;
  arn: string;
  region: string;
  profile?: string;
}

export interface StackStatusInfo {
  stackName: string;
  status: string;
  lastUpdatedTime?: string;
  outputs: Record<string, string>;
}

export interface SesIdentitySummary {
  identityName: string;
  identityType: string;
  sendingEnabled: boolean;
  verificationStatus: string;
}

export interface SesStatusInfo {
  productionAccessEnabled: boolean;
  sendingEnabled: boolean;
  max24HourSend: number;
  maxSendRate: number;
  sentLast24Hours: number;
  identities: SesIdentitySummary[];
}

export class SystemService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly sts: STSClient,
    private readonly cfn: CloudFormationClient,
    private readonly ses: SESv2Client,
  ) {}

  async whoami(): Promise<CallerIdentityInfo> {
    const res = await this.sts.send(new GetCallerIdentityCommand({}));
    return {
      account: res.Account ?? "",
      arn: res.Arn ?? "",
      region: this.config.region,
      profile: this.config.awsProfile,
    };
  }

  async stackStatus(): Promise<StackStatusInfo> {
    const res = await this.cfn.send(
      new DescribeStacksCommand({ StackName: this.config.stackName }),
    );
    const stack = res.Stacks?.[0];
    if (!stack) {
      throw new Error(`CloudFormation stack not found: ${this.config.stackName}`);
    }
    const outputs: Record<string, string> = {};
    for (const o of stack.Outputs ?? []) {
      if (o.OutputKey && o.OutputValue) {
        outputs[o.OutputKey] = o.OutputValue;
      }
    }
    return {
      stackName: stack.StackName ?? this.config.stackName,
      status: stack.StackStatus ?? "UNKNOWN",
      lastUpdatedTime: (stack.LastUpdatedTime ?? stack.CreationTime)?.toISOString(),
      outputs,
    };
  }

  async sesStatus(): Promise<SesStatusInfo> {
    const [account, identitiesRes] = await Promise.all([
      this.ses.send(new GetAccountCommand({})),
      this.ses.send(new ListEmailIdentitiesCommand({ PageSize: 100 })),
    ]);

    const identities: SesIdentitySummary[] = (identitiesRes.EmailIdentities ?? []).map((id) => ({
      identityName: id.IdentityName ?? "",
      identityType: id.IdentityType ?? "EMAIL_ADDRESS",
      sendingEnabled: Boolean(id.SendingEnabled),
      verificationStatus: id.VerificationStatus ?? "UNKNOWN",
    }));

    return {
      productionAccessEnabled: Boolean(account.ProductionAccessEnabled),
      sendingEnabled: Boolean(account.SendingEnabled),
      max24HourSend: account.SendQuota?.Max24HourSend ?? 0,
      maxSendRate: account.SendQuota?.MaxSendRate ?? 0,
      sentLast24Hours: account.SendQuota?.SentLast24Hours ?? 0,
      identities,
    };
  }
}
