import { useEffect, useState } from 'react';
import type { Approach, CoverageResult, EventConfig, NodeId, VisitorWalk } from '../contracts';
import { explainNavigationFailure, type VenueModel } from '../core';

interface LostVisitorPanelProps {
  readonly event: EventConfig;
  readonly model: VenueModel;
  readonly coverage: CoverageResult | null;
  readonly activeWalk: VisitorWalk | null;
  readonly walkStepIndex: number;
  readonly onSelectWalk: (walk: VisitorWalk | null) => void;
  readonly onStepChange: (index: number) => void;
  readonly onJumpToNode: (nodeId: NodeId) => void;
  readonly onRestoreSuppressed: (nodeId: NodeId, approach: Approach) => void;
}

export function LostVisitorPanel({
  event,
  model,
  coverage,
  activeWalk,
  walkStepIndex,
  onSelectWalk,
  onStepChange,
  onJumpToNode,
  onRestoreSuppressed,
}: LostVisitorPanelProps) {
  const [playing, setPlaying] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!playing || !activeWalk) return;
    if (walkStepIndex >= activeWalk.steps.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = walkStepIndex + 1;
      onStepChange(next);
      if (next < activeWalk.steps.length) {
        onJumpToNode(activeWalk.steps[next]!.nodeId);
      } else if (activeWalk.outcome.status === 'failed') {
        const f = activeWalk.outcome.failure;
        if (f.code === 'missing-direction' || f.code === 'conflicting-directions' || f.code === 'blocked' || f.code === 'dead-end') {
          onJumpToNode(f.nodeId);
        } else if (f.code === 'loop' && f.cycleNodeIds[0]) {
          onJumpToNode(f.cycleNodeIds[0]);
        }
      }
    }, 680);
    return () => window.clearTimeout(timer);
  }, [activeWalk, onJumpToNode, onStepChange, playing, walkStepIndex]);

  if (!coverage) {
    return (
      <div className="insp-card" data-alert="signal" style={{ fontSize: 12 }}>
        Fix venue validation errors before running the Lost Visitor Test.
      </div>
    );
  }

  const failures = coverage.walks.filter((w) => w.outcome.status === 'failed');
  const total = coverage.walks.length;
  const pct = total > 0 ? Math.round((coverage.arrivedCount / total) * 100) : 0;
  const list = showAll ? coverage.walks : failures;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="kpi-pair">
        <div className="kpi-box">
          <div className="kpi-val" data-tone={pct === 100 ? 'valid' : 'amber'}>{pct}%</div>
          <div className="kpi-lbl">Arrived ({coverage.arrivedCount}/{total})</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-val" data-tone={failures.length > 0 ? 'signal' : 'valid'}>{failures.length}</div>
          <div className="kpi-lbl">Failed Walks</div>
        </div>
      </div>

      <div style={{ fontSize: 11.5, color: 'var(--ink-3)', lineHeight: 1.4 }}>
        Deterministic check from <code>checkCoverage</code> across every planned checkpoint × destination × profile. It is not a prediction of human behavior.
      </div>

      {activeWalk && (
        <div className="insp-card" data-alert={activeWalk.outcome.status === 'failed' ? 'signal' : undefined}>
          <div className="insp-row">
            <span className="micro">Active Walk Playback</span>
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => {
                setPlaying(false);
                onSelectWalk(null);
              }}
            >
              Clear
            </button>
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>
            {model.checkpoints.get(activeWalk.checkpointId)?.name ?? activeWalk.checkpointId} →{' '}
            {model.destinations.get(activeWalk.destinationId)?.name ?? activeWalk.destinationId}
          </div>
          <div className="insp-row">
            <span className="tag">{activeWalk.profile}</span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
              Step {Math.min(walkStepIndex, activeWalk.steps.length)} / {activeWalk.steps.length}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-compact"
              onClick={() => {
                if (walkStepIndex >= activeWalk.steps.length) onStepChange(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? 'Pause' : walkStepIndex >= activeWalk.steps.length ? 'Replay' : 'Play'}
            </button>
            <button
              type="button"
              className="btn btn-compact"
              disabled={walkStepIndex <= 0}
              onClick={() => {
                setPlaying(false);
                const prev = Math.max(0, walkStepIndex - 1);
                onStepChange(prev);
                if (activeWalk.steps[prev]) onJumpToNode(activeWalk.steps[prev]!.nodeId);
              }}
            >
              Prev
            </button>
            <button
              type="button"
              className="btn btn-compact"
              disabled={walkStepIndex >= activeWalk.steps.length}
              onClick={() => {
                setPlaying(false);
                const next = Math.min(activeWalk.steps.length, walkStepIndex + 1);
                onStepChange(next);
                if (next < activeWalk.steps.length) {
                  onJumpToNode(activeWalk.steps[next]!.nodeId);
                } else if (activeWalk.outcome.status === 'failed') {
                  const f = activeWalk.outcome.failure;
                  if (f.code === 'missing-direction' || f.code === 'conflicting-directions' || f.code === 'blocked' || f.code === 'dead-end') {
                    onJumpToNode(f.nodeId);
                  } else if (f.code === 'loop' && f.cycleNodeIds[0]) {
                    onJumpToNode(f.cycleNodeIds[0]);
                  }
                }
              }}
            >
              Step
            </button>
          </div>

          {activeWalk.outcome.status === 'failed' && (
            <div style={{ borderTop: '1px solid var(--signal-border)', paddingTop: 8, fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: 'var(--signal-dark)', marginBottom: 4 }}>
                {activeWalk.outcome.failure.code.replace(/-/g, ' ')}
              </div>
              <div style={{ color: 'var(--ink-2)', marginBottom: 8 }}>
                {explainNavigationFailure(model, activeWalk.outcome.failure)}
              </div>
              {activeWalk.outcome.failure.code === 'missing-direction' && activeWalk.outcome.failure.signFaceId === null && (
                <button
                  type="button"
                  className="btn btn-signal btn-compact"
                  onClick={() => {
                    if (activeWalk.outcome.status === 'failed' && activeWalk.outcome.failure.code === 'missing-direction') {
                      onRestoreSuppressed(activeWalk.outcome.failure.nodeId, activeWalk.outcome.failure.approach);
                    }
                  }}
                >
                  Restore suppressed sign
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="insp-row">
        <span className="insp-title">{showAll ? `All Walks (${total})` : `Failures (${failures.length})`}</span>
        <button type="button" className="btn btn-compact" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Failures only' : 'Show all'}
        </button>
      </div>

      {!showAll && failures.length === 0 && (
        <div className="insp-card" style={{ borderColor: 'var(--valid)', background: 'var(--valid-soft)' }}>
          <div style={{ fontWeight: 700, color: 'var(--valid)', fontSize: 12.5 }}>All walks arrived</div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>
            Every tested journey resolves cleanly from compiled signs without missing directions, loops, conflicts, or blocked steps.
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {list.map((walk, idx) => {
          const isFailed = walk.outcome.status === 'failed';
          const destName = event.destinations.find((d) => d.id === walk.destinationId)?.name ?? walk.destinationId;
          return (
            <button
              key={`${walk.checkpointId}-${walk.destinationId}-${walk.profile}-${idx}`}
              type="button"
              className="insp-card"
              data-alert={isFailed ? 'signal' : undefined}
              style={{ textAlign: 'left', width: '100%' }}
              onClick={() => {
                setPlaying(false);
                onSelectWalk(walk);
                onStepChange(isFailed ? walk.steps.length : 0);
                if (isFailed && walk.outcome.status === 'failed') {
                  const f = walk.outcome.failure;
                  if (f.code === 'missing-direction' || f.code === 'conflicting-directions' || f.code === 'blocked' || f.code === 'dead-end') {
                    onJumpToNode(f.nodeId);
                  } else if (f.code === 'loop' && f.cycleNodeIds[0]) {
                    onJumpToNode(f.cycleNodeIds[0]);
                  }
                } else if (walk.steps[0]) {
                  onJumpToNode(walk.steps[0].nodeId);
                }
              }}
            >
              <div className="insp-row" style={{ width: '100%' }}>
                <span style={{ fontWeight: 600, fontSize: 12 }}>{destName}</span>
                <span className={`tag ${isFailed ? 'tag-signal' : 'tag-valid'}`}>
                  {isFailed && walk.outcome.status === 'failed' ? walk.outcome.failure.code : 'arrived'}
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>
                {walk.checkpointId} · {walk.profile} · {walk.steps.length} steps
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
