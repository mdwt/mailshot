# Mailshot Studio Design System

Concise specification for `@mailshot/studio`. All components consume semantic tokens defined in `src/app/globals.css` — never scatter raw hex literals or component-level `dark:` color hacks.

## Brand & Color Roles (OKLCH)

Derived from Mailshot's postal orange (`#ff8c37`, hue ~45°), paired with warm-tinted neutrals (never `gray`/`slate`, never indigo).

| Role                             | Light (`:root`)                                 | Dark (`.dark`)                                  | Purpose                                         |
| -------------------------------- | ----------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| `surface-page`                   | `oklch(1 0 0)`                                  | `oklch(0.145 0.004 55)`                         | Primary canvas; content sits directly here      |
| `surface-raised`                 | `oklch(1 0 0)`                                  | `oklch(0.185 0.005 55)`                         | Dialogs, popovers, interactive cards            |
| `surface-sunken`                 | `oklch(0.978 0.002 60)`                         | `oklch(0.125 0.004 55)`                         | Recessed wells, sidebar, code strips            |
| `surface-hover`                  | `oklch(0.962 0.003 60)`                         | `oklch(0.225 0.006 55)`                         | Hover fills for nav and ghost controls          |
| `content-primary`                | `oklch(0.165 0.004 55)`                         | `oklch(0.96 0.003 55)`                          | Headings, primary copy, active nav              |
| `content-secondary`              | `oklch(0.44 0.006 55)`                          | `oklch(0.73 0.005 55)`                          | Supporting text, descriptions, inactive nav     |
| `content-tertiary`               | `oklch(0.55 0.006 55)`                          | `oklch(0.60 0.005 55)`                          | Timestamps, table headers, hints (≥4.5:1)       |
| `border-subtle`                  | `oklch(0 0 0 / 0.08)`                           | `oklch(1 0 0 / 0.10)`                           | Alpha dividers, table rules, wells              |
| `border-strong`                  | `oklch(0 0 0 / 0.16)`                           | `oklch(1 0 0 / 0.18)`                           | Form control edges, hover borders               |
| `accent`                         | `oklch(0.55 0.16 42)`                           | `oklch(0.72 0.17 48)`                           | Primary CTA, focus rings, active accents        |
| `accent-hover`                   | `color-mix(in oklch, var(--accent) 88%, black)` | `color-mix(in oklch, var(--accent) 90%, white)` | Derived hover state                             |
| `accent-soft`                    | `oklch(0.955 0.032 48)`                         | `oklch(0.235 0.055 46)`                         | Subtle accent badges/tints                      |
| `accent-foreground`              | `oklch(0.99 0 0)`                               | `oklch(0.14 0.01 45)`                           | Ink on solid `accent` fills (≥4.5:1)            |
| `success` / `warning` / `danger` | Calibrated OKLCH AA pairs                       | Calibrated OKLCH AA pairs                       | Delivery, bounce, complaint, destructive states |

## Typography

- **Families:** `Geist` (`--font-geist-sans`) for UI + `Geist Mono` (`--font-geist-mono`) for code, JSONPath, Liquid variables, ARNs, and IDs.
- **Rules:** `antialiased` at root, `font-synthesis: none`, `tabular-nums` on every metric/table number, `text-balance` on headings, `text-pretty` on descriptions, `font-semibold` or `font-medium` on headings (never `font-bold`), sentence case everywhere, real `…` ellipsis (never `...`).
- **Mobile floors:** Body copy ≥16px on mobile (`text-base sm:text-sm`); inputs always ≥16px on coarse pointers (`text-base pointer-fine:text-sm`).

## Surfaces & Depth

- **Hierarchy:** Whitespace first → subtle alpha dividers → recessed wells (`bg-surface-sunken`) → raised surfaces only for interactive/overlay elements.
- **Shadows vs borders:** Elevated surfaces use `--shadow-raised` / `--shadow-overlay` (layered 3-stop translucent shadows in light mode, collapsing to a 1px white-alpha ring in dark mode — zero drop shadows in dark mode). Separation lines and form inputs keep real borders.
- **Nested radii:** Always derive inner radius via `calc(var(--radius) - var(--padding))`.
- **KPIs (`StatStrip`):** Divider-separated horizontal strip, container-queried (`@container`), `truncate` labels, `tabular-nums` values, **zero icons**.
- **Tables:** Directly on `surface-page`, sentence-case `whitespace-nowrap` headers, horizontal row rules only, responsive two-div scroll wrapper.

## Controls & Motion

- **Button heights:** Strictly 2 heights — `sm` (`h-[30px]`) and `md` (`h-9` / `36px`). One `primary` button per view/dialog; destructive actions default to muted/secondary style unless inside a confirm-delete dialog.
- **Asymmetric icon padding:** Icon side equals vertical padding (`pl-2 pr-3` left icon, `pl-3 pr-2` right icon).
- **Press & focus:** `:active { transform: scale(0.97) }` over `150ms var(--ease-out)`. Custom `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent` on buttons (`-outline-offset-1` on inputs). Icon buttons include a 48×48px invisible touch hit target on coarse pointers.
- **Motion:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, durations `125–220ms` (<300ms for UI), never `transition: all`, never `scale(0)` (start at `scale(0.96)` + `opacity: 0`), origin-aware popovers/selects, centered modals, instant subsequent tooltips via shared `TooltipProvider` (`delayDuration={500}`, `skipDelayDuration={300}`), `disableTransitionOnChange` on `ThemeProvider`, full `prefers-reduced-motion` support.
- **Notifications & copy:** Sonner toasts (`4000ms` informational, `6000ms` with action). Zero emojis or ✨ sparkles anywhere.
