# Contract changes since `wm00-baseline`

| # | Change | Kind | Who is affected |
| --- | --- | --- | --- |
| 1 | `NavigationFailure` gained `unknown-checkpoint` and `unknown-destination`. A plan can name something that was deleted, and the coverage check had no honest way to say so. | Addition | Antigravity, Codex: an exhaustive `switch` needs two more cases, or use `explainNavigationFailure` |
| 2 | `buildVenueModel`, `validateEvent`, `validateProject` and `publishProject` also check shape and ranges, not only references. An in-memory edit such as `cost: NaN` used to pass. | Stricter | Antigravity: a form value that is out of range now gives an `invalid-shape` issue |
| 3 | New exports: `onwardOptions`, `Connection`, `explainRouteFailure`, `explainNavigationFailure`. | Addition | Nobody has to act |
| 4 | `NotImplementedError` is gone, because nothing throws it any more. | Removal | Antigravity: delete any handling of it |

## Branch `wm-navigation` only (WM-03N)

Not in `main` until the owner decides. Existing documents and results are unchanged.

| # | Change | Kind | Who is affected |
| --- | --- | --- | --- |
| 5 | New files `contracts/geography.ts` and `contracts/navigation.ts`; `GeographyDocument` joins the `WaymarkDocument` union. | Addition | Nobody has to act; an exhaustive `switch` on `format` needs one more case |
| 6 | `ValidationCode` gained `missing-coordinates` and `implausible-coordinates`. | Addition | The same, for a `switch` on `code` |
| 7 | New exports in `core`, listed in `docs/NAVIGATION.md`. | Addition | Nobody has to act |
| 8 | New `findWalkFrom` and `findAlternativesFrom`: the whole walk, starting with the path the visitor is on, together with its `progress`, and with statuses of their own for `already-there` and `near-destination`. They replace `findRouteFrom`, which loses the metres up to the end of that path (WM-04Q-R1). `findRouteFrom` itself is unchanged. | Addition | Antigravity: `docs/NAVIGATION.md`, section 4 |
| 9 | `matchPosition` also returns `expiresAt` and, for a node, `place.within`. | Addition | Antigravity: use them |
| 10 | `startProgress` and the `confirmed-at` event accept the time. Readings older than it are ignored. | Addition | Antigravity: always pass it when positions are in use |
| 11 | `CampusDetails` accepts `description` and `unmeasured: 'equal' \| 'drawn'`; `costBasis` may be `'drawn'`. The default is unchanged. | Addition | Antigravity: a `switch` on `costBasis` needs one more case |
| 12 | `importCampus` accepts `courses`: bends on the map by connection id. | Addition | Antigravity: pass `geometry.courses` for RVCE |
