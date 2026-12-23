import type { Approach, NodeId, SignagePlan, SignageSpecification, SignFaceId } from '../../contracts';
import type { VenueModel } from '../graph';
import { NotImplementedError } from '../not-implemented';

/** Change this whenever the same input would compile to different signs. */
export const COMPILER_VERSION = '1';

export function signFaceId(nodeId: NodeId, approach: Approach): SignFaceId {
  const via = approach.kind === 'edge' ? approach.edgeId : approach.checkpointId;
  return `${nodeId}:${approach.kind}:${via}` as SignFaceId;
}

/** Semantics: docs/CONTRACTS.md, section 5. */
export function compileSignage(_model: VenueModel, _plan: SignagePlan): SignageSpecification {
  throw new NotImplementedError('Signage compilation', 'WM-01E');
}
