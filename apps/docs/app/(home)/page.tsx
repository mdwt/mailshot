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
      <section className="relative overflow-x-clip bg-white pt-10 pb-16 sm:pt-20 sm:pb-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="mx-auto max-w-[20ch] text-4xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-5xl lg:text-6xl">
              AI-native email marketing on AWS.
            </h1>

            <p className="mx-auto mt-5 max-w-[52ch] text-base/7 text-pretty text-zinc-600 sm:text-lg/8">
              Design emails with AI, build sequences, and send broadcasts from your coding agent or
              Mailshot Studio. Pay only AWS usage with no contact limits.
            </p>

            <div className="mx-auto mt-8 flex max-w-md flex-col items-stretch justify-center gap-3 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center">
              <InstallCommand command="npx create-mailshot my-app" variant="primary" />

              <div className="flex items-center justify-center gap-3">
                <Link
                  href="/docs"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-zinc-100 py-2.5 pr-3 pl-4 text-sm font-medium text-zinc-900 hover:bg-zinc-200/80 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 transition-transform duration-150 ease-out"
                >
                  Read the docs
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                </Link>

                <a
                  href="https://github.com/mdwt/mailshot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  GitHub
                </a>
              </div>
            </div>
          </div>

          <div className="mt-12 sm:mt-16">
            <div className="[--padding:--spacing(1.5)] [--radius:var(--radius-2xl)] sm:[--padding:--spacing(2)] sm:[--radius:var(--radius-3xl)] rounded-(--radius) bg-white p-(--padding) shadow-[0_24px_60px_-20px_rgba(15,23,42,0.12),0_2px_8px_rgba(0,0,0,0.04)] ring-1 ring-zinc-950/8">
              <div className="overflow-hidden rounded-[calc(var(--radius)-var(--padding))] bg-zinc-50 outline-1 -outline-offset-1 outline-zinc-950/6">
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
