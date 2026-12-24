/** WAYMARK Go. Entry point for WM-01U / WM-02U-R2 / WM-04U; GoApp name and core props are fixed. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LIMITS,
  asId,
  type CheckpointId,
  type DestinationCategory,
  type DestinationId,
  type EventId,
  type FloorId,
  type NodeId,
  type PositionFix,
  type PositionMatch,
  type PublishedEventDocument,
  type RouteFound,
  type RouteProfile,
  type RouteProgress,
  type RouteResult,
  type TeamPass,
} from '../contracts';
import {
  buildVenueModel,
  explainRouteFailure,
  findAlternatives,
  findAlternativesFrom,
  guidance,
  parsePublishedEvent,
  parseTeamPass,
  pointOnMap,
  startOptions,
  startProgress,
  updateProgress,
  type CheckpointTarget,
  type GeoModel,
  type MapFit,
} from '../core';
import { createDataService } from '../services';
import { BrandMark, CategoryIcon, DirectionArrow, StepFreeIcon, ToolIcon, TransitionIcon } from '../components/Icons';
import { ModeNav } from '../components/ModeNav';
import { VenueCanvas, type VisitorPositionOverlay } from '../components/VenueCanvas';
import { formatDateTimeShort, formatDistance, formatTimeShort } from '../components/format';
import { buildFloorViewOptions } from '../organizer/FloorElevation';
import {
  SYNTHETIC_EVENT_ID,
  loadEventGeography,
  loadSyntheticCampus,
  offsetGeoPoint,
  pixelsPerMetreFromFit,
} from './campusLoader';
import { PRIVACY_OS_NOTE, PRIVACY_STATEMENT, useDeviceLocation } from './useDeviceLocation';
import { evaluatePositionSuggestion } from './routeFromMatch';

export interface GoAppProps {
  /** Set when the app was opened from a checkpoint QR code. Checked against the loaded event. */
  readonly scanned: CheckpointTarget | null;
  /** True when a #/go/... hash could not be parsed as a valid checkpoint link. */
  readonly malformedLink?: boolean;
  /** True only for the explicitly labelled synthetic Pacific Ocean navigation demo. */
  readonly syntheticMode?: boolean;
}

type GoTab = 'explore' | 'route' | 'team' | 'info';
type PreviewWidth = '320' | '375' | '390' | 'full';

type ActiveOrigin =
  | { readonly kind: 'none' }
  | { readonly kind: 'checkpoint'; readonly checkpointId: CheckpointId }
  | { readonly kind: 'node'; readonly nodeId: NodeId; readonly source: 'manual' | 'matched'; readonly offset?: number; readonly placeKind?: 'node' | 'edge'; readonly matchPlace?: Extract<PositionMatch, { status: 'matched' }>['place'] };

const DEFAULT_EVENT_ID = asId<EventId>('kinetica-2027');
const SYNTHETIC_BASE_LAT = 10.0;
const SYNTHETIC_BASE_LNG = -140.0;

const CATEGORIES: readonly { id: 'all' | DestinationCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'stage', label: 'Stage' },
  { id: 'workspace', label: 'Teams' },
  { id: 'workshop', label: 'Workshops' },
  { id: 'food', label: 'Food' },
  { id: 'help', label: 'Help' },
];

export function GoApp({ scanned, malformedLink = false, syntheticMode = false }: GoAppProps) {
  const service = useMemo(() => createDataService(), []);
  const targetEventId = syntheticMode ? SYNTHETIC_EVENT_ID : scanned?.eventId ?? DEFAULT_EVENT_ID;

  const [eventDoc, setEventDoc] = useState<PublishedEventDocument | null>(null);
  const [geo, setGeo] = useState<GeoModel | null>(null);
  const [mapFit, setMapFit] = useState<MapFit | null>(null);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [loadMessage, setLoadMessage] = useState<string>('');
  const [checkpointError, setCheckpointError] = useState<string | null>(null);

  const [tab, setTab] = useState<GoTab>(() => (scanned || malformedLink || syntheticMode ? 'route' : 'explore'));
  const [previewWidth, setPreviewWidth] = useState<PreviewWidth>('390');
  const [origin, setOrigin] = useState<ActiveOrigin>({ kind: 'none' });
  const [destinationId, setDestinationId] = useState<DestinationId | null>(null);
  const [profile, setProfile] = useState<RouteProfile>('standard');
  const [selectedAltIdx, setSelectedAltIdx] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | DestinationCategory>('all');
  const [exploreSub, setExploreSub] = useState<'places' | 'schedule'>('places');
  const [activeViewKey, setActiveViewKey] = useState<string>('level:0');
  const [routePulse, setRoutePulse] = useState(0);

  // Active navigation & manual fallback state
  const [navActive, setNavActive] = useState(false);
  const [navStepIdx, setNavStepIdx] = useState(0);
  const [progress, setProgress] = useState<RouteProgress>(() => startProgress());
  const [followVisitor, setFollowVisitor] = useState(true);
  const [headingUp, setHeadingUp] = useState(false);
  const [confirmNodePick, setConfirmNodePick] = useState<string>('');
  const [privacyExpanded, setPrivacyExpanded] = useState(false);
  const [dismissedFixAt, setDismissedFixAt] = useState<number | null>(null);
  const [originNotice, setOriginNotice] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Synthetic test fix controls (STRICTLY confined to syntheticMode === true)
  const [simOpen, setSimOpen] = useState(false);
  const [simFix, setSimFix] = useState<{ fix: PositionFix; now: number; heading: number | null; label: string } | null>(null);
  const [simOffRouteStep, setSimOffRouteStep] = useState(0);

  const [teamPass, setTeamPass] = useState<TeamPass | null>(null);
  const [teamNotice, setTeamNotice] = useState<string | null>(null);
  const [meetingDraftNote, setMeetingDraftNote] = useState('');

  const eventFileRef = useRef<HTMLInputElement>(null);
  const passFileRef = useRef<HTMLInputElement>(null);
  const lastProcessedFixRef = useRef<number | null>(null);

  const deviceLoc = useDeviceLocation(geo !== null && tab === 'route' && progress.status !== 'arrived');

  // Load either the synthetic Pacific Ocean CSV fixture or a published event.
  useEffect(() => {
    let active = true;
    setLoadState('loading');
    setCheckpointError(null);
    setGeo(null);
    setMapFit(null);
    setGeoNote(null);
    setSimFix(null);
    setSimOffRouteStep(0);
    setNavActive(false);
    setProgress(startProgress());
    lastProcessedFixRef.current = null;

    if (syntheticMode) {
      loadSyntheticCampus().then((outcome) => {
        if (!active) return;
        if (!outcome.ok) {
          setLoadState('error');
          setLoadMessage(`Synthetic fixture failed to load: ${outcome.issues[0]?.message ?? 'invalid CSV'}`);
          return;
        }
        const { graph } = outcome;
        setEventDoc(graph.eventDoc);
        setGeo(graph.geo);
        setMapFit(graph.mapFit);
        setLoadState('ready');
        setTab('route');
        const defaultCp = graph.event.checkpoints.find((c) => c.id === 'at-gate') ?? graph.event.checkpoints[0];
        if (defaultCp) setOrigin({ kind: 'checkpoint', checkpointId: defaultCp.id });
        const defaultDest =
          graph.event.destinations.find((d) => d.id === 'to-hall-south') ?? graph.event.destinations[0];
        if (defaultDest) setDestinationId(defaultDest.id);
      });
      return () => {
        active = false;
      };
    }

    service.events.load(targetEventId).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setEventDoc(null);
        setOrigin({ kind: 'none' });
        setLoadState(res.error.code === 'not-found' ? 'missing' : 'error');
        setLoadMessage(
          res.error.code === 'not-found'
            ? scanned
              ? `The event "${targetEventId}" from this QR link is not published in this browser or deployed at public/events/${targetEventId}.json.`
              : `No published event found for "${targetEventId}".`
            : `Could not load "${targetEventId}" (${res.error.code}).`,
        );
        return;
      }
      const doc = res.value;
      setEventDoc(doc);
      setLoadState('ready');
      setActiveViewKey('level:0');

      if (malformedLink) {
        setOrigin({ kind: 'none' });
        setCheckpointError('This checkpoint link is incomplete or invalid. Please choose where you are below before viewing directions.');
      } else if (scanned) {
        const found = doc.event.checkpoints.find((c) => c.id === scanned.checkpointId);
        if (found) {
          setOrigin({ kind: 'checkpoint', checkpointId: found.id });
          setCheckpointError(null);
          setTab('route');
          const cpNode = doc.event.venue.nodes.find((n) => n.id === found.nodeId);
          const cpFloor = cpNode ? doc.event.venue.floors.find((f) => f.id === cpNode.floorId) : undefined;
          if (cpFloor) {
            const lvlCount = doc.event.venue.floors.filter((f) => f.level === cpFloor.level).length;
            setActiveViewKey(lvlCount > 1 ? `level:${cpFloor.level}` : `floor:${cpFloor.id}`);
          }
        } else {
          setOrigin({ kind: 'none' });
          setCheckpointError(`The checkpoint "${scanned.checkpointId}" does not exist in "${doc.event.name}". Please choose where you are below before viewing directions.`);
        }
      } else {
        setOrigin((prev) => {
          if (prev.kind === 'checkpoint' && doc.event.checkpoints.some((c) => c.id === prev.checkpointId)) return prev;
          const firstCp = doc.event.checkpoints[0];
          return firstCp ? { kind: 'checkpoint', checkpointId: firstCp.id } : { kind: 'none' };
        });
      }

      setDestinationId((prev) =>
        prev && doc.event.destinations.some((d) => d.id === prev)
          ? prev
          : doc.event.destinations.find((d) => d.id === 'dest-hack-arena')?.id ?? doc.event.destinations[0]?.id ?? null,
      );
    });
    return () => {
      active = false;
    };
  }, [malformedLink, scanned, service, syntheticMode, targetEventId]);

  const built = useMemo(() => (eventDoc ? buildVenueModel(eventDoc.event) : null), [eventDoc]);
  const model = built && built.ok ? built.value : null;

  // Probe optional `{eventId}.geo.json` for non-synthetic, non-KINETICA published events.
  useEffect(() => {
    if (syntheticMode || !eventDoc || !model) return;
    if (eventDoc.event.id === DEFAULT_EVENT_ID) {
      setGeo(null);
      setMapFit(null);
      setGeoNote(null);
      return;
    }
    let active = true;
    loadEventGeography(eventDoc.event.id, model).then((res) => {
      if (!active) return;
      setGeo(res.geo);
      setMapFit(res.mapFit);
      setGeoNote(res.note);
    });
    return () => {
      active = false;
    };
  }, [eventDoc, model, syntheticMode]);

  useEffect(() => {
    let active = true;
    if (!eventDoc || syntheticMode) {
      setTeamPass(null);
      return;
    }
    service.teamPass.current(eventDoc.event.id).then((res) => {
      if (!active) return;
      setTeamPass(res.ok ? res.value : null);
    });
    return () => {
      active = false;
    };
  }, [eventDoc, service, syntheticMode]);

  const floorOptions = useMemo(() => (eventDoc ? buildFloorViewOptions(eventDoc.event) : []), [eventDoc]);
  const activeView = useMemo(
    () => floorOptions.find((o) => o.key === activeViewKey) ?? floorOptions[0] ?? null,
    [activeViewKey, floorOptions],
  );

  // Active fix (real device reading OR explicitly simulated Pacific fixture fix)
  const isSimFix = Boolean(syntheticMode && simFix);
  const activeFixEnvelope = useMemo(() => {
    if (!geo) return null;
    if (syntheticMode && simFix) return simFix;
    if (deviceLoc.status === 'denied') return null;
    if (deviceLoc.fix) return { fix: deviceLoc.fix, now: Date.now(), heading: deviceLoc.heading, label: 'Device GPS' };
    return null;
  }, [deviceLoc.fix, deviceLoc.heading, deviceLoc.status, geo, simFix, syntheticMode]);

  // Re-check suggestion freshness every second while awaiting confirmation (until expiresAt).
  useEffect(() => {
    if (!geo || !activeFixEnvelope || navActive) return;
    setNowTick(Date.now());
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeFixEnvelope, geo, navActive]);

  const suggestion = useMemo(
    () =>
      evaluatePositionSuggestion(
        geo,
        activeFixEnvelope?.fix ?? null,
        Math.max(activeFixEnvelope?.now ?? 0, nowTick),
        dismissedFixAt,
      ),
    [activeFixEnvelope, dismissedFixAt, geo, nowTick],
  );

  const positionMatch: PositionMatch | null =
    suggestion.state === 'matched' || suggestion.state === 'rejected' ? suggestion.match : null;

  // Compute routes strictly via canonical `findAlternatives` / `findAlternativesFrom`.
  const routeBundle = useMemo(() => {
    if (!model || !destinationId || origin.kind === 'none') {
      return {
        positioned: [] as readonly { readonly route: RouteFound; readonly progress: RouteProgress }[],
        complete: true,
        nearDestination: null as { readonly nodeId: NodeId; readonly within: number } | null,
        fallbackResult: null as RouteResult | null,
      };
    }
    if (origin.kind === 'checkpoint' && !model.checkpoints.has(origin.checkpointId)) {
      return {
        positioned: [] as readonly { readonly route: RouteFound; readonly progress: RouteProgress }[],
        complete: true,
        nearDestination: null as { readonly nodeId: NodeId; readonly within: number } | null,
        fallbackResult: null as RouteResult | null,
      };
    }
    if (origin.kind === 'node' && origin.source === 'matched' && origin.matchPlace) {
      const altsFrom = findAlternativesFrom(model, origin.matchPlace, destinationId, { profile });
      if (altsFrom.status === 'found') {
        return {
          positioned: altsFrom.routes,
          complete: altsFrom.complete,
          nearDestination: null as { readonly nodeId: NodeId; readonly within: number } | null,
          fallbackResult: null as RouteResult | null,
        };
      }
      if (altsFrom.status === 'near-destination') {
        return {
          positioned: [] as readonly { readonly route: RouteFound; readonly progress: RouteProgress }[],
          complete: true,
          nearDestination: { nodeId: altsFrom.nodeId, within: altsFrom.within },
          fallbackResult: null as RouteResult | null,
        };
      }
      const query = { origin: { kind: 'node' as const, nodeId: origin.nodeId }, destinationId, constraints: { profile } };
      return {
        positioned: [] as readonly { readonly route: RouteFound; readonly progress: RouteProgress }[],
        complete: true,
        nearDestination: null as { readonly nodeId: NodeId; readonly within: number } | null,
        fallbackResult:
          altsFrom.status === 'already-there'
            ? { status: 'already-there' as const, query, nodeId: altsFrom.nodeId }
            : { status: 'failed' as const, query, reason: altsFrom.reason },
      };
    }

    const queryOrigin =
      origin.kind === 'checkpoint'
        ? { kind: 'checkpoint' as const, checkpointId: origin.checkpointId }
        : { kind: 'node' as const, nodeId: origin.nodeId };
    const alts = findAlternatives(model, { origin: queryOrigin, destinationId, constraints: { profile } });
    if (alts.status === 'found') {
      return {
        positioned: alts.routes.map((r) => ({ route: r, progress: startProgress() })),
        complete: alts.complete,
        nearDestination: null as { readonly nodeId: NodeId; readonly within: number } | null,
        fallbackResult: null as RouteResult | null,
      };
    }
    return {
      positioned: [] as readonly { readonly route: RouteFound; readonly progress: RouteProgress }[],
      complete: true,
      nearDestination: null as { readonly nodeId: NodeId; readonly within: number } | null,
      fallbackResult: alts,
    };
  }, [destinationId, model, origin, profile]);

  const alternativesList = useMemo(
    () => routeBundle.positioned.map((p) => p.route),
    [routeBundle.positioned],
  );
  const clampedAltIdx =
    routeBundle.positioned.length > 0
      ? Math.min(selectedAltIdx, routeBundle.positioned.length - 1)
      : 0;
  const selectedPositioned =
    routeBundle.positioned.length > 0 ? routeBundle.positioned[clampedAltIdx]! : null;
  const selectedRouteFound: RouteFound | null = selectedPositioned?.route ?? null;
  const route: RouteResult | null = selectedRouteFound ?? routeBundle.fallbackResult;
  const prevRouteRef = useRef<RouteFound | null>(null);
  prevRouteRef.current = selectedRouteFound;

  // During active outdoor tracking, re-send last reading every 5 s so signal loss becomes stale after 15 s.
  useEffect(() => {
    if (!navActive || !geo || !activeFixEnvelope || progress.status === 'arrived') return;
    if (!isSimFix && deviceLoc.status === 'denied') return;
    if (dismissedFixAt !== null && activeFixEnvelope.fix.takenAt === dismissedFixAt) return;
    const timer = window.setInterval(() => {
      const currentRoute = selectedRouteFound ?? prevRouteRef.current;
      if (!currentRoute) return;
      setProgress((prev) =>
        updateProgress(geo, currentRoute, prev, {
          kind: 'position',
          fix: activeFixEnvelope.fix,
          now: Date.now(),
        }),
      );
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeFixEnvelope, deviceLoc.status, dismissedFixAt, geo, isSimFix, navActive, progress.status, selectedRouteFound]);

  const originKey =
    origin.kind === 'checkpoint'
      ? `cp:${origin.checkpointId}`
      : origin.kind === 'node'
        ? origin.matchPlace?.kind === 'edge'
          ? `nd:${origin.nodeId}:${origin.source}:edge:${origin.matchPlace.edgeId}:${origin.matchPlace.fraction.toFixed(4)}`
          : `nd:${origin.nodeId}:${origin.source}:node`
        : 'none';

  const initialProgressForSelected = useCallback((): RouteProgress => {
    if (origin.kind === 'node' && origin.source === 'matched' && selectedPositioned) {
      return selectedPositioned.progress;
    }
    return startProgress(Date.now());
  }, [origin, selectedPositioned]);

  useEffect(() => {
    setSelectedAltIdx(0);
    setRoutePulse((p) => p + 1);
    setNavActive(false);
    setNavStepIdx(0);
    setProgress(initialProgressForSelected());
    lastProcessedFixRef.current = null;
    // Stop active geolocation watcher when changing origin, destination, or route profile.
    deviceLoc.stop();
  }, [originKey, destinationId, profile, deviceLoc.stop]);

  // Reset progress when user picks a different alternative route.
  const selectAlternative = useCallback(
    (idx: number) => {
      setSelectedAltIdx(idx);
      setRoutePulse((p) => p + 1);
      setNavStepIdx(0);
      const picked = routeBundle.positioned[idx];
      setProgress(
        origin.kind === 'node' && origin.source === 'matched' && picked
          ? picked.progress
          : startProgress(Date.now()),
      );
      lastProcessedFixRef.current = null;
    },
    [origin, routeBundle.positioned],
  );

  // Feed incoming fixes into canonical `updateProgress` when outdoor active navigation is running.
  useEffect(() => {
    if (!navActive || !geo || !selectedRouteFound || !activeFixEnvelope) return;
    if (!isSimFix && deviceLoc.status === 'denied') return;
    if (dismissedFixAt !== null && activeFixEnvelope.fix.takenAt === dismissedFixAt) return;
    if (lastProcessedFixRef.current === activeFixEnvelope.fix.takenAt) return;
    lastProcessedFixRef.current = activeFixEnvelope.fix.takenAt;
    setProgress((prev) =>
      updateProgress(geo, selectedRouteFound, prev, {
        kind: 'position',
        fix: activeFixEnvelope.fix,
        now: Math.max(activeFixEnvelope.now, Date.now()),
      }),
    );
  }, [activeFixEnvelope, deviceLoc.status, dismissedFixAt, geo, isSimFix, navActive, selectedRouteFound]);

  // Stop geolocation watch immediately upon arrival (docs/NAVIGATION.md §7).
  useEffect(() => {
    if (progress.status === 'arrived') {
      deviceLoc.stop();
    }
  }, [deviceLoc.stop, progress.status]);

  const activeGuidance = useMemo(() => {
    if (!model || !selectedRouteFound || !geo) return null;
    return guidance(model, selectedRouteFound, progress);
  }, [geo, model, progress, selectedRouteFound]);

  const remainingMeasuredMetres = useMemo<number | null>(() => {
    if (!model || !selectedRouteFound) return null;
    if (navStepIdx === 0 && (selectedPositioned?.progress.fraction ?? 0) > 0) {
      return selectedRouteFound.distance.status === 'measured' ? selectedRouteFound.distance.value : null;
    }
    let total = 0;
    for (let i = navStepIdx; i < selectedRouteFound.steps.length; i += 1) {
      const s = selectedRouteFound.steps[i];
      if (!s || s.kind !== 'move') continue;
      const edge = model.edges.get(s.edgeId);
      if (!edge || edge.distance === undefined) return null;
      total += edge.distance;
    }
    return total;
  }, [model, navStepIdx, selectedPositioned, selectedRouteFound]);

  const ppm = useMemo(() => pixelsPerMetreFromFit(mapFit), [mapFit]);

  // Map visitor puck overlay derived solely from canonical `pointOnMap` (never fabricated).
  const visitorOverlay = useMemo<VisitorPositionOverlay | null>(() => {
    if (!model || !geo) return null;
    if (navActive && selectedRouteFound) {
      const edgeId = selectedRouteFound.edgeIds[progress.leg];
      const legFrom = selectedRouteFound.nodeIds[progress.leg];
      if (progress.status === 'arrived') {
        const destNode = selectedRouteFound.nodeIds.at(-1)!;
        return {
          point: pointOnMap(model, { kind: 'node', nodeId: destNode }),
          heading: null,
          status: 'arrived',
          label: 'ARRIVED',
        };
      }
      if (positionMatch?.status === 'matched' && progress.status !== 'off-route') {
        return {
          point: pointOnMap(model, positionMatch.place),
          accuracyMetres: activeFixEnvelope?.fix.accuracy ?? null,
          pixelsPerMetre: ppm,
          heading: activeFixEnvelope?.heading ?? null,
          status: progress.status,
          label: progress.status === 'arriving' ? 'ARRIVING' : progress.status === 'uncertain' ? 'UNCERTAIN' : undefined,
        };
      }
      if (edgeId && legFrom) {
        const edge = model.edges.get(edgeId);
        if (edge) {
          const frac = edge.from === legFrom ? progress.fraction : 1 - progress.fraction;
          return {
            point: pointOnMap(model, { kind: 'edge', edgeId, fraction: frac }),
            accuracyMetres: activeFixEnvelope?.fix.accuracy ?? null,
            pixelsPerMetre: ppm,
            heading: activeFixEnvelope?.heading ?? null,
            status: progress.status,
            label: progress.status === 'off-route' ? 'OFF ROUTE' : progress.status === 'uncertain' ? 'UNCERTAIN' : undefined,
          };
        }
      }
    }
    if (positionMatch?.status === 'matched') {
      return {
        point: pointOnMap(model, positionMatch.place),
        accuracyMetres: activeFixEnvelope?.fix.accuracy ?? null,
        pixelsPerMetre: ppm,
        heading: activeFixEnvelope?.heading ?? null,
        status: 'matched',
        label: 'FIX',
      };
    }
    return null;
  }, [activeFixEnvelope, geo, model, navActive, positionMatch, ppm, progress, selectedRouteFound]);

  const selectFloorById = (floorId: FloorId) => {
    const f = model?.floors.get(floorId);
    if (!f) return;
    const lvl = floorOptions.find((o) => o.key === `level:${f.level}`);
    if (lvl) setActiveViewKey(lvl.key);
    else {
      const single = floorOptions.find((o) => o.key === `floor:${floorId}`);
      if (single) setActiveViewKey(single.key);
    }
  };

  const applyMatchedFix = () => {
    if (!model || !geo || !activeFixEnvelope || (!isSimFix && deviceLoc.status === 'denied')) {
      setOriginNotice('Location permission is unavailable; your confirmed starting location was kept.');
      return;
    }
    const fresh = evaluatePositionSuggestion(
      geo,
      activeFixEnvelope.fix,
      Date.now(),
      dismissedFixAt,
    );
    if (fresh.state !== 'matched') {
      setNowTick(Date.now());
      setOriginNotice(
        fresh.state === 'dismissed'
          ? 'That dismissed reading was ignored; your confirmed starting location was kept.'
          : fresh.state === 'rejected' && fresh.match.reason.code === 'stale'
            ? 'That location reading is stale (older than 15 s); your confirmed starting location was kept.'
            : 'That location reading is no longer reliable enough to replace your confirmed starting location.',
      );
      return;
    }
    const { place, offset } = fresh.match;
    const nodeId = place.kind === 'node' ? place.nodeId : model.edges.get(place.edgeId)!.from;
    setOrigin({
      kind: 'node',
      nodeId,
      source: 'matched',
      offset,
      placeKind: place.kind,
      matchPlace: place,
    });
    setOriginNotice(null);
    setCheckpointError(null);
  };

  const handleConfirmNode = (nodeId: NodeId) => {
    if (navActive && selectedRouteFound && geo) {
      setProgress((prev) =>
        updateProgress(geo, selectedRouteFound, prev, { kind: 'confirmed-at', nodeId, now: Date.now() }),
      );
      return;
    }
    if (activeFixEnvelope) setDismissedFixAt(activeFixEnvelope.fix.takenAt);
    setOriginNotice(null);
    setOrigin({ kind: 'node', nodeId, source: 'manual' });
    setCheckpointError(null);
  };

  const handleRecalculateFromOffRoute = () => {
    if (!model || !geo) return;
    if (progress.offRouteNodeId) {
      setOrigin({ kind: 'node', nodeId: progress.offRouteNodeId, source: 'manual' });
      setProgress(startProgress());
      setNavStepIdx(0);
      lastProcessedFixRef.current = null;
      return;
    }
    if (activeFixEnvelope) {
      const fresh = evaluatePositionSuggestion(
        geo,
        activeFixEnvelope.fix,
        Date.now(),
        dismissedFixAt,
      );
      if (fresh.state === 'matched') {
        const { place, offset } = fresh.match;
        const nodeId = place.kind === 'node' ? place.nodeId : model.edges.get(place.edgeId)!.from;
        setOrigin({
          kind: 'node',
          nodeId,
          source: 'matched',
          offset,
          placeKind: place.kind,
          matchPlace: place,
        });
        setProgress(startProgress(Date.now()));
        setNavStepIdx(0);
        lastProcessedFixRef.current = null;
        return;
      }
      setNowTick(Date.now());
      setOriginNotice(
        fresh.state === 'dismissed'
          ? 'That dismissed reading was ignored; choose a starting place from the list.'
          : fresh.state === 'rejected' && fresh.match.reason.code === 'stale'
            ? 'Your last location reading is stale (older than 15 s); choose a starting place from the list.'
            : 'No fresh reliable reading is available; choose a starting place from the list.',
      );
    }
    setNavActive(false);
    setProgress(startProgress(Date.now()));
  };

  const triggerSimFix = (kind: string) => {
    if (!syntheticMode || !geo) return;
    const now = Date.now();
    const prevTakenAt = simFix?.fix.takenAt ?? 0;
    const freshTs = Math.max(now, prevTakenAt + 1);
    const makeGeo = (
      position: { readonly latitude: number; readonly longitude: number },
      accuracy: number,
      heading: number | null,
      label: string,
      ageMs = 0,
    ) => {
      setDismissedFixAt(null);
      setSimFix({
        fix: {
          position,
          accuracy,
          takenAt: ageMs > 0 ? now - ageMs : freshTs,
        },
        now: Math.max(now, freshTs),
        heading,
        label,
      });
    };
    const make = (east: number, north: number, accuracy: number, heading: number | null, label: string, ageMs = 0) =>
      makeGeo(offsetGeoPoint(SYNTHETIC_BASE_LAT, SYNTHETIC_BASE_LNG, east, north), accuracy, heading, label, ageMs);

    const activeGoalNode = selectedRouteFound ? geo.nodes.get(selectedRouteFound.nodeIds.at(-1)!) : null;
    const activeMidEdge = selectedRouteFound ? geo.edges.get(selectedRouteFound.edgeIds[0]!) : null;

    switch (kind) {
      case 'gate':
        setSimOffRouteStep(0);
        make(0, 0, 5, 0, 'Synthetic: At Sample Gate');
        break;
      case 'mid-edge':
        setSimOffRouteStep(0);
        make(0, 40, 4, 0, 'Synthetic: Mid-path Gate → Plaza');
        break;
      case 'plaza-north':
        setSimOffRouteStep(0);
        if (activeMidEdge && activeMidEdge.line.length >= 2) {
          const a = activeMidEdge.line[0]!;
          const b = activeMidEdge.line[1]!;
          makeGeo(
            geo.projection.toGeo({ east: (a.east + b.east) / 2, north: (a.north + b.north) / 2 }),
            5,
            35,
            'Synthetic: On active route',
          );
        } else {
          make(0, 115, 5, 0, 'Synthetic: On active route');
        }
        break;
      case 'inaccurate':
        make(0, 80, 48, 0, 'Synthetic: Inaccurate (48 m)');
        break;
      case 'stale':
        make(0, 80, 5, 0, 'Synthetic: Stale (22 s old)', 22_000);
        break;
      case 'ambiguous':
        // Between gate-plaza and gate-east-loop, far from shared junction gate (~66 m > 31 m radius)
        make(28, 60, 28, null, 'Synthetic: Ambiguous between paths');
        break;
      case 'off-network':
        make(280, 40, 5, 90, 'Synthetic: Off-network (280 m)');
        break;
      case 'off-route-step': {
        const nextStep = simOffRouteStep + 1;
        setSimOffRouteStep(nextStep);
        // Far west of Sample Library (-180 m east) — reliably >40 m from every active route edge
        make(-180 - nextStep * 2, 100 + nextStep * 2, 4, 270, `Synthetic: Off-route fix #${nextStep}`);
        break;
      }
      case 'arriving':
        setSimOffRouteStep(0);
        if (activeGoalNode) {
          makeGeo(
            geo.projection.toGeo({ east: activeGoalNode.east, north: activeGoalNode.north - 16 }),
            8,
            0,
            'Synthetic: Arriving (~16 m)',
          );
        } else {
          make(0, 194, 8, 0, 'Synthetic: Arriving (~16 m)');
        }
        break;
      case 'arrived':
        setSimOffRouteStep(0);
        if (activeGoalNode) {
          makeGeo(
            geo.projection.toGeo({ east: activeGoalNode.east, north: activeGoalNode.north - 5 }),
            5,
            0,
            'Synthetic: Arrived (≤20 m)',
          );
        } else {
          make(0, 205, 5, 0, 'Synthetic: Arrived (≤20 m)');
        }
        break;
      case 'clear':
        setSimFix(null);
        setSimOffRouteStep(0);
        break;
    }
  };

  async function importEventFile(file: File) {
    if (file.size > LIMITS.documentBytes) {
      setLoadMessage('File exceeds the 2 MB limit.');
      setLoadState('error');
      return;
    }
    const parsed = parsePublishedEvent(await file.text());
    if (!parsed.ok) {
      setLoadMessage(`Invalid published event file: ${parsed.issues.map((i) => i.message).join('; ')}`);
      setLoadState('error');
      return;
    }
    setEventDoc(parsed.document);
    setLoadState('ready');
    setCheckpointError(null);
    setOrigin({ kind: 'none' });
    setDestinationId(parsed.document.event.destinations[0]?.id ?? null);
  }

  async function applyTeamPassText(raw: string, label: string) {
    if (!eventDoc) return;
    const parsed = parseTeamPass(raw);
    if (!parsed.ok) {
      setTeamNotice(`Invalid team pass: ${parsed.issues.map((i) => i.message).join('; ')}`);
      return;
    }
    if (parsed.document.pass.eventId !== eventDoc.event.id) {
      setTeamNotice(`This team pass is for "${parsed.document.pass.eventId}", not "${eventDoc.event.id}".`);
      return;
    }
    const saved = await service.teamPass.hold(parsed.document.pass);
    if (saved.ok) {
      setTeamPass(parsed.document.pass);
      setTeamNotice(`Loaded ${label} (stored in this browser only).`);
    } else {
      setTeamNotice(`Could not store pass in this browser (${saved.error.code}).`);
    }
  }

  async function loadDemoPass(which: 'solaris' | 'kestrel') {
    if (which === 'solaris') {
      const { default: text } = await import('../demo/waymark-demo-team-pass-solaris.json?raw');
      await applyTeamPassText(text, 'Solaris Grid (fictional)');
    } else {
      const { default: text } = await import('../demo/waymark-demo-team-pass-kestrel.json?raw');
      await applyTeamPassText(text, 'Kestrel Labs (fictional)');
    }
  }

  async function handlePassFile(file: File) {
    if (file.size > LIMITS.documentBytes) {
      setTeamNotice('Team pass file exceeds 2 MB limit.');
      return;
    }
    await applyTeamPassText(await file.text(), file.name);
  }

  async function updateMeetingPoint(destId: DestinationId | null) {
    if (!teamPass || !eventDoc) return;
    const updated: TeamPass = {
      ...teamPass,
      team: {
        ...teamPass.team,
        meetingPoint: destId
          ? { destinationId: destId, setAt: new Date().toISOString(), note: meetingDraftNote.trim() || undefined }
          : null,
      },
    };
    const res = await service.teamPass.hold(updated);
    if (res.ok) {
      setTeamPass(updated);
      setTeamNotice('Updated voluntary meeting point in this browser only (not synced).');
    }
  }

  const event = eventDoc?.event ?? null;
  const activeCheckpoint =
    event && origin.kind === 'checkpoint'
      ? event.checkpoints.find((c) => c.id === origin.checkpointId) ?? null
      : null;
  const activeDest = event?.destinations.find((d) => d.id === destinationId) ?? null;

  const hasValidOrigin =
    origin.kind === 'node' || (origin.kind === 'checkpoint' && Boolean(activeCheckpoint));

  const routeSummaryHeading = (() => {
    if (!hasValidOrigin) return 'Starting Checkpoint Required';
    if (!route) return 'Choose a Destination';
    if (route.status === 'already-there') return 'Already at Destination';
    if (route.status === 'failed') {
      return profile === 'step-free' ? 'Step-Free Route Unavailable' : 'Route Unavailable';
    }
    if (clampedAltIdx > 0) return `Alternative Route ${clampedAltIdx + 1}`;
    return profile === 'step-free' ? 'Confirmed Step-Free Route' : 'Recommended Shortest Route';
  })();

  const filteredDests = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    return event.destinations.filter((d) => {
      if (!d.enabled) return false;
      if (category !== 'all' && d.category !== category) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.description ?? '').toLowerCase().includes(q) ||
        d.keywords?.some((k) => k.toLowerCase().includes(q)) ||
        d.category.toLowerCase().includes(q)
      );
    });
  }, [category, event, search]);

  const filteredActivities = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    return event.activities.filter((a) => {
      if (!q) return true;
      const dn = event.destinations.find((d) => d.id === a.destinationId)?.name ?? '';
      return a.title.toLowerCase().includes(q) || dn.toLowerCase().includes(q) || (a.host ?? '').toLowerCase().includes(q);
    });
  }, [event, search]);

  const routeToDestination = (destId: DestinationId) => {
    setDestinationId(destId);
    setTab('route');
  };

  const checkpointSelectValue = origin.kind === 'checkpoint' ? origin.checkpointId : '';
  const allStartNodes = useMemo(() => (model ? startOptions(model) : []), [model]);
  const ambiguousStartNodes = useMemo(
    () =>
      model && positionMatch?.status === 'rejected' && positionMatch.reason.code === 'ambiguous'
        ? startOptions(model, positionMatch.reason.nodeIds)
        : [],
    [model, positionMatch],
  );

  const matchedPlaceLabel = (() => {
    if (!model || !positionMatch || positionMatch.status !== 'matched') return null;
    if (positionMatch.place.kind === 'node') {
      return model.nodes.get(positionMatch.place.nodeId)?.name ?? positionMatch.place.nodeId;
    }
    const e = model.edges.get(positionMatch.place.edgeId);
    if (!e) return positionMatch.place.edgeId;
    return `path between ${model.nodes.get(e.from)?.name ?? e.from} and ${model.nodes.get(e.to)?.name ?? e.to}`;
  })();

  const activeOutdoor = Boolean(
    navActive &&
      geo &&
      (activeFixEnvelope || progress.status === 'arrived' || progress.status === 'off-route' || progress.status === 'arriving'),
  );

  const progressRatio =
    selectedRouteFound && selectedRouteFound.edgeIds.length > 0
      ? progress.status === 'arrived'
        ? 1
        : Math.min(1, (progress.leg + progress.fraction) / selectedRouteFound.edgeIds.length)
      : 0;

  const checkpointBar = event && model ? (
    <div className="go-checkpoint-bar">
      <div className="insp-row">
        <label htmlFor="go-cp" className="micro" style={{ color: 'var(--ink-3)' }}>
          You are at (QR Checkpoint)
        </label>
        <button
          type="button"
          className="btn btn-compact"
          style={{
            background: profile === 'step-free' ? 'var(--valid)' : 'var(--white)',
            borderColor: profile === 'step-free' ? 'var(--valid)' : 'var(--concrete-strong)',
            color: profile === 'step-free' ? '#FFFFFF' : 'var(--ink)',
          }}
          aria-pressed={profile === 'step-free'}
          onClick={() => setProfile((p) => (p === 'standard' ? 'step-free' : 'standard'))}
        >
          <StepFreeIcon size={14} />
          {profile === 'step-free' ? 'Step-Free ON' : 'Step-Free'}
        </button>
      </div>
      <select
        id="go-cp"
        className="select"
        value={checkpointSelectValue}
        onChange={(e) => {
          const next = e.target.value;
          if (!next) {
            setOrigin({ kind: 'none' });
            return;
          }
          setOrigin({ kind: 'checkpoint', checkpointId: asId<CheckpointId>(next) });
          if (activeFixEnvelope) setDismissedFixAt(activeFixEnvelope.fix.takenAt);
          setOriginNotice(null);
          setCheckpointError(null);
        }}
      >
        <option value="" disabled>
          {origin.kind === 'node'
            ? origin.source === 'matched' && origin.matchPlace?.kind === 'edge'
              ? (() => {
                  const e = model.edges.get(origin.matchPlace.edgeId);
                  if (!e) return 'From matched path';
                  return `On path: ${model.nodes.get(e.from)?.name ?? e.from} → ${model.nodes.get(e.to)?.name ?? e.to}`;
                })()
              : `${model.nodes.get(origin.nodeId)?.name ?? origin.nodeId} (${origin.source === 'matched' ? 'from location' : 'confirmed'})`
            : 'Choose where you are'}
        </option>
        {event.checkpoints.map((cp) => (
          <option key={cp.id} value={cp.id}>{cp.name}</option>
        ))}
      </select>
      {activeCheckpoint && activeCheckpoint.facing === null && (
        <div style={{ fontSize: 11, color: 'var(--amber)' }}>
          Facing direction at this checkpoint is unrecorded; the first step omits left/right turns.
        </div>
      )}

      {originNotice && (
        <div className="go-loc-denied" role="status" data-testid="origin-notice">
          {originNotice}
        </div>
      )}

      {geo && (
        <div className="go-loc-row">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {deviceLoc.status === 'denied' ? (
              <div className="go-loc-denied" role="status" style={{ flex: 1, minWidth: 180 }}>
                {deviceLoc.errorMessage}
              </div>
            ) : deviceLoc.status === 'watching' || deviceLoc.status === 'requesting' ? (
              <button type="button" className="btn btn-compact" onClick={deviceLoc.stop}>
                Stop location
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-compact"
                onClick={deviceLoc.start}
                disabled={deviceLoc.status === 'unavailable'}
              >
                Use my location
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-compact"
              aria-expanded={privacyExpanded}
              onClick={() => setPrivacyExpanded((v) => !v)}
            >
              Privacy
            </button>
          </div>
          {(privacyExpanded || deviceLoc.status === 'watching' || deviceLoc.status === 'requesting' || deviceLoc.status === 'denied') && (
            <div className="go-privacy-note">
              {PRIVACY_STATEMENT} {PRIVACY_OS_NOTE}
            </div>
          )}
          {deviceLoc.status === 'error' && deviceLoc.errorMessage && (
            <div style={{ fontSize: 11.5, color: 'var(--amber)' }} role="status">
              {deviceLoc.errorMessage}
            </div>
          )}
          {deviceLoc.status === 'unavailable' && deviceLoc.errorMessage && (
            <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }} role="status">
              {deviceLoc.errorMessage}
            </div>
          )}
        </div>
      )}
    </div>
  ) : null;

  return (
    <div
      className="go-shell"
      data-revision={eventDoc?.revision ?? undefined}
      data-checkpoint={origin.kind === 'checkpoint' ? origin.checkpointId : undefined}
    >
      <header className="wm-topbar">
        <a href="#/" className="wm-brand" aria-label="WAYMARK Home">
          <span className="wm-brand-mark"><BrandMark size={18} /></span>
          <span className="wm-brand-text">
            <span className="wm-brand-name">WAYMARK</span>
            <span className="wm-brand-sub">{syntheticMode ? 'Synthetic Nav Demo' : 'Attendee Guide'}</span>
          </span>
        </a>
        <ModeNav current="go" />
      </header>

      <div className="go-preview-bar" role="group" aria-label="Preview viewport width">
        <span className="micro" style={{ color: 'var(--ink-3)' }}>Viewport</span>
        {(['320', '375', '390', 'full'] as const).map((w) => (
          <button key={w} type="button" aria-pressed={previewWidth === w} onClick={() => setPreviewWidth(w)}>
            {w === 'full' ? 'Wide' : `${w}px`}
          </button>
        ))}
      </div>

      <main className="go-stage">
        <div className="go-device" data-width={previewWidth}>
          {loadState === 'loading' && (
            <div className="go-section" role="status">
              <div className="insp-card">Loading published event “{targetEventId}”…</div>
            </div>
          )}

          {(loadState === 'missing' || loadState === 'error') && (
            <div className="go-section">
              <div className="insp-card" data-alert="signal" role="alert" data-testid="failure-detail">
                <strong>Event unavailable</strong>
                <div style={{ fontSize: 12.5 }}>{loadMessage}</div>
                <input
                  ref={eventFileRef}
                  type="file"
                  accept="application/json,.json"
                  aria-label="Published event file"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importEventFile(f);
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                  <button type="button" className="btn btn-primary" onClick={() => eventFileRef.current?.click()}>
                    Import published event JSON…
                  </button>
                  {targetEventId !== DEFAULT_EVENT_ID && (
                    <a href={`#/go/${DEFAULT_EVENT_ID}/at/cp-registration`} className="btn">
                      Open bundled KINETICA 2027 demo
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {loadState === 'ready' && event && model && activeView && (
            <>
              <div className="go-head">
                <div className="go-head-row">
                  <span className="micro" style={{ color: '#D8D2C6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {syntheticMode ? 'SYNTHETIC FIXTURE' : 'WAYMARK GO'}
                  </span>
                  <span className="micro" style={{ color: '#F2DDD8', border: '1px solid #B83C29', padding: '1px 5px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {geo ? 'GPS Opt-In · QR Start' : 'No GPS · QR Start'}
                  </span>
                </div>
                <h1 className="go-event-title">{event.name}</h1>
              </div>

              <div className="go-body">
                {!activeOutdoor && event.origin.kind === 'demonstration' && (
                  <div className="go-demo-banner">
                    <strong>Demo:</strong> {event.origin.notice}
                  </div>
                )}

                {geoNote && (
                  <div className="insp-card" data-alert="amber" style={{ margin: 8, fontSize: 11.5 }}>
                    {geoNote}
                  </div>
                )}

                {checkpointError && (
                  <div className="insp-card" data-alert="signal" role="alert" data-testid="failure-detail" style={{ margin: 8, fontSize: 12 }}>
                    {checkpointError}
                  </div>
                )}

                {!activeOutdoor && checkpointBar}
                {tab === 'explore' && (
                  <div className="go-section">
                    <div className="go-search-box">
                      <ToolIcon name="search" size={16} />
                      <input
                        type="search"
                        aria-label="Search destinations or activities"
                        placeholder="Find rooms, talks, food, workshops…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      {search && (
                        <button type="button" className="btn btn-ghost btn-compact" onClick={() => setSearch('')} aria-label="Clear search">
                          <ToolIcon name="close-x" size={14} />
                        </button>
                      )}
                    </div>

                    <div className="grid-2">
                      <button type="button" className={exploreSub === 'places' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => setExploreSub('places')}>
                        Destinations ({filteredDests.length})
                      </button>
                      <button type="button" className={exploreSub === 'schedule' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => setExploreSub('schedule')}>
                        Activities ({filteredActivities.length})
                      </button>
                    </div>

                    {exploreSub === 'places' && (
                      <>
                        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 2 }}>
                          {CATEGORIES.map((c) => (
                            <button key={c.id} type="button" className="layer-pill" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                              {c.label}
                            </button>
                          ))}
                        </div>
                        {filteredDests.length === 0 ? (
                          <div className="insp-card" style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 18 }}>
                            No destinations match “{search}”.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {filteredDests.map((d) => {
                              const node = model.nodes.get(d.nodeId);
                              const fl = node ? model.floors.get(node.floorId) : null;
                              return (
                                <button key={d.id} type="button" className="go-dest-item" data-active={d.id === destinationId} onClick={() => routeToDestination(d.id)}>
                                  <span className="go-dest-icon"><CategoryIcon category={d.category} size={16} /></span>
                                  <span style={{ minWidth: 0 }}>
                                    <span className="go-dest-name" style={{ display: 'block' }}>{d.name}</span>
                                    <span className="go-dest-sub" style={{ display: 'block' }}>
                                      {fl?.label ?? ''}{d.description ? ` · ${d.description}` : ''}
                                    </span>
                                  </span>
                                  <span className="micro" style={{ color: 'var(--signal)' }}>Go →</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}

                    {exploreSub === 'schedule' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {filteredActivities.length === 0 ? (
                          <div className="insp-card" style={{ color: 'var(--ink-3)', padding: 14 }}>
                            No scheduled activities in this dataset.
                          </div>
                        ) : (
                          filteredActivities.map((a) => {
                            const dest = event.destinations.find((d) => d.id === a.destinationId);
                            const cancelled = a.status === 'cancelled';
                            return (
                              <div key={a.id} className="insp-card" data-alert={cancelled ? 'signal' : undefined}>
                                <div className="insp-row">
                                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
                                    {formatTimeShort(a.startsAt, event.timeZone)}–{formatTimeShort(a.endsAt, event.timeZone)}
                                  </span>
                                  <span className={`tag ${cancelled ? 'tag-signal' : 'tag-valid'}`}>{a.status}</span>
                                </div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, textDecoration: cancelled ? 'line-through' : 'none' }}>{a.title}</div>
                                {a.description && <div style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>{a.description}</div>}
                                <div className="insp-row">
                                  <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>{dest?.name ?? a.destinationId}</span>
                                  {dest && dest.enabled && !cancelled && (
                                    <button type="button" className="btn btn-primary btn-compact" onClick={() => routeToDestination(dest.id)}>
                                      Route →
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'route' && (
                  <>
                    <div className={activeOutdoor ? 'go-map-frame go-map-frame-active' : navActive ? 'go-map-frame go-map-frame-manual' : 'go-map-frame'}>
                      <VenueCanvas
                        event={event}
                        model={model}
                        activeFloorIds={activeView.floorIds}
                        activeViewLabel={activeView.label}
                        floorAnimDir={null}
                        layers={{
                          spaces: true,
                          graph: true,
                          signs: false,
                          coverage: false,
                          stepFree: profile === 'step-free',
                          teams: Boolean(teamPass),
                          grid: false,
                        }}
                        tool="pan"
                        selection={{ kind: 'none' }}
                        signageSpec={null}
                        suppressedFaces={[]}
                        activeRoute={route}
                        alternativeRoutes={alternativesList}
                        selectedRouteIndex={clampedAltIdx}
                        onSelectAlternative={selectAlternative}
                        visitorPosition={visitorOverlay}
                        headingUp={headingUp}
                        followVisitor={Boolean(navActive && geo && followVisitor)}
                        onFollowCancel={() => setFollowVisitor(false)}
                        scaleMetresPerUnit={ppm ? 1 / ppm : null}
                        showCompass={geo !== null}
                        routePulse={routePulse}
                        compilePulse={0}
                        teams={teamPass ? [teamPass.team] : []}
                        compact
                        onSelect={() => {}}
                        onFloorSelect={selectFloorById}
                      />
                    </div>

                    {activeOutdoor && (
                      <div className="go-nav-controls" role="group" aria-label="Outdoor map controls">
                        <button
                          type="button"
                          className="btn btn-compact"
                          aria-pressed={followVisitor}
                          onClick={() => setFollowVisitor(true)}
                        >
                          {followVisitor ? 'Centered' : 'Recenter'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-compact"
                          aria-pressed={headingUp}
                          disabled={activeFixEnvelope?.heading == null}
                          onClick={() => setHeadingUp((h) => !h)}
                        >
                          {headingUp ? 'Heading-Up' : 'North-Up'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-compact"
                          onClick={() => setNavActive(false)}
                        >
                          Overview
                        </button>
                      </div>
                    )}

                    {floorOptions.length > 1 && (
                      <div className="go-floor-strip" role="group" aria-label="Floor view">
                        {floorOptions.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            className="layer-pill"
                            aria-pressed={activeView.key === opt.key}
                            onClick={() => setActiveViewKey(opt.key)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Position match / rejection feedback card (shown before starting active nav) */}
                    {geo && activeFixEnvelope && suggestion.state !== 'dismissed' && positionMatch && !navActive && (
                      <div className="go-match-banner" data-status={positionMatch.status} role="status" data-testid="position-match">
                        {positionMatch.status === 'matched' ? (
                          <>
                            <div style={{ fontSize: 12.5 }}>
                              You seem to be at <strong>{matchedPlaceLabel}</strong>
                              <span className="mono" style={{ color: 'var(--ink-3)', marginLeft: 6 }}>
                                (±{Math.round(activeFixEnvelope.fix.accuracy)} m)
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button type="button" className="btn btn-primary btn-compact" onClick={applyMatchedFix}>
                                Use as start
                              </button>
                              <button
                                type="button"
                                className="btn btn-compact"
                                onClick={() => {
                                  setDismissedFixAt(activeFixEnvelope.fix.takenAt);
                                  if (syntheticMode) setSimFix(null);
                                  deviceLoc.stop();
                                }}
                              >
                                Not here?
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={{ fontSize: 12.5 }}>
                              <strong>
                                {positionMatch.reason.code === 'inaccurate'
                                  ? 'Your phone cannot tell precisely enough'
                                  : positionMatch.reason.code === 'stale'
                                    ? 'Location reading is stale (older than 15 s)'
                                    : positionMatch.reason.code === 'invalid'
                                      ? 'Invalid location reading'
                                      : positionMatch.reason.code === 'off-network'
                                        ? 'No mapped path within reach of this position'
                                        : 'Several paths fit this reading'}
                              </strong>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-2)', marginTop: 2 }}>
                                {positionMatch.reason.code === 'ambiguous'
                                  ? 'Likely starting places are shown first below:'
                                  : 'Keep waiting for a clearer fix, or choose where you are from the list.'}
                              </div>
                            </div>
                            {positionMatch.reason.code === 'ambiguous' && (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {ambiguousStartNodes.slice(0, 6).map((opt) => (
                                  <button
                                    key={opt.nodeId}
                                    type="button"
                                    className="btn btn-compact"
                                    onClick={() => handleConfirmNode(opt.nodeId)}
                                  >
                                    {opt.name}
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    <div className="go-route-summary" data-failed={route?.status === 'failed' || !hasValidOrigin} data-status={route?.status ?? 'no-origin'}>
                      <div className="insp-row">
                        <span className="micro" style={{ color: '#D8D2C6' }}>{routeSummaryHeading}</span>
                        <button type="button" className="btn btn-ghost btn-compact" style={{ color: '#FFFFFF', textDecoration: 'underline' }} onClick={() => setTab('explore')}>
                          Change
                        </button>
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.15 }}>
                        {activeDest?.name ?? destinationId ?? 'Pick destination'}
                      </div>
                      {route?.status === 'found' && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <div className="mono" style={{ fontSize: 11.5, color: '#EAE4D6' }}>
                            {route.distance.status === 'measured' ? formatDistance(route.distance.value) : 'Distance unmeasured'} ·{' '}
                            {route.duration.status === 'measured'
                              ? `~${Math.ceil(route.duration.value / 60)} min (${route.duration.value} s)`
                              : `${route.steps.length - 1} ${route.steps.length - 1 === 1 ? 'segment' : 'segments'}`}
                          </div>
                          {!navActive ? (
                            <button
                              type="button"
                              className="btn btn-signal btn-compact"
                              onClick={() => {
                                setNavStepIdx(0);
                                setProgress(initialProgressForSelected());
                                setFollowVisitor(true);
                                lastProcessedFixRef.current = null;
                                setNavActive(true);
                                const first = route.steps[0];
                                if (first) selectFloorById(model.nodes.get(first.nodeId)?.floorId ?? activeView.floorIds[0]!);
                              }}
                            >
                              Start Navigation
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-compact"
                              onClick={() => {
                                setNavActive(false);
                                deviceLoc.stop();
                              }}
                            >
                              Stop Navigation
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Alternative routes selector strip (when 1+ routes found) */}
                    {alternativesList.length > 0 && !navActive && (
                      <div className="go-alt-strip" role="group" aria-label="Route alternatives" data-testid="route-alternatives">
                        {alternativesList.length > 1 ? (
                          alternativesList.map((alt, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className="go-alt-pill"
                              aria-pressed={idx === clampedAltIdx}
                              data-testid="route-option"
                              data-alt-index={idx}
                              onClick={() => selectAlternative(idx)}
                            >
                              <span className="go-alt-swatch" data-primary={idx === 0} />
                              <span className="go-alt-title">{idx === 0 ? 'Shortest' : `Alt ${idx + 1}`}</span>
                              <span className="mono go-alt-meta">
                                {alt.distance.status === 'measured'
                                  ? formatDistance(alt.distance.value)
                                  : `${alt.edgeIds.length} seg`}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="go-alt-note">
                            {routeBundle.complete
                              ? '1 sensible route found under current constraints.'
                              : '1 route shown; search stopped after 200 paths so more alternatives may exist.'}
                          </div>
                        )}
                        {alternativesList.length > 1 && !routeBundle.complete && (
                          <div className="go-alt-note">
                            Search stopped after 200 paths; additional alternatives may exist.
                          </div>
                        )}
                      </div>
                    )}

                    <div className="go-section" data-testid="route-steps">
                      {!hasValidOrigin && (
                        <div className="insp-card" data-alert="amber">
                          <span>
                            <strong>Select a valid starting checkpoint</strong> in “You are at” above to calculate directions.
                          </span>
                        </div>
                      )}
                      {routeBundle.nearDestination && (
                        <div className="insp-card" data-alert="amber" role="status" data-testid="near-destination">
                          <strong>Are you at {activeDest?.name ?? routeBundle.nearDestination.nodeId}?</strong>
                          <div style={{ fontSize: 12 }}>
                            Your reading is within about {Math.round(routeBundle.nearDestination.within)} m, which is too coarse to confirm arrival automatically.
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-compact"
                              onClick={() => handleConfirmNode(routeBundle.nearDestination!.nodeId)}
                            >
                              Yes, I am here
                            </button>
                            <button
                              type="button"
                              className="btn btn-compact"
                              onClick={() => setOrigin({ kind: 'none' })}
                            >
                              No, pick start
                            </button>
                          </div>
                        </div>
                      )}
                      {route?.status === 'already-there' && (
                        <div className="insp-card" style={{ borderColor: 'var(--valid)', background: 'var(--valid-soft)' }}>
                          <strong>You are already at {activeDest?.name}.</strong>
                        </div>
                      )}
                      {route?.status === 'failed' && (
                        <div className="insp-card" data-alert="signal" role="alert" data-testid="failure-detail">
                          <strong style={{ color: 'var(--signal-dark)' }}>
                            {route.reason.code === 'no-confirmed-step-free-route'
                              ? 'No confirmed step-free route'
                              : route.reason.code === 'unreachable'
                                ? 'Currently unreachable'
                                : route.reason.code.replace(/-/g, ' ')}
                          </strong>
                          <div style={{ fontSize: 12.5 }}>{explainRouteFailure(model, route.reason)}</div>
                        </div>
                      )}

                      {/* Active Outdoor Navigation (with verified GeoModel AND live/simulated fix) */}
                      {selectedRouteFound && activeOutdoor && geo && activeGuidance && (
                        <>
                        <section
                          className="insp-card go-active-nav"
                          aria-label="Active outdoor navigation"
                          data-status={progress.status}
                        >
                          <div className="insp-row">
                            <span
                              data-testid="navigation-status"
                              className={`tag ${
                                progress.status === 'arrived'
                                  ? 'tag-valid'
                                  : progress.status === 'off-route'
                                    ? 'tag-signal'
                                    : progress.status === 'uncertain' || progress.status === 'arriving'
                                      ? 'tag-amber'
                                      : 'tag-ink'
                              }`}
                            >
                              {progress.status === 'arrived'
                                ? 'Arrived'
                                : progress.status === 'arriving'
                                  ? 'Arriving · Look ahead'
                                  : progress.status === 'off-route'
                                    ? 'Off Route'
                                    : progress.status === 'uncertain'
                                      ? `Uncertain · ${
                                          progress.reason === 'inaccurate'
                                            ? 'accuracy too low'
                                            : progress.reason === 'away-from-route'
                                              ? 'away from route'
                                              : progress.reason ?? 'check'
                                        }`
                                      : 'On Route'}
                            </span>
                            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
                              {Math.round(progressRatio * 100)}%
                            </span>
                          </div>

                          <div className="go-progress-track" aria-hidden="true">
                            <div
                              className="go-progress-fill"
                              style={{
                                width: `${Math.max(4, Math.round(progressRatio * 100))}%`,
                                background:
                                  progress.status === 'arrived'
                                    ? 'var(--valid)'
                                    : progress.status === 'off-route'
                                      ? 'var(--signal)'
                                      : 'var(--ink)',
                              }}
                            />
                          </div>

                          {progress.status === 'off-route' && (
                            <div className="insp-card" data-alert="signal" role="alert" style={{ gap: 8 }}>
                              <strong>You appear to be off route</strong>
                              <div style={{ fontSize: 12.5 }}>
                                {progress.offRouteNodeId
                                  ? `Confirmed at ${model.nodes.get(progress.offRouteNodeId)?.name ?? progress.offRouteNodeId}, which is not on this route.`
                                  : `${progress.deviations} reliable readings in a row were away from the route. WAYMARK does not silently reroute.`}
                              </div>
                              <button type="button" className="btn btn-signal" onClick={handleRecalculateFromOffRoute}>
                                New Route
                              </button>
                            </div>
                          )}

                          {progress.status === 'arriving' && (
                            <div className="insp-card" data-alert="amber" style={{ gap: 6 }}>
                              <span>
                                <strong>Look for {activeDest?.name ?? 'your destination'}.</strong> Tap below once you reach it.
                              </span>
                              <button
                                type="button"
                                className="btn btn-primary btn-compact"
                                onClick={() => handleConfirmNode(selectedRouteFound.nodeIds.at(-1)!)}
                              >
                                I am here
                              </button>
                            </div>
                          )}

                          <div
                            className="go-turn-hero"
                            data-dimmed={progress.status === 'uncertain'}
                          >
                            <div
                              className="go-turn-icon"
                              style={{
                                background:
                                  progress.status === 'arrived'
                                    ? 'var(--valid)'
                                    : progress.status === 'off-route'
                                      ? 'var(--signal)'
                                      : 'var(--ink)',
                              }}
                            >
                              {activeGuidance.current.kind === 'move' ? (
                                activeGuidance.current.transition ? (
                                  <TransitionIcon kind={activeGuidance.current.transition.by} size={28} />
                                ) : (
                                  <DirectionArrow
                                    turn={activeGuidance.current.turn}
                                    heading={activeGuidance.current.heading}
                                    size={28}
                                  />
                                )
                              ) : (
                                <ToolIcon name="check" size={28} />
                              )}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div className="go-turn-text">{activeGuidance.current.text}</div>
                              {activeGuidance.distanceToNext !== null && progress.status !== 'arrived' && (
                                <div className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--signal)', marginTop: 4 }}>
                                  {formatDistance(activeGuidance.distanceToNext)} to next turn
                                </div>
                              )}
                            </div>
                          </div>

                          {activeGuidance.next && progress.status !== 'arrived' && (
                            <div className="go-next-step">
                              <span className="micro" style={{ color: 'var(--ink-3)' }}>Then</span>
                              <span>{activeGuidance.next.text}</span>
                            </div>
                          )}

                          <div className="insp-row" style={{ borderTop: '1px solid var(--concrete)', paddingTop: 8 }}>
                            <span data-testid="remaining-distance" className="mono" style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                              {progress.status === 'arrived'
                                ? 'Arrived at destination'
                                : activeGuidance.remaining.status === 'measured'
                                  ? `Remaining: ${formatDistance(activeGuidance.remaining.value)}`
                                  : 'Remaining: Unmeasured'}
                            </span>
                            <button
                              type="button"
                              className="btn btn-compact"
                              onClick={() => {
                                setNavActive(false);
                                deviceLoc.stop();
                              }}
                            >
                              Return to overview
                            </button>
                          </div>

                          {progress.status !== 'arrived' && (
                            <div className="go-confirm-row">
                              <label htmlFor="go-confirm-node" className="micro" style={{ color: 'var(--ink-3)' }}>
                                Manual / QR confirmation
                              </label>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <select
                                  id="go-confirm-node"
                                  className="select"
                                  value={confirmNodePick}
                                  onChange={(e) => setConfirmNodePick(e.target.value)}
                                >
                                  <option value="">Choose place…</option>
                                  {allStartNodes.map((n) => (
                                    <option key={n.nodeId} value={n.nodeId}>{n.name}</option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="btn btn-compact"
                                  disabled={!confirmNodePick}
                                  onClick={() => {
                                    if (!confirmNodePick) return;
                                    handleConfirmNode(asId<NodeId>(confirmNodePick));
                                    setConfirmNodePick('');
                                  }}
                                >
                                  I am here
                                </button>
                              </div>
                            </div>
                          )}
                        </section>
                        {checkpointBar}
                        </>
                      )}

                      {/* Active Manual Step-Through (when geo === null OR no live/simulated fix yet) */}
                      {selectedRouteFound && navActive && !activeOutdoor && (() => {
                        const clamped = Math.max(0, Math.min(selectedRouteFound.steps.length - 1, navStepIdx));
                        const cur = selectedRouteFound.steps[clamped]!;
                        const isArrive = cur.kind === 'arrive';
                        return (
                          <section
                            className="insp-card"
                            aria-label="Active manual navigation"
                            style={{
                              borderColor: isArrive ? 'var(--valid)' : 'var(--ink)',
                              borderWidth: 2,
                              background: isArrive ? 'var(--valid-soft)' : 'var(--white)',
                              gap: 10,
                            }}
                          >
                            <div className="insp-row">
                              <span className="tag tag-amber">Manual Step-Through · No Live GPS</span>
                              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                                {clamped + 1} / {selectedRouteFound.steps.length}
                              </span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
                              <div className="go-step-icon" style={{ width: 48, height: 48, background: isArrive ? 'var(--valid)' : 'var(--ink)', color: '#FFFFFF', border: 'none' }}>
                                {cur.kind === 'move' ? (
                                  cur.transition ? <TransitionIcon kind={cur.transition.by} size={24} /> : <DirectionArrow turn={cur.turn} heading={cur.heading} size={24} />
                                ) : (
                                  <ToolIcon name="check" size={24} />
                                )}
                              </div>
                              <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                                {cur.text}
                              </div>
                            </div>

                            <div className="insp-row" style={{ borderTop: '1px solid var(--concrete)', paddingTop: 8 }}>
                              <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>
                                {isArrive
                                  ? 'Arrived at destination'
                                  : remainingMeasuredMetres !== null
                                    ? `Remaining: ${formatDistance(remainingMeasuredMetres)}`
                                    : 'Remaining distance: Unmeasured'}
                              </span>
                              {cur.kind === 'move' && cur.transition && (
                                <button type="button" className="btn btn-compact" onClick={() => selectFloorById(cur.transition!.toFloorId)}>
                                  View floor →
                                </button>
                              )}
                            </div>

                            <div className="grid-2">
                              <button
                                type="button"
                                className="btn"
                                disabled={clamped === 0}
                                onClick={() => {
                                  const prev = Math.max(0, clamped - 1);
                                  setNavStepIdx(prev);
                                  const s = selectedRouteFound.steps[prev];
                                  if (s) {
                                    const fl = model.nodes.get(s.nodeId)?.floorId;
                                    if (fl) selectFloorById(fl);
                                  }
                                }}
                              >
                                ← Previous
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={clamped >= selectedRouteFound.steps.length - 1}
                                onClick={() => {
                                  const next = Math.min(selectedRouteFound.steps.length - 1, clamped + 1);
                                  setNavStepIdx(next);
                                  const s = selectedRouteFound.steps[next];
                                  if (s) {
                                    const fl = model.nodes.get(s.nodeId)?.floorId;
                                    if (fl) selectFloorById(fl);
                                  }
                                }}
                              >
                                Next Step →
                              </button>
                            </div>
                          </section>
                        );
                      })()}

                      {/* Full step list in overview mode */}
                      {selectedRouteFound && !navActive && (
                        <>
                          {selectedRouteFound.steps.map((step, i) => {
                            const isTrans = step.kind === 'move' && step.transition !== null;
                            const isArrive = step.kind === 'arrive';
                            return (
                              <div key={i} className="go-step-card" data-kind={isArrive ? 'arrive' : isTrans ? 'transition' : 'move'}>
                                <div className="go-step-icon">
                                  {step.kind === 'move' ? (
                                    step.transition ? <TransitionIcon kind={step.transition.by} size={20} /> : <DirectionArrow turn={step.turn} heading={step.heading} size={20} />
                                  ) : (
                                    <ToolIcon name="check" size={20} />
                                  )}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.32 }}>{step.text}</div>
                                  {isTrans && step.kind === 'move' && step.transition && (
                                    <button type="button" className="btn btn-compact" style={{ marginTop: 6 }} onClick={() => selectFloorById(step.transition!.toFloorId)}>
                                      Show {model.floors.get(step.transition.toFloorId)?.label ?? 'floor'} →
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </>
                      )}

                      {/* Explicitly labelled synthetic test harness — strictly absent on real/KINETICA events */}
                      {syntheticMode && geo && (
                        <section className="go-sim-panel" aria-label="Synthetic fix simulator">
                          <button
                            type="button"
                            className="btn btn-compact"
                            style={{ width: '100%', justifyContent: 'space-between' }}
                            aria-expanded={simOpen}
                            onClick={() => setSimOpen((v) => !v)}
                          >
                            <span>Simulate fix (synthetic test only)</span>
                            <span>{simOpen ? 'Hide' : 'Show'}</span>
                          </button>
                          {simOpen && (
                            <div className="go-sim-body">
                              <div style={{ fontSize: 11, color: '#4f3105' }}>
                                Sends deterministic test coordinates on the Pacific fixture (10°N, 140°W) into the canonical <code>matchPosition</code> / <code>updateProgress</code> engine. Never available on RVCE or real events.
                              </div>
                              {simFix && (
                                <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-2)' }}>
                                  Active test fix: {simFix.label}
                                </div>
                              )}
                              <div className="go-sim-grid">
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('gate')}>At Gate</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('mid-edge')}>Mid-path</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('plaza-north')}>On route</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('inaccurate')}>Inaccurate</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('stale')}>Stale</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('ambiguous')}>Ambiguous</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('off-network')}>Off-network</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('off-route-step')}>
                                  Off-route ({simOffRouteStep}/3)
                                </button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('arriving')}>Arriving</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('arrived')}>Arrived</button>
                                <button type="button" className="btn btn-compact" onClick={() => triggerSimFix('clear')}>Clear fix</button>
                              </div>
                            </div>
                          )}
                        </section>
                      )}
                    </div>
                  </>
                )}

                {tab === 'team' && (
                  <div className="go-section" data-testid="team">
                    <div className="insp-card" data-alert="amber" style={{ fontSize: 11.5 }}>
                      <span>
                        Browser-local demonstration team filtering is <strong>not</strong> real access control. No team data is inside the public event file or QR codes.
                      </span>
                    </div>

                    {teamNotice && (
                      <div className="insp-card" role="status" style={{ fontSize: 12 }}>
                        {teamNotice}
                      </div>
                    )}

                    <input
                      ref={passFileRef}
                      type="file"
                      accept="application/json,.json"
                      aria-label="Team pass"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handlePassFile(f);
                        e.target.value = '';
                      }}
                    />

                    {!teamPass ? (
                      <div className="insp-card">
                        <strong>No team pass loaded on this browser.</strong>
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                          Import a <code>waymark.team-pass</code> JSON file, or load one fictional demonstration pass on demand:
                        </div>
                        <button type="button" className="btn btn-primary" onClick={() => passFileRef.current?.click()} disabled={syntheticMode}>
                          <ToolIcon name="import" size={14} /> Import team pass JSON…
                        </button>
                        {event.id === DEFAULT_EVENT_ID && (
                          <div className="grid-2">
                            <button type="button" className="btn btn-compact" onClick={() => void loadDemoPass('solaris')}>
                              Demo: Solaris Grid
                            </button>
                            <button type="button" className="btn btn-compact" onClick={() => void loadDemoPass('kestrel')}>
                              Demo: Kestrel Labs
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="go-team-card">
                          <div className="insp-row">
                            <span className="tag tag-team">Held Team Pass</span>
                            <button
                              type="button"
                              className="btn btn-compact"
                              onClick={async () => {
                                await service.teamPass.discard(event.id);
                                setTeamPass(null);
                                setTeamNotice('Removed team pass from this browser.');
                              }}
                            >
                              Remove
                            </button>
                          </div>
                          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{teamPass.team.name}</h2>
                          {teamPass.team.workspaceId && (
                            <div className="insp-card" style={{ background: 'var(--team-soft)', borderColor: 'var(--team)' }}>
                              <div className="micro" style={{ color: 'var(--team-dark)' }}>Assigned Workspace</div>
                              <div className="insp-row">
                                <strong>{event.destinations.find((d) => d.id === teamPass.team.workspaceId)?.name ?? teamPass.team.workspaceId}</strong>
                                <button type="button" className="btn btn-primary btn-compact" onClick={() => routeToDestination(teamPass.team.workspaceId!)}>
                                  Route →
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="insp-card">
                          <div className="insp-row">
                            <span className="insp-title">Voluntary Meeting Point</span>
                            <span className="micro" style={{ color: 'var(--ink-3)' }}>Static · Not live</span>
                          </div>
                          {teamPass.team.meetingPoint ? (
                            <div style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <div className="insp-row">
                                <strong>{event.destinations.find((d) => d.id === teamPass.team.meetingPoint!.destinationId)?.name ?? teamPass.team.meetingPoint.destinationId}</strong>
                                <button type="button" className="btn btn-compact" onClick={() => routeToDestination(teamPass.team.meetingPoint!.destinationId)}>
                                  Route →
                                </button>
                              </div>
                              {teamPass.team.meetingPoint.note && <div>{teamPass.team.meetingPoint.note}</div>}
                              <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>
                                Set at {formatDateTimeShort(teamPass.team.meetingPoint.setAt, event.timeZone)}
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>No meeting point set.</div>
                          )}
                          <div className="field">
                            <label htmlFor="go-meet-dest">Change meeting point (stored in this browser)</label>
                            <select id="go-meet-dest" className="select" value={teamPass.team.meetingPoint?.destinationId ?? ''} onChange={(e) => void updateMeetingPoint(e.target.value ? asId<DestinationId>(e.target.value) : null)}>
                              <option value="">Clear meeting point</option>
                              {event.destinations.filter((d) => d.enabled).map((d) => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                              ))}
                            </select>
                          </div>
                          <input className="input" placeholder="Optional note" value={meetingDraftNote} onChange={(e) => setMeetingDraftNote(e.target.value)} />
                        </div>

                        <div className="insp-card">
                          <span className="insp-title">Roster ({teamPass.team.members.length})</span>
                          {teamPass.team.members.map((m) => (
                            <div key={m.id} className="go-member-row">
                              <span style={{ fontWeight: 600 }}>
                                {m.displayName} {m.fictional ? <span className="micro" style={{ color: 'var(--ink-3)' }}>(fictional)</span> : null}
                              </span>
                              <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>{m.role ?? 'Member'}</span>
                            </div>
                          ))}
                        </div>

                        <button type="button" className="btn btn-compact" onClick={() => passFileRef.current?.click()}>
                          Switch pass file…
                        </button>
                      </>
                    )}
                  </div>
                )}

                {tab === 'info' && (
                  <div className="go-section">
                    <span className="insp-title">Venue Notices ({event.notices.length})</span>
                    {event.notices.length === 0 ? (
                      <div className="insp-card" style={{ fontSize: 12, color: 'var(--ink-3)' }}>No active venue notices.</div>
                    ) : (
                      event.notices.map((n) => (
                        <div key={n.id} className="go-notice-card">
                          <div className="mono" style={{ fontSize: 10, marginBottom: 4 }}>{formatDateTimeShort(n.postedAt, event.timeZone)}</div>
                          <div>{n.message}</div>
                        </div>
                      ))
                    )}
                    <div className="insp-card">
                      <span className="insp-title">Service Capabilities</span>
                      <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--ink-2)' }}>
                        Published revision: <strong>{eventDoc?.revision ?? '—'}</strong><br />
                        Mode: <strong>{service.capabilities.mode}</strong> ({service.capabilities.storage})<br />
                        Shared across devices: <strong>{service.capabilities.sharedAcrossDevices ? 'Yes' : 'No'}</strong><br />
                        Server authorization: <strong>{service.capabilities.serverAuthorization ? 'Yes' : 'No'}</strong><br />
                        Outdoor positioning: <strong>{geo ? 'Optional opt-in (device-local only)' : 'Unavailable (no verified coordinates)'}</strong>
                      </div>
                      {geo && (
                        <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 6 }}>
                          {PRIVACY_STATEMENT} {PRIVACY_OS_NOTE}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <nav className="go-tabbar" role="tablist" aria-label="Attendee navigation">
                {(
                  [
                    ['explore', 'Explore', 'search'],
                    ['route', 'Route', 'route'],
                    ['team', 'Team', 'visitor'],
                    ['info', 'Notices', 'warning'],
                  ] as readonly [GoTab, string, string][]
                ).map(([key, label, icon]) => (
                  <button key={key} type="button" role="tab" className="go-tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                    <ToolIcon name={icon} size={17} />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
