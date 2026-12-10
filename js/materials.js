// ====================================================================
// MATERIALS.JS
// Dependencies: engine.js, app.js, render.js
// ====================================================================

// ====================================================================
// APPLICATION TAXONOMY
// Each material belongs to one application domain. Used for filtering
// the DB view and (later) for restricting which materials can be picked
// in domain-specific modules (e.g. PV encapsulant selector pulls only
// materials with application='photovoltaic'+'neutral').
// ====================================================================
var APPLICATION_DOMAINS = [
    { key: 'pharma',       label: 'Pharma',         color: '#dc2626', bg: '#fee2e2', icon: '' },
    { key: 'food',         label: 'Food',           color: '#16a34a', bg: '#dcfce7', icon: '' },
    { key: 'photovoltaic', label: 'Photovoltaic',   color: '#d97706', bg: '#fef3c7', icon: '' },
    { key: 'neutral',      label: 'Neutral',        color: '#64748b', bg: '#f1f5f9', icon: '' }
];

// Map legacy values from JSON ('general', 'industrial', null) to the new taxonomy
function normalizeApplication(value) {
    if (!value) return 'neutral';
    var v = String(value).toLowerCase().trim();
    if (v === 'general' || v === 'industrial' || v === 'other') return 'neutral';
    if (v === 'pharma' || v === 'pharmaceutical') return 'pharma';
    if (v === 'food')         return 'food';
    if (v === 'photovoltaic' || v === 'pv' || v === 'solar') return 'photovoltaic';
    if (v === 'neutral')      return 'neutral';
    return 'neutral';
}

function getApplicationMeta(key) {
    var norm = normalizeApplication(key);
    for (var i = 0; i < APPLICATION_DOMAINS.length; i++) {
        if (APPLICATION_DOMAINS[i].key === norm) return APPLICATION_DOMAINS[i];
    }
    return APPLICATION_DOMAINS[3]; // fallback to neutral
}

// ====================================================================
// SOFT DELETE / TRASH  (persisted in localStorage)
// ====================================================================
var _matTrash = (function() {
    try { return JSON.parse(localStorage.getItem('wvtr_mat_trash') || '[]'); }
    catch(e) { return []; }
})();

function _saveTrash() {
    try { localStorage.setItem('wvtr_mat_trash', JSON.stringify(_matTrash)); }
    catch(e) { console.warn('Trash persist failed:', e); }
}

function softDeleteMat(matId) {
    var idx = DB.materials.findIndex(function(m){ return String(m.id) === String(matId); });
    if(idx < 0) return;
    var mat = DB.materials[idx];
    _matTrash.push(mat);
    _saveTrash();
    // Mark as dismissed so it won't be re-imported from Firebase/materials.json
    if(typeof dismissMaterial === 'function') dismissMaterial(mat);
    DB.materials.splice(idx, 1);
    DB.save();
    matApplyFilters();
    showTrashNotification(mat);
}

function restoreFromTrash(matId) {
    var idx = _matTrash.findIndex(function(m){ return String(m.id) === String(matId); });
    if(idx < 0) return;
    var mat = _matTrash[idx];
    _matTrash.splice(idx, 1);
    _saveTrash();
    // Remove from dismissed list so it won't be blocked
    if(typeof undismissMaterial === 'function') undismissMaterial(mat);
    DB.materials.push(mat);
    DB.save();
    matApplyFilters();
}

function showTrashNotification(mat) {
    var old = document.getElementById('trash-toast');
    if(old) old.remove();
    var toast = document.createElement('div');
    toast.id = 'trash-toast';
    toast.style.cssText = 'position:fixed;bottom:1.5rem;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:0.75rem 1.25rem;border-radius:10px;font-size:0.82rem;display:flex;align-items:center;gap:1rem;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,0.3)';
    toast.innerHTML =
        '<span>\uD83D\uDDD1\uFE0F <strong>' + _escHtml(mat.name) + '</strong> moved to trash</span>' +
        '<button onclick="restoreFromTrash(\'' + String(mat.id) + '\');this.closest(\'#trash-toast\').remove()" ' +
        'style="background:var(--primary);color:#fff;border:none;padding:0.3rem 0.75rem;border-radius:6px;cursor:pointer;font-size:0.78rem;font-weight:600">Undo</button>' +
        '<button onclick="this.closest(\'#trash-toast\').remove()" ' +
        'style="background:transparent;color:rgba(255,255,255,0.5);border:none;cursor:pointer;font-size:1rem;padding:0 0.25rem">\u00d7</button>';
    document.body.appendChild(toast);
    setTimeout(function(){ if(toast.parentNode) toast.remove(); }, 6000);
}

function showTrashPanel() {
    if(_matTrash.length === 0) { alert('The trash is empty.'); return; }
    var body = '<div style="font-size:0.8rem;color:var(--text-light);margin-bottom:0.75rem">Items in trash are recovered to your local database only.</div>';
    body += _matTrash.map(function(m) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;padding:0.6rem 0;border-bottom:1px solid var(--border)">' +
            '<span style="font-size:0.85rem;font-weight:500">' + _escHtml(m.name) + '</span>' +
            '<button class="btn btn-sm btn-success" onclick="restoreFromTrash(\'' + String(m.id) + '\');Modal.close();matApplyFilters()">Restore</button>' +
            '</div>';
    }).join('');
    Modal.open('Trash (' + _matTrash.length + ' items)', body, function(){ return true; });
}

// ====================================================================
// HTML ESCAPING HELPER
// ====================================================================
function _escHtml(str) {
    if(!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function _escAttr(str) {
    return _escHtml(str).replace(/\\/g, '\\\\');
}

// ====================================================================
// MATERIAL CONSOLIDATION — merge entries that differ only by thickness
// ====================================================================
function _extractBaseName(name) {
    if(!name) return '';
    // Remove trailing thickness patterns: "20 µm", "25 um", "12um", "100 micron"
    // Also remove trailing comma/space before it inside parentheses
    var cleaned = name
        .replace(/,?\s*\d+\.?\d*\s*(?:µm|um|μm|microns?)\s*\)?$/i, function(match, offset) {
            // If we're inside parentheses, close them
            var before = name.substring(0, offset);
            var openParen = (before.match(/\(/g) || []).length;
            var closeParen = (before.match(/\)/g) || []).length;
            if(openParen > closeParen) return ')';
            return '';
        })
        .replace(/\(\s*\)/, '')   // remove empty parentheses
        .replace(/,\s*\)/, ')')   // clean trailing comma in parens
        .trim();
    return cleaned;
}

function _valuesAreDuplicate(a, b) {
    return a.value === b.value && a.thickness === b.thickness &&
           a.temperature === b.temperature && a.humidity === b.humidity;
}

function _mergeValueArrays(target, source) {
    if(!source) return;
    source.forEach(function(sv) {
        var exists = target.some(function(tv){ return _valuesAreDuplicate(tv, sv); });
        if(!exists) target.push(JSON.parse(JSON.stringify(sv)));
    });
}

function consolidateMaterials() {
    var groups = {};
    var order = [];

    DB.materials.forEach(function(mat) {
        var baseName = _extractBaseName(mat.name);
        var company  = (mat.company || '').trim().toLowerCase();
        var family   = (mat.family || '').trim().toLowerCase();
        var key = baseName.toLowerCase() + '|||' + company + '|||' + family;

        if(!groups[key]) {
            groups[key] = { baseName: baseName, mats: [] };
            order.push(key);
        }
        groups[key].mats.push(mat);
    });

    var merged = [];
    var mergeCount = 0;

    order.forEach(function(key) {
        var group = groups[key];
        if(group.mats.length <= 1) {
            merged.push(group.mats[0]);
            return;
        }

        // Pick the primary: prefer shortest name or the one with most data
        var primary = group.mats.reduce(function(best, cur) {
            var bestVals = (best.wvtrValues||[]).length + (best.otrValues||[]).length + (best.co2Values||[]).length;
            var curVals  = (cur.wvtrValues||[]).length + (cur.otrValues||[]).length + (cur.co2Values||[]).length;
            return curVals > bestVals ? cur : best;
        });

        // Use the base name (without thickness)
        primary.name = group.baseName;

        // Merge all values from other entries
        group.mats.forEach(function(mat) {
            if(mat === primary) return;
            if(!primary.wvtrValues) primary.wvtrValues = [];
            if(!primary.otrValues)  primary.otrValues  = [];
            if(!primary.co2Values)  primary.co2Values  = [];
            _mergeValueArrays(primary.wvtrValues, mat.wvtrValues);
            _mergeValueArrays(primary.otrValues,  mat.otrValues);
            _mergeValueArrays(primary.co2Values,  mat.co2Values);

            // Merge validConditions
            if(mat.validConditions && mat.validConditions.length > 0) {
                if(!primary.validConditions) primary.validConditions = [];
                mat.validConditions.forEach(function(vc) {
                    var dup = primary.validConditions.some(function(pvc){
                        return pvc.temperature === vc.temperature && pvc.humidity === vc.humidity;
                    });
                    if(!dup) primary.validConditions.push(vc);
                });
            }

            // Merge hygroscopic data — keep non-zero values
            if(!primary.hygroscopicBetaWVTR && mat.hygroscopicBetaWVTR) {
                primary.hygroscopicBetaWVTR = mat.hygroscopicBetaWVTR;
                primary.hygroscopicRefRHWVTR = mat.hygroscopicRefRHWVTR;
            }
            if(!primary.hygroscopicBetaOTR && mat.hygroscopicBetaOTR) {
                primary.hygroscopicBetaOTR = mat.hygroscopicBetaOTR;
                primary.hygroscopicRefRHOTR = mat.hygroscopicRefRHOTR;
            }
            if(!primary.hygroscopicBetaCO2 && mat.hygroscopicBetaCO2) {
                primary.hygroscopicBetaCO2 = mat.hygroscopicBetaCO2;
                primary.hygroscopicRefRHCO2 = mat.hygroscopicRefRHCO2;
            }

            // Keep supplier info if primary lacks it
            if(!primary.supplierEmail && mat.supplierEmail) primary.supplierEmail = mat.supplierEmail;
            if(!primary.tdsLink && mat.tdsLink) primary.tdsLink = mat.tdsLink;
            if(!primary.density && mat.density) primary.density = mat.density;
            if(!primary.gwp && mat.gwp) primary.gwp = mat.gwp;
            if(primary.haze == null && mat.haze != null) primary.haze = mat.haze;
            if(!primary.meltingTemp && mat.meltingTemp) primary.meltingTemp = mat.meltingTemp;

            mergeCount++;
        });

        // Sort values by thickness for clarity
        ['wvtrValues','otrValues','co2Values'].forEach(function(k) {
            if(primary[k]) primary[k].sort(function(a,b){ return (a.thickness||0) - (b.thickness||0); });
        });

        merged.push(primary);
    });

    if(mergeCount > 0) {
        DB.materials = merged;
        DB.save();
        console.log('Consolidated: merged ' + mergeCount + ' duplicate entries');
    }
    return mergeCount;
}

// ====================================================================
// CONTACT SUPPLIER
// ====================================================================
function contactSupplier(matName, company, email) {
    if(!email) { alert('No supplier email available.'); return; }
    var subject = encodeURIComponent('Technical Data Request - ' + matName);
    var body = encodeURIComponent('Dear ' + (company || 'Supplier') + ',\n\nI am contacting you regarding "' + matName + '".\n\nBest regards');
    window.location.href = 'mailto:' + email + '?subject=' + subject + '&body=' + body;
}

// ====================================================================
// COMMUNITY SHARE
// ====================================================================
async function shareToCommunity(matId) {
    var mat = DB.materials.find(function(m){ return String(m.id) === String(matId); });
    if(!mat) return;
    if(!window.communityDB) { alert('Database not connected.'); return; }
    var btn = event && event.target ? event.target : null;
    if(btn) { btn.disabled = true; btn.textContent = '...'; }
    try {
        mat.author = mat.author || 'Community';
        var result = await window.saveToCommunity(mat);
        if(result.success) {
            mat.firebaseDocId = result.id;
            mat.isCommunity = true;
            mat._communitySourceId = String(mat.id);
            DB.save();
            matApplyFilters();
        } else {
            alert('Could not share: ' + result.error);
        }
    } catch(e) { alert('Error: ' + e.message); }
    finally {
        if(btn) { btn.disabled = false; btn.textContent = mat.firebaseDocId ? 'Update community' : 'Share with community'; }
    }
}

function submitToFirebaseById(matId) { shareToCommunity(matId); }

// ====================================================================
// PENDING CONDITION APPROVAL
// ====================================================================
async function savePendingCondition(mat, type, newEntry) {
    var valKey = { wvtr: 'wvtrValues', otr: 'otrValues', co2: 'co2Values' };
    var entry = { value: newEntry.value, thickness: newEntry.thickness,
        temperature: newEntry.temperature, humidity: newEntry.humidity,
        testMethod: newEntry.testMethod || '', pending: true };
    if(!mat[valKey[type]]) mat[valKey[type]] = [];
    mat[valKey[type]].push(entry);
    DB.save();
    matApplyFilters();
    if(window.communityDB && mat.firebaseDocId) {
        try {
            var pendingCol = window.fbCollection(window.communityDB, 'pending_conditions');
            if(window.fbAddDoc) {
                await window.fbAddDoc(pendingCol, {
                    materialName: mat.name, materialId: String(mat.id),
                    firebaseDocId: mat.firebaseDocId, type: type,
                    value: newEntry.value, thickness: newEntry.thickness,
                    temperature: newEntry.temperature, humidity: newEntry.humidity,
                    testMethod: newEntry.testMethod || '', pending: true,
                    submittedAt: new Date().toISOString()
                });
            }
        } catch(e) { console.warn('Pending Firebase save failed:', e); }
    }
}

// ====================================================================
// VERIFIED BADGE
// ====================================================================
function isVerifiedMaterial(mat) {
    return mat ? Provenance.findVerified(mat.name) : null;
}

// ====================================================================
// RELIABILITY VOTING
// ====================================================================
async function voteReliability(matId, voteType) {
    var matIdStr = String(matId);
    var mat = DB.materials.find(function(m){ return String(m.id) === matIdStr; });
    if(!mat) return;
    if(!mat.reliabilityVotes) mat.reliabilityVotes = { up: 0, down: 0 };
    var prevVote = hasUserVoted(matIdStr);
    var nextVote = prevVote === voteType ? null : voteType;   // same button again = remove vote

    function applyLocal(from, to) {
        if(from) mat.reliabilityVotes[from] = Math.max(0, (mat.reliabilityVotes[from] || 0) - 1);
        if(to)   mat.reliabilityVotes[to]   = (mat.reliabilityVotes[to] || 0) + 1;
        recordUserVote(matIdStr, to);
        DB.save();
        if(State.tab === 'materials') { matApplyFilters(); } else { renderContent(); }
    }

    applyLocal(prevVote, nextVote);   // optimistic UI

    var isCommunity = mat.firebaseDocId && mat.isCommunity === true;
    var key = isCommunity ? null : ratingKey(mat);
    if(isCommunity ? !window.castVote : !(key && window.castRating)) {
        if(!isCommunity && key) console.warn('Vote kept in this browser only: online votes not available');
        return;
    }
    try {
        // The server keeps one vote per user; it may know a different previous
        // vote than this browser (e.g. after clearing storage).
        if(isCommunity) {
            await window.castVote(mat.firebaseDocId, nextVote);
        } else {
            var r = await window.castRating(key, nextVote);
            if(r && r.counts) {   // server counts are the truth
                mat.reliabilityVotes = { up: r.counts.up, down: r.counts.down };
                recordUserVote(matIdStr, r.vote);
                DB.save();
                if(State.tab === 'materials') { matApplyFilters(); } else { renderContent(); }
            }
        }
    } catch(e) {
        console.warn('Vote not saved:', e);
        applyLocal(nextVote, prevVote);   // roll back
        alert('Your vote could not be saved (' + (e.code || e.message) + ').');
    }
}

// Firestore key for a built-in material: its name, normalised. Built-in
// materials (materials.json) are not documents in Firestore, so their votes
// live in the separate "ratings" collection.
function ratingKey(mat) {
    if(!mat || !mat.name || mat.isCommunity) return null;
    if(mat.isOfficial !== true && !Provenance.findVerified(mat.name)) return null;
    var k = mat.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
    return k ? 'm-' + k : null;
}

// Load the online counts of the built-in materials (called after Firebase start).
async function syncBuiltinRatings() {
    if(!window.loadRatings) return;
    var all = await window.loadRatings();
    if(!all) return;
    DB.materials.forEach(function(m) {
        var k = ratingKey(m);
        if(k && all[k]) m.reliabilityVotes = { up: all[k].up, down: all[k].down };
    });
}

function hasUserVoted(matId) {
    try { var v = JSON.parse(localStorage.getItem('wvtr_user_votes') || '{}'); return v[String(matId)] || null; }
    catch(e) { return null; }
}

function recordUserVote(matId, voteType) {
    try {
        var v = JSON.parse(localStorage.getItem('wvtr_user_votes') || '{}');
        if(voteType) v[String(matId)] = voteType; else delete v[String(matId)];
        localStorage.setItem('wvtr_user_votes', JSON.stringify(v));
    } catch(e) {}
}

function getReliabilityScore(mat) {
    if(!mat.reliabilityVotes) return null;
    var up = mat.reliabilityVotes.up || 0;
    var down = mat.reliabilityVotes.down || 0;
    var total = up + down;
    if(total === 0) return null;
    return Math.round((up / total) * 100);
}

// ====================================================================
// USAGE TRACKING
// ====================================================================
function getMonthlyStats() {
    var now = new Date();
    var currentMonth = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0');
    var stats = JSON.parse(localStorage.getItem('wvtr_monthly_stats') || '{}');
    if(stats.month !== currentMonth && stats.counts) {
        stats.prevTop3 = Object.entries(stats.counts).sort(function(a,b){ return b[1]-a[1]; }).slice(0,3)
            .map(function(e){ return { id: String(e[0]), count: e[1] }; });
        stats.counts = {};
    }
    stats.month = currentMonth;
    stats.counts = stats.counts || {};
    return stats;
}

async function recordMaterialUsage(matId) {
    if(!matId) return;
    var activeLayers = State.layers.filter(function(l){ return l.mid !== null; });
    if(activeLayers.length !== 1) return;
    var currentMonth = new Date().getFullYear() + '-' + String(new Date().getMonth()+1).padStart(2,'0');
    var mat = DB.materials.find(function(m){ return String(m.id) === String(matId); });
    if(mat) { mat.usageCount = (mat.usageCount || 0) + 1; mat.lastUsageMonth = currentMonth; }
    if(window.recordCommunityUsage && mat && mat.firebaseDocId) {
        try { await window.recordCommunityUsage(mat.firebaseDocId, currentMonth); }
        catch(e) { console.warn('Firebase usage sync failed:', e); }
    }
    if(State.tab === 'home') {
        setTimeout(function(){ if(typeof updateTop3UI === 'function') updateTop3UI(); }, 200);
    }
}




// ====================================================================
// BARRIER SECTION HELPER (card view — read only, no add button)
// ====================================================================
function _buildBarrierRows(vals, topTM) {
    if(!vals || vals.length === 0) return null;
    var rows = '';
    vals.forEach(function(v) {
        var condTemp = v.temperature != null ? v.temperature : '-';
        var condHum  = v.humidity    != null ? v.humidity    : '-';
        var condTM   = v.testMethod || topTM || '-';
        var isPending = !!v.pending;
        rows += '<tr style="border-bottom:' + (isPending ? 'none' : '1px solid var(--border-light,#f1f5f9)') + ';background:' + (isPending ? '#fefce8' : 'transparent') + '">' +
            '<td style="padding:4px 6px;font-weight:600;color:' + (isPending ? '#92400e' : 'var(--primary)') + ';font-family:monospace;font-size:0.8rem">' + v.value + '</td>' +
            '<td style="padding:4px 6px">' + v.thickness + ' \u00b5m</td>' +
            '<td style="padding:4px 6px">' + condTemp + (condTemp !== '-' ? '\u00b0C' : '') + '</td>' +
            '<td style="padding:4px 6px">' + condHum  + (condHum  !== '-' ? '%' : '') + '</td>' +
            '<td style="padding:4px 6px;color:var(--text-light);font-size:0.7rem;font-style:italic">' + _escHtml(condTM) + '</td>' +
            '</tr>';
        if(isPending) {
            rows += '<tr style="background:#fef9c3;border-bottom:1px solid #fcd34d">' +
                '<td colspan="5" style="padding:3px 8px">' +
                '<span style="font-size:0.68rem;color:#92400e;font-weight:600">PENDING</span>' +
                '<span style="font-size:0.68rem;color:#92400e;margin-left:6px">To be approved - visible only to you until admin review.</span>' +
                '</td></tr>';
        }
    });
    return rows;
}

function _barrierSection(label, unit, vals, topTM) {
    var rows = _buildBarrierRows(vals, topTM);
    var html = '<div style="margin:12px 0 6px">' +
        '<span style="font-size:0.7rem;font-weight:600;color:var(--text-light);text-transform:uppercase;letter-spacing:0.06em">' + label + '</span>' +
        '<span style="font-size:0.68rem;color:var(--text-light);font-weight:400"> - ' + unit + '</span>' +
        '</div>';
    if(rows) {
        html += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.75rem">' +
            '<thead><tr style="border-bottom:1px solid var(--border)">' +
            '<th style="text-align:left;padding:3px 6px;font-weight:600;color:var(--text-light)">Value</th>' +
            '<th style="text-align:left;padding:3px 6px;font-weight:600;color:var(--text-light)">Thickness</th>' +
            '<th style="text-align:left;padding:3px 6px;font-weight:600;color:var(--text-light)">Temp</th>' +
            '<th style="text-align:left;padding:3px 6px;font-weight:600;color:var(--text-light)">RH%</th>' +
            '<th style="text-align:left;padding:3px 6px;font-weight:600;color:var(--text-light)">Method</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    } else {
        html += '<div style="font-size:0.75rem;color:var(--text-light);font-style:italic;padding:4px 0">No ' + label + ' data available.</div>';
    }
    return html;
}

// ====================================================================
// DATA PROVENANCE — shared with the MCP server / API (js/provenance.js)
// ====================================================================
function verifiedTitle(v) {
    return 'Values checked against the manufacturer\u2019s public datasheet' + (v && v.date ? ' (' + v.date + ')' : '') +
           (v && v.note ? ' \u2014 ' + v.note : '');
}

function dataSourceHTML(m, isComm) {
    var p = Provenance.describe(m, { isCommunity: isComm });
    var colors = { tds_checked: '#166534', auto_extracted: '#1d4ed8', manufacturer_declared: 'var(--text)', unconfirmed: '#b45309',
                   indicative: '#b45309', community: '#6d28d9', user: 'var(--text)' };
    var lines = '<div style="font-weight:600;color:' + colors[p.status] + '">' +
                (p.status === 'tds_checked' ? '\u2713 ' : '') + _escHtml(p.label) + '</div>';
    if (p.status === 'indicative') {
        lines += '<div>No public datasheet with barrier values was available for this product; the figures are typical for its material class.</div>';
    } else if (p.status !== 'community' && p.status !== 'user') {
        if (p.source_document) lines += '<div>Source: ' + _escHtml(p.source_document) + (p.source_date ? ' <span style="white-space:nowrap">(' + _escHtml(p.source_date) + ')</span>' : '') + '</div>';
        else lines += '<div>Source: manufacturer\u2019s public technical documentation</div>';
    }
    if (p.extracted_on) lines += '<div style="color:#1d4ed8">Read automatically from the datasheet on ' + _escHtml(p.extracted_on) + '; every value, unit, thickness and test condition was found in the document. Not reviewed by a person.</div>';
    if (p.checked_on) lines += '<div style="color:#166534">Checked against the public datasheet on ' + _escHtml(p.checked_on) + (p.check_note ? ' \u2014 ' + _escHtml(p.check_note) : '') + '</div>';
    if (p.source_url_note) lines += '<div>Link: ' + _escHtml(p.source_url_note) + '</div>';
    if (p.automatic_check && p.automatic_check.values_total) {
        var ac = p.automatic_check;
        lines += '<div title="' + _escAttr(ac.meaning) + '">Automatic check (' + _escHtml(ac.date) + '): ' +
                 ac.values_found + ' of ' + ac.values_total + ' values found in the source document' +
                 (ac.values_converted ? ' (' + ac.values_converted + ' after unit conversion)' : '') + '</div>';
    } else if (p.automatic_check && p.automatic_check.result === 'generic_link') {
        lines += '<div>Automatic check (' + _escHtml(p.automatic_check.date) + '): the link points to a home page, not to the datasheet</div>';
    } else if (p.automatic_check && /unreachable|unreadable/.test(p.automatic_check.result)) {
        lines += '<div>Automatic check (' + _escHtml(p.automatic_check.date) + '): source document could not be read</div>';
    }
    if (p.status === 'community' && m.author) lines += '<div>Contributor: ' + _escHtml(m.author) + '</div>';
    if (m.isOfficial && isComm) lines += '<div>Additional rows may come from community contributions.</div>';
    return '<div class="mat-source">' + lines +
        '<div><a href="sources.html" target="_blank" rel="noopener" onclick="event.stopPropagation()">Data sources &amp; corrections</a></div></div>';
}

// ====================================================================
// MATERIAL CARD HTML
// ====================================================================
function matCardHTML(m, q) {
    var isComm   = !!(m.isCommunity || (m.id && String(m.id).startsWith('fb_')));
    var verified = isVerifiedMaterial(m);
    var relScore = getReliabilityScore(m);
    var userVote = hasUserVoted(m.id);
    var arrOk    = Engine.validateArrhenius(m).valid;
    var idStr    = String(m.id);
    var hasEmail = !!(m.supplierEmail && m.supplierEmail.trim());

    function hl(str) {
        if(!q || !str) return _escHtml(str) || '';
        var safe = _escHtml(str);
        var re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + ')','gi');
        return safe.replace(re,'<mark style="background:#fef08a;color:#713f12;padding:0 2px;border-radius:2px">$1</mark>');
    }

    function firstValPill(vals, label) {
        if(vals && vals.length > 0) {
            return '<span style="font-size:0.7rem;font-weight:600;color:var(--primary);background:var(--primary-light,#eff6ff);border:1px solid var(--primary-border,#bfdbfe);border-radius:4px;padding:1px 7px;white-space:nowrap">' + label + ' ' + vals[0].value + '</span> ';
        }
        return '<span style="font-size:0.7rem;color:var(--text-light);background:var(--bg-secondary,#f8fafc);border:1px solid var(--border);border-radius:4px;padding:1px 7px;white-space:nowrap">' + label + ' -</span> ';
    }

    // Show thickness count pill if multiple thicknesses
    var thicknesses = {};
    (m.wvtrValues||[]).concat(m.otrValues||[]).concat(m.co2Values||[]).forEach(function(v){
        if(v.thickness) thicknesses[v.thickness] = true;
    });
    var thickCount = Object.keys(thicknesses).length;

    var headerPills = firstValPill(m.wvtrValues,'WVTR') + firstValPill(m.otrValues,'OTR');
    if(m.co2Values && m.co2Values.length > 0) headerPills += firstValPill(m.co2Values,'CO2');
    if(thickCount > 1) {
        headerPills += '<span style="font-size:0.7rem;font-weight:500;color:#6366f1;background:#eef2ff;border:1px solid #c7d2fe;border-radius:4px;padding:1px 7px;white-space:nowrap">' + thickCount + ' thicknesses</span> ';
    }

    var badges = '';
    var appMeta = getApplicationMeta(m.application);
    badges += '<span class="badge" style="font-size:0.65rem;background:'+appMeta.bg+';color:'+appMeta.color+';border:1px solid '+appMeta.color+'33">'+appMeta.icon+' '+appMeta.label+'</span> ';
    if(isComm)         badges += '<span class="badge badge-purple" style="font-size:0.65rem">Community</span> ';
    if(verified && Provenance.classify(m) === 'tds_checked') badges += '<span class="badge-verified" title="' + _escAttr(verifiedTitle(verified)) + '">\u2713 TDS checked</span> ';
    if(m.autoExtracted && !isComm && Provenance.classify(m) === 'auto_extracted') badges += '<span class="badge" style="font-size:0.65rem;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe" title="Read automatically from the manufacturer\u2019s datasheet on ' + _escAttr(m.autoExtracted.date) + '; not reviewed by a person">Auto from TDS</span> ';
    if(typeof pfasBadgeHTML === 'function') badges += pfasBadgeHTML(m);
    if(m.isMetallized) badges += '<span class="badge badge-yellow" style="font-size:0.65rem">Metallized</span> ';
    if(arrOk)          badges += '<span class="badge badge-green" style="font-size:0.65rem">Arrhenius</span> ';

    var shareLabel = m.firebaseDocId ? 'Update community' : 'Share with community';
    var btns =
        '<button class="btn btn-sm btn-outline" onclick="event.stopPropagation();showMatModal(\'' + _escAttr(idStr) + '\')">Edit</button>' +
        '<button class="btn btn-sm btn-danger" onclick="event.stopPropagation();softDeleteMat(\'' + _escAttr(idStr) + '\')">Delete</button>' +
        '<button class="btn btn-sm ' + (m.firebaseDocId ? 'btn-success' : 'btn-primary') + '" onclick="event.stopPropagation();submitToFirebaseById(\'' + _escAttr(idStr) + '\')">' + shareLabel + '</button>' +
        '<button class="btn btn-sm btn-outline" ' +
            (hasEmail ? '' : 'style="opacity:0.4;cursor:not-allowed" title="No supplier email" ') +
            'onclick="event.stopPropagation();' +
            (hasEmail ? 'contactSupplier(\'' + _escAttr(m.name||'') + '\',\'' + _escAttr(m.company||'') + '\',\'' + _escAttr(m.supplierEmail||'') + '\')' : '') +
            '">Contact supplier</button>';

    var upStyle   = userVote === 'up'   ? 'background:var(--success-light);border-color:var(--success);color:var(--success)' : '';
    var downStyle = userVote === 'down' ? 'background:var(--danger-light);border-color:var(--danger);color:var(--danger)'   : '';
    var relLabel  = relScore !== null ? relScore + '%' : '-';
    var relClass  = relScore !== null ? (relScore >= 70 ? 'high' : relScore >= 40 ? 'medium' : 'low') : 'medium';

    var physItems = [];
    if(m.density)      physItems.push(['Density',      m.density + ' kg/m\u00b3']);
    if(m.meltingTemp)  physItems.push(['Melting temp',  m.meltingTemp + '\u00b0C' + (m.meltingTempMethod ? ' (' + _escHtml(m.meltingTempMethod) + ')' : '')]);
    if(m.gwp)          physItems.push(['GWP',           m.gwp + ' kg CO\u2082eq/kg']);
    if(m.haze != null) physItems.push(['Haze',          m.haze + (m.hazeUnit||'%')]);
    var physHTML = '';
    if(physItems.length > 0) {
        physHTML = '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:10px;padding-top:10px">' +
            '<div style="font-size:0.7rem;font-weight:600;color:var(--text-light);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px">Physical properties</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px">' +
            physItems.map(function(p){
                return '<div style="background:var(--bg-secondary,#f8fafc);border-radius:6px;padding:7px 10px">' +
                    '<div style="font-size:0.68rem;color:var(--text-light);margin-bottom:2px">' + p[0] + '</div>' +
                    '<div style="font-size:0.8rem;font-weight:600">' + p[1] + '</div></div>';
            }).join('') + '</div></div>';
    }

    var hygroItems = [];
    if(m.hygroscopicBetaWVTR > 0) hygroItems.push(['Beta WVTR', m.hygroscopicBetaWVTR + ' - ref ' + (m.hygroscopicRefRHWVTR||50) + '% RH']);
    if(m.hygroscopicBetaOTR  > 0) hygroItems.push(['Beta OTR',  m.hygroscopicBetaOTR  + ' - ref ' + (m.hygroscopicRefRHOTR ||50) + '% RH']);
    if(m.hygroscopicBetaCO2  > 0) hygroItems.push(['Beta CO2',  m.hygroscopicBetaCO2  + ' - ref ' + (m.hygroscopicRefRHCO2 ||50) + '% RH']);
    var hygroHTML = '';
    if(hygroItems.length > 0) {
        hygroHTML = '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:10px;padding-top:10px">' +
            '<div style="font-size:0.7rem;font-weight:600;color:var(--text-light);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px">Hygroscopic correction</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px">' +
            hygroItems.map(function(p){
                return '<div style="background:var(--bg-secondary,#f8fafc);border-radius:6px;padding:7px 10px">' +
                    '<div style="font-size:0.68rem;color:var(--text-light);margin-bottom:2px">' + p[0] + '</div>' +
                    '<div style="font-size:0.8rem;font-weight:600">' + p[1] + '</div></div>';
            }).join('') + '</div></div>';
    }

    return '<div class="material-item' + (verified ? ' verified-item' : '') + '" data-mat-name="' + _escAttr(m.name || '') + '" onclick="this.classList.toggle(\'expanded\')">' +
        '<div class="mat-header">' +
            '<div style="flex:1;min-width:0;overflow:hidden">' +
                '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
                    '<h3 style="margin:0;font-size:0.9rem;font-weight:600">' + hl(m.name) + '</h3>' +
                    '<span style="font-size:0.7rem;font-weight:400;color:var(--text-light)">[' + _escHtml(m.family||'?') + ']</span>' +
                    (m.company ? '<span style="font-size:0.7rem;color:var(--text-light)">- ' + hl(m.company) + '</span>' : '') +
                '</div>' +
                '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px">' + headerPills + badges + '</div>' +
            '</div>' +
            '<svg class="chevron" style="margin-left:8px;flex-shrink:0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>' +
        '</div>' +
        '<div class="mat-body"><div class="mat-body-content">' +
            '<div style="border-top:1px solid var(--border);padding-top:4px">' +
                _barrierSection('WVTR','g/m\u00b2\u00b7day', m.wvtrValues||[], m.testMethodWVTR||'') +
                '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:8px;padding-top:4px">' +
                _barrierSection('OTR','cc/m\u00b2\u00b7day\u00b7atm', m.otrValues||[], m.testMethodOTR||'') +
                '</div>' +
                ((m.co2Values && m.co2Values.length > 0) ?
                    '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:8px;padding-top:4px">' +
                    _barrierSection('CO\u2082TR','cc/m\u00b2\u00b7day\u00b7atm', m.co2Values||[], m.testMethodCO2||'') +
                    '</div>' : '') +
            '</div>' +
            physHTML + hygroHTML +
            '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:12px;padding-top:10px">' +
                '<div style="font-size:0.7rem;font-weight:600;color:var(--text-light);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px">Supplier</div>' +
                '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px">' +
                    (m.company ? '<div style="background:var(--bg-secondary,#f8fafc);border-radius:6px;padding:7px 10px"><div style="font-size:0.68rem;color:var(--text-light);margin-bottom:2px">Company</div><div style="font-size:0.8rem;font-weight:600">' + hl(m.company) + '</div></div>' : '') +
                    '<div style="background:var(--bg-secondary,#f8fafc);border-radius:6px;padding:7px 10px"><div style="font-size:0.68rem;color:var(--text-light);margin-bottom:2px">Contact email</div>' +
                        (m.supplierEmail ? '<div style="font-size:0.78rem;font-weight:500;color:var(--primary)">' + _escHtml(m.supplierEmail) + '</div>' : '<div style="font-size:0.75rem;color:var(--text-light);font-style:italic">Not available</div>') +
                    '</div>' +
                    '<div style="background:var(--bg-secondary,#f8fafc);border-radius:6px;padding:7px 10px"><div style="font-size:0.68rem;color:var(--text-light);margin-bottom:2px">TDS</div>' +
                        (safeUrl(m.tdsLink) ? '<a href="' + _escAttr(safeUrl(m.tdsLink)) + '" target="_blank" rel="nofollow noopener noreferrer" onclick="event.stopPropagation()" style="font-size:0.78rem;font-weight:500;color:var(--primary);text-decoration:none">View datasheet \u2197</a>' : '<div style="font-size:0.75rem;color:var(--text-light);font-style:italic">Not available</div>') +
                    '</div>' +
                '</div>' +
                dataSourceHTML(m, isComm) +
            '</div>' +
            '<div class="mat-actions" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-light,#f1f5f9)">' + btns + '</div>' +
            '<div class="mat-voting" style="margin-top:10px">' +
                '<div class="mat-voting-label"><span>Community reliability</span><span class="reliability-badge ' + relClass + '">' + relLabel + '</span></div>' +
                '<div class="mat-voting-buttons">' +
                    '<button class="btn btn-sm btn-outline" onclick="event.stopPropagation();voteReliability(\'' + _escAttr(idStr) + '\',\'up\')" style="' + upStyle + '" title="' + (userVote==='up'?'Remove vote':'Reliable') + '">+1</button>' +
                    '<button class="btn btn-sm btn-outline" onclick="event.stopPropagation();voteReliability(\'' + _escAttr(idStr) + '\',\'down\')" style="' + downStyle + '" title="' + (userVote==='down'?'Remove vote':'Unreliable') + '">-1</button>' +
                '</div>' +
            '</div>' +
        '</div></div></div>';
}

// ====================================================================
// FILTER + RENDER LIST
// ====================================================================
function matApplyFilters() {
    Engine.mode = State.mode;
    var q       = ((document.getElementById('ft-search')  ? document.getElementById('ft-search').value  : State.searchQuery) || '').trim().toLowerCase();
    var fc      = (document.getElementById('ft-company')  ? document.getElementById('ft-company').value  : '');
    var fperf   = (document.getElementById('ft-perf')     ? document.getElementById('ft-perf').value     : '');
    var fmethod = (document.getElementById('ft-method')   ? document.getElementById('ft-method').value   : '');
    var ffamily = (document.getElementById('ft-family')   ? document.getElementById('ft-family').value   : '');
    var fapp    = (document.getElementById('ft-app')      ? document.getElementById('ft-app').value      : '');
    var ftype   = (document.getElementById('ft-type')     ? document.getElementById('ft-type').value     : '');

    var chipsEl = document.getElementById('ft-chips');
    if(chipsEl) {
        var chips = [];
        if(fc)      chips.push({ label:'Supplier: '+fc,                     clear:"document.getElementById('ft-company').value='';matApplyFilters()" });
        if(fperf)   chips.push({ label:State.mode.toUpperCase()+': '+fperf, clear:"document.getElementById('ft-perf').value='';matApplyFilters()" });
        if(fmethod) chips.push({ label:'Method: '+fmethod,                  clear:"document.getElementById('ft-method').value='';matApplyFilters()" });
        if(ffamily) chips.push({ label:'Family: '+ffamily,                  clear:"document.getElementById('ft-family').value='';matApplyFilters()" });
        if(fapp) {
            var meta = getApplicationMeta(fapp);
            chips.push({ label:'Application: '+meta.icon+' '+meta.label,    clear:"document.getElementById('ft-app').value='';matApplyFilters()" });
        }
        if(ftype)   chips.push({ label:'Type: '+ftype,                      clear:"document.getElementById('ft-type').value='';matApplyFilters()" });
        chipsEl.innerHTML = chips.map(function(c){
            return '<span onclick="' + c.clear + '" style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:20px;background:var(--primary-light);color:var(--primary);font-size:0.72rem;font-weight:600;cursor:pointer">\u00d7 ' + _escHtml(c.label) + '</span>';
        }).join('');
    }

    var filtered = DB.materials.filter(function(m) {
        if(fc) { var hay = ((m.company||'')+' '+(m.name||'')).toLowerCase(); if(hay.indexOf(fc.toLowerCase()) < 0) return false; }
        if(fperf) {
            var val = State.mode === 'wvtr' ? ((m.wvtrValues&&m.wvtrValues[0])?m.wvtrValues[0].value:null) : ((m.otrValues&&m.otrValues[0])?m.otrValues[0].value:null);
            if(val === null) return false;
            if(fperf==='ultra' && !(val < 0.1))  return false;
            if(fperf==='high'  && !(val < 1))    return false;
            if(fperf==='med'   && !(val < 10))   return false;
            if(fperf==='low'   && !(val >= 10))  return false;
        }
        if(fmethod) { var tm = State.mode==='wvtr'?(m.testMethodWVTR||''):(m.testMethodOTR||''); if(tm.trim() !== fmethod) return false; }
        if(ffamily && m.family !== ffamily) return false;
        if(fapp && normalizeApplication(m.application) !== fapp) return false;
        if(ftype==='community' && !m.isCommunity) return false;
        if(ftype==='verified'  && !isVerifiedMaterial(m)) return false;
        if(ftype==='pfasfree'  && !(typeof getPfasStatus==='function' && getPfasStatus(m).verified)) return false;
        if(ftype==='metallized'&& !m.isMetallized) return false;
        if(ftype==='arrhenius' && !Engine.validateArrhenius(m).valid) return false;
        if(q) {
            var numRe = /^\s*(wvtr|otr|co2)\s*(<=|>=|<|>|=)\s*(-?[\d.]+(?:[eE][+-]?\d+)?)\s*$/i;
            var nm = q.match(numRe);
            if(nm) {
                var type2=nm[1].toLowerCase(), op=nm[2], thresh=parseFloat(nm[3]);
                var vals2 = type2==='wvtr'?(m.wvtrValues||[]):type2==='otr'?(m.otrValues||[]):(m.co2Values||[]);
                var found2 = vals2.some(function(v){
    var val = parseFloat(v.value);
    if(isNaN(val)) return false;
    if(op==='<')  return val < thresh;
    if(op==='>')  return val > thresh;
    if(op==='<=') return val <= thresh;
    if(op==='>=') return val >= thresh;
    if(op==='=')  return val == thresh;
    return false;
});
                if(!found2) return false;
            } else {
                var hay2 = (m.name+' '+(m.family||'')+' '+(m.company||'')+' '+(m.testMethodWVTR||'')+' '+(m.testMethodOTR||'')+' '+(m.testMethodCO2||'')).toLowerCase();
                if(hay2.indexOf(q) < 0) return false;
            }
        }
        return true;
    });

    filtered.sort(function(a,b){ return a.name.localeCompare(b.name); });

    var listEl  = document.getElementById('mat-list');
    var labelEl = document.getElementById('mat-result-label');
    if(labelEl) labelEl.innerHTML = 'Showing <strong>' + filtered.length + '</strong> of ' + DB.materials.length + ' materials';
    if(!listEl) return;
    if(filtered.length === 0) {
        listEl.innerHTML = '<div class="empty-state"><p>No materials match these filters</p></div>';
        return;
    }
    listEl.innerHTML = filtered.map(function(m){ return matCardHTML(m, q); }).join('');
}

function onMatSearch(val) {
    State.searchQuery = val || '';
    matApplyFilters();
}

// ====================================================================
// RENDER MATERIALS PAGE
// ====================================================================
function renderMaterials() {
    Engine.mode = State.mode;
    var currentLabel = State.mode === 'wvtr' ? 'WVTR' : 'OTR';
    var currentUnit  = State.mode === 'wvtr' ? 'g/m\u00b2\u00b7day' : 'cc/m\u00b2\u00b7day';

    var companies={}, methods={}, families={};
    DB.materials.forEach(function(m){
        if(m.company && m.company.trim()) companies[m.company.trim()] = true;
        var tm = State.mode==='wvtr'?(m.testMethodWVTR||''):(m.testMethodOTR||'');
        if(tm) methods[tm.trim()] = true;
        if(m.family) families[m.family] = true;
    });

    var compOpts = Object.keys(companies).sort().map(function(c){ return '<option value="'+_escAttr(c)+'">'+_escHtml(c)+'</option>'; }).join('');
    var methOpts = Object.keys(methods).sort().map(function(m){ return '<option value="'+_escAttr(m)+'">'+_escHtml(m)+'</option>'; }).join('');
    var famOpts  = Object.keys(families).sort().map(function(f){ return '<option value="'+_escAttr(f)+'">'+_escHtml(f)+'</option>'; }).join('');

    return '<div style="padding:0.25rem 0">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:8px">' +
            '<div style="font-size:1rem;font-weight:600">Materials <span class="badge badge-blue">' + DB.materials.length + '</span>' +
                ' <a href="materials/" style="font-size:0.78rem;font-weight:600;margin-left:0.5rem;color:var(--primary);text-decoration:none">Material pages \u2192</a></div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
                '<button class="btn btn-sm btn-primary" onclick="showMatModal()">+ Add material</button>' +
                '<button class="btn btn-sm btn-outline" onclick="showTrashPanel()" style="' + (_matTrash.length > 0 ? 'border-color:var(--danger);color:var(--danger)' : '') + '">' +
                    'Trash' + (_matTrash.length > 0 ? ' (' + _matTrash.length + ')' : '') + '</button>' +
            '</div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:0.75rem">' +
            '<div style="font-size:0.75rem;font-weight:600;color:var(--text-light);margin-bottom:0.6rem">Filters</div>' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:0.6rem">' +
                '<div class="form-group" style="margin:0"><label>Supplier</label>' +
                    '<select class="form-input" id="ft-company" onchange="matApplyFilters()" style="font-size:0.78rem"><option value="">All suppliers</option>' + compOpts + '</select></div>' +
                '<div class="form-group" style="margin:0"><label>' + currentLabel + ' level</label>' +
                    '<select class="form-input" id="ft-perf" onchange="matApplyFilters()" style="font-size:0.78rem">' +
                    '<option value="">Any</option>' +
                    '<option value="ultra">&lt; 0.1 ' + currentUnit + '</option>' +
                    '<option value="high">&lt; 1 ' + currentUnit + '</option>' +
                    '<option value="med">&lt; 10 ' + currentUnit + '</option>' +
                    '<option value="low">&gt; 10 ' + currentUnit + '</option></select></div>' +
                '<div class="form-group" style="margin:0"><label>Test method</label>' +
                    '<select class="form-input" id="ft-method" onchange="matApplyFilters()" style="font-size:0.78rem"><option value="">All methods</option>' + methOpts + '</select></div>' +
                '<div class="form-group" style="margin:0"><label>Family</label>' +
                    '<select class="form-input" id="ft-family" onchange="matApplyFilters()" style="font-size:0.78rem"><option value="">All families</option>' + famOpts + '</select></div>' +
                '<div class="form-group" style="margin:0"><label>Application</label>' +
                    '<select class="form-input" id="ft-app" onchange="matApplyFilters()" style="font-size:0.78rem">' +
                    '<option value="">All applications</option>' +
                    APPLICATION_DOMAINS.map(function(a){ return '<option value="'+a.key+'">'+a.icon+' '+a.label+'</option>'; }).join('') +
                    '</select></div>' +
                '<div class="form-group" style="margin:0"><label>Type</label>' +
                    '<select class="form-input" id="ft-type" onchange="matApplyFilters()" style="font-size:0.78rem">' +
                    '<option value="">All types</option>' +
                    '<option value="community">Community only</option>' +
'<option value="verified">TDS checked only</option>' +
'<option value="pfasfree">PFAS-free verified</option>' +
'<option value="metallized">Metallized only</option>' +
'<option value="arrhenius">Arrhenius ready</option></select></div>' +
            '</div>' +
            '<div id="ft-chips" style="display:flex;flex-wrap:wrap;gap:5px"></div>' +
        '</div>' +
        '<div style="position:relative;margin-bottom:0.75rem">' +
            '<input type="text" class="form-input" id="ft-search" style="padding-left:32px;font-size:0.82rem" ' +
                'placeholder="Search by name, supplier, value (e.g. wvtr &lt; 2)..." ' +
                'value="' + _escAttr(State.searchQuery) + '" oninput="onMatSearch(this.value)">' +
        '</div>' +
        '<div style="font-size:0.75rem;color:var(--text-light);margin-bottom:0.5rem;display:flex;justify-content:space-between;align-items:center">' +
            '<span id="mat-result-label">Showing <strong>' + DB.materials.length + '</strong> materials</span>' +
            '<span>WVTR \u2013 OTR \u2013 CO\u2082TR</span>' +
        '</div>' +
        '<div id="mat-list" style="display:flex;flex-direction:column;gap:6px"></div>' +
    '</div>';
}

// Consolidation UI button handler
function runConsolidation() {
    var count = consolidateMaterials();
    if(count > 0) {
        alert('Consolidated ' + count + ' duplicate entries. Materials have been merged by base name.');
        render();
    } else {
        alert('No duplicates found \u2014 all materials are already unique.');
    }
}

// ====================================================================
// MODAL BARRIER SECTION HELPER (with inline hygroscopic beta fields)
// ====================================================================
function _modalBarrierSection(type, mat, isCommMat, isDefaultMat, isHygro) {
    var labels  = { wvtr:'WVTR', otr:'OTR', co2:'CO\u2082TR' };
    var units   = { wvtr:'g/m\u00b2\u00b7day', otr:'cc/m\u00b2\u00b7day\u00b7atm', co2:'cc/m\u00b2\u00b7day\u00b7atm' };
    var valKeys = { wvtr:'wvtrValues', otr:'otrValues', co2:'co2Values' };
    var tmKeys  = { wvtr:'testMethodWVTR', otr:'testMethodOTR', co2:'testMethodCO2' };
    var betaKeys = { wvtr:'hygroscopicBetaWVTR', otr:'hygroscopicBetaOTR', co2:'hygroscopicBetaCO2' };
    var refRHKeys = { wvtr:'hygroscopicRefRHWVTR', otr:'hygroscopicRefRHOTR', co2:'hygroscopicRefRHCO2' };
    var ctmOpts = {
        wvtr: ['ASTM F1249','ISO 15106-3','ASTM E96','JIS K7129','MOCON PERMATRAN','DIN 53122'],
        otr:  ['ASTM D3985','ASTM D1927','ISO 15106-2','JIS K7126','MOCON OXTRAN'],
        co2:  ['ASTM D1434','ISO 15105-1','ISO 15105-2','MOCON']
    };
    var label  = labels[type];
    var unit   = units[type];
    var vals   = mat ? (mat[valKeys[type]] || []) : [];
    var topTM  = mat ? (mat[tmKeys[type]] || '') : '';
    var roData = isCommMat || isDefaultMat;
    var isRO   = isCommMat || isDefaultMat;

    var betaVal  = mat ? (mat[betaKeys[type]] || '') : '';
    var refRHVal = mat ? (mat[refRHKeys[type]] || 50) : 50;
    if(betaVal <= 0) betaVal = '';

    var hygroRO = isRO ? ' disabled readonly style="opacity:0.6;cursor:not-allowed;background:#f1f5f9"' : '';

    var tmOptsHTML = '<option value="">-- method --</option>';
    ctmOpts[type].forEach(function(t){ tmOptsHTML += '<option value="'+_escAttr(t)+'">'+_escHtml(t)+'</option>'; });

    var html = '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:14px;padding-top:12px">' +
        '<div style="font-size:0.72rem;font-weight:600;color:var(--text-light);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px">' +
            label + ' <span style="font-weight:400;text-transform:none;font-size:0.68rem">- ' + unit + '</span>' +
        '</div>';

    if(vals.length > 0) {
        html += '<div style="overflow-x:auto;margin-bottom:8px"><table style="width:100%;border-collapse:collapse;font-size:0.75rem">' +
            '<thead><tr style="border-bottom:1px solid var(--border)">' +
            '<th style="text-align:left;padding:3px 5px;color:var(--text-light);font-weight:600">Value</th>' +
            '<th style="text-align:left;padding:3px 5px;color:var(--text-light);font-weight:600">Thickness</th>' +
            '<th style="text-align:left;padding:3px 5px;color:var(--text-light);font-weight:600">Temp</th>' +
            '<th style="text-align:left;padding:3px 5px;color:var(--text-light);font-weight:600">RH%</th>' +
            '<th style="text-align:left;padding:3px 5px;color:var(--text-light);font-weight:600">Method</th>' +
            (roData ? '' : '<th></th>') +
            '</tr></thead><tbody id="mm-' + type + '-tbody">';
        vals.forEach(function(v, ri) {
            var condTemp = v.temperature != null ? v.temperature : '-';
            var condHum  = v.humidity    != null ? v.humidity    : '-';
            var condTM   = v.testMethod || topTM || '-';
            if(roData) {
                html += '<tr style="border-bottom:1px solid var(--border-light,#f1f5f9);background:#f8fafc">' +
                    '<td style="padding:4px 5px;font-weight:600;color:var(--primary);font-family:monospace">' + v.value + '</td>' +
                    '<td style="padding:4px 5px">' + v.thickness + ' \u00b5m</td>' +
                    '<td style="padding:4px 5px">' + condTemp + (condTemp!=='-'?'\u00b0C':'') + '</td>' +
                    '<td style="padding:4px 5px">' + condHum  + (condHum !=='-'?'%' :'') + '</td>' +
                    '<td style="padding:4px 5px;color:var(--text-light);font-size:0.7rem;font-style:italic">' + _escHtml(condTM) + '</td>' +
                    '</tr>';
            } else {
                var tmSelOpts = '<option value="">-- method --</option>';
                ctmOpts[type].forEach(function(t){
                    tmSelOpts += '<option value="'+_escAttr(t)+'"'+(condTM===t?' selected':'')+'>' + _escHtml(t) + '</option>';
                });
                if(condTM && condTM!=='-' && ctmOpts[type].indexOf(condTM)<0)
                    tmSelOpts += '<option value="'+_escAttr(condTM)+'" selected>'+_escHtml(condTM)+'</option>';
                html += '<tr style="border-bottom:1px solid var(--border-light,#f1f5f9)" id="mm-'+type+'-row-'+ri+'">' +
                    '<td style="padding:3px 4px"><input type="number" step="any" class="form-input mm-val" data-type="'+type+'" data-ri="'+ri+'" value="'+v.value+'" style="font-size:0.75rem;padding:3px 6px;width:70px"></td>' +
                    '<td style="padding:3px 4px"><input type="number" step="any" class="form-input mm-thick" data-type="'+type+'" data-ri="'+ri+'" value="'+v.thickness+'" style="font-size:0.75rem;padding:3px 6px;width:70px"></td>' +
                    '<td style="padding:3px 4px"><input type="number" step="any" class="form-input mm-temp" data-type="'+type+'" data-ri="'+ri+'" value="'+(v.temperature!=null?v.temperature:'')+'" placeholder="23" style="font-size:0.75rem;padding:3px 6px;width:55px"></td>' +
                    '<td style="padding:3px 4px"><input type="number" step="any" class="form-input mm-hum" data-type="'+type+'" data-ri="'+ri+'" value="'+(v.humidity!=null?v.humidity:'')+'" placeholder="50" style="font-size:0.75rem;padding:3px 6px;width:55px"></td>' +
                    '<td style="padding:3px 4px"><select class="form-input mm-method" data-type="'+type+'" data-ri="'+ri+'" style="font-size:0.72rem;padding:3px 5px">'+tmSelOpts+'</select></td>' +
                    '<td style="padding:3px 4px"><button type="button" style="border:none;background:none;color:var(--danger);cursor:pointer;font-size:0.85rem;padding:2px 5px" onclick="document.getElementById(\'mm-'+type+'-row-'+ri+'\').remove()">\u00d7</button></td>' +
                    '</tr>';
            }
        });
        html += '</tbody></table></div>';
    } else {
        html += '<div style="font-size:0.75rem;color:var(--text-light);font-style:italic;margin-bottom:8px">No ' + label + ' data yet.</div>';
    }

    // Add condition form
    html +=
        '<div style="background:var(--primary-light,#eff6ff);border:1px dashed var(--primary);border-radius:7px;padding:8px 10px;margin-top:4px">' +
        '<div style="font-size:0.68rem;font-weight:600;color:var(--primary);margin-bottom:6px">+ Add condition</div>' +
        (isCommMat ? '<div style="font-size:0.68rem;color:#92400e;background:#fef3c7;border-radius:4px;padding:4px 7px;margin-bottom:7px">Pending approval - visible in yellow until admin approves.</div>' : '') +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:5px;margin-bottom:5px">' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">' + label + ' value</label>' +
                '<input type="number" step="any" class="form-input" id="mm-'+type+'-new-val" placeholder="0" style="font-size:0.75rem;padding:3px 7px"></div>' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">Thickness (\u00b5m)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-'+type+'-new-thick" placeholder="0" style="font-size:0.75rem;padding:3px 7px"></div>' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">Test method</label>' +
                '<select class="form-input" id="mm-'+type+'-new-method" style="font-size:0.72rem;padding:3px 5px">' + tmOptsHTML + '</select></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">Temp (\u00b0C)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-'+type+'-new-temp" placeholder="23" style="font-size:0.75rem;padding:3px 7px"></div>' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">Humidity (%RH)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-'+type+'-new-hum" placeholder="50" style="font-size:0.75rem;padding:3px 7px"></div>' +
        '</div>' +
        '</div>';

    // Hygroscopic beta fields — inline inside each barrier section
    html += '<div class="mm-hygro-inline mm-hygro-inline-' + type + '" style="display:' + (isHygro ? 'block' : 'none') + ';background:#f0f9ff;border:1px solid #bae6fd;border-radius:7px;padding:8px 10px;margin-top:8px">' +
        '<div style="font-size:0.68rem;font-weight:600;color:#0369a1;margin-bottom:6px"> ' + label + ' hygroscopic correction</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">Beta (%/RH)</label>' +
                '<input type="number" step="0.001" class="form-input" id="mm-beta-'+type+'" value="'+betaVal+'" placeholder="e.g. 0.034"'+hygroRO+'></div>' +
            '<div class="form-group" style="margin:0"><label style="font-size:0.65rem">Reference RH (%)</label>' +
                '<input type="number" class="form-input" id="mm-refrh-'+type+'" value="'+refRHVal+'" placeholder="50"'+hygroRO+'></div>' +
        '</div>' +
        '<div style="font-size:0.62rem;color:#0369a1;margin-top:4px">Beta = % increase in ' + label + ' per 1% RH above reference.</div>' +
    '</div>';

    html += '</div>';

    return html;
}

function matModalHygroToggle() {
    var cb = document.getElementById('mm-hygroscopic');
    if(!cb) return;
    var show = cb.checked;
    // Show/hide all inline hygro fields
    document.querySelectorAll('.mm-hygro-inline').forEach(function(el) {
        el.style.display = show ? 'block' : 'none';
    });
}

// ====================================================================
// ADD / EDIT MATERIAL MODAL
// ====================================================================
function showMatModal(editId) {
    var mat = null;
    if(editId !== undefined && editId !== null) {
        for(var i=0; i<DB.materials.length; i++) {
            if(String(DB.materials[i].id) === String(editId)){ mat = DB.materials[i]; break; }
        }
    }

    var isDefaultMat = false;
    var isCommMat    = false;
    if(mat) {
        for(var di=0; di<DEFAULT_MATERIALS.length; di++) {
            if(DEFAULT_MATERIALS[di].id == mat.id){ isDefaultMat = true; break; }
        }
        isCommMat = !!(mat.isCommunity || (mat.id && String(mat.id).startsWith('fb_')));
    }

    var RO      = (isCommMat || isDefaultMat) ? ' disabled readonly style="opacity:0.6;cursor:not-allowed;background:#f1f5f9"' : '';
    var ROcheck = (isCommMat || isDefaultMat) ? ' disabled style="opacity:0.6;cursor:not-allowed"' : '';
    var tdsRO   = isDefaultMat               ? ' disabled readonly style="opacity:0.6;cursor:not-allowed;background:#f1f5f9"' : '';

    var familyOpts = '<option value="">Select family...</option>';
    for(var fam in POLYMER_FAMILIES){
        var sel = (mat && mat.family === fam) ? ' selected' : '';
        familyOpts += '<option value="'+_escAttr(fam)+'"'+sel+'>'+_escHtml(fam)+'</option>';
    }
    var metallizedCheck = mat && mat.isMetallized ? 'checked' : '';

    var banner = '';
    if(isCommMat) {
        banner = '<div style="background:#eff6ff;border:1.5px solid #bfdbfe;border-radius:8px;padding:0.6rem 0.9rem;margin-bottom:0.9rem">' +
            '<div style="font-size:0.82rem;font-weight:700;color:#1e40af">Community material</div>' +
            '<div style="font-size:0.72rem;color:#3b82f6;margin-top:0.2rem">Barrier data protected. You can add new conditions (pending approval) and edit email and TDS link.</div>' +
            '</div>';
    } else if(isDefaultMat) {
        banner = '<div style="background:#fef3c7;border:1.5px solid #fcd34d;border-radius:8px;padding:0.65rem 0.9rem;margin-bottom:0.9rem">' +
            '<div style="font-size:0.82rem;font-weight:700;color:#92400e">Built-in material</div>' +
            '<div style="font-size:0.72rem;color:#a16207;margin-top:0.2rem">Existing data protected. You can add new conditions below.</div>' +
            '</div>';
    }

    var isRO = isCommMat || isDefaultMat;
    var hasHygro = mat && (mat.hygroscopicBetaWVTR > 0 || mat.hygroscopicBetaOTR > 0 || mat.hygroscopicBetaCO2 > 0);

    var modalBody =
        banner +
        '<div class="form-group"><label>Name *</label><input type="text" class="form-input" id="mm-name" value="'+_escAttr(mat?mat.name:'')+'"'+RO+'></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">' +
            '<div class="form-group" style="margin:0"><label>Material family</label><select class="form-input" id="mm-family"'+RO+'>'+familyOpts+'</select></div>' +
            '<div class="form-group" style="margin:0"><label>Company name</label><input type="text" class="form-input" id="mm-company" value="'+_escAttr(mat?mat.company||'':'')+'" placeholder="e.g. DuPont, 3M..."'+RO+'></div>' +
            '<div class="form-group" style="margin:0"><label>Application</label>' +
                '<select class="form-input" id="mm-application"'+RO+'>' +
                APPLICATION_DOMAINS.map(function(a){
                    var sel = (normalizeApplication(mat?mat.application:'neutral') === a.key) ? ' selected' : '';
                    return '<option value="'+a.key+'"'+sel+'>'+a.icon+' '+a.label+'</option>';
                }).join('') +
                '</select></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">' +
            '<div class="form-group" style="margin:0"><label>Contact email <span style="font-size:0.65rem;color:var(--text-light)">(always editable)</span></label>' +
                '<input type="email" class="form-input" id="mm-email" value="'+_escAttr(mat&&mat.supplierEmail?mat.supplierEmail:'')+'" placeholder="supplier@company.com"></div>' +
            '<div class="form-group" style="margin:0"><label>TDS link <span style="font-size:0.65rem;color:var(--text-light)">(always editable)</span></label>' +
                '<input type="url" class="form-input" id="mm-tdslink" value="'+_escAttr(mat?mat.tdsLink||'':'')+'" placeholder="https://"'+tdsRO+'></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">' +
            '<div class="form-group" style="margin:0"><label>Density (kg/m\u00b3)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-density" value="'+(mat&&mat.density?mat.density:'')+'" placeholder="e.g. 1400"'+RO+'></div>' +
            '<div class="form-group" style="margin:0"><label>GWP (kg CO\u2082eq/kg)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-gwp" value="'+(mat&&mat.gwp?mat.gwp:'')+'" placeholder="e.g. 2.15"'+RO+'></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">' +
            '<div class="form-group" style="margin:0"><label>Haze (%)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-haze" value="'+(mat&&mat.haze!=null?mat.haze:'')+'" placeholder="e.g. 2.5"'+RO+'></div>' +
            '<div class="form-group" style="margin:0"><label>Melting temp (\u00b0C)</label>' +
                '<input type="number" step="any" class="form-input" id="mm-melting-temp" value="'+(mat&&mat.meltingTemp?mat.meltingTemp:'')+'" placeholder="e.g. 260"'+RO+'></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0">' +

        // Metallized card
        '<label for="mm-metallized" style="padding:12px 14px;background:#fefce8;border:1.5px solid #fcd34d;border-radius:10px;display:flex;align-items:flex-start;gap:10px;cursor:'+(isRO?'not-allowed':'pointer')+'">' +
            '<input type="checkbox" id="mm-metallized" '+metallizedCheck+ROcheck+' style="width:18px;height:18px;margin-top:2px;flex-shrink:0;cursor:'+(isRO?'not-allowed':'pointer')+'">' +
            '<div>' +
                '<div style="font-size:0.82rem;font-weight:700;color:#78350f">Metallized / Coated film</div>' +
                '<div style="font-size:0.72rem;color:#92400e;margin-top:2px;line-height:1.4">Barrier is independent of substrate thickness (AlOx, SiOx, Al foil)</div>' +
            '</div>' +
        '</label>' +

        // Hygroscopic card — toggles inline beta fields inside each barrier section
        '<label for="mm-hygroscopic" style="padding:12px 14px;background:#f0f9ff;border:1.5px solid #7dd3fc;border-radius:10px;display:flex;align-items:flex-start;gap:10px;cursor:'+(isRO?'not-allowed':'pointer')+'">' +
            '<input type="checkbox" id="mm-hygroscopic" '+(hasHygro?'checked':'')+
                (isRO ? ' disabled' : '') +
                ' onchange="matModalHygroToggle()"' +
                ' style="width:18px;height:18px;margin-top:2px;flex-shrink:0;cursor:'+(isRO?'not-allowed':'pointer')+(isRO?';opacity:0.6':'')+'">' +
            '<div>' +
                '<div style="font-size:0.82rem;font-weight:700;color:#0c4a6e">Hygroscopic material</div>' +
                '<div style="font-size:0.72rem;color:#075985;margin-top:2px;line-height:1.4">Barrier depends on relative humidity (EVOH, PA, cellulose)</div>' +
            '</div>' +
        '</label>' +

        '</div>' +

        // Each barrier section now includes its own beta fields inline
        _modalBarrierSection('wvtr', mat, isCommMat, isDefaultMat, hasHygro) +
        _modalBarrierSection('otr',  mat, isCommMat, isDefaultMat, hasHygro) +
        _modalBarrierSection('co2',  mat, isCommMat, isDefaultMat, hasHygro);

    Modal.open(
        editId !== undefined ? 'Edit Material' : 'Add Material',
        modalBody,
        function() {
            var name    = document.getElementById('mm-name').value.trim();
            if(!name){ alert('Enter material name'); return false; }
            var family        = document.getElementById('mm-family').value;
            var company       = document.getElementById('mm-company').value.trim();
            var application   = document.getElementById('mm-application') ? document.getElementById('mm-application').value : 'neutral';
            var tdsLink       = document.getElementById('mm-tdslink').value.trim();
            var supplierEmail = document.getElementById('mm-email') ? document.getElementById('mm-email').value.trim() : '';
            var density       = parseFloat(document.getElementById('mm-density').value) || null;
            var gwp           = parseFloat(document.getElementById('mm-gwp').value) || null;
            var hazeRaw       = parseFloat(document.getElementById('mm-haze').value);
            var haze          = isNaN(hazeRaw) ? null : hazeRaw;
            var meltingTemp   = parseFloat(document.getElementById('mm-melting-temp').value) || null;
            if(tdsLink && !tdsLink.startsWith('http')){ alert('TDS Link must start with http:// or https://'); return false; }
            var isMetallized  = document.getElementById('mm-metallized') ? document.getElementById('mm-metallized').checked : false;

            // Read beta from inline fields inside each barrier section
            var betaWVTR  = parseFloat(document.getElementById('mm-beta-wvtr').value)  || 0;
            var refRHWVTR = parseFloat(document.getElementById('mm-refrh-wvtr').value) || 50;
            var betaOTR   = parseFloat(document.getElementById('mm-beta-otr').value)   || 0;
            var refRHOTR  = parseFloat(document.getElementById('mm-refrh-otr').value)  || 50;
            var betaCO2   = parseFloat(document.getElementById('mm-beta-co2').value)   || 0;
            var refRHCO2  = parseFloat(document.getElementById('mm-refrh-co2').value)  || 50;

            // Community: only email + TDS saved; new conditions go to pending
            if(isCommMat && mat) {
                ['wvtr','otr','co2'].forEach(function(type) {
                    var nv  = parseFloat(document.getElementById('mm-'+type+'-new-val').value);
                    var nt  = parseFloat(document.getElementById('mm-'+type+'-new-thick').value);
                    var ntp = parseFloat(document.getElementById('mm-'+type+'-new-temp').value);
                    var nh  = parseFloat(document.getElementById('mm-'+type+'-new-hum').value);
                    var nm  = document.getElementById('mm-'+type+'-new-method').value.trim();
                    if(!isNaN(nv)&&nv>=0&&!isNaN(nt)&&nt>0&&!isNaN(ntp)&&!isNaN(nh)) {
                        var entry = { value:nv, thickness:nt, temperature:ntp, humidity:nh };
                        if(nm) entry.testMethod = nm;
                        savePendingCondition(mat, type, entry);
                    }
                });
                DB.updateMat(editId, { supplierEmail: supplierEmail, tdsLink: tdsLink });
                render();
                setTimeout(function(){
                    var t = document.createElement('div');
                    t.style.cssText = 'position:fixed;bottom:1.5rem;left:50%;transform:translateX(-50%);background:#92400e;color:#fff;padding:0.75rem 1.25rem;border-radius:10px;font-size:0.82rem;z-index:9999';
                    t.textContent = 'Condition saved \u2014 highlighted in yellow, pending admin approval.';
                    document.body.appendChild(t);
                    setTimeout(function(){ if(t.parentNode) t.remove(); }, 5000);
                }, 300);
                return true;
            }

            function collectRows(type) {
                var rows = [];
                var valEls   = document.querySelectorAll('.mm-val[data-type="'+type+'"]');
                var thickEls = document.querySelectorAll('.mm-thick[data-type="'+type+'"]');
                var tempEls  = document.querySelectorAll('.mm-temp[data-type="'+type+'"]');
                var humEls   = document.querySelectorAll('.mm-hum[data-type="'+type+'"]');
                var methEls  = document.querySelectorAll('.mm-method[data-type="'+type+'"]');
                for(var i=0; i<valEls.length; i++) {
                    var v=parseFloat(valEls[i].value), t=parseFloat(thickEls[i].value),
                        te=parseFloat(tempEls[i].value), h=parseFloat(humEls[i].value),
                        mt=methEls[i]?methEls[i].value.trim():'';
                    if(isNaN(v)||v<0||isNaN(t)||t<=0||isNaN(te)||isNaN(h)) continue;
                    var obj={value:v,thickness:t,temperature:te,humidity:h};
                    if(mt) obj.testMethod=mt;
                    rows.push(obj);
                }
                var nv=parseFloat(document.getElementById('mm-'+type+'-new-val').value);
                var nt=parseFloat(document.getElementById('mm-'+type+'-new-thick').value);
                var ntp=parseFloat(document.getElementById('mm-'+type+'-new-temp').value);
                var nh=parseFloat(document.getElementById('mm-'+type+'-new-hum').value);
                var nm=document.getElementById('mm-'+type+'-new-method').value.trim();
                if(!isNaN(nv)&&nv>=0&&!isNaN(nt)&&nt>0&&!isNaN(ntp)&&!isNaN(nh)) {
                    var e={value:nv,thickness:nt,temperature:ntp,humidity:nh};
                    if(nm) e.testMethod=nm;
                    rows.push(e);
                }
                return rows;
            }

            function collectReadOnlyPlusNew(type) {
                var existing = mat ? (mat[{wvtr:'wvtrValues',otr:'otrValues',co2:'co2Values'}[type]] || []) : [];
                var nv=parseFloat(document.getElementById('mm-'+type+'-new-val').value);
                var nt=parseFloat(document.getElementById('mm-'+type+'-new-thick').value);
                var ntp=parseFloat(document.getElementById('mm-'+type+'-new-temp').value);
                var nh=parseFloat(document.getElementById('mm-'+type+'-new-hum').value);
                var nm=document.getElementById('mm-'+type+'-new-method').value.trim();
                var rows=existing.slice();
                if(!isNaN(nv)&&nv>=0&&!isNaN(nt)&&nt>0&&!isNaN(ntp)&&!isNaN(nh)) {
                    var e={value:nv,thickness:nt,temperature:ntp,humidity:nh};
                    if(nm) e.testMethod=nm;
                    rows.push(e);
                }
                return rows;
            }

            var wvtrValues = isDefaultMat ? collectReadOnlyPlusNew('wvtr') : collectRows('wvtr');
            var otrValues  = isDefaultMat ? collectReadOnlyPlusNew('otr')  : collectRows('otr');
            var co2Values  = isDefaultMat ? collectReadOnlyPlusNew('co2')  : collectRows('co2');

            var matData = {
                name: name, family: family || getFamily(name), company: company,
                application: normalizeApplication(application),
                tdsLink: tdsLink, supplierEmail: supplierEmail, isMetallized: isMetallized,
                density: density, gwp: gwp, haze: haze, meltingTemp: meltingTemp,
                hygroscopicBetaWVTR: betaWVTR, hygroscopicRefRHWVTR: refRHWVTR,
                hygroscopicBetaOTR:  betaOTR,  hygroscopicRefRHOTR:  refRHOTR,
                hygroscopicBetaCO2:  betaCO2,  hygroscopicRefRHCO2:  refRHCO2,
                isHygroscopic: (betaWVTR > 0 || betaOTR > 0 || betaCO2 > 0),
                testMethodWVTR: mat ? mat.testMethodWVTR : '',
                testMethodOTR:  mat ? mat.testMethodOTR  : '',
                testMethodCO2:  mat ? mat.testMethodCO2  : '',
                wvtrValues: wvtrValues, otrValues: otrValues, co2Values: co2Values,
                validConditions: []
            };

            if(editId !== null && editId !== undefined) DB.updateMat(editId, matData);
            else DB.addMat(matData);
            render();
            return true;
        }
    );
}

// ====================================================================
// BULK IMPORT
// ====================================================================
function showBulkImport() {
    Modal.open('Bulk Import (CSV)',
        '<p style="font-size:.78rem;color:var(--text-light);margin-bottom:.75rem">' +
        '<strong>CSV format:</strong><br>' +
        'Name,Family,TestMethod,IsMetallized,WVTR_Value,WVTR_Thickness,OTR_Value,OTR_Thickness,Temp1,Hum1[,Temp2,Hum2,...]<br><br>' +
        '<strong>Example:</strong><br>PET,PET,ASTM F1249,false,1.0,500,150,500,23,50,38,50</p>' +
        '<div class="import-area"><textarea id="bulk-data" placeholder="PET,PET,ASTM F1249,false,1.0,500,150,500,23,50"></textarea></div>' +
        '<p style="font-size:.7rem;color:var(--text-light);margin-top:.5rem">Or <a href="#" onclick="document.getElementById(\'bulk-file\').click();return false">upload JSON</a>' +
        '<input type="file" id="bulk-file" accept=".json" style="display:none" onchange="importFile(this)"></p>',
        function(){
            var data = document.getElementById('bulk-data').value.trim();
            if(!data){ alert('Paste data first'); return false; }
            try {
                var lines = data.split('\n').filter(function(l){ return l.trim(); });
                var count = 0;
                for(var li=0; li<lines.length; li++){
                    var cols = lines[li].split(/,\s*|\t/).map(function(s){ return s.trim(); });
                    if(cols.length < 10) continue;
                    var name         = cols[0];
                    var family       = cols[1] || getFamily(cols[0]);
                    var testMethod   = cols[2] || '';
                    var isMetallized = (cols[3]||'').toLowerCase() === 'true';
                    var wvtr=parseFloat(cols[4])||0, wvtrT=parseFloat(cols[5])||0;
                    var otr =parseFloat(cols[6])||0, otrT =parseFloat(cols[7])||0;
                    var validConditions = [];
                    for(var i=8; i<cols.length; i+=2){
                        var te=parseFloat(cols[i]), h=parseFloat(cols[i+1]);
                        if(!isNaN(te)&&!isNaN(h)) validConditions.push({temperature:te,humidity:h});
                    }
                    if(name && validConditions.length > 0){
                        DB.addMat({ name:name, family:family, testMethod:testMethod, isMetallized:isMetallized,
                            wvtrValues:[{value:wvtr,thickness:wvtrT}], otrValues:[{value:otr,thickness:otrT}],
                            co2Values:[], validConditions:validConditions });
                        count++;
                    }
                }
                alert('Imported ' + count + ' materials');
                // Auto-consolidate after bulk import
                consolidateMaterials();
                render();
                return true;
            } catch(e){ alert('Import error: ' + e.message); return false; }
        }
    );
}

function importFile(input) {
    var file = input.files[0]; if(!file) return;
    var reader = new FileReader();
    reader.onload = function(e){
        try {
            var data = JSON.parse(e.target.result);
            if(data.materials){
                DB.importAll(JSON.stringify(data));
                alert('Imported ' + data.materials.length + ' materials');
                consolidateMaterials();
                Modal.close();
                render();
            }
        } catch(err){ alert('File import error: ' + err.message); }
    };
    reader.readAsText(file);
}

// ====================================================================
// EXTERNAL materials.json LOADER
// ====================================================================
async function loadExternalMaterialsDB() {
    try {
        var res = await fetch('materials.json');
        if(!res.ok) throw new Error('HTTP ' + res.status);
        var data = await res.json();
        var externalMats = Array.isArray(data) ? data : (data.materials || []);
        if(!externalMats.length) return;

        var existingByFirebaseId = {}, existingByName = {};
        DB.materials.forEach(function(m){
            if(m.firebaseDocId) existingByFirebaseId[m.firebaseDocId] = m;
            existingByName[m.name.trim().toLowerCase()] = m;
        });

        var addedCount = 0;
        externalMats.forEach(function(em){
            if(!em || !em.name) return;
            // Skip materials the user explicitly deleted
            if(typeof isDismissed === 'function' && isDismissed(em)) return;
            var nameLower = em.name.trim().toLowerCase();
            if(em.firebaseDocId && existingByFirebaseId[em.firebaseDocId]) {
    var ex = existingByFirebaseId[em.firebaseDocId];
    ex.isOfficial = true; if(em.tdsSource) ex.tdsSource = em.tdsSource; if(em.tdsLink) ex.tdsLink = em.tdsLink;
    if(em.hygroscopicBetaWVTR !== undefined) {
        ex.hygroscopicBetaWVTR=em.hygroscopicBetaWVTR; ex.hygroscopicRefRHWVTR=em.hygroscopicRefRHWVTR;
        ex.hygroscopicBetaOTR=em.hygroscopicBetaOTR;   ex.hygroscopicRefRHOTR=em.hygroscopicRefRHOTR;
        ex.hygroscopicBetaCO2=em.hygroscopicBetaCO2;   ex.hygroscopicRefRHCO2=em.hygroscopicRefRHCO2;
    }
    if(em.pfas !== undefined) ex.pfas = em.pfas;
    return;
}
           if(existingByName[nameLower]) {
    var exN = existingByName[nameLower];
    exN.isOfficial = true; if(em.tdsSource) exN.tdsSource = em.tdsSource; if(em.tdsLink) exN.tdsLink = em.tdsLink;
    if(em.firebaseDocId) exN.firebaseDocId = em.firebaseDocId;
    if(em.hygroscopicBetaWVTR !== undefined) {
        exN.hygroscopicBetaWVTR=em.hygroscopicBetaWVTR; exN.hygroscopicRefRHWVTR=em.hygroscopicRefRHWVTR;
        exN.hygroscopicBetaOTR=em.hygroscopicBetaOTR;   exN.hygroscopicRefRHOTR=em.hygroscopicRefRHOTR;
        exN.hygroscopicBetaCO2=em.hygroscopicBetaCO2;   exN.hygroscopicRefRHCO2=em.hygroscopicRefRHCO2;
    }
    if(em.pfas !== undefined) exN.pfas = em.pfas;
    return;
}
            var newMat = Object.assign({}, em);
            newMat.isOfficial = true;
            if(em.firebaseDocId) {
                var numericIds = DB.materials.map(function(m){ return typeof m.id==='number'?m.id:0; });
                newMat.id = (numericIds.length ? Math.max.apply(null,numericIds) : 0) + 1 + addedCount;
            }
            newMat.family           = em.family || getFamily(em.name);
            newMat.application      = normalizeApplication(em.application);
            newMat.isMetallized     = em.isMetallized || false;
            newMat.reliabilityVotes = em.reliabilityVotes || { up:0, down:0 };
            if(!newMat.co2Values) newMat.co2Values = [];
            DB.materials.push(newMat);
            existingByFirebaseId[newMat.firebaseDocId] = newMat;
            existingByName[nameLower] = newMat;
            addedCount++;
        });

        if(addedCount > 0) {
            DB.save();
            // Auto-consolidate after external load
            consolidateMaterials();
            render();
            console.log('materials.json: added ' + addedCount);
        }
    } catch(e) { console.log('materials.json not loaded:', e.message); }
}

// ====================================================================
// PUBLIC HELPER — filter DB by application domain
// ====================================================================
function getMaterialsByApplication(appKey, includeNeutral) {
    var norm = normalizeApplication(appKey);
    return DB.materials.filter(function(m) {
        var a = normalizeApplication(m.application);
        if (includeNeutral && a === 'neutral') return true;
        return a === norm;
    });
}

// ====================================================================
// PRESET LAMINATES — seeded once at first launch.
// Each preset references real material IDs from materials.json.
// Estimated WVTR/OTR values are placeholders; users can press "Load"
// in the Laminates DB to load any preset into the Calculator and get
// the real value computed by the series-resistance engine.
// ====================================================================
var PRESET_LAMINATES = [
    {
        name: 'Coffee pouch — high-barrier metallized',
        mode: 'wvtr',
        temperature: 23, humidity: 50,
        total: 0.08, totalThickness: 102,
        recyclable: false, monoStructure: false, layerCount: 3,
        layers: [
            { mid: 17, thick: 12 },   // PET 12µm
            { mid: 43, thick: 20 },   // Metallyte MM480 (BOPP met)
            { mid: 56, thick: 70 }    // PE Ethy-Lyte HD200
        ]
    },
    {
        name: 'Snack bag — BOPP/MET-BOPP/PE',
        mode: 'wvtr',
        temperature: 23, humidity: 50,
        total: 0.32, totalThickness: 75,
        recyclable: false, monoStructure: false, layerCount: 3,
        layers: [
            { mid: 24, thick: 20 },   // BOPP Bicor 25MB400
            { mid: 43, thick: 20 },   // Metallyte (met BOPP)
            { mid: 56, thick: 35 }    // PE
        ]
    },
    {
        name: 'Cheese pack — PET/EVOH/PE (high O₂ barrier)',
        mode: 'otr',
        temperature: 23, humidity: 50,
        total: 0.45, totalThickness: 90,
        recyclable: false, monoStructure: false, layerCount: 3,
        layers: [
            { mid: 17, thick: 12 },   // PET
            { mid: 3,  thick: 8 },    // EVOH F171B
            { mid: 56, thick: 70 }    // PE
        ]
    },
    {
        name: 'MAP fresh-meat tray lid — PA/EVOH/PE',
        mode: 'otr',
        temperature: 5,  humidity: 80,
        total: 0.85, totalThickness: 105,
        recyclable: false, monoStructure: false, layerCount: 3,
        layers: [
            { mid: 88, thick: 15 },   // FILMON BX (PA)
            { mid: 3,  thick: 10 },   // EVOH
            { mid: 56, thick: 80 }    // PE
        ]
    },
    {
        name: 'Pharma cold-form blister — Aclar laminate',
        mode: 'wvtr',
        temperature: 25, humidity: 60,
        total: 0.05, totalThickness: 90,
        recyclable: false, monoStructure: false, layerCount: 1,
        layers: [
            { mid: 91, thick: 90 }    // Aclar Rx160 (pharma)
        ]
    },
    {
        // Polybar PVdC 200/40: real datasheet value 0.75 g/m²·day @ 38°C/100% RH.
        // Converted to 25°C/60% RH using Ea≈35 kJ/mol and partial-pressure F_RH:
        //   F_T(38→25) ≈ 0.48, F_RH(38°C/100% → 25°C/60%) ≈ 0.27
        //   WVTR_eff ≈ 0.75 × 0.48 × 0.27 ≈ 0.097 → ~0.06 g/m²·day at 25°C/60%
        // Use a representative mid-range value of 0.06 g/m²·day for the preset.
        name: 'Pharma PVC/PVDC blister — 250/60',
        mode: 'wvtr',
        temperature: 25, humidity: 60,
        total: 0.06, totalThickness: 290,
        recyclable: false, monoStructure: false, layerCount: 1,
        layers: [
            { mid: 115, thick: 290 }  // Polybar PVdC 200/40
        ]
    },
    {
        name: 'Mono-PE pouch (recyclable)',
        mode: 'wvtr',
        temperature: 23, humidity: 50,
        total: 3.50, totalThickness: 100,
        recyclable: true, monoStructure: true, layerCount: 1,
        layers: [
            { mid: 56, thick: 100 }
        ]
    },
    {
        name: 'Mono-PP recyclable laminate — BOPP/CPP',
        mode: 'wvtr',
        temperature: 23, humidity: 50,
        total: 2.20, totalThickness: 50,
        recyclable: true, monoStructure: true, layerCount: 2,
        layers: [
            { mid: 24, thick: 20 },    // BOPP
            { mid: 151, thick: 30 }    // Cosmo HB Met CPP — same family PP
        ]
    },
    {
        name: 'Metallized PET pouch — PET/MET-PET/PE',
        mode: 'wvtr',
        temperature: 23, humidity: 50,
        total: 0.15, totalThickness: 79,
        recyclable: false, monoStructure: false, layerCount: 3,
        layers: [
            { mid: 17, thick: 12 },    // PET
            { mid: 18, thick: 12 },    // PET metallized
            { mid: 56, thick: 55 }     // PE
        ]
    },
    {
        name: 'Compostable PLA/cellulose pouch',
        mode: 'wvtr',
        temperature: 23, humidity: 50,
        total: 6.80, totalThickness: 65,
        recyclable: false, monoStructure: false, layerCount: 2,
        layers: [
            { mid: 114, thick: 25 },   // Ingeo PLA
            { mid: 191, thick: 40 }    // NatureFlex NKME (metallized cellulose)
        ]
    }
];

function loadPresetLaminates() {
    var KEY = 'wvtr_preset_lams_v1_loaded';

    // Validate that referenced materials exist; skip presets with missing layers
    var matIds = {};
    DB.materials.forEach(function(m) { matIds[String(m.id)] = true; });

    // Count how many presets are currently in DB (by name match)
    var presetNames = PRESET_LAMINATES.map(function(p){ return p.name.trim().toLowerCase(); });
    var existingPresets = DB.laminates.filter(function(l) {
        return presetNames.indexOf((l.name || '').trim().toLowerCase()) >= 0;
    }).length;

    // If the flag is set AND at least one preset is in DB, the user has either
    // them all or deleted some on purpose — don't re-seed.
    if (localStorage.getItem(KEY) && existingPresets > 0) return;

    var added = 0;
    PRESET_LAMINATES.forEach(function(p, idx) {
        var allValid = p.layers.every(function(L) { return matIds[String(L.mid)]; });
        if (!allValid) {
            console.warn('Preset skipped (missing material refs):', p.name);
            return;
        }
        var dupe = DB.laminates.some(function(l) {
            return (l.name || '').trim().toLowerCase() === p.name.trim().toLowerCase();
        });
        if (dupe) return;

        var lam = Object.assign({}, p, {
            id: Date.now() + idx,
            _preset: true
        });
        DB.laminates.push(lam);
        added++;
    });

    if (added > 0) {
        DB.save();
        console.log('🧪 Loaded ' + added + ' preset laminates');
    }
    localStorage.setItem(KEY, '1');
}

// ====================================================================
// APP INIT
// ====================================================================


// ====================================================================
// Open one material by name: Materials tab, filtered to it, card expanded.
// Used by the weekly report on the home page and by #/materials?q=<name>.
// ====================================================================
var _openMatPending = null;
function openMaterialByName(name) {
    if (!name) return;
    State.searchQuery = name;
    // Coming from another tab: the Materials post-render step opens it.
    if (State.tab !== 'materials') { _openMatPending = name; goTo('materials'); return; }
    _openMaterialNow(name);
}
function _openMaterialNow(name) {
    var input = document.getElementById('ft-search');
    if (input) input.value = name;
    matApplyFilters();
    var items = document.querySelectorAll('#mat-list .material-item');
    var hit = null;
    for (var i = 0; i < items.length; i++) if (items[i].getAttribute('data-mat-name') === name) { hit = items[i]; break; }
    hit = hit || items[0];
    if (hit) {
        hit.classList.add('expanded');
        setTimeout(function () { window.scrollTo({ top: hit.getBoundingClientRect().top + window.pageYOffset - 90, behavior: 'smooth' }); }, 60);
    }
}
