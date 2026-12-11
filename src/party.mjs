import { TIERS, normalize, matchAnswer } from '../public/rules.mjs';
import { PARTY_BANK } from './party-bank.mjs';

export const PARTY = {
  maxPlayers: 8, minPlayers: 2, codeLetters: 'ABCDEFGHJKLMNPQRSTUVWXYZ', codeLength: 4,
  intermissionMs: 4500, nominalFuseMs: 32000, presenceMs: 15000, presenceWriteMs: 8000, staleMs: 12 * 3600000,
  defaults: { hearts: 2, maxHearts: 5, heartPoints: 600, minTurnMs: 8000 },
  options: { hearts: [1, 2, 3, 4, 5], heartPoints: [150, 300, 600], minTurnMs: [5000, 8000, 10000] },
};

export class PartyError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export const cleanName = value => String(value ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
export const cleanCode = value => String(value ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, PARTY.codeLength);
export const makeCode = (rand = Math.random) => Array.from({ length: PARTY.codeLength }, () => PARTY.codeLetters[Math.floor(rand() * PARTY.codeLetters.length)]).join('');
const publicId = (rand = Math.random) => 'p' + Math.floor(rand() * 2 ** 32).toString(36).padStart(7, '0');

export function fuseRange(round) {
  const min = Math.max(6000, 12000 - (round - 1) * 1000);
  return { min, max: Math.max(min + 4000, 32000 - (round - 1) * 3000) };
}

export function cleanSettings(input = {}, current = PARTY.defaults) {
  const pick = (key, value) => PARTY.options[key].includes(Number(value)) ? Number(value) : current[key];
  return { hearts: pick('hearts', input.hearts), maxHearts: PARTY.defaults.maxHearts, heartPoints: pick('heartPoints', input.heartPoints), minTurnMs: pick('minTurnMs', input.minTurnMs) };
}

export function createParty(key, name, now, rand = Math.random) {
  const player = newPlayer(key, name, now, rand);
  return { code: makeCode(rand), host: player.id, phase: 'lobby', settings: { ...PARTY.defaults }, players: [player], round: 0, category: null, usedCategories: [], used: [], log: [], holder: null, turnAt: null, roundStart: null, fuseAt: null, nextRoundAt: null, lastPop: null, winner: null, createdAt: now, events: 0 };
}

function newPlayer(key, name, now, rand) {
  const clean = cleanName(name);
  if (!clean) throw new PartyError('Pick a name first.');
  return { key, id: publicId(rand), name: clean, hearts: 0, points: 0, meter: 0, answers: 0, alive: true, left: false, out: null, lastSeen: now };
}

export const member = (party, key) => party.players.find(p => p.key === key && !p.left);
const alive = party => party.players.filter(p => p.alive && !p.left);

export function joinParty(party, key, name, now, rand = Math.random) {
  const existing = member(party, key);
  if (existing) { if (cleanName(name)) existing.name = cleanName(name); existing.lastSeen = now; return existing; }
  if (party.phase !== 'lobby') throw new PartyError('That party has already started.', 409);
  if (party.players.filter(p => !p.left).length >= PARTY.maxPlayers) throw new PartyError('That party is full.', 409);
  const player = newPlayer(key, name, now, rand);
  const taken = new Set(party.players.filter(p => !p.left).map(p => p.name.toLowerCase()));
  for (let n = 2; taken.has(player.name.toLowerCase()); n++) player.name = cleanName(name).slice(0, 13) + ' ' + n;
  party.players.push(player);
  return player;
}

export function startParty(party, key, settings, now, rand = Math.random) {
  if (party.host !== member(party, key)?.id) throw new PartyError('Only the host can start the party.', 403);
  if (party.phase !== 'lobby') throw new PartyError('The party is already underway.', 409);
  party.players = party.players.filter(p => !p.left);
  if (party.players.length < PARTY.minPlayers) throw new PartyError('Puffer Party needs at least two players.', 409);
  party.settings = cleanSettings(settings, party.settings);
  for (const p of party.players) Object.assign(p, { hearts: party.settings.hearts, points: 0, meter: 0, answers: 0, alive: true, out: null });
  Object.assign(party, { round: 0, usedCategories: [], winner: null, lastPop: null });
  const first = party.players[Math.floor(rand() * party.players.length)];
  startRound(party, now, first.id, rand);
}

function startRound(party, now, holder, rand) {
  let pool = PARTY_BANK.filter(c => !party.usedCategories.includes(c.id));
  if (!pool.length) { party.usedCategories = []; pool = PARTY_BANK; }
  const category = pool[Math.floor(rand() * pool.length)];
  const { min, max } = fuseRange(party.round + 1);
  Object.assign(party, { phase: 'playing', round: party.round + 1, category: { id: category.id, text: category.text }, used: [], log: [], holder, turnAt: now, roundStart: now, fuseAt: now + min + Math.floor(rand() * (max - min)), nextRoundAt: null });
  party.usedCategories.push(category.id);
  party.events++;
}

function nextAlive(party, fromId, includeSelf = false) {
  const list = party.players, start = list.findIndex(p => p.id === fromId);
  for (let step = includeSelf ? 0 : 1; step <= list.length; step++) {
    const p = list[(start + step + list.length) % list.length];
    if (p.alive && !p.left) return p;
  }
  return null;
}

function finish(party, at) {
  const left = alive(party);
  party.phase = 'over'; party.holder = null; party.fuseAt = null; party.nextRoundAt = null;
  party.winner = left.length === 1 ? left[0].id : null;
  party.finishedAt = at; party.events++;
}

export function advance(party, now, rand = Math.random) {
  let changed = false;
  for (let guard = 0; guard < 4; guard++) {
    if (party.phase === 'playing' && now >= party.fuseAt) {
      const at = party.fuseAt, victim = party.players.find(p => p.id === party.holder);
      victim.hearts = Math.max(0, victim.hearts - 1);
      if (!victim.hearts) { victim.alive = false; victim.out = party.round; }
      party.lastPop = { player: victim.id, at, round: party.round, eliminated: !victim.alive, category: party.category.text };
      party.events++; changed = true;
      if (alive(party).length <= 1) { finish(party, at); break; }
      Object.assign(party, { phase: 'intermission', holder: nextAlive(party, victim.id, true).id, fuseAt: null, nextRoundAt: at + PARTY.intermissionMs });
    } else if (party.phase === 'intermission' && now >= party.nextRoundAt) {
      startRound(party, party.nextRoundAt, party.holder, rand); changed = true;
    } else break;
  }
  return changed;
}

export function submitAnswer(party, key, raw, now) {
  const player = member(party, key);
  if (!player) throw new PartyError('You are not in this party.', 403);
  if (party.phase !== 'playing') return { rejected: true, message: 'The puffer is resting. Hang on.' };
  if (party.holder !== player.id) return { rejected: true, message: 'You are not holding the puffer.' };
  const text = String(raw ?? '').trim().slice(0, 256);
  if (!text) return { rejected: true, message: 'Type an answer to pass it on.' };
  const category = PARTY_BANK.find(c => c.id === party.category.id);
  const match = matchAnswer(text, category.answers);
  if (!match) return { rejected: true, message: `“${text}”: no echo. try again` };
  const key2 = normalize(match.answer);
  if (party.used.includes(key2)) return { rejected: true, message: `${match.answer} was already said this round.` };
  const score = TIERS[match.tier].score;
  player.points += score; player.meter += score; player.answers++;
  let bonus = false;
  while (player.meter >= party.settings.heartPoints) {
    player.meter -= party.settings.heartPoints;
    if (player.hearts < party.settings.maxHearts) { player.hearts++; bonus = true; }
  }
  party.used.push(key2);
  const next = nextAlive(party, player.id);
  const entry = { player: player.id, raw: text, answer: match.answer, tier: match.tier, score, bonus, at: now };
  party.log = [...party.log, entry].slice(-40);
  Object.assign(party, { holder: next.id, turnAt: now, fuseAt: Math.max(party.fuseAt, now + party.settings.minTurnMs) });
  party.events++;
  return { accepted: entry };
}

export function leaveParty(party, key, now) {
  const player = member(party, key);
  if (!player) return;
  player.left = true; player.lastSeen = now;
  if (party.phase === 'lobby') {
    party.players = party.players.filter(p => p !== player);
  } else if (player.alive && ['playing', 'intermission'].includes(party.phase)) {
    player.alive = false; player.out = party.round;
    if (alive(party).length <= 1) finish(party, now);
    else if (party.holder === player.id) {
      party.holder = nextAlive(party, player.id).id;
      if (party.phase === 'playing') { party.turnAt = now; party.fuseAt = Math.max(party.fuseAt, now + party.settings.minTurnMs); }
    }
  }
  if (party.host === player.id) party.host = party.players.find(p => !p.left)?.id || null;
  party.events++;
}

export function resetParty(party, key) {
  if (party.host !== member(party, key)?.id) throw new PartyError('Only the host can restart the party.', 403);
  if (party.phase !== 'over') throw new PartyError('Finish this party first.', 409);
  party.players = party.players.filter(p => !p.left);
  Object.assign(party, { phase: 'lobby', round: 0, category: null, used: [], log: [], holder: null, turnAt: null, roundStart: null, fuseAt: null, nextRoundAt: null, lastPop: null, winner: null });
  for (const p of party.players) Object.assign(p, { hearts: 0, points: 0, meter: 0, answers: 0, alive: true, out: null });
  party.events++;
}

export function missedAnswers(categoryId, used, count = 3) {
  const category = PARTY_BANK.find(c => c.id === categoryId);
  if (!category) return [];
  const rank = Object.keys(TIERS);
  return category.answers.filter(a => !used.includes(normalize(a.answer))).sort((a, b) => rank.indexOf(b.tier) - rank.indexOf(a.tier) || a.answer.localeCompare(b.answer)).slice(0, count).map(a => ({ answer: a.answer, tier: a.tier }));
}

export function partyView(party, key, now) {
  const you = member(party, key);
  const resting = party.phase === 'intermission' || party.phase === 'over';
  return {
    code: party.code, phase: party.phase, you: you?.id || null, host: party.host, settings: party.settings, options: PARTY.options,
    players: party.players.map(p => ({ id: p.id, name: p.name, hearts: p.hearts, points: p.points, meter: p.meter, answers: p.answers, alive: p.alive, left: p.left, out: p.out, online: now - p.lastSeen < PARTY.presenceMs })),
    round: party.round, category: party.category?.text || null, holder: party.holder, turnAt: party.turnAt, roundStart: party.roundStart, nextRoundAt: party.nextRoundAt,
    nominalFuseMs: PARTY.nominalFuseMs, totalAnswers: party.category ? PARTY_BANK.find(c => c.id === party.category.id).answers.length : 0,
    log: party.log.map(({ player, answer, tier, score, bonus }) => ({ player, answer, tier, score, bonus })),
    lastPop: party.lastPop, winner: party.winner, events: party.events,
    missed: resting && party.category ? missedAnswers(party.category.id, party.used) : [],
    serverNow: now,
  };
}
