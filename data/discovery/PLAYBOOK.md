# Weekly discovery — playbook

This is what the weekly scheduled task does. It finds new barrier films and
writes **candidates**; it never edits `materials.json` itself. The GitHub
Action `Ingest candidate films` then downloads each datasheet again, checks
every value row by row (`tools/ingest-candidates.mjs`) and publishes only the
films that pass, with the status "auto_extracted".

## 1. Prepare

- Work on the repository `LorenzoRD888/wvtr-otr-`, branch `main`.
- Read: `data/discovery/targets.md` (what to look for, in order),
  `data/candidates/SEEN.md` (grades already tried — never try them again),
  `data/candidates/README.md` (candidate format), the last 30 lines of
  `data/candidates/LOG.md`, and the list of names in `materials.json`.

## 2. Find up to 10 new grades

Work down `targets.md` **from the top**: spend most of the run on the
first target that still has grades to find, and move on only when it is
exhausted. At most **3 grades from the same manufacturer** per run, so the
database grows across companies. Before writing a candidate, open the
`tdsLink` once more to make sure the address works (no 404). For each grade:

- The datasheet must be on the **manufacturer's own website** (the domain
  must be in `data/manufacturers.json` for that company, or contain a
  distinctive word of the company name). Never a distributor, a reseller,
  a datasheet aggregator, a PDF host or a cache. If the official domain is
  not clear, skip the grade.
- It must print **numeric** WVTR/MVTR and/or OTR values with their unit,
  the film thickness and the test temperature and humidity.
- It must not already be in `materials.json` (compare names without ® ™)
  nor in `SEEN.md`.
- Prefer the metric version of a datasheet when there are two.

## 3. Read each datasheet

Open it and ask for the rows **verbatim**: the Thickness row, every
WVTR/MVTR row, every OTR/O₂ row, and the document code or date. Then write
`data/candidates/pending/<company>-<grade>.json` in the format of
`data/candidates/README.md`:

- `original.value` and `original.unit`: exactly as printed. `original.quote`:
  the row as printed.
- `value`: converted to the database unit at `thickness`:
  - WVTR in g/m²·day: g/100 in²·day × 15.5; g·mil/100 in²·day × 15.5 × 25.4 / thickness µm.
  - OTR in cm³/m²·day·atm: cc/100 in²·day × 15.5; per bar × 1.01325;
    per MPa × 0.101325; cc·20 µm/(m²·day·atm) × 20 / thickness µm.
  - °F to °C: 100 °F = 38 °C, 73 °F = 23 °C, 104 °F = 40 °C.
- One entry per thickness column. Use the thickness of that column.
- `family`: one of the families in the README; COC, PCTFE and other
  materials go under `Other` (or `Aclar`) with `_familyDetail`.
- `isMetallized` / `barrierCoating`: true for metallised, AlOx/SiOx,
  PVDC/PVOH/acrylic-coated or other barrier-coated films.
- `name`: the grade as printed by the manufacturer; add the thickness in
  brackets only when the datasheet is for one thickness and other
  thicknesses have their own sheets.
- Do not include a value whose unit, thickness or test conditions are not
  printed. Never estimate, average or fill in a value. If in doubt, leave
  the value out; if nothing is left, skip the grade.

Add one line per grade tried to `data/candidates/SEEN.md`
(`Company | Grade | candidate / skipped: reason | date`), including grades
skipped.

## 4. Publish the candidates

- Check every new file is valid JSON (`node -e "JSON.parse(...)"`).
- Do not change any other file.
- `git pull --rebase`, commit "Weekly discovery: N candidates (date)", push.
- Wait for the `Ingest candidate films` run to finish
  (`gh run list --workflow ingest-candidates.yml`), then `git pull` and read
  today's lines in `data/candidates/LOG.md`.

## 5. Report (in Italian)

A short message to Lorenzo: films added (name, company), films rejected with
the reason in plain words, films to retry, and anything that needs him (for
example a manufacturer whose datasheets are behind a login). No other text.
