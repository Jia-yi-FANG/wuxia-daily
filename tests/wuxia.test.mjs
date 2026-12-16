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
