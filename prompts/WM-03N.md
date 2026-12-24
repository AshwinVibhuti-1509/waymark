WAYMARK — WM-03N
RVCE Navigation Engine Extension
Following the authorized integration merge, prepare an additive navigation extension for WAYMARK — RVCE Edition.
Preserve all accepted computational behaviour and existing tests.
The owner will provide a campus sketch and verified pedestrian graph based on firsthand campus knowledge.
Do not fabricate RVCE topology.
Required engineering additions

1. Design a backward-compatible geographic reference format for verified campus nodes and pedestrian edges.
2. Support geographic-to-map coordinate conversion.
3. Implement deterministic alternative route generation using Yen's K-shortest simple paths algorithm or an equally justified method.
4. Return a small number of meaningful, distinct alternatives. Avoid duplicate routes and pointless detours.
5. Preserve closures and confirmed step-free constraints across every alternative.
6. Establish a pure, testable position-matching function for the attendee's own device using geographic position and reported accuracy.
7. Reject ambiguous or unreliable position matches rather than guessing a starting point.
8. Support route-progress calculation, upcoming instructions, off-route detection and arrival-state semantics.
9. Establish manual and QR checkpoint fallbacks.
10. Prepare frontend integration documentation.

Personal device location must be processed locally.
Do not transmit or persist precise attendee movements.
Do not implement organizer access to individual location histories.
Use synthetic geographic fixtures for verification until the owner supplies authorized campus data.
Campus graph support
Provide a simple import template for:

* Public building names.
* Visitor-accessible entrances.
* Pedestrian junctions.
* Verified connections.
* Optional measured distances.
* Optional geographic coordinates.
* Connection availability.
* Accessibility verification status.

Support schematic routing without GPS coordinates.
Enable geographic navigation only when sufficient verified coordinates exist.
Verification
Test route optimality, alternative distinctness, deterministic ordering, closures, accessibility constraints, ambiguous positions, stale positions, off-route behaviour and arrival detection.
Preserve the existing 284-test acceptance baseline and coordinate with Codex for independent verification.
Do not allow the extension to delay the mandatory release corrections.
If insufficient verified campus data or time prevents integration, preserve the extension separately and keep the existing stable release candidate usable.
Do not deploy or provision paid services.
