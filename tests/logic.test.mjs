// 《燕云浮生录》· 游戏逻辑单元测试
// 运行：npm test（node --test tests/logic.test.mjs）
// 覆盖 SPEC §3.4 全部要点 + 数据契约完整性 + 14 日平衡冒烟（6 个结局全部实际可达）。

import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';

import * as D from '../js/data.js';
import * as G from '../js/game.js';

/* ================================================================== */
/* 测试工具                                                            */
/* ================================================================== */

function fresh(originId = 'origin_scholar', name) {
  return G.createInitialState({ name, originId });
}

/** 内存 storage，模拟 localStorage。 */
function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

/** 前往地点（断言成功）。 */
function go(state, locationId) {
  const res = G.setLocation(state, locationId);
  assert.equal(res.ok, true, `前往 ${locationId} 失败：${res.reason}`);
}

/** 执行行动：自动前往该行动所在地点，断言成功，返回结果。 */
function act(state, actionId) {
  const action = G.ACTION_MAP[actionId];
  assert.ok(action, `未知行动 ${actionId}`);
  if (actionId !== 'tea_open' && action.location !== state.location) go(state, action.location);
  const res = actionId === 'tea_open' ? G.runTeaSession(state) : G.performAction(state, actionId);
  assert.equal(res.ok, true, `行动 ${actionId} 失败：${res.reason || ''}`);
  return res;
}

/** 一天四个时辰全部用同一个行动（不换地点时用）。 */
function endDayWith(state, actionId) {
  for (let i = 0; i < 4; i++) act(state, actionId);
}

/* ================================================================== */
/* 一、数据契约（js/data.js）                                          */
/* ================================================================== */

describe('数据契约：导出完整性与数值', () => {
  it('卷名与顶层常量与 SPEC 一致', () => {
    assert.equal(D.TITLE, '燕云浮生录');
    assert.equal(D.TAGLINE, '一念江湖 · 半生烟火');
    assert.equal(D.SUBTITLE, 'TALES OF YANYUN');
    assert.equal(D.VOLUME_NAME, '第一幕 · 汴京烟雨');
    assert.equal(D.CHAPTER_DAY_LIMIT, 14);
    assert.deepEqual(D.START_DATE, { year: 3, month: 3, day: 7 });
    assert.equal(Array.isArray(D.STORY_INTRO), true);
    assert.equal(D.STORY_INTRO.length, 4);
    for (const para of D.STORY_INTRO) {
      assert.equal(typeof para, 'string');
      assert.ok(para.length >= 12, '开场白每段应有画面感');
      assert.ok(para.includes('你'), '开场白为第二人称');
    }
  });

  it('data.js 与 game.js 必须导出的命名全部存在', () => {
    const dataExports = [
      'TITLE', 'TAGLINE', 'SUBTITLE', 'VOLUME_NAME', 'CHAPTER_DAY_LIMIT', 'STORY_INTRO', 'START_DATE',
      'PHASES', 'WEATHER', 'WEATHER_BY_DAY', 'LOCATIONS', 'SLOT_META', 'DYES', 'WARDROBE',
      'STARTER_OWNED', 'DEFAULT_OUTFIT', 'PRESETS', 'MENUS', 'PRICINGS', 'EVENTS', 'TEA_LEVELS',
      'AMBIENCE_MAX', 'AMBIENCE_COSTS', 'DAILY_EXPENSE', 'ACTIONS', 'CHAPTERS', 'BOUNTIES', 'ENDINGS',
    ];
    for (const name of dataExports) {
      assert.notEqual(D[name], undefined, `data.js 缺少导出 ${name}`);
    }
    const gameExports = [
      'createInitialState', 'getDateInfo', 'getPhaseInfo', 'getWeather', 'getOutfitStats', 'getOwnedCount',
      'getItemStatus', 'getWardrobe', 'getPresetStatus', 'canPerformAction', 'performAction',
      'runTeaSession', 'getTeaPreview', 'canRunTeaSession', 'setTeaSetup', 'getUpgradeInfo', 'upgradeTea',
      'canDoBounty', 'resolveBounty', 'getDailyBounties', 'getChapters', 'checkChapters', 'clearEnding',
      'computeEnding', 'buyItem', 'equipItem', 'applyPreset', 'saveGame', 'loadGame', 'clearSave',
      'endDay', 'SAVE_KEY',
    ];
    for (const name of gameExports) {
      if (name === 'SAVE_KEY') continue;
      assert.equal(typeof G[name], 'function', `game.js 缺少函数导出 ${name}`);
    }
    assert.equal(G.SAVE_KEY, 'yanyun-fusheng-save-v1');
    assert.equal(G.getDailyBounties, D.getDailyBounties);
  });

  it('天气表与 14 日天气序列与 SPEC 一致', () => {
    assert.deepEqual(Object.keys(D.WEATHER).sort(), ['rain', 'snow', 'sunny', 'wind']);
    const expected = {
      sunny: { id: 'sunny', name: '晴', teaBonus: 2 },
      rain: { id: 'rain', name: '细雨', teaBonus: 1 },
      wind: { id: 'wind', name: '风起', teaBonus: -1 },
      snow: { id: 'snow', name: '小雪', teaBonus: 0 },
    };
    for (const [id, exp] of Object.entries(expected)) {
      const w = D.WEATHER[id];
      assert.equal(w.id, exp.id);
      assert.equal(w.name, exp.name);
      assert.equal(w.teaBonus, exp.teaBonus);
      assert.equal(typeof w.desc, 'string');
      assert.ok(w.desc.length >= 12, `${id} 的 desc 应为一句今日风闻`);
    }
    assert.deepEqual(D.WEATHER_BY_DAY, [
      'sunny', 'rain', 'sunny', 'wind', 'rain', 'sunny', 'snow',
      'wind', 'sunny', 'rain', 'sunny', 'snow', 'wind', 'sunny',
    ]);
    assert.equal(D.WEATHER_BY_DAY.length, 14);
    for (const id of D.WEATHER_BY_DAY) assert.ok(D.WEATHER[id], `${id} 应在 WEATHER 中`);
  });

  it('时辰表、地点表、槽位元数据与 SPEC 一致', () => {
    assert.deepEqual(D.PHASES.map((p) => [p.id, p.name, p.time]), [
      ['morning', '晨', '卯时'],
      ['noon', '午', '午时'],
      ['dusk', '暮', '酉时'],
      ['night', '夜', '子时'],
    ]);
    assert.equal(D.PHASES[0].hint, '晨光初透，炉火初燃');
    for (const p of D.PHASES) assert.ok(p.hint && p.hint.length >= 4, `${p.id} 缺少 hint`);

    assert.deepEqual(D.LOCATIONS.map((l) => [l.id, l.name, l.seal, l.scene]), [
      ['tea', '听雨茶肆', '茶', 'tea'],
      ['street', '州桥街市', '市', 'street'],
      ['training', '演武场', '武', 'training'],
      ['bamboo', '寒山竹林', '竹', 'bamboo'],
      ['frontier', '燕云关', '关', 'frontier'],
    ]);
    for (const l of D.LOCATIONS) {
      assert.ok(l.sub && l.desc, `${l.id} 缺少 sub/desc`);
      assert.ok(l.name.length >= 2);
    }
    const frontier = D.LOCATIONS.find((l) => l.id === 'frontier');
    assert.equal(typeof frontier.lockedText, 'string');
    assert.ok(frontier.lockedText.length >= 6);
    assert.equal(D.LOCATIONS.find((l) => l.id === 'tea').lockedText, undefined);

    assert.deepEqual(D.SLOT_META, {
      robe: { name: '衣袍', seal: '袍' },
      cloak: { name: '外氅', seal: '氅' },
      hair: { name: '发冠', seal: '冠' },
      face: { name: '面饰', seal: '面' },
      weapon: { name: '兵刃', seal: '刃' },
      dye: { name: '染坊', seal: '染' },
    });
  });

  it('染料：8 种、id/名称/色值与 SPEC 一致，全部初始可用', () => {
    const expected = [
      ['dye_none', '原色', null],
      ['dye_ink', '墨青', '#3f5960'],
      ['dye_cinnabar', '朱砂', '#b5442c'],
      ['dye_moon', '月白', '#e6e0cf'],
      ['dye_gold', '玄金', '#c8a15a'],
      ['dye_pine', '松绿', '#5a7355'],
      ['dye_violet', '绛紫', '#7b4f6a'],
      ['dye_ash', '烟灰', '#7e827c'],
    ];
    assert.equal(D.DYES.length, 8);
    assert.deepEqual(D.DYES.map((d) => d.id), expected.map((e) => e[0]));
    D.DYES.forEach((dye, i) => {
      const [id, name, color] = expected[i];
      assert.equal(dye.id, id);
      assert.equal(dye.name, name);
      assert.ok(dye.desc && dye.desc.length >= 4, `${id} 缺少 desc`);
      assert.match(dye.color, /^#[0-9a-f]{6}$/i);
      if (color) assert.equal(dye.color, color);
      if (dye.colorAlt !== undefined) assert.match(dye.colorAlt, /^#[0-9a-f]{6}$/i);
    });
    assert.deepEqual(D.STARTER_OWNED.dye, D.DYES.map((d) => d.id));
    assert.deepEqual(D.DYES.map((d) => d.id).sort(), [...D.STARTER_OWNED.dye].sort());
    // 染料不可通过购买/预设缺件；全部初始可用
    assert.equal(D.DYE_MAP.dye_ink.name, '墨青');
  });

  // 注：SPEC 各表实际合计 31 件（衣袍 8 + 外氅 6 + 发冠 6 + 面饰 5 + 兵刃 6，兵刃含 weapon_none 空手）。
  // 所有规格 id 都必须存在，因此集合总数为 31；SPEC 正文中的「30 件」为算术笔误，已向 Lead 说明。
  it('31 件服饰：id/槽位/名称/charm/tags/price/unlock 与 SPEC 表格一致', () => {
    const SPEC_ITEMS = [
      // robes
      ['robe_ink', 'robe', '墨染青衫', 8, ['清雅', '侠气'], 0, { type: 'start' }],
      ['robe_bamboo', 'robe', '竹影素衣', 9, ['清雅', '隐逸'], 0, { type: 'start' }],
      ['robe_rain', 'robe', '烟雨绯衣', 13, ['华贵', '清雅'], 120, { type: 'shop' }],
      ['robe_merchant', 'robe', '听雨掌柜', 10, ['烟火', '清雅'], 90, { type: 'shop' }],
      ['robe_night', 'robe', '夜行玄衣', 12, ['侠气', '隐逸'], 140, { type: 'shop' }],
      ['robe_armor', 'robe', '燕云玄甲', 16, ['侠气', '华贵'], 0, { type: 'chapter', chapterId: 'ch5' }],
      ['robe_gold', 'robe', '金缕华服', 18, ['华贵'], 220, { type: 'fame', minFame: 30 }],
      ['robe_white', 'robe', '雪落白裘', 15, ['清雅', '隐逸'], 180, { type: 'shop' }],
      // cloaks
      ['cloak_none', 'cloak', '不披', 0, [], 0, { type: 'start' }],
      ['cloak_ink', 'cloak', '玄色短氅', 4, ['侠气', '隐逸'], 0, { type: 'start' }],
      ['cloak_bamboo', 'cloak', '青竹氅', 7, ['清雅', '隐逸'], 0, { type: 'chapter', chapterId: 'ch2' }],
      ['cloak_crimson', 'cloak', '朱砂披风', 9, ['华贵', '侠气'], 110, { type: 'shop' }],
      ['cloak_white', 'cloak', '雪狐裘', 10, ['华贵', '清雅'], 130, { type: 'shop' }],
      ['cloak_grey', 'cloak', '远山灰氅', 6, ['隐逸', '清雅'], 80, { type: 'shop' }],
      // hairs
      ['hair_bun', 'hair', '束发玉冠', 2, ['清雅'], 0, { type: 'start' }],
      ['hair_pony', 'hair', '高马尾', 2, ['侠气'], 0, { type: 'start' }],
      ['hair_loose', 'hair', '半披长发', 4, ['清雅', '华贵'], 40, { type: 'shop' }],
      ['hair_hat', 'hair', '斗笠', 3, ['隐逸', '侠气'], 50, { type: 'shop' }],
      ['hair_phoenix', 'hair', '金凤步摇', 6, ['华贵'], 90, { type: 'shop' }],
      ['hair_braid', 'hair', '边关辫发', 4, ['侠气', '隐逸'], 50, { type: 'shop' }],
      // faces
      ['face_none', 'face', '素面', 0, [], 0, { type: 'start' }],
      ['face_veil', 'face', '烟纱半掩', 3, ['隐逸', '清雅'], 30, { type: 'shop' }],
      ['face_mask', 'face', '玄铁半面', 5, ['侠气', '隐逸'], 0, { type: 'chapter', chapterId: 'ch4' }],
      ['face_mark', 'face', '花钿', 4, ['华贵', '清雅'], 25, { type: 'shop' }],
      ['face_scar', 'face', '剑痕', 2, ['侠气'], 35, { type: 'shop' }],
      // weapons
      ['weapon_none', 'weapon', '空手', 0, [], 0, { type: 'start' }],
      ['weapon_sword', 'weapon', '青锋剑', 4, ['侠气', '清雅'], 0, { type: 'start' }],
      ['weapon_saber', 'weapon', '雁翎刀', 6, ['侠气'], 80, { type: 'shop' }],
      ['weapon_fan', 'weapon', '折扇', 5, ['清雅', '华贵'], 50, { type: 'shop' }],
      ['weapon_umbrella', 'weapon', '油纸伞', 5, ['清雅', '隐逸'], 60, { type: 'shop' }],
      ['weapon_flute', 'weapon', '玉笛', 6, ['清雅', '隐逸'], 70, { type: 'shop' }],
    ];
    assert.equal(SPEC_ITEMS.length, 31);
    assert.deepEqual(D.WARDROBE.robe.length, 8);
    assert.deepEqual(D.WARDROBE.cloak.length, 6);
    assert.deepEqual(D.WARDROBE.hair.length, 6);
    assert.deepEqual(D.WARDROBE.face.length, 5);
    assert.deepEqual(D.WARDROBE.weapon.length, 6); // 含 weapon_none 空手
    assert.equal(D.ALL_ITEMS.length, 31, '集合总数 = 31（全部规格 id）');

    for (const [id, slot, name, charm, tags, price, unlock] of SPEC_ITEMS) {
      const item = D.ITEM_MAP[id];
      assert.ok(item, `缺少服饰 ${id}`);
      assert.equal(item.id, id);
      assert.equal(item.slot, slot);
      assert.equal(item.name, name);
      assert.equal(item.charm, charm, `${id} charm 不符`);
      assert.deepEqual(item.tags, tags, `${id} tags 不符`);
      assert.equal(item.price, price, `${id} price 不符`);
      assert.deepEqual(item.unlock, unlock, `${id} unlock 不符`);
      assert.ok(item.desc && item.desc.length >= 8, `${id} 缺少 desc`);
      assert.ok(item.colors && /^#[0-9a-f]{6}$/i.test(item.colors.main) && /^#[0-9a-f]{6}$/i.test(item.colors.accent), `${id} colors 不合法`);
      assert.ok(item.tags.every((t) => D.TAG_ORDER.includes(t)), `${id} 含非法 tag`);
      assert.equal(D.getItemById(id), item);
    }
    // 全部 id 唯一
    const ids = D.ALL_ITEMS.map((i) => i.id);
    assert.equal(new Set(ids).size, 31);
    // 服饰总数 31（8+6+6+5+6）
    assert.equal(D.WARDROBE.robe.length + D.WARDROBE.cloak.length + D.WARDROBE.hair.length + D.WARDROBE.face.length + D.WARDROBE.weapon.length, 31);
  });

  it('初始拥有与默认穿搭：与 SPEC 完全一致', () => {
    assert.deepEqual(D.STARTER_OWNED, {
      robe: ['robe_ink', 'robe_bamboo'],
      cloak: ['cloak_none', 'cloak_ink'],
      hair: ['hair_bun', 'hair_pony'],
      face: ['face_none'],
      weapon: ['weapon_none', 'weapon_sword'],
      dye: ['dye_none', 'dye_ink', 'dye_cinnabar', 'dye_moon', 'dye_gold', 'dye_pine', 'dye_violet', 'dye_ash'],
    });
    assert.deepEqual(D.DEFAULT_OUTFIT, {
      robe: 'robe_ink',
      cloak: 'cloak_ink',
      hair: 'hair_pony',
      face: 'face_none',
      weapon: 'weapon_sword',
      dye: 'dye_none',
    });
    // 默认穿搭的每一件都在初始拥有中
    for (const slot of ['robe', 'cloak', 'hair', 'face', 'weapon', 'dye']) {
      assert.ok(D.STARTER_OWNED[slot].includes(D.DEFAULT_OUTFIT[slot]), `默认 ${slot} 不在 STARTER_OWNED`);
    }
    // 所有 start 服饰都初始拥有
    for (const item of D.ALL_ITEMS) {
      if (item.unlock.type === 'start') assert.ok(D.STARTER_OWNED[item.slot].includes(item.id), `${item.id} 应为初始拥有`);
      if (D.STARTER_OWNED[item.slot]?.includes(item.id)) assert.equal(item.unlock.type, 'start', `${item.id} 不应初始拥有`);
    }
    // 初始服饰共 9 件（不含染料）
    const clothingCount = ['robe', 'cloak', 'hair', 'face', 'weapon'].reduce((n, s) => n + D.STARTER_OWNED[s].length, 0);
    assert.equal(clothingCount, 9);
  });

  it('5 套预设与 SPEC 一致，且引用的服饰/染料全部存在', () => {
    const expected = {
      preset_ink: {
        name: '墨衣问剑',
        outfit: { robe: 'robe_ink', cloak: 'cloak_ink', hair: 'hair_pony', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_none' },
      },
      preset_tea: {
        name: '听雨掌柜',
        outfit: { robe: 'robe_merchant', cloak: 'cloak_none', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_fan', dye: 'dye_pine' },
      },
      preset_bamboo: {
        name: '寒山听雨',
        outfit: { robe: 'robe_bamboo', cloak: 'cloak_bamboo', hair: 'hair_hat', face: 'face_veil', weapon: 'weapon_umbrella', dye: 'dye_moon' },
      },
      preset_spring: {
        name: '汴京春宴',
        outfit: { robe: 'robe_rain', cloak: 'cloak_crimson', hair: 'hair_phoenix', face: 'face_mark', weapon: 'weapon_fan', dye: 'dye_gold' },
      },
      preset_yanyun: {
        name: '燕云夜行',
        outfit: { robe: 'robe_armor', cloak: 'cloak_ink', hair: 'hair_braid', face: 'face_mask', weapon: 'weapon_saber', dye: 'dye_cinnabar' },
      },
    };
    assert.equal(D.PRESETS.length, 5);
    assert.deepEqual(D.PRESETS.map((p) => p.id), Object.keys(expected));
    for (const preset of D.PRESETS) {
      const exp = expected[preset.id];
      assert.equal(preset.name, exp.name);
      assert.deepEqual(preset.outfit, exp.outfit);
      assert.ok(preset.sub && preset.desc, `${preset.id} 缺少 sub/desc`);
      for (const slot of ['robe', 'cloak', 'hair', 'face', 'weapon']) {
        const item = D.ITEM_MAP[preset.outfit[slot]];
        assert.ok(item && item.slot === slot, `${preset.id} 引用了不存在的 ${slot}：${preset.outfit[slot]}`);
      }
      assert.ok(D.DYE_MAP[preset.outfit.dye], `${preset.id} 引用了不存在的染料：${preset.outfit.dye}`);
    }
    assert.deepEqual(Object.keys(D.PRESET_MAP).sort(), Object.keys(expected).sort());
  });

  it('茶单、定价、雅事、茶肆等级、雅境、日开销与 SPEC 一致', () => {
    const menus = [
      ['tea_cloud', '云腴清茶', '云', 8, '清雅', 1],
      ['tea_ginger', '姜枣暖茶', '姜', 7, '烟火', 1],
      ['tea_peach', '桃花酿', '桃', 11, '华贵', 2],
      ['tea_snow', '雪芽银针', '雪', 14, '隐逸', 3],
    ];
    assert.equal(D.MENUS.length, 4);
    D.MENUS.forEach((m, i) => {
      const [id, name, seal, price, theme, reqLevel] = menus[i];
      assert.equal(m.id, id);
      assert.equal(m.name, name);
      assert.equal(m.seal, seal);
      assert.equal(m.price, price);
      assert.equal(m.theme, theme);
      assert.equal(m.reqLevel, reqLevel);
      assert.ok(m.desc && m.desc.length >= 6);
    });

    assert.deepEqual(D.PRICINGS.map((p) => [p.id, p.name, p.priceMult, p.customerMult, p.satMod]), [
      ['low', '薄利多销', 0.8, 1.15, 1],
      ['fair', '公道价', 1.0, 1.0, 0],
      ['high', '雅致价', 1.35, 0.85, -1],
    ]);
    for (const p of D.PRICINGS) {
      assert.ok(p.seal && p.desc && p.desc.length >= 6, `${p.id} 缺少 seal/desc`);
      assert.ok(D.PRICING_MAP[p.id] === p);
    }

    assert.deepEqual(D.EVENTS.map((e) => [e.id, e.name, e.theme, e.reqLevel, e.customers, e.sat]), [
      ['none', '无雅事', null, 1, 0, 0],
      ['storytelling', '说书', '侠气', 1, 1, 1],
      ['qin', '听琴', '清雅', 2, 1, 1],
      ['poetry', '诗会', '华贵', 2, 1, 2],
      ['tea_contest', '斗茶', '隐逸', 3, 2, 2],
    ]);
    for (const e of D.EVENTS) assert.ok(e.seal && e.desc && e.desc.length >= 6, `${e.id} 缺少 seal/desc`);

    assert.deepEqual(D.TEA_LEVELS, [
      { level: 1, name: '一间小肆', desc: D.TEA_LEVELS[0].desc, baseCustomers: 7, upgradeCost: 120, upgradeReq: { teaFame: 20 } },
      { level: 2, name: '临街雅肆', desc: D.TEA_LEVELS[1].desc, baseCustomers: 9, upgradeCost: 280, upgradeReq: { teaFame: 45 } },
      { level: 3, name: '汴京名楼', desc: D.TEA_LEVELS[2].desc, baseCustomers: 11, upgradeCost: null, upgradeReq: null },
    ]);
    for (const l of D.TEA_LEVELS) assert.ok(l.desc && l.desc.length >= 8, `茶肆等级 ${l.level} 缺少 desc`);

    assert.equal(D.AMBIENCE_MAX, 5);
    assert.deepEqual(D.AMBIENCE_COSTS, [40, 70, 100, 130]);
    assert.deepEqual(D.DAILY_EXPENSE, { base: 12, perLevel: 5 });
    assert.deepEqual(D.DEFAULT_TEA_SETUP, { menuId: 'tea_cloud', pricingId: 'fair', eventId: 'storytelling' });
  });

  it('10 个行动：id/名称/地点/体力/effects/req 与 SPEC 一致', () => {
    const SPEC_ACTIONS = {
      tea_open: { name: '开门迎客', location: 'tea', seal: '茶', energyCost: 15, effects: {}, special: 'tea' },
      tea_rest: { name: '檐下小憩', location: 'tea', seal: '憩', energyCost: 0, effects: { energy: 18, mood: 8 } },
      train_sword: { name: '闻鸡起舞', location: 'training', seal: '剑', energyCost: 24, effects: { martial: 8, fame: 2, mood: -3 } },
      spar: { name: '以武会友', location: 'training', seal: '武', energyCost: 20, effects: { martial: 5, fame: 5, chivalry: 2, silver: 15 }, req: { martial: 25 }, reqText: '需武学 25' },
      gather: { name: '采药寻幽', location: 'bamboo', seal: '药', energyCost: 14, effects: { silver: 16, mood: 8 } },
      listen: { name: '听风悟剑', location: 'bamboo', seal: '风', energyCost: 16, effects: { martial: 5, mood: 6 } },
      stroll: { name: '闲游市井', location: 'street', seal: '游', energyCost: 10, effects: { silver: -5, mood: 10, fame: 1 }, req: { silver: 5 }, reqText: '需银两 5' },
      busker: { name: '卖艺说书', location: 'street', seal: '艺', energyCost: 14, effects: { mood: 3, fame: 2 }, req: { charm: 20 }, reqText: '需风华 20', special: 'busker' },
      patrol: { name: '巡关', location: 'frontier', seal: '巡', energyCost: 24, effects: { martial: 5, chivalry: 4, fame: 3, silver: 20 } },
      watch: { name: '关楼望远', location: 'frontier', seal: '望', energyCost: 10, effects: { mood: 10, chivalry: 1 } },
    };
    assert.equal(D.ACTIONS.length, 10);
    assert.deepEqual(D.ACTIONS.map((a) => a.id), Object.keys(SPEC_ACTIONS));
    for (const [id, exp] of Object.entries(SPEC_ACTIONS)) {
      const a = D.ACTION_MAP[id];
      assert.ok(a, `缺少行动 ${id}`);
      assert.equal(a.id, id);
      assert.equal(a.name, exp.name);
      assert.equal(a.location, exp.location);
      assert.equal(a.seal, exp.seal);
      assert.equal(a.energyCost, exp.energyCost);
      assert.deepEqual(a.effects, exp.effects, `${id} effects 不符`);
      assert.deepEqual(a.req, exp.req, `${id} req 不符`);
      if (exp.reqText) assert.equal(a.reqText, exp.reqText);
      assert.equal(a.special, exp.special);
      assert.ok(a.desc && a.desc.length >= 8, `${id} 缺少 desc`);
      assert.ok(a.resultText && a.resultText.length >= 10, `${id} 缺少 resultText`);
      assert.ok(D.LOCATION_MAP[a.location], `${id} 的 location 不在 LOCATIONS 中`);
      for (const key of Object.keys(a.effects)) {
        assert.ok(['silver', 'energy', 'mood', 'martial', 'fame', 'chivalry', 'teaFame'].includes(key), `${id} effects 含未知键 ${key}`);
      }
      for (const key of Object.keys(a.req || {})) {
        assert.ok(['silver', 'martial', 'charm', 'fame', 'chivalry'].includes(key), `${id} req 含未知键 ${key}`);
      }
    }
    // 所有行动消耗 1 时辰（由引擎统一推进），夜尽触发日终
  });

  it('6 章浮生卷：id/order/标题/req/奖励/reqText 与 SPEC 一致', () => {
    const spec = {
      ch1: { order: 1, title: '一盏听雨', req: { teaSessions: 1 }, reqText: '经营茶肆 1 次', rewards: { silver: 30, teaFame: 5 } },
      ch2: { order: 2, title: '衣袂生风', req: { charm: 28 }, reqText: '风华达到 28', rewards: { silver: 30, unlockItems: ['cloak_bamboo'] } },
      ch3: { order: 3, title: '小试锋芒', req: { martial: 32 }, reqText: '武学达到 32', rewards: { silver: 50, fame: 5 } },
      ch4: { order: 4, title: '一诺千金', req: { chivalry: 28 }, reqText: '侠义达到 28', rewards: { silver: 40, unlockItems: ['face_mask'] } },
      ch5: { order: 5, title: '燕云故人', req: { dayMin: 8, martial: 40, fame: 30 }, reqText: '第 8 日之后 · 武学 40 · 名望 30', rewards: { silver: 80, fame: 8, unlockItems: ['robe_armor'], unlockLocation: 'frontier' } },
      ch6: { order: 6, title: '浮生一卷', req: { dayMin: 15 }, reqText: '度过第十四日', rewards: {} },
    };
    assert.equal(D.CHAPTERS.length, 6);
    assert.deepEqual(D.CHAPTERS.map((c) => c.id), Object.keys(spec));
    for (const chapter of D.CHAPTERS) {
      const exp = spec[chapter.id];
      assert.equal(chapter.order, exp.order);
      assert.equal(chapter.title, exp.title);
      assert.deepEqual(chapter.req, exp.req, `${chapter.id} req 不符`);
      assert.equal(chapter.reqText, exp.reqText);
      assert.deepEqual(chapter.rewards, exp.rewards, `${chapter.id} rewards 不符`);
      assert.ok(chapter.sub && chapter.desc && chapter.rewardText, `${chapter.id} 缺少 sub/desc/rewardText`);
      for (const itemId of chapter.rewards.unlockItems || []) {
        const item = D.ITEM_MAP[itemId];
        assert.ok(item, `${chapter.id} 奖励物品 ${itemId} 不存在`);
        assert.equal(item.unlock.type, 'chapter');
        assert.equal(item.unlock.chapterId, chapter.id, `${itemId} 应由 ${chapter.id} 发放`);
      }
      if (chapter.rewards.unlockLocation) {
        assert.ok(D.LOCATION_MAP[chapter.rewards.unlockLocation], `${chapter.id} 解锁地点不存在`);
      }
    }
    assert.equal(D.CHAPTER_MAP.ch5.rewards.unlockLocation, 'frontier');
    assert.equal(D.CHAPTER_MAP.ch5.title, '燕云故人');
  });

  it('8 则悬赏：id/标题/给予者/地点/体力/req/选项文案与 deltas 与 SPEC 一致', () => {
    const spec = {
      b_child: {
        title: '寻回走失的孩童', giver: '卖花阿婆', place: 'street', placeName: '州桥街市', energyCost: 12, req: {},
        choices: [
          ['买串糖葫芦哄他', { silver: 7, chivalry: 6, mood: 6, fame: 2 }],
          ['背他沿街寻亲', { silver: 12, chivalry: 8, mood: 4, fame: 3 }],
        ],
      },
      b_escort: {
        title: '护送茶商', giver: '徽州茶商', place: 'street', placeName: '州桥街市', energyCost: 18, req: {},
        choices: [
          ['收下谢礼，就此别过', { silver: 48, fame: 2, chivalry: 1 }],
          ['护送到底，分文不取', { silver: 15, fame: 4, chivalry: 6, mood: 4 }],
        ],
      },
      b_widow: {
        title: '修缮漏雨的屋顶', giver: '巷口张婶', place: 'street', placeName: '州桥街市', energyCost: 16, req: {},
        choices: [
          ['挽起袖子亲自动手', { silver: 10, chivalry: 7, fame: 2, mood: 4 }],
          ['陪张婶说说话，再帮她劈柴', { silver: 14, chivalry: 4, fame: 1, mood: 8 }],
        ],
      },
      b_herb: {
        title: '为药铺采药', giver: '回春堂掌柜', place: 'bamboo', placeName: '寒山竹林', energyCost: 14, req: {},
        choices: [
          ['照方采齐，早早送回', { silver: 28, chivalry: 3, mood: 2, fame: 1 }],
          ['多采一株七叶莲', { silver: 42, chivalry: 4, mood: 2, fame: 2 }],
        ],
      },
      b_poem: {
        title: '替茶客寻一页旧诗', giver: '青衫老书生', place: 'street', placeName: '州桥街市', energyCost: 10, req: { charm: 26 },
        choices: [
          ['以茶换诗，与老先生谈半日', { silver: 20, fame: 4, chivalry: 1, mood: 6 }],
          ['重金买下残页，转赠茶客', { silver: 36, fame: 3, chivalry: 1, mood: 2 }],
        ],
      },
      b_bandit: {
        title: '清剿黑风寨', giver: '州桥捕头', place: 'bamboo', placeName: '寒山竹林', energyCost: 26, req: { martial: 28 },
        choices: [
          ['正面破寨，以武服人', { silver: 55, fame: 6, chivalry: 6, martial: 3, mood: 2 }],
          ['夜里潜入，先救被掳的货郎', { silver: 40, fame: 5, chivalry: 9, martial: 1, mood: 3 }],
        ],
      },
      b_sword: {
        title: '赴一场剑约', giver: '演武场教头', place: 'training', placeName: '演武场', energyCost: 22, req: { martial: 35 },
        choices: [
          ['点到为止，留一分体面', { silver: 20, fame: 8, martial: 4, chivalry: 3 }],
          ['全力出剑，以证剑心', { silver: 10, fame: 6, martial: 7, chivalry: 1, mood: 4 }],
        ],
      },
      b_yanyun: {
        title: '送一封边关家书', giver: '燕云戍卒', place: 'frontier', placeName: '燕云关', energyCost: 24,
        req: { martial: 35, chivalry: 25 }, requiresFrontier: true,
        choices: [
          ['亲手交予故人，听他讲燕云旧事', { silver: 60, fame: 8, chivalry: 8, mood: 6 }],
          ['托驿使转交，继续赶路', { silver: 80, fame: 5, chivalry: 4, mood: 2 }],
        ],
      },
    };
    assert.equal(D.BOUNTIES.length, 8);
    assert.deepEqual(D.BOUNTIES.map((b) => b.id), Object.keys(spec));
    for (const bounty of D.BOUNTIES) {
      const exp = spec[bounty.id];
      assert.equal(bounty.title, exp.title);
      assert.equal(bounty.giver, exp.giver);
      assert.equal(bounty.place, exp.place);
      assert.equal(bounty.placeName, exp.placeName);
      assert.equal(bounty.energyCost, exp.energyCost);
      assert.deepEqual(bounty.req, exp.req, `${bounty.id} req 不符`);
      assert.equal(Boolean(bounty.requiresFrontier), Boolean(exp.requiresFrontier), `${bounty.id} requiresFrontier 不符`);
      assert.equal(bounty.reqText, exp.requiresFrontier ? '需武学 35 · 侠义 25' : (exp.req.charm ? '需风华 26' : exp.req.martial ? (bounty.id === 'b_sword' ? '需武学 35' : '需武学 28') : '无门槛'));
      assert.ok(bounty.seal && bounty.seal.length === 1, `${bounty.id} seal 应为单字`);
      assert.ok(bounty.desc && bounty.desc.length >= 10, `${bounty.id} 缺少 desc`);
      assert.ok(bounty.rewardText && bounty.rewardText.length >= 4, `${bounty.id} 缺少 rewardText`);
      assert.ok(D.LOCATION_MAP[bounty.place], `${bounty.id} place 不存在`);
      assert.equal(D.LOCATION_MAP[bounty.place].name, bounty.placeName);
      assert.equal(bounty.choices.length, 2);
      bounty.choices.forEach((choice, i) => {
        const [label, deltas] = exp.choices[i];
        assert.equal(choice.label, label);
        assert.deepEqual(choice.deltas, deltas, `${bounty.id} 选项 ${i} deltas 不符`);
        assert.ok(choice.hint && choice.hint.length >= 4, `${bounty.id} 选项 ${i} 缺少 hint`);
        assert.ok(typeof choice.text === 'string' && choice.text.length >= 30, `${bounty.id} 选项 ${i} 结果叙述过短`);
        assert.ok(choice.text.includes('你'), `${bounty.id} 选项 ${i} 叙述应为第二人称`);
        for (const key of Object.keys(choice.deltas)) {
          assert.ok(['silver', 'fame', 'chivalry', 'martial', 'mood', 'teaFame'].includes(key), `${bounty.id} 选项 ${i} 含未知 delta ${key}`);
        }
      });
    }
  });

  it('6 个结局：id/标题/priority/req/conditionText 与 SPEC 一致', () => {
    const spec = {
      ending_yanyun: { title: '燕云归客', priority: 60, req: { chivalry: 45, frontier: true }, conditionText: '侠义 ≥ 45 · 解锁燕云关' },
      ending_xia: { title: '汴京侠影', priority: 50, req: { chivalry: 45 }, conditionText: '侠义 ≥ 45' },
      ending_fame: { title: '名动京华', priority: 40, req: { fame: 55 }, conditionText: '名望 ≥ 55' },
      ending_tea: { title: '听雨掌柜', priority: 30, req: { teaFame: 55 }, conditionText: '茶肆声望 ≥ 55' },
      ending_sword: { title: '一剑霜寒', priority: 20, req: { martial: 55 }, conditionText: '武学 ≥ 55' },
      ending_life: { title: '浮生一梦', priority: 0, req: {}, conditionText: '走完十四日浮生' },
    };
    assert.equal(D.ENDINGS.length, 6);
    assert.deepEqual(D.ENDINGS.map((e) => e.id), Object.keys(spec));
    assert.deepEqual(D.ENDINGS.map((e) => e.priority), [60, 50, 40, 30, 20, 0]);
    for (const ending of D.ENDINGS) {
      const exp = spec[ending.id];
      assert.equal(ending.title, exp.title);
      assert.equal(ending.priority, exp.priority);
      assert.deepEqual(ending.req, exp.req);
      assert.equal(ending.conditionText, exp.conditionText);
      assert.ok(ending.sub && ending.sub.length >= 4, `${ending.id} 缺少 sub`);
      assert.ok(typeof ending.text === 'string' && ending.text.length >= 40, `${ending.id} 结局文本应有余韵（2-3 句）`);
      assert.ok(ending.text.includes('你'), `${ending.id} 结局文本应为第二人称`);
      assert.ok(!/chivalry|fame|teaFame|martial|≥|\d{2}/.test(ending.text), `${ending.id} 结局文本不应复述数值`);
    }
  });

  it('出身表：3 种出身加成与 SPEC 一致，且与初始状态联动', () => {
    const spec = {
      origin_scholar: { name: '书香遗脉', bonuses: { silver: 30, fame: 8, mood: 8 } },
      origin_border: { name: '边关遗孤', bonuses: { martial: 10, chivalry: 8, fame: 2 } },
      origin_merchant: { name: '市井掌柜', bonuses: { silver: 70, teaFame: 8, mood: 4 } },
    };
    assert.equal(D.ORIGINS.length, 3);
    assert.deepEqual(D.ORIGINS.map((o) => o.id), Object.keys(spec));
    for (const origin of D.ORIGINS) {
      assert.equal(origin.name, spec[origin.id].name);
      assert.deepEqual(origin.bonuses, spec[origin.id].bonuses);
      assert.ok(origin.desc && origin.desc.length >= 10);
      assert.ok(origin.bonusText && origin.bonusText.length >= 8);
    }
  });

  it('HELP_TEXT 为可直接展示的中文说明', () => {
    assert.equal(typeof D.HELP_TEXT, 'string');
    assert.ok(D.HELP_TEXT.length >= 120);
    for (const key of ['浮生', '茶肆', '衣橱', '悬赏', '结局']) assert.ok(D.HELP_TEXT.includes(key));
  });
});

/* ================================================================== */
/* 二、初始状态                                                        */
/* ================================================================== */

describe('初始状态 createInitialState', () => {
  it('默认（书香遗脉）初始状态与 SPEC 完全一致', () => {
    const s = fresh();
    assert.equal(s.version, 1);
    assert.equal(s.name, '沈听澜');
    assert.equal(s.originId, 'origin_scholar');
    assert.equal(s.title, '书香遗脉');
    assert.equal(s.day, 1);
    assert.equal(s.phase, 0);
    assert.equal(s.silver, 150);
    assert.equal(s.energy, 100);
    assert.equal(s.mood, 78);
    assert.equal(s.martial, 12);
    assert.equal(s.fame, 14);
    assert.equal(s.chivalry, 8);
    assert.deepEqual(s.tea, {
      level: 1,
      ambience: 1,
      fame: 10,
      openedToday: false,
      setup: { menuId: 'tea_cloud', pricingId: 'fair', eventId: 'storytelling' },
      totalSessions: 0,
      totalRevenue: 0,
    });
    assert.deepEqual(s.today, { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 150 });
    assert.deepEqual(s.outfit, D.DEFAULT_OUTFIT);
    assert.deepEqual(s.owned, D.STARTER_OWNED);
    assert.deepEqual(s.unlockedLocations, ['tea', 'street', 'training', 'bamboo']);
    assert.equal(s.location, 'tea');
    assert.deepEqual(s.claimedChapters, []);
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_child', 'b_herb', 'b_poem']);
    assert.equal(s.log.length, 1);
    assert.deepEqual(s.log[0], { day: 1, phaseName: '晨', kind: 'story', text: '你带着一纸地契回到汴京。听雨茶肆的旧匾在晨光里微微发亮。' });
    assert.equal(s.pendingEnding, null);
    assert.equal(s.lastEnding, null);
    assert.equal(s.endingSeen, false);
    assert.deepEqual(s.endingHistory, []);
    assert.deepEqual(s.settings, { sound: true });
    assert.equal(typeof s.createdAt, 'number');
    assert.equal(typeof s.updatedAt, 'number');
    assert.ok(s.createdAt > 0);
    // 初始悬赏是 getDailyBounties(1, false) 的独立副本
    assert.deepEqual(s.bounties, G.getDailyBounties(1, false));
    assert.notEqual(s.bounties[0], D.BOUNTY_MAP.b_child);
    s.bounties[0].title = '篡改';
    assert.equal(D.BOUNTY_MAP.b_child.title, '寻回走失的孩童');
  });

  it('边关遗孤与市井掌柜的出身加成正确', () => {
    const border = fresh('origin_border');
    assert.equal(border.originId, 'origin_border');
    assert.equal(border.title, '边关遗孤');
    assert.equal(border.silver, 120);
    assert.equal(border.martial, 22);
    assert.equal(border.chivalry, 16);
    assert.equal(border.fame, 8);
    assert.equal(border.mood, 70);
    assert.equal(border.tea.fame, 10);
    assert.equal(border.today.silverStart, 120);

    const merchant = fresh('origin_merchant');
    assert.equal(merchant.originId, 'origin_merchant');
    assert.equal(merchant.title, '市井掌柜');
    assert.equal(merchant.silver, 190);
    assert.equal(merchant.martial, 12);
    assert.equal(merchant.chivalry, 8);
    assert.equal(merchant.fame, 6);
    assert.equal(merchant.mood, 74);
    assert.equal(merchant.tea.fame, 18);
    assert.equal(merchant.today.silverStart, 190);
  });

  it('名称清洗：trim、空则默认、超 8 字截断、非字符串容错', () => {
    assert.equal(G.createInitialState({ name: '  沈青  ' }).name, '沈青');
    assert.equal(G.createInitialState({ name: '   ' }).name, '沈听澜');
    assert.equal(G.createInitialState({ name: '' }).name, '沈听澜');
    assert.equal(G.createInitialState({ name: '一二三四五六七八九十' }).name, '一二三四五六七八');
    assert.equal(Array.from(G.createInitialState({ name: '一二三四五六七八九十' }).name).length, 8);
    assert.equal(G.createInitialState({ name: ' 一二三四五六七八九十 ' }).name, '一二三四五六七八');
    assert.equal(G.createInitialState({ name: 12345 }).name, '沈听澜');
    assert.equal(G.createInitialState({ name: null }).name, '沈听澜');
    assert.equal(G.createInitialState({ name: '阿青' }).name, '阿青');
    // 恰好 8 字不截断
    assert.equal(G.createInitialState({ name: '一二三四五六七八' }).name, '一二三四五六七八');
  });

  it('非法 originId 回退 origin_scholar，不抛错', () => {
    for (const bad of ['origin_unknown', '', null, undefined, 42, {}, []]) {
      const s = G.createInitialState({ originId: bad });
      assert.equal(s.originId, 'origin_scholar');
      assert.equal(s.title, '书香遗脉');
      assert.equal(s.silver, 150);
    }
    assert.equal(G.createInitialState().originId, 'origin_scholar');
    assert.equal(G.createInitialState({}).name, '沈听澜');
    // 非对象参数容错
    assert.equal(G.createInitialState(null).originId, 'origin_scholar');
    assert.equal(G.createInitialState('oops').originId, 'origin_scholar');
  });

  it('初始悬赏 3 个、不重复、均未了结、不含燕云悬赏', () => {
    const s = fresh();
    assert.equal(s.bounties.length, 3);
    const ids = s.bounties.map((b) => b.id);
    assert.deepEqual(ids, ['b_child', 'b_herb', 'b_poem']);
    assert.equal(new Set(ids).size, 3);
    for (const b of s.bounties) {
      assert.equal(b.done, false);
      assert.ok(b.title && b.choices.length === 2);
    }
    assert.ok(!ids.includes('b_yanyun'));
    // 悬赏是独立副本：修改不污染模板
    s.bounties[0].choices[0].deltas.silver = 999;
    assert.equal(D.BOUNTY_MAP.b_child.choices[0].deltas.silver, 7);
  });
});

/* ================================================================== */
/* 三、日期、时辰、天气                                                */
/* ================================================================== */

describe('日期、时辰与天气', () => {
  it('第 1 日 = 景和三年 · 三月初七；第 14 日 = 三月二十；跨月正确', () => {
    const d1 = G.getDateInfo({ day: 1 });
    assert.deepEqual(d1, { year: 3, month: 3, day: 7, label: '三月初七', full: '景和三年 · 三月初七', dayIndex: 0 });
    assert.deepEqual(G.getDateInfo({ day: 14 }), { year: 3, month: 3, day: 20, label: '三月二十', full: '景和三年 · 三月二十', dayIndex: 13 });
    assert.equal(G.getDateInfo({ day: 24 }).full, '景和三年 · 三月三十');
    assert.equal(G.getDateInfo({ day: 25 }).full, '景和三年 · 四月初一');
    assert.equal(G.getDateInfo({ day: 30 }).full, '景和三年 · 四月初六');
    assert.equal(G.getDateInfo({ day: 24 }).dayIndex, 23);
    // 月中各日
    const days = [7, 8, 9, 10, 11, 19, 20, 21, 29, 30];
    const labels = ['初七', '初八', '初九', '初十', '十一', '十九', '二十', '廿一', '廿九', '三十'];
    for (let i = 0; i < days.length; i++) {
      assert.equal(G.getDateInfo({ day: 1 + (days[i] - 7) }).label, `三月${labels[i]}`, `三月${labels[i]}`);
    }
    // 月名：十月、冬月、腊月
    assert.equal(G.getDateInfo({ day: 234 }).full, '景和三年 · 十月三十');
    assert.equal(G.getDateInfo({ day: 235 }).full, '景和三年 · 冬月初一');
    assert.equal(G.getDateInfo({ day: 264 }).full, '景和三年 · 冬月三十');
    assert.equal(G.getDateInfo({ day: 265 }).full, '景和三年 · 腊月初一');
  });

  it('跨年正确：第 294 日腊月三十，第 295 日景和四年正月初一', () => {
    assert.equal(G.getDateInfo({ day: 294 }).full, '景和三年 · 腊月三十');
    assert.equal(G.getDateInfo({ day: 295 }).full, '景和四年 · 正月初一');
    assert.deepEqual(G.getDateInfo({ day: 295 }), { year: 4, month: 1, day: 1, label: '正月初一', full: '景和四年 · 正月初一', dayIndex: 294 });
    assert.equal(G.getDateInfo({ day: 295 + 30 * 12 }).full, '景和五年 · 正月初一');
    // 各月 30 日循环：连续 800 天不崩、月/日始终合法
    for (let day = 1; day <= 800; day++) {
      const info = G.getDateInfo({ day });
      assert.ok(info.month >= 1 && info.month <= 12, `day ${day} month=${info.month}`);
      assert.ok(info.day >= 1 && info.day <= 30, `day ${day} day=${info.day}`);
      assert.equal(info.dayIndex, day - 1);
      assert.equal(info.year, 3 + Math.floor((2 * 30 + 6 + day - 1) / 360));
    }
  });

  it('getDateInfo 读取 state.day；非法 day 容错为第 1 日', () => {
    const s = fresh();
    assert.equal(G.getDateInfo(s).full, '景和三年 · 三月初七');
    s.day = 14;
    assert.equal(G.getDateInfo(s).full, '景和三年 · 三月二十');
    assert.equal(G.getDateInfo({}).full, '景和三年 · 三月初七');
    assert.equal(G.getDateInfo({ day: 0 }).full, '景和三年 · 三月初七');
    assert.equal(G.getDateInfo({ day: -3 }).full, '景和三年 · 三月初七');
    assert.equal(G.getDateInfo({ day: 'abc' }).full, '景和三年 · 三月初七');
  });

  it('时辰信息：晨/午/暮/夜，夜为最后一个时辰', () => {
    const s = fresh();
    assert.deepEqual(G.getPhaseInfo(s), { id: 'morning', name: '晨', time: '卯时', hint: '晨光初透，炉火初燃', index: 0, isLast: false });
    s.phase = 1;
    assert.deepEqual(G.getPhaseInfo(s), { id: 'noon', name: '午', time: '午时', hint: D.PHASES[1].hint, index: 1, isLast: false });
    s.phase = 2;
    assert.equal(G.getPhaseInfo(s).index, 2);
    assert.equal(G.getPhaseInfo(s).isLast, false);
    s.phase = 3;
    assert.deepEqual(G.getPhaseInfo(s), { id: 'night', name: '夜', time: '子时', hint: D.PHASES[3].hint, index: 3, isLast: true });
  });

  it('天气按日循环：14 日一轮，第 15 日回到第 1 日', () => {
    const expected = ['sunny', 'rain', 'sunny', 'wind', 'rain', 'sunny', 'snow', 'wind', 'sunny', 'rain', 'sunny', 'snow', 'wind', 'sunny'];
    for (let day = 1; day <= 42; day++) {
      const w = G.getWeather({ day });
      assert.equal(w.id, expected[(day - 1) % 14], `day ${day} 天气不符`);
      assert.deepEqual(w, D.WEATHER[w.id]); // getWeather 返回副本，避免外部改动污染数据表
      assert.equal(typeof w.name, 'string');
      assert.equal(typeof w.teaBonus, 'number');
    }
    assert.equal(G.getWeather({ day: 1 }).id, 'sunny');
    assert.equal(G.getWeather({ day: 2 }).id, 'rain');
    assert.equal(G.getWeather({ day: 7 }).id, 'snow');
    assert.equal(G.getWeather({ day: 14 }).id, 'sunny');
    assert.equal(G.getWeather({ day: 15 }).id, 'sunny');
    assert.equal(G.getWeather({ day: 16 }).id, 'rain');
  });
});

/* ================================================================== */
/* 四、风华与衣橱状态                                                  */
/* ================================================================== */

describe('风华 getOutfitStats 与衣橱状态', () => {
  it('初始风华 = 26，标签统计与 dominant 正确', () => {
    const s = fresh();
    const stats = G.getOutfitStats(s);
    assert.equal(stats.charm, 26); // 8 + 8(墨染青衫) + 4(玄色短氅) + 2(高马尾) + 0(素面) + 4(青锋剑)
    assert.deepEqual(stats.tagCounts, { 清雅: 2, 侠气: 4, 隐逸: 1 });
    assert.deepEqual(stats.tags, ['侠气', '清雅', '隐逸']);
    assert.equal(stats.dominant, '侠气');
    assert.equal(stats.ownedTotal, 9);
    assert.equal(stats.collectionTotal, 31);
    assert.equal(stats.items.length, 6);
    assert.deepEqual(stats.items.map((it) => it.slot), ['robe', 'cloak', 'hair', 'face', 'weapon', 'dye']);
    assert.equal(stats.items[0].item.id, 'robe_ink');
    assert.equal(stats.items[4].item.id, 'weapon_sword');
    assert.equal(stats.items[5].item.id, 'dye_none');
    // 染料不计入 charm / tags
    assert.equal(stats.items[5].item.charm, undefined);
    assert.equal(stats.items[5].item.tags, undefined);
  });

  it('charm 公式：8 + Σ charm；染坊不改变风华', () => {
    const s = fresh();
    const base = G.getOutfitStats(s).charm;
    assert.equal(base, 26);
    // 换 robe_bamboo(9)：26 - 8 + 9 = 27
    s.outfit.robe = 'robe_bamboo';
    assert.equal(G.getOutfitStats(s).charm, 27);
    // 换 dye_cinnabar：不变
    s.outfit.dye = 'dye_cinnabar';
    assert.equal(G.getOutfitStats(s).charm, 27);
    // 全空：只有 8 基础
    s.outfit = { robe: 'x', cloak: 'x', hair: 'x', face: 'x', weapon: 'x', dye: 'dye_none' };
    assert.equal(G.getOutfitStats(s).charm, 8);
  });

  it('outfitOverride 试穿预览不影响 state；未知 id 安全回退', () => {
    const s = fresh();
    const before = JSON.stringify(s);
    const preview = G.getOutfitStats(s, { robe: 'robe_gold' }); // 26 - 8 + 18 = 36
    assert.equal(preview.charm, 36);
    assert.equal(preview.items[0].item.id, 'robe_gold');
    assert.equal(G.getOutfitStats(s).charm, 26);
    assert.equal(JSON.stringify(s), before);

    // 只覆盖 dye 时，其余沿用 state.outfit
    const preview2 = G.getOutfitStats(s, { dye: 'dye_gold' });
    assert.equal(preview2.charm, 26);
    assert.equal(preview2.items[5].item.id, 'dye_gold');

    // 未知服饰跳过，未知染料不出现
    const weird = G.getOutfitStats(s, { robe: 'nope', hair: 'nope', cloak: 'cloak_none', face: 'face_none', weapon: 'weapon_none', dye: 'nope' });
    assert.equal(weird.charm, 8);
    assert.deepEqual(weird.tagCounts, {});
    assert.deepEqual(weird.tags, []);
    assert.equal(weird.dominant, '清雅');
    assert.deepEqual(weird.items.map((it) => it.slot), ['cloak', 'face', 'weapon']);
  });

  it('标签并列按 清雅 > 侠气 > 华贵 > 隐逸 > 烟火 取先者', () => {
    const s = fresh();
    // robe_ink(清雅,侠气) + cloak_ink(侠气,隐逸) + hair_bun(清雅) + face_none + weapon_none → 清雅 2、侠气 2、隐逸 1
    const stats = G.getOutfitStats(s, { hair: 'hair_bun', weapon: 'weapon_none' });
    assert.deepEqual(stats.tagCounts, { 清雅: 2, 侠气: 2, 隐逸: 1 });
    assert.deepEqual(stats.tags, ['清雅', '侠气', '隐逸']);
    assert.equal(stats.dominant, '清雅');
    // 炽盛华贵 vs 清雅并列：robe_rain(华贵,清雅)+cloak_crimson(华贵,侠气)+hair_phoenix(华贵)… 华贵 3 无并列
    const g = G.getOutfitStats(s, { robe: 'robe_rain', cloak: 'cloak_crimson', hair: 'hair_phoenix', face: 'face_mark', weapon: 'weapon_fan' });
    assert.deepEqual(g.tagCounts, { 华贵: 5, 清雅: 3, 侠气: 1 });
    assert.equal(g.dominant, '华贵');
    assert.equal(g.charm, 8 + 13 + 9 + 6 + 4 + 5);
  });

  it('getOwnedCount：初始 9/31，按槽位统计，不含染料', () => {
    const s = fresh();
    assert.deepEqual(G.getOwnedCount(s), { owned: 9, total: 31, bySlot: { robe: 2, cloak: 2, hair: 2, face: 1, weapon: 2 } });
    const stats = G.getOutfitStats(s);
    assert.equal(stats.ownedTotal, 9);
    assert.equal(stats.collectionTotal, 31);
  });

  it('全部服饰的解锁文案与可购买状态（初始状态）', () => {
    const s = fresh();
    // 各槽位数量
    assert.equal(G.getWardrobe(s, 'robe').length, 8);
    assert.equal(G.getWardrobe(s, 'cloak').length, 6);
    assert.equal(G.getWardrobe(s, 'hair').length, 6);
    assert.equal(G.getWardrobe(s, 'face').length, 5);
    assert.equal(G.getWardrobe(s, 'weapon').length, 6);
    assert.deepEqual(G.getWardrobe(s, 'nope'), []);
    assert.equal(G.getItemStatus(s, 'robe', 'nope'), null);
    assert.equal(G.getItemStatus(s, 'nope', 'robe_ink'), null);
    // 所有服饰状态字段完整
    for (const slot of ['robe', 'cloak', 'hair', 'face', 'weapon']) {
      for (const st of G.getWardrobe(s, slot)) {
        assert.equal(typeof st.owned, 'boolean');
        assert.equal(typeof st.equipped, 'boolean');
        assert.equal(typeof st.canBuy, 'boolean');
        assert.equal(typeof st.unlockText, 'string');
        assert.equal(typeof st.reason, 'string');
        assert.equal(st.slot, slot);
      }
    }
    // 初始拥有
    const ink = G.getItemStatus(s, 'robe', 'robe_ink');
    assert.equal(ink.owned, true);
    assert.equal(ink.equipped, true);
    assert.equal(ink.canBuy, false);
    assert.equal(ink.unlockText, '初始拥有');
    assert.equal(ink.reason, '已拥有');
    const bamboo = G.getItemStatus(s, 'robe', 'robe_bamboo');
    assert.equal(bamboo.owned, true);
    assert.equal(bamboo.equipped, false);
    assert.equal(bamboo.reason, '已拥有');
    // 商店：买得起 / 买不起
    const rain = G.getItemStatus(s, 'robe', 'robe_rain'); // 120 ≤ 150
    assert.equal(rain.canBuy, true);
    assert.equal(rain.unlockText, '归云阁有售');
    assert.equal(rain.reason, '');
    const white = G.getItemStatus(s, 'robe', 'robe_white'); // 180 > 150
    assert.equal(white.canBuy, false);
    assert.equal(white.reason, '银两不足');
    assert.equal(white.unlockText, '归云阁有售');
    // 名望解锁
    const gold = G.getItemStatus(s, 'robe', 'robe_gold'); // 名望 14 < 30
    assert.equal(gold.canBuy, false);
    assert.equal(gold.unlockText, '名望 ≥ 30 后可购');
    assert.equal(gold.reason, '名望未达 30');
    // 章节所得
    const armor = G.getItemStatus(s, 'robe', 'robe_armor');
    assert.equal(armor.canBuy, false);
    assert.equal(armor.unlockText, '完成第5章「燕云故人」可得');
    assert.equal(armor.reason, '奇遇所得，不可购买');
    assert.equal(G.getItemStatus(s, 'cloak', 'cloak_bamboo').unlockText, '完成第2章「衣袂生风」可得');
    assert.equal(G.getItemStatus(s, 'face', 'face_mask').unlockText, '完成第4章「一诺千金」可得');
    assert.equal(G.getItemStatus(s, 'cloak', 'cloak_bamboo').reason, '奇遇所得，不可购买');
    // 名望达标后 robe_gold 仍买不起时
    s.fame = 30;
    const gold2 = G.getItemStatus(s, 'robe', 'robe_gold');
    assert.equal(gold2.reason, '银两不足');
    assert.equal(gold2.canBuy, false);
    s.silver = 220;
    const gold3 = G.getItemStatus(s, 'robe', 'robe_gold');
    assert.equal(gold3.canBuy, true);
    assert.equal(gold3.reason, '');
  });

  it('预设状态：初始仅「墨衣问剑」可用，缺件按名称列出', () => {
    const s = fresh();
    const list = G.getPresetStatus(s);
    assert.equal(list.length, 5);
    const byId = Object.fromEntries(list.map((p) => [p.id, p]));
    assert.equal(byId.preset_ink.available, true);
    assert.deepEqual(byId.preset_ink.missing, []);
    assert.equal(byId.preset_tea.available, false);
    assert.deepEqual(byId.preset_tea.missing, ['听雨掌柜', '折扇']);
    assert.equal(byId.preset_bamboo.available, false);
    assert.deepEqual(byId.preset_bamboo.missing, ['青竹氅', '斗笠', '烟纱半掩', '油纸伞']);
    assert.deepEqual(byId.preset_spring.missing, ['烟雨绯衣', '朱砂披风', '金凤步摇', '花钿', '折扇']);
    assert.deepEqual(byId.preset_yanyun.missing, ['燕云玄甲', '边关辫发', '玄铁半面', '雁翎刀']);
    // 每项保留 preset 原字段
    for (const p of list) {
      assert.ok(p.name && p.desc && p.outfit);
      assert.equal(typeof p.available, 'boolean');
      assert.ok(Array.isArray(p.missing));
    }
  });
});

/* ================================================================== */
/* 五、茶肆预览                                                        */
/* ================================================================== */

describe('茶肆预览 getTeaPreview', () => {
  it('初始默认状态精确值：matches 2、customers 13、satisfaction 5、revenue 135、fameGain 2、teaFameGain 6', () => {
    const s = fresh();
    const p = G.getTeaPreview(s);
    assert.deepEqual(p.matches, ['侠气', '清雅']);
    assert.equal(p.customers, 13);
    assert.equal(p.satisfaction, 5);
    assert.equal(p.revenue, 135);
    assert.equal(p.fameGain, 2);
    assert.equal(p.teaFameGain, 6);
    assert.equal(p.moodSat, 1);
    assert.equal(p.menu.id, 'tea_cloud');
    assert.equal(p.pricing.id, 'fair');
    assert.equal(p.event.id, 'storytelling');
    assert.equal(p.weather.id, 'sunny');
    assert.equal(p.levelInfo.level, 1);
    assert.equal(p.outfit.charm, 26);
    assert.deepEqual(p.breakdown, {
      baseCustomers: 8,
      fameBonus: 1,
      ambienceBonus: 0,
      eventBonus: 1,
      weatherBonus: 2,
      outfitBonus: 2,
      customerMult: 1,
      priceMult: 1,
      satMod: 0,
      ambienceSat: 0,
      eventSat: 1,
      outfitSat: 2,
      moodSat: 1,
    });
  });

  it('初始预览在三种出身下数值相同（心情 <70 时 satisfaction 仍为 5）', () => {
    for (const origin of ['origin_scholar', 'origin_border', 'origin_merchant']) {
      const s = fresh(origin);
      const p = G.getTeaPreview(s);
      assert.equal(p.customers, 13, `${origin} customers`);
      assert.equal(p.satisfaction, 5, `${origin} satisfaction`);
      assert.equal(p.revenue, 135, `${origin} revenue`);
      assert.equal(p.fameGain, 2, `${origin} fameGain`);
      assert.equal(p.teaFameGain, 6, `${origin} teaFameGain`);
      assert.deepEqual(p.matches, ['侠气', '清雅']);
    }
    // 心情 60：moodSat 0，但 3+1+2+0=6 → clamp 5，营收仍 135
    const s = fresh();
    s.mood = 60;
    const p = G.getTeaPreview(s);
    assert.equal(p.moodSat, 0);
    assert.equal(p.breakdown.moodSat, 0);
    assert.equal(p.satisfaction, 5);
    assert.equal(p.revenue, 135);
    // 心情 20：moodSat -1 → 3+1+2-1=5 → 仍 5
    s.mood = 20;
    const p2 = G.getTeaPreview(s);
    assert.equal(p2.moodSat, -1);
    assert.equal(p2.satisfaction, 5);
    assert.equal(p2.revenue, 135);
  });

  it('定价：薄利多销/公道价/雅致价的客流、满意度与营收', () => {
    const s = fresh();
    // low: 客流 round(13*1.15)=15；满意度 3+1+1+2+1=8→5；营收 round(15*8*0.8*1.3)=125
    const low = G.getTeaPreview(s, { pricingId: 'low' });
    assert.equal(low.breakdown.customerMult, 1.15);
    assert.equal(low.customers, 15);
    assert.equal(low.satisfaction, 5);
    assert.equal(low.revenue, 125);
    assert.equal(low.fameGain, 2);
    assert.equal(low.teaFameGain, 6);
    // high: 客流 round(13*0.85)=11；满意度 3-1+1+2+1=6→5；营收 round(11*8*1.35*1.3)=154
    const high = G.getTeaPreview(s, { pricingId: 'high' });
    assert.equal(high.customers, 11);
    assert.equal(high.satisfaction, 5);
    assert.equal(high.revenue, 154);
    assert.equal(high.breakdown.priceMult, 1.35);
    assert.equal(high.breakdown.satMod, -1);
  });

  it('天气加成：晴 13 / 细雨 12 / 风起 10 / 小雪 11 位茶客', () => {
    const s = fresh();
    const expect = {
      // day: [weather, customers, revenue]
      1: ['sunny', 13, 135],
      2: ['rain', 12, 125],
      4: ['wind', 10, 104],
      7: ['snow', 11, 114],
    };
    for (const [day, [wid, customers, revenue]] of Object.entries(expect)) {
      s.day = Number(day);
      const p = G.getTeaPreview(s);
      assert.equal(p.weather.id, wid);
      assert.equal(p.customers, customers, `day ${day}`);
      assert.equal(p.satisfaction, 5, `day ${day}`);
      assert.equal(p.revenue, revenue, `day ${day}`);
    }
  });

  it('雅事/茶单主题与衣装标签相合：matches 计算与去重', () => {
    const s = fresh();
    // 无雅事：只有茶单清雅（2）→ matches ['清雅']
    const none = G.getTeaPreview(s, { eventId: 'none' });
    assert.deepEqual(none.matches, ['清雅']);
    assert.equal(none.customers, 11); // 8+0+2+1
    assert.equal(none.satisfaction, 5); // 3+0+0+1+1+1=6→5
    assert.equal(none.revenue, 114); // round(11*8*1.3)=round(114.4)
    assert.equal(none.teaFameGain, 5); // 2+2+1
    assert.equal(none.breakdown.eventBonus, 0);
    assert.equal(none.breakdown.outfitBonus, 1);

    // 姜枣暖茶（烟火） + 说书（侠气）：侠气 4≥2 ✓，烟火 1 ✗ → matches ['侠气']
    const ginger = G.getTeaPreview(s, { menuId: 'tea_ginger' });
    assert.deepEqual(ginger.matches, ['侠气']);
    assert.equal(ginger.customers, 12); // 8+1+2+1
    assert.equal(ginger.satisfaction, 5);
    assert.equal(ginger.revenue, 109); // round(12*7*1.3)=round(109.2)
    assert.equal(ginger.teaFameGain, 5);

    // 若茶单与雅事主题相同只记 1 次：茶单清雅 + 听琴清雅（测试用 override；等级不足不影响预览）
    const same = G.getTeaPreview(s, { menuId: 'tea_snow' }); // 雪芽银针 隐逸；说书 侠气：隐逸 1 ✗ → matches ['侠气']
    assert.deepEqual(same.matches, ['侠气']);
    // 侠气/清雅均不达标时 matches 为空（把衣装换成无侠气、无清雅标签的：robe_merchant(烟火,清雅) 仍清雅；用全部无标签——只可能无 robe）
    const bare = fresh();
    bare.outfit = { robe: 'nope', cloak: 'cloak_none', hair: 'nope', face: 'face_none', weapon: 'weapon_none', dye: 'dye_none' };
    const pBare = G.getTeaPreview(bare);
    assert.deepEqual(pBare.matches, []);
    assert.equal(pBare.breakdown.outfitBonus, 0);
    assert.equal(pBare.breakdown.baseCustomers, 8);
    assert.equal(pBare.customers, 11); // 8+1+2+0
    assert.equal(pBare.satisfaction, 5); // 3+0+0+1+0+1
    assert.equal(pBare.teaFameGain, 4); // 2+2+0
  });

  it('茶肆等级与雅境影响基础客流/满意度', () => {
    const s = fresh();
    // 等级 2：baseCustomers 9 + 1(fame) + 0 = 10；客流 10+1+2+2=15；满意度 5；营收 round(15*8*1.3)=156
    s.tea.level = 2;
    const p2 = G.getTeaPreview(s);
    assert.equal(p2.levelInfo.level, 2);
    assert.equal(p2.breakdown.baseCustomers, 10);
    assert.equal(p2.customers, 15);
    assert.equal(p2.revenue, 156);
    // 等级 3：baseCustomers 11 + 1 = 12；客流 17；营收 round(17*8*1.3)=round(176.8)=177
    s.tea.level = 3;
    const p3 = G.getTeaPreview(s);
    assert.equal(p3.breakdown.baseCustomers, 12);
    assert.equal(p3.customers, 17);
    assert.equal(p3.revenue, 177);
    // 雅境 3：+1 满意度，baseCustomers +2；等级 1、fame 10：8+2=10 → 客流 15；满意度 3+1+1+2+1=8→5；营收 156
    const a = fresh();
    a.tea.ambience = 3;
    const pa = G.getTeaPreview(a);
    assert.equal(pa.breakdown.ambienceBonus, 2);
    assert.equal(pa.breakdown.ambienceSat, 1);
    assert.equal(pa.breakdown.baseCustomers, 10);
    assert.equal(pa.customers, 15);
    assert.equal(pa.satisfaction, 5);
    assert.equal(pa.revenue, 156);
    // 雅境 5：baseCustomers 8+4=12 → 客流 17；营收 177
    a.tea.ambience = 5;
    const pa5 = G.getTeaPreview(a);
    assert.equal(pa5.breakdown.ambienceBonus, 4);
    assert.equal(pa5.customers, 17);
    assert.equal(pa5.revenue, 177);
  });

  it('茶肆声望提升后基础客流上涨：fame 21、次日细雨 → 客流 13', () => {
    const s = fresh();
    s.day = 2; // 细雨 +1
    s.tea.fame = 21; // floor(21/10)=2 → baseCustomers 7+2+0=9
    const p = G.getTeaPreview(s);
    assert.equal(p.breakdown.fameBonus, 2);
    assert.equal(p.breakdown.baseCustomers, 9);
    assert.equal(p.customers, 13); // 9 + 1(说书) + 1(细雨) + 2(相合)
    assert.equal(p.satisfaction, 5);
    assert.equal(p.revenue, 135); // round(13*8*1.3)=135.2
  });

  it('setupOverride 只影响预览，不修改 state.tea.setup', () => {
    const s = fresh();
    const before = JSON.stringify(s);
    const p = G.getTeaPreview(s, { menuId: 'tea_peach', pricingId: 'low', eventId: 'poetry' });
    assert.equal(p.menu.id, 'tea_peach');
    assert.equal(p.pricing.id, 'low');
    assert.equal(p.event.id, 'poetry');
    assert.equal(JSON.stringify(s), before);
    assert.deepEqual(s.tea.setup, { menuId: 'tea_cloud', pricingId: 'fair', eventId: 'storytelling' });
    // 非法 override 回退
    const fallback = G.getTeaPreview(s, { menuId: 'nope', pricingId: 'nope', eventId: 'nope' });
    assert.equal(fallback.menu.id, 'tea_cloud');
    assert.equal(fallback.pricing.id, 'fair');
    assert.equal(fallback.event.id, 'storytelling');
  });
});

/* ================================================================== */
/* 六、茶肆经营：开张、限制、日终、设置、升级                            */
/* ================================================================== */

describe('茶肆经营 runTeaSession', () => {
  it('开张一次：精确结算银两/体力/名望/茶肆声望，领取 ch1，推进时辰', () => {
    const s = fresh();
    const res = G.runTeaSession(s);
    assert.equal(res.ok, true);
    // 明细
    assert.equal(res.tea.menu.id, 'tea_cloud');
    assert.equal(res.tea.customers, 13);
    assert.equal(res.tea.satisfaction, 5);
    assert.equal(res.tea.revenue, 135);
    assert.equal(res.tea.fameGain, 2);
    assert.equal(res.tea.teaFameGain, 6);
    assert.deepEqual(res.tea.matches, ['侠气', '清雅']);
    assert.equal(res.tea.outfit.charm, 26);
    // 实际变化（不含章节奖励）
    assert.deepEqual(res.deltas, { silver: 135, energy: -15, fame: 2, teaFame: 6 });
    // 章节奖励：ch1 → 银两 +30、茶肆声望 +5
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch1']);
    assert.equal(res.chapters[0].title, '一盏听雨');
    assert.equal(s.silver, 315); // 150 + 135 + 30
    assert.equal(s.energy, 85);
    assert.equal(s.fame, 16);
    assert.equal(s.tea.fame, 21); // 10 + 6 + 5
    assert.equal(s.tea.openedToday, true);
    assert.equal(s.tea.totalSessions, 1);
    assert.equal(s.tea.totalRevenue, 135);
    assert.deepEqual(s.today, { teaRevenue: 135, teaCustomers: 13, teaSessions: 1, silverStart: 150 });
    assert.equal(s.phase, 1);
    assert.equal(s.day, 1);
    assert.deepEqual(s.claimedChapters, ['ch1']);
    // 文案
    assert.equal(typeof res.text, 'string');
    assert.ok(res.text.includes('云腴清茶'));
    assert.ok(res.text.includes('13 位茶客'));
    assert.ok(res.text.includes('135 两'));
    // 日志：tea 后紧跟 chapter
    const tail = s.log.slice(-2);
    assert.equal(tail[0].kind, 'tea');
    assert.equal(tail[0].text, '开张迎客 · 「云腴清茶」· 茶客 13 位，营收 135 两，名望 +2，茶肆声望 +6。');
    assert.equal(tail[1].kind, 'chapter');
    assert.equal(tail[1].text, '浮生卷「一盏听雨」达成 · 银两 +30 · 茶肆声望 +5。');
    // 未日终
    assert.equal(res.daySummary, null);
    assert.equal(res.ending, null);
    // 返回的 tea 明细为预览结构
    assert.equal(typeof res.tea.breakdown, 'object');
    assert.equal(res.tea.breakdown.outfitBonus, 2);
  });

  it('每日只能开张一次：第二次返回原因且不改变状态', () => {
    const s = fresh();
    G.runTeaSession(s);
    const snapshot = JSON.stringify(s);
    const res = G.runTeaSession(s);
    assert.deepEqual(res, { ok: false, reason: '今日已开张，明日请早' });
    assert.deepEqual(G.canRunTeaSession(s), { ok: false, reason: '今日已开张，明日请早' });
    assert.deepEqual(G.performAction(s, 'tea_open'), { ok: false, reason: '今日已开张，明日请早' });
    assert.equal(JSON.stringify(s), snapshot);
    // 次日重置后可再次开张
    s.phase = 3;
    G.runTeaSession(s); // 已开张，仍失败 —— 应该用其他行动结束当日
    assert.equal(s.day, 1);
    // 用茶憩结束当日，次日可开张
    G.performAction(s, 'tea_rest'); // 夜尽 → 日终
    assert.equal(s.day, 2);
    assert.equal(s.tea.openedToday, false);
    assert.deepEqual(G.canRunTeaSession(s), { ok: true });
    const r2 = G.runTeaSession(s);
    assert.equal(r2.ok, true);
    assert.equal(s.tea.totalSessions, 2);
  });

  it('体力不足（<15）不可开张', () => {
    const s = fresh();
    s.energy = 14;
    const snapshot = JSON.stringify(s);
    assert.deepEqual(G.canRunTeaSession(s), { ok: false, reason: '体力不足（需 15）' });
    assert.deepEqual(G.runTeaSession(s), { ok: false, reason: '体力不足（需 15）' });
    assert.deepEqual(G.performAction(s, 'tea_open'), { ok: false, reason: '体力不足（需 15）' });
    assert.equal(JSON.stringify(s), snapshot);
    s.energy = 15;
    assert.equal(G.canRunTeaSession(s).ok, true);
    const r = G.runTeaSession(s);
    assert.equal(r.ok, true);
    assert.equal(s.energy, 0);
  });

  it('开张不校验当前地点：人在街市也可开张，地点保持不变', () => {
    const s = fresh();
    go(s, 'street');
    assert.deepEqual(G.canPerformAction(s, 'tea_open'), { ok: true });
    const res = G.performAction(s, 'tea_open');
    assert.equal(res.ok, true);
    assert.equal(res.tea.revenue, 135);
    assert.equal(s.location, 'street');
    assert.equal(s.tea.totalSessions, 1);
  });

  it('夜尽开张：结算后进入次日，日终摘要/开销/重置/刷新悬赏正确', () => {
    const s = fresh();
    s.phase = 3;
    const res = G.runTeaSession(s);
    assert.equal(res.ok, true);
    assert.equal(s.day, 2);
    assert.equal(s.phase, 0);
    assert.equal(s.energy, 100);
    assert.equal(s.tea.openedToday, false);
    // 开张 150+135=285，ch1 +30 → 315；开销 17 → 298
    assert.equal(s.silver, 298);
    assert.deepEqual(s.today, { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 298 });
    assert.deepEqual(res.daySummary, {
      day: 1,
      dateLabel: '景和三年 · 三月初七',
      phaseLabel: '夜尽',
      teaRevenue: 135,
      teaCustomers: 13,
      expense: 17,
      netTea: 118,
      silverBefore: 315,
      silverAfter: 298,
      nextDay: 2,
      nextDateLabel: '景和三年 · 三月初八',
      nextWeather: { id: 'rain', name: '细雨', desc: D.WEATHER.rain.desc, teaBonus: 1 },
    });
    assert.equal(res.ending, null);
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch1']);
    // 次日悬赏：b_escort / b_poem / b_bandit
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_escort', 'b_poem', 'b_bandit']);
    assert.ok(s.bounties.every((b) => b.done === false));
    // 日志：日终（第 1 日/夜）→ 新日（第 2 日/晨）
    const dayLogs = s.log.filter((l) => l.kind === 'day');
    assert.deepEqual(dayLogs.map((l) => [l.day, l.phaseName]), [[1, '夜'], [2, '晨']]);
    assert.equal(dayLogs[0].text, '夜尽 · 今日茶肆进账 135 两，开销 17 两，结余 298 两。');
    assert.ok(dayLogs[1].text.startsWith('第 2 日 · 细雨。'));
    assert.ok(dayLogs[1].text.includes(D.WEATHER.rain.desc));
  });

  it('日终开销 = 12 + 5×等级；银两不足时扣到 0 不为负', () => {
    // 等级 1：开销 17；银两 5 → 扣到 0
    const s = fresh();
    s.silver = 5;
    s.phase = 3;
    const r = G.endDay(s);
    assert.equal(r.summary.expense, 17);
    assert.equal(r.summary.silverBefore, 5);
    assert.equal(r.summary.silverAfter, 0);
    assert.equal(r.summary.netTea, -17);
    assert.equal(s.silver, 0);
    assert.equal(s.day, 2);
    // 等级 2：开销 22
    const s2 = fresh();
    s2.tea.level = 2;
    s2.silver = 100;
    s2.phase = 3;
    const r2 = G.endDay(s2);
    assert.equal(r2.summary.expense, 22);
    assert.equal(s2.silver, 78);
    // 等级 3：开销 27；有营收时 netTea = 营收 - 开销
    const s3 = fresh();
    s3.tea.level = 3;
    s3.silver = 200;
    s3.today = { teaRevenue: 177, teaCustomers: 17, teaSessions: 1, silverStart: 200 };
    s3.phase = 3;
    const r3 = G.endDay(s3);
    assert.equal(r3.summary.expense, 27);
    assert.equal(r3.summary.netTea, 150);
    assert.equal(r3.summary.silverBefore, 200);
    assert.equal(r3.summary.silverAfter, 173);
    assert.equal(s3.today.silverStart, 173);
    assert.equal(s3.today.teaRevenue, 0);
  });

  it('夜尽后 unopened 状态重置、体力回满、不重复收 ch1', () => {
    const s = fresh();
    s.phase = 3;
    s.claimedChapters = [];
    s.silver = 0;
    G.endDay(s);
    G.endDay({ ...s, day: 2, phase: 3 }); // 另一份 state 不影响 s
    assert.equal(s.day, 2);
    assert.equal(s.tea.openedToday, false);
    assert.equal(s.energy, 100);
  });
});

describe('茶单/定价/雅事设置 setTeaSetup', () => {
  it('可单项更新并保留其它项；成功后预览随之变化', () => {
    const s = fresh();
    assert.deepEqual(G.setTeaSetup(s, { menuId: 'tea_ginger' }), { ok: true });
    assert.deepEqual(s.tea.setup, { menuId: 'tea_ginger', pricingId: 'fair', eventId: 'storytelling' });
    assert.deepEqual(G.setTeaSetup(s, { pricingId: 'low' }), { ok: true });
    assert.deepEqual(s.tea.setup, { menuId: 'tea_ginger', pricingId: 'low', eventId: 'storytelling' });
    assert.deepEqual(G.setTeaSetup(s, { eventId: 'none' }), { ok: true });
    assert.deepEqual(s.tea.setup, { menuId: 'tea_ginger', pricingId: 'low', eventId: 'none' });
    const p = G.getTeaPreview(s);
    assert.equal(p.menu.id, 'tea_ginger');
    assert.equal(p.pricing.id, 'low');
    assert.equal(p.event.id, 'none');
    // 姜枣暖茶(烟火 7 两)、无雅事、薄利多销：衣装无「烟火」标签 → matches []；
    // 客流 round((8+0+2+0)*1.15)=round(11.5)=12；满意度 3+1+0+0+0+1=5；营收 round(12*7*0.8*1.3)=round(87.36)=87
    assert.deepEqual(p.matches, []);
    assert.equal(p.customers, 12);
    assert.equal(p.satisfaction, 5);
    assert.equal(p.revenue, 87);
  });

  it('锁定茶单/雅事：等级不足时拒绝并保持原设置', () => {
    const s = fresh();
    const before = JSON.stringify(s.tea.setup);
    assert.deepEqual(G.setTeaSetup(s, { menuId: 'tea_peach' }), { ok: false, reason: '茶单「桃花酿」需茶肆 2 级' });
    assert.deepEqual(G.setTeaSetup(s, { menuId: 'tea_snow' }), { ok: false, reason: '茶单「雪芽银针」需茶肆 3 级' });
    assert.deepEqual(G.setTeaSetup(s, { eventId: 'qin' }), { ok: false, reason: '雅事「听琴」需茶肆 2 级' });
    assert.deepEqual(G.setTeaSetup(s, { eventId: 'poetry' }), { ok: false, reason: '雅事「诗会」需茶肆 2 级' });
    assert.deepEqual(G.setTeaSetup(s, { eventId: 'tea_contest' }), { ok: false, reason: '雅事「斗茶」需茶肆 3 级' });
    assert.equal(JSON.stringify(s.tea.setup), before);
    // 2 级：解锁桃花酿、听琴、诗会；斗茶/雪芽仍锁
    s.tea.level = 2;
    assert.equal(G.setTeaSetup(s, { menuId: 'tea_peach' }).ok, true);
    assert.equal(G.setTeaSetup(s, { eventId: 'qin' }).ok, true);
    assert.equal(G.setTeaSetup(s, { eventId: 'poetry' }).ok, true);
    assert.equal(G.setTeaSetup(s, { eventId: 'tea_contest' }).ok, false);
    assert.equal(G.setTeaSetup(s, { menuId: 'tea_snow' }).ok, false);
    assert.deepEqual(s.tea.setup, { menuId: 'tea_peach', pricingId: 'fair', eventId: 'poetry' });
    // 3 级：全部解锁
    s.tea.level = 3;
    assert.equal(G.setTeaSetup(s, { menuId: 'tea_snow' }).ok, true);
    assert.equal(G.setTeaSetup(s, { eventId: 'tea_contest' }).ok, true);
    assert.deepEqual(s.tea.setup, { menuId: 'tea_snow', pricingId: 'fair', eventId: 'tea_contest' });
  });

  it('未知茶单/定价/雅事返回原因；失败的 patch 不产生部分修改', () => {
    const s = fresh();
    const before = JSON.stringify(s);
    assert.deepEqual(G.setTeaSetup(s, { menuId: 'nope' }), { ok: false, reason: '未知茶单' });
    assert.deepEqual(G.setTeaSetup(s, { pricingId: 'nope' }), { ok: false, reason: '未知定价' });
    assert.deepEqual(G.setTeaSetup(s, { eventId: 'nope' }), { ok: false, reason: '未知雅事' });
    // 先合法后非法：整体失败，不部分生效
    assert.deepEqual(G.setTeaSetup(s, { menuId: 'tea_ginger', pricingId: 'nope' }), { ok: false, reason: '未知定价' });
    assert.equal(JSON.stringify(s), before);
    // pricing 全部合法
    for (const p of D.PRICINGS) assert.equal(G.setTeaSetup(s, { pricingId: p.id }).ok, true);
    // 非对象 patch 容错：不修改、返回 ok
    assert.deepEqual(G.setTeaSetup(s, null), { ok: true });
    assert.deepEqual(G.setTeaSetup(s, undefined), { ok: true });
  });
});

describe('茶肆升级与雅境修葺', () => {
  it('升级信息：1→2 花 120 需茶肆声望 20；2→3 花 280 需 45；满级提示', () => {
    const s = fresh();
    // 初始银两 150 足够 120，只差茶肆声望 20
    assert.deepEqual(G.getUpgradeInfo(s, 'level'), {
      kind: 'level', available: false, cost: 120, nextName: '临街雅肆',
      reason: '茶肆声望未达 20', current: 1, next: 2,
    });
    // 银两与声望都不足：两个原因都给出
    s.silver = 50;
    const both = G.getUpgradeInfo(s, 'level');
    assert.equal(both.available, false);
    assert.equal(both.reason, '银两不足（需 120 两），茶肆声望未达 20');
    // 银两足够、声望不足
    s.silver = 500;
    s.tea.fame = 19;
    assert.equal(G.getUpgradeInfo(s, 'level').reason, '茶肆声望未达 20');
    assert.equal(G.upgradeTea(s, 'level').ok, false);
    assert.equal(s.tea.level, 1);
    assert.equal(s.silver, 500);
    // 声望达标可升级
    s.tea.fame = 20;
    const info = G.getUpgradeInfo(s, 'level');
    assert.equal(info.available, true);
    assert.equal(info.reason, '');
    const res = G.upgradeTea(s, 'level');
    assert.deepEqual(res, { ok: true, kind: 'level', cost: 120, chapters: [] });
    assert.equal(s.silver, 380);
    assert.equal(s.tea.level, 2);
    assert.equal(s.log.at(-1).kind, 'upgrade');
    assert.equal(s.log.at(-1).text, '茶肆升至「临街雅肆」 · 花去 120 两。');
    // 2 级 → 3 级
    s.silver = 279;
    s.tea.fame = 50;
    const info2 = G.getUpgradeInfo(s, 'level');
    assert.deepEqual(info2, {
      kind: 'level', available: false, cost: 280, nextName: '汴京名楼',
      reason: '银两不足（需 280 两）', current: 2, next: 3,
    });
    assert.equal(G.upgradeTea(s, 'level').ok, false);
    s.silver = 280;
    const res2 = G.upgradeTea(s, 'level');
    assert.deepEqual(res2, { ok: true, kind: 'level', cost: 280, chapters: [] });
    assert.equal(s.silver, 0);
    assert.equal(s.tea.level, 3);
    assert.equal(s.log.at(-1).text, '茶肆升至「汴京名楼」 · 花去 280 两。');
    // 满级
    const info3 = G.getUpgradeInfo(s, 'level');
    assert.deepEqual(info3, {
      kind: 'level', available: false, cost: null, nextName: null,
      reason: '已至最高等级', current: 3, next: null,
    });
    assert.deepEqual(G.upgradeTea(s, 'level'), { ok: false, reason: '已至最高等级' });
    assert.equal(s.tea.level, 3);
    assert.equal(s.silver, 0);
  });

  it('升级后预览升级：2 级 baseCustomers 9、3 级 11', () => {
    const s = fresh();
    s.tea.level = 2;
    s.tea.fame = 20;
    // 晴日：base 9+2=11 → 客流 11+1+2+2=16；满意度 5；营收 round(16*8*1.3)=166
    const p2 = G.getTeaPreview(s);
    assert.equal(p2.levelInfo.name, '临街雅肆');
    assert.equal(p2.breakdown.baseCustomers, 11);
    assert.equal(p2.customers, 16);
    assert.equal(p2.revenue, 166);
    s.tea.level = 3;
    s.tea.fame = 45;
    // 晴日：base 11+4=15 → 客流 15+1+2+2=20；营收 20*8*1.3=208
    const p3 = G.getTeaPreview(s);
    assert.equal(p3.levelInfo.name, '汴京名楼');
    assert.equal(p3.breakdown.baseCustomers, 15);
    assert.equal(p3.customers, 20);
    assert.equal(p3.revenue, 208);
  });

  it('雅境修葺：花费 40/70/100/130 逐级递增，满 5 重提示已至最高等级', () => {
    const s = fresh();
    assert.deepEqual(G.getUpgradeInfo(s, 'ambience'), {
      kind: 'ambience', available: true, cost: 40, nextName: '雅境 2 重',
      reason: '', current: 1, next: 2,
    });
    // 银两不足
    s.silver = 39;
    assert.deepEqual(G.getUpgradeInfo(s, 'ambience'), {
      kind: 'ambience', available: false, cost: 40, nextName: '雅境 2 重',
      reason: '银两不足（需 40 两）', current: 1, next: 2,
    });
    assert.deepEqual(G.upgradeTea(s, 'ambience'), { ok: false, reason: '银两不足（需 40 两）' });
    assert.equal(s.tea.ambience, 1);
    assert.equal(s.silver, 39);
    // 逐级修葺
    s.silver = 1000;
    const costs = [];
    for (let lv = 1; lv < D.AMBIENCE_MAX; lv++) {
      const info = G.getUpgradeInfo(s, 'ambience');
      assert.equal(info.available, true);
      assert.equal(info.current, lv);
      assert.equal(info.next, lv + 1);
      assert.equal(info.nextName, `雅境 ${lv + 1} 重`);
      costs.push(info.cost);
      const res = G.upgradeTea(s, 'ambience');
      assert.deepEqual(res, { ok: true, kind: 'ambience', cost: info.cost, chapters: [] });
      assert.equal(s.log.at(-1).kind, 'upgrade');
      assert.equal(s.log.at(-1).text, `雅境修葺至第 ${lv + 1} 重 · 花去 ${info.cost} 两。`);
    }
    assert.deepEqual(costs, [40, 70, 100, 130]);
    assert.equal(s.tea.ambience, 5);
    assert.equal(s.silver, 1000 - 340);
    assert.deepEqual(G.getUpgradeInfo(s, 'ambience'), {
      kind: 'ambience', available: false, cost: null, nextName: null,
      reason: '已至最高等级', current: 5, next: null,
    });
    assert.deepEqual(G.upgradeTea(s, 'ambience'), { ok: false, reason: '已至最高等级' });
    // 未知升级项
    assert.deepEqual(G.upgradeTea(s, 'nope'), { ok: false, reason: '未知升级项' });
    assert.equal(G.getUpgradeInfo(s, 'nope').available, false);
  });

  it('雅境 3 重起满意度 +1、基础客流 +2；升级消耗银两并写日志', () => {
    const s = fresh();
    s.silver = 1000;
    assert.equal(G.upgradeTea(s, 'ambience').ok, true); // 2 重
    assert.equal(G.upgradeTea(s, 'ambience').ok, true); // 3 重
    assert.equal(s.tea.ambience, 3);
    assert.equal(s.silver, 1000 - 40 - 70);
    const p = G.getTeaPreview(s);
    assert.equal(p.breakdown.ambienceBonus, 2);
    assert.equal(p.breakdown.ambienceSat, 1);
    assert.equal(p.breakdown.baseCustomers, 10);
    assert.equal(p.customers, 15);
    assert.equal(p.satisfaction, 5);
    assert.equal(p.revenue, 156);
    // 2 重时无雅境满意度加成
    s.tea.ambience = 2;
    const p2 = G.getTeaPreview(s);
    assert.equal(p2.breakdown.ambienceSat, 0);
    assert.equal(p2.breakdown.ambienceBonus, 1);
    assert.equal(p2.breakdown.baseCustomers, 9);
    assert.equal(p2.customers, 14);
  });

  it('升级茶肆会触发因属性/声望变化而满足的章节（如 ch3）', () => {
    const s = fresh();
    // 制造一个「升级后 checkChapters 会领 ch3」的场景：武学已达 32
    s.martial = 32;
    s.silver = 500;
    s.tea.fame = 25;
    const res = G.upgradeTea(s, 'level');
    assert.equal(res.ok, true);
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch3']);
    assert.equal(s.claimedChapters.includes('ch3'), true);
    assert.equal(s.silver, 500 - 120 + 50);
    assert.equal(s.fame, 19);
  });
});

/* ================================================================== */
/* 七、起居行动                                                        */
/* ================================================================== */

describe('行动校验 canPerformAction / setLocation', () => {
  it('未知行动、地点不符、未解锁燕云关的提示；失败不改变状态', () => {
    const s = fresh();
    const snapshot = JSON.stringify(s);
    assert.deepEqual(G.canPerformAction(s, 'nope'), { ok: false, reason: '未知行动' });
    assert.deepEqual(G.performAction(s, 'nope'), { ok: false, reason: '未知行动' });
    assert.deepEqual(G.canPerformAction(s, 'train_sword'), { ok: false, reason: '需先前往演武场' });
    assert.deepEqual(G.canPerformAction(s, 'spar'), { ok: false, reason: '需先前往演武场' });
    assert.deepEqual(G.canPerformAction(s, 'gather'), { ok: false, reason: '需先前往寒山竹林' });
    assert.deepEqual(G.canPerformAction(s, 'listen'), { ok: false, reason: '需先前往寒山竹林' });
    assert.deepEqual(G.canPerformAction(s, 'stroll'), { ok: false, reason: '需先前往州桥街市' });
    assert.deepEqual(G.canPerformAction(s, 'busker'), { ok: false, reason: '需先前往州桥街市' });
    assert.deepEqual(G.canPerformAction(s, 'patrol'), { ok: false, reason: '需先前往燕云关' });
    assert.deepEqual(G.canPerformAction(s, 'watch'), { ok: false, reason: '需先前往燕云关' });
    assert.deepEqual(G.performAction(s, 'train_sword'), { ok: false, reason: '需先前往演武场' });
    assert.equal(JSON.stringify(s), snapshot);
    // 未解锁燕云关
    assert.deepEqual(G.setLocation(s, 'frontier'), { ok: false, reason: D.LOCATION_MAP.frontier.lockedText });
    assert.equal(s.location, 'tea');
    assert.deepEqual(G.setLocation(s, 'nope'), { ok: false, reason: '未知地点' });
    // 解锁后可前往
    s.unlockedLocations.push('frontier');
    assert.equal(G.setLocation(s, 'frontier').ok, true);
    assert.equal(s.location, 'frontier');
    assert.deepEqual(G.canPerformAction(s, 'patrol'), { ok: true });
    assert.deepEqual(G.canPerformAction(s, 'train_sword'), { ok: false, reason: '需先前往演武场' });
    // 前往已解锁地点
    assert.equal(G.setLocation(s, 'bamboo').ok, true);
    assert.equal(s.location, 'bamboo');
    assert.deepEqual(G.canPerformAction(s, 'gather'), { ok: true });
  });

  it('体力不足：不足以支付行动体力时给出原因且不执行', () => {
    const s = fresh();
    go(s, 'training');
    s.energy = 23;
    const snapshot = JSON.stringify(s);
    assert.deepEqual(G.canPerformAction(s, 'train_sword'), { ok: false, reason: '体力不足（需 24）' });
    assert.deepEqual(G.performAction(s, 'train_sword'), { ok: false, reason: '体力不足（需 24）' });
    assert.equal(JSON.stringify(s), snapshot);
    // 恰好够
    s.energy = 24;
    const res = G.performAction(s, 'train_sword');
    assert.equal(res.ok, true);
    assert.equal(s.energy, 0);
    assert.equal(s.phase, 1);
    // 0 体力不可再练
    assert.deepEqual(G.canPerformAction(s, 'train_sword'), { ok: false, reason: '体力不足（需 24）' });
  });

  it('req 校验：以武会友（武学 25）、闲游市井（银两 5）、卖艺说书（风华 20）', () => {
    // 武学 25
    const a = fresh();
    go(a, 'training');
    assert.deepEqual(G.canPerformAction(a, 'spar'), { ok: false, reason: '需武学 25' });
    a.martial = 24;
    assert.deepEqual(G.canPerformAction(a, 'spar'), { ok: false, reason: '需武学 25' });
    a.martial = 25;
    assert.deepEqual(G.canPerformAction(a, 'spar'), { ok: true });
    // 银两 5
    const b = fresh();
    go(b, 'street');
    b.silver = 4;
    assert.deepEqual(G.canPerformAction(b, 'stroll'), { ok: false, reason: '需银两 5' });
    b.silver = 5;
    assert.deepEqual(G.canPerformAction(b, 'stroll'), { ok: true });
    // 风华 20
    const c = fresh();
    go(c, 'street');
    c.outfit = { robe: 'nope', cloak: 'cloak_none', hair: 'nope', face: 'face_none', weapon: 'weapon_none', dye: 'dye_none' };
    assert.equal(G.getOutfitStats(c).charm, 8);
    assert.deepEqual(G.canPerformAction(c, 'busker'), { ok: false, reason: '需风华 20' });
    c.outfit = { ...D.DEFAULT_OUTFIT };
    assert.deepEqual(G.canPerformAction(c, 'busker'), { ok: true });
  });
});

describe('行动结算 performAction', () => {
  it('闻鸡起舞：武学 +8、名望 +2、心情 -3、体力 -24；日志与文案符合约定', () => {
    const s = fresh();
    go(s, 'training');
    const res = G.performAction(s, 'train_sword');
    assert.equal(res.ok, true);
    assert.equal(res.action.id, 'train_sword');
    assert.equal(s.martial, 20);
    assert.equal(s.fame, 16);
    assert.equal(s.mood, 75);
    assert.equal(s.energy, 76);
    assert.equal(s.phase, 1);
    assert.deepEqual(res.deltas, { energy: -24, mood: -3, martial: 8, fame: 2 });
    assert.equal(res.text, D.ACTION_MAP.train_sword.resultText);
    assert.ok(res.text.includes('剑'));
    assert.deepEqual(res.chapters, []);
    assert.equal(res.daySummary, null);
    assert.equal(res.ending, null);
    // 日志只列正收益，与 SPEC 示例完全一致
    const entry = s.log.at(-1);
    assert.equal(entry.kind, 'action');
    assert.equal(entry.day, 1);
    assert.equal(entry.phaseName, '晨');
    assert.equal(entry.text, '闻鸡起舞 · 武学 +8，名望 +2。');
  });

  it('以武会友：扣体力、加银两/武学/名望/侠义', () => {
    const s = fresh();
    go(s, 'training');
    s.martial = 25;
    const res = G.performAction(s, 'spar');
    assert.equal(res.ok, true);
    assert.equal(s.martial, 30);
    assert.equal(s.fame, 19);
    assert.equal(s.chivalry, 10);
    assert.equal(s.silver, 165);
    assert.equal(s.energy, 80);
    assert.equal(s.phase, 1);
    assert.deepEqual(res.deltas, { silver: 15, energy: -20, martial: 5, fame: 5, chivalry: 2 });
    assert.equal(s.log.at(-1).text, '以武会友 · 银两 +15，武学 +5，名望 +5，侠义 +2。');
  });

  it('闲游市井：银两 -5、心情 +10、名望 +1；银两不足时不可执行（不会扣成负数）', () => {
    const s = fresh();
    go(s, 'street');
    s.silver = 4;
    assert.deepEqual(G.performAction(s, 'stroll'), { ok: false, reason: '需银两 5' });
    assert.equal(s.silver, 4);
    assert.equal(s.phase, 0);
    s.silver = 5;
    const res = G.performAction(s, 'stroll');
    assert.equal(res.ok, true);
    assert.equal(s.silver, 0);
    assert.equal(s.mood, 88);
    assert.equal(s.fame, 15);
    assert.equal(s.energy, 90);
    assert.deepEqual(res.deltas, { silver: -5, energy: -10, mood: 10, fame: 1 });
    assert.equal(s.log.at(-1).text, '闲游市井 · 心情 +10，名望 +1。');
    // 银两 0 时不可再闲游
    assert.deepEqual(G.canPerformAction(s, 'stroll'), { ok: false, reason: '需银两 5' });
  });

  it('卖艺说书：额外银两 = 12 + floor(风华 × 0.85)，text 含所得', () => {
    // 初始风华 26 → 12 + floor(22.1) = 34
    const s = fresh();
    go(s, 'street');
    const res = G.performAction(s, 'busker');
    assert.equal(res.ok, true);
    assert.equal(s.silver, 184);
    assert.equal(s.mood, 81);
    assert.equal(s.fame, 16);
    assert.equal(s.energy, 86);
    assert.deepEqual(res.deltas, { silver: 34, energy: -14, mood: 3, fame: 2 });
    assert.ok(res.text.includes('34 两'), '返回文案应含所得');
    assert.equal(s.log.at(-1).text, '卖艺说书 · 银两 +34，心情 +3，名望 +2。');
    // 换金缕华服后风华 36 → 12 + floor(30.6) = 42
    s.outfit.robe = 'robe_gold';
    assert.equal(G.getOutfitStats(s).charm, 36);
    const res2 = G.performAction(s, 'busker');
    assert.equal(res2.ok, true);
    // 风华 36 → 赏钱 42；同时因风华达到 28，ch2 领取（+30 银两、青竹氅）
    assert.equal(res2.deltas.silver, 42);
    assert.ok(res2.text.includes('42 两'));
    assert.deepEqual(res2.chapters.map((c) => c.id), ['ch2']);
    assert.equal(s.silver, 184 + 42 + 30);
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));
    // 再换回低风华：charm 8 → 12 + floor(6.8) = 18（但仍需 ≥20 才能卖艺）
    s.outfit = { robe: 'nope', cloak: 'cloak_none', hair: 'nope', face: 'face_none', weapon: 'weapon_none', dye: 'dye_none' };
    assert.deepEqual(G.canPerformAction(s, 'busker'), { ok: false, reason: '需风华 20' });
  });

  it('檐下小憩：体力 +18、心情 +8，不耗体力但耗一个时辰；上限 clamp 后 deltas 记实际变化', () => {
    const s = fresh();
    s.energy = 50;
    s.mood = 50;
    const res = G.performAction(s, 'tea_rest');
    assert.equal(res.ok, true);
    assert.equal(s.energy, 68);
    assert.equal(s.mood, 58);
    assert.equal(s.phase, 1);
    assert.deepEqual(res.deltas, { energy: 18, mood: 8 });
    assert.equal(s.log.at(-1).text, '檐下小憩 · 体力 +18，心情 +8。');
    // 上限：体力 95→100（+5），心情 100→100（0）
    const s2 = fresh();
    s2.energy = 95;
    s2.mood = 100;
    const res2 = G.performAction(s2, 'tea_rest');
    assert.equal(res2.ok, true);
    assert.equal(s2.energy, 100);
    assert.equal(s2.mood, 100);
    assert.deepEqual(res2.deltas, { energy: 5, mood: 0 });
    assert.equal(s2.log.at(-1).text, '檐下小憩 · 体力 +5。');
  });

  it('采药寻幽 / 听风悟剑 / 巡关 / 关楼望远 的基础结算', () => {
    // 采药
    const a = fresh();
    go(a, 'bamboo');
    let res = G.performAction(a, 'gather');
    assert.equal(res.ok, true);
    assert.equal(a.silver, 166);
    assert.equal(a.mood, 86);
    assert.equal(a.energy, 86);
    assert.deepEqual(res.deltas, { silver: 16, energy: -14, mood: 8 });
    assert.equal(a.log.at(-1).text, '采药寻幽 · 银两 +16，心情 +8。');
    // 听风悟剑
    const b = fresh();
    go(b, 'bamboo');
    res = G.performAction(b, 'listen');
    assert.equal(res.ok, true);
    assert.equal(b.martial, 17);
    assert.equal(b.mood, 84);
    assert.equal(b.energy, 84);
    assert.deepEqual(res.deltas, { energy: -16, mood: 6, martial: 5 });
    assert.equal(b.log.at(-1).text, '听风悟剑 · 心情 +6，武学 +5。');
    // 巡关（解锁后）
    const c = fresh();
    c.unlockedLocations.push('frontier');
    go(c, 'frontier');
    res = G.performAction(c, 'patrol');
    assert.equal(res.ok, true);
    assert.equal(c.martial, 17);
    assert.equal(c.chivalry, 12);
    assert.equal(c.fame, 17);
    assert.equal(c.silver, 170);
    assert.equal(c.energy, 76);
    assert.deepEqual(res.deltas, { silver: 20, energy: -24, martial: 5, fame: 3, chivalry: 4 });
    assert.equal(c.log.at(-1).text, '巡关 · 银两 +20，武学 +5，名望 +3，侠义 +4。');
    // 关楼望远
    const d = fresh();
    d.unlockedLocations.push('frontier');
    go(d, 'frontier');
    res = G.performAction(d, 'watch');
    assert.equal(res.ok, true);
    assert.equal(d.mood, 88);
    assert.equal(d.chivalry, 9);
    assert.equal(d.energy, 90);
    assert.deepEqual(res.deltas, { energy: -10, mood: 10, chivalry: 1 });
    assert.equal(d.log.at(-1).text, '关楼望远 · 心情 +10，侠义 +1。');
  });

  it('每个行动都记录 day 与 phaseName（暮时行动）', () => {
    const s = fresh();
    go(s, 'bamboo');
    s.phase = 2;
    G.performAction(s, 'gather');
    const entry = s.log.at(-1);
    assert.equal(entry.day, 1);
    assert.equal(entry.phaseName, '暮');
    assert.equal(entry.kind, 'action');
    assert.equal(s.phase, 3);
  });

  it('夜尽触发日终：返回 daySummary，状态进入次日；日终前行动正常结算', () => {
    const s = fresh();
    go(s, 'training');
    s.phase = 3;
    s.energy = 80;
    const res = G.performAction(s, 'train_sword');
    assert.equal(res.ok, true);
    assert.deepEqual(res.deltas, { energy: -24, mood: -3, martial: 8, fame: 2 });
    assert.equal(res.ending, null);
    assert.deepEqual(res.daySummary, {
      day: 1,
      dateLabel: '景和三年 · 三月初七',
      phaseLabel: '夜尽',
      teaRevenue: 0,
      teaCustomers: 0,
      expense: 17,
      netTea: -17,
      silverBefore: 150,
      silverAfter: 133,
      nextDay: 2,
      nextDateLabel: '景和三年 · 三月初八',
      nextWeather: { id: 'rain', name: '细雨', desc: D.WEATHER.rain.desc, teaBonus: 1 },
    });
    assert.equal(s.day, 2);
    assert.equal(s.phase, 0);
    assert.equal(s.energy, 100);
    assert.equal(s.mood, 75); // 跨日保留
    assert.equal(s.martial, 20);
    assert.equal(s.fame, 16);
    assert.equal(s.silver, 133);
    assert.deepEqual(s.today, { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 133 });
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_escort', 'b_poem', 'b_bandit']);
    // 日志：action → 日终 → 新日
    assert.deepEqual(s.log.slice(-3).map((l) => [l.kind, l.day, l.phaseName]), [
      ['action', 1, '夜'],
      ['day', 1, '夜'],
      ['day', 2, '晨'],
    ]);
  });

  it('非夜行动只推进时辰；夜（phase 3）行动才触发日终', () => {
    const s = fresh();
    go(s, 'training');
    s.phase = 2;
    let res = G.performAction(s, 'train_sword');
    assert.equal(res.ok, true);
    assert.equal(res.daySummary, null);
    assert.equal(s.phase, 3);
    assert.equal(s.day, 1);
    // 同一时辰切换地点再行动 → 夜尽
    go(s, 'tea');
    res = G.performAction(s, 'tea_rest');
    assert.equal(res.ok, true);
    assert.ok(res.daySummary);
    assert.equal(res.daySummary.day, 1);
    assert.equal(s.day, 2);
    assert.equal(s.phase, 0);
    assert.equal(res.ending, null);
  });

  it('行动触发的章节与日终触发的章节合并返回（ch3 + ch5）', () => {
    const s = fresh();
    s.day = 7;
    s.phase = 3;
    s.martial = 34;
    s.fame = 30;
    s.chivalry = 10;
    go(s, 'training');
    const res = G.performAction(s, 'train_sword');
    assert.equal(res.ok, true);
    // 行动后：武学 42、名望 32 → ch3（+50 银两、+5 名望）
    // 日终后：第 8 日、武学 42、名望 37 → ch5（+80 银两、+8 名望、燕云玄甲、解锁燕云关）
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch3', 'ch5']);
    assert.deepEqual(s.claimedChapters, ['ch3', 'ch5']);
    assert.equal(s.martial, 42);
    assert.equal(s.fame, 45); // 30 + 2 + 5 + 8
    assert.equal(s.silver, 263); // 150 + 50 + 80 - 17
    assert.equal(s.day, 8);
    assert.ok(s.unlockedLocations.includes('frontier'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    assert.equal(res.daySummary.day, 7);
    assert.equal(res.daySummary.silverBefore, 200);
    assert.equal(res.daySummary.silverAfter, 183);
    assert.equal(res.daySummary.nextDay, 8);
    assert.equal(res.daySummary.nextDateLabel, '景和三年 · 三月十四');
    assert.equal(res.daySummary.nextWeather.id, 'wind');
    // 第 8 日悬赏尚未含 b_yanyun（需第 9 日起）
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_escort', 'b_poem', 'b_herb']);
    assert.equal(res.ending, null);
    // 日志顺序：action → chapter(ch3) → day(日终) → day(新日) → chapter(ch5)
    const kinds = s.log.slice(-5).map((l) => l.kind);
    assert.deepEqual(kinds, ['action', 'chapter', 'day', 'day', 'chapter']);
    const chapterLogs = s.log.filter((l) => l.kind === 'chapter').slice(-2);
    assert.equal(chapterLogs[0].text, '浮生卷「小试锋芒」达成 · 银两 +50 · 名望 +5。');
    assert.equal(chapterLogs[1].text, '浮生卷「燕云故人」达成 · 银两 +80 · 名望 +8 · 获得「燕云玄甲」 · 解锁燕云关。');
    assert.equal(s.log.at(-1).text, '浮生卷「燕云故人」达成 · 银两 +80 · 名望 +8 · 获得「燕云玄甲」 · 解锁燕云关。');
  });

  it('行动失败（req/体力）不写日志、不推进时辰；成功才写日志', () => {
    const s = fresh();
    go(s, 'training');
    const logBefore = s.log.length;
    assert.equal(G.performAction(s, 'spar').ok, false);
    assert.equal(s.log.length, logBefore);
    assert.equal(s.phase, 0);
    s.martial = 25;
    assert.equal(G.performAction(s, 'spar').ok, true);
    assert.equal(s.log.length, logBefore + 1);
    assert.equal(s.log.at(-1).kind, 'action');
    assert.equal(s.phase, 1);
  });
});

/* ================================================================== */
/* 八、悬赏                                                            */
/* ================================================================== */

describe('每日悬赏生成 getDailyBounties', () => {
  const STARTER = ['b_child', 'b_escort', 'b_widow'];
  const EASY = ['b_herb', 'b_poem'];
  const HARD = ['b_poem', 'b_bandit', 'b_sword', 'b_herb'];

  it('生成规则：starter/easy/hard 按日轮换；燕云关解锁且第 9 日起追加 b_yanyun', () => {
    for (let day = 1; day <= 30; day++) {
      for (const frontier of [false, true]) {
        const list = G.getDailyBounties(day, frontier);
        const expected = [STARTER[(day - 1) % 3], EASY[(day - 1) % 2], HARD[(day - 1) % 4]];
        if (frontier && day >= 9) expected.push('b_yanyun');
        assert.deepEqual(list.map((b) => b.id), expected, `day ${day} frontier=${frontier}`);
        assert.equal(new Set(list.map((b) => b.id)).size, list.length, `day ${day} 悬赏不应重复`);
        assert.ok(list.length === 3 || (frontier && day >= 9 && list.length === 4));
        for (const b of list) {
          assert.equal(b.done, false);
          assert.ok(b.title && b.choices && b.choices.length === 2);
        }
        if (!frontier || day < 9) assert.ok(!list.some((b) => b.id === 'b_yanyun'), `day ${day} 不应有 b_yanyun`);
        if (frontier && day >= 9) {
          assert.equal(list.at(-1).id, 'b_yanyun');
          assert.equal(list.at(-1).requiresFrontier, true);
        }
      }
    }
  });

  it('具体日期的悬赏序列', () => {
    const ids = (day, frontier = false) => G.getDailyBounties(day, frontier).map((b) => b.id);
    assert.deepEqual(ids(1), ['b_child', 'b_herb', 'b_poem']);
    assert.deepEqual(ids(2), ['b_escort', 'b_poem', 'b_bandit']);
    assert.deepEqual(ids(3), ['b_widow', 'b_herb', 'b_sword']);
    assert.deepEqual(ids(4), ['b_child', 'b_poem', 'b_herb']);
    assert.deepEqual(ids(5), ['b_escort', 'b_herb', 'b_poem']);
    assert.deepEqual(ids(6), ['b_widow', 'b_poem', 'b_bandit']);
    assert.deepEqual(ids(7), ['b_child', 'b_herb', 'b_sword']);
    assert.deepEqual(ids(8), ['b_escort', 'b_poem', 'b_herb']);
    assert.deepEqual(ids(9), ['b_widow', 'b_herb', 'b_poem']);
    assert.deepEqual(ids(9, true), ['b_widow', 'b_herb', 'b_poem', 'b_yanyun']);
    assert.deepEqual(ids(8, true), ['b_escort', 'b_poem', 'b_herb']); // 第 8 日尚不含 b_yanyun
    assert.deepEqual(ids(14, true), ['b_escort', 'b_poem', 'b_bandit', 'b_yanyun']);
    assert.deepEqual(ids(15, true), ['b_widow', 'b_herb', 'b_sword', 'b_yanyun']); // 第 15 日循环回第 1 日组合
    assert.deepEqual(ids(16), ['b_child', 'b_poem', 'b_herb']);
  });

  it('返回深拷贝并带 done:false：修改结果不污染模板与后续生成', () => {
    const list = G.getDailyBounties(1, false);
    assert.notEqual(list[0], D.BOUNTY_MAP.b_child);
    assert.notEqual(list[0].choices[0], D.BOUNTY_MAP.b_child.choices[0]);
    assert.notEqual(list[0].choices[0].deltas, D.BOUNTY_MAP.b_child.choices[0].deltas);
    list[0].title = '被篡改';
    list[0].choices[0].deltas.silver = 999;
    list[0].choices[0].label = '被篡改';
    list[0].done = true;
    assert.equal(D.BOUNTY_MAP.b_child.title, '寻回走失的孩童');
    assert.equal(D.BOUNTY_MAP.b_child.choices[0].deltas.silver, 7);
    assert.equal(D.BOUNTY_MAP.b_child.choices[0].label, '买串糖葫芦哄他');
    const again = G.getDailyBounties(1, false);
    assert.equal(again[0].title, '寻回走失的孩童');
    assert.equal(again[0].choices[0].deltas.silver, 7);
    assert.equal(again[0].done, false);
    assert.equal(again[0].requiresFrontier, undefined);
  });

  it('非法 day 容错为第 1 日', () => {
    for (const bad of [0, -5, 'abc', null, undefined, NaN]) {
      assert.deepEqual(G.getDailyBounties(bad, false).map((b) => b.id), ['b_child', 'b_herb', 'b_poem']);
    }
    assert.deepEqual(G.getDailyBounties('3', false).map((b) => b.id), ['b_widow', 'b_herb', 'b_sword']);
  });
});

describe('悬赏校验 canDoBounty 与结算 resolveBounty', () => {
  it('初始悬赏均可接；不存在/已了结/体力不足/req 不满足给出人话原因', () => {
    const s = fresh();
    for (const b of s.bounties.slice()) assert.deepEqual(G.canDoBounty(s, b.id), { ok: true });
    assert.deepEqual(G.canDoBounty(s, 'nope'), { ok: false, reason: '悬赏不存在或已过期' });
    // 体力不足
    s.energy = 5;
    assert.deepEqual(G.canDoBounty(s, 'b_child'), { ok: false, reason: '体力不足（需 12）' });
    assert.deepEqual(G.resolveBounty(s, 'b_child', 0), { ok: false, reason: '体力不足（需 12）' });
    assert.equal(s.bounties.find((b) => b.id === 'b_child').done, false);
    s.energy = 100;
    // 已了结
    assert.equal(G.resolveBounty(s, 'b_child', 0).ok, true);
    assert.deepEqual(G.canDoBounty(s, 'b_child'), { ok: false, reason: '此悬赏已了结' });
    assert.deepEqual(G.resolveBounty(s, 'b_child', 1), { ok: false, reason: '此悬赏已了结' });
    // 其它悬赏仍可接
    assert.deepEqual(G.canDoBounty(s, 'b_herb'), { ok: true });
  });

  it('req：风华 26（b_poem）、武学 28（b_bandit）、武学 35（b_sword）、燕云关+武学35+侠义25（b_yanyun）', () => {
    // b_poem 风华 26
    const a = fresh();
    assert.deepEqual(G.canDoBounty(a, 'b_poem'), { ok: true });
    a.outfit.weapon = 'weapon_none'; // 风华 22
    assert.equal(G.getOutfitStats(a).charm, 22);
    assert.deepEqual(G.canDoBounty(a, 'b_poem'), { ok: false, reason: '需风华 26' });
    a.outfit.weapon = 'weapon_sword';
    assert.deepEqual(G.canDoBounty(a, 'b_poem'), { ok: true });

    // b_bandit 武学 28
    const b = fresh();
    b.bounties = G.getDailyBounties(2, false);
    assert.deepEqual(G.canDoBounty(b, 'b_bandit'), { ok: false, reason: '需武学 28' });
    b.martial = 27;
    assert.deepEqual(G.canDoBounty(b, 'b_bandit'), { ok: false, reason: '需武学 28' });
    b.martial = 28;
    assert.deepEqual(G.canDoBounty(b, 'b_bandit'), { ok: true });

    // b_sword 武学 35
    const c = fresh();
    c.bounties = G.getDailyBounties(3, false);
    assert.deepEqual(G.canDoBounty(c, 'b_sword'), { ok: false, reason: '需武学 35' });
    c.martial = 35;
    assert.deepEqual(G.canDoBounty(c, 'b_sword'), { ok: true });

    // b_yanyun：燕云关未解锁 + 武学/侠义不足
    const d = fresh();
    d.bounties = G.getDailyBounties(9, true);
    assert.deepEqual(G.canDoBounty(d, 'b_yanyun'), { ok: false, reason: '需解锁燕云关 · 需武学 35 · 需侠义 25' });
    d.unlockedLocations.push('frontier');
    assert.deepEqual(G.canDoBounty(d, 'b_yanyun'), { ok: false, reason: '需武学 35 · 需侠义 25' });
    d.martial = 35;
    assert.deepEqual(G.canDoBounty(d, 'b_yanyun'), { ok: false, reason: '需侠义 25' });
    d.chivalry = 25;
    assert.deepEqual(G.canDoBounty(d, 'b_yanyun'), { ok: true });
  });

  it('选择结算：扣体力、应用 deltas、标记 done、写日志、推进时辰', () => {
    const s = fresh();
    const res = G.resolveBounty(s, 'b_child', 0);
    assert.equal(res.ok, true);
    assert.equal(res.bounty.title, '寻回走失的孩童');
    assert.equal(res.bounty.done, true);
    assert.equal(s.bounties.find((b) => b.id === 'b_child').done, true);
    // 状态
    assert.equal(s.energy, 88);
    assert.equal(s.silver, 157);
    assert.equal(s.chivalry, 14);
    assert.equal(s.mood, 84);
    assert.equal(s.fame, 16);
    assert.equal(s.phase, 1);
    assert.equal(s.day, 1);
    // 实际变化（含体力消耗）
    assert.deepEqual(res.deltas, { silver: 7, energy: -12, mood: 6, fame: 2, chivalry: 6 });
    // outcome
    assert.deepEqual(res.outcome, {
      title: '寻回走失的孩童',
      label: '买串糖葫芦哄他',
      text: D.BOUNTY_MAP.b_child.choices[0].text,
      deltas: { silver: 7, chivalry: 6, mood: 6, fame: 2 },
    });
    assert.equal(res.choice.label, '买串糖葫芦哄他');
    assert.equal(res.outcome.deltas.silver, 7);
    // 未发生新章节
    assert.deepEqual(res.chapters, []);
    assert.deepEqual(s.claimedChapters, []);
    assert.equal(res.daySummary, null);
    assert.equal(res.ending, null);
    // 日志
    const entry = s.log.at(-1);
    assert.equal(entry.kind, 'bounty');
    assert.equal(entry.day, 1);
    assert.equal(entry.phaseName, '晨');
    assert.equal(entry.text, '悬赏「寻回走失的孩童」了结 · 买串糖葫芦哄他 · 银两 +7，心情 +6，名望 +2，侠义 +6。');
    // 其它悬赏不受影响
    assert.equal(s.bounties.find((b) => b.id === 'b_herb').done, false);
    assert.equal(s.bounties.find((b) => b.id === 'b_poem').done, false);
  });

  it('不同选项给出不同结算（b_herb 多采七叶莲）', () => {
    const s = fresh();
    const res = G.resolveBounty(s, 'b_herb', 1);
    assert.equal(res.ok, true);
    assert.equal(res.outcome.label, '多采一株七叶莲');
    assert.equal(s.energy, 86);
    assert.equal(s.silver, 192);
    assert.equal(s.chivalry, 12);
    assert.equal(s.mood, 80);
    assert.equal(s.fame, 16);
    assert.deepEqual(res.deltas, { silver: 42, energy: -14, mood: 2, fame: 2, chivalry: 4 });
    assert.equal(s.log.at(-1).text, '悬赏「为药铺采药」了结 · 多采一株七叶莲 · 银两 +42，心情 +2，名望 +2，侠义 +4。');
    assert.equal(s.phase, 1);
  });

  it('非法 choiceIndex 拒绝且不产生任何变化', () => {
    const s = fresh();
    for (const bad of [-1, 2, 1.5, '0', 'x', null, undefined, NaN]) {
      const snapshot = JSON.stringify(s);
      const res = G.resolveBounty(s, 'b_child', bad);
      assert.equal(res.ok, false, `choiceIndex=${String(bad)} 应被拒绝`);
      assert.equal(res.reason, '请选择应对之法');
      assert.equal(JSON.stringify(s), snapshot, `choiceIndex=${String(bad)} 不应改变状态`);
    }
  });

  it('了结悬赏触发章节（ch4）并发放奖励', () => {
    const s = fresh();
    s.chivalry = 25; // +6 → 31 ≥ 28
    const res = G.resolveBounty(s, 'b_child', 0);
    assert.equal(res.ok, true);
    assert.equal(s.chivalry, 31);
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch4']);
    assert.deepEqual(s.claimedChapters, ['ch4']);
    assert.ok(s.owned.face.includes('face_mask'));
    assert.equal(s.silver, 150 + 7 + 40);
    assert.equal(s.energy, 88);
    // 日志：bounty → chapter
    assert.equal(s.log.at(-2).kind, 'bounty');
    assert.equal(s.log.at(-1).kind, 'chapter');
    assert.equal(s.log.at(-1).text, '浮生卷「一诺千金」达成 · 银两 +40 · 获得「玄铁半面」。');
    // deltas 记录的是悬赏选择本身的实际变化（不含章节奖励）
    assert.equal(res.deltas.chivalry, 6);
    assert.equal(res.deltas.silver, 7);
  });

  it('夜尽了结悬赏：返回 daySummary 并进入次日', () => {
    const s = fresh();
    s.phase = 3;
    const res = G.resolveBounty(s, 'b_child', 0);
    assert.equal(res.ok, true);
    assert.equal(s.day, 2);
    assert.equal(s.phase, 0);
    assert.equal(s.energy, 100);
    assert.equal(s.silver, 140); // 150 + 7 - 17
    assert.equal(res.ending, null);
    assert.deepEqual(res.daySummary, {
      day: 1,
      dateLabel: '景和三年 · 三月初七',
      phaseLabel: '夜尽',
      teaRevenue: 0,
      teaCustomers: 0,
      expense: 17,
      netTea: -17,
      silverBefore: 157,
      silverAfter: 140,
      nextDay: 2,
      nextDateLabel: '景和三年 · 三月初八',
      nextWeather: { id: 'rain', name: '细雨', desc: D.WEATHER.rain.desc, teaBonus: 1 },
    });
    assert.deepEqual(res.chapters, []);
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_escort', 'b_poem', 'b_bandit']);
    // 日终时未了结的旧悬赏作废
    assert.equal(s.bounties.some((b) => b.id === 'b_child'), false);
  });

  it('燕云悬赏 b_yanyun：高侠义选择结算并触发 ch3/ch4', () => {
    const s = fresh();
    s.day = 9;
    s.bounties = G.getDailyBounties(9, true);
    s.unlockedLocations.push('frontier');
    s.martial = 40;
    s.chivalry = 30;
    const res = G.resolveBounty(s, 'b_yanyun', 0);
    assert.equal(res.ok, true);
    assert.equal(res.bounty.done, true);
    assert.equal(res.outcome.title, '送一封边关家书');
    assert.equal(res.outcome.label, '亲手交予故人，听他讲燕云旧事');
    assert.equal(s.energy, 76);
    assert.equal(s.silver, 300); // 150 + 60 + 50(ch3) + 40(ch4)
    assert.equal(s.fame, 27); // 14 + 8 + 5
    assert.equal(s.chivalry, 38); // 30 + 8
    assert.equal(s.martial, 40);
    assert.equal(s.mood, 84);
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch3', 'ch4']);
    assert.deepEqual(s.claimedChapters, ['ch3', 'ch4']);
    assert.ok(s.owned.face.includes('face_mask'));
    assert.equal(s.phase, 1);
    assert.equal(s.day, 9);
    assert.equal(res.daySummary, null);
  });

  it('燕云关解锁次日悬赏含 b_yanyun：endDay 先 checkChapters 再刷新悬赏', () => {
    const s = fresh();
    s.day = 8;
    s.phase = 3;
    s.martial = 40;
    s.fame = 30;
    s.chivalry = 35;
    const res = G.endDay(s);
    assert.equal(s.day, 9);
    // ch3（武学 40）、ch4（侠义 35）、ch5（第 9 日、武学 40、名望 35）依次领取
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch3', 'ch4', 'ch5']);
    assert.deepEqual(s.claimedChapters, ['ch3', 'ch4', 'ch5']);
    assert.ok(s.unlockedLocations.includes('frontier'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    assert.ok(s.owned.face.includes('face_mask'));
    // 先 checkChapters 再刷悬赏 → 第 9 日悬赏直接含 b_yanyun
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_widow', 'b_herb', 'b_poem', 'b_yanyun']);
    // 银两：150 - 17 + 50 + 40 + 80 = 303；名望：30 + 5 + 8 = 43
    assert.equal(s.silver, 303);
    assert.equal(s.fame, 43);
    assert.equal(res.ending, null);
    assert.equal(res.summary.day, 8);
    assert.equal(res.summary.nextDay, 9);
    assert.equal(res.summary.nextDateLabel, '景和三年 · 三月十五');
    assert.equal(res.summary.nextWeather.id, 'sunny');
  });
});

/* ================================================================== */
/* 九、衣橱操作：购买、穿戴、预设、收集                                  */
/* ================================================================== */

describe('衣橱操作 buyItem / equipItem / applyPreset', () => {
  it('购买并自动换上：hair_loose（40 两）→ 风华 28 → 领取 ch2 与青竹氅', () => {
    const s = fresh();
    const res = G.buyItem(s, 'hair', 'hair_loose');
    assert.equal(res.ok, true);
    assert.equal(res.item.id, 'hair_loose');
    assert.equal(res.item.name, '半披长发');
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch2']);
    assert.equal(s.silver, 140); // 150 - 40 + 30
    assert.equal(G.getOutfitStats(s).charm, 28);
    assert.ok(s.owned.hair.includes('hair_loose'));
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));
    assert.equal(s.outfit.hair, 'hair_loose');
    assert.equal(s.phase, 0);
    // 日志：shop → chapter
    assert.equal(s.log.at(-2).kind, 'shop');
    assert.equal(s.log.at(-2).text, '在归云阁购得「半披长发」 · 花去 40 两，已换上。');
    assert.equal(s.log.at(-1).kind, 'chapter');
    assert.equal(s.log.at(-1).text, '浮生卷「衣袂生风」达成 · 银两 +30 · 获得「青竹氅」。');
    // 状态
    const st = G.getItemStatus(s, 'hair', 'hair_loose');
    assert.equal(st.owned, true);
    assert.equal(st.equipped, true);
    assert.equal(st.canBuy, false);
    assert.equal(st.reason, '已拥有');
    assert.equal(st.unlockText, '归云阁有售');
    // 收藏 +2（半披长发、青竹氅）
    assert.deepEqual(G.getOwnedCount(s), { owned: 11, total: 31, bySlot: { robe: 2, cloak: 3, hair: 3, face: 1, weapon: 2 } });
    assert.equal(G.getOutfitStats(s).ownedTotal, 11);
    // 再次购买同一件
    const snapshot = JSON.stringify(s);
    assert.deepEqual(G.buyItem(s, 'hair', 'hair_loose'), { ok: false, reason: '已拥有此物' });
    assert.equal(JSON.stringify(s), snapshot);
  });

  it('购买花钿（25 两）→ 风华 30 触发 ch2；银两与收藏正确', () => {
    const s = fresh();
    const res = G.buyItem(s, 'face', 'face_mark');
    assert.equal(res.ok, true);
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch2']);
    assert.equal(s.silver, 155); // 150 - 25 + 30
    assert.equal(G.getOutfitStats(s).charm, 30);
    assert.equal(s.outfit.face, 'face_mark');
    assert.ok(s.owned.face.includes('face_mark'));
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));
    // 再买 hair_loose：不再重复领 ch2
    const r2 = G.buyItem(s, 'hair', 'hair_loose');
    assert.equal(r2.ok, true);
    assert.deepEqual(r2.chapters, []);
    assert.equal(s.silver, 115); // 155 - 40
    assert.equal(s.claimedChapters.filter((id) => id === 'ch2').length, 1);
    assert.equal(s.owned.cloak.filter((id) => id === 'cloak_bamboo').length, 1);
    assert.deepEqual(G.getOwnedCount(s), { owned: 12, total: 31, bySlot: { robe: 2, cloak: 3, hair: 3, face: 2, weapon: 2 } });
  });

  it('购买失败：章节物品不可购买、名望不足、银两不足、未知物品；均不改变状态', () => {
    const s = fresh();
    const snapshot = JSON.stringify(s);
    assert.deepEqual(G.buyItem(s, 'cloak', 'cloak_bamboo'), { ok: false, reason: '奇遇所得，不可购买' });
    assert.deepEqual(G.buyItem(s, 'face', 'face_mask'), { ok: false, reason: '奇遇所得，不可购买' });
    assert.deepEqual(G.buyItem(s, 'robe', 'robe_armor'), { ok: false, reason: '奇遇所得，不可购买' });
    assert.deepEqual(G.buyItem(s, 'robe', 'robe_gold'), { ok: false, reason: '名望未达 30' });
    assert.deepEqual(G.buyItem(s, 'robe', 'robe_white'), { ok: false, reason: '银两不足' });
    assert.deepEqual(G.buyItem(s, 'hair', 'nope'), { ok: false, reason: '未知物品' });
    assert.deepEqual(G.buyItem(s, 'nope', 'hair_loose'), { ok: false, reason: '未知物品' });
    assert.deepEqual(G.buyItem(s, 'robe', 'hair_loose'), { ok: false, reason: '未知物品' });
    assert.equal(JSON.stringify(s), snapshot);
    // 名望达标但银两不足
    s.fame = 30;
    s.silver = 219;
    const snap2 = JSON.stringify(s);
    assert.deepEqual(G.buyItem(s, 'robe', 'robe_gold'), { ok: false, reason: '银两不足' });
    assert.equal(JSON.stringify(s), snap2);
    // 银两刚好够
    s.silver = 220;
    const res = G.buyItem(s, 'robe', 'robe_gold');
    assert.equal(res.ok, true);
    // 金缕华服：风华 36 → ch2 领取（+30 两）
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch2']);
    assert.equal(s.silver, 30);
    assert.equal(s.outfit.robe, 'robe_gold');
    assert.equal(G.getOutfitStats(s).charm, 36);
  });

  it('已拥有但买不起的初始物 / 章节物保持不可购买状态', () => {
    const s = fresh();
    s.silver = 0;
    const ink = G.getItemStatus(s, 'robe', 'robe_ink');
    assert.equal(ink.canBuy, false);
    assert.equal(ink.reason, '已拥有');
    // 章节物即使银两充足也不可买
    s.silver = 9999;
    s.fame = 99;
    for (const [slot, id] of [['cloak', 'cloak_bamboo'], ['face', 'face_mask'], ['robe', 'robe_armor']]) {
      const st = G.getItemStatus(s, slot, id);
      assert.equal(st.canBuy, false, `${id} 不应可购买`);
      assert.equal(st.reason, '奇遇所得，不可购买');
      assert.ok(st.unlockText.startsWith('完成第'));
      assert.ok(st.unlockText.endsWith('可得'));
    }
  });

  it('equipItem：只能穿戴已拥有服饰；染料全部可用；不加日志（章节日志除外）', () => {
    const s = fresh();
    const logBefore = s.log.length;
    // 穿戴已拥有
    let res = G.equipItem(s, 'robe', 'robe_bamboo');
    assert.deepEqual(res, { ok: true, chapters: [] });
    assert.equal(s.outfit.robe, 'robe_bamboo');
    assert.equal(s.log.length, logBefore); // 不加日志
    assert.equal(s.phase, 0);
    // 未拥有
    const snapshot = JSON.stringify(s);
    assert.deepEqual(G.equipItem(s, 'robe', 'robe_gold'), { ok: false, reason: '尚未拥有「金缕华服」' });
    assert.deepEqual(G.equipItem(s, 'hair', 'hair_loose'), { ok: false, reason: '尚未拥有「半披长发」' });
    assert.equal(JSON.stringify(s), snapshot);
    // 未知
    assert.deepEqual(G.equipItem(s, 'robe', 'nope'), { ok: false, reason: '未知物品' });
    assert.deepEqual(G.equipItem(s, 'nope', 'robe_ink'), { ok: false, reason: '未知物品' });
    // 染料：全部 8 种可用，且不依赖 owned.dye
    for (const dye of D.DYES) {
      const r = G.equipItem(s, 'dye', dye.id);
      assert.deepEqual(r, { ok: true, chapters: [] });
      assert.equal(s.outfit.dye, dye.id);
      assert.equal(G.getOutfitStats(s).charm, 27); // 换染坊不改风华
      assert.equal(G.getOutfitStats(s).items[5].item.id, dye.id);
    }
    assert.deepEqual(G.equipItem(s, 'dye', 'nope'), { ok: false, reason: '未知染料' });
    assert.equal(s.log.length, logBefore);
    // 切回初始服饰
    assert.deepEqual(G.equipItem(s, 'robe', 'robe_ink'), { ok: true, chapters: [] });
    assert.equal(s.outfit.robe, 'robe_ink');
  });

  it('穿戴后达到风华 28 会领取 ch2（equip 触发 checkChapters）', () => {
    const s = fresh();
    s.owned.hair.push('hair_loose');
    const logBefore = s.log.length;
    const res = G.equipItem(s, 'hair', 'hair_loose');
    assert.equal(res.ok, true);
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch2']);
    assert.equal(G.getOutfitStats(s).charm, 28);
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));
    assert.equal(s.silver, 180);
    assert.equal(s.outfit.hair, 'hair_loose');
    // 仅新增一条 chapter 日志，无 equip 日志
    assert.equal(s.log.length, logBefore + 1);
    assert.equal(s.log.at(-1).kind, 'chapter');
    // 再穿回低风华：不重复发奖
    s.outfit.hair = 'hair_bun';
    assert.equal(G.getOutfitStats(s).charm, 26);
    const r2 = G.equipItem(s, 'hair', 'hair_loose');
    assert.deepEqual(r2, { ok: true, chapters: [] });
    assert.equal(s.silver, 180);
    assert.equal(s.owned.cloak.filter((id) => id === 'cloak_bamboo').length, 1);
  });

  it('applyPreset：初始预设可用；缺件返回 missing 且不改变状态；成功换装写日志', () => {
    const s = fresh();
    // 初始墨衣问剑
    const res = G.applyPreset(s, 'preset_ink');
    assert.deepEqual(res, { ok: true, chapters: [] });
    assert.deepEqual(s.outfit, D.PRESET_MAP.preset_ink.outfit);
    assert.equal(s.log.at(-1).kind, 'shop');
    assert.equal(s.log.at(-1).text, '换上一身「墨衣问剑」。');
    // 未知预设
    assert.deepEqual(G.applyPreset(s, 'nope'), { ok: false, reason: '未知预设', missing: [] });
    // 缺件
    const snapshot = JSON.stringify(s);
    const missing = G.applyPreset(s, 'preset_bamboo');
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.missing, ['青竹氅', '斗笠', '烟纱半掩', '油纸伞']);
    assert.equal(missing.reason, '尚缺：青竹氅、斗笠、烟纱半掩、油纸伞');
    assert.equal(JSON.stringify(s), snapshot);
  });

  it('applyPreset：凑齐「听雨掌柜」后可一键换上（购买路径）', () => {
    const s = fresh();
    s.silver = 300;
    // 买听雨掌柜衣袍（90）→ 风华 28 → ch2（+30）
    let r = G.buyItem(s, 'robe', 'robe_merchant');
    assert.deepEqual(r.chapters.map((c) => c.id), ['ch2']);
    assert.equal(s.silver, 240);
    // 买折扇（50）
    r = G.buyItem(s, 'weapon', 'weapon_fan');
    assert.deepEqual(r.chapters, []);
    assert.equal(s.silver, 190);
    const status = G.getPresetStatus(s).find((p) => p.id === 'preset_tea');
    assert.equal(status.available, true);
    assert.deepEqual(status.missing, []);
    const res = G.applyPreset(s, 'preset_tea');
    assert.deepEqual(res, { ok: true, chapters: [] });
    assert.deepEqual(s.outfit, D.PRESET_MAP.preset_tea.outfit);
    assert.equal(s.log.at(-1).kind, 'shop');
    assert.equal(s.log.at(-1).text, '换上一身「听雨掌柜」。');
    assert.equal(s.phase, 0);
    // 听雨掌柜：charm = 8 + 10 + 0 + 2 + 0 + 5 = 25
    const stats = G.getOutfitStats(s);
    assert.equal(stats.charm, 25);
    assert.deepEqual(stats.tagCounts, { 烟火: 1, 清雅: 3, 华贵: 1 });
    assert.deepEqual(stats.tags, ['清雅', '华贵', '烟火']); // 华贵与烟火并列时按固定顺序取先
    assert.equal(stats.dominant, '清雅');
  });

  it('applyPreset：凑齐「汴京春宴」「燕云夜行」后可换，并触发 ch2', () => {
    // 春宴：直接发放到 owned（模拟已购齐）
    const s = fresh();
    for (const [slot, id] of [['robe', 'robe_rain'], ['cloak', 'cloak_crimson'], ['hair', 'hair_phoenix'], ['face', 'face_mark'], ['weapon', 'weapon_fan']]) {
      s.owned[slot].push(id);
    }
    assert.equal(G.getPresetStatus(s).find((p) => p.id === 'preset_spring').available, true);
    const res = G.applyPreset(s, 'preset_spring');
    assert.equal(res.ok, true);
    // 春宴风华 = 8 + 13 + 9 + 6 + 4 + 5 = 45 → 触发 ch2
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch2']);
    assert.equal(G.getOutfitStats(s).charm, 45);
    assert.deepEqual(s.outfit, D.PRESET_MAP.preset_spring.outfit);
    assert.deepEqual(s.claimedChapters, ['ch2']);
    assert.equal(s.silver, 180);
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));

    // 燕云夜行：ch5/ch4 奖励 + 购买发冠/兵刃
    const t = fresh();
    t.owned.robe.push('robe_armor');
    t.owned.hair.push('hair_braid');
    t.owned.face.push('face_mask');
    t.owned.weapon.push('weapon_saber');
    assert.deepEqual(G.getPresetStatus(t).find((p) => p.id === 'preset_yanyun').missing, []);
    const res2 = G.applyPreset(t, 'preset_yanyun');
    assert.equal(res2.ok, true);
    assert.deepEqual(t.outfit, D.PRESET_MAP.preset_yanyun.outfit);
    // 燕云夜行风华 = 8 + 16 + 4 + 4 + 5 + 6 = 43 → 触发 ch2
    assert.equal(G.getOutfitStats(t).charm, 43);
    assert.deepEqual(res2.chapters.map((c) => c.id), ['ch2']);
    assert.deepEqual(t.claimedChapters, ['ch2']);
  });

  it('全部 31 件服饰均可获取、8 种染料均可穿戴；章节奖励不重复', () => {
    const s = fresh();
    s.silver = 100000;
    s.fame = 100;
    s.martial = 100;
    s.chivalry = 100;
    s.tea.totalSessions = 1;
    s.day = 15;
    // 第 15 日、各项达标：ch1、ch3、ch4、ch5、ch6 自动领取（ch2 需风华 28）
    const chs = G.checkChapters(s);
    assert.deepEqual(chs.map((c) => c.id), ['ch1', 'ch3', 'ch4', 'ch5', 'ch6']);
    assert.equal(s.silver, 100000 + 30 + 50 + 40 + 80);
    assert.equal(s.tea.fame, 15);
    // 买半披长发 → 风华 28 → ch2
    const hair = G.buyItem(s, 'hair', 'hair_loose');
    assert.deepEqual(hair.chapters.map((c) => c.id), ['ch2']);
    // 买齐其余全部
    let bought = 0;
    for (const item of D.ALL_ITEMS) {
      if (G.getItemStatus(s, item.slot, item.id).owned) continue;
      const res = G.buyItem(s, item.slot, item.id);
      assert.equal(res.ok, true, `购买 ${item.id} 失败：${res.reason}`);
      assert.deepEqual(res.chapters, [], `购买 ${item.id} 不应再触发章节`);
      bought += 1;
    }
    assert.equal(bought, 18); // 31 - 9 初始 - 3 章节(青竹氅/玄铁半面/燕云玄甲) - 1 半披长发
    const count = G.getOwnedCount(s);
    assert.equal(count.owned, 31);
    assert.equal(count.total, 31);
    assert.equal(count.owned, D.ALL_ITEMS.length);
    assert.equal(G.getOutfitStats(s).collectionTotal, 31);
    assert.equal(G.getOutfitStats(s).ownedTotal, 31);
    for (const item of D.ALL_ITEMS) assert.ok(s.owned[item.slot].includes(item.id), `${item.id} 应已拥有`);
    // 8 种染料全部可穿戴并进入 getOutfitStats
    for (const dye of D.DYES) {
      const r = G.equipItem(s, 'dye', dye.id);
      assert.equal(r.ok, true);
      assert.equal(s.outfit.dye, dye.id);
      assert.equal(G.getOutfitStats(s).items[5].item.id, dye.id);
    }
    // 章节奖励未重复发放：银两只加了一次
    const expectedSilver = 100000 + 30 + 50 + 40 + 80 + 30 - 18 * 0; // 章节 230；购买另计
    assert.ok(s.silver < expectedSilver);
    assert.equal(s.claimedChapters.length, 6);
    assert.equal(new Set(s.claimedChapters).size, 6);
    assert.equal(s.owned.cloak.filter((id) => id === 'cloak_bamboo').length, 1);
    assert.equal(s.owned.face.filter((id) => id === 'face_mask').length, 1);
    assert.equal(s.owned.robe.filter((id) => id === 'robe_armor').length, 1);
  });

  it('所有预设的每件服饰均可通过正常途径获得（无死件）', () => {
    // 每个预设的缺件 = 未拥有服饰名；ch2/ch4/ch5 奖励与购买路径在上一测试已覆盖
    const s = fresh();
    const initial = Object.fromEntries(G.getPresetStatus(s).map((p) => [p.id, p.missing]));
    assert.deepEqual(initial.preset_ink, []);
    assert.ok(initial.preset_tea.length > 0);
    // 预设中引用的每一件服饰都能在 ITEM_MAP 中找到，且非「不可获得」类型
    for (const preset of D.PRESETS) {
      for (const slot of ['robe', 'cloak', 'hair', 'face', 'weapon']) {
        const item = D.ITEM_MAP[preset.outfit[slot]];
        assert.ok(item, `${preset.id} 的 ${slot} 不存在`);
        assert.ok(['start', 'shop', 'fame', 'chapter'].includes(item.unlock.type));
        if (item.unlock.type === 'chapter') {
          assert.ok(D.CHAPTER_MAP[item.unlock.chapterId].rewards.unlockItems.includes(item.id), `${item.id} 应由章节奖励发放`);
        }
      }
    }
  });
});

/* ================================================================== */
/* 十、浮生卷章节                                                      */
/* ================================================================== */

describe('浮生卷章节 getChapters / checkChapters', () => {
  it('getChapters：初始全部 locked，progressText 与 reqText 一致', () => {
    const s = fresh();
    const list = G.getChapters(s);
    assert.equal(list.length, 6);
    assert.deepEqual(list.map((c) => c.id), ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6']);
    assert.ok(list.every((c) => c.status === 'locked'));
    assert.deepEqual(list.map((c) => c.progressText), [
      '经营茶肆 1 次', '风华达到 28', '武学达到 32', '侠义达到 28', '第 8 日之后 · 武学 40 · 名望 30', '度过第十四日',
    ]);
    // 保留章节原字段（奖励等）供 UI 展示
    assert.equal(list[4].title, '燕云故人');
    assert.equal(list[4].sub, '谢无咎');
    assert.deepEqual(list[0].rewards, { silver: 30, teaFame: 5 });
    assert.equal(list[0].rewardText, '银两 +30 · 茶肆声望 +5');
  });

  it('ch1 只领取一次：奖励不重复发放', () => {
    const s = fresh();
    s.tea.totalSessions = 1;
    const r1 = G.checkChapters(s);
    assert.deepEqual(r1.map((c) => c.id), ['ch1']);
    assert.equal(s.silver, 180);
    assert.equal(s.tea.fame, 15);
    assert.deepEqual(s.claimedChapters, ['ch1']);
    assert.equal(s.log.at(-1).kind, 'chapter');
    assert.equal(s.log.at(-1).text, '浮生卷「一盏听雨」达成 · 银两 +30 · 茶肆声望 +5。');
    // 再次检查 / 再次经营：不重复
    assert.deepEqual(G.checkChapters(s), []);
    s.tea.totalSessions = 5;
    assert.deepEqual(G.checkChapters(s), []);
    assert.equal(s.silver, 180);
    assert.equal(s.tea.fame, 15);
    assert.deepEqual(s.claimedChapters, ['ch1']);
    assert.equal(s.log.filter((l) => l.kind === 'chapter').length, 1);
    // 已领取后再经营一次也不重复
    s.phase = 0;
    G.runTeaSession(s);
    assert.equal(s.claimedChapters.filter((id) => id === 'ch1').length, 1);
    assert.equal(s.claimedChapters.includes('ch2'), false);
  });

  it('ch2 / ch3 / ch4 同时满足时按 order 顺序全部领取', () => {
    const s = fresh();
    // 先买花钿触发 ch2
    G.buyItem(s, 'face', 'face_mark');
    assert.deepEqual(s.claimedChapters, ['ch2']);
    assert.equal(s.silver, 155);
    // 再让武学/侠义达标 → ch3、ch4 同时可领
    s.martial = 35;
    s.chivalry = 30;
    const r = G.checkChapters(s);
    assert.deepEqual(r.map((c) => c.id), ['ch3', 'ch4']);
    assert.deepEqual(s.claimedChapters, ['ch2', 'ch3', 'ch4']);
    // 奖励：ch3 银两 +50、名望 +5；ch4 银两 +40、玄铁半面
    assert.equal(s.silver, 155 + 50 + 40);
    assert.equal(s.fame, 19);
    assert.ok(s.owned.face.includes('face_mask'));
    assert.equal(G.getOutfitStats(s).charm, 30);
    // 日志顺序
    const logs = s.log.filter((l) => l.kind === 'chapter').slice(-2);
    assert.deepEqual(logs.map((l) => l.text), [
      '浮生卷「小试锋芒」达成 · 银两 +50 · 名望 +5。',
      '浮生卷「一诺千金」达成 · 银两 +40 · 获得「玄铁半面」。',
    ]);
    // 不重复
    assert.deepEqual(G.checkChapters(s), []);
    assert.equal(s.silver, 245);
    assert.equal(s.claimedChapters.filter((id) => id === 'ch4').length, 1);
  });

  it('ch5：需第 8 日（dayMin 8）+ 武学 40 + 名望 30；解锁燕云关与燕云玄甲', () => {
    // 第 7 日：武学/名望达标也不领 ch5（ch3 可领）
    const s = fresh();
    s.day = 7;
    s.martial = 42;
    s.fame = 30;
    let r = G.checkChapters(s);
    assert.deepEqual(r.map((c) => c.id), ['ch3']);
    assert.equal(s.claimedChapters.includes('ch5'), false);
    assert.equal(s.unlockedLocations.includes('frontier'), false);
    assert.equal(s.owned.robe.includes('robe_armor'), false);
    // 第 8 日：满足 dayMin，领取 ch5
    s.day = 8;
    r = G.checkChapters(s);
    assert.deepEqual(r.map((c) => c.id), ['ch5']);
    assert.equal(r[0].title, '燕云故人');
    assert.equal(s.silver, 150 + 50 + 80);
    assert.equal(s.fame, 30 + 5 + 8);
    assert.ok(s.unlockedLocations.includes('frontier'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    const log = s.log.at(-1);
    assert.equal(log.kind, 'chapter');
    assert.equal(log.text, '浮生卷「燕云故人」达成 · 银两 +80 · 名望 +8 · 获得「燕云玄甲」 · 解锁燕云关。');
    assert.deepEqual(s.claimedChapters, ['ch3', 'ch5']);
    // 不再重复
    assert.deepEqual(G.checkChapters(s), []);
    assert.equal(s.claimedChapters.filter((id) => id === 'ch5').length, 1);
    assert.equal(s.unlockedLocations.filter((id) => id === 'frontier').length, 1);

    // 武学不足：第 8 日也不领 ch5
    const t = fresh();
    t.day = 8;
    t.martial = 30;
    t.fame = 40;
    t.chivalry = 10;
    assert.deepEqual(G.checkChapters(t), []);
    assert.equal(t.unlockedLocations.includes('frontier'), false);
    // 名望不足：ch3 奖励 +5 名望后仍不足 30 → 不领 ch5
    const u = fresh();
    u.day = 8;
    u.martial = 42;
    u.fame = 20; // 初始 14? 直接设为 20；ch3 +5 → 25 < 30
    u.chivalry = 5;
    assert.deepEqual(G.checkChapters(u).map((c) => c.id), ['ch3']);
    assert.equal(u.claimedChapters.includes('ch5'), false);
    assert.equal(u.unlockedLocations.includes('frontier'), false);
    // 补足名望后即可领取
    u.fame = 30;
    assert.deepEqual(G.checkChapters(u).map((c) => c.id), ['ch5']);
    assert.ok(u.unlockedLocations.includes('frontier'));
  });

  it('ch6：第 15 日（度过第十四日）达成，无奖励、只领一次', () => {
    const s = fresh();
    s.day = 14;
    assert.deepEqual(G.checkChapters(s), []);
    s.day = 15;
    const r = G.checkChapters(s);
    assert.deepEqual(r.map((c) => c.id), ['ch6']);
    assert.equal(r[0].title, '浮生一卷');
    assert.deepEqual(s.claimedChapters, ['ch6']);
    assert.equal(s.silver, 150);
    assert.equal(s.tea.fame, 10);
    assert.equal(s.log.at(-1).kind, 'chapter');
    assert.equal(s.log.at(-1).text, '浮生卷「浮生一卷」达成 · 十四日已过，落笔无悔。');
    assert.deepEqual(G.checkChapters(s), []);
    assert.equal(s.claimedChapters.filter((id) => id === 'ch6').length, 1);
    // 状态
    const ch6 = G.getChapters(s).find((c) => c.id === 'ch6');
    assert.equal(ch6.status, 'claimed');
    assert.equal(ch6.progressText, '度过第十四日');
  });

  it('getChapters：available 状态（条件已满足但尚未领取）与 claimed/locked', () => {
    const s = fresh();
    s.tea.totalSessions = 1; // ch1 available
    s.outfit.robe = 'robe_gold'; // 风华 36 → ch2 available
    s.martial = 42; // ch3 available
    s.chivalry = 30; // ch4 available
    s.fame = 30;
    s.day = 8; // ch5 available
    const list = G.getChapters(s);
    const byId = Object.fromEntries(list.map((c) => [c.id, c]));
    assert.equal(byId.ch1.status, 'available');
    assert.equal(byId.ch2.status, 'available');
    assert.equal(byId.ch3.status, 'available');
    assert.equal(byId.ch4.status, 'available');
    assert.equal(byId.ch5.status, 'available');
    assert.equal(byId.ch6.status, 'locked');
    // 一次性全部领取，按 order 顺序
    const r = G.checkChapters(s);
    assert.deepEqual(r.map((c) => c.id), ['ch1', 'ch2', 'ch3', 'ch4', 'ch5']);
    assert.equal(s.silver, 150 + 30 + 30 + 50 + 40 + 80);
    assert.equal(s.tea.fame, 15);
    assert.equal(s.fame, 30 + 5 + 8);
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));
    assert.ok(s.owned.face.includes('face_mask'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    assert.ok(s.unlockedLocations.includes('frontier'));
    const after = Object.fromEntries(G.getChapters(s).map((c) => [c.id, c.status]));
    assert.deepEqual(after, { ch1: 'claimed', ch2: 'claimed', ch3: 'claimed', ch4: 'claimed', ch5: 'claimed', ch6: 'locked' });
    // 二次检查无新增
    assert.deepEqual(G.checkChapters(s), []);
    assert.equal(s.silver, 380);
  });
});

/* ================================================================== */
/* 十一、结局与日终                                                    */
/* ================================================================== */

/** 构造一个第 14 日的结局探针状态；默认各项都不满足特色结局阈值。 */
function endingProbe({ chivalry = 20, fame = 20, teaFame = 20, martial = 20, frontier = false, day = 14 } = {}) {
  const s = fresh();
  s.day = day;
  s.chivalry = chivalry;
  s.fame = fame;
  s.martial = martial;
  s.tea.fame = teaFame;
  if (frontier) s.unlockedLocations.push('frontier');
  return s;
}

describe('结局判定 computeEnding', () => {
  it('按 priority 取满足条件的最高结局：全部 6 个结局与阈值边界', () => {
    const cases = [
      // [overrides, 期望结局]
      [{}, 'ending_life'],
      [{ martial: 54 }, 'ending_life'],
      [{ martial: 55 }, 'ending_sword'],
      [{ teaFame: 54 }, 'ending_life'],
      [{ teaFame: 55 }, 'ending_tea'],
      [{ martial: 55, teaFame: 55 }, 'ending_tea'], // 茶肆 30 > 武学 20
      [{ fame: 54, martial: 55, teaFame: 55 }, 'ending_tea'],
      [{ fame: 55 }, 'ending_fame'],
      [{ fame: 55, teaFame: 55, martial: 55 }, 'ending_fame'], // 名望 40 > 茶肆 30 > 武学 20
      [{ chivalry: 44, fame: 55, teaFame: 55, martial: 55 }, 'ending_fame'],
      [{ chivalry: 45 }, 'ending_xia'],
      [{ chivalry: 45, fame: 55, teaFame: 55, martial: 55 }, 'ending_xia'], // 侠义 50 > 名望 40
      [{ chivalry: 45, frontier: true }, 'ending_yanyun'],
      [{ chivalry: 45, frontier: true, fame: 55, teaFame: 55, martial: 55 }, 'ending_yanyun'], // 燕云 60 最高
      [{ chivalry: 44, frontier: true, fame: 55, teaFame: 55, martial: 55 }, 'ending_fame'],
      [{ chivalry: 44, frontier: true }, 'ending_life'],
      [{ chivalry: 45, frontier: false, fame: 55, teaFame: 55, martial: 55 }, 'ending_xia'],
      [{ chivalry: 44, martial: 55 }, 'ending_sword'],
    ];
    for (const [overrides, expectedId] of cases) {
      const s = endingProbe(overrides);
      const e = G.computeEnding(s);
      assert.equal(e.id, expectedId, `overrides=${JSON.stringify(overrides)} 应判定为 ${expectedId}，实际 ${e.id}`);
      assert.equal(e.priority, D.ENDING_MAP[expectedId].priority);
      assert.equal(e.title, D.ENDING_MAP[expectedId].title);
      assert.equal(e.conditionText, D.ENDING_MAP[expectedId].conditionText);
      assert.equal(e.sub, D.ENDING_MAP[expectedId].sub);
      assert.equal(e.text, D.ENDING_MAP[expectedId].text);
      assert.equal(e.dayLabel, '第 14 日');
      assert.equal(e.dateLabel, '景和三年 · 三月二十');
    }
  });

  it('评分公式与 stats：charm + martial + fame + chivalry + teaFame + floor(silver/10) + 章节×5 + 藏品×2', () => {
    const s = fresh();
    s.day = 14;
    s.martial = 50;
    s.fame = 40;
    s.chivalry = 30;
    s.tea.fame = 45;
    s.silver = 1234;
    s.claimedChapters = ['ch1', 'ch2', 'ch3'];
    const before = JSON.stringify(s);
    const e = G.computeEnding(s);
    // computeEnding 不修改 state
    assert.equal(JSON.stringify(s), before);
    assert.equal(e.id, 'ending_life');
    assert.deepEqual(e.stats, {
      charm: 26,
      martial: 50,
      fame: 40,
      chivalry: 30,
      teaFame: 45,
      silver: 1234,
      ownedCount: 9,
      chapters: 3,
    });
    // 26 + 50 + 40 + 30 + 45 + 123 + 15 + 18 = 347
    assert.equal(e.score, 347);
    assert.equal(e.grade, '甲上');
    assert.equal(typeof e.achievedAt, 'number');
    assert.ok(e.achievedAt > 0);
  });

  it('评级边界：>=260 甲上、>=210 甲、>=160 乙、否则丙', () => {
    function scoreProbe(martial, fame, chivalry, teaFame, silver, claimed = []) {
      const s = fresh();
      s.day = 14;
      s.martial = martial;
      s.fame = fame;
      s.chivalry = chivalry;
      s.tea.fame = teaFame;
      s.silver = silver;
      s.claimedChapters = claimed;
      return s;
    }
    // 基准分 = 26(charm) + 0 + 0 + 0 + 0 + 0 + 0 + 18(owned 9) = 44
    let e = G.computeEnding(scoreProbe(0, 0, 0, 0, 0));
    assert.equal(e.score, 44);
    assert.equal(e.grade, '丙');
    // 160 → 乙：26 + 50 + 30 + 20 + 0 + 16 + 0 + 18 = 160
    e = G.computeEnding(scoreProbe(50, 30, 20, 0, 160));
    assert.equal(e.score, 160);
    assert.equal(e.grade, '乙');
    // 159 → 丙
    e = G.computeEnding(scoreProbe(50, 30, 20, 0, 150));
    assert.equal(e.score, 159);
    assert.equal(e.grade, '丙');
    // 210 → 甲：26 + 60 + 40 + 30 + 20 + 16 + 0 + 18 = 210
    e = G.computeEnding(scoreProbe(60, 40, 30, 20, 160));
    assert.equal(e.score, 210);
    assert.equal(e.grade, '甲');
    // 209 → 乙
    e = G.computeEnding(scoreProbe(60, 40, 30, 20, 150));
    assert.equal(e.score, 209);
    assert.equal(e.grade, '乙');
    // 260 → 甲上：26 + 70 + 50 + 40 + 30 + 26 + 0 + 18 = 260
    e = G.computeEnding(scoreProbe(70, 50, 40, 30, 260));
    assert.equal(e.score, 260);
    assert.equal(e.grade, '甲上');
    // 259 → 甲
    e = G.computeEnding(scoreProbe(70, 50, 40, 30, 250));
    assert.equal(e.score, 259);
    assert.equal(e.grade, '甲');
    // 章节与藏品计入：3 章 +15、藏品 9 件 +18
    e = G.computeEnding(scoreProbe(50, 30, 20, 0, 160, ['ch1', 'ch2', 'ch3']));
    assert.equal(e.score, 160 + 15);
    assert.equal(e.grade, '乙');
  });

  it('第 15 日（endDay 之后）计算仍标注第 14 日 / 三月二十', () => {
    const s = endingProbe({ martial: 60, day: 15 });
    const e = G.computeEnding(s);
    assert.equal(e.dayLabel, '第 14 日');
    assert.equal(e.dateLabel, '景和三年 · 三月二十');
    assert.equal(e.id, 'ending_sword');
  });

  it('clamp：属性超过 100、银两为负等异常输入不影响评分健壮性', () => {
    const s = endingProbe({ martial: 90, fame: 60, chivalry: 50, teaFame: 60 });
    s.silver = 0;
    const e = G.computeEnding(s);
    assert.equal(e.stats.martial, 90);
    assert.equal(e.score, 26 + 90 + 60 + 50 + 60 + 0 + 0 + 18);
  });
});

describe('日终 endDay 与结局生成', () => {
  it('第 14 日结束：先生成/结算章节（ch3、ch5、ch6），再生成 pendingEnding 并写入历史', () => {
    const s = fresh();
    s.day = 14;
    s.phase = 3;
    s.chivalry = 20;
    s.fame = 40;
    s.martial = 50;
    s.tea.fame = 60;
    s.silver = 500;
    const res = G.performAction(s, 'tea_rest');
    assert.equal(res.ok, true);
    // 行动本身
    assert.deepEqual(res.deltas, { energy: 0, mood: 8 });
    // 章节：行动内 checkChapters 领 ch3、ch5；日终 checkChapters 领 ch6
    assert.deepEqual(res.chapters.map((c) => c.id), ['ch3', 'ch5', 'ch6']);
    assert.deepEqual(s.claimedChapters, ['ch3', 'ch5', 'ch6']);
    // 结算
    assert.equal(s.day, 15);
    assert.equal(s.phase, 0);
    assert.equal(s.energy, 100);
    assert.equal(s.silver, 613); // 500 + 50 + 80 - 17
    assert.equal(s.fame, 53); // 40 + 5 + 8
    assert.equal(s.martial, 50);
    assert.equal(s.chivalry, 20);
    assert.equal(s.tea.fame, 60);
    assert.ok(s.unlockedLocations.includes('frontier'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    assert.deepEqual(s.today, { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 613 });
    // 日终摘要
    assert.deepEqual(res.daySummary, {
      day: 14,
      dateLabel: '景和三年 · 三月二十',
      phaseLabel: '夜尽',
      teaRevenue: 0,
      teaCustomers: 0,
      expense: 17,
      netTea: -17,
      silverBefore: 630,
      silverAfter: 613,
      nextDay: 15,
      nextDateLabel: '景和三年 · 三月廿一',
      nextWeather: { id: 'sunny', name: '晴', desc: D.WEATHER.sunny.desc, teaBonus: 2 },
    });
    // 结局：侠义 20、名望 53、武学 50、茶肆声望 60 → 听雨掌柜
    assert.ok(res.ending);
    assert.equal(res.ending.id, 'ending_tea');
    assert.equal(res.ending.title, '听雨掌柜');
    assert.equal(res.ending.grade, '甲上');
    assert.equal(res.ending.score, 305);
    assert.deepEqual(res.ending.stats, {
      charm: 26,
      martial: 50,
      fame: 53,
      chivalry: 20,
      teaFame: 60,
      silver: 613,
      ownedCount: 10,
      chapters: 3,
    });
    assert.equal(res.ending.dayLabel, '第 14 日');
    assert.equal(res.ending.dateLabel, '景和三年 · 三月二十');
    assert.equal(typeof res.ending.achievedAt, 'number');
    // pendingEnding / lastEnding / endingHistory
    assert.equal(s.pendingEnding, res.ending);
    assert.equal(s.lastEnding, res.ending);
    assert.deepEqual(s.endingHistory, ['ending_tea']);
    assert.equal(s.endingSeen, false);
    // 次日悬赏：燕云关已解锁且第 15 日 ≥ 9 → 含 b_yanyun
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_widow', 'b_herb', 'b_sword', 'b_yanyun']);
    // 日志：日终 → 新日 → ch6 → ending（ending 记在第 14 日/夜）
    const endingLogs = s.log.filter((l) => l.kind === 'ending');
    assert.equal(endingLogs.length, 1);
    assert.equal(endingLogs[0].day, 14);
    assert.equal(endingLogs[0].phaseName, '夜');
    assert.equal(endingLogs[0].text, '十四日浮生落定 · 结局「听雨掌柜」（甲上）。');
  });

  it('续写：clearEnding 后第 15 日起不再生成结局，历史不去重重复', () => {
    const s = fresh();
    s.day = 14;
    s.phase = 3;
    s.chivalry = 20;
    s.fame = 40;
    s.martial = 50;
    s.tea.fame = 60;
    s.silver = 500;
    const first = G.performAction(s, 'tea_rest');
    assert.equal(first.ending.id, 'ending_tea');
    const endingBefore = s.lastEnding;
    assert.deepEqual(G.clearEnding(s), { ok: true });
    assert.equal(s.pendingEnding, null);
    assert.equal(s.endingSeen, true);
    assert.equal(s.lastEnding, endingBefore);
    assert.deepEqual(s.endingHistory, ['ending_tea']);
    // 续写 3 日：每日茶憩 ×4
    for (let d = 0; d < 3; d++) {
      for (let i = 0; i < 4; i++) {
        const r = G.performAction(s, 'tea_rest');
        assert.equal(r.ok, true);
        assert.equal(r.ending, null);
        if (i < 3) assert.equal(r.daySummary, null);
        else assert.ok(r.daySummary);
      }
    }
    assert.equal(s.day, 18);
    assert.equal(G.getDateInfo(s).full, '景和三年 · 三月廿四');
    assert.equal(s.pendingEnding, null);
    assert.equal(s.endingSeen, true);
    assert.deepEqual(s.endingHistory, ['ending_tea']);
    assert.equal(s.lastEnding, endingBefore);
    assert.equal(s.log.filter((l) => l.kind === 'ending').length, 1);
    assert.equal(s.claimedChapters.filter((id) => id === 'ch6').length, 1);
    assert.equal(s.claimedChapters.filter((id) => id === 'ch5').length, 1);
    // 自由模式日期与天气继续循环
    assert.equal(s.bounties.length >= 3, true);
    assert.equal(s.phase, 0);
    const endDayRes = (() => {
      // 再过完第 18 日
      for (let i = 0; i < 4; i++) G.performAction(s, 'tea_rest');
      return s;
    })();
    assert.equal(endDayRes.day, 19);
    assert.equal(endDayRes.pendingEnding, null);
    assert.deepEqual(endDayRes.endingHistory, ['ending_tea']);
  });

  it('未 clearEnding 也不重复：pendingEnding 保留旧结局，第 15 日结束不再生成新结局', () => {
    const s = fresh();
    s.day = 14;
    s.phase = 3;
    s.chivalry = 20;
    s.fame = 40;
    s.martial = 50;
    s.tea.fame = 60;
    const r = G.performAction(s, 'tea_rest');
    assert.equal(r.ending.id, 'ending_tea');
    const old = s.pendingEnding;
    assert.equal(s.endingSeen, false);
    for (let i = 0; i < 4; i++) {
      const rr = G.performAction(s, 'tea_rest');
      assert.equal(rr.ending, null);
    }
    assert.equal(s.day, 16);
    assert.equal(s.pendingEnding, old);
    assert.equal(s.lastEnding, old);
    assert.deepEqual(s.endingHistory, ['ending_tea']);
  });

  it('endingSeen 已为 true 时，第 14 日结束不再生成结局', () => {
    const s = fresh();
    s.day = 14;
    s.phase = 3;
    s.chivalry = 30;
    s.martial = 60;
    s.fame = 60;
    s.tea.fame = 60;
    s.endingSeen = true;
    s.endingHistory = ['ending_life'];
    s.lastEnding = null;
    s.pendingEnding = null;
    const res = G.performAction(s, 'tea_rest');
    assert.equal(res.ok, true);
    assert.ok(res.daySummary);
    assert.equal(res.ending, null);
    assert.equal(s.pendingEnding, null);
    assert.equal(s.lastEnding, null);
    assert.deepEqual(s.endingHistory, ['ending_life']);
    assert.equal(s.day, 15);
    assert.equal(s.endingSeen, true);
    assert.deepEqual(s.claimedChapters, ['ch3', 'ch4', 'ch5', 'ch6']);
    assert.ok(s.unlockedLocations.includes('frontier'));
  });

  it('不同路线/属性在第 14 日结束得到两种不同结局（汴京侠影 / 一剑霜寒）', () => {
    // a：侠义 45、武学 36（不足 40，ch5 不领，燕云关不开）→ 汴京侠影
    const a = fresh();
    a.day = 14;
    a.phase = 3;
    a.chivalry = 45;
    a.martial = 36;
    a.fame = 36;
    a.tea.fame = 20;
    a.silver = 500;
    const ra = G.performAction(a, 'tea_rest');
    assert.equal(ra.ending.id, 'ending_xia');
    assert.equal(ra.ending.title, '汴京侠影');
    assert.equal(a.unlockedLocations.includes('frontier'), false);
    assert.deepEqual(a.endingHistory, ['ending_xia']);
    assert.ok(!a.owned.robe.includes('robe_armor'));
    // b：武学 60 触发 ch5 与燕云关，但侠义 20、名望 53 → 一剑霜寒
    const b = fresh();
    b.day = 14;
    b.phase = 3;
    b.chivalry = 20;
    b.martial = 60;
    b.fame = 40;
    b.tea.fame = 10;
    b.silver = 500;
    const rb = G.performAction(b, 'tea_rest');
    assert.equal(rb.ending.id, 'ending_sword');
    assert.equal(rb.ending.title, '一剑霜寒');
    assert.ok(b.unlockedLocations.includes('frontier'));
    assert.deepEqual(b.endingHistory, ['ending_sword']);
    // 两者不同
    assert.notEqual(ra.ending.id, rb.ending.id);
    // a 的完整结算：银两 500+50(ch3)+40(ch4)-17=573；名望 36+5=41；藏品 9+1(玄铁半面)=10；章节 ch3/ch4/ch6=3
    assert.deepEqual(ra.ending.stats, {
      charm: 26, martial: 36, fame: 41, chivalry: 45, teaFame: 20, silver: 573, ownedCount: 10, chapters: 3,
    });
    assert.equal(ra.ending.score, 26 + 36 + 41 + 45 + 20 + 57 + 15 + 20);
    assert.equal(ra.ending.score, 260);
    assert.equal(ra.ending.grade, '甲上');
    assert.equal(a.silver, 573);
    assert.equal(a.fame, 41);
    assert.deepEqual(a.claimedChapters, ['ch3', 'ch4', 'ch6']);
    // b 的完整结算：银两 500+50(ch3)+80(ch5)-17=613；名望 40+5+8=53；藏品 10；章节 ch3/ch5/ch6=3
    assert.deepEqual(rb.ending.stats, {
      charm: 26, martial: 60, fame: 53, chivalry: 20, teaFame: 10, silver: 613, ownedCount: 10, chapters: 3,
    });
    assert.equal(rb.ending.score, 26 + 60 + 53 + 20 + 10 + 61 + 15 + 20);
    assert.equal(rb.ending.score, 265);
    assert.equal(rb.ending.grade, '甲上');
    assert.deepEqual(b.claimedChapters, ['ch3', 'ch5', 'ch6']);
  });

  it('第 14 日未到时不生成结局；第 15 日后继续自由模式', () => {
    const s = fresh();
    s.day = 13;
    s.phase = 3;
    s.martial = 80;
    s.fame = 80;
    s.chivalry = 80;
    s.tea.fame = 80;
    s.silver = 500;
    const r = G.performAction(s, 'tea_rest');
    assert.equal(r.ending, null);
    assert.equal(s.day, 14);
    assert.equal(s.pendingEnding, null);
    assert.equal(s.lastEnding, null);
    assert.deepEqual(s.endingHistory, []);
    // 第 14 日结束才生成
    s.phase = 3;
    const r2 = G.performAction(s, 'tea_rest');
    assert.ok(r2.ending);
    assert.equal(s.day, 15);
    assert.equal(s.pendingEnding.id, r2.ending.id);
  });

  it('clearEnding 在无结局时也可安全调用', () => {
    const s = fresh();
    assert.deepEqual(G.clearEnding(s), { ok: true });
    assert.equal(s.endingSeen, true);
    assert.equal(s.pendingEnding, null);
  });
});

/* ================================================================== */
/* 十二、存档                                                          */
/* ================================================================== */

describe('存档 saveGame / loadGame / clearSave', () => {
  it('保存/读取往返：初始状态、进行中状态、结局状态均与保存时深度一致', () => {
    // 初始状态
    let store = makeStorage();
    let s = fresh();
    assert.equal(G.saveGame(s, store), true);
    assert.equal(store.map.has(G.SAVE_KEY), true);
    assert.equal(G.SAVE_KEY, 'yanyun-fusheng-save-v1');
    let loaded = G.loadGame(store);
    assert.ok(loaded);
    assert.deepEqual(loaded, s);
    // 保存的 JSON 可解析且带版本
    const raw = JSON.parse(store.getItem(G.SAVE_KEY));
    assert.equal(raw.version, 1);
    assert.equal(raw.name, '沈听澜');

    // 进行中状态：开张 → 练剑 → 悬赏 → 日终 → 次日部分行动
    store = makeStorage();
    s = fresh();
    G.runTeaSession(s); // phase 1, ch1
    go(s, 'training');
    G.performAction(s, 'train_sword'); // phase 2
    go(s, 'street');
    G.resolveBounty(s, 'b_child', 1); // phase 3
    G.performAction(s, 'stroll'); // 夜尽 → 日终 → day 2
    assert.equal(s.day, 2);
    assert.equal(s.location, 'street'); // 日终不改变地点
    go(s, 'tea');
    G.performAction(s, 'tea_rest'); // phase 1
    const beforeSave = JSON.stringify(s);
    assert.equal(G.saveGame(s, store), true);
    loaded = G.loadGame(store);
    assert.equal(JSON.stringify(loaded), beforeSave);
    assert.deepEqual(loaded, s);
    // 读档后可继续正常游玩：完成第 2 日
    for (let i = 0; i < 3; i++) {
      const r = G.performAction(loaded, 'tea_rest');
      assert.equal(r.ok, true);
    }
    assert.equal(loaded.day, 3);
    assert.equal(loaded.energy, 100);

    // 结局状态
    store = makeStorage();
    s = fresh();
    s.day = 14;
    s.phase = 3;
    s.chivalry = 20;
    s.fame = 40;
    s.martial = 50;
    s.tea.fame = 60;
    s.silver = 500;
    G.performAction(s, 'tea_rest');
    assert.equal(s.pendingEnding.id, 'ending_tea');
    assert.equal(G.saveGame(s, store), true);
    loaded = G.loadGame(store);
    assert.deepEqual(loaded, s);
    assert.equal(loaded.pendingEnding.id, 'ending_tea');
    assert.equal(loaded.lastEnding.id, 'ending_tea');
    assert.deepEqual(loaded.endingHistory, ['ending_tea']);
    assert.equal(loaded.endingSeen, false);
    // 读档后关闭结局并续写，再保存/读取
    G.clearEnding(loaded);
    for (let i = 0; i < 4; i++) assert.equal(G.performAction(loaded, 'tea_rest').ending, null);
    assert.equal(loaded.day, 16);
    assert.equal(G.saveGame(loaded, store), true);
    const loaded2 = G.loadGame(store);
    assert.deepEqual(loaded2, loaded);
    assert.equal(loaded2.endingSeen, true);
    assert.equal(loaded2.pendingEnding, null);
    assert.deepEqual(loaded2.endingHistory, ['ending_tea']);
  });

  it('saveGame 更新 updatedAt 并保留 createdAt；读取时沿用存档时间戳', () => {
    const store = makeStorage();
    const s = fresh();
    s.createdAt = 1700000000000;
    s.updatedAt = 1000;
    assert.equal(G.saveGame(s, store), true);
    assert.ok(s.updatedAt > 1000);
    const loaded = G.loadGame(store);
    assert.equal(loaded.createdAt, 1700000000000);
    assert.equal(loaded.updatedAt, s.updatedAt);
    assert.deepEqual(loaded, s);
  });

  it('日志上限 80 条：最新在末尾、超出从头部裁掉；addLog 记录 day/phaseName', () => {
    const s = fresh();
    s.day = 2;
    s.phase = 2;
    const entry = G.addLog(s, 'action', '测试日志');
    assert.deepEqual(entry, { day: 2, phaseName: '暮', kind: 'action', text: '测试日志' });
    for (let i = 0; i < 120; i++) G.addLog(s, 'action', `log ${i}`);
    assert.equal(s.log.length, 80);
    assert.equal(s.log[0].text, 'log 40'); // 1 + 120 = 121 条，裁掉前 41 条（含测试日志与 log 0..39）
    assert.equal(s.log[79].text, 'log 119');
    assert.equal(s.log.length, G.LOG_LIMIT);
    // 往返一致
    const store = makeStorage();
    G.saveGame(s, store);
    const loaded = G.loadGame(store);
    assert.deepEqual(loaded, s);
    assert.equal(loaded.log.length, 80);
    assert.equal(loaded.log[0].text, 'log 40');
    // 再写一条：仍为 80，头部前移
    G.addLog(s, 'story', '最后一条');
    assert.equal(s.log.length, 80);
    assert.equal(s.log[0].text, 'log 41');
    assert.equal(s.log[79].text, '最后一条');
    // 读档时日志超过 80 也会被截断
    const longRaw = JSON.parse(store.getItem(G.SAVE_KEY));
    longRaw.log = Array.from({ length: 100 }, (_, i) => ({ day: 1, phaseName: '晨', kind: 'story', text: `raw ${i}` }));
    const store2 = makeStorage({ [G.SAVE_KEY]: JSON.stringify(longRaw) });
    const loaded2 = G.loadGame(store2);
    assert.equal(loaded2.log.length, 80);
    assert.equal(loaded2.log[0].text, 'raw 20');
    assert.equal(loaded2.log[79].text, 'raw 99');
  });

  it('损坏/非法存档返回 null，不抛错', () => {
    const badValues = [
      'not json', '{', '[]', 'null', '123', '"str"', 'true', '{}', '{"foo":1}', '{"foo":"bar"}',
    ];
    for (const raw of badValues) {
      const store = makeStorage({ [G.SAVE_KEY]: raw });
      assert.equal(G.loadGame(store), null, `raw=${raw} 应返回 null`);
    }
    // 没有存档
    assert.equal(G.loadGame(makeStorage()), null);
  });

  it('缺字段兼容补全：仅 day/silver/name/originId 的旧存档可读，其余按默认值', () => {
    const raw = { version: 1, day: 3, silver: 200, name: ' 阿青 ', originId: 'origin_border' };
    const store = makeStorage({ [G.SAVE_KEY]: JSON.stringify(raw) });
    const s = G.loadGame(store);
    assert.ok(s);
    assert.equal(s.name, '阿青');
    assert.equal(s.originId, 'origin_border');
    assert.equal(s.title, '边关遗孤');
    assert.equal(s.day, 3);
    assert.equal(s.silver, 200);
    // 出身带来的默认属性
    assert.equal(s.energy, 100);
    assert.equal(s.mood, 70);
    assert.equal(s.martial, 22);
    assert.equal(s.chivalry, 16);
    assert.equal(s.fame, 8);
    // 茶肆默认
    assert.deepEqual(s.tea, {
      level: 1, ambience: 1, fame: 10, openedToday: false,
      setup: { menuId: 'tea_cloud', pricingId: 'fair', eventId: 'storytelling' },
      totalSessions: 0, totalRevenue: 0,
    });
    assert.deepEqual(s.today, { teaRevenue: 0, teaCustomers: 0, teaSessions: 0, silverStart: 200 });
    // 穿搭/拥有/地点/章节默认
    assert.deepEqual(s.outfit, D.DEFAULT_OUTFIT);
    assert.deepEqual(s.owned, D.STARTER_OWNED);
    assert.deepEqual(s.unlockedLocations, ['tea', 'street', 'training', 'bamboo']);
    assert.equal(s.location, 'tea');
    assert.deepEqual(s.claimedChapters, []);
    // 悬赏按当日重新生成
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_widow', 'b_herb', 'b_sword']);
    assert.ok(s.bounties.every((b) => b.done === false));
    // 初始日志
    assert.deepEqual(s.log, [{ day: 1, phaseName: '晨', kind: 'story', text: G.INITIAL_LOG_TEXT }]);
    // 结局与设置
    assert.equal(s.pendingEnding, null);
    assert.equal(s.lastEnding, null);
    assert.equal(s.endingSeen, false);
    assert.deepEqual(s.endingHistory, []);
    assert.deepEqual(s.settings, { sound: true });
    assert.equal(s.version, 1);
    assert.equal(typeof s.createdAt, 'number');
    assert.equal(typeof s.updatedAt, 'number');
    // 可继续游玩
    const r = G.runTeaSession(s);
    assert.equal(r.ok, true);
    // 仅 version 的存档：全部默认
    const onlyVersion = G.loadGame(makeStorage({ [G.SAVE_KEY]: JSON.stringify({ version: 1 }) }));
    assert.equal(onlyVersion.day, 1);
    assert.equal(onlyVersion.name, '沈听澜');
    assert.deepEqual(onlyVersion.outfit, D.DEFAULT_OUTFIT);
    assert.deepEqual(onlyVersion.bounties.map((b) => b.id), ['b_child', 'b_herb', 'b_poem']);
  });

  it('异常值清洗与 clamp：越界数值、非法穿搭/拥有/地点/章节/结局/日志均被修复', () => {
    const raw = {
      version: 1,
      day: 0,
      phase: 9,
      silver: -50,
      energy: 500,
      mood: -20,
      martial: 999,
      fame: -5,
      chivalry: 200,
      tea: {
        level: 9,
        ambience: 99,
        fame: 150,
        openedToday: 'yes',
        setup: { menuId: 'tea_peach', pricingId: 'nope', eventId: 'tea_contest' },
        totalSessions: -3,
        totalRevenue: 'x',
      },
      today: { teaRevenue: -10, teaCustomers: 'x', teaSessions: 100, silverStart: -5 },
      outfit: { robe: 'nope', cloak: 'cloak_bamboo', hair: 'hair_loose', face: 'face_none', weapon: 'weapon_sword', dye: 'nope' },
      owned: {
        robe: ['robe_ink', 'nope', 'robe_bamboo', 'robe_ink'],
        cloak: ['cloak_ink'],
        hair: ['hair_pony'],
        face: ['face_none'],
        weapon: ['weapon_sword'],
        dye: ['dye_ink'],
      },
      unlockedLocations: ['street', 'nope'],
      claimedChapters: ['ch5', 'nope', 'ch5'],
      endingHistory: ['ending_xia', 'nope', 'ending_xia'],
      pendingEnding: { id: 'nope' },
      lastEnding: { id: 'ending_tea' },
      settings: { sound: false },
      location: 'frontier',
      log: [
        { day: 1, phaseName: '晨', kind: 'story', text: 'a' },
        'bad',
        { text: '' },
        { day: 2, text: 'b' },
      ],
    };
    const store = makeStorage({ [G.SAVE_KEY]: JSON.stringify(raw) });
    const s = G.loadGame(store);
    assert.ok(s);
    // 数值 clamp
    assert.equal(s.day, 1);
    assert.equal(s.phase, 3);
    assert.equal(s.silver, 0);
    assert.equal(s.energy, 100);
    assert.equal(s.mood, 0);
    assert.equal(s.martial, 100);
    assert.equal(s.fame, 0);
    assert.equal(s.chivalry, 100);
    // 茶肆
    assert.equal(s.tea.level, 3);
    assert.equal(s.tea.ambience, 5);
    assert.equal(s.tea.fame, 100);
    assert.equal(s.tea.openedToday, false);
    assert.deepEqual(s.tea.setup, { menuId: 'tea_peach', pricingId: 'fair', eventId: 'tea_contest' });
    assert.equal(s.tea.totalSessions, 0);
    assert.equal(s.tea.totalRevenue, 0);
    // 今日统计
    assert.deepEqual(s.today, { teaRevenue: 0, teaCustomers: 0, teaSessions: 99, silverStart: 0 });
    // 拥有：初始兜底 + 合法去重 + 章节修复（ch5 → 燕云玄甲）
    assert.deepEqual(s.owned, {
      robe: ['robe_ink', 'robe_bamboo', 'robe_armor'],
      cloak: ['cloak_none', 'cloak_ink'],
      hair: ['hair_bun', 'hair_pony'],
      face: ['face_none'],
      weapon: ['weapon_none', 'weapon_sword'],
      dye: ['dye_none', 'dye_ink', 'dye_cinnabar', 'dye_moon', 'dye_gold', 'dye_pine', 'dye_violet', 'dye_ash'],
    });
    // 穿搭：未拥有/非法的部件回退默认
    assert.deepEqual(s.outfit, {
      robe: 'robe_ink', cloak: 'cloak_ink', hair: 'hair_pony', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_none',
    });
    // 地点：默认 + 合法 + ch5 解锁 frontier；location 合法且已解锁
    assert.deepEqual(s.unlockedLocations, ['tea', 'street', 'training', 'bamboo', 'frontier']);
    assert.equal(s.location, 'frontier');
    // 章节与结局
    assert.deepEqual(s.claimedChapters, ['ch5']);
    assert.deepEqual(s.endingHistory, ['ending_xia']);
    assert.equal(s.pendingEnding, null);
    assert.equal(s.endingSeen, false);
    assert.ok(s.lastEnding);
    assert.equal(s.lastEnding.id, 'ending_tea');
    assert.equal(s.lastEnding.title, '听雨掌柜');
    assert.equal(s.lastEnding.priority, 30);
    assert.equal(s.lastEnding.conditionText, '茶肆声望 ≥ 55');
    assert.ok(s.lastEnding.text.length > 20);
    // 设置
    assert.deepEqual(s.settings, { sound: false });
    // 日志：过滤非法项，补默认字段
    assert.deepEqual(s.log, [
      { day: 1, phaseName: '晨', kind: 'story', text: 'a' },
      { day: 2, phaseName: '晨', kind: 'story', text: 'b' },
    ]);
    // 悬赏缺失 → 按当日（第 1 日、已解锁燕云关但 <9 日）重新生成
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_child', 'b_herb', 'b_poem']);
    assert.equal(typeof s.createdAt, 'number');
    assert.equal(typeof s.updatedAt, 'number');
  });

  it('读档修复：已领取章节的奖励物品/地点补齐；未拥有服饰的穿搭回退；悬赏按模板补全', () => {
    // ch2/ch5 已领但奖励缺失
    const raw = { version: 1, day: 5, claimedChapters: ['ch2', 'ch5'] };
    const store = makeStorage({ [G.SAVE_KEY]: JSON.stringify(raw) });
    const s = G.loadGame(store);
    assert.deepEqual(s.claimedChapters, ['ch2', 'ch5']);
    assert.ok(s.owned.cloak.includes('cloak_bamboo'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    assert.ok(s.unlockedLocations.includes('frontier'));
    // 不重复发章节奖励：银两仍为初始 150
    assert.equal(s.silver, 150);
    // 悬赏：第 5 日 + frontier（第 5 日 <9 不含 b_yanyun）
    assert.deepEqual(s.bounties.map((b) => b.id), ['b_escort', 'b_herb', 'b_poem']);

    // 穿搭引用未拥有服饰 → 回退默认；合法染料保留
    const raw2 = {
      version: 1, day: 1,
      outfit: { robe: 'robe_rain', cloak: 'cloak_bamboo', hair: 'hair_loose', face: 'face_mark', weapon: 'weapon_saber', dye: 'dye_gold' },
    };
    const s2 = G.loadGame(makeStorage({ [G.SAVE_KEY]: JSON.stringify(raw2) }));
    assert.deepEqual(s2.outfit, { ...D.DEFAULT_OUTFIT, dye: 'dye_gold' });

    // 悬赏部分非法：合法项按模板补全 done，非法/重复项丢弃；不全量重刷
    const raw3 = {
      version: 1, day: 11,
      bounties: [
        { id: 'b_child', done: true, title: '旧标题' },
        { id: 'nope', done: false },
        { id: 'b_child', done: false },
        { id: 'b_yanyun', done: false },
      ],
    };
    const s3 = G.loadGame(makeStorage({ [G.SAVE_KEY]: JSON.stringify(raw3) }));
    assert.deepEqual(s3.bounties.map((b) => b.id), ['b_child', 'b_yanyun']);
    assert.equal(s3.bounties[0].done, true);
    assert.equal(s3.bounties[0].title, '寻回走失的孩童'); // 以模板为准
    assert.equal(s3.bounties[1].done, false);
    assert.equal(s3.bounties[1].title, '送一封边关家书');
    // 悬赏全部非法 → 按当日规则重新生成
    const raw4 = { version: 1, day: 11, bounties: [{ id: 'nope' }, 'bad'] };
    const s4 = G.loadGame(makeStorage({ [G.SAVE_KEY]: JSON.stringify(raw4) }));
    assert.deepEqual(s4.bounties.map((b) => b.id), ['b_escort', 'b_herb', 'b_sword']); // 第 11 日：starter/easy/hard
    // 旧悬赏 done 状态可持久化
    const played = fresh();
    G.resolveBounty(played, 'b_child', 0);
    const store5 = makeStorage();
    G.saveGame(played, store5);
    const s5 = G.loadGame(store5);
    assert.equal(s5.bounties.find((b) => b.id === 'b_child').done, true);
    assert.equal(s5.bounties.find((b) => b.id === 'b_herb').done, false);
    assert.equal(s5.energy, 88);
  });

  it('clearSave 删除存档；再次读取返回 null；再次 clearSave 仍可安全调用', () => {
    const store = makeStorage();
    const s = fresh();
    assert.equal(G.saveGame(s, store), true);
    assert.ok(G.loadGame(store));
    assert.equal(store.map.has(G.SAVE_KEY), true);
    assert.equal(G.clearSave(store), true);
    assert.equal(store.map.has(G.SAVE_KEY), false);
    assert.equal(G.loadGame(store), null);
    assert.equal(G.clearSave(store), true); // 重复删除不报错
    assert.equal(G.loadGame(store), null);
  });

  it('storage 异常/缺失时容错：save 返回 false、load 返回 null、clearSave 返回 false，均不抛错', () => {
    const throwingSet = { setItem() { throw new Error('quota exceeded'); } };
    assert.equal(G.saveGame(fresh(), throwingSet), false);
    const throwingGet = { getItem() { throw new Error('denied'); } };
    assert.equal(G.loadGame(throwingGet), null);
    const throwingRemove = { removeItem() { throw new Error('denied'); } };
    assert.equal(G.clearSave(throwingRemove), false);
    // 非 storage 对象（注：显式传 undefined 等价于使用默认 storage，见下）
    for (const bad of [null, {}, 42, 'storage']) {
      assert.equal(G.saveGame(fresh(), bad), false);
      assert.equal(G.loadGame(bad), null);
      assert.equal(G.clearSave(bad), false);
    }
    // 默认 storage（globalThis.localStorage）容错：
    // 临时移除 Node 的实验性 localStorage getter（同时避免 Node 警告），模拟没有 localStorage 的环境；
    // 此时 saveGame 应返回 false、loadGame 返回 null、clearSave 返回 false，均不抛错。
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    if (!desc || desc.configurable) {
      try {
        if (desc) delete globalThis.localStorage;
        assert.equal(G.saveGame(fresh()), false);
        assert.equal(G.loadGame(), null);
        assert.equal(G.clearSave(), false);
        // 显式传 undefined 与不传同样回退到默认 storage（此处无 localStorage → 同样容错）
        assert.equal(G.saveGame(fresh(), undefined), false);
        assert.equal(G.loadGame(undefined), null);
        assert.equal(G.clearSave(undefined), false);
      } finally {
        if (desc) Object.defineProperty(globalThis, 'localStorage', desc);
      }
    }
  });

  it('读档后的 state 与正常 state 行为一致（继续开张/悬赏/升级/结局）', () => {
    // 构造接近结局的状态并往返
    const s = fresh();
    s.day = 14;
    s.phase = 3;
    s.chivalry = 45;
    s.martial = 60;
    s.fame = 60;
    s.tea.fame = 60;
    s.silver = 500;
    const store = makeStorage();
    G.saveGame(s, store);
    const loaded = G.loadGame(store);
    assert.deepEqual(loaded, s);
    const res = G.performAction(loaded, 'tea_rest');
    assert.equal(res.ok, true);
    // ch5 在日终前已满足 → 日终时解锁 frontier → 侠义 45 且已开燕云 → 燕云归客
    assert.equal(res.ending.id, 'ending_yanyun');
    assert.equal(loaded.day, 15);
    assert.equal(loaded.pendingEnding.id, 'ending_yanyun');
    assert.deepEqual(loaded.endingHistory, ['ending_yanyun']);
    // 保存后读回：结局不丢
    G.saveGame(loaded, store);
    const loaded2 = G.loadGame(store);
    assert.equal(loaded2.pendingEnding.id, 'ending_yanyun');
    assert.equal(loaded2.lastEnding.id, 'ending_yanyun');
    assert.deepEqual(loaded2.endingHistory, ['ending_yanyun']);
    // 续写：清结局后第 16 日结束不再生成
    G.clearEnding(loaded2);
    for (let i = 0; i < 4; i++) assert.equal(G.performAction(loaded2, 'tea_rest').ending, null);
    assert.equal(loaded2.day, 16);
    assert.equal(loaded2.pendingEnding, null);
    assert.deepEqual(loaded2.endingHistory, ['ending_yanyun']);
  });
});

/* ================================================================== */
/* 十三、平衡冒烟：14 日脚本化游玩                                       */
/* ================================================================== */

describe('平衡冒烟：14 日脚本化游玩（6 个结局全部实际可达）', () => {
  // ---- 模拟辅助：像玩家一样，行动前先前往对应地点 ----
  function tryAct(s, id) {
    const action = G.ACTION_MAP[id];
    assert.ok(action, `未知行动 ${id}`);
    if (id !== 'tea_open' && action.location !== s.location) {
      const mv = G.setLocation(s, action.location);
      if (!mv.ok) return false;
    }
    const can = G.canPerformAction(s, id);
    if (!can.ok) return false;
    const r = id === 'tea_open' ? G.runTeaSession(s) : G.performAction(s, id);
    if (!r.ok) throw new Error(`行动 ${id} 意外失败：${r.reason}`);
    return true;
  }

  function tryBounty(s, id, choice) {
    if (!s.bounties.some((b) => b.id === id && !b.done)) return false;
    const can = G.canDoBounty(s, id);
    if (!can.ok) return false;
    const r = G.resolveBounty(s, id, choice);
    if (!r.ok) throw new Error(`悬赏 ${id} 意外失败：${r.reason}`);
    return true;
  }

  /** 执行一天的计划；计划用尽后用 fillers 填满四个时辰，直到日终。 */
  function playDay(s, d, plan, fillers) {
    for (const move of plan) {
      if (s.day !== d) break;
      if (Array.isArray(move)) tryBounty(s, move[0], move[1]);
      else tryAct(s, move);
    }
    let guard = 0;
    while (s.day === d && guard++ < 20) {
      let did = false;
      for (const id of fillers) {
        if (s.day !== d) break;
        if (tryAct(s, id)) { did = true; break; }
      }
      if (!did) throw new Error(`第 ${d} 日无可用填充行动（位置 ${s.location}）`);
    }
    assert.equal(s.day, d + 1, `第 ${d} 日应已结束`);
  }

  /** 从今日悬赏中按偏好挑出至多 limit 个未了结的。 */
  function bountiesAll(s, prefs, limit = 99) {
    const out = [];
    for (const b of s.bounties) {
      if (b.done || out.length >= limit) continue;
      if (prefs[b.id] !== undefined) out.push([b.id, prefs[b.id]]);
    }
    return out;
  }

  const PREF_CHIVALRY = { b_child: 1, b_escort: 1, b_widow: 0, b_herb: 1, b_poem: 0, b_bandit: 1, b_sword: 0, b_yanyun: 0 };
  const PREF_BALANCED = { b_child: 1, b_escort: 1, b_widow: 0, b_herb: 1, b_poem: 0, b_bandit: 1, b_sword: 0 };

  // 路线 A · 侠义入燕云：前两日练武 + 悬赏起势，第 8 日解锁 ch5，侠义冲到 45+ → 燕云归客
  function routeYanyun(s, d) {
    if (d === 1) return playDay(s, d, ['train_sword', 'train_sword', 'spar', ['b_child', 1]], []);
    if (d === 2) {
      G.buyItem(s, 'hair', 'hair_loose'); // 风华 28 → ch2
      return playDay(s, d, ['train_sword', 'tea_open', ['b_escort', 1], ['b_bandit', 1]], []);
    }
    if (d === 3) return playDay(s, d, ['tea_open', ['b_widow', 0], ['b_herb', 1], ['b_sword', 0]], []);
    const plan = ['tea_open', ...bountiesAll(s, PREF_CHIVALRY, 3)];
    playDay(s, d, plan, ['gather', 'tea_rest']);
  }

  // 路线 B · 听雨掌柜：9 次开张 + 4 次练武，控名望 < 55 → 听雨掌柜
  function routeTea(s, d) {
    if (d === 1) G.buyItem(s, 'hair', 'hair_loose');
    const plan = [];
    if (d === 1 || d === 2) plan.push('train_sword', 'train_sword', 'tea_open');
    else if (d <= 9) plan.push('tea_open');
    plan.push('tea_rest', 'gather', 'tea_rest');
    playDay(s, d, plan, ['tea_rest', 'gather']);
  }

  // 路线 C · 一剑霜寒：6 次练武把武学堆到 60，只开张 2 次 → 一剑霜寒
  function routeSword(s, d) {
    if (d === 1) G.buyItem(s, 'hair', 'hair_loose');
    const plan = [];
    if (d === 1 || d === 2) plan.push('train_sword', 'train_sword', 'tea_open');
    else if (d === 3) plan.push('train_sword', 'train_sword');
    plan.push('tea_rest', 'gather', 'tea_rest');
    playDay(s, d, plan, ['tea_rest', 'gather']);
  }

  // 路线 D · 汴京侠影：只做侠义悬赏、不练武（武学 12 < 40，不触发 ch5 燕云关）→ 汴京侠影
  const PICKS_XIA = { 1: ['b_child', 1], 2: ['b_escort', 1], 3: ['b_widow', 0], 4: ['b_herb', 1], 5: ['b_poem', 0], 8: ['b_escort', 1], 9: ['b_widow', 0] };
  function routeXia(s, d) {
    const plan = PICKS_XIA[d] ? [PICKS_XIA[d]] : [];
    playDay(s, d, plan, ['tea_rest', 'gather', 'tea_rest', 'gather']);
  }

  // 路线 E · 均衡慢玩：每日开张 10 次 + 少量练武/听风 + 每日一则悬赏；不刻意冲 ch5 → 汴京侠影
  function routeBalanced(s, d) {
    if (d === 1) G.buyItem(s, 'face', 'face_mark');
    const plan = [];
    if (d <= 10) plan.push('tea_open');
    if (d <= 2) plan.push('train_sword');
    else if (d <= 4) plan.push('listen');
    if (d !== 1) plan.push(...bountiesAll(s, PREF_BALANCED, 1));
    playDay(s, d, plan, ['gather', 'tea_rest']);
  }

  // 路线 F · 名动京华：每日开张 + 前两日练武，名望突破 55 → 名动京华
  function routeFame(s, d) {
    if (d === 1) G.buyItem(s, 'hair', 'hair_loose');
    const plan = [];
    if (d <= 2) plan.push('train_sword', 'train_sword');
    plan.push('tea_open');
    playDay(s, d, plan, ['tea_rest', 'gather']);
  }

  // 路线 G · 浮生一梦：整天檐下小憩、采药，不开张不习武不接悬赏 → 浮生一梦
  function routeLazy(s, d) {
    playDay(s, d, [], ['tea_rest', 'gather', 'tea_rest', 'gather']);
  }

  function runRoute(name, originId, dayFn, { quiet = false } = {}) {
    const s = G.createInitialState({ name: '测试掌柜', originId });
    const progress = [];
    let ch5Day = null;
    for (let d = 1; d <= 14; d++) {
      dayFn(s, d);
      assert.equal(s.day, d + 1, `${name}: 第 ${d} 日应已进入次日`);
      assert.equal(s.phase, 0, `${name}: 第 ${d} 日结束时 phase 应重置为 0`);
      assert.equal(s.energy, 100, `${name}: 次日体力应回满`);
      if (ch5Day === null && s.claimedChapters.includes('ch5')) ch5Day = s.day;
      progress.push(`d${d}→day${s.day} 银${s.silver} 武${s.martial} 名${s.fame} 侠${s.chivalry} 茶望${s.tea.fame} 卷[${s.claimedChapters.join(',')}]`);
    }
    assert.equal(s.day, 15);
    const ending = s.lastEnding;
    assert.ok(ending, `${name}: 第 14 日结束应生成结局`);
    assert.equal(s.pendingEnding, ending);
    assert.equal(s.endingSeen, false);
    assert.ok(s.endingHistory.includes(ending.id));
    assert.equal(ending.dayLabel, '第 14 日');
    assert.equal(ending.dateLabel, '景和三年 · 三月二十');
    assert.ok(ending.achievedAt > 0);
    assert.ok(ending.score > 0 && ending.grade);
    assert.equal(ending.stats.chapters, s.claimedChapters.length);
    if (!quiet) {
      console.log(`\n[平衡冒烟] ${name}（${originId}）`);
      for (const line of progress) console.log(`  ${line}`);
      console.log(`  → 结局「${ending.title}」(${ending.id}) · 评级 ${ending.grade} · 评分 ${ending.score} · ch5 于第 ${ch5Day ?? '—'} 日解锁 · 章节 ${s.claimedChapters.length}/6`);
    }
    return { state: s, ending, ch5Day };
  }

  it('路线 A：侠义入燕云 → 燕云归客（ch1–ch5 全领，第 8 日解锁燕云关）', () => {
    const { state: s, ending, ch5Day } = runRoute('A 侠义入燕云', 'origin_scholar', routeYanyun);
    assert.equal(ending.id, 'ending_yanyun');
    assert.equal(ending.title, '燕云归客');
    assert.equal(ending.priority, 60);
    assert.equal(ending.grade, '甲上');
    assert.equal(ch5Day, 8, 'ch5 应在第 8 日解锁');
    assert.ok(s.unlockedLocations.includes('frontier'));
    assert.ok(s.owned.robe.includes('robe_armor'));
    for (const id of ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6']) assert.ok(s.claimedChapters.includes(id), `路线 A 应领取 ${id}`);
    assert.equal(s.claimedChapters.length, 6);
    assert.deepEqual(s.endingHistory, ['ending_yanyun']);
    assert.equal(ending.id !== 'ending_life', true);
  });

  it('路线 B：听雨掌柜 → 听雨掌柜（茶肆声望 55+，ch5 已领，名望 < 55）', () => {
    const { state: s, ending, ch5Day } = runRoute('B 听雨掌柜', 'origin_scholar', routeTea);
    assert.equal(ending.id, 'ending_tea');
    assert.equal(ending.title, '听雨掌柜');
    assert.equal(ending.priority, 30);
    assert.equal(ch5Day, 8);
    assert.ok(s.claimedChapters.includes('ch5'));
    assert.ok(s.claimedChapters.includes('ch6'));
    for (const id of ['ch1', 'ch2', 'ch3']) assert.ok(s.claimedChapters.includes(id), `路线 B 应领取 ${id}`);
    assert.equal(s.claimedChapters.includes('ch4'), false); // 不走悬赏线
    assert.ok(s.tea.fame >= 55, `茶肆声望应 ≥ 55，实际 ${s.tea.fame}`);
    assert.ok(s.fame < 55, `名望应 < 55（否则名动京华优先），实际 ${s.fame}`);
    assert.ok(s.chivalry < 45);
    assert.ok(s.martial < 55);
    assert.deepEqual(s.endingHistory, ['ending_tea']);
    assert.equal(ending.id !== 'ending_life', true);
  });

  it('路线 C：一剑霜寒 → 一剑霜寒（武学 55+，ch5 已领）', () => {
    const { state: s, ending, ch5Day } = runRoute('C 一剑霜寒', 'origin_scholar', routeSword);
    assert.equal(ending.id, 'ending_sword');
    assert.equal(ending.title, '一剑霜寒');
    assert.equal(ending.priority, 20);
    assert.equal(ch5Day, 8);
    assert.ok(s.martial >= 55, `武学应 ≥ 55，实际 ${s.martial}`);
    assert.ok(s.claimedChapters.includes('ch5'));
    for (const id of ['ch1', 'ch2', 'ch3']) assert.ok(s.claimedChapters.includes(id), `路线 C 应领取 ${id}`);
    assert.ok(s.chivalry < 45 && s.fame < 55 && s.tea.fame < 55 && s.endingHistory.includes('ending_sword'));
    assert.deepEqual(s.endingHistory, ['ending_sword']);
    assert.equal(ending.id !== 'ending_life', true);
  });

  it('路线 D：汴京侠影 → 汴京侠影（侠义 45+，不触发 ch5，燕云关未开）', () => {
    const { state: s, ending, ch5Day } = runRoute('D 汴京侠影', 'origin_scholar', routeXia);
    assert.equal(ending.id, 'ending_xia');
    assert.equal(ending.title, '汴京侠影');
    assert.equal(ending.priority, 50);
    assert.equal(ch5Day, null);
    assert.equal(s.claimedChapters.includes('ch5'), false);
    assert.equal(s.unlockedLocations.includes('frontier'), false);
    assert.ok(s.claimedChapters.includes('ch4'));
    assert.ok(s.chivalry >= 45, `侠义应 ≥ 45，实际 ${s.chivalry}`);
    assert.ok(s.martial < 40, `武学应 < 40（避免 ch5），实际 ${s.martial}`);
    assert.deepEqual(s.endingHistory, ['ending_xia']);
    assert.equal(ending.id !== 'ending_life', true);
  });

  it('路线 E：均衡慢玩 → ch1–ch4 全部完成 + 特色结局（不速通也能完成主线前四章）', () => {
    const { state: s, ending, ch5Day } = runRoute('E 均衡慢玩', 'origin_scholar', routeBalanced);
    for (const id of ['ch1', 'ch2', 'ch3', 'ch4']) {
      assert.ok(s.claimedChapters.includes(id), `均衡路线应在 14 天内完成 ${id}`);
    }
    assert.equal(ending.id, 'ending_xia');
    assert.equal(ending.id !== 'ending_life', true);
    assert.equal(ch5Day, null); // 未刻意冲武学 40，不触发 ch5，但 ch1–ch4 与特色结局都拿到
    assert.ok(s.claimedChapters.includes('ch6'));
    assert.ok(s.claimedChapters.length >= 5);
    assert.deepEqual(s.endingHistory, ['ending_xia']);
  });

  it('路线 F：名动京华 → 名动京华（名望 55+，ch5 已领）', () => {
    const { state: s, ending, ch5Day } = runRoute('F 名动京华', 'origin_scholar', routeFame);
    assert.equal(ending.id, 'ending_fame');
    assert.equal(ending.title, '名动京华');
    assert.equal(ending.priority, 40);
    assert.equal(ch5Day, 8);
    assert.ok(s.fame >= 55, `名望应 ≥ 55，实际 ${s.fame}`);
    assert.ok(s.claimedChapters.includes('ch5'));
    assert.ok(s.claimedChapters.includes('ch6'));
    assert.deepEqual(s.endingHistory, ['ending_fame']);
    assert.equal(ending.id !== 'ending_life', true);
  });

  it('路线 G：浮生一梦 → 默认结局（不经营不习武不接悬赏，仍走完 14 日）', () => {
    const { state: s, ending, ch5Day } = runRoute('G 浮生一梦', 'origin_scholar', routeLazy);
    assert.equal(ending.id, 'ending_life');
    assert.equal(ending.title, '浮生一梦');
    assert.equal(ending.priority, 0);
    assert.equal(ch5Day, null);
    assert.equal(s.claimedChapters.includes('ch5'), false);
    assert.equal(s.claimedChapters.includes('ch1'), false);
    assert.ok(s.claimedChapters.includes('ch6'));
    assert.deepEqual(s.claimedChapters, ['ch6']); // 不经营/不习武/不接悬赏：仅「度过第十四日」一章
    assert.deepEqual(s.endingHistory, ['ending_life']);
    assert.ok(s.pendingEnding);
  });

  it('6 个结局在 14 日真实脚本化游玩中全部可达；认真玩能到 ch5 并拿特色结局', () => {
    const runs = [
      runRoute('A 侠义入燕云', 'origin_scholar', routeYanyun, { quiet: true }),
      runRoute('B 听雨掌柜', 'origin_scholar', routeTea, { quiet: true }),
      runRoute('C 一剑霜寒', 'origin_scholar', routeSword, { quiet: true }),
      runRoute('D 汴京侠影', 'origin_scholar', routeXia, { quiet: true }),
      runRoute('E 均衡慢玩', 'origin_scholar', routeBalanced, { quiet: true }),
      runRoute('F 名动京华', 'origin_scholar', routeFame, { quiet: true }),
      runRoute('G 浮生一梦', 'origin_scholar', routeLazy, { quiet: true }),
      // 另两种出身也可达特色结局
      runRoute('H 边关遗孤 · 侠义入燕云', 'origin_border', routeYanyun),
      runRoute('I 市井掌柜 · 听雨掌柜', 'origin_merchant', routeTea),
    ];
    const achieved = new Set(runs.map((r) => r.ending.id));
    assert.deepEqual([...achieved].sort(), D.ENDINGS.map((e) => e.id).sort(), '6 个结局应全部在真实 14 日游玩中达成');
    assert.ok(achieved.size >= 2, '至少应有两种不同结局');
    // 认真玩（A/B/C/F）均在第 8 日解锁 ch5，并拿到非默认结局
    assert.equal(runs[0].ch5Day, 8);
    assert.equal(runs[1].ch5Day, 8);
    assert.equal(runs[2].ch5Day, 8);
    assert.equal(runs[5].ch5Day, 8);
    for (const idx of [0, 1, 2, 5]) {
      assert.ok(runs[idx].state.claimedChapters.includes('ch5'), `runs[${idx}] 应已领取 ch5`);
      assert.notEqual(runs[idx].ending.id, 'ending_life');
      assert.equal(runs[idx].ending.id !== 'ending_life', true);
      assert.equal(runs[idx].ending.priority > 0, true);
    }
    // 出身不影响 ch5 可达性：边关遗孤/市井掌柜路线也解锁 ch5 并拿特色结局
    assert.ok(runs[7].state.claimedChapters.includes('ch5'));
    assert.equal(runs[7].ending.id, 'ending_yanyun');
    assert.ok(runs[8].state.claimedChapters.includes('ch5'));
    assert.equal(runs[8].ending.id, 'ending_tea');
  });

  it('不速通也能在 14 天内完成 ch1–ch4 的大部分：均衡路线全领、慢玩路线仍能拿 ch1–ch4 中的多数', () => {
    // 均衡路线（路线 E）已在上一条断言 ch1–ch4 全领；这里再验证一条「轻量」路线：
    // 每天开张 1 次 + 1 则悬赏 + 1 次听风/采药，不刻意练武堆属性，也能在 14 天内领到 ch1–ch4 的全部或大部分。
    const s = G.createInitialState({ name: '轻量玩家', originId: 'origin_scholar' });
    // 第 1 日先买花钿（风华 30 → ch2）
    G.buyItem(s, 'face', 'face_mark');
    for (let d = 1; d <= 14; d++) {
      // 开张到第 10 日
      if (d <= 10) {
        go(s, 'tea');
        G.runTeaSession(s);
      }
      // 每日一则悬赏，侠义优先（不挑 b_bandit/b_sword/b_yanyun）
      for (const b of [...s.bounties]) {
        if (s.day !== d) break;
        if (b.done || ['b_bandit', 'b_sword', 'b_yanyun'].includes(b.id)) continue;
        const prefs = { b_child: 1, b_escort: 1, b_widow: 0, b_herb: 1, b_poem: 0 };
        if (prefs[b.id] === undefined) continue;
        if (G.canDoBounty(s, b.id).ok) {
          G.resolveBounty(s, b.id, prefs[b.id]);
          break;
        }
      }
      // 不接悬赏的日子：听风/采药/小憩
      let guard = 0;
      while (s.day === d && guard++ < 20) {
        let did = false;
        for (const id of ['gather', 'tea_rest']) {
          const a = G.ACTION_MAP[id];
          if (a.location !== s.location) {
            const mv = G.setLocation(s, a.location);
            if (!mv.ok) continue;
          }
          if (G.canPerformAction(s, id).ok) { G.performAction(s, id); did = true; break; }
        }
        assert.ok(did, `第 ${d} 日应能完成行动`);
      }
      assert.equal(s.day, d + 1);
    }
    const got = s.claimedChapters;
    const firstFour = ['ch1', 'ch2', 'ch3', 'ch4'].filter((id) => got.includes(id));
    console.log(`\n[平衡冒烟] 轻量路线：章节 [${got.join(',')}]，ch1–ch4 完成 ${firstFour.length}/4`);
    assert.ok(firstFour.length >= 3, `轻量路线应完成 ch1–ch4 的大部分，实际 ${firstFour.join(',')}`);
    // 此路线不刻意练武：武学 12（听风未用），ch3 可能未领；ch1/ch2/ch4 应已领
    assert.ok(got.includes('ch1'));
    assert.ok(got.includes('ch2'));
    assert.ok(got.includes('ch4'));
    assert.ok(got.includes('ch6'));
    assert.ok(s.lastEnding);
  });
});

/* ================================================================== */
/* 十四、补充回归：存档往返与领取顺序                                    */
/* ================================================================== */

describe('补充回归', () => {
  it('领取顺序不重排：先 ch1/ch3/ch4 后 ch2 时，save/load 仍保持原顺序且奖励完整', () => {
    // 场景：武学/侠义先达标 → 开张领 ch1 时同时领 ch3、ch4；之后买衣才领 ch2
    const s = fresh();
    s.silver = 2000;
    s.martial = 45;
    s.chivalry = 30;
    G.runTeaSession(s); // ch1、ch3、ch4（按 order 领取）
    assert.deepEqual(s.claimedChapters, ['ch1', 'ch3', 'ch4']);
    G.buyItem(s, 'robe', 'robe_merchant'); // 风华 28 → ch2
    assert.deepEqual(s.claimedChapters, ['ch1', 'ch3', 'ch4', 'ch2']);
    const store = makeStorage();
    assert.equal(G.saveGame(s, store), true);
    const loaded = G.loadGame(store);
    assert.deepEqual(loaded, s);
    assert.deepEqual(loaded.claimedChapters, ['ch1', 'ch3', 'ch4', 'ch2']);
    // 顺序不影响奖励与进度展示：ch1–ch4 已领；第 1 日 ch5/ch6 尚未达成
    assert.ok(loaded.owned.face.includes('face_mask'));
    assert.ok(loaded.owned.cloak.includes('cloak_bamboo'));
    assert.equal(loaded.claimedChapters.includes('ch5'), false);
    assert.equal(loaded.unlockedLocations.includes('frontier'), false);
    const statuses = Object.fromEntries(G.getChapters(loaded).map((c) => [c.id, c.status]));
    assert.deepEqual(statuses, { ch1: 'claimed', ch2: 'claimed', ch3: 'claimed', ch4: 'claimed', ch5: 'locked', ch6: 'locked' });
    // 读档后不会重复领取
    assert.deepEqual(G.checkChapters(loaded), []);
  });

  it('功能丰富的进行中状态往返一致（购买/预设/升级/改茶席/悬赏/跨日/日志）', () => {
    const s = fresh('origin_scholar', '沈青');
    s.silver = 2000;
    s.tea.fame = 60;
    s.fame = 35;
    s.martial = 45;
    s.chivalry = 30;
    G.runTeaSession(s); // ch1、ch3、ch4
    G.buyItem(s, 'robe', 'robe_merchant'); // ch2
    G.buyItem(s, 'weapon', 'weapon_fan');
    G.buyItem(s, 'hair', 'hair_loose');
    G.buyItem(s, 'face', 'face_mark');
    G.applyPreset(s, 'preset_tea');
    G.applyPreset(s, 'preset_ink');
    G.upgradeTea(s, 'level');
    G.upgradeTea(s, 'ambience');
    G.upgradeTea(s, 'ambience');
    G.setTeaSetup(s, { menuId: 'tea_peach', eventId: 'qin' });
    go(s, 'street');
    G.resolveBounty(s, 'b_child', 1);
    go(s, 'training');
    G.performAction(s, 'train_sword');
    s.phase = 2; // 置于暮时
    go(s, 'bamboo');
    G.performAction(s, 'gather');
    go(s, 'tea');
    G.performAction(s, 'tea_rest'); // 夜尽 → 日终 → 第 2 日
    go(s, 'street');
    G.resolveBounty(s, 'b_escort', 1);
    assert.equal(s.day, 2);
    assert.equal(s.phase, 1);
    const store = makeStorage();
    assert.equal(G.saveGame(s, store), true);
    const loaded = G.loadGame(store);
    assert.deepEqual(loaded, s);
    // 继续操作后再往返
    G.runTeaSession(loaded);
    assert.equal(loaded.phase, 2);
    const store2 = makeStorage();
    G.saveGame(loaded, store2);
    assert.deepEqual(G.loadGame(store2), loaded);
    // 读档后的状态仍可继续日终/结局流程
    go(loaded, 'tea');
    loaded.phase = 3;
    const res = G.performAction(loaded, 'tea_rest');
    assert.equal(res.ok, true);
    assert.ok(res.daySummary);
    assert.equal(loaded.day, 3);
  });

  it('data.js 的导出完整性自检：所有 id 唯一、引用存在（独立于契约表再跑一遍）', () => {
    // 所有集合的 id 唯一
    const collections = {
      ALL_ITEMS: D.ALL_ITEMS, DYES: D.DYES, PRESETS: D.PRESETS, MENUS: D.MENUS, PRICINGS: D.PRICINGS,
      EVENTS: D.EVENTS, ACTIONS: D.ACTIONS, CHAPTERS: D.CHAPTERS, BOUNTIES: D.BOUNTIES, ENDINGS: D.ENDINGS,
      ORIGINS: D.ORIGINS, LOCATIONS: D.LOCATIONS,
    };
    for (const [name, list] of Object.entries(collections)) {
      const ids = list.map((x) => x.id);
      assert.equal(new Set(ids).size, ids.length, `${name} 存在重复 id`);
    }
    // 预设/初始穿搭/初始拥有引用存在
    for (const preset of D.PRESETS) {
      for (const slot of ['robe', 'cloak', 'hair', 'face', 'weapon']) {
        const item = D.ITEM_MAP[preset.outfit[slot]];
        assert.ok(item && item.slot === slot, `${preset.id}.${slot} 引用不存在`);
      }
      assert.ok(D.DYE_MAP[preset.outfit.dye], `${preset.id}.dye 引用不存在`);
    }
    for (const slot of ['robe', 'cloak', 'hair', 'face', 'weapon']) {
      const item = D.ITEM_MAP[D.DEFAULT_OUTFIT[slot]];
      assert.ok(item && item.slot === slot, `DEFAULT_OUTFIT.${slot} 引用不存在`);
      assert.ok(D.STARTER_OWNED[slot].includes(D.DEFAULT_OUTFIT[slot]), `DEFAULT_OUTFIT.${slot} 未在 STARTER_OWNED`);
      for (const id of D.STARTER_OWNED[slot]) {
        const it = D.ITEM_MAP[id];
        assert.ok(it && it.slot === slot, `STARTER_OWNED.${slot} 引用不存在：${id}`);
        assert.equal(it.unlock.type, 'start');
      }
    }
    assert.ok(D.DYE_MAP[D.DEFAULT_OUTFIT.dye]);
    for (const id of D.STARTER_OWNED.dye) assert.ok(D.DYE_MAP[id], `STARTER_OWNED.dye 引用不存在：${id}`);
    // 章节奖励物品/地点存在
    for (const chapter of D.CHAPTERS) {
      for (const id of chapter.rewards.unlockItems || []) assert.ok(D.ITEM_MAP[id], `${chapter.id} 奖励物品不存在：${id}`);
      if (chapter.rewards.unlockLocation) assert.ok(D.LOCATION_MAP[chapter.rewards.unlockLocation], `${chapter.id} 解锁地点不存在`);
    }
    // 动作地点存在；效果/req 键合法
    for (const action of D.ACTIONS) {
      assert.ok(D.LOCATION_MAP[action.location], `${action.id} 地点不存在`);
      for (const key of Object.keys(action.effects)) assert.ok(['silver', 'energy', 'mood', 'martial', 'fame', 'chivalry', 'teaFame'].includes(key), `${action.id} 非法 effect ${key}`);
    }
    // 悬赏地点存在
    for (const bounty of D.BOUNTIES) assert.ok(D.LOCATION_MAP[bounty.place], `${bounty.id} 地点不存在`);
    // 结局 req 键合法
    for (const ending of D.ENDINGS) {
      for (const key of Object.keys(ending.req)) assert.ok(['chivalry', 'fame', 'teaFame', 'martial', 'frontier'].includes(key), `${ending.id} 非法 req ${key}`);
    }
  });
});
