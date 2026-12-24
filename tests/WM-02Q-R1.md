# WM-02Q-R1 corrective acceptance

**PASS for the local integrated preview.** No remaining confirmed product failures, incompatible checks or environmental failures in this run. The QA branch alone lacks the integrated UI.

- Existing suite c0389c4639ee06c2c13d549f9e7c6ed1c18225d4 plus main 619bf604b3080ec13591e8bd2ac8ae9cc3a082ca merged at abbaef65809d2bc40c6db13b0324a3aab24d1645. Fixtures and independent integration suite unchanged. QA alone passed 290 tests.
- Detached trial with wm-interface 46edf1124f81a28fb18b313c6a0f01600fb98500 and the tests in this change. Typecheck, Vitest (291/291 across 21 files), build, Playwright (78/78 across desktop and emulated mobile), release probe (8/8) and PDF verifier exited 0. Counts overlap with the QA run. No skipped cases.
- KINETICA step-free coverage is 114/120. The six Quiet Loft exclusions are expected. Go explains the absence of a confirmed step-free route. The oracle verifies model behavior only.
- RVCE has 14 landmarks and ten survey candidates, zero verified edges. Both event parsers reject the directory. Opening each card never starts guidance. Initial Go downloads and public exports exclude unrelated team records. Team passes filter locally and provide no server authorization.

## Reproduction and disposition

Old interface b51887ef684af3d06437dd97b6e3129c0e9c0569 with the previous bindings and corrective probes passed 40/74. All 16 previous failures recurred. The 34 failures include both profiles and overlapping checks. Antigravity's final candidate cleared the following product defects.

| Action | Earlier behavior | Required and observed on final |
| --- | --- | --- |
| Print all, changed and checkpoint batches after closure | Only one PDF page per batch, omitted removals and undersized QR margins | 44 signs, 11 reprints plus six explicit removals, six posters. QR size at least 30 mm with four clear modules per side |
| Open Go with invalid or missing checkpoint and choose a destination | Main Gate assumed | Guidance blocked until origin confirmed |
| Select Quiet Loft with step-free enabled | Misleading failure heading | Explicit step-free limitation |
| Stall font requests and open a fresh attendee session, inspect JS and event responses | Delayed rendering and eager fictional roster | Go works without external fonts and roster stays out of initial transfer |
| Measure mobile filters | All measured 43.90625 by 44 CSS pixels | Tested primary controls meet 44 by 44 |
| Reopen Studio after saving a non-demo project, inspect organizer-authored plate | Lost selection and unsupported verification claim | Latest project restored and source described honestly |

Intermediate eb8cd8d3d0a1898a7de68e909a9a2949508291f5 passed 77/78. The mobile header intercepted Details. Reproduced on retry and resolved at 46edf11.

Test incompatibilities resolved following docs/RELEASE.md. Assertions use the implemented controls, real selected values, keyboard focus, decoded QR pixels and printed sheets. Preserve these hooks in Antigravity changes.

| Area | Selector agreement from implemented markup |
| --- | --- |
| Studio | map-edge-{edgeId}, map-sign-{faceId}, map-failure-{nodeId}, connection-details, sign-changes, data-status |
| Go | data-checkpoint, route-steps, failure-detail, team |
| Files and print | Project file and Team pass labels, print-face with data-face-id and revision metadata |

## Replay

In a fresh isolated trial combining this QA revision and the pinned frontend, restore with npm ci. Run the following in PowerShell. Keep the preview running for the release probe in a second shell.

~~~powershell
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
$env:PW_PORT = '4587'
npm.cmd run test:browser -- --workers=3 --output=test-results/corrected
python tests/verify_print.py test-results/corrected
npm.cmd run preview -- --port 4587 --strictPort
node examples/check-release.mjs http://localhost:4587/
~~~

The PDF checker uses pypdfium2, Pillow and project jsQR. Across both profiles it checked 134 A4 pages against batch manifests and decoded 28/28 checkpoint links from rendered pages. Each profile had six codes in full, two in changed and six in posters. Evidence in WAYMARK-R1-TRIAL/test-results/corrected uses localhost. Regenerate at the intended origin before distribution. Physical printers, phone cameras, live hosting and real-world walkability remain outside this evidence.
