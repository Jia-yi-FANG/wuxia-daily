# 《武侠的日常》v2 · 实现契约

> 分支：`wuxia-daily`（线上 `main` 保持旧版不动）。设计依据：`docs/WUXIA-DAILY-DESIGN.md` v0.3。
> 目标：在保留入世卷（旧 14 日内容，改名去燕云）的基础上，加入江湖长卷：330+ NPC、月回合、年龄/婚育/换代、好感/忠诚、多伴侣/吃醋、风闻吃瓜、势力/当权者/称帝/翻车、继承人、随机侠客开局、小孩/大人模型与身份服饰。

## 1. 分工与文件所有权（不要改他人文件）

| 角色 | 文件 |
|---|---|
| **Lead** | `index.html`、`css/style.css`、`css/base.css`、`css/shell.css`、`css/views.css`、`css/overlays.css`、`css/responsive.css`、`js/app.js`、`js/data.js`、`js/game.js`、`js/characters.js`（仅改名/必要桥接）、`tests/e2e.mjs`、`README.md`、`docs/VERIFICATION.md`、改名与入世卷桥接、最终集成与发布 |
| **logic** | `js/wuxia/content.js`、`js/wuxia/engine.js`（及 `js/wuxia/` 下自己新增的辅助模块）、`tests/wuxia.test.mjs`、`docs/V2-ENGINE-API.md` |
| **char-art** | `js/wuxia/portraits.js`、`scripts/wuxia-portraits.html`、`assets/img/preview-people.png` |
| **ui** | `js/wuxia-ui.js`、`css/wuxia.css`（可加 `scripts/wuxia-ui-preview.html` 临时预览） |

- 共享工作目录 `/Users/jay/Desktop/游戏`；本地服务 `http://127.0.0.1:4173`（Lead 已启动；旧版界面在线，新代码通过分支与 `?v2=1` 或后续集成加载）。
- 所有模块原生 ES Module，无构建步骤、无外部网络依赖。不要引入新依赖。
- 不抄袭《燕云十六声》或《女帝的日常》的角色/专有名词/文案；全部原创。**严禁**在新增内容中出现：燕云、十六声、谢无咎、凰凌世、赤凰、栖梧宫、凤君、崔李卢王郑五世家等。
- 内容边界：18 岁以下无好感度/不可攻略/不可婚育；直系血亲不可攻略；亲密留白；不写露骨性内容；狗血桥段（下毒/构陷/假孕/私奔/逼宫/废帝/亡国等）可写。

## 2. 状态结构（在旧 state 上增量扩展）

旧 `state` 字段全部保留（`silver, energy, mood, martial, fame, chivalry, tea, outfit, owned, claimedChapters, bounties, log, pendingEnding, lastEnding, endingSeen, endingHistory, name, originId...`）。Lead 在 `createV2State` 中仍调用旧 `game.createInitialState` 生成旧字段；logic 可 import `../game.js` 与 `../data.js`。

新增：
```js
state.profile = {
  gender: 'female' | 'male',
  age: 18..24,
  birthMonth: 1..12,           // 长卷生日月
  originId: 'origin_...',      // 新出身池 id
  originName: '寒门' | '世家旁支' | ...,
  traits: [{ id, name, desc, kind: 'talent' | 'flaw' }], // 2 个天赋 + 1 个心结/旧伤
  secret: { id, name, desc },
  initialRelationIds: ['core_...'], // 1-2 个初始关系人
  fateSeed: number,
};
state.stage = 'rushi' | 'changjuan'; // 入世卷 / 江湖长卷
state.v2 = {
  version: 2,
  started: false,                // true after startChangjuan
  monthIndex: 0,                 // 长卷第 1 个月 = 0
  age: 18..24,
  birthMonth: 1..12,
  energy: 16, maxEnergy: 16,
  restUsedThisMonth: false,
  world: {
    npcs: [...],                 // 开局 330：28 核心 + 302 生成；可增长，死亡/出生维护
    nextNpcId: 1000,
    factions: [...],             // >=5
    gossip: [...],               // 风闻
    pendingEvents: [...],        // 待玩家选择的事件
    emperorId: 'core_jinghe',    // 景和帝
    emperorHistory: [],
    flags: {},
    deaths: [], births: [], marriages: [],
  },
  player: {
    factionId: null, rank: 0, rankTitle: null,
    isRuler: false, rulerTitle: null,        // 掌门/帮主/盟主/城主/权臣/帝师...
    isEmperor: false, emperorTitle: null,    // 女帝/男帝
    influence: 10, leadership: 10, health: 100,
    partners: [], lovers: [], ambiguous: [], // npc id 数组（随关系变化同步）
    children: [], heirId: null,
    generation: 1,
    isRegent: false, regentId: null,         // 可选：幼主摄政（未满18继位）
    formerLoyalty: {},                       // 失势时旧部忠诚快照（可选）
    flags: {},
  },
  log: [],                         // 长卷日志 [{monthIndex, title, text, kind}]
  pendingEnding: null,             // 长卷本纪结局对象
  pendingSuccession: null,         // 可选：待 UI 展示的继位对象（若引擎不自动切换）
};
```
兼容：`state.v2` 在 `createV2State` 时即完成世界生成（330 NPC）；`startChangjuan` 只负责进入长卷（`started=true, stage='changjuan', monthIndex=0, energy=16, 初始风闻`）。

### NPC 对象（至少含以下字段；可扩充）
```js
{
  id, name, gender: 'male'|'female', age, birthMonth, isCore, alive: true,
  origin, classTier: 1..5, factionId, factionName, job, rankTitle, identity,
  outfitKey,                 // 身份服饰 key（portraits.js 使用；见 §5）
  might, wit, charm, health, influence, wealth,
  traits: [..], bio, secret: { id, name, desc }, secretKnown: false,
  appearance: { seed, skin, hair, hairStyle, eye, face, accent, ... }, // portraits.js 用
  relations: { parentIds:[], childIds:[], siblingIds:[], spouseIds:[], partnerIds:[], loverIds:[], crushIds:[], exIds:[], friendIds:[], rivalIds:[], enemyIds:[], masterIds:[], discipleIds:[] },
  affection: 0..100 | null,  // <18 必须为 null；>=18 全部有
  affectionTier: '陌生'|'相识'|'熟识'|'知己'|'暧昧'|'情人'|'伴侣'|'同心侣',
  jealousy, possessiveness, security, trust,
  loyalty: 0..100 | null,    // 见 §3；由引擎按规则计算/维护
  isRuler, isEmperor, positionTitle,
  isHeir, pregnant: { dueMonth, otherParentId } | null,
  metPlayer: bool, alive, deathMonth?, flags: {},
}
```
- **好感度**：`age >= 18` 全部有（所有成年人都可攻略）；`age < 18` 必须为 `null`，不可攻略/婚育。直系血亲不可攻略（`isCloseKin` 为 true 时不开放恋爱动作）。
- **忠诚度**：见 §3；`loyalty` 存储时可为基础值或动态值，UI 一律通过 `getNpcView`/`getPowerOverview` 读取。
- NPC 之间可自行恋爱、结婚、生子、离婚/丧偶、升迁、贬黜、死亡；孩子进入 `world.npcs`，继承双亲部分属性/外貌/家族；人口维持 300+（新生儿/外来者补入）。

## 3. 好感度 / 忠诚度硬规则（必须实现并测试）

| 玩家状态 | 18+ 成年 NPC | <18 NPC |
|---|---|---|
| 未当权（闲散侠客/茶肆东家） | 好感度有；忠诚度为 null | 好感度为 null；忠诚度为 null；只有亲缘/师徒等关系标签 |
| 当权者（`player.isRuler=true`，非帝王） | 好感度有；**与玩家有权力关系者**忠诚度有，其余 null | 好感度 null；**与玩家有权力关系者**（小弟子/小臣民等）忠诚度有，其余 null |
| 称帝（`player.isEmperor=true`） | 好感度有；**所有 NPC 都有忠诚度** | 好感度 null；**所有 NPC 都有忠诚度** |
| 失势/退位/被废（`isRuler=false && isEmperor=false`） | 好感度保留；所有忠诚度 null；原权力关系人标记为旧部/旧怨（`formerLoyalty` 快照可选） | 同左 |

- **权力关系**：玩家为当权者时，同势力成员 + 玩家直接收的弟子/下属/门生/家臣/属官 + 被任命的 NPC；`player.isEmperor` 时全员。
- `getNpcView(...)` 需返回 `loyalty`（number|null）与 `loyaltyRule: 'none'|'power'|'emperor'` 原因；人物志按此显示/筛选。
- 忠诚度受：晋升/赏赐/护短/兑现承诺/救命/公正/给名分/维护尊严 → 升；冷落/羞辱/偏心他人/夺功/不公/失势/丑闻/克扣/猜忌 → 降；事件可大幅改变。
- 高好感≠高忠诚：实现至少 4 类交叉事件（高好感低忠诚、高忠诚低好感、双高、双低）用于吃醋/背叛/死谏/反水等。
- 吃醋由好感/心动/占有欲/安全感/名分驱动；忠诚度不直接等于爱情。
- **称帝后全 NPC 忠诚规则、失势冻结旧部、换代重算**需在 P3 实现并测试。

## 4. `js/wuxia/engine.js` 必须导出（UI 与 Lead 依赖；logic 可加不可减，签名/字段变更需先通知 Lead + ui）

### 4.1 创建 / 阶段 / 时间
- `getCreationOptions()` → `{ genders:[{id:'female',name:'女'},{id:'male',name:'男'}], origins:[{id,name,sub,desc,bonusText}], traits:[{id,name,desc,kind}], secrets:[{id,name,desc}], defaultNames:[...] }`（出身 >=8，含现有书香/边关/市井的新名；天赋 >=10，心结/旧伤 >=6，秘密 >=8）。
- `generateFate(seed?)` → `{ gender, age, originId, traitIds:[...2个], flawId, secretId, initialRelationIds:[...1-2个], seed }`；可只随机、不写 state。
- `createV2State({ name, gender, originId, traitIds, flawId, secretId, seed? })` → 完整 state（旧字段 + profile + v2；世界 330 人；stage='rushi'；旧 `createInitialState` 调用后可覆盖初始属性/银两/关系）。必须校验/回退非法参数；name 空则 '沈听澜'。
- `startChangjuan(state)` → `{ ok, monthInfo, gossip? }`；设置 stage='changjuan', started=true, monthIndex=0, energy=16, 生成初始风闻 5 条、初始关系/旧识状态；不修改旧入世卷资源（银两/武学等沿用）。
- `getMonthInfo(state)` → `{ monthIndex, year, month, label, season, energy, maxEnergy, restUsed, stage }`（例：year=1, month=1, label='长卷第一年 · 四月' 之类，自行定；7 天/月不要求）。
- `getLongLifeActions(state)` → `[{ id, name, seal, desc, cost, needsTarget: null|'npc'|'child', available, reason }]`；至少：`train`（修炼，1）、`teahouse`（茶肆开张，2）、`chivalry`（行侠，2）、`social`（拜访/约会，2，needsTarget npc）、`melon`（茶肆听风/吃瓜，1）、`govern`（势力/朝堂事务，2，视身份可用）、`family`（陪伴教导子嗣/传人，1，needsTarget child）、`rest`（休整，0，每月一次）。
- `doMonthlyAction(state, actionId, payload = {})` → `{ ok, title, text, deltas, pendingEvents?, ending?, succession? }`；扣精力/银子、更新属性/关系/风闻；无效返回 `{ok:false, reason}`；写入 `state.v2.log` 与旧 `state.log`（可选）；若触发事件压入 `world.pendingEvents`（UI 通过 `getPendingEvents` 读取）。
- `advanceMonth(state)` → `{ ok, summary, pendingEvents, ending?, succession? }`：月结（NPC 自主、年龄/生日、15/16/18 节点、46+健康/死亡、怀孕/生产、婚配/和离、升迁/贬黜、人口补充、风闻生成、玩家年龄/健康、玩家死亡/继位/结局、`monthIndex++`、energy 重置、restUsed 重置、`tea.openedToday=false`）。`summary` 至少含 `{ monthLabel, births:[名字], deaths:[名字], marriages:[...], gossipAdded, eventsCount, population }`。`ending` 为 null 或本纪结局对象（同时写入 `state.v2.pendingEnding`）；`succession` 为 null 或 `{ fromName, toName, heirId, generation, title }`（引擎可自动完成换代并更新 state.profile / state.v2.player；若 <18 需摄政可设置 isRegent/regentId）。必须在 24 个月模拟里人口稳定在 300+、有婚育/死亡。
- `getMonthSummary` 不需要；UI 用 advanceMonth 返回值。

### 4.2 事件 / 风闻
- `getPendingEvents(state)` → `[{ id, title, text, kind, aboutIds, choices:[{ label, hint, outcomeText, effects? }] }]`（只读；不复制大对象亦可）。
- `resolveEvent(state, eventId, choiceIndex)` → `{ ok, title, text, deltas, ending?, succession? }`；移除该事件并应用效果；若 choice 有后续 `followupText` 用其作为结果文案。
- `getGossipList(state)` → `[{ id, title, text, category, truth:'true'|'false'|'half', knownTruth:boolean, heat:0..100, month, aboutNames:[...], resolved:boolean, resultText?, actions:[{id:'watch'|'verify'|'suppress'|'fan', name, cost, available, reason}] }]`。
- `gossipAction(state, gossipId, actionId)` → `{ ok, title, text, deltas, pendingEvents? }`；`watch` 免费加心情；`verify` 耗精力/银两揭示真假（knownTruth）；`suppress` 耗精力+银两降温/压下；`fan` 耗精力升温/添火（可能触发事件/吃醋/风闻）。**必须由真实关系/事件生成**（可用模板，但 `aboutIds`/真假与状态一致）；初始 5 条；每月新增 3-5 条。

### 4.3 NPC 互动（人物志）
- `getAllNpcViews(state)` → 供人物志使用：数组，每项至少：
  `{ id, name, gender, age, adult, ageModel:'child'|'adult', isCore, alive, identity, job, rankTitle, factionId, factionName, origin, classLabel, classTier, outfitKey, bio, traits:[{name,kind?}], secret:{text, known}, appearance, affection:number|null, affectionTier, jealousy, possessiveness, security, trust, loyalty:number|null, loyaltyRule:'none'|'power'|'emperor', powerRelation:bool, relationLabel, romanceStatus:'none'|'ambiguous'|'lover'|'partner', isPartner, isLover, isAmbiguous, isHeir, isCloseKin, canRomance, isEmperor, isRuler, title, childrenNames:[], relationsSummary:[{label, names:[...]}], isPregnant, dueMonth? }`。
  - 排序建议：核心→玩家关系人→其他；不强制。死亡 NPC 可在人物志筛选；默认 UI 过滤 alive。
- `getNpcView(state, npcId)` → 同上单条 + `actions`（可选）。
- `getNpcActions(state, npcId)` → `[{ id, name, cost, available, reason }]`；至少：`talk`(1)、`gift`(1, 银两 10)、`date`(2)、`flirt`(1)、`propose`(2)、`askChild`(2, 需伴侣)、`breakup`(0)、`promote`(1, 当权者/帝王且权力关系)、`recruit`(1, 当权者收徒/收下属)、`designateHeir`(0, 可立者)。按规则禁用并给 reason。
- `interactNpc(state, npcId, actionId, options = {})` → `{ ok, title, text, deltas, pendingEvents?, ending?, succession? }`；实现：好感/嫉妒/伴侣/求子/分手/提拔/收徒/立储；多伴侣与专一/吃醋；任何性别伴侣可 `askChild`（同性别通过同心契/并蒂丹；怀孕 3 个月后出生，孩子入 `world.npcs` 与 `player.children`）；不可攻略/近亲/未成年/精力不足等给 reason。
- **吃醋**：当玩家对 B 做浪漫动作（date/flirt/propose/askChild 等）时，对玩家有感情/名分的 NPC 按 `占有欲/安全感/名分` 增加嫉妒；达到阈值生成事件（试探/冷战/争宠/下毒/构陷/私奔/情杀未遂等），并可能进风闻；`interactNpc` 返回的 `pendingEvents` 或 `advanceMonth` 中体现。
- **多伴侣**：玩家可同时有多个 `ambiguous/lovers/partners`；`propose` 成功与否按 NPC 性格（开放/专一/占有欲）与已有关系判定；可多个伴侣；NPC 可能拒绝/要求专一/吃醋。

### 4.4 势力 / 当权者 / 称帝 / 继承人 / 结局
- `getPowerOverview(state)` → 至少：
  ```js
  {
    player: { factionId, factionName, rank, rankTitle, isRuler, rulerTitle, isEmperor, emperorTitle, influence, leadership, generation, heirId, heirName, loyaltyRule:'none'|'power'|'emperor', loyaltyAverage, dangerous:[{id,name,loyalty}] },
    factions: [{ id, name, type, desc, leaderId, leaderName, playerIsMember, playerRankTitle, canJoin, canJoinReason, canSeekLead, canSeekLeadReason }],
    canAscend: { ok, reason, paths:[{ id, name, desc, ok, reason }] }, // 至少 2 条主路径
    heirs: [{ id, name, age, adult, relation, eligible, reason, isDesignated, might, wit, charm }],
    canAbdicate: bool, abdicateReason: string,
    endings: [...], // 本纪结局图鉴（可选）
  }
  ```
- `joinFaction(state, factionId)` → ok；入势力（消耗 1 精力，可校验）；`seekLeadership(state, factionId)` → 满足条件成为当权者（`isRuler=true`, `rulerTitle` 依势力：掌门/帮主/盟主/城主/朝堂权臣/帝师；同势力成员获忠诚）；`ascendThrone(state, pathId)` → 满足条件称帝（`isEmperor=true`, `emperorTitle='女帝'|'男帝'`, 当前景和帝退位/被废为先皇/太上皇/废帝，全 NPC 忠诚）；`designateHeir(state, npcId)`；`abdicate(state)` → 主动退位/传位（有合格继承人则换代并返回 `succession`；否则 `ending`）；`getHeirs(state)` 可选（overview 已含）。
- 称帝条件：例如 `influence>=70 && leadership>=60 && (faction leadership 或 chivalry/fame 高) && 至少一条路径条件`；确保可达成且可由测试构造。路径至少 `qingjun`（清君侧/朝堂权臣/受禅）与 `qiyi`（举义/军心民心）；可用 `zongshi`/`lianying` 变体。`getPowerOverview().canAscend.paths` 给 UI。
- **继承人**：子嗣（player.children）、弟子/下属（可立）、宗室/养子（可选）；16 可立，18 可继位；未满 18 继位进入摄政（`isRegent`/`regentId`，成年后归政）或按引擎设计处理；无继承人→ending（国祚旁落/衣钵失传等）。
- **结局**：`state.v2.pendingEnding` 由 `abdicate`/玩家死亡/被废/亡国等触发；对象 `{ id, title, sub, text, conditionText?, grade, stats, dateLabel, kind:'bendi' }`；至少 8 个本纪结局（含 女帝/男帝/明君/暴君/废帝/亡国/掌门/盟主/权臣/归隐/闲散侠客/情缘归隐等）；`clearLongEnding(state)` 清除 `pendingEnding`。
- **翻车**：当权者/帝王低忠诚+高影响力 NPC 可能触发弹劾/逼宫/宫变/造反；`advanceMonth` 或事件产生；可被废/被迫退位/亡国（触发 ending 或 succession）；`favoritism`（提拔/偏心/冷落）影响忠诚；至少 4 类翻车事件/结局；不轻易 Game Over，但极端会。
- **换代**：`succession` 之后 `state.profile` 更新为新主角（姓名/性别/年龄/出身/继承关系）、`state.v2.player.generation++`、继承势力/皇位/茶肆/部分人脉；旧主角成为 NPC（存活退隐）或死亡；旧伴侣/旧部/旧敌成为新关系网；新主角称帝后全 NPC 忠诚重算。`state.v2.pendingSuccession` 可选；若自动切换需在返回值中给 UI 展示信息。
- **阅读/技能/升迁**：`govern` 提升 influence/leadership；`promote`/`recruit`/`designateHeir` 影响忠诚/嫉妒；NPC 自主升迁/贬黜/阶级流动在 sim 中体现。

### 4.5 存档
- `SAVE_KEY_V2 = 'wuxia-daily-save-v2'`；`saveV2(state, storage=globalThis.localStorage)` → boolean；`loadV2(storage)` → state|null（损坏/非法返回 null；缺省字段尽量补全；旧版 `yanyun-fusheng-save-v1` 可不迁移或返回 null）；`clearV2Save(storage)`。
- **Lead** 负责 app 的 persist/load 切到 v2；引擎只提供函数。

### 4.6 测试（logic 负责 `tests/wuxia.test.mjs`）
用 `node:test` + `node:assert/strict`；`node --test tests/wuxia.test.mjs` 全绿；并确保 `npm test`（旧 133 项 + 新项）全绿（Lead 会把脚本改为同时跑两个文件；logic 不要改旧测试）。覆盖：
- 创建：330 人、28 核心、8+ 出身、随机天赋/秘密；18+ 好感非 null、<18 好感 null；初始关系合法；无燕云/女帝日常名词。
- 月循环：动作耗精力；茶肆/行侠/修炼/风闻/休整；`advanceMonth` 24 个月人口 300+、有结婚/出生/死亡/升迁、风闻增长；自动过月/年龄 15/16/18/46、玩家年龄/生日。
- 好感/忠诚：未当权忠诚全 null；当权者仅权力关系有忠诚；称帝后全 NPC 有忠诚（含未成年）；失势/退位后规则；换代后重算；高好感低忠诚等事件。
- 恋爱：所有 18+ 可攻略（抽检不同性别/核心/居民）；未成年/近亲/同性；多伴侣；吃醋事件；表白/拒绝；同性求子→3 个月后出生、孩子 0 岁、模型 child、18 岁变 adult；孩子入谱。
- 人物自主：NPC-NPC 结婚/生子/死亡/阶级流动；同性/异性组合；人口维持。
- 权力/称帝/翻车/继承：入势力→当权者→忠诚；称帝→全忠诚；偏心/低忠诚→翻车；继承人立储→退位/身故→换代；无继承人结局；至少 8 个本纪结局可达（脚本/构造）。
- 风闻：初始/每月生成；看/查证/压下/添火；真伪揭示；吃瓜影响。
- 存档往返、损坏容错。
- 内容契约：全部核心/生成 NPC 的 `outfitKey` 在 portraits 支持列表内；（由 art 提供 key 列表；logic 可读 `portraits.js` 的 `OUTFIT_KEYS` 或约定）。

## 5. 美术契约（char-art）

`js/wuxia/portraits.js`：
```js
export const PORTRAIT_W = 96, PORTRAIT_H = 96;
export const OUTFIT_KEYS = [ 'commoner','scholar','merchant','official','general','sect','sect_leader','eunuch','doctor','storyteller','assassin','northerner','noble','royal','emperor','empress','disciple','prisoner','beggar','craftsman','captain',' Taoist?' ... ]; // >= 15 个身份
export function renderNpcPortrait(canvas, npc, opts = {}) {...} // 96×96 透明/深色底? 建议透明底，UI 提供相框底色；内部可画简洁背景? 不强制；角色居中半身
export function drawNpcPortrait(ctx, npc, opts = {}) {...}
```
- `npc` 可以是 `getNpcView` 的字段：`{id,name,gender,age,isCore,appearance,outfitKey,identity,factionId,traits,isEmperor,isRuler}`；缺失时从 id/seed 确定性回退，不抛错。
- **18 岁以下小孩模型**：头大身小、儿童/少年脸、无成人肩宽/胡须/胸甲；**18+ 大人模型**：成人头身；18 岁切换（由 age 判断）。可加 46+ 灰发/皱纹作为大人变体（不强制）。
- **身份服装**：不同 `outfitKey` 明显不同：皇室/帝王（龙袍/凤袍、冕冠/凤冠）、朝堂官服（乌纱、补子、品阶色）、将军/边军（甲胄、毛领）、门派（寒山剑派月白青/剑纹、弟子服）、掌门/盟主（礼服）、漕帮/商帮（短打/腰带）、医者（医袍/药囊）、说书人、刺客（夜行衣/面罩）、北境质子（异域皮裘/辫发）、世家公子/贵女、市井百姓/工匠/乞丐等；**小孩版身份服**（小皇子/小弟子/童装）。同一身份不同性别/年龄/配色/脸型有差异；核心 28 人有辨识度（发型/配色/配饰/痣/疤等）；居民程序化但有足够变化（不要千人一面）。
- 建议半身构图（头+肩+胸+身份服饰元素），96×96 像素画、低饱和墨色/青瓷/朱砂/赭石/月白/松绿/玄金；与现有 `characters.js`、`scenes.js` 同调色板；深色 UI 卡片上清晰可读（深墨描边/高光）。
- 自检页 `scripts/wuxia-portraits.html` + 截图 `assets/img/preview-people.png`：展示 28 核心 / 多身份男女 / 小孩 vs 大人 / 18 岁切换 / 不同肤色发色 / 至少 20 个身份服；用 Chrome 截图自查迭代。
- 性能：按 `(id/seed + ageModel + outfitKey + gender + age)` 缓存；330 人列表只渲染可见卡片（UI 负责），单次绘制 <3ms。不要使用外部图片。

## 6. UI 契约（ui）

`js/wuxia-ui.js`：
```js
export function initWuxiaUI(ctx) {}      // Lead 调用；ctx = { getState, persist, refresh, restartGame, toTitle, audio }
export function renderWuxiaTab(tab, state) {} // tab: 'life'|'people'|'gossip'|'power'；渲染到 #wx-life / #wx-people / #wx-gossip / #wx-power
```
- Lead 会添加容器：
  ```html
  <section class="view" data-view="longlife" hidden><div id="wx-life"></div></section>
  <section class="view" data-view="people" hidden><div id="wx-people"></div></section>
  <section class="view" data-view="gossip" hidden><div id="wx-gossip"></div></section>
  <section class="view" data-view="power" hidden><div id="wx-power"></div></section>
  ```
- UI 自己管理长卷内的弹窗/选择/结果/事件/继位/结局（自建 `#wx-overlay`/`#wx-toast`，样式在 `css/wuxia.css`，前缀 `.wx-`），不要依赖旧 modal 系统；但可复用现有设计语言（宣纸/墨色/朱砂/金线/像素字体）。Lead 的 `renderWuxiaTab` 会在切页/状态变化时调用；UI 自行绑定监听（在 init 时对四个容器做事件委托，避免重复绑定）。
- 交互流程：
  - 所有引擎调用后：`ctx.persist()`；需要刷新顶栏/左栏时 `ctx.refresh()`（Lead 的 renderAll 会重新调用当前 tab 的 renderWuxiaTab；UI 的 overlay 独立，不丢）；自己的弹窗可在关闭后调用 `renderWuxiaTab(currentTab, state)` 或依赖 ctx.refresh。
  - 长卷「起居」：月信息、精力、年龄/身份/势力、忠诚摘要；行动卡来自 `getLongLifeActions`；点击行动：无目标直接 `doMonthlyAction`；`needsTarget` 打开目标选择（npc/child，使用 `getAllNpcViews`）；结果弹窗；随后依次展示 `getPendingEvents`（选择→`resolveEvent`）；「下个月」→ `advanceMonth` → 月结弹窗（出生/死亡/婚配/风闻/事件）→ 待处理事件 → 若 `ending` 展示本纪结局；若 `succession` 展示继位弹窗（并继续新主角）；自动过月可选（保持简单：手动下个月即可，建议有「连续过 N 月」/自动？可选项）。若 `state.v2.pendingEnding` 存在且无弹窗，进入该 tab 时展示。
  - 长卷「人物」：头图、搜索/筛选（全部/核心/成年/未成年/势力/关系：伴侣、情人、暧昧、高好感、高忠诚、危险、关注）；卡片/列表（头像、姓名、年龄+小孩/大人标签、身份、势力、好感/忠诚徽标）；点击打开人物详情弹窗：大头像、年龄/身份/势力/出身/性情、好感/嫉妒/占有欲/安全感（成年）、忠诚（若显示，标明「权力关系」或「天下臣民」）、关系标签、子女/伴侣/师徒等、秘密（未解/已知）；动作按钮来自 `getNpcActions`；点击→`interactNpc`→结果+事件；人物志需支持 330 人流畅筛选（可简单分页或滚动），不要一次渲染 330 张复杂 DOM 卡（可用分页/虚拟化/限制 + 搜索）。
  - 长卷「风闻」：风闻卡（标题/正文/热度/真伪提示（查证后显示）/相关人物/来源月份），动作按钮来自 `getGossipList().actions`（围观/查证/压下/添火）；点击→`gossipAction`→结果+事件；可显示查证结果；未解决/已解决分组或筛选；风闻要像“吃瓜”，有可读性。
  - 长卷「家业」：玩家身份/势力/影响力/领导力/忠诚概况（规则 none/power/emperor、平均、危险人物）；势力列表（加入/接掌按钮，条件原因）；称帝卡片（条件与路径按钮，`ascendThrone`）；继承人卡片（`heirs`，立储/退位/传位）；本纪图鉴/结局；茶肆可在独立 tab；「当权者偏心」可通过人物详情「提拔」等动作；提示当前忠诚规则。
  - 结局/继位弹窗：结局显示标题、品评、属性/统计、按钮「重开新卷」→`ctx.restartGame()`；继位显示旧主→新主、代数、继承内容，按钮继续；若 `isRegent` 显示摄政提示。
  - 错误处理：`{ok:false, reason}` 用 toast/弹窗说明；不要静默。
- 视觉：与现有游戏一致（深墨背景、宣纸卡、朱砂印、金线、像素字体、马善政标题、人物像素头像）；响应式：1440×900、1280×800、390×844；移动端单列/可滚动；不要横向溢出；`prefers-reduced-motion` 兼容。不得改旧视图/旧弹窗样式（用 `.wx-` 前缀）。
- 性能：330 NPC 列表用分页（如每页 24/30）或筛选+“加载更多”；图片按需绘制；搜索输入防抖/即时；避免每次 render 重建大量监听（事件委托）。
- 可留 `scripts/wuxia-ui-preview.html` 用 mock state 预览（可选；如 UI 需要等 engine，可先用 mock；最终必须用真实 engine）。

## 7. Lead 集成步骤（概览）

1. 改名/去燕云（旧内容）→ 新标题《武侠的日常》/WUXIA DAILY；旧 14 日=入世卷；旧 6 结局=入世小传；旧“续写”桥接 `startChangjuan`。
2. 新角色创建：性别、随机命运签（`getCreationOptions/generateFate`）、经典签；入世卷仍用旧 `createInitialState` 扩展。
3. `index.html` 新增容器与 7 页签（长卷：起居/衣橱/茶肆/人物/风闻/家业/手札）；动态导航；旧页签在长卷的映射；`css/wuxia.css` 引入。
4. `app.js` 接入 `initWuxiaUI/renderWuxiaTab`、持久化切 `saveV2/loadV2`、长卷手札/旧茶肆适配、入世卷→长卷切换。
5. 测试：旧逻辑测试更新（改名）+ `tests/wuxia.test.mjs` + 新 `tests/e2e.mjs`（入世卷→长卷、人物/风闻/家业、恋爱/忠诚/称帝/换代、移动端）。
6. 发布：新仓库/Pages（如 `wuxia-daily`）或分支合并；旧版归档。

## 8. 验收与时间

- 先交付可玩闭环：**创建（随机侠客）→ 入世卷 14 日 → 入世卷终 → 长卷月回合（330 NPC/风闻/恋爱/吃醋/势力/当权者/称帝/继承人/换代）**。
- P1–P3 的核心逻辑与 UI 必须在本次目标内可用；28 核心角色的深度个人线、全部新场景/服饰、P4 内容可按剩余时间追加；不要为了 P4 牺牲 P1–P3 的可玩性与稳定性。
- 变更接口/字段：先发消息给 Lead 与 ui（共享工作区）；不要静默改名。
