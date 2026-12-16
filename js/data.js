// 《武侠的日常》· 数据与文案
// 纯数据模块：不触碰 DOM / localStorage，不依赖任何外部库。
// 所有 id、字段、数值均为与 UI / 美术的契约，请勿重命名或删减。

/* ------------------------------------------------------------------ */
/* 卷名与题记                                                          */
/* ------------------------------------------------------------------ */

export const TITLE = '武侠的日常';
export const TAGLINE = '一念江湖 · 半生烟火';
export const SUBTITLE = 'WUXIA DAILY';
export const VOLUME_NAME = '第一幕 · 汴京烟雨';
export const CHAPTER_DAY_LIMIT = 14;

export const STORY_INTRO = [
  '景和三年，三月初七。你带着一纸泛黄的地契，回到了阔别多年的汴京。你是个初入江湖的侠客，不认什么帝王将相，只认手里一柄剑、心里一口气。',
  '州桥边的听雨茶肆，是父亲留给你的唯一产业。旧匾蒙尘，炉灶尚温，檐下那盏灯笼还亮着。',
  '十四日入世，说长不长。开张、练剑、行侠、赴约，你每一日都只有四个时辰；先活下去，再谈其他。',
  '第十四日入世卷终，续写便入江湖长卷：三百多人各有年龄、身份、爱恨与秘密；你可以做闲散侠客，也可以一路走到掌门、盟主、权臣，甚至登基称帝——再把这一切交给下一代。',
];

export const START_DATE = { year: 3, month: 3, day: 7 };

export const HELP_TEXT = [
  '《武侠的日常》玩法浅说',
  '',
  '· 入世卷 · 十四日浮生：开局是侠客，随机命运签决定出身、天赋、心结、秘密与旧识。每日晨、午、暮、夜四个时辰，每个行动耗一个时辰；夜尽则日终，扣房钱柴火，次日体力回满、悬赏刷新。',
  '· 起居：在听雨茶肆、州桥街市、演武场、寒山竹林与朔方关之间行走。开门、练剑、采药、卖艺、巡关，皆有所得。',
  '· 茶肆：茶单与雅事需茶肆等级；定价影响客流与满意度；衣品相合（雅事/茶单主题与衣装标签相合）可添客流、涨声望。长卷中每月可开张一次。',
  '· 衣橱：衣饰分衣袍、外氅、发冠、面饰、兵刃五类，染坊八色随心；「风华」由衣饰共成，达 28 可领第二章。长卷中身份与场合会影响衣装评价。',
  '· 江湖：浮生卷六章达成即自动领取；每日悬赏可择一法应对，了结后不可重复；第五章解锁朔方关。入世卷六章与悬赏在长卷中继续保留。',
  '· 长卷：月回合、精力行动；330+ 人物自行婚育、升迁、死亡；所有 18+ 成人都可攻略并有高感度，18 岁以下为小孩模型、无好感度；成为当权者后权力关系人有忠诚度，称帝后全体 NPC 有忠诚度。风闻可围观/查证/压下/添火；势力可争掌门、盟主、权臣、帝师乃至称帝；继承人与换代可玩多代。',
  '· 结局：入世卷第十四日落笔「入世小传」，续写进入江湖长卷；长卷在退隐、身故、被废、亡国等时落笔「本纪」结局；可传位给继承人继续。进度自动保存于本机。',
].join('\n');

/* ------------------------------------------------------------------ */
/* 出身                                                                */
/* ------------------------------------------------------------------ */

export const ORIGINS = [
  {
    id: 'origin_scholar',
    name: '书香遗脉',
    title: '书香遗脉',
    sub: '一纸地契，半卷旧书',
    desc: '沈家世代书香，到你这一代却只剩一间茶肆。你读过些书，也识得些人情，袖里藏着未冷的斯文。',
    bonuses: { silver: 30, fame: 8, mood: 8 },
    bonusText: '银两 +30 · 名望 +8 · 心情 +8',
  },
  {
    id: 'origin_border',
    name: '边关遗孤',
    title: '边关遗孤',
    sub: '风沙里长大的孩子',
    desc: '你在朔方关下长大，见过烽火，也见过故人埋骨。一身武艺是风沙教的，一腔血性是天生的。',
    bonuses: { martial: 10, chivalry: 8, fame: 2 },
    bonusText: '武学 +10 · 侠义 +8 · 名望 +2',
  },
  {
    id: 'origin_merchant',
    name: '市井掌柜',
    title: '市井掌柜',
    sub: '算盘打得比谁都响',
    desc: '你在市井里摸爬滚打多年，深谙柴米油盐的门道。重开茶肆这件事，你比谁都心里有数。',
    bonuses: { silver: 70, teaFame: 8, mood: 4 },
    bonusText: '银两 +70 · 茶肆声望 +8 · 心情 +4',
  },
];

export const ORIGIN_MAP = Object.fromEntries(ORIGINS.map((o) => [o.id, o]));

/* ------------------------------------------------------------------ */
/* 时辰与天气                                                          */
/* ------------------------------------------------------------------ */

export const PHASES = [
  { id: 'morning', name: '晨', time: '卯时', hint: '晨光初透，炉火初燃' },
  { id: 'noon', name: '午', time: '午时', hint: '日上中天，市声渐起' },
  { id: 'dusk', name: '暮', time: '酉时', hint: '暮色四合，灯火初上' },
  { id: 'night', name: '夜', time: '子时', hint: '夜深人静，月照州桥' },
];

export const WEATHER = {
  sunny: {
    id: 'sunny',
    name: '晴',
    desc: '日头正好，州桥上游人如织，茶客怕是要多上几成。',
    teaBonus: 2,
  },
  rain: {
    id: 'rain',
    name: '细雨',
    desc: '细雨敲瓦，檐下听雨的人多了，茶肆里正宜久坐。',
    teaBonus: 1,
  },
  wind: {
    id: 'wind',
    name: '风起',
    desc: '风起州桥，行人步履匆匆，肯停下来吃茶的怕是不多。',
    teaBonus: -1,
  },
  snow: {
    id: 'snow',
    name: '小雪',
    desc: '小雪初落，汴京换了素衣，茶客零零落落，倒添几分清趣。',
    teaBonus: 0,
  },
};

export const WEATHER_BY_DAY = [
  'sunny', 'rain', 'sunny', 'wind', 'rain', 'sunny', 'snow',
  'wind', 'sunny', 'rain', 'sunny', 'snow', 'wind', 'sunny',
];

/* ------------------------------------------------------------------ */
/* 地点                                                                */
/* ------------------------------------------------------------------ */

export const LOCATIONS = [
  {
    id: 'tea',
    name: '听雨茶肆',
    seal: '茶',
    sub: '州桥之畔 · 炉火初燃',
    desc: '州桥之畔，一间临水的小茶肆。旧匾重挂，炉火初燃，檐下灯笼在风里轻轻晃。',
    scene: 'tea',
  },
  {
    id: 'street',
    name: '州桥街市',
    seal: '市',
    sub: '虹桥两岸 · 市声如潮',
    desc: '虹桥两岸，市声如潮。卖花的、说书的、赶路的，都从桥上过。',
    scene: 'street',
  },
  {
    id: 'training',
    name: '演武场',
    seal: '武',
    sub: '闻鸡起舞 · 以武会友',
    desc: '城西演武场，木桩石锁，旗幡猎猎。晨有鸡鸣，暮有晚照。',
    scene: 'training',
  },
  {
    id: 'bamboo',
    name: '寒山竹林',
    seal: '竹',
    sub: '竹影深处 · 听风悟剑',
    desc: '寒山深处，竹影如海。石径尽头有溪，溪边常有采药人。',
    scene: 'bamboo',
  },
  {
    id: 'frontier',
    name: '朔方关',
    seal: '关',
    sub: '关山万里 · 故人长绝',
    desc: '朔方关外，长风卷沙。关楼上的旗是旧的，守关的人也是旧的。',
    scene: 'frontier',
    lockedText: '边关路远，需先完成第五章「关山故人」',
  },
];

export const LOCATION_MAP = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));

/* ------------------------------------------------------------------ */
/* 衣橱：槽位、染坊、服饰                                              */
/* ------------------------------------------------------------------ */

export const SLOT_META = {
  robe: { name: '衣袍', seal: '袍' },
  cloak: { name: '外氅', seal: '氅' },
  hair: { name: '发冠', seal: '冠' },
  face: { name: '面饰', seal: '面' },
  weapon: { name: '兵刃', seal: '刃' },
  dye: { name: '染坊', seal: '染' },
};

export const TAG_ORDER = ['清雅', '侠气', '华贵', '隐逸', '烟火'];

export const DYES = [
  { id: 'dye_none', name: '原色', desc: '保留衣料本色，不另施染。', color: '#c9a66b', colorAlt: '#a58a58' },
  { id: 'dye_ink', name: '墨青', desc: '沉静如墨，青中带黛，最衬书卷气。', color: '#3f5960', colorAlt: '#2c4147' },
  { id: 'dye_cinnabar', name: '朱砂', desc: '一点朱砂，落在衣襟上便有了人气。', color: '#b5442c', colorAlt: '#8c3320' },
  { id: 'dye_moon', name: '月白', desc: '月色洗过的白，清冷而不寡淡。', color: '#e6e0cf', colorAlt: '#c2bfae' },
  { id: 'dye_gold', name: '玄金', desc: '玄色为底，暗金流光，贵而不俗。', color: '#c8a15a', colorAlt: '#9a7a3f' },
  { id: 'dye_pine', name: '松绿', desc: '松针上的青，沉稳里透出生气。', color: '#5a7355', colorAlt: '#415840' },
  { id: 'dye_violet', name: '绛紫', desc: '暮色将尽时的紫，端凝而含蓄。', color: '#7b4f6a', colorAlt: '#5a3a4e' },
  { id: 'dye_ash', name: '烟灰', desc: '远山烟雨的颜色，低调得像一句叹息。', color: '#7e827c', colorAlt: '#5f635e' },
];

export const DYE_MAP = Object.fromEntries(DYES.map((d) => [d.id, d]));

export const WARDROBE = {
  robe: [
    {
      id: 'robe_ink',
      slot: 'robe',
      name: '墨染青衫',
      desc: '墨青交领长衫，月白内领，青瓷束腰，窄袖利落，一身书卷侠气。',
      charm: 8,
      tags: ['清雅', '侠气'],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#3f5960', accent: '#e6e0cf' },
    },
    {
      id: 'robe_bamboo',
      slot: 'robe',
      name: '竹影素衣',
      desc: '月白浅青长衫，竹青滚边与腰带，清瘦飘逸，像从竹影里走出来的人。',
      charm: 9,
      tags: ['清雅', '隐逸'],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#dfe3d3', accent: '#5a7355' },
    },
    {
      id: 'robe_rain',
      slot: 'robe',
      name: '烟雨绯衣',
      desc: '绯红织金外衫，月白内衬长裙，宽袖垂地，金色滚边在灯下微微发亮。',
      charm: 13,
      tags: ['华贵', '清雅'],
      price: 120,
      unlock: { type: 'shop' },
      colors: { main: '#a8432f', accent: '#c8a15a' },
    },
    {
      id: 'robe_merchant',
      slot: 'robe',
      name: '听雨掌柜',
      desc: '赭石短袄配米白内衬，墨绿围裳束腰，袖口挽起，利落又亲切。',
      charm: 10,
      tags: ['烟火', '清雅'],
      price: 90,
      unlock: { type: 'shop' },
      colors: { main: '#9a6a3f', accent: '#5a7355' },
    },
    {
      id: 'robe_night',
      slot: 'robe',
      name: '夜行玄衣',
      desc: '玄黑窄袖劲装，靛青腰带，束腕紧实，暗纹隐在夜色里。',
      charm: 12,
      tags: ['侠气', '隐逸'],
      price: 140,
      unlock: { type: 'shop' },
      colors: { main: '#2b2f36', accent: '#3f5960' },
    },
    {
      id: 'robe_armor',
      slot: 'robe',
      name: '朔风玄甲',
      desc: '玄铁鳞甲覆着赭红战袍，肩甲护腕俱全，边关霜色凝在甲缝里。',
      charm: 16,
      tags: ['侠气', '华贵'],
      price: 0,
      unlock: { type: 'chapter', chapterId: 'ch5' },
      colors: { main: '#4a4f52', accent: '#8f3b2b' },
    },
    {
      id: 'robe_gold',
      slot: 'robe',
      name: '金缕华服',
      desc: '玄黑锦袍绣金线云鹤纹，金玉腰带束出宽袖流光，一望便知身价。',
      charm: 18,
      tags: ['华贵'],
      price: 220,
      unlock: { type: 'fame', minFame: 30 },
      colors: { main: '#23242a', accent: '#c8a15a' },
    },
    {
      id: 'robe_white',
      slot: 'robe',
      name: '雪落白裘',
      desc: '霜白厚袍配冰蓝内衫，白毛领簇着颈侧，银线暗纹在雪光里若隐若现。',
      charm: 15,
      tags: ['清雅', '隐逸'],
      price: 180,
      unlock: { type: 'shop' },
      colors: { main: '#e9e7de', accent: '#9fb4bd' },
    },
  ],
  cloak: [
    {
      id: 'cloak_none',
      slot: 'cloak',
      name: '不披',
      desc: '不披外氅，一身衣袍清清爽爽。',
      charm: 0,
      tags: [],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#b9b3a2', accent: '#e6e0cf' },
    },
    {
      id: 'cloak_ink',
      slot: 'cloak',
      name: '玄色短氅',
      desc: '炭黑短披风，青灰里衬，下摆利落，不碍行走。',
      charm: 4,
      tags: ['侠气', '隐逸'],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#2f3236', accent: '#6d777c' },
    },
    {
      id: 'cloak_bamboo',
      slot: 'cloak',
      name: '青竹氅',
      desc: '淡青长氅绣竹叶暗纹，轻薄飘逸，风起时像一片竹影。',
      charm: 7,
      tags: ['清雅', '隐逸'],
      price: 0,
      unlock: { type: 'chapter', chapterId: 'ch2' },
      colors: { main: '#a9bda6', accent: '#5a7355' },
    },
    {
      id: 'cloak_crimson',
      slot: 'cloak',
      name: '朱砂披风',
      desc: '朱红长披风镶金边，肩部微蓬，披上便添三分飒爽。',
      charm: 9,
      tags: ['华贵', '侠气'],
      price: 110,
      unlock: { type: 'shop' },
      colors: { main: '#a63a2c', accent: '#c8a15a' },
    },
    {
      id: 'cloak_white',
      slot: 'cloak',
      name: '雪狐裘',
      desc: '雪白毛领长裘，冰蓝里衬，蓬松华贵，落雪也不觉寒。',
      charm: 10,
      tags: ['华贵', '清雅'],
      price: 130,
      unlock: { type: 'shop' },
      colors: { main: '#ece9df', accent: '#a9c0c9' },
    },
    {
      id: 'cloak_grey',
      slot: 'cloak',
      name: '远山灰氅',
      desc: '灰蓝长氅，高领连帽，低调沉静，像要往远山里去。',
      charm: 6,
      tags: ['隐逸', '清雅'],
      price: 80,
      unlock: { type: 'shop' },
      colors: { main: '#5f6b72', accent: '#8d969a' },
    },
  ],
  hair: [
    {
      id: 'hair_bun',
      slot: 'hair',
      name: '束发玉冠',
      desc: '高束发髻，一支玉冠压鬓，鬓角干净，只留几缕碎发。',
      charm: 2,
      tags: ['清雅'],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#26221f', accent: '#d9d2bd' },
    },
    {
      id: 'hair_pony',
      slot: 'hair',
      name: '高马尾',
      desc: '高马尾垂至肩背，银环束发，走起路来都是少年意气。',
      charm: 2,
      tags: ['侠气'],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#26221f', accent: '#b9b3a2' },
    },
    {
      id: 'hair_loose',
      slot: 'hair',
      name: '半披长发',
      desc: '半束半披的长发，素银流苏发簪斜斜挽住，添几分温润。',
      charm: 4,
      tags: ['清雅', '华贵'],
      price: 40,
      unlock: { type: 'shop' },
      colors: { main: '#26221f', accent: '#cfc9b8' },
    },
    {
      id: 'hair_hat',
      slot: 'hair',
      name: '斗笠',
      desc: '宽檐竹编斗笠压眉，低头时只露出半张脸，行迹隐在影里。',
      charm: 3,
      tags: ['隐逸', '侠气'],
      price: 50,
      unlock: { type: 'shop' },
      colors: { main: '#b89a63', accent: '#7a6a45' },
    },
    {
      id: 'hair_phoenix',
      slot: 'hair',
      name: '金凤步摇',
      desc: '高髻上金凤衔珠步摇，两侧垂珠流苏，一步一摇，满堂生光。',
      charm: 6,
      tags: ['华贵'],
      price: 90,
      unlock: { type: 'shop' },
      colors: { main: '#26221f', accent: '#c8a15a' },
    },
    {
      id: 'hair_braid',
      slot: 'hair',
      name: '边关辫发',
      desc: '侧编发辫垂在肩头，红绳与铜珠点缀，额前碎发，带着塞北的风。',
      charm: 4,
      tags: ['侠气', '隐逸'],
      price: 50,
      unlock: { type: 'shop' },
      colors: { main: '#26221f', accent: '#a8432f' },
    },
  ],
  face: [
    {
      id: 'face_none',
      slot: 'face',
      name: '素面',
      desc: '素面朝天，眉眼干净。',
      charm: 0,
      tags: [],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#efe0cf', accent: '#c9a66b' },
    },
    {
      id: 'face_veil',
      slot: 'face',
      name: '烟纱半掩',
      desc: '月白轻纱掩住口鼻，只露一双眉眼，看人时像隔着一层烟雨。',
      charm: 3,
      tags: ['隐逸', '清雅'],
      price: 30,
      unlock: { type: 'shop' },
      colors: { main: '#e6e0cf', accent: '#b9c4c2' },
    },
    {
      id: 'face_mask',
      slot: 'face',
      name: '玄铁半面',
      desc: '半块玄铁覆面，暗红旧金錾纹，只露一只眼，冷意逼人。',
      charm: 5,
      tags: ['侠气', '隐逸'],
      price: 0,
      unlock: { type: 'chapter', chapterId: 'ch4' },
      colors: { main: '#3a3d40', accent: '#c8a15a' },
    },
    {
      id: 'face_mark',
      slot: 'face',
      name: '花钿',
      desc: '额间一点朱砂花钿，眼尾淡红，眉心微蹙时最动人。',
      charm: 4,
      tags: ['华贵', '清雅'],
      price: 25,
      unlock: { type: 'shop' },
      colors: { main: '#b5442c', accent: '#d98a72' },
    },
    {
      id: 'face_scar',
      slot: 'face',
      name: '剑痕',
      desc: '眉骨到颧骨一道浅疤，不掩清俊，倒添了几分冷冽。',
      charm: 2,
      tags: ['侠气'],
      price: 35,
      unlock: { type: 'shop' },
      colors: { main: '#c9a08a', accent: '#8f5f4d' },
    },
  ],
  weapon: [
    {
      id: 'weapon_none',
      slot: 'weapon',
      name: '空手',
      desc: '空手而立，反倒一身轻松。',
      charm: 0,
      tags: [],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#8a8578', accent: '#c9c3b4' },
    },
    {
      id: 'weapon_sword',
      slot: 'weapon',
      name: '青锋剑',
      desc: '三尺青锋侧悬腰间，青瓷剑穗随步轻晃。',
      charm: 4,
      tags: ['侠气', '清雅'],
      price: 0,
      unlock: { type: 'start' },
      colors: { main: '#7d8a8f', accent: '#5a7355' },
    },
    {
      id: 'weapon_saber',
      slot: 'weapon',
      name: '雁翎刀',
      desc: '弧背雁翎刀，铜环刀首，赤红刀穗，出鞘时带着风声。',
      charm: 6,
      tags: ['侠气'],
      price: 80,
      unlock: { type: 'shop' },
      colors: { main: '#8a8f92', accent: '#b5442c' },
    },
    {
      id: 'weapon_fan',
      slot: 'weapon',
      name: '折扇',
      desc: '洒金折扇半展于胸前，墨竹远山，扇底藏着几分从容。',
      charm: 5,
      tags: ['清雅', '华贵'],
      price: 50,
      unlock: { type: 'shop' },
      colors: { main: '#e6d7b4', accent: '#3f5960' },
    },
    {
      id: 'weapon_umbrella',
      slot: 'weapon',
      name: '油纸伞',
      desc: '二十四骨青灰油纸伞，伞面绘着烟雨远山，撑开便是一方天地。',
      charm: 5,
      tags: ['清雅', '隐逸'],
      price: 60,
      unlock: { type: 'shop' },
      colors: { main: '#6b7a7e', accent: '#9a6a3f' },
    },
    {
      id: 'weapon_flute',
      slot: 'weapon',
      name: '玉笛',
      desc: '白玉短笛斜持，青玉流苏垂落，未成曲调先有情。',
      charm: 6,
      tags: ['清雅', '隐逸'],
      price: 70,
      unlock: { type: 'shop' },
      colors: { main: '#e9e7de', accent: '#5a7355' },
    },
  ],
};

/** 全部服饰（不含染料），顺序：衣袍、外氅、发冠、面饰、兵刃。
 *  注：SPEC 各表合计 31 件（8+6+6+5+6，兵刃含空手）；所有规格 id 均保留，集合总数即 31。 */
export const ALL_ITEMS = [
  ...WARDROBE.robe,
  ...WARDROBE.cloak,
  ...WARDROBE.hair,
  ...WARDROBE.face,
  ...WARDROBE.weapon,
];

export const ITEM_MAP = Object.fromEntries(ALL_ITEMS.map((i) => [i.id, i]));

export function getItemById(itemId) {
  return ITEM_MAP[itemId] || null;
}

/** 初始拥有：所有 start 服饰 + 全部 8 种染料。 */
export const STARTER_OWNED = {
  robe: WARDROBE.robe.filter((i) => i.unlock.type === 'start').map((i) => i.id),
  cloak: WARDROBE.cloak.filter((i) => i.unlock.type === 'start').map((i) => i.id),
  hair: WARDROBE.hair.filter((i) => i.unlock.type === 'start').map((i) => i.id),
  face: WARDROBE.face.filter((i) => i.unlock.type === 'start').map((i) => i.id),
  weapon: WARDROBE.weapon.filter((i) => i.unlock.type === 'start').map((i) => i.id),
  dye: DYES.map((d) => d.id),
};

/** 初始穿搭（对应 state.outfit）。 */
export const DEFAULT_OUTFIT = {
  robe: 'robe_ink',
  cloak: 'cloak_ink',
  hair: 'hair_pony',
  face: 'face_none',
  weapon: 'weapon_sword',
  dye: 'dye_none',
};

export const PRESETS = [
  {
    id: 'preset_ink',
    name: '墨衣问剑',
    sub: '初入汴京',
    desc: '墨青长衫配玄色短氅，高马尾，青锋剑，少年人最干净的意气。',
    outfit: {
      robe: 'robe_ink',
      cloak: 'cloak_ink',
      hair: 'hair_pony',
      face: 'face_none',
      weapon: 'weapon_sword',
      dye: 'dye_none',
    },
  },
  {
    id: 'preset_tea',
    name: '听雨掌柜',
    sub: '灶前炉后，自有章法',
    desc: '听雨掌柜的短袄围裳，素面束发，折扇轻摇，算账待客都从容。',
    outfit: {
      robe: 'robe_merchant',
      cloak: 'cloak_none',
      hair: 'hair_bun',
      face: 'face_none',
      weapon: 'weapon_fan',
      dye: 'dye_pine',
    },
  },
  {
    id: 'preset_bamboo',
    name: '寒山听雨',
    sub: '竹影深处，一伞烟雨',
    desc: '竹影素衣配青竹长氅，斗笠轻纱，撑一柄油纸伞，往竹林深处去。',
    outfit: {
      robe: 'robe_bamboo',
      cloak: 'cloak_bamboo',
      hair: 'hair_hat',
      face: 'face_veil',
      weapon: 'weapon_umbrella',
      dye: 'dye_moon',
    },
  },
  {
    id: 'preset_spring',
    name: '汴京春宴',
    sub: '满城春色，尽在衣上',
    desc: '绯衣朱氅，金凤步摇，花钿映着金染，赴一场汴京最盛的春宴。',
    outfit: {
      robe: 'robe_rain',
      cloak: 'cloak_crimson',
      hair: 'hair_phoenix',
      face: 'face_mark',
      weapon: 'weapon_fan',
      dye: 'dye_gold',
    },
  },
  {
    id: 'preset_yanyun',
    name: '关山夜行',
    sub: '关山万里，夜行无声',
    desc: '朔风玄甲配朱砂染，边关辫发，玄铁半面，雁翎刀在夜里也泛冷光。',
    outfit: {
      robe: 'robe_armor',
      cloak: 'cloak_ink',
      hair: 'hair_braid',
      face: 'face_mask',
      weapon: 'weapon_saber',
      dye: 'dye_cinnabar',
    },
  },
];

export const PRESET_MAP = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

/* ------------------------------------------------------------------ */
/* 茶肆：茶单、定价、雅事、等级、雅境                                    */
/* ------------------------------------------------------------------ */

export const DEFAULT_TEA_SETUP = {
  menuId: 'tea_cloud',
  pricingId: 'fair',
  eventId: 'storytelling',
};

export const MENUS = [
  { id: 'tea_cloud', name: '云腴清茶', seal: '云', price: 8, theme: '清雅', reqLevel: 1, desc: '雨前嫩芽，汤色清亮，入口是山间一点云气。' },
  { id: 'tea_ginger', name: '姜枣暖茶', seal: '姜', price: 7, theme: '烟火', reqLevel: 1, desc: '红枣与老姜同煮，甜里带辛，最暖过路人的胃。' },
  { id: 'tea_peach', name: '桃花酿', seal: '桃', price: 11, theme: '华贵', reqLevel: 2, desc: '桃花入酿，色如朝霞，一盏便觉春意满怀。' },
  { id: 'tea_snow', name: '雪芽银针', seal: '雪', price: 14, theme: '隐逸', reqLevel: 3, desc: '雪水烹银针，茶烟清冽，非静心人不能品。' },
];

export const MENU_MAP = Object.fromEntries(MENUS.map((m) => [m.id, m]));

export const PRICINGS = [
  { id: 'low', name: '薄利多销', seal: '薄', desc: '价钱压得低些，来往的客人便多些，只是雅致上要打些折扣。', priceMult: 0.8, customerMult: 1.15, satMod: 1 },
  { id: 'fair', name: '公道价', seal: '平', desc: '童叟无欺，价钱公道，客人不觉得贵，你也不亏本。', priceMult: 1.0, customerMult: 1.0, satMod: 0 },
  { id: 'high', name: '雅致价', seal: '雅', desc: '好茶自有好价，识货的客人不嫌贵，只是寻常人不敢常来。', priceMult: 1.35, customerMult: 0.85, satMod: -1 },
];

export const PRICING_MAP = Object.fromEntries(PRICINGS.map((p) => [p.id, p]));

export const EVENTS = [
  { id: 'none', name: '无雅事', seal: '静', theme: null, reqLevel: 1, customers: 0, sat: 0, desc: '不设雅事，只卖清茶。安安静静，也有安安静静的好。' },
  { id: 'storytelling', name: '说书', seal: '书', theme: '侠气', reqLevel: 1, customers: 1, sat: 1, desc: '请一位说书先生，醒木一拍，满堂都是江湖。' },
  { id: 'qin', name: '听琴', seal: '琴', theme: '清雅', reqLevel: 2, customers: 1, sat: 1, desc: '素手抚琴，弦上流泉，茶烟里自有清音。' },
  { id: 'poetry', name: '诗会', seal: '诗', theme: '华贵', reqLevel: 2, customers: 1, sat: 2, desc: '一席诗会，笔墨与茶香齐飞，来的都是体面人。' },
  { id: 'tea_contest', name: '斗茶', seal: '斗', theme: '隐逸', reqLevel: 3, customers: 2, sat: 2, desc: '点茶击拂，分茶斗色，行家们闻讯而来，一坐就是半日。' },
];

export const EVENT_MAP = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export const TEA_LEVELS = [
  { level: 1, name: '一间小肆', desc: '一间小肆，两张旧桌，檐下挂一盏灯笼。日子清贫，却也自在。', baseCustomers: 7, upgradeCost: 120, upgradeReq: { teaFame: 20 } },
  { level: 2, name: '临街雅肆', desc: '临街的铺面宽敞了些，添了屏风与茶案，往来客人也体面起来。', baseCustomers: 9, upgradeCost: 280, upgradeReq: { teaFame: 45 } },
  { level: 3, name: '汴京名楼', desc: '三层小楼临水而立，州桥边无人不知听雨茶肆的名号。', baseCustomers: 11, upgradeCost: null, upgradeReq: null },
];

export const TEA_LEVEL_MAP = Object.fromEntries(TEA_LEVELS.map((l) => [l.level, l]));

export const AMBIENCE_MAX = 5;

/** 雅境 1→2 花 40，2→3 花 70，3→4 花 100，4→5 花 130。 */
export const AMBIENCE_COSTS = [40, 70, 100, 130];

export const DAILY_EXPENSE = { base: 12, perLevel: 5 };

/* ------------------------------------------------------------------ */
/* 起居行动                                                            */
/* ------------------------------------------------------------------ */

export const ACTIONS = [
  {
    id: 'tea_open',
    name: '开门迎客',
    location: 'tea',
    seal: '茶',
    desc: '按今日茶单、定价与雅事开张迎客，消耗一个时辰。所得银两与声望，全看茶肆预备与衣品相合。',
    energyCost: 15,
    effects: {},
    special: 'tea',
    resultText: '炉火已旺，茶香满室，只待客来。',
  },
  {
    id: 'tea_rest',
    name: '檐下小憩',
    location: 'tea',
    seal: '憩',
    desc: '在檐下搬张竹椅，听雨温茶，养一养精神。不耗体力，只费一个时辰。',
    energyCost: 0,
    effects: { energy: 18, mood: 8 },
    resultText: '你在檐下搬了张竹椅，看雨丝斜斜落进茶碗里，心里那点倦意便散了。',
  },
  {
    id: 'train_sword',
    name: '闻鸡起舞',
    location: 'training',
    seal: '剑',
    desc: '天不亮就起身练剑。武学与名望渐长，只是难免疲惫。',
    energyCost: 24,
    effects: { martial: 8, fame: 2, mood: -3 },
    resultText: '天光未亮，你已在院中走完三套剑法，剑锋过处，露水簌簌而落。',
  },
  {
    id: 'spar',
    name: '以武会友',
    location: 'training',
    seal: '武',
    desc: '与演武场的同道切磋一番，以武会友，亦得些彩头。',
    energyCost: 20,
    effects: { martial: 5, fame: 5, chivalry: 2, silver: 15 },
    req: { martial: 25 },
    reqText: '需武学 25',
    resultText: '你与演武场的拳师拆了三十余招，彼此拱手一笑，各生敬意。',
  },
  {
    id: 'gather',
    name: '采药寻幽',
    location: 'bamboo',
    seal: '药',
    desc: '去寒山采药，换些银两，也换半日清闲。',
    energyCost: 14,
    effects: { silver: 16, mood: 8 },
    resultText: '你背着竹篓沿溪而行，采得几味草药，也把山里的清气一并带了回来。',
  },
  {
    id: 'listen',
    name: '听风悟剑',
    location: 'bamboo',
    seal: '风',
    desc: '静坐竹林听风，于风声里悟剑。',
    energyCost: 16,
    effects: { martial: 5, mood: 6 },
    resultText: '竹叶沙沙作响，你闭目听了半晌，忽然觉得剑意就该像这风一样，来去无痕。',
  },
  {
    id: 'stroll',
    name: '闲游市井',
    location: 'street',
    seal: '游',
    desc: '去州桥街市走走，看看人间烟火。',
    energyCost: 10,
    effects: { silver: -5, mood: 10, fame: 1 },
    req: { silver: 5 },
    reqText: '需银两 5',
    resultText: '你在州桥边闲逛半日，看杂耍、听小曲、尝了一碗热腾腾的馄饨。',
  },
  {
    id: 'busker',
    name: '卖艺说书',
    location: 'street',
    seal: '艺',
    desc: '凭一身风华在桥头卖艺说书，赏钱多少，全看衣冠气度。',
    energyCost: 14,
    effects: { mood: 3, fame: 2 },
    special: 'busker',
    req: { charm: 20 },
    reqText: '需风华 20',
    resultText: '你在桥头铺开一方旧毡，醒木一拍，把半部江湖说得满座拊掌。',
  },
  {
    id: 'patrol',
    name: '巡关',
    location: 'frontier',
    seal: '巡',
    desc: '随戍卒巡关，守一方安宁。',
    energyCost: 24,
    effects: { martial: 5, chivalry: 4, fame: 3, silver: 20 },
    resultText: '你披甲巡过关墙，风从塞外卷来，吹得旌旗猎猎，也吹得人心头一热。',
  },
  {
    id: 'watch',
    name: '关楼望远',
    location: 'frontier',
    seal: '望',
    desc: '登关楼远眺，胸中块垒为之一宽。',
    energyCost: 10,
    effects: { mood: 10, chivalry: 1 },
    resultText: '你倚着关楼垛口远望，群山如浪，残阳似血，忽然明白了什么叫“故人”。',
  },
];

export const ACTION_MAP = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

/* ------------------------------------------------------------------ */
/* 浮生卷（六章）                                                      */
/* ------------------------------------------------------------------ */

export const CHAPTERS = [
  {
    id: 'ch1',
    order: 1,
    title: '一盏听雨',
    sub: '炉火初燃',
    desc: '旧匾重挂，炉火初燃。听雨茶肆的第一盏茶，敬这久别重逢的汴京。',
    req: { teaSessions: 1 },
    reqText: '经营茶肆 1 次',
    rewards: { silver: 30, teaFame: 5 },
    rewardText: '银两 +30 · 茶肆声望 +5',
  },
  {
    id: 'ch2',
    order: 2,
    title: '衣袂生风',
    sub: '衣冠自有意气',
    desc: '人靠衣装，茶肆亦靠衣冠。你换上合宜的衣裳，站在檐下，便是一道风景。',
    req: { charm: 28 },
    reqText: '风华达到 28',
    rewards: { silver: 30, unlockItems: ['cloak_bamboo'] },
    rewardText: '银两 +30 · 获得「青竹氅」',
  },
  {
    id: 'ch3',
    order: 3,
    title: '小试锋芒',
    sub: '剑初出鞘',
    desc: '闻鸡起舞的日子没有白费。你腕底有风，剑上有了几分锋芒。',
    req: { martial: 32 },
    reqText: '武学达到 32',
    rewards: { silver: 50, fame: 5 },
    rewardText: '银两 +50 · 名望 +5',
  },
  {
    id: 'ch4',
    order: 4,
    title: '一诺千金',
    sub: '侠之一字',
    desc: '你替不相干的人出了头，也应下了一桩承诺。江湖路远，一诺千金。',
    req: { chivalry: 28 },
    reqText: '侠义达到 28',
    rewards: { silver: 40, unlockItems: ['face_mask'] },
    rewardText: '银两 +40 · 获得「玄铁半面」',
  },
  {
    id: 'ch5',
    order: 5,
    title: '关山故人',
    sub: '裴照野',
    desc: '一封边关家书，牵出一位故人。裴照野在朔方关等你，说有些旧事，该让你知道了。',
    req: { dayMin: 8, martial: 40, fame: 30 },
    reqText: '第 8 日之后 · 武学 40 · 名望 30',
    rewards: { silver: 80, fame: 8, unlockItems: ['robe_armor'], unlockLocation: 'frontier' },
    rewardText: '银两 +80 · 名望 +8 · 获得「朔风玄甲」 · 解锁朔方关',
  },
  {
    id: 'ch6',
    order: 6,
    title: '浮生一卷',
    sub: '落笔无悔',
    desc: '十四日浮生写到末页。茶烟未散，灯火犹温，你的故事才刚刚开始。',
    req: { dayMin: 15 },
    reqText: '度过第十四日',
    rewards: {},
    rewardText: '十四日已过，落笔无悔',
  },
];

export const CHAPTER_MAP = Object.fromEntries(CHAPTERS.map((c) => [c.id, c]));

/* ------------------------------------------------------------------ */
/* 悬赏池（八则）                                                      */
/* ------------------------------------------------------------------ */

export const BOUNTIES = [
  {
    id: 'b_child',
    title: '寻回走失的孩童',
    giver: '卖花阿婆',
    seal: '童',
    place: 'street',
    placeName: '州桥街市',
    desc: '卖花阿婆的孙儿在桥头走散了，阿婆急得直抹眼泪。',
    req: {},
    reqText: '无门槛',
    energyCost: 12,
    rewardText: '银两 · 侠义 · 名望 · 心情',
    choices: [
      {
        label: '买串糖葫芦哄他',
        hint: '花几文钱，先把孩子哄住',
        deltas: { silver: 7, chivalry: 6, mood: 6, fame: 2 },
        text: '你买了一串糖葫芦，蹲下来哄那孩子。他咬着山楂，终于肯跟你说起阿婆的模样；你牵着他穿过人群，远远看见阿婆提着花篮寻来。阿婆硬塞给你几文谢礼，你收下时，孩子正冲你笑。',
      },
      {
        label: '背他沿街寻亲',
        hint: '费些脚力，陪他一条街一条街地找',
        deltas: { silver: 12, chivalry: 8, mood: 4, fame: 3 },
        text: '你把孩子背在背上，沿街一户户地问。走了大半个时辰，终于在桥西寻到阿婆的熟人，孩子扑进阿婆怀里。阿婆塞给你一把铜钱，你推辞不过，只收下了一半。',
      },
    ],
  },
  {
    id: 'b_escort',
    title: '护送茶商',
    giver: '徽州茶商',
    seal: '茶',
    place: 'street',
    placeName: '州桥街市',
    desc: '一位徽州茶商押着两车新茶进城，人生地不熟，想请你护送到茶行。',
    req: {},
    reqText: '无门槛',
    energyCost: 18,
    rewardText: '银两 · 名望 · 侠义',
    choices: [
      {
        label: '收下谢礼，就此别过',
        hint: '送到地头，拿钱走人',
        deltas: { silver: 48, fame: 2, chivalry: 1 },
        text: '你护着两车新茶穿过州桥，一路平安。茶商到了茶行，如约奉上谢礼，你掂了掂分量，拱手道别。',
      },
      {
        label: '护送到底，分文不取',
        hint: '好人做到底，不图酬劳',
        deltas: { silver: 15, fame: 4, chivalry: 6, mood: 4 },
        text: '你不但把人送到茶行，还帮着卸了货、清了账。茶商过意不去，硬塞给你一包茶钱；他说，汴京的茶，往后有你一份。',
      },
    ],
  },
  {
    id: 'b_widow',
    title: '修缮漏雨的屋顶',
    giver: '巷口张婶',
    seal: '屋',
    place: 'street',
    placeName: '州桥街市',
    desc: '巷口张婶家的屋顶漏了雨，孤儿寡母，实在挪不动瓦片。',
    req: {},
    reqText: '无门槛',
    energyCost: 16,
    rewardText: '银两 · 侠义 · 心情',
    choices: [
      {
        label: '挽起袖子亲自动手',
        hint: '上房揭瓦，把窟窿补严实',
        deltas: { silver: 10, chivalry: 7, fame: 2, mood: 4 },
        text: '你搬来梯子上了房，一片片把松动的瓦重新码好。张婶在底下递瓦，嘴里不住地念叨。等雨再落下来，屋里终于听不见滴答声了，她塞给你几枚铜钱，说什么也要你收下。',
      },
      {
        label: '陪张婶说说话，再帮她劈柴',
        hint: '修屋顶是力气活，陪伴也是',
        deltas: { silver: 14, chivalry: 4, fame: 1, mood: 8 },
        text: '你陪张婶说了会儿话，听她讲起早逝的丈夫和远行的儿子。临走时你帮她把柴劈好码齐，她硬塞给你一包点心和几枚铜钱。',
      },
    ],
  },
  {
    id: 'b_herb',
    title: '为药铺采药',
    giver: '回春堂掌柜',
    seal: '药',
    place: 'bamboo',
    placeName: '寒山竹林',
    desc: '回春堂缺一味治风寒的草药，掌柜托你进寒山采些回来。',
    req: {},
    reqText: '无门槛',
    energyCost: 14,
    rewardText: '银两 · 侠义 · 名望',
    choices: [
      {
        label: '照方采齐，早早送回',
        hint: '按药方采足便回',
        deltas: { silver: 28, chivalry: 3, mood: 2, fame: 1 },
        text: '你照着药方在溪边石缝里寻到那几味药，洗净捆好，赶在日落前送回回春堂。掌柜验过成色，痛快地结清了药钱。',
      },
      {
        label: '多采一株七叶莲',
        hint: '听说七叶莲金贵，多跑一趟',
        deltas: { silver: 42, chivalry: 4, mood: 2, fame: 2 },
        text: '你多翻了半座山坡，才在一处背阴崖下寻到那株七叶莲。回春堂掌柜眼睛一亮，不但结了药钱，还多添了几十文，说这株药能救急。',
      },
    ],
  },
  {
    id: 'b_poem',
    title: '替茶客寻一页旧诗',
    giver: '青衫老书生',
    seal: '诗',
    place: 'street',
    placeName: '州桥街市',
    desc: '一位青衫老书生念叨着半页残诗，说那诗的下阙，只在州桥旧书摊上见过。',
    req: { charm: 26 },
    reqText: '需风华 26',
    energyCost: 10,
    rewardText: '银两 · 名望 · 心情',
    choices: [
      {
        label: '以茶换诗，与老先生谈半日',
        hint: '不花钱，花些工夫',
        deltas: { silver: 20, fame: 4, chivalry: 1, mood: 6 },
        text: '你请老先生在茶肆坐下，沏了一盏云腴清茶，听他讲那半页旧诗的来历。说到兴起，他从袖中摸出诗笺，说这诗该给懂它的人。临走时，他留下几枚茶钱，比你说的多。',
      },
      {
        label: '重金买下残页，转赠茶客',
        hint: '花钱买省事，也买个体面',
        deltas: { silver: 36, fame: 3, chivalry: 1, mood: 2 },
        text: '你在旧书摊上寻到那半页残诗，咬牙买了下来，转手送给茶客。茶客如获至宝，连声道谢，回头又在茶肆里存了一笔茶钱。',
      },
    ],
  },
  {
    id: 'b_bandit',
    title: '清剿黑风寨',
    giver: '州桥捕头',
    seal: '寨',
    place: 'bamboo',
    placeName: '寒山竹林',
    desc: '黑风寨的匪人盘踞寒山，近日连劫了两支商队。州桥捕头请你搭把手。',
    req: { martial: 28 },
    reqText: '需武学 28',
    energyCost: 26,
    rewardText: '银两 · 名望 · 侠义 · 武学',
    choices: [
      {
        label: '正面破寨，以武服人',
        hint: '堂堂正正，打上山门',
        deltas: { silver: 55, fame: 6, chivalry: 6, martial: 3, mood: 2 },
        text: '你提剑上山，一路打到寨门前。匪首见你剑势沉静，知道遇上了硬手，终于扔下刀。捕头押走了一众匪人，把官府赏银分了你一份，围观的百姓拍手称快。',
      },
      {
        label: '夜里潜入，先救被掳的货郎',
        hint: '不惊动匪人，先把人救出来',
        deltas: { silver: 40, fame: 5, chivalry: 9, martial: 1, mood: 3 },
        text: '你趁着夜色摸进山寨，割断绳索，把被掳的货郎一个个带了出来。等到匪人察觉，寨门已被官差堵死。货郎们凑了些银两谢你，捕头说，这一仗你赢得漂亮。',
      },
    ],
  },
  {
    id: 'b_sword',
    title: '赴一场剑约',
    giver: '演武场教头',
    seal: '剑',
    place: 'training',
    placeName: '演武场',
    desc: '演武场教头递来一纸剑帖：有位北地剑客慕名而来，想与你切磋一场。',
    req: { martial: 35 },
    reqText: '需武学 35',
    energyCost: 22,
    rewardText: '银两 · 名望 · 武学 · 侠义',
    choices: [
      {
        label: '点到为止，留一分体面',
        hint: '胜而不骄，给对方留台阶',
        deltas: { silver: 20, fame: 8, martial: 4, chivalry: 3 },
        text: '你与北地剑客试了三十招，剑尖点到即止，始终留着三分余地。收剑时他长出一口气，抱拳说，汴京还有人懂剑。观战的茶客们散了，你的名字却在演武场传开了。',
      },
      {
        label: '全力出剑，以证剑心',
        hint: '不藏不掖，痛快一战',
        deltas: { silver: 10, fame: 6, martial: 7, chivalry: 1, mood: 4 },
        text: '你不再留手，一剑快过一剑，逼得对方连退三步。剑停时，两人都笑了。北地剑客留下一点彩头，说这一趟来得值，你也觉得自己剑上又亮了一分。',
      },
    ],
  },
  {
    id: 'b_yanyun',
    title: '送一封边关家书',
    giver: '朔方戍卒',
    seal: '书',
    place: 'frontier',
    placeName: '朔方关',
    desc: '关楼下一名戍卒拦住了你，托你把一封家书送回关内。信上写着，收信人叫裴照野。',
    req: { martial: 35, chivalry: 25 },
    reqText: '需武学 35 · 侠义 25',
    energyCost: 24,
    rewardText: '银两 · 名望 · 侠义 · 心情',
    requiresFrontier: true,
    choices: [
      {
        label: '亲手交予故人，听他讲边关旧事',
        hint: '多花些时候，听一段往事',
        deltas: { silver: 60, fame: 8, chivalry: 8, mood: 6 },
        text: '你循着信上的地址找到裴照野。他拆开信，沉默了很久，才同你讲起当年朔方关下的旧事。临别时他塞给你一囊银两，说有些话，总得有人记得。',
      },
      {
        label: '托驿使转交，继续赶路',
        hint: '把信交出去，不多停留',
        deltas: { silver: 80, fame: 5, chivalry: 4, mood: 2 },
        text: '你把家书托付给驿使，仔细叮嘱了几句。戍卒朝你深深一揖，又塞来一包盘缠。你转身继续赶路，风里隐约传来关楼的号角。',
      },
    ],
  },
];

export const BOUNTY_MAP = Object.fromEntries(BOUNTIES.map((b) => [b.id, b]));

const BOUNTY_STARTER_IDS = ['b_child', 'b_escort', 'b_widow'];
const BOUNTY_EASY_IDS = ['b_herb', 'b_poem'];
const BOUNTY_HARD_IDS = ['b_poem', 'b_bandit', 'b_sword', 'b_herb'];

function cloneBounty(template) {
  return { ...JSON.parse(JSON.stringify(template)), done: false };
}

/**
 * 每日悬赏生成（确定性）：starter / easy / hard 各一，朔方关解锁且第 9 日起追加 b_yanyun。
 * 返回深拷贝，每项带 done:false。
 */
export function getDailyBounties(day, frontierUnlocked = false) {
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const ids = [
    BOUNTY_STARTER_IDS[(d - 1) % BOUNTY_STARTER_IDS.length],
    BOUNTY_EASY_IDS[(d - 1) % BOUNTY_EASY_IDS.length],
    BOUNTY_HARD_IDS[(d - 1) % BOUNTY_HARD_IDS.length],
  ];
  if (frontierUnlocked && d >= 9) ids.push('b_yanyun');
  const seen = new Set();
  const result = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const template = BOUNTY_MAP[id];
    if (template) result.push(cloneBounty(template));
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* 结局（按 priority 从高到低）                                        */
/* ------------------------------------------------------------------ */

export const ENDINGS = [
  {
    id: 'ending_yanyun',
    title: '关山归客',
    sub: '风沙万里，故人长绝',
    text: '你终究还是去了朔方关。风沙里，裴照野把一壶浊酒递到你手上，说当年欠沈家的，今日该还了。关楼上的旗还在猎猎作响，你忽然觉得，自己不再是那个只守着一间茶肆的掌柜了。',
    conditionText: '侠义 ≥ 45 · 解锁朔方关',
    priority: 60,
    req: { chivalry: 45, frontier: true },
  },
  {
    id: 'ending_xia',
    title: '汴京侠影',
    sub: '一诺既出，快意平生',
    text: '十四日里，你管过许多不相干的闲事，也应下过几桩不值钱的承诺。直到某个黄昏，州桥边的百姓说起你的名字，语气里带着几分安心。茶肆的灯还亮着，而汴京的江湖，已经记住了你的影子。',
    conditionText: '侠义 ≥ 45',
    priority: 50,
    req: { chivalry: 45 },
  },
  {
    id: 'ending_fame',
    title: '名动京华',
    sub: '一纸风流，满城争说',
    text: '十四日不长，可你的名字已经顺着州桥的水，流进了半个汴京。茶楼酒肆里有人说起你，说那位掌柜衣冠风流、谈吐不凡。你听见了，只是笑着添了一盏茶——名声这东西，来得快，去得也快，唯有眼前这炉火是真的。',
    conditionText: '名望 ≥ 55',
    priority: 40,
    req: { fame: 55 },
  },
  {
    id: 'ending_tea',
    title: '听雨掌柜',
    sub: '一盏清茶，半生烟火',
    text: '听雨茶肆的旧匾，如今擦得能照见人影。炉上水正沸，檐下客未散，账本上的数目一日比一日好看。有人问你，这一生可有什么大志向？你想了想，说，把眼前这盏茶沏好，便很好了。',
    conditionText: '茶肆声望 ≥ 55',
    priority: 30,
    req: { teaFame: 55 },
  },
  {
    id: 'ending_sword',
    title: '一剑霜寒',
    sub: '十四日磨一剑',
    text: '十四日闻鸡起舞，剑锋上终于有了霜色。你站在演武场中央，风过处，落叶被剑气一分为二。教头说，你这样的剑，该去更远的地方看看。你收剑入鞘，心里却还记挂着州桥边那间茶肆。',
    conditionText: '武学 ≥ 55',
    priority: 20,
    req: { martial: 55 },
  },
  {
    id: 'ending_life',
    title: '浮生一梦',
    sub: '茶烟未散，日子还长',
    text: '十四日就这样过去了。没有惊天动地的名声，也没有荡气回肠的传奇，只有一盏一盏的茶，一日一日升起又落下的炊烟。你坐在檐下，看州桥上的行人来了又走，忽然觉得，这样也很好。',
    conditionText: '走完十四日浮生',
    priority: 0,
    req: {},
  },
];

export const ENDING_MAP = Object.fromEntries(ENDINGS.map((e) => [e.id, e]));
