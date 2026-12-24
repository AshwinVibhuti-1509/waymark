import type {
  EventConfig,
  ProjectDocument,
  RouteProfile,
  EdgeId,
  NodeId,
  DestinationId,
  CheckpointId,
} from '../../src/contracts';
import { asId } from '../../src/contracts';
import { buildVenueModel, parseProject } from '../../src/core';
import raw from '../fixtures/quartz.json';

export const node = (s: string) => asId<NodeId>(s);
export const edge = (s: string) => asId<EdgeId>(s);
export const dest = (s: string) => asId<DestinationId>(s);
export const cp = (s: string) => asId<CheckpointId>(s);
export function project(): ProjectDocument {
  const r = parseProject(JSON.stringify(raw));
  if (!r.ok || r.issues.some((i) => i.severity === 'error')) throw Error(JSON.stringify(r.issues));
  return r.document;
}
export function model(event: EventConfig) {
  const r = buildVenueModel(event);
  if (!r.ok) throw Error(JSON.stringify(r.issues));
  return r.value;
}
export function query(id: string, destination: string, profile: RouteProfile = 'standard') {
  return {
    origin: { kind: 'node' as const, nodeId: node(id) },
    destinationId: dest(destination),
    constraints: { profile },
  };
}
export { paths, quarterTurn, walk } from './oracle';
