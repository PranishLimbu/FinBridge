// Prepares the Firebase project for the FinBridge app, which talks to Firestore directly.
//
//   npm run firebase:setup            publish firestore.rules, create the demo logins,
//                                     load demo data and the address lists
//   npm run firebase:setup -- --reset same, but first DELETE every FinBridge collection
//                                     (customers, transactions, logs...) and start clean
//   npm run firebase:setup -- --reference-only
//                                     publish the rules and reload only the master data
//                                     (address lists, occupations, terminals); other data is untouched
//
// Uses the service-account key named in backend/.env (GOOGLE_APPLICATION_CREDENTIALS). Before the
// first run, enable Authentication -> Sign-in method -> Email/Password in the Firebase console.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { getSecurityRules } = require('firebase-admin/security-rules');
const { readLocations, readOccupations } = require('./reference-data');
const { loadDemoData, loadTerminals } = require('./demo-data');

const DEMO_PIN = '123456';
const COLLECTIONS = [
  'agents', 'customers', 'accounts', 'transactions', 'idempotency', 'auditLogs', 'smsOutbox',
  'eodReports', 'floatRequests', 'disputes', 'provinces', 'districts', 'localBodies', 'occupations', 'terminals',
];

// Same address the app signs in with (mobile/lib/api/api_client.dart, _email).
const emailFor = (agentId) => `${agentId.toLowerCase()}@finbridge.test`;

async function deleteCollection(db, name) {
  let total = 0;
  for (;;) {
    const snap = await db.collection(name).limit(400).get();
    if (snap.empty) return total;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
  }
}

// Writes documents 50 at a time so a long list does not open too many requests at once.
async function writeAll(db, collection, docs) {
  for (let i = 0; i < docs.length; i += 50) {
    await Promise.all(docs.slice(i, i + 50).map(({ id, ...doc }) => db.collection(collection).doc(id).set(doc)));
  }
}

async function loadReferenceData(db) {
  const { provinces, districts, localBodies } = readLocations();
  await writeAll(db, 'provinces', provinces);
  await writeAll(db, 'districts', districts);
  await writeAll(db, 'localBodies', localBodies);
  const occupations = readOccupations();
  await writeAll(db, 'occupations', occupations);
  const terminals = await loadTerminals(db);
  return { districts: districts.length, localBodies: localBodies.length, occupations: occupations.length, terminals };
}

async function upsertLogin(auth, agentId, role, name) {
  const props = { email: emailFor(agentId), password: DEMO_PIN, displayName: name, disabled: false };
  try {
    await auth.updateUser(agentId, props);
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
    await auth.createUser({ uid: agentId, ...props });
  }
  await auth.setCustomUserClaims(agentId, { role });
}

async function main() {
  const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  initializeApp({
    credential: keyFile ? cert(JSON.parse(fs.readFileSync(keyFile, 'utf8'))) : applicationDefault(),
    projectId: process.env.FIREBASE_PROJECT_ID,
  });
  const db = getFirestore();
  db.settings({ ignoreUndefinedProperties: true });

  const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  await getSecurityRules().releaseFirestoreRulesetFromSource(rules);
  console.log('Published firestore.rules.');

  if (process.argv.includes('--reference-only')) {
    const r = await loadReferenceData(db);
    console.log(`Loaded ${r.districts} districts, ${r.localBodies} municipalities, ${r.occupations} occupations`
      + ` and ${r.terminals} terminals.`);
    return;
  }

  if (process.argv.includes('--reset')) {
    for (const name of COLLECTIONS) {
      const n = await deleteCollection(db, name);
      if (n) console.log(`Deleted ${n} documents from ${name}.`);
    }
  }

  await loadDemoData(db);
  await loadReferenceData(db);
  const agents = await db.collection('agents').get();
  for (const doc of agents.docs) {
    const a = doc.data();
    await upsertLogin(getAuth(), doc.id, a.role, a.name);
  }
  console.log(`Logins ready for ${agents.docs.map((d) => d.id).join(', ')} (PIN ${DEMO_PIN} for the demo users).`);
  console.log('Demo customers, the address lists and the occupations are loaded.');
}

main().then(() => process.exit(0)).catch((err) => {
  if (err.code === 'auth/configuration-not-found') {
    console.error('Firebase Authentication is not set up yet. In the Firebase console open Authentication,'
      + ' click Get started, enable Email/Password, then run this again.');
  } else {
    console.error(err);
  }
  process.exit(1);
});
