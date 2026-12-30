"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

type CodeTabId = "sequence" | "sdk" | "mcp";

interface CodeTab {
  id: CodeTabId;
  label: string;
  filename: string;
  content: ReactNode;
}

const PACKAGES = [
  {
    name: "@mailshot/studio",
    description:
      "Visual AI email designer, workflow canvas, subscriber explorer, and analytics UI.",
  },
  {
    name: "@mailshot/email-components",
    description: "56 validated React Email blocks, 6 starter presets, and plain-text compiler.",
  },
  {
    name: "@mailshot/ai",
    description:
      "Ports and Adapters AI layer for Anthropic, Bedrock, OpenAI, Gemini, and gateways.",
  },
  {
    name: "@mailshot/sdk",
    description:
      "Lightweight backend client for emitting events, tagging subscribers, and sending broadcasts.",
  },
  {
    name: "@mailshot/cdk",
    description: "AWS CDK constructs for SES, EventBridge, Step Functions, DynamoDB, and S3.",
  },
  {
    name: "@mailshot/handlers",
    description: "Serverless Lambda handlers for rendering, bounce suppression, and engagement.",
  },
  {
    name: "@mailshot/mcp",
    description:
      "25 typed MCP tools for managing sequences, templates, and subscribers in Claude Code.",
  },
  {
    name: "create-mailshot",
    description: "Interactive CLI scaffolder to initialize a project and wire AWS in minutes.",
  },
] as const;

const CODE_TABS: readonly CodeTab[] = [
  {
    id: "sequence",
    label: "Sequence",
    filename: "sequences/welcome/sequence.config.ts",
    content: (
      <>
        <span className="text-zinc-500">
          {'import type { SequenceDefinition } from "@mailshot/shared";\n\n'}
        </span>
        <span className="font-medium text-zinc-900">export default</span>
        {" {\n  id: "}
        <span className="text-emerald-700">{'"welcome"'}</span>
        {",\n  sender: {\n    fromEmail: "}
        <span className="text-emerald-700">{'"hello@acme.dev"'}</span>
        {",\n    fromName: "}
        <span className="text-emerald-700">{'"Acme"'}</span>
        {",\n  },\n  trigger: {\n    detailType: "}
        <span className="text-emerald-700">{'"customer.created"'}</span>
        {",\n    subscriberMapping: {\n      email: "}
        <span className="text-emerald-700">{'"$.detail.email"'}</span>
        {",\n      firstName: "}
        <span className="text-emerald-700">{'"$.detail.firstName"'}</span>
        {",\n    },\n  },\n  timeoutMinutes: "}
        <span className="font-medium text-zinc-900">43200</span>
        {",\n  steps: [\n    {\n      type: "}
        <span className="text-emerald-700">{'"send"'}</span>
        {",\n      templateKey: "}
        <span className="text-emerald-700">{'"welcome/hello"'}</span>
        {",\n      subject: "}
        <span className="text-emerald-700">{'"Welcome aboard, {{ firstName }}"'}</span>
        {",\n    },\n    { type: "}
        <span className="text-emerald-700">{'"wait"'}</span>
        {", days: "}
        <span className="font-medium text-zinc-900">2</span>
        {" },\n    {\n      type: "}
        <span className="text-emerald-700">{'"choice"'}</span>
        {",\n      field: "}
        <span className="text-emerald-700">{'"$.subscriber.attributes.plan"'}</span>
        {",\n      branches: [\n        {\n          value: "}
        <span className="text-emerald-700">{'"pro"'}</span>
        {",\n          steps: [{\n            type: "}
        <span className="text-emerald-700">{'"send"'}</span>
        {", templateKey: "}
        <span className="text-emerald-700">{'"welcome/pro-tips"'}</span>
        {", subject: "}
        <span className="text-emerald-700">{'"Pro tips for {{ firstName }}"'}</span>
        {",\n          }],\n        },\n        {\n          value: "}
        <span className="text-emerald-700">{'"free"'}</span>
        {",\n          steps: [{\n            type: "}
        <span className="text-emerald-700">{'"send"'}</span>
        {", templateKey: "}
        <span className="text-emerald-700">{'"welcome/quickstart"'}</span>
        {", subject: "}
        <span className="text-emerald-700">{'"Quickstart guide"'}</span>
        {",\n          }],\n        },\n      ],\n    },\n  ],\n} "}
        <span className="font-medium text-zinc-900">satisfies</span>
        {" SequenceDefinition;"}
      </>
    ),
  },
  {
    id: "sdk",
    label: "@mailshot/sdk",
    filename: "src/billing/on-signup.ts",
    content: (
      <>
        <span className="text-zinc-500">{'import { Mailshot } from "@mailshot/sdk";\n\n'}</span>
        <span className="font-medium text-zinc-900">const</span>
        {" mailshot = "}
        <span className="font-medium text-zinc-900">new</span>
        {" Mailshot({\n  eventBusName: "}
        <span className="text-emerald-700">{'"mailshot-events"'}</span>
        {",\n  tagsFnName: "}
        <span className="text-emerald-700">{'"mailshot-tags"'}</span>
        {",\n  broadcastFnName: "}
        <span className="text-emerald-700">{'"mailshot-broadcast"'}</span>
        {",\n  region: "}
        <span className="text-emerald-700">{'"us-east-1"'}</span>
        {",\n});\n\n"}
        <span className="text-zinc-500">
          {"// Enroll subscriber and trigger welcome workflow\n"}
        </span>
        <span className="font-medium text-zinc-900">await</span>
        {" mailshot.emit("}
        <span className="text-emerald-700">{'"customer.created"'}</span>
        {", {\n  email: "}
        <span className="text-emerald-700">{'"alex@acme.dev"'}</span>
        {",\n  firstName: "}
        <span className="text-emerald-700">{'"Alex"'}</span>
        {",\n  plan: "}
        <span className="text-emerald-700">{'"pro"'}</span>
        {",\n});\n\n"}
        <span className="text-zinc-500">{"// Tag subscriber for targeted broadcasts\n"}</span>
        <span className="font-medium text-zinc-900">await</span>
        {" mailshot.tags("}
        <span className="text-emerald-700">{'"alex@acme.dev"'}</span>
        {", "}
        <span className="text-emerald-700">{'"add"'}</span>
        {", ["}
        <span className="text-emerald-700">{'"beta-users"'}</span>
        {"]);"}
      </>
    ),
  },
  {
    id: "mcp",
    label: "MCP",
    filename: "terminal + Claude Code",
    content: (
      <>
        <span className="text-zinc-500">
          {"# Register the Mailshot MCP server with Claude Code\n"}
        </span>
        {"claude mcp add mailshot -- npx @mailshot/mcp\n\n"}
        <span className="text-zinc-500">
          {"# 25 typed tools exposed directly to your coding agent\n"}
        </span>
        <span className="font-medium text-zinc-900">list_sequences</span>
        {"          Inspect deployed Step Functions and active runs\n"}
        <span className="font-medium text-zinc-900">preview_template</span>
        {"        Render Liquid HTML against a live subscriber\n"}
        <span className="font-medium text-zinc-900">get_template_events</span>
        {"     Compare open and click rates on A/B variants\n"}
        <span className="font-medium text-zinc-900">send_broadcast</span>
        {"          Send or dry-run a filtered tag campaign\n"}
        <span className="font-medium text-zinc-900">get_delivery_stats</span>
        {"      Check SES bounce and complaint health\n"}
        <span className="font-medium text-zinc-900">list_suppressed</span>
        {"         Audit bounce and complaint suppressions"}
      </>
    ),
  },
];

export function DeveloperSection() {
  const [activeTabId, setActiveTabId] = useState<CodeTabId>("sequence");
  const activeTab = CODE_TABS.find((tab) => tab.id === activeTabId) ?? CODE_TABS[0];

  return (
    <section id="developers" className="border-t border-zinc-950/6 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div>
          <h2 className="max-w-[30ch] text-3xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-4xl">
            Edit sequences in TypeScript or Mailshot Studio.
          </h2>
          <p className="mt-4 max-w-[56ch] text-base/7 text-pretty text-zinc-600">
            Every workflow, template, and AWS construct is plain TypeScript in your repository. Use
            Mailshot Studio visually, edit configs in Git, or operate through MCP.
          </p>
        </div>

        <div className="mt-10 grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-7">
            <div className="overflow-hidden rounded-2xl bg-zinc-50/60 ring-1 ring-zinc-950/8">
              <div className="flex items-center justify-between gap-3 border-b border-zinc-950/8 bg-white px-3 py-2.5 sm:px-4">
                <div
                  role="tablist"
                  aria-label="Mailshot code examples"
                  className="flex min-w-0 items-center gap-1 overflow-x-auto"
                >
                  {CODE_TABS.map((tab) => {
                    const isActive = tab.id === activeTab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`code-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-controls={`code-panel-${tab.id}`}
                        onClick={() => setActiveTabId(tab.id)}
                        className={
                          isActive
                            ? "shrink-0 cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium whitespace-nowrap text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                            : "shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap text-zinc-500 hover:bg-zinc-950/4 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                        }
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <p className="hidden shrink-0 text-sm text-zinc-500 sm:block">
                  {activeTab.filename}
                </p>
              </div>

              <div
                id={`code-panel-${activeTab.id}`}
                role="tabpanel"
                aria-labelledby={`code-tab-${activeTab.id}`}
              >
                <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem]/6 text-zinc-800 sm:p-6">
                  <code>{activeTab.content}</code>
                </pre>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-5">
              <Link
                href="/docs/sequences"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-900 hover:text-zinc-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                Sequence reference
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
              <Link
                href="/docs/mcp-server"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                MCP tool catalog
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <h3 className="text-base font-semibold text-zinc-900">Modular open-source packages</h3>
            <p className="mt-1.5 text-base/6 text-pretty text-zinc-600 sm:text-sm/6">
              Install the full workspace or adopt individual packages in an existing CDK stack.
            </p>

            <dl className="mt-6 divide-y divide-zinc-950/8 border-y border-zinc-950/8">
              {PACKAGES.map((pkg) => (
                <div key={pkg.name} className="py-3.5">
                  <dt className="text-base font-medium text-zinc-900 sm:text-sm">{pkg.name}</dt>
                  <dd className="mt-0.5 text-base/6 text-pretty text-zinc-600 sm:text-sm/6">
                    {pkg.description}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
