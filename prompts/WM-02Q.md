# WAYMARK — WM-02Q

## Independent Integration Verification and Release Acceptance Preparation

Your WM-01Q independent verification package at commit 0644a5d is accepted as a completed verification-infrastructure deliverable.



Product acceptance remains pending.



Claude Code has completed the production engine and merged it with Gemini's demonstration dataset.



The authoritative main baseline is now 161c18b.



Antigravity has completed a standalone frontend at aedba24 and is integrating it into the authoritative wm-interface branch.

## Immediate work

In your isolated WAYMARK-QA worktree:

1. Preserve your existing QA commits.
2. Integrate the latest authoritative main into your QA branch safely.
3. Do not modify main.
4. Restore dependencies.
5. Rerun all applicable independent computational and data-service tests against the real engine.

Recheck your previous findings:

- QR helper retaining potentially private query parameters.
- Multibyte JSON size-limit bypass.
- Mobile touch targets below 44 pixels.

Claude reports that engine-level defects have been corrected. Independently verify rather than relying on that report.

## Computational acceptance

Verify:

- Shortest-path correctness against your independent oracle.
- Directed and bidirectional connections.
- Stable deterministic results.
- Step-free route semantics.
- Unknown accessibility metadata.
- Navigation coverage.
- Approach-aware sign orientation.
- Missing and conflicting signage.
- Navigation loops.
- Corridor closures.
- Semantic signage differences.
- Invalid inputs.
- Public/private data projection.
- Import/export.
- Storage corruption recovery.

Execute the authoritative KINETICA 2027 scenarios.



Verify the six expected step-free failures associated with the Quiet Loft, rather than treating all unreachable routes as defects.

## Frontend integration preparation

Inspect Antigravity's available frontend commit and integration progress without modifying its active workspace.



Bind browser acceptance selectors to the actual finished interface when a suitable committed integration candidate exists.



Do not treat placeholder-screen browser tests as product acceptance.



Do not delete, skip or weaken meaningful tests to obtain a passing report.

## Final acceptance campaign

Once a committed integrated frontend is available, conduct a trial merge in an isolated verification worktree.



Run:

- Complete type checking.
- All unit tests.
- All independent integration tests.
- All applicable Playwright acceptance tests.
- Production build.
- Fresh-browser production preview.

Verify the essential workflows:



A. Studio route and sign compilation.



B. Missing-sign detection and restoration.



C. Corridor closure and actual sign-revision differences.



D. Complete print batch without omitted signs.



E. Attendee checkpoint deep link.



F. Fresh-browser loading of public/events/kinetica-2027.json.



G. Mobile destination navigation.



H. Step-free routing and honest unreachable states.



I. Fictional team-pass visibility.



J. Absence of private team records in public event data.



K. QR payload correctness.



L. Responsive layout and 44-pixel primary touch targets.



M. No dependence on the provisional engine.



Verify that local demonstration team filtering is not described as secure multi-user authorization.

## Defect reporting

Prioritize:



P0 — Product unusable, production build broken, core computation incorrect, serious privacy problem.



P1 — Essential demonstration workflow broken.



P2 — Significant usability or visual defect.



P3 — Minor polish.



Do not overwhelm the owner with low-priority cosmetic findings.



For each failure, provide concise reproduction steps and the appropriate responsible agent.



If the final frontend is not yet available, complete all currently executable verification and document exactly what remains blocked. Do not fabricate successful acceptance.



Do not modify production source during independent verification.



Commit verification improvements to wm-qa.



Do not publish or deploy without authorization.



Return actual test counts, open defects, tested commit SHAs and a clear PASS, CONDITIONAL PASS or FAIL recommendation for release.



Proceed with WM-02Q.
