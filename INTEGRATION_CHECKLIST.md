# Integration checklist

Publishing and deployment: `docs/RELEASE.md`.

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

## State

- [x] Engine and demonstration merged at `161c18b`
- [x] Interface merged at `0bc19e2`, independent tests at `90c482e`
- [ ] `wm-navigation`: alternative routes and positioning. Waits for verified campus data and the
      owner's decision.
