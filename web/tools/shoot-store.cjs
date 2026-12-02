// Takes the Google Play phone screenshots (1080 x 1920, 9:16) from the app's web build.
// 1. Start an OFFLINE copy of the app, so no guest accounts are made on the live server:
//      PowerShell:  $env:EXPO_PUBLIC_SUPABASE_URL='http://127.0.0.1:9'; npx expo start --web --port 8090
// 2. Run: node web/tools/shoot-store.cjs     (writes store/screenshots/*.png)
// Each shot loads a prepared free-player save and taps through to its screen (like shoot.cjs).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const APP = process.env.APP_URL || 'http://localhost:8090';
const OUT = path.join(__dirname, '..', '..', 'store', 'screenshots');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const PORT = 9334;
const W = 450;
const H = 800;
const SCALE = 2.4; // 1080 x 1920

const today = new Date().toISOString().slice(0, 10);

/** A free player a little way in: 3 by 3 finished, 4 by 4 open, a few trophies. */
function save() {
  return {
    best: {},
    tierStars: { 3: 50, 4: 23, 5: 0 },
    tierPalette: { 3: 3, 4: 2, 5: 0 },
    levelScheme: {},
    survivalBest: { grow: { rounds: 9, ms: 141000 }, classic: { rounds: 14, ms: 168000 }, league: { rounds: 0, ms: 0 }, cup: { rounds: 0, ms: 0 }, cupFinal: { rounds: 0, ms: 0 } },
    starWallet: 73,
    crowns: 12,
    shields: 0,
    owned: { woods: ['birch'], animations: ['none'], banners: ['none'] },
    equipped: { wood: 'birch', animation: 'none', banner: 'none' },
    premium: false,
    clueDay: { day: today, used: 0 },
    endlessDay: { day: today, runs: 0 },
    meta: {
      profile: { signedIn: true, provider: 'email', name: 'Maple Fox', birthYear: 1994, renamedAt: null },
      league: { rank: 'Silver', seenIntro: true },
      trophies: [
        { id: 't1', week: 41, place: 2, rank: 'Bronze', kind: 'weekly' },
        { id: 't2', week: 43, place: 1, rank: 'Bronze', kind: 'weekly' },
        { id: 't3', week: 45, place: 3, rank: 'Silver', kind: 'weekly' },
      ],
      titles: ['Week 43 Champion'],
      title: 'Week 43 Champion',
      history: [],
      settings: { haptics: true, sound: false, music: false, soundOnSilent: false, symbols: false, notify: { weekStart: true, runsReminder: false, weekEnding: true, results: true } },
      tutorialDone: true,
      purchasedPremium: false,
    },
  };
}

/** name → taps (visible labels, in order) + wait before the shot. */
const SHOTS = [
  { name: '1-home', taps: [], wait: 800 },
  { name: '2-remember', taps: ['Play 4 by 4'], wait: 2500 },
  { name: '3-build', taps: ['Play 4 by 4'], wait: 22500, turn: 5 },
  { name: '4-endless', taps: ['All games', 'Survival'], wait: 2500 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!CHROME) throw new Error('Chrome or Edge not found');
  fs.mkdirSync(OUT, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-store-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  try {
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      await sleep(200);
      try {
        target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
      } catch {}
    }
    if (!target) throw new Error('Chrome did not start');

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
    let id = 0;
    const waiting = new Map();
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && waiting.has(msg.id)) {
        waiting.get(msg.id)(msg);
        waiting.delete(msg.id);
      }
    };
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const n = ++id;
        waiting.set(n, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
        ws.send(JSON.stringify({ id: n, method, params }));
      });
    const run = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });

    for (const shot of SHOTS) {
      await send('Page.navigate', { url: APP });
      await sleep(2000);
      await run(`localStorage.clear(); localStorage.setItem('twirly-tiles:save:v1', ${JSON.stringify(JSON.stringify(save()))}); true`);
      await send('Page.reload', { ignoreCache: false });
      await sleep(4000); // bundle, fonts, saved data
      for (const label of shot.taps) {
        const ok = await run(`(() => {
          const el = [...document.querySelectorAll('div, button, a')].reverse().find((e) => e.textContent.trim() === ${JSON.stringify(label)} && e.offsetParent);
          if (!el) return false;
          (el.closest('[role=button],[role=tab],[tabindex]') || el).click();
          return true;
        })()`);
        if (!ok) throw new Error(`${shot.name}: no "${label}" on screen`);
        await sleep(900);
      }
      await sleep(shot.wait);
      if (shot.turn) {
        // Turn a few tiles, so the board looks like it's being rebuilt.
        await run(`(() => {
          const tiles = [...document.querySelectorAll('[role=button]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.width < 120 && Math.abs(r.width - r.height) < 4; });
          tiles.slice(0, ${shot.turn}).forEach((t, i) => setTimeout(() => t.click(), i * 120));
          return tiles.length;
        })()`);
        await sleep(1500);
      }
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `${shot.name}.png`), Buffer.from(data, 'base64'));
      console.log('saved', `store/screenshots/${shot.name}.png`);
    }
    ws.close();
  } finally {
    chrome.kill();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
