/* First Coast — stylized open-world map. MapLibre GL + OpenFreeMap tiles; POIs are static GeoJSON. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isMobile = () => matchMedia('(max-width:760px)').matches;

/* ---------- categories & icons ---------- */
const CATS = {
  landmarks:  { label: 'Landmarks',    color: '#f5a623', path: 'M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z' },
  travel:     { label: 'Travel',       color: '#4aa3f0', path: 'M12 2l8 19-8-4-8 4z' },
  food:       { label: 'Food & Drink', color: '#ef6a5b', path: 'M6 2h2v7h1V2h2v7a3 3 0 0 1-2 2.8V22H7V11.8A3 3 0 0 1 5 9V2zM16 2c2 1 3 4 3 7 0 2-1 3-2 3.2V22h-2V2z' },
  nightlife:  { label: 'Nightlife',    color: '#a66bf0', path: 'M3 3h18l-8 9.5V19h4v2H7v-2h4v-6.5z' },
  shops:      { label: 'Shops',        color: '#2fc4a0', path: 'M4.5 8h15L21 21H3zM8 8V7a4 4 0 0 1 8 0v1h-2V7a2 2 0 0 0-4 0v1z' },
  activities: { label: 'Activities',   color: '#6cc04a', path: 'M13 2L4 14h7l-1 8 9-12h-7z' },
  services:   { label: 'Services',     color: '#e65a9a', path: 'M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z' },
};
const MAJOR_SUBS = new Set(['hotel','airport','station','hospital','stadium','university','park','marina','golf_course','nature_reserve','beach','historic','museum','attraction','lighthouse','zoo','theme_park','camp_site','spring','peak','waterfall','slipway']);

function iconImage(cat) {
  const S = 44, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const x = c.getContext('2d'); x.scale(2, 2);
  x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2);
  x.fillStyle = CATS[cat].color; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
  x.translate(S / 2 - 10, S / 2 - 10); x.scale(20 / 24, 20 / 24);
  x.fillStyle = '#fff'; x.fill(new Path2D(CATS[cat].path));
  return x.getImageData(0, 0, S * 2, S * 2);
}
const railSvg = (p) => `<svg viewBox="0 0 24 24"><path d="${p}"/></svg>`;

/* ---------- map style (OpenFreeMap "liberty", recolored to a stylized lavender palette) ---------- */
function restyle(style) {
  const P = { bg: '#cdd0de', water: '#8cc4ea', park: '#a7dba0', wood: '#9ed49a', grass: '#b4e0a9', wet: '#a9d9c4', sand: '#efe7c9',
    res: '#c8cbdb', bld: '#b8bccf', bldLine: '#a5a9c0', casing: '#aeb3c9', minor: '#ffffff', sec: '#fff5cd', pri: '#f8e9a8', mot: '#f5d97f',
    motCase: '#c9b66e', rail: '#a9adc4', text: '#464a68', halo: 'rgba(255,255,255,.85)' };
  style.layers.forEach((l) => {
    const id = l.id; l.paint = l.paint || {}; l.layout = l.layout || {};
    if (id.startsWith('poi') || id === 'natural_earth' || id.startsWith('boundary') || id === 'road_one_way_arrow' || id === 'road_one_way_arrow_opposite') { l.layout.visibility = 'none'; return; }
    if (l.type === 'background') l.paint['background-color'] = P.bg;
    else if (l.type === 'fill-extrusion') { l.paint['fill-extrusion-color'] = '#b1b5cb'; l.paint['fill-extrusion-opacity'] = 0.92; l.layout.visibility = 'none'; }
    else if (l.type === 'fill') {
      const m = [[/^park$/, P.park], [/wood/, P.wood], [/grass|pitch/, P.grass], [/wetland/, P.wet], [/sand/, P.sand], [/^water$/, P.water], [/cemetery/, P.park],
        [/residential/, P.res], [/school|hospital/, '#c0c4d9'], [/^building$/, P.bld], [/aeroway/, '#bfc3d6'], [/track/, '#c0c4d9']].find(([re]) => re.test(id));
      if (m) l.paint['fill-color'] = m[1];
      if (id === 'building') { l.paint['fill-outline-color'] = P.bldLine; l.paint['fill-opacity'] = 1; }
    } else if (l.type === 'line') {
      if (/^waterway/.test(id)) l.paint['line-color'] = P.water;
      else if (/rail|transit/.test(id)) l.paint['line-color'] = P.rail;
      else if (/casing/.test(id)) l.paint['line-color'] = /motorway|trunk|primary/.test(id) ? P.motCase : P.casing;
      else if (/motorway/.test(id)) l.paint['line-color'] = P.mot;
      else if (/trunk_primary/.test(id)) l.paint['line-color'] = P.pri;
      else if (/secondary_tertiary/.test(id)) l.paint['line-color'] = P.sec;
      else if (/minor|street|link|service|track/.test(id)) l.paint['line-color'] = P.minor;
      else if (/path|pedestrian/.test(id)) l.paint['line-color'] = '#e6e8f1';
    } else if (l.type === 'symbol') {
      l.paint['text-color'] = /water|waterway/.test(id) ? '#5a8fba' : P.text;
      l.paint['text-halo-color'] = P.halo; l.paint['text-halo-width'] = 1.4;
    }
  });
  return style;
}
function miniStyle(style) {
  const keep = /^(background|park|landcover|water$|waterway_river|road_motorway$|road_trunk_primary$|road_secondary_tertiary$|road_minor$|building$)/;
  return { ...style, layers: style.layers.filter((l) => keep.test(l.id) && l.layout?.visibility !== 'none') };
}

/* ---------- app ---------- */
const state = { active: new Set(Object.keys(CATS)), saved: JSON.parse(localStorage.getItem('fc-saved') || '[]'), selected: null, is3d: false, features: [], regions: null, cfg: null };
const persist = () => localStorage.setItem('fc-saved', JSON.stringify(state.saved));
let map, mini, you;

async function boot() {
  const [style, cfg, regions, manifest] = await Promise.all([
    fetch(STYLE_URL).then((r) => r.json()), fetch('config/regions.json').then((r) => r.json()),
    fetch('data/regions.geojson').then((r) => r.json()), fetch('data/manifest.json').then((r) => r.json()),
  ]);
  state.cfg = cfg; state.regions = regions;
  const files = await Promise.all(manifest.map((m) => fetch(`data/pois/${m.id}.geojson`).then((r) => r.json())));
  const wild = new Set(cfg.regions.filter((r) => r.type === 'wild').map((r) => r.id));
  files.forEach((fc) => fc.features.forEach((f) => { const p = f.properties; p.major = p.cat === 'landmarks' || wild.has(p.region) || MAJOR_SUBS.has(p.sub); state.features.push(f); }));
  state.poiFC = { type: 'FeatureCollection', features: state.features };

  const full = restyle(structuredClone(style));
  const hash = location.hash.length > 2;
  map = new maplibregl.Map({ container: 'map', style: full, center: [-81.656, 30.326], zoom: 13.3, minZoom: 6, maxZoom: 19, maxPitch: 70, hash: true, attributionControl: { compact: true } });
  map.on('load', () => onLoad(style, hash));
}

function onLoad(baseStyle, hasHash) {
  Object.keys(CATS).forEach((c) => map.addImage('ic-' + c, iconImage(c), { pixelRatio: 2 }));
  map.addSource('regions', { type: 'geojson', data: state.regions });
  map.addSource('pois', { type: 'geojson', data: state.poiFC, attribution: 'POIs © OpenStreetMap contributors' });

  map.addLayer({ id: 'region-fill', type: 'fill', source: 'regions', maxzoom: 14, paint: { 'fill-color': '#f06fa0', 'fill-opacity': 0.07 } });
  map.addLayer({ id: 'region-line', type: 'line', source: 'regions', paint: { 'line-color': '#f06fa0', 'line-width': 1.6, 'line-dasharray': [3, 2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.9, 15, 0.15] } });
  map.addLayer({ id: 'region-label', type: 'symbol', source: 'regions', minzoom: 7, maxzoom: 13.2,
    layout: { 'text-field': ['upcase', ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 10, 12, 15], 'text-letter-spacing': 0.12, 'text-max-width': 8 },
    paint: { 'text-color': '#3d405f', 'text-halo-color': 'rgba(255,255,255,.9)', 'text-halo-width': 1.8 } });

  const iconLayout = (min) => ({ 'icon-image': ['concat', 'ic-', ['get', 'cat']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.42, 14, 0.58, 17, 0.75],
    'icon-padding': 3, 'text-field': ['step', ['zoom'], '', min + 2.2, ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-offset': [0, 1.55], 'text-anchor': 'top', 'text-max-width': 8, 'text-optional': true,
    'symbol-sort-key': ['case', ['==', ['get', 'cat'], 'landmarks'], 0, 1] });
  const txt = { 'text-color': '#3d405f', 'text-halo-color': '#fff', 'text-halo-width': 1.6 };
  map.addLayer({ id: 'poi-major', type: 'symbol', source: 'pois', minzoom: 9, layout: iconLayout(11), paint: txt });
  map.addLayer({ id: 'poi-minor', type: 'symbol', source: 'pois', minzoom: 13.2, layout: iconLayout(14), paint: txt });
  map.addLayer({ id: 'poi-saved', type: 'circle', source: 'pois', paint: { 'circle-radius': 17, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#f06fa0', 'circle-stroke-width': 3 }, filter: ['in', ['get', 'id'], ['literal', []]] });
  map.addLayer({ id: 'poi-sel', type: 'circle', source: 'pois', paint: { 'circle-radius': 20, 'circle-color': 'rgba(240,111,160,.25)', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 }, filter: ['==', ['get', 'id'], ''] });

  applyFilters(); setupMini(baseStyle); setupUI();
  ['poi-major', 'poi-minor'].forEach((id) => {
    map.on('click', id, (e) => { e.originalEvent._poi = true; select(e.features[0]); });
    map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''));
  });
  map.on('click', (e) => { if (!e.originalEvent._poi) closeCard(); });
  map.on('move', onMove); map.on('moveend', onMove); onMove();
  if (!hasHash) goRegion('jax-downtown', false);
}

function applyFilters() {
  const list = [...state.active];
  const inCat = ['in', ['get', 'cat'], ['literal', list]];
  map.setFilter('poi-major', ['all', ['==', ['get', 'major'], true], inCat]);
  map.setFilter('poi-minor', ['all', ['!=', ['get', 'major'], true], inCat]);
  map.setFilter('poi-saved', ['in', ['get', 'id'], ['literal', state.saved.map((s) => s.id)]]);
  document.querySelectorAll('#rail [data-cat]').forEach((b) => { const on = state.active.has(b.dataset.cat); b.classList.toggle('on', on); b.classList.toggle('off', !on); });
}

/* ---------- minimap ---------- */
function setupMini(style) {
  mini = new maplibregl.Map({ container: 'mm', style: restyle(miniStyle(structuredClone(style))), center: map.getCenter(), zoom: 9, interactive: false, attributionControl: false, fadeDuration: 0 });
  mini.on('load', () => { mini.setLayoutProperty('building', 'visibility', 'none'); syncMini(); });
}
const syncMini = () => mini && mini.jumpTo({ center: map.getCenter(), zoom: Math.max(5, map.getZoom() - 3) });

/* ---------- districts ---------- */
const area = (b) => (b[2] - b[0]) * (b[3] - b[1]);
const inside = (b, [x, y]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
let curDistrict = null;
function onMove() {
  syncMini();
  const c = map.getCenter().toArray();
  const hits = state.cfg.regions.filter((r) => inside(r.bbox, c)).sort((a, b) => area(a.bbox) - area(b.bbox));
  let name = hits[0]?.name, aId = hits[0]?.area;
  if (!name) {
    let best = null, bd = 1e9;
    state.cfg.areas.forEach((a) => { const d = Math.hypot((a.center[0] - c[0]) * 0.85, a.center[1] - c[1]); if (d < bd) { bd = d; best = a; } });
    aId = best.id; name = bd < 0.45 ? best.name.split(',')[0] : 'Open Country';
  }
  if (name !== curDistrict) { curDistrict = name; $('#districtName').textContent = name; document.body.classList.remove('region-change'); void document.body.offsetWidth; document.body.classList.add('region-change'); }
  const a = state.cfg.areas.find((x) => x.id === aId); if (a) $('#areaName').textContent = a.name.split(',')[0].replace(' & Toombs Co.', '');
  $('#northBtn').classList.toggle('dim', Math.abs(map.getBearing()) < 1);
}

function goRegion(id, animate = true) {
  const r = state.cfg.regions.find((x) => x.id === id); const [w, s, e, n] = r.bbox;
  const opts = { center: [(w + e) / 2, (s + n) / 2], zoom: r.zoom, bearing: 0, pitch: state.is3d ? 60 : 0 };
  animate ? map.flyTo({ ...opts, speed: 1.4, essential: true }) : map.jumpTo(opts);
}
function goAll() {
  const b = state.cfg.regions.reduce((a, r) => [Math.min(a[0], r.bbox[0]), Math.min(a[1], r.bbox[1]), Math.max(a[2], r.bbox[2]), Math.max(a[3], r.bbox[3])], [180, 90, -180, -90]);
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 70, bottom: isMobile() ? 90 : 40, left: 60, right: 40 }, pitch: 0, bearing: 0, duration: 1600 });
}

/* ---------- POI card / saved / search ---------- */
const isSaved = (id) => state.saved.some((s) => s.id === id);
function select(f) {
  const p = f.properties, [lng, lat] = f.geometry.coordinates; state.selected = p.id;
  map.setFilter('poi-sel', ['==', ['get', 'id'], p.id]);
  const col = CATS[p.cat].color, reg = state.cfg.regions.find((r) => r.id === p.region);
  const web = p.web && /^https?:\/\//.test(p.web) ? `<p><a href="${esc(p.web)}" target="_blank" rel="noopener">Website ↗</a></p>` : '';
  const card = $('#card'); card.style.setProperty('--c', col); card.hidden = false;
  card.innerHTML = `<button class="x" aria-label="Close">×</button><h3>${esc(p.name)}</h3>
    <div class="sub">${CATS[p.cat].label} · ${esc(p.sub.replace(/_/g, ' '))}${reg ? ' · ' + esc(reg.name) : ''}</div>
    ${p.addr ? `<p>${esc(p.addr)}</p>` : ''}${p.cuisine ? `<p>🍽 ${esc(p.cuisine.replace(/;/g, ', '))}</p>` : ''}${p.hours ? `<p>🕒 ${esc(p.hours)}</p>` : ''}${p.phone ? `<p>${esc(p.phone)}</p>` : ''}${web}
    <div class="row"><button class="save ${isSaved(p.id) ? 'on' : ''}">${isSaved(p.id) ? '★ Saved' : '☆ Save'}</button><button class="go">Zoom to</button><button class="osm">OSM ↗</button></div>`;
  $('.x', card).onclick = closeCard;
  $('.go', card).onclick = () => map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 16.5), essential: true });
  $('.osm', card).onclick = () => window.open(`https://www.openstreetmap.org/${p.id}`, '_blank', 'noopener');
  $('.save', card).onclick = (ev) => {
    if (isSaved(p.id)) state.saved = state.saved.filter((s) => s.id !== p.id); else state.saved.push({ id: p.id, name: p.name, cat: p.cat, sub: p.sub, lng, lat });
    persist(); applyFilters(); ev.target.classList.toggle('on', isSaved(p.id)); ev.target.textContent = isSaved(p.id) ? '★ Saved' : '☆ Save';
    if (!panel.hidden && panelMode === 'saved') openPanel('saved');
  };
}
function closeCard() { $('#card').hidden = true; state.selected = null; map.setFilter('poi-sel', ['==', ['get', 'id'], '']); }
function flyToItem({ id, lng, lat }) {
  map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 16.2), essential: true });
  const f = state.features.find((x) => x.properties.id === id); if (f) select(f); if (isMobile()) closePanel();
}
const resRow = (p, lng, lat, extra = '') => `<button class="res" data-id="${esc(p.id)}" data-lng="${lng}" data-lat="${lat}"><i class="dot" style="background:${CATS[p.cat].color}"></i><span><b>${esc(p.name)}</b><small>${CATS[p.cat].label} · ${esc(p.sub.replace(/_/g, ' '))}${extra}</small></span></button>`;

const panel = $('#panel'); let panelMode = null;
function openPanel(mode) {
  panelMode = mode; panel.hidden = false; const body = $('#panelBody');
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === (mode === 'saved' ? 'map' : mode)));
  if (mode === 'search') {
    body.innerHTML = `<h2>Search</h2><input type="search" id="q" placeholder="Restaurants, parks, museums…" autocomplete="off"><div id="results"></div>`;
    const q = $('#q'), out = $('#results');
    const run = () => {
      const t = q.value.trim().toLowerCase(); if (t.length < 2) { out.innerHTML = '<p class="muted">Type at least 2 letters. Searches every saved point of interest across all regions.</p>'; return; }
      const c = map.getCenter();
      const hits = state.features.filter((f) => state.active.has(f.properties.cat) && (f.properties.name.toLowerCase().includes(t) || f.properties.sub.includes(t) || (f.properties.cuisine || '').includes(t)))
        .map((f) => ({ f, d: Math.hypot(f.geometry.coordinates[0] - c.lng, f.geometry.coordinates[1] - c.lat) })).sort((a, b) => a.d - b.d).slice(0, 40);
      out.innerHTML = hits.length ? hits.map(({ f }) => resRow(f.properties, ...f.geometry.coordinates)).join('') : '<p class="muted">Nothing found.</p>';
    };
    q.oninput = run; run(); if (!isMobile()) q.focus();
  } else if (mode === 'saved') {
    body.innerHTML = `<h2>Saved</h2>` + (state.saved.length ? state.saved.map((s) => resRow(s, s.lng, s.lat)).join('') : '<p class="muted">Nothing saved yet. Tap a place on the map and hit Save.</p>');
  } else if (mode === 'guide') {
    body.innerHTML = `<div class="guide"><h2>Guide</h2><p class="muted">A stylized open-world map of Jacksonville, St. Augustine and Vidalia/Toombs County. Use the area menu (top left) to jump between districts.</p>
      <dl><dt><kbd>T</kbd></dt><dd>Toggle 3D view</dd><dt><kbd>Q</kbd> <kbd>E</kbd></dt><dd>Rotate left / right</dd><dt><kbd>N</kbd></dt><dd>Face north</dd><dt><kbd>L</kbd></dt><dd>Saved places</dd><dt><kbd>/</kbd></dt><dd>Search</dd><dt><kbd>?</kbd></dt><dd>This guide</dd></dl>
      <p class="muted">Left rail: tap a category to isolate it, tap again to bring the rest back. On phones: pinch to zoom, two-finger drag to tilt.</p>
      <p class="muted">Map © OpenFreeMap, OpenMapTiles, OpenStreetMap contributors. Places are a static snapshot from OpenStreetMap (ODbL).</p></div>`;
  }
  body.querySelectorAll('.res').forEach((b) => (b.onclick = () => flyToItem({ id: b.dataset.id, lng: +b.dataset.lng, lat: +b.dataset.lat })));
}
function closePanel() { panel.hidden = true; panelMode = null; document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === 'map')); }

/* ---------- controls ---------- */
function toggle3d() {
  state.is3d = !state.is3d;
  map.setLayoutProperty('building-3d', 'visibility', state.is3d ? 'visible' : 'none');
  map.setLayoutProperty('building', 'visibility', state.is3d ? 'none' : 'visible');
  map.easeTo({ pitch: state.is3d ? 62 : 0, zoom: state.is3d ? Math.max(map.getZoom(), 15.2) : map.getZoom(), duration: 900 });
  toast(state.is3d ? '3D view on' : '3D view off');
}
const rotate = (d) => map.easeTo({ bearing: map.getBearing() + d, duration: 500 });
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 1600); }
function locate() {
  if (!navigator.geolocation) return toast('Location not available');
  navigator.geolocation.getCurrentPosition((p) => {
    const ll = [p.coords.longitude, p.coords.latitude];
    if (!you) { const el = document.createElement('div'); el.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#f06fa0;border:3px solid #fff;box-shadow:0 0 0 4px #f06fa055'; you = new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(map); } else you.setLngLat(ll);
    map.flyTo({ center: ll, zoom: 15, essential: true });
  }, () => toast('Could not get your location'), { enableHighAccuracy: true, timeout: 10000 });
}

function setupUI() {
  const rail = $('#rail');
  rail.innerHTML = `<button data-open="saved" data-label="Saved">${railSvg('M6 2h12v20l-6-4.5L6 22z')}</button><button data-open="search" data-label="Search">${railSvg('M10 2a8 8 0 0 1 6.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z')}</button>` +
    Object.entries(CATS).map(([k, c]) => `<button data-cat="${k}" data-label="${c.label}" style="--c:${c.color}" class="on">${railSvg(c.path)}</button>`).join('');
  rail.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open) return openPanel(b.dataset.open);
    const k = b.dataset.cat, all = Object.keys(CATS);
    if (state.active.size === all.length) state.active = new Set([k]);
    else if (state.active.has(k) && state.active.size === 1) state.active = new Set(all);
    else state.active.has(k) ? state.active.delete(k) : state.active.add(k);
    applyFilters(); toast(state.active.size === all.length ? 'Showing everything' : [...state.active].map((x) => CATS[x].label).join(' + '));
  };
  // area menu
  const menu = $('#areaMenu');
  menu.innerHTML = state.cfg.areas.map((a) => `<h4>${esc(a.name)}</h4>` + state.cfg.regions.filter((r) => r.area === a.id).map((r) => `<button data-r="${r.id}">${esc(r.name)}</button>`).join('')).join('') + '<h4>Everything</h4><button data-all="1">Whole area</button>';
  $('#areaBtn').onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
  menu.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; menu.hidden = true; b.dataset.all ? goAll() : goRegion(b.dataset.r); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.area-pick')) menu.hidden = true; });
  $('#allBtn').onclick = goAll; $('#locBtn').onclick = locate;
  document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => (t.dataset.tab === 'map' ? closePanel() : openPanel(t.dataset.tab))));
  $('#panelClose').onclick = closePanel;
  $('#hints').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    ({ '3d': toggle3d, rotate: () => rotate(30), north: () => map.easeTo({ bearing: 0, duration: 500 }), lists: () => openPanel('saved'), guide: () => openPanel('guide') })[b.dataset.act]();
  };
  const short = { '3d': '3D', rotate: '⟳', north: 'N', lists: '★', guide: '?' };
  document.querySelectorAll('#hints button').forEach((b) => b.setAttribute('data-s', short[b.dataset.act]));
  addEventListener('keydown', (e) => {
    if (/input|textarea/i.test(e.target.tagName) || e.metaKey || e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (k === 't') toggle3d(); else if (k === 'q') rotate(-30); else if (k === 'e') rotate(30); else if (k === 'n') map.easeTo({ bearing: 0, duration: 500 });
    else if (k === 'l') openPanel('saved'); else if (k === '?') openPanel('guide'); else if (k === '/') { e.preventDefault(); openPanel('search'); } else if (k === 'escape') { closeCard(); closePanel(); }
  });
  const tick = () => ($('#clock').textContent = new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).toLowerCase());
  tick(); setInterval(tick, 20000);
}

boot().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<p style="position:fixed;top:70px;left:20px;z-index:99;color:#900">Failed to load: ${esc(e.message)}</p>`); });
