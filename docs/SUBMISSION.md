# Submission

Every number here is checked by the test suite or by `tests/verify_print.py`.

## In one sentence

WAYMARK helps people explore RV College of Engineering, find places, complete activities and plan
events, and it generates and checks an event's direction signs.

## Description

New students and guests do not know where things are. WAYMARK opens on two choices. A participant
searches a place on the campus map, gets directions, and sees the tasks of an event with the way to each.
A host creates an event on the campus and plans its activities.

Events also rely on paper signs. When a corridor closes or a room moves, nobody knows which
signs on the walls are now wrong. WAYMARK treats this as a compiler problem. An organizer models
the venue once as a graph of places and connections. WAYMARK compiles it into signs that depend
on the direction a visitor comes from, then walks every planned journey by those signs alone and
shows the exact junction where someone would get lost. When the venue changes, it compiles again
and compares: these signs to reprint, these to take down, the rest stay. Attendees scan a printed
code and follow the same routes on a phone, without an app, an account or being tracked.
Step-free routes use only connections that someone has confirmed.

The example event with the signs, KINETICA 2027, is invented. The campus is real: its map is drawn
from OpenStreetMap, with directions along 20 paths that the author has walked. It states no distances, times or step-free access there, because nobody has measured or
checked them. All results come from deterministic code; there is no AI in the product. How AI
tools were used to build it is in `AI_DISCLOSURE.md`.

## Facts to use in the video

This replaces the narration in `docs/wm-01d/06-video-script-and-submission.md` where they differ.

| Scene | Say | Not |
| --- | --- | --- |
| Tasks | "stored in this browser" | "the host sees it", "attendance" |
| Own position | "approximately here, on this device only" | "GPS navigation" |
| Compile | 44 signs for 10 destinations from 6 checkpoints | |
| Check | 114 of 120 journeys arrive. The other six are step-free trips to the Quiet Loft, which has no step-free route. | "every journey can be completed" |
| Remove the sign at the North-East Link Junction | Three more journeys fail, all at that junction | Workshop Alpha step-free is not one of them |
| Close the Covered Link Corridor | Reprint 11, take down 6, keep 27. Hack Arena: 83.2 m becomes 95 m. | "new signs": there are none |
| Phone after the closure | Show it in the browser that published it, or deploy the changed event first | "stays in sync" |
| Team pass | "stored in this browser" | "private", "secure" |
| RVCE | "directions along 20 paths I walked, on OpenStreetMap data" | distances, minutes, "accessible", "official", "live location" |
