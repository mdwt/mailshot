import { source } from "@/lib/source";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mailshot.dev";

export const revalidate = false;

export function GET() {
  const pages = source.getPages();

  const lines: string[] = [
    "# Mailshot",
    "",
    "> Open-source serverless email platform on AWS with Mailshot Studio, 56 email components across 9 categories, visual Step Functions workflows, scheduled broadcasts, and 25 MCP tools. MIT licensed.",
    "",
    "Mailshot runs inside your own AWS account using SES, Step Functions, EventBridge Scheduler, Lambda, SQS, S3, and DynamoDB, with zero per-seat or contact-tier fees. It includes Mailshot Studio (a Next.js web workspace for AI email design, visual workflow authoring, broadcasts, subscriber profiles, and deliverability analytics), a TypeScript SDK (`@mailshot/sdk` with `Mailshot` and `mailshot.emit()`), and a 25-tool MCP server (`@mailshot/mcp`) for coding agents.",
    "",
    "## Platform highlights",
    "",
    "- **Mailshot Studio.** Local (`127.0.0.1` by default) or cloud-deployed Next.js workspace connected directly to your AWS stack.",
    "- **AI Email Designer and 56 components.** Stream validated `@json-render` JSON specs rendered via `@mailshot/email-components` (56 components across 9 categories and 6 starter presets) with live LiquidJS and plain-text previews.",
    "- **Ports and Adapters AI layer.** Switch between Anthropic Claude, AWS Bedrock, OpenAI, Google Gemini, and OpenAI-compatible gateways.",
    "- **Visual Step Functions workflows.** Author multi-step drips, delays, conditions, and event-triggered sequences backed by AWS Step Functions.",
    "- **Scheduled broadcasts.** Schedule one-off or segmented broadcasts with AWS EventBridge Scheduler, SQS throttling, and SES.",
    "- **Subscriber profiles and deliverability analytics.** Inspect server-paginated subscriber timelines, tags, bounces, complaints, opens, clicks, replies, and unsubscribes.",
    "- **Developer interfaces.** `@mailshot/sdk` TypeScript SDK (`Mailshot` runtime client and `MailshotAdmin` control plane) and `@mailshot/mcp` 25-tool Model Context Protocol server.",
    "",
    "## Full context for LLMs",
    "",
    `- [llms-full.txt](${baseUrl}/llms-full.txt): Complete documentation concatenated into a single plain-text Markdown file.`,
    "",
    "## Documentation",
    "",
    ...pages.map(
      (page) =>
        `- [${page.data.title ?? page.url}](${baseUrl}${page.url}): ${page.data.description ?? ""}`,
    ),
    "",
    "## Links",
    "",
    `- [Website](${baseUrl})`,
    `- [Documentation](${baseUrl}/docs)`,
    `- [GitHub Repository](https://github.com/mdwt/mailshot)`,
    `- [npm: create-mailshot](https://www.npmjs.com/package/create-mailshot)`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
