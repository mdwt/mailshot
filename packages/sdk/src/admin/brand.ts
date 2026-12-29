import { type DynamoDBClient, GetItemCommand, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { CONFIG_PK, BRAND_THEME_SK } from "@mailshot/shared";
import type { EmailBrandTheme } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

export const DEFAULT_BRAND_THEME: EmailBrandTheme = {
  companyName: "Mailshot",
  accentColor: "#d95d16",
  accentTextColor: "#ffffff",
  backgroundColor: "#f5f5f4",
  surfaceColor: "#ffffff",
  textColor: "#18181b",
  mutedTextColor: "#52525b",
  borderColor: "#e4e4e7",
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  borderRadius: 8,
  physicalAddress: "",
  footerLinks: [],
};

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
