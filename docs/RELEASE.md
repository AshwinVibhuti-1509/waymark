# Release

`v1.0.0-rc.1` is the stable candidate. The commands below publish it. Run none of them until the
owner says so. The navigation extension stays on `wm-navigation` and is not part of it.

## Before anything is public

- **Email address.** The commits carry the owner's personal address, and a public repository
  shows it. If the GitHub account blocks pushes that expose it, the push is refused. History was
  not rewritten. To avoid it, keep the repository private or publish a fresh copy without history.
- **Name and folder names.** The owner's full name is in `AI_DISCLOSURE.md` and `prompts/WM-00.md`.
  A local Windows path with a user name is in `prompts/WM-02E.md`, which is kept word for word.
- **Licence.** There is none: others may read the code but not reuse it. The owner decides.
- No keys, passwords, participant data or build output were found in the files or the history.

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

Expected: 291 unit and integration tests, 78 browser tests, 134 PDF pages with 28 QR codes, and
eight lines saying `ok`.

## GitHub

Use `--public` instead of `--private` if the competition requires it. Push only `main` and the tag.

```powershell
gh repo create waymark --private --source . --remote origin
```
```powershell
git push origin main
```
```powershell
git push origin v1.0.0-rc.1
```

## Vercel

Framework Vite, output `dist`, no environment variables, no rewrites. GitHub is not needed.

```powershell
vercel link
```
```powershell
vercel deploy --prod
```

Then check the production address. Preview addresses may ask for a login.

```powershell
node examples/check-release.mjs https://PRODUCTION-ADDRESS/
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
