import type { EventConfig, FloorId, RouteResult } from '../contracts';
import type { VenueModel } from '../core';

export interface FloorViewOption {
  readonly key: string;
  readonly level: number;
  readonly label: string;
  readonly floorIds: readonly FloorId[];
}

export function buildFloorViewOptions(event: EventConfig): readonly FloorViewOption[] {
  const byLevel = new Map<number, FloorId[]>();
  for (const f of event.venue.floors) {
    const list = byLevel.get(f.level) ?? [];
    list.push(f.id);
    byLevel.set(f.level, list);
  }
  const levels = [...byLevel.keys()].sort((a, b) => b - a);
  const options: FloorViewOption[] = [];
  for (const lvl of levels) {
    const ids = byLevel.get(lvl)!;
    if (ids.length > 1) {
      options.push({
        key: `level:${lvl}`,
        level: lvl,
        label: `All L${lvl}`,
        floorIds: ids,
      });
    }
  }
  const sortedFloors = [...event.venue.floors].sort((a, b) => {
    if (b.level !== a.level) return b.level - a.level;
    return a.label.localeCompare(b.label);
  });
  for (const f of sortedFloors) {
    const short = f.label.replace(' — Ground Floor', ' G').replace(' — Level ', ' L').replace(' (Ground)', '');
    options.push({
      key: `floor:${f.id}`,
      level: f.level,
      label: short,
      floorIds: [f.id],
    });
  }
  return options;
}

interface FloorElevationProps {
  readonly event: EventConfig;
  readonly model: VenueModel;
  readonly options: readonly FloorViewOption[];
  readonly activeKey: string;
  readonly activeRoute: RouteResult | null;
  readonly suppressedFloorIds: ReadonlySet<FloorId>;
  readonly closedFloorIds: ReadonlySet<FloorId>;
  readonly onSelect: (opt: FloorViewOption) => void;
}

export function FloorElevation({
  event,
  model,
  options,
  activeKey,
  activeRoute,
  suppressedFloorIds,
  closedFloorIds,
  onSelect,
}: FloorElevationProps) {
  const routeFloors = new Set<FloorId>();
  if (activeRoute && activeRoute.status === 'found') {
    for (const nid of activeRoute.nodeIds) {
      const node = model.nodes.get(nid);
      if (node) routeFloors.add(node.floorId);
    }
  }

  return (
    <aside className="elevation-dock" aria-label="Building and floor selection">
      <div className="elevation-head">
        <span className="micro" style={{ color: 'var(--ink-3)' }}>Elevation</span>
        <span className="mono" style={{ fontSize: 10, color: 'var(--ink-3)' }}>
          {event.venue.buildings.length}B · {event.venue.floors.length}F
        </span>
      </div>
      <div className="elevation-list">
        {options.map((opt) => {
          const isCurrent = opt.key === activeKey;
          const hasRoute = opt.floorIds.some((id) => routeFloors.has(id));
          const hasClosure = opt.floorIds.some((id) => closedFloorIds.has(id));
          const hasMissing = opt.floorIds.some((id) => suppressedFloorIds.has(id));
          return (
            <button
              key={opt.key}
              type="button"
              className="elevation-item"
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => onSelect(opt)}
            >
              <span className="elevation-level">L{opt.level}</span>
              <span>{opt.label}</span>
              {(hasRoute || hasClosure || hasMissing) && (
                <span className="elevation-badges">
                  {hasRoute && (
                    <span
                      className="elev-dot"
                      style={{ background: isCurrent ? '#FF8B7A' : 'var(--signal)' }}
                      title="Active route uses this floor"
                    />
                  )}
                  {hasClosure && (
                    <span
                      className="elev-dot"
                      style={{ background: 'var(--signal)', border: '1px solid #fff' }}
                      title="Closed connection on this floor"
                    />
                  )}
                  {hasMissing && (
                    <span
                      className="elev-dot"
                      style={{ background: 'var(--amber)' }}
                      title="Suppressed sign face on this floor"
                    />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
