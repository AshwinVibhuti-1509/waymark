import { useState } from 'react';
import type { LayerState } from '../components/VenueCanvas';

interface LayerBarProps {
  readonly layers: LayerState;
  readonly onToggle: (key: keyof LayerState) => void;
  readonly statusMessage: string;
}

const ITEMS: readonly { key: keyof LayerState; label: string }[] = [
  { key: 'spaces', label: 'Spaces' },
  { key: 'graph', label: 'Graph' },
  { key: 'signs', label: 'Signs' },
  { key: 'coverage', label: 'Gaps' },
  { key: 'stepFree', label: 'Step-Free' },
  { key: 'teams', label: 'Teams' },
  { key: 'grid', label: 'Grid' },
];

export function LayerBar({ layers, onToggle, statusMessage }: LayerBarProps) {
  const [legendOpen, setLegendOpen] = useState(false);

  return (
    <div className="layer-bar">
      <div className="layer-pills" role="group" aria-label="Map layers">
        {ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className="layer-pill"
            aria-pressed={layers[item.key]}
            onClick={() => onToggle(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }} role="status">
          {statusMessage}
        </span>
        <button
          type="button"
          className="layer-pill"
          aria-pressed={legendOpen}
          onClick={() => setLegendOpen((v) => !v)}
        >
          Legend
        </button>
      </div>

      {legendOpen && (
        <div className="legend-popover" role="region" aria-label="Map symbology legend">
          <div className="insp-head" style={{ marginBottom: 8 }}>
            <span className="insp-title">Map Legend</span>
            <button type="button" className="btn btn-compact" onClick={() => setLegendOpen(false)}>
              Close
            </button>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 20, height: 4, background: 'var(--signal)' }} /></span>
            <span>Active computed route</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 20, height: 0, borderTop: '3px dashed var(--signal)' }} /></span>
            <span>Closed edge / previous route ghost</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 20, height: 0, borderTop: '2.5px dashed var(--amber)' }} /></span>
            <span>Unverified step-free status (?)</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 12, height: 12, background: 'var(--ink)', color: '#fff', fontSize: 8, display: 'grid', placeItems: 'center', fontWeight: 700 }}>S</span></span>
            <span>Valid physical sign face</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 12, height: 12, background: 'var(--amber)', color: '#fff', fontSize: 8, display: 'grid', placeItems: 'center', fontWeight: 700 }}>Δ</span></span>
            <span>Outdated / modified sign (reprint)</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 12, height: 12, background: 'var(--valid)', color: '#fff', fontSize: 8, display: 'grid', placeItems: 'center', fontWeight: 700 }}>+</span></span>
            <span>Required new sign face</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 12, height: 12, background: 'var(--signal-soft)', border: '1.5px dashed var(--signal)', color: 'var(--signal)', fontSize: 8, display: 'grid', placeItems: 'center', fontWeight: 700 }}>?</span></span>
            <span>Suppressed / missing sign beacon</span>
          </div>
          <div className="legend-row">
            <span className="legend-swatch"><span style={{ width: 14, height: 9, background: 'var(--team)' }} /></span>
            <span>Team workspace / voluntary meeting point</span>
          </div>
        </div>
      )}
    </div>
  );
}
