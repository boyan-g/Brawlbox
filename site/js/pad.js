// The phone controller: floating stick on the left, five buttons on the right.

import { PadNet } from './net.js';
import { COLORS, BTN } from './game/const.js';
import { charName } from './chars.js';
import { drawPortrait } from './faces.js';

const $ = (s) => document.querySelector(s);
const APP = window.BrawlApp || null;            // inside the Android controller app
const store = {
  get(k, d) { try { const v = localStorage.getItem('bb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bb.' + k, JSON.stringify(v)); } catch {} },
};

export function startPad({ code, local }) {
  document.body.classList.add('padmode');
  $('#pad').classList.remove('hidden');
  $('#padCode').textContent = code;
  const pid = store.get('pid', null) || (() => { const id = 'u' + Math.random().toString(36).slice(2, 12); store.set('pid', id); return id; })();
  $('#padName').value = store.get('name', '');
  if (APP || !/Android/i.test(navigator.userAgent)) $('#apkLink').classList.add('hidden');

  let net = null, joined = false, phase = 'lobby', leader = false, leaving = false;
  const st = { x: 0, y: 0, held: 0, cnt: new Array(BTN.length).fill(0), seq: 0 };

  $('#padJoinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#padName').value.trim().slice(0, 12) || 'Player';
    store.set('name', name);
    goFullscreen();
    join(name);
  });

  function join(name) {
    $('#padJoin').classList.add('hidden');
    $('#padCtl').classList.remove('hidden');
    $('#padNameLbl').textContent = name;
    layoutButtons();
    net = new PadNet(code, {
      local,
      onOpen: () => { net.send({ t: 'hello', pid, name, app: !!APP }); joined = true; },
      onMsg: onMsg,
      onStatus: (s) => {
        const txt = { connecting: 'Connecting…', connected: '', lost: 'Lost connection, retrying…', noroom: 'Room ' + code + ' not found. Is the game screen open?', offline: 'Offline, retrying…', nolib: 'Could not load. Check your internet.' }[s] || '';
        $('#padStatus').textContent = txt; $('#padStatus').classList.toggle('hidden', !txt);
      },
    });
    net.connect();
    try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {}
    setInterval(sendInput, 50);
  }

  function onMsg(m) {
    if (!m || typeof m !== 'object' || leaving) return;
    if (m.t === 'welcome') { setColor(m.color); setChar(m.char, m.charName); }
    else if (m.t === 'who') net.send({ t: 'hello', pid, name: store.get('name', 'Player'), app: !!APP });
    else if (m.t === 'full') { $('#padStatus').textContent = 'The room is full (8 players).'; $('#padStatus').classList.remove('hidden'); }
    else if (m.t === 'buzz') vibrate(m.p);
    else if (m.t === 'st') {
      phase = m.phase; leader = m.leader;
      setColor(m.color); setChar(m.char, m.charName, m);
      $('#padPct').textContent = m.waiting ? '' : (m.pct + '%');
      const heat = Math.min(1, m.pct / 180);
      $('#padPct').style.color = `rgb(255, ${Math.round(255 - heat * 200)}, ${Math.round(255 - heat * 230)})`;
      $('#padStocks').textContent = m.stocks < 0 ? '' : '●'.repeat(Math.max(0, m.stocks));
      $('#padWeapon').textContent = m.w || '';
      const showStart = leader && (phase === 'lobby' || phase === 'results');
      $('#padStart').classList.toggle('hidden', !showStart);
      $('#padStart').textContent = phase === 'results' ? '▶ Next' : '▶ Start';
      let info = '';
      if (m.waiting) info = 'You join at the next round';
      else if (phase === 'lobby') info = leader ? 'Warm-up. Tap ▶ Start when everyone is in' : 'Warm-up. Waiting for the match to start';
      else if (m.dead && m.stocks === 0) info = 'You are out. Next round soon';
      $('#padInfo').textContent = info;
      $('#menuNewLevel').classList.toggle('hidden', !(leader && phase === 'lobby'));
      $('#menuColor').classList.toggle('hidden', phase !== 'lobby');
      $('#menuChar').classList.toggle('hidden', phase !== 'lobby');
    }
  }
  function setColor(ci) {
    const c = COLORS[ci] || COLORS[0];
    document.documentElement.style.setProperty('--pc', c.main);
    document.documentElement.style.setProperty('--pcd', c.dark);
  }
  // your character: name on the chip, and its face from the big screen's HUD, looking around and reacting
  let myChar = null, faceExpr = 'idle', faceT = 0, lastPct = 0, look = 0, lookT = 0, blinkT = 2;
  function setChar(id, name, st) {
    if (id && id !== myChar) { myChar = id; faceExpr = 'grin'; faceT = 0.8; }
    if (id) $('#padChip').textContent = name || charName(id);
    if (st) {
      const level = st.waiting ? 0 : Math.min(4, Math.floor(st.pct / 180 * 5));
      if (st.pct > lastPct) { faceExpr = 'pain'; faceT = 0.45; }
      lastPct = st.pct; faceLevel = level;
      faceDead = !!(st.dead && st.stocks === 0);
    }
  }
  let faceLevel = 0, faceDead = false, fLast = performance.now();
  (function faceLoop(now) {
    requestAnimationFrame(faceLoop);
    const dt = Math.min(0.1, (now - fLast) / 1000); fLast = now;
    if (!myChar) return;
    faceT -= dt; lookT -= dt; blinkT -= dt;
    if (lookT <= 0) { look = [-1, 0, 0, 1][(Math.random() * 4) | 0]; lookT = 0.6 + Math.random() * 1.6; }
    if (blinkT < -0.12) blinkT = 2 + Math.random() * 4;
    const c = $('#padFace').getContext('2d');
    c.fillStyle = '#0d0b14'; c.fillRect(0, 0, 20, 20);
    drawPortrait(c, 0, 0, myChar, { expr: faceDead ? 'dead' : faceT > 0 ? faceExpr : 'idle', look, blink: blinkT < 0, level: faceLevel, t: now / 1000 });
  })(performance.now());

  // ---- input
  let lastSent = '';
  function sendInput(force) {
    if (!net || !joined || leaving) return;
    const m = { t: 'in', s: ++st.seq, x: Math.round(st.x * 100), y: Math.round(st.y * 100), b: st.held, p: st.cnt.slice() };
    const key = m.x + ',' + m.y + ',' + m.b + ',' + m.p.join('.');
    if (!force && key === lastSent && st.seq % 4) return;   // unchanged: still send ~5 times a second as a heartbeat
    lastSent = key;
    net.send(m);
  }

  // stick: touch anywhere on the left side
  const zone = $('#stickZone'), base = $('#stickBase'), knob = $('#stickKnob');
  let stickId = null, ox = 0, oy = 0;
  const R = () => Math.min(innerWidth, innerHeight) * 0.16;
  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId; ox = e.clientX; oy = e.clientY;
    base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
    try { zone.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const r = R(), d = Math.hypot(dx, dy);
    if (d > r * 1.4) { ox += dx * (1 - r * 1.4 / d); oy += dy * (1 - r * 1.4 / d); base.style.left = ox + 'px'; base.style.top = oy + 'px'; dx = e.clientX - ox; dy = e.clientY - oy; }
    const k = Math.min(1, Math.hypot(dx, dy) / r);
    const a = Math.atan2(dy, dx);
    let x = Math.cos(a) * k, y = Math.sin(a) * k;
    if (k < 0.18) { x = 0; y = 0; }
    st.x = x; st.y = y;
    knob.style.transform = `translate(calc(-50% + ${Math.cos(a) * k * r}px), calc(-50% + ${Math.sin(a) * k * r}px))`;
    sendInput();
  });
  const stickEnd = (e) => { if (e.pointerId !== stickId) return; stickId = null; st.x = 0; st.y = 0; base.classList.remove('on'); knob.style.transform = 'translate(-50%,-50%)'; sendInput(true); };
  zone.addEventListener('pointerup', stickEnd); zone.addEventListener('pointercancel', stickEnd);

  // buttons: every finger on the right side counts; sliding between buttons works
  const bz = $('#btnZone');
  const btns = [...bz.querySelectorAll('.pbtn')].map(el => ({ el, b: +el.dataset.b, r: null }));
  const pointers = new Map();
  function layoutButtons() { for (const x of btns) { const r = x.el.getBoundingClientRect(); x.r = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, rad: Math.max(r.width, r.height) / 2 * 1.12 }; } }
  addEventListener('resize', () => setTimeout(layoutButtons, 100));
  addEventListener('orientationchange', () => setTimeout(layoutButtons, 300));
  function hitButton(x, y) {
    let best = null, bd = 1e9;
    for (const b of btns) { if (!b.r) continue; const d = Math.hypot(x - b.r.cx, y - b.r.cy); if (d < b.r.rad && d < bd) { bd = d; best = b; } }
    return best;
  }
  function recompute() {
    let held = 0;
    for (const b of pointers.values()) if (b) held |= 1 << b.b;
    const newly = held & ~st.held;
    for (let i = 0; i < BTN.length; i++) if (newly & (1 << i)) st.cnt[i] = (st.cnt[i] + 1) & 255;
    if (newly) vibrate([8]);
    st.held = held;
    for (const b of btns) b.el.classList.toggle('down', !!(held & (1 << b.b)));
    sendInput(true);
  }
  bz.addEventListener('pointerdown', (e) => { if (!btns[0].r) layoutButtons(); pointers.set(e.pointerId, hitButton(e.clientX, e.clientY)); try { bz.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); recompute(); });
  bz.addEventListener('pointermove', (e) => { if (!pointers.has(e.pointerId)) return; const b = hitButton(e.clientX, e.clientY); if (b !== pointers.get(e.pointerId)) { pointers.set(e.pointerId, b); recompute(); } });
  const btnEnd = (e) => { if (pointers.delete(e.pointerId)) recompute(); };
  bz.addEventListener('pointerup', btnEnd); bz.addEventListener('pointercancel', btnEnd);
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- top bar
  $('#padStart').addEventListener('click', () => net && net.send({ t: 'cmd', c: 'start' }));
  $('#padMenu').addEventListener('click', () => $('#padSheet').classList.toggle('hidden'));
  $('#menuClose').addEventListener('click', () => $('#padSheet').classList.add('hidden'));
  $('#menuColor').addEventListener('click', () => { net && net.send({ t: 'cmd', c: 'color' }); });
  $('#menuChar').addEventListener('click', () => { net && net.send({ t: 'cmd', c: 'char' }); });
  $('#menuNewLevel').addEventListener('click', () => { net && net.send({ t: 'cmd', c: 'newlevel' }); $('#padSheet').classList.add('hidden'); });
  $('#menuFull').addEventListener('click', () => { goFullscreen(); $('#padSheet').classList.add('hidden'); });
  $('#menuRename').addEventListener('click', () => {
    const n = prompt('Your name', store.get('name', ''));
    if (n && n.trim()) { store.set('name', n.trim().slice(0, 12)); $('#padNameLbl').textContent = n.trim().slice(0, 12); net && net.send({ t: 'hello', pid, name: n.trim().slice(0, 12), app: !!APP }); }
  });
  $('#menuLeave').addEventListener('click', () => {
    if (net) net.send({ t: 'cmd', c: 'leave' });
    leaving = true;
    setTimeout(() => { if (net) net.close(); location.href = location.pathname; }, 250);
  });

  function goFullscreen() {
    if (APP) return;
    const el = document.documentElement;
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
    if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch {} }).catch(() => {});
  }
  function vibrate(pattern) {
    try {
      if (APP && APP.vibrate) APP.vibrate(JSON.stringify(pattern));
      else if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {}
  }

  // returning player: skip the name screen
  if (store.get('name', '') && new URLSearchParams(location.search).has('go')) join(store.get('name', ''));
}
