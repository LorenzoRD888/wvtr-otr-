// ====================================================================
// water-bg.js — water ripples on the home background
// Moving the mouse over the home page disturbs a small 2-D wave field,
// drawn as faint light and shade on the background (approved mockup
// "01 acqua"). Runs only while the home background is on the page, stops
// 3 s after the last movement, and never runs with reduced motion or on
// touch input.
// ====================================================================
(function () {
  'use strict';
  var reduced = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var canvas = null, ctx = null, width = 0, height = 0, previous, current, next, pixels;
  var raf = 0, last = 0, disturbed = -Infinity, lastInput = 0;

  function host() { return document.querySelector('.home-bg-glow'); }

  function resize() {
    width = Math.min(240, Math.ceil(innerWidth / 5));
    height = Math.min(340, Math.ceil(innerHeight / 5));
    canvas.width = width; canvas.height = height;
    previous = new Float32Array(width * height);
    current = new Float32Array(width * height);
    next = new Float32Array(width * height);
    pixels = ctx.createImageData(width, height);
  }

  // The home page is re-rendered on navigation: attach the canvas to the
  // current background element when needed.
  function attach() {
    var h = host();
    if (!h) return false;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'background-water';
      canvas.setAttribute('aria-hidden', 'true');
      ctx = canvas.getContext('2d');
      resize();
    }
    if (canvas.parentNode !== h) h.appendChild(canvas);
    return true;
  }

  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    if (ctx) ctx.clearRect(0, 0, width, height);
    if (current) { current.fill(0); previous.fill(0); next.fill(0); }
  }

  function draw(now) {
    raf = 0;
    if (reduced.matches || document.hidden || now - disturbed > 3200 || !host()) { stop(); return; }
    if (now - last >= 32) {
      last = now;
      for (var y = 1; y < height - 1; y++) for (var x = 1; x < width - 1; x++) {
        var i = y * width + x;
        next[i] = ((current[i - 1] + current[i + 1] + current[i - width] + current[i + width]) * 0.5 - previous[i]) * 0.979;
      }
      var swap = previous; previous = current; current = next; next = swap;
      var fade = Math.min(1, (3200 - (now - disturbed)) / 700);
      var d = pixels.data; d.fill(0);
      for (y = 1; y < height - 1; y++) for (x = 1; x < width - 1; x++) {
        i = y * width + x; var j = i * 4;
        var light = (current[i - 1] - current[i + 1]) * 0.8 + (current[i - width] - current[i + width]) * 0.65;
        var white = light > 0;
        d[j] = white ? 255 : 78; d[j + 1] = white ? 255 : 123; d[j + 2] = white ? 255 : 175;
        d[j + 3] = Math.min(25, Math.abs(light) * 11) * fade;
      }
      ctx.putImageData(pixels, 0, 0);
    }
    raf = requestAnimationFrame(draw);
  }

  document.addEventListener('pointermove', function (e) {
    if (reduced.matches || e.pointerType === 'touch') return;
    if (e.target.closest && e.target.closest('header,button,a,input,select,textarea,.barrier-demo')) return;
    var now = performance.now();
    if (now - lastInput < 45) return;
    if (!attach()) return;
    lastInput = now; disturbed = now;
    var px = e.clientX / innerWidth * width, py = e.clientY / innerHeight * height;
    for (var y = Math.max(1, Math.floor(py - 6)); y < Math.min(height - 1, py + 6); y++)
      for (var x = Math.max(1, Math.floor(px - 6)); x < Math.min(width - 1, px + 6); x++) {
        var dd = (x - px) * (x - px) + (y - py) * (y - py);
        current[y * width + x] += Math.exp(-dd / 8) * 4.5;
      }
    if (!raf) { last = now - 33; raf = requestAnimationFrame(draw); }
  }, { passive: true });

  window.addEventListener('resize', function () { if (canvas) { stop(); resize(); } }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
})();
