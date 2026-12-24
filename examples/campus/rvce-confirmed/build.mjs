/*
 * Puts the confirmed RVCE paths on OpenStreetMap's own ways and draws the buildings around
 * them. Run after changing the tables or points.json:  node examples/campus/rvce-confirmed/build.mjs
 *
 * It fills in map_x, map_y and rough_length_m, and writes geometry.json. Everything drawn
 * comes from osm-extract.json, except the connections in DRAWN_BY_HAND.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const read = (name) => readFileSync(file(name), 'utf8');
const osm = JSON.parse(read('osm-extract.json'));
const points = JSON.parse(read('points.json'));

/** Walked by the owner but missing in OpenStreetMap. Bends as [latitude, longitude]. */
const DRAWN_BY_HAND = { 'path-08-2': [[12.92455, 77.50019], [12.92473, 77.50038]] };

/** Which outline belongs to which place. */
const BUILDINGS = {
  'admin-block': ['way/133053007'],
  'civil-dept': ['way/133052110'],
  'eee-dept': ['way/133117327'],
  'ece-dept': ['way/133052270'],
  'cse-dept': ['way/133051269'],
  'iem-auditorium': ['way/133053117'],
  'telecommunication-dept': ['way/133259801', 'way/715447530'],
  'workshops': ['relation/8833996'],
  'design-thinking-huddle': ['way/133053072'],
  'biotech-quadrangle': ['way/132995520'],
  'chemical-engineering': ['relation/9662935'],
  'mingos-cafe': ['way/581289540'],
  'big-mingos': ['way/513025074'],
  'new-library': ['way/1286468176'],
  'ise-aerospace-dept': ['way/133052927'],
  'health-centre': ['way/695545711'],
  'pe-sports-dept': ['way/1327820779'],
};
const RESIDENTIAL = ['relation/17634694', 'way/581289525', 'way/133052565', 'way/133117221', 'way/1327820771'];
/** The sports ground, and the open strip towards CSE that OpenStreetMap maps as parking. */
const GROUNDS = { 'way/1313225783': 'field', 'way/1319007276': 'open' };
const CAMPUS = 'way/55685638';

/* A flat plan in metres, turned so that the central avenue runs straight down as people walk in. */
const RADIANS = Math.PI / 180;
const METRES = 6_371_008.8 * RADIANS;
const [lat0, lon0] = points['north-crossing'];
const flat = ([lat, lon]) => [(lon - lon0) * METRES * Math.cos(lat0 * RADIANS), (lat - lat0) * METRES];
const [ax, ay] = flat(points['central-crossing']);
const length = Math.hypot(ax, ay);
const [cos, sin] = [-ay / length, -ax / length];
const turned = (point) => {
  const [east, north] = flat(point);
  return [east * cos - north * sin, -(east * sin + north * cos)];
};
const SCALE = 2;
const MARGIN = 60;
const all = Object.values(points).map(turned);
const [left, top] = [0, 1].map((k) => Math.min(...all.map((p) => p[k])) - MARGIN);
const [right, bottom] = [0, 1].map((k) => Math.max(...all.map((p) => p[k])) + MARGIN);
const round = (value) => Math.round(value * 10) / 10;
const draw = (point) => {
  const [x, y] = turned(point);
  return { x: round((x - left) * SCALE), y: round((y - top) * SCALE) };
};
const width = Math.ceil((right - left) * SCALE);
const height = Math.ceil((bottom - top) * SCALE);

/* The network of ways, with every point of the campus inserted into the segment it lies on. */
const metres = (a, b) => Math.hypot(...flat(a).map((v, k) => v - flat(b)[k]));
const segments = osm.elements
  .filter((element) => element.tags.highway)
  .flatMap(({ line, tags }) => line.slice(1).map((end, i) => ({ a: line[i], b: end, steps: tags.highway === 'steps' })));
const links = new Map();
const link = (a, b, steps) => {
  if (String(a) === String(b)) return;
  for (const [from, to] of [[a, b], [b, a]]) {
    if (!links.has(String(from))) links.set(String(from), []);
    links.get(String(from)).push({ to, steps });
  }
};
const placed = Object.values(points);
for (const { a, b, steps } of segments) {
  const on = placed.filter((p) => metres(a, p) + metres(p, b) - metres(a, b) < 0.02);
  const line = [a, ...on.sort((p, q) => metres(a, p) - metres(a, q)), b];
  for (let i = 1; i < line.length; i += 1) link(line[i - 1], line[i], steps);
}
function walk(from, to) {
  const best = new Map([[String(from), { at: from, total: 0, back: null, steps: false }]]);
  const open = new Set([String(from)]);
  while (open.size > 0) {
    const here = [...open].reduce((a, b) => (best.get(b).total < best.get(a).total ? b : a));
    open.delete(here);
    const { at, total } = best.get(here);
    if (here === String(to)) break;
    for (const { to: next, steps } of links.get(here) ?? []) {
      const sum = total + metres(at, next);
      if (sum < (best.get(String(next))?.total ?? Infinity)) {
        best.set(String(next), { at: next, total: sum, back: here, steps });
        open.add(String(next));
      }
    }
  }
  const line = [];
  let steps = false;
  for (let key = String(to); key; key = best.get(key).back) {
    if (!best.has(key)) return null;
    line.unshift(best.get(key).at);
    steps ||= best.get(key).steps;
  }
  return { line, steps };
}

function table(name) {
  const parse = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].slice(0, header?.length ?? undefined).map((m) => m[1]);
  const [first, ...lines] = read(name).trimEnd().split('\n');
  const header = first.split(',');
  const rows = lines.map((line) => Object.fromEntries(parse(line).map((value, i) => [header[i], value])));
  const save = () => writeFileSync(file(name), `${[first, ...rows.map((row) => header.map((key) => row[key]).join(','))].join('\n')}\n`);
  return { rows, save };
}

const places = table('places.csv');
for (const row of places.rows) {
  if (!points[row.id]) throw new Error(`points.json has no "${row.id}"`);
  ({ x: row.map_x, y: row.map_y } = draw(points[row.id]));
}
places.save();

const connections = table('connections.csv');
const courses = {};
for (const row of connections.rows) {
  const ends = [points[row.from], points[row.to]];
  const hand = DRAWN_BY_HAND[row.id];
  const found = hand ? { line: [ends[0], ...hand, ends[1]], steps: false } : walk(...ends);
  if (!found) throw new Error(`${row.id}: OpenStreetMap has no way between ${row.from} and ${row.to}`);
  if (found.steps !== (row.kind === 'stairs')) throw new Error(`${row.id}: steps in OpenStreetMap: ${found.steps}, in the table: ${row.kind}`);
  const total = found.line.slice(1).reduce((sum, end, i) => sum + metres(found.line[i], end), 0);
  if (total > 1.4 * metres(...ends) + 3) throw new Error(`${row.id}: a detour of ${Math.round(total)} m`);
  row.rough_length_m = Math.max(1, Math.round(total));
  const bends = found.line.slice(1, -1).map(draw);
  if (bends.length > 0) courses[row.id] = bends;
}
connections.save();

const inside = ([lat, lon], ring) =>
  ring.reduce((is, [a, b], i) => {
    const [c, d] = ring[(i + ring.length - 1) % ring.length];
    return a > lat !== c > lat && lon < ((d - b) * (lat - a)) / (c - a) + b ? !is : is;
  }, false);
const middle = (line) => [0, 1].map((k) => line.reduce((sum, p) => sum + p[k], 0) / line.length);
const campus = osm.elements.find((element) => element.id === CAMPUS).line;
const onPlan = (point) => {
  const { x, y } = draw(point);
  return x >= 0 && y >= 0 && x <= width && y <= height;
};
// A place that is still waiting for confirmation is drawn, but not as a place.
const active = new Set(places.rows.filter((row) => row.visitor_access === 'yes').map((row) => row.id));
const ownerOf = new Map(Object.entries(BUILDINGS).filter(([place]) => active.has(place)).flatMap(([place, ids]) => ids.map((id) => [id, place])));
const outlines = osm.elements
  .filter(({ id, tags, line }) => ownerOf.has(id) || (tags.building && inside(middle(line), campus) && onPlan(middle(line))))
  .map(({ id, line }) => ({
    osm: id,
    placeId: ownerOf.get(id) ?? null,
    kind: RESIDENTIAL.includes(id) ? 'residential' : ownerOf.has(id) ? 'place' : 'other',
    outline: line.slice(0, String(line[0]) === String(line.at(-1)) ? -1 : undefined).map(draw),
  }));
for (const [id, place] of ownerOf) if (!outlines.some((each) => each.osm === id)) throw new Error(`${place}: no outline ${id}`);

const geometry = {
  attribution: osm.attribution,
  attributionUrl: 'https://www.openstreetmap.org/copyright',
  licence: osm.licence,
  retrieved: osm.retrieved,
  viewBox: { width, height },
  /** Where north is on the plan, in degrees clockwise from up. */
  north: Math.round((((Math.atan2(-sin, cos) / RADIANS) % 360) + 360) % 360),
  /** How the plan was made, so that the app can place a phone's position on it (see toPlan). */
  plan: { latitude: lat0, longitude: lon0, cos, sin, left, top, unitsPerMetre: SCALE },
  drawnByHand: Object.keys(DRAWN_BY_HAND),
  courses,
  grounds: Object.entries(GROUNDS).map(([id, use]) => ({ osm: id, use, outline: osm.elements.find((element) => element.id === id).line.slice(0, -1).map(draw) })),
  buildings: outlines,
  roads: osm.elements
    .filter(({ tags, line }) => tags.highway && line.some((p) => inside(p, campus) && onPlan(p)))
    .map(({ tags, line }) => ({ kind: tags.highway === 'steps' ? 'steps' : /footway|path|pedestrian/.test(tags.highway) ? 'foot' : 'road', line: line.map(draw) })),
};
writeFileSync(file('geometry.json'), `${JSON.stringify(geometry).replace(/\},\{"(osm|kind)"/g, '},\n{"$1"')}\n`);
console.log(`${places.rows.length} places, ${connections.rows.length} connections, ${outlines.length} buildings, plan ${width} x ${height}, north at ${geometry.north} degrees`);
