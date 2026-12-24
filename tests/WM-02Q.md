# WM-02Q release verification

**FAIL. Hold release for three P1 issues.** Tested main `161c18b74d641088b75f04030166fb86a4959891` and wm-interface `b51887ef684af3d06437dd97b6e3129c0e9c0569`. QA merge `f669a91` preserves both `0644a5d` and main. The trial used a detached sibling worktree with the same QA test files as this commit. No production edits by QA. The standalone `aedba24` has provisional dependencies and was inspected only. The integrated source has no provisional imports and no changes to main's engine, services or contracts.

## Results

| Scope | Command | Exit | Result |
|---|---|---:|---|
| wm-qa | npm.cmd ci --offline --no-audit --no-fund | 0 | 82 packages restored |
| wm-qa | npm.cmd run typecheck / npm.cmd run build | 0 / 0 | Both passed |
| wm-qa | npm.cmd run test | 0 | 283/283 |
| wm-qa | npm.cmd test -- conformance tests/integration --maxWorkers=1 --reporter=verbose | 0 | 119/119 with CONFORMANCE_PROJECT=src/demo/waymark-demo-project.json, including 67 independent tests |
| Integrated trial | npm.cmd run typecheck / npm.cmd run build | 0 / 0 | Passed. Vite warned about a 563.76 kB JS chunk |
| Integrated trial | npm.cmd run test | 0 | 284/284 in 20 files |
| Integrated trial | npm.cmd run test:browser -- --workers=3 | 1 | 40 passed, 16 failed, 0 skipped or blocked. Six print failures, two invalid origins, two conflicting route headings and six filter size failures |

Counts overlap. The preliminary main-only run before selector binding had 277 Vitest passes and 18/44 browser passes on a placeholder. It contributes no product acceptance. The final run uses fresh Edge contexts on the Vite production preview, desktop and emulated Pixel 7, with Studio at 1440 × 920 and Go also checked at 320, 375 and 390 CSS pixels. No physical printer, phone or public deployment was tested.

## Reproducible findings

| Priority and owner | Reproduce and observe | Correction and retest |
|---|---|---|
| P1 Antigravity | Studio → Print → save A4 PDF. Repeat after Close Link with Changed Only, then QR Checkpoints. Preview lists 44, 11 and 6 sheets. Edge emits one PDF page for each batch. | Inspect the fixed-height, overflow-hidden .studio-shell in src/styles/studio.css and flex containers in src/styles/print.css. Restore normal paginated document flow in print media and verify 44, 11 and 6 complete readable pages with the correct IDs. |
| P1 Antigravity | Go → Explore → Quiet Loft → Step-Free. The alert correctly denies the route but the summary promises “Confirmed Step-Free Route”. No directions are listed. | In src/attendee/index.tsx derive the heading from the route outcome. Reserve confirmed wording for a found route. |
| P1 Antigravity | Open /#/go/kinetica-2027/at/absent in a fresh context. The alert requests a checkpoint while six route cards appear from the first entrance. | In src/attendee/index.tsx clear the origin on a bad scan. Withhold route guidance until the attendee chooses a valid checkpoint. |
| P3 Antigravity | Explore → All measures 43.90625 × 44 CSS pixels at all three widths in each profile. Navigation works. | Give the filter a minimum inline size of 44px. The original launcher links now meet the threshold. |
| P2 Gemini documentation | docs/wm-01d/03-demonstration-scenarios.md scenario C predicts Registration → Workshop Alpha step-free fails when the North-East face is absent. It arrives via the stairs landing and ramp. | Use Hack Arena for the failure. Both level corridors via the landing are confirmed, cost 14 + 8 compared with 18 + 10 through the missing face, and traverse no stair edge. |

## What passed

- Production routes matched exhaustive simple-path enumeration on 2,352 seeded queries, plus the unmodified Quartz fixture and all single-edge closures. Determinism, direction, unknown accessibility, instructions, multi-level travel, conflicts, loops, invalid data, round trips and corrupted local storage passed. The 2,000-node / 5,000-edge fixture compiled in 57.68 ms in one Node run with one journey per profile. This does not measure browser responsiveness.
- KINETICA A–F passed against independent paths, face inventory, walks and printed-content comparisons. Registration → Hack Arena cost 83, 83.2 m and 66 s. Of 120 planned journeys, 114 arrived and all six expected exclusions were step-free to Quiet Loft, one per checkpoint. No routing defect. The walk model checks directional information only. Real pedestrian outcomes remain untested.
- The suppressed North-East face raised failures from six to nine and restoration returned them to six. Closing the glass link rerouted 13 journeys, left 27 signs unchanged, modified 11 and retired six. No new signs or newly unreachable destinations. The detour cost 94, 95 m and 76 s. Relocation and Alpha disablement changed 20 signs. Both Solaris workspace profiles and the meeting route passed.
- Studio map editing, compile, closure, revision comparison, restoration, save/reload, bad import recovery and public export passed. Preview contained 44 unique faces. All six QR codes on signs and six on posters decoded to the exact public checkpoint URLs in each profile. This does not establish PDF completeness.
- Fresh Go loaded the real /events/kinetica-2027.json with no organizer record. Deep links, keyboard and mobile routing, fictional pass replacement, custom pass import, local capability disclosures and team-free public JSON passed. The Quartz-only intercepted fixture never supplies KINETICA. The shared JavaScript includes fictional demo rosters. Browser-local selection is not authorization. Keep real participants out of bundled data.
- WM-01Q query retention, multibyte size bypass and small launcher controls all passed regression checks.

Repeat the trial on the next committed UI revision with the same QA files and four project commands. Require complete print output, consistent route status, deliberate checkpoint selection after an invalid scan and a clean browser run before acceptance.
