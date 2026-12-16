# 《武侠的日常》v2 · 长卷引擎 API

> 模块：`js/wuxia/engine.js`（纯逻辑、无 DOM）｜内容：`js/wuxia/content.js`｜头像：`js/wuxia/portraits.js`  
> 状态：在主游戏 state 上增量扩展；存档键 `wuxia-daily-save-v2`。实现与测试见 `tests/wuxia.test.mjs`。

## 状态结构

```js
state.profile = { gender, age, birthMonth, originId, originName, traits:[{id,name,desc,kind}], secret:{id,name,desc}, initialRelationIds, initialRelations, fateSeed }
state.stage = 'rushi' | 'changjuan'
state.v2 = {
  version: 2, started, monthIndex, age, birthMonth, energy, maxEnergy, restUsedThisMonth, rngState, seed,
  world: { npcs, nextNpcId, factions, gossip, pendingEvents, emperorId, emperorHistory, flags, deaths, births, marriages, gossipSeq, eventSeq },
  player: { factionId, factionName, rank, rankTitle, isRuler, rulerTitle, isEmperor, emperorTitle, influence, leadership, health,
            properties, partners, lovers, ambiguous, children, heirId, generation, isRegent, regentId, formerLoyalty, flags, pregnant, kinIds, parentIds, exPartnerIds },
  log: [{ monthIndex, monthLabel, title, text, kind }],
  pendingEnding, pendingSuccession, endingHistory, createdAt, updatedAt,
}
```

- 旧入世卷字段（`day, phase, energy, silver, mood, martial, fame, chivalry, tea, outfit, owned, claimedChapters, bounties, log, pendingEnding...`）继续保留并复用；长卷日志同时写入旧 `state.log`。
- NPC 同时保留内部字段与视图（`getNpcView` / `getAllNpcViews`）；UI 只用视图与概览，不直接依赖 NPC 内部结构。
- 18 岁以下 `affection = null`、不可攻略；18 岁及以上成年 NPC 全部有 `affection`。`loyalty` 仅在当权（权力关系人）/称帝（全 NPC）/旧部冻结规则下非空。
- 玩家 `flags.onboarded` 记录是否已看过三步上手；`flags.routeBonds[npcId]` 记录已完成的个人线终章印记；`properties` 为已置办产业 id 数组。
- 换代后旧主角转为 NPC（`flags.formerPlayer`，活着为太上皇/太后/太上掌门/隐居长者，身故为故人）；继承人 NPC 标记 `flags.isPlayerAvatar` 并从人物志/自主模拟中隐去。

## 创建 / 阶段 / 时间

| 导出 | 说明 |
|---|---|
| `getCreationOptions()` | 性别、10 出身、12 天赋、8 心结、10 秘密；另含 `flaws` |
| `generateFate(seed?)` | 确定性命运签：性别/年龄/出身/2 天赋/心结/秘密/旧识（含 `initialRelations` 名称与关系） |
| `createV2State({name,gender,originId,traitIds,flawId,secretId,initialRelationIds,seed})` | 旧入世卷状态 + profile + 长卷世界（开局 330 人 = 28 核心 + 302 居民）；`stage='rushi'` |
| `startChangjuan(state)` | 进入长卷：`started=true`、精力 16、初始 5 条风闻；幂等 |
| `getMonthInfo(state)` | 月信息：`monthIndex, year, month, label, season, energy, maxEnergy, restUsed, stage` |
| `getLongLifeActions(state)` | 8 项月行动：`train, teahouse, chivalry, social, melon, govern, family, rest`（含可用性与原因） |
| `doMonthlyAction(state, id, payload)` | 执行行动；`social` 需 `npcId`，`family` 需 `childId/npcId`；返回 `{ok,title,text,deltas,relationDeltas,pendingEvents}` |
| `advanceMonth(state)` | 月结：年龄/生日/成年/怀孕生产/自主婚育升迁死亡/玩家健康/升迁/翻车与狗血事件/风闻/产业收益与开销/重置；返回 `{ok, summary, pendingEvents, ending?, succession?}`；`summary` 新增 `rankUps, propertyIncome, netSilver` |

## 事件 / 风闻

| 导出 | 说明 |
|---|---|
| `getPendingEvents(state)` | 待选择事件：`{id,title,text,kind,aboutIds,choices:[{label,hint,outcomeText,effects}]}` |
| `resolveEvent(state, eventId, choiceIndex)` | 应用选择；可触发 `ending` / `succession`；返回结果与文案 |
| `getGossipList(state)` | 风闻列表：真伪/查证/热度/相关人/动作；`actions: watch, verify, suppress, fan` |
| `gossipAction(state, id, action)` | 围观/查证（精力 1 + 银两 10/已解）/压下（精力 1 + 银两 25）/添火（精力 1；热 ≥80 触发发酵事件） |

## 人物与互动

| 导出 | 说明 |
|---|---|
| `getAllNpcViews(state)` / `getNpcView(state,id)` | 人物志视图：年龄/小孩大人模型/身份/服饰/好感/嫉妒/占有欲/安全感/信任/忠诚规则/关系/秘密/是否近亲/是否可攻略等；排除玩家头像 |
| `getNpcActions(state,id)` | 可用动作：`talk, gift, date, flirt, propose, askChild, breakup, promote, reward, coldShoulder, recruit, designateHeir`（含成本/原因） |
| `interactNpc(state, id, action, options?)` | 交谈/赠礼/约会/调情/结契/求子/分开/提拔/赏赐/冷落/收徒/立储；处理好感、吃醋、NPC 配偶反应、怀孕、忠诚/偏心、结果事件；自动记录相遇/相知/心动/定情/同心等情分里程碑 |

规则摘要：
- 成年（≥18）且非直系血亲 → 可攻略；未成年/近亲只可交谈、赠礼、收徒等。
- 结契不限性别；可多位伴侣；高占有欲 + 已有 2 位伴侣时会拒绝第三位。吃醋按好感/名分/占有欲/安全感触发，达到阈值生成事件（试探/冷战/下毒/私奔/情杀未遂等）。
- `askChild`：需伴侣；任意性别组合以「同心契 + 并蒂丹」生育；3 个月后生产；孩子 0 岁入谱（小孩模型、无好感），18 岁自动成年。
- 提拔/赏赐/冷落：仅当权者（当权或帝王）对权力关系人可用；赏罚会改变本人及同权力圈其他人的忠诚（偏心代价）。

## 势力 / 称帝 / 立储 / 退位 / 结局

| 导出 | 说明 |
|---|---|
| `getPowerOverview(state)` | 玩家权位/忠诚规则/平均忠诚/危险人物；`player.career`（当前阶/下一阶/影响力与领导力门槛）；9 个势力的加入/接掌条件；`canAscend`（清君侧/举义/宗室三路径，基础影响力≥55、领导力≥45）；继承人列表；本纪图鉴；`properties`（4 处产业/已购/可否购买）、`propertyIncome`、`monthlyExpense`；`canAbdicate` |
| `joinFaction(state, factionId)` | 按 `joinReq` 入门（名望/武学/侠义/银两等）；已有势力/已当权不可 |
| `seekLeadership(state, factionId)` | 需本势力成员并满足 `seekReq`；成为掌门/帮主/盟主/军帅/权臣等；旧主让位；初始化/重算权力关系忠诚 |
| `ascendThrone(state, pathId)` | `qingjun`（需当权或入朝堂 + 名望≥40 或侠义≥35）、`qiyi`（侠义≥45 或武学≥55）、`zongshi`（宗室旁支/宗室遗脉 + 名望≥35）；基础影响力≥55、领导力≥45；称帝后全 NPC 忠诚，旧帝为太上皇/废帝 |
| `designateHeir(state, npcId)` | 子嗣≥16 / 亲传弟子 / 宗室 / 下属；16 可立，18 可继位；未满 18 继位进入摄政 |
| `abdicate(state)` | 主动退位：只传位给已立继承人；未立储则落笔本纪（国祚旁落/衣钵失传/归隐/情缘归隐） |
| `clearLongEnding(state)` / `clearLongSuccession(state)` | 清除待展示本纪结局/继位标记 |

- 身故/退位时：已立储或（身故时）有合格继承人 → 自动换代并返回 `succession`；旧主角转为 NPC，继承皇位/势力/茶肆/部分人脉；新主重新计算忠诚；无继承人 → 本纪结局。
- 翻车事件（弹劾/逼宫/宫变/举义/行刺/情人反水）由低忠诚 + 高影响力/军权 NPC 在月结触发；事件选项可导致 `downfall: deposed|conquest|impeach|abdicate`，失势清空全 NPC 忠诚并另立新帝/新主。
- 16 个本纪结局：女帝/男帝/一代明君/暴君/废帝/亡国之君/国祚旁落/一代掌门/武林盟主/权倾朝野/一方霸主/衣钵失传/落拓江湖/归隐江湖/闲散侠客/情缘归隐；已达成记入 `state.v2.endingHistory` 与图鉴。

## 存档

| 导出 | 说明 |
|---|---|
| `SAVE_KEY_V2` | `'wuxia-daily-save-v2'`（同时从 content 导出） |
| `saveV2(state, storage?)` | JSON 写入；返回 boolean |
| `loadV2(storage?)` | 校验结构；损坏/非 v2/旧 v1 存档返回 null |
| `clearV2Save(storage?)` | 删除 v2 存档 |

## 测试

```bash
node --test tests/wuxia.test.mjs   # 27 组 / 引擎、内容、创建、月循环、关系、势力、称帝、翻车、继承、存档、个人线、偶遇、狗血、产业、重平衡
npm test                           # 旧 133 + 新 27 = 160 项
npm run test:e2e                   # 浏览器 99 项检查（封面/创建/入世/长卷/人物/个人线/风闻/家业/升迁与营生/7 场景/两轮偶遇/成就/移动端/快捷入口）
npm run test:storage               # IndexedDB 存档专项 86 项（IDB 主存/LS 回退/迁移/清 LS 恢复/降级）
```

- 24 个月模拟（seed 424242）：人口稳定 300+；出生/死亡/婚配/升迁/贬黜/风闻均发生；核心人物低死亡率保留。
- 个人线 7 条 × 4 幕全量走通、逐幕好感门槛与终章印记校验；新场景 32 组相位/天气渲染非空。
- 浏览器验收截图：`assets/img/e2e/`（本地生成，gitignore）；展示图：`assets/img/showcase/`、`assets/img/preview-people.png`、`assets/img/scenes/`。


## P0–P2 优化批次新增 API（2026-12-17）

> 对应 `docs/OPTIMIZATION-P0-P2.md`。玩家身份服饰见 `js/wuxia/player-look.js`；IndexedDB 见 `js/wuxia/storage.js`。

### 上手引导与重平衡

| 导出 | 说明 |
|---|---|
| `needsOnboarding(state)` | 长卷已开启且 `player.flags.onboarded !== true` 时为 true；首次起居页显示「三步上手」 |
| `completeOnboarding(state)` | 幂等标记已上手；玩家走一走/翻月/切到其他页签时自动完成 |
| `FACTION_RANK_REQS`（content） | 势力内自动升迁门槛：影响力/领导力 18/15 → 30/24 → 42/34；月结自动升迁，`rankTitle` 沿势力阶梯变化 |
| `PROPERTIES` / `PROPERTY_MAP`（content） | 4 处产业：州桥小铺 120/月入 10、听雨茶山 240/20、汴河船股 380/32、城南别院 520/42 |
| `buyProperty(state, propertyId)` | 一次性付清银两置产；每处限购一次；返回 `{ok,title,text,deltas,propertyId,propertyIncome}` |

重平衡要点：基层理政 +3 影响力/+2 领导力（二阶以上 +4/+3）；当权 +4/+3；称帝 +5/+4；势力入门/接掌与称帝门槛整体下调；月结新增自动升迁与 `summary.rankUps`。

### 个人线（7 位核心角色 × 4 幕）

内容：`js/wuxia/routes.js` 的 `PERSONAL_ROUTES`（裴照野 / 顾青岚 / 沈砚舟 / 苏晚棠 / 柳惊鸿 / 萧云绮 / 宋知微；每线 4 幕，好感门槛 20/35/55/75，每幕 2–3 个选择）。

| 导出 | 说明 |
|---|---|
| `PERSONAL_ROUTES` | 纯数据：`{id,npcId,name,tagline,endingLabel,chapters:[{id,title,require,text,choices:[{id,label,hint,outcome,effects}]}]}` |
| `getNpcRoute(state, npcId)` | 个人线摘要：章节进度、`canStart`/`reason`、`nextIndex`/`nextTitle`、`endingLabel`、`done`；无个人线返回 null。`getNpcView` 中亦带 `route` |
| `startNpcRoute(state, npcId)` | 返回下一幕正文与选择（不落状态）；未解锁/已完/非成年等返回 `{ok:false,reason}` |
| `resolveNpcRoute(state, npcId, chapterIndex, choiceIndex)` | 应用选择效果、记录进度/选择/终章印记；终章写入 `player.flags.routeBonds[npcId]` 与 `soulbond` 里程碑；返回标准结果对象 + `route` |

- 每幕按顺序解锁；未到好感门槛不可跳幕；终章后 `route.done=true`，`endingLabel` 作为个人线印记（如「关山共月」）。成就图鉴新增「个人线」分类。

### 情分里程碑

- `getNpcView` 新增 `milestones`（已达成：`met, acquaintance, ambiguous, lover, partner, soulbond, child`，含 `monthLabel`）与 `relationshipSteps`（初识/相知/心动/定情/同心/个人线终章；`done/isNext/monthLabel`）。
- 触发：相遇、好感 25/55/75、结契、抢婚/旧情复燃、个人线终章、共同子女出生；关键节点写入长卷日志。

### 多轮偶遇

| 导出 | 说明 |
|---|---|
| `getEncounterTones()` | 三种开口：`warm` 温言问好 / `probe` 试探来意 / `jest` 打趣两句 |
| `encounterTalk(state, npcId, toneId)` | 第一轮：按 NPC（7 位核心有专属台词）生成回应，返回 `text/followups/deltas/relationDeltas/route`；每月首次给信任/好感/心情；不耗精力 |
| `encounterFollowup(state, npcId, toneId, followupId)` | 第二轮：`listen/share/invite/ask/backoff/joke/laugh/banter/chat`（未成年无 `invite`），返回收束文案、数值变化、`route` 与日志；每 NPC 每月首次生效 |

- 偶遇轮次不额外扣精力；`四处走走` 仍耗 1 精力。未成年仅获得信任/心情，好感始终为 null。个人线可解锁时，偶遇弹窗直接显示「听TA说心事」。

### 狗血事件池

| 触发 | 条件 | 说明 |
|---|---|---|
| `dogblood_banquet` 修罗场 | ≥2 位伴侣/情人/暧昧对象 | 宴会同桌争风：护一人 / 端水 / 当众给名分（可当场结契）/ 借醉离席 |
| `dogblood_forced_marriage` 逼婚 | 非伴侣的高好感对象（≥55）且未婚配 | 抢婚（结为同心侣）/ 暗中退婚 / 让TA自己选 / 忍痛放手 |
| `dogblood_old_lover` 旧爱归来 | 有旧爱（`exPartnerIds`）且有现任情缘 | 旧情复燃 / 划清界限 / 给钱安置 / 交给现在的人定夺 |
| `dogblood_power_couple` 枕边风/外戚干政 | 当权或已称帝 + 有伴侣 | 秉公查办 / 护短（撮合风闻）/ 私下敲打 |

- `maybePushDogbloodEvent(state, {force?, type?})`：月结按冷却（2 个月）与 62% 概率触发；`force/type` 供测试；同一月只保留一个狗血事件。事件 kind 为 `dogblood`，会与吃醋/交叉/翻车事件共同进入待处理队列。
- 新增效果字段 `makePartner: npcId`（仅事件/个人线效果使用，需满足成年/非近亲/玩家成年）。

### 玩家身份服

- 模块：`js/wuxia/player-look.js`
  - `getPlayerIdentityKey(state)`：入世卷/布衣返回 null；入势力、升迁、当权、称帝后按势力类型与品阶返回身份服 key。
  - `getPlayerLook(state)`：返回 `{identityKey,label,outfit,source:'identity'|'wardrobe',isIdentity}`。长卷场景立绘、偶遇主角立绘、左栏立绘与衣装名均使用此结果；未入势力时回退衣橱自选衣装。
  - 映射：入朝堂→文官朝服；寒山/武林盟→弟子服/高阶门派服；朔方军→士卒/甲胄；金吾卫→捕快/劲装；漕帮→短打；商会→锦袍；药王谷→医者；北境→皮裘；当权按势力类型（掌门礼服/军帅甲胄/官服等）；称帝→男帝/女帝冕服。

### 新场景

- 长卷场景由 5 处增至 **7 处**：`tea` 听雨茶肆、`street` 州桥街市、`nightmarket` 州桥夜市、`bamboo` 寒山竹林、`clinic` 回春堂、`training` 演武场、`frontier` 朔方关。
- `js/scenes.js` 新增 `drawNightmarket` / `drawClinic`；NPC 场景映射补充夜市/医馆规则与按 id 确定性补入居民，保证两处有人气。

### IndexedDB 存档

- 模块：`js/wuxia/storage.js`；DB `wuxia-daily` v1 / store `saves` / key `wuxia-daily-save-v2`。
- 主存档写 IndexedDB，`localStorage` 保留为同步镜像与降级回退；启动先同步读 LS 保证首屏，再异步比较 IDB 与 LS 的 `updatedAt`，取更新者并迁移。
- API：`openSaveDb/loadIdbSave/saveIdbState/clearIdbSave/loadBestSave/getIdbMeta/normalizeV2State/canSaveV2State`；所有 API 不 reject；处理打开超时/阻塞、坏记录、版本不符、Quota、串行写队列。
- `app.js`：`persist` 异步双写（LS 成功立即成功，LS 失败等 IDB 结果）；防抖 160ms 合并写入；`beforeunload` 同步写 LS 并尽力 flush IDB；续前缘复用解析 Promise。
