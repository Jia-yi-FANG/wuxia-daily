// 《燕云浮生录》· 游戏规则引擎
// 纯 JS：不触碰 DOM / localStorage（存档通过注入的 storage 参数），无 Math.random，全部结算确定。
// 所有会改变持久状态的公开函数：原地 mutate state 并更新 updatedAt。

import {
  CHAPTER_DAY_LIMIT,
  START_DATE,
  PHASES,
  WEATHER,
  WEATHER_BY_DAY,
  LOCATIONS,
  LOCATION_MAP,
  TAG_ORDER,
  DYES,
  DYE_MAP,
  WARDROBE,
  ALL_ITEMS,
  ITEM_MAP,
  STARTER_OWNED,
  DEFAULT_OUTFIT,
  PRESETS,
  PRESET_MAP,
  MENUS,
  MENU_MAP,
  PRICINGS,
  PRICING_MAP,
  EVENTS,
  EVENT_MAP,
  TEA_LEVELS,
  TEA_LEVEL_MAP,
  AMBIENCE_MAX,
  AMBIENCE_COSTS,
  DAILY_EXPENSE,
  DEFAULT_TEA_SETUP,
  ACTIONS,
  ACTION_MAP,
  CHAPTERS,
  CHAPTER_MAP,
  BOUNTIES,
  BOUNTY_MAP,
  ENDINGS,
  ENDING_MAP,
  ORIGINS,
  ORIGIN_MAP,
  getDailyBounties,
} from './data.js';

export { getDailyBounties };

/* ------------------------------------------------------------------ */
/* 常量                                                                */
/* ------------------------------------------------------------------ */

export const SAVE_KEY = 'yanyun-fusheng-save-v1';
export const LOG_LIMIT = 80;
export const MAX_NAME_LENGTH = 8;
export const INITIAL_LOG_TEXT = '你带着一纸地契回到汴京。听雨茶肆的旧匾在晨光里微微发亮。';

const CLOTHING_SLOTS = ['robe', 'cloak', 'hair', 'face', 'weapon'];
const OUTFIT_SLOTS = [...CLOTHING_SLOTS, 'dye'];
const DEFAULT_LOCATIONS = ['tea', 'street', 'training', 'bamboo'];

const REQ_LABELS = {
  silver: '银两',
  martial: '武学',
  charm: '风华',
  fame: '名望',
  chivalry: '侠义',
};

const STAT_BOUNDS = {
  silver: [0, Number.MAX_SAFE_INTEGER],
  energy: [0, 100],
  mood: [0, 100],
  martial: [0, 100],
  fame: [0, 100],
  chivalry: [0, 100],
  teaFame: [0, 100],
};

const DELTA_ORDER = [
  ['silver', '银两'],
  ['energy', '体力'],
  ['mood', '心情'],
  ['martial', '武学'],
  ['fame', '名望'],
  ['chivalry', '侠义'],
  ['teaFame', '茶肆声望'],
];

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

function isObj(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return clamp(Math.round(n), min, max);
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function touch(state) {
  state.updatedAt = Date.now();
  return state;
}

function mergeChapterLists(a, b) {
  const out = [];
  const seen = new Set();
  for (const chapter of [...(a || []), ...(b || [])]) {
    if (!chapter || seen.has(chapter.id)) continue;
    seen.add(chapter.id);
    out.push(chapter);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 初始状态                                                            */
/* ------------------------------------------------------------------ */

function sanitizeName(name) {
  if (typeof name !== 'string') return '沈听澜';
  const trimmed = name.trim();
  if (!trimmed) return '沈听澜';
  return Array.from(trimmed).slice(0, MAX_NAME_LENGTH).join('');
}

function cloneOwned(owned) {
  const out = {};
  for (const slot of CLOTHING_SLOTS) out[slot] = [...(owned[slot] || [])];
  out.dye = [...(owned.dye || [])];
  return out;
}

export function createInitialState(options = {}) {
  const opts = isObj(options) ? options : {};
  const origin = ORIGIN_MAP[opts.originId] || ORIGIN_MAP.origin_scholar;
  const bonus = origin.bonuses || {};
  const name = sanitizeName(opts.name);
  const now = Date.now();
  const startSilver = 120 + (bonus.silver || 0);

  return {
    version: 1,
    name,
    originId: origin.id,
    title: origin.name,
    day: 1,
    phase: 0,
    silver: startSilver,
    energy: 100,
    mood: clamp(70 + (bonus.mood || 0), 0, 100),
    martial: clamp(12 + (bonus.martial || 0), 0, 100),
    fame: clamp(6 + (bonus.fame || 0), 0, 100),
    chivalry: clamp(8 + (bonus.chivalry || 0), 0, 100),
    tea: {
      level: 1,
      ambience: 1,
      fame: clamp(10 + (bonus.teaFame || 0), 0, 100),
      openedToday: false,
      setup: { ...DEFAULT_TEA_SETUP },
      totalSessions: 0,
      totalRevenue: 0,
    },
    today: {
      teaRevenue: 0,
      teaCustomers: 0,
      teaSessions: 0,
      silverStart: startSilver,
    },
    outfit: { ...DEFAULT_OUTFIT },
    owned: cloneOwned(STARTER_OWNED),
    unlockedLocations: [...DEFAULT_LOCATIONS],
    location: 'tea',
    claimedChapters: [],
    bounties: getDailyBounties(1, false),
    log: [{ day: 1, phaseName: '晨', kind: 'story', text: INITIAL_LOG_TEXT }],
    pendingEnding: null,
    lastEnding: null,
    endingSeen: false,
    endingHistory: [],
    settings: { sound: true },
    createdAt: now,
    updatedAt: now,
  };
}

/* ------------------------------------------------------------------ */
/* 日期、时辰、天气                                                    */
/* ------------------------------------------------------------------ */

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];
const MONTH_DAYS = 30; // 游戏内历法：每月三十日，十二月为一年

function cnNumber(n) {
  const value = Math.max(0, Math.floor(Number(n) || 0));
  if (value < 10) return CN_DIGITS[value];
  if (value < 20) return `十${value % 10 ? CN_DIGITS[value % 10] : ''}`;
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const ones = value % 10;
    return `${CN_DIGITS[tens]}十${ones ? CN_DIGITS[ones] : ''}`;
  }
  return String(value);
}

function dayOfMonthName(day) {
  if (day <= 10) return `初${cnNumber(day)}`;
  if (day < 20) return `十${cnNumber(day - 10)}`;
  if (day === 20) return '二十';
  if (day < 30) return `廿${cnNumber(day - 20)}`;
  return '三十';
}

function dateInfoForDay(day) {
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const dayIndex = d - 1;
  const sinceMonthStart = (START_DATE.day - 1) + dayIndex;
  const monthIndex0 = (START_DATE.month - 1) + Math.floor(sinceMonthStart / MONTH_DAYS);
  const dayOfMonth = (sinceMonthStart % MONTH_DAYS) + 1;
  const year = START_DATE.year + Math.floor(monthIndex0 / 12);
  const month = (monthIndex0 % 12) + 1;
  const label = `${MONTH_NAMES[month - 1]}${dayOfMonthName(dayOfMonth)}`;
  return {
    year,
    month,
    day: dayOfMonth,
    label,
    full: `景和${cnNumber(year)}年 · ${label}`,
    dayIndex,
  };
}

/** 当前日期（跨月/跨年按每月三十日、十二月一年循环）。dayIndex 为 0 起的浮生日序。 */
export function getDateInfo(state) {
  const day = state && Number.isFinite(Number(state.day)) ? Number(state.day) : 1;
  return dateInfoForDay(day);
}

export function getPhaseInfo(state) {
  const raw = state && Number.isFinite(Number(state.phase)) ? Math.floor(Number(state.phase)) : 0;
  const index = clamp(raw, 0, PHASES.length - 1);
  return { ...PHASES[index], index, isLast: index === PHASES.length - 1 };
}

function weatherForDay(day) {
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const id = WEATHER_BY_DAY[(d - 1) % WEATHER_BY_DAY.length];
  return { ...(WEATHER[id] || WEATHER.sunny) };
}

/** 当前天气对象（按日循环，第 15 日起回到第 1 日天气）。 */
export function getWeather(state) {
  const day = state && Number.isFinite(Number(state.day)) ? Number(state.day) : 1;
  return weatherForDay(day);
}

/* ------------------------------------------------------------------ */
/* 日志                                                                */
/* ------------------------------------------------------------------ */

/** 追加一条日志：记录当前 day 与 phaseName，最新在末尾，超过 80 条从头部裁掉。 */
export function addLog(state, kind, text, meta = {}) {
  if (!Array.isArray(state.log)) state.log = [];
  if (!isObj(meta)) meta = {};
  const entry = {
    day: Number.isFinite(Number(meta.day)) ? Math.floor(Number(meta.day)) : state.day,
    phaseName: typeof meta.phaseName === 'string' ? meta.phaseName : (PHASES[state.phase]?.name || '晨'),
    kind: String(kind || 'story'),
    text: String(text == null ? '' : text),
  };
  state.log.push(entry);
  while (state.log.length > LOG_LIMIT) state.log.shift();
  return entry;
}

/** 把 deltas 里的正收益拼成「银两 +12，名望 +2」；没有正收益则返回「平安无事」。 */
function describeGains(deltas = {}) {
  const parts = [];
  for (const [key, label] of DELTA_ORDER) {
    const value = deltas[key];
    if (typeof value === 'number' && value > 0) parts.push(`${label} +${value}`);
  }
  return parts.length ? parts.join('，') : '平安无事';
}

/* ------------------------------------------------------------------ */
/* 属性结算                                                            */
/* ------------------------------------------------------------------ */

function readStat(state, key) {
  if (key === 'teaFame') return state.tea ? state.tea.fame : 0;
  return state[key] ?? 0;
}

function writeStat(state, key, value) {
  if (key === 'teaFame') {
    if (state.tea) state.tea.fame = value;
    return;
  }
  state[key] = value;
}

/**
 * 应用一组属性变化（可含 silver/energy/mood/martial/fame/chivalry/teaFame）。
 * 全部 clamp 到合理范围，返回各键的「实际变化」。
 */
function applyDeltas(state, deltaMap) {
  const deltas = {};
  if (!isObj(deltaMap)) return deltas;
  for (const key of Object.keys(STAT_BOUNDS)) {
    if (!(key in deltaMap)) continue;
    const raw = Number(deltaMap[key]);
    if (!Number.isFinite(raw)) continue;
    const [min, max] = STAT_BOUNDS[key];
    const before = Number(readStat(state, key)) || 0;
    const after = clamp(before + raw, min, max);
    writeStat(state, key, after);
    deltas[key] = after - before;
  }
  return deltas;
}

/* ------------------------------------------------------------------ */
/* 衣橱与风华                                                          */
/* ------------------------------------------------------------------ */

function resolveOutfit(state, outfitOverride) {
  const base = state && isObj(state.outfit) ? state.outfit : DEFAULT_OUTFIT;
  const override = isObj(outfitOverride) ? outfitOverride : {};
  return { ...base, ...override };
}

/**
 * 穿搭属性。
 * charm = 8 + Σ charm(已穿戴服饰)；染坊无 charm。
 * items 为 [{slot, item}]，按 衣袍/外氅/发冠/面饰/兵刃/染坊 顺序，含染坊项（染料对象无 charm/tags）。
 */
export function getOutfitStats(state, outfitOverride) {
  const outfit = resolveOutfit(state, outfitOverride);
  const tagCounts = {};
  const items = [];
  let charm = 8;

  for (const slot of CLOTHING_SLOTS) {
    const item = ITEM_MAP[outfit[slot]];
    if (!item || item.slot !== slot) continue;
    charm += Number(item.charm) || 0;
    for (const tag of item.tags || []) {
      if (!TAG_ORDER.includes(tag)) continue;
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
    items.push({ slot, item });
  }
  const dye = DYE_MAP[outfit.dye];
  if (dye) items.push({ slot: 'dye', item: dye });

  const tags = Object.keys(tagCounts).sort(
    (a, b) => tagCounts[b] - tagCounts[a] || TAG_ORDER.indexOf(a) - TAG_ORDER.indexOf(b),
  );
  const dominant = tags.length ? tags[0] : '清雅';
  const owned = getOwnedCount(state);

  return {
    charm,
    tagCounts,
    tags,
    dominant,
    items,
    ownedTotal: owned.owned,
    collectionTotal: ALL_ITEMS.length,
  };
}

/** 已拥有服饰数量（不含染料，5 个服饰槽）。 */
export function getOwnedCount(state) {
  const ownedMap = state && isObj(state.owned) ? state.owned : {};
  const bySlot = {};
  let owned = 0;
  for (const slot of CLOTHING_SLOTS) {
    const list = Array.isArray(ownedMap[slot]) ? ownedMap[slot] : [];
    bySlot[slot] = list.length;
    owned += list.length;
  }
  return { owned, total: ALL_ITEMS.length, bySlot };
}

/** 单件服饰状态：{...item, owned, equipped, canBuy, unlockText, reason}；未知物品返回 null。 */
export function getItemStatus(state, slot, itemId) {
  if (!WARDROBE[slot]) return null;
  const item = ITEM_MAP[itemId];
  if (!item || item.slot !== slot) return null;

  const ownedList = Array.isArray(state.owned?.[slot]) ? state.owned[slot] : [];
  const owned = ownedList.includes(itemId);
  const equipped = state.outfit?.[slot] === itemId;
  const unlock = item.unlock || { type: 'start' };

  let unlockText;
  let unlockSatisfied = true;
  if (unlock.type === 'start') {
    unlockText = '初始拥有';
  } else if (unlock.type === 'shop') {
    unlockText = '归云阁有售';
  } else if (unlock.type === 'fame') {
    unlockText = `名望 ≥ ${unlock.minFame} 后可购`;
    unlockSatisfied = state.fame >= unlock.minFame;
  } else if (unlock.type === 'chapter') {
    const chapter = CHAPTER_MAP[unlock.chapterId];
    unlockText = chapter
      ? `完成第${chapter.order}章「${chapter.title}」可得`
      : '奇遇所得';
    unlockSatisfied = false;
  } else {
    unlockText = '暂不可得';
    unlockSatisfied = false;
  }

  const canBuy = Boolean(
    !owned
    && item.price > 0
    && (unlock.type === 'shop' || (unlock.type === 'fame' && state.fame >= unlock.minFame))
    && state.silver >= item.price,
  );

  let reason = '';
  if (!owned) {
    if (unlock.type === 'chapter') reason = '奇遇所得，不可购买';
    else if (unlock.type === 'fame' && !unlockSatisfied) reason = `名望未达 ${unlock.minFame}`;
    else if (unlock.type === 'start') reason = '暂不可得';
    else if (!unlockSatisfied) reason = '暂不可得';
    else if (state.silver < item.price) reason = '银两不足';
    else if (!canBuy) reason = '暂不可购买';
  } else {
    reason = '已拥有';
  }
  if (canBuy) reason = '';

  return { ...item, owned, equipped, canBuy, unlockText, reason };
}

/** 某槽位全部服饰状态（slot: robe|cloak|hair|face|weapon）；未知槽位返回 []。 */
export function getWardrobe(state, slot) {
  const list = WARDROBE[slot];
  if (!Array.isArray(list)) return [];
  return list.map((item) => getItemStatus(state, slot, item.id)).filter(Boolean);
}

/** 预设可用性：缺件时 missing 为缺件名称数组。 */
export function getPresetStatus(state) {
  return PRESETS.map((preset) => {
    const missing = [];
    for (const slot of CLOTHING_SLOTS) {
      const itemId = preset.outfit[slot];
      if (!itemId) continue;
      const ownedList = Array.isArray(state.owned?.[slot]) ? state.owned[slot] : [];
      if (!ownedList.includes(itemId)) {
        const item = ITEM_MAP[itemId];
        const name = item ? item.name : itemId;
        if (!missing.includes(name)) missing.push(name);
      }
    }
    if (preset.outfit.dye && !DYE_MAP[preset.outfit.dye] && !missing.includes(preset.outfit.dye)) {
      missing.push(preset.outfit.dye);
    }
    return { ...preset, available: missing.length === 0, missing };
  });
}

/* ------------------------------------------------------------------ */
/* 茶肆                                                                */
/* ------------------------------------------------------------------ */

function teaOpenCost() {
  return ACTION_MAP.tea_open ? ACTION_MAP.tea_open.energyCost : 15;
}

function resolveSetup(state, override) {
  const base = state && state.tea && isObj(state.tea.setup) ? state.tea.setup : DEFAULT_TEA_SETUP;
  const raw = { ...base, ...(isObj(override) ? override : {}) };
  return {
    menu: MENU_MAP[raw.menuId] || MENU_MAP[base.menuId] || MENUS[0],
    pricing: PRICING_MAP[raw.pricingId] || PRICING_MAP[base.pricingId] || PRICING_MAP.fair,
    event: EVENT_MAP[raw.eventId] || EVENT_MAP[base.eventId] || EVENT_MAP.none,
  };
}

/**
 * 茶肆经营预览。公式见 SPEC §3.3。
 * setupOverride 可只传 {menuId?, pricingId?, eventId?} 中的任意项（用于 UI 试算）。
 */
export function getTeaPreview(state, setupOverride) {
  const { menu, pricing, event } = resolveSetup(state, setupOverride);
  const weather = getWeather(state);
  const tea = state.tea;
  const level = clamp(Number(tea.level) || 1, 1, TEA_LEVELS.length);
  const levelInfo = TEA_LEVEL_MAP[level] || TEA_LEVELS[0];
  const ambience = clamp(Number(tea.ambience) || 1, 1, AMBIENCE_MAX);
  const teaFame = clamp(Number(tea.fame) || 0, 0, 100);
  const outfit = getOutfitStats(state);
  const tagCounts = outfit.tagCounts || {};

  // 衣品相合：雅事主题与茶单主题，若在衣装标签中出现 ≥ 2 次记 1 个；主题相同只记 1 次。
  const themes = [];
  if (event.theme) themes.push(event.theme);
  if (menu.theme && !themes.includes(menu.theme)) themes.push(menu.theme);
  const matches = themes.filter((theme) => (tagCounts[theme] || 0) >= 2);

  const baseCustomers = levelInfo.baseCustomers + Math.floor(teaFame / 10) + (ambience - 1);
  const fameBonus = Math.floor(teaFame / 10);
  const ambienceBonus = ambience - 1;
  const eventBonus = event.customers || 0;
  const weatherBonus = weather.teaBonus || 0;
  const outfitBonus = matches.length;
  const customerMult = pricing.customerMult;
  const priceMult = pricing.priceMult;
  const satMod = pricing.satMod;

  const customers = Math.max(
    1,
    Math.round((baseCustomers + eventBonus + weatherBonus + outfitBonus) * customerMult),
  );

  const moodSat = state.mood >= 70 ? 1 : state.mood < 30 ? -1 : 0;
  const ambienceSat = ambience >= 3 ? 1 : 0;
  const eventSat = event.sat || 0;
  const outfitSat = matches.length;
  const satisfaction = clamp(3 + satMod + ambienceSat + eventSat + outfitSat + moodSat, 1, 5);

  const revenue = Math.round(customers * menu.price * priceMult * (0.55 + satisfaction * 0.15));
  const fameGain = 1 + (satisfaction >= 5 ? 1 : 0);
  const teaFameGain = 2 + Math.floor(satisfaction / 2) + matches.length;

  return {
    menu,
    pricing,
    event,
    weather,
    levelInfo,
    matches,
    customers,
    satisfaction,
    revenue,
    fameGain,
    teaFameGain,
    moodSat,
    outfit,
    breakdown: {
      baseCustomers,
      fameBonus,
      ambienceBonus,
      eventBonus,
      weatherBonus,
      outfitBonus,
      customerMult,
      priceMult,
      satMod,
      ambienceSat,
      eventSat,
      outfitSat,
      moodSat,
    },
  };
}

/** 今日能否开张：未开张、体力足够。 */
export function canRunTeaSession(state) {
  if (!state || !isObj(state.tea)) return { ok: false, reason: '茶肆尚未备好' };
  if (state.tea.openedToday) return { ok: false, reason: '今日已开张，明日请早' };
  const cost = teaOpenCost();
  if ((Number(state.energy) || 0) < cost) return { ok: false, reason: `体力不足（需 ${cost}）` };
  return { ok: true };
}

function buildTeaText(preview) {
  const { menu, event, weather, customers, revenue } = preview;
  const weatherLine = {
    sunny: '日头正好',
    rain: '细雨敲瓦',
    wind: '风过州桥',
    snow: '小雪初落',
  }[weather.id] || '天色正好';
  const eventLine = event.id === 'none'
    ? '炉火轻响，茶香自得其乐'
    : `${event.name}正到好处，满座拊掌`;
  return `${weatherLine}，「${menu.name}」的香气漫过门槛。${eventLine}，${customers} 位茶客尽兴而归，柜上多了 ${revenue} 两银子。`;
}

/**
 * 开张一次：扣体力 15，按 getTeaPreview 结算银两/名望/茶肆声望，推进时辰（夜尽则日终）。
 * 启动时不校验当前地点（茶肆页可直接开张）。
 */
export function runTeaSession(state) {
  const can = canRunTeaSession(state);
  if (!can.ok) return can;

  const preview = getTeaPreview(state);
  const cost = teaOpenCost();
  const deltas = applyDeltas(state, {
    energy: -cost,
    silver: preview.revenue,
    fame: preview.fameGain,
    teaFame: preview.teaFameGain,
  });

  if (!isObj(state.today)) {
    state.today = { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: state.silver };
  }
  state.tea.openedToday = true;
  state.tea.totalSessions = (Number(state.tea.totalSessions) || 0) + 1;
  state.tea.totalRevenue = (Number(state.tea.totalRevenue) || 0) + preview.revenue;
  state.today.teaRevenue = (Number(state.today.teaRevenue) || 0) + preview.revenue;
  state.today.teaCustomers = (Number(state.today.teaCustomers) || 0) + preview.customers;
  state.today.teaSessions = (Number(state.today.teaSessions) || 0) + 1;

  const text = buildTeaText(preview);
  const gainText = describeGains({ ...deltas, silver: 0 });
  addLog(
    state,
    'tea',
    `开张迎客 · 「${preview.menu.name}」· 茶客 ${preview.customers} 位，营收 ${preview.revenue} 两${gainText === '平安无事' ? '' : `，${gainText}`}。`,
  );

  const chapters = checkChapters(state);
  const dayRes = advancePhase(state);
  let daySummary = null;
  let ending = null;
  let allChapters = chapters;
  if (dayRes) {
    daySummary = dayRes.summary;
    ending = dayRes.ending || null;
    allChapters = mergeChapterLists(chapters, dayRes.chapters);
  }
  touch(state);

  return {
    ok: true,
    tea: preview,
    deltas,
    text,
    chapters: allChapters,
    daySummary,
    ending,
  };
}

/** 设置茶单/定价/雅事（可只传要改的项）；校验合法性与茶肆等级。 */
export function setTeaSetup(state, patch = {}) {
  const p = isObj(patch) ? patch : {};
  const next = { ...(state.tea.setup || DEFAULT_TEA_SETUP) };

  if (p.menuId !== undefined) {
    const menu = MENU_MAP[p.menuId];
    if (!menu) return { ok: false, reason: '未知茶单' };
    if (menu.reqLevel > state.tea.level) {
      return { ok: false, reason: `茶单「${menu.name}」需茶肆 ${menu.reqLevel} 级` };
    }
    next.menuId = menu.id;
  }
  if (p.pricingId !== undefined) {
    const pricing = PRICING_MAP[p.pricingId];
    if (!pricing) return { ok: false, reason: '未知定价' };
    next.pricingId = pricing.id;
  }
  if (p.eventId !== undefined) {
    const event = EVENT_MAP[p.eventId];
    if (!event) return { ok: false, reason: '未知雅事' };
    if (event.reqLevel > state.tea.level) {
      return { ok: false, reason: `雅事「${event.name}」需茶肆 ${event.reqLevel} 级` };
    }
    next.eventId = event.id;
  }

  state.tea.setup = next;
  touch(state);
  return { ok: true };
}

/**
 * 升级信息。kind: 'level' | 'ambience'。
 * current/next 为当前与下一级的数值（等级或雅境重数，满级时 next 为 null）；nextName 为下一级名称。
 */
export function getUpgradeInfo(state, kind) {
  if (kind === 'level') {
    const current = clamp(Number(state.tea?.level) || 1, 1, TEA_LEVELS.length);
    // 当前等级的 upgradeCost / upgradeReq 即「升往下一级」所需（1→2 花 120 需茶肆声望 20，2→3 花 280 需 45）
    const currentInfo = TEA_LEVEL_MAP[current] || TEA_LEVELS[0];
    const nextInfo = TEA_LEVELS.find((l) => l.level === current + 1) || null;
    if (!nextInfo || currentInfo.upgradeCost == null) {
      return { kind: 'level', available: false, cost: null, nextName: null, reason: '已至最高等级', current, next: null };
    }
    const cost = currentInfo.upgradeCost;
    const reqFame = currentInfo.upgradeReq?.teaFame ?? 0;
    const teaFame = Number(state.tea?.fame) || 0;
    const reasons = [];
    if ((Number(state.silver) || 0) < cost) reasons.push(`银两不足（需 ${cost} 两）`);
    if (teaFame < reqFame) reasons.push(`茶肆声望未达 ${reqFame}`);
    const available = reasons.length === 0;
    return {
      kind: 'level',
      available,
      cost,
      nextName: nextInfo.name,
      reason: available ? '' : reasons.join('，'),
      current,
      next: nextInfo.level,
    };
  }

  if (kind === 'ambience') {
    const current = clamp(Number(state.tea?.ambience) || 1, 1, AMBIENCE_MAX);
    if (current >= AMBIENCE_MAX) {
      return { kind: 'ambience', available: false, cost: null, nextName: null, reason: '已至最高等级', current, next: null };
    }
    const next = current + 1;
    const cost = AMBIENCE_COSTS[current - 1] ?? null;
    if (cost == null) {
      return { kind: 'ambience', available: false, cost: null, nextName: null, reason: '已至最高等级', current, next: null };
    }
    const available = (Number(state.silver) || 0) >= cost;
    return {
      kind: 'ambience',
      available,
      cost,
      nextName: `雅境 ${next} 重`,
      reason: available ? '' : `银两不足（需 ${cost} 两）`,
      current,
      next,
    };
  }

  return { kind, available: false, cost: null, nextName: null, reason: '未知升级项', current: null, next: null };
}

/** 升级茶肆等级或修葺雅境：校验、扣银两、写日志（kind 'upgrade'）、checkChapters。 */
export function upgradeTea(state, kind) {
  const info = getUpgradeInfo(state, kind);
  if (!info.available) return { ok: false, reason: info.reason };

  const cost = info.cost;
  state.silver = Math.max(0, (Number(state.silver) || 0) - cost);

  if (kind === 'level') {
    state.tea.level = clamp((Number(state.tea.level) || 1) + 1, 1, TEA_LEVELS.length);
    addLog(state, 'upgrade', `茶肆升至「${info.nextName}」 · 花去 ${cost} 两。`);
  } else {
    state.tea.ambience = clamp((Number(state.tea.ambience) || 1) + 1, 1, AMBIENCE_MAX);
    addLog(state, 'upgrade', `雅境修葺至第 ${info.next} 重 · 花去 ${cost} 两。`);
  }

  const chapters = checkChapters(state);
  touch(state);
  return { ok: true, kind, cost, chapters };
}

/* ------------------------------------------------------------------ */
/* 地点切换（辅助接口；UI 也可直接改 state.location）                    */
/* ------------------------------------------------------------------ */

/** 前往某地点：需已解锁；失败返回 {ok:false, reason}。 */
export function setLocation(state, locationId) {
  const loc = LOCATION_MAP[locationId];
  if (!loc) return { ok: false, reason: '未知地点' };
  if (!(state.unlockedLocations || []).includes(locationId)) {
    return { ok: false, reason: loc.lockedText || `尚未解锁${loc.name}` };
  }
  state.location = locationId;
  touch(state);
  return { ok: true, location: { ...loc } };
}

/* ------------------------------------------------------------------ */
/* 章节（浮生卷）                                                      */
/* ------------------------------------------------------------------ */

function chapterReqMet(state, chapter) {
  const req = chapter.req || {};
  if (req.teaSessions != null && (Number(state.tea?.totalSessions) || 0) < req.teaSessions) return false;
  if (req.charm != null && getOutfitStats(state).charm < req.charm) return false;
  if (req.martial != null && state.martial < req.martial) return false;
  if (req.fame != null && state.fame < req.fame) return false;
  if (req.chivalry != null && state.chivalry < req.chivalry) return false;
  if (req.teaFame != null && (Number(state.tea?.fame) || 0) < req.teaFame) return false;
  if (req.dayMin != null && state.day < req.dayMin) return false;
  return true;
}

function grantOwnedItem(state, itemId) {
  const item = ITEM_MAP[itemId];
  if (!item) return;
  if (!isObj(state.owned)) state.owned = {};
  if (!Array.isArray(state.owned[item.slot])) state.owned[item.slot] = [];
  if (!state.owned[item.slot].includes(itemId)) state.owned[item.slot].push(itemId);
}

function applyChapterRewards(state, chapter) {
  const r = chapter.rewards || {};
  const effects = {};
  for (const key of ['silver', 'fame', 'chivalry', 'martial', 'mood', 'energy', 'teaFame']) {
    if (typeof r[key] === 'number') effects[key] = r[key];
  }
  if (Object.keys(effects).length) applyDeltas(state, effects);

  for (const itemId of r.unlockItems || []) grantOwnedItem(state, itemId);

  if (r.unlockLocation) {
    if (!Array.isArray(state.unlockedLocations)) state.unlockedLocations = [...DEFAULT_LOCATIONS];
    if (!state.unlockedLocations.includes(r.unlockLocation)) state.unlockedLocations.push(r.unlockLocation);
  }
}

/**
 * 检查并自动领取所有满足条件的章节（按 order 顺序）。每章只领一次，奖励不重复。
 * 返回新领取的章节数组。领取时写日志（kind 'chapter'）、发奖励、解锁物品/地点。
 */
export function checkChapters(state) {
  if (!Array.isArray(state.claimedChapters)) state.claimedChapters = [];
  const claimed = new Set(state.claimedChapters);
  const newly = [];

  for (const chapter of CHAPTERS) {
    if (claimed.has(chapter.id)) continue;
    if (!chapterReqMet(state, chapter)) continue;
    state.claimedChapters.push(chapter.id);
    claimed.add(chapter.id);
    applyChapterRewards(state, chapter);
    addLog(state, 'chapter', `浮生卷「${chapter.title}」达成 · ${chapter.rewardText || '落笔有痕'}。`);
    newly.push({ ...chapter });
  }

  if (newly.length) touch(state);
  return newly;
}

/** 六章进度列表：[{...chapter, status:'claimed'|'available'|'locked', progressText}]。 */
export function getChapters(state) {
  const claimed = new Set(Array.isArray(state.claimedChapters) ? state.claimedChapters : []);
  return CHAPTERS.map((chapter) => {
    let status;
    if (claimed.has(chapter.id)) status = 'claimed';
    else if (chapterReqMet(state, chapter)) status = 'available';
    else status = 'locked';
    return { ...chapter, status, progressText: chapter.reqText };
  });
}

/* ------------------------------------------------------------------ */
/* 行动                                                                */
/* ------------------------------------------------------------------ */

/** 校验 req（silver/martial/charm/fame/chivalry），返回人话原因；满足返回 ''。 */
function checkRequirements(state, req, reqText) {
  if (!isObj(req)) return '';
  const missing = [];
  for (const key of ['silver', 'martial', 'charm', 'fame', 'chivalry']) {
    if (req[key] == null) continue;
    const have = key === 'charm'
      ? getOutfitStats(state).charm
      : Number(state[key]) || 0;
    if (have < req[key]) missing.push(`需${REQ_LABELS[key]} ${req[key]}`);
  }
  if (!missing.length) return '';
  return missing.join(' · ') || reqText || '条件未满足';
}

/** 行动是否可执行。tea_open 用 canRunTeaSession，且不校验当前地点；其余校验地点、体力、req。 */
export function canPerformAction(state, actionId) {
  const action = ACTION_MAP[actionId];
  if (!action) return { ok: false, reason: '未知行动' };

  if (action.special === 'tea' || action.id === 'tea_open') return canRunTeaSession(state);

  if (action.location !== state.location) {
    const loc = LOCATION_MAP[action.location];
    return { ok: false, reason: `需先前往${loc ? loc.name : action.location}` };
  }

  const cost = action.energyCost || 0;
  if ((Number(state.energy) || 0) < cost) {
    return { ok: false, reason: `体力不足（需 ${cost}）` };
  }

  const reqReason = checkRequirements(state, action.req, action.reqText);
  if (reqReason) return { ok: false, reason: reqReason };

  return { ok: true };
}

/**
 * 执行行动：扣体力、应用 effects（busker 动态加银两）、写日志、checkChapters、推进时辰（夜尽则日终）。
 * 返回 {ok:true, action, deltas, text, chapters, daySummary, ending}；不满足返回 {ok:false, reason}。
 */
export function performAction(state, actionId) {
  const action = ACTION_MAP[actionId];
  if (!action) return { ok: false, reason: '未知行动' };
  if (action.special === 'tea' || action.id === 'tea_open') return runTeaSession(state);

  const can = canPerformAction(state, actionId);
  if (!can.ok) return can;

  // 体力消耗 + effects（busker 的赏钱由当前风华决定）
  const effectMap = {};
  if (action.energyCost) effectMap.energy = -(action.energyCost || 0);
  for (const [key, value] of Object.entries(action.effects || {})) {
    if (!(key in STAT_BOUNDS)) continue;
    effectMap[key] = (effectMap[key] || 0) + value;
  }
  let extraSilver = 0;
  if (action.special === 'busker') {
    extraSilver = 12 + Math.floor(getOutfitStats(state).charm * 0.85);
    effectMap.silver = (effectMap.silver || 0) + extraSilver;
  }
  const deltas = applyDeltas(state, effectMap);

  let text = action.resultText || `${action.name}。`;
  if (extraSilver > 0) text = `${text} 得赏钱 ${extraSilver} 两。`;

  addLog(state, 'action', `${action.name} · ${describeGains(deltas)}。`);

  const chapters = checkChapters(state);
  const dayRes = advancePhase(state);
  let daySummary = null;
  let ending = null;
  let allChapters = chapters;
  if (dayRes) {
    daySummary = dayRes.summary;
    ending = dayRes.ending || null;
    allChapters = mergeChapterLists(chapters, dayRes.chapters);
  }
  touch(state);

  return {
    ok: true,
    action,
    deltas,
    text,
    chapters: allChapters,
    daySummary,
    ending,
  };
}

/* ------------------------------------------------------------------ */
/* 悬赏                                                                */
/* ------------------------------------------------------------------ */

function findBounty(state, bountyId) {
  if (!Array.isArray(state.bounties)) return null;
  return state.bounties.find((b) => b && b.id === bountyId) || null;
}

/** 今日悬赏能否了结：存在、未了结、体力足够、req（含风华）与燕云关条件满足。 */
export function canDoBounty(state, bountyId) {
  const bounty = findBounty(state, bountyId);
  if (!bounty) return { ok: false, reason: '悬赏不存在或已过期' };
  if (bounty.done) return { ok: false, reason: '此悬赏已了结' };

  const cost = bounty.energyCost || 0;
  if ((Number(state.energy) || 0) < cost) return { ok: false, reason: `体力不足（需 ${cost}）` };

  const missing = [];
  if (bounty.requiresFrontier && !(state.unlockedLocations || []).includes('frontier')) {
    missing.push('需解锁燕云关');
  }
  const req = bounty.req || {};
  for (const key of ['martial', 'chivalry', 'charm']) {
    if (req[key] == null) continue;
    const have = key === 'charm' ? getOutfitStats(state).charm : (Number(state[key]) || 0);
    if (have < req[key]) missing.push(`需${REQ_LABELS[key]} ${req[key]}`);
  }
  if (missing.length) return { ok: false, reason: missing.join(' · ') };

  return { ok: true };
}

/**
 * 了结悬赏：校验、扣体力、应用 choice.deltas、标记 done、写日志（kind 'bounty'）、
 * checkChapters、推进时辰（可能日终）。
 */
export function resolveBounty(state, bountyId, choiceIndex) {
  const bounty = findBounty(state, bountyId);
  if (!bounty) return { ok: false, reason: '悬赏不存在或已过期' };

  const can = canDoBounty(state, bountyId);
  if (!can.ok) return can;

  const choices = Array.isArray(bounty.choices) ? bounty.choices : [];
  const index = choiceIndex;
  if (!Number.isInteger(index) || index < 0 || index >= choices.length) {
    return { ok: false, reason: '请选择应对之法' };
  }
  const choice = choices[index];

  const effectMap = { energy: -(bounty.energyCost || 0) };
  for (const [key, value] of Object.entries(choice.deltas || {})) {
    if (!(key in STAT_BOUNDS)) continue;
    effectMap[key] = (effectMap[key] || 0) + value;
  }
  const deltas = applyDeltas(state, effectMap);

  bounty.done = true;

  addLog(state, 'bounty', `悬赏「${bounty.title}」了结 · ${choice.label} · ${describeGains(deltas)}。`);

  const chapters = checkChapters(state);
  const dayRes = advancePhase(state);
  let daySummary = null;
  let ending = null;
  let allChapters = chapters;
  if (dayRes) {
    daySummary = dayRes.summary;
    ending = dayRes.ending || null;
    allChapters = mergeChapterLists(chapters, dayRes.chapters);
  }
  touch(state);

  return {
    ok: true,
    bounty,
    choice,
    outcome: {
      title: bounty.title,
      label: choice.label,
      text: choice.text,
      deltas: { ...(choice.deltas || {}) },
    },
    deltas,
    chapters: allChapters,
    daySummary,
    ending,
  };
}

/* ------------------------------------------------------------------ */
/* 结局与日终                                                          */
/* ------------------------------------------------------------------ */

function endingReqMet(ending, state, frontierUnlocked) {
  const req = ending.req || {};
  if (req.chivalry != null && state.chivalry < req.chivalry) return false;
  if (req.fame != null && state.fame < req.fame) return false;
  if (req.teaFame != null && (Number(state.tea?.fame) || 0) < req.teaFame) return false;
  if (req.martial != null && state.martial < req.martial) return false;
  if (req.frontier && !frontierUnlocked) return false;
  return true;
}

/**
 * 计算结局（不修改 state）：取满足条件的最高 priority 结局，附评分/评级/统计/日期。
 * 第 14 日结束生成结局时 state.day 已是 15，故 dayLabel/dateLabel 取 min(day, 14)，即「第 14 日 / 三月二十」。
 */
export function computeEnding(state) {
  const charm = getOutfitStats(state).charm;
  const ownedCount = getOwnedCount(state).owned;
  const chapters = Array.isArray(state.claimedChapters) ? state.claimedChapters.length : 0;
  const stats = {
    charm,
    martial: state.martial,
    fame: state.fame,
    chivalry: state.chivalry,
    teaFame: state.tea?.fame ?? 0,
    silver: state.silver,
    ownedCount,
    chapters,
  };
  const score = charm
    + stats.martial
    + stats.fame
    + stats.chivalry
    + stats.teaFame
    + Math.floor(stats.silver / 10)
    + chapters * 5
    + ownedCount * 2;
  const grade = score >= 260 ? '甲上' : score >= 210 ? '甲' : score >= 160 ? '乙' : '丙';

  const frontierUnlocked = (state.unlockedLocations || []).includes('frontier');
  const sorted = [...ENDINGS].sort((a, b) => b.priority - a.priority);
  const ending = sorted.find((e) => endingReqMet(e, state, frontierUnlocked)) || ENDING_MAP.ending_life;

  const effectiveDay = clamp(Math.floor(Number(state.day) || 1), 1, CHAPTER_DAY_LIMIT);
  const dateInfo = getDateInfo({ day: effectiveDay });

  return {
    ...ending,
    score,
    grade,
    stats,
    dayLabel: `第 ${effectiveDay} 日`,
    dateLabel: dateInfo.full,
    achievedAt: Date.now(),
  };
}

/** 关闭结局弹窗：清除 pendingEnding，标记 endingSeen（此后续写不再重复结局）。 */
export function clearEnding(state) {
  state.pendingEnding = null;
  state.endingSeen = true;
  touch(state);
  return { ok: true };
}

/**
 * 日终结算：开销 = 12 + 5×茶肆等级；扣银两（不低于 0）；写日终日志；进入次日并重置；
 * 写新日日志；checkChapters（可领 ch5/ch6）；刷新悬赏；第 14 日结束且未 endingSeen 时生成结局。
 * 返回 { summary, chapters, ending }。
 */
export function endDay(state) {
  const endedDay = state.day;
  const endedDate = getDateInfo(state);
  if (!isObj(state.today)) {
    state.today = { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: state.silver };
  }

  const expense = DAILY_EXPENSE.base + DAILY_EXPENSE.perLevel * (Number(state.tea.level) || 1);
  const teaRevenue = Number(state.today.teaRevenue) || 0;
  const teaCustomers = Number(state.today.teaCustomers) || 0;
  const silverBefore = Number(state.silver) || 0;
  const silverAfter = Math.max(0, silverBefore - expense);
  state.silver = silverAfter;
  const netTea = teaRevenue - expense;

  addLog(state, 'day', `夜尽 · 今日茶肆进账 ${teaRevenue} 两，开销 ${expense} 两，结余 ${silverAfter} 两。`);

  // 进入次日
  state.day = endedDay + 1;
  state.phase = 0;
  state.energy = 100;
  state.tea.openedToday = false;
  state.today = {
    teaRevenue: 0,
    teaCustomers: 0,
    teaSessions: 0,
    silverStart: state.silver,
  };

  const nextDate = getDateInfo(state);
  const nextWeather = getWeather(state);
  addLog(state, 'day', `第 ${state.day} 日 · ${nextWeather.name}。${nextWeather.desc}`);

  // 先检查章节（ch5 可解锁燕云关、ch6 于第 15 日达成），再刷新悬赏
  const chapters = checkChapters(state);
  state.bounties = getDailyBounties(state.day, (state.unlockedLocations || []).includes('frontier'));

  // 第 14 日结束且尚未看过结局：生成结局（续写后 endingSeen=true 不再重复）
  let ending = null;
  if (endedDay === CHAPTER_DAY_LIMIT && !state.endingSeen) {
    ending = computeEnding(state);
    state.pendingEnding = ending;
    state.lastEnding = ending;
    if (!Array.isArray(state.endingHistory)) state.endingHistory = [];
    if (!state.endingHistory.includes(ending.id)) state.endingHistory.push(ending.id);
    addLog(
      state,
      'ending',
      `十四日浮生落定 · 结局「${ending.title}」（${ending.grade}）。`,
      { day: endedDay, phaseName: '夜' },
    );
  }

  touch(state);

  const summary = {
    day: endedDay,
    dateLabel: endedDate.full,
    phaseLabel: '夜尽',
    teaRevenue,
    teaCustomers,
    expense,
    netTea,
    silverBefore,
    silverAfter,
    nextDay: state.day,
    nextDateLabel: nextDate.full,
    nextWeather,
  };

  return { summary, chapters, ending };
}

/**
 * 推进一个时辰：非夜则 phase+1；夜则调用 endDay（返回 {summary, chapters, ending}）。
 * 内部函数，供行动/悬赏/开张共用；endDay 本身单独导出便于测试。
 */
function advancePhase(state) {
  if (state.phase >= PHASES.length - 1) return endDay(state);
  state.phase += 1;
  return null;
}

/* ------------------------------------------------------------------ */
/* 衣橱操作                                                            */
/* ------------------------------------------------------------------ */

/** 购买服饰：校验、扣银两、加入 owned、自动穿上、写日志（kind 'shop'）、checkChapters。 */
export function buyItem(state, slot, itemId) {
  const item = ITEM_MAP[itemId];
  if (!item || item.slot !== slot) return { ok: false, reason: '未知物品' };

  const status = getItemStatus(state, slot, itemId);
  if (!status) return { ok: false, reason: '未知物品' };
  if (status.owned) return { ok: false, reason: '已拥有此物' };
  if (!status.canBuy) return { ok: false, reason: status.reason || '暂不可购买' };

  state.silver = Math.max(0, (Number(state.silver) || 0) - item.price);
  if (!isObj(state.owned)) state.owned = {};
  if (!Array.isArray(state.owned[slot])) state.owned[slot] = [];
  state.owned[slot].push(itemId);
  if (!isObj(state.outfit)) state.outfit = { ...DEFAULT_OUTFIT };
  state.outfit[slot] = itemId;

  addLog(state, 'shop', `在归云阁购得「${item.name}」 · 花去 ${item.price} 两，已换上。`);

  const chapters = checkChapters(state);
  touch(state);
  return { ok: true, item: { ...item }, chapters };
}

/** 穿戴已拥有的服饰（染料全部可用）：更新 outfit、checkChapters，不写日志。 */
export function equipItem(state, slot, itemId) {
  if (!isObj(state.outfit)) state.outfit = { ...DEFAULT_OUTFIT };

  if (slot === 'dye') {
    if (!DYE_MAP[itemId]) return { ok: false, reason: '未知染料' };
    state.outfit.dye = itemId;
    const chapters = checkChapters(state);
    touch(state);
    return { ok: true, chapters };
  }

  const item = ITEM_MAP[itemId];
  if (!item || item.slot !== slot) return { ok: false, reason: '未知物品' };
  const ownedList = Array.isArray(state.owned?.[slot]) ? state.owned[slot] : [];
  if (!ownedList.includes(itemId)) return { ok: false, reason: `尚未拥有「${item.name}」` };

  state.outfit[slot] = itemId;
  const chapters = checkChapters(state);
  touch(state);
  return { ok: true, chapters };
}

/** 应用预设：整套服饰均已拥有才可换；写日志（kind 'shop'）、checkChapters。缺件返回 {ok:false, reason, missing}。 */
export function applyPreset(state, presetId) {
  const preset = PRESET_MAP[presetId];
  if (!preset) return { ok: false, reason: '未知预设', missing: [] };

  const status = getPresetStatus(state).find((p) => p.id === presetId);
  if (!status || !status.available) {
    const missing = status ? status.missing : [];
    return {
      ok: false,
      reason: missing.length ? `尚缺：${missing.join('、')}` : '尚缺衣饰',
      missing,
    };
  }

  state.outfit = { ...DEFAULT_OUTFIT, ...preset.outfit };
  addLog(state, 'shop', `换上一身「${preset.name}」。`);

  const chapters = checkChapters(state);
  touch(state);
  return { ok: true, chapters };
}

/* ------------------------------------------------------------------ */
/* 存档                                                                */
/* ------------------------------------------------------------------ */

function getStorage(storage) {
  if (storage !== undefined) return storage;
  return globalThis.localStorage;
}

/** 保存存档；成功返回 true，任何异常（含无 storage）返回 false。 */
export function saveGame(state, storage) {
  try {
    if (!state || typeof state !== 'object') return false;
    const store = getStorage(storage);
    if (!store || typeof store.setItem !== 'function') return false;
    const now = Date.now();
    state.updatedAt = now;
    store.setItem(SAVE_KEY, JSON.stringify({ ...state }));
    return true;
  } catch (err) {
    return false;
  }
}

function isPlausibleSave(raw) {
  if (!isObj(raw)) return false;
  const keys = ['version', 'name', 'originId', 'day', 'phase', 'silver', 'tea', 'outfit', 'owned', 'claimedChapters', 'log'];
  return keys.some((key) => raw[key] !== undefined && raw[key] !== null);
}

function sanitizeSetup(rawSetup, level) {
  const raw = isObj(rawSetup) ? rawSetup : {};
  const menu = MENU_MAP[raw.menuId] && MENU_MAP[raw.menuId].reqLevel <= level
    ? raw.menuId
    : DEFAULT_TEA_SETUP.menuId;
  const pricing = PRICING_MAP[raw.pricingId] ? raw.pricingId : DEFAULT_TEA_SETUP.pricingId;
  const event = EVENT_MAP[raw.eventId] && EVENT_MAP[raw.eventId].reqLevel <= level
    ? raw.eventId
    : DEFAULT_TEA_SETUP.eventId;
  return { menuId: menu, pricingId: pricing, eventId: event };
}

function sanitizeEnding(raw) {
  if (!isObj(raw) || typeof raw.id !== 'string' || !ENDING_MAP[raw.id]) return null;
  const base = deepClone(ENDING_MAP[raw.id]);
  const merged = { ...base, ...raw };
  if (!isObj(merged.req)) merged.req = base.req;
  return merged;
}

function sanitizeState(raw) {
  const base = createInitialState({ name: raw.name, originId: raw.originId });
  const now = Date.now();
  const state = base;

  state.version = 1;
  state.day = toInt(raw.day, 1, 1, 999999);
  state.phase = toInt(raw.phase, 0, 0, PHASES.length - 1);
  state.silver = toInt(raw.silver, state.silver, 0, Number.MAX_SAFE_INTEGER);
  state.energy = toInt(raw.energy, 100, 0, 100);
  state.mood = toInt(raw.mood, state.mood, 0, 100);
  state.martial = toInt(raw.martial, state.martial, 0, 100);
  state.fame = toInt(raw.fame, state.fame, 0, 100);
  state.chivalry = toInt(raw.chivalry, state.chivalry, 0, 100);
  if (typeof raw.title === 'string' && raw.title.trim()) {
    state.title = Array.from(raw.title.trim()).slice(0, 20).join('');
  }

  // 茶肆
  const rawTea = isObj(raw.tea) ? raw.tea : {};
  const teaLevel = toInt(rawTea.level, 1, 1, TEA_LEVELS.length);
  state.tea = {
    level: teaLevel,
    ambience: toInt(rawTea.ambience, 1, 1, AMBIENCE_MAX),
    fame: toInt(rawTea.fame, state.tea.fame, 0, 100),
    openedToday: rawTea.openedToday === true,
    setup: sanitizeSetup(rawTea.setup, teaLevel),
    totalSessions: toInt(rawTea.totalSessions, 0, 0, 999999),
    totalRevenue: toInt(rawTea.totalRevenue, 0, 0, Number.MAX_SAFE_INTEGER),
  };

  // 今日统计
  const rawToday = isObj(raw.today) ? raw.today : {};
  state.today = {
    teaRevenue: toInt(rawToday.teaRevenue, 0, 0, Number.MAX_SAFE_INTEGER),
    teaCustomers: toInt(rawToday.teaCustomers, 0, 0, 999999),
    teaSessions: toInt(rawToday.teaSessions, 0, 0, 99),
    silverStart: toInt(rawToday.silverStart, state.silver, 0, Number.MAX_SAFE_INTEGER),
  };

  // 已拥有：初始服饰兜底 + 合法服饰；染料全部可用
  const rawOwned = isObj(raw.owned) ? raw.owned : {};
  state.owned = {};
  for (const slot of CLOTHING_SLOTS) {
    const validIds = WARDROBE[slot].map((i) => i.id);
    const rawList = Array.isArray(rawOwned[slot]) ? rawOwned[slot] : [];
    const list = [];
    for (const id of STARTER_OWNED[slot]) list.push(id);
    for (const id of rawList) {
      if (validIds.includes(id) && !list.includes(id)) list.push(id);
    }
    state.owned[slot] = list;
  }
  state.owned.dye = DYES.map((d) => d.id);

  // 穿搭：兜底为初始穿搭；未拥有/未知的部件回退默认
  const rawOutfit = isObj(raw.outfit) ? raw.outfit : {};
  const outfit = { ...DEFAULT_OUTFIT };
  for (const slot of CLOTHING_SLOTS) {
    const id = rawOutfit[slot];
    const item = ITEM_MAP[id];
    if (item && item.slot === slot && state.owned[slot].includes(id)) outfit[slot] = id;
  }
  outfit.dye = DYE_MAP[rawOutfit.dye] ? rawOutfit.dye : DEFAULT_OUTFIT.dye;
  state.outfit = outfit;

  // 已解锁地点
  const validLocIds = LOCATIONS.map((l) => l.id);
  const rawLocs = Array.isArray(raw.unlockedLocations) ? raw.unlockedLocations : [];
  const locs = [...DEFAULT_LOCATIONS];
  for (const id of rawLocs) {
    if (validLocIds.includes(id) && !locs.includes(id)) locs.push(id);
  }
  state.unlockedLocations = locs;

  // 已领取章节：保留原领取顺序、去重并过滤非法 id；补齐章节奖励的服饰/地点（不重复发银两等）
  // （领取顺序可能不是 order 顺序：例如先达成 ch3/ch4，后达成 ch2）
  const rawClaimed = Array.isArray(raw.claimedChapters) ? raw.claimedChapters : [];
  state.claimedChapters = [];
  const seenClaimed = new Set();
  for (const id of rawClaimed) {
    const chapter = CHAPTER_MAP[id];
    if (!chapter || seenClaimed.has(id)) continue;
    seenClaimed.add(id);
    state.claimedChapters.push(chapter.id);
    for (const itemId of chapter.rewards?.unlockItems || []) grantOwnedItem(state, itemId);
    const loc = chapter.rewards?.unlockLocation;
    if (loc && !state.unlockedLocations.includes(loc)) state.unlockedLocations.push(loc);
  }

  // 地点
  const rawLocation = raw.location;
  state.location = validLocIds.includes(rawLocation) && state.unlockedLocations.includes(rawLocation)
    ? rawLocation
    : 'tea';

  // 悬赏：按模板补全；缺失/非法则按当日重新生成
  state.bounties = [];
  if (Array.isArray(raw.bounties)) {
    const seen = new Set();
    for (const entry of raw.bounties) {
      if (!isObj(entry) || typeof entry.id !== 'string') continue;
      const template = BOUNTY_MAP[entry.id];
      if (!template || seen.has(entry.id)) continue;
      seen.add(entry.id);
      state.bounties.push({ ...deepClone(template), done: entry.done === true });
    }
  }
  if (!state.bounties.length) {
    state.bounties = getDailyBounties(state.day, state.unlockedLocations.includes('frontier'));
  }

  // 日志：校验字段、截断到 80 条（最新在末尾）；缺失则沿用初始日志
  if (Array.isArray(raw.log)) {
    const entries = [];
    for (const entry of raw.log) {
      if (!isObj(entry)) continue;
      const text = typeof entry.text === 'string' ? entry.text : '';
      if (!text) continue;
      entries.push({
        day: toInt(entry.day, state.day, 1, 999999),
        phaseName: typeof entry.phaseName === 'string' ? entry.phaseName : '晨',
        kind: typeof entry.kind === 'string' ? entry.kind : 'story',
        text,
      });
    }
    state.log = entries.slice(-LOG_LIMIT);
  }

  // 结局相关
  state.endingSeen = raw.endingSeen === true;
  state.endingHistory = [];
  if (Array.isArray(raw.endingHistory)) {
    for (const id of raw.endingHistory) {
      if (ENDING_MAP[id] && !state.endingHistory.includes(id)) state.endingHistory.push(id);
    }
  }
  state.pendingEnding = sanitizeEnding(raw.pendingEnding);
  state.lastEnding = sanitizeEnding(raw.lastEnding);

  // 设置与时间戳
  state.settings = { sound: isObj(raw.settings) ? raw.settings.sound !== false : true };
  state.createdAt = Number.isFinite(Number(raw.createdAt)) ? Math.round(Number(raw.createdAt)) : now;
  state.updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Math.round(Number(raw.updatedAt)) : state.createdAt;

  return state;
}

/**
 * 读取存档：JSON 解析失败/结构非法返回 null；缺字段按默认值兼容补全（并做数值区间校验）。
 * 返回的 state 与刚 saveGame 保存的状态深度一致（除被补全的字段外）。
 */
export function loadGame(storage) {
  try {
    const store = getStorage(storage);
    if (!store || typeof store.getItem !== 'function') return null;
    const raw = store.getItem(SAVE_KEY);
    if (typeof raw !== 'string' || !raw) return null;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return null;
    }
    if (!isPlausibleSave(parsed)) return null;
    return sanitizeState(parsed);
  } catch (err) {
    return null;
  }
}

/** 删除存档；成功返回 true，容错返回 false。 */
export function clearSave(storage) {
  try {
    const store = getStorage(storage);
    if (!store || typeof store.removeItem !== 'function') return false;
    store.removeItem(SAVE_KEY);
    return true;
  } catch (err) {
    return false;
  }
}

/* 供 UI / 测试引用的数据快捷表（避免各处重复 import 常量） */
export { ORIGINS, ORIGIN_MAP, ENDINGS, ENDING_MAP, CHAPTERS, CHAPTER_MAP, ACTIONS, ACTION_MAP, BOUNTIES, BOUNTY_MAP, LOCATIONS, LOCATION_MAP, SLOT_META, TEA_LEVELS, TEA_LEVEL_MAP, MENUS, PRICINGS, EVENTS, PRESETS, DYES, WARDROBE, ALL_ITEMS, ITEM_MAP, DEFAULT_OUTFIT, STARTER_OWNED } from './data.js';
