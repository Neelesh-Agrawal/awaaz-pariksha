// Turns a pasted or uploaded class list into rows of { roll, name, height_cm?, weight_kg?, dob? }.
// Accepts one student per line: "14, Riya Sharma", "14<TAB>Riya Sharma", "14 Riya Sharma",
// "Riya Sharma, 14", and with details: "14, Riya Sharma, 142, 36, 12/03/2014" (roll, name,
// height in cm, weight in kg, date of birth). A header line ("Roll, Name, Height, Weight, Date of
// birth", in any order) is read to find the columns. Title lines above the first student, as in a
// printed PDF, are skipped. Details that are not given are left out (an update keeps the old ones).

const HEADER = /^\s*(roll(\s*no\.?|\s*number)?|s\.?\s*no\.?|sr\.?\s*no\.?)\s*[,\t;|\s]\s*(student\s*)?name\s*$/i;
const ROLL = /^[A-Za-z]?\d+[A-Za-z]?$/;
const SPLIT = /\s*[,\t;|]\s*/;

/** Which detail a header cell names, or ''. */
function columnOf(cell) {
  const c = String(cell || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!c) return '';
  if (/\b(dob|birth|born|birthday)\b/.test(c) || c === 'date') return 'dob';
  if (/\bheight\b|\bht\b/.test(c)) return 'height_cm';
  if (/\bweight\b|\bwt\b/.test(c)) return 'weight_kg';
  if (/\broll\b|^s ?no$|^sr ?no$|^no$|admission/.test(c)) return 'roll';
  if (/\bname\b/.test(c)) return 'name';
  return '';
}

/** A header row: names roll and name, and every cell is something we know or blank. */
function headerOf(parts) {
  const cols = parts.map(columnOf);
  if (!cols.includes('name') || !cols.includes('roll')) return null;
  if (parts.some((p, i) => p.trim() && !cols[i] && !/^(class|section|gender|sex)$/i.test(p.trim()))) return null;
  return cols;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const monthOf = (w) => MONTHS[String(w).slice(0, 4)] || MONTHS[String(w).slice(0, 3)] || 0;
const pad = (n) => String(n).padStart(2, '0');

/** A date of birth as YYYY-MM-DD, or null. Indian order (day first) for 12/03/2014. Also an Excel day number. */
export function parseDob(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return null;
  let y, m, d;
  let k;
  if ((k = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [y, m, d] = [k[1], k[2], k[3]].map(Number);
  else if ((k = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) [d, m, y] = [k[1], k[2], k[3]].map(Number);
  else if ((k = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]+([a-z]{3,9})\.?,?[\s\-/.]+(\d{4})$/)) && monthOf(k[2])) {
    d = Number(k[1]);
    m = monthOf(k[2]);
    y = Number(k[3]);
  } else if ((k = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/)) && monthOf(k[1])) {
    m = monthOf(k[1]);
    d = Number(k[2]);
    y = Number(k[3]);
  } else if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel stores dates as days since 30 Dec 1899.
    const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5);
    [y, m, d] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
  } else return null;
  if (y < 100) y += y > 50 ? 1900 : 2000;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (!m || t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  if (y < 1950 || t.getTime() > Date.now()) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const numberIn = (text) => {
  const k = String(text || '').trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(cm|kg|kgs|m|ft)?$/);
  return k ? { n: Number(k[1]), unit: k[2] || '' } : null;
};
/** Height in cm (a value in metres like 1.42 becomes 142), or null if it is not a sensible height. */
export function parseHeight(text) {
  const v = numberIn(text);
  if (!v) return null;
  const cm = v.unit === 'm' || (v.n > 0.4 && v.n < 2.6 && v.unit !== 'cm') ? v.n * 100 : v.n;
  return cm >= 40 && cm <= 250 ? Math.round(cm * 10) / 10 : null;
}
/** Weight in kg, or null if it is not a sensible weight. */
export function parseWeight(text) {
  const v = numberIn(text);
  if (!v || v.unit === 'cm' || v.unit === 'm') return null;
  return v.n >= 5 && v.n <= 250 ? Math.round(v.n * 10) / 10 : null;
}

export const DETAILS = ['height_cm', 'weight_kg', 'dob'];
/** True when a row would change something about this student (name or a detail it gives). */
export const rowChanges = (student, row) => student.name !== row.name || DETAILS.some((k) => row[k] !== undefined && String(row[k]) !== String(student[k] ?? ''));

/** Age in whole years on a day, from YYYY-MM-DD. */
export function ageOn(dob, now = new Date()) {
  const k = String(dob || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!k) return null;
  let a = now.getFullYear() - Number(k[1]);
  if (now.getMonth() + 1 < Number(k[2]) || (now.getMonth() + 1 === Number(k[2]) && now.getDate() < Number(k[3]))) a--;
  return a;
}

/** "12 Mar 2014" from YYYY-MM-DD. */
export const showDob = (dob) => {
  const k = String(dob || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return k ? `${Number(k[3])} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[Number(k[2]) - 1]} ${k[1]}` : '';
};

export function parseClassList(text) {
  const rows = [];
  const problems = [];
  const seen = new Set();
  let started = false; // lines above the first student (a PDF's title, a header) are headings, not mistakes
  let cols = null; // from a header row, when there is one
  String(text || '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      const raw = line.trim();
      if (!raw || /^[,\t;|\s]+$/.test(raw)) return;
      const cells = raw.split(/[,\t;|]/).map((x) => x.trim()); // one cell per separator: empty cells keep their place
      const parts = raw.split(SPLIT);
      const head = headerOf(cells);
      if (head) {
        // Columns matter only when there are details or the name comes first; a plain "Roll, Name" is just skipped.
        cols = head.some((c) => DETAILS.includes(c)) || head.indexOf('name') < head.indexOf('roll') ? head : null;
        return;
      }
      if (HEADER.test(raw)) return;
      let roll = '';
      let name = '';
      const extra = {}; // raw detail text by column
      if (cols) {
        cols.forEach((c, k) => {
          const v = (cells[k] || '').trim();
          if (c === 'roll') roll = v;
          else if (c === 'name') name = v;
          else if (c && v) extra[c] = v;
        });
        if (!ROLL.test(roll)) roll = '';
      }
      if (!cols || !roll || !name) {
        const p = parts.filter(Boolean);
        if (p.length >= 2) {
          if (ROLL.test(p[0])) {
            roll = p[0];
            // Trailing numbers and dates are details, in the order height, weight, date of birth.
            let end = p.length;
            const tail = [];
            while (end > 2 && (parseDob(p[end - 1]) || numberIn(p[end - 1]))) tail.unshift(p[--end]);
            name = p.slice(1, end).join(' ');
            const nums = [];
            for (const v of tail) {
              if (/[-/.]\d|[a-z]{3}/i.test(v) && parseDob(v) && !numberIn(v)) extra.dob = v;
              else nums.push(v);
            }
            if (nums[0] !== undefined) extra.height_cm = nums[0];
            if (nums[1] !== undefined) extra.weight_kg = nums[1];
            if (nums.length > 2) problems.push(`Line ${i + 1}: too many numbers after the name. Use roll, name, height, weight, date of birth.`);
          } else if (ROLL.test(p[p.length - 1])) {
            roll = p[p.length - 1];
            name = p.slice(0, -1).join(' ');
          }
        } else {
          const m = raw.match(/^([A-Za-z]?\d+[A-Za-z]?)[.)]?\s+(.+)$/);
          if (m) {
            roll = m[1];
            name = m[2];
          }
        }
      }
      name = name.replace(/\s+/g, ' ').trim();
      if (!roll || !name) {
        if (!started && !/^\d/.test(raw)) return;
        problems.push(`Line ${i + 1}: could not find both a roll number and a name in "${raw.slice(0, 60)}".`);
        return;
      }
      const key = roll.toUpperCase();
      if (seen.has(key)) {
        problems.push(`Line ${i + 1}: roll number ${roll} appears twice.`);
        return;
      }
      seen.add(key);
      started = true;
      const row = { roll: roll.toUpperCase(), name: name.slice(0, 120) };
      if (extra.height_cm) {
        const h = parseHeight(extra.height_cm);
        if (h == null) problems.push(`Line ${i + 1}: height "${extra.height_cm}" is not a height in cm (40 to 250).`);
        else row.height_cm = h;
      }
      if (extra.weight_kg) {
        const w = parseWeight(extra.weight_kg);
        if (w == null) problems.push(`Line ${i + 1}: weight "${extra.weight_kg}" is not a weight in kg (5 to 250).`);
        else row.weight_kg = w;
      }
      if (extra.dob) {
        const d = parseDob(extra.dob);
        if (!d) problems.push(`Line ${i + 1}: could not read the date of birth "${extra.dob}". Write it as DD/MM/YYYY.`);
        else row.dob = d;
      }
      rows.push(row);
    });
  return { rows, problems };
}
