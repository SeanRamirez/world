# First Coast — Open World Map

Stylized GTA-ish map of Jacksonville, St. Augustine and Vidalia/Toombs Co. MapLibre GL + OpenFreeMap (no API key).
POIs are static GeoJSON in `data/pois/` — the browser never calls Overpass.

- Run locally: `python3 -m http.server 4173` then open http://localhost:4173
- Deploy: `vercel` (static site, no build step)
- Regions/bboxes: `config/regions.json`
- Refresh POIs: `node scripts/fetch-pois.mjs --refresh` (uses `scripts/.cache` otherwise; Overpass can be slow/busy, it retries)
- Map style: `restyle()` in `js/main.js` recolors OpenFreeMap "liberty"; categories in `CATS`.
