# Release

Checked on 24 December 2026 against `wm-interface` at `b51887e`. Nothing here publishes or
deploys until the owner authorizes it.

## Fix before release (Antigravity)

Fixes 1 to 3 were tried in a throwaway copy and work.

1. **Google Fonts can leave a phone blank.** `index.html` loads a stylesheet from
   `fonts.googleapis.com`. With that server not answering, Go showed nothing for 12 seconds,
   when the test gave up. Remove the three `<link>` tags. The font stacks in `tokens.css`
   already have local fallbacks.
2. **Every phone downloads all four team rosters.** They are in the main script, because Go
   imports two team passes and `App.tsx` imports Studio, which holds the demo project. Load both
   on demand:

   ```ts
   // src/app/App.tsx, rendered inside <Suspense>
   const StudioApp = lazy(() => import('../organizer').then((m) => ({ default: m.StudioApp })));
   // src/attendee/index.tsx, called from the demo buttons
   const { default: text } = await import('../demo/waymark-demo-team-pass-solaris.json?raw');
   ```
3. **An unknown checkpoint gives directions from the wrong place.** Go shows the error, then
   selects the first checkpoint and routes from it. Use `setCheckpointId(null)` and add
   `<option value="" disabled>Choose where you are</option>`, or the list still displays the
   first one. A malformed link (`#/go/kinetica-2027/at/`) also selects it, with no message.
4. **A saved project is not restored unless it is the demo.** Studio loads only the demo's id.
   Open the first entry of `service.projects.list()` (newest first), else the demo.
5. **"Changed only" printing omits signs to take down.** Closing the link corridor makes 6
   signs `obsolete`. Print them as a removal list.
6. **QR margin and size.** The white margin is 2 modules; the QR standard asks for 4. On sign
   faces the code is 74 px, about 2 cm. Use 4 modules and at least 3 cm.
7. **"Verified plate"** is printed on signs of any real venue. Nothing verified them. Remove it.

## Pitfalls

- **Print QR codes from the production address.** They contain the address of the page that
  printed them. From `localhost` or a Vercel preview they are useless on another phone.
- **A closure does not reach phones by itself.** "Publish" in Studio affects that browser only.
  For other phones: export the public event, replace `public/events/kinetica-2027.json`, deploy.
- **A browser that published an event keeps its own copy**, ahead of the deployed file, even
  after "Reset". Test the deployed event in a private window or on another phone.
- **Do not add a catch-all rewrite on Vercel.** The app uses `#` links and needs none.

## Adapt before acceptance (Codex)

On the merged code at `a7798a9`, 38 of 44 browser tests failed. Most fail because the tests look
for names the screens do not have, so they have not yet judged the product. Keep the
assertions; change how they find things.

- Agree these test ids with Antigravity: `map-edge-{id}`, `map-sign-{faceId}`,
  `map-failure-{nodeId}`, `connection-details`, `failure-detail`, `sign-changes`,
  `route-steps`, `team`, `print-face`; also `data-status`, `data-revision` and `data-checkpoint`.
  None exist yet.
- Studio's file input has no label and sits inside a panel tab. Go's needs "Team pass".
- QR codes are SVG; `pixels()` accepts only a canvas or an image.
- "Entry s" is an `<option>`, which Playwright calls hidden: check the select's value.
- `baseline.spec.ts` and "shell checkpoint opens Go" still expect the old placeholders.
- To damage a saved project, cut its text short but keep the first line (the summary).
  `list()` skips a record without one.

## Demo script corrections

`src/core/__tests__/demo-scenarios.test.ts` runs all six scenarios. The engine matches the
document's routes and costs. These statements in `docs/wm-01d/` are wrong:

| Scenario | Say instead |
| --- | --- |
| C, missing sign | 3 journeys get lost: Hack Arena (both profiles) and Mentor Lounge step-free. Workshop Alpha step-free does **not**; it goes past the North Stairs. |
| D, link corridor closed | Reprint 11 signs, take down 6, keep 27; none are new. `n-plaza-east-jct` has no sign, because there is only one way on. |
| E, workshop moved | 20 signs change, 24 stay. |
| Video, 0:54 | Not "every planned journey": 114 of 120 arrive. The other 6 are step-free trips to the Quiet Loft, which has no step-free route. |
| Video, 1:36 | The phone shows the detour only if the changed event was published for it (see Pitfalls). |
| Video, 1:54 | Not "stay in sync": phones need the event published again. |

## Services

The site needs static hosting and nothing else: no server, database, key or environment
variable. Runtime packages are `react`, `react-dom`, `zod` and `qrcode`, all in use; `npm audit`
reports none vulnerable. The lockfile includes the Linux builds that Vercel needs. Google Fonts
is the only outside request, and fix 1 removes it.

## Sequence

Run in `C:\Users\ashwi\Downloads\Projects\Waymark`, on `main`, with a clean `git status`. Stop at
the first failure and return it to the owner of that code.

**1. Engine** (a test, a check script and documents; no engine code changed)

```powershell
git merge --no-ff wm-engine
```

**2. Interface**, once fixes 1 to 3 are committed. If `AI_DISCLOSURE.md` conflicts, keep every row.

```powershell
git merge --no-ff wm-interface
```

**3. Tests.** Codex first merges `main` into `wm-qa` and adapts the tests there.

```powershell
git merge --no-ff wm-qa
```

**4. Clean install, then each check**

```powershell
npm.cmd ci
```
```powershell
npm.cmd run typecheck
```
```powershell
npm.cmd run test
```
```powershell
npm.cmd run build
```
```powershell
npm.cmd run test:browser
```

**5. Public event**, against the production build. Start the preview in one terminal:

```powershell
npm.cmd run preview -- --port 4180 --strictPort
```

In a second one, every line must say `ok`:

```powershell
node examples/check-release.mjs http://localhost:4180/
```

**6. README.** Its status table still says the interface and deployment do not exist. Update it
and commit.

**7. GitHub, after the owner says yes.** First decide:

- Public or private. Everything in the history becomes visible, including `prompts/` and the
  personal email address on the commits. If the account blocks pushes that expose the address,
  GitHub refuses the push.
- Whether to add a licence. There is none, so others may read the code but not reuse it.

```powershell
gh repo create waymark --private --source . --remote origin
```
```powershell
git push -u origin main
```
```powershell
git push origin wm00-baseline
```

Use `--public` instead if the competition requires it. Do not push the other branches.

**8. Vercel, after the owner says yes.** Framework Vite, output `dist`, no variables.

```powershell
vercel link
```
```powershell
vercel deploy --prod
```

Use the project's production address from here on. Preview addresses may ask for a login.

```powershell
node examples/check-release.mjs https://PRODUCTION-ADDRESS/
```

**9. A phone that has never opened the site**, on mobile data, not on the laptop's network:

1. Open Studio **at the production address** on the laptop and show the QR checkpoints.
2. Scan **Registration Desk** with the phone's camera. Go opens there with no login.
3. Choose **Hack Arena**: 83.2 m, five moves and an arrival, starting straight ahead.
4. Choose **Quiet Loft** with step-free on: no confirmed step-free route.
5. Scan one printed code at arm's length.
6. Change the checkpoint in the address to `nope`: an error and no directions.

If the release is bad, `vercel rollback` restores the previous deployment.
