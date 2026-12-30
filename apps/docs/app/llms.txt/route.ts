import { source } from "@/lib/source";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mailshot.dev";

export const revalidate = false;

export function GET() {
  const pages = source.getPages();

  const lines: string[] = [
    "# Mailshot",
    "",
    "> Open-source serverless email platform on AWS with an AI email design studio, 56 React Email blocks, visual Step Functions workflows, scheduled broadcasts, and MCP. MIT licensed.",
    "",
    "Mailshot runs inside your own AWS account using SES, Step Functions, EventBridge Scheduler, Lambda, and DynamoDB — with zero per-seat or contact-tier fees. It includes Mailshot Studio (a Next.js web application for AI email design, visual workflow authoring, broadcasts, subscriber profiles, and deliverability analytics), a TypeScript SDK (`@mailshot/sdk`), and a 25-tool MCP server (`@mailshot/mcp`) for coding agents.",
    "",
    "## Platform Highlights",
    "",
    "- **Mailshot Studio**: Self-hosted or Vercel-deployable Next.js studio connected directly to your AWS stack.",
    "- **AI Email Designer & 56 React Email Blocks**: Generate, edit, and live-preview responsive React Email templates backed by a catalog of 56 production-tested blocks.",
    "- **Ports & Adapters AI Layer**: Switch cleanly between Anthropic Claude, AWS Bedrock, OpenAI, and Google Gemini.",
    "- **Visual Step Functions Workflows**: Author multi-step onboarding drips, delays, conditions, and event-triggered sequences backed by durable AWS Step Functions.",
    "- **Scheduled Broadcasts**: Schedule one-off or segmented broadcasts with AWS EventBridge Scheduler and SES.",
    "- **Server-Paginated Subscriber Profiles & Deliverability Analytics**: Inspect subscriber timelines, tags, bounces, complaints, opens, and clicks in real time.",
    "- **Developer Interfaces**: `@mailshot/sdk` TypeScript SDK and `@mailshot/mcp` 25-tool Model Context Protocol server.",
    "",
    "## Full Context for LLMs",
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
