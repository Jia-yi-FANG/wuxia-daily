// 生成 assets/img/preview-scenes.png（自检网格页全页截图）
// 用法：node scripts/scene-preview-shot.mjs [outPath]
import { chromium } from 'playwright-core';
const out = process.argv[2] || 'assets/img/preview-scenes.png';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 2060, height: 1100 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.stack || e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
await page.goto('http://127.0.0.1:4173/scripts/art-scenes.html', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForFunction('window.__ready === true', null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(700);
const stats = await page.evaluate(() => window.__sceneStats);
console.log('STATS', JSON.stringify(stats));
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('saved', out);
