# Using the engine from the interface

Import functions from `src/core`, types from `src/contracts`, storage from `src/services`.
Nothing else is public. For real inputs and outputs of each function, open
`examples/outputs.json`; for a complete run, `examples/workflow.ts`.

```powershell
npm.cmd run engine:demo
```

## Load, edit, save

```ts
const service = createDataService();               // once, at startup

const loaded = parseProject(await file.text());    // import; check file.size first
if (!loaded.ok) return showIssues(loaded.issues);  // keep the current project
setProject(loaded.document);                       // may still contain errors, see below

await service.projects.save(project);              // explicit; returns ok or an error code
const text = serializeDocument(project);           // export
```

Keep the `ProjectDocument` as your state and replace it on every edit. Never modify it in
place. "Reset to the demonstration" is `parseProject(demoProject.text)`.

At startup, open the first entry of `service.projects.list()` (newest first), else the
demonstration. The demonstration contains every team, so Go must not import it, directly or
through Studio.

## Derive everything else

```ts
const built = useMemo(() => buildVenueModel(project.event), [project.event]);
const signage = useMemo(
  () => (built.ok ? compileSignage(built.value, project.plan) : null),
  [built, project.plan],
);
```

If `built.ok` is false, show `built.issues` and keep the map editable. `issue.path` leads to
the entity: `['event', 'venue', 'edges', 3, 'cost']`. Do not store derived results.

## What to draw

| Interaction | Call | Use |
| --- | --- | --- |
| Trace a route | `findRoute` | `nodeIds`, `edgeIds`, `steps[].text`; follow each edge's `bends` |
| Place signs | `compileSignage` | `faces[]`: position from `nodeId`, rotation from `facing` |
| Arrow on a sign | | `turn`; if null, `transition`; if null, `heading` as a map direction |
| Lost visitor test | `checkCoverage` | replay `walk.steps`, then stop where `outcome.failure` says |
| Remove a sign | add a `suppress-face` override to `project.plan` | compile and check again |
| Close a corridor | `applyVenueChanges` | put the returned event into the project |
| Outdated signs | `assessDisruption` | colour by `signage.faces[].status`; list `journeys` |
| Explain a failure | `explainRouteFailure`, `explainNavigationFailure` | show as text |

`failure` has a `nodeId` except for `loop` (`cycleNodeIds`) and failures before the first step.

**Before and after.** When the organizer confirms that signs are on the walls, save
`installed: { recordedAt, compilerVersion: COMPILER_VERSION, event, plan }`. From then on,
compare `installed` with the current event and plan. For a preview of one closure, compare
the current model with the changed one. `modified` and `required` faces are printed;
`obsolete` faces are taken down and need a list of their own.

## Printing and QR codes

One face is one sign. Print `checkpointId` faces with a QR code:

```ts
const link = checkpointLink(window.location.href, event.id, face.checkpointId);
const { size, data } = QRCode.create(link, { errorCorrectionLevel: 'M' }).modules;
```

Draw the modules as one SVG `<path>`. The link works on another phone only if this site
hosts the event at `public/events/{eventId}.json`. Say so next to the print button. The link
contains the address of the page that printed it, so print from the production site. Keep a
white margin of 4 modules and print the code at least 3 cm wide.

## WAYMARK Go

```ts
const event = await service.events.load(eventId);   // this browser, then the deployment
const pass = await service.teamPass.current(eventId); // one team or null
```

`GoApp` receives `scanned`, whose ids may not exist in the event: look them up. If the
checkpoint is unknown, ask where the visitor is; do not route from another one. Take all
wording about saving and sharing from `service.capabilities`.

## Errors

| Source | Failure looks like |
| --- | --- |
| `parse…`, `buildVenueModel`, `applyVenueChanges`, `publishProject` | `{ ok: false, issues: [{ code, severity, path, message }] }` |
| `findRoute` | `{ status: 'failed', reason: { code, … } }` |
| `checkCoverage` | `outcome: { status: 'failed', failure: { code, … } }` |
| `createDataService()` methods | `{ ok: false, error: { code } }` |

Measured totals are sums of decimals: round them for display.

None of these throw for bad data. An exception from the engine is a bug: please report it.
