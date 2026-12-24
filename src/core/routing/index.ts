import type { RouteQuery, RouteResult } from '../../contracts';
import type { VenueModel } from '../graph';
import { RoutePlanner } from './planner';

export { findAlternatives, type AlternativeOptions } from './alternatives';

/**
 * The cheapest route. Ties: fewer edges first, then the smaller edge id at the first
 * point where the candidates differ. Semantics: docs/CONTRACTS.md, section 4.
 */
export function findRoute(model: VenueModel, query: RouteQuery): RouteResult {
  return new RoutePlanner(model).find(query);
}
