# WAYMARK — WM-04Q

## Independent Advanced Navigation Verification

The stable integrated release at main 90c482e has already passed corrective acceptance.

Preserve its existing 291 unit/integration tests and 78 browser acceptance tests.

Claude Code has delivered an isolated advanced navigation extension on wm-navigation at ea1efb4.

Antigravity is preparing its corresponding frontend.

Establish an isolated verification branch and independently inspect the navigation extension.

## Computational verification

Verify:

- Shortest-route correctness.
- Alternative-route optimality and distinctness.
- Deterministic ordering.
- Directed edge handling.
- Closed connection exclusion.
- Confirmed step-free constraints.
- Geographic coordinate conversion.
- Position matching under realistic uncertainty.
- Ambiguous and stale position readings.
- Route-progress calculations.
- Off-route detection.
- Arrival semantics.
- Manual and QR checkpoint fallback.
- Campus dataset import validation.
- Rejection of unverified pedestrian connections.

Use independently constructed reference algorithms and synthetic geographic fixtures.

Do not rely exclusively on Claude's existing test expectations.

## Privacy verification

Confirm that personal navigation coordinates remain device-local.

Inspect for unintended location transmission, persistent movement histories or disclosure through exported documents.

Do not introduce continuous participant surveillance.

## Browser acceptance preparation

Prepare independent tests for:

- Building search and selection.
- Route overview.
- Alternative route selection.
- Active navigation mode.
- Turn instructions.
- Remaining distance.
- Permission denial.
- Uncertain positioning.
- Off-route and arrival states.
- Manual navigation fallback.
- Responsive mobile usability.

Execute these tests against committed frontend candidates when available.

Distinguish synthetic-position verification from actual outdoor navigation testing.

## Regression requirements

Ensure the advanced extension does not regress the accepted stable application.

Do not weaken existing acceptance tests.

Return exact tested commits, actual test results, defects, integration requirements and an independent acceptance recommendation.

Do not modify production implementation, merge into main or deploy.

Proceed with WM-04Q.
