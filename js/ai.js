'use strict';
// ── 컴퓨터 상대 ──
// 모든 놓을 자리(최대 22곳)를 시뮬레이션해서 연쇄·연결·높이로 점수를 매기고,
// 사람처럼 회전 → 이동 → 내리기 키를 차례로 누른다.

// 스테이지별 상대 (오리지널 캐릭터)
const CPU_STAGES = [
  { name: '꼬마 젤리', emoji: '🍮', think: 40, step: 12, soft: false, pot: false, look: false, fire: 1, noise: 4 },
  { name: '졸린 버섯', emoji: '🍄', think: 30, step: 10, soft: false, pot: false, look: false, fire: 2, noise: 2.5 },
  { name: '수다쟁이 구름', emoji: '☁️', think: 24, step: 8, soft: true, pot: true, look: false, fire: 2, noise: 1.5 },
  { name: '꼬리 여우', emoji: '🦊', think: 18, step: 6, soft: true, pot: true, look: false, fire: 3, noise: 1 },
  { name: '철벽 거북', emoji: '🐢', think: 14, step: 5, soft: true, pot: true, look: true, fire: 3, noise: 0.6 },
  { name: '번개 박쥐', emoji: '🦇', think: 10, step: 4, soft: true, pot: true, look: true, fire: 4, noise: 0.4 },
  { name: '얼음 마녀', emoji: '🧊', think: 8, step: 3, soft: true, pot: true, look: true, fire: 5, noise: 0.2 },
  { name: '말랑 대왕', emoji: '👑', think: 5, step: 2, soft: true, pot: true, look: true, fire: 6, noise: 0 },
];

const AI = (() => {
  const clone = g => g.map(r => r.slice());
  const colTop = (g, x) => { let y = 0; while (y < H && !g[y][x]) y++; return y; };
  const dropInto = (g, x, c) => { const t = colTop(g, x) - 1; if (t >= 0) g[t][x] = c; };

  function gravity(g) {
    for (let x = 0; x < W; x++) {
      let w = H - 1;
      for (let y = H - 1; y >= 0; y--) if (g[y][x]) { const c = g[y][x]; g[y][x] = 0; g[w--][x] = c; }
    }
  }
  // 연쇄를 끝까지 돌리고 {chain, score} 반환 (g는 결과로 바뀜)
  function resolve(g, rules) {
    let chain = 0, score = 0;
    for (;;) {
      const groups = findGroupsIn(g);
      if (!groups.length) break;
      chain++;
      score += stepScore(groups, chain, rules).score;
      for (const gr of groups) for (const [x, y] of gr.cells) {
        g[y][x] = 0;
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ax, ny = y + ay;
          if (nx >= 0 && nx < W && ny >= 1 && ny < H && g[ny][nx] === 6) g[ny][nx] = 0;
        }
      }
      gravity(g);
    }
    return { chain, score };
  }
  // 조각을 (x, rot)에 놓은 결과. 갈 수 없으면 null
  function place(g0, x, rot, a, b) {
    const [dx, dy] = OFF[rot], cx = x + dx;
    if (cx < 0 || cx >= W) return null;
    const lo = Math.min(2, x, cx), hi = Math.max(2, x, cx);
    for (let c = lo; c <= hi; c++) if (colTop(g0, c) <= 1) return null; // 지나가는 길이 막힘
    const g = clone(g0);
    if (dy === 1) { dropInto(g, x, b); dropInto(g, x, a); }
    else if (dy === -1) { dropInto(g, x, a); dropInto(g, x, b); }
    else { dropInto(g, x, a); dropInto(g, cx, b); }
    return g;
  }
  const MOVES = [];
  for (let r = 0; r < 4; r++) for (let x = 0; x < W; x++) {
    if ((r === 1 && x === W - 1) || (r === 3 && x === 0)) continue;
    MOVES.push({ x, r });
  }

  // 판 모양 평가: 같은 색끼리 붙어 있을수록, 낮을수록, 3열이 비어 있을수록 좋음
  function shape(g) {
    let v = 0;
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
      const c = g[y][x]; if (!c || c === 6) continue;
      if (x + 1 < W && g[y][x + 1] === c) v += 2;
      if (y + 1 < H && g[y + 1][x] === c) v += 2;
    }
    let hsum = 0;
    for (let x = 0; x < W; x++) { const h = H - colTop(g, x); hsum += h; if (x === 2 || x === 3) v -= Math.max(0, h - 7) * 12; v -= Math.max(0, h - 9) * 10; }
    v -= hsum * 0.3;
    if (g[1][2]) v -= 10000;
    return v;
  }
  // 잠재 연쇄: 한 색을 2개 떨어뜨렸을 때 몇 연쇄가 나는지
  function potential(g, rules) {
    let best = 0;
    for (let x = 0; x < W; x++) for (let c = 1; c <= 5; c++) {
      const t = colTop(g, x); if (t < 3) continue;
      const gg = clone(g); gg[t - 1][x] = c; gg[t - 2][x] = c;
      const r = resolve(gg, rules);
      if (r.chain > best) best = r.chain;
    }
    return best;
  }

  function evaluate(g0, pair, next, lv, rules, danger) {
    let best = null;
    for (const m of MOVES) {
      const g = place(g0, m.x, m.r, pair[0], pair[1]);
      if (!g) continue;
      const res = resolve(g, rules);
      let v = shape(g);
      if (res.chain) {
        const fireOk = res.chain >= lv.fire || danger;
        v += fireOk ? res.score / 6 + res.chain * 400 : -150 * (lv.fire - res.chain);
      }
      if (lv.pot && !res.chain) v += potential(g, rules) * 60;
      if (lv.look && next && !res.chain) {
        let nb = -Infinity;
        for (const m2 of MOVES) {
          const g2 = place(g, m2.x, m2.r, next[0], next[1]);
          if (!g2) continue;
          const r2 = resolve(g2, rules);
          const v2 = r2.chain >= lv.fire ? r2.score / 8 + r2.chain * 300 : r2.chain * 10;
          if (v2 > nb) nb = v2;
        }
        if (nb > -Infinity) v += nb * 0.8;
      }
      v += (Math.random() - 0.5) * lv.noise * 60;
      if (!best || v > best.v) best = { ...m, v };
    }
    return best;
  }

  // 컨트롤러: 매 프레임 board를 보고 누를 키를 돌려줌
  function controller(lv) {
    let cur = null, plan = null, wait = 0, tries = 0;
    return board => {
      const inp = { left: false, right: false, down: false, cw: false, ccw: false };
      const p = board.piece;
      if (board.state !== 'play' || !p) { cur = null; return inp; }
      if (p !== cur) { // 새 조각
        cur = p; plan = null; wait = lv.think; tries = 0;
      }
      if (wait > 0) { wait--; return inp; }
      if (!plan) {
        const danger = board.incC + board.incP >= 12 || colTop(board.grid, 2) <= 5;
        plan = evaluate(board.grid, [p.a, p.b], board.seq(board.idx), lv, board.rules, danger) || { x: 2, r: 0 };
      }
      wait = lv.step;
      if (++tries > 30) { inp.down = true; return inp; }
      if (p.rot !== plan.r) { if ((plan.r - p.rot + 4) % 4 === 3) inp.ccw = true; else inp.cw = true; return inp; }
      if (p.x < plan.x) { inp.right = true; return inp; }
      if (p.x > plan.x) { inp.left = true; return inp; }
      if (lv.soft) { inp.down = true; wait = 0; }
      return inp;
    };
  }
  return { controller, resolve, place };
})();
