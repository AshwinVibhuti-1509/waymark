WAYMARK — WM-04R
Stable Production Deployment and Advanced Navigation Correction
The project owner accepts the verified stable release candidate:

* Tag: v1.0.0-rc.1
* Commit: 3ca674578919dc6fd116daae34b6c0bba4652fd8

You are authorized to deploy this exact stable candidate publicly to the owner's existing Vercel account, using the free Hobby infrastructure.
PHASE A — Stable production deployment

1. Confirm the tagged source revision and clean working tree.
2. Verify that no unaccepted advanced navigation changes are included.
3. Use an isolated deployment checkout if necessary.
4. Deploy the stable application to Vercel.
5. Obtain the actual production URL.
6. Execute examples/check-release.mjs against the production origin.
7. Verify public event loading from a fresh browser.
8. Verify all six KINETICA checkpoint URLs.
9. Verify mobile rendering.
10. Verify that QR payloads use the correct production origin.
11. Verify the public event contains no private team records.
12. Confirm HTTPS and successful public access.

Do not fabricate deployment success or production URLs.
Do not provision paid infrastructure.
Do not publish the GitHub repository yet.
Return the actual production URL as soon as Phase A is complete.
PHASE B — Correct the advanced navigation defect
After securing the stable deployment, continue in the isolated wm-navigation worktree.
Codex's WM-04Q identified a confirmed P1 defect in src/core/campus/index.ts.
A surveyed connection containing rough_length_m = -12 is accepted and normalized to cost 1, potentially creating an artificially cheapest route.
Correct this defect at the input-validation boundary.
Validate estimated lengths before rounding or minimum-cost normalization.
Review related numeric fields for equivalent defects:

* Negative values.
* Zero values where positive values are required.
* Non-finite values.
* Malformed numeric strings.
* Values outside supported limits.
* Blank optional fields.
* Numeric overflow.
* Invalid measured lengths and durations.

Preserve documented semantics for legitimate optional and unmeasured fields.
Add developer-owned regression tests.
Ensure Codex's existing failing regression remains unchanged and now passes.
Verify the latest campus-import workflow introduced at 9a2285a.
Coordinate the correction commit with Antigravity and Codex.
Do not merge wm-navigation into main.
Do not redeploy the advanced extension over the accepted stable application.
PHASE C — Publication preparation
The competition requires publicly accessible source code.
Before GitHub publication, prepare a privacy-conscious publication approach.
The existing development history must remain preserved locally.
Identify personal email addresses, machine-specific paths and other unnecessary personal information that would become public.
Recommend either publishing the reviewed existing history or creating a clean public release snapshot while preserving accurate authorship and AI contribution disclosure.
Do not rewrite the existing repository history.
Do not select a project licence on the owner's behalf.
Do not create or push the public repository until separately authorized.
Final handoff
Return:

* Stable production URL.
* Deployment identifier and actual verification results.
* Production checkpoint URLs.
* Advanced engine correction commit.
* Regression test results.
* Remaining release limitations.
* Publication privacy recommendations.

Proceed with WM-04R.
