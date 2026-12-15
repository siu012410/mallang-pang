'use strict';
const $ = id => document.getElementById(id);

// ── 입력 ──
const keys = new Set(), pressed = new Set();
const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space']);
addEventListener('keydown', e => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (GAME_KEYS.has(e.code) && S.screen === 'game') e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
  if (e.code === 'Escape' && S.screen === 'game' && S.mode !== 'online' && !S.ended && S.count <= 0) togglePause();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const MAPS = {
  solo: { left: ['ArrowLeft', 'KeyA', 'TLeft'], right: ['ArrowRight', 'KeyD', 'TRight'], down: ['ArrowDown', 'KeyS', 'TDown'], cw: ['KeyX', 'ArrowUp', 'KeyK', 'TCw'], ccw: ['KeyZ', 'KeyJ', 'TCcw'], hard: ['KeyC', 'Space', 'KeyL', 'THard'] },
  p1: { left: ['KeyA'], right: ['KeyD'], down: ['KeyS'], cw: ['KeyW', 'KeyG'], ccw: ['KeyQ', 'KeyF'], hard: ['KeyE', 'KeyH'] },
  p2: { left: ['ArrowLeft'], right: ['ArrowRight'], down: ['ArrowDown'], cw: ['ArrowUp', 'Period', 'Numpad2'], ccw: ['Comma', 'Numpad1'], hard: ['Slash', 'Numpad3'] },
};
const readInput = m => ({
  left: m.left.some(k => keys.has(k)), right: m.right.some(k => keys.has(k)), down: m.down.some(k => keys.has(k)),
  cw: m.cw.some(k => pressed.has(k)), ccw: m.ccw.some(k => pressed.has(k)), hard: m.hard.some(k => pressed.has(k)),
});

// 터치 버튼
document.querySelectorAll('#touch [data-k]').forEach(b => {
  const k = b.dataset.k;
  const on = e => { e.preventDefault(); keys.add(k); pressed.add(k); b.classList.add('on'); };
  const off = e => { e.preventDefault(); keys.delete(k); b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off);
  b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
});

// ── 상태 ──
const S = {
  screen: 'title', mode: null, boards: [], remote: null,
  count: 0, goFlash: 0, ended: false, paused: false, frame: 0,
  wins: [0, 0], names: ['나', '친구'], myReady: false, oppReady: false,
  rules: localStorage.getItem('mlp-rules') || 'classic', stage: 0, ai: null, cpuWon: false,
};
const ctx = { b0: $('b0').getContext('2d'), b1: $('b1').getContext('2d'), n0: $('n0').getContext('2d'), n1: $('n1').getContext('2d') };

function show(id) {
  for (const s of ['title', 'menu', 'lobby', 'game']) $(s).hidden = s !== id;
  document.body.dataset.screen = id;
  S.screen = id;
  if (id === 'game') layout();
}
function toast(msg, ms = 2500) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
}
const pad = n => String(n).padStart(8, '0');

// 닉네임
const nickEl = $('nick');
nickEl.value = localStorage.getItem('mlp-nick') || ('말랑' + (100 + Math.random() * 900 | 0));
nickEl.addEventListener('input', () => localStorage.setItem('mlp-nick', nickEl.value.trim()));
const myName = () => (nickEl.value.trim() || '나').slice(0, 10);

// ── 경기 시작 ──
function startMatch(seed, rules) {
  if (rules) S.rules = rules;
  rules = S.rules;
  S.ended = false; S.paused = false; S.count = 120; S.goFlash = 0; S.frame = 0;
  S.myReady = S.oppReady = false; S.remote = null;
  $('result').hidden = true; $('msg0').textContent = ''; $('msg1').textContent = '';
  const seq = makeSequence(seed);
  const sfx = (n, k) => SFX.play(n, k);
  S.ai = null;
  if (S.mode === 'solo') {
    S.boards = [new Board({ seq, rules, garbSeed: seed + 7, sfx, onDead: () => finish(-1) })];
  } else if (S.mode === 'local' || S.mode === 'cpu') {
    const a = new Board({ seq, rules, garbSeed: seed + 11, sfx, onAttack: n => b.attack(n), onConfirm: () => b.confirm(), onDead: () => finish(1) });
    const b = new Board({ seq, rules, garbSeed: seed + 23, sfx, onAttack: n => a.attack(n), onConfirm: () => a.confirm(), onDead: () => finish(0) });
    S.boards = [a, b];
    if (S.mode === 'cpu') {
      const lv = CPU_STAGES[S.stage];
      S.ai = AI.controller(lv);
      S.names = [myName(), `${lv.emoji} ${lv.name}`];
    }
  } else {
    S.boards = [new Board({
      seq, rules, garbSeed: seed + (Net.isHost ? 11 : 23), sfx,
      onAttack: n => Net.send({ t: 'atk', n }), onConfirm: () => Net.send({ t: 'cf' }),
      onDead: () => { Net.send({ t: 'dead' }); finish(1); },
    })];
  }
  $('stage').classList.toggle('solo', S.mode === 'solo');
  $('touch').hidden = !(matchMedia('(pointer:coarse)').matches && S.mode !== 'local');
  updateHeader();
  show('game');
  if (S.mode === 'cpu') { S.count = 0; showTalk(); } else SFX.play('ready');
}

function finish(winner) {
  if (S.ended) return;
  S.ended = true;
  if (winner >= 0) {
    S.wins[winner]++;
    $('msg' + winner).textContent = '승리!'; $('msg' + winner).className = 'bmsg win';
    $('msg' + (1 - winner)).textContent = '패배'; $('msg' + (1 - winner)).className = 'bmsg lose';
    if (winner === 0 || S.mode === 'local') setTimeout(() => SFX.play('win'), 500);
  }
  updateHeader();
  setTimeout(showResult, 1800);
}

function showResult() {
  if (S.screen !== 'game') return;
  const b0 = S.boards[0];
  $('btnAgain').disabled = false;
  $('btnAgain').textContent = '다시 하기';
  if (S.mode === 'solo') {
    $('resTitle').textContent = '게임 오버';
    $('resText').textContent = `점수 ${b0.score.toLocaleString()}점 · 최대 ${b0.maxChain}연쇄`;
  } else if (S.mode === 'cpu') {
    const won = $('msg0').textContent === '승리!';
    S.cpuWon = won;
    if (won && S.stage + 1 > +(localStorage.getItem('mlp-clear') || 0)) { localStorage.setItem('mlp-clear', S.stage + 1); renderCpuList(); }
    const lv = CPU_STAGES[S.stage];
    if (won && S.stage === CPU_STAGES.length - 1) {
      $('resTitle').textContent = '🎉 모든 상대를 이겼어요!';
      $('resText').textContent = `${lv.emoji} ${lv.name}까지 물리쳤어요. 최대 ${b0.maxChain}연쇄`;
      $('btnAgain').textContent = '처음부터 다시';
    } else if (won) {
      const nx = CPU_STAGES[S.stage + 1];
      $('resTitle').textContent = `스테이지 ${S.stage + 1} 클리어!`;
      $('resText').textContent = `다음 상대: ${nx.emoji} ${nx.name}`;
      $('btnAgain').textContent = '다음 상대';
    } else {
      $('resTitle').textContent = '졌어요…';
      $('resText').textContent = `${lv.emoji} ${lv.name}에게 다시 도전해요!`;
      $('btnAgain').textContent = '다시 도전';
    }
    $('result').hidden = false;
    return;
  } else {
    const w = S.wins[0] > S.wins[1] ? 0 : 1;
    const lastWinner = $('msg0').textContent === '승리!' ? 0 : 1;
    $('resTitle').textContent = `${S.names[lastWinner]} 승리!`;
    $('resText').textContent = `${S.names[0]} ${S.wins[0]} : ${S.wins[1]} ${S.names[1]}`;
    void w;
  }
  $('btnAgain').disabled = false;
  $('btnAgain').textContent = '다시 하기';
  $('result').hidden = false;
}

function updateHeader() {
  $('name0').textContent = S.names[0];
  $('name1').textContent = S.mode === 'solo' ? '' : S.names[1];
  $('wins').textContent = S.mode === 'solo' ? '혼자 연습' : S.mode === 'cpu' ? `스테이지 ${S.stage + 1}` : `${S.wins[0]} - ${S.wins[1]}`;
  // 가운데 칸: 스테이지와 상대 얼굴
  if (S.mode === 'cpu') {
    const lv = CPU_STAGES[S.stage];
    $('stageLabel').textContent = `STAGE ${S.stage + 1}`;
    $('portrait').textContent = lv.emoji;
  } else {
    $('stageLabel').textContent = S.mode === 'solo' ? 'ENDLESS' : 'VS';
    $('portrait').textContent = '';
  }
}

// 경기 전 대사 (오리지널 캐릭터)
const CPU_LINES = [
  '흐물흐물~ 나랑 같이 놀아 줄 거야?',
  '하아암… 빨리 끝내고 다시 잘래…',
  '어머어머! 너 연쇄 할 줄 알아? 나는 진짜 잘하는데~',
  '흥, 꼬리는 하나뿐이어도 실력은 진짜야.',
  '느려 보여도 내 판은 절대 안 무너진다.',
  '번쩍! 눈 깜빡하면 벌써 끝나 있을걸?',
  '네 판도 꽁꽁 얼려 줄게. 후후.',
  '여기까지 오다니 대단하군. 하지만 왕좌는 못 넘긴다!',
];
function showTalk() {
  const lv = CPU_STAGES[S.stage];
  $('talkFace').textContent = lv.emoji;
  $('talkName').textContent = lv.name;
  $('talkText').textContent = CPU_LINES[S.stage];
  $('talk').hidden = false;
  S.talk = true;
}
function endTalk() {
  if (!S.talk) return;
  S.talk = false; $('talk').hidden = true; S.count = 120; SFX.play('ready');
}
$('talk').addEventListener('pointerdown', endTalk);
addEventListener('keydown', e => { if (S.talk && !e.repeat) endTalk(); });

function togglePause() {
  S.paused = !S.paused;
  $('center').textContent = S.paused ? '일시정지' : '';
  $('center').className = 'center-msg' + (S.paused ? ' show' : '');
}

// ── 메인 루프 (고정 60fps) ──
function step() {
  if (S.screen !== 'game' || S.paused || S.talk) { pressed.clear(); return; }
  S.frame++;
  const c = $('center');
  if (S.count > 0) {
    S.count--;
    c.textContent = '준비'; c.className = 'center-msg show';
    if (S.count === 0) { S.goFlash = 50; SFX.play('go'); }
    pressed.clear();
  } else {
    if (S.goFlash > 0) { S.goFlash--; c.textContent = '시작!'; c.className = 'center-msg show go'; if (!S.goFlash) c.className = 'center-msg'; }
    const maps = S.mode === 'local' ? [MAPS.p1, MAPS.p2] : [MAPS.solo];
    S.boards.forEach((b, i) => {
      if (S.ended && b.state !== 'dead') return;
      b.update(i === 1 && S.ai ? S.ai(b) : readInput(maps[i]));
    });
    pressed.clear();
  }
  if (S.mode === 'online' && S.frame % 2 === 0 && S.boards[0]) Net.send({ t: 's', d: S.boards[0].snapshot() });
}

function render() {
  if (S.screen !== 'game') return;
  const s0 = S.boards[0] ? S.boards[0].snapshot() : null;
  drawBoard(ctx.b0, s0, S.frame); drawNext(ctx.n0, s0, S.frame);
  $('score0').textContent = pad(s0 ? s0.sc : 0);
  if (S.mode !== 'solo') {
    const s1 = S.mode === 'online' ? S.remote : (S.boards[1] && S.boards[1].snapshot());
    drawBoard(ctx.b1, s1, S.frame); drawNext(ctx.n1, s1, S.frame);
    $('score1').textContent = pad(s1 ? s1.sc : 0);
  }
  const b = S.boards[0];
  if (b) {
    const sec = b.frame / 60 | 0;
    $('midinfo').innerHTML = `<div>${String(sec / 60 | 0).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}</div>` +
      (S.mode === 'solo' ? `<div class="small">최대 ${b.maxChain}연쇄</div>` : `<div class="small">기준 ${b.target}점</div>`);
  }
}

let last = performance.now(), acc = 0;
const DT = 1000 / 60;
function loop(t) {
  acc += Math.min(200, t - last); last = t;
  while (acc >= DT) { step(); acc -= DT; }
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 화면 크기에 맞춰 무대 확대/축소
function layout() {
  const st = $('stage');
  st.style.transform = 'translateX(-50%)';
  const w = st.offsetWidth, h = st.offsetHeight;
  const th = $('touch').hidden ? 0 : $('touch').offsetHeight;
  const sc = Math.min(innerWidth / w, (innerHeight - th - 12) / h, 1.8);
  st.style.transform = `translateX(-50%) scale(${sc})`;
}
addEventListener('resize', layout);

// ── 메뉴 버튼 ──
const unlock = () => SFX.unlock();
document.addEventListener('pointerdown', unlock, { once: true });

// 컴퓨터 상대 고르기
function renderCpuList() {
  const best = +(localStorage.getItem('mlp-clear') || 0);   // 이긴 상대 수
  const list = $('cpuList'); list.innerHTML = '';
  CPU_STAGES.forEach((lv, i) => {
    const b = document.createElement('button');
    b.className = 'cpu-pick' + (i < best ? ' cleared' : '');
    b.innerHTML = `<span class="cp-lv">STAGE ${i + 1}</span><span class="cp-face">${lv.emoji}</span><span class="cp-name">${lv.name}</span>` +
      `<span class="cp-star">${'★'.repeat(Math.ceil((i + 1) / 2))}</span>`;
    b.onclick = () => { SFX.play('select'); S.mode = 'cpu'; S.stage = i; S.cpuWon = false; startMatch(Math.random() * 2 ** 31 | 0); };
    list.appendChild(b);
  });
}
renderCpuList();

// 시작 화면: 아무 키나 누르면 메뉴로
function leaveTitle() {
  if (S.screen !== 'title') return;
  SFX.unlock(); SFX.play('coin');
  $('title').classList.add('out');
  setTimeout(() => { $('title').classList.remove('out'); show('menu'); }, 450);
}
addEventListener('keydown', e => { if (S.screen === 'title' && !e.repeat) leaveTitle(); });
$('title').addEventListener('pointerdown', leaveTitle);
document.body.dataset.screen = S.screen;
document.querySelectorAll('input[name=rules]').forEach(r => {
  if (r.value === S.rules) r.checked = true;
  r.onchange = () => { S.rules = r.value; localStorage.setItem('mlp-rules', r.value); };
});
$('btnSolo').onclick = () => { S.mode = 'solo'; S.names = [myName(), '']; startMatch(Math.random() * 2 ** 31 | 0); };
$('btnLocal').onclick = () => { S.mode = 'local'; S.names = ['1P', '2P']; S.wins = [0, 0]; startMatch(Math.random() * 2 ** 31 | 0); };
$('btnHelp').onclick = () => { $('help').hidden = !$('help').hidden; };
$('btnMute').onclick = () => { $('btnMute').textContent = SFX.toggle() ? '🔇' : '🔊'; };
$('btnMute').textContent = SFX.muted ? '🔇' : '🔊';

$('btnAgain').onclick = () => {
  if (S.mode === 'online') {
    S.myReady = true; Net.send({ t: 'again' });
    $('btnAgain').disabled = true; $('btnAgain').textContent = '상대를 기다리는 중…';
    tryStartOnline();
  } else {
    if (S.mode === 'cpu' && S.cpuWon) S.stage = (S.stage + 1) % CPU_STAGES.length;
    S.cpuWon = false;
    startMatch(Math.random() * 2 ** 31 | 0);
  }
};
$('btnToMenu').onclick = () => leaveToMenu();
$('btnMenu').onclick = () => { if (S.mode === 'online' && !confirm('대전에서 나갈까요?')) return; leaveToMenu(); };

function leaveToMenu() {
  if (S.mode === 'online') Net.close();
  S.boards = []; S.remote = null; S.paused = false; S.talk = false; $('talk').hidden = true;
  $('result').hidden = true; $('center').className = 'center-msg';
  history.replaceState(null, '', location.pathname);
  show('menu');
}

// ── 온라인 ──
const netHandlers = {
  ready: code => {
    $('lobbyCode').textContent = code;
    $('lobbyStatus').textContent = '친구를 기다리는 중… 초대 링크나 방 코드를 보내 주세요.';
    $('btnCopy').hidden = false;
  },
  connect: () => {
    S.mode = 'online'; S.wins = [0, 0];
    Net.send({ t: 'hello', name: myName() });
    if (Net.isHost) { $('lobbyStatus').textContent = '친구가 들어왔어요!'; $('btnStart').hidden = false; }
    else { $('lobbyStatus').textContent = '연결됐어요! 방장이 시작하길 기다리는 중…'; S.myReady = true; Net.send({ t: 'again' }); }
  },
  data: m => onNet(m),
  close: () => {
    if (S.screen === 'menu') return;
    toast('상대와 연결이 끊어졌어요');
    leaveToMenu();
  },
  error: e => {
    const map = { 'peer-unavailable': '방을 찾을 수 없어요. 코드를 확인해 주세요.', timeout: '연결 시간이 초과됐어요. 다시 시도해 주세요.', network: '인터넷 연결을 확인해 주세요.', 'server-error': '연결 서버에 문제가 있어요. 잠시 후 다시 시도해 주세요.' };
    toast(map[e.type] || ('연결 오류: ' + (e.type || e.message || e)), 4000);
    if (S.screen === 'lobby' && !Net.connected) { Net.close(); show('menu'); }
  },
};

function onNet(m) {
  switch (m.t) {
    case 'hello': S.names = [myName(), (m.name || '친구').slice(0, 10)]; updateHeader();
      if (Net.isHost && S.screen === 'lobby') $('lobbyStatus').textContent = `${S.names[1]} 님이 들어왔어요!`;
      break;
    case 'full': toast('이미 두 명이 들어간 방이에요'); Net.close(); show('menu'); break;
    case 'again': S.oppReady = true;
      if (S.screen === 'game' && !$('result').hidden && !S.myReady) $('resText').textContent += ' · 상대가 다시 하기를 눌렀어요';
      tryStartOnline(); break;
    case 'start': S.mode = 'online'; startMatch(m.seed, m.rules || 'classic'); break;
    case 's': S.remote = m.d; break;
    case 'atk': if (S.boards[0] && !S.ended) S.boards[0].attack(m.n); break;
    case 'cf': if (S.boards[0] && !S.ended) S.boards[0].confirm(); break;
    case 'dead': finish(0); break;
  }
}

function tryStartOnline() {
  if (!Net.isHost || !S.myReady || !S.oppReady || !Net.connected) return;
  const seed = Math.random() * 2 ** 31 | 0;
  Net.send({ t: 'start', seed, rules: S.rules });
  S.mode = 'online'; startMatch(seed);
}

function peerReady() {
  if (typeof Peer === 'undefined') { toast('온라인 모듈을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', 4000); return false; }
  return true;
}

$('btnHost').onclick = () => {
  if (!peerReady()) return;
  $('lobbyCode').textContent = '…'; $('lobbyStatus').textContent = '방을 만드는 중…';
  $('btnCopy').hidden = true; $('btnStart').hidden = true;
  show('lobby');
  Net.host(netHandlers);
};
function joinRoom(code) {
  code = code.trim().toUpperCase();
  if (code.length !== 5) { toast('방 코드 5자리를 입력해 주세요'); return; }
  if (!peerReady()) return;
  $('lobbyCode').textContent = code; $('lobbyStatus').textContent = '방에 연결하는 중…';
  $('btnCopy').hidden = true; $('btnStart').hidden = true;
  show('lobby');
  Net.join(code, netHandlers);
}
$('btnJoin').onclick = () => joinRoom($('joinCode').value);
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('joinCode').value); });
$('btnStart').onclick = () => { S.myReady = true; tryStartOnline(); if (!S.oppReady) toast('상대 준비를 기다리는 중…'); };
$('btnLeave').onclick = () => { Net.close(); history.replaceState(null, '', location.pathname); show('menu'); };
$('btnCopy').onclick = async () => {
  const url = location.origin + location.pathname + '?room=' + Net.code;
  try { await navigator.clipboard.writeText(url); toast('초대 링크를 복사했어요! 친구에게 보내 주세요'); }
  catch (e) { prompt('이 링크를 친구에게 보내 주세요', url); }
};

// 초대 링크로 들어온 경우 바로 참가
const roomParam = new URLSearchParams(location.search).get('room');
if (roomParam) { $('joinCode').value = roomParam.toUpperCase(); setTimeout(() => joinRoom(roomParam), 300); }
