# AI disclosure

WAYMARK is directed by Ashwin R Vibhuti and built with AI tools. The product itself uses no
AI at runtime: its results come from deterministic code.

Each agent adds an entry when it finishes work. Record only what was done. Mandates are kept
word for word in `prompts/`.

| Date | Tool | Work done | Human part | Commit |
| --- | --- | --- | --- | --- |
| 2026-12-24 | ChatGPT | Supervisory architecture role, as described in mandate WM-00 | | |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-00: contracts, validation, document handling, venue geometry, baseline app, tests and documentation | Supplied the mandate and directives | `wm00-baseline` |
| 2026-12-24 | OpenAI Codex | WM-01Q independent routing and visitor oracles, privacy, demo and browser verification. Results in tests/WM-01Q.md | Supplied the mandate and execution directive | wm-qa (WM-01Q) |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-01E: routing, sign compiler, coverage check, disruption comparison, browser storage, their tests, examples and integration guides | Supplied the directives | branch `wm-engine` |
| 2026-12-24 | OpenAI Codex | WM-02Q independent engine and KINETICA verification, real UI acceptance tests and detached trial. Findings in tests/WM-02Q.md | Supplied WM-02Q and release criteria | wm-qa (WM-02Q) |
| 2026-12-24 | Claude Code (Claude Opus 5.6) | WM-02E: test of the six demonstration scenarios, release check script, review of the interface's use of the engine, release guide | Supplied the mandate | branch `wm-engine` |
| 2026-12-24 | OpenAI Codex | WM-02Q-R1 corrective browser, directory and PDF acceptance in detached trial. Results in tests/WM-02Q-R1.md | Supplied corrective mandate | wm-qa (WM-02Q-R1) |
