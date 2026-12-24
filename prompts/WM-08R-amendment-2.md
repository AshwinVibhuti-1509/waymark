Codex has completed independent acceptance of 5255fea.
Verdict: CONDITIONAL PASS.
All automated suites passed:

* 579/579 computational tests
* 82/82 stable browser tests
* 30/30 advanced browser tests
* 134/134 PDF pages
* 28/28 QR codes
* 8/8 production checks
* Clean publication history and verified ODbL provenance

Stop waiting for an unconditional PASS on this revision.
Resolve only these two outstanding findings:

1. Parking polygon interaction
The dashed parking strip adjacent to the Football & Cricket Ground incorrectly selects the sports ground when tapped. Make this parking strip non-interactive while preserving its visual representation. Do not alter its geometry or the routing graph.
2. Accent-insensitive search
Normalize search terms and searchable destination names so that Mingos Cafe and Mingos Café return the same destination. Preserve existing search aliases and correct matching behaviour.

Add targeted regression tests for both findings.
Preserve every other accepted feature, campus correction, visual decision and routing behaviour.
Prepare a new clean publication commit and update your publication scripts to reference its exact SHA.
Run the computational regression suite, typecheck, production build and relevant browser acceptance tests.
Return the exact successor commit and verification evidence to Codex for independent corrective acceptance.
Do not publish 5255fea under the previous conditional authorization.
No further feature development, campus modifications or cosmetic refinement.
