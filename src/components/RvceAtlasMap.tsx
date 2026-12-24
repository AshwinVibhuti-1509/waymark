/**
 * Architectural SVG map of RVCE Campus rendered strictly from OpenStreetMap data
 * (`examples/campus/rvce-confirmed/geometry.json`) inside the WM-06U warm drafting aesthetic.
 *
 * - Draws `geometry.roads` then `geometry.buildings` in `viewBox="0 0 {width} {height}"`.
 * - Buildings of kind `residential` and `other` have NO name and NO interactive action.
 * - Buildings sharing a `placeId` highlight together on hover/selection.
 * - Routes follow each canonical edge's `bends` directly in the exact same coordinate frame.
 * - Compass north arrow rotates by `geometry.north` degrees (46°).
 * - Displays clickable `© OpenStreetMap contributors` credit linked to `geometry.attributionUrl`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DiagramPoint, EdgeId, NodeId, RouteFound, RouteResult } from '../contracts';
import type { VenueModel } from '../core';
import {
  RVCE_CONFIRMED_PATH_COUNT,
  RVCE_LANDMARKS,
  RVCE_LANDMARK_OSM,
  RVCE_OSM_GEOMETRY,
  RVCE_PLACE_BY_ID,
  RVCE_PUBLIC_PLACES,
  RVCE_RESIDENTIAL_LABEL,
  type OsmBuilding,
  type PlaceVisualKind,
  type RvceLandmark,
  type RvcePublicPlace,
} from '../attendee/rvce/rvce-osm-campus';
import { edgePolyline, polylineLength, polylineMidpoint } from './format';
import { labelWidth, placeLabels, type LabelRequest } from './mapLabels';

export interface AtlasLayerState {
  readonly massing25D: boolean;
  readonly pathways: boolean;
  readonly greens: boolean;
  readonly restricted: boolean;
}

export interface AtlasViewportInsets {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

interface ViewBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface RvceAtlasMapProps {
  readonly model: VenueModel;
  readonly layers: AtlasLayerState;
  readonly selectedId: string | null;
  readonly originNodeId: NodeId | null;
  readonly destinationNodeId: NodeId | null;
  readonly activeRoute: RouteResult | null;
  readonly alternativeRoutes: readonly RouteFound[];
  readonly selectedAltIndex: number;
  readonly routePulse: number;
  readonly zoomRequest: { readonly id: number; readonly action: 'in' | 'out' | 'fit' } | null;
  readonly insets: AtlasViewportInsets;
  readonly selectedLandmark: RvceLandmark | null;
  /** The visitor's own position, if they asked to see it. */
  readonly here: { readonly at: DiagramPoint; readonly radius: number; readonly old: boolean } | null;
  readonly follow: boolean;
  readonly onMoveMap: () => void;
  readonly onSelectPlace: (place: RvcePublicPlace) => void;
  readonly onSelectLandmark: (landmark: RvceLandmark) => void;
  readonly onSelectAlternative: (index: number) => void;
}

const CAMPUS_BOUNDS = {
  // The AI & ML building reaches over the left edge of the plan.
  minX: -30,
  minY: 50,
  maxX: RVCE_OSM_GEOMETRY.viewBox.width - 28,
  maxY: RVCE_OSM_GEOMETRY.viewBox.height - 52,
} as const;

function fitBoundsInContainer(
  bounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number },
  cw: number,
  ch: number,
  insets: AtlasViewportInsets,
  padFactor = 1.07,
): ViewBox {
  const safeCw = Math.max(240, cw);
  const safeCh = Math.max(240, ch);
  const availW = Math.max(120, safeCw - insets.left - insets.right);
  const availH = Math.max(120, safeCh - insets.top - insets.bottom);
  const bw = Math.max(120, bounds.maxX - bounds.minX);
  const bh = Math.max(120, bounds.maxY - bounds.minY);
  const scale = Math.min(availW / (bw * padFactor), availH / (bh * padFactor));
  const w = safeCw / scale;
  const h = safeCh / scale;
  const bCx = (bounds.minX + bounds.maxX) / 2;
  const bCy = (bounds.minY + bounds.maxY) / 2;
  const openCx = insets.left + availW / 2;
  const openCy = insets.top + availH / 2;
  return {
    x: bCx - openCx / scale,
    y: bCy - openCy / scale,
    w,
    h,
  };
}

function getFallbackView(): ViewBox {
  if (typeof window !== 'undefined') {
    const isDesktop = window.innerWidth >= 900;
    return fitBoundsInContainer(
      CAMPUS_BOUNDS,
      window.innerWidth,
      window.innerHeight,
      isDesktop
        ? { left: 338, top: 76, right: 68, bottom: 72 }
        : { left: 10, top: 122, right: 60, bottom: 158 },
      1.05,
    );
  }
  return { x: -200, y: 0, w: 1120, h: 780 };
}

function polylinePath(pts: readonly DiagramPoint[]): string {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

function polygonPointsAttr(pts: readonly DiagramPoint[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
}

type Bounds = ReturnType<typeof polyBounds>;

function polyBounds(pts: readonly DiagramPoint[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function polygonArea(pts: readonly DiagramPoint[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

function fillForKind(kind: PlaceVisualKind): string {
  switch (kind) {
    case 'hero':
      return '#FFFFFF';
    case 'food':
      return '#F7E7DF';
    case 'event':
      return '#FAF1E1';
    case 'health':
      return '#E3EFE7';
    case 'sports':
    case 'field':
      return '#DCE9D3';
    case 'services':
      return '#EFEBE2';
    case 'entry':
      return '#FCF9F2';
    default:
      return '#F7F2E8';
  }
}

function strokeForKind(kind: PlaceVisualKind, isSelected: boolean): string {
  if (isSelected) return '#B83C29';
  switch (kind) {
    case 'hero':
      return '#2E2B25';
    case 'food':
      return '#AD573F';
    case 'event':
      return '#A88652';
    case 'health':
      return '#366952';
    case 'sports':
    case 'field':
      return '#5F7F54';
    case 'services':
      return '#8B8376';
    case 'entry':
      return '#5F594E';
    default:
      return '#7B7468';
  }
}

function plinthForKind(kind: PlaceVisualKind): string {
  switch (kind) {
    case 'hero':
      return '#C9C0B0';
    case 'food':
      return '#DEC2B6';
    case 'event':
      return '#DDD0B8';
    case 'health':
      return '#BBD1C3';
    default:
      return '#D3CBBB';
  }
}

function computeRouteChevrons(pts: readonly DiagramPoint[], spacing = 72): readonly { x: number; y: number; deg: number }[] {
  const out: { x: number; y: number; deg: number }[] = [];
  let acc = spacing * 0.52;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1) continue;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    let d = acc;
    while (d < segLen - 22) {
      const t = d / segLen;
      out.push({ x: a.x + dx * t, y: a.y + dy * t, deg });
      d += spacing;
    }
    acc = Math.max(18, spacing - (segLen - (d - spacing)));
  }
  return out;
}

/** Picks the largest polygon per `placeId` to hold its label cleanly (avoids duplicate Telecom labels). */
function computePrimaryOsmPerPlace(buildings: readonly OsmBuilding[]): Set<string> {
  const best = new Map<string, { osm: string; area: number }>();
  for (const b of buildings) {
    if (b.kind !== 'place' || !b.placeId) continue;
    const area = polygonArea(b.outline);
    const prev = best.get(b.placeId);
    if (!prev || area > prev.area) best.set(b.placeId, { osm: b.osm, area });
  }
  return new Set(Array.from(best.values()).map((x) => x.osm));
}

const PRIMARY_OSM = computePrimaryOsmPerPlace(RVCE_OSM_GEOMETRY.buildings);

/** Smallest size of a name on the screen, in pixels. */
const MIN_LABEL_PX = 9.5;

/** Which names win where the map is too small for all of them. */
const LABEL_RANK: Readonly<Record<PlaceVisualKind, number>> = {
  hero: 1,
  food: 2,
  event: 2,
  health: 3,
  sports: 3,
  entry: 4,
  field: 4,
  academic: 4,
  services: 5,
};
/** Added to the rank of places without directions, and of very small buildings. */
const LESS_IMPORTANT = 6;
const GROUND_ID = 'ground-corner';
const FIELD = polyBounds(RVCE_OSM_GEOMETRY.grounds.filter((g) => g.use === 'field').flatMap((g) => g.outline));

/** Where a name goes that is too big for its building: under it, or else above. */
function besideBox(b: Bounds): LabelRequest['spots'] {
  const gap = b.h / 2 + 1.5;
  const at = { x: b.cx, y: b.cy };
  return [{ at, lift: 1, gap }, { at, lift: -1, gap }];
}

export function RvceAtlasMap({
  model,
  layers,
  selectedId,
  originNodeId,
  destinationNodeId,
  activeRoute,
  alternativeRoutes,
  selectedAltIndex,
  routePulse,
  zoomRequest,
  insets,
  selectedLandmark,
  here,
  follow,
  onMoveMap,
  onSelectPlace,
  onSelectLandmark,
  onSelectAlternative,
}: RvceAtlasMapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const insetsRef = useRef<AtlasViewportInsets>(insets);
  insetsRef.current = insets;

  const [view, setView] = useState<ViewBox>(() => getFallbackView());
  const [isPanning, setIsPanning] = useState(false);
  const panRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [hoverPlaceId, setHoverPlaceId] = useState<string | null>(null);
  const didInitialFitRef = useRef(false);
  const [stage, setStage] = useState(() =>
    typeof window !== 'undefined' ? { w: window.innerWidth, h: window.innerHeight } : { w: 1440, h: 900 },
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = svg.getBoundingClientRect();
      if (width > 0 && height > 0) setStage({ w: width, h: height });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  /** Screen pixels per map unit. */
  const scale = Math.min(stage.w / view.w, stage.h / view.h);
  /** Enlarges a marker of `radius` map units that would be smaller than `pixels` on the screen. */
  const atLeast = (pixels: number, radius: number) => Math.max(1, pixels / (radius * scale));
  const pinScale = atLeast(4.5, 5.5);
  const beaconScale = atLeast(6.5, 8);
  const pillScale = atLeast(MIN_LABEL_PX, 6);

  const fitToBounds = useCallback(
    (
      bounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number },
      padFactor = 1.07,
      overrideInsets?: AtlasViewportInsets,
    ) => {
      const rect = svgRef.current?.getBoundingClientRect();
      const cw = rect && rect.width > 0 ? rect.width : typeof window !== 'undefined' ? window.innerWidth : 1440;
      const ch = rect && rect.height > 0 ? rect.height : typeof window !== 'undefined' ? window.innerHeight : 900;
      setView(fitBoundsInContainer(bounds, cw, ch, overrideInsets ?? insetsRef.current, padFactor));
    },
    [],
  );

  useEffect(() => {
    if (didInitialFitRef.current) return;
    didInitialFitRef.current = true;
    fitToBounds(CAMPUS_BOUNDS, 1.05, insetsRef.current);
  }, [fitToBounds]);

  const zoomAt = useCallback((factor: number, center?: DiagramPoint) => {
    setView((prev) => {
      const nextW = Math.max(240, Math.min(1650, prev.w * factor));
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
  }, []);

  useEffect(() => {
    if (!zoomRequest) return;
    if (zoomRequest.action === 'in') zoomAt(0.78);
    else if (zoomRequest.action === 'out') zoomAt(1.26);
    else fitToBounds(CAMPUS_BOUNDS, 1.05, insetsRef.current);
  }, [zoomRequest, zoomAt, fitToBounds]);

  // Frame active route or selected building cleanly inside the unobstructed canvas window.
  useEffect(() => {
    if (activeRoute && activeRoute.status === 'found' && activeRoute.nodeIds.length >= 2) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const includePt = (p: DiagramPoint) => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      };
      for (const r of alternativeRoutes.length > 0 ? alternativeRoutes : [activeRoute]) {
        for (const nid of r.nodeIds) {
          const n = model.nodes.get(nid);
          if (n) includePt(n.position);
        }
        for (const eid of r.edgeIds) {
          const e = model.edges.get(eid);
          if (e?.bends) e.bends.forEach(includePt);
        }
      }
      if (selectedId) {
        for (const b of RVCE_OSM_GEOMETRY.buildings) {
          if (b.placeId !== selectedId) continue;
          b.outline.forEach(includePt);
        }
      }
      if (Number.isFinite(minX)) {
        fitToBounds({ minX: minX - 32, minY: minY - 34, maxX: maxX + 32, maxY: maxY + 34 }, 1.12, insetsRef.current);
        return;
      }
    }
    if (selectedLandmark) {
      const b = polyBounds(selectedLandmark.outlines.length > 0 ? selectedLandmark.outlines.flat() : selectedLandmark.inFrontOf ?? []);
      fitToBounds({ minX: b.minX - 135, minY: b.minY - 97, maxX: b.maxX + 135, maxY: b.maxY + 97 }, 1.05, insetsRef.current);
      return;
    }
    if (!selectedId) return;
    if (selectedId === GROUND_ID) {
      fitToBounds({ minX: FIELD.minX - 60, minY: FIELD.minY - 20, maxX: FIELD.maxX + 20, maxY: FIELD.maxY + 130 }, 1.05, insetsRef.current);
      return;
    }
    const polys = RVCE_OSM_GEOMETRY.buildings.filter((b) => b.placeId === selectedId);
    if (polys.length > 0) {
      const b = polyBounds(polys.flatMap((x) => x.outline));
      const pad = 135;
      fitToBounds({ minX: b.minX - pad, minY: b.minY - pad * 0.72, maxX: b.maxX + pad, maxY: b.maxY + pad * 0.72 }, 1.05, insetsRef.current);
      return;
    }
    const p = RVCE_PLACE_BY_ID.get(selectedId);
    const n = p ? model.nodes.get(p.placeId) : null;
    if (n) {
      const pad = 145;
      fitToBounds({ minX: n.position.x - pad, minY: n.position.y - pad * 0.75, maxX: n.position.x + pad, maxY: n.position.y + pad * 0.75 }, 1.05, insetsRef.current);
    }
  }, [activeRoute, alternativeRoutes, fitToBounds, model, selectedId, selectedLandmark]);

  // Keeps the visitor in the middle of the free part of the map, at the zoom they chose.
  const [hereX, hereY] = here && follow ? [here.at.x, here.at.y] : [null, null];
  useEffect(() => {
    if (hereX === null || hereY === null) return;
    setView((prev) => {
      const { left, right, top, bottom } = insetsRef.current;
      const w = Math.min(prev.w, 620);
      const h = prev.h * (w / prev.w);
      const perPixel = 1 / Math.min(stage.w / w, stage.h / h);
      return { x: hereX - (left + (stage.w - left - right) / 2) * perPixel, y: hereY - (top + (stage.h - top - bottom) / 2) * perPixel, w, h };
    });
  }, [hereX, hereY, stage]);

  const clientToSvg = useCallback(
    (clientX: number, clientY: number): DiagramPoint => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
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

  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      e.preventDefault();
      zoomAt(e.deltaY > 0 ? 1.12 : 0.89, clientToSvg(e.clientX, e.clientY));
    },
    [clientToSvg, zoomAt],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const t = e.target as Element;
      if (t.getAttribute('data-atlas-bg') === 'true' || e.button === 1) {
        setIsPanning(true);
        onMoveMap();
        panRef.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    },
    [onMoveMap, view.x, view.y],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!isPanning || !panRef.current || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const scale = Math.min(rect.width / view.w, rect.height / view.h);
      setView((prev) => ({
        ...prev,
        x: panRef.current!.vx - (e.clientX - panRef.current!.x) / scale,
        y: panRef.current!.vy - (e.clientY - panRef.current!.y) / scale,
      }));
    },
    [isPanning, view.h, view.w],
  );

  const handlePointerUp = useCallback(() => {
    setIsPanning(false);
    panRef.current = null;
  }, []);

  const routePathFor = useCallback(
    (r: RouteResult | null) => {
      if (!r || r.status !== 'found') return null;
      const pts: DiagramPoint[] = [];
      for (let i = 0; i < r.edgeIds.length; i += 1) {
        const edge = model.edges.get(r.edgeIds[i]!);
        const fromId = r.nodeIds[i]!;
        if (!edge) continue;
        const fromN = model.nodes.get(edge.from);
        const toN = model.nodes.get(edge.to);
        if (!fromN || !toN) continue;
        const seg = [...edgePolyline(edge, fromN, toN)];
        if (fromId !== edge.from) seg.reverse();
        pts.push(...(pts.length === 0 ? seg : seg.slice(1)));
      }
      if (pts.length < 2) return null;
      return { d: polylinePath(pts), length: polylineLength(pts), pts };
    },
    [model],
  );

  const activeRouteGeom = useMemo(() => routePathFor(activeRoute), [activeRoute, routePathFor]);
  const activeChevrons = useMemo(
    () => (activeRouteGeom ? computeRouteChevrons(activeRouteGeom.pts, 74) : []),
    [activeRouteGeom],
  );

  const altGeoms = useMemo(() => {
    if (alternativeRoutes.length <= 1) return [];
    const primaryEdges = new Set<EdgeId>(activeRoute?.status === 'found' ? activeRoute.edgeIds : []);
    return alternativeRoutes
      .map((alt, idx) => {
        if (idx === selectedAltIndex) return null;
        const geom = routePathFor(alt);
        if (!geom) return null;
        let labelPt: DiagramPoint | null = null;
        for (let i = 0; i < alt.edgeIds.length; i += 1) {
          const eid = alt.edgeIds[i]!;
          if (primaryEdges.has(eid)) continue;
          const edge = model.edges.get(eid);
          const fn = edge ? model.nodes.get(edge.from) : null;
          const tn = edge ? model.nodes.get(edge.to) : null;
          if (edge && fn && tn) {
            labelPt = polylineMidpoint(edgePolyline(edge, fn, tn)).point;
            break;
          }
        }
        return { idx, geom, labelPt, label: idx === 0 ? 'FIRST' : `ROUTE ${idx + 1}` };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [activeRoute, alternativeRoutes, model, routePathFor, selectedAltIndex]);

  const otherBuildings = useMemo(
    () => RVCE_OSM_GEOMETRY.buildings.filter((b) => b.kind === 'other' && !RVCE_LANDMARK_OSM.has(b.osm)),
    [],
  );
  const residentialBuildings = useMemo(
    () => RVCE_OSM_GEOMETRY.buildings.filter((b) => b.kind === 'residential'),
    [],
  );
  const placeBuildings = useMemo(
    () => RVCE_OSM_GEOMETRY.buildings.filter((b) => b.kind === 'place' && b.placeId !== null),
    [],
  );
  const pinPlaces = useMemo(
    () => RVCE_PUBLIC_PLACES.filter((p) => !p.hasPolygon),
    [],
  );

  const originNode = originNodeId ? model.nodes.get(originNodeId) ?? null : null;
  const destNode = destinationNodeId ? model.nodes.get(destinationNodeId) ?? null : null;
  const hoverPlace = hoverPlaceId ? RVCE_PLACE_BY_ID.get(hoverPlaceId) ?? null : null;

  const labels = useMemo(() => {
    const requests: LabelRequest[] = [];
    const chosen = (id: string) => id === selectedId || id === originNodeId;
    for (const b of placeBuildings) {
      const place = PRIMARY_OSM.has(b.osm) ? RVCE_PLACE_BY_ID.get(b.placeId!) : undefined;
      if (!place) continue;
      const bounds = polyBounds(b.outline);
      const tiny = bounds.w < 24;
      const size =
        place.id === 'admin-block'
          ? 6.2
          : place.id === 'health-centre'
            ? 5.0
            : Math.min(8.6, Math.max(4.6, Math.min(bounds.w * 0.105, bounds.h * 0.42)));
      // Too wide for its building, such a name would cover the one next door: let it run to the free side.
      const width = labelWidth(place.shortLabel, size, scale, MIN_LABEL_PX);
      const fromLeft = (place.id === 'health-centre' || place.id === 'admin-block') && width > bounds.w;
      const at = {
        x: fromLeft ? bounds.minX + width / 2 : place.id === 'health-centre' ? bounds.cx - 4 : bounds.cx,
        y: place.id === 'admin-block' ? bounds.cy - 1.5 : bounds.cy,
      };
      requests.push({
        id: place.id,
        lines: place.shortLabel.includes(' ') && bounds.w < 78 ? place.shortLabel.split(' ') : [place.shortLabel],
        size,
        spots: tiny ? besideBox(bounds) : [{ at }],
        rank: LABEL_RANK[place.kind] + (tiny ? LESS_IMPORTANT : 0),
        always: chosen(place.id),
      });
    }
    const pins = pinPlaces.flatMap((place) => {
      const node = model.nodes.get(place.placeId);
      return node ? [{ place, at: node.position }] : [];
    });
    const reach = 5.5 * pinScale + 0.8;
    for (const { place, at } of pins) {
      const below = { at, lift: 1, gap: reach + 1.5 } as const;
      const above = { at, lift: -1, gap: reach + 1.5 } as const;
      requests.push({
        id: place.id,
        lines: [place.shortLabel],
        size: place.id === GROUND_ID ? 8.6 : 5.8,
        spots:
          place.id === GROUND_ID
            ? [{ at: { x: FIELD.cx, y: FIELD.cy } }]
            : place.id === 'main-entrance'
              ? [above, below]
              : [below, above],
        rank: place.id === 'main-entrance' ? 0 : LABEL_RANK[place.kind],
        always: chosen(place.id),
      });
    }
    for (const landmark of RVCE_LANDMARKS) {
      const own = landmark.outlines.length > 0 ? polyBounds(landmark.outlines.flat()) : null;
      const front = landmark.inFrontOf ? polyBounds(landmark.inFrontOf) : null;
      requests.push({
        id: landmark.id,
        lines: [landmark.shortLabel],
        size: 5.8,
        spots: own
          ? own.w < 30
            ? besideBox(own)
            : [{ at: { x: own.cx, y: own.cy } }]
          : front
            ? [{ at: { x: front.cx, y: front.minY }, lift: -1, gap: 1.5 }]
            : [],
        rank: LABEL_RANK[landmark.kind] + LESS_IMPORTANT,
        always: landmark.id === selectedLandmark?.id,
      });
    }
    if (layers.restricted) {
      const { cx: x, cy: y } = polyBounds(RVCE_RESIDENTIAL_LABEL.outline);
      requests.push({ id: 'residential', lines: [RVCE_RESIDENTIAL_LABEL.text], size: 5.8, spots: [{ at: { x, y } }], rank: 20 });
    }
    const obstacles = [
      ...pins.map(({ place, at }) => ({
        owner: place.id,
        minX: at.x - reach,
        maxX: at.x + reach,
        minY: at.y - reach,
        maxY: at.y + reach,
      })),
      ...altGeoms.flatMap(({ labelPt: at }) =>
        at
          ? [{ minX: at.x - 24 * pillScale, maxX: at.x + 24 * pillScale, minY: at.y - 8.5 * pillScale, maxY: at.y + 8.5 * pillScale }]
          : [],
      ),
    ];
    return placeLabels(requests, obstacles, scale, MIN_LABEL_PX);
  }, [altGeoms, layers.restricted, model, originNodeId, pillScale, pinPlaces, pinScale, placeBuildings, scale, selectedId, selectedLandmark]);

  const hoverAnchor: DiagramPoint | null = useMemo(() => {
    if (!hoverPlace || hoverPlace.id === selectedId) return null;
    const polys = placeBuildings.filter((b) => b.placeId === hoverPlace.id);
    if (polys.length > 0) {
      const b = polyBounds(polys.flatMap((x) => x.outline));
      return { x: b.cx, y: Math.max(26, b.minY - 12) };
    }
    const n = model.nodes.get(hoverPlace.placeId);
    return n ? { x: n.position.x, y: Math.max(26, n.position.y - 16) } : null;
  }, [hoverPlace, model, placeBuildings, selectedId]);

  return (
    <div className="atlas-map-container">
      <svg
        ref={svgRef}
        className="atlas-svg"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        data-panning={isPanning}
        role="img"
        aria-label={`Interactive OpenStreetMap-based architectural map of R. V. College of Engineering campus showing ${RVCE_CONFIRMED_PATH_COUNT} author-walked paths (distances unmeasured)`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <defs>
          <pattern id="atlas-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#E5DEC9" strokeWidth="0.55" />
          </pattern>
          <pattern id="atlas-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
            <rect width="7" height="7" fill="#E3DDD2" />
            <line x1="0" y1="0" x2="0" y2="7" stroke="#CBC3B4" strokeWidth="1.05" />
          </pattern>
        </defs>

        {/* Warm cotton drafting paper */}
        <rect x="-1200" y="-1200" width="3400" height="3400" fill="#F3EEE3" data-atlas-bg="true" />
        <rect x="-1200" y="-1200" width="3400" height="3400" fill="url(#atlas-grid)" data-atlas-bg="true" />

        {/* Sports ground, and the open strip between it and CSE. Its boundary is OpenStreetMap's. */}
        <g
          className="atlas-footprint"
          data-testid="atlas-ground"
          onClick={() => {
            const ground = RVCE_PLACE_BY_ID.get(GROUND_ID);
            if (ground) onSelectPlace(ground);
          }}
        >
          {RVCE_OSM_GEOMETRY.grounds.map((g) => (
            <polygon
              key={g.osm}
              points={polygonPointsAttr(g.outline)}
              fill={g.use === 'field' ? '#DCE9D3' : '#EAF0E0'}
              stroke={g.use === 'field' && selectedId === GROUND_ID ? '#B83C29' : '#9DB38F'}
              strokeWidth={g.use === 'field' && selectedId === GROUND_ID ? 2.1 : 0.9}
              strokeDasharray={g.use === 'field' ? undefined : '3 2.5'}
              // The strip is parking, not the ground: a tap there must not choose the ground.
              pointerEvents={g.use === 'field' ? undefined : 'none'}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* 1. OpenStreetMap roads, footpaths, and steps (exact coordinate system) */}
        {layers.pathways && (
          <g data-atlas-bg="true">
            {RVCE_OSM_GEOMETRY.roads.map((r, i) => {
              const d = polylinePath(r.line);
              return (
                <path
                  key={`k-${i}`}
                  d={d}
                  fill="none"
                  stroke="#CFC6B4"
                  strokeWidth={r.kind === 'road' ? 13 : r.kind === 'steps' ? 7.8 : 7.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  data-atlas-bg="true"
                />
              );
            })}
            {RVCE_OSM_GEOMETRY.roads.map((r, i) => {
              const d = polylinePath(r.line);
              return (
                <path
                  key={`f-${i}`}
                  d={d}
                  fill="none"
                  stroke={r.kind === 'road' ? '#FAF8F3' : r.kind === 'steps' ? '#EFE0C8' : '#F6F2E8'}
                  strokeWidth={r.kind === 'road' ? 10 : r.kind === 'steps' ? 5.6 : 5.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  data-atlas-bg="true"
                />
              );
            })}
            {RVCE_OSM_GEOMETRY.roads
              .filter((r) => r.kind === 'steps')
              .map((r, i) => (
                <path
                  key={`st-${i}`}
                  d={polylinePath(r.line)}
                  fill="none"
                  stroke="#8C6130"
                  strokeWidth="4.4"
                  strokeDasharray="2 2.4"
                  strokeLinecap="butt"
                  data-atlas-bg="true"
                />
              ))}
          </g>
        )}

        {/* 2. Unlabelled OpenStreetMap `other` buildings (no name, no action) */}
        {layers.greens &&
          otherBuildings.map((b) => (
            <g key={b.osm} pointerEvents="none">
              {layers.massing25D && (
                <polygon points={polygonPointsAttr(b.outline)} transform="translate(1.8, 2.5)" fill="#DCD5C7" />
              )}
              <polygon
                points={polygonPointsAttr(b.outline)}
                fill="#EAE4D8"
                stroke="#CCC4B5"
                strokeWidth="0.7"
                strokeLinejoin="round"
              />
            </g>
          ))}

        {/* 3. OpenStreetMap `residential` buildings (no name, no action) */}
        {layers.restricted &&
          residentialBuildings.map((b) => (
            <polygon
              key={b.osm}
              points={polygonPointsAttr(b.outline)}
              fill="url(#atlas-hatch)"
              stroke="#BEB6A8"
              strokeWidth="0.75"
              strokeDasharray="3 2.5"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          ))}

        {/* 3b. Named buildings without directions */}
        {RVCE_LANDMARKS.filter((l) => l.outlines.length > 0).map((landmark) => {
          const isSelected = landmark.id === selectedLandmark?.id;
          return (
            <g
              key={landmark.id}
              className="atlas-footprint"
              data-testid={`atlas-landmark-${landmark.id}`}
              role="button"
              tabIndex={0}
              aria-label={`${landmark.name}, no directions`}
              onClick={() => onSelectLandmark(landmark)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onSelectLandmark(landmark);
              }}
            >
              {landmark.outlines.map((outline, i) => (
                <g key={i}>
                  {layers.massing25D && (
                    <polygon points={polygonPointsAttr(outline)} transform="translate(1.8, 2.5)" fill="#DCD5C7" />
                  )}
                  <polygon
                    points={polygonPointsAttr(outline)}
                    fill="#EFEAE0"
                    stroke={isSelected ? '#B83C29' : '#A89F90'}
                    strokeWidth={isSelected ? 2.1 : 0.8}
                    strokeLinejoin="round"
                  />
                </g>
              ))}
            </g>
          );
        })}

        {/* 4. Selectable OpenStreetMap `place` buildings linked to `rvce-confirmed` */}
        {placeBuildings.map((b) => {
          const place = RVCE_PLACE_BY_ID.get(b.placeId!);
          if (!place) return null;
          const isSelected = place.id === selectedId;
          const isHovered = hoverPlaceId === place.id && !isSelected;
          const fill = fillForKind(place.kind);
          const stroke = strokeForKind(place.kind, isSelected);
          const sw = isSelected ? 2.1 : isHovered ? 1.45 : place.kind === 'hero' ? 1.25 : 0.9;
          const isPrimaryLabel = PRIMARY_OSM.has(b.osm);

          return (
            <g
              key={b.osm}
              className="atlas-footprint"
              data-testid={isPrimaryLabel ? `atlas-bldg-${place.id}` : undefined}
              data-selected={isSelected}
              role={isPrimaryLabel ? 'button' : undefined}
              tabIndex={isPrimaryLabel ? 0 : undefined}
              aria-label={isPrimaryLabel ? place.name : undefined}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPlace(place);
              }}
              onKeyDown={
                isPrimaryLabel
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPlace(place);
                      }
                    }
                  : undefined
              }
              onMouseEnter={() => setHoverPlaceId(place.id)}
              onMouseLeave={() => setHoverPlaceId(null)}
            >
              {layers.massing25D && (
                <polygon
                  points={polygonPointsAttr(b.outline)}
                  transform="translate(2.4, 3.4)"
                  fill={plinthForKind(place.kind)}
                />
              )}
              {isSelected && (
                <polygon
                  points={polygonPointsAttr(b.outline)}
                  fill="none"
                  stroke="#B83C29"
                  strokeOpacity="0.32"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
              )}
              <polygon
                points={polygonPointsAttr(b.outline)}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* 5. Confirmed route alternatives (above buildings so pills remain legible) */}
        {altGeoms.map((alt) => (
          <g
            key={`alt-${alt.idx}`}
            data-testid={`atlas-alt-${alt.idx}`}
            style={{ cursor: 'pointer' }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectAlternative(alt.idx);
            }}
          >
            <path d={alt.geom.d} fill="none" stroke="transparent" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
            <path d={alt.geom.d} fill="none" stroke="#FFFFFF" strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.92" />
            <path
              d={alt.geom.d}
              fill="none"
              stroke="#686156"
              strokeWidth="2.8"
              strokeDasharray="6 4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {alt.labelPt && (
              <g transform={`translate(${alt.labelPt.x}, ${alt.labelPt.y}) scale(${pillScale})`}>
                <rect x="-24" y="-8.5" width="48" height="17" rx="8.5" fill="#FCFAF6" stroke="#686156" strokeWidth="1.05" />
                <text x="0" y="2.3" textAnchor="middle" fontSize="6" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#2E2B25">
                  {alt.label}
                </text>
              </g>
            )}
          </g>
        ))}

        {/* 6. Active Canonical Route Highlight (Signal Vermilion + chevrons) */}
        {activeRouteGeom && (
          <g key={`rvce-rt-${routePulse}`} pointerEvents="none">
            <path
              d={activeRouteGeom.d}
              fill="none"
              stroke="#B83C29"
              strokeOpacity="0.16"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={activeRouteGeom.d}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="7.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.96"
            />
            <path
              d={activeRouteGeom.d}
              fill="none"
              stroke="#B83C29"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={activeRouteGeom.length + 18}
              className="route-trace-anim"
              style={{ '--trace-len': activeRouteGeom.length + 18 } as React.CSSProperties}
            />
            {activeChevrons.map((ch, idx) => (
              <g key={idx} transform={`translate(${ch.x}, ${ch.y}) rotate(${ch.deg})`}>
                <path d="M -1.8 -2.1 L 1.8 0 L -1.8 2.1" fill="none" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" opacity="0.94" />
              </g>
            ))}
          </g>
        )}

        {/* 7. Approach pins for confirmed places without building polygons (Gate, Parking, Statue, Field, Temple, Maths) */}
        {pinPlaces.map((place) => {
          const n = model.nodes.get(place.placeId);
          if (!n) return null;
          const isSelected = place.id === selectedId;
          return (
            <g
              key={place.id}
              className="atlas-footprint"
              data-testid={`atlas-bldg-${place.id}`}
              data-selected={isSelected}
              role="button"
              tabIndex={0}
              aria-label={place.name}
              transform={`translate(${n.position.x}, ${n.position.y}) scale(${pinScale})`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPlace(place);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPlace(place);
                }
              }}
              onMouseEnter={() => setHoverPlaceId(place.id)}
              onMouseLeave={() => setHoverPlaceId(null)}
            >
              <circle r={isSelected ? 7.5 : 5.5} fill={isSelected ? '#B83C29' : '#FCFAF6'} stroke={isSelected ? '#FFFFFF' : '#24231F'} strokeWidth="1.6" />
              <circle r="2" fill={isSelected ? '#FFFFFF' : place.kind === 'field' ? '#366952' : '#B83C29'} />
            </g>
          );
        })}

        {/* 8. Names, above routes so that a route never crosses one out */}
        <g pointerEvents="none" aria-hidden="true">
          {labels.map((label) => {
            const place = RVCE_PLACE_BY_ID.get(label.id);
            const hero = place?.kind === 'hero';
            return label.lines.map((line, li) => (
              <text
                key={`${label.id}-${li}`}
                x={label.at.x}
                y={label.at.y + (li - (label.lines.length - 1) / 2) * label.lineHeight + label.size * 0.34}
                textAnchor="middle"
                fontSize={label.size}
                fontFamily="Helvetica Neue, Helvetica, Arial, sans-serif"
                fontWeight={hero || (place && !place.hasPolygon) ? '700' : '600'}
                letterSpacing={hero ? '0.06em' : '0.03em'}
                fill={label.id === selectedId || label.id === selectedLandmark?.id ? '#8E2C1C' : place ? '#24231F' : '#625B4F'}
                paintOrder="stroke"
                stroke={place ? (place.hasPolygon ? fillForKind(place.kind) : '#F3EEE3') : '#F3EEE3'}
                strokeWidth={label.size * 0.26}
                strokeLinejoin="round"
              >
                {line}
              </text>
            ));
          })}
        </g>

        {/* 9. Active Origin & Destination Beacons */}
        {originNode && (
          <g transform={`translate(${originNode.position.x}, ${originNode.position.y}) scale(${beaconScale})`} pointerEvents="none">
            <circle r="8" fill="#FFFFFF" stroke="#24231F" strokeWidth="2.2" />
            <circle r="2.8" fill="#24231F" />
          </g>
        )}
        {destNode && activeRoute && (
          <g transform={`translate(${destNode.position.x}, ${destNode.position.y}) scale(${beaconScale})`} pointerEvents="none">
            <circle r="12.5" fill="none" stroke="#B83C29" strokeWidth="1.8" className="beacon-pulse" />
            <circle r="7" fill="#B83C29" stroke="#FFFFFF" strokeWidth="2" />
            <circle r="2" fill="#FFFFFF" />
          </g>
        )}

        {here && (
          <g className="atlas-here" data-testid="atlas-here" data-old={here.old} style={{ transform: `translate(${here.at.x}px, ${here.at.y}px)` }} pointerEvents="none">
            <circle r={Math.max(here.radius, 11 / scale)} fill="#2B63A8" fillOpacity="0.16" stroke="#2B63A8" strokeOpacity="0.45" strokeWidth={1 / scale} />
            <circle r={8 / scale} fill="#FFFFFF" />
            <circle r={5.5 / scale} fill={here.old ? '#7C7568' : '#2B63A8'} />
          </g>
        )}

        {/* 10. Hover tooltip */}
        {hoverPlace && hoverAnchor && (() => {
          const w = Math.max(76, hoverPlace.name.length * 4.8 + 16);
          return (
            <g transform={`translate(${hoverAnchor.x}, ${hoverAnchor.y})`} pointerEvents="none">
              <rect x={-w / 2} y="-9.5" width={w} height="18" rx="9" fill="#1E1D1A" />
              <text x="0" y="2" textAnchor="middle" fontSize="7.4" fontFamily="Helvetica Neue, Helvetica, Arial, sans-serif" fontWeight="600" fill="#FAF8F4">
                {hoverPlace.name}
              </text>
            </g>
          );
        })()}
      </svg>

      {/* North arrow rotated by `geometry.north` (46°) because the plan puts Main Entrance up */}
      <div className="atlas-compass" title={`North is rotated ${RVCE_OSM_GEOMETRY.north}° (Main Entrance faces top)`}>
        <svg width="38" height="38" viewBox="0 0 38 38" role="img" aria-label={`North arrow rotated ${RVCE_OSM_GEOMETRY.north} degrees`}>
          <circle cx="19" cy="19" r="17.5" fill="#FCFAF6" stroke="#CEC5B5" strokeWidth="1" />
          <g transform={`rotate(${RVCE_OSM_GEOMETRY.north} 19 19)`}>
            <text x="19" y="10.4" textAnchor="middle" fontSize="6.5" fontFamily="SFMono-Regular, Consolas, monospace" fontWeight="700" fill="#B83C29">N</text>
            <path d="M19 12.8L22.3 22.8L19 20.6L15.7 22.8Z" fill="#B83C29" />
            <path d="M19 30.2L22.3 22.8L19 24.8L15.7 22.8Z" fill="#CFC7B8" />
          </g>
        </svg>
      </div>

      {/* Required clickable OpenStreetMap ODbL attribution right on the map */}
      <a
        href={RVCE_OSM_GEOMETRY.attributionUrl}
        target="_blank"
        rel="noreferrer"
        className="atlas-osm-credit"
      >
        {RVCE_OSM_GEOMETRY.attribution}
      </a>
    </div>
  );
}
