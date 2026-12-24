WAYMARK — WM-04A
Stable Release Candidate Integration and Preservation
The project owner accepts the independent WM-02Q-R1 PASS recommendation for the tested stable integrated candidate.
You are hereby authorized to merge the accepted frontend and independent QA branches into main.
1. Authoritative revisions
Expected revisions:

* main: 619bf60
* wm-interface: 46edf1124f81a28fb18b313c6a0f01600fb98500
* wm-qa: f2b90effc8e57718f1d9684f441b9fabdd1ec4cb
* Independently tested integrated trial: 0ec0dec263b13a7c108bdc0cd644a9dbff0b9737
* wm-navigation: ea1efb4
* wm-02x/rvce-explore: b660186
* wm-03x/owner-campus-prep: 8050f64

Verify the actual repository state before proceeding.
If branches have advanced beyond the accepted commits, identify those changes before integrating them.
2. Authorized integration
Merge the accepted wm-interface revision into main.
Then merge the accepted wm-qa revision into main.
Preserve all actual contributions in AI_DISCLOSURE.md.
Do not rewrite Git history.
Do not force-push.
Do not delete development branches.
Do not merge wm-navigation into the stable candidate at this stage.
Preserve the RVCE research and owner-campus-preparation branches.
Ensure that all agent work remains recoverable.
3. Final stable verification
From the merged authoritative main, execute:

* Clean dependency installation.
* TypeScript type checking.
* Complete unit and independent integration tests.
* Complete desktop and mobile browser acceptance.
* Production build.
* Independent PDF pagination and QR verification.
* Fresh-browser release checks.

Expected stable candidate results include:

* 291 unit and integration tests.
* 78 browser acceptance tests.
* 134 verified PDF pages.
* 28 decoded PDF QR codes.
* Eight successful release checks.

These are expected regression baselines, not permission to fabricate results.
If counts differ, explain the discrepancy.
Do not weaken tests.
4. Preserve a stable release candidate
After successful verification, create a local annotated Git tag:
v1.0.0-rc.1
Describe it as:
WAYMARK — RVCE Edition stable competition release candidate.
The release must retain:

* RVCE Edition launcher.
* Attend an Event.
* Explore Campus.
* Organizer Studio.
* Source-backed RVCE campus directory.
* KINETICA 2027 fictional demonstration.
* Canonical navigation engine.
* Physical signage compilation.
* Navigation coverage inspection.
* Corridor disruption analysis.
* Complete printable signage.
* QR checkpoint navigation.
* Manual turn-by-turn navigation.
* Fictional team-pass functionality.

Ensure that unverified RVCE pathways cannot be used for routing.
5. Campus expansion preparation
Preserve wm-navigation as an independent enhancement candidate.
Review Gemini's owner-campus-preparation package at 8050f64.
Compare its four CSV templates with your campus importer's places.csv and connections.csv.
Provide one authoritative, simplified data-entry workflow for the owner.
The owner should not have to fill multiple overlapping templates.
Accept either:

* A hand-drawn campus sketch with labelled buildings and pedestrian connections.
* Completed CSV templates.
* A structured list of observed landmarks and connections.

Provide a concise conversion procedure into the authoritative venue format.
Do not fabricate missing campus data.
Do not infer confirmed step-free accessibility from ordinary path availability.
Do not implement continuous participant surveillance.
6. Release preparation
Prepare the repository for eventual public GitHub publication and Vercel deployment.
Inspect for:

* Credentials and secrets.
* Accidental personal information.
* Private email addresses in committed documentation.
* Machine-specific absolute paths.
* Unnecessary generated artifacts.
* Accurate AI contribution disclosure.
* Third-party attribution obligations.
* Accurate project limitations.
* Accurate distinction between fictional and real campus data.

Report any privacy concerns in existing Git history without rewriting it.
Prepare concise deployment commands and submission information.
Do not create a public repository, push, deploy, select a licence or publish anything without explicit owner authorization.
7. Final handoff
Return:

1. Final main commit SHA.
2. Stable release tag.
3. Integrated branch revisions.
4. Actual verification results.
5. Release readiness recommendation.
6. Remaining release blockers.
7. Authoritative campus data template paths.
8. Exact next steps for integrating verified RVCE campus data.
9. Publication and deployment commands.

The objective is to secure a fully verified stable candidate while retaining the ability to integrate the RVCE navigation extension later.
Proceed with WM-04A.
