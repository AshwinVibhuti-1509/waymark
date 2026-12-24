import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  asId,
  type CheckpointId,
  type DestinationId,
  type EdgeId,
  type EventConfig,
  type NodeId,
  type RouteOrigin,
  type RouteProfile,
  type SignagePlan,
  type SignFaceId,
  type VenueChange,
} from '../../contracts';
import {
  applyVenueChanges,
  assessDisruption,
  buildVenueModel,
  checkCoverage,
  compileSignage,
  findRoute,
  parseProject,
  parseTeamPass,
} from '../index';

/*
 * The six scenarios of docs/wm-01d/03-demonstration-scenarios.md. Expected routes, costs
 * and failures are copied from that document, not from the engine's output, so a failure
 * here means the engine or the demonstration script is wrong. The document itself was
 * wrong in two places, marked below; an exhaustive path search confirmed both.
 */

const parsed = parseProject(readFileSync('src/demo/waymark-demo-project.json', 'utf8'));
if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
const { event, plan, teams } = parsed.document;

const model = (of: EventConfig) => {
  const built = buildVenueModel(of);
  if (!built.ok) throw new Error(JSON.stringify(built.issues));
  return built.value;
};
const changed = (...changes: VenueChange[]) => {
  const result = applyVenueChanges(event, changes);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.value;
};
const at = (id: string): RouteOrigin => ({ kind: 'checkpoint', checkpointId: asId<CheckpointId>(id) });
const dest = (id: string) => asId<DestinationId>(id);
const edge = (id: string) => asId<EdgeId>(id);
const profiles: readonly RouteProfile[] = ['standard', 'step-free'];

function route(of: EventConfig, origin: RouteOrigin, to: string, profile: RouteProfile) {
  const result = findRoute(model(of), { origin, destinationId: dest(to), constraints: { profile } });
  if (result.status !== 'found') throw new Error(`${to}, ${profile}: ${result.status}`);
  const { nodeIds, edgeIds, steps, totalCost, distance, duration } = result;
  return { nodeIds, edgeIds, steps, totals: { totalCost, distance, duration } };
}
const totals = (totalCost: number, metres: number, seconds: number) => ({
  totalCost,
  distance: { status: 'measured', value: expect.closeTo(metres, 6) },
  duration: { status: 'measured', value: expect.closeTo(seconds, 6) },
});

/** docs/SUBMISSION.md quotes these numbers. */
function count(faces: readonly { readonly status: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { status } of faces) counts[status] = (counts[status] ?? 0) + 1;
  return counts;
}

describe('demonstration scenarios', () => {
  it.each(profiles)('A: registration to Hack Arena, %s', (profile) => {
    const found = route(event, at('cp-registration'), 'dest-hack-arena', profile);
    expect(found.nodeIds).toEqual([
      'n-reg-desk', 'n-north-atrium', 'n-north-east-jct', 'n-east-west-door', 'n-east-foyer', 'n-hack-arena',
    ]);
    expect(found.edgeIds).toEqual([
      'e-atrium-reg', 'e-atrium-ne-jct', 'e-link-corridor', 'e-east-link-foyer', 'e-east-foyer-arena',
    ]);
    expect(found.totals).toEqual(totals(83, 83.2, 66));
    expect(found.steps[0]).toMatchObject({ turn: 'straight' });
  });

  it('B: a complete sign package, except step-free to the Quiet Loft', () => {
    const signs = compileSignage(model(event), plan);
    expect(signs.faces).toHaveLength(44);
    expect(signs.conflicts).toEqual([]);
    expect(signs.unsigned).toHaveLength(6);
    expect(new Set(signs.unsigned.map((journey) => journey.checkpointId)).size).toBe(6);
    for (const { destinationId, profile, reason } of signs.unsigned) {
      expect({ destinationId, profile, reason }).toEqual({
        destinationId: 'dest-quiet-loft',
        profile: 'step-free',
        reason: { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: [] },
      });
    }
    const coverage = checkCoverage(model(event), signs, plan);
    expect([coverage.arrivedCount, coverage.failedCount]).toEqual([114, 6]);
    for (const walk of coverage.walks.filter((each) => each.outcome.status === 'failed')) {
      expect([walk.destinationId, walk.profile]).toEqual(['dest-quiet-loft', 'step-free']);
    }
  });

  it('C: a missing sign at the North-East Link Junction', () => {
    const missing: SignagePlan = {
      ...plan,
      overrides: [
        {
          kind: 'suppress-face',
          nodeId: asId<NodeId>('n-north-east-jct'),
          approach: { kind: 'edge', edgeId: edge('e-atrium-ne-jct') },
        },
      ],
    };
    const signs = compileSignage(model(event), missing);
    expect(signs.faces.map((face) => face.id)).not.toContain('n-north-east-jct:edge:e-atrium-ne-jct');

    const { walks, failedCount } = checkCoverage(model(event), signs, plan);
    expect(failedCount).toBe(6 + 3);
    const outcome = (to: string, profile: RouteProfile) =>
      walks.find(
        (walk) =>
          walk.checkpointId === 'cp-registration' && walk.destinationId === to && walk.profile === profile,
      )?.outcome;
    const lost = {
      status: 'failed',
      failure: {
        code: 'missing-direction',
        nodeId: 'n-north-east-jct',
        approach: { kind: 'edge', edgeId: 'e-atrium-ne-jct' },
        signFaceId: null,
        optionEdgeIds: ['e-link-corridor', 'e-ne-jct-n-ramp'],
      },
    };
    expect(outcome('dest-hack-arena', 'standard')).toEqual(lost);
    expect(outcome('dest-hack-arena', 'step-free')).toEqual(lost);
    expect(outcome('dest-mentor-lounge', 'step-free')).toEqual(lost);
    // The document expects this one to fail too, but the shortest step-free route goes past
    // the North Stairs (cost 110) and not through this junction (cost 116).
    expect(outcome('dest-workshop-alpha', 'step-free')).toEqual({ status: 'arrived' });
  });

  it('D: closing the link corridor', () => {
    const after = changed({
      kind: 'close-edge',
      edgeId: edge('e-link-corridor'),
      reason: 'Temporary cable safety inspection',
    });
    for (const profile of profiles) {
      const detour = route(after, at('cp-registration'), 'dest-hack-arena', profile);
      expect(detour.nodeIds).toEqual([
        'n-reg-desk', 'n-help-desk', 'n-north-south-door', 'n-plaza-hub', 'n-plaza-east-jct',
        'n-east-south-door', 'n-east-foyer', 'n-hack-arena',
      ]);
      expect(detour.totals).toEqual(totals(94, 95, 76));
    }
    const report = assessDisruption({ model: model(event), plan }, { model: model(after), plan });
    expect(report.unreachableDestinationIds).toEqual([]);
    expect(report.journeys.map((journey) => journey.effect)).not.toContain('became-unreachable');
    const { faces } = report.signage;
    expect(faces.find((face) => face.faceId === 'n-reg-desk:checkpoint:cp-registration')?.status).toBe('modified');
    const statusesAt = (nodeId: string) =>
      new Set(faces.filter((face) => face.faceId.startsWith(`${nodeId}:`)).map((face) => face.status));
    for (const nodeId of ['n-north-atrium', 'n-north-east-jct', 'n-plaza-hub', 'n-east-foyer']) {
      expect([...statusesAt(nodeId)].some((status) => status !== 'unchanged'), nodeId).toBe(true);
    }
    // The document also lists this one, but there is only one way on, so it needs no sign.
    expect(statusesAt('n-plaza-east-jct').size).toBe(0);
    expect(count(faces)).toEqual({ unchanged: 27, modified: 11, obsolete: 6 });
    // Nothing in South Commons changes.
    expect(statusesAt('n-south-foyer')).toEqual(new Set(['unchanged']));

    // The signs on the walls now mislead someone; the recompiled ones do not.
    const failures = (signs: typeof report.before) => checkCoverage(model(after), signs, plan).failedCount;
    expect(failures(report.before)).toBeGreaterThan(6);
    expect(failures(report.after)).toBe(6);
  });

  it('E: moving a workshop and disabling its room', () => {
    const after = changed(
      { kind: 'move-activity', activityId: asId('act-ws-edge-ai'), destinationId: dest('dest-auditorium') },
      { kind: 'disable-destination', destinationId: dest('dest-workshop-alpha') },
    );
    expect(after.activities.find((activity) => activity.id === 'act-ws-edge-ai')?.destinationId).toBe('dest-auditorium');
    expect(route(after, at('cp-registration'), 'dest-auditorium', 'step-free').nodeIds.at(-1)).toBe(
      event.destinations.find((destination) => destination.id === 'dest-auditorium')?.nodeId,
    );

    const report = assessDisruption({ model: model(event), plan }, { model: model(after), plan });
    const listed = (faceId: SignFaceId) =>
      report.before.faces
        .find((face) => face.id === faceId)
        ?.directions.some((direction) => direction.items.some((item) => item.destinationId === 'dest-workshop-alpha'));
    for (const face of report.signage.faces) {
      expect(face.status === 'unchanged', face.faceId).toBe(!listed(face.faceId));
      if (face.status === 'modified') expect(face.destinationIds).toEqual(['dest-workshop-alpha']);
    }
    expect(count(report.signage.faces)).toEqual({ unchanged: 24, modified: 20 });
    const disabled = report.after.unsigned.filter((journey) => journey.destinationId === 'dest-workshop-alpha');
    expect(disabled).toHaveLength(plan.checkpointIds.length * plan.profiles.length);
    expect(new Set(disabled.map((journey) => journey.reason.code))).toEqual(new Set(['destination-disabled']));
  });

  it('F: a team pass leads to the team workspace and its meeting point', () => {
    const pass = parseTeamPass(readFileSync('src/demo/waymark-demo-team-pass-solaris.json', 'utf8'));
    if (!pass.ok) throw new Error(JSON.stringify(pass.issues));
    const { team } = pass.document.pass;
    expect(team).toEqual(teams.find((each) => each.id === 'team-solaris-grid'));
    expect([team.workspaceId, team.meetingPoint?.destinationId]).toEqual(['dest-pod-alpha', 'dest-cafeteria']);

    const standard = route(event, at('cp-registration'), 'dest-pod-alpha', 'standard');
    expect(standard.nodeIds).toEqual([
      'n-reg-desk', 'n-north-atrium', 'n-north-stairs-0', 'n-north-stairs-1', 'n-north-l1-jct',
      'n-skybridge-west', 'n-skybridge-east', 'n-east-l1-jct', 'n-pod-a',
    ]);
    expect(standard.totals).toEqual(totals(113, 109.8, 95));

    const stepFree = route(event, at('cp-registration'), 'dest-pod-alpha', 'step-free');
    expect(stepFree.nodeIds).toEqual([
      'n-reg-desk', 'n-north-atrium', 'n-north-east-jct', 'n-east-west-door', 'n-east-foyer',
      'n-east-lift-0', 'n-east-lift-1', 'n-east-l1-jct', 'n-pod-a',
    ]);
    expect(stepFree.totals).toEqual(totals(135, 117.4, 118));

    const fromPod: RouteOrigin = { kind: 'node', nodeId: asId<NodeId>('n-pod-a') };
    const meeting = route(event, fromPod, 'dest-cafeteria', 'step-free');
    expect(meeting.edgeIds).toContain('e-east-lift-01');
    expect(meeting.totals).toEqual(totals(152, 134.4, 132));
  });
});
