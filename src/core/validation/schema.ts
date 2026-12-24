import { z } from 'zod';
import {
  ID_PATTERN,
  LIMITS,
  type EventConfig,
  type GeographyDocument,
  type ProjectDocument,
  type PublishedEventDocument,
  type TeamPassDocument,
  type ValidationIssue,
} from '../../contracts';

/*
 * Shape checks. Objects are strict: an unknown field is an error, so a typo or a
 * team list inside a published event is rejected instead of silently carried along.
 * The `z.ZodType<...>` annotations make the compiler check schema against contract.
 */

const id = <T extends string>() =>
  z.string().max(LIMITS.idLength).regex(ID_PATTERN, 'Use lowercase letters, digits and single hyphens.') as unknown as z.ZodType<T>;
const name = z.string().trim().min(1).max(LIMITS.nameLength);
const text = z.string().max(LIMITS.textLength);
const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max).readonly();
const instant = z.iso.datetime({ offset: true });
const heading = z.number().min(0).lt(360);
const cost = z.int().min(1).max(LIMITS.edgeCost);
const measurement = z.number().positive().max(LIMITS.measurement);
const coordinate = z.number().min(-LIMITS.coordinate).max(LIMITS.coordinate);
const point = z.strictObject({ x: coordinate, y: coordinate });
const outline = z.array(point).min(3).max(LIMITS.outlinePoints).readonly();
const timeZone = z.string().max(64).refine(isTimeZone, 'Not a known IANA time zone.');
const profile = z.enum(['standard', 'step-free']);

const edge = z.strictObject({
  id: id(),
  from: id(),
  to: id(),
  direction: z.enum(['both', 'forward']),
  kind: z.enum(['corridor', 'doorway', 'outdoor-path', 'ramp', 'lift', 'stairs', 'escalator']),
  cost,
  availability: z.discriminatedUnion('status', [
    z.strictObject({ status: z.literal('open') }),
    z.strictObject({ status: z.literal('closed'), reason: text.optional() }),
  ]),
  stepFree: z.discriminatedUnion('status', [
    z.strictObject({ status: z.literal('confirmed'), basis: text.min(1) }),
    z.strictObject({ status: z.literal('not-step-free'), reason: text.optional() }),
    z.strictObject({ status: z.literal('unknown') }),
  ]),
  bends: list(point, LIMITS.outlinePoints).optional(),
  exitHeading: z.strictObject({ atFrom: heading.optional(), atTo: heading.optional() }).optional(),
  distance: measurement.optional(),
  duration: measurement.optional(),
  landmark: name.optional(),
});

const venue = z.strictObject({
  schemaVersion: z.literal(1),
  name,
  buildings: list(z.strictObject({ id: id(), name, footprint: outline.optional() }), LIMITS.buildings),
  floors: list(
    z.strictObject({ id: id(), buildingId: id().nullable(), level: z.int().min(-20).max(200), label: name }),
    LIMITS.floors,
  ),
  spaces: list(
    z.strictObject({
      id: id(),
      floorId: id(),
      kind: z.enum(['room', 'hall', 'corridor', 'open-area', 'restricted']),
      name,
      outline,
    }),
    LIMITS.spaces,
  ),
  nodes: list(
    z.strictObject({
      id: id(),
      floorId: id(),
      kind: z.enum(['entrance', 'junction', 'room', 'landing', 'waypoint']),
      name,
      position: point,
      spaceId: id().optional(),
      landmark: name.optional(),
    }),
    LIMITS.nodes,
  ),
  edges: list(edge, LIMITS.edges),
});

const change = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('close-edge'), edgeId: id(), reason: text.optional() }),
  z.strictObject({ kind: z.literal('reopen-edge'), edgeId: id() }),
  z.strictObject({ kind: z.literal('add-edge'), edge }),
  z.strictObject({ kind: z.literal('remove-edge'), edgeId: id() }),
  z.strictObject({ kind: z.literal('set-edge-cost'), edgeId: id(), cost }),
  z.strictObject({ kind: z.literal('move-destination'), destinationId: id(), nodeId: id() }),
  z.strictObject({ kind: z.literal('disable-destination'), destinationId: id() }),
  z.strictObject({ kind: z.literal('enable-destination'), destinationId: id() }),
  z.strictObject({ kind: z.literal('move-activity'), activityId: id(), destinationId: id() }),
]);

const origin = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('demonstration'), notice: text.min(1) }),
  z.strictObject({ kind: z.literal('organizer') }),
]);

const event = z.strictObject({
  schemaVersion: z.literal(1),
  id: id(),
  name,
  description: text.optional(),
  timeZone,
  startsAt: instant,
  endsAt: instant,
  origin,
  venue,
  destinations: list(
    z.strictObject({
      id: id(),
      nodeId: id(),
      name,
      category: z.enum([
        'registration', 'stage', 'workspace', 'workshop', 'mentoring', 'food', 'help', 'facilities', 'exit', 'other',
      ]),
      enabled: z.boolean(),
      description: text.optional(),
      keywords: list(name, LIMITS.keywords).optional(),
    }),
    LIMITS.destinations,
  ),
  activities: list(
    z.strictObject({
      id: id(),
      title: name,
      destinationId: id(),
      startsAt: instant,
      endsAt: instant,
      status: z.enum(['scheduled', 'cancelled']),
      host: name.optional(),
      description: text.optional(),
    }),
    LIMITS.activities,
  ),
  checkpoints: list(
    z.strictObject({ id: id(), nodeId: id(), name, facing: heading.nullable() }),
    LIMITS.checkpoints,
  ),
  notices: list(
    z.strictObject({
      id: id(),
      postedAt: instant,
      message: text.min(1),
      changes: list(change, LIMITS.changesPerNotice),
    }),
    LIMITS.notices,
  ),
});

const approach = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('edge'), edgeId: id() }),
  z.strictObject({ kind: z.literal('checkpoint'), checkpointId: id() }),
]);
const direction = { nodeId: id(), approach, destinationId: id(), profile };

const plan = z.strictObject({
  checkpointIds: list(id(), LIMITS.checkpoints),
  destinationIds: list(id(), LIMITS.destinations),
  profiles: list(profile, 2),
  overrides: list(
    z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('suppress-face'), nodeId: id(), approach }),
      z.strictObject({ kind: z.literal('suppress-direction'), ...direction }),
      z.strictObject({ kind: z.literal('add-direction'), ...direction, outgoingEdgeId: id() }),
    ]),
    LIMITS.overrides,
  ),
});

const team = z.strictObject({
  id: id(),
  name,
  workspaceId: id().nullable(),
  members: list(
    z.strictObject({ id: id(), displayName: name, role: name.optional(), fictional: z.boolean() }),
    LIMITS.membersPerTeam,
  ),
  meetingPoint: z.strictObject({ destinationId: id(), setAt: instant, note: text.optional() }).nullable(),
});

const revision = z.int().min(1);

export const eventSchema = event satisfies z.ZodType<Unbranded<EventConfig>> as unknown as z.ZodType<EventConfig>;

export const projectSchema = z.strictObject({
  format: z.literal('waymark.project'),
  schemaVersion: z.literal(1),
  event,
  plan,
  installed: z.strictObject({ recordedAt: instant, compilerVersion: name, event, plan }).nullable(),
  publication: z.discriminatedUnion('status', [
    z.strictObject({ status: z.literal('unpublished') }),
    z.strictObject({ status: z.literal('published'), revision, publishedAt: instant }),
  ]),
  teams: list(team, LIMITS.teams),
}) satisfies z.ZodType<Unbranded<ProjectDocument>> as unknown as z.ZodType<ProjectDocument>;

export const publishedEventSchema = z.strictObject({
  format: z.literal('waymark.event'),
  schemaVersion: z.literal(1),
  revision,
  publishedAt: instant,
  event,
}) satisfies z.ZodType<Unbranded<PublishedEventDocument>> as unknown as z.ZodType<PublishedEventDocument>;

export const teamPassSchema = z.strictObject({
  format: z.literal('waymark.team-pass'),
  schemaVersion: z.literal(1),
  pass: z.strictObject({ eventId: id(), team }),
}) satisfies z.ZodType<Unbranded<TeamPassDocument>> as unknown as z.ZodType<TeamPassDocument>;

const geoPoint = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const geographySchema = z.strictObject({
  format: z.literal('waymark.geography'),
  schemaVersion: z.literal(1),
  eventId: id(),
  origin,
  nodes: list(
    z.strictObject({
      nodeId: id(),
      position: geoPoint,
      accuracy: measurement,
      verification: z.discriminatedUnion('status', [
        z.strictObject({ status: z.literal('verified'), basis: text.min(1) }),
        z.strictObject({ status: z.literal('unverified') }),
      ]),
    }),
    LIMITS.nodes,
  ),
  edges: list(z.strictObject({ edgeId: id(), bends: list(geoPoint, LIMITS.outlinePoints) }), LIMITS.edges),
}) satisfies z.ZodType<Unbranded<GeographyDocument>> as unknown as z.ZodType<GeographyDocument>;

/** The same structure with branded ids widened to string. */
type Unbranded<T> = T extends string
  ? // True for `string` and for branded strings, false for literals.
    {} extends Record<T, 1>
    ? string
    : T
  : T extends number | boolean | null | undefined
    ? T
    : T extends readonly (infer Item)[]
      ? readonly Unbranded<Item>[]
      : { readonly [K in keyof T]: Unbranded<T[K]> };

const MAX_REPORTED_SHAPE_ISSUES = 50;

/** Shape problems in the contracts' own format; empty if there are none. */
export function shapeIssues(
  schema: z.ZodType,
  value: unknown,
  at: readonly (string | number)[] = [],
): readonly ValidationIssue[] {
  const result = schema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.slice(0, MAX_REPORTED_SHAPE_ISSUES).map((issue) => ({
    code: 'invalid-shape',
    severity: 'error',
    path: [...at, ...issue.path.map((key) => (typeof key === 'symbol' ? String(key) : key))],
    message: issue.message,
  }));
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
