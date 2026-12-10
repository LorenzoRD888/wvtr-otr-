# WVTR/OTR Calculator MCP server

Lets AI assistants (Claude, ChatGPT desktop, Cursor, …) use the WVTR/OTR Calculator
WVTR/OTR engine and materials database **with the provenance of every value**,
so the assistant can say how reliable a number is and check it against the
manufacturer's datasheet instead of trusting this site blindly.

## Tools

| Tool | What it does |
|---|---|
| `search_materials` | Find materials; each result shows its provenance status |
| `get_material` | Values (thickness, T, RH, test method) + source document, date, link, verification status, how to verify |
| `calculate_laminate` | Total WVTR/OTR (same engine as the website), resistance share and provenance per layer, warnings about unverified layers, laminate activation energy |
| `arrhenius_fit` | Ea with 95 % CI, fit quality, prediction with 95 % PI |
| `verify_against_source` | Downloads the datasheet (PDF or page) and checks value by value whether each number appears in it, with the surrounding text |

## Provenance statuses

| Status | Meaning | What the agent is told to do |
|---|---|---|
| `tds_checked` | Compared line by line with the public datasheet (date in `checked_on`) | Cite the source |
| `auto_extracted` | Read automatically from the datasheet and passed automatic checks; not reviewed by a person (date in `extracted_on`) | Say it is machine-extracted; check before decisions |
| `manufacturer_declared` | Transcribed, not double-checked | Verify with `verify_against_source` before relying on it, report the outcome |
| `unconfirmed` | Not yet confirmed against the datasheet | Say the values are unconfirmed |
| `indicative` | Typical class values, NOT the product's figures | Never attribute them to the manufacturer |

`automatic_check` (from `tools/verify-all.mjs`) adds the result of the last
automatic search of the numbers in the source document.

## Install (Claude Desktop)

```bash
cd mcp && npm install
```
Add to `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "barrierlab": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/kawci7-ceee-main-7/mcp/server.mjs"]
    }
  }
}
```
By default the server reads `materials.json`, `verified.js` and
`source-checks.js` from the site folder. Set `BARRIERLAB_REMOTE=1` to load
them from https://wvtr-otr-calculator.com instead (always the published data).

## Tests
```bash
cd mcp && npm test
```
