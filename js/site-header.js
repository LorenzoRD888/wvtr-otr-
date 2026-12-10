// WVTR/OTR switch on the static pages: it uses the same stored state as
// the app (localStorage 'wvtr_state_v3'.mode), so the choice carries over.
(function () {
  var KEY = 'wvtr_state_v3';
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function show(mode) {
    var b = document.querySelectorAll('.app-hdr .mode-toggle button');
    for (var i = 0; i < b.length; i++) b[i].setAttribute('aria-pressed', b[i].getAttribute('data-mode') === mode ? 'true' : 'false');
  }
  var s = read(); show(s.mode === 'otr' ? 'otr' : 'wvtr');
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.app-hdr .mode-toggle button') : null;
    if (!b) return;
    var st = read(); st.mode = b.getAttribute('data-mode'); st.timestamp = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (err) {}
    show(st.mode);
  });
})();
