// ====================================================================
// PROVENANCE.JS — where a material's values come from, and how much to
// trust them. ONE definition shared by the website (materials cards) and
// the MCP server / JSON API used by AI agents, so people and agents always
// see the same verification status.
//
// Statuses (from most to least reliable):
//   tds_checked            values compared line by line with the
//                          manufacturer's public datasheet (verified.js)
//   auto_extracted         read automatically from the manufacturer's
//                          datasheet and passed automatic checks; not
//                          reviewed by a person
//   manufacturer_declared  transcribed from a manufacturer document,
//                          not independently re-checked
//   unconfirmed            transcription not yet confirmed against the
//                          manufacturer's datasheet
//   indicative             NOT the manufacturer's figures: typical values
//                          for the material class
//   community              submitted by a site user, not checked
//   user                   added by the current user in their browser
// ====================================================================
(function (root) {

    var STATUS = {
        tds_checked: {
            label: 'TDS checked',
            trust: 'high',
            meaning: 'Values were compared line by line with the manufacturer’s public datasheet on the date given in checked_on.',
            agent_guidance: 'Reliable transcription. Cite the source document. The manufacturer’s current datasheet always prevails; it may have been revised after checked_on.'
        },
        auto_extracted: {
            label: 'Extracted automatically from the manufacturer’s datasheet',
            trust: 'medium',
            meaning: 'Values were read automatically from the datasheet at source_url and passed automatic checks (each number, its unit, thickness and test conditions found in the document; plausible for the material type). Not reviewed by a person.',
            agent_guidance: 'Likely correct, but machine-extracted and not reviewed by a person. Say so when you use them, cite source_url, and for any decision check the values against the datasheet.'
        },
        manufacturer_declared: {
            label: 'Values as declared by the manufacturer',
            trust: 'medium',
            meaning: 'Values were transcribed from the manufacturer’s document named in source_document, but have not been independently re-checked.',
            agent_guidance: 'Probably correct but not double-checked. For any decision, verify the values against source_url (use the verify_against_source tool when available) and say whether they matched.'
        },
        unconfirmed: {
            label: 'Values not yet confirmed against the manufacturer’s datasheet',
            trust: 'low',
            meaning: 'The transcription could not yet be confirmed against the manufacturer’s datasheet (for example the document was not publicly accessible).',
            agent_guidance: 'Do not present these values as confirmed. Tell the user they are unconfirmed and recommend checking the manufacturer’s datasheet.'
        },
        indicative: {
            label: 'Indicative values for this type of material — not from the manufacturer’s datasheet',
            trust: 'low',
            meaning: 'No public datasheet with barrier values was available for this product. The figures are typical for its material class.',
            agent_guidance: 'These are NOT the product’s own figures. Never attribute them to the manufacturer; describe them as typical class values only.'
        },
        community: {
            label: 'Submitted by a community user — not checked',
            trust: 'unverified',
            meaning: 'Entered by a user of the website. Not reviewed.',
            agent_guidance: 'Treat as unverified user input.'
        },
        user: {
            label: 'Added by you — stored only in this browser',
            trust: 'unverified',
            meaning: 'Created by the current user.',
            agent_guidance: 'User-provided data.'
        }
    };

    function normName(n) {
        return String(n || '').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    }

    function findVerified(name, table) {
        table = table || (typeof window !== 'undefined' && window.VERIFIED_MATERIALS) || null;
        if (!table || !name) return null;
        var key = normName(name);
        for (var k in table) if (normName(k) === key) return table[k];
        return null;
    }

    // First date in the source note: 2016-12-15, 2023-06, "Edition 06/23", "January 2023", or a year
    function sourceDate(src) {
        src = String(src || '');
        var m = src.match(/\b((?:19|20)\d\d-\d\d(?:-\d\d)?)\b/);
        if (m) return m[1];
        m = src.match(/Edition\s+(\d\d)\/(\d\d)\b/i);
        if (m) return '20' + m[2] + '-' + m[1];
        var months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
        m = src.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+((?:19|20)\d\d)\b/i);
        if (m) return m[2] + '-' + String(months.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0');
        m = src.match(/\b((?:19|20)\d\d)\b/);
        return m ? m[1] : null;
    }

    // Short public name of the source document (first sentence of the note)
    function sourceTitle(src) {
        src = String(src || '').replace(/\s+/g, ' ').trim();
        if (!src) return '';
        var cut = src.search(/[.;](\s|$)/);
        var t = cut > 10 ? src.slice(0, cut) : src;
        return t.length > 140 ? t.slice(0, 137) + '…' : t;
    }

    function safeUrl(u) {
        u = String(u || '').trim();
        return /^https?:\/\//i.test(u) ? u : '';
    }

    // m: material object. opts.verified: verified.js table (node); opts.isCommunity
    function classify(m, opts) {
        opts = opts || {};
        var src = String(m.tdsSource || '');
        var isComm = opts.isCommunity != null ? opts.isCommunity
                   : !!(m.isCommunity || String(m.id || '').indexOf('fb_') === 0);
        var official = m.isOfficial || opts.official;
        if (!official) return isComm ? 'community' : 'user';
        if (/NOT FROM TDS|class values?\b/i.test(src)) return 'indicative';
        if (/UNVERIFIED|not confirmed against|verify against (the )?official/i.test(src)) return 'unconfirmed';
        if (findVerified(m.name, opts.verified)) return 'tds_checked';
        if (m.autoExtracted && m.autoExtracted.date) return 'auto_extracted';
        return 'manufacturer_declared';
    }

    // Full, agent-readable provenance record
    function describe(m, opts) {
        opts = opts || {};
        var status = classify(m, opts);
        var s = STATUS[status];
        var v = status === 'tds_checked' ? findVerified(m.name, opts.verified) : null;
        var url = safeUrl(m.tdsLink);
        var checks = opts.sourceChecks || (typeof window !== 'undefined' && window.SOURCE_CHECKS) || {};
        var ac = checks[String(m.id)] || null;
        return {
            status: status,
            trust: s.trust,
            label: s.label,
            meaning: s.meaning,
            source_document: status === 'indicative' ? null : (sourceTitle(m.tdsSource) || null),
            source_date: status === 'indicative' ? null : sourceDate(m.tdsSource),
            source_url: url || null,
            source_url_note: m.tdsLinkNote || null,
            checked_on: v ? (v.date || null) : null,
            extracted_on: status === 'auto_extracted' ? m.autoExtracted.date : null,
            check_note: v ? (v.note || null) : null,
            automatic_check: ac ? {
                date: ac.date, result: ac.result, values_found: ac.found, values_total: ac.total, values_converted: ac.converted || 0,
                meaning: 'Numbers searched in the source document by an automatic tool; found means the number appears in the document, not that it was checked in context.'
            } : null,
            agent_guidance: s.agent_guidance,
            how_to_verify: url
                ? 'Open source_url and compare each value with the table for the same property, thickness, temperature and RH. Units may differ (1 g/100 in²·day = 15.5 g/m²·day).'
                : 'No public source link is available; ask the manufacturer for the datasheet.'
        };
    }

    var api = { STATUS: STATUS, classify: classify, describe: describe, findVerified: findVerified,
                normName: normName, sourceDate: sourceDate, sourceTitle: sourceTitle };
    root.Provenance = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
