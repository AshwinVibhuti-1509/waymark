# Architecture

WAYMARK is a static web app. All computation runs in the browser, in a pure TypeScript
engine that knows nothing about the interface.

## Data flow

```mermaid
flowchart LR
  file[Project file or browser storage] -->|parseProject| project[ProjectDocument]
  project -->|buildVenueModel| model[VenueModel]
  model -->|compileSignage| signs[SignageSpecification]
  signs -->|checkCoverage| coverage[CoverageResult]
  model -->|findRoute| route[RouteResult]
  installed[Installed signage inputs] -->|assessDisruption| report[DisruptionReport]
  model --> report
  project -->|publishProject| event[PublishedEventDocument: no teams]
  project -->|createTeamPass| pass[TeamPassDocument: one team]
  event --> go[WAYMARK Go]
  pass --> go
```

Everything left of `buildVenueModel` is source data and can be saved. Everything the engine
returns is computed and is never saved. A stored result could disagree with the venue.

## Modules

| Module | Responsibility | May import |
| --- | --- | --- |
| `contracts` | Types, limits, id format | nothing |
| `core/validation` | Shape schemas and consistency checks | contracts |
| `core/documents` | Parse, serialize, publish, team pass, checkpoint link | contracts, validation |
| `core/graph` | Venue model, headings, turns | contracts, validation |
| `core/routing` | Cheapest routes and instructions | contracts, graph |
| `core/signage` | Sign compiler | contracts, graph, routing |
| `core/coverage` | Modeled visitor walk | contracts, graph, signage |
| `core/disruption` | Venue changes, before and after | contracts and the engine modules above |
| `services` | Storage behind `WaymarkDataService` | contracts, core |
| `organizer`, `attendee`, `components` | Studio, Go, shared interface parts | contracts, core, services, demo |
| `app` | Entry point and hash routes | all of the above |

`core/coverage` and `core/documents` are additions to the mandate's proposed tree. Coverage
is separate from input validation because they answer different questions: "do the signs
work?" and "is this file usable?".

## Organizer, attendee and team data

| Data | Studio | Published event | Team pass |
| --- | --- | --- | --- |
| Venue, destinations, activities, checkpoints, notices | yes | yes | no |
| Signage plan and installed signage | yes | no | no |
| Teams, rosters, workspaces, meeting points | all teams | **no** | own team only |

The separation is in the files themselves. `PublishedEventDocument` has no field for teams,
its parser rejects unknown fields, and `publishProject` builds it from the event alone.

What this does not provide is access control. A team pass is readable by whoever holds it.
In the bundled demonstration, all fictional teams are present in the downloaded app, and
choosing a team is a role switch, not a login. The interface must say so.

Nothing records where a person is. A meeting point is a destination someone chose, stamped
with the time it was set.

## Deployment modes

**Recommendation: ship Mode A alone.** With under a day left and no infrastructure
authorized, there is no time to build server-side authorization and test it properly, and
an untested version would be worse than none.

Mode A, local: static hosting, projects in browser storage, files for import and export.
An event reaches other devices in one honest way: export the published event, commit it as
`public/events/{eventId}.json` and redeploy. Checkpoint QR codes then open it on any phone.
The demonstration event uses this path. Without it, an attendee must import the file.

Mode B, shared service: not built. `WaymarkDataService` is the seam: another implementation
returned by `createDataService` replaces storage without touching the interface, and
`capabilities` tells the interface what it may claim. Mode B would need server-enforced
team access, unguessable credentials, expiry of meeting points, and the owner's approval.

## Trade-offs

| Decision | Reason | Cost |
| --- | --- | --- |
| Integer routing costs | Sums are exact, so ties break the same way everywhere | Organizers cannot enter 1.5 |
| One x/y system for the whole venue | Turns work through a building's front door | Floors must be drawn aligned |
| Installed signs stored as compiler inputs | Files never carry computed results that could be wrong | Files are larger; the compiler version matters |
| Branded ids | A destination id cannot be passed as a node id | `asId` needed for literals |
| Strict parsing, unknown fields rejected | Typos and leaked data surface at once | Any new field needs a contract change |
| Hash routes | No server rewrites | `#` in links |
| Drafts with errors can be opened | Organizers can save unfinished work | Callers must check `issues` |

## Limits of the approach

The map is only as true as the organizer's data. The visitor model checks that directions
are complete, not that people will notice or follow them. Costs are weights, not distances.
Step-free status is what the organizer confirmed, not a certification. Do not use WAYMARK
for evacuation or life-safety.
