# WM-04Q independent navigation verification

**Hold the advanced extension.** The stable interface passed its regression suite. Navigation import has a reproducible routing defect and the committed interface does not yet offer advanced navigation.

## Scope

- Stable release 90c482e796392133bd5fc3835ffa5d1798d14316
- Engine ea1efb42e3977891ca9e78c0b53b2c5b0613e291
- Isolated wm-04q merge 0fb6ce2bf9079c6829efadf8b1ca987a134e5452, identical Git tree to wm-04u-navigation 20e794b85a5a6a4ec13ae860181ea99a95012635. That commit merges the engine only. No implementation changes by QA.
- Main moved during verification. This run targets the requested stable release and extension only.

## Results

| Check | Observed |
| --- | --- |
| Offline install, typecheck and production build | Exit 0 |
| Pre-existing Vitest including the extension | 350/350 (291 stable plus 59 engine checks) |
| Independent additions | 26/27 |
| Combined Vitest | 376 passed, 1 failed, exit 1 |
| Unchanged production-preview browser regressions | 78/78, exit 0 |
| Separate navigation browser run | 2 passed, 10 failed, exit 1 |

These counts overlap. No skipped tests. The browser profiles are desktop Edge and Pixel 7 emulation. The advanced checks are separate so the stable gate remains independently reproducible.

## P1 — Claude Code, invalid rough lengths silently win routing

In tests/integration/advanced-position.test.ts run the negative estimate case. Add a surveyed open a-to-c edge with blank distance_m and rough_length_m of -12 to QA Bay. Import should return a line and column error. Instead it succeeds and the engine selects ac at cost 1 over ab + bc at 200. In src/core/campus/index.ts, validate supplied lengths for sign, finiteness and permitted range before rounding or enforcing a minimum integer weight. The red test remains enabled. Recheck measured, estimated and mixed rows after correction.

## Pending frontend — Antigravity

Open /#/go/qa-bay/at/at-a with the intercepted public fixtures from tests/navigation/advanced.spec.ts. Search Coral and select Coral Hall. Search, overview, left turn, manual step and absence of automatic watches passed on both profiles. The alternative selector found zero choices instead of two (200 m via Pier, 220 m via Shell). Start Navigation opened manual mode without Use my location. Two failures stop at route selection and eight at location opt-in. These are missing integration prerequisites, not ten confirmed bugs in a finished frontend.

Bind provisional route-option, navigation-status and remaining-distance selectors and control order to the finished UI. Retain behavioral assertions for distinct routes and turns, permission refusal, checkpoint fallback, three deviations, uncertain positions, progress, arrival, narrow controls, watcher cleanup and location disclosure. Recheck the selector binding against a committed frontend before interpreting downstream failures.

## Independent evidence and limitations

- Exhaustive simple-path enumeration priced 288 queries (36 graphs, four endpoint pairs, two profiles), then repeated with reversed edge input. Checks compare cost, node and edge sequences, overlap against the cheaper route, stretch of departures and deterministic tie breaks. Small cases do not establish completeness after the 200-path budget.
- QA Bay is invented. Spherical destinations, date-line conversion and 384 bounded-error observations exercise parallel paths with 5–25 m noise. A shared junction within reach is permitted. A rejected inaccurate fix contributes no evidence, preserving the previous count until a reliable fix arrives. Synthetic progress also covers reverse traversal, unmeasured distances, manual confirmation, QR parsing, stale and ambiguous readings, arrival bounds and restricted or unverified paths.
- Inspection found no transport, logging or persistence of fixes in the extension. Matching and progress left public documents unchanged. Parsers rejected injected movement fields. Public venue coordinates are distinct from a visitor fix. End-to-end location privacy remains unverified until the UI actually uses the simulated location API. Inspect requests, storage, URLs, logs and exports again on the integrated build.
- No outdoor walks, hardware GPS or real phone permission prompts. Do not infer real positioning performance or pedestrian access. No campus survey data was used.

## Replay

Run in the isolated QA worktree. Recombine with the corrected commits in an isolated trial before release. Both browser commands need the build. Logs are local to the worktree.

~~~powershell
npm.cmd ci --offline --no-audit --no-fund
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test -- tests/integration/advanced
npm.cmd run build
$env:PW_PORT='4594'
npm.cmd run test:browser -- --workers=3 --output=test-results/base
$env:PW_PORT='4596'
npm.cmd run test:browser -- --config tests/navigation.config.ts --workers=2 --output=test-results/advanced
~~~
