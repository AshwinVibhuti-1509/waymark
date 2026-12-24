WAYMARK — WM-08R
Final Corrective Release Preparation
Codex has completed independent WM-07Q acceptance of the authoritative application revision f3ffb5e.
Independent QA revision: 66d3d9dac5ca97f1a6fd10337378974aa2f16f27.
Verdict: CONDITIONAL PASS.
Verification:

* 566/566 computational and integration tests.
* 82/82 stable and redesigned browser tests.
* 28/30 advanced browser tests.
* 600/600 independently enumerated campus journeys.
* 306 additional alternatives independently verified.
* 134/134 PDF pages.
* 28/28 decoded QR codes.
* 8/8 release checks.

No release-blocking computational, navigation, privacy or printing defect was reproduced.
You are authorized to complete the following narrowly scoped corrective release preparation.
1. Preserve authoritative work
Read WAYMARK-HANDOFF.local.md.
Inspect your existing wm-release branch and Codex's independent report at tests/WM-07Q.md.
Preserve Antigravity's final creative implementation and the authoritative OpenStreetMap dataset.
Antigravity has limited remaining quota. Assume responsibility for these final corrections.
2. Resolve both outstanding browser failures
Restore useful CSV import feedback when unverified pedestrian connections are excluded.
Show the omitted connection count and a concise explanation of why those connections are unavailable.
Keep the feedback consistent with the current editorial design.
Do not weaken import validation or activate unverified paths.
Both existing failing independent browser tests must pass without weakening their assertions.
3. Correct accessibility wording
The map's accessible description still reports 19 confirmed paths.
Correct this to reflect the authoritative dataset of 20 paths.
Prefer deriving the count from the actual dataset rather than introducing another manually maintained constant.
4. Final visual inspection
Use the frontend design plugin if available.
Inspect desktop and mobile renders, especially:

* Homepage and architectural map.
* Mobile building-label legibility.
* Destination selection.
* Route overview and active guidance.
* Attendee Go.
* Organizer Studio.

Make only targeted, demonstrably beneficial refinements.
Improve mobile map label readability where practical without producing collisions or excessive clutter.
Do not rebuild the interface, expand the project scope or sacrifice working functionality.
Preserve the existing creative direction.
5. Preserve the accepted routing policy
Codex independently confirmed that the single eligible Main Entrance to New Library route is correct under the documented alternative-route policy.
Do not modify this policy before submission.
Keep accessibility limitations explicit. Do not imply that a route avoiding known stairs is necessarily verified step-free.
6. Clean public release preparation
Update the existing wm-release candidate.
Preserve:

* OpenStreetMap attribution.
* Applicable ODbL dataset licensing and provenance.
* Accurate AI_DISCLOSURE.md.
* Current README.
* Accurate submission description.
* Actual prompt history that is appropriate for public release.
* Honest feature limitations.

Exclude obsolete Scribd-derived geometry, private development files, local handoff documents, personal information and unnecessary local paths.
Prepare the clean release as a new commit on top of reviewed public main history.
Do not publish development branch histories.
Verify that obsolete schematic objects are not reachable through the proposed public history.
7. Final verification
Run the complete computational, stable browser and advanced browser suites, including Codex's independent additions.
Repeat production build and applicable release checks.
Confirm the two outstanding advanced failures are resolved.
Record exact revisions and actual test counts.
Return:

* Final corrective candidate commit.
* Proposed clean publication commit.
* Actual desktop and mobile screenshots.
* Verification evidence.
* Remaining limitations.
* Clean publication readiness.

Allow Codex to independently verify the corrective delta and proposed publication history.
Do not push, publish or deploy until explicit owner authorization.
This is the final corrective release preparation, not another development milestone. Prioritize completion and submission readiness.
