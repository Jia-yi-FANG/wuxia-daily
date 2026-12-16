// 《燕云浮生录》浏览器端到端验收
// 运行：npm run test:e2e
// 说明：使用本机 Chrome（playwright-core）；如 4173 端口无服务会自动启动 server.mjs。
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as game from '../js/game.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOT_DIR = join(ROOT, 'assets', 'img', 'e2e');
mkdirSync(SHOT_DIR, { recursive: true });

const results = [];
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    results.push({ name, ok: false, detail });
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
function section(name) {
  console.log(`\n▶ ${name}`);
}

let serverProc = null;
async function ensureServer() {
  try {
    const res = await fetch(BASE, { signal: AbortSignal.timeout(1200) });
    if (res.ok) return;
  } catch { /* start one */ }
  if (!existsSync(join(ROOT, 'server.mjs'))) throw new Error('缺少 server.mjs');
  serverProc = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: new URL(BASE).port || '4173' }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    try {
      const res = await fetch(BASE, { signal: AbortSignal.timeout(800) });
      if (res.ok) return;
    } catch { /* retry */ }
  }
  throw new Error('本地服务启动失败');
}

async function launch() {
  if (!existsSync(CHROME)) {
    throw new Error(`未找到 Chrome：${CHROME}（可用 CHROME_PATH 指定）`);
  }
  return chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
}

function attachLogs(page, bucket, bucketRequests = null) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') bucket.push(`[${msg.type()}] ${msg.text().slice(0, 240)}`);
  });
  page.on('pageerror', (err) => bucket.push(`[pageerror] ${err.message}`));
  if (bucketRequests) page.on('request', (req) => bucketRequests.push(req.url()));
}

async function openFresh(context, bucket, requests = null) {
  const page = await context.newPage();
  attachLogs(page, bucket, requests);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(650);
  return page;
}

async function clickModalFollow(page) {
  // 关闭可能出现的章节/茶肆/日终/悬赏结果弹窗
  for (let i = 0; i < 6; i++) {
    if (!(await page.locator('#modal-root').isVisible().catch(() => false))) return;
    const btn = page.locator('#modal-root [data-chapter-close], #modal-root [data-tea-close], #modal-root [data-day-close], #modal-root [data-outcome-close]').first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(420);
    } else {
      return;
    }
  }
}

async function currentSave(page) {
  return page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('yanyun-fusheng-save-v1')); } catch { return null; }
  });
}

async function run() {
  await ensureServer();
  const browser = await launch();
  let artReport = null;
  let endingSave = null;

  try {
    // ============================================================
    section('一、封面、字体与资源');
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const bucket = [];
      const requests = [];
      const page = await openFresh(context, bucket, requests);
      check('封面可见且「续前缘」隐藏', await page.locator('#title-screen').isVisible() && !(await page.locator('#btn-continue').isVisible()));
      check('封面标题为《燕云浮生录》', (await page.title()).includes('燕云浮生录'));
      const fonts = await page.evaluate(() => ({
        body: document.fonts.check('16px "LXGW WenKai Screen"', '回到汴京'),
        brush: document.fonts.check('32px "Ma Shan Zheng"', '燕云浮生录'),
        pixel: document.fonts.check('12px "Fusion Pixel 12px Proportional Simplified Chinese"', '听雨茶肆'),
      }));
      check('自托管字体已加载（文楷 / 马善政 / 缝合像素）', fonts.body && fonts.brush && fonts.pixel, JSON.stringify(fonts));
      const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
      check('无外部网络请求（全本地资源）', external.length === 0, external.slice(0, 3).join(', '));
      const canvasInfo = await page.evaluate(() => {
        const c = document.getElementById('title-canvas');
        const ctx = c.getContext('2d');
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let sum = 0; let max = 0; const colors = new Set();
        for (let i = 0; i < d.length; i += 4 * 17) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          sum += r + g + b;
          max = Math.max(max, r + g + b);
          colors.add((r >> 4) + ',' + (g >> 4) + ',' + (b >> 4));
        }
        return { avg: sum / (d.length / (4 * 17)) / 3, max, colors: colors.size };
      });
      check('封面像素画布已绘制（非空白）', canvasInfo.colors > 18 && canvasInfo.max > 180, JSON.stringify(canvasInfo));
      check('封面无控制台错误', bucket.length === 0, bucket.slice(0, 2).join(' | '));
      await page.screenshot({ path: join(SHOT_DIR, '01-title.png') });
      await context.close();
    }

    // ============================================================
    section('二、创建角色 → 开场 → 入世');
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const bucket = [];
    const page = await openFresh(context, bucket);
    await page.click('#btn-start');
    await page.locator('.modal-creation').waitFor({ state: 'visible' });
    check('题名弹窗出现（3 种出身）', (await page.locator('.origin-card').count()) === 3);
    await page.fill('#create-name', '云中客');
    await page.locator('.origin-card[data-origin="origin_border"]').click();
    check('出身选中态切换', (await page.locator('.origin-card[data-origin="origin_border"]').getAttribute('class')).includes('is-selected'));
    await page.click('#create-form button[type="submit"]');
    await page.locator('.modal-intro').waitFor({ state: 'visible' });
    check('开场信笺出现', (await page.locator('.modal-intro').innerText()).includes('听雨茶肆'));
    await page.click('[data-intro-start]');
    await page.locator('#game-shell').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    check('主角姓名与出身生效', (await page.locator('#rail-name').innerText()) === '云中客' && (await page.locator('#rail-origin').innerText()) === '边关遗孤');
    check('边关遗孤初始属性正确', (await page.locator('#stat-list').innerText()).replace(/\s+/g, ' ').includes('武学 22') && (await page.locator('#stat-list').innerText()).replace(/\s+/g, ' ').includes('侠义 16'));
    check('初始日期与银两正确（三月初七 / 120 两）', (await page.locator('#hud-date').innerText()) === '景和三年 · 三月初七' && (await page.locator('#hud-silver').innerText()) === '120');
    check('初始场景为听雨茶肆，含两项行动', (await page.locator('#life-loc-name').innerText()) === '听雨茶肆' && (await page.locator('.action-card').count()) === 2);
    await page.screenshot({ path: join(SHOT_DIR, '02-life-fresh.png') });

    // ============================================================
    section('三、起居行动、章节与日终结算');
    await page.click('[data-action-id="tea_open"]');
    await page.locator('.modal-tea').waitFor({ state: 'visible' });
    const teaText = await page.locator('.modal-tea').innerText();
    check('开张结果弹窗：13 位茶客 / 135 两', teaText.includes('13') && teaText.includes('135'), teaText.slice(0, 80));
    await page.screenshot({ path: join(SHOT_DIR, '03-tea-result.png') });
    await page.click('[data-tea-close]');
    await page.locator('.modal-chapter').waitFor({ state: 'visible' });
    check('第一章「一盏听雨」自动领取', (await page.locator('.modal-chapter').innerText()).includes('一盏听雨'));
    await page.screenshot({ path: join(SHOT_DIR, '04-chapter.png') });
    await page.click('[data-chapter-close]');
    await page.waitForTimeout(450);
    let s = await currentSave(page);
    check('开张后：银两 285、体力 85、时辰午、章节 1/6', s.silver === 285 && s.energy === 85 && s.phase === 1 && s.claimedChapters.includes('ch1') && s.tea.openedToday === true, JSON.stringify({ silver: s.silver, energy: s.energy, phase: s.phase }));
    check('开张后行动按钮显示「今日已打烊」', (await page.locator('[data-action-id="tea_open"]').innerText()).includes('今日已打烊'));

    await page.locator('.loc-pill[data-loc="training"]').click();
    await page.waitForTimeout(450);
    await page.click('[data-action-id="train_sword"]');
    await page.waitForTimeout(650);
    s = await currentSave(page);
    check('闻鸡起舞：武学 30、名望 12、体力 61、时辰暮', s.martial === 30 && s.fame === 12 && s.energy === 61 && s.phase === 2, JSON.stringify({ martial: s.martial, fame: s.fame, energy: s.energy, phase: s.phase }));

    await page.locator('.loc-pill[data-loc="bamboo"]').click();
    await page.waitForTimeout(450);
    await page.click('[data-action-id="gather"]');
    await page.waitForTimeout(650);
    s = await currentSave(page);
    check('采药寻幽：银两 301、心情 75、时辰夜', s.silver === 301 && s.mood === 75 && s.phase === 3, JSON.stringify({ silver: s.silver, mood: s.mood, phase: s.phase }));

    await page.locator('.loc-pill[data-loc="street"]').click();
    await page.waitForTimeout(450);
    const buskerHint = await page.locator('[data-action-id="busker"]').count();
    check('州桥街市显示「卖艺说书」（风华达标）', buskerHint === 1);
    await page.click('[data-action-id="busker"]');
    await page.waitForTimeout(550);
    await page.locator('.modal-day').waitFor({ state: 'visible' });
    const dayText = await page.locator('.modal-day').innerText();
    check('夜尽触发日终结算（茶肆流水 / 房钱柴火 / 茶肆净入）', dayText.includes('日终结算') && dayText.includes('135') && dayText.includes('17') && dayText.includes('118'), dayText.slice(0, 120));
    await page.screenshot({ path: join(SHOT_DIR, '05-day-summary.png') });
    await page.click('[data-day-close]');
    await page.waitForTimeout(650);
    s = await currentSave(page);
    check('次日：三月初八 · 细雨 · 体力 100 · 悬赏刷新 3 个', s.day === 2 && s.phase === 0 && s.energy === 100 && s.bounties.length === 3, JSON.stringify({ day: s.day, phase: s.phase, energy: s.energy, bounties: s.bounties.map((b) => b.id) }));
    check('次日 UI 更新', (await page.locator('#hud-date').innerText()).includes('三月初八') && (await page.locator('#hud-weather').innerText()) === '细雨');
    check('新日回响更新', (await page.locator('#echo-ribbon').innerText()).includes('新的一日'));
    check('卖艺说书得赏钱 34 两（心情/名望记录）', s.log.some((e) => e.text.includes('卖艺说书')));

    // ============================================================
    section('四、衣橱：试穿、购入、染色、预设、ch2 解锁');
    await page.locator('.rail-nav [data-tab="wardrobe"]').click();
    await page.locator('.view-wardrobe').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    check('衣橱显示收藏 9 / 31、风华 26', (await page.locator('#wardrobe-count').innerText()).includes('9 / 31') && (await page.locator('#wardrobe-charm').innerText()).includes('26'));
    await page.locator('.item-card[data-slot="robe"][data-item-id="robe_rain"]').click();
    await page.waitForTimeout(450);
    check('未拥有衣饰可试穿', await page.locator('#tryon-badge').isVisible() && (await page.locator('.item-card[data-item-id="robe_rain"]').getAttribute('class')).includes('is-tryon'));
    check('试穿后风华实时变为 31', (await page.locator('#wardrobe-charm').innerText()).includes('31'));
    await page.screenshot({ path: join(SHOT_DIR, '06-wardrobe-tryon.png') });
    await page.click('[data-detail-action="buy"]');
    await page.locator('.modal-chapter').waitFor({ state: 'visible' });
    check('购入烟雨绯衣触发第二章「衣袂生风」', (await page.locator('.modal-chapter').innerText()).includes('衣袂生风'));
    await page.click('[data-chapter-close]');
    await page.waitForTimeout(500);
    s = await currentSave(page);
    check('购入后：拥有烟雨绯衣与青竹氅、已换上、银两 228', s.owned.robe.includes('robe_rain') && s.owned.cloak.includes('cloak_bamboo') && s.outfit.robe === 'robe_rain' && s.silver === 228, JSON.stringify({ silver: s.silver, robe: s.outfit.robe, cloakOwned: s.owned.cloak }));
    check('收藏与章节进度更新（11 / 31、2 / 6）', (await page.locator('#wardrobe-count').innerText()).includes('11 / 31') && (await page.locator('#rail-chapter-count').innerText()).includes('2 / 6'));

    await page.locator('.slot-tab[data-slot="dye"]').click();
    await page.waitForTimeout(400);
    await page.locator('.item-card[data-slot="dye"][data-item-id="dye_ink"]').click();
    await page.waitForTimeout(450);
    s = await currentSave(page);
    check('染坊换色生效（墨青）', s.outfit.dye === 'dye_ink');
    await page.screenshot({ path: join(SHOT_DIR, '07-wardrobe-dye.png') });

    await page.locator('.slot-tab[data-slot="robe"]').click();
    await page.waitForTimeout(350);
    await page.locator('[data-preset-id="preset_bamboo"]').click();
    await page.waitForTimeout(450);
    check('缺件预设给出提示且不换装', (await page.locator('.toast').count()) > 0 && (await currentSave(page)).outfit.robe === 'robe_rain');
    await page.locator('[data-preset-id="preset_ink"]').click();
    await page.waitForTimeout(500);
    s = await currentSave(page);
    check('一键换装「墨衣问剑」整套生效', s.outfit.robe === 'robe_ink' && s.outfit.hair === 'hair_pony' && s.outfit.dye === 'dye_none');

    // ============================================================
    section('五、茶肆：茶席、定价、雅事、升级与开张');
    await page.locator('.rail-nav [data-tab="tea"]').click();
    await page.locator('.view-tea').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    check('茶肆 KPI 与茶席选项齐全', (await page.locator('.tea-kpis .kpi').count()) === 4 && (await page.locator('.tea-option').count()) === 12);
    await page.locator('.tea-option[data-kind="eventId"][data-id="poetry"]').click({ force: true });
    await page.waitForTimeout(400);
    check('未达等级雅事不可选（诗会需 2 级）', (await currentSave(page)).tea.setup.eventId !== 'poetry' && (await page.locator('.toast').count()) > 0);
    await page.locator('.tea-option[data-kind="pricingId"][data-id="high"]').click();
    await page.waitForTimeout(400);
    check('切换雅致价后预览重算', (await currentSave(page)).tea.setup.pricingId === 'high' && (await page.locator('.tea-preview').innerText()).includes('雅致价'));
    await page.locator('[data-upgrade="level"]').click();
    await page.waitForTimeout(600);
    s = await currentSave(page);
    check('扩建茶肆至 2 级（银两 228→108，解锁桃花酿/听琴/诗会）', s.tea.level === 2 && s.silver === 108, JSON.stringify({ level: s.tea.level, silver: s.silver }));
    await page.locator('.tea-option[data-kind="eventId"][data-id="poetry"]').click();
    await page.waitForTimeout(400);
    check('升至 2 级后可择诗会', (await currentSave(page)).tea.setup.eventId === 'poetry');
    await page.screenshot({ path: join(SHOT_DIR, '08-tea.png') });
    await page.click('[data-tea-open]');
    await page.locator('.modal-tea').waitFor({ state: 'visible' });
    check('新茶席开张结果按预览结算', (await page.locator('.modal-tea').innerText()).includes('诗会'));
    await page.click('[data-tea-close]');
    await page.waitForTimeout(500);
    await clickModalFollow(page);
    s = await currentSave(page);
    check('开张后今日已打烊并推进时辰', s.tea.openedToday === true && s.phase === 1 && s.tea.level === 2, JSON.stringify({ opened: s.tea.openedToday, phase: s.phase }));

    // ============================================================
    section('六、江湖：悬赏选择与结果');
    await page.locator('.rail-nav [data-tab="jianghu"]').click();
    await page.locator('.view-jianghu').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    check('浮生卷六章与今日悬赏显示', (await page.locator('.chapter-item').count()) === 6 && (await page.locator('.bounty-card').count()) === 3);
    const beforeBounty = await currentSave(page);
    await page.locator('[data-bounty-id]').first().click();
    await page.locator('.bounty-modal').waitFor({ state: 'visible' });
    check('悬赏选择弹窗含两种应对', (await page.locator('.choice-card').count()) === 2);
    await page.screenshot({ path: join(SHOT_DIR, '09-bounty-choice.png') });
    await page.locator('.choice-card').first().click();
    await page.locator('.bounty-outcome').waitFor({ state: 'visible' });
    const outcomeText = await page.locator('.bounty-outcome').innerText();
    check('选择后展示结果叙述与属性变化', outcomeText.includes('就此别过') && (await page.locator('.bounty-outcome .delta-chip').count()) >= 3);
    await page.screenshot({ path: join(SHOT_DIR, '10-bounty-outcome.png') });
    await page.locator('[data-outcome-close]').click();
    await page.waitForTimeout(600);
    await clickModalFollow(page);
    s = await currentSave(page);
    check('悬赏标记已了结，且不可重复接取', s.bounties.some((b) => b.done === true) && (await page.locator('.bounty-card.is-done').count()) >= 1);
    check('悬赏消耗体力与时辰', s.energy < beforeBounty.energy && s.phase === 2, JSON.stringify({ energy: s.energy, phase: s.phase }));

    // ============================================================
    section('七、手札、日志、存档、快捷键与菜单');
    await page.locator('.rail-nav [data-tab="journal"]').click();
    await page.locator('.view-journal').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    const journalText = await page.locator('.view-journal').innerText();
    check('手札含日志、小传与结局图鉴', journalText.includes('浮生日志') && journalText.includes('结局图鉴') && (await page.locator('.ending-row').count()) === 6);
    check('日志记录了开张、章节、悬赏等事件', journalText.includes('开张迎客') && journalText.includes('衣袂生风') && journalText.includes('悬赏'));
    await page.screenshot({ path: join(SHOT_DIR, '11-journal.png') });
    await page.click('[data-journal-action="save"]');
    await page.waitForTimeout(450);
    check('手札「立即存档」给出反馈', (await page.locator('.toast').count()) > 0);
    await page.keyboard.press('1');
    await page.waitForTimeout(350);
    check('数字键 1 切回起居', await page.locator('.view-life').isVisible());
    await page.keyboard.press('3');
    await page.waitForTimeout(350);
    check('数字键 3 切到茶肆', await page.locator('.view-tea').isVisible());
    await page.keyboard.press('5');
    await page.waitForTimeout(350);
    check('数字键 5 切到手札', await page.locator('.view-journal').isVisible());
    await page.click('#btn-sound');
    await page.waitForTimeout(350);
    check('音效开关可关闭并持久化', (await currentSave(page)).settings.sound === false);
    await page.click('#btn-sound');
    await page.waitForTimeout(300);
    await page.click('#btn-menu');
    await page.locator('.modal-menu').waitFor({ state: 'visible' });
    await page.click('[data-menu-action="help"]');
    await page.locator('.modal-help').waitFor({ state: 'visible' });
    check('浮生须知含规则与快捷键说明', (await page.locator('.modal-help').innerText()).includes('十四日浮生') && (await page.locator('.modal-help').innerText()).includes('Esc'));
    await page.screenshot({ path: join(SHOT_DIR, '12-help.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    check('Esc 可关闭弹窗', !(await page.locator('#modal-root').isVisible()));
    const beforeHome = await currentSave(page);
    await page.click('#brand-home');
    await page.waitForTimeout(650);
    check('回到封面后出现「续前缘」与旧卷信息', await page.locator('#title-screen').isVisible() && await page.locator('#btn-continue').isVisible() && (await page.locator('#title-save-meta').innerText()).includes('云中客'));
    await page.click('#btn-continue');
    await page.waitForTimeout(750);
    s = await currentSave(page);
    check('续前缘恢复进度（第 2 日、茶肆 2 级、已购衣饰）', s.day === 2 && s.tea.level === 2 && s.owned.robe.includes('robe_rain') && s.owned.cloak.includes('cloak_bamboo'));
    await context.close();

    // ============================================================
    section('八、第 14 日夜尽 → 第六章 → 日终 → 结局 → 续写');
    {
      const seeded = game.createInitialState({ name: '谢知微', originId: 'origin_scholar' });
      seeded.day = 14;
      seeded.phase = 3;
      seeded.energy = 80;
      seeded.mood = 80;
      seeded.martial = 52;
      seeded.fame = 48;
      seeded.chivalry = 38;
      seeded.tea.fame = 42;
      seeded.claimedChapters = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5'];
      seeded.unlockedLocations = ['tea', 'street', 'training', 'bamboo', 'frontier'];
      seeded.today = { teaRevenue: 100, teaCustomers: 10, teaSessions: 1, silverStart: seeded.silver };
      seeded.bounties = game.getDailyBounties(14, true);
      seeded.location = 'tea';
      seeded.pendingEnding = null;
      seeded.endingSeen = false;
      seeded.lastEnding = null;
      seeded.endingHistory = [];
      endingSave = JSON.stringify(seeded);
      const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const b2 = [];
      await c2.addInitScript((value) => { try { localStorage.setItem('yanyun-fusheng-save-v1', value); } catch { /* ignore */ } }, endingSave);
      const p2 = await openFresh(c2, b2);
      check('旧卷可续（第 14 日 · 夜）', await p2.locator('#btn-continue').isVisible() && (await p2.locator('#title-save-meta').innerText()).includes('第 14 日'));
      await p2.click('#btn-continue');
      await p2.waitForTimeout(900);
      check('读档进入第 14 日夜，燕云关已解锁', (await p2.locator('#hud-date').innerText()).includes('三月二十') && (await p2.locator('.loc-pill[data-loc="frontier"]').count()) === 1);
      await p2.click('[data-action-id="tea_rest"]');
      await p2.locator('.modal-chapter').waitFor({ state: 'visible' });
      check('夜尽先弹出第六章「浮生一卷」', (await p2.locator('.modal-chapter').innerText()).includes('浮生一卷'));
      await p2.click('[data-chapter-close]');
      await p2.locator('.modal-day').waitFor({ state: 'visible' });
      check('随后弹出日终结算（第十四日）', (await p2.locator('.modal-day').innerText()).includes('十四日'));
      await p2.click('[data-day-close]');
      await p2.locator('.modal-ending').waitFor({ state: 'visible', timeout: 4000 });
      const endingTitle = await p2.locator('.ending-wrap .m-title').innerText();
      check('最后弹出结局评定（标题 + 品评）', endingTitle.length >= 2 && (await p2.locator('.ending-grade').innerText()).includes('浮生品评'), endingTitle);
      await p2.screenshot({ path: join(SHOT_DIR, '13-ending.png') });
      await p2.click('[data-ending-action="continue"]');
      await p2.waitForTimeout(750);
      const after = await currentSave(p2);
      check('续写浮生：进入第 15 日、结局已入图鉴且不再重复', after.day === 15 && after.endingSeen === true && after.pendingEnding === null && after.endingHistory.length >= 1 && (await p2.locator('#rail-chapter-count').innerText()).includes('6 / 6'), JSON.stringify({ day: after.day, endingSeen: after.endingSeen, history: after.endingHistory }));
      check('续写后燕云关仍可前往', (await p2.locator('.loc-pill[data-loc="frontier"]').count()) === 1);
      await p2.click('#btn-menu');
      await p2.locator('.modal-menu').waitFor({ state: 'visible' });
      await p2.click('[data-menu-action="restart"]');
      await p2.locator('.modal-confirm').waitFor({ state: 'visible' });
      await p2.click('[data-confirm="ok"]');
      await p2.locator('.modal-creation').waitFor({ state: 'visible' });
      await p2.screenshot({ path: join(SHOT_DIR, '14-restart-creation.png') });
      await p2.click('[data-create-cancel]');
      await p2.waitForTimeout(450);
      check('重开一卷可取消，旧卷不受影响', !(await p2.locator('#modal-root').isVisible()) && (await currentSave(p2)).day === 15);
      check('结局流程无控制台错误', b2.length === 0, b2.slice(0, 2).join(' | '));
      await c2.close();
    }

    // ============================================================
    section('九、美术资产全量自检（96 场景组合 + 31 件服饰 + 预设 + 染料）');
    {
      const c3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const b3 = [];
      const p3 = await openFresh(c3, b3);
      artReport = await p3.evaluate(async () => {
        const scenes = await import('/js/scenes.js');
        const chars = await import('/js/characters.js');
        const data = await import('/js/data.js');
        const report = { sceneCount: 0, sceneErrors: [], sceneMinAvg: 999, sceneMinNonzero: 999, title: null, charErrors: [], charCount: 0, charMinAlpha: 999, uniqueRobes: 0, uniquePresets: 0, uniqueDyes: 0 };
        const sc = document.createElement('canvas');
        const S = 480;
        sc.width = S; sc.height = 270;
        const sctx = sc.getContext('2d', { willReadFrequently: true });
        const sceneIds = ['tea', 'street', 'training', 'bamboo', 'frontier', 'gallery'];
        const phases = ['morning', 'noon', 'dusk', 'night'];
        const weathers = ['sunny', 'rain', 'wind', 'snow'];
        const stats = (ctx) => {
          const d = ctx.getImageData(0, 0, S, 270).data;
          let sum = 0; let nonzero = 0; let n = 0;
          for (let i = 0; i < d.length; i += 4 * 19) {
            if (d[i + 3] > 0) nonzero++;
            sum += d[i] + d[i + 1] + d[i + 2];
            n += 3;
          }
          return { avg: sum / n, nonzero };
        };
        for (const scene of sceneIds) {
          for (const phase of phases) {
            for (const weather of weathers) {
              try {
                scenes.drawScene(sc, { scene, phase, weather });
                const st = stats(sctx);
                report.sceneCount++;
                report.sceneMinAvg = Math.min(report.sceneMinAvg, st.avg);
                report.sceneMinNonzero = Math.min(report.sceneMinNonzero, st.nonzero);
              } catch (e) {
                report.sceneErrors.push(`${scene}/${phase}/${weather}: ${e.message}`);
              }
            }
          }
        }
        try {
          scenes.drawTitleScene(sc);
          report.title = stats(sctx);
        } catch (e) {
          report.sceneErrors.push('title: ' + e.message);
        }
        const cc = document.createElement('canvas');
        cc.width = 96; cc.height = 128;
        const cctx = cc.getContext('2d', { willReadFrequently: true });
        const hash = (arr) => { let h = 2166136261; for (let i = 0; i < arr.length; i += 13) { h ^= arr[i]; h = Math.imul(h, 16777619); } return h >>> 0; };
        const draw = (outfit, label) => {
          try {
            chars.renderCharacter(cc, outfit);
            const d = cctx.getImageData(0, 0, 96, 128).data;
            let alpha = 0; let sum = 0;
            for (let i = 0; i < d.length; i += 4) {
              if (d[i + 3] > 40) { alpha++; sum += d[i] + d[i + 1] + d[i + 2]; }
            }
            if (alpha < 420) report.charErrors.push(`${label}: 可见像素过少 ${alpha}`);
            report.charCount++;
            report.charMinAlpha = Math.min(report.charMinAlpha, alpha);
            return hash(d);
          } catch (e) {
            report.charErrors.push(`${label}: ${e.message}`);
            return 0;
          }
        };
        const robeHashes = new Set();
        for (const item of data.ALL_ITEMS) {
          const h = draw({ ...data.DEFAULT_OUTFIT, [item.slot]: item.id }, item.id);
          if (item.slot === 'robe') robeHashes.add(h);
        }
        report.uniqueRobes = robeHashes.size;
        const presetHashes = new Set();
        for (const preset of data.PRESETS) presetHashes.add(draw(preset.outfit, preset.id));
        report.uniquePresets = presetHashes.size;
        const dyeHashes = new Set();
        for (const dye of data.DYES) dyeHashes.add(draw({ ...data.DEFAULT_OUTFIT, dye: dye.id }, dye.id));
        report.uniqueDyes = dyeHashes.size;
        return report;
      });
      check('6 场景 × 4 相位 × 4 天气 全部可绘制无异常（96 组）', artReport.sceneErrors.length === 0 && artReport.sceneCount === 96, `${artReport.sceneCount}/96; ${artReport.sceneErrors.slice(0, 2).join(' | ')}`);
      check('场景画面非空白且亮度合理', artReport.sceneMinAvg > 12 && artReport.sceneMinNonzero > 600, JSON.stringify({ avg: Math.round(artReport.sceneMinAvg), nz: artReport.sceneMinNonzero }));
      check('标题封面像素画非空白', !!artReport.title && artReport.title.avg > 8 && artReport.title.nonzero > 800, JSON.stringify(artReport.title));
      check('31 件服饰 + 5 预设 + 8 染料全部可渲染且无异常', artReport.charErrors.length === 0 && artReport.charCount === 44, `${artReport.charCount}/44; ${artReport.charErrors.slice(0, 2).join(' | ')}`);
      check('衣袍轮廓/配色彼此可辨（8 种袍 8 种画面）', artReport.uniqueRobes === 8, `unique=${artReport.uniqueRobes}`);
      check('5 套预设造型彼此可辨', artReport.uniquePresets === 5, `unique=${artReport.uniquePresets}`);
      check('8 种染料产生 8 种不同画面', artReport.uniqueDyes === 8, `unique=${artReport.uniqueDyes}`);
      check('美术自检无控制台错误', b3.length === 0, b3.slice(0, 2).join(' | '));
      await c3.close();
    }

    // ============================================================
    section('十、移动端布局（390×844）');
    {
      const mobileSave = game.createInitialState({ name: '苏晚照', originId: 'origin_merchant' });
      mobileSave.day = 3;
      mobileSave.phase = 1;
      mobileSave.silver = 268;
      mobileSave.martial = 24;
      mobileSave.fame = 18;
      mobileSave.chivalry = 16;
      mobileSave.mood = 74;
      mobileSave.tea.level = 2;
      mobileSave.tea.ambience = 2;
      mobileSave.tea.fame = 26;
      mobileSave.claimedChapters = ['ch1', 'ch2'];
      mobileSave.owned.robe.push('robe_rain');
      mobileSave.outfit = { ...game.DEFAULT_OUTFIT, robe: 'robe_rain', dye: 'dye_gold' };
      mobileSave.bounties = game.getDailyBounties(3, false);
      mobileSave.today = { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 268 };
      const c4 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const b4 = [];
      await c4.addInitScript((value) => { try { localStorage.setItem('yanyun-fusheng-save-v1', value); } catch { /* ignore */ } }, JSON.stringify(mobileSave));
      const p4 = await openFresh(c4, b4);
      await p4.screenshot({ path: join(SHOT_DIR, '15-mobile-title.png') });
      await p4.click('#btn-continue');
      await p4.waitForTimeout(900);
      const overflow = await p4.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check('移动端无横向溢出', overflow <= 0, `overflow=${overflow}px`);
      check('移动端底部导航可见', await p4.locator('.mobile-nav').isVisible());
      await p4.screenshot({ path: join(SHOT_DIR, '16-mobile-life.png'), fullPage: true });
      await p4.locator('.mobile-nav [data-tab="wardrobe"]').click();
      await p4.waitForTimeout(600);
      check('移动端衣橱可用', await p4.locator('.view-wardrobe').isVisible());
      await p4.locator('.mobile-nav [data-tab="tea"]').click();
      await p4.waitForTimeout(600);
      check('移动端茶肆可用', await p4.locator('.view-tea').isVisible() && (await p4.locator('.tea-option').count()) === 12);
      await p4.screenshot({ path: join(SHOT_DIR, '17-mobile-tea.png'), fullPage: true });
      check('移动端无控制台错误', b4.length === 0, b4.slice(0, 2).join(' | '));
      await c4.close();
    }

    // ============================================================
    section('十一、受损存档容错');
    {
      const c5 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await c5.addInitScript(() => { try { localStorage.setItem('yanyun-fusheng-save-v1', '{broken json!!'); } catch { /* ignore */ } });
      const b5 = [];
      const p5 = await openFresh(c5, b5);
      check('损坏存档不崩溃，封面正常显示且不出现「续前缘」', await p5.locator('#title-screen').isVisible() && !(await p5.locator('#btn-continue').isVisible()));
      await p5.click('#btn-start');
      await p5.locator('.modal-creation').waitFor({ state: 'visible' });
      check('损坏存档后仍可正常开始新卷', await p5.locator('.modal-creation').isVisible());
      await c5.close();
    }
  } catch (err) {
    failed++;
    console.error('\n[E2E 异常]', err);
    results.push({ name: '未捕获异常', ok: false, detail: String(err) });
  } finally {
    await browser.close().catch(() => {});
    if (serverProc) {
      serverProc.kill('SIGTERM');
      serverProc = null;
    }
  }

  console.log('\n============================================================');
  console.log(`E2E 结果：${results.filter((r) => r.ok).length} 通过 / ${failed} 失败，共 ${results.length} 项`);
  if (failed) {
    console.log('失败项：');
    for (const r of results.filter((x) => !x.ok)) console.log(` - ${r.name}${r.detail ? `：${r.detail}` : ''}`);
  }
  console.log('截图输出：assets/img/e2e/');
  console.log('============================================================');
  process.exitCode = failed ? 1 : 0;
}

run();
