/* =========================================================
   NEON BAY CITY — game open-world top-down ringan (original)
   Tanpa library, tanpa aset gambar: semua digambar pakai canvas.
   ========================================================= */
(() => {
'use strict';

/* ---------- Konstanta dunia ---------- */
const BLK = 512, ROAD = 128, NB = 7, BS = 384, WORLD = NB * BLK + ROAD;
const TAU = Math.PI * 2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // E, S, W, N

const $ = (id) => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
const mm = $('minimap'), mctx = mm.getContext('2d');

let W = innerWidth, H = innerHeight, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
addEventListener('resize', resize); resize();

/* ---------- Helper ---------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const R = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => { let d = (a - b + Math.PI) % TAU; if (d < 0) d += TAU; return d - Math.PI; };
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function isRoad(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return false;
  return (x % BLK) < ROAD || (y % BLK) < ROAD;
}

/* ---------- Generate kota ---------- */
const rnd = mulberry32(20261202);
const PAL = ['#ff7ab6', '#ffb36b', '#7ad7ff', '#b48cff', '#ffe27a', '#7affc1', '#ff8a8a', '#9ad1ff'];
const blocks = [];
for (let by = 0; by < NB; by++) {
  for (let bx = 0; bx < NB; bx++) {
    const ox = bx * BLK + ROAD, oy = by * BLK + ROAD;
    const isPark = rnd() < 0.18 || (bx === 3 && by === 3);
    const col = PAL[Math.floor(rnd() * PAL.length)];
    const b = {
      ox, oy, type: isPark ? 'park' : 'bld', col,
      neon: PAL[Math.floor(rnd() * PAL.length)], h: 0.5 + rnd() * 1.4,
      inset: 36 + Math.floor(rnd() * 30), trees: []
    };
    if (isPark) {
      for (let i = 0; i < 10; i++) b.trees.push({ x: ox + 30 + rnd() * (BS - 60), y: oy + 30 + rnd() * (BS - 60), r: 12 + rnd() * 10 });
    } else {
      b.bx = ox + b.inset; b.by = oy + b.inset; b.bw = BS - 2 * b.inset; b.bh = BS - 2 * b.inset;
      b.wallA = shade(col, 0.72); b.wallB = shade(col, 0.55); b.roof = shade(col, 1.0); b.roof2 = shade(col, 0.85);
      b.ac = [];
      for (let i = 0; i < 3; i++) b.ac.push({ x: rnd() * (b.bw - 40) + 8, y: rnd() * (b.bh - 40) + 8, w: 18 + rnd() * 16, h: 18 + rnd() * 16 });
    }
    blocks.push(b);
  }
}

/* Tabrakan lingkaran vs gedung + batas dunia */
function wallPush(o, r) {
  let hit = false;
  if (o.x < r) { o.x = r; hit = true; }
  if (o.y < r) { o.y = r; hit = true; }
  if (o.x > WORLD - r) { o.x = WORLD - r; hit = true; }
  if (o.y > WORLD - r) { o.y = WORLD - r; hit = true; }
  const bi = Math.floor(o.x / BLK), bj = Math.floor(o.y / BLK);
  for (let j = bj - 1; j <= bj + 1; j++) {
    for (let i = bi - 1; i <= bi + 1; i++) {
      if (i < 0 || j < 0 || i >= NB || j >= NB) continue;
      const b = blocks[j * NB + i];
      if (b.type !== 'bld') continue;
      const nx = clamp(o.x, b.bx, b.bx + b.bw), ny = clamp(o.y, b.by, b.by + b.bh);
      let dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy);
      if (d < r) {
        if (d === 0) { dx = 1; dy = 0; d = 1; }
        const p = r - d;
        o.x += (dx / d) * p; o.y += (dy / d) * p;
        hit = true;
      }
    }
  }
  return hit;
}

/* ---------- Input ---------- */
const keys = { up: 0, down: 0, left: 0, right: 0, brake: 0 };
const keymap = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'brake' };
addEventListener('keydown', (e) => {
  if (keymap[e.code]) { keys[keymap[e.code]] = 1; e.preventDefault(); }
  if (e.code === 'KeyE' && !e.repeat) toggleCar();
});
addEventListener('keyup', (e) => { if (keymap[e.code]) keys[keymap[e.code]] = 0; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
document.querySelectorAll('#touch button').forEach((btn) => {
  const k = btn.dataset.k;
  const on = (e) => { e.preventDefault(); if (k === 'door') { toggleCar(); return; } keys[k] = 1; btn.classList.add('down'); };
  const off = (e) => { e.preventDefault(); if (k !== 'door') keys[k] = 0; btn.classList.remove('down'); };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('pointerleave', off);
});

/* ---------- State ---------- */
let started = false, time = 0, money = 0, heat = 0, stars = 0, shake = 0;
let crashCD = 0, spawnTimer = 0, bust = 0, garageCD = 0, hudTick = 0;
let cars = [], peds = [], parts = [], mission = null;
const START = { x: 3 * BLK + 170, y: 3 * BLK + 40 };
const P = { x: START.x, y: START.y, a: 0, hp: 100, car: null, walk: 0, hitCD: 0 };
const cam = { x: P.x, y: P.y, z: 1 };
const GARAGES = [{ x: 1 * BLK + 64, y: 1 * BLK + 64 }, { x: 5 * BLK + 64, y: 5 * BLK + 64 }];
const CIV_COLORS = ['#ff4fa3', '#4dd0ff', '#ffd23f', '#7dffb0', '#c77dff', '#ff8a5c', '#e8e8f0', '#6b8cff'];
let best = 0;
try { best = Number(localStorage.getItem('neonbay_best')) || 0; } catch (e) {}
if (best) $('best').textContent = '🏆 Rekor duit: $' + best.toLocaleString('en-US');

/* ---------- UI helpers ---------- */
let toastT = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
function banner(msg) {
  const b = $('banner'); b.textContent = msg; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
const starsEl = $('stars');
for (let i = 0; i < 5; i++) { const s = document.createElement('b'); s.textContent = '★'; starsEl.appendChild(s); }
function addHeat(v) { if (started) heat = Math.min(150, heat + v); }
function saveBest() { if (money > best) { best = money; try { localStorage.setItem('neonbay_best', String(best)); } catch (e) {} } }

/* ---------- Mobil ---------- */
function mkCar(x, y, a, color, kind) {
  return { x, y, a, v: 0, color, kind, hp: 100, r: 20, dir: 0, decided: false, dead: false, deadT: 0,
           brake: false, stuckT: 0, ignore: 0, reverse: 0, leave: 0, spd: R(1.9, 2.8), flash: Math.random() * 10 };
}
function laneTarget(c) {
  if (c.dir === 0) return Math.floor(c.y / BLK) * BLK + 96;
  if (c.dir === 2) return Math.floor(c.y / BLK) * BLK + 32;
  if (c.dir === 1) return Math.floor(c.x / BLK) * BLK + 32;
  return Math.floor(c.x / BLK) * BLK + 96;
}
function offscreen(x, y, m) {
  return Math.abs(x - cam.x) > W / 2 / cam.z + m || Math.abs(y - cam.y) > H / 2 / cam.z + m;
}
function lanePoint() {
  const horiz = Math.random() < 0.5, r = Math.floor(Math.random() * (NB + 1)), pos = R(150, WORLD - 150);
  let x, y, dir;
  if (horiz) { if (Math.random() < 0.5) { dir = 0; y = r * BLK + 96; } else { dir = 2; y = r * BLK + 32; } x = pos; }
  else { if (Math.random() < 0.5) { dir = 1; x = r * BLK + 32; } else { dir = 3; x = r * BLK + 96; } y = pos; }
  return { x, y, dir };
}
function spawnCiv(force) {
  for (let t = 0; t < 25; t++) {
    const p = lanePoint();
    if (!force && !offscreen(p.x, p.y, 150)) continue;
    if (cars.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 90)) continue;
    const c = mkCar(p.x, p.y, p.dir * Math.PI / 2, CIV_COLORS[Math.floor(Math.random() * CIV_COLORS.length)], 'civ');
    c.dir = p.dir; c.v = c.spd; c.decided = true;
    cars.push(c); return c;
  }
  return null;
}
function spawnCop() {
  for (let t = 0; t < 40; t++) {
    const p = lanePoint();
    const d = Math.hypot(p.x - P.x, p.y - P.y);
    if (d < 650 || d > 1300 || !offscreen(p.x, p.y, 120)) continue;
    const c = mkCar(p.x, p.y, Math.atan2(P.y - p.y, P.x - p.x), '#f4f6ff', 'cop');
    c.v = 3; cars.push(c); return;
  }
}

function damageCar(c, amt) {
  if (c.dead) return;
  c.hp -= amt;
  if (c.hp <= 0) {
    c.hp = 0; c.dead = true; c.deadT = 0; c.v *= 0.4;
    for (let i = 0; i < 14; i++) parts.push({ x: c.x, y: c.y, vx: R(-3, 3), vy: R(-3, 3), life: R(30, 60), s: R(4, 9), t: 'fire' });
    if (P.car === c) { exitCar(); toast('Mobilnya rusak parah! Cari mobil lain 🚗'); }
  }
}
function exitCar() {
  const c = P.car; if (!c) return;
  P.x = c.x + Math.cos(c.a + Math.PI / 2) * 36;
  P.y = c.y + Math.sin(c.a + Math.PI / 2) * 36;
  wallPush(P, 10);
  c.kind = 'parked'; P.car = null;
}
function toggleCar() {
  if (!started) return;
  if (P.car) { exitCar(); return; }
  let bestC = null, bd = 75;
  for (const c of cars) {
    if (c.kind === 'cop' || c.dead) continue;
    const d = Math.hypot(c.x - P.x, c.y - P.y);
    if (d < bd) { bd = d; bestC = c; }
  }
  if (bestC) {
    if (bestC.kind === 'civ') { addHeat(18); toast('Kamu "meminjam" mobil orang 😅'); }
    bestC.kind = 'player'; P.car = bestC;
    bestC.v = 0;
  }
}

/* ---------- AI mobil sipil ---------- */
function aiCiv(c, k) {
  const bx = Math.floor(c.x / BLK), by = Math.floor(c.y / BLK);
  const inter = (c.x - bx * BLK) < ROAD && (c.y - by * BLK) < ROAD;
  if (inter) {
    if (!c.decided) {
      const cx = bx * BLK + 64, cy = by * BLK + 64, d0 = DIRS[c.dir];
      const along = (c.x - cx) * d0[0] + (c.y - cy) * d0[1];
      if (along >= -20) {
        c.decided = true;
        const opts = [];
        for (const nd of [c.dir, (c.dir + 1) % 4, (c.dir + 3) % 4]) {
          if (isRoad(cx + DIRS[nd][0] * 100, cy + DIRS[nd][1] * 100)) opts.push(nd);
        }
        if (!opts.length) c.dir = (c.dir + 2) % 4;
        else c.dir = (opts.includes(c.dir) && Math.random() < 0.55) ? c.dir : opts[Math.floor(Math.random() * opts.length)];
      }
    }
  } else c.decided = false;

  const d = DIRS[c.dir], tgt = laneTarget(c);
  if (c.dir % 2 === 0) c.y += (tgt - c.y) * 0.08 * k; else c.x += (tgt - c.x) * 0.08 * k;
  c.a += angDiff(c.dir * Math.PI / 2, c.a) * 0.12 * k;

  let target = c.spd;
  if (c.ignore > 0) c.ignore -= k;
  else {
    for (const o of cars) {
      if (o === c) continue;
      const dx = o.x - c.x, dy = o.y - c.y, f = dx * d[0] + dy * d[1];
      if (f > 0 && f < 95 && Math.abs(dx * d[1] - dy * d[0]) < 30) { target = 0; break; }
    }
    if (target > 0 && !P.car) {
      const dx = P.x - c.x, dy = P.y - c.y, f = dx * d[0] + dy * d[1];
      if (f > 0 && f < 90 && Math.abs(dx * d[1] - dy * d[0]) < 26) target = 0;
    }
  }
  c.brake = target === 0;
  c.v += (target - c.v) * (target === 0 ? 0.14 : 0.05) * k;
  c.stuckT = c.v < 0.1 ? c.stuckT + k : 0;
  if (c.stuckT > 240) { c.ignore = 150; c.stuckT = 0; }
  c.x += d[0] * c.v * k; c.y += d[1] * c.v * k;
}

/* ---------- AI polisi ---------- */
function aiCop(c, k) {
  if (stars === 0) {
    c.leave += k; c.v *= Math.pow(0.97, k);
    return;
  }
  c.leave = 0;
  const tx = P.car ? P.car.x + Math.cos(P.car.a) * P.car.v * 10 : P.x;
  const ty = P.car ? P.car.y + Math.sin(P.car.a) * P.car.v * 10 : P.y;
  if (c.reverse > 0) {
    c.reverse -= k; c.v = -2.6; c.a += 0.05 * k; return;
  }
  const want = Math.atan2(ty - c.y, tx - c.x), diff = angDiff(want, c.a);
  c.a += clamp(diff, -0.06 * k, 0.06 * k);
  const maxv = 4.6 + stars * 0.55, d = Math.hypot(tx - c.x, ty - c.y);
  if (d > 70) c.v += (maxv - c.v) * 0.03 * k; else c.v *= Math.pow(0.9, k);
  c.brake = d < 90;
}

/* ---------- Mobil pemain ---------- */
function driveCar(c, k) {
  if (c.dead) return;
  if (keys.up) c.v += 0.2 * k * (1 - Math.max(0, c.v) / 9.8);
  if (keys.down) c.v -= (c.v > 0.3 ? 0.38 : 0.12) * k;
  if (!keys.up && !keys.down) c.v *= Math.pow(0.985, k);
  if (keys.brake) c.v *= Math.pow(0.93, k);
  c.v = clamp(c.v, -3, 9.5);
  const st = keys.right - keys.left;
  c.a += st * 0.048 * k * clamp(c.v / 3, -1, 1) * (keys.brake ? 1.5 : 1);
  c.brake = (keys.down && c.v > 0.3) || !!keys.brake;
}
function walk(k) {
  let mx = keys.right - keys.left, my = keys.down - keys.up;
  if (mx || my) {
    const l = Math.hypot(mx, my); mx /= l; my /= l;
    const sp = keys.brake ? 4.2 : 2.6;
    P.x += mx * sp * k; P.y += my * sp * k;
    P.a = Math.atan2(my, mx); P.walk += sp * 0.09 * k;
  }
  wallPush(P, 10);
  P.hp = Math.min(100, P.hp + 0.01 * k);
}

/* ---------- Pejalan kaki ---------- */
const SKIN = ['#ffd9b8', '#e8b48a', '#c98f66', '#8d5a3b'];
const PCOL = ['#ff4fa3', '#4dd0ff', '#ffd23f', '#7dffb0', '#c77dff', '#ffffff'];
function pedPos(p) {
  const b = blocks[p.bi], s = BS - 2 * p.off, per = 4 * s;
  const t = ((p.t % per) + per) % per;
  let x, y;
  if (t < s) { x = t; y = 0; }
  else if (t < 2 * s) { x = s; y = t - s; }
  else if (t < 3 * s) { x = s - (t - 2 * s); y = s; }
  else { x = 0; y = s - (t - 3 * s); }
  p.x = b.ox + p.off + x; p.y = b.oy + p.off + y;
}
function mkPed() {
  const p = { bi: Math.floor(Math.random() * NB * NB), t: Math.random() * 1500, dir: Math.random() < 0.5 ? 1 : -1,
              off: 10 + Math.random() * 18, col: PCOL[Math.floor(Math.random() * PCOL.length)],
              skin: SKIN[Math.floor(Math.random() * SKIN.length)], down: 0, vx: 0, vy: 0, x: 0, y: 0, rot: 0 };
  pedPos(p); return p;
}

/* ---------- Misi antar paket ---------- */
function randRoadPoint() {
  const r = Math.floor(Math.random() * (NB + 1));
  return Math.random() < 0.5 ? { x: R(150, WORLD - 150), y: r * BLK + 64 } : { x: r * BLK + 64, y: R(150, WORLD - 150) };
}
function newMission() {
  let A, B, n = 0;
  do { A = randRoadPoint(); n++; } while (dist(A, P) < 500 && n < 40);
  do { B = randRoadPoint(); n++; } while (dist(A, B) < 900 && n < 90);
  mission = { stage: 0, A, B, time: 0 };
}
function updateMission(k) {
  if (!mission) return;
  if (mission.stage === 0) {
    if (dist(P, mission.A) < 60) {
      mission.stage = 1;
      mission.time = dist(mission.A, mission.B) / 190 + 14;
      toast('📦 Paket diambil! Antar sebelum waktu habis!');
    }
  } else {
    mission.time -= k / 60;
    if (dist(P, mission.B) < 60) {
      const reward = Math.round(120 + dist(mission.A, mission.B) / 8 + mission.time * 3);
      money += reward; saveBest();
      toast('✅ Paket sampai! +$' + reward);
      newMission();
    } else if (mission.time <= 0) {
      toast('⏱ Waktu habis! Misi baru dibuat.');
      newMission();
    }
  }
}

/* ---------- Respawn / tertangkap ---------- */
function respawn(text, lossPct) {
  banner(text);
  money -= Math.floor(money * lossPct);
  P.car = null; P.x = START.x; P.y = START.y; P.hp = 100; heat = 0; stars = 0; bust = 0;
  cars = cars.filter((c) => c.kind !== 'cop');
  const c = mkCar(START.x + 60, START.y + 56, 0, '#ff4fa3', 'parked');
  cars.push(c);
}

/* ---------- Update ---------- */
function update(k) {
  time += k;
  if (crashCD > 0) crashCD -= k;
  if (P.hitCD > 0) P.hitCD -= k;
  if (garageCD > 0) garageCD -= k;
  if (shake > 0) shake = Math.max(0, shake - 0.6 * k);

  if (started) { if (P.car) driveCar(P.car, k); else walk(k); }

  // --- mobil ---
  for (const c of cars) {
    if (c.dead) { c.v *= Math.pow(0.9, k); c.deadT += k; }
    else if (c.kind === 'civ') aiCiv(c, k);
    else if (c.kind === 'cop') aiCop(c, k);
    else if (c.kind === 'parked') c.v *= Math.pow(0.9, k);

    if (c.kind !== 'civ' || c.dead) {
      c.x += Math.cos(c.a) * c.v * k; c.y += Math.sin(c.a) * c.v * k;
    }
    if (wallPush(c, c.r)) {
      const sp = Math.abs(c.v);
      if (sp > 2.5) {
        damageCar(c, sp * 3);
        if (c === P.car) { shake = Math.max(shake, sp * 1.2); P.hp -= sp * 0.5; }
        for (let i = 0; i < 6; i++) parts.push({ x: c.x, y: c.y, vx: R(-3, 3), vy: R(-3, 3), life: 14, s: 2, t: 'spark' });
      }
      c.v *= -0.35;
      if (c.kind === 'cop') c.reverse = 35;
    }
    if (c.hp < 35 && !c.dead && Math.random() < 0.15 * k) parts.push({ x: c.x, y: c.y, vx: R(-.4, .4), vy: R(-.4, .4), life: 40, s: R(4, 8), t: 'smoke' });
    if (c.dead && Math.random() < 0.2 * k) parts.push({ x: c.x + R(-8, 8), y: c.y + R(-8, 8), vx: 0, vy: -0.5, life: 50, s: R(5, 10), t: 'smoke' });
  }

  // --- tabrakan mobil vs mobil ---
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) > 42 || Math.abs(dy) > 42) continue;
      const d = Math.hypot(dx, dy), m = a.r + b.r;
      if (d < m && d > 0.01) {
        const p = (m - d) / 2, nx = dx / d, ny = dy / d;
        a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
        const imp = Math.abs(a.v) + Math.abs(b.v);
        if (imp > 3.2) {
          if (!a.dead) damageCar(a, imp * 2); if (!b.dead) damageCar(b, imp * 2);
          const pl = a === P.car ? b : b === P.car ? a : null;
          if (pl) {
            shake = Math.max(shake, imp); P.hp -= imp * 0.3;
            if (crashCD <= 0 && started) { addHeat(pl.kind === 'cop' ? 18 : 9); crashCD = 50; }
          }
          for (let q = 0; q < 6; q++) parts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: R(-3, 3), vy: R(-3, 3), life: 14, s: 2, t: 'spark' });
        }
        a.v *= 0.75; b.v *= 0.75;
      }
    }
  }

  if (P.car) { P.x = P.car.x; P.y = P.car.y; P.a = P.car.a; }

  // --- mobil vs pemain jalan kaki ---
  if (!P.car && started) {
    for (const c of cars) {
      const dx = P.x - c.x, dy = P.y - c.y, d = Math.hypot(dx, dy);
      if (d < c.r + 10 && d > 0.01) {
        P.x += (dx / d) * (c.r + 10 - d); P.y += (dy / d) * (c.r + 10 - d);
        if (!c.dead && Math.abs(c.v) > 1.8 && P.hitCD <= 0) {
          P.hp -= Math.abs(c.v) * 1.6; P.hitCD = 40; shake = 6;
          P.x += Math.cos(c.a) * 24; P.y += Math.sin(c.a) * 24; wallPush(P, 10);
        }
      }
    }
  }

  // --- pejalan kaki ---
  for (const p of peds) {
    if (p.down > 0) {
      p.down -= k; p.x += p.vx * k; p.y += p.vy * k; p.vx *= Math.pow(0.9, k); p.vy *= Math.pow(0.9, k); p.rot += 0.1 * k;
      if (p.down <= 0) pedPos(p);
    } else {
      p.t += p.dir * 0.55 * k; pedPos(p);
      for (const c of cars) {
        if (c.dead || Math.abs(c.v) < 2.4) continue;
        if (Math.abs(c.x - p.x) > 30 || Math.abs(c.y - p.y) > 30) continue;
        if (Math.hypot(c.x - p.x, c.y - p.y) < c.r + 5) {
          p.down = 160; p.vx = Math.cos(c.a) * c.v * 0.9; p.vy = Math.sin(c.a) * c.v * 0.9;
          if (c === P.car) { addHeat(25); toast('Awas! Pejalan kaki ketabrak 🚨'); shake = Math.max(shake, 4); }
          break;
        }
      }
    }
  }

  // --- partikel ---
  for (const q of parts) { q.x += q.vx * k; q.y += q.vy * k; q.life -= k; }
  parts = parts.filter((q) => q.life > 0);

  // --- bersihkan & spawn ---
  cars = cars.filter((c) => {
    if (c.dead && c.deadT > 1200) return false;
    if (c.kind === 'cop' && c.leave > 420) return false;
    const d = Math.hypot(c.x - P.x, c.y - P.y);
    if (c.kind === 'civ' && d > 2300) return false;
    if (c.kind === 'parked' && d > 3200 && c !== P.car) return false;
    return true;
  });
  const civCount = cars.filter((c) => c.kind === 'civ').length;
  if (civCount < 18 && Math.random() < 0.05 * k) spawnCiv(false);

  // --- wanted ---
  stars = Math.min(5, Math.ceil(heat / 30));
  if (started) {
    const copNear = cars.some((c) => c.kind === 'cop' && !c.dead && Math.hypot(c.x - P.x, c.y - P.y) < 650);
    heat = Math.max(0, heat - (copNear ? 0.015 : 0.14) * k);
    const want = stars > 0 ? Math.min(6, stars + 1) : 0;
    const nCops = cars.filter((c) => c.kind === 'cop').length;
    spawnTimer -= k;
    if (stars > 0 && nCops < want && spawnTimer <= 0) { spawnCop(); spawnTimer = 90; }
    // ditangkap
    let near = false;
    for (const c of cars) {
      if (c.kind === 'cop' && !c.dead && Math.hypot(c.x - P.x, c.y - P.y) < 58) near = true;
    }
    if (stars > 0 && near && (!P.car || Math.abs(P.car.v) < 1.6)) bust += k; else bust = Math.max(0, bust - 2 * k);
    if (bust > 100) respawn('BUSTED!', 0.2);
    else if (P.hp <= 0) respawn('K.O.!', 0.1);

    // bengkel
    if (P.car && garageCD <= 0 && Math.abs(P.car.v) < 3.2) {
      for (const g of GARAGES) {
        if (Math.hypot(g.x - P.x, g.y - P.y) < 60 && (P.car.hp < 99 || heat > 0)) {
          if (money >= 60) {
            money -= 60; P.car.hp = 100; heat = 0; garageCD = 300;
            toast('🔧 Servis & cat ulang! -$60');
          } else { toast('Duit kurang ($60 buat servis)'); garageCD = 200; }
        }
      }
    }
    updateMission(k);
  }

  // --- kamera ---
  const lead = P.car ? P.car.v * 14 : 0;
  const tx = P.x + Math.cos(P.a) * lead, ty = P.y + Math.sin(P.a) * lead;
  cam.x += (tx - cam.x) * 0.12 * k; cam.y += (ty - cam.y) * 0.12 * k;
  const baseZ = W < 760 ? 0.72 : 1;
  const zt = baseZ * (P.car ? 1 - clamp(Math.abs(P.car.v) / 9.5, 0, 1) * 0.24 : 1.12);
  cam.z += (zt - cam.z) * 0.05 * k;
}

/* =========================================================
   RENDER
   ========================================================= */
function drawCar(c) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(-22, -9, 48, 26, 8); ctx.fill();
  const body = c.dead ? '#4b4b55' : c.color;
  ctx.fillStyle = body; rr(-23, -12, 46, 24, 6); ctx.fill();
  if (c.kind === 'cop' && !c.dead) {
    ctx.fillStyle = '#1b3a8a'; ctx.fillRect(-23, -3, 46, 6);
  }
  ctx.fillStyle = c.dead ? '#2c2c34' : shade(body.length === 7 ? body : '#888888', 0.8); rr(-8, -10, 18, 20, 4); ctx.fill();
  ctx.fillStyle = c.dead ? '#222' : '#bfe9ff'; ctx.fillRect(10, -9, 6, 18); ctx.fillRect(-14, -9, 4, 18);
  ctx.fillStyle = '#fff6c0'; ctx.fillRect(21, -10, 3, 5); ctx.fillRect(21, 5, 3, 5);
  ctx.fillStyle = c.brake ? '#ff2d55' : '#8b1a2e'; ctx.fillRect(-24, -10, 2, 5); ctx.fillRect(-24, 5, 2, 5);
  if (c.kind === 'cop' && !c.dead) {
    const on = Math.floor((time + c.flash * 10) / 8) % 2 === 0;
    ctx.fillStyle = on ? '#ff3355' : '#3a7bff'; ctx.fillRect(-2, -9, 5, 9);
    ctx.fillStyle = on ? '#3a7bff' : '#ff3355'; ctx.fillRect(-2, 0, 5, 9);
  }
  ctx.restore();
}
function headlights(c, night) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
  const g = ctx.createLinearGradient(20, 0, 180, 0);
  g.addColorStop(0, 'rgba(255,240,170,' + (0.5 * night).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(20, -8); ctx.lineTo(180, -58); ctx.lineTo(180, 58); ctx.lineTo(20, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#1b5f93'; ctx.fillRect(0, 0, W, H);

  const z = cam.z, vw = W / z, vh = H / z;
  const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
  const vx = cam.x - vw / 2 + sx, vy = cam.y - vh / 2 + sy;
  const inView = (x, y, m) => x > vx - m && x < vx + vw + m && y > vy - m && y < vy + vh + m;

  const dayT = (Math.sin(time * 0.0006 + 0.8) + 1) / 2;
  const night = clamp((dayT - 0.45) * 2.2, 0, 1);

  ctx.save(); ctx.scale(z, z); ctx.translate(-vx, -vy);

  // laut + pasir + tanah
  ctx.fillStyle = '#2b8bd0'; ctx.fillRect(vx - 10, vy - 10, vw + 20, vh + 20);
  ctx.fillStyle = '#f3dca2'; ctx.fillRect(-70, -70, WORLD + 140, WORLD + 140);
  ctx.fillStyle = '#4b4770'; ctx.fillRect(0, 0, WORLD, WORLD);

  // blok (trotoar, taman, bayangan gedung)
  for (const b of blocks) {
    if (b.ox > vx + vw + 60 || b.ox + BS < vx - 60 || b.oy > vy + vh + 60 || b.oy + BS < vy - 60) continue;
    ctx.fillStyle = '#5f5a86'; ctx.fillRect(b.ox, b.oy, BS, BS);
    ctx.strokeStyle = '#8d88b8'; ctx.lineWidth = 3; ctx.strokeRect(b.ox + 1.5, b.oy + 1.5, BS - 3, BS - 3);
    if (b.type === 'park') {
      ctx.fillStyle = '#37a56e'; rr(b.ox + 12, b.oy + 12, BS - 24, BS - 24, 22); ctx.fill();
      ctx.fillStyle = '#4fc488'; rr(b.ox + 60, b.oy + 60, BS - 120, BS - 120, 40); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(b.bx + 10, b.by + 10, b.bw, b.bh);
    }
  }

  // jalan
  ctx.fillStyle = '#2a2838';
  for (let r = 0; r <= NB; r++) {
    const p = r * BLK;
    if (p + ROAD >= vy && p <= vy + vh) ctx.fillRect(0, p, WORLD, ROAD);
    if (p + ROAD >= vx && p <= vx + vw) ctx.fillRect(p, 0, ROAD, WORLD);
  }
  // garis tengah & zebra cross
  ctx.strokeStyle = '#f4d35e'; ctx.lineWidth = 3; ctx.setLineDash([28, 24]); ctx.beginPath();
  for (let r = 0; r <= NB; r++) {
    const p = r * BLK + 64;
    if (p >= vy - 10 && p <= vy + vh + 10) for (let i = 0; i < NB; i++) { ctx.moveTo(i * BLK + ROAD + 14, p); ctx.lineTo((i + 1) * BLK - 14, p); }
    if (p >= vx - 10 && p <= vx + vw + 10) for (let i = 0; i < NB; i++) { ctx.moveTo(p, i * BLK + ROAD + 14); ctx.lineTo(p, (i + 1) * BLK - 14); }
  }
  ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  for (let r = 0; r <= NB; r++) {
    for (let c = 0; c <= NB; c++) {
      const ix = c * BLK, iy = r * BLK;
      if (ix > vx + vw || ix + ROAD < vx || iy > vy + vh || iy + ROAD < vy) continue;
      for (let s = 0; s < 8; s++) {
        const o = 8 + s * 14;
        ctx.fillRect(ix + o, iy - 12, 8, 10); ctx.fillRect(ix + o, iy + ROAD + 2, 8, 10);
        ctx.fillRect(ix - 12, iy + o, 10, 8); ctx.fillRect(ix + ROAD + 2, iy + o, 10, 8);
      }
    }
  }

  // bengkel
  for (const g of GARAGES) {
    if (!inView(g.x, g.y, 90)) continue;
    ctx.fillStyle = 'rgba(60,255,140,.28)'; ctx.beginPath(); ctx.arc(g.x, g.y, 54, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3cff8c'; ctx.lineWidth = 4; ctx.stroke();
    ctx.font = '34px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🔧', g.x, g.y + 2);
  }

  // pejalan kaki
  for (const p of peds) {
    if (!inView(p.x, p.y, 30)) continue;
    if (p.down > 0) {
      ctx.globalAlpha = 0.85; ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(p.x, p.y, 9, 5, p.rot, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.font = '14px serif'; ctx.textAlign = 'center'; ctx.fillText('💫', p.x, p.y - 10);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 3, 6, 4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, TAU); ctx.fill();
      ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, TAU); ctx.fill();
    }
  }

  // mobil
  for (const c of cars) if (inView(c.x, c.y, 60)) drawCar(c);

  // pemain jalan kaki
  if (!P.car) {
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(P.x + 2, P.y + 4, 10, 6, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.a);
    const sw = Math.sin(P.walk * 2) * 3;
    ctx.fillStyle = '#4b1d8f'; ctx.fillRect(-3 + sw, -6, 6, 4); ctx.fillRect(-3 - sw, 2, 6, 4);
    ctx.fillStyle = '#ff4fa3'; ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd9b8'; ctx.beginPath(); ctx.arc(2, 0, 4.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a1840'; ctx.beginPath(); ctx.arc(0, 0, 4.4, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
    ctx.restore();
  }

  // partikel
  for (const q of parts) {
    if (q.t === 'smoke') { ctx.fillStyle = 'rgba(40,40,50,' + (q.life / 80).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, q.s * (1 + (50 - q.life) / 40), 0, TAU); ctx.fill(); }
    else if (q.t === 'fire') { ctx.fillStyle = 'rgba(255,' + Math.floor(90 + q.life * 2) + ',40,' + (q.life / 60).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, q.s, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = '#ffe27a'; ctx.fillRect(q.x, q.y, 2, 2); }
  }

  // gedung (diekstrusi pseudo-3D) & pohon
  const cxr = cam.x, cyr = cam.y;
  for (const b of blocks) {
    if (b.ox > vx + vw + 140 || b.ox + BS < vx - 140 || b.oy > vy + vh + 140 || b.oy + BS < vy - 140) continue;
    if (b.type === 'park') {
      for (const t of b.trees) {
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(t.x + 4, t.y + 5, t.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1f8a56'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#34b97a'; ctx.beginPath(); ctx.arc(t.x - 3, t.y - 3, t.r * 0.6, 0, TAU); ctx.fill();
      }
      continue;
    }
    const f = 0.13 * b.h;
    const dx = (b.bx + b.bw / 2 - cxr) * f, dy = (b.by + b.bh / 2 - cyr) * f;
    // dinding
    ctx.fillStyle = b.wallA;
    ctx.beginPath();
    if (dx > 0) { ctx.moveTo(b.bx, b.by); ctx.lineTo(b.bx, b.by + b.bh); ctx.lineTo(b.bx + dx, b.by + b.bh + dy); ctx.lineTo(b.bx + dx, b.by + dy); }
    else { ctx.moveTo(b.bx + b.bw, b.by); ctx.lineTo(b.bx + b.bw, b.by + b.bh); ctx.lineTo(b.bx + b.bw + dx, b.by + b.bh + dy); ctx.lineTo(b.bx + b.bw + dx, b.by + dy); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = b.wallB;
    ctx.beginPath();
    if (dy > 0) { ctx.moveTo(b.bx, b.by); ctx.lineTo(b.bx + b.bw, b.by); ctx.lineTo(b.bx + b.bw + dx, b.by + dy); ctx.lineTo(b.bx + dx, b.by + dy); }
    else { ctx.moveTo(b.bx, b.by + b.bh); ctx.lineTo(b.bx + b.bw, b.by + b.bh); ctx.lineTo(b.bx + b.bw + dx, b.by + b.bh + dy); ctx.lineTo(b.bx + dx, b.by + b.bh + dy); }
    ctx.closePath(); ctx.fill();
    // atap
    const rx = b.bx + dx, ry = b.by + dy;
    ctx.fillStyle = b.roof; ctx.fillRect(rx, ry, b.bw, b.bh);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.strokeRect(rx + 1.5, ry + 1.5, b.bw - 3, b.bh - 3);
    ctx.fillStyle = b.roof2; ctx.fillRect(rx + 12, ry + 12, b.bw - 24, b.bh - 24);
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    for (const a of b.ac) ctx.fillRect(rx + a.x, ry + a.y, a.w, a.h);
    ctx.fillStyle = b.neon; ctx.fillRect(rx, ry + b.bh - 7, b.bw, 7);
  }

  // marker misi
  if (mission) {
    const tgt = mission.stage === 0 ? mission.A : mission.B, col = mission.stage === 0 ? '#c77dff' : '#ffd23f';
    const pulse = 1 + Math.sin(time * 0.12) * 0.12;
    ctx.fillStyle = col + '55'; ctx.beginPath(); ctx.arc(tgt.x, tgt.y, 62 * pulse, 0, TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.stroke();
    ctx.font = '34px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(mission.stage === 0 ? '📦' : '🏁', tgt.x, tgt.y);
  }

  // senja / malam
  const tr = Math.round(255 + (14 - 255) * night), tg = Math.round(110 + (10 - 110) * night), tb = Math.round(90 + (70 - 90) * night);
  const ta = 0.16 + (0.55 - 0.16) * night;
  ctx.fillStyle = 'rgba(' + tr + ',' + tg + ',' + tb + ',' + ta.toFixed(3) + ')';
  ctx.fillRect(vx - 5, vy - 5, vw + 10, vh + 10);

  // cahaya (additive)
  if (night > 0.05) {
    ctx.globalCompositeOperation = 'lighter';
    for (const c of cars) if (!c.dead && inView(c.x, c.y, 200)) headlights(c, night);
    if (!P.car) {
      const g = ctx.createRadialGradient(P.x, P.y, 2, P.x, P.y, 70);
      g.addColorStop(0, 'rgba(255,200,230,' + (0.35 * night).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,200,230,0)');
      ctx.fillStyle = g; ctx.fillRect(P.x - 70, P.y - 70, 140, 140);
    }
    for (const b of blocks) {
      if (b.type === 'park' || b.ox > vx + vw || b.ox + BS < vx || b.oy > vy + vh || b.oy + BS < vy) continue;
      ctx.fillStyle = b.neon; ctx.globalAlpha = 0.22 * night; ctx.fillRect(b.bx - 14, b.by + b.bh - 6, b.bw + 28, 26); ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  // panah penunjuk tujuan
  if (mission && started) {
    const tgt = mission.stage === 0 ? mission.A : mission.B, col = mission.stage === 0 ? '#c77dff' : '#ffd23f';
    const px = (tgt.x - cam.x) * z + W / 2, py = (tgt.y - cam.y) * z + H / 2;
    if (px < 20 || px > W - 20 || py < 20 || py > H - 20) {
      const ang = Math.atan2(py - H / 2, px - W / 2);
      const ex = clamp(px, 34, W - 34), ey = clamp(py, 90, H - 90);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }
  }
}

/* ---------- Minimap ---------- */
const MS = 0.1;
const mapImg = document.createElement('canvas');
mapImg.width = Math.ceil(WORLD * MS); mapImg.height = Math.ceil(WORLD * MS);
(function buildMap() {
  const m = mapImg.getContext('2d');
  m.fillStyle = '#1c3552'; m.fillRect(0, 0, mapImg.width, mapImg.height);
  m.fillStyle = '#3a3558'; m.fillRect(0, 0, WORLD * MS, WORLD * MS);
  for (const b of blocks) {
    m.fillStyle = b.type === 'park' ? '#2f8f5f' : '#4a4570';
    m.fillRect(b.ox * MS, b.oy * MS, BS * MS, BS * MS);
  }
  m.fillStyle = '#d6d0f0';
  for (let r = 0; r <= NB; r++) { m.fillRect(0, r * BLK * MS, WORLD * MS, ROAD * MS); m.fillRect(r * BLK * MS, 0, ROAD * MS, WORLD * MS); }
})();
function drawMinimap() {
  const S = 150, h = S / 2;
  mctx.clearRect(0, 0, S, S);
  mctx.save();
  mctx.beginPath(); mctx.arc(h, h, h, 0, TAU); mctx.clip();
  mctx.fillStyle = '#1c3552'; mctx.fillRect(0, 0, S, S);
  mctx.translate(h - P.x * MS, h - P.y * MS);
  mctx.drawImage(mapImg, 0, 0);
  const dot = (x, y, c, r) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(x * MS, y * MS, r, 0, TAU); mctx.fill(); };
  for (const g of GARAGES) dot(g.x, g.y, '#3cff8c', 4);
  for (const c of cars) if (c.kind === 'cop' && !c.dead) dot(c.x, c.y, Math.floor(time / 10) % 2 ? '#ff3355' : '#3a7bff', 3);
  if (mission) { const t = mission.stage === 0 ? mission.A : mission.B; dot(t.x, t.y, mission.stage === 0 ? '#c77dff' : '#ffd23f', 5); }
  mctx.translate(P.x * MS, P.y * MS); mctx.rotate(P.a);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#ff4fa3'; mctx.lineWidth = 2;
  mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, -5); mctx.lineTo(-5, 5); mctx.closePath(); mctx.stroke(); mctx.fill();
  mctx.restore();
}

/* ---------- HUD ---------- */
const elMoney = $('money'), elMission = $('mission'), elSpeed = $('speed'), elHp = $('hpbar'), elCar = $('carbar');
function updateHud() {
  elMoney.textContent = '$' + money.toLocaleString('en-US');
  [...starsEl.children].forEach((s, i) => s.classList.toggle('on', i < stars));
  elHp.style.width = clamp(P.hp, 0, 100) + '%';
  elCar.style.width = (P.car ? clamp(P.car.hp, 0, 100) : 0) + '%';
  elSpeed.firstChild.nodeValue = String(P.car ? Math.round(Math.abs(P.car.v) * 14) : 0);
  if (mission) {
    elMission.textContent = mission.stage === 0
      ? '📦 Ambil paket (titik ungu) · ' + Math.round(dist(P, mission.A) / 20) + ' m'
      : '🏁 Antar ke titik kuning · ' + Math.round(dist(P, mission.B) / 20) + ' m · ⏱ ' + Math.max(0, Math.ceil(mission.time)) + 's';
  } else elMission.textContent = '';
  if (bust > 5) elMission.textContent = '🚨 Kamu hampir ditangkap! Kabur!';
}

/* ---------- Loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  update(dt / 16.667);
  render();
  if (started && (hudTick += dt) > 90) { hudTick = 0; updateHud(); drawMinimap(); }
  requestAnimationFrame(frame);
}

/* ---------- Mulai ---------- */
function initWorld() {
  const car = mkCar(START.x + 60, START.y + 56, 0, '#ff4fa3', 'parked');
  cars.push(car);
  for (let i = 0; i < 16; i++) spawnCiv(true);
  for (let i = 0; i < 48; i++) peds.push(mkPed());
}
initWorld();

$('startBtn').addEventListener('click', () => {
  started = true;
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) $('touch').classList.remove('hidden');
  newMission(); updateHud(); drawMinimap();
  toast('Naik mobil pink di dekatmu (tekan E / 🚪) lalu ambil paket! 📦');
});

requestAnimationFrame(frame);
})();
