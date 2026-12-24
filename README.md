# WAYMARK — RVCE Edition

**The event navigation compiler.** WAYMARK turns a map of a temporary event (a hackathon,
festival or exhibition) into directional signs, checks that those signs are complete, and
works out which printed signs become wrong when the venue changes.

**Live: <https://waymark-seven-zeta.vercel.app>**

An independent student project, not affiliated with or endorsed by RV College of Engineering.

## What it does

- **Studio**, for organizers: edit the venue, compile signs, find where a visitor would get
  lost, close a corridor, see which signs to reprint or take down, and print them with QR codes.
- **Attend an Event**, on a phone: scan a checkpoint, choose a place, follow the steps. Step-free
  routes use confirmed connections only. A team pass shows one team its own workspace.
- **Explore**: a map of the RVCE campus with 25 places and directions between them.
  Seven more places are named on the map, without directions.

## What is real and what is invented

| | |
| --- | --- |
| **KINETICA 2027**, its venue, distances, teams and people | Invented for demonstration |
| **RVCE map** | Real: buildings and roads from OpenStreetMap, 24 December 2026; names checked by the author |
| **RVCE paths** | Real: 20 paths walked by the author. Distances and times are not measured, step-free access is not checked, and directions end beside a building, not at its door |
| **RVCE QR codes** | Six positions are planned. None is installed; visitors choose their start from a list |

## Limits

- Everything is stored in the browser. There are no accounts and nothing syncs. A published
  change reaches other phones only when the site is deployed again.
- A team pass is a file, not a login: whoever holds it can read it. All demonstration teams are
  part of the public app.
- The visitor check follows fixed rules. It shows whether the signs are complete, not how people
  behave. In KINETICA, 114 of 120 journeys arrive; the other six are step-free trips to a place
  that has no step-free route.
- The phone's own location is used only on request, stays on the device, and works only for events
  with verified coordinates. RVCE has none, and it was never tried outdoors.
- Tested in desktop Edge and an emulated phone, locally and on the live site. Not yet with a physical phone, printer or venue.
- WAYMARK is not an evacuation, life-safety or certified accessibility system.

## Run it

Requires Node 22.12 or newer. In PowerShell use `npm.cmd` if scripts are blocked.

    npm ci
    npm run dev            # development server
    npm run verify         # type check, unit tests, build, browser tests (uses Edge on Windows)
    npm run engine:demo    # the engine without a browser; accepts a project file

## Dependencies

| Package | Why |
| --- | --- |
| react, react-dom | Interface |
| zod | Shape checks on imported files, type-checked against the contracts |
| qrcode | QR module matrix, drawn as SVG by the interface |
| vite, typescript, vitest, @playwright/test | Build, types, unit tests, browser tests |
| jsqr | Tests only: decodes generated QR codes independently |

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The files in
`examples/campus/rvce-confirmed/` are available under the ODbL, see the README there.
Licences and data sources: [third-party-notices.txt](public/third-party-notices.txt).

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Contracts](docs/CONTRACTS.md) ·
[Contract digest](CONTRACT_DIGEST.md) · [Contract changes](CONTRACT_CHANGES.md) ·
[Using the engine](FRONTEND_INTEGRATION.md) · [Integration](INTEGRATION_CHECKLIST.md) ·
[Acceptance](docs/ACCEPTANCE.md) · [Release](docs/RELEASE.md) · [Navigation extension](docs/NAVIGATION.md) · [Campus data](docs/CAMPUS_DATA.md) · [RVCE review](docs/RVCE_REVIEW.md) · [Submission](docs/SUBMISSION.md) ·
[Agent rules](AGENTS.md) · [Work plan](docs/PARALLEL_WORK_PLAN.md) · [AI disclosure](AI_DISCLOSURE.md)
