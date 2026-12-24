# WAYMARK — WM-04N-R2
## Independent Navigation Correctness Review

Preserve the deployed v1.0.0-rc.1 release and complete the already authorized GitHub publication.

Codex has temporarily exhausted its credits after independently identifying two additional navigation defects:

1. A position approximately 55 metres from Coral Hall produced a false arrival after selecting "Use as start".
2. A 20-second-old geographic reading could replace a confirmed checkpoint.

Antigravity is investigating the corresponding frontend behaviour.

Independently inspect the canonical navigation engine and its integration contracts.

Determine whether either defect originates from:

- Position matching.
- Edge-to-node conversion.
- Partial-edge traversal.
- Route initialization.
- Remaining-distance calculations.
- Arrival-state semantics.
- Location freshness validation.
- Frontend misuse of an otherwise correct engine API.

Create independent reproductions and targeted regression tests.

If a genuine engine defect exists, correct it on wm-navigation and coordinate the exact correction commit with Antigravity.

If the engine is correct, provide precise frontend integration instructions explaining how to avoid the defect.

Do not duplicate Antigravity's implementation work or modify its active workspace.

Do not alter Codex's independent QA files.

Preserve the stable production deployment.

Do not merge or deploy the advanced extension until independent corrective acceptance is complete.

Return root-cause findings, actual verification results and correction commits where applicable.
