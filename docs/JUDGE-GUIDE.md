# WAYMARK | Judge's walkthrough

**RVCE Edition · v1.2.1 · DORA-CODE Final Gadget**

An independent student project that makes unfamiliar places easier to navigate and helps event organizers keep directional signs correct when a venue changes.

[Open WAYMARK](https://waymark-seven-zeta.vercel.app) · [Source code](https://github.com/AshwinVibhuti-1509/waymark) · [Exact release](https://github.com/AshwinVibhuti-1509/waymark/tree/v1.2.1)

**Start here:** open the live app in a normal or private browser window. No account or installation is required. Use the same browser throughout the walkthrough so your example event and task progress remain available. A complete tour takes roughly 5–8 minutes; the quick tour takes about 2–3 minutes.

## 1. Why WAYMARK exists

The project began with the owner's experience of finding departments and facilities during his first week at RV College of Engineering. New students and guests need directions, and event participants need to know where to go next. Organizers face another problem: when a corridor closes, printed signs can become wrong, and it is difficult to determine which ones need replacing.

WAYMARK combines a campus atlas, task and event planning, and an automatic direction-sign compiler. **Participant** helps people find places and complete activities; **Host** helps organizers plan an event and check its directions.

## 2. Quick tour: four things to try

| Open | Action | What it demonstrates |
| --- | --- | --- |
| [Participant · Explore](https://waymark-seven-zeta.vercel.app/#/explore) | Search New Library, choose Main Entrance as the starting point, then Directions and Start. | Real campus map and manual pedestrian guidance. |
| [Participant · Tasks](https://waymark-seven-zeta.vercel.app/#/tasks) | Choose the example Campus Welcome Day, open Find the New Library, then Mark as completed. | Activity instructions, directions and local progress. |
| [Host](https://waymark-seven-zeta.vercel.app/#/host) | Create an event and add an activity. | Local event planning on the real campus. |
| [Host · Toolkit](https://waymark-seven-zeta.vercel.app/#/host/toolkit) | Generate signs → Check visitor journeys → Close it (with the default corridor selected). | Automatic signs, simulated visitor coverage, and precise sign changes. |

The Toolkit is the key technical differentiator. Its fictional venue gives repeatable results: **44 signs, 114 of 120 successful journeys, then 11 signs to reprint, 6 to take down and 27 to keep** after the default corridor is closed.

## 3. Participant: explore RVCE

[Open Explore](https://waymark-seven-zeta.vercel.app/#/explore)

1. Search for **New Library** and select the result. The building is highlighted on the campus atlas.
2. Select **Main Entrance** in the **From** list and open **Directions**. The recommended route appears on the map. This route includes stairs; the campus has no verified step-free claim.
3. Press **Start** and use **Next** to move through the instructions. This is manual, checkpoint-based guidance; the app does not automatically decide that you have walked a step.
4. Return to search and look up **Physics**. It should identify the Chemical Engineering building and the second-floor department. **Chemistry** is on the first floor.
5. Optionally search for **MCA**. It is discoverable, but directions are withheld because the approach is not confirmed. This is intentional rather than a missing route disguised as a working one.

**What is real:** the campus atlas uses OpenStreetMap data, 20 owner-confirmed walking paths, 45 graph points, 48 connections and 23 destinations with directions. Geographic coordinates are unsurveyed. Route lengths and travel times are not presented as measured campus data.

### Optional: try the location control

The map's **Show my position** control requests browser location permission. If a suitable reading is available, the map shows the approximate position and an uncertainty circle, and can follow the position as it updates. If you are outside the campus, the reading is coarse, or permission is denied, the map may withhold the marker; manual directions remain available. Do not travel to campus just to test this demonstration.

Location is off by default, processed on the device, and not stored or sent by the application. Use the same control to stop showing your position. This is an **experimental position indicator, not field-validated GPS navigation**. It does not advance steps, detect arrival or automatically reroute on RVCE's map. Hosts cannot see individual live positions.

## 4. Participant: complete an activity

[Open Tasks](https://waymark-seven-zeta.vercel.app/#/tasks)

1. Select the **Campus Welcome Day** example if an event selector is shown. It is a fictional event using real campus locations.
2. Open **Find the New Library**. Read the activity details.
3. Press **Directions** to see how to reach the destination. Return to **Tasks** when finished exploring the route.
4. Open the task again and choose **Mark as completed**. The completion counter and task status update.
5. Reload the page. In a browser that permits storage, the completed state is restored. **Not completed after all** or **Start over** can reset the demonstration progress.

**What this proves:** the task workflow connects instructions, place selection, navigation and progress. Completion is voluntary and stored in this browser, not proof of attendance or a live report to a different device.

## 5. Host: plan a campus event

[Open Host](https://waymark-seven-zeta.vercel.app/#/host)

1. Choose **Create event**. Enter a fictional name such as *Judge Demo Day*, choose a valid start and end date/time, and confirm **Create event**.
2. Open **Activities** and choose **Add activity**. Create a sample activity such as *Library orientation*. Select New Library as the destination, add brief instructions and choose a time within the event's dates (or use an anytime task if offered).
3. Press **Add**. The new activity appears in the event. Return to [Participant Tasks](https://waymark-seven-zeta.vercel.app/#/tasks) in the same browser; select your event if needed, open the activity and mark it complete.
4. Return to [Host Progress](https://waymark-seven-zeta.vercel.app/#/host/progress). Inspect the local completion summary. Reloading preserves the event and progress when browser storage is available.
5. Optionally use the event's **Save as file** function to export its definition. To use it on another device, transfer and open the event file; completion is not automatically synchronized.

**What this proves:** the Host and Participant workflows share a functioning local event model. There are no accounts or production multi-user backend. Use fictional names for this evaluation; no personal information is required.

## 6. Host: test the signage compiler

[Open Event Toolkit](https://waymark-seven-zeta.vercel.app/#/host/toolkit)

The Toolkit uses **KINETICA 2027**, a fictional venue with illustrative distances. It does not claim that the same signs have been installed at RVCE or that a new campus event automatically generates this venue's signs.

### A. Generate direction signs

1. Press **Generate signs**.
2. Observe **44 signs** generated for 10 destinations from six starting checkpoints.
3. Inspect the example sign and, optionally, **Print signs** or **Print QR codes**. You can use print preview without printing anything.

Unlike a generic sign template, the arrows depend on the direction from which a visitor approaches a junction.

### B. Check visitor journeys

1. Press **Check visitor journeys**.
2. Observe **114 of 120 journeys** arriving.
3. Read the explanation for the remaining six: Quiet Loft has no confirmed step-free route in this fictional layout. The system identifies the limitation rather than reporting a false success.

The test simulates a visitor following only the generated signs, not a person with perfect knowledge of the map.

### C. Respond to a corridor closure

1. Under **A corridor closes**, leave the default Covered Link Corridor (the covered link between venue areas) selected.
2. Press **Close it**. The software generates a revised sign set and compares it with the original.

| Reprint | Take down | Keep |
| ---: | ---: | ---: |
| 11 | 6 | 27 |

There are no newly required signs in this particular scenario. Inspect the before/after sign example, and optionally press **Print only the changes**. The counts are computed by the engine, not pre-rendered as a fixed display. Open the corridor again or try a different corridor to see the effect of a different change.

**Why it matters:** instead of manually reviewing every physical sign after a disruption, a host gets an explicit list of affected signs and can retain the ones that remain correct.

## 7. Optional advanced demonstrations

- [Advanced Studio](https://waymark-seven-zeta.vercel.app/#/studio): inspect the underlying venue layout, nodes and connections, route inspection, directional signs and print tools. This is intentionally secondary to the simple Host interface.
- [Example registration checkpoint](https://waymark-seven-zeta.vercel.app/#/go/kinetica-2027/at/cp-registration): open the fictional attendee navigation directly, as a QR checkpoint would. Physical printed signs have not been tested or installed on campus.

## 8. How the engineering works

| Stage | What the software does |
| --- | --- |
| Model a venue | Represent places and junctions as graph vertices and pedestrian connections as edges with routing attributes. |
| Find a route | Search eligible connections for a low-cost path; offer an alternative when the route policy permits one. |
| Generate signs | Compute intended routes and determine the arrow needed for each approach to a junction. |
| Verify coverage | Simulate each planned visitor journey using only the generated signs, reporting failures and their reasons. |
| Analyze disruption | Apply a connection closure, regenerate routes and signs, and classify old versus new sign faces. |

The computational engine is deterministic. AI was used during development, not as a runtime dependency. The implementation uses React, TypeScript, Vite, SVG cartography, Zod validation, browser storage, browser geolocation, QR generation, Vitest and Playwright. Source is public on GitHub and the application is deployed on Vercel.

## 9. Release and verification evidence

**Accepted release:** v1.2.1 · `26e5972b7b52c666de490e6961c5a840a3753109`

| Independent acceptance | Result |
| --- | ---: |
| Computational and integration tests | 594/594 |
| Stable browser acceptance | 114/114 |
| Advanced navigation browser acceptance | 30/30 |
| PDF pages checked | 134/134 |
| QR codes decoded | 28/28 |
| Production checks | 8/8 |
| Release-blocking defects | 0 |

These are the reported independent acceptance results for the exact release. The deployment report also confirms all 144 browser tests on the live application. Tests establish software behavior, not real-world survey accuracy or official institutional adoption. Physical phone, printed-sign and outdoor positioning checks were outstanding at release. Overnight activity date formatting is a documented non-blocking observation. Version 1.2.1 refines the appearance of 1.2.0; places, routes and events are the same.

## 10. Human contribution and AI disclosure

The project owner identified the problem, set the product direction, supplied firsthand campus knowledge, corrected map identities, reviewed the interface, rejected an overly technical design and directed the redesign and acceptance process. AI tools produced substantial portions of the implementation, research, design and verification.

- ChatGPT: architecture and supervision.
- Claude Code: implementation, integration and release preparation.
- Antigravity: frontend design and interaction work.
- Gemini Task: research, campus validation advice and knowledge transfer.
- OpenAI Codex: independent computational and browser acceptance.

[Full AI disclosure](https://github.com/AshwinVibhuti-1509/waymark/blob/v1.2.1/AI_DISCLOSURE.md) · [Original development mandates](https://github.com/AshwinVibhuti-1509/waymark/tree/v1.2.1/prompts)

## 11. Scope and limitations

WAYMARK is an independent student project, not an official RVCE service. Campus coordinates and pedestrian distances have not been surveyed, building directions end at an exterior approach, and unverified facilities do not receive directions. GPS position is experimental and optional; automatic route progression and host-side individual tracking are not provided. Events and completion are browser-local, and the sample Campus Welcome Day and KINETICA event are fictional. No paid runtime AI service is required.

[Read the owner guide](https://github.com/AshwinVibhuti-1509/waymark/blob/v1.2.1/docs/OWNER-GUIDE.md) · [Submission facts](https://github.com/AshwinVibhuti-1509/waymark/blob/v1.2.1/docs/SUBMISSION.md) · [OpenStreetMap attribution and ODbL](https://www.openstreetmap.org/copyright)

**The takeaway:** WAYMARK gives a participant directions and gives an organizer a practical way to generate, test and update those directions when the environment changes.
