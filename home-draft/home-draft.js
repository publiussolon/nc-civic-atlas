/* DRAFT home page: chapter map (MapLibre + OpenFreeMap) driven by ../data/yp-chapters.json */
(function () {
  'use strict';
  // Approximate geographic centers (lat, lng) used when an entry has no lat/lng.
  var CENTERS = {AL:[32.8,-86.8],AK:[64.0,-152.0],AZ:[34.3,-111.7],AR:[34.9,-92.4],CA:[37.2,-119.5],CO:[39.0,-105.5],CT:[41.6,-72.7],DE:[39.0,-75.5],FL:[28.6,-82.4],GA:[32.7,-83.4],HI:[20.8,-156.3],ID:[44.4,-114.6],IL:[40.0,-89.2],IN:[39.9,-86.3],IA:[42.1,-93.5],KS:[38.5,-98.4],KY:[37.5,-85.3],LA:[31.1,-92.0],ME:[45.4,-69.2],MD:[39.0,-76.8],MA:[42.3,-71.8],MI:[44.3,-85.4],MN:[46.3,-94.3],MS:[32.7,-89.7],MO:[38.4,-92.5],MT:[47.0,-109.6],NE:[41.5,-99.8],NV:[39.3,-116.6],NH:[43.7,-71.6],NJ:[40.1,-74.7],NM:[34.4,-106.1],NY:[42.9,-75.5],NC:[35.5,-79.4],ND:[47.5,-100.5],OH:[40.3,-82.8],OK:[35.6,-97.5],OR:[43.9,-120.6],PA:[40.9,-77.8],RI:[41.7,-71.5],SC:[33.9,-80.9],SD:[44.4,-100.2],TN:[35.9,-86.4],TX:[31.5,-99.3],UT:[39.3,-111.7],VT:[44.0,-72.7],VA:[37.5,-78.8],WA:[47.4,-120.5],WV:[38.6,-80.6],WI:[44.6,-89.9],WY:[43.0,-107.5],DC:[38.9,-77.0]};
  var NC_BOUNDS = [[-84.4, 33.7], [-75.3, 36.7]];
  var US_BOUNDS = [[-125.5, 24.0], [-66.0, 49.8]];
  var statusEl = document.getElementById('map-status');
  var btnNC = document.getElementById('view-nc');
  var btnUS = document.getElementById('view-us');

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function safeUrl(u) { return /^https:\/\//i.test(u || '') ? u : '#'; }

  // ---- Campaign blurb: show the first campaign that is still active, never stale text.
  fetch('../initiatives.json').then(function (r) { return r.json(); }).then(function (d) {
    var today = new Date().toISOString().slice(0, 10);
    var live = (d.campaigns || []).filter(function (c) { return c.status === 'active' && (!c.end || c.end >= today); });
    var el = document.getElementById('campaign-blurb');
    if (el && live.length) el.textContent = live[0].title + (live.length > 1 ? ' and ' + (live.length - 1) + ' more' : '');
    else if (el) el.textContent = 'See current and past Young Patriots campaigns.';
  }).catch(function () {});

  // ---- Map
  var mapEl = document.getElementById('chapter-map');
  if (typeof maplibregl === 'undefined') { statusEl.textContent = 'The map could not load. Check your connection and refresh.'; return; }
  var map = new maplibregl.Map({
    container: mapEl,
    style: 'https://tiles.openfreemap.org/styles/positron',
    bounds: NC_BOUNDS,
    fitBoundsOptions: { padding: 24 },
    attributionControl: false,
    cooperativeGestures: true
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }));

  function setView(which) {
    btnNC.setAttribute('aria-pressed', which === 'nc');
    btnUS.setAttribute('aria-pressed', which === 'us');
    map.fitBounds(which === 'nc' ? NC_BOUNDS : US_BOUNDS, { padding: 24, duration: 900 });
  }
  btnNC.addEventListener('click', function () { setView('nc'); });
  btnUS.addEventListener('click', function () { setView('us'); });

  function toFeatures(list) {
    var out = [];
    list.forEach(function (c) {
      var st = (c.state || '').toUpperCase();
      var ll = (typeof c.lat === 'number' && typeof c.lng === 'number') ? [c.lng, c.lat] : (CENTERS[st] ? [CENTERS[st][1], CENTERS[st][0]] : null);
      if (!ll || (c.status !== 'active' && c.status !== 'pending')) return;
      out.push({ type: 'Feature', geometry: { type: 'Point', coordinates: ll },
        properties: { name: c.name, handle: c.x_handle, url: c.url, status: c.status, state: st, city: c.city || '' } });
    });
    return { type: 'FeatureCollection', features: out };
  }

  Promise.all([
    fetch('../data/yp-chapters.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new Promise(function (res) { map.once('load', res); })
  ]).then(function (v) {
    var list = v[0].chapters || [];
    var fc = toFeatures(list);
    map.addSource('chapters', { type: 'geojson', data: fc });
    map.addLayer({ id: 'chapters-halo', type: 'circle', source: 'chapters',
      paint: { 'circle-radius': 14, 'circle-color': '#b3262e', 'circle-opacity': 0.15 } });
    map.addLayer({ id: 'chapters-pin', type: 'circle', source: 'chapters',
      paint: {
        'circle-radius': 8,
        'circle-color': ['match', ['get', 'status'], 'active', '#b3262e', '#ffffff'],
        'circle-stroke-color': '#b3262e', 'circle-stroke-width': 3
      } });
    var n = fc.features.length;
    var active = fc.features.filter(function (f) { return f.properties.status === 'active'; }).length;
    statusEl.textContent = n === 0
      ? 'No chapters listed yet. Chapters will appear here as they are confirmed.'
      : n + ' account' + (n === 1 ? '' : 's') + ' listed (' + active + ' confirmed active, ' + (n - active) + ' pending confirmation). Chapters in other states will appear here as they are confirmed.';
    var popup = new maplibregl.Popup({ closeButton: true, offset: 12 });
    map.on('click', 'chapters-pin', function (e) {
      var p = e.features[0].properties;
      popup.setLngLat(e.features[0].geometry.coordinates)
        .setHTML('<strong>' + esc(p.name) + '</strong><br>' +
          (p.city ? esc(p.city) + ', ' : '') + esc(p.state) +
          (p.status === 'pending' ? '<br><em>Account found, pending confirmation</em>' : '') +
          '<br><a href="' + esc(safeUrl(p.url)) + '" target="_blank" rel="noopener">@' + esc(p.handle) + ' on X</a>')
        .addTo(map);
    });
    map.on('mouseenter', 'chapters-pin', function () { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'chapters-pin', function () { map.getCanvas().style.cursor = ''; });
  }).catch(function () {
    statusEl.textContent = 'Chapter data could not be loaded. The map still works; chapters will appear when the data is available.';
  });
})();
