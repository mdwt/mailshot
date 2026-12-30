"use client";

import { useState, type KeyboardEvent } from "react";
import Image from "next/image";

interface StudioTab {
  id: string;
  label: string;
  src: string;
  alt: string;
  caption: string;
}

const STUDIO_TABS: readonly StudioTab[] = [
  {
    id: "ai-email",
    label: "AI Email Studio",
    src: "/screenshots/studio-email.png",
    alt: "Mailshot AI Email Studio with conversational assistant and live email preview",
    caption:
      "Chat with AI to design or edit templates, attach images or GIFs, and preview live Liquid personalization.",
  },
  {
    id: "components",
    label: "56 React Email blocks",
    src: "/screenshots/studio-components.png",
    alt: "Categorized library of 56 React Email blocks inside Mailshot Studio",
    caption:
      "Insert headers, heroes, bento grids, image galleries, video embeds, receipts, polls, and compliant footers.",
  },
  {
    id: "workflows",
    label: "Visual workflows",
    src: "/screenshots/studio-workflow.png",
    alt: "Visual AWS Step Functions workflow editor in Mailshot Studio",
    caption:
      "Build event-triggered sequences with delays, conditional branches, and per-step delivery metrics on Step Functions.",
  },
  {
    id: "subscribers",
    label: "Subscriber profiles",
    src: "/screenshots/studio-subscriber.png",
    alt: "Subscriber profile view showing attributes, tags, and send history",
    caption:
      "Server-paginated search with custom attributes, tags, active workflow enrollments, and full send history.",
  },
  {
    id: "analytics",
    label: "Analytics",
    src: "/screenshots/studio-analytics.png",
    alt: "Mailshot analytics dashboard with engagement charts and delivery funnels",
    caption:
      "Track deliveries, opens, clicks, A/B template funnels, and SES deliverability health in real time.",
  },
  {
    id: "overview",
    label: "Overview",
    src: "/screenshots/studio-dashboard.png",
    alt: "Mailshot Studio overview dashboard with delivery trend and SES quota",
    caption:
      "Monitor 30-day delivery volume, SES send quota, CloudFormation stack status, and navigate via ⌘K.",
  },
];

export function StudioShowcase() {
  const [activeId, setActiveId] = useState<string>(STUDIO_TABS[1].id);

  const activeTab = STUDIO_TABS.find((tab) => tab.id === activeId) ?? STUDIO_TABS[0];

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % STUDIO_TABS.length
        : (index - 1 + STUDIO_TABS.length) % STUDIO_TABS.length;
    setActiveId(STUDIO_TABS[nextIndex].id);
  }

  return (
    <section id="studio" className="border-t border-zinc-950/6 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div>
          <h2 className="max-w-[30ch] text-3xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-4xl">
            One Studio for design, workflows, and delivery.
          </h2>
          <p className="mt-4 max-w-[56ch] text-base/7 text-pretty text-zinc-600">
            Run Mailshot Studio locally with a single command or deploy it for your team. Every view
            reads and writes directly against your own AWS resources.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Mailshot Studio views"
          className="-mx-4 mt-8 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        >
          {STUDIO_TABS.map((tab, index) => {
            const isActive = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                id={`studio-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`studio-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveId(tab.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={
                  isActive
                    ? "shrink-0 cursor-pointer rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium whitespace-nowrap text-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 transition-transform duration-150 ease-out"
                    : "shrink-0 cursor-pointer rounded-full bg-zinc-100 px-4 py-2 text-sm font-medium whitespace-nowrap text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 transition-transform duration-150 ease-out"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          id={`studio-panel-${activeTab.id}`}
          role="tabpanel"
          aria-labelledby={`studio-tab-${activeTab.id}`}
          className="mt-6"
        >
          <div className="[--padding:--spacing(1.5)] [--radius:var(--radius-2xl)] sm:[--padding:--spacing(2)] sm:[--radius:var(--radius-3xl)] rounded-(--radius) bg-white p-(--padding) shadow-[0_18px_50px_-20px_rgba(15,23,42,0.12),0_2px_8px_rgba(0,0,0,0.04)] ring-1 ring-zinc-950/8">
            <div className="relative aspect-16/10 w-full overflow-hidden rounded-[calc(var(--radius)-var(--padding))] bg-zinc-50 outline-1 -outline-offset-1 outline-zinc-950/6">
              {STUDIO_TABS.map((tab) => {
                const isCurrent = tab.id === activeTab.id;
                return (
                  <div
                    key={tab.id}
                    aria-hidden={!isCurrent}
                    className={
                      isCurrent
                        ? "absolute inset-0 opacity-100 transition-opacity duration-200 ease-out"
                        : "pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 ease-out"
                    }
                  >
                    <Image
                      src={tab.src}
                      alt={isCurrent ? tab.alt : ""}
                      width={1440}
                      height={900}
                      sizes="(max-width: 1152px) 100vw, 1120px"
                      className="size-full object-cover object-top"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <p className="max-w-[60ch] text-base/7 text-pretty text-zinc-600 sm:text-sm/6">
              {activeTab.caption}
            </p>
            <p className="shrink-0 text-sm font-medium tabular-nums text-zinc-400">
              {STUDIO_TABS.findIndex((t) => t.id === activeTab.id) + 1} / {STUDIO_TABS.length}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
