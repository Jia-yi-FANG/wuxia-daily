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
            partners, lovers, ambiguous, children, heirId, generation, isRegent, regentId, formerLoyalty, flags, pregnant, kinIds, parentIds, exPartnerIds },
  log: [{ monthIndex, monthLabel, title, text, kind }],
  pendingEnding, pendingSuccession, endingHistory, createdAt, updatedAt,
}
```

- 旧入世卷字段（`day, phase, energy, silver, mood, martial, fame, chivalry, tea, outfit, owned, claimedChapters, bounties, log, pendingEnding...`）继续保留并复用；长卷日志同时写入旧 `state.log`。
- NPC 同时保留内部字段与视图（`getNpcView` / `getAllNpcViews`）；UI 只用视图与概览，不直接依赖 NPC 内部结构。
- 18 岁以下 `affection = null`、不可攻略；18 岁及以上成年 NPC 全部有 `affection`。`loyalty` 仅在当权（权力关系人）/称帝（全 NPC）/旧部冻结规则下非空。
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
| `advanceMonth(state)` | 月结：年龄/生日/成年/怀孕生产/自主婚育升迁死亡/玩家健康/翻车事件/风闻/开销/重置；返回 `{ok, summary, pendingEvents, ending?, succession?}` |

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
| `interactNpc(state, id, action, options?)` | 交谈/赠礼/约会/调情/结契/求子/分开/提拔/赏赐/冷落/收徒/立储；处理好感、吃醋、NPC 配偶反应、怀孕、忠诚/偏心、结果事件 |

规则摘要：
- 成年（≥18）且非直系血亲 → 可攻略；未成年/近亲只可交谈、赠礼、收徒等。
- 结契不限性别；可多位伴侣；高占有欲 + 已有 2 位伴侣时会拒绝第三位。吃醋按好感/名分/占有欲/安全感触发，达到阈值生成事件（试探/冷战/下毒/私奔/情杀未遂等）。
- `askChild`：需伴侣；任意性别组合以「同心契 + 并蒂丹」生育；3 个月后生产；孩子 0 岁入谱（小孩模型、无好感），18 岁自动成年。
- 提拔/赏赐/冷落：仅当权者（当权或帝王）对权力关系人可用；赏罚会改变本人及同权力圈其他人的忠诚（偏心代价）。

## 势力 / 称帝 / 立储 / 退位 / 结局

| 导出 | 说明 |
|---|---|
| `getPowerOverview(state)` | 玩家权位/忠诚规则/平均忠诚/危险人物；9 个势力的加入/接掌条件；`canAscend`（清君侧/举义/宗室三路径）；继承人列表；本纪图鉴；`canAbdicate` |
| `joinFaction(state, factionId)` | 按 `joinReq` 入门（名望/武学/侠义/银两等）；已有势力/已当权不可 |
| `seekLeadership(state, factionId)` | 需本势力成员并满足 `seekReq`；成为掌门/帮主/盟主/军帅/权臣等；旧主让位；初始化/重算权力关系忠诚 |
| `ascendThrone(state, pathId)` | `qingjun`（需当权或入朝堂 + 名望/侠义）、`qiyi`（侠义/武学）、`zongshi`（宗室旁支 + 名望）；基础影响力≥60、领导力≥50；称帝后全 NPC 忠诚，旧帝为太上皇/废帝 |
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
node --test tests/wuxia.test.mjs   # 19 组 / 引擎、内容、创建、月循环、关系、势力、称帝、翻车、继承、存档
npm test                           # 旧 133 + 新 19 = 152 组
npm run test:e2e                   # 浏览器 50 项检查（封面/创建/入世/长卷/人物/风闻/家业/称帝注入/移动端）
```

- 24 个月模拟（seed 424242）：人口稳定 300+；出生/死亡/婚配/升迁/贬黜/风闻均发生；核心人物低死亡率保留。
- 浏览器验收截图：`assets/img/e2e/`（本地生成，gitignore）；展示图：`assets/img/showcase/`、`assets/img/preview-people.png`。
