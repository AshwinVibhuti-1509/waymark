import type {
  Approach,
  EdgeId,
  EventConfig,
  NavigationEdge,
  NodeId,
  ProjectDocument,
  SignagePlan,
  Team,
  TeamPassDocument,
  ValidationCode,
  ValidationIssue,
} from '../../contracts';

/* Consistency checks. They assume the right shape; `validation/index.ts` checks both. */

type Path = readonly (string | number)[];

class Issues {
  readonly list: ValidationIssue[] = [];

  error(code: ValidationCode, path: Path, message: string): void {
    this.list.push({ code, severity: 'error', path, message });
  }

  warn(code: ValidationCode, path: Path, message: string): void {
    this.list.push({ code, severity: 'warning', path, message });
  }

  /** Reports repeats and returns the set of ids. Ids are unique per entity kind. */
  unique<T extends string>(items: readonly { readonly id: T }[], path: Path): ReadonlySet<T> {
    const seen = new Set<T>();
    items.forEach((item, i) => {
      if (seen.has(item.id)) this.error('duplicate-id', [...path, i, 'id'], `"${item.id}" is used more than once.`);
      seen.add(item.id);
    });
    return seen;
  }

  reference<T extends string>(known: ReadonlySet<T>, value: T | null | undefined, path: Path, what: string): void {
    if (value != null && !known.has(value)) {
      this.error('missing-reference', path, `There is no ${what} "${value}".`);
    }
  }
}

export function checkEvent(event: EventConfig, at: Path = ['event']): readonly ValidationIssue[] {
  const issues = new Issues();
  const { venue } = event;
  const inVenue: Path = [...at, 'venue'];

  const buildings = issues.unique(venue.buildings, [...inVenue, 'buildings']);
  const floors = issues.unique(venue.floors, [...inVenue, 'floors']);
  const spaces = issues.unique(venue.spaces, [...inVenue, 'spaces']);
  const nodes = issues.unique(venue.nodes, [...inVenue, 'nodes']);
  issues.unique(venue.edges, [...inVenue, 'edges']);
  const destinations = issues.unique(event.destinations, [...at, 'destinations']);
  issues.unique(event.activities, [...at, 'activities']);
  issues.unique(event.checkpoints, [...at, 'checkpoints']);
  issues.unique(event.notices, [...at, 'notices']);

  venue.floors.forEach((floor, i) =>
    issues.reference(buildings, floor.buildingId, [...inVenue, 'floors', i, 'buildingId'], 'building'),
  );
  venue.spaces.forEach((space, i) =>
    issues.reference(floors, space.floorId, [...inVenue, 'spaces', i, 'floorId'], 'floor'),
  );
  venue.nodes.forEach((node, i) => {
    issues.reference(floors, node.floorId, [...inVenue, 'nodes', i, 'floorId'], 'floor');
    issues.reference(spaces, node.spaceId, [...inVenue, 'nodes', i, 'spaceId'], 'space');
  });

  const levelOfFloor = new Map(venue.floors.map((floor) => [floor.id, floor.level]));
  const nodeById = new Map(venue.nodes.map((node) => [node.id, node]));
  const connected = new Set<NodeId>();

  venue.edges.forEach((edge, i) => {
    const path: Path = [...inVenue, 'edges', i];
    issues.reference(nodes, edge.from, [...path, 'from'], 'node');
    issues.reference(nodes, edge.to, [...path, 'to'], 'node');
    connected.add(edge.from).add(edge.to);

    if (edge.stepFree.status === 'confirmed' && (edge.kind === 'stairs' || edge.kind === 'escalator')) {
      issues.error('step-free-contradiction', [...path, 'stepFree'], `"${edge.id}" is ${edge.kind} and cannot be step-free.`);
    }
    if (edge.from === edge.to) {
      issues.error('self-connection', path, `"${edge.id}" connects a node to itself.`);
      return;
    }

    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    const fromLevel = from && levelOfFloor.get(from.floorId);
    const toLevel = to && levelOfFloor.get(to.floorId);
    if (!from || !to || fromLevel === undefined || toLevel === undefined) return;

    if (fromLevel !== toLevel) {
      if (edge.kind === 'corridor' || edge.kind === 'doorway' || edge.kind === 'outdoor-path') {
        issues.error('level-change-kind', [...path, 'kind'], `"${edge.id}" changes level, so it must be stairs, a lift, a ramp or an escalator.`);
      }
      if (edge.bends?.length) {
        issues.error('level-change-geometry', [...path, 'bends'], `"${edge.id}" changes level and cannot have bends.`);
      }
    } else {
      if (edge.exitHeading) {
        issues.error('level-change-geometry', [...path, 'exitHeading'], `"${edge.id}" stays on one level; its headings come from the drawing.`);
      }
      if (from.position.x === to.position.x && from.position.y === to.position.y && !edge.bends?.length) {
        issues.warn('coincident-nodes', path, `Both ends of "${edge.id}" are at the same point, so it has no direction.`);
      }
    }
  });

  venue.nodes.forEach((node, i) => {
    if (!connected.has(node.id)) {
      issues.warn('isolated-node', [...inVenue, 'nodes', i], `"${node.name}" is not connected to anything.`);
    }
  });

  event.destinations.forEach((destination, i) =>
    issues.reference(nodes, destination.nodeId, [...at, 'destinations', i, 'nodeId'], 'node'),
  );
  event.checkpoints.forEach((checkpoint, i) =>
    issues.reference(nodes, checkpoint.nodeId, [...at, 'checkpoints', i, 'nodeId'], 'node'),
  );

  const disabled = new Set(event.destinations.filter((d) => !d.enabled).map((d) => d.id));
  event.activities.forEach((activity, i) => {
    const path: Path = [...at, 'activities', i];
    issues.reference(destinations, activity.destinationId, [...path, 'destinationId'], 'destination');
    timeRange(issues, activity, path);
    if (activity.status === 'scheduled' && disabled.has(activity.destinationId)) {
      issues.warn('activity-at-disabled-destination', [...path, 'destinationId'], `"${activity.title}" is at a disabled destination.`);
    }
  });
  timeRange(issues, event, at);

  return issues.list;
}

export function checkProject(project: ProjectDocument): readonly ValidationIssue[] {
  const { event, plan, installed, teams } = project;
  return [
    ...checkEvent(event),
    ...checkPlan(plan, event, ['plan']),
    ...(installed
      ? [
          ...checkEvent(installed.event, ['installed', 'event']),
          ...checkPlan(installed.plan, installed.event, ['installed', 'plan']),
        ]
      : []),
    ...checkTeams(teams, event),
  ];
}

export function checkTeamPass(document: TeamPassDocument): readonly ValidationIssue[] {
  // Its destination references can only be checked against the event it belongs to.
  const issues = new Issues();
  issues.unique(document.pass.team.members, ['pass', 'team', 'members']);
  return issues.list;
}

export function checkPlan(plan: SignagePlan, event: EventConfig, at: Path): readonly ValidationIssue[] {
  const issues = new Issues();
  const checkpointIds = new Set(event.checkpoints.map((c) => c.id));
  const destinations = new Set(event.destinations.map((d) => d.id));

  plan.checkpointIds.forEach((id, i) => issues.reference(checkpointIds, id, [...at, 'checkpointIds', i], 'checkpoint'));
  plan.destinationIds.forEach((id, i) => issues.reference(destinations, id, [...at, 'destinationIds', i], 'destination'));

  for (const i of staleOverrides(plan, event)) {
    issues.warn('stale-override', [...at, 'overrides', i], `A manual sign change at "${plan.overrides[i]!.nodeId}" no longer fits the venue and is ignored.`);
  }
  return issues.list;
}

/** Positions in `plan.overrides` of entries that no longer fit the venue. */
export function staleOverrides(plan: SignagePlan, event: EventConfig): ReadonlySet<number> {
  const checkpoints = new Map(event.checkpoints.map((c) => [c.id, c]));
  const destinations = new Set(event.destinations.map((d) => d.id));
  const edges = new Map<EdgeId, NavigationEdge>(event.venue.edges.map((e) => [e.id, e]));

  const arrivesAt = (approach: Approach, nodeId: NodeId): boolean => {
    if (approach.kind === 'checkpoint') return checkpoints.get(approach.checkpointId)?.nodeId === nodeId;
    const edge = edges.get(approach.edgeId);
    return edge !== undefined && (edge.to === nodeId || (edge.from === nodeId && edge.direction === 'both'));
  };

  const stale = new Set<number>();
  plan.overrides.forEach((override, i) => {
    let fits = arrivesAt(override.approach, override.nodeId);
    if (override.kind !== 'suppress-face') fits &&= destinations.has(override.destinationId);
    if (override.kind === 'add-direction') {
      const out = edges.get(override.outgoingEdgeId);
      fits &&= out !== undefined && (out.from === override.nodeId || out.to === override.nodeId);
    }
    if (!fits) stale.add(i);
  });
  return stale;
}

function checkTeams(teams: readonly Team[], event: EventConfig): readonly ValidationIssue[] {
  const issues = new Issues();
  const destinations = new Set(event.destinations.map((d) => d.id));
  issues.unique(teams, ['teams']);
  const memberIds = new Set<string>();
  teams.forEach((team, i) => {
    issues.reference(destinations, team.workspaceId, ['teams', i, 'workspaceId'], 'destination');
    issues.reference(destinations, team.meetingPoint?.destinationId, ['teams', i, 'meetingPoint', 'destinationId'], 'destination');
    team.members.forEach((member, j) => {
      const path: Path = ['teams', i, 'members', j];
      if (memberIds.has(member.id)) issues.error('duplicate-id', [...path, 'id'], `"${member.id}" is used more than once.`);
      memberIds.add(member.id);
      if (event.origin.kind === 'demonstration' && !member.fictional) {
        issues.error('real-person-in-demonstration', [...path, 'fictional'], 'A demonstration event may only contain fictional people.');
      }
    });
  });
  return issues.list;
}

function timeRange(issues: Issues, range: { readonly startsAt: string; readonly endsAt: string }, path: Path): void {
  if (Date.parse(range.endsAt) <= Date.parse(range.startsAt)) {
    issues.error('invalid-time-range', [...path, 'endsAt'], 'The end must be after the start.');
  }
}
