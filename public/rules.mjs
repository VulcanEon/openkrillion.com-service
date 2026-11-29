export const TIERS = {
  plankton: { name: 'Επιφάνεια', score: 10, emoji: '🫧', color: '#8fa3c4', blurb: 'Τα πρώτα μέτρα κάτω από το κύμα.' },
  tooclever: { name: 'Ακτή', score: 15, emoji: '🐚', color: '#ff9f43', blurb: 'Η ακτή αρχίζει να χάνεται.' },
  schooler: { name: 'Ύφαλος', score: 30, emoji: '🐟', color: '#4de3ff', blurb: 'Έφτασες στον ύφαλο.' },
  rare: { name: 'Πέλαγος', score: 60, emoji: '🦑', color: '#ff5252', blurb: 'Γύρω σου απλώνεται το βαθύ μπλε.' },
  deepcut: { name: 'Βυθός', score: 85, emoji: '🏮', color: '#9d7bff', blurb: 'Εδώ κάτω, τα ψάρια φτιάχνουν το δικό τους φως.' },
  krillion: { name: 'Άβυσσος', score: 100, emoji: '🌟', color: '#ffd166', blurb: 'Άγγιξες το βαθύτερο σημείο του γύρου.' },
};
export const BANDS = [
  { min: 0, max: 150, tier: 'plankton' },
  { min: 151, max: 250, tier: 'schooler' },
  { min: 251, max: 350, tier: 'rare' },
  { min: 351, max: 449, tier: 'deepcut' },
  { min: 450, max: 700, tier: 'krillion' },
];
export const ROUND_MS = 25000;
export const PREVIEW_MS = 3000;
export const ROUNDS = 7;
export const bandFor = score => [...BANDS].reverse().find(b => score >= b.min) || BANDS[0];

export function normalize(value) {
  return String(value).normalize('NFD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/ς/g, 'σ').replace(/[.’'()]/g, '').trim().replace(/[\s-]+/g, ' ');
}
export function matchAnswer(input, answers) {
  const key = normalize(input);
  if (!key || key.length > 256) return null;
  for (const item of answers) {
    if (key === normalize(item.answer)) return { ...item, correction: false };
    if (item.aliases.some(alias => normalize(alias) === key)) return { ...item, correction: true };
  }
  return null;
}

const calendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const athensDate = (now = Date.now()) => calendar.format(new Date(now));
export function resetAt(date) {
  // Find the first instant on the following Athens date, including 23/25-hour days.
  let low = Date.parse(date + 'T12:00:00Z');
  let high = low + 86400000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (athensDate(mid) === date) low = mid;
    else high = mid;
  }
  return high;
}
export function shareText(day, results) {
  const score = results.reduce((s, r) => s + r.score, 0);
  return `Abyssos #${day}\n${score}/700 · ${score * 10} μ.\n${results.map(r => TIERS[r.tier]?.emoji || '⬛').join('')}`;
}
