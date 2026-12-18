// Build-time only: pulls POIs from OSM via Overpass and writes static GeoJSON.
// The browser never talks to Overpass.  Usage: node scripts/fetch-pois.mjs [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config/regions.json'), 'utf8'));
const cacheDir = path.join(root, 'scripts/.cache');
const outDir = path.join(root, 'data/pois');
fs.mkdirSync(cacheDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });
const refresh = process.argv.includes('--refresh');
const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const UA = 'static-poi-builder/1.0 (hobby open-world map; build-time only)';

const q = (b) => {
  const bb = `(${b[1]},${b[0]},${b[3]},${b[2]})`; // S,W,N,E
  return `[out:json][timeout:120];(
  nwr["tourism"~"^(attraction|museum|gallery|artwork|viewpoint|zoo|theme_park|aquarium|hotel|motel|hostel|guest_house|camp_site|caravan_site|picnic_site|information)$"]["name"]${bb};
  nwr["historic"]["name"]${bb};
  nwr["amenity"~"^(restaurant|cafe|fast_food|ice_cream|food_court|pub|bar|biergarten|nightclub|casino|theatre|cinema|arts_centre|place_of_worship|hospital|clinic|pharmacy|bank|police|fire_station|post_office|library|townhall|courthouse|fuel|school|college|university|bus_station|ferry_terminal|car_rental|marketplace|community_centre|ranger_station)$"]["name"]${bb};
  nwr["shop"]["name"]${bb};
  nwr["leisure"~"^(park|golf_course|marina|fitness_centre|sports_centre|stadium|nature_reserve|slipway|playground|water_park|dog_park|beach_resort|miniature_golf|garden)$"]["name"]${bb};
  nwr["natural"~"^(beach|peak|spring|bay|wetland)$"]["name"]${bb};
  nwr["aeroway"~"^(aerodrome|terminal)$"]["name"]${bb};
  nwr["railway"~"^(station|halt)$"]["name"]${bb};
  nwr["waterway"="waterfall"]["name"]${bb};
  nwr["man_made"~"^(lighthouse|tower|pier|observatory)$"]["name"]${bb};
);out center tags;`;
};

// OSM tags -> game category/subtype. First match wins.
const RULES = [
  ['landmarks', (t) => t.historic && !['memorial_plaque','boundary_stone','wayside_cross','wayside_shrine'].includes(t.historic) && 'historic'],
  ['landmarks', (t) => ['attraction','museum','gallery','artwork','viewpoint','aquarium'].includes(t.tourism) && t.tourism],
  ['landmarks', (t) => ['lighthouse','pier','observatory','tower'].includes(t.man_made) && t.man_made],
  ['landmarks', (t) => ['beach','peak','spring','bay'].includes(t.natural) && t.natural],
  ['landmarks', (t) => t.waterway === 'waterfall' && 'waterfall'],
  ['landmarks', (t) => ['theatre','arts_centre','courthouse','townhall'].includes(t.amenity) && t.amenity],
  ['landmarks', (t) => t.amenity === 'place_of_worship' && 'worship'],
  ['travel', (t) => ['hotel','motel','hostel','guest_house','camp_site','caravan_site'].includes(t.tourism) && t.tourism],
  ['travel', (t) => ['aerodrome','terminal'].includes(t.aeroway) && 'airport'],
  ['travel', (t) => ['station','halt'].includes(t.railway) && 'station'],
  ['travel', (t) => ['bus_station','ferry_terminal','car_rental'].includes(t.amenity) && t.amenity],
  ['nightlife', (t) => ['pub','bar','biergarten','nightclub','casino'].includes(t.amenity) && t.amenity],
  ['nightlife', (t) => t.amenity === 'cinema' && 'cinema'],
  ['food', (t) => ['restaurant','cafe','fast_food','ice_cream','food_court'].includes(t.amenity) && t.amenity],
  ['shops', (t) => t.shop && t.shop],
  ['shops', (t) => t.amenity === 'marketplace' && 'marketplace'],
  ['activities', (t) => ['park','golf_course','marina','fitness_centre','sports_centre','stadium','nature_reserve','slipway','playground','water_park','dog_park','beach_resort','miniature_golf','garden'].includes(t.leisure) && t.leisure],
  ['activities', (t) => ['zoo','theme_park','camp_site','picnic_site'].includes(t.tourism) && t.tourism],
  ['activities', (t) => t.natural === 'wetland' && 'wetland'],
  ['services', (t) => ['hospital','clinic','pharmacy','bank','police','fire_station','post_office','library','fuel','school','college','university','community_centre','ranger_station'].includes(t.amenity) && t.amenity],
  ['services', (t) => t.tourism === 'information' && 'information'],
];
const classify = (t) => { for (const [cat, fn] of RULES) { const sub = fn(t); if (sub) return [cat, sub]; } return null; };

const area = (b) => (b[2] - b[0]) * (b[3] - b[1]);
const inside = (b, lon, lat) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRegion(r) {
  const f = path.join(cacheDir, `${r.id}.json`);
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      console.log(`  ${r.id}: querying Overpass (try ${attempt})`);
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(q(r.bbox)),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,200));
      const json = await res.json();
      fs.writeFileSync(f, JSON.stringify(json));
      return json;
    } catch (e) { console.log(`  ${r.id}: ${e.message}; retrying`); await sleep(10000 * attempt); }
  }
  throw new Error('giving up on ' + r.id);
}

const byKey = new Map();
for (const r of cfg.regions) {
  const json = await fetchRegion(r);
  console.log(`${r.id}: ${json.elements.length} raw elements`);
  for (const el of json.elements) {
    const lon = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
    if (lon == null || !el.tags?.name) continue;
    const c = classify(el.tags);
    if (!c) continue;
    byKey.set(`${el.type}/${el.id}`, { el, lon, lat, c });
  }
  if (!fs.existsSync(path.join(cacheDir, `${r.id}.json`)) || refresh) await sleep(5000);
  else await sleep(0);
}

// Assign each POI to the smallest region containing it (dedupes overlapping bboxes).
const sorted = [...cfg.regions].sort((a, b) => area(a.bbox) - area(b.bbox));
const buckets = Object.fromEntries(cfg.regions.map((r) => [r.id, []]));
for (const [key, { el, lon, lat, c }] of byKey) {
  const r = sorted.find((r) => inside(r.bbox, lon, lat));
  if (!r) continue;
  const t = el.tags;
  const addr = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
  const props = {
    id: key, name: t.name, cat: c[0], sub: c[1], region: r.id,
    addr: addr ? `${addr}${t['addr:city'] ? ', ' + t['addr:city'] : ''}` : undefined,
    hours: t.opening_hours, web: t.website || t['contact:website'], phone: t.phone || t['contact:phone'],
    cuisine: t.cuisine, wiki: t.wikipedia,
  };
  for (const k of Object.keys(props)) if (props[k] === undefined) delete props[k];
  buckets[r.id].push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [+lon.toFixed(6), +lat.toFixed(6)] } });
}
const manifest = [];
for (const r of cfg.regions) {
  const feats = buckets[r.id].sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(outDir, `${r.id}.geojson`), JSON.stringify({ type: 'FeatureCollection', features: feats }));
  manifest.push({ id: r.id, count: feats.length });
  console.log(`wrote ${r.id}.geojson  ${feats.length} POIs`);
}
fs.writeFileSync(path.join(root, 'data/manifest.json'), JSON.stringify(manifest, null, 1));

// Region boundaries (used for the district name + overview outlines).
const regionFeats = cfg.regions.map((r) => {
  const [w, s, e, n] = r.bbox;
  return { type: 'Feature', properties: { id: r.id, name: r.name, area: r.area, type: r.type },
    geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } };
});
fs.writeFileSync(path.join(root, 'data/regions.geojson'), JSON.stringify({ type: 'FeatureCollection', features: regionFeats }));
console.log('done');
