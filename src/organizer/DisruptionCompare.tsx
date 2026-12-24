import { useMemo, useState } from 'react';
import type { DisruptionReport, EventConfig, Floor, FloorId, SignDifference } from '../contracts';
import { SignFaceCard } from '../components/SignFaceCard';
import { ToolIcon } from '../components/Icons';

interface DisruptionCompareProps {
  readonly open: boolean;
  readonly event: EventConfig;
  readonly hasInstalled: boolean;
  readonly compilerVersionMismatch: boolean;
  readonly disruption: DisruptionReport | null;
  readonly linkClosed: boolean;
  readonly onToggleLinkClosure: () => void;
  readonly onRecordInstalled: () => void;
  readonly onPrintChanged: () => void;
  readonly onClose: () => void;
}

type DiffFilter = 'changes' | 'modified' | 'required' | 'obsolete' | 'all';

export function DisruptionCompare({
  open,
  event,
  hasInstalled,
  compilerVersionMismatch,
  disruption,
  linkClosed,
  onToggleLinkClosure,
  onRecordInstalled,
  onPrintChanged,
  onClose,
}: DisruptionCompareProps) {
  const [filter, setFilter] = useState<DiffFilter>('changes');
  const floors = useMemo<ReadonlyMap<FloorId, Floor>>(
    () => new Map(event.venue.floors.map((f) => [f.id, f])),
    [event.venue.floors],
  );
  const nodeNames = useMemo(
    () => new Map(event.venue.nodes.map((n) => [n.id, n.name])),
    [event.venue.nodes],
  );

  const counts = useMemo(() => {
    const out = { unchanged: 0, modified: 0, required: 0, obsolete: 0 };
    if (!disruption) return out;
    for (const f of disruption.signage.faces) out[f.status] += 1;
    return out;
  }, [disruption]);

  const filtered = useMemo<readonly SignDifference[]>(() => {
    if (!disruption) return [];
    if (filter === 'all') return disruption.signage.faces;
    if (filter === 'changes') return disruption.signage.faces.filter((f) => f.status !== 'unchanged');
    return disruption.signage.faces.filter((f) => f.status === filter);
  }, [disruption, filter]);

  if (!open) return null;

  return (
    <div
      className="diff-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Before and after signage comparison"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="diff-sheet">
        <header className="diff-sheet-head">
          <div>
            <div className="eyebrow">Installed Wall Signage vs. Current Compilation</div>
            <h2 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 700 }}>
              Before &amp; After Signage Diff
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {event.venue.edges.some((e) => e.id === 'e-link-corridor') && (
              <button
                type="button"
                className={linkClosed ? 'btn btn-compact' : 'btn btn-signal btn-compact'}
                onClick={onToggleLinkClosure}
              >
                {linkClosed ? 'Reopen Covered Link' : 'Close Covered Link Corridor'}
              </button>
            )}
            <button type="button" className="btn btn-compact" onClick={onRecordInstalled}>
              Record current as installed
            </button>
            <button type="button" className="btn btn-primary btn-compact" onClick={onPrintChanged} disabled={!disruption}>
              <ToolIcon name="print" size={14} /> Print changed signs
            </button>
            <button type="button" className="btn btn-ghost btn-compact" onClick={onClose} aria-label="Close diff overlay">
              <ToolIcon name="close-x" size={16} />
            </button>
          </div>
        </header>

        <div className="diff-sheet-body" data-testid="sign-changes">
          {!hasInstalled && (
            <div className="insp-card" data-alert="amber">
              <strong>No installed baseline recorded yet.</strong>
              <div style={{ fontSize: 12 }}>
                Click <strong>Record current as installed</strong> before making corridor closures or edits so <code>assessDisruption</code> can compute which physical signs became outdated, required, or obsolete.
              </div>
            </div>
          )}

          {compilerVersionMismatch && (
            <div className="insp-card" data-alert="amber">
              <strong>Compiler version changed since snapshot.</strong> The recorded wall baseline was compiled with a different version; comparison may be inexact.
            </div>
          )}

          {disruption && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 8 }}>
                <div className="kpi-box">
                  <div className="kpi-val" data-tone={counts.modified > 0 ? 'amber' : undefined}>{counts.modified}</div>
                  <div className="kpi-lbl">Outdated (Reprint)</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-val" data-tone={counts.required > 0 ? 'valid' : undefined}>{counts.required}</div>
                  <div className="kpi-lbl">Required (New)</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-val">{counts.obsolete}</div>
                  <div className="kpi-lbl">Obsolete (Remove)</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-val">{counts.unchanged}</div>
                  <div className="kpi-lbl">Valid on Wall</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-val" data-tone={disruption.journeys.length > 0 ? 'signal' : undefined}>
                    {disruption.journeys.length}
                  </div>
                  <div className="kpi-lbl">Affected Journeys</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    ['changes', `Changes only (${counts.modified + counts.required + counts.obsolete})`],
                    ['modified', `Modified (${counts.modified})`],
                    ['required', `Required (${counts.required})`],
                    ['obsolete', `Obsolete (${counts.obsolete})`],
                    ['all', `All faces (${disruption.signage.faces.length})`],
                  ] as readonly [DiffFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={filter === key ? 'btn btn-primary btn-compact' : 'btn btn-compact'}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {disruption.unreachableDestinationIds.length > 0 && (
                <div className="insp-card" data-alert="signal">
                  <div className="micro" style={{ color: 'var(--signal-dark)' }}>
                    Newly unreachable destinations (standard profile)
                  </div>
                  <div style={{ fontSize: 12.5 }}>
                    {disruption.unreachableDestinationIds
                      .map((id) => event.destinations.find((d) => d.id === id)?.name ?? id)
                      .join(', ')}
                  </div>
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="diff-empty-slot">
                  All physical signs match the recorded installed baseline. Close a corridor or suppress a sign to compute a delta.
                </div>
              ) : (
                filtered.map((diff) => {
                  const changedSet = diff.status === 'modified' ? new Set(diff.destinationIds) : undefined;
                  return (
                    <section className="diff-compare-row" key={diff.faceId}>
                      <div className="insp-row" style={{ flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span
                            className={`tag ${
                              diff.status === 'modified'
                                ? 'tag-amber'
                                : diff.status === 'required'
                                  ? 'tag-valid'
                                  : diff.status === 'obsolete'
                                    ? ''
                                    : 'tag-ink'
                            }`}
                          >
                            {diff.status}
                          </span>
                          <span className="mono" style={{ fontSize: 11.5, fontWeight: 600 }}>
                            {diff.faceId}
                          </span>
                        </div>
                        {diff.status === 'modified' && (
                          <span style={{ fontSize: 11.5, color: 'var(--amber)' }}>
                            {diff.destinationIds.length} destination{diff.destinationIds.length === 1 ? '' : 's'} changed
                          </span>
                        )}
                      </div>

                      <div className="diff-cols">
                        <div>
                          <div className="micro" style={{ color: 'var(--ink-3)', marginBottom: 4 }}>Before (Installed)</div>
                          {diff.status === 'required' ? (
                            <div className="diff-empty-slot">No sign installed here yet.</div>
                          ) : (
                            <SignFaceCard
                              face={diff.before}
                              nodeName={nodeNames.get(diff.before.nodeId)}
                              floors={floors}
                              status={diff.status === 'obsolete' ? 'obsolete' : diff.status === 'modified' ? 'modified' : 'valid'}
                              statusLabel={diff.status === 'obsolete' ? 'Remove from wall' : 'Previous print'}
                              changedDestIds={changedSet}
                            />
                          )}
                        </div>
                        <div>
                          <div className="micro" style={{ color: 'var(--ink-3)', marginBottom: 4 }}>After (Current Compilation)</div>
                          {diff.status === 'obsolete' ? (
                            <div className="diff-empty-slot">Sign no longer required.</div>
                          ) : (
                            <SignFaceCard
                              face={diff.after}
                              nodeName={nodeNames.get(diff.after.nodeId)}
                              floors={floors}
                              status={diff.status === 'required' ? 'required' : 'valid'}
                              statusLabel={diff.status === 'required' ? 'Print & install' : 'Updated print'}
                              changedDestIds={changedSet}
                            />
                          )}
                        </div>
                      </div>
                    </section>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
