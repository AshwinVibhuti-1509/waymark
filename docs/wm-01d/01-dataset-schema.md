# WAYMARK — Demonstration Dataset & Schema Documentation (WM-01D)

## 1. Fictional Demonstration Event Overview

- **Event Name**: **KINETICA 2027** (`id: "kinetica-2027"`)
- **Venue**: **Veridian Civic Tech Pavilion (Fictional)** — an original three-building civic technology festival campus with an open-air Central Plaza.
- **Explicit Non-Realism Notice**: This dataset does **not** represent any real college, university, or technology campus. All buildings, rooms, coordinates, distances, durations, team names, and participant aliases are fictional and illustrative.
- **Event Window**: `2027-02-12T08:30:00+05:30` to `2027-02-13T20:30:00+05:30` (`timeZone: "Asia/Kolkata"`).
- **Origin Tag**: `origin.kind = "demonstration"` with a mandatory disclosure notice, and every `TeamMember` has `fictional: true` per `src/contracts/team.ts` and `src/contracts/validation.ts` (`real-person-in-demonstration`).

## 2. Delivered JSON Artifacts

All four files reside in `src/demo/` and conform strictly to the TypeScript contracts in `src/contracts/*.ts` and the strict Zod schemas in `src/core/validation/schema.ts`:

| File | Contract Type | Format Discriminator | Privacy Boundary | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `src/demo/waymark-demo-project.json` | `ProjectDocument` | `waymark.project` (`schemaVersion: 1`) | **Private (Organizer)** | Complete organizer workspace including `event`, `plan`, `installed: null`, `publication`, and all 4 fictional `teams`. |
| `src/demo/waymark-demo-event.json` | `PublishedEventDocument` | `waymark.event` (`schemaVersion: 1`) | **Public (Attendee)** | Public attendee-safe event export (`revision: 1`). Contains zero team names, rosters, or workspace assignments. |
| `src/demo/waymark-demo-team-pass-solaris.json` | `TeamPassDocument` | `waymark.team-pass` (`schemaVersion: 1`) | **Scoped (Single Team)** | Pass for fictional team **Solaris Grid** (`dest-pod-alpha`, voluntary meeting point at `dest-cafeteria`). |
| `src/demo/waymark-demo-team-pass-kestrel.json` | `TeamPassDocument` | `waymark.team-pass` (`schemaVersion: 1`) | **Scoped (Single Team)** | Pass for fictional team **Kestrel Labs** (`dest-pod-beta`, voluntary meeting point at `dest-mentor-lounge`). |

> **Integration Status**: These JSON documents have been validated against `src/core/validation/schema.ts` (strict Zod schema parsing) and independent graph integrity checks. Full runtime integration with the WAYMARK core compiler, routing engine, and UI has **not** been claimed or executed by WM-01D because those modules are owned by other agents.

## 3. Graph Summary & Internal Consistency

- **Buildings (3)**: `bldg-north` (North Hall), `bldg-east` (East Foundry), `bldg-south` (South Commons), plus open-air `fl-site-0` (`buildingId: null`).
- **Floors (7)**: Level 0 across Central Plaza and all three buildings (`fl-site-0`, `fl-north-0`, `fl-east-0`, `fl-south-0`); Level 1 across all three buildings (`fl-north-1`, `fl-east-1`, `fl-south-1`).
- **Spaces (10)**: Drawn presentation polygons for plazas, halls, workshops, exhibition hall, cafeteria, and quiet loft.
- **Navigation Nodes (46)**:
  - `fl-site-0`: 6 nodes (`n-main-gate`, `n-plaza-hub`, `n-plaza-east-jct`, `n-plaza-south-jct`, `n-plaza-west-walk`, `n-east-exit-gate`)
  - `fl-north-0`: 9 nodes (`n-north-south-door`, `n-north-atrium`, `n-reg-desk`, `n-help-desk`, `n-auditorium`, `n-north-east-jct`, `n-north-stairs-0`, `n-north-ramp-0`, `n-north-restrooms`)
  - `fl-north-1`: 6 nodes (`n-north-stairs-1`, `n-north-ramp-1`, `n-north-l1-jct`, `n-workshop-alpha`, `n-workshop-beta`, `n-skybridge-west`)
  - `fl-east-0`: 9 nodes (`n-east-west-door`, `n-east-south-door`, `n-east-foyer`, `n-hack-arena`, `n-east-corridor-mid`, `n-east-stairs-0`, `n-east-lift-0`, `n-east-svc-lift-0`, `n-pod-d`)
  - `fl-east-1`: 9 nodes (`n-skybridge-east`, `n-east-l1-jct`, `n-east-stairs-1`, `n-east-lift-1`, `n-east-svc-lift-1`, `n-mentor-lounge`, `n-pod-a`, `n-pod-b`, `n-pod-c`)
  - `fl-south-0`: 5 nodes (`n-south-north-door`, `n-south-foyer`, `n-exhibition`, `n-cafeteria`, `n-south-stairs-0`)
  - `fl-south-1`: 2 nodes (`n-south-stairs-1`, `n-quiet-loft`)
- **Navigation Edges (56)**:
  - **Bidirectional (`direction: "both"`)**: 54 edges covering corridors, doorways, outdoor paths, stairs, ramp, and lifts.
  - **Directed (`direction: "forward"`)**: 2 explicit one-way exit edges:
    - `e-aud-side-exit`: `n-auditorium` → `n-plaza-west-walk` (with 2 `bends` routing cleanly outside North Hall).
    - `e-east-pod-d-exit`: `n-pod-d` → `n-east-exit-gate`.
- **Destinations (17)**: All `enabled: true` across categories `registration`, `help`, `stage`, `facilities`, `workshop`, `workspace`, `mentoring`, `other`, `food`, and `exit`.
- **Activities (6)**: Scheduled festival sessions mapped to destinations (`act-opening-keynote`, `act-hack-kickoff`, `act-ws-edge-ai`, `act-ws-civic-data`, `act-mentor-hours`, `act-expo-demos`).
- **Checkpoints (6)**: Printed QR start nodes with explicit `facing` headings (`cp-main-gate`, `cp-registration`, `cp-plaza-hub`, `cp-east-foyer`, `cp-south-foyer`, `cp-east-l1`).

## 4. Coordinate, Distance, and Duration Conventions (Illustrative)

1. **Unified Coordinate System**: Per `src/contracts/units.ts`, all floors and buildings share one SVG-like `(x, y)` plane (`x` right, `y` down; `0° = up`, `90° = right`, `180° = down`, `270° = left`). Vertically stacked landings (e.g., `n-east-lift-0` and `n-east-lift-1` at `(860, 460)`) share identical `(x, y)` coordinates across levels.
2. **Illustrative Scale**: **All `distance` (metres) and `duration` (seconds) values in this demonstration dataset are illustrative**, not surveyed real-world measurements. To keep the fictional venue internally consistent:
   - Every same-level edge's `distance` equals its polyline length (including `bends`) divided by `10 diagram units/m`, rounded to `0.1 m`.
   - Every same-level edge's `duration` is computed at `1.25 m/s` (minimum `2 s`), and `cost` is the rounded integer metre value.
   - Vertical edges use illustrative fixed physical allowances: stairs (`8.5–9.0 m`, `14 s`, `cost: 12`), switchback ramp (`42.0 m`, `38 s`, `cost: 42`), main lift (`4.5 m`, `28 s` including wait/doors, `cost: 22`), service lift (`4.5 m`, `35 s`, `cost: 30`).
   - Application code must still obey `src/contracts/units.ts` and **never** derive distances from `(x, y)` at runtime; these fields are supplied explicitly on each edge.

## 5. Accessibility (`stepFree`) Coverage Matrix

| Connection / Route Class | `stepFree.status` | Edge IDs | Purpose in Demonstration |
| :--- | :--- | :--- | :--- |
| Primary corridors, doorways, outdoor paths | `confirmed` | 48 same-level edges | Enables full ground-floor and inter-building step-free routing. |
| North Hall Accessible Ramp (L0 ↔ L1) | `confirmed` | `e-north-ramp-01` | Confirmed step-free access to Workshops Alpha & Beta and Level 1 Skybridge. |
| East Foundry Main Glass Lift (L0 ↔ L1) | `confirmed` | `e-east-lift-01` | Confirmed step-free access to Mentor Lounge and Team Pods Alpha, Beta, Gamma. |
| East Foundry Service Lift (L0 ↔ L1) | `unknown` | `e-east-svc-lift-01` | Exercises the `unknown` accessibility state (excluded from `step-free` routing; surfaced in `unverifiedEdgeIds` if the Main Lift is closed). |
| North, East, and South Staircases | `not-step-free` | `e-north-stairs-01`, `e-east-stairs-01`, `e-south-stairs-01` | Faster `standard` routes; strictly excluded from `step-free` routing. |

- **Verified Reachable Step-Free Route**: `cp-registration` (`n-reg-desk`) → `dest-hack-arena` (`n-hack-arena`) is confirmed step-free both via the Covered Link Corridor (`83.2 m`, `cost: 83`) and via the Central Plaza detour (`95.0 m`, `cost: 94`). `n-reg-desk` → `dest-pod-alpha` is also confirmed step-free via `e-east-lift-01` (`117.4 m`, `cost: 135`).
- **Destination Without Confirmed Step-Free Route**: `dest-quiet-loft` (`n-quiet-loft`, South Commons Level 1) is reachable **only** via `e-south-stairs-01` (`not-step-free`). Under the `step-free` profile, routing must fail with `no-confirmed-step-free-route` (`unverifiedEdgeIds: []`).

## 6. Contract Conformance Summary

| Contract File | Conformance Details |
| :--- | :--- |
| `src/contracts/ids.ts` | Every ID matches `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, `<= 64` chars, no colons. |
| `src/contracts/venue.ts` | Level-changing edges use only `stairs`, `lift`, `ramp`, have `exitHeading`, and omit `bends`. Same-level edges omit `exitHeading`. |
| `src/contracts/event.ts` | `EventConfig` contains zero team fields; `origin.kind === "demonstration"`. |
| `src/contracts/team.ts` | All 4 teams reside only in `ProjectDocument.teams` (and individual `TeamPassDocument` files); all 11 members have `fictional: true`. |
| `src/contracts/signage.ts` | `SignagePlan` targets all 6 checkpoints, 10 primary destinations, and both `standard` and `step-free` profiles. |
| `src/contracts/documents.ts` | Strict top-level shapes for `waymark.project`, `waymark.event`, and `waymark.team-pass`. |
