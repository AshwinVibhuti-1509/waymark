# Release

`v1.0.0-rc.1` (`3ca6745`) is the stable candidate, live since 24 December 2026, 09:03 IST:

- <https://waymark-seven-zeta.vercel.app>, deployment `dpl_AdHeCT78B3pRsYZsK2znN43x5tho`
- Checked there: the release check (8 of 8), all 78 browser tests, 134 PDF pages with 28 QR codes
  that lead to this address, and all six checkpoint links on a fresh emulated phone. The script and
  style files are byte for byte those of the verified local build.

## Version 1.2.1

Appearance only: Antigravity's final polish of 1.2.0 with the owner's palette. Places, routes, events, stored
data and addresses are the same.

## Version 1.2.0

Two roles instead of three tools: Participant (Explore, Tasks) and Host (Activities, Progress, Toolkit,
Advanced). Fill in after a deployment: date, deployment number, and what was checked on the live site.

- Poster addresses (`#/go/...`) and `#/studio`, `#/explore` stay as they were. `#/` is now the start page.
- Publish as one commit on `main`, like 1.1.0 and for the same reason.

## Version 1.1.0

Adds the RVCE campus map with directions, alternative routes and the optional use of the phone's own
location. Fill in after the deployment: date, deployment number, and what was checked on the live
site.

- The map needs its credit "© OpenStreetMap contributors", linked, on every screen that shows it.
- The development branches stay private: their history contains a layout drawn by someone else.
  Everything reaches `main` as one commit. Before pushing, check that this prints nothing:

```powershell
git rev-list --objects main | Select-String "rvce-schematic-project|wm-05x"
```

## Publishing the source

Recommended: publish `main` with its existing history. It shows how the project was built and by
which tools, and it matches the commit numbers quoted in the documents. What becomes public:

- **Email address** on every commit. It is the one the owner's GitHub profile already shows, so
  nothing new is revealed. If that changes, publish a snapshot instead (below).
- **Full name** in `AI_DISCLOSURE.md` and `prompts/WM-00.md`, as author.
- **A Windows user name** in one folder path, in `prompts/WM-02E.md` and an old `docs/RELEASE.md`.
- No keys, passwords, participant data or build output, in the files or the history of `main`.

Alternative: a snapshot. Export `main` into a new folder and commit it once with GitHub's no-reply
address. It hides the address but loses the history that shows authorship, and quoted commit
numbers lead nowhere. The local repository stays as it is in both cases.

There is no licence: others may read the code but not reuse it. The owner decides.

## Verify

```powershell
npm.cmd ci
```
```powershell
npm.cmd run verify
```

PDF pages and their QR codes. `verify` leaves the PDFs in `test-results`. Needs Python with
`pypdfium2` and `Pillow`:

```powershell
python tests/verify_print.py test-results
```

The built site from outside. Start this in one terminal and the check in another:

```powershell
npm.cmd run preview -- --port 4180 --strictPort
```
```powershell
node examples/check-release.mjs http://localhost:4180/
```

`verify` does not include the browser tests for the phone's own location and the campus import:

```powershell
npm.cmd run test:browser -- --config tests/navigation.config.ts
```

Expected: 594 unit and integration tests, 114 and 30 browser tests, 134 PDF pages with 28 QR codes,
and eight lines saying `ok`.

## GitHub, after the owner says yes

The competition requires a public repository. It exists since 24 December 2026:
<https://github.com/AshwinVibhuti-1509/waymark>. Push only `main` and the tag, never all branches.

```powershell
git push origin main
```
```powershell
git tag v1.1.0; git push origin v1.1.0
```

## Vercel

Project `waymark`, framework Vite, output `dist`, no environment variables, no rewrites. To deploy
again, export the verified commit into an empty folder, so that nothing else is uploaded:

```powershell
git archive -o ..\waymark-release.zip main; Expand-Archive ..\waymark-release.zip ..\waymark-release
```
```powershell
cd ..\waymark-release; vercel link --yes --project waymark; vercel deploy --prod
```

Then check the production address. Addresses of single deployments ask for a login.

```powershell
node examples/check-release.mjs https://waymark-seven-zeta.vercel.app/
```

If the release is bad, `vercel rollback` restores the previous deployment.

## Test with a real phone

Use one that has never opened the site, on mobile data:

1. Open Studio **at the production address** on the laptop and show the QR checkpoints.
2. Scan **Registration Desk** with the phone's camera. The event opens there without a login.
3. Choose **Hack Arena**: 83.2 m, five moves and an arrival.
4. Choose **Quiet Loft** with step-free on: no confirmed step-free route.
5. Print one sign and scan it at arm's length.
6. Change the checkpoint in the address to `nope`: an error and no directions.

## Pitfalls

- **Print QR codes only from the production address.** Each contains the address of the page that
  printed it. Codes printed from `localhost` or a preview do not work on another phone.
- **A closure does not reach phones by itself.** Publishing in Studio affects that browser only.
  For other phones, export the public event, replace `public/events/kinetica-2027.json`, and
  deploy again.
- **A browser that published an event keeps its own copy**, even after "Reset". Check the
  deployed event in a private window.
