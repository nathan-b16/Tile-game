// Takes the phone screenshots for the landing page from the app's web build.
// 1. Start the app: in C:\apps\SqColor run `npx expo start` (web on http://127.0.0.1:8081)
// 2. Run: node tools/shoot.cjs            (writes screens/*.png next to index.html)
// Each shot loads a prepared save (wood, stars, trophies…) and taps through to its screen.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const APP = process.env.APP_URL || 'http://127.0.0.1:8081';
const OUT = path.join(__dirname, '..', 'screens');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const PORT = 9333;
const W = 390;
const H = 844;
const SCALE = 3;

const today = new Date().toISOString().slice(0, 10);

/** A good-looking signed-in Premium player; each shot changes a few things. */
function save(over = {}) {
  const base = {
    best: { 8: 3, 14: 2, 10: 3 },
    tierStars: { 3: 50, 4: 41, 5: 0 },
    tierPalette: { 3: 1, 4: 0, 5: 0 },
    survivalBest: { grow: { rounds: 14, ms: 312000 }, classic: { rounds: 21, ms: 288000 }, league: { rounds: 0, ms: 0 } },
    starWallet: 186,
    crowns: 35,
    shields: 2,
    owned: { woods: ['birch', 'ebony', 'teal'], animations: ['none', 'flip'], banners: ['none', 'pinwheels'] },
    equipped: { wood: 'birch', animation: 'flip', banner: 'none' },
    premium: true,
    clueDay: { day: today, used: 0 },
    endlessDay: { day: today, runs: 0 },
    meta: {
      profile: { signedIn: true, provider: 'apple', name: 'Maple Fox', birthYear: 1994, renamedAt: null },
      league: { rank: 'Walnut', weekId: '', best: { rounds: 0, ms: 0 }, runsDay: { day: '', used: 0 }, seenIntro: true },
      trophies: [
        { id: 't1', week: 41, place: 2, rank: 'Pine', kind: 'weekly' },
        { id: 't2', week: 43, place: 1, rank: 'Oak', kind: 'weekly' },
        { id: 't3', week: 45, place: 3, rank: 'Walnut', kind: 'weekly' },
      ],
      titles: ['Week 43 Champion'],
      title: 'Week 43 Champion',
      history: [],
      settings: { haptics: true, sound: true, symbols: false, notify: { weekStart: true, runsReminder: false, weekEnding: true, results: true } },
      tutorialDone: true,
      purchasedPremium: true,
    },
  };
  return { ...base, ...over, equipped: { ...base.equipped, ...over.equipped } };
}

/** name → save + taps (button labels, in order) + wait before the shot. */
const SHOTS = [
  { name: 'home', save: save(), taps: [], wait: 800 },
  { name: 'game-ebony', save: save({ equipped: { wood: 'ebony' } }), taps: ['Play 4 by 4'], wait: 900 },
  { name: 'league-teal', save: save({ equipped: { wood: 'teal' } }), taps: ['League'], wait: 800 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!CHROME) throw new Error('Chrome or Edge not found');
  fs.mkdirSync(OUT, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-shots-'));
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
      await sleep(1500);
      await run(`localStorage.clear(); localStorage.setItem('twirly-tiles:save:v1', ${JSON.stringify(JSON.stringify(shot.save))}); true`);
      await send('Page.reload', { ignoreCache: false });
      await sleep(3500); // bundle, fonts, saved data
      for (const label of shot.taps) {
        const ok = await run(`(() => {
          const el = [...document.querySelectorAll('div, button, a')].reverse().find((e) => e.textContent.trim() === ${JSON.stringify(label)} && e.offsetParent);
          if (!el) return false;
          (el.closest('[role=button],[role=tab],[tabindex]') || el).click();
          return true;
        })()`);
        if (!ok) throw new Error(`${shot.name}: no "${label}" on screen`);
        await sleep(700);
      }
      await sleep(shot.wait);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `${shot.name}.png`), Buffer.from(data, 'base64'));
      console.log('saved', `screens/${shot.name}.png`);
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
