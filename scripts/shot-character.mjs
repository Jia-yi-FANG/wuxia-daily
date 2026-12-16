// 临时截图脚本：把 scripts/art-character.html 渲染为 assets/img/preview-character.png
// 用法：node scripts/shot-character.mjs [--out=路径] [--url=地址] [--width=1600] [--scale=1] [--clip=选择器] [--full=1]
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=(.*)$/);
    return m ? [m[1], m[2]] : [a.replace(/^--/, ''), '1'];
  })
);
const url = args.url || 'http://127.0.0.1:4173/scripts/art-character.html';
const out = resolve(args.out || 'assets/img/preview-character.png');
const width = Number(args.width || 1600);
const scale = Number(args.scale || 1);
const full = args.full !== '0';
const clipSel = args.clip || '';

await mkdir(dirname(out), { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--force-color-profile=srgb', '--hide-scrollbars', '--font-render-hinting=none'],
});
const page = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: scale });
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(`[console.${m.type()}]`, m.text());
});
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__ART_READY__ === true, { timeout: 15000 }).catch(() => {
  console.log('[warn] __ART_READY__ not set, continuing');
});
await page.evaluate(() => document.fonts && document.fonts.ready);
await page.waitForTimeout(250);
if (clipSel) {
  const el = await page.$(clipSel);
  if (!el) throw new Error('clip selector not found: ' + clipSel);
  await el.screenshot({ path: out });
} else {
  await page.screenshot({ path: out, fullPage: full });
}
const info = await page.evaluate(() => ({
  w: document.documentElement.scrollWidth,
  h: document.documentElement.scrollHeight,
  ready: window.__ART_READY__ === true,
  timings: window.__ART_TIMINGS__ || null,
}));
console.log(JSON.stringify({ out, ...info }));
await browser.close();
