# Contributing

Thanks for contributing to Mailshot.

## Setup

Install Node.js 22 or newer and pnpm, then clone and build the monorepo:

```bash
git clone git@github.com:mdwt/mailshot.git
cd mailshot
pnpm install
pnpm -r build
```

## Development workflow

Run workspace checks from the repository root:

```bash
pnpm -r build          # Build all packages (shared must build first)
pnpm -r test           # Run tests (vitest)
pnpm -r typecheck      # Typecheck all packages
pnpm lint              # Run ESLint
pnpm format            # Format with Prettier
```

Target a single package with `--filter`:

```bash
pnpm --filter @mailshot/handlers test
pnpm --filter @mailshot/mcp build
```

## Make changes

1. Fork the repository and create a branch from `main`.
2. Make your edits and add tests for behavioral changes.
3. Run `pnpm -r build && pnpm -r test && pnpm lint` to verify your changes.
4. Add a [changeset](#changesets) if your change affects publishable package behavior.
5. Open a pull request against `main`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/) for every commit message. Commitlint enforces this format on the `commit-msg` hook.

```
feat: add rate limit headers to SES sender
fix: correct DynamoDB key format for events table
docs: update deployment guide
refactor: simplify template renderer caching
test: add bounce handler edge cases
chore: update dependencies
```

Lint-staged runs ESLint and Prettier on staged files before each commit.

## Changesets

Mailshot uses [Changesets](https://github.com/changesets/changesets) for versioning. Add a changeset whenever your PR changes publishable package behavior (features, fixes, or refactors).

Create a file in `.changeset/` with a descriptive kebab-case name:

```markdown
---
"@mailshot/handlers": minor
---

Add rate limit headers to SES sender responses
```

List every changed package by its `package.json` name. Use `patch` for bug fixes, `minor` for new features, and `major` for breaking changes. Skip changesets for docs-only or CI changes.

## Project structure

| Package or app              | Purpose                                                                   |
| --------------------------- | ------------------------------------------------------------------------- |
| `packages/shared`           | Shared types and constants (build this package first)                     |
| `packages/sdk`              | Runtime client (`Mailshot`), plugin helper, and admin control plane       |
| `packages/email-components` | 56 React Email and `@json-render/react-email` blocks, themes, and presets |
| `packages/ai`               | Ports and adapters AI layer for Anthropic, Bedrock, OpenAI, and Gemini    |
| `packages/handlers`         | AWS Lambda functions and shared runtime modules                           |
| `packages/cdk`              | AWS CDK stack and constructs                                              |
| `packages/mcp`              | 25-tool MCP server for coding agents (`npx @mailshot/mcp`)                |
| `packages/skills`           | 8 canonical Claude Code skills synced to user projects on install         |
| `packages/create`           | CLI project generator (`npx create-mailshot my-app`)                      |
| `apps/studio`               | `@mailshot/studio` Next.js 16 dashboard and AI Email Design Studio        |
| `apps/docs`                 | Documentation and landing site (`mailshot.dev`, deployed on Vercel)       |

## Releases

Merging PRs with `.changeset/*.md` files into `main` causes `.github/workflows/release.yml` to open or update a `chore: version packages` Release PR. Merging that Release PR builds and publishes updated packages to npm through OIDC Trusted Publishing with cryptographic provenance (no static `NPM_TOKEN`). Read [CLAUDE.md](CLAUDE.md) for the full release and new-package bootstrap guide.

## Report issues

Open an issue on [GitHub](https://github.com/mdwt/mailshot/issues). Include steps to reproduce, expected and actual behavior, and your Node.js and pnpm versions.
