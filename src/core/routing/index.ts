import type { RouteQuery, RouteResult } from '../../contracts';
import type { VenueModel } from '../graph';
import { NotImplementedError } from '../not-implemented';

/**
 * The cheapest route. Ties: fewer edges first, then the smaller edge id at the first
 * point where the candidates differ. Semantics: docs/CONTRACTS.md, section 4.
 */
export function findRoute(_model: VenueModel, _query: RouteQuery): RouteResult {
  throw new NotImplementedError('Routing', 'WM-01E');
}
