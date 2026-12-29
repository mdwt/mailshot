import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromIni } from "@aws-sdk/credential-providers";
import type { AiProviderConfig } from "@mailshot/shared";
import type { AiProviderAdapter } from "../port.js";

export const bedrockAdapter: AiProviderAdapter = {
  id: "bedrock",
  label: "AWS Bedrock",
  description:
    "Run Claude and Amazon Nova models inside your AWS account using IAM credentials, AWS_PROFILE, or Bedrock API key.",
  defaultModel: "us.anthropic.claude-sonnet-4-5-20250929-v1:0",
  models: [
    {
      id: "us.anthropic.claude-sonnet-4-5-20250929-v1:0",
      label: "Claude Sonnet 4.5 (Bedrock US)",
      notes: "Cross-region inference profile",
    },
    {
      id: "eu.anthropic.claude-sonnet-4-5-20250929-v1:0",
      label: "Claude Sonnet 4.5 (Bedrock EU)",
      notes: "EU cross-region inference profile",
    },
    {
      id: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
      label: "Claude Haiku 4.5 (Bedrock US)",
      notes: "Fast & low-cost",
    },
    {
      id: "amazon.nova-pro-v1:0",
      label: "Amazon Nova Pro",
      notes: "AWS native model",
    },
  ],
  validateConfig(config: AiProviderConfig) {
    const region =
      config.awsRegion ??
      process.env.AWS_BEDROCK_REGION ??
      process.env.AWS_REGION ??
      process.env.REGION;
    if (!region) {
      return { valid: false, missing: ["AWS_REGION (or AWS_BEDROCK_REGION)"] };
    }
    return { valid: true, missing: [] };
  },
  createModel(config: AiProviderConfig) {
    const region =
      config.awsRegion ??
      process.env.AWS_BEDROCK_REGION ??
      process.env.AWS_REGION ??
      process.env.REGION ??
      "us-east-1";

    const apiKey = config.apiKey ?? process.env.AWS_BEARER_TOKEN_BEDROCK;
    const profile = config.awsProfile ?? process.env.AWS_PROFILE;

    const provider = createAmazonBedrock({
      region,
      ...(apiKey
        ? { apiKey }
        : config.awsAccessKeyId && config.awsSecretAccessKey
          ? {
              accessKeyId: config.awsAccessKeyId,
              secretAccessKey: config.awsSecretAccessKey,
              ...(config.awsSessionToken ? { sessionToken: config.awsSessionToken } : {}),
            }
          : profile
            ? { credentialProvider: fromIni({ profile }) }
            : {}),
    });

    return provider(config.model || this.defaultModel);
  },
};
