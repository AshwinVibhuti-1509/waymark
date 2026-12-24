# Navigation extension

Alternative routes, optional outdoor positioning and a campus import, on branch
`wm-navigation`. The release does not need it, and nothing that existed behaves differently.

**There is no RVCE map in it.** The template is empty and the only sample campus is invented
(it lies in the Pacific). RVCE needs the owner's verified places and connections first.

## 1. What needs what

| Feature | Needs |
| --- | --- |
| Alternative routes | any event |
| Progress by scanning codes or tapping "I am here" | any event |
| Finding the visitor, automatic progress, off-route and arrival | verified coordinates for **every** outdoor place |

The last row is all or nothing: a visitor on a path without coordinates would otherwise be
placed on a path nearby.

## 2. Coordinates

A separate document, `waymark.geography`, published as `public/events/{eventId}.geo.json`.
Event files reject unknown fields, so keeping it apart lets every existing app open the event.

```ts
const parsed = parseGeography(text);                       // shape only
const built = buildVenueModel(event);
const geo = buildGeoModel(built.value, parsed.document);   // Result<GeoModel>
```

`buildGeoModel` fails, naming the places, if one lacks verified coordinates, lies kilometres
away, or is farther from its neighbour than the measured walking distance. Then use Go without
positioning. Outdoor means: both ends on a floor whose `buildingId` is `null`, at one level.

To draw a matched position, use `pointOnMap(model, place)`. It follows the drawn connection, so
it is right on any sketch. `fitMap` and `toMap` convert arbitrary coordinates, but only for a
drawing that is to scale within 15 m; otherwise `fitMap` says why not.

## 3. Alternative routes

`findAlternatives(model, query)` returns up to three routes, cheapest first. The first is
exactly the answer of `findRoute`. Yen's algorithm lists all routes without repeated nodes in
order of cost; a route is offered if

- it costs at most 1.5 times the best,
- it shares at most 70% of its cost with each route already chosen, and
- wherever it leaves the best route, that stretch costs at most 1.5 times the cheapest way
  between its two ends. This removes loops that lead nowhere.

Closed connections are never used, and step-free alternatives use confirmed connections only.
Often there is just one sensible route: then show one. `complete: false` means that the search
stopped after 200 routes, so do not write "no other route exists".

## 4. Where the visitor is

```ts
const match = matchPosition(geo, { position, accuracy, takenAt }, Date.now());
```

It answers only if one place fits. Every path within the accuracy of the fix is a candidate.
One candidate: the visitor is on it. Several: only if they all meet at a junction that is also
within reach. Everything else is rejected:

| `reason.code` | Meaning | Show |
| --- | --- | --- |
| `invalid`, `stale` | not a position, or older than 15 s | keep waiting, offer the list |
| `inaccurate` | accuracy worse than 30 m | "Your phone cannot tell precisely enough" and the list |
| `off-network` | no path in reach | the list |
| `ambiguous` | several places fit | `startOptions(model, reason.nodeIds)`: the likely ones come first |

A match is still a claim by a phone. Write "You seem to be at …" with a "Not here?" button. The
engine cannot notice that a phone claims to be more accurate than it is, or that someone stands
inside a building next to a path.

**A match expires.** It is worth 15 seconds, however long it stays on the screen. Hide it at
`match.expiresAt`, and call `matchPosition` again with the current time in the tap handler.

`findWalkFrom(model, match.place, destinationId, constraints)` gives directions, and
`findAlternativesFrom` with the same arguments gives alternatives:

| `status` | Meaning | Do |
| --- | --- | --- |
| `found` | `route` and `progress`, belonging together | show and follow them |
| `already-there` | at the destination | say so |
| `near-destination` | closest to the destination, but up to `within` metres away | ask "Are you at …?" If yes, treat it as chosen from the list |
| `failed` | no way; see `reason` | `explainRouteFailure` |

A visitor between two places walks the rest of their path first. That path is the first of
`route.edgeIds`, and `progress` starts part-way along it. `route.distance` is what is left to walk.
`lead.text` equals the first step, so do not show both.

- Do not build a route from `lead.toNodeId`, and avoid `findRouteFrom`, which does. That leaves out
  the path the visitor is on: the last 55 m to a door become "already there", and someone walking
  correctly is reported off the route.
- Do not replace `progress` with `startProgress()`, not even when the visitor taps Start.

## 5. Progress

```ts
let progress = startProgress(Date.now());        // from a scanned or chosen place
let progress = positioned.progress;              // from findWalkFrom or findAlternativesFrom
progress = updateProgress(geo, route, progress, { kind: 'position', fix, now: Date.now() });
progress = updateProgress(geo, route, progress, { kind: 'confirmed-at', nodeId, now: Date.now() });
const { current, next, distanceToNext, remaining } = guidance(model, route, progress);
```

`geo` may be `null`: then only confirmed places count. Start again after choosing another route.

Always pass the time of a scan or tap. Readings taken before it are then ignored, even if the
phone delivers them later. If no reading arrives for a while, send the last one again with the
current time, every five seconds or so: after 15 seconds the status becomes `uncertain`, `stale`.

Take every distance on the screen from `guidance` or `route.distance`. Adding up `edge.distance`
counts the part of the first path that is already behind the visitor.

| `status` | Meaning | Show |
| --- | --- | --- |
| `on-route` | | `current`, then `next` |
| `arriving` | on the last connection, close, not certain | "Look for …" and an "I am here" button |
| `arrived` | within 20 m of the recorded point, even if the fix is off by its whole accuracy; or confirmed. Final. | arrival |
| `uncertain` | see `reason`; the last known place is kept | the same step, greyed, and "I am here" |
| `off-route` | three reliable fixes in a row away from it, or confirmed elsewhere | offer a new route |

Do not reroute without asking. If `offRouteNodeId` is set, start the new route there; otherwise
call `matchPosition`. `reason: 'indoors'` means that this part has no coordinates: the visitor
continues by tapping. Distances are `null` or `not-measured` unless someone measured them.

## 6. Campus data

How the owner supplies it, the tables and the conversion: `docs/CAMPUS_DATA.md`.

`importCampus({ places, connections }, details)` returns the event, its coordinates or `null`,
the rows it left out with the reason, and `costBasis`: whether "shortest" rests on measured or
rough lengths, or on the number of connections. Errors carry the table, line and column.
`examples/campus/synthetic/` is a complete invented example.

## 7. Privacy

Positions are processed in the browser. The engine has no network or storage access, and no
document has a field for a position or for progress.

In Go (Antigravity):

- Call `navigator.geolocation.watchPosition` only after the visitor taps "Use my location", and
  `clearWatch` when they stop, arrive or leave the page. It needs HTTPS.
- Keep fixes and progress in component state. Not in storage, URLs, logs, or an error report.
- Say: "Your location stays on this phone. WAYMARK does not store or send it." The phone or
  browser itself may ask its maker's location service; do not claim otherwise.
- If permission is refused, go straight to the list and the QR scan, without asking again.

```ts
({ coords, timestamp }) => ({
  position: { latitude: coords.latitude, longitude: coords.longitude },
  accuracy: coords.accuracy,
  takenAt: timestamp,
})
```

## 8. Limits

- The thresholds (30 m, 15 s, 20 m, three fixes) are chosen, not measured on a campus. Walk the
  real paths with a phone before relying on them.
- Tested with invented campuses and simulated noise only. Never with a real phone outdoors.
- Paths closer together than the phone's accuracy are often `ambiguous`. That is intended.

## 9. For independent verification (Codex)

Worth testing from this document alone: section 3 against a full list of paths; a match is never
wrong when the error is within the stated accuracy; a walk that starts between two places is never
`off-route` while it is followed; no single fix causes `off-route`; `arrived`
is not stated from more than 20 m away under the same condition; a template row without its basis never becomes usable.
