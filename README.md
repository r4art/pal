# OANDA HUB onboarding prototype

Static, framework-free prototype of the post-sign-up flow: **verify ID → review → fund**, on desktop and mobile. No build step is required to run it.

## Quick start
```bash
npm install        # only needed for tests (jsdom)
npm run serve      # http://localhost:8000
```
Serve over http. Opening `index.html` from disk works, but the QR code then points to a demo address and the camera is unavailable.

## Scripts
| Command | What it does |
|---|---|
| `npm run serve` | Local static server on :8000 |
| `npm run check` | Syntax-checks every source file |
| `npm test` | Unit tests for the logic plus a jsdom click-through of the whole flow |
| `npm run build` | Copies the site into `dist/` (no dependencies) |

## Structure
```
index.html          shell, CSP, prototype toolbar
src/app.js          DOM, rendering, camera, upload, dialogs, motion
src/model.js        pure logic: transitions, step numbers, scan-failure rule, amount and phone rules
src/content.js      ALL user-facing numbers and legal copy
src/styles.css      tokens, layout, components, animation
vendor/qrcode.js    QR generator (MIT, Kazuhiko Arase)
assets/             brand images go here (see assets/README.md)
tests/              node:test unit tests and the smoke test
.github/workflows/  CI (tests) and GitHub Pages deploy
```

## Before you publish
1. **Add the logos** to `assets/`: `oanda-logo-flat-nav.svg` (header logo, desktop and mobile) and `oanda-icon.png` (favicon). See `assets/README.md` for the download link. They are trademarks, so they are not included.
2. **Legal copy and numbers are invented.** Fees, limits, timings and the "Why we ask" text in `src/content.js` were written for this prototype and have not been reviewed by counsel. Replace them before showing this to real customers.
3. **Pick a licence** and add a `LICENSE` file. None is included.
4. The site is marked `noindex`. Remove the robots meta in `index.html` if you want it indexed.
5. In GitHub: Settings → Pages → Source: **GitHub Actions**.

## What is simulated
Identity checks, phone-to-desktop handoff, the camera capture and deposits are all simulated. Nothing is sent anywhere, and no data leaves the browser. The QR code is real: it opens this page with `#scan`, which starts the scanner on a phone (the real camera needs https or localhost).

## Security and accessibility notes
- A strict Content-Security-Policy is set by meta tag (no inline scripts or styles, no third-party hosts). Meta tags cannot set `frame-ancestors`, so set that header on your host if the site is deployed.
- One `<h1>` per view, focus moves to it on navigation, dialogs are named and trap focus, toasts use one live region, and `prefers-reduced-motion` is respected.
- Targets: modern evergreen browsers (last 2 versions of Chrome, Safari, Firefox, Edge).
