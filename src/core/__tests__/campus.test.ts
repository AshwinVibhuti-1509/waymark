import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { asId, type DestinationId, type DiagramPoint, type NodeId } from '../../contracts';
import { type CampusDetails, CONNECTION_COLUMNS, PLACE_COLUMNS, buildVenueModel, checkCoverage, compileSignage, findRoute, importCampus, parseProject, serializeDocument } from '../index';
import { details, readTables, syntheticCampus } from '../../../examples/campus/synthetic';
import { parseCsv } from '../campus/csv';
import { model } from './sketch';

/** What examples/campus/rvce-confirmed/build.mjs writes. */
interface Geometry {
  readonly attribution: string;
  readonly licence: string;
  readonly viewBox: { readonly width: number; readonly height: number };
  readonly drawnByHand: readonly string[];
  readonly courses: Readonly<Record<string, readonly DiagramPoint[]>>;
  readonly buildings: readonly { readonly placeId: string | null; readonly outline: readonly DiagramPoint[] }[];
}

const tables = readTables('synthetic');
const { imported, event } = syntheticCampus();
type Table = keyof typeof tables;

/** Replaces one cell, or a whole column if `id` is '*'. */
function edit(table: Table, id: string, column: string, value: string, from = tables): typeof tables {
  const lines = from[table].trimEnd().split('\n').map((line) => line.split(','));
  const at = lines[0]!.indexOf(column);
  for (const line of lines.slice(1)) if (id === '*' || line[0] === id) line[at] = value;
  return { ...from, [table]: `${lines.map((line) => line.join(',')).join('\n')}\n` };
}
const problems = (changed: typeof tables) => {
  const result = importCampus(changed, details);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path.join(':')} ${issue.message}`);
};

describe('campus import', () => {
  it('the template has the columns the importer expects, and no invented rows', () => {
    const template = readTables('template');
    expect(template.places).toBe(`${PLACE_COLUMNS.join(',')}\n`);
    expect(template.connections).toBe(`${CONNECTION_COLUMNS.join(',')}\n`);
    expect(problems(template)).toEqual(['places:1 The table is empty.']);
  });

  it('gives a venue that the existing engine routes and signs', () => {
    expect(imported.issues).toEqual([]);
    expect(imported.costBasis).toBe('measured');
    expect(event.destinations.map((destination) => destination.name)).toEqual([
      'Sample Gate', 'Sample Library', 'Sample Hall, South Entrance', 'Sample Hall, North Entrance', 'Sample Cafe',
    ]);
    const plan = {
      checkpointIds: event.checkpoints.map((checkpoint) => checkpoint.id),
      destinationIds: event.destinations.map((destination) => destination.id),
      profiles: ['standard'] as const,
      overrides: [],
    };
    const signs = compileSignage(model(event), plan);
    expect(checkCoverage(model(event), signs, plan).failedCount).toBe(0);
    const project = { format: 'waymark.project', schemaVersion: 1, event, plan, installed: null, publication: { status: 'unpublished' }, teams: [] } as const;
    expect(parseProject(serializeDocument(project))).toMatchObject({ ok: true, issues: [] });
  });

  it('leaves out and lists what visitors may not use or nobody verified', () => {
    expect(imported.omitted).toEqual([
      { table: 'places', id: 'staff-yard', reason: 'not-for-visitors' },
      { table: 'connections', id: 'hall-yard', reason: 'place-omitted' },
      { table: 'connections', id: 'west-gate-shortcut', reason: 'not-verified' },
    ]);
  });

  it('a place without a stated visitor access is left out with its connections', () => {
    const silent = importCampus(edit('places', 'cafe', 'visitor_access', ''), details);
    if (!silent.ok) throw new Error(JSON.stringify(silent.issues));
    expect(silent.event.venue.nodes.map((node) => node.id)).not.toContain('cafe');
    expect(silent.omitted).toContainEqual({ table: 'places', id: 'cafe', reason: 'visitor-access-not-stated' });
    expect(silent.omitted).toContainEqual({ table: 'connections', id: 'north-cafe', reason: 'place-omitted' });
  });

  it('the RVCE tables hold public names only: nothing in them can be routed yet', () => {
    const rvce = readTables('rvce');
    const [header, ...places] = parseCsv(rvce.places)!;
    const filled = new Set(places.flatMap((row) => row.flatMap((value, i) => (value === '' ? [] : [header![i]]))));
    expect([...filled].sort()).toEqual(['category', 'id', 'kind', 'name', 'notes']);
    expect(rvce.connections).toBe(readTables('template').connections);
    const imported = importCampus(rvce, details);
    expect(imported.ok && [imported.event.venue.nodes, imported.event.venue.edges, imported.geography]).toEqual([[], [], null]);
    expect(imported.ok && imported.omitted.map((row) => row.reason)).toEqual(places.map(() => 'visitor-access-not-stated'));
  });

  describe('the 20 RVCE paths confirmed by the owner', () => {
    const rvce = readTables('rvce-confirmed');
    const own: CampusDetails = JSON.parse(readFileSync('examples/campus/rvce-confirmed/details.json', 'utf8'));
    const geometry: Geometry = JSON.parse(readFileSync('examples/campus/rvce-confirmed/geometry.json', 'utf8'));
    const result = importCampus({ ...rvce, courses: geometry.courses }, own);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    const { venue, destinations, checkpoints } = result.event;
    const [header, ...rows] = parseCsv(rvce.connections)!;
    const column = (name: string) => rows.map((row) => row[header!.indexOf(name)]!);
    const campus = model(result.event);
    const from = (nodeId: string, destinationId: string, profile: 'standard' | 'step-free' = 'standard') =>
      findRoute(campus, { origin: { kind: 'node', nodeId: asId<NodeId>(nodeId) }, destinationId: asId<DestinationId>(`to-${destinationId}`), constraints: { profile } });

    it('rest on the statement, path by path, and on nothing else', () => {
      const paths = column('verified_basis').map((basis) => Number(/^Owner, 24 Dec 2026: "(?:I walked all 19|Yes, walked and open)" \(path (\d+) of/.exec(basis)?.[1]));
      expect([...new Set(paths)].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      expect(result.omitted).toEqual([]);
      expect(result.issues).toEqual([]);
    });

    it('state no distance, duration, coordinate or step-free access', () => {
      expect(result.geography).toBeNull();
      expect(result.costBasis).toBe('estimated');
      for (const edge of venue.edges) {
        expect([edge.distance, edge.duration]).toEqual([undefined, undefined]);
        expect(edge.stepFree.status).toBe(edge.kind === 'stairs' ? 'not-step-free' : 'unknown');
      }
      expect(venue.edges.filter((edge) => edge.kind === 'stairs')).toHaveLength(2);
      // Planned positions. Nobody knows yet how the signs will face.
      expect(checkpoints).toHaveLength(6);
      expect(checkpoints.every((checkpoint) => checkpoint.facing === null)).toBe(true);
      for (const { id } of destinations) {
        if (id !== 'to-main-entrance') expect(from('main-entrance', id.slice(3), 'step-free')).toMatchObject({ status: 'failed', reason: { code: 'no-confirmed-step-free-route' } });
      }
    });

    it('leave out hostels and places without a confirmed path', () => {
      const names = destinations.map((destination) => destination.name).join();
      expect(names).not.toMatch(/hostel|security|university|bank|green house/i);
      expect(destinations).toHaveLength(25);
      expect(names.match(/library/gi)).toEqual(['Library']);
      expect(destinations.filter((destination) => destination.name.includes('Food Court')).map((destination) => destination.id)).toEqual(['to-big-mingos']);
    });

    it('are drawn from OpenStreetMap, credit it, and carry no contributor data', () => {
      expect(geometry.attribution).toBe('© OpenStreetMap contributors');
      expect(geometry.licence).toContain('ODbL');
      expect(own.description).toContain(geometry.attribution);
      expect(geometry.drawnByHand).toEqual(['path-08-2']);
      expect(readFileSync('examples/campus/rvce-confirmed/osm-extract.json', 'utf8')).not.toMatch(/"(user|uid|changeset)"/);
      const placed = new Set(venue.nodes.map((node) => String(node.id)));
      for (const { placeId } of geometry.buildings) if (placeId) expect(placed).toContain(placeId);
      for (const { position } of venue.nodes) {
        expect(position.x > 0 && position.x < geometry.viewBox.width && position.y > 0 && position.y < geometry.viewBox.height).toBe(true);
      }
    });

    it('run through no building except the entrance gate', () => {
      const inside = (x: number, y: number, ring: readonly DiagramPoint[]) =>
        ring.reduce((is, a, i) => {
          const b = ring.at(i - 1)!;
          return a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x ? !is : is;
        }, false);
      const crossed = venue.edges.filter((edge) => {
        const line = [campus.nodes.get(edge.from)!.position, ...(edge.bends ?? []), campus.nodes.get(edge.to)!.position];
        return line.slice(1).some((end, i) => {
          const start = line[i]!;
          // Points right at a place may touch its own outline.
          return Array.from({ length: 41 }, (_, k) => k / 40).some((t) =>
            geometry.buildings.some(({ outline }) => inside(start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t, outline)),
          );
        });
      });
      expect(crossed.map((edge) => edge.id)).toEqual(['path-01-1']);
    });

    it('sign every journey from the planned QR codes', () => {
      const plan = {
        checkpointIds: checkpoints.map((checkpoint) => checkpoint.id),
        destinationIds: destinations.map((destination) => destination.id),
        profiles: ['standard'] as const,
        overrides: [],
      };
      const signs = compileSignage(campus, plan);
      expect(signs.conflicts).toEqual([]);
      expect(checkCoverage(campus, signs, plan).failedCount).toBe(0);
    });

    it('lead everywhere, and to the New Library by both stairs', () => {
      for (const start of venue.nodes) {
        for (const { id } of destinations) expect(from(start.id, id.slice(3)).status, `${start.id} ${id}`).not.toBe('failed');
      }
      const route = from('main-entrance', 'new-library');
      if (route.status !== 'found') throw new Error(route.status);
      expect(route.edgeIds.filter((id) => campus.edges.get(id)!.kind === 'stairs')).toEqual(['path-11-1', 'path-13-1']);
      expect(route.distance.status).toBe('not-measured');
      expect(route.steps.filter((step) => /take the stairs/i.test(step.text))).toHaveLength(2);
    });
  });

  it('takes the course of a connection on the map from outside the table', () => {
    const around = [{ x: 300, y: 300 }, { x: 260, y: 300 }];
    const bent = importCampus({ ...tables, courses: { 'plaza-west': around } }, details);
    if (!bent.ok) throw new Error(JSON.stringify(bent.issues));
    expect(bent.event.venue.edges.find((edge) => edge.id === 'plaza-west')!.bends).toEqual(around);
    const unknown = importCampus({ ...tables, courses: { nowhere: around } }, details);
    expect(!unknown.ok && unknown.issues[0]!.path).toEqual(['courses', 1, 'nowhere']);
  });

  it('ranks by the drawing only if asked to, and still states no distance', () => {
    const bare = edit('connections', '*', 'distance_m', '');
    const drawn = importCampus(bare, { ...details, unmeasured: 'drawn' });
    if (!drawn.ok) throw new Error(JSON.stringify(drawn.issues));
    expect(drawn.costBasis).toBe('drawn');
    const costs = Object.fromEntries(drawn.event.venue.edges.map((edge) => [edge.id, edge.cost]));
    expect(costs).toMatchObject({ 'gate-plaza': 80, 'plaza-west': 90, 'north-library': 91 });
    expect(drawn.event.venue.edges.every((edge) => edge.distance === undefined)).toBe(true);
    const measured = importCampus(tables, { ...details, unmeasured: 'drawn' });
    expect(measured.ok && measured.costBasis).toBe('measured');
    expect(problems(edit('connections', 'plaza-west', 'distance_m', '')).join()).toContain('rough_length_m');
  });

  it('works without any coordinates, and without any lengths', () => {
    let bare = tables;
    for (const column of ['latitude', 'longitude', 'accuracy_m', 'coordinates_basis']) bare = edit('places', '*', column, '', bare);
    bare = edit('connections', '*', 'bends', '', bare);
    const schematic = importCampus(bare, details);
    expect(schematic).toMatchObject({ ok: true, geography: null, costBasis: 'measured' });

    const unmeasured = importCampus(edit('connections', '*', 'distance_m', '', bare), details);
    if (!unmeasured.ok) throw new Error(JSON.stringify(unmeasured.issues));
    expect(unmeasured.costBasis).toBe('equal');
    const built = buildVenueModel(unmeasured.event);
    if (!built.ok) throw new Error('must build');
    const route = findRoute(built.value, {
      origin: { kind: 'checkpoint', checkpointId: event.checkpoints[0]!.id },
      destinationId: event.destinations[1]!.id,
      constraints: { profile: 'standard' },
    });
    expect(route).toMatchObject({ status: 'found', totalCost: 3, distance: { status: 'not-measured' } });
  });

  it('never turns a rough length into a stated distance', () => {
    const rough = importCampus(edit('connections', 'plaza-north', 'rough_length_m', '75', edit('connections', 'plaza-north', 'distance_m', '')), details);
    if (!rough.ok) throw new Error(JSON.stringify(rough.issues));
    expect(rough.costBasis).toBe('estimated');
    const edge = rough.event.venue.edges.find((each) => each.id === 'plaza-north')!;
    expect(edge.cost).toBe(75);
    expect('distance' in edge).toBe(false);
  });

  it('draws the map from verified coordinates if there is no sketch, north up', () => {
    const drawn = importCampus(edit('places', '*', 'map_x', '', edit('places', '*', 'map_y', '')), details);
    if (!drawn.ok) throw new Error(JSON.stringify(drawn.issues));
    const at = (id: string) => drawn.event.venue.nodes.find((node) => node.id === id)!.position;
    expect(at('plaza').x).toBeCloseTo(at('gate').x, 0);
    expect(at('gate').y - at('plaza').y).toBeCloseTo(80, 0);
    expect(at('east-corner').x - at('plaza').x).toBeCloseTo(90, 0);
    expect(problems(edit('places', 'cafe', 'map_x', '', edit('places', 'cafe', 'map_y', '')))).toHaveLength(2);
  });

  it.each<[string, Table, string, string, string, string]>([
    ['visitor access is yes or no', 'places', 'cafe', 'visitor_access', 'maybe', 'places:10:visitor_access'],
    ['a direction must be stated', 'connections', 'plaza-west', 'direction', '', 'connections:3:direction'],
    ['a status must be stated', 'connections', 'plaza-west', 'status', '', 'connections:3:status'],
    ['step-free needs evidence', 'connections', 'plaza-west', 'step_free_basis', '', 'connections:3:step_free_basis'],
    ['a length for some means a length for all', 'connections', 'plaza-west', 'distance_m', '', 'connections:3:rough_length_m'],
    ['unknown place', 'connections', 'plaza-west', 'to', 'atlantis', 'connections:3:from'],
    ['decimal comma or unit', 'connections', 'plaza-west', 'distance_m', '90 m', 'connections:3:distance_m'],
    ['half a coordinate', 'places', 'cafe', 'longitude', '', 'places:10:latitude'],
    ['two spellings of a building', 'places', 'hall-north', 'building', 'sample hall', 'places:9:building'],
    ['malformed bends', 'connections', 'plaza-west', 'bends', '10.0', 'connections:3:bends'],
    ['repeated place', 'places', 'cafe', 'id', 'gate', 'places:10:id'],
  ])('reports the line and column: %s', (_, table, id, column, value, where) => {
    expect(problems(edit(table, id, column, value)).join('\n')).toContain(where);
  });

  // Found by Codex (WM-04Q, P1): -12 was rounded up to a cost of 1, the cheapest there is.
  describe('numbers are checked as written, before any rounding', () => {
    const huge = '9'.repeat(400);
    const malformed = ['NaN', 'Infinity', '1e3', '0x10', '1,5', '--1', '1.', '.5', '12 m', '+3'];
    const length = ['-12', '-0.4', '0', '-0', '0.0', '100000.1', huge, `-${huge}`, `0.${'0'.repeat(400)}1`];
    const bad: Record<string, readonly string[]> = {
      'connections distance_m': length,
      'connections rough_length_m': length,
      'places accuracy_m': length,
      'places map_x': ['100001', '-100001', huge],
      'places map_y': ['100001', '-100001', huge],
      'places latitude': ['90.1', '-90.1', huge],
      'places longitude': ['180.1', '-180.1', huge],
      'places qr_facing': ['-1', '360', huge],
    };
    // A comma would need quoting in the file; the test tables have none.
    const cases = Object.entries(bad).flatMap(([where, values]) => {
      const [table, column] = where.split(' ') as [Table, string];
      return [...values, ...malformed].filter((value) => !value.includes(',')).map((value) => [table, column, value.slice(0, 12), value] as const);
    });

    it.each(cases)('%s %s: %s', (table, column, _, value) => {
      const [id, line] = table === 'places' ? ['gate', 2] : ['plaza-north', 5];
      // Alone in its row, so that a valid measured length cannot hide a bad rough one, nor the reverse.
      const alone = column === 'rough_length_m' ? edit(table, id, 'distance_m', '') : tables;
      const found = problems(edit(table, id, column, value, alone));
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(`${table}:${line}:${column} `);
    });

    it('a valid measured length does not excuse a bad rough one', () => {
      expect(problems(edit('connections', 'plaza-north', 'rough_length_m', '-12'))).toHaveLength(1);
    });

    it('limits themselves, fractions and empty cells stay valid', () => {
      const cost = (column: string, value: string) => {
        const result = importCampus(edit('connections', 'plaza-north', column, value, edit('connections', 'plaza-north', 'distance_m', '')), details);
        if (!result.ok) throw new Error(JSON.stringify(result.issues));
        const { cost, distance } = result.event.venue.edges.find((each) => each.id === 'plaza-north')!;
        return [cost, distance];
      };
      expect(cost('distance_m', '0.4')).toEqual([1, 0.4]);
      expect(cost('distance_m', '100000')).toEqual([100000, 100000]);
      expect(cost('rough_length_m', '0.4')).toEqual([1, undefined]);
      expect(cost('rough_length_m', '100000')).toEqual([100000, undefined]);
      expect(problems(edit('places', 'gate', 'qr_facing', ''))).toEqual([]);
      expect(problems(edit('places', 'gate', 'qr_facing', '359.9'))).toEqual([]);
      expect(problems(edit('places', 'gate', 'map_x', '-100000'))).toEqual([]);
    });

    it.each(['10 -181', '91 0', '10 -140 5', '10', 'NaN 0', `${huge} 0`, '10 -140;'])('bends case %#', (value) => {
      expect(problems(edit('connections', 'gate-plaza', 'bends', value))).toEqual([expect.stringContaining('connections:2:bends ')]);
    });

    it('project files reject the same lengths and durations', () => {
      const withEdge = (change: object) => ({
        ...event,
        venue: { ...event.venue, edges: event.venue.edges.map((each, i) => (i === 0 ? { ...each, ...change } : each)) },
      });
      for (const field of ['distance', 'duration', 'cost']) {
        for (const value of [-12, 0, NaN, Infinity, 1e9]) expect(buildVenueModel(withEdge({ [field]: value })).ok, `${field} ${value}`).toBe(false);
      }
      expect(buildVenueModel(withEdge({ distance: undefined, duration: undefined })).ok).toBe(true);
    });
  });

  it('stairs cannot be confirmed step-free, and unknown stays unknown', () => {
    const wrong = edit('connections', 'north-hall', 'step_free', 'confirmed', edit('connections', 'north-hall', 'step_free_basis', 'x'));
    expect(problems(wrong).join()).toContain('cannot be step-free');
    const blank = importCampus(edit('connections', 'plaza-west', 'step_free', ''), details);
    expect(blank.ok && blank.event.venue.edges.find((edge) => edge.id === 'plaza-west')!.stepFree).toEqual({ status: 'unknown' });
  });

  it('reads what spreadsheets write', () => {
    const windows = { places: `\uFEFF${tables.places.replace(/\n/g, '\r\n')}`, connections: tables.connections };
    expect(importCampus(windows, details)).toEqual(imported);
    const quoted = importCampus({ ...tables, places: tables.places.replace('Sample Cafe', '"Sample ""Sea"", Cafe"') }, details);
    expect(quoted.ok && quoted.event.destinations.at(-1)!.name).toBe('Sample "Sea", Cafe');
    expect(problems({ ...tables, places: tables.places.replaceAll(',', ';') })[0]).toContain('comma-separated');
    expect(problems({ ...tables, places: `${tables.places}"open` })).toEqual(['places:1 A quotation mark is never closed.']);
  });
});
