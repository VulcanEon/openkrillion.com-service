import { Sound } from './sound.mjs';
import { TIERS } from './rules.mjs';
import { drawPuffer, burst, drawParticles } from './puffer.mjs';

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
const CUES = {
  pass: [{ from: 520, to: 1040, duration: .12, volume: .14, type: 'triangle', lowpass: 2600 }, { noise: true, duration: .1, lowpass: 1800, highpass: 600, volume: .05 }],
  turn: [{ from: 660, duration: .09, volume: .15, type: 'square', lowpass: 1800 }, { from: 990, duration: .12, volume: .13, type: 'square', lowpass: 1800, delay: .1 }],
  pop: [{ noise: true, duration: .45, lowpass: 3200, sweep: 300, volume: .34 }, { from: 180, to: 40, duration: .5, volume: .4 }, { from: 1400, to: 300, duration: .18, volume: .12, type: 'triangle', delay: .02 }],
  heart: [523, 659, 784, 1047].map((from, i) => ({ from, duration: .22, volume: .11, type: 'triangle', lowpass: 3000, delay: i * .07 })),
  tick: [{ from: 1320, duration: .03, volume: .05, type: 'square', lowpass: 2400 }],
  tickHot: [{ from: 1760, duration: .035, volume: .09, type: 'square', lowpass: 3000 }],
  win: [392, 523, 659, 784, 1047].map((from, i) => ({ from, duration: .45, volume: .12, type: 'triangle', lowpass: 3200, delay: i * .12 })),
};
const sound = new Sound();
const settings = read('ok:settings', {});
const play = (name, tier) => { if (tier) sound.event(tier); for (const cue of CUES[name] || []) sound.play(cue); };
const app = { view: null, offset: 0, code: null, timer: null, inflight: false, seen: { events: -1, log: 0, round: 0, popAt: null, holder: null, phase: null }, particles: [], pufferPos: null, lastTick: 0, error: null };
const now = () => Date.now() + app.offset;
const me = () => app.view?.players.find(p => p.id === app.view.you);
const nameOf = id => app.view?.players.find(p => p.id === id)?.name || 'Someone';

async function call(path, data) {
  const init = data === undefined ? { headers: { Accept: 'application/json' } } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
  const response = await fetch('/api/party/' + path, init);
  const body = await response.json().catch(() => ({ error: 'The signal is lost. Retry.' }));
  if (!response.ok) throw Object.assign(new Error(body.error || 'Something went wrong.'), { status: response.status });
  return body;
}

function screen(name) {
  document.body.dataset.screen = name;
  for (const id of ['entry', 'lobby', 'table', 'over']) $('pp-' + id).hidden = id !== name;
}

function showError(message) {
  $('pp-entry-error').textContent = message;
  $('pp-entry-error').hidden = !message;
}

function setRoom(code) {
  app.code = code;
  write('ok:party', code ? { code } : null);
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code); else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

function apply(view) {
  const before = app.view, seen = app.seen;
  app.view = view;
  app.offset = view.serverNow - Date.now();
  if (view.round !== seen.round) { seen.round = view.round; seen.log = 0; app.particles = []; }
  if (view.log.length > seen.log) {
    const fresh = view.log.slice(seen.log);
    for (const entry of fresh) {
      play('pass', entry.tier);
      if (entry.bonus) setTimeout(() => play('heart'), 260);
    }
    seen.log = view.log.length;
  }
  if (view.lastPop && view.lastPop.at !== seen.popAt) {
    if (seen.popAt !== null || Date.now() + app.offset - view.lastPop.at < 4000) popEffect();
    seen.popAt = view.lastPop.at;
  }
  if (view.phase === 'playing' && view.holder === view.you && (seen.holder !== view.holder || seen.phase !== 'playing')) {
    play('turn');
    setTimeout(() => $('pp-answer').focus({ preventScroll: true }), 30);
  }
  if (view.phase === 'over' && seen.phase && seen.phase !== 'over' && view.winner === view.you) setTimeout(() => play('win'), 700);
  seen.holder = view.holder; seen.phase = view.phase;
  render(before);
}

function render() {
  const v = app.view;
  if (!v) return screen('entry');
  if (v.phase === 'lobby') { if (!v.you) { leaveLocal('You are no longer in that room.'); return; } renderLobby(v); return screen('lobby'); }
  if (v.phase === 'over' && !(app.seen.popAt && now() - v.lastPop?.at < 2600)) { renderOver(v); return screen('over'); }
  renderTable(v); screen('table');
}

function renderLobby(v) {
  $('pp-room-code').textContent = v.code;
  const live = v.players.filter(p => !p.left);
  $('pp-count').textContent = `${live.length}/8`;
  $('pp-lobby-players').innerHTML = live.map(p => `<li class="${p.id === v.you ? 'you' : ''}${p.online ? '' : ' away'}"><span>${p.id === v.host ? '★ ' : ''}${esc(p.name)}</span><small>${p.id === v.you ? 'you' : p.online ? 'ready' : 'away'}</small></li>`).join('');
  const host = v.host === v.you;
  document.querySelectorAll('[data-setting]').forEach(el => { el.disabled = !host; if (!host) el.value = String(v.settings[el.dataset.setting]); });
  $('pp-start').hidden = !host;
  $('pp-start').disabled = live.length < 2;
  $('pp-lobby-note').textContent = host ? (live.length < 2 ? 'Share the code. You need at least one more diver.' : 'Everyone in? Start when ready.') : `Waiting for ${nameOf(v.host)} to start…`;
}

function seatLayout(count) {
  return Array.from({ length: count }, (_, i) => {
    const a = -Math.PI / 2 + i * Math.PI * 2 / count;
    return { x: 50 + Math.cos(a) * 41, y: 50 + Math.sin(a) * 38 };
  });
}

function renderTable(v) {
  const resting = v.phase !== 'playing';
  $('pp-round').textContent = `ROUND ${v.round}${v.you ? '' : ' · SPECTATING'}`;
  $('pp-category').textContent = v.category || '';
  $('pp-used').textContent = `${v.log.length} said · no repeats`;
  const seats = seatLayout(v.players.length), meterMax = v.settings.heartPoints;
  $('pp-seats').innerHTML = v.players.map((p, i) => {
    const hearts = Array.from({ length: Math.max(p.hearts, 1) }, (_, k) => `<i class="${k < p.hearts ? 'full' : ''}">♥</i>`).join('');
    const status = p.left ? 'left' : !p.alive ? `out · r${p.out}` : !p.online ? 'away' : p.id === v.holder && !resting ? 'holding!' : `${p.points} pts`;
    return `<div class="pp-seat${p.id === v.holder && !resting ? ' holder' : ''}${p.id === v.you ? ' you' : ''}${!p.alive || p.left ? ' out' : ''}" style="--x:${seats[i].x}%;--y:${seats[i].y}%" data-player="${p.id}"><strong>${esc(p.name)}</strong><span class="pp-hearts" aria-label="${p.hearts} hearts">${hearts}</span><span class="pp-meter" aria-label="Bonus heart meter ${p.meter} of ${meterMax}"><b style="width:${Math.min(100, p.meter / meterMax * 100)}%"></b></span><small>${status}</small></div>`;
  }).join('');
  const holding = v.phase === 'playing' && v.holder === v.you;
  const input = $('pp-answer');
  input.disabled = !holding; $('pp-pass').disabled = !holding;
  input.placeholder = holding ? `name a ${(v.category || '').replace(/^Name an? /i, '').toLowerCase()}…` : 'wait for the puffer…';
  document.body.classList.toggle('pp-holding', holding);
  if (!holding && document.activeElement === input) input.blur();
  if (!holding) input.value = '';
  const status = $('pp-status');
  if (!status.dataset.sticky || !holding) {
    status.dataset.sticky = '';
    status.className = 'pp-status';
    status.textContent = v.phase === 'playing' ? (holding ? 'YOU HAVE THE PUFFER — answer to pass it!' : `${nameOf(v.holder)} has the puffer…`) : v.phase === 'intermission' ? 'Next category coming up…' : '';
  }
  $('pp-log').innerHTML = [...v.log].reverse().map(e => `<li style="--chip:${TIERS[e.tier]?.color || '#8fa3c4'}"><span>${esc(nameOf(e.player))}</span><b>${esc(e.answer)}</b><em>${esc(TIERS[e.tier]?.name || '')} +${e.score}${e.bonus ? ' ♥' : ''}</em></li>`).join('');
  renderBanner(v);
}

function renderBanner(v) {
  const banner = $('pp-banner');
  if ((v.phase !== 'intermission' && v.phase !== 'over') || !v.lastPop) { banner.hidden = true; banner.dataset.pop = ''; return; }
  const left = v.phase === 'intermission' ? Math.max(0, Math.ceil((v.nextRoundAt - now()) / 1000)) : null;
  const key = `${v.lastPop.at}|${v.phase}|${v.missed.length}`;
  if (banner.dataset.pop !== key) {
    const who = nameOf(v.lastPop.player), mine = v.lastPop.player === v.you;
    banner.dataset.pop = key;
    banner.innerHTML = `<p class="pp-pop">POP!</p><p>${mine ? 'It popped on <b>you</b>' : `It popped on <b>${esc(who)}</b>`}${v.lastPop.eliminated ? ' — out of hearts!' : ' — minus one heart.'}</p>${v.missed.length ? `<p class="pp-missed">nobody said: ${v.missed.map(m => `<span style="color:${TIERS[m.tier].color}">${esc(m.answer)}</span>`).join(' · ')}</p>` : ''}<p class="pp-next"></p>`;
  }
  banner.hidden = false;
  banner.querySelector('.pp-next').textContent = left !== null ? `next round in ${left}…` : '';
}

function renderOver(v) {
  const winner = v.players.find(p => p.id === v.winner);
  $('pp-winner').textContent = winner ? (winner.id === v.you ? 'YOU WIN!' : `${winner.name} wins!`) : 'Everyone popped!';
  const ranked = [...v.players].sort((a, b) => (b.id === v.winner) - (a.id === v.winner) || (b.out ?? 1e9) - (a.out ?? 1e9) || b.points - a.points);
  $('pp-standings').innerHTML = ranked.map((p, i) => `<li class="${p.id === v.you ? 'you' : ''}"><span>${i + 1}. ${esc(p.name)}</span><small>${p.points} pts · ${p.answers} answer${p.answers === 1 ? '' : 's'}${p.out ? ` · out r${p.out}` : p.left ? ' · left' : ''}</small></li>`).join('');
  const host = v.host === v.you;
  $('pp-again').hidden = !host;
  $('pp-over-note').textContent = host ? 'Same room, same code. New categories.' : v.you ? `Waiting for ${nameOf(v.host)} to start another round…` : '';
}

function popEffect() {
  play('pop');
  const canvas = $('pp-puffer'), pos = app.pufferPos;
  if (pos) app.particles.push(...burst(pos.x, pos.y, canvas.width / 5));
  $('pp-arena').classList.remove('pp-shake'); void $('pp-arena').offsetWidth; $('pp-arena').classList.add('pp-shake');
  if (navigator.vibrate && app.view?.lastPop?.player === app.view?.you) navigator.vibrate([80, 40, 120]);
}

function seatCenter(id) {
  const el = document.querySelector(`.pp-seat[data-player="${id}"]`), arena = $('pp-arena');
  if (!el) return null;
  const a = arena.getBoundingClientRect(), r = el.getBoundingClientRect(), dpr = $('pp-puffer').width / Math.max(1, a.width);
  return { x: (r.left + r.width / 2 - a.left) * dpr, y: (r.top + r.height / 2 - a.top) * dpr, cx: a.width * dpr / 2, cy: a.height * dpr / 2 };
}

let lastFrame = performance.now();
function frame(t) {
  const dt = Math.min(.05, (t - lastFrame) / 1000); lastFrame = t;
  drawSea(t / 1000);
  const v = app.view, canvas = $('pp-puffer');
  if (v && !$('pp-table').hidden) {
    const box = $('pp-arena').getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(box.width * dpr) || canvas.height !== Math.round(box.height * dpr)) { canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pixel = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) / 150));
    if (v.phase === 'playing') {
      const seat = seatCenter(v.holder);
      if (seat) {
        const target = { x: seat.cx + (seat.x - seat.cx) * .52, y: seat.cy + (seat.y - seat.cy) * .5 };
        app.pufferPos = app.pufferPos ? { x: app.pufferPos.x + (target.x - app.pufferPos.x) * Math.min(1, dt * 7), y: app.pufferPos.y + (target.y - app.pufferPos.y) * Math.min(1, dt * 7) } : target;
        const elapsed = Math.max(0, now() - v.roundStart), inflate = Math.min(1, Math.pow(elapsed / v.nominalFuseMs, .85));
        const shake = inflate > .45 ? (inflate - .45) * pixel * 5 : 0;
        const size = Math.max(64, Math.floor(Math.min(canvas.width, canvas.height) * .5 / 32) * 32);
        const facing = seat.x < app.pufferPos.x ? -1 : 1;
        drawPuffer(ctx, app.pufferPos.x + (Math.random() - .5) * shake, app.pufferPos.y + (Math.random() - .5) * shake, size, inflate, t / 1000, { facing, blink: (t % 3200) < 120 });
        document.documentElement.style.setProperty('--pp-heat', inflate.toFixed(3));
        const interval = 900 - 640 * inflate;
        if (t - app.lastTick > interval) { app.lastTick = t; play(v.holder === v.you ? 'tickHot' : 'tick'); }
      }
    } else document.documentElement.style.setProperty('--pp-heat', '0');
    if (app.particles.length) app.particles = drawParticles(ctx, app.particles, dt, pixel);
    if (v.phase === 'intermission') renderBanner(v);
    if (v.phase === 'over' && $('pp-over').hidden && !(now() - v.lastPop?.at < 2600)) render();
  }
  drawHero(t / 1000);
  requestAnimationFrame(frame);
}

function drawHero(t) {
  const hero = $('pp-hero');
  if ($('pp-entry').hidden) return;
  const ctx = hero.getContext('2d');
  ctx.clearRect(0, 0, hero.width, hero.height);
  const inflate = (Math.sin(t * .9) + 1) / 2;
  drawPuffer(ctx, hero.width / 2, hero.height / 2, 128, inflate, t, { facing: -1, blink: (t * 1000 % 3600) < 120 });
}

const bubbles = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2, v: .02 + Math.random() * .05 }));
function drawSea(t) {
  const canvas = $('pp-sea'), w = Math.ceil(innerWidth / 4), h = Math.ceil(innerHeight / 4);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d'), heat = Number(getComputedStyle(document.documentElement).getPropertyValue('--pp-heat')) || 0;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0f4a6e'); g.addColorStop(.55, '#0a2440'); g.addColorStop(1, heat > .6 ? '#2a0d1c' : '#050a14');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = .07; ctx.fillStyle = '#bff3ff';
  for (let i = 0; i < 5; i++) { const x = ((i * .23 + t * .006) % 1.2 - .1) * w; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w * .05, 0); ctx.lineTo(x + w * .2, h); ctx.lineTo(x + w * .12, h); ctx.fill(); }
  ctx.globalAlpha = .55; ctx.strokeStyle = '#8fdcf0'; ctx.lineWidth = 1;
  for (const b of bubbles) { const y = ((b.y - t * b.v) % 1 + 1) % 1; ctx.strokeRect(Math.round(b.x * w + Math.sin(t + b.y * 9) * 3), Math.round(y * h), b.s, b.s); }
  ctx.globalAlpha = 1;
}

function schedule(delay) {
  clearTimeout(app.timer);
  if (!app.code) return;
  app.timer = setTimeout(poll, delay ?? (app.view?.phase === 'playing' ? 450 : app.view?.phase === 'intermission' ? 600 : 1200));
}

async function poll() {
  if (!app.code) return;
  try { apply(await call('state?code=' + encodeURIComponent(app.code))); app.error = null; }
  catch (e) {
    if (e.status === 404) { leaveLocal('That room has closed.'); return; }
    app.error = e.message;
  }
  schedule(document.hidden ? 4000 : undefined);
}

function leaveLocal(message = '') {
  clearTimeout(app.timer);
  setRoom(null);
  app.view = null; app.seen = { events: -1, log: 0, round: 0, popAt: null, holder: null, phase: null };
  screen('entry'); showError(message);
}

async function enter(path, data) {
  const name = $('pp-name').value.trim();
  if (!name) { showError('Pick a diver name first.'); $('pp-name').focus(); return; }
  write('ok:party-name', name);
  await sound.init(); sound.mute(!!settings.muted);
  try {
    showError('');
    const view = await call(path, { ...data, name });
    setRoom(view.code); apply(view); schedule();
  } catch (e) { showError(e.message); }
}

$('pp-create').addEventListener('click', () => enter('create', {}));
$('pp-join-form').addEventListener('submit', e => {
  e.preventDefault();
  const code = $('pp-code').value.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) { showError('Room codes are four letters.'); $('pp-code').focus(); return; }
  enter('join', { code });
});
$('pp-code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
$('pp-start').addEventListener('click', async () => {
  const chosen = Object.fromEntries([...document.querySelectorAll('[data-setting]')].map(el => [el.dataset.setting, Number(el.value)]));
  await sound.init();
  try { apply(await call('start', { code: app.code, settings: chosen })); schedule(); } catch (e) { $('pp-lobby-note').textContent = e.message; }
});
$('pp-again').addEventListener('click', async () => { try { apply(await call('again', { code: app.code })); schedule(); } catch (e) { $('pp-over-note').textContent = e.message; } });
for (const id of ['pp-leave', 'pp-leave-over']) $(id).addEventListener('click', async () => { try { await call('leave', { code: app.code }); } catch {} leaveLocal(); });
$('pp-copy').addEventListener('click', async () => {
  const link = `${location.origin}/party?room=${app.code}`;
  try { await navigator.clipboard.writeText(link); $('pp-copy').textContent = 'LINK COPIED ✓'; } catch { $('pp-copy').textContent = link; }
  setTimeout(() => { $('pp-copy').textContent = 'COPY INVITE LINK'; }, 2200);
});
$('pp-answer-form').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $('pp-answer'), answer = input.value.trim();
  if (!answer || app.inflight) return;
  app.inflight = true;
  try {
    const result = await call('answer', { code: app.code, answer });
    const status = $('pp-status');
    if (result.rejected) {
      play('', 'reject');
      status.textContent = result.message; status.className = 'pp-status bad'; status.dataset.sticky = '1';
      input.classList.remove('pp-shake'); void input.offsetWidth; input.classList.add('pp-shake');
      input.select();
    } else {
      input.value = ''; status.dataset.sticky = '';
    }
    apply(result.state);
  } catch (err) { $('pp-status').textContent = err.message; }
  finally { app.inflight = false; schedule(); }
});
$('pp-mute').addEventListener('click', async () => {
  settings.muted = !settings.muted;
  write('ok:settings', { ...read('ok:settings', {}), muted: settings.muted });
  await sound.init(); sound.mute(settings.muted); muteLabel();
});
function muteLabel() {
  $('pp-mute').setAttribute('aria-pressed', String(!!settings.muted));
  $('pp-mute').setAttribute('aria-label', settings.muted ? 'Turn sound on' : 'Turn sound off');
  $('pp-mute').textContent = settings.muted ? '◀×' : '◀Ⅰ';
}
document.addEventListener('pointerdown', () => sound.init().then(() => sound.mute(!!settings.muted)), { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.code) schedule(0); });

window.render_game_to_text = () => JSON.stringify({ screen: document.body.dataset.screen, code: app.code, phase: app.view?.phase || null, round: app.view?.round || 0, category: app.view?.category || null, you: me()?.name || null, holding: app.view?.phase === 'playing' && app.view?.holder === app.view?.you, holder: app.view ? nameOf(app.view.holder) : null, hearts: Object.fromEntries((app.view?.players || []).map(p => [p.name, p.hearts])), log: app.view?.log.length || 0, winner: app.view?.winner ? nameOf(app.view.winner) : null });

muteLabel();
$('pp-name').value = read('ok:party-name', '');
const params = new URLSearchParams(location.search), stored = read('ok:party', null)?.code;
const requested = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
if (requested) $('pp-code').value = requested;
const resume = requested || stored;
if (resume) {
  call('state?code=' + resume).then(view => {
    if (view.you) { setRoom(view.code); apply(view); schedule(); }
    else if (!requested) write('ok:party', null);
  }).catch(() => { if (!requested) write('ok:party', null); });
}
requestAnimationFrame(frame);
