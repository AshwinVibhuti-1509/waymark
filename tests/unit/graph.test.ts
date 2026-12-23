import { describe, expect, it } from 'vitest';
import { asId, type EdgeId, type EventConfig, type NodeId } from '../../src/contracts';
import { buildVenueModel, changesLevel, edgeHeadings, headingBetween, relativeTurn, type VenueModel } from '../../src/core';
import { minimalProject } from '../fixtures';

const node = (id: string) => asId<NodeId>(id);

function modelOf(event: EventConfig): VenueModel {
  const result = buildVenueModel(event);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.value;
}

describe('headings', () => {
  it.each([
    [0, -10, 0],
    [10, 0, 90],
    [0, 10, 180],
    [-10, 0, 270],
    [10, -10, 45],
  ])('towards (%i, %i) is %i degrees', (x, y, expected) => {
    expect(headingBetween({ x: 0, y: 0 }, { x, y })).toBeCloseTo(expected);
  });

  it('does not exist between coincident points', () => {
    expect(headingBetween({ x: 3, y: 3 }, { x: 3, y: 3 })).toBeNull();
  });
});

describe('relativeTurn', () => {
  it.each([
    [0, 0, 'straight'],
    [0, 90, 'right'],
    [0, 270, 'left'],
    [180, 90, 'left'],
    [180, 270, 'right'],
    [350, 10, 'straight'],
    [0, 20, 'straight'],
    [0, 21, 'slight-right'],
    [0, 60, 'slight-right'],
    [0, 61, 'right'],
    [0, 120, 'right'],
    [0, 121, 'sharp-right'],
    [0, 239, 'sharp-left'],
    [0, 160, 'u-turn'],
    [0, 200, 'u-turn'],
    [90, 270, 'u-turn'],
  ] as const)('facing %i, heading %i: %s', (facing, heading, expected) => {
    expect(relativeTurn(facing, heading)).toBe(expected);
  });
});

describe('edgeHeadings', () => {
  const model = modelOf(minimalProject().event);
  const headings = (edgeId: string, start: string, extra = {}) => {
    const edge = { ...model.edges.get(asId<EdgeId>(edgeId))!, ...extra };
    return edgeHeadings(edge, model.nodes.get(edge.from)!, model.nodes.get(edge.to)!, node(start), changesLevel(model, edge));
  };

  it('reverses with the direction of travel', () => {
    expect(headings('foyer-desk', 'foyer')).toEqual({ departure: 90, arrival: 90 });
    expect(headings('foyer-desk', 'desk')).toEqual({ departure: 270, arrival: 270 });
  });

  it('follows bends', () => {
    // From (100,200) up to (100,100), right to (200,100), down to (200,200).
    const bends = [{ x: 100, y: 100 }, { x: 200, y: 100 }];
    expect(headings('foyer-desk', 'foyer', { bends })).toEqual({ departure: 0, arrival: 180 });
    expect(headings('foyer-desk', 'desk', { bends })).toEqual({ departure: 0, arrival: 180 });
  });

  it('uses the exit heading after a change of level', () => {
    expect(headings('foyer-stairs', 'foyer')).toEqual({ departure: null, arrival: 0 });
    expect(headings('foyer-stairs', 'upper-landing')).toEqual({ departure: null, arrival: 180 });
    expect(headings('foyer-stairs', 'foyer', { exitHeading: undefined })).toEqual({ departure: null, arrival: null });
  });
});

describe('outgoing connections', () => {
  const event = minimalProject().event;
  const leaving = (model: VenueModel, id: string) =>
    model.outgoing.get(node(id))!.map((connection) => [connection.edge.id, connection.toNodeId]);

  it('are sorted by edge id whatever the document order', () => {
    const reversed = { ...event, venue: { ...event.venue, edges: event.venue.edges.toReversed() } };
    const expected = [['foyer-desk', 'desk'], ['foyer-stairs', 'upper-landing'], ['gate-foyer', 'gate']];
    expect(leaving(modelOf(event), 'foyer')).toEqual(expected);
    expect(leaving(modelOf(reversed), 'foyer')).toEqual(expected);
  });

  it('respect one-way edges', () => {
    const edges = event.venue.edges.map((edge) => ({ ...edge, direction: 'forward' as const }));
    const model = modelOf({ ...event, venue: { ...event.venue, edges } });
    expect(leaving(model, 'gate')).toEqual([['gate-foyer', 'foyer']]);
    expect(leaving(model, 'desk')).toEqual([]);
  });
});
