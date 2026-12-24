# WAYMARK — WM-01D Demonstration, Documentation & Design Package

**Role**: Demonstration Environment Architect & Product Documentation Specialist  
**Fictional Event**: **KINETICA 2027** at **Veridian Civic Tech Pavilion (Fictional)**  
**Contract Alignment**: Conforms strictly to `src/contracts/*.ts` and `src/core/validation/schema.ts` (`schemaVersion: 1`).

> **Corrections.** Some expected outcomes here were hypotheses that testing disproved. The checked
> figures are in [`docs/SUBMISSION.md`](../SUBMISSION.md).

---

## Package Contents

### 1. Demonstration JSON Datasets (`src/demo/`)
- [`src/demo/waymark-demo-project.json`](../../src/demo/waymark-demo-project.json) — Complete `ProjectDocument` (`format: "waymark.project"`, 46 nodes, 56 edges, 17 destinations, 6 activities, 6 checkpoints, 4 fictional teams).
- [`src/demo/waymark-demo-event.json`](../../src/demo/waymark-demo-event.json) — Public `PublishedEventDocument` (`format: "waymark.event"`, `revision: 1`, strictly zero team data).
- [`src/demo/waymark-demo-team-pass-solaris.json`](../../src/demo/waymark-demo-team-pass-solaris.json) — Scoped `TeamPassDocument` for fictional team **Solaris Grid** (`dest-pod-alpha`, voluntary meeting point at `dest-cafeteria`).
- [`src/demo/waymark-demo-team-pass-kestrel.json`](../../src/demo/waymark-demo-team-pass-kestrel.json) — Scoped `TeamPassDocument` for fictional team **Kestrel Labs** (`dest-pod-beta`, voluntary meeting point at `dest-mentor-lounge`).

### 2. Documentation, Scenarios, Diagrams & Design (`docs/wm-01d/`)
- [`01-dataset-schema.md`](./01-dataset-schema.md) — Schema conformance matrix, node/edge inventory, illustrative distance policy, and accessibility matrix.
- [`02-venue-layout-diagram.svg`](./02-venue-layout-diagram.svg) — Multi-level architectural venue graph diagram generated directly from `waymark-demo-project.json`.
- [`03-demonstration-scenarios.md`](./03-demonstration-scenarios.md) — Six structured demonstration scenarios (A–F) with exact IDs, `VenueChange` / `SignOverride` payloads, and expected outcomes labeled as test hypotheses.
- [`04-signage-design-specs.md`](./04-signage-design-specs.md) — Swiss-typographic wayfinding system, arrow semantics, print dimensions, mounting guidelines, and QR reservation policy.
- [`signage-specimens/`](./signage-specimens/) — Six print-proportioned SVG signage specimens (zero decorative/fake QR codes; explicit `RESERVED QR PAYLOAD ZONE` boxes):
  - `sign-directional.svg` (A3 Landscape)
  - `sign-floor-transition.svg` (A4 Portrait)
  - `sign-destination.svg` (A4 Landscape)
  - `sign-checkpoint.svg` (A4 Portrait)
  - `sign-directory.svg` (A1/A2 Portrait)
  - `sign-closure.svg` (A4 Portrait)
- [`05-product-documentation.md`](./05-product-documentation.md) — Product documentation draft covering problem, audience, workflows, compiler concept, privacy boundaries, limitations, deployment template, and responsible AI disclosure template.
- [`06-video-script-and-submission.md`](./06-video-script-and-submission.md) — Two-minute timecoded video script and competition submission summary.
- [`07-critical-product-review.md`](./07-critical-product-review.md) — Independent critical product review, competing approaches, judge objections, overstated claims to avoid, validation experiments, and time-boxed cut list.

---

## Integration Instructions for Local Development Agents

1. **Bundled Demo Loader (`src/demo/`)**: Import `waymark-demo-project.json` in WAYMARK Studio (organizer demo mode) and `waymark-demo-event.json` in WAYMARK Go (or copy `waymark-demo-event.json` to `public/events/kinetica-2027.json` for static `PublishedEventSource.load("kinetica-2027")` resolution).
2. **Team Pass Demo**: Load `waymark-demo-team-pass-solaris.json` (or `kestrel`) through `TeamPassHolder.hold(...)` to exercise Scenario F without exposing other teams.
3. **Automated Test Fixtures**: Scenarios A–F in `03-demonstration-scenarios.md` provide exact IDs, `VenueChange` objects, `SignOverride` objects, and independent shortest-path reference calculations to verify the core routing, signage compiler, coverage inspector, and disruption differ once implemented.
4. **Print Export Templates**: Implement SVG/PDF sign rendering in WAYMARK Studio following the grid, contrast, arrow semantics, and `qrcode` injection zone defined in `04-signage-design-specs.md` and `signage-specimens/`.
