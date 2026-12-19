// Entry point: decides whether this device is the big screen, a controller, or the home page.
//   ?host            -> big screen (lobby with QR code)
//   ?join=ABCD       -> phone controller for room ABCD
//   ?local=1         -> test mode: phones/tabs on the same browser connect without internet
//   ?host&bots=3     -> start with 3 CPU fighters (handy for testing)

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const BASE = location.origin + location.pathname.replace(/index\.html$/, '');
const local = params.has('local');
const APP = window.BrawlApp || null;

const join = (params.get('join') || '').toUpperCase().replace(/[^A-Z]/g, '');

if (join.length === 4) {
  import('./pad.js').then(m => m.startPad({ code: join, local }));
} else if (params.has('host') || params.has('tv')) {
  import('./host.js').then(m => m.startHost({ local, base: BASE }));
} else {
  showHome();
}

function showHome() {
  $('#home').classList.remove('hidden');
  const go = (code) => { location.href = BASE + '?join=' + code + (local ? '&local=1' : ''); };
  $('#joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const c = $('#joinCode').value.toUpperCase().replace(/[^A-Z]/g, '');
    if (c.length === 4) go(c); else $('#joinCode').focus();
  });
  if (local) $('#btnHost').href = '?host&local=1';
  if (APP) {
    // Inside the Android controller app: scanning is the main action, hosting makes no sense on a phone
    $('#btnScan').classList.remove('hidden');
    $('#btnHost').classList.add('hidden');
    $('#btnScan').addEventListener('click', () => { try { APP.scan(); } catch {} });
  } else if (/Android/i.test(navigator.userAgent)) {
    $('#homeApk').classList.remove('hidden');
  }
}

// Called by the Android app after scanning a QR code
window.__bbScanned = (text) => {
  const m = String(text || '').match(/[?&]join=([A-Za-z]{4})/) || String(text || '').trim().match(/^([A-Za-z]{4})$/);
  if (m) location.href = BASE + '?join=' + m[1].toUpperCase() + (local ? '&local=1' : '');
  else alert("That QR code isn't a Brawlbox room.");
};

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
