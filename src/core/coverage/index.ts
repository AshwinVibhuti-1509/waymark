import type { CoverageQuery, CoverageResult, SignageSpecification } from '../../contracts';
import type { VenueModel } from '../graph';
import { NotImplementedError } from '../not-implemented';

/** Walks the modeled visitor through the signs. Semantics: docs/CONTRACTS.md, section 6. */
export function checkCoverage(
  _model: VenueModel,
  _signage: SignageSpecification,
  _query: CoverageQuery,
): CoverageResult {
  throw new NotImplementedError('Navigation coverage', 'WM-01E');
}
