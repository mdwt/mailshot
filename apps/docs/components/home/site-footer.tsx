import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { InstallCommand } from "./install-command";
import { MailshotLogo } from "@/components/brand-mark";

const FOOTER_LINKS = [
  { label: "Docs", href: "/docs", external: false },
  { label: "Quickstart", href: "/docs/quickstart", external: false },
  { label: "Studio", href: "#studio", external: false },
  { label: "GitHub", href: "https://github.com/mdwt/mailshot", external: true },
  { label: "npm", href: "https://www.npmjs.com/org/mailshot", external: true },
  { label: "llms.txt", href: "/llms.txt", external: false },
] as const;

export function SiteFooter() {
  return (
    <>
      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#f6f7f9] px-6 py-14 text-center ring-1 ring-black/6 sm:px-12 sm:py-20">
            <h2 className="mx-auto max-w-[24ch] text-3xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-4xl">
              Start in two minutes.
            </h2>
            <p className="mx-auto mt-4 max-w-[48ch] text-base/7 text-pretty text-zinc-600">
              Scaffold a TypeScript workspace, open Mailshot Studio locally, and deploy your first
              sequence straight to your AWS account.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <InstallCommand command="npx create-mailshot my-app" variant="primary" />
              <InstallCommand command="pnpm studio" variant="secondary" />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/docs"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-zinc-200/70 py-2.5 pr-3 pl-4 text-sm font-medium text-zinc-900 hover:bg-zinc-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-transform duration-150 ease-out"
              >
                Read the docs
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
              <a
                href="https://github.com/mdwt/mailshot"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                View on GitHub
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-950/6 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="#top"
              aria-label="Mailshot home"
              className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <MailshotLogo size={24} showWordmark={true} />
            </Link>
            <p className="border-l border-zinc-950/10 pl-4 text-sm text-zinc-500">MIT License</p>
          </div>

          <nav aria-label="Footer navigation">
            <ul role="list" className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {FOOTER_LINKS.map((link) => (
                <li key={link.label}>
                  {link.external ? (
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex py-1 text-sm font-normal text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      href={link.href}
                      className="inline-flex py-1 text-sm font-normal text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    </>
  );
}
