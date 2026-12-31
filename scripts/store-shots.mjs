/**
 * Phone screenshots for the Play Store listing (1080×1920), taken with headless Chrome over the DevTools protocol.
 * Usage: start the dev server (npm run dev, port 5200), then  node scripts/store-shots.mjs [outDir]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const OUT = process.argv[2] || 'store/screenshots';
const URL = process.env.SHOT_URL || 'http://localhost:5200/';
const PORT = 9333;
fs.mkdirSync(OUT, { recursive: true });

const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/ilm-shots-profile', '--no-first-run',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
for (let k = 0; k < 50 && !ws; k++) {
  await wait(200);
  try {
    const t = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === 'page');
    ws = new WebSocket(t.webSocketDebuggerUrl);
  } catch { /* not up yet */ }
}
await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => (await cdp('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true })).result?.result?.value;
const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64')); console.log('saved', name); };

await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 3, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
await cdp('Page.enable');
// A fresh profile with some progress, so the screens look lived-in; no nickname, so no prompts.
await cdp('Page.navigate', { url: URL });
await wait(2500);
const W = 'const w=(ms)=>new Promise(r=>setTimeout(r,ms));';
const home = async () => { await cdp('Page.navigate', { url: URL }); await wait(2500); };

await shot('1-home');

await js(`${W} document.querySelector('[data-exam="pms"]').click(); await w(1200); [...document.querySelectorAll('button')].find(b=>/Steer into the right answer/.test(b.textContent))?.click(); await w(1200); document.getElementById('mixed')?.click(); await w(7000);`);
await shot('2-run');

await home();
await js(`${W} document.getElementById('atlas').click(); await w(1500); window.scrollTo(0,0);`);
await shot('3-atlas');

await js(`${W} document.querySelector('[data-bloc="saarc"]').click(); await w(2500);`);
await shot('4-saarc');

await home();
await js(`${W} document.getElementById('atlas').click(); await w(1200); document.getElementById('islam').click(); await w(1200); document.querySelector('[data-e="umayyad"]').click(); await w(2500);`);
await shot('5-islamic-history');

await home();
await js(`${W} document.getElementById('atlas').click(); await w(1200); document.querySelector('[data-more="rivers-pk"]').click(); await w(2000); document.querySelector('#list [data-f="Indus"]').click(); await w(1200);`);
await shot('6-rivers');

await home();
await js(`${W} document.getElementById('atlas').click(); await w(1200); document.getElementById('history').click(); await w(1200); document.querySelector('[data-e="ww2"]').click(); await w(2500);`);
await shot('7-history');

await home();
await js(`${W} document.querySelector('[data-exam="css"]').click(); await w(1200); [...document.querySelectorAll('button')].find(b=>/Mock Paper/.test(b.textContent))?.click(); await w(1500); [...document.querySelectorAll('button')].find(b=>/^Start|Begin|Half|Full/.test(b.textContent.trim()))?.click(); await w(2000);`);
await shot('8-mock');

ws.close(); chrome.kill();
