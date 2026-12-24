# Working on WAYMARK

WAYMARK compiles a venue graph into directional signs, checks them, and finds the signs
a venue change makes wrong. Submission closes 24 December 2026, 18:30 IST.

Read `CONTRACT_DIGEST.md` first, then your package in `docs/PARALLEL_WORK_PLAN.md`.

## Ownership

Change only what you own. Read anything.

| Path | Owner |
| --- | --- |
| `src/contracts/`, `src/core/`, `src/services/`, `examples/` | Claude Code |
| `src/organizer/`, `src/attendee/`, `src/components/`, `src/styles/`, `src/app/`, `index.html`, `public/` except below | Antigravity |
| `src/demo/`, `public/events/` | Gemini Task Mode |
| `tests/`, `scripts/` | Codex |
| `package.json`, lockfile, `tsconfig*.json`, `vite.config.ts`, `playwright.config.ts` | Claude Code until integration starts, then Codex |
| `*.md` in the root, `docs/` | Claude Code; others propose text in their report |
| `prompts/`, `AI_DISCLOSURE.md` | Everyone appends their own entries |

Unit tests may sit next to the code they test (`src/**/*.test.ts`) and belong to that
code's owner. `tests/` stays independent of the implementers.

## Branches

`main` is the baseline and the integration branch. Nobody develops on it. Each agent has
one branch and one worktree, all starting at the tag `wm00-baseline`; paths and commands
are in `docs/PARALLEL_WORK_PLAN.md`. Never work in another agent's worktree. Commit small
and often on your own branch. Do not push, create a remote or deploy without the owner's
authorization.

## Changing a contract

`src/contracts/` and the exported signatures of `src/core/index.ts` are frozen at the tag.

1. Do not edit them, cast around them or keep a private copy.
2. Report the file, what you cannot express, and the smallest change that fixes it.
3. Claude Code makes the change on `wm-engine`, preferring additions, and logs it in
   `CONTRACT_CHANGES.md` with the affected agents.
4. It reaches you through `main`. Until then, work on something it does not block.

New dependencies follow the same path.

## Conventions

- Strict TypeScript. No `any`, no `as` to silence an error, no `@ts-ignore`.
- `contracts` imports nothing. `core` is pure: no React, DOM, clock, randomness or storage.
  Pass the current time in. `tsconfig.core.json` and a test enforce this.
- Import from `src/contracts` and `src/core`, not from files inside them.
- Expected outcomes, such as "unreachable", are return values. Exceptions are for bugs.
- Results must not depend on the order of arrays in the input document.
- Comments say why, not what.

## Verify before every commit

    npm.cmd run typecheck
    npm.cmd run test
    npm.cmd run build
    npm.cmd run test:browser    # interface changes; needs the build

Use `npm` instead of `npm.cmd` outside Windows. If ports collide between worktrees, set
`PW_PORT`. Report the exit status you saw. Never claim a check you did not run.

## No AI slop

The organizers will reject it, and so do we.

- No invented numbers, results, users, locations, syncing or accessibility claims.
- Nothing hardcoded that looks computed. If the engine did not return it, do not show it.
- Unfinished means visibly unfinished: an honest empty state or no control at all.
- No generic dashboard, stat cards, gradients, glass effects or marketing hero.
- No runtime AI.

## Security and privacy

- Outside text enters only through `parseProject`, `parsePublishedEvent`, `parseTeamPass`
  or `readCheckpointLink`. Check `File.size` against `LIMITS.documentBytes` first.
- Never use `dangerouslySetInnerHTML`, `innerHTML`, `eval` or imported SVG markup.
- Team data never goes into `EventConfig`, a published event, a URL or a QR code.
- Hiding something in the interface is not authorization. Say "stored in this browser",
  not "private" or "secure".
- No tracking, analytics, secrets or real participants' data.
- Location (WM-03N): only in Go, only after the attendee asks for it, only through
  `matchPosition` and `updateProgress`. Never store it, log it, put it in a URL or send it.
