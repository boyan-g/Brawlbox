// Tuning panel on the big screen: sliders for game feel, presets you can save, share and load.
// Press T (or the Tuning button in the lobby) to open it. Changes apply instantly, even mid-match.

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

export function initTuner({ renderer, onToggle, toast }) {
  const root = document.querySelector('#tuner');
  let userPresets = store.get('presets', {});
  let presetName = 'Default';

  // restore the last session's settings
  const saved = store.get('tuning', null);
  if (saved && saved.values) { applyValues(saved.values); presetName = saved.name || 'Default'; }
  renderer.debug = Object.assign({ hitboxes: false }, store.get('debug', {}));

  const presetVals = (name) => {
    const p = BUILTIN_PRESETS[name] || userPresets[name];
    return Object.assign({}, DEFAULTS, p || {});
  };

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
            <button class="tn-reset" title="Back to default">↺</button>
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
    <div class="tn-share hidden" id="tnShare">
      <textarea id="tnText" spellcheck="false" placeholder="Paste settings here"></textarea>
      <div><button id="tnApplyText">Use these</button><button id="tnCloseText">Close</button></div>
    </div>
    <label class="tn-check"><input type="checkbox" id="tnHit"> Show hitboxes</label>
    <div class="tn-note">Changes apply straight away and are kept on this computer. Random levels are built for jumps of about 4.5 + 3.5 tiles, so much lower jumps can leave platforms out of reach.</div>
    ${groupsHtml}`;

  const $ = (s) => root.querySelector(s);
  const rows = new Map();
  for (const el of root.querySelectorAll('.tn-row')) {
    const d = TUNING.find(x => x.key === el.dataset.key);
    rows.set(d.key, { d, el, num: el.querySelector('.tn-num'), slider: el.querySelector('.tn-slider') });
  }

  // ---------- refresh
  function refreshRow(r) {
    const v = r.d.get();
    r.num.value = fmt(v, r.d.step);
    r.slider.value = v;
    r.el.classList.toggle('changed', Math.abs(v - DEFAULTS[r.d.key]) >= r.d.step / 2);
  }
  function refreshAll() {
    for (const r of rows.values()) refreshRow(r);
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
    const known = !!(BUILTIN_PRESETS[presetName] || userPresets[presetName]);
    const cur = currentValues(), base = presetVals(presetName);
    const modified = known && TUNING.some(d => Math.abs(cur[d.key] - base[d.key]) >= d.step / 2);
    $('#tnName').innerHTML = esc(presetName) + (modified ? ' <i>modified</i>' : '');
    $('#tnHit').checked = !!renderer.debug.hitboxes;
  }
  function refreshSelect(selected) {
    const sel = $('#tnSel');
    const user = Object.keys(userPresets).sort();
    sel.innerHTML = `<optgroup label="Built-in">${Object.keys(BUILTIN_PRESETS).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>` +
      (user.length ? `<optgroup label="Saved">${user.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>` : '');
    sel.value = selected && (BUILTIN_PRESETS[selected] || userPresets[selected]) ? selected : 'Default';
  }

  let saveT;
  function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store.set('tuning', { name: presetName, values: diffFromDefault(currentValues()) }), 250);
  }

  // ---------- events
  for (const r of rows.values()) {
    r.slider.addEventListener('input', () => { setValue(r.d.key, +r.slider.value); refreshRow(r); refreshMeta(); persist(); });
    r.slider.addEventListener('change', () => r.slider.blur());   // give the keyboard back to the game
    r.num.addEventListener('change', () => { setValue(r.d.key, +r.num.value); refreshRow(r); refreshMeta(); persist(); r.num.blur(); });
    r.el.querySelector('.tn-reset').addEventListener('click', () => { setValue(r.d.key, DEFAULTS[r.d.key]); refreshAll(); persist(); });
  }
  $('#tnHit').addEventListener('change', () => { renderer.debug.hitboxes = $('#tnHit').checked; store.set('debug', renderer.debug); $('#tnHit').blur(); });
  $('#tnClose').addEventListener('click', () => toggle(false));

  root.querySelector('.tn-presets').parentElement.addEventListener('click', (e) => {
    const act = e.target && e.target.dataset && e.target.dataset.act;
    if (!act) return;
    const sel = $('#tnSel').value;
    if (act === 'load') {
      applyValues(presetVals(sel)); presetName = sel;
      refreshAll(); persist(); toast('Loaded "' + sel + '"');
    } else if (act === 'save') {
      const name = (prompt('Name for this preset:', BUILTIN_PRESETS[presetName] ? '' : presetName) || '').trim().slice(0, 30);
      if (!name) return;
      if (BUILTIN_PRESETS[name]) { toast('That name is taken by a built-in preset'); return; }
      userPresets[name] = diffFromDefault(currentValues());
      store.set('presets', userPresets);
      presetName = name; refreshSelect(name); refreshMeta(); persist(); toast('Saved "' + name + '"');
    } else if (act === 'delete') {
      if (!userPresets[sel]) { toast('Built-in presets can\'t be deleted'); return; }
      if (!confirm('Delete the preset "' + sel + '"?')) return;
      delete userPresets[sel]; store.set('presets', userPresets);
      if (presetName === sel) presetName = 'Default';
      refreshSelect(presetName); refreshMeta(); persist();
    } else if (act === 'reset') {
      applyValues({}); presetName = 'Default';
      refreshSelect('Default'); refreshAll(); persist(); toast('Back to default settings');
    } else if (act === 'export') {
      const text = JSON.stringify({ name: presetName, values: diffFromDefault(currentValues()) });
      $('#tnShare').classList.remove('hidden'); $('#tnText').value = text; $('#tnText').select();
      try { navigator.clipboard.writeText(text).then(() => toast('Settings copied'), () => {}); } catch {}
    } else if (act === 'import') {
      $('#tnShare').classList.remove('hidden'); $('#tnText').value = ''; $('#tnText').focus();
    }
  });
  $('#tnApplyText').addEventListener('click', () => {
    try {
      const o = JSON.parse($('#tnText').value);
      const vals = o && o.values ? o.values : o;
      if (!vals || typeof vals !== 'object') throw new Error();
      applyValues(vals);
      presetName = (o.name ? String(o.name).slice(0, 30) : 'Pasted');
      if (!BUILTIN_PRESETS[presetName] && !userPresets[presetName]) presetName += ' (not saved)';
      refreshAll(); persist(); $('#tnShare').classList.add('hidden'); toast('Settings applied');
    } catch { toast('That text isn\'t a Brawlbox settings code'); }
  });
  $('#tnCloseText').addEventListener('click', () => $('#tnShare').classList.add('hidden'));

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
