# WAYMARK

**The event navigation compiler.** WAYMARK turns a map of a temporary event (a hackathon,
festival or exhibition) into directional signs, checks that those signs are complete, and
works out which printed signs become wrong when the venue changes.

- **WAYMARK Studio**: organizers draw the venue, compile signs, test them and close corridors.
- **WAYMARK Go**: attendees scan a checkpoint and follow directions on a phone.

## Status: engineering baseline (WM-00)

| Works today | Not implemented yet |
| --- | --- |
| Data contracts, file parsing and validation | Routing, sign compiler, coverage check, disruption comparison |
| Venue model, headings and turns | Saving in the browser |
| Publishing without team data, team passes, checkpoint links | Studio and Go interfaces, demonstration event |

Unimplemented engine functions throw `NotImplementedError`; they never return made-up results.

## Run it

Requires Node 22.12 or newer. In PowerShell use `npm.cmd` if scripts are blocked.

    npm ci
    npm run dev            # development server
    npm run typecheck
    npm test               # unit tests
    npm run build          # static site in dist/
    npm run test:browser   # needs a build first; uses Edge on Windows

To see the validator work, open the app and choose `tests/fixtures/minimal-project.json`.

## Dependencies

| Package | Why |
| --- | --- |
| react, react-dom | Interface |
| zod | Shape checks on imported files, type-checked against the contracts |
| qrcode | QR module matrix, drawn as SVG by the interface |
| vite, typescript, vitest, @playwright/test | Build, types, unit tests, browser tests |
| jsqr | Tests only: decodes generated QR codes independently |

## Documentation

[Agent rules](AGENTS.md) · [Contract digest](CONTRACT_DIGEST.md) ·
[Architecture](docs/ARCHITECTURE.md) · [Contracts](docs/CONTRACTS.md) ·
[Work plan](docs/PARALLEL_WORK_PLAN.md) · [Acceptance](docs/ACCEPTANCE.md) ·
[AI disclosure](AI_DISCLOSURE.md)

WAYMARK is not an evacuation, life-safety or certified accessibility system.
