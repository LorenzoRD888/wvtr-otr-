// ====================================================================
// mascot.js — "Drop", the weekly report on the home page
//
// Drop is the face of the weekly film-discovery agent. The card reads the
// agent's own log (data/candidates/LOG.md) and reports the latest run:
// films added, values checked, datasheets still waiting. Drop bobs gently,
// blinks, winks now and then, and sometimes dozes off until the next run.
// No animation with prefers-reduced-motion.
// ====================================================================
var Mascot = (function () {
  'use strict';

  var LOG_URL = 'data/candidates/LOG.md';
  var cache = null;           // parsed report, fetched once per page load
  var timers = [];

  var SVG =
    '<svg class="drop-svg" viewBox="0 0 120 120" role="img" aria-label="Drop, the water droplet that looks for new barrier films">' +
      '<defs><linearGradient id="dropGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>' +
      '<ellipse class="drop-shadow" cx="58" cy="111" rx="28" ry="4.5" fill="#0f172a" opacity=".08"/>' +
      '<g class="drop-body">' +
        '<path d="M58 10 C58 10 24 52 24 74 a34 34 0 0 0 68 0 C92 52 58 10 58 10Z" fill="url(#dropGrad)"/>' +
        '<path d="M42 50 q-8 14 -8 24" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/>' +
        '<g class="drop-eyes">' +
          '<g class="drop-eye drop-eye-l"><circle cx="48" cy="72" r="7" fill="#fff"/><circle class="drop-pupil" cx="49.5" cy="73" r="3.6" fill="#0f172a"/></g>' +
          '<g class="drop-eye drop-eye-r"><circle cx="68" cy="72" r="7" fill="#fff"/><circle class="drop-pupil" cx="69.5" cy="73" r="3.6" fill="#0f172a"/></g>' +
        '</g>' +
        '<g class="drop-lids"><path d="M41.5 73 q6.5 5 13 0" /><path d="M61.5 73 q6.5 5 13 0" /></g>' +
        '<path class="drop-mouth" d="M51 86 q7 6 14 0" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
        '<ellipse class="drop-mouth-sleep" cx="58" cy="88" rx="3" ry="2.2" fill="#0f172a"/>' +
        '<g class="drop-lens"><circle cx="96" cy="58" r="13" fill="#eff6ff" stroke="#0f172a" stroke-width="4"/><path d="M90 52 q4 -3 8 0" stroke="#93c5fd" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M86 68 L76 80" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/></g>' +
      '</g>' +
      '<g class="drop-zzz" aria-hidden="true" fill="#64748b" font-family="-apple-system,BlinkMacSystemFont,sans-serif" font-weight="700">' +
        '<text x="80" y="34" font-size="11">z</text><text x="89" y="24" font-size="14">z</text><text x="100" y="12" font-size="17">z</text>' +
      '</g>' +
    '</svg>';

  // ── log parsing ──────────────────────────────────────────────────
  function parse(md) {
    var rows = [];
    md.split('\n').forEach(function (line) {
      var m = line.match(/^\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*$/);
      if (m) rows.push({ date: m[1], result: m[2], film: m[3], details: m[4] });
    });
    if (!rows.length) return null;
    var last = rows[rows.length - 1].date;
    var day = rows.filter(function (r) { return r.date === last; });
    var added = [], waiting = {}, rejected = {}, values = 0;
    day.forEach(function (r) {
      var name = r.film.replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*$/, '');   // drop "(Manufacturer)", even with nested brackets
      if (/added/i.test(r.result)) {
        added.push(name);
        var v = r.details.match(/(\d+)\s+values?\s+checked/i); if (v) values += +v[1];
      } else if (/retry/i.test(r.result)) waiting[name] = 1;
      else if (/rejected/i.test(r.result)) rejected[name] = 1;
    });
    added.forEach(function (n) { delete waiting[n]; delete rejected[n]; });
    return { date: last, added: added, values: values,
             waiting: Object.keys(waiting).length, rejected: Object.keys(rejected).length };
  }

  function load() {
    if (cache) return Promise.resolve(cache);
    return fetch(LOG_URL, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) { cache = parse(t); return cache; });
  }

  // ── text ─────────────────────────────────────────────────────────
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function longDate(d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function nextRun() {                       // the search runs on Thursday night (Italian time)
    var d = new Date(); d.setHours(12, 0, 0, 0);
    var add = (4 - d.getDay() + 7) % 7; if (add === 0 && new Date().getHours() >= 3) add = 7;
    d.setDate(d.getDate() + add); return longDate(d) + ', at night';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function bubble(r) {
    var found = r.added.length + r.waiting + r.rejected;
    var s = '';
    if (!found) return '<strong>No new datasheets this week.</strong> I keep looking every Thursday night.';
    s += '<strong>I found ' + plural(found, 'new datasheet', 'new datasheets') + ' this week.</strong> ';
    if (r.added.length) s += plural(r.added.length, 'film is', 'films are') + ' now in the database, with ' + plural(r.values, 'value', 'values') + ' checked one by one against the manufacturer’s PDF. ';
    if (r.rejected) s += r.rejected + (r.rejected === 1 ? ' did not pass the check, so it stays out. ' : ' did not pass the check, so they stay out. ');
    if (r.waiting) s += r.waiting + (r.waiting === 1 ? ' is waiting: I could not download its datasheet yet.' : ' are waiting: I could not download their datasheets yet.');
    return s;
  }

  // ── markup ───────────────────────────────────────────────────────
  function widget() {
    return '<section class="mw" id="mascot-card" aria-label="Weekly report: new films in the database">' +
      '<div class="mw-figure"><div class="drop">' + SVG + '</div><div class="mw-name">Drop</div></div>' +
      '<div class="mw-body">' +
        '<div class="mw-kicker">Weekly report</div>' +
        '<div class="mw-bubble" id="mascot-text">Checking what I found this week…</div>' +
        '<div class="mw-chips" id="mascot-chips"></div>' +
        '<div class="mw-foot"><span>Next search: ' + nextRun() + '</span><a href="#/materials" onclick="if(typeof goTo===\'function\'){goTo(\'materials\');return false;}">See all materials →</a></div>' +
      '</div>' +
    '</section>';
  }

  function fill() {
    var card = document.getElementById('mascot-card'); if (!card) return;
    animate(card.querySelector('.drop'));
    load().then(function (r) {
      if (!r || !document.getElementById('mascot-card')) return;
      var d = new Date(r.date + 'T12:00:00');
      card.querySelector('.mw-kicker').textContent = 'Weekly report · ' + longDate(d);
      document.getElementById('mascot-text').innerHTML = bubble(r);
      document.getElementById('mascot-chips').innerHTML = r.added.map(function (n) {
        return '<a class="mw-chip" href="#/materials?q=' + encodeURIComponent(n) + '" data-name="' + esc(n) + '" onclick="if(typeof openMaterialByName===\'function\'){openMaterialByName(this.getAttribute(\'data-name\'));return false;}" title="Open ' + esc(n) + ' in the database">' + esc(n) + '</a>';
      }).join('');
    }).catch(function () {
      var t = document.getElementById('mascot-text');
      if (t) t.innerHTML = '<strong>I look for new barrier films every Thursday night</strong> and add them only after checking each value against the manufacturer’s datasheet.';
    });
  }

  // ── life: blink, wink, doze ──────────────────────────────────────
  function animate(el) {
    timers.forEach(clearTimeout); timers = [];
    if (!el) return;
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    el.classList.add('alive');
    function later(fn, ms) { timers.push(setTimeout(function () { if (el.isConnected) fn(); }, ms)); }
    function play(cls, ms, then) { el.classList.add(cls); later(function () { el.classList.remove(cls); if (then) then(); }, ms); }
    var n = 0;
    function next() {
      if (!el.isConnected) return;
      n++;
      var r = Math.random();
      if (n % 6 === 0) {                         // dozes off for a while, then wakes up
        later(function () { play('sleep', 7000, function () { play('wake', 700, next); }); }, 1500);
      } else if (r < 0.3) {
        later(function () { play('wink', 650, next); }, 2500 + Math.random() * 2500);
      } else {
        later(function () { play('blink', 220, next); }, 2200 + Math.random() * 3000);
      }
    }
    next();
    el.addEventListener('mouseenter', function () { if (!el.classList.contains('sleep')) { el.classList.remove('blink'); play('wink', 650); } });
    el.addEventListener('click', function () { if (el.classList.contains('sleep')) { el.classList.remove('sleep'); play('wake', 700); } });
  }

  return { widget: widget, fill: fill, _parse: parse };
})();
