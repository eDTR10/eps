import RAW from './objectCodes.data.js';

export const OBJECT_CODES = RAW.map(([code, name, group, cls]) => ({ code, name, group, cls }));
const BY_CODE = new Map(OBJECT_CODES.map(o => [o.code, o]));
export const findObjectCode = (code) => BY_CODE.get(String(code || '')) || null;

// Everyday words people type, mapped to words used in the official names. Add more here.
const ALIASES = {
  seminar: ['training'], workshop: ['training'], orientation: ['training'],
  laptop: ['technology'], computer: ['technology'],
  printer: ['printing', 'technology'], wifi: ['internet'], broadband: ['internet'],
  travel: ['traveling'], airfare: ['traveling'], gasoline: ['fuel'], diesel: ['fuel'],
  electric: ['electricity'], cellphone: ['mobile'], load: ['mobile'], courier: ['postage'],
  catering: ['representation'], meals: ['representation'], food: ['food', 'representation'],
  chair: ['furniture'], table: ['furniture'], tarpaulin: ['printing'],
  repair: ['repairs', 'maintenance'], vehicle: ['motor', 'transportation'],
  subscription: ['subscription'], license: ['software', 'subscription'],
  janitor: ['janitorial'], guard: ['security']
};
const STOP = new Set(['the', 'and', 'for', 'of', 'to', 'in', 'on', 'with', 'a', 'an',
  'expense', 'expenses', 'procurement', 'purchase', 'supply', 'delivery', 'services', 'service',
  'other', 'staff', 'dict', 'project', 'program', 'office', 'various', 'fy']);

const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const INDEX = OBJECT_CODES.map(o => ({ o, name: words(o.name), group: words(o.group) }));

// How well one typed word fits an entry: name beats group, direct beats alias.
function scoreWord(word, entry) {
  const stem = word.length > 3 ? word.replace(/s$/, '') : word;
  const hit = (list, w) => list.some(x => x.startsWith(w));
  if (hit(entry.name, stem)) return 10;
  if (hit(entry.group, stem)) return 4;
  const alias = ALIASES[word] || ALIASES[stem] || [];
  if (alias.some(a => hit(entry.name, a))) return 6;
  if (alias.some(a => hit(entry.group, a))) return 2;
  return 0;
}

const rank = (list) => list
  .sort((a, b) => b.score - a.score || a.o.name.length - b.o.name.length)
  .map(x => x.o);

/** Search while typing. Every word must match. Digits search by code. */
export function searchObjectCodes(query) {
  const q = String(query || '').trim();
  if (/^\d+$/.test(q)) return OBJECT_CODES.filter(o => o.code.startsWith(q));
  const all = words(q);
  if (!all.length) return [];
  // "expense(s)" is in nearly every name, so it does not narrow anything.
  const typed = all.filter(w => !/^expenses?$/.test(w));
  const terms = typed.length ? typed : all;
  return rank(INDEX.flatMap(entry => {
    const scores = terms.map(w => scoreWord(w, entry));
    if (scores.some(s => s === 0)) return [];
    return [{ o: entry.o, score: scores.reduce((a, b) => a + b, 0) }];
  }));
}

/** Guesses from the project description. Any meaningful word may match. */
export function suggestFromDescription(description, limit = 5) {
  const terms = [...new Set(words(description))].filter(w => w.length > 2 && !STOP.has(w));
  return rank(INDEX.flatMap(entry => {
    const score = terms.reduce((sum, w) => sum + scoreWord(w, entry), 0);
    return score >= 6 ? [{ o: entry.o, score }] : [];
  })).slice(0, limit);
}
