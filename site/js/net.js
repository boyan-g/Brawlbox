// Phones <-> screen. Default: PeerJS (WebRTC data channels; the free public PeerJS server
// only introduces the devices). With ?local in the address, a BroadcastChannel is used instead,
// so you can test the controller in another tab on the same computer with no internet.

const PREFIX = 'brawlbox-v1-';
const ALPH = 'BCDFGHJKLMNPQRSTVWXZ';
export const newRoomCode = () => Array.from({ length: 4 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join('');
const peerOpts = () => Object.assign({ debug: 0 }, window.BB_PEER || {});

// ---------------- host side
export class HostNet {
  constructor(code, { local = false, onMsg, onLeave, onStatus, onCodeTaken } = {}) {
    Object.assign(this, { code, local, onMsg, onLeave, onStatus: onStatus || (() => {}), onCodeTaken: onCodeTaken || (() => {}) });
    this.conns = new Map(); this.seq = 0;
  }
  start() { if (this.local) this.startLocal(); else this.startPeer(0); }

  startLocal() {
    this.bc = new BroadcastChannel('brawlbox-' + this.code);
    this.bc.onmessage = (e) => {
      const d = e.data || {};
      if (d.to !== 'host' || !d.from) return;
      if (d.kind === 'close') { this.conns.delete(d.from); this.onLeave(d.from); return; }
      if (!this.conns.has(d.from)) this.conns.set(d.from, true);
      if (d.m) this.onMsg(d.from, d.m);
    };
    this.onStatus('Local test mode (same browser only)', true);
  }

  startPeer(tries) {
    if (typeof Peer === 'undefined') { this.onStatus('Could not load the connection library'); return; }
    this.onStatus('Connecting…');
    const peer = this.peer = new Peer(PREFIX + this.code, peerOpts());
    peer.on('open', () => this.onStatus('Online: phones can join', true));
    peer.on('connection', (conn) => {
      const cid = 'c' + (++this.seq);
      conn.on('open', () => this.conns.set(cid, conn));
      conn.on('data', (d) => { if (!this.conns.has(cid)) this.conns.set(cid, conn); this.onMsg(cid, d); });
      conn.on('close', () => { if (this.conns.get(cid) === conn) { this.conns.delete(cid); this.onLeave(cid); } });
      conn.on('error', () => {});
    });
    peer.on('disconnected', () => {
      this.onStatus('Reconnecting…');
      setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch {} }, 2000);
    });
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        peer.destroy();
        if (tries < 5) { this.onStatus('Reclaiming room ' + this.code + '…'); setTimeout(() => this.startPeer(tries + 1), 3000); }
        else this.onCodeTaken();
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        this.onStatus('Offline, retrying…');
        setTimeout(() => { if (peer.destroyed) this.startPeer(tries); else if (peer.disconnected) try { peer.reconnect(); } catch {} }, 4000);
      }
    });
  }

  send(cid, m) {
    if (this.local) { this.bc && this.bc.postMessage({ to: cid, m }); return; }
    const c = this.conns.get(cid);
    if (c && c.open) try { c.send(m); } catch {}
  }
  close() {
    try { this.bc && this.bc.close(); } catch {}
    try { this.peer && this.peer.destroy(); } catch {}
  }
}

// ---------------- phone side
export class PadNet {
  constructor(code, { local = false, onMsg, onStatus, onOpen } = {}) {
    Object.assign(this, { code, local, onMsg, onStatus: onStatus || (() => {}), onOpen: onOpen || (() => {}) });
    this.retry = 0; this.open = false;
    this.cid = 'p' + Math.random().toString(36).slice(2, 10);
  }
  connect() { if (this.local) this.connectLocal(); else this.connectPeer(); }

  connectLocal() {
    this.bc = new BroadcastChannel('brawlbox-' + this.code);
    this.bc.onmessage = (e) => { const d = e.data || {}; if (d.to === this.cid && d.m) this.onMsg(d.m); };
    window.addEventListener('beforeunload', () => { try { this.bc.postMessage({ from: this.cid, to: 'host', kind: 'close' }); } catch {} });
    this.open = true; this.onStatus('connected'); this.onOpen();
  }

  connectPeer() {
    if (typeof Peer === 'undefined') { this.onStatus('nolib'); return; }
    clearTimeout(this.retryT);
    if (!this.peer || this.peer.destroyed) {
      this.peer = new Peer(peerOpts());
      this.peer.on('open', () => this.dial());
      this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch {} });
      this.peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') this.onStatus('noroom');
        else this.onStatus('offline');
        this.later();
      });
    } else if (this.peer.open) this.dial();
  }
  dial() {
    this.onStatus('connecting');
    try { this.conn && this.conn.close(); } catch {}
    const conn = this.conn = this.peer.connect(PREFIX + this.code, { reliable: false, serialization: 'json' });
    conn.on('open', () => { this.open = true; this.retry = 0; this.onStatus('connected'); this.onOpen(); });
    conn.on('data', (d) => this.onMsg(d));
    conn.on('close', () => { if (this.conn !== conn) return; this.open = false; this.onStatus('lost'); this.later(); });
    conn.on('error', () => {});
  }
  later() { clearTimeout(this.retryT); this.retry = Math.min(this.retry + 1, 6); this.retryT = setTimeout(() => this.connectPeer(), 1000 * this.retry); }

  send(m) {
    if (this.local) { this.bc && this.bc.postMessage({ from: this.cid, to: 'host', m }); return true; }
    if (this.conn && this.conn.open) { try { this.conn.send(m); return true; } catch {} }
    return false;
  }
  close() {
    try { this.bc && this.bc.postMessage({ from: this.cid, to: 'host', kind: 'close' }); this.bc.close(); } catch {}
    try { this.peer && this.peer.destroy(); } catch {}
  }
}
