# Campus data for RVCE

The one way to add campus paths. It replaces the four templates in `docs/wm-03x/templates/` on
branch `wm-03x/owner-campus-prep`: do not fill those in.

## What to provide

Choose one. All three end up in the same two tables. (Done for the 19 paths of the
schematic the owner supplied: `examples/campus/rvce-confirmed/`, explained in `docs/RVCE_REVIEW.md`.)

**A. A sketch.** A photo is enough. Mark:

- every entrance visitors may use, with the public name of the building;
- a numbered dot wherever paths fork;
- a line for each path you have walked, with steps, ramps, closed or one-way parts marked;
- where the QR codes should hang.

Scale does not matter, but keep left and right true. Add a sentence such as "Walked all of these
on 24 December", and name any path you have **not** walked.

**B. A list**, one line per path. Write "not checked" rather than guessing:

    Main gate - fork 1 | path | open | walked 24 Dec | about 80 m | steps: none, checked
    fork 1 - Food Court | path | open | walked 24 Dec | not measured | steps: not checked

**C. The tables** in `examples/campus/rvce/`: `places.csv`, `connections.csv` and `details.json`.
`places.csv` already lists the 14 places of the public directory.

## Filling in the tables

Open the CSV files in a spreadsheet and save them as comma-separated CSV. Start small: a gate, two
or three buildings and the paths between them are enough.

**places.csv.** These are needed for each place you use:

| Column | Fill in |
| --- | --- |
| `visitor_access` | `yes` or `no`. **Empty leaves the place out.** |
| `map_x`, `map_y` | where it is on your sketch; any unit, y grows downwards |
| `kind` | `entrance` for places to go to, `junction` for forks |
| `qr`, `qr_facing` | `yes` where a code will hang; the way a reader faces, 0 = up on the sketch, 90 = right. Empty if unsure. |

Optional: `building` if one building has several entrances, `landmark`, and `latitude`,
`longitude`, `accuracy_m` with `coordinates_basis` saying how you know.

**connections.csv.** One row per path between two places or forks:

| Column | Fill in |
| --- | --- |
| `id`, `from`, `to` | a short name, and two ids from `places.csv` |
| `kind` | `outdoor-path`, `ramp`, `stairs`, `corridor` or `doorway` |
| `direction` | `both`, or `forward` for from → to only |
| `verified_basis` | how you know, e.g. "Walked, 24 Dec". **Empty leaves it out.** |
| `distance_m` | only if measured |
| `rough_length_m` | your estimate if not measured. It helps choose routes and is never shown. |
| `status` | `open` or `closed`; the reason in `status_reason` |
| `step_free` | `confirmed` only if you checked the whole path for steps, with `step_free_basis`. Otherwise `not-step-free`, or empty for unknown. A path being open does not make it step-free. |

Give a length to all connections or to none. With none, `"unmeasured": "drawn"` in `details.json`
ranks routes by their length on the map; without it, the fewest connections win. `bends` is optional: `latitude longitude; …`.

**details.json.** `startsAt` and `endsAt` of the event, e.g. `2027-02-12T09:00:00+05:30`.

Leave out hostels, laboratories, staff areas and anything about people.

## Converting a sketch or a list

Whoever converts (Claude Code, or a person):

1. Enter every labelled place and fork. Take `map_x` and `map_y` from the sketch.
2. Enter only the paths the owner drew or listed. Copy the owner's statement into
   `verified_basis`. Never add a path because it looks likely.
3. Leave `step_free` empty unless the owner said that the path was checked for steps.
4. Return the tables with a list of questions, and let the owner confirm them before step 5.
5. Convert. Errors name the file, line and column; rows left out are listed.

```powershell
node examples/campus/convert.mjs examples/campus/rvce
```

## Using the result

`rvce-campus.project.json` is an ordinary project. **The stable release opens it as it is**; the
navigation extension is not needed for routes, signs, QR codes and step-by-step directions.

1. Open it in Studio, run the visitor check, and compare the map with the sketch.
2. Walk at least one route from each QR code with the directions in hand.
3. Export the public event as `public/events/rvce-campus.json`, commit, verify and deploy.
4. Print the QR codes from the production address.

Explore Campus keeps saying that there are no routes until Antigravity links it to this event.
Alternative routes and positioning come with `wm-navigation`: see `docs/NAVIGATION.md`.
Positioning also needs `rvce-campus.geo.json`, which is written only if every outdoor place has
verified coordinates.

## Compared with the four older templates

| Older template | Now |
| --- | --- |
| buildings and landmarks, junctions | one table, `places.csv` |
| geographic coordinates | optional columns of `places.csv`. The two public points were not copied: one is the middle of the campus and the other a station, not entrances. |
| connections, with ten candidates marked unverified | `connections.csv`, empty: the owner adds what was walked |
| `floor_level`, exit headings, landings | dropped: outdoor paths on one level. Add floors in Studio. |
| `duration_s`, `cost` | dropped: the cost follows from the length |
| `source_ids`, verification dates, `notes` | `notes` (not imported) and the two `…_basis` columns |
