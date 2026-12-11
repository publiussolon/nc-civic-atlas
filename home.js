/* Home page: chapter map driven by data/yp-chapters.json */
(function () {
  'use strict';

  // Overview bounds include Alaska and Hawaii insets under the lower 48.
  var US_VIEW = [[-132.79, 18.4], [-66.58, 49.68]];
  var US_MAX = [[-136, 16], [-64, 52]];
  var NC_MAX = [[-85.2, 32.9], [-74.6, 37.5]];
  var AK_VIEW = [[-170, 53.8], [-129.8, 71.5]];
  var NC_VIEW = [[-84.3219, 33.8523], [-75.4587, 36.5881]];

  var FILL = {
    none: '#f4f7f9',
    city: '#f0dcad',
    state: '#e4c37a',
    citySel: '#e6cc8c',
    stateSel: '#d7a64f',
    noneSel: '#e8eef3'
  };
  var LINE_NONE = '#8ea0b0';
  var LINE_HAS = '#8a5a1e';

  var statusEl = document.getElementById('map-status');
  var btnNC = document.getElementById('view-nc');
  var btnUS = document.getElementById('view-us');
  var btnColorCh = document.getElementById('color-chapters');
  var btnColorReg = document.getElementById('color-regions');
  var cardEl = document.getElementById('chapter-card');
  var mapEl = document.getElementById('chapter-map');
  var nationalEl = document.getElementById('map-national');
  var nationalSiteEl = document.getElementById('map-national-site');
  var regionalEl = document.getElementById('map-regions');
  var legendChapters = document.getElementById('legend-chapters');
  var legendRegions = document.getElementById('legend-regions');

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }
  function safeUrl(u) { return /^https:\/\//i.test(u || '') ? u : '#'; }
  function displayHost(u) {
    try {
      return new URL(u).hostname.replace(/^www\./, '');
    } catch (e) {
      return String(u || '').replace(/^https:\/\//i, '').replace(/\/$/, '');
    }
  }

  function safeColor(c, fallback) {
    return /^#[0-9A-Fa-f]{3,8}$/.test(c || '') ? c : (fallback || '#d0d7dd');
  }

  // ---- Campaign blurb: show the first campaign that is still active.
  fetch('initiatives.json').then(function (r) { return r.json(); }).then(function (d) {
    var today = new Date().toISOString().slice(0, 10);
    var live = (d.campaigns || []).filter(function (c) { return c.status === 'active' && (!c.end || c.end >= today); });
    var el = document.getElementById('campaign-blurb');
    if (el && live.length) el.textContent = live[0].title + (live.length > 1 ? ' and ' + (live.length - 1) + ' more' : '');
    else if (el) el.textContent = 'See current and past Young Patriots campaigns.';
  }).catch(function () {});

  // ---- 2027 county conventions and precinct elections (compact rows + search)
  (function () {
    var listEl = document.getElementById('conventions-list');
    if (!listEl) return;
    var btnAlpha = document.getElementById('conv-sort-alpha');
    var btnDate = document.getElementById('conv-sort-date');
    var searchEl = document.getElementById('conv-search');
    var filterBtns = Array.prototype.slice.call(document.querySelectorAll('#conventions .conv-filter button'));
    var moreWrap = document.getElementById('conventions-more-wrap');
    var moreBtn = document.getElementById('conventions-more');
    var countEl = document.getElementById('conventions-count');
    var metaEl = document.getElementById('conventions-meta');
    var windowEl = document.getElementById('conventions-window');
    var noteEl = document.getElementById('conventions-note');
    var titleEl = document.getElementById('conventions-h');
    var kickerEl = document.getElementById('conventions-kicker');
    var ROW_CAP = 4;
    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var data = null;
    var sortMode = 'alpha';
    var statusFilter = 'all';
    var query = '';
    var showAll = false;
    var openRows = {};

    function linkHtml(link) {
      var href = safeUrl(link && link.url);
      if (!href || href === '#') return '';
      return '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(link.label || href) + '</a>';
    }

    function earliest(c) {
      var dates = (c.events || []).map(function (e) { return e.date || ''; }).filter(Boolean).sort();
      return dates[0] || '9999-99-99';
    }

    function nameOf(c) { return (c.sort_name || c.county || '').toLowerCase(); }

    function sorted(counties) {
      var copy = counties.slice();
      copy.sort(function (a, b) {
        if (sortMode === 'date') {
          var da = earliest(a), db = earliest(b);
          if (da !== db) return da < db ? -1 : 1;
        }
        var na = nameOf(a), nb = nameOf(b);
        if (na < nb) return -1;
        if (na > nb) return 1;
        return 0;
      });
      return copy;
    }

    function shortDate(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      if (!m) return '';
      return MONTHS[parseInt(m[2], 10) - 1] + ' ' + parseInt(m[3], 10);
    }

    function isPrecinct(ev) { return /precinct/i.test(ev.kind || ''); }
    function isConvention(ev) { return /convention/i.test(ev.kind || ''); }

    // Compact one-line date summary for the collapsed row.
    function dateSummary(c) {
      var evs = c.events || [];
      var combined = evs.filter(function (e) { return isPrecinct(e) && isConvention(e); });
      var prec = evs.filter(function (e) { return isPrecinct(e) && !isConvention(e); });
      var conv = evs.filter(function (e) { return isConvention(e) && !isPrecinct(e); });
      if (combined.length && !prec.length && !conv.length) {
        return 'Precinct & Conv.: ' + shortDate(combined[0].date);
      }
      if (prec.length && conv.length) {
        if (prec[0].date && prec[0].date === conv[0].date) return 'Precinct & Conv.: ' + shortDate(prec[0].date);
        return 'Precinct: ' + shortDate(prec[0].date) + ' · Convention: ' + shortDate(conv[0].date);
      }
      if (prec.length) return 'Precinct: ' + shortDate(prec[0].date);
      if (conv.length) return 'Convention: ' + shortDate(conv[0].date);
      if (evs.length) return esc(evs[0].kind || '') + ': ' + shortDate(evs[0].date);
      return '';
    }

    function eventHtml(ev) {
      var html = '<div class="conv-event">';
      html += '<p class="conv-kind">' + esc(ev.kind || '') + '</p>';
      if (ev.date_label) html += '<p class="conv-when">' + esc(ev.date_label) + '</p>';
      if (ev.time) html += '<p class="conv-time">' + esc(ev.time) + '</p>';
      if (ev.location) html += '<p class="conv-place">' + esc(ev.location) + '</p>';
      if (ev.detail) html += '<p class="conv-detail">' + esc(ev.detail) + '</p>';
      var links = (ev.links || []).map(linkHtml).filter(Boolean);
      if (links.length) html += '<p class="conv-event-links">' + links.join(' · ') + '</p>';
      html += '</div>';
      return html;
    }

    function rowKey(c) { return c.sort_name || c.county || ''; }

    function rowHtml(c) {
      var reported = c.status === 'reported';
      var key = rowKey(c);
      var html = '<details class="conv-row' + (reported ? ' is-reported' : '') + '" data-county="' + esc(key) + '"' + (openRows[key] ? ' open' : '') + '>';
      html += '<summary class="conv-summary">';
      html += '<span class="conv-county">' + esc(c.county || '') + '</span>';
      html += '<span class="conv-dates">' + esc(dateSummary(c)) + '</span>';
      html += '<span class="conv-badge ' + (reported ? 'reported' : 'official') + '">' + (reported ? 'Reported' : 'Official') + '</span>';
      html += '<span class="conv-chevron" aria-hidden="true"></span>';
      html += '</summary>';
      html += '<div class="conv-body">';
      html += '<div class="conv-events">' + (c.events || []).map(eventHtml).join('') + '</div>';
      var links = (c.links || []).map(linkHtml).filter(Boolean);
      if (links.length) {
        html += '<p class="conv-source">' + (reported ? 'Check: ' : 'Source: ') + links.join(' · ');
        if (c.source_note) html += ' (' + esc(c.source_note) + ')';
        html += '</p>';
      }
      html += '</div></details>';
      return html;
    }

    function matching() {
      var q = query.trim().toLowerCase();
      return sorted((data.counties || []).filter(function (c) {
        if (statusFilter !== 'all' && (c.status === 'reported' ? 'reported' : 'official') !== statusFilter) return false;
        if (!q) return true;
        return nameOf(c).indexOf(q) !== -1 || String(c.county || '').toLowerCase().indexOf(q) !== -1;
      }));
    }

    function render() {
      if (!data) return;
      var rows = matching();
      var searching = query.trim() !== '';
      var capped = !searching && !showAll && rows.length > ROW_CAP;
      var visible = capped ? rows.slice(0, ROW_CAP) : rows;
      if (!rows.length) {
        var label = query.trim();
        var msg;
        if (label) {
          msg = 'No 2027 date listed for “' + esc(label) + '” yet. County chairs have until March 1, 2027, to issue the official call.';
        } else {
          msg = 'No ' + esc(statusFilter) + ' counties are listed yet.';
        }
        listEl.innerHTML = '<p class="conv-empty">' + msg + '</p>';
      } else {
        listEl.innerHTML = visible.map(rowHtml).join('');
      }
      if (moreWrap && moreBtn) {
        var canToggle = !searching && rows.length > ROW_CAP;
        moreWrap.hidden = !canToggle;
        moreBtn.setAttribute('aria-expanded', showAll ? 'true' : 'false');
        moreBtn.textContent = showAll ? 'Show fewer' : 'Show all ' + rows.length + ' listed counties';
      }
      if (countEl) {
        countEl.textContent = rows.length ? 'Showing ' + visible.length + ' of ' + rows.length + ' listed counties.' : 'No matching counties.';
      }
      if (btnAlpha) btnAlpha.setAttribute('aria-pressed', sortMode === 'alpha' ? 'true' : 'false');
      if (btnDate) btnDate.setAttribute('aria-pressed', sortMode === 'date' ? 'true' : 'false');
      filterBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-status') === statusFilter ? 'true' : 'false');
      });
    }

    function fillIntro() {
      if (kickerEl && data.kicker) kickerEl.textContent = data.kicker;
      if (titleEl && data.title) titleEl.textContent = data.title;
      if (metaEl) {
        metaEl.innerHTML = 'As of ' + esc(data.as_of_label || '') + ' · <strong>' + esc(data.summary || '') + '</strong> · ' + esc(data.summary_note || '');
      }
      if (windowEl) {
        var src = '';
        if (data.window_source_url && data.window_source_label) {
          src = ' Source: <a href="' + esc(safeUrl(data.window_source_url)) + '" target="_blank" rel="noopener">' + esc(data.window_source_label) + '</a>.';
        }
        windowEl.innerHTML = esc(data.window_note || '') + src;
      }
      if (noteEl && data.footer_note) noteEl.textContent = data.footer_note;
      if (data.default_sort === 'date') sortMode = 'date';
    }

    if (btnAlpha) btnAlpha.addEventListener('click', function () { sortMode = 'alpha'; render(); });
    if (btnDate) btnDate.addEventListener('click', function () { sortMode = 'date'; render(); });
    filterBtns.forEach(function (b) {
      b.addEventListener('click', function () { statusFilter = b.getAttribute('data-status') || 'all'; render(); });
    });
    if (searchEl) {
      searchEl.addEventListener('input', function () { query = searchEl.value || ''; render(); });
      searchEl.addEventListener('search', function () { query = searchEl.value || ''; render(); });
    }
    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        showAll = !showAll;
        render();
        if (!showAll) {
          var sec = document.getElementById('conventions');
          if (sec && sec.getBoundingClientRect().top < 0) sec.scrollIntoView({ block: 'start' });
        }
      });
    }
    // Remember which rows the visitor opened so re-sorting or filtering keeps them open.
    listEl.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d && d.classList && d.classList.contains('conv-row')) openRows[d.getAttribute('data-county')] = d.open;
    }, true);

    fetch('data/nc-conventions-2027.json').then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (d) {
      data = d;
      fillIntro();
      render();
    }).catch(function () {
      listEl.innerHTML = '<p class="fineprint">The 2027 county list could not be loaded. Confirm dates with your county party.</p>';
    });
  })();

  if (typeof maplibregl === 'undefined') {
    if (statusEl) statusEl.textContent = 'The map could not load. Check your connection and refresh.';
    return;
  }

  var map = new maplibregl.Map({
    container: mapEl,
    style: {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {},
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#d9e3ea' } }]
    },
    bounds: NC_VIEW,
    fitBoundsOptions: { padding: 36 },
    maxBounds: NC_MAX,
    attributionControl: false,
    cooperativeGestures: true,
    dragRotate: false,
    pitchWithRotate: false
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }));

  var selected = null;
  var colorMode = 'chapters';
  var usingOverview = false;
  var stateByAbbr = {};
  var chaptersByState = {};
  var totalChapters = 0;
  var regions = [];
  var regionalEntries = [];
  var selectedRegional = null;
  var joinedReal = null;
  var joinedOverview = null;
  var allPlaces = null;
  var regionalExpanded = false;

  function activeList(list) {
    return (list || []).filter(function (c) { return c.status === 'active'; });
  }

  function groupChapters(list) {
    var by = {};
    activeList(list).forEach(function (c) {
      var st = String(c.state || '').toUpperCase();
      if (!st) return;
      (by[st] || (by[st] = [])).push(c);
    });
    return by;
  }

  function hasLevel(list) {
    if (!list || !list.length) return 0;
    for (var i = 0; i < list.length; i++) {
      if ((list[i].scope || 'state') === 'state') return 2;
    }
    return 1;
  }

  function regionOf(abbr) {
    for (var i = 0; i < regions.length; i++) {
      if ((regions[i].states || []).indexOf(abbr) !== -1) return regions[i];
    }
    return null;
  }

  function decorate(fc, by) {
    return {
      type: 'FeatureCollection',
      features: fc.features.map(function (f) {
        var list = by[f.properties.abbr] || [];
        var reg = regionOf(f.properties.abbr);
        var p = Object.assign({}, f.properties, {
          count: list.length,
          has: hasLevel(list),
          region: reg ? reg.id : '',
          regionColor: reg ? safeColor(reg.color) : FILL.none
        });
        return { type: 'Feature', geometry: f.geometry, properties: p };
      })
    };
  }

  function pinFeatures(list) {
    var out = [];
    activeList(list).forEach(function (c) {
      if (c.scope === 'state') return;
      if (typeof c.lat !== 'number' || typeof c.lng !== 'number') return;
      out.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
        properties: {
          name: c.name,
          handle: c.x_handle,
          url: c.url,
          city: c.city || '',
          state: String(c.state || '').toUpperCase()
        }
      });
    });
    return { type: 'FeatureCollection', features: out };
  }

  function labelPoints(fc) {
    return {
      type: 'FeatureCollection',
      features: fc.features.filter(function (f) { return f.properties.count > 0; }).map(function (f) {
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [f.properties.label_lng, f.properties.label_lat] },
          properties: { count: f.properties.count, abbr: f.properties.abbr }
        };
      })
    };
  }

  function insetNamePoints(fc) {
    return {
      type: 'FeatureCollection',
      features: fc.features.filter(function (f) { return f.properties.inset; }).map(function (f) {
        var lng = f.properties.name_lng != null ? f.properties.name_lng : f.properties.label_lng;
        var lat = f.properties.name_lat != null ? f.properties.name_lat : f.properties.label_lat;
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
          properties: { name: f.properties.name, anchor: f.properties.name_anchor || 'top' }
        };
      })
    };
  }

  function chapterFillExpr(sel) {
    return ['match', ['get', 'has'], 2, sel ? FILL.stateSel : FILL.state, 1, sel ? FILL.citySel : FILL.city, sel ? FILL.noneSel : FILL.none];
  }
  function chapterLineExpr() {
    return ['case', ['>', ['get', 'has'], 0], LINE_HAS, LINE_NONE];
  }
  function regionFillExpr() {
    var expr = ['match', ['get', 'region']];
    regions.forEach(function (r) { expr.push(r.id, safeColor(r.color)); });
    expr.push(FILL.none);
    return expr;
  }

  function setPressed(view) {
    btnNC.setAttribute('aria-pressed', view === 'nc' ? 'true' : 'false');
    btnUS.setAttribute('aria-pressed', view === 'us' ? 'true' : 'false');
  }

  function kmApart(lng1, lat1, lng2, lat2) {
    var dLat = (lat2 - lat1) * 111;
    var dLng = (lng2 - lng1) * 111 * Math.cos((lat1 + lat2) * Math.PI / 360);
    return Math.sqrt(dLat * dLat + dLng * dLng);
  }

  function placesForState(abbr) {
    if (!abbr || !allPlaces) return { type: 'FeatureCollection', features: [] };
    var pins = (chaptersByState[abbr] || []).filter(function (c) {
      return c.scope !== 'state' && typeof c.lat === 'number' && typeof c.lng === 'number';
    });
    var feats = allPlaces.features.filter(function (f) {
      if (f.properties.state !== abbr) return false;
      var name = String(f.properties.name || '').toLowerCase();
      var lng = f.geometry.coordinates[0];
      var lat = f.geometry.coordinates[1];
      for (var i = 0; i < pins.length; i++) {
        var city = String(pins[i].city || '').toLowerCase();
        if (city && (name === city || city.indexOf(name) !== -1 || name.indexOf(city) !== -1)) return false;
        if (kmApart(lng, lat, pins[i].lng, pins[i].lat) < 18) return false;
      }
      return true;
    });
    return { type: 'FeatureCollection', features: feats };
  }

  function setFocusLayers(abbr) {
    if (map.getLayer('nc-counties-line')) {
      map.setLayoutProperty('nc-counties-line', 'visibility', abbr === 'NC' ? 'visible' : 'none');
    }
    if (map.getLayer('us-counties-line')) {
      if (abbr && abbr !== 'NC') {
        map.setFilter('us-counties-line', ['==', ['get', 'state'], abbr]);
        map.setLayoutProperty('us-counties-line', 'visibility', 'visible');
      } else {
        map.setLayoutProperty('us-counties-line', 'visibility', 'none');
      }
    }
    if (map.getSource('places')) {
      map.getSource('places').setData(placesForState(abbr));
    }
    if (map.getLayer('places')) {
      map.setLayoutProperty('places', 'visibility', abbr ? 'visible' : 'none');
    }
    if (map.getLayer('place-labels')) {
      map.setLayoutProperty('place-labels', 'visibility', abbr ? 'visible' : 'none');
    }
  }

  function setPinsFilter(abbr) {
    if (!map.getLayer('pins')) return;
    var f = abbr ? ['==', ['get', 'state'], abbr] : null;
    map.setFilter('pins', f);
    map.setFilter('pins-halo', f);
    if (map.getLayer('pin-labels')) map.setFilter('pin-labels', f);
  }

  function setSelectedState(abbr) {
    if (!map.getLayer('states-selected-fill')) return;
    map.setFilter('states-selected-fill', ['==', ['get', 'abbr'], abbr || '']);
    map.setFilter('states-selected-line', ['==', ['get', 'abbr'], abbr || '']);
  }

  function setOverview(on) {
    if (!map.getSource('states') || !joinedReal) return;
    usingOverview = !!on;
    map.getSource('states').setData(on ? joinedOverview : joinedReal);
    if (map.getSource('count-labels')) {
      map.getSource('count-labels').setData(labelPoints(on ? joinedOverview : joinedReal));
    }
    if (map.getLayer('inset-names')) {
      map.setLayoutProperty('inset-names', 'visibility', on ? 'visible' : 'none');
    }
    if (map.getLayer('count-labels')) {
      map.setLayoutProperty('count-labels', 'visibility', (on && colorMode === 'chapters') ? 'visible' : 'none');
    }
  }

  function boundsOf(p) {
    if (p.view_minx != null) {
      return [[p.view_minx, p.view_miny], [p.view_maxx, p.view_maxy]];
    }
    if (p.abbr === 'AK') return AK_VIEW;
    return [[p.minx, p.miny], [p.maxx, p.maxy]];
  }

  function fitState(abbr, opts) {
    var f = stateByAbbr[abbr];
    if (!f) return;
    map.setMaxBounds(null);
    if (abbr === 'NC') map.setMaxBounds(NC_MAX);
    else if (abbr !== 'AK' && abbr !== 'HI') map.setMaxBounds(US_MAX);
    map.fitBounds(boundsOf(f.properties), {
      padding: 36,
      duration: (opts && opts.duration) || 800,
      maxZoom: abbr === 'HI' ? 7.2 : 7.8,
      essential: true
    });
  }

  function sortChapters(list) {
    return list.slice().sort(function (a, b) {
      var as = (a.scope || 'state') === 'state' ? 0 : 1;
      var bs = (b.scope || 'state') === 'state' ? 0 : 1;
      if (as !== bs) return as - bs;
      return String(a.city || a.name || '').localeCompare(String(b.city || b.name || ''));
    });
  }

  function renderCard(abbr) {
    if (!abbr || !stateByAbbr[abbr]) {
      cardEl.hidden = true;
      cardEl.innerHTML = '';
      return;
    }
    var name = stateByAbbr[abbr].properties.name;
    var list = sortChapters(chaptersByState[abbr] || []);
    var html = '<h3>' + esc(name) + '</h3>';
    if (!list.length) {
      html += '<p class="card-empty">No chapter yet. If you live here, reach out and start one.</p>';
      html += '<div class="card-actions">';
      html += '<a class="btn gold" href="#chapter">Start a chapter</a>';
      html += '<a class="btn" href="mailto:youngpatriotsNC@gmail.com">Email us</a>';
      html += '</div>';
    } else {
      html += '<p class="card-count">' + list.length + ' chapter' + (list.length === 1 ? '' : 's') + '</p><ul class="card-chapters">';
      list.forEach(function (c) {
        var where = (c.scope || 'state') === 'state' ? 'Statewide' : (c.city || '');
        html += '<li>';
        if (where) html += '<span class="card-place">' + esc(where) + '</span>';
        html += '<strong>' + esc(c.name) + '</strong>';
        if (c.x_handle) {
          html += '<a href="' + esc(safeUrl(c.url || ('https://x.com/' + c.x_handle))) + '" rel="noopener">@' + esc(c.x_handle) + ' on X</a>';
        }
        html += '</li>';
      });
      html += '</ul>';
    }
    html += '<button type="button" class="card-back" id="card-back">Entire U.S.</button>';
    cardEl.innerHTML = html;
    cardEl.hidden = false;
    var back = document.getElementById('card-back');
    if (back) back.addEventListener('click', showUS);
  }

  function selectState(abbr, opts) {
    abbr = abbr ? String(abbr).toUpperCase() : null;
    selected = abbr;
    if (!abbr) {
      setOverview(true);
      setSelectedState(null);
      setFocusLayers(null);
      setPinsFilter(null);
      setPressed('us');
      renderCard(null);
      return;
    }
    setOverview(false);
    setSelectedState(abbr);
    setFocusLayers(abbr);
    setPinsFilter(abbr);
    setPressed(abbr === 'NC' ? 'nc' : '');
    renderCard(abbr);
    if (!opts || opts.fit !== false) fitState(abbr, opts);
  }

  function showUS(opts) {
    selected = null;
    setOverview(true);
    setSelectedState(null);
    setFocusLayers(null);
    setPinsFilter(null);
    setPressed('us');
    renderCard(null);
    map.setMaxBounds(null);
    map.setMaxBounds(US_MAX);
    map.fitBounds(US_VIEW, { padding: { top: 16, left: 16, right: 16, bottom: 40 }, duration: (opts && opts.duration) || 900, essential: true });
  }

  function showNC(opts) { selectState('NC', opts); }

  function applyColorMode() {
    if (!map.getLayer('states-fill')) return;
    if (colorMode === 'regions') {
      var fill = regionFillExpr();
      map.setPaintProperty('states-fill', 'fill-color', fill);
      map.setPaintProperty('states-selected-fill', 'fill-color', fill);
      map.setPaintProperty('states-line', 'line-color', '#5a6d7c');
      if (map.getLayer('count-labels')) map.setLayoutProperty('count-labels', 'visibility', 'none');
      if (legendChapters) legendChapters.hidden = true;
      if (legendRegions) legendRegions.hidden = false;
    } else {
      map.setPaintProperty('states-fill', 'fill-color', chapterFillExpr(false));
      map.setPaintProperty('states-selected-fill', 'fill-color', chapterFillExpr(true));
      map.setPaintProperty('states-line', 'line-color', chapterLineExpr());
      if (map.getLayer('count-labels')) map.setLayoutProperty('count-labels', 'visibility', 'visible');
      if (legendChapters) legendChapters.hidden = false;
      if (legendRegions) legendRegions.hidden = true;
    }
    if (btnColorCh) btnColorCh.setAttribute('aria-pressed', colorMode === 'chapters' ? 'true' : 'false');
    if (btnColorReg) btnColorReg.setAttribute('aria-pressed', colorMode === 'regions' ? 'true' : 'false');
  }

  function setColorMode(mode) {
    colorMode = mode === 'regions' ? 'regions' : 'chapters';
    applyColorMode();
    if (colorMode === 'regions' && selected) showUS();
  }

  function renderRegionLegend() {
    if (!legendRegions) return;
    legendRegions.innerHTML = regions.map(function (r) {
      return '<span><i class="swatch" style="background:' + esc(safeColor(r.color)) + ';border-color:#5a6d7c"></i> ' + esc(r.name) + '</span>';
    }).join('');
  }

  function renderNational(nat) {
    if (!nationalEl) return;
    if (!nat || nat.status !== 'active' || !nat.name) {
      nationalEl.hidden = true;
      nationalEl.removeAttribute('href');
      nationalEl.innerHTML = '';
      return;
    }
    nationalEl.href = safeUrl(nat.url || (nat.x_handle ? 'https://x.com/' + nat.x_handle : ''));
    nationalEl.innerHTML = '<span class="map-national-kicker">National</span>' +
      '<strong>' + esc(nat.name) + '</strong>' +
      (nat.x_handle ? '<span class="map-national-handle">@' + esc(nat.x_handle) + ' on X</span>' : '');
    nationalEl.hidden = false;
  }

  function renderNationalSite(nat) {
    if (!nationalSiteEl) return;
    var href = nat && nat.website ? safeUrl(nat.website) : '';
    if (!href || href === '#') {
      nationalSiteEl.hidden = true;
      nationalSiteEl.innerHTML = '';
      return;
    }
    var host = displayHost(href);
    nationalSiteEl.innerHTML =
      '<span class="map-national-site-label">' +
        '<svg class="map-national-site-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
          '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.75"/>' +
          '<ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="currentColor" stroke-width="1.75"/>' +
          '<path d="M3 12h18" fill="none" stroke="currentColor" stroke-width="1.75"/>' +
        '</svg>' +
        'National website' +
      '</span>' +
      '<a href="' + esc(href) + '" target="_blank" rel="noopener">' +
        esc(host) +
        '<svg class="map-national-site-ext" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
          '<path d="M14 5h5v5M19 5l-9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>' +
        '<span class="visually-hidden"> (opens in a new tab)</span>' +
      '</a>';
    nationalSiteEl.hidden = false;
  }

  function setRegionalHighlight(states) {
    if (!map.getLayer('states-regional-fill')) return;
    if (!states || !states.length) {
      map.setFilter('states-regional-fill', ['==', ['get', 'abbr'], '']);
      map.setFilter('states-regional-line', ['==', ['get', 'abbr'], '']);
      return;
    }
    var f = ['in', ['get', 'abbr'], ['literal', states]];
    map.setFilter('states-regional-fill', f);
    map.setFilter('states-regional-line', f);
  }

  function toggleRegional(entry, card) {
    var already = selectedRegional && selectedRegional.x_handle === entry.x_handle;
    if (regionalEl) {
      regionalEl.querySelectorAll('.map-region-card').forEach(function (c) {
        c.setAttribute('aria-pressed', 'false');
      });
    }
    if (already) {
      selectedRegional = null;
      setRegionalHighlight([]);
      return;
    }
    selectedRegional = entry;
    if (card) card.setAttribute('aria-pressed', 'true');
    setRegionalHighlight(entry.states || []);
  }

  function bindRegionalCards() {
    if (!regionalEl) return;
    regionalEl.querySelectorAll('.map-region-card').forEach(function (card) {
      card.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('a')) return;
        toggleRegional(regionalEntries[Number(card.getAttribute('data-idx'))], card);
      });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (e.target.closest && e.target.closest('a')) return;
          toggleRegional(regionalEntries[Number(card.getAttribute('data-idx'))], card);
        }
      });
    });
  }

  function renderRegional(list) {
    if (!regionalEl) return;
    regionalEntries = activeList(list);
    if (!regionalEntries.length) {
      regionalEl.hidden = true;
      regionalEl.innerHTML = '';
      return;
    }
    var featured = regionalEntries.filter(function (r) { return r.featured; });
    var extras = regionalEntries.filter(function (r) { return !r.featured; });
    var canCollapse = featured.length > 0 && extras.length > 0;
    if (!canCollapse) regionalExpanded = true;
    var html = '<h3>Regional chapters</h3><div class="map-region-cards">';
    regionalEntries.forEach(function (r, i) {
      var url = safeUrl(r.url || (r.x_handle ? 'https://x.com/' + r.x_handle : ''));
      var extra = canCollapse && !r.featured;
      html += '<div class="map-region-card' + (extra ? ' is-extra' : '') + '" role="button" tabindex="0" aria-pressed="false" data-idx="' + i + '">';
      html += '<strong>' + esc(r.name) + '</strong>';
      if (r.x_handle) {
        html += '<a href="' + esc(url) + '" rel="noopener">@' + esc(r.x_handle) + ' on X</a>';
      }
      html += '</div>';
    });
    html += '</div>';
    if (canCollapse) {
      html += '<button type="button" class="map-regions-toggle" id="regions-toggle" aria-expanded="' + (regionalExpanded ? 'true' : 'false') + '">' +
        (regionalExpanded ? 'Less' : 'More') + '</button>';
    }
    regionalEl.innerHTML = html;
    regionalEl.hidden = false;
    regionalEl.classList.toggle('is-expanded', regionalExpanded || !canCollapse);
    bindRegionalCards();
    var tog = document.getElementById('regions-toggle');
    if (tog) {
      tog.addEventListener('click', function () {
        regionalExpanded = !regionalExpanded;
        regionalEl.classList.toggle('is-expanded', regionalExpanded);
        tog.setAttribute('aria-expanded', regionalExpanded ? 'true' : 'false');
        tog.textContent = regionalExpanded ? 'Less' : 'More';
      });
    }
  }

  function caption() {
    var nStates = Object.keys(chaptersByState).length;
    if (totalChapters === 0) {
      statusEl.textContent = 'No chapters are listed yet.';
      return;
    }
    statusEl.textContent = totalChapters + ' chapter' + (totalChapters === 1 ? '' : 's') +
      ' in ' + nStates + ' state' + (nStates === 1 ? '' : 's') +
      '. Select a state for details. Chapters in other states will be added as they form.';
  }

  btnNC.addEventListener('click', function () { showNC(); });
  btnUS.addEventListener('click', function () { showUS(); });
  if (btnColorCh) btnColorCh.addEventListener('click', function () { setColorMode('chapters'); });
  if (btnColorReg) btnColorReg.addEventListener('click', function () { setColorMode('regions'); });

  Promise.all([
    fetch('data/yp-chapters.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/geo/us-states.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/geo/us-states-overview.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/geo/nc-counties.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/geo/us-counties.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function () { return null; }),
    fetch('data/geo/us-places.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function () { return null; }),
    new Promise(function (res, rej) { map.once('load', res); map.once('error', rej); })
  ]).then(function (v) {
    var data = v[0];
    var list = data.chapters || [];
    var states = v[1];
    var overview = v[2];
    var counties = v[3];
    var usCounties = v[4];
    allPlaces = v[5];
    regions = data.regions || [];
    chaptersByState = groupChapters(list);
    totalChapters = activeList(list).length;
    states.features.forEach(function (f) { stateByAbbr[f.properties.abbr] = f; });

    joinedReal = decorate(states, chaptersByState);
    joinedOverview = decorate(overview, chaptersByState);

    renderNational(data.national);
    renderNationalSite(data.national);
    renderRegional(data.regional);
    renderRegionLegend();

    map.addSource('states', { type: 'geojson', data: joinedReal });
    map.addSource('nc-counties', { type: 'geojson', data: counties });
    map.addSource('us-counties', { type: 'geojson', data: usCounties || { type: 'FeatureCollection', features: [] } });
    map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addSource('pins', { type: 'geojson', data: pinFeatures(list) });
    map.addSource('count-labels', { type: 'geojson', data: labelPoints(joinedReal) });
    map.addSource('inset-names', { type: 'geojson', data: insetNamePoints(joinedOverview) });

    map.addLayer({
      id: 'states-fill', type: 'fill', source: 'states',
      paint: { 'fill-color': chapterFillExpr(false), 'fill-opacity': 1 }
    });
    map.addLayer({
      id: 'states-hover', type: 'fill', source: 'states',
      filter: ['==', ['get', 'abbr'], ''],
      paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.28 }
    });
    map.addLayer({
      id: 'states-selected-fill', type: 'fill', source: 'states',
      filter: ['==', ['get', 'abbr'], ''],
      paint: { 'fill-color': chapterFillExpr(true), 'fill-opacity': 1 }
    });
    map.addLayer({
      id: 'states-regional-fill', type: 'fill', source: 'states',
      filter: ['==', ['get', 'abbr'], ''],
      paint: { 'fill-color': '#102a43', 'fill-opacity': 0.16 }
    });
    map.addLayer({
      id: 'states-line', type: 'line', source: 'states',
      paint: { 'line-color': chapterLineExpr(), 'line-width': 0.8 }
    });
    map.addLayer({
      id: 'states-selected-line', type: 'line', source: 'states',
      filter: ['==', ['get', 'abbr'], ''],
      paint: { 'line-color': '#102a43', 'line-width': 2.4 }
    });
    map.addLayer({
      id: 'states-regional-line', type: 'line', source: 'states',
      filter: ['==', ['get', 'abbr'], ''],
      paint: { 'line-color': '#102a43', 'line-width': 2.2 }
    });
    map.addLayer({
      id: 'nc-counties-line', type: 'line', source: 'nc-counties',
      layout: { visibility: 'none' },
      paint: { 'line-color': '#5d7a90', 'line-width': 0.6, 'line-opacity': 0.85 }
    });
    map.addLayer({
      id: 'us-counties-line', type: 'line', source: 'us-counties',
      layout: { visibility: 'none' },
      paint: { 'line-color': '#5d7a90', 'line-width': 0.55, 'line-opacity': 0.75 }
    });
    map.addLayer({
      id: 'count-labels', type: 'symbol', source: 'count-labels',
      minzoom: 2,
      maxzoom: 6.2,
      layout: {
        'text-field': ['to-string', ['get', 'count']],
        'text-size': 13,
        'text-font': ['Noto Sans Bold'],
        'text-anchor': 'center',
        'text-allow-overlap': true
      },
      paint: { 'text-color': '#102a43', 'text-halo-color': '#f7ecd2', 'text-halo-width': 1.4 }
    });
    map.addLayer({
      id: 'inset-names', type: 'symbol', source: 'inset-names',
      layout: {
        visibility: 'none',
        'text-field': ['get', 'name'],
        'text-size': 11,
        'text-font': ['Noto Sans Regular'],
        'text-anchor': ['coalesce', ['get', 'anchor'], 'top'],
        'text-offset': ['match', ['get', 'anchor'], 'left', ['literal', [0.4, 0]], ['literal', [0, 0]]],
        'text-allow-overlap': true
      },
      paint: { 'text-color': '#102a43', 'text-halo-color': '#d9e3ea', 'text-halo-width': 1.4 }
    });
    map.addLayer({
      id: 'pins-halo', type: 'circle', source: 'pins',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 8, 6, 14],
        'circle-color': '#b3262e',
        'circle-opacity': 0.18
      }
    });
    map.addLayer({
      id: 'pins', type: 'circle', source: 'pins',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 4, 6, 7],
        'circle-color': '#b3262e',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2
      }
    });
    map.addLayer({
      id: 'places', type: 'circle', source: 'places',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 2.4,
        'circle-color': '#7a8a96',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 0.8
      }
    });
    map.addLayer({
      id: 'place-labels', type: 'symbol', source: 'places',
      layout: {
        visibility: 'none',
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'top-left', 'top-right'],
        'text-radial-offset': 0.7,
        'text-justify': 'auto',
        'text-padding': 2,
        'text-optional': true,
        'text-allow-overlap': false,
        'symbol-sort-key': ['*', ['get', 'pop'], -1]
      },
      paint: {
        'text-color': '#5d6b78',
        'text-halo-color': '#f4f7f9',
        'text-halo-width': 1.3
      }
    });
    map.addLayer({
      id: 'pin-labels', type: 'symbol', source: 'pins',
      layout: {
        'text-field': ['get', 'city'],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 6, 13],
        'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
        'text-radial-offset': 1.15,
        'text-justify': 'auto',
        'text-padding': 4,
        'text-optional': true,
        'text-allow-overlap': false,
        'symbol-sort-key': 0
      },
      paint: {
        'text-color': '#102a43',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1.6
      }
    });

    map.on('mousemove', 'states-fill', function (e) {
      if (!e.features.length) return;
      var abbr = e.features[0].properties.abbr;
      map.getCanvas().style.cursor = 'pointer';
      map.setFilter('states-hover', ['all', ['==', ['get', 'abbr'], abbr], ['!=', ['get', 'abbr'], selected || '']]);
    });
    map.on('mouseleave', 'states-fill', function () {
      map.getCanvas().style.cursor = '';
      map.setFilter('states-hover', ['==', ['get', 'abbr'], '']);
    });
    map.on('click', 'states-fill', function (e) {
      if (!e.features.length) return;
      selectState(e.features[0].properties.abbr);
    });
    map.on('click', 'pins', function (e) {
      if (!e.features.length) return;
      selectState(e.features[0].properties.state);
    });
    map.on('click', 'pin-labels', function (e) {
      if (!e.features.length) return;
      selectState(e.features[0].properties.state);
    });

    caption();
    applyColorMode();
    // Start on a tight North Carolina view with the chapter card open.
    map.setMaxBounds(NC_MAX);
    showNC({ duration: 0 });

    mapEl.yp = { selectState: selectState, showUS: showUS, showNC: showNC, setColorMode: setColorMode };
  }).catch(function () {
    statusEl.textContent = 'The chapter map could not load. You can still reach us at the contact section below.';
  });
})();
