// 《武侠的日常》· v2 长卷引擎（世界 / 月回合 / 好感忠诚 / 恋爱吃醋 / 风闻 / 势力称帝 / 继承 / 本纪结局 / 存档）
// 纯 JS：不触碰 DOM；随机数使用 state.v2.rngState 的确定性 LCG，全部可复现。
// 依赖：./content.js（静态内容）、../game.js（旧入世卷状态与茶肆预览）。

import {
  OUTFIT_KEYS, GENDERS, GENDER_LABEL, ORIGINS, ORIGIN_MAP, TALENTS, FLAWS, SECRETS,
  TALENT_MAP, FLAW_MAP, SECRET_MAP, DEFAULT_NAMES, SURNAMES, MALE_GIVEN, FEMALE_GIVEN,
  INITIAL_RELATION_POOL, FACTIONS, FACTION_MAP, CORE_NPCS, CORE_MAP, ARCHETYPES,
  LONGLIFE_ACTIONS, ENDINGS, ENDING_MAP, INITIAL_GOSSIP, GOSSIP_CATEGORIES, LONG_OPENING,
  POWER_PATH_DESC, MONTH_NAMES, SEASONS, LONG_START_MONTH, SAVE_KEY_V2,
  FACTION_RANK_REQS, PROPERTIES, PROPERTY_MAP,
} from './content.js';
import {
  createInitialState as createOldState,
  getTeaPreview as getOldTeaPreview,
  getOutfitStats as getOldOutfitStats,
} from '../game.js';
import { DYES } from '../data.js';
import { PERSONAL_ROUTES } from './routes.js';

export {
  OUTFIT_KEYS, GENDERS, GENDER_LABEL, ORIGINS, ORIGIN_MAP, TALENTS, FLAWS, SECRETS,
  DEFAULT_NAMES, FACTIONS, FACTION_MAP, CORE_NPCS, CORE_MAP, ENDINGS, ENDING_MAP,
  LONGLIFE_ACTIONS, INITIAL_GOSSIP, SAVE_KEY_V2, LONG_OPENING,
  FACTION_RANK_REQS, PROPERTIES, PROPERTY_MAP, PERSONAL_ROUTES,
};

/* ================================================================== */
/* 一、基础工具                                                        */
/* ================================================================== */

const PLAYER_ID = 'player';
const GENDERS_IDS = ['female', 'male'];
const OLD_STAT_KEYS = ['silver', 'mood', 'fame', 'chivalry', 'martial'];
const STAT_MAX = 100;

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function toInt(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return clamp(Math.round(n), min, max);
}

function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}

function sanitizeName(name) {
  if (typeof name !== 'string') return '沈听澜';
  const trimmed = name.trim();
  if (!trimmed) return '沈听澜';
  return Array.from(trimmed).slice(0, 8).join('');
}

function cnNumber(n) {
  const value = Math.max(0, Math.floor(Number(n) || 0));
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (value < 10) return digits[value];
  if (value < 20) return `十${value % 10 ? digits[value % 10] : ''}`;
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const ones = value % 10;
    return `${digits[tens]}十${ones ? digits[ones] : ''}`;
  }
  return String(value);
}

/* ---------- 确定性随机（LCG，状态存于 state.v2.rngState） ---------- */

function rngNext(holder) {
  holder.v2.rngState = (Math.imul(holder.v2.rngState >>> 0, 1664525) + 1013904223) >>> 0;
  return holder.v2.rngState / 4294967296;
}

function rngInt(holder, min, max) {
  if (max <= min) return min;
  return min + Math.floor(rngNext(holder) * (max - min + 1));
}

function rngPick(holder, arr) {
  return arr[Math.floor(rngNext(holder) * arr.length)];
}

function rngChance(holder, p) {
  return rngNext(holder) < p;
}

function rngPickWeighted(holder, arr, weightOf) {
  let total = 0;
  for (const item of arr) total += Math.max(0, weightOf(item));
  if (total <= 0) return arr[0];
  let roll = rngNext(holder) * total;
  for (const item of arr) {
    roll -= Math.max(0, weightOf(item));
    if (roll <= 0) return item;
  }
  return arr[arr.length - 1];
}

/* ---------- 月份 ---------- */

function monthInfoFor(monthIndex) {
  const abs = (LONG_START_MONTH - 1) + Math.max(0, Math.floor(Number(monthIndex) || 0));
  const year = Math.floor(abs / 12) + 1;
  const month = (abs % 12) + 1;
  const monthName = MONTH_NAMES[month - 1];
  return {
    year,
    month,
    monthName,
    season: SEASONS[month - 1],
    label: `长卷${cnNumber(year)}年 · ${monthName}`,
    shortLabel: `${monthName}`,
  };
}

export function getMonthInfo(state) {
  const v2 = state && state.v2 ? state.v2 : {};
  const info = monthInfoFor(v2.monthIndex || 0);
  return {
    monthIndex: Math.max(0, Math.floor(Number(v2.monthIndex) || 0)),
    year: info.year,
    month: info.month,
    monthName: info.monthName,
    label: info.label,
    season: info.season,
    energy: Number.isFinite(Number(v2.energy)) ? Number(v2.energy) : 16,
    maxEnergy: Number.isFinite(Number(v2.maxEnergy)) ? Number(v2.maxEnergy) : 16,
    restUsed: v2.restUsedThisMonth === true,
    stage: state.stage || 'rushi',
  };
}

function monthLabelOf(state) {
  return monthInfoFor(state.v2.monthIndex || 0).label;
}

/* ---------- 日志 ---------- */

function addV2Log(state, kind, title, text) {
  const monthInfo = getMonthInfo(state);
  if (!Array.isArray(state.v2.log)) state.v2.log = [];
  const entry = {
    monthIndex: state.v2.monthIndex || 0,
    monthLabel: monthInfo.label,
    title: String(title || ''),
    text: String(text || ''),
    kind: String(kind || 'long'),
  };
  state.v2.log.push(entry);
  while (state.v2.log.length > 160) state.v2.log.shift();
  // 同步追加旧手札日志（Lead 要求：长卷日志也进旧 state.log 兜底）
  if (!Array.isArray(state.log)) state.log = [];
  state.log.push({
    day: state.day || 15,
    phaseName: '长卷',
    kind: 'long',
    text: `【${monthInfo.label}】${title}${text ? `：${text}` : ''}`,
  });
  while (state.log.length > 80) state.log.shift();
  return entry;
}

/* ---------- NPC 查找 ---------- */

function getNpc(state, npcId) {
  if (!state || !state.v2 || !state.v2.world || !Array.isArray(state.v2.world.npcs)) return null;
  if (typeof npcId !== 'string') return null;
  return state.v2.world.npcs.find((n) => n && n.id === npcId) || null;
}

function aliveNpcs(state) {
  return state.v2.world.npcs.filter((n) => n && n.alive);
}

function npcNameMap(state) {
  const map = new Map();
  for (const n of state.v2.world.npcs) if (n && n.id) map.set(n.id, n.name);
  return map;
}

function factionNameOf(factionId) {
  const f = factionId ? FACTION_MAP[factionId] : null;
  return f ? f.name : '无门无派';
}

function factionOf(state, factionId) {
  return (state.v2.world.factions || []).find((f) => f.id === factionId) || null;
}

function npcMapByFaction(state, factionId) {
  return state.v2.world.npcs.filter((n) => n && n.factionId === factionId);
}

/* ---------- 姓名生成 ---------- */

function uniqueNpcName(state, surname, gender, taken) {
  const given = gender === 'male' ? MALE_GIVEN : FEMALE_GIVEN;
  const used = taken || new Set(state.v2.world.npcs.map((n) => n.name));
  for (let attempt = 0; attempt < 40; attempt++) {
    const g = rngPick(state, given);
    const name = `${surname}${g}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  // 兜底：加一个不显眼的字
  const fallback = `${surname}${rngPick(state, given)}${rngPick(state, ['之', '安', '宁', '远', '和'])}`;
  used.add(fallback);
  return fallback;
}

function playerSurname(state) {
  const name = state.name || '沈听澜';
  return Array.from(name)[0] || '沈';
}

/* ================================================================== */
/* 二、出身 / 天赋 / 心结 / 秘密 的静态辅助                            */
/* ================================================================== */

function originById(originId) {
  return ORIGIN_MAP[originId] || null;
}

function makeTraitObject(kind, def) {
  return { id: def.id, name: def.name, desc: def.desc, kind };
}

function buildProfileTraits(traitIds, flawId) {
  const out = [];
  for (const id of traitIds || []) {
    if (TALENT_MAP[id]) out.push(makeTraitObject('talent', TALENT_MAP[id]));
  }
  if (FLAW_MAP[flawId]) out.push(makeTraitObject('flaw', FLAW_MAP[flawId]));
  return out;
}

/** 把天赋/心结/秘密/出身的 effects & flags 应用到 state（初始创建 / 继承新角色时用）。 */
function applyCreationEffects(state, { origin, traitIds, flawId, secretId }) {
  const player = state.v2.player;
  const defs = [];
  if (origin) defs.push({ effects: origin.stats ? null : null, flags: origin.flags || {}, origin: true });
  for (const id of traitIds || []) if (TALENT_MAP[id]) defs.push({ effects: TALENT_MAP[id].effects || {}, flags: TALENT_MAP[id].flags || {} });
  if (FLAW_MAP[flawId]) defs.push({ effects: FLAW_MAP[flawId].effects || {}, flags: FLAW_MAP[flawId].flags || {} });
  if (SECRET_MAP[secretId]) defs.push({ effects: SECRET_MAP[secretId].effects || {}, flags: SECRET_MAP[secretId].flags || {} });

  for (const def of defs) {
    if (def.origin) continue;
    for (const [key, delta] of Object.entries(def.effects || {})) {
      if (!Number.isFinite(Number(delta))) continue;
      if (OLD_STAT_KEYS.includes(key)) {
        state[key] = clamp((Number(state[key]) || 0) + Number(delta), 0, STAT_MAX);
      } else if (key === 'influence' || key === 'leadership' || key === 'health') {
        player[key] = clamp((Number(player[key]) || 0) + Number(delta), 0, STAT_MAX);
      }
    }
    for (const [k, v] of Object.entries(def.flags || {})) {
      if (k === 'romanceBonus') player.flags.romanceBonus = (Number(player.flags.romanceBonus) || 0) + Number(v || 0);
      else player.flags[k] = v;
    }
  }
  if (origin && origin.flags) {
    for (const [k, v] of Object.entries(origin.flags)) player.flags[k] = v;
  }
}

/* ================================================================== */
/* 三、NPC 构造与生成                                                  */
/* ================================================================== */

function emptyRelations() {
  return {
    parentIds: [], childIds: [], siblingIds: [], spouseIds: [], partnerIds: [], loverIds: [],
    crushIds: [], exIds: [], friendIds: [], rivalIds: [], enemyIds: [], masterIds: [],
    discipleIds: [], guardianIds: [], wardIds: [], superiorIds: [], subordinateIds: [],
  };
}

function normalizeRelations(rel) {
  const out = emptyRelations();
  if (isObj(rel)) {
    for (const key of Object.keys(out)) {
      if (Array.isArray(rel[key])) out[key] = rel[key].filter((x) => typeof x === 'string');
    }
  }
  return out;
}

const CORE_PSY = {
  core_pei_zhaoye: [72, 46, 42], core_gu_qinglan: [44, 52, 46], core_shen_yanzhou: [58, 40, 38],
  core_su_wantang: [48, 56, 52], core_liu_jinghong: [34, 62, 56], core_xiao_yunqi: [54, 56, 50],
  core_lu_chenbi: [66, 40, 40], core_song_zhiwei: [70, 44, 46], core_tuoba_yue: [60, 52, 54],
  core_bai_hemian: [38, 36, 34], core_wen_ruhui: [44, 42, 40], core_ye_hongxiao: [56, 66, 62],
  core_jinghe: [80, 48, 46], core_shen_lingyi: [74, 44, 42], core_xiao_mingtang: [70, 42, 44],
  core_shen_chongli: [60, 50, 46], core_pei_zhenshan: [48, 56, 58], core_chu_wentian: [54, 56, 58],
  core_gu_changgeng: [48, 50, 52], core_su_wenqi: [44, 60, 60], core_lu_hongsheng: [64, 46, 44],
  core_song_huaijin: [58, 50, 48], core_xiao_lie: [48, 54, 58], core_tuoba_shuo: [68, 46, 48],
  core_gao_rang: [40, 40, 38], core_yan_songxue: [54, 44, 46], core_yun_hengwu: [44, 36, 40],
  core_huo_qingfeng: [58, 56, 60],
};

function baseNpc(overrides = {}) {
  const npc = {
    id: '', name: '', gender: 'female', age: 20, birthMonth: 1, isCore: false, alive: true,
    origin: '寒门', originId: 'origin_hanmen', classTier: 1, factionId: null, factionName: '无门无派',
    job: '市井百姓', rankTitle: '', identity: '市井百姓', outfitKey: 'commoner',
    might: 20, wit: 20, charm: 20, health: 80, influence: 5, wealth: 10,
    traits: [], bio: '',
    secret: { id: 'secret_none', name: '不为人知', desc: '此人似乎没有什么秘密。' }, secretKnown: false,
    appearance: { seed: 0, skin: 'warm', hair: 'black', hairStyle: 'bun', eye: 'dark', face: 'oval', accent: 'none' },
    relations: emptyRelations(),
    affection: null, affectionTier: '陌生', jealousy: 0, possessiveness: 50, security: 50, trust: 30,
    loyalty: null, isRuler: false, isEmperor: false, positionTitle: null, isHeir: false,
    pregnant: null, metPlayer: false, deathMonth: null, flags: {},
  };
  Object.assign(npc, overrides);
  npc.relations = normalizeRelations(overrides.relations);
  npc.flags = { ...(overrides.flags || {}) };
  npc.appearance = { ...{ seed: 0, skin: 'warm', hair: 'black', hairStyle: 'bun', eye: 'dark', face: 'oval', accent: 'none' }, ...(overrides.appearance || {}) };
  npc.secret = { ...(overrides.secret || npc.secret) };
  npc.traits = Array.isArray(overrides.traits) ? [...overrides.traits] : [];
  if (npc.age >= 18) {
    if (npc.affection == null) npc.affection = 15;
  } else {
    npc.affection = null;
    npc.affectionTier = '陌生';
  }
  return npc;
}

const ORIGIN_NAME_TO_ID = {
  寒门: 'origin_hanmen', 市井: 'origin_hanmen', 书香: 'origin_shuxiang', 世家: 'origin_shijia',
  军户: 'origin_junhu', 商贾: 'origin_shanggu', 江湖: 'origin_jianghu', 边关: 'origin_bianguan',
  宗室: 'origin_zongshi', 罪臣之后: 'origin_zuichen',
};

const SKIN_POOL = ['fair', 'warm', 'tan', 'pale'];
const HAIR_POOL = ['black', 'black', 'ink', 'brown'];
const HAIRSTYLE_POOL = ['bun', 'pony', 'loose', 'topknot', 'braid', 'short', 'twin'];
const EYE_POOL = ['dark', 'dark', 'amber', 'grey', 'brown'];
const FACE_POOL = ['oval', 'oval', 'sharp', 'round', 'long'];
const ACCENT_POOL = ['none', 'none', 'none', 'none', 'scar', 'mark', 'earring', 'veil'];

const GEN_TRAIT_POOL = [
  '爽朗', '沉静', '嘴硬心软', '爱较真', '贪杯', '护短', '认生', '爱笑', '记仇', '心细',
  '胆小', '耿直', '八面玲珑', '抠门', '勤快', '懒散', '重情', '多疑', '爱美', '好面子',
  '脾气急', '慢性子', '爱听说书', '嗜甜', '怕黑', '嘴甜', '寡言', '好胜', '惜命', '重诺',
];

function randomAppearance(holder, age) {
  const hair = age >= 62 ? rngPick(holder, ['white', 'white', 'grey']) : age >= 46 ? rngPick(holder, ['grey', 'black', 'black']) : rngPick(holder, HAIR_POOL);
  return {
    seed: rngInt(holder, 0, 9999),
    skin: rngPick(holder, SKIN_POOL),
    hair,
    hairStyle: rngPick(holder, HAIRSTYLE_POOL),
    eye: rngPick(holder, EYE_POOL),
    face: rngPick(holder, FACE_POOL),
    accent: age >= 40 ? rngPick(holder, ['none', 'none', 'scar', 'mark']) : rngPick(holder, ACCENT_POOL),
  };
}

function coreToNpc(state, core) {
  const psy = CORE_PSY[core.id] || [50, 50, 45];
  const npc = baseNpc({
    id: core.id,
    name: core.name,
    gender: core.gender,
    age: core.age,
    birthMonth: core.birthMonth,
    isCore: true,
    alive: true,
    origin: core.origin,
    originId: ORIGIN_NAME_TO_ID[core.origin] || 'origin_hanmen',
    classTier: core.classTier,
    factionId: core.factionId || null,
    factionName: factionNameOf(core.factionId),
    job: core.job,
    rankTitle: core.rankTitle || '',
    identity: core.identity || core.job,
    outfitKey: OUTFIT_KEYS.includes(core.outfitKey) ? core.outfitKey : 'commoner',
    might: core.might, wit: core.wit, charm: core.charm, health: core.health,
    influence: core.influence, wealth: core.wealth,
    traits: [...(core.traits || [])],
    bio: core.bio || '',
    secret: core.secret ? { ...core.secret } : undefined,
    appearance: { ...(core.appearance || {}) },
    relations: normalizeRelations(core.relations),
    affection: core.age >= 18 ? 18 : null,
    affectionTier: '陌生',
    jealousy: 0,
    possessiveness: psy[0], security: psy[1], trust: psy[2],
    loyalty: null,
    isRuler: false,
    isEmperor: false,
    positionTitle: null,
    isHeir: false,
    pregnant: null,
    metPlayer: false,
    deathMonth: null,
    flags: { ...(core.flags || {}) },
  });
  if (npc.flags.emperor) {
    npc.isEmperor = true;
    npc.isRuler = true;
    npc.positionTitle = '景和帝';
  }
  return npc;
}

function childOutfitKey(parent) {
  if (!parent) return 'commoner';
  if (parent.outfitKey === 'royal' || parent.outfitKey === 'emperor' || parent.outfitKey === 'empress') return 'royal';
  const f = parent.factionId;
  if (f === 'faction_hanshan' || f === 'faction_wulinmeng') return 'disciple';
  if (f === 'faction_chaotang') return 'scholar';
  if (f === 'faction_beijing') return 'northerner';
  if (f === 'faction_yaowang') return 'doctor';
  if (parent.outfitKey === 'noble') return 'noble';
  return 'commoner';
}

/** 18 岁成年礼：把小孩版身份服/职业换成成人版。 */
function growUpNpc(state, npc, silent = false) {
  const f = npc.factionId ? FACTION_MAP[npc.factionId] : null;
  if (npc.outfitKey === 'royal') {
    npc.job = npc.job === '孩童' ? '宗室子弟' : npc.job;
    npc.identity = npc.identity === '孩童' ? '宗室子弟' : npc.identity;
  } else if (f) {
    if (f.type === 'sect' || f.type === 'alliance') {
      npc.outfitKey = npc.classTier >= 4 ? 'sect' : 'disciple';
      if (npc.job === '孩童') { npc.job = f.type === 'alliance' ? '盟下门人' : '门派弟子'; npc.identity = `${f.name}${npc.job}`; }
    } else if (f.type === 'court') {
      npc.outfitKey = npc.classTier >= 4 ? 'official' : 'scholar';
      if (npc.job === '孩童') { npc.job = '书生'; npc.identity = '官宦子弟'; }
    } else if (f.type === 'army') {
      npc.outfitKey = 'guard';
      if (npc.job === '孩童') { npc.job = '士卒'; npc.identity = `${f.name}士卒`; }
    } else if (f.type === 'gang') {
      npc.outfitKey = 'boatman';
      if (npc.job === '孩童') { npc.job = '帮众'; npc.identity = `${f.name}帮众`; }
    } else if (f.type === 'chamber') {
      npc.outfitKey = npc.classTier >= 3 ? 'merchant' : 'commoner';
      if (npc.job === '孩童') { npc.job = '伙计'; npc.identity = '商号伙计'; }
    } else if (f.type === 'guard') {
      npc.outfitKey = 'guard';
      if (npc.job === '孩童') { npc.job = '捕快'; npc.identity = `${f.name}捕快`; }
    } else if (f.type === 'foreign') {
      npc.outfitKey = 'northerner';
      if (npc.job === '孩童') { npc.job = '随从'; npc.identity = '北境随从'; }
    } else if (f.id === 'faction_yaowang') {
      npc.outfitKey = 'doctor';
      if (npc.job === '孩童') { npc.job = '药童'; npc.identity = '药王谷药童'; }
    }
  } else if (npc.job === '孩童') {
    npc.job = npc.classTier >= 4 ? '世家子弟' : '市井百姓';
    npc.identity = npc.job;
    npc.outfitKey = npc.classTier >= 4 ? 'noble' : 'commoner';
  }
  if (npc.job === '孩童' || !npc.job) { npc.job = '市井百姓'; npc.identity = '市井百姓'; }
  if (!npc.rankTitle && f) npc.rankTitle = f.memberTitle || '';
  if (npc.age >= 46) npc.flags.elder = true;
  if (!silent && npc.age === 18) {
    npc.flags.adultCeremonyMonth = state.v2.monthIndex;
  }
}

function generateNpc(state, opts = {}) {
  const arch = opts.archetype || rngPickWeighted(state, ARCHETYPES, (a) => a.weight);
  const gender = arch.gender || rngPick(state, GENDERS_IDS);
  const ageMin = opts.ageMin != null ? opts.ageMin : arch.ageRange[0];
  const ageMax = opts.ageMax != null ? opts.ageMax : arch.ageRange[1];
  const age = rngInt(state, ageMin, ageMax);
  const originKey = rngPick(state, arch.origin || ['寒门']);
  const originId = ORIGIN_NAME_TO_ID[originKey] || 'origin_hanmen';
  let factionId = arch.factions ? rngPick(state, arch.factions) : null;
  if (opts.factionId !== undefined) factionId = opts.factionId;
  const surname = rngPick(state, SURNAMES);
  const name = uniqueNpcName(state, surname, gender);
  const might = rngInt(state, arch.might[0], arch.might[1]);
  const wit = rngInt(state, arch.wit[0], arch.wit[1]);
  const charm = rngInt(state, arch.charm[0], arch.charm[1]);
  const wealth = rngInt(state, arch.wealth[0], arch.wealth[1]);
  const influenceBase = [0, 8, 14, 26, 42][clamp(arch.classTier, 1, 5) - 1] || 8;
  const influence = clamp(influenceBase + rngInt(state, -4, 8), 1, 90);
  const traits = [];
  const traitPool = [...GEN_TRAIT_POOL];
  const traitCount = rngInt(state, 1, 2);
  for (let i = 0; i < traitCount; i++) {
    const t = rngPick(state, traitPool);
    traitPool.splice(traitPool.indexOf(t), 1);
    traits.push(t);
  }
  const secretDef = rngPick(state, SECRETS);
  const npc = baseNpc({
    id: `npc_${state.v2.world.nextNpcId++}`,
    name,
    gender,
    age,
    birthMonth: rngInt(state, 1, 12),
    isCore: false,
    alive: true,
    origin: originKey,
    originId,
    classTier: arch.classTier,
    factionId,
    factionName: factionNameOf(factionId),
    job: arch.job,
    rankTitle: '',
    identity: arch.identity,
    outfitKey: OUTFIT_KEYS.includes(arch.outfitKey) ? arch.outfitKey : 'commoner',
    might, wit, charm,
    health: clamp(rngInt(state, 72, 98) + (age >= 46 ? -8 : 0), 40, 100),
    influence,
    wealth,
    traits,
    bio: `${originKey}出身，${arch.identity}。${traits.join('，')}。`,
    secret: { id: secretDef.id, name: secretDef.name, desc: secretDef.desc },
    appearance: randomAppearance(state, age),
    affection: age >= 18 ? rngInt(state, 6, 16) : null,
    jealousy: 0,
    possessiveness: rngInt(state, 20, 80),
    security: rngInt(state, 30, 70),
    trust: rngInt(state, 20, 55),
    loyalty: null,
    flags: age < 15 ? { child: true } : {},
  });
  if (age >= 46) npc.flags.elder = true;
  if (age >= 60) npc.flags.aged = true;
  state.v2.world.npcs.push(npc);
  return npc;
}

function symmetrizeRelations(state, pairs) {
  for (const [aKey, bKey] of pairs) {
    for (const npc of state.v2.world.npcs) {
      const targets = npc.relations[aKey];
      if (!targets || !targets.length) continue;
      for (const targetId of targets) {
        const other = getNpc(state, targetId);
        if (!other) continue;
        if (!other.relations[bKey].includes(npc.id)) other.relations[bKey].push(npc.id);
      }
    }
  }
}

function generateWorld(state) {
  const world = state.v2.world;
  world.npcs = [];

  // 1) 28 核心
  for (const core of CORE_NPCS) world.npcs.push(coreToNpc(state, core));
  symmetrizeRelations(state, [
    ['parentIds', 'childIds'], ['childIds', 'parentIds'], ['siblingIds', 'siblingIds'],
    ['spouseIds', 'spouseIds'], ['masterIds', 'discipleIds'], ['discipleIds', 'masterIds'],
    ['guardianIds', 'wardIds'], ['wardIds', 'guardianIds'], ['friendIds', 'friendIds'],
    ['enemyIds', 'enemyIds'], ['rivalIds', 'rivalIds'], ['superiorIds', 'subordinateIds'],
    ['subordinateIds', 'superiorIds'],
  ]);

  // 2) 302 生成居民
  for (let i = 0; i < 302; i++) generateNpc(state);

  // 3) 居民家庭：给部分未成年居民配父母（含同性伴侣，由同心契得子）
  const generatedAdults = world.npcs.filter((n) => !n.isCore && n.age >= 18 && n.age <= 45 && n.relations.spouseIds.length === 0);
  const minors = world.npcs.filter((n) => !n.isCore && n.age < 18);
  const takenNames = new Set(world.npcs.map((n) => n.name));
  const adultPool = [...generatedAdults];
  let familyCount = 0;
  for (const minor of minors) {
    if (familyCount >= 34 || adultPool.length < 2) break;
    if (!rngChance(state, 0.78)) continue;
    // 选父/母：40% 同性伴侣（同心契），否则异性
    const first = rngPick(state, adultPool);
    let second = adultPool.find((a) => a.id !== first.id && (rngChance(state, 0.42) ? a.gender === first.gender : a.gender !== first.gender));
    if (!second) second = adultPool.find((a) => a.id !== first.id);
    if (!second) continue;
    // 从可用池移除
    for (const p of [first, second]) {
      const idx = adultPool.indexOf(p);
      if (idx >= 0) adultPool.splice(idx, 1);
    }
    first.relations.spouseIds.push(second.id);
    second.relations.spouseIds.push(first.id);
    first.flags.marriedBefore = true;
    second.flags.marriedBefore = true;
    // 重命名孩子随父/母姓（取 first 的姓）
    const surname = Array.from(first.name)[0];
    const oldName = minor.name;
    // 释放旧名并生成新名
    takenNames.delete(oldName);
    const newName = uniqueNpcName(state, surname, minor.gender, takenNames);
    minor.name = newName;
    minor.relations.parentIds = [first.id, second.id];
    first.relations.childIds.push(minor.id);
    second.relations.childIds.push(minor.id);
    minor.origin = first.origin;
    minor.originId = first.originId;
    minor.factionId = first.factionId || second.factionId || null;
    minor.factionName = factionNameOf(minor.factionId);
    minor.classTier = Math.max(first.classTier, second.classTier);
    minor.outfitKey = childOutfitKey(first.factionId === minor.factionId || !second.factionId ? first : second);
    minor.flags.parentFaction = minor.factionId;
    minor.bio = `${minor.origin}出身，${first.name}与${second.name}之子/女。${minor.traits.join('，')}。`;
    familyCount += 1;
  }
  // 同一对父母的孩子互记兄弟姐妹
  for (const npc of world.npcs) {
    if (npc.isCore || !npc.relations.parentIds.length) continue;
    const key = [...npc.relations.parentIds].sort().join('|');
    const siblings = world.npcs.filter((n) => !n.isCore && [...n.relations.parentIds].sort().join('|') === key && n.id !== npc.id);
    for (const s of siblings) if (!npc.relations.siblingIds.includes(s.id)) npc.relations.siblingIds.push(s.id);
  }

  // 4) 势力
  world.factions = FACTIONS.map((f) => {
    const leader = getNpc(state, f.leaderId);
    if (leader) {
      if (leader.isEmperor) {
        leader.positionTitle = '景和帝';
      } else {
        leader.isRuler = true;
        leader.positionTitle = f.rulerTitle;
        leader.rankTitle = f.rulerTitle;
      }
    }
    return {
      id: f.id, name: f.name, type: f.type, seal: f.seal, typeName: f.typeName, desc: f.desc,
      leaderId: f.leaderId, formerLeaderId: null, rulerTitle: f.rulerTitle, memberTitle: f.memberTitle,
      joinReq: { ...f.joinReq }, seekReq: { ...f.seekReq }, ladder: [...f.ladder],
      color: f.color || '#8a6d3b',
    };
  });

  world.emperorId = 'core_jinghe';
  world.emperorHistory = [{ monthIndex: 0, emperorId: 'core_jinghe', name: '萧承稷', title: '景和帝', how: '先帝传位' }];
  world.gossip = [];
  world.pendingEvents = [];
  world.flags = {};
  world.deaths = [];
  world.births = [];
  world.marriages = [];
  world.gossipSeq = 1;
  world.eventSeq = 1;
  world.nextNpcId = world.nextNpcId || 1000;
  world.familyCount = familyCount;
}

/* ================================================================== */
/* 四、创建：getCreationOptions / generateFate / createV2State         */
/* ================================================================== */

export function getCreationOptions() {
  return {
    genders: GENDERS.map((g) => ({ ...g })),
    origins: ORIGINS.map((o) => ({ id: o.id, name: o.name, sub: o.sub, desc: o.desc, bonusText: o.bonusText })),
    traits: TALENTS.map((t) => ({ id: t.id, name: t.name, desc: t.desc, kind: 'talent' })),
    flaws: FLAWS.map((f) => ({ id: f.id, name: f.name, desc: f.desc, kind: 'flaw' })),
    secrets: SECRETS.map((s) => ({ id: s.id, name: s.name, desc: s.desc })),
    defaultNames: [...DEFAULT_NAMES],
  };
}

function pickInitialRelations(holder) {
  const count = rngChance(holder, 0.65) ? 2 : 1;
  const pool = [...INITIAL_RELATION_POOL];
  const chosen = [];
  while (chosen.length < count && pool.length) {
    const pick = rngPickWeighted(holder, pool, (x) => (x.id === 'core_pei_zhaoye' ? 3 : 2));
    pool.splice(pool.indexOf(pick), 1);
    chosen.push(pick);
  }
  return chosen.map((x) => ({ id: x.id, name: CORE_MAP[x.id].name, relation: x.relation, affection: x.affection }));
}

export function generateFate(seed) {
  const usedSeed = Number.isFinite(Number(seed)) && seed !== null && seed !== ''
    ? Math.abs(Math.floor(Number(seed))) % 0x7fffffff
    : (Date.now() % 0x7fffffff);
  const holder = { v2: { rngState: (usedSeed ^ 0x9e3779b9) >>> 0 } };
  const gender = rngPick(holder, GENDERS_IDS);
  const age = rngInt(holder, 18, 24);
  const origin = rngPick(holder, ORIGINS);
  const talentPool = [...TALENTS];
  const traitIds = [];
  while (traitIds.length < 2 && talentPool.length) {
    const t = rngPick(holder, talentPool);
    talentPool.splice(talentPool.indexOf(t), 1);
    traitIds.push(t.id);
  }
  const flaw = rngPick(holder, FLAWS);
  const secret = rngPick(holder, SECRETS);
  const birthMonth = rngInt(holder, 1, 12);
  const rels = pickInitialRelations(holder);
  return {
    gender,
    age,
    birthMonth,
    originId: origin.id,
    traitIds,
    flawId: flaw.id,
    secretId: secret.id,
    initialRelationIds: rels.map((r) => r.id),
    initialRelations: rels.map((r) => ({ id: r.id, name: r.name, relation: r.relation })),
    seed: usedSeed,
  };
}

function resolveInitialRelations(ids, fateRels) {
  const byId = new Map();
  for (const r of INITIAL_RELATION_POOL) byId.set(r.id, r);
  const out = [];
  const seen = new Set();
  if (Array.isArray(ids)) {
    for (const id of ids) {
      if (seen.has(id) || out.length >= 2) continue;
      const core = CORE_MAP[id];
      if (!core) continue;
      seen.add(id);
      const poolEntry = byId.get(id);
      out.push({ id, name: core.name, relation: poolEntry ? poolEntry.relation : '旧识', affection: poolEntry ? poolEntry.affection : 28 });
    }
  }
  if (!out.length && Array.isArray(fateRels)) {
    for (const r of fateRels) {
      if (out.length >= 2 || seen.has(r.id)) continue;
      seen.add(r.id);
      const core = CORE_MAP[r.id];
      if (core) out.push({ id: r.id, name: core.name, relation: r.relation || '旧识', affection: byId.get(r.id)?.affection || 28 });
    }
  }
  return out;
}

const INITIAL_DYE_IDS = ['dye_none', 'dye_ink', 'dye_cinnabar', 'dye_moon', 'dye_gold', 'dye_pine', 'dye_violet', 'dye_ash'];

function randomInitialOutfit(state) {
  const dyeIds = DYES && DYES.length ? DYES.map((d) => d.id) : INITIAL_DYE_IDS;
  return {
    robe: rngPick(state, ['robe_ink', 'robe_bamboo']),
    cloak: rngPick(state, ['cloak_ink', 'cloak_none']),
    hair: rngPick(state, ['hair_pony', 'hair_bun']),
    face: 'face_none',
    weapon: rngPick(state, ['weapon_sword', 'weapon_none']),
    dye: rngPick(state, dyeIds),
  };
}

/** 旧识关系落库（幂等）：标 metPlayer、relationLabel、基础好感。 */
function applyInitialRelations(state) {
  const profile = state.profile || {};
  const player = state.v2.player;
  const rels = [];
  if (Array.isArray(profile.initialRelations)) rels.push(...profile.initialRelations);
  else if (Array.isArray(profile.initialRelationIds)) {
    for (const id of profile.initialRelationIds) {
      const core = CORE_MAP[id];
      if (core) rels.push({ id, name: core.name, relation: '旧识', affection: 28 });
    }
  }
  for (const rel of rels) {
    const npc = getNpc(state, rel.id);
    if (!npc) continue;
    if (npc.flags.initialApplied) continue;
    npc.metPlayer = true;
    recordMilestone(state, npc, 'met', '初识');
    npc.flags.initialApplied = true;
    npc.flags.initialRelation = rel.relation || '旧识';
    npc.flags.relationLabel = rel.relation || '旧识';
    const base = Number(rel.affection) || 28;
    if (npc.age >= 18) {
      npc.affection = clamp(Math.max(npc.affection || 0, base), 0, 100);
      npc.affectionTier = getAffectionTier(state, npc);
    }
    if (rel.relation === '旧怨') {
      npc.trust = Math.min(npc.trust, 28);
      npc.flags.oldGrudge = true;
    } else if (rel.relation === '恩人') {
      npc.trust = Math.max(npc.trust, 55);
    }
  }
  // 若玩家初始就与旧识有交集，记录到玩家侧
  if (player && !player.flags.initialRelationsApplied) {
    player.flags.initialRelationsApplied = true;
    player.flags.initialRelationIds = rels.map((r) => r.id);
    player.flags.initialRelationKinds = rels.map((r) => r.relation || '旧识');
  }
}

export function createV2State(options = {}) {
  const opts = isObj(options) ? options : {};
  const fate = generateFate(opts.seed);
  const name = sanitizeName(opts.name);
  const gender = GENDERS_IDS.includes(opts.gender) ? opts.gender : fate.gender;
  const origin = originById(opts.originId) || originById(fate.originId) || ORIGINS[0];
  const traitIds = (() => {
    const valid = [];
    if (Array.isArray(opts.traitIds)) {
      for (const id of opts.traitIds) if (TALENT_MAP[id] && !valid.includes(id) && valid.length < 2) valid.push(id);
    }
    for (const id of fate.traitIds) if (valid.length < 2 && !valid.includes(id)) valid.push(id);
    return valid;
  })();
  const flawId = FLAW_MAP[opts.flawId] ? opts.flawId : fate.flawId;
  const secretId = SECRET_MAP[opts.secretId] ? opts.secretId : fate.secretId;
  const initialRelations = resolveInitialRelations(opts.initialRelationIds, fate.initialRelations);
  const initialRelationIds = initialRelations.map((r) => r.id);
  const seed = fate.seed;
  const now = Date.now();

  // 1) 旧字段：用旧 createInitialState 生成，再按 v2 出身/天赋覆盖
  const state = createOldState({ name, originId: origin.baseOrigin });
  state.title = origin.name;
  state.originId = origin.baseOrigin;
  state.silver = origin.stats.silver;
  state.fame = origin.stats.fame;
  state.mood = origin.stats.mood;
  state.martial = origin.stats.martial;
  state.chivalry = origin.stats.chivalry;
  state.tea.fame = origin.stats.teaFame;
  state.today = { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: state.silver };
  state.phase = 0;
  state.day = 1;

  // 2) v2 骨架
  const profile = {
    gender,
    age: fate.age,
    birthMonth: fate.birthMonth,
    originId: origin.id,
    originName: origin.name,
    traits: buildProfileTraits(traitIds, flawId),
    secret: { id: SECRET_MAP[secretId].id, name: SECRET_MAP[secretId].name, desc: SECRET_MAP[secretId].desc },
    initialRelationIds,
    initialRelations,
    fateSeed: seed,
  };
  state.profile = profile;
  state.stage = 'rushi';
  state.v2 = {
    version: 2,
    started: false,
    monthIndex: 0,
    age: fate.age,
    birthMonth: fate.birthMonth,
    energy: 16,
    maxEnergy: 16,
    restUsedThisMonth: false,
    rngState: ((seed ^ 0x51ed270b) >>> 0) || 1,
    seed,
    world: {
      npcs: [], nextNpcId: 1000, factions: [], gossip: [], pendingEvents: [],
      emperorId: 'core_jinghe', emperorHistory: [], flags: {}, deaths: [], births: [],
      marriages: [], gossipSeq: 1, eventSeq: 1,
    },
    player: {
      factionId: null, rank: 0, rankTitle: null,
      isRuler: false, rulerTitle: null,
      isEmperor: false, emperorTitle: null,
      influence: 12, leadership: 12, health: 100,
      properties: [],
      partners: [], lovers: [], ambiguous: [], children: [], heirId: null,
      generation: 1, isRegent: false, regentId: null,
      formerLoyalty: {}, flags: { onboarded: false },
      pregnant: null, kinIds: [], parentIds: [], exPartnerIds: [],
    },
    log: [],
    pendingEnding: null,
    pendingSuccession: null,
    createdAt: now,
    updatedAt: now,
  };

  // 3) 出身/天赋/心结/秘密效果
  applyCreationEffects(state, { origin, traitIds, flawId, secretId });
  // 初始资源轻微浮动
  state.silver = Math.max(0, state.silver + rngInt(state, 0, 25));
  state.martial = clamp(state.martial + rngInt(state, 0, 2), 0, 100);
  state.fame = clamp(state.fame + rngInt(state, 0, 2), 0, 100);
  state.chivalry = clamp(state.chivalry + rngInt(state, 0, 2), 0, 100);
  state.mood = clamp(state.mood, 0, 100);
  state.today.silverStart = state.silver;
  state.outfit = randomInitialOutfit(state);

  // 4) 世界（330 人）
  generateWorld(state);
  // 5) 初始关系（旧识）
  applyInitialRelations(state);
  state.createdAt = now;
  state.updatedAt = now;
  return state;
}

/**
 * 进入江湖长卷：stage='changjuan'、started=true、monthIndex=0、精力 16、初始 5 条风闻、旧识状态。
 * 幂等：已开启时返回当前月信息与已有风闻，不重置进度。
 */
export function startChangjuan(state) {
  if (!state || !state.v2) return { ok: false, reason: '状态无效' };
  if (state.v2.started) {
    return { ok: true, alreadyStarted: true, monthInfo: getMonthInfo(state), gossip: state.v2.world.gossip.slice(0, 8) };
  }
  state.stage = 'changjuan';
  state.v2.started = true;
  state.v2.monthIndex = 0;
  state.v2.energy = 16;
  state.v2.maxEnergy = 16;
  state.v2.restUsedThisMonth = false;
  state.tea.openedToday = false;
  applyInitialRelations(state);
  seedInitialGossip(state);
  addV2Log(state, 'stage', '长卷开启', LONG_OPENING);
  state.v2.updatedAt = Date.now();
  state.updatedAt = Date.now();
  return { ok: true, monthInfo: getMonthInfo(state), gossip: state.v2.world.gossip.slice() };
}

/* ---------- 30 秒上手（长卷首次进入时的一次性引导） ---------- */

export function needsOnboarding(state) {
  return !!(state && state.v2 && state.v2.started && !(state.v2.player && state.v2.player.flags && state.v2.player.flags.onboarded));
}

export function completeOnboarding(state) {
  if (!state?.v2?.player) return { ok: false, reason: '状态无效' };
  if (!state.v2.player.flags) state.v2.player.flags = {};
  state.v2.player.flags.onboarded = true;
  touch(state);
  return { ok: true };
}

/* ================================================================== */
/* 五、关系与忠诚基础                                                  */
/* ================================================================== */

function romanceStatusOf(state, npc) {
  const p = state.v2.player;
  if (p.partners.includes(npc.id)) return 'partner';
  if (p.lovers.includes(npc.id)) return 'lover';
  if (p.ambiguous.includes(npc.id)) return 'ambiguous';
  return 'none';
}

function isCloseKin(state, npc) {
  if (!npc) return false;
  const p = state.v2.player;
  if (p.children.includes(npc.id)) return true;
  if ((p.kinIds || []).includes(npc.id)) return true;
  if (npc.flags && (npc.flags.formerPlayer || npc.flags.isFormerPlayer)) return true;
  return false;
}

function playerIsAdult(state) {
  return (state.profile && state.profile.age >= 18) || false;
}

/** 是否可攻略：成年、在世、非直系血亲；且玩家自身已成年。 */
function canRomance(state, npc) {
  if (!npc || !npc.alive) return false;
  if (npc.age < 18) return false;
  if (isCloseKin(state, npc)) return false;
  if (!playerIsAdult(state)) return false;
  return true;
}

function romanceBlockReason(state, npc) {
  if (!npc) return '查无此人';
  if (!npc.alive) return '斯人已逝';
  if (npc.age < 18) return '对方尚未成年，不可攻略';
  if (isCloseKin(state, npc)) return '直系血亲，不可攻略';
  if (!playerIsAdult(state)) return '你尚未成年';
  return '';
}

function isPowerRelation(state, npc) {
  if (!npc || !npc.alive) return false;
  const p = state.v2.player;
  if (p.isEmperor) return true;
  if (!p.isRuler) return false;
  if (npc.flags && (npc.flags.playerDisciple || npc.flags.playerRetainer)) return true;
  if (p.factionId && npc.factionId === p.factionId) return true;
  return false;
}

function loyaltyRuleFor(state, npc) {
  const p = state.v2.player;
  if (p.isEmperor) return 'emperor';
  if (p.isRuler && isPowerRelation(state, npc)) return 'power';
  return 'none';
}

function effectiveLoyalty(state, npc) {
  const rule = loyaltyRuleFor(state, npc);
  if (rule === 'none') return null;
  if (npc.loyalty != null) return npc.loyalty;
  return 50;
}

function getAffectionTier(state, npc) {
  if (npc.affection == null) return '陌生';
  const st = romanceStatusOf(state, npc);
  if (st === 'partner') return (npc.flags.tongxin || npc.affection >= 95) ? '同心侣' : '伴侣';
  if (st === 'lover') return '情人';
  if (st === 'ambiguous') return '暧昧';
  if (npc.affection >= 75) return '情人';
  if (npc.affection >= 55) return '暧昧';
  if (npc.affection >= 40) return '知己';
  if (npc.affection >= 25) return '熟识';
  if (npc.affection >= 10) return '相识';
  return '陌生';
}

/* ---------- 情分里程碑（初识 → 相知 → 心动 → 定情 → 同心 → 共历风雨） ---------- */

const MILESTONE_LABELS = {
  met: '初识', acquaintance: '相知', ambiguous: '心动', lover: '定情',
  partner: '同心', soulbond: '共历风雨', child: '添丁',
};

/** 记录一个不可逆的情分里程碑；返回 { created, milestone }。 */
function recordMilestone(state, npc, key, label, opts = {}) {
  if (!npc || !npc.alive) return { created: false, milestone: null };
  if (!npc.flags) npc.flags = {};
  if (!npc.flags.milestones) npc.flags.milestones = {};
  if (npc.flags.milestones[key]) return { created: false, milestone: npc.flags.milestones[key] };
  const milestone = {
    key,
    label: label || MILESTONE_LABELS[key] || key,
    monthIndex: state.v2?.monthIndex ?? 0,
    monthLabel: monthLabelOf(state),
  };
  npc.flags.milestones[key] = milestone;
  if (opts.log) {
    addV2Log(state, 'romance', `情分 · ${npc.name} · ${milestone.label}`, opts.text || `你与${npc.name}之间，走到了「${milestone.label}」。`);
  }
  return { created: true, milestone };
}

/** 相遇：标记 metPlayer，并记下「初识」。 */
function ensureMet(state, npc, opts = {}) {
  if (!npc) return null;
  npc.metPlayer = true;
  return recordMilestone(state, npc, 'met', '初识', opts).milestone;
}

/** 好感/关系变化后补齐里程碑；只在成年、可攻略对象上生效。 */
function syncAffectionMilestones(state, npc) {
  if (!npc || !npc.alive || npc.age < 18 || npc.affection == null) return;
  const p = state.v2.player;
  const aff = Number(npc.affection) || 0;
  const st = romanceStatusOf(state, npc);
  ensureMet(state, npc);
  if (aff >= 25) {
    recordMilestone(state, npc, 'acquaintance', '相知', {
      log: true,
      text: `你与${npc.name}渐渐熟络，已能说上几句不必设防的话。`,
    });
  }
  if (st === 'ambiguous' || st === 'lover' || st === 'partner' || aff >= 55) {
    recordMilestone(state, npc, 'ambiguous', '心动', {
      log: true,
      text: `你与${npc.name}之间，有些东西开始不一样了。`,
    });
  }
  if (st === 'lover' || st === 'partner' || aff >= 75) {
    recordMilestone(state, npc, 'lover', '定情', {
      log: true,
      text: `不必把话说尽，你与${npc.name}都明白，这份情意已经定了。`,
    });
  }
  if (st === 'partner') {
    recordMilestone(state, npc, 'partner', '同心', {
      log: true,
      text: `你与${npc.name}结为同心侣，从此祸福同担。`,
    });
  }
}

/** 情分阶梯：给人物小传与个人线展示用；已达成或当前状态满足的都算完成。 */
function relationshipStepsFor(state, npc, route) {
  const p = state.v2.player;
  const defs = [
    { key: 'met', label: '初识', hint: '相遇' },
    { key: 'acquaintance', label: '相知', hint: '好感 ≥ 25' },
    { key: 'ambiguous', label: '心动', hint: '好感 ≥ 55' },
    { key: 'lover', label: '定情', hint: '好感 ≥ 75' },
    { key: 'partner', label: '同心', hint: '结为同心侣' },
    { key: 'soulbond', label: route ? (route.endingLabel || '共历风雨') : '共历风雨', hint: route ? '个人线终章' : '—' },
  ];
  const isMinor = (Number(npc.age) || 0) < 18;
  const kin = isCloseKin(state, npc);
  const rec = npc.flags?.milestones || {};
  const aff = Number(npc.affection) || 0;
  const st = romanceStatusOf(state, npc);
  const routeDone = !!(route && route.done);
  const doneByKey = {
    met: !!(rec.met || npc.metPlayer),
    acquaintance: !!(rec.acquaintance || (!isMinor && !kin && aff >= 25)),
    ambiguous: !!(rec.ambiguous || (!isMinor && !kin && (st === 'ambiguous' || st === 'lover' || st === 'partner' || aff >= 55))),
    lover: !!(rec.lover || (!isMinor && !kin && (st === 'lover' || st === 'partner' || aff >= 75))),
    partner: !!(rec.partner || (!isMinor && !kin && (p.partners || []).includes(npc.id))),
    soulbond: !!(rec.soulbond || routeDone),
  };
  const nextIndex = isMinor || kin ? -1 : defs.findIndex((x) => !doneByKey[x.key]);
  return defs.map((d, i) => {
    const done = isMinor && i > 0 ? false : !!doneByKey[d.key];
    return {
      ...d,
      done,
      isNext: i === nextIndex,
      monthLabel: done ? (rec[d.key]?.monthLabel || '') : '',
    };
  });
}

/** 更新好感并自动推进关系层级（暧昧/情人）；返回实际变化。未成年不涨好感。 */
function changeAffection(state, npc, delta) {
  if (!npc || !npc.alive || npc.age < 18 || npc.affection == null) return 0;
  const before = npc.affection;
  const after = clamp(Math.round(before + Number(delta) || 0), 0, 100);
  npc.affection = after;
  const p = state.v2.player;
  if (after >= 75) {
    if (p.ambiguous.includes(npc.id) && !p.lovers.includes(npc.id) && !p.partners.includes(npc.id)) {
      p.ambiguous = p.ambiguous.filter((id) => id !== npc.id);
      p.lovers.push(npc.id);
    } else if (romanceStatusOf(state, npc) === 'none') {
      p.lovers.push(npc.id);
    }
  } else if (after >= 55) {
    if (romanceStatusOf(state, npc) === 'none') p.ambiguous.push(npc.id);
  }
  npc.affectionTier = getAffectionTier(state, npc);
  syncAffectionMilestones(state, npc);
  return after - before;
}

function changeNpcField(npc, field, delta) {
  const before = Number(npc[field]) || 0;
  const after = clamp(Math.round(before + Number(delta) || 0), 0, 100);
  npc[field] = after;
  return after - before;
}

function snapshotLoyalties(state) {
  const map = {};
  for (const npc of state.v2.world.npcs) if (npc.alive && npc.loyalty != null) map[npc.id] = npc.loyalty;
  return map;
}

function averageLoyalty(state, scope = 'rule') {
  const p = state.v2.player;
  let list;
  if (scope === 'all' || p.isEmperor) list = state.v2.world.npcs.filter((n) => n.alive);
  else if (p.isRuler) list = state.v2.world.npcs.filter((n) => n.alive && isPowerRelation(state, n));
  else return null;
  const vals = list.map((n) => effectiveLoyalty(state, n)).filter((v) => v != null);
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function onlineName(state, npc) {
  return npc ? npc.name : '某人';
}

/* ---------- 结果对象助手（统一 {ok,title,text,deltas,relationDeltas,pendingEvents,ending,succession}） ---------- */

function makeResult(title, text) {
  return {
    ok: true,
    title: title || '',
    text: text || '',
    deltas: {},
    relationDeltas: [],
    pendingEvents: [],
    ending: null,
    succession: null,
  };
}

function addDelta(res, key, delta) {
  const d = Number(delta) || 0;
  if (!d) return;
  res.deltas[key] = (res.deltas[key] || 0) + d;
}

function addRelDelta(res, npc, field, delta) {
  const d = Number(delta) || 0;
  if (!d || !npc) return;
  res.relationDeltas.push({ npcId: npc.id, name: npc.name, field, delta: d });
}

/** 若本次只涉及一个 NPC，把其关系变化平铺进 deltas（方便 UI 直接显示）；多 NPC 时只留在 relationDeltas。 */
function finalizeRelationDeltas(res) {
  const ids = new Set(res.relationDeltas.map((r) => r.npcId));
  if (ids.size === 1) {
    for (const r of res.relationDeltas) res.deltas[r.field] = (res.deltas[r.field] || 0) + r.delta;
  }
  return res;
}

function applyPlayerStat(state, key, delta) {
  const d = Number(delta) || 0;
  if (!d) return 0;
  if (key === 'energy') {
    const before = state.v2.energy;
    state.v2.energy = clamp(before + d, 0, 999);
    return state.v2.energy - before;
  }
  if (key === 'silver') {
    const before = Number(state.silver) || 0;
    state.silver = Math.max(0, before + d);
    return state.silver - before;
  }
  if (OLD_STAT_KEYS.includes(key)) {
    const before = Number(state[key]) || 0;
    state[key] = clamp(before + d, 0, STAT_MAX);
    return state[key] - before;
  }
  if (key === 'influence' || key === 'leadership' || key === 'health') {
    const before = Number(state.v2.player[key]) || 0;
    state.v2.player[key] = clamp(before + d, 0, STAT_MAX);
    return state.v2.player[key] - before;
  }
  return 0;
}

/* ================================================================== */
/* 六、风闻                                                            */
/* ================================================================== */

function touch(state) {
  const now = Date.now();
  state.updatedAt = now;
  if (state.v2) state.v2.updatedAt = now;
}

function gossipActionsFor(state, g) {
  const energy = Number(state.v2.energy) || 0;
  const silver = Number(state.silver) || 0;
  const mk = (id, name, e, s, reason) => ({
    id, name, cost: e, silverCost: s,
    costText: `精力 ${e}${s ? ` · 银两 ${s}` : ''}`,
    available: reason === '', reason,
  });
  const resolved = !!g.resolved;
  const verifyReason = resolved ? '风闻已平息' : g.knownTruth ? '已查明真相' : energy < 1 ? '精力不足（需 1）' : silver < 10 ? '银两不足（需 10 两）' : '';
  const suppressReason = resolved ? '风闻已平息' : energy < 1 ? '精力不足（需 1）' : silver < 25 ? '银两不足（需 25 两）' : '';
  const fanReason = resolved ? '风闻已平息' : energy < 1 ? '精力不足（需 1）' : '';
  return [
    mk('watch', '围观', 0, 0, ''),
    mk('verify', '查证', 1, 10, verifyReason),
    mk('suppress', '压下', 1, 25, suppressReason),
    mk('fan', '添火', 1, 0, fanReason),
  ];
}

function makeGossip(state, spec) {
  const world = state.v2.world;
  const id = `gossip_${world.gossipSeq++}`;
  const aboutIds = [];
  for (const nid of spec.aboutIds || []) {
    const npc = getNpc(state, nid);
    if (npc && !aboutIds.includes(nid)) aboutIds.push(nid);
  }
  const names = aboutIds.map((nid) => getNpc(state, nid).name);
  if (spec.aboutPlayer) names.push(state.name);
  const g = {
    id,
    title: String(spec.title || '风闻一则'),
    text: String(spec.text || ''),
    category: GOSSIP_CATEGORIES.includes(spec.category) ? spec.category : '江湖',
    truth: ['true', 'false', 'half'].includes(spec.truth) ? spec.truth : 'half',
    knownTruth: false,
    heat: clamp(Math.round(Number(spec.heat) || 50), 0, 100),
    month: state.v2.monthIndex,
    monthLabel: monthLabelOf(state),
    aboutIds,
    aboutNames: names,
    aboutPlayer: !!spec.aboutPlayer,
    resolved: false,
    resultText: String(spec.resultText || '众说纷纭，尚无定论。'),
    source: spec.source || 'month',
    boomEventId: null,
  };
  world.gossip.push(g);
  return g;
}

/** 初始 5 条风闻（据真实世界状态与玩家状态填充真伪/相关人）。 */
function seedInitialGossip(state) {
  const world = state.v2.world;
  if (world.gossip.length) return;
  const player = state.v2.player;
  for (const tpl of INITIAL_GOSSIP) {
    let spec = { ...tpl, source: 'initial' };
    if (tpl.key === 'teahouse_owner') {
      const romances = [...player.partners, ...player.lovers, ...player.ambiguous];
      if (romances.length) {
        const npc = getNpc(state, romances[0]);
        spec = {
          ...spec,
          truth: 'true',
          aboutIds: [romances[0]],
          aboutPlayer: true,
          aboutNames: undefined,
          resultText: `确有此事。那夜与你同归的，正是${npc ? npc.name : '一位旧识'}。街坊的眼睛，有时候比捕快还毒。`,
        };
      } else {
        spec = {
          ...spec,
          truth: 'half',
          aboutIds: [],
          aboutPlayer: true,
          resultText: '半真半假。那夜你只是收留了一个醉酒的客人，可街坊们显然不这么想。',
        };
      }
    }
    makeGossip(state, spec);
  }
}

export function getGossipList(state) {
  if (!state || !state.v2) return [];
  const list = (state.v2.world.gossip || []).map((g) => {
    const reveal = !!g.knownTruth || !!g.resolved;
    return {
      id: g.id,
      title: g.title,
      text: g.text,
      category: g.category,
      truth: g.truth,
      knownTruth: !!g.knownTruth,
      heat: g.heat,
      month: g.month,
      monthLabel: g.monthLabel || '',
      aboutIds: [...(g.aboutIds || [])],
      aboutNames: [...(g.aboutNames || [])],
      aboutPlayer: !!g.aboutPlayer,
      resolved: !!g.resolved,
      resultText: reveal ? g.resultText : '',
      source: g.source || 'month',
      actions: gossipActionsFor(state, g),
    };
  });
  return list.sort((a, b) => b.month - a.month || Number(String(b.id).split('_')[1]) - Number(String(a.id).split('_')[1]));
}

/** 风闻操作：围观(免费) / 查证(精力1+银两10，揭示真伪) / 压下(精力1+银两25) / 添火(精力1，升温)。 */
export function gossipAction(state, gossipId, actionId) {
  if (!state || !state.v2) return { ok: false, reason: '状态无效' };
  const world = state.v2.world;
  const g = (world.gossip || []).find((x) => x.id === gossipId);
  if (!g) return { ok: false, reason: '风闻不存在或已过期' };
  const actions = gossipActionsFor(state, g);
  const action = actions.find((a) => a.id === actionId);
  if (!action) return { ok: false, reason: '未知操作' };
  if (!action.available) return { ok: false, reason: action.reason || '此刻做不得' };

  const res = makeResult();
  const player = state.v2.player;
  const npcMap = null;
  let pushed = [];

  if (actionId === 'watch') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 4));
    g.heat = clamp(g.heat + 3, 0, 100);
    res.title = '围观吃瓜';
    res.text = `你端着茶碗听了一耳朵，添油加醋处倒比正文还精彩。${g.aboutNames.length ? `说的是${g.aboutNames.join('、')}。` : ''}`;
  } else if (actionId === 'verify') {
    addDelta(res, 'energy', applyPlayerStat(state, 'energy', -1));
    addDelta(res, 'silver', applyPlayerStat(state, 'silver', -10));
    addDelta(res, 'influence', applyPlayerStat(state, 'influence', 1));
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 2));
    g.knownTruth = true;
    g.heat = clamp(g.heat + 4, 0, 100);
    player.flags.clues = (Number(player.flags.clues) || 0) + 1;
    res.title = '查明真相';
    res.text = `你托人查了查——${g.resultText}`;
  } else if (actionId === 'suppress') {
    addDelta(res, 'energy', applyPlayerStat(state, 'energy', -1));
    addDelta(res, 'silver', applyPlayerStat(state, 'silver', -25));
    g.resolved = true;
    g.heat = clamp(g.heat - 45, 0, 100);
    res.title = '压下风闻';
    res.text = '你使了些银子，又递了两句话，茶楼里的议论渐渐转了风向，风声压了下去。';
    for (const nid of g.aboutIds) {
      const npc = getNpc(state, nid);
      if (!npc || !npc.alive) continue;
      if (player.partners.includes(nid) || player.lovers.includes(nid) || player.ambiguous.includes(nid)) {
        const before = npc.trust;
        npc.trust = clamp(npc.trust + 3, 0, 100);
        addRelDelta(res, npc, 'trust', npc.trust - before);
      }
    }
  } else if (actionId === 'fan') {
    addDelta(res, 'energy', applyPlayerStat(state, 'energy', -1));
    g.heat = clamp(g.heat + 30, 0, 100);
    res.title = '添火';
    res.text = '你匿名递了几句话出去，风闻像被浇了油，烧得更旺了。';
    if (g.heat >= 80 && !g.boomEventId) {
      const ev = pushGossipBoomEvent(state, g);
      if (ev) pushed.push(ev);
    }
  }

  finalizeRelationDeltas(res);
  res.pendingEvents = pushed;
  addV2Log(state, 'gossip', res.title, `${g.title} — ${res.text}`);
  touch(state);
  return res;
}

function makeRumorSpec(state) {
  const p = state.v2.player;
  const excluded = new Set([...p.partners, ...p.lovers, ...p.ambiguous, ...p.children, ...(p.kinIds || [])]);
  const pool = state.v2.world.npcs.filter((n) => n.alive && n.age >= 18 && n.age <= 55 && !excluded.has(n.id));
  if (pool.length < 2) return null;
  const a = rngPick(state, pool);
  let candidates = pool.filter((n) => n.id !== a.id && n.factionId === a.factionId);
  if (candidates.length < 2) candidates = pool.filter((n) => n.id !== a.id);
  const b = rngPick(state, candidates);
  const aMarried = a.relations.spouseIds.some((id) => { const s = getNpc(state, id); return s && s.alive; });
  const bMarried = b.relations.spouseIds.some((id) => { const s = getNpc(state, id); return s && s.alive; });
  const isRival = a.relations.rivalIds.includes(b.id) || a.relations.enemyIds.includes(b.id);
  const isFriend = a.relations.friendIds.includes(b.id);
  if (isRival) {
    return {
      title: `${a.name}与${b.name}当街争执，疑因旧怨`,
      text: `有人瞧见${a.name}与${b.name}在州桥边上争得面红耳赤，围观的人说，像是为了多年前的一桩旧怨。`,
      category: '市井', truth: 'false', heat: rngInt(state, 42, 66), aboutIds: [a.id, b.id],
      resultText: '二人确有旧怨，但所谓“当街争执”纯属添油加醋——那日他们只是在同一家茶摊上碰见了，谁也没理谁。',
      source: 'rumor',
    };
  }
  if (aMarried || bMarried) {
    const married = aMarried ? a : b;
    const single = aMarried ? b : a;
    return {
      title: `传闻${married.name}将与${single.name}定亲`,
      text: `坊间传言，${married.name}有意与${single.name}结亲，两家近来走动得勤。`,
      category: '风月', truth: 'false', heat: rngInt(state, 40, 62), aboutIds: [married.id, single.id],
      resultText: `纯属误传。${married.name}早已婚配，与${single.name}只是公事往来；传言是有人看走了眼。`,
      source: 'rumor',
    };
  }
  if (isFriend || a.factionId === b.factionId) {
    return {
      title: `月下私会？${a.name}与${b.name}夜谈茶楼`,
      text: `有人瞧见${a.name}与${b.name}在茶楼雅间坐到深夜，出来时一个低头笑，一个替另一个拢了拢披风。`,
      category: '风月', truth: 'half', heat: rngInt(state, 45, 70), aboutIds: [a.id, b.id],
      resultText: '半真半假。二人确实同席吃茶到深夜，谈的是公事与旧交；至于有没有别的，只有他们自己知道。',
      source: 'rumor',
    };
  }
  return {
    title: `传${a.name}与${b.name}私下往来，似有私情`,
    text: `茶肆里有人嚼舌根，说${a.name}与${b.name}近来走得很近，怕是有些不清不楚。`,
    category: '风月', truth: 'half', heat: rngInt(state, 38, 58), aboutIds: [a.id, b.id],
    resultText: '半真半假。二人不过是在同一处办过几回事，被人瞧见了便传得走了样。',
    source: 'rumor',
  };
}

/**
 * 每月新增 3–5 条风闻：由真实事件（婚育/死亡/升迁/新居民/玩家情事）与真实人物关系生成；
 * 与玩家行动期间新增的风闻合计不超过 5 条。
 */
function generateMonthlyGossip(state, ctx) {
  const p = state.v2.player;
  const already = Number(p.flags.gossipAddedThisMonth) || 0;
  const target = rngInt(state, 3, 5);
  const need = Math.max(0, target - already);
  if (need <= 0) return [];
  const builders = [];

  for (const b of ctx.births) {
    const parentNames = b.parentNames || [];
    const title = b.isPlayerChild
      ? `${state.name}喜添新丁`
      : `${parentNames[0] || '某家'}喜添新丁`;
    const text = b.isPlayerChild
      ? `${state.name}家中添了一名${b.child.gender === 'female' ? '女婴' : '男婴'}，听雨茶肆门口挂起了红蛋。${parentNames[0] && parentNames[0] !== state.name ? `孩子的另一位长辈是${parentNames[0]}。` : ''}`
      : `${parentNames.join('与')}家中添了一名${b.child.gender === 'female' ? '女婴' : '男婴'}${b.sameSex ? '——二人以同心契得子，坊间啧啧称奇' : ''}。`;
    builders.push(() => ({
      title, text, category: '市井', truth: 'true', heat: rngInt(state, 46, 72),
      aboutIds: b.parentIds || [], aboutPlayer: !!b.isPlayerChild,
      resultText: b.sameSex ? '确有此事。二人以同心契、并蒂丹得子，孩子白白胖胖，倒是堵住了不少闲话。' : '确有此事，母子平安，街坊都去讨了红蛋。',
      source: 'event',
    }));
  }
  for (const m of ctx.marriages) {
    const title = m.sameSex ? `${m.aName}与${m.bName}结为同心契` : `${m.aName}与${m.bName}喜结连理`;
    const text = m.sameSex
      ? `${m.aName}与${m.bName}在听雨茶肆摆了酒，当着满堂宾客结了同心契。有人祝福，也有人背后嘀咕。`
      : `${m.aName}与${m.bName}成婚，花轿从州桥过，吹吹打打热闹了半条街。`;
    builders.push(() => ({
      title, text, category: '风月', truth: 'true', heat: rngInt(state, 50, 76),
      aboutIds: [m.aId, m.bId], resultText: '确有此事。喜宴办得热闹，新人看起来也般配。', source: 'event',
    }));
  }
  for (const d of ctx.deaths) {
    builders.push(() => ({
      title: `讣闻：${d.name}${d.reason ? `${d.reason}` : '离世'}`,
      text: `${d.name}${d.reason || '离世'}，享年${d.age}岁。${d.age >= 60 ? '街坊都说，这是喜丧。' : '认识的人无不唏嘘。'}`,
      category: '市井', truth: 'true', heat: rngInt(state, 36, 62),
      aboutIds: [d.id], resultText: `确有其事。${d.name}已入土为安。`, source: 'event',
    }));
  }
  for (const pr of ctx.promotions) {
    builders.push(() => ({
      title: `${pr.npc.name}获提拔，${pr.shortText || '官升一级'}`,
      text: `近日${pr.npc.name}${pr.rankTitle ? `升任${pr.rankTitle}` : '得了重用'}，${pr.npc.factionId ? `${factionNameOf(pr.npc.factionId)}里` : '坊间'}都在议论此人前途。`,
      category: '朝堂', truth: 'true', heat: rngInt(state, 38, 64),
      aboutIds: [pr.npc.id], resultText: `确有此事。${pr.npc.name}如今${pr.npc.rankTitle ? `已是${pr.npc.rankTitle}` : '今非昔比'}。`, source: 'event',
    }));
  }
  for (const dm of ctx.demotions) {
    builders.push(() => ({
      title: `${dm.npc.name}${dm.shortText || '栽了跟头'}`,
      text: `${dm.npc.name}${dm.shortText || '因故失势'}，${dm.npc.job ? `如今只做个${dm.npc.job}` : '赋闲在家'}，门前冷落了不少。`,
      category: '朝堂', truth: 'true', heat: rngInt(state, 42, 68),
      aboutIds: [dm.npc.id], resultText: `确有此事。${dm.npc.name}这回算是栽了。`, source: 'event',
    }));
  }
  for (const nc of ctx.newcomers) {
    builders.push(() => ({
      title: `江湖新面孔：${nc.name}入京`,
      text: `近来汴京多了个生面孔，名叫${nc.name}，${nc.identity || '来历不明'}。有人说此人身上带着故事。`,
      category: '江湖', truth: 'true', heat: rngInt(state, 30, 50),
      aboutIds: [nc.id], resultText: `确有此人，${nc.name}如今就在京中讨生活。`, source: 'event',
    }));
  }
  // 玩家情事
  const romanceIds = [...new Set([...p.partners, ...p.lovers, ...p.ambiguous])].filter((id) => { const n = getNpc(state, id); return n && n.alive; });
  if (romanceIds.length >= 2) {
    builders.push(() => ({
      title: `${state.name}左右逢源，后院怕是要起火`,
      text: `有人数了数，${state.name}近来身边围着的不止一位。${romanceIds.slice(0, 3).map((id) => getNpc(state, id)?.name || '神秘人').join('、')}……茶楼里的闲话，已经编排到了第三回。`,
      category: '风月', truth: 'true', heat: rngInt(state, 58, 82),
      aboutIds: romanceIds.slice(0, 3), aboutPlayer: true,
      resultText: '确有此事。至于是福是祸，就看你怎么收场了。', source: 'event',
    }));
  } else if (romanceIds.length === 1) {
    const only = getNpc(state, romanceIds[0]);
    builders.push(() => ({
      title: `${state.name}与${only ? only.name : '神秘人'}出双入对`,
      text: `近来常有人瞧见${state.name}与${only ? only.name : '一位神秘人'}同进同出，举止亲昵。`,
      category: '风月', truth: 'true', heat: rngInt(state, 44, 66),
      aboutIds: romanceIds.slice(0, 1), aboutPlayer: true,
      resultText: `确有此事。${only ? only.name : '那位'}与${state.name}近来走得很近。`, source: 'event',
    }));
  }
  if (p.isEmperor) {
    builders.push(() => ({
      title: `新帝登基，朝野观望`,
      text: `${state.name}登临大宝，改元未定，百官皆在揣度新朝风向。茶楼里说书的已经编了三段新词。`,
      category: '宫廷', truth: 'true', heat: rngInt(state, 66, 86),
      aboutIds: [], aboutPlayer: true, resultText: '确有其事。新朝初立，人心未定。', source: 'event',
    }));
  } else if (p.isRuler) {
    builders.push(() => ({
      title: `新主执掌${factionNameOf(p.factionId)}，旧人惴惴`,
      text: `${state.name}接掌${factionNameOf(p.factionId)}的消息传开，有人连夜登门道贺，也有人悄悄烧了旧信。`,
      category: '江湖', truth: 'true', heat: rngInt(state, 55, 78),
      aboutIds: [], aboutPlayer: true, resultText: '确有其事。新主上位，旧人各有打算。', source: 'event',
    }));
  }

  let guard = 0;
  while (builders.length < need + 2 && guard++ < 10) {
    const spec = makeRumorSpec(state);
    if (!spec) break;
    builders.push(() => spec);
  }

  // 洗牌后取 need 条（保证事件型与传闻型混合）
  for (let i = builders.length - 1; i > 0; i--) {
    const j = rngInt(state, 0, i);
    [builders[i], builders[j]] = [builders[j], builders[i]];
  }
  const chosen = builders.slice(0, need);
  const made = [];
  for (const build of chosen) {
    const spec = build();
    if (!spec) continue;
    // 避免与已有风闻完全重题
    if (state.v2.world.gossip.some((g) => g.title === spec.title)) continue;
    made.push(makeGossip(state, spec));
  }
  // 数量不足则补传闻
  let extra = 0;
  while (made.length < need && extra++ < 6) {
    const spec = makeRumorSpec(state);
    if (!spec) break;
    if (state.v2.world.gossip.some((g) => g.title === spec.title)) continue;
    made.push(makeGossip(state, spec));
  }
  p.flags.gossipAddedThisMonth = already + made.length;
  return made;
}

/* ================================================================== */
/* 七、事件：生成、读取、结算                                          */
/* ================================================================== */

function makeChoice(label, hint, outcomeText, effects) {
  return { label, hint, outcomeText, effects: effects || {} };
}

function statValue(state, stat) {
  if (stat === 'influence' || stat === 'leadership' || stat === 'health') return Number(state.v2.player[stat]) || 0;
  if (stat === 'energy') return Number(state.v2.energy) || 0;
  if (stat === 'silver') return Number(state.silver) || 0;
  if (stat === 'fame' || stat === 'chivalry' || stat === 'martial') return Number(state[stat]) || 0;
  return 0;
}

function pushEvent(state, spec) {
  const world = state.v2.world;
  const aboutIds = (spec.aboutIds || []).filter((id) => getNpc(state, id));
  const names = aboutIds.map((id) => getNpc(state, id).name);
  if (spec.aboutPlayer) names.push(state.name);
  const event = {
    id: `evt_${world.eventSeq++}`,
    template: spec.template || 'event',
    title: spec.title || '江湖事',
    text: spec.text || '',
    kind: spec.kind || 'event',
    aboutIds,
    aboutNames: names,
    aboutPlayer: !!spec.aboutPlayer,
    choices: (spec.choices || []).map((c) => ({ ...c, effects: c.effects || {}, check: c.check || null })),
    monthIndex: state.v2.monthIndex,
    monthLabel: monthLabelOf(state),
  };
  world.pendingEvents.push(event);
  return event;
}

export function getPendingEvents(state) {
  if (!state || !state.v2 || !state.v2.world) return [];
  return state.v2.world.pendingEvents || [];
}

/**
 * 应用一组事件/行动效果，返回 { deltas, relationDeltas, ending, succession, text }。
 * effects 支持：
 *  玩家数值：silver, mood, influence, leadership, health, energy, fame, chivalry, martial
 *  单 NPC 映射：affection/trust/jealousy/security/loyalty: { npcId: delta }
 *  群体：affectionOthers/jealousyOthers/loyaltyOthers: { exceptIds:[], delta }
 *  其他：npcFlags: {npcId:{k:v}}, npcStats: {npcId:{influence,wealth,health,might,wit,charm}},
 *        playerFlags: {k:v}, spawnGossip: [spec...], designateHeir: npcId,
 *        downfall: 'deposed'|'conquest'|'impeach'|'abdicate', text
 */
function applyEffectBundle(state, effects) {
  const eff = isObj(effects) ? effects : {};
  const player = state.v2.player;
  const res = makeResult('', '');
  const touched = new Set();

  for (const key of ['silver', 'mood', 'fame', 'chivalry', 'martial', 'influence', 'leadership', 'health', 'energy']) {
    if (eff[key] == null || !Number.isFinite(Number(eff[key]))) continue;
    const actual = applyPlayerStat(state, key, Number(eff[key]));
    addDelta(res, key, actual);
  }

  // 单 NPC 映射
  for (const field of ['affection', 'trust', 'jealousy', 'security', 'loyalty']) {
    const map = eff[field];
    if (!isObj(map)) continue;
    for (const [nid, delta] of Object.entries(map)) {
      const npc = getNpc(state, nid);
      if (!npc || !npc.alive) continue;
      let actual = 0;
      if (field === 'affection') actual = changeAffection(state, npc, delta);
      else if (field === 'loyalty') {
        if (npc.loyalty == null || loyaltyRuleFor(state, npc) === 'none') continue;
        actual = changeNpcField(npc, 'loyalty', delta);
      } else actual = changeNpcField(npc, field, delta);
      if (actual !== 0) {
        touched.add(npc.id);
        res.relationDeltas.push({ npcId: npc.id, name: npc.name, field, delta: actual });
      }
    }
  }

  // 群体：affectionOthers / jealousyOthers / loyaltyOthers
  for (const [key, field] of [['affectionOthers', 'affection'], ['jealousyOthers', 'jealousy'], ['loyaltyOthers', 'loyalty']]) {
    const spec = eff[key];
    if (!isObj(spec)) continue;
    const except = new Set(Array.isArray(spec.exceptIds) ? spec.exceptIds : []);
    const delta = Number(spec.delta) || 0;
    if (!delta) continue;
    for (const npc of state.v2.world.npcs) {
      if (!npc.alive || except.has(npc.id) || npc.age < 18) continue;
      if (field === 'affection') {
        const st = romanceStatusOf(state, npc);
        if (st === 'none' && (npc.affection || 0) < 50) continue;
        const actual = changeAffection(state, npc, delta);
        if (actual !== 0) {
          touched.add(npc.id);
          res.relationDeltas.push({ npcId: npc.id, name: npc.name, field: 'affection', delta: actual });
        }
      } else if (field === 'jealousy') {
        const st = romanceStatusOf(state, npc);
        if (st === 'none' && (npc.affection || 0) < 50) continue;
        const before = npc.jealousy || 0;
        npc.jealousy = clamp(before + delta, 0, 100);
        if (npc.jealousy !== before) {
          touched.add(npc.id);
          res.relationDeltas.push({ npcId: npc.id, name: npc.name, field: 'jealousy', delta: npc.jealousy - before });
        }
      } else if (field === 'loyalty') {
        if (npc.loyalty == null || loyaltyRuleFor(state, npc) === 'none') continue;
        const actual = changeNpcField(npc, 'loyalty', delta);
        if (actual !== 0) {
          touched.add(npc.id);
          res.relationDeltas.push({ npcId: npc.id, name: npc.name, field: 'loyalty', delta: actual });
        }
      }
    }
  }

  // NPC 旗标 / 属性
  if (isObj(eff.npcFlags)) {
    for (const [nid, flags] of Object.entries(eff.npcFlags)) {
      const npc = getNpc(state, nid);
      if (!npc) continue;
      for (const [k, v] of Object.entries(flags || {})) npc.flags[k] = v;
    }
  }
  if (isObj(eff.npcStats)) {
    for (const [nid, stats] of Object.entries(eff.npcStats)) {
      const npc = getNpc(state, nid);
      if (!npc) continue;
      for (const [k, v] of Object.entries(stats || {})) {
        if (k === 'influence') npc.influence = clamp((Number(npc.influence) || 0) + Number(v || 0), 0, 100);
        else if (k === 'health') npc.health = clamp((Number(npc.health) || 0) + Number(v || 0), 0, 100);
        else if (k === 'wealth') npc.wealth = Math.max(0, (Number(npc.wealth) || 0) + Number(v || 0));
        else if (k === 'might' || k === 'wit' || k === 'charm') npc[k] = clamp((Number(npc[k]) || 0) + Number(v || 0), 0, 100);
        else if (k === 'classTier') npc.classTier = clamp((Number(npc.classTier) || 1) + Number(v || 0), 1, 5);
      }
    }
  }
  // 结为同心侣（抢婚 / 旧情复燃等事件用）
  if (typeof eff.makePartner === 'string') {
    const npc = getNpc(state, eff.makePartner);
    if (npc && npc.alive && canRomance(state, npc)) {
      if (!player.partners.includes(npc.id)) player.partners.push(npc.id);
      player.lovers = player.lovers.filter((id) => id !== npc.id);
      player.ambiguous = player.ambiguous.filter((id) => id !== npc.id);
      npc.flags.tongxin = true;
      npc.flags.tongxinMonth = state.v2.monthIndex;
      npc.affection = clamp(Math.max(Number(npc.affection) || 0, 70), 0, 100);
      npc.affectionTier = getAffectionTier(state, npc);
      ensureMet(state, npc);
      recordMilestone(state, npc, 'partner', '同心', { log: true, text: `你与${npc.name}结为同心侣，从此祸福同担。` });
      addV2Log(state, 'romance', `结为同心侣 · ${npc.name}`, `众目睽睽之下，你与${npc.name}以同心契相许。`);
    }
  }
  if (isObj(eff.playerFlags)) {
    for (const [k, v] of Object.entries(eff.playerFlags)) player.flags[k] = v;
  }
  if (Array.isArray(eff.spawnGossip)) {
    for (const spec of eff.spawnGossip) if (isObj(spec)) makeGossip(state, { ...spec, source: 'event' });
  }
  if (typeof eff.designateHeir === 'string') {
    setHeirInternal(state, eff.designateHeir);
  }
  if (typeof eff.joinFactionId === 'string') {
    const f = state.v2.world.factions.find((x) => x.id === eff.joinFactionId);
    if (f && !state.v2.player.factionId && !state.v2.player.isRuler && !state.v2.player.isEmperor) {
      state.v2.player.factionId = f.id;
      state.v2.player.factionName = f.name;
      state.v2.player.rank = 0;
      state.v2.player.rankTitle = (f.ladder && f.ladder[0]) || f.memberTitle || '门人';
      if (state.v2.player.flags && state.v2.player.flags.factionInvites) delete state.v2.player.flags.factionInvites[f.id];
      addV2Log(state, 'power', `加入${f.name}`, `你应下${f.name}的邀请，成为${state.v2.player.rankTitle}。`);
    }
  }

  finalizeRelationDeltas(res);

  // 失势 / 退位 / 被废 / 亡国
  if (typeof eff.downfall === 'string' && ['deposed', 'conquest', 'impeach', 'abdicate'].includes(eff.downfall)) {
    const out = handlePlayerEnding(state, eff.downfall);
    res.ending = out.ending || null;
    res.succession = out.succession || null;
  }
  res.text = typeof eff.text === 'string' ? eff.text : '';
  return { deltas: res.deltas, relationDeltas: res.relationDeltas, ending: res.ending || null, succession: res.succession || null, text: res.text };
}

function applyChoiceEffects(state, choice) {
  let effects = choice && choice.effects ? choice.effects : {};
  if (choice && choice.check && typeof choice.check.min === 'number') {
    const passed = statValue(state, choice.check.stat) >= choice.check.min;
    effects = passed ? (choice.check.success || {}) : (choice.check.fail || {});
  }
  const bundle = applyEffectBundle(state, effects);
  // 事件导致健康归零 → 身故
  if (!bundle.ending && !state.v2.player.flags.dead && (Number(state.v2.player.health) || 0) <= 0) {
    const out = handlePlayerEnding(state, 'death');
    bundle.ending = out.ending || null;
    bundle.succession = out.succession || null;
  }
  return bundle;
}

/** 结算待处理事件。choice.followupText / outcomeText / effects.text 依次作为结果文案。 */
export function resolveEvent(state, eventId, choiceIndex) {
  if (!state || !state.v2) return { ok: false, reason: '状态无效' };
  const list = state.v2.world.pendingEvents || [];
  const idx = list.findIndex((e) => e && e.id === eventId);
  if (idx < 0) return { ok: false, reason: '事件已结束或不存在' };
  const event = list[idx];
  const index = choiceIndex;
  if (!Number.isInteger(index) || index < 0 || index >= (event.choices || []).length) {
    return { ok: false, reason: '请选择应对方式' };
  }
  const choice = event.choices[index];
  list.splice(idx, 1);

  const bundle = applyChoiceEffects(state, choice);
  const res = makeResult(event.title, '');
  res.deltas = bundle.deltas;
  res.relationDeltas = bundle.relationDeltas;
  res.ending = bundle.ending || null;
  res.succession = bundle.succession || null;
  res.text = choice.followupText || bundle.text || choice.outcomeText || '';
  res.pendingEvents = [];

  if (event.kind === 'faction_invite' && event.template === 'faction_invite') {
    const inv = state.v2.player.flags && state.v2.player.flags.factionInvites;
    if (inv) {
      for (const key of Object.keys(inv)) if (inv[key] === 'asked') inv[key] = 'declined';
    }
  }
  const logKind = event.kind === 'crisis' ? 'crisis'
    : (event.kind === 'jealousy' || event.kind === 'dogblood') ? 'romance'
      : event.kind === 'cross' ? 'power'
        : event.kind === 'family' ? 'family' : 'event';
  addV2Log(state, logKind, event.title, res.text);
  touch(state);
  return res;
}

/* ---------- 风闻发酵事件 ---------- */

function buildGossipBoomEvent(state, g) {
  const world = state.v2.world;
  const targetIds = (g.aboutIds || []).filter((id) => { const n = getNpc(state, id); return n && n.alive; });
  const primary = targetIds.length ? getNpc(state, targetIds[0]) : null;
  const names = g.aboutNames && g.aboutNames.length ? g.aboutNames.join('、') : '几位当事人';
  let choices;
  if (g.aboutPlayer || !primary) {
    choices = [
      makeChoice('顺势自夸，把名声再抬一抬', '既然都在议论，不如让他们议论得更起劲些', '你托人在茶楼里添了几句“亲眼所见”，风闻越传越玄，你的名字倒真被更多人记住了。', { fame: 2, influence: 1, mood: 2 }),
      makeChoice('置之不理', '流言止于智者，也止于没空理会的人', '你照常开门、照常喝茶。三天后，新的热闹盖过了旧的，没人再提这茬。', { mood: 2 }),
      makeChoice('出面澄清', '花些银子把话说明白', '你请了几位相熟的茶客吃茶，把来龙去脉说了一遍。风闻渐渐平息，只是多少花了些钱。', { silver: -20, mood: 2, playerFlags: { gossipClarified: true } }),
    ];
  } else {
    choices = [
      makeChoice('继续添火', '越乱越好，正好看看谁坐不住', `你让人把话递得更远。${primary.name}被推到了风口浪尖，门前的访客少了，脸色也一日比一日难看。`, { npcStats: { [primary.id]: { influence: -4, wealth: -5 } }, influence: 1, spawnGossip: [{ title: `风闻愈演愈烈：${primary.name}闭门不出`, text: `${primary.name}连着几日没有露面，门口只留了一个挡客的小厮。`, category: '江湖', truth: 'true', heat: 62, aboutIds: [primary.id], resultText: `确有其事。${primary.name}被流言缠身，索性闭门避风头。`, source: 'event' }] }),
      makeChoice('见好就收', '火候差不多了，再烧怕烧到自己', '你收了手，不再递话。风闻没了新的柴火，慢慢凉了下去。', { mood: 3 }),
      makeChoice('替当事人澄清', '花些银子，卖个人情', `你出了银子，又托人递话，把风闻压了下去。${primary.name}听说后，托人送来一句谢。`, { silver: -20, mood: 2, trust: { [primary.id]: 5 } }),
    ];
  }
  return pushEvent(state, {
    template: 'gossip_boom',
    title: `风闻发酵：${g.title}`,
    text: `「${g.title}」越传越离谱，${names}已被推到了风口浪尖。再这么传下去，怕是要出真事。`,
    kind: 'gossip',
    aboutIds: targetIds,
    aboutPlayer: !!g.aboutPlayer,
    choices,
  });
}

/* ---------- 吃醋 / 修罗场 ---------- */

function activeJealousyTargets(state, exceptId) {
  const p = state.v2.player;
  const ids = [...new Set([...p.partners, ...p.lovers, ...p.ambiguous])].filter((id) => id !== exceptId);
  return ids.map((id) => getNpc(state, id)).filter((n) => n && n.alive);
}

function pushJealousyEvent(state, a, b, severe) {
  const world = state.v2.world;
  if (world.pendingEvents.some((e) => e.template && e.template.startsWith('jealousy_') && e.aboutIds && e.aboutIds.includes(a.id))) return null;
  const bName = b ? b.name : '旁人';
  const base = { template: 'jealousy_confront', kind: 'jealousy', aboutIds: [a.id, b ? b.id : null].filter(Boolean), aboutNames: [a.name, bName] };

  if (!severe) {
    const ev = pushEvent(state, {
      ...base,
      template: 'jealousy_confront',
      title: `醋海生波 · ${a.name}`,
      text: `${a.name}听闻你与${bName}走得近，脸色沉了下来。${a.possessiveness >= 65 ? 'TA没有当场发作，只是把你惯用的那只茶盏收了起来。' : 'TA嘴上说着“无妨”，手里的帕子却绞得死紧。'}`,
      choices: [
        makeChoice('温言安抚', '放低身段，好声好气地哄一哄', '你放下身段，温言软语地哄了半日。TA的脸色总算缓了下来，末了还嗔你一句“就你会说”。', { affection: { [a.id]: 6 }, jealousy: { [a.id]: -25 }, security: { [a.id]: 12 }, trust: { [a.id]: 4 }, mood: -1 }),
        makeChoice('公开给名分', '当众给TA一个说法', '你当着众人的面，给了TA一个名分。TA怔住了，耳根慢慢红起来，角落里却有人捏紧了茶盏。', { affection: { [a.id]: 8 }, jealousy: { [a.id]: -30 }, security: { [a.id]: 16 }, jealousyOthers: { exceptIds: [a.id], delta: 10 }, playerFlags: { publicFavor: a.id }, mood: 2 }),
        makeChoice('冷处理', '不解释，随TA去', '你没解释，只说“别多想”。TA没再问，可接下来几日，话明显少了。', { affection: { [a.id]: -6 }, trust: { [a.id]: -4 }, jealousy: { [a.id]: 12 }, security: { [a.id]: -8 } }),
        makeChoice(`偏心${bName}`, '当着TA的面护着另一位', `你把${bName}护在身后，对${a.name}道“别闹了”。TA的笑僵在脸上，转身就走。`, { affection: { [a.id]: -10, ...(b ? { [b.id]: 5 } : {}) }, jealousy: { [a.id]: 18 }, security: { [a.id]: -12 }, mood: -2 }),
      ],
    });
    return ev;
  }

  // 狗血档
  let subtype;
  if (a.possessiveness >= 70 && (a.affection || 0) >= 65) subtype = 'kill';
  else if ((a.security || 0) <= 35) subtype = 'poison';
  else subtype = 'elope';

  if (subtype === 'kill') {
    return pushEvent(state, {
      ...base,
      template: 'jealousy_dogblood',
      title: `情杀未遂 · ${a.name}`,
      text: `${a.name}约${bName}在州桥边“说清楚”。你赶到时，TA袖里滑出一柄短匕，眼里是你从没见过的光。`,
      choices: [
        makeChoice(`护住${bName}，厉声喝止`, '先把人护在身后', `你一把将${bName}拉到身后，喝道“住手”。${a.name}的匕首停在半空，看了你很久，忽然笑了一声，把刀扔进了河里。`, { affection: { [a.id]: -15, ...(b ? { [b.id]: 6 } : {}) }, jealousy: { [a.id]: 10 }, security: { [a.id]: -10 }, npcFlags: { [a.id]: { attemptedViolence: true } }, spawnGossip: [{ title: `${a.name}夜约${bName}，州桥边动了刀`, text: `有人瞧见${a.name}与${bName}在州桥边争执，${a.name}手里似乎握着利器，幸亏被人拦下。`, category: '风月', truth: 'true', heat: 72, aboutIds: [a.id, b?.id].filter(Boolean), resultText: '确有此事。所幸未伤及人命，只是这梁子算是结下了。', source: 'event' }] }),
        makeChoice('先安抚TA，许以名分', '稳住眼前这尊煞神', `你慢慢走过去，握住${a.name}的手腕，低声道“我在这儿”。TA的眼泪一下子落下来，匕首当啷一声掉在地上。`, { affection: { [a.id]: 8, ...(b ? { [b.id]: -8 } : {}) }, jealousy: { [a.id]: -25 }, security: { [a.id]: 15 }, text: '' }),
        makeChoice('将TA禁足外派', '先隔开，再慢慢处置', `你命人把${a.name}带下去，禁足三月。TA没有挣扎，只回头看了你一眼，那眼神让你后背发凉。`, { affection: { [a.id]: -20 }, jealousy: { [a.id]: -10 }, security: { [a.id]: 5 }, npcStats: { [a.id]: { influence: -5 } }, playerFlags: { fearA: a.id } }),
      ],
    });
  }
  if (subtype === 'poison') {
    return pushEvent(state, {
      ...base,
      template: 'jealousy_dogblood',
      title: `下毒构陷 · ${a.name}`,
      text: `${bName}饮了你递的茶，忽然面色发白。查来查去，茶里的东西竟是从${a.name}房里流出来的。`,
      choices: [
        makeChoice('彻查到底，还人清白', '一查到底，不姑息', `你把事情查了个底朝天，证据摆在${a.name}面前。TA起初不认，后来只是低着头说：“我只是不想输。”`, { affection: { [a.id]: -18, ...(b ? { [b.id]: 8 } : {}) }, trust: { ...(b ? { [b.id]: 6 } : {}) }, loyalty: { [a.id]: -12 }, jealousy: { [a.id]: -5 }, npcFlags: { [a.id]: { exposedPoison: true } }, spawnGossip: [{ title: `${a.name}涉嫌下毒，被当众对质`, text: `听雨茶肆那桩“茶中异物”的事传开了，矛头直指${a.name}。`, category: '风月', truth: 'true', heat: 76, aboutIds: [a.id, b?.id].filter(Boolean), resultText: '确有其事。人赃并获，${a.name}百口莫辩。'.replace('${a.name}', a.name), source: 'event' }] }),
        makeChoice('压下此事，私下敲打', '家丑不可外扬', `你把事情压了下来，只私下敲打了${a.name}几句。TA乖顺地应了，可你知道，有些念头一旦起了，就压不回去。`, { affection: { [a.id]: 4, ...(b ? { [b.id]: 2 } : {}) }, trust: { [a.id]: -6 }, jealousy: { [a.id]: -10 }, security: { [a.id]: 5 }, silver: -15 }),
        makeChoice(`借机冷落${a.name}，独宠${bName}`, '趁势把心偏到底', `你当着${a.name}的面，把${bName}护得密不透风。TA站在廊下，指甲掐进了掌心。`, { affection: { [a.id]: -12, ...(b ? { [b.id]: 6 } : {}) }, jealousy: { [a.id]: 15 }, security: { [a.id]: -8 } }),
      ],
    });
  }
  return pushEvent(state, {
    ...base,
    template: 'jealousy_dogblood',
    title: `私奔之约 · ${a.name}`,
    text: `${a.name}收拾好了包袱，在城门口等你：“跟我走吧，去一个没人认识我们的地方。茶肆、权位、那些人——都别管了。”`,
    choices: [
      makeChoice('答应TA，随TA远走', '把一切都抛下', `你握住了TA的手。那一日城门外的风很大，身后是半座汴京，身前只有TA。你们走了很远，远到旧人旧事都成了风里的传闻。`, { affection: { [a.id]: 12 }, jealousy: { [a.id]: -50 }, security: { [a.id]: 20 }, jealousyOthers: { exceptIds: [a.id], delta: 15 }, mood: 8, playerFlags: { elopedWith: a.id } }),
      makeChoice('婉言相劝，许以将来', '既不舍，也不走', `你替TA拢了拢被风吹乱的鬓发，说“再等等我”。TA看着你，很久，才慢慢点了点头。`, { affection: { [a.id]: 2 }, jealousy: { [a.id]: -10 }, security: { [a.id]: 5 } }),
      makeChoice('断然拒绝，划清界限', '你选的是这条路，不是TA', `你把手抽了回来：“我走不了。”TA怔了怔，提起包袱转身就走，没有回头。`, { affection: { [a.id]: -18 }, jealousy: { [a.id]: 5 }, security: { [a.id]: -15 }, mood: -2 }),
    ],
  });
}

/** 玩家对 target 做浪漫/亲近动作后，其他有感情/名分的 NPC 按 占有欲/安全感/名分 增加嫉妒并可能触发事件。 */
function triggerJealousy(state, targetNpcId, intensity) {
  const events = [];
  const target = getNpc(state, targetNpcId);
  for (const npc of state.v2.world.npcs) {
    if (!npc.alive || npc.id === targetNpcId || npc.age < 18) continue;
    const st = romanceStatusOf(state, npc);
    let factor = 0;
    if (st === 'partner') factor = 1.0;
    else if (st === 'lover') factor = 1.1;
    else if (st === 'ambiguous') factor = 1.2;
    else if ((npc.affection || 0) >= 50) factor = 0.5;
    else continue;
    const possess = Number(npc.possessiveness) || 50;
    const sec = Number(npc.security) || 50;
    const aff = Number(npc.affection) || 0;
    let inc = intensity * factor * (0.6 + possess / 100) * (1.15 - sec / 200) * (0.7 + aff / 150);
    inc = Math.max(1, Math.round(inc));
    npc.jealousy = clamp((npc.jealousy || 0) + inc, 0, 100);
    if (npc.jealousy >= 60) {
      const last = npc.flags.lastJealousyMonth;
      if (last == null || state.v2.monthIndex - last >= 2 || last === state.v2.monthIndex) {
        // 同一月内允许一次；跨月冷却 2 个月
        if (last === state.v2.monthIndex) continue;
        const ev = pushJealousyEvent(state, npc, target, npc.jealousy >= 85);
        if (ev) {
          npc.flags.lastJealousyMonth = state.v2.monthIndex;
          events.push(ev);
        }
      }
    }
  }
  return events;
}

/** 月度残留醋意：上个月攒下的嫉妒尚未消解，可能继续发酵。 */
function maybePushLingeringJealousy(state) {
  const events = [];
  for (const npc of state.v2.world.npcs) {
    if (!npc.alive || npc.age < 18) continue;
    if (romanceStatusOf(state, npc) === 'none') continue;
    if ((npc.jealousy || 0) < 60) continue;
    const last = npc.flags.lastJealousyMonth;
    if (last != null && state.v2.monthIndex - last < 2) continue;
    const targets = activeJealousyTargets(state, npc.id);
    if (!targets.length) continue;
    const target = rngPick(state, targets);
    const ev = pushJealousyEvent(state, npc, target, npc.jealousy >= 85);
    if (ev) {
      npc.flags.lastJealousyMonth = state.v2.monthIndex;
      events.push(ev);
      break;
    }
  }
  return events;
}

/* ---------- 高好感/高忠诚交叉事件（4 类） ---------- */

function pushCrossEvent(state, key, npc) {
  const id = npc.id;
  const name = npc.name;
  let title = '';
  let text = '';
  let choices = [];
  if (key === 'cross_high_aff_low_loyal') {
    title = `旧情与权位 · ${name}`;
    text = `${name}与你情分不浅，可论起忠心来，却总隔着一层。有人瞧见TA深夜与你的对头密谈，出来时袖里鼓鼓的。`;
    choices = [
      makeChoice('给名分，也给出路', '把话挑明，许一个正经名分', '你给了TA一个正经名分，也把话挑明。TA怔了半晌，把袖里的东西掏出来放在了案上。', { affection: { [id]: 5 }, loyalty: { [id]: 16 }, trust: { [id]: 6 }, influence: -1 }),
      makeChoice('不动声色，暗中试探', '只看不说，看TA如何自处', '你只当没看见，转头却让人盯紧了TA。几日后，TA把知道的事一五一十说了。', { affection: { [id]: 2 }, trust: { [id]: -4 }, loyalty: { [id]: 6 } }),
      makeChoice('冷落问罪', '当面把话问透', '你把茶盏往桌上一顿：“你背着我在做什么？”TA脸色白了又红，摔门而去。', { affection: { [id]: -12 }, loyalty: { [id]: -8 }, jealousy: { [id]: 6 } }),
      makeChoice('先发制人，夺其权柄', '宁可错杀，不可放过', '你连夜收了TA手里的差事。TA没闹，只是看你的眼神，从那天起就变了。', { loyalty: { [id]: -18 }, npcStats: { [id]: { influence: -10 } }, influence: 2 }),
    ];
  } else if (key === 'cross_high_loyal_low_aff') {
    title = `死谏 · ${name}`;
    text = `${name}跪在阶下，捧着一本账簿，一条一条数你近来的不是。满堂屏息，只等你一句话。`;
    choices = [
      makeChoice('纳谏，当众认错', '听进去，也让人看见你听得进去', '你走下丹墀，亲手把TA扶起来，当众认了错。满堂愕然，继而心服。', { affection: { [id]: 5 }, loyalty: { [id]: 8 }, influence: 2, leadership: 1, playerFlags: { acceptedRemonstrance: true } }),
      makeChoice('斥退，嫌其多事', '忠言逆耳，你不爱听', '“退下。”你只说了两个字。TA捧着账簿退了出去，那本账簿再没出现在你面前。', { affection: { [id]: -8 }, loyalty: { [id]: -14 }, influence: -2, spawnGossip: [{ title: `${name}当廷进谏，被斥退`, text: `${name}捧着账簿在阶下说了半个时辰，末了只换来两个字：“退下。”`, category: '朝堂', truth: 'true', heat: 56, aboutIds: [id], resultText: '确有此事。忠言逆耳，满朝都看在眼里。', source: 'event' }] }),
      makeChoice('赏赐安抚，却不改', '给钱给脸，就是不改', '你赏了TA一匣子银锭，又温言抚慰了几句。TA叩谢了，可你知道，TA没被说服。', { silver: -30, loyalty: { [id]: 6 }, affection: { [id]: 3 } }),
    ];
  } else if (key === 'cross_both_high') {
    title = `死忠 · ${name}`;
    text = `${name}对你又敬又爱，连你的私事都要替你打点。只是这份心意太重，重得压到了别人的地盘上。`;
    choices = [
      makeChoice('托付重任', '把要紧事交给最信得过的人', '你把一件要事郑重托付给TA。TA接过去的时候，手都在抖，眼睛却亮得惊人。', { loyalty: { [id]: 8 }, affection: { [id]: 5 }, influence: 2, leadership: 1 }),
      makeChoice('公开名分，昭告众人', '让所有人都知道TA是你的人', '你当众给了TA一个名分。TA笑了，角落里有人捏碎了手里的茶盏。', { affection: { [id]: 8 }, loyalty: { [id]: 4 }, security: { [id]: 10 }, jealousyOthers: { exceptIds: [id], delta: 10 } }),
      makeChoice('保持距离，公事公办', '情分是情分，规矩是规矩', '你把话挑明：“公是公，私是私。”TA低头应了声是，退出去时背脊挺得笔直。', { affection: { [id]: -8 }, loyalty: { [id]: -5 } }),
    ];
  } else {
    title = `反水 · ${name}`;
    text = `${name}既与你不亲，也谈不上多忠心。近来TA与你的对头来往频密，席间没少说你的事。`;
    choices = [
      makeChoice('雷霆震慑', '拿一桩旧案敲山震虎', '你把TA叫来，把一桩旧案摔在桌上。TA吓得脸色发白，此后见你都绕着走。', { influence: 2, loyalty: { [id]: -12 }, trust: { [id]: -8 }, npcFlags: { [id]: { intimidated: true } } }),
      makeChoice('重金收买', '给够好处，买一时安分', '你让人送去一匣银锭，外加一句“往后有你的好处”。TA收了，态度软了，可你也说不清买来的是忠心还是胃口。', { silver: -45, loyalty: { [id]: 16 }, affection: { [id]: 4 }, trust: { [id]: 4 } }),
      makeChoice('先下手为强，贬黜出局', '把隐患提前拔掉', '你一道手令，把TA贬去了闲职。隐患除了，可满朝都看在眼里：跟着你，未必有好下场。', { loyalty: { [id]: -20 }, npcStats: { [id]: { influence: -12 } }, influence: 1, loyaltyOthers: { exceptIds: [id], delta: -4 } }),
      makeChoice('推心置腹，宽容以待', '赌一把人心', '你屏退左右，与TA谈了半宿。TA出来时眼睛红红的，此后倒真安分了不少。', { affection: { [id]: 8 }, loyalty: { [id]: 7 }, trust: { [id]: 5 } }),
    ];
  }
  return pushEvent(state, {
    template: key,
    title,
    text,
    kind: 'cross',
    aboutIds: [id],
    choices,
  });
}

function maybePushCrossEvents(state) {
  const p = state.v2.player;
  if (!(p.isEmperor || p.isRuler)) return null;
  const candidates = state.v2.world.npcs.filter((n) => n.alive && n.age >= 18 && isPowerRelation(state, n)
    && n.loyalty != null
    && !(n.flags.lastCrossMonth != null && state.v2.monthIndex - n.flags.lastCrossMonth < 2));
  if (!candidates.length) return null;
  const cats = [
    ['cross_high_aff_low_loyal', (n) => (n.affection || 0) >= 65 && n.loyalty <= 30],
    ['cross_high_loyal_low_aff', (n) => n.loyalty >= 70 && (n.affection || 0) <= 35],
    ['cross_both_high', (n) => (n.affection || 0) >= 65 && n.loyalty >= 70],
    ['cross_both_low', (n) => (n.affection || 0) <= 35 && n.loyalty <= 35],
  ];
  for (const [key, test] of cats) {
    const pool = candidates.filter(test);
    if (!pool.length) continue;
    const npc = rngPick(state, pool);
    const ev = pushCrossEvent(state, key, npc);
    npc.flags.lastCrossMonth = state.v2.monthIndex;
    return ev;
  }
  return null;
}

/* ---------- 翻车事件（弹劾/逼宫/举义/行刺/情人反水） ---------- */

function pushCrisisEvent(state, type, npc) {
  const p = state.v2.player;
  const id = npc.id;
  const name = npc.name;
  const base = { kind: 'crisis', aboutIds: [id] };
  if (type === 'crisis_defect') {
    return pushEvent(state, {
      ...base,
      template: 'crisis_defect',
      title: `反水 · ${name}的背刺`,
      text: `${name}是你枕边的人，也是知道你最多秘密的人。今夜，你的对头拿着你亲笔写的密信找上门来——信是从${name}房里搜出来的。`,
      choices: [
        makeChoice('当面问罪，割席断义', '把信摔在TA脸上', '你把信摔在TA脸上。TA没辩解，只笑了一下：“你从来没信过我。”', { affection: { [id]: -18 }, loyalty: { [id]: -10 }, jealousy: { [id]: 12 }, trust: { [id]: -10 }, influence: 1 }),
        makeChoice('温言挽留，许以名分', '把TA留在身边，哪怕不知真假', '你屏退左右，替TA理了理衣领。TA哭着说了很多，你不知道哪句是真，却还是把人留在了身边。', { affection: { [id]: 8 }, loyalty: { [id]: 14 }, security: { [id]: 10 }, influence: -4 }),
        makeChoice('将计就计，反设一局', '赌一把自己算得过对方', '你早留了一手，那封密信是假的。对手拿着假信发难，反被你当廷戳穿。', { check: { stat: 'influence', min: 50, success: { influence: 4, loyalty: { [id]: -12 }, trust: { [id]: -8 }, npcStats: { [id]: { influence: -6 } }, text: '你早留了一手，那封密信是假的。对手拿着假信发难，反被你当廷戳穿，灰头土脸地告了病。' }, fail: { influence: -8, mood: -4, loyalty: { [id]: -8 }, text: '你算错了。假信成了真把柄，对手顺势咬下你一块肉，朝野哗然。' } } }),
      ],
    });
  }
  if (type === 'crisis_assassinate') {
    return pushEvent(state, {
      ...base,
      template: 'crisis_assassinate',
      title: `行刺 · ${name}的刀`,
      text: `夜半，一道黑影翻进${p.isEmperor ? '寝殿' : '内宅'}。你惊醒时，刀锋已到眼前——来的是${name}。`,
      choices: [
        makeChoice('拔剑相迎', '狭路相逢，看谁的剑更快', '', { check: { stat: 'martial', min: 50, success: { health: -6, influence: 2, mood: -3, loyalty: { [id]: -15 }, npcStats: { [id]: { health: -15, influence: -4 } }, text: '你侧身避过刀锋，反手一剑挑落对方兵刃。刺客被擒，供出了幕后之人。' }, fail: { health: -35, influence: -3, text: '你终究慢了一步。刀锋擦着心口划过去，血浸透了中衣，你靠着墙才没倒下。' } } }),
        makeChoice('高呼护驾，唤人救援', '赌护卫来得比刀快', '', { check: { stat: 'leadership', min: 45, success: { health: -8, loyalty: { [id]: -10 }, npcStats: { [id]: { influence: -5 } }, text: '你一声暴喝，护院甲士破门而入，刺客被乱刀逼退，仓皇翻墙而去。' }, fail: { health: -25, influence: -2, text: '你喊破了嗓子，才有人姗姗来迟。刺客已翻墙而去，只留下一地狼藉。' } } }),
        makeChoice('以身避锋，先退一步', '保命要紧', '你滚落床下，险险避过致命一击。等护卫赶来，刺客早已不见踪影。此事传出去，你的威望难免受损。', { health: -12, influence: -4, mood: -4, npcFlags: { [id]: { attemptedAssassination: true } } }),
      ],
    });
  }
  if (type === 'crisis_rebel') {
    return pushEvent(state, {
      ...base,
      template: 'crisis_rebel',
      title: `举义 · ${name}起兵`,
      text: `${name}在${npc.factionId === 'faction_shuofang' ? '朔方' : '外镇'}竖起大旗，檄文传遍州府，历数你的“十大罪”。乱军已过河，兵锋直指京城。`,
      choices: [
        makeChoice('御驾亲征', '把命押在马上', '', { check: { stat: 'martial', min: 58, success: { influence: 5, fame: 6, health: -8, loyalty: { [id]: -20 }, npcStats: { [id]: { influence: -10 } }, text: '你亲率禁军出城迎战，三战三捷。乱军溃散，叛首被部将绑了送来。' }, fail: { downfall: 'conquest', health: -15, text: '禁军一触即溃。你被亲兵架着退回城中，城门外已尽是叛军旗号。' } } }),
        makeChoice('下诏招安', '许以王侯，先熄了这把火', '一纸招安诏书送去，许以王侯之位。兵戈暂息，可天下人都知道：会哭的孩子有奶吃。', { silver: -120, influence: -4, loyalty: { [id]: 25 }, npcStats: { [id]: { influence: 3 } } }),
        makeChoice('退位让贤', '把位子让出去，换一条活路', '你脱了龙袍，命人写了逊位诏书。乱军入城那日，百姓夹道，喊的是别人的名字。', { downfall: 'abdicate' }),
      ],
    });
  }
  if (type === 'crisis_impeach') {
    return pushEvent(state, {
      ...base,
      template: 'crisis_impeach',
      title: `弹劾 · ${name}联名上疏`,
      text: `${name}联合一干旧臣递上奏疏，列数你“任人唯亲、赏罚不明、私相授受”。奏疏在堂上念了半个时辰，每一条都有人附和。`,
      choices: [
        makeChoice('当廷自辩，反查弹劾之人', '把水搅浑，看谁先沉不住气', '', { check: { stat: 'influence', min: 55, success: { influence: 3, loyalty: { [id]: -15 }, mood: -2, npcStats: { [id]: { influence: -6 } }, text: '你把奏疏一条条驳了回去，又当廷抖出对方两桩旧账。堂上静了，再没人敢接话。' }, fail: { downfall: 'impeach', text: '你辩了，可越辩越乱。奏疏准了，印绶收了，你被“体面”地请出了议事堂。' } } }),
        makeChoice('让权安抚，退一步', '让出些权柄，换一时安稳', '你让出两项权柄，又摆了一桌酒。弹劾的折子被压了下来，可你的话，从此没那么管用了。', { influence: -10, silver: -60, loyalty: { [id]: 18 } }),
        makeChoice('强硬镇压，杀鸡儆猴', '把带头的按下去', '', { check: { stat: 'martial', min: 50, success: { influence: 2, fame: -3, mood: -2, loyalty: { [id]: -25 }, loyaltyOthers: { exceptIds: [id], delta: -6 }, text: '你下令拿了为首之人。堂上再无人出声，可你听见的，是所有人心里那声冷笑。' }, fail: { downfall: 'impeach', text: '你低估了对方在朝中的根基。弹劾的折子变成了罢免的诏书，你的亲信一夜之间散了个干净。' } } }),
      ],
    });
  }
  // 宫变 / 逼宫
  return pushEvent(state, {
    ...base,
    template: 'crisis_coup',
    title: `宫变 · ${name}${p.isEmperor ? '逼宫' : '发难'}`,
    text: `${name}率亲信围了${p.isEmperor ? '宫门' : '议事堂'}，声称“清君侧、正朝纲”。刀已出鞘，今夜没有退路。`,
    choices: [
      makeChoice('调兵镇压', '看谁的人先倒戈', '', { check: { stat: 'martial', min: 55, success: { influence: 3, loyalty: { [id]: -18 }, mood: -4, npcStats: { [id]: { influence: -8 } }, text: '你亲自披甲登城，一声令下，甲士倒戈。逼宫的人被押了下去，朝野震动。' }, fail: { downfall: 'deposed', health: -12, text: '你调不动兵。宫门在眼前被撞开，甲士们低着头，没有一个人看你。' } } }),
      makeChoice('让步安抚，许以高位', '退半步，先过了今夜', '你退了半步，许出去一个高位与满箱金银。刀收了回去，可所有人都看见了你的退让。', { silver: -100, influence: -8, loyalty: { [id]: 20 }, npcStats: { [id]: { influence: 4 } } }),
      makeChoice('禅让退位，保全体面', '把位子让出去', '你摘下冠冕，把玉玺放在案上。宫门开了，你走出去的时候，没有人拦你。', { downfall: 'abdicate' }),
    ],
  });
}

function maybePushCrisisEvent(state) {
  const p = state.v2.player;
  if (!(p.isEmperor || p.isRuler)) return null;
  if (p.flags.lastCrisisMonth != null && state.v2.monthIndex - p.flags.lastCrisisMonth < 2) return null;
  const dangerous = state.v2.world.npcs.filter((n) => n.alive && n.age >= 16 && isPowerRelation(state, n)
    && n.loyalty != null && n.loyalty < 32 && (n.influence >= 38 || n.might >= 62));
  if (!dangerous.length) return null;
  const lover = dangerous.find((n) => (p.partners.includes(n.id) || p.lovers.includes(n.id)) && (n.affection || 0) >= 55 && n.id !== p.heirId);
  let npc;
  if (lover) npc = lover;
  else {
    dangerous.sort((a, b) => (b.influence + b.might * 0.5) - (a.influence + a.might * 0.5));
    npc = dangerous[0];
  }
  let type;
  if (lover) type = 'crisis_defect';
  else if (npc.flags.assassin || npc.outfitKey === 'assassin' || String(npc.job || '').includes('刺客')) type = 'crisis_assassinate';
  else if (npc.factionId === 'faction_shuofang' || (npc.might >= 65 && npc.influence >= 40)) type = 'crisis_rebel';
  else if (p.isEmperor) type = 'crisis_coup';
  else if (npc.factionId === 'faction_chaotang' || ['首辅', '御史', '尚书', '侍郎', '长老', '掌事', '统领'].some((t) => String(npc.rankTitle || '').includes(t) || String(npc.identity || '').includes(t))) type = 'crisis_impeach';
  else type = 'crisis_impeach';
  const ev = pushCrisisEvent(state, type, npc);
  p.flags.lastCrisisMonth = state.v2.monthIndex;
  return ev;
}

/* ---------- 狗血事件池：宴会修罗场 / 逼婚 / 旧爱归来 / 外戚干政 ---------- */

function romanticTiesAlive(state) {
  const p = state.v2.player;
  const ids = [...new Set([...(p.partners || []), ...(p.lovers || []), ...(p.ambiguous || [])])];
  return ids.map((id) => getNpc(state, id)).filter((n) => n && n.alive && n.age >= 18);
}

function romanticRank(state, npc) {
  const p = state.v2.player;
  if ((p.partners || []).includes(npc.id)) return 4;
  if ((p.lovers || []).includes(npc.id)) return 3;
  if ((p.ambiguous || []).includes(npc.id)) return 2;
  return 1;
}

function dogbloodEligibleTypes(state) {
  const p = state.v2.player;
  if (!playerIsAdult(state)) return [];
  const ties = romanticTiesAlive(state).sort((a, b) => romanticRank(state, b) - romanticRank(state, a));
  const types = [];
  const partner = ties.find((n) => (p.partners || []).includes(n.id));
  if ((p.isEmperor || p.isRuler) && partner) types.push('power_couple');
  if (ties.length >= 2) types.push('banquet');
  const forced = ties.find((n) => !(p.partners || []).includes(n.id) && (n.affection || 0) >= 55 && !(n.relations.spouseIds || []).some((sid) => { const s = getNpc(state, sid); return s && s.alive; }));
  if (forced) types.push('forced_marriage');
  const exes = (p.exPartnerIds || []).filter((id) => !(p.partners || []).includes(id)).map((id) => getNpc(state, id)).filter((n) => n && n.alive && n.age >= 18);
  if (exes.length && ties.length) types.push('old_lover');
  return { types, ties, partner, forced, exes };
}

function pushBanquetEvent(state, ties) {
  const p = state.v2.player;
  const sorted = [...ties].sort((a, b) => romanticRank(state, b) - romanticRank(state, a));
  const a = sorted[0];
  const b = sorted[1];
  if (!a || !b) return null;
  const aPartner = (p.partners || []).includes(a.id);
  const choices = [
    makeChoice(`当众护住${a.name}`, '把偏爱摆到台面上', `你当着满堂宾客，把${a.name}护在身侧，替TA挡了那杯酒。${b.name}坐在对面，笑意一点一点冷下去，指节在杯沿上捏得发白。`, {
      affection: { [a.id]: 6, [b.id]: -4 }, jealousy: { [b.id]: 22 }, security: { [a.id]: 10 }, trust: { [b.id]: -4 }, mood: 1,
      spawnGossip: [{ title: `${state.name}宴上偏心，${a.name}与${b.name}同席不同命`, text: `昨夜州桥酒肆那一席，${state.name}当众护着${a.name}，${b.name}全程没说几句话。席散后，有人瞧见${b.name}独自在河边站了很久。`, category: '风月', truth: 'true', heat: 68, aboutIds: [a.id, b.id], aboutPlayer: true, resultText: '确有此事。满席的人都看见了谁得了脸，谁落了单。', source: 'event' }],
    }),
    makeChoice('左右端水，谁都不冷落', '累，但先把今夜糊弄过去', `你给${a.name}斟了酒，又替${b.name}布了菜，两个人都照顾到了。可席间那点暗流并没散，只是从台面上转到了台面下。`, {
      affection: { [a.id]: 2, [b.id]: 2 }, jealousy: { [a.id]: 10, [b.id]: 12 }, security: { [a.id]: -2, [b.id]: -2 }, mood: -2,
    }),
    makeChoice(`当众给${a.name}名分`, '把话说死，不留余地', aPartner
      ? `你牵起${a.name}的手，当众道“这是我的人”。${a.name}怔了怔，耳根慢慢红了；${b.name}低头饮尽了杯中酒，杯底磕在桌上，响得刺耳。`
      : `你牵起${a.name}的手，当众以同心契相许。满座哗然，${a.name}眼里又惊又喜；${b.name}把酒盏往桌上一放，起身便走。`, {
      ...(aPartner ? {} : { makePartner: a.id }),
      affection: { [a.id]: 8, [b.id]: -6 }, jealousy: { [b.id]: 26 }, security: { [a.id]: 12, [b.id]: -8 }, jealousyOthers: { exceptIds: [a.id, b.id], delta: 8 }, mood: 2,
      playerFlags: { publicFavor: a.id },
      spawnGossip: [{ title: `${state.name}当众定下${a.name}名分，${b.name}拂袖而去`, text: `酒席上那一声“这是我的人”，今晚已经传遍了州桥。有人替${a.name}高兴，也有人替${b.name}不平。`, category: '风月', truth: 'true', heat: 78, aboutIds: [a.id, b.id], aboutPlayer: true, resultText: '确有此事。名分是给了，可另一位的脸色，满堂都看见了。', source: 'event' }],
    }),
    makeChoice('借口更衣，先溜为敬', '三十六计，走为上计', `你推说更衣，从后门溜了出去。夜风一吹，你才发觉后背的衣裳已经湿了。明日的风言风语，怕是躲不过去。`, {
      jealousy: { [a.id]: 8, [b.id]: 8 }, trust: { [a.id]: -3, [b.id]: -3 }, mood: -3,
    }),
  ];
  return pushEvent(state, {
    template: 'dogblood_banquet',
    kind: 'dogblood',
    title: `修罗场 · ${a.name}与${b.name}同席`,
    text: `州桥酒肆摆了一席，你左右两边坐的，偏偏是${a.name}与${b.name}。酒过三巡，${b.name}笑着问了一句：“听说你昨夜也在${a.name}那里？”满桌忽然安静下来，所有人的眼睛都在看你。`,
    aboutIds: [a.id, b.id],
    choices,
  });
}

function pushForcedMarriageEvent(state, npc) {
  return pushEvent(state, {
    template: 'dogblood_forced_marriage',
    kind: 'dogblood',
    title: `逼婚 · ${npc.name}的庚帖`,
    text: `${npc.name}家里替TA接了一门亲事，庚帖已经换了，喜期就在下月。TA连夜来寻你，衣袖上还沾着露水：“我不愿嫁/娶一个素未谋面的人。你……会不会来？”`,
    aboutIds: [npc.id],
    choices: [
      makeChoice('去抢婚', '把喜堂变成你的修罗场', `你踏进喜堂的时候，满座宾客都站了起来。${npc.name}隔着红盖头看见你，忽然掀了盖头，朝你伸出手。你牵住TA，在满堂哗然里把人带走了。`, {
        makePartner: npc.id, affection: { [npc.id]: 10 }, trust: { [npc.id]: 5 }, influence: -2, fame: 3, jealousyOthers: { exceptIds: [npc.id], delta: 14 }, mood: 4,
        playerFlags: { crashedWeddingFor: npc.id },
        spawnGossip: [{ title: `${state.name}大闹喜堂，抢走${npc.name}`, text: `今日城东那场喜事，成了州桥今年最大的热闹：${state.name}当众闯进喜堂，把${npc.name}带走了。两家的人追出半条街，也没追上。`, category: '风月', truth: 'true', heat: 86, aboutIds: [npc.id], aboutPlayer: true, resultText: '确有此事。有人骂你们伤风败俗，也有人私下叫好。', source: 'event' }],
      }),
      makeChoice('暗中替TA退婚', '花钱、递话，把事办得体面', `你连夜托人递了话，又垫了一笔银子，把庚帖从中间截了下来。事情办得隐秘，${npc.name}只当是家里忽然改了主意。TA来谢你时，你只说是“顺手”。`, {
        silver: -30, trust: { [npc.id]: 7 }, affection: { [npc.id]: 4 }, influence: 1, npcFlags: { [npc.id]: { escapedMarriage: true } },
      }),
      makeChoice('让TA自己选', '不替TA做主，也不逼TA', `你没有替TA拿主意，只把利害一条条摆在桌上。${npc.name}沉默了很久，最后把庚帖收进袖里：“我再想想。”那夜之后，TA到底没再提那门亲事。`, {
        trust: { [npc.id]: 4 }, affection: { [npc.id]: 2 }, npcFlags: { [npc.id]: { escapedMarriage: true } }, mood: -1,
      }),
      makeChoice('忍痛放手', '你给不了名分，就别拦着人家', `你替TA把马车帘子掀开，说了一句“保重”。${npc.name}看了你很久，终究没哭，只把当年你送的那件东西留在车板上，自己走了。`, {
        affection: { [npc.id]: -8 }, trust: { [npc.id]: -2 }, mood: -4,
      }),
    ],
  });
}

function pushOldLoverEvent(state, ex, ties) {
  const currentIds = ties.map((n) => n.id);
  const currentJealousy = {};
  const currentSecurity = {};
  for (const id of currentIds) {
    if (id === ex.id) continue;
    currentJealousy[id] = 10;
    currentSecurity[id] = -4;
  }
  const currentJealousyDown = {};
  const currentTrustUp = {};
  for (const id of currentIds) {
    if (id === ex.id) continue;
    currentJealousyDown[id] = -10;
    currentTrustUp[id] = 4;
  }
  return pushEvent(state, {
    template: 'dogblood_old_lover',
    kind: 'dogblood',
    title: `旧爱归来 · ${ex.name}`,
    text: `${ex.name}回来了，带着你当年留下的那件旧物。TA在茶肆门口等你，眼下有些青，像是赶了很久的路：“我回来，不是要你为难。只是想问一句——那些年，你当真放下过吗？”而你知道，此刻城里还有别人也在等你。`,
    aboutIds: [ex.id],
    choices: [
      makeChoice('旧情复燃', '过去的人，过去的东西，你都没放下', `你接过那件旧物，也握住了${ex.name}的手。消息传得比风还快，另外几位听说之后，有人摔了茶盏，有人一整夜没点灯。`, {
        makePartner: ex.id, affection: { [ex.id]: 8 }, trust: { [ex.id]: 4 }, jealousy: currentJealousy, security: currentSecurity, influence: -1, mood: 2,
        spawnGossip: [{ title: `${state.name}旧爱归来，新欢旧爱同城`, text: `${ex.name}回京不过三日，就有人瞧见${state.name}与TA在听雨茶肆坐到打烊。城里等着看戏的人，已经排到了桥头。`, category: '风月', truth: 'true', heat: 78, aboutIds: [ex.id], aboutPlayer: true, resultText: '确有此事。旧情复燃，新账旧账，怕是有的算了。', source: 'event' }],
      }),
      makeChoice('划清界限', '过去的就让它过去', `你把旧物推了回去，声音很轻，却没有转圜：“我如今有要顾的人。”${ex.name}点了点头，把东西收回怀里，笑了笑：“那就好。”TA转身时，背比来时直。`, {
        affection: { [ex.id]: -4 }, trust: { [ex.id]: -2 }, ...(Object.keys(currentTrustUp).length ? { trust: { [ex.id]: -2, ...currentTrustUp }, jealousy: currentJealousyDown } : {}), mood: -1,
      }),
      makeChoice('给TA一笔钱，安置出路', '不见旧人，只尽旧义', `你托人送了一笔盘缠和一封荐书，只说是故人一场。${ex.name}收下了，没有来道谢，也没有再来找你。`, {
        silver: -40, trust: { [ex.id]: 4, ...currentTrustUp }, jealousy: { [ex.id]: -4, ...currentJealousyDown }, mood: 1,
      }),
      makeChoice('把选择交给现在的人', '这一次，让身边人替你做主', `你把旧物放在桌上，把话原原本本说给了现在的人听。有人沉默，有人红了眼眶，最后是${ties.find((n) => n.id !== ex.id)?.name || 'TA'}开口：“你自己怎么想？”`, {
        affection: { [ex.id]: -6 }, trust: currentTrustUp, jealousy: currentJealousyDown, security: Object.fromEntries(Object.keys(currentSecurity).map((id) => [id, 5])), mood: -2,
      }),
    ],
  });
}

function pushPowerCoupleEvent(state, partner) {
  const p = state.v2.player;
  const title = p.isEmperor ? '外戚干政' : '枕边风';
  return pushEvent(state, {
    template: 'dogblood_power_couple',
    kind: 'dogblood',
    title: `${title} · ${partner.name}`,
    text: `${partner.name}的族弟借着你的名头，在外头揽了一桩不该揽的差事，帖子递到案前时，已经有人联名递了话。${partner.name}夜里替你研墨，轻声说：“他是我唯一的弟弟。”案上那封弹劾，墨迹还没干。`,
    aboutIds: [partner.id],
    choices: [
      makeChoice('秉公查办', '你要坐稳这个位子，就不能先坏了自己的规矩', `你命人把差事收了回来，按律办了那位族弟。${partner.name}在堂下站了很久，没有求情，只在退出去的时候说了一句：“我明白了。”`, {
        affection: { [partner.id]: -8 }, trust: { [partner.id]: -4 }, influence: 3, leadership: 2, loyaltyOthers: { exceptIds: [partner.id], delta: 2 }, mood: -2,
        playerFlags: { impartial: true },
      }),
      makeChoice(`护短，${partner.name}的人就是你的脸面`, '规矩是给别人定的', `你把弹劾压了下去，又给那位族弟换了个更体面的差事。${partner.name}眼里的光又亮起来，可朝野上下的议论，也跟着烧了起来。`, {
        affection: { [partner.id]: 8 }, trust: { [partner.id]: 4 }, security: { [partner.id]: 8 }, influence: -2, loyaltyOthers: { exceptIds: [partner.id], delta: -9 }, mood: 2,
        spawnGossip: [{ title: `${partner.name}外戚当道，${state.name}护短`, text: `那位族弟的差事换得蹊跷，朝中已有议论。有人说这是${partner.name}吹的枕边风，也有人说是${state.name}自己愿意护。`, category: '朝堂', truth: 'true', heat: 74, aboutIds: [partner.id], aboutPlayer: true, resultText: '确有此事。护是护住了，可公道二字，在人心里打了折。', source: 'event' }],
      }),
      makeChoice('私下敲打，给个台阶', '既全了情分，也留了规矩', `你屏退左右，把利害讲给${partner.name}听。TA听完，起身替你添了茶：“我让他自己把差事辞了。”第二日，那位族弟果然称病归乡。`, {
        affection: { [partner.id]: 1 }, trust: { [partner.id]: 3 }, loyalty: { [partner.id]: 2 }, influence: 1, silver: -20, mood: -1,
      }),
    ],
  });
}

/**
 * 月度狗血事件池：宴会修罗场 / 逼婚 / 旧爱归来 / 外戚干政。
 * opts.force + opts.type 供测试/调试强制触发；正常月结按冷却与概率触发。
 */
export function maybePushDogbloodEvent(state, opts = {}) {
  if (!state?.v2?.started || !state.v2.player || state.v2.player.flags?.dead) return null;
  const p = state.v2.player;
  const world = state.v2.world;
  if (world.pendingEvents.some((e) => e.kind === 'dogblood')) return null;
  const info = dogbloodEligibleTypes(state);
  if (!info.types.length) return null;
  const force = !!opts.force;
  const last = p.flags.lastDogbloodMonth;
  if (!force && last != null && state.v2.monthIndex - last < 2) return null;
  if (!force && !rngChance(state, 0.62)) return null;
  let type = opts.type && info.types.includes(opts.type) ? opts.type : null;
  if (!type) {
    // 从当前符合条件的类型中随机挑一个，让宴会/逼婚/旧爱/枕边风都有机会出现
    type = rngPick(state, info.types);
  }
  let ev = null;
  if (type === 'power_couple') ev = pushPowerCoupleEvent(state, info.partner || info.ties[0]);
  else if (type === 'banquet') ev = pushBanquetEvent(state, info.ties);
  else if (type === 'forced_marriage') ev = pushForcedMarriageEvent(state, info.forced || info.ties[0]);
  else if (type === 'old_lover') ev = pushOldLoverEvent(state, info.exes[0], info.ties);
  if (!ev) return null;
  p.flags.lastDogbloodMonth = state.v2.monthIndex;
  return ev;
}

/* ---------- 势力招揽（每月月结触发，隐藏不展示条件；可拒绝并挂起） ---------- */

function factionEligibleToInvite(state, f) {
  const p = state.v2.player;
  if (!p || p.flags?.dead) return false;
  if (p.isEmperor || p.isRuler) return false;
  if (p.factionId) return false;
  const req = meetsReq(state, f.joinReq || {});
  return req.ok;
}

/** 月结：若玩家无门无派且满足某势力入门条件，弹出邀请；拒绝则挂起，可随后接受。 */
function maybePushFactionInvite(state) {
  const p = state.v2.player;
  const world = state.v2.world;
  if (!p || p.flags?.dead || p.factionId || p.isEmperor || p.isRuler) return null;
  const pending = (p.flags?.factionInvites) || {};
  // 已有待回应邀请：不重复弹
  if (world.pendingEvents.some((e) => e.kind === 'faction_invite')) return null;
  // 每月最多一个
  if (p.flags?.lastFactionInviteMonth === state.v2.monthIndex) return null;
  const candidates = (world.factions || []).filter((f) => factionEligibleToInvite(state, f));
  if (!candidates.length) return null;
  // 优先未拒绝过的势力；若全拒绝过则取等待最早的
  const fresh = candidates.filter((f) => !pending[f.id]);
  let f = null;
  if (fresh.length) f = rngPick(state, fresh);
  else {
    const held = candidates.filter((x) => pending[x.id] && pending[x.id] === 'declined');
    if (!held.length) return null;
    f = held[0];
  }
  p.flags.lastFactionInviteMonth = state.v2.monthIndex;
  // 挂起记录：declined（拒绝过）或 asked（发过邀请）
  if (!p.flags.factionInvites) p.flags.factionInvites = {};
  if (!p.flags.factionInvites[f.id]) p.flags.factionInvites[f.id] = 'asked';
  const leader = getNpc(state, f.leaderId);
  const leaderName = leader && leader.alive ? leader.name : `${f.name}的人`;
  const ev = pushEvent(state, {
    template: 'faction_invite',
    title: `${f.name}递来名帖`,
    text: `${leaderName}遣人送来一封信：${f.name}愿招你入伙，从${(f.ladder && f.ladder[0]) || f.memberTitle || '门人'}做起。`,
    kind: 'faction_invite',
    aboutIds: leader && leader.alive ? [leader.id] : [],
    aboutPlayer: true,
    choices: [
      makeChoice('接受邀请', `加入${f.name}`, `你收下名帖，入了${f.name}。往后便以${(f.ladder && f.ladder[0]) || f.memberTitle || '门人'}的身份行走。`, { joinFactionId: f.id }),
      makeChoice('婉拒', '暂时不入', '你回了礼，婉言谢过。这事儿就先搁下了——想去的时候，家业里随时能应。', {}),
    ],
  });
  return ev;
}

/* ---------- 生日 / 成年 / 亲政事件 ---------- */

function pushBirthdayEvent(state) {
  const p = state.v2.player;
  return pushEvent(state, {
    template: 'birthday',
    title: `生辰 · ${state.name}`,
    text: `又到你的生辰。听雨茶肆的檐下挂起了新灯，几个相熟的人已经在前厅等着了。`,
    kind: 'family',
    aboutPlayer: true,
    choices: [
      makeChoice('大办生辰宴', '热热闹闹，把人都请来', '你摆了几桌酒，来的都是给面子的人。席间觥筹交错，有人喝多了，说了些平日不敢说的话。', { silver: -30, mood: 8, fame: 2, affectionOthers: { exceptIds: [], delta: 3 }, loyaltyOthers: { exceptIds: [], delta: 2 } }),
      makeChoice('只与心上人清静过', '一盏灯，一壶茶，一个人', '你谢了来客，只留了一盏灯、一壶茶。有人陪着你坐到很晚，谁也没提明天。', { mood: 7, affectionOthers: { exceptIds: [], delta: 5 } }),
      makeChoice('不过了，寻常一日', '照常开门，照常喝茶', '你照常开门、照常喝茶。除了门口多了一篮不知谁送来的寿桃，这一日与平常没什么两样。', { mood: 3 }),
    ],
  });
}

function pushRegencyEndEvent(state, regentId) {
  const regent = getNpc(state, regentId);
  const regentName = regent ? regent.name : '摄政之人';
  return pushEvent(state, {
    template: 'regency_end',
    title: '亲政 · 成年礼',
    text: `你终于长大成人。${regentName}在满堂宾客面前，把印绶交还到你手里。从今往后，这担子要你自己挑了。`,
    kind: 'family',
    aboutIds: regent ? [regent.id] : [],
    aboutPlayer: true,
    choices: [
      makeChoice('正式亲政，大展拳脚', '把印绶接过来，从此自己拿主意', '你接过印绶，当众立下三条规矩。满堂寂静片刻，而后响起掌声。', { influence: 4, leadership: 4, mood: 4, playerFlags: { tookPower: true } }),
      makeChoice(`继续倚重${regentName}`, '先不急着换人', `你把印绶接了过来，又亲手给${regentName}斟了一盏茶。TA愣了一下，眼眶微微发红。`, { influence: 1, mood: 2, ...(regent ? { loyalty: { [regent.id]: 6 }, trust: { [regent.id]: 6 } } : {}) }),
      makeChoice('先办一场成年礼', '把场面做足，再谈别的', '你办了一场体面的成年礼，宾客盈门。从今日起，再没人能拿“年幼”二字压你。', { silver: -20, mood: 6, fame: 2 }),
    ],
  });
}

function pushChild16Event(state, child) {
  return pushEvent(state, {
    template: 'child_sixteen',
    title: `十六岁 · ${child.name}`,
    text: `${child.name}今年十六了。按规矩，这个年纪已可被立为传人、或是入仕历练。TA站在你面前，腰杆挺得笔直，眼里藏着点期待。`,
    kind: 'family',
    aboutIds: [child.id],
    choices: [
      makeChoice('立为继承人', '当众把话说定', `你当众宣布：${child.name}便是你的继承人。TA用力抿着嘴，才没让笑意从眼睛里溢出来。`, { designateHeir: child.id, trust: { [child.id]: 6 }, mood: 2 }),
      makeChoice('再观察些时日', '不急着定，再看看', `你没有当场表态。${child.name}低下了头，没说什么，退出去时脚步比来时慢了些。`, { trust: { [child.id]: 2 } }),
      makeChoice('送其外出历练', '与其圈在身边，不如放出去见见世面', `你替${child.name}收拾了行囊，送TA出了城。临别时TA回头看了好几眼，你只挥了挥手。`, { npcStats: { [child.id]: { might: 4, wit: 4 } }, trust: { [child.id]: 3 } }),
    ],
  });
}

function pushChild18Event(state, child) {
  return pushEvent(state, {
    template: 'child_eighteen',
    title: `成年礼 · ${child.name}`,
    text: `${child.name}今日十八。按规矩，该换下童衣，换上成人衣冠了。TA站在镜前，比记忆中高了许多。`,
    kind: 'family',
    aboutIds: [child.id],
    choices: [
      makeChoice('大办成年礼', '摆酒、簪发、昭告亲友', `你替TA办了一场风光的成年礼。${child.name}换上成人衣冠走出来时，你忽然觉得日子过得真快。`, { silver: -40, npcStats: { [child.id]: { influence: 3, charm: 2 } }, trust: { [child.id]: 8 }, fame: 2, mood: 6 }),
      makeChoice('简单家宴', '一家人吃顿饭', `一家人吃了顿饭，你亲手替${child.name}簪了发。TA低头时，耳根有点红。`, { silver: -10, trust: { [child.id]: 5 }, mood: 4 }),
      makeChoice('送TA出门历练', '世界很大，该去看看', `你把一柄旧剑递给${child.name}，送TA出了城门。风把TA的衣角吹起来，像一面小小的旗。`, { npcStats: { [child.id]: { might: 4, wit: 4 } }, trust: { [child.id]: 3 }, mood: 1 }),
    ],
  });
}

/* ================================================================== */
/* 八、生育 / NPC 自主 / 月回合                                        */
/* ================================================================== */

function assignLoyaltyForNewNpc(state, npc) {
  const p = state.v2.player;
  if (p.isEmperor) npc.loyalty = rngInt(state, 42, 62);
  else if (p.isRuler && isPowerRelation(state, npc)) npc.loyalty = rngInt(state, 44, 64);
  else npc.loyalty = null;
}

function createChild(state, { parentA, parentB, isPlayerChild = false }) {
  const player = state.v2.player;
  const world = state.v2.world;
  const gender = rngPick(state, GENDERS_IDS);
  const surname = isPlayerChild ? playerSurname(state) : (Array.from((parentA || parentB || { name: '沈' }).name)[0] || '沈');
  const name = uniqueNpcName(state, surname, gender);
  const originSource = parentA || parentB;
  const origin = originSource ? originSource.origin : (state.profile.originName || '寒门');
  const originId = originSource ? originSource.originId : (state.profile.originId || 'origin_hanmen');
  const factionId = (parentA && parentA.factionId) || (parentB && parentB.factionId) || null;
  const classTier = clamp(Math.max(parentA ? parentA.classTier : 1, parentB ? parentB.classTier : 1), 1, 5);
  const mightBase = Math.round(((parentA ? parentA.might : 20) + (parentB ? parentB.might : 20)) / 2);
  const witBase = Math.round(((parentA ? parentA.wit : 20) + (parentB ? parentB.wit : 20)) / 2);
  const charmBase = Math.round(((parentA ? parentA.charm : 20) + (parentB ? parentB.charm : 20)) / 2);
  const monthInfo = getMonthInfo(state);
  const secretDef = rngPick(state, SECRETS);
  const traits = [];
  const traitPool = [...GEN_TRAIT_POOL];
  for (let i = 0; i < 2; i++) {
    const t = rngPick(state, traitPool);
    traitPool.splice(traitPool.indexOf(t), 1);
    traits.push(t);
  }
  const parentLabel = `${parentA ? parentA.name : (parentB ? parentB.name : state.name)}${parentB ? `与${parentB.name}` : (isPlayerChild ? `与${state.name}` : '')}`;
  const npc = baseNpc({
    id: `npc_${world.nextNpcId++}`,
    name, gender, age: 0, birthMonth: monthInfo.month, isCore: false, alive: true,
    origin, originId, classTier, factionId, factionName: factionNameOf(factionId),
    job: '孩童', rankTitle: '', identity: '孩童',
    outfitKey: childOutfitKey(parentA || parentB),
    might: clamp(mightBase + rngInt(state, -8, 8), 5, 95),
    wit: clamp(witBase + rngInt(state, -8, 8), 5, 95),
    charm: clamp(charmBase + rngInt(state, -8, 8), 5, 95),
    health: clamp(82 + rngInt(state, 0, 16), 50, 100),
    influence: Math.max(2, Math.round(((parentA ? parentA.influence : 5) + (parentB ? parentB.influence : 5)) / 10)),
    wealth: 0,
    traits,
    bio: `${origin}出身，${parentLabel}之${gender === 'female' ? '女' : '子'}。${traits.join('，')}。`,
    secret: { id: secretDef.id, name: secretDef.name, desc: secretDef.desc },
    appearance: {
      seed: rngInt(state, 0, 9999),
      skin: (parentA && parentA.appearance && parentA.appearance.skin) || 'warm',
      hair: (parentA && parentA.appearance && parentA.appearance.hair) || 'black',
      hairStyle: rngPick(state, HAIRSTYLE_POOL),
      eye: rngPick(state, EYE_POOL),
      face: rngPick(state, FACE_POOL),
      accent: 'none',
    },
    affection: null,
    possessiveness: rngInt(state, 25, 70),
    security: rngInt(state, 35, 70),
    trust: rngInt(state, 35, 60),
    flags: { newborn: true, bornMonth: state.v2.monthIndex, isPlayerChild: !!isPlayerChild, parentIsPlayer: !!isPlayerChild, childOfFaction: factionId },
  });
  if (parentA) { npc.relations.parentIds.push(parentA.id); parentA.relations.childIds.push(npc.id); }
  if (parentB) { npc.relations.parentIds.push(parentB.id); parentB.relations.childIds.push(npc.id); }
  if (isPlayerChild) player.children.push(npc.id);
  // 兄弟姐妹
  for (const pid of [...npc.relations.parentIds]) {
    const parent = getNpc(state, pid);
    if (!parent) continue;
    for (const sibId of parent.relations.childIds) {
      if (sibId === npc.id) continue;
      const sib = getNpc(state, sibId);
      if (!sib) continue;
      if (!npc.relations.siblingIds.includes(sibId)) npc.relations.siblingIds.push(sibId);
      if (!sib.relations.siblingIds.includes(npc.id)) sib.relations.siblingIds.push(npc.id);
    }
  }
  if (isPlayerChild) {
    for (const sibId of player.children) {
      if (sibId === npc.id) continue;
      const sib = getNpc(state, sibId);
      if (!sib) continue;
      if (!npc.relations.siblingIds.includes(sibId)) npc.relations.siblingIds.push(sibId);
      if (!sib.relations.siblingIds.includes(npc.id)) sib.relations.siblingIds.push(npc.id);
    }
  }
  world.npcs.push(npc);
  world.births.push({ month: state.v2.monthIndex, id: npc.id, name: npc.name, parentIds: [...npc.relations.parentIds], parentIsPlayer: !!isPlayerChild });
  assignLoyaltyForNewNpc(state, npc);
  return npc;
}

function conceiveNpcCouple(state, a, b, sameSex) {
  if (!a || !b || !a.alive || !b.alive) return false;
  if (a.pregnant || b.pregnant) return false;
  const carrier = a.gender === 'female' ? a : (b.gender === 'female' ? b : (rngChance(state, 0.5) ? a : b));
  const other = carrier === a ? b : a;
  if (carrier.age < 18 || carrier.age > 42) return false;
  carrier.pregnant = { dueMonth: state.v2.monthIndex + 3, otherParentId: other.id, tongxin: !!sameSex };
  if (sameSex) { carrier.flags.tongxin = true; other.flags.tongxin = true; }
  return true;
}

function promoteNpc(state, npc) {
  const f = npc.factionId ? FACTION_MAP[npc.factionId] : null;
  npc.classTier = clamp(npc.classTier + 1, 1, 5);
  if (f && Array.isArray(f.ladder)) {
    let idx = f.ladder.indexOf(npc.rankTitle);
    if (idx < 0) idx = clamp(npc.classTier - 2, 0, f.ladder.length - 1);
    else idx = Math.min(f.ladder.length - 1, idx + 1);
    npc.rankTitle = f.ladder[idx];
  } else if (npc.classTier >= 4) {
    npc.rankTitle = npc.gender === 'female' ? '世家贵女' : '世家子弟';
    npc.identity = npc.rankTitle;
  } else {
    npc.rankTitle = npc.rankTitle || '小有积蓄';
  }
  npc.influence = clamp(npc.influence + rngInt(state, 4, 9), 0, 100);
  npc.wealth = (Number(npc.wealth) || 0) + rngInt(state, 6, 18);
  npc.flags.lastPromotionMonth = state.v2.monthIndex;
  if (!npc.isRuler && !npc.isEmperor && npc.outfitKey !== 'royal') {
    if (f) {
      if (f.type === 'court') npc.outfitKey = npc.classTier >= 4 ? 'official' : 'scholar';
      else if (f.type === 'sect' || f.type === 'alliance') npc.outfitKey = npc.classTier >= 4 ? 'sect' : 'disciple';
      else if (f.type === 'army') npc.outfitKey = npc.classTier >= 4 ? 'general' : 'guard';
      else if (f.type === 'chamber') npc.outfitKey = npc.classTier >= 3 ? 'merchant' : 'commoner';
      else if (f.type === 'guard') npc.outfitKey = npc.classTier >= 4 ? 'captain' : 'guard';
      else if (f.type === 'gang') npc.outfitKey = 'boatman';
      else if (f.type === 'foreign') npc.outfitKey = 'northerner';
    } else if (npc.classTier >= 4) {
      npc.outfitKey = 'noble';
      npc.identity = npc.gender === 'female' ? '世家贵女' : '世家子弟';
    }
  }
  return npc;
}

function demoteNpc(state, npc) {
  const f = npc.factionId ? FACTION_MAP[npc.factionId] : null;
  npc.classTier = clamp(npc.classTier - 1, 1, 5);
  if (f && Array.isArray(f.ladder)) {
    const idx = f.ladder.indexOf(npc.rankTitle);
    if (idx > 0) npc.rankTitle = f.ladder[idx - 1];
  }
  npc.influence = clamp(npc.influence - rngInt(state, 8, 16), 0, 100);
  npc.wealth = Math.max(0, (Number(npc.wealth) || 0) - rngInt(state, 10, 30));
  npc.flags.disgraced = true;
  npc.flags.lastDemotionMonth = state.v2.monthIndex;
  if (!npc.isRuler && !npc.isEmperor && npc.outfitKey !== 'royal') {
    if (f) {
      if (f.type === 'court') npc.outfitKey = npc.classTier >= 4 ? 'official' : 'scholar';
      else if (f.type === 'sect' || f.type === 'alliance') npc.outfitKey = npc.classTier >= 4 ? 'sect' : 'disciple';
      else if (f.type === 'army') npc.outfitKey = npc.classTier >= 4 ? 'general' : 'guard';
      else if (f.type === 'guard') npc.outfitKey = npc.classTier >= 4 ? 'captain' : 'guard';
      else if (f.type === 'chamber') npc.outfitKey = npc.classTier >= 3 ? 'merchant' : 'commoner';
      else if (f.type === 'gang') npc.outfitKey = 'boatman';
    } else if (npc.outfitKey === 'noble') {
      npc.outfitKey = 'commoner';
    }
  }
  return npc;
}

function killNpc(state, npc, reason, ctx) {
  if (!npc || !npc.alive) return null;
  const world = state.v2.world;
  const p = state.v2.player;
  npc.alive = false;
  npc.deathMonth = state.v2.monthIndex;
  npc.flags.deathReason = reason || '离世';
  npc.pregnant = null;
  npc.isHeir = false;
  npc.isRuler = false;
  npc.isEmperor = false;
  if (p.heirId === npc.id) {
    p.heirId = null;
    addV2Log(state, 'npc', '继承人离世', `${npc.name}离世，你的继承人没了着落。`);
  }
  let sad = 0;
  for (const key of ['partners', 'lovers', 'ambiguous']) {
    if (p[key].includes(npc.id)) {
      p[key] = p[key].filter((id) => id !== npc.id);
      sad += key === 'partners' ? 10 : 5;
      if (key === 'partners' && !p.exPartnerIds.includes(npc.id)) p.exPartnerIds.push(npc.id);
    }
  }
  if (p.children.includes(npc.id)) sad += 10;
  if (sad) applyPlayerStat(state, 'mood', -sad);
  for (const sid of [...(npc.relations.spouseIds || [])]) {
    const s = getNpc(state, sid);
    if (s) {
      s.relations.spouseIds = s.relations.spouseIds.filter((id) => id !== npc.id);
      if (!s.relations.exIds.includes(npc.id)) s.relations.exIds.push(npc.id);
      s.flags.widowed = true;
    }
  }
  for (const key of ['partnerIds', 'loverIds']) {
    for (const pid of [...(npc.relations[key] || [])]) {
      const s = getNpc(state, pid);
      if (s) {
        s.relations[key] = s.relations[key].filter((id) => id !== npc.id);
        if (!s.relations.exIds.includes(npc.id)) s.relations.exIds.push(npc.id);
      }
    }
  }
  world.deaths.push({ month: state.v2.monthIndex, id: npc.id, name: npc.name, age: npc.age, reason: reason || '离世' });
  if (ctx) ctx.deaths.push({ id: npc.id, name: npc.name, age: npc.age, reason: reason || '离世' });
  addV2Log(state, 'death', `${npc.name}${reason ? ` ${reason}` : '离世'}`, `${npc.name}${reason || '离世'}，享年${npc.age}岁。`);
  return npc;
}

function pickNewEmperorNpc(state) {
  const world = state.v2.world;
  const alive = world.npcs.filter((n) => n.alive && n.age >= 18);
  const score = (n) => {
    let s = n.influence * 0.5;
    if (n.outfitKey === 'royal') s += 100;
    else if (n.outfitKey === 'emperor' || n.outfitKey === 'empress') s += 90;
    else if (n.factionId === 'faction_chaotang' && n.classTier >= 5) s += 60;
    else if (n.factionId === 'faction_chaotang' && n.classTier >= 4) s += 40;
    else if (n.factionId === 'faction_chaotang') s += 10;
    return s;
  };
  const candidates = alive.filter((n) => score(n) >= 30);
  if (!candidates.length) return null;
  candidates.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const n = candidates[0];
  n.isEmperor = true;
  n.isRuler = true;
  n.positionTitle = '新帝';
  n.rankTitle = '皇帝';
  if (n.outfitKey !== 'emperor' && n.outfitKey !== 'empress') n.outfitKey = n.gender === 'female' ? 'empress' : 'emperor';
  const f = factionOf(state, 'faction_chaotang');
  if (f && f.leaderId !== PLAYER_ID) f.leaderId = n.id;
  world.emperorId = n.id;
  world.emperorHistory.push({ monthIndex: state.v2.monthIndex, emperorId: n.id, name: n.name, title: '新帝', how: '朝野推举' });
  addV2Log(state, 'power', '新帝即位', `${n.name}被推举为新帝，改元未定，百官各怀心思。`);
  return n;
}

function fixVacantLeaders(state) {
  const world = state.v2.world;
  const p = state.v2.player;
  if (world.emperorId !== PLAYER_ID) {
    const emp = getNpc(state, world.emperorId);
    if (!emp || !emp.alive) pickNewEmperorNpc(state);
  }
  for (const f of world.factions) {
    if (f.leaderId === PLAYER_ID && p.isRuler && (p.factionId === f.id || (p.isEmperor && f.id === 'faction_chaotang'))) continue;
    const leader = getNpc(state, f.leaderId);
    if (leader && leader.alive) continue;
    const members = world.npcs.filter((n) => n.alive && n.factionId === f.id && !n.isEmperor);
    if (!members.length) { f.leaderId = null; continue; }
    members.sort((a, b) => (b.influence + b.might * 0.3) - (a.influence + a.might * 0.3) || a.id.localeCompare(b.id));
    const next = members[0];
    next.isRuler = true;
    next.positionTitle = f.rulerTitle;
    next.rankTitle = f.rulerTitle;
    if (next.outfitKey !== 'royal' && next.outfitKey !== 'noble') {
      if (f.type === 'court') next.outfitKey = 'official';
      else if (f.type === 'sect' || f.type === 'alliance' || f.type === 'gang') next.outfitKey = 'sect_leader';
      else if (f.type === 'army') next.outfitKey = 'general';
      else if (f.type === 'guard') next.outfitKey = 'captain';
      else if (f.type === 'chamber') next.outfitKey = 'merchant';
      else if (f.type === 'foreign') next.outfitKey = 'northerner';
    }
    f.leaderId = next.id;
    addV2Log(state, 'power', `${f.name}新主`, `${next.name}接掌${f.name}，成为新任${f.rulerTitle}。`);
  }
}

/** NPC 自主：婚配/孕育/和离/升迁/贬黜/死亡/新居民/补位。 */
function npcAutonomy(state, ctx, newMonth) {
  const world = state.v2.world;
  const p = state.v2.player;
  const excluded = new Set([...p.partners, ...p.lovers, ...p.ambiguous, ...p.children, ...(p.kinIds || []), ...(p.flags.formerPlayerId ? [p.flags.formerPlayerId] : [])]);

  // 1) 婚配（含同性同心契）
  const singles = world.npcs.filter((n) => n.alive && !n.isCore && n.age >= 18 && n.age <= 48
    && n.relations.spouseIds.length === 0 && !excluded.has(n.id) && !n.isHeir && !n.pregnant);
  for (let i = singles.length - 1; i > 0; i--) {
    const j = rngInt(state, 0, i);
    [singles[i], singles[j]] = [singles[j], singles[i]];
  }
  const used = new Set();
  let marriagesThisMonth = 0;
  for (const a of singles) {
    if (marriagesThisMonth >= 3) break;
    if (used.has(a.id)) continue;
    if (!rngChance(state, 0.045 + a.charm / 2200)) continue;
    let pool = singles.filter((b) => b.id !== a.id && !used.has(b.id)
      && !a.relations.siblingIds.includes(b.id) && !a.relations.parentIds.includes(b.id) && !a.relations.childIds.includes(b.id));
    if (!pool.length) continue;
    const wantSame = rngChance(state, 0.32);
    let candidates = pool.filter((b) => (wantSame ? b.gender === a.gender : b.gender !== a.gender));
    const sameFaction = candidates.filter((b) => b.factionId === a.factionId);
    if (sameFaction.length && rngChance(state, 0.55)) candidates = sameFaction;
    if (!candidates.length) candidates = pool;
    const b = rngPick(state, candidates);
    used.add(a.id);
    used.add(b.id);
    a.relations.spouseIds.push(b.id);
    b.relations.spouseIds.push(a.id);
    a.flags.marriedBefore = true;
    b.flags.marriedBefore = true;
    const sameSex = a.gender === b.gender;
    const rec = { aId: a.id, bId: b.id, aName: a.name, bName: b.name, sameSex, month: state.v2.monthIndex };
    world.marriages.push(rec);
    ctx.marriages.push(rec);
    marriagesThisMonth += 1;
    addV2Log(state, 'marriage', `${a.name}与${b.name}${sameSex ? '结为同心契' : '成婚'}`, sameSex ? '二人以同心契结为伴侣，满座称奇。' : '红烛高照，宾客盈门。');
    if (rngChance(state, sameSex ? 0.30 : 0.22)) conceiveNpcCouple(state, a, b, sameSex);
  }

  // 1b) 已婚夫妇孕育
  const marriedPairs = [];
  const seenPairs = new Set();
  for (const n of world.npcs) {
    if (!n.alive || n.isCore || n.relations.spouseIds.length === 0) continue;
    for (const sid of n.relations.spouseIds) {
      const key = [n.id, sid].sort().join('|');
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const s = getNpc(state, sid);
      if (s && s.alive) marriedPairs.push([n, s]);
    }
  }
  for (const [a, b] of marriedPairs) {
    if (a.pregnant || b.pregnant) continue;
    if (a.age < 18 || a.age > 40 || b.age < 18 || b.age > 40) continue;
    const sameSex = a.gender === b.gender;
    if (rngChance(state, sameSex ? 0.035 : 0.025)) conceiveNpcCouple(state, a, b, sameSex);
  }

  // 2) 和离
  let divorces = 0;
  for (const [a, b] of marriedPairs) {
    if (divorces >= 2) break;
    if (a.isCore || b.isCore || a.pregnant || b.pregnant) continue;
    if (!rngChance(state, 0.022)) continue;
    a.relations.spouseIds = a.relations.spouseIds.filter((id) => id !== b.id);
    b.relations.spouseIds = b.relations.spouseIds.filter((id) => id !== a.id);
    if (!a.relations.exIds.includes(b.id)) a.relations.exIds.push(b.id);
    if (!b.relations.exIds.includes(a.id)) b.relations.exIds.push(a.id);
    a.flags.divorced = true;
    b.flags.divorced = true;
    world.flags.divorces = (Number(world.flags.divorces) || 0) + 1;
    addV2Log(state, 'npc', '和离', `${a.name}与${b.name}和离，各奔东西。`);
    divorces += 1;
  }

  // 3) 升迁（阶级流动）
  const promotePool = world.npcs.filter((n) => n.alive && !n.isCore && n.classTier < 5 && n.age >= 18);
  for (let i = promotePool.length - 1; i > 0; i--) {
    const j = rngInt(state, 0, i);
    [promotePool[i], promotePool[j]] = [promotePool[j], promotePool[i]];
  }
  let promoted = 0;
  for (const npc of promotePool) {
    if (promoted >= 3) break;
    if (!rngChance(state, 0.16)) continue;
    promoteNpc(state, npc);
    const f = npc.factionId ? FACTION_MAP[npc.factionId] : null;
    const shortText = f ? `升任${npc.rankTitle || '要职'}` : (npc.classTier >= 4 ? '跻身世家之列' : '得贵人赏识');
    ctx.promotions.push({ npc, rankTitle: npc.rankTitle, shortText });
    addV2Log(state, 'npc', `${npc.name}获提拔`, `${npc.name}${shortText}，一时风头无两。`);
    promoted += 1;
  }

  // 4) 贬黜
  const demotePool = world.npcs.filter((n) => n.alive && !n.isCore && n.age >= 18
    && (n.classTier >= 2 || n.rankTitle) && n.id !== p.heirId
    && !p.partners.includes(n.id) && !p.lovers.includes(n.id) && n.id !== (p.flags.formerPlayerId || ''));
  if (demotePool.length && rngChance(state, 0.42)) {
    const npc = rngPick(state, demotePool);
    demoteNpc(state, npc);
    const shortText = rngPick(state, ['因贪墨被贬', '因丑闻失势', '被同僚排挤', '因故遭贬']);
    ctx.demotions.push({ npc, shortText });
    addV2Log(state, 'npc', `${npc.name}失势`, `${npc.name}${shortText}，门前冷落了不少。`);
  }

  // 5) 死亡（年龄/健康；每月上限 5）
  let deaths = 0;
  const aliveList = world.npcs.filter((n) => n.alive);
  for (const npc of aliveList) {
    if (deaths >= 5) break;
    if (!npc.alive) continue;
    let chance = 0;
    if (npc.age >= 76) chance = 0.12 + (npc.age - 76) * 0.015;
    else if (npc.age >= 60) chance = 0.045 + (npc.age - 60) * 0.004;
    else if (npc.age >= 46) chance = 0.012 + (npc.age - 46) * 0.001;
    else if (npc.health < 30) chance = 0.03;
    if (npc.flags.sickly) chance += 0.02;
    if (npc.isCore) chance *= 0.35;
    if (chance <= 0 || !rngChance(state, chance)) continue;
    const reason = npc.age >= 60 ? rngPick(state, ['寿终正寝', '病故', '安详离世'])
      : npc.age >= 46 ? rngPick(state, ['旧伤复发', '急病', '操劳过度'])
        : rngPick(state, ['急病', '意外', '旧疾发作']);
    killNpc(state, npc, reason, ctx);
    deaths += 1;
  }

  // 6) 新居民补入（人口维持 300+；与出生/死亡大致平衡）
  const aliveAfter = world.npcs.filter((n) => n.alive).length;
  let add = 0;
  if (aliveAfter < 320) add = Math.min(6, 324 - aliveAfter + rngInt(state, 0, 1));
  else if (aliveAfter < 332) add = rngChance(state, 0.35) ? 1 : 0;
  for (let i = 0; i < add; i++) {
    const arche = rngPickWeighted(state, ARCHETYPES, (a) => a.weight);
    const npc = generateNpc(state, { archetype: arche, ageMin: 16, ageMax: 36 });
    npc.flags.newcomer = true;
    npc.flags.newcomerMonth = state.v2.monthIndex;
    assignLoyaltyForNewNpc(state, npc);
    ctx.newcomers.push(npc);
  }

  // 7) 补位：帝王/势力首领身故
  fixVacantLeaders(state);

  // 8) 新婚夫妇中若一方守寡/离世，不影响既有记录
  void newMonth;
}

/* ================================================================== */
/* 九、长卷行动                                                        */
/* ================================================================== */

export function getLongLifeActions(state) {
  if (!state || !state.v2) return [];
  const v2 = state.v2;
  const p = v2.player;
  const energy = Number(v2.energy) || 0;
  const aliveChildren = p.children.map((id) => getNpc(state, id)).filter((n) => n && n.alive);
  const discipleCount = v2.world.npcs.filter((n) => n.alive && n.flags.playerDisciple).length;
  const hasFamilyTarget = aliveChildren.length + discipleCount > 0;
  const hasNpcTarget = v2.world.npcs.some((n) => n.alive);
  return LONGLIFE_ACTIONS.map((a) => {
    let available = true;
    let reason = '';
    if (energy < a.cost) { available = false; reason = `精力不足（需 ${a.cost}）`; }
    if (available && a.id === 'teahouse' && state.tea && state.tea.openedToday) { available = false; reason = '本月茶肆已开张'; }
    if (available && a.id === 'govern' && !(p.isEmperor || p.isRuler || p.factionId)) { available = false; reason = '尚无势力或位份可理'; }
    if (available && a.id === 'family' && !hasFamilyTarget) { available = false; reason = '尚无子女或弟子可陪伴'; }
    if (available && a.id === 'social' && !hasNpcTarget) { available = false; reason = '尚无相识之人可拜访'; }
    if (available && a.id === 'rest' && v2.restUsedThisMonth) { available = false; reason = '本月已休整'; }
    return {
      id: a.id, name: a.name, seal: a.seal, desc: a.desc,
      cost: a.cost, silverCost: 0, costText: a.cost ? `精力 ${a.cost}` : '不耗精力',
      needsTarget: a.needsTarget || null, available, reason,
    };
  });
}

function resolveTargetId(payload) {
  if (!isObj(payload)) return null;
  for (const key of ['targetId', 'npcId', 'childId']) {
    if (typeof payload[key] === 'string' && payload[key]) return payload[key];
  }
  return null;
}

function handleNpcSpouseReaction(state, target, actionLabel) {
  const p = state.v2.player;
  const spouseIds = (target.relations.spouseIds || []).filter((sid) => { const s = getNpc(state, sid); return s && s.alive; });
  const events = [];
  if (!spouseIds.length) return { events, gossip: null };
  for (const sid of spouseIds) {
    const spouse = getNpc(state, sid);
    if (!spouse) continue;
    if (spouse.id === target.id) continue;
    spouse.trust = clamp(spouse.trust - 6, 0, 100);
    spouse.flags.grudgePlayer = true;
    if (spouse.loyalty != null && loyaltyRuleFor(state, spouse) !== 'none') spouse.loyalty = clamp(spouse.loyalty - 5, 0, 100);
  }
  const g = makeGossip(state, {
    title: `${target.name}与${state.name}${actionLabel || '夜会'}，家中那位怕是不知情`,
    text: `有人瞧见${target.name}与${state.name}在一处待了许久，举止亲近。可${target.name}家中分明还有一位。`,
    category: '风月', truth: 'true', heat: rngInt(state, 52, 74),
    aboutIds: [target.id, ...spouseIds], aboutPlayer: true,
    resultText: `确有此事。${target.name}家中那位听闻后，脸色很不好看。`,
    source: 'event',
  });
  if (rngChance(state, 0.5)) p.flags.gossipAddedThisMonth = (Number(p.flags.gossipAddedThisMonth) || 0) + 1;
  return { events, gossip: g };
}

export function doMonthlyAction(state, actionId, payload = {}) {
  if (!state || !state.v2) return { ok: false, reason: '状态无效' };
  if (!state.v2.started) return { ok: false, reason: '尚未进入长卷' };
  const v2 = state.v2;
  const p = v2.player;
  const action = LONGLIFE_ACTIONS.find((a) => a.id === actionId);
  if (!action) return { ok: false, reason: '未知行动' };
  const meta = getLongLifeActions(state).find((a) => a.id === actionId);
  if (!meta || !meta.available) return { ok: false, reason: meta ? meta.reason : '此刻做不得' };

  // 目标校验（在扣精力之前）
  const targetId = resolveTargetId(payload);
  let targetNpc = null;
  if (actionId === 'social') {
    targetNpc = getNpc(state, targetId);
    if (!targetNpc) return { ok: false, reason: '需选择一位想见的人' };
    if (!targetNpc.alive) return { ok: false, reason: '斯人已逝' };
  } else if (actionId === 'family') {
    targetNpc = getNpc(state, targetId);
    if (!targetNpc) return { ok: false, reason: '需选择子女或弟子' };
    if (!targetNpc.alive) return { ok: false, reason: '斯人已逝' };
    const isChild = p.children.includes(targetNpc.id);
    const isDisciple = !!targetNpc.flags.playerDisciple;
    if (!isChild && !isDisciple) return { ok: false, reason: '对方并非你的子女或弟子' };
  }

  const res = makeResult();
  const pushed = [];
  addDelta(res, 'energy', applyPlayerStat(state, 'energy', -action.cost));

  if (actionId === 'train') {
    addDelta(res, 'martial', applyPlayerStat(state, 'martial', 3));
    addDelta(res, 'fame', applyPlayerStat(state, 'fame', 1));
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', -2));
    addDelta(res, 'health', applyPlayerStat(state, 'health', -1));
    res.title = '闻鸡起舞';
    const lines = [
      '天光未亮，你已在院中走完三套剑法，剑锋过处，露水簌簌而落。',
      '你对着木桩练了半日，虎口发麻，心里却前所未有的清明。',
      '一套剑法走下来，衣背尽湿。你收剑入鞘，听见自己心跳如鼓。',
    ];
    res.text = rngPick(state, lines);
  } else if (actionId === 'teahouse') {
    let preview;
    try {
      preview = getOldTeaPreview(state);
    } catch (err) {
      preview = null;
    }
    if (!preview) { addDelta(res, 'energy', applyPlayerStat(state, 'energy', action.cost)); return { ok: false, reason: '茶肆账目有误，今日开不得张' }; }
    const revenue = Math.max(0, Math.round(Number(preview.revenue) || 0));
    const oldFame = Number(state.fame) || 0;
    state.fame = clamp(oldFame + (Number(preview.fameGain) || 0), 0, STAT_MAX);
    addDelta(res, 'fame', state.fame - oldFame);
    addDelta(res, 'silver', applyPlayerStat(state, 'silver', revenue));
    const oldTeaFame = Number(state.tea.fame) || 0;
    state.tea.fame = clamp(oldTeaFame + (Number(preview.teaFameGain) || 0), 0, STAT_MAX);
    addDelta(res, 'teaFame', state.tea.fame - oldTeaFame);
    state.tea.openedToday = true;
    state.tea.totalSessions = (Number(state.tea.totalSessions) || 0) + 1;
    state.tea.totalRevenue = (Number(state.tea.totalRevenue) || 0) + revenue;
    if (state.today) {
      state.today.teaRevenue = (Number(state.today.teaRevenue) || 0) + revenue;
      state.today.teaCustomers = (Number(state.today.teaCustomers) || 0) + (Number(preview.customers) || 0);
      state.today.teaSessions = (Number(state.today.teaSessions) || 0) + 1;
    }
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 3));
    res.title = '茶肆开张';
    res.text = `「${preview.menu.name}」的香气漫过门槛，${preview.customers} 位茶客尽兴而归，柜上多了 ${revenue} 两银子。${preview.matches && preview.matches.length ? `今日衣品相合：${preview.matches.join('、')}。` : ''}`;
  } else if (actionId === 'chivalry') {
    addDelta(res, 'chivalry', applyPlayerStat(state, 'chivalry', 5));
    addDelta(res, 'fame', applyPlayerStat(state, 'fame', 3));
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 2));
    addDelta(res, 'health', applyPlayerStat(state, 'health', -3));
    const silverGain = rngInt(state, 10, 30);
    addDelta(res, 'silver', applyPlayerStat(state, 'silver', silverGain));
    const lines = [
      '州桥边有个货郎被泼皮讹上了，你上前三言两语把人劝开，围观的人拍手叫好。',
      '你替一位被偷了盘缠的老妇人追回了钱袋，那贼翻墙跑了，钱袋却完好无损。',
      '城西有人当街行凶，你出手制住，押去了金吾卫的值房。差役朝你拱了拱手。',
      '你护送一位晚归的姑娘回了巷口，她道了谢，塞给你一包热腾腾的栗子。',
    ];
    const chivLine = rngPick(state, lines);
    res.title = '行侠仗义';
    res.text = `${chivLine} 得了些谢礼 ${silverGain} 两。`;
    if ((Number(p.flags.gossipAddedThisMonth) || 0) < 5) {
      makeGossip(state, {
        title: `${state.name}仗义出手，州桥传为美谈`,
        text: `近日州桥一带都在说，${state.name}又管了一桩闲事——${chivLine.replace(/^你/, '')}`,
        category: '江湖', truth: 'true', heat: rngInt(state, 38, 58), aboutIds: [], aboutPlayer: true,
        resultText: '确有此事。街坊们说起这位侠客，语气里带着几分安心。',
        source: 'event',
      });
      p.flags.gossipAddedThisMonth = (Number(p.flags.gossipAddedThisMonth) || 0) + 1;
    }
  } else if (actionId === 'social') {
    const npc = targetNpc;
    const wasMet = npc.metPlayer;
    ensureMet(state, npc);
    if (canRomance(state, npc)) {
      const baseGain = 8 + (Number(p.flags.romanceBonus) || 0);
      const gain = clamp(baseGain, 4, 14);
      const rel = changeAffection(state, npc, gain);
      addRelDelta(res, npc, 'affection', rel);
      const trustBefore = npc.trust;
      npc.trust = clamp(npc.trust + 2, 0, 100);
      addRelDelta(res, npc, 'trust', npc.trust - trustBefore);
      addDelta(res, 'mood', applyPlayerStat(state, 'mood', 3));
      const lines = [
        '你与TA在州桥边走了走，看了一场杂耍，又分吃了一碗热汤面。',
        '你约TA在听雨茶肆坐了半日，从茶经聊到江湖，话比想象中多。',
        '你陪TA去逛了夜市，灯影里TA的侧脸比灯火还亮。',
        '你与TA在河边坐到月上中天，谁也没提要走的事。',
      ];
      res.title = `赴约 · ${npc.name}`;
      res.text = rngPick(state, lines);
      if (npc.relations.spouseIds && npc.relations.spouseIds.length) {
        handleNpcSpouseReaction(state, npc, '夜会');
      }
      const jealousEvents = triggerJealousy(state, npc.id, 9);
      if (jealousEvents.length) pushed.push(...jealousEvents);
    } else {
      const trustBefore = npc.trust;
      npc.trust = clamp(npc.trust + 4, 0, 100);
      addRelDelta(res, npc, 'trust', npc.trust - trustBefore);
      addDelta(res, 'mood', applyPlayerStat(state, 'mood', 2));
      res.title = `探望 · ${npc.name}`;
      res.text = isCloseKin(state, npc)
        ? `你去看了${npc.name}，带了点心，陪着说了会儿话。${npc.age < 18 ? '孩子又长高了些。' : 'TA的气色不错。'}`
        : `你去看了${npc.name}，带了点心，陪着说了会儿话。${npc.age < 18 ? '孩子怯生生地喊了你一声。' : 'TA看起来有些意外，也有些高兴。'}`;
    }
    void wasMet;
  } else if (actionId === 'melon') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 4));
    let gossip = null;
    if ((Number(p.flags.gossipAddedThisMonth) || 0) < 5) {
      const spec = makeRumorSpec(state);
      if (spec) {
        gossip = makeGossip(state, spec);
        p.flags.gossipAddedThisMonth = (Number(p.flags.gossipAddedThisMonth) || 0) + 1;
      }
    }
    res.title = '茶肆听风';
    res.text = gossip
      ? `你在茶肆角落坐了半日，听来一桩新鲜事：${gossip.title}。${gossip.text}`
      : '你在茶肆角落坐了半日，今日茶客们聊的都是些柴米油盐，没什么新鲜事。';
    if (gossip) { res.gossipId = gossip.id; res.gossip = { id: gossip.id, title: gossip.title, heat: gossip.heat }; }
  } else if (actionId === 'govern') {
    if (p.isEmperor) {
      addDelta(res, 'influence', applyPlayerStat(state, 'influence', 5));
      addDelta(res, 'leadership', applyPlayerStat(state, 'leadership', 4));
      addDelta(res, 'silver', applyPlayerStat(state, 'silver', rngInt(state, 20, 50)));
      addDelta(res, 'mood', applyPlayerStat(state, 'mood', -1));
      for (const npc of v2.world.npcs) {
        if (!npc.alive || npc.age < 18 || npc.loyalty == null) continue;
        const before = npc.loyalty;
        npc.loyalty = clamp(before + 1, 0, 100);
      }
      res.title = '理政理事';
      res.text = rngPick(state, [
        '你在御案前坐了整整一日，批完三摞奏折，又见了两位边将。茶凉了两次，你都没顾上喝。',
        '你召来户部与工部的堂官，把河工与税赋的账目对了一遍。有人额头见了汗。',
        '你微服出了宫门，在州桥边听了半日市声。回宫后，你撤了一道不得人心的税。',
      ]);
    } else if (p.isRuler) {
      addDelta(res, 'influence', applyPlayerStat(state, 'influence', 4));
      addDelta(res, 'leadership', applyPlayerStat(state, 'leadership', 3));
      addDelta(res, 'silver', applyPlayerStat(state, 'silver', rngInt(state, 10, 30)));
      addDelta(res, 'mood', applyPlayerStat(state, 'mood', -1));
      for (const npc of v2.world.npcs) {
        if (!npc.alive || npc.age < 18 || npc.loyalty == null || !isPowerRelation(state, npc)) continue;
        npc.loyalty = clamp(npc.loyalty + 1, 0, 100);
      }
      res.title = '理政理事';
      res.text = rngPick(state, [
        `你召集${factionNameOf(p.factionId)}的骨干议事，把近来的几桩麻烦分派下去，赏罚分明。`,
        `你亲自查了堂口的账，又见了两位外来的客人。一日下来，嗓子都说哑了。`,
        `你在堂中坐到深夜，把积压的旧事一件件理清。有人送来一盏热茶，你才发觉天已经黑了。`,
      ]);
    } else {
      const rank = Number(p.rank) || 0;
      const infGain = rank >= 2 ? 4 : 3;
      const leadGain = rank >= 2 ? 3 : 2;
      addDelta(res, 'influence', applyPlayerStat(state, 'influence', infGain));
      addDelta(res, 'leadership', applyPlayerStat(state, 'leadership', leadGain));
      addDelta(res, 'silver', applyPlayerStat(state, 'silver', rngInt(state, 5, 15)));
      addDelta(res, 'mood', applyPlayerStat(state, 'mood', -1));
      res.title = '理政理事';
      res.text = `你到${factionNameOf(p.factionId)}帮着料理了几桩${rank >= 2 ? '要紧' : '杂'}务，跑前跑后，${rank >= 2 ? '办得颇为漂亮' : '虽无大功，也混了个脸熟'}。`;
    }
  } else if (actionId === 'family') {
    const npc = targetNpc;
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 4));
    if (npc.age >= 18) {
      const rel = changeAffection(state, npc, 5);
      addRelDelta(res, npc, 'affection', rel);
    }
    const trustBefore = npc.trust;
    npc.trust = clamp(npc.trust + (npc.age >= 18 ? 4 : 6), 0, 100);
    addRelDelta(res, npc, 'trust', npc.trust - trustBefore);
    npc.might = clamp((Number(npc.might) || 0) + 1, 0, 100);
    npc.wit = clamp((Number(npc.wit) || 0) + 2, 0, 100);
    res.title = `陪伴教导 · ${npc.name}`;
    res.text = rngPick(state, [
      `你陪${npc.name}读了半卷书，又教了TA几招入门的剑式。TA学得认真，只是袖子总甩不利索。`,
      `你和${npc.name}坐在檐下，听TA讲近来认识的人、遇上的事。你听着听着，忽然觉得TA长大了。`,
      `你考校了${npc.name}的功课，又带TA去州桥走了走。回来时TA手里多了串糖葫芦。`,
    ]);
  } else if (actionId === 'rest') {
    v2.restUsedThisMonth = true;
    const before = v2.energy;
    v2.energy = Math.min(v2.maxEnergy || 16, before + 6);
    addDelta(res, 'energy', v2.energy - before);
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 5));
    addDelta(res, 'health', applyPlayerStat(state, 'health', 5));
    res.title = '休整';
    res.text = rngPick(state, [
      '你关了院门，煮了一壶茶，在檐下听了一下午的雨。',
      '你把旧伤重新上了药，又睡了沉沉一觉。醒来时，天已经擦黑。',
      '你什么也没做，就坐在门槛上晒太阳。院里的猫凑过来，在你脚边卧下了。',
    ]);
  }

  finalizeRelationDeltas(res);
  res.pendingEvents = pushed;
  res.ending = null;
  res.succession = null;
  res.actionId = actionId;
  addV2Log(state, 'action', res.title, res.text);
  touch(state);
  return res;
}

/** 玩家在势力内的自动升迁（月结时结算；接掌仍由 seekLeadership 决定）。 */
function advancePlayerRank(state) {
  const p = state.v2.player;
  if (!p || p.flags?.dead || p.isRuler || p.isEmperor || !p.factionId) return [];
  const f = state.v2.world.factions.find((x) => x.id === p.factionId);
  if (!f) return [];
  const ups = [];
  let rank = Number(p.rank) || 0;
  for (const req of FACTION_RANK_REQS) {
    if (rank >= req.rank || rank + 1 !== req.rank) continue;
    if ((Number(p.influence) || 0) < req.influence || (Number(p.leadership) || 0) < req.leadership) break;
    rank += 1;
    p.rank = rank;
    p.rankTitle = (f.ladder && f.ladder[rank]) || p.rankTitle || f.memberTitle || '门人';
    ups.push({ rank, rankTitle: p.rankTitle, factionName: f.name });
    addV2Log(state, 'power', `升迁 · ${p.rankTitle}`, `你在${f.name}中升任${p.rankTitle}。`);
  }
  return ups;
}

/** 当前产业月收益与月开销。 */
function propertyIncomeOf(state) {
  const p = state.v2.player || {};
  let total = 0;
  for (const id of p.properties || []) {
    const def = PROPERTY_MAP[id];
    if (def) total += Number(def.income) || 0;
  }
  return total;
}

function monthlyExpenseOf(state) {
  return 12 + 5 * (Number(state.tea?.level) || 1);
}

/**
 * 月结：年龄/生日 → 怀孕生产 → NPC 自主（婚育/死亡/升迁/和离/新居民）→ 玩家健康与身故
 * → 残留吃醋/交叉/翻车事件 → 风闻 3–5 条 → 月度房钱柴火 → 重置精力/茶肆状态 → 汇总。
 * 返回 { ok, summary, pendingEvents, ending, succession }；若 succession 非空，state 已切换为新主角。
 */
export function advanceMonth(state) {
  if (!state || !state.v2 || !state.v2.started) return { ok: false, reason: '尚未进入长卷' };
  const v2 = state.v2;
  const world = v2.world;
  const oldPlayerName = state.name;
  const endedMonthIndex = v2.monthIndex;
  const endedMonthInfo = monthInfoFor(endedMonthIndex);
  const pendingBefore = world.pendingEvents.length;
  const ctx = { births: [], deaths: [], marriages: [], promotions: [], demotions: [], newcomers: [] };
  let ending = null;
  let succession = null;

  // 1) 进入下月
  v2.monthIndex = endedMonthIndex + 1;
  const newMonthInfo = monthInfoFor(v2.monthIndex);
  const newMonth = newMonthInfo.month;

  // 2) 年龄与生日（NPC + 玩家）
  const newAdults = [];
  const turning16 = [];
  for (const npc of world.npcs) {
    if (!npc || !npc.alive || npc.birthMonth !== newMonth) continue;
    npc.age += 1;
    if (npc.age === 15) npc.flags.canServe = true;
    if (npc.age === 16) { npc.flags.canBeHeir = true; turning16.push(npc); }
    if (npc.age === 18) {
      npc.flags.turned18Month = v2.monthIndex;
      if (npc.affection == null) npc.affection = rngInt(state, 8, 18);
      if (!npc.isCore) growUpNpc(state, npc, true);
      newAdults.push(npc);
    }
    if (npc.age === 46) npc.flags.elder = true;
    if (npc.age === 60) npc.flags.aged = true;
  }
  if (state.profile.birthMonth === newMonth) {
    state.profile.age += 1;
    v2.age = state.profile.age;
    const wasRegent = state.v2.player.isRegent;
    if (state.profile.age === 18 && wasRegent) {
      const rid = state.v2.player.regentId;
      state.v2.player.isRegent = false;
      state.v2.player.regentId = null;
      addV2Log(state, 'family', '成年礼 · 亲政', `你年满十八，${getNpc(state, rid)?.name || '摄政之人'}将印绶交还。`);
      pushRegencyEndEvent(state, rid);
    }
    if (state.profile.age === 46) state.v2.player.flags.elder = true;
    pushBirthdayEvent(state);
  }
  for (const child of newAdults) {
    if (state.v2.player.children.includes(child.id)) pushChild18Event(state, child);
  }
  for (const child of turning16) {
    if (state.v2.player.children.includes(child.id)) pushChild16Event(state, child);
  }

  // 3) 怀孕 / 生产
  for (const npc of [...world.npcs]) {
    if (!npc.alive || !npc.pregnant) continue;
    if (npc.pregnant.dueMonth <= v2.monthIndex) {
      const otherId = npc.pregnant.otherParentId;
      const isPlayerBaby = otherId === PLAYER_ID;
      const other = isPlayerBaby ? null : getNpc(state, otherId);
      npc.pregnant = null;
      if (isPlayerBaby) {
        const child = createChild(state, { parentA: npc, parentB: null, isPlayerChild: true });
        recordMilestone(state, npc, 'child', '添丁');
        ctx.births.push({ child, parentIds: [npc.id], parentNames: [npc.name, state.name], isPlayerChild: true, sameSex: npc.gender === state.profile.gender, carrierName: npc.name });
      } else {
        const otherAlive = other && other.alive ? other : null;
        const child = createChild(state, { parentA: npc, parentB: otherAlive, isPlayerChild: false });
        ctx.births.push({
          child,
          parentIds: [npc.id, otherId].filter((x) => x && getNpc(state, x)),
          parentNames: [npc.name, other ? other.name : '故人'],
          isPlayerChild: false,
          sameSex: otherAlive ? otherAlive.gender === npc.gender : !!npc.pregnant?.tongxin,
          carrierName: npc.name,
        });
      }
    }
  }
  if (state.v2.player.pregnant && state.v2.player.pregnant.dueMonth <= v2.monthIndex) {
    const partner = getNpc(state, state.v2.player.pregnant.otherParentId);
    state.v2.player.pregnant = null;
    if (partner && partner.alive) {
      const child = createChild(state, { parentA: partner, parentB: null, isPlayerChild: true });
      recordMilestone(state, partner, 'child', '添丁');
      ctx.births.push({ child, parentIds: [partner.id], parentNames: [partner.name, state.name], isPlayerChild: true, sameSex: partner.gender === state.profile.gender, carrierName: state.name });
    } else {
      const child = createChild(state, { parentA: null, parentB: null, isPlayerChild: true });
      ctx.births.push({ child, parentIds: [], parentNames: [state.name, partner ? partner.name : '故人'], isPlayerChild: true, sameSex: false, carrierName: state.name });
    }
  }

  // 4) NPC 自主
  npcAutonomy(state, ctx, newMonth);

  // 5) 玩家健康与身故（46+ 起健康下滑）
  const age = state.profile.age;
  if (age >= 46) {
    let loss = 2 + rngInt(state, 0, 2);
    if (age >= 60) loss += 2;
    if (age >= 70) loss += 3;
    applyPlayerStat(state, 'health', -loss);
  }
  let playerDied = false;
  if (!state.v2.player.flags.dead && (Number(state.v2.player.health) || 0) <= 0) {
    const out = handlePlayerEnding(state, 'death');
    ending = out.ending || null;
    succession = out.succession || null;
    playerDied = true;
  }

  // 6) 升迁 / 事件：残留吃醋 / 交叉事件 / 翻车 / 狗血 / 势力招揽
  const rankUps = ending ? [] : advancePlayerRank(state);
  if (!ending) {
    maybePushLingeringJealousy(state);
    maybePushCrossEvents(state);
    maybePushCrisisEvent(state);
    maybePushDogbloodEvent(state);
    maybePushFactionInvite(state);
  }

  // 7) 风闻（每月新增 3–5 条，含行动期间新增的）
  generateMonthlyGossip(state, ctx);

  // 8) 月度进项与房钱柴火：产业收益先入账，再扣 12 + 5×茶肆等级
  const expense = monthlyExpenseOf(state);
  const propertyIncome = propertyIncomeOf(state);
  const silverBefore = Number(state.silver) || 0;
  state.silver = Math.max(0, silverBefore + propertyIncome - expense);
  const silverAfter = state.silver;

  // 9) 重置
  v2.energy = v2.maxEnergy || 16;
  v2.restUsedThisMonth = false;
  if (state.tea) state.tea.openedToday = false;
  state.today = { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: state.silver };
  state.v2.player.flags.gossipAddedThisMonth = 0;

  // 10) 汇总
  const aliveCount = world.npcs.filter((n) => n.alive).length;
  const newlyPushed = Math.max(0, world.pendingEvents.length - pendingBefore);
  const deathsNames = ctx.deaths.map((d) => d.name);
  if (playerDied) deathsNames.push(oldPlayerName);
  const gossipAdded = Math.max(0, Number(state.v2.player.flags?.gossipAddedThisMonth) || 0);
  // 注：gossipAddedThisMonth 刚被重置；用当月实际新增数（生成前后差）
  const monthGossipAdded = (() => {
    const total = world.gossip.filter((g) => g.month === endedMonthIndex).length;
    return total;
  })();
  const summary = {
    monthLabel: endedMonthInfo.label,
    nextMonthLabel: newMonthInfo.label,
    monthIndex: endedMonthIndex,
    nextMonthIndex: v2.monthIndex,
    births: ctx.births.map((b) => b.child.name),
    deaths: deathsNames,
    marriages: ctx.marriages.map((m) => `${m.aName}与${m.bName}${m.sameSex ? '结为同心契' : '结为连理'}`),
    promotions: ctx.promotions.map((p) => `${p.npc.name}${p.shortText}`),
    demotions: ctx.demotions.map((d) => `${d.npc.name}${d.shortText}`),
    newcomers: ctx.newcomers.map((n) => n.name),
    gossipAdded: Math.max(monthGossipAdded, 0),
    eventsCount: newlyPushed,
    pendingCount: world.pendingEvents.length,
    population: aliveCount,
    rankUps,
    propertyIncome,
    expense,
    netSilver: silverAfter - silverBefore,
    silverBefore,
    silverAfter,
    playerAge: state.profile.age,
    playerDied,
    endingId: ending ? ending.id : null,
    successionTo: succession ? succession.toName : null,
  };
  addV2Log(state, 'month', `${endedMonthInfo.label} · 月结`, `人口 ${aliveCount} · 新生 ${ctx.births.length} · 故去 ${deathsNames.length} · 成婚 ${ctx.marriages.length} · 风闻 +${summary.gossipAdded} · 产业 +${propertyIncome} 两 · 开销 ${expense} 两${rankUps.length ? ` · 升迁 ${rankUps.map((x) => x.rankTitle).join('、')}` : ''}`);
  touch(state);
  return { ok: true, summary, pendingEvents: world.pendingEvents, ending, succession };
}

/* ================================================================== */
/* 十一、补全：风闻发酵 / 立储 / 结局 / 继位 / 换代                     */
/* ================================================================== */

/** 风闻添火至沸腾：生成一个可选择的后续事件（每个风闻只触发一次）。 */
function pushGossipBoomEvent(state, g) {
  if (!g || g.boomEventId) return null;
  const aboutIds = (g.aboutIds || []).filter((id) => { const n = getNpc(state, id); return n && n.alive; });
  const names = aboutIds.map((id) => getNpc(state, id)?.name).filter(Boolean);
  const ev = pushEvent(state, {
    template: 'gossip_boom',
    kind: 'gossip',
    title: `风闻发酵 · ${g.title}`,
    text: `这桩风闻越烧越旺，茶楼酒肆里人人都在议论${names.length ? names.join('、') : '此事'}。有人等着看你如何收场，也有人想借这把火做点什么。`,
    aboutIds,
    aboutPlayer: !!g.aboutPlayer,
    choices: [
      makeChoice('借题发挥', '让这把火烧向你想烧的人', '你顺势递了几句话，风向果真偏了。风闻越传越离谱，有人坐不住了。', {
        influence: 3, fame: 2, mood: -1,
        ...(aboutIds.length ? { loyalty: { [aboutIds[0]]: -6 }, jealousy: { [aboutIds[0]]: 6 } } : {}),
        playerFlags: { lastBoomGossip: g.id },
      }),
      makeChoice('压下去，别让事闹大', '花些银子把火浇灭', '你使人散了银子，压下了几家茶楼的话头。火没烧起来，可不少人都看见了是谁在压。', {
        silver: -35, influence: -1, mood: -2,
        ...(aboutIds.length ? { trust: { [aboutIds[0]]: 4 } } : {}),
      }),
      makeChoice('冷眼旁观', '由他们闹去', '你坐在茶肆里听了一下午，什么也没做。风闻烧了几日，自己慢慢熄了。', { mood: 3 }),
    ],
  });
  g.boomEventId = ev.id;
  g.resolved = true;
  g.heat = clamp((g.heat || 0) + 8, 0, 100);
  return ev;
}

function getHeirCandidates(state) {
  if (!state || !state.v2) return [];
  const p = state.v2.player;
  const out = [];
  const seen = new Set();
  const add = (npc, relation) => {
    if (!npc || seen.has(npc.id) || (npc.flags && npc.flags.isPlayerAvatar)) return;
    seen.add(npc.id);
    const age = Number(npc.age) || 0;
    const eligible = !!npc.alive && age >= 16;
    const reason = !npc.alive ? '已故' : age < 16 ? '未满 16 岁，尚不可立' : '';
    out.push({
      id: npc.id, name: npc.name, age, adult: age >= 18, relation,
      eligible, reason, isDesignated: p.heirId === npc.id,
      might: npc.might, wit: npc.wit, charm: npc.charm, influence: npc.influence,
      alive: !!npc.alive,
    });
  };
  for (const id of p.children || []) add(getNpc(state, id), '子嗣');
  for (const npc of state.v2.world.npcs) {
    if (npc.alive && npc.flags && npc.flags.playerDisciple) add(npc, npc.flags.playerRetainer ? '下属 / 弟子' : '亲传弟子');
  }
  if (p.isEmperor) {
    const royals = state.v2.world.npcs
      .filter((n) => n.alive && n.outfitKey === 'royal' && !(p.children || []).includes(n.id) && !(n.flags && n.flags.playerDisciple))
      .sort((a, b) => (b.influence || 0) - (a.influence || 0))
      .slice(0, 3);
    for (const npc of royals) add(npc, '宗室');
  }
  if (p.isRuler && !p.isEmperor) {
    const subs = state.v2.world.npcs
      .filter((n) => n.alive && isPowerRelation(state, n) && !(p.children || []).includes(n.id) && !(n.flags && n.flags.playerDisciple))
      .sort((a, b) => (b.influence || 0) - (a.influence || 0))
      .slice(0, 2);
    for (const npc of subs) add(npc, '下属');
  }
  out.sort((a, b) => Number(b.isDesignated) - Number(a.isDesignated) || Number(b.eligible) - Number(a.eligible) || a.age - b.age);
  return out;
}

function setHeirInternal(state, npcId) {
  const p = state.v2.player;
  const npc = getNpc(state, npcId);
  if (!npc) return { ok: false, reason: '查无此人' };
  const cand = getHeirCandidates(state).find((h) => h.id === npcId);
  if (!cand) return { ok: false, reason: '此人不在可立之列' };
  if (!cand.eligible) return { ok: false, reason: cand.reason || '此人尚不可立为继承人' };
  for (const n of state.v2.world.npcs) if (n.isHeir) n.isHeir = false;
  p.heirId = npcId;
  npc.isHeir = true;
  npc.trust = clamp((Number(npc.trust) || 0) + 4, 0, 100);
  addV2Log(state, 'family', '立储 / 立传人', `你立${npc.name}为继承人（${cand.relation}）。`);
  if ((p.partners || []).length > 1) {
    for (const pid of p.partners) {
      const pn = getNpc(state, pid);
      if (pn && pn.alive && pn.id !== npcId) pn.jealousy = clamp((pn.jealousy || 0) + 4, 0, 100);
    }
  }
  return { ok: true, npc, candidate: cand };
}

/** 按当前身份与死因选择本纪结局。 */
function endingFor(state, cause) {
  const p = state.v2.player;
  const avg = averageLoyalty(state);
  const gender = state.profile?.gender;
  if (p.isEmperor) {
    if (cause === 'deposed') return ENDING_MAP.ending_deposed;
    if (cause === 'conquest') return ENDING_MAP.ending_guowang;
    if (cause === 'impeach' || cause === 'abdicate') return ENDING_MAP.ending_guozuo;
    if (avg != null && avg >= 65) return ENDING_MAP.ending_mingjun;
    if (avg != null && avg < 35) return ENDING_MAP.ending_baojun;
    return gender === 'female' ? ENDING_MAP.ending_nvdi : ENDING_MAP.ending_nandi;
  }
  if (p.isRuler) {
    if (cause === 'impeach' || cause === 'deposed') return ENDING_MAP.ending_luopo;
    if (cause === 'abdicate') return ENDING_MAP.ending_yibo;
    const f = p.factionId ? FACTION_MAP[p.factionId] : null;
    if (p.factionId === 'faction_wulinmeng') return ENDING_MAP.ending_mengzhu;
    if (p.factionId === 'faction_hanshan') return ENDING_MAP.ending_menzhu;
    if (f?.type === 'court') return ENDING_MAP.ending_quanchen;
    if (f) return ENDING_MAP.ending_bazhu;
    return ENDING_MAP.ending_menzhu;
  }
  if (cause === 'abdicate') {
    const hasLove = [...(p.partners || []), ...(p.lovers || [])].some((id) => p.partners.includes(id) || (getNpc(state, id)?.affection || 0) >= 70);
    return hasLove ? ENDING_MAP.ending_qingyuan : ENDING_MAP.ending_guixian;
  }
  return ENDING_MAP.ending_xianxia;
}

function buildEnding(state, def, cause) {
  const p = state.v2.player;
  const avg = averageLoyalty(state);
  if (!Array.isArray(state.v2.endingHistory)) state.v2.endingHistory = [];
  if (!state.v2.endingHistory.includes(def.id)) state.v2.endingHistory.push(def.id);
  const score = Math.round(
    (Number(p.influence) || 0) + (Number(state.fame) || 0) * 0.6 + (Number(state.chivalry) || 0) * 0.4
    + (p.isEmperor ? 80 : p.isRuler ? 45 : 0) + (avg != null ? avg * 0.3 : 0),
  );
  const grade = score >= 180 ? '甲上' : score >= 130 ? '甲' : score >= 80 ? '乙' : '丙';
  const stats = [
    { label: '影响力', value: p.influence ?? 0 },
    { label: '名望', value: state.fame ?? 0 },
    { label: '侠义', value: state.chivalry ?? 0 },
    { label: '武学', value: state.martial ?? 0 },
    { label: '伴侣', value: (p.partners || []).length },
    { label: '子嗣', value: (p.children || []).length },
    { label: '世代', value: p.generation || 1 },
    { label: '年龄', value: state.v2.age ?? state.profile?.age ?? '—' },
    ...(avg != null ? [{ label: '天下忠诚', value: avg }] : []),
  ];
  const ending = {
    ...def,
    kind: 'bendi',
    cause,
    grade,
    score,
    stats,
    generation: p.generation || 1,
    dateLabel: getMonthInfo(state).label,
    achievedAt: Date.now(),
  };
  state.v2.pendingEnding = ending;
  return ending;
}

/** 失势：清空忠诚、交还权位、为旧主留下后路。 */
function losePower(state, cause) {
  const p = state.v2.player;
  const world = state.v2.world;
  const wasEmperor = !!p.isEmperor;
  const wasRuler = !!p.isRuler;
  const oldFaction = p.factionId;
  p.formerLoyalty = snapshotLoyalties(state);
  for (const n of world.npcs) if (n.loyalty != null) n.loyalty = null;
  p.isEmperor = false;
  p.isRuler = false;
  p.emperorTitle = null;
  p.rulerTitle = null;
  p.rank = 0;
  p.rankTitle = '布衣';
  p.flags.fallen = true;
  p.flags.fallCause = cause;
  if (wasEmperor) {
    p.factionId = null;
    world.emperorId = null;
    const newEmp = pickNewEmperorNpc(state);
    if (newEmp) p.flags.deposedBy = newEmp.id;
  } else if (wasRuler && oldFaction) {
    p.factionId = null;
    const f = world.factions.find((x) => x.id === oldFaction);
    if (f && f.leaderId === PLAYER_ID) f.leaderId = null;
    fixVacantLeaders(state);
  }
  addV2Log(state, 'power', '失势', `一场变故之后，${state.name}失了权位。昔日旧部，如今各有打算。`);
}

/**
 * 换代：玩家退隐/身故后由继承人接棒。旧主角转为 NPC（活着则退居太上/隐居，身故则入土），
 * 继承人成为新主角，继承皇位/势力/茶肆/部分人脉；旧部与新缘重算。
 */
function applySuccession(state, heirId, cause = 'death') {
  const p = state.v2.player;
  const world = state.v2.world;
  const heir = getNpc(state, heirId);
  if (!heir || !heir.alive || heir.age < 16) return null;
  const oldName = state.name;
  const oldProfile = state.profile || {};
  const oldAge = state.v2.age ?? oldProfile.age ?? 20;
  const oldBirthMonth = state.v2.birthMonth ?? oldProfile.birthMonth ?? 1;
  const oldGen = p.generation || 1;
  const oldInfluence = Number(p.influence) || 0;
  const oldLeadership = Number(p.leadership) || 0;
  const wasEmperor = !!p.isEmperor;
  const wasRuler = !!p.isRuler;
  const oldRulerTitle = p.rulerTitle || '';
  const oldEmperorTitle = p.emperorTitle || '';
  const oldFaction = p.factionId || null;
  const oldChildren = [...(p.children || [])];
  const oldKin = [...(p.kinIds || [])];
  const oldPartners = [...(p.partners || [])];
  const alive = cause !== 'death';

  // 1) 旧主角转为 NPC（太上皇/太后/太上掌门/隐居长者/先帝）
  const legacyTitle = wasEmperor
    ? (alive ? (oldProfile.gender === 'female' ? '太后' : '太上皇') : '先帝')
    : wasRuler
      ? (alive ? `太上${oldRulerTitle || '掌门'}` : `先${oldRulerTitle || '掌门'}`)
      : (alive ? '隐居长者' : '故人');
  const legacyFaction = oldFaction && FACTION_MAP[oldFaction] ? oldFaction : null;
  const legacy = baseNpc({
    id: `npc_${world.nextNpcId++}`,
    name: oldName,
    gender: oldProfile.gender || 'female',
    age: oldAge,
    birthMonth: oldBirthMonth,
    isCore: false,
    alive,
    origin: oldProfile.originName || '寒门',
    originId: oldProfile.originId || 'origin_hanmen',
    classTier: wasEmperor || wasRuler ? 5 : 3,
    factionId: legacyFaction,
    factionName: factionNameOf(legacyFaction),
    job: legacyTitle,
    rankTitle: legacyTitle,
    identity: legacyTitle,
    outfitKey: wasEmperor ? 'royal' : wasRuler ? 'sect_leader' : 'scholar',
    might: clamp(Number(state.martial) || 30, 5, 100),
    wit: clamp(Math.round((Number(state.fame) || 0) * 0.6 + oldInfluence * 0.4), 5, 100),
    charm: 60,
    health: 70,
    influence: clamp(Math.round(oldInfluence * 0.8), 0, 100),
    wealth: Math.max(0, Math.round((Number(state.silver) || 0) / 10)),
    traits: (oldProfile.traits || []).map((t) => t.name || t).filter(Boolean),
    bio: `第 ${oldGen} 代主角，${wasEmperor ? oldEmperorTitle || '帝王' : wasRuler ? oldRulerTitle : '江湖侠客'}。${alive ? '如今退居幕后。' : '已归于尘土。'}`,
    secret: oldProfile.secret || { id: 'secret_none', name: '不为人知', desc: '' },
    appearance: randomAppearance(state, oldAge),
    affection: alive ? 50 : null,
    possessiveness: 40,
    security: 55,
    trust: 60,
    loyalty: null,
    isRuler: false,
    isEmperor: false,
    isHeir: false,
    flags: {
      formerPlayer: true,
      isFormerPlayer: true,
      formerPlayerGeneration: oldGen,
      formerTitle: legacyTitle,
    },
  });
  legacy.alive = alive;
  if (!alive) {
    legacy.deathMonth = state.v2.monthIndex;
    legacy.flags.deathReason = '寿终 / 身故';
    world.deaths.push({ month: state.v2.monthIndex, id: legacy.id, name: legacy.name, age: legacy.age, reason: '寿终 / 身故' });
  }
  legacy.relations.childIds = [...oldChildren];
  world.npcs.push(legacy);
  // 旧主角的子女（除继承人外）与继承人，补上旧主角 NPC 这条亲缘
  for (const cid of oldChildren) {
    if (cid === heir.id) {
      if (!heir.relations.parentIds.includes(legacy.id)) heir.relations.parentIds.push(legacy.id);
      continue;
    }
    const ch = getNpc(state, cid);
    if (!ch) continue;
    if (!ch.relations.parentIds.includes(legacy.id)) ch.relations.parentIds.push(legacy.id);
  }
  if (!heir.relations.parentIds.includes(legacy.id)) heir.relations.parentIds.push(legacy.id);

  // 2) 继承人成为主角：从 NPC 名册隐去（标为 avatar，不再参与自主/人物志）
  heir.flags.isPlayerAvatar = true;
  heir.flags.formerHeir = true;
  heir.flags.avatarOfGeneration = oldGen + 1;
  heir.isHeir = false;
  heir.alive = false;
  heir.pregnant = null;
  heir.loyalty = null;

  // 3) 新主角资料
  const newProfile = {
    gender: heir.gender,
    age: heir.age,
    birthMonth: heir.birthMonth,
    originId: heir.originId || 'origin_hanmen',
    originName: heir.origin || '寒门',
    traits: (heir.traits || []).map((t, i) => ({ id: `heir_trait_${i}`, name: String(t), desc: '', kind: 'talent' })),
    secret: { ...(heir.secret || { id: 'secret_none', name: '不为人知', desc: '' }) },
    initialRelationIds: [],
    initialRelations: [],
    fateSeed: (Date.now() % 0x7fffffff),
  };
  state.name = heir.name;
  state.profile = newProfile;
  state.v2.age = heir.age;
  state.v2.birthMonth = heir.birthMonth;

  // 4) 新主角关系与继承
  const heirChildren = (heir.relations.childIds || []).filter((id) => { const c = getNpc(state, id); return c && c.alive; });
  const newKin = new Set();
  for (const id of [...oldChildren, ...oldKin, ...(heir.relations.parentIds || []), ...(heir.relations.siblingIds || [])]) {
    if (id !== heir.id && id !== PLAYER_ID) newKin.add(id);
  }
  newKin.add(legacy.id);
  for (const id of [...newKin]) {
    const n = getNpc(state, id);
    if (!n || n.id === heir.id) newKin.delete(id);
  }
  p.partners = [];
  p.lovers = [];
  p.ambiguous = [];
  p.exPartnerIds = [];
  p.children = heirChildren;
  p.kinIds = [...newKin];
  p.heirId = null;
  p.generation = oldGen + 1;
  p.influence = clamp(Math.round(oldInfluence * 0.55) + 5, 5, 100);
  p.leadership = clamp(Math.round(oldLeadership * 0.55) + 5, 5, 100);
  p.health = clamp(Number(heir.health) || 100, 30, 100);
  p.isRegent = false;
  p.regentId = null;
  p.flags = { ...(p.flags || {}), formerPlayerId: legacy.id, inheritedFrom: oldName };
  p.formerLoyalty = {};
  if (p.pregnant) p.pregnant = null;

  // 5) 权位继承
  const w = state.v2.world;
  const np = p;
  let inherited = [];
  if (wasEmperor) {
    np.isEmperor = true;
    np.isRuler = true;
    np.emperorTitle = newProfile.gender === 'female' ? '女帝' : '男帝';
    np.rulerTitle = np.emperorTitle;
    np.factionId = 'faction_chaotang';
    np.factionName = '朝堂';
    np.rank = (FACTION_MAP.faction_chaotang?.ladder?.length || 5) - 1;
    np.rankTitle = np.emperorTitle;
    w.emperorId = PLAYER_ID;
    const cf = w.factions.find((f) => f.id === 'faction_chaotang');
    if (cf) cf.leaderId = PLAYER_ID;
    w.emperorHistory.push({ monthIndex: state.v2.monthIndex, emperorId: PLAYER_ID, name: heir.name, title: np.emperorTitle, how: '承继大统' });
    inherited = ['皇位', '朝堂', '宗庙'];
  } else if (wasRuler && oldFaction) {
    np.isEmperor = false;
    np.isRuler = true;
    np.emperorTitle = null;
    np.rulerTitle = oldRulerTitle || FACTION_MAP[oldFaction]?.rulerTitle || '当权者';
    np.factionId = oldFaction;
    np.factionName = factionNameOf(oldFaction);
    np.rank = (FACTION_MAP[oldFaction]?.ladder?.length || 5) - 1;
    np.rankTitle = np.rulerTitle;
    const f = w.factions.find((x) => x.id === oldFaction);
    if (f) { f.leaderId = PLAYER_ID; f.formerLeaderId = legacy.id; }
    inherited = [np.factionName, '旧部', '基业'];
  } else {
    np.isEmperor = false;
    np.isRuler = false;
    np.emperorTitle = null;
    np.rulerTitle = null;
    np.factionId = oldFaction;
    np.factionName = factionNameOf(oldFaction);
    np.rank = 0;
    np.rankTitle = oldFaction ? (FACTION_MAP[oldFaction]?.memberTitle || '门人') : '侠客';
    inherited = ['衣钵', '人脉'];
  }

  // 6) 摄政（未满 18 继位）
  let regent = null;
  if (heir.age < 18) {
    np.isRegent = true;
    const candidates = [];
    if (legacy.alive && legacy.age >= 18) candidates.push({ id: legacy.id, score: 1000 });
    for (const id of oldPartners) {
      const n = getNpc(state, id);
      if (n && n.alive && n.age >= 18) candidates.push({ id, score: 500 + (n.affection || 0) });
    }
    for (const n of w.npcs) {
      if (n.alive && n.age >= 18 && !n.flags?.isPlayerAvatar && n.id !== heir.id) {
        const power = (np.isEmperor || (np.isRuler && isPowerRelation(state, n))) ? 250 : 50;
        candidates.push({ id: n.id, score: power + (n.influence || 0) + (n.flags?.playerRetainer ? 80 : 0) });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    regent = candidates[0]?.id || null;
    np.regentId = regent;
  }

  // 7) 旧主角的弟子/下属转为旧部；新主重新计算忠诚
  for (const n of w.npcs) {
    if (!n || n.flags?.isPlayerAvatar) continue;
    if (n.flags?.playerDisciple) {
      n.flags.formerPlayerDisciple = true;
      n.flags.playerDisciple = false;
      n.flags.playerRetainer = false;
    }
    if (n.id === legacy.id) { n.loyalty = null; continue; }
    if (!n.alive) { n.loyalty = null; continue; }
    if (np.isEmperor) {
      if (n.loyalty == null) n.loyalty = rngInt(state, 38, 62);
    } else if (np.isRuler && isPowerRelation(state, n)) {
      if (n.loyalty == null) n.loyalty = rngInt(state, 44, 66);
    } else {
      n.loyalty = null;
    }
  }

  // 8) 清理事件/结局标记
  state.v2.pendingEnding = null;
  state.v2.pendingSuccession = null;

  const succ = {
    fromName: oldName,
    toName: heir.name,
    heirId: heir.id,
    generation: p.generation,
    title: wasEmperor ? '承继大统' : wasRuler ? '接掌门户' : '承其衣钵',
    cause,
    inherited,
    regency: np.isRegent,
    regentId: regent,
    oldPlayerNpcId: legacy.id,
    text: wasEmperor
      ? `${oldName}${alive ? '退位' : '驾崩'}，${heir.name}承继大统，成为第 ${p.generation} 代主角。${np.isRegent ? '新主年幼，暂由顾命之人摄政。' : '百官俯首，新朝自此开笔。'}`
      : wasRuler
        ? `${oldName}${alive ? '退隐' : '身故'}，${heir.name}接掌${np.factionName}，成为第 ${p.generation} 代主角。${np.isRegent ? '新主年幼，暂由旧部摄政。' : '旧部与新缘，皆入新卷。'}`
        : `${oldName}${alive ? '退隐' : '身故'}，${heir.name}承其衣钵，成为第 ${p.generation} 代主角。${np.isRegent ? '新主年幼，暂由长辈摄政。' : '旧卷合上，新卷展开。'}`,
  };
  addV2Log(state, 'succession', `第 ${p.generation} 代 · ${heir.name}`, succ.text);
  touch(state);
  return succ;
}

/** 玩家身故/退位/被废/亡国后的统一出口：能继位则继位，否则落笔本纪。 */
function handlePlayerEnding(state, cause) {
  const p = state.v2.player;
  if (!p || !state.v2.started) return { ending: null, succession: null };
  const isDeath = cause === 'death';
  const canContinue = isDeath || cause === 'abdicate';
  if (canContinue) {
    const cands = getHeirCandidates(state).filter((h) => h.eligible && h.alive);
    // 主动退位只传给已立储之人；身故时若未立储，则由最合适的继承人接棒
    const chosen = cause === 'abdicate'
      ? (p.heirId ? cands.find((h) => h.id === p.heirId) || null : null)
      : (cands.find((h) => h.id === p.heirId) || cands[0] || null);
    if (chosen) {
      const succession = applySuccession(state, chosen.id, cause);
      if (succession) return { ending: null, succession };
    }
  }
  const def = endingFor(state, cause);
  if (p.isEmperor || p.isRuler) losePower(state, cause);
  if (isDeath) {
    p.flags.dead = true;
    addV2Log(state, 'death', `主角身故 · ${state.name}`, `${state.name}走完了这一世，享年${state.v2.age ?? state.profile?.age ?? '—'}岁。`);
  } else if (cause === 'abdicate') {
    addV2Log(state, 'power', `退位 · ${state.name}`, `${state.name}退了位，把位子让了出去。`);
  }
  const ending = buildEnding(state, def, cause);
  addV2Log(state, 'ending', `本纪落笔 · ${def.title}`, `${state.name}的一生，落笔为「${def.title}」。`);
  touch(state);
  return { ending, succession: null };
}

export function clearLongEnding(state) {
  if (state?.v2) state.v2.pendingEnding = null;
  return { ok: true };
}

export function clearLongSuccession(state) {
  if (state?.v2) state.v2.pendingSuccession = null;
  return { ok: true };
}

/* ================================================================== */
/* 十二、补全：人物志视图 / 互动 / 势力与称帝 / 存档                    */
/* ================================================================== */

function ensureLoyaltiesForRule(state) {
  const p = state.v2.player;
  for (const n of state.v2.world.npcs) {
    if (!n || n.flags?.isPlayerAvatar) continue;
    if (n.flags?.formerPlayer || n.id === p.flags?.formerPlayerId) { n.loyalty = null; continue; }
    if (!n.alive) { n.loyalty = null; continue; }
    if (p.isEmperor) {
      if (n.loyalty == null) n.loyalty = rngInt(state, 40, 64);
    } else if (p.isRuler && isPowerRelation(state, n)) {
      if (n.loyalty == null) n.loyalty = rngInt(state, 45, 68);
    } else {
      n.loyalty = null;
    }
  }
}

function meetsReq(state, req) {
  const p = state.v2.player;
  const labels = { silver: '银两', fame: '名望', martial: '武学', chivalry: '侠义', influence: '影响力', leadership: '领导力' };
  const missing = [];
  for (const [key, min] of Object.entries(req || {})) {
    const val = key === 'silver' ? (Number(state.silver) || 0)
      : key === 'influence' || key === 'leadership' ? (Number(p[key]) || 0)
        : (Number(state[key]) || 0);
    if (val < Number(min)) missing.push(`${labels[key] || key} ≥ ${min}`);
  }
  return { ok: missing.length === 0, reason: missing.length ? `需${missing.join('、')}` : '' };
}

function ascendPathInfo(state) {
  const p = state.v2.player;
  const profile = state.profile || {};
  const base = (Number(p.influence) || 0) >= 55 && (Number(p.leadership) || 0) >= 45;
  const baseReason = '需影响力 ≥ 55、领导力 ≥ 45';
  const isRoyal = profile.originId === 'origin_zongshi' || /宗室/.test(String(profile.originName || '')) || !!(p.flags && (p.flags.royalBlood || p.flags.royalSecret)) || profile.secret?.id === 'secret_royal';
  const paths = [];

  // 清君侧 → 受禅
  {
    let ok = false; let reason = '';
    if (p.isEmperor) reason = '已登大宝';
    else if (!base) reason = baseReason;
    else if (!(p.isRuler || p.factionId === 'faction_chaotang')) reason = '需先执掌一方势力，或入朝堂';
    else if ((Number(state.fame) || 0) < 40 && (Number(state.chivalry) || 0) < 35) reason = '需名望 ≥ 40 或侠义 ≥ 35';
    else ok = true;
    paths.push({ id: 'qingjun', name: '清君侧 · 受禅', desc: POWER_PATH_DESC.qingjun || '', ok, reason });
  }
  // 举义称帝
  {
    let ok = false; let reason = '';
    if (p.isEmperor) reason = '已登大宝';
    else if (!base) reason = baseReason;
    else if ((Number(state.chivalry) || 0) < 45 && (Number(state.martial) || 0) < 55) reason = '需侠义 ≥ 45 或武学 ≥ 55';
    else ok = true;
    paths.push({ id: 'qiyi', name: '举义 · 黄袍加身', desc: POWER_PATH_DESC.qiyi || '', ok, reason });
  }
  // 宗室入主
  {
    let ok = false; let reason = '';
    if (p.isEmperor) reason = '已登大宝';
    else if (!base) reason = baseReason;
    else if (!isRoyal) reason = '需宗室血脉（宗室旁支出身）';
    else if ((Number(state.fame) || 0) < 35) reason = '需名望 ≥ 35';
    else ok = true;
    paths.push({ id: 'zongshi', name: '宗室入主', desc: POWER_PATH_DESC.zongshi || '', ok, reason });
  }
  const okPaths = paths.filter((x) => x.ok);
  let reason = '';
  if (p.isEmperor) reason = '已登大宝，四海之内莫非王土。';
  else if (p.flags?.dead) reason = '斯人已逝。';
  else if (!base) reason = baseReason + '；三条路径皆需此基础。';
  else if (!okPaths.length) reason = '尚无可行路径：入朝或掌权可清君侧，侠义/武学可举义，宗室血脉可入主。';
  return { ok: okPaths.length > 0, reason, paths };
}

function npcViewOf(state, npc) {
  const p = state.v2.player;
  const profile = state.profile || {};
  const st = romanceStatusOf(state, npc);
  const alive = npc.alive !== false;
  const rule = alive ? loyaltyRuleFor(state, npc) : 'none';
  const loyalty = alive && rule !== 'none' ? effectiveLoyalty(state, npc) : null;
  const isMinor = (Number(npc.age) || 0) < 18;
  const nameOf = (id) => {
    if (id === PLAYER_ID) return state.name;
    const n = getNpc(state, id);
    return n ? n.name : null;
  };
  const namesOf = (ids) => (ids || []).map(nameOf).filter((x) => x && x !== state.name);
  const relationDefs = [
    ['父母', 'parentIds'], ['子女', 'childIds'], ['兄弟姐妹', 'siblingIds'], ['配偶', 'spouseIds'],
    ['师徒', 'masterIds'], ['弟子', 'discipleIds'], ['朋友', 'friendIds'], ['对手', 'rivalIds'],
    ['仇敌', 'enemyIds'], ['旧爱', 'exIds'], ['护卫', 'guardianIds'], ['上司', 'superiorIds'], ['下属', 'subordinateIds'],
  ];
  const relationsSummary = [];
  for (const [label, key] of relationDefs) {
    const names = namesOf(npc.relations?.[key]);
    if (names.length) relationsSummary.push({ label, names });
  }
  if (npc.flags?.formerPlayer) relationsSummary.unshift({ label: '前代主角', names: [npc.name] });
  else if (npc.flags?.playerDisciple) relationsSummary.unshift({ label: npc.flags.playerRetainer ? '主上' : '师父', names: [state.name] });
  const childrenNames = namesOf(npc.relations?.childIds);
  const relationLabel = npc.flags?.relationLabel || npc.flags?.initialRelation || '';
  const secret = {
    ...(npc.secret || { id: 'secret_none', name: '不为人知', desc: '此人似乎没有什么秘密。' }),
    known: !!npc.secretKnown,
  };
  const isAvatar = !!npc.flags?.isPlayerAvatar;
  const route = (() => { try { return typeof getNpcRoute === 'function' ? getNpcRoute(state, npc.id) : null; } catch { return null; } })();
  const milestones = Object.values(npc.flags?.milestones || {})
    .filter((m) => m && m.key)
    .sort((a, b) => (Number(a.monthIndex) || 0) - (Number(b.monthIndex) || 0));
  return {
    id: npc.id, name: npc.name, gender: npc.gender, age: npc.age, adult: !isMinor,
    ageModel: isMinor ? 'child' : 'adult', isCore: !!npc.isCore, alive, isAvatar,
    origin: npc.origin || '寒门', classLabel: npc.origin || '寒门', classTier: npc.classTier || 1,
    might: Number(npc.might) || 0, wit: Number(npc.wit) || 0, charm: Number(npc.charm) || 0,
    health: Number(npc.health) || 0, influence: Number(npc.influence) || 0, wealth: Number(npc.wealth) || 0,
    factionId: npc.factionId || null, factionName: npc.factionName || '无门无派',
    job: npc.job || '', rankTitle: npc.rankTitle || '', identity: npc.identity || npc.job || '布衣',
    outfitKey: npc.outfitKey || 'commoner',
    title: npc.positionTitle || npc.rankTitle || npc.identity || npc.job || '',
    bio: npc.bio || '', traits: (npc.traits || []).map((t) => ({ name: String(t), kind: '' })),
    secret, secretKnown: secret.known,
    appearance: { ...(npc.appearance || {}) },
    affection: isMinor ? null : (npc.affection == null ? 0 : npc.affection),
    affectionTier: getAffectionTier(state, npc),
    jealousy: npc.jealousy || 0, possessiveness: npc.possessiveness || 0,
    security: npc.security || 0, trust: npc.trust || 0,
    loyalty, loyaltyRule: rule,
    powerRelation: isPowerRelation(state, npc),
    relationLabel,
    romanceStatus: st,
    isPartner: st === 'partner', isLover: st === 'lover', isAmbiguous: st === 'ambiguous',
    isHeir: p.heirId === npc.id, isCloseKin: isCloseKin(state, npc),
    canRomance: canRomance(state, npc),
    isPlayerChild: (p.children || []).includes(npc.id),
    isPlayerDisciple: !!npc.flags?.playerDisciple,
    isPregnant: !!npc.pregnant, dueMonth: npc.pregnant ? npc.pregnant.dueMonth : null,
    isRuler: !!npc.isRuler, isEmperor: !!npc.isEmperor,
    isFormerPlayer: !!npc.flags?.formerPlayer,
    relationsSummary, childrenNames,
    relationIds: { ...(npc.relations || {}) },
    isMet: !!npc.metPlayer,
    milestones,
    relationshipSteps: relationshipStepsFor(state, npc, route),
    route,
  };
}

export function getAllNpcViews(state) {
  if (!state || !state.v2?.world?.npcs) return [];
  return state.v2.world.npcs
    .filter((n) => n && !(n.flags && n.flags.isPlayerAvatar))
    .map((n) => npcViewOf(state, n));
}

export function getNpcView(state, npcId) {
  const npc = getNpc(state, npcId);
  if (!npc || (npc.flags && npc.flags.isPlayerAvatar)) return null;
  return npcViewOf(state, npc);
}

function npcActionMeta(id, name, cost, silverCost, available, reason) {
  return { id, name, cost, silverCost, costText: `精力 ${cost}${silverCost ? ` · 银两 ${silverCost}` : ''}`, available: available && !reason, reason: reason || '' };
}

export function getNpcActions(state, npcId) {
  const npc = getNpc(state, npcId);
  if (!npc || !state?.v2) return [];
  const p = state.v2.player;
  const v2 = state.v2;
  const alive = !!npc.alive;
  const energy = Number(v2.energy) || 0;
  const silver = Number(state.silver) || 0;
  const minor = (Number(npc.age) || 0) < 18;
  const kin = isCloseKin(state, npc);
  const romance = romanceStatusOf(state, npc);
  const canRom = canRomance(state, npc);
  const power = !!p.isRuler || !!p.isEmperor;
  const powRel = isPowerRelation(state, npc);
  const st = romance;
  if (!alive) return [];
  const noEnergy = (n) => energy < n ? `精力不足（需 ${n}）` : '';
  const noSilver = (n) => silver < n ? `银两不足（需 ${n}）` : '';
  const romanceReason = minor ? '未成年，不可攻略' : kin ? '直系血亲，不可攻略' : !playerIsAdult(state) ? '你尚未成年' : '';
  const actions = [];
  actions.push(npcActionMeta('talk', '交谈', 1, 0, true, noEnergy(1)));
  actions.push(npcActionMeta('gift', '赠礼', 1, 10, true, noEnergy(1) || noSilver(10)));
  actions.push(npcActionMeta('date', '约会', 2, 0, canRom, romanceReason || noEnergy(2) || ''));
  actions.push(npcActionMeta('flirt', '调情', 1, 0, canRom, romanceReason || noEnergy(1) || ((npc.affection || 0) < 15 ? '需好感 ≥ 15' : '')));
  actions.push(npcActionMeta('propose', '结为同心侣', 2, 0, canRom && st !== 'partner', romanceReason || noEnergy(2) || (st === 'partner' ? '已是你的伴侣' : (npc.affection || 0) < 50 ? '需好感 ≥ 50' : (npc.possessiveness >= 85 && p.partners.length >= 2 ? '不愿共侍一侣' : ''))));
  actions.push(npcActionMeta('askChild', '求子 · 同心契', 2, 20, canRom && st === 'partner', romanceReason || noEnergy(2) || noSilver(20) || (st !== 'partner' ? '需先结为伴侣' : (p.pregnant || npc.pregnant ? '已有身孕在身' : ''))));
  actions.push(npcActionMeta('breakup', '分开', 0, 0, st !== 'none', st === 'none' ? '尚未结缘' : ''));
  actions.push(npcActionMeta('promote', '提拔', 1, 0, power && powRel, !power ? '尚未当权，无权提拔' : !powRel ? '并非你的权力关系人' : noEnergy(1) || ''));
  actions.push(npcActionMeta('reward', '赏赐', 1, 30, power && powRel, !power ? '尚未当权，无物可赏' : !powRel ? '并非你的权力关系人' : noEnergy(1) || noSilver(30) || ''));
  actions.push(npcActionMeta('coldShoulder', '冷落', 0, 0, power && powRel, !power ? '尚未当权' : !powRel ? '并非你的权力关系人' : ''));
  const alreadyDisciple = !!npc.flags?.playerDisciple;
  const isLord = !!npc.isRuler || !!npc.isEmperor;
  actions.push(npcActionMeta('recruit', '收徒 / 纳入麾下', 1, 0, !alreadyDisciple && !isLord, alreadyDisciple ? '已是弟子 / 下属' : isLord ? '一方之主，不拜他人门下' : noEnergy(1) || ''));
  const heirCand = getHeirCandidates(state).find((h) => h.id === npc.id);
  const isHeir = p.heirId === npc.id;
  actions.push(npcActionMeta('designateHeir', '立为继承人', 0, 0, !!heirCand && heirCand.eligible && !isHeir, isHeir ? '已是继承人' : !heirCand ? '不在可立之列' : !heirCand.eligible ? (heirCand.reason || '尚不可立') : ''));
  return actions;
}

/**
 * 人物互动：交谈/赠礼/约会/调情/结契/求子/分开/提拔/赏赐/冷落/收徒/立储。
 * 所有成年可攻略角色共享同一套好感与吃醋规则；未成年与直系血亲只可交谈/赠礼/收徒。
 */
export function interactNpc(state, npcId, actionId, options = {}) {
  if (!state || !state.v2 || !state.v2.started) return { ok: false, reason: '长卷尚未开启' };
  const npc = getNpc(state, npcId);
  if (!npc) return { ok: false, reason: '查无此人' };
  if (!npc.alive) return { ok: false, reason: '斯人已逝' };
  const actions = getNpcActions(state, npcId);
  const meta = actions.find((a) => a.id === actionId);
  if (!meta) return { ok: false, reason: '未知互动' };
  if (!meta.available) return { ok: false, reason: meta.reason || '此刻做不得' };
  const p = state.v2.player;
  ensureMet(state, npc);
  const res = makeResult();
  const pushed = [];
  const energyCost = Number(meta.cost) || 0;
  const silverCost = Number(meta.silverCost) || 0;
  if (energyCost) addDelta(res, 'energy', applyPlayerStat(state, 'energy', -energyCost));
  if (silverCost) addDelta(res, 'silver', applyPlayerStat(state, 'silver', -silverCost));

  const rel = (field, delta) => {
    if (!delta) return;
    if (field === 'affection') {
      const actual = changeAffection(state, npc, delta);
      addRelDelta(res, npc, 'affection', actual);
    } else {
      const before = Number(npc[field]) || 0;
      npc[field] = clamp(before + Number(delta), 0, 100);
      addRelDelta(res, npc, field, npc[field] - before);
    }
  };
  const jealousy = (intensity) => {
    const evs = triggerJealousy(state, npc.id, intensity);
    if (evs.length) pushed.push(...evs);
  };
  const spouseGossip = (label) => { try { handleNpcSpouseReaction(state, npc, label); } catch { /* ignore */ } };

  if (actionId === 'talk') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 1));
    if (npc.age >= 18) { rel('affection', 4); rel('trust', 2); } else rel('trust', 4);
    res.title = `交谈 · ${npc.name}`;
    res.text = rngPick(state, [
      `你与${npc.name}在檐下说了会儿话。${npc.age < 18 ? '孩子起初有些拘谨，后来话渐渐多了。' : '话不算多，却都不算敷衍。'}`,
      `你问起${npc.name}的近况，TA答了几句，又反过来问你的来处。`,
      `茶凉了半盏，你与${npc.name}从天气聊到旧事，谁也没急着走。`,
    ]);
  } else if (actionId === 'gift') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 2));
    if (npc.age >= 18) { rel('affection', 7); rel('trust', 3); } else rel('trust', 5);
    res.title = `赠礼 · ${npc.name}`;
    res.text = `你备了一份薄礼送到${npc.name}手上。${npc.age < 18 ? '孩子眼睛亮了一下，小声说了句谢谢。' : 'TA推辞了两句，终究还是收下了。'}`;
  } else if (actionId === 'date') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 4));
    rel('affection', 10); rel('trust', 2);
    jealousy(10);
    spouseGossip('夜会');
    res.title = `约会 · ${npc.name}`;
    res.text = rngPick(state, [
      `你与${npc.name}在州桥边走了走，看了一场杂耍，又分吃了一碗热汤面。`,
      `你约${npc.name}在听雨茶肆坐了半日，从茶经聊到江湖，话比想象中多。`,
      `你陪${npc.name}去逛了夜市，灯影里TA的侧脸比灯火还亮。`,
      `你与${npc.name}在河边坐到月上中天，谁也没提要走的事。`,
    ]);
    if (npc.relations.spouseIds?.length) res.text += ' 只是TA家中那位，怕是不会高兴。';
  } else if (actionId === 'flirt') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 2));
    rel('affection', 6);
    if (npc.age >= 18) rel('trust', 1);
    jealousy(7);
    res.title = `调情 · ${npc.name}`;
    res.text = rngPick(state, [
      `你凑近了些，低声说了句什么。${npc.name}耳根一热，别过脸去，却没躲开。`,
      `你替${npc.name}拂去肩上落花，指尖有意无意停了一瞬。TA抬眼看你，眼里有些东西变了。`,
      `你半真半假地夸了${npc.name}一句，TA嘴上说你油嘴滑舌，眼尾却弯了弯。`,
    ]);
  } else if (actionId === 'propose') {
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 6));
    const beforeAff = npc.affection || 0;
    p.partners = [...new Set([...p.partners, npc.id])];
    p.lovers = p.lovers.filter((id) => id !== npc.id);
    p.ambiguous = p.ambiguous.filter((id) => id !== npc.id);
    npc.flags.tongxin = true;
    npc.flags.tongxinMonth = state.v2.monthIndex;
    syncAffectionMilestones(state, npc);
    recordMilestone(state, npc, 'partner', '同心', { log: true, text: `你与${npc.name}结为同心侣，从此祸福同担。` });
    rel('affection', 6); rel('trust', 5); rel('security', 5);
    if (npc.possessiveness >= 70) rel('jealousy', 6);
    jealousy(14);
    spouseGossip('结契');
    res.title = `结为同心侣 · ${npc.name}`;
    res.text = `你与${npc.name}以同心契相许：不论男女，不论来处，从此祸福同担。TA的手在你掌心里微微发颤，却没有松开。`;
    if (p.partners.length > 1) res.text += ` 只是你身边已有旁人，这份名分，未必人人都服气。`;
    if (npc.relations.spouseIds?.length) res.text += ` 何况${npc.name}家中尚有明媒正娶的那一位。`;
    void beforeAff;
  } else if (actionId === 'askChild') {
    const sameSex = npc.gender === state.profile.gender;
    const carrier = state.profile.gender === 'female' ? 'player' : npc.gender === 'female' ? 'npc' : (rngChance(state, 0.5) ? 'player' : 'npc');
    const dueMonth = state.v2.monthIndex + 3;
    if (carrier === 'player' || (state.profile.gender === 'female' && npc.gender !== 'female')) {
      p.pregnant = { dueMonth, otherParentId: npc.id, tongxin: sameSex };
    } else if (carrier === 'npc' || npc.gender === 'female') {
      npc.pregnant = { dueMonth, otherParentId: PLAYER_ID, tongxin: sameSex };
    } else {
      p.pregnant = { dueMonth, otherParentId: npc.id, tongxin: sameSex };
    }
    if (sameSex) { npc.flags.tongxin = true; }
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', 5));
    rel('affection', 5); rel('trust', 3);
    const carrierName = p.pregnant ? state.name : npc.name;
    res.title = `求子 · 同心契`;
    res.text = `你与${npc.name}向药王谷求了一枚并蒂丹，以同心契结胎。${sameSex ? '同性结契本不为世俗所容，可你们偏要试一试。' : ''}药香里，${carrierName}的小腹将在三月后显出新的生机。`;
    addV2Log(state, 'family', '同心契 · 求子', `你与${npc.name}以并蒂丹结胎，${carrierName}有孕，约三月后生产。`);
  } else if (actionId === 'breakup') {
    const wasPartner = p.partners.includes(npc.id);
    p.partners = p.partners.filter((id) => id !== npc.id);
    p.lovers = p.lovers.filter((id) => id !== npc.id);
    p.ambiguous = p.ambiguous.filter((id) => id !== npc.id);
    if (npc.id !== p.flags?.formerPlayerId && !p.exPartnerIds.includes(npc.id)) p.exPartnerIds.push(npc.id);
    rel('affection', -4); rel('trust', -8); rel('jealousy', 8);
    addDelta(res, 'mood', applyPlayerStat(state, 'mood', -2));
    res.title = wasPartner ? `解契 · ${npc.name}` : `疏远 · ${npc.name}`;
    res.text = wasPartner
      ? `你把同心契解了。${npc.name}没有哭，也没有闹，只是把当年你送的那件东西轻轻放在了桌上。`
      : `你不动声色地疏远了${npc.name}。TA似有所觉，却什么也没问。`;
  } else if (actionId === 'promote') {
    const oldTitle = npc.rankTitle || npc.identity;
    const beforeLoyalty = npc.loyalty;
    if (npc.loyalty == null) npc.loyalty = 50;
    promoteNpc(state, npc);
    rel('loyalty', 8); rel('trust', 3);
    for (const n of state.v2.world.npcs) {
      if (!n.alive || n.id === npc.id || !isPowerRelation(state, n) || n.loyalty == null) continue;
      const before = n.loyalty;
      n.loyalty = clamp(before - 3, 0, 100);
      if (n.loyalty !== before) addRelDelta(res, n, 'loyalty', n.loyalty - before);
    }
    res.title = `提拔 · ${npc.name}`;
    res.text = `你破格提拔了${npc.name}。${oldTitle && npc.rankTitle && oldTitle !== npc.rankTitle ? `TA从${oldTitle}升任${npc.rankTitle}。` : 'TA的位份又重了几分。'}旁人看在眼里，有人替你高兴，也有人悄悄变了脸色。`;
    void beforeLoyalty;
    addV2Log(state, 'power', `提拔 · ${npc.name}`, res.text);
  } else if (actionId === 'reward') {
    if (npc.loyalty == null) npc.loyalty = 50;
    rel('loyalty', 7); rel('trust', 3);
    if (npc.age >= 18) rel('affection', 3);
    for (const n of state.v2.world.npcs) {
      if (!n.alive || n.id === npc.id || !isPowerRelation(state, n) || n.loyalty == null) continue;
      const before = n.loyalty;
      n.loyalty = clamp(before - 1, 0, 100);
      if (n.loyalty !== before) addRelDelta(res, n, 'loyalty', n.loyalty - before);
    }
    res.title = `赏赐 · ${npc.name}`;
    res.text = `你赏了${npc.name}三十两银子，又当众夸了几句。TA叩谢时，眼里有了些真心的热意。`;
    addV2Log(state, 'power', `赏赐 · ${npc.name}`, res.text);
  } else if (actionId === 'coldShoulder') {
    if (npc.loyalty == null) npc.loyalty = 50;
    rel('loyalty', -8); rel('trust', -4); rel('jealousy', 6);
    if (npc.age >= 18) rel('affection', -4);
    res.title = `冷落 · ${npc.name}`;
    res.text = `你当众驳了${npc.name}的面子，转头把旁人夸了一通。TA站在原地，脸上的笑慢慢淡了下去。`;
    addV2Log(state, 'power', `冷落 · ${npc.name}`, res.text);
  } else if (actionId === 'recruit') {
    npc.flags.playerDisciple = true;
    npc.flags.playerRetainer = !!(p.isRuler || p.isEmperor);
    npc.flags.recruitedMonth = state.v2.monthIndex;
    npc.flags.recruitedBy = 'player';
    if (npc.loyalty == null && (p.isRuler || p.isEmperor)) npc.loyalty = rngInt(state, 50, 66);
    rel('trust', 6);
    if (npc.age >= 18) rel('affection', 2);
    res.title = `收徒 / 纳入麾下 · ${npc.name}`;
    res.text = (p.isRuler || p.isEmperor)
      ? `你收了${npc.name}。从今日起，TA便是你的${p.isEmperor ? '门生 / 臣属' : '弟子 / 下属'}，你的话，TA得听。`
      : `你收了${npc.name}为徒。拜师礼很简单，一盏茶，一柄木剑，一句“往后跟着我”。`;
    addV2Log(state, 'family', `收徒 · ${npc.name}`, res.text);
  } else if (actionId === 'designateHeir') {
    const out = setHeirInternal(state, npc.id);
    if (!out.ok) return { ok: false, reason: out.reason || '立储未成' };
    res.title = `立为继承人 · ${npc.name}`;
    res.text = `你当众立${npc.name}为继承人。${npc.age < 18 ? 'TA还未成年，尚需历练；但名分已定，旁人再想争，也得掂量。' : '满座宾客神色各异，有人道贺，有人低头饮酒。'}`;
  }

  finalizeRelationDeltas(res);
  res.pendingEvents = pushed;
  res.actionId = actionId;
  res.ending = null;
  res.succession = null;
  addV2Log(state, 'action', res.title, res.text);
  touch(state);
  return res;
}

/* ---------- 多轮偶遇：一轮问话 + 一轮应对 ---------- */

const ENCOUNTER_TONES = [
  { id: 'warm', label: '温言问好', hint: '先递一句暖话' },
  { id: 'probe', label: '试探来意', hint: '看看TA到底想做什么' },
  { id: 'jest', label: '打趣两句', hint: '不端着，先逗个乐' },
];

const CORE_ENCOUNTER_LINES = {
  core_pei_zhaoye: {
    warm: '裴照野按着刀柄朝你点了点头，风尘仆仆的眉眼里难得松了一分：“来了？今日没起风，正好说说话。”',
    probe: '“你今日来，是碰巧，还是有事想问？”裴照野目光落在你脸上，像是早把你的来意看穿了一半。',
    jest: '“少将大人也逛夜市？”你话音刚落，裴照野的嘴角就动了一下：“我守的是关，不是摊子。”',
  },
  core_gu_qinglan: {
    warm: '顾青岚收剑入鞘，霜色的剑穗还在轻轻晃：“你来得正好。今日的剑，总差一点意思，你替我看看。”',
    probe: '“你一路跟到竹林，不只是为了看我练剑吧？”顾青岚语气平静，眼睛却已经先一步看过来。',
    jest: '“大师姐，你这剑再快些，山门前的竹子就要不够砍了。”顾青岚愣了一下，唇角极轻地弯了弯。',
  },
  core_shen_yanzhou: {
    warm: '沈砚舟把茶盏往你手边推了推，笑意不深不浅：“坐。今日不谈公事，只谈风月——你信么？”',
    probe: '“你盯着我看这么久，是想从我脸上看出什么？”沈砚舟慢条斯理地拢了拢袖口，反把问题抛了回来。',
    jest: '“沈御史今日没参人？”他抬了抬眉：“这才哪到哪。何况，参人不如参心。”',
  },
  core_su_wantang: {
    warm: '苏晚棠把药臼放下，随手递来一盏温热的药茶：“脸色不太好。先喝，苦是苦了点，比躺着强。”',
    probe: '“你是来抓药，还是来打听药的？”苏晚棠手上没停，眼风却轻轻扫过来，温柔里带着一点锋利。',
    jest: '“苏大夫，我这心病可有得治？”她头也不抬：“有。少熬夜，少招惹人，少吃瓜。”',
  },
  core_liu_jinghong: {
    warm: '柳惊鸿把折扇一合，笑着朝你拱手：“哟，稀客。今日这一段，我可正要拿你当主角呢。”',
    probe: '“你这一脸认真，是来听书的，还是来查我底稿的？”柳惊鸿笑着，眼神却比平时亮了一点。',
    jest: '“柳先生，你这嘴是租来的吗，一刻都停不得？”他摇扇大笑：“租来的倒好了，偏是胎里带的。”',
  },
  core_xiao_yunqi: {
    warm: '萧云绮把酒碗往桌上一放，朝你扬了扬下巴：“来得正好，陪我喝一碗。今天不想一个人喝。”',
    probe: '“你一直往我这边看，是路过，还是有事？”萧云绮擦刀的手没停，目光却已经牢牢落在你身上。',
    jest: '“萧捕头，你办案的时候也这么凶吗？”她挑眉：“不凶。只是对不老实的人，手会重一点。”',
  },
  core_song_zhiwei: {
    warm: '宋知微把手里的诗笺往身后藏了藏，耳根有点红：“你、你怎么找到这儿来了？……算了，来都来了。”',
    probe: '“你盯着我作什么？”宋知微把诗笺折好，故作镇定地抬起下巴，“我可不是在等人。”',
    jest: '“京城第一才女，原来也会躲在这儿吃糖葫芦？”她瞪了你一眼，紧接着自己先笑出了声。',
  },
};

const GENERIC_ENCOUNTER_LINES = {
  warm: [
    '对方怔了一下，随即笑意慢慢爬上眼角：“今日这趟门，倒没白出。”',
    '“难得有人肯停下来听我说两句话。”对方把手里的事暂且放下，认真看向你。',
    '对方朝你微微颔首，语气不自觉放软了些：“这地方风大，你衣裳穿得单薄。”',
  ],
  probe: [
    '对方眯了眯眼，像是在掂量你这句话里有几分真心：“你问得倒直接。”',
    '“想知道我为什么在这儿？”对方轻轻笑了一声，“先说说，你为什么在这儿。”',
    '对方没有立刻回答，只把手里的小物件转了半圈，反问：“你猜？”',
  ],
  jest: [
    '对方没忍住笑出声来：“你这张嘴，倒比这地方的茶还烫。”',
    '“你倒会挑人打趣。”对方嘴上嫌弃，眼里却添了点兴味。',
    '对方被你逗得摇了摇头，原本端着的神色松了下来。',
  ],
};

function encounterFollowupOptions(npc, toneId) {
  const minor = (Number(npc.age) || 0) < 18;
  const invite = minor ? null : { id: 'invite', label: '邀TA同坐片刻', hint: '把这一面延长一些' };
  if (toneId === 'warm') {
    return [
      { id: 'listen', label: '安静听TA说下去', hint: '有些话，只需要一个听的人' },
      { id: 'share', label: '也说点自己的事', hint: '把话头接过来，别让TA一个人撑场' },
      invite || { id: 'chat', label: '陪TA说会儿话', hint: '不急着走' },
    ];
  }
  if (toneId === 'probe') {
    return [
      { id: 'ask', label: '把话问透', hint: '既然开了口，就问到底' },
      { id: 'backoff', label: '点到为止', hint: '给彼此留一点余地' },
      { id: 'joke', label: '笑着揭过', hint: '把试探化成一句玩笑' },
    ];
  }
  return [
    { id: 'laugh', label: '顺着接梗', hint: '难得投机，再多说两句' },
    { id: 'banter', label: '再斗两句嘴', hint: '看看谁先绷不住' },
    invite || { id: 'chat', label: '陪TA说会儿话', hint: '不急着走' },
  ];
}

function encounterFlagMonth(state, npc, key) {
  if (!npc.flags) npc.flags = {};
  const same = npc.flags[key] === state.v2.monthIndex;
  npc.flags[key] = state.v2.monthIndex;
  return same;
}

/** 偶遇第一轮：选一种问话方式，听TA如何接。 */
export function encounterTalk(state, npcId, toneId) {
  if (!state || !state.v2 || !state.v2.started) return { ok: false, reason: '长卷尚未开启' };
  const npc = getNpc(state, npcId);
  if (!npc) return { ok: false, reason: '查无此人' };
  if (!npc.alive) return { ok: false, reason: '斯人已逝' };
  const tone = ENCOUNTER_TONES.find((x) => x.id === toneId);
  if (!tone) return { ok: false, reason: '不知如何开口' };
  const p = state.v2.player;
  if (!p.flags) p.flags = {};
  if (!p.flags.metNpcs) p.flags.metNpcs = {};
  p.flags.metNpcs[npc.id] = 1;
  ensureMet(state, npc);

  const firstTone = !encounterFlagMonth(state, npc, 'encounterToneMonth');
  const minor = (Number(npc.age) || 0) < 18;
  let effects = {};
  if (firstTone) {
    if (toneId === 'warm') effects = { trust: { [npc.id]: 2 }, affection: { [npc.id]: 1 }, mood: 1 };
    else if (toneId === 'probe') effects = { trust: { [npc.id]: 1 }, mood: 1 };
    else effects = { trust: { [npc.id]: 1 }, affection: { [npc.id]: 1 }, mood: 2 };
  }
  const bundle = applyEffectBundle(state, effects);
  const res = makeResult(`偶遇 · ${npc.name}`, '');
  res.deltas = bundle.deltas;
  res.relationDeltas = bundle.relationDeltas;
  res.tone = toneId;
  res.npcId = npc.id;
  res.npcName = npc.name;
  res.firstTone = firstTone;
  res.minor = minor;
  const coreLine = CORE_ENCOUNTER_LINES[npc.id]?.[toneId];
  const role = npc.identity || npc.job || '过往之人';
  let line;
  if (coreLine) line = coreLine;
  else if (minor) {
    const childLines = toneId === 'warm'
      ? [`孩子抬头看了你一会儿，小声问：“你是来找我玩的吗？”`, `${npc.name}把手里的东西往身后藏了藏，有点不好意思地朝你笑了笑。`]
      : toneId === 'probe'
        ? [`${npc.name}歪着头打量你：“你先说你是好人还是坏人。”`, `“我娘说，不能随便跟生人走。”${npc.name}一本正经地看着你。`]
        : [`${npc.name}被你逗得咯咯笑，方才那点拘谨一下子没了。`, `“你好有意思。”${npc.name}眼睛亮亮地看着你。`];
    line = rngPick(state, childLines);
  } else {
    line = rngPick(state, GENERIC_ENCOUNTER_LINES[toneId]);
  }
  res.text = line;
  res.followups = encounterFollowupOptions(npc, toneId);
  res.route = (() => { try { return typeof getNpcRoute === 'function' ? getNpcRoute(state, npc.id) : null; } catch { return null; } })();
  touch(state);
  return res;
}

const FOLLOWUP_EFFECTS = {
  listen: { trust: 3, affection: 2, mood: 1 },
  share: { trust: 2, affection: 2, mood: 1 },
  invite: { trust: 1, affection: 3, mood: 2 },
  ask: { trust: 2, affection: 1, mood: 1 },
  backoff: { trust: 1, mood: 1 },
  joke: { trust: 2, affection: 1, mood: 2 },
  laugh: { affection: 2, trust: 1, mood: 2 },
  banter: { affection: 3, trust: 2, mood: 2 },
  chat: { trust: 3, mood: 1 },
};

/** 偶遇第二轮：选一种应对方式收束这段相遇；同时记录本轮效果、已遇与个人线入口。 */
export function encounterFollowup(state, npcId, toneId, followupId) {
  if (!state || !state.v2 || !state.v2.started) return { ok: false, reason: '长卷尚未开启' };
  const npc = getNpc(state, npcId);
  if (!npc) return { ok: false, reason: '查无此人' };
  if (!npc.alive) return { ok: false, reason: '斯人已逝' };
  const tone = ENCOUNTER_TONES.find((x) => x.id === toneId);
  if (!tone) return { ok: false, reason: '不知如何开口' };
  const allowed = encounterFollowupOptions(npc, toneId);
  const followup = allowed.find((x) => x.id === followupId);
  if (!followup) return { ok: false, reason: '此刻不知如何应对' };
  const p = state.v2.player;
  if (!p.flags) p.flags = {};
  if (!p.flags.metNpcs) p.flags.metNpcs = {};
  p.flags.metNpcs[npc.id] = 1;
  ensureMet(state, npc);

  const firstFollowup = !encounterFlagMonth(state, npc, 'encounterFollowupMonth');
  const fx = FOLLOWUP_EFFECTS[followupId] || {};
  const effects = firstFollowup && fx ? {
    ...(fx.mood ? { mood: fx.mood } : {}),
    ...(fx.trust ? { trust: { [npc.id]: fx.trust } } : {}),
    ...(fx.affection ? { affection: { [npc.id]: fx.affection } } : {}),
  } : {};
  const bundle = applyEffectBundle(state, effects);
  const res = makeResult(`偶遇 · ${npc.name}`, '');
  res.deltas = bundle.deltas;
  res.relationDeltas = bundle.relationDeltas;
  res.tone = toneId;
  res.followup = followupId;
  res.npcId = npc.id;
  res.npcName = npc.name;
  res.firstFollowup = firstFollowup;
  res.minor = (Number(npc.age) || 0) < 18;
  // 用确定性 RNG 选一句结果文案
  res.text = (() => {
    const minor = res.minor;
    const name = npc.name;
    const common = {
      listen: `你安静听${name}把话说完，没有打断。${name}说到后来，声音慢下来，像是把什么压了很久的东西轻轻放下了。`,
      share: `你也说了些自己的事，没怎么修饰。${name}听得很认真，末了轻轻点头：“原来你也走过这样的路。”`,
      invite: `“前面有家茶摊，坐一会儿？”你问。${name}看了看天色，把手里的事收了：“就一会儿。你请。”`,
      ask: `你把话往前推了一步，${name}沉默片刻，终于不再绕弯子：“你想知道的，我告诉你。但只告诉你。”`,
      backoff: `你没有再追问。${name}看了你一眼，像是松了口气，又像是有那么一点说不清的失落：“你倒比旁人识趣。”`,
      joke: `你笑着把话岔开，${name}也配合地接了句玩笑。方才那点试探，就这么轻飘飘揭了过去，但彼此都明白，话已经递到了。`,
      laugh: `你顺着${name}的话接下去，两人越说越投机。${name}笑到一半忽然停下来，认真道：“今日这几句，我记下了。”`,
      banter: `你和${name}你一句我一句，谁也不肯让谁。到最后${name}先绷不住笑了：“罢了罢了，再斗下去，天都要亮了。”`,
      chat: `你陪${name}说了一会儿话，没聊什么要紧的，却难得地松快。${name}临走时说：“下回见面，别再这么生分。”`,
    };
    const child = {
      listen: `你蹲下来听${name}把话说完。TA讲得很认真，连路边一只蚂蚁都不肯漏掉。`,
      share: `你也讲了点自己的事。${name}听得眼睛发亮，追问：“后来呢？后来呢？”`,
      chat: `你陪${name}在路边坐了一会儿，看人来人往。TA时不时指给你看些你早没留意的小玩意。`,
      laugh: `${name}笑得前仰后合，好半天才停下来，一本正经地说：“你是我今天遇到的最好玩的大人。”`,
      banter: `你和${name}你一句我一句地斗嘴，最后是TA先笑场，摆手认输。`,
      ask: `你把话问得直接了些。${name}歪着头想了想，认真地答了，倒比许多大人坦率。`,
      backoff: `你没有再追问。${name}悄悄松了口气，又主动凑近了一点。`,
      joke: `你笑着把话岔开，${name}也跟着笑起来，方才那点紧张像被风吹散了。`,
    };
    const lines = minor ? (child[followupId] ? [child[followupId]] : []) : (common[followupId] ? [common[followupId]] : []);
    return lines[0] || `你与${name}又说了几句，气氛比方才亲近了些。`;
  })();
  res.route = (() => { try { return typeof getNpcRoute === 'function' ? getNpcRoute(state, npc.id) : null; } catch { return null; } })();
  const log = `偶遇${npc.name}：${res.text}`;
  addV2Log(state, 'social', `偶遇 · ${npc.name}`, log);
  touch(state);
  return res;
}

export function getEncounterTones() {
  return ENCOUNTER_TONES.map((x) => ({ ...x }));
}

/* ---------- 核心角色个人线（7 人 × 4 幕；内容见 ./routes.js） ---------- */

function routeStateOf(npc) {
  const r = (npc && npc.flags && npc.flags.route) || {};
  return {
    completed: Array.isArray(r.completed) ? r.completed.filter((x) => typeof x === 'string') : [],
    choices: (r.choices && typeof r.choices === 'object') ? r.choices : {},
    ending: r.ending || null,
    endingLabel: r.endingLabel || '',
    doneMonth: r.doneMonth ?? null,
  };
}

function routeDefForNpc(npcId) {
  return PERSONAL_ROUTES.find((x) => x && x.npcId === npcId) || null;
}

/** 人物是否有个人线 + 进度/下一幕/解锁情况（人物小传、偶遇提示用）。 */
export function getNpcRoute(state, npcId) {
  if (!state || !state.v2 || !Array.isArray(PERSONAL_ROUTES)) return null;
  const npc = getNpc(state, npcId);
  if (!npc) return null;
  const def = routeDefForNpc(npcId);
  if (!def) return null;
  const rs = routeStateOf(npc);
  const chaptersDef = Array.isArray(def.chapters) ? def.chapters : [];
  const total = chaptersDef.length;
  const nextIndex = chaptersDef.findIndex((c) => c && !rs.completed.includes(c.id));
  const done = !!rs.done || nextIndex < 0 || (total > 0 && rs.completed.length >= total);
  const nextChapter = nextIndex >= 0 ? chaptersDef[nextIndex] : null;
  const alive = npc.alive !== false;
  let canStart = false;
  let reason = '';
  if (done) reason = '个人线已完';
  else if (!alive) reason = '斯人已逝';
  else if (!playerIsAdult(state)) reason = '你尚未成年';
  else if ((Number(npc.age) || 0) < 18) reason = '对方尚未成年';
  else if (isCloseKin(state, npc)) reason = '直系血亲，不可攻略';
  else {
    const need = Number(nextChapter?.require?.affection) || 0;
    if ((Number(npc.affection) || 0) < need) reason = `需好感 ≥ ${need}（当前 ${Math.round(Number(npc.affection) || 0)}）`;
    else canStart = true;
  }
  const chapters = chaptersDef.map((c, i) => {
    const doneCh = rs.completed.includes(c.id);
    const current = !done && i === nextIndex;
    return {
      id: c.id,
      title: c.title || `第${i + 1}幕`,
      requireAffection: Number(c.require?.affection) || 0,
      done: doneCh,
      current,
      choiceId: rs.choices?.[c.id]?.choiceId || null,
    };
  });
  const nextNeed = Number(nextChapter?.require?.affection) || 0;
  return {
    id: def.id,
    npcId,
    npcName: npc.name,
    name: def.name || '个人线',
    tagline: def.tagline || '',
    endingLabel: rs.endingLabel || def.endingLabel || '共历风雨',
    total,
    chapters,
    completedCount: Math.min(total, rs.completed.length),
    nextIndex,
    nextTitle: nextChapter ? (nextChapter.title || '') : '',
    nextRequirement: nextChapter ? nextNeed : null,
    requirementText: nextChapter ? `需好感 ≥ ${nextNeed}` : '',
    canStart,
    reason,
    done,
    ending: rs.ending,
    doneMonth: rs.doneMonth,
    choices: rs.choices,
  };
}

/** 开启下一幕：返回章节正文与选择（不写入状态，选择由 resolveNpcRoute 落笔）。 */
export function startNpcRoute(state, npcId) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  const npc = getNpc(state, npcId);
  if (!npc) return { ok: false, reason: '查无此人' };
  const info = getNpcRoute(state, npcId);
  if (!info) return { ok: false, reason: '此人没有手写个人线' };
  if (!info.canStart) return { ok: false, reason: info.reason || '眼下尚未到时机' };
  const def = routeDefForNpc(npcId);
  const chapter = def.chapters[info.nextIndex];
  if (!chapter) return { ok: false, reason: '个人线已完' };
  return {
    ok: true,
    title: `${info.name} · ${chapter.title || ''}`,
    npcId,
    npcName: npc.name,
    route: info,
    chapterIndex: info.nextIndex,
    chapter: {
      id: chapter.id,
      title: chapter.title || '',
      text: chapter.text || '',
      require: { ...(chapter.require || {}) },
    },
    choices: (chapter.choices || []).map((c, i) => ({
      index: i, id: c.id || `c${i}`, label: c.label || `选择 ${i + 1}`, hint: c.hint || '',
    })),
    total: info.total,
  };
}

/** 落笔一幕：应用选择效果、记录进度/选择/终章印记与情分里程碑。 */
export function resolveNpcRoute(state, npcId, chapterIndex, choiceIndex) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  const npc = getNpc(state, npcId);
  if (!npc) return { ok: false, reason: '查无此人' };
  if (!npc.alive) return { ok: false, reason: '斯人已逝' };
  const def = routeDefForNpc(npcId);
  if (!def) return { ok: false, reason: '此人没有手写个人线' };
  const info = getNpcRoute(state, npcId);
  if (!info) return { ok: false, reason: '此人没有手写个人线' };
  if (info.done) return { ok: false, reason: '这条个人线已经走完' };
  if (!Number.isInteger(chapterIndex) || chapterIndex !== info.nextIndex) {
    return { ok: false, reason: '这一幕尚未轮到，或已经落笔' };
  }
  if (!info.canStart) return { ok: false, reason: info.reason || '眼下尚未到时机' };
  const chapter = def.chapters[chapterIndex];
  if (!chapter) return { ok: false, reason: '这一幕不存在' };
  const choices = Array.isArray(chapter.choices) ? chapter.choices : [];
  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= choices.length) {
    return { ok: false, reason: '请选择一个应对方式' };
  }
  const choice = choices[choiceIndex];
  const bundle = applyChoiceEffects(state, choice);
  const p = state.v2.player;
  ensureMet(state, npc);

  if (!npc.flags) npc.flags = {};
  if (!npc.flags.route) npc.flags.route = {};
  const rs = npc.flags.route;
  if (!Array.isArray(rs.completed)) rs.completed = [];
  if (!rs.choices || typeof rs.choices !== 'object') rs.choices = {};
  if (!rs.completed.includes(chapter.id)) rs.completed.push(chapter.id);
  rs.choices[chapter.id] = {
    choiceId: choice.id || `c${choiceIndex}`,
    label: choice.label || '',
    monthIndex: state.v2.monthIndex,
    monthLabel: monthLabelOf(state),
  };
  const isLast = chapterIndex >= def.chapters.length - 1 || rs.completed.length >= def.chapters.length;
  let finalLabel = '';
  if (isLast) {
    rs.done = true;
    rs.ending = choice.id || `c${choiceIndex}`;
    rs.endingLabel = def.endingLabel || '共历风雨';
    rs.doneMonth = state.v2.monthIndex;
    finalLabel = rs.endingLabel;
    npc.flags.routeDone = true;
    ensureMet(state, npc);
    recordMilestone(state, npc, 'soulbond', finalLabel, {
      log: true,
      text: `你与${npc.name}的故事，落笔为「${finalLabel}」。`,
    });
    if (!p.flags.routeBonds || typeof p.flags.routeBonds !== 'object') p.flags.routeBonds = {};
    p.flags.routeBonds[npc.id] = {
      routeId: def.id,
      routeName: def.name || '个人线',
      ending: rs.ending,
      endingLabel: finalLabel,
      monthIndex: state.v2.monthIndex,
      monthLabel: monthLabelOf(state),
    };
  }

  const routeInfo = getNpcRoute(state, npcId);
  const res = makeResult(`个人线 · ${def.name || '个人线'} · ${chapter.title || ''}`, '');
  res.text = choice.outcome || choice.followupText || bundle.text || '';
  res.deltas = bundle.deltas;
  res.relationDeltas = bundle.relationDeltas;
  res.ending = bundle.ending || null;
  res.succession = bundle.succession || null;
  res.pendingEvents = [];
  res.npcId = npc.id;
  res.npcName = npc.name;
  res.chapterIndex = chapterIndex;
  res.chapterTitle = chapter.title || '';
  res.choiceId = choice.id || `c${choiceIndex}`;
  res.completed = isLast;
  res.endingLabel = finalLabel || null;
  res.route = routeInfo;
  res.routeProgress = routeInfo ? `${routeInfo.completedCount}/${routeInfo.total}` : '';
  addV2Log(state, 'romance', res.title, res.text);
  touch(state);
  return res;
}

/* ---------- 势力 / 称帝 / 立储 / 退位 ---------- */

export function joinFaction(state, factionId) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  if (state.v2.player.flags?.dead) return { ok: false, reason: '斯人已逝' };
  const p = state.v2.player;
  const f = state.v2.world.factions.find((x) => x.id === factionId);
  if (!f) return { ok: false, reason: '查无此势力' };
  if (p.isEmperor || p.isRuler) return { ok: false, reason: '你已执掌权位，不必再投他人门下' };
  if (p.factionId === f.id) return { ok: false, reason: '你已在此势力中' };
  if (p.factionId) return { ok: false, reason: '你已入其他势力；长卷暂不支持改换门庭' };
  const req = meetsReq(state, f.joinReq || {});
  if (!req.ok) return { ok: false, reason: `尚不合入门条件：${req.reason}` };
  p.factionId = f.id;
  p.factionName = f.name;
  p.rank = 0;
  p.rankTitle = (f.ladder && f.ladder[0]) || f.memberTitle || '门人';
  addV2Log(state, 'power', `加入${f.name}`, `你入了${f.name}，从一名${p.rankTitle}做起。`);
  touch(state);
  return { ok: true, title: `加入 · ${f.name}`, text: `你递了名帖，入了${f.name}。从${p.rankTitle}做起，往后的路，要看你自己走。`, deltas: {} };
}

export function seekLeadership(state, factionId) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  const p = state.v2.player;
  if (p.flags?.dead) return { ok: false, reason: '斯人已逝' };
  const f = state.v2.world.factions.find((x) => x.id === factionId);
  if (!f) return { ok: false, reason: '查无此势力' };
  if (p.isEmperor) return { ok: false, reason: '你已登大宝，无需接掌门户' };
  if (p.factionId !== f.id) return { ok: false, reason: '需先加入此势力' };
  if (f.leaderId === PLAYER_ID) return { ok: false, reason: '你已执掌此门户' };
  if (p.isRuler && p.factionId !== f.id) return { ok: false, reason: '你已执掌其他势力，分身乏术' };
  const req = meetsReq(state, f.seekReq || {});
  if (!req.ok) return { ok: false, reason: `尚不足以服众：${req.reason}` };
  const oldLeader = getNpc(state, f.leaderId);
  if (oldLeader && oldLeader.alive && oldLeader.id !== PLAYER_ID) {
    if (oldLeader.isEmperor) {
      // 朝堂：景和帝仍在位，你为权臣
    } else {
      oldLeader.isRuler = false;
      oldLeader.isEmperor = false;
      oldLeader.flags.formerLeader = true;
      oldLeader.positionTitle = `前任${f.rulerTitle}`;
      oldLeader.flags.formerLeaderOf = f.id;
    }
  }
  p.isRuler = true;
  p.rulerTitle = f.rulerTitle;
  p.emperorTitle = null;
  p.isEmperor = false;
  p.factionId = f.id;
  p.factionName = f.name;
  p.rank = (f.ladder?.length || 5) - 1;
  p.rankTitle = f.rulerTitle;
  f.leaderId = PLAYER_ID;
  f.formerLeaderId = oldLeader ? oldLeader.id : null;
  ensureLoyaltiesForRule(state);
  if (oldLeader && oldLeader.alive && oldLeader.loyalty != null) oldLeader.loyalty = clamp(oldLeader.loyalty - 8, 0, 100);
  addV2Log(state, 'power', `接掌${f.name}`, `${state.name}接掌${f.name}，成为新任${f.rulerTitle}。`);
  try {
    if (!state.v2.world.gossip.some((g) => g.title && g.title.includes('新主执掌'))) {
      makeGossip(state, {
        title: `新主执掌${f.name}，旧人惴惴`,
        text: `${state.name}接掌${f.name}的消息传开，有人连夜登门道贺，也有人悄悄烧了旧信。`,
        category: '江湖', truth: 'true', heat: 66, aboutIds: [], aboutPlayer: true,
        resultText: '确有其事。新主上位，旧人各有打算。', source: 'event',
      });
      p.flags.gossipAddedThisMonth = (Number(p.flags.gossipAddedThisMonth) || 0) + 1;
    }
  } catch { /* ignore */ }
  touch(state);
  return { ok: true, title: `接掌 · ${f.name}`, text: `你接过${f.name}的印信，从此便是${f.rulerTitle}。旧主退居一旁，堂下众人神色各异——有人服，有人不服。`, deltas: {} };
}

export function ascendThrone(state, pathId) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  const p = state.v2.player;
  if (p.flags?.dead) return { ok: false, reason: '斯人已逝' };
  if (p.isEmperor) return { ok: false, reason: '你已登大宝' };
  const info = ascendPathInfo(state);
  const chosen = pathId ? info.paths.find((x) => x.id === pathId) : info.paths.find((x) => x.ok);
  if (!info.ok || !chosen || !chosen.ok) return { ok: false, reason: (chosen && chosen.reason) || info.reason || '时机未至' };
  const world = state.v2.world;
  const oldEmperor = world.emperorId && world.emperorId !== PLAYER_ID ? getNpc(state, world.emperorId) : null;
  const oldFaction = p.factionId;
  const wasRuler = !!p.isRuler;
  if (oldEmperor && oldEmperor.alive) {
    const title = chosen.id === 'qiyi' ? '废帝' : '太上皇';
    oldEmperor.isEmperor = false;
    oldEmperor.isRuler = false;
    oldEmperor.positionTitle = title;
    oldEmperor.rankTitle = title;
    oldEmperor.flags.formerEmperor = true;
    oldEmperor.flags.deposedByPlayer = true;
    oldEmperor.outfitKey = 'royal';
    oldEmperor.influence = clamp((oldEmperor.influence || 0) - 25, 0, 100);
    world.emperorHistory.push({ monthIndex: state.v2.monthIndex, emperorId: oldEmperor.id, name: oldEmperor.name, title, how: chosen.id === 'qiyi' ? '举义被废' : '受禅退位' });
    addV2Log(state, 'power', `旧帝${title}`, `${oldEmperor.name}${chosen.id === 'qiyi' ? '在乱军入城后被废为废帝' : '下诏禅位，退居太上皇'}。`);
  }
  const emperorTitle = state.profile.gender === 'female' ? '女帝' : '男帝';
  p.isEmperor = true;
  p.isRuler = true;
  p.emperorTitle = emperorTitle;
  p.rulerTitle = emperorTitle;
  p.factionId = 'faction_chaotang';
  p.factionName = '朝堂';
  p.rank = (FACTION_MAP.faction_chaotang?.ladder?.length || 5) - 1;
  p.rankTitle = emperorTitle;
  p.flags.ascendedPath = chosen.id;
  p.flags.ascendedMonth = state.v2.monthIndex;
  world.emperorId = PLAYER_ID;
  const cf = world.factions.find((f) => f.id === 'faction_chaotang');
  if (cf) { cf.formerLeaderId = cf.leaderId; cf.leaderId = PLAYER_ID; }
  world.emperorHistory.push({ monthIndex: state.v2.monthIndex, emperorId: PLAYER_ID, name: state.name, title: emperorTitle, how: chosen.name });
  ensureLoyaltiesForRule(state);
  if (wasRuler && oldFaction && oldFaction !== 'faction_chaotang') {
    const of = world.factions.find((f) => f.id === oldFaction);
    if (of && of.leaderId === PLAYER_ID) { of.leaderId = null; of.formerLeaderId = PLAYER_ID; }
  }
  fixVacantLeaders(state);
  addV2Log(state, 'power', `登基 · ${emperorTitle}`, `${state.name}${chosen.id === 'qiyi' ? '举义登基' : chosen.id === 'zongshi' ? '以宗室入主大内' : '受禅登基'}，成为${emperorTitle}。天下臣民，自此皆有忠诚。`);
  try {
    makeGossip(state, {
      title: `新帝登基，${emperorTitle}临朝`,
      text: `${state.name}登临大宝，改元未定，百官皆在揣度新朝风向。茶楼里说书的已经编了三段新词。`,
      category: '宫廷', truth: 'true', heat: 86, aboutIds: [], aboutPlayer: true,
      resultText: '确有其事。新朝初立，人心未定。', source: 'event',
    });
    p.flags.gossipAddedThisMonth = (Number(p.flags.gossipAddedThisMonth) || 0) + 1;
  } catch { /* ignore */ }
  touch(state);
  return { ok: true, title: `登基 · ${emperorTitle}`, text: `钟鼓齐鸣，百官俯首。你一步步走上丹墀，在龙椅上坐下。从这一刻起，天下臣民皆入你的忠诚名册——包括那些心里并不服你的人。`, deltas: {} };
}

export function designateHeir(state, npcId) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  const out = setHeirInternal(state, npcId);
  if (!out.ok) return out;
  touch(state);
  return { ok: true, title: `立储 · ${out.npc.name}`, text: `你当众立${out.npc.name}为继承人。名分既定，外人再想争，也得掂量掂量。`, deltas: {} };
}

export function abdicate(state) {
  if (!state?.v2?.started) return { ok: false, reason: '长卷尚未开启' };
  const p = state.v2.player;
  if (p.flags?.dead) return { ok: false, reason: '斯人已逝' };
  const cands = getHeirCandidates(state).filter((h) => h.eligible && h.alive);
  const chosen = p.heirId ? cands.find((h) => h.id === p.heirId) : null;
  if (chosen) {
    const succession = applySuccession(state, chosen.id, 'abdicate');
    if (succession) {
      touch(state);
      return { ok: true, title: '退位 · 传位', text: succession.text, succession, ending: null, deltas: {} };
    }
  }
  const out = handlePlayerEnding(state, 'abdicate');
  touch(state);
  return { ok: true, title: '退位', text: out.ending ? `你退了位。${out.ending.text || ''}` : '你退了位。', ending: out.ending || null, succession: out.succession || null, deltas: {} };
}

/* ---------- 产业置办 ---------- */

/** 置办一处产业：一次性付清，按月产生收益；每处限购一次。 */
export function buyProperty(state, propertyId) {
  if (!state || !state.v2 || !state.v2.started) return { ok: false, reason: '长卷尚未开启' };
  const p = state.v2.player;
  if (p.flags?.dead) return { ok: false, reason: '斯人已逝' };
  const def = PROPERTY_MAP[propertyId];
  if (!def) return { ok: false, reason: '查无此产业' };
  if (!Array.isArray(p.properties)) p.properties = [];
  if (p.properties.includes(def.id)) return { ok: false, reason: '这处产业已是你的' };
  const silver = Number(state.silver) || 0;
  if (silver < def.price) return { ok: false, reason: `银两不足（需 ${def.price} 两）` };
  const before = state.silver;
  state.silver = silver - def.price;
  p.properties.push(def.id);
  const res = makeResult(`置产 · ${def.name}`, `你盘下了${def.name}。从今往后，每月可添 ${def.income} 两进项。`);
  addDelta(res, 'silver', state.silver - before);
  res.propertyId = def.id;
  res.propertyIncome = propertyIncomeOf(state);
  addV2Log(state, 'economy', `置产 · ${def.name}`, `你以 ${def.price} 两盘下${def.name}，每月可添 ${def.income} 两收益。`);
  touch(state);
  return res;
}

/* ---------- 家业总览 ---------- */

export function getPowerOverview(state) {
  if (!state || !state.v2) return { player: {}, factions: [], canAscend: { ok: false, reason: '', paths: [] }, heirs: [], canAbdicate: false, abdicateReason: '', endings: [], properties: [], propertyIncome: 0, monthlyExpense: 0 };
  const p = state.v2.player;
  const world = state.v2.world;
  const rule = p.isEmperor ? 'emperor' : p.isRuler ? 'power' : 'none';
  const avg = averageLoyalty(state);
  const dangerous = [];
  if (rule !== 'none') {
    for (const n of world.npcs) {
      if (!n.alive || n.flags?.isPlayerAvatar || n.loyalty == null) continue;
      if (rule === 'power' && !isPowerRelation(state, n)) continue;
      if (n.loyalty < 40) dangerous.push({ id: n.id, name: n.name, loyalty: n.loyalty, influence: n.influence || 0 });
    }
    dangerous.sort((a, b) => b.influence - a.influence);
  }
  const heir = p.heirId ? getNpc(state, p.heirId) : null;
  const regent = p.regentId ? getNpc(state, p.regentId) : null;
  const player = {
    factionId: p.factionId || null,
    factionName: p.factionId ? factionNameOf(p.factionId) : '',
    rank: p.rank || 0,
    rankTitle: p.rankTitle || '',
    isRuler: !!p.isRuler,
    rulerTitle: p.rulerTitle || null,
    isEmperor: !!p.isEmperor,
    emperorTitle: p.emperorTitle || null,
    influence: Number(p.influence) || 0,
    leadership: Number(p.leadership) || 0,
    generation: p.generation || 1,
    heirId: p.heirId || null,
    heirName: heir ? heir.name : '',
    isRegent: !!p.isRegent,
    regentId: p.regentId || null,
    regentName: regent ? regent.name : '',
    loyaltyRule: rule,
    loyaltyAverage: avg,
    dangerous: dangerous.slice(0, 6),
    canAbdicate: true,
    abdicateReason: '',
  };

  const careerFaction = p.factionId ? world.factions.find((f) => f.id === p.factionId) : null;
  let career = null;
  if (careerFaction && !p.isRuler && !p.isEmperor) {
    const rank = Number(p.rank) || 0;
    const next = FACTION_RANK_REQS.find((r) => r.rank === rank + 1) || null;
    const reqs = next ? [
      { key: 'influence', label: '影响力', have: Number(p.influence) || 0, need: next.influence },
      { key: 'leadership', label: '领导力', have: Number(p.leadership) || 0, need: next.leadership },
    ].map((r) => ({ ...r, ok: r.have >= r.need })) : [];
    const seek = meetsReq(state, careerFaction.seekReq || {});
    career = {
      factionId: careerFaction.id,
      factionName: careerFaction.name,
      rank,
      rankTitle: p.rankTitle || careerFaction.memberTitle || '',
      nextRank: next ? next.rank : null,
      nextRankTitle: next ? (careerFaction.ladder?.[next.rank] || '') : '',
      reqs,
      allMet: reqs.length > 0 && reqs.every((r) => r.ok),
      canSeek: seek.ok,
      seekReason: seek.ok ? '' : seek.reason,
      isMaxRank: !next,
    };
  }
  const ownedProperties = new Set(p.properties || []);
  const silverNow = Number(state.silver) || 0;
  const properties = PROPERTIES.map((def) => {
    const owned = ownedProperties.has(def.id);
    return {
      id: def.id, name: def.name, seal: def.seal, price: def.price, income: def.income, desc: def.desc,
      owned, canBuy: !owned && silverNow >= def.price,
      reason: owned ? '已购置' : silverNow < def.price ? `银两不足（需 ${def.price}）` : '',
    };
  });
  player.career = career;

  const factions = (world.factions || []).map((f) => {
    const leader = f.leaderId === PLAYER_ID ? null : getNpc(state, f.leaderId);
    const leaderName = f.leaderId === PLAYER_ID ? state.name : (leader ? leader.name : '');
    const isMember = p.factionId === f.id;
    const joinReq = meetsReq(state, f.joinReq || {});
    const seekReq = meetsReq(state, f.seekReq || {});
    let canJoin = true; let canJoinReason = '';
    if (p.isEmperor || p.isRuler) { canJoin = false; canJoinReason = '你已执掌权位'; }
    else if (p.factionId === f.id) { canJoin = false; canJoinReason = '已入此势力'; }
    else if (p.factionId) { canJoin = false; canJoinReason = '已入其他势力'; }
    else if (!joinReq.ok) { canJoin = false; canJoinReason = joinReq.reason; }
    let canSeek = true; let canSeekReason = '';
    if (p.isEmperor) { canSeek = false; canSeekReason = '已登大宝'; }
    else if (f.leaderId === PLAYER_ID) { canSeek = false; canSeekReason = '你已执掌此门户'; }
    else if (!isMember) { canSeek = false; canSeekReason = '需先加入此势力'; }
    else if (p.isRuler && p.factionId !== f.id) { canSeek = false; canSeekReason = '已执掌其他势力'; }
    else if (!seekReq.ok) { canSeek = false; canSeekReason = seekReq.reason; }
    return {
      id: f.id, name: f.name, type: f.typeName || f.type, typeKey: f.type, seal: f.seal,
      desc: f.desc, leaderId: f.leaderId, leaderName,
      playerIsMember: isMember,
      playerRankTitle: isMember ? (p.rankTitle || '') : '',
      canJoin, canJoinReason, canSeekLead: canSeek, canSeekLeadReason: canSeekReason,
      rulerTitle: f.rulerTitle, memberTitle: f.memberTitle,
      joinReq: { ...(f.joinReq || {}) }, seekReq: { ...(f.seekReq || {}) },
    };
  });

  const history = Array.isArray(state.v2.endingHistory) ? state.v2.endingHistory : [];
  const endings = ENDINGS.map((e) => ({
    id: e.id, title: e.title, sub: e.sub, desc: e.text || '', conditionText: e.conditionText || '',
    earned: history.includes(e.id), unlocked: history.includes(e.id), kind: 'bendi',
  }));

  return {
    player, factions,
    canAscend: ascendPathInfo(state),
    heirs: getHeirCandidates(state),
    canAbdicate: !p.flags?.dead,
    abdicateReason: p.flags?.dead ? '斯人已逝' : '',
    endings,
    properties,
    propertyIncome: propertyIncomeOf(state),
    monthlyExpense: monthlyExpenseOf(state),
  };
}

/* ---------- 存档 ---------- */

export function saveV2(state, storage = globalThis.localStorage) {
  try {
    if (!state || !state.v2 || !state.profile) return false;
    if (!storage || typeof storage.setItem !== 'function') return false;
    state.updatedAt = Date.now();
    storage.setItem(SAVE_KEY_V2, JSON.stringify(state));
    return true;
  } catch (err) {
    return false;
  }
}

export function loadV2(storage = globalThis.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return null;
    const raw = storage.getItem(SAVE_KEY_V2);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.v2 || !parsed.profile || !parsed.v2.world || !Array.isArray(parsed.v2.world.npcs)) return null;
    if (!parsed.v2.player) return null;
    if (!Array.isArray(parsed.v2.world.factions)) parsed.v2.world.factions = [];
    if (!Array.isArray(parsed.v2.world.gossip)) parsed.v2.world.gossip = [];
    if (!Array.isArray(parsed.v2.world.pendingEvents)) parsed.v2.world.pendingEvents = [];
    if (!Array.isArray(parsed.v2.log)) parsed.v2.log = [];
    if (!Array.isArray(parsed.v2.endingHistory)) parsed.v2.endingHistory = [];
    if (parsed.v2.pendingEnding === undefined) parsed.v2.pendingEnding = null;
    if (parsed.v2.pendingSuccession === undefined) parsed.v2.pendingSuccession = null;
    if (!Array.isArray(parsed.v2.player.properties)) parsed.v2.player.properties = [];
    if (!parsed.v2.player.flags || typeof parsed.v2.player.flags !== 'object') parsed.v2.player.flags = {};
    if (!Array.isArray(parsed.v2.player.exPartnerIds)) parsed.v2.player.exPartnerIds = [];
    return parsed;
  } catch (err) {
    return null;
  }
}

export function clearV2Save(storage = globalThis.localStorage) {
  try {
    if (storage && typeof storage.removeItem === 'function') storage.removeItem(SAVE_KEY_V2);
    return true;
  } catch { return false; }
}
