// The big screen: lobby with QR code, warm-up, matches, results.

import { generate, THEMES, THEME_KEYS, MOODS, MOOD_KEYS } from './game/gen.js';
import { randomSeed } from './game/rng.js';
import { World } from './game/world.js';
import { Bot, BOT_LEVELS } from './game/bot.js';
import { STEP, COLORS, MAX_PLAYERS, PHYS, ARENAS } from './game/const.js';
import { ITEMS } from './game/moves.js';
import { Renderer } from './render.js';
import { Sfx } from './sfx.js';
import { HostNet, newRoomCode } from './net.js';
import { InputState, KeyboardInput, GamepadInputs } from './input.js';
import { initTuner } from './tuner.js';
import { Hud } from './hud.js';
import { CHAR_IDS, charName, loadCharacters } from './chars.js';

const $ = (s) => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('bb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bb.' + k, JSON.stringify(v)); } catch {} },
};
const cleanName = (s) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 12) || 'Player';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function startHost({ local, base }) {
  // ---- room code (kept for a few hours so phones can reconnect after a reload)
  const saved = store.get('host', null);
  const code = saved && Date.now() - saved.t < 6 * 3600e3 ? saved.code : newRoomCode();
  store.set('host', { code, t: Date.now() });

  const S = {
    code, phase: 'lobby', players: [], nextFid: 1,
    settings: Object.assign({ stocks: 3, items: true, theme: 'random', cpu: 'normal', size: 'normal', mood: 'balanced' }, store.get('settings', {})),
    level: null, world: null, countdown: 0, slowmo: 0, overT: 0, eliminated: [],
  };
  const fidMap = new Map(), cidMap = new Map();
  const renderer = new Renderer($('#game'));
  const sfx = new Sfx();
  const gamepads = new GamepadInputs();
  const keyboard = new KeyboardInput(onGameKey);

  document.body.classList.add('hosting');
  $('#host').classList.remove('hidden');

  // ---- networking
  const joinUrl = base + '?join=' + code + (local ? '&local=1' : '');
  const net = new HostNet(code, {
    local,
    onMsg: onNetMsg,
    onLeave: (cid) => { const p = cidMap.get(cid); if (p) { p.online = false; p.input.clear(); cidMap.delete(cid); p.offlineAt = performance.now(); } },
    onStatus: (txt, ok) => { $('#netStatus').textContent = txt; $('#netStatus').classList.toggle('ok', !!ok); },
    onCodeTaken: () => { store.set('host', null); location.reload(); },
  });
  net.start();
  qr($('#qr'), joinUrl);
  $('#code').textContent = code;
  $('#joinUrl').textContent = joinUrl.replace(/^https?:\/\//, '');
  $('#appUrl').textContent = (base + 'app').replace(/^https?:\/\//, '');
  $('#joinCorner').textContent = 'Join: ' + code;

  // ---- players
  loadCharacters();
  const freeColor = () => { for (let i = 0; i < COLORS.length; i++) if (!S.players.some(p => p.color === i)) return i; return 0; };
  // a random character nobody else is playing (any character once all 20 are taken)
  function randomChar(p) {
    const used = new Set(S.players.filter(q => q !== p).map(q => q.char));
    if (p && p.char) used.add(p.char);
    let pool = CHAR_IDS.filter(c => !used.has(c));
    if (!pool.length) pool = CHAR_IDS.filter(c => !p || c !== p.char);
    return pool[Math.floor(Math.random() * pool.length)] || CHAR_IDS[0];
  }
  function addPlayer(p) {
    p.fid = S.nextFid++; p.color = freeColor(); p.char = randomChar(p); p.online = true; p.lastSeen = performance.now();
    p.waiting = S.phase !== 'lobby';
    S.players.push(p); fidMap.set(p.fid, p);
    if (!p.waiting) addToWorld(p);
    sfx.play('join');
    buildHud(); updateLobby();
    return p;
  }
  function removePlayer(p) {
    S.players = S.players.filter(q => q !== p);
    fidMap.delete(p.fid);
    if (p.cid) cidMap.delete(p.cid);
    if (S.world) S.world.removeFighter(p.fid);
    buildHud(); updateLobby();
  }
  function addToWorld(p) {
    const slot = S.players.filter(q => !q.waiting).indexOf(p);
    S.world.addFighter(p.fid, p.color, p.name, Math.max(0, slot));
    const f = S.world.get(p.fid); if (f) f.char = p.char;
    if (p.kind === 'bot') p.bot = new Bot(p.fid, S.settings.cpu);
  }
  const leader = () => S.players.find(p => p.kind === 'pad' && p.online) || null;

  function addBot() {
    if (S.players.length >= MAX_PLAYERS) return toast('Room is full (8)');
    const n = S.players.filter(p => p.kind === 'bot').length + 1;
    addPlayer({ kind: 'bot', name: 'CPU ' + n });
  }
  function removeBot() {
    const bots = S.players.filter(p => p.kind === 'bot');
    if (bots.length) removePlayer(bots[bots.length - 1]);
  }

  function onNetMsg(cid, m) {
    if (!m || typeof m !== 'object') return;
    const now = performance.now();
    if (m.t === 'hello') {
      const pid = String(m.pid || '').slice(0, 40);
      if (!pid) return;
      let p = S.players.find(q => q.pid === pid);
      if (!p) {
        if (S.players.length >= MAX_PLAYERS) {
          const bot = [...S.players].reverse().find(q => q.kind === 'bot');
          if (bot) removePlayer(bot); else { net.send(cid, { t: 'full' }); return; }
        }
        p = addPlayer({ kind: 'pad', pid, name: cleanName(m.name), input: new InputState() });
        toast(p.name + ' joined');
      }
      if (p.cid && p.cid !== cid) cidMap.delete(p.cid);
      p.cid = cid; p.online = true; p.lastSeen = now; p.name = cleanName(m.name); p.input.resync = true;
      cidMap.set(cid, p);
      const f = S.world && S.world.get(p.fid); if (f) f.name = p.name;
      net.send(cid, { t: 'welcome', color: p.color, fid: p.fid, char: p.char, charName: charName(p.char) });
      sendStatus(p); buildHud(); updateLobby();
      return;
    }
    const p = cidMap.get(cid);
    if (!p) { if (m.t === 'in') net.send(cid, { t: 'who' }); return; }
    p.lastSeen = now; if (!p.online) { p.online = true; buildHud(); }
    if (m.t === 'in') p.input.fromPad(m);
    else if (m.t === 'cmd') onCommand(p, m.c);
  }

  function onCommand(p, c) {
    const isLeader = leader() === p;
    if (c === 'start' && isLeader) {
      if (S.phase === 'lobby') startMatch();
      else if (S.phase === 'results') nextLevel();
    } else if (c === 'newlevel' && isLeader && S.phase === 'lobby') { newLevel(); enterLobby(); }
    else if (c === 'color' && S.phase === 'lobby') {
      for (let k = 1; k <= COLORS.length; k++) {
        const ci = (p.color + k) % COLORS.length;
        if (!S.players.some(q => q !== p && q.color === ci)) { p.color = ci; break; }
      }
      const f = S.world.get(p.fid); if (f) f.color = p.color;
      net.send(p.cid, { t: 'welcome', color: p.color, fid: p.fid, char: p.char, charName: charName(p.char) });
      buildHud();
    } else if (c === 'char' && S.phase === 'lobby') {
      p.char = randomChar(p);
      const f = S.world.get(p.fid); if (f) f.char = p.char;
      net.send(p.cid, { t: 'welcome', color: p.color, fid: p.fid, char: p.char, charName: charName(p.char) });
      sfx.play('pickup');
      buildHud();
    } else if (c === 'leave') removePlayer(p);
  }

  // ---- keyboard & gamepads join by pressing a button in the lobby
  function onGameKey(codeKey) {
    sfx.unlock();
    if (!S.players.some(p => p.kind === 'kbd') && S.phase === 'lobby' && S.players.length < MAX_PLAYERS && !/^Arrow|Key[WASD]$/.test(codeKey)) {
      addPlayer({ kind: 'kbd', name: 'Keyboard', input: keyboard.state });
      toast('Keyboard player joined');
    }
  }
  addEventListener('keydown', (e) => {
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    sfx.unlock();
    if (e.code === 'Enter') { if (S.phase === 'lobby') startMatch(); else if (S.phase === 'results') nextLevel(); }
    if (e.code === 'KeyN' && S.phase === 'lobby') { newLevel(); enterLobby(); }
    if (e.code === 'KeyB' && S.phase === 'lobby') addBot();
    if (e.code === 'KeyF') toggleFullscreen();
    if (e.code === 'KeyT') tuner.toggle();
    if (e.code === 'KeyM') { sfx.muted = !sfx.muted; toast(sfx.muted ? 'Sound off' : 'Sound on'); }
    if (e.code === 'Escape' && S.phase !== 'lobby') enterLobby();
    if (e.code === 'Tab' && S.phase === 'lobby') { e.preventDefault(); $('#lobby').classList.toggle('mini'); }
  });
  const unlockSound = () => { sfx.unlock(); $('#soundHint').classList.add('hidden'); };
  addEventListener('pointerdown', unlockSound);
  addEventListener('keydown', unlockSound);

  function pollGamepads() {
    const pressed = gamepads.poll();
    for (const idx of pressed) {
      if (S.players.some(p => p.kind === 'gp' && p.gpIndex === idx)) continue;
      if (S.phase !== 'lobby' || S.players.length >= MAX_PLAYERS) continue;
      addPlayer({ kind: 'gp', gpIndex: idx, name: 'Pad ' + (idx + 1), input: gamepads.states.get(idx) });
      toast('Gamepad ' + (idx + 1) + ' joined');
    }
    for (const [idx, st] of gamepads.states) {
      if (st.start && !st.startWas) { if (S.phase === 'lobby') startMatch(); else if (S.phase === 'results') nextLevel(); }
      st.startWas = st.start;
    }
  }

  // ---- levels and phases
  // A typed level code carries its own arena size (no size = Normal); new random levels use the Arena setting.
  // "Random style" picks one of these for each new level (Clean and Chaos only when chosen)
  const RANDOM_MOODS = ['calm', 'balanced', 'wild', 'playground', 'danger'];
  function newLevel(code) {
    const th = S.settings.theme, sz = ARENAS[S.settings.size] ? S.settings.size : 'normal';
    let md = MOODS[S.settings.mood] ? S.settings.mood : S.settings.mood === 'random' ? RANDOM_MOODS[Math.floor(Math.random() * RANDOM_MOODS.length)] : 'balanced';
    const seed = code || ((sz !== 'normal' ? sz + '-' : '') + (md !== 'wild' ? md + '-' : '') + (th === 'random' ? '' : th + '-') + randomSeed());
    S.level = generate(seed);
    if (S.level.size !== S.settings.size) { S.settings.size = S.level.size; saveSettings(); $('#sizeSel').value = S.level.size; }
    $('#levelName').textContent = S.level.name + ' · ' + MOODS[S.level.mood].name + (S.level.size !== 'normal' ? ' · ' + ARENAS[S.level.size].name : '');
    $('#levelCode').textContent = S.level.seed;
  }
  function makeWorld(mode) {
    S.world = new World(S.level, { mode, stocks: S.settings.stocks, items: S.settings.items });
    for (const p of S.players) { if (mode === 'match') p.waiting = false; }
    for (const p of S.players) if (!p.waiting) addToWorld(p);
    for (const p of S.players) if (p.input && p.input.clear && p.kind === 'pad') p.input.resync = true;
  }
  function enterLobby() {
    S.phase = 'lobby'; S.slowmo = 0;
    for (const p of S.players) p.waiting = false;
    makeWorld('warmup');
    $('#lobby').classList.remove('hidden'); $('#results').classList.add('hidden'); hideBanner();
    $('#joinCorner').classList.add('hidden');
    buildHud(); updateLobby(); broadcastStatus();
  }
  function startMatch() {
    sfx.unlock();
    const n = S.players.length;
    if (n < 2) { toast('Need at least 2 fighters. Add a CPU or scan the QR code.'); return; }
    S.eliminated = [];
    makeWorld('match');
    S.world.locked = true;
    S.phase = 'countdown'; S.countdown = 3.2;
    $('#lobby').classList.add('hidden'); $('#results').classList.add('hidden');
    $('#joinCorner').classList.remove('hidden');
    buildHud(); broadcastStatus();
  }
  function nextLevel() { newLevel(); startMatch(); }
  function rematch() { startMatch(); }

  function endMatch() {
    S.phase = 'results';
    const W = S.world;
    const winner = W.winnerId != null ? W.get(W.winnerId) : null;
    const order = [];
    if (winner) order.push(winner);
    for (const id of [...S.eliminated].reverse()) { const f = W.get(id); if (f && f !== winner && !order.includes(f)) order.push(f); }
    for (const f of W.fighters) if (!order.includes(f)) order.push(f);
    $('#winnerTxt').innerHTML = winner ? `<span style="color:${COLORS[winner.color].main}">${esc(winner.name)}</span> wins!` : 'Draw!';
    $('#resRows').innerHTML = order.map((f, i) => `<tr><td>${i + 1}</td><td><span class="dot" style="background:${COLORS[f.color].main}"></span>${esc(f.name)} <span class="cn">${esc(charName(f.char))}</span></td><td>${f.kos}</td><td>${f.falls}</td><td>${f.dmgDealt}%</td></tr>`).join('');
    $('#results').classList.remove('hidden');
    hideBanner();
    broadcastStatus();
  }

  // ---- settings UI
  const themeSel = $('#themeSel');
  themeSel.innerHTML = '<option value="random">Random theme</option>' + THEME_KEYS.map(k => `<option value="${k}">${THEMES[k].name}</option>`).join('');
  themeSel.value = S.settings.theme;
  themeSel.addEventListener('change', () => { S.settings.theme = themeSel.value; saveSettings(); newLevel(); enterLobby(); themeSel.blur(); });
  const sizeSel = $('#sizeSel');
  sizeSel.innerHTML = Object.keys(ARENAS).map(k => `<option value="${k}">Arena: ${ARENAS[k].name}</option>`).join('');
  if (!ARENAS[S.settings.size]) S.settings.size = 'normal';
  sizeSel.value = S.settings.size;
  sizeSel.addEventListener('change', () => { S.settings.size = sizeSel.value; saveSettings(); newLevel(); enterLobby(); sizeSel.blur(); });
  const moodSel = $('#moodSel');
  moodSel.innerHTML = MOOD_KEYS.map(k => `<option value="${k}">Style: ${MOODS[k].name}</option>`).join('') + '<option value="random">Style: Random</option>';
  if (!MOODS[S.settings.mood] && S.settings.mood !== 'random') S.settings.mood = 'balanced';
  moodSel.value = S.settings.mood;
  const moodAbout = () => { $('#moodAbout').textContent = S.settings.mood === 'random' ? 'A different style every level (not Clean or Chaos)' : MOODS[S.settings.mood].about; };
  moodAbout();
  moodSel.addEventListener('change', () => { S.settings.mood = moodSel.value; saveSettings(); moodAbout(); newLevel(); enterLobby(); moodSel.blur(); });
  $('#btnNewLevel').addEventListener('click', () => { newLevel(); enterLobby(); });
  $('#levelCode').addEventListener('click', () => {
    const c = prompt('Level code (e.g. K7F2Q, frost-K7F2Q, calm-K7F2Q or large-chaos-frost-K7F2Q):', S.level.seed);
    if (c && c.trim()) { newLevel(c.trim()); enterLobby(); }
  });
  $('#stockMinus').addEventListener('click', () => { S.settings.stocks = Math.max(1, S.settings.stocks - 1); saveSettings(); updateLobby(); });
  $('#stockPlus').addEventListener('click', () => { S.settings.stocks = Math.min(9, S.settings.stocks + 1); saveSettings(); updateLobby(); });
  $('#itemsOn').checked = S.settings.items;
  $('#itemsOn').addEventListener('change', () => { S.settings.items = $('#itemsOn').checked; S.world.itemsOn = S.settings.items; saveSettings(); });
  const cpuSel = $('#cpuSel');
  cpuSel.innerHTML = Object.keys(BOT_LEVELS).map(k => `<option value="${k}">CPU: ${BOT_LEVELS[k].name}</option>`).join('');
  if (!BOT_LEVELS[S.settings.cpu]) S.settings.cpu = 'normal';
  cpuSel.value = S.settings.cpu;
  cpuSel.addEventListener('change', () => {
    S.settings.cpu = cpuSel.value; saveSettings();
    for (const p of S.players) if (p.bot) p.bot.setLevel(S.settings.cpu);
    buildHud(); cpuSel.blur(); toast('CPU difficulty: ' + BOT_LEVELS[S.settings.cpu].name);
  });
  $('#btnTuning').addEventListener('click', () => { tuner.toggle(); $('#btnTuning').blur(); });
  $('#btnBot').addEventListener('click', addBot);
  $('#btnBotRemove').addEventListener('click', removeBot);
  $('#btnStart').addEventListener('click', startMatch);
  $('#btnFull').addEventListener('click', toggleFullscreen);
  $('#btnNext').addEventListener('click', nextLevel);
  $('#btnRematch').addEventListener('click', rematch);
  $('#btnLobby').addEventListener('click', enterLobby);
  function saveSettings() { store.set('settings', S.settings); }

  function updateLobby() {
    $('#stocks').textContent = S.settings.stocks;
    const humans = S.players.filter(p => p.kind !== 'bot').length, bots = S.players.length - humans;
    $('#playerCount').textContent = `${S.players.length}/${MAX_PLAYERS} fighters` + (bots ? ` (${bots} CPU)` : '');
    $('#btnStart').disabled = S.players.length < 2;
  }

  // ---- HUD (pixel cards with faces, drawn by hud.js)
  const hud = new Hud($('#hud'));
  function buildHud() {
    const l = leader();
    hud.setCards(S.players.filter(p => !p.waiting).map(p => ({
      fid: p.fid, name: p.name, char: p.char, bot: p.kind === 'bot' ? S.settings.cpu : null, leader: l === p, online: p.kind !== 'pad' || p.online,
    })));
  }

  // ---- phone status
  function statusFor(p) {
    const f = S.world && S.world.get(p.fid);
    return {
      t: 'st', phase: S.phase, leader: leader() === p, color: p.color, name: p.name, waiting: !!p.waiting, char: p.char, charName: charName(p.char),
      pct: f ? Math.round(f.pct) : 0, stocks: f ? (S.world.mode === 'match' ? f.stocks : -1) : 0,
      dead: f ? f.dead : false, w: f && f.weapon ? ITEMS[f.weapon.type].name : '', level: S.level ? S.level.name : '',
    };
  }
  function sendStatus(p) { if (p.kind === 'pad' && p.cid && p.online) net.send(p.cid, statusFor(p)); }
  function broadcastStatus() { for (const p of S.players) sendStatus(p); }
  const buzz = (fid, pattern) => { const p = fidMap.get(fid); if (p && p.kind === 'pad' && p.cid) net.send(p.cid, { t: 'buzz', p: pattern }); };

  // ---- events from the world: sound, haptics, text
  const SIMPLE = ['jump', 'djump', 'walljump', 'land', 'dash', 'spring', 'boing', 'pickup', 'shoot', 'throw', 'boom', 'break', 'chip', 'crumble', 'spike', 'tech', 'pogo', 'bump', 'portal', 'flip', 'shock', 'reflect', 'spawn'];
  function onWorldEvent(e) {
    hud.onEvent(e, S.world);
    if (SIMPLE.includes(e.type)) sfx.play(e.type);
    switch (e.type) {
      case 'swing': if (!e.fire) sfx.play(e.heavy ? 'heavy' : 'swing'); break;
      case 'charge': sfx.play('charge'); break;
      case 'hit':
        if (e.melee) renderer.hitFx(e, S.world);
        sfx.play('hit', { strength: e.speed });
        buzz(e.vic, [Math.round(20 + Math.min(90, e.speed / 7))]);
        if (e.att) buzz(e.att, [12]);
        if (e.speed > 420) popText(e.speed > 560 ? 'SMASH!' : 'POW!', e.x, e.y - 10, '#fff3a0', 0.7);
        break;
      case 'tech': popText('TECH!', e.x, e.y - 12, '#bff3ff', 0.7); break;
      case 'pickup': buzz(e.id, [10]); break;
      case 'ko': {
        sfx.play(e.cause === 'lava' ? 'lava' : 'ko');
        renderer.flash();
        buzz(e.id, [120, 60, 160]);
        const f = S.world.get(e.id), k = e.by != null ? S.world.get(e.by) : null;
        popText(e.cause === 'lava' ? 'BURNT!' : 'KO!', e.x, e.y - 12, f ? COLORS[f.color].light : '#fff', 1.2, true);
        if (k) buzz(k.id, [30, 40, 30]);
        if (S.world.mode === 'match' && e.stocks <= 0) { S.eliminated.push(e.id); if (f) toast(f.name + ' is out!'); }
        break;
      }
      case 'game':
        sfx.play('game'); S.phase = 'over'; S.overT = 2.4; S.slowmo = 1.4;
        showBanner('GAME!');
        break;
    }
  }

  // floating text over the game (game pixel coordinates)
  function popText(txt, x, y, color, life = 1, big = false) {
    const el = document.createElement('div');
    el.className = 'pop' + (big ? ' big' : '');
    el.textContent = txt;
    el.style.left = (x / renderer.width * 100) + '%'; el.style.top = (y / renderer.height * 100) + '%'; el.style.color = color;
    el.style.animationDuration = life + 's';
    $('#stage').appendChild(el);
    setTimeout(() => el.remove(), life * 1000);
  }
  function showBanner(t) { const b = $('#banner'); b.textContent = t; b.classList.remove('hidden'); b.classList.remove('anim'); void b.offsetWidth; b.classList.add('anim'); }
  function hideBanner() { $('#banner').classList.add('hidden'); }

  // ---- main loop
  let last = performance.now(), acc = 0, hudT = 0, stT = 0, chkT = 0, lastCount = -1;
  const getInput = (fid) => {
    const p = fidMap.get(fid);
    if (!p) return null;
    if (p.kind === 'bot') return p.bot ? p.bot.input(S.world, STEP) : null;
    return p.input.sample();
  };
  let paused = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!paused) advance(dt);
  }
  function advance(dt) {
    const realDt = dt;
    pollGamepads();
    if (S.phase === 'countdown') {
      const before = Math.ceil(S.countdown);
      S.countdown -= dt;
      const n = Math.ceil(S.countdown);
      if (n !== before && n > 0 && n <= 3) { showBanner(String(n)); sfx.play('beep'); }
      if (S.countdown <= 0) { S.phase = 'match'; S.world.locked = false; showBanner('FIGHT!'); sfx.play('go'); setTimeout(() => { if (S.phase === 'match') hideBanner(); }, 800); broadcastStatus(); }
    }
    if (S.slowmo > 0) { S.slowmo -= dt; dt *= 0.3; }
    dt *= PHYS.gameSpeed;
    if (S.phase === 'over') { S.overT -= realDt; if (S.overT <= 0) endMatch(); }
    if (S.phase !== 'results') {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 5) { S.world.step(getInput); acc -= STEP; steps++; for (const e of S.world.events) onWorldEvent(e); S.world.events.length = 0; }
      if (steps >= 5) acc = 0;
    }
    renderer.draw(S.world, realDt);
    if (renderer.width !== layoutW) layout();     // arena size changed
    hud.draw(renderer.ctx, S.world, realDt);
    stT -= realDt; if (stT <= 0) { stT = 0.25; broadcastStatus(); }
    chkT -= realDt; if (chkT <= 0) { chkT = 1; checkPlayers(); }
  }
  function checkPlayers() {
    const now = performance.now();
    let changed = false;
    for (const p of [...S.players]) {
      if (p.kind !== 'pad') continue;
      if (p.online && now - p.lastSeen > 6000) { p.online = false; p.input.clear(); p.offlineAt = now; changed = true; }
      if (!p.online && S.phase === 'lobby' && now - (p.offlineAt || now) > 30000) { removePlayer(p); toast(p.name + ' left'); changed = true; }
    }
    if (changed) buildHud();
    const l = leader();
    const count = S.players.length + ':' + (l ? l.fid : 0);
    if (count !== lastCount) { lastCount = count; buildHud(); updateLobby(); }
  }

  // ---- layout: fit a 16:9 stage, 1 game pixel = --px
  const tuner = initTuner({ renderer, toast, onToggle: () => layout() });
  // The stage is always 16:9. --px is the UI unit (the same in every arena); --gpx is one game pixel,
  // which is smaller in bigger arenas (used by the HUD names, which sit on the canvas HUD).
  let layoutW = 0;
  function layout() {
    const tw = tuner.width();
    $('#host').style.paddingRight = tw + 'px';
    const s = Math.min((innerWidth - tw) / 480, innerHeight / 270);
    const stage = $('#stage');
    stage.style.width = Math.floor(480 * s) + 'px'; stage.style.height = Math.floor(270 * s) + 'px';
    stage.style.setProperty('--px', s + 'px');
    layoutW = renderer.width;
    stage.style.setProperty('--gpx', (s * 480 / layoutW) + 'px');
  }
  addEventListener('resize', layout); layout();

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }
  try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {}
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {} });

  // ---- go
  newLevel(new URLSearchParams(location.search).get('level') || undefined);
  enterLobby();
  if (new URLSearchParams(location.search).has('bots')) { const n = +new URLSearchParams(location.search).get('bots') || 3; for (let i = 0; i < n; i++) addBot(); }
  requestAnimationFrame(frame);

  // exposed for testing and the future editor
  window.BB = { S, renderer, startMatch, newLevel, enterLobby, addBot, sfx, tuner, tick: (dt) => advance(dt), pause: (v) => { paused = v; } };
}

// ---- helpers
let toastT;
export function toast(msg) {
  const t = document.querySelector('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3000);
}
function qr(el, text) {
  if (typeof qrcode === 'undefined') { el.textContent = text; return; }
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
