/* Applies window.SITE branding to header, footer, title, and icon. */
(function () {
  const site = window.SITE;
  if (!site) return;
  const base = document.documentElement.getAttribute('data-base') || '';
  const badge = base + site.badge;
  const home = base + site.home;
  const icon = document.querySelector('link[rel="icon"]');
  if (icon) icon.href = badge;
  document.querySelectorAll('[data-site-name]').forEach((el) => { el.textContent = site.name; });
  document.querySelectorAll('[data-site-disclaimer]').forEach((el) => { el.textContent = site.disclaimer; });
  document.querySelectorAll('img[data-site-badge]').forEach((el) => {
    el.src = badge;
    el.alt = 'NC Young Patriots badge';
  });
  document.querySelectorAll('[data-site-brand-label]').forEach((el) => { el.innerHTML = site.nameHtml; });
  if (document.body && document.body.dataset.applyTitle !== 'false') {
    const page = document.body.dataset.pageTitle;
    if (page) document.title = page + ' | ' + site.name;
    else if (!document.title || document.title.indexOf('Pennsylvania') >= 0 || document.title.indexOf('Young Republicans') >= 0) {
      document.title = site.name;
    }
  }


  // Hamburger menu for the shared home-theme header. The War Map has no
  // .nav-toggle, so this is a no-op there.
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    function menuOpen() {
      return toggle.getAttribute('aria-expanded') === 'true';
    }
    function setMenu(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
      nav.hidden = !open;
    }
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      setMenu(!menuOpen());
    });
    document.addEventListener('click', function (e) {
      if (!menuOpen()) return;
      if (nav.contains(e.target) || toggle.contains(e.target)) return;
      setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menuOpen()) {
        setMenu(false);
        toggle.focus();
      }
    });
    nav.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a') : null;
      if (link) setMenu(false);
    });

    function fileName(path) {
      var cleaned = (path || '').split('?')[0].split('#')[0].replace(/\/+$/, '');
      var parts = cleaned.split('/');
      var last = parts[parts.length - 1] || '';
      if (!last || last === 'nc-civic-atlas') return 'index.html';
      if (last === 'war_map') return 'war_map';
      return last;
    }
    function markCurrent() {
      var hereFile = fileName(location.pathname);
      if (hereFile === 'index.html') return;
      var hereHash = (location.hash || '').toLowerCase();
      var best = null;
      var bestScore = 0;
      nav.querySelectorAll('a').forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var url;
        try { url = new URL(href, location.href); } catch (err) { return; }
        if (fileName(url.pathname) !== hereFile) return;
        var aHash = (url.hash || '').toLowerCase();
        var score = 0;
        if (aHash && aHash === hereHash) score = 3;
        else if (!aHash && !hereHash) score = 2;
        else if (!aHash && hereHash) score = 1;
        if (score > bestScore) {
          bestScore = score;
          best = a;
        }
      });
      if (hereFile === 'county-atlas.html' && (!hereHash || hereHash === '#counties' || hereHash === '#county-search')) {
        best = nav.querySelector('a[href="#counties"], a[href$="county-atlas.html#counties"]') || best;
        bestScore = 3;
      }
      if (!best) return;
      var group = best.closest('details');
      if (group && bestScore < 3) {
        var matches = [];
        group.querySelectorAll('a').forEach(function (a) {
          try {
            if (fileName(new URL(a.getAttribute('href') || '', location.href).pathname) === hereFile) matches.push(a);
          } catch (err) {}
        });
        if (matches.length > 1) {
          group.open = true;
          group.classList.add('is-current');
          return;
        }
      }
      best.setAttribute('aria-current', 'page');
      if (group) {
        group.open = true;
        group.classList.add('is-current');
      }
    }
    markCurrent();
  }

})();
