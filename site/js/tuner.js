// Tuning panel on the big screen: sliders for game feel, presets you can save, share and load.
// Press T (or the Tuning button in the lobby) to open it. Changes apply instantly, even mid-match.
//
// Site-wide settings: the website can ship a settings.json (next to index.html) with presets and a default.
// Every big screen that opens the site starts with that default. Use "Download for website" to make the file,
// put it in the site/ folder of the repo and push. When the file's default changes, every screen switches to it,
// even ones that had their own tweaks.

import {
  TUNING, TUNING_GROUPS, DEFAULTS, BUILTIN_PRESETS, currentValues, setValue, applyValues,
  diffFromDefault, jumpInfo,
} from './game/tuning.js';

const store = {
  get(k, d) { try { const v = localStorage.getItem('bb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bb.' + k, JSON.stringify(v)); } catch {} },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const decimals = (step) => (String(step).split('.')[1] || '').length;
const fmt = (v, step) => (+v).toFixed(decimals(step));
const cleanVals = (o) => {   // keep only known settings with numeric values
  const out = {};
  if (o && typeof o === 'object') for (const d of TUNING) if (Number.isFinite(+o[d.key]) && o[d.key] !== null && o[d.key] !== '') out[d.key] = +o[d.key];
  return out;
};

export function initTuner({ renderer, onToggle, toast }) {
  const root = document.querySelector('#tuner');
  let userPresets = store.get('presets', {});
  let site = { def: null, presets: {}, hash: '' };   // from settings.json, once loaded
  let presetName = 'Original';

  // restore this computer's last settings straight away (the site file may change them when it arrives)
  const saved = store.get('tuning', null);
  if (saved && saved.values) { applyValues(saved.values); presetName = saved.name === 'Default' ? 'Original' : (saved.name || 'Original'); }
  renderer.debug = Object.assign({ hitboxes: false }, store.get('debug', {}));

  const findPreset = (name) => site.presets[name] || BUILTIN_PRESETS[name] || userPresets[name];
  const presetVals = (name) => Object.assign({}, DEFAULTS, findPreset(name) || {});
  const homeName = () => (site.def && site.presets[site.def] ? site.def : 'Original');   // what "Reset all" goes back to
  const baseVals = () => presetVals(homeName());

  // ---------- build
  const groupsHtml = TUNING_GROUPS.map((g, gi) => `
    <details ${gi < 2 ? 'open' : ''}><summary>${g}</summary>
      ${g === 'Jumping' ? '<div class="tn-info" id="tnInfo"></div>' : ''}
      ${TUNING.filter(d => d.group === g).map(d => `
        <div class="tn-row" data-key="${d.key}">
          <div class="tn-top">
            <span class="tn-label">${esc(d.label)}</span>
            <input class="tn-num" type="number" min="${d.min}" max="${d.max}" step="${d.step}">
            <span class="tn-unit">${esc(d.unit)}</span>
            <button class="tn-reset" title="Back to the default">↺</button>
          </div>
          <input class="tn-slider" type="range" min="${d.min}" max="${d.max}" step="${d.step}">
          ${d.help ? `<div class="tn-help">${esc(d.help)}</div>` : ''}
        </div>`).join('')}
    </details>`).join('');

  root.innerHTML = `
    <div class="tn-head">
      <b>Tuning</b><span class="tn-name" id="tnName"></span>
      <button class="tn-x" id="tnClose" title="Close (T)">✕</button>
    </div>
    <div class="tn-site" id="tnSite"></div>
    <div class="tn-presets">
      <select id="tnSel"></select>
      <button data-act="load">Load</button>
      <button data-act="save">Save as…</button>
      <button data-act="delete">Delete</button>
    </div>
    <div class="tn-presets">
      <button data-act="reset">Reset all</button>
      <button data-act="export">Copy settings</button>
      <button data-act="import">Paste settings</button>
    </div>
    <div class="tn-presets">
      <button data-act="site" class="tn-sitebtn">Download for website</button>
    </div>
    <div class="tn-share hidden" id="tnShare">
      <textarea id="tnText" spellcheck="false" placeholder="Paste settings here"></textarea>
      <div><button id="tnApplyText">Use these</button><button id="tnCloseText">Close</button></div>
    </div>
    <label class="tn-check"><input type="checkbox" id="tnHit"> Show hitboxes</label>
    <div class="tn-note">Changes apply straight away and are kept on this computer. To make them the default for every screen that opens the site, use <b>Download for website</b>. Random levels are built for jumps of about 4.5 + 3.5 tiles, so much lower jumps can leave platforms out of reach.</div>
    ${groupsHtml}`;

  const $ = (s) => root.querySelector(s);
  const rows = new Map();
  for (const el of root.querySelectorAll('.tn-row')) {
    const d = TUNING.find(x => x.key === el.dataset.key);
    rows.set(d.key, { d, el, num: el.querySelector('.tn-num'), slider: el.querySelector('.tn-slider') });
  }

  // ---------- refresh
  function refreshRow(r, base) {
    const v = r.d.get();
    r.num.value = fmt(v, r.d.step);
    r.slider.value = v;
    r.el.classList.toggle('changed', Math.abs(v - (base || baseVals())[r.d.key]) >= r.d.step / 2);
  }
  function refreshAll() {
    const base = baseVals();
    for (const r of rows.values()) refreshRow(r, base);
    refreshMeta();
  }
  function refreshMeta() {
    const j = jumpInfo();
    const info = $('#tnInfo');
    if (info) {
      const warn = j.single < 4.2 || j.double < 7.4;
      info.innerHTML = `Full jump ≈ <b>${j.single.toFixed(1)}</b> tiles · with double jump ≈ <b>${j.double.toFixed(1)}</b> · up and down ≈ <b>${j.air.toFixed(2)} s</b>` +
        (warn ? '<br><span class="tn-warn">Lower than the levels are built for</span>' : '');
    }
    const known = !!findPreset(presetName);
    const cur = currentValues(), base = presetVals(presetName);
    const modified = known && TUNING.some(d => Math.abs(cur[d.key] - base[d.key]) >= d.step / 2);
    $('#tnName').innerHTML = esc(presetName) + (modified ? ' <i>modified</i>' : '');
    $('#tnHit').checked = !!renderer.debug.hitboxes;
    $('#tnSite').innerHTML = site.def
      ? `Website default: <b>${esc(site.def)}</b>`
      : 'This website has no settings file yet, so screens start with <b>Original</b>.';
  }
  function refreshSelect(selected) {
    const sel = $('#tnSel');
    const opt = (n) => `<option value="${esc(n)}">${esc(n)}${n === site.def ? ' ★' : ''}</option>`;
    const sp = Object.keys(site.presets), user = Object.keys(userPresets).filter(n => !site.presets[n] && !BUILTIN_PRESETS[n]).sort();
    sel.innerHTML =
      (sp.length ? `<optgroup label="This website">${sp.map(opt).join('')}</optgroup>` : '') +
      `<optgroup label="Built-in">${Object.keys(BUILTIN_PRESETS).map(opt).join('')}</optgroup>` +
      (user.length ? `<optgroup label="Saved on this computer">${user.map(opt).join('')}</optgroup>` : '');
    sel.value = selected && findPreset(selected) ? selected : homeName();
  }

  let saveT;
  function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store.set('tuning', { name: presetName, values: diffFromDefault(currentValues()), siteHash: site.hash }), 250);
  }

  // ---------- the website's settings.json
  fetch('settings.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
    .then(file => {
      if (!file || typeof file !== 'object') return;
      const presets = {};
      for (const [n, v] of Object.entries(file.presets || {})) presets[String(n).slice(0, 30)] = cleanVals(v);
      const def = typeof file.default === 'string' && (presets[file.default] || BUILTIN_PRESETS[file.default]) ? file.default : null;
      site = { def, presets, hash: JSON.stringify([def, def ? (presets[def] || BUILTIN_PRESETS[def]) : null]) };
      // A screen that never tuned, or tuned before the website's default last changed, follows the website.
      const mine = store.get('tuning', null);
      if (def && (!mine || mine.siteHash !== site.hash)) {
        applyValues(presetVals(def)); presetName = def;
        if (mine && mine.values && Object.keys(mine.values).length) toast('Using the website\'s game settings: ' + def);
        persist();
      }
      refreshSelect(presetName); refreshAll();
    });

  // ---------- events
  for (const r of rows.values()) {
    r.slider.addEventListener('input', () => { setValue(r.d.key, +r.slider.value); refreshRow(r); refreshMeta(); persist(); });
    r.slider.addEventListener('change', () => r.slider.blur());   // give the keyboard back to the game
    r.num.addEventListener('change', () => { setValue(r.d.key, +r.num.value); refreshRow(r); refreshMeta(); persist(); r.num.blur(); });
    r.el.querySelector('.tn-reset').addEventListener('click', () => { setValue(r.d.key, baseVals()[r.d.key]); refreshAll(); persist(); });
  }
  $('#tnHit').addEventListener('change', () => { renderer.debug.hitboxes = $('#tnHit').checked; store.set('debug', renderer.debug); $('#tnHit').blur(); });
  $('#tnClose').addEventListener('click', () => toggle(false));

  root.addEventListener('click', (e) => {
    const act = e.target && e.target.dataset && e.target.dataset.act;
    if (!act) return;
    const sel = $('#tnSel').value;
    if (act === 'load') {
      applyValues(presetVals(sel)); presetName = sel;
      refreshAll(); persist(); toast('Loaded "' + sel + '"');
    } else if (act === 'save') {
      const name = (prompt('Name for this preset:', findPreset(presetName) && !userPresets[presetName] ? '' : presetName.replace(/ \(not saved\)$/, '')) || '').trim().slice(0, 30);
      if (!name) return;
      if (BUILTIN_PRESETS[name] || site.presets[name]) { toast('That name is already used by a built-in or website preset'); return; }
      userPresets[name] = diffFromDefault(currentValues());
      store.set('presets', userPresets);
      presetName = name; refreshSelect(name); refreshMeta(); persist(); toast('Saved "' + name + '"');
    } else if (act === 'delete') {
      if (!userPresets[sel] || site.presets[sel] || BUILTIN_PRESETS[sel]) { toast('Only presets saved on this computer can be deleted here'); return; }
      if (!confirm('Delete the preset "' + sel + '"?')) return;
      delete userPresets[sel]; store.set('presets', userPresets);
      if (presetName === sel) presetName = homeName();
      refreshSelect(presetName); refreshMeta(); persist();
    } else if (act === 'reset') {
      applyValues(baseVals()); presetName = homeName();
      refreshSelect(presetName); refreshAll(); persist(); toast('Back to ' + presetName);
    } else if (act === 'export') {
      const text = JSON.stringify({ name: presetName, values: diffFromDefault(currentValues()) });
      $('#tnShare').classList.remove('hidden'); $('#tnText').value = text; $('#tnText').select();
      try { navigator.clipboard.writeText(text).then(() => toast('Settings copied'), () => {}); } catch {}
    } else if (act === 'import') {
      $('#tnShare').classList.remove('hidden'); $('#tnText').value = ''; $('#tnText').focus();
    } else if (act === 'site') {
      downloadForWebsite();
    }
  });
  $('#tnApplyText').addEventListener('click', () => {
    try {
      const o = JSON.parse($('#tnText').value);
      const vals = o && o.values ? o.values : o;
      if (!vals || typeof vals !== 'object') throw new Error();
      applyValues(cleanVals(vals));
      presetName = (o.name ? String(o.name).slice(0, 30) : 'Pasted');
      if (!findPreset(presetName)) presetName += ' (not saved)';
      refreshAll(); persist(); $('#tnShare').classList.add('hidden'); toast('Settings applied');
    } catch { toast('That text isn\'t a Brawlbox settings code'); }
  });
  $('#tnCloseText').addEventListener('click', () => $('#tnShare').classList.add('hidden'));

  // The file for the website: the current settings become its default, and every preset you can see
  // (the website's and the ones saved on this computer) goes in too, so every screen gets them.
  function downloadForWebsite() {
    const suggested = presetName.replace(/ \(not saved\)$/, '');
    const name = (prompt('Name for the website\'s default settings (everyone will start with these):', suggested === 'Original' ? 'House rules' : suggested) || '').trim().slice(0, 30);
    if (!name) return;
    if (BUILTIN_PRESETS[name]) {   // a built-in name means "use that built-in as it is", so the sliders must match it
      const cur = currentValues(), bi = presetVals(name);
      if (TUNING.some(d => Math.abs(cur[d.key] - bi[d.key]) >= d.step / 2)) { toast('"' + name + '" is a built-in preset: pick another name for your changes'); return; }
    }
    const presets = Object.assign({}, site.presets);
    for (const [n, v] of Object.entries(userPresets)) if (!BUILTIN_PRESETS[n]) presets[n] = v;
    if (!BUILTIN_PRESETS[name]) presets[name] = diffFromDefault(currentValues());
    const file = { default: name, presets };
    const blob = new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'settings.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('settings.json downloaded: put it in the site folder of your repo and push');
  }

  // ---------- open / close
  let open = false;
  function toggle(force) {
    open = force === undefined ? !open : !!force;
    root.classList.toggle('hidden', !open);
    document.querySelector('#host').classList.toggle('tuning', open);
    if (open) refreshAll();
    onToggle && onToggle(open);
  }

  refreshSelect(presetName);
  refreshAll();
  return { toggle, isOpen: () => open, width: () => (open ? Math.min(360, Math.round(innerWidth * 0.42)) : 0) };
}
