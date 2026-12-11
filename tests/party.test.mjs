import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.mjs';
import { PARTY_BANK } from '../src/party-bank.mjs';
import { PARTY, createParty, joinParty, startParty, advance, submitAnswer, leaveParty, resetParty, partyView, fuseRange, cleanSettings } from '../src/party.mjs';
import { normalize, TIERS } from '../public/rules.mjs';

function database() {
  const db = new DatabaseSync(':memory:');
  for (const file of ['0001_initial.sql', '0002_pause.sql', '0003_party.sql']) db.exec(readFileSync(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  const prepare = sql => ({
    bind(...args) {
      const s = db.prepare(sql);
      return { async first() { return s.get(...args) || null; }, async all() { return { results: s.all(...args) }; }, async run() { const r = s.run(...args); return { success: true, meta: { changes: Number(r.changes) } }; } };
    },
    async first() { return db.prepare(sql).get() || null; },
  });
  return { prepare, async batch(list) { const r = []; for (const s of list) r.push(await s.run()); return r; }, close: () => db.close() };
}
function client(env) {
  let cookie = '';
  return async (path, data, extra = {}) => {
    const init = data === undefined ? { headers: { Cookie: cookie, ...extra } } : { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json', Cookie: cookie, ...extra } };
    const r = await worker.fetch(new Request('http://localhost:3051' + path, init), env, {});
    if (r.headers.get('Set-Cookie')) cookie = r.headers.get('Set-Cookie').split(';')[0];
    return { status: r.status, body: await r.json() };
  };
}
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };
const category = party => PARTY_BANK.find(c => c.id === party.category.id);
const answerOf = (party, tier, skip = []) => category(party).answers.find(a => a.tier === tier && !party.used.includes(normalize(a.answer)) && !skip.includes(a.answer)).answer;
function table(names = ['Ana', 'Bo', 'Cy'], settings = {}) {
  const t0 = 1_000_000, party = createParty('k0', names[0], t0, seq(.1, .2, .3, .4, .5));
  names.slice(1).forEach((n, i) => joinParty(party, 'k' + (i + 1), n, t0, seq(.6 + i / 10)));
  startParty(party, 'k0', settings, t0, seq(0, 0, .5));
  return { party, t0, key: id => party.players.find(p => p.id === id).key };
}

test('party bank: every category is large, tiered and free of colliding answers', () => {
  assert.ok(PARTY_BANK.length >= 10);
  for (const c of PARTY_BANK) {
    assert.ok(c.answers.length >= 40, c.id);
    assert.ok(c.answers.every(a => TIERS[a.tier]), c.id);
    const owners = new Map();
    for (const a of c.answers) for (const word of [a.answer, ...a.aliases]) {
      const k = normalize(word);
      assert.ok(!owners.has(k) || owners.get(k) === a.answer, `${c.id}: ${word}`);
      owners.set(k, a.answer);
    }
  }
});

test('fuse is hidden, shrinks with each round and stays within published bounds', () => {
  assert.deepEqual(fuseRange(1), { min: 12000, max: 32000 });
  for (let r = 2; r < 12; r++) { assert.ok(fuseRange(r).max <= fuseRange(r - 1).max); assert.ok(fuseRange(r).min >= 6000); }
  const { party, t0 } = table();
  assert.ok(party.fuseAt - t0 >= 12000 && party.fuseAt - t0 <= 32000);
  const view = JSON.stringify(partyView(party, 'k0', t0));
  assert.ok(!view.includes('fuseAt') && !view.includes(String(party.fuseAt)));
  assert.ok(!view.includes('"key"') && !view.includes('k1'));
});

test('holder passes with a valid unused answer; wrong, repeated and out-of-turn answers are rejected', () => {
  const { party, t0, key } = table();
  const first = party.holder, other = party.players.find(p => p.id !== first);
  assert.equal(submitAnswer(party, other.key, answerOf(party, 'plankton'), t0 + 500).message, 'You are not holding the puffer.');
  assert.match(submitAnswer(party, key(first), 'zzzzzzzzzz', t0 + 600).message, /no echo/);
  const word = answerOf(party, 'rare');
  const ok = submitAnswer(party, key(first), word.toLowerCase(), t0 + 700);
  assert.equal(ok.accepted.score, TIERS.rare.score);
  assert.notEqual(party.holder, first);
  const repeat = submitAnswer(party, key(party.holder), word, t0 + 900);
  assert.match(repeat.message, /already said/);
  assert.equal(party.players.find(p => p.id === first).points, 60);
});

test('a pass near the end grants the minimum turn instead of resetting the shared fuse', () => {
  const { party, key } = table(['Ana', 'Bo'], { minTurnMs: 5000 });
  const fuse = party.fuseAt;
  submitAnswer(party, key(party.holder), answerOf(party, 'plankton'), fuse - 20000);
  assert.equal(party.fuseAt, fuse);
  submitAnswer(party, key(party.holder), answerOf(party, 'plankton'), fuse - 1000);
  assert.equal(party.fuseAt, fuse - 1000 + 5000);
});

test('pop costs the holder a heart, then the next round starts on them with a new category', () => {
  const { party } = table();
  const victim = party.holder, firstCategory = party.category.id, at = party.fuseAt;
  assert.equal(advance(party, at - 1), false);
  assert.equal(advance(party, at, seq(.9)), true);
  assert.equal(party.phase, 'intermission');
  assert.equal(party.players.find(p => p.id === victim).hearts, 1);
  assert.equal(party.lastPop.player, victim);
  advance(party, at + PARTY.intermissionMs, seq(.9));
  assert.equal(party.phase, 'playing');
  assert.equal(party.round, 2);
  assert.equal(party.holder, victim);
  assert.notEqual(party.category.id, firstCategory);
  assert.ok(party.fuseAt - party.roundStart <= fuseRange(2).max);
});

test('rarity meter awards bonus hearts up to the cap', () => {
  const { party, key } = table(['Ana', 'Bo'], { heartPoints: 150, hearts: 1 });
  const ana = party.players[0];
  let t = party.roundStart;
  for (let i = 0; i < 4; i++) {
    if (party.holder !== ana.id) submitAnswer(party, key(party.holder), answerOf(party, 'plankton'), ++t);
    submitAnswer(party, ana.key, answerOf(party, 'krillion'), ++t);
  }
  assert.equal(ana.points, 400);
  assert.equal(ana.hearts, 1 + 2);
  assert.equal(ana.meter, 100);
  assert.ok(party.log.some(e => e.bonus));
});

test('last diver with hearts wins; leaving mid-round hands the puffer on', () => {
  const { party } = table(['Ana', 'Bo', 'Cy'], { hearts: 1 });
  const leaver = party.holder;
  leaveParty(party, party.players.find(p => p.id === leaver).key, party.roundStart + 100);
  assert.notEqual(party.holder, leaver);
  assert.equal(party.phase, 'playing');
  const victim = party.holder;
  advance(party, party.fuseAt);
  assert.equal(party.phase, 'over');
  const winner = party.players.find(p => p.alive && !p.left);
  assert.equal(party.winner, winner.id);
  assert.notEqual(winner.id, victim);
  assert.throws(() => resetParty(party, party.players.find(p => p.id !== party.host).key), /host/);
});

test('settings are whitelisted and lobbies enforce limits', () => {
  assert.deepEqual(cleanSettings({ hearts: 99, heartPoints: 1, minTurnMs: 10000 }), { ...PARTY.defaults, minTurnMs: 10000 });
  const party = createParty('h', 'Host', 0);
  assert.throws(() => startParty(party, 'h', {}, 0), /two players/);
  assert.throws(() => joinParty(party, 'x', '   ', 0), /name/);
  for (let i = 1; i < PARTY.maxPlayers; i++) joinParty(party, 'k' + i, 'Host', 0);
  assert.equal(new Set(party.players.map(p => p.name)).size, PARTY.maxPlayers);
  assert.throws(() => joinParty(party, 'late', 'Late', 0), /full/);
  assert.equal(joinParty(party, 'k1', '<b>Bo</b>', 0).name, 'bBo/b');
});

test('party API: create, join by code, start, poll and answer across two browsers', async () => {
  const env = { DB: database(), BUCKET: null, LOCAL_DEVELOPMENT: 'true', REFERENCE_SYNC: 'false', ASSETS: { fetch: async () => new Response('', { status: 404 }) } };
  const host = client(env), guest = client(env), stranger = client(env);
  const page = await worker.fetch(new Request('http://localhost:3051/party'), env, {});
  assert.equal(page.status, 200);
  assert.match(await page.text(), /PUFFER/);
  const created = await host('/api/party/create', { name: 'Ana' });
  assert.equal(created.status, 200);
  const code = created.body.code;
  assert.match(code, /^[A-Z]{4}$/);
  assert.equal((await guest('/api/party/join', { code: 'ZZZZ' === code ? 'YYYY' : 'ZZZZ', name: 'Bo' })).status, 404);
  const joined = await guest('/api/party/join', { code: code.toLowerCase(), name: 'Bo' });
  assert.equal(joined.body.players.length, 2);
  assert.equal((await guest('/api/party/start', { code })).status, 403);
  assert.equal((await host('/api/party/start', { code, settings: { hearts: 3 } }, { Origin: 'https://evil.example' })).status, 403);
  const started = await host('/api/party/start', { code, settings: { hearts: 3 } });
  assert.equal(started.body.phase, 'playing');
  assert.ok(started.body.players.every(p => p.hearts === 3));
  const polled = await stranger('/api/party/state?code=' + code);
  assert.equal(polled.body.you, null);
  assert.ok(!('fuseAt' in polled.body));
  const holderIsHost = started.body.holder === started.body.you, holder = holderIsHost ? host : guest, waiting = holderIsHost ? guest : host;
  const cat = PARTY_BANK.find(c => c.text === started.body.category);
  const wrong = await waiting('/api/party/answer', { code, answer: cat.answers[0].answer });
  assert.equal(wrong.body.rejected, true);
  const right = await holder('/api/party/answer', { code, answer: cat.answers[0].answer });
  assert.equal(right.body.accepted.answer, cat.answers[0].answer);
  assert.notEqual(right.body.state.holder, started.body.holder);
  assert.equal((await stranger('/api/party/answer', { code, answer: 'x' })).status, 403);
  const row = await env.DB.prepare('SELECT state FROM parties WHERE code=?').bind(code).first();
  const stored = JSON.parse(row.state);
  stored.fuseAt = Date.now() - 1;
  await env.DB.prepare('UPDATE parties SET state=? WHERE code=?').bind(JSON.stringify(stored), code).run();
  const popped = await host('/api/party/state?code=' + code);
  assert.equal(popped.body.phase, 'intermission');
  assert.equal(popped.body.players.find(p => p.id === popped.body.lastPop.player).hearts, 2);
  assert.ok(popped.body.missed.length > 0);
  env.DB.close();
});
