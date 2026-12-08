# Release 2026-12-08 — deployment checklist

Do the steps **in this order**. Steps 1–4 must be done before (or together
with) uploading the new site files, otherwise community writes stop working.

## 1. Firebase: enable anonymous sign-in
Firebase console → project **wvtr-community** → Authentication → Sign-in method →
**Anonymous** → Enable.

## 2. Delete the private data stored by older versions
The private company databases and the personal cloud laminates were removed.
Their data is still in Firestore (`companies`, `companyCodes`, `users`) until you
delete it. **This is permanent** — export a backup first if needed.

```bash
cd tools
npm init -y && npm i firebase-admin
# download a service-account key: Project settings → Service accounts →
# Generate new private key → save as tools/service-account.json (never commit it)
node delete-private-data.js           # dry run: shows how many documents
node delete-private-data.js --delete  # deletes them
```
The new rules (step 3) already block all access to these collections, so the
data is unreachable from the site even before you delete it.

## 3. Publish the Firestore rules
Either paste `firestore.rules` into Firestore → Rules and press **Publish**, or

```bash
npm i -g firebase-tools && firebase login
firebase deploy --only firestore:rules
```

Before publishing, try these in the console **Rules Playground** (authenticated,
any uid):

| Simulated request | Expected |
|---|---|
| `get /materials/<any>` | allow |
| `create /materials/x` with `authorUid` = your uid and valid fields | allow |
| `update /materials/<doc of someone else>` changing `name` | **deny** |
| `update /materials/<doc>` with `usageCount` +1 and `lastUsageMonth` | allow |
| `update /materials/<doc>` with `usageCount` +5 | **deny** |
| `get /companies/<any>` | **deny** |
| `get /users/<any>/laminates/x` | **deny** |

## 4. Make yourself admin (to edit/delete any community material)
Open the site, open the browser console and copy the uid printed after
"🔐 Signed in anonymously, uid: …". In Firestore create the document
`admins/<that uid>` (any field, e.g. `name: "Lorenzo"`).
Note: the uid is per browser; repeat for each browser you administer from.

## 5. Upload the site files
Upload everything in this folder except `tests/`, `tools/`, `DEPLOY.md`,
`package.json`, `firebase.json`, `.firebaserc`, `firestore.rules` (they are
harmless if uploaded, just not needed on the web server).

**Delete from the server and from the folder** (no longer used):
- `js/render_patch.js` — merged into the module registry in `js/app.js`
- `js/home_patch.js`   — renamed to `js/home.js`
- `js/company.js`      — private company database removed
- `js/ads.js`          — ads moved from the calculator to the guide pages

On every future deploy bump `window.APP_VERSION` in `index.html`, so browsers
fetch the new versions of lazily loaded modules.

## 6. AdSense — new request for review
What changed to address the previous rejection ("ads on screens without
publisher content" + "low-value content"):
- **No ads on the calculator any more.** The tool pages load no ad code;
  `index.html` only has the `google-adsense-account` meta tag for ownership.
- **Ads only on the 10 guide pages and the guides index** (two units per
  article, labelled "Advertisement"). Guides are static HTML, readable without
  JavaScript.
- **The home page has a static introduction** (H1, description, links) that
  crawlers read even without running JavaScript.
- Trust pages: About, Privacy, Data sources & corrections, linked from every page.

Before requesting the review:
1. Upload the site and check that `https://wvtr-otr-calculator.com/guides/`
   and `/ads.txt` open.
2. AdSense → Ads → By site → turn **Auto ads OFF** (otherwise Google can
   still inject ads on the calculator).
3. AdSense → Privacy & messaging → publish the **GDPR consent message**
   (required in the EEA/UK).
4. Search Console → submit `sitemap.xml`; wait until the guides appear in
   `site:wvtr-otr-calculator.com/guides` (usually 1–3 weeks).
5. AdSense → Sites → wvtr-otr-calculator.com → **Request review**.
Optional: create an "In-article" ad unit and put its slot id in
`tools/build-guides.py` (AD_SLOT), then run `python3 tools/build-guides.py`.

## Editing guides
Edit or add files in `guides/src/` (first line = metadata comment), then run
`python3 tools/build-guides.py` to regenerate `guides/*.html`
(adds header, footer, ads, related guides and the index).

## Analytics (optional)
Create a GA4 property and put the Measurement ID (`G-…`) in
`js/analytics.js`. Without an ID nothing is loaded.

## Data verification and API (after editing materials.json or verified.js)
```bash
cd mcp && npm install && cd ..
node tools/verify-all.mjs   # checks every value against its source document → source-checks.js
node tools/build-api.mjs    # regenerates api/v1/*.json
```
Upload `source-checks.js` and `api/` with the site. The MCP server is in
`mcp/` (see `mcp/README.md`); it is not needed on the web server.

## 7. Run the tests (optional, needs Node 18+)
```bash
npm test
```
