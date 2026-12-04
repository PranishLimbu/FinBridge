// Reads the master data in backend/reference-data/ and cleans it up for Firestore:
// provinces, districts, local bodies (municipalities) and occupations.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '../reference-data');

const PROVINCES = [
  { id: '1', name: 'Koshi', nameNe: 'कोशी' },
  { id: '2', name: 'Madhesh', nameNe: 'मधेश' },
  { id: '3', name: 'Bagmati', nameNe: 'बागमती' },
  { id: '4', name: 'Gandaki', nameNe: 'गण्डकी' },
  { id: '5', name: 'Lumbini', nameNe: 'लुम्बिनी' },
  { id: '6', name: 'Karnali', nameNe: 'कर्णाली' },
  { id: '7', name: 'Sudurpashchim', nameNe: 'सुदूरपश्चिम' },
];

// Districts whose names in the source file are ambiguous in a dropdown.
const DISTRICT_FIXES = {
  46: { name: 'Nawalparasi (Bardaghat Susta East)', nameNe: 'नवलपरासी (बर्दघाट सुस्ता पूर्व)' },
  58: { name: 'Nawalparasi (Bardaghat Susta West)', nameNe: 'नवलपरासी (बर्दघाट सुस्ता पश्चिम)' },
  57: { nameNe: 'रुकुम (पूर्व)' },
  67: { name: 'Western Rukum', nameNe: 'रुकुम (पश्चिम)' },
};

// The source file has 758 rows but Nepal has 753 local levels. Three Eastern Rukum bodies are
// repeated under Western Rukum, and two old names sit next to their renamed successors
// (the new name keeps the old CBS code).
const DROP_LOCAL_BODIES = new Set(['647', '648', '649']);
const RENAMED = { 1754: '100', 759: '131' }; // new id -> old id it replaces

const LOCAL_BODY_TYPES = [
  ['Sub-Metropolitan City', 'sub_metropolitan'],
  ['Metropolitan City', 'metropolitan'],
  ['Rural Municipality', 'rural_municipality'],
  ['Municipality', 'municipality'],
];

const clean = (s) => String(s).replace(/\s+/g, ' ').trim();

function readLocations() {
  const districtLines = fs.readFileSync(path.join(DATA_DIR, 'districts.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
  const districts = districtLines.map((line) => {
    const m = line.match(/^(\d+),([^,]+),([^,]+),(\d+),"?(\d+)"?$/);
    if (!m) throw new Error(`Cannot read district line: ${line}`);
    return {
      id: m[1], name: clean(m[2]), nameNe: clean(m[3]), provinceId: m[4], cbsCode: m[5], ...DISTRICT_FIXES[m[1]],
    };
  });

  const rows = fs.readFileSync(path.join(DATA_DIR, 'local_bodies.tsv'), 'utf8').trim().split(/\r?\n/).slice(1)
    .map((line) => {
      const [id, name, nameNe, districtId, code] = line.split('\t');
      return {
        id: id.replace(/,/g, ''),
        name: clean(name),
        nameNe: clean(nameNe),
        districtId: clean(districtId),
        cbsCode: code && clean(code) !== '[NULL]' ? clean(code) : null,
      };
    });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const replaced = new Set(Object.values(RENAMED));
  const localBodies = rows
    .filter((r) => !DROP_LOCAL_BODIES.has(r.id) && !replaced.has(r.id))
    .map((r) => {
      const name = r.name.replace(/ Gaunpalika$/, ' Rural Municipality');
      const type = LOCAL_BODY_TYPES.find(([suffix]) => name.endsWith(suffix))?.[1] || 'municipality';
      const cbsCode = r.cbsCode || byId.get(RENAMED[r.id])?.cbsCode || null;
      return { ...r, name, type, cbsCode };
    });
  return { provinces: PROVINCES, districts, localBodies };
}

// Splits one CSV line, keeping commas that are inside double quotes.
function splitCsv(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && quoted && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function readOccupations() {
  const lines = fs.readFileSync(path.join(DATA_DIR, 'occupations.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
  const seen = new Set();
  return lines.map(splitCsv).map(([code, name], i) => {
    if (!code || !name) throw new Error(`occupations.csv line ${i + 2} needs a code and a name`);
    const id = code.toUpperCase();
    if (seen.has(id)) throw new Error(`occupations.csv has the code ${id} twice`);
    seen.add(id);
    // `order` keeps the file's order (common choices first) for the dropdown.
    return { id, name, order: i + 1, active: true };
  });
}

module.exports = { readLocations, readOccupations };
