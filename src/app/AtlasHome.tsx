/**
 * WAYMARK — RVCE Edition: Map-First Editorial Atlas & Navigation Entry.
 *
 * Uses strictly the authoritative OpenStreetMap-based dataset in
 * `examples/campus/rvce-confirmed/` loaded via canonical `importCampus`
 * (paths walked by the owner; its `README.md` describes the contents).
 *
 * Map data © OpenStreetMap contributors (ODbL): https://www.openstreetmap.org/copyright
 * No schematic-derived shapes remain. QR codes are planned, not yet installed.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LIMITS,
  asId,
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
  type OmittedRow,
} from '../core';
import { BrandMark, CategoryIcon, DirectionArrow, StepFreeIcon, ToolIcon } from '../components/Icons';
import { RvceAtlasMap, type AtlasLayerState, type AtlasViewportInsets } from '../components/RvceAtlasMap';
import { VenueCanvas } from '../components/VenueCanvas';
import { downloadTextFile, formatDistance } from '../components/format';
import {
  RVCE_CONFIRMED_EVENT,
  RVCE_CONFIRMED_MODEL,
  RVCE_OSM_GEOMETRY,
  RVCE_CONFIRMED_PATH_COUNT,
  RVCE_PUBLIC_PLACES,
  searchCampus,
  searchable,
  type PlaceVisualKind,
  type RvceLandmark,
  type RvcePublicPlace,
} from '../attendee/rvce/rvce-osm-campus';
import { importCampusTables, pixelsPerMetreFromFit, type LoadedCampusGraph } from '../attendee/campusLoader';
import { hereOnPlan } from '../attendee/rvce/position';
import { useDeviceLocation } from '../attendee/useDeviceLocation';
import rawCampus from '../attendee/rvce/rvce-campus-dataset.json';
import { FileCheck } from './FileCheck';

interface DatasetLandmark {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly sourceIds: readonly string[];
  readonly visitorAccess: { readonly restrictions: string };
}

const SOURCE_URLS: Readonly<Record<string, string>> = {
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

const datasetLandmarks = (rawCampus as unknown as { readonly verifiedLandmarks: readonly DatasetLandmark[] }).verifiedLandmarks;
const datasetById = new Map<string, DatasetLandmark>(datasetLandmarks.map((l) => [l.id, l]));

const OMITTED_BECAUSE: Readonly<Record<OmittedRow['reason'], string>> = {
  'not-verified': 'nobody has confirmed this path (verified_basis is empty)',
  'place-omitted': 'one of its ends was left out',
  'not-for-visitors': 'visitors may not enter this place',
  'visitor-access-not-stated': 'the file does not say whether visitors may enter',
};
const OMITTED_SHOWN = 6;

/** Says what an import left out, so that a missing route is not a riddle. */
function ImportSummary({ graph }: { readonly graph: LoadedCampusGraph }) {
  const { omitted } = graph;
  const { nodes, edges } = graph.event.venue;
  const paths = omitted.filter((row) => row.table === 'connections').length;
  const places = omitted.length - paths;
  const left = [
    ...(paths > 0 ? [`${paths} ${paths === 1 ? 'connection' : 'connections'}`] : []),
    ...(places > 0 ? [`${places} ${places === 1 ? 'place' : 'places'}`] : []),
  ].join(' and ');
  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="atlas-honest-note">
        Imported {nodes.length} places, {edges.length} verified connections, {omitted.length} omitted.
        {edges.some((edge) => edge.stepFree.status === 'unknown') && ' “? Unverified” on the map means that step-free access is not checked.'}
      </div>
      {omitted.length > 0 && (
        <div className="atlas-omitted">
          <strong>Not used for directions: {left}</strong>
          <ul>
            {omitted.slice(0, OMITTED_SHOWN).map((row) => (
              <li key={`${row.table}:${row.id}`}>
                <code>{row.id}: {row.reason}</code> {OMITTED_BECAUSE[row.reason]}
              </li>
            ))}
            {omitted.length > OMITTED_SHOWN && <li>and {omitted.length - OMITTED_SHOWN} more</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

type FilterCat = 'all' | 'academic' | 'food' | 'event' | 'sports' | 'health' | 'services' | 'entry';
type SheetSnap = 'peek' | 'half' | 'full';
type OverlayModal = 'none' | 'provenance' | 'filecheck' | 'csv';

const CAT_PILLS: readonly { id: FilterCat; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'academic', label: 'Depts' },
  { id: 'food', label: 'Food' },
  { id: 'event', label: 'Events' },
  { id: 'sports', label: 'Sports' },
  { id: 'health', label: 'Health' },
  { id: 'services', label: 'Services' },
  { id: 'entry', label: 'Landmarks' },
];

const QUICK_PICK_IDS: readonly string[] = [
  'new-library',
  'big-mingos',
  'iem-auditorium',
  'admin-block',
  'biotech-quadrangle',
];

const KIND_LABELS: Readonly<Record<PlaceVisualKind, string>> = {
  hero: 'Landmark',
  academic: 'Department',
  food: 'Food',
  event: 'Venue',
  sports: 'Sports',
  health: 'Health',
  services: 'Service',
  entry: 'Entry',
  field: 'Field',
};

const QUICK_PLACES = QUICK_PICK_IDS.map((id) => RVCE_PUBLIC_PLACES.find((f) => f.id === id)).filter(
  (f): f is RvcePublicPlace => Boolean(f),
);

const DEFAULT_ORIGIN_NODE = asId<NodeId>('main-entrance');

const ROUTE_HONESTY_NOTE =
  "Paths walked by the project's author. Distance not measured. Step-free access not checked. Ends beside the building.";

function mapKindToCat(p: RvcePublicPlace): FilterCat {
  if (p.kind === 'hero') {
    if (p.id === 'new-library' || p.id === 'admin-block') return 'services';
    return 'entry';
  }
  if (p.kind === 'field') return 'sports';
  return p.kind;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

export function AtlasHome({ openPlace = null }: { readonly openPlace?: string | null }) {
  const isDesktop = useIsDesktop();
  const rvceModel = RVCE_CONFIRMED_MODEL;

  // `#/explore/{placeId}` opens with the way to that place, for example from a task.
  const [asked] = useState(() => (openPlace && RVCE_PUBLIC_PLACES.some((p) => p.id === openPlace) ? openPlace : null));
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const blurTimer = useRef<number | undefined>(undefined);
  const [category, setCategory] = useState<FilterCat>('all');
  const [directoryExpanded, setDirectoryExpanded] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>(asked ? 'half' : 'peek');
  /** `#/explore/tools`, linked from the host pages: the map with the tools for survey files. */
  const tools = openPlace === 'tools';
  const [layersOpen, setLayersOpen] = useState(tools);
  const [modal, setModal] = useState<OverlayModal>('none');
  const [layers, setLayers] = useState<AtlasLayerState>({
    massing25D: true,
    pathways: true,
    greens: true,
    restricted: true,
  });
  const [zoomReq, setZoomReq] = useState<{ readonly id: number; readonly action: 'in' | 'out' | 'fit' } | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(asked);
  const [landmark, setLandmark] = useState<RvceLandmark | null>(null);
  const [originNodeId, setOriginNodeId] = useState<NodeId>(DEFAULT_ORIGIN_NODE);
  const [routeOpen, setRouteOpen] = useState(asked !== null);
  const [profile, setProfile] = useState<RouteProfile>('standard');
  const [selectedAltIdx, setSelectedAltIdx] = useState(0);
  const [routePulse, setRoutePulse] = useState(0);
  const [navStepIdx, setNavStepIdx] = useState<number | null>(null);

  const [placesFile, setPlacesFile] = useState<{ name: string; text: string } | null>(null);
  const [connFile, setConnFile] = useState<{ name: string; text: string } | null>(null);
  const [importIssues, setImportIssues] = useState<readonly ValidationIssue[]>([]);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [loadedGraph, setLoadedGraph] = useState<LoadedCampusGraph | null>(null);
  const [graphFromId, setGraphFromId] = useState<NodeId | null>(null);
  const [graphDestId, setGraphDestId] = useState<DestinationId | null>(null);
  const [graphAltIdx, setGraphAltIdx] = useState(0);

  // The visitor's own position: only after they ask, only on this screen, never stored.
  const location = useDeviceLocation(!loadedGraph);
  const [follow, setFollow] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const locating = location.status !== 'idle' && location.status !== 'denied' && location.status !== 'unavailable';
  useEffect(() => {
    if (!locating) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [locating]);
  const here = useMemo(() => (location.fix ? hereOnPlan(location.fix, Math.max(now, location.fix.takenAt)) : null), [location.fix, now]);
  // Nobody watches the map while the page is hidden, so the phone need not either.
  const { stop: stopLocating } = location;
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') stopLocating();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [stopLocating]);
  const stopFollowing = useCallback(() => setFollow(false), []);
  const hereText =
    location.status === 'denied' ? 'Your browser does not share your position. You can allow it in the browser settings, or choose your start from the list.'
    : location.status === 'unavailable' ? 'This browser cannot tell your position. Choose your start from the list.'
    : location.status === 'error' && !here ? 'No position found yet. It works best outdoors.'
    : !here ? 'Looking for your position…'
    : here.status === 'elsewhere' ? 'You seem to be outside the campus.'
    : here.status === 'too-coarse' ? `Your position is only known to about ${here.metres} m, too little for this map.`
    : here.old ? 'Waiting for a new position…'
    : `You are about here, give or take ${here.metres} m.`;

  const placesRef = useRef<HTMLInputElement>(null);
  const connRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modal !== 'none') setModal('none');
      else if (layersOpen) setLayersOpen(false);
      else if (searchFocused) setSearchFocused(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layersOpen, modal, searchFocused]);

  const selectedPlace = useMemo(
    () => RVCE_PUBLIC_PLACES.find((f) => f.id === selectedId) ?? null,
    [selectedId],
  );
  const selectedDataset = selectedPlace?.datasetId ? datasetById.get(selectedPlace.datasetId) ?? null : null;

  const filteredPlaces = useMemo(() => {
    const q = searchable(search.trim());
    return RVCE_PUBLIC_PLACES.filter((p) => {
      if (
        category !== 'all' &&
        mapKindToCat(p) !== category &&
        !(category === 'academic' && p.id === 'biotech-quadrangle')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        searchable(p.name).includes(q) ||
        searchable(p.shortLabel).includes(q)
      );
    });
  }, [category, search]);

  const searchHits = useMemo(() => (search.trim() ? searchCampus(search).slice(0, 8) : null), [search]);

  const confirmedAlternatives = useMemo(() => {
    if (!routeOpen || !selectedPlace) return null;
    return findAlternatives(rvceModel, {
      origin: { kind: 'node', nodeId: originNodeId },
      destinationId: selectedPlace.destinationId,
      constraints: { profile },
    });
  }, [originNodeId, profile, routeOpen, rvceModel, selectedPlace]);

  const altRoutes: readonly RouteFound[] =
    confirmedAlternatives?.status === 'found' ? confirmedAlternatives.routes : [];
  const clampedAlt = altRoutes.length > 0 ? Math.min(selectedAltIdx, altRoutes.length - 1) : 0;
  const activeRoute =
    altRoutes.length > 0
      ? altRoutes[clampedAlt]!
      : confirmedAlternatives && confirmedAlternatives.status !== 'found'
        ? confirmedAlternatives
        : null;

  const activeRouteStairCount = useMemo(() => {
    if (!activeRoute || activeRoute.status !== 'found') return 0;
    return activeRoute.edgeIds.filter((eid) => rvceModel.edges.get(eid)?.kind === 'stairs').length;
  }, [activeRoute, rvceModel]);

  const csvAlts = useMemo(() => {
    if (!loadedGraph || !graphFromId || !graphDestId) return null;
    return findAlternatives(loadedGraph.model, {
      origin: { kind: 'node', nodeId: graphFromId },
      destinationId: graphDestId,
      constraints: { profile },
    });
  }, [graphDestId, graphFromId, loadedGraph, profile]);
  const csvRoutes: readonly RouteFound[] = csvAlts?.status === 'found' ? csvAlts.routes : [];
  const csvClamped = csvRoutes.length > 0 ? Math.min(graphAltIdx, csvRoutes.length - 1) : 0;
  const csvPpm = useMemo(() => pixelsPerMetreFromFit(loadedGraph?.mapFit ?? null), [loadedGraph]);

  const mapInsets: AtlasViewportInsets = useMemo(() => {
    if (isDesktop) {
      return { left: 338, top: 76, right: 68, bottom: 72 };
    }
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    const bottomPx =
      sheetSnap === 'full' ? Math.round(vh * 0.72) : sheetSnap === 'half' ? Math.round(vh * 0.49) : 158;
    return { left: 10, top: 174, right: 60, bottom: bottomPx };
  }, [isDesktop, sheetSnap]);

  const showFullList = directoryExpanded || category !== 'all' || search.trim().length > 0;

  const pickLandmark = (l: RvceLandmark) => {
    setSelectedId(null);
    setRouteOpen(false);
    setNavStepIdx(null);
    setLandmark(l);
    setSheetSnap('half');
  };

  const pickPlace = (p: RvcePublicPlace) => {
    setLandmark(null);
    setSelectedId(p.id);
    setSearchFocused(false);
    setRouteOpen(false);
    setDetailsOpen(false);
    setNavStepIdx(null);
    setSelectedAltIdx(0);
    setSheetSnap('half');
  };

  const openDirections = () => {
    if (!selectedPlace) return;
    setRouteOpen(true);
    setNavStepIdx(null);
    setSelectedAltIdx(0);
    setRoutePulse((p) => p + 1);
    setSheetSnap('half');
  };

  const triggerZoom = (action: 'in' | 'out' | 'fit') =>
    setZoomReq((prev) => ({ id: (prev?.id ?? 0) + 1, action }));

  async function readCsv(file: File, target: 'places' | 'connections') {
    if (file.size > LIMITS.documentBytes) {
      setImportMsg(`"${file.name}" exceeds the 2 MB file size limit.`);
      return;
    }
    setImportMsg(null);
    const text = await file.text();
    if (target === 'places') setPlacesFile({ name: file.name, text });
    else setConnFile({ name: file.name, text });
  }

  function submitCsvImport() {
    if (!placesFile || !connFile) {
      setImportMsg('Select both places.csv and connections.csv.');
      return;
    }
    const nowMs = Date.now();
    const res = importCampusTables(
      { places: placesFile.text, connections: connFile.text },
      {
        id: asId<EventId>('imported-campus'),
        name: 'Surveyed Campus Graph',
        timeZone: 'Asia/Kolkata',
        startsAt: new Date(nowMs).toISOString(),
        endsAt: new Date(nowMs + 8 * 60 * 60 * 1000).toISOString(),
        origin: { kind: 'organizer' },
      },
    );
    if (!res.ok) {
      setImportIssues(res.issues);
      setLoadedGraph(null);
      return;
    }
    setImportIssues([]);
    setImportMsg(null);
    setLoadedGraph(res.graph);
    setGraphFromId(res.graph.event.checkpoints[0]?.nodeId ?? res.graph.event.venue.nodes[0]?.id ?? null);
    setGraphDestId(res.graph.event.destinations[1]?.id ?? res.graph.event.destinations[0]?.id ?? null);
    setGraphAltIdx(0);
    setModal('none');
    setSheetSnap('half');
  }

  const cycleSheet = () => {
    setSheetSnap((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'));
  };

  return (
    <main className="atlas-shell" aria-label="WAYMARK RVCE campus map">
      <div className="atlas-canvas-stage">
        {!loadedGraph ? (
          <RvceAtlasMap
            model={rvceModel}
            layers={layers}
            selectedId={selectedId}
            originNodeId={routeOpen ? originNodeId : null}
            destinationNodeId={routeOpen ? selectedPlace?.placeId ?? null : null}
            activeRoute={routeOpen ? activeRoute : null}
            alternativeRoutes={routeOpen ? altRoutes : []}
            selectedAltIndex={clampedAlt}
            routePulse={routePulse}
            zoomRequest={zoomReq}
            insets={mapInsets}
            selectedLandmark={landmark}
            here={here?.status === 'shown' ? here : null}
            follow={follow}
            onMoveMap={stopFollowing}
            onSelectPlace={pickPlace}
            onSelectLandmark={pickLandmark}
            onSelectAlternative={(idx) => {
              setSelectedAltIdx(idx);
              setNavStepIdx(null);
              setRoutePulse((p) => p + 1);
            }}
          />
        ) : (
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
              stepFree: profile === 'step-free',
              teams: false,
              grid: true,
            }}
            tool="pan"
            selection={{ kind: 'none' }}
            signageSpec={null}
            suppressedFaces={[]}
            activeRoute={csvRoutes[csvClamped] ?? (csvAlts && csvAlts.status !== 'found' ? csvAlts : null)}
            alternativeRoutes={csvRoutes}
            selectedRouteIndex={csvClamped}
            onSelectAlternative={(idx) => {
              setGraphAltIdx(idx);
              setRoutePulse((p) => p + 1);
            }}
            scaleMetresPerUnit={csvPpm ? 1 / csvPpm : null}
            showCompass={loadedGraph.geo !== null}
            routePulse={routePulse}
            compilePulse={0}
            onSelect={() => {}}
          />
        )}
      </div>

      <header className="atlas-topbar">
        <a href="#/" className="atlas-brand" aria-label="WAYMARK RVCE Edition Home">
          <span className="atlas-brand-mark"><BrandMark size={17} /></span>
          <span className="atlas-brand-copy">
            <span className="atlas-brand-name">WAYMARK</span>
            <span className="atlas-brand-sub">RVCE</span>
          </span>
        </a>

        <div className="atlas-search-wrap">
          <div className="atlas-search-bar">
            <ToolIcon name="search" size={16} />
            <input
              type="search"
              aria-label="Search RVCE buildings and landmarks"
              placeholder="Where are you headed?"
              value={search}
              onFocus={() => {
                // Coming straight back must not close the results a moment later.
                window.clearTimeout(blurTimer.current);
                setSearchFocused(true);
              }}
              onBlur={() => {
                window.clearTimeout(blurTimer.current);
                blurTimer.current = window.setTimeout(() => setSearchFocused(false), 180);
              }}
              onChange={(e) => {
                setSearch(e.target.value);
                if (e.target.value.trim()) setSearchFocused(true);
              }}
            />
            {search && (
              <button type="button" className="atlas-icon-btn" aria-label="Clear search" onClick={() => setSearch('')}>
                <ToolIcon name="close-x" size={14} />
              </button>
            )}
          </div>
          {searchFocused && searchHits && (
            <div className="atlas-search-results" role="listbox" aria-label="Search matches">
              {searchHits.length === 0 ? (
                <div className="atlas-search-empty">No matches for “{search}”.</div>
              ) : (
                searchHits.map((hit) => {
                  const found = hit.kind === 'place' ? hit.place : hit.landmark;
                  return (
                    <button
                      key={found.id}
                      type="button"
                      className="atlas-search-item"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (hit.kind === 'place') pickPlace(hit.place);
                        else pickLandmark(hit.landmark);
                        setSearch('');
                      }}
                    >
                      <span className="atlas-search-icon" data-kind={found.kind}>
                        <CategoryIcon category={hit.kind === 'place' ? hit.place.category : found.kind === 'food' ? 'food' : 'other'} size={14} />
                      </span>
                      <span className="atlas-search-name">
                        {found.name}
                        {hit.kind === 'place' && hit.detail && <span className="atlas-search-detail">{hit.detail}</span>}
                      </span>
                      <span className="atlas-search-kind">{hit.kind === 'place' ? KIND_LABELS[found.kind] : 'No directions'}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        <nav className="atlas-mode-switch" aria-label="Participant pages and host">
          <a href="#/explore" aria-current="page">Explore</a>
          <a href="#/tasks">Tasks</a>
          <a href="#/host" className="atlas-to-host">Host</a>
        </nav>
      </header>

      <div className="atlas-controls" role="group" aria-label="Map controls">
        {!loadedGraph && (
          <>
            <button type="button" className="atlas-fab" aria-label="Zoom in" onClick={() => triggerZoom('in')}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
              </svg>
            </button>
            <button type="button" className="atlas-fab" aria-label="Zoom out" onClick={() => triggerZoom('out')}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12h14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
              </svg>
            </button>
            <button type="button" className="atlas-fab" aria-label="Fit campus map" onClick={() => triggerZoom('fit')}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                <circle cx="12" cy="12" r="1.8" fill="currentColor" />
              </svg>
            </button>
          </>
        )}
        {!loadedGraph && (
          <button
            type="button"
            className="atlas-fab"
            aria-pressed={locating}
            aria-label={locating ? 'Stop showing my position' : 'Show my position'}
            onClick={() => {
              if (locating) return location.stop();
              setFollow(true);
              location.start();
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M20 4L4 10.8l6.8 2.4L13.200 20 20 4Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" fill={locating ? 'currentColor' : 'none'} />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="atlas-fab atlas-fab-layers"
          aria-expanded={layersOpen}
          aria-label={tools ? 'Map layers and tools' : 'Map layers'}
          onClick={() => setLayersOpen((v) => !v)}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 4L3 9l9 5 9-5-9-5Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
            <path d="M3 13l9 5 9-5M3 17l9 5 9-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="atlas-fab-text">Layers</span>
        </button>

        {layersOpen && (
          <div className="atlas-popover" role="menu" aria-label="Map layers and advanced tools">
            <div className="atlas-pop-head">Layers</div>
            <label className="atlas-pop-check">
              <input
                type="checkbox"
                checked={layers.massing25D}
                onChange={(e) => setLayers((l) => ({ ...l, massing25D: e.target.checked }))}
              />
              Depth shadows
            </label>
            <label className="atlas-pop-check">
              <input
                type="checkbox"
                checked={layers.pathways}
                onChange={(e) => setLayers((l) => ({ ...l, pathways: e.target.checked }))}
              />
              Paths &amp; roads
            </label>
            <label className="atlas-pop-check">
              <input
                type="checkbox"
                checked={layers.greens}
                onChange={(e) => setLayers((l) => ({ ...l, greens: e.target.checked }))}
              />
              Other buildings
            </label>
            <label className="atlas-pop-check">
              <input
                type="checkbox"
                checked={layers.restricted}
                onChange={(e) => setLayers((l) => ({ ...l, restricted: e.target.checked }))}
              />
              Residential blocks
            </label>
            <div className="atlas-pop-divider" />
            {tools && (
              <>
                <div className="atlas-pop-head">Advanced</div>
                <button
                  type="button"
                  className="atlas-pop-action"
                  onClick={() => { setLayersOpen(false); setModal('csv'); }}
                >
                  Import survey CSVs…
                </button>
                <button
                  type="button"
                  className="atlas-pop-action"
                  onClick={() => { setLayersOpen(false); setModal('filecheck'); }}
                >
                  Check a project file…
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Desktop colophon button clears OSM link & compass cleanly */}
      <button
        type="button"
        className="atlas-disclosure-pill"
        onClick={() => setModal('provenance')}
      >
        {loadedGraph ? 'Local CSV Graph · About' : 'About & licence'}
      </button>

      {!loadedGraph && location.status !== 'idle' && (
        <div className="atlas-here-note" role="status">
          <span>
            {hereText}
            {locating && <small>Trial, not yet checked on campus. Not precise enough to guide you. It stays on this device.</small>}
          </span>
          {here?.status === 'shown' && !follow && <button type="button" className="atlas-text-action" onClick={() => setFollow(true)}>Follow me</button>}
        </div>
      )}

      <aside className="atlas-sheet" data-snap={sheetSnap} aria-label="Campus explorer panel">
        <button
          type="button"
          className="atlas-sheet-handle"
          aria-label={`Expand or collapse campus panel (currently ${sheetSnap})`}
          onClick={cycleSheet}
        >
          <span className="atlas-handle-bar" />
        </button>

        {loadedGraph ? (
          <div className="atlas-sheet-body">
            <div className="atlas-sheet-head-row">
              <div>
                <div className="atlas-eyebrow" style={{ color: 'var(--valid)' }}>Survey Graph</div>
                <h1 className="atlas-sheet-title">{loadedGraph.event.name}</h1>
              </div>
              <button
                type="button"
                className="atlas-pill-btn"
                onClick={() => {
                  setLoadedGraph(null);
                  setGraphFromId(null);
                  setGraphDestId(null);
                }}
              >
                Reset
              </button>
            </div>
            <div className="atlas-field-pair">
              <div className="field">
                <label htmlFor="atlas-csv-from">From</label>
                <select id="atlas-csv-from" className="select" value={graphFromId ?? ''} onChange={(e) => setGraphFromId(asId<NodeId>(e.target.value))}>
                  {loadedGraph.event.venue.nodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="atlas-csv-to">To</label>
                <select id="atlas-csv-to" className="select" value={graphDestId ?? ''} onChange={(e) => setGraphDestId(asId<DestinationId>(e.target.value))}>
                  {loadedGraph.event.destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>
            {csvRoutes.length > 0 && (
              <div className="atlas-alt-row">
                {csvRoutes.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    className="go-alt-pill"
                    aria-pressed={i === csvClamped}
                    onClick={() => setGraphAltIdx(i)}
                  >
                    <span className="go-alt-swatch" data-primary={i === 0} />
                    <span>{i === 0 ? 'Shortest on the map' : `Route ${i + 1}`}</span>
                    <span className="mono">{r.distance.status === 'measured' ? formatDistance(r.distance.value) : `${r.edgeIds.length} seg`}</span>
                  </button>
                ))}
              </div>
            )}
            {csvAlts && csvAlts.status !== 'found' && (
              <div className="atlas-honest-note">No route between these places on the connections in use.</div>
            )}
            <ImportSummary graph={loadedGraph} />
          </div>
        ) : landmark ? (
          <div className="atlas-sheet-body" role="region" aria-label="Selected campus building">
            <div className="atlas-sheet-head-row">
              <button type="button" className="atlas-back-btn" onClick={() => setLandmark(null)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Campus
              </button>
            </div>
            <div className="atlas-place-header">
              <div className="atlas-eyebrow">{KIND_LABELS[landmark.kind]}</div>
              <h1 className="atlas-sheet-title">{landmark.name}</h1>
            </div>
            <div className="atlas-meta-note">{landmark.note}</div>
            <div className="atlas-honest-note">
              No directions yet: the way to this place has not been confirmed. Its name comes from the project&apos;s author.
            </div>
          </div>
        ) : !selectedPlace ? (
          <div className="atlas-sheet-body">
            <div className="atlas-sheet-head-row">
              <div>
                <div className="atlas-eyebrow">RVCE · Campus Atlas</div>
                <h1 className="atlas-launcher-title">Find your way.</h1>
              </div>
              <span className="atlas-quiet-count">{RVCE_PUBLIC_PLACES.length} places</span>
            </div>

            <p className="atlas-tagline">Unfamiliar places, made clear.</p>

            <div className="atlas-cat-strip" role="group" aria-label="Filter campus places">
              {CAT_PILLS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="atlas-cat-pill"
                  aria-pressed={category === c.id}
                  onClick={() => {
                    setCategory(c.id);
                    if (c.id !== 'all') setDirectoryExpanded(true);
                    if (sheetSnap === 'peek') setSheetSnap('half');
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {!showFullList ? (
              <div className="atlas-list">
                {QUICK_PLACES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="atlas-list-row"
                    onClick={() => pickPlace(p)}
                  >
                    <span className="atlas-list-icon" data-kind={p.kind}>
                      <CategoryIcon category={p.category} size={15} />
                    </span>
                    <span className="atlas-list-text">
                      <span className="atlas-list-name">{p.name}</span>
                    </span>
                    <svg className="atlas-list-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                ))}
              </div>
            ) : (
              <div className="atlas-list">
                {filteredPlaces.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="atlas-list-row"
                    onClick={() => pickPlace(p)}
                  >
                    <span className="atlas-list-icon" data-kind={p.kind}>
                      <CategoryIcon category={p.category} size={15} />
                    </span>
                    <span className="atlas-list-text">
                      <span className="atlas-list-name">{p.name}</span>
                      <span className="atlas-list-sub">{KIND_LABELS[p.kind]}</span>
                    </span>
                    <svg className="atlas-list-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                ))}
                {filteredPlaces.length === 0 && (
                  <div className="atlas-search-empty">No matching places on the map.</div>
                )}
              </div>
            )}

            <div className="atlas-launcher-foot">
              <button
                type="button"
                className="atlas-text-action"
                onClick={() => {
                  if (showFullList) {
                    setDirectoryExpanded(false);
                    setCategory('all');
                    setSearch('');
                  } else {
                    setDirectoryExpanded(true);
                    setSheetSnap('full');
                  }
                }}
              >
                {showFullList ? 'Show fewer' : `All ${RVCE_PUBLIC_PLACES.length} places`}
              </button>
              <div className="atlas-foot-right">
                <button
                  type="button"
                  className="atlas-text-action atlas-about-inline"
                  onClick={() => setModal('provenance')}
                >
                  About
                </button>
              </div>
            </div>

          </div>
        ) : navStepIdx !== null && activeRoute?.status === 'found' ? (
          (() => {
            const clamped = Math.max(0, Math.min(activeRoute.steps.length - 1, navStepIdx));
            const step = activeRoute.steps[clamped]!;
            const isFinal = clamped === activeRoute.steps.length - 1;
            const pct = Math.round(((clamped + 1) / Math.max(1, activeRoute.steps.length)) * 100);
            return (
              <div className="atlas-sheet-body atlas-step-mode" role="region" aria-label="Active step guide">
                <div className="atlas-progress-track" aria-hidden="true">
                  <div className="atlas-progress-fill" style={{ width: `${pct}%` }} />
                </div>

                <div className="atlas-sheet-head-row">
                  <div>
                    <div className="atlas-eyebrow" style={{ color: 'var(--signal)' }}>
                      Step {clamped + 1} of {activeRoute.steps.length}
                    </div>
                    <div className="atlas-step-dest">{selectedPlace.name}</div>
                  </div>
                  <button type="button" className="atlas-pill-btn" onClick={() => setNavStepIdx(null)}>
                    End
                  </button>
                </div>

                <div key={clamped} className="atlas-active-hero">
                  <span className="atlas-active-arrow">
                    {step.kind === 'move' ? (
                      <DirectionArrow turn={step.turn} heading={step.heading} size={24} />
                    ) : (
                      <ToolIcon name="check" size={24} />
                    )}
                  </span>
                  <strong>
                    {isFinal ? `Arrived beside ${selectedPlace.name}.` : step.text}
                  </strong>
                </div>

                {activeRouteStairCount > 0 && (
                  <div className="atlas-stairs-notice" role="note">
                    {activeRouteStairCount === 1
                      ? 'Includes stairs — not step-free.'
                      : `Includes ${activeRouteStairCount} staircases — not step-free.`}
                  </div>
                )}

                <div className="grid-2">
                  <button type="button" className="btn btn-compact" disabled={clamped === 0} onClick={() => setNavStepIdx(clamped - 1)}>
                    Previous
                  </button>
                  <button
                    type="button"
                    className={isFinal ? 'btn btn-primary btn-compact' : 'btn btn-signal btn-compact'}
                    disabled={isFinal}
                    onClick={() => setNavStepIdx(clamped + 1)}
                  >
                    {isFinal ? 'Arrived' : 'Next'}
                  </button>
                </div>

                <div className="atlas-quiet-note">{ROUTE_HONESTY_NOTE}</div>
              </div>
            );
          })()
        ) : (
          <div className="atlas-sheet-body" role="region" aria-label="Selected campus destination">
            <div className="atlas-sheet-head-row">
              <button
                type="button"
                className="atlas-back-btn"
                onClick={() => {
                  setSelectedId(null);
                  setRouteOpen(false);
                  setDetailsOpen(false);
                  setNavStepIdx(null);
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Campus
              </button>
              <button
                type="button"
                className="btn btn-compact atlas-sf-btn"
                data-active={profile === 'step-free'}
                aria-pressed={profile === 'step-free'}
                onClick={() => {
                  setProfile((p) => (p === 'standard' ? 'step-free' : 'standard'));
                  setRouteOpen(true);
                  setNavStepIdx(null);
                }}
              >
                <StepFreeIcon size={14} />
                {profile === 'step-free' ? 'Step-Free on' : 'Step-Free'}
              </button>
            </div>

            <div className="atlas-place-header">
              <div className="atlas-eyebrow">{KIND_LABELS[selectedPlace.kind]}</div>
              <h1 className="atlas-sheet-title">{selectedPlace.name}</h1>
              {selectedPlace.inside && (
                <ul className="atlas-inside">
                  {selectedPlace.inside.map(({ name, where }) => (
                    <li key={name}>{name}: {where}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="atlas-route-box">
              <div className="field">
                <label htmlFor="atlas-origin">From</label>
                <select
                  id="atlas-origin"
                  className="select"
                  value={originNodeId}
                  onChange={(e) => {
                    setOriginNodeId(asId<NodeId>(e.target.value));
                    setRouteOpen(true);
                    setNavStepIdx(null);
                    setSelectedAltIdx(0);
                    setRoutePulse((p) => p + 1);
                  }}
                >
                  {RVCE_CONFIRMED_EVENT.destinations.map((d) => (
                    <option key={d.nodeId} value={d.nodeId}>{d.name}</option>
                  ))}
                </select>
              </div>

              {!routeOpen ? (
                <button type="button" className="btn btn-signal" style={{ width: '100%' }} onClick={openDirections}>
                  Directions
                </button>
              ) : confirmedAlternatives?.status === 'already-there' ? (
                <div className="atlas-status-note">Same approach point selected as start.</div>
              ) : confirmedAlternatives?.status === 'failed' ? (
                <div className="atlas-status-alert" role="alert">
                  <strong>{profile === 'step-free' ? 'Step-free access not checked' : 'Route unavailable'}</strong>
                  {profile === 'step-free' ? (
                    <>
                      <div>Nobody has confirmed a way without steps to this place yet.</div>
                      <button type="button" className="btn btn-compact" onClick={() => setProfile('standard')}>Show the usual way</button>
                    </>
                  ) : (
                    <div>{explainRouteFailure(rvceModel, confirmedAlternatives.reason)}</div>
                  )}
                </div>
              ) : (
                <>
                  {altRoutes.length > 0 && (
                    <div className="atlas-alt-wrap">
                      {altRoutes.length > 1 && (
                      <div className="atlas-alt-row" role="group" aria-label="Route options">
                        {altRoutes.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className="go-alt-pill"
                            aria-pressed={idx === clampedAlt}
                            data-testid="atlas-route-option"
                            onClick={() => {
                              setSelectedAltIdx(idx);
                              setNavStepIdx(null);
                              setRoutePulse((p) => p + 1);
                            }}
                          >
                            <span className="go-alt-swatch" data-primary={idx === 0} />
                            <span>{idx === 0 ? 'Recommended' : `Route ${idx + 1}`}</span>
                          </button>
                        ))}
                      </div>)}
                      <div className="atlas-honest-note">{ROUTE_HONESTY_NOTE}</div>
                    </div>
                  )}

                  {activeRouteStairCount > 0 && (
                    <div className="atlas-stairs-notice" role="note" data-testid="atlas-stairs-warning">
                      {activeRouteStairCount === 1
                        ? 'Includes stairs — not step-free.'
                        : `Includes ${activeRouteStairCount} staircases — not step-free.`}
                    </div>
                  )}

                  {activeRoute?.status === 'found' && (
                    <>
                      <button
                        type="button"
                        className="btn btn-signal"
                        style={{ width: '100%' }}
                        onClick={() => {
                          setNavStepIdx(0);
                          setSheetSnap('half');
                        }}
                      >
                        Start
                      </button>

                      <div className="atlas-steps">
                        {activeRoute.steps.map((s, i) => (
                          <div key={i} className="atlas-step-row">
                            <span className="atlas-step-icon">
                              {s.kind === 'move' ? <DirectionArrow turn={s.turn} heading={s.heading} size={15} /> : <ToolIcon name="check" size={15} />}
                            </span>
                            <span>
                              {i === activeRoute.steps.length - 1
                                ? `Arrive beside ${selectedPlace.name}.`
                                : s.text}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {(selectedDataset?.description ||
              selectedPlace.note ||
              selectedDataset?.visitorAccess.restrictions ||
              (selectedPlace.sourceIds && selectedPlace.sourceIds.length > 0)) && (
              <div className="atlas-details-block">
                <button
                  type="button"
                  className="atlas-details-toggle"
                  aria-expanded={detailsOpen}
                  onClick={() => setDetailsOpen((v) => !v)}
                >
                  <span>Details &amp; sources</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    style={{ transform: detailsOpen ? 'rotate(180deg)' : undefined, transition: 'transform 160ms ease' }}
                  >
                    <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {detailsOpen && (
                  <div className="atlas-details-body">
                    {selectedPlace.note && <div className="atlas-meta-note">{selectedPlace.note}</div>}
                    {selectedDataset?.description && (
                      <p className="atlas-sheet-desc">{selectedDataset.description}</p>
                    )}
                    {selectedDataset?.visitorAccess.restrictions && (
                      <div className="atlas-meta-note">{selectedDataset.visitorAccess.restrictions}</div>
                    )}
                    {selectedPlace.sourceIds && selectedPlace.sourceIds.length > 0 && (
                      <div className="atlas-sources">
                        {selectedPlace.sourceIds.map((sid) => {
                          const url = SOURCE_URLS[sid];
                          return url ? (
                            <a key={sid} href={url} target="_blank" rel="noreferrer" className="atlas-src-link">
                              {sid} ↗
                            </a>
                          ) : null;
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </aside>

      {modal !== 'none' && (
        <div className="atlas-modal-backdrop" onClick={() => setModal('none')}>
          <div className="atlas-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="atlas-modal-head">
              <strong>
                {modal === 'provenance'
                  ? 'About WAYMARK — RVCE Edition'
                  : modal === 'csv'
                    ? 'Import Surveyed Campus CSVs'
                    : 'Check a Project File'}
              </strong>
              <button type="button" className="atlas-pill-btn" onClick={() => setModal('none')}>Close</button>
            </div>

            {modal === 'provenance' && (
              <div className="atlas-about-grid">
                <div>
                  <strong>Independent Student Project</strong> — not affiliated with or endorsed by R. V. College of Engineering, Bengaluru.
                </div>
                <div>
                  <strong>OpenStreetMap map data</strong> — campus buildings, roads, paths, and relative positions come from{' '}
                  <a href={RVCE_OSM_GEOMETRY.attributionUrl} target="_blank" rel="noreferrer" className="atlas-inline-link">
                    {RVCE_OSM_GEOMETRY.attribution}
                  </a>{' '}
                  under the {RVCE_OSM_GEOMETRY.licence} (fetched {RVCE_OSM_GEOMETRY.retrieved.slice(0, 10)}). The plan is rotated {RVCE_OSM_GEOMETRY.north}° so Main Entrance sits at the top.
                </div>
                <div>
                  <strong>Confirmed walking paths</strong> — {RVCE_CONFIRMED_PATH_COUNT} paths walked by the project&apos;s author (24 Dec 2026): {rvceModel.nodes.size} places and {rvceModel.edges.size} connections in <code>examples/campus/rvce-confirmed/</code>. Both staircases are marked not step-free; all other step-free access is unchecked. Building names were checked by the author; places in grey have no confirmed way yet, so they get no directions.
                </div>
                <div>
                  <strong>Honest limits</strong> — distances and durations are not measured (<code>rough_length_m</code> only ranks route order on the map and is never shown). Directions end beside each building. If you ask for it, the map shows your approximate position; it is not stored or sent. Coordinates are unsurveyed map data, so live GPS is not enabled for directions. QR codes are planned, not yet installed.
                </div>
                <div>
                  <strong>Local-only</strong> — no accounts, tracking, location transmission, or runtime AI.
                </div>
                <div className="atlas-about-src">
                  Sources: RVCE official site, Wikidata Q7273419,{' '}
                  <a href={RVCE_OSM_GEOMETRY.attributionUrl} target="_blank" rel="noreferrer">
                    OpenStreetMap contributors
                  </a>{' '}
                  (ODbL 1.0).
                </div>
              </div>
            )}

            {modal === 'filecheck' && <FileCheck />}

            {modal === 'csv' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                  Load surveyed <code>places.csv</code> and <code>connections.csv</code> (max 2 MB each) locally to replace the map.
                </div>
                <div className="grid-2">
                  <button type="button" className="btn btn-compact" onClick={() => placesRef.current?.click()}>
                    {placesFile ? placesFile.name : 'Choose places.csv'}
                  </button>
                  <button type="button" className="btn btn-compact" onClick={() => connRef.current?.click()}>
                    {connFile ? connFile.name : 'Choose connections.csv'}
                  </button>
                </div>
                <input ref={placesRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="places.csv file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readCsv(f, 'places'); e.target.value = ''; }} />
                <input ref={connRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="connections.csv file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readCsv(f, 'connections'); e.target.value = ''; }} />
                <div className="grid-2">
                  <button type="button" className="btn btn-primary btn-compact" onClick={submitCsvImport}>Load CSV graph</button>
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
                {importMsg && <div className="insp-card" data-alert="signal" role="alert">{importMsg}</div>}
                {importIssues.length > 0 && (
                  <div className="insp-card" data-alert="signal" role="alert" style={{ fontSize: 12 }}>
                    <strong>Import failed ({importIssues.length})</strong>
                    <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                      {importIssues.slice(0, 6).map((err, i) => (
                        <li key={i}><code>{err.path.join(':')}</code> — {err.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
