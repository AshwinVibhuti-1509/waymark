# WAYMARK

**The event navigation compiler.** WAYMARK turns a map of a temporary event (a hackathon,
festival or exhibition) into directional signs, checks that those signs are complete, and
works out which printed signs become wrong when the venue changes.

- **WAYMARK Studio**: organizers draw the venue, compile signs, test them and close corridors.
- **WAYMARK Go**: attendees scan a checkpoint and follow directions on a phone.

## Status

| Works | Not built yet |
| --- | --- |
| Routing, including confirmed step-free routes | Studio and Go interfaces |
| Sign compiler, coverage check, before-and-after comparison | QR drawing and print layouts |
| File import and export, publishing without team data | Bundled demonstration event |
| Saving in the browser | Deployment |

The engine runs without the interface: `npm run engine:demo` takes a sample venue through
every step. `examples/workflow-output.txt` shows the result.

## Run it

Requires Node 22.12 or newer. In PowerShell use `npm.cmd` if scripts are blocked.

    npm ci
    npm run dev            # development server
    npm run typecheck
    npm test               # unit tests
    npm run build          # static site in dist/
    npm run test:browser   # needs a build first; uses Edge on Windows
    npm run verify         # all of the above checks
    npm run engine:demo    # the engine without a browser; accepts a project file

## Dependencies

| Package | Why |
| --- | --- |
| react, react-dom | Interface |
| zod | Shape checks on imported files, type-checked against the contracts |
| qrcode | QR module matrix, drawn as SVG by the interface |
| vite, typescript, vitest, @playwright/test | Build, types, unit tests, browser tests |
| jsqr | Tests only: decodes generated QR codes independently |

## Documentation

[Using the engine](FRONTEND_INTEGRATION.md) · [Integration checklist](INTEGRATION_CHECKLIST.md) ·
[Contract changes](CONTRACT_CHANGES.md) · [Agent rules](AGENTS.md) · [Contract digest](CONTRACT_DIGEST.md) ·
[Architecture](docs/ARCHITECTURE.md) · [Contracts](docs/CONTRACTS.md) ·
[Work plan](docs/PARALLEL_WORK_PLAN.md) · [Acceptance](docs/ACCEPTANCE.md) ·
[Release](docs/RELEASE.md) · [AI disclosure](AI_DISCLOSURE.md)

WAYMARK is not an evacuation, life-safety or certified accessibility system.
