# Repository Guidelines

## Project Structure & Module Organization
This repository is a Next.js 16 App Router project using TypeScript and Tailwind CSS v4.

- `src/app/`: application routes, layouts, and global styles.
- `public/`: static files served from `/` (for example, `/next.svg`).
- Config files at the root: `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`.
- Build output: `.next/` (generated; do not edit manually).

Keep new app code under `src/` and follow App Router file names (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`).

## Build, Test, and Development Commands
- `npm run dev`: starts local dev server on `http://localhost:3000` with Turbopack.
- `npm run build`: creates a production build.
- `npm run start`: serves the production build locally.
- `npm run lint`: runs ESLint with Next.js core-web-vitals and TypeScript rules.

Example workflow:
```bash
npm run lint
npm run build
```

## Coding Style & Naming Conventions
- Language: TypeScript (`strict` mode enabled).
- Indentation: 2 spaces; keep JSX readable with one prop per line when long.
- Imports: prefer the alias `@/*` for `src/*` paths (for example, `@/app/...`).
- Components: PascalCase export names; route files must use Next.js conventions (`page.tsx`, etc.).
- Styling: Tailwind utility classes in JSX; global CSS in `src/app/globals.css`.

## Testing Guidelines
No test runner is configured yet. Until one is added:
- Treat `npm run lint` and `npm run build` as required pre-PR checks.
- For new tests, place them near the feature (for example, `src/app/home.test.tsx`) and use `*.test.ts` / `*.test.tsx` naming.
- Prefer React Testing Library + Vitest/Jest if introducing a test stack.

## Commit & Pull Request Guidelines
Current history is minimal (`Initial commit from Create Next App`) and uses short, descriptive commit subjects. Continue with concise, imperative summaries, for example:
- `Add lead capture form validation`
- `Refactor hero section layout`

PRs should include:
- What changed and why.
- Any linked issue/ticket.
- Screenshots or short video for UI updates.
- Verification steps (commands run and outcomes).

# BOTS - Bolt-On Taskmaster System (Codex)

Use BOTS for queued multi-worker execution inside Codex sessions.

## Shortcodes

- `w:> <task>` queue work
- `n:> <topic>` set next frame

## Codex Workflow

Codex does not use Claude hook events, so trigger BOTS via CLI:

```bash
npm run tm queue "w:> <task text>"
npm run tm orchestrate
npm run tm status
```

If `orchestrate` returns worker spawn payloads, execute those worker prompts as parallel Codex subtasks and write handoffs to `.ai/handoff/*.json`.

## Core Commands

- `npm run tm status` active jobs
- `npm run tm jobs` all jobs
- `npm run tm approve <job-id>` approve checkpoint
- `npm run tm reject <job-id>` reject checkpoint
- `npm run tm mode [subagent|team]` execution mode
