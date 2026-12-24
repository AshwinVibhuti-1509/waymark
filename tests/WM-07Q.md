# WM-07Q independent acceptance

**CONDITIONAL PASS for the application. Block publication of the development history.** No unresolved routing, arrival, privacy or print defect was reproduced on the pinned build. No production edits or deployment by QA.

Tested wm-06u-editorial f3ffb5e745fa2de33ccc7a6552712fd35e4f7531, containing wm-navigation f25d099657ef772992f178bb5e572d4768db6fcc. The isolated wm-07q tree differs only in tests, prompts and disclosure. The prior wm-04q and wm-04q-r1 branches retain the earlier regression suites. The old file checker now opens through Layers. The directory check retains the unverified source assertions and visits all 25 public selections on the new map.

| Final check | Observed | Local log |
| --- | --- | --- |
| TypeScript and production build | Both exit 0, Vite chunk size warning | type7.log, build7.log |
| Vitest | 566/566 in 32 files, exit 0 | units7.log |
| Stable and map Playwright | 82/82 including all 78 stable cases, exit 0 | final-ui.log |
| Advanced Playwright | 28/30, two failures from one import feedback regression, exit 1 | final-nav.log |
| Fresh local preview release probe | 8/8, exit 0 | release7.log |
| PDF verification | 134 pages, 28/28 QR links decoded, exit 0 | pdf7.log |
| Geometry rebuild and graph inspection | Passed, history warning | audit7.log, detail7.log |

## Why Main Entrance to New Library has one result

Exhaustive search over the raw CSV gives 11 simple paths. The winning cost is 319 over 11 connections, including two staircases. Every path ends with path-20-1. Costs are estimates for ordering, never measured distances.

- Six candidates cost more than 478.5 (1.5 times the winner).
- The route costing 469 shares 268/319 of the cheaper route, above 70%.
- Three candidates pass both global limits. Independent all-pairs distances reject each local detour.

| Route cost | Departure from Central Crossing | Actual cost | Cheapest | Allowed maximum |
| --- | --- | ---: | ---: | ---: |
| 413 | Library fork | 250 | 156 | 234 |
| 431 | Foot of upper stairs | 217 | 105 | 157.5 |
| 449 | Library fork | 286 | 156 | 234 |

Across 600 ordered destination pairs, all 600 shortest routes and 306 additional alternatives agreed with the independent enumeration. No confirmed step-free route exists for any pair. The browser rendered path 20 to New Library, warned about both staircases, explained the measurement limitation and completed the manual guide. The old library was absent from destination search.

## Findings

1. **Release-blocking for source history only, integration owner.** Four historical blobs named src/attendee/rvce/rvce-schematic-project.ts are reachable from f3ffb5e. None is in its current tree or main 56c460bb899b871d8691e360c51aa1c36f83d30d history. Do not publish the frontend, navigation or QA branch histories or tags pointing at them. Use a clean snapshot or squash onto reviewed main, retaining main-only release records. Inspect the resulting public ref and repeat the history check before publication. No sanitized release ref was created here.
2. **Non-blocking, Antigravity, src/app/AtlasHome.tsx.** Import QA Bay from Layers with ag lacking survey evidence. Both profiles show seven places and six edges. ag is absent and Pool is unreachable, as required. The previous one-row omission summary and reason are missing. Display the omitted row ID and reason returned by importCampus. Both tests remain red at the summary assertion.
3. **Non-blocking accessibility text, Antigravity, src/components/RvceAtlasMap.tsx:507.** Inspect the SVG accessible name. It says 19 paths while the data and About panel have 20. Derive the count from the graph.

## Evidence and scope

The retained OSM extract recreated the tables and drawing in a temporary directory. The 45 places and 48 links refer to 20 owner-confirmed paths. The only interior crossing among 56 footprints was path-01-1 through way/1327820761, tagged building=roof at the gate. Path-08-2 is documented as hand drawn. No restricted destination was offered. The map credit links to [OpenStreetMap](https://www.openstreetmap.org/copyright). The map README and data identify ODbL 1.0. Retain this notice and the underlying dataset when distributing. See the [OSMF attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). This verifies the recorded provenance and presentation, not external rights clearance.

Desktop Edge and Pixel 7 emulation used invented coordinates. False arrival at 55 m, the missing 60 m approach, rejected and expired suggestions, delayed updates, denial, manual and QR fallback, uncertainty, three-fix deviation, arrival and cleanup all passed. No outbound request after the synthetic fix or persistent movement trace was observed in the tested flow. RVCE has no calibrated GPS, measured walking times or installed QR assurance. The six checkpoint locations are plans. No outdoor walk, physical camera or printer test was performed.

Studio compilation, Lost Visitor suppression and restoration, closure differences and storage recovery passed. Per profile the rendered PDFs contained 44 signs, 11 replacements plus six removals, and six QR posters. Local test codes use localhost.

## Repeat on a clean integration trial

~~~powershell
npm.cmd ci --offline --no-audit --no-fund
npm.cmd run typecheck
npm.cmd run test -- --maxWorkers=2
npm.cmd run build
$env:PW_PORT='4617'
npm.cmd run test:browser -- --workers=2 --output=test-results/final-ui
npm.cmd run test:browser -- --config tests/navigation.config.ts --workers=2 --output=test-results/final-nav
python tests/verify_print.py test-results/final-ui
python tests/verify_rvce.py
~~~

Run examples/check-release.mjs with Node against the local preview URL. Inspect the history warning separately from the geometry result. The PDF checker needs Pillow, pypdfium2 and the project's jsQR. Local logs and Playwright outputs are ignored by Git.
