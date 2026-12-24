/** Hard limits, checked before any computation. */
export const LIMITS = {
  /** As UTF-8. Check File.size against this before reading; the parser checks again. */
  documentBytes: 2_000_000,
  idLength: 64,
  nameLength: 120,
  textLength: 1_000,
  coordinate: 100_000,
  edgeCost: 1_000_000,
  measurement: 100_000,
  buildings: 50,
  floors: 100,
  spaces: 1_000,
  nodes: 2_000,
  edges: 5_000,
  outlinePoints: 200,
  destinations: 300,
  activities: 500,
  checkpoints: 100,
  notices: 200,
  changesPerNotice: 50,
  overrides: 1_000,
  keywords: 20,
  teams: 300,
  membersPerTeam: 20,
} as const;

export type ValidationCode =
  /* The text could not be read as a WAYMARK document. */
  | 'too-large'
  | 'malformed-json'
  | 'wrong-format'
  | 'unsupported-version'
  /** Wrong type, missing or unknown field, non-finite number, value out of range. */
  | 'invalid-shape'
  /* The document is readable but contradicts itself. */
  | 'duplicate-id'
  | 'missing-reference'
  | 'self-connection'
  | 'level-change-kind'
  | 'level-change-geometry'
  | 'step-free-contradiction'
  | 'invalid-time-range'
  | 'real-person-in-demonstration'
  /* An outdoor node has no verified coordinates, so positions cannot be matched. */
  | 'missing-coordinates'
  /** Too far from the rest, or farther apart than the measured walking distance. */
  | 'implausible-coordinates'
  /* Usable, but probably not intended. */
  /** The override no longer fits the venue. The compiler ignores it. */
  | 'stale-override'
  | 'coincident-nodes'
  | 'isolated-node'
  | 'activity-at-disabled-destination';

export interface ValidationIssue {
  readonly code: ValidationCode;
  /** An 'error' prevents compilation and publication; a 'warning' does not. */
  readonly severity: 'error' | 'warning';
  /** Location in the document, e.g. ['event', 'venue', 'edges', 3, 'from']. */
  readonly path: readonly (string | number)[];
  readonly message: string;
}

/** For operations that yield either a value or a list of issues. */
export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };
