# Parallel work plan

Everyone starts from the tag `wm00-baseline`. Ownership is in `AGENTS.md`.

## Worktrees

| Agent | Package | Branch | Worktree, beside this repository |
| --- | --- | --- | --- |
| Claude Code | WM-01E | `wm-engine` | `WAYMARK-ENGINE` |
| Antigravity | WM-01U | `wm-interface` | `WAYMARK-UI` |
| Gemini Task Mode | WM-01D | `wm-demo` | `WAYMARK-DEMO` |
| Codex | WM-01Q | `wm-qa` | `WAYMARK-QA` |

The repository itself stays on `main`. If a worktree is missing, create it from here:

    git worktree add ..\WAYMARK-UI wm-interface

Then, once in each worktree:

    npm.cmd ci

`git worktree list` shows them all. An agent without access to this machine can deliver its
files to the owner, who commits them on that agent's branch.

## Packages

**WM-01E, engine.** Delivered on `wm-engine`; see `INTEGRATION_CHECKLIST.md`. Scope: implement `findRoute`, `compileSignage`, `checkCoverage`,
`applyVenueChanges`, `compareSignage`, `assessDisruption` and `createDataService` to the
semantics in `docs/CONTRACTS.md`. Compare routes with a brute-force reference on random
graphs. Deliver routing first, because the other functions and the interface depend on it.

**WM-01U, interface.** Build `StudioApp` and `GoApp`, keeping their names and props. Order:
map canvas, compiled signs, coverage test, closures, Go, print, teams. Until the engine
lands, develop against `VenueModel`, the parser and hand-written values of the contract
types. Mark those temporary and delete them before integration.

**WM-01D, demonstration.** Write `src/demo/event.json` as a `waymark.project` file and set
`demoProject` in `src/demo/index.ts`. Origin is `demonstration`, all people are fictional,
and the venue is not modelled on a real campus. It needs a real route choice with an
alternative, a corridor whose closure changes some signs but not all, a suppressed sign that
leaves a visitor lost, a confirmed step-free alternative to stairs, and a destination with no
confirmed step-free route. Check the file with the baseline app: no errors, no warnings.
After integration, export `public/events/{eventId}.json` from the app.

**WM-01Q, quality.** Turn `docs/ACCEPTANCE.md` into tests written from `docs/CONTRACTS.md`,
not from the implementation. Use small graphs with hand-computed answers. Write them now;
they will fail until the engine lands.

## Dependencies and integration

WM-01U and WM-01Q can start now and need WM-01E to finish. WM-01D needs only the parser to
write the file, and WM-01E to confirm that its scenarios behave as intended.

Codex integrates into `main`, after the owner authorizes it, in this order:

1. `wm-engine`, as soon as routing and compilation pass their tests
2. `wm-demo`
3. `wm-interface`
4. `wm-qa`, then the full acceptance run

Each agent merges `main` into its own branch after steps 1 and 2. After every merge, run all
four verification commands. A failure goes back to the owner of the failing code; the
integrator does not rewrite it.

## Deliverables

Each agent returns: branch and commit, what works, commands run with their exit status,
known defects, and contract requests. Commit your mandate in `prompts/` and add your entry
to `AI_DISCLOSURE.md`.

## Stop and report when

- a contract blocks you and nothing else in your package can proceed;
- you would need to edit a file you do not own;
- a step would need a remote, a deployment, a paid service or real personal data;
- your package is delivered. Do not start the next one.
