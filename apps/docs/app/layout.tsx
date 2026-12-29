import "./global.css";
import { RootProvider } from "fumadocs-ui/provider/next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import type { ReactNode } from "react";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mailshot.dev";

const siteTitle = "Mailshot — AI-native email marketing on AWS";
const siteDescription =
  "AI-native email marketing on AWS. Design emails with AI, build Step Functions sequences, and send broadcasts from your coding agent via MCP or Mailshot Studio — near-free to run with no contact limits.";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    template: "%s | Mailshot",
    default: siteTitle,
  },
  description: siteDescription,
  applicationName: "Mailshot",
  keywords: [
    "Mailshot",
    "Mailshot Studio",
    "open source email infrastructure",
    "AI email design studio",
    "React Email",
    "AWS SES",
    "AWS Step Functions",
    "EventBridge Scheduler",
    "serverless email",
    "email sequences",
    "email broadcasts",
    "TypeScript email SDK",
    "MCP server",
    "AWS Bedrock",
    "DynamoDB",
    "AWS CDK",
  ],
  authors: [{ name: "Mailshot", url: baseUrl }],
  creator: "Mailshot",
  publisher: "Mailshot",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: baseUrl,
    siteName: "Mailshot",
    title: siteTitle,
    description: siteDescription,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: siteTitle,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: ["/og-image.png"],
  },
  alternates: {
    canonical: baseUrl,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${baseUrl}#website`,
      name: "Mailshot",
      url: baseUrl,
      description: siteDescription,
      publisher: { "@id": `${baseUrl}#organization` },
      inLanguage: "en-US",
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${baseUrl}/docs?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "Organization",
      "@id": `${baseUrl}#organization`,
      name: "Mailshot",
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/icon-512.png`,
        width: 512,
        height: 512,
      },
      sameAs: ["https://github.com/mdwt/mailshot"],
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${baseUrl}#app`,
      name: "Mailshot",
      url: baseUrl,
      description: siteDescription,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "macOS, Linux, Windows, Web",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      screenshot: `${baseUrl}/screenshots/studio-email.png`,
      softwareHelp: {
        "@type": "CreativeWork",
        url: `${baseUrl}/docs`,
      },
      author: { "@id": `${baseUrl}#organization` },
      featureList: [
        "AI Email Design Studio",
        "56 React Email components",
        "Anthropic, AWS Bedrock, OpenAI, and Gemini adapters",
        "Visual Step Functions workflows",
        "EventBridge Scheduler broadcasts",
        "Server-paginated Subscriber Profiles",
        "Deliverability Analytics",
        "TypeScript SDK and 25-tool MCP server",
      ],
    },
    {
      "@type": "SoftwareSourceCode",
      "@id": `${baseUrl}#software`,
      name: "Mailshot",
      description: siteDescription,
      url: baseUrl,
      codeRepository: "https://github.com/mdwt/mailshot",
      programmingLanguage: "TypeScript",
      license: "https://opensource.org/licenses/MIT",
      author: { "@id": `${baseUrl}#organization` },
    },
    {
      "@type": "FAQPage",
      "@id": `${baseUrl}#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "What is Mailshot?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Mailshot is an MIT-licensed, open-source serverless email platform that runs inside your own AWS account. It pairs AWS SES, Step Functions, EventBridge Scheduler, and DynamoDB with Mailshot Studio — a Next.js AI email design studio, visual workflow editor, subscriber manager, deliverability dashboard, TypeScript SDK, and 25-tool MCP server.",
          },
        },
        {
          "@type": "Question",
          name: "How does AI email generation work in Mailshot Studio?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Mailshot Studio uses a structured component catalog of 56 production-tested React Email blocks. When you prompt the AI designer, it streams valid TSX templates using your brand tokens and catalog blocks, compiles them live for desktop and mobile preview, and lets you inspect or edit the React Email source directly before sending.",
          },
        },
        {
          "@type": "Question",
          name: "What does it cost to run Mailshot on AWS?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Mailshot itself is free and MIT-licensed. You only pay standard AWS usage directly in your account: SES costs $0.10 per 1,000 emails, and DynamoDB on-demand, Lambda, Step Functions, and EventBridge Scheduler scale to zero when idle — typically a few dollars per month for tens of thousands of emails with zero per-seat or contact-tier markup.",
          },
        },
        {
          "@type": "Question",
          name: "Which AI providers are supported?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Mailshot Studio implements a clean Ports & Adapters AI layer with built-in adapters for Anthropic Claude, AWS Bedrock (keeping prompts inside your AWS account with IAM auth), OpenAI, and Google Gemini. You can switch providers or models from Settings without changing templates or workflows.",
          },
        },
        {
          "@type": "Question",
          name: "Can I run Mailshot Studio locally or deploy it to Vercel?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Mailshot Studio is a standard Next.js application that connects to your deployed AWS stack over IAM credentials. You can run it locally during development with a single command or deploy it to Vercel, AWS Amplify, or any Node.js container host behind your team's authentication.",
          },
        },
        {
          "@type": "Question",
          name: "How does Mailshot compare to hosted email SaaS platforms?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Unlike hosted email SaaS tools that charge escalating contact-tier fees and keep subscriber data on third-party servers, Mailshot gives you full ownership of your AWS SES reputation, DynamoDB subscriber data, and React Email codebase while still providing a visual AI studio, scheduled broadcasts, Step Functions sequences, analytics, and MCP automation.",
          },
        },
      ],
    },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} light`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col bg-white font-sans text-[#18181b] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <RootProvider
          theme={{
            enabled: false,
            defaultTheme: "light",
            enableSystem: false,
          }}
        >
          {children}
        </RootProvider>
        <Analytics />
      </body>
    </html>
  );
}
