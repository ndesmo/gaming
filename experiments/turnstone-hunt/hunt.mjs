// Change-ringing logic for the turnstone flock. Places are 0-based here.
// Place notation: "x" swaps every adjacent pair; "16" keeps places 1 and 6
// (1-based) and swaps the rest in adjacent pairs.

export function parseNotation(pn) {
  // "x16x16" -> ["x","16","x","16"]
  const out = [];
  let i = 0;
  while (i < pn.length) {
    if (pn[i] === "x" || pn[i] === "-") { out.push("x"); i++; continue; }
    let s = "";
    while (i < pn.length && /[0-9]/.test(pn[i])) s += pn[i++];
    out.push(s);
  }
  return out;
}

export function applyChange(row, change) {
  const n = row.length;
  const keep = change === "x" ? new Set() : new Set([...change].map((c) => Number(c) - 1));
  const next = row.slice();
  let p = 0;
  while (p < n) {
    if (keep.has(p) || p + 1 >= n || keep.has(p + 1)) { p++; continue; }
    next[p] = row[p + 1];
    next[p + 1] = row[p];
    p += 2;
  }
  return next;
}

// Every row of one plain course of a method, starting and ending in rounds.
export function course(n, leadNotation) {
  const lead = parseNotation(leadNotation);
  const rounds = [...Array(n).keys()];
  const rows = [rounds];
  let row = rounds;
  for (let guard = 0; guard < 1000; guard++) {
    for (const ch of lead) {
      row = applyChange(row, ch);
      rows.push(row);
    }
    if (row.every((b, i) => b === i)) return rows;
  }
  throw new Error("method does not come round");
}

export function placeOf(row, bell) { return row.indexOf(bell); }

// The rule a player can hold in their head: keep moving one place per beat,
// stay twice at each end, then turn. Returns the predicted place sequence.
export function treblePathByRule(n, beats) {
  const path = [0];
  let p = 0, dir = 1, lay = 2; // rounds is the second of its two blows at lead
  for (let t = 1; t < beats; t++) {
    if ((p === 0 || p === n - 1) && lay < 2) { lay++; path.push(p); continue; }
    if (p === n - 1) dir = -1;
    if (p === 0) dir = 1;
    p += dir; lay = 1;
    path.push(p);
  }
  return path;
}

export const METHODS = {
  // name: [bells, lead place notation]. The player is always bell 0 (the treble).
  "Plain Hunt": [6, "x16x16x16x16x16x16"],
  "Plain Bob": [6, "x16x16x16x16x16x12"],
  "Cambridge Surprise": [6, "x36x14x12x36x14x56x14x36x12x14x36x12"],
};

// A "little" method: the treble only hunts to 4th place, so the simple rule breaks.
export const COUNTEREXAMPLES = {
  "Little Bob": [6, "x16x14x16x12"],
};

// The second dance: "treble bob". Step up, step back, step up, step up, in pairs
// across the row, then the same coming home. Surprise methods use it.
export function trebleBobPathByRule(n, beats) {
  const up = [];
  for (let a = 0; a < n; a += 2) up.push(a, a + 1, a, a + 1);
  const lead = [...up, ...up.slice().reverse()];
  return Array.from({ length: beats }, (_, t) => lead[t % lead.length]);
}
