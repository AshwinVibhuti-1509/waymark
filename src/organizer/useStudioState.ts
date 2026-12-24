/**
 * Authoritative Studio state hook wired strictly to src/core, src/services, and src/demo.
 * Never caches computed results: every route, sign face, coverage walk, and disruption
 * diff is recomputed from the current immutable ProjectDocument.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  asId,
  type Activity,
  type Approach,
  type CheckpointId,
  type Destination,
  type DestinationId,
  type EdgeId,
  type EventConfig,
  type FloorId,
  type NavigationEdge,
  type NavigationNode,
  type NodeId,
  type ProjectDocument,
  type RouteProfile,
  type RouteResult,
  type SignOverride,
  type TeamId,
  type VenueChange,
} from '../contracts';
import {
  COMPILER_VERSION,
  applyVenueChanges,
  assessDisruption,
  buildVenueModel,
  compileSignage,
  createTeamPass,
  findRoute,
  parseProject,
  publishProject,
  serializeDocument,
  signFaceId,
  validateProject,
  checkCoverage,
} from '../core';
import { demoProject } from '../demo';
import { createDataService } from '../services';
import type { LayerState } from '../components/VenueCanvas';

export const DEFAULT_LAYERS: LayerState = {
  spaces: true,
  graph: true,
  signs: true,
  coverage: true,
  stepFree: false,
  teams: true,
  grid: true,
};

function loadInitialDemo(): ProjectDocument | null {
  if (demoProject.status !== 'available') return null;
  const parsed = parseProject(demoProject.text);
  return parsed.ok ? parsed.document : null;
}

export function useStudioState() {
  const service = useMemo(() => createDataService(), []);
  const [project, setProject] = useState<ProjectDocument | null>(() => loadInitialDemo());
  const [loadError, setLoadError] = useState<string | null>(() =>
    loadInitialDemo() ? null : 'The bundled demonstration project could not be read.',
  );
  const [historyPast, setHistoryPast] = useState<ProjectDocument[]>([]);
  const [historyFuture, setHistoryFuture] = useState<ProjectDocument[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('Loaded KINETICA 2027 demonstration (not saved yet)');
  const [compilePulse, setCompilePulse] = useState(0);
  const [routePulse, setRoutePulse] = useState(0);

  const [routeCheckpointId, setRouteCheckpointId] = useState<CheckpointId>(() => {
    const p = loadInitialDemo();
    return p?.event.checkpoints.find((c) => c.id === 'cp-registration')?.id ?? p?.event.checkpoints[0]?.id ?? asId<CheckpointId>('cp-registration');
  });
  const [routeDestinationId, setRouteDestinationId] = useState<DestinationId>(() => {
    const p = loadInitialDemo();
    return p?.event.destinations.find((d) => d.id === 'dest-hack-arena')?.id ?? p?.event.destinations[0]?.id ?? asId<DestinationId>('dest-hack-arena');
  });
  const [routeProfile, setRouteProfile] = useState<RouteProfile>('standard');

  const [previousRoute, setPreviousRoute] = useState<RouteResult | null>(null);
  const lastRouteRef = useRef<RouteResult | null>(null);

  // Restore newest saved project from browser storage (any event id), falling back to the demo.
  useEffect(() => {
    let active = true;
    service.projects.list().then((listRes) => {
      if (!active || !listRes.ok || listRes.value.length === 0) return;
      const newest = listRes.value[0]!;
      return service.projects.load(newest.eventId).then((res) => {
        if (!active) return;
        if (res.ok) {
          setProject(res.value.project);
          const cp = res.value.project.event.checkpoints[0];
          const dst = res.value.project.event.destinations[0];
          if (cp && !res.value.project.event.checkpoints.some((c) => c.id === routeCheckpointId)) {
            setRouteCheckpointId(cp.id);
          }
          if (dst && !res.value.project.event.destinations.some((d) => d.id === routeDestinationId)) {
            setRouteDestinationId(dst.id);
          }
          const errCount = res.value.issues.filter((i) => i.severity === 'error').length;
          setStatusMessage(
            errCount > 0
              ? `Restored "${res.value.project.event.name}" (${errCount} validation error${errCount === 1 ? '' : 's'})`
              : `Restored "${res.value.project.event.name}" from this browser`,
          );
        } else if (res.error.code === 'unreadable') {
          setLoadError(`The saved copy "${newest.name}" was corrupted and could not be read. Showing the fresh demonstration project instead.`);
        }
      });
    });
    return () => {
      active = false;
    };
    // Run once on Studio mount to avoid clobbering subsequent edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service]);

  const commit = useCallback((updater: (prev: ProjectDocument) => ProjectDocument, recordUndo = true) => {
    setProject((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      if (next === prev) return prev;
      if (recordUndo) {
        setHistoryPast((past) => [...past.slice(-39), prev]);
        setHistoryFuture([]);
      }
      setStatusMessage('Unsaved edits · stored only when you save');
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1]!;
      setProject((current) => {
        if (current) setHistoryFuture((f) => [current, ...f.slice(0, 39)]);
        return previous;
      });
      setStatusMessage('Undid last change');
      return past.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0]!;
      setProject((current) => {
        if (current) setHistoryPast((p) => [...p.slice(-39), current]);
        return next;
      });
      setStatusMessage('Redid change');
      return future.slice(1);
    });
  }, []);

  // Derive everything purely from src/core
  const built = useMemo(() => (project ? buildVenueModel(project.event) : null), [project]);
  const model = built && built.ok ? built.value : null;
  const projectIssues = useMemo(() => (project ? validateProject(project) : []), [project]);

  const signageSpec = useMemo(
    () => (project && model ? compileSignage(model, project.plan) : null),
    [model, project],
  );

  const coverage = useMemo(() => {
    if (!project || !model || !signageSpec) return null;
    return checkCoverage(model, signageSpec, {
      checkpointIds: project.plan.checkpointIds,
      destinationIds: project.plan.destinationIds,
      profiles: project.plan.profiles,
    });
  }, [model, project, signageSpec]);

  const installedBuilt = useMemo(
    () => (project?.installed ? buildVenueModel(project.installed.event) : null),
    [project?.installed],
  );

  const disruption = useMemo(() => {
    if (!project?.installed || !installedBuilt?.ok || !model) return null;
    return assessDisruption(
      { model: installedBuilt.value, plan: project.installed.plan },
      { model, plan: project.plan },
    );
  }, [installedBuilt, model, project]);

  const compilerVersionMismatch = Boolean(
    project?.installed && project.installed.compilerVersion !== COMPILER_VERSION,
  );

  const activeRoute = useMemo<RouteResult | null>(() => {
    if (!model) return null;
    return findRoute(model, {
      origin: { kind: 'checkpoint', checkpointId: routeCheckpointId },
      destinationId: routeDestinationId,
      constraints: { profile: routeProfile },
    });
  }, [model, routeCheckpointId, routeDestinationId, routeProfile]);

  useEffect(() => {
    const prev = lastRouteRef.current;
    if (
      prev &&
      activeRoute &&
      prev.status === 'found' &&
      activeRoute.status === 'found' &&
      prev.query.origin.kind === 'checkpoint' &&
      activeRoute.query.origin.kind === 'checkpoint' &&
      prev.query.origin.checkpointId === activeRoute.query.origin.checkpointId &&
      prev.query.destinationId === activeRoute.query.destinationId &&
      prev.query.constraints.profile === activeRoute.query.constraints.profile &&
      prev.edgeIds.join('|') !== activeRoute.edgeIds.join('|')
    ) {
      setPreviousRoute(prev);
      setRoutePulse((p) => p + 1);
    } else if (
      prev &&
      activeRoute &&
      (prev.query.destinationId !== activeRoute.query.destinationId ||
        prev.query.constraints.profile !== activeRoute.query.constraints.profile ||
        JSON.stringify(prev.query.origin) !== JSON.stringify(activeRoute.query.origin))
    ) {
      setPreviousRoute(null);
      setRoutePulse((p) => p + 1);
    }
    lastRouteRef.current = activeRoute;
  }, [activeRoute]);

  const saveLocal = useCallback(async () => {
    if (!project) return;
    const res = await service.projects.save(project);
    if (res.ok) {
      setStatusMessage(`Saved in this browser (${new Date(res.value.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
    } else {
      setStatusMessage(`Save failed: ${res.error.code}`);
    }
  }, [project, service]);

  const publishLocal = useCallback(async () => {
    if (!project) return;
    const res = publishProject(project, new Date().toISOString());
    if (!res.ok) {
      setStatusMessage(`Cannot publish: ${res.issues.length} issue(s) to resolve.`);
      return;
    }
    const stored = await service.events.publish(res.value.document);
    if (stored.ok) {
      setProject(res.value.project);
      setStatusMessage(`Published rev ${res.value.document.revision} in this browser only`);
    } else {
      setStatusMessage(`Publish failed: ${stored.error.code}`);
    }
  }, [project, service]);

  const applyChanges = useCallback(
    (changes: readonly VenueChange[], label: string): { ok: true } | { ok: false; message: string } => {
      if (!project) return { ok: false, message: 'No project loaded.' };
      const nextEventRes = applyVenueChanges(project.event, changes);
      if (!nextEventRes.ok) {
        const msg = nextEventRes.issues.map((i) => i.message).join('; ');
        setStatusMessage(`Rejected: ${msg}`);
        return { ok: false, message: msg };
      }
      commit((p) => ({ ...p, event: nextEventRes.value }));
      setStatusMessage(label);
      return { ok: true };
    },
    [commit, project],
  );

  const toggleEdgeClosure = useCallback(
    (edgeId: EdgeId, reason = 'Temporary organizer closure') => {
      const edge = model?.edges.get(edgeId);
      if (!edge) return;
      const isOpen = edge.availability.status === 'open';
      const change: VenueChange = isOpen
        ? { kind: 'close-edge', edgeId, reason }
        : { kind: 'reopen-edge', edgeId };
      applyChanges([change], isOpen ? `Closed ${edgeId}` : `Reopened ${edgeId}`);
    },
    [applyChanges, model],
  );

  const recordInstalledSnapshot = useCallback(() => {
    if (!project) return;
    const eventCopy = JSON.parse(JSON.stringify(project.event)) as EventConfig;
    const planCopy = JSON.parse(JSON.stringify(project.plan)) as ProjectDocument['plan'];
    commit((p) => ({
      ...p,
      installed: {
        recordedAt: new Date().toISOString(),
        compilerVersion: COMPILER_VERSION,
        event: eventCopy,
        plan: planCopy,
      },
    }));
    setStatusMessage('Recorded current compiled signage as installed');
  }, [commit, project]);

  const addNode = useCallback(
    (floorId: FloorId, x: number, y: number) => {
      const id = asId<NodeId>(`n-added-${Math.round(x)}-${Math.round(y)}-${Date.now().toString(36).slice(-3)}`);
      const node: NavigationNode = {
        id,
        floorId,
        kind: 'junction',
        name: `Junction ${Math.round(x)}-${Math.round(y)}`,
        position: { x: Math.round(x), y: Math.round(y) },
      };
      commit((p) => ({
        ...p,
        event: { ...p.event, venue: { ...p.event.venue, nodes: [...p.event.venue.nodes, node] } },
      }));
      return id;
    },
    [commit],
  );

  const moveNode = useCallback(
    (nodeId: NodeId, x: number, y: number, recordUndo = false) => {
      commit(
        (p) => ({
          ...p,
          event: {
            ...p.event,
            venue: {
              ...p.event.venue,
              nodes: p.event.venue.nodes.map((n) =>
                n.id === nodeId ? { ...n, position: { x: Math.round(x), y: Math.round(y) } } : n,
              ),
            },
          },
        }),
        recordUndo,
      );
    },
    [commit],
  );

  const updateNode = useCallback(
    (nodeId: NodeId, patch: Partial<Pick<NavigationNode, 'name' | 'kind' | 'landmark'>>) => {
      commit((p) => ({
        ...p,
        event: {
          ...p.event,
          venue: {
            ...p.event.venue,
            nodes: p.event.venue.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
          },
        },
      }));
    },
    [commit],
  );

  const deleteNode = useCallback(
    (nodeId: NodeId) => {
      commit((p) => ({
        ...p,
        event: {
          ...p.event,
          venue: {
            ...p.event.venue,
            nodes: p.event.venue.nodes.filter((n) => n.id !== nodeId),
            edges: p.event.venue.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
          },
        },
      }));
    },
    [commit],
  );

  const addEdge = useCallback(
    (from: NodeId, to: NodeId) => {
      if (from === to || !model) return null;
      const fn = model.nodes.get(from);
      const tn = model.nodes.get(to);
      if (!fn || !tn) return null;
      const ff = model.floors.get(fn.floorId);
      const tf = model.floors.get(tn.floorId);
      const vertical = Boolean(ff && tf && ff.level !== tf.level);
      const id = asId<EdgeId>(`e-added-${Date.now().toString(36).slice(-4)}`);
      const edge: NavigationEdge = {
        id,
        from,
        to,
        direction: 'both',
        kind: vertical ? 'lift' : 'corridor',
        cost: 15,
        availability: { status: 'open' },
        stepFree: { status: 'unknown' },
      };
      const res = applyChanges([{ kind: 'add-edge', edge }], `Added edge ${id}`);
      return res.ok ? id : null;
    },
    [applyChanges, model],
  );

  const updateEdge = useCallback(
    (edgeId: EdgeId, patch: Partial<NavigationEdge>) => {
      commit((p) => ({
        ...p,
        event: {
          ...p.event,
          venue: {
            ...p.event.venue,
            edges: p.event.venue.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
          },
        },
      }));
    },
    [commit],
  );

  const deleteEdge = useCallback(
    (edgeId: EdgeId) => {
      applyChanges([{ kind: 'remove-edge', edgeId }], `Removed edge ${edgeId}`);
    },
    [applyChanges],
  );

  const upsertDestination = useCallback(
    (dest: Destination) => {
      commit((p) => {
        const exists = p.event.destinations.some((d) => d.id === dest.id);
        const destinations = exists
          ? p.event.destinations.map((d) => (d.id === dest.id ? dest : d))
          : [...p.event.destinations, dest];
        const destinationIds =
          exists || p.plan.destinationIds.includes(dest.id)
            ? p.plan.destinationIds
            : [...p.plan.destinationIds, dest.id];
        return { ...p, event: { ...p.event, destinations }, plan: { ...p.plan, destinationIds } };
      });
    },
    [commit],
  );

  const upsertActivity = useCallback(
    (act: Activity) => {
      commit((p) => {
        const exists = p.event.activities.some((a) => a.id === act.id);
        const activities = exists
          ? p.event.activities.map((a) => (a.id === act.id ? act : a))
          : [...p.event.activities, act];
        return { ...p, event: { ...p.event, activities } };
      });
    },
    [commit],
  );

  const addOverride = useCallback(
    (override: SignOverride) => {
      commit((p) => ({ ...p, plan: { ...p.plan, overrides: [...p.plan.overrides, override] } }));
      setCompilePulse((k) => k + 1);
    },
    [commit],
  );

  const removeFaceSuppression = useCallback(
    (nodeId: NodeId, approach: Approach) => {
      const targetId = signFaceId(nodeId, approach);
      commit((p) => ({
        ...p,
        plan: {
          ...p.plan,
          overrides: p.plan.overrides.filter(
            (ov) => !(ov.kind === 'suppress-face' && signFaceId(ov.nodeId, ov.approach) === targetId),
          ),
        },
      }));
      setCompilePulse((k) => k + 1);
    },
    [commit],
  );

  const removeOverrideAt = useCallback(
    (idx: number) => {
      commit((p) => ({
        ...p,
        plan: { ...p.plan, overrides: p.plan.overrides.filter((_, i) => i !== idx) },
      }));
      setCompilePulse((k) => k + 1);
    },
    [commit],
  );

  const updateTeamWorkspace = useCallback(
    (teamId: TeamId, workspaceId: DestinationId | null) => {
      commit((p) => ({
        ...p,
        teams: p.teams.map((t) => (t.id === teamId ? { ...t, workspaceId } : t)),
      }));
    },
    [commit],
  );

  const updateTeamMeetingPoint = useCallback(
    (teamId: TeamId, destinationId: DestinationId | null, note?: string) => {
      commit((p) => ({
        ...p,
        teams: p.teams.map((t) =>
          t.id === teamId
            ? {
                ...t,
                meetingPoint: destinationId
                  ? { destinationId, setAt: new Date().toISOString(), note: note || undefined }
                  : null,
              }
            : t,
        ),
      }));
    },
    [commit],
  );

  const exportProjectText = useCallback(() => (project ? serializeDocument(project) : null), [project]);
  const exportEventText = useCallback(() => {
    if (!project) return { ok: false as const, message: 'No project loaded.' };
    const res = publishProject(project, new Date().toISOString());
    if (!res.ok) return { ok: false as const, message: res.issues.map((i) => i.message).join('; ') };
    return { ok: true as const, filename: `${project.event.id}.event.json`, text: serializeDocument(res.value.document) };
  }, [project]);
  const exportTeamPassText = useCallback(
    (teamId: TeamId) => {
      if (!project) return null;
      const doc = createTeamPass(project, teamId);
      return doc ? serializeDocument(doc) : null;
    },
    [project],
  );

  const importProjectDocument = useCallback((doc: ProjectDocument) => {
    setProject(doc);
    setLoadError(null);
    setHistoryPast([]);
    setHistoryFuture([]);
    setPreviousRoute(null);
    if (doc.event.checkpoints[0]) setRouteCheckpointId(doc.event.checkpoints[0].id);
    if (doc.event.destinations[0]) setRouteDestinationId(doc.event.destinations[0].id);
    setCompilePulse((k) => k + 1);
    setRoutePulse((k) => k + 1);
    setStatusMessage(`Imported "${doc.event.name}"`);
  }, []);

  const resetDemo = useCallback(async () => {
    const fresh = loadInitialDemo();
    if (!fresh) return;
    await service.projects.remove(fresh.event.id);
    setProject(fresh);
    setLoadError(null);
    setHistoryPast([]);
    setHistoryFuture([]);
    setPreviousRoute(null);
    const cp = fresh.event.checkpoints.find((c) => c.id === 'cp-registration') ?? fresh.event.checkpoints[0];
    const dst = fresh.event.destinations.find((d) => d.id === 'dest-hack-arena') ?? fresh.event.destinations[0];
    if (cp) setRouteCheckpointId(cp.id);
    if (dst) setRouteDestinationId(dst.id);
    setRouteProfile('standard');
    setCompilePulse((k) => k + 1);
    setRoutePulse((k) => k + 1);
    setStatusMessage('Reset to fresh KINETICA 2027 demonstration');
  }, [service]);

  return {
    project,
    loadError,
    setLoadError,
    capabilities: service.capabilities,
    model,
    buildIssues: built && !built.ok ? built.issues : [],
    projectIssues,
    signageSpec,
    coverage,
    disruption,
    compilerVersionMismatch,
    activeRoute,
    previousRoute,
    routeCheckpointId,
    routeDestinationId,
    routeProfile,
    setRouteCheckpointId,
    setRouteDestinationId,
    setRouteProfile,
    statusMessage,
    compilePulse,
    routePulse,
    triggerCompile: () => {
      setCompilePulse((k) => k + 1);
      setStatusMessage(
        signageSpec
          ? `Compiled ${signageSpec.faces.length} sign face${signageSpec.faces.length === 1 ? '' : 's'} (v${COMPILER_VERSION})`
          : 'Fix validation errors before compiling',
      );
    },
    replayRoute: () => setRoutePulse((k) => k + 1),
    canUndo: historyPast.length > 0,
    canRedo: historyFuture.length > 0,
    undo,
    redo,
    saveLocal,
    publishLocal,
    applyChanges,
    toggleEdgeClosure,
    recordInstalledSnapshot,
    addNode,
    moveNode,
    updateNode,
    deleteNode,
    addEdge,
    updateEdge,
    deleteEdge,
    upsertDestination,
    upsertActivity,
    addOverride,
    removeFaceSuppression,
    removeOverrideAt,
    updateTeamWorkspace,
    updateTeamMeetingPoint,
    exportProjectText,
    exportEventText,
    exportTeamPassText,
    importProjectDocument,
    resetDemo,
  };
}
