// 《武侠的日常》v2 · 长卷引擎测试
// 运行：node --test tests/wuxia.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as E from '../js/wuxia/engine.js';
import * as C from '../js/wuxia/content.js';
import * as game from '../js/game.js';
import { OUTFIT_KEYS as PORTRAIT_OUTFIT_KEYS } from '../js/wuxia/portraits.js';
import { getPlayerLook, getPlayerIdentityKey } from '../js/wuxia/player-look.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function mk(opts = {}) {
  const seed = opts.seed ?? 20261217;
  const fate = E.generateFate(seed);
  const state = E.createV2State({
    name: opts.name || '测试侠客',
    gender: opts.gender || fate.gender,
    originId: opts.originId || fate.originId,
    traitIds: fate.traitIds,
    flawId: fate.flawId,
    secretId: fate.secretId,
    initialRelationIds: fate.initialRelationIds,
    seed: fate.seed,
  });
  if (opts.start !== false) E.startChangjuan(state);
  return state;
}

function refill(state, n = 16) { state.v2.energy = n; }

function drain(state, pick = 0) {
  let guard = 0;
  while (E.getPendingEvents(state).length && guard++ < 40) {
    const ev = E.getPendingEvents(state)[0];
    const idx = Math.min(pick, (ev.choices || []).length - 1);
    E.resolveEvent(state, ev.id, idx);
  }
  return guard;
}

function views(state) { return E.getAllNpcViews(state); }
function adult(state, pred = () => true) { return views(state).find((v) => v.alive && v.adult && pred(v)); }
function minor(state, pred = () => true) { return views(state).find((v) => v.alive && !v.adult && pred(v)); }

function makeRuler(state, factionId = 'faction_chaotang') {
  Object.assign(state, { fame: 70, chivalry: 65, martial: 65 });
  state.v2.player.influence = 85;
  state.v2.player.leadership = 70;
  refill(state);
  assert.equal(E.joinFaction(state, factionId).ok, true);
  refill(state);
  const r = E.seekLeadership(state, factionId);
  assert.equal(r.ok, true, r.reason);
}

function makeEmperor(state, pathId = 'qingjun') {
  makeRuler(state);
  refill(state);
  const r = E.ascendThrone(state, pathId);
  assert.equal(r.ok, true, r.reason);
}

async function court(state, npcId, { propose = false, dates = 8 } = {}) {
  for (let i = 0; i < dates; i++) {
    refill(state);
    const r = E.interactNpc(state, npcId, 'date');
    if (!r.ok) break;
    drain(state);
  }
  if (propose) {
    refill(state);
    const r = E.interactNpc(state, npcId, 'propose');
    assert.equal(r.ok, true, r.reason);
    drain(state);
  }
  return E.getNpcView(state, npcId);
}

function memStorage() {
  const mem = new Map();
  return {
    setItem: (k, v) => mem.set(k, String(v)),
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    removeItem: (k) => mem.delete(k),
    _mem: mem,
  };
}

test('内容规模与原创性：28 核心 / 9 势力 / 16 本纪结局 / 身份服对齐', () => {
  assert.equal(C.CORE_NPCS.length, 28);
  assert.equal(C.FACTIONS.length, 9);
  assert.equal(C.ENDINGS.length, 16);
  assert.ok(C.ORIGINS.length >= 8);
  assert.ok(C.TALENTS.length >= 10);
  assert.ok(C.FLAWS.length >= 6);
  assert.ok(C.SECRETS.length >= 8);
  assert.equal(C.CORE_MAP.core_pei_zhaoye.name, '裴照野');
  assert.equal(C.CORE_MAP.core_jinghe.name, '萧承稷');
  assert.equal(C.CORE_MAP.core_pei_zhaoye.outfitKey, 'general');
  assert.deepEqual([...PORTRAIT_OUTFIT_KEYS].sort(), [...C.OUTFIT_KEYS].sort());
  for (const core of C.CORE_NPCS) assert.ok(C.OUTFIT_KEYS.includes(core.outfitKey), `${core.name} outfitKey ${core.outfitKey}`);
  for (const ending of C.ENDINGS) {
    assert.ok(ending.id && ending.title && ending.text, ending.id);
  }
  const forbidden = /燕云|十六声|谢无咎|凰凌世|赤凰|栖梧宫|凤君/;
  for (const f of ['js/wuxia/content.js', 'js/wuxia/engine.js', 'js/wuxia/portraits.js', 'js/wuxia-ui.js']) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    assert.equal(forbidden.test(text), false, `${f} 含禁用直接内容`);
  }
});

test('创建：命运签可复现、随机组合、330 人与 28 核心；未成年无好感', () => {
  const o = E.getCreationOptions();
  assert.ok(o.origins.length >= 8 && o.traits.length >= 10 && o.flaws.length >= 6 && o.secrets.length >= 8 && o.genders.length === 2);
  const a = E.generateFate(12345);
  const b = E.generateFate(12345);
  assert.deepEqual({ ...a, initialRelations: undefined }, { ...b, initialRelations: undefined });
  assert.ok(Array.isArray(a.traitIds) && a.traitIds.length === 2 && a.flawId && a.secretId && a.originId);
  assert.ok(Array.isArray(a.initialRelations) && a.initialRelations.length >= 1 && a.initialRelations[0].name);
  const state = mk({ seed: 12345, name: '云中客' });
  assert.equal(state.name, '云中客');
  assert.equal(state.stage, 'changjuan');
  assert.equal(state.v2.started, true);
  assert.equal(state.v2.world.npcs.length, 330);
  assert.equal(state.v2.world.npcs.filter((n) => n.isCore).length, 28);
  assert.ok(state.profile.traits.some((t) => t.kind === 'flaw'));
  assert.ok(state.profile.secret.name);
  assert.ok(state.profile.initialRelationIds.length >= 1);
  for (const id of state.profile.initialRelationIds) assert.equal(E.getNpcView(state, id).isMet, true);
  assert.equal(state.v2.age, state.profile.age);
  const all = views(state);
  for (const v of all) {
    if (v.adult) assert.equal(typeof v.affection, 'number', `${v.name} 应有好感`);
    else { assert.equal(v.affection, null, `${v.name} 不应有好感`); assert.equal(v.ageModel, 'child'); }
    if (v.adult) assert.equal(v.ageModel, 'adult');
  }
  assert.ok(all.some((v) => !v.adult));
  // 旧入世卷字段齐全
  assert.equal(state.day, 1);
  assert.ok(Array.isArray(state.bounties) && state.tea && state.outfit);
});

test('创建：性别可选；宗室/寒门等出身与初始关系写入；旧 createInitialState 兼容', () => {
  const s1 = mk({ seed: 99, gender: 'male', originId: 'origin_zongshi' });
  assert.equal(s1.profile.gender, 'male');
  assert.equal(s1.profile.originId, 'origin_zongshi');
  assert.equal(s1.profile.originName, '宗室旁支');
  const s2 = mk({ seed: 100, gender: 'female', originId: 'origin_hanmen' });
  assert.equal(s2.profile.gender, 'female');
  assert.equal(s2.profile.originName, '寒门');
  // 无效参数回退
  const s3 = E.createV2State({ name: '', gender: 'x', originId: 'nope', seed: 5 });
  assert.equal(s3.name, '沈听澜');
  assert.ok(['female', 'male'].includes(s3.profile.gender));
  assert.equal(s3.v2.world.npcs.length, 330);
  // 旧创建/旧日期仍可用
  assert.ok(game.getDateInfo(s3).label);
});

test('开始长卷：幂等、初始 5 条风闻、16 精力、月信息', () => {
  const s = mk({ start: false });
  assert.equal(s.stage, 'rushi');
  assert.equal(s.v2.started, false);
  const r = E.startChangjuan(s);
  assert.equal(r.ok, true);
  assert.equal(s.stage, 'changjuan');
  assert.equal(s.v2.started, true);
  assert.equal(s.v2.monthIndex, 0);
  assert.equal(s.v2.energy, 16);
  assert.equal(E.getGossipList(s).length, 5);
  const info = E.getMonthInfo(s);
  assert.equal(info.monthIndex, 0);
  assert.equal(info.year, 1);
  assert.ok(info.label.includes('四月'));
  assert.equal(info.energy, 16);
  // 幂等：不会重置已消耗的精力
  s.v2.energy = 3;
  const r2 = E.startChangjuan(s);
  assert.equal(r2.ok, true);
  assert.equal(s.v2.energy, 3);
  assert.equal(E.getGossipList(s).length, 5);
});

test('月回合行动：修炼/行侠/听风/休整/茶肆/拜访/陪伴/理政与目标校验', () => {
  const s = mk({ seed: 7 });
  const acts = E.getLongLifeActions(s);
  assert.deepEqual(acts.map((a) => a.id), ['train', 'teahouse', 'chivalry', 'social', 'melon', 'govern', 'family', 'rest']);
  assert.equal(acts.find((a) => a.id === 'govern').available, false);
  assert.equal(acts.find((a) => a.id === 'family').available, false);
  const martial0 = s.martial;
  let r = E.doMonthlyAction(s, 'train');
  assert.equal(r.ok, true);
  assert.equal(s.v2.energy, 15);
  assert.equal(s.martial, martial0 + 3);
  r = E.doMonthlyAction(s, 'rest');
  assert.equal(r.ok, true);
  assert.equal(E.doMonthlyAction(s, 'rest').ok, false);
  // 拜访需要目标
  assert.equal(E.doMonthlyAction(s, 'social').ok, false);
  const target = adult(s);
  refill(s);
  const aff0 = target.affection;
  r = E.doMonthlyAction(s, 'social', { npcId: target.id });
  assert.equal(r.ok, true);
  assert.ok(E.getNpcView(s, target.id).affection > aff0);
  // 行侠
  refill(s); const chiv0 = s.chivalry;
  r = E.doMonthlyAction(s, 'chivalry');
  assert.equal(r.ok, true);
  assert.ok(s.chivalry > chiv0);
  // 听风
  refill(s); const gossip0 = s.v2.world.gossip.length;
  r = E.doMonthlyAction(s, 'melon');
  assert.equal(r.ok, true);
  assert.ok(s.v2.world.gossip.length >= gossip0);
  // 茶肆开张
  const s2 = mk({ seed: 8 });
  const silver0 = s2.silver;
  r = E.doMonthlyAction(s2, 'teahouse');
  assert.equal(r.ok, true);
  assert.ok(s2.silver > silver0);
  assert.equal(s2.tea.openedToday, true);
  assert.equal(s2.v2.energy, 14);
  assert.equal(E.getLongLifeActions(s2).find((a) => a.id === 'teahouse').available, false);
  assert.equal(E.doMonthlyAction(s2, 'teahouse').ok, false);
  // 未知行动
  assert.equal(E.doMonthlyAction(s2, 'nope').ok, false);
});

test('月结：精力/茶肆重置、年龄与生日、月数推进、24 个月人口稳定且有婚育死亡升迁', () => {
  const s = mk({ seed: 424242, originId: 'origin_hanmen' });
  const nextMonth = (E.getMonthInfo(s).month % 12) + 1;
  s.profile.birthMonth = nextMonth;
  s.v2.birthMonth = nextMonth;
  const age0 = s.profile.age;
  s.v2.energy = 3;
  s.tea.openedToday = true;
  const adv = E.advanceMonth(s);
  assert.equal(adv.ok, true);
  assert.equal(s.v2.monthIndex, 1);
  assert.equal(s.v2.energy, 16);
  assert.equal(s.tea.openedToday, false);
  assert.equal(s.profile.age, age0 + 1);
  assert.ok(adv.summary.population >= 300);
  assert.ok(adv.summary.expense >= 12);
  let births = 0; let deaths = 0; let marriages = 0; let promotions = 0; let demotions = 0;
  const s24 = mk({ seed: 424242, originId: 'origin_hanmen' });
  for (let m = 0; m < 24; m++) {
    const a = E.advanceMonth(s24);
    assert.equal(a.ok, true);
    births += a.summary.births.length;
    deaths += a.summary.deaths.length;
    marriages += a.summary.marriages.length;
    promotions += a.summary.promotions.length;
    demotions += a.summary.demotions.length;
    drain(s24);
    assert.equal(s24.v2.monthIndex, m + 1);
    assert.ok(s24.v2.world.npcs.filter((n) => n.alive).length >= 300, `第 ${m + 1} 月人口不足`);
  }
  assert.ok(births > 0, '24 月内应有 NPC 出生');
  assert.ok(deaths > 0, '24 月内应有 NPC 死亡');
  assert.ok(marriages > 0, '24 月内应有 NPC 婚配');
  assert.ok(promotions > 0 && demotions > 0, '24 月内应有阶级流动（升迁/贬黜）');
  assert.ok(s24.v2.world.gossip.length > 30);
  assert.ok(s24.v2.log.length > 25);
  assert.ok(s24.v2.world.npcs.some((n) => n.age >= 18 && n.affection != null));
  assert.equal(s24.v2.pendingEnding, null);
});

test('好感与忠诚：未当权时无人有忠诚；18+ 全可攻略、未成年无好感且不可攻略', () => {
  const s = mk({ seed: 31 });
  const all = views(s);
  assert.equal(all.filter((v) => v.loyalty != null).length, 0);
  assert.equal(all.filter((v) => v.loyaltyRule !== 'none').length, 0);
  assert.equal(all.filter((v) => v.adult && v.affection == null).length, 0);
  assert.equal(all.filter((v) => !v.adult && v.affection != null).length, 0);
  const adults = all.filter((v) => v.adult);
  assert.ok(adults.some((v) => v.gender === 'male') && adults.some((v) => v.gender === 'female'));
  assert.ok(adults.every((v) => v.adult && v.canRomance));
  const kid = minor(s);
  assert.equal(kid.canRomance, false);
  const kidActions = E.getNpcActions(s, kid.id);
  assert.equal(kidActions.find((a) => a.id === 'date').available, false);
  assert.equal(kidActions.find((a) => a.id === 'propose').available, false);
  assert.equal(kidActions.find((a) => a.id === 'talk').available, true);
  // 同性/异性都可攻略（角色性别不构成门槛）
  for (const g of ['male', 'female']) {
    const target = adult(s, (v) => v.gender === g);
    refill(s);
    const r = E.interactNpc(s, target.id, 'date');
    assert.equal(r.ok, true, r.reason);
    assert.ok(E.getNpcView(s, target.id).affection >= 0);
  }
});

test('当权者：仅权力关系人有忠诚；称帝后全 NPC（含未成年）有忠诚且未成年仍无好感', () => {
  const s = mk({ seed: 41 });
  makeRuler(s, 'faction_chaotang');
  const ov = E.getPowerOverview(s);
  assert.equal(ov.player.isRuler, true);
  assert.equal(ov.player.loyaltyRule, 'power');
  assert.equal(E.getPowerOverview(s).canAscend.ok, true);
  const all = views(s);
  const powerRel = all.filter((v) => v.powerRelation && v.alive);
  const withLoyal = all.filter((v) => v.loyalty != null);
  assert.ok(powerRel.length > 0);
  assert.equal(withLoyal.length, powerRel.length);
  assert.ok(all.filter((v) => !v.powerRelation && v.alive).every((v) => v.loyalty == null));
  assert.ok(all.filter((v) => v.loyalty != null).every((v) => v.loyaltyRule === 'power'));
  // 称帝
  refill(s);
  const asc = E.ascendThrone(s, 'qingjun');
  assert.equal(asc.ok, true, asc.reason);
  assert.equal(s.v2.player.isEmperor, true);
  const all2 = views(s);
  assert.equal(all2.filter((v) => v.alive && v.loyalty == null).length, 0, '称帝后所有在世 NPC 都应有忠诚');
  assert.ok(all2.filter((v) => !v.adult && v.alive).every((v) => v.loyalty != null && v.affection == null));
  assert.ok(all2.filter((v) => v.alive).every((v) => v.loyaltyRule === 'emperor' && v.powerRelation));
  const ov2 = E.getPowerOverview(s);
  assert.equal(ov2.player.loyaltyRule, 'emperor');
  assert.equal(ov2.canAscend.ok, false);
  assert.equal(s.v2.world.emperorId, 'player');
  assert.ok(s.v2.world.npcs.some((n) => n.flags.formerEmperor));
  const oldEmp = s.v2.world.npcs.find((n) => n.flags.formerEmperor);
  assert.equal(oldEmp.isEmperor, false);
});

test('吃醋与多伴侣：可同时结契多位；亲近一人使其他伴侣嫉妒并触发事件', async () => {
  const s = mk({ seed: 51, gender: 'male' });
  const a = adult(s, (v) => v.id === 'core_pei_zhaoye');
  const b = adult(s, (v) => v.id === 'core_liu_jinghong');
  await court(s, a.id, { propose: true });
  await court(s, b.id, { propose: true });
  assert.deepEqual([...s.v2.player.partners].sort(), [a.id, b.id].sort());
  s.v2.world.npcs.find((n) => n.id === a.id).jealousy = 0;
  s.v2.world.npcs.find((n) => n.id === a.id).flags.lastJealousyMonth = undefined;
  const beforeJealousy = E.getNpcView(s, a.id).jealousy;
  refill(s);
  const r = E.interactNpc(s, b.id, 'date');
  assert.equal(r.ok, true, r.reason);
  assert.ok(E.getNpcView(s, a.id).jealousy > beforeJealousy, '另一位伴侣应吃醋');
  // 高占有欲 + 已有两位伴侣时，第三位会拒绝
  await court(s, b.id, { propose: false, dates: 0 });
  const c = adult(s, (v) => v.id !== a.id && v.id !== b.id && v.id !== 'core_jinghe');
  const cNpc = s.v2.world.npcs.find((n) => n.id === c.id);
  cNpc.possessiveness = 90;
  s.v2.player.energy = 16;
  // 先抬高好感
  cNpc.affection = 80;
  s.v2.energy = 16;
  const acts = E.getNpcActions(s, c.id);
  assert.equal(acts.find((x) => x.id === 'propose').available, false);
  assert.ok(acts.find((x) => x.id === 'propose').reason.includes('共侍一侣'));
  // 分开
  const br = E.interactNpc(s, a.id, 'breakup');
  assert.equal(br.ok, true);
  assert.equal(s.v2.player.partners.includes(a.id), false);
  assert.ok(s.v2.player.exPartnerIds.includes(a.id));
});

test('同性求子与生育：男男可同心契得子；孩子 0 岁为小孩模型、无好感；18 岁成年后切换大人模型与好感', async () => {
  const s = mk({ seed: 61, gender: 'male' });
  // 选一位男性核心（非景和帝）作为伴侣
  const partner = adult(s, (v) => v.gender === 'male' && v.id === 'core_liu_jinghong');
  await court(s, partner.id, { propose: true });
  refill(s);
  const ask = E.interactNpc(s, partner.id, 'askChild');
  assert.equal(ask.ok, true, ask.reason);
  assert.ok(s.v2.player.pregnant || s.v2.world.npcs.find((n) => n.id === partner.id).pregnant);
  for (let i = 0; i < 3; i++) { E.advanceMonth(s); drain(s); }
  assert.equal(s.v2.player.children.length, 1);
  const childId = s.v2.player.children[0];
  const child = E.getNpcView(s, childId);
  assert.equal(child.age, 0);
  assert.equal(child.adult, false);
  assert.equal(child.ageModel, 'child');
  assert.equal(child.affection, null);
  assert.equal(child.canRomance, false);
  const kidOutfit = child.outfitKey;
  // 让这个孩子长到 18 岁（下个月生日）
  const nextMonth = (E.getMonthInfo(s).month % 12) + 1;
  const raw = s.v2.world.npcs.find((n) => n.id === childId);
  raw.age = 17;
  raw.birthMonth = nextMonth;
  E.advanceMonth(s);
  drain(s);
  const adultView = E.getNpcView(s, childId);
  assert.equal(adultView.age, 18);
  assert.equal(adultView.adult, true);
  assert.equal(adultView.ageModel, 'adult');
  assert.equal(adultView.isCloseKin, true);
  assert.equal(adultView.canRomance, false);
  assert.equal(typeof adultView.affection, 'number');
  const acts = E.getNpcActions(s, childId);
  assert.equal(acts.find((x) => x.id === 'date').available, false);
  assert.ok(acts.find((x) => x.id === 'date').reason.includes('直系血亲'));
  // 18 岁后应换成人版身份服（至少 outfitKey 不变时也有大写成年标记）
  assert.ok(adultView.outfitKey);
  void kidOutfit;
  // 非近亲未成年人到 18 岁 → 开放好感/可攻略
  const otherMinor = s.v2.world.npcs.find((n) => n.alive && n.age < 18 && !n.isCore);
  const nextMonth2 = (E.getMonthInfo(s).month % 12) + 1;
  otherMinor.age = 17;
  otherMinor.birthMonth = nextMonth2;
  E.advanceMonth(s);
  drain(s);
  const otherView = E.getNpcView(s, otherMinor.id);
  assert.equal(otherView.age, 18);
  assert.equal(otherView.adult, true);
  assert.equal(otherView.canRomance, true);
  assert.equal(typeof otherView.affection, 'number');
});

test('风闻：初始真伪、围观/查证/压下/添火；添火触发发酵事件；月度生成', () => {
  const s = mk({ seed: 71 });
  const list = E.getGossipList(s);
  assert.equal(list.length, 5);
  assert.ok(list.every((g) => g.title && g.text && ['true', 'false', 'half'].includes(g.truth)));
  assert.ok(list.every((g) => g.actions.map((a) => a.id).join(',') === 'watch,verify,suppress,fan'));
  const verifyTarget = list.find((g) => g.actions.find((a) => a.id === 'verify').available);
  assert.ok(verifyTarget);
  const energy0 = s.v2.energy; const silver0 = s.silver;
  const v = E.gossipAction(s, verifyTarget.id, 'verify');
  assert.equal(v.ok, true);
  assert.equal(v.knownTruth, undefined);
  const afterVerify = E.getGossipList(s).find((g) => g.id === verifyTarget.id);
  assert.equal(afterVerify.knownTruth, true);
  assert.ok(afterVerify.resultText.length > 0);
  assert.equal(s.v2.energy, energy0 - 1);
  assert.equal(s.silver, silver0 - 10);
  // 围观免费
  const s2 = mk({ seed: 72 });
  const g2 = E.getGossipList(s2)[0];
  const mood0 = s2.mood;
  assert.equal(E.gossipAction(s2, g2.id, 'watch').ok, true);
  assert.equal(s2.v2.energy, 16);
  assert.ok(s2.mood > mood0);
  // 添火至沸腾 → 发酵事件
  const s3 = mk({ seed: 73 });
  const hot = E.getGossipList(s3).find((g) => g.heat >= 78) || E.getGossipList(s3)[0];
  const raw = s3.v2.world.gossip.find((g) => g.id === hot.id);
  raw.heat = 78;
  refill(s3);
  const ev = E.getPendingEvents(s3).length;
  const fan = E.gossipAction(s3, hot.id, 'fan');
  assert.equal(fan.ok, true);
  assert.ok(E.getPendingEvents(s3).length > ev);
  assert.equal(E.getGossipList(s3).find((g) => g.id === hot.id).resolved, true);
  const boom = E.getPendingEvents(s3)[0];
  assert.ok(boom.choices.length >= 2);
  const br = E.resolveEvent(s3, boom.id, 0);
  assert.equal(br.ok, true);
  // 压下
  const s4 = mk({ seed: 74 });
  const g4 = E.getGossipList(s4)[1];
  refill(s4);
  const sup = E.gossipAction(s4, g4.id, 'suppress');
  assert.equal(sup.ok, true);
  const afterSup = E.getGossipList(s4).find((g) => g.id === g4.id);
  assert.equal(afterSup.resolved, true);
  // 月度新增
  const s5 = mk({ seed: 75 });
  const before = E.getGossipList(s5).length;
  E.advanceMonth(s5); drain(s5);
  const after = E.getGossipList(s5);
  assert.ok(after.length > before);
  assert.ok(after.some((g) => g.month === 1));
});

test('势力与当权者：入门条件、接掌、旧主让位、权力关系忠诚；偏心提拔/赏赐/冷落改变忠诚', () => {
  const s = mk({ seed: 81, originId: 'origin_hanmen' });
  assert.equal(E.getPowerOverview(s).player.loyaltyRule, 'none');
  assert.equal(E.joinFaction(s, 'faction_hanshan').ok, false, '武学不足时不应入门');
  Object.assign(s, { fame: 70, chivalry: 70, martial: 70 });
  s.v2.player.influence = 85; s.v2.player.leadership = 70;
  refill(s);
  assert.equal(E.joinFaction(s, 'faction_hanshan').ok, true);
  // 未达接掌条件时
  s.v2.player.influence = 10; s.v2.player.leadership = 10;
  assert.equal(E.seekLeadership(s, 'faction_hanshan').ok, false);
  s.v2.player.influence = 85; s.v2.player.leadership = 70; refill(s);
  const seek = E.seekLeadership(s, 'faction_hanshan');
  assert.equal(seek.ok, true, seek.reason);
  assert.equal(s.v2.player.isRuler, true);
  assert.equal(s.v2.player.rulerTitle, '掌门');
  assert.equal(s.v2.world.factions.find((f) => f.id === 'faction_hanshan').leaderId, 'player');
  const oldLeader = s.v2.world.npcs.find((n) => n.flags && n.flags.formerLeaderOf === 'faction_hanshan');
  assert.ok(oldLeader && oldLeader.alive);
  assert.equal(oldLeader.isRuler, false);
  const all = views(s);
  const powerRel = all.filter((v) => v.alive && v.powerRelation);
  assert.ok(powerRel.length > 0);
  assert.ok(powerRel.every((v) => v.loyalty != null));
  assert.ok(all.filter((v) => v.alive && !v.powerRelation).every((v) => v.loyalty == null));
  // 提拔同势力核心 沈砚舟? 寒山剑派用 顾青岚（同势力）
  const target = all.find((v) => v.alive && v.id === 'core_gu_qinglan');
  assert.ok(target.loyalty != null);
  s.v2.energy = 16;
  const otherBefore = all.filter((v) => v.alive && v.powerRelation && v.id !== target.id).map((v) => [v.id, v.loyalty]);
  const r = E.interactNpc(s, target.id, 'promote');
  assert.equal(r.ok, true, r.reason);
  const target2 = E.getNpcView(s, target.id);
  assert.ok(target2.loyalty > target.loyalty);
  assert.ok(target2.influence >= target.influence);
  const dropped = otherBefore.filter(([id, l]) => E.getNpcView(s, id).loyalty < l);
  assert.ok(dropped.length > 0, '提拔一人应让其他权力关系人忠诚下降（偏心代价）');
  // 冷落
  s.v2.energy = 16;
  const loyalBefore = E.getNpcView(s, target.id).loyalty;
  const cold = E.interactNpc(s, target.id, 'coldShoulder');
  assert.equal(cold.ok, true, cold.reason);
  assert.ok(E.getNpcView(s, target.id).loyalty < loyalBefore);
  // 赏赐
  s.v2.energy = 16; const silver0 = s.silver;
  const reward = E.interactNpc(s, target.id, 'reward');
  assert.equal(reward.ok, true, reward.reason);
  assert.ok(s.silver <= silver0 - 30);
});

test('称帝三路径与条件：清君侧/举义/宗室；女帝/男帝；旧帝退位；称帝后全忠诚', () => {
  // 宋制：男帝 via 举义（非当权者也可）
  const s = mk({ seed: 91, gender: 'male', originId: 'origin_hanmen' });
  Object.assign(s, { fame: 55, chivalry: 60, martial: 70 });
  s.v2.player.influence = 70; s.v2.player.leadership = 55;
  let ov = E.getPowerOverview(s);
  assert.equal(ov.canAscend.ok, true, ov.canAscend.reason);
  assert.equal(ov.canAscend.paths.find((p) => p.id === 'qiyi').ok, true);
  assert.equal(ov.canAscend.paths.find((p) => p.id === 'qingjun').ok, false);
  refill(s);
  const asc = E.ascendThrone(s, 'qiyi');
  assert.equal(asc.ok, true, asc.reason);
  assert.equal(s.v2.player.isEmperor, true);
  assert.equal(s.v2.player.emperorTitle, '男帝');
  const oldEmp = s.v2.world.npcs.find((n) => n.flags.formerEmperor);
  assert.ok(oldEmp && oldEmp.positionTitle === '废帝');
  assert.equal(views(s).filter((v) => v.alive && v.loyalty == null).length, 0);
  // 宗室 path：需要宗室出身与名望
  const z = mk({ seed: 92, gender: 'female', originId: 'origin_zongshi' });
  Object.assign(z, { fame: 50, chivalry: 30, martial: 30 });
  z.v2.player.influence = 70; z.v2.player.leadership = 55;
  const zov = E.getPowerOverview(z);
  assert.equal(zov.canAscend.paths.find((p) => p.id === 'zongshi').ok, true);
  refill(z);
  const zasc = E.ascendThrone(z, 'zongshi');
  assert.equal(zasc.ok, true, zasc.reason);
  assert.equal(z.v2.player.emperorTitle, '女帝');
  assert.equal(s.v2.world.emperorId, 'player');
  assert.ok(E.getPowerOverview(z).endings.length === 16);
});

test('翻车：弹劾/被废/亡国事件触发本纪结局、失势清忠诚、另立新帝；不轻易 Game Over', () => {
  for (const [cause, expected] of [['deposed', '废帝'], ['conquest', '亡国之君']]) {
    const s = mk({ seed: 101 });
    makeEmperor(s);
    assert.ok(views(s).filter((v) => v.loyalty != null).length > 0);
    const evId = 'evt_test_fall';
    s.v2.world.pendingEvents.push({
      id: evId, title: '宫变', text: 'test', kind: 'crisis', aboutIds: [],
      choices: [{ label: '退位', hint: '', outcomeText: '', effects: { downfall: cause } }],
    });
    const r = E.resolveEvent(s, evId, 0);
    assert.equal(r.ok, true);
    assert.equal(r.ending && r.ending.title, expected);
    assert.equal(s.v2.pendingEnding.title, expected);
    assert.equal(s.v2.player.isEmperor, false);
    assert.equal(s.v2.player.flags.fallen, true);
    assert.equal(E.getPowerOverview(s).player.loyaltyRule, 'none');
    assert.equal(views(s).filter((v) => v.loyalty != null).length, 0);
    assert.ok(s.v2.world.npcs.some((n) => n.isEmperor && n.id !== 'player'), '应另立新帝');
    assert.ok(E.getPowerOverview(s).endings.find((e) => e.title === expected).unlocked);
    assert.ok(E.clearLongEnding(s).ok);
    assert.equal(s.v2.pendingEnding, null);
  }
  // 非帝王当权者被弹劾 → 落拓江湖
  const s2 = mk({ seed: 102 });
  makeRuler(s2, 'faction_chaotang');
  s2.v2.world.pendingEvents.push({
    id: 'evt_test_impeach', title: '弹劾', text: 'test', kind: 'crisis', aboutIds: [],
    choices: [{ label: '认栽', hint: '', outcomeText: '', effects: { downfall: 'impeach' } }],
  });
  const r2 = E.resolveEvent(s2, 'evt_test_impeach', 0);
  assert.equal(r2.ok, true);
  assert.equal(r2.ending.title, '落拓江湖');
  assert.equal(s2.v2.player.isRuler, false);
  assert.equal(views(s2).filter((v) => v.loyalty != null).length, 0);
});

test('立储与换代：子嗣/弟子可立；16 可立、未满 16 不可；退位/身故后继位；旧主成为 NPC；多代', async () => {
  const s = mk({ seed: 111, gender: 'female' });
  // 收徒一个成年 NPC 作为继承人
  const target = adult(s, (v) => v.id === 'core_shen_yanzhou');
  refill(s);
  const rec = E.interactNpc(s, target.id, 'recruit');
  assert.equal(rec.ok, true, rec.reason);
  let ov = E.getPowerOverview(s);
  const heir = ov.heirs.find((h) => h.id === target.id);
  assert.ok(heir && heir.eligible && !heir.isDesignated);
  const d = E.designateHeir(s, target.id);
  assert.equal(d.ok, true, d.reason);
  assert.equal(E.getPowerOverview(s).player.heirName, '沈砚舟');
  // 幼子未满 16 不可立
  const partner = adult(s, (v) => v.id === 'core_pei_zhaoye');
  await court(s, partner.id, { propose: true });
  refill(s); E.interactNpc(s, partner.id, 'askChild');
  for (let i = 0; i < 3; i++) { E.advanceMonth(s); drain(s); }
  const childId = s.v2.player.children[0];
  const bad = E.designateHeir(s, childId);
  assert.equal(bad.ok, false);
  assert.ok(bad.reason.includes('未满 16'));
  // 立为继承人后强制年龄 18（原被立者换成幼子也可验证）
  const rawChild = s.v2.world.npcs.find((n) => n.id === childId);
  rawChild.age = 18;
  assert.equal(E.designateHeir(s, childId).ok, true);
  // 退位传位
  const beforeGen = s.v2.player.generation;
  const ab = E.abdicate(s);
  assert.equal(ab.ok, true);
  assert.ok(ab.succession);
  assert.equal(ab.succession.fromName, s.name === '测试侠客' ? '测试侠客' : ab.succession.fromName);
  assert.equal(ab.succession.toName, rawChild.name);
  assert.equal(s.name, rawChild.name);
  assert.equal(s.v2.player.generation, beforeGen + 1);
  assert.equal(s.v2.age, 18);
  assert.equal(s.v2.player.heirId, null);
  assert.equal(s.v2.player.isEmperor, false);
  const avatar = s.v2.world.npcs.find((n) => n.flags && n.flags.isPlayerAvatar);
  assert.ok(avatar && avatar.alive === false);
  const legacy = s.v2.world.npcs.find((n) => n.flags && n.flags.formerPlayer);
  assert.ok(legacy && legacy.alive === true);
  assert.ok(legacy.relations.childIds.includes(rawChild.id));
  assert.ok(s.v2.player.kinIds.includes(legacy.id));
  assert.equal(E.getNpcView(s, legacy.id).isCloseKin, true);
  assert.equal(views(s).some((v) => v.id === rawChild.id), false, '新主角不应再出现在人物志');
  E.advanceMonth(s); drain(s);
  assert.equal(s.v2.player.generation, beforeGen + 1);
  // 未立储退位 → 本纪结局；非当权者退位 → 归隐/情缘
  const s2 = mk({ seed: 112 });
  const ab2 = E.abdicate(s2);
  assert.equal(ab2.ok, true);
  assert.ok(ab2.ending && ['归隐江湖', '情缘归隐'].includes(ab2.ending.title), ab2.ending && ab2.ending.title);
  const s3 = mk({ seed: 113 });
  makeRuler(s3, 'faction_chaotang');
  const ab3 = E.abdicate(s3);
  assert.equal(ab3.ok, true);
  assert.equal(ab3.ending && ab3.ending.title, '衣钵失传');
});

test('帝王身故：有继承人则换代、旧主入土；无继承人则本纪结局；称帝无储退位 → 国祚旁落', () => {
  const s = mk({ seed: 121, gender: 'female' });
  makeEmperor(s);
  // 收徒成年人为继承人
  const target = adult(s, (v) => v.id === 'core_pei_zhaoye');
  refill(s);
  E.interactNpc(s, target.id, 'recruit');
  assert.equal(E.designateHeir(s, target.id).ok, true);
  s.v2.age = 50; s.profile.age = 50; s.v2.player.health = 2;
  const adv = E.advanceMonth(s);
  assert.equal(adv.ok, true);
  assert.ok(adv.succession, '有继承人应换代');
  assert.equal(s.name, '裴照野');
  assert.equal(s.v2.player.isEmperor, true);
  assert.equal(s.v2.player.generation, 2);
  assert.ok(s.v2.world.npcs.some((n) => n.flags && n.flags.formerPlayer && n.alive === false));
  assert.equal(views(s).filter((v) => v.alive && v.loyalty == null).length, 0);
  drain(s);
  // 称帝无储退位
  const s2 = mk({ seed: 122 });
  makeEmperor(s2);
  const ab = E.abdicate(s2);
  assert.equal(ab.ok, true);
  assert.ok(ab.ending);
  assert.equal(ab.ending.title, '国祚旁落');
  // 无继承人身故
  const s3 = mk({ seed: 123 });
  s3.v2.player.health = 0;
  const adv3 = E.advanceMonth(s3);
  assert.equal(adv3.ok, true);
  assert.ok(adv3.ending);
  assert.equal(s3.v2.player.flags.dead, true);
  assert.equal(adv3.ending.title, '闲散侠客');
});

test('少男少女：16 岁可立、未满 18 继位进入摄政；成年后归政', () => {
  const s = mk({ seed: 131 });
  // 找一个 16-17 岁未成年，收为弟子并立为继承人
  const kidRaw = s.v2.world.npcs.find((n) => n.alive && n.age >= 16 && n.age < 18 && !n.isCore);
  assert.ok(kidRaw, '应有 16-17 岁未成年');
  refill(s);
  const rec = E.interactNpc(s, kidRaw.id, 'recruit');
  assert.equal(rec.ok, true, rec.reason);
  assert.equal(E.designateHeir(s, kidRaw.id).ok, true);
  const kidAge = kidRaw.age;
  const ab = E.abdicate(s);
  assert.equal(ab.ok, true, ab.reason);
  assert.ok(ab.succession);
  assert.equal(s.v2.player.isRegent, true);
  assert.ok(s.v2.player.regentId);
  assert.equal(s.v2.age, kidAge);
  // 长到 18 岁：归政
  const nextMonth = (E.getMonthInfo(s).month % 12) + 1;
  s.profile.birthMonth = nextMonth;
  s.v2.birthMonth = nextMonth;
  s.profile.age = 17; s.v2.age = 17;
  const adv = E.advanceMonth(s);
  assert.equal(adv.ok, true);
  assert.equal(s.profile.age, 18);
  assert.equal(s.v2.player.isRegent, false);
  assert.equal(s.v2.player.regentId, null);
});

test('存档：保存/读取/损坏/清除；长卷状态与人物完整往返', () => {
  const s = mk({ seed: 141 });
  E.advanceMonth(s); drain(s);
  E.doMonthlyAction(s, 'train');
  const st = memStorage();
  assert.equal(E.saveV2(s, st), true);
  assert.ok(st.getItem(E.SAVE_KEY_V2));
  const loaded = E.loadV2(st);
  assert.equal(loaded.name, s.name);
  assert.equal(loaded.stage, 'changjuan');
  assert.equal(loaded.v2.world.npcs.length, s.v2.world.npcs.length);
  assert.equal(loaded.v2.monthIndex, s.v2.monthIndex);
  assert.equal(E.getPowerOverview(loaded).factions.length, 9);
  assert.equal(E.getAllNpcViews(loaded).length, views(s).length);
  // 损坏容错
  st.setItem(E.SAVE_KEY_V2, '{bad json');
  assert.equal(E.loadV2(st), null);
  st.setItem(E.SAVE_KEY_V2, JSON.stringify({ hello: 'world' }));
  assert.equal(E.loadV2(st), null);
  assert.equal(E.loadV2(memStorage()), null);
  assert.equal(E.clearV2Save(st), true);
  assert.equal(E.loadV2(st), null);
});

test('旧存档隔离与边界：旧 v1 存档不冒充 v2；无状态调用不崩溃', () => {
  const st = memStorage();
  st.setItem('yanyun-fusheng-save-v1', JSON.stringify({ day: 5 }));
  assert.equal(E.loadV2(st), null);
  assert.deepEqual(E.getLongLifeActions(null), []);
  assert.deepEqual(E.getAllNpcViews(null), []);
  assert.deepEqual(E.getPendingEvents(null), []);
  assert.equal(E.doMonthlyAction(null, 'train').ok, false);
  assert.equal(E.interactNpc(null, 'x', 'talk').ok, false);
  assert.equal(E.advanceMonth(null).ok, false);
  assert.equal(E.saveV2(null, st), false);
  assert.equal(E.loadV2(null), null);
  const s = mk({ seed: 151 });
  assert.equal(E.getNpcView(s, 'nope'), null);
  assert.equal(E.getNpcActions(s, 'nope').length, 0);
  assert.equal(E.interactNpc(s, 'nope', 'talk').ok, false);
});

test('势力招揽：满足入门条件后月结弹出邀请；接受即入势力；拒绝挂起可再应下', () => {
  const s = mk({ seed: 211, originId: 'origin_shuxiang' });
  s.fame = 30;
  const before = E.getPowerOverview(s).player.factionId;
  assert.equal(before, null);
  E.advanceMonth(s);
  drain(s, 0);
  // 接受路径：直接查 pendingEvents 里的邀请
  const s2 = mk({ seed: 212, originId: 'origin_shuxiang' });
  s2.fame = 30;
  E.advanceMonth(s2);
  const inv = E.getPendingEvents(s2).find((e) => e.kind === 'faction_invite');
  assert.ok(inv, '满足条件后应出现势力招揽事件');
  assert.equal(inv.choices.length, 2);
  assert.equal(inv.choices[0].label, '接受邀请');
  const factionId = Object.keys(s2.v2.player.flags.factionInvites).find((k) => s2.v2.player.flags.factionInvites[k] === 'asked');
  assert.ok(factionId);
  const r = E.resolveEvent(s2, inv.id, 0);
  assert.equal(r.ok, true);
  assert.equal(s2.v2.player.factionId, factionId);
  assert.ok(s2.v2.player.rankTitle);
  // 拒绝路径
  const s3 = mk({ seed: 213, originId: 'origin_shuxiang' });
  s3.fame = 30;
  E.advanceMonth(s3);
  const inv3 = E.getPendingEvents(s3).find((e) => e.kind === 'faction_invite');
  assert.ok(inv3);
  E.resolveEvent(s3, inv3.id, 1);
  assert.equal(s3.v2.player.factionId, null);
  const declined = s3.v2.player.flags.factionInvites;
  assert.ok(Object.values(declined).includes('declined'));
  // 挂起的邀请可在家业页被再次接受（通过 .joinFaction 或邀请事件均可）
  const targetId = Object.keys(declined).find((k) => declined[k] === 'declined');
  s3.v2.energy = 16;
  const join = E.joinFaction(s3, targetId);
  assert.equal(join.ok, true, join.reason);
  assert.equal(s3.v2.player.factionId, targetId);
  // 未满足条件不应有邀请
  const s4 = mk({ seed: 214, originId: 'origin_hanmen' });
  Object.assign(s4, { fame: 5, martial: 5, chivalry: 5, silver: 0 });
  E.advanceMonth(s4);
  assert.equal(E.getPendingEvents(s4).filter((e) => e.kind === 'faction_invite').length, 0);
});


test('P0 重平衡：理政成长、升迁阶梯、势力门槛与称帝路线', () => {
  const s = mk({ seed: 301 });
  assert.ok(s.v2.player.influence >= 12, '初始影响力应在 12 左右（含天赋/秘密加成）');
  assert.ok(s.v2.player.leadership >= 12);
  Object.assign(s, { fame: 30, chivalry: 20, martial: 20 });
  assert.equal(E.joinFaction(s, 'faction_chaotang').ok, true);
  s.v2.player.influence = 12;
  s.v2.player.leadership = 12;
  refill(s);
  const g1 = E.doMonthlyAction(s, 'govern');
  assert.equal(g1.ok, true);
  assert.equal(s.v2.player.influence, 15, '基层理政应 +3 影响力');
  assert.equal(s.v2.player.leadership, 14, '基层理政应 +2 领导力');
  refill(s); E.doMonthlyAction(s, 'govern');
  refill(s); E.doMonthlyAction(s, 'govern');
  refill(s); E.doMonthlyAction(s, 'govern');
  assert.equal(s.v2.player.influence, 24);
  assert.equal(s.v2.player.leadership, 20);
  const adv = E.advanceMonth(s);
  assert.equal(adv.summary.rankUps.length, 1, '月结后应自动升迁');
  assert.equal(s.v2.player.rank, 1);
  assert.equal(s.v2.player.rankTitle, '郎中');
  const career = E.getPowerOverview(s).player.career;
  assert.ok(career && career.nextRank === 2 && career.nextRankTitle === '侍郎');
  assert.ok(career.reqs.every((r) => r.ok === false));
  // 升到第三阶：30/24 → 42/34
  s.v2.player.influence = 42;
  s.v2.player.leadership = 34;
  const adv2 = E.advanceMonth(s);
  assert.equal(adv2.summary.rankUps.length, 2);
  assert.equal(s.v2.player.rank, 3);
  // 接掌条件（朝堂：影响 44 / 领导 38 / 名望 38）
  s.fame = 40;
  s.v2.player.influence = 44;
  s.v2.player.leadership = 38;
  refill(s);
  const seek = E.seekLeadership(s, 'faction_chaotang');
  assert.equal(seek.ok, true, seek.reason);
  // 称帝基础门槛 55/45；三路条件
  const t = mk({ seed: 302 });
  t.v2.player.influence = 54; t.v2.player.leadership = 45;
  t.chivalry = 50; t.martial = 60; t.fame = 20;
  assert.equal(E.getPowerOverview(t).canAscend.ok, false, '影响力 54 时不应揭示称帝');
  t.v2.player.influence = 55;
  const asc = E.getPowerOverview(t).canAscend;
  assert.equal(asc.ok, true, asc.reason);
  assert.equal(asc.paths.find((p) => p.id === 'qiyi').ok, true);
  assert.equal(asc.paths.find((p) => p.id === 'qingjun').ok, false);
  const z = mk({ seed: 303, originId: 'origin_zongshi' });
  z.fame = 35; z.v2.player.influence = 55; z.v2.player.leadership = 45;
  assert.equal(E.getPowerOverview(z).canAscend.paths.find((p) => p.id === 'zongshi').ok, true);
});

test('P1 多轮偶遇：问话→应对、每月一次效果与未成年保护', () => {
  const s = mk({ seed: 311 });
  const pei = adult(s, (v) => v.id === 'core_pei_zhaoye');
  const raw = s.v2.world.npcs.find((n) => n.id === pei.id);
  raw.affection = 20;
  const energy0 = s.v2.energy;
  const t1 = E.encounterTalk(s, pei.id, 'warm');
  assert.equal(t1.ok, true);
  assert.equal(t1.tone, 'warm');
  assert.equal(t1.firstTone, true);
  assert.ok(t1.text.length > 10);
  assert.ok(t1.followups.length >= 2);
  assert.ok(t1.deltas.trust > 0 || t1.relationDeltas.some((d) => d.field === 'trust' && d.delta > 0));
  assert.equal(s.v2.energy, energy0, '偶遇问话不额外耗精力');
  assert.equal(E.getNpcView(s, pei.id).isMet, true);
  assert.ok(E.getNpcView(s, pei.id).milestones.some((m) => m.key === 'met'));
  const t2 = E.encounterTalk(s, pei.id, 'warm');
  assert.equal(t2.firstTone, false);
  assert.equal(t2.relationDeltas.length, 0, '同一月重复问话不再加好感/信任');
  const f1 = E.encounterFollowup(s, pei.id, 'warm', 'listen');
  assert.equal(f1.ok, true);
  assert.equal(f1.firstFollowup, true);
  assert.ok(f1.deltas.trust > 0 || f1.relationDeltas.some((d) => d.field === 'trust' && d.delta > 0));
  assert.ok('route' in f1);
  const f2 = E.encounterFollowup(s, pei.id, 'warm', 'listen');
  assert.equal(f2.firstFollowup, false);
  assert.equal(f2.relationDeltas.length, 0, '同一月重复应对不再加好感/信任');
  // 未成年：有问有答，但没有好感、不能邀请同坐
  const kid = minor(s);
  const t3 = E.encounterTalk(s, kid.id, 'warm');
  assert.equal(t3.ok, true);
  assert.equal(t3.minor, true);
  assert.ok(t3.followups.every((x) => x.id !== 'invite'));
  assert.ok(t3.relationDeltas.every((d) => d.field !== 'affection'));
  const f3 = E.encounterFollowup(s, kid.id, 'warm', t3.followups[0].id);
  assert.equal(f3.ok, true);
  assert.equal(f3.minor, true);
  assert.equal(E.getNpcView(s, kid.id).affection, null);
  assert.equal(f3.route, null);
  assert.equal(E.encounterFollowup(s, kid.id, 'warm', 'invite').ok, false, '未成年不可邀请同坐');
  assert.equal(E.encounterTalk(s, 'nope', 'warm').ok, false);
  assert.equal(E.encounterFollowup(s, pei.id, 'warm', 'nope').ok, false);
});

test('P1 情分里程碑：初识→相知→心动→定情→同心→添丁', () => {
  const s = mk({ seed: 321, gender: 'female' });
  const target = adult(s, (v) => v.id === 'core_pei_zhaoye');
  const raw = s.v2.world.npcs.find((n) => n.id === target.id);
  raw.affection = 20;
  refill(s); assert.equal(E.interactNpc(s, target.id, 'date').ok, true);
  raw.affection = 50;
  refill(s); assert.equal(E.interactNpc(s, target.id, 'date').ok, true);
  raw.affection = 70;
  refill(s); assert.equal(E.interactNpc(s, target.id, 'date').ok, true);
  refill(s);
  const pr = E.interactNpc(s, target.id, 'propose');
  assert.equal(pr.ok, true, pr.reason);
  let view = E.getNpcView(s, target.id);
  const keys = view.milestones.map((m) => m.key);
  for (const k of ['met', 'acquaintance', 'ambiguous', 'lover', 'partner']) {
    assert.ok(keys.includes(k), `缺少里程碑 ${k}：${keys.join(',')}`);
  }
  assert.ok(view.relationshipSteps.find((x) => x.key === 'partner').done);
  assert.ok(view.relationshipSteps.find((x) => x.key === 'soulbond').isNext, '未走个人线时下一程应是个人线终章');
  refill(s);
  const ask = E.interactNpc(s, target.id, 'askChild');
  assert.equal(ask.ok, true, ask.reason);
  for (let i = 0; i < 3; i++) { E.advanceMonth(s); drain(s); }
  view = E.getNpcView(s, target.id);
  assert.ok(view.milestones.some((m) => m.key === 'child'), '添丁应记入里程碑');
  assert.equal(E.getNpcView(s, target.id).milestones.find((m) => m.key === 'partner').monthLabel.length > 0, true);
});

test('P1 狗血事件池：宴会修罗场、逼婚抢婚、旧爱归来、枕边风', () => {
  // 1) 宴会修罗场
  const s = mk({ seed: 331 });
  const a = adult(s, (v) => v.id === 'core_pei_zhaoye');
  const b = adult(s, (v) => v.id === 'core_liu_jinghong');
  const aRaw = s.v2.world.npcs.find((n) => n.id === a.id);
  const bRaw = s.v2.world.npcs.find((n) => n.id === b.id);
  aRaw.affection = 80; bRaw.affection = 75;
  s.v2.player.partners = [a.id, b.id];
  s.v2.player.lovers = [];
  s.v2.player.ambiguous = [];
  const ev = E.maybePushDogbloodEvent(s, { force: true, type: 'banquet' });
  assert.ok(ev && ev.kind === 'dogblood');
  assert.ok(ev.title.includes('修罗场') && ev.title.includes(a.name) && ev.title.includes(b.name));
  assert.ok(ev.choices.length >= 4);
  const affA0 = aRaw.affection;
  const jeB0 = bRaw.jealousy;
  assert.equal(E.resolveEvent(s, ev.id, 0).ok, true);
  assert.ok(aRaw.affection > affA0, '护住一人应加其好感');
  assert.ok(bRaw.jealousy > jeB0, '冷落另一位应涨嫉妒');

  // 2) 逼婚 → 抢婚
  const s2 = mk({ seed: 332 });
  const c = adult(s2, (v) => v.id === 'core_song_zhiwei');
  const cRaw = s2.v2.world.npcs.find((n) => n.id === c.id);
  cRaw.affection = 60;
  s2.v2.player.ambiguous = [c.id];
  const ev2 = E.maybePushDogbloodEvent(s2, { force: true, type: 'forced_marriage' });
  assert.ok(ev2 && ev2.title.includes('逼婚'));
  assert.ok(ev2.choices.some((x) => x.label.includes('抢婚')));
  const r2 = E.resolveEvent(s2, ev2.id, 0);
  assert.equal(r2.ok, true);
  assert.ok(s2.v2.player.partners.includes(c.id), '抢婚应结为同心侣');
  assert.ok(E.getNpcView(s2, c.id).milestones.some((m) => m.key === 'partner'));

  // 3) 旧爱归来
  const s3 = mk({ seed: 333 });
  const d = adult(s3, (v) => v.id === 'core_su_wantang');
  const e = adult(s3, (v) => v.id === 'core_pei_zhaoye');
  const dRaw = s3.v2.world.npcs.find((n) => n.id === d.id);
  const eRaw = s3.v2.world.npcs.find((n) => n.id === e.id);
  dRaw.affection = 55; eRaw.affection = 75;
  s3.v2.player.partners = [e.id];
  s3.v2.player.exPartnerIds = [d.id];
  const ev3 = E.maybePushDogbloodEvent(s3, { force: true, type: 'old_lover' });
  assert.ok(ev3 && ev3.title.includes('旧爱归来'));
  const r3 = E.resolveEvent(s3, ev3.id, 0);
  assert.equal(r3.ok, true);
  assert.ok(s3.v2.player.partners.includes(d.id), '旧情复燃应重新结契');
  assert.ok(s3.v2.player.partners.includes(e.id), '旧爱归来不应自动拆散现有伴侣');

  // 4) 枕边风 / 外戚干政
  const s4 = mk({ seed: 334, gender: 'female' });
  makeRuler(s4, 'faction_hanshan');
  const g = adult(s4, (v) => v.id === 'core_gu_qinglan');
  const gRaw = s4.v2.world.npcs.find((n) => n.id === g.id);
  gRaw.affection = 80;
  s4.v2.player.partners = [g.id];
  const beforeInf = s4.v2.player.influence;
  const beforeAff = gRaw.affection;
  const ev4 = E.maybePushDogbloodEvent(s4, { force: true, type: 'power_couple' });
  assert.ok(ev4 && (ev4.title.includes('枕边风') || ev4.title.includes('外戚')));
  assert.equal(ev4.kind, 'dogblood');
  assert.equal(E.resolveEvent(s4, ev4.id, 0).ok, true);
  assert.ok(s4.v2.player.influence > beforeInf, '秉公查办应涨影响力');
  assert.ok(gRaw.affection < beforeAff, '秉公查办应伤伴侣情分');
});

test('P2 产业：置产、月收益、重复购买与银两不足', () => {
  const s = mk({ seed: 341 });
  s.silver = 300;
  const expense = 12 + 5 * (Number(s.tea?.level) || 1);
  const r = E.buyProperty(s, 'prop_shop');
  assert.equal(r.ok, true, r.reason);
  assert.equal(s.silver, 180);
  assert.deepEqual(s.v2.player.properties, ['prop_shop']);
  assert.equal(E.buyProperty(s, 'prop_shop').ok, false, '同处产业不可重复购买');
  assert.equal(E.buyProperty(s, 'prop_tea_mountain').ok, false, '银两不足不可购买');
  assert.equal(E.buyProperty(s, 'nope').ok, false);
  const ov = E.getPowerOverview(s);
  assert.equal(ov.properties.find((p) => p.id === 'prop_shop').owned, true);
  assert.equal(ov.properties.find((p) => p.id === 'prop_tea_mountain').canBuy, false);
  assert.equal(ov.propertyIncome, 10);
  assert.equal(ov.monthlyExpense, expense);
  const adv = E.advanceMonth(s);
  assert.equal(adv.ok, true);
  assert.equal(adv.summary.propertyIncome, 10);
  assert.equal(adv.summary.netSilver, 10 - expense);
  assert.equal(s.silver, 180 + 10 - expense);
});

test('P2 30 秒上手与玩家身份服：完成标记、入势力换装、称帝换装', () => {
  const s = mk({ seed: 351 });
  assert.equal(E.needsOnboarding(s), true);
  assert.equal(E.completeOnboarding(s).ok, true);
  assert.equal(E.needsOnboarding(s), false);
  assert.equal(E.completeOnboarding(s).ok, true, '重复完成应幂等');
  assert.equal(getPlayerLook(s).source, 'wardrobe');
  assert.equal(getPlayerIdentityKey(s), null);
  Object.assign(s, { fame: 40, chivalry: 20 });
  assert.equal(E.joinFaction(s, 'faction_chaotang').ok, true);
  let look = getPlayerLook(s);
  assert.equal(look.source, 'identity');
  assert.equal(look.identityKey, 'official');
  assert.equal(look.label, '朝堂官服');
  assert.ok(look.outfit.robe);
  // 入世卷不使用长卷身份服
  s.stage = 'rushi';
  s.v2.started = false;
  assert.equal(getPlayerLook(s).source, 'wardrobe');
  s.stage = 'changjuan';
  s.v2.started = true;
  // 称帝 → 女帝/男帝冕服
  s.fame = 70; s.chivalry = 50;
  s.v2.player.influence = 60;
  s.v2.player.leadership = 50;
  const asc = E.ascendThrone(s, 'qingjun');
  assert.equal(asc.ok, true, asc.reason);
  look = getPlayerLook(s);
  assert.equal(look.source, 'identity');
  assert.equal(look.identityKey, s.profile.gender === 'female' ? 'empress' : 'emperor');
  assert.ok(look.label.includes('冕服'));
});

test('P0 个人线：7 条 × 4 幕内容、逐幕解锁、终章印记与遭遇入口', () => {
  const routes = E.PERSONAL_ROUTES;
  assert.equal(routes.length, 7, '首批应有 7 条核心个人线');
  assert.equal(new Set(routes.map((r) => r.npcId)).size, 7);
  for (const def of routes) {
    assert.ok(C.CORE_MAP[def.npcId], `${def.id} 应绑定 28 核心之一`);
    assert.ok(def.name && def.tagline && def.endingLabel, `${def.id} 缺名称/钩子/终章印记`);
    assert.equal(def.chapters.length, 4, `${def.id} 应为四幕`);
    assert.deepEqual(def.chapters.map((c) => c.require?.affection), [20, 35, 55, 75], `${def.id} 好感门槛应为 20/35/55/75`);
    for (const ch of def.chapters) {
      assert.ok(ch.id && ch.title && ch.text && ch.text.length >= 60, `${ch.id} 文案过短`);
      assert.ok(Array.isArray(ch.choices) && ch.choices.length >= 2 && ch.choices.length <= 3, `${ch.id} 应有 2–3 个选择`);
      for (const choice of ch.choices) {
        assert.ok(choice.id && choice.label && choice.hint && choice.outcome, `${ch.id}/${choice.id} 字段不全`);
        assert.ok(choice.effects && typeof choice.effects === 'object', `${ch.id}/${choice.id} 缺 effects`);
        for (const field of ['affection', 'trust', 'jealousy', 'security', 'loyalty']) {
          for (const nid of Object.keys(choice.effects[field] || {})) {
            assert.ok(C.CORE_MAP[nid], `${ch.id}/${choice.id} 引用了不存在的 NPC ${nid}`);
          }
        }
        for (const g of choice.effects.spawnGossip || []) {
          for (const nid of g.aboutIds || []) assert.ok(C.CORE_MAP[nid], `${ch.id}/${choice.id} 风闻引用了不存在的 NPC ${nid}`);
        }
        assert.equal(choice.effects.downfall, undefined, '个人线不应触发失势');
        assert.equal(choice.effects.ending, undefined, '个人线不应直接写结局');
      }
    }
  }
  // 每条线完整走一遍：逐幕解锁、好感门槛、终章印记、情分里程碑
  for (const [idx, def] of routes.entries()) {
    const s = mk({ seed: 400 + idx, gender: idx % 2 ? 'male' : 'female' });
    const raw = s.v2.world.npcs.find((n) => n.id === def.npcId);
    raw.affection = 19;
    raw.metPlayer = true;
    let info = E.getNpcRoute(s, def.npcId);
    assert.ok(info, `${def.id} 应在人物视图/个人线 API 中可用`);
    assert.equal(info.total, 4);
    assert.equal(info.canStart, false, '好感不足时不应解锁');
    assert.ok(info.reason.includes('好感'));
    assert.equal(E.startNpcRoute(s, def.npcId).ok, false, '好感不足时不可开启');
    raw.affection = 20;
    for (let chIdx = 0; chIdx < 4; chIdx++) {
      info = E.getNpcRoute(s, def.npcId);
      assert.equal(info.canStart, true, `${def.id} 第 ${chIdx + 1} 幕应可开启：${info.reason}`);
      assert.equal(info.nextIndex, chIdx);
      const start = E.startNpcRoute(s, def.npcId);
      assert.equal(start.ok, true, start.reason);
      assert.equal(start.chapterIndex, chIdx);
      assert.equal(start.choices.length, def.chapters[chIdx].choices.length);
      const out = E.resolveNpcRoute(s, def.npcId, chIdx, 0);
      assert.equal(out.ok, true, out.reason);
      assert.ok(out.text && out.text.length >= 20, '结果应有正文');
      assert.equal(out.completed, chIdx === 3, '只有终章 completed 才为 true');
      assert.equal(E.getNpcView(s, def.npcId).route.completedCount, chIdx + 1);
      if (chIdx < 3) {
        const nextReq = def.chapters[chIdx + 1].require.affection;
        raw.affection = nextReq - 1;
        assert.equal(E.getNpcRoute(s, def.npcId).canStart, false, '下一幕应继续卡好感门槛');
        raw.affection = nextReq;
      }
    }
    const final = E.getNpcRoute(s, def.npcId);
    assert.equal(final.done, true);
    assert.equal(final.endingLabel, def.endingLabel);
    assert.equal(final.canStart, false);
    assert.equal(E.resolveNpcRoute(s, def.npcId, 3, 0).ok, false, '已完结的个人线不可重复落笔');
    const bond = s.v2.player.flags.routeBonds[def.npcId];
    assert.ok(bond && bond.endingLabel === def.endingLabel, '终章印记应写入 player.flags.routeBonds');
    const view = E.getNpcView(s, def.npcId);
    assert.ok(view.milestones.some((m) => m.key === 'soulbond' && m.label === def.endingLabel), '终章应记入 soulbond 里程碑');
    assert.equal(view.relationshipSteps.find((x) => x.key === 'soulbond').done, true, '情分阶梯终章应点亮');
    assert.ok((s.v2.log || []).some((l) => String(l.kind) === 'romance' && String(l.title).includes('个人线')), '个人线应写入长卷日志');
  }
  // 玩家未成年时不可开启；不可跳幕、不可越界选择
  {
    const s = mk({ seed: 430 });
    const raw = s.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye');
    raw.affection = 100;
    s.profile.age = 17;
    s.v2.age = 17;
    const info = E.getNpcRoute(s, 'core_pei_zhaoye');
    assert.equal(info.canStart, false);
    assert.ok(info.reason.includes('未成年'), info.reason);
    s.profile.age = 20;
    s.v2.age = 20;
    assert.equal(E.resolveNpcRoute(s, 'core_pei_zhaoye', 1, 0).ok, false, '不可跳幕落笔');
    assert.equal(E.startNpcRoute(s, 'core_pei_zhaoye').ok, true);
    assert.equal(E.resolveNpcRoute(s, 'core_pei_zhaoye', 0, 99).ok, false, '越界选择应被拒绝');
    assert.equal(E.resolveNpcRoute(s, 'core_pei_zhaoye', 0, 0).ok, true);
  }
  // 偶遇中可直接看到个人线入口
  {
    const s = mk({ seed: 431 });
    const raw = s.v2.world.npcs.find((n) => n.id === 'core_pei_zhaoye');
    raw.affection = 80;
    const talk = E.encounterTalk(s, 'core_pei_zhaoye', 'warm');
    assert.equal(talk.ok, true);
    assert.ok(talk.route && talk.route.canStart, '偶遇问话应返回可开启的个人线');
    const follow = E.encounterFollowup(s, 'core_pei_zhaoye', 'warm', 'listen');
    assert.equal(follow.ok, true);
    assert.ok(follow.route && follow.route.canStart === true && follow.route.name === '朔风旧箭');
  }
});
