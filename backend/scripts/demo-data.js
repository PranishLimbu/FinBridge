// Fictional demo data. Every person, account and amount here is illustrative.
const DEMO_BANK = 'Himalaya Partner Bank (fictional)';
const rs = (rupees) => rupees * 100; // money is stored in paisa

// Start of the current day in Nepal Time (UTC+05:45), as an ISO string.
function startOfNepalDay() {
  const offsetMs = (5 * 60 + 45) * 60 * 1000;
  const local = new Date(Date.now() + offsetMs);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - offsetMs).toISOString();
}

// Each agent's profile names its terminal (agents/{id}.terminalId); the app shows the
// terminal's name from this collection.
const TERMINALS = [
  { id: 'KTM-WARD-32', name: 'Koteshwor Point, Ward 32', district: 'Kathmandu', agentId: 'AGT-98412', active: true },
  { id: 'KAV-DHU-01', name: 'Dhulikhel Bazaar', district: 'Kavreplanchowk', agentId: 'AGT-77020', active: true },
];

const AGENTS = [
  {
    id: 'AGT-98412', name: 'Sita Sharma', role: 'agent', location: 'Koteshwor Point, Ward 32, Kathmandu',
    terminalId: 'KTM-WARD-32', supervisorId: 'SUP-001',
  },
  {
    id: 'AGT-77020', name: 'Ramesh Adhikari', role: 'agent', location: 'Dhulikhel Bazaar, Kavrepalanchok',
    terminalId: 'KAV-DHU-01', supervisorId: 'SUP-001',
  },
];

// id, first, middle, last, mobile, citizenship no, account no, balance (Rs), gender
const CUSTOMERS = [
  ['CUST-884101', 'Ram', 'Bahadur', 'Shrestha', '9841000001', '27-01-75-01234', '010201750004001', 35000, 'male'],
  ['CUST-884102', 'Hari', 'Bahadur', 'Thapa', '9851012347', '27-01-78-04912', '010201750004092', 25000, 'male'],
  ['CUST-884103', 'Sunita', null, 'Tamang', '9841234567', '27-02-70-11873', '010201750004311', 8200, 'female'],
  ['CUST-884104', 'Bikash', null, 'Shrestha', '9803456789', '25-03-75-22019', '010201750004587', 61000, 'male'],
  ['CUST-884105', 'Maya', 'Kumari', 'Gurung', '9812345670', '41-01-80-03321', '010201750004722', 1500, 'female'],
];

async function loadTerminals(db) {
  for (const { id, ...t } of TERMINALS) await db.collection('terminals').doc(id).set(t);
  return TERMINALS.length;
}

async function loadDemoData(db) {
  await loadTerminals(db);
  const now = new Date().toISOString();

  for (const a of AGENTS) {
    await db.collection('agents').doc(a.id).set({
      ...a,
      partnerBank: DEMO_BANK,
      status: 'active',
      failedPinAttempts: 0,
      float: { cash: rs(42500), opening: rs(42500), limit: rs(100000), minReserve: rs(10000) },
      floatDate: startOfNepalDay(),
      createdAt: now,
    });
  }
  await db.collection('agents').doc('SUP-001').set({
    name: 'Pratima Karki', role: 'supervisor', location: 'District Branch, Kathmandu', partnerBank: DEMO_BANK,
    status: 'active', failedPinAttempts: 0, createdAt: now,
  });

  for (const [id, first, middle, last, mobile, cit, acc, bal, gender] of CUSTOMERS) {
    const customer = {
      firstName: first,
      middleName: middle || undefined,
      lastName: last,
      nameLower: [first, middle, last].filter(Boolean).join(' ').toLowerCase(),
      gender,
      mobile,
      citizenshipNo: cit,
      occupationCode: 'AG',
      occupation: 'Agriculture, Farming, and Forestry',
      address: {
        province: 'Bagmati', district: 'Kavreplanchowk', municipality: 'Dhulikhel Municipality',
        ward: 4, districtId: '26', localBodyId: '313',
      },
      kycStatus: 'verified',
      createdByAgent: 'AGT-98412',
      createdAt: now,
    };
    Object.keys(customer).forEach((k) => customer[k] === undefined && delete customer[k]);
    await db.collection('customers').doc(id).set(customer);
    await db.collection('accounts').doc(acc).set({
      customerId: id, productName: 'Bachat Khata (Savings)', type: 'savings', balance: rs(bal), status: 'active', openedAt: now,
    });
  }
  return { agents: AGENTS.length + 1, customers: CUSTOMERS.length };
}

module.exports = { loadDemoData, loadTerminals };
