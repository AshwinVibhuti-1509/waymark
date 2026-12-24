import { useMemo } from 'react';
import { asId, type DestinationId, type DiagramPoint, type NodeId } from '../contracts';
import { findRoute } from '../core';
import { RVCE_CONFIRMED_MODEL, RVCE_OSM_GEOMETRY } from '../attendee/rvce/rvce-osm-campus';
import { edgePolyline } from '../components/format';
import { BrandMark } from '../components/Icons';

const ROLE = 'waymark:role';
const line = (points: readonly DiagramPoint[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

function lastRole(): string | null {
  try {
    return window.localStorage.getItem(ROLE);
  } catch {
    return null;
  }
}

function remember(role: 'participant' | 'host') {
  try {
    window.localStorage.setItem(ROLE, role);
  } catch {
    // Only a convenience.
  }
}

/** The campus as a quiet drawing, with one real route on it. */
function CampusDrawing() {
  const route = useMemo(() => {
    const found = findRoute(RVCE_CONFIRMED_MODEL, {
      origin: { kind: 'node', nodeId: asId<NodeId>('main-entrance') },
      destinationId: asId<DestinationId>('to-new-library'),
      constraints: { profile: 'standard' },
    });
    if (found.status !== 'found') return [];
    return found.edgeIds.flatMap((id, i) => {
      const edge = RVCE_CONFIRMED_MODEL.edges.get(id)!;
      const points = edgePolyline(edge, RVCE_CONFIRMED_MODEL.nodes.get(edge.from)!, RVCE_CONFIRMED_MODEL.nodes.get(edge.to)!);
      return found.nodeIds[i] === edge.from ? [...points] : [...points].reverse();
    });
  }, []);
  const { width, height } = RVCE_OSM_GEOMETRY.viewBox;
  return (
    <svg className="ld-map" viewBox={`-30 50 ${width} ${height - 50}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {RVCE_OSM_GEOMETRY.grounds.filter((g) => g.use === 'field').map((g) => <polygon key={g.osm} points={line(g.outline)} fill="#DFE8D4" />)}
      {RVCE_OSM_GEOMETRY.roads.map((road, i) => (
        <polyline key={i} points={line(road.line)} fill="none" stroke="#FBF9F4" strokeWidth={road.kind === 'road' ? 11 : 5} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {RVCE_OSM_GEOMETRY.buildings.map((b) => (
        <polygon key={b.osm} points={line(b.outline)} fill={b.placeId === 'new-library' ? '#FFFFFF' : '#DDD5C7'} stroke={b.placeId === 'new-library' ? '#262521' : '#C6BCAE'} strokeWidth="1" />
      ))}
      <polyline className="ld-route" points={line(route)} pathLength={1} fill="none" stroke="#B44935" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      {route.length > 0 && <circle cx={route[0]!.x} cy={route[0]!.y} r="7" fill="#262521" stroke="#FFF" strokeWidth="2.5" />}
      {route.length > 0 && <circle cx={route.at(-1)!.x} cy={route.at(-1)!.y} r="7.5" fill="#B44935" stroke="#FFF" strokeWidth="2.5" />}
    </svg>
  );
}

export function Landing() {
  const last = lastRole();
  return (
    <main className="ld">
      <CampusDrawing />
      <div className="ld-panel">
        <div className="ld-brand">
          <span className="atlas-brand-mark"><BrandMark size={20} /></span>
          <span className="atlas-brand-name">WAYMARK</span>
        </div>
        <h1>RV College of Engineering</h1>
        <p>Find your way on campus, or plan an event.</p>
        <nav className="ld-roles" aria-label="Choose how to continue">
          <a className="ld-main" href="#/explore" onClick={() => remember('participant')}>
            <strong>Participant</strong>
            <span>Explore the campus and see your tasks</span>
            {last === 'participant' && <em>Last used</em>}
          </a>
          <a className="ld-second" href="#/host" onClick={() => remember('host')}>
            <strong>Host</strong>
            <span>Plan activities and print signs</span>
            {last === 'host' && <em>Last used</em>}
          </a>
        </nav>
        <p className="ld-foot">
          An independent student project, not an official RVCE service. Map ©{' '}
          <a href={RVCE_OSM_GEOMETRY.attributionUrl} target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        </p>
      </div>
    </main>
  );
}
