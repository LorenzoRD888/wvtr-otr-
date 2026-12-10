#!/usr/bin/env node
// WVTR/OTR Calculator MCP server (stdio).
// Gives AI agents the same WVTR/OTR engine and curated datasheet database
// as https://wvtr-otr-calculator.com — with the provenance of every value,
// so an agent can tell the user how reliable each number is and check it
// against the manufacturer's datasheet itself.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadBarrierLab, searchMaterials, getMaterial, calculateLaminate, arrheniusFit, verifyAgainstSource } from './lib.mjs';

const INSTRUCTIONS = `WVTR/OTR Calculator: WVTR/OTR data and calculations for packaging films.
Every material carries a provenance record. Before using a value:
- "tds_checked": compared with the manufacturer's public datasheet on checked_on — cite the source.
- "auto_extracted": read automatically from the manufacturer's datasheet and passed automatic checks, not reviewed by a person — say so and check before decisions.
- "manufacturer_declared": transcribed but NOT double-checked — for decisions, run verify_against_source and tell the user whether the values matched.
- "unconfirmed": tell the user the values are unconfirmed.
- "indicative": NOT the product's own figures (typical class values) — never attribute them to the manufacturer.
Do not present these values as more certain than their status. Always cite (cite_as / source_url).
Results are engineering estimates; recommend measuring the final laminate for critical designs.`;

const BL = await loadBarrierLab();
const server = new McpServer({ name: 'barrierlab', version: '0.1.0' }, { instructions: INSTRUCTIONS });

const json = obj => ({ content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }] });

server.registerTool('search_materials', {
  title: 'Search materials',
  description: 'Search the WVTR/OTR Calculator database of packaging films and resins by name, manufacturer or family. Returns ids and the provenance status of each entry.',
  inputSchema: {
    query: z.string().describe('Words to match in name, manufacturer, family (e.g. "EVOH Kuraray", "BOPP metallised")'),
    family: z.string().optional().describe('Polymer family filter, e.g. PET, PP, PE, EVOH, PA, PVDC'),
    property: z.enum(['wvtr', 'otr', 'co2']).optional().describe('Only materials with data for this property'),
    status: z.enum(['tds_checked', 'auto_extracted', 'manufacturer_declared', 'unconfirmed', 'indicative']).optional(),
    limit: z.number().int().min(1).max(100).optional()
  },
  annotations: { readOnlyHint: true }
}, async args => json(searchMaterials(BL, args)));

server.registerTool('get_material', {
  title: 'Get material values and sources',
  description: 'All barrier values of one material (with thickness, temperature, RH and test method) plus its provenance: status, source document, date, link and how to verify.',
  inputSchema: { id: z.union([z.string(), z.number()]).describe('Material id or exact name') },
  annotations: { readOnlyHint: true }
}, async ({ id }) => json(getMaterial(BL, { id })));

server.registerTool('calculate_laminate', {
  title: 'Calculate laminate WVTR/OTR',
  description: 'Total WVTR or OTR of a multilayer film (series-resistance model, same engine as the website). Returns per-layer share of resistance, the provenance of each layer, warnings about unverified data and the laminate activation energy.',
  inputSchema: {
    mode: z.enum(['wvtr', 'otr']),
    layers: z.array(z.object({
      material: z.union([z.string(), z.number()]).describe('Material id or exact name'),
      thickness_um: z.number().positive()
    })).min(1).max(20),
    temperature_c: z.number().optional().describe('Test condition; must exist for all layers. Omit to list the available ones.'),
    humidity_pct: z.number().optional(),
    test_method: z.string().optional().describe('Only use data measured with this method, e.g. "ASTM F1249"')
  },
  annotations: { readOnlyHint: true }
}, async args => json(calculateLaminate(BL, args)));

server.registerTool('arrhenius_fit', {
  title: 'Arrhenius fit of one material',
  description: 'Activation energy with 95% confidence interval and fit quality from data at several temperatures (same RH); optional prediction with 95% prediction interval.',
  inputSchema: {
    id: z.union([z.string(), z.number()]),
    mode: z.enum(['wvtr', 'otr']),
    predict_at_c: z.number().optional()
  },
  annotations: { readOnlyHint: true }
}, async args => json(arrheniusFit(BL, args)));

server.registerTool('verify_against_source', {
  title: 'Check values against the manufacturer datasheet',
  description: 'Downloads the source document of a material (datasheet PDF or page) and checks, value by value, whether each number appears in it, with the surrounding text. Use it so you do not have to trust the WVTR/OTR Calculator transcription.',
  inputSchema: { id: z.union([z.string(), z.number()]) },
  annotations: { readOnlyHint: true, openWorldHint: true }
}, async ({ id }) => json(await verifyAgainstSource(BL, { id })));

await server.connect(new StdioServerTransport());
