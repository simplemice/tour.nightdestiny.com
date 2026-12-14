(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // mobile menu
  var btn = $('.nav-toggle'), nav = $('#site-nav');
  function menu(open) { btn.setAttribute('aria-expanded', open); document.body.classList.toggle('nav-open', open); }
  btn.addEventListener('click', function () { menu(btn.getAttribute('aria-expanded') !== 'true'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { menu(false); btn.focus(); } });
  document.addEventListener('click', function (e) { if (document.body.classList.contains('nav-open') && !nav.contains(e.target) && !btn.contains(e.target)) menu(false); });

  // gallery: thumbnails swap the main photo (without JS they open the large image)
  $$('.gallery').forEach(function (g) {
    var main = $('.g-main img', g);
    $$('.g-thumb', g).forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        main.srcset = a.getAttribute('data-srcset'); main.src = a.href; main.alt = a.getAttribute('data-alt');
        $$('.g-thumb', g).forEach(function (x) { x.classList.toggle('active', x === a); });
      });
    });
  });

  // home page: show another three yachts and tours on every visit, not the ones just seen
  $$('[data-random]').forEach(function (grid) {
    var cards = $$('.estate-card', grid), key = 'seen-' + grid.getAttribute('data-random'), seen = [];
    if (cards.length <= 3) return;
    try { seen = JSON.parse(sessionStorage.getItem(key)) || []; } catch (e) {}
    var pool = cards.map(function (c, i) { return i; });
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
    pool.sort(function (a, b) { return (seen.indexOf(a) > -1) - (seen.indexOf(b) > -1); });
    var pick = pool.slice(0, 3);
    cards.forEach(function (c, i) { c.hidden = pick.indexOf(i) < 0; });
    pick.forEach(function (i) { grid.appendChild(cards[i]); });
    try { sessionStorage.setItem(key, JSON.stringify(pick)); } catch (e) {}
  });
  var flt = $('[data-filters]');
  if (flt) {
    var grid = $('.grid'), pager = $('[data-pages]'), selects = $$('[data-filter]', flt);
    var own = $$('.estate-card', grid), cards = own, all = null;
    // with several pages, load the other pages' cards the first time a filter is used
    var loadAll = function () {
      if (all || !pager) return Promise.resolve();
      all = Promise.all(pager.getAttribute('data-pages').split(' ').map(function (u) {
        if (u === location.pathname) return Promise.resolve(own);
        return fetch(u).then(function (r) { return r.text(); }).then(function (h) { return $$('.grid .estate-card', new DOMParser().parseFromString(h, 'text/html')); });
      })).then(function (lists) { cards = [].concat.apply([], lists); });
      return all;
    };
    var apply = function () {
      var active = selects.some(function (s) { return s.value; });
      if (pager) {
        pager.hidden = active;
        var list = active ? cards : own;
        grid.textContent = '';
        list.forEach(function (c) { c.hidden = false; grid.appendChild(c); });
      }
      var shown = 0;
      (active ? cards : own).forEach(function (c) {
        var ok = selects.every(function (s) {
          if (!s.value) return true;
          var key = s.getAttribute('data-filter'), v = c.getAttribute('data-' + key) || '';
          if (key === 'guests') return Number(v) >= Number(s.value);
          if (key === 'category') return v === s.value;
          return v.split(' ').indexOf(s.value) > -1;
        });
        c.hidden = !ok; if (ok) shown++;
      });
      $('[data-count]', flt).textContent = shown + ' / ' + (pager ? pager.getAttribute('data-total') : own.length);
      $('[data-none]').hidden = shown > 0;
    };
    flt.hidden = false;
    flt.addEventListener('change', function () { loadAll().then(apply); });
    flt.addEventListener('reset', function () { setTimeout(apply); });
    apply();
  }
  var L = JSON.parse($('#i18n').textContent);

  // request pop-up
  var dlg = $('.request-dialog');
  if (dlg && dlg.showModal) {
    var pick = function (name) { var sel = $('select[name=experience]', dlg); $$('option', sel).forEach(function (o) { if (o.text === name) sel.value = o.value; }); };
    var openDlg = function () { if (!dlg.open) dlg.showModal(); };
    document.addEventListener('click', function (e) { var a = e.target.closest('[data-request]'); if (!a) return; e.preventDefault(); pick(a.getAttribute('data-request')); openDlg(); });
    $('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    if (/[?&]request=1/.test(location.search)) openDlg();
  }

  // booking enquiry: builds a WhatsApp or email message from the form. Nothing is sent or stored by this website.
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  $$('.enquiry-form').forEach(function (form) {
    var f = form.elements, done = $('.enquiry-done', form);
    f.date.min = f.altdate.min = ymd(new Date());
    function total() { f.guests.value = (parseInt(f.adults.value, 10) || 0) + (parseInt(f.children.value, 10) || 0); }
    form.addEventListener('input', total); total();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      total();
      var text = L.intro + '\n' + Object.keys(L.rows).map(function (k) { var v = String(f[k].value).trim(); return v ? L.rows[k] + ': ' + v : ''; }).filter(Boolean).join('\n') + '\n' + L.page + ': ' + location.href.split(/[?#]/)[0];
      $('textarea', done).value = text; done.hidden = false;
      window.open('https://wa.me/' + form.getAttribute('data-wa') + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
    $('[data-copy]', form).addEventListener('click', function () {
      var t = $('textarea', done), b = this;
      t.select();
      (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).catch(function () { document.execCommand('copy'); }).then(function () { b.textContent = L.copied; });
    });
  });

  // indicative USD under THB prices; THB stays the price. Same providers as estate.nightdestiny.com.
  var els = $$('[data-thb]');
  if (!els.length) return;
  var KEY = 'fx:usd-thb:v1';
  function valid(r) { return typeof r === 'number' && r >= 5 && r <= 200; }
  function paint(rate) {
    els.forEach(function (el) {
      var usd = Number(el.getAttribute('data-thb')) / rate, step = usd >= 10000 ? 100 : 10;
      el.textContent = L.usd.replace('{n}', (Math.round(usd / step) * step).toLocaleString(document.documentElement.lang)) + (el.getAttribute('data-suffix') || '');
    });
  }
  var cache = null;
  try { cache = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage blocked */ }
  var age = cache && valid(cache.rate) ? Date.now() - cache.fetchedAt : Infinity;
  if (age < 72 * 3600e3) paint(cache.rate);
  if (age < 6 * 3600e3) return;
  function get(url, pick) { return fetch(url, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { var v = pick(j); if (!valid(v)) throw 0; return v; }); }
  get('https://api.frankfurter.dev/v2/rate/USD/THB', function (j) { return j.rate; })
    .catch(function () { return get('https://open.er-api.com/v6/latest/USD', function (j) { return j.rates && j.rates.THB; }); })
    .then(function (rate) { paint(rate); try { localStorage.setItem(KEY, JSON.stringify({ rate: rate, fetchedAt: Date.now() })); } catch (e) { /* ignore */ } })
    .catch(function () { /* THB only */ });
})();
