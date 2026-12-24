/**
 * Reusable Swiss architectural SignFace plate for Inspector, Diff Compare, and Print previews.
 */
import type { DestinationId, Floor, FloorId, SignFace } from '../contracts';
import { DirectionArrow, StepFreeIcon, TransitionIcon } from './Icons';

interface SignFaceCardProps {
  readonly face: SignFace;
  readonly nodeName?: string;
  readonly floors: ReadonlyMap<FloorId, Floor>;
  readonly status?: 'valid' | 'modified' | 'required' | 'obsolete' | 'conflict';
  readonly statusLabel?: string;
  readonly changedDestIds?: ReadonlySet<DestinationId>;
}

const DEFAULT_STATUS_LABELS: Record<'valid' | 'modified' | 'required' | 'obsolete' | 'conflict', string> = {
  valid: 'Valid Face',
  modified: 'Outdated · Reprint',
  required: 'New · Print',
  obsolete: 'Obsolete · Remove',
  conflict: 'Conflict',
};

export function SignFaceCard({
  face,
  nodeName,
  floors,
  status = 'valid',
  statusLabel,
  changedDestIds,
}: SignFaceCardProps) {
  return (
    <article className="sign-face" data-status={status} aria-label={`Sign face ${face.id}`}>
      <header className="sign-face-head">
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {nodeName ?? face.nodeId}
        </span>
        <span>{statusLabel ?? DEFAULT_STATUS_LABELS[status]}</span>
      </header>

      <div>
        {face.directions.map((dir) => (
          <div className="sign-dir-row" key={`${face.id}-${dir.outgoingEdgeId}`}>
            <div
              className="sign-dir-arrow"
              title={
                dir.turn !== null
                  ? `Turn: ${dir.turn}`
                  : dir.transition
                    ? `${dir.transition.change} via ${dir.transition.by}`
                    : dir.heading !== null
                      ? `Map bearing: ${Math.round(dir.heading)}° (facing unknown)`
                      : 'Direction unknown'
              }
            >
              {dir.transition ? (
                <TransitionIcon kind={dir.transition.by} size={20} />
              ) : (
                <DirectionArrow turn={dir.turn} heading={dir.heading} size={20} />
              )}
            </div>
            <div className="sign-dir-items">
              {dir.transition && (
                <div className="micro" style={{ color: 'var(--ink-3)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>{dir.transition.change === 'up' ? '↑' : '↓'}</span>
                  <span>
                    {dir.transition.by} · {floors.get(dir.transition.toFloorId)?.label ?? dir.transition.toFloorId}
                  </span>
                </div>
              )}
              {dir.turn === null && !dir.transition && (
                <div className="micro" style={{ color: 'var(--amber)' }}>
                  {dir.heading !== null ? `Map bearing ${Math.round(dir.heading)}° · facing unknown` : 'Facing unknown'}
                </div>
              )}
              {dir.items.map((item) => {
                const isChanged = changedDestIds?.has(item.destinationId) ?? false;
                const stepFreeOk = item.profiles.includes('step-free');
                const stepFreeOnly = stepFreeOk && !item.profiles.includes('standard');
                return (
                  <div
                    className="sign-dest-line"
                    data-diff={isChanged ? 'changed' : undefined}
                    key={`${dir.outgoingEdgeId}-${item.destinationId}`}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      {item.label}
                      {item.source === 'override' && <span className="tag tag-amber">Override</span>}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: stepFreeOk ? 'var(--valid)' : 'var(--ink-3)' }}>
                      {stepFreeOk && <StepFreeIcon size={13} />}
                      {stepFreeOnly && <span className="micro">SF</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <footer className="sign-face-foot">
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {face.approach.kind === 'checkpoint' ? `START ${face.approach.checkpointId}` : `VIA ${face.approach.edgeId}`}
        </span>
        <span>{face.facing !== null ? `${Math.round(face.facing)}°` : 'NO FACING'}</span>
      </footer>
    </article>
  );
}
