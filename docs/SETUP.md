# Setting up Brawlbox

Hosting the website, building the Android controller app, and testing locally. Back to the [README](../README.md).

```
site/        the game (Cloudflare serves this folder as-is, no build step)
android/     the Android controller app, a small shell around the website
.github/     builds the app on GitHub for free and publishes it at a fixed link
tools/       test tools: headless matches, level printer, icon generator
docs/        these notes
```

It's the same setup as HaveYouSeenThis.

---

## 1. Put the code on GitHub

Create a **public** repository called `Brawlbox` (public so phones can download the app from a plain link)
and upload everything in this folder, including the hidden `.github` folder and `site/.well-known`.

If you name it something else, change the repository name in `site/_redirects`.

## 2. Host the website on Cloudflare

Cloudflare dashboard ▸ **Workers & Pages** ▸ **Create application** ▸ **Pages** ▸ **Connect to Git** ▸ pick the repo.

- Project name: `brawlbox`
- Framework preset: *None*
- Build command: *(leave empty)*
- Build output directory: `site`

Your address will be like `https://brawlbox.georgievdgtl.workers.dev` (HaveYouSeenThis is on
`haveyouseenthis.georgievdgtl.workers.dev`). Every push to `main` redeploys the site.

`site/_redirects` adds the short download link `…/app`, which points at the latest controller APK on GitHub.

## 3. Build the Android controller app

1. The app opens the address in `bbSiteUrl` in `android/gradle.properties` (currently
   `https://brawlbox.georgievdgtl.workers.dev/`). If your site ended up at another address, change it there,
   or set a repository variable `BB_SITE_URL` under **Settings ▸ Secrets and variables ▸ Actions ▸ Variables**.
2. **Actions ▸ Build Android controller ▸ Run workflow.** It takes about 5 minutes.
3. The APK appears under **Releases ▸ latest**, always at the same link:
   `https://github.com/boyan-g/Brawlbox/releases/download/latest/Brawlbox-Controller.apk`

The workflow runs again by itself whenever something in `android/` changes. Because the app is just a shell,
changes to the game in `site/` reach the app right away, with no reinstall.

The app is signed with the same public debug key as HaveYouSeenThis (`android/debug.keystore`). That's
fine for friends; get a proper key before a Play Store release.

### Scanning with the normal camera opens the app

`site/.well-known/assetlinks.json` tells Android that links to your site belong to the controller app.
After the app is installed, scanning the TV's QR code with the camera opens the app directly instead of Chrome.
Check that `https://<your site>/.well-known/assetlinks.json` loads in a browser. If it doesn't, everything still
works, scans just open in Chrome, and the app's own **Scan the QR code** button works either way.
If you ever sign the app with a different key, put that key's SHA-256 fingerprint in the file:
`keytool -list -v -keystore your.keystore`.

## 4. Play

1. On the TV or laptop, open your site and press **Host a game on this screen**
   (or go straight to `https://<your site>/?host`). Press **F** or the Fullscreen button.
2. Everyone scans the QR code. They type a name and they're in the warm-up arena.
3. Add CPU fighters with **+ CPU** if you want more fighters.
4. Press **Start match** (or Enter, or **▶ Start** on the first phone that joined).

Click or press a key on the big screen once to turn the sound on (browsers block sound until you interact).

Big-screen keys: **Enter** start / next level · **N** new level · **B** add CPU · **T** tuning panel ·
**Tab** hide the lobby panels · **F** fullscreen · **M** sound on/off · **Esc** back to the lobby.

CPU difficulty (Easy / Normal / Hard) is the drop-down next to **+ CPU**. Arena size (Normal / Large / Huge)
is the drop-down next to the theme. On a 1080p screen Normal is drawn 4× and Large 3×, so Large looks the
sharpest of the bigger sizes; Huge is best on a big TV.

### Tuning panel

Press **T** to open it. Every slider changes the game straight away, even mid-match, and your settings are
remembered on that computer. The **↺** next to a setting puts it back to default.
- **Save as…** keeps the current settings as a named preset. **Load** brings one back. **Delete** removes it.
- **Copy settings** gives you a short text code of everything you changed. Paste it into **Paste settings**
  on another computer, or send it to me and I can make it the new default.
- **Show hitboxes** draws fighter bodies (green, blue while invincible), attack boxes (red), projectiles and items.

### Settings for everyone

The panel only changes the computer it's on. To make your settings the starting point for every screen that
opens the website:

1. Press **T**, load or tweak the settings you want.
2. Press **Download for website** and give them a name (for example *House rules*). Your browser downloads
   `settings.json`. It holds those settings as the website's default, plus your other saved presets.
3. Put `settings.json` in the `site` folder of the repo (next to `index.html`), then commit and push.
   Cloudflare redeploys and from then on every big screen starts with those settings.

Only the big screen matters: phones are just controllers, so they need nothing. A screen that has never been
tuned uses the website's default. A screen that has its own tweaks keeps them, until you push a new default:
then every screen switches to the new one. **Reset all** goes back to the website's default, and the
website's presets show up in the list under *This website* (the default has a ★). To go back to the original
settings for everyone, delete `site/settings.json` and push, or download with the name *Original*.

Address options: `?host&bots=3` starts with 3 CPU fighters, `?host&level=frost-K7F2Q` loads a level by code
(`?host&level=large-frost-K7F2Q` for a Large one, `?host&level=calm-K7F2Q` for a level style).

### Characters

Players get a random character when they join; **⋯ → Random character** on the phone picks another one while
you're in the lobby. The characters are drawn from `site/sprites/characters/rigs.json`. To change one, edit
`tools/sprites/chars.py` and run `python3 tools/sprites/build.py` (needs Pillow), then push.

## 5. Test on your own computer

You need any static file server. From this folder:

```
cd site
python3 -m http.server 8000
```

- Big screen: `http://localhost:8000/?host&local=1&bots=3`
- Controller in another tab of the **same browser**: `http://localhost:8000/?join=CODE&local=1`
  (use the code shown on the big screen; use your browser's phone emulation for touch)

`local=1` connects the tabs through the browser itself, so it works offline. Without it, phones connect
through the internet with PeerJS, the same as the live site. To try it with real phones on your home Wi-Fi,
open `http://<your computer's IP>:8000/?host` on the computer and scan the QR code.

Headless checks (Node 22 or newer):

```
node tools/sim.mjs 20 4        # 20 CPU-only matches with 4 fighters: crashes, stuck fighters, how KOs happen
node tools/sim.mjs 30 4 easy   # same with Easy CPUs (easy | normal | hard)
node tools/sim.mjs 60 3 mix    # Easy vs Normal vs Hard: how many matches each level wins
node tools/sim.mjs 12 6 normal large   # 6 Normal CPUs in Large arenas (normal | large | huge)
node tools/sim.mjs 10 4 normal normal danger   # on one level style (clean | calm | balanced | chaos | playground | danger)
BB_TUNE='{"atkSize":1.5}' node tools/sim.mjs 12 4   # same with tuning values changed (PHYS names, not %)
node tools/print-level.mjs large-K7F2Q # print a Large level
node tools/print-level.mjs K7F2Q frost-AB12    # print levels as text
python3 tools/make_icons.py    # rebuild the app and site icons
```

## How the connection works

Phones and the big screen talk directly over WebRTC. The free public PeerJS server only introduces them,
then it's peer to peer, so there's no game server to run or pay for. The phone sends its stick and buttons
(a press is never lost even if a packet is); the screen sends back damage %, lives and vibration.

To run your own introduction server instead of the public one, run `npx peerjs --port 9000` somewhere and add
this line before the other scripts in `site/index.html`:

```html
<script>window.BB_PEER = { host: 'your-peer-server.example', port: 443, secure: true };</script>
```
