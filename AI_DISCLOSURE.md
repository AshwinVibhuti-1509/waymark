# AI disclosure

WAYMARK is directed by Ashwin R Vibhuti and built with AI tools. The product itself uses no
AI at runtime: its results come from deterministic code.

Each agent adds an entry when it finishes work. Record only what was done. The mandates in
`prompts/` are word for word. Not kept there: WM-01D, WM-02U, WM-02U-R2, WM-02X and WM-03X.

| Date | Tool | Work done | Human part | Commit |
| --- | --- | --- | --- | --- |
| 2026-12-24 | ChatGPT | Supervisory architecture role, as described in mandate WM-00 | | |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-00: contracts, validation, document handling, venue geometry, baseline app, tests and documentation | Supplied the mandate and directives | `wm00-baseline` |
| 2026-12-24 | OpenAI Codex | WM-01Q independent routing and visitor oracles, privacy, demo and browser verification. Results in tests/WM-01Q.md | Supplied the mandate and execution directive | wm-qa (WM-01Q) |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-01E: routing, sign compiler, coverage check, disruption comparison, browser storage, their tests, examples and integration guides | Supplied the directives | branch `wm-engine` |
| 2026-12-24 | OpenAI Codex | WM-02Q independent engine and KINETICA verification, real UI acceptance tests and detached trial. Findings in tests/WM-02Q.md | Supplied WM-02Q and release criteria | wm-qa (WM-02Q) |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-02E: test of the six demonstration scenarios, release check script, review of the interface's use of the engine, release guide | Supplied the mandate | branch `wm-engine` |
| 2026-12-24 | Antigravity (Gemini) | WM-01U / WM-02U / WM-02U-R2: Swiss architectural design system (44x44px min touch targets), pure-SVG QR code path renderer (4-module quiet zone), VenueCanvas, WAYMARK Studio, Print Workbench (uncapped + obsolete removal sheets + paginated PDF print), WAYMARK Go attendee guide (lazy-loaded team passes, strict invalid-checkpoint guard, accurate step-free failure state), `public/events/kinetica-2027.json` projection, and RVCE-first Explore Campus directory | Supplied WM-01U, WM-02U, and WM-02U-R2 mandates | branch `wm-interface` |
| 2026-12-24 | OpenAI Codex | WM-02Q-R1 corrective browser, directory and PDF acceptance in detached trial. Results in tests/WM-02Q-R1.md | Supplied corrective mandate | wm-qa (WM-02Q-R1) |
| 2026-12-24 | Gemini Task Mode | WM-01D: fictional KINETICA 2027 venue, teams and team passes, scenarios, sign design, draft documentation and video script (`src/demo/`, `docs/wm-01d/`). Entry added by Claude Code from the Git history | Commissioned the work | `532d387`, files also in `923dfe4` |
| 2026-12-24 | Gemini Task Mode | WM-02X: research and sources for the RVCE campus directory shipped in `src/attendee/rvce/`. Entry added by Claude Code from the Git history | Commissioned the work | `b660186`, branch `wm-02x/rvce-explore` |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-04A: integration into `main`, release verification, privacy and licence review, README, release and submission documents, third-party notices | Accepted the candidate and authorized the merge | tag `v1.0.0-rc.1` |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-04R: production deployment of `v1.0.0-rc.1` and its verification, publication review. On `wm-navigation`: rejection of impossible numbers in campus tables (`53da4dc`), a defect found by Codex | Authorized the deployment | branch `wm-engine` |
