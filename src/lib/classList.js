// Turns a pasted class list into rows of { roll, name }.
// Accepts one student per line: "14, Riya Sharma", "14<TAB>Riya Sharma", "14 Riya Sharma",
// "Riya Sharma, 14", or a header line like "Roll, Name" (skipped). Title lines above the first
// student, as in a printed PDF, are skipped too.

const HEADER = /^\s*(roll(\s*no\.?|\s*number)?|s\.?\s*no\.?|sr\.?\s*no\.?)\s*[,\t;|\s]\s*(student\s*)?name\s*$/i;

export function parseClassList(text) {
  const rows = [];
  const problems = [];
  const seen = new Set();
  let started = false; // lines above the first student (a PDF's title, a header) are headings, not mistakes
  String(text || '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      const raw = line.trim();
      if (!raw || HEADER.test(raw)) return;
      let roll = '';
      let name = '';
      const parts = raw.split(/\s*[,\t;|]\s*/).filter(Boolean);
      if (parts.length >= 2) {
        if (/^[A-Za-z]?\d+[A-Za-z]?$/.test(parts[0])) {
          roll = parts[0];
          name = parts.slice(1).join(' ');
        } else if (/^[A-Za-z]?\d+[A-Za-z]?$/.test(parts[parts.length - 1])) {
          roll = parts[parts.length - 1];
          name = parts.slice(0, -1).join(' ');
        }
      } else {
        const m = raw.match(/^([A-Za-z]?\d+[A-Za-z]?)[.)]?\s+(.+)$/);
        if (m) {
          roll = m[1];
          name = m[2];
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
      rows.push({ roll: roll.toUpperCase(), name: name.slice(0, 120) });
    });
  return { rows, problems };
}
