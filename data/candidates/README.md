# Candidate films

New films found by the weekly discovery task. **Nothing here is published
until `tools/ingest-candidates.mjs` has read the manufacturer's datasheet
again and every check has passed** (see the header of that file).

- `pending/` — one JSON file per film, written by the discovery task.
- `accepted/` — films added to `materials.json`, with the evidence found.
- `rejected/` — films not added, with the reason.
- `LOG.md` — one line per film, newest at the bottom.
- `SEEN.md` — grades already tried, so they are not searched again.

## Candidate format

```json
{
  "name": "Product grade exactly as on the datasheet",
  "company": "Manufacturer (as in data/manufacturers.json when listed)",
  "family": "PET | PP | PE | PA | EVOH | PVDC | PVC | PLA | PVF | EVA | Glass | Aclar | Other",
  "_familyDetail": "optional: e.g. COC, PCTFE, AlOx-coated BOPET",
  "isMetallized": false,
  "barrierCoating": false,
  "tdsLink": "https://manufacturer.com/…/datasheet.pdf",
  "tdsSource": "Title of the datasheet, revision/date as printed",
  "wvtrValues": [
    { "value": 0.0, "thickness": 12, "temperature": 38, "humidity": 90, "testMethod": "ASTM F1249",
      "original": { "value": "0.03", "unit": "g/100 in²·day", "quote": "the line of the datasheet, verbatim" } }
  ],
  "otrValues": []
}
```

`value` is in the database unit (g/m²·day, cm³/m²·day·atm) at `thickness`
µm; `original` is what the datasheet prints. The ingest recomputes the
conversion and rejects the film if it does not match.
