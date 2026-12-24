# Contracts

The types are in `src/contracts/` and are commented there. This page defines what the types
cannot express: conventions and algorithms that several agents must agree on. Where text and
types disagree, report it.

## 1. Kinds of data

- **Source data** is authored and saved: `venue.ts`, `event.ts`, `team.ts`, `SignagePlan`,
  `SignOverride`, `VenueChange`.
- **Computed data** comes from the engine and is never saved: everything in `routing.ts` and
  `coverage.ts`, `SignageSpecification`, `DisruptionReport`.
- **Demonstration data** has `event.origin.kind === 'demonstration'`. Show its `notice`.

## 2. Coordinates and units

- `x` grows right and `y` grows **down**, as in SVG. One system covers the whole venue, so
  floors and buildings are drawn aligned.
- Headings are degrees clockwise from up: 0 up, 90 right, 180 down, 270 left. They are
  diagram directions, not compass bearings.
- `cost` is a dimensionless integer from 1 to 1,000,000. `distance` is metres and `duration`
  is seconds; both exist only if someone measured them. Never derive either from the drawing
  or from `cost`.
- A total distance is shown only when every edge on the route has one (`MeasuredTotal`).
- Times are ISO 8601 with an offset. Display them in `event.timeZone`.

## 3. Facing and turns

The visitor's facing at a node is:

- the arrival heading of the edge they walked in on, after any bends;
- for a level-changing edge, its `exitHeading` at that end, if given;
- at a checkpoint they started from, the checkpoint's `facing`.

`relativeTurn(facing, heading)` compares facing with the departure heading of the next edge.
With d the absolute difference:

| d | Turn |
| --- | --- |
| up to 20° | straight |
| over 20° to 60° | slight-left, slight-right |
| over 60° to 120° | left, right |
| over 120°, under 160° | sharp-left, sharp-right |
| 160° or more | u-turn |

If either heading is unknown, `turn` is `null`. Then show `heading` as a map direction, or
name the next place. Never guess left or right.

An edge changes level when its endpoints' floors have different `level` values. Such an edge
has no departure heading and carries a `FloorTransition` instead.

## 4. Routing

`findRoute(model, query)` minimizes total `cost` over open edges in a permitted direction.

- `standard` uses every open edge.
- `step-free` uses only edges with `stepFree.status === 'confirmed'`.
- **Ties:** the route with fewer edges wins; then, at the first node where the candidates
  differ, the smaller edge id (plain string comparison).
- Any part of a chosen route is itself the chosen route between its ends, so all routes to
  one destination agree at every node. The sign compiler relies on this.

Failures are checked in the order of `RouteFailureReason`. Origin at the destination's node
gives `already-there`. A `no-confirmed-step-free-route` failure names the unverified edges so
the interface can say what to check; it must not present them as a usable route.

## 5. Signage compilation

`compileSignage(model, plan)`:

1. Find the route for every checkpoint × destination × profile in the plan. Failures go to
   `unsigned`; `already-there` produces nothing.
2. At each node on a route, define the **onward options**: open connections leaving in a
   permitted direction, except the edge the visitor arrived on. Count them regardless of
   profile, because a step-free visitor still sees the stairs.
3. A direction is needed at the starting checkpoint, where there is not exactly one onward
   option, and where the next edge changes level. Elsewhere the only way on is enough.
4. Put the direction on the face identified by (node, approach). Two visitors who arrive
   from different sides read different faces.
5. Apply overrides: all suppressions, then all additions. Skip stale ones. Drop faces left
   with no directions.
6. On each face, group by outgoing edge. Merge a destination's profiles into one item; its
   `source` is `override` if any part came from one. Sort directions by edge id, and items
   by label, then id.
7. Report a conflict when one face gives one destination and profile more than one edge.

`checkpointId` on a face is set exactly when its approach is a checkpoint.

## 6. Coverage: the modeled visitor

`checkCoverage(model, signage, query)` walks one visitor per checkpoint × destination ×
profile. The visitor knows only what the signs say. Repeat:

1. At the destination's node: **arrived**.
2. Same (node, approach) as before: **loop**.
3. Look up the face for (node, approach) and the directions listing this destination and
   profile. More than one outgoing edge: **conflicting-directions**.
4. Exactly one: take it. If it is closed, one-way against the visitor, or not confirmed for a
   step-free visitor: **blocked**.
5. None: count the onward options as in section 5. Zero: **dead-end**. Exactly one: take it,
   with the same **blocked** checks. Two or more: **missing-direction**.

An unknown checkpoint, unknown destination or disabled destination fails before the first step. The model says whether the information
is complete. It does not predict behaviour, so do not turn it into a "success rate".

## 7. Venue changes and outdated signs

`applyVenueChanges` edits a copy, in order, and fails as a whole if a change refers to
something missing or yields an invalid event. Closing a closed edge is allowed.

`installed` in a project holds the event and plan from which the signs on the walls were
compiled. To find outdated signs:

```ts
const report = assessDisruption(
  { model: installedModel, plan: project.installed.plan },
  { model: currentModel, plan: project.plan },
);
```

Faces are matched by id. `modified` means the **print** differs: arrow, label, profile or
floor transition. When the organizer has replaced the signs, set `installed` to the current
event and plan.

## 8. Errors and results

- Parsing returns `ParseResult`. `ok: true` can still carry errors: open the draft, but do
  not compile or publish it.
- `buildVenueModel` returns `Result<VenueModel>` and is the only way to get a model. Engine
  functions therefore never see invalid graphs. Build a new model after every edit.
- Expected outcomes are discriminated unions on `status`, `kind`, `code` or `ok`. Handle
  them with an exhaustive `switch`.
- `explainRouteFailure` and `explainNavigationFailure` turn failures into plain sentences.

## 9. Files and versions

| `format` | Contains | Audience |
| --- | --- | --- |
| `waymark.project` | everything, including all teams | organizer |
| `waymark.event` | public event | every attendee |
| `waymark.team-pass` | one team | that team |

Every file has `schemaVersion: 1`, as do the event and venue inside it. Unknown fields and
other versions are rejected. A breaking change raises the number and adds a migration in
`core/documents`. Limits are in `LIMITS`.

Checkpoint QR codes contain `{appUrl}#/go/{eventId}/at/{checkpointId}`. Build them with
`checkpointLink` and read them with `readCheckpointLink`. The ids may not exist in the loaded
event, so look them up.

## 10. Example

```ts
const parsed = parseProject(text);
if (!parsed.ok) return showIssues(parsed.issues);

const built = buildVenueModel(parsed.document.event);
if (!built.ok) return showIssues(built.issues);
const model = built.value;

const route = findRoute(model, {
  origin: { kind: 'checkpoint', checkpointId },
  destinationId,
  constraints: { profile: 'step-free' },
});

const signage = compileSignage(model, parsed.document.plan);
const coverage = checkCoverage(model, signage, parsed.document.plan);
const failed = coverage.walks.filter((walk) => walk.outcome.status === 'failed');
```

QR codes: `QRCode.create(link).modules` from `qrcode` gives the matrix. Draw it as an SVG
`<path>`; do not insert the library's SVG string.
