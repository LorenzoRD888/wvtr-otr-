// ====================================================================
// 🚀 APP.JS - Navigation, render orchestration, helpers, usage tracking
// ====================================================================

// ====================================================================
// 🛡️ DISMISSED MATERIALS — prevent re-import of deleted materials
// ====================================================================
var _dismissedMats = (function() {
    try { return JSON.parse(localStorage.getItem('wvtr_dismissed_mats') || '[]'); }
    catch(e) { return []; }
})();

function dismissMaterial(mat) {
    // Track by firebaseDocId, name+company, or id so it won't be re-imported
    var key = '';
    if(mat.firebaseDocId) key = 'fb:' + mat.firebaseDocId;
    else key = 'name:' + (mat.name||'').trim().toLowerCase() + '|' + (mat.company||'').trim().toLowerCase();
    if(_dismissedMats.indexOf(key) < 0) {
        _dismissedMats.push(key);
        try { localStorage.setItem('wvtr_dismissed_mats', JSON.stringify(_dismissedMats)); }
        catch(e) {}
    }
}

function isDismissed(mat) {
    if(mat.firebaseDocId && _dismissedMats.indexOf('fb:' + mat.firebaseDocId) >= 0) return true;
    var nameKey = 'name:' + (mat.name||'').trim().toLowerCase() + '|' + (mat.company||'').trim().toLowerCase();
    return _dismissedMats.indexOf(nameKey) >= 0;
}

function clearDismissedList() {
    _dismissedMats = [];
    try { localStorage.removeItem('wvtr_dismissed_mats'); } catch(e) {}
}

function undismissMaterial(mat) {
    var keys = [];
    if(mat.firebaseDocId) keys.push('fb:' + mat.firebaseDocId);
    keys.push('name:' + (mat.name||'').trim().toLowerCase() + '|' + (mat.company||'').trim().toLowerCase());
    var changed = false;
    keys.forEach(function(key) {
        var idx = _dismissedMats.indexOf(key);
        if(idx >= 0) { _dismissedMats.splice(idx, 1); changed = true; }
    });
    if(changed) {
        try { localStorage.setItem('wvtr_dismissed_mats', JSON.stringify(_dismissedMats)); }
        catch(e) {}
    }
}

// ====================================================================
// 🧮 FORMATTING HELPERS
// ====================================================================
function rStr(v) {
    if(v === Infinity) return '\u221e';
    if(v == null) return '-';
    return formatWithSigFigs(v, getDisplayPrecision());
}
function getUnit()  { return Engine.getUnits().value; }
function getLabel() { return Engine.getUnits().label; }

function countSigFigs(value) {
    if(value === null || value === undefined || value === '') return 2;
    var str = String(value).trim().toLowerCase().replace(/^[+\-]/, '').replace(/e[+\-]?\d+$/, '').replace(/[a-z\/°%\s]/g, '');
    var digits = str.replace('.', '').replace(/^0+/, '');
    if(digits === '' || digits === '0') return 1;
    if(str.indexOf('.') === -1) {
        digits = digits.replace(/0+$/, '');
        if(digits === '') digits = '1';
    }
    return Math.min(Math.max(digits.length, 2), 6);
}

function formatWithSigFigs(value, sigFigs) {
    if(value === null || value === undefined) return '-';
    if(value === Infinity) return '\u221e';
    if(value === 0) return '0';
    var sign = value < 0 ? '-' : '';
    value = Math.abs(value);
    var magnitude = Math.floor(Math.log10(value));
    var factor = Math.pow(10, sigFigs - 1 - magnitude);
    var rounded = Math.round(value * factor) / factor;
    if(rounded < 0.001 || rounded >= 10000) return sign + rounded.toExponential(sigFigs - 1);
    var str = rounded.toString();
    if(str.indexOf('.') === -1 && sigFigs > str.replace('.', '').length)
        return sign + rounded.toFixed(sigFigs - Math.floor(Math.log10(rounded)) - 1);
    return sign + str;
}

function formatChartValue(value, sigFigs, unit) {
    if(value === null || value === undefined) return '-';
    if(value === Infinity) return '\u221e';
    var sf = sigFigs || getDisplayPrecision();
    var formatted = formatWithSigFigs(value, sf);
    return unit ? formatted + ' ' + unit : formatted;
}

function getDisplayPrecision() {
    var precisions = [];
    if(State.layers) {
        for(var i = 0; i < State.layers.length; i++) {
            var l = State.layers[i];
            if(l.thick && l.thick > 0) precisions.push(countSigFigs(l.thick));
            if(l.mid) {
                var mat = DB.materials.find(function(m) { return m.id === l.mid; });
                if(mat) {
                    var vals = State.mode === 'wvtr' ? mat.wvtrValues : mat.otrValues;
                    if(vals) {
                        for(var v = 0; v < vals.length; v++) {
                            if(vals[v] && vals[v].value != null) precisions.push(countSigFigs(vals[v].value));
                        }
                    }
                }
            }
        }
    }
    var slIds = ['sl-weight', 'sl-area', 'sl-rate', 'sl-temp', 'sl-rh-ext'];
    for(var s = 0; s < slIds.length; s++) {
        var el = document.getElementById(slIds[s]);
        if(el && el.value) precisions.push(countSigFigs(el.value));
    }
    if(precisions.length === 0) return 3;
    var min = precisions[0];
    for(var p = 1; p < precisions.length; p++) if(precisions[p] < min) min = precisions[p];
    return min;
}

// ====================================================================
// 🧩 MODULE REGISTRY
// Every tab is described once here: how it renders, what runs after the
// DOM is in place, which WVTR/OTR mode it needs, and which scripts it
// loads on first use (lazy loading). This replaces the old switch in
// renderContent + the render_patch.js override chain.
//
//   render     → returns HTML for #app-content
//   selfRender → the module writes #app-content itself (legacy modules)
//   post       → runs ~150 ms after render (charts, listeners)
//   requires   → 'wvtr' | 'otr'  (shows a "switch mode" screen otherwise)
//   scripts    → loaded once, in order, before the first render
// ====================================================================
var Modules = (function () {
    var defs = {}, loaded = {}, pending = {};

    function loadScript(src) {
        if (loaded[src]) return Promise.resolve();
        if (pending[src]) return pending[src];
        pending[src] = new Promise(function (resolve, reject) {
            var el = document.createElement('script');
            el.src = src + (window.APP_VERSION ? '?v=' + window.APP_VERSION : '');
            el.onload = function () { loaded[src] = true; delete pending[src]; resolve(); };
            el.onerror = function () { delete pending[src]; reject(new Error('Could not load ' + src)); };
            document.body.appendChild(el);
        });
        return pending[src];
    }

    return {
        register: function (tab, def) { def.id = tab; defs[tab] = def; },
        get: function (tab) { return defs[tab] || null; },
        has: function (tab) { return !!defs[tab]; },
        isReady: function (def) {
            return !def.scripts || def.scripts.every(function (s) { return loaded[s]; });
        },
        load: function (def) {
            var chain = Promise.resolve();
            (def.scripts || []).forEach(function (s) { chain = chain.then(function () { return loadScript(s); }); });
            return chain;
        },
        // Mark scripts already present as <script> tags in index.html
        markLoaded: function (src) { loaded[src] = true; }
    };
})();

function _call(name) {
    var fn = window[name];
    if (typeof fn !== 'function') throw new Error(name + ' is not available');
    return fn();
}

Modules.register('home',        { title: 'Home', render: function () { return renderHome(); },
                                  post: function () { initHomeAnimations(); } });
Modules.register('calc',        { title: 'Laminate Calculator', render: function () { return renderCalc(); },
                                  post: function () { if (State.calcResult) postCalcRender(); } });
Modules.register('sensitivity', { title: 'Sensitivity & Optimizer', render: function () { return renderSensitivity(); },
                                  post: function () { postSensitivityRender(); } });
Modules.register('arrhenius',   { title: 'Arrhenius Predictor', render: function () { return renderArrhenius(); },
                                  post: function () { postArrheniusRender(); } });
Modules.register('standards',   { title: 'Test Standards', scripts: ['js/standards.js'],
                                  render: function () { return _call('renderStandards'); },
                                  post: function () { if (window.Standards) Standards.wire(); } });
Modules.register('compare',     { title: 'Compare Laminates', render: function () { return renderCompare(); },
                                  post: function () { postCompareRender(); } });
Modules.register('materials',   { title: 'Materials Database', render: function () { return renderMaterials(); },
                                  post: function () {
                                      var q = Router.parse().params.q || (typeof _openMatPending !== 'undefined' ? _openMatPending : null);
                                      if (q && typeof _openMaterialNow === 'function') { _openMatPending = null; Router.clearParams(); _openMaterialNow(q); }
                                      else matApplyFilters();
                                  } });
Modules.register('laminates',   { title: 'Laminates Database', render: function () { return renderLaminates(); } });
Modules.register('bags',        { title: 'Storage Bags Database', scripts: ['js/print3d.js'],
                                  render: function () { return _call('renderBagsDB'); }, post: function () { _call('wireBagsDB'); } });
Modules.register('filaments',   { title: '3D Filaments Database', scripts: ['js/print3d.js'],
                                  render: function () { return _call('renderFilamentsDB'); }, post: function () { _call('wireFilamentsDB'); } });
Modules.register('print3d',     { title: 'Filament Storage', scripts: ['js/print3d.js'], requires: 'wvtr', why: 'is about keeping filament dry, so it works with the <strong>WVTR</strong> (water vapour) values.',
                                  render: function () { return _call('renderPrint3D'); }, post: function () { _call('wirePrint3D'); } });
Modules.register('p3-drying',   { title: 'Drying Guide', scripts: ['js/print3d.js'], requires: 'wvtr', why: 'is about keeping filament dry, so it works with the <strong>WVTR</strong> (water vapour) values.',
                                  render: function () { return _call('renderP3Drying'); }, post: function () { _call('wireP3Drying'); } });
Modules.register('p3-compare',  { title: 'Material Comparison', scripts: ['js/print3d.js'], requires: 'wvtr', why: 'is about keeping filament dry, so it works with the <strong>WVTR</strong> (water vapour) values.',
                                  render: function () { return _call('renderP3Compare'); }, post: function () { _call('wireP3Compare'); } });

Modules.register('shelflife',   { title: 'Shelf Life', scripts: ['js/shelflife.js'],
                                  render: function () { return _call('renderShelfLife'); } });
Modules.register('carbonfp',    { title: 'Carbon Footprint', scripts: ['js/carbonfp.js'],
                                  selfRender: true, render: function () { _call('renderCarbonFootprint'); } });
Modules.register('headspace',   { title: 'MAP / O₂ Evolution', scripts: ['js/headspace.js'], requires: 'otr',
                                  render: function () { return _call('renderHeadspace'); },
                                  why: 'models how oxygen concentration changes inside a sealed package over time — it needs the film’s <strong>OTR</strong> as input.' });
Modules.register('ppwr-label',  { title: 'PPWR Label Generator', scripts: ['js/carbonfp.js', 'js/ppwr_label.js'],
                                  selfRender: true, render: function () { _call('renderPPWRLabel'); } });
Modules.register('pharma-mvtr', { title: 'MVTR / ICH Q1A(R2) Compliance', scripts: ['js/pharma_mvtr.js'], requires: 'wvtr',
                                  selfRender: true, render: function () { _call('renderPharmaMvtr'); },
                                  post: function () { if (typeof MVTR !== 'undefined' && MVTR.init) MVTR.init(); },
                                  why: 'evaluates moisture vapour transmission through packaging films across climatic zones — it needs the film’s <strong>WVTR</strong> as input.' });
Modules.register('pharma-uptake', { title: 'Desiccant Sizing Calculator', scripts: ['js/pharma_mvtr.js', 'js/pharma_uptake.js'], requires: 'wvtr',
                                  selfRender: true, render: function () { _call('renderPharmaUptake'); },
                                  why: 'determines the desiccant mass needed to keep moisture inside a container below a critical threshold over the shelf life — it needs the film’s <strong>WVTR</strong> as input.' });
Modules.register('pv-lifetime', { title: 'Photovoltaic Module Degradation', scripts: ['js/moisture-engine-v3.js', 'js/pv-module.js'], requires: 'wvtr',
                                  render: function () { return _call('renderPVDegradation'); },
                                  post: function () { if (typeof PV !== 'undefined' && PV.init) PV.init(); },
                                  why: 'predicts how much humidity reaches the cells through the encapsulation stack — it needs the front and back sheets’ <strong>WVTR</strong> as input.' });

function renderModeRequired(def) {
    var need = def.requires, NEED = need.toUpperCase(), cur = State.mode.toUpperCase();
    return '<div class="mode-required">' +
        '<div class="mode-required-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
        '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg></div>' +
        '<h2>' + NEED + ' mode required</h2>' +
        '<p><strong>' + def.title + '</strong> ' + (def.why || '') + '<br><br>' +
        'You are currently in <strong>' + cur + '</strong> mode. Switch to <strong>' + NEED + '</strong> using the selector at the top of the page.</p>' +
        '<button class="btn btn-primary" onclick="setMode(\'' + need + '\')">Switch to ' + NEED + ' →</button>' +
        '</div>';
}

// ====================================================================
// 🧭 ROUTER — tab ↔ URL hash  (#/calc, #/shelflife, …)
// Lets users bookmark/share a module and makes the back button work.
// Extra parameters live after "?" (e.g. #/calc?lam=… for shared laminates).
// ====================================================================
var Router = {
    parse: function () {
        var h = (location.hash || '').replace(/^#\/?/, '');
        var q = h.indexOf('?');
        var tab = q >= 0 ? h.slice(0, q) : h;
        var params = {};
        if (q >= 0) h.slice(q + 1).split('&').forEach(function (kv) {
            if (!kv) return;
            var i = kv.indexOf('=');
            params[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
        });
        return { tab: Modules.has(tab) ? tab : null, params: params };
    },
    // Reflect the current tab in the URL without creating a history entry
    // (replace) or as a new entry (push, for user navigation).
    sync: function (push) {
        var target = State.tab === 'home' ? location.pathname + location.search : '#/' + State.tab;
        var current = location.hash || '';
        if (State.tab === 'home' ? current === '' : current === '#/' + State.tab) return;
        try {
            if (push) history.pushState(null, '', target);
            else history.replaceState(null, '', target);
        } catch (e) {}
    },
    clearParams: function () {
        try { history.replaceState(null, '', State.tab === 'home' ? location.pathname : '#/' + State.tab); } catch (e) {}
    }
};

window.addEventListener('popstate', function () {
    var r = Router.parse();
    var tab = r.tab || 'home';
    if (tab === State.tab) return;
    State.tab = tab;
    renderNav(); renderContent(); postNavRender();
});

// ====================================================================
// 🗺️ NAVIGATION
// ====================================================================
function goTo(tab) {
    if (!Modules.has(tab)) tab = 'home';
    if (tab !== 'home' && typeof destroyChart === 'function') { destroyChart('demo1'); destroyChart('demo2'); }
    State.tab = tab;
    renderNav();
    renderContent();
    postNavRender();
    Router.sync(true);
    try { window.scrollTo(0, 0); } catch (e) {}
}
// Backwards-compatible alias used by inline onclick handlers
function nav(tab) { goTo(tab); }

// Switch WVTR/OTR everywhere (State, Engine, header radios) without rendering
function applyMode(mode) {
    if (mode !== 'wvtr' && mode !== 'otr') return;
    var changed = State.mode !== mode;
    State.mode = mode;
    Engine.mode = mode;
    var radios = document.querySelectorAll('input[name="mode"]');
    for(var r = 0; r < radios.length; r++) radios[r].checked = radios[r].value === mode;
    if (changed) {
        State.selectedTestMethod = '';
        State.calcResult = null;
        State.calcError = null;
        State.compareIds = [];
    }
}

function setMode(mode) {
    applyMode(mode);
    State.selectedTestMethod = '';
    State.calcResult = null;
    State.calcError = null;
    State.compareIds = [];
    DB.saveState(State);
    renderNav();
    renderContent();
    postNavRender();
}

var _postTimer = null;
function postNavRender() {
    clearTimeout(_postTimer);
    var tab = State.tab;
    _postTimer = setTimeout(function() {
        if (tab !== State.tab) return;
        var def = Modules.get(tab);
        if (!def || !def.post || !Modules.isReady(def)) return;
        if (def.requires && State.mode !== def.requires) return;
        try { def.post(); } catch (e) { console.error('post-render error [' + tab + ']:', e); }
    }, 150);
}

function renderContent() {
    var c = document.getElementById('app-content');
    var tab = State.tab;
    var def = Modules.get(tab) || Modules.get('home');
    // Other scripts (ads, analytics) listen for this instead of polling State.tab
    try { document.dispatchEvent(new CustomEvent('app:render', { detail: { tab: tab, title: def.title } })); } catch (e) {}

    if (def.requires && State.mode !== def.requires) {
        c.innerHTML = renderModeRequired(def);
        return;
    }
    if (!Modules.isReady(def)) {
        c.innerHTML = '<div class="module-loading"><div class="spinner"></div>Loading ' + def.title + '…</div>';
        Modules.load(def).then(function () {
            if (State.tab === tab) { renderContent(); postNavRender(); }
        }, function (err) {
            if (State.tab === tab) c.innerHTML = '<div class="alert alert-error" style="margin:2rem auto;max-width:520px">' +
                '<strong>Could not load this module.</strong> Check your connection and reload the page.<br><small>' + escHtml(err.message) + '</small></div>';
        });
        return;
    }
    try {
        if (def.selfRender) def.render();
        else c.innerHTML = def.render();
    } catch(e) {
        console.error('Render error:', e);
        c.innerHTML = '<div class="alert alert-error"><strong>Render Error:</strong> ' + escHtml(e.message) + '</div>';
    }
}

function render() {
    renderNav();
    renderContent();
    postNavRender();
}

// ====================================================================
// 🛡️ HTML ESCAPING — use for every value that can come from users
// (community materials, laminate names, imported files).
// ====================================================================
function escHtml(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function safeUrl(u) {
    u = String(u || '').trim();
    return /^https?:\/\//i.test(u) ? u : '';
}

// Clean a material that comes from Firestore (community database)
// BEFORE it enters DB.materials. Much legacy rendering code builds HTML by
// string concatenation, so this is the single choke point that keeps
// user-supplied text from ever becoming markup or breaking an onclick='…'.
//   strings → no < > ` \ ; quotes become typographic (’ ”); max 500 chars
//   numeric fields in value rows → numbers;  tdsLink → http(s) only
var _NUM_ROW_KEYS = ['value', 'thickness', 'temperature', 'humidity'];
function cleanText(v, max) {
    return String(v == null ? '' : v)
        .replace(/[<>`\\]/g, '')
        .replace(/'/g, '\u2019').replace(/"/g, '\u201D')
        .slice(0, max || 500);
}
function sanitizeMaterial(m) {
    function walk(v, key, depth) {
        if (depth > 6) return null;
        if (typeof v === 'string') return cleanText(v);
        if (typeof v === 'number') return isFinite(v) ? v : null;
        if (typeof v === 'boolean' || v == null) return v;
        if (Array.isArray(v)) return v.slice(0, 200).map(function (x) { return walk(x, key, depth + 1); });
        if (typeof v === 'object') {
            if (typeof v.toDate === 'function') return v; // Firestore Timestamp
            var o = {};
            for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) {
                var ck = String(k).replace(/[^\w.-]/g, '');
                if (!ck) continue;
                o[ck] = walk(v[k], ck, depth + 1);
                if (_NUM_ROW_KEYS.indexOf(ck) >= 0 && o[ck] != null && o[ck] !== '') {
                    var n = parseFloat(o[ck]);
                    o[ck] = isFinite(n) ? n : null;
                }
            }
            return o;
        }
        return null;
    }
    var out = walk(m, '', 0) || {};
    out.tdsLink = safeUrl(m && m.tdsLink);
    if (out.name) out.name = out.name.slice(0, 120);
    return out;
}

// ====================================================================
// 🔄 CALC ACTIONS
// ====================================================================
function clearProject() {
    if(!confirm('Cancel current calculation and clear all layers?')) return;
    State.layers = [{ mid: null, thick: 0 }];
    State.selCond = null;
    State.laminateName = '';
    State.calcResult = null;
    State.calcError = null;
    DB.saveState(State);
    render();
}










function postCalcRender() {
    drawBarChart();
    drawLaminateCurveChart();
    drawHygroscopicTimeChart();
    if (typeof drawLamEaChart === 'function') drawLamEaChart();
}



// ====================================================================
// 🎭 MODAL
// ====================================================================
var Modal = {
    open: function(title, body, onSave) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-body').innerHTML = body;
        document.getElementById('modal-footer').innerHTML =
            '<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>' +
            '<button class="btn btn-primary" id="modal-save-btn">Save</button>';
        document.getElementById('modal-save-btn').onclick = function() { if(onSave()) Modal.close(); };
        document.getElementById('modal-overlay').classList.add('active');
    },
    close: function() { document.getElementById('modal-overlay').classList.remove('active'); }
};


// ====================================================================
// NOTE: loadExternalMaterialsDB() and isVerifiedMaterial() are defined
// in materials.js — DO NOT duplicate them here.
// ====================================================================

// ====================================================================
// 🚀 INIT APP
// ====================================================================

// Merge community materials from Firestore into DB.materials
async function syncCommunityMaterials() {
    if(window.communityDB) {
        var fbMats = await withTimeout(window.loadFromCommunity(), 6000, null);
        // FIX: null = load failed or timed out. Previously an empty result was
        // treated as "all community materials were deleted" and they were
        // removed from local storage whenever the user was offline.
        if (!Array.isArray(fbMats)) { console.warn('Community materials not loaded — keeping local copies'); return; }
        for(var fi = 0; fi < fbMats.length; fi++) {
            var fm = fbMats[fi];
            if(!fm || !fm.name) continue;

            // Skip materials the user explicitly deleted
            if(isDismissed(fm)) {
                console.log('\u26D4 Skipping dismissed material:', fm.name);
                continue;
            }

            var localMat = DB.materials.find(function(m) {
                return fm.firebaseDocId && m.firebaseDocId === fm.firebaseDocId;
            });
            if(!localMat) {
                localMat = DB.materials.find(function(m) {
                    return m.name.trim().toLowerCase() === fm.name.trim().toLowerCase();
                });
            }

            if(localMat) {
                localMat.firebaseDocId    = fm.firebaseDocId || localMat.firebaseDocId;
                localMat.isCommunity      = true;
                localMat.reliabilityVotes = fm.reliabilityVotes || localMat.reliabilityVotes;
                localMat.usageCount       = fm.usageCount       || localMat.usageCount;
                localMat.author           = fm.author           || localMat.author;

                // Update barrier data if Firebase has more rows or embedded conditions
                var fbOtrCount   = (fm.otrValues   || []).length;
                var fbWvtrCount  = (fm.wvtrValues  || []).length;
                var locOtrCount  = (localMat.otrValues  || []).length;
                var locWvtrCount = (localMat.wvtrValues || []).length;

                var locOtrHasEmbedded  = locOtrCount  > 0 && localMat.otrValues[0].temperature  != null;
                var locWvtrHasEmbedded = locWvtrCount > 0 && localMat.wvtrValues[0].temperature != null;

                if(fbOtrCount > locOtrCount || (fbOtrCount > 0 && !locOtrHasEmbedded)) {
                    localMat.otrValues       = fm.otrValues;
                    localMat.validConditions = fm.validConditions || localMat.validConditions;
                    localMat.testMethodOTR   = fm.testMethodOTR   || localMat.testMethodOTR;
                }
                if(fbWvtrCount > locWvtrCount || (fbWvtrCount > 0 && !locWvtrHasEmbedded)) {
                    localMat.wvtrValues      = fm.wvtrValues;
                    localMat.validConditions = fm.validConditions || localMat.validConditions;
                    localMat.testMethodWVTR  = fm.testMethodWVTR  || localMat.testMethodWVTR;
                }
            } else {
                DB.materials.push(Object.assign({}, fm, {
                    id:          'fb_' + fm.firebaseDocId,
                    isCommunity: true
                }));
            }
        }

        // SYNC: remove local community materials no longer on Firebase
        var fbDocIds = {};
        fbMats.forEach(function(fm) { if(fm.firebaseDocId) fbDocIds[fm.firebaseDocId] = true; });
        var beforeCount = DB.materials.length;
        DB.materials = DB.materials.filter(function(m) {
            // Keep non-community materials always
            if(!m.isCommunity && !String(m.id).startsWith('fb_')) return true;
            // Keep if it has a firebaseDocId that exists on Firebase
            if(m.firebaseDocId && fbDocIds[m.firebaseDocId]) return true;
            // Keep if it was never synced to Firebase (local-only community share)
            if(!m.firebaseDocId && !String(m.id).startsWith('fb_')) return true;
            // Remove: it was from community but no longer exists there
            console.log('\uD83D\uDDD1\uFE0F Removing stale community material:', m.name);
            return false;
        });
        if(DB.materials.length < beforeCount) {
            console.log('\uD83D\uDD04 Synced: removed ' + (beforeCount - DB.materials.length) + ' stale community materials');
            DB.save();
        }
    }

}

function _readyToCalc() {
    return State.tab === 'calc' && State.selCond &&
        State.layers.every(function (l) { return l.mid !== null && l.thick > 0; });
}

// After the background sync: refresh the current page only if it shows
// database content and the user is not typing in a field.
function refreshAfterSync() {
    var safe = ['home', 'calc', 'materials', 'laminates', 'arrhenius', 'sensitivity', 'compare'];
    if (safe.indexOf(State.tab) < 0) return;
    var ae = document.activeElement;
    var c = document.getElementById('app-content');
    if (ae && c && c.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return;
    if (_readyToCalc()) { doCalcSilent(); return; }
    renderContent();
    postNavRender();
}

function withTimeout(promise, ms, fallback) {
    return Promise.race([
        Promise.resolve(promise).catch(function (e) { console.warn(e); return fallback; }),
        new Promise(function (resolve) { setTimeout(function () { resolve(fallback); }, ms); })
    ]);
}

// Start-up in two phases:
//   1. local data (browser storage + materials.json) → first render at once
//   2. Firebase (anonymous auth, community materials) in the
//      background → refresh. Offline/blocked users never wait on Firebase.
// A shared-laminate link waits for phase 2, because its layers may be
// community materials.
async function initApp() {
    console.log('\uD83D\uDE80 App starting...');
    try {
        DB.load();
        var savedState = DB.loadState();
        if(savedState) {
            if(savedState.layers)  State.layers  = savedState.layers;
            if(savedState.selCond) State.selCond = savedState.selCond;
            if(savedState.mode)    applyMode(savedState.mode);
        }
        if(typeof loadExternalMaterialsDB === 'function') await loadExternalMaterialsDB();
        DB.deduplicateMaterials();
        if(typeof consolidateMaterials === 'function') consolidateMaterials();
        if(typeof loadPresetLaminates === 'function') loadPresetLaminates();

        var route = Router.parse();
        if (route.tab) State.tab = route.tab;
        var sharedToken = route.params.lam || null;

        if (!sharedToken) {
            render();
            Router.sync(false);
            if (_readyToCalc()) doCalcSilent();
        } else {
            document.getElementById('app-content').innerHTML =
                '<div class="module-loading"><div class="spinner"></div>Opening shared laminate\u2026</div>';
        }

        // ── Phase 2: Firebase ───────────────────────────────────────
        await withTimeout(window.fbReady || Promise.resolve(), 5000, null);
        await syncCommunityMaterials();
        if (typeof syncBuiltinRatings === 'function') await withTimeout(syncBuiltinRatings(), 6000, null);
        DB.deduplicateMaterials();
        if(typeof consolidateMaterials === 'function') consolidateMaterials();
        _cleanOrphanLayerRefs();

        if (sharedToken && typeof Share !== 'undefined') {
            var shared = Share.applyToState(sharedToken);
            State.tab = 'calc';
            Router.clearParams();
            render();
            if (_readyToCalc()) doCalcSilent();
            if (shared) setTimeout(function () { Share.showImportNotice(shared); }, 400);
        } else {
            refreshAfterSync();
        }
    } catch(e) {
        console.error('\u274C Init error:', e);
        if (!DB.materials || !DB.materials.length) DB.materials = DEFAULT_MATERIALS.slice();
        if (!DB.laminates) DB.laminates = DEFAULT_LAMINATES.slice();
        render();
    }
}

// ====================================================================
// 🧹 CLEAN ORPHAN REFERENCES — laminates referencing deleted materials
// ====================================================================
function _cleanOrphanLayerRefs() {
    var matIds = {};
    DB.materials.forEach(function(m) { matIds[String(m.id)] = true; });

    DB.laminates.forEach(function(lam) {
        if(!lam.layers) return;
        var hasOrphan = false;
        lam.layers.forEach(function(l) {
            if(l.mid !== null && !matIds[String(l.mid)]) {
                hasOrphan = true;
                l._orphan = true;       // flag it
                l._missingMid = l.mid;  // keep original for display
            }
        });
        if(hasOrphan) lam._hasOrphans = true;
    });
}

// ====================================================================
// 🏭 MAT SOURCE CHANGE (Calculator)
// ====================================================================
