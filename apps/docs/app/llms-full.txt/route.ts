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
    "# Mailshot complete documentation",
    "",
    "> Open-source serverless email platform on AWS with Mailshot Studio, 56 email components across 9 categories, visual Step Functions workflows, scheduled broadcasts, and 25 MCP tools. MIT licensed.",
    "",
    `Canonical site: ${baseUrl}`,
    `Compact index: ${baseUrl}/llms.txt`,
    "Repository: https://github.com/mdwt/mailshot",
    "",
    "### Architecture summary",
    "",
    "- **AWS runtime.** Amazon SES, AWS Step Functions, Amazon EventBridge Scheduler, AWS Lambda, Amazon SQS, Amazon S3, and Amazon DynamoDB, deployed with AWS CDK.",
    "- **Mailshot Studio.** Next.js workspace with an AI Email Designer streaming `@json-render` JSON specs rendered via `@mailshot/email-components` (56 components across 9 categories and 6 starter presets), Ports and Adapters AI (Anthropic, AWS Bedrock, OpenAI, Google Gemini, and OpenAI-compatible gateways), visual Step Functions workflow builder, EventBridge Scheduler broadcasts, server-paginated subscriber profiles, and deliverability analytics.",
    "- **SDK and agent tooling.** `@mailshot/sdk` (`Mailshot` with `emit`, `subscribe`, `tags`, and `broadcast`) for application backends, `@mailshot/sdk/admin` (`MailshotAdmin`) for control-plane automation, and `@mailshot/mcp` (25 MCP tools) for AI coding agents.",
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
