# WM-01Q verification handoff

**Hold acceptance.** Tested wm00-baseline at 069e269ecaa97e26ce6d9f898954dece3178d8dc on Windows with Node 24.11.1 and Edge. The initial tag target 923dfe4 omitted src/core/coverage. The corrected tag and QA worktree now include it. The sibling WAYMARK-QA-PREP scratch copy predates this handoff. Use wm-qa only.

| Command | Exit | Passed | Reproduced failures | Blocked attempts |
| --- | ---: | ---: | ---: | ---: |
| npm.cmd run typecheck | 0 | both configs | | |
| npm.cmd run test | 1 | 125 | 2 | 21 |
| npm.cmd run build | 0 | build | | |
| npm.cmd run test:browser -- --workers=4 | 1 | 18 | 2 | 24 |

Full suites include existing baseline tests. No skips or expected failures. Vitest counted 23 failures of 148, including 21 NotImplementedError results. Playwright counted 26 failures of 44 across desktop and emulated Pixel 7, including 24 missing product flows. Both browser failures reproduce Q3. The 18 passes include eight existing smoke checks and two synthetic QR decoder controls. Browser execution preceded whitespace formatting, with all 44 cases rediscovered afterward. Local ignored logs are check.log, unit.log, build.log and browser.log. Playwright traces and shell screenshots are in test-results.

## Findings

1. **Q1 High, conditional privacy leak** in src/core/documents/checkpoint-link.ts. Run the public checkpoint payload cases in tests/integration/privacy.test.ts with a base ending in /app/?member=Canary%20amber#/studio. Expected /app/#/go/qa-hall/at/cp-s. The helper retains the member query before the new hash. Construct the public base from an approved origin and path, stripping private query and fragment data. This reproduces a helper leak with synthetic input. No evidence that a printed product QR contained participant details.
2. **Q2 Medium, size limit** in src/core/documents/parse.ts. Pass largeDocument() from tests/fixtures/large.ts to parseProject. Expected too-large at 2,196,539 UTF-8 bytes. It accepts 810,539 UTF-16 code units. Count encoded bytes before parsing, with an early character-count rejection for very long input. The FileCheck browser size guard passed on both profiles.
3. **Q3 Medium, entry controls** in src/app/App.tsx and src/styles/base.css. Run the shell entry targets test at 320, 375 and 390 CSS pixels. Both profiles show 17 px high links, with Go about 21 px wide. The narrow-screen entry check applies A11's 44 by 44 target to the links used to reach the modes. Give anchors sufficient padding and minimum dimensions. Keyboard entry and focus worked. This measures the baseline shell only.

## Independent expectations

- tests/fixtures/oracle.ts uses only contract types. Enumerate simple paths on small positive-cost graphs, minimize cost, then hop count, then edge ID sequence. Ignore closed and reversed forward edges. Step-free requires confirmation. Compare exact nodes, edges, totals and transitions. The 24 seeded graphs cover 2,352 endpoint/profile combinations in the order-invariance self-check. Production comparison stopped at the first unimplemented call. No production routing pass is implied.
- Quartz Hall has a disconnected island and a junction approached from opposite directions. The east exit is right from the south and left from the north. Standard travel to the upper level costs 2 from s, confirmed step-free costs 6. Closing east forces a standard detour via stairs and lift and breaks both planned step-free destinations. Compare print by face identity and visible content.
- Follow CONTRACTS sections 5–7. Match node, approach, destination and profile. Repeating a state is a loop. Distinct signed exits conflict. Reject illegal signed travel. Without a direction count open permitted exits except the arrival edge before checking accessibility. Zero is a dead end, one forces travel, more require a sign. Ten hand-authored walk controls passed. These are information checks only. Human wayfinding remains untested.
- Project round trips, public projection, Kinetica public event, both supplied team passes and clean checkpoint links passed. Local role selection provides no secure authorization. Test server-side isolation separately if shared services appear.

## Integration

After authorized integration of engine, demo and UI, use npm.cmd ci and the four commands above, setting PW_PORT to a free port. Align provisional product locators and export bindings in tests/browser/acceptance.spec.ts with the actual screens. Keep the outcome assertions. The intercepted Quartz public event is a fixture. Verify real static delivery separately. Replace obsolete baseline placeholder checks when their features land. No changes to shared signatures or dependencies are requested.

Recheck Q1–Q3 and all blocked tests. The local storage test assumes a JSON record in localStorage. Adapt the corruption injection if the service uses another store. Verify real sign print contrast, pagination and QR decoding. The maximum graph fixture passed validation at 2,000 nodes and 5,000 edges. Compilation timing, full plan load, browser responsiveness and fresh physical phone checks remain open. No deployment was performed.
