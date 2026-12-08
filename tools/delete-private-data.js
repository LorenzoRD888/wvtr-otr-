// =====================================================================
// One-off clean-up: deletes the PRIVATE data that older versions of the
// site stored in Firestore and that the new version no longer uses:
//
//   companies/**      company databases (materials, laminates, members)
//   companyCodes/**   access codes
//   users/**          personal cloud laminates
//
// The public community collection `materials` and `pending_conditions`
// are NOT touched.
//
// THIS IS PERMANENT. Export a backup first if you might need the data:
//   gcloud firestore export gs://<bucket> --collection-ids=companies,users
//
// Usage (from your computer):
//   1. Firebase console → Project settings → Service accounts →
//      "Generate new private key" → save as tools/service-account.json
//      (never commit or upload this file)
//   2. cd tools && npm init -y && npm i firebase-admin
//   3. node delete-private-data.js           → dry run: counts only
//      node delete-private-data.js --delete  → deletes
// =====================================================================
const admin = require('firebase-admin');
const path = require('path');

admin.initializeApp({
  credential: admin.credential.cert(require(path.join(__dirname, 'service-account.json')))
});
const db = admin.firestore();
const DELETE = process.argv.includes('--delete');
const COLLECTIONS = ['companies', 'companyCodes', 'users'];

async function countTree(ref) {
  let n = 0;
  const docs = await ref.listDocuments();      // includes docs that only have subcollections
  for (const d of docs) {
    n++;
    for (const sub of await d.listCollections()) n += await countTree(sub);
  }
  return n;
}

(async () => {
  for (const name of COLLECTIONS) {
    const ref = db.collection(name);
    const n = await countTree(ref);
    console.log(`${name}: ${n} document(s) including subcollections`);
    if (DELETE && n > 0) {
      await db.recursiveDelete(ref);
      console.log(`  → deleted`);
    }
  }
  console.log(DELETE ? 'Done.' : 'Dry run only — add --delete to remove these collections permanently.');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
