import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { InstallCommand } from "@/components/home/install-command";
import { StudioShowcase } from "@/components/home/studio-showcase";
import { AiStudioSection } from "@/components/home/ai-studio-section";
import { ArchitectureFlow } from "@/components/home/architecture-flow";
import { DeveloperSection } from "@/components/home/developer-section";
import { FaqSection } from "@/components/home/faq-section";
import { SiteFooter } from "@/components/home/site-footer";

export default function HomePage() {
  return (
    <main id="top" className="isolate bg-white text-zinc-900 antialiased">
      <section className="relative overflow-x-clip bg-white pt-16 pb-20 sm:pt-24 sm:pb-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-144 bg-[radial-gradient(ellipse_75%_45%_at_50%_-5%,rgba(37,99,235,0.07),transparent)]"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="mx-auto inline-flex items-center rounded-full bg-blue-50 px-3.5 py-1 text-sm font-medium text-blue-700 ring-1 ring-inset ring-blue-100 sm:text-xs">
              MIT Licensed — Open-source AWS email platform
            </p>

            <h1 className="mx-auto mt-6 max-w-[26ch] text-4xl font-semibold tracking-[-0.03em] text-balance text-zinc-900 sm:text-5xl lg:text-[3.5rem]/[1.06]">
              Email infrastructure and AI studio in your own AWS account.
            </h1>

            <p className="mx-auto mt-6 max-w-[54ch] text-base/7 text-pretty text-zinc-600 sm:text-lg/8">
              Design emails with AI and <span className="tabular-nums">56</span> React Email blocks,
              automate workflows on Step Functions, schedule broadcasts, and inspect every
              subscriber — without monthly per-contact SaaS fees.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <InstallCommand command="npx create-mailshot" variant="primary" />

              <Link
                href="/docs"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-zinc-100 py-2.5 pr-3 pl-4 text-sm font-medium text-zinc-900 hover:bg-zinc-200/80 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-transform duration-150 ease-out"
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
                GitHub
              </a>
            </div>
          </div>

          <div className="mt-14 sm:mt-16">
            <div className="[--padding:--spacing(1.5)] [--radius:var(--radius-2xl)] sm:[--padding:--spacing(2)] sm:[--radius:var(--radius-3xl)] rounded-(--radius) bg-white p-(--padding) shadow-[0_24px_60px_-20px_rgba(15,23,42,0.14),0_2px_8px_rgba(0,0,0,0.04)] ring-1 ring-black/8">
              <div className="overflow-hidden rounded-[calc(var(--radius)-var(--padding))] bg-zinc-50 outline-1 -outline-offset-1 outline-black/6">
                <Image
                  src="/screenshots/studio-email.png"
                  alt="Mailshot AI Email Design Studio showing conversational email authoring and live responsive preview"
                  width={1440}
                  height={900}
                  priority
                  sizes="(max-width: 1152px) 100vw, 1120px"
                  className="h-auto w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <StudioShowcase />
      <AiStudioSection />
      <ArchitectureFlow />
      <DeveloperSection />
      <FaqSection />
      <SiteFooter />
    </main>
  );
}
