const GRID = 64;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const CALM = { top: hex('#c9a24a'), body: hex('#f2d27a'), belly: hex('#fff4d0'), spot: hex('#7a5a22'), spike: hex('#fff8e6'), fin: hex('#e89a3c') };
const ANGRY = { top: hex('#c4472c'), body: hex('#ff8a4d'), belly: hex('#ffe0c4'), spot: hex('#5a1810'), spike: hex('#fff1e8'), fin: hex('#ff5d5d') };
const OUTLINE = hex('#1a0f14'), EYE = hex('#ffffff'), PUPIL = hex('#0a0a14'), CHEEK = hex('#ff6f91');

let surface;
function grid() {
  if (!surface) {
    surface = document.createElement('canvas');
    surface.width = surface.height = GRID;
  }
  return surface;
}

export function paintPuffer(inflate = 0, t = 0, { facing = -1, blink = false } = {}) {
  const canvas = grid(), ctx = canvas.getContext('2d');
  const image = ctx.createImageData(GRID, GRID), data = image.data;
  const heat = Math.min(1, Math.max(0, (inflate - .35) / .65));
  const pal = Object.fromEntries(Object.keys(CALM).map(k => [k, mix(CALM[k], ANGRY[k], heat)]));
  const R = 9 + inflate * 10, rx = R * (1.12 - inflate * .08), ry = R * (.82 + inflate * .16);
  const cx = 32 + (inflate < .5 ? 2 : 0) * -facing, cy = 32 + Math.sin(t * 2.4) * 1.2;
  const spikeLength = inflate < .25 ? 0 : (inflate - .25) / .75 * 6.5, spikes = 14;
  const flap = Math.sin(t * 9) * (1.2 + inflate);
  const ex = cx + facing * rx * .42, ey = cy - ry * .28, eyeR = 2.6 + inflate * 1.2;
  const put = (i, c, a = 255) => { data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = a; };
  for (let py = 0; py < GRID; py++) for (let px = 0; px < GRID; px++) {
    const i = (py * GRID + px) * 4, dx = px + .5 - cx, dy = py + .5 - cy;
    const d = (dx / rx) ** 2 + (dy / ry) ** 2, rho = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
    const edge = 1 / Math.sqrt((Math.cos(angle) / rx) ** 2 + (Math.sin(angle) / ry) ** 2);
    const tx = -facing * dx - rx + 1;
    if (tx > 0 && tx < 7 && Math.abs(dy - flap * tx / 7) < 1 + tx * .7) { put(i, tx > 6 || Math.abs(dy - flap * tx / 7) > tx * .7 ? OUTLINE : pal.fin); continue; }
    if (d <= 1) {
      const ox = px + .5 - ex, oy = py + .5 - ey;
      if (Math.hypot(ox, oy) < eyeR) {
        const lx = ox - facing * .9, ly = oy + .3;
        put(i, blink ? (Math.abs(oy) < .8 ? OUTLINE : pal.body) : Math.hypot(lx, ly) < eyeR * .5 ? PUPIL : Math.hypot(ox, oy) > eyeR - .9 ? OUTLINE : EYE);
        continue;
      }
      const mx = px + .5 - (cx + facing * (rx - 1.5)), my = py + .5 - (cy + ry * .12);
      if (Math.abs(mx) < 1.2 && Math.abs(my) < .9 + inflate * .7) { put(i, OUTLINE); continue; }
      const chx = px + .5 - (cx + facing * rx * .18), chy = py + .5 - (cy + ry * .12);
      if (inflate > .5 && Math.hypot(chx, chy * 1.6) < 1.6) { put(i, CHEEK); continue; }
      const fx = px + .5 - (cx - facing * rx * .05), fy = py + .5 - (cy + ry * .2);
      if (Math.abs(fx + facing * fy * .4) < 1.3 + Math.sin(t * 12) * .5 && fy > -1 && fy < 3) { put(i, pal.fin); continue; }
      const band = dy / ry;
      let c = band > .28 ? pal.belly : band < -.18 ? pal.top : pal.body;
      if (band < .2 && ((px * 7 + py * 5) % 13 === 0) && d < .8) c = pal.spot;
      if (d > .82) c = mix(c, OUTLINE, .25);
      put(i, c);
      continue;
    }
    if (rho < edge + 1.1) { put(i, OUTLINE); continue; }
    if (spikeLength > 0) {
      const step = Math.PI * 2 / spikes, k = Math.round((angle + Math.PI) / step), da = Math.abs(angle + Math.PI - k * step);
      const reach = spikeLength * (1 - da / .2);
      if (reach > 0 && rho < edge + 1 + reach) put(i, rho > edge + reach ? OUTLINE : pal.spike);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function drawPuffer(ctx, x, y, size, inflate, t, options) {
  const art = paintPuffer(inflate, t, options);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  ctx.restore();
}

export function burst(x, y, size, count = 34) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + Math.random() * .3, v = size * (.9 + Math.random() * 1.6);
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, kind: i % 3 ? 'spike' : 'bubble', size: 2 + Math.random() * 4, spin: Math.random() * 6 };
  });
}

export function drawParticles(ctx, particles, dt, pixel) {
  for (const p of particles) {
    p.life -= dt * .9; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .94; p.vy = p.vy * .94 - (p.kind === 'bubble' ? 30 * dt : -40 * dt);
    if (p.life <= 0) continue;
    ctx.globalAlpha = Math.min(1, p.life * 1.4);
    const s = Math.max(pixel, Math.round(p.size * pixel / 2) * 2);
    if (p.kind === 'bubble') { ctx.strokeStyle = '#bff3ff'; ctx.lineWidth = pixel; ctx.strokeRect(Math.round(p.x), Math.round(p.y), s, s); }
    else { ctx.fillStyle = p.life > .5 ? '#fff4d0' : '#ff8a4d'; ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s); }
  }
  ctx.globalAlpha = 1;
  return particles.filter(p => p.life > 0);
}
