WAYMARK — Final Owner Campus Accuracy Corrections
1. Release status
Codex has returned an unconditional PASS for publication commit:
52910a6777e6066b1675cdbd47c624092d058af0
Independent verification:

* 573/573 computational tests
* 82/82 stable browser tests
* 30/30 advanced browser tests
* 134/134 PDF pages
* 28/28 QR codes
* 8/8 production checks
* Clean public Git history
* Verified OpenStreetMap provenance and licensing

Preserve this exact accepted revision as the fallback release.
The project owner has now inspected the final mobile campus map and supplied additional firsthand campus corrections.
These corrections must be incorporated before final publication wherever the corresponding geographic features can be reliably identified.
2. Owner-confirmed campus information
Administration and Mechanical Engineering

* The Admin Block is only the first building when entering the campus.
* The adjacent building, before the Design Thinking Huddle, is the Mechanical Engineering postgraduate building.
* The building beside the Design Thinking Huddle currently labelled MECH is now the Workshops area.
* Correct the building identities and associated destination labels.

Biotechnology, MCA and AI & ML

* Behind the Biotechnology Quadrangle are the MCA and AI & ML buildings.
* MCA is the building nearer the road.
* AI & ML is farther from the road.
* Treat them as distinct academic facilities.

Sports ground

* The Football & Cricket Ground is behind the Civil Department.
* Its extent reaches towards both Civil and CSE.
* The present field representation does not adequately communicate its actual extent.
* Reconcile the field with independently licensed geographic geometry and the owner's description.
* Do not invent exact boundaries.

Residential areas

* Krishna Hostel and Cauvery Hostel occupy the residential area between CSE and Mathematics.
* Preserve their contextual representation where appropriate.
* Keep residential areas non-selectable and excluded from visitor routing.
* Do not introduce residential entrance directions.

Food facilities
Distinguish the following facilities:

* Food Court (Big Mingos): retain the existing confirmed location.
* Mingos Café: small building beside the Telecommunication Department, facing the pathway.
* MM Café: small facility in front of the ISE & Aerospace building.
* MM Foods: another facility in front of Chemical Engineering.

Do not merge these establishments merely because their names are similar.
Additional campus facilities

* Nursery: opposite Big Mingos.
* Central Computing Hub: opposite Big Mingos.

Identify the appropriate existing geographic features before adding their labels.
Chemical Engineering, Chemistry and Physics
The building currently labelled CHEM & PHYS is actually the Chemical Engineering Department building.
Its internal academic organization is:

* Chemical Engineering: building identity.
* Chemistry Department: first floor.
* Physics Department: second floor.

The map should identify the building as Chemical Engineering.
Its destination details should include Chemistry and Physics and their respective floor information.
Where practical, make Chemistry and Physics searchable aliases for the same confirmed exterior building approach.
Do not fabricate indoor floor plans or staircase directions.
Other campus information
The owner considers the remainder of the current campus representation correct.
Do not unnecessarily alter the remaining buildings, pathways or visual identity.
3. Implementation boundaries
This is a narrowly scoped campus accuracy correction, not a new development milestone.
Prefer updating existing geographic feature identities, names, categories, search aliases and destination metadata.
Use existing OpenStreetMap geometry wherever appropriate.
Record owner-supplied names and corrections with their provenance.
Do not:

* Restore the obsolete Scribd-derived geometry.
* Invent coordinates, dimensions or building boundaries.
* Invent pedestrian connections or entrances.
* Activate new routes solely because a building's name has been confirmed.
* Claim step-free access or field-verified GPS accuracy.
* Modify the accepted routing algorithm or alternative-route policy.
* Redesign the application.

Where a facility's approximate location is known but its exact footprint or visitor approach cannot be established reliably, retain it as a provisional directory entry or contextual map label rather than inventing precision.
4. Visual quality
Preserve the accepted architectural design.
Ensure the additional labels do not introduce collisions.
Maintain readable mobile typography, zoom-dependent label visibility, warm material colours and clean map composition.
Inspect the actual desktop and mobile renders.
Keep ordinary map labels concise and place longer names and floor details inside destination panels.
5. Verification
Preserve all previously accepted independent assertions.
Run typecheck, production build, computational regression tests and applicable browser suites.
Specifically verify:

* Corrected building identities.
* Search results and aliases.
* Existing destination routes.
* No new unsupported routing connections.
* Geometry and route consistency.
* Residential exclusions.
* Mobile label readability.
* Unchanged navigation and privacy behaviour.
* OpenStreetMap attribution and licensing.
* Clean proposed publication history.

Update the README, AI disclosure, dataset provenance and destination counts wherever affected.
Prepare a successor clean publication commit.
Return its exact SHA, screenshots, changed files, verification results and any owner corrections that could not be geographically resolved.
Codex must independently verify the final corrective delta.
Do not publish or deploy until the owner authorizes the exact final revision.
The competition deadline is 18:30 IST today. Earlier submission reportedly reduces the time penalty.
Complete these targeted corrections efficiently. No unrelated feature expansion or further creative redesign.
