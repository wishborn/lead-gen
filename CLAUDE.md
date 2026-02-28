# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

B2B Lead Gen — a lightweight CRM for field sales teams. Sales reps interact with an agentic chat interface to process contact records extracted from uploaded files (CSV, Excel, vCard, etc.). Leads are qualified through in-person visits, so the app provides map-based route optimization and area canvassing tools.

### Core Capabilities

1. **Agentic Chat Interface** — Conversational UI powered by the Anthropic Agent SDK. Reps upload files, and the agent extracts, deduplicates, and enriches lead records automatically.
2. **Lead Management** — Searchable/filterable list of leads with status tracking (new, contacted, qualified, converted, lost). Leads are mined from files uploaded to the chat.
3. **Map View & Route Optimization** — Interactive map displaying leads geographically. Generates optimal visit routes from a configurable daily starting point. Supports area-of-interest canvassing.
4. **Smart Prioritization** — The system ranks lead engagement order based on factors like proximity, lead score, recency, and rep-defined preferences.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4
- **Linting:** ESLint 9 with eslint-config-next
- **AI/Agent:** Anthropic Agent SDK (@anthropic-ai/agent-sdk)
- **Package Manager:** npm

## Project Structure

```
src/
  app/                   # App Router pages and layouts
    layout.tsx           # Root layout
    page.tsx             # Home page / dashboard
    globals.css          # Global styles (Tailwind imports)
    chat/                # Agentic chat interface
    leads/               # Lead list and detail views
    map/                 # Map view with routing
    api/                 # Route handlers (backend logic)
  components/            # Shared UI components
  lib/                   # Utilities, helpers, SDK clients
  agents/                # Anthropic Agent SDK agent definitions
  types/                 # Shared TypeScript types
public/                  # Static assets
```

## Commands

- `npm run dev` — Start dev server (localhost:3000, Turbopack)
- `npm run build` — Production build
- `npm run start` — Start production server
- `npm run lint` — Run ESLint

## Conventions

- Use the `@/*` import alias for `src/*` paths (e.g., `import Foo from "@/components/Foo"`)
- Place all application code under `src/`
- Use App Router conventions: `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`
- Agent definitions go in `src/agents/` — each agent is a separate module
- API route handlers go in `src/app/api/` using Next.js Route Handlers
- Keep AI/agent logic server-side; the chat UI streams responses to the client

## BOTS — Bolt-On Taskmaster System

**Autonomous Work Queue:** Type `w:>` followed by a task description to queue background work. Workers execute in parallel while you continue interactive work.

### Shortcode Syntax

```
w:> <task description>    Queue work (creates WORK{JOB})
n:> <frame topic>         Set next frame after current work
```

### Auto-Processing

When hook output contains `<bots-auto-spawn jobs="..."/>`:
1. Parse job IDs from the signal
2. Run orchestrator: `npx tsx .bots/lib/orchestrator.ts run`
3. For each worker in `spawned[]`, use Task tool to spawn:
   ```
   Task(
     subagent_type: "general-purpose",
     model: <worker.model>,
     prompt: <worker.prompt>,
     run_in_background: true,
     description: <worker.worker>
   )
   ```
4. Display checkpoints if any require approval

### Gate Types

- `auto` — Proceed automatically to next phase
- `checkpoint` — Pause for user review (show options: approve/reject/diff)
- `terminal` — Job complete (offer merge/archive)

### CLI Commands

```
npm run tm status          Show active jobs
npm run tm jobs            List all jobs
npm run tm approve <id>    Approve checkpoint
npm run tm reject <id>     Reject and stop job
```

### Worker Domains

| Domain | Workers |
|--------|---------|
| code   | engineer, hacker, reviewer, tester |
| k      | analyst, cryptologist, librarian, linguist |
| ux     | designer.web, designer.cli |
| strat  | planner, prioritizer |
| comm   | writer.tech, writer.policy, editor |
| ops    | deployer, custodian, syncer |
| gov    | auditor, archivist |
| data   | modeler, migrator |

### Enforced Chains

| Trigger | Followed By |
|---------|-------------|
| hacker  | tester      |
| writer.*| editor      |
| modeler | linguist    |
| auditor | archivist   |

### Team Mode

BOTS can dispatch worker teams using Claude Code's **agent teams** feature. Instead of spawning isolated subagents, each worker becomes a teammate in a coordinated team with a shared task list.

**Switching modes:**
```
npm run tm mode team       # Enable team mode
npm run tm mode subagent   # Switch back to default
npm run tm mode            # Show current mode
```

**How team mode differs from subagent mode:**

| Aspect | Subagent (default) | Team |
|--------|-------------------|------|
| Workers | Ephemeral Task tool agents | Persistent teammates in an agent team |
| Communication | JSON handoff files only | Shared task list + direct messaging + handoff files |
| Phase sequencing | Orchestrator poll loop | Task `blockedBy` dependencies |
| Gate: auto | `evaluateGate()` proceeds | Next-phase tasks unblock automatically |
| Gate: checkpoint | CLI `approve` command | `TaskCompleted` hook blocks (exit 2) until approved |
| Gate: terminal | Job complete, merge offered | `TaskCompleted` hook blocks until `npm run tm complete` |

**When hook output contains `<bots-team-orchestrate jobs="..."/>`:**

1. Get the orchestration plan: `npx tsx .bots/lib/cli.ts orchestrate --instructions`
2. **Create an agent team** with the teammates listed in the plan
3. **Spawn each teammate** with their BOTS worker prompt from the plan
4. **Create tasks** in the shared task list via `TaskCreate` for each worker
5. **Wire dependencies** via `TaskUpdate` — phase N+1 tasks are `blockedBy` phase N tasks; chain targets are `blockedBy` their source worker
6. Teammates pick up tasks, execute in the worktree, and write handoff JSON
7. The `TaskCompleted` hook reconciles BOTS state and enforces gates automatically
8. The `TeammateIdle` hook keeps teammates working until they write their handoff
9. When all jobs are done: shut down teammates, then clean up the team

**Gate enforcement (automatic via hooks):**
- `auto` gate: task completes normally → next-phase tasks unblock via dependencies
- `checkpoint` gate: when all phase workers finish, hook blocks the last task (exit 2) → run `npm run tm approve <jobId>` to continue
- `terminal` gate: when all phase workers finish, hook blocks for merge → run `npm run tm complete <jobId>`

**Team mode CLI:**
```
npm run tm team-status                     Show team mode status
npm run tm orchestrate --instructions      Full orchestration plan for team lead
npm run tm orchestrate --tasks             Task payloads only
npm run tm mode                            Show current execution mode
```

**Requirements:**
- `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` must be set in env
- `TaskCompleted` and `TeammateIdle` hooks must be registered in `.claude/settings.local.json`
