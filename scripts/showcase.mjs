// 旧版展示截图脚本（v2 首发，1440×900）
// 注：P0–P2 优化后的展示图来自 tests/e2e.mjs 与 scripts/scene-extra-shot.mjs；本脚本仍可用于补拍旧入世卷/封面截图。
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import * as game from '../js/game.js';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'assets/img/showcase';
mkdirSync(OUT, { recursive: true });

function cloneOwned(extra = {}) {
  const owned = JSON.parse(JSON.stringify(game.STARTER_OWNED));
  for (const [slot, ids] of Object.entries(extra)) {
    for (const id of ids) if (!owned[slot].includes(id)) owned[slot].push(id);
  }
  return owned;
}

const showcaseLogs = [
  { day: 1, phaseName: '晨', kind: 'story', text: '你带着一纸地契回到汴京。听雨茶肆的旧匾在晨光里微微发亮。' },
  { day: 1, phaseName: '晨', kind: 'tea', text: '开张迎客 · 「云腴清茶」· 茶客 13 位，营收 135 两，名望 +2，茶肆声望 +6。' },
  { day: 1, phaseName: '晨', kind: 'chapter', text: '浮生卷「一盏听雨」达成 · 银两 +30 · 茶肆声望 +5。' },
  { day: 1, phaseName: '午', kind: 'action', text: '闻鸡起舞 · 武学 +8，名望 +2。' },
  { day: 1, phaseName: '暮', kind: 'bounty', text: '悬赏「寻回走失的孩童」了结 · 买串糖葫芦哄他 · 银两 +7，侠义 +6，心情 +6，名望 +2。' },
  { day: 1, phaseName: '夜', kind: 'day', text: '夜尽 · 今日茶肆进账 135 两，开销 17 两，结余 118 两。' },
  { day: 2, phaseName: '晨', kind: 'shop', text: '在归云阁购得「烟雨绯衣」 · 花去 120 两，已换上。' },
  { day: 2, phaseName: '晨', kind: 'chapter', text: '浮生卷「衣袂生风」达成 · 银两 +30 · 获得「青竹氅」。' },
  { day: 2, phaseName: '晨', kind: 'tea', text: '开张迎客 · 「桃花酿」· 茶客 16 位，营收 198 两，名望 +2，茶肆声望 +6。' },
  { day: 2, phaseName: '午', kind: 'action', text: '听风悟剑 · 武学 +5，心情 +6。' },
  { day: 2, phaseName: '暮', kind: 'bounty', text: '悬赏「护送茶商」了结 · 护送到底，分文不取 · 银两 +15，名望 +4，侠义 +6，心情 +4。' },
  { day: 2, phaseName: '夜', kind: 'day', text: '夜尽 · 今日茶肆进账 198 两，开销 17 两，结余 246 两。' },
  { day: 3, phaseName: '晨', kind: 'upgrade', text: '茶肆升至「临街雅肆」 · 花去 120 两。' },
  { day: 3, phaseName: '晨', kind: 'action', text: '采药寻幽 · 银两 +16，心情 +8。' },
  { day: 3, phaseName: '午', kind: 'tea', text: '开张迎客 · 「云腴清茶」· 茶客 15 位，营收 152 两，名望 +2，茶肆声望 +5。' },
  { day: 5, phaseName: '暮', kind: 'bounty', text: '悬赏「清剿黑风寨」了结 · 正面破寨，以武服人 · 银两 +55，名望 +6，侠义 +6，武学 +3，心情 +2。' },
  { day: 6, phaseName: '晨', kind: 'chapter', text: '浮生卷「小试锋芒」达成 · 银两 +50 · 名望 +5。' },
  { day: 7, phaseName: '暮', kind: 'chapter', text: '浮生卷「一诺千金」达成 · 银两 +40 · 获得「玄铁半面」。' },
  { day: 8, phaseName: '夜', kind: 'day', text: '夜尽 · 今日茶肆进账 188 两，开销 22 两，结余 486 两。' },
  { day: 9, phaseName: '晨', kind: 'chapter', text: '浮生卷「关山故人」达成 · 银两 +80，名望 +8，获得「朔风玄甲」，开启「朔方关」。' },
  { day: 9, phaseName: '午', kind: 'action', text: '巡关 · 武学 +5，侠义 +4，名望 +3，银两 +20。' },
  { day: 10, phaseName: '晨', kind: 'day', text: '第 10 日 · 细雨。细雨敲瓦，檐下听雨的人多了，茶肆里正宜久坐。' },
  { day: 10, phaseName: '晨', kind: 'tea', text: '开张迎客 · 「桃花酿」· 茶客 18 位，营收 251 两，名望 +2，茶肆声望 +6。' },
  { day: 10, phaseName: '午', kind: 'action', text: '以武会友 · 武学 +5，名望 +5，侠义 +2，银两 +15。' },
];

function buildA() {
  const s = game.createInitialState({ name: '沈听澜', originId: 'origin_scholar' });
  s.day = 3; s.phase = 0;
  s.silver = 336; s.energy = 100; s.mood = 82; s.martial = 34; s.fame = 24; s.chivalry = 22;
  s.tea = {
    level: 2, ambience: 3, fame: 31, openedToday: false,
    setup: { menuId: 'tea_peach', pricingId: 'fair', eventId: 'qin' },
    totalSessions: 2, totalRevenue: 272,
  };
  s.today = { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 336 };
  s.claimedChapters = ['ch1', 'ch2', 'ch3'];
  s.owned = cloneOwned({
    robe: ['robe_rain'], cloak: ['cloak_crimson', 'cloak_bamboo'], hair: ['hair_loose', 'hair_phoenix'],
    face: ['face_mark'], weapon: ['weapon_fan'],
  });
  s.outfit = { robe: 'robe_rain', cloak: 'cloak_crimson', hair: 'hair_phoenix', face: 'face_mark', weapon: 'weapon_fan', dye: 'dye_gold' };
  s.location = 'tea';
  s.bounties = game.getDailyBounties(3, false);
  return s;
}

function buildB() {
  const s = game.createInitialState({ name: '沈听澜', originId: 'origin_scholar' });
  s.day = 10; s.phase = 2;
  s.silver = 486; s.energy = 74; s.mood = 80; s.martial = 46; s.fame = 38; s.chivalry = 34;
  s.tea = {
    level: 2, ambience: 4, fame: 48, openedToday: true,
    setup: { menuId: 'tea_peach', pricingId: 'high', eventId: 'qin' },
    totalSessions: 8, totalRevenue: 1468,
  };
  s.today = { teaRevenue: 251, teaCustomers: 18, teaSessions: 1, silverStart: 271 };
  s.claimedChapters = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5'];
  s.unlockedLocations = ['tea', 'street', 'training', 'bamboo', 'frontier'];
  s.owned = cloneOwned({
    robe: ['robe_rain', 'robe_armor', 'robe_merchant'],
    cloak: ['cloak_crimson', 'cloak_bamboo', 'cloak_white'],
    hair: ['hair_loose', 'hair_phoenix', 'hair_braid'],
    face: ['face_mark', 'face_mask'],
    weapon: ['weapon_fan', 'weapon_saber', 'weapon_umbrella'],
  });
  s.outfit = { robe: 'robe_armor', cloak: 'cloak_ink', hair: 'hair_braid', face: 'face_mask', weapon: 'weapon_saber', dye: 'dye_cinnabar' };
  s.location = 'tea';
  s.bounties = game.getDailyBounties(10, true);
  s.log = showcaseLogs;
  return s;
}

function buildEnding() {
  const s = game.createInitialState({ name: '沈听澜', originId: 'origin_border' });
  s.day = 14; s.phase = 3;
  s.silver = 542; s.energy = 80; s.mood = 84; s.martial = 64; s.fame = 58; s.chivalry = 52; s.tea.fame = 56;
  s.tea.level = 2; s.tea.ambience = 4;
  s.tea.totalSessions = 10; s.tea.totalRevenue = 1720;
  s.claimedChapters = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5'];
  s.unlockedLocations = ['tea', 'street', 'training', 'bamboo', 'frontier'];
  s.owned = cloneOwned({
    robe: ['robe_rain', 'robe_armor', 'robe_merchant', 'robe_gold'],
    cloak: ['cloak_crimson', 'cloak_bamboo', 'cloak_white'],
    hair: ['hair_loose', 'hair_phoenix', 'hair_braid'],
    face: ['face_mark', 'face_mask'],
    weapon: ['weapon_fan', 'weapon_saber', 'weapon_umbrella'],
  });
  s.outfit = { robe: 'robe_armor', cloak: 'cloak_ink', hair: 'hair_braid', face: 'face_mask', weapon: 'weapon_saber', dye: 'dye_cinnabar' };
  s.today = { teaRevenue: 188, teaCustomers: 16, teaSessions: 1, silverStart: 488 };
  s.tea.openedToday = true;
  s.location = 'tea';
  s.bounties = game.getDailyBounties(14, true);
  s.claimedChapters = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5'];
  s.log = showcaseLogs.map((e) => ({ ...e }));
  const res = game.performAction(s, 'tea_rest');
  if (!res.ok || !res.ending) throw new Error('ending construction failed: ' + JSON.stringify(res));
  return { state: s, ending: res.ending };
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function pageWithSave(save) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  if (save) await ctx.addInitScript((v) => { try { localStorage.setItem('yanyun-fusheng-save-v1', v); } catch { /* ignore */ } }, save);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('ERR ' + e.message));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1300);
  return { ctx, page };
}
async function shot(page, name) {
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('saved', name);
}

// 封面 + 创建角色
{
  const { ctx, page } = await pageWithSave(null);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/title.png` });
  console.log('saved title');
  await page.click('#btn-start');
  await page.locator('.modal-creation').waitFor({ state: 'visible' });
  await shot(page, 'creation');
  await ctx.close();
}

// 起居 / 衣橱 / 茶肆（展示存档 A）
{
  const { ctx, page } = await pageWithSave(JSON.stringify(buildA()));
  await page.click('#btn-continue');
  await page.waitForTimeout(1300);
  await shot(page, 'life');
  await page.locator('.rail-nav [data-tab="wardrobe"]').click();
  await page.waitForTimeout(1000);
  await shot(page, 'wardrobe');
  await page.locator('.rail-nav [data-tab="tea"]').click();
  await page.waitForTimeout(1000);
  await shot(page, 'tea');
  await ctx.close();
}

// 江湖 + 悬赏 + 手札（展示存档 B）
{
  const { ctx, page } = await pageWithSave(JSON.stringify(buildB()));
  await page.click('#btn-continue');
  await page.waitForTimeout(1200);
  await page.locator('.rail-nav [data-tab="jianghu"]').click();
  await page.waitForTimeout(1000);
  await shot(page, 'jianghu');
  await page.locator('[data-bounty-id="b_yanyun"]').click();
  await page.locator('.bounty-modal').waitFor({ state: 'visible' });
  await shot(page, 'bounty');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  await page.locator('.rail-nav [data-tab="journal"]').click();
  await page.waitForTimeout(1000);
  await shot(page, 'journal');
  await ctx.close();
}

// 日终结算
{
  const a = buildA();
  a.phase = 3; a.energy = 68; a.mood = 78; a.silver = 608;
  a.tea.openedToday = true;
  a.today = { teaRevenue: 272, teaCustomers: 19, teaSessions: 1, silverStart: 336 };
  a.location = 'tea';
  const { ctx, page } = await pageWithSave(JSON.stringify(a));
  await page.click('#btn-continue');
  await page.waitForTimeout(1100);
  await page.click('[data-action-id="tea_rest"]');
  await page.locator('.modal-day').waitFor({ state: 'visible' });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/day-summary.png` });
  console.log('saved day-summary');
  await ctx.close();
}

// 移动端（390×844）
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript((v) => { try { localStorage.setItem('yanyun-fusheng-save-v1', v); } catch { /* ignore */ } }, JSON.stringify(buildA()));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('ERR ' + e.message));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  await page.click('#btn-continue');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${OUT}/mobile.png` });
  console.log('saved mobile');
  await ctx.close();
}

// 结局
{
  const { state: endingState } = buildEnding();
  const { ctx, page } = await pageWithSave(JSON.stringify(endingState));
  await page.click('#btn-continue');
  await page.locator('.modal-ending').waitFor({ state: 'visible', timeout: 6000 });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: `${OUT}/ending.png` });
  console.log('saved ending');
  await ctx.close();
}

await browser.close();
if (errors.length) {
  console.log('WARNINGS/ERRORS:', errors);
  process.exitCode = 1;
} else {
  console.log('showcase done, no console errors');
}
