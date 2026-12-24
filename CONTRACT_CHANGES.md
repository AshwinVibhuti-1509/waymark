# Contract changes since `wm00-baseline`

| # | Change | Kind | Who is affected |
| --- | --- | --- | --- |
| 1 | `NavigationFailure` gained `unknown-checkpoint` and `unknown-destination`. A plan can name something that was deleted, and the coverage check had no honest way to say so. | Addition | Antigravity, Codex: an exhaustive `switch` needs two more cases, or use `explainNavigationFailure` |
| 2 | `buildVenueModel`, `validateEvent`, `validateProject` and `publishProject` also check shape and ranges, not only references. An in-memory edit such as `cost: NaN` used to pass. | Stricter | Antigravity: a form value that is out of range now gives an `invalid-shape` issue |
| 3 | New exports: `onwardOptions`, `Connection`, `explainRouteFailure`, `explainNavigationFailure`. | Addition | Nobody has to act |
| 4 | `NotImplementedError` is gone, because nothing throws it any more. | Removal | Antigravity: delete any handling of it |
