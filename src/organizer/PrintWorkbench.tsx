/**
 * Print Workbench — prints ALL compiled sign faces (no batch cap), full changed-only sets
 * including obsolete-sign removal sheets, single-face sheets, and QR checkpoint posters
 * using pure single-path SVG QR codes (ISO 4-module quiet zone, >= 3 cm on sign plates).
 */
import { useMemo } from 'react';
import type { DisruptionReport, EventConfig, SignFace, SignFaceId, SignageSpecification } from '../contracts';
import { checkpointLink } from '../core';
import { BrandMark, DirectionArrow, StepFreeIcon, ToolIcon, TransitionIcon } from '../components/Icons';
import { QrCode } from '../components/QrCode';

export interface PrintConfig {
  readonly mode: 'signs' | 'qr' | 'changed';
  readonly faceId?: SignFaceId;
}

interface PrintWorkbenchProps {
  readonly config: PrintConfig | null;
  readonly event: EventConfig;
  readonly spec: SignageSpecification | null;
  readonly disruption: DisruptionReport | null;
  readonly onChangeMode: (mode: 'signs' | 'qr' | 'changed') => void;
  readonly onClose: () => void;
}

interface PrintableSheet {
  readonly face: SignFace;
  readonly status: string;
  readonly obsolete: boolean;
}

export function PrintWorkbench({
  config,
  event,
  spec,
  disruption,
  onChangeMode,
  onClose,
}: PrintWorkbenchProps) {
  const floors = useMemo(() => new Map(event.venue.floors.map((f) => [f.id, f])), [event.venue.floors]);
  const nodeMap = useMemo(() => new Map(event.venue.nodes.map((n) => [n.id, n])), [event.venue.nodes]);

  const sheetsToPrint = useMemo<readonly PrintableSheet[]>(() => {
    if (!config || !spec) return [];
    if (config.faceId) {
      const single = spec.faces.find((f) => f.id === config.faceId);
      return single ? [{ face: single, status: 'SELECTED FACE', obsolete: false }] : [];
    }
    if (config.mode === 'changed' && disruption) {
      const items: PrintableSheet[] = [];
      for (const d of disruption.signage.faces) {
        if (d.status === 'modified') {
          items.push({ face: d.after, status: 'REPRINT · OUTDATED', obsolete: false });
        } else if (d.status === 'required') {
          items.push({ face: d.after, status: 'NEW SIGN · INSTALL', obsolete: false });
        } else if (d.status === 'obsolete') {
          items.push({ face: d.before, status: 'REMOVE FROM WALL · OBSOLETE', obsolete: true });
        }
      }
      return items;
    }
    return spec.faces.map((f) => {
      const diff = disruption?.signage.faces.find((d) => d.faceId === f.id);
      return {
        face: f,
        status:
          diff?.status === 'modified'
            ? 'REPRINT · OUTDATED'
            : diff?.status === 'required'
              ? 'NEW SIGN · INSTALL'
              : 'CURRENT',
        obsolete: false,
      };
    });
  }, [config, disruption, spec]);

  if (!config) return null;

  const appUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://waymark.example/';

  return (
    <div className="print-overlay" role="dialog" aria-modal="true" aria-label="Printable signage preview">
      <header className="print-toolbar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <BrandMark size={18} />
          <strong style={{ fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Print Workbench ({config.mode === 'qr' ? `${event.checkpoints.length} QR` : `${sheetsToPrint.length} sheets`})
          </strong>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <button type="button" className={config.mode === 'signs' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => onChangeMode('signs')}>
              All Sign Faces ({spec?.faces.length ?? 0})
            </button>
            <button type="button" className={config.mode === 'changed' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => onChangeMode('changed')}>
              Changed Only
            </button>
            <button type="button" className={config.mode === 'qr' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => onChangeMode('qr')}>
              QR Checkpoints ({event.checkpoints.length})
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn btn-signal btn-compact" onClick={() => window.print()}>
            <ToolIcon name="print" size={14} /> Print / Save PDF
          </button>
          <button type="button" className="btn btn-ghost btn-compact" onClick={onClose} aria-label="Close print preview">
            <ToolIcon name="close-x" size={16} />
          </button>
        </div>
      </header>

      <div className="print-host-note no-print">
        Print QR codes from the final production address. Links work on another phone only if this site hosts the published event at <code>public/events/{event.id}.json</code>. Browser edits do not sync across devices.
      </div>

      <div className="print-stage">
        {config.mode === 'qr' ? (
          event.checkpoints.map((cp) => {
            const node = nodeMap.get(cp.nodeId);
            const floor = node ? floors.get(node.floorId) : null;
            const link = checkpointLink(appUrl, event.id, cp.id);
            return (
              <article className="print-sheet" key={cp.id} data-testid="print-face" data-face-id={cp.id}>
                <span className="crop-mark crop-tl" aria-hidden="true" />
                <span className="crop-mark crop-tr" aria-hidden="true" />
                <span className="crop-mark crop-bl" aria-hidden="true" />
                <span className="crop-mark crop-br" aria-hidden="true" />

                <header className="print-head">
                  <div>
                    <div className="micro" style={{ color: 'var(--ink-3)', marginBottom: 4 }}>
                      {event.name} · QR Start Checkpoint
                    </div>
                    <h2 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>{cp.name}</h2>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 4 }}>
                      {floor?.label ?? ''} · Facing: {cp.facing !== null ? `${cp.facing}°` : 'Not recorded'}
                    </div>
                  </div>
                  <div style={{ background: 'var(--ink)', color: 'var(--white)', padding: '6px 10px', fontWeight: 700, letterSpacing: '0.12em', fontSize: 11 }}>
                    WAYMARK
                  </div>
                </header>

                <div className="print-poster-grid">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>
                      Scan to open directions from this exact doorway.
                    </div>
                    <div style={{ fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.45 }}>
                      No GPS tracking or account required. Contains only a public checkpoint ID — never team or attendee information.
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-3)', wordBreak: 'break-all', borderTop: '1px solid var(--concrete)', paddingTop: 10 }}>
                      {link}
                    </div>
                  </div>
                  <QrCode value={link} size={196} label={`QR code for ${cp.name}`} />
                </div>

                <footer className="print-foot">
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>
                    {cp.id} · {spec ? `Compiler ${spec.compilerVersion}` : 'Uncompiled'}
                  </span>
                  <span className="micro" style={{ color: 'var(--ink-3)' }}>
                    {event.origin.kind === 'demonstration' ? 'Demonstration fixture — do not install' : 'Printed from compiler output'}
                  </span>
                </footer>
              </article>
            );
          })
        ) : sheetsToPrint.length === 0 ? (
          <div className="print-sheet" style={{ minHeight: 260, justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {config.mode === 'changed' && !disruption
                ? 'No installed baseline recorded yet.'
                : 'No signs to print for this filter.'}
            </div>
            <div style={{ color: 'var(--ink-3)', fontSize: 13 }}>
              {config.mode === 'changed' && !disruption
                ? 'Record the current compilation as installed in Before & After Diff before printing changed signs.'
                : 'Switch to All Sign Faces to inspect every compiled plate.'}
            </div>
          </div>
        ) : (
          sheetsToPrint.map(({ face, status, obsolete }) => {
            const node = nodeMap.get(face.nodeId);
            const floor = node ? floors.get(node.floorId) : null;
            const qrValue = !obsolete && face.checkpointId ? checkpointLink(appUrl, event.id, face.checkpointId) : null;
            return (
              <article
                className="print-sheet"
                key={`${obsolete ? 'obs' : 'cur'}-${face.id}`}
                data-testid="print-face"
                data-face-id={face.id}
                data-status={obsolete ? 'obsolete' : 'active'}
              >
                <span className="crop-mark crop-tl" aria-hidden="true" />
                <span className="crop-mark crop-tr" aria-hidden="true" />
                <span className="crop-mark crop-bl" aria-hidden="true" />
                <span className="crop-mark crop-br" aria-hidden="true" />

                <header className="print-head">
                  <div>
                    <div className="micro" style={{ color: obsolete ? 'var(--signal-dark)' : 'var(--ink-3)', marginBottom: 4 }}>
                      {event.name} · {floor?.label ?? ''}
                    </div>
                    <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
                      {obsolete ? `REMOVE: ${node?.name ?? face.nodeId}` : node?.name ?? face.nodeId}
                    </h2>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 3 }}>
                      ID: {face.id} · Facing {face.facing !== null ? `${Math.round(face.facing)}°` : 'unrecorded'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <div style={{ background: obsolete ? 'var(--signal)' : 'var(--ink)', color: 'var(--white)', padding: '5px 9px', fontWeight: 700, letterSpacing: '0.12em', fontSize: 10.5 }}>
                      {obsolete ? 'REMOVE' : 'WAYMARK'}
                    </div>
                    <span className={`tag ${obsolete ? 'tag-signal' : status.includes('REPRINT') ? 'tag-amber' : status.includes('NEW') ? 'tag-valid' : ''}`}>
                      {status}
                    </span>
                  </div>
                </header>

                {obsolete && (
                  <div style={{ border: '2px solid var(--signal)', padding: '10px 14px', background: 'var(--signal-soft)', color: 'var(--signal-dark)', fontSize: 13, fontWeight: 600 }}>
                    Removal notice: this sign face is no longer required by the current compilation. Take it down from the wall at {node?.name ?? face.nodeId}.
                  </div>
                )}

                <div className="print-dir-list" style={obsolete ? { opacity: 0.72, textDecoration: 'line-through' } : undefined}>
                  {face.directions.map((dir) => (
                    <div className="print-dir-row" key={dir.outgoingEdgeId}>
                      <div className="print-arrow-box">
                        {dir.transition ? (
                          <TransitionIcon kind={dir.transition.by} size={34} />
                        ) : (
                          <DirectionArrow turn={dir.turn} heading={dir.heading} size={34} />
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {dir.transition && (
                          <div className="micro" style={{ color: 'var(--signal)', fontSize: 10.5 }}>
                            {dir.transition.change === 'up' ? '↑' : '↓'} {dir.transition.by} ·{' '}
                            {floors.get(dir.transition.toFloorId)?.label ?? dir.transition.toFloorId}
                          </div>
                        )}
                        {dir.turn === null && !dir.transition && (
                          <div className="micro" style={{ color: 'var(--amber)' }}>
                            {dir.heading !== null ? `Map bearing ${Math.round(dir.heading)}° (facing unrecorded)` : 'Check map'}
                          </div>
                        )}
                        {dir.items.map((item) => (
                          <div key={`${dir.outgoingEdgeId}-${item.destinationId}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                            <span className="print-dest-name">{item.label}</span>
                            {item.profiles.includes('step-free') && <StepFreeIcon size={22} />}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <footer className="print-foot">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-2)' }}>
                      {face.approach.kind === 'checkpoint' ? `START ${face.approach.checkpointId}` : `APPROACH ${face.approach.edgeId}`}
                    </span>
                    <span className="micro" style={{ color: 'var(--ink-3)' }}>
                      Compiler {spec?.compilerVersion ?? '—'} · {event.origin.kind === 'demonstration' ? 'Demonstration fixture — do not install' : 'Printed from compiler output'}
                    </span>
                  </div>
                  {qrValue && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="micro" style={{ color: 'var(--ink-3)', textAlign: 'right' }}>
                        Scan for<br />directions
                      </span>
                      <QrCode value={qrValue} size={124} label={`QR code for ${face.checkpointId}`} />
                    </div>
                  )}
                </footer>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
