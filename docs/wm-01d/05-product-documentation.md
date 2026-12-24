# WAYMARK — Product Documentation Draft (WM-01D)

> **Draft Status**: This documentation describes the WAYMARK product architecture and intended workflows aligned with `src/contracts/*.ts`. It does **not** claim verified completion of software features implemented by other agents.

---

## 1. Real-World Problem

Hackathons, college festivals, and multi-building technology conferences operate in unfamiliar, temporarily repurposed venues. Organizers typically produce paper directional signs manually in slide editors or design tools the night before an event. When a corridor closes, a workshop moves rooms, or a volunteer misses a junction, physical signs quickly become contradictory or stale, and attendees—especially first-time visitors and attendees who require confirmed step-free routes—lose time and confidence navigating between rooms.

## 2. Target Audience

- **Primary (Organizers — WAYMARK Studio)**: Student festival coordinators, hackathon operations leads, conference venue managers, and floor marshals responsible for planning, printing, auditing, and updating event wayfinding.
- **Secondary (Attendees — WAYMARK Go)**: First-time event attendees, hackathon participants, mentors, speakers, and visitors who need clear turn-by-turn directions, schedule-to-room lookup, confirmed step-free routes, or team workspace orientation without installing an app or sharing live location data.

## 3. Product Purpose

WAYMARK is an **event navigation compiler**. Instead of treating physical signs and mobile directions as separate manual artifacts, WAYMARK compiles both from a single computational venue graph, checks directional signage coverage deterministically before printing, and computes minimal physical sign revisions when venue disruptions occur.

## 4. Organizer Workflow (WAYMARK Studio)

1. **Model the Venue Graph**: Define buildings, floors, nodes (entrances, junctions, rooms, landings), directed or bidirectional edges, explicit accessibility verification (`confirmed`, `not-step-free`, or `unknown`), destinations, scheduled activities, and QR checkpoints.
2. **Author a Signage Plan**: Select which checkpoints, destinations, and route profiles (`standard`, `step-free`) must be signed.
3. **Compile & Inspect Coverage**: Run the signage compiler to generate approach-aware `SignFace` specifications and run deterministic coverage inspection to catch missing directions, conflicts, loops, or unverified step-free gaps before printing.
4. **Export & Record Baseline**: Print signage sheets (with application-generated checkpoint QR codes) and record the installed baseline (`InstalledSignage`).
5. **Respond to Disruptions**: When an edge closes or an activity relocates, apply a `VenueChange`, inspect the `DisruptionReport` diff to see exactly which physical signs changed (`modified`, `required`, `obsolete`), reprint only those signs, and publish an updated `PublishedEventDocument`.

## 5. Attendee Workflow (WAYMARK Go)

1. **Start at a Checkpoint**: Scan a physical WAYMARK checkpoint QR sign (or select a starting checkpoint/node) to establish known location and facing orientation.
2. **Choose a Destination or Activity**: Search by room name, category, keyword, or scheduled activity, and optionally enable the **Step-Free** routing profile.
3. **Follow Turn-by-Turn Steps**: Read clear relative-turn instructions (`straight`, `left`, `right`), floor transitions, and visible landmarks. If no confirmed step-free route exists, WAYMARK explicitly reports that fact rather than guessing through `unknown` edges.
4. **Optional Team Pass**: If the attendee holds a private `TeamPassDocument` for their team, they can view their assigned team workspace and any voluntarily set, timestamped team meeting point.

## 6. Navigation Compiler Concept

WAYMARK treats a venue's physical wayfinding like a compiled build:
- **Source Code**: `EventConfig` (venue graph, destinations, activities, checkpoints) + `SignagePlan` (including manual `SignOverride` patches).
- **Compiler Pass**: Deterministic shortest-path routing per `(checkpoint, destination, profile)` emits approach-keyed `SignFace` objects (`${nodeId}:edge:${edgeId}` or `${nodeId}:checkpoint:${checkpointId}`), ensuring left/right arrows always match the direction a visitor is actually facing.
- **Static Analysis (Coverage Inspection)**: A deterministic graph-walk checker verifies that a visitor following only the compiled signs (and single-exit `only-way` continuations) reaches every planned destination without hitting missing directions, conflicts, loops, or blocked edges.
- **Incremental Rebuild (Disruption Diff)**: Comparing a new compilation against `InstalledSignage` compares printed sign content (arrows, labels, profiles, floor transitions) so organizers replace only signs whose printed output actually changed.

## 7. Physical and Digital Signage Integration

- Every physical checkpoint sign anchors digital navigation in **WAYMARK Go** without requiring Bluetooth beacons, Wi-Fi fingerprinting, or GPS indoor positioning.
- Physical directional signs carry stable `SignFaceId` footers and revision numbers that match the organizer's compiled signage list in **WAYMARK Studio**.
- When disruptions occur, the same `VenueChange` updates both the digital attendee event document (`waymark.event`) and the organizer's physical reprint diff list.

## 8. Privacy Boundaries

WAYMARK enforces structural privacy separation at the document-contract level (`src/contracts/documents.ts`, `src/contracts/event.ts`, `src/contracts/team.ts`):
- **Public Event (`waymark.event`)**: Contains only venue topology, destinations, activities, checkpoints, and notices. Strict schema validation rejects unknown fields so team rosters cannot leak into public event files.
- **Private Project (`waymark.project`)**: Held only by organizers; contains all teams and working signage state.
- **Scoped Team Pass (`waymark.team-pass`)**: Contains data for **one** team only. It is a bearer file, not an authentication system, and must be described honestly as such.
- **No Live Tracking**: WAYMARK does not collect continuous GPS, Bluetooth, or indoor telemetry. A team's `MeetingPoint` is a voluntarily chosen destination with an explicit `setAt` timestamp—never a live position.
- **Local Mode Honesty**: Per `src/contracts/services.ts`, local browser storage (`mode: "local"`) does not synchronize across devices and provides no server-side authorization.

## 9. Known Limitations

- **Manual Graph Authoring**: Organizers must accurately model nodes, headings, and accessibility statuses; graph errors produce incorrect signs.
- **No Live Synchronization in Local Mode**: Unless a shared backend (`mode: "shared"`) is implemented and deployed, publishing an event updates only the local browser or static exported JSON files.
- **No Real-Time Crowd or Queue Awareness**: Routing uses organizer-supplied static `cost` values and manual closures; it does not sense congestion automatically.
- **Deterministic Coverage Is Not Behavioral Simulation**: Coverage inspection proves logical completeness of directions under the visitor model; it does not guarantee every human will notice a poorly placed physical sign.
- **Accessibility Depends on Verification**: Edges marked `unknown` are conservatively excluded from `step-free` routing until an organizer inspects and confirms them.

## 10. Deployment Instructions Template

> *Fill in verified build outputs and hosting targets once implementation and end-to-end verification are complete.*

```bash
# 1. Verify Node.js version (requires Node >= 22.12 per package.json)
node -v

# 2. Install dependencies
npm ci

# 3. Run typecheck and automated test suites
npm run typecheck
npm test
# npm run test:browser   # Run after Playwright browsers are installed

# 4. Build static production bundle
npm run build

# 5. Preview locally before publishing
npm run preview
```

- **Static Event Publishing (Local / Static Hosting Mode)**: Place exported `PublishedEventDocument` JSON files at `/events/{eventId}.json` under the static hosting root (`public/events/{eventId}.json` prior to build) so WAYMARK Go can fetch them in read-only mode.
- **Environment Variables / Backend**: *[None required for local static mode; document API endpoints and auth only if `mode: "shared"` is implemented.]*

## 11. Responsible AI Disclosure Template

> *Complete with exact tool versions and human review sign-offs prior to submission.*

- **AI Assistance Scope**: AI coding and design assistants were used during development for *[specify: e.g., demonstration venue dataset authoring, documentation drafting, SVG specimen layout, and/or software implementation modules]*.
- **Deterministic Core**: WAYMARK's core navigation, signage compilation, coverage inspection, and disruption diffing are designed as deterministic TypeScript algorithms—**not** probabilistic LLM outputs—so venue routing and accessibility guarantees remain repeatable and auditable.
- **Human Verification & Accountability**: All fictional demonstration data, accessibility claims, signage specifications, and code changes are subject to human review and automated schema/test verification. No AI-generated claims of live deployment, user studies, or unexecuted tests are permitted in project submissions.
- **Data Privacy**: No real personal information, real attendee rosters, or private campus floor plans were provided to AI tools or embedded in the demonstration package.
