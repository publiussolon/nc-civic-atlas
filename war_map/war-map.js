(() => {
'use strict';

/* North Carolina War Map: 2026 precincts and districts, November 3, 2026 results,
   voter registration and turnout aggregates, and 2024 presidential results for reference. */
const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const NC_BOUNDS = [[-84.42, 33.80], [-75.40, 36.62]];
const PRECINCT_ZOOM = 8;
const R = ['#e8a29b', '#d4605a', '#a8302f'], D = ['#9cc3e4', '#4f8fc9', '#245f9e'];
const FOR = ['#d9cf9a', '#c2a84a', '#8f7a1f'], AGAINST = ['#c8b5dc', '#9a7bc0', '#6a4c94'];
const NONE = '#4b5568', TIE = '#9b7bb5';
const PARTY_FILL = {Republican: '#b8423f', Democratic: '#3f7fba', Unaffiliated: '#8a7a54', Libertarian: '#c9a227', Green: '#3f9a5f'};
const PARTY_SHORT = {Republican: 'R', Democratic: 'D', Libertarian: 'L', Green: 'G', Unaffiliated: 'U'};
const POP_SHADES = ['#284264', '#35678b', '#297c95', '#218e96', '#159c94'];
const POP_STEPS = [50000, 100000, 250000, 500000];
const SEQ = ['#1d3150', '#2a4f74', '#2f7092', '#3c93a4', '#62b5a8', '#a5d6a0'];
const CHAMBERS = {
  house: {label: 'NC House', noun: 'House District', seats: 120, prefix: 'house'},
  senate: {label: 'NC Senate', noun: 'Senate District', seats: 50, prefix: 'senate'},
  congress: {label: 'U.S. House', noun: 'Congressional District', seats: 14, prefix: 'congress'}
};
const CHAIR_FILLED = '#d9a826', CHAIR_COUNTY = '#7d6c2c', CHAIR_NONE = '#2e3a4d';
const CHAIR_YPNC = '#22c55e', CHAIR_YPNC_COUNTY = '#2f7d4f';
const CHALLENGE_NOTE = 'Filled means someone currently holds this seat. That does not mean you cannot run to challenge for it—every precinct chair is elected at the odd-year annual precinct meeting (2027).';
/* 45-degree diagonal stripe tiles (16 CSS px, drawn at 2x so they stay sharp on Retina/mobile): base seat color + emerald YPNC stripes. */
const YPNC_PATTERNS = {'ypnc-filled': () => CHAIR_FILLED, 'ypnc-open': () => NONE, 'ypnc-none': () => CHAIR_NONE};
function stripeImage(base, stripe, pr = 2, tile = 16 * pr, band = 4 * pr) {
  const cv = document.createElement('canvas'); cv.width = cv.height = tile;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(tile, tile);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const a = rgb(base), b = rgb(stripe);
  for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) {
    const c = Math.floor((((x - y) % tile) + tile) % tile / band) % 2 ? b : a, i = (y * tile + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  return img;
}
function ensureYpncPatterns() {
  for (const [id, base] of Object.entries(YPNC_PATTERNS)) if (map && !map.hasImage(id)) map.addImage(id, stripeImage(base(), CHAIR_YPNC), {pixelRatio: 2});
}
const ypncPattern = f => { const st = chairStatus(f.properties.county, f.properties.id); return st === 'filled' ? 'ypnc-filled' : 'ypnc-open'; };
const YPNC_EMAIL = 'youngpatriotsNC@gmail.com', YPNC_X = 'https://x.com/YPsofNCarolina';
const COUNTY_LAYERS = ['results', 'demographics', 'r2024', 'population', 'government', 'chairs'];

const $ = id => document.getElementById(id);
const slug = name => name.toLowerCase().replaceAll(' ', '-');
const fmt = n => n == null ? '—' : Math.round(n).toLocaleString('en-US');
const pct = (n, d, digits = 1) => n == null || !d ? '—' : (100 * n / d).toFixed(digits) + '%';
const compact = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1});
const desktop = matchMedia('(min-width: 861px)');
const titleCase = s => s.replace(/\w\S*/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase());

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return e;
}
async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error(url);
  return r.json();
}
function once(fn) {
  let p;
  return () => p ||= fn().catch(e => { p = null; throw e; });
}
const cache = new Map();
const cached = (key, fn) => { if (!cache.has(key)) cache.set(key, fn().catch(e => { cache.delete(key); throw e; })); return cache.get(key); };

/* ---------- Geometry ---------- */
function ringArea(ring) {
  let a = 0;
  for (let i = 1; i < ring.length; i++) a += (ring[i - 1][0] * ring[i][1]) - (ring[i][0] * ring[i - 1][1]);
  return a / 2;
}
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polygonsOf = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const inGeometry = (pt, g) => polygonsOf(g).some(([outer, ...holes]) => inRing(pt, outer) && !holes.some(r => inRing(pt, r)));
function bboxOf(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polygonsOf(g)) for (const [x, y] of poly[0]) {
    if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  }
  return b;
}
const unionBox = boxes => boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
const inBox = ([x, y], b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
function interiorPoint(g) {
  let best = null, area = -1;
  for (const p of polygonsOf(g)) { const a = Math.abs(ringArea(p[0])); if (a > area) { area = a; best = p; } }
  let lo = Infinity, hi = -Infinity;
  for (const [, y] of best[0]) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  let point = best[0][0], width = -1;
  for (const f of [.5, .4, .6, .3, .7, .2, .8]) {
    const y = lo + (hi - lo) * f, xs = [];
    for (const ring of best) for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
      if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > width) { width = xs[i + 1] - xs[i]; point = [(xs[i] + xs[i + 1]) / 2, y]; }
  }
  return point;
}
// Precinct paths are projected as x = 760(lon + 85), y = 1000(37 − lat).
function pathToGeometry(d) {
  const rings = [];
  for (const part of d.split(/[MmZz]/)) {
    const n = part.match(/-?\d*\.?\d+/g);
    if (!n || n.length < 6) continue;
    const ring = [];
    for (let i = 0; i + 1 < n.length; i += 2) ring.push([+(n[i] / 760 - 85).toFixed(6), +(37 - n[i + 1] / 1000).toFixed(6)]);
    const a = ring[0], b = ring[ring.length - 1];
    if (a[0] !== b[0] || a[1] !== b[1]) ring.push([a[0], a[1]]);
    if (ring.length >= 4) rings.push(ring);
  }
  const depth = rings.map((r, i) => rings.reduce((n, o, j) => n + (j !== i && inRing(r[0], o) ? 1 : 0), 0));
  const outers = new Map();
  rings.forEach((r, i) => { if (depth[i] % 2 === 0) outers.set(i, [ringArea(r) < 0 ? r.reverse() : r]); });
  rings.forEach((r, i) => {
    if (depth[i] % 2 === 0) return;
    let host = null, size = Infinity;
    for (const [o, [outer]] of outers) if (inRing(r[0], outer)) { const s = Math.abs(ringArea(outer)); if (s < size) { size = s; host = o; } }
    if (host != null) outers.get(host).push(ringArea(r) > 0 ? r.reverse() : r);
  });
  const polys = [...outers.values()];
  return polys.length === 1 ? {type: 'Polygon', coordinates: polys[0]} : {type: 'MultiPolygon', coordinates: polys};
}

/* ---------- Data ---------- */
let manifest = {}, contests = null, demo = null, meta = {}, committee = {total: {}, counties: {}};
let chairs = {counties: {}}, conv = null;
const chairData = name => chairs.counties?.[name] || null;
const chairStatus = (name, id) => chairData(name)?.precincts?.[id] || null;
/* YPNC confirmed candidates: chairs.json -> ypnc_candidates -> county -> precinct id -> {status: 'confirmed', note?} */
const ypncOf = (county, id) => { const e = chairs.ypnc_candidates?.[county]?.[id]; return e && e.status === 'confirmed' ? e : null; };
const ypncCount = county => Object.values(chairs.ypnc_candidates?.[county] || {}).filter(e => e && e.status === 'confirmed').length;
const chairActive = name => !!chairData(name) || ypncCount(name) > 0;
const chairCounts = name => { const v = Object.values(chairData(name)?.precincts || {}); return {filled: v.filter(x => x === 'filled').length, total: v.length}; };
let counties = [], countyByName = new Map();
const state = {layer: 'chairs', contest: 'uss', measure: 'party_adv', county: null, precinct: null, district: null, sort: 'default', filter: ''};
let map, popup, marker, hovered = null, renderToken = 0;

const loadManifest = once(() => json('manifest.json'));
const loadContests = once(() => json('results2026/contests.json'));
const loadDemoSummary = once(() => json('demographics/summary.json'));
const loadMembers = once(() => json('districts/members.json'));
const loadAreas = once(() => json('districts/areas.json').catch(() => null));
let areas = null;
const loadIndex = once(() => json('data2026/precinct-index.json'));
const geo26 = c => cached('g26' + c, () => json('data2026/' + slug(c) + '.json'));
const res26 = c => cached('r26' + c, () => manifest.results2026 ? json('results2026/' + slug(c) + '.json') : Promise.resolve({precincts: {}}));
const demo26 = c => cached('d26' + c, () => manifest.demographics ? json('demographics/' + slug(c) + '.json') : Promise.resolve({precincts: {}}));
const geo24 = c => cached('g24' + c, () => json('data/' + slug(c) + '.json'));
const districtGeo = kind => cached('dist' + kind, async () => {
  const g = await json('districts/' + kind + '.geojson');
  for (const f of g.features) { f.bbox = bboxOf(f.geometry); f.labelPoint = interiorPoint(f.geometry); }
  g.features.sort((a, b) => a.properties.district - b.properties.district);
  return g;
});

/* precinct features per county for the 2026 geography, enriched with results and demographics */
const loaded26 = new Map(), loaded24 = new Map();
async function county26(name) {
  return cached('c26' + name, async () => {
    const [g, r, dm] = await Promise.all([geo26(name), res26(name), demo26(name)]);
    const feats = g.precincts.map(p => ({type: 'Feature', properties: {
      id: p.id, name: p.name, county: name, key: name + '|' + p.id
    }, geometry: pathToGeometry(p.path), _p: p, _r: r.precincts[p.id] || {}, _d: dm.precincts[p.id] || null}));
    const out = {features: feats, byId: new Map(feats.map(f => [f.properties.id, f])), share: r.precinct_row_share};
    feats.forEach(f => { f.bbox = bboxOf(f.geometry); });
    loaded26.set(name, out);
    paintPrecincts();
    return out;
  });
}
async function county24(name) {
  return cached('c24' + name, async () => {
    const d = await geo24(name);
    const feats = d.precincts.map(p => ({type: 'Feature', properties: {id: p.id, name: p.name, county: name, key: name + '|' + p.id,
      trump: p.trump, harris: p.harris, other: p.other, total: p.total}, geometry: pathToGeometry(p.path)}));
    const out = {features: feats, byId: new Map(feats.map(f => [f.properties.id, f]))};
    loaded24.set(name, out);
    paintPrecincts();
    return out;
  });
}

/* ---------- Contests ---------- */
const contestsReady = () => !!contests;
const isDistrictContest = k => k === 'congress' || k === 'senate' || k === 'house';
function contestList() {
  if (!contests) return [];
  return [
    ...contests.statewide.map(c => ({key: c.key, label: c.label})),
    {key: 'congress', label: 'U.S. House (all 14 districts)'},
    {key: 'senate', label: 'N.C. Senate (all 50 districts)'},
    {key: 'house', label: 'N.C. House (all 120 districts)'}
  ];
}
const statewideOf = k => contests?.statewide.find(c => c.key === k);
function candidatesOf(ck) {
  if (!contests) return [];
  if (ck.includes(':')) { const [kind, d] = ck.split(':'); return contests.districts[kind][d]?.candidates || []; }
  return statewideOf(ck)?.candidates || [];
}
/* lean of a vote vector in contest ck: {m: signed margin (+R / +For), side: 'r'|'d'|'for'|'against'|'x', label} */
function leanOf(ck, votes) {
  const cands = candidatesOf(ck);
  if (!votes || !cands.length) return null;
  const total = votes.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const idx = n => cands.findIndex(c => c.name === n || c.party === n);
  const ballot = cands.some(c => c.name === 'For');
  if (ballot) {
    const f = votes[idx('For')] || 0, a = votes[idx('Against')] || 0;
    return {m: (f - a) / total, kind: 'ballot', total, label: (f >= a ? 'For +' : 'Against +') + (100 * Math.abs(f - a) / total).toFixed(1)};
  }
  const ri = cands.findIndex(c => c.party === 'Republican'), di = cands.findIndex(c => c.party === 'Democratic');
  if (ri >= 0 && di >= 0) {
    const m = ((votes[ri] || 0) - (votes[di] || 0)) / total;
    return {m, kind: 'rd', total, label: m === 0 ? 'Tied' : (m > 0 ? 'R +' : 'D +') + (100 * Math.abs(m)).toFixed(1)};
  }
  let w = 0; votes.forEach((v, i) => { if (v > votes[w]) w = i; });
  const p = cands[w]?.party;
  return {m: p === 'Republican' ? 1 : p === 'Democratic' ? -1 : 0, kind: 'solo', total, label: (cands[w]?.name || '') + ' (no major-party opponent)', party: p};
}
function leanColor(l) {
  if (!l) return NONE;
  const s = Math.abs(l.m) >= .3 ? 2 : Math.abs(l.m) >= .1 ? 1 : 0;
  if (l.kind === 'ballot') return l.m === 0 ? TIE : (l.m > 0 ? FOR : AGAINST)[s];
  if (l.kind === 'solo') return PARTY_FILL[l.party] || NONE;
  return l.m === 0 ? TIE : (l.m > 0 ? R : D)[s];
}
const leanClass = l => !l || l.m === 0 ? '' : l.kind === 'ballot' ? (l.m > 0 ? 'r' : 'd') : l.m > 0 ? 'r' : 'd';
/* votes for the selected contest in a precinct: district contests pick the precinct's district entry */
function precinctVotes(f, ck) {
  if (!isDistrictContest(ck)) return [ck, f._r[ck]];
  const entries = Object.keys(f._r).filter(k => k.startsWith(ck + ':'));
  if (!entries.length) return [null, null];
  entries.sort((a, b) => sum(f._r[b]) - sum(f._r[a]));
  return [entries[0], f._r[entries[0]], entries.length > 1 ? entries : null];
}
const MAJOR = ['Republican', 'Democratic'];
const isFlip = c => MAJOR.includes(c.sitting_party) && c.winner_party && c.sitting_party !== c.winner_party;
const surname = n => (n || '').replace(/[,.]/g, ' ').split(/\s+/).filter(w => w && !/^(jr|sr|ii|iii|iv|md)$/i.test(w)).pop()?.toLowerCase() || '';
const sameMember = (a, b) => surname(a) === surname(b);
const sum = a => (a || []).reduce((x, y) => x + y, 0);

/* ---------- Demographics ---------- */
const MEASURES = {
  party_adv: {label: 'Party registration edge (R − D)', group: 'Registration', diverging: true},
  pct_dem: {label: '% registered Democratic', group: 'Registration'},
  pct_rep: {label: '% registered Republican', group: 'Registration'},
  pct_una: {label: '% registered unaffiliated', group: 'Registration'},
  pct_u30: {label: '% of registrants under 30', group: 'Age'},
  pct_65p: {label: '% of registrants 65 and older', group: 'Age'},
  pct_black: {label: '% Black registrants (self-reported)', group: 'Race and ethnicity'},
  pct_white: {label: '% white registrants (self-reported)', group: 'Race and ethnicity'},
  pct_hisp: {label: '% Hispanic/Latino registrants', group: 'Race and ethnicity'},
  pct_asian: {label: '% Asian registrants', group: 'Race and ethnicity'},
  pct_race_u: {label: '% race undesignated', group: 'Race and ethnicity'},
  turnout26: {label: '2026 turnout (of registrants)', group: 'Turnout'},
  dropoff_pct: {label: '% of 2024 voters who skipped 2026', group: 'Turnout'},
  dropoff_n: {label: '2024 voters who skipped 2026 (count)', group: 'Turnout', count: true},
  inactive_pct: {label: '% of registrants inactive', group: 'Registration'},
  vap_hisp: {label: 'Census 2020: % Hispanic of voting-age pop.', group: 'Census 2020'},
  vap_black: {label: 'Census 2020: % Black (non-Hispanic) of VAP', group: 'Census 2020'},
  vap_white: {label: 'Census 2020: % white (non-Hispanic) of VAP', group: 'Census 2020'},
  vap_asian: {label: 'Census 2020: % Asian (non-Hispanic) of VAP', group: 'Census 2020'}
};
let VF = {}, CF = {};
const vget = (r, k) => r?.v ? r.v[VF[k]] : null;
const cget = (r, k) => r?.c ? r.c[CF[k]] : null;
function measureValue(r, m) {
  if (!r) return null;
  const reg = vget(r, 'reg'), vap = cget(r, 'vap');
  const ratio = (a, b) => a == null || !b ? null : a / b;
  switch (m) {
    case 'party_adv': return ratio(vget(r, 'party_REP') - vget(r, 'party_DEM'), reg);
    case 'pct_dem': return ratio(vget(r, 'party_DEM'), reg);
    case 'pct_rep': return ratio(vget(r, 'party_REP'), reg);
    case 'pct_una': return ratio(vget(r, 'party_UNA'), reg);
    case 'pct_u30': return ratio(vget(r, 'age_u30'), reg);
    case 'pct_65p': return ratio(vget(r, 'age_65+'), reg);
    case 'pct_black': return ratio(vget(r, 'race_B'), reg);
    case 'pct_white': return ratio(vget(r, 'race_W'), reg);
    case 'pct_hisp': return ratio(vget(r, 'eth_HL'), reg);
    case 'pct_asian': return ratio(vget(r, 'race_A'), reg);
    case 'pct_race_u': return ratio(vget(r, 'race_U'), reg);
    case 'turnout26': return ratio(vget(r, 'voted26'), vget(r, 'univ26'));
    case 'dropoff_pct': return ratio(vget(r, 'dropoff'), vget(r, 'voted24'));
    case 'dropoff_n': return vget(r, 'dropoff');
    case 'inactive_pct': return ratio(vget(r, 'inactive'), reg);
    case 'vap_hisp': return ratio(cget(r, 'vap_hisp'), vap);
    case 'vap_black': return ratio(cget(r, 'vap_nh_black'), vap);
    case 'vap_white': return ratio(cget(r, 'vap_nh_white'), vap);
    case 'vap_asian': return ratio(cget(r, 'vap_nh_asian'), vap);
  }
  return null;
}
function measureBreaks(m, level) {
  const M = MEASURES[m];
  if (M.diverging) return [-.3, -.15, -.05, .05, .15, .3];
  if (M.count) return level === 'precinct' ? [100, 250, 500, 1000, 2000] : level === 'county' ? [2000, 5000, 15000, 40000, 100000] : [5000, 10000, 20000, 40000, 80000];
  if (m === 'turnout26') return [.35, .45, .5, .55, .6];
  if (m === 'dropoff_pct') return [.15, .25, .3, .35, .45];
  if (m.startsWith('pct_dem') || m.startsWith('pct_rep') || m === 'pct_una') return [.2, .3, .4, .5, .6];
  if (m === 'pct_white' || m === 'vap_white') return [.3, .45, .6, .75, .9];
  return [.02, .05, .1, .2, .4];
}
const DIV = ['#245f9e', '#4f8fc9', '#9cc3e4', '#8a8f99', '#e8a29b', '#d4605a', '#a8302f'];
function measureColor(v, m, level) {
  if (v == null || Number.isNaN(v)) return NONE;
  const b = measureBreaks(m, level), i = b.filter(x => v >= x).length;
  return MEASURES[m].diverging ? DIV[i] : SEQ[i];
}
function measureText(v, m) {
  if (v == null || Number.isNaN(v)) return 'No data';
  if (MEASURES[m].count) return fmt(v);
  if (MEASURES[m].diverging) return v === 0 ? 'Even' : (v > 0 ? 'R +' : 'D +') + (100 * Math.abs(v)).toFixed(1) + ' pts';
  return (100 * v).toFixed(1) + '%';
}
const demoLevel = (level, key) => demo?.levels?.[level]?.[String(key)] || null;

/* ---------- Map ---------- */
function padding() { return desktop.matches ? {top: 80, bottom: 80, left: 410, right: 70} : {top: 24, bottom: 24, left: 24, right: 24}; }
/* Padding for framing a selected district so its whole outline stays inside the visible map, clear of the
   panel and tabs (desktop), the zoom controls, the attribution, and the legend. */
function districtPadding() {
  const mr = map.getContainer().getBoundingClientRect();
  const pad = {top: 30, bottom: 30, left: 30, right: 30};
  const over = r => r.width > 1 && r.height > 1 && r.right > mr.left && r.left < mr.right && r.bottom > mr.top && r.top < mr.bottom;
  const els = [];
  if (desktop.matches) els.push([document.querySelector('.panel'), 'left'], [document.querySelector('.tabs'), 'top'], [document.querySelector('.legend'), 'bottom']);
  document.querySelectorAll('#map .maplibregl-ctrl-bottom-right > *, #map .maplibregl-ctrl-bottom-left > *, #map .maplibregl-ctrl-top-right > *, #map .maplibregl-ctrl-top-left > *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (el.classList.contains('maplibregl-ctrl-attrib')) { els.push([el, 'bottom']); return; }
    els.push([el, r.left + r.width / 2 > mr.left + mr.width / 2 ? 'right' : 'left']);
  });
  for (const [el, side] of els) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (!over(r) || getComputedStyle(el).visibility === 'hidden') continue;
    if (side === 'left') pad.left = Math.max(pad.left, r.right - mr.left + 22);
    if (side === 'right') pad.right = Math.max(pad.right, mr.right - r.left + 18);
    if (side === 'top') pad.top = Math.max(pad.top, r.bottom - mr.top + 18);
    if (side === 'bottom') pad.bottom = Math.max(pad.bottom, mr.bottom - r.top + 18);
  }
  // controls stacked on the right also sit low on phones; keep the bottom clear of the lowest control group
  const fit1 = (a, b, size) => { if (pad[a] + pad[b] > size - 60) { const k = (size - 60) / (pad[a] + pad[b]); pad[a] *= k; pad[b] *= k; } };
  fit1('left', 'right', mr.width); fit1('top', 'bottom', mr.height);
  return pad;
}
function fitDistrict(box) {
  map.fitBounds([[box[0], box[1]], [box[2], box[3]]], {padding: districtPadding(), maxZoom: 12.5, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900});
}
function fit(box, maxZoom = 12.5) {
  map.fitBounds([[box[0], box[1]], [box[2], box[3]]], {padding: padding(), maxZoom, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900});
}
class HomeControl {
  onAdd() {
    this.el = h('div', {class: 'maplibregl-ctrl maplibregl-ctrl-group'},
      h('button', {type: 'button', class: 'maplibregl-ctrl-home', title: 'Show all of North Carolina', 'aria-label': 'Show all of North Carolina', onclick: goHome, text: '⌂'}));
    return this.el;
  }
  onRemove() { this.el.remove(); }
}
const empty = () => ({type: 'FeatureCollection', features: []});
function addLayers() {
  const before = map.getLayer('highway_name_other') ? 'highway_name_other' : undefined;
  map.addSource('counties', {type: 'geojson', data: {type: 'FeatureCollection', features: counties}, promoteId: 'county'});
  map.addSource('county-labels', {type: 'geojson', data: {type: 'FeatureCollection', features: counties.map(f => ({type: 'Feature', properties: {county: f.properties.county}, geometry: {type: 'Point', coordinates: f.labelPoint}}))}});
  map.addSource('precincts', {type: 'geojson', data: empty(), promoteId: 'key', tolerance: .25});
  map.addSource('districts', {type: 'geojson', data: empty(), promoteId: 'district'});
  map.addSource('district-labels', {type: 'geojson', data: empty()});
  const hover = (on, off) => ['case', ['boolean', ['feature-state', 'hover'], false], on, off];
  map.addLayer({id: 'counties-fill', type: 'fill', source: 'counties', paint: {'fill-color': ['coalesce', ['get', 'fill'], NONE], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], PRECINCT_ZOOM - .4, .72, PRECINCT_ZOOM + .2, .08]}}, before);
  map.addLayer({id: 'precincts-fill', type: 'fill', source: 'precincts', paint: {
    'fill-color': ['coalesce', ['get', 'fill'], NONE],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], PRECINCT_ZOOM - .6, ['case', ['!=', ['coalesce', ['get', 'pat'], ''], ''], 0, ['case', ['get', 'sel'], ['*', .8, ['coalesce', ['get', 'op'], 1]], 0]], PRECINCT_ZOOM + .2, ['case', ['!=', ['coalesce', ['get', 'pat'], ''], ''], 0, ['*', .7, ['coalesce', ['get', 'op'], 1]]], 12, ['case', ['!=', ['coalesce', ['get', 'pat'], ''], ''], 0, ['*', .58, ['coalesce', ['get', 'op'], 1]]]]
  }}, before);
  ensureYpncPatterns();
  map.addLayer({id: 'precincts-ypnc', type: 'fill', source: 'precincts', filter: ['!=', ['get', 'pat'], ''], paint: {
    'fill-pattern': ['get', 'pat'],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], PRECINCT_ZOOM - .6, ['case', ['get', 'sel'], ['*', .8, ['coalesce', ['get', 'op'], 1]], 0], PRECINCT_ZOOM + .2, ['*', .7, ['coalesce', ['get', 'op'], 1]], 12, ['*', .58, ['coalesce', ['get', 'op'], 1]]]
  }}, before);
  map.addLayer({id: 'precincts-line', type: 'line', source: 'precincts', paint: {
    'line-color': '#0a1424', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .3, 13, 1.2],
    'line-opacity': ['interpolate', ['linear'], ['zoom'], PRECINCT_ZOOM - .6, ['case', ['get', 'sel'], 1, 0], PRECINCT_ZOOM + .2, 1]
  }}, before);
  map.addLayer({id: 'precinct-picked', type: 'line', source: 'precincts', filter: ['==', ['get', 'key'], ''], paint: {'line-color': '#ffd166', 'line-width': 3}}, before);
  map.addLayer({id: 'precincts-hover', type: 'line', source: 'precincts', paint: {'line-color': '#ffffff', 'line-width': 1.6, 'line-opacity': hover(.95, 0)}}, before);
  // while a district is selected on a chamber tab, the other districts are dimmed so the selected district's whole area stands out
  const dimmed = ['boolean', ['feature-state', 'dim'], false];
  const dop = base => ['case', dimmed, ['*', .32, base], base];
  map.addLayer({id: 'districts-fill', type: 'fill', source: 'districts', paint: {'fill-color': ['coalesce', ['get', 'fill'], NONE],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], PRECINCT_ZOOM - .6, hover(.85, dop(['coalesce', ['get', 'op'], .58])), PRECINCT_ZOOM + .2, hover(.5, dop(['coalesce', ['get', 'op2'], .58]))]}}, before);
  // district outlines: on the NC House / NC Senate / U.S. House tabs, a light line over a dark casing; elsewhere (2026 results) the original line
  const chamber = ['==', ['coalesce', ['get', 'chamber'], 0], 1];
  const dsel = ['boolean', ['feature-state', 'selected'], false];
  map.addLayer({id: 'districts-casing', type: 'line', source: 'districts', layout: {'line-join': 'round', 'line-cap': 'round'}, paint: {
    'line-color': '#050b14', 'line-opacity': ['case', chamber, ['case', dimmed, .35, .85], 0],
    'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.6, 9, 3.6, 12, 5]
  }}, before);
  map.addLayer({id: 'districts-line', type: 'line', source: 'districts', layout: {'line-join': 'round', 'line-cap': 'round'}, paint: {
    'line-color': ['case', chamber, '#eef3fa', ['coalesce', ['get', 'line'], '#0a1424']],
    'line-opacity': ['case', ['all', chamber, dimmed], .45, 1],
    'line-width': ['interpolate', ['linear'], ['zoom'], 6, ['case', chamber, 1.1, .7], 9, ['case', chamber, 1.6, 1.5], 11, ['case', chamber, 2.2, 2], 13, ['case', chamber, 2.6, 2]]
  }}, before);
  map.addLayer({id: 'districts-hover', type: 'line', source: 'districts', layout: {'line-join': 'round', 'line-cap': 'round'}, paint: {
    'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.8, 11, 3],
    'line-opacity': ['case', ['all', chamber, ['boolean', ['feature-state', 'hover'], false], ['!', dsel]], .95, 0]
  }}, before);
  map.addLayer({id: 'districts-selected', type: 'line', source: 'districts', layout: {'line-join': 'round', 'line-cap': 'round'}, paint: {
    'line-color': '#ffd166', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.6, 11, 3.6],
    'line-opacity': ['case', ['all', chamber, dsel], 1, 0]
  }}, before);
  map.addLayer({id: 'counties-line', type: 'line', source: 'counties', paint: {
    'line-color': ['case', ['boolean', ['feature-state', 'selected'], false], '#ffffff', '#c8d3e3'],
    'line-width': ['interpolate', ['linear'], ['zoom'], 6, ['case', ['boolean', ['feature-state', 'selected'], false], 2.4, .5], 10, ['case', ['boolean', ['feature-state', 'selected'], false], 2.8, 1.4]],
    'line-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 1, .55]
  }}, before);
  map.addLayer({id: 'counties-hover', type: 'line', source: 'counties', paint: {'line-color': '#ffffff', 'line-width': 2, 'line-opacity': hover(.9, 0)}}, before);
  map.addLayer({id: 'county-labels', type: 'symbol', source: 'county-labels', maxzoom: PRECINCT_ZOOM + 1.5,
    layout: {'text-field': ['get', 'county'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 9, 9, 12], 'text-font': ['Noto Sans Regular']},
    paint: {'text-color': '#e7edf6', 'text-halo-color': '#0a1424', 'text-halo-width': 1.2}});
  map.addLayer({id: 'district-labels', type: 'symbol', source: 'district-labels',
    layout: {'text-field': ['get', 'label'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 10, 10, 14], 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': false},
    paint: {'text-color': '#ffffff', 'text-halo-color': '#0a1424', 'text-halo-width': 1.4}});
}

/* which map elements a layer uses */
function layerMode() {
  const l = state.layer;
  if (CHAMBERS[l]) return {districts: l, precincts: false, counties: false};
  if (l === 'results' && isDistrictContest(state.contest)) return {districts: state.contest, precincts: '26', counties: false};
  if (l === 'results' || l === 'demographics' || l === 'chairs') return {districts: null, precincts: '26', counties: true};
  if (l === 'r2024') return {districts: null, precincts: '24', counties: true};
  return {districts: null, precincts: false, counties: true};
}
function countyFill(p) {
  const l = state.layer, name = p.county;
  if (l === 'results') {
    const c = contests?.counties?.[name];
    return leanColor(c ? leanOf(state.contest, c[state.contest]) : null);
  }
  if (l === 'demographics') return measureColor(measureValue(demoLevel('county', name), state.measure), state.measure, 'county');
  if (l === 'r2024') { const m = p.total ? (p.trump - p.harris) / p.total : null; return leanColor(m == null ? null : {m, kind: 'rd'}); }
  if (l === 'population') return POP_SHADES[POP_STEPS.filter(n => (p.population || 0) >= n).length];
  if (l === 'government') return PARTY_FILL[p.party_control] || '#455467';
  if (l === 'chairs') return ypncCount(name) ? CHAIR_YPNC_COUNTY : chairData(name) ? CHAIR_COUNTY : CHAIR_NONE;
  return NONE;
}
function paintCounties() {
  for (const f of counties) f.properties.fill = countyFill(f.properties);
  map.getSource('counties')?.setData({type: 'FeatureCollection', features: counties});
}
function precinctFill(f) {
  if (state.layer === 'chairs') { const st = chairStatus(f.properties.county, f.properties.id); return st === 'filled' ? CHAIR_FILLED : NONE; }
  if (state.layer === 'demographics') return measureColor(measureValue(f._d, state.measure), state.measure, 'precinct');
  const [ck, votes] = precinctVotes(f, state.contest);
  return leanColor(ck ? leanOf(ck, votes) : null);
}
let paintQueued = false;
function paintPrecincts() {
  if (paintQueued || !map) return;
  paintQueued = true;
  requestAnimationFrame(() => {
    paintQueued = false;
    const mode = layerMode();
    let feats = [];
    if (mode.precincts === '26') {
      for (const [name, c] of loaded26) {
        const partial = state.layer === 'results' && c.share != null && c.share < .9;
        for (const f of c.features) {
          f.properties.fill = precinctFill(f);
          f.properties.op = partial ? .45 : 1;
          f.properties.sel = name === state.county;
          f.properties.pat = state.layer === 'chairs' && ypncOf(name, f.properties.id) ? ypncPattern(f) : '';
          feats.push(f);
        }
      }
    } else if (mode.precincts === '24') {
      for (const [name, c] of loaded24) for (const f of c.features) {
        const p = f.properties, m = p.total ? (p.trump - p.harris) / p.total : null;
        p.fill = leanColor(m == null ? null : {m, kind: 'rd'}); p.op = 1; p.sel = name === state.county;
        feats.push(f);
      }
    }
    map.getSource('precincts')?.setData({type: 'FeatureCollection', features: feats});
  });
}
async function paintDistricts() {
  const mode = layerMode();
  if (!mode.districts) {
    map.getSource('districts')?.setData(empty());
    map.getSource('district-labels')?.setData(empty());
    return;
  }
  const kind = mode.districts, g = await districtGeo(kind);
  if (layerMode().districts !== kind) return;
  const asResults = state.layer === 'results';
  for (const f of g.features) {
    const d = f.properties.district, c = contests?.districts?.[kind]?.[d];
    const p = f.properties;
    if (asResults) {
      const l = c ? leanOf(kind + ':' + d, c.candidates.map(x => x.votes)) : null;
      p.fill = leanColor(l); p.op = .72; p.op2 = 0; p.line = '#ffffff'; p.chamber = 0;
    } else {
      p.fill = PARTY_FILL[c?.winner_party] || '#59687a';
      p.op = c?.pending ? .35 : .58; p.op2 = p.op; p.line = '#0a1424'; p.chamber = 1;
    }
    p.label = String(d);
  }
  map.getSource('districts').setData(g);
  map.getSource('district-labels').setData({type: 'FeatureCollection', features: g.features.map(f => ({type: 'Feature', properties: {label: f.properties.label}, geometry: {type: 'Point', coordinates: f.labelPoint}}))});
}
function loadVisible() {
  const mode = layerMode();
  if (!mode.precincts) return;
  const loader = mode.precincts === '26' ? county26 : county24;
  if (map.getZoom() >= PRECINCT_ZOOM - .6) {
    const b = map.getBounds(), view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    for (const f of counties) {
      const x = f.bbox;
      if (x[0] <= view[2] && x[2] >= view[0] && x[1] <= view[3] && x[3] >= view[1]) loader(f.properties.county).catch(() => {});
    }
  }
  if (state.county) loader(state.county).catch(() => {});
}

/* hover + popup */
const HOVERABLE = ['precincts-fill', 'districts-fill', 'counties-fill'];
function setHover(target) {
  if (hovered && (!target || hovered.source !== target.source || hovered.id !== target.id)) map.setFeatureState(hovered, {hover: false});
  hovered = target;
  if (target) map.setFeatureState(target, {hover: true});
}
function pickFeature(point) {
  const mode = layerMode(), layers = [];
  if (mode.precincts && map.getZoom() >= PRECINCT_ZOOM - .6) layers.push('precincts-fill');
  if (mode.districts && state.layer !== 'results') layers.push('districts-fill');
  if (mode.precincts && state.county) layers.push('precincts-fill');
  if (mode.counties || (state.layer === 'results' && isDistrictContest(state.contest))) layers.push('counties-fill');
  if (mode.districts && state.layer === 'results') layers.splice(1, 0, 'districts-fill');
  const hits = map.queryRenderedFeatures(point, {layers: [...new Set(layers)].filter(id => map.getLayer(id))});
  const order = l => l === 'precincts-fill' ? 0 : l === 'districts-fill' ? 1 : 2;
  hits.sort((a, b) => order(a.layer.id) - order(b.layer.id));
  const visible = hits.filter(f => f.layer.id !== 'precincts-fill' || map.getZoom() >= PRECINCT_ZOOM - .2 || f.properties.sel);
  return visible[0] || null;
}
function hoverText(f) {
  const p = f.properties, src = f.layer.id;
  if (src === 'precincts-fill') {
    if (state.layer === 'r2024') { const m = p.total ? (p.trump - p.harris) / p.total : null; return [p.county + ' · Precinct ' + p.name, m == null ? 'No votes' : (m > 0 ? 'Trump +' : 'Harris +') + (100 * Math.abs(m)).toFixed(1) + ' (2024)']; }
    if (state.layer === 'chairs') { const st = chairStatus(p.county, p.id), y = ypncOf(p.county, p.id), t = st === 'filled' ? 'Precinct chair: filled' : st === 'open' ? 'Precinct chair: open' : chairData(p.county) ? 'Not listed' : 'Status not published by county party'; return [p.county + ' · ' + p.name, y ? 'YPNC confirmed candidate · ' + t : t]; }
    const full = loaded26.get(p.county)?.byId.get(p.id);
    if (!full) return [p.county + ' · ' + p.name, ''];
    if (state.layer === 'demographics') return [p.county + ' · ' + p.name, MEASURES[state.measure].label + ': ' + measureText(measureValue(full._d, state.measure), state.measure)];
    const [ck, votes] = precinctVotes(full, state.contest), l = ck ? leanOf(ck, votes) : null;
    return [p.county + ' · ' + p.name + (ck && ck.includes(':') ? ' · ' + contestLabel(ck) : ''), l ? l.label + ' · ' + fmt(l.total) + ' votes on precinct rows' : 'No precinct-row votes in this contest'];
  }
  if (src === 'districts-fill') {
    const kind = layerMode().districts, c = contests?.districts?.[kind]?.[p.district];
    return [CHAMBERS[kind].noun + ' ' + p.district, c ? (c.winner + ' (' + (PARTY_SHORT[c.winner_party] || c.winner_party) + ')' + (c.pending ? ' · recount/pending' : ' · elected 2026')) : ''];
  }
  const name = p.county;
  if (state.layer === 'results') { const c = contests?.counties?.[name], l = c ? leanOf(state.contest, c[state.contest]) : null; return [name + ' County', l ? l.label : '']; }
  if (state.layer === 'demographics') return [name + ' County', MEASURES[state.measure].label + ': ' + measureText(measureValue(demoLevel('county', name), state.measure), state.measure)];
  if (state.layer === 'r2024') { const m = (p.trump - p.harris) / p.total; return [name + ' County', (m > 0 ? 'Trump +' : 'Harris +') + (100 * Math.abs(m)).toFixed(1) + ' (2024)']; }
  if (state.layer === 'population') return [name + ' County', fmt(p.population) + ' residents'];
  if (state.layer === 'chairs' && chairActive(name)) { const n = chairCounts(name), y = ypncCount(name); return [name + ' County', (y ? y + ' YPNC confirmed candidate' + (y > 1 ? 's' : '') + (chairData(name) ? ' · ' : '') : '') + (chairData(name) ? 'Precinct chairs: ' + n.filled + ' of ' + n.total + ' filled' : '')] }
  return [name + ' County', state.layer === 'government' ? 'Governing majority: unverified' : 'Precinct chairs: not compiled'];
}
function onMove(e) {
  const f = pickFeature(e.point);
  if (!f) { setHover(null); popup.remove(); map.getCanvas().style.cursor = ''; return; }
  setHover({source: f.source, id: f.id});
  map.getCanvas().style.cursor = 'pointer';
  if (!desktop.matches) return;
  const [a, b] = hoverText(f);
  popup.setLngLat(e.lngLat).setDOMContent(h('div', {}, h('strong', {text: a}), h('span', {text: b}))).addTo(map);
}
function onClick(e) {
  const f = pickFeature(e.point);
  if (!f) return;
  popup.remove();
  const p = f.properties;
  if (f.layer.id === 'precincts-fill') return state.layer === 'r2024' ? selectPrecinct24(p.county, p.id) : selectPrecinct(p.county, p.id);
  if (f.layer.id === 'districts-fill') return selectDistrict(layerMode().districts, p.district);
  return selectCounty(p.county);
}

/* ---------- Panel ---------- */
function setPanel(...kids) { $('panel').replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false && k !== '')); }
function status(msg) { $('search-status').textContent = msg || ''; }
function head({eyebrow, title, lede, back}) {
  return [
    h('div', {class: 'head'}, back ? h('button', {class: 'back', type: 'button', 'aria-label': 'Back', onclick: back, text: '←'}) : null,
      h('div', {}, h('p', {class: 'eyebrow', text: eyebrow}), h('h2', {text: title}))),
    lede ? h('p', {class: 'lede', text: lede}) : null
  ];
}
function voteTable(ck, votes, opts = {}) {
  const cands = candidatesOf(ck);
  const total = sum(votes);
  const rows = cands.map((c, i) => [c, votes?.[i] || 0]).filter(([, v], i) => v || !opts.hideZero);
  return h('table', {class: 'votes'},
    h('thead', {}, h('tr', {}, h('th', {text: opts.title || 'Candidate'}), h('th', {text: 'Votes'}), h('th', {text: 'Share'}))),
    h('tbody', {}, rows.map(([c, v]) => h('tr', {},
      h('td', {}, h('span', {class: 'dot', style: 'background:' + (PARTY_FILL[c.party] || (c.name === 'For' ? FOR[1] : c.name === 'Against' ? AGAINST[1] : '#8090a8'))}), c.name + (c.party && PARTY_SHORT[c.party] ? ' (' + PARTY_SHORT[c.party] + ')' : '')),
      h('td', {text: fmt(v)}), h('td', {text: pct(v, total)}))),
      h('tr', {class: 'total'}, h('td', {text: 'Total'}), h('td', {text: fmt(total)}), h('td', {text: ''}))));
}
function contestLabel(ck) {
  if (ck.includes(':')) { const [kind, d] = ck.split(':'); return CHAMBERS[kind].label + ' District ' + d; }
  if (isDistrictContest(ck)) return CHAMBERS[ck].label + ' (all ' + CHAMBERS[ck].seats + ' districts)';
  return statewideOf(ck)?.label || ck;
}
function select(id, options, value, onchange, label) {
  return h('label', {class: 'pick'}, h('span', {class: 'visually-hidden', text: label}),
    h('select', {id, onchange: e => onchange(e.target.value), 'aria-label': label},
      options.map(o => o.group ? h('optgroup', {label: o.group}, o.items.map(i => h('option', {value: i.key, selected: i.key === value || null, text: i.label})))
        : h('option', {value: o.key, selected: o.key === value || null, text: o.label}))));
}
function contestPicker() {
  return select('contest-select', contestList(), state.contest, v => { state.contest = v; state.district = null; refresh(); }, 'Contest');
}
function measurePicker() {
  const groups = {};
  for (const [k, m] of Object.entries(MEASURES)) (groups[m.group] ||= []).push({key: k, label: m.label});
  return select('measure-select', Object.entries(groups).map(([g, items]) => ({group: g, items})), state.measure, v => { state.measure = v; refresh(); }, 'Demographic measure');
}

/* demographic breakdown block for any aggregate record r */
function bars(rows, total) {
  return h('ul', {class: 'mini'}, rows.map(([label, n, color]) => h('li', {},
    h('span', {class: 'mini-label', text: label}),
    h('span', {class: 'mini-bar'}, h('i', {style: 'width:' + (total ? Math.max(1, 100 * n / total) : 0) + '%;background:' + (color || '#5b8db8')})),
    h('span', {class: 'mini-num', text: pct(n, total) + ' · ' + fmt(n)}))));
}
function demoBlock(r, scope) {
  if (!r?.v && !r?.c) return h('div', {class: 'section'}, h('h3', {text: 'Voters'}), h('p', {class: 'note', text: 'No registration or Census aggregate is available for this ' + scope + '.'}));
  const reg = vget(r, 'reg');
  const out = [h('h3', {}, 'Registered voters', h('small', {text: fmt(reg) + ' (' + fmt(vget(r, 'active')) + ' active, ' + fmt(vget(r, 'inactive')) + ' inactive)'}))];
  if (r.v) {
    out.push(h('p', {class: 'sub-h', text: 'Party'}), bars([['Democratic', vget(r, 'party_DEM'), PARTY_FILL.Democratic], ['Republican', vget(r, 'party_REP'), PARTY_FILL.Republican], ['Unaffiliated', vget(r, 'party_UNA'), PARTY_FILL.Unaffiliated], ['Libertarian', vget(r, 'party_LIB'), PARTY_FILL.Libertarian], ['Green', vget(r, 'party_GRE'), PARTY_FILL.Green]], reg));
    out.push(h('p', {class: 'sub-h', text: 'Age (at end of 2026)'}), bars([['18–24', vget(r, 'age_18-24')], ['25–34', vget(r, 'age_25-34')], ['35–44', vget(r, 'age_35-44')], ['45–64', vget(r, 'age_45-64')], ['65+', vget(r, 'age_65+')]], reg));
    out.push(h('p', {class: 'sub-h', text: 'Race (self-reported on registration)'}), bars([['White', vget(r, 'race_W')], ['Black', vget(r, 'race_B')], ['Asian', vget(r, 'race_A')], ['American Indian', vget(r, 'race_I')], ['Two or more', vget(r, 'race_M')], ['Other', vget(r, 'race_O')], ['Undesignated', vget(r, 'race_U'), '#4b5568']], reg));
    out.push(h('p', {class: 'sub-h', text: 'Ethnicity'}), bars([['Hispanic/Latino', vget(r, 'eth_HL')], ['Not Hispanic', vget(r, 'eth_NL')], ['Undesignated', vget(r, 'eth_UN'), '#4b5568']], reg));
    out.push(h('p', {class: 'sub-h', text: 'Sex'}), bars([['Female', vget(r, 'sex_F')], ['Male', vget(r, 'sex_M')], ['Undesignated', vget(r, 'sex_U'), '#4b5568']], reg));
    const u = vget(r, 'univ26'), v = vget(r, 'voted26');
    out.push(h('h3', {class: 'gap'}, '2026 turnout', h('small', {text: pct(v, u) + ' · ' + fmt(v) + ' of ' + fmt(u)})));
    const trow = (label, vk, uk) => [label + ' (' + pct(vget(r, vk), vget(r, uk)) + ')', vget(r, vk), vget(r, uk)];
    const tbl = rows => h('table', {class: 'votes'}, h('thead', {}, h('tr', {}, h('th', {text: 'Group'}), h('th', {text: 'Voted'}), h('th', {text: 'Turnout'}))),
      h('tbody', {}, rows.map(([label, vv, uu]) => h('tr', {}, h('td', {text: label}), h('td', {text: fmt(vv)}), h('td', {text: pct(vv, uu)})))));
    out.push(tbl([['Democrats', vget(r, 'v26_DEM'), vget(r, 'u26_DEM')], ['Republicans', vget(r, 'v26_REP'), vget(r, 'u26_REP')], ['Unaffiliated', vget(r, 'v26_UNA'), vget(r, 'u26_UNA')], ['Other parties', vget(r, 'v26_OTH'), vget(r, 'u26_OTH')],
      ['Age 18–24', vget(r, 'v26_age_18-24'), vget(r, 'u26_age_18-24')], ['Age 25–34', vget(r, 'v26_age_25-34'), vget(r, 'u26_age_25-34')], ['Age 35–44', vget(r, 'v26_age_35-44'), vget(r, 'u26_age_35-44')], ['Age 45–64', vget(r, 'v26_age_45-64'), vget(r, 'u26_age_45-64')], ['Age 65+', vget(r, 'v26_age_65+'), vget(r, 'u26_age_65+')],
      ['White, not Hispanic', vget(r, 'v26_White NH'), vget(r, 'u26_White NH')], ['Black, not Hispanic', vget(r, 'v26_Black NH'), vget(r, 'u26_Black NH')], ['Hispanic/Latino', vget(r, 'v26_Hispanic'), vget(r, 'u26_Hispanic')], ['Asian, not Hispanic', vget(r, 'v26_Asian NH'), vget(r, 'u26_Asian NH')], ['Other/undesignated', vget(r, 'v26_Other/undesignated'), vget(r, 'u26_Other/undesignated')]]));
    out.push(h('p', {class: 'note', text: fmt(vget(r, 'dropoff')) + ' registrants here voted in the November 2024 general election but not in November 2026 (' + pct(vget(r, 'dropoff'), vget(r, 'voted24')) + ' of 2024 voters still registered).'}));
  }
  if (r.c) {
    const vap = cget(r, 'vap');
    out.push(h('h3', {class: 'gap'}, 'Census 2020', h('small', {text: fmt(cget(r, 'pop')) + ' residents · ' + fmt(vap) + ' voting age'})));
    out.push(bars([['Hispanic/Latino', cget(r, 'vap_hisp')], ['White, not Hispanic', cget(r, 'vap_nh_white')], ['Black, not Hispanic', cget(r, 'vap_nh_black')], ['Asian, not Hispanic', cget(r, 'vap_nh_asian')], ['American Indian, not Hispanic', cget(r, 'vap_nh_aian')], ['Other or multiracial, not Hispanic', cget(r, 'vap_nh_other')]], vap));
    out.push(h('p', {class: 'note', text: 'Share of voting-age population, 2020 Census P.L. 94-171. Census counts are from 2020; registration counts are from the November 29, 2026 voter file, so the two are not directly comparable.'}));
  }
  return h('div', {class: 'section demo'}, out);
}

function legend() {
  const el = $('legend');
  const item = (c, t) => h('span', {class: 'sw'}, h('i', {style: 'background:' + c}), t);
  const l = state.layer;
  if (l === 'results' && !contests) {
    el.replaceChildren(h('b', {text: '2026 precincts and districts'}), item(NONE, 'Precinct (NCSBE, Aug. 24, 2026)'), h('span', {class: 'hint', text: 'Zoom in or pick a county to see precincts'}));
  } else if (l === 'results') {
    const sw = statewideOf(state.contest), ballot = sw?.candidates.some(c => c.name === 'For');
    const ramp = (cols, t) => h('span', {class: 'sw'}, h('span', {class: 'ramp'}, cols.map(c => h('i', {style: 'background:' + c}))), t);
    el.replaceChildren(h('b', {text: contestLabel(state.contest)}), ballot ? ramp([...AGAINST].reverse(), 'Against') : ramp([...D].reverse(), 'Dem'), ballot ? ramp(FOR, 'For') : ramp(R, 'Rep'),
      h('span', {class: 'hint', text: 'Shade: margin <10, 10–30, 30+ pts'}),
      h('span', {class: 'hint', text: 'Faded precincts: county reports most early votes by site, not precinct'}));
  } else if (l === 'demographics') {
    const m = state.measure, b = measureBreaks(m, map && map.getZoom() >= PRECINCT_ZOOM ? 'precinct' : 'county');
    const cols = MEASURES[m].diverging ? DIV : SEQ;
    const lab = v => MEASURES[m].count ? compact.format(v) : MEASURES[m].diverging ? (v > 0 ? 'R+' : v < 0 ? 'D+' : '') + Math.abs(100 * v) : Math.round(100 * v) + '%';
    el.replaceChildren(h('b', {text: MEASURES[m].label}), ...cols.map((c, i) => item(c, i === 0 ? '< ' + lab(b[0]) : i === cols.length - 1 ? '≥ ' + lab(b[b.length - 1]) : lab(b[i - 1]) + '–' + lab(b[i]))), item(NONE, 'No data'));
  } else if (CHAMBERS[l]) {
    el.replaceChildren(h('b', {text: '2026 winners'}), item(PARTY_FILL.Democratic, 'Democratic'), item(PARTY_FILL.Republican, 'Republican'), item(PARTY_FILL.Unaffiliated, 'Unaffiliated'), h('span', {class: 'hint', text: 'Faded: recount or certification pending'}));
  } else if (l === 'r2024') {
    el.replaceChildren(h('b', {text: '2024 President (historical, 2024 precinct lines)'}), h('span', {class: 'sw'}, h('span', {class: 'ramp'}, [...D].reverse().map(c => h('i', {style: 'background:' + c}))), 'Harris'), h('span', {class: 'sw'}, h('span', {class: 'ramp'}, R.map(c => h('i', {style: 'background:' + c}))), 'Trump'));
  } else if (l === 'population') {
    el.replaceChildren(h('b', {text: 'Residents, July 1, 2025'}), ...POP_SHADES.map((c, i) => item(c, i === 0 ? '< 50k' : i === 4 ? '500k+' : compact.format(POP_STEPS[i - 1]) + '+')));
  } else if (l === 'chairs') {
    el.replaceChildren(h('b', {text: 'Precinct Chairs'}), item(CHAIR_FILLED, 'Filled'), item(NONE, 'Open'), h('span', {class: 'sw', title: 'Green or diagonal green stripes over Filled (gold) or Open (gray) mark a YPNC confirmed candidate'}, h('span', {class: 'ypnc-swatches'}, h('i', {class: 'ypnc-solid'}), h('i', {class: 'ypnc-stripe-filled'}), h('i', {class: 'ypnc-stripe-open'})), 'YPNC Candidate'), item(CHAIR_NONE, 'County not compiled'), h('span', {class: 'hint', text: 'Source: county party websites · Filled seats can still be challenged'}));
  } else el.replaceChildren(item('#455467', l === 'government' ? 'Unverified' : 'Not compiled'));
}

/* ---------- Share (copy link, PNG card, native share) ---------- */
const SHARE_SITE = 'youngpatriotsnc.com/war_map/', SHARE_X = '@YPsofNCarolina';
const niceDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : iso || ''; };
function shareLink(county, id) {
  const q = new URLSearchParams({county});
  if (id) q.set('precinct', id);
  return location.origin + location.pathname + '?' + q;
}
/* the honest status text for a card: never implies a seat is open when the county party has not published status */
function shareInfo(county, id, pname) {
  const d = chairData(county), y = id ? ypncOf(county, id) : null;
  const src = d ? 'Source: ' + county + ' County GOP website, retrieved ' + niceDate(d.retrieved) : null;
  if (!id) {
    if (!d) return {county, eyebrow: 'Precinct Chairs', title: county + ' County', status: 'Precinct chair status not published', tone: 'unknown', explain: 'A precinct chair leads the local Republican Party in one voting precinct. Every precinct elects its chair in 2027.', details: ['The county party has not published its list online.']};
    const v = Object.values(d.precincts || {}), open = v.filter(x => x === 'open').length, filled = v.filter(x => x === 'filled').length;
    return {county, eyebrow: 'Precinct Chairs', title: county + ' County', status: open + ' of ' + v.length + ' precinct chair seats open', tone: open ? 'open' : 'filled', explain: 'A precinct chair leads the local Republican Party in one voting precinct. Open = no chair listed. Filled = one is listed, but every seat is up for election in 2027.',
      details: [src].filter(Boolean)};
  }
  const st = chairStatus(county, id);
  const status = !d ? 'Precinct chair status not published' : st === 'filled' ? 'Precinct chair seat: Filled' : st === 'open' ? 'Precinct chair seat: Open' : 'Not on the county party\u2019s list';
  return {county, id, eyebrow: 'Precinct Chairs \u00b7 ' + county + ' County', title: pname && pname !== id ? pname : 'Precinct ' + id, sub: pname && pname !== id ? 'Precinct ' + id : null,
    explain: !d ? 'A precinct chair leads the local Republican Party in one voting precinct. Every precinct elects its chair in 2027.' : st === 'open' ? 'A precinct chair leads the local Republican Party in one voting precinct. Open = the county party lists no chair. The seat is up for election in 2027.' : st === 'filled' ? 'A precinct chair leads the local Republican Party in one voting precinct. Filled = a chair is listed, but the seat is up for election in 2027.' : 'A precinct chair leads the local Republican Party in one voting precinct.',
    status, tone: !d ? 'unknown' : st === 'filled' ? 'filled' : st === 'open' ? 'open' : 'unknown',
    details: [y ? 'YPNC confirmed candidate running here' : null, !d ? 'The county party has not published its list online.' : src].filter(Boolean)};
}
const fontsReady = once(async () => {
  try { await Promise.all(['400 64px "DM Serif Display"', '800 24px Manrope', '700 24px Manrope', '600 24px Manrope'].map(f => document.fonts.load(f))); await document.fonts.ready; } catch (e) { /* system fonts */ }
});
const badgeImage = once(() => new Promise(resolve => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => resolve(null); im.src = '../assets/nc-badge.png'; }));
function wrapText(g, text, maxW, maxLines = 3) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}
/* fit a serif headline: shrink until it fits in maxLines */
function fitFont(g, text, maxW, size, min, maxLines, weight = '400', family = '"DM Serif Display", Georgia, serif') {
  for (let s = size; s >= min; s -= 2) {
    g.font = weight + ' ' + s + 'px ' + family;
    const words = text.split(' ');
    if (wrapText(g, text, maxW, 99).length <= maxLines && words.every(w => g.measureText(w).width <= maxW)) return s;
  }
  g.font = weight + ' ' + min + 'px ' + family;
  return min;
}
function drawShape(g, info, [x0, y0, x1, y1]) {
  const cf = countyByName.get(info.county);
  if (!cf) return;
  const c = loaded26.get(info.county);
  const b = cf.bbox, k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180);
  const sw = (b[2] - b[0]) * k, shh = b[3] - b[1];
  const s = Math.min((x1 - x0) / sw, (y1 - y0) / shh);
  const ox = x0 + ((x1 - x0) - sw * s) / 2, oy = y0 + ((y1 - y0) - shh * s) / 2;
  const P = ([lon, lat]) => [ox + (lon - b[0]) * k * s, oy + (b[3] - lat) * s];
  const path = geom => { g.beginPath(); for (const poly of polygonsOf(geom)) for (const ring of poly) ring.forEach((pt, i) => { const [x, y] = P(pt); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  const compiled = !!chairData(info.county);
  if (c) {
    for (const f of c.features) {
      const st = chairStatus(info.county, f.properties.id), mine = info.id && f.properties.id === info.id;
      path(f.geometry);
      g.fillStyle = info.id ? (mine ? (st === 'filled' ? CHAIR_FILLED : compiled ? '#8592a8' : '#5d6a80') : '#17253d') : (st === 'filled' ? CHAIR_FILLED : st === 'open' ? '#8592a8' : '#2a3a55');
      g.fill('evenodd');
      g.strokeStyle = '#0a1424'; g.lineWidth = 1; g.stroke();
    }
    const pf = info.id && c.byId.get(info.id);
    if (pf) {
      path(pf.geometry); g.strokeStyle = '#ffd166'; g.lineWidth = 3; g.stroke();
      const [ax, ay] = P([pf.bbox[0], pf.bbox[3]]), [bx, by] = P([pf.bbox[2], pf.bbox[1]]);
      if (Math.max(bx - ax, by - ay) < 28) { g.beginPath(); g.arc((ax + bx) / 2, (ay + by) / 2, 24, 0, 2 * Math.PI); g.lineWidth = 3; g.stroke(); }
    }
  } else { path(cf.geometry); g.fillStyle = '#2a3a55'; g.fill('evenodd'); }
  path(cf.geometry); g.strokeStyle = '#c8d3e3'; g.lineWidth = 2; g.stroke();
}
/* 2027 precinct election / county convention dates for a card (data/nc-conventions-2027.json).
   Unknown dates show the window the 2026 NCGOP Plan of Organization allows:
   Section 3-301 (Annual Precinct Meeting "during the month of February" or, if held with the County Convention, "after February 14th and before April 1st")
   Section 8-101 (County Convention "after February 14th and before April 1st"). */
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function cardDateText(ev) {
  const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ev?.date || ''), month = /^(\d{4})-(\d{2})$/.exec(ev?.date || '');
  if (full) { const dt = new Date(Date.UTC(+full[1], +full[2] - 1, +full[3])); return {value: WEEKDAYS[dt.getUTCDay()] + ', ' + MONTHS[+full[2] - 1] + ' ' + (+full[3]) + ', ' + full[1]}; }
  if (month) return {value: MONTHS[+month[2] - 1] + ' ' + month[1], note: 'exact dates TBD'};
  return null;
}
function cardDates(county) {
  const c = convFor(county), ev = c?.events || [], reported = c?.status === 'reported';
  const both = ev.filter(e => isPrecinctEv(e) && isConvEv(e)), prec = ev.filter(e => isPrecinctEv(e) && !isConvEv(e)), cv = ev.filter(e => isConvEv(e) && !isPrecinctEv(e));
  const row = (label, e, tbdNote) => { const t = e && cardDateText(e); return t ? {label, value: t.value, note: t.note || null, reported} : {label, value: 'TBD', note: tbdNote, tbd: true}; };
  let rows;
  if (both.length && !prec.length && !cv.length) rows = [row('Precinct meetings & convention', both[0], 'window Feb 15 \u2013 Mar 31, 2027')];
  else if (prec[0] && cv[0] && prec[0].date === cv[0].date) rows = [row('Precinct meetings & convention', cv[0], 'window Feb 15 \u2013 Mar 31, 2027')];
  else rows = [row('Precinct meeting', prec[0], 'window: during Feb 2027, or with the convention'), row('County convention', cv[0], 'window Feb 15 \u2013 Mar 31, 2027')];
  const foot = ['Confirm with your county party.'];
  if (rows.some(r => r.reported)) foot.push('Reported = not yet confirmed.');
  if (rows.some(r => r.tbd)) foot.push('Windows: 2026 NCGOP Plan \u00a73-301, \u00a78-101.');
  return {rows, foot: foot.join(' ')};
}
/* draws (or, with draw = false, measures) the dates panel; returns its height */
function datesPanel(g, d, x0, y0, w, S, draw) {
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  const P = Math.round(18 * S), iw = w - 2 * P;
  let y = y0 + P;
  const ops = [];
  ops.push(['cap', '2027 DATES', x0 + P, y + 15 * S, '#f07a80', 15 * S]); y += 15 * S + 6 * S;
  for (const r of d.rows) {
    y += 18 * S;
    ops.push(['cap', r.label.toUpperCase(), x0 + P, y + 14 * S, '#a4b2c8', 14 * S]); y += 14 * S;
    g.font = '400 ' + Math.round(30 * S) + 'px "DM Serif Display", Georgia, serif';
    y += 34 * S;
    ops.push(['serif', r.value, x0 + P, y, r.tbd ? '#eef2f8' : '#ffffff', 30 * S]);
    if (r.reported) { const vw = g.measureText(r.value).width; ops.push(['pill', 'REPORTED', x0 + P + vw + 12 * S, y, 0, 12 * S]); }
    if (r.note) {
      g.font = '600 ' + Math.round(17 * S) + 'px Manrope, system-ui, sans-serif';
      for (const line of wrapText(g, r.note, iw, 2)) { y += 23 * S; ops.push(['sans', line, x0 + P, y, '#c3cede', 17 * S]); }
    }
  }
  y += 10 * S;
  g.font = '600 ' + Math.round(14 * S) + 'px Manrope, system-ui, sans-serif';
  for (const line of wrapText(g, d.foot, iw, 3)) { y += 19 * S; ops.push(['sans', line, x0 + P, y, '#8fa0b8', 14 * S]); }
  y += P;
  const height = y - y0;
  if (!draw) return height;
  g.fillStyle = '#101d33'; g.strokeStyle = '#2a3a55'; g.lineWidth = 2;
  g.beginPath(); g.roundRect ? g.roundRect(x0, y0, w, height, 14 * S) : g.rect(x0, y0, w, height); g.fill(); g.stroke();
  for (const [kind, text, x, yy, color, size] of ops) {
    if (kind === 'cap') { g.font = '800 ' + Math.round(size) + 'px Manrope, system-ui, sans-serif'; spacing(Math.round(size / 6) + 'px'); g.fillStyle = color; g.fillText(text, x, yy); spacing('0px'); }
    else if (kind === 'serif') { g.font = '400 ' + Math.round(size) + 'px "DM Serif Display", Georgia, serif'; g.fillStyle = color; g.fillText(text, x, yy); }
    else if (kind === 'sans') { g.font = '600 ' + Math.round(size) + 'px Manrope, system-ui, sans-serif'; g.fillStyle = color; g.fillText(text, x, yy); }
    else if (kind === 'pill') {
      g.font = '800 ' + Math.round(size) + 'px Manrope, system-ui, sans-serif'; spacing('1px');
      const tw = g.measureText(text).width + 14 * S, ph = size + 10 * S;
      g.fillStyle = '#3a2f10'; g.strokeStyle = '#e8c35a'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect ? g.roundRect(x, yy - ph + 4 * S, tw, ph, ph / 2) : g.rect(x, yy - ph + 4 * S, tw, ph); g.fill(); g.stroke();
      g.fillStyle = '#e8c35a'; g.fillText(text, x + 7 * S, yy - 2 * S); spacing('0px');
    }
  }
  return height;
}
/* ---------- Card 1 of 2: county or precinct info, in the national War Map's card 1 layout ----------
   County: kicker, "<County> County", red rule, precinct count (2026 NCSBE precinct lines), explanation, key dates, outline art.
   Precinct: kicker, precinct name, "<County> County, North Carolina", red rule, explanation, key dates, art with the precinct in gold.
   Chair status appears only as a small neutral line where the county party has published it (committee/chairs.json); it is never a headline.
   Dates come from cardDates() (data/nc-conventions-2027.json): known dates, reported dates marked "(reported)", unknown dates TBD with the Plan window. */
const NC_EXPLAIN = 'In North Carolina, precinct officer seats are the entry point for leadership in the Republican Party. They are filled at the precinct meeting, where the Precinct Committee (Chair, Vice Chair, and Secretary) is elected on a two-year cycle in odd-numbered years.';
const ELIGIBILITY_ROW = {label: 'Eligibility cutoff', value: 'Jan 31, 2027', note: 'Registered Republican in the precinct by Jan 31, or by the meeting if you moved in or turned 18 since Jan 1.'};
function card1Dates(county) {
  const d = cardDates(county), c = convFor(county), ev = c?.events || [], rep = c?.status === 'reported';
  const tt = e => cardTimeText(e, c);
  const rows = d.rows.map((r, i) => {
    // a sourced start time, as on card 2 (only with a time_source, and never for a reported date)
    const e = /^Precinct meeting/.test(r.label) ? ev.find(isPrecinctEv) : /convention/i.test(r.label) ? (ev.find(x => isConvEv(x) && !isPrecinctEv(x)) || ev.find(isConvEv)) : null;
    const note = r.tbd ? r.note : [e && tt(e), r.note].filter(Boolean).join('; ') || null;
    return {...r, note, value: r.value + (r.reported && !r.tbd ? ' (reported)' : '')};
  });
  // national order: precinct meeting, eligibility cutoff, county convention (a combined precinct + convention row comes first)
  const pi = rows.findIndex(r => /^Precinct/.test(r.label));
  rows.splice(pi >= 0 ? pi + 1 : 0, 0, ELIGIBILITY_ROW);
  const foot = ['Confirm with your county party.'];
  if (rows.some(r => r.reported && !r.tbd)) foot.push('Reported = not yet confirmed.');
  if (rows.some(r => r.tbd)) foot.push('Windows: 2026 NCGOP Plan \u00a73-301, \u00a78-101.');
  return {rows, foot: foot.join(' ')};
}
/* small neutral status line, only where the county party published precinct chair status */
function card1Status(info) {
  const d = chairData(info.county);
  if (!d) return null;
  const src = ' (' + info.county + ' County GOP website, retrieved ' + niceDate(d.retrieved) + ')';
  if (!info.id) {
    const v = Object.values(d.precincts || {}), open = v.filter(x => x === 'open').length;
    return 'Precinct chairs: ' + open + ' of ' + v.length + ' seats listed open' + src;
  }
  const st = chairStatus(info.county, info.id);
  return (st === 'filled' ? 'Precinct chair seat: listed as filled' : st === 'open' ? 'Precinct chair seat: listed as open' : 'Not on the county party\u2019s precinct chair list') + src;
}
/* national-style county art: slate county, light precinct lines, picked precinct gold with a gold outline (ring if tiny) */
function card1Art(g, info, [x0, y0, x1, y1]) {
  const cf = countyByName.get(info.county); if (!cf) return false;
  const c = loaded26.get(info.county), picked = info.id && c ? c.byId.get(info.id) : null;
  const m = picked ? 28 : 3;
  x0 += m; y0 += m; x1 -= m; y1 -= m;
  if (x1 - x0 < 20 || y1 - y0 < 20) return false;
  const b = cf.bbox, k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180), sw = (b[2] - b[0]) * k, shh = b[3] - b[1];
  const s = Math.min((x1 - x0) / sw, (y1 - y0) / shh), ox = x0 + ((x1 - x0) - sw * s) / 2, oy = y0 + ((y1 - y0) - shh * s) / 2;
  const P = ([lon, lat]) => [ox + (lon - b[0]) * k * s, oy + (b[3] - lat) * s];
  const path = geom => { g.beginPath(); for (const poly of polygonsOf(geom)) for (const ring of poly) ring.forEach((pt, i) => { const [x, y] = P(pt); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  const drawn = [ox - m, oy - m, ox + sw * s + m, oy + shh * s + m];
  path(cf.geometry); g.fillStyle = '#33445f'; g.fill('evenodd');
  // county cards for counties with a published precinct chair list: open/filled precinct fills as on the eae66d1 card
  // (filled CHAIR_FILLED, open '#8592a8', not listed '#2a3a55'); unpublished counties stay slate; precinct cards unchanged
  if (!info.id && c && chairData(info.county)) {
    for (const f of c.features) {
      const st = chairStatus(info.county, f.properties.id);
      path(f.geometry); g.fillStyle = st === 'filled' ? CHAIR_FILLED : st === 'open' ? '#8592a8' : '#2a3a55'; g.fill('evenodd');
    }
  }
  if (picked) { path(picked.geometry); g.fillStyle = '#ffd166'; g.fill('evenodd'); }
  // county cards: interior precinct lines and county border as on eae66d1 (dark '#0a1424' 1px lines, '#c8d3e3' 2px border);
  // precinct cards keep the national-style light lines
  if (c) { g.strokeStyle = info.id ? 'rgba(231,237,246,.55)' : '#0a1424'; g.lineWidth = info.id ? .9 : 1; for (const f of c.features) { path(f.geometry); g.stroke(); } }
  path(cf.geometry); g.strokeStyle = info.id ? '#eef2f8' : '#c8d3e3'; g.lineWidth = info.id ? 2.5 : 2; g.stroke();
  if (picked) {
    path(picked.geometry); g.strokeStyle = '#ffd166'; g.lineWidth = 3; g.stroke();
    const [ax, ay] = P([picked.bbox[0], picked.bbox[3]]), [bx, by] = P([picked.bbox[2], picked.bbox[1]]);
    if (Math.max(bx - ax, by - ay) < 26) {
      const cx = (ax + bx) / 2, cy = (ay + by) / 2;
      g.beginPath(); g.arc(cx, cy, 24, 0, 2 * Math.PI); g.lineWidth = 3; g.stroke();
      drawn[0] = Math.min(drawn[0], cx - 26); drawn[1] = Math.min(drawn[1], cy - 26); drawn[2] = Math.max(drawn[2], cx + 26); drawn[3] = Math.max(drawn[3], cy + 26);
    }
  }
  g.canvas.__art = drawn.map(Math.round);
  return true;
}
async function drawShareCard(info, W, H, tag) {
  await fontsReady();
  try { await county26(info.county); } catch (e) { /* outline only */ }
  const badge = await badgeImage();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), pad = 80, tw = W - 2 * pad, prec = !!info.id;
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#13223b'); bg.addColorStop(1, '#0a1424');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#c8323b'; g.fillRect(0, 0, W, 10);
  g.textBaseline = 'alphabetic';
  // wordmark (NC branding unchanged)
  let tx = pad;
  if (badge) { g.drawImage(badge, pad, pad - 18, 64, 64); tx = pad + 80; }
  g.fillStyle = '#eef2f8'; g.font = SANS(800, 22); spacing('3px');
  g.fillText('YOUNG PATRIOTS OF NORTH CAROLINA', tx, pad + 8);
  g.fillStyle = '#f07a80'; g.font = SANS(800, 18); spacing('4px');
  g.fillText('WAR MAP', tx, pad + 38);
  spacing('0px');
  const fy = H - 80, ruleY = fy - 56, limit = ruleY - 14;
  let y = pad + 140;
  // kicker
  const eb = prec ? 'PRECINCT LEADERSHIP \u00b7 ' + info.county.toUpperCase() + ' COUNTY, NORTH CAROLINA' : 'PRECINCT LEADERSHIP \u00b7 NORTH CAROLINA';
  let ebs = 20; g.font = SANS(800, ebs); spacing(Math.round(ebs / 6) + 'px');
  while (g.measureText(eb).width > tw && ebs > 11) { ebs--; g.font = SANS(800, ebs); spacing(Math.round(ebs / 6) + 'px'); }
  g.fillStyle = '#f07a80'; g.fillText(eb, pad, y); spacing('0px');
  y += 22;
  // title
  const fs = fitFont(g, info.title, tw, 96, 40, 2);
  g.fillStyle = '#ffffff';
  for (const line of wrapAll(g, info.title, tw).slice(0, 2)) { y += fs * 1.04; g.fillText(line, pad, y); }
  if (prec) { y += 44; g.fillStyle = '#a4b2c8'; g.font = SANS(600, 30); g.fillText(info.county + ' County, North Carolina', pad, y); }
  y += prec ? 28 : 30;
  g.fillStyle = '#c8323b'; g.fillRect(pad, y, 56, 4); y += 8;
  // precinct count (county card)
  const n = loaded26.get(info.county)?.features.length || 0;
  if (!prec && n) {
    const cl = n + ' precinct' + (n === 1 ? '' : 's');
    const cf2 = fitFont(g, cl, tw, 58, 34, 1);
    g.fillStyle = '#f07a80'; y += cf2 * 1.1; g.fillText(cl, pad, y);
  }
  g.font = SANS(600, 27); g.fillStyle = '#eef2f8'; y += 16;
  for (const line of wrapAll(g, NC_EXPLAIN, tw).slice(0, 6)) { y += 38; g.fillText(line, pad, y); }
  y += 6;
  const st = card1Status(info);
  if (st) {
    let ss = 22; g.font = SANS(600, ss);
    while (g.measureText(st).width > tw && ss > 15) { ss--; g.font = SANS(600, ss); }
    y += 30; g.fillStyle = '#a4b2c8'; g.fillText(st, pad, y); y += 4;
  }
  // KEY DATES box, styled like the national card
  const d = card1Dates(info.county), rows = d.rows;
  const panel = (S, draw, y0, noteMax = 2) => {
    const P = 24 * S, iw = tw - 2 * P, L = 15 * S, V = 34 * S, N = 20 * S, NL = 26 * S, F = 16 * S;
    let yy = y0 + P; const ops = [];
    ops.push(() => { g.font = SANS(800, 16 * S); spacing(Math.round(16 * S / 6) + 'px'); g.fillStyle = '#f07a80'; g.fillText('KEY DATES', pad + P, y0 + P + 16 * S); spacing('0px'); });
    yy += 16 * S + 2 * S;
    for (const r of rows) {
      g.font = SANS(600, N); const nl = r.note ? wrapAll(g, r.note, iw) : [];
      const note = nl.length > noteMax ? nl.slice(0, noteMax).map((l, i) => i === noteMax - 1 ? l.replace(/[\s,;:]*\S*$/, '') + '\u2026' : l) : nl;
      const top = yy, lb = top + 18 * S + L, vb = lb + V * 1.1;
      ops.push(() => { g.font = SANS(800, L); spacing('2px'); g.fillStyle = '#a4b2c8'; g.fillText(r.label.toUpperCase(), pad + P, lb); spacing('0px');
        g.font = SERIF(V); g.fillStyle = '#ffffff'; g.fillText(r.value, pad + P, vb);
        g.font = SANS(600, N); g.fillStyle = '#c3cede'; note.forEach((l, i) => g.fillText(l, pad + P, vb + (i + 1) * NL)); });
      yy = vb + note.length * NL + 4 * S;
    }
    g.font = SANS(600, F); const fl = wrapAll(g, d.foot, iw);
    const ft = yy + 10 * S;
    ops.push(() => { g.font = SANS(600, F); g.fillStyle = '#8fa0b8'; fl.forEach((l, i) => g.fillText(l, pad + P, ft + (i + 1) * F * 1.35)); });
    yy = ft + fl.length * F * 1.35 + P;
    const hh = yy - y0;
    if (draw) {
      g.fillStyle = '#101d33'; g.strokeStyle = '#2a3a55'; g.lineWidth = 2;
      g.beginPath(); g.roundRect ? g.roundRect(pad, y0, tw, hh, 14) : g.rect(pad, y0, tw, hh); g.fill(); g.stroke();
      ops.forEach(f => f());
    }
    return hh;
  };
  y += 30;
  // the art is always drawn and stays at least 18px above the footer rule; the dates box gives up room first
  const artBottom = ruleY - 18, ART_MIN = 180, GAP = 24;
  const room = (S, nm) => artBottom - (y + panel(S, false, y, nm) + GAP);
  const steps = [];
  for (const nm of [2, 1]) for (let sc = 1.15; sc >= 0.7 - 1e-9; sc -= 0.05) steps.push([Math.round(sc * 100) / 100, nm]);
  const [S, noteMax] = steps.find(([sc, nm]) => room(sc, nm) >= ART_MIN) || steps.slice().sort((p, q) => room(q[0], q[1]) - room(p[0], p[1]))[0];
  const ph = panel(S, true, y, noteMax);
  cv.__art = null;
  if (artBottom - (y + ph + GAP) >= 60) card1Art(g, info, [pad + 40, y + ph + GAP, W - pad - 40, artBottom]);
  cv.__panelBottom = Math.round(y + ph); cv.__ruleY = ruleY;
  // footer
  g.fillStyle = '#2a3a55'; g.fillRect(pad, ruleY, W - 2 * pad, 2);
  g.fillStyle = '#ffffff'; g.font = SANS(800, 32);
  g.fillText(SHARE_SITE, pad, fy);
  g.fillStyle = '#f07a80'; g.textAlign = 'right'; g.fillText(SHARE_X, W - pad, fy); g.textAlign = 'left';
  if (tag) drawPageTag(g, W, tag, true);
  return cv;
}

const SANS = (wt, s) => wt + ' ' + Math.round(s) + 'px Manrope, system-ui, sans-serif', SERIF = s => '400 ' + Math.round(s) + 'px "DM Serif Display", Georgia, serif';
function drawPageTag(g, W, text, portrait) {
  const pad = portrait ? 80 : 64;
  g.font = '800 ' + (portrait ? 24 : 20) + 'px Manrope, system-ui, sans-serif';
  const tw = g.measureText(text).width + (portrait ? 30 : 26), th = portrait ? 40 : 34, x = W - pad - tw, y = pad - 24;
  g.fillStyle = '#1b2b47'; g.strokeStyle = '#3a4c6a'; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(x, y, tw, th, th / 2); g.fill(); g.stroke();
  g.fillStyle = '#eef2f8'; g.textAlign = 'center'; g.fillText(text, x + tw / 2, y + th / 2 + (portrait ? 8 : 7)); g.textAlign = 'left';
}
function wrapAll(g, text, maxW) { const words = text.split(' '), lines = []; let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; } if (line) lines.push(line); return lines; }

/* ---------- Card 2 of 2: how to run for precinct leadership ----------
   Every rule below is stated in the 2026 NCGOP Plan of Organization (sections cited on the card). Dates come from cardDates();
   a time shows only when the event carries a time_source URL (the county party's own listing); a venue shows only when the event carries a location_source URL. */
const cardTimeText = (e, c) => { const t = e?.time || ''; return e?.time_source && c?.status !== 'reported' && /\d{1,2}(:\d{2})?\s*[ap]\.?m/i.test(t) && !/unverified|not |tbd/i.test(t) ? t : null; };
const cardLocText = e => e?.location && e.location_source ? e.location.replace(/\.(?=\s|,|$)/g, '').replace(/,?\s+\d{5}(-\d{4})?$/, '').trim() : null;
function runBoxes(county) {
  const c = convFor(county), ev = c?.events || [], d = cardDates(county);
  const prec = d.rows.find(r => /^Precinct/.test(r.label)) || d.rows[0], cv = d.rows.find(r => /convention/i.test(r.label) && !/^Precinct meetings/.test(r.label)) || d.rows[d.rows.length - 1];
  const precEv = ev.find(isPrecinctEv), convEv = ev.find(e => isConvEv(e) && !isPrecinctEv(e)) || ev.find(isConvEv);
  const box = (label, row, e) => ({label, tbd: !!row.tbd, value: row.tbd ? 'TBD' : row.value + (row.reported ? ' (reported)' : ''),
    note: row.tbd ? row.note : [row.tbd ? null : cardTimeText(e, c), row.note].filter(Boolean).join('; ') || null, loc: cardLocText(e)});
  return {prec: box('Precinct meeting', prec, precEv), conv: box('County convention', cv, convEv)};
}
function runContent(info) {
  const where = info.id ? (info.sub ? info.title + ' \u00b7 Precinct ' + info.id : 'Precinct ' + info.id) + ' \u00b7 ' + info.county + ' County' : info.county + ' County';
  const B = runBoxes(info.county);
  return {
    cap: 'Run for your precinct \u00b7 ' + where, head: 'How to run for precinct leadership', why: 'These seats are filled by the people who show up. Precinct leadership is the foundation of the party.',
    steps: [
      {title: 'Know your precinct.', body: 'Not sure? Enter your address on the War Map at youngpatriotsnc.com/war_map/ to find it.'},
      {title: 'Go to your precinct meeting.', body: 'Currently scheduled for the date and time below. Always confirm with your county GOP. If no date is posted, it will show as TBD.', chip: B.prec},
      {title: 'Show up and sign in.', body: 'You must be a registered Republican living in the precinct. Register by Jan\u00a031, or by the meeting if you moved in or turned 18 this year.'},
      {title: 'Nominate yourself.', body: 'Anyone there can nominate anyone, even themselves. Positions: Chair, Vice Chair, or Secretary. You can also be elected as a Delegate (or Alternate) to the county convention.'},
      {title: 'County convention.', body: 'If you\u2019re elected Chair, Vice Chair, Secretary, or as a Delegate, you may go on to the county convention. Delegates are chosen at the precinct meeting, so ask to be one.', chip: B.conv}
    ],
    ctaHead: 'Want help running?', ctaBody: 'Reach out and we\u2019ll mark your precinct as backed by YPNC on the War Map and help you coordinate people who can show up and vote for you.',
    ctaLine: 'youngpatriotsNC@gmail.com  \u00b7  DM @YPsofNCarolina on X',
    src: 'Rules: 2026 NCGOP Plan \u00a71-202, \u00a73-101, \u00a73-301\u20133-306, \u00a78-101, \u00a79-602. Confirm with your county party.'
  };
}
async function drawRunCard(info, W, H, tag) {
  await fontsReady();
  const badge = await badgeImage();
  const C = runContent(info);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), pad = 72;
  const spacing = v => { if ('letterSpacing' in g) g.letterSpacing = v; };
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#13223b'); bg.addColorStop(1, '#0a1424');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#c8323b'; g.fillRect(0, 0, W, 10);
  g.textBaseline = 'alphabetic';
  let tx = pad;
  if (badge) { g.drawImage(badge, pad, pad - 18, 64, 64); tx = pad + 80; }
  g.fillStyle = '#eef2f8'; g.font = '800 22px Manrope, system-ui, sans-serif'; spacing('3px');
  g.fillText('YOUNG PATRIOTS OF NORTH CAROLINA', tx, pad + 8);
  g.fillStyle = '#f07a80'; g.font = '800 18px Manrope, system-ui, sans-serif'; spacing('4px');
  g.fillText('WAR MAP', tx, pad + 38); spacing('0px');
  drawPageTag(g, W, tag, true);
  const fy = H - 72, ruleY = fy - 50, limit = ruleY - 8;
  const Z = {det: 23, why: 22, cap: 19, head: 48, title: 34, body: 28, num: 46, gap: 18, chipL: 17, chipV: 28, cta: 28, ctaCap: 19, src: 18};
  function layout(k, draw) {
    const ops = [], O = f => ops.push(f), FL = {body: .9, title: .88, chipV: .85, cta: .88, det: .92, cap: .95, why: .95, chipL: .95, ctaCap: .95, src: .95, gap: .6, head: .88, num: .85}, z = key => Z[key] * (FL[key] ? Math.max(k, FL[key]) : k);
    const capT = (t, x, y, s, color) => O(() => { g.font = SANS(800, s); spacing(Math.round(s / 6) + 'px'); g.fillStyle = color; g.fillText(t.toUpperCase(), x, y); spacing('0px'); });
    const txt = (t, x, y, font, color) => O(() => { g.font = font; g.fillStyle = color; g.fillText(t, x, y); });
    const lines = (arr, x, y, font, color, lh) => { for (const l of arr) { y += lh; txt(l, x, y, font, color); } return y; };
    let y = pad + 92;
    capT(C.cap, pad, y, z('cap'), '#f07a80');
    g.font = SERIF(z('head'));
    y = lines(wrapAll(g, C.head, W - 2 * pad), pad, y + 8 * k, SERIF(z('head')), '#ffffff', z('head') * 1.1);
    g.font = SANS(600, z('why')); y = lines(C.why.split(/(?<=\.) /), pad, y + 2 * k, SANS(600, z('why')), '#8fa0b8', z('why') * 1.3);
    const tops = [];
    for (let i = 0; i < C.steps.length; i++) {
      const s = C.steps[i]; y += z('gap') * (i ? 1 : .8);
      const num = z('num'), ix = pad + num + 22 * k, iw = W - pad - ix, top = y; tops.push(top);
      O(() => { g.fillStyle = '#c8323b'; g.beginPath(); g.arc(pad + num / 2, top + num / 2, num / 2, 0, 2 * Math.PI); g.fill(); g.font = SANS(800, num * .55); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(String(i + 1), pad + num / 2, top + num * .7); g.textAlign = 'left'; });
      let yy = top + z('title') * .8;
      txt(s.title, ix, yy, SANS(800, z('title')), '#ffffff');
      g.font = SANS(800, z('title')); const tw0 = g.measureText(s.title).width; g.font = SANS(600, z('body')); const bw0 = g.measureText(s.body).width;
      if (s.inline && tw0 + 16 * k + bw0 <= iw) { txt(s.body, ix + tw0 + 16 * k, yy, SANS(600, z('body')), '#d6deea'); y = Math.max(yy + 6 * k, top + z('num')); continue; }
      const bl = wrapAll(g, s.body, iw - 8 * k); for (const l of bl) { yy += z('body') * 1.22; const ly = yy; O(() => { const f = SANS(600, z('body')), j = l.indexOf('Jan\u00a031'); g.font = f; g.fillStyle = '#d6deea'; if (j < 0) { g.fillText(l, ix, ly); return; } const pre = l.slice(0, j); g.fillText(pre, ix, ly); const w1 = g.measureText(pre).width; g.font = SANS(800, z('body')); g.fillStyle = '#ffffff'; g.fillText('Jan 31', ix + w1, ly); const w2 = g.measureText('Jan 31').width; g.font = f; g.fillStyle = '#d6deea'; g.fillText(l.slice(j + 6), ix + w1 + w2, ly); }); }
      if (s.chip) {
        yy += 12 * k;
        const tbd = !!s.chip.tbd; let val = tbd ? 'TBD' : s.chip.value, note = s.chip.note || null; const inl = !tbd && note && note.length <= 20; if (inl) { val = val + ' \u00b7 ' + note; note = null; }
        g.font = SANS(600, z('det')); const nl = note ? wrapAll(g, note, iw - 40 * k) : []; const locT = s.chip.loc ? 'Location: ' + s.chip.loc : 'Location: TBD'; const ll = wrapAll(g, locT, iw - 40 * k);
        const ch = 10 * k + z('chipL') + 6 * k + (tbd ? z('chipV') * 1.15 : z('chipV') * 1.2) + (nl.length + ll.length) * z('det') * 1.2 + 12 * k, cy = yy;
        O(() => { g.fillStyle = '#101d33'; g.strokeStyle = '#3a4c6a'; g.lineWidth = 2; g.beginPath(); g.roundRect(ix, cy, iw, ch, 12); g.fill(); g.stroke(); g.fillStyle = '#e8c35a'; g.fillRect(ix, cy + 10, 5, ch - 20); });
        let cy2 = cy + 10 * k + z('chipL'); capT(s.chip.label, ix + 22 * k, cy2, z('chipL'), '#e8c35a');
        cy2 += z('chipV') * 1.2; O(() => { g.font = SERIF(z('chipV') * 1.25); g.fillStyle = '#ffffff'; g.fillText(val, ix + 22 * k, cy2); });
        let ly2 = cy2 - 4 * k; if (nl.length) ly2 = lines(nl, ix + 22 * k, ly2, SANS(600, z('det')), '#c3cede', z('det') * 1.2); lines(ll, ix + 22 * k, ly2, SANS(600, z('det')), s.chip.loc ? '#c3cede' : '#8fa0b8', z('det') * 1.2);
        yy = cy + ch;
      }
      y = Math.max(yy, top + num);
    }
    // dotted connector between step badges
    for (let i = 0; i < tops.length - 1; i++) { const a = tops[i] + z('num') + 4 * k, b = tops[i + 1] - 4 * k, x = pad + z('num') / 2; if (b - a > 6) O(() => { g.strokeStyle = '#3a4c6a'; g.lineWidth = 3; g.setLineDash([2, 8]); g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); g.setLineDash([]); }); }
    // contact box
    const pw = W - 2 * pad; g.font = SANS(600, z('cta') * .95); const cbl = wrapAll(g, C.ctaBody, pw - 52); const c0 = y + z('gap'), ch = z('ctaCap') + cbl.length * z('cta') * .95 * 1.3 + 10 * k + z('cta') * 1.4 + 28 * k;
    ops.unshift(() => { g.fillStyle = '#2a1520'; g.strokeStyle = '#c8323b'; g.lineWidth = 2; g.beginPath(); g.roundRect(pad, c0, pw, ch, 14); g.fill(); g.stroke(); });
    capT(C.ctaHead, pad + 26, c0 + 18 * k + z('ctaCap'), z('ctaCap'), '#f07a80');
    const cby = lines(cbl, pad + 26, c0 + 18 * k + z('ctaCap') + 4 * k, SANS(600, z('cta') * .95), '#e6d3d6', z('cta') * .95 * 1.3); txt(C.ctaLine, pad + 26, cby + 6 * k + z('cta') * 1.2, SANS(800, z('cta')), '#ffffff');
    let bottom = c0 + ch;
    g.font = SANS(600, z('src')); const sl = wrapAll(g, C.src, pw);
    lines(sl, pad, bottom + 6 * k, SANS(600, z('src')), '#8fa0b8', z('src') * 1.3);
    bottom += 10 * k + sl.length * z('src') * 1.3;
    if (draw) ops.forEach(f => f());
    return {need: bottom, limit};
  }
  let k = 1.0;
  for (; k > .45; k -= .01) { const r = layout(k, false); if (r.need <= r.limit) break; }
  layout(k, true);
  g.fillStyle = '#2a3a55'; g.fillRect(pad, ruleY, W - 2 * pad, 2);
  g.fillStyle = '#ffffff'; g.font = SANS(800, 32); g.fillText(SHARE_SITE, pad, fy);
  g.fillStyle = '#f07a80'; g.textAlign = 'right'; g.fillText(SHARE_X, W - pad, fy); g.textAlign = 'left';
  cv.__scale = k; cv.__bodyPx = Z.body * Math.max(k, .9); cv.__need = layout(k, false);
  return cv;
}

const cardBlob = cv => new Promise((resolve, reject) => cv.toBlob(b => b ? resolve(b) : reject(Error('png')), 'image/png'));
const cardName = (info, n) => 'ypnc-' + slug(info.county) + (info.id ? '-precinct-' + info.id : '') + '-' + n + 'of2.png';
/* the two share cards, portrait 1080 x 1350: 1/2 county or precinct info, 2/2 how to run */
async function makeCards(info) {
  const cards = [await drawShareCard(info, 1080, 1350, '1/2'), await drawRunCard(info, 1080, 1350, '2/2')];
  return Promise.all(cards.map(async (cv, i) => new File([await cardBlob(cv)], cardName(info, i + 1), {type: 'image/png'})));
}
function downloadFile(file) {
  const url = URL.createObjectURL(file), a = h('a', {href: url, download: file.name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back */ }
  const ta = h('textarea', {style: 'position:fixed;top:-1000px;opacity:0', readonly: true}); ta.value = text;
  document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}
const shareText = info => info.title + (info.id ? ' (' + info.county + ' County)' : '') + ': ' + info.status + '. ' + SHARE_X;
/* phones: the native share sheet with both cards; everywhere else (or if sharing fails): download both files */
async function shareCards(info, link) {
  const files = await makeCards(info);
  const data = {title: 'War Map \u00b7 ' + info.title, text: shareText(info), url: link};
  if (window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({files})) {
    try { await navigator.share({...data, files}); return 'Shared'; }
    catch (e) { if (e.name === 'AbortError') return ''; /* otherwise fall through to download */ }
  }
  for (const f of files) { downloadFile(f); await new Promise(r => setTimeout(r, 400)); }
  return 'Downloaded 2 images (1 of 2 and 2 of 2)';
}
function shareControl(county, id, pname) {
  const info = shareInfo(county, id, pname), link = shareLink(county, id);
  const msg = h('span', {class: 'share-msg', role: 'status'});
  const say = t => { msg.textContent = t || ''; };
  const run = (btn, label, fn) => async () => { btn.disabled = true; say(label); try { say(await fn()); } catch (e) { console.warn(e); say('Something went wrong. Try again.'); } btn.disabled = false; };
  const share = h('button', {type: 'button', class: 'btn ghost share-btn', text: 'Share'});
  const copy = h('button', {type: 'button', class: 'btn ghost', text: 'Copy link'});
  share.onclick = run(share, 'Making cards\u2026', () => shareCards(info, link));
  copy.onclick = run(copy, '', async () => (await copyText(link)) ? 'Link copied' : 'Copy this link: ' + link);
  return h('div', {class: 'share'}, share, copy, msg);
}

/* ---------- Address result: district winners (2026 results data only) ---------- */
let addressHit = null;
function winnersBlock(dists, address) {
  const party = p => PARTY_SHORT[p] || p || '';
  const rows = [['house', 'NC House'], ['senate', 'NC Senate'], ['congress', 'U.S. House']].flatMap(([kind, label]) => {
    const list = dists?.[kind] || [];
    if (!list.length) return [h('li', {}, h('strong', {text: label}), h('span', {class: 'w-res', text: 'District not found for this precinct in our data'}))];
    return list.map(([d, s]) => {
      const c = contests?.districts?.[kind]?.[String(d)];
      const name = label + ' District ' + d + (list.length > 1 ? ' \u00b7 ' + Math.round(100 * s) + '% of this precinct\u2019s voters' : '');
      let res, cls = '';
      if (!c || !c.winner) res = 'No 2026 result for this district in our data';
      else {
        const wv = c.candidates?.find(x => x.name === c.winner)?.votes, tot = c.total || sum((c.candidates || []).map(x => x.votes));
        const share = wv != null && tot ? (100 * wv / tot).toFixed(1) + '%' : null;
        const who = c.winner + (c.winner_party ? ' (' + party(c.winner_party) + ')' : '');
        cls = c.winner_party === 'Republican' ? 'r' : c.winner_party === 'Democratic' ? 'd' : '';
        if (c.pending) res = who + ' leads' + (share ? ' with ' + share : '') + ' after a recount \u2014 not certified yet';
        else if (c.uncontested) res = who + ' won unopposed (uncontested)';
        else res = who + ' won' + (share ? ' with ' + share + ' of the vote' : '');
      }
      return h('li', {}, h('strong', {text: name}), h('span', {class: 'w-res ' + cls, text: res}));
    });
  });
  return h('div', {class: 'section winners'}, h('h3', {text: 'Your districts \u00b7 2026 winners'}),
    h('ul', {class: 'winner-rows'}, rows),
    h('p', {class: 'note', text: (address ? 'For ' + address + '. ' : '') + 'District-wide totals from the NCSBE November 3, 2026 results file. District lines are simplified, so near a boundary confirm with the N.C. General Assembly district finder.'}));
}

/* ---------- Views ---------- */
function setTabs() {
  document.querySelectorAll('[data-layer]').forEach(b => {
    const avail = b.dataset.layer !== 'demographics' || manifest.demographics;
    b.hidden = !avail;
    b.setAttribute('aria-pressed', String(b.dataset.layer === state.layer));
  });
}
function markPrecinct() {
  if (map?.getLayer('precinct-picked')) map.setFilter('precinct-picked', ['==', ['get', 'key'], state.precinct && state.county ? state.county + '|' + state.precinct : '']);
}
function syncUrl() {
  markPrecinct();
  const q = new URLSearchParams();
  if (state.layer !== 'chairs') q.set('layer', state.layer);
  if (state.layer === 'results' && state.contest !== 'uss') q.set('contest', state.contest);
  if (state.layer === 'demographics') q.set('measure', state.measure);
  if (state.county) q.set('county', state.county);
  if (state.precinct) q.set('precinct', state.precinct);
  if (state.district) q.set('district', state.district);
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
}
async function refresh(fly = false) {
  clearSelectedDistrict();
  setTabs();
  paintCounties();
  paintPrecincts();
  await paintDistricts();
  loadVisible();
  legend();
  syncUrl();
  if (state.precinct && state.county) return state.layer === 'r2024' ? selectPrecinct24(state.county, state.precinct, {fly}) : selectPrecinct(state.county, state.precinct, {fly});
  if (state.district) return selectDistrict(layerMode().districts, state.district, {fly});
  if (state.county) return selectCounty(state.county, {fly});
  renderHome();
}
async function setLayer(l) {
  state.layer = l; state.precinct = null; state.district = null;
  await refresh();
}
function goHome() {
  state.county = null; state.precinct = null; state.district = null;
  clearSelectedCounty();
  map.fitBounds(NC_BOUNDS, {padding: padding(), duration: 700});
  refresh();
}
let selectedDistrict = null, dimmedDistricts = [];
function clearDimmedDistricts() { for (const id of dimmedDistricts) map.setFeatureState({source: 'districts', id}, {dim: false}); dimmedDistricts = []; }
function clearSelectedDistrict() {
  if (selectedDistrict != null) map.setFeatureState({source: 'districts', id: selectedDistrict}, {selected: false});
  selectedDistrict = null;
  clearDimmedDistricts();
}
function markDistrict(d) {
  clearSelectedDistrict();
  if (d == null || !CHAMBERS[state.layer]) return;
  selectedDistrict = Number(d);
  map.setFeatureState({source: 'districts', id: selectedDistrict}, {selected: true});
  for (let id = 1; id <= CHAMBERS[state.layer].seats; id++) {
    if (id === selectedDistrict) continue;
    map.setFeatureState({source: 'districts', id}, {dim: true});
    dimmedDistricts.push(id);
  }
}
let selectedCounty = null;
function clearSelectedCounty() { if (selectedCounty) map.setFeatureState({source: 'counties', id: selectedCounty}, {selected: false}); selectedCounty = null; }
function markCounty(name) { clearSelectedCounty(); if (name) { selectedCounty = name; map.setFeatureState({source: 'counties', id: name}, {selected: true}); } }

function rowList(items) {
  return h('ul', {class: 'rows'}, items.map(it => h('li', {}, h('button', {type: 'button', onclick: it.onclick},
    h('strong', {}, it.title, it.badge ? h('span', {class: 'ypnc-badge', text: it.badge}) : null), h('span', {class: 'num ' + (it.cls || ''), text: it.num}), it.sub ? h('small', {text: it.sub}) : null))));
}
function controls(sorts, items) {
  const input = h('input', {type: 'search', placeholder: 'Filter', 'aria-label': 'Filter list', value: state.filter});
  const sel = h('select', {'aria-label': 'Sort'}, sorts.map(([k, label]) => h('option', {value: k, selected: k === state.sort || null, text: label})));
  const holder = h('div');
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const s = sorts.find(x => x[0] === sel.value) || sorts[0];
    holder.replaceChildren(rowList(items.filter(i => !q || i.title.toLowerCase().includes(q)).sort(s[2])));
  };
  input.oninput = () => { state.filter = input.value; draw(); };
  sel.onchange = () => { state.sort = sel.value; draw(); };
  if (!sorts.some(s => s[0] === state.sort)) state.sort = sorts[0][0];
  sel.value = state.sort;
  draw();
  return [h('div', {class: 'controls'}, input, sel), holder];
}
/* registered voters (aggregate count from demographics/) for the Largest first sort */
const regOf = fe => { const v = vget(fe._d, 'reg'); return Number.isFinite(v) ? v : null; };
const regLabel = reg => reg == null ? 'Registered voters: no data' : fmt(reg) + ' registered voter' + (reg === 1 ? '' : 's');
const SORT_SIZE = (a, b) => a.ypnc - b.ypnc || b.reg - a.reg || a.title.localeCompare(b.title);
function helpFillMail(county) {
  return 'mailto:' + YPNC_EMAIL + '?subject=' + encodeURIComponent('Precinct chair list — ' + county + ' County') + '&body=' + encodeURIComponent([
    'County: ' + county + ' County', '',
    'Here is a link to the ' + county + ' County Republican Party’s published precinct chair list:', '',
    '(Link:)', '', 'Thanks for helping fill in the War Map.'].join('\n'));
}
function chairNote(name) {
  const d = chairData(name);
  if (!d) return null;
  const src = new URL(d.source_url).host + new URL(d.source_url).pathname;
  return h('p', {class: 'note chair-note'}, 'Information from the county party website (',
    h('a', {href: d.source_url, target: '_blank', rel: 'noopener', text: src}),
    '). Call to verify that this is up to date. If you find conflicting information, ',
    h('a', {href: 'mailto:youngpatriotsNC@gmail.com', text: 'please reach out'}), ' so we can update it.');
}

/* ---------- 2027 conventions and precinct elections (shared list: ../data/nc-conventions-2027.json) ---------- */
const CONV_CAP = 4;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const convUi = {query: '', status: 'all', sort: 'alpha', showAll: false, open: {}, sorted: false};
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : null;
const convKey = c => c.sort_name || String(c.county || '').replace(/ County$/, '');
const convFor = name => conv?.counties?.find(c => convKey(c) === name) || null;
const shortDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) : ''; };
const isPrecinctEv = e => /precinct/i.test(e.kind || '');
const isConvEv = e => /convention/i.test(e.kind || '');
function convDateSummary(c) {
  const ev = c.events || [], both = ev.filter(e => isPrecinctEv(e) && isConvEv(e));
  const prec = ev.filter(e => isPrecinctEv(e) && !isConvEv(e)), cv = ev.filter(e => isConvEv(e) && !isPrecinctEv(e));
  if (both.length && !prec.length && !cv.length) return 'Precinct & Conv.: ' + shortDate(both[0].date);
  if (prec.length && cv.length) return prec[0].date === cv[0].date ? 'Precinct & Conv.: ' + shortDate(prec[0].date) : 'Precinct: ' + shortDate(prec[0].date) + ' · Convention: ' + shortDate(cv[0].date);
  if (prec.length) return 'Precinct: ' + shortDate(prec[0].date);
  if (cv.length) return 'Convention: ' + shortDate(cv[0].date);
  return ev.length ? (ev[0].kind || '') + ': ' + shortDate(ev[0].date) : '';
}
const convEarliest = c => (c.events || []).map(e => e.date || '').filter(Boolean).sort()[0] || '9999-99-99';
function convLinks(links) {
  const out = [];
  (links || []).forEach(l => { const href = safeUrl(l.url); if (href) { if (out.length) out.push(' · '); out.push(h('a', {href, target: '_blank', rel: 'noopener', text: l.label || href})); } });
  return out;
}
const convBadge = c => h('span', {class: 'cv-badge ' + (c.status === 'reported' ? 'reported' : 'official'), text: c.status === 'reported' ? 'Reported' : 'Official'});
function convBody(c, mapBtn) {
  const reported = c.status === 'reported', src = convLinks(c.links);
  return h('div', {class: 'cv-body'},
    h('div', {class: 'cv-events'}, (c.events || []).map(ev => {
      const evl = convLinks(ev.links);
      return h('div', {class: 'cv-event'},
        h('p', {class: 'cv-kind', text: ev.kind || ''}),
        ev.date_label ? h('p', {class: 'cv-when', text: ev.date_label}) : null,
        ev.time ? h('p', {class: 'cv-time', text: ev.time}) : null,
        ev.location ? h('p', {class: 'cv-place', text: ev.location}) : null,
        ev.detail ? h('p', {class: 'cv-detail', text: ev.detail}) : null,
        evl.length ? h('p', {class: 'cv-links'}, evl) : null);
    })),
    src.length ? h('p', {class: 'cv-source'}, reported ? 'Check: ' : 'Source: ', src, c.source_note ? ' (' + c.source_note + ')' : '') : null,
    mapBtn ? h('button', {type: 'button', class: 'cv-map', onclick: mapBtn, text: 'View on map →'}) : null);
}
function viewCountyOnMap(name) {
  selectCounty(name);
  if (!desktop.matches) $('map')?.scrollIntoView({block: 'start', behavior: 'smooth'});
}
/* "2027 Dates" card for a selected county, or a short not-listed note */
function convCard(name) {
  if (!conv) return null;
  const c = convFor(name);
  if (!c) return h('p', {class: 'note cv-none', text: 'No 2027 convention or precinct election date is listed for ' + name + ' County yet. County chairs have until March 1, 2027, to issue the official county convention call (Feb. 1 for standalone precinct meetings).'});
  return h('section', {class: 'cv-card' + (c.status === 'reported' ? ' is-reported' : ''), 'aria-label': name + ' County 2027 dates'},
    h('div', {class: 'cv-card-h'}, h('h3', {text: '2027 Dates'}), convBadge(c)),
    convBody(c, null),
    h('p', {class: 'cv-confirm', text: c.status === 'reported' ? 'Reported, not yet confirmed by the county party. Check before you plan around it.' : 'Confirm dates, times, and locations with your county party.'}));
}
function convExplorer() {
  const u = convUi;
  const search = h('input', {type: 'search', class: 'cv-search', placeholder: 'Find your county…', 'aria-label': 'Find your county', autocomplete: 'off', value: u.query});
  const list = h('div', {class: 'cv-list'}), moreWrap = h('div', {class: 'cv-more-wrap'});
  const more = h('button', {type: 'button', class: 'cv-more'});
  moreWrap.append(more);
  const filterBtns = [['all', 'All'], ['official', 'Official'], ['reported', 'Reported']].map(([k, label]) => h('button', {type: 'button', text: label, 'data-v': k, onclick: () => { u.status = k; draw(); }}));
  const sortBtns = [['alpha', 'A–Z'], ['date', 'By date']].map(([k, label]) => h('button', {type: 'button', text: label, 'data-v': k, onclick: () => { u.sort = k; draw(); }}));
  function draw() {
    const q = u.query.trim().toLowerCase();
    let rows = (conv.counties || []).filter(c => (u.status === 'all' || (c.status === 'reported' ? 'reported' : 'official') === u.status) && (!q || convKey(c).toLowerCase().includes(q) || String(c.county || '').toLowerCase().includes(q)));
    rows = rows.sort((a, b) => (u.sort === 'date' ? convEarliest(a).localeCompare(convEarliest(b)) : 0) || convKey(a).toLowerCase().localeCompare(convKey(b).toLowerCase()));
    const capped = !q && !u.showAll && rows.length > CONV_CAP, shown = capped ? rows.slice(0, CONV_CAP) : rows;
    if (!rows.length) list.replaceChildren(h('p', {class: 'cv-empty', text: q ? 'No 2027 date listed for “' + u.query.trim() + '” yet. County chairs have until March 1, 2027, to issue the official county convention call (Feb. 1 for standalone precinct meetings).' : 'No ' + u.status + ' counties are listed yet.'}));
    else list.replaceChildren(...shown.map(c => {
      const key = convKey(c), reported = c.status === 'reported';
      const d = h('details', {class: 'cv-row' + (reported ? ' is-reported' : ''), 'data-county': key, open: u.open[key] || null},
        h('summary', {class: 'cv-sum'},
          h('span', {class: 'cv-county', text: c.county || key}), convBadge(c),
          h('span', {class: 'cv-chev', 'aria-hidden': 'true'}), h('span', {class: 'cv-dates', text: convDateSummary(c)})),
        convBody(c, countyByName.has(key) ? () => viewCountyOnMap(key) : null));
      d.addEventListener('toggle', () => { u.open[key] = d.open; });
      return d;
    }));
    moreWrap.hidden = !(!q && rows.length > CONV_CAP);
    more.setAttribute('aria-expanded', String(u.showAll));
    more.textContent = u.showAll ? 'Show fewer' : 'Show all ' + rows.length + ' listed counties';
    filterBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === u.status)));
    sortBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === u.sort)));
  }
  if (!u.sorted) { u.sorted = true; if (conv.default_sort === 'date') u.sort = 'date'; }
  search.oninput = () => { u.query = search.value; draw(); };
  more.onclick = () => { u.showAll = !u.showAll; draw(); };
  draw();
  return h('div', {class: 'cv'},
    h('div', {class: 'cv-search-wrap'}, search),
    h('div', {class: 'cv-tools'}, h('div', {class: 'cv-pills', role: 'group', 'aria-label': 'Filter by status'}, filterBtns),
      h('div', {class: 'cv-pills cv-sort', role: 'group', 'aria-label': 'Sort'}, sortBtns)),
    list, moreWrap);
}
function renderChairsHome() {
  const done = Object.keys(chairs.counties || {}).sort();
  const yc = Object.keys(chairs.ypnc_candidates || {}).filter(ypncCount).sort();
  const hd = head({eyebrow: 'Precinct Chairs', title: conv.title || '2027 County Conventions & Precinct Elections'});
  hd[0].classList.add('cv-title');
  const win = safeUrl(conv.window_source_url);
  setPanel(hd,
    h('p', {class: 'cv-meta'}, 'As of ' + (conv.as_of_label || '') + ' · ', h('strong', {text: conv.summary || ''}), ' · ' + (conv.summary_note || '')),
    conv.window_note ? h('p', {class: 'cv-window'}, conv.window_note, win ? [' Source: ', h('a', {href: win, target: '_blank', rel: 'noopener', text: conv.window_source_label || 'Plan of Organization'}), '.'] : null) : null,
    convExplorer(),
    done.length ? h('div', {class: 'section cv-compiled'}, h('h3', {text: 'Compiled precinct maps'}),
      h('p', {class: 'note', text: 'Gold precincts have a chair listed on the county party’s website; gray precincts are listed as open. Diagonal green stripes mark a YPNC confirmed candidate. Other counties are not compiled yet; their precincts are shown in gray so you can still pick one and reach out to run.'}),
      h('p', {class: 'note chair-challenge', text: CHALLENGE_NOTE})) : null,
    yc.length ? h('div', {class: 'section cv-compiled'}, h('h3', {text: 'YPNC confirmed candidates'}),
      h('p', {class: 'note', text: 'Diagonal green stripes mark precincts with a Young Patriots NC-backed candidate running for the precinct seat; the gold or gray underneath still shows whether the seat is listed as filled or open.'}),
      yc.map(n => { const k = ypncCount(n); return h('button', {type: 'button', class: 'cv-compiled-btn', onclick: () => selectCounty(n)}, h('span', {text: n + ' County · ' + k + ' confirmed candidate' + (k > 1 ? 's' : '')}), h('span', {'aria-hidden': 'true', text: '→'})); })) : null,
    h('p', {class: 'note ypnc-home-note'}, 'Interested in running for precinct chair? Select your county on the map, pick your precinct, and tap ', h('strong', {text: 'Reach out to run'}), '.'),
    conv.footer_note ? h('p', {class: 'note cv-foot', text: conv.footer_note.replace(/^.*?(?=County chairs have until)/s, '')}) : null); /* home panel shows only the call-deadline and confirm-with-county sentences; the full note stays in the data and the conventions list */
}
function renderHome() {
  renderToken++;
  status('');
  const l = state.layer, panel = $('panel');
  if (CHAMBERS[l]) return renderChamberHome(l);
  if (l === 'results') {
    if (!contests) return setPanel(...head({eyebrow: '2026 geography', title: '2,625 precincts on the 2026 map',
      lede: 'Precinct boundaries used for the November 3, 2026 election (NCSBE precinct shapefile, August 24, 2026). Pick a county or search an address to see a precinct and its 2026 U.S. House, N.C. Senate, and N.C. House districts. TODO: 2026 results are added in the next build step.'}),
      h('div', {class: 'section'}, h('h3', {text: 'Counties'}), ...controls([['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], counties.map(f => ({title: f.properties.county, num: '', onclick: () => selectCounty(f.properties.county)})))));
    if (isDistrictContest(state.contest)) return renderChamberHome(state.contest, true);
    const sw = statewideOf(state.contest), cands = sw.candidates;
    const items = counties.map(f => {
      const name = f.properties.county, c = contests.counties[name], l2 = c ? leanOf(state.contest, c[state.contest]) : null;
      return {title: name, num: l2?.label || '—', cls: leanClass(l2), sub: fmt(l2?.total) + ' votes · ' + pct(c?.precinct_row_share, 1, 0) + ' reported by precinct', m: l2?.m ?? 0, total: l2?.total || 0, onclick: () => selectCounty(name)};
    });
    setPanel(
      ...head({eyebrow: 'November 3, 2026 · ' + (contests.as_of.certified ? 'Certified November 24, 2026' : ''), title: sw.label,
        lede: cands[0].name + ' won statewide with ' + pct(cands[0].votes, sw.total) + ' of ' + fmt(sw.total) + ' votes. County shading uses complete official county totals. Zoom in or pick a county for precincts.'}),
      contestPicker(),
      voteTable(state.contest, cands.map(c => c.votes)),
      h('p', {class: 'note', text: 'Official totals from the NCSBE precinct results file (all rows, including early-voting, absentee, and provisional reporting units). ' + (contests.as_of.pending || '')}),
      h('div', {class: 'section'}, h('h3', {text: 'Counties'}),
        ...controls([['close', 'Closest margin', (a, b) => Math.abs(a.m) - Math.abs(b.m)], ['r', 'Most Republican', (a, b) => b.m - a.m], ['d', 'Most Democratic', (a, b) => a.m - b.m], ['votes', 'Most votes', (a, b) => b.total - a.total], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], items)));
    return;
  }
  if (l === 'demographics') {
    const st = demoLevel('state', 'NC');
    const items = counties.map(f => { const name = f.properties.county, v = measureValue(demoLevel('county', name), state.measure); return {title: name, num: measureText(v, state.measure), v: v ?? -Infinity, onclick: () => selectCounty(name)}; });
    setPanel(
      ...head({eyebrow: 'Voters · NCSBE voter file, November 29, 2026', title: fmt(vget(st, 'reg')) + ' registered North Carolinians',
        lede: 'Shade counties, or zoom in for precincts, by the measure below. Pick any county, precinct, or district for the full breakdown. Only aggregates are published.'}),
      measurePicker(),
      demoBlock(st, 'state'),
      h('div', {class: 'section'}, h('h3', {text: 'Counties'}),
        ...controls([['hi', 'Highest', (a, b) => b.v - a.v], ['lo', 'Lowest', (a, b) => a.v - b.v], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], items)));
    return;
  }
  if (l === 'r2024') {
    const all = counties.map(f => f.properties);
    const items = all.map(p => { const m = (p.trump - p.harris) / p.total; return {title: p.county, num: (m > 0 ? 'Trump +' : 'Harris +') + (100 * Math.abs(m)).toFixed(1), cls: m > 0 ? 'r' : 'd', m, total: p.total, sub: fmt(p.total) + ' votes', onclick: () => selectCounty(p.county)}; });
    const t = all.reduce((n, c) => n + c.trump, 0), hh = all.reduce((n, c) => n + c.harris, 0), tot = all.reduce((n, c) => n + c.total, 0);
    setPanel(...head({eyebrow: 'Historical reference · November 5, 2024', title: '2024 President on 2024 precinct lines',
      lede: 'Trump ' + pct(t, tot) + ', Harris ' + pct(hh, tot) + ' of mapped votes. These precincts are the 2024 boundaries from the New York Times dataset; ' + (manifest.precinct_compare ? manifest.precinct_compare.only_in_2024 + ' of them no longer exist under the 2026 precinct map.' : '') + ' Use 2026 results for current lines.'}),
      h('div', {class: 'section'}, h('h3', {text: 'Counties'}), ...controls([['close', 'Closest margin', (a, b) => Math.abs(a.m) - Math.abs(b.m)], ['r', 'Largest Trump margin', (a, b) => b.m - a.m], ['d', 'Largest Harris margin', (a, b) => a.m - b.m], ['votes', 'Most votes', (a, b) => b.total - a.total], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], items)));
    return;
  }
  const all = counties.map(f => f.properties);
  if (l === 'population') {
    const total = all.reduce((n, c) => n + (c.population || 0), 0);
    setPanel(...head({eyebrow: 'Population · July 1, 2025', title: compact.format(total) + ' North Carolinians in 100 counties', lede: 'Census Vintage 2025 county estimates.'}),
      ...controls([['pop', 'Most residents', (a, b) => b.v - a.v], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], all.map(p => ({title: p.county, num: compact.format(p.population), v: p.population, onclick: () => selectCounty(p.county)}))));
    return;
  }
  if (l === 'government') {
    setPanel(...head({eyebrow: 'County government', title: 'County board party control is unverified',
      lede: 'TODO: official 2026 results cover only the commissioner seats on that ballot, not every sitting board member, so party control is not assigned for any county. See ../map-data.json.'}));
    return;
  }
  if (conv) return renderChairsHome();
  const done = Object.keys(chairs.counties || {});
  if (done.length) {
    setPanel(...head({eyebrow: 'Precinct Chairs', title: done.length === 1 ? done[0] + ' County is the first county compiled' : done.length + ' counties compiled',
      lede: 'Gold precincts have a chair listed on the county party’s website. Gray precincts are listed as open. Every other county is not compiled yet, and no counts are estimated.'}),
      h('div', {class: 'section'}, h('h3', {}, 'Compiled counties', h('small', {text: String(done.length)})),
        rowList(done.sort().map(n => { const c = chairCounts(n); return {title: n + ' County', num: c.filled + ' of ' + c.total, sub: 'precinct chairs filled', onclick: () => selectCounty(n)}; }))),
      chairNote(done[0]));
    return;
  }
  setPanel(...head({eyebrow: 'County committee seats', title: 'County committee vacancies are not yet compiled',
    lede: 'TODO: a complete official public roster of county party committee seats was not found, and no vacancy counts are estimated.'}));
}
async function renderChamberHome(kind, asResults = false) {
  const token = ++renderToken;
  const ch = CHAMBERS[kind], seats = contests?.seats?.[kind] || {};
  const rows = Object.entries(contests?.districts?.[kind] || {}).map(([d, c]) => {
    const l = leanOf(kind + ':' + d, c.candidates.map(x => x.votes));
    const flip = isFlip(c);
    return {title: ch.noun + ' ' + d, d: +d, num: c.uncontested ? 'Unopposed' : l?.label || '', cls: leanClass(l), m: c.uncontested ? 2 * Math.sign(l?.m || 0) : (l?.m || 0),
      sub: c.winner + ' (' + (PARTY_SHORT[c.winner_party] || c.winner_party || '?') + ')' + (c.pending ? ' · ' + 'pending' : '') + (flip ? ' · seat changes party' : '') + (c.sitting_member && !sameMember(c.sitting_member, c.winner) ? ' · now: ' + c.sitting_member : ''),
      onclick: () => selectDistrict(kind, d)};
  });
  const plan = (await districtGeo(kind)).plan;
  if (token !== renderToken) return;
  if (!contests) {
    const g = await districtGeo(kind);
    if (token !== renderToken) return;
    setPanel(...head({eyebrow: ch.label + ' · ' + ch.seats + ' seats', title: ch.label + ' districts for 2026', lede: 'District lines in effect for the November 3, 2026 election: ' + plan + '.'}),
      h('div', {class: 'section'}, ...controls([['num', 'District number', (a, b) => a.d - b.d]], g.features.map(f => ({title: ch.noun + ' ' + f.properties.district, d: f.properties.district, num: '', onclick: () => selectDistrict(kind, f.properties.district)})))));
    return;
  }
  const pend = rows.filter((r, i) => Object.values(contests.districts[kind])[i]?.pending).length;
  const seatText = Object.entries(seats).sort((a, b) => b[1] - a[1]).map(([p, n]) => n + ' ' + p).join(', ') + (pend ? ' (includes ' + pend + ' pending)' : '');
  setPanel(
    ...head({eyebrow: (asResults ? '2026 results · ' : '') + ch.label + ' · ' + ch.seats + ' seats', title: 'Members-elect: ' + seatText,
      lede: 'Winners of the November 3, 2026 general election, who take office in January 2027' + (kind === 'congress' ? ' (January 3)' : ' (January 1)') + '. District lines: ' + plan + '.'}),
    asResults ? contestPicker() : null,
    h('p', {class: 'note', text: (contests?.as_of?.pending || '') + ' “Now” lists the sitting 2025–2026 member when different from the winner.'}),
    h('div', {class: 'section'}, ...controls([['close', 'Closest margin', (a, b) => Math.abs(a.m) - Math.abs(b.m)], ['num', 'District number', (a, b) => a.d - b.d], ['r', 'Most Republican', (a, b) => b.m - a.m], ['d', 'Most Democratic', (a, b) => a.m - b.m]], rows)));
}

async function selectCounty(name, {fly = true} = {}) {
  const f = countyByName.get(name);
  if (!f) return;
  const token = ++renderToken;
  state.county = name; state.precinct = null; state.district = null;
  markCounty(name);
  syncUrl();
  if (fly) fit(f.bbox, 10.5);
  const back = () => { state.county = null; clearSelectedCounty(); syncUrl(); renderHome(); paintPrecincts(); };
  const profile = h('a', {class: 'link', href: '../county-atlas.html#county-' + slug(name), text: 'Representatives, budgets and docket →'});
  const panel = $('panel');
  const mode = layerMode();
  paintPrecincts();
  if (state.layer === 'results' || state.layer === 'demographics') {
    setPanel(...head({eyebrow: 'Loading', title: name + ' County', back}));
    const c = await county26(name);
    if (token !== renderToken) return;
    if (state.layer === 'results') {
      const ck = state.contest, cc = contests?.counties?.[name];
      const items = c.features.map(fe => { const [k, v] = precinctVotes(fe, ck), l = k ? leanOf(k, v) : null; return {title: fe.properties.name + ' (' + fe.properties.id + ')', num: l?.label || '—', cls: leanClass(l), m: l?.m ?? 0, total: l?.total || 0, sub: fmt(l?.total) + ' votes on precinct rows' + (k && k.includes(':') ? ' · ' + contestLabel(k) : ''), onclick: () => selectPrecinct(name, fe.properties.id)}; });
      const share = c.share;
      setPanel(...head({eyebrow: contests ? '2026 results · ' + contestLabel(ck).replace(/ \(all.*/, '') : '2026 precincts', title: name + ' County', back,
        lede: share != null ? pct(share, 1, 0) + ' of this county’s U.S. Senate votes were reported by precinct. The rest were reported at early-voting sites or as absentee, provisional, or transfer tallies, so precinct shading ' + (share < .9 ? 'here mostly reflects Election Day voting.' : 'reflects nearly all ballots.') : ''}),
        contestsReady() ? contestPicker() : h('p', {class: 'note', text: 'TODO: November 3, 2026 results are added in the next build step. Pick a precinct for its 2026 districts.'}),
        profile,
        !isDistrictContest(ck) && cc ? voteTable(ck, cc[ck], {title: 'County total (official)'}) : null,
        h('div', {class: 'section'}, h('h3', {}, 'Precincts', h('small', {text: fmt(c.features.length)})),
          ...controls([['close', 'Closest margin', (a, b) => Math.abs(a.m) - Math.abs(b.m)], ['r', 'Most Republican', (a, b) => b.m - a.m], ['d', 'Most Democratic', (a, b) => a.m - b.m], ['votes', 'Most votes', (a, b) => b.total - a.total], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], items)),
        demo ? demoBlock(demoLevel('county', name), 'county') : null);
    } else {
      const items = c.features.map(fe => { const v = measureValue(fe._d, state.measure); return {title: fe.properties.name + ' (' + fe.properties.id + ')', num: measureText(v, state.measure), v: v ?? -Infinity, onclick: () => selectPrecinct(name, fe.properties.id)}; });
      setPanel(...head({eyebrow: 'Voters · ' + MEASURES[state.measure].label, title: name + ' County', back}), measurePicker(), demoBlock(demoLevel('county', name), 'county'),
        h('div', {class: 'section'}, h('h3', {}, 'Precincts', h('small', {text: fmt(c.features.length)})), ...controls([['hi', 'Highest', (a, b) => b.v - a.v], ['lo', 'Lowest', (a, b) => a.v - b.v], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], items)));
    }
    return;
  }
  if (state.layer === 'chairs') {
    const dates = convCard(name);
    if (!chairActive(name)) {
      setPanel(...head({eyebrow: 'Precinct Chairs', title: name + ' County', back, lede: 'Loading precincts…'}));
      const c = await county26(name);
      if (token !== renderToken) return;
      const items = c.features.map(fe => { const reg = regOf(fe); return {title: fe.properties.name + ' (' + fe.properties.id + ')', num: 'Not published', cls: 'chair-open', reg: reg ?? -1, ypnc: ypncOf(name, fe.properties.id) ? 0 : 1, sub: regLabel(reg), onclick: () => selectPrecinct(name, fe.properties.id)}; });
      setPanel(...head({eyebrow: 'Precinct Chairs', title: name + ' County', back,
          lede: 'Official precinct chair roster not published on the county party website yet. Precincts are shown in the open style—select any precinct below to connect with YPNC and look into running.'}),
        shareControl(name), dates,
        h('p', {class: 'note help-fill'}, h('a', {href: helpFillMail(name), text: 'Know your county’s precinct chair list? Help us fill this in →'})),
        profile,
        h('div', {class: 'section'}, h('h3', {}, 'Precincts', h('small', {text: String(c.features.length)})),
          ...controls([['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)], ['size', 'Largest first', SORT_SIZE]], items)));
      return;
    }
    setPanel(...head({eyebrow: 'Precinct Chairs', title: name + ' County', back, lede: 'Loading precincts…'}));
    const c = await county26(name);
    if (token !== renderToken) return;
    const d = chairData(name), n = chairCounts(name), y = ypncCount(name);
    const items = c.features.map(fe => {
      const id = fe.properties.id, st = chairStatus(name, id), yp = !!ypncOf(name, id);
      const reg = regOf(fe);
      return {title: fe.properties.name + ' (' + id + ')', num: st === 'filled' ? 'Filled' : st === 'open' ? 'Open' : '—', cls: st === 'filled' ? 'chair-filled' : 'chair-open', filled: st === 'filled' ? 1 : 0, ypnc: yp ? 0 : 1, reg: reg ?? -1, sub: regLabel(reg), badge: yp ? 'YPNC Candidate' : null, onclick: () => selectPrecinct(name, id)};
    });
    const lede = [y ? y + ' YPNC confirmed candidate' + (y > 1 ? 's' : '') : null, d ? n.filled + ' of ' + n.total + ' precinct chairs filled' : 'Precinct chairs not compiled yet'].filter(Boolean).join(' · ');
    setPanel(...head({eyebrow: 'Precinct Chairs' + (d ? ' · as of ' + d.retrieved : ''), title: name + ' County', back,
        lede: lede + (d ? '. Filled and open status is from the county party website. Open precincts are gray' + (y ? '; YPNC candidates are shown with diagonal green stripes.' : '.') : '.')}),
      shareControl(name),
      d ? h('p', {class: 'note chair-challenge', text: CHALLENGE_NOTE}) : null,
      dates,
      chairNote(name), profile,
      h('div', {class: 'section'}, h('h3', {}, 'Precincts', h('small', {text: String(c.features.length)})),
        ...controls([['ypnc', 'YPNC candidates, then open', (a, b) => a.ypnc - b.ypnc || a.filled - b.filled || a.title.localeCompare(b.title)], ['open', 'Open first', (a, b) => a.ypnc - b.ypnc || a.filled - b.filled || a.title.localeCompare(b.title)], ['size', 'Largest first', SORT_SIZE], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]], items)),
      d?.note ? h('p', {class: 'note', text: d.note}) : null);
    return;
  }
  if (state.layer === 'r2024') {
    const c = await county24(name);
    if (token !== renderToken) return;
    const p = f.properties, m = (p.trump - p.harris) / p.total;
    setPanel(...head({eyebrow: 'Historical · 2024 President', title: name + ' County', back, lede: (m > 0 ? 'Trump +' : 'Harris +') + (100 * Math.abs(m)).toFixed(1) + ' · ' + fmt(p.total) + ' votes (2024 precinct lines).'}),
      h('div', {class: 'section'}, ...controls([['close', 'Closest margin', (a, b) => Math.abs(a.m) - Math.abs(b.m)], ['name', 'A–Z', (a, b) => a.title.localeCompare(b.title)]],
        c.features.map(fe => { const q = fe.properties, mm = q.total ? (q.trump - q.harris) / q.total : 0; return {title: 'Precinct ' + q.name, num: (mm > 0 ? 'Trump +' : 'Harris +') + (100 * Math.abs(mm)).toFixed(1), cls: mm > 0 ? 'r' : 'd', m: mm, sub: fmt(q.total) + ' votes', onclick: () => selectPrecinct24(name, q.id)}; }))));
    return;
  }
  const p = f.properties;
  setPanel(...head({eyebrow: state.layer === 'population' ? 'Population' : 'County', title: name + ' County', back,
    lede: fmt(p.population) + ' residents (July 1, 2025) · County board party control: unverified'}), profile, demo ? demoBlock(demoLevel('county', name), 'county') : null);
}

async function selectPrecinct(county, id, {fly = true} = {}) {
  const token = ++renderToken;
  if (state.layer !== 'results' && state.layer !== 'demographics' && state.layer !== 'chairs') { state.layer = 'results'; setTabs(); paintCounties(); await paintDistricts(); legend(); }
  state.county = county; state.precinct = id; state.district = null;
  markCounty(county);
  syncUrl();
  const c = await county26(county);
  if (token !== renderToken) return;
  const f = c.byId.get(id);
  if (!f) { status('That precinct is not on the 2026 map.'); return selectCounty(county, {fly}); }
  if (fly) fit(f.bbox, 13.5);
  paintPrecincts();
  const back = () => selectCounty(county, {fly: false});
  const dists = f._d?.d || Object.fromEntries(Object.entries(f._p.districts).map(([k, v]) => [k, v]));
  const dLine = Object.entries(CHAMBERS).map(([k, ch]) => {
    const list = dists[k] || [];
    return list.length ? ch.label + ' ' + list.map(([d, s]) => d + (list.length > 1 ? ' (' + Math.round(100 * s) + '%)' : '')).join(', ') : null;
  }).filter(Boolean).join(' · ');
  const contestsHere = Object.keys(f._r).sort((a, b) => {
    const order = k => k.includes(':') ? 10 + ['congress', 'senate', 'house'].indexOf(k.split(':')[0]) : contestList().findIndex(c => c.key === k);
    return order(a) - order(b);
  });
  const share = c.share;
  const resultsBlocks = contestsHere.map(ck => h('div', {class: 'section'}, h('h3', {text: contestLabel(ck)}), voteTable(ck, f._r[ck], {hideZero: true})));
  setPanel(
    ...head({eyebrow: county + ' County · Precinct ' + id, title: f.properties.name, back, lede: dLine + (dists.house?.length > 1 || dists.senate?.length > 1 || dists.congress?.length > 1 ? ' (split precinct: shares are of registered voters)' : '')}),
    shareControl(county, id, f.properties.name),
    addressHit?.key === county + '|' + id ? winnersBlock(dists, addressHit.address) : null,
    h('div', {class: 'actions'},
      h('button', {class: 'btn ' + (state.layer === 'chairs' ? '' : 'ghost'), type: 'button', onclick: () => { state.layer = 'chairs'; refresh(); }, text: 'Precinct Chairs'}),
      contests ? h('button', {class: 'btn ' + (state.layer === 'results' ? '' : 'ghost'), type: 'button', onclick: () => { state.layer = 'results'; refresh(); }, text: '2026 results'}) : null,
      manifest.demographics ? h('button', {class: 'btn ' + (state.layer === 'demographics' ? '' : 'ghost'), type: 'button', onclick: () => { state.layer = 'demographics'; refresh(); }, text: 'Voters'}) : null),
    state.layer === 'chairs' ? chairPrecinctBlock(county, id, f.properties.name) : null,
    state.layer === 'demographics' ? demoBlock(f._d, 'precinct') : null,
    state.layer === 'results' && contests ? [h('p', {class: 'note', text: 'Votes reported on this precinct’s rows in the NCSBE file (Election Day plus any early, mail, and provisional ballots the county assigned to the precinct). ' + (share != null && share < .9 ? county + ' County reported most early votes by voting site, so these rows hold only ' + pct(share, 1, 0) + ' of its votes.' : '')}), ...resultsBlocks, demo ? demoBlock(f._d, 'precinct') : null] : null);
}

function ypncCta(county, id, name, st, y) {
  const label = county + ' Precinct ' + id + ' (' + name + ')';
  const statusText = st === 'filled' ? 'Listed as Filled' : st === 'open' ? 'Listed as Open' : chairData(county) ? 'Not listed' : 'Status not published by county party';
  const mail = (subject, lines) => 'mailto:' + YPNC_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
  const dm = h('a', {class: 'ypnc-dm', href: YPNC_X, target: '_blank', rel: 'noopener', text: 'DM @YPsofNCarolina on X'});
  if (y) {
    const href = mail('Support YPNC Candidate \u2014 ' + label, ['County: ' + county, 'Precinct: ' + id + ' (' + name + ')', 'Current status on the map: YPNC confirmed candidate (' + statusText + ')', '', 'My name:', 'My phone:', 'How I can help (knock doors, show up on election night, spread the word):', '']);
    return h('div', {class: 'section ypnc-cta ypnc-on'},
      h('p', {class: 'ypnc-flag'}, h('i'), 'YPNC Confirmed Candidate'),
      h('p', {class: 'ypnc-copy', text: 'A Young Patriots NC-backed Patriot is running for this seat. Want to connect and show up to support them?'}),
      y.note ? h('p', {class: 'ypnc-note', text: y.note}) : null,
      h('div', {class: 'ypnc-actions'}, h('a', {class: 'btn ypnc-btn', href, text: 'Connect to support →'}), dm), ctaMore(county));
  }
  const href = mail('Precinct Chair Interest \u2014 ' + label, ['County: ' + county, 'Precinct: ' + id + ' (' + name + ')', 'Current status on the map: ' + statusText, '', 'My name:', 'My phone:', 'I am interested in (running for this seat / connecting with other Patriots here):', '']);
  return h('div', {class: 'section ypnc-cta'},
    h('h3', {text: 'Run for this precinct'}),
    h('p', {class: 'ypnc-copy', text: 'No YPNC candidate is listed for this precinct yet. Interested in running for precinct chair or connecting with other Patriots here?'}),
    h('div', {class: 'ypnc-actions'}, h('a', {class: 'btn ypnc-btn', href, text: 'Reach out to run →'}), dm), ctaMore(county));
}
/* compiled counties: link to the county party page we cite; others: ask for the county party's published list */
function ctaMore(county) {
  const d = chairData(county);
  return h('p', {class: 'ypnc-more'}, d
    ? h('a', {class: 'ypnc-gop', href: d.source_url, target: '_blank', rel: 'noopener', text: 'Contact your county GOP →'})
    : h('a', {class: 'ypnc-gop', href: helpFillMail(county), text: 'Know your county’s precinct chair list? Help us fill this in →'}));
}
function chairPrecinctBlock(county, id, name) {
  const st = chairStatus(county, id), d = chairData(county), y = ypncOf(county, id);
  const cta = ypncCta(county, id, name, st, y);
  const statusBlock = !d
    ? h('div', {class: 'section'}, h('h3', {text: 'Precinct chair'}),
        h('p', {class: 'chair-status unpublished'}, h('i'), 'Status not published by county party'),
        h('p', {class: 'note', text: 'This county party has not published an official precinct chair list online yet. Call the county party to confirm whether this seat is open or filled—either way, every precinct chair is elected at the odd-year annual precinct meeting (2027).'}))
    : h('div', {class: 'section'}, h('h3', {text: 'Precinct chair'}),
        h('p', {class: 'chair-status ' + (st || '')}, h('i'), st === 'filled' ? 'Filled' : st === 'open' ? 'Open' : 'Not listed'),
        h('p', {class: 'note', text: st === 'filled' ? 'Listed as filled on the ' + county + ' County Republican Party website.' : st === 'open' ? 'Listed as open (no chair named) on the ' + county + ' County Republican Party website.' : 'This precinct does not appear on the county party’s list.'}),
        st === 'filled' ? h('p', {class: 'note chair-challenge', text: CHALLENGE_NOTE}) : null,
        chairNote(county));
  return [y ? cta : null, statusBlock, y ? null : cta];
}

async function selectPrecinct24(county, id, {fly = true} = {}) {
  const token = ++renderToken;
  state.county = county; state.precinct = id;
  const c = await county24(county);
  if (token !== renderToken) return;
  const f = c.byId.get(id);
  if (!f) return selectCounty(county);
  if (fly) fit(bboxOf(f.geometry), 13.5);
  const p = f.properties;
  setPanel(...head({eyebrow: 'Historical · 2024 President · ' + county + ' County', title: 'Precinct ' + p.name, back: () => selectCounty(county, {fly: false}),
    lede: '2024 precinct boundary from the New York Times dataset (NYT C-UDA).'}),
    h('table', {class: 'votes'}, h('tbody', {}, [['Trump (R)', p.trump, PARTY_FILL.Republican], ['Harris (D)', p.harris, PARTY_FILL.Democratic], ['Other', p.other, '#8090a8']].map(([n, v, col]) =>
      h('tr', {}, h('td', {}, h('span', {class: 'dot', style: 'background:' + col}), n), h('td', {text: fmt(v)}), h('td', {text: pct(v, p.total)}))))));
}

async function selectDistrict(kind, d, {fly = true} = {}) {
  if (!kind) return;
  const token = ++renderToken;
  state.district = String(d); state.precinct = null;
  markDistrict(d);
  syncUrl();
  const g = await districtGeo(kind);
  if (token !== renderToken) return;
  const f = g.features.find(x => String(x.properties.district) === String(d));
  if (!f) return renderHome();
  if (fly && CHAMBERS[state.layer]) fitDistrict(f.bbox); else if (fly) fit(f.bbox, 11);
  if (!desktop.matches && CHAMBERS[state.layer]) revealMap();
  const c = contests?.districts?.[kind]?.[d];
  const ch = CHAMBERS[kind];
  const back = () => { state.district = null; clearSelectedDistrict(); syncUrl(); renderHome(); };
  const flip = c && isFlip(c);
  setPanel(
    ...head({eyebrow: ch.label + ' · ' + g.plan.split(' (')[0], title: ch.noun + ' ' + d, back,
      lede: c ? (c.pending ? c.winner + ' (' + c.winner_party + ') leads by ' + fmt(c.margin) + ' votes after the recount. Certification is pending, so the winner is not final on this map.' + (flip ? ' If certified, the seat changes party.' : '')
        : c.winner + ' (' + c.winner_party + ') ' + (c.uncontested ? 'was unopposed' : 'won by ' + fmt(c.margin) + ' votes') + ' on November 3, 2026 and takes office in January 2027.' + (flip ? ' The seat changes party.' : '')) : contests ? 'No 2026 contest found.' : 'District lines in effect for 2026: ' + g.plan + '.'}),
    c ? h('p', {class: 'note ' + (c.pending ? 'warn' : ''), text: c.status}) : null,
    c ? voteTable(kind + ':' + d, c.candidates.map(x => x.votes), {title: 'Candidate (all ballots)'}) : null,
    !contests ? h('p', {class: 'note', text: 'TODO: 2026 results for this district are added in the next build step.'}) : null,
    c?.sitting_member ? h('p', {class: 'note', text: 'Sitting 2025–2026 member: ' + c.sitting_member + (c.sitting_party ? ' (' + c.sitting_party + ')' : '') + (kind === 'congress' ? '. District 1 and 3 boundaries changed under S.L. 2025-95, so the sitting member may have represented different territory.' : '.')}) : null,
    demo ? demoBlock(demoLevel(kind, d), 'district') : null,
    CHAMBERS[state.layer] ? areaBlock(kind, d) : null,
    h('p', {class: 'note', text: 'District lines are simplified for display. Confirm with the N.C. General Assembly district finder near a boundary.'}));
}

/* Area encompassed: counties and 2026 precincts in the district, from districts/areas.json (built from data2026 precinct districts). */
function areaBlock(kind, d) {
  const rows = areas?.levels?.[kind]?.[String(d)];
  if (!rows || !rows.length) return null;
  const whole = rows.filter(r => r[1] === r[3]);
  const part = rows.filter(r => r[1] !== r[3]);
  const precincts = rows.reduce((n, r) => n + r[1], 0), split = rows.reduce((n, r) => n + r[2], 0);
  const counties = rows.length;
  const summary = counties + (counties === 1 ? ' county' : ' counties') + ' · ' + (whole.length ? whole.length + ' whole' : '') + (whole.length && part.length ? ', ' : '') + (part.length ? part.length + ' in part' : '')
    + ' · ' + precincts + ' precinct' + (precincts === 1 ? '' : 's') + ' wholly inside' + (split ? ' · ' + split + ' split precinct' + (split === 1 ? '' : 's') : '');
  const item = ([county, w, p, total]) => {
    const isWhole = w === total;
    let detail;
    if (isWhole) detail = 'Whole county · ' + total + ' precinct' + (total === 1 ? '' : 's');
    else if (w && p) detail = 'Part of county · ' + w + ' of ' + total + ' precincts, plus ' + p + ' split';
    else if (w) detail = 'Part of county · ' + w + ' of ' + total + ' precincts';
    else detail = 'Part of county · ' + p + ' split precinct' + (p === 1 ? '' : 's') + ' of ' + total;
    return h('li', {}, h('button', {type: 'button', onclick: () => openCountyFromDistrict(county)},
      h('strong', {text: county + ' County'}), h('span', {class: 'num area-tag' + (isWhole ? '' : ' part'), text: isWhole ? 'Whole' : 'Part'}), h('small', {text: detail})));
  };
  return h('div', {class: 'section area'}, h('h3', {}, 'Area encompassed', h('small', {text: summary})),
    h('ul', {class: 'rows area-rows'}, [...whole, ...part].map(item)),
    h('p', {class: 'note', text: 'Counties and precincts from the NCSBE 2026 precinct map, matched to the district lines by area. A split precinct lies partly inside the district. Select a county to open it.'}));
}
function openCountyFromDistrict(county) {
  state.layer = 'chairs'; state.district = null; state.county = county; state.precinct = null;
  refresh(true);
}

/* ---------- Search ---------- */
const searchInput = $('search-input'), list = $('suggestions');
let suggestions = [], localSug = [], remoteSug = [], active = -1, geocoding, remoteTimer, remoteCtl, remoteHint = '';
const ESRI = 'https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/';
const NC_EXTENT = '-84.4,33.8,-75.4,36.6';
const normalize = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
let placeRows = null;
async function placeIndex() {
  if (placeRows) return placeRows;
  const idx = await loadIndex();
  const rows = counties.map(f => ({type: 'County', name: f.properties.county + ' County', county: f.properties.county, context: 'North Carolina'}));
  for (const [county, precs] of Object.entries(idx)) precs.forEach(([id, name]) => rows.push({type: 'Precinct', name: name + ' (' + id + ')', county, id, context: county + ' County'}));
  for (const [k, ch] of Object.entries(CHAMBERS)) for (let d = 1; d <= ch.seats; d++) rows.push({type: 'District', name: ch.noun + ' ' + d, kind: k, d, context: ch.label});
  rows.forEach(r => { r.key = normalize(r.name); r.text = normalize(r.name + ' ' + r.context); });
  return placeRows = rows;
}
const looksLikeAddress = q => /^\d+[\w-]*\s+\S/.test(q) || /^\d{5}(-\d{4})?$/.test(q);
function closeList() { clearTimeout(remoteTimer); remoteCtl?.abort(); list.hidden = true; searchInput.setAttribute('aria-expanded', 'false'); searchInput.removeAttribute('aria-activedescendant'); active = -1; }
function highlight(i) {
  active = i;
  [...list.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
  if (i >= 0) { searchInput.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({block: 'nearest'}); }
}
function renderList() {
  suggestions = [...localSug, ...remoteSug];
  const kids = suggestions.map((r, i) => h('li', {id: 'sg-' + i, role: 'option', 'aria-selected': 'false', onmousedown: e => { e.preventDefault(); choose(r); }}, r.name, h('small', {text: r.type + ' \u00b7 ' + r.context})));
  if (remoteHint) kids.push(h('li', {class: 'sg-hint', role: 'presentation', text: remoteHint}));
  list.replaceChildren(...kids);
  const open = kids.length > 0;
  list.hidden = !open;
  searchInput.setAttribute('aria-expanded', String(open));
  searchInput.removeAttribute('aria-activedescendant');
  active = -1;
  if (open) requestAnimationFrame(keepListVisible);
}
function keepListVisible() {
  if (list.hidden) return;
  const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : innerHeight;
  const over = list.getBoundingClientRect().bottom - bottom + 12;
  if (over > 0) window.scrollBy({top: over, behavior: 'smooth'});
}
async function suggest() {
  const raw = searchInput.value.trim(), q = normalize(raw);
  clearTimeout(remoteTimer); remoteCtl?.abort();
  remoteSug = []; remoteHint = '';
  if (q.length < 2) { localSug = []; suggestions = []; closeList(); return; }
  if (looksLikeAddress(raw)) localSug = [];
  else {
    let rows;
    try { rows = await placeIndex(); } catch { rows = null; }
    if (normalize(searchInput.value) !== q) return;
    if (rows) {
      const words = q.split(' ');
      const rank = r => (r.key === q ? 0 : r.key.startsWith(q) ? 1 : r.key.includes(q) ? 2 : 3) + (r.type === 'County' ? 0 : r.type === 'District' ? .1 : .2);
      localSug = rows.filter(r => words.every(w => r.text.includes(w))).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, 8);
    }
  }
  renderList();
  if (raw.length >= 4) remoteTimer = setTimeout(() => addressSuggest(raw), 300);
}
/* Type-ahead addresses from Esri's /suggest (same service as the lookup below), limited to a North Carolina extent. */
async function addressSuggest(raw) {
  remoteCtl?.abort();
  const ctl = remoteCtl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  const addr = looksLikeAddress(raw);
  try {
    const query = new URLSearchParams({text: raw, countryCode: 'USA', searchExtent: NC_EXTENT, category: 'Address,Postal,Populated Place',
      location: '-79.8,35.5', maxSuggestions: '10', f: 'json'});
    const r = await fetch(ESRI + 'suggest?' + query, {signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!r.ok) throw Error('suggest');
    const data = await r.json();
    if (ctl !== remoteCtl || searchInput.value.trim() !== raw) return;
    const seen = new Set();
    const rows = (data.suggestions || []).filter(x => x.magicKey && !x.isCollection && /,\s*NC\b/.test(x.text)).map(x => {
      const t = x.text.replace(/,\s*USA/, '');
      const street = /^\d/.test(t);
      const place = t.split(', ').length <= 3;
      return {type: street ? 'Address' : place ? 'Place' : 'Street', name: t, magicKey: x.magicKey, context: street ? 'Tap to find your precinct' : place ? 'Show on the map' : 'Add your house number'};
    }).filter(x => !seen.has(x.name) && seen.add(x.name)).slice(0, addr ? 6 : 4);
    remoteSug = rows;
    remoteHint = !rows.length && addr ? 'Keep typing your full street address' : '';
    renderList();
  } catch (e) {
    if (ctl !== remoteCtl || searchInput.value.trim() !== raw) return;
    remoteSug = []; remoteHint = addr ? 'Keep typing your full street address, then press Find' : '';
    renderList();
  } finally { clearTimeout(timer); }
}
async function choose(r) {
  closeList();
  addressHit = null;
  searchInput.value = r.name;
  status('');
  if (r.magicKey) return geocode(r.name, r.magicKey);
  if (r.type === 'County') { await selectCounty(r.county); return revealMap(); }
  if (r.type === 'Precinct') { await selectPrecinct(r.county, r.id); return revealMap(); }
  if (r.type === 'District') { state.layer = r.kind; state.county = null; await refresh(); await selectDistrict(r.kind, r.d); return revealMap(); }
}
function clearMarker() { marker?.remove(); marker = null; }
async function geocode(text, magicKey) {
  geocoding?.abort();
  const controller = geocoding = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  status('Finding ' + text + '…');
  try {
    const query = new URLSearchParams({SingleLine: /\bNC\b|north carolina/i.test(text) ? text : text + ', NC', sourceCountry: 'USA',
      searchExtent: '-87.5,31.5,-72.5,38.8', outFields: 'Addr_type,RegionAbbr', outSR: '4326', maxLocations: '6', f: 'json'});
    if (magicKey) query.set('magicKey', magicKey);
    const r = await fetch(ESRI + 'findAddressCandidates?' + query, {signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!r.ok) throw Error('geocode');
    const result = await r.json();
    if (controller !== geocoding) return;
    const found = (result.candidates || []).filter(c => c.attributes?.RegionAbbr === 'NC' && Number.isFinite(c.location?.x)).sort((a, b) => b.score - a.score);
    const best = found[0];
    if (!best || best.score < 90) { status('No confident North Carolina match. Include the city and ZIP code.'); return; }
    const point = [best.location.x, best.location.y];
    clearMarker();
    marker = new maplibregl.Marker({element: h('div', {class: 'marker'})}).setLngLat(point).addTo(map);
    const street = ['Subaddress', 'PointAddress', 'StreetAddress'].includes(best.attributes.Addr_type);
    if (!street) { map.flyTo({center: point, zoom: Math.max(map.getZoom(), 11.5), padding: padding()}); status('Showing ' + best.address + '. Enter a street address to find your precinct and districts.'); revealMap(); return; }
    const cands = counties.filter(f => inBox(point, f.bbox)).map(f => f.properties.county);
    const hits = (await Promise.all(cands.map(async c => (await county26(c)).features.filter(f => inBox(point, f.bbox) && inGeometry(point, f.geometry)).map(f => f.properties)))).flat();
    if (controller !== geocoding) return;
    if (hits.length !== 1) { map.flyTo({center: point, zoom: 13, padding: padding()}); status('Matched ' + best.address + ', but no single 2026 precinct contains it.'); revealMap(); return; }
    if (state.layer !== 'results' && state.layer !== 'demographics' && state.layer !== 'chairs') state.layer = 'chairs';
    addressHit = {key: hits[0].county + '|' + hits[0].id, address: best.address};
    await selectPrecinct(hits[0].county, hits[0].id, {fly: false});
    map.flyTo({center: point, zoom: Math.max(map.getZoom(), 13.5), padding: padding()});
    status(best.address + (best.attributes.Addr_type === 'StreetAddress' ? ' · position estimated along the street' : ''));
    revealMap();
  } catch (e) {
    if (controller === geocoding) status(e.name === 'AbortError' ? 'Address lookup timed out. Try again.' : 'Address lookup is unavailable. Pick your county on the map.');
  } finally { clearTimeout(timer); }
}
/* ---------- Bring the map into view after a search (phones stack the search below the map) ---------- */
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function stickyTopOffset() {
  let off = 0;
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if ((cs.position === 'fixed' || cs.position === 'sticky') && cs.display !== 'none' && cs.visibility !== 'hidden') {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.top <= off + 1 && r.bottom > off && r.width >= innerWidth * 0.5 && r.height < innerHeight * 0.4) off = r.bottom;
    }
  }
  return off;
}
/* Scroll so the top of the map sits just below any sticky header. Skips the scroll when the map is already mostly visible. */
function showMap() {
  const el = $('map'); if (!el) return;
  const r = el.getBoundingClientRect(), off = stickyTopOffset(), vh = innerHeight;
  const visible = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, off));
  const mostly = visible >= 0.6 * Math.min(r.height, vh - off);
  if (mostly && r.top >= off - 2) return; /* mostly visible and its top isn't cut off */
  const top = Math.max(0, scrollY + r.top - off - 8);
  if (Math.abs(top - scrollY) < 2) return;
  window.scrollTo({top, behavior: reduceMotion.matches ? 'auto' : 'smooth'});
}
let revealTimers = [], revealWatch = null;
function revealMap() {
  if (document.activeElement === searchInput) searchInput.blur(); /* close the phone keyboard */
  revealTimers.forEach(clearTimeout); revealWatch?.disconnect();
  requestAnimationFrame(() => requestAnimationFrame(showMap));
  /* Panel content can load in after the search (county precinct lists), which moves the page; re-check for a moment. */
  revealTimers = [250, 700, 1400].map(ms => setTimeout(showMap, ms));
  revealWatch = new ResizeObserver(() => showMap());
  revealWatch.observe(document.body);
  revealTimers.push(setTimeout(() => { revealWatch?.disconnect(); revealWatch = null; }, 1800));
  const stop = () => { revealTimers.forEach(clearTimeout); revealWatch?.disconnect(); revealWatch = null; };
  addEventListener('touchstart', stop, {once: true, passive: true});
  addEventListener('wheel', stop, {once: true, passive: true});
}

function wireSearch() {
  searchInput.addEventListener('focus', () => { placeIndex().catch(() => {}); });
  searchInput.addEventListener('input', suggest);
  searchInput.addEventListener('blur', () => setTimeout(closeList, 120));
  searchInput.addEventListener('keydown', e => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); highlight(Math.min(active + 1, suggestions.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(Math.max(active - 1, -1)); }
    else if (e.key === 'Escape') { e.preventDefault(); closeList(); }
  });
  $('search').addEventListener('submit', async e => {
    e.preventDefault();
    const text = searchInput.value.trim();
    if (!text) return;
    if (active >= 0 && suggestions[active]) return choose(suggestions[active]);
    if (looksLikeAddress(text)) return geocode(text);
    if (!suggestions.length) await suggest();
    if (suggestions.length) return choose(suggestions[0]);
    geocode(text);
  });
}

/* ---------- Start ---------- */
async function start() {
  manifest = await loadManifest();
  const [geo, m, c, d] = await Promise.all([
    json('counties.geojson'), json('../map-data.json'),
    manifest.results2026 ? loadContests() : Promise.resolve(null),
    manifest.demographics ? loadDemoSummary() : Promise.resolve(null)]);
  meta = m; contests = c; demo = d;
  try { chairs = await json('committee/chairs.json'); } catch (e) { console.warn(e); }
  try { conv = await json('../data/nc-conventions-2027.json'); } catch (e) { console.warn(e); }
  areas = await loadAreas();
  if (demo) { demo.voter_fields.forEach((k, i) => { VF[k] = i; }); demo.census_fields.forEach((k, i) => { CF[k] = i; }); }
  counties = geo.features;
  for (const f of counties) {
    const p = f.properties, info = meta.counties[p.county] || {};
    p.population = info.population; p.party_control = info.party_control || '';
    f.bbox = bboxOf(f.geometry); f.labelPoint = interiorPoint(f.geometry);
    countyByName.set(p.county, f);
  }
  map = new maplibregl.Map({container: 'map', style: STYLE, bounds: NC_BOUNDS, fitBoundsOptions: {padding: padding()}, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false});
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: 'Results and voter data: NCSBE · Districts: NCGA · Census 2020 · 2024 layer: The New York Times'}), 'bottom-right');
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
  map.addControl(new HomeControl(), 'bottom-right');
  popup = new maplibregl.Popup({closeButton: false, closeOnClick: false, offset: 14, maxWidth: '300px'});
  if (!map.isStyleLoaded()) await new Promise(resolve => map.once('style.load', resolve));
  map.on('styleimagemissing', e => { if (YPNC_PATTERNS[e.id]) return ensureYpncPatterns(); if (!map.hasImage(e.id)) map.addImage(e.id, {width: 1, height: 1, data: new Uint8Array(4)}); });
  addLayers();
  map.on('mousemove', onMove);
  map.on('mouseout', () => { setHover(null); popup.remove(); });
  map.on('click', onClick);
  map.on('moveend', () => { loadVisible(); if (state.layer === 'demographics') legend(); });
  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => { state.filter = ''; setLayer(b.dataset.layer); });
  wireSearch();
  const q = new URLSearchParams(location.search);
  const layer = q.get('layer');
  if (layer && (CHAMBERS[layer] || COUNTY_LAYERS.includes(layer))) state.layer = layer;
  if (state.layer === 'demographics' && !manifest.demographics) state.layer = 'results';
  if (q.get('contest') && contestList().some(c => c.key === q.get('contest'))) state.contest = q.get('contest');
  if (q.get('measure') && MEASURES[q.get('measure')]) state.measure = q.get('measure');
  if (q.has('county') && countyByName.has(q.get('county'))) state.county = q.get('county');
  if (q.has('precinct') && state.county) state.precinct = q.get('precinct');
  if (q.has('district')) state.district = q.get('district');
  await refresh(true);
  if (q.get('focus') === 'search') searchInput?.focus();
}
start().catch(e => {
  console.warn(e);
  setPanel(h('p', {class: 'lede', text: 'The map could not load. Check your connection and reload to try again.'}));
});
})();
