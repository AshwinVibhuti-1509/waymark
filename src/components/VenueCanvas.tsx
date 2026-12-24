import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Approach,
  Checkpoint,
  Destination,
  DiagramPoint,
  EdgeId,
  EventConfig,
  FloorId,
  NavigationEdge,
  NavigationNode,
  NodeId,
  RouteFound,
  RouteResult,
  SignDifference,
  SignFace,
  SignFaceId,
  SignageSpecification,
  Team,
  VisitorWalk,
} from '../contracts';
import { changesLevel, signFaceId, type VenueModel } from '../core';
import { edgePolyline, polylineLength, polylineMidpoint } from './format';

export type StudioTool = 'select' | 'pan' | 'node' | 'edge' | 'close' | 'sign' | 'route';

export interface LayerState {
  readonly spaces: boolean;
  readonly graph: boolean;
  readonly signs: boolean;
  readonly coverage: boolean;
  readonly stepFree: boolean;
  readonly teams: boolean;
  readonly grid: boolean;
}

export type SelectionTarget =
  | { readonly kind: 'none' }
  | { readonly kind: 'node'; readonly id: NodeId }
  | { readonly kind: 'edge'; readonly id: EdgeId }
  | { readonly kind: 'sign'; readonly id: SignFaceId }
  | { readonly kind: 'missing-sign'; readonly nodeId: NodeId; readonly approach: Approach };

export interface VisitorPositionOverlay {
  readonly point: DiagramPoint;
  readonly accuracyMetres?: number | null;
  readonly pixelsPerMetre?: number | null;
  readonly heading?: number | null;
  readonly status?: 'on-route' | 'arriving' | 'arrived' | 'uncertain' | 'off-route' | 'matched';
  readonly label?: string;
}

interface VenueCanvasProps {
  readonly event: EventConfig;
  readonly model: VenueModel;
  readonly activeFloorIds: readonly FloorId[];
  readonly activeViewLabel: string;
  readonly floorAnimDir: 'up' | 'down' | null;
  readonly layers: LayerState;
  readonly tool: StudioTool;
  readonly selection: SelectionTarget;
  readonly signageSpec: SignageSpecification | null;
  readonly diffByFace?: ReadonlyMap<SignFaceId, SignDifference>;
  readonly suppressedFaces: readonly { readonly nodeId: NodeId; readonly approach: Approach }[];
  readonly activeRoute: RouteResult | null;
  readonly previousRoute?: RouteResult | null;
  readonly alternativeRoutes?: readonly RouteFound[];
  readonly selectedRouteIndex?: number;
  readonly onSelectAlternative?: (index: number) => void;
  readonly visitorPosition?: VisitorPositionOverlay | null;
  readonly headingUp?: boolean;
  readonly followVisitor?: boolean;
  readonly onFollowCancel?: () => void;
  readonly scaleMetresPerUnit?: number | null;
  readonly showCompass?: boolean;
  readonly routePulse: number;
  readonly compilePulse: number;
  readonly teams?: readonly Team[];
  readonly activeWalk?: VisitorWalk | null;
  readonly walkStepIndex?: number;
  readonly interactive?: boolean;
  readonly compact?: boolean;
  readonly onSelect: (target: SelectionTarget) => void;
  readonly onFloorSelect?: (floorId: FloorId) => void;
  readonly onAddNode?: (floorId: FloorId, x: number, y: number) => void;
  readonly onMoveNode?: (nodeId: NodeId, x: number, y: number, recordUndo: boolean) => void;
  readonly onAddEdge?: (from: NodeId, to: NodeId) => void;
  readonly onToggleClosure?: (edgeId: EdgeId) => void;
  readonly onSuppressFace?: (nodeId: NodeId, approach: Approach) => void;
  readonly onSetRouteDest?: (destId: Destination['id']) => void;
}

interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function computeVenueBounds(event: EventConfig): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expand = (p: DiagramPoint) => {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  };
  for (const b of event.venue.buildings) {
    if (b.footprint) b.footprint.forEach(expand);
  }
  for (const s of event.venue.spaces) s.outline.forEach(expand);
  for (const n of event.venue.nodes) expand(n.position);
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 1200, h: 760 };
  const padX = 56;
  const padY = 56;
  return {
    x: Math.floor(minX - padX),
    y: Math.floor(minY - padY),
    w: Math.max(320, Math.ceil(maxX - minX + padX * 2)),
    h: Math.max(240, Math.ceil(maxY - minY + padY * 2)),
  };
}

function polygonCenter(pts: readonly DiagramPoint[]): DiagramPoint {
  if (pts.length === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

function pointsToSvg(pts: readonly DiagramPoint[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
}

function buildPolylinePath(pts: readonly DiagramPoint[]): string {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function failureNodeOf(walk: VisitorWalk): NodeId | null {
  if (walk.outcome.status !== 'failed') return null;
  const f = walk.outcome.failure;
  switch (f.code) {
    case 'missing-direction':
    case 'conflicting-directions':
    case 'blocked':
    case 'dead-end':
      return f.nodeId;
    case 'loop':
      return f.cycleNodeIds[0] ?? walk.steps.at(-1)?.nodeId ?? null;
    case 'destination-disabled':
    case 'unknown-checkpoint':
    case 'unknown-destination':
      return walk.steps.at(-1)?.nodeId ?? null;
  }
}

export function VenueCanvas({
  event,
  model,
  activeFloorIds,
  activeViewLabel,
  floorAnimDir,
  layers,
  tool,
  selection,
  signageSpec,
  diffByFace,
  suppressedFaces,
  activeRoute,
  previousRoute,
  alternativeRoutes = [],
  selectedRouteIndex = 0,
  onSelectAlternative,
  visitorPosition = null,
  headingUp = false,
  followVisitor = false,
  onFollowCancel,
  scaleMetresPerUnit = null,
  showCompass = false,
  routePulse,
  compilePulse,
  teams = [],
  activeWalk,
  walkStepIndex = 0,
  interactive = true,
  compact = false,
  onSelect,
  onFloorSelect,
  onAddNode,
  onMoveNode,
  onAddEdge,
  onToggleClosure,
  onSuppressFace,
  onSetRouteDest,
}: VenueCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const baseBounds = useMemo(() => computeVenueBounds(event), [event]);
  const [view, setView] = useState<Bounds>(baseBounds);
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef<{ clientX: number; clientY: number; viewX: number; viewY: number } | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<NodeId | null>(null);
  const [edgeDraftFrom, setEdgeDraftFrom] = useState<NodeId | null>(null);
  const [pointerSvg, setPointerSvg] = useState<DiagramPoint>({ x: 0, y: 0 });
  const [hoverInfo, setHoverInfo] = useState<{ label: string; sub: string; x: number; y: number } | null>(null);

  useEffect(() => {
    setView(baseBounds);
  }, [baseBounds.x, baseBounds.y, baseBounds.w, baseBounds.h]);

  useEffect(() => {
    if (!followVisitor || !visitorPosition) return;
    setView((prev) => ({
      ...prev,
      x: visitorPosition.point.x - prev.w / 2,
      y: visitorPosition.point.y - prev.h / 2,
    }));
  }, [followVisitor, visitorPosition?.point.x, visitorPosition?.point.y]);

  useEffect(() => {
    if (tool !== 'edge') setEdgeDraftFrom(null);
  }, [tool]);

  const floorIdSet = useMemo(() => new Set<FloorId>(activeFloorIds), [activeFloorIds]);

  const clientToSvg = useCallback(
    (clientX: number, clientY: number): DiagramPoint => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
      const scale = Math.min(rect.width / view.w, rect.height / view.h);
      const offsetX = (rect.width - view.w * scale) / 2;
      const offsetY = (rect.height - view.h * scale) / 2;
      return {
        x: view.x + (clientX - rect.left - offsetX) / scale,
        y: view.y + (clientY - rect.top - offsetY) / scale,
      };
    },
    [view],
  );

  const zoomAt = useCallback((factor: number, center?: DiagramPoint) => {
    setView((prev) => {
      const minW = Math.max(180, baseBounds.w * 0.22);
      const maxW = baseBounds.w * 2.2;
      const nextW = Math.max(minW, Math.min(maxW, prev.w * factor));
      const ratio = nextW / prev.w;
      const nextH = prev.h * ratio;
      const cx = center ? center.x : prev.x + prev.w / 2;
      const cy = center ? center.y : prev.y + prev.h / 2;
      return {
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
        w: nextW,
        h: nextH,
      };
    });
  }, [baseBounds.w]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      if (!interactive) return;
      e.preventDefault();
      zoomAt(e.deltaY > 0 ? 1.12 : 0.89, clientToSvg(e.clientX, e.clientY));
    },
    [clientToSvg, interactive, zoomAt],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!interactive) return;
      const target = e.target as Element;
      const onBg = target.getAttribute('data-canvas-bg') === 'true';

      if (tool === 'pan' || e.button === 1 || (tool === 'select' && onBg)) {
        setIsPanning(true);
        panOriginRef.current = { clientX: e.clientX, clientY: e.clientY, viewX: view.x, viewY: view.y };
        e.currentTarget.setPointerCapture(e.pointerId);
        onFollowCancel?.();
        if (onBg && tool === 'select') onSelect({ kind: 'none' });
        return;
      }

      if (tool === 'node' && onBg && onAddNode && activeFloorIds[0]) {
        const pt = clientToSvg(e.clientX, e.clientY);
        onAddNode(activeFloorIds[0], Math.round(pt.x / 10) * 10, Math.round(pt.y / 10) * 10);
      }
    },
    [activeFloorIds, clientToSvg, interactive, onAddNode, onFollowCancel, onSelect, tool, view],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const pt = clientToSvg(e.clientX, e.clientY);
      setPointerSvg(pt);
      if (draggingNodeId && onMoveNode) {
        onMoveNode(draggingNodeId, Math.round(pt.x / 5) * 5, Math.round(pt.y / 5) * 5, false);
        return;
      }
      if (isPanning && panOriginRef.current && svgRef.current) {
        const rect = svgRef.current.getBoundingClientRect();
        const scale = Math.min(rect.width / view.w, rect.height / view.h);
        const dx = (e.clientX - panOriginRef.current.clientX) / scale;
        const dy = (e.clientY - panOriginRef.current.clientY) / scale;
        setView((prev) => ({
          ...prev,
          x: panOriginRef.current!.viewX - dx,
          y: panOriginRef.current!.viewY - dy,
        }));
      }
    },
    [clientToSvg, draggingNodeId, isPanning, onMoveNode, view.h, view.w],
  );

  const handlePointerUp = useCallback(() => {
    if (draggingNodeId && onMoveNode) {
      const node = model.nodes.get(draggingNodeId);
      if (node) onMoveNode(draggingNodeId, node.position.x, node.position.y, true);
    }
    setDraggingNodeId(null);
    setIsPanning(false);
    panOriginRef.current = null;
  }, [draggingNodeId, model.nodes, onMoveNode]);

  const floorSpaces = useMemo(
    () => event.venue.spaces.filter((s) => floorIdSet.has(s.floorId)),
    [event.venue.spaces, floorIdSet],
  );
  const floorNodes = useMemo(
    () => event.venue.nodes.filter((n) => floorIdSet.has(n.floorId)),
    [event.venue.nodes, floorIdSet],
  );
  const floorNodeIdSet = useMemo(() => new Set(floorNodes.map((n) => n.id)), [floorNodes]);
  const floorEdges = useMemo(
    () => event.venue.edges.filter((e) => floorNodeIdSet.has(e.from) && floorNodeIdSet.has(e.to)),
    [event.venue.edges, floorNodeIdSet],
  );

  // Portals leaving active floor set (either vertical level changes OR off-screen same-level wings)
  const portalEdgesByNode = useMemo(() => {
    const map = new Map<NodeId, { edge: NavigationEdge; targetFloorId: FloorId; label: string; change: 'up' | 'down' | 'across' }[]>();
    for (const e of event.venue.edges) {
      const fromN = model.nodes.get(e.from);
      const toN = model.nodes.get(e.to);
      if (!fromN || !toN) continue;
      const fromIn = floorNodeIdSet.has(fromN.id);
      const toIn = floorNodeIdSet.has(toN.id);
      if (fromIn === toIn) continue;

      const here = fromIn ? fromN : toN;
      const there = fromIn ? toN : fromN;
      const hereF = model.floors.get(here.floorId);
      const thereF = model.floors.get(there.floorId);
      if (!hereF || !thereF) continue;
      const isVertical = changesLevel(model, e);
      const change: 'up' | 'down' | 'across' = isVertical
        ? thereF.level > hereF.level
          ? 'up'
          : 'down'
        : 'across';
      const label = isVertical ? `${change === 'up' ? '↑' : '↓'}L${thereF.level}` : '→';
      const list = map.get(here.id) ?? [];
      list.push({ edge: e, targetFloorId: thereF.id, label, change });
      map.set(here.id, list);
    }
    return map;
  }, [event.venue.edges, floorNodeIdSet, model]);

  const destByNode = useMemo(() => {
    const map = new Map<NodeId, Destination[]>();
    for (const d of event.destinations) {
      const list = map.get(d.nodeId) ?? [];
      list.push(d);
      map.set(d.nodeId, list);
    }
    return map;
  }, [event.destinations]);

  const cpByNode = useMemo(() => {
    const map = new Map<NodeId, Checkpoint>();
    for (const cp of event.checkpoints) map.set(cp.nodeId, cp);
    return map;
  }, [event.checkpoints]);

  const computeRouteSegments = useCallback(
    (route: RouteResult | null | undefined) => {
      if (!route || route.status !== 'found') return [];
      const segments: { d: string; length: number; edgeId: EdgeId }[] = [];
      let currentPts: DiagramPoint[] = [];
      let lastEdge: EdgeId | null = null;
      for (let i = 0; i < route.edgeIds.length; i += 1) {
        const eid = route.edgeIds[i]!;
        const fromId = route.nodeIds[i]!;
        const toId = route.nodeIds[i + 1]!;
        const edge = model.edges.get(eid);
        const fromN = model.nodes.get(fromId);
        const toN = model.nodes.get(toId);
        if (!edge || !fromN || !toN) continue;
        if (floorIdSet.has(fromN.floorId) && floorIdSet.has(toN.floorId)) {
          const pts = [...edgePolyline(edge, model.nodes.get(edge.from)!, model.nodes.get(edge.to)!)];
          if (fromId !== edge.from) pts.reverse();
          currentPts = currentPts.length === 0 ? pts : [...currentPts, ...pts.slice(1)];
          lastEdge = eid;
        } else {
          if (currentPts.length >= 2 && lastEdge) {
            segments.push({ d: buildPolylinePath(currentPts), length: polylineLength(currentPts), edgeId: lastEdge });
          }
          currentPts = [];
          lastEdge = null;
        }
      }
      if (currentPts.length >= 2 && lastEdge) {
        segments.push({ d: buildPolylinePath(currentPts), length: polylineLength(currentPts), edgeId: lastEdge });
      }
      return segments;
    },
    [floorIdSet, model],
  );

  const activeRouteSegments = useMemo(() => computeRouteSegments(activeRoute), [activeRoute, computeRouteSegments]);
  const prevRouteSegments = useMemo(() => computeRouteSegments(previousRoute), [previousRoute, computeRouteSegments]);
  const altRouteRender = useMemo(() => {
    if (alternativeRoutes.length <= 1) return [];
    const activeEdges = new Set<EdgeId>(activeRoute && activeRoute.status === 'found' ? activeRoute.edgeIds : []);
    return alternativeRoutes
      .map((alt, index) => {
        if (index === selectedRouteIndex) return null;
        const segments = computeRouteSegments(alt);
        if (segments.length === 0) return null;
        let labelPt: DiagramPoint | null = null;
        for (let i = 0; i < alt.edgeIds.length; i += 1) {
          const eid = alt.edgeIds[i]!;
          if (activeEdges.has(eid)) continue;
          const edge = model.edges.get(eid);
          const fromN = model.nodes.get(alt.nodeIds[i]!);
          const toN = model.nodes.get(alt.nodeIds[i + 1]!);
          if (!edge || !fromN || !toN) continue;
          if (!floorIdSet.has(fromN.floorId) || !floorIdSet.has(toN.floorId)) continue;
          labelPt = polylineMidpoint(edgePolyline(edge, model.nodes.get(edge.from)!, model.nodes.get(edge.to)!)).point;
          break;
        }
        return { index, label: index === 0 ? 'BEST' : `ALT ${index + 1}`, segments, labelPt };
      })
      .filter((item): item is { index: number; label: string; segments: { d: string; length: number; edgeId: EdgeId }[]; labelPt: DiagramPoint | null } => item !== null);
  }, [activeRoute, alternativeRoutes, computeRouteSegments, floorIdSet, model, selectedRouteIndex]);

  const mapRotation =
    headingUp && visitorPosition && typeof visitorPosition.heading === 'number' && Number.isFinite(visitorPosition.heading)
      ? -visitorPosition.heading
      : 0;
  const rotOrigin = visitorPosition?.point ?? { x: view.x + view.w / 2, y: view.y + view.h / 2 };

  const scaleBar = useMemo(() => {
    if (!scaleMetresPerUnit || !Number.isFinite(scaleMetresPerUnit) || scaleMetresPerUnit <= 0) return null;
    const targetUnits = view.w * 0.16;
    const rawMetres = targetUnits * scaleMetresPerUnit;
    const niceSteps = [5, 10, 20, 25, 50, 100, 200, 500];
    const metres = niceSteps.find((s) => s >= rawMetres * 0.6) ?? Math.round(rawMetres / 10) * 10;
    const units = metres / scaleMetresPerUnit;
    return { metres, units };
  }, [scaleMetresPerUnit, view.w]);

  const routeOriginNodeId = (() => {
    if (!activeRoute || activeRoute.status === 'failed') return null;
    const { origin } = activeRoute.query;
    if (origin.kind === 'checkpoint') return model.checkpoints.get(origin.checkpointId)?.nodeId ?? null;
    return origin.nodeId;
  })();

  const routeDestNodeId =
    activeRoute && activeRoute.status !== 'failed'
      ? model.destinations.get(activeRoute.query.destinationId)?.nodeId ?? null
      : null;

  const nextPortalJump = useMemo(() => {
    if (!activeRoute || activeRoute.status !== 'found') return null;
    for (let i = 0; i < activeRoute.edgeIds.length; i += 1) {
      const fromN = model.nodes.get(activeRoute.nodeIds[i]!);
      const toN = model.nodes.get(activeRoute.nodeIds[i + 1]!);
      if (!fromN || !toN) continue;
      if (floorIdSet.has(fromN.floorId) && !floorIdSet.has(toN.floorId)) {
        const tf = model.floors.get(toN.floorId);
        const edge = model.edges.get(activeRoute.edgeIds[i]!);
        if (tf) return { floorId: tf.id, label: tf.label, via: edge?.kind ?? 'passage' };
      }
    }
    return null;
  }, [activeRoute, floorIdSet, model]);

  const signMarkers = useMemo(() => {
    const computePos = (nodeId: NodeId, approach: Approach): DiagramPoint | null => {
      const node = model.nodes.get(nodeId);
      if (!node || !floorIdSet.has(node.floorId)) return null;
      if (approach.kind === 'edge') {
        const edge = model.edges.get(approach.edgeId);
        if (edge) {
          const edgeFrom = model.nodes.get(edge.from);
          const edgeTo = model.nodes.get(edge.to);
          const otherId = edge.from === nodeId ? edge.to : edge.from;
          const other = model.nodes.get(otherId);
          if (edgeFrom && edgeTo && other && floorIdSet.has(other.floorId)) {
            const pts = edgePolyline(edge, edgeFrom, edgeTo);
            const prevPt = edge.from === nodeId ? pts[1] : pts[pts.length - 2];
            if (prevPt) {
              const dx = prevPt.x - node.position.x;
              const dy = prevPt.y - node.position.y;
              const len = Math.hypot(dx, dy) || 1;
              return {
                x: node.position.x + (dx / len) * 24 - (dy / len) * 14,
                y: node.position.y + (dy / len) * 24 + (dx / len) * 14,
              };
            }
          }
        }
      }
      return { x: node.position.x + 21, y: node.position.y - 19 };
    };

    const items: { face: SignFace; pos: DiagramPoint; status: 'valid' | 'modified' | 'required' | 'obsolete' | 'conflict' }[] = [];
    const conflictIds = new Set(signageSpec?.conflicts.map((c) => c.faceId) ?? []);
    if (signageSpec) {
      for (const face of signageSpec.faces) {
        const pos = computePos(face.nodeId, face.approach);
        if (!pos) continue;
        let status: 'valid' | 'modified' | 'required' | 'obsolete' | 'conflict' = 'valid';
        if (conflictIds.has(face.id)) status = 'conflict';
        else {
          const diff = diffByFace?.get(face.id);
          if (diff?.status === 'modified') status = 'modified';
          else if (diff?.status === 'required') status = 'required';
        }
        items.push({ face, pos, status });
      }
    }
    if (diffByFace) {
      for (const diff of diffByFace.values()) {
        if (diff.status !== 'obsolete') continue;
        const pos = computePos(diff.before.nodeId, diff.before.approach);
        if (pos) items.push({ face: diff.before, pos, status: 'obsolete' });
      }
    }
    return { items, computePos };
  }, [diffByFace, floorIdSet, model, signageSpec]);

  const teamBadges = useMemo(() => {
    const out: { nodeId: NodeId; label: string; kind: 'workspace' | 'meeting' }[] = [];
    for (const t of teams) {
      if (t.workspaceId) {
        const d = model.destinations.get(t.workspaceId);
        if (d && floorNodeIdSet.has(d.nodeId)) {
          out.push({ nodeId: d.nodeId, label: t.name, kind: 'workspace' });
        }
      }
      if (t.meetingPoint) {
        const d = model.destinations.get(t.meetingPoint.destinationId);
        if (d && floorNodeIdSet.has(d.nodeId)) {
          out.push({ nodeId: d.nodeId, label: `MEET · ${t.name}`, kind: 'meeting' });
        }
      }
    }
    return out;
  }, [floorNodeIdSet, model.destinations, teams]);

  const walkRender = useMemo(() => {
    if (!activeWalk) return null;
    const clampedIdx = Math.max(0, Math.min(activeWalk.steps.length, walkStepIndex));
    const currentNodeId =
      clampedIdx < activeWalk.steps.length
        ? activeWalk.steps[clampedIdx]!.nodeId
        : activeWalk.outcome.status === 'failed'
          ? failureNodeOf(activeWalk)
          : model.destinations.get(activeWalk.destinationId)?.nodeId ?? null;
    const currentNode = currentNodeId ? model.nodes.get(currentNodeId) ?? null : null;
    const isAtFailure = activeWalk.outcome.status === 'failed' && clampedIdx >= activeWalk.steps.length;

    const walkedPts: DiagramPoint[] = [];
    for (let i = 0; i < Math.min(clampedIdx, activeWalk.steps.length); i += 1) {
      const s = activeWalk.steps[i]!;
      const edge = model.edges.get(s.edgeId);
      const a = model.nodes.get(s.nodeId);
      if (!edge || !a || !floorIdSet.has(a.floorId)) continue;
      const bId = edge.from === s.nodeId ? edge.to : edge.from;
      const b = model.nodes.get(bId);
      if (!b || !floorIdSet.has(b.floorId)) continue;
      const pts = [...edgePolyline(edge, model.nodes.get(edge.from)!, model.nodes.get(edge.to)!)];
      if (s.nodeId !== edge.from) pts.reverse();
      walkedPts.push(...(walkedPts.length === 0 ? pts : pts.slice(1)));
    }

    const cycleIds =
      isAtFailure && activeWalk.outcome.status === 'failed' && activeWalk.outcome.failure.code === 'loop'
        ? activeWalk.outcome.failure.cycleNodeIds
        : [];

    return {
      node: currentNode && floorIdSet.has(currentNode.floorId) ? currentNode : null,
      isAtFailure,
      failureCode: activeWalk.outcome.status === 'failed' ? activeWalk.outcome.failure.code : null,
      walkedPath: walkedPts.length >= 2 ? buildPolylinePath(walkedPts) : null,
      signFaceId: clampedIdx < activeWalk.steps.length ? activeWalk.steps[clampedIdx]!.signFaceId : null,
      cycleNodes: cycleIds.map((id) => model.nodes.get(id)).filter((n): n is NavigationNode => Boolean(n && floorIdSet.has(n.floorId))),
    };
  }, [activeWalk, floorIdSet, model, walkStepIndex]);

  const zoomPct = Math.round((baseBounds.w / view.w) * 100);
  const animClass = floorAnimDir === 'up' ? 'floor-anim-up' : floorAnimDir === 'down' ? 'floor-anim-down' : undefined;

  const sheetX = baseBounds.x + 16;
  const sheetY = baseBounds.y + 16;
  const sheetW = baseBounds.w - 32;
  const sheetH = baseBounds.h - 32;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <svg
        ref={svgRef}
        className="canvas-svg"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        data-tool={tool}
        data-panning={isPanning}
        role="img"
        aria-label={`Architectural map of ${event.venue.name}, ${activeViewLabel}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          handlePointerUp();
          setHoverInfo(null);
        }}
      >
        <defs>
          <pattern id="pat-plaza" width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#F0ECE1" />
            <circle cx="3" cy="3" r="0.9" fill="#BEB6A6" />
            <circle cx="10" cy="10" r="0.9" fill="#BEB6A6" />
          </pattern>
          <pattern id="pat-restricted" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="10" height="10" fill="#E3DDD0" />
            <line x1="0" y1="0" x2="0" y2="10" stroke="#B6AE9E" strokeWidth="2.4" />
          </pattern>
          <pattern id="pat-columns" width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx="20" cy="20" r="1.2" fill="#CFC8B8" />
          </pattern>
          <pattern id="pat-closure" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#B83C29" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#FFFFFF" strokeWidth="2.5" />
          </pattern>
        </defs>

        <rect x={baseBounds.x - 400} y={baseBounds.y - 400} width={baseBounds.w + 800} height={baseBounds.h + 800} fill="#E8E2D5" data-canvas-bg="true" />
        <rect x={sheetX} y={sheetY} width={sheetW} height={sheetH} fill="#F7F4EC" stroke="#24231F" strokeWidth="1.2" data-canvas-bg="true" />

        {layers.grid && (
          <g pointerEvents="none" opacity="0.72">
            {Array.from({ length: Math.ceil(sheetW / 120) }).map((_, i) => {
              const gx = sheetX + 60 + i * 120;
              if (gx >= sheetX + sheetW) return null;
              return <line key={`gx-${gx}`} x1={gx} y1={sheetY} x2={gx} y2={sheetY + sheetH} stroke="#DFD9CB" strokeWidth="0.7" />;
            })}
            {Array.from({ length: Math.ceil(sheetH / 120) }).map((_, i) => {
              const gy = sheetY + 60 + i * 120;
              if (gy >= sheetY + sheetH) return null;
              return <line key={`gy-${gy}`} x1={sheetX} y1={gy} x2={sheetX + sheetW} y2={gy} stroke="#DFD9CB" strokeWidth="0.7" />;
            })}
          </g>
        )}

        <g stroke="#24231F" strokeWidth="1" pointerEvents="none">
          <path
            d={`M${sheetX - 8} ${sheetY + 8}h12M${sheetX} ${sheetY - 8}v12M${sheetX + sheetW - 4} ${sheetY + 8}h12M${sheetX + sheetW} ${sheetY - 8}v12M${sheetX - 8} ${sheetY + sheetH - 8}h12M${sheetX} ${sheetY + sheetH - 4}v12M${sheetX + sheetW - 4} ${sheetY + sheetH - 8}h12M${sheetX + sheetW} ${sheetY + sheetH - 4}v12`}
          />
        </g>

        <g transform={mapRotation !== 0 ? `rotate(${mapRotation} ${rotOrigin.x} ${rotOrigin.y})` : undefined}>
        <g key={activeFloorIds.join(',')} className={animClass}>
          {/* Building footprints */}
          {event.venue.buildings.map((b) => {
            if (!b.footprint || b.footprint.length < 3) return null;
            return (
              <g key={`fp-${b.id}`} pointerEvents="none">
                <polygon points={pointsToSvg(b.footprint)} fill="none" stroke="#B8B0A0" strokeWidth="1.2" strokeDasharray="6 4" />
                <text
                  x={b.footprint[0]!.x + 6}
                  y={b.footprint[0]!.y - 8}
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="700"
                  letterSpacing="0.06em"
                  fill="#5F5A50"
                >
                  {b.name.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Architectural Spaces */}
          {layers.spaces &&
            floorSpaces.map((sp) => {
              const fill =
                sp.kind === 'room'
                  ? '#FFFFFF'
                  : sp.kind === 'hall'
                    ? '#FAF8F3'
                    : sp.kind === 'corridor'
                      ? '#EAE4D6'
                      : sp.kind === 'open-area'
                        ? 'url(#pat-plaza)'
                        : 'url(#pat-restricted)';
              const stroke = sp.kind === 'open-area' ? '#8E887B' : '#24231F';
              const strokeWidth = sp.kind === 'hall' ? 2 : sp.kind === 'corridor' ? 1 : 1.4;
              const center = polygonCenter(sp.outline);
              const topY = Math.min(...sp.outline.map((p) => p.y));
              return (
                <g key={sp.id} pointerEvents="none">
                  <polygon
                    points={pointsToSvg(sp.outline)}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeDasharray={sp.kind === 'open-area' ? '5 4' : undefined}
                  />
                  {sp.kind === 'hall' && <polygon points={pointsToSvg(sp.outline)} fill="url(#pat-columns)" />}
                  <text
                    x={center.x}
                    y={topY + 18}
                    textAnchor="middle"
                    fontSize={sp.kind === 'corridor' ? 8.5 : 10}
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontWeight="600"
                    letterSpacing="0.07em"
                    fill="#46433C"
                    paintOrder="stroke"
                    stroke="#FFFFFF"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                  >
                    {sp.name.toUpperCase()}
                  </text>
                </g>
              );
            })}

          {/* Edges */}
          {layers.graph &&
            floorEdges.map((edge) => {
              const fromN = model.nodes.get(edge.from);
              const toN = model.nodes.get(edge.to);
              if (!fromN || !toN) return null;
              const pts = edgePolyline(edge, fromN, toN);
              const d = buildPolylinePath(pts);
              const mid = polylineMidpoint(pts);
              const isSelected = selection.kind === 'edge' && selection.id === edge.id;
              const isClosed = edge.availability.status === 'closed';
              const isUnknownSF = edge.stepFree.status === 'unknown';
              const isConfirmedSF = edge.stepFree.status === 'confirmed';

              let strokeColor = '#8E887B';
              let dash: string | undefined;
              if (isClosed) {
                strokeColor = '#B83C29';
                dash = '8 5';
              } else if (layers.stepFree) {
                if (isConfirmedSF) strokeColor = '#295944';
                else if (isUnknownSF) {
                  strokeColor = '#8A560C';
                  dash = '5 4';
                } else {
                  strokeColor = '#B4AB9A';
                  dash = '2 4';
                }
              } else if (isUnknownSF) {
                strokeColor = '#8A560C';
                dash = '5 4';
              }
              if (isSelected) strokeColor = '#24231F';

              return (
                <g
                  key={edge.id}
                  data-testid={`map-edge-${edge.id}`}
                  data-status={edge.availability.status}
                  style={{ cursor: interactive ? 'pointer' : 'default' }}
                  onClick={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    if (tool === 'close' && onToggleClosure) onToggleClosure(edge.id);
                    else onSelect({ kind: 'edge', id: edge.id });
                  }}
                  onMouseEnter={() =>
                    setHoverInfo({
                      label: edge.landmark ?? `${edge.kind} · ${edge.id}`,
                      sub: `${edge.availability.status.toUpperCase()} · SF: ${edge.stepFree.status.toUpperCase()} · cost ${edge.cost}`,
                      x: mid.point.x,
                      y: mid.point.y - 26,
                    })
                  }
                  onMouseLeave={() => setHoverInfo(null)}
                >
                  <path d={d} fill="none" stroke="transparent" strokeWidth="18" />
                  <path d={d} fill="none" stroke="#F7F4EC" strokeWidth={isSelected ? 9 : 6.5} strokeLinecap="square" strokeLinejoin="round" />
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 4 : isClosed ? 3.4 : 2.3}
                    strokeDasharray={dash}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {edge.direction === 'forward' && mid.heading !== null && (
                    <g transform={`translate(${mid.point.x}, ${mid.point.y}) rotate(${mid.heading})`}>
                      <path d="M -5 4 L 0 -5 L 5 4" fill="none" stroke={strokeColor} strokeWidth="2.1" />
                    </g>
                  )}
                  {isClosed && (
                    <g transform={`translate(${mid.point.x}, ${mid.point.y})`}>
                      <rect x="-26" y="-10" width="52" height="20" fill="url(#pat-closure)" stroke="#B83C29" strokeWidth="1.5" />
                      <rect x="-21" y="-7" width="42" height="14" fill="#FFFFFF" />
                      <text x="0" y="3.2" textAnchor="middle" fontSize="8" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#B83C29">
                        CLOSED
                      </text>
                    </g>
                  )}
                  {!isClosed && isUnknownSF && !compact && (
                    <g transform={`translate(${mid.point.x}, ${mid.point.y})`}>
                      <rect x="-34" y="-19" width="68" height="14" rx="2" fill="#F3E6CE" stroke="#8A560C" strokeWidth="1" />
                      <text x="0" y="-9.5" textAnchor="middle" fontSize="7.5" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#6F4407">
                        ? UNVERIFIED
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

          {/* Previous Route Ghost (before closure reroute) */}
          {prevRouteSegments.map((seg, i) => (
            <path
              key={`prev-${i}-${seg.edgeId}`}
              d={seg.d}
              fill="none"
              stroke="#B83C29"
              strokeOpacity="0.34"
              strokeWidth="4"
              strokeDasharray="6 6"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          ))}

          {/* Subdued Alternative Routes (selectable) */}
          {altRouteRender.map((alt) => (
            <g
              key={`alt-${alt.index}`}
              data-testid={`map-alt-route-${alt.index}`}
              style={{ cursor: onSelectAlternative ? 'pointer' : 'default' }}
              onClick={(e) => {
                if (!onSelectAlternative) return;
                e.stopPropagation();
                onSelectAlternative(alt.index);
              }}
            >
              {alt.segments.map((seg, i) => (
                <g key={`alt-seg-${alt.index}-${i}-${seg.edgeId}`}>
                  <path d={seg.d} fill="none" stroke="transparent" strokeWidth="18" strokeLinecap="round" />
                  <path d={seg.d} fill="none" stroke="#FFFFFF" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.88" />
                  <path
                    d={seg.d}
                    fill="none"
                    stroke="#6B665D"
                    strokeWidth="3.2"
                    strokeDasharray="7 5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              ))}
              {alt.labelPt && (
                <g transform={`translate(${alt.labelPt.x}, ${alt.labelPt.y})${mapRotation !== 0 ? ` rotate(${-mapRotation})` : ''}`}>
                  <rect x="-22" y="-9" width="44" height="17" rx="2" fill="#F9F6F0" stroke="#6B665D" strokeWidth="1.2" />
                  <text x="0" y="2.8" textAnchor="middle" fontSize="7.5" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#46433C">
                    {alt.label}
                  </text>
                </g>
              )}
            </g>
          ))}

          {/* Active Route Trace Ribbon */}
          {activeRouteSegments.map((seg, i) => (
            <g key={`rt-${routePulse}-${i}-${seg.edgeId}`} pointerEvents="none">
              <path d={seg.d} fill="none" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity="0.94" />
              <path
                d={seg.d}
                fill="none"
                stroke="#B83C29"
                strokeWidth="4.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={seg.length + 12}
                className="route-trace-anim"
                style={{ '--trace-len': seg.length + 12 } as React.CSSProperties}
              />
            </g>
          ))}

          {/* Lost Visitor walked trail & loop highlights */}
          {walkRender?.walkedPath && (
            <path d={walkRender.walkedPath} fill="none" stroke="#24231F" strokeWidth="3.5" strokeDasharray="4 4" pointerEvents="none" />
          )}
          {walkRender?.cycleNodes.map((cn) => (
            <circle key={`cyc-${cn.id}`} cx={cn.position.x} cy={cn.position.y} r="18" fill="none" stroke="#B83C29" strokeWidth="2" strokeDasharray="4 3" pointerEvents="none" />
          ))}

          {/* Edge creation preview */}
          {tool === 'edge' && edgeDraftFrom && model.nodes.get(edgeDraftFrom) && (
            <line
              x1={model.nodes.get(edgeDraftFrom)!.position.x}
              y1={model.nodes.get(edgeDraftFrom)!.position.y}
              x2={pointerSvg.x}
              y2={pointerSvg.y}
              stroke="#B83C29"
              strokeWidth="2"
              strokeDasharray="4 4"
              pointerEvents="none"
            />
          )}

          {/* Nodes */}
          {layers.graph &&
            floorNodes.map((node) => {
              const isSelected = selection.kind === 'node' && selection.id === node.id;
              const isOrigin = routeOriginNodeId === node.id;
              const isDest = routeDestNodeId === node.id;
              const isDraft = edgeDraftFrom === node.id;
              const cp = cpByNode.get(node.id);
              const firstDest = destByNode.get(node.id)?.[0];
              const portals = portalEdgesByNode.get(node.id);

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.position.x}, ${node.position.y})`}
                  style={{ cursor: interactive ? 'pointer' : 'default' }}
                  onPointerDown={(e) => {
                    if (!interactive) return;
                    if (tool === 'select' && onMoveNode) {
                      e.stopPropagation();
                      setDraggingNodeId(node.id);
                    }
                  }}
                  onClick={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    if (tool === 'edge' && onAddEdge) {
                      if (!edgeDraftFrom) setEdgeDraftFrom(node.id);
                      else if (edgeDraftFrom !== node.id) {
                        onAddEdge(edgeDraftFrom, node.id);
                        setEdgeDraftFrom(null);
                      } else setEdgeDraftFrom(null);
                      return;
                    }
                    if (tool === 'route' && firstDest && onSetRouteDest) {
                      onSetRouteDest(firstDest.id);
                      return;
                    }
                    onSelect({ kind: 'node', id: node.id });
                  }}
                  onMouseEnter={() =>
                    setHoverInfo({
                      label: firstDest ? firstDest.name : node.name,
                      sub: `${node.kind.toUpperCase()}${cp ? ` · ${cp.id}` : ''}`,
                      x: node.position.x,
                      y: node.position.y - 22,
                    })
                  }
                  onMouseLeave={() => setHoverInfo(null)}
                >
                  {(isSelected || isDraft) && (
                    <g pointerEvents="none">
                      <circle r="16" fill="none" stroke="#B83C29" strokeWidth="1.6" strokeDasharray="3 2" />
                      <path d="M-20 0h7M13 0h7M0-20v7M0 13v7" stroke="#B83C29" strokeWidth="1.4" />
                    </g>
                  )}
                  {isOrigin && <circle r="13" fill="#B83C29" fillOpacity="0.14" stroke="#B83C29" strokeWidth="2" pointerEvents="none" />}
                  {isDest && <circle r="15" fill="none" stroke="#B83C29" strokeWidth="2.4" pointerEvents="none" className="beacon-pulse" />}

                  {node.kind === 'landing' ? (
                    <>
                      <rect x="-8" y="-8" width="16" height="16" fill="#FFFFFF" stroke="#24231F" strokeWidth="1.9" />
                      {node.id.includes('lift') ? (
                        <path d="M-3 3V-3M-5-1l2-2 2 2M3-3v6M1 1l2 2 2-2" fill="none" stroke="#24231F" strokeWidth="1.4" />
                      ) : (
                        <path d="M-5 4h3V1h3v-3h3v-2" fill="none" stroke="#24231F" strokeWidth="1.5" />
                      )}
                    </>
                  ) : node.kind === 'entrance' ? (
                    <rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" fill={isOrigin ? '#B83C29' : '#24231F'} stroke="#FFFFFF" strokeWidth="1.6" />
                  ) : node.kind === 'room' ? (
                    <rect x="-6.5" y="-6.5" width="13" height="13" fill={isDest ? '#B83C29' : '#24231F'} stroke="#FFFFFF" strokeWidth="1.6" />
                  ) : (
                    <circle r={node.kind === 'junction' ? 5.5 : 3.5} fill={isOrigin || isDest ? '#B83C29' : '#FFFFFF'} stroke="#24231F" strokeWidth="2" />
                  )}

                  {cp && (
                    <g transform="translate(-18, -19)" pointerEvents="none">
                      <rect width="16" height="12" rx="1" fill="#24231F" />
                      <text x="8" y="8.8" textAnchor="middle" fontSize="6.5" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#FFFFFF">
                        QR
                      </text>
                    </g>
                  )}

                  {portals && portals.length > 0 && (
                    <g
                      transform="translate(11, -18)"
                      style={{ cursor: onFloorSelect ? 'pointer' : 'default' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onFloorSelect?.(portals[0]!.targetFloorId);
                      }}
                    >
                      <rect width="26" height="14" rx="1" fill={portals.some((p) => p.edge.kind === 'lift') ? '#24231F' : '#EAE4D6'} stroke="#24231F" strokeWidth="1" />
                      <text x="13" y="10" textAnchor="middle" fontSize="7.2" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill={portals.some((p) => p.edge.kind === 'lift') ? '#FFFFFF' : '#24231F'}>
                        {portals[0]!.label}
                      </text>
                    </g>
                  )}

                  {firstDest && (
                    <text
                      y={node.kind === 'entrance' ? 21 : 20}
                      transform={mapRotation !== 0 ? `rotate(${-mapRotation} 0 ${node.kind === 'entrance' ? 21 : 20})` : undefined}
                      textAnchor="middle"
                      fontSize="9.2"
                      fontFamily="Helvetica Neue, Helvetica, Arial, sans-serif"
                      fontWeight="700"
                      fill={isDest ? '#B83C29' : '#24231F'}
                      paintOrder="stroke"
                      stroke="#F7F4EC"
                      strokeWidth="3.5"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    >
                      {firstDest.name}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Team workspace & voluntary meeting point badges */}
          {layers.teams &&
            teamBadges.map((tb, i) => {
              const node = model.nodes.get(tb.nodeId);
              if (!node) return null;
              const width = Math.max(66, tb.label.length * 5.2 + 12);
              return (
                <g
                  key={`tb-${tb.kind}-${tb.nodeId}-${i}`}
                  transform={`translate(${node.position.x}, ${node.position.y - 25 - (tb.kind === 'meeting' ? 16 : 0)})`}
                  pointerEvents="none"
                >
                  <rect
                    x={-width / 2}
                    y="-8"
                    width={width}
                    height="15"
                    rx="1"
                    fill={tb.kind === 'meeting' ? '#8D759E' : '#EBE4EF'}
                    stroke="#604870"
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="2.5"
                    textAnchor="middle"
                    fontSize="7"
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="700"
                    fill={tb.kind === 'meeting' ? '#FFFFFF' : '#4E385C'}
                  >
                    {tb.label.toUpperCase()}
                  </text>
                </g>
              );
            })}

          {/* Compiled Sign Face Blades */}
          {layers.signs &&
            signMarkers.items.map(({ face, pos, status }, idx) => {
              const isSelected = selection.kind === 'sign' && selection.id === face.id;
              const isWalkActive = walkRender?.signFaceId === face.id;
              const fill =
                status === 'modified'
                  ? '#8A560C'
                  : status === 'required'
                    ? '#295944'
                    : status === 'obsolete'
                      ? '#E5DFD2'
                      : status === 'conflict'
                        ? '#B83C29'
                        : '#24231F';
              const glyph =
                status === 'modified' ? 'Δ' : status === 'required' ? '+' : status === 'obsolete' ? '×' : status === 'conflict' ? '!' : 'S';
              const delay = Math.min(idx * 20, 380);
              return (
                <g
                  key={`sf-${compilePulse}-${face.id}`}
                  data-testid={`map-sign-${face.id}`}
                  data-status={status}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  className={compilePulse > 0 ? 'sign-appear-anim' : undefined}
                  style={{ animationDelay: `${delay}ms`, cursor: interactive ? 'pointer' : 'default' }}
                  onClick={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    if (tool === 'sign' && onSuppressFace && status !== 'obsolete') onSuppressFace(face.nodeId, face.approach);
                    else onSelect({ kind: 'sign', id: face.id });
                  }}
                  onMouseEnter={() =>
                    setHoverInfo({
                      label: `Sign Face · ${face.directions.reduce((s, d) => s + d.items.length, 0)} dest.`,
                      sub: `${status.toUpperCase()} · ${face.id}`,
                      x: pos.x,
                      y: pos.y - 22,
                    })
                  }
                  onMouseLeave={() => setHoverInfo(null)}
                >
                  {(isSelected || isWalkActive) && <rect x="-12" y="-12" width="24" height="24" rx="2" fill="none" stroke="#B83C29" strokeWidth="2.2" />}
                  <rect
                    x="-7.5"
                    y="-7.5"
                    width="15"
                    height="15"
                    rx="1"
                    fill={fill}
                    stroke={status === 'obsolete' ? '#5F5A50' : '#FFFFFF'}
                    strokeWidth="1.3"
                    strokeDasharray={status === 'obsolete' ? '2 2' : undefined}
                  />
                  <text x="0" y="3.1" textAnchor="middle" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill={status === 'obsolete' ? '#5F5A50' : '#FFFFFF'}>
                    {glyph}
                  </text>
                </g>
              );
            })}

          {/* Suppressed / Missing Sign Beacons */}
          {layers.coverage &&
            suppressedFaces.map((sup) => {
              const pos = signMarkers.computePos(sup.nodeId, sup.approach);
              if (!pos) return null;
              const fId = signFaceId(sup.nodeId, sup.approach);
              const isSelected = selection.kind === 'missing-sign' && signFaceId(selection.nodeId, selection.approach) === fId;
              return (
                <g
                  key={`miss-${fId}`}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  style={{ cursor: interactive ? 'pointer' : 'default' }}
                  onClick={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    onSelect({ kind: 'missing-sign', nodeId: sup.nodeId, approach: sup.approach });
                  }}
                  onMouseEnter={() =>
                    setHoverInfo({
                      label: 'MISSING SIGN FACE',
                      sub: `Suppressed at ${sup.nodeId} — click to restore`,
                      x: pos.x,
                      y: pos.y - 24,
                    })
                  }
                  onMouseLeave={() => setHoverInfo(null)}
                >
                  <circle r="14" fill="none" stroke="#B83C29" strokeWidth="2" className="beacon-pulse" />
                  <rect x="-9" y="-9" width="18" height="18" transform="rotate(45)" fill="#F2DDD8" stroke="#B83C29" strokeWidth={isSelected ? 2.8 : 2} strokeDasharray="3 2" />
                  <text x="0" y="3.5" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#B83C29">
                    ?
                  </text>
                </g>
              );
            })}

          {/* Modeled Visitor Puck (Lost Visitor Test) */}
          {walkRender?.node && (
            <g
              data-testid={walkRender.isAtFailure ? `map-failure-${walkRender.node.id}` : undefined}
              transform={`translate(${walkRender.node.position.x}, ${walkRender.node.position.y})`}
              pointerEvents="none"
            >
              {walkRender.isAtFailure && (
                <>
                  <circle r="22" fill="#B83C29" fillOpacity="0.14" stroke="#B83C29" strokeWidth="2" strokeDasharray="4 3" className="beacon-pulse" />
                  <path d="M0 12 L0 26" stroke="#B83C29" strokeWidth="1.5" />
                  <rect x="-68" y="26" width="136" height="19" fill="#B83C29" rx="1" />
                  <text x="0" y="38.5" textAnchor="middle" fontSize="8" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#FFFFFF">
                    STOP · {walkRender.failureCode?.replace(/-/g, ' ').toUpperCase()}
                  </text>
                </>
              )}
              <circle r="10.5" fill="#FFFFFF" stroke="#24231F" strokeWidth="2.8" />
              <circle r="4.5" fill={walkRender.isAtFailure ? '#B83C29' : '#295944'} />
            </g>
          )}
          {/* Device-local outdoor visitor position puck */}
          {visitorPosition && (() => {
            const pStatus = visitorPosition.status ?? 'matched';
            const puckColor =
              pStatus === 'arrived'
                ? '#295944'
                : pStatus === 'off-route'
                  ? '#B83C29'
                  : pStatus === 'uncertain'
                    ? '#8A560C'
                    : '#24231F';
            const haloRadius =
              visitorPosition.accuracyMetres != null &&
              visitorPosition.pixelsPerMetre != null &&
              Number.isFinite(visitorPosition.accuracyMetres) &&
              visitorPosition.pixelsPerMetre > 0
                ? Math.max(10, Math.min(180, visitorPosition.accuracyMetres * visitorPosition.pixelsPerMetre))
                : null;
            const hasHeading = typeof visitorPosition.heading === 'number' && Number.isFinite(visitorPosition.heading);
            return (
              <g
                data-testid="map-visitor-position"
                data-status={pStatus}
                transform={`translate(${visitorPosition.point.x}, ${visitorPosition.point.y})`}
                pointerEvents="none"
              >
                {haloRadius !== null && (
                  <circle r={haloRadius} fill={puckColor} fillOpacity="0.11" stroke={puckColor} strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 3" />
                )}
                {hasHeading && (
                  <g transform={`rotate(${visitorPosition.heading})`}>
                    <path d="M 0 0 L -11 -28 A 30 30 0 0 1 11 -28 Z" fill={puckColor} fillOpacity="0.22" />
                  </g>
                )}
                <circle r="10.5" fill="#FFFFFF" stroke={puckColor} strokeWidth="2.8" />
                <circle r="4.5" fill={puckColor} />
                {visitorPosition.label && (
                  <g transform={`translate(0, -18)${mapRotation !== 0 ? ` rotate(${-mapRotation})` : ''}`}>
                    <rect x={-(visitorPosition.label.length * 3.1 + 8)} y="-11" width={visitorPosition.label.length * 6.2 + 16} height="14" rx="2" fill={puckColor} />
                    <text x="0" y="-1" textAnchor="middle" fontSize="7.2" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#FFFFFF">
                      {visitorPosition.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })()}
        </g>
        </g>

        {/* Optional metric scale bar (only when fitMap succeeded) */}
        {scaleBar && (
          <g transform={`translate(${sheetX + 14}, ${sheetY + sheetH - 26})`} pointerEvents="none">
            <rect x="-4" y="-14" width={Math.max(54, scaleBar.units + 12)} height="22" rx="1" fill="#F9F6F0" fillOpacity="0.92" stroke="#24231F" strokeWidth="0.9" />
            <path d={`M 2 1 L 2 4 L ${2 + scaleBar.units} 4 L ${2 + scaleBar.units} 1`} fill="none" stroke="#24231F" strokeWidth="1.6" />
            <text x={2 + scaleBar.units / 2} y="-3" textAnchor="middle" fontSize="8" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#24231F">
              {scaleBar.metres} m
            </text>
          </g>
        )}

        {/* Optional compass rose (rotates cleanly with heading-up) */}
        {showCompass && (
          <g transform={`translate(${sheetX + sheetW - 28}, ${sheetY + 28})`} pointerEvents="none">
            <circle r="17" fill="#F9F6F0" fillOpacity="0.94" stroke="#24231F" strokeWidth="1.1" />
            <g transform={mapRotation !== 0 ? `rotate(${mapRotation})` : undefined}>
              <path d="M 0 -11 L 4 2 L 0 -1 L -4 2 Z" fill="#B83C29" />
              <path d="M 0 11 L 4 2 L 0 -1 L -4 2 Z" fill="#D8D2C6" stroke="#24231F" strokeWidth="0.6" />
              <text x="0" y="-12.5" textAnchor="middle" fontSize="6.5" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#24231F">
                N
              </text>
            </g>
          </g>
        )}

        {/* Bottom-right architectural cartouche */}
        {!compact && (
          <g transform={`translate(${sheetX + sheetW - 294}, ${sheetY + sheetH - 42})`} pointerEvents="none">
            <rect width="282" height="32" fill="#F9F6F0" stroke="#24231F" strokeWidth="1" />
            <text x="10" y="13" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#24231F">
              {activeViewLabel.toUpperCase()}
            </text>
            <text x="10" y="25" fontSize="7.5" fontFamily="IBM Plex Mono, monospace" fill="#5F5A50">
              DIAGRAM UNITS · NOT TO SCALE · {event.origin.kind === 'demonstration' ? 'DEMO' : 'EVENT'}
            </text>
          </g>
        )}

        {hoverInfo && !compact && (
          <g transform={`translate(${Math.min(Math.max(hoverInfo.x, sheetX + 120), sheetX + sheetW - 120)}, ${Math.max(hoverInfo.y, sheetY + 34)})`} pointerEvents="none">
            <rect x="-112" y="-30" width="224" height="34" fill="#24231F" rx="2" />
            <text x="0" y="-15" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Sans, sans-serif" fontWeight="600" fill="#FFFFFF">
              {hoverInfo.label.slice(0, 34)}
            </text>
            <text x="0" y="-3" textAnchor="middle" fontSize="8" fontFamily="IBM Plex Mono, monospace" fill="#D8D2C6">
              {hoverInfo.sub.slice(0, 42)}
            </text>
          </g>
        )}
      </svg>

      {interactive && !compact && (
        <div className="zoom-dock" aria-label="Map zoom controls">
          <button type="button" onClick={() => zoomAt(0.8)} aria-label="Zoom in">
            +
          </button>
          <span className="zoom-pct" aria-live="polite">
            {zoomPct}%
          </span>
          <button type="button" onClick={() => zoomAt(1.25)} aria-label="Zoom out">
            −
          </button>
          <button type="button" onClick={() => setView(baseBounds)} aria-label="Fit map to view">
            ⊡
          </button>
        </div>
      )}

      {nextPortalJump && onFloorSelect && !compact && (
        <button type="button" className="floor-jump-banner" onClick={() => onFloorSelect(nextPortalJump.floorId)}>
          Route continues via {nextPortalJump.via} → {nextPortalJump.label}
        </button>
      )}
    </div>
  );
}
