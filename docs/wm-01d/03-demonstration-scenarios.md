# WAYMARK — Six Demonstration Scenarios (WM-01D)

> **Verification Boundary**: All expected outcomes below are **test hypotheses** derived from the `KINETICA 2027` graph dataset (`src/demo/waymark-demo-project.json`) and the TypeScript contracts (`src/contracts/*.ts`). They are **not** verified end-to-end application test results until executed against the implemented WAYMARK compiler, coverage inspector, and UI.

---

## Scenario A — First-Time Attendee Navigating from Registration to Hack Arena

- **User Persona**: First-time attendee arriving at **Registration Desk** (`cp-registration`, node `n-reg-desk`, `facing: 90°`) with a newly collected badge.
- **Trigger**: Attendee scans checkpoint `cp-registration` in WAYMARK Go and selects destination `dest-hack-arena` (**Hack Arena**, node `n-hack-arena`).
- **Intended Graph Properties**:
  - Shortest path crosses two buildings on Level 0 (`fl-north-0` → `fl-east-0`) through the Covered Glass Link Corridor (`e-link-corridor`).
  - All 5 edges on the primary path have `stepFree.status === "confirmed"`, so `standard` and `step-free` profiles yield the same route.
  - Because `cp-registration.facing === 90°`, the first step (`n-reg-desk` → `n-north-atrium`, heading `90°`) has a well-defined `turn: "straight"`.
- **Expected Outcome (Test Hypothesis)**:
  - `RouteResult.status === "found"` for both `standard` and `step-free`.
  - Node sequence: `n-reg-desk` → `n-north-atrium` → `n-north-east-jct` → `n-east-west-door` → `n-east-foyer` → `n-hack-arena`.
  - Edge sequence: `e-atrium-reg` → `e-atrium-ne-jct` → `e-link-corridor` → `e-east-link-foyer` → `e-east-foyer-arena`.
  - Illustrative totals: `totalCost: 83`, `distance: { status: "measured", value: 83.2 }`, `duration: { status: "measured", value: 66 }`.

---

## Scenario B — Organizer Generating a Complete Directional Signage Package

- **User Persona**: Festival operations lead preparing print-ready wayfinding sheets in **WAYMARK Studio** before doors open.
- **Trigger**: Organizer loads `src/demo/waymark-demo-project.json`, runs the signage compiler on `plan` (6 checkpoints × 10 primary destinations × 2 profiles: `standard`, `step-free`), runs directional coverage inspection, and records the baseline as `installed`.
- **Intended Graph Properties**:
  - Clean baseline with `overrides: []` and all 56 edges `availability.status === "open"`.
  - 9 of 10 planned destinations are reachable in both `standard` and `step-free` profiles; `dest-quiet-loft` is reachable in `standard` only (`e-south-stairs-01` is `not-step-free`).
  - Multi-floor destinations (`dest-workshop-alpha`, `dest-workshop-beta`, `dest-mentor-lounge`) produce divergent `standard` (stairs) vs. `step-free` (ramp/lift) arrows on shared sign faces.
- **Expected Outcome (Test Hypothesis)**:
  - `SignageSpecification.conflicts` is empty (`[]`).
  - `SignageSpecification.unsigned` contains exactly the 6 journeys `(cp-*, dest-quiet-loft, step-free)` with `reason.code === "no-confirmed-step-free-route"` and `unverifiedEdgeIds: []`.
  - Coverage inspection (`CoverageResult`) reports `arrived` for all reachable `(checkpoint, destination, profile)` walks with zero `missing-direction`, `conflicting-directions`, `loop`, or `dead-end` failures.
  - Recording `installed` snapshots the baseline `event` and `plan` so later disruptions (Scenarios D and E) compute minimal physical sign diffs.

---

## Scenario C — Missing Sign at an Important Decision Point

- **User Persona**: Volunteer floor marshal discovers during pre-event walkthrough that the directional sign at **North-East Link Junction** (`n-north-east-jct`) facing visitors arriving from North Atrium (`e-atrium-ne-jct`) was never hung.
- **Trigger**: Organizer records a `SignOverride` in `plan.overrides` and runs coverage inspection:
  ```json
  {
    "kind": "suppress-face",
    "nodeId": "n-north-east-jct",
    "approach": { "kind": "edge", "edgeId": "e-atrium-ne-jct" }
  }
  ```
- **Intended Graph Properties**:
  - `n-north-east-jct` has degree 3 (`e-atrium-ne-jct`, `e-link-corridor`, `e-ne-jct-n-ramp`), meaning an approaching visitor has **two** onward options (`e-link-corridor` straight to East Foundry; `e-ne-jct-n-ramp` left to North Accessible Ramp) and cannot rely on the `only-way` fallback rule.
- **Expected Outcome (Test Hypothesis)**:
  - `SignageSpecification.faces` omits `n-north-east-jct:edge:e-atrium-ne-jct`.
  - Coverage inspection detects deterministic `NavigationFailure` entries with `code: "missing-direction"`, `nodeId: "n-north-east-jct"`, `signFaceId: null`, and `optionEdgeIds: ["e-link-corridor", "e-ne-jct-n-ramp"]` for journeys traversing that junction (including `cp-registration` → `dest-hack-arena` and `cp-registration` → `dest-workshop-alpha` under `step-free`).
  - Removing the override and re-running inspection clears those failures.

---

## Scenario D — Ordinary Corridor Closure Requiring Route Recalculation

- **User Persona**: Operations lead receives a report that the **Covered Glass Link Corridor** (`e-link-corridor`) must be closed for cable safety inspection.
- **Trigger**: Organizer applies a `VenueChange` in WAYMARK Studio and compares against the Scenario B `installed` baseline:
  ```json
  {
    "kind": "close-edge",
    "edgeId": "e-link-corridor",
    "reason": "Temporary cable safety inspection"
  }
  ```
- **Intended Graph Properties**:
  - `e-link-corridor` is the primary ground-floor bridge between North Hall and East Foundry, but Central Plaza (`e-plaza-north-door` → `e-plaza-east` → `e-plaza-east-door`) provides a complete, confirmed step-free ground detour, and the Level 1 Skybridge (`e-skybridge-ne`) provides an upper-level alternate.
  - No destination becomes unreachable.
- **Expected Outcome (Test Hypothesis)**:
  - `DisruptionReport.unreachableDestinationIds` is empty (`[]`).
  - `cp-registration` → `dest-hack-arena` (both `standard` and `step-free`) reroutes via `n-reg-desk` → `n-help-desk` → `n-north-south-door` → `n-plaza-hub` → `n-plaza-east-jct` → `n-east-south-door` → `n-east-foyer` → `n-hack-arena` (illustrative `totalCost: 94`, `95.0 m`, `76 s` — an increase of `+11.8 m` / `+10 s`).
  - `DisruptionReport.signage.faces` classifies unaffected South Commons and Level 1 interior faces as `unchanged`, while flagging specific affected faces (such as `n-reg-desk:checkpoint:cp-registration`, `n-north-atrium`, `n-north-east-jct`, `n-plaza-hub`, `n-plaza-east-jct`, and `n-east-foyer`) as `modified`, `required`, or `obsolete`.
  - Organizer prints **only** the delta signage set plus temporary closure notices (`sign-closure.svg`) for `n-north-east-jct` and `n-east-west-door`.

---

## Scenario E — Activity Relocation Requiring Changes to Selected Physical Signs

- **User Persona**: Program coordinator must move **Workshop: Edge AI Prototyping** (`act-ws-edge-ai`) from **Workshop Alpha** (`dest-workshop-alpha`, 40 seats) to **Main Auditorium** (`dest-auditorium`, Ground Floor) due to high turnout, and temporarily disables `dest-workshop-alpha` while projector maintenance is performed.
- **Trigger**: Organizer applies two `VenueChange` entries in a `VenueNotice`:
  ```json
  [
    {
      "kind": "move-activity",
      "activityId": "act-ws-edge-ai",
      "destinationId": "dest-auditorium"
    },
    {
      "kind": "disable-destination",
      "destinationId": "dest-workshop-alpha"
    }
  ]
  ```
- **Intended Graph Properties**:
  - `act-ws-edge-ai` moves from `fl-north-1` (`dest-workshop-alpha`) to `fl-north-0` (`dest-auditorium`).
  - Disabling `dest-workshop-alpha` removes it from active routing and signage compilation while keeping `dest-workshop-beta` active on `fl-north-1`.
- **Expected Outcome (Test Hypothesis)**:
  - Attendee schedule lookup for `act-ws-edge-ai` in WAYMARK Go routes to `dest-auditorium` (Ground Floor, confirmed step-free) instead of Level 1.
  - `DisruptionReport.signage.faces` marks faces that listed `Workshop Alpha` (such as North Atrium, North Stairs/Ramp landings, and North Level 1 Gallery) as `modified` (removing `Workshop Alpha` while retaining `Workshop Beta`), whereas unrelated faces in South Commons and East Foundry that did not list `Workshop Alpha` remain `unchanged`.
  - `SignageSpecification.unsigned` reports `destination-disabled` if `dest-workshop-alpha` remains in `plan.destinationIds`, prompting the organizer to update the signage plan cleanly.

---

## Scenario F — Attendee Finding Assigned Team Workspace and Voluntary Meeting Point

- **User Persona**: **Nadia Varma** (fictional participant, Systems Lead for **Solaris Grid**) imports `src/demo/waymark-demo-team-pass-solaris.json` into WAYMARK Go on her phone.
- **Trigger**:
  1. From `cp-registration`, Nadia navigates to her team's assigned workspace (`team.workspaceId === "dest-pod-alpha"`, **Team Pod Alpha** on East Foundry Level 1) — testing both `standard` and `step-free` profiles.
  2. Later, Nadia checks her team's voluntary meeting point (`team.meetingPoint.destinationId === "dest-cafeteria"`, set at `2027-02-12T12:15:00+05:30` with note *"Meeting near the espresso counter before the 13:00 Edge AI workshop"*) and navigates from `n-pod-a` to `dest-cafeteria`.
- **Intended Graph Properties**:
  - Privacy separation: `waymark-demo-event.json` contains **zero** team data; `waymark-demo-team-pass-solaris.json` contains **only** Solaris Grid (never Kestrel Labs, Mosaic Civic, or Amber Circuit).
  - Standard vs. step-free route divergence for `n-reg-desk` → `n-pod-a`:
    - `standard` uses North Stairs + Level 1 Skybridge (`cost: 113`, `109.8 m`, `95 s`).
    - `step-free` stays on Level 0 through Covered Link Corridor and uses East Main Glass Lift (`cost: 135`, `117.4 m`, `118 s`).
  - Voluntary meeting point is static and timestamped (`setAt`), explicitly **not** live GPS or indoor tracking.
- **Expected Outcome (Test Hypothesis)**:
  - WAYMARK Go displays the team workspace (`Team Pod Alpha`) and voluntary meeting point (`Cafeteria`, with visible timestamp `12:15` and note) strictly from the local `TeamPassDocument`.
  - Route F1 (`n-reg-desk` → `n-pod-a`):
    - `standard`: `n-reg-desk` → `n-north-atrium` → `n-north-stairs-0` → `n-north-stairs-1` → `n-north-l1-jct` → `n-skybridge-west` → `n-skybridge-east` → `n-east-l1-jct` → `n-pod-a` (`109.8 m`, `95 s`).
    - `step-free`: `n-reg-desk` → `n-north-atrium` → `n-north-east-jct` → `n-east-west-door` → `n-east-foyer` → `n-east-lift-0` → `n-east-lift-1` → `n-east-l1-jct` → `n-pod-a` (`117.4 m`, `118 s`).
  - Route F2 (`n-pod-a` → `n-cafeteria`, `step-free`): descends via `e-east-lift-01`, crosses Central Plaza (`n-east-foyer` → `n-east-south-door` → `n-plaza-east-jct` → `n-plaza-hub` → `n-plaza-south-jct`), and enters South Commons to `n-cafeteria` (`cost: 152`, `134.4 m`, `132 s`).
