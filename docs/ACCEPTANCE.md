# Acceptance

## WM-00, this baseline

| | Requirement | Evidence |
| --- | --- | --- |
| B1 | Contracts compile under strict settings, core without DOM types | `npm run typecheck` |
| B2 | Schemas agree with the contracts | type-level check in `core/validation/schema.ts` |
| B3 | The fixture is valid and survives a round trip | `tests/unit/documents.test.ts` |
| B4 | Malformed, oversized and inconsistent files are reported | same |
| B5 | Published events and team passes exclude other teams | same |
| B6 | Headings and turns follow the documented thresholds | `tests/unit/graph.test.ts` |
| B7 | Layers import only what they may | `tests/unit/baseline.test.ts` |
| B8 | The production build runs on desktop and mobile sizes | `tests/browser/baseline.spec.ts` |

## Product

Definitions are in `docs/CONTRACTS.md`.

**Engine.** Covered by the developer's own tests in `src/core/__tests__/` and, independently,
by Codex in `tests/integration/`. Results: `tests/WM-02Q-R1.md`.

| | Requirement |
| --- | --- |
| E1 | On random graphs, route cost equals that of an independent reference algorithm |
| E2 | Equal-cost routes resolve by the tie rule, whatever the order of the input arrays |
| E3 | One-way and closed edges are respected |
| E4 | `unreachable` names the closed edges responsible |
| E5 | Step-free routes contain confirmed edges only; unknown edges are reported, never used |
| E6 | Same origin and destination gives `already-there` |
| E7 | Distance and duration appear only when every edge on the route is measured |
| E8 | The same junction gives different turns to visitors arriving from different sides |
| E9 | Destinations sharing an outgoing edge share one direction on the face |
| E10 | With no overrides, every routable journey arrives in the coverage check |
| E11 | Suppressing a needed direction yields `missing-direction` at exactly that node |
| E12 | Adding a contradictory direction yields a conflict and a failed walk |
| E13 | Signs that send a visitor in a circle yield `loop`, and the check terminates |
| E14 | A sign pointing at a closed edge yields `blocked` |
| E15 | Closing any edge of any valid venue reroutes or reports `unreachable` |
| E16 | The difference lists every face once with the right status; no change gives all `unchanged` |
| E17 | Closing and reopening an edge restores identical signs |
| E18 | The largest venue allowed by `LIMITS` is handled in seconds, a real one in milliseconds; record the times measured |

**Application.** A1 to A4 and A6 to A11 are covered by Codex's browser tests in
`tests/browser/`, on desktop Edge and an emulated phone. Partly covered: A5 (page layout, sizes
and QR codes in PDFs, never on paper) and A12 (keyboard entry, choosing a destination, focus and
reduced motion, not every control). Open: A13, which needs a deployment and a real phone.

| | Requirement |
| --- | --- |
| A1 | An organizer can load, edit, save, reload, export and import a project |
| A2 | An import that fails leaves the current project untouched |
| A3 | Corrupted browser storage produces a message, not a blank page |
| A4 | Compiling, testing and closing a corridor show engine output on the map |
| A5 | Signs print legibly in black and white, one face per sign |
| A6 | A decoder reads each printed QR code as the correct checkpoint link |
| A7 | A checkpoint link opens Go at that checkpoint; unknown ids give a clear message |
| A8 | Go shows public data and at most one team; published files contain no team data |
| A9 | The demonstration notice is visible in both modes; nothing implies accounts, live location or syncing |
| A10 | Unknown step-free status is shown as unverified |
| A11 | Go works at 320, 375 and 390 px without sideways scrolling, with touch targets of at least 44 px |
| A12 | Main tasks work by keyboard with visible focus; reduced motion is respected |
| A13 | The deployed site works in a fresh browser profile on a phone |
