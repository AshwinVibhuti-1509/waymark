# Integration checklist

The order of the final merges, the checks and the deployment is in `docs/RELEASE.md`.

## Verify the engine on its own

In the `WAYMARK-ENGINE` worktree, on branch `wm-engine`:

```powershell
npm.cmd ci
```
```powershell
npm.cmd run verify
```
```powershell
npm.cmd run engine:demo
```

`verify` runs the type check, all unit tests, the production build and the browser tests, and
stops at the first failure. To run only the contract checks, or run them on another project:

```powershell
npx.cmd vitest run conformance
```
```powershell
$env:CONFORMANCE_PROJECT = "src/demo/waymark-demo-project.json"; npx.cmd vitest run conformance
```

If `examples/outputs.json` differs, the engine's answers changed. Record new ones with
`npm.cmd run examples` only after confirming that the change is intended.

## Merges into main

- [x] Engine and demonstration merged at `161c18b`
- [ ] `AI_DISCLOSURE.md` conflicts when several branches append a row: keep every row
- [ ] Replace the text in `src/app/App.tsx` that says routing and signage do not exist

## Antigravity

- [ ] Merge `main` into `wm-interface`; read `CONTRACT_CHANGES.md`
- [ ] Delete every temporary mock; search for it by name
- [ ] Imports come only from `src/core`, `src/contracts`, `src/services`, `src/demo`
- [ ] A closure drawn on the map comes from `assessDisruption`, never from a script
- [ ] `turn: null`, `not-measured` and unknown step-free status each have a visible treatment
- [ ] The demonstration notice shows in both modes

## Demonstration

- [x] `demoProject` in `src/demo/index.ts` returns the project's text
- [x] The conformance suite passes on the project file
- [x] The six scenarios run on the engine (`src/core/__tests__/demo-scenarios.test.ts`)
- [ ] The published event is at `public/events/kinetica-2027.json` (Antigravity)

## Codex

- [ ] Acceptance tests E1 to E18 are written from `docs/CONTRACTS.md`, not from the engine
- [ ] A generated QR code, decoded with `jsqr`, gives the checkpoint link
- [ ] No team name appears in a published file or in the network traffic of Go
