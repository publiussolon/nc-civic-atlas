/* Campaign list for initiatives.html. Reads only the campaigns array from initiatives.json. */
(function () {
  'use strict';

  const STATUS = {
    active: { label: 'Active', order: 0 },
    upcoming: { label: 'Upcoming', order: 1 },
    completed: { label: 'Completed', order: 2 }
  };
  const KIND = {
    house: { layer: 'house', label: 'N.C. House' },
    senate: { layer: 'senate', label: 'N.C. Senate' },
    congress: { layer: 'congress', label: 'U.S. House' },
    'nc house': { layer: 'house', label: 'N.C. House' },
    'nc senate': { layer: 'senate', label: 'N.C. Senate' },
    'u.s. house': { layer: 'congress', label: 'U.S. House' },
    'us house': { layer: 'congress', label: 'U.S. House' }
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const $ = (id) => document.getElementById(id);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
    return e;
  };

  function formatDate(s) {
    if (!s) return null;
    const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(s);
    const month = MONTHS[Number(m[2]) - 1];
    if (!month) return String(s);
    return month + ' ' + Number(m[3]) + ', ' + m[1];
  }
  function dateLine(c) {
    const a = formatDate(c.start), b = formatDate(c.end);
    if (a && b) return a + ' – ' + b;
    if (a) return 'Started ' + a;
    if (b) return 'Through ' + b;
    return null;
  }
  function countyHref(name) {
    return 'index.html#county-' + String(name).toLowerCase().replaceAll(' ', '-');
  }
  function districtLink(d) {
    if (!d || d.id == null || d.id === '') return null;
    const kind = KIND[String(d.kind || '').toLowerCase()];
    if (!kind) return null;
    return {
      href: 'war_map/?layer=' + kind.layer + '&district=' + encodeURIComponent(d.id),
      label: kind.label + ' District ' + d.id
    };
  }
  function normalize(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter((c) => c && typeof c === 'object' && String(c.title || '').trim());
  }

  let all = [], filter = 'all';

  function card(c) {
    const status = STATUS[c.status] || { label: c.status || 'Listed' };
    const dates = dateLine(c);
    const counties = Array.isArray(c.counties) ? c.counties.filter(Boolean) : [];
    const districts = (Array.isArray(c.districts) ? c.districts : []).map(districtLink).filter(Boolean);
    const volunteer = c.volunteer || c.contact;
    return h('article', { class: 'card campaign', 'data-status': c.status || '' },
      h('p', { class: 'campaign-status', text: status.label }),
      h('h3', { text: c.title }),
      dates ? h('p', { class: 'campaign-dates', text: dates }) : null,
      c.summary ? h('p', { text: c.summary }) : null,
      (counties.length || districts.length) ? h('ul', { class: 'campaign-tags' },
        counties.map((name) => h('li', {}, h('a', { href: countyHref(name), text: name + ' County' }))),
        districts.map((d) => h('li', {}, h('a', { href: d.href, text: d.label })))
      ) : null,
      (c.link || volunteer) ? h('p', { class: 'campaign-actions' },
        c.link ? h('a', { class: 'btn gold', href: c.link, text: 'Learn more' }) : null,
        volunteer ? h('a', { class: 'btn', href: volunteer, text: 'Volunteer or contact' }) : null
      ) : null
    );
  }

  function render() {
    const root = $('campaigns');
    if (!all.length) {
      $('filters').hidden = true;
      root.replaceChildren(h('div', { class: 'empty-state' },
        h('p', { text: 'Active campaigns will be listed here soon.' })));
      return;
    }
    const visible = filter === 'all' ? all : all.filter((c) => c.status === filter);
    const groups = {};
    for (const c of visible) {
      const key = STATUS[c.status] ? c.status : 'other';
      (groups[key] ||= []).push(c);
    }
    const order = ['active', 'upcoming', 'completed', 'other'];
    const kids = [];
    if (!visible.length) {
      kids.push(h('p', { class: 'note', text: 'No campaigns in this group.' }));
    } else {
      for (const key of order) {
        const list = groups[key];
        if (!list) continue;
        const label = (STATUS[key] || { label: 'Other' }).label;
        kids.push(h('section', { class: 'campaign-group', 'aria-labelledby': 'g-' + key },
          h('h2', { id: 'g-' + key, text: label }),
          ...list.map(card)));
      }
    }
    root.replaceChildren(...kids);
    $('filters').querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.filter === filter));
    });
  }

  function buildFilters() {
    const used = [...new Set(all.map((c) => c.status).filter((s) => STATUS[s]))];
    if (!used.length) return;
    const bar = $('filters');
    const opts = [{ id: 'all', label: 'All' }, ...used.sort((a, b) => STATUS[a].order - STATUS[b].order).map((s) => ({ id: s, label: STATUS[s].label }))];
    bar.hidden = false;
    bar.replaceChildren(...opts.map((o) => h('button', {
      type: 'button', role: 'tab', 'data-filter': o.id, 'aria-selected': String(o.id === filter),
      onclick: () => { filter = o.id; render(); }, text: o.label
    })));
  }

  fetch('initiatives.json', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw Error('initiatives.json'); return r.json(); })
    .then((data) => {
      all = normalize(data && data.campaigns);
      buildFilters();
      render();
    })
    .catch(() => {
      $('campaigns').replaceChildren(h('p', { class: 'note', text: 'The campaign list could not load. Refresh the page to try again.' }));
    });
})();
