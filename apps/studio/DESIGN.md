# Mailshot Studio Design System (`DESIGN.md`)

Mailshot Studio follows the `ui.sh` design guidelines and Emil Kowalski's interface craft principles.

## 1. Visual Tone & Palette

- **Neutral-first editorial canvas:** Light (`oklch(0.992 0.002 255)`) and Dark (`oklch(0.155 0.004 255)`) with crisp cool-neutral surfaces.
- **Primary interactive ink:** Monochrome high-contrast ink (`--primary: oklch(0.205 0.005 255)` light / `oklch(0.955 0.003 255)` dark) for primary CTAs and brand mark. Calm, authoritative, zero glare.
- **Accent:** Clean calibrated Mailshot blue (`--accent: oklch(0.54 0.145 255)` light / `oklch(0.71 0.14 250)` dark) reserved strictly for focus rings, active indicators, links, and primary chart series.
- **Semantic statuses:** Muted OKLCH emerald (`--success`), amber (`--warning`), and red (`--danger`) with low-saturation soft tints.

## 2. Anti-AI-Tell & Clean Hierarchy Rules

- **No wordy subheadings:** Clear headings stand on their own. Optional extra guidance lives inside a quiet `<InfoTooltip />`, never as redundant sub-copy beneath page headers or sidebar tabs.
- **No uppercase eyebrows or kickers.** Sentence-case headings only.
- **No middle-dot (`·`) separators.** Use whitespace, flex gaps, or em-dashes where needed.
- **Monospace strictly for code:** `font-mono` is reserved for code editors, JSON/HTML previews, terminal logs, and `<kbd>` shortcuts — never for email addresses, IDs, or metrics (use `tabular-nums` in `font-sans`).
- **Varied, calm surfaces:** Prefer hairline-divided lists directly on the page canvas, borderless recessed wells (`bg-surface-sunken`), and hairline pipeline strips over repetitive rounded bordered cards.

## 3. Controls, Tables & Motion

- **Slim, compact controls:** Inputs & selects `h-8` (32px), buttons `sm` (`h-7`, 28px) and `md` (`h-[34px]`, 34px). Secondary buttons use soft borderless fills (`bg-surface-sunken hover:bg-surface-hover`).
- **Server-driven TanStack Tables (`DataTable`):** All pagination, sorting, and filtering run server-side — zero bulk client data dumps. Tables sit directly on the page canvas with horizontal hairlines only.
- **Command Palette (`⌘K`) & Shortcuts:** Zero open/close animation on keyboard-initiated palette for instant responsiveness. Includes live server-side subscriber search.
- **Busy & Error States:** Skeleton loaders on initial loads, subtle progress bar on page transitions, `loading` spinner on every async button, Sonner lifecycle toasts, and plain-English friendly error messages via `lib/errors.ts`.
