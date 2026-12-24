# RVCE map and paths

**© OpenStreetMap contributors.** The map data in this folder comes from OpenStreetMap and is
available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). That
includes what was made from it here: `geometry.json`, `points.json` and the positions and lengths in
the tables. Wherever the map is shown, show the credit with a link to
<https://www.openstreetmap.org/copyright>.

| File | Content |
| --- | --- |
| `places.csv`, `connections.csv`, `details.json` | the 20 paths the owner walked, for `importCampus` |
| `landmarks.json` | places the owner named that have no confirmed path: shown and searchable, no directions |
| `geometry.json` | buildings, the sports ground, roads and the course of each connection, ready to draw |
| `points.json` | where each place lies on OpenStreetMap's ways, as latitude and longitude |
| `osm-extract.json` | the source, fetched on 24 December 2026, without contributor names |
| `build.mjs` | fills in positions and rough lengths and writes `geometry.json` |

Nothing here is copied from the schematic. Which paths exist, and what most places are called, is
the owner's statement. `path-08-2`, to PE & Sports, is missing in OpenStreetMap and was drawn by hand.

On 24 December 2026 the owner corrected several names. Where they differ from OpenStreetMap:

| Outline | OpenStreetMap | Here |
| --- | --- | --- |
| `relation/8833996` | Mechanical Engineering | Workshops |
| `way/132995519` | Biotechnology | MCA |
| `way/1341013548` | AIML | Biotechnology Dept |
| `way/133268637` | Kriya kalpa | RVU Building |
| `way/1286468183` | Innovation Center, under construction | Innovation Hub |
| `way/581289540` | MM Foods | Mingos Café |
| `way/1467210439` | MM Foods | MM Café |
| `relation/9662935` | Chemical Engineering, Chemistry and Physics | Chemical Engineering; Chemistry on the first floor, Physics on the second |

Kriyakalpa and Thoda Aur were removed: the first is somewhere towards IEM, its building is not certain;
the second is not there. The points on the paths that carried their names remain as plain junctions, so
no path changed.

The sports ground has OpenStreetMap's boundary. The dashed strip between it and CSE is mapped as
parking there; it is shown because the owner says that the ground reaches towards CSE. The nursery
is not in OpenStreetMap: its label stands in front of the Central Computing Hub, without an outline.

`points.json` is not surveyed: use it to draw, not to position a visitor.
