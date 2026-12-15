'use strict';
// 온라인 대전: PeerJS(WebRTC)로 친구와 1:1 직접 연결 — 서버 없이 정적 사이트로 동작
const Net = {
  peer: null, conn: null, isHost: false, code: null, h: {},
  PREFIX: 'mallangpang-v1-',
  genCode() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
    for (let i = 0; i < 5; i++) s += A[Math.random() * A.length | 0];
    return s;
  },
  host(h) {
    this.close(); this.isHost = true; this.h = h;
    const open = () => {
      this.code = this.genCode();
      const p = new Peer(this.PREFIX + this.code, { debug: 1 });
      this.peer = p;
      p.on('open', () => h.ready && h.ready(this.code));
      p.on('connection', c => {
        if (this.conn && this.conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
        this.bind(c);
      });
      p.on('error', e => {
        if (e.type === 'unavailable-id') { p.destroy(); open(); }
        else h.error && h.error(e);
      });
      p.on('disconnected', () => { try { if (!p.destroyed) p.reconnect(); } catch (e) { } });
    };
    open();
  },
  join(code, h) {
    this.close(); this.isHost = false; this.h = h; this.code = code;
    const p = new Peer({ debug: 1 });
    this.peer = p;
    p.on('open', () => {
      const c = p.connect(this.PREFIX + code, { reliable: true, serialization: 'json' });
      this.bind(c);
      setTimeout(() => { if (this.peer === p && (!this.conn || !this.conn.open)) h.error && h.error({ type: 'timeout' }); }, 15000);
    });
    p.on('error', e => h.error && h.error(e));
  },
  bind(c) {
    this.conn = c;
    c.on('open', () => this.h.connect && this.h.connect());
    c.on('data', d => this.h.data && this.h.data(d));
    c.on('close', () => { if (this.conn === c) { this.conn = null; this.h.close && this.h.close(); } });
    c.on('error', () => { });
  },
  get connected() { return !!(this.conn && this.conn.open); },
  send(m) { if (this.conn && this.conn.open) { try { this.conn.send(m); } catch (e) { } } },
  close() {
    const c = this.conn, p = this.peer;
    this.conn = null; this.peer = null; this.h = {};
    try { c && c.close(); } catch (e) { }
    try { p && p.destroy(); } catch (e) { }
  },
};
