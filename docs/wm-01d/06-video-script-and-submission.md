# WAYMARK — Demonstration Video Script & Competition Submission (WM-01D)

---

## Part 1: Two-Minute Demonstration Video Script (120 Seconds)

- **Target Runtime**: `2:00` (`~265` spoken words at calm, clear pacing).
- **Narrative Arc**: Practical problem (first-time attendee + venue disruption) → Computational solution (WAYMARK Studio navigation compiler, coverage check, disruption diff) → Physical signage output + WAYMARK Go mobile navigation experience.
- **Tone**: Grounded, technical, concrete — zero hype or unverified claims.
- **Staging Note**: Screen recordings must show **actual** working WAYMARK Studio and WAYMARK Go screens once implemented; do not fabricate UI footage.

| Timecode | Visual / Screen Capture | Voiceover (VO) |
| :--- | :--- | :--- |
| **0:00 – 0:18** | **Problem — Attendee Arrival**: Split shot of a crowded festival corridor and a paper arrow taped crookedly to a wall. Cut to a first-time attendee holding a badge at **Registration Desk**, looking down two hallways. | *"Arriving at a multi-building hackathon, your first bottleneck isn't writing code—it's finding the room. Organizers spend hours designing paper signs by hand. The moment a corridor closes or a workshop moves, those signs go stale."* |
| **0:18 – 0:34** | **Problem — Organizer Disruption**: Organizer receives a message: *"Covered Link Corridor closed for cable safety."* Stack of printed A3 signs on a table — which ones are now wrong? | *"Worse, organizers have no fast way to tell which physical signs on the walls just became contradictory, or whether a step-free detour still exists."* |
| **0:34 – 0:54** | **Solution — WAYMARK Studio Graph & Compiler**: Open **WAYMARK Studio** with the fictional **KINETICA 2027** venue graph (North Hall, East Foundry, South Commons). Highlight nodes, directed exits, and explicit `confirmed` vs. `not-step-free` edges. Click **Compile Signage**. | *"WAYMARK treats event wayfinding as a compilation problem. In WAYMARK Studio, organizers model the venue once as a directed graph with explicit accessibility checks. The compiler computes approach-aware directional signs—so left and right arrows always match how a visitor actually approaches each junction."* |
| **0:54 – 1:14** | **Coverage Inspection & Disruption Diff**: Show coverage check flagging a suppressed sign at **North-East Link Junction** (`missing-direction`). Then close **Covered Link Corridor** (`e-link-corridor`). Show the **Disruption Report** diff highlighting only the affected signs (`modified` / `required`) while leaving South Commons signs `unchanged`. | *"Before printing, deterministic coverage inspection verifies that every planned journey can be completed from signs alone—catching missing decision points automatically. When the Covered Link Corridor closes, WAYMARK recalculates a confirmed step-free detour through Central Plaza and outputs the exact subset of physical signs that need reprinting."* |
| **1:14 – 1:36** | **Physical Output**: Show exported print-ready Swiss-typographic signs — an A3 directional junction sign, an A4 temporary closure notice, and a **Registration Desk** checkpoint sign with its application-generated QR code. | *"The output is high-contrast, print-ready signage—directional panels, floor-transition signs, closure notices, and QR checkpoints—tagged with stable face IDs so volunteers replace only what changed."* |
| **1:36 – 1:54** | **Attendee Experience — WAYMARK Go**: Phone scans the **Registration Desk** checkpoint QR. WAYMARK Go opens directly to **KINETICA 2027**, routes to **Hack Arena** via the updated Central Plaza detour, toggles **Step-Free**, and shows **Solaris Grid**'s private Team Pass workspace (**Team Pod Alpha**) and timestamped voluntary meeting point (**Cafeteria**). | *"On the floor, attendees scan any checkpoint sign in WAYMARK Go for turn-by-turn steps—no beacons, no app install, and no live tracking. Teams can optionally load a private Team Pass to find their assigned workspace or a voluntarily shared meeting point."* |
| **1:54 – 2:00** | **Closing Frame**: Side-by-side of printed WAYMARK checkpoint sign and WAYMARK Go route screen. Title card: *WAYMARK — Event Navigation Compiler*. | *"One venue graph. Verified physical signs and mobile directions that stay in sync when plans change. That's WAYMARK."* |

---

## Part 2: Competition Submission Description

### Short Tagline (15 words)
**WAYMARK compiles, validates, and repairs physical directional signage and mobile routes from one venue graph.**

### Submission Summary (~145 words)
Temporary events—hackathons, college festivals, and multi-building conferences—depend on paper directional signage and informal chat updates that break down the moment a room moves or a corridor closes. **WAYMARK** is an event navigation compiler with two modes: **WAYMARK Studio** for organizers and **WAYMARK Go** for attendees.

Rather than inventing indoor positioning hardware, WAYMARK models a venue as a lightweight directed graph with explicit accessibility verification (`confirmed`, `not-step-free`, or `unknown`). From that single source of truth, a deterministic compiler generates approach-aware, print-ready directional signs, runs coverage inspection to catch missing or conflicting directions before printing, and computes minimal physical sign revision diffs after a venue disruption. Attendees scan printed QR checkpoints in **WAYMARK Go** for turn-by-turn directions, step-free routing, and optional private Team Passes—with zero live location tracking and strict document-level separation between public event data and private team rosters.
