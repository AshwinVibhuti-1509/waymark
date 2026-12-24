/**
 * WAYMARK — RVCE Edition: Source-backed Campus Landmark Directory & Surveyed Graph Import Slot.
 *
 * Consumes wm-02x/rvce-explore dataset verbatim. Never fabricates RVCE building coordinates,
 * pedestrian distances, or step-free routes while routingReady === false.
 *
 * When the owner supplies verified `places.csv` and `connections.csv`, `importCampusTables`
 * parses them through the canonical engine and activates live `VenueCanvas` + `findAlternatives`.
 */
import { useMemo, useRef, useState } from 'react';
import {
  LIMITS,
  asId,
  type DestinationCategory,
  type DestinationId,
  type EventId,
  type NodeId,
  type RouteFound,
  type RouteProfile,
  type ValidationIssue,
} from '../contracts';
import {
  CONNECTION_COLUMNS,
  PLACE_COLUMNS,
  explainRouteFailure,
  findAlternatives,
  pointOnMap,
} from '../core';
import { BrandMark, CategoryIcon, StepFreeIcon, ToolIcon } from '../components/Icons';
import { VenueCanvas } from '../components/VenueCanvas';
import { downloadTextFile, formatDistance } from '../components/format';
import { importCampusTables, pixelsPerMetreFromFit, type LoadedCampusGraph } from './campusLoader';
import rawCampus from './rvce/rvce-campus-dataset.json';

interface Coordinates {
  readonly lat: number;
  readonly lng: number;
  readonly precision: string;
  readonly sourceId?: string;
  readonly attribution?: string;
}

interface RvceLandmark {
  readonly id: string;
  readonly name: string;
  readonly waymarkCategory: DestinationCategory;
  readonly exploreCategory: string;
  readonly description: string;
  readonly sourceIds: readonly string[];
  readonly verificationStatus: string;
  readonly coordinates: Coordinates | null;
  readonly visitorAccess: {
    readonly publiclyAccessible: boolean;
    readonly restrictions: string;
  };
  readonly defaultStopDurationSeconds: number | null;
}

interface RvceDataset {
  readonly waymarkContractCompat: {
    readonly routingReady: boolean;
    readonly reason: string;
  };
  readonly campus: {
    readonly id: string;
    readonly name: string;
    readonly address: string;
    readonly areaAcres: number;
    readonly lastVerifiedDate: string;
    readonly referenceCoordinates: Coordinates;
  };
  readonly verifiedLandmarks: readonly RvceLandmark[];
  readonly accessibilityMetadata: {
    readonly campusLevelInstitutionalStatement: string;
    readonly confirmedStepFreeEdgeCount: number;
    readonly policy: string;
  };
  readonly excludedNonPublicAreas: readonly {
    readonly category: string;
    readonly examples: string;
    readonly sourceIds: readonly string[];
  }[];
}

const dataset = rawCampus as unknown as RvceDataset;

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  'SRC-01': 'https://rvce.edu.in/',
  'SRC-02': 'https://rvce.edu.in/facilities/',
  'SRC-03': 'https://rvce.edu.in/facilities/food-court/',
  'SRC-04': 'https://rvce.edu.in/facilities/auditorium_and_seminar_halls/',
  'SRC-05': 'https://rvce.edu.in/wp-content/uploads/2025/11/5.1.2_list-and-circular_career-guidance.pdf',
  'SRC-06': 'https://rvce.edu.in/library/',
  'SRC-07': 'https://rvce.edu.in/library/facilities/',
  'SRC-08': 'https://rvce.edu.in/department-of-physical-education-sports/infrastructure-facility/',
  'SRC-09': 'http://oldback.rvce.edu.in/?q=infra',
  'SRC-10': 'https://rvce.edu.in/programmes/',
  'SRC-11': 'https://rvce.edu.in/research_consulting/centre-of-excellence/',
  'SRC-12': 'https://rvce.edu.in/innovative_teams/',
  'SRC-13': 'https://www.wikidata.org/wiki/Q7273419',
  'SRC-14': 'https://en.wikipedia.org/wiki/Pattanagere_metro_station',
};

const CATEGORY_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'food', label: 'Food' },
  { id: 'event-venue', label: 'Events' },
  { id: 'academic-landmark', label: 'Academic' },
  { id: 'open-space', label: 'Open' },
  { id: 'sports', label: 'Sports' },
  { id: 'services', label: 'Services' },
  { id: 'medical-help', label: 'Health' },
  { id: 'transit', label: 'Transit' },
  { id: 'entrance', label: 'Entry' },
];

export function ExploreCampus() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedId, setSelectedId] = useState<string>(dataset.verifiedLandmarks[0]?.id ?? '');
  const [dirOriginId, setDirOriginId] = useState<string>(dataset.verifiedLandmarks[0]?.id ?? '');
  const [dirDestId, setDirDestId] = useState<string>(dataset.verifiedLandmarks[1]?.id ?? dataset.verifiedLandmarks[0]?.id ?? '');

  // Optional imported surveyed campus CSV graph (`places.csv` + `connections.csv`)
  const [importOpen, setImportOpen] = useState(false);
  const [placesFile, setPlacesFile] = useState<{ name: string; text: string } | null>(null);
  const [connectionsFile, setConnectionsFile] = useState<{ name: string; text: string } | null>(null);
  const [graphLabel, setGraphLabel] = useState('Surveyed Campus Graph');
  const [importErrors, setImportErrors] = useState<readonly ValidationIssue[]>([]);
  const [importSizeError, setImportSizeError] = useState<string | null>(null);
  const [loadedGraph, setLoadedGraph] = useState<LoadedCampusGraph | null>(null);

  // Interactive route preview state when a surveyed CSV graph is loaded
  const [graphFromId, setGraphFromId] = useState<NodeId | null>(null);
  const [graphDestId, setGraphDestId] = useState<DestinationId | null>(null);
  const [graphProfile, setGraphProfile] = useState<RouteProfile>('standard');
  const [graphAltIdx, setGraphAltIdx] = useState(0);
  const [routePulse, setRoutePulse] = useState(0);

  const placesInputRef = useRef<HTMLInputElement>(null);
  const connInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.verifiedLandmarks.filter((lm) => {
      if (category !== 'all' && lm.exploreCategory !== category) return false;
      if (!q) return true;
      return (
        lm.name.toLowerCase().includes(q) ||
        lm.description.toLowerCase().includes(q) ||
        lm.exploreCategory.toLowerCase().includes(q) ||
        lm.visitorAccess.restrictions.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const selected = dataset.verifiedLandmarks.find((l) => l.id === selectedId) ?? null;
  const refPoints = dataset.verifiedLandmarks.filter((l) => l.coordinates !== null);

  async function readCsvUpload(file: File, target: 'places' | 'connections') {
    if (file.size > LIMITS.documentBytes) {
      setImportSizeError(`"${file.name}" exceeds the 2 MB file size limit.`);
      return;
    }
    setImportSizeError(null);
    const text = await file.text();
    if (target === 'places') setPlacesFile({ name: file.name, text });
    else setConnectionsFile({ name: file.name, text });
  }

  function runCampusImport() {
    if (!placesFile || !connectionsFile) {
      setImportSizeError('Select both places.csv and connections.csv before importing.');
      return;
    }
    setImportSizeError(null);
    const nowMs = Date.now();
    const startsAt = new Date(nowMs).toISOString();
    const endsAt = new Date(nowMs + 8 * 60 * 60 * 1000).toISOString();
    const res = importCampusTables(
      { places: placesFile.text, connections: connectionsFile.text },
      {
        id: asId<EventId>('imported-campus'),
        name: graphLabel.trim() || 'Imported Campus Graph',
        timeZone: 'Asia/Kolkata',
        startsAt,
        endsAt,
        origin: { kind: 'organizer' },
      },
    );
    if (!res.ok) {
      setImportErrors(res.issues);
      setLoadedGraph(null);
      return;
    }
    setImportErrors([]);
    setLoadedGraph(res.graph);
    const startCandidate =
      res.graph.event.checkpoints[0]?.nodeId ?? res.graph.event.venue.nodes[0]?.id ?? null;
    const destCandidate =
      res.graph.event.destinations.find((d) => d.id === 'to-hall-south')?.id ??
      res.graph.event.destinations[1]?.id ??
      res.graph.event.destinations[0]?.id ??
      null;
    setGraphFromId(startCandidate);
    setGraphDestId(destCandidate);
    setGraphAltIdx(0);
    setRoutePulse((p) => p + 1);
  }

  function clearImportedGraph() {
    setLoadedGraph(null);
    setImportErrors([]);
    setGraphFromId(null);
    setGraphDestId(null);
    setGraphAltIdx(0);
  }

  const graphAlternatives = useMemo(() => {
    if (!loadedGraph || !graphFromId || !graphDestId) return null;
    return findAlternatives(loadedGraph.model, {
      origin: { kind: 'node', nodeId: graphFromId },
      destinationId: graphDestId,
      constraints: { profile: graphProfile },
    });
  }, [graphDestId, graphFromId, graphProfile, loadedGraph]);

  const foundRoutes: readonly RouteFound[] =
    graphAlternatives?.status === 'found' ? graphAlternatives.routes : [];
  const activeGraphAltIdx = foundRoutes.length > 0 ? Math.min(graphAltIdx, foundRoutes.length - 1) : 0;
  const activeGraphRoute =
    foundRoutes.length > 0
      ? foundRoutes[activeGraphAltIdx]!
      : graphAlternatives && graphAlternatives.status !== 'found'
        ? graphAlternatives
        : null;
  const graphPpm = useMemo(() => pixelsPerMetreFromFit(loadedGraph?.mapFit ?? null), [loadedGraph]);
  const graphStartPoint = useMemo(() => {
    if (!loadedGraph || !graphFromId) return null;
    return pointOnMap(loadedGraph.model, { kind: 'node', nodeId: graphFromId });
  }, [graphFromId, loadedGraph]);

  return (
    <div className="explore-shell">
      <header className="wm-topbar">
        <a href="#/" className="wm-brand" aria-label="WAYMARK Home">
          <span className="wm-brand-mark"><BrandMark size={18} /></span>
          <span className="wm-brand-text">
            <span className="wm-brand-name">WAYMARK</span>
            <span className="wm-brand-sub">RVCE Edition · Explore</span>
          </span>
        </a>
        <nav className="mode-nav" aria-label="Quick navigation">
          <a href="#/go">Event Go</a>
          <a href="#/studio">Studio</a>
        </nav>
      </header>

      <main className="explore-main">
        <section className="explore-hero">
          <span className="eyebrow">Independent Student Project · Not Officially Affiliated With RVCE</span>
          <h1 className="explore-title">Explore RVCE Campus</h1>
          <div style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>
            {dataset.campus.name} · {dataset.campus.address} · {dataset.campus.areaAcres} acres (checked {dataset.campus.lastVerifiedDate})
          </div>
        </section>

        <div className="explore-banner" role="status">
          <strong>Directory-Only Mode · Routes Unverified:</strong> {dataset.waymarkContractCompat.reason}
        </div>

        <div className="explore-grid">
          <div className="explore-controls">
            <div className="go-search-box">
              <ToolIcon name="search" size={16} />
              <input
                type="search"
                aria-label="Search RVCE landmarks and facilities"
                placeholder="Search Cafe Mingos, Library, IEM Auditorium, Metro…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button type="button" className="btn btn-ghost btn-compact" onClick={() => setSearch('')} aria-label="Clear search">
                  <ToolIcon name="close-x" size={14} />
                </button>
              )}
            </div>

            <div className="explore-chips" role="group" aria-label="Landmark categories">
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="layer-pill"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="explore-cards">
              {filtered.length === 0 ? (
                <div className="insp-card" style={{ color: 'var(--ink-3)', padding: 18 }}>
                  No verified landmarks match “{search}”.
                </div>
              ) : (
                filtered.map((lm) => (
                  <article
                    key={lm.id}
                    className="landmark-card"
                    data-selected={lm.id === selectedId}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span className="go-dest-icon"><CategoryIcon category={lm.waymarkCategory} size={16} /></span>
                      <span className={`tag ${lm.coordinates ? 'tag-valid' : 'tag-amber'}`}>
                        {lm.coordinates ? `Coords: ${lm.coordinates.precision}` : 'Coords unverified'}
                      </span>
                    </div>
                    <h3>{lm.name}</h3>
                    <p className="landmark-desc">{lm.description}</p>
                    <div className="landmark-meta">
                      <span className="tag">{lm.exploreCategory}</span>
                      <span className={`tag ${lm.visitorAccess.publiclyAccessible ? '' : 'tag-signal'}`}>
                        {lm.visitorAccess.publiclyAccessible ? 'Public/Event access' : 'Restricted access'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
                      {lm.visitorAccess.restrictions}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {lm.sourceIds.map((sid) => {
                          const url = SOURCE_LABELS[sid];
                          return url ? (
                            <a
                              key={sid}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-compact"
                              style={{ padding: '0 8px' }}
                            >
                              {sid} ↗
                            </a>
                          ) : (
                            <span key={sid} className="tag">{sid}</span>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className={lm.id === selectedId ? 'btn btn-primary btn-compact' : 'btn btn-compact'}
                        onClick={() => setSelectedId(lm.id)}
                      >
                        Details
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>

          {/* Right column: Campus Map Slot + CSV Importer + Selected Landmark + Policies */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <section className="explore-map-slot" aria-label={loadedGraph ? 'Imported campus map' : 'RVCE reference map frame'}>
              <div className="explore-map-head">
                <span className="micro">
                  {loadedGraph ? `${loadedGraph.event.name} · Live Graph` : 'Campus Map Slot · Survey Pending'}
                </span>
                <span className={`tag ${loadedGraph ? 'tag-valid' : 'tag-amber'}`}>
                  {loadedGraph
                    ? `Route basis: ${loadedGraph.costBasis === 'drawn' ? 'drawn map length (unmeasured)' : loadedGraph.costBasis}`
                    : 'Routing Ready: No'}
                </span>
              </div>

              {!loadedGraph ? (
                <>
                  <svg viewBox="0 0 420 260" role="img" aria-label="Reference coordinate frame for Pattanagere Metro Exit A and RVCE campus centroid (not a walkable map)" style={{ width: '100%', background: '#F7F4EC', display: 'block' }}>
                    <defs>
                      <pattern id="rvce-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                        <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#E0DACB" strokeWidth="0.8" />
                      </pattern>
                    </defs>
                    <rect width="420" height="260" fill="url(#rvce-grid)" />
                    <rect x="14" y="14" width="392" height="232" fill="none" stroke="#24231F" strokeWidth="1.2" strokeDasharray="5 4" />
                    <text x="24" y="34" fontSize="9.5" fontFamily="monospace" fontWeight="700" fill="#5F5A50">
                      VERIFIED REFERENCE POINTS ONLY · NO BUILDING FOOTPRINTS YET
                    </text>
                    {refPoints.map((pt) => {
                      const isMetro = pt.id === 'rvce-pattanagere-metro-a';
                      const cx = isMetro ? 108 : 292;
                      const cy = isMetro ? 128 : 162;
                      return (
                        <g key={pt.id}>
                          <circle cx={cx} cy={cy} r={isMetro ? 10 : 18} fill={isMetro ? '#24231F' : 'rgba(184, 60, 41, 0.14)'} stroke={isMetro ? '#24231F' : '#B83C29'} strokeWidth="2" />
                          {!isMetro && <circle cx={cx} cy={cy} r="5" fill="#B83C29" />}
                          <text x={cx} y={cy + (isMetro ? 25 : 35)} textAnchor="middle" fontSize="10" fontWeight="700" fill="#24231F">
                            {isMetro ? 'Pattanagere Metro (Exit A)' : 'RVCE Campus Centroid'}
                          </text>
                          <text x={cx} y={cy + (isMetro ? 38 : 48)} textAnchor="middle" fontSize="8.5" fontFamily="monospace" fill="#5F5A50">
                            {pt.coordinates!.lat.toFixed(5)}°N, {pt.coordinates!.lng.toFixed(5)}°E
                          </text>
                        </g>
                      );
                    })}
                    <line x1="118" y1="130" x2="274" y2="158" stroke="#8A560C" strokeWidth="1.5" strokeDasharray="4 4" />
                    <rect x="148" y="96" width="118" height="16" fill="#F3E6CE" stroke="#8A560C" strokeWidth="1" rx="2" />
                    <text x="207" y="107" textAnchor="middle" fontSize="7.5" fontFamily="monospace" fontWeight="700" fill="#6F4407">
                      NOT A VERIFIED ROUTE
                    </text>
                  </svg>
                  <div className="explore-map-foot">
                    Schematic positions show only public reference anchors (not to scale). Once the owner supplies surveyed <code>places.csv</code> and <code>connections.csv</code>, import them below to mount <code>VenueCanvas</code> directly. {dataset.campus.referenceCoordinates.attribution}.
                  </div>
                </>
              ) : (
                <>
                  <div className="explore-canvas-box">
                    <VenueCanvas
                      event={loadedGraph.event}
                      model={loadedGraph.model}
                      activeFloorIds={loadedGraph.event.venue.floors.map((f) => f.id)}
                      activeViewLabel={loadedGraph.event.name}
                      floorAnimDir={null}
                      layers={{
                        spaces: true,
                        graph: true,
                        signs: false,
                        coverage: false,
                        stepFree: graphProfile === 'step-free',
                        teams: false,
                        grid: true,
                      }}
                      tool="pan"
                      selection={{ kind: 'none' }}
                      signageSpec={null}
                      suppressedFaces={[]}
                      activeRoute={activeGraphRoute}
                      alternativeRoutes={foundRoutes}
                      selectedRouteIndex={activeGraphAltIdx}
                      onSelectAlternative={(idx) => {
                        setGraphAltIdx(idx);
                        setRoutePulse((p) => p + 1);
                      }}
                      visitorPosition={
                        graphStartPoint
                          ? { point: graphStartPoint, pixelsPerMetre: graphPpm, status: 'matched', label: 'START' }
                          : null
                      }
                      scaleMetresPerUnit={graphPpm ? 1 / graphPpm : null}
                      showCompass={loadedGraph.geo !== null}
                      routePulse={routePulse}
                      compilePulse={0}
                      compact
                      onSelect={(target) => {
                        if (target.kind === 'node') {
                          const d = loadedGraph.event.destinations.find((dest) => dest.nodeId === target.id);
                          if (d) setGraphDestId(d.id);
                          else setGraphFromId(target.id);
                        }
                      }}
                    />
                  </div>
                  <div className="explore-graph-controls">
                    <div className="field">
                      <label htmlFor="exp-graph-from">Starting point</label>
                      <select
                        id="exp-graph-from"
                        className="select"
                        value={graphFromId ?? ''}
                        onChange={(e) => {
                          setGraphFromId(e.target.value ? asId<NodeId>(e.target.value) : null);
                          setGraphAltIdx(0);
                          setRoutePulse((p) => p + 1);
                        }}
                      >
                        {loadedGraph.event.venue.nodes.map((n) => (
                          <option key={n.id} value={n.id}>{n.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="exp-graph-dest">Destination</label>
                      <select
                        id="exp-graph-dest"
                        className="select"
                        value={graphDestId ?? ''}
                        onChange={(e) => {
                          setGraphDestId(e.target.value ? asId<DestinationId>(e.target.value) : null);
                          setGraphAltIdx(0);
                          setRoutePulse((p) => p + 1);
                        }}
                      >
                        {loadedGraph.event.destinations.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-compact"
                        aria-pressed={graphProfile === 'step-free'}
                        style={{
                          background: graphProfile === 'step-free' ? 'var(--valid)' : 'var(--white)',
                          borderColor: graphProfile === 'step-free' ? 'var(--valid)' : 'var(--concrete-strong)',
                          color: graphProfile === 'step-free' ? '#FFFFFF' : 'var(--ink)',
                        }}
                        onClick={() => {
                          setGraphProfile((p) => (p === 'standard' ? 'step-free' : 'standard'));
                          setGraphAltIdx(0);
                          setRoutePulse((p) => p + 1);
                        }}
                      >
                        <StepFreeIcon size={14} />
                        {graphProfile === 'step-free' ? 'Step-Free ON' : 'Step-Free'}
                      </button>
                      <button type="button" className="btn btn-compact" onClick={clearImportedGraph}>
                        Clear imported graph
                      </button>
                    </div>

                    {foundRoutes.length > 0 && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {foundRoutes.map((r, i) => (
                          <button
                            key={i}
                            type="button"
                            className="go-alt-pill"
                            aria-pressed={i === activeGraphAltIdx}
                            onClick={() => {
                              setGraphAltIdx(i);
                              setRoutePulse((p) => p + 1);
                            }}
                          >
                            <span className="go-alt-swatch" data-primary={i === 0} />
                            <span className="go-alt-title">{i === 0 ? 'Shortest' : `Alt ${i + 1}`}</span>
                            <span className="mono go-alt-meta">
                              {r.distance.status === 'measured' ? formatDistance(r.distance.value) : `${r.edgeIds.length} seg`}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {graphAlternatives?.status === 'failed' && (
                      <div className="insp-card" data-alert="signal" style={{ fontSize: 12 }}>
                        {explainRouteFailure(loadedGraph.model, graphAlternatives.reason)}
                      </div>
                    )}

                    <div style={{ fontSize: 11, color: 'var(--ink-3)', lineHeight: 1.4 }}>
                      Imported {loadedGraph.event.venue.nodes.length} places, {loadedGraph.event.venue.edges.length} verified connections
                      {loadedGraph.omitted.length > 0 ? `, ${loadedGraph.omitted.length} omitted` : ''}.{' '}
                      {loadedGraph.geo ? 'All outdoor places have verified coordinates.' : 'Coordinates incomplete or absent — manual/QR mode only.'}
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Directory-only From / To selector (honestly displays unavailable state while survey pending) */}
            {!loadedGraph && (
              <section className="insp-card" aria-label="Planned route pair status">
                <span className="insp-title">Origin &amp; Destination Status</span>
                <div className="explore-route-pair">
                  <div className="field">
                    <label htmlFor="exp-dir-from">From (directory)</label>
                    <select id="exp-dir-from" className="select" value={dirOriginId} onChange={(e) => setDirOriginId(e.target.value)}>
                      {dataset.verifiedLandmarks.map((lm) => (
                        <option key={lm.id} value={lm.id}>{lm.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="exp-dir-to">To (directory)</label>
                    <select id="exp-dir-to" className="select" value={dirDestId} onChange={(e) => setDirDestId(e.target.value)}>
                      {dataset.verifiedLandmarks.map((lm) => (
                        <option key={lm.id} value={lm.id}>{lm.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--amber)', fontWeight: 600 }}>
                  Route unavailable until surveyed pedestrian connections are imported below.
                </div>
              </section>
            )}

            {/* Collapsible Campus CSV Import (`places.csv` + `connections.csv` -> `importCampus`) */}
            <section className="explore-import-panel" aria-label="Import surveyed campus graph">
              <button
                type="button"
                className="btn btn-compact"
                style={{ width: '100%', justifyContent: 'space-between' }}
                aria-expanded={importOpen}
                onClick={() => setImportOpen((v) => !v)}
              >
                <span>Import surveyed campus CSVs</span>
                <span>{importOpen ? 'Hide' : 'Show'}</span>
              </button>
              {importOpen && (
                <div className="explore-import-body">
                  <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                    Supply verified <code>places.csv</code> and <code>connections.csv</code> (max 2 MB each). Parsed locally in this browser via <code>importCampus</code>; unverified rows are omitted and reported.
                  </div>
                  <div className="field">
                    <label htmlFor="exp-graph-name">Graph title</label>
                    <input
                      id="exp-graph-name"
                      className="input"
                      value={graphLabel}
                      onChange={(e) => setGraphLabel(e.target.value)}
                    />
                  </div>
                  <div className="grid-2">
                    <button type="button" className="btn btn-compact" onClick={() => placesInputRef.current?.click()}>
                      {placesFile ? `Places: ${placesFile.name}` : 'Choose places.csv'}
                    </button>
                    <button type="button" className="btn btn-compact" onClick={() => connInputRef.current?.click()}>
                      {connectionsFile ? `Paths: ${connectionsFile.name}` : 'Choose connections.csv'}
                    </button>
                  </div>
                  <input
                    ref={placesInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    aria-label="places.csv file"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void readCsvUpload(f, 'places');
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={connInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    aria-label="connections.csv file"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void readCsvUpload(f, 'connections');
                      e.target.value = '';
                    }}
                  />
                  <div className="grid-2">
                    <button type="button" className="btn btn-primary btn-compact" onClick={runCampusImport}>
                      Load CSV graph
                    </button>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => {
                        downloadTextFile('places.csv', `${PLACE_COLUMNS.join(',')}\n`, 'text/csv');
                        downloadTextFile('connections.csv', `${CONNECTION_COLUMNS.join(',')}\n`, 'text/csv');
                      }}
                    >
                      Blank templates
                    </button>
                  </div>

                  {importSizeError && (
                    <div className="insp-card" data-alert="signal" role="alert" style={{ fontSize: 12 }}>
                      {importSizeError}
                    </div>
                  )}

                  {importErrors.length > 0 && (
                    <div className="insp-card" data-alert="signal" role="alert" style={{ fontSize: 11.5 }}>
                      <strong>Import failed ({importErrors.length} issues)</strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                        {importErrors.slice(0, 8).map((err, i) => (
                          <li key={i}>
                            <span className="mono">{err.path.join(':')}</span> — {err.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {loadedGraph && loadedGraph.omitted.length > 0 && (
                    <div className="insp-card" data-alert="amber" style={{ fontSize: 11.5 }}>
                      <strong>Omitted rows ({loadedGraph.omitted.length})</strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                        {loadedGraph.omitted.slice(0, 8).map((o, i) => (
                          <li key={i}>
                            <code>{o.table}</code> / <code>{o.id}</code>: {o.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {loadedGraph && loadedGraph.geoIssues.length > 0 && (
                    <div className="insp-card" data-alert="amber" style={{ fontSize: 11.5 }}>
                      <strong>Positioning disabled</strong>
                      <div>{loadedGraph.geoIssues[0]?.message}</div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {selected && (
              <section className="insp-card" aria-label="Selected landmark details">
                <span className="micro" style={{ color: 'var(--ink-3)' }}>Selected Landmark</span>
                <strong style={{ fontSize: 16 }}>{selected.name}</strong>
                <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{selected.description}</div>
                <div style={{ fontSize: 12 }}>
                  <strong>Access:</strong> {selected.visitorAccess.restrictions}
                </div>
                <div style={{ fontSize: 12 }}>
                  <strong>Route status:</strong>{' '}
                  <span style={{ color: 'var(--amber)', fontWeight: 600 }}>Unavailable (survey required)</span>
                </div>
              </section>
            )}

            <section className="explore-exclusions">
              <span className="insp-title">Accessibility Policy</span>
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                {dataset.accessibilityMetadata.campusLevelInstitutionalStatement}
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--amber)' }}>
                Confirmed step-free edges: {dataset.accessibilityMetadata.confirmedStepFreeEdgeCount}. {dataset.accessibilityMetadata.policy}
              </div>
            </section>

            <section className="explore-exclusions">
              <span className="insp-title">Excluded Non-Public Areas</span>
              <ul>
                {dataset.excludedNonPublicAreas.map((area) => (
                  <li key={area.category}>
                    <strong>{area.category.replace(/-/g, ' ')}:</strong> {area.examples}
                  </li>
                ))}
              </ul>
            </section>

            <div className="insp-card">
              <span className="insp-title">Test Outdoor Navigation Engine</span>
              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                <strong>Synthetic Pacific Fixture</strong> is an explicitly invented outdoor campus at 10°N, 140°W demonstrating alternative routes, opt-in device location, off-route detection, and arrival states. It is <strong>not</strong> RVCE geography.
              </div>
              <a href="#/go/synthetic-campus" className="btn btn-primary btn-compact">
                Open Synthetic Outdoor Demo →
              </a>
            </div>

            <div className="insp-card">
              <span className="insp-title">Try Full Routing &amp; Signage Demo</span>
              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                <strong>KINETICA 2027</strong> is a separate fictional exhibition venue demonstrating compiled signage, coverage tests, corridor closures, and step-free routing. It is not RVCE geography.
              </div>
              <div className="grid-2">
                <a href="#/go/kinetica-2027/at/cp-registration" className="btn btn-primary btn-compact">Open Fictional Go Demo</a>
                <a href="#/studio" className="btn btn-compact">Open Studio Compiler</a>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
