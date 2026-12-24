# WAYMARK — Independent Critical Product Review (WM-01D)

This review evaluates WAYMARK candidly as an engineering and product reviewer. Its purpose is to surface genuine weaknesses, judge objections, and scope risks early so the team builds a credible, defensible system.

---

## 1. Originality Weaknesses

1. **Indoor Routing Is Well-Solved**: Shortest-path routing over multi-floor venue graphs (Dijkstra/A* with accessibility edge weights) is textbook graph algorithms, not a novel invention.
2. **QR Checkpoints Are Familiar**: Static "You Are Here" QR codes that launch mobile web directions already exist in museums, hospitals, and universities.
3. **Narrow Core Differentiation**: WAYMARK's genuinely distinctive contribution is **not** indoor navigation—it is the **temporary-event navigation compiler** (approach-aware physical signage generation from a graph, deterministic directional coverage inspection, and minimal-diff physical sign repair after disruptions). If the demo spends too much time on basic A-to-B mobile routing instead of the compiler/diff loop, the project will look generic.

## 2. Existing Competing Approaches

| Category | Examples | Strengths vs. WAYMARK | Gaps WAYMARK Targets |
| :--- | :--- | :--- | :--- |
| **Enterprise Indoor Mapping** | Mappedin, MazeMap, Situm, IndoorAtlas | Rich 3D maps, live blue-dot IPS, commercial venue partnerships. | High licensing cost, long onboarding, hardware/fingerprinting setup; overkill for a 48-hour student hackathon. |
| **Event Apps** | Whova, Hopin, Eventbrite, Sched | Schedule management, ticketing, attendee networking, static floorplan PDFs. | Static floorplan images do not compile directional signs or compute physical sign diffs when a room moves. |
| **Manual Design Tools** | Canva, Figma, PowerPoint, Google Slides | Full visual freedom, zero learning curve for volunteers. | Zero topological validation; manual sign updates during disruptions routinely leave contradictory arrows on walls. |
| **General Map Platforms** | Google Maps Indoor, OpenStreetMap Indoor | Ubiquitous consumer familiarity. | Temporary event rooms, team pods, and 2-hour corridor closures cannot be rapidly published and diffed for print signage. |

## 3. Potential Judge Objections

1. **"Why would a stressed student organizer build a 40-node graph before a hackathon instead of making 8 arrows in Canva?"**
   - *Vulnerability*: Graph authoring friction can kill adoption if drawing a venue takes longer than making manual signs.
   - *Mitigation*: Demonstrate fast graph editing, immediate pre-print error detection (Scenario C), and fast disruption diffing (Scenario D/E) where manual sign tracking fails.
2. **"Does your coverage checker actually prove attendees won't get lost?"**
   - *Vulnerability*: A deterministic graph walk assumes visitors see and read every sign. Real people miss signs placed behind crowds or poorly lit doors.
   - *Mitigation*: State explicitly that coverage inspection verifies *logical completeness* of compiled directions, not human visual attention.
3. **"Your local mode doesn't sync across devices—how does an attendee get the updated route when a corridor closes?"**
   - *Vulnerability*: In `mode: "local"`, publishing updates only the organizer's browser unless the updated `waymark.event` JSON is re-hosted statically (or a backend is built).
   - *Mitigation*: Be completely transparent about `ServiceCapabilities` (`mode: "local"` vs. unimplemented `mode: "shared"`), and demonstrate static JSON export/re-import cleanly rather than faking live sync.
4. **"How do you know a route is actually step-free?"**
   - *Vulnerability*: Wrong accessibility metadata is worse than none.
   - *Mitigation*: Highlight WAYMARK's tri-state `StepFreeStatus` (`confirmed` with mandatory `basis` text, `not-step-free`, and `unknown` conservatively excluded from step-free routes).
5. **"Isn't Team Pass insecure if it's just a JSON file?"**
   - *Vulnerability*: Anyone who gets the file can read that team's workspace and meeting point.
   - *Mitigation*: Document honestly (per `src/contracts/documents.ts`) that a Team Pass is a scoped bearer file containing *only one team's data*, not a login system, and that it prevents bulk roster leakage into public event files.

## 4. Overstated Claims to Avoid

Never claim any of the following in docs, slides, UI copy, or pitches:
- *"Invents indoor navigation"* or *"replaces GPS/beacons indoors."*
- *"Real-time live tracking"* or *"live crowd/congestion routing."*
- *"Guaranteed wheelchair accessibility"* (only *organizer-confirmed* step-free edges with an explicit audit basis).
- *"Real-time cloud synchronization"* (unless `mode: "shared"` is actually implemented and verified).
- *"AI-powered navigation"* (the core compiler, router, coverage checker, and diff engine are deterministic algorithms—which is a *strength*, not a weakness).
- *"Tested with real attendees"* or *"deployed at [real campus]"* unless an actual documented user trial is conducted.

## 5. Essential User-Validation Experiments (Before Calling It Production-Ready)

1. **Authoring Time Benchmark**: Ask 3–5 student event organizers (unfamiliar with WAYMARK) to model a 15–25 node venue from a paper floorplan and compile signs. Measure time-to-first-sign-pack and error rate vs. Canva/PowerPoint.
2. **Sign Comprehension Hallway Test**: Print 5–6 compiled A3/A4 signs (directional, floor-transition, closure notice) and run a 10-minute physical walk test with 5 naive participants in a real multi-floor building. Record hesitation points, arrow misreads (especially `straight` vs. `upstairs`), and QR scan distance.
3. **Disruption Turnaround Drill**: Hand an organizer a live disruption (1 closed corridor + 1 moved workshop) and time how quickly they apply `VenueChange`, identify the exact physical signs to swap, and verify zero broken routes.
4. **Accessibility Honesty Check**: Verify that users immediately understand the difference between *"Step-Free Confirmed"* and *"No Confirmed Step-Free Route (Unverified / Stairs Only)"* without mistaking `unknown` for accessible.

## 6. Features to Omit If Time Becomes Limited

If engineering time tightens, **cut these first** to protect the core compiler and reliability:
1. **Shared Cloud Backend (`mode: "shared"`) & User Auth**: Keep `mode: "local"` + static JSON export/import rock-solid rather than shipping a half-baked server.
2. **Visual Drag-and-Drop CAD / Polygon Space Editor**: Spaces are presentation-only; prioritize reliable node/edge editing and clear SVG rendering over complex polygon drawing tools.
3. **Rich Multi-Theme Signage Customizer**: One crisp, high-contrast Swiss-typographic print template beats five mediocre themes.
4. **Team Pass Live Editing / Sync**: Static Team Pass import and viewing (workspace + timestamped meeting point) is sufficient to prove the privacy boundary.
5. **Animated 3D Floor Maps or Turn-by-Turn Voice Guidance**: Clean 2D floor plans and concise English step cards are clearer, faster, and more reliable on low-end mobile browsers.
