# 《燕云浮生录》v1 开发规格 · SPEC（历史归档）

> **归档说明（2026-12-17）**：本文档是旧版《燕云浮生录》（v1）的开发规格，仅作历史记录保留；其中「燕云」等名词只存在于旧版归档语境，现行作品为《武侠的日常》v2，请以根目录 `README.md`、`docs/WUXIA-DAILY-DESIGN.md`、`docs/V2-CONTRACT.md`、`docs/V2-ENGINE-API.md` 与 `docs/VERIFICATION.md` 为准。

> **实现后修订（以代码与 README 为准）**
> - 服饰实际为 **31 件**（衣袍 8 + 外氅 6 + 发冠 6 + 面饰 5 + 兵刃 6）；SPEC 原文「30 件」为算术笔误，实现保留全部 31 个规格 id，收藏总数显示 X / 31。
> - 正文字体最终采用 **LXGW WenKai Screen（霞鹜文楷屏幕阅读版）**：原拟用的 ZCOOL XiaoWei 字体文件中「回」等字形为坏字形（渲染成黑块），已弃用；标题仍用 Ma Shan Zheng，小标签仍用 Fusion Pixel。
> - 最终 UI 的茶席、悬赏、日终、结局等呈现细节在遵循契约的前提下做了润色；E2E 见 `tests/e2e.mjs`（81 项），数值/规则单测见 `tests/logic.test.mjs`（133 项）。
> - 其余契约（数据 id、函数导出、公式、结局阈值）均按本规格实现。


> 中国武侠像素风人生经营换装游戏。原创设定，服装审美取法宋制武侠与《燕云十六声》的克制、层叠、写意气质；不使用任何他人素材、Logo 或角色。

## 1. 产品一句话

你是初回汴京的年轻掌柜，继承州桥边一间「听雨茶肆」。在十四日浮生里，穿衣、开张、练剑、行侠、赴约——把日子过成你想要的那一卷江湖。

- 卷名：第一幕「汴京烟雨」，14 日。第 14 日结束触发结局评定；可「续写浮生」继续自由经营，或重开一卷。
- 核心循环：选择地点 → 消耗体力与一个时辰行动 → 属性/银两/茶肆成长 → 换装改变「风华」与茶肆「衣品相合」→ 经营茶肆赚银两 → 购买衣饰/升级茶肆/完成悬赏与浮生卷 → 第 14 日结局。
- 每日四个时辰：晨、午、暮、夜。每个行动消耗 1 时辰；夜尽则日终结算、进入次日（体力回满，扣除房钱柴火，刷新悬赏）。
- 美术：低分辨率像素场景 + 分层像素人物 + 宋式水墨/宣纸/朱砂/描金界面；字体为自托管开源字体（Ma Shan Zheng 题字、ZCOOL XiaoWei 正文、Fusion Pixel 12px 像素 UI）。

## 2. 目录与分工（写入范围）

所有路径相对 `/Users/jay/Desktop/游戏`。

| 负责人 | 文件 | 内容 |
|---|---|---|
| Lead | `index.html`, `css/*`, `js/app.js`, `js/audio.js`, `README.md`, `tests/e2e.mjs` | 页面骨架、视觉、全部视图、交互、音效、整合与验收 |
| Logic | `js/data.js`, `js/game.js`, `tests/logic.test.mjs` | 全部数据/文案、纯游戏逻辑、存档、单元测试 |
| 角色美术 | `js/characters.js`, `assets/img/preview-character.png` | 分层像素人物渲染器与角色预览图 |
| 场景美术 | `js/scenes.js`, `assets/img/preview-scenes.png` | 像素场景/封面绘制与预览图 |

- 不要改动他人负责的文件。共享目录里可读任何文件。
- 字体、`package.json`、`server.mjs` 已由 Lead 建好。本地服务：`node server.mjs`（默认 `http://127.0.0.1:4173`）。`playwright-core` + 本机 Chrome 可用于截图：见 §7。
- 所有 JS 为原生 ES Module，无构建步骤，无外部运行时依赖。必须能在现代 Chrome 直接运行。
- 文案使用简体中文。风格：清雅、克制、有画面感，带一点江湖气；不要网文腔、不要玩梗、不要英文夹杂（专有名词/UI 点缀除外）。

## 3. 数据与逻辑契约

`js/data.js` 为纯数据模块（可含少量纯函数常量），`js/game.js` 负责状态与规则，二者都不触碰 DOM/localStorage（存档通过注入的 storage 参数）。`js/app.js` 只通过下列导出与游戏交互。

### 3.1 状态结构（`createInitialState`）

```js
state = {
  version: 1,
  name: '沈听澜',              // 1-8 字，trim 后；空则默认
  originId: 'origin_scholar',  // origin_scholar | origin_border | origin_merchant
  title: '书香遗脉',            // 初始为出身名；可随结局/阶段变化（非必须）
  day: 1,                      // 1-based
  phase: 0,                    // 0晨 1午 2暮 3夜
  silver: 120,                 // 起始基础 120 + 出身加成
  energy: 100,                 // 0-100
  mood: 70,                    // 0-100
  martial: 12,                 // 武学 0-100
  fame: 6,                     // 名望 0-100
  chivalry: 8,                 // 侠义 0-100
  tea: {
    level: 1,                  // 1-3
    ambience: 1,               // 1-5
    fame: 10,                  // 茶肆声望 0-100（基础 10 + 出身加成）
    openedToday: false,
    setup: { menuId: 'tea_cloud', pricingId: 'fair', eventId: 'storytelling' },
    totalSessions: 0,
    totalRevenue: 0,
  },
  today: {                     // 日终结算用，每日重置
    teaRevenue: 0, teaCustomers: 0, teaSessions: 0,
    silverStart: 120,          // 当日开始时的银两
  },
  outfit: { robe:'robe_ink', cloak:'cloak_ink', hair:'hair_pony', face:'face_none', weapon:'weapon_sword', dye:'dye_none' },
  owned: { robe:[...], cloak:[...], hair:[...], face:[...], weapon:[...], dye:[...] }, // 初始拥有见 STARTER_OWNED
  unlockedLocations: ['tea','street','training','bamboo'], // 燕云关由 ch5 解锁
  location: 'tea',
  claimedChapters: [],         // 已领取章节 id，如 ['ch1']
  bounties: [],                // 今日悬赏实例：[{ ...template, done:false }]
  log: [],                     // [{ day, phaseName, kind, text }], 最新在前或后均可（UI 约定最新在前由 Lead 处理，engine 统一 push 到末尾，上限 80 条）
  pendingEnding: null,         // 待展示的结局对象
  lastEnding: null,            // 最近一次结局对象（手札/图鉴用）
  endingSeen: false,
  endingHistory: [],           // 已达成结局 id（去重）
  settings: { sound: true },
  createdAt: 0, updatedAt: 0,  // 时间戳（ms）
}
```

- 出身：
  - `origin_scholar` 书香遗脉：银两 +30、名望 +8、心情 +8。
  - `origin_border` 边关遗孤：武学 +10、侠义 +8、名望 +2。
  - `origin_merchant` 市井掌柜：银两 +70、茶肆声望 +8、心情 +4。
- 初始日志一条：「你带着一纸地契回到汴京。听雨茶肆的旧匾在晨光里微微发亮。」
- 初始悬赏为 `getDailyBounties(1, false)`。

### 3.2 数据表（`js/data.js` 导出）

必须导出以下命名，字段与 id 严格一致。文案可自行润色，但不得改 id、数值倾向与语义。`★` 表示核心契约。

- `TITLE = '燕云浮生录'`，`TAGLINE = '一念江湖 · 半生烟火'`，`SUBTITLE = 'TALES OF YANYUN'`，`VOLUME_NAME = '第一幕 · 汴京烟雨'`，`CHAPTER_DAY_LIMIT = 14`。
- `STORY_INTRO`: 4 段开场白（每段 1-2 句，第二人称）。
- `START_DATE = { year: 3, month: 3, day: 7 }`（景和三年 三月初七）。
- `PHASES`: `[{id:'morning',name:'晨',time:'卯时',hint:'晨光初透，炉火初燃'}, {id:'noon',name:'午',time:'午时',...}, {id:'dusk',name:'暮',time:'酉时',...}, {id:'night',name:'夜',time:'子时',...}]`。
- `WEATHER`: 以 id 为键的对象：`sunny` 晴（teaBonus +2）、`rain` 细雨（+1）、`wind` 风起（-1）、`snow` 小雪（0）；每项 `{id, name, desc, teaBonus}`。desc 为一句今日风闻式提示，如「日头正好，州桥上游人如织，茶客怕是要多上几成。」。
- `WEATHER_BY_DAY`: 14 个天气 id：`['sunny','rain','sunny','wind','rain','sunny','snow','wind','sunny','rain','sunny','snow','wind','sunny']`；第 15 日起循环取用。
- `LOCATIONS`: 按序 `tea` 听雨茶肆（seal 茶，scene tea）、`street` 州桥街市（市，street）、`training` 演武场（武，training）、`bamboo` 寒山竹林（竹，bamboo）、`frontier` 燕云关（关，frontier）。字段 `{id, name, seal, sub, desc, scene}`；frontier 另带 `lockedText`。
- `SLOT_META`: `{robe:{name:'衣袍',seal:'袍'}, cloak:{name:'外氅',seal:'氅'}, hair:{name:'发冠',seal:'冠'}, face:{name:'面饰',seal:'面'}, weapon:{name:'兵刃',seal:'刃'}, dye:{name:'染坊',seal:'染'}}`。
- `DYES`（8）：`dye_none` 原色、`dye_ink` 墨青 (#3f5960)、`dye_cinnabar` 朱砂 (#b5442c)、`dye_moon` 月白 (#e6e0cf)、`dye_gold` 玄金 (#c8a15a)、`dye_pine` 松绿 (#5a7355)、`dye_violet` 绛紫 (#7b4f6a)、`dye_ash` 烟灰 (#7e827c)。每项 `{id, name, desc, color, colorAlt?}`；`dye_none` 的 `color` 可用 `#c9a66b` 作示意。全部初始可用。
- 服装 `WARDROBE = {robe:[...], cloak:[...], hair:[...], face:[...], weapon:[...]}`。每件：`{id, slot, name, desc, charm, tags, price, unlock, colors:{main, accent}}`。
  - `tags` 取值仅限：`清雅`、`华贵`、`侠气`、`烟火`、`隐逸`。
  - `unlock`：`{type:'start'}`（初始拥有）、`{type:'shop'}`（可购买，`price>0`）、`{type:'fame', minFame:30}`（名望达标后可购买）、`{type:'chapter', chapterId:'ch2'|'ch4'|'ch5'}`（奇遇所得，不可购买，由章节奖励发放）。
  - 清单、数值、价格、解锁如下（`charm` 为风华贡献；`colors` 供 UI 色卡使用）：

**ROBES 衣袍**
| id | 名称 | charm | tags | price | unlock | 外观关键词（供美术） |
|---|---|---|---|---|---|---|
| robe_ink | 墨染青衫 | 8 | 清雅, 侠气 | 0 | start | 墨青交领长衫，月白内领，青瓷束腰，窄袖，书卷侠气 |
| robe_bamboo | 竹影素衣 | 9 | 清雅, 隐逸 | 0 | start | 月白/浅青长衫，竹青滚边与腰带，清瘦飘逸 |
| robe_rain | 烟雨绯衣 | 13 | 华贵, 清雅 | 120 | shop | 绯红织金外衫，月白内衬长裙，宽袖，金色滚边 |
| robe_merchant | 听雨掌柜 | 10 | 烟火, 清雅 | 90 | shop | 赭石短袄、米白内衬、墨绿围裳/围裙，袖口挽起，利落 |
| robe_night | 夜行玄衣 | 12 | 侠气, 隐逸 | 140 | shop | 玄黑窄袖劲装，靛青腰带，束腕，暗纹 |
| robe_armor | 燕云玄甲 | 16 | 侠气, 华贵 | 0 | chapter ch5 | 玄铁鳞甲+赭红战袍，肩甲，护腕，边关霜色 |
| robe_gold | 金缕华服 | 18 | 华贵 | 220 | fame(30) | 玄黑锦袍，金线云鹤纹，金玉腰带，宽袖，流光 |
| robe_white | 雪落白裘 | 15 | 清雅, 隐逸 | 180 | shop | 霜白厚袍，冰蓝内衫，白毛领，银线暗纹 |

**CLOAKS 外氅**
| id | 名称 | charm | tags | price | unlock | 外观关键词 |
|---|---|---|---|---|---|---|
| cloak_none | 不披 | 0 | - | 0 | start | 无 |
| cloak_ink | 玄色短氅 | 4 | 侠气, 隐逸 | 0 | start | 炭黑短披风，青灰里衬，下摆利落 |
| cloak_bamboo | 青竹氅 | 7 | 清雅, 隐逸 | 0 | chapter ch2 | 淡青长氅，竹叶暗纹，轻薄飘逸 |
| cloak_crimson | 朱砂披风 | 9 | 华贵, 侠气 | 110 | shop | 朱红长披风，金边，肩部微蓬，飒爽 |
| cloak_white | 雪狐裘 | 10 | 华贵, 清雅 | 130 | shop | 雪白毛领长裘，冰蓝里衬，蓬松华贵 |
| cloak_grey | 远山灰氅 | 6 | 隐逸, 清雅 | 80 | shop | 灰蓝长氅，连帽/高领，低调远行感 |

**HAIRS 发冠**（决定发型 + 头饰；发色为深墨黑带微棕高光）
| id | 名称 | charm | tags | price | unlock | 外观关键词 |
|---|---|---|---|---|---|---|
| hair_bun | 束发玉冠 | 2 | 清雅 | 0 | start | 高束发髻，玉冠/玉簪，鬓角干净，几缕碎发 |
| hair_pony | 高马尾 | 2 | 侠气 | 0 | start | 高马尾垂至肩背，银环束发，少年意气 |
| hair_loose | 半披长发 | 4 | 清雅, 华贵 | 40 | shop | 半束半披长发，素银流苏发簪 |
| hair_hat | 斗笠 | 3 | 隐逸, 侠气 | 50 | shop | 宽檐竹编斗笠压眉，低头可见半张脸 |
| hair_phoenix | 金凤步摇 | 6 | 华贵 | 90 | shop | 高髻，金凤衔珠步摇，两侧垂珠流苏 |
| hair_braid | 边关辫发 | 4 | 侠气, 隐逸 | 50 | shop | 侧编发辫，红绳/铜珠，额前碎发，塞北感 |

**FACES 面饰**
| id | 名称 | charm | tags | price | unlock | 外观关键词 |
|---|---|---|---|---|---|---|
| face_none | 素面 | 0 | - | 0 | start | 无 |
| face_veil | 烟纱半掩 | 3 | 隐逸, 清雅 | 30 | shop | 月白半透明轻纱掩住口鼻，只露眉眼 |
| face_mask | 玄铁半面 | 5 | 侠气, 隐逸 | 0 | chapter ch4 | 半块玄铁覆面，暗红/旧金錾纹，露一只眼 |
| face_mark | 花钿 | 4 | 华贵, 清雅 | 25 | shop | 额间朱砂花钿，眼尾淡红，眉心一点 |
| face_scar | 剑痕 | 2 | 侠气 | 35 | shop | 眉骨至颧骨一道浅疤，目光更冷 |

**WEAPONS 兵刃**
| id | 名称 | charm | tags | price | unlock | 外观关键词 |
|---|---|---|---|---|---|---|
| weapon_none | 空手 | 0 | - | 0 | start | 无 |
| weapon_sword | 青锋剑 | 4 | 侠气, 清雅 | 0 | start | 右手持/侧悬三尺直剑，青锋，青瓷剑穗 |
| weapon_saber | 雁翎刀 | 6 | 侠气 | 80 | shop | 弧背雁翎刀，铜环刀首，赤红刀穗 |
| weapon_fan | 折扇 | 5 | 清雅, 华贵 | 50 | shop | 洒金折扇半展于胸前，墨竹/远山扇面 |
| weapon_umbrella | 油纸伞 | 5 | 清雅, 隐逸 | 60 | shop | 二十四骨青灰/赭色油纸伞，伞面烟雨远山 |
| weapon_flute | 玉笛 | 6 | 清雅, 隐逸 | 70 | shop | 白玉短笛斜持，青玉流苏 |

- `STARTER_OWNED`: 按上述 `start` 项 + 全部 DYES 生成；`DEFAULT_OUTFIT` 为状态结构中的初始穿搭。
- `PRESETS`（5）：`{id, name, sub, desc, outfit:{robe,cloak,hair,face,weapon,dye}}`
  - `preset_ink` 「墨衣问剑」— robe_ink, cloak_ink, hair_pony, face_none, weapon_sword, dye_none（初始即可用）
  - `preset_tea` 「听雨掌柜」— robe_merchant, cloak_none, hair_bun, face_none, weapon_fan, dye_pine
  - `preset_bamboo` 「寒山听雨」— robe_bamboo, cloak_bamboo, hair_hat, face_veil, weapon_umbrella, dye_moon
  - `preset_spring` 「汴京春宴」— robe_rain, cloak_crimson, hair_phoenix, face_mark, weapon_fan, dye_gold
  - `preset_yanyun` 「燕云夜行」— robe_armor, cloak_ink, hair_braid, face_mask, weapon_saber, dye_cinnabar
  - 应用条件：该套全部服饰均已拥有（染坊全部可用）。缺件时返回缺件名称。
- `MENUS`（茶单）：`{id, name, seal, price, theme, reqLevel, desc}`
  - `tea_cloud` 云腴清茶 seal 云，price 8，theme 清雅，reqLevel 1
  - `tea_ginger` 姜枣暖茶 seal 姜，price 7，theme 烟火，reqLevel 1
  - `tea_peach` 桃花酿 seal 桃，price 11，theme 华贵，reqLevel 2
  - `tea_snow` 雪芽银针 seal 雪，price 14，theme 隐逸，reqLevel 3
- `PRICINGS`：`low` 薄利多销 priceMult .8 / customerMult 1.15 / satMod +1；`fair` 公道价 1.0 / 1.0 / 0；`high` 雅致价 1.35 / 0.85 / -1。字段 `{id, name, seal, desc, priceMult, customerMult, satMod}`。
- `EVENTS`（雅事）：`{id, name, seal, theme, reqLevel, customers, sat, desc}`
  - `none` 无雅事 theme null reqLevel 1 customers 0 sat 0
  - `storytelling` 说书 theme 侠气 reqLevel 1 customers +1 sat +1
  - `qin` 听琴 theme 清雅 reqLevel 2 customers +1 sat +1
  - `poetry` 诗会 theme 华贵 reqLevel 2 customers +1 sat +2
  - `tea_contest` 斗茶 theme 隐逸 reqLevel 3 customers +2 sat +2
- `TEA_LEVELS`: `[{level:1, name:'一间小肆', desc, baseCustomers:7, upgradeCost:120, upgradeReq:{teaFame:20}}, {level:2, name:'临街雅肆', baseCustomers:9, upgradeCost:280, upgradeReq:{teaFame:45}}, {level:3, name:'汴京名楼', baseCustomers:11, upgradeCost:null, upgradeReq:null}]`。升级到下一级时校验银两与 `teaFame`。
- `AMBIENCE_MAX = 5`，`AMBIENCE_COSTS = [40, 70, 100, 130]`（当前雅境 1→2 花 40，依此类推）。
- `DAILY_EXPENSE = { base: 12, perLevel: 5 }`；每日开销 = 12 + 5×茶肆等级。
- `ACTIONS`（起居行动）：`{id, name, location, seal, desc, energyCost, effects, req?, reqText?, special?, resultText?}`。`effects` 可含 `silver, energy, mood, martial, fame, chivalry, teaFame`（可为负）。`req` 可含 `silver, martial, charm, fame, chivalry`，低于要求则不可执行；`reqText` 为人话提示。清单：
  - `tea_open` 开门迎客，地点 tea，seal 茶，energyCost 15，special `'tea'`，effects `{}`，desc 说明按今日茶单/雅事开张，消耗一时辰。执行时委托 `runTeaSession`（可来自茶肆页）。
  - `tea_rest` 檐下小憩，tea，seal 憩，energyCost 0，effects `{energy:18, mood:8}`，desc 听雨温茶。
  - `train_sword` 闻鸡起舞，training，seal 剑，energyCost 24，effects `{martial:8, fame:2, mood:-3}`。
  - `spar` 以武会友，training，seal 武，energyCost 20，effects `{martial:5, fame:5, chivalry:2, silver:15}`，req `{martial:25}`，reqText `需武学 25`。
  - `gather` 采药寻幽，bamboo，seal 药，energyCost 14，effects `{silver:16, mood:8}`。
  - `listen` 听风悟剑，bamboo，seal 风，energyCost 16，effects `{martial:5, mood:6}`。
  - `stroll` 闲游市井，street，seal 游，energyCost 10，effects `{silver:-5, mood:10, fame:1}`，req `{silver:5}`，reqText `需银两 5`。
  - `busker` 卖艺说书，street，seal 艺，energyCost 14，effects `{mood:3, fame:2}`，special `'busker'`，req `{charm:20}`，reqText `需风华 20`；额外银两 = `12 + Math.floor(getOutfitStats(state).charm * 0.85)`。
  - `patrol` 巡关，frontier，seal 巡，energyCost 24，effects `{martial:5, chivalry:4, fame:3, silver:20}`。
  - `watch` 关楼望远，frontier，seal 望，energyCost 10，effects `{mood:10, chivalry:1}`。
  - 所有行动消耗 1 时辰；`resultText` 为一句画面感结果文案。
- `CHAPTERS`（浮生卷 6 章）：`{id, order, title, sub, desc, req, reqText, rewards, rewardText}`。
  - `ch1` 一盏听雨：`req {teaSessions:1}`；奖励 `{silver:30, teaFame:5}`；`reqText '经营茶肆 1 次'`。
  - `ch2` 衣袂生风：`req {charm:28}`；奖励 `{silver:30, unlockItems:['cloak_bamboo']}`；`reqText '风华达到 28'`。
  - `ch3` 小试锋芒：`req {martial:32}`；奖励 `{silver:50, fame:5}`；`reqText '武学达到 32'`。
  - `ch4` 一诺千金：`req {chivalry:28}`；奖励 `{silver:40, unlockItems:['face_mask']}`；`reqText '侠义达到 28'`。
  - `ch5` 燕云故人：`req {dayMin:8, martial:40, fame:30}`；奖励 `{silver:80, fame:8, unlockItems:['robe_armor'], unlockLocation:'frontier'}`；`reqText '第 8 日之后 · 武学 40 · 名望 30'`。副标题可用「谢无咎」相关文案。
  - `ch6` 浮生一卷：`req {dayMin:15}`；奖励 `{}`；`reqText '度过第十四日'`。
  - 章节达到条件自动领取（`checkChapters`），每章只领一次；领取时加日志（kind `'chapter'`）、发奖励、解锁物品/地点。
- `BOUNTIES`（悬赏池，8 个）：`{id, title, giver, seal, place, placeName, desc, req, reqText, energyCost, rewardText, choices:[{label, hint, deltas, text}], requiresFrontier?, minDay?}`。`deltas` 可含 `silver, fame, chivalry, martial, mood, teaFame`；choices 文本为选择后的结果叙述（第二人称，2-3 句）。`req` 可含 `martial, chivalry, charm`。清单：
  - `b_child` 寻回走失的孩童 · 卖花阿婆 · 州桥街市 · 体力 12 · 无门槛；choice A「买串糖葫芦哄他」`{silver:7, chivalry:6, mood:6, fame:2}`；B「背他沿街寻亲」`{silver:12, chivalry:8, mood:4, fame:3}`。
  - `b_escort` 护送茶商 · 徽州茶商 · 州桥街市 · 体力 18 · 无门槛；A「收下谢礼，就此别过」`{silver:48, fame:2, chivalry:1}`；B「护送到底，分文不取」`{silver:15, fame:4, chivalry:6, mood:4}`。
  - `b_widow` 修缮漏雨的屋顶 · 巷口张婶 · 州桥街市 · 体力 16 · 无门槛；A「挽起袖子亲自动手」`{silver:10, chivalry:7, fame:2, mood:4}`；B「陪张婶说说话，再帮她劈柴」`{silver:14, chivalry:4, fame:1, mood:8}`。
  - `b_herb` 为药铺采药 · 回春堂掌柜 · 寒山竹林 · 体力 14 · 无门槛；A「照方采齐，早早送回」`{silver:28, chivalry:3, mood:2, fame:1}`；B「多采一株七叶莲」`{silver:42, chivalry:4, mood:2, fame:2}`。
  - `b_poem` 替茶客寻一页旧诗 · 青衫老书生 · 州桥街市 · 体力 10 · req `{charm:26}`；A「以茶换诗，与老先生谈半日」`{silver:20, fame:4, chivalry:1, mood:6}`；B「重金买下残页，转赠茶客」`{silver:36, fame:3, chivalry:1, mood:2}`。
  - `b_bandit` 清剿黑风寨 · 州桥捕头 · 寒山竹林 · 体力 26 · req `{martial:28}`；A「正面破寨，以武服人」`{silver:55, fame:6, chivalry:6, martial:3, mood:2}`；B「夜里潜入，先救被掳的货郎」`{silver:40, fame:5, chivalry:9, martial:1, mood:3}`。
  - `b_sword` 赴一场剑约 · 演武场教头 · 演武场 · 体力 22 · req `{martial:35}`；A「点到为止，留一分体面」`{silver:20, fame:8, martial:4, chivalry:3}`；B「全力出剑，以证剑心」`{silver:10, fame:6, martial:7, chivalry:1, mood:4}`。
  - `b_yanyun` 送一封边关家书 · 燕云戍卒 · 燕云关 · 体力 24 · req `{martial:35, chivalry:25}` · `requiresFrontier:true`；A「亲手交予故人，听他讲燕云旧事」`{silver:60, fame:8, chivalry:8, mood:6}`；B「托驿使转交，继续赶路」`{silver:80, fame:5, chivalry:4, mood:2}`。
  - 每日悬赏生成 `getDailyBounties(day, frontierUnlocked)`：
    - starter = `[b_child, b_escort, b_widow][(day-1)%3]`
    - easy = `[b_herb, b_poem][(day-1)%2]`
    - hard = `[b_poem, b_bandit, b_sword, b_herb][(day-1)%4]`
    - 若 `frontierUnlocked` 且 `day >= 9`，追加 `b_yanyun`。需确保 starter/easy/hard 不重复（按此规则不会重复）。返回时深拷贝并加 `done:false`。
- `ENDINGS`（6 个，按 priority 从高到低）：`{id, title, sub, text, conditionText, priority, req}`；`req` 可含 `chivalry, fame, teaFame, martial, frontier:true`；都不满足则 `ending_life`（priority 0，req `{}`）。
  - `ending_yanyun` 燕云归客 priority 60 req `{chivalry:45, frontier:true}`，conditionText「侠义 ≥ 45 · 解锁燕云关」
  - `ending_xia` 汴京侠影 priority 50 req `{chivalry:45}`，conditionText「侠义 ≥ 45」
  - `ending_fame` 名动京华 priority 40 req `{fame:55}`，conditionText「名望 ≥ 55」
  - `ending_tea` 听雨掌柜 priority 30 req `{teaFame:55}`，conditionText「茶肆声望 ≥ 55」
  - `ending_sword` 一剑霜寒 priority 20 req `{martial:55}`，conditionText「武学 ≥ 55」
  - `ending_life` 浮生一梦 priority 0 req `{}`，conditionText「走完十四日浮生」
  - 结局文本 2-3 句，有余韵；不要直接复述数值。`computeEnding` 取满足条件的最高 priority；返回 `{...ending, score, grade, stats:{charm, martial, fame, chivalry, teaFame, silver, ownedCount, chapters}, dayLabel, dateLabel, achievedAt}`。评分 = `charm + martial + fame + chivalry + teaFame + Math.floor(silver/10) + claimedChapters.length*5 + ownedCount*2`；评级 `>=260 甲上`, `>=210 甲`, `>=160 乙`, 否则 `丙`。
- 可额外导出 `BOUNTY_*` 常量、`HELP_TEXT` 等，但不得与上述命名冲突。

### 3.3 `js/game.js` 导出函数

必须全部导出（返回结果对象统一 `{ok, reason?}` 形式；修改需保存的状态时直接原地 mutate state 并更新 `updatedAt`）：

- `createInitialState({name, originId} = {})` → state；校验 originId，非法回退 `origin_scholar`；name trim 后空则 `'沈听澜'`，超过 8 字截断；初始化 bounties、log、owned、outfit、settings、时间戳；若传入未知 origin 不抛错。
- `getDateInfo(state)` → `{ year, month, day, label, full, dayIndex }`（如 `景和三年 · 三月初七`；跨月/跨年循环要正确，第 14 日为三月二十）。
- `getPhaseInfo(state)` → `{ ...PHASES[state.phase], index: state.phase, isLast: state.phase === 3 }`。
- `getWeather(state)` → 当前天气对象。
- `getOutfitStats(state, outfitOverride)` → `{ charm, tagCounts, tags, dominant, items, ownedTotal, collectionTotal }`：
  - `charm = 8 + Σ charm(item)`（含染坊无 charm）；`tagCounts` 统计已穿戴各件 tags（不含无标签项）；`tags` 按数量降序的标签数组；`dominant` 为数量最多的标签（并列按 `['清雅','侠气','华贵','隐逸','烟火']` 顺序取先者；全为 0 则 `'清雅'`）；`items` 为 `[{slot,item}]` 列表；`ownedTotal` 已拥有服饰总数（不含染料，5 个服饰槽）；`collectionTotal` 服饰总数 30。
  - `outfitOverride` 可传完整 outfit 对象用于试穿预览（不影响 state）。
- `getOwnedCount(state)` → `{ owned, total, bySlot }`。
- `getItemStatus(state, slot, itemId)` → `{ ...item, owned, equipped, canBuy, unlockText, reason }`：
  - `canBuy`: 未拥有 && `price>0` && 解锁条件满足（fame 门槛）&& 银两足够；非卖品（章节所得/初始）canBuy 为 false。
  - `unlockText`：start `'初始拥有'`；shop `'归云阁有售'`；fame `'名望 ≥ X 后可购'`；chapter `'完成第X章「…」可得'`。
  - `reason`：不可购买时的人话原因（如 `'银两不足'`、`'名望未达 30'`、`'奇遇所得，不可购买'`），可购买时为 `''`。
- `getWardrobe(state, slot)` → `[getItemStatus(...)]`（slot 含 `'robe'|'cloak'|'hair'|'face'|'weapon'`）。
- `getPresetStatus(state)` → `[{...preset, available, missing:[名称...]}]`。
- `canPerformAction(state, actionId)` → `{ok, reason}`。规则：未知行动 false；`tea_open` 用 `canRunTeaSession`；其余要求 `action.location === state.location`（否则 `'需先前往${地点名}'`）；体力足够；req 满足（silver/martial/charm/fame/chivalry）；reason 用人话。
- `performAction(state, actionId)` → `{ok:true, action, deltas, text, chapters, daySummary, ending}` 或 `{ok:false, reason}`。
  - 执行 `tea_open` 时直接返回 `runTeaSession(state)` 的结果。
  - 其余：校验 → 扣体力 → 应用 effects（`busker` 动态加银两，`text` 含所得）→ 写日志 → `checkChapters` → 推进时辰（若夜尽则 `endDay`）→ 汇总。`deltas` 为实际变化（含体力消耗与动态银两，0 值可省略或保留均可，UI 取非零项）；`chapters` 为新领章节数组；`daySummary` 为 `null` 或日终摘要；`ending` 为 `null` 或结局对象（同时写入 pendingEnding）。
  - 日志 kind：`'action'`；text 如 `'闻鸡起舞 · 武学 +8，名望 +2。'` 或结果文案。
- `runTeaSession(state)` → 结果同 `{ok, tea, deltas, text, chapters, daySummary, ending}` 或 `{ok:false, reason}`。
  - 校验：未开张、体力 ≥ 15；启动时先不校验地点。扣体力 15，开张一次；计算 `getTeaPreview`；银两 += revenue；茶肆声望、名望、心情按公式（心情不变）；`openedToday=true`；`totalSessions++`；`totalRevenue+=revenue`；`today.teaRevenue+=revenue`；`today.teaCustomers+=customers`；`today.teaSessions++`；写日志 kind `'tea'`；检查章节（ch1 等）；推进时辰；返回 `tea` 明细与 deltas（含 silver、energy、fame、teaFame 等），`text` 为一句开场白/结果文案。
- `getTeaPreview(state, setupOverride)` → `{ menu, pricing, event, weather, levelInfo, matches, customers, satisfaction, revenue, fameGain, teaFameGain, moodSat, outfit, breakdown:{ baseCustomers, fameBonus, ambienceBonus, eventBonus, weatherBonus, outfitBonus, customerMult, priceMult, satMod, ambienceSat, eventSat, outfitSat, moodSat } }`。公式：
  - `baseCustomers = levelInfo.baseCustomers + Math.floor(tea.fame/10) + (tea.ambience-1)`
  - `outfitMatches`: 事件主题与茶单主题中，若该主题在 `outfit.tagCounts` 中计数 ≥ 2，则记 1 个（主题相同只记 1 次；最多 2）。
  - `customers = max(1, round((baseCustomers + event.customers + weather.teaBonus + matches.length) * pricing.customerMult))`
  - `satisfaction = clamp(1, 5, 3 + pricing.satMod + (ambience>=3?1:0) + event.sat + matches.length + moodSat)`；`moodSat = mood>=70?1: mood<30?-1:0`
  - `revenue = round(customers * menu.price * pricing.priceMult * (0.55 + satisfaction*0.15))`
  - `fameGain = 1 + (satisfaction>=5 ? 1 : 0)`；`teaFameGain = 2 + floor(satisfaction/2) + matches.length`
  - 茶肆声望 clamp 0-100；名望 clamp 0-100。
  - 初始默认状态、晴日、默认 setup（tea_cloud/fair/storytelling）下应为：matches 2（侠气+清雅），customers 13，satisfaction 5，revenue 135，fameGain 2，teaFameGain 6（心情 70 时；若出身使心情 <70 则 moodSat 0，satisfaction 仍为 5，revenue 仍 135）。请以此写测试。
- `canRunTeaSession(state)` → `{ok, reason}`（已开张/体力不足）。
- `setTeaSetup(state, patch)` → 校验 `menuId/pricingId/eventId` 合法且 `reqLevel <= tea.level`；更新 `state.tea.setup`；返回 `{ok}` 或 `{ok:false, reason}`。
- `getUpgradeInfo(state, kind)` → kind `'level'|'ambience'`；返回 `{ kind, available, cost, nextName, reason, current, next }`（已满级时 available false, cost null, reason '已至最高等级'；银两/声望不足时给具体原因）。
- `upgradeTea(state, kind)` → 校验并扣银两、升级、写日志（kind `'upgrade'`）、`checkChapters`；返回 `{ok, kind, cost, chapters}` 或 `{ok:false, reason}`。
- `canDoBounty(state, bountyId)` → `{ok, reason}`：不存在/已了结/体力不足/req 不满足（含 charm）。查 state.bounties。req 的提示可用 `bounty.reqText` 或拼人话。
- `resolveBounty(state, bountyId, choiceIndex)` → 校验、扣体力、应用 choice.deltas、标记 done、写日志 kind `'bounty'`、`checkChapters`、推进时辰（可能日终）；返回 `{ok, bounty, choice, outcome:{title, label, text, deltas}, deltas, chapters, daySummary, ending}` 或 `{ok:false, reason}`。`deltas` 含体力消耗与选择带来的实际变化；`outcome.text = choice.text`。
- `getDailyBounties(day, frontierUnlocked)` → 新悬赏数组（深拷贝，含 done:false）。
- `getChapters(state)` → `[{...chapter, status:'claimed'|'available'|'locked', progressText}]`：claimed 在 `state.claimedChapters`；available 条件已满足但尚未领取（通常即时领取，仅边界情况）；locked 未满足。`progressText` 形如 `'经营茶肆 1 次'` 或 `'第 8 日之后 · 武学 40 · 名望 30'`。
- `checkChapters(state)` → 领取所有满足条件且未领取的章节，发放奖励（银两/属性/物品/地点）、写日志、更新 claimedChapters；返回新领取章节数组。不能重复发放。注意：ch2/ch3/ch4 可能同时满足，按 order 顺序都领取；ch5 解锁 frontier 后，若当天悬赏未含 b_yanyun 不需要补刷（次日刷新；但 endDay 先 checkChapters 再刷悬赏，可含 b_yanyun）。
- `clearEnding(state)` → 清除 `pendingEnding`，设置 `endingSeen=true`，返回 `{ok:true}`。
- `computeEnding(state)` → 结局对象（见 §3.2）；不修改 state（`checkChapters` 后调用）。`endingHistory` 与 `lastEnding` 在 `endDay` 生成 pendingEnding 时写入。
- `buyItem(state, slot, itemId)` → 校验；扣银两、加入 owned、自动 equip、写日志 kind `'shop'`、`checkChapters`；返回 `{ok, item, chapters}` 或 `{ok:false, reason}`。不可购买章节物品/已拥有/买不起/未达名望。
- `equipItem(state, slot, itemId)` → 校验 owned（染料全部可用）；更新 outfit；`checkChapters`；返回 `{ok, chapters}` 或 `{ok:false, reason}`。不加日志（避免刷屏）。
- `applyPreset(state, presetId)` → 校验 preset 全件已拥有；设置 outfit（含 dye）；写日志 kind `'shop'`（如 `'换上一身「寒山听雨」。'`）；`checkChapters`；返回 `{ok, chapters}` 或 `{ok:false, reason, missing:[...]}`。
- 存档：`SAVE_KEY = 'yanyun-fusheng-save-v1'`；`saveGame(state, storage = globalThis.localStorage)` → boolean（含更新时间、容错 try/catch）；`loadGame(storage = globalThis.localStorage)` → state|null（JSON 解析失败/结构非法返回 null，并对缺省字段做兼容补全）；`clearSave(storage)`。
- **内部共享**：推进时辰/日终、章节检查、属性应用、日志等写清晰的小函数，方便测试。`endDay(state)` 可导出（便于测试）：结算当日、进入次日、刷新悬赏、检查章节、生成 pendingEnding；返回 `{ summary, chapters, ending }`。日终摘要 `summary`：`{ day, dateLabel, phaseLabel?, teaRevenue, teaCustomers, expense, netTea, silverBefore, silverAfter, nextDay, nextDateLabel, nextWeather }`。
  - 日终顺序建议：`expense = 12 + 5*level`；扣银两（不低于 0）；写日终日志；day++、phase=0、energy=100、openedToday=false、today 重置（silverStart=当前银两）；写新日日志（天气/风闻）；`checkChapters`（可领 ch5/ch6）；刷新 bounties；若刚结束的是第 14 日且未 `endingSeen`，生成 ending 写入 pendingEnding/lastEnding/endingHistory；返回。`ending` 仅在第 14 日结束生成；续写后（endingSeen=true）不再重复。
  - 第 14 日结束再往后进入自由模式，日期继续推进，不重复结局。
- 所有结算数值必须确定（无 `Math.random`），便于测试与存档一致；bounties 选取由日期确定。
- 余额/属性边界：clamp 到合理范围（体力/心情/武学/名望/侠义/茶肆声望 0-100，银两 ≥ 0）；章节/悬赏/行动的 req 要防止因扣除资源变负（stroll 银两不足应不可执行）。`deltas` 记录实际变化。
- 日志最多保留 80 条（最新在末尾；超过则从头部裁掉）。确保 `addLog` 同时记录 `day` 与当前 `phaseName`（`PHASES[state.phase].name`）。
- 存档体积可控（bounties 可存模板副本；日志 80 条）。

### 3.4 测试（Logic 负责 `tests/logic.test.mjs`）

使用 `node:test` + `node:assert/strict`，`npm test` 可运行。至少覆盖：
1. 初始状态（各出身加成、名称清洗、默认穿搭/拥有物、初始悬赏数量与无重复）。
2. 日期推进（第 14 日、跨月、跨年）与天气循环。
3. 风华公式与 ch2 触发（换装/购买后领取 cloak_bamboo）。
4. 行动：体力不足、req 不满足、`busker` 动态银两、`stroll` 扣银两、`tea_rest` 回复、夜尽触发日终。
5. 茶肆：初始预览精确值（见上）、开张一次限制、银两/声望/名望/章节 ch1、日终开销、升级等级与雅境、锁定茶单/雅事、`setTeaSetup` 校验。
6. 悬赏：每日生成规则（含 b_yanyun 条件）、req 校验、choice 结算、done 后不可重复、夜尽日终。
7. 衣橱：购买成功/失败（银两、名望、章节物品）、equip、preset 缺件/成功、收藏计数。
8. 主线与结局：按顺序领取、奖励不重复；构造第 14 日结束，验证 pendingEnding、至少两种结局判定、评级；续写后不重复结局；`endingHistory`。
9. 存档：保存/读取往返一致、损坏 JSON/缺字段容错、`clearSave`。
10. 平衡冒烟：脚本化游玩 14 天（如每天经营+练武+悬赏等）能达到 ch5 并触发一个非默认结局；输出关键进度（console.log 即可，不强制断言具体结局 id，但断言 ch5 与 ending 存在）。如发现数值不可达，与 Lead 沟通调整数据而非改公式。
- 额外建议：`js/data.js` 导出完整性校验（所有 id 唯一、初始穿搭/预设引用的 id 存在、每动作地点在 LOCATIONS 中、每章节奖励物品存在）。

## 4. 人物美术契约（`js/characters.js`）

**导出**
```js
export const CHAR_W = 96;
export const CHAR_H = 128;
export function drawCharacter(ctx, outfit, opts = {}) { ... } // 在给定 ctx 左上角绘制 96×128 的透明底人物；outfit 为 {robe, cloak, hair, face, weapon, dye}
export function renderCharacter(canvas, outfit, opts = {}) { ... } // 设置 canvas.width=96, height=128, 清空并调用 drawCharacter
```
- `outfit` 中所有 id 见 §3.2；未知 id 要有默认回退（如无外氅/无面饰/无兵刃/原色），不得抛错。`opts.dye` 不单独传，颜色从 `outfit.dye` 取。可忽略 opts 其余字段。
- 画布逻辑坐标 96×128，透明背景；人物脚底/衣摆落在 y≈121，头顶/发饰在 y≈12-22；横向居中（x≈48），人物宽度约 44-58px。长氅/披风可略超出，但保持在画布内。绘制需考虑与场景的叠放：人物会以 CSS 叠在 480×270 场景的左侧约 36% 处，脚底贴地。
- 风格：**像素武侠 / 宋制衣冠 / 燕云十六声式克制写意**。要求：
  - 有限的、低饱和的墨色/青瓷/朱砂/赭石/月白/松绿/玄金调色板；避免高饱和荧光色、渐变塑料感、西式奇幻盔甲。
  - 轮廓清楚：深墨描边/暗部 + 受光面亮色；像素块感明显，避免大面积平滑渐变；建议全部用整数坐标的矩形/像素块 + 少量像素化多边形绘制。
  - 人物为清瘦俊逸的年轻侠客/掌柜形象（性别气质中性、可男可女，由玩家自行代入）；面部保持简约：细眉、清晰眼形、浅笑或沉静表情，肤色暖白，发色墨黑带微棕高光。
  - 衣袍是视觉主体：交领右衽、层叠衣襟、束腰、腰带/革带、袖口、衣摆开衩或层叠裙摆；不同 robe 必须有明显不同的轮廓/配色/纹样；衣袍自身的主色与镶边色需在 `dye` 非 `dye_none` 时，将「镶边/腰带/内衬/配饰」等点缀色替换为染坊指定色（`dye` 不能把整件衣服染成单色；保持每件 robe 的辨识度）。`dye_none` 使用原配。
  - 披风层：`cloak_none` 无；`cloak_ink` 短披风；`cloak_bamboo` 淡青长氅；`cloak_crimson` 朱红长披风（带金边）；`cloak_white` 雪白毛领长裘；`cloak_grey` 灰蓝长氅（高领/连帽）。披风应在人物身后铺开，肩部/领口压在内层衣物之上，长下摆垂至小腿/脚踝。披风不能完全遮住衣袍的腰线与下摆特色；可做半透明/开襟效果。
  - 发冠层：必须先绘制后发/马尾/披发（在身体之后），发髻/头饰/斗笠在前景层；6 种发型轮廓明显不同；凤冠步摇要有金饰与垂珠；斗笠有编织纹理与阴影；辫发有红绳/铜珠。
  - 面饰：轻纱半透明（口鼻处）、玄铁半面（一侧脸/上半脸，暗铁+旧金/暗红纹）、花钿（额间朱砂+眼尾）、剑痕（眉骨到颧骨浅疤）。
  - 兵刃：剑/刀需有剑格/刀镡、刃部高光、刀穗/剑穗；折扇半展（扇骨、洒金扇面、墨竹/远山）；油纸伞（伞面在肩后上方展开，不遮脸，伞骨可见）；玉笛（斜持，青穗）。持握位置合理，避免遮脸；`weapon_none` 空手。人物基本站姿为正面微侧、自然垂手/一手持物；武器可在右手（画面左侧或右侧均可）自然持握。
  - 每个服饰/发冠/面饰/兵刃组合均可叠加；注意绘制顺序：后发、披风后层、身体/腿、衣袍主体、腰带/配饰、手臂/袖、头部/五官、前发/发饰、面饰、披风肩领、武器（按遮挡关系调整）。宁可简单清晰，也要在 3-4 倍放大下耐看。
- 性能：单次绘制应 < 5ms；可缓存各部件？不强制。不要使用外部图片/网络资源；全部 canvas 绘制。允许绘制辅助函数，但需自包含。
- 自检：创建 `tests/art-character.html`（可放在 `scripts/` 下，不属交付 UI）或临时脚本，用 Playwright + Chrome 把多种组合渲染为 `assets/img/preview-character.png`（至少包含 8 套完整造型：默认墨衣、听雨掌柜、烟雨绯衣、金缕华服、雪落白裘、燕云玄甲、寒夜行、竹影+斗笠+伞；并展示各发型/面饰/兵刃；深色与浅色背景各若干），自行查看截图迭代。保存最终预览图。可使用 `npx playwright-core` 或直接调用 Chrome `--headless --screenshot`。若需要本地服务，可用 `node server.mjs` 在 4173 端口（Lead 会启动）。Chrome 路径：`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`。可在预览页加载 `../js/characters.js`（ES module，需 http）。预览页可留在 `scripts/art-character.html`。
- **验收标准**：所有 30 件服饰、8 种染料在组合中都能正确显示差异；8 套预设造型一眼可辨；人物与浅色/深色场景叠放都清楚；没有明显绘制错误（缺胳膊少腿、遮脸、出框、层叠穿模）。Lead 会在最终 UI 中实际叠放检查，可能需要少量返工调色/调坐标，请保持响应。

## 5. 场景美术契约（`js/scenes.js`）

**导出**
```js
export const SCENE_W = 480;
export const SCENE_H = 270;
export function drawScene(canvas, { scene = 'tea', phase = 'morning', weather = 'sunny' } = {}) { ... }
// scene: 'tea' | 'street' | 'training' | 'bamboo' | 'frontier' | 'gallery'
// phase: 'morning' | 'noon' | 'dusk' | 'night'；weather: 'sunny' | 'rain' | 'wind' | 'snow'
export function drawTitleScene(canvas) { ... }
```
- 画布逻辑尺寸 480×270，铺满绘制；内部可缓存已绘制场景（按 scene+phase+weather 缓存到 OffscreenCanvas/普通 canvas，再 drawImage；注意 canvas 必须可重复调用、切换参数时更新）。`drawScene` 会随 phase/weather 在 起居、衣橱 等页面被调用；若参数未变也应正常工作。
- `drawTitleScene` 为 480×270 封面主视觉（或与 `drawScene` 共用 480×270 画布，被 CSS cover 铺满全屏）。可内部缓存。
- 风格：**16-bit 像素风 × 宋式水墨意境**，与人物同调色板。低饱和墨蓝/青灰/赭石/暖金/朱砂；天空用分段色带 + 有序抖动（dither）过渡，山峦以多层剪影+雾带表现，建筑/家具/树木用像素块和少量高光。避免扁平矢量插画感、避免 AI 味渐变；要有像素颗粒和层次。可以适度使用纹理噪点（确定性、非随机或固定种子）。不使用外部图片。
- 各场景构图（人物会被叠放在画面横向约 36%、脚底约画面高度 86-90% 的位置，高度约占画面 62%；以 480×270 计，人物约在 x≈130-200、y≈70-240 区域；请保持该区域相对干净/有地面承托，不要放高对比度主体抢人）：
  - `tea` 听雨茶肆：临河/临街的木构茶肆内景或半开放檐廊。左侧/中央前景留出木地板或檐下平台给人物；右侧/后方有茶案、博古架、灯笼、竹帘、窗；窗外是汴京屋顶、远山与雾。暖灯与青蓝暮色对比。晨/午/暮/夜光线变化明显（晨雾清透、午间明亮、暮色金红、夜晚灯暖月冷）；晴/雨/风/雪有气氛变化（雨时檐下雨帘与湿润反光，雪时屋瓦覆白，风时帘动/灯笼轻晃的静态倾斜，晴时天光）。
  - `street` 州桥街市：汴京州桥、河道、虹桥/石桥、两岸茶楼酒肆与市招灯笼、摊位、行人剪影、远处的城楼/塔。人物所在处为桥头/街边石阶或空地。黄昏与夜景最出彩；白天热闹；雨天石板反光；雪天灯笼暖。注意留出人物站位。
  - `training` 演武场：山间或城内开阔演武场，木桩/兵器架/石锁/旗幡/枫树或老槐、围墙与远山。地面为夯土/石板；人物可立于场地左中。晨光/夕阳/夜灯；风起时旗幡猎猎；小雪时薄雪。
  - `bamboo` 寒山竹林：雾中竹林、石径、溪流/小瀑、石灯或木亭、远山。主色青绿墨色，晨雾/夕照/月夜各具意境；雨时湿润、风时竹影倾斜、雪时竹叶积雪。人物站在竹林小径前。
  - `frontier` 燕云关：边塞关城/长城式城墙、烽燧、关楼、赤色旌旗、苍茫群山与残阳/冷月、枯树、飞鸟；雪/风时肃杀，晴日苍凉壮阔。人物站在关楼前石台。色调偏赭石、铁灰、暗红、雪白，区别于汴京的温润。
  - `gallery` 归云阁（衣橱场景）：室内更衣雅室，衣架/屏风/铜镜/妆台/熏炉/烛台/地毯/挂画、窗外竹影或月色；人物立于左侧/中央地毯或镜前（衣橱页人物更大，可能占画面 70%，位置约 x≈30-45%，脚底 y≈88%）。保持左侧较为整洁以承托人物；右侧可挂衣、置镜、摆花。暖烛光、雅致。
  - `title` 封面：夜色/暮色中的汴京或燕云远景；大而温润的月亮、层叠远山与雾、飞檐楼阁/茶肆灯火、石桥/水面、芦苇/松枝前景，以及一位**披风佩刀/执伞的侠客背影或剪影**（可站在右侧屋顶/崖边/桥头，面向远城与月亮；不要遮住月亮主体）。左侧约 40% 区域留给标题文字（较暗、较空的天空/远山/雾），主要视觉焦点在右侧 55%：人物 + 月亮 + 楼阁灯火。带飘落花瓣/雪或流萤的点缀（静态像素点即可，Lead 会再叠 CSS 粒子）。氛围：孤勇、温柔、江湖夜雨十年灯。
- 相位/天气变体：必须对 6 个场景 × 4 相位做真正可见的光线/色彩变化（不只是盖一层半透明色，至少天空、环境光、灯火明暗、窗/月/星/倒影要变化；可用调色/叠加+局部重绘实现）。天气需可见：`rain` 雨帘/水洼反光/雾更重；`wind` 云/旗/竹/帘的倾斜或飘叶；`snow` 屋顶/地面/枝头积雪 + 冷调；`sunny` 通透光。至少各场景在常用相位（晨/暮/夜）下耐看；Lead 会截图检查。
- 性能：单场景绘制 < 30ms（可缓存）；避免大量逐像素循环导致卡顿；480×270 可接受几千次像素操作。缓存注意 `canvas` 尺寸设定为 480×270；如果 canvas 已被 CSS 缩放，逻辑像素不变。用 `canvas.getContext('2d')`，可设 `ctx.imageSmoothingEnabled = false`。
- 自检：制作 `scripts/art-scenes.html` 展示网格（6 场景 × 4 相位、4 天气、title），用 Playwright 截图到 `assets/img/preview-scenes.png` 并自行查看迭代。可运行本地服务或直接用 Chrome headless 截图。Chrome：`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`。
- 验收：场景有明显景深、光影、氛围；人物叠上去后不抢戏；与人物调色板协调；标题画面有记忆点；无穿帮（比如建筑悬空、水面错位、月亮被切）。请保持响应，Lead 可能在整合后请求小修。

## 6. 界面与交互（Lead 负责，供参考）

- 页面：`index.html` + `css/style.css` + `js/app.js` + `js/audio.js`。
- 顶部栏：品牌、日期/时辰/天气、银两/名望、音效开关、菜单（说明/回封面）。
- 左侧人物栏：小立绘、姓名/出身、属性条（体力、心情、武学、名望、侠义、风华）、浮生卷进度、导航（起居/衣橱/茶肆/江湖/手札）。
- 视图：
  1. 起居：地点切换；场景+人物（叠 CSS 粒子/光效）；当前地点行动卡；最新行动回响；提示茶肆经营入口。
  2. 衣橱：人物大图预览 + 穿搭信息/预设 + 分槽位物品卡（试穿、购入并换上、已穿戴/未解锁）；染坊色卡；ch2 提示。
  3. 茶肆：等级/雅境/声望/今日状态；茶单/定价/雅事选择；预计客流/满意度/营收与衣品相合；开门迎客；升级茶肆/修葺雅境。
  4. 江湖：浮生卷六章进度；今日悬赏（接令→选择→结果）；燕云关解锁提示。
  5. 手札：浮生日志、人物小传、衣橱收藏、结局图鉴、存档/重开/说明。
- 弹窗：开场/角色创建、日终结算、开张结果、章节解锁、悬赏选择与结果、结局、确认框、帮助。
- 交互反馈：数值变化浮动/高亮、点击音效、按钮禁用原因、自动存档提示、键盘 1-5 切页、Esc 关弹窗。所有按钮可键盘操作，modal 有焦点管理。
- 响应式：1440×900 与 1280×800 为主；≤ 1024px 左栏折叠为顶部摘要 + 底部导航；手机竖屏可用（不要求完美，但不能错位遮挡）。支持 `prefers-reduced-motion`。

## 7. 浏览器与截图

- Chrome：`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`。`playwright-core` 已安装于项目 `node_modules`。
- 启动：`node server.mjs`（Lead 会在 4173 启动）。截图示例：
```js
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:4173/');
await page.screenshot({ path: 'assets/img/shot.png' });
```
- 不要提交 `node_modules` 到交付说明；依赖保留以便测试。
- 不要使用外部图片 URL；不要将任何 AI 生成图当作成品（本任务全部用代码绘制美术）。

## 8. 验收总清单（Lead 最终核对）

- [ ] 标题页、创建角色、开场、进入主界面流程顺畅；有存档可继续。
- [ ] 起居 5 个地点、场景/人物随时间与天气变化；10 个行动均可用且反馈正确；日终结算正常，第 14 日结局可触发并续写。
- [ ] 衣橱 30 件服饰+8 染料全部可预览/获取；试穿、购买、穿戴、预设、收藏计数、ch2 解锁正常；人物视觉区分明显、叠景好看。
- [ ] 茶肆茶单/定价/雅事/衣品相合/客流/营收/升级链路完整；数值与 preview 一致；每日一次限制；日终扣开销。
- [ ] 江湖 6 章自动领取与奖励；每日悬赏 3-4 个、选择与结算正确、done 后不可重复；燕云关由 ch5 解锁。
- [ ] 手札记录、结局图鉴、存档/读档、重开、帮助。
- [ ] 字体本地加载成功（无外网请求）；无控制台报错；无布局溢出/遮挡；移动端可用；音效可开关。
- [ ] `npm test` 全绿；`npm run test:e2e` 全绿（Lead 编写）；`README.md` 完整。
- [ ] 最终交付：工作区源码 + 可访问本地地址 + 关键截图。
