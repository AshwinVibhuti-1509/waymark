/**
 * The whole engine in one pass: file, route, signs, coverage, closure, comparison.
 * Uses only the public entry point, works for any project, and needs no browser.
 *
 *   npm run engine:demo
 *   npm run engine:demo -- path/to/project.json
 */
import type { RouteFound, SignagePlan, ValidationIssue } from '../src/contracts';
import {
  applyVenueChanges,
  assessDisruption,
  buildVenueModel,
  checkCoverage,
  compileSignage,
  explainNavigationFailure,
  explainRouteFailure,
  findRoute,
  onwardOptions,
  parseProject,
} from '../src/core';

/** Returns false if the project cannot be compiled. */
export function runWorkflow(text: string, print: (line: string) => void): boolean {
  const refuse = (issues: readonly ValidationIssue[]): false => {
    for (const issue of issues) print(`  ${issue.severity} ${issue.code} at ${issue.path.join('.') || 'file'}: ${issue.message}`);
    return false;
  };

  print('1. Read the project');
  const parsed = parseProject(text);
  if (!parsed.ok) return refuse(parsed.issues);
  const { event, plan } = parsed.document;
  const built = buildVenueModel(event);
  if (!built.ok) return refuse(built.issues);
  const model = built.value;
  print(`  ${event.name}: ${model.nodes.size} nodes, ${model.edges.size} connections`);
  if (event.origin.kind === 'demonstration') print(`  ${event.origin.notice}`);

  print('2. Find routes');
  const routes: RouteFound[] = [];
  for (const checkpointId of plan.checkpointIds) {
    for (const destinationId of plan.destinationIds) {
      const route = findRoute(model, {
        origin: { kind: 'checkpoint', checkpointId },
        destinationId,
        constraints: { profile: 'standard' },
      });
      if (route.status === 'found') routes.push(route);
      if (route.status === 'failed') print(`  ${checkpointId} to ${destinationId}: ${explainRouteFailure(model, route.reason)}`);
    }
  }
  const longest = routes.toSorted((a, b) => b.edgeIds.length - a.edgeIds.length)[0];
  if (!longest) {
    print('  No planned journey has a route.');
    return true;
  }
  print(`  ${routes.length} found. The longest:`);
  for (const step of longest.steps) print(`    ${step.text}`);

  print('3. Compile signs');
  const signage = compileSignage(model, plan);
  print(`  ${signage.faces.length} sign faces, ${signage.conflicts.length} conflicts`);
  for (const journey of signage.unsigned) {
    print(`  Not signed: ${journey.checkpointId} to ${journey.destinationId}, ${journey.profile}. ${explainRouteFailure(model, journey.reason)}`);
  }

  print('4. Check coverage');
  const coverage = checkCoverage(model, signage, plan);
  print(`  ${coverage.arrivedCount} of ${coverage.walks.length} modeled journeys arrive`);

  // Remove the last sign on the longest journey where there is more than one way on.
  const walk = checkCoverage(model, signage, {
    checkpointIds: longest.query.origin.kind === 'checkpoint' ? [longest.query.origin.checkpointId] : [],
    destinationIds: [longest.query.destinationId],
    profiles: ['standard'],
  }).walks[0]!;
  const lastSign = walk.steps.findLast(
    (step) => step.basis === 'sign' && onwardOptions(model, step.nodeId, step.approach).length > 1,
  );
  if (lastSign) {
    const damaged: SignagePlan = {
      ...plan,
      overrides: [...plan.overrides, { kind: 'suppress-face', nodeId: lastSign.nodeId, approach: lastSign.approach }],
    };
    const after = checkCoverage(model, compileSignage(model, damaged), damaged);
    print(`  Without the sign ${lastSign.signFaceId}: ${after.arrivedCount} arrive`);
    for (const { checkpointId, destinationId, profile, outcome } of after.walks) {
      const before = coverage.walks.find(
        (w) => w.checkpointId === checkpointId && w.destinationId === destinationId && w.profile === profile,
      );
      if (outcome.status === 'failed' && before?.outcome.status === 'arrived') {
        print(`    ${checkpointId} to ${destinationId}, ${profile}: ${explainNavigationFailure(model, outcome.failure)}`);
      }
    }
  }

  print('5. Close a connection');
  const edgeId = longest.edgeIds.at(-1)!;
  const changed = applyVenueChanges(event, [{ kind: 'close-edge', edgeId, reason: 'Example closure' }]);
  if (!changed.ok) return refuse(changed.issues);
  const rebuilt = buildVenueModel(changed.value);
  if (!rebuilt.ok) return refuse(rebuilt.issues);
  const report = assessDisruption({ model, plan }, { model: rebuilt.value, plan });
  print(`  Closed ${edgeId}`);
  for (const status of ['unchanged', 'modified', 'required', 'obsolete'] as const) {
    const faces = report.signage.faces.filter((face) => face.status === status);
    print(`  ${status}: ${faces.length}${status === 'unchanged' || faces.length === 0 ? '' : ` (${faces.map((f) => f.faceId).join(', ')})`}`);
  }
  print(`  Journeys affected: ${report.journeys.length}`);
  print(`  No longer reachable: ${report.unreachableDestinationIds.join(', ') || 'none'}`);
  return true;
}
