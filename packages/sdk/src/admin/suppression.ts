import {
  type DynamoDBClient,
  ScanCommand,
  DeleteItemCommand,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import { type SESv2Client, DeleteSuppressedDestinationCommand } from "@aws-sdk/client-sesv2";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { subscriberPK, PROFILE_SK, SUPPRESSION_SK } from "@mailshot/shared";
import type { SuppressionRecord } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

export class SuppressionService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
    private readonly ses: SESv2Client,
  ) {}

  async list(limit: number = 50): Promise<SuppressionRecord[]> {
    const result = await this.dynamo.send(
      new ScanCommand({
        TableName: this.config.tableName,
        FilterExpression: "SK = :sk",
        ExpressionAttributeValues: marshall({ ":sk": SUPPRESSION_SK }),
        Limit: Math.min(limit, 100) * 10,
      }),
    );

    return (result.Items ?? []).map((i) => unmarshall(i) as SuppressionRecord).slice(0, limit);
  }

  /** Remove suppression from DynamoDB profile + record, and best-effort remove from SES account list. */
  async remove(email: string): Promise<{ removed: true; sesCleared: boolean }> {
    const pk = subscriberPK(email);

    await this.dynamo.send(
      new DeleteItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: SUPPRESSION_SK }),
      }),
    );

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: "SET suppressed = :val, updatedAt = :now",
        ExpressionAttributeValues: marshall({
          ":val": false,
          ":now": new Date().toISOString(),
        }),
      }),
    );

    let sesCleared = false;
    try {
      await this.ses.send(new DeleteSuppressedDestinationCommand({ EmailAddress: email }));
      sesCleared = true;
    } catch {
      // Address may not be in SES suppression list or IAM may lack ses:DeleteSuppressedDestination
    }

    return { removed: true, sesCleared };
  }
}
