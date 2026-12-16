/* ============================================================
   《武侠的日常》v2 · 江湖长卷 UI
   - initWuxiaUI(ctx) / renderWuxiaTab(tab, state)
   - 四视图：长卷起居 life / 人物志 people / 风闻录 gossip / 家业 power
   - 自建 #wx-overlay / #wx-toast；全部样式 .wx- 前缀（css/wuxia.css）
   - 引擎：./wuxia/engine.js；头像：./wuxia/portraits.js
      （动态 import + 预览 mock / 占位头像兜底；真实文件就绪后自动启用）
   ============================================================ */

import { drawScene } from './scenes.js';

const TABS = ['life', 'people', 'gossip', 'power'];
const PEOPLE_PAGE_SIZE = 24;
const GOSSIP_PAGE_SIZE = 9;
const PICKER_PAGE_SIZE = 12;
const FOLLOW_KEY = 'wuxia-ui-follows-v1';
const FOLLOW_LIMIT = 100;
const AUTO_MONTH_LIMIT = 12;

/* ---------- 小工具 ---------- */
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

const asList = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

function hashStr(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function genderLabel(g) {
  return g === 'male' ? '男' : g === 'female' ? '女' : '';
}

function entryText(x) {
  if (x == null) return '';
  if (typeof x === 'string' || typeof x === 'number') return String(x);
  if (typeof x === 'object') {
    if (typeof x.text === 'string') return x.text;
    if (typeof x.label === 'string') return x.label;
    if (typeof x.name === 'string') return x.name;
    if (typeof x.title === 'string') return x.title;
    const strs = Object.values(x).filter((v) => typeof v === 'string' || typeof v === 'number');
    return strs.length ? strs.join(' · ') : '';
  }
  return String(x);
}

/* ---------- 文案映射 ---------- */
const GENDER = { female: '女', male: '男' };
const TRUTH_LABEL = { true: '属实', false: '谣传', half: '半真半假' };
const ROMANCE_LABEL = { none: '', ambiguous: '暧昧', lover: '情人', partner: '伴侣' };
const SEALS = {
  train: '修', teahouse: '茶', chivalry: '侠', social: '访', melon: '瓜', govern: '务', family: '家', rest: '休',
};
/* ---------- 长卷场景（偶遇系统） ---------- */
const LONG_SCENES = [
  { id: 'tea', name: '听雨茶肆', seal: '茶', sub: '汴京 · 州桥', desc: '临河的小茶肆，檐下挂着两盏旧灯笼；茶烟混着说书声，消息也在这里换手。' },
  { id: 'street', name: '州桥街市', seal: '市', sub: '汴京 · 州桥', desc: '州桥两岸摊贩如云，货郎、脚夫与贵人摩肩接踵；什么人都会在此碰面。' },
  { id: 'bamboo', name: '寒山竹林', seal: '竹', sub: '汴京 · 城外', desc: '竹影森森，石阶通向寒山剑派山门；清静处来往的多是江湖人。' },
  { id: 'training', name: '演武场', seal: '武', sub: '汴京 · 校场', desc: '校场尘土飞扬、刀枪齐备；军户武人与金吾卫常在此操练。' },
  { id: 'frontier', name: '朔方关', seal: '朔', sub: '边关 · 朔方', desc: '关楼风急，甲士巡弋；风沙里来的旧人、军将，只在长卷里慢慢聚到这一处。' },
];
const LONG_SCENE_MAP = Object.fromEntries(LONG_SCENES.map((x) => [x.id, x]));
const FACTION_SCENES = {
  faction_chaotang: ['street', 'training'],
  faction_hanshan: ['bamboo'],
  faction_wulinmeng: ['bamboo', 'training', 'street'],
  faction_shuofang: ['frontier', 'training'],
  faction_jinyi: ['street', 'training'],
  faction_yaowang: ['bamboo', 'tea'],
  faction_caobang: ['tea', 'street'],
  faction_shanghui: ['tea', 'street'],
  faction_beijing: ['frontier', 'street'],
};
const JOB_SCENE_RULES = [
  [/剑|弟子|门人|长老|掌门|盟/, ['bamboo', 'training']],
  [/军|将|帅|尉|士卒|卒|校尉|捕|金吾/, ['frontier', 'training']],
  [/医|药|谷/, ['bamboo', 'tea']],
  [/商|掌柜|伙|账|会|漕|帮|船|茶/, ['tea', 'street']],
];
function sceneOfNpc(v) {
  if (!v) return ['street'];
  const out = new Set();
  for (const k of FACTION_SCENES[v.factionId] || []) out.add(k);
  const job = String(v.job || '') + ' ' + String(v.identity || '');
  for (const [re, arr] of JOB_SCENE_RULES) if (re.test(job)) for (const k of arr) out.add(k);
  if (v.isCore && (!v.factionId || v.factionId === null)) out.add('street');
  if (v.isEmperor || v.outfitKey === 'emperor' || v.outfitKey === 'empress' || v.outfitKey === 'royal') { out.add('street'); }
  if (v.outfitKey === 'official' || v.outfitKey === 'scholar') out.add('street');
  if (!out.size) out.add('street');
  return [...out];
}
function sceneViews(state) {
  const views = getViews(state);
  const map = new Map();
  for (const scene of LONG_SCENES) {
    map.set(scene.id, views.filter((v) => v.alive !== false && sceneOfNpc(v).includes(scene.id)));
  }
  return map;
}

const NPC_ACTION_SEAL = {
  talk: '谈', gift: '礼', date: '约', flirt: '撩', propose: '契', askChild: '嗣', breakup: '分',
  promote: '提', recruit: '收', designateHeir: '储', giftSilver: '赏', reward: '赏', coldShoulder: '冷',
};
const GOSSIP_ACTION_SEAL = { watch: '观', verify: '查', suppress: '压', fan: '火' };
const EVENT_KIND_LABEL = {
  romance: '情缘', jealousy: '醋海', court: '朝堂', faction: '势力', family: '家事', gossip: '风闻',
  crisis: '风波', succession: '继嗣', world: '世事', chance: '际遇', birthday: '生辰', rumor: '风闻',
};
const DELTA_LABELS = {
  energy: '精力', silver: '银两', mood: '心情', fame: '名望', chivalry: '侠义', martial: '武学', health: '健康',
  influence: '影响力', leadership: '领导力', affection: '好感', loyalty: '忠诚', jealousy: '嫉妒',
  possessiveness: '占有欲', security: '安全感', trust: '信任', heat: '热度', wit: '才学', charm: '魅力',
  might: '武力', wealth: '资财', tea: '茶肆', pop: '声望', months: '月数', years: '年数', generation: '代数',
  population: '人口', children: '子嗣', age: '年岁', reign: '在位', events: '事件', gossip: '风闻',
};
const DELTA_SKIP = new Set(['npc', 'npcId', 'target', 'targetId', 'childId', 'name', 'id', 'label']);

const COST_LABELS = { energy: '精力', silver: '银两', money: '银两', mood: '心情', health: '健康', influence: '影响力' };

/* ---------- 模块状态 ---------- */
const ui = {
  currentTab: 'life',
  state: null,
  lastStateRef: null,
  engine: null,
  portraitFn: null,
  overlay: { stack: [] },
  flowActive: false,
  flow: null,
  sceneId: 'tea',
  sceneScroll: 'tea',
  lastEncounter: null,
  people: { filter: 'all', faction: 'all', search: '', page: 0 },
  gossip: { filter: 'all', page: 0 },
  follows: new Set(),
  picker: null,
  handledEndingKeys: new Set(),
  handledSuccessionKeys: new Set(),
  handledEndings: null, // WeakSet
  handledSuccessions: null,
  searchTimer: null,
  listenersBound: false,
};

let ctxRef = null;
let overlayEl = null;
let stageEl = null;
let toastEl = null;
let enginePromise = null;
let portraitPromise = null;
const portraitMap = new Map(); // npcId -> view（供 canvas 按需绘制）

/* ============================================================
   引擎 / 头像加载
   ============================================================ */
async function loadEngine() {
  if (ui.engine) return ui.engine;
  if (!enginePromise) {
    enginePromise = (async () => {
      try {
        // 预览页可用 __WX_FORCE_MOCK__ 强制走 mock；正式页面不存在该开关，始终用真实引擎
        if (globalThis.__WX_FORCE_MOCK__ && globalThis.__WX_MOCK_ENGINE__) {
          return globalThis.__WX_MOCK_ENGINE__;
        }
        const mod = await import('./wuxia/engine.js');
        if (!mod || typeof mod.getLongLifeActions !== 'function') throw new Error('engine.js 导出不完整');
        return mod;
      } catch (err) {
        if (globalThis.__WX_MOCK_ENGINE__) {
          console.warn('[wuxia-ui] 真实 engine 未就绪，预览使用 mock：', err && err.message);
          return globalThis.__WX_MOCK_ENGINE__;
        }
        throw err;
      }
    })()
      .then((mod) => {
        ui.engine = mod;
        return mod;
      })
      .catch((err) => {
        enginePromise = null;
        throw err;
      });
  }
  return enginePromise;
}

function loadPortrait() {
  if (!portraitPromise) {
    portraitPromise = import('./wuxia/portraits.js')
      .then((mod) => {
        if (mod && typeof mod.renderNpcPortrait === 'function') {
          ui.portraitFn = mod.renderNpcPortrait;
          drawPortraits(document);
        }
        return mod;
      })
      .catch((err) => {
        console.warn('[wuxia-ui] portraits.js 未就绪，暂用占位头像：', err && err.message);
        portraitPromise = null;
        return null;
      });
  }
  return portraitPromise;
}

function ensureReady() {
  return Promise.all([loadEngine(), loadPortrait()]).then(() => {
    if (!ui.engine) throw new Error('长卷引擎尚未就绪');
    return ui.engine;
  });
}

/* ============================================================
   头像绘制
   ============================================================ */
function drawPlaceholderPortrait(canvas, npc) {
  const c = canvas.getContext && canvas.getContext('2d');
  if (!c) return;
  canvas.width = 96;
  canvas.height = 96;
  c.clearRect(0, 0, 96, 96);
  const seed = hashStr(npc && (npc.id || npc.name) ? npc.id || npc.name : 'wx');
  const adult = npc && npc.adult === false ? false : num(npc && npc.age, 20) >= 18;
  const bg = c.createLinearGradient(0, 0, 0, 96);
  bg.addColorStop(0, '#2a3731');
  bg.addColorStop(1, '#0f1613');
  c.fillStyle = bg;
  c.fillRect(0, 0, 96, 96);
  // 衣袍
  const robeHues = ['#7e3b2a', '#3f5b4d', '#4a4f72', '#7b6037', '#5c3a52', '#3c5a66'];
  c.fillStyle = robeHues[seed % robeHues.length];
  c.beginPath();
  c.moveTo(adult ? 18 : 26, 96);
  c.lineTo(adult ? 26 : 32, adult ? 64 : 72);
  c.lineTo(adult ? 38 : 40, adult ? 58 : 68);
  c.lineTo(adult ? 58 : 56, adult ? 58 : 68);
  c.lineTo(adult ? 70 : 64, adult ? 64 : 72);
  c.lineTo(adult ? 78 : 70, 96);
  c.closePath();
  c.fill();
  // 头
  const skins = ['#e9c9a8', '#dcb594', '#f0d5b8', '#c9a17e'];
  c.fillStyle = skins[seed % skins.length];
  const hx = adult ? 32 : 30;
  const hy = adult ? 22 : 28;
  const hw = adult ? 32 : 36;
  const hh = adult ? 36 : 32;
  c.fillRect(hx, hy, hw, hh);
  c.fillRect(hx + 4, hy - 4, hw - 8, 6);
  // 发
  c.fillStyle = ['#1b1a19', '#2b2622', '#3a2f2a', '#5c5148', '#8c8378'][seed % 5];
  c.fillRect(hx - 2, hy - 4, hw + 4, 12);
  c.fillRect(hx - 2, hy + 6, 5, adult ? 22 : 14);
  c.fillRect(hx + hw - 3, hy + 6, 5, adult ? 22 : 14);
  if (seed % 3 === 0) c.fillRect(hx + hw / 2 - 4, hy - 10, 8, 8); // 发髻
  // 五官
  c.fillStyle = '#2a211b';
  c.fillRect(hx + 8, hy + 16, 4, 4);
  c.fillRect(hx + hw - 12, hy + 16, 4, 4);
  c.fillStyle = 'rgba(160, 80, 60, 0.6)';
  c.fillRect(hx + 12, hy + 25, hw - 24, 3);
}

function drawPortraits(root) {
  const scope = root || document;
  if (!scope.querySelectorAll) return;
  scope.querySelectorAll('canvas[data-wx-npc]').forEach((canvas) => {
    const id = canvas.dataset.wxNpc;
    const npc = portraitMap.get(String(id));
    if (!npc) return;
    try {
      if (ui.portraitFn) {
        ui.portraitFn(canvas, npc, { size: 96 });
      } else {
        drawPlaceholderPortrait(canvas, npc);
      }
    } catch (err) {
      console.warn('[wuxia-ui] 头像绘制失败，使用占位：', err);
      try { drawPlaceholderPortrait(canvas, npc); } catch { /* ignore */ }
    }
  });
}

function registerPortrait(npc) {
  if (npc && npc.id != null) portraitMap.set(String(npc.id), npc);
}

function avatarHtml(npc, size = 'sm') {
  if (!npc || npc.id == null) return '';
  registerPortrait(npc);
  const cls = size === 'lg' ? 'wx-avatar wx-avatar--lg' : size === 'md' ? 'wx-avatar wx-avatar--md' : 'wx-avatar';
  return `<span class="${cls}"><canvas width="96" height="96" data-wx-npc="${esc(String(npc.id))}" aria-hidden="true"></canvas></span>`;
}

/* ============================================================
   值 / 花费 / 增量 展示
   ============================================================ */
function costParts(cost) {
  if (cost == null || cost === 0 || cost === '' || cost === false) return [];
  if (typeof cost === 'number') return [{ label: '精力', value: cost }];
  if (typeof cost === 'string') return [{ label: '', value: cost }];
  if (Array.isArray(cost)) return cost.flatMap((c) => costParts(c));
  if (typeof cost === 'object') {
    const out = [];
    for (const [k, v] of Object.entries(cost)) {
      if (v == null || v === 0 || v === false) continue;
      out.push({ label: COST_LABELS[k] || k, value: v });
    }
    return out;
  }
  return [];
}

function costText(cost) {
  const parts = costParts(cost);
  return parts.map((p) => (p.label ? `${p.label} ${p.value}` : String(p.value))).join(' · ');
}

// 引擎动作对象：cost 为精力数字，可带 silverCost 与 costText（优先用 costText）
function actionCostText(a) {
  if (!a || typeof a !== 'object') return '';
  if (typeof a.costText === 'string' && a.costText.trim()) return a.costText.trim();
  const parts = [];
  if (typeof a.cost === 'number') { if (a.cost > 0) parts.push(`精力 ${a.cost}`); }
  else if (typeof a.cost === 'string' && a.cost.trim()) parts.push(a.cost.trim());
  else if (a.cost && typeof a.cost === 'object') { const t = costText(a.cost); if (t) parts.push(t); }
  if (typeof a.silverCost === 'number' && a.silverCost > 0) parts.push(`银两 ${a.silverCost}`);
  else if (typeof a.silver === 'number' && a.silver > 0) parts.push(`银两 ${a.silver}`);
  return parts.join(' · ');
}

function costHtml(a) {
  const t = actionCostText(a);
  return t ? `<span class="wx-cost">${esc(t)}</span>` : `<span class="wx-cost wx-cost--free">不耗精力</span>`;
}

function deltaItems(deltas) {
  const items = [];
  const push = (key, val, labelOverride) => {
    if (val == null || typeof val === 'boolean' || typeof val === 'function') return;
    const label = labelOverride || DELTA_LABELS[key] || key;
    if (typeof val === 'number') {
      if (!Number.isFinite(val) || val === 0) return;
      items.push({ label, value: (val > 0 ? '+' : '') + val, tone: val > 0 ? 'up' : 'down' });
    } else if (typeof val === 'string') {
      if (!val.trim()) return;
      items.push({ label, value: val, tone: 'flat' });
    }
  };
  if (Array.isArray(deltas)) {
    for (const d of deltas) {
      if (d == null) continue;
      if (typeof d === 'string' || typeof d === 'number') {
        items.push({ label: '', value: String(d), tone: 'flat' });
        continue;
      }
      if (typeof d !== 'object') continue;
      const key = d.key || d.id || d.field || d.name || '';
      const val = d.delta ?? d.value ?? d.amount ?? d.diff ?? d.text;
      if (typeof val === 'string') {
        items.push({ label: d.label || DELTA_LABELS[key] || key, value: val, tone: d.tone || 'flat' });
      } else {
        push(key, val, d.label);
      }
    }
  } else if (deltas && typeof deltas === 'object') {
    for (const [k, v] of Object.entries(deltas)) {
      if (DELTA_SKIP.has(k) || v == null || typeof v === 'boolean' || typeof v === 'function') continue;
      if (typeof v === 'number' || typeof v === 'string') {
        push(k, v);
      } else if (typeof v === 'object') {
        if (typeof v.delta === 'number') push(k, v.delta, v.label);
        else if (typeof v.value === 'number' || typeof v.value === 'string') push(k, v.value, v.label);
        else if (typeof v.text === 'string') items.push({ label: v.label || DELTA_LABELS[k] || k, value: v.text, tone: v.tone || 'flat' });
        else {
          // 例如 { affection: { npcId: +5 } } —— 逐项展开
          for (const [k2, v2] of Object.entries(v)) {
            if (typeof v2 === 'number') {
              const base = v.label || DELTA_LABELS[k] || k;
              push(k2, v2, base);
            }
          }
        }
      }
    }
  }
  return items;
}

function deltasHtml(deltas) {
  const items = deltaItems(deltas);
  if (!items.length) return '';
  return `<div class="wx-deltas">${items
    .map(
      (it) =>
        `<span class="wx-delta wx-delta--${it.tone}">${it.label ? `<i>${esc(it.label)}</i>` : ''}<b>${esc(it.value)}</b></span>`
    )
    .join('')}</div>`;
}

const RELATION_KEYS = new Set(['affection', 'trust', 'jealousy', 'security', 'loyalty', 'possessiveness']);
const RELATION_FIELD_LABELS = {
  affection: '好感', trust: '信任', jealousy: '嫉妒', security: '安全感', loyalty: '忠诚', possessiveness: '占有欲',
};

function relationDeltasHtml(list) {
  const arr = asList(list).filter((d) => d && typeof d === 'object' && typeof d.delta === 'number' && d.delta !== 0);
  if (!arr.length) return '';
  const state = currentState();
  return `<div class="wx-deltas wx-deltas--rel">${arr
    .map((d) => {
      const field = RELATION_FIELD_LABELS[d.field] || DELTA_LABELS[d.field] || d.field || '关系';
      const npcName = d.name || (d.npcId != null ? findNpcName(state, d.npcId) : '');
      return `<span class="wx-delta wx-delta--${d.delta > 0 ? 'up' : 'down'}"><i>${esc(npcName ? `${npcName} · ` : '')}${esc(field)}</i><b>${d.delta > 0 ? '+' : ''}${esc(String(d.delta))}</b></span>`;
    })
    .join('')}</div>`;
}

// 结果弹窗用：玩家侧数值 + 涉及 NPC 的关系变化（引擎会把单人关系变化同时平铺进 deltas，避免重复展示）
function resultDeltasHtml(res) {
  const rel = asList(res && res.relationDeltas);
  let flat = (res && res.deltas) || null;
  let items = [];
  if (rel.length && flat && typeof flat === 'object' && !Array.isArray(flat)) {
    const filtered = {};
    for (const [k, v] of Object.entries(flat)) {
      if (!RELATION_KEYS.has(k)) filtered[k] = v;
    }
    items = deltaItems(filtered);
  } else {
    items = deltaItems(flat);
  }
  const plain = items.length
    ? `<div class="wx-deltas">${items.map((it) => `<span class="wx-delta wx-delta--${it.tone}">${it.label ? `<i>${esc(it.label)}</i>` : ''}<b>${esc(it.value)}</b></span>`).join('')}</div>`
    : '';
  return plain + relationDeltasHtml(rel);
}

function statItems(stats) {
  const out = [];
  if (!stats) return out;
  if (Array.isArray(stats)) {
    for (const s of stats) {
      if (s == null) continue;
      if (typeof s === 'string' || typeof s === 'number') out.push({ label: '', value: String(s) });
      else if (typeof s === 'object') out.push({ label: s.label || s.name || DELTA_LABELS[s.key] || s.key || '', value: entryText(s.value ?? s.text ?? s.delta ?? '') });
    }
    return out;
  }
  if (typeof stats === 'object') {
    for (const [k, v] of Object.entries(stats)) {
      if (v == null || typeof v === 'boolean' || typeof v === 'function') continue;
      if (Array.isArray(v)) { out.push({ label: DELTA_LABELS[k] || k, value: v.map(entryText).filter(Boolean).join('、') || '无' }); continue; }
      if (typeof v === 'object') { out.push({ label: v.label || DELTA_LABELS[k] || k, value: entryText(v.value ?? v.text ?? '') }); continue; }
      out.push({ label: DELTA_LABELS[k] || k, value: String(v) });
    }
  }
  return out;
}

function meter(value, max = 100, tone = 'gold') {
  const v = Number(value);
  if (!Number.isFinite(v) || !Number.isFinite(Number(max)) || Number(max) <= 0) return '';
  const pct = clamp((v / Number(max)) * 100, 0, 100);
  return `<span class="wx-meter wx-meter--${tone}" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></span>`;
}

function energyPips(energy, maxEnergy) {
  const max = clamp(Math.round(num(maxEnergy, 16)), 0, 24);
  const cur = clamp(Math.round(num(energy, 0)), 0, max);
  let out = '';
  for (let i = 0; i < max; i++) out += `<i class="wx-pip${i < cur ? ' is-on' : ''}"></i>`;
  return `<span class="wx-energy-pips" aria-hidden="true">${out}</span>`;
}

function seal(text, cls = '') {
  return `<span class="wx-seal ${cls}">${esc(text)}</span>`;
}

/* ============================================================
   引擎读取 / 调用
   ============================================================ */
function currentState() {
  try {
    const s = ctxRef && typeof ctxRef.getState === 'function' ? ctxRef.getState() : null;
    if (s) return s;
  } catch (err) {
    console.warn('[wuxia-ui] getState 失败', err);
  }
  return ui.state;
}

function engineSafe(fn, fallback) {
  try {
    const r = fn();
    return r === undefined || r === null ? fallback : r;
  } catch (err) {
    console.warn('[wuxia-ui] 引擎读取失败：', err);
    return fallback;
  }
}

async function engineCall(fn, fallbackMsg = '此事未成') {
  try {
    return await fn();
  } catch (err) {
    console.error('[wuxia-ui] 引擎调用异常：', err);
    toast(`${fallbackMsg}（引擎出了点岔子，请稍后再试）`, 'error');
    return null;
  }
}

function getMonthInfo(state) {
  return engineSafe(() => ui.engine.getMonthInfo(state), null) || {};
}

function getEvents(state) {
  return engineSafe(() => asList(ui.engine.getPendingEvents(state)), []);
}

function getViews(state) {
  return engineSafe(() => asList(ui.engine.getAllNpcViews(state)), []);
}

function getOverview(state) {
  return engineSafe(() => ui.engine.getPowerOverview(state), null);
}

function getNpcView(state, npcId) {
  let view = engineSafe(() => ui.engine.getNpcView(state, npcId), null);
  if (!view) {
    view = getViews(state).find((v) => String(v.id) === String(npcId)) || null;
  }
  return view;
}

function findNpcName(state, id) {
  const views = getViews(state);
  const v = views.find((x) => String(x.id) === String(id));
  return v ? v.name : '';
}

/* ============================================================
   Toast / Overlay 基础设施
   ============================================================ */
function ensureOverlay() {
  if (overlayEl && document.body.contains(overlayEl)) return;
  overlayEl = document.getElementById('wx-overlay');
  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.id = 'wx-overlay';
    overlayEl.className = 'wx-overlay';
    overlayEl.hidden = true;
    overlayEl.innerHTML =
      '<div class="wx-overlay-backdrop" data-wx-act="overlay-backdrop"></div>' +
      '<div class="wx-overlay-stage" data-wx-stage></div>';
    document.body.appendChild(overlayEl);
  }
  stageEl = overlayEl.querySelector('[data-wx-stage]') || overlayEl.querySelector('.wx-overlay-stage');
  toastEl = document.getElementById('wx-toast');
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 'wx-toast';
    toastEl.className = 'wx-toast';
    toastEl.setAttribute('aria-live', 'polite');
    toastEl.setAttribute('aria-atomic', 'false');
    document.body.appendChild(toastEl);
  }
}

function toast(message, tone = 'info') {
  ensureOverlay();
  if (!toastEl) return;
  const msg = String(message ?? '').trim();
  if (!msg) return;
  const item = document.createElement('div');
  item.className = `wx-toast-item wx-toast-item--${tone}`;
  item.setAttribute('role', tone === 'error' || tone === 'warn' ? 'alert' : 'status');
  item.textContent = msg;
  toastEl.appendChild(item);
  while (toastEl.children.length > 3) toastEl.removeChild(toastEl.firstElementChild);
  const ttl = tone === 'error' ? 4600 : tone === 'warn' ? 3800 : 2800;
  setTimeout(() => {
    item.classList.add('is-out');
    setTimeout(() => { if (item.parentNode) item.parentNode.removeChild(item); }, 260);
  }, ttl);
}

function topModal() {
  return ui.overlay.stack[ui.overlay.stack.length - 1] || null;
}

function renderOverlay() {
  ensureOverlay();
  if (!overlayEl || !stageEl) return;
  const stack = ui.overlay.stack;
  if (!stack.length) {
    overlayEl.hidden = true;
    overlayEl.classList.remove('is-open');
    stageEl.innerHTML = '';
    document.body.classList.remove('wx-modal-open');
    return;
  }
  const top = stack[stack.length - 1];
  overlayEl.hidden = false;
  overlayEl.classList.add('is-open');
  document.body.classList.add('wx-modal-open');
  stageEl.innerHTML = `<div class="wx-modal wx-modal--${esc(top.kind || 'default')}${top.modalClass ? ' ' + esc(top.modalClass) : ''}" role="dialog" aria-modal="true" aria-label="${esc(top.label || '弹窗')}">${top.html || ''}</div>`;
  drawPortraits(stageEl);
  paintSceneCanvas(stageEl);
  const modalEl = stageEl.querySelector('.wx-modal');
  if (modalEl) {
    let target = null;
    if (top.focusSelector) {
      try { target = modalEl.querySelector(top.focusSelector); } catch { target = null; }
    }
    if (!target) target = modalEl.querySelector('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
    if (target && !modalEl.contains(document.activeElement)) {
      try { target.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
  }
}

function pushModal(modal) {
  ensureOverlay();
  ui.overlay.stack.push(modal);
  renderOverlay();
}

function popModal() {
  const stack = ui.overlay.stack;
  if (!stack.length) return;
  const m = stack.pop();
  if (m && typeof m.onClose === 'function') {
    try { m.onClose(m); } catch (err) { console.error('[wuxia-ui] onClose 异常：', err); }
  }
  renderOverlay();
}

function clearModals() {
  ui.overlay.stack.length = 0;
  renderOverlay();
}

function updateModalRegion(name, html) {
  if (!stageEl) return;
  const region = stageEl.querySelector(`[data-wx-region="${name}"]`);
  if (region) {
    region.innerHTML = html;
    drawPortraits(region);
  }
}

/* ============================================================
   关注（UI 本地收藏，localStorage）
   ============================================================ */
function loadFollows() {
  try {
    const raw = globalThis.localStorage && globalThis.localStorage.getItem(FOLLOW_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) ui.follows = new Set(arr.map(String));
  } catch { /* ignore */ }
}

function saveFollows() {
  try {
    globalThis.localStorage && globalThis.localStorage.setItem(FOLLOW_KEY, JSON.stringify([...ui.follows]));
  } catch { /* ignore */ }
}

function toggleFollow(id) {
  if (id == null) return;
  const key = String(id);
  if (ui.follows.has(key)) {
    ui.follows.delete(key);
    toast('已取消关注');
  } else {
    if (ui.follows.size >= FOLLOW_LIMIT) {
      toast(`关注已达上限（${FOLLOW_LIMIT} 人），先取关几位吧`, 'warn');
      return;
    }
    ui.follows.add(key);
    toast('已关注 · 风闻里会多留意此人');
  }
  saveFollows();
  refreshNpcModals();
  if (ui.overlay.stack.length) renderOverlay();
  if (ui.currentTab) renderWuxiaTab(ui.currentTab, currentState());
}

/* ============================================================
   弹窗内容构造
   ============================================================ */
function resultModalHtml(res, fallbackTitle = '事成') {
  const title = res.title || fallbackTitle;
  const text = res.text || res.outcomeText || '';
  const ending = !!res.ending;
  return `<div class="wx-modal-card wx-paper wx-result">
    <span class="wx-corner-seal">${ending ? '终' : '记'}</span>
    <p class="wx-eyebrow">${ending ? '长卷纪事 · 尘埃落定' : '长卷纪事'}</p>
    <h3 class="wx-modal-title">${esc(title)}</h3>
    ${text ? `<div class="wx-result-text">${esc(text)}</div>` : '<div class="wx-result-text wx-result-text--soft">事情办妥了。</div>'}
    ${resultDeltasHtml(res)}
    <div class="wx-modal-actions">
      <button type="button" class="wx-btn wx-btn--primary" data-wx-act="close" data-wx-modal-close data-wx-modal-primary>继续</button>
    </div>
  </div>`;
}

function pushResultModal(res, fallbackTitle = '事成') {
  pushModal({
    kind: 'result',
    label: res.title || fallbackTitle,
    dismissible: true,
    html: resultModalHtml(res, fallbackTitle),
    onClose: () => continueFlow(),
  });
}

function eventModalHtml(ev, state) {
  const about = asList(ev.aboutIds).map((id) => findNpcName(state, id)).filter(Boolean);
  const kindLabel = EVENT_KIND_LABEL[ev.kind] || ev.kind || '江湖事件';
  const choices = asList(ev.choices);
  return `<div class="wx-modal-card wx-paper wx-event">
    <span class="wx-corner-seal">事</span>
    <p class="wx-eyebrow"><span class="wx-chip wx-chip--ink">${esc(kindLabel)}</span>${about.length ? `<span class="wx-event-about">牵涉：${about.map(esc).join('、')}</span>` : ''}</p>
    <h3 class="wx-modal-title">${esc(ev.title || '忽有变故')}</h3>
    <div class="wx-result-text">${esc(ev.text || '')}</div>
    <div class="wx-event-choices">
      ${choices
        .map(
          (c, i) => `<button type="button" class="wx-choice" data-wx-act="event-choice" data-event="${esc(String(ev.id))}" data-index="${i}" data-wx-choice="${i}">
            <span class="wx-choice-label"><i class="wx-choice-mark">${i + 1}</i><span>${esc(c.label || `选项 ${i + 1}`)}</span></span>
            ${c.hint ? `<small class="wx-choice-hint">${esc(c.hint)}</small>` : ''}
          </button>`
        )
        .join('')}
    </div>
    <p class="wx-modal-note">此事须得你亲自决断，选罢方得翻页。</p>
  </div>`;
}

function summaryModalHtml(res, autoMonths = 1) {
  const s = res.summary || {};
  const monthLabel = s.monthLabel || s.label || '月结';
  const births = asList(s.births);
  const deaths = asList(s.deaths);
  const marriages = asList(s.marriages);
  const pop = s.population;
  const listOrNone = (arr, cls = '') =>
    arr.length
      ? `<div class="wx-summary-names ${cls}">${arr.map((x) => `<span class="wx-chip wx-chip--ink">${esc(entryText(x))}</span>`).join('')}</div>`
      : `<span class="wx-summary-none">无</span>`;
  const autoNote = autoMonths > 1 ? `<p class="wx-summary-auto">已自动连过 ${autoMonths} 月，遇风波停笔。</p>` : '';
  return `<div class="wx-modal-card wx-paper wx-summary">
    <span class="wx-corner-seal">结</span>
    <p class="wx-eyebrow">月结 · 长卷翻页</p>
    <h3 class="wx-modal-title">${esc(monthLabel)}</h3>
    ${autoNote}
    <div class="wx-summary-grid">
      <div class="wx-summary-cell"><span class="wx-summary-label">新生</span>${listOrNone(births, 'wx-summary-names--jade')}</div>
      <div class="wx-summary-cell"><span class="wx-summary-label">故去</span>${listOrNone(deaths, 'wx-summary-names--red')}</div>
      <div class="wx-summary-cell"><span class="wx-summary-label">婚配</span>${listOrNone(marriages)}</div>
      <div class="wx-summary-cell wx-summary-cell--stats">
        <span class="wx-summary-stat"><i>风闻</i><b>+${esc(String(num(s.gossipAdded, 0)))}</b></span>
        <span class="wx-summary-stat"><i>事件</i><b>${esc(String(num(s.eventsCount, 0)))}</b></span>
        ${pop != null ? `<span class="wx-summary-stat"><i>在册人口</i><b>${esc(String(pop))}</b></span>` : ''}
      </div>
    </div>
    <div class="wx-modal-actions">
      <button type="button" class="wx-btn wx-btn--primary" data-wx-act="close" data-wx-modal-close data-wx-modal-primary>继续</button>
    </div>
  </div>`;
}

function successionModalHtml(succ, state) {
  const profile = (state && state.profile) || {};
  const player = (state && state.v2 && state.v2.player) || {};
  const fromName = succ.fromName || '旧主';
  const toName = succ.toName || profile.name || '新主';
  const generation = succ.generation ?? player.generation ?? 2;
  const title = succ.title || '承继大统';
  const regentId = player.isRegent ? player.regentId : null;
  const regentName = regentId != null ? findNpcName(state, regentId) : '';
  const extra = succ.text || succ.desc || succ.description || '';
  const inherit = asList(succ.inherited || succ.items || succ.inherit || []);
  return `<div class="wx-modal-card wx-paper wx-succession">
    <span class="wx-corner-seal">继</span>
    <p class="wx-eyebrow">继位 · 第 ${esc(String(generation))} 代</p>
    <h3 class="wx-modal-title"><span class="wx-succ-from">${esc(fromName)}</span><span class="wx-succ-arrow">→</span><span class="wx-succ-to">${esc(toName)}</span></h3>
    <p class="wx-succ-title">${esc(title)}</p>
    ${extra ? `<div class="wx-result-text">${esc(extra)}</div>` : `<div class="wx-result-text">旧卷合上，新卷展开。${esc(fromName)} 将衣钵基业交到 ${esc(toName)} 手中，第 ${esc(String(generation))} 代的故事自此开笔。</div>`}
    <div class="wx-succ-grid">
      <div class="wx-succ-cell"><span>新主</span><b>${esc(toName)}</b><small>${esc([GENDER[profile.gender] || genderLabel(profile.gender), profile.age != null ? `${profile.age} 岁` : '', profile.originName ? `${profile.originName}出身` : ''].filter(Boolean).join(' · ') || '—')}</small></div>
      <div class="wx-succ-cell"><span>代数</span><b>第 ${esc(String(generation))} 代</b><small>${player.isEmperor ? (player.emperorTitle || '帝王') : player.rulerTitle || player.rankTitle || '江湖新主'}</small></div>
      ${player.factionId ? `<div class="wx-succ-cell"><span>基业</span><b>${esc(player.factionName || '势力')}</b><small>${player.isEmperor ? '承继大统' : player.isRuler ? '接掌门户' : '承其衣钵'}</small></div>` : ''}
      ${inherit.length ? `<div class="wx-succ-cell"><span>所承</span><b>${esc(inherit.map(entryText).join('、'))}</b><small>旧部与新缘，皆入新卷</small></div>` : ''}
    </div>
    ${player.isRegent ? `<p class="wx-regent-note"><span class="wx-tag wx-tag--red">摄政</span> 新主年幼，暂由 ${esc(regentName || '顾命重臣')} 摄政；待其成年，即当归政。</p>` : ''}
    <div class="wx-modal-actions">
      <button type="button" class="wx-btn wx-btn--primary" data-wx-act="close" data-wx-modal-close data-wx-modal-primary>继续新卷</button>
    </div>
  </div>`;
}

function endingModalHtml(ending, state) {
  const title = ending.title || '本纪终';
  const sub = ending.sub || ending.subtitle || '';
  const text = ending.text || ending.desc || ending.description || '';
  const grade = ending.grade || '';
  const dateLabel = ending.dateLabel || getMonthInfo(state).label || '';
  const conditionText = ending.conditionText || '';
  const stats = statItems(ending.stats);
  const continues = !!pendingSuccessionForFlow();
  return `<div class="wx-modal-card wx-paper wx-ending">
    <span class="wx-corner-seal">终</span>
    <p class="wx-eyebrow">本纪结局 · ${esc(dateLabel || '长卷')}${grade ? ` · ${esc(grade)}` : ''}</p>
    <h3 class="wx-ending-title">${esc(title)}</h3>
    ${sub ? `<p class="wx-ending-sub">${esc(sub)}</p>` : ''}
    ${text ? `<div class="wx-result-text wx-ending-text">${esc(text)}</div>` : ''}
    ${stats.length ? `<div class="wx-ending-stats">${stats.map((s) => `<span class="wx-ending-stat"><i>${esc(s.label)}</i><b>${esc(s.value)}</b></span>`).join('')}</div>` : ''}
    ${conditionText ? `<p class="wx-ending-cond">${esc(conditionText)}</p>` : ''}
    ${continues ? '<p class="wx-modal-note">旧主的本纪到此为止，新主已在卷中等候。合上此页，继位新主；或另起一世，重开新卷。</p>' : '<p class="wx-modal-note">此卷已终。合上它，或另起一世再入江湖。</p>'}
    <div class="wx-modal-actions">
      ${continues
        ? '<button type="button" class="wx-btn wx-btn--ghost-ink" data-wx-act="restart">重开新卷</button><button type="button" class="wx-btn wx-btn--primary" data-wx-act="close" data-wx-modal-close data-wx-modal-primary>继位新主</button>'
        : '<button type="button" class="wx-btn wx-btn--ghost-ink" data-wx-act="close" data-wx-modal-close>暂合此卷</button><button type="button" class="wx-btn wx-btn--primary" data-wx-act="restart" data-wx-modal-primary>重开新卷</button>'}
    </div>
  </div>`;
}

function confirmModalHtml({ eyebrow = '请确认', title = '', text = '', confirmLabel = '确认', cancelLabel = '再想想' }) {
  return `<div class="wx-modal-card wx-paper wx-confirm">
    <span class="wx-corner-seal">问</span>
    <p class="wx-eyebrow">${esc(eyebrow)}</p>
    <h3 class="wx-modal-title">${esc(title)}</h3>
    ${text ? `<div class="wx-result-text">${esc(text)}</div>` : ''}
    <div class="wx-modal-actions">
      <button type="button" class="wx-btn wx-btn--ghost-ink" data-wx-act="close" data-wx-modal-close>${esc(cancelLabel)}</button>
      <button type="button" class="wx-btn wx-btn--primary" data-wx-act="confirm" data-wx-modal-primary>${esc(confirmLabel)}</button>
    </div>
  </div>`;
}

/* ============================================================
   流程控制：结果 → 事件 → 继位 → 结局 → 刷新
   ============================================================ */
function endingKey(e, state) {
  if (!e || typeof e !== 'object') return String(e || '');
  const v2 = (state && state.v2) || {};
  const p = v2.player || {};
  return [e.id || e.title || '', e.dateLabel || '', v2.monthIndex ?? '', p.generation ?? '', p.heirId ?? '', e.grade || ''].join('|');
}

function successionKey(succ, state) {
  if (!succ || typeof succ !== 'object') return String(succ || '');
  const p = (state && state.v2 && state.v2.player) || {};
  return [succ.fromName || '', succ.toName || '', succ.heirId ?? '', succ.generation ?? p.generation ?? '', succ.title || ''].join('|');
}

function markEndingHandled(e) {
  if (!e) return;
  ui.handledEndingKeys.add(endingKey(e, currentState()));
  if (typeof e === 'object') ui.handledEndings.add(e);
}

function isEndingHandled(e) {
  if (!e) return true;
  if (typeof e === 'object' && ui.handledEndings.has(e)) return true;
  return ui.handledEndingKeys.has(endingKey(e, currentState()));
}

function markSuccessionHandled(succ) {
  if (!succ) return;
  ui.handledSuccessionKeys.add(successionKey(succ, currentState()));
  if (typeof succ === 'object') ui.handledSuccessions.add(succ);
}

function isSuccessionHandled(succ) {
  if (!succ) return true;
  if (typeof succ === 'object' && ui.handledSuccessions.has(succ)) return true;
  return ui.handledSuccessionKeys.has(successionKey(succ, currentState()));
}

function mergeFlowMeta(res) {
  if (!ui.flow || !res) return;
  if (res.ending) ui.flow.ending = res.ending;
  if (res.succession) ui.flow.succession = res.succession;
}

function beginFlow(res, { refresh = true } = {}) {
  if (!res || res.ok === false) return;
  ui.flowActive = true;
  ui.flow = {
    ending: res.ending || null,
    succession: res.succession || null,
    shownEnding: false,
    shownSuccession: false,
    busy: false,
    autoMonths: 0,
    recovery: false,
  };
  commit({ persist: true, refresh });
  pushResultModal(res);
}

function pendingSuccessionForFlow() {
  const state = currentState();
  const f = ui.flow;
  const succ = (f && f.succession) || (state && state.v2 && state.v2.pendingSuccession) || null;
  if (!succ) return null;
  if (isSuccessionHandled(succ)) return null;
  return succ;
}

function showEndingModal(ending) {
  pushModal({
    kind: 'ending',
    label: '本纪结局',
    dismissible: false,
    html: endingModalHtml(ending, currentState()),
    onClose: () => afterEnding(),
    onAction: (act) => {
      if (act === 'restart') restartFromEnding();
    },
  });
}

function afterEnding() {
  if (pendingSuccessionForFlow()) {
    continueFlow();
    return;
  }
  finishFlow();
}

function showSuccessionModal(succ) {
  markSuccessionHandled(succ);
  pushModal({
    kind: 'succession',
    label: '继位',
    dismissible: false,
    html: successionModalHtml(succ, currentState()),
    onClose: () => afterSuccession(),
  });
}

function afterSuccession() {
  if (!ui.flow) { finishFlow(); return; }
  continueFlow();
}

function showEventModal(ev) {
  const state = currentState();
  pushModal({
    kind: 'event',
    label: ev.title || '江湖事件',
    dismissible: false,
    html: eventModalHtml(ev, state),
    onAction: (act, el) => {
      if (act === 'event-choice') {
        const idx = Number(el.dataset.index ?? el.dataset.wxChoice);
        if (Number.isFinite(idx)) resolveEventFlow(ev, idx);
      }
    },
  });
}

function continueFlow() {
  const f = ui.flow;
  if (!f || f.busy) return;
  f.busy = true;
  try {
    const state = currentState();
    // 1) 待处理事件（来自 state，按序逐件弹出）
    let events = [];
    try { events = asList(ui.engine.getPendingEvents(state)); } catch (err) { console.warn('[wuxia-ui] getPendingEvents 失败', err); }
    if (events.length) {
      showEventModal(events[0]);
      return;
    }
    // 2) 本纪结局（旧主）
    const ending = f.ending || (state && state.v2 && state.v2.pendingEnding) || null;
    if (ending && !f.shownEnding && !isEndingHandled(ending)) {
      f.shownEnding = true;
      markEndingHandled(ending);
      showEndingModal(ending);
      return;
    }
    // 3) 继位（新主；此时 state 已是新主角）
    const succ = f.succession || (state && state.v2 && state.v2.pendingSuccession) || null;
    if (succ && !f.shownSuccession && !isSuccessionHandled(succ)) {
      f.shownSuccession = true;
      showSuccessionModal(succ);
      return;
    }
    // 4) 收束
    finishFlow();
  } finally {
    f.busy = false;
  }
}

function finishFlow() {
  const f = ui.flow;
  const state = currentState();
  // 继位已展示并继续：清掉 pendingSuccession，避免下次进来重复弹；旧主本纪与继位都看过时也一并清掉 pendingEnding
  try {
    if (f && f.shownSuccession && ui.engine && typeof ui.engine.clearLongSuccession === 'function') ui.engine.clearLongSuccession(state);
    if (f && f.shownEnding && f.shownSuccession && ui.engine && typeof ui.engine.clearLongEnding === 'function') ui.engine.clearLongEnding(state);
  } catch (err) { console.warn('[wuxia-ui] 清除待展示标记失败：', err); }
  ui.flowActive = false;
  ui.flow = null;
  commit({ persist: true, refresh: true });
  refreshNpcModals();
  if (ui.overlay.stack.length) renderOverlay();
}

function refreshNpcModals() {
  for (const m of ui.overlay.stack) {
    if (m.kind === 'npc') {
      try { m.html = npcDetailHtml(m.npcId); } catch (err) { console.warn('[wuxia-ui] 刷新人物详情失败', err); }
    }
  }
}

async function restartFromEnding() {
  clearModals();
  ui.flow = null;
  ui.flowActive = false;
  ui.handledEndingKeys.clear();
  ui.handledSuccessionKeys.clear();
  ui.handledEndings = new WeakSet();
  ui.handledSuccessions = new WeakSet();
  try {
    if (ctxRef && typeof ctxRef.restartGame === 'function') await ctxRef.restartGame();
  } catch (err) {
    console.error('[wuxia-ui] restartGame 异常：', err);
    toast('重开新卷时出了点岔子，请刷新页面再试', 'error');
  }
  const state = currentState();
  if (state) ui.state = state;
  if (state && state.v2) renderWuxiaTab(ui.currentTab, state);
}

function startPendingEventsFlow() {
  if (!ui.engine || ui.flowActive) return;
  const state = currentState();
  const events = getEvents(state);
  if (!events.length) { toast('眼下没有待处理事件'); return; }
  ui.flowActive = true;
  ui.flow = {
    ending: (state && state.v2 && state.v2.pendingEnding) || null,
    succession: (state && state.v2 && state.v2.pendingSuccession) || null,
    shownEnding: false,
    shownSuccession: false,
    busy: false,
    autoMonths: 0,
    recovery: false,
  };
  showEventModal(events[0]);
}

async function resolveEventFlow(ev, choiceIndex) {
  if (!ui.engine) return;
  const state = currentState();
  const res = await engineCall(() => ui.engine.resolveEvent(state, ev.id, choiceIndex), '此事未能决断');
  if (!res) return;
  if (res.ok === false) {
    toast(res.reason || '此事未能决断', 'warn');
    return;
  }
  mergeFlowMeta(res);
  commit({ persist: true, refresh: true });
  // 当前顶部是事件弹窗：先移除它，再叠上结果弹窗
  const top = topModal();
  if (top && top.kind === 'event') {
    popModal();
  }
  pushResultModal(res, ev.title || '事已决断');
}

function maybeShowRecovery(state) {
  if (!ui.engine || ui.flowActive || !state || !state.v2) return;
  if (ui.overlay.stack.length) return;
  const v2 = state.v2;
  const pendingEnding = v2.pendingEnding || null;
  const pendingSucc = v2.pendingSuccession || null;
  const hasEnding = !!pendingEnding && !isEndingHandled(pendingEnding);
  const hasSucc = !!pendingSucc && !isSuccessionHandled(pendingSucc);
  if (!hasEnding && !hasSucc) return;
  // 起居页：有积压的待处理事件（如从旧茶肆 / 其他入口返回后）时自动弹出，再依次结局 / 继位
  if (ui.currentTab === 'life' && v2.started) {
    const pending = getEvents(state);
    if (pending.length) {
      startPendingEventsFlow();
      return;
    }
  }
  ui.flowActive = true;
  ui.flow = {
    ending: hasEnding ? pendingEnding : null,
    succession: hasSucc ? pendingSucc : null,
    shownEnding: false,
    shownSuccession: false,
    busy: false,
    autoMonths: 0,
    recovery: true,
  };
  continueFlow();
}

/* ============================================================
   起居
   ============================================================ */
function actionCardHtml(a) {
  const id = a.id;
  const name = a.name || id;
  const sealGlyph = a.seal || SEALS[id] || String(name).slice(0, 1);
  const available = a.available !== false;
  const reason = a.reason || '';
  const targetHint = a.needsTarget === 'child' ? '需选择子嗣 / 传人' : a.needsTarget === 'npc' ? '需选择对象' : '';
  const hint = !available && reason ? `<span class="wx-act-reason">${esc(reason)}</span>` : targetHint ? `<span class="wx-act-hint">${esc(targetHint)}</span>` : '';
  return `<button type="button" class="wx-act-card${available ? '' : ' is-locked'}" data-wx-act="life-action" data-action="${esc(String(id))}" data-wx-action="${esc(String(id))}" ${available ? '' : 'disabled aria-disabled="true"'} title="${esc(!available && reason ? reason : a.desc || name)}">
    <span class="wx-act-seal">${esc(sealGlyph)}</span>
    <span class="wx-act-body">
      <span class="wx-act-top"><b>${esc(name)}</b>${costHtml(a)}</span>
      ${a.desc ? `<span class="wx-act-desc">${esc(a.desc)}</span>` : ''}
      ${hint}
    </span>
    <span class="wx-act-go" aria-hidden="true">→</span>
  </button>`;
}

function logMonthShort(idx) {
  const n = Number(idx);
  if (!Number.isFinite(n)) return idx ? String(idx) : '长卷';
  return `第 ${n + 1} 月`;
}


/* ============================================================
   长卷 · 可变换的场景与偶遇
   ============================================================ */
function currentSceneId(state) { return LONG_SCENE_MAP[ui.sceneId] ? ui.sceneId : 'tea'; }

function pickSceneNpc(state, sceneId, { preferNpcId = null } = {}) {
  const map = sceneViews(state);
  const all = map.get(sceneId) || [];
  if (!all.length) return null;
  const met = (state.v2?.player?.flags?.metNpcs) || {};
  const known = (v) => met[v.id] || v.isPartner || v.isLover || v.isAmbiguous || v.relationLabel;
  // 「随处走走」优先遇见新面孔；见过的、熟人只在没有新面孔时兜底
  const fresh = all.filter((v) => !known(v));
  const pool = fresh.length ? fresh : all;
  const score = (v) => {
    let sc = 0;
    if (v.id === preferNpcId) sc += 10000;
    if (v.isCore) sc += 14;
    if (v.isMet) sc += 5;
    return sc;
  };
  const sorted = [...pool].sort((a, b) => score(b) - score(a));
  const top = sorted.filter((v) => score(v) === score(sorted[0]));
  return top[Math.floor(Math.random() * top.length)] || sorted[0];
}

/**
 * 高好感 NPC 主动迎上来：好感 ≥ 70（或已是伴侣）且在同一场景，偶遇时主动打招呼、送点小东西。
 * 返回 { kind:'greet'|'gift', greeting, gift? }，礼物给少量银两/心情/好感等。
 */
function buildWarmGreeting(state, sceneId, npcView) {
  if (!npcView || !npcView.adult) return null;
  const aff = Number(npcView.affection) || 0;
  const isPartner = !!(npcView.isPartner || npcView.isLover);
  if (!isPartner && aff < 70) return null;
  const name = npcView.name || 'TA';
  const where = LONG_SCENE_MAP[sceneId]?.name || '此地';
  const greetings = [
    `一抬眼就看见了${name}。TA快步走过来，把手里还温着的东西塞给你：“巧了，正要去找你。”`,
    `${name}不知在${where}等了多久，见你来，眼睛先亮了：“今天怎么想起我了？”`,
    `${name}迎面而行，很自然地替你理了理衣襟：“风大，别着了凉。”`,
  ];
  const gift = Math.random() < 0.6;
  return {
    kind: gift ? 'gift' : 'greet',
    greeting: greetings[Math.floor(Math.random() * greetings.length)],
    gift: gift ? { silver: 8 + Math.floor(Math.random() * 12), mood: 3, line: 'TA又往你手里塞了一小包东西——说是路上顺手买的，你摸得出来，是仔细挑过的。' } : null,
  };
}

function buildEncounter(state, sceneId, npcView) {
  const role = npcView.identity || npcView.job || '过往之人';
  const name = npcView.name || '无名';
  const isFamiliar = !!(state.v2?.player?.flags?.metNpcs || {})[npcView.id]
    || npcView.isPartner || npcView.isLover || npcView.isAmbiguous || npcView.relationLabel;
  const where = LONG_SCENE_MAP[sceneId]?.name || '此地';
  const lines = isFamiliar
    ? [
        `在${where}的檐下，你与${name}不期而遇，彼此都愣了一下，随即皆是会心一笑。`,
        `${name}在${where}候了多时，衣角还沾着风尘。TA朝你颔首：“近来可好？”`,
        `${name}正与人说着话，忽而抬眼看见你，便散了旁人，朝这边走过来。`,
      ]
    : [
        `${where}人来人往，你与${name}擦肩而过。对方略一停步，打量了你一眼——看扮相，似是${role}。`,
        `${name}独自坐在${where}一隅，神色不疾不徐。你走近时，TA恰好抬起头来。`,
        `有人唤住你：“这位朋友，且慢。”回过头，是个面生的${role}，自称${name}。`,
      ];
  return {
    npcId: npcView.id,
    npcName: name,
    npcRole: role,
    npcGender: npcView.gender,
    npcAge: npcView.age,
    isCore: !!npcView.isCore,
    familiar: isFamiliar,
    sceneId,
    sceneName: where,
    text: lines[Math.floor(Math.random() * lines.length)],
  };
}

function markMet(state, npcView) {
  const p = state.v2?.player;
  if (!p) return;
  if (!p.flags) p.flags = {};
  if (!p.flags.metNpcs) p.flags.metNpcs = {};
  if (npcView) {
    p.flags.metNpcs[npcView.id] = 1;
    const raw = (state.v2.world.npcs || []).find((n) => n.id === npcView.id);
    if (raw) raw.metPlayer = true;
  }
}

function pickSceneHint(state) {
  const player = state.v2?.player || {};
  const name = state.name || '你';
  const byId = new Map(getViews(state).map((v) => [String(v.id), v]));
  const people = [...(player.partners || []), ...(player.lovers || []), ...(player.ambiguous || [])]
    .map((id) => byId.get(String(id))).filter(Boolean);
  if (people.length) return `你最近常与${people[0].name}往来；若去${sceneOfNpc(people[0]).slice(0, 1).map((k) => LONG_SCENE_MAP[k]?.name).filter(Boolean).join('、') || '街市'}，兴许能碰上。`;
  if (state.v2?.world?.gossip?.length) {
    const g = state.v2.world.gossip[state.v2.world.gossip.length - 1];
    const who = (g.aboutNames || [])[0];
    if (who) return `茶楼里近来常提起${who}。风闻未必作真，但去处不妨一探。`;
  }
  return '换一处场景走走；熟人的所在，更容易碰见。';
}

function sceneNpcListHtml(state) {
  const sceneId = currentSceneId(state);
  const scene = LONG_SCENE_MAP[sceneId];
  const here = (sceneViews(state).get(sceneId) || []);
  const met = (state.v2?.player?.flags?.metNpcs || {});
  const known = here.filter((v) => v.isPartner || v.isLover || v.isAmbiguous || met[v.id]);
  const sorted = [...here].sort((a, b) => {
    const rank = (v) => (v.isPartner || v.isLover ? 3 : v.isAmbiguous ? 2 : known.includes(v) ? 1 : 0);
    return rank(b) - rank(a) || (Number(b.isCore) - Number(a.isCore)) || String(a.name).localeCompare(String(b.name), 'zh');
  });
  // 已遇见过的排前面（熟人更容易认出来）；其余按核心>普通名字排序
  const rows = sorted.map((v) => {
    const badge = v.isPartner || v.isLover ? '伴侣' : v.isAmbiguous ? '暧昧' : (known.includes(v) ? '熟人' : '');
    const tiny = v.isCore ? '核心' : '';
    const isMet = !!met[v.id];
    return `<button type="button" class="wx-npc-row${isMet ? ' is-met' : ''}" data-wx-act="scene-npc-open" data-id="${esc(String(v.id))}" data-wx-npc-id="${esc(String(v.id))}" title="与${esc(v.name)}相见" aria-label="与${esc(v.name)}相见">
      ${avatarHtml(v, 'sm')}
      <span class="wx-npc-row-main">
        <span class="wx-npc-row-name"><b>${esc(v.name)}</b>${badge ? `<em class="wx-npc-row-tag wx-npc-row-tag--hot">${esc(badge)}</em>` : ''}${tiny ? '<em class="wx-npc-row-tag">核心</em>' : ''}</span>
        <small>${esc(v.identity || v.job || '布衣')}</small>
      </span>
      <span class="wx-npc-row-aff">${v.adult && v.affection != null ? `<i>好</i>${esc(String(v.affection))}` : ''}</span>
    </button>`;
  }).join('');
  return `<div class="wx-scene-side" aria-label="此地人物">
    <div class="wx-scene-side-head"><h3><span class="wx-seal wx-seal--xs">人</span>此地人物</h3><span>${here.length} 人 · 滚动查看</span></div>
    <div class="wx-scene-npc-list" data-wx-scene-npc-list tabindex="0" role="list">${rows || '<div class="wx-scene-list-empty">此处人迹寥落，换个场景看看。</div>'}</div>
    <p class="wx-scene-side-foot">点头像相见；或「随处走走」偶遇新面孔。熟人更易在此碰上。${known.length ? `<br><b>熟人：${known.slice(0, 5).map((v) => esc(v.name)).join('、')}${known.length > 5 ? '…' : ''}</b>` : ''}</p>
  </div>`;
}

function renderSceneStage(state) {
  const sceneId = currentSceneId(state);
  const scene = LONG_SCENE_MAP[sceneId];
  const map = sceneViews(state);
  const here = map.get(sceneId) || [];
  const player = state.v2?.player || {};
  const identityTitle = player.isEmperor ? (player.emperorTitle || '帝王') : player.isRuler ? (player.rulerTitle || '当权者') : (player.rankTitle || '闲散侠客');
  const season = (state.v2 && getMonthInfo(state).season) || '春';
  const met = (state.v2?.player?.flags?.metNpcs || {});
  const knownCount = here.filter((v) => v.isPartner || v.isLover || v.isAmbiguous || met[v.id]).length;
  return `<section class="wx-scene-panel" aria-label="长卷场景">
    <div class="wx-scene-tabs" role="tablist" aria-label="切换场景">
      ${LONG_SCENES.map((x) => {
        const n = (map.get(x.id) || []).length;
        return `<button type="button" role="tab" aria-selected="${x.id === sceneId}" class="wx-scene-tab${x.id === sceneId ? ' is-active' : ''}" data-wx-act="scene-pick" data-wx-scene="${x.id}" data-scene-id="${x.id}"><span class="wx-scene-tab-seal">${esc(x.seal)}</span><span><b>${esc(x.name)}</b><small>${esc(x.sub)} · ${n} 人</small></span></button>`;
      }).join('')}
    </div>
    <div class="wx-scene-grid">
      <div class="wx-scene-main">
        <div class="wx-stage-frame wx-scene-frame" data-scene="${sceneId}">
          <canvas class="wx-scene-canvas" width="480" height="270" data-wx-scene-canvas="${sceneId}" aria-label="${esc(scene.name)}场景"></canvas>
          <div class="wx-scene-vignette" aria-hidden="true"></div>
          <div class="wx-scene-top">
            <div class="wx-scene-loc"><span class="wx-scene-seal">${esc(scene.seal)}</span><div><p>${esc(scene.sub)} · 长卷</p><h2>${esc(scene.name)}</h2></div></div>
            <div class="wx-scene-clock"><span class="wx-scene-chip">${esc(season)}</span><span class="wx-scene-chip">第 ${esc(String((getMonthInfo(state).monthIndex || 0) + 1))} 月</span></div>
          </div>
          <div class="wx-scene-player" aria-hidden="true"><canvas width="96" height="128" data-wx-player-char></canvas></div>
          <div class="wx-scene-bottom"><span>${esc(identityTitle)} · ${esc(state.name || '侠客')}</span><span>此处 ${here.length} 人 · 熟人 ${knownCount}</span></div>
        </div>
        <div class="wx-scene-actions">
          <button type="button" class="wx-btn wx-btn--primary" data-wx-act="scene-walk" data-wx-scene-walk>随处走走 · 偶遇新人（精力 1）</button>
          <span class="wx-scene-walk-note">${esc(scene.desc)}</span>
        </div>
        <p class="wx-scene-hint">${esc(pickSceneHint(state))}</p>
      </div>
      ${sceneNpcListHtml(state)}
    </div>
  </section>`;
}

function paintSceneCanvas(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('canvas[data-wx-scene-canvas]').forEach((cv) => {
    const sid = cv.dataset.wxSceneCanvas || 'tea';
    const mi = (() => { try { return getMonthInfo(currentState()); } catch { return { season: '春' }; } })();
    const phase = mi.season === '夏' ? 'noon' : mi.season === '秋' ? 'dusk' : mi.season === '冬' ? 'night' : 'morning';
    try { drawScene(cv, { scene: sid, phase, weather: 'sunny' }); } catch (err) { console.warn('[wuxia-ui] 场景绘制失败', err); }
  });
  root.querySelectorAll('canvas[data-wx-player-char]').forEach((cv) => {
    try { if (ui.playerCharFn) ui.playerCharFn(cv, currentState()); } catch (err) { console.warn('[wuxia-ui] 主角立绘绘制失败', err); }
  });
}

async function doSceneWalk() {
  if (!ui.engine || ui.flowActive) return;
  const state = currentState();
  if (!state || !state.v2 || !state.v2.started) return;
  const sceneId = currentSceneId(state);
  const energy = num(state.v2.energy, 0);
  if (energy < 1) { toast('精力不足，先下个月或休整吧', 'warn'); return; }
  const map = sceneViews(state);
  const here = map.get(sceneId) || [];
  if (!here.length) { toast('此处此刻无人，换个场景看看吧', 'info'); renderWuxiaTab('life', state); return; }
  const newNpc = pickSceneNpc(state, sceneId);
  if (!newNpc) { toast('此处此刻无人，换个场景看看吧', 'info'); renderWuxiaTab('life', state); return; }
  state.v2.energy = Math.max(0, energy - 1);
  markMet(state, newNpc);

  // 高好感 / 伴侣在同一场景：主动迎上来打招呼，偶尔塞份小礼（不影响新遇到的人）
  const warmCandidates = here
    .filter((v) => (v.isPartner || v.isLover || (Number(v.affection) || 0) >= 70))
    .filter((v) => v.id !== newNpc.id);
  const doWarm = warmCandidates.length > 0 && Math.random() < 0.62;
  const enc = buildEncounter(state, sceneId, newNpc);

  if (doWarm) {
    const warmView = warmCandidates[Math.floor(Math.random() * warmCandidates.length)];
    const greet = buildWarmGreeting(state, sceneId, warmView);
    if (greet) {
      if (!state.v2.player.flags) state.v2.player.flags = {};
      state.v2.player.flags.warmSeen = { month: state.v2.monthIndex, npcId: warmView.id };
      if (greet.gift) {
        state.silver = Math.max(0, (Number(state.silver) || 0) + greet.gift.silver);
        state.mood = Math.min(100, (Number(state.mood) || 0) + greet.gift.mood);
        const rawNpc = (state.v2.world.npcs || []).find((n) => n.id === warmView.id);
        if (rawNpc && rawNpc.age >= 18 && rawNpc.affection != null) rawNpc.affection = Math.min(100, rawNpc.affection + 2);
        if (rawNpc) rawNpc.metPlayer = true;
      }
      enc.warm = greet;
      enc.warmNpcId = warmView.id;
      enc.warmNpcName = warmView.name;
    }
  }
  ui.lastEncounter = enc;
  try { if (ctxRef && typeof ctxRef.persist === 'function') ctxRef.persist(); } catch { /* ignore */ }
  commit({ persist: false, refresh: false });
  openEncounterModal(enc);
  if (enc.warm) toast(`${enc.warmNpcName}主动迎上来打了招呼${enc.warm.gift ? `，还塞了份小礼（银两 +${enc.warm.gift.silver}）` : ''}`, 'gold');
}

function openEncounterModal(enc) {
  if (!enc) return;
  const npcView = getNpcViewSafe(enc.npcId);
  const sceneName = enc.sceneName || '此地';
  pushModal({
    kind: 'encounter',
    label: '偶遇',
    dismissible: true,
    modalClass: 'wx-encounter-modal',
    html: encounterModalHtml(enc, npcView),
    onAction: (act, el) => {
      if (act === 'enc-close') { popModal(); return; }
      if (act === 'enc-profile') { popModal(); openNpcDetail(enc.npcId); return; }
      if (act === 'enc-say') {
        const actionId = el.dataset.action || 'talk';
        popModal();
        const payload = { npcId: enc.npcId };
        if (actionId === 'social') { openTargetPicker({ id: 'social', name: '拜访赴约', needsTarget: 'npc' }); return; }
        runEncounterAction(enc.npcId, actionId);
      }
    },
  });
}

function getNpcViewSafe(id) {
  try { return ui.engine.getNpcView(currentState(), id); } catch { return null; }
}

function encounterModalHtml(enc, npcView) {
  const name = enc.npcName || '无名';
  const role = enc.npcRole || '过往之人';
  const warmNpc = enc.warmNpcId ? getNpcViewSafe(enc.warmNpcId) : null;
  const npc = npcView || { id: enc.npcId, name, gender: enc.npcGender, age: enc.npcAge, isCore: enc.isCore, outfitKey: 'commoner' };
  const tags = [];
  if (enc.isCore) tags.push('<span class="wx-tag wx-tag--gold">核心人物</span>');
  if (npcView && npcView.adult === false) tags.push('<span class="wx-tag wx-tag--jade">未成年</span>');
  if (enc.familiar) tags.push('<span class="wx-tag wx-tag--rose">熟人</span>');
  if (npcView && (npcView.isPartner || npcView.isLover || npcView.isAmbiguous)) tags.push('<span class="wx-tag wx-tag--rose">已有情分</span>');
  const affLine = npcView && npcView.adult && npcView.affection != null
    ? `好感 ${esc(String(npcView.affection))}${npcView.affectionTier ? ` · ${esc(npcView.affectionTier)}` : ''}`
    : (npcView && npcView.adult === false ? '未成年 · 无好感，不可攻略' : '');
  return `<div class="wx-modal-card wx-encounter">
    <div class="wx-enc-scene"><span class="wx-enc-where">${esc(enc.sceneName || '')}</span><span class="wx-enc-time">${esc(enc.familiar ? '旧识重逢' : '人间偶遇')}</span></div>
    <div class="wx-enc-stage">
      <div class="wx-enc-actor wx-enc-actor--npc">
        ${avatarHtml(npc, 'lg')}
        <div class="wx-enc-name"><b>${esc(name)}</b><small>${esc(enc.isCore ? (enc.npcRole || role) : role)}</small></div>
      </div>
      <div class="wx-enc-versus" aria-hidden="true">遇</div>
      <div class="wx-enc-actor wx-enc-actor--player">
        <span class="wx-enc-player"><canvas width="96" height="128" data-wx-player-char></canvas></span>
        <div class="wx-enc-name"><b>${esc(currentState().name || '侠客')}</b><small>${esc((currentState().profile && currentState().profile.gender === 'female' ? '女侠客' : '男侠客'))}</small></div>
      </div>
    </div>
    ${enc.warm ? `<div class="wx-warm-block">
      <div class="wx-warm-head"><span class="wx-warm-seal">亲</span><div><b>${esc(enc.warmNpcName || '心上人')}主动迎了上来</b><small>${esc(enc.warm.greeting || '')}</small></div></div>
      <p class="wx-warm-line">${esc(enc.warm.gift ? enc.warm.gift.line : 'TA没有说什么要紧的话，只是陪你站了一会儿。')}</p>
      ${enc.warm.gift ? `<div class="wx-warm-gift"><span>银两 +${esc(String(enc.warm.gift.silver))}</span><span>心情 +${esc(String(enc.warm.gift.mood))}</span><span>好感 +2</span></div>` : ''}
    </div>` : ''}
    <div class="wx-dialog">
      <div class="wx-dialog-speaker"><span class="wx-dialog-avatar">${esc((name || '宾').slice(0, 1))}</span><div><b>${esc(name)}</b><small>${tags.join('')}${affLine ? ` · ${esc(affLine)}` : ''}</small></div></div>
      <p class="wx-dialog-line">${esc(enc.text || '')}</p>
      <div class="wx-dialog-choices">
        <button type="button" class="wx-choice" data-wx-act="enc-say" data-action="talk"><span class="wx-choice-label"><i class="wx-choice-mark">1</i><span>上前交谈</span></span><small class="wx-choice-hint">耗 1 精力 · 涨好感/信任</small></button>
        <button type="button" class="wx-choice" data-wx-act="enc-profile"><span class="wx-choice-label"><i class="wx-choice-mark">2</i><span>看人物小传</span></span><small class="wx-choice-hint">身份、关系与可做的事</small></button>
        <button type="button" class="wx-choice" data-wx-act="enc-close"><span class="wx-choice-label"><i class="wx-choice-mark">3</i><span>点头离去</span></span><small class="wx-choice-hint">不耗精力</small></button>
      </div>
    </div>
  </div>`;
}

async function runEncounterAction(npcId, actionId) {
  if (!ui.engine || ui.flowActive) return;
  const state = currentState();
  const res = await engineCall(() => ui.engine.interactNpc(state, npcId, actionId, {}), '此事未成');
  if (!res) return;
  if (res.ok === false) { toast(res.reason || '此事未成', 'warn'); return; }
  beginFlow(res);
}

function renderLife(host, state) {
  const v2 = state && state.v2;
  if (!v2 || !v2.started) {
    const head = viewHead({
      seal: '卷', eyebrow: '江湖长卷 · 起居', title: '长卷起居',
      quote: '入世卷终，江湖长卷徐徐展开。',
    });
    host.innerHTML = `<div class="wx-view wx-view-life wx-life">${head}<div class="wx-empty wx-panel">长卷尚未开启。先在入世卷中走过十四日，再续写这卷江湖。</div></div>`;
    return;
  }
  const profile = state.profile || {};
  const player = v2.player || {};
  const world = v2.world || {};
  const mi = getMonthInfo(state);
  const actions = engineSafe(() => asList(ui.engine.getLongLifeActions(state)), []);
  const pending = getEvents(state);
  const overview = getOverview(state);
  const po = (overview && overview.player) || {};
  const energy = num(mi.energy ?? v2.energy ?? 0);
  const maxEnergy = num(mi.maxEnergy ?? v2.maxEnergy, 16);
  const restUsed = !!(mi.restUsed ?? v2.restUsedThisMonth);
  const monthIndex = num(mi.monthIndex ?? v2.monthIndex, 0);
  const monthLabel = mi.label || `长卷第一年 · 第 ${monthIndex + 1} 月`;
  const season = mi.season || '';
  const age = v2.age ?? profile.age ?? '?';
  const name = profile.name || state.name || '无名侠客';
  const generation = num(player.generation, 1);
  const isEmperor = !!player.isEmperor;
  const isRuler = !!player.isRuler;
  const identityTitle = isEmperor ? player.emperorTitle || '帝王' : isRuler ? player.rulerTitle || '当权者' : player.rankTitle || '闲散侠客';
  const factionName = player.factionName || (asList(world.factions).find((f) => f && f.id === player.factionId) || {}).name || '';
  const rule = po.loyaltyRule || (isEmperor ? 'emperor' : isRuler ? 'power' : 'none');
  const ruleShort = rule === 'emperor' ? '天下臣民' : rule === 'power' ? '权力关系' : '未当权 · 无';
  const avg = po.loyaltyAverage;
  const dangerous = asList(po.dangerous);
  const loyaltySummary = rule === 'none'
    ? '未当权 · 暂无'
    : `${avg != null ? `均值 ${esc(String(avg))}` : '均值 —'}${dangerous.length ? ` · 危险 ${dangerous.length} 人` : ' · 无危险人物'}`;
  const isRegent = !!(po.isRegent ?? player.isRegent);
  const regentName = po.regentName || (isRegent && player.regentId != null ? findNpcName(state, player.regentId) : '');
  const logs = asList(v2.log).slice(-8).reverse();
  const statChips = [
    ['银两', state.silver],
    ['名望', state.fame],
    ['侠义', state.chivalry],
    ['影响力', player.influence],
    ['领导力', player.leadership],
  ].filter(([, v]) => v != null);

  const head = viewHead({
    seal: '卷',
    eyebrow: '江湖长卷 · 起居',
    title: '长卷起居',
    quote: '一页一月，一饭一茶；把日子过成你想要的那一卷。',
    side: `<span class="wx-chip wx-chip--gold">第 ${monthIndex + 1} 月</span><span class="wx-chip">${esc(season || '长卷')}</span>`,
  });

  const scenePanel = renderSceneStage(state);

  const hero = `<section class="wx-month wx-paper" aria-label="本月概况">
    <div class="wx-month-main">
      <p class="wx-eyebrow"><span class="wx-seal wx-seal--xs">月</span>长卷 · 第 ${monthIndex + 1} 月${season ? ` · ${esc(season)}` : ''}</p>
      <h3 class="wx-month-label">${esc(monthLabel)}</h3>
      <p class="wx-month-sub">${esc(name)} · ${esc(GENDER[profile.gender] || genderLabel(profile.gender) || '侠客')} · ${esc(String(age))} 岁${profile.originName ? ` · ${esc(profile.originName)}出身` : ''} · <b>${esc(identityTitle)}</b>${factionName ? ` · ${esc(factionName)}` : ''}</p>
      <div class="wx-month-tags">
        <span class="wx-chip wx-chip--ink">${isEmperor ? '称帝' : isRuler ? '当权' : '未当权'}</span>
        <span class="wx-chip wx-chip--ink">第 ${esc(String(generation))} 代</span>
        <span class="wx-chip wx-chip--ink">忠诚 · ${esc(ruleShort)}</span>
        ${isRegent ? `<span class="wx-chip wx-chip--red">摄政中${regentName ? ` · ${esc(regentName)}` : ''}</span>` : ''}
      </div>
    </div>
    <div class="wx-month-side">
      <div class="wx-energy-block">
        <div class="wx-energy-top"><span class="wx-meta-label">精力</span><span class="wx-energy-num"><b>${esc(String(energy))}</b> / ${esc(String(maxEnergy))}</span>${restUsed ? '<span class="wx-chip wx-chip--ink">本月已休整</span>' : ''}</div>
        ${energyPips(energy, maxEnergy)}
        <p class="wx-energy-note">${restUsed ? '休整已用，本月不再回复精力。' : '行动耗精力；休整可回复（每月一次）。'}</p>
      </div>
      <div class="wx-month-btns">
        <button type="button" class="wx-btn wx-btn--primary" data-wx-act="next-month" data-wx-next-month><span class="wx-btn-seal">月</span>下个月</button>
        <button type="button" class="wx-btn wx-btn--ghost-ink" data-wx-act="auto-advance" data-wx-auto-advance title="连续推进月份，遇事件/结局自动停下（最多 12 个月）">自动到事件</button>
      </div>
    </div>
  </section>`;

  const stats = `<div class="wx-life-stats" aria-label="概况">
    ${statChips.map(([label, val]) => `<div class="wx-mini"><span class="wx-mini-label">${esc(label)}</span><b>${esc(String(val))}</b></div>`).join('')}
    <div class="wx-mini wx-mini--wide"><span class="wx-mini-label">忠诚概况</span><b>${loyaltySummary}</b></div>
  </div>`;

  const banner = pending.length
    ? `<div class="wx-banner wx-banner--red" role="status"><span class="wx-banner-seal">急</span><div class="wx-banner-main"><b>有 ${pending.length} 件待处理事件</b><p>风波未平，先决断，再翻月。</p></div><button type="button" class="wx-btn wx-btn--primary wx-btn--sm" data-wx-act="pending-events">处理事件</button></div>`
    : '';

  const actionSection = `<section class="wx-life-actions" aria-label="本月行止">
    <div class="wx-sec-head"><h3>本月行止</h3><span class="wx-sec-note">精力 ${esc(String(energy))}/${esc(String(maxEnergy))} · 挑几件要紧事做，月尽自会回复</span></div>
    ${actions.length ? `<div class="wx-action-grid">${actions.map(actionCardHtml).join('')}</div>` : '<div class="wx-empty wx-empty--dark">眼下没有可做的行动。</div>'}
  </section>`;

  const logSection = `<section class="wx-life-log" aria-label="长卷纪事">
    <div class="wx-sec-head"><h3>长卷纪事</h3><span class="wx-sec-note">最近 ${logs.length} 则 · 只记要紧事</span></div>
    ${logs.length
      ? `<ol class="wx-log-list">${logs.map((l) => `<li class="wx-log-item"><span class="wx-log-month">${esc(logMonthShort(l.monthIndex))}</span><div class="wx-log-body"><b>${esc(l.title || '纪事')}</b>${l.text ? `<p>${esc(l.text)}</p>` : ''}</div></li>`).join('')}</ol>`
      : '<div class="wx-empty wx-empty--dark">长卷初开，尚无事可记。</div>'}
  </section>`;

  host.innerHTML = `<div class="wx-view wx-view-life wx-life">${head}${scenePanel}${hero}${stats}${banner}${actionSection}${logSection}</div>`;
  paintSceneCanvas(host);
}

/* ============================================================
   人物志
   ============================================================ */
const PEOPLE_FILTERS = [
  { id: 'all', label: '全部', title: '所有在世人物' },
  { id: 'core', label: '核心', title: '28 位核心角色' },
  { id: 'adult', label: '成年', title: '18 岁及以上' },
  { id: 'minor', label: '未成年', title: '未满 18 岁：无好感度、不可攻略/婚育' },
  { id: 'partner', label: '伴侣', title: '与你是伴侣/同心侣' },
  { id: 'lover', label: '情人', title: '与你是情人关系' },
  { id: 'ambiguous', label: '暧昧', title: '与你是暧昧关系' },
  { id: 'highAff', label: '高好感', title: '好感度 ≥ 70（仅成年）' },
  { id: 'highLoyal', label: '高忠诚', title: '忠诚度 ≥ 70（当权者权力关系 / 称帝后全 NPC）' },
  { id: 'danger', label: '低忠诚危险', title: '忠诚度 < 40：高好感不等于高忠诚，留心生变' },
  { id: 'follow', label: '关注', title: '你关注的人（最多 100 人，存在本地）' },
  { id: 'dead', label: '已故', title: '已故人物' },
];

const PEOPLE_FILTER_IDS = new Set(PEOPLE_FILTERS.map((f) => f.id));

function matchesPeopleFilter(v, filter) {
  if (!v) return false;
  const alive = v.alive !== false;
  if (filter === 'dead') return !alive;
  if (!alive) return false;
  switch (filter) {
    case 'core': return !!v.isCore;
    case 'adult': return !!v.adult;
    case 'minor': return !v.adult;
    case 'partner': return !!(v.isPartner || v.romanceStatus === 'partner');
    case 'lover': return !!(v.isLover || v.romanceStatus === 'lover');
    case 'ambiguous': return !!(v.isAmbiguous || v.romanceStatus === 'ambiguous');
    case 'highAff': return typeof v.affection === 'number' && v.affection >= 70;
    case 'highLoyal': return typeof v.loyalty === 'number' && v.loyalty >= 70;
    case 'danger': return typeof v.loyalty === 'number' && v.loyalty < 40;
    case 'follow': return ui.follows.has(String(v.id));
    default: return true;
  }
}

function peopleSearchText(v) {
  const traits = asList(v.traits).map((t) => (typeof t === 'string' ? t : t && t.name)).filter(Boolean);
  return [v.name, v.identity, v.job, v.rankTitle, v.title, v.factionName, v.origin, v.classLabel, v.bio, v.id, ...traits]
    .filter(Boolean).join(' ').toLowerCase();
}

function peopleBase(views, p) {
  const q = (p.search || '').trim().toLowerCase();
  return views.filter((v) => {
    if (p.faction && p.faction !== 'all') {
      if (p.faction === '__none__') { if (v.factionId != null && v.factionId !== '') return false; }
      else if (String(v.factionId) !== String(p.faction)) return false;
    }
    if (!q) return true;
    return peopleSearchText(v).includes(q);
  });
}

function peopleFiltered(views, p) {
  return peopleBase(views, p).filter((v) => matchesPeopleFilter(v, p.filter));
}

function peopleFactionOptions(views) {
  const map = new Map();
  views.forEach((v) => { if (v.factionId != null && v.factionId !== '') map.set(String(v.factionId), v.factionName || String(v.factionId)); });
  return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

function affBadge(v) {
  if (!v || v.affection == null || v.affection === '') {
    return `<span class="wx-badge wx-badge--muted" title="未满 18 岁：无好感度、不可攻略"><i>好</i><b>—</b><em>未成年</em></span>`;
  }
  const val = num(v.affection, 0);
  const tone = val >= 70 ? 'rose' : val >= 40 ? 'gold' : 'plain';
  const tier = v.affectionTier || '';
  return `<span class="wx-badge wx-badge--${tone}" title="好感度 ${esc(String(val))}${tier ? ` · ${esc(tier)}` : ''}"><i>好</i><b>${esc(String(val))}</b>${tier ? `<em>${esc(tier)}</em>` : ''}</span>`;
}

function loyaltyBadge(v) {
  if (!v || v.loyalty == null || v.loyalty === '') return '';
  const val = num(v.loyalty, 0);
  const tone = val >= 70 ? 'jade' : val < 40 ? 'red' : 'gold';
  const rule = v.loyaltyRule === 'emperor' ? '天下臣民' : v.loyaltyRule === 'power' ? '权力关系' : '';
  return `<span class="wx-badge wx-badge--${tone}" title="忠诚度 ${esc(String(val))}${rule ? ` · ${esc(rule)}` : ''}"><i>忠</i><b>${esc(String(val))}</b>${rule ? `<em>${esc(rule)}</em>` : ''}</span>`;
}

function npcCardHtml(v) {
  const follow = ui.follows.has(String(v.id));
  const tags = [];
  if (v.isCore) tags.push('<span class="wx-tag wx-tag--gold">核心</span>');
  if (v.alive === false) tags.push('<span class="wx-tag wx-tag--ghost">已故</span>');
  else if (v.adult) tags.push('<span class="wx-tag wx-tag--jade">成年</span>');
  else tags.push('<span class="wx-tag wx-tag--jade">未成年</span>');
  if (v.isEmperor) tags.push('<span class="wx-tag wx-tag--red">帝王</span>');
  else if (v.isRuler) tags.push('<span class="wx-tag wx-tag--red">当权</span>');
  if (v.isHeir) tags.push('<span class="wx-tag wx-tag--red">储君</span>');
  if (v.isCloseKin) tags.push('<span class="wx-tag wx-tag--ghost">近亲</span>');
  const romance = ROMANCE_LABEL[v.romanceStatus] || '';
  if (romance) tags.push(`<span class="wx-tag wx-tag--rose">${esc(romance)}</span>`);
  const rel = v.relationLabel && String(v.relationLabel).trim() && String(v.relationLabel) !== '无' ? `<span class="wx-npc-rel">${esc(v.relationLabel)}</span>` : '';
  const identity = v.identity || v.job || v.title || '布衣';
  const faction = v.factionName || '无门无派';
  return `<article class="wx-npc-card" role="button" tabindex="0" data-wx-act="open-npc" data-id="${esc(String(v.id))}" data-wx-npc-id="${esc(String(v.id))}" aria-label="查看 ${esc(v.name || '人物')} 的人物小传">
    ${avatarHtml(v, 'sm')}
    <div class="wx-npc-info">
      <div class="wx-npc-top">
        <b class="wx-npc-name">${esc(v.name || '无名')}</b>
        <span class="wx-npc-age">${esc(String(v.age ?? '?'))} 岁</span>
        ${tags.join('')}
        ${rel}
        <button type="button" class="wx-follow${follow ? ' is-on' : ''}" data-wx-act="follow" data-id="${esc(String(v.id))}" data-wx-npc-id="${esc(String(v.id))}" aria-pressed="${follow}" title="${follow ? '取消关注' : '关注此人'}" aria-label="${follow ? '取消关注' : '关注'} ${esc(v.name || '')}">${follow ? '★' : '☆'}</button>
      </div>
      <div class="wx-npc-meta"><span>${esc(identity)}</span><span class="wx-dot">·</span><span>${esc(faction)}</span>${v.rankTitle && v.rankTitle !== identity ? `<span class="wx-dot">·</span><span>${esc(v.rankTitle)}</span>` : ''}</div>
      <div class="wx-npc-badges">${affBadge(v)}${loyaltyBadge(v)}</div>
    </div>
  </article>`;
}

function renderPeopleResults() {
  const host = document.getElementById('wx-people-results');
  if (!host || !ui.engine) return;
  const state = currentState();
  const views = getViews(state);
  const p = ui.people;
  if (!PEOPLE_FILTER_IDS.has(p.filter)) p.filter = 'all';
  const base = peopleBase(views, p);
  const list = base.filter((v) => matchesPeopleFilter(v, p.filter));
  const pages = Math.max(1, Math.ceil(list.length / PEOPLE_PAGE_SIZE));
  p.page = clamp(num(p.page, 0), 0, pages - 1);
  const start = p.page * PEOPLE_PAGE_SIZE;
  const slice = list.slice(start, start + PEOPLE_PAGE_SIZE);
  const filterDef = PEOPLE_FILTERS.find((f) => f.id === p.filter) || PEOPLE_FILTERS[0];
  const countLine = `共 <b>${list.length}</b> 人${p.filter !== 'all' ? ` · ${esc(filterDef.label)}` : ''}${list.length ? ` · 第 ${p.page + 1} / ${pages} 页` : ''}`;
  const pager = pages > 1
    ? `<nav class="wx-pager" aria-label="人物分页">
        <button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="people-page" data-page="${p.page - 1}" ${p.page <= 0 ? 'disabled' : ''}>上一页</button>
        <span class="wx-pager-info">第 <b>${p.page + 1}</b> / ${pages} 页</span>
        <button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="people-page" data-page="${p.page + 1}" ${p.page >= pages - 1 ? 'disabled' : ''}>下一页</button>
      </nav>`
    : '';
  const empty = `<div class="wx-empty wx-empty--dark">
      <p>没有找到符合条件的人物。${p.filter === 'follow' ? '（在人物卡右上角点 ☆ 可关注）' : ''}</p>
      <button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="people-reset">清除搜索与筛选</button>
    </div>`;
  host.innerHTML = `<div class="wx-people-count" id="wx-people-count">${countLine}</div>
    ${slice.length ? `<div class="wx-npc-grid">${slice.map(npcCardHtml).join('')}</div>` : empty}
    ${pager}`;
  drawPortraits(host);
}

function renderPeople(host, state) {
  const views = getViews(state);
  const p = ui.people;
  if (!PEOPLE_FILTER_IDS.has(p.filter)) p.filter = 'all';
  const factions = peopleFactionOptions(views);
  if (p.faction !== 'all' && p.faction !== '__none__' && !factions.some((f) => f.id === p.faction)) p.faction = 'all';
  const alive = views.filter((v) => v.alive !== false);
  const adults = alive.filter((v) => v.adult).length;
  const minors = alive.filter((v) => !v.adult).length;
  const base = peopleBase(views, p);
  const counts = {};
  for (const f of PEOPLE_FILTERS) counts[f.id] = base.filter((v) => matchesPeopleFilter(v, f.id)).length;
  const followCount = alive.filter((v) => ui.follows.has(String(v.id))).length;
  const hasActive = p.filter !== 'all' || p.faction !== 'all' || !!p.search;
  const stateRule = (state && state.v2 && state.v2.player) || {};
  const ruleLine = stateRule.isEmperor ? '当前已称帝：所有 NPC（含未成年）都有忠诚度' : stateRule.isRuler ? '当前当权：仅与你有权力关系者显示忠诚度' : '当前未当权：所有人都不显示忠诚度';

  const head = viewHead({
    seal: '人',
    eyebrow: '人物志 · 众生相',
    title: '人物志',
    quote: '三百余人，各有来处，各有去处；翻一翻，才知谁可交心，谁可托付。',
    side: `<span class="wx-chip wx-chip--gold">在世 ${alive.length}</span><span class="wx-chip">成年 ${adults}</span><span class="wx-chip">未成年 ${minors}</span><span class="wx-chip">关注 ${followCount}</span>`,
  });

  const rules = `<div class="wx-rule-strip" role="note">
    <span class="wx-rule-seal">规</span>
    <div class="wx-rule-main">
      <p><b>未满 18 岁</b>：没有好感度，不可攻略、不可婚育，只有亲缘/师徒等关系标签；<b>18 岁成年</b>后才开放好感与恋爱。</p>
      <p><b>忠诚度</b>：未当权时没有；当权后仅「与你权力关系者」有；<b>称帝后全体 NPC</b> 都有（含未成年）。高好感 ≠ 高忠诚。${esc(ruleLine)}。</p>
    </div>
  </div>`;

  const factionOpts = [`<option value="all"${p.faction === 'all' ? ' selected' : ''}>全部势力</option>`]
    .concat(factions.map((f) => `<option value="${esc(f.id)}"${p.faction === f.id ? ' selected' : ''}>${esc(f.name)}</option>`))
    .concat([`<option value="__none__"${p.faction === '__none__' ? ' selected' : ''}>无门无派</option>`])
    .join('');

  const chips = PEOPLE_FILTERS.map((f) => `<button type="button" class="wx-filter-chip${p.filter === f.id ? ' is-active' : ''}" data-wx-act="people-filter" data-filter="${f.id}" aria-pressed="${p.filter === f.id}" title="${esc(f.title)}">${esc(f.label)}<span class="wx-filter-count">${counts[f.id]}</span></button>`).join('');

  host.innerHTML = `<div class="wx-view wx-view-people wx-people">${head}${rules}
    <div class="wx-toolbar">
      <label class="wx-search">
        <span class="wx-search-seal" aria-hidden="true">寻</span>
        <input type="search" class="wx-input" data-wx-input="people-search" value="${esc(p.search || '')}" placeholder="搜索姓名 / 身份 / 势力 / 出身 / 性情…" autocomplete="off" spellcheck="false" aria-label="搜索人物">
      </label>
      <label class="wx-select-wrap">
        <span class="wx-select-label">势力</span>
        <select class="wx-select" data-wx-input="people-faction" aria-label="按所属势力筛选">${factionOpts}</select>
      </label>
      ${hasActive ? '<button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="people-reset">重置</button>' : ''}
    </div>
    <div class="wx-chips" role="group" aria-label="人物筛选">${chips}</div>
    <div id="wx-people-results"></div>
  </div>`;
  renderPeopleResults();
}

/* ---------- 人物详情弹窗 ---------- */
function npcDetailHtml(npcId) {
  const state = currentState();
  const view = getNpcView(state, npcId);
  if (!view) {
    return `<div class="wx-modal-card wx-paper wx-npc-sheet">
      <span class="wx-corner-seal">佚</span>
      <p class="wx-eyebrow">人物小传</p>
      <h3 class="wx-modal-title">此人已不在卷中</h3>
      <div class="wx-result-text">卷页翻过，故人已散。或许只能在风闻与旧事里再见其名。</div>
      <div class="wx-modal-actions"><button type="button" class="wx-btn wx-btn--primary" data-wx-act="close">合上小传</button></div>
    </div>`;
  }
  const v = view;
  const player = (state && state.v2 && state.v2.player) || {};
  const actions = engineSafe(() => asList(ui.engine.getNpcActions(state, npcId)), asList(v.actions));
  const follow = ui.follows.has(String(v.id));
  const age = v.age ?? '?';
  const isMinor = !v.adult;
  const gender = GENDER[v.gender] || genderLabel(v.gender) || '';
  const identity = v.identity || v.job || v.title || '布衣';
  const job = v.job && v.job !== identity ? v.job : '';
  const rankTitle = v.rankTitle || v.title || '';
  const factionName = v.factionName || '无门无派';
  const origin = v.origin || v.classLabel || '';
  const loyaltyRule = v.loyaltyRule || 'none';
  const loyaltyRuleLabel = loyaltyRule === 'emperor' ? '天下臣民' : loyaltyRule === 'power' ? '权力关系' : '';
  const hasLoyalty = v.loyalty != null && v.loyalty !== '';
  const isRulerPlayer = !!player.isRuler || !!player.isEmperor;

  const tags = [];
  if (v.isCore) tags.push('<span class="wx-tag wx-tag--gold">核心人物</span>');
  if (v.alive === false) tags.push('<span class="wx-tag wx-tag--ghost">已故</span>');
  if (v.adult) tags.push('<span class="wx-tag wx-tag--jade">成年 · 18+</span>');
  else tags.push('<span class="wx-tag wx-tag--jade">未成年 · 18 岁以下</span>');
  if (v.isEmperor) tags.push('<span class="wx-tag wx-tag--red">帝王</span>');
  else if (v.isRuler) tags.push('<span class="wx-tag wx-tag--red">当权</span>');
  if (v.isHeir) tags.push('<span class="wx-tag wx-tag--red">储君 / 传人</span>');
  if (v.isCloseKin) tags.push('<span class="wx-tag wx-tag--ghost">直系血亲</span>');
  if (v.powerRelation) tags.push('<span class="wx-tag wx-tag--gold">权力关系</span>');
  if (v.isPregnant) tags.push(`<span class="wx-tag wx-tag--rose">有孕${v.dueMonth != null ? ` · 第 ${esc(String(num(v.dueMonth, 0) + 1))} 月生产` : ''}</span>`);
  const romance = ROMANCE_LABEL[v.romanceStatus] || '';
  if (romance) tags.push(`<span class="wx-tag wx-tag--rose">${esc(romance)}</span>`);
  if (v.relationLabel && String(v.relationLabel).trim() && String(v.relationLabel) !== '无' && String(v.relationLabel) !== romance) {
    tags.push(`<span class="wx-tag wx-tag--gold">${esc(v.relationLabel)}</span>`);
  }

  const traits = asList(v.traits).map((t) => (typeof t === 'string' ? { name: t, kind: '' } : t || {})).filter((t) => t.name);
  const traitsHtml = traits.length
    ? traits.map((t) => `<span class="wx-chip wx-chip--ink${t.kind === 'flaw' ? ' wx-chip--red' : ''}">${esc(t.name)}${t.desc ? `<small>：${esc(t.desc)}</small>` : ''}</span>`).join('')
    : '<span class="wx-muted">性情未载</span>';

  // 好感 / 恋爱数值
  let loveBlock = '';
  if (isMinor) {
    loveBlock = `<div class="wx-detail-note wx-detail-note--rule"><span class="wx-tag wx-tag--jade">未成年</span>未满 18 岁：<b>没有好感度</b>，不可攻略、不可婚配、不可生育；只有亲缘 / 师徒等关系标签。</div>`;
  } else {
    const aff = v.affection;
    const affVal = aff == null ? 0 : num(aff, 0);
    const affStr = aff == null ? '—' : String(affVal);
    const emp = [];
    if (v.jealousy != null) emp.push(['嫉妒', v.jealousy, 'cinnabar']);
    if (v.possessiveness != null) emp.push(['占有欲', v.possessiveness, 'cinnabar']);
    if (v.security != null) emp.push(['安全感', v.security, 'jade']);
    if (v.trust != null) emp.push(['信任', v.trust, 'gold']);
    loveBlock = `<div class="wx-detail-love">
      <div class="wx-love-main">
        <span class="wx-detail-label">好感度${v.affectionTier ? ` · ${esc(v.affectionTier)}` : ''}</span>
        <div class="wx-love-bar">${meter(affVal, 100, 'rose')}<b>${esc(affStr)}</b><small>/ 100</small></div>
        ${aff == null ? '<p class="wx-inline-note">数据暂缺，稍后再看。</p>' : ''}
      </div>
      ${emp.length ? `<div class="wx-love-sub">${emp.map(([label, val, tone]) => `<div class="wx-substat"><span>${esc(label)}</span>${meter(val, 100, tone)}<b>${esc(String(val))}</b></div>`).join('')}</div>` : ''}
      ${v.isCloseKin ? `<p class="wx-inline-note wx-inline-note--warn">直系血亲：不可攻略、不可婚配。</p>` : v.canRomance === false ? '<p class="wx-inline-note wx-inline-note--warn">此人目前不可攻略。</p>' : ''}
    </div>`;
  }

  // 忠诚
  let loyaltyBlock = '';
  if (hasLoyalty) {
    const lv = num(v.loyalty, 0);
    const tone = lv >= 70 ? 'jade' : lv < 40 ? 'cinnabar' : 'gold';
    loyaltyBlock = `<div class="wx-detail-loyalty">
      <div class="wx-love-main">
        <span class="wx-detail-label">忠诚度 · ${esc(loyaltyRuleLabel || '权力关系')}</span>
        <div class="wx-love-bar">${meter(lv, 100, tone)}<b>${esc(String(lv))}</b><small>/ 100</small></div>
        <p class="wx-loyalty-why">${loyaltyRule === 'emperor' ? '称帝之后，天下臣民皆有忠诚；未成年臣民同样计入。' : '因与你有权力关系，故计忠诚。'}</p>
      </div>
      ${lv < 40 ? '<div class="wx-detail-note wx-detail-note--danger"><span class="wx-tag wx-tag--red">危险</span>忠诚偏低：若其位高权重，弹劾、逼宫、反水都可能由此而起。多施恩、少冷落。</div>' : ''}
      ${isRulerPlayer && v.powerRelation ? '<div class="wx-detail-note wx-detail-note--favor"><span class="wx-tag wx-tag--gold">偏心提示</span>提拔、赏赐、冷落都会改变其忠诚与嫉妒；偏心他人也可能招来怨怼。</div>' : ''}
    </div>`;
  } else {
    let why = '';
    if (isMinor) why = '未满 18 岁且无权力关系：没有忠诚度（若称帝或成为其权力关系人，则会有）。';
    else if (player.isEmperor) why = '称帝后应人人有忠诚；此条数据暂缺。';
    else if (player.isRuler) why = '你虽当权，但此人与你并无权力关系，故不显示忠诚度。';
    else why = '尚未当权：不计算忠诚度，只有好感与关系标签。';
    loyaltyBlock = `<div class="wx-detail-note wx-detail-note--rule"><span class="wx-tag wx-tag--ghost">无忠诚</span>${esc(why)}</div>`;
  }

  // 关系
  const relRows = [];
  if (Array.isArray(v.relationsSummary)) {
    for (const r of v.relationsSummary) {
      if (!r) continue;
      const names = asList(r.names).map(entryText).filter(Boolean);
      if (names.length) relRows.push([r.label || '关系', names]);
    }
  }
  if (Array.isArray(v.childrenNames) && v.childrenNames.length && !relRows.some(([l]) => /子女|孩子|子嗣/.test(l))) {
    relRows.push(['子女', v.childrenNames.map(entryText)]);
  }
  const relatedChips = (v.isPartner ? '<span class="wx-chip wx-chip--ink">伴侣</span>' : '')
    + (v.isLover ? '<span class="wx-chip wx-chip--ink">情人</span>' : '')
    + (v.isAmbiguous ? '<span class="wx-chip wx-chip--ink">暧昧</span>' : '')
    + (v.isHeir ? '<span class="wx-chip wx-chip--ink">已立储 / 传人</span>' : '')
    + (v.powerRelation ? '<span class="wx-chip wx-chip--ink">权力关系</span>' : '');
  const relHtml = relRows.length || relatedChips
    ? `${relatedChips ? `<div class="wx-rel-chips">${relatedChips}</div>` : ''}
       ${relRows.length ? `<dl class="wx-rel-list">${relRows.map(([label, names]) => `<div class="wx-rel-row"><dt>${esc(label)}</dt><dd>${names.map((n) => `<span class="wx-chip wx-chip--ink">${esc(n)}</span>`).join('')}</dd></div>`).join('')}</dl>` : ''}`
    : '<span class="wx-muted">卷中未载其亲缘与师承。</span>';

  // 秘密
  const secret = v.secret || {};
  const secretText = secret.text || secret.desc || secret.name || '';
  const secretKnown = secret.known != null ? !!secret.known : !!v.secretKnown;
  const secretHtml = secretText
    ? secretKnown
      ? `<div class="wx-secret is-known"><span class="wx-secret-stamp">已知</span><div><b>${esc(secret.name || '隐情')}</b><p>${esc(secret.text || secret.desc || '')}</p></div></div>`
      : `<div class="wx-secret"><span class="wx-secret-stamp wx-secret-stamp--muted">未解</span><div><b>${esc(secret.name || '隐情')}</b><p>此人身后似有隐情，尚未探知。多交谈、查证风闻，或可从旁人口中拼出真相。</p></div></div>`
    : '<span class="wx-muted">此人似乎并无不可告人的秘密。</span>';

  // 动作
  const actsHtml = actions.length
    ? actions.map((a) => {
        const available = a.available !== false;
        const reason = a.reason || '';
        const glyph = NPC_ACTION_SEAL[a.id] || String(a.name || a.id || '行').slice(0, 1);
        const cost = actionCostText(a);
        return `<div class="wx-act-wrap">
          <button type="button" class="wx-act-btn${available ? '' : ' is-locked'}" data-wx-act="npc-action" data-id="${esc(String(v.id))}" data-action="${esc(String(a.id))}" data-wx-npc-action="${esc(String(a.id))}" data-wx-npc-id="${esc(String(v.id))}" ${available ? '' : 'disabled aria-disabled="true"'} title="${esc(available ? a.name || '' : reason || '眼下不可行')}">
            <span class="wx-act-btn-seal">${esc(glyph)}</span>
            <span class="wx-act-btn-main"><b>${esc(a.name || a.id)}</b>${cost ? `<small>${esc(cost)}</small>` : ''}</span>
          </button>
          ${!available && reason ? `<span class="wx-act-reason">${esc(reason)}</span>` : ''}
        </div>`;
      }).join('')
    : '<span class="wx-muted">眼下没有可对其做的事。</span>';

  const bioHtml = v.bio ? `<p class="wx-npc-bio">${esc(v.bio)}</p>` : '';
  const followBtn = `<button type="button" class="wx-btn wx-btn--ghost-ink wx-btn--sm wx-follow-btn${follow ? ' is-on' : ''}" data-wx-act="follow" data-id="${esc(String(v.id))}" aria-pressed="${follow}">${follow ? '★ 已关注' : '☆ 关注此人'}</button>`;

  return `<div class="wx-modal-card wx-paper wx-npc-sheet">
    <button type="button" class="wx-sheet-close" data-wx-act="close" data-wx-modal-close aria-label="合上小传">✕</button>
    <span class="wx-corner-seal">传</span>
    <p class="wx-eyebrow">人物小传 · ${v.alive === false ? '故人' : '在世'}</p>
    <div class="wx-npc-hero">
      ${avatarHtml(v, 'lg')}
      <div class="wx-npc-hero-main">
        <h3 class="wx-npc-hero-name">${esc(v.name || '无名')}<span class="wx-npc-hero-age">${esc(String(age))} 岁${gender ? ` · ${esc(gender)}` : ''}</span></h3>
        <div class="wx-npc-hero-tags">${tags.join('')}</div>
        <p class="wx-npc-hero-line">${esc(identity)}${job ? ` · ${esc(job)}` : ''}${rankTitle && rankTitle !== identity ? ` · ${esc(rankTitle)}` : ''} · ${esc(factionName)}</p>
        <div class="wx-npc-follow-row">${followBtn}</div>
      </div>
    </div>
    ${bioHtml}
    <div class="wx-detail-grid">
      <div class="wx-detail-col">
        <section class="wx-detail-sec">
          <h4 class="wx-detail-title">来历</h4>
          <dl class="wx-kv">
            <div><dt>身份</dt><dd>${esc(identity)}${job ? ` / ${esc(job)}` : ''}</dd></div>
            ${rankTitle && rankTitle !== identity ? `<div><dt>职衔</dt><dd>${esc(rankTitle)}</dd></div>` : ''}
            <div><dt>势力</dt><dd>${esc(factionName)}</dd></div>
            <div><dt>出身</dt><dd>${esc(origin || '未载')}</dd></div>
            <div><dt>年岁</dt><dd>${esc(String(age))} 岁 · ${isMinor ? '未成年（小孩模型）' : '成年（大人模型）'}</dd></div>
            ${v.isPregnant ? `<div><dt>身孕</dt><dd>有孕在身${v.dueMonth != null ? `，约第 ${esc(String(num(v.dueMonth, 0) + 1))} 月生产` : ''}</dd></div>` : ''}
          </dl>
        </section>
        <section class="wx-detail-sec">
          <h4 class="wx-detail-title">性情</h4>
          <div class="wx-traits">${traitsHtml}</div>
        </section>
        <section class="wx-detail-sec">
          <h4 class="wx-detail-title">秘密</h4>
          ${secretHtml}
        </section>
      </div>
      <div class="wx-detail-col">
        <section class="wx-detail-sec">
          <h4 class="wx-detail-title">情分</h4>
          ${loveBlock}
          ${loyaltyBlock}
        </section>
        <section class="wx-detail-sec">
          <h4 class="wx-detail-title">关系</h4>
          ${relHtml}
        </section>
      </div>
    </div>
    <section class="wx-detail-sec wx-detail-actions">
      <h4 class="wx-detail-title">相与 <span class="wx-detail-title-note">${isMinor ? '未成年：仅可交谈、赠礼、收徒、提拔等非恋爱互动' : '成年可攻略；动作不可用时会说明缘由'}</span></h4>
      <div class="wx-act-grid">${actsHtml}</div>
    </section>
    <div class="wx-modal-actions">
      <button type="button" class="wx-btn wx-btn--ghost-ink" data-wx-act="close" data-wx-modal-close>合上小传</button>
    </div>
  </div>`;
}

function openNpcDetail(id) {
  if (!ui.engine || id == null) return;
  const npcId = String(id);
  pushModal({
    kind: 'npc',
    label: '人物小传',
    dismissible: true,
    npcId,
    html: npcDetailHtml(npcId),
    onAction: (act, el) => {
      if (act === 'npc-action') {
        const actionId = el.dataset.action || el.dataset.wxNpcAction;
        if (actionId) doNpcAction(npcId, actionId);
      } else if (act === 'follow') {
        toggleFollow(npcId);
      }
    },
  });
}

async function doNpcAction(npcId, actionId) {
  if (ui.flowActive || !ui.engine) return;
  const state = currentState();
  const res = await engineCall(() => ui.engine.interactNpc(state, npcId, actionId, {}), '此事未成');
  if (!res) return;
  if (res.ok === false) {
    toast(res.reason || '此事未成', 'warn');
    return;
  }
  beginFlow(res);
}

/* ============================================================
   风闻录
   ============================================================ */
const GOSSIP_FILTERS = [
  { id: 'all', label: '全部', title: '全部风闻' },
  { id: 'open', label: '未解', title: '真伪未明、尚未查证或压下' },
  { id: 'solved', label: '已解', title: '已查证真伪，或已被压下 / 有了结果' },
  { id: 'verify', label: '可查证', title: '尚未查证、可花精力与银两查明真伪' },
];

function gossipMatches(g, filter) {
  if (!g) return false;
  if (filter === 'open') return !g.knownTruth && !g.resolved;
  if (filter === 'solved') return !!(g.knownTruth || g.resolved);
  if (filter === 'verify') {
    if (g.knownTruth || g.resolved) return false;
    return asList(g.actions).some((a) => a && a.id === 'verify');
  }
  return true;
}

function monthLabelOf(month, fallback) {
  if (fallback) return fallback;
  if (typeof month === 'number' && Number.isFinite(month)) return `长卷第 ${month + 1} 月`;
  if (typeof month === 'string' && month.trim()) return month;
  return '长卷';
}

function heatWord(heat) {
  const h = num(heat, 0);
  if (h >= 80) return '沸腾';
  if (h >= 60) return '烫手';
  if (h >= 40) return '温热';
  if (h >= 20) return '微温';
  return '冷清';
}

function gossipCardHtml(g, state) {
  const actions = asList(g.actions);
  const aboutNames = asList(g.aboutNames).map(entryText).filter(Boolean);
  const known = !!g.knownTruth;
  const truth = g.truth;
  let stamp;
  if (known) {
    const tone = truth === 'true' ? 'true' : truth === 'false' ? 'false' : 'half';
    stamp = `<span class="wx-stamp wx-stamp--${tone}" title="查证结果">${esc(TRUTH_LABEL[truth] || '已查证')}</span>`;
  } else if (g.resolved) {
    stamp = '<span class="wx-stamp wx-stamp--muted" title="此事已被压下或已有结果">已解</span>';
  } else {
    stamp = '<span class="wx-stamp wx-stamp--unknown" title="真伪未明，可花精力查证">真伪未明</span>';
  }
  const resultText = g.resultText || '';
  const heat = num(g.heat, 0);
  const actHtml = actions.length
    ? actions.map((a) => {
        const available = a.available !== false;
        const reason = a.reason || '';
        const glyph = GOSSIP_ACTION_SEAL[a.id] || String(a.name || a.id || '行').slice(0, 1);
        const cost = actionCostText(a);
        return `<div class="wx-gossip-act">
          <button type="button" class="wx-gossip-btn${available ? '' : ' is-locked'}" data-wx-act="gossip-action" data-gossip="${esc(String(g.id))}" data-action="${esc(String(a.id))}" data-wx-gossip-id="${esc(String(g.id))}" data-wx-gossip-action="${esc(String(a.id))}" ${available ? '' : 'disabled aria-disabled="true"'} title="${esc(available ? a.name || '' : reason || '眼下不可行')}">
            <span class="wx-gossip-btn-seal">${esc(glyph)}</span><span class="wx-gossip-btn-main"><b>${esc(a.name || a.id)}</b>${cost ? `<small>${esc(cost)}</small>` : '<small>免费</small>'}</span>
          </button>
          ${!available && reason ? `<span class="wx-act-reason">${esc(reason)}</span>` : ''}
        </div>`;
      }).join('')
    : '<span class="wx-muted">此瓜已无下文。</span>';
  const monthText = monthLabelOf(g.month, g.monthLabel);
  return `<article class="wx-gossip-card wx-paper${known || g.resolved ? ' is-settled' : ''}" data-wx-gossip-id="${esc(String(g.id))}">
    <span class="wx-gossip-corner" aria-hidden="true">闻</span>
    <div class="wx-gossip-top">
      <span class="wx-gossip-cat">${esc(g.category || '风闻')}</span>
      <span class="wx-gossip-month">${esc(monthText)}</span>
    </div>
    <div class="wx-gossip-title-row">
      <h3 class="wx-gossip-title">${esc(g.title || '无题风闻')}</h3>
      ${stamp}
    </div>
    <p class="wx-gossip-text">${esc(g.text || '')}</p>
    <div class="wx-gossip-meta">
      ${aboutNames.length ? `<div class="wx-gossip-about"><span class="wx-meta-label">相关人物</span>${aboutNames.map((n) => `<span class="wx-chip wx-chip--ink">${esc(n)}</span>`).join('')}</div>` : ''}
      <div class="wx-gossip-heat"><span class="wx-meta-label">热度</span>${meter(heat, 100, 'cinnabar')}<b>${esc(String(heat))}</b><span class="wx-heat-word">${esc(heatWord(heat))}</span></div>
    </div>
    ${resultText ? `<div class="wx-gossip-result"><span class="wx-gossip-result-label">${known ? '查证所得' : '后话'}</span><p>${esc(resultText)}</p></div>` : ''}
    ${known ? `<p class="wx-gossip-truth-note">真伪已明：${esc(TRUTH_LABEL[truth] || '已查证')}${truth === 'false' ? '——传言多有夸大，莫全信。' : truth === 'half' ? '——半真半假，细处另有隐情。' : '——空穴来风，未必无因。'}</p>` : ''}
    <div class="wx-gossip-actions">${actHtml}</div>
  </article>`;
}

function renderGossip(host, state) {
  const list = engineSafe(() => asList(ui.engine.getGossipList(state)), []);
  const sorted = [...list].sort((a, b) => {
    const ma = num(a.month, 0);
    const mb = num(b.month, 0);
    return mb - ma; // 引擎已按最新在前；同月保持引擎顺序
  });
  const gf = ui.gossip;
  if (!GOSSIP_FILTERS.some((f) => f.id === gf.filter)) gf.filter = 'all';
  const filtered = sorted.filter((g) => gossipMatches(g, gf.filter));
  const pages = Math.max(1, Math.ceil(filtered.length / GOSSIP_PAGE_SIZE));
  gf.page = clamp(num(gf.page, 0), 0, pages - 1);
  const slice = filtered.slice(gf.page * GOSSIP_PAGE_SIZE, gf.page * GOSSIP_PAGE_SIZE + GOSSIP_PAGE_SIZE);
  const openCount = sorted.filter((g) => !g.knownTruth && !g.resolved).length;
  const solvedCount = sorted.length - openCount;
  const verifyCount = sorted.filter((g) => gossipMatches(g, 'verify')).length;
  const counts = {
    all: sorted.length,
    open: openCount,
    solved: solvedCount,
    verify: verifyCount,
  };
  const head = viewHead({
    seal: '闻',
    eyebrow: '风闻录 · 茶余饭后',
    title: '风闻录',
    quote: '茶肆里的话，三分真，七分看人说；围观不要钱，查证要本事，压下要银子，添火要胆量。',
    side: `<span class="wx-chip wx-chip--gold">未解 ${openCount}</span><span class="wx-chip">已解 ${solvedCount}</span><span class="wx-chip">可查证 ${verifyCount}</span>`,
  });
  const chips = GOSSIP_FILTERS.map((f) => `<button type="button" class="wx-filter-chip${gf.filter === f.id ? ' is-active' : ''}" data-wx-act="gossip-filter" data-filter="${f.id}" aria-pressed="${gf.filter === f.id}" title="${esc(f.title)}">${esc(f.label)}<span class="wx-filter-count">${counts[f.id]}</span></button>`).join('');
  const pager = pages > 1
    ? `<nav class="wx-pager" aria-label="风闻分页">
        <button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="gossip-page" data-page="${gf.page - 1}" ${gf.page <= 0 ? 'disabled' : ''}>上一页</button>
        <span class="wx-pager-info">第 <b>${gf.page + 1}</b> / ${pages} 页</span>
        <button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="gossip-page" data-page="${gf.page + 1}" ${gf.page >= pages - 1 ? 'disabled' : ''}>下一页</button>
      </nav>`
    : '';
  const empty = `<div class="wx-empty wx-empty--dark">
      <p>${gf.filter === 'verify' ? '眼下没有可查证的风闻；等下一桩瓜熟，或先处理未解之事。' : gf.filter === 'open' ? '未解的风闻已清，茶肆暂时风平浪静。' : gf.filter === 'solved' ? '还没有查证或压下的风闻。' : '茶肆里还没有风闻。'}</p>
      ${gf.filter !== 'all' ? '<button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="gossip-filter" data-filter="all">看全部风闻</button>' : ''}
    </div>`;
  host.innerHTML = `<div class="wx-view wx-view-gossip wx-gossip">${head}
    <div class="wx-rule-strip wx-rule-strip--gossip" role="note">
      <span class="wx-rule-seal">瓜</span>
      <div class="wx-rule-main">
        <p><b>围观</b>不耗精力，图个乐子、添点心情；<b>查证</b>耗精力与银两，辨明真伪、或得把柄；<b>压下</b>要破费，把热度压下去；<b>添火</b>耗精力，把流言烧旺——小心烧到自己。</p>
        <p>风闻由真实关系与事件生出，<b>真有真的来由，假有假的出处</b>；查证之后才会盖棺定论，真伪未明时别急着站队。</p>
      </div>
    </div>
    <div class="wx-gossip-bar">
      <div class="wx-chips" role="group" aria-label="风闻筛选">${chips}</div>
      <span class="wx-sec-note">共 ${sorted.length} 条 · 每页 ${GOSSIP_PAGE_SIZE} 条</span>
    </div>
    ${slice.length ? `<div class="wx-gossip-grid">${slice.map((g) => gossipCardHtml(g, state)).join('')}</div>` : empty}
    ${pager}
  </div>`;
}

async function doGossipAction(gossipId, actionId) {
  if (ui.flowActive || !ui.engine) return;
  const state = currentState();
  const res = await engineCall(() => ui.engine.gossipAction(state, gossipId, actionId), '这桩风闻未能了结');
  if (!res) return;
  if (res.ok === false) {
    toast(res.reason || '这桩风闻未能了结', 'warn');
    return;
  }
  beginFlow(res);
}

/* ============================================================
   家业
   ============================================================ */
function normEnding(e) {
  if (typeof e === 'string') return { title: e, unlocked: false, conditionText: '', sub: '', desc: '', grade: '' };
  if (!e || typeof e !== 'object') return { title: String(e ?? '未名结局'), unlocked: false, conditionText: '', sub: '', desc: '', grade: '' };
  return {
    title: e.title || e.name || e.id || '未名结局',
    sub: e.sub || e.subtitle || e.subName || '',
    desc: e.text || e.desc || e.description || '',
    conditionText: e.conditionText || e.condition || e.hint || e.how || '',
    grade: e.grade || '',
    unlocked: !!(e.unlocked ?? e.achieved ?? e.earned ?? e.seen ?? e.owned ?? e.done ?? false),
  };
}

function factionCardHtml(f, state) {
  const player = (state && state.v2 && state.v2.player) || {};
  const isMember = !!f.playerIsMember;
  const leader = f.leaderName || '';
  const name = f.name || '无名势力';
  const type = f.type || '势力';
  const desc = f.desc || '';
  const canJoin = f.canJoin !== false;
  const canSeek = !!f.canSeekLead;
  const joinReason = f.canJoinReason || '';
  const seekReason = f.canSeekLeadReason || '';
  const isPlayerRuler = !!(f.leaderId != null && player.isRuler && String(f.leaderId) === String(player.factionId || f.id));
  const REQ_LABELS = { silver: '银两', fame: '名望', martial: '武学', chivalry: '侠义', influence: '影响力', leadership: '领导力' };
  const fmtReq = (req) => Object.entries(req || {}).map(([k, v]) => `${REQ_LABELS[k] || k} ≥ ${v}`).join(' · ');
  const joinReqText = fmtReq(f.joinReq);
  const seekReqText = fmtReq(f.seekReq);
  const joinBtn = `<button type="button" class="wx-btn wx-btn--ink-primary wx-btn--sm" data-wx-act="join-faction" data-faction="${esc(String(f.id))}" data-wx-power-action="join" data-wx-faction-id="${esc(String(f.id))}" ${canJoin ? '' : 'disabled title="' + esc(joinReason || '眼下不可加入') + '"'}>${isMember ? '已入势力' : '加入势力'}</button>`;
  const seekBtn = `<button type="button" class="wx-btn wx-btn--ink-ghost wx-btn--sm" data-wx-act="seek-lead" data-faction="${esc(String(f.id))}" data-wx-power-action="seekLead" data-wx-faction-id="${esc(String(f.id))}" ${canSeek ? '' : 'disabled title="' + esc(seekReason || '条件未足') + '"'}>接掌门户</button>`;
  return `<article class="wx-paper wx-faction-card" data-wx-faction-id="${esc(String(f.id))}">
    <div class="wx-faction-head">
      ${seal(String(name).slice(0, 1) || '势', 'wx-seal--sm')}
      <div class="wx-faction-title"><h4>${esc(name)}</h4><p class="wx-faction-type">${esc(type)}${isMember && f.playerRankTitle ? ` · 你的身份：${esc(f.playerRankTitle)}` : ''}</p></div>
      ${isMember ? '<span class="wx-tag wx-tag--red">已入</span>' : ''}
    </div>
    ${desc ? `<p class="wx-faction-desc">${esc(desc)}</p>` : ''}
    <div class="wx-faction-meta"><span class="wx-meta-label">领袖</span><span>${esc(leader || '虚位以待')}</span>${f.playerRankTitle && !isMember ? `<span class="wx-dot">·</span><span>${esc(f.playerRankTitle)}</span>` : ''}</div>
    ${(joinReqText || seekReqText) ? `<div class="wx-faction-reqs">${joinReqText ? `<span><b>入门</b>${esc(joinReqText)}</span>` : ''}${seekReqText ? `<span><b>接掌</b>${esc(seekReqText)}</span>` : ''}</div>` : ''}
    <div class="wx-faction-actions">
      ${joinBtn}${seekBtn}
    </div>
    ${(!canJoin && joinReason && !isMember) || (!canSeek && seekReason) ? `<div class="wx-faction-reasons">
      ${!canJoin && joinReason && !isMember ? `<p class="wx-act-reason"><i>加入</i>${esc(joinReason)}</p>` : ''}
      ${!canSeek && seekReason ? `<p class="wx-act-reason"><i>接掌</i>${esc(seekReason)}</p>` : ''}
    </div>` : ''}
  </article>`;
}

function heirCardHtml(h, state, viewById) {
  const v = viewById.get(String(h.id));
  const name = h.name || (v && v.name) || '无名';
  const age = h.age ?? (v && v.age) ?? '?';
  const adult = h.adult != null ? !!h.adult : !!(v && v.adult);
  const relation = h.relation || '继承人';
  const eligible = h.eligible !== false;
  const reason = h.reason || '';
  const designated = !!h.isDesignated;
  const avatar = v ? avatarHtml(v, 'sm') : '';
  return `<article class="wx-heir">
    ${avatar}
    <div class="wx-heir-main">
      <div class="wx-heir-top"><b>${esc(name)}</b>${designated ? '<span class="wx-tag wx-tag--red">已立储</span>' : ''}<span class="wx-tag ${adult ? 'wx-tag--jade' : 'wx-tag--gold'}">${esc(String(age))} 岁 · ${adult ? '成年' : '未成年'}</span></div>
      <p class="wx-heir-sub">${esc(relation)}${eligible ? '' : ` · ${esc(reason || '尚不可立')}`}</p>
      <p class="wx-heir-stats"><span>武 <b>${esc(String(h.might ?? '—'))}</b></span><span>才 <b>${esc(String(h.wit ?? '—'))}</b></span><span>魅 <b>${esc(String(h.charm ?? '—'))}</b></span>${!adult ? '<span class="wx-heir-note">未满 18 继位需摄政</span>' : ''}</p>
    </div>
    <div class="wx-heir-acts">
      <button type="button" class="wx-btn wx-btn--ink-ghost wx-btn--xs" data-wx-act="open-npc" data-id="${esc(String(h.id))}" data-wx-npc-id="${esc(String(h.id))}">查看</button>
      ${designated ? '' : `<button type="button" class="wx-btn wx-btn--ink-primary wx-btn--xs" data-wx-act="designate-heir" data-id="${esc(String(h.id))}" data-wx-power-action="designateHeir" data-wx-npc-id="${esc(String(h.id))}" ${eligible ? '' : `disabled title="${esc(reason || '尚不可立')}"`}>立储</button>`}
    </div>
  </article>`;
}

function renderPower(host, state) {
  const v2 = state && state.v2;
  if (!v2) {
    host.innerHTML = `<div class="wx-view wx-view-power"><div class="wx-empty wx-panel">长卷尚未开启，家业未立。</div></div>`;
    return;
  }
  const profile = state.profile || {};
  const player = v2.player || {};
  const overview = getOverview(state);
  const po = (overview && overview.player) || {};
  const views = getViews(state);
  const viewById = new Map(views.map((v) => [String(v.id), v]));
  const factions = asList(overview && overview.factions);
  const canAscend = (overview && overview.canAscend) || { ok: false, reason: '', paths: [] };
  const paths = asList(canAscend.paths);
  const heirs = asList(overview && overview.heirs);
  const canAbdicate = !!(overview && overview.canAbdicate);
  const abdicateReason = (overview && overview.abdicateReason) || '';
  const endings = asList(overview && overview.endings).map(normEnding);
  const unlockedEndings = endings.filter((e) => e.unlocked).length;

  const isEmperor = !!(po.isEmperor ?? player.isEmperor);
  const isRuler = !!(po.isRuler ?? player.isRuler);
  const rule = po.loyaltyRule || (isEmperor ? 'emperor' : isRuler ? 'power' : 'none');
  const avg = po.loyaltyAverage;
  const dangerous = asList(po.dangerous);
  const generation = num(po.generation ?? player.generation, 1);
  const influence = num(po.influence ?? player.influence, 0);
  const leadership = num(po.leadership ?? player.leadership, 0);
  const name = profile.name || state.name || '无名侠客';
  const age = v2.age ?? profile.age ?? '?';
  const gender = GENDER[profile.gender] || genderLabel(profile.gender) || '';
  const originName = profile.originName || '';
  const factionName = po.factionName || player.factionName || '';
  const title = isEmperor ? po.emperorTitle || player.emperorTitle || '帝王' : isRuler ? po.rulerTitle || player.rulerTitle || '当权者' : player.rankTitle || '闲散侠客';
  const factionDisplay = factionName ? ` · ${esc(factionName)}${player.rankTitle && player.rankTitle !== title ? ` · ${esc(player.rankTitle)}` : ''}` : '';
  const heirName = po.heirName || player.heirName || '';
  const isRegent = !!(po.isRegent ?? player.isRegent);
  const regentName = po.regentName || (isRegent && player.regentId != null ? findNpcName(state, player.regentId) : '');
  const ruleTitle = rule === 'emperor' ? '称帝 · 天下臣民皆有忠诚' : rule === 'power' ? '当权 · 权力关系者方有忠诚' : '未当权 · 不计算忠诚度';
  const ruleDesc = rule === 'emperor'
    ? '你已登大宝：全体 NPC 都有忠诚度，包括未成年人（小臣民、小皇子、小弟子）；但未成年仍没有好感度、不可攻略。'
    : rule === 'power'
      ? '你已当权：同势力成员、弟子、下属、门生、家臣、属官等「与你有权力关系」的人有忠诚度；其余人只有好感与关系标签。'
      : '你尚未当权：所有人只有好感度与亲缘/师徒/旧怨等关系标签，不显示也不计算忠诚度。失势后旧部忠诚会冻结为旧部/旧怨。';

  const head = viewHead({
    seal: '业',
    eyebrow: '家业 · 权势与传承',
    title: '家业',
    quote: '一个人走江湖，是侠客；一群人跟着你走，便是家业。',
    side: `<span class="wx-chip wx-chip--gold">第 ${generation} 代</span><span class="wx-chip">${isEmperor ? '称帝' : isRuler ? '当权' : '未当权'}</span>`,
  });

  const hero = `<section class="wx-power-hero wx-panel" aria-label="家业概况">
    <div class="wx-power-id">
      <p class="wx-eyebrow"><span class="wx-seal wx-seal--sm">业</span>当家人 · 第 ${generation} 代</p>
      <div class="wx-power-name"><h3>${esc(name)}</h3><span class="wx-chip ${isEmperor || isRuler ? 'wx-chip--red' : 'wx-chip--gold'}">${esc(title)}</span><span class="wx-chip">${esc([gender, age !== '?' ? `${age} 岁` : ''].filter(Boolean).join(' · ') || '侠客')}</span>${isRegent ? `<span class="wx-chip wx-chip--red">摄政${regentName ? ` · ${esc(regentName)}` : ''}</span>` : ''}</div>
      <p class="wx-power-sub">${originName ? `${esc(originName)}出身` : '江湖出身'}${factionDisplay}${isEmperor ? ' · 已登大宝' : isRuler ? ' · 执掌一方' : ' · 尚在江湖'}</p>
      <div class="wx-power-stats">
        <div class="wx-pstat"><span>影响力</span><b>${esc(String(influence))}</b>${meter(influence, 100, 'gold')}</div>
        <div class="wx-pstat"><span>领导力</span><b>${esc(String(leadership))}</b>${meter(leadership, 100, 'jade')}</div>
        <div class="wx-pstat"><span>银两</span><b>${esc(String(state.silver ?? 0))}</b></div>
        <div class="wx-pstat"><span>名望</span><b>${esc(String(state.fame ?? 0))}</b></div>
      </div>
      <p class="wx-power-foot">${heirName ? `已立储：<b>${esc(heirName)}</b>` : '尚未立储'}${isRegent ? ` · 摄政中${regentName ? `（${esc(regentName)}）` : ''}，幼主成年后归政` : ''}</p>
    </div>
    <div class="wx-loyalty-card">
      <p class="wx-eyebrow">忠诚规则</p>
      <h4>${esc(ruleTitle)}</h4>
      <p class="wx-loyalty-desc">${esc(ruleDesc)}</p>
      ${avg != null ? `<div class="wx-loyalty-avg"><span>平均忠诚</span>${meter(avg, 100, 'gold')}<b>${esc(String(avg))}</b></div>` : ''}
      <div class="wx-danger">
        <span class="wx-meta-label">危险人物</span>
        ${dangerous.length
          ? `<div class="wx-danger-list">${dangerous.map((d) => `<button type="button" class="wx-danger-chip" data-wx-act="open-npc" data-id="${esc(String(d.id))}" title="查看 ${esc(d.name || '')} · 忠诚 ${esc(String(d.loyalty ?? '—'))}"><span>${esc(d.name || '无名')}</span><b>${esc(String(d.loyalty ?? '—'))}</b></button>`).join('')}</div>`
          : `<span class="wx-danger-none">${rule === 'none' ? '尚未当权，无忠诚可言' : '暂无明显低忠诚的危险人物'}</span>`}
      </div>
      <p class="wx-loyalty-note">高好感 ≠ 高忠诚；低忠诚且位高权重者，最易生变。失势、退位、被废后，忠诚规则将重算。</p>
    </div>
  </section>`;

  const favorNote = `<p class="wx-favor-note"><span class="wx-favor-seal">偏</span><span><b>当权者偏心提示</b>：在「人物志」里提拔、收徒、立储，或在风闻里压下丑闻、添火造势，都会改变忠诚与旁人的嫉妒；偏心太甚，弹劾、逼宫、众叛亲离都可能找上门。冷落功臣同样记仇。</span></p>`;

  const factionsSection = `<section class="wx-power-sec" aria-label="势力">
    <div class="wx-sec-head"><h3>势力</h3><span class="wx-sec-note">加入可得门路；每月在「起居」用<b>理政理事</b>提升影响力/领导力，条件足够后接掌门户；同势力成员将对你生出忠诚</span></div>
    ${factions.length ? `<div class="wx-faction-grid">${factions.map((f) => factionCardHtml(f, state)).join('')}</div>` : '<div class="wx-empty wx-empty--dark">江湖上尚无成形的势力。</div>'}
  </section>`;

  const ascendSection = `<section class="wx-paper wx-ascend" aria-label="称帝">
    <p class="wx-eyebrow">${canAscend.ok ? '帝业 · 时机已至' : '帝业 · 尚缺东风'}</p>
    <h3 class="wx-card-title">称帝</h3>
    <p class="wx-card-lede">${canAscend.ok ? '万事俱备，只待你登高一呼。称帝不是结局：登基后天下臣民皆有忠诚，也会翻车、被废、亡国。' : '称帝不是终点：登基后全 NPC 纳入忠诚，也会翻车、被废、亡国。先攒够影响力、领导力与人望。'}</p>
    ${!canAscend.ok && canAscend.reason ? `<p class="wx-inline-note wx-inline-note--warn">${esc(canAscend.reason)}</p>` : ''}
    ${paths.length
      ? `<div class="wx-path-list">${paths.map((path) => {
          const ok = !!(path.ok && canAscend.ok);
          return `<div class="wx-path${ok ? '' : ' is-locked'}">
            <div class="wx-path-main">
              <b>${esc(path.name || path.id || '登基路径')}</b>
              ${path.desc ? `<p>${esc(path.desc)}</p>` : ''}
              ${!path.ok && path.reason ? `<p class="wx-path-reason">${esc(path.reason)}</p>` : (!path.ok ? '<p class="wx-path-reason">条件未足</p>' : '')}
            </div>
            <button type="button" class="wx-btn wx-btn--ink-primary wx-btn--sm" data-wx-act="ascend" data-path="${esc(String(path.id))}" data-wx-power-action="ascend" data-wx-path-id="${esc(String(path.id))}" ${ok ? '' : `disabled title="${esc(path.reason || canAscend.reason || '条件未足')}"`}>登基</button>
          </div>`;
        }).join('')}</div>`
      : `<p class="wx-inline-note">${esc(canAscend.reason || '尚无可行登基路径。')}</p>`}
    <p class="wx-card-note">登基后：称帝 · 全 NPC 忠诚；旧皇族或成太上皇/废帝；低忠诚权臣与军镇仍是心腹之患。</p>
  </section>`;

  const heirsSection = `<section class="wx-paper wx-heirs" aria-label="继承人">
    <p class="wx-eyebrow">传承 · 香火与衣钵</p>
    <h3 class="wx-card-title">继承人</h3>
    <p class="wx-card-lede">16 岁可立，18 岁可继位${isEmperor ? '；未满 18 继位需摄政' : ''}。子嗣、弟子、下属、宗室皆可入列；无合格继承人时退位，本纪将就此收束。</p>
    ${heirs.length ? `<div class="wx-heir-list">${heirs.map((h) => heirCardHtml(h, state, viewById)).join('')}</div>` : '<div class="wx-empty">尚无子嗣、弟子或可立之人。与伴侣「求子」，或在人物志中收徒、提拔后再来看看。</div>'}
    <div class="wx-heir-foot">
      <span class="wx-heir-current">${heirName ? `已立储：<b>${esc(heirName)}</b>` : '尚未立储'}</span>
      <button type="button" class="wx-btn wx-btn--ink-primary wx-btn--sm" data-wx-act="abdicate" data-wx-power-action="abdicate" ${canAbdicate ? '' : `disabled title="${esc(abdicateReason || '眼下不可退位')}"`}>退位 · 传位</button>
    </div>
    ${!canAbdicate && abdicateReason ? `<p class="wx-act-reason wx-heir-abdicate-reason">${esc(abdicateReason)}</p>` : ''}
  </section>`;

  const endingsSection = `<section class="wx-power-sec wx-achieve-note" aria-label="成就说明">
    <p class="wx-favor-note"><span class="wx-favor-seal">成</span><span><b>成就收进设置</b>：成就与图鉴已挪到右上角菜单 →「成就图鉴」，玩法页面不再陈列成就。
    <button type="button" class="wx-btn wx-btn--ghost wx-btn--xs" data-wx-act="open-achieve" style="margin-left:8px;">打开成就图鉴</button></span></p>
  </section>`;

  host.innerHTML = `<div class="wx-view wx-view-power wx-power">${head}${hero}${favorNote}${factionsSection}<div class="wx-power-cols">${ascendSection}${heirsSection}</div>${endingsSection}</div>`;
}

/* ============================================================
   视图头部 / 空态 / 加载
   ============================================================ */
function viewHead({ seal: sealGlyph = '卷', eyebrow = '', title = '', quote = '', side = '' }) {
  return `<header class="wx-head">
    <div class="wx-head-main">
      <p class="wx-eyebrow"><span class="wx-seal wx-seal--sm">${esc(sealGlyph)}</span><span>${esc(eyebrow)}</span></p>
      <h2 class="wx-title">${esc(title)}</h2>
      ${quote ? `<p class="wx-quote">${esc(quote)}</p>` : ''}
    </div>
    ${side ? `<div class="wx-head-side">${side}</div>` : ''}
  </header>`;
}

function loadingHtml() {
  return `<div class="wx-view"><div class="wx-loading"><span class="wx-seal">卷</span><p>正在展开长卷……</p></div></div>`;
}

function errorHtml(err) {
  const detail = err && err.message ? String(err.message) : '未知原因';
  return `<div class="wx-view"><div class="wx-empty wx-panel wx-error">
    <span class="wx-seal">憾</span>
    <h3>长卷暂且展不开</h3>
    <p>引擎或头像模块尚未就绪：${esc(detail)}</p>
    <button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="retry">再试一次</button>
  </div></div>`;
}

/* ============================================================
   交互动作
   ============================================================ */
function commit({ persist = true, refresh = true } = {}) {
  try { if (persist && ctxRef && typeof ctxRef.persist === 'function') ctxRef.persist(); } catch (err) { console.warn('[wuxia-ui] persist 失败', err); }
  try { if (refresh && ctxRef && typeof ctxRef.refresh === 'function') ctxRef.refresh(); } catch (err) { console.warn('[wuxia-ui] refresh 失败', err); }
  // 即使 Lead 的 refresh 不重绘当前页签，也保证自身视图与 state 同步（幂等）
  if (refresh) {
    try { renderWuxiaTab(ui.currentTab, currentState()); } catch (err) { console.warn('[wuxia-ui] 重绘失败', err); }
  }
}

function monthGap(prev, next) {
  return num(next, 0) - num(prev, 0);
}

async function nextMonth({ auto = false } = {}) {
  if (!ui.engine || ui.flowActive) return;
  const state0 = currentState();
  if (!state0 || !state0.v2 || !state0.v2.started) {
    toast('长卷尚未开启，先去入世卷走一遭', 'warn');
    return;
  }
  if (getEvents(state0).length) {
    startPendingEventsFlow();
    return;
  }
  let res = null;
  let months = 0;
  let stoppedByEvent = false;
  try {
    if (auto) {
      ui.flowActive = true;
      while (months < AUTO_MONTH_LIMIT) {
        const st = currentState();
        const r = await ui.engine.advanceMonth(st);
        if (!r) { if (months === 0) toast('月结未能完成，请稍后再试', 'error'); break; }
        if (r.ok === false) { toast(r.reason || '月结未能完成', 'warn'); break; }
        months += 1;
        res = r;
        const now = currentState();
        const evs = getEvents(now);
        if (evs.length || r.ending || r.succession || (now && now.v2 && (now.v2.pendingEnding || now.v2.pendingSuccession))) {
          stoppedByEvent = true;
          break;
        }
        try { if (ctxRef && typeof ctxRef.persist === 'function') ctxRef.persist(); } catch { /* ignore */ }
      }
      if (months === 0) { ui.flowActive = false; return; }
    } else {
      ui.flowActive = true;
      res = await ui.engine.advanceMonth(state0);
      if (!res) { ui.flowActive = false; toast('月结未能完成，请稍后再试', 'error'); return; }
      if (res.ok === false) { ui.flowActive = false; toast(res.reason || '月结未能完成', 'warn'); return; }
      months = 1;
    }
  } catch (err) {
    console.error('[wuxia-ui] advanceMonth 异常：', err);
    ui.flowActive = false;
    ui.flow = null;
    toast('月结时出了点岔子，请稍后再试', 'error');
    return;
  }
  ui.flowActive = true;
  ui.flow = {
    ending: res.ending || null,
    succession: res.succession || null,
    shownEnding: false,
    shownSuccession: false,
    busy: false,
    autoMonths: months,
    recovery: false,
  };
  commit({ persist: true, refresh: true });
  if (auto && !stoppedByEvent && months > 1) {
    toast(`连过 ${months} 月，风平浪静`, 'info');
  }
  pushModal({
    kind: 'summary',
    label: '月结',
    dismissible: true,
    html: summaryModalHtml(res, months),
    onClose: () => continueFlow(),
  });
}

async function onLifeAction(el) {
  if (!ui.engine || ui.flowActive) return;
  const actionId = el.dataset.action || el.dataset.wxAction;
  const state = currentState();
  const actions = engineSafe(() => asList(ui.engine.getLongLifeActions(state)), []);
  const action = actions.find((a) => String(a.id) === String(actionId));
  if (!action) { toast('此事已不可为，请刷新后再看', 'warn'); renderWuxiaTab(ui.currentTab, state); return; }
  if (action.available === false) { toast(action.reason || '眼下做不成这件事', 'warn'); return; }
  if (action.needsTarget === 'npc' || action.needsTarget === 'child') {
    openTargetPicker(action);
    return;
  }
  await runAction(action.id, {});
}

async function runAction(actionId, payload) {
  if (!ui.engine || ui.flowActive) return;
  const state = currentState();
  const res = await engineCall(() => ui.engine.doMonthlyAction(state, actionId, payload || {}), '此事未成');
  if (!res) return;
  if (res.ok === false) { toast(res.reason || '此事未成', 'warn'); return; }
  beginFlow(res);
}

/* ---------- 目标选择 ---------- */
function openTargetPicker(action) {
  ui.picker = { actionId: action.id, kind: action.needsTarget, search: '', page: 0, actionName: action.name || action.id || '' };
  pushModal({
    kind: 'picker',
    label: action.needsTarget === 'child' ? '选择子嗣 / 传人' : '选择对象',
    dismissible: true,
    html: pickerModalHtml(),
    focusSelector: '[data-wx-input="target-search"]',
    onInput: (name, value) => {
      if (name === 'target-search' && ui.picker) {
        ui.picker.search = value || '';
        ui.picker.page = 0;
        updateModalRegion('target-list', pickerListHtml());
      }
    },
    onAction: (act, el) => {
      if (!ui.picker) return;
      if (act === 'picker-page') {
        ui.picker.page = Number(el.dataset.page) || 0;
        updateModalRegion('target-list', pickerListHtml());
      } else if (act === 'pick-target') {
        const id = el.dataset.id;
        const p = ui.picker;
        if (id == null || !p) return;
        popModal();
        const payload = p.kind === 'child' ? { childId: id, npcId: id, targetId: id } : { npcId: id, targetId: id };
        runAction(p.actionId, payload);
      }
    },
  });
}

function pickerCandidates() {
  const p = ui.picker;
  if (!p) return [];
  const state = currentState();
  const views = getViews(state);
  if (p.kind === 'child') {
    const player = (state && state.v2 && state.v2.player) || {};
    const byId = new Map(views.map((v) => [String(v.id), v]));
    const ids = new Set();
    for (const id of asList(player.children)) ids.add(String(id));
    for (const key of ['disciples', 'discipleIds', 'playerDisciples']) {
      for (const id of asList(player[key])) ids.add(String(id));
    }
    for (const v of views) {
      if (v && (v.isPlayerChild || v.isChildOfPlayer || v.isPlayerDisciple || v.isDiscipleOfPlayer || (v.flags && v.flags.playerDisciple))) ids.add(String(v.id));
    }
    return [...ids].map((id) => byId.get(id)).filter((v) => v && v.alive !== false);
  }
  return views.filter((v) => v.alive !== false);
}

function pickerListHtml() {
  const p = ui.picker;
  if (!p) return '';
  const q = (p.search || '').trim().toLowerCase();
  const all = pickerCandidates();
  const list = q
    ? all.filter((v) => peopleSearchText(v).includes(q))
    : all;
  const isChild = p.kind === 'child';
  if (isChild && !all.length) {
    return `<div class="wx-empty wx-empty--dark"><p>尚无子嗣可教。可与伴侣在人物志中「求子」；若想收徒，可在人物志中找合适的人「收徒」。</p><button type="button" class="wx-btn wx-btn--ghost wx-btn--sm" data-wx-act="close" data-wx-modal-close>回去看看</button></div>`;
  }
  const pages = Math.max(1, Math.ceil(list.length / PICKER_PAGE_SIZE));
  p.page = clamp(num(p.page, 0), 0, pages - 1);
  const slice = list.slice(p.page * PICKER_PAGE_SIZE, p.page * PICKER_PAGE_SIZE + PICKER_PAGE_SIZE);
  if (!list.length) {
    return `<div class="wx-empty wx-empty--dark"><p>没有找到符合的人。</p></div>`;
  }
  const rows = slice.map((v) => {
    const tags = [];
    if (!v.adult) tags.push('<span class="wx-tag wx-tag--jade">未成年</span>');
    if (v.isCore) tags.push('<span class="wx-tag wx-tag--gold">核心</span>');
    if (v.isPartner || v.romanceStatus === 'partner') tags.push('<span class="wx-tag wx-tag--rose">伴侣</span>');
    else if (v.isLover || v.romanceStatus === 'lover') tags.push('<span class="wx-tag wx-tag--rose">情人</span>');
    else if (v.isAmbiguous || v.romanceStatus === 'ambiguous') tags.push('<span class="wx-tag wx-tag--rose">暧昧</span>');
    if (v.isCloseKin) tags.push('<span class="wx-tag wx-tag--ghost">近亲</span>');
    return `<button type="button" class="wx-pick-row" data-wx-act="pick-target" data-id="${esc(String(v.id))}">
      ${avatarHtml(v, 'sm')}
      <span class="wx-pick-main">
        <span class="wx-pick-top"><b>${esc(v.name || '无名')}</b><span class="wx-pick-age">${esc(String(v.age ?? '?'))} 岁</span>${tags.join('')}</span>
        <span class="wx-pick-sub">${esc(v.identity || v.job || '布衣')} · ${esc(v.factionName || '无门无派')}${v.relationLabel && String(v.relationLabel) !== '无' ? ` · ${esc(v.relationLabel)}` : ''}</span>
      </span>
      <span class="wx-pick-side">${affBadge(v)}${loyaltyBadge(v)}</span>
    </button>`;
  }).join('');
  const pager = pages > 1
    ? `<nav class="wx-pager" aria-label="选择分页">
        <button type="button" class="wx-btn wx-btn--ghost-ink wx-btn--sm" data-wx-act="picker-page" data-page="${p.page - 1}" ${p.page <= 0 ? 'disabled' : ''}>上一页</button>
        <span class="wx-pager-info">第 <b>${p.page + 1}</b> / ${pages} 页</span>
        <button type="button" class="wx-btn wx-btn--ghost-ink wx-btn--sm" data-wx-act="picker-page" data-page="${p.page + 1}" ${p.page >= pages - 1 ? 'disabled' : ''}>下一页</button>
      </nav>`
    : '';
  return `<div class="wx-pick-count">${q ? `搜索到 <b>${list.length}</b> 人` : isChild ? `共 <b>${list.length}</b> 位子嗣 / 传人` : `共 <b>${list.length}</b> 位在世人物`}${pages > 1 ? ` · 第 ${p.page + 1} / ${pages} 页` : ''}</div>
    <div class="wx-pick-list">${rows}</div>${pager}`;
}

function pickerModalHtml() {
  const p = ui.picker || { kind: 'npc', search: '', actionName: '' };
  const isChild = p.kind === 'child';
  return `<div class="wx-modal-card wx-paper wx-picker">
    <button type="button" class="wx-sheet-close" data-wx-act="close" data-wx-modal-close aria-label="关闭">✕</button>
    <span class="wx-corner-seal">选</span>
    <p class="wx-eyebrow">${isChild ? '本月行止 · 陪伴教导' : '本月行止 · 择人而往'}</p>
    <h3 class="wx-modal-title">${esc(isChild ? '选一位子嗣 / 传人' : `选一位对象 · ${p.actionName || ''}`)}</h3>
    ${isChild ? '<p class="wx-card-note">陪伴教导只及身边子嗣与传人；他们未成年时最需要你。</p>' : '<p class="wx-card-note">成年人物可约会、调情、结契；未成年的孩子只宜交谈、赠礼、收徒、提拔。</p>'}
    <label class="wx-search wx-search--picker">
      <span class="wx-search-seal" aria-hidden="true">寻</span>
      <input type="search" class="wx-input" data-wx-input="target-search" value="${esc(p.search || '')}" placeholder="搜索姓名 / 身份 / 势力…" autocomplete="off" spellcheck="false" aria-label="搜索对象">
    </label>
    <div data-wx-region="target-list">${pickerListHtml()}</div>
    <div class="wx-modal-actions"><button type="button" class="wx-btn wx-btn--ghost-ink" data-wx-act="close" data-wx-modal-close>再想想</button></div>
  </div>`;
}

/* ---------- 势力 / 称帝 / 继承人 ---------- */
function confirmThen(opts) {
  const { eyebrow = '请确认', title = '', text = '', confirmLabel = '确认', cancelLabel = '再想想', onConfirm } = opts || {};
  pushModal({
    kind: 'confirm',
    label: title || '请确认',
    dismissible: true,
    html: confirmModalHtml({ eyebrow, title, text, confirmLabel, cancelLabel }),
    onAction: async (act) => {
      if (act !== 'confirm') return;
      popModal();
      try {
        if (typeof onConfirm === 'function') await onConfirm();
      } catch (err) {
        console.error('[wuxia-ui] 确认动作异常：', err);
        toast('此事未成，请稍后再试', 'error');
      }
    },
  });
}

async function runEngineFlow(fallbackMsg, fn) {
  if (!ui.engine || ui.flowActive) return;
  const res = await engineCall(fn, fallbackMsg);
  if (!res) return;
  if (res.ok === false) { toast(res.reason || fallbackMsg, 'warn'); return; }
  beginFlow(res);
}

function onJoinFaction(factionId) {
  runEngineFlow('加入势力未成', () => ui.engine.joinFaction(currentState(), factionId));
}

function onSeekLead(factionId) {
  const state = currentState();
  const faction = asList(engineSafe(() => getOverview(state) && getOverview(state).factions, [])).find((f) => String(f.id) === String(factionId));
  const name = (faction && faction.name) || '此势力';
  confirmThen({
    eyebrow: '接掌门户',
    title: `接掌「${name}」？`,
    text: '接掌之后，你将成为当权者：同势力成员及弟子、下属等与你有权力关系的人将开始计算忠诚度；其他人仍只有好感与关系标签。旧主与旁人的反应，未必都服气。',
    confirmLabel: '接掌门户',
    onConfirm: () => runEngineFlow('接掌未成', () => ui.engine.seekLeadership(currentState(), factionId)),
  });
}

function onAscend(pathId) {
  const state = currentState();
  const ov = getOverview(state);
  const paths = asList(ov && ov.canAscend && ov.canAscend.paths);
  const path = paths.find((p) => String(p.id) === String(pathId));
  const pathName = (path && path.name) || '登基';
  confirmThen({
    eyebrow: '帝业 · 登基',
    title: `登基称帝 · ${pathName}？`,
    text: '一旦登基：全体 NPC（含未成年人）都将纳入忠诚度；旧皇族或成太上皇、废帝，朝堂、世家、边军、江湖都会重新掂量你。称帝不是结局——暴君、废帝、亡国、禅让，皆在本纪之中。',
    confirmLabel: '登基称帝',
    onConfirm: () => runEngineFlow('登基未成', () => ui.engine.ascendThrone(currentState(), pathId)),
  });
}

function onDesignateHeir(npcId) {
  const state = currentState();
  const views = getViews(state);
  const v = views.find((x) => String(x.id) === String(npcId));
  const name = (v && v.name) || '此人';
  confirmThen({
    eyebrow: '立储 · 传人',
    title: `立 ${name} 为储？`,
    text: '立储之后，其身份与忠诚、旁人的嫉妒与野心都会随之变化。16 岁可立，18 岁可继位；未满 18 继位需摄政。立储不是小事，慎重。',
    confirmLabel: '立为储君',
    onConfirm: () => runEngineFlow('立储未成', () => ui.engine.designateHeir(currentState(), npcId)),
  });
}

function onAbdicate() {
  const state = currentState();
  const ov = getOverview(state);
  const heirs = asList(ov && ov.heirs);
  const eligible = heirs.filter((h) => h && h.eligible !== false);
  const can = !!(ov && ov.canAbdicate);
  if (!can) {
    toast((ov && ov.abdicateReason) || '眼下不可退位', 'warn');
    return;
  }
  const text = eligible.length
    ? `你将从 ${state && state.profile ? state.profile.name || '当主' : '当主'} 之位退下，由继承人接棒（第 ${num(ov && ov.player && ov.player.generation, 1) + 1} 代）。旧部、伴侣与旧敌，都将成为新主的关系网。`
    : '眼下没有合格的继承人。退位之后，衣钵或国祚将无人承接，本纪就此收束——你可要想清楚。';
  confirmThen({
    eyebrow: '退位 · 传位',
    title: eligible.length ? '退位传位？' : '无继承人，仍要退位？',
    text,
    confirmLabel: eligible.length ? '退位传位' : '就此收束',
    onConfirm: () => runEngineFlow('退位未成', () => ui.engine.abdicate(currentState())),
  });
}

/* ============================================================
   文档级事件委托（只绑定一次）
   ============================================================ */
function closeTopByBackdrop() {
  const top = topModal();
  if (top && top.dismissible !== false) popModal();
}

function onDocClick(e) {
  const target = e.target;
  if (!target || !target.closest) return;
  // 1) 弹窗层
  if (overlayEl && overlayEl.contains(target)) {
    const el = target.closest('[data-wx-act]');
    if (!el) {
      if (target === overlayEl || target === stageEl || (target.classList && target.classList.contains('wx-overlay-backdrop'))) closeTopByBackdrop();
      return;
    }
    const act = el.dataset.wxAct;
    if (act === 'overlay-backdrop') { closeTopByBackdrop(); return; }
    if (act === 'close') { popModal(); return; }
    const top = topModal();
    if (top && typeof top.onAction === 'function') {
      try { top.onAction(act, el, e); } catch (err) { console.error('[wuxia-ui] 弹窗动作异常：', err); toast('操作出了点岔子', 'error'); }
    }
    return;
  }
  // 2) 四视图
  const el = target.closest('[data-wx-act]');
  if (!el) return;
  const inView = el.closest('.wx-view') || el.closest('#wx-life, #wx-people, #wx-gossip, #wx-power');
  if (!inView) return;
  const act = el.dataset.wxAct;
  switch (act) {
    case 'scene-pick': {
      const sid = el.dataset.scene || el.dataset.wxScene;
      if (sid && LONG_SCENE_MAP[sid]) {
        ui.sceneId = sid;
        renderWuxiaTab('life', currentState());
      }
      break;
    }
    case 'scene-npc-open': {
      const nid = el.dataset.id || el.dataset.wxNpcId;
      if (nid) openNpcDetail(nid);
      break;
    }
    case 'scene-walk': doSceneWalk(); break;
    case 'open-achieve': if (ctxRef && typeof ctxRef.openAchievements === 'function') ctxRef.openAchievements(); break;
    case 'retry': {
      enginePromise = null;
      ensureReady().then(() => renderWuxiaTab(ui.currentTab, currentState())).catch((err) => { const h = document.getElementById('wx-' + ui.currentTab); if (h) h.innerHTML = errorHtml(err); });
      break;
    }
    case 'next-month': nextMonth(); break;
    case 'auto-advance': nextMonth({ auto: true }); break;
    case 'pending-events': startPendingEventsFlow(); break;
    case 'life-action': onLifeAction(el); break;
    case 'people-filter': {
      const f = el.dataset.filter;
      if (f) { ui.people.filter = f; ui.people.page = 0; renderWuxiaTab('people', currentState()); }
      break;
    }
    case 'people-page': {
      ui.people.page = Number(el.dataset.page) || 0;
      renderPeopleResults();
      const host = document.getElementById('wx-people-results');
      if (host && host.scrollIntoView) { try { host.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* ignore */ } }
      break;
    }
    case 'people-reset': {
      ui.people = { filter: 'all', faction: 'all', search: '', page: 0 };
      renderWuxiaTab('people', currentState());
      break;
    }
    case 'open-npc': openNpcDetail(el.dataset.id || el.dataset.wxNpcId); break;
    case 'follow': toggleFollow(el.dataset.id || el.dataset.wxNpcId); break;
    case 'gossip-filter': {
      const f = el.dataset.filter;
      if (f) { ui.gossip.filter = f; ui.gossip.page = 0; renderWuxiaTab('gossip', currentState()); }
      break;
    }
    case 'gossip-page': {
      ui.gossip.page = Number(el.dataset.page) || 0;
      renderWuxiaTab('gossip', currentState());
      break;
    }
    case 'gossip-action': {
      const card = el.closest('[data-wx-gossip-id]');
      const gid = el.dataset.gossip || el.dataset.wxGossipId || (card && card.dataset.wxGossipId);
      const aid = el.dataset.action || el.dataset.wxGossipAction;
      if (gid != null && aid) doGossipAction(gid, aid);
      break;
    }
    case 'join-faction': onJoinFaction(el.dataset.faction || el.dataset.wxFactionId); break;
    case 'seek-lead': onSeekLead(el.dataset.faction || el.dataset.wxFactionId); break;
    case 'ascend': onAscend(el.dataset.path || el.dataset.wxPathId); break;
    case 'designate-heir': onDesignateHeir(el.dataset.id || el.dataset.wxNpcId); break;
    case 'abdicate': onAbdicate(); break;
    default: break;
  }
}

function onDocInput(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  const name = t.dataset.wxInput;
  if (!name) return;
  if (overlayEl && overlayEl.contains(t)) {
    const top = topModal();
    if (top && typeof top.onInput === 'function') {
      try { top.onInput(name, t.value, t, e); } catch (err) { console.error('[wuxia-ui] 弹窗输入异常：', err); }
    }
    return;
  }
  if (name === 'people-search') {
    ui.people.search = t.value || '';
    ui.people.page = 0;
    if (ui.searchTimer) clearTimeout(ui.searchTimer);
    ui.searchTimer = setTimeout(() => {
      ui.searchTimer = null;
      if (ui.currentTab === 'people') renderPeopleResults();
    }, 120);
  } else if (name === 'people-faction') {
    ui.people.faction = t.value || 'all';
    ui.people.page = 0;
    renderWuxiaTab('people', currentState());
  }
}

function onDocChange(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.wxInput === 'people-faction') onDocInput(e);
}

function onDocKey(e) {
  if (e.key === 'Escape') {
    if (ui.overlay.stack.length) {
      const top = topModal();
      if (top && top.dismissible !== false) {
        e.preventDefault();
        popModal();
      }
    }
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('.wx-npc-card[data-wx-act]')) {
    e.preventDefault();
    e.target.click();
  }
}

/* ============================================================
   对外接口
   ============================================================ */
export function initWuxiaUI(ctx) {
  ctxRef = ctx || {};
  ui.playerCharFn = (ctx && typeof ctx.charPainter === 'function') ? ctx.charPainter : null;
  ensureOverlay();
  loadFollows();
  if (!ui.handledEndings) ui.handledEndings = new WeakSet();
  if (!ui.handledSuccessions) ui.handledSuccessions = new WeakSet();
  const state = currentState();
  if (state) ui.state = state;
  if (!ui.listenersBound) {
    ui.listenersBound = true;
    document.addEventListener('click', onDocClick);
    document.addEventListener('input', onDocInput);
    document.addEventListener('change', onDocChange);
    document.addEventListener('keydown', onDocKey);
  }
  // 引擎/头像就绪后：若当前页签已渲染过加载态或为空，自动补绘一次
  ensureReady()
    .then(() => {
      const tab = ui.currentTab || 'life';
      const host = document.getElementById('wx-' + tab);
      if (!host) return;
      const s = currentState();
      if (!s || !s.v2) return;
      if (!host.querySelector('.wx-view') || host.querySelector('.wx-loading') || host.querySelector('.wx-error')) {
        renderWuxiaTab(tab, s);
      } else {
        drawPortraits(host);
      }
    })
    .catch((err) => {
      console.warn('[wuxia-ui] 初始化就绪失败：', err);
      const tab = ui.currentTab || 'life';
      const host = document.getElementById('wx-' + tab);
      if (host && !host.querySelector('.wx-view')) host.innerHTML = errorHtml(err);
    });
}

export function renderWuxiaTab(tab, state) {
  if (!TABS.includes(tab)) return;
  ui.currentTab = tab;
  const s = state || currentState();
  if (s) ui.state = s;
  if (ui.lastStateRef && s && s !== ui.lastStateRef) {
    // 新 state 对象（重开/读档/换代替换）：旧结局、继位标记不再沿用
    ui.handledEndingKeys.clear();
    ui.handledSuccessionKeys.clear();
    ui.handledEndings = new WeakSet();
    ui.handledSuccessions = new WeakSet();
  }
  if (s) ui.lastStateRef = s;
  const host = document.getElementById('wx-' + tab);
  if (!host) return;
  if (!ui.engine) {
    host.innerHTML = loadingHtml();
    ensureReady()
      .then(() => {
        if (ui.currentTab === tab && ui.engine) renderWuxiaTab(tab, currentState());
      })
      .catch((err) => { host.innerHTML = errorHtml(err); });
    return;
  }
  try {
    if (tab === 'life') renderLife(host, s);
    else if (tab === 'people') renderPeople(host, s);
    else if (tab === 'gossip') renderGossip(host, s);
    else if (tab === 'power') renderPower(host, s);
    drawPortraits(host);
  } catch (err) {
    console.error(`[wuxia-ui] 渲染 ${tab} 失败：`, err);
    host.innerHTML = errorHtml(err);
    return;
  }
  // 恢复展示：有未展示的结局/继位（如刷新后重进）
  try { maybeShowRecovery(s); } catch (err) { console.warn('[wuxia-ui] 恢复弹窗失败：', err); }
}
