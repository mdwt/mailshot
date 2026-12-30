import { Fragment } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, Cpu, Database, GitBranch, Mail, Radio, Server } from "lucide-react";

const PIPELINE_NODES = [
  {
    name: "Your App",
    role: "Emits typed events via SDK or webhook.",
    icon: Server,
  },
  {
    name: "EventBridge and Scheduler",
    role: "Routes triggers and scheduled broadcasts.",
    icon: Radio,
  },
  {
    name: "Step Functions and SQS",
    role: "Runs waits, branches, and batch queues.",
    icon: GitBranch,
  },
  {
    name: "Lambda Handlers",
    role: "Renders Liquid templates and enforces suppression.",
    icon: Cpu,
  },
  {
    name: "Amazon SES",
    role: "Sends mail and streams bounce and click events.",
    icon: Mail,
  },
  {
    name: "DynamoDB and S3",
    role: "Stores subscribers, history, and HTML templates.",
    icon: Database,
  },
] as const;

const COMPARISON_ROWS = [
  {
    feature: "Interface",
    mailshot: "Visual AI Studio, typed SDK, and 25 MCP tools",
    hosted: "Hosted dashboard with manual click-through builders",
  },
  {
    feature: "AI email design",
    mailshot: "56 React Email blocks with your choice of AI provider",
    hosted: "Locked to vendor editor and proprietary markup",
  },
  {
    feature: "Subscriber storage",
    mailshot: "Your own DynamoDB tables and S3 template bucket",
    hosted: "Stored on third-party vendor servers",
  },
  {
    feature: "Cost at 10,000 subscribers",
    mailshot: "About $12 per month in AWS usage, no per-contact fees",
    hosted: "$110 to $140 per month on recurring SaaS tiers",
    numeric: true,
  },
  {
    feature: "License and ownership",
    mailshot: "MIT license. Your repository, your AWS account.",
    hosted: "Closed source with export limits and lock-in",
  },
] as const;

export function ArchitectureFlow() {
  return (
    <section id="architecture" className="border-t border-zinc-950/6 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="max-w-[28ch] text-3xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-4xl">
              Runs entirely in your AWS account.
            </h2>
            <p className="mt-4 max-w-[56ch] text-base/7 text-pretty text-zinc-600">
              Every service is serverless and pay-per-use. Nothing idles between sends, and
              subscriber records never leave your AWS boundary.
            </p>
          </div>
          <Link
            href="/docs/architecture"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-blue-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Architecture docs
            <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </div>

        <div className="mt-10 rounded-3xl bg-[#f6f7f9] p-4 ring-1 ring-black/6 sm:p-6 lg:p-8">
          <ol
            role="list"
            className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:items-stretch lg:gap-4"
          >
            {PIPELINE_NODES.map((node, index) => {
              const Icon = node.icon;
              const isRowEndDesktop = index === 2 || index === 5;
              const isLast = index === PIPELINE_NODES.length - 1;

              return (
                <Fragment key={node.name}>
                  <li className="flex flex-col justify-between rounded-2xl bg-white p-5 ring-1 ring-black/6">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 ring-1 ring-inset ring-blue-600/12">
                      <Icon aria-hidden="true" className="size-4 shrink-0 stroke-blue-600" />
                    </div>
                    <div className="mt-4">
                      <h3 className="text-base font-semibold text-zinc-900">{node.name}</h3>
                      <p className="mt-1 text-base/6 text-pretty text-zinc-600 sm:text-sm/6">
                        {node.role}
                      </p>
                    </div>
                  </li>

                  {!isRowEndDesktop && (
                    <li aria-hidden="true" className="hidden items-center justify-center lg:flex">
                      <ArrowRight className="size-4 shrink-0 stroke-zinc-400" />
                    </li>
                  )}

                  {!isLast && (
                    <li
                      aria-hidden="true"
                      className="flex items-center justify-center py-0.5 lg:hidden"
                    >
                      <ArrowDown className="size-4 shrink-0 stroke-zinc-400" />
                    </li>
                  )}
                </Fragment>
              );
            })}
          </ol>
        </div>

        <div className="mt-16 sm:mt-20">
          <h3 className="max-w-[36ch] text-xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-2xl">
            Honest comparison against hosted email platforms.
          </h3>
          <p className="mt-2 max-w-[56ch] text-base/7 text-pretty text-zinc-600">
            Hosted tools are convenient when you want zero AWS setup. Mailshot is built for teams
            who want ownership and direct AWS pricing.
          </p>

          <div className="-mx-4 mt-8 overflow-x-auto sm:-mx-6 lg:-mx-8">
            <div className="inline-block min-w-full px-4 py-2 align-middle sm:px-6 lg:px-8">
              <table className="w-full min-w-160 border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-950/10">
                    <th
                      scope="col"
                      className="py-3 pr-6 text-sm font-medium whitespace-nowrap text-zinc-500"
                    >
                      Capability
                    </th>
                    <th
                      scope="col"
                      className="py-3 pr-6 text-sm font-medium whitespace-nowrap text-zinc-900"
                    >
                      Mailshot
                    </th>
                    <th
                      scope="col"
                      className="py-3 text-sm font-medium whitespace-nowrap text-zinc-500"
                    >
                      Hosted Email Platforms
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-950/6">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <th
                        scope="row"
                        className="py-4 pr-6 align-top text-base/6 font-medium text-zinc-900 sm:text-sm/6"
                      >
                        {row.feature}
                      </th>
                      <td
                        className={
                          "numeric" in row && row.numeric
                            ? "py-4 pr-6 align-top text-base/6 font-medium tabular-nums text-zinc-900 sm:text-sm/6"
                            : "py-4 pr-6 align-top text-base/6 text-zinc-900 sm:text-sm/6"
                        }
                      >
                        {row.mailshot}
                      </td>
                      <td
                        className={
                          "numeric" in row && row.numeric
                            ? "py-4 align-top text-base/6 tabular-nums text-zinc-500 sm:text-sm/6"
                            : "py-4 align-top text-base/6 text-zinc-500 sm:text-sm/6"
                        }
                      >
                        {row.hosted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
