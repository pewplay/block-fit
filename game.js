// ================================================================
//  BLOCK FIT — PewPlay
//  Griglia 10×10: trascina i tre pezzi, completa righe e colonne per
//  liberarle. Finisce quando nessun pezzo trova posto.
//  Si gioca con mouse, dito o tastiera (1–3, frecce, Spazio).
//  Zero-bar HUD: mode panel top-left, big scoreboard top-centre, red
//  fullscreen + pause/sound top-right (also in the menu). Calm sand +
//  terracotta/sage identity, deep moss in the dark theme. Drag only:
//  no touch buttons. No online, so no ping.
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store } = PP;

  const GAME_ID = 'block-fit';
  PP.id = GAME_ID;   // prefisso dei salvataggi già prima di PP.run
  const N = 10;
  const MODES = ['Classic', 'Three minutes'];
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
  const TINTS = ['#f08a2e', '#f2b632', '#22a95b', '#2f6fe4', '#e05299', '#e5484d', '#16b3c9'];

  // colori che cambiano con il tema del sito (chiaro / scuro)
  const THEMES = {
    dark: { bg: '#18261d', bg2: '#1e3226', board: '#213528', edge: '#3a5a44', cell: '#2a4433', glow: 'rgba(240,180,90,.22)', text: '#f2f5ec', muted: '#b3c2ae', tray: '#213528', trayEdge: '#3a5a44', flash: '#ffe9b0', big: '#f0b45a', bad: '#ff7a6e' },
    light: { bg: '#f4ecdc', bg2: '#f1e3c8', board: '#fffaf0', edge: '#d9c8a9', cell: '#f0e4cc', glow: 'rgba(198,93,33,.18)', text: '#2e2a20', muted: '#7c7260', tray: '#e6ecd9', trayEdge: '#c4d0ae', flash: '#fff0c2', big: '#c65d21', bad: '#c0392b' },
  };
  let COL = THEMES.dark;
  function applyTheme() {
    const t = (window.PewPlayTheme && window.PewPlayTheme.get()) || 'dark';
    COL = THEMES[t] || THEMES.dark;
  }

  let mode = 0, stuckT = 0;
  let grid, tray, score, combo, drag, over, clearing, timer, placed, popT, kb;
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
    score = 0; combo = 0; drag = null; over = false; clearing = []; timer = 0; placed = 0; kb = null; stuckT = 0;
    refill();
    store.set('played', store.get('played', 0) + 1);
  }
  const fits = (pc, gx, gy) => pc.cells.every(([x, y]) => { const X = gx + x, Y = gy + y; return X >= 0 && Y >= 0 && X < N && Y < N && !grid[Y][X]; });
  const anyFit = pc => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fits(pc, x, y)) return true; return false; };
  const dims = pc => ({ w: Math.max(...pc.cells.map(c => c[0])) + 1, h: Math.max(...pc.cells.map(c => c[1])) + 1 });
  const num = n => Number(n).toLocaleString('en-US');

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
      PP.floatText(`+${pts}${combo > 1 ? `  combo ×${combo}` : ''}`, cx, cy, n > 1 ? COL.big : COL.text, 18 + n * 3);
      sfx.tone(600 + n * 90, 0.12, 'triangle', 0.1); setTimeout(() => sfx.tone(900 + n * 90, 0.1, 'sine', 0.07), 80);
      if (n >= 3) PP.shake = 4;
    } else combo = 0;
    if (tray.every(t => !t)) refill();
    if (kb) { kb.i = tray.findIndex(Boolean); clampKb(); }
  }
  function end() {
    over = true; drag = null;
    const key = `best-${mode}`, b = store.get(key, 0), rec = score > b;
    if (rec) store.set(key, score);
    if (rec && b > 0) sfx.win(); else sfx.lose();
    const eyebrow = rec && b > 0 ? 'New record' : mode === 1 && timer >= 180 ? 'Time is up' : 'No more room';
    PP.over(eyebrow, `${MODES[mode]} · ${num(score)} points\n${placed} pieces placed · best ${num(Math.max(b, score))}`, 600);
  }

  // ── GEOMETRIA ───────────────────────────────────
  // Margini dal bordo (px CSS, come snake/blast-maze): tavola (con la cornice) e vassoio a EDGE dai bordi,
  // riga in alto (punti) a HEAD_X dai lati e HEAD_Y dall'alto, lontana dagli angoli arrotondati del telefono;
  // in più la zona sicura (notch, angoli, barra dei gesti) letta da un div nascosto con env(safe-area-inset-*).
  const EDGE = 16, FRAME = 8;
  // spazio in alto per modo/scoreboard/pulsanti (in verticale lo scoreboard è in seconda riga)
  const topReserve = () => (PP.W <= 640 ? 150 : 94);
  let SAFE = { t: 0, r: 0, b: 0, l: 0 }, safeEl = null, safeKey = '';
  function readSafe() {
    const key = PP.W + 'x' + PP.H;
    if (key === safeKey) return;
    safeKey = key;
    if (!safeEl) {
      safeEl = document.createElement('div');
      safeEl.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.appendChild(safeEl);
    }
    const cs = getComputedStyle(safeEl);
    SAFE = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  }
  function layout() {
    readSafe();
    const W = PP.W, H = PP.H, side = W / H > 1.2;
    // spazio utile per tavola (cornice compresa) e vassoio
    const L = SAFE.l + EDGE, R = W - SAFE.r - EDGE, T = SAFE.t + topReserve(), B = H - SAFE.b - EDGE;
    let size, bx, by, tr;
    if (side) {
      size = Math.min(B - T - FRAME * 2, (R - L) * 0.58, 600);
      size = Math.min(size, R - L - FRAME * 2 - 16 - 120);
      const tw = Math.min(220, Math.max(120, R - L - FRAME * 2 - size - 16 - 40));
      bx = Math.round(L + FRAME + (R - L - FRAME * 2 - size - 16 - tw) / 2); by = T + FRAME + (B - T - FRAME * 2 - size) / 2;
      tr = { x: bx + size + FRAME + 16, y: by, w: tw, h: size, vertical: true };
    } else {
      size = Math.min(R - L - FRAME * 2, B - T - FRAME - 14 - 140, 600);
      const th = Math.min(150, B - T - FRAME - size - 14);
      bx = L + FRAME + (R - L - FRAME * 2 - size) / 2; by = T + FRAME + Math.max(0, (B - T - FRAME - size - 14 - th) / 2);
      tr = { x: L, y: by + size + 14, w: R - L, h: th, vertical: false };
    }
    geo = { W, H, size, bx, by, c: size / N, tray: tr };
  }
  function slot(i) {
    const t = geo.tray;
    return t.vertical ? { x: t.x + t.w / 2, y: t.y + t.h * (i + 0.5) / 3 } : { x: t.x + t.w * (i + 0.5) / 3, y: t.y + t.h / 2 };
  }
  const traySize = () => Math.min(geo.c * 0.92, (geo.tray.vertical ? geo.tray.h / 3 : geo.tray.w / 3) / 5.3, (geo.tray.vertical ? geo.tray.w : geo.tray.h) / 5.3);

  function tile(ctx, x, y, s, col, a) {
    ctx.globalAlpha = a === undefined ? 1 : a;
    const g = Math.max(1, Math.round(s * 0.06));
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x + g, y + g, s - 2 * g, s - 2 * g, s * 0.16); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.roundRect(x + g, y + g, s - 2 * g, Math.max(2, s * 0.18), [s * 0.16, s * 0.16, 0, 0]); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawPiece(ctx, pc, cx, cy, s, a) {
    const { w, h } = dims(pc);
    for (const [x, y] of pc.cells) tile(ctx, cx - w * s / 2 + x * s, cy - h * s / 2 + y * s, s, pc.color, a);
  }
  // anteprima: dove andrebbe il pezzo e quali linee libera
  function ghost(ctx, pc, gx, gy) {
    const { bx, by, c, size } = geo;
    if (!fits(pc, gx, gy)) return false;
    const tmp = grid.map(r => r.slice()); for (const [x, y] of pc.cells) tmp[gy + y][gx + x] = 1;
    ctx.fillStyle = COL.glow;
    for (let k = 0; k < N; k++) { if (tmp[k].every(Boolean)) ctx.fillRect(bx, by + k * c, size, c); if (tmp.every(r => r[k])) ctx.fillRect(bx + k * c, by, c, size); }
    for (const [x, y] of pc.cells) tile(ctx, bx + (gx + x) * c, by + (gy + y) * c, c, pc.color, 0.4);
    return true;
  }

  // sfondo: gradiente sabbia + tessere fantasma ai lati (deterministiche)
  const DECO = [[0.07,0.24,36,'#7d9b5e'],[0.11,0.58,26,'#e9a13b'],[0.06,0.82,30,'#c65d21'],[0.17,0.4,18,'#16b3c9'],
    [0.93,0.28,32,'#e05299'],[0.89,0.62,24,'#7d9b5e'],[0.95,0.84,28,'#f2b632'],[0.83,0.44,16,'#c65d21'],
    [0.25,0.12,16,'#7d9b5e'],[0.75,0.1,18,'#e9a13b']];
  function drawBg(ctx, W, H) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, COL.bg); g.addColorStop(1, COL.bg2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const [fx, fy, s, col] of DECO) {
      ctx.globalAlpha = 0.12; ctx.fillStyle = col;
      ctx.beginPath(); ctx.roundRect(fx * W - s / 2, fy * H - s / 2, s, s, s * 0.2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function draw(ctx, W, H) {
    layout();
    drawBg(ctx, W, H);
    syncHud();
    const { bx, by, size, c } = geo;
    ctx.fillStyle = COL.board; ctx.beginPath(); ctx.roundRect(bx - FRAME, by - FRAME, size + FRAME * 2, size + FRAME * 2, 14); ctx.fill();
    ctx.strokeStyle = COL.edge; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = COL.cell;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { ctx.beginPath(); ctx.roundRect(bx + x * c + 2, by + y * c + 2, c - 4, c - 4, c * 0.14); ctx.fill(); }
    const t = geo.tray;
    ctx.fillStyle = COL.tray; ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 12); ctx.fill();
    ctx.strokeStyle = COL.trayEdge; ctx.lineWidth = 1.5; ctx.stroke();
    PP.text('DRAG A PIECE', t.x + t.w / 2, t.vertical ? t.y + 16 : t.y + t.h - 15, 11, COL.muted, 'center', 800);
    if (t.vertical && t.h > 420) PP.text('Fill a row or a column to clear it', t.x + t.w / 2, t.y + t.h - 18, 11.5, COL.muted, 'center', 600);
    if (!grid) return;
    if (drag && drag.moved) {
      const pc = tray[drag.i], { w, h } = dims(pc);
      const gx = Math.round((drag.x - w * c / 2 - bx) / c), gy = Math.round((drag.y - h * c / 2 - by) / c);
      drag.target = ghost(ctx, pc, gx, gy) ? { gx, gy } : null;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) tile(ctx, bx + x * c, by + y * c, c, grid[y][x]);
    for (const q of clearing) {
      if (q.t < 0) { tile(ctx, bx + q.x * c, by + q.y * c, c, q.color); continue; }
      const k = 1 - q.t * 3; if (k <= 0) continue;
      const s = c * (0.6 + k * 0.4);
      tile(ctx, bx + q.x * c + (c - s) / 2, by + q.y * c + (c - s) / 2, s, COL.flash, k);
    }
    // tastiera: pezzo scelto sulla griglia
    if (kb && !drag && tray[kb.i] && !over) {
      const pc = tray[kb.i];
      if (!ghost(ctx, pc, kb.gx, kb.gy)) {
        for (const [x, y] of pc.cells) tile(ctx, bx + (kb.gx + x) * c, by + (kb.gy + y) * c, c, pc.color, 0.35);
      }
      const { w, h } = dims(pc);
      ctx.strokeStyle = fits(pc, kb.gx, kb.gy) ? COL.big : COL.bad; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(bx + kb.gx * c - 1, by + kb.gy * c - 1, w * c + 2, h * c + 2, c * 0.18); ctx.stroke();
    }
    // vassoio
    const ts = traySize();
    tray.forEach((pc, i) => {
      if (!pc) return;
      const p = slot(i), ok = anyFit(pc);
      const k = Math.min(1, popT * 4 - i * 0.3);
      if (k <= 0) return;
      if (drag && drag.i === i && drag.moved) return;
      if (kb && kb.i === i) {
        ctx.strokeStyle = COL.big; ctx.lineWidth = 2;
        const t = geo.tray, r = Math.min(ts * 3.1, (t.vertical ? t.w / 2 : t.h / 2) - 4, (t.vertical ? t.h : t.w) / 6 - 4); ctx.beginPath(); ctx.roundRect(p.x - r, p.y - r, r * 2, r * 2, 12); ctx.stroke();
      }
      const e = PP.easeOut(clamp(k, 0, 1));
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(e, e);
      drawPiece(ctx, pc, 0, 0, ts, ok ? 1 : 0.3); ctx.restore();
    });
    if (drag && drag.moved) drawPiece(ctx, tray[drag.i], drag.x, drag.y, c * 0.98, 0.95);
    PP.drawFx();
  }
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  // ── INPUT ───────────────────────────────────────
  function pointerDown(p) {
    if (!grid || over) return;
    const ts = traySize();
    let best = -1, bd = Infinity;
    tray.forEach((pc, i) => { if (!pc) return; const q = slot(i), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
    if (best < 0 || bd > ts * 4) return;
    kb = null;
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
  function clampKb() {
    if (!kb || kb.i < 0 || !tray[kb.i]) { kb = null; return; }
    const { w, h } = dims(tray[kb.i]);
    kb.gx = clamp(kb.gx, 0, N - w); kb.gy = clamp(kb.gy, 0, N - h);
  }
  function keyDown(code) {
    if (!grid || over || drag) return;
    const pickNext = d => {
      let i = kb ? kb.i : -1;
      for (let k = 0; k < 3; k++) { i = (i + d + 3) % 3; if (tray[i]) return i; }
      return -1;
    };
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      const i = Number(code.slice(-1)) - 1;
      if (!tray[i]) return;
      kb = kb ? { ...kb, i } : { i, gx: 3, gy: 3 }; clampKb(); sfx.tone(480, 0.03, 'sine', 0.05); return;
    }
    if (code === 'KeyQ' || code === 'KeyE') {
      const i = pickNext(code === 'KeyQ' ? -1 : 1); if (i < 0) return;
      kb = kb ? { ...kb, i } : { i, gx: 3, gy: 3 }; clampKb(); return;
    }
    const mv = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[code];
    if (mv) {
      if (!kb) { const i = pickNext(1); if (i < 0) return; kb = { i, gx: 3, gy: 3 }; }
      else { kb.gx += mv[0]; kb.gy += mv[1]; }
      clampKb(); return;
    }
    if ((code === 'Space' || code === 'Enter') && kb && tray[kb.i]) {
      if (fits(tray[kb.i], kb.gx, kb.gy)) place(kb.i, kb.gx, kb.gy); else sfx.tone(200, 0.05, 'sine', 0.04);
    }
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
    if (!n) return;
    for (let k = 0; k < [0, 12, 22, 6][n]; k++) {
      for (let i = 0; i < 3; i++) { const pc = tray[i]; if (!pc) continue; let done = false; for (let y = N - 1; y >= 0 && !done; y--) for (let x = 0; x < N && !done; x++) if (fits(pc, x, y) && Math.random() < 0.5) { place(i, x, y); done = true; } }
    }
    clearing = []; PP.clearFx(); over = false;
    for (let k = 0; k < 50 && !tray.every(t => t && anyFit(t)); k++) refill();
    popT = 5;
    if (n === 3) { layout(); const i = tray.findIndex(Boolean); const q = slot(i); drag = { i, x: geo.bx + geo.c * 4, y: geo.by + geo.c * 3, lift: 0, sx: q.x, sy: q.y, moved: true }; }
  }

  // ── HUD DOM: modalità alto-sinistra, scoreboard grande alto-centro ──
  const $id = id => document.getElementById(id);
  const hudMode = $id('hud-mode'), hudModeName = $id('hud-mode-name'), hudModeSub = $id('hud-mode-sub');
  const scoreEl = $id('scoreboard');
  const sbNames = [$id('sb-name-1'), $id('sb-name-2'), $id('sb-name-3')];
  const sbVals = [$id('sb-val-1'), $id('sb-val-2'), $id('sb-val-3')];
  let hudCache = '';
  function syncHud() {
    const inGame = PP.state !== 'menu' && !!grid;
    hudMode.classList.toggle('hidden', !inGame);
    scoreEl.classList.toggle('hidden', !inGame);
    if (!inGame) { hudCache = ''; return; }
    const best = Math.max(store.get(`best-${mode}`, 0), score);
    const cells = mode === 1
      ? [['Score', num(score)], ['Best', num(best)], ['Time left', fmt(Math.max(0, 180 - timer))]]
      : [['Score', num(score)], ['Best', num(best)], [combo > 1 ? 'Combo' : 'Pieces', combo > 1 ? '×' + combo : placed]];
    const sub = mode === 1 ? 'Beat the clock' : 'No clock · fill rows & columns';
    const key = mode + '|' + cells.flat().join('|');
    if (key === hudCache) return;
    hudCache = key;
    hudModeName.textContent = MODES[mode];
    hudModeSub.textContent = sub;
    cells.forEach(([k, v], i) => { sbNames[i].textContent = k; sbVals[i].textContent = v; });
  }

  // ── fullscreen: pulsante rosso dentro il gioco, anche in menu ──
  // Safari iPhone non ha il fullscreen degli elementi: pulsante nascosto.
  // Se la richiesta viene rifiutata (iframe senza allowfullscreen) si nasconde.
  const btnFs = $id('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    const el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('pointerdown', e => e.stopPropagation());
  btnFs.addEventListener('click', e => {
    e.stopPropagation(); btnFs.blur();
    try {
      let pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        const el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(() => btnFs.classList.add('hidden'));
    } catch (err) { btnFs.classList.add('hidden'); }
  });

  // ── SCHERMATA INIZIALE ───────────────────────────
  const recordEl = document.getElementById('record');
  function paintMenu() {
    const a = store.get('best-0', 0), b = store.get('best-1', 0), parts = [];
    if (a) parts.push(`Classic best ${num(a)}`);
    if (b) parts.push(`Three minutes best ${num(b)}`);
    recordEl.textContent = parts.join(' · ');
  }
  [['btn-classic', 0], ['btn-timed', 1]].forEach(([id, m]) => {
    document.getElementById(id).addEventListener('click', e => { e.currentTarget.blur(); PP.start({ mode: m }); });
  });
  window.addEventListener('pewplay-theme', applyTheme);
  applyTheme();

  const game = {
    id: GAME_ID,
    lastOpts: { mode: 0 },
    menu() { grid = null; paintMenu(); },
    pauseText: () => `${MODES[mode]} · ${num(score)} points${mode === 1 ? ` · ${fmt(Math.max(0, 180 - timer))} left` : ''}`,
    start(opts) { if (opts && opts.mode !== undefined) { mode = opts.mode; game.lastOpts = opts; } start(); },
    update, draw, pointerDown, pointerMove, pointerUp, keyDown, demo,
  };
  PP.run(game);
})();
