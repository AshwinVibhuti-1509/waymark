WAYMARK — Final Usability and Campus Accuracy Patch
Preserve the published and independently accepted v1.1.0 as the rollback release.
The owner has identified two remaining concerns: inaccurate campus labels and excessive interface complexity.
A. Campus corrections
Use the owner's annotated screenshot and firsthand descriptions:

* MCA occupies the larger building marked MCA, not the currently labelled small footprint.
* Remove the incorrect Thoda Aur establishment from the public map and search.
* The circular feature is Biotechnology Quadrangle.
* Distinguish the Biotechnology Department from its quadrangle where geographically supported.
* Kriyakalpa is towards IEM.
* The building currently labelled Kriyakalpa is an RVU facility.

Do not fabricate building footprints, entrances or pedestrian connections. If the exact identity or location cannot be resolved, withhold the unsupported label or directions.
B. Simplified entry experience
The product should have two primary roles:

1. Host
2. Participant

Participant should expose two simple choices:

* Explore: existing campus atlas and pedestrian navigation.
* Tasks: existing event activities and team-pass functionality.

Do not pretend that shared task assignments or cross-device synchronization exist.
Host should provide a straightforward entry to existing event management functionality.
Move the existing engineering Studio behind an Advanced Tools action. Preserve its signage compilation, printing, visitor simulation and corridor disruption capabilities.
Reuse the existing implementation. Do not rewrite the application.
C. Strict boundaries

* Preserve existing public routes and QR URLs.
* Preserve the routing engine and independent acceptance assertions.
* No new backend.
* No participant location tracking.
* Do not enable uncalibrated RVCE GPS navigation.
* No unrelated redesign.
* Preserve the deployed v1.1.0 release and tag.

If the navigation simplification cannot be completed safely as a small patch, defer it and deliver only the factual campus corrections.
Prepare a proposed v1.1.1 revision with screenshots, targeted tests, full regression results and exact commit SHA.
Do not publish without independent acceptance and owner approval.
The DORACODE submission deadline takes priority over additional development.
