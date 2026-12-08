// ====================================================================
// SHARE.JS — shareable links for a laminate structure
//
//   https://wvtr-otr-calculator.com/#/calc?lam=<base64url(JSON)>
//
// No account and no server: the whole structure (mode, test condition,
// layers) travels in the URL. Materials are identified by id AND name,
// because ids of user-added materials are only unique per browser:
// a layer is matched by id only if the name agrees, otherwise by name.
// ====================================================================
var Share = (function () {

    function b64urlEncode(str) {
        var bytes = new TextEncoder().encode(str), bin = '';
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function b64urlDecode(s) {
        s = String(s).replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        var bin = atob(s), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder().decode(bytes);
    }

    function findMat(materials, id, name) {
        var lname = String(name || '').trim().toLowerCase();
        var byId = null, byName = null;
        for (var i = 0; i < materials.length; i++) {
            var m = materials[i];
            var mn = String(m.name || '').trim().toLowerCase();
            if (id != null && String(m.id) === String(id) && (!lname || mn === lname)) byId = m;
            if (!byName && lname && mn === lname) byName = m;
        }
        return byId || byName;
    }

    // ── pure functions (unit-tested in tests/share.test.js) ─────────
    function encode(state, materials) {
        var payload = {
            v: 1,
            m: state.mode === 'otr' ? 'o' : 'w',
            c: state.selCond ? [state.selCond.temperature, state.selCond.humidity] : null,
            n: state.laminateName ? String(state.laminateName).slice(0, 80) : undefined,
            l: (state.layers || []).filter(function (l) { return l.mid !== null; }).map(function (l) {
                var mat = null;
                for (var i = 0; i < materials.length; i++) if (String(materials[i].id) === String(l.mid)) { mat = materials[i]; break; }
                return [l.mid, l.thick || 0, mat ? mat.name : ''];
            })
        };
        return b64urlEncode(JSON.stringify(payload));
    }

    function decode(token) {
        try {
            var p = JSON.parse(b64urlDecode(token));
            if (!p || p.v !== 1 || !Array.isArray(p.l)) return null;
            return {
                mode: p.m === 'o' ? 'otr' : 'wvtr',
                selCond: Array.isArray(p.c) && p.c.length === 2 && isFinite(p.c[0]) && isFinite(p.c[1])
                    ? { temperature: Number(p.c[0]), humidity: Number(p.c[1]) } : null,
                name: typeof p.n === 'string' ? p.n.slice(0, 80) : '',
                layers: p.l.slice(0, 20).map(function (x) {
                    return { mid: x[0], thick: Math.max(0, Number(x[1]) || 0), name: String(x[2] || '').slice(0, 120) };
                })
            };
        } catch (e) { return null; }
    }

    // Resolve decoded layers against the local material list
    function resolve(decoded, materials) {
        var layers = [], missing = [];
        decoded.layers.forEach(function (l) {
            var m = findMat(materials, l.mid, l.name);
            if (m) layers.push({ mid: m.id, thick: l.thick });
            else missing.push(l.name || String(l.mid));
        });
        return { layers: layers, missing: missing };
    }

    // ── browser glue ────────────────────────────────────────────────
    function buildUrl() {
        var base = location.origin + location.pathname;
        return base + '#/calc?lam=' + encode(State, DB.materials);
    }

    function applyToState(token) {
        var d = decode(token);
        if (!d) { _toast('This shared link is not valid.', '#b91c1c'); return null; }
        var r = resolve(d, DB.materials);
        if (typeof applyMode === 'function') applyMode(d.mode);
        State.layers = r.layers.length ? r.layers : [{ mid: null, thick: 0 }];
        State.selCond = d.selCond;
        State.laminateName = d.name || '';
        State.calcResult = null; State.calcError = null;
        DB.saveState(State);
        return { name: d.name, count: r.layers.length, missing: r.missing };
    }

    function showImportNotice(info) {
        var msg = 'Shared laminate loaded' + (info.name ? ': <strong>' + escHtml(info.name) + '</strong>' : '') +
                  ' (' + info.count + ' layer' + (info.count === 1 ? '' : 's') + ').';
        if (info.missing.length) msg += '<br>Not found in your database: ' + escHtml(info.missing.join(', '));
        _toast(msg, info.missing.length ? '#b45309' : '#15803d', info.missing.length ? 8000 : 4000);
    }

    function copyLink() {
        if (!State.layers.some(function (l) { return l.mid !== null; })) { _toast('Add at least one layer first.', '#64748b'); return; }
        var url = buildUrl();
        function done() {
            _toast('Link copied — anyone with it can open this structure in the calculator.<br>' +
                   'Materials you added only in your browser will not be found by others.', '#15803d');
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link:', url); });
        } else {
            window.prompt('Copy this link:', url);
        }
    }

    function _toast(html, bg, ms) {
        var old = document.getElementById('share-toast'); if (old) old.remove();
        var t = document.createElement('div');
        t.id = 'share-toast'; t.className = 'toast'; t.setAttribute('role', 'status');
        t.style.background = bg || '#0f172a';
        t.innerHTML = html;
        document.body.appendChild(t);
        setTimeout(function () { if (t.parentNode) t.remove(); }, ms || 4000);
    }

    return { encode: encode, decode: decode, resolve: resolve, buildUrl: buildUrl,
             applyToState: applyToState, showImportNotice: showImportNotice, copyLink: copyLink };
})();
