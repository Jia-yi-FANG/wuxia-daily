// 《武侠的日常》v2 · 存档可靠性端到端验收（IndexedDB 主存档 + localStorage 镜像/回退）
// 运行：node tests/e2e-storage.mjs
// 不使用外部依赖；使用本机 Chrome（playwright-core）；4173 无服务时自动启动 server.mjs。
// 每个场景使用独立 browser context，避免污染。
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as wuxia from '../js/wuxia/engine.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const REPORT_DIR = join(ROOT, 'assets', 'img', 'e2e');
const SAVE_KEY = 'wuxia-daily-save-v2';
mkdirSync(REPORT_DIR, { recursive: true });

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

/* ============================================================
   本地服务 / 浏览器
   ============================================================ */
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

/* ============================================================
   测试数据（与真实旧 E2E 一样用 engine 生成 v2 存档）
   ============================================================ */
function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
  };
}
function longSaveJson({ name = '沈听澜', seed = 20261217 } = {}) {
  const state = wuxia.createV2State({ name, seed });
  wuxia.startChangjuan(state);
  const st = memStorage();
  if (!wuxia.saveV2(state, st)) throw new Error('生成测试长卷存档失败');
  return st.getItem(SAVE_KEY);
}
function rushiSaveJson({ name = '云中客', seed = 20261218 } = {}) {
  const state = wuxia.createV2State({ name, seed });
  const st = memStorage();
  if (!wuxia.saveV2(state, st)) throw new Error('生成测试入世卷存档失败');
  return st.getItem(SAVE_KEY);
}
function monthLabelOf(monthIndex) {
  return wuxia.getMonthInfo({ v2: { monthIndex: Number(monthIndex) || 0 } }).label;
}

/* ============================================================
   页面辅助
   ============================================================ */
function attachLogs(page, bucket) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') bucket.push(`[${msg.type()}] ${msg.text().slice(0, 320)}`);
  });
  page.on('pageerror', (err) => bucket.push(`[pageerror] ${err.message}`));
}

async function openFresh(context, bucket = []) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  attachLogs(page, bucket);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(750);
  return page;
}

async function newSeededContext(browser, json, { initScript = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(({ key, state, mode }) => {
    // 只在首次加载时种入 localStorage：同一 tab 的刷新/重载不再覆盖（否则“清空 LS 后刷新”“注入更新 LS”会被种子重置）。
    try {
      if (!sessionStorage.getItem('__wuxia_e2e_seeded__')) {
        localStorage.setItem(key, state);
        sessionStorage.setItem('__wuxia_e2e_seeded__', '1');
      }
    } catch { /* ignore */ }
    if (mode === 'no-idb') {
      try { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); } catch { /* ignore */ }
    }
    if (mode === 'break-setitem') {
      try {
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === key) throw new DOMException('测试：localStorage 配额已满', 'QuotaExceededError');
          return orig.call(this, k, v);
        };
      } catch { /* ignore */ }
    }
    if (mode === 'open-throws') {
      try {
        IDBFactory.prototype.open = function () { throw new DOMException('测试：IndexedDB 被禁用', 'SecurityError'); };
      } catch { /* ignore */ }
    }
    if (mode === 'open-blocked') {
      try {
        IDBFactory.prototype.open = function () {
          const req = {};
          setTimeout(() => { if (typeof req.onblocked === 'function') req.onblocked(); }, 25);
          return req;
        };
      } catch { /* ignore */ }
    }
  }, { key: SAVE_KEY, state: json, mode: initScript });
  return context;
}

async function readSave(page) {
  return page.evaluate((key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }, SAVE_KEY);
}

async function readIdbMeta(page) {
  return page.evaluate(async () => {
    const store = await import(new URL('js/wuxia/storage.js', location.href).href);
    return store.getIdbMeta();
  });
}

/** 直接在页面里用原生 IndexedDB 读取主存档记录（不经过 storage.js），验证记录真实落盘。 */
async function readRawIdbRecord(page) {
  return page.evaluate(() => new Promise((resolve) => {
    let req;
    try { req = indexedDB.open('wuxia-daily', 1); } catch (err) { resolve({ error: String(err) }); return; }
    req.onerror = () => resolve({ error: 'open failed' });
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction('saves', 'readonly');
        const get = tx.objectStore('saves').get('wuxia-daily-save-v2');
        get.onsuccess = () => {
          const rec = get.result || null;
          db.close();
          resolve(rec ? {
            key: rec.key,
            version: rec.version,
            updatedAt: rec.updatedAt,
            savedAt: rec.savedAt,
            hasState: !!rec.state,
            name: rec.state?.name,
            stage: rec.state?.stage,
            monthIndex: rec.state?.v2?.monthIndex,
            npcs: rec.state?.v2?.world?.npcs?.length,
            energy: rec.state?.v2?.energy,
          } : null);
        };
        get.onerror = () => { db.close(); resolve({ error: 'get failed' }); };
      } catch (err) {
        db.close();
        resolve({ error: String(err) });
      }
    };
  }));
}

async function waitForIdb(page, predicate, { timeout = 7000, label = 'IDB 状态' } = {}) {
  const start = Date.now();
  let meta = null;
  while (Date.now() - start < timeout) {
    meta = await readIdbMeta(page);
    try { if (predicate(meta)) return meta; } catch { /* retry */ }
    await sleep(120);
  }
  return meta;
}

async function readTitle(page) {
  return page.evaluate(() => ({
    src: document.getElementById('title-screen')?.dataset.saveSource || '',
    meta: document.getElementById('title-save-meta')?.textContent || '',
    cont: !document.getElementById('btn-continue')?.hidden,
    contDisabled: !!document.getElementById('btn-continue')?.disabled,
  }));
}

async function waitForTitle(page, { source = null, includes = [], timeout = 8000 } = {}) {
  const start = Date.now();
  let info = await readTitle(page);
  while (Date.now() - start < timeout) {
    info = await readTitle(page);
    if ((source === null || info.src === source) && includes.every((t) => info.meta.includes(t))) return info;
    await sleep(120);
  }
  return info;
}

/** 等待 IDB 主存档与 localStorage 镜像一致（name/月数一致且 updatedAt 不小于镜像）。 */
async function waitIdbMatchesLocal(page, { timeout = 7000 } = {}) {
  const start = Date.now();
  let ls = null;
  let meta = null;
  while (Date.now() - start < timeout) {
    ls = await readSave(page);
    meta = await readIdbMeta(page);
    if (ls && meta.hasRecord && !meta.corrupted
      && meta.name === ls.name
      && meta.monthIndex === (Number(ls.v2?.monthIndex) || 0)
      && meta.updatedAt >= (Number(ls.updatedAt) || 0)) {
      return { ls, meta };
    }
    await sleep(150);
  }
  return { ls, meta };
}

async function gotoTitle(page) {
  await page.locator('#brand-home').click();
  await page.locator('#title-screen').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(450);
}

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

async function waitLongGame(page) {
  await page.locator('#wx-life .wx-view').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(1100);
  // 首次进长卷会有内联“三步上手”引导卡：点“先随便逛逛”收起，避免干扰后续操作（也会触发一次 persist）
  const onboardSkip = page.locator('[data-wx-act="onboard-skip"]');
  if (await onboardSkip.count()) {
    await onboardSkip.first().click().catch(() => {});
    await page.waitForTimeout(550);
  }
  await settleWx(page);
}

/** 点击「续前缘」并等待进入长卷（轮询等待状态，不假设异步读档耗时）。 */
async function clickContinueToLong(page) {
  await page.locator('#btn-continue').click();
  await waitLongGame(page);
}

async function readSaveStatus(page) {
  return page.evaluate(() => ({
    text: document.getElementById('save-state-text')?.textContent || '',
    isError: !!document.getElementById('save-state')?.classList.contains('is-error'),
    isSaving: !!document.getElementById('save-state')?.classList.contains('is-saving'),
    toasts: document.getElementById('toasts')?.innerText || '',
  }));
}

/* ============================================================
   主流程
   ============================================================ */
async function run() {
  await ensureServer();
  const browser = await launch();
  const buckets = {};
  const bucketOf = (name) => (buckets[name] = buckets[name] || []);
  try {
    /* ============================================================
       一、首次启动：localStorage 存档迁移进 IndexedDB + 记录结构
       ============================================================ */
    section('一、localStorage 种子迁移进 IndexedDB（记录结构 / 直接查库）');
    {
      const bucket = bucketOf('migrate');
      const seedJson = longSaveJson({ name: '沈听澜', seed: 20261217 });
      const ctx = await newSeededContext(browser, seedJson);
      const page = await openFresh(ctx, bucket);
      const title0 = await readTitle(page);
      check('同步首屏即出现「续前缘」（沿用 localStorage）', title0.cont === true && title0.meta.includes('沈听澜'), JSON.stringify(title0));
      check('同步首屏来源为 localStorage 镜像', title0.src === 'local', title0.src);

      const meta = await waitForIdb(page, (m) => m.hasRecord && m.name === '沈听澜' && m.stage === 'changjuan' && m.npcs >= 330);
      check('首次启动把合法 v2 存档迁移进 IndexedDB（数据库/表/记录 key 正确）',
        meta.available === true && meta.hasRecord === true && meta.dbName === 'wuxia-daily' && meta.storeName === 'saves' && meta.recordKey === SAVE_KEY && meta.recordVersion === 1,
        JSON.stringify({ available: meta.available, hasRecord: meta.hasRecord, dbName: meta.dbName, storeName: meta.storeName, recordKey: meta.recordKey, recordVersion: meta.recordVersion, reason: meta.reason }));
      check('迁移后的 IDB 记录含 state.name / 长卷阶段 / 330 人物 / updatedAt',
        meta.name === '沈听澜' && meta.stage === 'changjuan' && meta.monthIndex === 0 && meta.npcs >= 330 && meta.liveNpcs >= 300 && meta.updatedAt > 0 && meta.savedAt > 0,
        JSON.stringify({ name: meta.name, stage: meta.stage, monthIndex: meta.monthIndex, npcs: meta.npcs, liveNpcs: meta.liveNpcs, updatedAt: meta.updatedAt, savedAt: meta.savedAt }));

      const raw = await readRawIdbRecord(page);
      check('原生 IndexedDB 直接查询：记录 { key, state, updatedAt, version } 真实落盘',
        raw && raw.key === SAVE_KEY && raw.version === 1 && raw.hasState === true && raw.name === '沈听澜' && raw.stage === 'changjuan' && raw.monthIndex === 0 && raw.npcs >= 330 && raw.updatedAt > 0,
        JSON.stringify(raw));
      const ls = await readSave(page);
      check('localStorage 镜像仍保留（键不变、内容一致）', !!ls && ls.name === '沈听澜' && ls.v2?.world?.npcs?.length >= 330, JSON.stringify({ name: ls?.name, npcs: ls?.v2?.world?.npcs?.length }));

      // 续前缘：走异步解析（IDB 与 LS 已一致）
      await clickContinueToLong(page);
      check('「续前缘」进入长卷，角色/姓名正确', (await page.locator('#rail-name').innerText()) === '沈听澜');
      const afterContinue = await waitIdbMatchesLocal(page);
      check('读档后双写：LS 镜像与 IDB 记录时间/状态同步',
        !!afterContinue.ls && afterContinue.meta.hasRecord && afterContinue.meta.updatedAt >= afterContinue.ls.updatedAt && afterContinue.meta.name === '沈听澜',
        JSON.stringify({ lsAt: afterContinue.ls?.updatedAt, idbAt: afterContinue.meta?.updatedAt }));
      await ctx.close();
    }

    /* ============================================================
       二、月结产生新存档 → IDB 更新；清空 LS → 刷新 → 从 IDB 恢复并回写镜像
       ============================================================ */
    section('二、行动/月结后 IDB 更新；清空 localStorage 后从 IDB 恢复');
    {
      const bucket = bucketOf('restore');
      const seedJson = longSaveJson({ name: '沈听澜', seed: 20261217 });
      const ctx = await newSeededContext(browser, seedJson);
      const page = await openFresh(ctx, bucket);
      await waitForIdb(page, (m) => m.hasRecord && m.name === '沈听澜');
      await clickContinueToLong(page);
      const before = await waitIdbMatchesLocal(page);
      check('开局准备：LS 与 IDB 同步（第 1 月）', before.meta.monthIndex === 0 && before.ls?.v2?.monthIndex === 0, JSON.stringify({ lsMonth: before.ls?.v2?.monthIndex, idbMonth: before.meta.monthIndex }));

      // 月结：下个月
      await page.locator('[data-wx-act="next-month"]').click();
      await page.locator('#wx-overlay').waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(700);
      await settleWx(page);
      await page.waitForTimeout(650);
      const month = await waitIdbMatchesLocal(page);
      const monthSave = month.ls;
      const monthMeta = month.meta;
      check('月结产生新存档：localStorage 与 IDB 月数同步推进',
        !!monthSave && monthSave.v2.monthIndex > before.meta.monthIndex && monthMeta.hasRecord && monthMeta.monthIndex === monthSave.v2.monthIndex,
        JSON.stringify({ before: before.meta.monthIndex, lsMonth: monthSave?.v2?.monthIndex, idbMonth: monthMeta?.monthIndex }));
      check('月结后 IDB 记录 updatedAt/状态更新（energy 与镜像一致）',
        monthMeta.updatedAt > before.meta.updatedAt && monthMeta.name === '沈听澜' && monthMeta.npcs >= 330 && monthMeta.energy === monthSave.v2.energy,
        JSON.stringify({ beforeAt: before.meta.updatedAt, afterAt: monthMeta.updatedAt, lsEnergy: monthSave.v2.energy, idbEnergy: monthMeta.energy }));

      // 回封面（触发双写）→ 记录期望值 → 清空 localStorage → 刷新
      await gotoTitle(page);
      const synced = await waitIdbMatchesLocal(page);
      const expected = {
        name: synced.ls.name,
        monthIndex: synced.ls.v2.monthIndex,
        npcs: synced.ls.v2.world.npcs.length,
        liveNpcs: synced.ls.v2.world.npcs.filter((n) => n && n.alive !== false).length,
        energy: synced.ls.v2.energy,
        monthLabel: monthLabelOf(synced.ls.v2.monthIndex),
      };
      check('回封面后双写完成：IDB 与 LS 一致且月数已推进', synced.meta.hasRecord && synced.meta.monthIndex === expected.monthIndex && synced.meta.updatedAt >= (synced.ls.updatedAt || 0), JSON.stringify({ expected, idbAt: synced.meta.updatedAt, lsAt: synced.ls.updatedAt }));

      await page.evaluate((key) => { localStorage.removeItem(key); }, SAVE_KEY);
      check('已清空 localStorage 镜像（模拟镜像丢失）', (await readSave(page)) === null);
      await page.reload({ waitUntil: 'networkidle' });
      // 刷新后：同步首屏无 LS → 隐藏续前缘；IDB 异步恢复后应显示按钮并标记来源
      const titleIdb = await waitForTitle(page, { source: 'idb', includes: ['沈听澜', 'IndexedDB', expected.monthLabel] });
      check('清空 LS 后刷新：异步从 IndexedDB 恢复标题页「续前缘」与元信息',
        titleIdb.src === 'idb' && titleIdb.cont === true && titleIdb.meta.includes('沈听澜') && titleIdb.meta.includes(expected.monthLabel) && titleIdb.meta.includes('本机 IndexedDB'),
        JSON.stringify(titleIdb));
      check('标题页未误报 localStorage 存档（清空后仍仅 IDB 有档）', (await readSave(page)) === null);

      await clickContinueToLong(page);
      check('从 IndexedDB 恢复：角色姓名一致', (await page.locator('#rail-name').innerText()) === expected.name);
      check('从 IndexedDB 恢复：长卷月份一致', (await page.locator('#hud-date').innerText()).includes(expected.monthLabel), await page.locator('#hud-date').innerText());

      // 恢复后 LS 镜像回写
      let mirror = null;
      for (let i = 0; i < 30; i++) {
        mirror = await readSave(page);
        if (mirror) break;
        await sleep(120);
      }
      check('从 IndexedDB 恢复后 localStorage 镜像被回写',
        !!mirror && mirror.name === expected.name && mirror.v2?.monthIndex === expected.monthIndex,
        JSON.stringify({ name: mirror?.name, monthIndex: mirror?.v2?.monthIndex }));
      check('恢复存档的人物数一致（330 人，存活数与 IDB 一致）',
        mirror?.v2?.world?.npcs?.length === expected.npcs && mirror.v2.world.npcs.filter((n) => n && n.alive !== false).length === expected.liveNpcs,
        JSON.stringify({ expectedNpcs: expected.npcs, mirrorNpcs: mirror?.v2?.world?.npcs?.length, expectedLive: expected.liveNpcs }));
      const restoredMeta = await waitForIdb(page, (m) => m.hasRecord && m.name === expected.name && m.monthIndex === expected.monthIndex && m.energy === expected.energy, { label: '恢复后 IDB' });
      check('恢复后 IDB 主存档仍为同一份（name/月数/人物数/精力一致）',
        restoredMeta.hasRecord && restoredMeta.monthIndex === expected.monthIndex && restoredMeta.npcs === expected.npcs && restoredMeta.liveNpcs === expected.liveNpcs && restoredMeta.energy === expected.energy,
        JSON.stringify({ name: restoredMeta.name, monthIndex: restoredMeta.monthIndex, npcs: restoredMeta.npcs, liveNpcs: restoredMeta.liveNpcs, energy: restoredMeta.energy }));
      await ctx.close();
    }

    /* ============================================================
       三、updatedAt 比较：IDB 更新 / LS 更新；损坏 IDB 回退 LS；清 IDB 后从 LS 重建
       ============================================================ */
    section('三、存档比较（updatedAt 更新者优先）、损坏回退与清库回退');
    {
      const bucket = bucketOf('compare');
      const seedJson = longSaveJson({ name: '沈听澜', seed: 20261219 });
      const ctx = await newSeededContext(browser, seedJson);
      const page = await openFresh(ctx, bucket);
      await waitForIdb(page, (m) => m.hasRecord && m.name === '沈听澜');
      await page.waitForTimeout(250);

      // 3a) IDB 严格更新 → 以 IDB 为准
      const idbInject = await page.evaluate(async ({ key }) => {
        const store = await import(new URL('js/wuxia/storage.js', location.href).href);
        const state = JSON.parse(localStorage.getItem(key));
        state.name = 'IDB新档·听澜';
        state.v2.energy = 7;
        state.updatedAt = Date.now() + 60000;
        const ok = await store.saveIdbState(state);
        const meta = await store.getIdbMeta();
        return { ok, name: meta.name, updatedAt: meta.updatedAt, energy: meta.energy, lsName: JSON.parse(localStorage.getItem(key)).name };
      }, { key: SAVE_KEY });
      check('注入：IDB 记录更新（name/updatedAt 更新，LS 仍为旧档）',
        idbInject.ok === true && idbInject.name === 'IDB新档·听澜' && idbInject.updatedAt > 0 && idbInject.energy === 7 && idbInject.lsName === '沈听澜',
        JSON.stringify(idbInject));

      await page.reload({ waitUntil: 'networkidle' });
      const titleIdbNewer = await waitForTitle(page, { source: 'idb', includes: ['IDB新档·听澜', 'IndexedDB'] });
      check('IDB 的 updatedAt 更新时：标题页取 IDB 存档并标注来源',
        titleIdbNewer.src === 'idb' && titleIdbNewer.cont === true && titleIdbNewer.meta.includes('IDB新档·听澜') && titleIdbNewer.meta.includes('本机 IndexedDB'),
        JSON.stringify(titleIdbNewer));
      await clickContinueToLong(page);
      check('IDB updatedAt 更新时：续前缘载入的是 IDB 新档', (await page.locator('#rail-name').innerText()) === 'IDB新档·听澜');
      let synced = await waitIdbMatchesLocal(page);
      check('IDB 新档载入后回写 localStorage 镜像', synced.ls?.name === 'IDB新档·听澜' && synced.meta.name === 'IDB新档·听澜', JSON.stringify({ ls: synced.ls?.name, idb: synced.meta.name }));

      // 3b) localStorage 严格更新 → 以 LS 为准，并覆盖进 IDB
      await gotoTitle(page);
      await waitIdbMatchesLocal(page);
      await page.waitForTimeout(350);
      const lsInject = await page.evaluate((key) => {
        const state = JSON.parse(localStorage.getItem(key));
        state.name = 'LS新档·听澜';
        state.updatedAt = Date.now() + 90000;
        localStorage.setItem(key, JSON.stringify(state));
        return { name: state.name, updatedAt: state.updatedAt };
      }, SAVE_KEY);
      check('注入：localStorage 写入更新档（updatedAt 更新、IDB 仍为旧档）',
        lsInject.name === 'LS新档·听澜' && lsInject.updatedAt > 0 && (await readIdbMeta(page)).name === 'IDB新档·听澜',
        JSON.stringify(lsInject));

      await page.reload({ waitUntil: 'networkidle' });
      const titleLocalNewer = await waitForTitle(page, { source: 'local', includes: ['LS新档·听澜'] });
      check('localStorage 的 updatedAt 更新时：标题页取 LS 存档', titleLocalNewer.src === 'local' && titleLocalNewer.cont === true && titleLocalNewer.meta.includes('LS新档·听澜'), JSON.stringify(titleLocalNewer));
      const migrated = await waitForIdb(page, (m) => m.hasRecord && !m.corrupted && m.name === 'LS新档·听澜' && m.updatedAt === lsInject.updatedAt);
      check('LS 更新时把 localStorage 存档覆盖迁移进 IndexedDB', migrated.hasRecord === true && migrated.name === 'LS新档·听澜' && migrated.updatedAt === lsInject.updatedAt, JSON.stringify({ name: migrated.name, idbAt: migrated.updatedAt, expectedAt: lsInject.updatedAt, corrupted: migrated.corrupted }));
      await clickContinueToLong(page);
      check('LS updatedAt 更新时：续前缘载入的是 LS 新档', (await page.locator('#rail-name').innerText()) === 'LS新档·听澜');

      // 3c) IDB 损坏（未来时间戳的坏记录）→ 回退 LS 并自愈
      await gotoTitle(page);
      await waitIdbMatchesLocal(page);
      await page.waitForTimeout(350);
      const lsBeforeCorrupt = await readSave(page);
      const corrupt = await page.evaluate((key) => new Promise((resolve) => {
        const req = indexedDB.open('wuxia-daily', 1);
        req.onerror = () => resolve({ ok: false, error: 'open failed' });
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('saves', 'readwrite');
            tx.oncomplete = () => { db.close(); resolve({ ok: true }); };
            tx.onerror = () => { db.close(); resolve({ ok: false, error: String(tx.error) }); };
            // 坏 state（版本号正确、时间戳更“新”），必须被识别并忽略
            tx.objectStore('saves').put({ key, state: { broken: true }, updatedAt: Date.now() + 999999, version: 1, savedAt: Date.now() });
          } catch (err) { db.close(); resolve({ ok: false, error: String(err) }); }
        };
      }), SAVE_KEY);
      await sleep(200);
      const corruptMeta = await readIdbMeta(page);
      check('注入损坏的 IDB 记录（结构非法、时间戳更大）', corrupt.ok === true && corruptMeta.corrupted === true && corruptMeta.hasRecord === true, JSON.stringify({ corrupt, corrupted: corruptMeta.corrupted, reason: corruptMeta.reason }));

      await page.reload({ waitUntil: 'networkidle' });
      const titleCorrupt = await waitForTitle(page, { source: 'local', includes: ['LS新档·听澜'] });
      check('IDB 损坏时：标题页回退 localStorage，不显示坏档', titleCorrupt.src === 'local' && titleCorrupt.cont === true && titleCorrupt.meta.includes('LS新档·听澜'), JSON.stringify(titleCorrupt));
      const healed = await waitForIdb(page, (m) => m.hasRecord && !m.corrupted && m.name === 'LS新档·听澜');
      check('损坏的 IDB 记录被合法的 localStorage 存档覆盖修复', healed.hasRecord === true && healed.corrupted === false && healed.name === 'LS新档·听澜', JSON.stringify({ corrupted: healed.corrupted, name: healed.name, reason: healed.reason }));
      check('损坏回退过程中 localStorage 镜像未被破坏', !!lsBeforeCorrupt && (await readSave(page))?.name === 'LS新档·听澜');
      check('IDB 损坏告警已通过 console.warn 输出（不抛到 UI）', bucket.some((x) => x.includes('损坏') && x.includes('已忽略')), bucket.filter((x) => x.includes('损坏')).join(' | ').slice(0, 200));
      await clickContinueToLong(page);
      check('IDB 损坏时：续前缘从 localStorage 恢复成功', (await page.locator('#rail-name').innerText()) === 'LS新档·听澜');

      // 3d) 清除 IDB → 回退 LS；刷新后 LS 重新迁移回 IDB
      await gotoTitle(page);
      await waitIdbMatchesLocal(page);
      await page.waitForTimeout(350);
      const cleared = await page.evaluate(async () => {
        const store = await import(new URL('js/wuxia/storage.js', location.href).href);
        const clearedOk = await store.clearIdbSave();
        return { clearedOk, loaded: await store.loadIdbSave(), meta: await store.getIdbMeta() };
      });
      check('clearIdbSave() 清除主存档并返回 true；loadIdbSave() 返回 null', cleared.clearedOk === true && cleared.loaded === null && cleared.meta.hasRecord === false, JSON.stringify({ cleared: cleared.clearedOk, loaded: cleared.loaded, hasRecord: cleared.meta.hasRecord }));
      await page.reload({ waitUntil: 'networkidle' });
      const titleAfterClear = await waitForTitle(page, { source: 'local', includes: ['LS新档·听澜'] });
      check('IDB 缺失时：标题页仍由 localStorage 恢复「续前缘」', titleAfterClear.src === 'local' && titleAfterClear.cont === true && titleAfterClear.meta.includes('LS新档·听澜'), JSON.stringify(titleAfterClear));
      const remigrated = await waitForIdb(page, (m) => m.hasRecord && m.name === 'LS新档·听澜');
      check('IDB 缺失时：启动自动把 localStorage 存档重新迁移进 IndexedDB', remigrated.hasRecord === true && remigrated.name === 'LS新档·听澜', JSON.stringify({ hasRecord: remigrated.hasRecord, name: remigrated.name }));
      await clickContinueToLong(page);
      check('清库后仍能从 localStorage 恢复入长卷', (await page.locator('#rail-name').innerText()) === 'LS新档·听澜');

      // 3e) localStorage 是坏 JSON → 不迁移、不误报；从 IDB 恢复后修复镜像
      await gotoTitle(page);
      await waitIdbMatchesLocal(page);
      await page.waitForTimeout(350);
      await page.evaluate((key) => { localStorage.setItem(key, '{bad json'); }, SAVE_KEY);
      await page.reload({ waitUntil: 'networkidle' });
      const titleBadLs = await waitForTitle(page, { source: 'idb', includes: ['LS新档·听澜', 'IndexedDB'] });
      check('localStorage 为坏 JSON 时：忽略坏镜像，异步从 IDB 恢复标题页',
        titleBadLs.src === 'idb' && titleBadLs.cont === true && titleBadLs.meta.includes('LS新档·听澜') && titleBadLs.meta.includes('本机 IndexedDB'),
        JSON.stringify(titleBadLs));
      const badMeta = await readIdbMeta(page);
      check('坏 JSON 未被迁移/覆盖进 IDB（主存档仍是合法旧档）', badMeta.hasRecord === true && !badMeta.corrupted && badMeta.name === 'LS新档·听澜', JSON.stringify({ name: badMeta.name, corrupted: badMeta.corrupted }));
      await clickContinueToLong(page);
      const repaired = await readSave(page);
      check('从 IDB 恢复后 localStorage 坏镜像被回写修复', !!repaired && repaired.name === 'LS新档·听澜' && repaired.v2?.world?.npcs?.length >= 330, JSON.stringify({ name: repaired?.name, npcs: repaired?.v2?.world?.npcs?.length }));

      // 3f) storage.js 自检：旧版 v2 字段补全 / 记录版本不符 / 非法 state 拒写
      await waitIdbMatchesLocal(page);
      await page.waitForTimeout(250);
      const compat = await page.evaluate(async ({ key }) => {
        const store = await import(new URL('js/wuxia/storage.js', location.href).href);
        const rawPut = (record) => new Promise((resolve) => {
          const req = indexedDB.open('wuxia-daily', 1);
          req.onerror = () => resolve(false);
          req.onsuccess = () => {
            const db = req.result;
            try {
              const tx = db.transaction('saves', 'readwrite');
              tx.oncomplete = () => { db.close(); resolve(true); };
              tx.onerror = () => { db.close(); resolve(false); };
              tx.objectStore('saves').put(record);
            } catch { db.close(); resolve(false); }
          };
        });
        const base = JSON.parse(localStorage.getItem(key));

        // (1) 旧版 v2：缺少 properties / flags / exPartnerIds（engine.loadV2 会补全，storage 读取也要一致）
        const old = structuredClone(base);
        delete old.v2.player.properties;
        delete old.v2.player.flags;
        delete old.v2.player.exPartnerIds;
        old.name = '旧版字段缺省';
        old.updatedAt = Date.now() + 200000;
        await rawPut({ key, state: old, updatedAt: old.updatedAt, version: 1, savedAt: Date.now() });
        const loadedOld = await store.loadIdbSave();

        // (2) 记录版本不符（version: 2）→ loadIdbSave 必须忽略（console.warn），loadBestSave 回退 LS 并覆盖修复
        const badVer = structuredClone(base);
        badVer.name = '版本不符的记录';
        badVer.updatedAt = Date.now() + 300000;
        await rawPut({ key, state: badVer, updatedAt: badVer.updatedAt, version: 2, savedAt: Date.now() });
        const loadedBadVer = await store.loadIdbSave();
        const metaBadVer = await store.getIdbMeta();
        const best = await store.loadBestSave({ localState: base, localUpdatedAt: base.updatedAt });
        const metaHealed = await store.getIdbMeta();

        // (3) 非法 state 不写入、不破坏现有主存档
        const invalidOk = await store.saveIdbState({ hello: 'world' });
        const metaAfterInvalid = await store.getIdbMeta();

        return {
          old: {
            name: loadedOld?.state?.name,
            properties: Array.isArray(loadedOld?.state?.v2?.player?.properties),
            flags: !!loadedOld?.state?.v2?.player?.flags && typeof loadedOld.state.v2.player.flags === 'object',
            exPartnerIds: Array.isArray(loadedOld?.state?.v2?.player?.exPartnerIds),
          },
          badVer: { loaded: loadedBadVer, corrupted: metaBadVer.corrupted, reason: metaBadVer.reason },
          best: { source: best?.source, name: best?.state?.name, migrated: best?.migrated },
          healed: { name: metaHealed.name, corrupted: metaHealed.corrupted },
          invalidOk,
          afterInvalid: { name: metaAfterInvalid.name, corrupted: metaAfterInvalid.corrupted },
        };
      }, { key: SAVE_KEY });
      check('读取旧版 v2 IDB 记录：补全 properties / flags / exPartnerIds（与 engine.loadV2 一致）',
        compat.old.name === '旧版字段缺省' && compat.old.properties === true && compat.old.flags === true && compat.old.exPartnerIds === true,
        JSON.stringify(compat.old));
      check('记录版本不符（version=2）：loadIdbSave 返回 null 并标记录损坏',
        compat.badVer.loaded === null && compat.badVer.corrupted === true && String(compat.badVer.reason || '').includes('版本不符'),
        JSON.stringify(compat.badVer));
      check('记录版本不符时：loadBestSave 回退 localStorage 并覆盖修复损坏记录',
        compat.best.source === 'local' && compat.best.name === 'LS新档·听澜' && compat.best.migrated === true && compat.healed.corrupted === false && compat.healed.name === 'LS新档·听澜',
        JSON.stringify({ best: compat.best, healed: compat.healed }));
      check('非法 state 拒写（saveIdbState=false），不破坏已有主存档',
        compat.invalidOk === false && compat.afterInvalid.corrupted === false && compat.afterInvalid.name === 'LS新档·听澜',
        JSON.stringify({ invalidOk: compat.invalidOk, afterInvalid: compat.afterInvalid }));
      check('版本不符告警通过 console.warn 输出', bucket.some((x) => x.includes('版本不符')), bucket.filter((x) => x.includes('版本不符')).join(' | ').slice(0, 160));
      await ctx.close();
    }

    /* ============================================================
       四、IndexedDB 不可用 / 打开失败 / 被阻塞：优雅回退 localStorage
       ============================================================ */
    section('四、IndexedDB 不可用 / 打开失败 / 被阻塞：回退 localStorage');
    {
      const cases = [
        { mode: 'no-idb', label: 'indexedDB 不存在', expectWarn: false },
        { mode: 'open-throws', label: 'indexedDB.open 抛错', expectWarn: true },
        { mode: 'open-blocked', label: 'indexedDB.open 被阻塞（onblocked）', expectWarn: true },
      ];
      for (const c of cases) {
        const bucket = bucketOf(`fallback-${c.mode}`);
        const seedJson = longSaveJson({ name: '沈听澜', seed: 20261220 });
        const ctx = await newSeededContext(browser, seedJson, { initScript: c.mode });
        const page = await openFresh(ctx, bucket);
        const title = await readTitle(page);
        check(`${c.label}：标题页同步显示「续前缘」`, title.cont === true && title.meta.includes('沈听澜'), JSON.stringify(title));
        const meta = await waitForIdb(page, (m) => m.supported === false || m.available === false);
        check(`${c.label}：自检报告 IDB 不可用（supported/available=false，不崩溃）`, meta.supported === false || meta.available === false, JSON.stringify({ supported: meta.supported, available: meta.available, reason: meta.reason }));
        await clickContinueToLong(page);
        check(`${c.label}：续前缘回退 localStorage 成功进入长卷`, (await page.locator('#rail-name').innerText()) === '沈听澜');
        const ls = await readSave(page);
        check(`${c.label}：localStorage 镜像保持可读`, !!ls && ls.name === '沈听澜');
        check(`${c.label}：无未捕获异常 / 页面错误`, bucket.filter((x) => x.startsWith('[pageerror]') || /TypeError|ReferenceError/.test(x)).length === 0, bucket.slice(0, 3).join(' | '));
        if (c.expectWarn) {
          check(`${c.label}：仅优雅告警（不抛到 UI）`, bucket.some((x) => x.includes('IndexedDB') && (x.includes('打开') || x.includes('阻塞'))), bucket.slice(0, 2).join(' | '));
        } else {
          check(`${c.label}：无需告警（静默回退）`, bucket.filter((x) => !x.includes('favicon')).length === 0, bucket.slice(0, 2).join(' | '));
        }
        await ctx.close();
      }
    }

    /* ============================================================
       五、旧 E2E 兼容：localStorage 种子入世卷；新建快捷长卷 → 刷新 → 续前缘
       ============================================================ */
    section('五、旧 E2E 兼容（localStorage 种子）与新建快捷长卷');
    {
      // 5a) 入世卷种子（与旧 E2E 的 page.addInitScript 种子方式一致）
      const bucketA = bucketOf('rushi');
      const rushiJson = rushiSaveJson({ name: '云中客', seed: 20261218 });
      const ctxA = await newSeededContext(browser, rushiJson);
      const pageA = await openFresh(ctxA, bucketA);
      const titleA = await readTitle(pageA);
      check('入世卷 LS 种子：标题页显示「入世卷已备」与「续前缘」', titleA.cont === true && titleA.meta.includes('入世卷已备') && titleA.meta.includes('云中客'), JSON.stringify(titleA));
      const metaA = await waitForIdb(pageA, (m) => m.hasRecord && m.name === '云中客' && m.stage === 'rushi');
      check('入世卷 LS 种子：迁移进 IDB（stage=rushi / 330 人物）', metaA.hasRecord === true && metaA.stage === 'rushi' && metaA.monthIndex === 0 && metaA.npcs >= 330, JSON.stringify({ stage: metaA.stage, npcs: metaA.npcs, name: metaA.name }));
      await pageA.locator('#btn-continue').click();
      await pageA.locator('#game-shell').waitFor({ state: 'visible', timeout: 15000 });
      await pageA.waitForTimeout(750);
      check('入世卷 LS 种子：续前缘恢复入世卷（姓名/听雨茶肆）', (await pageA.locator('#rail-name').innerText()) === '云中客' && (await pageA.locator('#life-loc-name').innerText()) === '听雨茶肆', await pageA.locator('#life-loc-name').innerText());
      const lsA = await readSave(pageA);
      check('入世卷 LS 种子：localStorage 仍为旧 E2E 可读格式（stage/name/v2）', !!lsA && lsA.stage === 'rushi' && lsA.name === '云中客' && !!lsA.v2 && !!lsA.profile, JSON.stringify({ stage: lsA?.stage, name: lsA?.name }));
      check('入世卷流程无页面异常', bucketA.filter((x) => x.startsWith('[pageerror]') || /TypeError|ReferenceError/.test(x)).length === 0, bucketA.slice(0, 3).join(' | '));
      await ctxA.close();

      // 5b) 全新 context：快捷入口新建长卷 → 双写 → 刷新 → 续前缘
      const bucketB = bucketOf('newrun');
      const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pageB = await openFresh(ctxB, bucketB);
      check('全新 context：封面无「续前缘」', (await readTitle(pageB)).cont === false);
      await pageB.locator('#btn-quick-long').click();
      await pageB.locator('.modal-creation').waitFor({ state: 'visible' });
      await pageB.fill('#create-name', '云中客');
      await pageB.locator('#create-form button[type="submit"]').click();
      await pageB.locator('.modal-intro').waitFor({ state: 'visible' });
      await pageB.click('[data-intro-start]');
      await pageB.waitForSelector('body[data-stage="long"]', { timeout: 15000 });
      await waitLongGame(pageB);
      const lsNew = await readSave(pageB);
      check('快捷入口新建长卷：localStorage 存档建立（长卷/330 人）', !!lsNew && lsNew.name === '云中客' && lsNew.stage === 'changjuan' && lsNew.v2?.started === true && lsNew.v2?.world?.npcs?.length >= 330, JSON.stringify({ name: lsNew?.name, stage: lsNew?.stage, npcs: lsNew?.v2?.world?.npcs?.length }));
      const metaNew = await waitForIdb(pageB, (m) => m.hasRecord && m.name === '云中客' && m.stage === 'changjuan' && m.npcs >= 330);
      check('快捷入口新建长卷：IDB 主存档同步建立', metaNew.hasRecord === true && metaNew.stage === 'changjuan' && metaNew.monthIndex === 0 && metaNew.name === '云中客', JSON.stringify({ name: metaNew.name, stage: metaNew.stage, monthIndex: metaNew.monthIndex }));
      check('新建流程无页面异常', bucketB.filter((x) => x.startsWith('[pageerror]') || /TypeError|ReferenceError/.test(x)).length === 0, bucketB.slice(0, 3).join(' | '));

      // 刷新后仍能续前缘（模拟旧 E2E 的 reload 行为）
      await pageB.reload({ waitUntil: 'networkidle' });
      await pageB.waitForTimeout(700);
      check('新建后刷新：出现「续前缘」', (await pageB.locator('#btn-continue').isVisible()) === true);
      await clickContinueToLong(pageB);
      check('新建后刷新：续前缘恢复新档', (await pageB.locator('#rail-name').innerText()) === '云中客');
      const afterReload = await waitIdbMatchesLocal(pageB);
      check('新建后刷新：双写状态仍一致', afterReload.meta.hasRecord && afterReload.meta.name === '云中客' && afterReload.meta.monthIndex === (Number(afterReload.ls?.v2?.monthIndex) || 0), JSON.stringify({ lsMonth: afterReload.ls?.v2?.monthIndex, idbMonth: afterReload.meta.monthIndex }));
      await ctxB.close();
    }

    /* ============================================================
       六、localStorage 写入失败但 IndexedDB 成功：不显示“存档失败”，IDB 兜底
       ============================================================ */
    section('六、localStorage 写入失败（QuotaExceeded）但 IDB 成功：不报“存档失败”');
    {
      const bucket = bucketOf('ls-fail');
      const seedJson = longSaveJson({ name: '沈听澜', seed: 20261221 });
      const ctx = await newSeededContext(browser, seedJson, { initScript: 'break-setitem' });
      const page = await openFresh(ctx, bucket);
      await waitForIdb(page, (m) => m.hasRecord && m.name === '沈听澜');
      await clickContinueToLong(page);
      await page.waitForTimeout(600);
      const status0 = await readSaveStatus(page);
      check('LS 写失败 + IDB 成功：读档后存档状态显示“已自动存档”，无“存档失败”', status0.text === '已自动存档' && status0.isError === false && !status0.toasts.includes('存档失败'), JSON.stringify(status0));
      const lsBefore = await readSave(page);
      const before = await waitIdbMatchesLocal(page);
      check('LS 写入被阻断：镜像仍停留在旧种子（updatedAt 未前进），IDB 已更新', !!lsBefore && before.meta.hasRecord && before.meta.updatedAt > (Number(lsBefore.updatedAt) || 0), JSON.stringify({ lsAt: lsBefore?.updatedAt, idbAt: before.meta?.updatedAt }));

      // 月结：LS 写不进去，但 IDB 必须更新；UI 不得报存档失败
      await page.locator('[data-wx-act="next-month"]').click();
      await page.locator('#wx-overlay').waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(700);
      await settleWx(page);
      await page.waitForTimeout(650);
      const monthMeta = await waitForIdb(page, (m) => m.hasRecord && m.monthIndex > before.meta.monthIndex && m.updatedAt > before.meta.updatedAt, { label: 'LS 失败后的 IDB 月结' });
      check('LS 写失败时月结仍写入 IndexedDB（月数推进 / updatedAt 更新）', monthMeta.hasRecord && monthMeta.monthIndex > before.meta.monthIndex && monthMeta.updatedAt > before.meta.updatedAt, JSON.stringify({ beforeMonth: before.meta.monthIndex, afterMonth: monthMeta.monthIndex, beforeAt: before.meta.updatedAt, afterAt: monthMeta.updatedAt }));
      const monthSave = await readSave(page);
      check('LS 写失败：localStorage 镜像仍为旧种子（证明本次仅靠 IDB 落盘）', monthSave?.v2?.monthIndex === lsBefore?.v2?.monthIndex, JSON.stringify({ lsMonth: monthSave?.v2?.monthIndex, expectedOld: lsBefore?.v2?.monthIndex }));
      const status1 = await readSaveStatus(page);
      check('LS 写失败 + IDB 成功：月结后仍不显示“存档失败”', status1.text !== '存档失败' && status1.isError === false && !status1.toasts.includes('存档失败'), JSON.stringify(status1));

      // 回封面：LS 仍写不进，刷新后应凭更新的 IDB 恢复标题页
      await gotoTitle(page);
      const expectedLabel = monthLabelOf(monthMeta.monthIndex);
      const titleIdb = await waitForTitle(page, { source: 'idb', includes: ['沈听澜', 'IndexedDB', expectedLabel] });
      check('LS 写失败时回封面：异步以更新的 IDB 为准，标题页显示最新月份与 IDB 来源',
        titleIdb.src === 'idb' && titleIdb.cont === true && titleIdb.meta.includes(expectedLabel) && titleIdb.meta.includes('本机 IndexedDB'),
        JSON.stringify(titleIdb));
      await page.reload({ waitUntil: 'networkidle' });
      const titleIdb2 = await waitForTitle(page, { source: 'idb', includes: ['沈听澜', 'IndexedDB', expectedLabel] });
      check('LS 写失败后刷新：仍从 IDB 恢复标题页最新存档', titleIdb2.src === 'idb' && titleIdb2.cont === true && titleIdb2.meta.includes(expectedLabel), JSON.stringify(titleIdb2));
      await clickContinueToLong(page);
      check('LS 写失败后从头恢复：载入 IDB 最新月份', (await page.locator('#hud-date').innerText()).includes(expectedLabel), await page.locator('#hud-date').innerText());
      check('LS 写失败流程无未捕获异常 / 页面错误', bucket.filter((x) => x.startsWith('[pageerror]') || /TypeError|ReferenceError/.test(x)).length === 0, bucket.slice(0, 3).join(' | '));
      await ctx.close();
    }

    /* ============================================================
       七、汇总：异常与告警
       ============================================================ */
    section('七、控制台异常汇总');
    const allLogs = Object.entries(buckets).flatMap(([name, arr]) => arr.map((x) => ({ name, x })));
    const pageErrors = allLogs.filter(({ x }) => x.startsWith('[pageerror]') || /TypeError|ReferenceError|Uncaught/.test(x));
    check('所有场景均无未捕获异常 / TypeError / ReferenceError', pageErrors.length === 0, pageErrors.slice(0, 4).map((e) => `${e.name}: ${e.x}`).join(' | '));
    const warnings = allLogs.filter(({ x }) => x.startsWith('[warning]'));
    console.log(`\n控制台 warning 记录（${warnings.length} 条，含预期降级/损坏告警）：`);
    for (const w of warnings.slice(0, 12)) console.log(`  · [${w.name}] ${w.x}`);
  } finally {
    await browser.close();
    if (serverProc) serverProc.kill();
    const summary = { ranAt: new Date().toISOString(), total: results.length, failed, results };
    writeFileSync(join(REPORT_DIR, 'storage-report.json'), JSON.stringify(summary, null, 2));
    console.log(`\n===== 存档 E2E 结果：${results.length - failed} / ${results.length} 通过 =====`);
    if (failed) process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('\n存档 E2E 运行异常：', err);
  process.exitCode = 1;
});
