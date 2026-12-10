// ====================================================================
// guides/anim.js — explanatory animations in the guides
//
// Markup:  <figure class="g-anim" data-anim="series">
//            <canvas></canvas>
//            <figcaption><span class="g-anim-step"></span> Caption…</figcaption>
//          </figure>
// Each animation runs only while visible, pauses when the tab is hidden,
// and shows one still, complete frame with prefers-reduced-motion.
// ====================================================================
(function () {
  'use strict';

  var reduced = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var C = {
    text: '#0f172a', muted: '#64748b', grid: '#e2e8f0', primary: '#2563eb',
    humid: 'rgba(56,189,248,0.10)', dry: 'rgba(248,250,252,0.9)',
    pet: ['#e7f0f7', '#c9dceb'], pe: ['#d7e6df', '#a9c7b8'], evoh: ['#9fbfdc', '#6f9cc6'],
    O: '#c2574f', H: '#f1f5f9', O2: '#3b82f6'
  };
  var FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';

  // ── helpers ──────────────────────────────────────────────────────
  function fract(x) { return x - Math.floor(x); }
  function hash(n) { return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  // Simple balls: water vapour in blue, oxygen in red.
  function ball(ctx, x, y, r, a, c0, c1) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha = a;
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.restore();
  }
  function water(ctx, x, y, r, a) { ball(ctx, x, y, r * 0.95, a, '#7dd3fc', '#0284c7'); }
  function oxygen(ctx, x, y, r, a) { ball(ctx, x, y, r * 0.95, a, '#fca5a5', '#dc2626'); }
  function layer(ctx, x, y, w, h, col, alpha) {
    if (alpha <= 0.01 || w <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha;
    var g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(71,105,140,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.restore();
  }
  function label(ctx, s, x, y, opt) {
    opt = opt || {};
    ctx.save(); ctx.font = (opt.weight || 500) + ' ' + (opt.size || 12) + 'px ' + FONT;
    ctx.fillStyle = opt.color || C.muted; ctx.textAlign = opt.align || 'center'; ctx.textBaseline = opt.base || 'middle';
    ctx.globalAlpha = opt.alpha == null ? 1 : opt.alpha; ctx.fillText(s, x, y); ctx.restore();
  }
  function sides(ctx, w, top, bottom, xl, xr, left, right) {
    ctx.fillStyle = C.humid; ctx.fillRect(0, top, xl, bottom - top);
    ctx.fillStyle = C.dry; ctx.fillRect(xr, top, w - xr, bottom - top);
    label(ctx, left, xl / 2, top + 14); label(ctx, right, xr + (w - xr) / 2, top + 14);
  }

  // A stream of molecules from the left towards a film [xl, xr]: each one
  // passes with probability p(t0) (t0 = when it set off), otherwise it stops
  // at the film face and drifts back. Deterministic in t, so it loops cleanly.
  function stream(ctx, o) {
    var L = o.cycle || 4.2;
    for (var i = 0; i < o.n; i++) {
      var off = hash(i * 3.17 + 1), q = fract(o.t / L + off), k = Math.floor(o.t / L + off);
      var tc = o.t - (q - 0.42) * L;            // when this molecule reaches the film
      var pass = hash(i * 7.3 + k * 13.1) < o.p(tc);
      var y = o.top + 26 + hash(i * 5.9 + k * 2.3) * (o.bottom - o.top - 40) + Math.sin(o.t * 1.3 + i) * 3;
      var x, a = Math.min(1, q * 10);
      var face = o.xl - o.r - 1;
      if (q < 0.42) x = mix(o.r, face, q / 0.42);
      else if (pass) {
        if (q < 0.7) x = mix(face, o.xr + o.r + 2, (q - 0.42) / 0.28);
        else x = mix(o.xr + o.r + 2, o.w + o.r, (q - 0.7) / 0.3);
        a *= Math.min(1, (1 - q) * 8);
      } else {
        if (q < 0.62) x = face - Math.abs(Math.sin(o.t * 4 + i)) * 2;
        else x = mix(face, face - 70, (q - 0.62) / 0.38);
        a *= q < 0.62 ? 1 : 1 - (q - 0.62) / 0.38;
      }
      o.draw(ctx, x, y, o.r, Math.max(0, a), i + 1, o.t);
    }
  }

  // ── 1. Series resistances (multilayer guide) ─────────────────────
  // PET 12 µm: WVTR 40 → R 0.025; LDPE 50 µm (8 at 25 µm): WVTR 4 → R 0.25;
  // laminate R 0.275 → WVTR 3.6 g/m²·day.
  var SERIES = {
    period: 18,
    steps: ['PET 12 µm alone: WVTR 40', 'LDPE 50 µm alone: WVTR 4', 'Laminate: resistances add, WVTR 3.6'],
    draw: function (ctx, w, h, t, still) {
      var ph = still ? 2.9 : (t % this.period) / 6;          // 0..3
      var stage = Math.min(2, Math.floor(ph));
      var fadeIn = ease((ph - stage) / 0.12);
      var showPet = stage === 0 ? 1 : stage === 1 ? 1 - fadeIn : fadeIn;
      var showPe = stage === 0 ? 0 : 1;
      if (stage === 1) showPe = fadeIn;
      var chartH = 96, top = 6, bottom = h - chartH - 8;
      var px = 1.1 * Math.min(1, w / 640);                     // px per µm
      var petW = 12 * px * 1.6, peW = 50 * px * 1.6;
      var xl = w * 0.46, xPet = xl, xPe = xl + (showPet > 0.5 || stage === 2 ? petW : 0);
      if (stage === 1) xPe = xl;
      var xr = stage === 0 ? xl + petW : stage === 1 ? xl + peW : xl + petW + peW;
      sides(ctx, w, top, bottom, xl, xr, 'Humid side', 'Dry side');
      layer(ctx, xPet, top, petW, bottom - top, C.pet, stage === 1 ? 1 - fadeIn : showPet);
      layer(ctx, xPe, top, peW, bottom - top, C.pe, showPe);
      if (stage !== 1 || fadeIn < 0.5) label(ctx, 'PET', xPet + petW / 2, bottom + 10, { size: 11, alpha: stage === 1 ? 1 - fadeIn : 1 });
      if (stage > 0) label(ctx, 'LDPE', xPe + peW / 2, bottom + 10, { size: 11, alpha: showPe });
      var TR = [40, 4, 3.6], self = this;
      stream(ctx, { t: t, n: 34, w: w, top: top, bottom: bottom, xl: xl, xr: xr, r: 5.5, draw: water,
        p: function (t0) { var P = self.period, s = still ? 2 : Math.min(2, Math.floor((((t0 % P) + P) % P) / 6)); return clamp(TR[s] / 44, 0, 1) * 0.95 + 0.02; } });

      // resistance bars
      var by = h - chartH + 30, bw = w - 40, max = 0.3, x0 = 20;
      label(ctx, 'Resistance R = 1/WVTR (m²·day/g)', x0, by - 6, { align: 'left', size: 11 });
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(x0, by + 6, bw, 18);
      var rPet = stage === 1 ? 0 : 0.025, rPe = stage === 0 ? 0 : 0.25;
      var gw = ease((ph - stage) / 0.5);
      var wPet = rPet / max * bw, wPe = rPe / max * bw * (stage === 0 ? 0 : gw);
      ctx.fillStyle = C.pet[1]; ctx.fillRect(x0, by + 6, wPet, 18);
      ctx.fillStyle = C.pe[1]; ctx.fillRect(x0 + wPet, by + 6, wPe, 18);
      var R = rPet + rPe * (stage === 0 ? 0 : gw);
      label(ctx, (stage === 0 ? 'R = 0.025' : stage === 1 ? 'R = 0.250' : '0.025 + 0.250 = 0.275'), x0, by + 40, { align: 'left', size: 12, color: C.text, weight: 600 });
      label(ctx, 'WVTR = 1/R = ' + (1 / Math.max(R, 0.001)).toFixed(1) + ' g/m²·day', x0 + bw, by + 40, { align: 'right', size: 12, color: C.primary, weight: 700 });
      return stage;
    }
  };

  // ── 2. Arrhenius (temperature guide) ─────────────────────────────
  var ARR = {
    period: 14, Ea: 40000,
    steps: ['Colder: fewer molecules get through', 'Warmer: the film transmits more', 'The rise follows an exponential curve'],
    f: function (T) { return Math.exp(-this.Ea / 8.314 * (1 / (T + 273.15) - 1 / 296.15)); },
    draw: function (ctx, w, h, t, still) {
      var self = this, u = still ? 1 : 0.5 - 0.5 * Math.cos(2 * Math.PI * t / this.period);
      var T = mix(5, 40, u), F = this.f(T);
      var split = w < 560 ? w : w * 0.5, top = 6, bottom = w < 560 ? h * 0.52 : h - 8;
      var xl = split * 0.5 - 12, xr = xl + 24;
      sides(ctx, split, top, bottom, xl, xr, 'Humid side', 'Dry side');
      layer(ctx, xl, top, 24, bottom - top, C.pet, 1);
      stream(ctx, { t: t, n: 30, w: split, top: top, bottom: bottom, xl: xl, xr: xr, r: 5, draw: water, cycle: 3.6,
        p: function (t0) { var uu = still ? 1 : 0.5 - 0.5 * Math.cos(2 * Math.PI * t0 / self.period); return clamp(self.f(mix(5, 40, uu)) / 2.6, 0.05, 0.95); } });
      // thermometer
      var tx = 18, ty0 = bottom - 16, ty1 = top + 34;
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(tx - 3, ty1, 6, ty0 - ty1);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(tx - 3, mix(ty0, ty1, (T - 0) / 45), 6, ty0 - mix(ty0, ty1, (T - 0) / 45));
      ctx.beginPath(); ctx.arc(tx, ty0 + 5, 7, 0, 7); ctx.fill();
      label(ctx, T.toFixed(0) + ' °C', tx + 13, ty0 + 5, { align: 'left', color: C.text, weight: 700, size: 13 });
      // chart
      var cx0, cy0, cw, ch;
      if (w < 560) { cx0 = 44; cy0 = h - 18; cw = w - 64; ch = h - bottom - 46; }
      else { cx0 = split + 46; cy0 = h - 30; cw = w - split - 66; ch = h - 70; }
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx0, cy0 - ch); ctx.lineTo(cx0, cy0); ctx.lineTo(cx0 + cw, cy0); ctx.stroke();
      var X = function (T) { return cx0 + (T - 0) / 45 * cw; }, Y = function (f) { return cy0 - f / 2.8 * ch; };
      [0, 1, 2].forEach(function (f) { label(ctx, '×' + f, cx0 - 8, Y(f), { align: 'right', size: 10 }); });
      [0, 23, 38].forEach(function (T) { label(ctx, T + '°', X(T), cy0 + 12, { size: 10 }); });
      ctx.setLineDash([3, 3]); ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(cx0, Y(1)); ctx.lineTo(X(23), Y(1)); ctx.lineTo(X(23), cy0); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = C.primary; ctx.lineWidth = 2; ctx.beginPath();
      for (var T2 = 0; T2 <= 45; T2 += 1) { var yy = Y(this.f(T2)); T2 ? ctx.lineTo(X(T2), yy) : ctx.moveTo(X(T2), yy); }
      ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(X(T), Y(F), 5, 0, 7); ctx.fill();
      label(ctx, 'WVTR vs 23 °C: ×' + F.toFixed(2), cx0 + cw, cy0 - ch - 2, { align: 'right', color: C.primary, weight: 700, size: 12 });
      label(ctx, 'Ea = 40 kJ/mol', cx0 + 4, cy0 - ch - 2, { align: 'left', size: 11 });
      return u < 0.35 ? 0 : u < 0.8 ? 1 : 2;
    }
  };

  // ── 3. EVOH and humidity ─────────────────────────────────────────
  // Relative OTR: flat when dry, rising steeply above ~60 % RH, about ×10 at
  // 95 % RH (order of magnitude described in the guide text).
  var EVOH = {
    period: 16,
    steps: ['Dry EVOH: tightly packed chains block oxygen', 'Water enters the layer and loosens the chains', 'Above about 75 % RH the oxygen barrier drops quickly'],
    f: function (rh) { return 1 + 9 * Math.pow(Math.max(0, (rh - 55) / 40), 2.2); },
    draw: function (ctx, w, h, t, still) {
      var self = this, u = still ? 0.92 : clamp(0.5 - 0.5 * Math.cos(2 * Math.PI * t / this.period), 0, 1);
      var RH = mix(0, 95, u), F = this.f(RH);
      var split = w < 560 ? w : w * 0.5, top = 6, bottom = w < 560 ? h * 0.52 : h - 8;
      var lw = 40 + RH / 95 * 8, xl = split * 0.5 - lw / 2, xr = xl + lw;
      sides(ctx, split, top, bottom, xl, xr, 'O₂ side', 'Product side');
      layer(ctx, xl, top, lw, bottom - top, C.evoh, 1);
      // chains: wavy lines whose spacing and wobble grow with humidity
      ctx.save(); ctx.beginPath(); ctx.rect(xl, top, lw, bottom - top); ctx.clip();
      var gap = 7 + RH / 95 * 6;
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2;
      for (var y = top + 6; y < bottom; y += gap) {
        ctx.beginPath();
        for (var x = xl; x <= xr; x += 3) { var yy = y + Math.sin(x * 0.4 + y + t * (0.5 + RH / 60)) * (0.6 + RH / 95 * 2.4); x === xl ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
        ctx.stroke();
      }
      var nW = Math.round(RH / 95 * 14);
      for (var i = 0; i < nW; i++) {
        ctx.fillStyle = 'rgba(56,189,248,.9)';
        ctx.beginPath(); ctx.arc(xl + 5 + hash(i * 3.3) * (lw - 10), top + 10 + hash(i * 7.7) * (bottom - top - 20) + Math.sin(t + i) * 2, 2.2, 0, 7); ctx.fill();
      }
      ctx.restore();
      label(ctx, 'EVOH', xl + lw / 2, bottom - 10, { size: 11, color: '#fff', weight: 600 });
      stream(ctx, { t: t, n: 30, w: split, top: top, bottom: bottom, xl: xl, xr: xr, r: 5, draw: oxygen, cycle: 3.8,
        p: function (t0) { var uu = still ? 0.92 : 0.5 - 0.5 * Math.cos(2 * Math.PI * t0 / self.period); return clamp(self.f(mix(0, 95, uu)) / 11, 0.04, 0.92); } });
      label(ctx, RH.toFixed(0) + ' % RH', 12, bottom - 14, { align: 'left', color: C.text, weight: 700, size: 13 });
      // chart
      var cx0, cy0, cw, ch;
      if (w < 560) { cx0 = 44; cy0 = h - 18; cw = w - 64; ch = h - bottom - 46; }
      else { cx0 = split + 46; cy0 = h - 30; cw = w - split - 66; ch = h - 70; }
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx0, cy0 - ch); ctx.lineTo(cx0, cy0); ctx.lineTo(cx0 + cw, cy0); ctx.stroke();
      var X = function (r) { return cx0 + r / 100 * cw; }, Y = function (f) { return cy0 - f / 11 * ch; };
      [1, 5, 10].forEach(function (f) { label(ctx, '×' + f, cx0 - 8, Y(f), { align: 'right', size: 10 }); });
      [0, 50, 75, 95].forEach(function (r) { label(ctx, r + '%', X(r), cy0 + 12, { size: 10 }); });
      ctx.strokeStyle = C.primary; ctx.lineWidth = 2; ctx.beginPath();
      for (var r = 0; r <= 95; r += 1) { var y2 = Y(this.f(r)); r ? ctx.lineTo(X(r), y2) : ctx.moveTo(X(r), y2); }
      ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(X(RH), Y(F), 5, 0, 7); ctx.fill();
      label(ctx, 'OTR vs dry: ×' + F.toFixed(1), cx0 + cw, cy0 - ch - 2, { align: 'right', color: C.primary, weight: 700, size: 12 });
      label(ctx, 'Illustrative', cx0 + 4, cy0 - ch - 2, { align: 'left', size: 11 });
      return RH < 45 ? 0 : RH < 75 ? 1 : 2;
    }
  };

  var ANIMS = { series: SERIES, arrhenius: ARR, evoh: EVOH };

  // ── runner ───────────────────────────────────────────────────────
  function mount(fig) {
    var a = ANIMS[fig.getAttribute('data-anim')]; if (!a) return;
    var canvas = fig.querySelector('canvas'), ctx = canvas.getContext('2d');
    var stepEl = fig.querySelector('.g-anim-step');
    var w = 0, h = 0, t = 0, last = 0, raf = 0, visible = false, shownStep = -1;
    function resize() {
      var r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0); paint();
    }
    function paint() {
      if (!w) return;
      ctx.clearRect(0, 0, w, h);
      var s = a.draw(ctx, w, h, t, reduced.matches);
      if (stepEl && s !== shownStep && a.steps[s] != null) { shownStep = s; stepEl.textContent = a.steps[s]; }
    }
    function frame(now) {
      raf = 0;
      if (!visible || document.hidden || reduced.matches) return;
      t += Math.min(Math.max(now - last, 0) / 1000, 0.05); last = now; paint();
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && visible && !document.hidden && !reduced.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas); else { window.addEventListener('resize', resize); resize(); }
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; visible ? start() : (cancelAnimationFrame(raf), raf = 0); }, { threshold: 0.2 }).observe(fig);
    else { visible = true; start(); }
    document.addEventListener('visibilitychange', start);
    if (reduced.addEventListener) reduced.addEventListener('change', function () { paint(); start(); });
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll('figure.g-anim'), mount); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
