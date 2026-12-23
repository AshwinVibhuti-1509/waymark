import type {
  DisruptionReport,
  EventConfig,
  Result,
  SignageDifference,
  SignagePlan,
  SignageSpecification,
  VenueChange,
} from '../../contracts';
import type { VenueModel } from '../graph';
import { NotImplementedError } from '../not-implemented';

/** Applies changes in order to a copy. Fails as a whole if any change does not apply. */
export function applyVenueChanges(_event: EventConfig, _changes: readonly VenueChange[]): Result<EventConfig> {
  throw new NotImplementedError('Applying venue changes', 'WM-01E');
}

export function compareSignage(_before: SignageSpecification, _after: SignageSpecification): SignageDifference {
  throw new NotImplementedError('Signage comparison', 'WM-01E');
}

export interface SignageInput {
  readonly model: VenueModel;
  readonly plan: SignagePlan;
}

/** Compiles both sides and compares them. Semantics: docs/CONTRACTS.md, section 7. */
export function assessDisruption(_before: SignageInput, _after: SignageInput): DisruptionReport {
  throw new NotImplementedError('Disruption assessment', 'WM-01E');
}
