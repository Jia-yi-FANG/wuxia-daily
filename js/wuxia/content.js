// 《武侠的日常》· 长卷内容数据（原创）
// 纯数据模块：不触碰 DOM / localStorage，不依赖外部库。
// 全部人物、势力、地名、称号均为原创；不含任何既有作品专有名词。

/* ------------------------------------------------------------------ */
/* 基础常量                                                            */
/* ------------------------------------------------------------------ */

export const GAME_TITLE_V2 = '武侠的日常';
export const GAME_SUBTITLE_V2 = 'WUXIA DAILY';
export const GAME_TAGLINE_V2 = '一念江湖 · 半生烟火';
export const SAVE_KEY_V2 = 'wuxia-daily-save-v2';

/** 身份服饰 key（与 js/wuxia/portraits.js 的 OUTFIT_KEYS 对齐，26 个）。 */
export const OUTFIT_KEYS = [
  'commoner', 'farmer', 'scholar', 'merchant', 'boatman', 'craftsman', 'beggar', 'prisoner',
  'official', 'eunuch', 'general', 'captain', 'guard', 'sect', 'disciple', 'sect_leader',
  'doctor', 'storyteller', 'assassin', 'northerner', 'noble', 'royal', 'emperor', 'empress',
  'taoist', 'performer',
];

export const GENDERS = [
  { id: 'female', name: '女' },
  { id: 'male', name: '男' },
];

export const GENDER_LABEL = { female: '女', male: '男' };

/** 长卷起始月份：长卷第一年 · 四月（monthIndex 0）。 */
export const LONG_START_MONTH = 4;
export const MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];
export const SEASONS = ['春', '春', '春', '夏', '夏', '夏', '秋', '秋', '秋', '冬', '冬', '冬'];

/* ------------------------------------------------------------------ */
/* 出身（10 种；旧三出身以新名融入池子）                                 */
/* ------------------------------------------------------------------ */

export const ORIGINS = [
  {
    id: 'origin_hanmen', name: '寒门', sub: '白手起家', baseOrigin: 'origin_scholar',
    desc: '家徒四壁，唯有一身傲骨。你从市井里走出来，知道一文钱能难倒英雄汉。',
    bonusText: '银两 120 · 武学 +2 · 侠义 +4（白手起家，无甚依仗）',
    stats: { silver: 120, fame: 6, mood: 72, martial: 14, chivalry: 12, teaFame: 10 },
    flags: {},
  },
  {
    id: 'origin_shuxiang', name: '书香门第', sub: '一纸地契，半卷旧书', baseOrigin: 'origin_scholar',
    desc: '祖上做过官，也出过几位教书先生。家道中落之后，留给你的是一屋子旧书和一纸地契。',
    bonusText: '银两 +30 · 名望 +8 · 心情 +8',
    stats: { silver: 150, fame: 14, mood: 78, martial: 12, chivalry: 8, teaFame: 10 },
    flags: {},
  },
  {
    id: 'origin_shijia', name: '世家旁支', sub: '旁支子弟，人脉即资本', baseOrigin: 'origin_scholar',
    desc: '你姓的是大姓，却只是旁支。族中长辈待你不薄，也待你不亲；这层若即若离的关系，够你走很远。',
    bonusText: '银两 +60 · 名望 +6 · 心情 +4',
    stats: { silver: 180, fame: 12, mood: 74, martial: 12, chivalry: 6, teaFame: 10 },
    flags: {},
  },
  {
    id: 'origin_junhu', name: '军户', sub: '生在营里，长在旗下', baseOrigin: 'origin_border',
    desc: '你自幼听着号角与操练声长大，识得刀，也识得人心。军户子弟的路，多半是替人守边。',
    bonusText: '武学 +10 · 侠义 +8 · 名望 +2',
    stats: { silver: 120, fame: 8, mood: 70, martial: 22, chivalry: 16, teaFame: 10 },
    flags: {},
  },
  {
    id: 'origin_shanggu', name: '商贾', sub: '算盘打得比谁都响', baseOrigin: 'origin_merchant',
    desc: '家中做的是小本买卖，你自小在柜台后面长大，见惯了迎来送往，也见惯了人情冷暖。',
    bonusText: '银两 +70 · 茶肆声望 +8 · 心情 +4',
    stats: { silver: 190, fame: 6, mood: 74, martial: 12, chivalry: 8, teaFame: 18 },
    flags: {},
  },
  {
    id: 'origin_jianghu', name: '江湖孤儿', sub: '吃百家饭长大', baseOrigin: 'origin_border',
    desc: '你不知道自己从哪里来，只记得第一个教你握剑的人，死在了一个下雨的夜里。',
    bonusText: '银两 -20 · 武学 +6 · 侠义 +6 · 名望 +2',
    stats: { silver: 100, fame: 8, mood: 70, martial: 18, chivalry: 14, teaFame: 10 },
    flags: {},
  },
  {
    id: 'origin_bianguan', name: '边关遗孤', sub: '风沙里长大的孩子', baseOrigin: 'origin_border',
    desc: '关城破的那一年，你被一个老兵从死人堆里抱了出来。你记得边关的风，也记得边关的血。',
    bonusText: '武学 +10 · 侠义 +8 · 名望 +2',
    stats: { silver: 120, fame: 8, mood: 70, martial: 22, chivalry: 16, teaFame: 10 },
    flags: {},
  },
  {
    id: 'origin_zuichen', name: '罪臣之后', sub: '门楣蒙尘，冷暖自知', baseOrigin: 'origin_scholar',
    desc: '你家中曾出过一位大员，后来卷入一桩旧案，满门流放。你活了下来，却不该再姓那个姓。',
    bonusText: '银两 -10 · 名望 +4 · 心情 -10（旧案压身，朝堂侧目）',
    stats: { silver: 110, fame: 10, mood: 60, martial: 12, chivalry: 10, teaFame: 10 },
    flags: { disgracedFamily: true },
  },
  {
    id: 'origin_chasi', name: '茶肆旧主之后', sub: '灶前炉后，自有章法', baseOrigin: 'origin_merchant',
    desc: '听雨茶肆原本就是你家的产业。父亲走后，旧匾蒙尘，你带着一纸地契回到州桥。',
    bonusText: '银两 +70 · 茶肆声望 +8 · 心情 +4',
    stats: { silver: 190, fame: 6, mood: 74, martial: 12, chivalry: 8, teaFame: 18 },
    flags: {},
  },
  {
    id: 'origin_zongshi', name: '宗室旁支', sub: '身负微末血脉', baseOrigin: 'origin_scholar',
    desc: '你的名字不在玉牒上，却流着和当今陛下一样的血。这件事，知道的人不超过三个。',
    bonusText: '银两 +40 · 名望 +6 · 心情 +4（暗中身负宗室血脉）',
    stats: { silver: 160, fame: 12, mood: 74, martial: 12, chivalry: 8, teaFame: 10 },
    flags: { royalBlood: true },
  },
];

export const ORIGIN_MAP = Object.fromEntries(ORIGINS.map((o) => [o.id, o]));

/* ------------------------------------------------------------------ */
/* 天赋（12）、心结/旧伤（8）、秘密（10）                                */
/* ------------------------------------------------------------------ */

export const TALENTS = [
  {
    id: 'talent_sword', name: '剑心通明', kind: 'talent',
    desc: '剑心通明：武学 +4。练剑时一点就透，是天生吃这碗饭的。',
    effects: { martial: 4 }, flags: {},
  },
  {
    id: 'talent_memory', name: '过目不忘', kind: 'talent',
    desc: '过目不忘：名望 +2、影响力 +2、领导力 +2。看过的书与见过的人，都不会忘。',
    effects: { fame: 2, influence: 2, leadership: 2 }, flags: {},
  },
  {
    id: 'talent_grace', name: '八面玲珑', kind: 'talent',
    desc: '八面玲珑：影响力 +4、领导力 +2。见人说人话，见鬼说鬼话，场面从不冷。',
    effects: { influence: 4, leadership: 2 }, flags: {},
  },
  {
    id: 'talent_luck', name: '福缘深厚', kind: 'talent',
    desc: '福缘深厚：银两 +30、心情 +4。遇事总比别人多三分运气。',
    effects: { silver: 30, mood: 4 }, flags: {},
  },
  {
    id: 'talent_beauty', name: '天生丽质', kind: 'talent',
    desc: '天生丽质：心情 +4、影响力 +2；与人相处更易得好感（好感获取 +2）。',
    effects: { mood: 4, influence: 2 }, flags: { romanceBonus: 2 },
  },
  {
    id: 'talent_heal', name: '悬壶济世', kind: 'talent',
    desc: '悬壶济世：健康 +10、侠义 +2。你懂些医理，也见不得人受苦。',
    effects: { health: 10, chivalry: 2 }, flags: {},
  },
  {
    id: 'talent_iron', name: '铜皮铁骨', kind: 'talent',
    desc: '铜皮铁骨：健康 +15、武学 +2。皮糙肉厚，挨上几刀也还站得住。',
    effects: { health: 15, martial: 2 }, flags: {},
  },
  {
    id: 'talent_keen', name: '心细如发', kind: 'talent',
    desc: '心细如发：名望 +2、领导力 +2、影响力 +1。旁人漏掉的细节，你都看在眼里。',
    effects: { fame: 2, leadership: 2, influence: 1 }, flags: {},
  },
  {
    id: 'talent_light', name: '轻身如燕', kind: 'talent',
    desc: '轻身如燕：武学 +3、健康 +5。翻墙越脊如履平地，跑路也比别人快。',
    effects: { martial: 3, health: 5 }, flags: {},
  },
  {
    id: 'talent_voice', name: '铁口直断', kind: 'talent',
    desc: '铁口直断：名望 +4、领导力 +2。你说话自带三分分量，由不得人不听。',
    effects: { fame: 4, leadership: 2 }, flags: {},
  },
  {
    id: 'talent_coin', name: '精打细算', kind: 'talent',
    desc: '精打细算：银两 +60。一文钱掰成两半花，账本上从不出错。',
    effects: { silver: 60 }, flags: {},
  },
  {
    id: 'talent_bold', name: '胆气过人', kind: 'talent',
    desc: '胆气过人：侠义 +5、武学 +2、心情 +2。刀架在脖子上，你先想的还是该不该退。',
    effects: { chivalry: 5, martial: 2, mood: 2 }, flags: {},
  },
];

export const FLAWS = [
  {
    id: 'flaw_oldwound', name: '旧伤', kind: 'flaw',
    desc: '旧伤：健康 -15。阴雨天里，旧伤会先替你记起那些事。',
    effects: { health: -15 }, flags: {},
  },
  {
    id: 'flaw_weak', name: '体弱', kind: 'flaw',
    desc: '体弱：健康 -10、武学 -2。你自幼身子骨单薄，练一刻钟剑要喘三口气。',
    effects: { health: -10, martial: -2 }, flags: {},
  },
  {
    id: 'flaw_soft', name: '心软', kind: 'flaw',
    desc: '心软：侠义 +4、领导力 -3。见不得人受苦，也狠不下心立威。',
    effects: { chivalry: 4, leadership: -3 }, flags: {},
  },
  {
    id: 'flaw_proud', name: '孤傲', kind: 'flaw',
    desc: '孤傲：名望 +3、领导力 -2；好感获取 -1。你懒得解释，也懒得讨好谁。',
    effects: { fame: 3, leadership: -2 }, flags: { romanceBonus: -1 },
  },
  {
    id: 'flaw_suspicious', name: '多疑', kind: 'flaw',
    desc: '多疑：影响力 -2、领导力 +1。你总先看见别人没安好心的那一面。',
    effects: { influence: -2, leadership: 1 }, flags: { suspicious: true },
  },
  {
    id: 'flaw_love', name: '情劫', kind: 'flaw',
    desc: '情劫：心情 -6；好感获取 +1。你这一生，多半要栽在一个情字上。',
    effects: { mood: -6 }, flags: { romanceBonus: 1 },
  },
  {
    id: 'flaw_blood', name: '血仇', kind: 'flaw',
    desc: '血仇：武学 +3、侠义 +2、心情 -6。有些债，你从记事起就记着。',
    effects: { martial: 3, chivalry: 2, mood: -6 }, flags: { bloodFeud: true },
  },
  {
    id: 'flaw_hidden', name: '身世之谜', kind: 'flaw',
    desc: '身世之谜：影响力 +2。你总觉得，有人比你更清楚你从哪里来。',
    effects: { influence: 2 }, flags: { hiddenOrigin: true },
  },
];

export const SECRETS = [
  { id: 'secret_royal', name: '宗室遗脉', desc: '你身上流着大胤宗室的血。这件事一旦被人翻出来，要么是催命符，要么是登云梯。', effects: { influence: 3 }, flags: { royalBlood: true } },
  { id: 'secret_oldcase', name: '旧案遗孤', desc: '你家中旧案未雪，卷宗还压在刑部某处，封皮上的墨迹已经褪了色。', effects: {}, flags: { oldCase: true } },
  { id: 'secret_letter', name: '师门遗物', desc: '师父临终留下半枚玉牌，说另一半在京城，见牌如见人。', effects: {}, flags: { halfJade: true } },
  { id: 'secret_debt', name: '旧债未清', desc: '你欠过一个人一条命。听说那位债主如今就在汴京，日子过得还不坏。', effects: {}, flags: { lifeDebt: true } },
  { id: 'secret_spy', name: '细作旧识', desc: '你曾在边关做过几年细作，见过不该见的交易，也认得几个不该认得的人。', effects: { influence: 2 }, flags: { exSpy: true } },
  { id: 'secret_manual', name: '残缺秘籍', desc: '你贴身藏着半部残缺剑谱，练到第七页便再也参不透，后面几页像是被人故意撕去的。', effects: { martial: 2 }, flags: { brokenManual: true } },
  { id: 'secret_poison', name: '药人之体', desc: '你幼时被人喂过一味奇药，百毒不侵，却也埋下了一桩说不清的隐疾。', effects: { health: 5 }, flags: { medicineBody: true } },
  { id: 'secret_orphan', name: '失散亲人', desc: '你有个失散多年的亲人，据说就在汴京讨生活。你认得他/她左腕上的一点朱砂痣。', effects: {}, flags: { lostKin: true } },
  { id: 'secret_name', name: '假名旧事', desc: '你如今的名字不是真名。旧名沾着一桩命案，死者的家人还在找你。', effects: {}, flags: { fakeName: true } },
  { id: 'secret_map', name: '边关舆图', desc: '你背着一幅边关旧舆图，上面标着几处不存在的烽燧，和一条不该存在的路。', effects: {}, flags: { borderMap: true } },
];

export const TALENT_MAP = Object.fromEntries(TALENTS.map((t) => [t.id, t]));
export const FLAW_MAP = Object.fromEntries(FLAWS.map((f) => [f.id, f]));
export const SECRET_MAP = Object.fromEntries(SECRETS.map((s) => [s.id, s]));

export const DEFAULT_NAMES = [
  '沈听澜', '谢知微', '苏晚照', '陆沉舟', '柳惊春', '温如玉', '叶知秋', '程雪衣',
  '江晚舟', '白景行', '宋青禾', '顾长风', '林疏影', '周景行', '秦望舒', '许清欢',
];

/* ------------------------------------------------------------------ */
/* 姓名池                                                              */
/* ------------------------------------------------------------------ */

/** 生成居民用姓氏（避开任何既有作品专有姓氏组合）。 */
export const SURNAMES = [
  '沈', '裴', '顾', '苏', '柳', '萧', '陆', '宋', '温', '叶', '白', '楚', '高', '严', '云', '霍', '江',
  '陈', '林', '周', '吴', '徐', '孙', '胡', '朱', '何', '郭', '马', '罗', '梁', '唐', '许', '韩', '冯',
  '邓', '曹', '彭', '曾', '田', '董', '袁', '潘', '于', '蒋', '蔡', '余', '杜', '魏', '程', '吕', '丁',
  '任', '姚', '傅', '钟', '姜', '范', '方', '石', '谭', '廖', '邹', '熊', '金', '郝', '孔', '邵', '毛', '秦',
];

export const MALE_GIVEN = [
  '承安', '景行', '明远', '子衿', '清和', '修然', '知白', '云起', '无尘', '临川', '望舒', '星回',
  '既明', '辰逸', '书白', '南星', '砚清', '归远', '既白', '屿川', '松年', '鹤年', '竹青', '云舟',
  '知节', '明澈', '晏清', '时安', '言蹊', '怀安', '景明', '溯', '淮', '泽', '渊', '澈', '珩', '琛',
  '晏', '彻', '朗', '旭', '霖', '霄', '恒', '谦', '牧', '野', '青', '和', '颂', '安', '平', '舟',
];

export const FEMALE_GIVEN = [
  '疏影', '清妍', '昭华', '静姝', '婉如', '若溪', '听雪', '绾绾', '青黛', '素问', '半夏', '南枝',
  '朝颜', '星晚', '锦书', '云岫', '漱玉', '采薇', '含章', '令姜', '妙仪', '宜静', '长宁', '念慈',
  '知意', '晚晴', '疏桐', '语冰', '清欢', '阿沅', '小满', '若水', '拂衣', '轻眉', '云舒', '月见',
  '芷兰', '秋泓', '春笺', '夏荷', '冬晴', '雁回', '初晴', '书瑶', '瑶光', '青梧', '紫苏', '白露',
];

/* ------------------------------------------------------------------ */
/* 初始关系池（1–2 位旧识/旧怨；来自核心人物）                           */
/* ------------------------------------------------------------------ */

export const INITIAL_RELATION_POOL = [
  { id: 'core_pei_zhaoye', relation: '故人', affection: 36 },
  { id: 'core_gu_qinglan', relation: '旧识', affection: 28 },
  { id: 'core_su_wantang', relation: '恩人', affection: 38 },
  { id: 'core_liu_jinghong', relation: '旧识', affection: 32 },
  { id: 'core_xiao_yunqi', relation: '旧识', affection: 26 },
  { id: 'core_song_zhiwei', relation: '旧识', affection: 28 },
  { id: 'core_ye_hongxiao', relation: '旧识', affection: 30 },
  { id: 'core_shen_yanzhou', relation: '旧怨', affection: 12 },
  { id: 'core_lu_chenbi', relation: '旧识', affection: 26 },
  { id: 'core_yun_hengwu', relation: '旧识', affection: 26 },
  { id: 'core_huo_qingfeng', relation: '恩人', affection: 34 },
  { id: 'core_tuoba_yue', relation: '旧识', affection: 26 },
  { id: 'core_bai_hemian', relation: '旧怨', affection: 10 },
];

/* ------------------------------------------------------------------ */
/* 势力（9 个）                                                        */
/* ------------------------------------------------------------------ */

export const FACTIONS = [
  {
    id: 'faction_chaotang', name: '朝堂', type: 'court', seal: '朝', typeName: '朝堂',
    desc: '大胤朝堂，天子脚下。入朝为官，或为权臣，或为帝师；一步踏错，便是万丈深渊。',
    leaderId: 'core_jinghe', rulerTitle: '朝堂权臣', memberTitle: '主事',
    joinReq: { fame: 14 }, seekReq: { influence: 44, leadership: 38, fame: 38 },
    ladder: ['主事', '郎中', '侍郎', '尚书', '权臣'],
  },
  {
    id: 'faction_hanshan', name: '寒山剑派', type: 'sect', seal: '寒', typeName: '门派',
    desc: '寒山深处，剑影如霜。门派不大，规矩却重；大师姐顾青岚与一干长老，正为掌门之位暗流涌动。',
    leaderId: 'core_gu_changgeng', rulerTitle: '掌门', memberTitle: '门人',
    joinReq: { martial: 16 }, seekReq: { influence: 40, leadership: 34, martial: 38 },
    ladder: ['门人', '执事', '堂主', '长老', '掌门'],
  },
  {
    id: 'faction_caobang', name: '漕帮', type: 'gang', seal: '漕', typeName: '帮派',
    desc: '漕运码头，三教九流。帮众遍布汴河两岸，明面上运粮，暗地里运的东西就说不清了。',
    leaderId: 'core_lu_hongsheng', rulerTitle: '帮主', memberTitle: '帮众',
    joinReq: { silver: 70 }, seekReq: { influence: 40, leadership: 34, silver: 260 },
    ladder: ['帮众', '小头目', '堂主', '护法', '帮主'],
  },
  {
    id: 'faction_shuofang', name: '朔方军', type: 'army', seal: '朔', typeName: '军镇',
    desc: '朔方关外，风沙万里。朔方军世代守边，甲胄上凝着霜色，也凝着说不清的旧账。',
    leaderId: 'core_pei_zhenshan', rulerTitle: '军帅', memberTitle: '士卒',
    joinReq: { martial: 18, chivalry: 12 }, seekReq: { influence: 42, leadership: 36, martial: 42 },
    ladder: ['士卒', '队正', '校尉', '偏将', '军帅'],
  },
  {
    id: 'faction_wulinmeng', name: '武林盟', type: 'alliance', seal: '盟', typeName: '武林盟',
    desc: '江湖各派松散的联盟，盟主楚问天豪气干云，只是盟中长老各有心思，一纸旧盟约压了多年。',
    leaderId: 'core_chu_wentian', rulerTitle: '盟主', memberTitle: '盟下门人',
    joinReq: { fame: 12, chivalry: 14 }, seekReq: { influence: 44, leadership: 36, fame: 35 },
    ladder: ['盟下门人', '执事', '长老', '副盟主', '盟主'],
  },
  {
    id: 'faction_yaowang', name: '药王谷', type: 'sect', seal: '药', typeName: '医谷',
    desc: '药王谷悬壶济世，也握着一味能救必死之人、能让活人忘事的禁方。谷主苏问岐深居简出。',
    leaderId: 'core_su_wenqi', rulerTitle: '谷主', memberTitle: '药童',
    joinReq: { chivalry: 14 }, seekReq: { influence: 38, leadership: 32, chivalry: 35 },
    ladder: ['药童', '医士', '医师', '长老', '谷主'],
  },
  {
    id: 'faction_shanghui', name: '汴京商会', type: 'chamber', seal: '商', typeName: '商会',
    desc: '汴京大小商号的联合，宋氏家主宋怀瑾执掌会首。银钱流通之处，消息也流通。',
    leaderId: 'core_song_huaijin', rulerTitle: '会长', memberTitle: '会众',
    joinReq: { silver: 100 }, seekReq: { influence: 40, leadership: 34, silver: 350 },
    ladder: ['会众', '管事', '掌柜', '会董', '会长'],
  },
  {
    id: 'faction_jinyi', name: '金吾卫', type: 'guard', seal: '卫', typeName: '禁卫',
    desc: '金吾卫掌京城巡防与宫门宿卫，统领萧烈治下极严，女捕头萧云绮便是他手下最得力的一个。',
    leaderId: 'core_xiao_lie', rulerTitle: '统领', memberTitle: '捕快',
    joinReq: { martial: 16, chivalry: 12 }, seekReq: { influence: 40, leadership: 34, chivalry: 32 },
    ladder: ['捕快', '捕头', '校尉', '副统领', '统领'],
  },
  {
    id: 'faction_beijing', name: '北境使团', type: 'foreign', seal: '北', typeName: '使团',
    desc: '北境部族留在汴京的使团，质子拓跋月与首领拓跋朔寄居于此。草原的风，吹不进这座城。',
    leaderId: 'core_tuoba_shuo', rulerTitle: '首领', memberTitle: '随从',
    joinReq: { chivalry: 10 }, seekReq: { influence: 38, leadership: 32, martial: 32 },
    ladder: ['随从', '使者', '特使', '副首领', '首领'],
  },
];

export const FACTION_MAP = Object.fromEntries(FACTIONS.map((f) => [f.id, f]));

/* ------------------------------------------------------------------ */
/* 28 位核心人物                                                        */
/* ------------------------------------------------------------------ */

/** 核心人物：isCore=true；relations 中未写出的数组由引擎补空；appearance.look 供 portraits 匹配。 */
export const CORE_NPCS = [
  {
    id: 'core_pei_zhaoye', name: '裴照野', gender: 'male', age: 26, birthMonth: 9,
    origin: '边关', classTier: 5, factionId: 'faction_shuofang', job: '朔方军少将',
    rankTitle: '少将', identity: '朔方军少将', outfitKey: 'general',
    might: 82, wit: 62, charm: 76, health: 84, influence: 55, wealth: 40,
    traits: ['冷面', '守诺', '旧伤在身', '外冷内热'],
    bio: '朔方军少将，边关故人。十六岁上阵，二十岁守关，一身的伤都是替别人挡的。对朝堂戒心极重，对你却总多留一分余地。',
    secret: { id: 'secret_pei_wound', name: '旧伤来历', desc: '那年朔方关外的一箭，本不该由他挡下；中箭的原本该是另一位故人。' },
    appearance: { seed: 1001, skin: 'warm', hair: 'black', hairStyle: 'pony', eye: 'dark', face: 'sharp', accent: 'scar', look: 'pei_zhaoye' },
    relations: { guardianIds: ['core_pei_zhenshan'], friendIds: ['core_xiao_lie'] },
    flags: { returnedToCapital: true, oldWound: true, core12: true },
    initialRelationWeight: 3,
  },
  {
    id: 'core_gu_qinglan', name: '顾青岚', gender: 'female', age: 24, birthMonth: 2,
    origin: '江湖', classTier: 4, factionId: 'faction_hanshan', job: '寒山剑派大师姐',
    rankTitle: '大师姐', identity: '寒山剑派大师姐', outfitKey: 'disciple',
    might: 78, wit: 66, charm: 84, health: 88, influence: 48, wealth: 30,
    traits: ['清冷', '剑痴', '责任感重', '外冷内热'],
    bio: '寒山剑派大师姐，一把霜色长剑从不离身。师父与长老都属意她接掌门，她心里却只想把剑练到极处。',
    secret: { id: 'secret_gu_succession', name: '掌门之约', desc: '师父与长老已定下，要她今年接掌寒山剑派；她应了，却始终没点头。' },
    appearance: { seed: 1002, skin: 'fair', hair: 'black', hairStyle: 'bun', eye: 'grey', face: 'oval', accent: 'none', look: 'gu_qinglan' },
    relations: { masterIds: ['core_gu_changgeng'], friendIds: ['core_ye_hongxiao'] },
    flags: { seclusion: true, forcedSuccession: true, core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_shen_yanzhou', name: '沈砚舟', gender: 'male', age: 28, birthMonth: 11,
    origin: '世家', classTier: 5, factionId: 'faction_chaotang', job: '御史台侍御史',
    rankTitle: '侍御史', identity: '御史台侍御史', outfitKey: 'official',
    might: 40, wit: 90, charm: 80, health: 76, influence: 58, wealth: 70,
    traits: ['腹黑', '善谋', '嘴毒', '重责'],
    bio: '沈氏嫡子，御史台侍御史。生得一副好皮相，说得一口好文章，心却比谁都冷。政治联姻是他的筹码，也是他的枷锁。',
    secret: { id: 'secret_shen_memorial', name: '一纸密奏', desc: '他袖中那封未上的密奏，参的正是自己的岳家。' },
    appearance: { seed: 1003, skin: 'fair', hair: 'black', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'shen_yanzhou' },
    relations: { parentIds: ['core_shen_chongli'], siblingIds: ['core_shen_lingyi'] },
    flags: { weddingTalk: 'song', core12: true },
  },
  {
    id: 'core_su_wantang', name: '苏晚棠', gender: 'female', age: 22, birthMonth: 4,
    origin: '江湖', classTier: 3, factionId: 'faction_yaowang', job: '回春堂医女',
    rankTitle: '医女', identity: '回春堂医女 · 药王谷传人', outfitKey: 'doctor',
    might: 30, wit: 82, charm: 86, health: 78, influence: 35, wealth: 45,
    traits: ['温柔', '毒舌', '医毒双绝', '嘴硬心软'],
    bio: '回春堂医女，药王谷传人。看病时温声细语，损起人来也能让人哑口无言。医馆后门夜里总有人求她救不该救的人。',
    secret: { id: 'secret_su_nightcase', name: '夜半医案', desc: '药方上写的却是朝中某位大人的名字；她救的人，本不该活着走出那扇门。' },
    appearance: { seed: 1004, skin: 'fair', hair: 'brown', hairStyle: 'loose', eye: 'amber', face: 'oval', accent: 'none', look: 'su_wantang' },
    relations: { masterIds: ['core_su_wenqi'] },
    flags: { core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_liu_jinghong', name: '柳惊鸿', gender: 'male', age: 23, birthMonth: 6,
    origin: '市井', classTier: 3, factionId: null, job: '州桥说书人',
    rankTitle: '说书先生', identity: '州桥说书人', outfitKey: 'storyteller',
    might: 45, wit: 76, charm: 82, health: 90, influence: 22, wealth: 5,
    traits: ['嘴甜', '爱看热闹', '消息灵通', '欠债不还'],
    bio: '州桥说书人，轻功浪子。一把折扇，一块醒木，能把半部江湖说得活灵活现。欠了一屁股债，却总能逗你笑。',
    secret: { id: 'secret_liu_draft', name: '说书人的底稿', desc: '他随口编的段子，十有八九是从真事里听来的，包括你自己的。' },
    appearance: { seed: 1005, skin: 'warm', hair: 'black', hairStyle: 'pony', eye: 'amber', face: 'oval', accent: 'none', look: 'liu_jinghong' },
    relations: { friendIds: ['core_yun_hengwu'] },
    flags: { debt: true, knowsGossip: true, core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_xiao_yunqi', name: '萧云绮', gender: 'female', age: 27, birthMonth: 8,
    origin: '军户', classTier: 4, factionId: 'faction_jinyi', job: '金吾卫女捕头',
    rankTitle: '捕头', identity: '金吾卫女捕头', outfitKey: 'captain',
    might: 72, wit: 68, charm: 80, health: 90, influence: 42, wealth: 35,
    traits: ['英气', '较真', '酒量好', '与江湖人不对付'],
    bio: '金吾卫女捕头，萧烈手下最得力的一个。办起案来六亲不认，喝起酒来千杯不醉。偏偏总在案发现场遇见你。',
    secret: { id: 'secret_xiao_case', name: '旧案卷宗', desc: '她手里压着一桩三年前的案子，卷宗上的名字，与你的旧识有关。' },
    appearance: { seed: 1006, skin: 'warm', hair: 'black', hairStyle: 'pony', eye: 'dark', face: 'sharp', accent: 'none', look: 'xiao_yunqi' },
    relations: { superiorIds: ['core_xiao_lie'] },
    flags: { oldCase: true, core12: true },
  },
  {
    id: 'core_lu_chenbi', name: '陆沉璧', gender: 'male', age: 32, birthMonth: 12,
    origin: '商贾', classTier: 5, factionId: 'faction_caobang', job: '漕帮少帮主',
    rankTitle: '少帮主', identity: '漕帮少帮主 · 商会理事', outfitKey: 'merchant',
    might: 58, wit: 84, charm: 82, health: 86, influence: 52, wealth: 88,
    traits: ['八面玲珑', '重利护短', '心事深藏'],
    bio: '漕帮少帮主，兼着商会理事。笑起来如沐春风，算起账来分毫不让。婚姻是筹码，真心藏得很深。',
    secret: { id: 'secret_lu_ledger', name: '私盐账本', desc: '漕帮那批见不得光的私盐，账本上记着半个朝堂的名字。' },
    appearance: { seed: 1007, skin: 'fair', hair: 'black', hairStyle: 'topknot', eye: 'amber', face: 'oval', accent: 'none', look: 'lu_chenbi' },
    relations: { parentIds: ['core_lu_hongsheng'] },
    flags: { saltTrade: true, core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_song_zhiwei', name: '宋知微', gender: 'female', age: 19, birthMonth: 3,
    origin: '世家', classTier: 5, factionId: 'faction_shanghui', job: '宋氏贵女',
    rankTitle: '宋氏贵女', identity: '宋氏贵女 · 诗会才女', outfitKey: 'noble',
    might: 25, wit: 80, charm: 88, health: 82, influence: 40, wealth: 85,
    traits: ['傲娇', '聪慧', '向往江湖', '不愿认命'],
    bio: '宋氏贵女，汴京诗会上数一数二的才女。家里替她相看了沈家那位御史，她偏要自己选。',
    secret: { id: 'secret_song_poem', name: '未寄出的诗', desc: '那首诗里藏着一个名字，不是家里为她选的那位。' },
    appearance: { seed: 1008, skin: 'fair', hair: 'black', hairStyle: 'twin', eye: 'amber', face: 'oval', accent: 'mark', look: 'song_zhiwei' },
    relations: { parentIds: ['core_song_huaijin'] },
    flags: { weddingTalk: 'shen', unwillingMarriage: true, core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_tuoba_yue', name: '拓跋月', gender: 'female', age: 24, birthMonth: 10,
    origin: '边关', classTier: 4, factionId: 'faction_beijing', job: '北境质子',
    rankTitle: '质子', identity: '北境部族质子', outfitKey: 'northerner',
    might: 74, wit: 58, charm: 84, health: 92, influence: 30, wealth: 25,
    traits: ['野性', '直率', '想家', '一眼看穿虚伪'],
    bio: '北境部族质子，骑射功夫在汴京找不到对手。不谙中原礼数，却总是一眼就能看穿谁在说假话。',
    secret: { id: 'secret_tuoba_pact', name: '草原的约定', desc: '她来中原为质，是为了换回被扣在边境的族人；归期写在兄长没说完的话里。' },
    appearance: { seed: 1009, skin: 'tan', hair: 'brown', hairStyle: 'braid', eye: 'amber', face: 'sharp', accent: 'earring', look: 'tuoba_yue' },
    relations: { siblingIds: ['core_tuoba_shuo'] },
    flags: { hostage: true, core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_bai_hemian', name: '白鹤眠', gender: 'male', age: 30, birthMonth: 1,
    origin: '江湖', classTier: 3, factionId: null, job: '江湖情报贩子',
    rankTitle: '情报贩子', identity: '江湖情报贩子 · 刺客', outfitKey: 'assassin',
    might: 80, wit: 88, charm: 78, health: 80, influence: 46, wealth: 60,
    traits: ['危险', '白切黑', '爱看戏', '手里半城把柄'],
    bio: '江湖情报贩子，也接些见不得光的活计。生得一副清隽模样，笑起来温温和和，袖里却拢着半座城的把柄。',
    secret: { id: 'secret_bai_roster', name: '名册', desc: '他袖中的小册子记着半个汴京的把柄，第一页却没有名字。' },
    appearance: { seed: 1010, skin: 'pale', hair: 'ink', hairStyle: 'loose', eye: 'grey', face: 'long', accent: 'none', look: 'bai_hemian' },
    relations: { enemyIds: [] },
    flags: { assassin: true, knowsGossip: true, core12: true },
    initialRelationWeight: 2,
  },
  {
    id: 'core_wen_ruhui', name: '温如晦', gender: 'male', age: 36, birthMonth: 7,
    origin: '书香', classTier: 5, factionId: 'faction_chaotang', job: '致仕太傅',
    rankTitle: '致仕太傅', identity: '致仕太傅 · 旧党谋士', outfitKey: 'scholar',
    might: 20, wit: 92, charm: 70, health: 58, influence: 64, wealth: 65,
    traits: ['病弱', '深沉', '深不可测', '旧党之首'],
    bio: '致仕太傅，旧党谋士。看似闲云野鹤，朝堂上却仍有人听他的。咳嗽声一起，半个朝堂都要静一静。',
    secret: { id: 'secret_wen_edict', name: '先帝旧诏', desc: '先帝临终前的一道旧诏还在他手里，足以让如今的朝堂换一副面孔。' },
    appearance: { seed: 1011, skin: 'pale', hair: 'grey', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'wen_ruhui' },
    relations: { friendIds: ['core_shen_chongli'] },
    flags: { oldParty: true, sickly: true, core12: true },
  },
  {
    id: 'core_ye_hongxiao', name: '叶红绡', gender: 'female', age: 20, birthMonth: 5,
    origin: '江湖', classTier: 3, factionId: 'faction_hanshan', job: '寒山剑派小师妹',
    rankTitle: '小师妹', identity: '寒山剑派小师妹', outfitKey: 'disciple',
    might: 70, wit: 58, charm: 86, health: 92, influence: 24, wealth: 20,
    traits: ['爱笑爱闹', '剑法奇才', '黏师姐', '不记仇'],
    bio: '寒山剑派小师妹，顾青岚的跟屁虫。剑法天赋高得离谱，练剑时却总惦记着山下的糖炒栗子。',
    secret: { id: 'secret_ye_tassel', name: '师姐的剑穗', desc: '她偷偷留着师姐第一次练剑时断掉的剑穗，谁也没告诉。' },
    appearance: { seed: 1012, skin: 'fair', hair: 'black', hairStyle: 'twin', eye: 'amber', face: 'round', accent: 'none', look: 'ye_hongxiao' },
    relations: { masterIds: ['core_gu_changgeng'], friendIds: ['core_gu_qinglan'] },
    flags: { core12: true },
    initialRelationWeight: 2,
  },
  // ---- 16 位势力 / 朝堂 / 江湖要人 ----
  {
    id: 'core_jinghe', name: '萧承稷', gender: 'male', age: 42, birthMonth: 1,
    origin: '宗室', classTier: 5, factionId: 'faction_chaotang', job: '大胤皇帝',
    rankTitle: '皇帝', identity: '大胤景和帝', outfitKey: 'emperor',
    might: 48, wit: 78, charm: 72, health: 70, influence: 95, wealth: 100,
    traits: ['多疑', '中庸', '帝王心术', '心思难测'],
    bio: '大胤景和帝，年号景和。登基十余年，朝堂看似太平，储位却空悬至今。谁也不知道他在等什么。',
    secret: { id: 'secret_jinghe_heir', name: '立储之疑', desc: '储位空悬多年，他谁也没立，连自己都说不清在等什么。' },
    appearance: { seed: 1013, skin: 'warm', hair: 'black', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'jinghe' },
    relations: { siblingIds: ['core_xiao_mingtang'], spouseIds: ['core_shen_lingyi'] },
    flags: { emperor: true },
  },
  {
    id: 'core_shen_lingyi', name: '沈令仪', gender: 'female', age: 38, birthMonth: 6,
    origin: '世家', classTier: 5, factionId: 'faction_chaotang', job: '皇后',
    rankTitle: '皇后', identity: '大胤皇后', outfitKey: 'empress',
    might: 24, wit: 80, charm: 82, health: 74, influence: 68, wealth: 90,
    traits: ['端庄', '擅长权衡', '护族', '笑里藏针'],
    bio: '中宫皇后，沈氏之女。六宫事务打理得滴水不漏，朝堂上沈家的每一步，也都有她的影子。',
    secret: { id: 'secret_lingyi_letter', name: '中宫密信', desc: '她与母家的密信里，写的不是家书，而是一张朝堂名单。' },
    appearance: { seed: 1014, skin: 'fair', hair: 'black', hairStyle: 'bun', eye: 'dark', face: 'oval', accent: 'mark', look: 'shen_lingyi' },
    relations: { siblingIds: ['core_shen_yanzhou'], parentIds: ['core_shen_chongli'], spouseIds: ['core_jinghe'] },
    flags: { empress: true },
  },
  {
    id: 'core_xiao_mingtang', name: '萧明棠', gender: 'female', age: 40, birthMonth: 9,
    origin: '宗室', classTier: 5, factionId: 'faction_chaotang', job: '宗室长公主',
    rankTitle: '长公主', identity: '宗室长公主', outfitKey: 'royal',
    might: 44, wit: 84, charm: 78, health: 76, influence: 70, wealth: 80,
    traits: ['果决', '护短', '野心深藏', '不喜受人摆布'],
    bio: '宗室长公主，景和帝之妹。先帝在时曾许她参政，如今她掌着宗室名册，朝中一半的宗亲都要看她脸色。',
    secret: { id: 'secret_mingtang_roster', name: '宗室名册', desc: '她手里那份宗室名册上，有几个名字被朱笔圈了又圈。' },
    appearance: { seed: 1015, skin: 'fair', hair: 'black', hairStyle: 'bun', eye: 'dark', face: 'oval', accent: 'earring', look: 'xiao_mingtang' },
    relations: { siblingIds: ['core_jinghe'] },
    flags: { royal: true },
  },
  {
    id: 'core_shen_chongli', name: '沈崇礼', gender: 'male', age: 56, birthMonth: 2,
    origin: '世家', classTier: 5, factionId: 'faction_chaotang', job: '首辅',
    rankTitle: '首辅', identity: '当朝首辅 · 沈氏家主', outfitKey: 'official',
    might: 30, wit: 90, charm: 62, health: 66, influence: 85, wealth: 92,
    traits: ['老谋深算', '重门第', '护短', '不动声色'],
    bio: '当朝首辅，沈氏家主。为官三十载，门生故吏遍布朝野。他说话总是慢条斯理，可每一句都落在要紧处。',
    secret: { id: 'secret_shen_oldledger', name: '沈氏旧账', desc: '沈家三十年前发家的那笔旧账，被记在一本不该留的册子里。' },
    appearance: { seed: 1016, skin: 'warm', hair: 'grey', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'shen_chongli' },
    relations: { childIds: ['core_shen_yanzhou', 'core_shen_lingyi'] },
    flags: { oldParty: true },
  },
  {
    id: 'core_pei_zhenshan', name: '裴振山', gender: 'male', age: 50, birthMonth: 10,
    origin: '军户', classTier: 5, factionId: 'faction_shuofang', job: '朔方军大帅',
    rankTitle: '大帅', identity: '朔方军大帅', outfitKey: 'general',
    might: 84, wit: 66, charm: 60, health: 80, influence: 72, wealth: 55,
    traits: ['治军严明', '寡言', '护犊子', '认死理'],
    bio: '朔方军大帅，裴照野的叔父。守边三十年，军令如山，唯独对这个侄子，狠不下心说一句重话。',
    secret: { id: 'secret_pei_report', name: '边关密报', desc: '朔方关外那支不该出现的商队，他压下了密报，没往京里送。' },
    appearance: { seed: 1017, skin: 'tan', hair: 'grey', hairStyle: 'topknot', eye: 'dark', face: 'sharp', accent: 'scar', look: 'pei_zhenshan' },
    relations: { wardIds: ['core_pei_zhaoye'] },
    flags: { frontierVeteran: true },
  },
  {
    id: 'core_chu_wentian', name: '楚问天', gender: 'male', age: 48, birthMonth: 8,
    origin: '江湖', classTier: 4, factionId: 'faction_wulinmeng', job: '武林盟主',
    rankTitle: '盟主', identity: '武林盟主', outfitKey: 'sect_leader',
    might: 86, wit: 70, charm: 68, health: 82, influence: 68, wealth: 60,
    traits: ['豪迈', '重义', '护短', '好面子'],
    bio: '武林盟主，一把阔剑压了江湖二十年。为人豪爽，最好面子，盟中长老却各有各的算盘。',
    secret: { id: 'secret_chu_pact', name: '旧盟约', desc: '当年武林盟立下过一纸盟约，其中一条，连盟中长老都不愿再提。' },
    appearance: { seed: 1018, skin: 'warm', hair: 'black', hairStyle: 'topknot', eye: 'dark', face: 'sharp', accent: 'scar', look: 'chu_wentian' },
    relations: { friendIds: ['core_huo_qingfeng'] },
    flags: {},
  },
  {
    id: 'core_gu_changgeng', name: '顾长庚', gender: 'male', age: 52, birthMonth: 12,
    origin: '江湖', classTier: 4, factionId: 'faction_hanshan', job: '寒山剑派掌门',
    rankTitle: '掌门', identity: '寒山剑派掌门', outfitKey: 'sect_leader',
    might: 88, wit: 72, charm: 64, health: 74, influence: 62, wealth: 45,
    traits: ['威严', '守旧', '疼徒弟', '心事重重'],
    bio: '寒山剑派掌门，顾青岚与叶红绡的师父。剑法已入化境，近来却总在夜里独自擦拭掌门信物。',
    secret: { id: 'secret_gu_olddebt', name: '旧伤与旧约', desc: '他年轻时在边关欠下一条命，如今那人的后人找上门来，要的却是寒山剑派的一个位置。' },
    appearance: { seed: 1019, skin: 'warm', hair: 'grey', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'gu_changgeng' },
    relations: { discipleIds: ['core_gu_qinglan', 'core_ye_hongxiao'] },
    flags: { sectLeader: true },
  },
  {
    id: 'core_su_wenqi', name: '苏问岐', gender: 'female', age: 50, birthMonth: 3,
    origin: '江湖', classTier: 4, factionId: 'faction_yaowang', job: '药王谷谷主',
    rankTitle: '谷主', identity: '药王谷谷主', outfitKey: 'doctor',
    might: 26, wit: 86, charm: 62, health: 70, influence: 50, wealth: 60,
    traits: ['慈和', '护短', '医术通神', '守口如瓶'],
    bio: '药王谷谷主，苏晚棠的师父。一手医术活人无数，也立下过“三不医”的规矩；只是这规矩，近年来破了不止一回。',
    secret: { id: 'secret_su_forbidden', name: '谷中禁方', desc: '药王谷深处封着一味禁方，能救必死之人，也能让活人忘掉一件事。' },
    appearance: { seed: 1020, skin: 'fair', hair: 'grey', hairStyle: 'bun', eye: 'dark', face: 'oval', accent: 'none', look: 'su_wenqi' },
    relations: { discipleIds: ['core_su_wantang'] },
    flags: { healer: true },
  },
  {
    id: 'core_lu_hongsheng', name: '陆鸿声', gender: 'male', age: 54, birthMonth: 5,
    origin: '商贾', classTier: 5, factionId: 'faction_caobang', job: '漕帮帮主',
    rankTitle: '帮主', identity: '漕帮帮主', outfitKey: 'sect_leader',
    might: 64, wit: 76, charm: 58, health: 72, influence: 66, wealth: 90,
    traits: ['重利', '护短', '场面人', '笑面虎'],
    bio: '漕帮帮主，陆沉璧之父。逢人三分笑，笑里藏着刀；汴河上下的生意，没有他点头做不成的。',
    secret: { id: 'secret_lu_oldcase', name: '私盐旧案', desc: '十年前那桩私盐案本已结案，真正的账本却一直锁在他的暗格里。' },
    appearance: { seed: 1021, skin: 'tan', hair: 'grey', hairStyle: 'topknot', eye: 'dark', face: 'round', accent: 'none', look: 'lu_hongsheng' },
    relations: { childIds: ['core_lu_chenbi'] },
    flags: { saltTrade: true, gangLeader: true },
  },
  {
    id: 'core_song_huaijin', name: '宋怀瑾', gender: 'male', age: 48, birthMonth: 7,
    origin: '世家', classTier: 5, factionId: 'faction_shanghui', job: '宋氏家主',
    rankTitle: '宋氏家主', identity: '宋氏家主 · 商会会首', outfitKey: 'noble',
    might: 34, wit: 82, charm: 66, health: 72, influence: 64, wealth: 96,
    traits: ['精明', '重门第', '疼女儿', '算无遗策'],
    bio: '宋氏家主，汴京商会会首。宋家的生意做遍半个大胤，唯独对这个女儿，他总说“再等等”。',
    secret: { id: 'secret_song_shares', name: '商会暗股', desc: '商会名下有几处暗股，记在宋家一位已故旁支的名下。' },
    appearance: { seed: 1022, skin: 'warm', hair: 'black', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'song_huaijin' },
    relations: { childIds: ['core_song_zhiwei'] },
    flags: { weddingTalk: 'shen', chamberLeader: true },
  },
  {
    id: 'core_xiao_lie', name: '萧烈', gender: 'male', age: 38, birthMonth: 4,
    origin: '军户', classTier: 4, factionId: 'faction_jinyi', job: '金吾卫统领',
    rankTitle: '统领', identity: '金吾卫统领', outfitKey: 'captain',
    might: 76, wit: 62, charm: 62, health: 86, influence: 48, wealth: 40,
    traits: ['忠直', '刻板', '护下属', '不近人情'],
    bio: '金吾卫统领，萧云绮的上司。值守宫门二十年，从未出过差错；只有他自己记得，有一夜换防的时辰被改过。',
    secret: { id: 'secret_xiao_watch', name: '宫门夜巡', desc: '那夜宫门换防的时辰，他悄悄改过一回，事后谁也没提。' },
    appearance: { seed: 1023, skin: 'warm', hair: 'black', hairStyle: 'topknot', eye: 'dark', face: 'sharp', accent: 'none', look: 'xiao_lie' },
    relations: { subordinateIds: ['core_xiao_yunqi'] },
    flags: { jinyiLeader: true },
  },
  {
    id: 'core_tuoba_shuo', name: '拓跋朔', gender: 'male', age: 30, birthMonth: 11,
    origin: '边关', classTier: 4, factionId: 'faction_beijing', job: '北境使团首领',
    rankTitle: '首领', identity: '北境使团首领', outfitKey: 'northerner',
    might: 84, wit: 64, charm: 70, health: 90, influence: 44, wealth: 35,
    traits: ['沉稳', '护妹', '记仇', '不苟言笑'],
    bio: '北境使团首领，拓跋月的兄长。送妹妹入京为质，是他这辈子最不愿签的一纸约定。',
    secret: { id: 'secret_tuoba_oath', name: '质子之约', desc: '那纸质子之约的末尾，还加着一行用北境文字写的小字，中原无人识得。' },
    appearance: { seed: 1024, skin: 'tan', hair: 'brown', hairStyle: 'braid', eye: 'amber', face: 'sharp', accent: 'earring', look: 'tuoba_shuo' },
    relations: { siblingIds: ['core_tuoba_yue'] },
    flags: { foreignLeader: true },
  },
  {
    id: 'core_gao_rang', name: '高让', gender: 'male', age: 46, birthMonth: 2,
    origin: '市井', classTier: 4, factionId: 'faction_chaotang', job: '内侍省掌事',
    rankTitle: '掌事', identity: '内侍省掌事', outfitKey: 'eunuch',
    might: 38, wit: 84, charm: 58, health: 74, influence: 60, wealth: 78,
    traits: ['圆滑', '记性好', '善察言观色', '见风使舵'],
    bio: '内侍省掌事，景和帝身边最得用的人。宫里的大事小情，没有一件能瞒过他的耳朵。',
    secret: { id: 'secret_gao_ledger', name: '内库暗账', desc: '内库的账他记了两本，一本给皇上看，一本留给自己。' },
    appearance: { seed: 1025, skin: 'pale', hair: 'black', hairStyle: 'topknot', eye: 'dark', face: 'round', accent: 'none', look: 'gao_rang' },
    relations: { friendIds: [] },
    flags: { eunuch: true },
  },
  {
    id: 'core_yan_songxue', name: '严松雪', gender: 'male', age: 58, birthMonth: 1,
    origin: '江湖', classTier: 4, factionId: 'faction_hanshan', job: '寒山剑派长老',
    rankTitle: '长老', identity: '寒山剑派长老', outfitKey: 'sect',
    might: 78, wit: 70, charm: 50, health: 66, influence: 56, wealth: 40,
    traits: ['固执', '重规矩', '逼徒接位', '刀子嘴'],
    bio: '寒山剑派长老，最重规矩。逼顾青岚接掌门逼得最紧的是他，可谁也不知道他为何这样急。',
    secret: { id: 'secret_yan_truth', name: '闭关真相', desc: '他逼顾青岚接掌门，为的是赶在仇家上山之前，把掌门信物交出去。' },
    appearance: { seed: 1026, skin: 'warm', hair: 'white', hairStyle: 'topknot', eye: 'dark', face: 'long', accent: 'none', look: 'yan_songxue' },
    relations: { friendIds: ['core_gu_changgeng'] },
    flags: { elder: true, forcedSuccession: true },
  },
  {
    id: 'core_yun_hengwu', name: '云蘅芜', gender: 'female', age: 25, birthMonth: 3,
    origin: '市井', classTier: 3, factionId: null, job: '教坊琴师',
    rankTitle: '琴师', identity: '教坊琴师 · 花魁', outfitKey: 'performer',
    might: 22, wit: 74, charm: 92, health: 78, influence: 32, wealth: 50,
    traits: ['八面玲珑', '善解人意', '心事成谜', '一眼看透人心'],
    bio: '教坊琴师，汴京有名的花魁。一曲琴罢，满座倾倒；可谁也没听清，她琴声里藏着的那些话。',
    secret: { id: 'secret_yun_code', name: '琴中密语', desc: '她的琴声里藏着暗语，懂的人自然听得懂；不懂的人，只当是一段好曲。' },
    appearance: { seed: 1027, skin: 'fair', hair: 'ink', hairStyle: 'loose', eye: 'amber', face: 'oval', accent: 'mark', look: 'yun_hengwu' },
    relations: { friendIds: ['core_liu_jinghong'] },
    flags: { performer: true, knowsGossip: true },
  },
  {
    id: 'core_huo_qingfeng', name: '霍青锋', gender: 'male', age: 33, birthMonth: 6,
    origin: '江湖', classTier: 3, factionId: 'faction_wulinmeng', job: '威远镖局总镖头',
    rankTitle: '总镖头', identity: '威远镖局总镖头', outfitKey: 'sect',
    might: 80, wit: 60, charm: 66, health: 88, influence: 38, wealth: 48,
    traits: ['讲义气', '认死理', '酒品差', '一口唾沫一个钉'],
    bio: '威远镖局总镖头，走南闯北十几年，从没丢过一趟镖——除了三年前那一趟。',
    secret: { id: 'secret_huo_lost', name: '失镖旧事', desc: '三年前他丢过一趟镖，镖里装的是什么，他至今不肯说。' },
    appearance: { seed: 1028, skin: 'tan', hair: 'black', hairStyle: 'pony', eye: 'dark', face: 'sharp', accent: 'scar', look: 'huo_qingfeng' },
    relations: { friendIds: ['core_chu_wentian'] },
    flags: { escort: true },
  },
];

export const CORE_MAP = Object.fromEntries(CORE_NPCS.map((n) => [n.id, n]));

/* ------------------------------------------------------------------ */
/* 居民原型（用于生成 302 位居民；weight 为权重）                        */
/* ------------------------------------------------------------------ */

export const ARCHETYPES = [
  // 市井
  { key: 'commoner', job: '市井百姓', identity: '市井百姓', outfitKey: 'commoner', classTier: 1, factions: [null, 'faction_caobang'], weight: 12, ageRange: [18, 62], might: [8, 30], wit: [15, 45], charm: [20, 60], wealth: [5, 25], origin: ['寒门', '市井'] },
  { key: 'farmer', job: '农夫', identity: '城郊农夫', outfitKey: 'farmer', classTier: 1, factions: [null], weight: 7, ageRange: [18, 65], might: [15, 40], wit: [8, 35], charm: [15, 45], wealth: [3, 18], origin: ['寒门'] },
  { key: 'craftsman', job: '工匠', identity: '手艺人', outfitKey: 'craftsman', classTier: 2, factions: [null, 'faction_shanghui'], weight: 5, ageRange: [18, 58], might: [20, 45], wit: [20, 50], charm: [18, 48], wealth: [10, 35], origin: ['寒门', '市井'] },
  { key: 'beggar', job: '乞丐', identity: '街头乞儿', outfitKey: 'beggar', classTier: 1, factions: [null], weight: 4, ageRange: [10, 62], might: [9, 35], wit: [18, 55], charm: [15, 50], wealth: [0, 5], origin: ['寒门', '江湖'] },
  { key: 'taoist', job: '游方道人', identity: '游方僧道', outfitKey: 'taoist', classTier: 1, factions: [null], weight: 2, ageRange: [22, 60], might: [15, 40], wit: [30, 70], charm: [20, 55], wealth: [2, 15], origin: ['江湖', '寒门'] },
  // 商贾
  { key: 'shopkeeper', job: '茶肆掌柜', identity: '茶肆掌柜', outfitKey: 'merchant', classTier: 3, factions: ['faction_shanghui'], weight: 4, ageRange: [24, 55], might: [14, 38], wit: [35, 68], charm: [35, 70], wealth: [30, 80], origin: ['商贾', '市井'] },
  { key: 'shop_clerk', job: '茶肆伙计', identity: '茶肆伙计', outfitKey: 'commoner', classTier: 1, factions: ['faction_shanghui'], weight: 5, ageRange: [14, 32], might: [16, 38], wit: [22, 52], charm: [28, 62], wealth: [4, 18], origin: ['寒门', '市井'] },
  { key: 'merchant', job: '商贾', identity: '行商', outfitKey: 'merchant', classTier: 3, factions: ['faction_shanghui'], weight: 6, ageRange: [22, 58], might: [12, 36], wit: [38, 72], charm: [32, 68], wealth: [35, 85], origin: ['商贾', '市井'] },
  { key: 'accountant', job: '账房先生', identity: '账房先生', outfitKey: 'scholar', classTier: 2, factions: ['faction_shanghui'], weight: 3, ageRange: [22, 55], might: [10, 28], wit: [45, 78], charm: [22, 52], wealth: [15, 40], origin: ['书香', '寒门'] },
  // 漕帮 / 码头
  { key: 'boatman', job: '船夫', identity: '漕帮帮众', outfitKey: 'boatman', classTier: 1, factions: ['faction_caobang'], weight: 7, ageRange: [18, 52], might: [30, 58], wit: [15, 45], charm: [22, 58], wealth: [6, 25], origin: ['寒门', '市井', '江湖'] },
  { key: 'gang_boss', job: '漕帮堂主', identity: '漕帮堂主', outfitKey: 'boatman', classTier: 3, factions: ['faction_caobang'], weight: 3, ageRange: [28, 52], might: [45, 68], wit: [35, 62], charm: [35, 65], wealth: [25, 65], origin: ['市井', '江湖'] },
  // 寒山剑派 / 武林
  { key: 'hanshan_disciple', job: '寒山弟子', identity: '寒山剑派弟子', outfitKey: 'disciple', classTier: 2, factions: ['faction_hanshan'], weight: 7, ageRange: [13, 30], might: [35, 62], wit: [20, 55], charm: [30, 72], wealth: [4, 20], origin: ['江湖', '寒门'] },
  { key: 'hanshan_elder', job: '寒山长老', identity: '寒山剑派长老', outfitKey: 'sect', classTier: 4, factions: ['faction_hanshan'], weight: 2, ageRange: [42, 64], might: [60, 80], wit: [45, 72], charm: [28, 55], wealth: [15, 45], origin: ['江湖'] },
  { key: 'wulin_man', job: '江湖武师', identity: '武林盟门人', outfitKey: 'sect', classTier: 2, factions: ['faction_wulinmeng', null], weight: 5, ageRange: [18, 45], might: [40, 68], wit: [22, 52], charm: [28, 66], wealth: [8, 35], origin: ['江湖'] },
  { key: 'escort', job: '镖师', identity: '镖局镖师', outfitKey: 'guard', classTier: 2, factions: ['faction_wulinmeng'], weight: 4, ageRange: [20, 48], might: [42, 68], wit: [25, 55], charm: [28, 62], wealth: [10, 40], origin: ['江湖', '寒门'] },
  // 朔方军 / 边军
  { key: 'shuofang_soldier', job: '朔方士卒', identity: '朔方军士卒', outfitKey: 'guard', classTier: 1, factions: ['faction_shuofang'], weight: 6, ageRange: [18, 42], might: [40, 65], wit: [15, 42], charm: [20, 55], wealth: [4, 18], origin: ['军户', '寒门', '边关'] },
  { key: 'shuofang_officer', job: '朔方校尉', identity: '朔方军校尉', outfitKey: 'general', classTier: 3, factions: ['faction_shuofang'], weight: 2, ageRange: [26, 48], might: [58, 78], wit: [32, 60], charm: [28, 60], wealth: [15, 45], origin: ['军户', '边关'] },
  // 金吾卫
  { key: 'jinyi_constable', job: '金吾卫捕快', identity: '金吾卫捕快', outfitKey: 'guard', classTier: 2, factions: ['faction_jinyi'], weight: 5, ageRange: [18, 42], might: [38, 64], wit: [30, 58], charm: [26, 62], wealth: [8, 28], origin: ['军户', '市井', '寒门'] },
  { key: 'jinyi_captain', job: '金吾卫捕头', identity: '金吾卫捕头', outfitKey: 'captain', classTier: 3, factions: ['faction_jinyi'], weight: 2, ageRange: [26, 45], might: [52, 74], wit: [38, 64], charm: [32, 64], wealth: [14, 40], origin: ['军户', '市井'] },
  // 朝堂
  { key: 'court_clerk', job: '朝堂小吏', identity: '六部小吏', outfitKey: 'official', classTier: 2, factions: ['faction_chaotang'], weight: 5, ageRange: [20, 48], might: [10, 28], wit: [45, 76], charm: [24, 56], wealth: [12, 38], origin: ['书香', '寒门'] },
  { key: 'court_official', job: '朝堂官员', identity: '朝堂官员', outfitKey: 'official', classTier: 4, factions: ['faction_chaotang'], weight: 4, ageRange: [30, 58], might: [14, 34], wit: [58, 86], charm: [34, 68], wealth: [35, 80], origin: ['书香', '世家'] },
  { key: 'eunuch', job: '内侍', identity: '内侍省宦官', outfitKey: 'eunuch', classTier: 3, factions: ['faction_chaotang'], weight: 2, ageRange: [22, 55], gender: 'male', might: [16, 40], wit: [48, 80], charm: [20, 50], wealth: [15, 55], origin: ['寒门', '市井'] },
  { key: 'royal_kin', job: '宗室子弟', identity: '宗室子弟', outfitKey: 'royal', classTier: 5, factions: ['faction_chaotang'], weight: 2, ageRange: [8, 34], might: [14, 42], wit: [35, 72], charm: [40, 76], wealth: [60, 95], origin: ['宗室'] },
  // 世家
  { key: 'noble_young', job: '世家子弟', identity: '世家子弟', outfitKey: 'noble', classTier: 4, factions: [null, 'faction_chaotang', 'faction_shanghui'], weight: 4, ageRange: [13, 30], might: [16, 46], wit: [40, 74], charm: [42, 80], wealth: [45, 88], origin: ['世家'] },
  { key: 'noble_lady', job: '世家贵女', identity: '世家贵女', outfitKey: 'noble', classTier: 4, factions: [null, 'faction_shanghui', 'faction_chaotang'], weight: 4, ageRange: [14, 34], gender: 'female', might: [10, 32], wit: [42, 78], charm: [50, 88], wealth: [45, 88], origin: ['世家'] },
  // 药王谷 / 医者
  { key: 'yaowang_apprentice', job: '药王谷药童', identity: '药王谷药童', outfitKey: 'doctor', classTier: 1, factions: ['faction_yaowang'], weight: 4, ageRange: [11, 22], might: [8, 26], wit: [35, 65], charm: [26, 60], wealth: [4, 18], origin: ['寒门', '江湖'] },
  { key: 'yaowang_doctor', job: '药王谷医师', identity: '药王谷医师', outfitKey: 'doctor', classTier: 3, factions: ['faction_yaowang'], weight: 3, ageRange: [24, 56], might: [12, 32], wit: [50, 82], charm: [32, 68], wealth: [18, 55], origin: ['江湖', '书香'] },
  // 北境
  { key: 'beijing_attendant', job: '北境随从', identity: '北境使团随从', outfitKey: 'northerner', classTier: 1, factions: ['faction_beijing'], weight: 3, ageRange: [18, 40], might: [42, 68], wit: [15, 42], charm: [22, 58], wealth: [5, 20], origin: ['边关'] },
  { key: 'beijing_envoy', job: '北境使者', identity: '北境使团使者', outfitKey: 'northerner', classTier: 3, factions: ['faction_beijing'], weight: 2, ageRange: [24, 48], might: [48, 72], wit: [30, 60], charm: [30, 62], wealth: [12, 42], origin: ['边关'] },
  // 文艺 / 江湖
  { key: 'performer', job: '琴师', identity: '教坊琴师', outfitKey: 'performer', classTier: 2, factions: [null], weight: 3, ageRange: [16, 32], might: [8, 24], wit: [35, 68], charm: [55, 90], wealth: [12, 42], origin: ['市井', '寒门'] },
  { key: 'storyteller', job: '说书人', identity: '茶楼说书人', outfitKey: 'storyteller', classTier: 2, factions: [null], weight: 2, ageRange: [22, 58], might: [14, 35], wit: [45, 76], charm: [42, 76], wealth: [5, 22], origin: ['市井'] },
  { key: 'wanderer', job: '游侠', identity: '江湖游侠', outfitKey: 'sect', classTier: 2, factions: [null, 'faction_wulinmeng'], weight: 4, ageRange: [18, 42], might: [42, 68], wit: [25, 55], charm: [32, 68], wealth: [6, 30], origin: ['江湖'] },
  { key: 'assassin', job: '刺客', identity: '江湖刺客', outfitKey: 'assassin', classTier: 2, factions: [null], weight: 2, ageRange: [20, 42], might: [52, 76], wit: [40, 70], charm: [30, 64], wealth: [10, 45], origin: ['江湖'] },
  { key: 'student', job: '私塾学子', identity: '私塾学子', outfitKey: 'scholar', classTier: 2, factions: [null, 'faction_chaotang'], weight: 4, ageRange: [11, 24], might: [6, 22], wit: [38, 72], charm: [28, 62], wealth: [8, 35], origin: ['书香', '寒门'] },
];

/* ------------------------------------------------------------------ */
/* 长卷行动（名称/印记/说明；可用性与数值由引擎计算）                     */
/* ------------------------------------------------------------------ */

export const LONGLIFE_ACTIONS = [
  { id: 'train', name: '闻鸡起舞', seal: '剑', desc: '闭关练剑，武学与名望渐长，只是伤身劳神。', cost: 1, needsTarget: null },
  { id: 'teahouse', name: '茶肆开张', seal: '茶', desc: '按今日茶席开张迎客，赚些银两，也攒些茶肆声望。每月可开张一次。', cost: 2, needsTarget: null },
  { id: 'chivalry', name: '行侠仗义', seal: '侠', desc: '路见不平，拔刀相助。侠义与名望见长，也容易惹上是非。', cost: 2, needsTarget: null },
  { id: 'social', name: '拜访赴约', seal: '约', desc: '去寻一位想见的人。成年可攻略对象可约会，孩童与血亲则只是探望。', cost: 2, needsTarget: 'npc' },
  { id: 'melon', name: '茶肆听风', seal: '闻', desc: '在茶肆坐上半日，听些新鲜风闻，顺便吃瓜看戏。', cost: 1, needsTarget: null },
  { id: 'govern', name: '理政理事', seal: '权', desc: '处理势力或朝堂事务，积攒影响力与领导力。需有势力或位份。', cost: 2, needsTarget: null },
  { id: 'family', name: '陪伴教导', seal: '家', desc: '陪子女或弟子说说话，教导他们读书习武。', cost: 1, needsTarget: 'child' },
  { id: 'rest', name: '休整', seal: '憩', desc: '煮茶听雨，歇一歇。恢复精力与健康，每月一次。', cost: 0, needsTarget: null },
];

/* ------------------------------------------------------------------ */
/* 升迁阶梯（玩家在势力内的自动晋升门槛；接掌条件见 FACTIONS.seekReq）      */
/* ------------------------------------------------------------------ */

export const FACTION_RANK_REQS = [
  { rank: 1, influence: 18, leadership: 15 },
  { rank: 2, influence: 30, leadership: 24 },
  { rank: 3, influence: 42, leadership: 34 },
];

/* ------------------------------------------------------------------ */
/* 产业（长卷置产：一次性购入，按月产生收益；家业页“营生”与月结展示）       */
/* ------------------------------------------------------------------ */

export const PROPERTIES = [
  {
    id: 'prop_shop', name: '州桥小铺', seal: '铺', price: 120, income: 10,
    desc: '临街一间小铺面，租与卖炊饼的夫妇，月月有稳当进项。',
  },
  {
    id: 'prop_tea_mountain', name: '听雨茶山', seal: '山', price: 240, income: 20,
    desc: '城外半坡茶山，茶青自给，茶肆的炉上从此不缺新茶。',
  },
  {
    id: 'prop_ferry', name: '汴河船股', seal: '舟', price: 380, income: 32,
    desc: '漕运码头的三成干股，风浪里来去，利厚，也看天时。',
  },
  {
    id: 'prop_courtyard', name: '城南别院', seal: '院', price: 520, income: 42,
    desc: '闹中取静的一座小院，租与进京赶考的士子，清贵而安稳。',
  },
];

export const PROPERTY_MAP = Object.fromEntries(PROPERTIES.map((x) => [x.id, x]));

/* ------------------------------------------------------------------ */
/* 本纪结局（16 个）                                                   */
/* ------------------------------------------------------------------ */

export const ENDINGS = [
  {
    id: 'ending_nvdi', title: '女帝 · 明照山河', sub: '九重宫阙，日月同辉',
    conditionText: '以女子之身登临帝位，在位而终',
    text: '你以女子之身坐上那把龙椅，起初满朝文武都在等你看笑话。后来他们不笑了——你批过的奏折堆成小山，你定下的规矩没人敢轻慢。史官落笔时犹豫了很久，最后写下四个字：明照山河。',
  },
  {
    id: 'ending_nandi', title: '男帝 · 山河共主', sub: '九五之尊，四海来朝',
    conditionText: '以男子之身登临帝位，在位而终',
    text: '你从江湖走进朝堂，又从朝堂走上丹墀。登基那日，钟鼓齐鸣，百官俯首，你忽然想起许多年前在听雨茶肆喝的那碗粗茶。山河万里，从此都压在你肩上。',
  },
  {
    id: 'ending_mingjun', title: '一代明君', sub: '海晏河清，天下归心',
    conditionText: '称帝而终，天下忠诚 ≥ 65',
    text: '你在位的年月里，赋税轻了，冤狱少了，边关的烽火也熄了大半。百姓未必记得你的年号，却记得那些年日子过得安稳。你走的时候，满城素缟，连说书人都红了眼眶。',
  },
  {
    id: 'ending_baojun', title: '暴君', sub: '众叛亲离，史笔如刀',
    conditionText: '称帝而终，天下忠诚 < 35',
    text: '你握紧了权柄，也握碎了人心。朝堂上再没人敢说真话，宫墙外却处处是怨言。你走的那一夜，宫里静得可怕，只有更漏一声一声地响——史书上，你只占了两页。',
  },
  {
    id: 'ending_deposed', title: '废帝', sub: '宫门深锁，一夕千岁',
    conditionText: '称帝后被宫变所废',
    text: '甲士围宫那夜，你才明白龙椅从来不是自己的。诏书是别人拟的，玉玺是别人盖的，你被扶着走出大殿时，回头看了一眼那把空椅子。后来的人说起你，只说是“那位被废的皇帝”。',
  },
  {
    id: 'ending_guowang', title: '亡国之君', sub: '山河破碎，社稷倾覆',
    conditionText: '称帝后被举义推翻',
    text: '烽火从边关一路烧到城下，你站在城楼上，看见的是自己治下的百姓举着锄头与火把。城门开的时候，你没有逃。史官说，大胤的国祚断在你手里；你只记得那天的风，很像当年州桥上的风。',
  },
  {
    id: 'ending_guozuo', title: '国祚旁落', sub: '玉玺易主，宗庙无主',
    conditionText: '称帝后无继承人而退位',
    text: '你退位那天，没有子嗣，也没有传人。玉玺交到旁人手里时，宗庙里的钟还响着，可你听见的，是香火将断的声音。你走出宫门的背影很轻，像卸下了一副再也扛不动的担子。',
  },
  {
    id: 'ending_menzhu', title: '一代掌门', sub: '剑传衣钵，山门有继',
    conditionText: '执掌一门，身故后有传人继位',
    text: '你接手时山门冷清，你走时弟子盈门。衣钵有人接了，剑也传了下去，连后山那棵老松都比从前精神。多年后新弟子问起你，继任的掌门只说：去看看祖师堂上那把剑，就知道他是什么样的人。',
  },
  {
    id: 'ending_mengzhu', title: '武林盟主', sub: '群雄俯首，号令江湖',
    conditionText: '执掌武林盟，身故后有传人继位',
    text: '你坐镇武林盟那些年，各派再没红过脸，江湖上连私斗都少了。有人说你偏心，有人说你公道，可你走的时候，各派掌门都来了。盟主令交到下一代手里，你的名字被刻在盟约的第一行。',
  },
  {
    id: 'ending_quanchen', title: '权倾朝野', sub: '一人之下，万人之上',
    conditionText: '身为朝堂权臣/帝师，身故后有传人继位',
    text: '你站在丹墀之下，说的话却比龙椅上那位更管用。门生故吏遍布朝野，一纸手令能叫半个朝堂连夜翻案。你走之后，有人清算你的旧账，也有人悄悄供起了你的牌位。',
  },
  {
    id: 'ending_bazhu', title: '一方霸主', sub: '雄踞一方，号令百里',
    conditionText: '执掌帮派/商会/军镇/城池，身故后有传人继位',
    text: '你一手把这份家业撑了起来，码头、商路、关城，处处都留着你立下的规矩。你走的时候，继位的人跪在灵前磕了三个响头；你的牌位被供在堂上，香火经年不断。',
  },
  {
    id: 'ending_yibo', title: '衣钵失传', sub: '人走茶凉，后继无人',
    conditionText: '身为当权者，退位或身故时无合格继承人',
    text: '你曾握着那么多人的前程，到头来却连一个能接住这份家业的人都没留下。你走之后，堂口散了，牌匾摘了，旧部各奔东西。多年后有人路过旧址，只记得这里从前很热闹。',
  },
  {
    id: 'ending_luopo', title: '落拓江湖', sub: '昨日堂上客，今日陌路人',
    conditionText: '当权后被弹劾、被废或失势',
    text: '你从高处跌下来的时候，才发现从前围着你转的人，散得比风还快。旧部改换门庭，故人避而不见，你重新走回州桥的雨里，衣衫湿透，却莫名觉得松快了些。江湖很大，容得下一个没了名号的人。',
  },
  {
    id: 'ending_guixian', title: '归隐江湖', sub: '扁舟一叶，烟雨平生',
    conditionText: '不恋权位，主动退隐（无继承人承接）',
    text: '你把茶肆托付给可靠的人，收拾了两件旧衣、一柄剑，从州桥的晨雾里走了出去。此后江湖上偶尔还有人提起你的名字，说是在某个渡口见过你，也有人说，你只是回听雨茶肆煮茶去了。',
  },
  {
    id: 'ending_xianxia', title: '闲散侠客', sub: '茶烟未散，日子还长',
    conditionText: '以侠客之身走完这一生',
    text: '你这一辈子没当过大官，也没做过什么惊天动地的大事。你只是练剑、行侠、喝茶、吃瓜，偶尔同人打一架，偶尔替人撑一次腰。走的时候，听雨茶肆的炉上还温着一壶茶，檐下的灯笼也还亮着。',
  },
  {
    id: 'ending_qingyuan', title: '情缘归隐', sub: '执子之手，江湖不见',
    conditionText: '以侠客之身身故时，有深情伴侣在侧',
    text: '你走的那天，那个人一直握着你的手，说了许多从前不肯说的软话。后来他/她替你合上眼，替你收了剑，替你关了茶肆的门。再后来，有人在南边的小镇上见过一个开茶摊的人，眉眼间总带着几分旧日的神气。',
  },
];

export const ENDING_MAP = Object.fromEntries(ENDINGS.map((e) => [e.id, e]));

/* ------------------------------------------------------------------ */
/* 初始风闻（5 条；引擎据真实状态填充 aboutIds / 真伪 / 结果文案）         */
/* ------------------------------------------------------------------ */

export const INITIAL_GOSSIP = [
  {
    key: 'pei_return',
    title: '朔方少将匹马回京，驻于城西驿馆',
    text: '朔方军少将裴照野单骑入城，风尘未洗便住进了城西驿馆。有人说他是回京述职，也有人猜，边关出了大事。',
    category: '江湖', truth: 'true', heat: 78,
    aboutIds: ['core_pei_zhaoye'],
    resultText: '确有此事。裴照野此行未带亲兵，回京是为了一桩旧案，也为了见一个故人。',
  },
  {
    key: 'shen_song',
    title: '沈御史夜访宋府，两家似有议婚之意',
    text: '御史台侍御史沈砚舟夜访宋府，在花厅坐了足足一个时辰。宋家上下讳莫如深，只说是“谈诗”。',
    category: '朝堂', truth: 'half', heat: 66,
    aboutIds: ['core_shen_yanzhou', 'core_song_zhiwei'],
    resultText: '半真半假。沈家确有意结这门亲，沈砚舟也奉命来过；可宋知微并不愿意，那一个时辰里，她始终没露面。',
  },
  {
    key: 'gu_seclusion',
    title: '寒山剑派大师姐闭门谢客，疑似闭关',
    text: '寒山剑派大师姐顾青岚连着数日没有下山，连师门例行的早课都缺席了。坊间都说她在闭关练剑。',
    category: '门派', truth: 'true', heat: 58,
    aboutIds: ['core_gu_qinglan'],
    resultText: '确有其事，却不是闭关。师父与长老逼她接掌掌门之位，她把自己关在剑室里，谁也不见。',
  },
  {
    key: 'caobang_salt',
    title: '漕帮新到一批私盐，官面上有人罩着',
    text: '有脚夫说，昨夜漕帮码头卸了一批没挂号的货，一袋一袋白花花的，看着像盐。官面上似乎有人打过招呼。',
    category: '市井', truth: 'half', heat: 62,
    aboutIds: ['core_lu_hongsheng', 'core_lu_chenbi'],
    resultText: '半真半假。私盐确有其事，账本上记着半个朝堂的名字；只是“官面上有人罩着”这句，说大了。',
  },
  {
    key: 'teahouse_owner',
    title: '听雨茶肆东家夜半方归，街坊说见着了不该见的人',
    text: '听雨茶肆的东家昨夜过了子时才回，有人瞧见门口停过一顶小轿，轿里下来的人影模模糊糊，看不真切。',
    category: '风月', truth: 'half', heat: 54,
    aboutIds: [],
    aboutPlayer: true,
    resultText: '不过是茶肆打烊晚了，路上遇见个醉酒的熟人，顺手扶了一把。可街坊们显然不这么想。',
  },
];

/* ------------------------------------------------------------------ */
/* 其他文本表                                                          */
/* ------------------------------------------------------------------ */

export const GOSSIP_CATEGORIES = ['江湖', '朝堂', '门派', '市井', '风月', '宫廷'];

/** 长卷开场白（startChangjuan）。 */
export const LONG_OPENING = '数月后，春深。汴京的茶烟照旧，江湖却已换了几茬新人。';

export const POWER_PATH_DESC = {
  qingjun: '以朝堂之身清君侧、定朝局，待景和帝禅让而登大宝。需已执掌一方势力或入朝堂，且名望 ≥ 40 或侠义 ≥ 35。',
  qiyi: '举义旗、聚民心，以侠义或武学服众。需侠义 ≥ 45 或武学 ≥ 55。',
  zongshi: '以宗室血脉入主大内，宗亲与旧臣共拥之。需宗室出身或宗室遗脉，名望 ≥ 35。',
};
