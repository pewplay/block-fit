// ================================================================
//  BLOCK FIT — PewPlay
//  @bg #2a1d14
//  @accent #ffb347
//  @files art.js
//  Griglia 10×10 di legno: trascina i tre pezzi, completa righe e
//  colonne per liberarle. Finisce quando nessun pezzo trova posto.
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store, lerp } = PP;
  const A = PP.art;

  const GAME_ID = 'block-fit';
  const N = 10;
  const MODES = [{ label: 'Classic', desc: 'Play until no piece fits' }, { label: 'Three minutes', desc: 'Score as much as you can in 3:00' }];
  const P = (s, w) => ({ cells: s, w });
  const SHAPES = [
    P([[0, 0]], 2),
    P([[0, 0], [1, 0]], 3), P([[0, 0], [0, 1]], 3),
    P([[0, 0], [1, 0], [2, 0]], 3), P([[0, 0], [0, 1], [0, 2]], 3),
    P([[0, 0], [1, 0], [2, 0], [3, 0]], 2), P([[0, 0], [0, 1], [0, 2], [0, 3]], 2),
    P([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], 1), P([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], 1),
    P([[0, 0], [1, 0], [0, 1], [1, 1]], 3),
    P([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]], 1),
    P([[0, 0], [1, 0], [0, 1]], 2), P([[0, 0], [1, 0], [1, 1]], 2), P([[0, 0], [0, 1], [1, 1]], 2), P([[1, 0], [0, 1], [1, 1]], 2),
    P([[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], 1), P([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], 1), P([[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], 1), P([[2, 0], [2, 1], [0, 2], [1, 2], [2, 2]], 1),
  ];
  const TINTS = ['#e8794a', '#e9b94a', '#7cb85a', '#4fa6c8', '#9a72c8', '#d95f7f', '#5bbf9e'];

  let mode = 0, stuckT = 0;
  let grid, tray, score, best, combo, drag, over, clearing, timer, placed, popT;
  let geo = {};

  function randPiece() {
    const tot = SHAPES.reduce((a, s) => a + s.w, 0);
    let r = Math.random() * tot;
    for (const s of SHAPES) { r -= s.w; if (r < 0) return { cells: s.cells, color: TINTS[Math.floor(Math.random() * TINTS.length)] }; }
    return { cells: SHAPES[0].cells, color: TINTS[0] };
  }
  function refill() { tray = [randPiece(), randPiece(), randPiece()]; popT = 0; }
  function start() {
    grid = Array.from({ length: N }, () => new Array(N).fill(null));
    score = 0; combo = 0; drag = null; over = false; clearing = []; timer = 0; placed = 0;
    refill();
    store.set('played', store.get('played', 0) + 1);
  }
  const fits = (pc, gx, gy) => pc.cells.every(([x, y]) => { const X = gx + x, Y = gy + y; return X >= 0 && Y >= 0 && X < N && Y < N && !grid[Y][X]; });
  const anyFit = pc => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fits(pc, x, y)) return true; return false; };

  function place(i, gx, gy) {
    const pc = tray[i];
    for (const [x, y] of pc.cells) grid[gy + y][gx + x] = pc.color;
    tray[i] = null; placed++;
    score += pc.cells.length;
    sfx.tone(320, 0.05, 'triangle', 0.09); sfx.noise(0.04, 0.06, 2600);
    const rows = [], cols = [];
    for (let k = 0; k < N; k++) { if (grid[k].every(Boolean)) rows.push(k); if (grid.every(r => r[k])) cols.push(k); }
    const n = rows.length + cols.length;
    if (n) {
      combo++;
      const pts = 10 * n * (n + 1) / 2 * 2 + (combo > 1 ? combo * 10 : 0);
      score += pts;
      const cells = new Set();
      rows.forEach(r => { for (let x = 0; x < N; x++) cells.add(r * N + x); });
      cols.forEach(c => { for (let y = 0; y < N; y++) cells.add(y * N + c); });
      clearing = [...cells].map(k => ({ x: k % N, y: (k / N) | 0, color: grid[(k / N) | 0][k % N], t: -((k % N) + ((k / N) | 0)) * 0.012 }));
      for (const c of clearing) grid[c.y][c.x] = null;
      const cx = geo.bx + (gx + 1) * geo.c, cy = geo.by + gy * geo.c;
      PP.floatText(`+${pts}${combo > 1 ? `  combo ×${combo}` : ''}`, cx, cy, n > 1 ? '#ffd166' : '#fff', 18 + n * 3);
      sfx.tone(600 + n * 90, 0.12, 'triangle', 0.1); setTimeout(() => sfx.tone(900 + n * 90, 0.1, 'sine', 0.07), 80);
      if (n >= 3) PP.shake = 5;
    } else combo = 0;
    if (tray.every(t => !t)) refill();
  }
  function end() {
    over = true;
    const key = `best-${mode}`, b = store.get(key, 0), rec = score > b;
    if (rec) store.set(key, score);
    if (rec) sfx.win(); else sfx.lose();
    PP.game.overDelay = 500;
    PP.result({ title: mode === 1 && timer >= 180 ? 'Time!' : 'No more room', score, record: rec && b > 0, best: Math.max(b, score), stats: [{ label: 'Pieces', value: placed }] });
  }

  // ── GEOMETRIA ───────────────────────────────────
  function layout() {
    const W = PP.W, H = PP.H, top = 56, side = W / H > 1.2;
    let size, bx, by, tray;
    if (side) {
      size = Math.min(H - top - 16, W * 0.58, 640);
      bx = W / 2 - size / 2 - Math.min(160, W * 0.12); by = top + (H - top - 16 - size) / 2;
      tray = { x: bx + size + 24, y: by, w: W - (bx + size + 24) - 14, h: size, vertical: true };
    } else {
      size = Math.min(W - 24, H - top - 190, 640);
      bx = (W - size) / 2; by = top + Math.max(0, (H - top - size - 180) / 2);
      tray = { x: 10, y: by + size + 16, w: W - 20, h: Math.min(170, H - by - size - 26), vertical: false };
    }
    geo = { W, H, size, bx, by, c: size / N, tray };
  }
  function slot(i) {
    const t = geo.tray;
    return t.vertical ? { x: t.x + t.w / 2, y: t.y + t.h * (i + 0.5) / 3 } : { x: t.x + t.w * (i + 0.5) / 3, y: t.y + t.h / 2 };
  }
  const traySize = () => Math.min(geo.c * 0.82, (geo.tray.vertical ? geo.tray.h / 3 : geo.tray.w / 3) / 5.3, (geo.tray.vertical ? geo.tray.w : geo.tray.h) / 5.3);

  function tile(ctx, x, y, s, col, a = 1) {
    ctx.save(); ctx.globalAlpha = a;
    A.panel(ctx, x + 1.5, y + 1.5, s - 3, s - 5, s * 0.16, col, { depth: Math.max(2, s * 0.08), gloss: 0.35 });
    // venatura leggera sul tassello
    ctx.globalAlpha = a * 0.18; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + s * 0.2, y + s * 0.3); ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.22, x + s * 0.8, y + s * 0.32); ctx.stroke();
    ctx.restore();
  }
  function drawPiece(ctx, pc, cx, cy, s, a = 1) {
    const w = Math.max(...pc.cells.map(c => c[0])) + 1, h = Math.max(...pc.cells.map(c => c[1])) + 1;
    for (const [x, y] of pc.cells) tile(ctx, cx - w * s / 2 + x * s, cy - h * s / 2 + y * s, s, pc.color, a);
  }

  function draw(ctx, W, H) {
    layout();
    A.fillTex(ctx, 'wood', { color: '#3d2a1c', rings: 9, seed: 61, warp: 0.8 }, 0, 0, W, H);
    A.vignette(ctx, W, H, 0.6);
    const { bx, by, size, c } = geo;
    // tavola
    A.drop(ctx, 26, 12, 0.6, () => { ctx.fillStyle = '#8b5a32'; ctx.beginPath(); ctx.roundRect(bx - 10, by - 10, size + 20, size + 20, 16); ctx.fill(); });
    ctx.save(); ctx.beginPath(); ctx.roundRect(bx - 10, by - 10, size + 20, size + 20, 16); ctx.clip();
    A.fillTex(ctx, 'wood', { color: '#9b6438', dark: '#6a3d1b', rings: 16, seed: 62, warp: 0.7 }, bx - 10, by - 10, size + 20, size + 20); ctx.restore();
    ctx.fillStyle = 'rgba(40,22,10,.55)'; ctx.beginPath(); ctx.roundRect(bx, by, size, size, 8); ctx.fill();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      ctx.fillStyle = (x + y) % 2 ? 'rgba(255,230,200,.06)' : 'rgba(255,230,200,.1)';
      ctx.beginPath(); ctx.roundRect(bx + x * c + 2, by + y * c + 2, c - 4, c - 4, c * 0.12); ctx.fill();
    }
    if (!grid) return;
    // anteprima del pezzo trascinato
    let target = null;
    if (drag && drag.moved) {
      const pc = tray[drag.i], s = c;
      const w = Math.max(...pc.cells.map(q => q[0])) + 1, h = Math.max(...pc.cells.map(q => q[1])) + 1;
      const gx = Math.round((drag.x - w * s / 2 - bx) / c), gy = Math.round((drag.y - h * s / 2 - by) / c);
      if (fits(pc, gx, gy)) {
        target = { gx, gy };
        // righe/colonne che si completerebbero
        const tmp = grid.map(r => r.slice()); for (const [x, y] of pc.cells) tmp[gy + y][gx + x] = 1;
        ctx.fillStyle = 'rgba(255,214,102,.22)';
        for (let k = 0; k < N; k++) { if (tmp[k].every(Boolean)) ctx.fillRect(bx, by + k * c, size, c); if (tmp.every(r => r[k])) ctx.fillRect(bx + k * c, by, c, size); }
        for (const [x, y] of pc.cells) tile(ctx, bx + (gx + x) * c, by + (gy + y) * c, c, pc.color, 0.35);
      }
      drag.target = target;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) tile(ctx, bx + x * c, by + y * c, c, grid[y][x]);
    for (const q of clearing) { if (q.t < 0) { tile(ctx, bx + q.x * c, by + q.y * c, c, q.color); continue; } const k = 1 - q.t * 3; if (k <= 0) continue; const s = c * (0.6 + k * 0.4); ctx.save(); ctx.globalAlpha = k; tile(ctx, bx + q.x * c + (c - s) / 2, by + q.y * c + (c - s) / 2 - q.t * 20, s, '#fff4d6'); ctx.restore(); }
    // vassoio
    const ts = traySize();
    tray.forEach((pc, i) => {
      if (!pc) return;
      const p = slot(i), ok = anyFit(pc);
      const k = Math.min(1, popT * 4 - i * 0.3);
      if (k <= 0) return;
      if (drag && drag.i === i && drag.moved) return;
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(PP.easeOut(clamp(k, 0, 1)), PP.easeOut(clamp(k, 0, 1)));
      drawPiece(ctx, pc, 0, 0, ts, ok ? 1 : 0.35); ctx.restore();
    });
    if (drag && drag.moved) drawPiece(ctx, tray[drag.i], drag.x, drag.y, c * 0.98, 0.95);
    PP.drawFx();
    PP.text(`${score}`, 14, 25, 24, '#fff', 'left', 900);
    PP.text(mode === 1 ? `${fmt(Math.max(0, 180 - timer))} left · best ${store.get(`best-${mode}`, 0)}` : `best ${store.get(`best-${mode}`, 0)}${combo > 1 ? ` · combo ×${combo}` : ''}`, 14, 46, 11.5, 'rgba(255,255,255,.72)', 'left', 650);
    A.grain(ctx, W, H, 0.04);
  }
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  // ── INPUT ───────────────────────────────────────
  function pointerDown(p) {
    if (!grid || over) return;
    const ts = traySize();
    let best = -1, bd = Infinity;
    tray.forEach((pc, i) => { if (!pc) return; const q = slot(i), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
    if (best < 0 || bd > ts * 4) return;
    // su touch il pezzo sta sopra il dito
    const lift = p.type === 'touch' ? geo.c * 1.6 : 0;
    drag = { i: best, x: p.x, y: p.y - lift, lift, sx: p.x, sy: p.y, moved: false };
    sfx.tone(480, 0.03, 'sine', 0.05);
  }
  function pointerMove(p) { if (drag) { drag.x = p.x; drag.y = p.y - drag.lift; if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 4) drag.moved = true; } }
  function pointerUp() {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.target) place(d.i, d.target.gx, d.target.gy);
    else if (d.moved) sfx.tone(200, 0.05, 'sine', 0.04);
  }
  function update(dt) {
    if (!grid) return;
    popT += dt;
    for (const q of clearing) q.t += dt;
    clearing = clearing.filter(q => q.t < 0.4);
    if (!over && mode === 1) { timer += dt; if (timer >= 180) return end(); }
    if (!over && !drag && !tray.some(t => t && anyFit(t))) { stuckT += dt; if (stuckT > 0.7) end(); } else stuckT = 0;
  }

  function demo(n) {
    start();
    if (!n) return;
    for (let k = 0; k < [0, 12, 22, 6][n]; k++) {
      for (let i = 0; i < 3; i++) { const pc = tray[i]; if (!pc) continue; let done = false; for (let y = N - 1; y >= 0 && !done; y--) for (let x = 0; x < N && !done; x++) if (fits(pc, x, y) && Math.random() < 0.5) { place(i, x, y); done = true; } }
    }
    clearing = []; PP.clearFx(); popT = 5; over = false;
    for (let k = 0; k < 50 && !tray.every(t => t && anyFit(t)); k++) refill();
    popT = 5;
    if (n === 3) { const i = tray.findIndex(Boolean); const q = slot(i); drag = { i, x: geo.bx + geo.c * 4, y: geo.by + geo.c * 3, lift: 0, sx: q.x, sy: q.y, moved: true }; }
  }

  function icon(c, S) {
    A.fillTex(c, 'wood', { color: '#9b6438', dark: '#6a3d1b', rings: 12, seed: 62 }, 0, 0, S, S);
    const s = S / 5.6, o = S * 0.08;
    const layout0 = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0], [0, 1, 1], [0, 2, 1], [1, 2, 1], [3, 2, 3], [4, 2, 3], [3, 3, 3], [4, 3, 3], [0, 4, 4], [1, 4, 4], [2, 4, 4], [2, 3, 2]];
    for (const [x, y, t] of layout0) tile(c, o + x * s * 1.02, o + y * s * 1.02, s, TINTS[t]);
  }

  PP.run({
    id: GAME_ID,
    title: 'Block Fit',
    intro: 'Drag the pieces onto the 10×10 board. Fill a whole row or column to clear it.\nThe game ends when none of your pieces fits.',
    stats: () => [{ label: 'Best', value: store.get(`best-${mode}`, 0), hi: true }, { label: 'Games', value: store.get('played', 0) }],
    choices: () => [{ label: 'Mode', style: 'cards', value: mode, options: MODES, onChange: i => { mode = i; store.set('mode', i); PP.showMain(); } }],
    pauseText: () => `${score} points`,
    init() { mode = store.get('mode', 0); },
    start, update, draw, pointerDown, pointerMove, pointerUp, demo, icon,
  });
})();
