// 《武侠的日常》界面与交互控制
// 数据与规则全部来自 data.js / game.js；人物与场景由 characters.js / scenes.js 绘制。
import * as data from './data.js';
import * as game from './game.js';
import { audio } from './audio.js';
import { drawScene, drawTitleScene } from './scenes.js';
import { renderCharacter } from './characters.js';
import * as wuxia from './wuxia/engine.js';
import { getPlayerLook } from './wuxia/player-look.js';
import * as saveStore from './wuxia/storage.js';
import { initWuxiaUI, renderWuxiaTab } from './wuxia-ui.js';

/* ============================================================
   基础工具
   ============================================================ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function toCn(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v <= 10) return CN_NUM[v];
  if (v < 20) return `十${v % 10 ? CN_NUM[v % 10] : ''}`;
  if (v < 100) {
    const tens = Math.floor(v / 10);
    const ones = v % 10;
    return `${CN_NUM[tens]}十${ones ? CN_NUM[ones] : ''}`;
  }
  return String(v);
}

const ORIGIN_SEALS = { origin_scholar: '书', origin_border: '刀', origin_merchant: '算' };
const RANDOM_NAMES = ['沈听澜', '谢知微', '燕归鸿', '苏晚照', '陆沉舟', '柳惊春', '温如玉', '叶知秋', '程雪衣', '江晚舟', '白景行', '宋青禾'];
const CHAPTER_QUOTES = {
  ch1: '炉火初燃，茶烟袅袅。听雨茶肆的故事，从这一盏开始。',
  ch2: '衣袂生风，眉目生光。',
  ch3: '剑锋初试，霜寒未露。',
  ch4: '一诺既出，风雨不辞。',
  ch5: '朔方关外，故人已候多时。',
  ch6: '十四日浮生，尽在此卷。',
};
const CHAPTER_NUM = ['壹', '贰', '叁', '肆', '伍', '陆'];

const DELTA_META = {
  silver: { label: '银两' },
  energy: { label: '体力' },
  mood: { label: '心情' },
  martial: { label: '武学' },
  fame: { label: '名望' },
  chivalry: { label: '侠义' },
  teaFame: { label: '茶肆声望' },
};

const RAIL_STATS = [
  { key: 'energy', label: '体力', max: 100, color: '#d6b26c' },
  { key: 'mood', label: '心情', max: 100, color: '#d08570' },
  { key: 'martial', label: '武学', max: 100, color: '#86a3af' },
  { key: 'fame', label: '名望', max: 100, color: '#a3b791' },
  { key: 'chivalry', label: '侠义', max: 100, color: '#cf6a4e' },
  { key: 'charm', label: '风华', max: 60, color: '#e4c789' },
];

const SLOT_DESCS = {
  robe: '衣袍是一身风骨的底色。',
  cloak: '外氅一披，风雨与目光都挡在身外。',
  hair: '发冠束起，眉目便有了精神。',
  face: '面饰半掩，留三分神秘给自己。',
  weapon: '兵刃在手，江湖便有了分量。',
  dye: '染坊八色，为衣饰换一段心情。',
};

const TAB_META = {
  life: { name: '起居', seal: '居' },
  wardrobe: { name: '衣橱', seal: '衣' },
  tea: { name: '茶肆', seal: '茶' },
  people: { name: '人物', seal: '人' },
  gossip: { name: '风闻', seal: '闻' },
  power: { name: '家业', seal: '业' },
  jianghu: { name: '江湖', seal: '江' },
  journal: { name: '手札', seal: '札' },
};
const TAB_ORDER_RUSHI = ['life', 'wardrobe', 'tea', 'jianghu', 'journal'];
const TAB_ORDER_LONG = ['life', 'wardrobe', 'tea', 'people', 'gossip', 'power', 'journal'];
const isLongStage = (s = state) => s?.stage === 'changjuan';

const HELP_ITEMS = [
  { seal: '卷', title: '入世卷 · 十四日', text: '侠客随机开局：摇一签出身、天赋、心结、秘密与旧识，可重抽或自选出身。十四日晨午暮夜，茶肆、衣橱、悬赏；第十四日评定「入世小传」，续写进入江湖长卷。' },
  { seal: '长', title: '江湖长卷 · 月回合', text: '一月一回合，每月 16 点精力；修炼、开张、行侠、拜访、吃瓜、理政、陪伴。「下个月」结算 330+ 人的婚育、升迁、死亡、风闻与你的年龄。<b>想立刻见人</b>：封面点「跳过入世 · 直接进长卷识人」。' },
  { seal: '人', title: '人物 · 330 人', text: '28 位核心 + 300 余位居民，各有年龄、出身、身份、势力、性格与秘密。18 岁成年后可恋爱婚育、可攻略，不限性别；18 岁以下为小孩模型、不可攻略。可多位暧昧/伴侣，有心人会吃醋。' },
  { seal: '忠', title: '好感与忠诚', text: '好感是恋爱/私交数值，18+ 成人都拥有。忠诚是权力数值：当权后仅权力关系者有，称帝后全体 NPC 都有，失势后清空。高好感 ≠ 高忠诚。' },
  { seal: '闻', title: '风闻 · 吃瓜', text: '风闻由真实关系与事件生成，有真有假；围观、查证、压下、添火。' },
  { seal: '业', title: '家业 · 当权与称帝', text: '九大势力可加入、接掌（掌门/帮主/盟主/权臣/帝师…）；条件足够可称帝（女帝/男帝），之后仍有后宫、皇储、宫变、传位。偏心会招来弹劾、逼宫。' },
  { seal: '继', title: '继承人 · 换代', text: '子嗣、弟子、宗室可立；16 可立、18 可继位。退隐、身故或被推翻后由继承人接棒，可玩多代；无继承人则衣钵失传/国祚旁落。' },
  { seal: '衣', title: '衣橱与身份', text: '31 件衣饰、8 色染坊、5 套预设；不同身份按身份、品阶、年龄着装，18 岁成年礼换装。衣装影响茶肆与初见。' },
  { seal: '札', title: '存档与结局', text: '进度自动保存在本机浏览器（v2 存档）。入世卷旧档不兼容 v2；长卷可随时存档、回到封面或重开。手札可看长卷日志、家族/势力、本纪结局图鉴。' },
];

/* ============================================================
   界面状态与 DOM 引用
   ============================================================ */
let state = null;
let savedExists = false;

/* ---------- 存档协调：IndexedDB 主存档 + localStorage 镜像/回退 ----------
   - localStorage（SAVE_KEY_V2）仍同步写，保留旧行为与 E2E 兼容；IndexedDB 异步双写、防抖合并。
   - saveEpoch 在进入游戏 / 另开新卷 / 回封面时递增，异步读档结果只在同一代且仍在标题页时生效，
     避免 IDB 慢时覆盖玩家已经进入的新档或旧档。
   - bestSavePromise 缓存标题页的“最新存档”解析结果，点击「续前缘」复用，不重复读 IDB。 */
const IDB_SAVE_DEBOUNCE_MS = 160;
const TITLE_PROBE_TIMEOUT_MS = 500;
let saveEpoch = 0;
let bestSavePromise = null;
let bestSaveEpoch = -1;
let bestSaveSettled = false;
let idbTimer = 0;
let idbPendingJob = null; // { state, waiters: [] }；只保留最新待写快照
let idbLastWriteOk = false;

const ui = {
  screen: 'title',
  tab: 'life',
  wardrobeSlot: 'robe',
  tryOn: null,
  echo: null,
  sceneKeys: {},
  charKeys: {},
  particleKeys: {},
  hudPrev: {},
  saveTimer: null,
  saveResetTimer: null,
  titleDrawn: false,
  endingBusy: false,
  bountyBusy: false,
  wxUIReady: false,
};

const els = {};

function cacheEls() {
  const ids = [
    'title-screen', 'title-canvas', 'title-particles', 'btn-start', 'btn-continue', 'btn-title-help', 'btn-quick-long', 'title-save-meta',
    'game-shell', 'brand-home', 'hud-date', 'hud-weather', 'hud-phases', 'hud-silver', 'hud-fame', 'btn-sound', 'btn-menu',
    'rail-char', 'rail-origin-seal', 'rail-name', 'rail-origin', 'rail-dominant', 'rail-charm', 'rail-outfit-name', 'rail-eyebrow', 'rail-volume-label',
    'stat-list', 'rail-chapter-count', 'rail-chapter-bar', 'rail-chapter-progress', 'rail-volume-text', 'save-state', 'save-state-text',
    'main', 'life-day-label', 'life-phase-label', 'life-weather-note', 'location-bar', 'life-stage', 'life-scene', 'life-particles',
    'life-loc-seal', 'life-loc-sub', 'life-loc-name', 'life-weather', 'life-phase', 'life-char-wrap', 'life-char', 'life-floats',
    'life-persona-seal', 'life-outfit-name', 'life-outfit-tags', 'btn-life-wardrobe', 'echo-ribbon',
    'action-panel-title', 'action-phase-pill', 'action-loc-desc', 'action-list', 'btn-goto-tea', 'btn-goto-jianghu',
    'wardrobe-count', 'wardrobe-charm', 'wardrobe-stage', 'wardrobe-scene', 'wardrobe-particles', 'wardrobe-phase',
    'wardrobe-char', 'wardrobe-persona-seal', 'wardrobe-outfit-name', 'wardrobe-outfit-tags', 'tryon-badge',
    'outfit-charm-value', 'outfit-charm-detail', 'outfit-tags', 'outfit-match', 'outfit-detail', 'preset-row',
    'wardrobe-tabs', 'wardrobe-slot-desc', 'wardrobe-owned-count', 'item-grid',
    'tea-kpis', 'tea-setup', 'tea-preview', 'tea-upgrades',
    'jianghu-note', 'chapter-panel', 'bounty-panel',
    'journal-log', 'journal-profile', 'journal-endings', 'journal-actions',
    'modal-root', 'modal-panel', 'modal-content', 'modal-close', 'toasts', 'wx-journal',
  ];
  for (const id of ids) els[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = document.getElementById(id);
  els.titleScreen = document.getElementById('title-screen');
  els.gameShell = document.getElementById('game-shell');
  els.modalRoot = document.getElementById('modal-root');
  els.modalPanel = document.getElementById('modal-panel');
  els.modalContent = document.getElementById('modal-content');
  els.modalClose = document.getElementById('modal-close');
  els.toastStack = document.getElementById('toasts');
  els.modalBackdrop = $('[data-modal-backdrop]');
}

/* ============================================================
   Toast / 存档提示
   ============================================================ */
function showToast(text, type = 'info', seal = null) {
  if (!text || !els.toastStack) return;
  const sealMap = { info: '闻', success: '成', error: '叹', gold: '喜' };
  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  el.innerHTML = `<span class="toast-seal">${esc(seal || sealMap[type] || '闻')}</span><span>${esc(text)}</span>`;
  els.toastStack.appendChild(el);
  while (els.toastStack.children.length > 3) els.toastStack.firstElementChild.remove();
  const ttl = type === 'error' ? 3200 : 2600;
  window.setTimeout(() => {
    el.classList.add('is-out');
    window.setTimeout(() => el.remove(), 340);
  }, ttl);
}

function flashSave(ok = true) {
  if (!els.saveState) return;
  els.saveState.classList.toggle('is-saving', ok);
  els.saveState.classList.toggle('is-error', !ok);
  els.saveStateText.textContent = ok ? '已自动存档' : '存档失败';
  window.clearTimeout(ui.saveResetTimer);
  ui.saveResetTimer = window.setTimeout(() => {
    els.saveState.classList.remove('is-saving');
    if (ok) els.saveStateText.textContent = '已自动存档';
  }, 700);
}

function loadSavedState() {
  try {
    const saved = wuxia.loadV2();
    if (saved && saved.profile && saved.v2) return saved;
  } catch (err) {
    console.warn('[武侠的日常] 读取长卷存档失败', err);
  }
  try {
    const old = game.loadGame();
    if (old && old.v2) return old;
  } catch { /* ignore */ }
  return null;
}

function saveCurrentState() {
  if (!state) return false;
  try {
    return wuxia.saveV2(state);
  } catch (err) {
    console.warn('[武侠的日常] 写入长卷存档失败', err);
    return false;
  }
}

/* ---------- IndexedDB 异步写入：防抖 + 合并 + 最后一次写入生效 ---------- */

function scheduleIdbSave(targetState) {
  return new Promise((resolve) => {
    // 合并：新的 persist 覆盖尚未落盘的旧快照，等待者一起在最新一次写入完成后结算
    const waiters = idbPendingJob ? idbPendingJob.waiters : [];
    waiters.push(resolve);
    idbPendingJob = { state: targetState, waiters };
    if (idbTimer) window.clearTimeout(idbTimer);
    idbTimer = window.setTimeout(() => {
      idbTimer = 0;
      kickIdbFlush();
    }, IDB_SAVE_DEBOUNCE_MS);
  });
}

function kickIdbFlush() {
  // flushIdbSaves 内部已捕获所有异常；再挂一层 catch 确保不会出现未捕获 rejection
  void flushIdbSaves().catch(() => false);
}

async function flushIdbSaves() {
  if (idbTimer) { window.clearTimeout(idbTimer); idbTimer = 0; }
  const job = idbPendingJob;
  if (!job) return idbLastWriteOk;
  idbPendingJob = null;
  let ok = false;
  try {
    // saveIdbState 在调用瞬间同步克隆快照，之后 state 再变化不影响本次写入
    ok = await saveStore.saveIdbState(job.state);
  } catch (err) {
    console.warn('[武侠的日常] 写入本机 IndexedDB 存档失败，保留 localStorage 镜像', err);
    ok = false;
  }
  idbLastWriteOk = !!ok;
  for (const resolve of job.waiters) {
    try { resolve(!!ok); } catch { /* ignore */ }
  }
  // 写入期间若又有新存档排队（防抖合并未覆盖到的最后一次），继续刷盘，保证最后一次写入生效
  if (idbPendingJob) return flushIdbSaves();
  return !!ok;
}

/* ---------- 标题页“最新存档”解析（IDB vs localStorage） ---------- */

function paintTitleSave(saved, { source = 'local' } = {}) {
  savedExists = !!saved;
  if (els.btnContinue) {
    els.btnContinue.hidden = !savedExists;
    els.btnContinue.disabled = false;
  }
  if (els.titleScreen) els.titleScreen.dataset.saveSource = saved ? source : 'none';
  if (!els.titleSaveMeta) return;
  if (saved) {
    let text;
    if (isLongStage(saved)) {
      let label = '江湖长卷';
      try { label = wuxia.getMonthInfo(saved).label; } catch { /* ignore */ }
      const gen = saved.v2?.player?.generation || 1;
      text = `长卷已备 · ${saved.name} · ${label} · 第 ${gen} 代`;
    } else {
      let dateInfo = { label: '', day: saved.day || 1 };
      try { dateInfo = game.getDateInfo(saved); } catch { /* ignore */ }
      text = `入世卷已备 · ${saved.name} · ${dateInfo.label} · 第 ${dateInfo.day} 日`;
    }
    if (source === 'idb') text += ' · 本机 IndexedDB';
    els.titleSaveMeta.textContent = text;
  } else {
    els.titleSaveMeta.textContent = '第一幕 · 汴京烟雨 · 十四日入世 · 之后是三百人的江湖长卷';
  }
}

/** 使所有进行中的异步读档结果失效（进入游戏 / 另开新卷 / 回封面时调用）。 */
function invalidateBestSave() {
  saveEpoch += 1;
  bestSavePromise = null;
  bestSaveEpoch = -1;
  bestSaveSettled = false;
}

/**
 * 标题页异步解析最新存档：读取 IDB、与 localStorage 比较，并把较新的 localStorage 存档迁移进 IDB。
 * 结果只在同一 saveEpoch 且玩家仍停留在标题页（state 为空、ui.screen==='title'）时回填标题。
 * 不阻塞首屏；不抛出。
 */
function startBestSaveLoad() {
  const epoch = saveEpoch;
  bestSaveEpoch = epoch;
  bestSaveSettled = false;
  const local = loadSavedState();
  const localUpdatedAt = Number(local?.updatedAt) || 0;
  const promise = (async () => {
    let best = null;
    try {
      const res = await saveStore.loadBestSave({ localState: local, localUpdatedAt });
      if (res && res.state) {
        best = { state: res.state, updatedAt: Number(res.updatedAt) || 0, source: res.source === 'idb' ? 'idb' : 'local' };
      }
    } catch (err) {
      console.warn('[武侠的日常] 读取本机 IndexedDB 存档失败，回退 localStorage', err);
    }
    if (!best && local) best = { state: local, updatedAt: localUpdatedAt, source: 'local' };
    if (epoch === saveEpoch) {
      bestSaveSettled = true;
      if (!state && ui.screen === 'title') {
        try { paintTitleSave(best?.state || null, { source: best?.source || 'local' }); } catch (err) {
          console.warn('[武侠的日常] 刷新标题存档信息失败', err);
        }
      }
    }
    return best;
  })();
  bestSavePromise = promise;
  return promise;
}

/**
 * 点击「续前缘」时调用：复用标题页的解析 Promise（不因 IDB 慢而重复加载）；
 * 解析失败回退 localStorage；再用最新的 localStorage 镜像补一次比较，取 updatedAt 更新者。
 * @returns {Promise<{state: object, updatedAt: number, source: 'idb'|'local'} | null>}
 */
async function resolveSavedState() {
  const epoch = saveEpoch;
  let promise = bestSavePromise;
  if (!promise || bestSaveEpoch !== epoch) promise = startBestSaveLoad();
  let best = null;
  try { best = await promise; } catch (err) {
    console.warn('[武侠的日常] 比较本机存档失败，回退本地镜像', err);
    best = null;
  }
  if (epoch !== saveEpoch) return null;
  // 异步窗口内 localStorage 镜像若被更新（例如另一标签页刚写入），以更新者为准
  const local = loadSavedState();
  if (local) {
    const localAt = Number(local.updatedAt) || 0;
    if (!best || localAt > (Number(best.updatedAt) || 0)) {
      best = { state: local, updatedAt: localAt, source: 'local' };
    }
  }
  return best;
}

/**
 * 点击「开始/直入长卷」前，等待一次进行中的 IDB 探测（最多 TITLE_PROBE_TIMEOUT_MS）。
 * 用于让“仅存在 IndexedDB 的旧档”也能触发另开一卷的覆盖确认；localStorage 已有档时不等待。
 */
async function awaitTitleProbe(timeoutMs = TITLE_PROBE_TIMEOUT_MS) {
  if (bestSaveSettled || !bestSavePromise || savedExists) return;
  await Promise.race([
    bestSavePromise.catch(() => null),
    new Promise((resolve) => { window.setTimeout(resolve, timeoutMs); }),
  ]);
}

function initLongUI() {
  if (ui.wxUIReady) return;
  try {
    initWuxiaUI({
      getState: () => state,
      persist: () => persist(),
      refresh: () => { if (state && ui.screen === 'game') renderAll(); },
      restartGame: () => startNewRunFlow({ skipConfirm: true }),
      toTitle: () => showTitle(),
      openAchievements: () => openAchievements(),
      openTab: (tab) => switchTab(tab),
      audio: { sfx: (name) => audio.sfx(name) },
      charPainter: (canvas, st) => {
        try {
          if (!canvas || !st) return;
          const onCtx = canvas.getContext('2d');
          if (onCtx) { onCtx.clearRect(0, 0, canvas.width, canvas.height); onCtx.imageSmoothingEnabled = false; }
          const inline = st.v2?.player?.flags?.playerLook;
          const look = getPlayerLook(st);
          // 长卷身份服优先（入势力 / 当权 / 称帝自动换装）；旧 playerLook 内联衣装保留兼容。
          const outfit = (inline && typeof inline === 'object') ? inline : (look.source === 'identity' ? look.outfit : st.outfit);
          renderCharacter(canvas, outfit, { age: st.v2?.age ?? st.profile?.age ?? 20, gender: st.profile?.gender || 'female' });
        } catch (err) { console.warn('[武侠的日常] 主角立绘绘制失败', err); }
      },
    });
    ui.wxUIReady = true;
  } catch (err) {
    console.warn('[武侠的日常] 长卷界面初始化失败', err);
  }
}

/**
 * 存档：同步写 localStorage 镜像（保留旧行为/E2E 可读），异步写 IndexedDB 主存档。
 * 任一成功即视为存档成功：localStorage 成功时立即返回 true；localStorage 失败时等一次 IDB 结果，
 * IDB 成功也返回 true 且不显示“存档失败”。两者皆失败才提示。
 * @returns {Promise<boolean>}
 */
async function persist({ silent = false } = {}) {
  if (!state) return false;
  try {
    const current = state;
    let lsOk = false;
    try { lsOk = saveCurrentState(); } catch (err) {
      console.warn('[武侠的日常] 写入 localStorage 镜像存档失败', err);
      lsOk = false;
    }
    // 无论 LS 成败都排入 IDB 写入：LS 成功则后台双写；LS 失败则作为主存档兜底
    const idbPromise = scheduleIdbSave(current);
    if (lsOk) {
      savedExists = true;
      flashSave(true);
      return true;
    }
    let idbOk = false;
    try { idbOk = await idbPromise; } catch { idbOk = false; }
    if (idbOk) {
      savedExists = true;
      flashSave(true);
      return true;
    }
    if (!silent) {
      flashSave(false);
      showToast('存档失败：本机存储不可用（localStorage 与 IndexedDB 均写入失败）', 'error');
    }
    return false;
  } catch (err) {
    console.warn('[武侠的日常] 存档流程异常', err);
    if (!silent) {
      try {
        flashSave(false);
        showToast('存档失败：浏览器本地存储不可用', 'error');
      } catch { /* ignore */ }
    }
    return false;
  }
}

/** 页面隐藏/关闭前的兜底：同步写 localStorage；若有待写的 IndexedDB 任务则立即尝试刷盘（不阻塞）。 */
function flushPendingOnHide({ saveLocal = true } = {}) {
  if (saveLocal && state && ui.screen === 'game') {
    try { saveCurrentState(); } catch { /* ignore */ }
  }
  if (idbPendingJob) kickIdbFlush();
}

/* ============================================================
   头像 / 插画辅助
   ============================================================ */
function charImage(canvas, outfit) {
  if (!canvas) return;
  try {
    renderCharacter(canvas, outfit);
  } catch (err) {
    console.warn('[武侠的日常] 人物绘制失败', err);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#2b3a33';
      ctx.fillRect(30, 26, 36, 70);
    }
  }
}

function drawSceneSafe(canvas, scene, phase, weather) {
  if (!canvas) return;
  try {
    drawScene(canvas, { scene, phase, weather });
  } catch (err) {
    console.warn('[武侠的日常] 场景绘制失败', err);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, '#1c2a32');
    g.addColorStop(1, '#0c1110');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function outfitLabel(outfit) {
  const robe = data.ITEM_MAP[outfit.robe];
  const cloak = data.ITEM_MAP[outfit.cloak];
  const parts = [];
  if (robe) parts.push(robe.name);
  if (cloak && cloak.id !== 'cloak_none') parts.push(cloak.name);
  return parts.join(' · ') || '素衣';
}

function outfitTagText(stats) {
  if (!stats.tags.length) return '素净无饰';
  return stats.tags.slice(0, 3).join(' · ');
}

function starHtml(sat) {
  const n = Math.max(0, Math.min(5, Math.round(Number(sat) || 0)));
  return `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
}

/* ============================================================
   粒子气氛
   ============================================================ */
function rnd(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function particleSpan(cls, style) {
  return `<span class="particle ${cls}" style="${style}"></span>`;
}

function buildStageParticles(container, scene, phase, weather, view) {
  if (!container) return;
  const key = `${scene}|${phase}|${weather}`;
  if (ui.particleKeys[view] === key) return;
  ui.particleKeys[view] = key;
  let seed = 1;
  const parts = [];

  const addPetal = (count, opts = {}) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = 4 + rnd(seed) * 90;
      const dur = (opts.dur || 11) + rnd(seed + 7) * 6;
      const delay = -(rnd(seed + 13) * dur);
      const color = opts.color ? `--petal:${opts.color};--petal-hi:${opts.color};` : '';
      parts.push(particleSpan('p-petal', `left:${x.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s;${color}`));
    }
  };
  const addLeaf = (count) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = 4 + rnd(seed) * 90;
      const dur = 9 + rnd(seed + 5) * 6;
      const delay = -(rnd(seed + 11) * dur);
      parts.push(particleSpan('p-leaf', `left:${x.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
    }
  };
  const addRain = (count) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = 0 + rnd(seed) * 104;
      const dur = 0.75 + rnd(seed + 4) * 0.55;
      const delay = -(rnd(seed + 9) * dur);
      parts.push(particleSpan('p-rain', `left:${x.toFixed(1)}%;--dur:${dur.toFixed(2)}s;--delay:${delay.toFixed(2)}s`));
    }
  };
  const addSnow = (count) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = 0 + rnd(seed) * 100;
      const dur = 8 + rnd(seed + 4) * 8;
      const delay = -(rnd(seed + 8) * dur);
      const size = rnd(seed + 3) > 0.65 ? 1.2 : 1;
      parts.push(particleSpan('p-snow', `left:${x.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s;transform:scale(${size})`));
    }
  };
  const addFireflies = (count, opts = {}) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = (opts.minX ?? 8) + rnd(seed) * (opts.spanX ?? 84);
      const y = (opts.minY ?? 38) + rnd(seed + 3) * (opts.spanY ?? 46);
      const dur = 6 + rnd(seed + 6) * 6;
      const delay = -(rnd(seed + 10) * dur);
      parts.push(particleSpan('p-firefly', `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
    }
  };
  const addEmbers = (count) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = 56 + rnd(seed) * 38;
      const y = 42 + rnd(seed + 3) * 42;
      const dur = 4.5 + rnd(seed + 6) * 4;
      const delay = -(rnd(seed + 10) * dur);
      parts.push(particleSpan('p-ember', `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
    }
  };
  const addDust = (count) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const x = 8 + rnd(seed) * 84;
      const y = 22 + rnd(seed + 3) * 58;
      const dur = 9 + rnd(seed + 6) * 7;
      const delay = -(rnd(seed + 10) * dur);
      parts.push(particleSpan('p-dust', `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
    }
  };

  const isNight = phase === 'night';
  const isDusk = phase === 'dusk';

  if (weather === 'rain') addRain(36);
  if (weather === 'snow') addSnow(28);
  if (weather === 'wind') {
    if (scene === 'training') addLeaf(12);
    else addPetal(12, { dur: 9 });
  }

  if (scene === 'tea') {
    addPetal(5);
    if (isDusk || isNight) { addEmbers(7); addFireflies(7, { minX: 6, minY: 35, spanX: 72, spanY: 50 }); }
    if (weather === 'sunny') addDust(5);
  } else if (scene === 'street') {
    addPetal(6);
    if (isDusk || isNight) { addFireflies(8, { minX: 10, minY: 30, spanX: 82, spanY: 52 }); addEmbers(5); }
    if (weather === 'sunny') addDust(4);
  } else if (scene === 'training') {
    addLeaf(6);
    if (isDusk || isNight) addFireflies(5, { minX: 10, minY: 35, spanX: 76, spanY: 48 });
  } else if (scene === 'bamboo') {
    addPetal(5, { color: '#c8d4b8' });
    if (isDusk || isNight) addFireflies(12, { minX: 6, minY: 30, spanX: 86, spanY: 56 });
    if (weather === 'sunny') addDust(6);
  } else if (scene === 'frontier') {
    addPetal(4, { color: '#e7e2d4' });
    if (isDusk || isNight) addFireflies(4, { minX: 16, minY: 38, spanX: 70, spanY: 42 });
    addDust(5);
  } else if (scene === 'gallery') {
    addPetal(7);
    addDust(7);
    if (isNight || isDusk) addEmbers(6);
  }

  container.innerHTML = parts.join('');
  container.dataset.particleCount = String(parts.length);
}

function buildTitleParticles() {
  const el = els.titleParticles;
  if (!el) return;
  const parts = [];
  let seed = 3;
  for (let i = 0; i < 16; i++) {
    seed++;
    const x = 4 + rnd(seed) * 92;
    const dur = 12 + rnd(seed + 4) * 10;
    const delay = -(rnd(seed + 8) * dur);
    parts.push(particleSpan('p-petal', `left:${x.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
  }
  for (let i = 0; i < 11; i++) {
    seed++;
    const x = 8 + rnd(seed) * 84;
    const y = 24 + rnd(seed + 3) * 58;
    const dur = 7 + rnd(seed + 6) * 7;
    const delay = -(rnd(seed + 10) * dur);
    parts.push(particleSpan('p-firefly', `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
  }
  for (let i = 0; i < 5; i++) {
    seed++;
    const x = 6 + rnd(seed) * 88;
    const y = 30 + rnd(seed + 3) * 55;
    const dur = 10 + rnd(seed + 6) * 7;
    const delay = -(rnd(seed + 10) * dur);
    parts.push(particleSpan('p-dust', `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s`));
  }
  el.innerHTML = parts.join('');
}

/* ============================================================
   封面
   ============================================================ */
function drawTitleArt(force = false) {
  if (!els.titleCanvas) return;
  if (!force && ui.titleDrawn) return;
  try {
    drawTitleScene(els.titleCanvas);
    ui.titleDrawn = true;
  } catch (err) {
    console.warn('[武侠的日常] 封面绘制失败', err);
    els.titleScreen.classList.add('title-fallback');
  }
  buildTitleParticles();
}

function refreshTitle() {
  // 同步首屏：先用 localStorage 立即恢复“续前缘”按钮；IDB 结果由 startBestSaveLoad 异步回填。
  const saved = loadSavedState();
  paintTitleSave(saved, { source: 'local' });
  return saved;
}

function showTitle() {
  if (state) persist({ silent: true });
  invalidateBestSave();
  state = null;
  ui.screen = 'title';
  ui.tab = 'life';
  ui.tryOn = null;
  ui.echo = null;
  ui.sceneKeys = {};
  ui.charKeys = {};
  ui.particleKeys = {};
  ui.hudPrev = {};
  document.body.dataset.stage = '';
  els.gameShell.hidden = true;
  els.titleScreen.hidden = false;
  refreshTitle();
  drawTitleArt(false);
  window.scrollTo(0, 0);
  // 回到封面也异步比较一次 IDB 与 LS（LS 写失败时仍可凭 IDB 显示“续前缘”）
  void startBestSaveLoad();
}

/* ============================================================
   进入游戏
   ============================================================ */
function enterGame(newState, { showPendingEnding = true } = {}) {
  if (!newState) return;
  // 已进入游戏：让标题页的异步读档结果失效，避免慢 IDB 覆盖当前 state
  invalidateBestSave();
  state = newState;
  if (!state.settings) state.settings = { sound: true };
  if (!state.profile && state.v2?.profile) state.profile = state.v2.profile;
  ui.screen = 'game';
  ui.tab = 'life';
  ui.wardrobeSlot = 'robe';
  ui.tryOn = null;
  ui.echo = isLongStage(state)
    ? { title: '江湖长卷', text: '汴京的茶烟照旧，江湖却已换了几茬新人。', deltas: null }
    : locationEcho(state.location);
  ui.sceneKeys = {};
  ui.charKeys = {};
  ui.particleKeys = {};
  ui.hudPrev = {};
  ui.endingBusy = false;
  els.titleScreen.hidden = true;
  els.gameShell.hidden = false;
  audio.setEnabled(state.settings.sound !== false);
  initLongUI();
  renderAll();
  if (els.main) els.main.scrollTop = 0;
  window.scrollTo(0, 0);
  if (showPendingEnding && state.pendingEnding && !isLongStage(state)) {
    const ending = state.pendingEnding;
    window.setTimeout(() => { void playEnding(ending); }, 260);
  }
}

function locationEcho(locationId) {
  const loc = data.LOCATION_MAP[locationId];
  if (!loc) return null;
  return { title: loc.name, text: loc.desc, deltas: null };
}

/* ============================================================
   顶栏与左侧人物栏
   ============================================================ */
function renderTopbar() {
  const long = isLongStage(state);
  const date = game.getDateInfo(state);
  const phase = game.getPhaseInfo(state);
  const weather = game.getWeather(state);
  const info = long ? wuxia.getMonthInfo(state) : null;
  if (long) {
    els.hudDate.textContent = info.label;
    els.hudWeather.textContent = info.season || '卷';
    els.hudWeather.title = `江湖长卷 · 第 ${info.year} 年 · ${info.month} 月`;
    els.hudPhases.innerHTML = `<span class="phase-pip active">精力 ${info.energy} / ${info.maxEnergy}</span>`;
  } else {
    els.hudDate.textContent = date.full;
    els.hudWeather.textContent = weather.name;
    els.hudWeather.title = weather.desc;
    els.hudPhases.innerHTML = data.PHASES.map((p, i) => (
      `<span class="phase-pip ${i === state.phase ? 'active' : (i < state.phase ? 'past' : '')}">${p.name}</span>`
    )).join('');
  }

  const prev = ui.hudPrev || {};
  els.hudSilver.textContent = String(state.silver);
  els.hudFame.textContent = String(state.fame);
  if (prev.silver !== undefined && prev.silver !== state.silver) {
    const chip = els.hudSilver.closest('.resource-chip');
    chip?.classList.remove('bump');
    void chip?.offsetWidth;
    chip?.classList.add('bump');
  }
  if (prev.fame !== undefined && prev.fame !== state.fame) {
    const chip = els.hudFame.closest('.resource-chip');
    chip?.classList.remove('bump');
    void chip?.offsetWidth;
    chip?.classList.add('bump');
  }
  ui.hudPrev = { silver: state.silver, fame: state.fame };

  updateSoundButton();
  // 触发一次相位标签刷新
  void phase;
}

function updateSoundButton() {
  if (!els.btnSound) return;
  const on = state?.settings ? state.settings.sound !== false : audio.enabled;
  els.btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
  els.btnSound.title = on ? '音效：开' : '音效：关';
}

function renderRail() {
  if (!state) return;
  const long = isLongStage(state);
  const profile = state.profile;
  const origin = data.ORIGIN_MAP[state.originId] || data.ORIGINS[0];
  const stats = game.getOutfitStats(state);
  const info = long ? wuxia.getMonthInfo(state) : null;
  const player = long ? state.v2?.player || {} : {};
  let powerTitle = '侠客';
  if (player.isEmperor) powerTitle = player.emperorTitle || '女帝';
  else if (player.rulerTitle) powerTitle = player.rulerTitle;
  else if (player.rankTitle) powerTitle = player.rankTitle;

  els.railName.textContent = state.name;
  els.railOrigin.textContent = profile?.originName || (long ? '侠客' : (origin.title || origin.name));
  els.railOriginSeal.textContent = profile?.originName ? (profile.originName[0] || '侠') : (ORIGIN_SEALS[state.originId] || '客');
  els.railDominant.textContent = stats.dominant;
  els.railCharm.textContent = `风华 ${stats.charm}`;
  const playerLook = getPlayerLook(state);
  const railIdentity = playerLook.source === 'identity';
  const railOutfitLabel = railIdentity ? playerLook.label : outfitLabel(state.outfit);
  els.railOutfitName.textContent = railOutfitLabel;
  els.railOutfitName.title = railIdentity ? `${railOutfitLabel} · 长卷身份服（入势力 / 升迁 / 称帝后自动换装）` : railOutfitLabel;
  if (els.railEyebrow) els.railEyebrow.textContent = long ? `${powerTitle} · ${player.generation || 1} 代` : '初入江湖';

  const railStats = long
    ? RAIL_STATS.map((s) => (s.key === 'energy' ? { ...s, label: '精力', max: info.maxEnergy } : s))
    : RAIL_STATS;
  const values = {
    energy: long ? info.energy : state.energy,
    mood: state.mood,
    martial: state.martial,
    fame: state.fame,
    chivalry: state.chivalry,
    charm: stats.charm,
  };
  els.statList.innerHTML = railStats.map((s) => {
    const value = values[s.key] ?? 0;
    const pct = Math.max(0, Math.min(100, Math.round((value / s.max) * 100)));
    const low = (s.key === 'energy' && (long ? value <= 3 : value <= 25)) || (s.key === 'mood' && value <= 25);
    return `<div class="stat-row${low ? ' is-low' : ''}" title="${s.label} ${value} / ${s.max}">
      <span class="stat-label">${s.label}</span>
      <span class="bar" style="--bar-color:${s.color}"><i style="width:${pct}%"></i></span>
      <span class="stat-val">${value}</span>
    </div>`;
  }).join('');

  if (long) {
    const age = state.v2?.age ?? profile?.age ?? 18;
    els.railVolumeLabel.textContent = '江湖长卷';
    els.railChapterCount.textContent = `${age} 岁`;
    els.railChapterProgress.setAttribute('aria-label', '年岁');
    els.railChapterProgress.setAttribute('aria-valuemax', '60');
    els.railChapterProgress.setAttribute('aria-valuenow', String(age));
    els.railChapterBar.style.width = `${Math.max(4, Math.min(100, Math.round((age / 60) * 100)))}%`;
    const faction = player.factionId ? wuxia.getPowerOverview(state)?.player?.factionName : null;
    els.railVolumeText.textContent = `${info.label} · ${faction || '无门无派'}${player.rankTitle ? ` · ${player.rankTitle}` : ''}`;
  } else {
    const claimed = state.claimedChapters?.length || 0;
    els.railVolumeLabel.textContent = '浮生卷';
    els.railChapterCount.textContent = `${claimed} / 6`;
    els.railChapterBar.style.width = `${Math.round((claimed / 6) * 100)}%`;
    els.railChapterProgress.setAttribute('aria-label', '浮生卷进度');
    els.railChapterProgress.setAttribute('aria-valuemax', '6');
    els.railChapterProgress.setAttribute('aria-valuenow', String(claimed));
    els.railVolumeText.textContent = state.day <= data.CHAPTER_DAY_LIMIT
      ? `${data.VOLUME_NAME} · 第 ${state.day} / ${data.CHAPTER_DAY_LIMIT} 日`
      : `${data.VOLUME_NAME} · 已阅 · 续写第 ${state.day - data.CHAPTER_DAY_LIMIT} 日`;
  }

  charImage(els.railChar, railIdentity ? playerLook.outfit : state.outfit);
}

/* ============================================================
   场景/人物绘制
   ============================================================ */
function updateStageArt({ view, scene, sceneCanvas, charCanvas, particlesEl, frame, outfit, force = false }) {
  if (!state) return;
  const phase = game.getPhaseInfo(state);
  const weather = game.getWeather(state);
  const key = `${scene}|${phase.id}|${weather.id}`;
  if (frame) {
    for (const p of data.PHASES) frame.classList.remove(`phase-${p.id}`);
    for (const w of Object.keys(data.WEATHER)) frame.classList.remove(`weather-${w}`);
    frame.classList.add(`phase-${phase.id}`, `weather-${weather.id}`);
  }
  if (force || ui.sceneKeys[view] !== key) {
    ui.sceneKeys[view] = key;
    drawSceneSafe(sceneCanvas, scene, phase.id, weather.id);
    buildStageParticles(particlesEl, scene, phase.id, weather.id, view);
  }
  const outfitKey = JSON.stringify(outfit);
  if (force || ui.charKeys[view] !== outfitKey) {
    ui.charKeys[view] = outfitKey;
    charImage(charCanvas, outfit);
  }
}

/* ============================================================
   起居
   ============================================================ */
function buildDeltaChips(deltas, { limit = 8 } = {}) {
  if (!deltas) return '';
  return Object.entries(DELTA_META)
    .filter(([key]) => Math.abs(Number(deltas[key]) || 0) > 0)
    .slice(0, limit)
    .map(([key, meta]) => {
      const val = Number(deltas[key]) || 0;
      return `<span class="delta-chip ${val < 0 ? 'neg' : 'pos'}">${meta.label} ${val > 0 ? '+' : ''}${val}</span>`;
    }).join('');
}

function buildEffectChips(deltas) {
  if (!deltas) return '';
  return Object.entries(DELTA_META)
    .filter(([key]) => Math.abs(Number(deltas[key]) || 0) > 0)
    .map(([key, meta]) => {
      const val = Number(deltas[key]) || 0;
      return `<span class="chip ${val < 0 ? 'chip-neg' : 'chip-pos'}">${meta.label} ${val > 0 ? '+' : ''}${val}</span>`;
    }).join('');
}

function actionPreviewDeltas(action) {
  if (action.special === 'tea' || action.id === 'tea_open') return null;
  const deltas = {};
  if (action.energyCost) deltas.energy = -action.energyCost;
  for (const [key, val] of Object.entries(action.effects || {})) {
    deltas[key] = (deltas[key] || 0) + val;
  }
  if (action.special === 'busker') {
    deltas.silver = 12 + Math.floor(game.getOutfitStats(state).charm * 0.85);
  }
  return deltas;
}

function renderEcho() {
  if (!els.echoRibbon) return;
  if (!ui.echo) {
    els.echoRibbon.innerHTML = `<span class="seal seal-sm">启</span><p class="echo-text echo-hint">茶香初起。从右侧挑一件想做的事——每个行动耗一个时辰，夜尽便是一日。</p>`;
    return;
  }
  const { title, text, deltas } = ui.echo;
  const chips = deltas ? buildDeltaChips(deltas) : '';
  els.echoRibbon.innerHTML = `<span class="seal seal-sm">回</span><p class="echo-text">${title ? `<b class="echo-title">${esc(title)}</b>　` : ''}${esc(text || '')}</p>${chips ? `<div class="echo-deltas">${chips}</div>` : ''}`;
}

function renderLocationBar() {
  const unlocked = new Set(state.unlockedLocations || []);
  els.locationBar.innerHTML = data.LOCATIONS.map((loc) => {
    const isUnlocked = unlocked.has(loc.id);
    const active = state.location === loc.id;
    if (!isUnlocked) {
      return `<button type="button" class="loc-pill is-locked" role="tab" aria-selected="false" aria-disabled="true" data-loc="${loc.id}" title="${esc(loc.lockedText || '尚未解锁')}">
        <span class="loc-seal">${esc(loc.seal)}</span><span>${esc(loc.name)}</span><span class="loc-lock">未启</span>
      </button>`;
    }
    return `<button type="button" class="loc-pill${active ? ' is-active' : ''}" role="tab" aria-selected="${active}" data-loc="${loc.id}" title="${esc(loc.sub || '')}">
      <span class="loc-seal">${esc(loc.seal)}</span><span>${esc(loc.name)}</span>
    </button>`;
  }).join('');
}

function renderLife({ forceArt = false } = {}) {
  if (!state) return;
  const date = game.getDateInfo(state);
  const phase = game.getPhaseInfo(state);
  const weather = game.getWeather(state);
  const loc = data.LOCATION_MAP[state.location] || data.LOCATIONS[0];
  const stats = game.getOutfitStats(state);

  els.lifeDayLabel.textContent = `第${toCn(state.day)}日`;
  els.lifePhaseLabel.textContent = `${phase.name} · ${phase.time}`;
  els.lifeWeatherNote.textContent = `今日风闻 · ${weather.desc}`;

  renderLocationBar();

  els.lifeLocSeal.textContent = loc.seal;
  els.lifeLocSub.textContent = loc.sub || '汴京';
  els.lifeLocName.textContent = loc.name;
  els.lifeWeather.textContent = weather.name;
  els.lifeWeather.title = weather.desc;
  els.lifePhase.textContent = `${phase.name} · ${phase.time}`;
  els.lifePersonaSeal.textContent = stats.dominant ? stats.dominant[0] : '素';
  els.lifeOutfitName.textContent = outfitLabel(state.outfit);
  els.lifeOutfitTags.textContent = outfitTagText(stats);

  els.actionPanelTitle.textContent = loc.name;
  els.actionPhasePill.textContent = `${phase.name} · ${phase.time}`;
  els.actionLocDesc.textContent = loc.desc;

  updateStageArt({
    view: 'life',
    scene: loc.scene,
    sceneCanvas: els.lifeScene,
    charCanvas: els.lifeChar,
    particlesEl: els.lifeParticles,
    frame: els.lifeStage,
    outfit: state.outfit,
    force: forceArt,
  });

  const actions = data.ACTIONS.filter((a) => a.location === state.location);
  els.actionList.innerHTML = actions.map((action) => {
    const can = game.canPerformAction(state, action.id);
    const preview = actionPreviewDeltas(action);
    let rewardHtml = '';
    if (preview === null) {
      rewardHtml = '<span class="chip">茶肆营收</span><span class="chip">衣品定高低</span>';
    } else {
      rewardHtml = buildEffectChips(preview);
    }
    const isTea = action.special === 'tea' || action.id === 'tea_open';
    const closedLabel = isTea && state.tea.openedToday ? '今日已打烊' : '暂不可为';
    const btnLabel = can.ok ? '去做 <span class="arrow">→</span>' : closedLabel;
    const costClass = action.energyCost ? '' : ' is-free';
    const costText = action.energyCost
      ? `体力 -${action.energyCost} · 一时辰`
      : '不耗体力 · 一时辰';
    return `<article class="action-card paper${can.ok ? '' : ' is-disabled'}">
      <span class="seal action-seal">${esc(action.seal || '行')}</span>
      <div class="action-body">
        <div class="action-title-row">
          <h3>${esc(action.name)}</h3>
          <span class="action-cost${costClass}">${costText}</span>
        </div>
        <p class="action-text">${esc(action.desc)}</p>
        <div class="action-meta">
          <div class="action-rewards">${rewardHtml}</div>
          <button type="button" class="btn btn-primary action-btn" data-action-id="${action.id}"${can.ok ? '' : ' disabled'} title="${esc(can.ok ? action.name : can.reason || '')}">${btnLabel}</button>
        </div>
        ${can.ok ? '' : `<p class="action-reason">${esc(can.reason || '此刻无法行动')}</p>`}
      </div>
    </article>`;
  }).join('');

  renderEcho();
}

function reactChar() {
  if (!els.lifeCharWrap || ui.tab !== 'life') return;
  els.lifeCharWrap.classList.remove('react');
  void els.lifeCharWrap.offsetWidth;
  els.lifeCharWrap.classList.add('react');
  window.setTimeout(() => els.lifeCharWrap?.classList.remove('react'), 620);
}

function spawnFloats(deltas) {
  if (!els.lifeFloats || !deltas || ui.tab !== 'life') return;
  const entries = Object.entries(DELTA_META)
    .filter(([key]) => Math.abs(Number(deltas[key]) || 0) > 0)
    .slice(0, 5);
  if (!entries.length) return;
  entries.forEach(([key, meta], i) => {
    const val = Number(deltas[key]) || 0;
    const el = document.createElement('span');
    el.className = `float-delta ${val < 0 ? 'neg' : 'pos'}`;
    el.textContent = `${meta.label} ${val > 0 ? '+' : ''}${val}`;
    el.style.setProperty('--fx', `${22 + i * 14}%`);
    el.style.setProperty('--fy', `${36 + (i % 2) * 8}%`);
    el.style.setProperty('--fd', `${i * 0.08}s`);
    els.lifeFloats.appendChild(el);
    window.setTimeout(() => el.remove(), 1800);
  });
}

async function handleAction(actionId) {
  if (!state) return;
  const action = data.ACTION_MAP[actionId];
  if (!action) return;
  if (ui.modalRoot && !els.modalRoot.hidden) return;
  if (action.special === 'tea' || action.id === 'tea_open') {
    await handleTeaOpen();
    return;
  }
  const res = game.performAction(state, actionId);
  if (!res.ok) {
    audio.sfx('error');
    showToast(res.reason || '此刻无法行动', 'error');
    return;
  }
  finishAction(res, action);
}

function finishAction(res, action = null) {
  const title = action?.name || res.action?.name || '行止';
  const text = res.text || action?.resultText || '';
  ui.echo = { title, text, deltas: res.deltas || {} };
  persist();
  renderAll();
  reactChar();
  spawnFloats(res.deltas || {});
  audio.sfx(res.tea ? 'tea' : 'paper');
  void handleFollowUps(res);
}

async function handleFollowUps(res) {
  try {
    if (res.tea) await playTeaResult(res);
    if (res.chapters?.length) await playChapters(res.chapters);
    if (res.daySummary) {
      await playDaySummary(res.daySummary);
      const nw = res.daySummary.nextWeather || {};
      ui.echo = {
        title: '新的一日',
        text: `${res.daySummary.nextDateLabel || ''}${nw.name ? ` · ${nw.name}。${nw.desc || ''}` : '。'}`,
        deltas: null,
      };
      persist();
      renderAll();
    }
    if (res.ending) await playEnding(res.ending);
  } catch (err) {
    console.error('[武侠的日常] 后续流程异常', err);
  } finally {
    persist();
    renderAll();
  }
}

/* ============================================================
   衣橱
   ============================================================ */
function previewOutfit() {
  if (!state) return data.DEFAULT_OUTFIT;
  if (ui.tryOn) return { ...state.outfit, [ui.tryOn.slot]: ui.tryOn.id };
  return state.outfit;
}

function itemName(slot, id) {
  if (slot === 'dye') return data.DYE_MAP?.[id]?.name || id;
  return data.ITEM_MAP?.[id]?.name || id;
}

function renderWardrobe({ forceArt = false } = {}) {
  if (!state) return;
  const outfit = previewOutfit();
  const stats = game.getOutfitStats(state, outfit);
  const slot = ui.wardrobeSlot;
  const owned = game.getOwnedCount(state);
  const phase = game.getPhaseInfo(state);
  const tryItem = ui.tryOn ? game.getItemStatus(state, ui.tryOn.slot, ui.tryOn.id) : null;

  els.wardrobeCount.textContent = `收藏 ${owned.owned} / ${owned.total}`;
  els.wardrobeCharm.textContent = `风华 ${stats.charm}`;
  els.wardrobePhase.textContent = `${phase.name} · ${phase.time}`;
  els.wardrobePersonaSeal.textContent = stats.dominant ? stats.dominant[0] : '素';
  els.wardrobeOutfitName.textContent = outfitLabel(outfit);
  els.wardrobeOutfitTags.textContent = outfitTagText(stats);
  els.tryonBadge.hidden = !ui.tryOn;

  updateStageArt({
    view: 'wardrobe',
    scene: 'gallery',
    sceneCanvas: els.wardrobeScene,
    charCanvas: els.wardrobeChar,
    particlesEl: els.wardrobeParticles,
    frame: els.wardrobeStage,
    outfit,
    force: forceArt,
  });

  // 衣品相合提示（基于预览衣装与今日茶席）
  const setup = state.tea.setup || {};
  const menu = data.MENU_MAP[setup.menuId] || data.MENUS[0];
  const event = data.EVENT_MAP[setup.eventId] || data.EVENTS[0];
  const themes = [];
  if (event.theme) themes.push(event.theme);
  if (menu.theme && !themes.includes(menu.theme)) themes.push(menu.theme);
  const matches = themes.filter((t) => (stats.tagCounts[t] || 0) >= 2);
  if (matches.length) {
    els.outfitMatch.className = 'outfit-match is-good';
    els.outfitMatch.innerHTML = `今日茶席：<b>${esc(menu.name)}</b> · <b>${esc(event.name)}</b>。衣品相合 <b>${esc(matches.join('、'))}</b>，开张时客流与满意度各 +${matches.length}。`;
  } else {
    els.outfitMatch.className = 'outfit-match';
    els.outfitMatch.innerHTML = `今日茶席主题为 <b>${esc(themes.join('、') || '清雅')}</b>。换上身带对应气质的衣饰（同主题两件以上），可添茶席人气。`;
  }

  // 风华明细
  const breakdown = stats.items
    .filter(({ slot: s }) => s !== 'dye')
    .map(({ slot: s, item }) => `${data.SLOT_META[s].name} ${item.charm || 0}`)
    .join(' · ');
  els.outfitCharmValue.textContent = String(stats.charm);
  els.outfitCharmDetail.textContent = `基础 8 · ${breakdown}`;

  // 标签
  els.outfitTags.innerHTML = stats.tags.length
    ? stats.tags.map((t, i) => `<span class="chip ${i === 0 ? 'chip-red' : ''}">${esc(t)} ×${stats.tagCounts[t]}</span>`).join('')
    : '<span class="chip">素净无饰</span>';

  // 槽位 tabs
  const slots = ['robe', 'cloak', 'hair', 'face', 'weapon', 'dye'];
  els.wardrobeTabs.innerHTML = slots.map((s) => {
    const meta = data.SLOT_META[s];
    return `<button type="button" class="slot-tab" role="tab" aria-selected="${slot === s}" data-slot="${s}">
      <span class="slot-seal">${esc(meta.seal)}</span><span>${esc(meta.name)}</span>
    </button>`;
  }).join('');

  // 物品列表
  if (slot === 'dye') {
    els.wardrobeSlotDesc.textContent = SLOT_DESCS.dye;
    els.wardrobeOwnedCount.textContent = `${data.DYES.length} 色 · 全部可用`;
    els.itemGrid.innerHTML = data.DYES.map((dye) => {
      const equipped = state.outfit.dye === dye.id;
      return `<button type="button" class="item-card${equipped ? ' is-equipped' : ''}" data-slot="dye" data-item-id="${dye.id}" aria-pressed="${equipped}" title="${esc(dye.desc)}">
        <span class="item-swatch is-dye" data-dye="${dye.id}" style="--main:${dye.color || '#c9a765'}"></span>
        <span class="item-info">
          <span class="item-name-row"><span class="item-name">${esc(dye.name)}</span><span class="item-charm">${equipped ? '已选' : ''}</span></span>
          <span class="item-tags"><span class="chip">染坊</span></span>
          <span class="item-status ${equipped ? 'is-equipped' : 'is-owned'}">${equipped ? '正在使用' : '点击换色'}</span>
        </span>
      </button>`;
    }).join('');
  } else {
    const items = game.getWardrobe(state, slot);
    els.wardrobeSlotDesc.textContent = SLOT_DESCS[slot] || '';
    els.wardrobeOwnedCount.textContent = `已拥有 ${owned.bySlot[slot] || 0} / ${items.length}`;
    els.itemGrid.innerHTML = items.map((item) => {
      const equipped = state.outfit[slot] === item.id;
      const trying = ui.tryOn && ui.tryOn.slot === slot && ui.tryOn.id === item.id;
      const classes = ['item-card'];
      if (equipped && !ui.tryOn) classes.push('is-equipped');
      if (trying) classes.push('is-tryon');
      if (!item.owned) classes.push('is-locked');
      if (equipped) classes.push('is-worn');
      let statusText = '';
      let statusCls = '';
      if (trying) { statusText = '试穿中'; statusCls = 'is-equipped'; }
      else if (equipped) { statusText = '已穿戴'; statusCls = 'is-equipped'; }
      else if (item.owned) { statusText = '已拥有 · 点击换上'; statusCls = 'is-owned'; }
      else if (item.canBuy) { statusText = `购入 ${item.price} 两`; statusCls = 'is-sale'; }
      else { statusText = item.unlockText || item.reason || '尚未解锁'; statusCls = 'is-locked'; }
      const tags = (item.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join('');
      const c = item.colors || {};
      const swatchStyle = `--main:${c.main || '#3b4a45'};--accent:${c.accent || '#c9a765'};`;
      return `<button type="button" class="${classes.join(' ')}" data-slot="${slot}" data-item-id="${item.id}" aria-pressed="${equipped || trying}" title="${esc(item.desc)}">
        <span class="item-swatch" style="${swatchStyle}"></span>
        <span class="item-info">
          <span class="item-name-row"><span class="item-name">${esc(item.name)}</span><span class="item-charm">${item.charm ? `+${item.charm}` : '—'}</span></span>
          <span class="item-tags">${tags || '<span class="chip">无饰</span>'}</span>
          <span class="item-status ${statusCls}">${esc(statusText)}</span>
        </span>
      </button>`;
    }).join('');
  }

  // 详情 + 操作
  let selected = null;
  let selectedKind = 'owned';
  if (ui.tryOn && slot !== 'dye') {
    const s = game.getItemStatus(state, ui.tryOn.slot, ui.tryOn.id);
    if (s) { selected = s; selectedKind = 'tryon'; }
  }
  if (!selected) {
    if (slot === 'dye') {
      selected = data.DYE_MAP[state.outfit.dye] || data.DYES[0];
      selectedKind = 'dye';
    } else {
      selected = game.getItemStatus(state, slot, state.outfit[slot]);
      selectedKind = 'equipped';
    }
  }
  if (selected) {
    const meta = data.SLOT_META[slot] || { name: '衣饰', seal: '饰' };
    if (selectedKind === 'tryon') {
      const canBuy = selected.canBuy;
      const note = canBuy ? `归云阁有售 · ${selected.price} 两` : `${selected.reason || '暂不可得'}${selected.unlockText ? ` · ${selected.unlockText}` : ''}`;
      els.outfitDetail.innerHTML = `<div class="detail-info">
          <p class="detail-kicker">试穿中 · ${esc(meta.name)} · 尚未拥有</p>
          <div class="detail-name-row"><span class="detail-name">${esc(selected.name)}</span><span class="chip chip-red">试穿</span></div>
          <p class="detail-desc">${esc(selected.desc)}</p>
          <div class="detail-tags">${(selected.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join('')}${selected.charm ? `<span class="chip chip-gold">风华 +${selected.charm}</span>` : ''}</div>
        </div>
        <div class="detail-cta">
          ${canBuy
            ? `<button type="button" class="btn btn-primary btn-sm" data-detail-action="buy">购入并换上 · ${selected.price} 两</button>`
            : `<button type="button" class="btn btn-paper btn-sm" disabled>暂不可得</button>`}
          <button type="button" class="btn btn-text btn-sm" data-detail-action="cancel-tryon">取消试穿</button>
          <span class="detail-note">${esc(note)}</span>
        </div>`;
    } else if (selectedKind === 'dye') {
      els.outfitDetail.innerHTML = `<div class="detail-info">
          <p class="detail-kicker">染坊 · ${esc(meta.name)}</p>
          <div class="detail-name-row"><span class="detail-name">${esc(selected.name)}</span><span class="chip chip-gold">已选</span></div>
          <p class="detail-desc">${esc(selected.desc)}</p>
          <div class="detail-tags"><span class="chip">染坊八色 · 随心而换</span></div>
        </div>
        <div class="detail-cta"><span class="chip chip-jade">正在使用</span><span class="detail-note">颜色会落在镶边、腰带、里衬与穗子上</span></div>`;
    } else {
      const note = selected.charm ? `风华 +${selected.charm}` : '不增风华';
      els.outfitDetail.innerHTML = `<div class="detail-info">
          <p class="detail-kicker">已穿戴 · ${esc(meta.name)}</p>
          <div class="detail-name-row"><span class="detail-name">${esc(selected.name)}</span></div>
          <p class="detail-desc">${esc(selected.desc)}</p>
          <div class="detail-tags">${(selected.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join('')}${selected.charm ? `<span class="chip chip-gold">风华 +${selected.charm}</span>` : ''}</div>
        </div>
        <div class="detail-cta"><span class="chip chip-jade">已穿戴</span><span class="detail-note">${note}</span></div>`;
    }
  }

  // 一键换装
  const presets = game.getPresetStatus(state);
  els.presetRow.innerHTML = presets.map((p) => {
    const cls = p.available ? 'preset-chip' : 'preset-chip is-missing';
    return `<button type="button" class="${cls}" data-preset-id="${p.id}" title="${esc(p.available ? p.desc || p.name : `尚缺：${p.missing.join('、')}`)}">
      <span class="preset-seal">${esc((p.name || '装')[0])}</span><span>${esc(p.name)}</span>
    </button>`;
  }).join('');
}

async function finishWardrobeChapters(chapters) {
  if (!chapters?.length) return;
  await playChapters(chapters);
  persist();
  renderAll();
}

function handleWardrobeItemClick(slot, itemId) {
  if (!state || !slot || !itemId) return;
  if (slot === 'dye') {
    const res = game.equipItem(state, 'dye', itemId);
    if (!res.ok) { showToast(res.reason || '无法换色', 'error'); audio.sfx('error'); return; }
    persist();
    renderAll();
    audio.sfx('click');
    if (res.chapters?.length) void finishWardrobeChapters(res.chapters);
    return;
  }
  const item = data.ITEM_MAP[itemId];
  if (!item) return;
  const status = game.getItemStatus(state, slot, itemId);
  if (!status) return;
  if (status.owned) {
    ui.tryOn = null;
    const res = game.equipItem(state, slot, itemId);
    if (!res.ok) { showToast(res.reason || '无法穿戴', 'error'); audio.sfx('error'); return; }
    persist();
    renderAll();
    audio.sfx('click');
    if (res.chapters?.length) void finishWardrobeChapters(res.chapters);
  } else {
    ui.tryOn = { slot, id: itemId };
    audio.sfx('paper');
    renderAll();
  }
}

function handleDetailAction(action) {
  if (!state || !ui.tryOn) return;
  if (action === 'cancel-tryon') {
    ui.tryOn = null;
    audio.sfx('click');
    renderAll();
    return;
  }
  if (action === 'buy') {
    const { slot, id } = ui.tryOn;
    const item = data.ITEM_MAP[id];
    const res = game.buyItem(state, slot, id);
    if (!res.ok) {
      audio.sfx('error');
      showToast(res.reason || '暂时无法购入', 'error');
      return;
    }
    ui.tryOn = null;
    persist();
    renderAll();
    audio.sfx('coin');
    showToast(`已收入衣橱 · ${item?.name || '新衣'}，并为你换上`, 'gold');
    if (res.chapters?.length) void finishWardrobeChapters(res.chapters);
  }
}

function handlePresetClick(presetId) {
  if (!state) return;
  const res = game.applyPreset(state, presetId);
  if (!res.ok) {
    audio.sfx('error');
    showToast(res.reason || '尚缺衣饰，无法换上', 'error');
    return;
  }
  ui.tryOn = null;
  if (state.settings) {
    const used = new Set(state.settings.presetsUsed || []);
    used.add(presetId);
    state.settings.presetsUsed = [...used];
  }
  persist();
  renderAll();
  audio.sfx('success');
  const preset = data.PRESETS.find((p) => p.id === presetId);
  showToast(`已换上「${preset?.name || '新装'}」`, 'gold');
  if (res.chapters?.length) void finishWardrobeChapters(res.chapters);
}

/* ============================================================
   茶肆
   ============================================================ */
function kpiHtml({ seal, label, value, sub, bar }) {
  return `<div class="kpi paper">
    <span class="kpi-label"><span class="kpi-seal">${esc(seal)}</span>${esc(label)}</span>
    <span class="kpi-value">${value}</span>
    ${bar != null ? `<span class="bar" style="--bar-color:var(--cinnabar)"><i style="width:${Math.max(0, Math.min(100, bar))}%"></i></span>` : ''}
    <span class="kpi-sub">${esc(sub || '')}</span>
  </div>`;
}

function renderTea({ forceArt = false } = {}) {
  if (!state) return;
  void forceArt;
  const tea = state.tea;
  const levelInfo = data.TEA_LEVEL_MAP[tea.level] || data.TEA_LEVELS[0] || { name: '一间小肆', baseCustomers: 7 };
  const long = isLongStage(state);
  const longInfo = long ? wuxia.getMonthInfo(state) : null;
  const longTeaAction = long ? (wuxia.getLongLifeActions(state).find((a) => a.id === 'teahouse')) : null;
  const phase = game.getPhaseInfo(state);
  const weather = game.getWeather(state);
  const expense = data.DAILY_EXPENSE.base + data.DAILY_EXPENSE.perLevel * tea.level;
  const preview = game.getTeaPreview(state);
  const canOpen = long ? { ok: !!longTeaAction?.available, reason: longTeaAction?.reason || '此刻无法开张' } : game.canRunTeaSession(state);
  const infoLevel = game.getUpgradeInfo(state, 'level');
  const infoAmb = game.getUpgradeInfo(state, 'ambience');
  const outfit = game.getOutfitStats(state);
  const phaseLabel = long ? (longInfo?.season || '长卷') : phase.name;
  const weatherLabel = long ? '月度' : weather.name;
  const dateLabel = long ? longInfo.label : `第 ${state.day} 日`;

  els.teaKpis.innerHTML = [
    kpiHtml({
      seal: '肆',
      label: '茶肆等级',
      value: `<strong>${tea.level}</strong><em>级 · ${esc(levelInfo.name)}</em>`,
      sub: long ? `月度房钱柴火约 ${expense} 两（月结）` : `每日房钱柴火 ${expense} 两`,
    }),
    kpiHtml({
      seal: '境',
      label: '雅境',
      value: `<strong>${tea.ambience}</strong><em>/ ${data.AMBIENCE_MAX} 重</em>`,
      sub: tea.ambience >= 3 ? '雅境清幽，客心自安（满意度 +1）' : '添置屏风花木，可纳更多茶客',
      bar: Math.round((tea.ambience / data.AMBIENCE_MAX) * 100),
    }),
    kpiHtml({
      seal: '声',
      label: '茶肆声望',
      value: `<strong>${tea.fame}</strong><em>/ 100</em>`,
      sub: `已开张 ${tea.totalSessions || 0} 次 · 累计流水 ${tea.totalRevenue || 0} 两`,
      bar: tea.fame,
    }),
    kpiHtml({
      seal: '张',
      label: long ? '本月状态' : '今日状态',
      value: tea.openedToday
        ? `<span class="kpi-state is-closed">${long ? '本月已开张' : '已打烊'}</span>`
        : '<span class="kpi-state is-open">候客中</span>',
      sub: long ? `${longInfo.label} · 精力 ${longInfo.energy} / ${longInfo.maxEnergy}` : `第 ${state.day} 日 · ${phase.name} · ${weather.name}`,
    }),
  ].join('');

  const optionBtn = ({ kind, item, selected, locked, metaHtml, desc, reqLevel }) => {
    return `<button type="button" class="tea-option${selected ? ' is-selected' : ''}${locked ? ' is-locked' : ''}" data-kind="${kind}" data-id="${item.id}" aria-pressed="${selected}" aria-disabled="${locked}" title="${esc(item.desc || '')}">
      <span class="option-top"><span class="option-seal">${esc(item.seal || '茶')}</span><span class="option-name">${esc(item.name)}</span></span>
      <span class="option-meta">${metaHtml}</span>
      <span class="option-desc">${esc(desc || item.desc || '')}</span>
      ${locked ? `<span class="option-lock">需将茶肆升至 ${reqLevel} 级</span>` : ''}
    </button>`;
  };

  const menusHtml = data.MENUS.map((menu) => optionBtn({
    kind: 'menuId',
    item: menu,
    selected: tea.setup.menuId === menu.id,
    locked: tea.level < menu.reqLevel,
    reqLevel: menu.reqLevel,
    metaHtml: `<span>${menu.price} 两 / 盏</span><span>主题 <b>${esc(menu.theme)}</b></span>`,
    desc: menu.desc,
  })).join('');

  const pricingsHtml = data.PRICINGS.map((p) => optionBtn({
    kind: 'pricingId',
    item: p,
    selected: tea.setup.pricingId === p.id,
    locked: false,
    reqLevel: 1,
    metaHtml: `<span>茶价 ×${p.priceMult}</span><span>客流 ×${p.customerMult}</span><span>满意度 ${p.satMod > 0 ? '+' : ''}${p.satMod}</span>`,
    desc: p.desc,
  })).join('');

  const eventsHtml = data.EVENTS.map((ev) => optionBtn({
    kind: 'eventId',
    item: ev,
    selected: tea.setup.eventId === ev.id,
    locked: tea.level < ev.reqLevel,
    reqLevel: ev.reqLevel,
    metaHtml: `<span>主题 <b>${esc(ev.theme || '无')}</b></span>${ev.customers ? `<span>客流 +${ev.customers}</span>` : ''}${ev.sat ? `<span>满意度 +${ev.sat}</span>` : ''}`,
    desc: ev.desc,
  })).join('');

  els.teaSetup.innerHTML = `
    <section class="paper tea-section">
      <div class="tea-section-head"><h2><span class="sec-seal">单</span>今日茶单</h2><small>茶单定茶价与主题 · 可随时更换</small></div>
      <div class="option-grid cols-2">${menusHtml}</div>
    </section>
    <section class="paper tea-section">
      <div class="tea-section-head"><h2><span class="sec-seal">价</span>茶价</h2><small>薄利聚客，雅致抬价，全看今日想赚什么</small></div>
      <div class="option-grid cols-3 cols-pricing">${pricingsHtml}</div>
    </section>
    <section class="paper tea-section">
      <div class="tea-section-head"><h2><span class="sec-seal">雅</span>今日雅事</h2><small>说书、听琴、诗会、斗茶 · 衣品相合可添人气</small></div>
      <div class="option-grid cols-3 cols-events">${eventsHtml}</div>
    </section>`;

  // 开张预估
  const matches = preview.matches || [];
  const b = preview.breakdown || {};
  const sat = preview.satisfaction ?? 3;
  const menu = preview.menu || data.MENU_MAP[tea.setup.menuId];
  const pricing = preview.pricing || data.PRICING_MAP[tea.setup.pricingId];
  const event = preview.event || data.EVENT_MAP[tea.setup.eventId];
  const weatherBonus = b.weatherBonus ?? preview.weather?.teaBonus ?? 0;
  const matchText = matches.length
    ? `<span class="match">${esc(matches.join('、'))}</span>（客流与满意度各 +${matches.length}）`
    : '未合今日主题';
  const outfitText = `掌柜衣装 <b>${esc(outfitLabel(state.outfit))}</b> · 风华 ${outfit.charm} · 衣品${matches.length ? `相合：${matchText}` : '未合：换一身带对应气质的衣裳，可添茶席人气。'}`;
  const satMult = (0.55 + sat * 0.15).toFixed(2);
  const moodNote = preview.moodSat > 0
    ? '掌柜心情舒畅，眉眼里都是笑意，待客更添三分周到（满意度 +1）。'
    : preview.moodSat < 0
      ? '掌柜神色倦怠，招呼客人不免疏漏（满意度 -1）。不妨先去檐下小憩。'
      : '掌柜神色如常，待客不卑不亢。';

  const btnLabel = canOpen.ok
    ? '开门迎客 · 收下茶钱'
    : tea.openedToday
      ? (long ? '本月已开张 · 下月请早' : '今日已打烊 · 明日请早')
      : '开门迎客';
  const note = tea.openedToday
    ? (long ? '本月已开张一次。下个月可再开张；茶肆开销在月结时结算。' : '今日已开张一次。明日晨起可再开张；茶肆每日开销会在夜尽时结算。')
    : canOpen.ok
      ? (long ? '消耗 2 精力 · 每月可开张一次 · 茶肆营收在开张时结算' : `消耗 15 体力 · 一时辰 · 每日可开张一次${state.phase === 3 ? ' · 夜尽将进入次日' : ''}`)
      : `${canOpen.reason || '此刻无法开张'}${long ? '' : ' · 可先去檐下小憩恢复体力'}`;

  els.teaPreview.innerHTML = `<section class="paper tea-preview">
    <div class="preview-head">
      <div><p class="eyebrow">开张预估 · ${long ? '本月茶席' : '今日茶席'}</p><h2>${esc(menu.name)} · ${esc(pricing.name)} · ${esc(event.name)}</h2></div>
      <span class="chip chip-gold">${esc(phaseLabel)} · ${esc(weatherLabel)}</span>
    </div>
    <div class="preview-outfit">
      <span class="preview-mini-seal">${esc(outfit.dominant ? outfit.dominant[0] : '素')}</span>
      <span class="preview-outfit-text">${outfitText}</span>
    </div>
    <div class="preview-stats">
      <div class="preview-stat"><span>预计客流</span><strong>${preview.customers}<em>位</em></strong></div>
      <div class="preview-stat"><span>满意度</span><strong>${starHtml(sat)}</strong></div>
      <div class="preview-stat revenue"><span>预计营收</span><strong>${preview.revenue}<em>两</em></strong></div>
    </div>
    <div class="preview-breakdown">
      <div class="break-row"><span>基础客流 ${b.baseCustomers ?? '—'}（含声望 +${b.fameBonus ?? 0}、雅境 +${b.ambienceBonus ?? 0}）· 雅事 +${b.eventBonus ?? 0} · 天气 ${weatherBonus >= 0 ? '+' : ''}${weatherBonus} · 衣品 +${b.outfitBonus ?? 0}</span><span>× ${b.customerMult ?? 1}</span></div>
      <div class="break-row"><span>茶价 ${menu.price} 两 × ${pricing.priceMult} 倍 · 满意度系数 ×${satMult}</span><span>${preview.customers} 位 × ${menu.price} 两</span></div>
      <div class="break-row"><span>开张所得：名望 +${preview.fameGain ?? 0} · 茶肆声望 +${preview.teaFameGain ?? 0}</span><span>${long ? '精力 -2 · 本月一次' : '体力 -15 · 一时辰'}</span></div>
      <div class="break-row is-total"><span>预计营收</span><span>${preview.revenue} 两</span></div>
    </div>
    <p class="preview-note">${esc(moodNote)}</p>
    <div class="preview-action">
      <button type="button" class="btn btn-primary btn-lg" data-tea-open${canOpen.ok ? '' : ' disabled'}>${esc(btnLabel)}</button>
      <p class="preview-action-note">${esc(note)}</p>
    </div>
  </section>`;

  els.teaUpgrades.innerHTML = `<section class="panel-dark tea-upgrades">
    <div class="upgrade-head"><h3><span class="seal seal-sm">修</span>修缮与扩建</h3><span>银两 ${state.silver} 两</span></div>
    <div class="upgrade-row${infoLevel.available ? '' : ' is-max'}">
      <div class="upgrade-info">
        <b>${infoLevel.cost != null ? `扩建茶肆${infoLevel.nextName ? ` · 升为「${infoLevel.nextName}」` : ''}` : '茶肆已至名楼'}</b>
        <small>${infoLevel.cost != null ? `需银两 ${infoLevel.cost} · 解锁新茶单与雅事，可纳更多茶客` : '汴京名楼，客似云来。'}</small>
        ${infoLevel.cost != null && !infoLevel.available ? `<span class="upgrade-reason">${esc(infoLevel.reason)}</span>` : ''}
      </div>
      ${infoLevel.cost != null ? `<button type="button" class="btn btn-primary btn-sm" data-upgrade="level"${infoLevel.available ? '' : ' disabled'}>扩建 · ${infoLevel.cost} 两</button>` : ''}
    </div>
    <div class="upgrade-row${infoAmb.available ? '' : ' is-max'}">
      <div class="upgrade-info">
        <b>${infoAmb.cost != null ? `修葺雅境 · 第 ${infoAmb.next} 重` : '雅境已至五重'}</b>
        <small>${infoAmb.cost != null ? `需银两 ${infoAmb.cost} · 添置屏风、花木与灯烛，客流更旺` : '一室清雅，已是极致。'}</small>
        ${infoAmb.cost != null && !infoAmb.available ? `<span class="upgrade-reason">${esc(infoAmb.reason)}</span>` : ''}
      </div>
      ${infoAmb.cost != null ? `<button type="button" class="btn btn-primary btn-sm" data-upgrade="ambience"${infoAmb.available ? '' : ' disabled'}>修葺 · ${infoAmb.cost} 两</button>` : ''}
    </div>
  </section>`;
}

function chooseTeaOption(kind, id) {
  if (!state) return;
  const map = { menuId: data.MENU_MAP, pricingId: data.PRICING_MAP, eventId: data.EVENT_MAP };
  const item = map[kind]?.[id];
  if (!item) return;
  if (item.reqLevel && state.tea.level < item.reqLevel) {
    audio.sfx('error');
    showToast(`需将茶肆升至 ${item.reqLevel} 级，方可启用「${item.name}」`, 'error');
    return;
  }
  const res = game.setTeaSetup(state, { [kind]: id });
  if (!res.ok) { showToast(res.reason || '无法更换', 'error'); audio.sfx('error'); return; }
  persist();
  audio.sfx('click');
  renderTea();
}

async function handleTeaOpen() {
  if (!state) return;
  if (ui.bountyBusy || !els.modalRoot.hidden) return;
  if (isLongStage(state)) {
    const action = wuxia.getLongLifeActions(state).find((a) => a.id === 'teahouse');
    if (!action?.available) { showToast(action?.reason || '此刻无法开张', 'error'); audio.sfx('error'); return; }
    let res;
    try {
      res = wuxia.doMonthlyAction(state, 'teahouse', {});
    } catch (err) {
      console.error('[武侠的日常] 长卷茶肆开张失败', err);
      showToast('茶肆开张失败，请稍后再试', 'error'); audio.sfx('error'); return;
    }
    if (!res?.ok) { showToast(res?.reason || '开张失败', 'error'); audio.sfx('error'); return; }
    state.tea.openedToday = true;
    persist();
    renderAll();
    audio.sfx('coin');
    const deltas = res.deltas || {};
    await openModal(`<div class="ending-wrap v2-result-modal">
      <div class="m-eyebrow"><span class="seal seal-sm">茶</span>听雨茶肆 · 月张开张</div>
      <h2 class="m-title" id="modal-title">${esc(res.title || '开门迎客')}</h2>
      <p class="m-text">${esc(res.text || '茶烟升起，客似云来。')}</p>
      <div class="delta-row">${buildDeltaChips(deltas)}</div>
      ${(res.pendingEvents || []).length ? `<p class="m-note">茶肆里似乎还有后续……请到「起居」查看新事件。</p>` : ''}
      <div class="m-actions"><button type="button" class="btn btn-primary btn-lg" data-v2-result-close>收下茶钱 →</button></div>
    </div>`, {
      className: 'modal-ink v2-result',
      dismissible: true,
      onMount({ content: c, close }) {
        c.querySelector('[data-v2-result-close]')?.addEventListener('click', () => close('ok'));
      },
    });
    if (els.main) els.main.scrollTop = 0;
    return;
  }
  const can = game.canRunTeaSession(state);
  if (!can.ok) { showToast(can.reason || '此刻无法开张', 'error'); audio.sfx('error'); return; }
  if (state.location !== 'tea') game.setLocation(state, 'tea');
  const res = game.runTeaSession(state);
  if (!res.ok) { showToast(res.reason || '开张失败', 'error'); audio.sfx('error'); return; }
  finishAction(res, data.ACTION_MAP.tea_open);
}

function handleUpgrade(kind) {
  if (!state) return;
  const res = game.upgradeTea(state, kind);
  if (!res.ok) { audio.sfx('error'); showToast(res.reason || '暂时无法修缮', 'error'); return; }
  persist();
  renderAll();
  audio.sfx('coin');
  const tea = state.tea;
  const levelInfo = data.TEA_LEVEL_MAP[tea.level];
  showToast(kind === 'level' ? `茶肆已扩建为「${levelInfo?.name || '新肆'}」` : `雅境修葺至第 ${tea.ambience} 重，满室清雅`, 'gold');
  if (res.chapters?.length) void finishWardrobeChapters(res.chapters);
}

/* ============================================================
   江湖
   ============================================================ */
function reqChipsHtml(req = {}, { requiresFrontier = false } = {}) {
  const chips = [];
  const cur = {
    martial: state.martial,
    chivalry: state.chivalry,
    charm: game.getOutfitStats(state).charm,
  };
  for (const [key, label] of [['martial', '武学'], ['chivalry', '侠义'], ['charm', '风华']]) {
    if (req[key] == null) continue;
    const met = cur[key] >= req[key];
    chips.push(`<span class="chip ${met ? 'is-met' : 'is-unmet'}">${label} ≥ ${req[key]}</span>`);
  }
  if (requiresFrontier) {
    const met = (state.unlockedLocations || []).includes('frontier');
    chips.push(`<span class="chip ${met ? 'is-met' : 'is-unmet'}">朔方关</span>`);
  }
  if (!chips.length) chips.push('<span class="chip">无门槛</span>');
  return chips.join('');
}

function renderJianghu({ forceArt = false } = {}) {
  void forceArt;
  if (!state) return;
  const weather = game.getWeather(state);
  const chapters = game.getChapters(state);
  const claimed = chapters.filter((c) => c.status === 'claimed').length;
  const current = chapters.find((c) => c.status !== 'claimed');
  const frontierUnlocked = (state.unlockedLocations || []).includes('frontier');
  const date = game.getDateInfo(state);

  els.jianghuNote.textContent = `今日${weather.name} · ${weather.desc}`;

  els.chapterPanel.innerHTML = `<div class="chapter-head">
      <h2><span class="seal">卷</span>浮生卷</h2>
      <div class="chapter-progress"><span>已阅 ${claimed} / ${chapters.length}</span><div class="bar bar-gold"><i style="width:${Math.round((claimed / chapters.length) * 100)}%"></i></div></div>
    </div>
    <p class="chapter-intro">第一幕 · 汴京烟雨。十四日里，六段故事；章回达成即自动领取，奖励直接入账。</p>
    <div class="chapter-list">${chapters.map((ch, i) => {
      const isCurrent = current && current.id === ch.id;
      const stamp = ch.status === 'claimed' ? '已阅' : ch.status === 'available' ? '可领' : '未启';
      return `<div class="chapter-item${ch.status === 'claimed' ? ' is-claimed' : ''}${isCurrent ? ' is-current' : ''}${ch.status === 'locked' ? ' is-locked' : ''}">
        <span class="chapter-order">${CHAPTER_NUM[i] || toCn(i + 1)}</span>
        <div class="chapter-body">
          <div class="chapter-title-row"><h3>${esc(ch.title)}</h3><span class="chapter-sub">${esc(ch.sub || '')}</span></div>
          <p class="chapter-desc">${esc(ch.desc)}</p>
          <div class="chapter-req-row"><span class="chip ${ch.status === 'claimed' ? 'is-met' : ''}">${esc(ch.reqText || ch.progressText || '')}</span></div>
          <p class="chapter-reward">章回所得 · ${esc(ch.rewardText || '落笔有痕')}</p>
        </div>
        <div class="chapter-status"><span class="stamp ${ch.status === 'claimed' ? '' : (isCurrent ? 'is-current' : 'is-locked')}">${stamp}</span></div>
      </div>`;
    }).join('')}</div>
    <p class="chapter-foot">${frontierUnlocked
      ? '朔方关已开，关楼上的旗正等你去看。'
      : '完成第五章「关山故人」（第 8 日后 · 武学 40 · 名望 30），朔方关将为你开启。'}
      <br>行至第十四日夜尽，浮生卷将落笔成结局。</p>`;

  const bounties = state.bounties || [];
  const today = date.label;
  els.bountyPanel.innerHTML = `<div class="bounty-head">
      <h2><span class="seal">令</span>今日悬赏</h2>
      <span class="bounty-date">${esc(today)} · 每桩耗一时辰</span>
    </div>
    <div class="frontier-note${frontierUnlocked ? ' is-open' : ''}">
      <span class="seal seal-dark">关</span>
      <span>${frontierUnlocked
        ? '<b>朔方关已开</b> · 边关悬赏已列于榜上；也可在起居中前往朔方关巡关、望远。'
        : '<b>朔方关尚未开启</b> · 完成第五章「关山故人」后，边关悬赏与巡关将一并解锁。'}</span>
    </div>
    ${bounties.length ? bounties.map((b) => {
      const can = game.canDoBounty(state, b.id);
      const done = b.done === true;
      const reqs = reqChipsHtml(b.req || {}, { requiresFrontier: !!b.requiresFrontier });
      let actionHtml = '';
      if (done) actionHtml = '';
      else if (can.ok) actionHtml = `<button type="button" class="btn btn-primary bounty-btn" data-bounty-id="${esc(b.id)}">接下此令 <span>→</span></button>`;
      else actionHtml = `<span class="bounty-lock-note" title="${esc(can.reason || '')}">${esc(can.reason || '暂不可接')}</span>`;
      return `<article class="bounty-card paper${done ? ' is-done' : ''}">
        <div class="bounty-top">
          <span class="seal bounty-seal">${esc(b.seal || '令')}</span>
          <div class="bounty-title-wrap"><h3>${esc(b.title)}</h3><p class="bounty-giver">${esc(b.giver || '')} 所托 · 体力 -${b.energyCost || 0}</p></div>
          <span class="bounty-place">${esc(b.placeName || '汴京')}</span>
        </div>
        <p class="bounty-desc">${esc(b.desc || '')}</p>
        <p class="bounty-reward-text">酬谢 · ${esc(b.rewardText || '银两 · 名望 · 侠义')}</p>
        <div class="bounty-foot">
          <div class="bounty-reqs">${reqs}</div>
          ${actionHtml}
        </div>
      </article>`;
    }).join('') : '<div class="paper bounty-empty">今日榜上无令，且安心经营茶肆。</div>'}`;
}

function pickBountyQuote(deltas = {}) {
  const entries = Object.entries(deltas).filter(([k, v]) => k !== 'energy' && Number(v) > 0);
  if (!entries.length) return '江湖路远，今日且记一笔。';
  entries.sort((a, b) => Number(b[1]) - Number(a[1]));
  const top = entries[0][0];
  if (top === 'chivalry') return '侠之一字，不在嘴上，在脚下。';
  if (top === 'fame') return '州桥的风，会把今日的事传得很远。';
  if (top === 'silver') return '茶钱有着落了，日子也踏实了几分。';
  if (top === 'martial') return '剑锋又利了一分，心里也更定了一分。';
  if (top === 'mood') return '心里熨帖，连檐下的风都温柔了些。';
  return '江湖路远，今日且记一笔。';
}

function bountyChoiceHtml(bounty) {
  return `<div class="bounty-modal">
    <div class="m-eyebrow"><span class="seal seal-sm">令</span>江湖令 · ${esc(bounty.placeName || '汴京')}</div>
    <h2 class="m-title" id="modal-title">${esc(bounty.title)}</h2>
    <p class="m-sub">${esc(bounty.giver || '')} 所托 · 耗体力 ${bounty.energyCost || 0} · 一时辰</p>
    <p class="m-text bounty-narrative">${esc(bounty.desc || '')}</p>
    <div class="bounty-choice-label">此事如何了结</div>
    <div class="choice-list">${(bounty.choices || []).map((c, i) => `<button type="button" class="choice-card" data-choice="${i}">
      <span class="choice-seal">${i === 0 ? '甲' : '乙'}</span>
      <span class="choice-body"><b>${esc(c.label)}</b><small>${esc(c.hint || '')}</small></span>
      <span class="choice-arrow">→</span>
    </button>`).join('')}</div>
    <p class="m-note">不同选择，所得银两、名望、侠义各有偏向；一经了结，不可反悔。</p>
  </div>`;
}

function bountyOutcomeHtml(res) {
  const b = res.bounty || {};
  const c = res.choice || {};
  const o = res.outcome || {};
  return `<div class="bounty-outcome">
    <div class="m-eyebrow"><span class="seal seal-sm">了</span>江湖令 · 已了结</div>
    <h2 class="m-title" id="modal-title">${esc(o.title || b.title || '江湖令')}</h2>
    <p class="m-sub">${esc(b.giver || '')} 所托 · ${esc(o.label || c.label || '')}</p>
    <p class="m-text bounty-narrative">${esc(o.text || c.text || '')}</p>
    <div class="delta-row">${buildDeltaChips(res.deltas)}</div>
    <p class="bounty-outcome-quote">${esc(pickBountyQuote(res.deltas || c.deltas || {}))}</p>
    <div class="m-actions"><button type="button" class="btn btn-primary btn-lg" data-outcome-close>就此别过 →</button></div>
  </div>`;
}

function playBounty(bounty) {
  return new Promise((resolve) => {
    let settled = null;
    let resolving = false;
    openModal(bountyChoiceHtml(bounty), {
      className: 'modal-bounty',
      dismissible: true,
      onMount({ content, close }) {
        content.querySelectorAll('[data-choice]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (resolving) return;
            const idx = Number(btn.dataset.choice);
            resolving = true;
            content.querySelectorAll('[data-choice]').forEach((b) => { b.disabled = true; });
            const res = game.resolveBounty(state, bounty.id, idx);
            if (!res.ok) {
              resolving = false;
              content.querySelectorAll('[data-choice]').forEach((b) => { b.disabled = false; });
              audio.sfx('error');
              showToast(res.reason || '此事暂时做不得', 'error');
              return;
            }
            settled = res;
            audio.sfx('success');
            content.innerHTML = bountyOutcomeHtml(res);
            els.modalPanel.scrollTop = 0;
            const outcomeBtn = content.querySelector('[data-outcome-close]');
            outcomeBtn?.addEventListener('click', () => close('done'));
            outcomeBtn?.focus({ preventScroll: true });
          });
        });
      },
    }).then(() => resolve(settled));
  });
}

async function handleBountyClick(bountyId) {
  if (!state || ui.bountyBusy || !els.modalRoot.hidden) return;
  const bounty = (state.bounties || []).find((b) => b.id === bountyId);
  if (!bounty) return;
  const can = game.canDoBounty(state, bountyId);
  if (!can.ok) { audio.sfx('error'); showToast(can.reason || '暂不可接', 'error'); return; }
  ui.bountyBusy = true;
  try {
    const res = await playBounty(bounty);
    if (!res) return;
    ui.echo = {
      title: res.bounty?.title || bounty.title,
      text: res.outcome?.text || res.choice?.text || '',
      deltas: res.deltas || {},
    };
    persist();
    renderAll();
    reactChar();
    spawnFloats(res.deltas || {});
    await handleFollowUps(res);
  } catch (err) {
    console.error('[武侠的日常] 悬赏流程异常', err);
  } finally {
    ui.bountyBusy = false;
  }
}

/* ============================================================
   手札
   ============================================================ */
function renderJournal({ forceArt = false } = {}) {
  void forceArt;
  if (!state) return;
  const stats = game.getOutfitStats(state);
  const date = game.getDateInfo(state);
  const owned = game.getOwnedCount(state);
  const tea = state.tea;
  const levelInfo = data.TEA_LEVEL_MAP[tea.level] || data.TEA_LEVELS[0] || { name: '一间小肆' };
  const origin = data.ORIGIN_MAP[state.originId] || data.ORIGINS[0];
  const log = Array.isArray(state.log) ? state.log : [];

  // 日志按日分组，最新在上
  const groups = new Map();
  for (const entry of log) {
    const d = Number(entry.day) || 1;
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(entry);
  }
  const days = Array.from(groups.keys()).sort((a, b) => b - a);
  const logHtml = days.length ? days.map((d) => {
    const info = game.getDateInfo({ day: d });
    const entries = [...groups.get(d)].reverse();
    return `<div class="log-day">
      <div class="log-day-head"><span>第${toCn(d)}日 · ${esc(info.label)}</span><small>${entries.length} 笔</small></div>
      ${entries.map((e) => `<div class="log-entry kind-${esc(e.kind || 'story')}">
        <span class="log-phase">${esc(e.phaseName || '')}</span>
        <p class="log-text">${esc(e.text || '')}</p>
      </div>`).join('')}
    </div>`;
  }).join('') : '<div class="log-empty">手札尚白，等你落笔。</div>';

  els.journalLog.innerHTML = `<div class="journal-head"><h2><span class="seal">记</span>浮生日志</h2><span>共 ${log.length} 笔 · 最新在上</span></div>
    <div class="log-scroll">${logHtml}</div>`;

  const bountyCount = log.filter((e) => e.kind === 'bounty').length;
  const future = state.day <= data.CHAPTER_DAY_LIMIT ? `第一幕尚有 <b>${data.CHAPTER_DAY_LIMIT - state.day + 1}</b> 日` : `第一幕已落笔，正在续写第 <b>${state.day - data.CHAPTER_DAY_LIMIT}</b> 日`;
  els.journalProfile.innerHTML = `<div class="profile-head">
      <span class="seal">${esc(state.profile?.originName ? (state.profile.originName[0] || '侠') : (ORIGIN_SEALS[state.originId] || '客'))}</span>
      <div><h2>${esc(state.name)}</h2><p>${esc(state.profile?.originName || origin.title || origin.name)} · ${esc(data.VOLUME_NAME)}</p></div>
    </div>
    <div class="profile-stats">
      <div class="profile-stat"><span>当前日期</span><b>${esc(date.label)}</b></div>
      <div class="profile-stat"><span>银两</span><b>${state.silver} 两</b></div>
      <div class="profile-stat"><span>茶肆等级</span><b>${tea.level} 级 · ${esc(levelInfo.name)}</b></div>
      <div class="profile-stat"><span>雅境</span><b>${tea.ambience} / ${data.AMBIENCE_MAX} 重</b></div>
      <div class="profile-stat"><span>茶肆声望</span><b>${tea.fame}</b></div>
      <div class="profile-stat"><span>开张次数</span><b>${tea.totalSessions || 0} 次</b></div>
      <div class="profile-stat"><span>茶肆流水</span><b>${tea.totalRevenue || 0} 两</b></div>
      <div class="profile-stat"><span>衣橱藏品</span><b>${owned.owned} / ${owned.total}</b></div>
      <div class="profile-stat"><span>悬赏了结</span><b>${bountyCount} 桩</b></div>
      <div class="profile-stat"><span>浮生卷</span><b>${state.claimedChapters?.length || 0} / 6</b></div>
    </div>
    <p class="profile-note">${future} · 当前风华 <b>${stats.charm}</b>，气质偏 <b>${esc(stats.dominant)}</b>。${tea.fame >= 55 ? '听雨茶肆的名声，已经传遍半个汴京。' : tea.fame >= 30 ? '听雨茶肆渐渐有了自己的茶客。' : '听雨茶肆的炉火，才刚烧旺。'}</p>`;

  const earned = new Set([...(state.endingHistory || []), ...(state.lastEnding ? [state.lastEnding.id] : [])].filter(Boolean));
  const endingIds = data.ENDINGS.map((e) => e.id);
  els.journalEndings.innerHTML = `<h3><span class="seal">终</span>结局图鉴</h3>
    ${data.ENDINGS.map((e) => {
      const isEarned = earned.has(e.id);
      const isCurrent = state.lastEnding?.id === e.id;
      return `<div class="ending-row${isEarned ? ' is-earned' : ''}${isCurrent ? ' is-current' : ''}" title="${esc(e.conditionText || '')}">
        <span class="ending-mark">${isEarned ? '终' : '·'}</span>
        <span class="ending-title">${esc(e.title)}</span>
        <small>${isEarned ? (isCurrent ? '本次落笔' : '已写就') : esc(e.conditionText || '尚未写就')}</small>
      </div>`;
    }).join('')}
    <p class="m-note" style="margin-top:7px;">共 ${endingIds.length} 个结局 · 已写就 ${earned.size} 个。第十四日夜尽时落笔。</p>`;

  els.journalActions.innerHTML = `<h3><span class="seal">存</span>浮生存档</h3>
    <div class="action-buttons">
      <button type="button" class="btn btn-dark" data-journal-action="save">立即存档</button>
      <button type="button" class="btn btn-dark" data-journal-action="help">浮生须知</button>
      <button type="button" class="btn btn-dark" data-journal-action="home">回到封面</button>
      <button type="button" class="btn btn-primary" data-journal-action="long">跳过入世 · 直入江湖长卷</button>
      <button type="button" class="btn btn-danger" data-journal-action="restart">重开一卷</button>
    </div>
    <p class="save-note">进度自动保存在本机浏览器。换设备或清理站点数据会丢失存档，重要进度可在「手札」中确认已存档。想现在就遇到三百余人？可点「跳过入世 · 直入江湖长卷」（入世小传与六章悬赏将不再结算）。</p>`;
}


function endingEarnedForJournal() {
  try {
    const ov = wuxia.getPowerOverview(state);
    return ((ov && ov.endings) || []).filter((e) => e.unlocked).length;
  } catch { return 0; }
}
function endingTotalForJournal() { return (data.ENDINGS.length); }

function renderWxJournal() {
  const root = els.wxJournal;
  if (!root || !state) return;
  const profile = state.profile || {};
  const v2 = state.v2 || {};
  const player = v2.player || {};
  let views = [];
  let overview = null;
  try {
    views = wuxia.getAllNpcViews(state) || [];
    overview = wuxia.getPowerOverview(state);
  } catch (err) { console.warn('[武侠的日常] 长卷手札读取失败', err); }
  const byId = new Map(views.map((v) => [v.id, v]));
  const partnerNames = (player.partners || []).map((id) => byId.get(id)?.name).filter(Boolean);
  const loverNames = (player.lovers || []).map((id) => byId.get(id)?.name).filter(Boolean);
  const childNames = (player.children || []).map((id) => {
    const c = byId.get(id);
    return c ? `${c.name}（${c.age} 岁）` : null;
  }).filter(Boolean);
  const heir = player.heirId ? byId.get(player.heirId) : null;
  const log = Array.isArray(v2.log) ? v2.log : [];
  const logHtml = log.length ? [...log].reverse().slice(0, 100).map((e) => {
    const label = e.monthLabel || (e.monthIndex != null ? `第 ${e.monthIndex + 1} 月` : '');
    return `<div class="log-entry kind-${esc(e.kind || 'story')}">
      <span class="log-phase">${esc(label)}</span>
      <p class="log-text">${esc(e.text || e.title || '')}</p>
    </div>`;
  }).join('') : '<div class="log-empty">长卷尚白，等你落笔。</div>';

  const endings = Array.isArray(overview?.endings) ? overview.endings : [];
  const endingHtml = endings.length ? endings.map((e) => (
    `<div class="ending-row${e.earned ? ' is-earned' : ''}" title="${esc(e.conditionText || e.desc || '')}">
      <span class="ending-mark">${e.earned ? '终' : '·'}</span>
      <span class="ending-title">${esc(e.title)}</span>
      <small>${e.earned ? '已写就' : esc(e.conditionText || '尚未写就')}</small>
    </div>`
  )).join('') : '<p class="m-note">本纪结局将在长卷中逐步写就。</p>';

  const factionName = player.isEmperor
    ? (player.emperorTitle || '女帝')
    : (player.rulerTitle || player.rankTitle || '无门无派');
  const info = (() => { try { return wuxia.getMonthInfo(state); } catch { return { label: '江湖长卷' }; } })();
  root.innerHTML = `<div class="view-head">
      <div class="view-heading">
        <p class="eyebrow">本纪 · 家谱 · 纸上江湖</p>
        <h1 class="view-title">长卷手札</h1>
      </div>
      <p class="view-quote">记下这一世的茶烟、刀光与爱恨，好让下一代接着走。</p>
    </div>
    <div class="journal-grid">
      <section class="paper journal-log" aria-label="长卷日志">
        <div class="journal-head"><h2><span class="seal">记</span>长卷日志</h2><span>共 ${log.length} 笔 · 最新在上</span></div>
        <div class="log-scroll">${logHtml}</div>
      </section>
      <aside class="journal-side">
        <section class="paper journal-profile">
          <div class="profile-head">
            <span class="seal">${esc((profile.originName || '侠')[0] || '侠')}</span>
            <div><h2>${esc(state.name)}</h2><p>${esc(profile.originName || '侠客')} · ${esc(info.label)}</p></div>
          </div>
          <div class="profile-stats">
            <div class="profile-stat"><span>性别</span><b>${profile.gender === 'male' ? '男' : '女'}</b></div>
            <div class="profile-stat"><span>年龄</span><b>${state.v2?.age ?? profile.age ?? 18} 岁</b></div>
            <div class="profile-stat"><span>身份</span><b>${esc(factionName)}</b></div>
            <div class="profile-stat"><span>世代</span><b>第 ${player.generation || 1} 代</b></div>
            <div class="profile-stat"><span>影响力</span><b>${player.influence ?? 0}</b></div>
            <div class="profile-stat"><span>领导力</span><b>${player.leadership ?? 0}</b></div>
            <div class="profile-stat"><span>伴侣</span><b>${esc(partnerNames.join('、') || '暂无')}</b></div>
            <div class="profile-stat"><span>情人/暧昧</span><b>${esc([...loverNames].join('、') || '暂无')}</b></div>
            <div class="profile-stat"><span>子嗣</span><b>${esc(childNames.join('、') || '暂无')}</b></div>
            <div class="profile-stat"><span>传人</span><b>${esc(heir ? `${heir.name}（${heir.age} 岁）` : '未立')}</b></div>
          </div>
          <p class="profile-note">天赋：${esc((profile.traits || []).map((t) => t.name).join('、') || '—')} · 心结：${esc((profile.traits || []).filter((t) => t.kind === 'flaw').map((t) => t.name).join('、') || '—')}</p>
        </section>
        <section class="paper journal-endings">
          <h3><span class="seal">成</span>成就</h3>
          <div class="ending-row is-earned"><span class="ending-mark">录</span><span class="ending-title">入世小传 ${(state.endingHistory || []).length} / ${data.ENDINGS.length}</span><small>收入设置 → 成就图鉴</small></div>
          <div class="ending-row is-earned"><span class="ending-mark">录</span><span class="ending-title">本纪 ${endingEarnedForJournal()} / 16</span><small>收入设置 → 成就图鉴</small></div>
          <button type="button" class="btn btn-paper btn-sm" data-wx-journal-action="achieve" style="margin-top:6px;">打开成就图鉴 →</button>
          <p class="m-note" style="margin-top:7px;">成就见右上角菜单「成就图鉴」。</p>
        </section>
        <section class="panel-dark journal-actions">
          <h3><span class="seal">存</span>长卷存档</h3>
          <div class="action-buttons">
            <button type="button" class="btn btn-dark" data-wx-journal-action="save">立即存档</button>
            <button type="button" class="btn btn-dark" data-wx-journal-action="help">浮生须知</button>
            <button type="button" class="btn btn-dark" data-wx-journal-action="home">回到封面</button>
            <button type="button" class="btn btn-danger" data-wx-journal-action="restart">重开一卷</button>
          </div>
          <p class="save-note">进度自动保存在本机浏览器。换设备或清理站点数据会丢失存档，重要进度可在「手札」中确认已存档。</p>
        </section>
      </aside>
    </div>`;
}

/* ============================================================
   视图切换与总渲染
   ============================================================ */
function getTabOrder() {
  return isLongStage(state) ? TAB_ORDER_LONG : TAB_ORDER_RUSHI;
}

function isTabAllowed(tab) {
  return getTabOrder().includes(tab);
}

function updateNavVisibility() {
  if (!state) return;
  const long = isLongStage(state);
  const order = getTabOrder();
  for (const btn of $$('[data-tab]')) {
    const tab = btn.dataset.tab;
    const mode = btn.dataset.mode;
    let visible = order.includes(tab);
    if (mode === 'long') visible = visible && long;
    if (mode === 'rushi') visible = visible && !long;
    btn.hidden = !visible;
    btn.style.display = visible ? '' : 'none';
    const keyEl = btn.querySelector('.nav-key');
    if (keyEl) {
      const idx = order.indexOf(tab);
      keyEl.textContent = idx >= 0 ? String(idx + 1) : '';
    }
    if (btn.closest('.rail-nav')) btn.setAttribute('aria-current', tab === ui.tab ? 'page' : 'false');
    if (btn.closest('.mobile-nav')) btn.classList.toggle('active', tab === ui.tab);
  }
}

function renderActiveView({ forceArt = false } = {}) {
  if (!state) return;
  if (!isTabAllowed(ui.tab)) ui.tab = 'life';
  const long = isLongStage(state);
  const viewFor = long
    ? ({ life: 'longlife', wardrobe: 'wardrobe', tea: 'tea', people: 'people', gossip: 'gossip', power: 'power', journal: 'wxjournal' }[ui.tab] || 'longlife')
    : ui.tab;
  const views = $$('.view', els.main);
  for (const v of views) {
    v.hidden = v.dataset.view !== viewFor;
  }
  updateNavVisibility();
  if (long) {
    if (ui.tab === 'life' || ui.tab === 'people' || ui.tab === 'gossip' || ui.tab === 'power') {
      try {
        renderWuxiaTab(ui.tab, state);
      } catch (err) {
        console.error('[武侠的日常] 长卷界面渲染失败', err);
        const box = document.getElementById(`wx-${ui.tab}`);
        if (box) box.innerHTML = '<section class="paper" style="padding:24px;"><h2>长卷暂未展开</h2><p>界面脚本尚未就绪，请稍后重试或回到封面。</p></section>';
      }
    } else if (ui.tab === 'wardrobe') renderWardrobe({ forceArt });
    else if (ui.tab === 'tea') renderTea({ forceArt });
    else if (ui.tab === 'journal') renderWxJournal();
  } else {
    if (ui.tab === 'life') renderLife({ forceArt });
    else if (ui.tab === 'wardrobe') renderWardrobe({ forceArt });
    else if (ui.tab === 'tea') renderTea({ forceArt });
    else if (ui.tab === 'jianghu') renderJianghu({ forceArt });
    else if (ui.tab === 'journal') renderJournal({ forceArt });
  }
}

function renderAll({ forceArt = false } = {}) {
  if (!state || ui.screen !== 'game') return;
  document.body.dataset.stage = isLongStage(state) ? 'long' : 'rushi';
  renderTopbar();
  renderRail();
  renderActiveView({ forceArt });
  updateSoundButton();
}

function switchTab(tab) {
  if (!state || !TAB_META[tab] || !isTabAllowed(tab)) return;
  if (ui.tab === tab) {
    if (['life', 'wardrobe', 'tea', 'people', 'gossip', 'power'].includes(tab)) renderActiveView({ forceArt: true });
    return;
  }
  if (ui.tab === 'wardrobe') ui.tryOn = null;
  ui.tab = tab;
  audio.sfx('tab');
  renderActiveView({ forceArt: true });
  if (els.main) els.main.scrollTop = 0;
  if (ui.screen === 'game') window.scrollTo({ top: 0, behavior: 'auto' });
}

/* ============================================================
   弹窗系统
   ============================================================ */
const modalState = { resolve: null, dismissible: true, lastFocus: null };

function openModal(html, { className = '', dismissible = true, onMount = null } = {}) {
  return new Promise((resolve) => {
    if (modalState.resolve) {
      const prev = modalState.resolve;
      modalState.resolve = null;
      prev(null);
    }
    modalState.resolve = resolve;
    modalState.dismissible = dismissible;
    modalState.lastFocus = document.activeElement;
    els.modalRoot.hidden = false;
    els.modalPanel.className = `modal-panel ${className}${dismissible ? '' : ' is-static'}`;
    els.modalContent.innerHTML = html;
    document.body.classList.add('modal-open');
    els.modalPanel.scrollTop = 0;
    if (onMount) onMount({ content: els.modalContent, panel: els.modalPanel, close: closeModal });
    requestAnimationFrame(() => {
      if (els.modalRoot.hidden) return;
      const target = els.modalContent.querySelector('[autofocus]')
        || els.modalContent.querySelector('.btn-primary:not(:disabled)')
        || els.modalContent.querySelector('button:not(:disabled), input:not(:disabled)')
        || els.modalPanel;
      try { target.focus({ preventScroll: true }); } catch { /* ignore */ }
    });
  });
}

function closeModal(value = null) {
  if (els.modalRoot.hidden) return;
  const resolve = modalState.resolve;
  modalState.resolve = null;
  els.modalRoot.hidden = true;
  els.modalContent.innerHTML = '';
  els.modalPanel.className = 'modal-panel';
  document.body.classList.remove('modal-open');
  const last = modalState.lastFocus;
  modalState.lastFocus = null;
  if (last && document.contains(last)) {
    try { last.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
  if (typeof resolve === 'function') resolve(value);
}

function confirmDialog({ title, text, confirmLabel = '确定', cancelLabel = '再想想', seal = '问' } = {}) {
  const html = `<div class="confirm-body">
    <div class="m-eyebrow"><span class="seal seal-sm">${esc(seal)}</span>且慢一步</div>
    <h2 class="m-title" id="modal-title">${esc(title || '确定如此？')}</h2>
    <p class="m-text">${esc(text || '')}</p>
    <div class="m-actions">
      <button type="button" class="btn btn-paper" data-confirm="cancel">${esc(cancelLabel)}</button>
      <button type="button" class="btn btn-primary" data-confirm="ok">${esc(confirmLabel)}</button>
    </div>
  </div>`;
  return openModal(html, {
    className: 'modal-confirm',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelectorAll('[data-confirm]').forEach((btn) => {
        btn.addEventListener('click', () => close(btn.dataset.confirm === 'ok'));
      });
    },
  }).then((v) => v === true);
}

/* ---------- 角色创建 · 侠客与命运签 ---------- */
function creationShellHtml() {
  return `<div class="creation-head">
      <div class="m-eyebrow"><span class="seal seal-sm">题</span>入卷题名 · 摇一签江湖</div>
      <h2 class="m-title" id="modal-title">你是一个侠客。摇一签，入江湖。</h2>
      <p class="m-sub">基础身份是侠客。摇一签，可重抽、可改出身。</p>
    </div>
    <form id="create-form" novalidate>
      <div class="v2-create-top">
        <div class="v2-create-name">
          <label class="field-label" for="create-name">姓名 · 至多八字</label>
          <div class="name-row">
            <input class="name-input" id="create-name" name="name" type="text" maxlength="8" autocomplete="off" spellcheck="false" value="沈听澜" placeholder="沈听澜" aria-label="主角姓名">
            <button type="button" class="btn btn-paper" id="btn-random-name">换个名字</button>
          </div>
        </div>
        <div class="v2-create-gender">
          <span class="field-label">性别 · 均可攻略任何性别</span>
          <div class="gender-row" id="gender-row" role="radiogroup" aria-label="选择性别"></div>
        </div>
      </div>
      <section class="fate-panel" aria-label="命运签">
        <div class="fate-head">
          <div><span class="seal seal-sm">签</span><b>命运签</b><small>天赋、心结、秘密与旧识由签文决定；可重抽，也可自选出身</small></div>
          <button type="button" class="btn btn-paper btn-sm" id="btn-reroll">重抽签文</button>
        </div>
        <div id="fate-body"></div>
      </section>
      <p class="field-label origin-label">起点出身 <small>（可改；只影响起点与人情，不锁上限）</small></p>
      <div class="origin-grid v2-origin-grid" id="origin-grid" role="radiogroup" aria-label="选择出身"></div>
      <div class="creation-foot">
        <p class="m-note">出身只定起点，不锁上限。</p>
        <div class="m-actions" style="margin-top:0;">
          <button type="button" class="btn btn-paper" data-create-cancel>再想想</button>
          <button type="submit" class="btn btn-primary btn-lg">推门入世 →</button>
        </div>
      </div>
    </form>`;
}

function openCreation() {
  let opts;
  let fate;
  try {
    opts = wuxia.getCreationOptions();
    fate = wuxia.generateFate();
  } catch (err) {
    console.error('[武侠的日常] 命运签读取失败', err);
    showToast('命运签暂未就绪，请稍后再试', 'error');
    return Promise.resolve(null);
  }
  const traitMap = new Map([...(opts.traits || []), ...(opts.flaws || [])].map((t) => [t.id, t]));
  const originMap = new Map((opts.origins || []).map((o) => [o.id, o]));
  const secretMap = new Map((opts.secrets || []).map((x) => [x.id, x]));
  let selectedGender = fate.gender === 'male' ? 'male' : 'female';
  let selectedOrigin = fate.originId || opts.origins?.[0]?.id;
  let currentFate = fate;

  return openModal(creationShellHtml(), {
    className: 'modal-creation v2-creation',
    dismissible: true,
    onMount({ content, close }) {
      const form = content.querySelector('#create-form');
      const input = content.querySelector('#create-name');
      const randomBtn = content.querySelector('#btn-random-name');
      const genderRow = content.querySelector('#gender-row');
      const fateBody = content.querySelector('#fate-body');
      const originGrid = content.querySelector('#origin-grid');

      const relationItems = (f) => {
        if (Array.isArray(f.initialRelations) && f.initialRelations.length) return f.initialRelations;
        return (f.initialRelationIds || []).map((id) => ({ id, name: '故人', relation: '旧识' }));
      };

      const paint = () => {
        const origin = originMap.get(selectedOrigin) || opts.origins?.[0] || { name: '侠客', sub: '', desc: '' };
        const traits = (currentFate.traitIds || []).map((id) => traitMap.get(id)).filter(Boolean);
        const flaw = traitMap.get(currentFate.flawId);
        const secret = secretMap.get(currentFate.secretId);
        const rels = relationItems(currentFate);
        genderRow.innerHTML = [{ id: 'female', name: '女', sub: '她' }, { id: 'male', name: '男', sub: '他' }].map((g) => (
          `<button type="button" class="gender-btn${selectedGender === g.id ? ' is-selected' : ''}" data-gender="${g.id}" role="radio" aria-checked="${selectedGender === g.id}">
            <span class="gender-seal">${g.name}</span><span><b>${g.name}侠客</b><small>${g.sub}的江湖</small></span>
          </button>`
        )).join('');
        fateBody.innerHTML = `<div class="fate-grid">
          <div class="fate-item fate-origin"><span>出身</span><b>${esc(origin.name)}${currentFate.age ? ` · ${currentFate.age} 岁` : ''}</b><small>${esc(origin.sub || '')}</small></div>
          <div class="fate-item"><span>旧识</span><b>${esc(rels.map((r) => r.name).join('、') || '尚无旧识')}</b><small>${esc(rels.map((r) => r.relation || '旧识').join('、'))}</small></div>
          <div class="fate-item fate-span2"><span>天赋</span><div class="fate-chips">${traits.map((t) => `<span class="chip chip-gold" title="${esc(t.desc || '')}">${esc(t.name)}</span>`).join('') || '<span class="chip">未定</span>'}</div><small>${esc(traits.map((t) => t.name).join(' · '))}</small></div>
          ${flaw ? `<div class="fate-item"><span>心结 / 旧伤</span><b>${esc(flaw.name)}</b><small>${esc(flaw.desc || '')}</small></div>` : ''}
          ${secret ? `<div class="fate-item"><span>秘密</span><b>${esc(secret.name)}</b><small>${esc(secret.desc || '')}</small></div>` : ''}
        </div>`;
        originGrid.innerHTML = (opts.origins || []).map((o) => (
          `<button type="button" class="origin-card v2-origin${selectedOrigin === o.id ? ' is-selected' : ''}" data-origin="${esc(o.id)}" role="radio" aria-checked="${selectedOrigin === o.id}">
            <span class="origin-top"><span class="seal">${esc((o.name || '侠')[0] || '侠')}</span><span class="origin-name">${esc(o.name)}</span></span>
            <span class="origin-sub">${esc(o.sub || '')}</span>
            <span class="origin-desc">${esc(o.desc || '')}</span>
            <span class="origin-bonus"><span class="chip">${esc(o.bonusText || '')}</span></span>
          </button>`
        )).join('');
      };
      paint();

      content.addEventListener('click', (e) => {
        const t = e.target;
        if (t.closest('#btn-random-name')) {
          let next = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
          if (next === input.value) next = RANDOM_NAMES[(RANDOM_NAMES.indexOf(next) + 1) % RANDOM_NAMES.length];
          input.value = next;
          input.focus();
          input.select?.();
          audio.sfx('paper');
          return;
        }
        if (t.closest('#btn-reroll')) {
          try {
            currentFate = wuxia.generateFate();
            selectedOrigin = currentFate.originId || selectedOrigin;
            paint();
            audio.sfx('paper');
          } catch (err) {
            console.warn('[武侠的日常] 重抽失败', err);
            showToast('签筒晃了晃，什么也没掉出来', 'error');
          }
          return;
        }
        const genderBtn = t.closest('[data-gender]');
        if (genderBtn) {
          selectedGender = genderBtn.dataset.gender === 'male' ? 'male' : 'female';
          paint();
          audio.sfx('click');
          return;
        }
        const originBtn = t.closest('[data-origin]');
        if (originBtn) {
          selectedOrigin = originBtn.dataset.origin;
          paint();
          audio.sfx('click');
          return;
        }
        if (t.closest('[data-create-cancel]')) {
          close(null);
        }
      });

      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = Array.from(String(input.value || '').trim()).slice(0, 8).join('');
        const name = raw || '沈听澜';
        audio.sfx('open');
        close({
          name,
          gender: selectedGender,
          originId: selectedOrigin,
          traitIds: [...(currentFate.traitIds || [])],
          flawId: currentFate.flawId,
          secretId: currentFate.secretId,
          initialRelationIds: [...(currentFate.initialRelationIds || [])],
          seed: currentFate.seed,
        });
      });
      window.setTimeout(() => {
        try {
          input.focus({ preventScroll: true });
          const end = input.value.length;
          input.setSelectionRange(end, end);
        } catch { /* ignore */ }
      }, 60);
    },
  });
}

function introHtml() {
  return `<div class="intro-letter">
    <div class="m-eyebrow"><span class="seal seal-sm">卷</span>景和三年 · 春 · 汴京</div>
    <h2 class="m-title" id="modal-title">听雨茶肆</h2>
    <div class="m-text">${data.STORY_INTRO.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
    <div class="intro-sign">—— 景和三年 · 三月初七<span class="intro-seal">浮</span></div>
    <div class="m-actions"><button type="button" class="btn btn-primary btn-lg" data-intro-start>推门入世 →</button></div>
  </div>`;
}

function openIntro() {
  return openModal(introHtml(), {
    className: 'modal-intro',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelector('[data-intro-start]')?.addEventListener('click', () => close('ok'));
    },
  });
}

async function startNewRunFlow({ skipConfirm = false, skipPrologue = false } = {}) {
  if (savedExists && !skipConfirm) {
    const ok = await confirmDialog({
      title: '另开一卷？',
      text: '当前存档将被新的浮生覆盖，旧卷不再保留。若只是想念旧人，可择「留在旧卷」。',
      confirmLabel: '另开一卷',
      cancelLabel: '留在旧卷',
      seal: '卷',
    });
    if (!ok) return;
  }
  const created = await openCreation();
  if (!created) {
    if (state) renderAll();
    return;
  }
  const soundPref = state?.settings?.sound ?? (audio.enabled !== false);
  let fresh;
  try {
    fresh = wuxia.createV2State(created);
  } catch (err) {
    console.error('[武侠的日常] 创建侠客失败', err);
    showToast(err?.message || '入世失败，请刷新后再试', 'error');
    audio.sfx('error');
    return;
  }
  fresh.settings = { ...(fresh.settings || {}), sound: soundPref };
  audio.setEnabled(soundPref);
  savedExists = false;
  // 旧卷即将被覆盖：让标题页仍在进行的异步读档失效，避免旧档回填/覆盖新卷
  invalidateBestSave();
  await openIntro();
  enterGame(fresh);
  if (skipPrologue) {
    beginChangjuan();
  } else {
    persist();
    audio.sfx('open');
    showToast('第一幕 · 汴京烟雨 · 十四日入世', 'gold');
  }
}

/* ---------- 帮助 / 菜单 ---------- */
function openHelp() {
  const html = `<div>
    <div class="m-eyebrow"><span class="seal seal-sm">启</span>浮生须知 · 江湖路引</div>
    <h2 class="m-title" id="modal-title">入世之前，且读此卷</h2>
    <p class="help-intro">《武侠的日常》是一场侠客的江湖人生：开局摇一签出身、天赋、心结、秘密与旧识，先过十四日入世卷——开茶肆、换衣裳、练剑、行侠、也管几桩闲事；第十四日入世卷终，续写便进入三百余人的江湖长卷：月回合、年龄与婚育、好感与忠诚、吃瓜与修罗场、势力与称帝、继承人与换代，全在你的选择里。</p>
    <div class="help-grid">${HELP_ITEMS.map((it) => `<div class="help-item"><h3><span class="seal">${it.seal}</span>${it.title}</h3><p>${it.text}</p></div>`).join('')}</div>
    <div class="help-keys">
      <span><kbd>1</kbd>–<kbd>5</kbd> 入世卷：起居 / 衣橱 / 茶肆 / 江湖 / 手札</span>
      <span><kbd>1</kbd>–<kbd>7</kbd> 长卷：起居 / 衣橱 / 茶肆 / 人物 / 风闻 / 家业 / 手札</span>
      <span><kbd>Esc</kbd> 关闭弹窗</span>
      <span>入世卷每个行动耗一时辰与体力；长卷每月约 16 点精力</span>
      <span>进度自动存档于本机浏览器（v2 存档；旧入世卷存档不迁移）</span>
    </div>
    <div class="m-actions"><button type="button" class="btn btn-primary" data-help-close>知道了，且去闯荡 →</button></div>
  </div>`;
  return openModal(html, {
    className: 'modal-help',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelector('[data-help-close]')?.addEventListener('click', () => close('ok'));
    },
  });
}

/* ---------- 成就图鉴（收进「设置/菜单」） ---------- */
function buildAchievements() {
  const categories = [];
  // 入世小传（6）
  if (state) {
    const earned = new Set([...(state.endingHistory || []), ...(state.lastEnding ? [state.lastEnding.id] : [])]);
    categories.push({
      key: 'rushi', seal: '传', title: '入世小传', desc: '第一幕 · 十四日入世卷的六种落笔',
      items: data.ENDINGS.map((e) => ({ id: e.id, title: e.title, desc: e.conditionText || '', earned: earned.has(e.id), group: '入世' })),
    });
  }
  // 本纪（16）
  try {
    const ov = wuxia.getPowerOverview(state);
    const endings = (ov && ov.endings) || [];
    if (endings.length) {
      categories.push({
        key: 'bendi', seal: '纪', title: '本纪图鉴', desc: '江湖长卷 · 每一世，都是一本纪',
        items: endings.map((e) => ({ id: e.id, title: e.title, desc: e.sub || e.conditionText || '', earned: !!e.unlocked, group: '本纪' })),
      });
    }
  } catch (err) { console.warn('[武侠的日常] 读取本纪失败', err); }
  // 个人线（7 条核心人物线）
  try {
    const routes = wuxia.PERSONAL_ROUTES || [];
    if (routes.length && state?.v2?.started) {
      const bonds = state.v2.player?.flags?.routeBonds || {};
      categories.push({
        key: 'routes', seal: '线', title: '个人线', desc: '七位核心人物的四幕心事；走完一条，留一枚终章印记',
        items: routes.map((r) => {
          const npc = (wuxia.CORE_MAP && wuxia.CORE_MAP[r.npcId]) || null;
          const bond = bonds[r.npcId];
          return {
            id: `route_${r.npcId}`,
            title: `${npc ? npc.name + ' · ' : ''}${r.name || '个人线'}`,
            desc: bond ? `终章印记：${bond.endingLabel || r.endingLabel || '已完'}` : `四幕心事 · 终章印记：${r.endingLabel || '待落笔'}`,
            earned: !!bond,
            group: '个人线',
          };
        }),
      });
    }
  } catch (err) { console.warn('[武侠的日常] 读取个人线失败', err); }
  // 收藏与游历（衣橱）
  const items = [];
  try {
    const owned = game.getOwnedCount(state);
    items.push({ id: 'wardrobe_full', title: `衣橱藏品 · ${owned.owned}/${owned.total}`, desc: '集齐全部衣饰、发冠、面饰与兵刃', earned: owned.total > 0 && owned.owned >= owned.total, group: '收藏' });
    const stats = game.getOutfitStats(state);
    items.push({ id: 'charm_30', title: `风华 · ${Math.min(stats.charm, 30)}/30`, desc: '衣饰风华达到 30', earned: stats.charm >= 30, group: '收藏' });
    const usedPresets = new Set(state.settings?.presetsUsed || []);
    for (const preset of data.PRESETS) items.push({ id: `preset_${preset.id}`, title: `换装 · ${preset.name}`, desc: '一键换装此套预设', earned: usedPresets.has(preset.id), group: '收藏' });
  } catch { /* ignore */ }
  // 江湖
  if (state?.claimedChapters) {
    const byId = new Map(data.CHAPTERS.map((c) => [c.id, c]));
    items.push({ id: 'chapter_5', title: '关山故人', desc: '完成第五章并解锁朔方关', earned: state.claimedChapters.includes('ch5') || (state.unlockedLocations || []).includes('frontier'), group: '江湖' });
    items.push({ id: 'chapter_6', title: '十四日 · 浮生一卷', desc: '完成浮生卷全部六章', earned: (state.claimedChapters || []).length >= 6, group: '江湖' });
    items.push({ id: 'bounty_10', title: '悬赏 · 十桩', desc: '了结十桩悬赏', earned: ((state.bounties || []).filter((b) => b.resolved || b.settled || b.done).length) >= 10 || (state.log || []).filter((l) => l.kind === 'bounty').length >= 10, group: '江湖' });
    void byId;
  }
  categories.push({ key: 'collection', seal: '藏', title: '收藏与游历', desc: '衣橱、茶肆与江湖烟云里的痕迹', items });
  return categories;
}

function achievementsHtml() {
  const categories = buildAchievements();
  const all = categories.flatMap((c) => c.items);
  const earnedAll = all.filter((i) => i.earned).length;
  return `<div class="ach-wrap">
    <div class="m-eyebrow"><span class="seal seal-sm">成</span>成就图鉴 · 设置</div>
    <h2 class="m-title" id="modal-title">这一世留下的痕迹</h2>
    <p class="m-sub">成就收在此处，不再占着玩法页面 · 已达成 <b>${earnedAll}</b> / ${all.length}</p>
    ${categories.map((c) => {
      const got = c.items.filter((i) => i.earned).length;
      return `<section class="ach-sec">
        <div class="ach-sec-head"><h3><span class="seal seal-sm">${c.seal}</span>${esc(c.title)}</h3><small>已达成 ${got} / ${c.items.length}${c.desc ? ` · ${esc(c.desc)}` : ''}</small></div>
        <div class="ach-grid">${c.items.map((i) => `<div class="ach-item${i.earned ? ' is-earned' : ''}" title="${esc(i.desc)}">
          <span class="ach-seal">${i.earned ? '成' : '·'}</span>
          <span class="ach-main"><b>${esc(i.title)}</b><small>${esc(i.desc || '')}</small></span>
        </div>`).join('')}</div>
      </section>`;
    }).join('')}
    <div class="m-actions centered" style="margin-top:14px;"><button type="button" class="btn btn-primary" data-ach-close>合上</button></div>
  </div>`;
}

function openAchievements() {
  return openModal(achievementsHtml(), {
    className: 'modal-achieve',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelector('[data-ach-close]')?.addEventListener('click', () => close('ok'));
    },
  });
}

function menuHtml() {
  const on = state?.settings?.sound !== false;
  const items = [
    { action: 'close', seal: '续', title: '继续浮生', sub: '回到茶肆的炉火旁' },
    { action: 'achieve', seal: '成', title: '成就图鉴', sub: '入世小传 · 本纪 · 个人线 · 收藏与游历' },
    { action: 'help', seal: '启', title: '浮生须知', sub: '规则、操作与经营要点' },
    { action: 'sound', seal: '音', title: `音效：${on ? '开' : '关'}`, sub: on ? '丝竹与拨弦声正伴着你' : '此刻万籁俱寂，只余风声' },
    { action: 'title', seal: '归', title: '回到封面', sub: '进度已自动保存，可续前缘' },
    { action: 'restart', seal: '卷', title: '重开一卷', sub: '另起一段浮生，当前存档将被覆盖', danger: true },
  ];
  return `<div>
    <div class="m-eyebrow"><span class="seal seal-sm">停</span>暂歇片刻 · 浮生菜单</div>
    <h2 class="m-title" id="modal-title">且停一停</h2>
    <p class="m-sub">${state ? `第 ${state.day} 日 · ${game.getDateInfo(state).label} · ${state.name}` : ''}</p>
    <div class="menu-list">${items.map((it) => `<button type="button" class="menu-item${it.danger ? ' is-danger' : ''}" data-menu-action="${it.action}">
      <span class="seal seal-sm">${it.seal}</span>
      <span><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span>
      <i>→</i>
    </button>`).join('')}</div>
  </div>`;
}

async function openMenu() {
  const action = await openModal(menuHtml(), {
    className: 'modal-menu',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelectorAll('[data-menu-action]').forEach((btn) => {
        btn.addEventListener('click', () => close(btn.dataset.menuAction));
      });
    },
  });
  if (action === 'achieve') await openAchievements();
  else if (action === 'help') await openHelp();
  else if (action === 'sound') toggleSound();
  else if (action === 'title') showTitle();
  else if (action === 'restart') await startNewRunFlow();
}

/* ---------- 茶肆结果 / 日终 / 章节 / 结局 ---------- */
function teaResultHtml(res) {
  const t = res.tea || {};
  const dateLabel = res.daySummary?.dateLabel || game.getDateInfo(state).full;
  const phaseName = res.daySummary ? '夜' : game.getPhaseInfo(state).name;
  const weather = t.weather || game.getWeather(state);
  const menu = t.menu || data.MENU_MAP[state.tea.setup.menuId] || data.MENUS[0];
  const pricing = t.pricing || data.PRICING_MAP[state.tea.setup.pricingId] || data.PRICINGS[1];
  const event = t.event || data.EVENT_MAP[state.tea.setup.eventId] || data.EVENTS[0];
  const matches = t.matches || [];
  const sat = Number(t.satisfaction) || 3;
  const outfits = t.outfit || game.getOutfitStats(state);
  let narrative = res.text || '';
  if (matches.length && sat >= 4) {
    narrative += ` 你一身${outfitLabel(state.outfit)}立在案前，与今日的${event.name}相得益彰，茶客们多看了好几眼。`;
  }
  if (sat <= 2) narrative += ' 看来今日茶席还需再琢磨琢磨。';
  const heading = sat >= 5 ? '茶烟满堂，尽兴而归' : sat >= 4 ? '炉火温茶，客来客往' : sat === 3 ? '一盏清茶，静候知音' : '茶烟微凉，来日再续';
  return `<div class="tea-result">
    <div class="m-eyebrow"><span class="seal seal-sm">茶</span>开张大吉 · 听雨茶肆</div>
    <h2 class="m-title" id="modal-title">${heading}</h2>
    <p class="m-sub">${esc(dateLabel)} · ${esc(phaseName)} · ${esc(weather.name || '')}</p>
    <div class="tea-result-grid">
      <div class="tea-result-card"><span>今日客流</span><strong>${t.customers ?? 0}<small>位</small></strong></div>
      <div class="tea-result-card"><span>茶客满意度</span><strong>${sat}<small>/ 5</small></strong>${starHtml(sat)}</div>
      <div class="tea-result-card revenue"><span>今日营收</span><strong>${t.revenue ?? 0}<small>两</small></strong></div>
    </div>
    <div class="tea-result-breakdown">
      <div><b>今日茶席</b>：${esc(menu.name)}（${esc(menu.theme || '无')}）· ${esc(pricing.name)} · ${esc(event.name)}${event.theme ? `（${esc(event.theme)}）` : ''}</div>
      <div><b>衣品相合</b>：${matches.length ? `${esc(matches.join('、'))}（客流与满意度各 +${matches.length}）` : '未合今日主题，衣装尚可再斟酌'}</div>
      <div><b>入账</b>：银两 +${t.revenue ?? 0} · 名望 +${t.fameGain ?? 0} · 茶肆声望 +${t.teaFameGain ?? 0} · 体力 -15</div>
      ${outfits && outfits.charm ? `<div><b>今日掌柜</b>：${esc(outfitLabel(state.outfit))} · 风华 ${outfits.charm}</div>` : ''}
    </div>
    <p class="m-text">${esc(narrative)}</p>
    <div class="delta-row">${buildDeltaChips(res.deltas)}</div>
    <div class="m-actions"><button type="button" class="btn btn-primary btn-lg" data-tea-close>收下茶钱 →</button></div>
  </div>`;
}

function playTeaResult(res) {
  return openModal(teaResultHtml(res), {
    className: 'modal-tea',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelectorAll('[data-tea-close]').forEach((btn) => btn.addEventListener('click', () => close('ok')));
    },
  });
}

function chapterHtml(ch) {
  const order = CHAPTER_NUM[(ch.order || 1) - 1] || toCn(ch.order || 1);
  const rewards = ch.rewards || {};
  return `<div class="chapter-unlock">
    <div class="m-eyebrow"><span class="seal seal-sm">${order}</span>浮生卷 · 第${order}章 · 新章已阅</div>
    <h2 class="m-title" id="modal-title">${esc(ch.title)}</h2>
    <p class="m-sub">${esc(ch.sub || '')}</p>
    <p class="m-text">${esc(ch.desc || '')}</p>
    <div class="reward-box">
      <div class="reward-box-label">章回所得 · 已自动入账</div>
      <div class="reward-chips">${rewardChips(rewards)}</div>
    </div>
    <p class="chapter-quote">${esc(CHAPTER_QUOTES[ch.id] || '落笔有痕，浮生又添一笔。')}</p>
    <div class="m-actions"><button type="button" class="btn btn-primary btn-lg" data-chapter-close>收下这一回 →</button></div>
  </div>`;
}

function rewardChips(rewards = {}) {
  const chips = [];
  const labels = { silver: '银两', fame: '名望', chivalry: '侠义', martial: '武学', mood: '心情', energy: '体力', teaFame: '茶肆声望' };
  for (const [key, label] of Object.entries(labels)) {
    if (typeof rewards[key] === 'number' && rewards[key] !== 0) {
      chips.push(`<span class="delta-chip pos">${label} +${rewards[key]}</span>`);
    }
  }
  for (const id of rewards.unlockItems || []) {
    const item = data.ITEM_MAP[id];
    chips.push(`<span class="delta-chip pos">获得「${esc(item?.name || id)}」</span>`);
  }
  if (rewards.unlockLocation) {
    const loc = data.LOCATION_MAP[rewards.unlockLocation];
    chips.push(`<span class="delta-chip pos">开启「${esc(loc?.name || rewards.unlockLocation)}」</span>`);
  }
  return chips.join('') || '<span class="delta-chip">落笔有痕</span>';
}

async function playChapters(chapters) {
  for (const ch of chapters || []) {
    audio.sfx('chapter');
    await openModal(chapterHtml(ch), {
      className: 'modal-chapter',
      dismissible: true,
      onMount({ content, close }) {
        content.querySelectorAll('[data-chapter-close]').forEach((btn) => btn.addEventListener('click', () => close('ok')));
      },
    });
  }
}

function daySummaryHtml(s) {
  const nw = s.nextWeather && typeof s.nextWeather === 'object' ? s.nextWeather : (data.WEATHER[s.nextWeather] || data.WEATHER.sunny);
  const net = s.netTea ?? ((s.teaRevenue || 0) - (s.expense || 0));
  const isFinal = s.day === data.CHAPTER_DAY_LIMIT;
  const heading = isFinal ? '十四日 · 夜尽' : '夜色渐深，茶肆掩门';
  const quote = isFinal
    ? '十四日浮生已尽，灯火未歇。'
    : (s.teaRevenue > 0 ? '茶烟散尽，炉火犹温。' : '今日未开张，檐下听了一日风，也不算虚度。');
  return `<div class="day-summary">
    <div class="m-eyebrow"><span class="seal seal-sm">夜</span>日终结算 · 第${toCn(s.day)}日</div>
    <h2 class="m-title" id="modal-title">${heading}</h2>
    <p class="m-sub">${esc(s.dateLabel || '')} · 夜尽</p>
    <div class="day-ledger">
      <div class="ledger-row"><span>茶肆流水 · ${s.teaCustomers || 0} 位茶客</span><b class="${s.teaRevenue > 0 ? 'pos' : ''}">${s.teaRevenue > 0 ? '+' : ''}${s.teaRevenue || 0} 两</b></div>
      <div class="ledger-row"><span>房钱柴火</span><b class="neg">- ${s.expense || 0} 两</b></div>
      <div class="ledger-row is-total"><span>茶肆净入 <small style="font-family:var(--font-pixel);font-size:8px;color:var(--ink-faint);font-weight:400;">（流水 − 开销）</small></span><b class="${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : ''}${net} 两</b></div>
      <div class="ledger-row is-sub"><span>银两结余（扣开销前 → 扣开销后）</span><b>${s.silverBefore ?? '—'} → ${s.silverAfter ?? state.silver} 两</b></div>
    </div>
    <div class="day-next">
      <span class="seal seal-sm">明</span>
      <span>${isFinal
        ? '第十四日已尽，浮生卷即将落笔。收拾好这一卷的心情，去看看属于你的结局。'
        : `明日 · <b>${esc(s.nextDateLabel || '')} · ${esc(nw.name || '')}</b>。${esc(nw.desc || '')} 体力已回满，悬赏已刷新。`}</span>
    </div>
    <p class="day-quote">${quote}</p>
    <div class="m-actions"><button type="button" class="btn btn-primary btn-lg" data-day-close>${isFinal ? '落笔成卷 →' : '次日清晨 →'}</button></div>
  </div>`;
}

function playDaySummary(summary) {
  return openModal(daySummaryHtml(summary), {
    className: 'modal-day',
    dismissible: true,
    onMount({ content, close }) {
      content.querySelectorAll('[data-day-close]').forEach((btn) => btn.addEventListener('click', () => close('ok')));
    },
  });
}

function endingHtml(ending) {
  const e = ending || {};
  const stats = e.stats || {};
  const items = [
    ['风华', stats.charm ?? '—'],
    ['武学', stats.martial ?? '—'],
    ['名望', stats.fame ?? '—'],
    ['侠义', stats.chivalry ?? '—'],
    ['茶肆声望', stats.teaFame ?? '—'],
    ['浮生卷', `${stats.chapters ?? state.claimedChapters?.length ?? 0} / 6`],
    ['衣橱藏品', `${stats.ownedCount ?? '—'} 件`],
    ['浮生评分', e.score ?? '—'],
  ];
  return `<div class="ending-wrap">
    <div class="ending-eyebrow">入世卷 · 终 · ${esc(data.VOLUME_NAME)}</div>
    <div class="ending-seal">终</div>
    <h2 class="m-title" id="modal-title">${esc(e.title || '浮生一梦')}</h2>
    <p class="ending-sub">入世小传 · ${esc(e.conditionText || '走完十四日入世')}${e.sub ? ` · ${esc(e.sub)}` : ''}</p>
    <p class="ending-text">${esc(e.text || '')}</p>
    <div class="ending-ornament">十四日入世 · 落笔成卷 · 江湖长卷待续</div>
    <div class="ending-stats">${items.map(([label, value]) => `<div class="ending-stat"><span>${esc(label)}</span><strong>${esc(String(value))}</strong></div>`).join('')}</div>
    <div class="ending-grade">入世品评 <strong>${esc(e.grade || '乙')}</strong><em>评分 ${e.score ?? '—'} · ${esc(e.dateLabel || '')}</em></div>
    <div class="m-actions centered">
      <button type="button" class="btn btn-primary btn-lg" data-ending-action="continue">续写 · 入江湖长卷</button>
      <button type="button" class="btn btn-ghost btn-lg" data-ending-action="restart">重开一卷</button>
    </div>
    <p class="m-note">入世小传已收入手札。续写后进入江湖长卷：三百余人的年龄、婚育、好感与忠诚、势力与称帝、风闻吃瓜与换代全面开启。</p>
  </div>`;
}

function beginChangjuan() {
  if (!state) return false;
  try {
    const res = wuxia.startChangjuan(state);
    if (res && res.ok === false) throw new Error(res.reason || '长卷暂未开启');
    state.stage = 'changjuan';
    state.pendingEnding = null;
    ui.tab = 'life';
    ui.echo = { title: '江湖长卷', text: '数月后，春深。汴京的茶烟照旧，江湖却已换了几茬新人。', deltas: null };
    initLongUI();
    persist();
    renderAll();
    audio.sfx('open');
    showToast('江湖长卷 · 开启 · 三百人江湖', 'gold', '卷');
    if (els.main) els.main.scrollTop = 0;
    return true;
  } catch (err) {
    console.error('[武侠的日常] 开启江湖长卷失败', err);
    showToast(err?.message || '江湖长卷开启失败，请稍后再试', 'error');
    audio.sfx('error');
    return false;
  }
}

async function playEnding(ending) {
  if (ui.endingBusy) return;
  ui.endingBusy = true;
  try {
    const action = await openModal(endingHtml(ending), {
      className: 'modal-ending',
      dismissible: false,
      onMount({ content, close }) {
        content.querySelectorAll('[data-ending-action]').forEach((btn) => {
          btn.addEventListener('click', () => close(btn.dataset.endingAction));
        });
      },
    });
    if (!state) return;
    game.clearEnding(state);
    persist();
    if (action === 'restart') {
      renderAll();
      await startNewRunFlow({ skipConfirm: true });
    } else if (action === 'continue') {
      if (isLongStage(state)) {
        ui.echo = { title: '江湖长卷', text: '茶肆的灯还亮着。往后的日子，且慢慢过。', deltas: null };
        persist();
        renderAll();
      } else {
        beginChangjuan();
      }
    }
  } catch (err) {
    console.error('[武侠的日常] 结局流程异常', err);
  } finally {
    ui.endingBusy = false;
  }
}

/* ============================================================
   全局事件
   ============================================================ */
function toggleSound() {
  if (!state) return;
  const next = !(state.settings?.sound !== false);
  state.settings = { ...(state.settings || {}), sound: next };
  audio.setEnabled(next);
  updateSoundButton();
  persist();
  if (next) audio.sfx('click');
  showToast(next ? '丝竹声起，且听风吟' : '万籁俱寂，只余风声', 'info', next ? '音' : '静');
}

function openHelpFlow() {
  return openHelp();
}

async function handleJournalAction(action) {
  if (action === 'save') {
    const ok = await persist();
    if (ok) { audio.sfx('coin'); showToast('已存档 · 浮生落笔为凭', 'success', '存'); }
  } else if (action === 'help') {
    audio.sfx('paper');
    await openHelp();
  } else if (action === 'home') {
    audio.sfx('paper');
    showTitle();
  } else if (action === 'achieve') {
    audio.sfx('paper');
    await openAchievements();
  } else if (action === 'long') {
    const ok = await confirmDialog({
      title: '跳过入世卷，直入江湖长卷？',
      text: '进入长卷后，三百余人、月回合、恋爱吃醋、风闻、势力与称帝、继承人都会立刻开放；入世卷未走完的六章、悬赏与入世小传将不再结算。旧卷仍留在此存档中，未另开新卷。',
      confirmLabel: '直入江湖长卷',
      cancelLabel: '再留几日',
      seal: '卷',
    });
    if (ok) { audio.sfx('open'); beginChangjuan(); }
  } else if (action === 'restart') {
    audio.sfx('paper');
    await startNewRunFlow();
  }
}

function bindEvents() {
  // 封面
  els.btnStart?.addEventListener('click', async () => {
    audio.unlock();
    audio.sfx('open');
    // 若仅 IndexedDB 有旧档，稍等一次进行中的探测，让“另开一卷”的覆盖确认也能出现
    await awaitTitleProbe();
    await startNewRunFlow();
  });
  els.btnContinue?.addEventListener('click', async () => {
    if (ui.screen !== 'title' || state) return;
    audio.unlock();
    const epoch = saveEpoch;
    if (els.btnContinue) els.btnContinue.disabled = true;
    let best = null;
    try {
      best = await resolveSavedState();
    } catch (err) {
      console.warn('[武侠的日常] 读取存档失败，回退本地镜像', err);
      const local = loadSavedState();
      if (local) best = { state: local, updatedAt: Number(local.updatedAt) || 0, source: 'local' };
    } finally {
      if (els.btnContinue) els.btnContinue.disabled = false;
    }
    // 等待期间玩家可能已另开新卷/进入游戏/离开标题页：异步结果不得覆盖当前状态
    if (epoch !== saveEpoch || state || ui.screen !== 'title') return;
    if (!best?.state) {
      savedExists = false;
      refreshTitle();
      showToast('旧卷已散佚，请另开一卷', 'error');
      audio.sfx('error');
      return;
    }
    audio.sfx('open');
    enterGame(best.state);
    // 读档后双写一次：从 IndexedDB 恢复时回写 localStorage 镜像，同时刷新两处 updatedAt
    void persist({ silent: true });
  });
  els.btnTitleHelp?.addEventListener('click', () => { audio.sfx('paper'); void openHelp(); });
  els.btnQuickLong?.addEventListener('click', async () => {
    audio.unlock();
    audio.sfx('open');
    await awaitTitleProbe();
    await startNewRunFlow({ skipPrologue: true });
  });

  // 顶栏
  els.brandHome?.addEventListener('click', () => {
    if (!state) return;
    audio.sfx('paper');
    showTitle();
  });
  els.btnSound?.addEventListener('click', toggleSound);
  els.btnMenu?.addEventListener('click', () => { audio.sfx('paper'); void openMenu(); });

  // 导航
  for (const btn of $$('[data-tab]')) {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  }

  // 起居
  els.locationBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('.loc-pill');
    if (!btn || !state) return;
    const id = btn.dataset.loc;
    if (btn.classList.contains('is-locked') || btn.getAttribute('aria-disabled') === 'true') {
      audio.sfx('error');
      showToast(data.LOCATION_MAP[id]?.lockedText || '此处尚未开启', 'error');
      return;
    }
    if (id === state.location) return;
    const res = game.setLocation(state, id);
    if (!res.ok) { showToast(res.reason || '无法前往', 'error'); audio.sfx('error'); return; }
    ui.echo = locationEcho(id);
    persist();
    renderAll();
    audio.sfx('open');
    if (els.main) els.main.scrollTop = 0;
  });
  els.actionList?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action-id]');
    if (!btn || btn.disabled) return;
    void handleAction(btn.dataset.actionId);
  });
  els.btnLifeWardrobe?.addEventListener('click', () => switchTab('wardrobe'));
  els.btnGotoTea?.addEventListener('click', () => switchTab('tea'));
  els.btnGotoJianghu?.addEventListener('click', () => switchTab('jianghu'));

  // 衣橱
  els.wardrobeTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('.slot-tab');
    if (!btn) return;
    const next = btn.dataset.slot;
    if (next === ui.wardrobeSlot) return;
    ui.wardrobeSlot = next;
    ui.tryOn = null;
    audio.sfx('click');
    renderAll();
  });
  els.itemGrid?.addEventListener('click', (e) => {
    const card = e.target.closest('.item-card');
    if (!card) return;
    handleWardrobeItemClick(card.dataset.slot, card.dataset.itemId);
  });
  els.outfitDetail?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-detail-action]');
    if (!btn || btn.disabled) return;
    handleDetailAction(btn.dataset.detailAction);
  });
  els.presetRow?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset-id]');
    if (!btn) return;
    handlePresetClick(btn.dataset.presetId);
  });

  // 茶肆
  els.teaSetup?.addEventListener('click', (e) => {
    const btn = e.target.closest('.tea-option');
    if (!btn) return;
    chooseTeaOption(btn.dataset.kind, btn.dataset.id);
  });
  els.teaPreview?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tea-open]');
    if (!btn || btn.disabled) return;
    void handleTeaOpen();
  });
  els.teaUpgrades?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-upgrade]');
    if (!btn || btn.disabled) return;
    handleUpgrade(btn.dataset.upgrade);
  });

  // 江湖
  els.bountyPanel?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-bounty-id]');
    if (!btn || btn.disabled) return;
    void handleBountyClick(btn.dataset.bountyId);
  });

  // 手札（入世卷 / 长卷共用）
  const onJournalClick = async (e) => {
    const btn = e.target.closest('[data-journal-action],[data-wx-journal-action]');
    if (!btn) return;
    await handleJournalAction(btn.dataset.wxJournalAction || btn.dataset.journalAction);
  };
  els.journalActions?.addEventListener('click', onJournalClick);
  els.wxJournal?.addEventListener('click', onJournalClick);

  // 弹窗关闭
  els.modalClose?.addEventListener('click', () => {
    if (modalState.dismissible) closeModal(null);
  });
  els.modalBackdrop?.addEventListener('click', () => {
    if (modalState.dismissible) closeModal(null);
  });

  // 键盘
  document.addEventListener('keydown', (e) => {
    if (!els.modalRoot.hidden) {
      if (e.key === 'Escape') {
        if (modalState.dismissible) {
          e.preventDefault();
          closeModal(null);
        }
        return;
      }
      if (e.key === 'Tab') {
        const focusables = $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', els.modalPanel)
          .filter((el) => el.offsetParent !== null);
        if (!focusables.length) { e.preventDefault(); return; }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !els.modalPanel.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !els.modalPanel.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (ui.screen !== 'game' || !state) return;
    const target = e.target;
    const tag = (target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const order = getTabOrder();
    const idx = Number(e.key) - 1;
    if (Number.isInteger(idx) && idx >= 0 && idx < order.length) {
      e.preventDefault();
      switchTab(order[idx]);
    }
  });

  // 首次手势解锁音频
  const unlock = () => { audio.unlock(); };
  document.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('keydown', unlock, { once: true });

  // 页面隐藏/关闭：localStorage 同步写（保留旧行为）；IndexedDB 只做尽力而为的异步 flush（不阻塞）
  window.addEventListener('beforeunload', () => flushPendingOnHide());
  window.addEventListener('pagehide', () => flushPendingOnHide());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingOnHide({ saveLocal: false });
  });
}

/* ============================================================
   启动
   ============================================================ */
function init() {
  cacheEls();
  bindEvents();
  initLongUI();
  const saved = loadSavedState();
  savedExists = !!saved;
  audio.enabled = saved?.settings?.sound !== false;
  refreshTitle();
  drawTitleArt();
  els.titleScreen.hidden = false;
  els.gameShell.hidden = true;
  // 异步读取 IndexedDB 主存档并与 localStorage 比较：更快时提升标题页的“续前缘”/元信息
  void startBestSaveLoad();
}

init();
