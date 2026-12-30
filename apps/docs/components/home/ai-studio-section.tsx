import Image from "next/image";

const AI_PROVIDERS = [
  {
    name: "Anthropic Direct",
    detail: "Claude Sonnet and Haiku",
  },
  {
    name: "AWS Bedrock",
    detail: "IAM credentials inside your AWS account",
  },
  {
    name: "OpenAI",
    detail: "GPT-4.1 and GPT-5",
  },
  {
    name: "Google Gemini",
    detail: "Gemini 2.5 Pro and Flash",
  },
  {
    name: "OpenAI-Compatible",
    detail: "Vercel AI Gateway, OpenRouter, Ollama",
  },
] as const;

export function AiStudioSection() {
  return (
    <section id="ai-providers" className="border-t border-zinc-950/6 bg-[#f8f9fb] py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <h2 className="max-w-[26ch] text-3xl font-semibold tracking-tight text-balance text-zinc-900 sm:text-4xl">
              Generate structured emails with any AI provider.
            </h2>
            <p className="mt-4 max-w-[48ch] text-base/7 text-pretty text-zinc-600">
              Mailshot pairs <span className="font-medium text-zinc-900">assistant-ui</span> with{" "}
              <span className="font-medium text-zinc-900">@json-render/react-email</span>. You get{" "}
              <span className="tabular-nums">56</span> validated React Email blocks,{" "}
              <span className="tabular-nums">6</span> starter presets, automatic plain-text
              fallback, and preserved LiquidJS{" "}
              <span className="font-medium text-zinc-900">{"{{ firstName }}"}</span> variables.
            </p>
            <p className="mt-3 max-w-[48ch] text-base/7 text-pretty text-zinc-600">
              A clean Ports and Adapters layer in{" "}
              <span className="font-medium text-zinc-900">@mailshot/ai</span> lets you swap
              providers or keep inference inside AWS with Bedrock.
            </p>

            <ul role="list" className="mt-7 grid gap-2.5 sm:grid-cols-2">
              {AI_PROVIDERS.map((provider, index) => (
                <li
                  key={provider.name}
                  className={
                    index === AI_PROVIDERS.length - 1
                      ? "rounded-xl bg-white px-3.5 py-2.5 ring-1 ring-black/6 sm:col-span-2"
                      : "rounded-xl bg-white px-3.5 py-2.5 ring-1 ring-black/6"
                  }
                >
                  <p className="text-sm font-medium text-zinc-900">{provider.name}</p>
                  <p className="mt-0.5 text-sm text-zinc-500">{provider.detail}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7">
            <div className="[--padding:--spacing(1.5)] [--radius:var(--radius-2xl)] sm:[--padding:--spacing(2)] sm:[--radius:var(--radius-3xl)] rounded-(--radius) bg-white p-(--padding) shadow-[0_18px_50px_-20px_rgba(15,23,42,0.12),0_2px_8px_rgba(0,0,0,0.04)] ring-1 ring-black/8">
              <div className="overflow-hidden rounded-[calc(var(--radius)-var(--padding))] bg-zinc-50 outline-1 -outline-offset-1 outline-black/6">
                <Image
                  src="/screenshots/studio-ai-adapters.png"
                  alt="Mailshot Studio AI provider adapter settings showing Anthropic Direct, AWS Bedrock, OpenAI, Google Gemini, and OpenAI-Compatible Gateway"
                  width={1440}
                  height={900}
                  sizes="(max-width: 1024px) 100vw, 660px"
                  className="h-auto w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
