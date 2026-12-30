"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ_ITEMS = [
  {
    id: "what-is-mailshot",
    question: "What is Mailshot and how does it differ from hosted email platforms?",
    answer:
      "Mailshot is an MIT-licensed, open-source email platform and AI studio that runs inside your own AWS account. Instead of charging per-contact SaaS fees or storing subscriber lists on vendor servers, Mailshot deploys Amazon SES, Step Functions, EventBridge, Lambda, DynamoDB, and S3 to your account. You pay AWS only for usage and keep ownership of your code and subscriber data.",
  },
  {
    id: "ai-email-studio",
    question: "How does the AI Email Design Studio work?",
    answer:
      "Mailshot Studio pairs a conversational AI composer with 56 validated email components and 6 starter presets. Describe an email or attach images and GIFs, and the studio streams a @json-render JSON spec rendered through @mailshot/email-components. It outputs email-safe HTML and plain-text fallbacks while preserving LiquidJS variables such as {{ firstName }}.",
  },
  {
    id: "ai-providers",
    question: "Which AI providers can I use?",
    answer:
      "Mailshot uses a Ports and Adapters layer in @mailshot/ai so you can switch model vendors at any time. Connect Anthropic Direct, AWS Bedrock with IAM credentials in your own AWS account, OpenAI, Google Gemini, or any OpenAI-compatible gateway such as Vercel AI Gateway, OpenRouter, or local Ollama.",
  },
  {
    id: "aws-cost",
    question: "How much does it cost to run on AWS?",
    answer:
      "Mailshot has no license fee or per-contact markup. At 10,000 subscribers running multi-step sequences and broadcasts, AWS costs across SES, Step Functions, DynamoDB, S3, and Lambda typically land around $12 per month, compared to $110 to $140 per month on hosted email SaaS plans. Nothing idles or bills when no emails are sending.",
  },
  {
    id: "local-or-vercel",
    question: "Can I run Mailshot Studio locally or deploy it to Vercel?",
    answer:
      "Yes to both. Run pnpm studio locally (bound to 127.0.0.1 by default) to design emails, inspect subscribers, and deploy CDK changes from your workstation. For shared team access, deploy @mailshot/studio in cloud mode to Vercel or any Node.js host with scoped AWS IAM credentials.",
  },
  {
    id: "claude-code-mcp",
    question: "Can I manage Mailshot through Claude Code and MCP?",
    answer:
      "Yes. Mailshot includes @mailshot/mcp with 25 typed MCP tools for subscribers, sequences, templates, broadcasts, suppression lists, and SES delivery metrics. Register it with claude mcp add mailshot -- npx @mailshot/mcp and switch freely between Mailshot Studio and Claude Code against the same AWS tables.",
  },
] as const;

export function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  function toggleItem(id: string) {
    setOpenId((current) => (current === id ? null : id));
  }

  return (
    <section id="faq" className="border-t border-zinc-950/6 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:sticky lg:top-24 lg:col-span-4">
            <h2 className="max-w-[20ch] text-3xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-4xl">
              Common questions.
            </h2>
            <p className="mt-4 max-w-[38ch] text-base/7 text-pretty text-zinc-600">
              How licensing, AWS billing, AI providers, and deployment work in practice.
            </p>
          </div>

          <div className="lg:col-span-8">
            <dl className="divide-y divide-zinc-950/8 border-y border-zinc-950/8">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openId === item.id;
                return (
                  <div key={item.id} className="py-5 first:pt-0 last:pb-0 sm:py-6">
                    <dt>
                      <button
                        type="button"
                        id={`faq-trigger-${item.id}`}
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${item.id}`}
                        onClick={() => toggleItem(item.id)}
                        className="group flex w-full cursor-pointer items-start justify-between gap-6 py-1 text-left text-base/7 font-medium text-zinc-900 hover:text-zinc-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          aria-hidden="true"
                          className={
                            isOpen
                              ? "mt-1.5 size-4 shrink-0 rotate-180 stroke-zinc-500 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:stroke-zinc-900"
                              : "mt-1.5 size-4 shrink-0 stroke-zinc-500 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:stroke-zinc-900"
                          }
                        />
                      </button>
                    </dt>
                    <dd
                      id={`faq-panel-${item.id}`}
                      role="region"
                      aria-labelledby={`faq-trigger-${item.id}`}
                      className={
                        isOpen
                          ? "grid grid-rows-[1fr] opacity-100 transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          : "grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      }
                    >
                      <div className="overflow-hidden">
                        <p className="pt-3 pr-10 text-base/7 text-pretty text-zinc-600">
                          {item.answer}
                        </p>
                      </div>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
