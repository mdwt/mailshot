import { type STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { type CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import {
  type SESv2Client,
  GetAccountCommand,
  ListEmailIdentitiesCommand,
} from "@aws-sdk/client-sesv2";
import type { MailshotAdminConfig } from "./config.js";
import { type OffsetPageResult, clampLimit } from "./pagination.js";

function classifyIdentityStatus(verificationStatus: string): "verified" | "failed" | "pending" {
  const upper = verificationStatus.toUpperCase();
  if (upper === "SUCCESS") return "verified";
  if (upper === "FAILED" || upper === "TEMPORARY_FAILURE") return "failed";
  return "pending";
}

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

  async sesAccountSummary(): Promise<Omit<SesStatusInfo, "identities">> {
    const account = await this.ses.send(new GetAccountCommand({}));
    return {
      productionAccessEnabled: Boolean(account.ProductionAccessEnabled),
      sendingEnabled: Boolean(account.SendingEnabled),
      max24HourSend: account.SendQuota?.Max24HourSend ?? 0,
      maxSendRate: account.SendQuota?.MaxSendRate ?? 0,
      sentLast24Hours: account.SendQuota?.SentLast24Hours ?? 0,
    };
  }

  async listSesIdentitiesPage(options?: {
    page?: number;
    pageSize?: number;
    query?: string;
    status?: "all" | "verified" | "failed" | "pending";
    sortBy?: "identityName" | "identityType" | "verificationStatus";
    sortDir?: "asc" | "desc";
  }): Promise<
    OffsetPageResult<SesIdentitySummary> & {
      verifiedCount: number;
      failedCount: number;
      pendingCount: number;
    }
  > {
    const MAX_IDENTITIES = 500;
    const allIdentities: SesIdentitySummary[] = [];
    let nextToken: string | undefined;

    do {
      const remaining = MAX_IDENTITIES - allIdentities.length;
      const res = await this.ses.send(
        new ListEmailIdentitiesCommand({
          PageSize: Math.min(100, remaining),
          ...(nextToken ? { NextToken: nextToken } : {}),
        }),
      );
      for (const id of res.EmailIdentities ?? []) {
        allIdentities.push({
          identityName: id.IdentityName ?? "",
          identityType: id.IdentityType ?? "EMAIL_ADDRESS",
          sendingEnabled: Boolean(id.SendingEnabled),
          verificationStatus: id.VerificationStatus ?? "UNKNOWN",
        });
        if (allIdentities.length >= MAX_IDENTITIES) break;
      }
      nextToken = res.NextToken;
    } while (nextToken && allIdentities.length < MAX_IDENTITIES);

    let verifiedCount = 0;
    let failedCount = 0;
    let pendingCount = 0;
    for (const identity of allIdentities) {
      const bucket = classifyIdentityStatus(identity.verificationStatus);
      if (bucket === "verified") verifiedCount++;
      else if (bucket === "failed") failedCount++;
      else pendingCount++;
    }

    const query = options?.query?.trim().toLowerCase() || "";
    const status = options?.status ?? "all";

    const filtered = allIdentities.filter((identity) => {
      if (status !== "all" && classifyIdentityStatus(identity.verificationStatus) !== status) {
        return false;
      }
      if (query) {
        const matchesName = identity.identityName.toLowerCase().includes(query);
        const matchesType = identity.identityType.toLowerCase().includes(query);
        if (!matchesName && !matchesType) return false;
      }
      return true;
    });

    const sortBy = options?.sortBy ?? "identityName";
    const sortDir = options?.sortDir ?? "asc";
    const dirMultiplier = sortDir === "desc" ? -1 : 1;

    filtered.sort((a, b) => {
      const cmp = a[sortBy].localeCompare(b[sortBy], undefined, { sensitivity: "base" });
      return cmp !== 0
        ? cmp * dirMultiplier
        : a.identityName.localeCompare(b.identityName, undefined, { sensitivity: "base" });
    });

    const pageSize = clampLimit(options?.pageSize, 25, 100);
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const requestedPage =
      options?.page !== undefined && Number.isFinite(options.page)
        ? Math.max(1, Math.floor(options.page))
        : 1;
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * pageSize;

    return {
      items: filtered.slice(offset, offset + pageSize),
      page,
      pageSize,
      total,
      totalPages,
      verifiedCount,
      failedCount,
      pendingCount,
    };
  }
}
