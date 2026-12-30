import { type DynamoDBClient, GetItemCommand, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { CONFIG_PK, BRAND_THEME_SK, DEFAULT_BRAND_THEME } from "@mailshot/shared";
import type { EmailBrandTheme } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

export { DEFAULT_BRAND_THEME };

export class BrandService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
  ) {}

  async getTheme(): Promise<EmailBrandTheme> {
    const res = await this.dynamo.send(
      new GetItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: CONFIG_PK, SK: BRAND_THEME_SK }),
      }),
    );
    if (!res.Item) return DEFAULT_BRAND_THEME;
    const item = unmarshall(res.Item);
    const stored = (item.theme ?? {}) as Partial<EmailBrandTheme>;
    return { ...DEFAULT_BRAND_THEME, ...stored };
  }

  async saveTheme(theme: EmailBrandTheme): Promise<EmailBrandTheme> {
    const merged: EmailBrandTheme = { ...DEFAULT_BRAND_THEME, ...theme };
    await this.dynamo.send(
      new PutItemCommand({
        TableName: this.config.tableName,
        Item: marshall(
          {
            PK: CONFIG_PK,
            SK: BRAND_THEME_SK,
            theme: merged,
            updatedAt: new Date().toISOString(),
          },
          { removeUndefinedValues: true },
        ),
      }),
    );
    return merged;
  }
}
