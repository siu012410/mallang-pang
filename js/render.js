'use strict';
// ── 그리기 (오리지널 "말랑이" 디자인) ──
const CELL = 40, TRAY = 36, FW = W * CELL, FH = 12 * CELL;
const PAL = {
  1: { b: '#ff5468', d: '#a8152b', l: '#ffc2c9' },
  2: { b: '#3ed873', d: '#0f7f37', l: '#c3ffd5' },
  3: { b: '#3f8cff', d: '#123f9e', l: '#c4dcff' },
  4: { b: '#ffcf3a', d: '#b07800', l: '#fff2b8' },
  5: { b: '#b660ff', d: '#5f1ab0', l: '#e8cdff' },
  6: { b: '#d9e0ea', d: '#7d899b', l: '#ffffff' },
};

function blobPath(ctx, b, r, w) {
  ctx.moveTo(b.x + r, b.y); ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
  const h = CELL / 2 + 0.5;
  if (b.mask & 1) ctx.rect(b.x - w / 2, b.y - h, w, h);
  if (b.mask & 2) ctx.rect(b.x, b.y - w / 2, h, w);
  if (b.mask & 4) ctx.rect(b.x - w / 2, b.y, w, h);
  if (b.mask & 8) ctx.rect(b.x - h, b.y - w / 2, h, w);
  // 2×2로 뭉친 경우 가운데 빈틈 채우기
  if (b.mask & 16) ctx.rect(b.x, b.y, h, h);
  if (b.mask & 32) ctx.rect(b.x - h, b.y, h, h);
  if (b.mask & 64) ctx.rect(b.x - h, b.y - h, h, h);
  if (b.mask & 128) ctx.rect(b.x, b.y - h, h, h);
}

function withSquish(ctx, b, fn) {
  if (!b.sq || b.mask) { fn(); return; }
  const k = b.sq; // 0..1
  const sx = 1 + 0.16 * k, sy = 1 - 0.2 * k;
  ctx.save();
  ctx.translate(b.x, b.y + CELL * 0.47); ctx.scale(sx, sy); ctx.translate(-b.x, -(b.y + CELL * 0.47));
  fn(); ctx.restore();
}

function drawBlobs(ctx, list) {
  const R = CELL * 0.47, Wb = CELL * 0.8;
  // 1) 테두리
  for (const b of list) withSquish(ctx, b, () => {
    ctx.beginPath(); blobPath(ctx, b, R, Wb);
    ctx.fillStyle = b.flash ? '#ffffff' : PAL[b.c].d; ctx.fill();
  });
  // 2) 몸통
  for (const b of list) withSquish(ctx, b, () => {
    ctx.beginPath(); blobPath(ctx, b, R - 2.5, Wb - 5);
    const g = ctx.createRadialGradient(b.x - R * 0.3, b.y - R * 0.35, 2, b.x, b.y, R * 1.2);
    const p = PAL[b.c];
    g.addColorStop(0, b.flash ? '#fff' : p.l); g.addColorStop(0.45, b.flash ? '#fff' : p.b); g.addColorStop(1, b.flash ? '#eee' : p.b);
    ctx.fillStyle = g; ctx.fill();
  });
  // 3) 하이라이트 + 얼굴
  for (const b of list) withSquish(ctx, b, () => {
    if (b.c !== GARB) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.ellipse(b.x - R * 0.42, b.y - R * 0.45, R * 0.2, R * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
    }
    face(ctx, b.x, b.y, R, b.c, b.flash, b.mood);
  });
}

function face(ctx, x, y, r, c, flash, mood) {
  if (flash) return;
  if (c === GARB) { // 방해 말랑이: 무표정 점 눈
    ctx.fillStyle = '#5b6576';
    ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.05, r * 0.09, 0, 7); ctx.arc(x + r * 0.28, y - r * 0.05, r * 0.09, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5b6576'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - r * 0.15, y + r * 0.3); ctx.lineTo(x + r * 0.15, y + r * 0.3); ctx.stroke();
    return;
  }
  // 콩 모양 눈 + 반짝임 + 볼터치
  ctx.fillStyle = '#20172e';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(x + s * r * 0.3, y + r * 0.02, r * 0.12, r * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * r * 0.3 - r * 0.04, y - r * 0.06, r * 0.05, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,120,150,0.35)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + s * r * 0.55, y + r * 0.28, r * 0.13, r * 0.08, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#20172e'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'o') ctx.arc(x, y + r * 0.34, r * 0.07, 0, 7);
  else ctx.arc(x, y + r * 0.22, r * 0.11, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
}

function drawStar(ctx, x, y, R, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function drawTray(ctx, n) {
  ctx.fillStyle = '#0b100e'; ctx.fillRect(0, 0, FW, TRAY);
  const UNITS = [[720, 'crown'], [360, 'moon'], [180, 'star'], [30, 'rock'], [6, 'big'], [1, 'small']];
  const icons = [];
  for (const [u, k] of UNITS) while (n >= u && icons.length < 6) { icons.push(k); n -= u; }
  icons.forEach((k, i) => {
    const x = 20 + i * 40, y = TRAY / 2;
    ctx.save();
    if (k === 'small' || k === 'big') {
      const r = k === 'small' ? 8 : 14;
      ctx.fillStyle = '#7d899b'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#e4e9f1'; ctx.beginPath(); ctx.arc(x, y, r - 2, 0, 7); ctx.fill();
      ctx.fillStyle = '#5b6576'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - 1, r * 0.12, 0, 7); ctx.arc(x + r * 0.3, y - 1, r * 0.12, 0, 7); ctx.fill();
    } else if (k === 'rock') {
      ctx.fillStyle = '#3d3a4a'; ctx.beginPath(); ctx.moveTo(x - 15, y + 12); ctx.lineTo(x - 13, y - 6); ctx.lineTo(x - 4, y - 14); ctx.lineTo(x + 10, y - 11); ctx.lineTo(x + 16, y + 2); ctx.lineTo(x + 12, y + 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6c687c'; ctx.beginPath(); ctx.moveTo(x - 10, y - 4); ctx.lineTo(x - 3, y - 10); ctx.lineTo(x + 6, y - 8); ctx.lineTo(x - 2, y - 2); ctx.closePath(); ctx.fill();
    } else if (k === 'star') {
      ctx.fillStyle = '#ffd23d'; drawStar(ctx, x, y, 15, 6.5); ctx.fill(); ctx.strokeStyle = '#b07800'; ctx.lineWidth = 2; ctx.stroke();
    } else if (k === 'moon') {
      ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#0b100e'; ctx.beginPath(); ctx.arc(x + 7, y - 4, 12, 0, 7); ctx.fill();
    } else if (k === 'crown') {
      ctx.fillStyle = '#ffc93a'; ctx.beginPath();
      ctx.moveTo(x - 15, y + 11); ctx.lineTo(x - 15, y - 8); ctx.lineTo(x - 7, y); ctx.lineTo(x, y - 13); ctx.lineTo(x + 7, y); ctx.lineTo(x + 15, y - 8); ctx.lineTo(x + 15, y + 11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5468'; ctx.beginPath(); ctx.arc(x, y + 4, 3, 0, 7); ctx.fill();
    }
    ctx.restore();
  });
}

// 필드 바탕: 어두운 바탕 + 은은한 돌 무늬 (격자선 없음)
let FIELD_TEX = null;
function fieldTexture() {
  if (FIELD_TEX) return FIELD_TEX;
  const c = document.createElement('canvas'); c.width = FW; c.height = FH;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, FH);
  g.addColorStop(0, '#16201c'); g.addColorStop(1, '#0b100e');
  x.fillStyle = g; x.fillRect(0, 0, FW, FH);
  const r = mulberry32(7);
  for (let i = 0; i < 140; i++) {
    const px = r() * FW, py = r() * FH, rr = 6 + r() * 16;
    x.fillStyle = `rgba(${120 + r() * 60 | 0},${150 + r() * 50 | 0},${120 + r() * 40 | 0},${0.025 + r() * 0.03})`;
    x.beginPath(); x.ellipse(px, py, rr, rr * (0.6 + r() * 0.4), r() * 3, 0, 7); x.fill();
  }
  return (FIELD_TEX = c);
}
function drawFieldBg(ctx, rules) {
  ctx.drawImage(fieldTexture(), 0, 0);
  if (rules !== 'tsu') return; // 1편에는 X 표시가 없음
  // 패배 지점 X 표시 (3번째 열 꼭대기)
  const cx = 2 * CELL + CELL / 2, cy = CELL / 2;
  ctx.strokeStyle = 'rgba(255,80,110,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 11, cy - 11); ctx.lineTo(cx + 11, cy + 11); ctx.moveTo(cx + 11, cy - 11); ctx.lineTo(cx - 11, cy + 11); ctx.stroke();
}

function drawBoard(ctx, s, frame) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawTray(ctx, s ? s.inc : 0);
  ctx.save();
  ctx.translate(0, TRAY);
  ctx.beginPath(); ctx.rect(0, 0, FW, FH); ctx.clip();
  drawFieldBg(ctx, s && s.ru);
  if (!s) { ctx.restore(); return; }

  if (s.st === 'dead') { // 패배 시 필드가 아래로 무너짐
    const t = Math.max(0, s.dt - 20);
    ctx.translate(FW / 2, t * t * 0.35); ctx.rotate(Math.min(0.25, t * 0.004)); ctx.translate(-FW / 2, 0);
  }

  const popSet = s.pop ? new Set(s.pop) : null;
  const flashOn = popSet && Math.floor(s.pt / 3) % 2 === 0;
  const list = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = s.g[i];
    if (!c) continue;
    const off = s.o[i], py = (y - 1 - off) * CELL;
    if (py < -CELL * 1.5) continue;
    let mask = 0;
    if (c !== GARB && y >= 1 && off === 0) {
      const same = j => s.g[j] === c && s.o[j] === 0;
      if (y - 1 >= 1 && same(i - W)) mask |= 1;
      if (x + 1 < W && same(i + 1)) mask |= 2;
      if (y + 1 < H && same(i + W)) mask |= 4;
      if (x - 1 >= 0 && same(i - 1)) mask |= 8;
      if ((mask & 6) === 6 && same(i + W + 1)) mask |= 16;   // 오른쪽 아래
      if ((mask & 12) === 12 && same(i + W - 1)) mask |= 32; // 왼쪽 아래
      if ((mask & 9) === 9 && y - 1 >= 1 && same(i - W - 1)) mask |= 64;  // 왼쪽 위
      if ((mask & 3) === 3 && y - 1 >= 1 && same(i - W + 1)) mask |= 128; // 오른쪽 위
    }
    const popping = popSet && popSet.has(i);
    list.push({ x: x * CELL + CELL / 2, y: py + CELL / 2, c, mask, sq: s.s[i] / 10, flash: popping && flashOn, mood: popping ? 'o' : '' });
  }
  drawBlobs(ctx, list);

  if (s.p && s.st === 'play') {
    const p = s.p, [dx, dy] = OFF[p.r];
    const axis = { x: p.x * CELL + CELL / 2, y: (p.y - 1) * CELL + CELL / 2, c: p.a, mask: 0 };
    const child = { x: (p.x + dx) * CELL + CELL / 2, y: (p.y + dy - 1) * CELL + CELL / 2, c: p.b, mask: 0 };
    drawBlobs(ctx, [child, axis]);
    // 축 말랑이 깜빡임 (원작처럼 회전 중심 표시)
    ctx.strokeStyle = `rgba(255,255,255,${0.45 + 0.4 * Math.sin(frame / 4)})`;
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(axis.x, axis.y, CELL * 0.47, 0, 7); ctx.stroke();
  }

  for (const f of s.fx) {
    if (f.k === 'pop') {
      const p = PAL[f.c] || PAL[6], k = f.t / 26;
      ctx.fillStyle = p.b; ctx.globalAlpha = 1 - k;
      const cx = f.x * CELL + CELL / 2, cy = (f.y - 1) * CELL + CELL / 2;
      for (let a = 0; a < 8; a++) {
        const ang = a * Math.PI / 4 + 0.3, d = 6 + f.t * 2.2;
        ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d + f.t * f.t * 0.05, CELL * 0.16 * (1 - k * 0.7), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  for (const f of s.fx) {
    if (f.k === 'chain') {
      const cx = Math.min(FW - 60, Math.max(60, f.x * CELL + CELL / 2));
      const cy = Math.max(40, (f.y - 1) * CELL) - Math.min(f.t, 30) * 1.2;
      const sc = f.t < 8 ? 0.6 + f.t * 0.06 : 1.08 - Math.min(0.08, (f.t - 8) * 0.01);
      ctx.save(); ctx.globalAlpha = f.t > 60 ? 1 - (f.t - 60) / 20 : 1;
      ctx.translate(cx, cy); ctx.scale(sc, sc);
      ctx.font = '900 34px "Jua", "Malgun Gothic", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 7; ctx.strokeStyle = '#2a1050'; ctx.strokeText(`${f.n}연쇄!`, 0, 0);
      const g = ctx.createLinearGradient(0, -16, 0, 16); g.addColorStop(0, '#fff6a8'); g.addColorStop(1, '#ff9a3c');
      ctx.fillStyle = g; ctx.fillText(`${f.n}연쇄!`, 0, 0);
      ctx.font = '700 15px "Malgun Gothic", sans-serif'; ctx.lineWidth = 4; ctx.strokeText(f.txt, 0, 26); ctx.fillStyle = '#fff'; ctx.fillText(f.txt, 0, 26);
      ctx.restore();
    } else if (f.k === 'ac') {
      ctx.save(); ctx.globalAlpha = f.t > 120 ? 1 - (f.t - 120) / 30 : 1;
      ctx.translate(FW / 2, FH * 0.4 + Math.sin(f.t / 6) * 6);
      ctx.font = '900 36px "Jua", "Malgun Gothic", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 8; ctx.strokeStyle = '#063a5c'; ctx.strokeText('전부 지움!', 0, 0);
      ctx.fillStyle = `hsl(${(f.t * 8) % 360},100%,72%)`; ctx.fillText('전부 지움!', 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawNext(ctx, s, frame) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#0b100e'; roundRect(ctx, 2, 2, ctx.canvas.width - 4, ctx.canvas.height - 4, 8); ctx.fill();
  if (!s || !s.n) return;
  const draw = (pair, cx, top, sc) => {
    ctx.save(); ctx.translate(cx, top); ctx.scale(sc, sc);
    drawBlobs(ctx, [{ x: 0, y: CELL / 2, c: pair[1], mask: 0 }, { x: 0, y: CELL * 1.5, c: pair[0], mask: 0 }]);
    ctx.restore();
  };
  if (s.ru === 'classic') { draw(s.n[0], ctx.canvas.width / 2, 28, 1); return; } // 1편은 NEXT 1개
  draw(s.n[0], ctx.canvas.width / 2 - 6, 10, 0.95);
  draw(s.n[1], ctx.canvas.width / 2 + 12, 92, 0.65);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// 테두리용 돌벽 무늬 (코드로 직접 그림)
(function makeStoneWall() {
  const c = document.createElement('canvas'); c.width = 160; c.height = 160;
  const x = c.getContext('2d'), r = mulberry32(42);
  x.fillStyle = '#26301f'; x.fillRect(0, 0, 160, 160);
  for (let i = 0; i < 70; i++) {
    const px = r() * 160, py = r() * 160, rw = 9 + r() * 12, rh = 7 + r() * 9, a = r() * 3;
    const tone = 70 + r() * 50 | 0;
    for (const [dx, dy] of [[0, 0], [160, 0], [-160, 0], [0, 160], [0, -160]]) {
      x.fillStyle = `rgb(${tone - 25},${tone},${tone - 30})`;
      x.beginPath(); x.ellipse(px + dx, py + dy, rw, rh, a, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,230,0.18)';
      x.beginPath(); x.ellipse(px + dx - rw * 0.3, py + dy - rh * 0.35, rw * 0.45, rh * 0.3, a, 0, 7); x.fill();
    }
  }
  document.documentElement.style.setProperty('--stone', `url(${c.toDataURL()})`);
})();
