# AI disclosure

WAYMARK is directed by Ashwin R Vibhuti and built with AI tools. The product itself uses no
AI at runtime: its results come from deterministic code.

Each agent adds an entry when it finishes work. Record only what was done. Mandates are kept
word for word in `prompts/`.

| Date | Tool | Work done | Human part | Commit |
| --- | --- | --- | --- | --- |
| 2026-12-24 | ChatGPT | Supervisory architecture role, as described in mandate WM-00 | | |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-00: contracts, validation, document handling, venue geometry, baseline app, tests and documentation | Supplied the mandate and directives | `wm00-baseline` |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-01E: routing, sign compiler, coverage check, disruption comparison, browser storage, their tests, examples and integration guides | Supplied the directives | branch `wm-engine` |
| 2026-12-24 | Antigravity (Gemini) | WM-01U / WM-02U: Swiss architectural design system (44px min touch targets), pure-SVG QR code path renderer, VenueCanvas, WAYMARK Studio, Print Workbench (uncapped), WAYMARK Go attendee guide, `public/events/kinetica-2027.json` projection, QrCode jsQR test, and responsive browser audit | Supplied WM-01U & WM-02U mandates and creative direction | branch `wm-interface` |
