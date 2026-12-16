// 州桥夜市 / 回春堂 场景截图与自检
// 用法：node scripts/scene-extra-shot.mjs [--out-dir assets/img/scenes]
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const outArg = args.indexOf('--out-dir');
const OUT = resolve(outArg >= 0 ? args[outArg + 1] : 'assets/img/scenes');
const BASE = process.env.SCENE_PREVIEW_BASE || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1040, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.stack || e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });

async function shot(url, selector, out) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction('window.__ready === true', null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(220);
  await page.locator(selector).screenshot({ path: out });
  console.log('saved', out);
}

// 1) 主图（原始 480×270）
await shot(`${BASE}/scripts/scene-extra-preview.html?raw=nightmarket&phase=night&weather=sunny`, '#app .cell', resolve(OUT, 'nightmarket.png'));
await shot(`${BASE}/scripts/scene-extra-preview.html?raw=clinic&phase=noon&weather=sunny`, '#app .cell', resolve(OUT, 'clinic.png'));

// 2) 相位 × 天气 变体总览
await page.goto(`${BASE}/scripts/scene-extra-preview.html`, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForFunction('window.__ready === true', null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(220);
await page.locator('#sec-nightmarket').screenshot({ path: resolve(OUT, 'nightmarket-variants.png') });
await page.locator('#sec-clinic').screenshot({ path: resolve(OUT, 'clinic-variants.png') });
console.log('saved variants');

// 3) 全组合自检：非空白 / 相位天气差异 / 首次绘制耗时
const report = await page.evaluate(async () => {
  const mod = await import('/js/scenes.js');
  const { drawScene, clearSceneCache } = mod;
  const PHASES = ['morning', 'noon', 'dusk', 'night'];
  const WEATHERS = ['sunny', 'rain', 'wind', 'snow'];
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const stats = {};
  for (const scene of ['nightmarket', 'clinic']) {
    // 热身
    drawScene(cv, { scene, phase: 'night', weather: 'rain' });
    clearSceneCache();
    const rows = [];
    let firstSum = 0, firstMax = 0;
    for (const phase of PHASES) {
      for (const weather of WEATHERS) {
        const t0 = performance.now();
        drawScene(cv, { scene, phase, weather });
        const ms = performance.now() - t0;
        firstSum += ms; firstMax = Math.max(firstMax, ms);
        const data = ctx.getImageData(0, 0, 480, 270).data;
        let sum = 0, n = 0;
        const colors = new Set();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 8) continue;
          const lum = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
          sum += lum; n++;
          if (colors.size < 4000) colors.add((data[i] >> 3 << 10) | (data[i + 1] >> 3 << 5) | (data[i + 2] >> 3));
        }
        rows.push({ phase, weather, blankPct: +(100 * (1 - n / (480 * 270))).toFixed(2), meanLum: +(sum / Math.max(1, n)).toFixed(1), colors: colors.size, ms: +ms.toFixed(2) });
      }
    }
    // 缓存命中耗时
    const t1 = performance.now();
    for (let i = 0; i < 40; i++) drawScene(cv, { scene, phase: 'night', weather: 'sunny' });
    const cacheAvg = (performance.now() - t1) / 40;
    stats[scene] = { avgMs: +(firstSum / 16).toFixed(2), maxMs: +firstMax.toFixed(2), cacheAvgMs: +cacheAvg.toFixed(2), rows };
  }
  // 未知场景回退 tea 的检查：取像素，不应抛错
  let fallbackOk = false;
  try {
    drawScene(cv, { scene: 'no-such-scene', phase: 'night', weather: 'snow' });
    const d = ctx.getImageData(0, 0, 480, 270).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 250) n++;
    fallbackOk = n > 480 * 270 * 0.9;
  } catch (e) { fallbackOk = String(e); }
  return { stats, fallbackOk };
});
console.log(JSON.stringify(report, null, 2));
await browser.close();
