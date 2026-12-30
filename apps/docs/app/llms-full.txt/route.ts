import { source } from "@/lib/source";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mailshot.dev";

export const revalidate = false;

export async function GET() {
  const pages = source.getPages();

  const sections = await Promise.all(
    pages.map(async (page) => {
      const title = page.data.title ?? page.url;
      const description = page.data.description;
      let content: string;

      try {
        content = await page.data.getText("processed");
      } catch {
        try {
          content = await page.data.getText("raw");
        } catch {
          content = description ?? "";
        }
      }

      const header = [
        `## ${title}`,
        `URL: ${baseUrl}${page.url}`,
        ...(description ? [`Summary: ${description}`] : []),
        "",
        content.trim(),
      ];

      return header.join("\n");
    }),
  );

  const document = [
    "# Mailshot — Complete Documentation",
    "",
    "> Open-source serverless email platform on AWS with an AI email design studio, 56 React Email blocks, visual Step Functions workflows, scheduled broadcasts, and MCP. MIT licensed.",
    "",
    `Canonical site: ${baseUrl}`,
    `Compact index: ${baseUrl}/llms.txt`,
    "Repository: https://github.com/mdwt/mailshot",
    "",
    "### Architecture Summary",
    "",
    "- **AWS Runtime**: Amazon SES, AWS Step Functions, Amazon EventBridge Scheduler, AWS Lambda, Amazon DynamoDB, deployed with AWS CDK.",
    "- **Mailshot Studio**: Next.js web workspace featuring an AI Email Designer with 56 React Email blocks, Ports & Adapters AI (Anthropic, AWS Bedrock, OpenAI, Google Gemini), visual Step Functions workflow builder, EventBridge Scheduler broadcasts, server-paginated subscriber profiles, and deliverability analytics.",
    "- **SDK & Agent Tooling**: `@mailshot/sdk` for application events/subscribers and `@mailshot/mcp` (25 MCP tools) for AI coding agents.",
    "",
    "---",
    "",
    sections.join("\n\n---\n\n"),
    "",
  ].join("\n");

  return new Response(document, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
