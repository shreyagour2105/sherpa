# Sherpa brand assets (app-ready logo)

Midnight blue + gold mountain "S": the gold trail climbing the mountain forms the S of Sherpa.
Simplified from the glossy concept so it stays sharp at 16–40 px. Original artwork; no third-party assets.

| File | Use |
|---|---|
| `sherpa-logo.svg` | Full logo on light backgrounds (navbar, landing page header) |
| `sherpa-logo-dark.svg` | Full logo on dark backgrounds |
| `sherpa-mark.svg` | Icon only (collapsed sidebar, mobile header, loading screen) |
| `sherpa-favicon.svg` | Browser tab icon (mark on a navy rounded square) |
| `SherpaLogo.tsx` | React component with `variant` (`full`/`mark`), `tone` (`light`/`dark`), `height` |

## For Member 2 (frontend)
1. Copy `sherpa-favicon.svg` to `frontend/public/` and in `frontend/index.html` set
   `<link rel="icon" type="image/svg+xml" href="/sherpa-favicon.svg">` and `<title>Sherpa</title>`.
2. Copy `SherpaLogo.tsx` to `frontend/src/components/` and use `<SherpaLogo height={32} />` in the navbar.
3. Load the wordmark font once in `index.html`:
   `<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,800&display=swap" rel="stylesheet">`

Sizes: navbar 32–36 px tall · mobile header 28 px (mark) · sidebar collapsed 28–32 px (mark) · never below 16 px.
Keep clear space around the logo equal to the flag's height.

Colours: navy `#0B1630` · blue `#1B3570`/`#4F7BD0` · gold `#E9BC45`/`#F2C94C` · light `#F6F2E8`.

## App colours that match the logo
Light surfaces `#F6F2E8` · text and sidebar navy `#0B1630` · primary button gold `#F2C94C` with navy text ·
secondary text `#3E4A63` · borders `#D9DDE6`. (Shown in the "App-ready logo · inside the app" mockup.)
