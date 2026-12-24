/**
 * Thin suggestion-freshness wrapper around canonical `matchPosition`.
 * All routing, lead-edge distance math, and progress initialization come directly
 * from `src/core` (`findAlternativesFrom`, `findWalkFrom`, `updateProgress`, `guidance`).
 */
import type { PositionFix, PositionMatch } from '../contracts';
import { matchPosition, type GeoModel } from '../core';

export type CheckedSuggestion =
  | { readonly state: 'none' }
  | { readonly state: 'dismissed' }
  | { readonly state: 'matched'; readonly match: Extract<PositionMatch, { status: 'matched' }> }
  | { readonly state: 'rejected'; readonly match: Extract<PositionMatch, { status: 'rejected' }> };

/**
 * Evaluates a position fix at `now` while respecting both user dismissal and
 * canonical `match.expiresAt`. Always call with the current wall clock right before
 * allowing a suggestion to replace a confirmed origin.
 */
export function evaluatePositionSuggestion(
  geo: GeoModel | null,
  fix: PositionFix | null,
  now: number,
  dismissedFixAt: number | null,
): CheckedSuggestion {
  if (!geo || !fix) return { state: 'none' };
  if (dismissedFixAt !== null && fix.takenAt === dismissedFixAt) return { state: 'dismissed' };
  const match = matchPosition(geo, fix, now);
  if (match.status === 'matched') {
    if (now >= match.expiresAt) {
      return { state: 'rejected', match: { status: 'rejected', reason: { code: 'stale' } } };
    }
    return { state: 'matched', match };
  }
  return { state: 'rejected', match };
}
