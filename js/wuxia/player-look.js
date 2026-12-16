// 《武侠的日常》· 玩家身份服饰（长卷场景 / 左栏 / 偶遇立绘）
// 长卷中玩家加入势力、升迁、当权、称帝后，自动换上身分对应的衣冠；
// 未入势力时回退到衣橱里的自选衣装。入世卷仍完全使用衣橱。
import { FACTION_MAP } from './content.js';

const IDENTITY_LOOKS = {
  empress: {
    label: '女帝冕服',
    outfit: { robe: 'robe_gold', cloak: 'cloak_crimson', hair: 'hair_phoenix', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_gold' },
  },
  emperor: {
    label: '帝王冕服',
    outfit: { robe: 'robe_gold', cloak: 'cloak_crimson', hair: 'hair_hat', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_gold' },
  },
  official: {
    label: '朝堂官服',
    outfit: { robe: 'robe_ink', cloak: 'cloak_none', hair: 'hair_hat', face: 'face_none', weapon: 'weapon_none', dye: 'dye_ink' },
  },
  sect_leader: {
    label: '掌门礼服',
    outfit: { robe: 'robe_ink', cloak: 'cloak_ink', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_gold' },
  },
  general: {
    label: '军镇甲胄',
    outfit: { robe: 'robe_armor', cloak: 'cloak_crimson', hair: 'hair_hat', face: 'face_none', weapon: 'weapon_saber', dye: 'dye_ash' },
  },
  captain: {
    label: '金吾卫劲装',
    outfit: { robe: 'robe_armor', cloak: 'cloak_ink', hair: 'hair_pony', face: 'face_none', weapon: 'weapon_saber', dye: 'dye_ink' },
  },
  guard: {
    label: '捕快公服',
    outfit: { robe: 'robe_ink', cloak: 'cloak_ink', hair: 'hair_pony', face: 'face_none', weapon: 'weapon_saber', dye: 'dye_ash' },
  },
  sect: {
    label: '门派弟子服',
    outfit: { robe: 'robe_bamboo', cloak: 'cloak_bamboo', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_pine' },
  },
  disciple: {
    label: '门派弟子服',
    outfit: { robe: 'robe_bamboo', cloak: 'cloak_bamboo', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_sword', dye: 'dye_pine' },
  },
  doctor: {
    label: '医者青囊',
    outfit: { robe: 'robe_white', cloak: 'cloak_none', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_none', dye: 'dye_moon' },
  },
  merchant: {
    label: '商贾锦袍',
    outfit: { robe: 'robe_merchant', cloak: 'cloak_ink', hair: 'hair_hat', face: 'face_none', weapon: 'weapon_none', dye: 'dye_gold' },
  },
  boatman: {
    label: '漕帮短打',
    outfit: { robe: 'robe_night', cloak: 'cloak_none', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_saber', dye: 'dye_ink' },
  },
  northerner: {
    label: '北境皮裘',
    outfit: { robe: 'robe_armor', cloak: 'cloak_crimson', hair: 'hair_braid', face: 'face_none', weapon: 'weapon_saber', dye: 'dye_ash' },
  },
  noble: {
    label: '世家礼服',
    outfit: { robe: 'robe_gold', cloak: 'cloak_white', hair: 'hair_bun', face: 'face_none', weapon: 'weapon_fan', dye: 'dye_violet' },
  },
  royal: {
    label: '宗室礼服',
    outfit: { robe: 'robe_gold', cloak: 'cloak_white', hair: 'hair_phoenix', face: 'face_none', weapon: 'weapon_none', dye: 'dye_gold' },
  },
};

const MEMBER_LOOKS = {
  faction_chaotang: { key: 'official' },
  faction_hanshan: { key: 'disciple', high: 'sect' },
  faction_caobang: { key: 'boatman' },
  faction_shuofang: { key: 'guard', high: 'general' },
  faction_wulinmeng: { key: 'sect' },
  faction_yaowang: { key: 'doctor' },
  faction_shanghui: { key: 'merchant' },
  faction_jinyi: { key: 'guard', high: 'captain' },
  faction_beijing: { key: 'northerner' },
};

const RULER_LOOKS = {
  court: 'official',
  sect: 'sect_leader',
  alliance: 'sect_leader',
  gang: 'sect_leader',
  army: 'general',
  chamber: 'merchant',
  guard: 'captain',
  foreign: 'northerner',
};

/** 玩家当前身份对应的服饰 key（无身份 / 入世卷 / 布衣时返回 null）。 */
export function getPlayerIdentityKey(state) {
  if (!state || !state.v2 || state.stage !== 'changjuan' || !state.v2.started) return null;
  const p = state.v2.player || {};
  if (p.flags?.dead) return null;
  if (p.isEmperor) return (state.profile && state.profile.gender === 'female') ? 'empress' : 'emperor';
  if (p.isRuler) {
    const f = p.factionId ? FACTION_MAP[p.factionId] : null;
    return (f && RULER_LOOKS[f.type]) || 'sect_leader';
  }
  if (p.factionId) {
    const f = FACTION_MAP[p.factionId];
    const map = MEMBER_LOOKS[p.factionId];
    if (!f) return null;
    if (map) {
      if (map.high && (Number(p.rank) || 0) >= 2) return map.high;
      return map.key;
    }
    const ruler = RULER_LOOKS[f.type];
    return ruler === 'sect_leader' ? 'sect' : ruler || null;
  }
  return null;
}

/**
 * 玩家在长卷场景中的立绘与衣装说明。
 * 入势力 / 当权 / 称帝后自动使用身份服；否则回退衣橱自选衣装。
 * @returns {{identityKey:string|null, label:string, outfit:object, source:'identity'|'wardrobe', isIdentity:boolean}}
 */
export function getPlayerLook(state) {
  const key = getPlayerIdentityKey(state);
  const wardrobe = state && state.outfit && typeof state.outfit === 'object' ? state.outfit : {};
  if (key && IDENTITY_LOOKS[key]) {
    return {
      identityKey: key,
      label: IDENTITY_LOOKS[key].label,
      outfit: { ...IDENTITY_LOOKS[key].outfit },
      source: 'identity',
      isIdentity: true,
    };
  }
  return {
    identityKey: null,
    label: '',
    outfit: { ...wardrobe },
    source: 'wardrobe',
    isIdentity: false,
  };
}

export function getIdentityLookLabel(key) {
  return IDENTITY_LOOKS[key]?.label || '';
}

export const __PLAYER_LOOK_DEBUG__ = { IDENTITY_LOOKS, MEMBER_LOOKS, RULER_LOOKS };
