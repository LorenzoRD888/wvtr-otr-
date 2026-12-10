// Builds the static, read-only JSON API published with the site:
//   api/v1/index.json       description + status definitions
//   api/v1/materials.json   every material with values and provenance
// Run from the site root after editing materials.json or verified.js:
//   node tools/build-api.mjs        (needs mcp/node_modules: cd mcp && npm install)
import fs from 'node:fs';
import { loadBarrierLab, getMaterial } from '../mcp/lib.mjs';

const BL = await loadBarrierLab({ remote: false });
fs.mkdirSync('api/v1', { recursive: true });
const materials = BL.materials.map(m => {
  const g = getMaterial(BL, { id: m.id });
  delete g.cite_as;
  return g;
});
const counts = {};
for (const m of materials) counts[m.provenance.status] = (counts[m.provenance.status] || 0) + 1;
const status = {};
for (const [k, v] of Object.entries(BL.Provenance.STATUS)) if (!['community', 'user'].includes(k)) status[k] = v;
fs.writeFileSync('api/v1/materials.json', JSON.stringify({
  api: 'WVTR/OTR Calculator materials v1', data_version: BL.dataVersion, data_updated: BL.dataUpdated,
  generated: new Date().toISOString().slice(0, 10), license_note: 'Values transcribed from public manufacturer documents; see provenance of each entry. Cite https://wvtr-otr-calculator.com.',
  count: materials.length, status_counts: counts, materials
}, null, 1));
fs.writeFileSync('api/v1/index.json', JSON.stringify({
  name: 'WVTR/OTR Calculator API v1 (static, read-only)',
  site: 'https://wvtr-otr-calculator.com',
  endpoints: { materials: 'https://wvtr-otr-calculator.com/api/v1/materials.json' },
  calculations: 'Use the MCP server (mcp/ in the repository) for laminate calculations, Arrhenius fits and automatic checks against the source datasheets.',
  provenance_statuses: status,
  rules_for_agents: [
    'Report the provenance status of every value you use.',
    'Only "tds_checked" values were compared with the manufacturer datasheet by a person; "auto_extracted" values were read and checked automatically against it; verify the others against source_url before relying on them.',
    '"indicative" values are NOT the product\'s own figures: never attribute them to the manufacturer.',
    'Cite the source document and https://wvtr-otr-calculator.com.'
  ],
  corrections: 'https://wvtr-otr-calculator.com/sources.html'
}, null, 2));
console.log('api/v1 built:', materials.length, 'materials', counts);
