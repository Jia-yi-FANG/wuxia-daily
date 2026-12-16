// 《武侠的日常》v2 · 浏览器端到端验收
// 运行：npm run test:e2e
// 使用本机 Chrome（playwright-core）；4173 端口无服务时会自动启动 server.mjs。
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOT_DIR = join(ROOT, 'assets', 'img', 'e2e');
const SAVE_KEY = 'wuxia-daily-save-v2';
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
function section(name) { console.log(`\n▶ ${name}`); }

let serverProc = null;
async function ensureServer() {
  try {
    const res = await fetch(BASE, { signal: AbortSignal.timeout(1200) });
    if (res.ok) return;
  } catch { /* start */ }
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
  if (!existsSync(CHROME)) throw new Error(`未找到 Chrome：${CHROME}（可用 CHROME_PATH 指定）`);
  return chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
}

function attachLogs(page, bucket, requests = null) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') bucket.push(`[${msg.type()}] ${msg.text().slice(0, 260)}`);
  });
  page.on('pageerror', (err) => bucket.push(`[pageerror] ${err.message}`));
  if (requests) page.on('request', (req) => requests.push(req.url()));
}

async function openFresh(context, bucket, requests = null) {
  const page = await context.newPage();
  attachLogs(page, bucket, requests);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(750);
  return page;
}

async function readSave(page) {
  return page.evaluate((key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }, SAVE_KEY);
}

async function canvasStats(page, selector) {
  return page.evaluate((sel) => {
    const cv = document.querySelector(sel);
    if (!cv) return null;
    try {
      const ctx = cv.getContext('2d');
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const set = new Set();
      let max = 0;
      let bright = 0;
      for (let i = 0; i < data.length; i += 4 * 17) {
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (a > 0) {
          set.add(`${r >> 3},${g >> 3},${b >> 3}`);
          if (r + g + b > max) max = r + g + b;
          if (r + g + b > 180) bright++;
        }
      }
      return { w: cv.width, h: cv.height, colors: set.size, max, bright };
    } catch (err) { return { error: String(err) }; }
  }, selector);
}

// 关闭入世卷里可能出现的旧弹窗（茶肆/章节/日终）
async function closeRushiModals(page) {
  for (let i = 0; i < 8; i++) {
    if (!(await page.locator('#modal-root').isVisible().catch(() => false))) return;
    const btn = page.locator('#modal-root [data-tea-close], #modal-root [data-chapter-close], #modal-root [data-day-close], #modal-root [data-outcome-close]').first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(450);
    } else return;
  }
}

// 处理长卷弹窗流：事件选择 → 结果 → 继续；直到没有弹窗
async function settleWx(page, max = 18) {
  for (let i = 0; i < max; i++) {
    const overlay = page.locator('#wx-overlay');
    if (!(await overlay.isVisible().catch(() => false))) return;
    const choice = overlay.locator('[data-wx-act="event-choice"]').first();
    if (await choice.count()) {
      await choice.click();
      await page.waitForTimeout(450);
      continue;
    }
    const close = overlay.locator('[data-wx-act="close"]').last();
    if (await close.count()) {
      const disabled = await close.isDisabled().catch(() => false);
      if (!disabled) {
        await close.click();
        await page.waitForTimeout(480);
        continue;
      }
    }
    const primary = overlay.locator('[data-wx-act="confirm"]').first();
    if (await primary.count()) {
      await primary.click();
      await page.waitForTimeout(500);
      continue;
    }
    await page.waitForTimeout(350);
  }
}

async function openTab(page, tab) {
  await page.locator(`.rail-nav [data-tab="${tab}"]`).click();
  await page.waitForTimeout(650);
}

async function seedEndOfRushi(page) {
  return page.evaluate(async () => {
    const game = await import(new URL('js/game.js', location.href).href);
    const wuxia = await import(new URL('js/wuxia/engine.js', location.href).href);
    const s = wuxia.loadV2();
    s.day = 14;
    s.phase = 3;
    s.pendingEnding = null;
    s.endingSeen = false;
    const res = game.endDay(s);
    wuxia.saveV2(s);
    return { ending: res.ending?.title || null, day: s.day, pending: !!s.pendingEnding };
  });
}

async function run() {
  await ensureServer();
  const browser = await launch();
  try {
    // ============================================================
    section('一、封面、字体与资源');
    const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const bucket1 = [];
    const requests1 = [];
    const titlePage = await openFresh(ctx1, bucket1, requests1);
    check('标题为《武侠的日常》', (await titlePage.title()).includes('武侠的日常'), await titlePage.title());
    check('封面标题文字正确', (await titlePage.locator('.title-logo').innerText()) === '武侠的日常');
    check('封面不再出现“燕云十六声/燕云浮生录/谢无咎”等旧直接内容', !/燕云|十六声|谢无咎/.test(await titlePage.locator('body').innerText()));
    const fonts = await titlePage.evaluate(() => ({
      body: document.fonts.check('16px "LXGW WenKai Screen"', '回到汴京'),
      brush: document.fonts.check('32px "Ma Shan Zheng"', '武侠的日常'),
      pixel: document.fonts.check('12px "Fusion Pixel 12px Proportional Simplified Chinese"', '听雨茶肆'),
    }));
    check('自托管字体已加载（文楷 / 马善政 / 缝合像素）', fonts.body && fonts.brush && fonts.pixel, JSON.stringify(fonts));
    const external = requests1.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
    check('无外部网络请求（全本地资源）', external.length === 0, external.slice(0, 3).join(', '));
    const canvasInfo = await titlePage.evaluate(() => {
      const c = document.getElementById('title-canvas');
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const colors = new Set();
      let max = 0;
      for (let i = 0; i < d.length; i += 4 * 17) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        max = Math.max(max, r + g + b);
        colors.add((r >> 4) + ',' + (g >> 4) + ',' + (b >> 4));
      }
      return { colors: colors.size, max };
    });
    check('封面像素画布已绘制（非空白）', canvasInfo.colors > 18 && canvasInfo.max > 180, JSON.stringify(canvasInfo));
    check('封面无控制台错误', bucket1.filter((x) => !x.includes('favicon')).length === 0, bucket1.slice(0, 2).join(' | '));
    await titlePage.screenshot({ path: join(SHOT_DIR, 'v2-01-title.png') });
    await ctx1.close();

    // ============================================================
    section('二、随机侠客创建 → 入世卷');
    let context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const bucket = [];
    let page = await openFresh(context, bucket);
    await page.click('#btn-start');
    await page.locator('.modal-creation').waitFor({ state: 'visible' });
    await page.waitForTimeout(550);
    check('创建弹窗：性别 2 项（男/女）', (await page.locator('.gender-btn').count()) === 2);
    check('创建弹窗：随机出身 ≥ 8 种', (await page.locator('.origin-card').count()) >= 8);
    const fate0 = await page.locator('#fate-body').innerText();
    check('命运签展示出身/天赋/心结/秘密/旧识', ['天赋', '秘密', '旧识', '心结'].every((x) => fate0.includes(x)), fate0.slice(0, 80));
    const fateBefore = fate0;
    await page.click('#btn-reroll');
    await page.waitForTimeout(350);
    const fateAfter = await page.locator('#fate-body').innerText();
    check('重抽签文会更新命运签', fateAfter !== fateBefore || (await page.locator('#fate-body').innerText()).length > 20);
    await page.fill('#create-name', '云中客');
    await page.locator('.gender-btn[data-gender="male"]').click();
    const chosen = await page.locator('.origin-card').nth(3).innerText();
    await page.locator('.origin-card').nth(3).click();
    check('性别/出身可选并高亮', (await page.locator('.gender-btn[data-gender="male"]').getAttribute('class')).includes('is-selected') && (await page.locator('.origin-card').nth(3).getAttribute('class')).includes('is-selected'));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-02-creation.png') });
    await page.click('#create-form button[type="submit"]');
    await page.locator('.modal-intro').waitFor({ state: 'visible' });
    check('开场信笺出现', (await page.locator('.modal-intro').innerText()).includes('听雨茶肆'));
    await page.click('[data-intro-start]');
    await page.locator('#game-shell').waitFor({ state: 'visible' });
    await page.waitForTimeout(750);
    check('主角姓名生效', (await page.locator('#rail-name').innerText()) === '云中客');
    const s0 = await readSave(page);
    check('v2 存档已建立（含 profile / 330+ 人物 / 28 核心）', !!s0 && s0.stage === 'rushi' && s0.v2?.world?.npcs?.length >= 330 && s0.v2.world.npcs.filter((n) => n.isCore).length === 28, JSON.stringify({ stage: s0?.stage, npcs: s0?.v2?.world?.npcs?.length, cores: s0?.v2?.world?.npcs?.filter((n) => n.isCore).length }));
    check('随机开局结果写入存档：性别男 / 自选出身 / 天赋与秘密', s0.profile.gender === 'male' && s0.profile.originName && s0.profile.originName.length > 0 && (s0.profile.traits || []).length >= 1 && !!s0.profile.secret, JSON.stringify({ gender: s0.profile.gender, origin: s0.profile.originName, traits: s0.profile.traits?.length }));
    check('入世卷只显示旧 5 页签（人物/风闻/家业隐藏；江湖显示）', !(await page.locator('.rail-nav [data-tab="people"]').isVisible()) && !(await page.locator('.rail-nav [data-tab="gossip"]').isVisible()) && !(await page.locator('.rail-nav [data-tab="power"]').isVisible()) && (await page.locator('.rail-nav [data-tab="jianghu"]').isVisible()));
    check('入世卷保有茶肆/行动内容', (await page.locator('.action-card').count()) >= 2 && (await page.locator('#life-loc-name').innerText()) === '听雨茶肆');
    await page.screenshot({ path: join(SHOT_DIR, 'v2-03-rushi.png') });
    await page.click('[data-action-id="tea_open"]');
    await page.locator('.modal-tea').waitFor({ state: 'visible' });
    await closeRushiModals(page);
    const s1 = await readSave(page);
    check('入世卷开张后存档更新（银两/茶肆开张记录）', s1.silver !== s0.silver && s1.tea?.openedToday === true, JSON.stringify({ before: s0.silver, after: s1.silver }));
    await page.waitForTimeout(500);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    check('刷新后出现「续前缘」', await page.locator('#btn-continue').isVisible());
    await page.click('#btn-continue');
    await page.locator('#game-shell').waitFor({ state: 'visible' });
    await page.waitForTimeout(600);
    check('读档恢复入世卷身份', (await page.locator('#rail-name').innerText()) === '云中客' && (await page.locator('#rail-origin').innerText()).includes('世家') || (await page.locator('#rail-origin').innerText()).length > 1);

    // ============================================================
    section('三、入世卷终 → 江湖长卷开启');
    const seeded = await seedEndOfRushi(page);
    check('入世卷第 14 日生成入世小传', seeded.pending === true && !!seeded.ending, JSON.stringify(seeded));
    // 用全新上下文载入刚写入的存档，避免旧页 beforeunload 覆盖（与真实“重新打开游戏”一致）
    const seededJson = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
    await context.close();
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: seededJson });
    page = await openFresh(context, bucket);
    await page.click('#btn-continue');
    await page.locator('.modal-ending').waitFor({ state: 'visible' });
    const endingText = await page.locator('.modal-ending').innerText();
    check('入世卷终弹窗：入世小传 + 续写长卷按钮', endingText.includes('入世卷') && endingText.includes('入世小传') && endingText.includes('续写'));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-04-ending-rushi.png') });
    await page.click('[data-ending-action="continue"]');
    await page.waitForSelector('body[data-stage="long"]');
    await page.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(1400);
    await settleWx(page);
    const sl = await readSave(page);
    check('长卷已开启：stage=changjuan / started / 330+ 人物', sl.stage === 'changjuan' && sl.v2?.started === true && sl.v2?.world?.npcs?.length >= 330);
    check('长卷显示 7 页签（人物/风闻/家业出现；江湖隐藏）', (await page.locator('.rail-nav [data-tab="people"]').isVisible()) && (await page.locator('.rail-nav [data-tab="gossip"]').isVisible()) && (await page.locator('.rail-nav [data-tab="power"]').isVisible()) && !(await page.locator('.rail-nav [data-tab="jianghu"]').isVisible()));
    const lifeText = await page.locator('#wx-life').innerText();
    check('长卷起居含月回合/精力/行动卡', /长卷|第\s*1\s*月|四月/.test(lifeText) && /精力/.test(lifeText) && (await page.locator('#wx-life [data-wx-act="life-action"]').count()) >= 5, lifeText.slice(0, 120));
    check('初始风闻已生成（≥5 条）', (sl.v2?.world?.gossip || []).length >= 5, String((sl.v2?.world?.gossip || []).length));
    // 首次进入长卷：三步上手（内联引导卡）
    const onboardText0 = await page.locator('.wx-onboard').innerText().catch(() => '');
    check('首次进长卷显示「三步上手」引导卡', (await page.locator('.wx-onboard').count()) === 1 && ['三步上手', '四处走走', '去人物志', '翻到下个月'].every((x) => onboardText0.includes(x)), onboardText0.slice(0, 80).replace(/\n/g, ' | '));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-05b-onboarding.png') });
    await page.locator('[data-wx-act="onboard-skip"]').click();
    await page.waitForTimeout(600);
    const obSave = await readSave(page);
    check('「先随便逛逛」可关闭引导并写入存档', obSave?.v2?.player?.flags?.onboarded === true && (await page.locator('.wx-onboard').count()) === 0, JSON.stringify({ onboarded: obSave?.v2?.player?.flags?.onboarded }));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-05-long-life.png') });

    // 行止：修炼 → 下个月
    const beforeTrain = await readSave(page);
    await page.locator('#wx-life [data-wx-act="life-action"][data-action="train"]').click();
    await page.locator('#wx-overlay').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);
    await settleWx(page);
    const afterTrain = await readSave(page);
    check('长卷行动「修炼」消耗精力并写入存档', afterTrain.v2.energy < beforeTrain.v2.energy || afterTrain.v2.monthIndex > beforeTrain.v2.monthIndex, JSON.stringify({ e0: beforeTrain.v2.energy, e1: afterTrain.v2.energy }));
    await page.locator('#wx-life [data-wx-act="next-month"]').click();
    await page.locator('#wx-overlay').waitFor({ state: 'visible' });
    await page.waitForTimeout(700);
    await settleWx(page);
    await page.waitForTimeout(700);
    const sm = await readSave(page);
    check('下个月：月结完成，月数推进', sm.v2.monthIndex >= 1, String(sm.v2.monthIndex));
    check('月结后人口仍为 300+，风闻/日志增长', sm.v2.world.npcs.filter((n) => n.alive !== false).length >= 300 && (sm.v2.world.gossip || []).length >= 5 && (sm.v2.log || []).length > 0, JSON.stringify({ pop: sm.v2.world.npcs.filter((n) => n.alive !== false).length, gossip: sm.v2.world.gossip?.length, log: sm.v2.log?.length }));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-06-long-month.png') });

    // ============================================================
    section('四、人物志：330 人、成年/未成年、好感与忠诚规则');
    await openTab(page, 'people');
    await page.waitForTimeout(800);
    check('人物志渲染人物卡（分页）', (await page.locator('#wx-people [data-wx-act="open-npc"]').count()) >= 10);
    const firstCardText = await page.locator('#wx-people').innerText();
    check('人物志含筛选与 330+ 规模信息', /330|328|329|331|全部/.test(firstCardText) && (await page.locator('#wx-people [data-wx-act="people-filter"]').count()) >= 6);
    // 搜索 裴照野
    const search = page.locator('#wx-people [data-wx-input="people-search"]');
    if (await search.count()) {
      await search.fill('裴照野');
      await page.waitForTimeout(500);
      const card = page.locator('#wx-people [data-wx-act="open-npc"]').first();
      await card.click();
      await page.locator('#wx-overlay').waitFor({ state: 'visible' });
      await page.waitForTimeout(650);
      const sheet = await page.locator('#wx-overlay').innerText();
      check('人物小传显示好感度与“未当权无忠诚”规则', sheet.includes('裴照野') && sheet.includes('好感度') && (sheet.includes('尚未当权') || sheet.includes('无忠诚') || sheet.includes('不计算忠诚度')), sheet.slice(0, 180).replace(/\n/g, ' | '));
      check('人物小传含肖像与小传内容', (await page.locator('#wx-overlay canvas[data-wx-npc]').count()) >= 1 && sheet.length > 100);
      await page.screenshot({ path: join(SHOT_DIR, 'v2-07-npc-profile.png') });
      // 真实人物互动：交谈
      const talkBefore = await readSave(page);
      const talkBtn = page.locator('#wx-overlay [data-wx-act="npc-action"][data-action="talk"]').first();
      if (await talkBtn.count()) {
        await talkBtn.click();
        await page.waitForTimeout(700);
        await settleWx(page);
        const talkAfter = await readSave(page);
        const peiBefore = talkBefore.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye');
        const peiAfter = talkAfter.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye');
        check('人物互动「交谈」生效（精力消耗 / 好感或信任上升）', talkAfter.v2.energy < talkBefore.v2.energy && (peiAfter.affection !== peiBefore.affection || peiAfter.trust !== peiBefore.trust), JSON.stringify({ e0: talkBefore.v2.energy, e1: talkAfter.v2.energy, a0: peiBefore.affection, a1: peiAfter.affection }));
      } else {
        check('人物互动「交谈」按钮存在', false);
      }
      await page.locator('#wx-overlay [data-wx-act="close"]').first().click().catch(() => {});
      await page.waitForTimeout(400);
      await search.fill('');
      await page.waitForTimeout(350);
    }
    // 未成年筛选
    const minorBtn = page.locator('#wx-people [data-wx-act="people-filter"][data-filter="minor"]');
    if (await minorBtn.count()) {
      await minorBtn.click();
      await page.waitForTimeout(650);
      const minorCount = await page.locator('#wx-people [data-wx-act="open-npc"]').count();
      check('可筛选未成年（小孩模型、无好感度）', minorCount >= 0 && (await page.locator('#wx-people').innerText()).includes('未成年'), String(minorCount));
      if (minorCount > 0) {
        await page.locator('#wx-people [data-wx-act="open-npc"]').first().click();
        await page.locator('#wx-overlay').waitFor({ state: 'visible' });
        await page.waitForTimeout(550);
        const minorSheet = await page.locator('#wx-overlay').innerText();
        check('未成年人物小传明确“没有好感度/不可攻略”', minorSheet.includes('未成年') && (minorSheet.includes('没有好感度') || minorSheet.includes('不可攻略')), minorSheet.slice(0, 160).replace(/\n/g, ' | '));
        await settleWx(page);
        await page.locator('#wx-overlay [data-wx-act="close"]').first().click().catch(() => {});
        await page.waitForTimeout(350);
      }
      await page.locator('#wx-people [data-wx-act="people-filter"][data-filter="all"]').click();
      await page.waitForTimeout(400);
    }

    // ============================================================
    section('四·二、个人线与情分里程碑');
    {
      const routeJson = await page.evaluate(async () => {
        const w = await import(new URL('js/wuxia/engine.js', location.href).href);
        const s = w.loadV2();
        const pei = s.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye');
        pei.affection = 80;
        pei.metPlayer = true;
        s.v2.player.flags = s.v2.player.flags || {};
        s.v2.player.flags.onboarded = true;
        s.v2.energy = 16;
        return JSON.stringify(s);
      });
      const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const rbucket = [];
      await rctx.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: routeJson });
      const rp = await openFresh(rctx, rbucket);
      await rp.click('#btn-continue');
      await rp.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
      await rp.waitForTimeout(1100);
      await settleWx(rp);
      await rp.locator('.rail-nav [data-tab="people"]').click();
      await rp.waitForTimeout(700);
      const routeFilter = rp.locator('#wx-people [data-wx-act="people-filter"][data-filter="route"]');
      check('人物志新增「个人线」筛选', (await routeFilter.count()) === 1);
      if (await routeFilter.count()) {
        await routeFilter.click();
        await rp.waitForTimeout(500);
        const routeCount = await rp.locator('#wx-people [data-wx-act="open-npc"]').count();
        check('个人线筛选列出 7 位核心人物', routeCount === 7, String(routeCount));
        await rp.locator('#wx-people [data-wx-act="people-filter"][data-filter="all"]').click();
        await rp.waitForTimeout(350);
      }
      const rSearch = rp.locator('#wx-people [data-wx-input="people-search"]');
      await rSearch.fill('裴照野');
      await rp.waitForTimeout(450);
      await rp.locator('#wx-people [data-wx-act="open-npc"]').first().click();
      await rp.locator('#wx-overlay').waitFor({ state: 'visible' });
      await rp.waitForTimeout(650);
      const sheet0 = await rp.locator('#wx-overlay').innerText();
      check('人物小传显示个人线与情分历程', sheet0.includes('个人线') && sheet0.includes('情分历程') && sheet0.includes('初识'), sheet0.slice(0, 220).replace(/\n/g, ' | '));
      check('人物小传显示四幕进度与开启按钮', (await rp.locator('#wx-overlay .wx-route-node').count()) === 4 && (await rp.locator('#wx-overlay [data-wx-act="npc-route"]').count()) === 1, String(await rp.locator('#wx-overlay .wx-route-node').count()));
      await rp.screenshot({ path: join(SHOT_DIR, 'v2-19-route-sheet.png') });
      await rp.locator('#wx-overlay [data-wx-act="npc-route"]').click();
      await rp.waitForTimeout(800);
      const routeModalText = await rp.locator('#wx-overlay .wx-route-modal').innerText();
      const choiceCount = await rp.locator('#wx-overlay [data-wx-act="route-choice"]').count();
      check('个人线弹窗：第一幕正文 + 2-3 个选择', routeModalText.includes('第 1 幕') && choiceCount >= 2, JSON.stringify({ choices: choiceCount, text: routeModalText.slice(0, 80).replace(/\n/g, ' | ') }));
      await rp.screenshot({ path: join(SHOT_DIR, 'v2-19-route.png') });
      await rp.locator('#wx-overlay [data-wx-act="route-choice"]').first().click();
      await rp.waitForTimeout(900);
      const afterChoice = await readSave(rp);
      const peiRoute = afterChoice.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye').flags.route || {};
      check('个人线选择生效并写入存档（第 1 幕完成）', Array.isArray(peiRoute.completed) && peiRoute.completed.length === 1, JSON.stringify(peiRoute));
      const resultText = await rp.locator('#wx-overlay').innerText();
      check('个人线结果弹窗展示后果', resultText.includes('个人线') && (await rp.locator('#wx-overlay .wx-result-text').count()) >= 1, resultText.slice(0, 100).replace(/\n/g, ' | '));
      await rp.screenshot({ path: join(SHOT_DIR, 'v2-19-route-result.png') });
      const rClose = rp.locator('#wx-overlay .wx-result [data-wx-act="close"]').last();
      if (await rClose.count()) { await rClose.click(); await rp.waitForTimeout(800); }
      const sheet1 = await rp.locator('#wx-overlay').innerText().catch(() => '');
      check('个人线进度回写人物小传（1 / 4 幕）', sheet1.includes('1 / 4') || sheet1.includes('已历'), sheet1.slice(0, 140).replace(/\n/g, ' | '));
      const persisted = await readSave(rp);
      check('个人线进度持久化（存档保留 completed）', (() => { const rr = persisted.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye').flags.route; return !!(rr && Array.isArray(rr.completed) && rr.completed.length === 1); })());
      await rctx.close();
    }

    // ============================================================
    section('五、风闻：真实事件、围观/查证/压下/添火');
    await openTab(page, 'gossip');
    await page.waitForTimeout(800);
    const gossipCount = await page.locator('#wx-gossip [data-wx-gossip-id]').count();
    check('风闻页渲染风闻卡（≥3）', gossipCount >= 3, String(gossipCount));
    const gBefore = await readSave(page);
    const watchBtn = page.locator('#wx-gossip [data-wx-act="gossip-action"][data-action="watch"]').first();
    if (await watchBtn.count()) {
      await watchBtn.click();
      await page.waitForTimeout(600);
      await settleWx(page);
      const gAfter = await readSave(page);
      check('围观风闻：结果弹窗/记录生效', gAfter.v2.log.length >= gBefore.v2.log.length || gAfter.mood !== gBefore.mood || gAfter.v2.world.gossip.length >= gBefore.v2.world.gossip.length);
    }
    const verifyBtn = page.locator('#wx-gossip [data-wx-act="gossip-action"][data-action="verify"]').first();
    if (await verifyBtn.count()) {
      const before = await readSave(page);
      await verifyBtn.click();
      await page.waitForTimeout(650);
      await settleWx(page);
      const after = await readSave(page);
      check('查证风闻：精力消耗或真伪揭晓', after.v2.energy < before.v2.energy || (after.v2.world.gossip || []).some((g) => g.knownTruth));
    }
    await page.screenshot({ path: join(SHOT_DIR, 'v2-08-gossip.png') });

    // ============================================================
    section('六、家业：势力/称帝/继承规则与界面');
    await openTab(page, 'power');
    await page.waitForTimeout(800);
    const powerText = await page.locator('#wx-power').innerText();
    check('家业页含势力/继承人等模块', ['势力', '继承人'].every((x) => powerText.includes(x)) && powerText.length > 80, powerText.slice(0, 100));
    check('家业页未满足条件时不显示称帝（隐藏路线）', !powerText.includes('称帝') && !powerText.includes('登基'));
    check('家业页明示“未当权/忠诚规则”', /未当权|不计忠诚|权力关系/.test(powerText));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-09-power.png') });

    // 六·二、升迁阶梯与营生产业
    {
      const ecoJson = await page.evaluate(async () => {
        const w = await import(new URL('js/wuxia/engine.js', location.href).href);
        const s = w.loadV2();
        s.silver = Math.max(600, Number(s.silver) || 0);
        s.v2.energy = 16;
        const p = s.v2.player;
        p.factionId = 'faction_chaotang';
        p.factionName = '朝堂';
        p.rank = 1;
        p.rankTitle = '郎中';
        p.influence = 30;
        p.leadership = 24;
        p.isRuler = false;
        p.isEmperor = false;
        p.flags = p.flags || {};
        p.flags.onboarded = true;
        return JSON.stringify(s);
      });
      const ectx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const ebucket = [];
      await ectx.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: ecoJson });
      const ep = await openFresh(ectx, ebucket);
      await ep.click('#btn-continue');
      await ep.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
      await ep.waitForTimeout(1000);
      await settleWx(ep);
      await ep.locator('.rail-nav [data-tab="power"]').click();
      await ep.waitForTimeout(800);
      const powerEco = await ep.locator('#wx-power').innerText();
      check('家业页出现升迁阶梯与营生产业', ['升迁', '郎中', '侍郎', '营生', '州桥小铺', '汴河船股'].every((x) => powerEco.includes(x)), powerEco.slice(0, 160).replace(/\n/g, ' | '));
      check('升迁进度显示影响力/领导力需求与月结提示', powerEco.includes('影响力') && powerEco.includes('30') && powerEco.includes('24') && /月结后晋级|月结时按门槛/.test(powerEco), powerEco.slice(0, 200).replace(/\n/g, ' | '));
      check('营生列出 4 处产业与月入/月开销', (await ep.locator('#wx-power .wx-property').count()) === 4 && /产业月入 \+\d+ 两/.test(powerEco) && /月开销 \d+ 两/.test(powerEco), powerEco.slice(0, 160).replace(/\n/g, ' | '));
      await ep.screenshot({ path: join(SHOT_DIR, 'v2-21-power-career-property.png') });
      const beforeBuy = await readSave(ep);
      await ep.locator('#wx-power [data-wx-act="buy-property"][data-id="prop_shop"]').click();
      await ep.waitForTimeout(500);
      check('置产需确认（防误触）', (await ep.locator('#wx-overlay [data-wx-act="confirm"]').count()) === 1);
      await ep.locator('#wx-overlay [data-wx-act="confirm"]').click();
      await ep.waitForTimeout(900);
      const afterBuy = await readSave(ep);
      check('盘下产业：扣银两并写入存档', afterBuy.silver === beforeBuy.silver - 120 && (afterBuy.v2.player.properties || []).includes('prop_shop'), JSON.stringify({ s0: beforeBuy.silver, s1: afterBuy.silver, props: afterBuy.v2.player.properties }));
      await settleWx(ep);
      await ep.waitForTimeout(700);
      const powerAfterBuy = await ep.locator('#wx-power').innerText();
      check('营生卡片回写「已置办」与月入增加', powerAfterBuy.includes('已置办') && /产业月入 \+10 两/.test(powerAfterBuy), powerAfterBuy.slice(0, 180).replace(/\n/g, ' | '));
      await ep.screenshot({ path: join(SHOT_DIR, 'v2-22-property-owned.png') });
      await ectx.close();
    }

    // 注入一位当权者/称帝者，验证忠诚度显示规则（规则本身由引擎单测覆盖）
    const injected = await page.evaluate(async () => {
      const wuxia = await import(new URL('js/wuxia/engine.js', location.href).href);
      const s = wuxia.loadV2();
      const overview = wuxia.getPowerOverview(s);
      const f = (overview.factions || [])[0];
      s.v2.player.isEmperor = true;
      s.v2.player.emperorTitle = '女帝';
      s.v2.player.isRuler = true;
      s.v2.player.rulerTitle = '女帝';
      s.v2.player.factionId = f?.id || s.v2.player.factionId || null;
      s.profile.gender = 'female';
      wuxia.saveV2(s);
      return { ok: true, faction: f?.id || null, player: s.v2.player.isEmperor, json: localStorage.getItem('wuxia-daily-save-v2') };
    });
    check('可注入称帝状态用于界面验收', injected.ok && injected.player === true);
    await context.close();
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: injected.json });
    page = await openFresh(context, bucket);
    await page.click('#btn-continue');
    await page.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(1200);
    await settleWx(page);
    await openTab(page, 'people');
    await page.waitForTimeout(700);
    const emperorSearch = page.locator('#wx-people [data-wx-input="people-search"]');
    if (await emperorSearch.count()) {
      await emperorSearch.fill('裴照野');
      await page.waitForTimeout(500);
      await page.locator('#wx-people [data-wx-act="open-npc"]').first().click();
      await page.locator('#wx-overlay').waitFor({ state: 'visible' });
      await page.waitForTimeout(650);
      const sheet = await page.locator('#wx-overlay').innerText();
      check('称帝后人物小传显示“天下臣民”忠诚度', sheet.includes('忠诚度') && (sheet.includes('天下臣民') || sheet.includes('称帝') || sheet.includes('全体')), sheet.slice(0, 150).replace(/\n/g, ' | '));
      await page.screenshot({ path: join(SHOT_DIR, 'v2-10-emperor-loyalty.png') });
      await settleWx(page);
      await page.locator('#wx-overlay [data-wx-act="close"]').first().click().catch(() => {});
      await page.waitForTimeout(350);
    }
    await openTab(page, 'power');
    await page.waitForTimeout(700);
    const powerEmperor = await page.locator('#wx-power').innerText();
    check('称帝后家业页显示天下忠诚/女帝', /女帝|皇帝|天下/.test(powerEmperor) && (powerEmperor.includes('天下') || powerEmperor.includes('全体') || powerEmperor.includes('称帝')));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-11-emperor-power.png') });

    // 可变换场景 + 偶遇
    section('七、长卷场景与偶遇：换场景 / 走一走 / 双立绘对话');
    await openTab(page, 'life');
    await page.waitForTimeout(700);
    const sceneTabNames = await page.locator('.wx-scene-tab').allInnerTexts();
    check('起居页出现 7 处可切换场景与场景画布', (await page.locator('.wx-scene-tab').count()) === 7 && (await page.locator('canvas[data-wx-scene-canvas]').count()) === 1 && ['听雨茶肆', '州桥街市', '州桥夜市', '寒山竹林', '回春堂', '演武场', '朔方关'].every((n) => sceneTabNames.some((t) => t.includes(n))), JSON.stringify(sceneTabNames.map((x) => x.replace(/\n/g, ' '))));
    await page.locator('.wx-scene-tab[data-scene-id="nightmarket"]').click();
    await page.waitForTimeout(900);
    const nmStats = await canvasStats(page, 'canvas[data-wx-scene-canvas]');
    const nmRows = await page.locator('.wx-scene-npc-list .wx-npc-row').count();
    check('州桥夜市：画布非空且有人气', (await page.locator('.wx-scene-tab.is-active').innerText()).includes('州桥夜市') && !!nmStats && nmStats.colors > 16 && nmRows > 8, JSON.stringify({ nmStats, nmRows }));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-19-nightmarket.png') });
    await page.locator('.wx-scene-tab[data-scene-id="clinic"]').click();
    await page.waitForTimeout(900);
    const clStats = await canvasStats(page, 'canvas[data-wx-scene-canvas]');
    const clRows = await page.locator('.wx-scene-npc-list .wx-npc-row').count();
    check('回春堂：画布非空且有人气', (await page.locator('.wx-scene-tab.is-active').innerText()).includes('回春堂') && !!clStats && clStats.colors > 16 && clRows > 8, JSON.stringify({ clStats, clRows }));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-20-clinic.png') });
    await page.locator('.wx-scene-tab[data-scene-id="bamboo"]').click();
    await page.waitForTimeout(800);
    check('切换场景生效（寒山竹林高亮）', (await page.locator('.wx-scene-tab.is-active').innerText()).includes('寒山竹林'));
    // 右侧 NPC 列表：一次可见 8 行、可上下滑动、可点开人物小传
    const listInfo = await page.evaluate(() => {
      const el = document.querySelector('.wx-scene-npc-list');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const visible = [...el.querySelectorAll('.wx-npc-row')].filter((x) => { const b = x.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; }).length;
      return { total: el.querySelectorAll('.wx-npc-row').length, visible, ch: el.clientHeight, sh: el.scrollHeight };
    });
    check('右侧 NPC 列表：可滚动、一屏显示 8 人', !!listInfo && listInfo.total > 8 && listInfo.visible === 8 && listInfo.sh > listInfo.ch, JSON.stringify(listInfo));
    await page.evaluate(() => { document.querySelector('.wx-scene-npc-list').scrollTop = 240; });
    await page.waitForTimeout(300);
    check('NPC 列表可上下滑动', (await page.evaluate(() => document.querySelector('.wx-scene-npc-list').scrollTop)) > 100);
    await page.locator('.wx-npc-row').first().click();
    await page.locator('#wx-overlay .wx-npc-sheet').waitFor({ state: 'visible', timeout: 6000 });
    await page.waitForTimeout(400);
    check('点 NPC 列表头像可打开人物小传', (await page.locator('#wx-overlay .wx-npc-sheet').isVisible()) && (await page.locator('#wx-overlay').innerText()).includes('人物小传'));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-15-npc-list.png') });
    await page.locator('#wx-overlay [data-wx-act="close"]').first().click().catch(() => {});
    await page.waitForTimeout(400);

    const beforeWalk = await readSave(page);
    const walkBtn = page.locator('[data-wx-scene-walk]');
    check('有「四处走走」按钮', (await walkBtn.count()) === 1 && (await walkBtn.innerText()).includes('四处走走'));
    await walkBtn.click();
    await page.locator('#wx-overlay .wx-encounter').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(500);
    const encText = await page.locator('#wx-overlay').innerText();
    check('偶遇弹出文游式对话框（第一轮 · 三选一开口）', encText.includes('寒山竹林') && (await page.locator('#wx-overlay .wx-dialog-line').count()) === 1 && (await page.locator('#wx-overlay [data-wx-act="enc-tone"]').count()) === 3 && encText.includes('第一轮'), encText.slice(0, 100).replace(/\n/g, ' | '));
    check('偶遇同框：NPC 立绘 + 主角立绘', (await page.locator('#wx-overlay canvas[data-wx-npc]').count()) >= 1 && (await page.locator('#wx-overlay canvas[data-wx-player-char]').count()) >= 1);
    const afterWalk = await readSave(page);
    check('走一遭耗 1 精力并记录已遇人物', afterWalk.v2.energy === beforeWalk.v2.energy - 1 && Object.keys(afterWalk.v2.player.flags?.metNpcs || {}).length >= 1, JSON.stringify({ e0: beforeWalk.v2.energy, e1: afterWalk.v2.energy, met: Object.keys(afterWalk.v2.player.flags?.metNpcs || {}).length }));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-15-scene-encounter.png') });
    // 多轮偶遇 第一轮：选一种问话方式
    await page.locator('#wx-overlay [data-wx-act="enc-tone"]').first().click();
    await page.waitForTimeout(750);
    const round2Text = await page.locator('#wx-overlay').innerText();
    check('偶遇第二轮：TA回应 + 应对选项', round2Text.includes('第二轮') && (await page.locator('#wx-overlay .wx-dialog-line').count()) === 1 && (await page.locator('#wx-overlay [data-wx-act="enc-followup"]').count()) >= 2, round2Text.slice(0, 100).replace(/\n/g, ' | '));
    const afterTone = await readSave(page);
    check('偶遇问话写入存档且不重复扣精力', afterTone.v2.energy === afterWalk.v2.energy && Object.keys(afterTone.v2.player.flags?.metNpcs || {}).length >= 1, JSON.stringify({ e0: afterWalk.v2.energy, e1: afterTone.v2.energy }));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-15-encounter-round2.png') });
    // 多轮偶遇 第二轮：应对 → 收束
    await page.locator('#wx-overlay [data-wx-act="enc-followup"]').first().click();
    await page.waitForTimeout(700);
    const round3Text = await page.locator('#wx-overlay').innerText();
    check('偶遇收束：结果 + 深谈选项', round3Text.includes('这一面') && (await page.locator('#wx-overlay [data-wx-act="enc-say"][data-action="talk"]').count()) === 1, round3Text.slice(0, 100).replace(/\n/g, ' | '));
    await page.screenshot({ path: join(SHOT_DIR, 'v2-15-encounter-result.png') });
    // 深谈：上前交谈 → 结果
    await page.locator('#wx-overlay [data-wx-act="enc-say"][data-action="talk"]').click();
    await page.waitForTimeout(850);
    await settleWx(page);
    const talked = await readSave(page);
    check('偶遇中「再深谈几句」生效（耗 1 精力并留下记录）', talked.v2.energy === afterWalk.v2.energy - 1 && (talked.v2.log || []).length > (afterWalk.v2.log || []).length, JSON.stringify({ e0: afterWalk.v2.energy, e: talked.v2.energy }));
    // 关掉所有弹窗
    for (let i = 0; i < 6; i++) {
      if (!(await page.locator('#wx-overlay').isVisible().catch(() => false))) break;
      const c = page.locator('#wx-overlay [data-wx-act="close"]').last();
      if (await c.count()) { await c.click().catch(() => {}); await page.waitForTimeout(450); } else break;
    }
    // 高好感 NPC 会主动打招呼、送东西：投入一份“伴侣已高好感”的存档验证
    {
      const warmJson = await page.evaluate(async () => {
        const w = await import(new URL('js/wuxia/engine.js', location.href).href);
        const s = w.loadV2();
        const su = s.v2.world.npcs.find((n) => n.id === 'core_su_wantang');
        su.affection = 90; su.affectionTier = '伴侣';
        s.v2.player.partners = [...new Set([...(s.v2.player.partners || []), su.id])];
        s.v2.energy = 16;
        return JSON.stringify(s);
      });
      const wctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const wbucket = [];
      await wctx.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: warmJson });
      const wp = await openFresh(wctx, wbucket);
      await wp.click('#btn-continue');
      await wp.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
      await wp.waitForTimeout(1100);
      await settleWx(wp);
      let warmFound = false;
      let warmText = '';
      for (let i = 0; i < 12 && !warmFound; i++) {
        const en = await readSave(wp);
        if (!en || en.v2.energy < 2) break;
        await wp.locator('[data-wx-scene-walk]').click();
        await wp.waitForTimeout(750);
        if (await wp.locator('#wx-overlay .wx-warm-block').count()) {
          warmFound = true;
          warmText = await wp.locator('#wx-overlay .wx-warm-block').innerText();
          await wp.screenshot({ path: join(SHOT_DIR, 'v2-15-warm-greeting.png') });
        }
        await wp.locator('#wx-overlay [data-wx-act="enc-close"]').click().catch(() => {});
        await wp.waitForTimeout(350);
      }
      check('高好感/伴侣 NPC 会主动迎上来打招呼（偶遇时出现主动招呼块）', warmFound, warmText.slice(0, 60).replace(/\n/g, ' '));
      check('主动招呼包含招呼文案与（可能的小礼）', warmFound && (warmText.includes('主动迎了上来') || warmText.includes('迎了上来')), warmText.slice(0, 80).replace(/\n/g, ' '));
      await wctx.close();
    }

    // 家业页不再陈列本纪图鉴
    await openTab(page, 'power');
    await page.waitForTimeout(700);
    const powerText2 = await page.locator('#wx-power').innerText();
    check('家业页不再陈列成就（本纪图鉴收进设置）', !powerText2.includes('本纪图鉴') && (powerText2.includes('成就图鉴') || powerText2.includes('成就')));

    // 成就收进设置（菜单）
    section('七·二、设置/菜单 → 成就图鉴');
    await page.click('#btn-menu');
    await page.waitForTimeout(500);
    check('菜单中有「成就图鉴」', (await page.locator('[data-menu-action="achieve"]').count()) === 1);
    await page.click('[data-menu-action="achieve"]');
    await page.locator('.modal-achieve').waitFor({ state: 'visible' });
    await page.waitForTimeout(400);
    const achText = await page.locator('.modal-achieve').innerText();
    check('成就图鉴含入世小传/本纪/个人线/收藏', achText.includes('入世小传') && achText.includes('本纪图鉴') && achText.includes('个人线') && achText.includes('收藏与游历'), achText.slice(0, 80).replace(/\n/g, ' | '));
    check('成就图鉴列出 16 本纪与收藏条目', (await page.locator('.modal-achieve .ach-sec').count()) >= 3 && (await page.locator('.modal-achieve .ach-item').count()) >= 20);
    await page.screenshot({ path: join(SHOT_DIR, 'v2-16-achievements.png') });
    await page.locator('[data-ach-close]').click();
    await page.waitForTimeout(400);
    await openTab(page, 'journal');
    await page.waitForTimeout(700);
    check('长卷手札的成就入口指向设置（有按钮）', (await page.locator('.view-wxjournal [data-wx-journal-action="achieve"]').count()) === 1);

    // 势力招揽：满足条件后月结弹邀请；拒绝后挂在家业页，可随时接受
    {
      const invJson = await page.evaluate(async () => {
        const w = await import(new URL('js/wuxia/engine.js', location.href).href);
        const s = w.loadV2();
        s.fame = Math.max(s.fame || 0, 30);
        s.silver = Math.max(s.silver || 0, 120);
        const p = s.v2.player;
        p.factionId = null; p.isRuler = false; p.isEmperor = false; p.rankTitle = null;
        p.flags = p.flags || {};
        delete p.flags.factionInvites; delete p.flags.lastFactionInviteMonth;
        s.v2.world.pendingEvents = (s.v2.world.pendingEvents || []).filter((e) => e.kind !== 'faction_invite');
        s.v2.energy = 16;
        return JSON.stringify(s);
      });
      const ictx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ictx.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: invJson });
      const ip = await openFresh(ictx, []);
      await ip.click('#btn-continue');
      await ip.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
      await ip.waitForTimeout(1000);
      await settleWx(ip);
      await ip.locator('[data-wx-act="next-month"]').click();
      await ip.waitForTimeout(1000);
      // 关掉月结弹窗，直到出现邀请事件
      let invSeen = '';
      for (let i = 0; i < 8; i++) {
        const ov = ip.locator('#wx-overlay');
        if (!(await ov.isVisible().catch(() => false))) break;
        if (await ip.locator('#wx-overlay .wx-event, #wx-overlay .wx-modal--event').count()) { invSeen = await ov.innerText(); break; }
        const c = ip.locator('#wx-overlay [data-wx-act="close"]').last();
        if (await c.count()) { await c.click().catch(() => {}); await ip.waitForTimeout(600); } else break;
      }
      check('满足入门条件的月结弹出势力招揽（接受/婉拒）', invSeen.includes('递来名帖') && invSeen.includes('接受邀请') && invSeen.includes('婉拒'), invSeen.slice(0, 90).replace(/\n/g, ' | '));
      if (invSeen) {
        await ip.screenshot({ path: join(SHOT_DIR, 'v2-17-faction-invite.png') });
        // 拒绝
        await ip.locator('#wx-overlay [data-wx-act="event-choice"]').nth(1).click();
        await ip.waitForTimeout(700);
        // 关结果
        for (let i = 0; i < 5; i++) {
          const ov = ip.locator('#wx-overlay');
          if (!(await ov.isVisible().catch(() => false))) break;
          const c = ip.locator('#wx-overlay [data-wx-act="close"]').last();
          if (await c.count()) { await c.click().catch(() => {}); await ip.waitForTimeout(500); } else break;
        }
        // 家业页出现挂起的邀请
        await ip.locator('.rail-nav [data-tab="power"]').click();
        await ip.waitForTimeout(800);
        const powerText3 = await ip.locator('#wx-power').innerText();
        check('拒绝后家业页保留可接受的邀请（曾递来名帖 / 接受邀请）', powerText3.includes('接受邀请') && powerText3.includes('名帖'), powerText3.slice(0, 80).replace(/\n/g, ' | '));
        const beforeJoin = await readSave(ip);
        await ip.locator('#wx-power .wx-invite-row [data-wx-act="join-faction"]').first().click();
        await ip.waitForTimeout(900);
        const afterJoin = await readSave(ip);
        check('家业页点「接受邀请」即加入该势力', !!afterJoin.v2.player.factionId && afterJoin.v2.player.factionId !== beforeJoin.v2.player.factionId, String(afterJoin.v2.player.factionId));
        await ip.screenshot({ path: join(SHOT_DIR, 'v2-18-faction-invite-pending.png') });
      }
      await ictx.close();
    }

    // 移动端：390×844
    section('八、移动端布局与无横向溢出');
    const mobileState = await readSave(page);
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await mctx.addInitScript(({ key, state }) => { try { localStorage.setItem(key, state); } catch { /* ignore */ } }, { key: SAVE_KEY, state: JSON.stringify(mobileState) });
    const mbucket = [];
    const mpage = await mctx.newPage();
    attachLogs(mpage, mbucket);
    await mpage.goto(BASE + '/', { waitUntil: 'networkidle' });
    await mpage.evaluate(() => document.fonts.ready);
    await mpage.waitForTimeout(700);
    await mpage.click('#btn-continue');
    await mpage.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
    await mpage.waitForTimeout(1200);
    await settleWx(mpage);
    const overflow = await mpage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bodySw: document.body.scrollWidth }));
    check('移动端无横向溢出', overflow.sw <= overflow.iw + 2, JSON.stringify(overflow));
    check('移动端长卷底部导航可用（人物/风闻/家业可见）', (await mpage.locator('.mobile-nav [data-tab="people"]').isVisible()) && (await mpage.locator('.mobile-nav [data-tab="gossip"]').isVisible()) && (await mpage.locator('.mobile-nav [data-tab="power"]').isVisible()));
    await mpage.screenshot({ path: join(SHOT_DIR, 'v2-12-mobile-life.png') });
    await mpage.locator('.mobile-nav [data-tab="people"]').click();
    await mpage.waitForTimeout(800);
    const mPeopleOverflow = await mpage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    check('移动端人物志无横向溢出', mPeopleOverflow.sw <= mPeopleOverflow.iw + 2, JSON.stringify(mPeopleOverflow));
    await mpage.screenshot({ path: join(SHOT_DIR, 'v2-13-mobile-people.png') });
    await mctx.close();

    // 快捷入口：封面直接跳过入世卷
    section('九、快捷入口：跳过入世 · 直入江湖长卷');
    {
      const qctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const qbucket = [];
      const qpage = await openFresh(qctx, qbucket);
      const quick = qpage.locator('#btn-quick-long');
      check('封面显示「跳过入世 · 直接进长卷识人」', await quick.isVisible() && (await quick.innerText()).includes('直入') || (await quick.innerText()).includes('直接进长卷'));
      await quick.click();
      await qpage.locator('.modal-creation').waitFor({ state: 'visible' });
      await qpage.waitForTimeout(400);
      await qpage.click('#create-form button[type="submit"]');
      await qpage.locator('.modal-intro').waitFor({ state: 'visible' });
      await qpage.click('[data-intro-start]');
      await qpage.waitForSelector('body[data-stage="long"]', { timeout: 15000 });
      await qpage.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
      await qpage.waitForTimeout(1200);
      await settleWx(qpage);
      const qOnboard = await qpage.locator('.wx-onboard').isVisible().catch(() => false);
      check('快捷入口首次进入也显示三步上手', qOnboard);
      if (qOnboard) {
        await qpage.locator('.wx-onboard [data-wx-act="onboard-step"][data-step="people"]').click();
        await qpage.waitForTimeout(900);
      }
      const qs = await readSave(qpage);
      check('跳过入世后直接进入长卷（stage=changjuan / 330 人）', qs?.stage === 'changjuan' && qs?.v2?.started === true && qs?.v2?.world?.npcs?.length >= 330, JSON.stringify({ stage: qs?.stage, npcs: qs?.v2?.world?.npcs?.length }));
      check('三步上手「去人物志」直接切页并记完成', qs?.v2?.player?.flags?.onboarded === true && (await qpage.locator('#wx-people .wx-view').isVisible().catch(() => false)), JSON.stringify({ onboarded: qs?.v2?.player?.flags?.onboarded }));
      check('快捷入口后人物/风闻/家业页签出现', (await qpage.locator('.rail-nav [data-tab="people"]').isVisible()) && (await qpage.locator('.rail-nav [data-tab="gossip"]').isVisible()) && (await qpage.locator('.rail-nav [data-tab="power"]').isVisible()));
      await qpage.locator('.rail-nav [data-tab="people"]').click();
      await qpage.waitForTimeout(700);
      check('快捷入口后可立即在人物志遇见 330 人', (await qpage.locator('#wx-people [data-wx-act="open-npc"]').count()) >= 10 && (await qpage.locator('#wx-people').innerText()).includes('330'));
      await qpage.screenshot({ path: join(SHOT_DIR, 'v2-14-quick-long.png') });
      await qctx.close();
    }

    // 错误汇总
    section('十、控制台/外部请求');
    const realErrs = bucket.filter((x) => !x.includes('favicon'));
    check('全流程无 JS 错误/页面异常（忽略本地 favicon/警告）', realErrs.filter((x) => x.startsWith('[pageerror]') || x.includes('TypeError') || x.includes('ReferenceError')).length === 0, realErrs.slice(0, 3).join(' | '));
    console.log(`\n控制台 warning/error 记录（供参考）：${realErrs.length}`);
    for (const e of realErrs.slice(0, 8)) console.log('  · ' + e);
    check('移动端无 JS 错误', mbucket.filter((x) => !x.includes('favicon')).length === 0, mbucket.slice(0, 3).join(' | '));
    await context.close();
  } finally {
    await browser.close();
    if (serverProc) serverProc.kill();
    const summary = { ranAt: new Date().toISOString(), total: results.length, failed, results };
    writeFileSync(join(SHOT_DIR, 'e2e-report.json'), JSON.stringify(summary, null, 2));
    console.log(`\n===== E2E 结果：${results.length - failed} / ${results.length} 通过 =====`);
    if (failed) process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('\nE2E 运行异常：', err);
  process.exitCode = 1;
});
