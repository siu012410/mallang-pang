'use strict';
// ───────────────────────────────────────────────
//  말랑팡 게임 엔진 — "통(Tsu)" 대전 규칙 재현
//  필드 6×12 (+숨겨진 13번째 줄), 4개 이상 연결 시 터짐,
//  공식 연쇄 점수식, 방해 말랑이(상쇄·확정 대기), 마진 타임
// ───────────────────────────────────────────────
const W = 6, H = 13;           // grid[0] = 숨겨진 13번째 줄, grid[1..12] = 보이는 줄
const GARB = 6;                // 방해 말랑이 색 번호
const OFF = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 자식 위치: 위, 오른쪽, 아래, 왼쪽

const CHAIN_POWER = [0, 8, 16, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 480, 512];
const COLOR_BONUS = [0, 3, 6, 12, 24];
const GROUP_BONUS = [0, 0, 0, 0, 0, 2, 3, 4, 5, 6, 7];
const MARGIN = [70, 52, 34, 25, 18, 13, 9, 6, 4, 3, 2, 1];

const CHAIN_POWER_CLASSIC = [0, 8, 16, 32, 64, 128, 256, 512, 999]; // 1편
const chainPower = (n, rules) => {
  if (rules === 'classic') return CHAIN_POWER_CLASSIC[Math.min(n, CHAIN_POWER_CLASSIC.length) - 1];
  return n <= CHAIN_POWER.length ? CHAIN_POWER[n - 1] : Math.min(999, 512 + (n - 19) * 32);
};

// 격자만 가지고 하는 계산 (게임 판과 컴퓨터 상대가 같이 씀)
function findGroupsIn(grid) {
  const seen = new Uint8Array(W * H), groups = [];
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const c = grid[y][x];
    if (!c || c === 6 || seen[y * W + x]) continue;
    const cells = [], st = [[x, y]]; seen[y * W + x] = 1;
    while (st.length) {
      const [cx, cy] = st.pop(); cells.push([cx, cy]);
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + ax, ny = cy + ay;
        if (nx < 0 || nx >= W || ny < 1 || ny >= H) continue; // 숨겨진 줄은 연결 안 됨
        if (seen[ny * W + nx] || grid[ny][nx] !== c) continue;
        seen[ny * W + nx] = 1; st.push([nx, ny]);
      }
    }
    if (cells.length >= 4) groups.push({ c, cells });
  }
  return groups;
}
function stepScore(groups, chain, rules) {
  let pc = 0, gb = 0; const cols = new Set();
  for (const g of groups) { pc += g.cells.length; cols.add(g.c); gb += groupBonus(g.cells.length); }
  const mult = Math.max(1, Math.min(999, chainPower(chain, rules) + COLOR_BONUS[cols.size - 1] + gb));
  return { pc, mult, score: 10 * pc * mult };
}
const groupBonus = n => n >= 11 ? 10 : GROUP_BONUS[n];

// 타이밍 (60fps 기준 프레임)
const T = {
  DAS: 8, ARR: 2,          // 좌우 키 꾹 누르기: 처음 지연, 반복 간격
  LOCK: 30,                // 바닥에 닿고 고정되기까지
  SOFT: 0.5,               // 아래키 낙하 속도 (칸/프레임)
  POP: 30,                 // 터지는 애니메이션
  SPAWN: 6,                // 다음 조각 나오기 전 대기
  FALL_ACC: 0.06, FALL_MAX: 0.9, // 떨어지는 말랑이 중력
};

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// 두 플레이어가 똑같은 순서의 조각을 받음 (원작과 동일)
// 5색 중 4색 사용, 첫 두 조각은 3색만 사용
function makeSequence(seed) {
  const r = mulberry32(seed >>> 0);
  const pool = [1, 2, 3, 4, 5];
  for (let i = pool.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0;[pool[i], pool[j]] = [pool[j], pool[i]]; }
  const colors = pool.slice(0, 4);
  const pairs = [];
  return idx => {
    while (pairs.length <= idx) {
      const k = pairs.length < 2 ? 3 : 4;
      pairs.push([colors[r() * k | 0], colors[r() * k | 0]]);
    }
    return pairs[idx];
  };
}

class Board {
  constructor(o) {
    this.seq = o.seq;
    this.garbRng = mulberry32((o.garbSeed || 1) >>> 0);
    this.onAttack = o.onAttack || (() => { });
    this.onConfirm = o.onConfirm || (() => { });
    this.onDead = o.onDead || (() => { });
    this.sfx = o.sfx || (() => { });
    this.rules = o.rules || 'classic'; // 'classic' = 1편(메가드라이브), 'tsu' = 통
    this.grid = []; this.off = []; this.vy = []; this.sq = [];
    for (let y = 0; y < H; y++) {
      this.grid.push(Array(W).fill(0)); this.off.push(Array(W).fill(0));
      this.vy.push(Array(W).fill(0)); this.sq.push(Array(W).fill(0));
    }
    this.idx = 0; this.piece = null;
    this.state = 'wait'; this.timer = 1;
    this.score = 0; this.leftover = 0; this.dropAcc = 0;
    this.chain = 0; this.maxChain = 0;
    this.incC = 0;   // 확정된(떨어질 수 있는) 방해
    this.incP = 0;   // 상대가 아직 연쇄 중이라 대기 중인 방해
    this.allClear = false;
    this.popSet = null; this.fx = []; this.frame = 0; this.deadT = 0;
    this.lastStep = null;
  }

  get target() { // 마진 타임: 96초 후부터 16초마다 목표 점수 감소
    const s = this.frame / 60;
    if (this.rules === 'classic' || s < 96) return 70; // 1편은 마진 타임 없음
    return MARGIN[Math.min(MARGIN.length - 1, 1 + Math.floor((s - 96) / 16))];
  }
  gravity() { // 시간이 지날수록 빨라짐
    const s = this.frame / 60;
    return Math.min(0.4, (1 / 32) * Math.pow(1.18, Math.floor(s / 20)));
  }

  // ── 외부(상대)에서 들어오는 방해 ──
  attack(n) { this.incP += n; }
  confirm() { this.incC += this.incP; this.incP = 0; }

  update(inp) {
    if (this.state === 'dead') { this.deadT++; this.tickFx(); return; }
    this.frame++;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.sq[y][x] > 0) this.sq[y][x]--;
    switch (this.state) {
      case 'wait': if (--this.timer <= 0) this.spawn(); break;
      case 'play': this.updatePiece(inp); break;
      case 'fall': if (this.stepFall()) this.resolve(); break;
      case 'pop': if (--this.timer <= 0) this.clearPop(); break;
      case 'gfall': if (this.stepFall()) { this.state = 'wait'; this.timer = T.SPAWN; } break;
    }
    this.tickFx();
  }

  spawn() {
    if (this.grid[1][2]) { this.die(); return; } // 왼쪽에서 3번째 열 꼭대기(X 표시)가 막히면 패배
    const [a, b] = this.seq(this.idx++);
    this.piece = { x: 2, y: 1, rot: 0, a, b, lock: 0, resets: 0, dasDir: 0, das: 0, qt: null, grounded: false };
    this.state = 'play';
  }

  blocked(x, y) {
    if (x < 0 || x >= W || y >= H) return true;
    if (y < 0) return false;
    return this.grid[y][x] !== 0;
  }
  fits(x, y, rot) {
    const pts = [[x, y], [x + OFF[rot][0], y + OFF[rot][1]]];
    for (const [cx, cy] of pts) {
      if (this.blocked(cx, Math.floor(cy + 1e-9)) || this.blocked(cx, Math.ceil(cy - 1e-9))) return false;
    }
    return true;
  }
  maxY(p) {
    let m = Infinity;
    for (const [dx, dy] of [[0, 0], OFF[p.rot]]) {
      const cx = p.x + dx;
      let r = Math.ceil(p.y + dy - 1e-9);
      while (!this.blocked(cx, r + 1)) r++;
      m = Math.min(m, r - dy);
    }
    return m;
  }

  updatePiece(inp) {
    const p = this.piece;
    if (inp.ccw) this.rotate(-1);
    if (inp.cw) this.rotate(1);
    const dir = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
    if (dir) {
      if (dir !== p.dasDir) { p.dasDir = dir; p.das = 0; this.move(dir); }
      else if (++p.das >= T.DAS && (p.das - T.DAS) % T.ARR === 0) this.move(dir);
    } else p.dasDir = 0;

    const my = this.maxY(p);
    if (inp.hard) { // 바로 내리기 (메가드라이브 C 버튼)
      this.dropAcc += Math.max(0, my - p.y) * 2;
      p.y = my; this.lockPiece(); return;
    }
    if (p.y < my - 1e-9) {
      const sp = inp.down ? T.SOFT : this.gravity();
      const ny = Math.min(my, p.y + sp);
      if (inp.down) this.dropAcc += ny - p.y;
      p.y = ny;
      if (Math.abs(p.y - Math.round(p.y)) < 1e-6) p.y = Math.round(p.y);
      if (p.y < my) { p.grounded = false; p.lock = 0; }
    }
    if (p.y >= my - 1e-9) {
      p.y = my;
      if (!p.grounded) { p.grounded = true; this.sfx('touch'); }
      p.lock += inp.down ? T.LOCK : 1;
      if (p.lock >= T.LOCK) this.lockPiece();
    }
  }

  bumpLock(p) { if (p.grounded && p.resets < 16) { p.lock = 0; p.resets++; } }

  move(dir) {
    const p = this.piece;
    if (this.fits(p.x + dir, p.y, p.rot)) { p.x += dir; this.sfx('move'); this.bumpLock(p); }
  }

  rotate(d) {
    const p = this.piece;
    const nr = (p.rot + d + 4) % 4, [dx, dy] = OFF[nr];
    const ok = (x, y, r) => {
      if (y < -1) return false;
      if (this.fits(x, y, r)) { p.x = x; p.y = y; p.rot = r; this.sfx('rotate'); this.bumpLock(p); return true; }
      return false;
    };
    if (ok(p.x, p.y, nr)) return;
    if (dx !== 0) {
      // 벽/말랑이에 막히면 반대쪽으로 밀기
      if (ok(p.x - dx, p.y, nr)) return;
      // 양쪽이 다 막힘 → 같은 방향으로 빠르게 두 번 누르면 180도 회전 (퀵턴)
      if (this.rules === 'tsu' && p.qt && p.qt.d === d && this.frame - p.qt.f <= 24) { // 퀵턴은 통부터
        p.qt = null;
        ok(p.x, p.y + OFF[p.rot][1], (p.rot + 2) % 4);
      } else p.qt = { d, f: this.frame };
      return;
    }
    if (dy === 1) { ok(p.x, Math.ceil(p.y - 1e-9) - 1, nr); return; } // 바닥 차고 올라가기
    if (dy === -1) { ok(p.x, p.y + 1, nr); }
  }

  lockPiece() {
    const p = this.piece;
    const parts = [[p.x, p.y, p.a], [p.x + OFF[p.rot][0], p.y + OFF[p.rot][1], p.b]];
    for (const [cx, cy, c] of parts) {
      const yy = Math.round(cy);
      if (yy >= 0) { this.grid[yy][cx] = c; this.sq[yy][cx] = 10; } // 14번째 줄 이상은 사라짐
    }
    const pts = Math.floor(this.dropAcc + 1e-6);
    this.score += pts; this.leftover += pts; this.dropAcc = Math.max(0, this.dropAcc - pts);
    this.piece = null;
    this.sfx('land');
    this.applyGravity();
    this.state = 'fall';
  }

  applyGravity() {
    let moved = false;
    for (let x = 0; x < W; x++) {
      let w = H - 1;
      for (let y = H - 1; y >= 0; y--) {
        const c = this.grid[y][x];
        if (!c) continue;
        if (w !== y) {
          this.grid[w][x] = c; this.grid[y][x] = 0;
          this.off[w][x] = this.off[y][x] + (w - y); this.vy[w][x] = this.vy[y][x];
          this.sq[w][x] = 0;
          this.off[y][x] = 0; this.vy[y][x] = 0; this.sq[y][x] = 0;
          moved = true;
        }
        w--;
      }
    }
    return moved;
  }

  stepFall() {
    let done = true, landed = false;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (this.off[y][x] > 0) {
        this.vy[y][x] = Math.min(T.FALL_MAX, this.vy[y][x] + T.FALL_ACC);
        this.off[y][x] -= this.vy[y][x];
        if (this.off[y][x] <= 0) { this.off[y][x] = 0; this.vy[y][x] = 0; this.sq[y][x] = 10; landed = true; }
        else done = false;
      }
    }
    if (landed) this.sfx(this.state === 'gfall' ? 'garbage' : 'land2');
    return done;
  }

  findGroups() { return findGroupsIn(this.grid); }
  resolve() {
    const groups = this.findGroups();
    if (!groups.length) { this.endChain(); return; }
    this.chain++; this.maxChain = Math.max(this.maxChain, this.chain);
    const set = new Set();
    for (const g of groups) for (const [x, y] of g.cells) set.add(y * W + x);
    const garb = new Set();
    for (const i of set) {
      const x = i % W, y = i / W | 0;
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, ny = y + ay;
        if (nx < 0 || nx >= W || ny < 1 || ny >= H) continue;
        if (this.grid[ny][nx] === GARB) garb.add(ny * W + nx);
      }
    }
    const { pc, mult, score: step } = stepScore(groups, this.chain, this.rules);
    this.score += step;
    const tot = step + this.leftover;
    let n = Math.floor(tot / this.target);
    this.leftover = tot % this.target;
    if (this.allClear) { n += 30; this.score += 2100; this.allClear = false; } // 통 전용 (1편은 allClear가 안 켜짐)
    this.lastStep = { pc, mult };
    this.sendGarbage(n);

    let ax = 0, ay = 0;
    for (const i of set) { ax += i % W; ay += i / W | 0; }
    ax /= set.size; ay /= set.size;
    this.fx.push({ k: 'chain', n: this.chain, x: ax, y: ay, t: 0, txt: `${10 * pc}×${mult}` });

    this.popSet = [...set, ...garb];
    this.timer = T.POP; this.state = 'pop';
    this.sfx('chain', this.chain);
  }

  clearPop() {
    for (const i of this.popSet) {
      const x = i % W, y = i / W | 0;
      this.fx.push({ k: 'pop', x, y, c: this.grid[y][x], t: 0 });
      this.grid[y][x] = 0; this.sq[y][x] = 0;
    }
    this.sfx('pop', this.chain);
    this.popSet = null;
    this.applyGravity();
    this.state = 'fall';
  }

  sendGarbage(n) {
    if (this.rules === 'classic') { if (n > 0) this.onAttack(n); return; } // 1편은 상쇄 없음
    // 상쇄: 내게 올 방해부터 먼저 지움
    let c = Math.min(n, this.incC); this.incC -= c; n -= c;
    c = Math.min(n, this.incP); this.incP -= c; n -= c;
    if (n > 0) this.onAttack(n);
  }

  endChain() {
    if (this.chain > 0) {
      this.onConfirm(); // 내 연쇄가 끝나야 상대에게 방해가 확정됨
      if (this.rules === 'tsu' && this.grid.every(r => r.every(c => !c))) {
        this.allClear = true; this.fx.push({ k: 'ac', t: 0 }); this.sfx('allclear');
      }
    }
    this.chain = 0;
    if (this.incC > 0) {
      const n = Math.min(30, this.incC); // 한 번에 최대 5줄(30개)
      this.incC -= n;
      this.dropGarbage(n);
      this.state = 'gfall';
    } else { this.state = 'wait'; this.timer = T.SPAWN; }
  }

  dropGarbage(n) {
    const counts = Array(W).fill(Math.floor(n / W));
    const cols = [0, 1, 2, 3, 4, 5];
    for (let i = cols.length - 1; i > 0; i--) { const j = this.garbRng() * (i + 1) | 0;[cols[i], cols[j]] = [cols[j], cols[i]]; }
    for (let i = 0; i < n % W; i++) counts[cols[i]]++;
    for (let x = 0; x < W; x++) {
      let top = 0; while (top < H && !this.grid[top][x]) top++;
      const D = top + 1.5 + this.garbRng() * 0.6;
      for (let j = 0; j < counts[x]; j++) {
        const y = top - 1 - j; if (y < 0) break; // 넘치는 방해는 사라짐
        this.grid[y][x] = GARB; this.off[y][x] = D; this.vy[y][x] = 0;
      }
    }
  }

  die() { this.state = 'dead'; this.deadT = 0; this.piece = null; this.sfx('lose'); this.onDead(); }

  tickFx() {
    const life = { pop: 26, chain: 80, ac: 150 };
    for (const f of this.fx) f.t++;
    this.fx = this.fx.filter(f => f.t <= life[f.k]);
  }

  snapshot() {
    const p = this.piece;
    return {
      g: this.grid.flat(),
      o: this.off.flat().map(v => v ? Math.round(v * 100) / 100 : 0),
      s: this.sq.flat(),
      p: p ? { x: p.x, y: Math.round(p.y * 100) / 100, r: p.rot, a: p.a, b: p.b } : null,
      n: [this.seq(this.idx), this.seq(this.idx + 1)],
      sc: this.score, inc: this.incC + this.incP,
      pop: this.popSet, pt: this.timer, st: this.state,
      fx: this.fx, dt: this.deadT, mc: this.maxChain, f: this.frame, ru: this.rules,
    };
  }
}
