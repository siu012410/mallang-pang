'use strict';
// 효과음 (Web Audio로 직접 합성)
const SFX = (() => {
  let ac = null, muted = localStorage.getItem('mlp-mute') === '1';
  const ctx = () => { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; };
  function tone(f, dur, type = 'square', vol = 0.08, slide = 0, delay = 0) {
    const a = ctx(), t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  let lastLand = 0;
  function play(name, n) {
    if (muted) return;
    try {
      switch (name) {
        case 'move': tone(520, 0.025, 'square', 0.025); break;
        case 'rotate': tone(700, 0.05, 'square', 0.03, 1.4); break;
        case 'land': tone(200, 0.09, 'triangle', 0.14, 0.5); break;
        case 'land2': { const now = performance.now(); if (now - lastLand > 60) { lastLand = now; tone(170, 0.07, 'triangle', 0.1, 0.6); } break; }
        case 'garbage': tone(90, 0.18, 'sawtooth', 0.06, 0.5); tone(60, 0.2, 'triangle', 0.12, 0.6, 0.02); break;
        case 'chain': {
          const k = Math.min(n, 12) - 1, base = 392 * Math.pow(2, k * 2 / 12);
          tone(base, 0.12, 'triangle', 0.12); tone(base * 1.26, 0.12, 'triangle', 0.1, 0, 0.06); tone(base * 1.5, 0.2, 'triangle', 0.1, 0, 0.12);
          if (n >= 4) tone(base * 2, 0.3, 'square', 0.05, 0, 0.18);
          break;
        }
        case 'pop': tone(420 + Math.min(n, 10) * 40, 0.14, 'sine', 0.12, 3); break;
        case 'allclear': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, 0, i * 0.08)); break;
        case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, 0.9, i * 0.15)); break;
        case 'win': [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'square', 0.06, 0, i * 0.11)); break;
        case 'coin': tone(988, 0.08, 'square', 0.07); tone(1319, 0.35, 'square', 0.07, 0, 0.08); break;
        case 'select': tone(880, 0.05, 'square', 0.05); tone(1175, 0.08, 'square', 0.05, 0, 0.05); break;
        case 'ready':tone(660, 0.12, 'square', 0.06); break;
        case 'go': tone(990, 0.3, 'square', 0.07); tone(1320, 0.3, 'triangle', 0.06, 0, 0.05); break;
      }
    } catch (e) { }
  }
  return {
    play, unlock: () => { try { ctx(); } catch (e) { } },
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('mlp-mute', muted ? '1' : '0'); return muted; },
  };
})();
