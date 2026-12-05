/* Renders get_involved and campaigns from initiatives.json onto initiatives.html. */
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

  function todayISO() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now);
    const g = (t) => parts.find((p) => p.type === t).value;
    return g('year') + '-' + g('month') + '-' + g('day');
  }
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
    return 'county-atlas.html#county-' + String(name).toLowerCase().replaceAll(' ', '-');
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
  function effectiveStatus(c) {
    const raw = String(c.status || '').toLowerCase();
    const end = String(c.end || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end < todayISO()) return 'completed';
    return STATUS[raw] ? raw : raw || 'active';
  }
  function normalizeCampaigns(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter((c) => c && typeof c === 'object' && String(c.title || '').trim());
  }

  let all = [], filter = 'all';

  function card(c) {
    const statusKey = effectiveStatus(c);
    const status = STATUS[statusKey] || { label: statusKey || 'Listed' };
    const dates = dateLine(c);
    const counties = Array.isArray(c.counties) ? c.counties.filter(Boolean) : [];
    const districts = (Array.isArray(c.districts) ? c.districts : []).map(districtLink).filter(Boolean);
    const volunteer = c.volunteer || c.contact;
    const actions = Array.isArray(c.actions) ? c.actions.filter((a) => a && a.href && a.label) : [];
    return h('article', { class: 'card campaign', 'data-status': statusKey },
      h('p', { class: 'campaign-status', text: status.label }),
      h('h3', { text: c.title }),
      dates ? h('p', { class: 'campaign-dates', text: dates }) : null,
      c.summary ? h('p', { text: c.summary }) : null,
      c.cta ? h('p', { class: 'campaign-cta', text: c.cta }) : null,
      (counties.length || districts.length) ? h('ul', { class: 'campaign-tags' },
        counties.map((name) => h('li', {}, h('a', { href: countyHref(name), text: name + ' County' }))),
        districts.map((d) => h('li', {}, h('a', { href: d.href, text: d.label })))
      ) : null,
      (c.link || volunteer || actions.length) ? h('p', { class: 'campaign-actions' },
        c.link ? h('a', { class: 'btn gold', href: c.link, text: c.link_label || 'Learn more' }) : null,
        volunteer ? h('a', { class: 'btn', href: volunteer, text: 'Volunteer or contact' }) : null,
        actions.map((a) => h('a', { class: 'btn', href: a.href, text: a.label }))
      ) : null
    );
  }

  function involvedCard(c) {
    return h('article', { class: 'card involved' },
      h('h3', { text: c.title }),
      c.summary ? h('p', { text: c.summary }) : null,
      c.link ? h('p', { class: 'campaign-actions' },
        h('a', { class: 'btn gold', href: c.link, text: c.link_label || 'Visit the official site' })
      ) : null
    );
  }

  function renderInvolved(items) {
    const root = $('get-involved-list');
    if (!root) return;
    const list = (Array.isArray(items) ? items : []).filter((c) => c && String(c.title || '').trim());
    if (!list.length) {
      root.replaceChildren(h('p', { class: 'note', text: 'Ways to get involved will be listed here soon.' }));
      return;
    }
    root.replaceChildren(h('div', { class: 'involved-grid' }, list.map(involvedCard)));
  }

  function render() {
    const root = $('campaigns');
    if (!all.length) {
      $('filters').hidden = true;
      root.replaceChildren(h('div', { class: 'empty-state' },
        h('p', { text: 'Active campaigns will be listed here soon.' })));
      return;
    }
    const visible = filter === 'all' ? all : all.filter((c) => effectiveStatus(c) === filter);
    const groups = {};
    for (const c of visible) {
      const key = STATUS[effectiveStatus(c)] ? effectiveStatus(c) : 'other';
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
        const hideHeading = filter !== 'all' && visible.length && Object.keys(groups).length === 1;
        kids.push(h('div', { class: 'campaign-group', 'aria-label': label },
          hideHeading ? null : h('h3', { class: 'campaign-group-title', text: label }),
          ...list.map(card)));
      }
    }
    root.replaceChildren(...kids);
    $('filters').querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.filter === filter));
    });
  }

  function buildFilters() {
    const used = [...new Set(all.map(effectiveStatus).filter((s) => STATUS[s]))];
    if (used.length < 2) return;
    const bar = $('filters');
    const opts = [{ id: 'all', label: 'All' }, ...used.sort((a, b) => STATUS[a].order - STATUS[b].order).map((s) => ({ id: s, label: STATUS[s].label }))];
    bar.hidden = false;
    bar.replaceChildren(...opts.map((o) => h('button', {
      type: 'button', role: 'tab', 'data-filter': o.id, 'aria-selected': String(o.id === filter),
      onclick: () => { filter = o.id; render(); }, text: o.label
    })));
  }

  function jumpToHash() {
    const id = (location.hash || '').replace(/^#/, '');
    if (!id) return;
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'start' });
  }

  fetch('initiatives.json', { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw Error('initiatives.json'); return r.json(); })
    .then((data) => {
      renderInvolved(data && data.get_involved);
      all = normalizeCampaigns(data && data.campaigns);
      buildFilters();
      render();
      jumpToHash();
    })
    .catch(() => {
      const involved = $('get-involved-list');
      if (involved) involved.replaceChildren(h('p', { class: 'note', text: 'This list could not load. Refresh the page to try again.' }));
      $('campaigns').replaceChildren(h('p', { class: 'note', text: 'The campaign list could not load. Refresh the page to try again.' }));
    });

  window.addEventListener('hashchange', jumpToHash);
})();
