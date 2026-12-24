# RVCE map: review and corrections

The current map and paths are described first. The review of the two earlier drafts follows below and
is kept to explain what was wrong with them.

Reviewed on 24 December 2026 against the schematic the owner supplied: Antigravity's
`src/attendee/rvce/rvce-schematic-project.ts` and `src/app/AtlasHome.tsx` (uncommitted, on top of
`27af688`), and Gemini's tables in `docs/wm-05x/campus/` (`ce2e905`).

## Sources and rights

The owner supplied three references on 24 December 2026. **None was made by the owner**, who knows
the campus and has checked them against it.

| Reference | What it is | May we publish something drawn from it? |
| --- | --- | --- |
| Schematic: `scribd.com/document/691449364` ("RVCE-Campus-Model") | Uploaded there by another person, who may not have drawn it. No licence is visible in the owner's screenshot. | **Not without permission.** Our building outlines copy its layout. |
| Mapcarta: `mapcarta.com/W55685638` | A viewer; the number appears to be an OpenStreetMap object | Not Mapcarta's picture. OpenStreetMap's own data may be used under the ODbL, with attribution. |
| Festival map: Instagram post of 14 June 2023 | By the account `8thmile.rvce` | No. For comparing facts only. |

Names of buildings, and that a path joins two places, are facts, and the owner walked the paths.
The drawing itself, with its shapes and proportions, belongs to whoever made it. This is a cautious
reading, not legal advice.

**Decided on 24 December 2026: the public map is drawn from OpenStreetMap.** It is in
`examples/campus/rvce-confirmed/`, with its licence in the README there. It contains nothing of the
schematic and needs only the credit "© OpenStreetMap contributors", linked, beside the map.

The schematic's layout still exists in `wm-05x/rvce-campus-map`, `wm-05u-map-first`,
`wm-06u-editorial` and in earlier commits of `wm-navigation`. Do not push those branches. When the
extension is accepted, merge it into `main` with `--squash`, so that those commits stay private.
Every text that calls it "the owner's schematic" or "firsthand reference" must go, first of all the
public sentence in `src/app/AtlasHome.tsx`: "original vector map drawn from the owner's firsthand
qualitative layout". It is not true.

## Confirmed paths

On 24 December 2026 the owner stated about the 19 paths of the schematic: "I walked all 19", and later
about path 20, to the New Library: "Yes, walked and open". They are listed below and entered in `examples/campus/rvce-confirmed/`: 45 places and 48 connections, each naming its path.
**These tables are the only source for RVCE directions.** `examples/campus/rvce/` stays blank.

OpenStreetMap confirms them independently. All but one connection lie on ways it already has, none
with a detour, and its steps are exactly the two staircases in the list. No connection runs through
a building except at the entrance gate. Tests keep it that way.

- The two staircases are `not-step-free`; all other access is unknown, so step-free routing gives no
  route. No distance or duration is stated. `rough_length_m` was computed from OpenStreetMap, orders
  the routes, and is never shown.
- A destination is the point **on the path beside** a building. The Admin Block's door is on that
  path: the owner and OpenStreetMap agree.
- Left out: Kotak Mahindra Bank and RV University (no confirmed path or right of access), the
  Security Cabin, the hostels, and places without a confirmed path.
- Six QR positions are **planned, not installed**; the owner left the choice to us: Main Entrance,
  Design Thinking Huddle, central crossing, top of the lower stairs, east avenue at the boulevard,
  garden path crossing near ISE. From them every ordinary journey can be signed. Facing is unknown until a sign
  hangs, so the first step names a place instead of left or right.
- `startsAt` and `endsAt` only say for how long the data is meant to serve. There is no such event.

### For Antigravity

1. Merge `wm-navigation`. Delete `rvce-schematic-project.ts` and every shape taken from it or from
   `docs/wm-05x/`. Load the map and the graph from one folder:

   ```ts
   import places from '../../../examples/campus/rvce-confirmed/places.csv?raw';
   import connections from '../../../examples/campus/rvce-confirmed/connections.csv?raw';
   import details from '../../../examples/campus/rvce-confirmed/details.json';
   import geometry from '../../../examples/campus/rvce-confirmed/geometry.json';
   const campus = importCampus({ places, connections, courses: geometry.courses }, details);
   ```

   Pass `details` through a typed value for the branded id; do not copy rows by hand.
2. Draw `geometry.roads`, then `geometry.buildings`, in `viewBox="0 0 {width} {height}"`. Routes line
   up with them: follow each edge's `bends`. `placeId` links a building to its place. Give buildings
   of kind `residential` and `other` no name and no action.
3. Show the credit `geometry.attribution`, linked to `geometry.attributionUrl`, on the map itself, and
   a north arrow turned by `geometry.north` degrees. The plan is turned so that the entrance is up.
4. Let visitors choose any place as their start, `{ kind: 'node', nodeId }`, and keep that when signs
   exist. Do not write that QR codes are on campus.
5. Beside each route show: "Paths walked by the project's author. Distance not measured. Step-free
   access not checked. Ends beside the building." Mention stairs before the start.
6. The first route may be called "Shortest on the map".

## What may be claimed

The owner knows the campus and estimates the schematic's relative layout to be about 98% right. That is a personal judgement, not a measurement. It covers where things are drawn, and
nothing else.

| Kind of fact | Source it needs | Today |
| --- | --- | --- |
| Layout: buildings and paths as drawn | the owner's review | have it; keep the layout |
| A path can be walked | the owner naming that path, with a date | the 19 paths below |
| Distance, duration | a measurement | none |
| Step-free | an inspection of the whole path | none. The two drawn staircases are **not** step-free |
| Latitude, longitude | readings on site. Do not trace them from a map, whose licence may forbid it | none |

Do not print "98%". Suggested text: "Layout reviewed by the project's author, who knows the
campus. It is not a survey." Add the credit the source needs.

## Result for `rvce-schematic-project.ts`

**Honest:** no distances, durations or coordinates on any of the 32 connections; step-free is
`unknown` everywhere; the hostels are not destinations; checkpoints have no facing.

**Must be corrected:**

1. **Four connections are not on the drawing.** They carry 61 of the 187 routes from its
   checkpoints, including Main Entrance to the Library, Mingos and CSE.

   | Connection | Problem |
   | --- | --- |
   | `e-eee-blvde` | 61% of it runs through the ECE building. The central avenue ends there. |
   | `e-blvde-telecom` | runs into the Telecommunication building |
   | `e-telecom-lib` | half of it runs through the Telecommunication building |
   | `e-bank-pe` | crosses the Civil building (39%) and the bank |

2. **Both staircases are missing.** One lies between Thoda Aur and ECE, the other between Chemical
   Engineering and Telecommunication. As drawn, the direct way from the central avenue to the Library
   uses both. `n-blvd-mid` to `n-chem` to `n-library` covers the second as an ordinary path with
   unknown access. Use `kind: 'stairs'` and `stepFree: { status: 'not-step-free' }`.
3. **Drawn paths are missing:** the corridor south of Kriyakalpa, the road between PE & Sports and
   CSE, the path between the Health Centre and the Temple, and the garden path near ISE.
4. **`e-sw-ise` is a guess.** The road round the south-west corner is drawn without dashes.
5. **Every connection is `open` and gives directions**, although none is confirmed.
6. **`origin` is `demonstration`.** The campus is real. Use `organizer` and show the limits as text.
7. **Arrival points are not doors.** They lie on the avenue: 178 units from the Temple, 120 from the
   Founder Statue. Call them "near …", or add the short way to the building.
8. **"Shortest" is not known.** The order comes from lengths in a drawing. Write "Suggested".
9. **Unsupported descriptions:** "Visitor desk" (Security Cabin), "Visitor & Campus Parking", and what
   Kriyakalpa, the Design Thinking Huddle, Thoda Aur and the Green House are for. The drawing gives
   names only.
10. **Three `datasetId` values do not exist**, so those places lose their sources:
    `rvce-main-campus`, `rvce-food-court-mingos`, `rvce-football-field`. The right ones are
    `rvce-campus-main`, `rvce-cafe-mingos`, `rvce-football-athletics-field`.
11. **Access:** RV University is a separate institution and the Library admits members only. Neither
    should be an ordinary destination until the owner says so.
12. **Hostels are named on a public map.** Consider "Residential area, no visitors".

## Where the three references disagree

The owner should settle these; until then the schematic's name is used.

| Place | Schematic | 2023 festival map | Mapcarta |
| --- | --- | --- | --- |
| Beside Telecommunication | "Mingos Canteen" | Mini Canteen | not named |
| South-west, near the Biotech side | two numbered, unnamed bays | **Food Court (Mingos)** | "Big Mingos" |
| South-east | Mathematics Dept | Incubation Center | not named |
| Next to IEM | Kriyakalpa | Central Maintenance Office | "Kriya kalpa" |

OpenStreetMap agrees with the 2023 map: "Big Mingos" lies on the west avenue, and the canteen beside
Telecommunication is "MM Foods". The owner confirmed on 24 December 2026 that **Big Mingos is the
Food Court**. The data has both: "Food Court (Big Mingos)" in the west and "Mingos Canteen" in the
east. The directory entry `rvce-cafe-mingos`, "Food Court (Cafe Mingos)", belongs to the place
`big-mingos`, not to `mingos-canteen`.

**The Green House is gone.** The owner confirmed on 24 December 2026 that it used to be there and that
the site is now under construction; OpenStreetMap shows a gymnasium being built. It is no longer a
destination. Its place is the junction `west-crossing`, because both paths there were walked. If the
building work closes one of them, set its `status` to `closed`.

**Names corrected by the owner on 24 December 2026.** They replace the names in the table above and
in the list of paths below; no path changed. The Admin Block is only the first building; the next is the
Mechanical PG building, and the one beside the Design Thinking Huddle is now the Workshops. Chem Engg &
Physics is the Chemical Engineering Dept, with Chemistry on the first and Physics on the second floor.
"Mingos Canteen" is Mingos Café. MCA, AI & ML, the Central Computing Hub, MM Foods, MM Café and the
nursery are shown without directions, because no path to them is confirmed. Details and differences from
OpenStreetMap: `examples/campus/rvce-confirmed/README.md`.

**Corrected again later that day, for version 1.2:** MCA is the big building beside the west avenue, the small
one behind it is the Biotechnology Dept, the building beside IEM is the Innovation Hub, and the one called
Kriyakalpa belongs to RVU. Kriyakalpa and Thoda Aur are no longer shown. This leaves 23 destinations.

**Visitors go to the New Library** (owner, 24 December 2026), not to the building beside ISE that the
schematic calls Library. That one is no longer a destination; its point is the junction
`library-walk`. The New Library lies on none of the 19 paths. OpenStreetMap has one to
it, from the walk below the lower stairs, about 80 m long, and the owner confirmed it on 24 December
2026: "Yes, walked and open". It is path 20. The door is not marked, so directions end beside the
building. Do not link the directory entry `rvce-central-library` to it before the owner says
that they are the same.

## The two transcriptions

Superseded by the confirmed tables above; kept to explain what they correct.

Gemini's tables (`ce2e905`, `3b9b892`) have both staircases and rightly give no routes, but differ
from the drawing in four places, which the confirmed tables correct:

- `c-iem-corridor-w` crosses the crossed-out block south of the IEM Auditorium, and
  `jct-iem-south` lies inside it. The corridor ends there. The auditorium's open side is the west
  avenue.
- `c-temple-spur` starts at the boulevard. The drawn path runs between the Health Centre and the
  garden.
- The garden path from the ISE walk to the east avenue is missing.
- The spurs to building doors are guesses, as the notes there say.

## The independent test

Only the confirmed tables may give directions. Any other path, such as the ten candidates in
`rvce-campus-dataset.json`, stays out. The test "RVCE directory isolates every
unverified connection" protects this rule. It fails on the new home screen, first of all because the page
has no `<main>` element, which screen readers need too. Restore that, but do not weaken the rest of
the test to make it pass. Its last part, no directions anywhere on RVCE, was right before the
confirmation; Codex, or whoever accepts independently, decides how it should read now.

## The 20 paths

All confirmed as walked by the owner on 24 December 2026.

1. Main Entrance to the central avenue
2. Road between Parking and the Admin Block, from the west avenue to the central avenue
3. West avenue, from the Design Thinking Huddle to south of the Green House (now a building site)
4. Central avenue, from the entrance past Admin and Civil to Kriyakalpa and EEE
5. Road south of the Admin Block, west of the central avenue
6. Road between Civil and EEE, to the corner of the ground
7. Diagonal from that corner to PE & Sports and CSE
8. Road between PE & Sports and CSE
9. East avenue, from CSE to Mathematics
10. Corridor south of Kriyakalpa
11. **Stairs** between Thoda Aur and ECE, from that corridor to the boulevard
12. Boulevard, from the west avenue to the east avenue
13. **Stairs** between Chemical Engineering and Telecommunication
14. Diagonal from those stairs to the Library
15. Walk along the Library and ISE
16. Garden path from that walk to the east avenue, near the Library
17. Garden path from that walk to the east avenue, near ISE
18. Path between the Health Centre and the Temple
19. Road to Mathematics
20. Path from below the lower stairs to the New Library (added and confirmed the same day; not on the
    schematic)

The path to the hostel is left out. Still open: may visitors use the undashed road round the
south-west corner?

## Use of the corrected engine in Go (`src/attendee/index.tsx`)

**Right:** `findAlternativesFrom` with its own `progress`; `near-destination` asks first; the time is
passed at Start and with every confirmation; a suggestion is checked again at the tap and disappears
when it expires; the last reading is sent again every five seconds.

**Still to correct:**

- `handleRecalculateFromOffRoute` ("New Route") matches with `activeFixEnvelope.now`, the time the
  reading arrived. That is the old freshness fault in another place. Use
  `evaluatePositionSuggestion(geo, fix, Date.now(), dismissedFixAt)`, as `applyMatchedFix` does.
- The five-second timer keeps using the route it started with. Add `selectedRouteFound` to its
  dependencies and skip a dismissed reading, as the effect below it does.

`findWalkFrom` need not be called: `findAlternativesFrom` returns the same walk first.

## Checks on this snapshot

With Codex's tests added: type check and build pass, 554 of 554 unit and integration tests pass,
22 of 28 advanced browser tests and 66 of 78 stable browser tests pass.

- Advanced, three tests on each screen size: the button says "New Route" where the test expects
  "Recalculate route"; the manual screen lacks `data-testid="remaining-distance"`; the CSV import has
  moved.
- Stable, six on each size: five look for the old home page, one is the rule above.

This is a review by the engine's author. It does not replace independent acceptance.
