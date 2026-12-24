# Contract digest

The short version for writing mandates and starting work. Types: `src/contracts/`.
Semantics: `docs/CONTRACTS.md`. Ownership and rules: `AGENTS.md`. Baseline: tag `wm00-baseline`.
Changes since the baseline: `CONTRACT_CHANGES.md`. How to call it: `FRONTEND_INTEGRATION.md`.

## Engine: import from `src/core`

```ts
// Documents and geometry
parseProject(text): ParseResult<ProjectDocument>
parsePublishedEvent(text): ParseResult<PublishedEventDocument>
parseTeamPass(text): ParseResult<TeamPassDocument>
serializeDocument(document): string
validateEvent(event) / validateProject(project): readonly ValidationIssue[]
publishProject(project, publishedAt): Result<{ document: PublishedEventDocument; project: ProjectDocument }>
createTeamPass(project, teamId): TeamPassDocument | null
checkpointLink(appUrl, eventId, checkpointId): string
readCheckpointLink(text): { eventId; checkpointId } | null
buildVenueModel(event): Result<VenueModel>
headingBetween(a, b): HeadingDegrees | null
relativeTurn(facing, heading): RelativeTurn
edgeHeadings(edge, from, to, startNodeId, changesLevel): { departure; arrival }
changesLevel(model, edge): boolean
signFaceId(nodeId, approach): SignFaceId

// Navigation compiler
findRoute(model, query): RouteResult
compileSignage(model, plan): SignageSpecification
checkCoverage(model, signage, query): CoverageResult
applyVenueChanges(event, changes): Result<EventConfig>
compareSignage(before, after): SignageDifference
assessDisruption({ model, plan }, { model, plan }): DisruptionReport
onwardOptions(model, nodeId, approach): readonly Connection[]
explainRouteFailure(model, reason) / explainNavigationFailure(model, failure): string
```

`src/services`: `createDataService(): WaymarkDataService`.
`src/demo`: `demoProject` (WM-01D). `src/organizer`: `StudioApp`. `src/attendee`:
`GoApp({ scanned })`.

## Source data

```ts
EventConfig  { id, name, timeZone, startsAt, endsAt, origin, venue, destinations, activities, checkpoints, notices }
Venue        { name, buildings, floors, spaces, nodes, edges }
Floor        { id, buildingId | null, level, label }          // null = outdoors
NavigationNode { id, floorId, kind, name, position {x, y}, spaceId?, landmark? }
NavigationEdge { id, from, to, direction: 'both' | 'forward', kind, cost, availability, stepFree,
                 bends?, exitHeading?, distance?, duration?, landmark? }
stepFree     confirmed { basis } | not-step-free | unknown
availability open | closed { reason? }
Destination  { id, nodeId, name, category, enabled, description?, keywords? }
Activity     { id, title, destinationId, startsAt, endsAt, status, host?, description? }
Checkpoint   { id, nodeId, name, facing: degrees | null }
Team         { id, name, workspaceId | null, members, meetingPoint | null }     // private
SignagePlan  { checkpointIds, destinationIds, profiles, overrides }
SignOverride suppress-face | suppress-direction | add-direction
VenueChange  close-edge | reopen-edge | add-edge | remove-edge | set-edge-cost |
             move-destination | disable-destination | enable-destination | move-activity
ProjectDocument { event, plan, installed | null, publication, teams }           // organizer only
```

## Computed data

```ts
RouteResult   found { nodeIds, edgeIds, totalCost, distance, duration, steps } | already-there | failed { reason }
reason        unknown-origin | unknown-destination | destination-disabled |
              unreachable { closedEdgeIds } | no-confirmed-step-free-route { unverifiedEdgeIds }
SignFace      { id, nodeId, approach, facing, checkpointId, directions }
SignDirection { outgoingEdgeId, turn | null, heading | null, transition | null, items }
VisitorWalk   { checkpointId, destinationId, profile, steps, outcome: arrived | failed { failure } }
failure       missing-direction | conflicting-directions | loop | blocked | dead-end | destination-disabled |
              unknown-checkpoint | unknown-destination
SignDifference unchanged | modified | required | obsolete
```

## Rules that cause bugs when forgotten

1. `y` grows down. Headings: 0 up, 90 right, clockwise. One x/y system for all floors.
2. Left and right need a facing. `turn: null` means unknown: show a map direction or name the
   next place.
3. `cost` is a unitless integer. It is not metres or minutes. Show distance or time only when
   `status` is `measured`.
4. `unknown` step-free status is unverified. Never show it as accessible.
5. `ParseResult.ok` means readable, not valid. Check `issues` for errors.
6. Build a new `VenueModel` after every edit. `model.outgoing` includes closed edges.
7. Never save computed results. Recompute them.
8. A sign is a face: one node **and** one approach.
9. Outdated signs come from comparing `installed` with the current event and plan.
10. No team data in `EventConfig`, URLs or QR codes. Activities have no position; their
    destination does.
11. Ids match `^[a-z0-9]+(-[a-z0-9]+)*$`, at most 64 characters, unique per kind. Files with
    unknown fields are rejected.

## Backend

Mode A only: static site, browser storage, files. Events reach other devices as
`public/events/{eventId}.json` in the deployment. No accounts, no syncing. The optional use of a
visitor's own location stays on their device: `docs/NAVIGATION.md`.
