import type { EventConfig } from './event';
import type { GeographyDocument } from './geography';
import type { SignagePlan } from './signage';
import type { Team, TeamPass } from './team';
import type { IsoDateTime } from './units';
import type { ValidationIssue } from './validation';

/* The JSON documents WAYMARK reads and writes. A fourth, optional one is in geography.ts. They hold source data only;
 * computed results are always recomputed. */

export type PublicationState =
  | { readonly status: 'unpublished' }
  | { readonly status: 'published'; readonly revision: number; readonly publishedAt: IsoDateTime };

/**
 * The inputs from which the signs now on the walls were compiled. Compilation is
 * deterministic, so compiling this again reproduces them; comparing that with the
 * current compilation shows which physical signs are outdated.
 */
export interface InstalledSignage {
  readonly recordedAt: IsoDateTime;
  /** If this differs from COMPILER_VERSION, warn that the comparison may be inexact. */
  readonly compilerVersion: string;
  readonly event: EventConfig;
  readonly plan: SignagePlan;
}

/** The organizer's complete working file. PRIVATE: it contains every team. */
export interface ProjectDocument {
  readonly format: 'waymark.project';
  readonly schemaVersion: 1;
  readonly event: EventConfig;
  readonly plan: SignagePlan;
  readonly installed: InstalledSignage | null;
  readonly publication: PublicationState;
  readonly teams: readonly Team[];
}

/** What every attendee may read. It has no field that could carry team data. */
export interface PublishedEventDocument {
  readonly format: 'waymark.event';
  readonly schemaVersion: 1;
  readonly revision: number;
  readonly publishedAt: IsoDateTime;
  readonly event: EventConfig;
}

/** Handed to one team. Whoever holds the file can read it: it is not a login. */
export interface TeamPassDocument {
  readonly format: 'waymark.team-pass';
  readonly schemaVersion: 1;
  readonly pass: TeamPass;
}

export type WaymarkDocument = ProjectDocument | PublishedEventDocument | TeamPassDocument | GeographyDocument;
export type DocumentFormat = WaymarkDocument['format'];

/**
 * ok: false  the text is not a readable document of this format.
 * ok: true   it has the right shape. `issues` may still contain errors, e.g. a
 *            dangling reference in an unfinished draft: open it for editing, but
 *            do not compile or publish it.
 */
export type ParseResult<D extends WaymarkDocument> =
  | { readonly ok: true; readonly document: D; readonly issues: readonly ValidationIssue[] }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };
