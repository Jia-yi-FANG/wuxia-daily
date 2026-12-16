/* ============================================================================
 * 《武侠的日常》v2 · NPC 像素头像（js/wuxia/portraits.js）
 * ----------------------------------------------------------------------------
 * 96×96 透明底半身像，纯 Canvas 绘制，无外部图片/字体/网络资源。
 * 导出：
 *   PORTRAIT_W = 96, PORTRAIT_H = 96
 *   OUTFIT_KEYS  —— 26 个身份服饰 key（与 logic data 对齐）
 *   OUTFIT_LABELS —— key → { name, desc }
 *   renderNpcPortrait(canvas, npc, opts)  // 设置 canvas 96×96、清空并绘制
 *   drawNpcPortrait(ctx, npc, opts)       // 在 ctx (0,0) 绘制 96×96
 *   getPortraitModel(npc)                 // 调试/测试：解析后的模型（年龄模型、outfitKey、look 等）
 *
 * 规则：
 *   - age < 18 一律小孩模型（幼童 / 童子 / 少年三档头身比例，儿童脸、无成人肩宽/胡须/胸甲）；
 *     age >= 18 一律成人模型；46+ 灰发/皱纹；58+ 更明显。
 *   - 身份服饰按 outfitKey 区分：形制 + 配色 + 头冠/帽 + 配饰/纹样（不只换色）。
 *   - 输入可为 getNpcView 或原 npc；字段缺省时按 id/name/seed 确定性回退，不抛错。
 *   - 同一 id/seed 始终生成同一张头像；按解析结果缓存离屏 canvas。
 * ========================================================================== */

export const PORTRAIT_W = 96;
export const PORTRAIT_H = 96;

const W = 96;
const H = 96;
const INK = '#12161b';
const HAIR_OUT = '#0a0c0f';

/* ==========================================================================
 * 0. 身份服饰 key
 * ========================================================================== */

export const OUTFIT_KEYS = [
  'commoner', 'farmer', 'scholar', 'merchant', 'boatman', 'craftsman', 'beggar', 'prisoner',
  'official', 'eunuch', 'general', 'captain', 'guard',
  'sect', 'disciple', 'sect_leader', 'doctor', 'storyteller', 'assassin',
  'northerner', 'noble', 'royal', 'emperor', 'empress', 'taoist', 'performer',
];
const OUTFIT_SET = new Set(OUTFIT_KEYS);

export const OUTFIT_LABELS = {
  commoner: { name: '市井布衣', desc: '交领短衫/布裙，布带束发，烟火气' },
  farmer: { name: '农家', desc: '麻布短褐、草帽/布巾、汗巾' },
  scholar: { name: '书生', desc: '月白/青灰长衫、方巾或玉簪、书卷' },
  merchant: { name: '商贾', desc: '锦袍小帽、金线铜钱纹、钱袋' },
  boatman: { name: '漕帮/船夫', desc: '靛青短打、宽腰带、头巾、水波纹' },
  craftsman: { name: '工匠', desc: '赭褐短打、皮围裙、头巾、锤凿' },
  beggar: { name: '乞丐', desc: '灰褐补丁粗衣、乱发草绳、葫芦' },
  prisoner: { name: '囚徒', desc: '灰白囚衣、铁链/木枷、乱发伤痕' },
  official: { name: '朝堂文官', desc: '乌纱展角、圆领袍、补子、玉带' },
  eunuch: { name: '内侍', desc: '内侍乌帽、青灰圆领袍、拂尘' },
  general: { name: '将军/边军', desc: '玄铁甲胄、兜鍪红缨、毛领战袍' },
  captain: { name: '金吾卫/捕头', desc: '武官劲装、护肩披风、腰刀、抹额' },
  guard: { name: '捕快/护卫', desc: '布巾短打、皮护肩、腰刀' },
  sect: { name: '寒山剑派', desc: '月白青交领道袍、剑纹、发带、背后长剑' },
  disciple: { name: '小弟子', desc: '灰蓝小弟子服、青布带、木剑/双髻' },
  sect_leader: { name: '掌门/盟主', desc: '玄青金边大袖礼服、高冠、大氅、剑/印' },
  doctor: { name: '医者', desc: '青白医袍、药囊葫芦、木簪/银簪' },
  storyteller: { name: '说书人', desc: '赭青长衫、方巾、折扇、笑眼' },
  assassin: { name: '刺客', desc: '玄黑夜行衣、面罩、短刃、暗纹' },
  northerner: { name: '北境质子', desc: '毛领皮裘、辫发铜珠、异域几何纹' },
  noble: { name: '世家公子/贵女', desc: '玉冠/珠钗、锦袍襦裙、披帛、美玉' },
  royal: { name: '宗室/皇子皇女', desc: '金冠/珠花、朱金云纹袍、长命锁（幼）' },
  emperor: { name: '皇帝', desc: '冕旒/凤冠、赭金龙袍、朱红披风' },
  empress: { name: '皇后', desc: '凤冠珠帘、朱红凤袍、霞帔金饰' },
  taoist: { name: '僧道', desc: '道冠/莲花冠、青灰道袍、拂尘/念珠' },
  performer: { name: '琴师/舞者', desc: '轻纱襦裙、披帛、珠花、琵琶/团扇' },
};

const OUTFIT_ALIASES = {
  // 市井
  shopkeeper: 'merchant', shop: 'merchant', business: 'merchant', trader: 'merchant', rich: 'merchant',
  accountant: 'scholar', clerk: 'scholar', student: 'scholar', literati: 'scholar', teacher: 'scholar', tutor: 'scholar',
  servant: 'commoner', maid: 'commoner', waiter: 'commoner', townsfolk: 'commoner', civilian: 'commoner', citizen: 'commoner', worker: 'commoner',
  peasant: 'farmer', farm: 'farmer', hunter: 'farmer', woodcutter: 'farmer',
  boat: 'boatman', gang: 'boatman', sailor: 'boatman', ferryman: 'boatman', helmsman: 'boatman', canal: 'boatman',
  artisan: 'craftsman', smith: 'craftsman', carpenter: 'craftsman', weaver: 'craftsman', painter: 'craftsman', tailor: 'craftsman',
  beggar: 'beggar', vagrant: 'beggar', refugee: 'beggar', homeless: 'beggar',
  prisoner: 'prisoner', convict: 'prisoner', inmate: 'prisoner', captive: 'prisoner', exile: 'prisoner',
  // 朝堂 / 武
  minister: 'official', officer: 'official', bureaucrat: 'official', censor: 'official', magistrate: 'official', prefect: 'official',
  prime_minister: 'official', chancellor: 'official', grand_secretary: 'official', courtier: 'official', civil: 'official',
  eunuch: 'eunuch', attendant: 'eunuch', servant_eunuch: 'eunuch', chamberlain: 'eunuch',
  soldier: 'guard', bodyguard: 'guard', constable: 'guard', patrol: 'guard', escorts: 'guard', escort: 'guard', guard: 'guard', watchman: 'guard', warden: 'guard', retainer: 'guard', thug: 'guard',
  officer_guard: 'captain', warden_captain: 'captain', imperial_guard: 'captain', golden_guard: 'captain', constable_captain: 'captain', police: 'captain', captain: 'captain',
  general: 'general', marshal: 'general', commander: 'general', soldier_general: 'general', warlord: 'general', frontier: 'general', garrison: 'general', army: 'general',
  // 江湖
  swordsman: 'sect', sword: 'sect', sect_member: 'sect', disciple_sect: 'sect', hanshan: 'sect', swordschool: 'sect', sword_sect: 'sect', apprentice: 'sect',
  disciple: 'disciple', junior: 'disciple', novice: 'disciple', page: 'disciple', child_disciple: 'disciple',
  leader: 'sect_leader', master: 'sect_leader', chief: 'sect_leader', alliance_leader: 'sect_leader', sect_master: 'sect_leader', helmsman_leader: 'sect_leader', gang_leader: 'sect_leader', ruler: 'sect_leader', city_lord: 'sect_leader',
  healer: 'doctor', physician: 'doctor', medicine: 'doctor', herbalist: 'doctor', nurse: 'doctor', apothecary: 'doctor', doctor: 'doctor',
  storyteller: 'storyteller', storyteller_artist: 'storyteller', bard: 'storyteller', narrator: 'storyteller', troubadour: 'storyteller', jester: 'storyteller',
  assassin: 'assassin', killer: 'assassin', spy: 'assassin', informant: 'assassin', rogue: 'assassin', night: 'assassin', shadow: 'assassin', agent: 'assassin', intel: 'assassin',
  northerner: 'northerner', hostage: 'northerner', barbarian: 'northerner', northern: 'northerner', tribe: 'northerner', nomad: 'northerner', steppe: 'northerner', foreign: 'northerner',
  // 贵胄 / 皇室
  noble: 'noble', aristocrat: 'noble', nobleman: 'noble', noblewoman: 'noble', young_master: 'noble', young_lady: 'noble', clan: 'noble', family: 'noble', heir: 'noble', loner: 'noble',
  royal: 'royal', prince: 'royal', princess: 'royal', imperial_kin: 'royal', kin: 'royal', crown_prince: 'royal', royal_child: 'royal', prince_child: 'royal',
  emperor: 'emperor', king: 'emperor', monarch: 'emperor', throne: 'emperor', empress_regnant: 'emperor', female_emperor: 'emperor', sovereign: 'emperor',
  empress: 'empress', queen: 'empress', consort: 'empress', empress_consort: 'empress', imperial_consort: 'empress', phoenix: 'empress',
  // 其他
  taoist: 'taoist', monk: 'taoist', priest: 'taoist', nun: 'taoist', daoist: 'taoist', buddhist: 'taoist', cleric: 'taoist',
  performer: 'performer', musician: 'performer', dancer: 'performer', artist: 'performer', singer: 'performer', pipa: 'performer', actress: 'performer', actor: 'performer', courtesan: 'performer', entertainer: 'performer',
  // 中文
  布衣: 'commoner', 百姓: 'commoner', 市井: 'commoner', 伙计: 'commoner', 掌柜: 'merchant', 商贾: 'merchant', 商人: 'merchant', 书生: 'scholar', 学子: 'scholar', 账房: 'scholar', 农夫: 'farmer', 农家: 'farmer', 船夫: 'boatman', 漕帮: 'boatman', 工匠: 'craftsman', 铁匠: 'craftsman', 乞丐: 'beggar', 流民: 'beggar', 囚徒: 'prisoner', 囚犯: 'prisoner', 罪臣: 'prisoner',
  官: 'official', 官员: 'official', 朝臣: 'official', 大臣: 'official', 御史: 'official', 首辅: 'official', 太傅: 'scholar', 内侍: 'eunuch', 太监: 'eunuch', 将军: 'general', 边军: 'general', 大帅: 'general', 元帅: 'general', 捕头: 'captain', 金吾卫: 'captain', 捕快: 'guard', 护卫: 'guard', 镖师: 'guard', 禁军: 'guard',
  剑派: 'sect', 门派: 'sect', 弟子: 'disciple', 小弟子: 'disciple', 掌门: 'sect_leader', 盟主: 'sect_leader', 帮主: 'sect_leader', 医者: 'doctor', 医女: 'doctor', 大夫: 'doctor', 药王谷: 'doctor', 说书人: 'storyteller', 刺客: 'assassin', 情报: 'assassin', 质子: 'northerner', 北境: 'northerner', 部族: 'northerner',
  世家: 'noble', 公子: 'noble', 贵女: 'noble', 家主: 'noble', 宗室: 'royal', 皇子: 'royal', 皇女: 'royal', 公主: 'royal', 太子: 'royal', 皇帝: 'emperor', 女帝: 'emperor', 皇后: 'empress', 太后: 'empress', 道: 'taoist', 僧: 'taoist', 琴师: 'performer', 舞者: 'performer', 伶人: 'performer',
};

/* ==========================================================================
 * 1. 像素引擎（与 characters.js 同风格；自包含）
 * ========================================================================== */

const _hexCache = new Map();
function rgb(hex) {
  let v = _hexCache.get(hex);
  if (!v) {
    let h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    _hexCache.set(hex, v);
  }
  return v;
}
const _colCache = new Map();
function col(hex, alpha = 1) {
  const key = hex + '|' + alpha;
  let c = _colCache.get(key);
  if (!c) {
    const v = rgb(hex);
    c = [v[0], v[1], v[2], Math.round(alpha * 255)];
    _colCache.set(key, c);
  }
  return c;
}
const _mixCache = new Map();
function mix(a, b, t) {
  const key = a + b + t;
  let v = _mixCache.get(key);
  if (!v) {
    const A = rgb(a), B = rgb(b);
    const to = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
    v = '#' + to(A[0], B[0]) + to(A[1], B[1]) + to(A[2], B[2]);
    _mixCache.set(key, v);
  }
  return v;
}
function lighten(hex, t) { return mix(hex, '#fff6e6', t); }
function darken(hex, t) { return mix(hex, '#0a0c10', t); }

function putPx(d, x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  const sa = c[3];
  if (sa === 255) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
  if (sa === 0) return;
  const da = d[i + 3];
  if (da === 0) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = sa; return; }
  const a = sa / 255, b = da / 255, o = a + b * (1 - a);
  d[i] = Math.round((c[0] * a + d[i] * b * (1 - a)) / o);
  d[i + 1] = Math.round((c[1] * a + d[i + 1] * b * (1 - a)) / o);
  d[i + 2] = Math.round((c[2] * a + d[i + 2] * b * (1 - a)) / o);
  d[i + 3] = Math.round(o * 255);
}
function rect(d, x, y, w, h, color, alpha = 1) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const c = col(color, alpha);
  if (alpha >= 1) {
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
    for (let yy = y0; yy < y1; yy++) {
      let i = (yy * W + x0) * 4;
      for (let xx = x0; xx < x1; xx++) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; i += 4; }
    }
  } else {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) putPx(d, xx, yy, c);
  }
}
function px(d, x, y, color, alpha = 1) { putPx(d, Math.round(x), Math.round(y), col(color, alpha)); }
function ellipse(d, cx, cy, rx, ry, color, alpha = 1) {
  const c = col(color, alpha);
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) / ry;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      if (dx * dx + dy * dy <= 1) putPx(d, x, y, c);
    }
  }
}
function scanRuns(pts, cb) {
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) { const y = pts[i][1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(H - 1, Math.ceil(maxY));
  const xs = [];
  for (let y = y0; y <= y1; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
        xs.push(a[0] + ((sy - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.ceil(xs[k] - 0.5), xb = Math.floor(xs[k + 1] - 0.5);
      cb(y, Math.max(0, xa), Math.min(W - 1, xb));
    }
  }
}
function poly(d, pts, color, alpha = 1) {
  const c = col(color, alpha);
  const opaque = alpha >= 1;
  scanRuns(pts, (y, xa, xb) => {
    if (xa > xb) return;
    if (opaque) {
      let i = (y * W + xa) * 4;
      for (let x = xa; x <= xb; x++) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; i += 4; }
    } else {
      for (let x = xa; x <= xb; x++) putPx(d, x, y, c);
    }
  });
}
function polyMask(pts) {
  const m = new Uint8Array(W * H);
  scanRuns(pts, (y, xa, xb) => { for (let x = xa; x <= xb; x++) m[y * W + x] = 1; });
  return m;
}
function line(d, x0, y0, x1, y1, color, thick = 1, alpha = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  const c = col(color, alpha);
  const paint = (x, y) => {
    if (thick <= 1) { putPx(d, x, y, c); return; }
    const a = Math.floor(thick / 2), b = thick - 1 - a;
    for (let yy = y - a; yy <= y + b; yy++) for (let xx = x - a; xx <= x + b; xx++) putPx(d, xx, yy, c);
  };
  for (;;) {
    paint(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}
const _bufPool = [];
const _alphaScratch = new Uint8Array(W * H);
function getBuf() {
  const b = _bufPool.pop();
  if (b) { b.fill(0); return b; }
  return new Uint8ClampedArray(W * H * 4);
}
function putBuf(b) { if (_bufPool.length < 10) _bufPool.push(b); }
function composite(dst, src) {
  for (let i = 0; i < dst.length; i += 4) {
    const sa = src[i + 3];
    if (sa === 0) continue;
    if (sa === 255) { dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = 255; continue; }
    const a = sa / 255, b = dst[i + 3] / 255, o = a + b * (1 - a);
    if (o <= 0) continue;
    dst[i] = Math.round((src[i] * a + dst[i] * b * (1 - a)) / o);
    dst[i + 1] = Math.round((src[i + 1] * a + dst[i + 1] * b * (1 - a)) / o);
    dst[i + 2] = Math.round((src[i + 2] * a + dst[i + 2] * b * (1 - a)) / o);
    dst[i + 3] = Math.round(o * 255);
  }
}
function addOutline(d, color, opts = {}) {
  const { diag = true } = opts;
  const A = _alphaScratch;
  for (let i = 0, j = 3; i < W * H; i++, j += 4) A[i] = d[j] > 40 ? 1 : 0;
  const c = col(color);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (A[i]) continue;
      let hit = false;
      if (x > 0 && A[i - 1]) hit = true;
      else if (x < W - 1 && A[i + 1]) hit = true;
      else if (y > 0 && A[i - W]) hit = true;
      else if (y < H - 1 && A[i + W]) hit = true;
      else if (diag) {
        if (x > 0 && y > 0 && A[i - W - 1]) hit = true;
        else if (x < W - 1 && y > 0 && A[i - W + 1]) hit = true;
        else if (x > 0 && y < H - 1 && A[i + W - 1]) hit = true;
        else if (x < W - 1 && y < H - 1 && A[i + W + 1]) hit = true;
      }
      if (hit) { const j = i * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; }
    }
  }
}
function layer(d, fn, outline = INK, opts) {
  const L = getBuf();
  fn(L);
  if (outline) addOutline(L, outline, opts);
  composite(d, L);
  putBuf(L);
}
function layerPair(d, fn, outline = INK, opts) {
  const L = getBuf();
  fn(L);
  if (outline) addOutline(L, outline, opts);
  composite(d, L);
  const M = getBuf();
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    for (let x = 0; x < W; x++) {
      const si = row + x * 4, di = row + (W - 1 - x) * 4;
      M[di] = L[si]; M[di + 1] = L[si + 1]; M[di + 2] = L[si + 2]; M[di + 3] = L[si + 3];
    }
  }
  composite(d, M);
  putBuf(L); putBuf(M);
}
function fillMasked(d, mask, fn) {
  const L = getBuf();
  fn(L);
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) { const j = i * 4; L[j] = 0; L[j + 1] = 0; L[j + 2] = 0; L[j + 3] = 0; }
  }
  composite(d, L);
  putBuf(L);
}
const mirrorPts = (pts) => pts.map(([x, y]) => [96 - x, y]);

/* ==========================================================================
 * 2. 调色 / 外观素材
 * ========================================================================== */

function P(main, acc, inner = '#ece5d2', extra = {}) {
  return {
    main, lt: lighten(main, 0.2), hi: lighten(main, 0.42), sh: darken(main, 0.28), dp: darken(main, 0.5),
    acc, accLt: lighten(acc, 0.34), accHi: lighten(acc, 0.56), accSh: darken(acc, 0.32), accDp: darken(acc, 0.54),
    inner, innerSh: darken(inner, 0.2), innerDp: darken(inner, 0.42),
    ...extra,
  };
}

const SKINS = {
  fair: { base: '#f2d2b2', lt: '#fbe7cd', sh: '#d8ad86', dp: '#b98763' },
  warm: { base: '#eec9a4', lt: '#f8e2c6', sh: '#d5a67e', dp: '#b1815c' },
  tan: { base: '#d9ad82', lt: '#ecc79f', sh: '#b98a63', dp: '#936646' },
  pale: { base: '#f1d8c2', lt: '#fbead9', sh: '#d6b49b', dp: '#b38f76' },
  brown: { base: '#c99a70', lt: '#ddb58c', sh: '#a67a54', dp: '#7f5a3c' },
};
const SKIN_ORDER = ['fair', 'warm', 'warm', 'pale', 'tan', 'brown', 'fair'];

const HAIRS = {
  black: { base: '#1e2126', lt: '#443730', hi: '#5e4b3d', sh: '#111318' },
  brown: { base: '#33261f', lt: '#5e4635', hi: '#7a5d45', sh: '#1c1411' },
  chestnut: { base: '#3f2c22', lt: '#6e5038', hi: '#8a6748', sh: '#22160f' },
  grey: { base: '#4c4e50', lt: '#7c7f80', hi: '#9c9e9d', sh: '#2c2e30' },
  white: { base: '#a9adac', lt: '#dfe1dd', hi: '#f6f5ef', sh: '#6f7474' },
  silver: { base: '#8f979b', lt: '#c9d0d0', hi: '#eef0ec', sh: '#5a6266' },
  auburn: { base: '#4a3026', lt: '#7a5138', hi: '#9a6a48', sh: '#271811' },
  ink: { base: '#1b1e23', lt: '#3d3330', hi: '#55443a', sh: '#0e1013' },
};
const HAIR_NAMES = ['black', 'black', 'black', 'brown', 'brown', 'chestnut', 'auburn'];

const EYE_COLORS = ['#3a2c25', '#3a2c25', '#4a3323', '#3f4f5a', '#3f5a48', '#5a4a3a'];
const EYE_NAMES = { dark: '#3a2c25', brown: '#4a3323', amber: '#6b4a2c', grey: '#4a5660', blue: '#3f4f5a', green: '#3f5a48' };

const PALETTES = {
  commoner: [P('#77857a', '#b0785a'), P('#a17f58', '#5d7f58'), P('#8a969b', '#b5442c'), P('#6f8576', '#c9a35c'), P('#8b7a68', '#7fa39a')],
  farmer: [P('#9c8a64', '#5d7f58'), P('#8a8c6a', '#8c5a3e'), P('#a58d63', '#3f5f6a')],
  scholar: [P('#dfe4dc', '#4f6f7a', '#f6f3e9', { ink: '#33424a' }), P('#c9d4cf', '#3f5a64'), P('#b9c4c9', '#3f4f66'), P('#e6e0cf', '#5d7f58')],
  merchant: [P('#8a5a3c', '#c9a35c'), P('#4f6b56', '#c9a35c'), P('#7a3a34', '#d5b26c'), P('#3f5a66', '#c9a35c')],
  boatman: [P('#3f5f6a', '#c9a35c', '#d9d3c0'), P('#4a5d52', '#b07a45'), P('#3f4f66', '#d5b26c'), P('#5b5142', '#7fa39a')],
  craftsman: [P('#8a6a45', '#3f4a52', '#d9cdb4'), P('#6f6a5a', '#8a5a3c'), P('#7a5a3e', '#5d7f58')],
  beggar: [P('#7a6f5c', '#8a5a3c', '#b9ae98'), P('#6a6458', '#5d7f58', '#a8a08c'), P('#7c7065', '#3f5f6a', '#b0a690')],
  prisoner: [P('#9a9488', '#7a3a2c', '#b9b2a2'), P('#8a8478', '#6b5a4a', '#aaa494')],
  official: [P('#a63c34', '#c9a35c'), P('#3f5f6a', '#c9a35c'), P('#4f6f54', '#c9a35c'), P('#604a6e', '#c9a35c'), P('#2f4a55', '#d5b26c')],
  eunuch: [P('#4f6b66', '#c9a35c', '#ded8c6'), P('#5a5a5e', '#b08a4e'), P('#6b5a4a', '#c9a35c')],
  general: [P('#3c424a', '#8f3b2e', '#ded7c4', { fur: '#cfc8b6' }), P('#4a4038', '#a63c34', '#e0d9c6', { fur: '#d8d2c0' }), P('#39414a', '#b08a4e', '#ded7c4', { fur: '#c9c3b2' })],
  captain: [P('#2c3440', '#b5442c', '#d9d3c0'), P('#3b3a44', '#c9a35c'), P('#303a3a', '#b5442c')],
  guard: [P('#3f4a55', '#b07a45'), P('#4a4a40', '#8f3b2e'), P('#37464a', '#b5442c')],
  sect: [P('#e8e4d6', '#7fb0a6', '#f7f4ea', { ink: '#2f4a52' }), P('#d4ded8', '#5d7f58'), P('#e2e6dc', '#3f5f6a')],
  disciple: [P('#c9d4cf', '#5d7f58', '#f2eee2'), P('#b9c6c4', '#3f5f6a'), P('#d6d8c8', '#7fa39a')],
  sect_leader: [P('#27424a', '#c9a35c', '#e9e2d0'), P('#3b5643', '#c9a35c'), P('#3f3a44', '#d5b26c'), P('#3c4a55', '#d5b26c')],
  doctor: [P('#e3e6da', '#5d7f58', '#f6f3e9'), P('#c9d8cd', '#7fa39a'), P('#dfe0d0', '#8a6a45')],
  storyteller: [P('#a17a4e', '#5d7f58', '#eae2cc'), P('#8a6a45', '#3f5f6a'), P('#7a5f4a', '#b5442c')],
  assassin: [P('#262b32', '#8fa8a8', '#2f3a42'), P('#2b2f3a', '#b5442c'), P('#2a3532', '#7fa39a')],
  northerner: [P('#3f5a62', '#9a5a3e', '#e6dcc8', { fur: '#ddd6c4' }), P('#5a4a3a', '#8f3b2e', '#e6dcc8', { fur: '#cfc6b0' }), P('#3e4a44', '#b07a45', '#e6dcc8', { fur: '#e8e0cc' })],
  noble: [P('#dfe4dc', '#c9a35c', '#f7f4ea'), P('#5a6f66', '#c9a35c'), P('#6e5a7a', '#d5b26c'), P('#3f5a6a', '#c9a35c'), P('#8a5a3c', '#d5b26c')],
  royal: [P('#9c352f', '#e0b25a', '#f3ead4'), P('#27424a', '#e0b25a'), P('#6a3a52', '#e0b25a')],
  emperor: [P('#b08a45', '#b5442c', '#f3ead4', { ink: '#3a2c20', gold: '#e0b25a' }), P('#9a7a3c', '#8f3b2e', '#f3ead4', { ink: '#2f2a20', gold: '#e0b25a' })],
  empress: [P('#9c352f', '#e0b25a', '#f3ead4', { ink: '#3a2c20', gold: '#e0b25a' }), P('#7a3a52', '#e0b25a', '#f3ead4', { ink: '#3a2c20', gold: '#e0b25a' })],
  taoist: [P('#8f9a92', '#5d7f58', '#e6e2d2'), P('#c9c6b4', '#3f5f6a'), P('#7a8a84', '#d5b26c')],
  performer: [P('#e6dcc8', '#b5442c', '#f6f1e4'), P('#d8c8c0', '#7b4f6a'), P('#c9d4cf', '#3f5f6a')],
};

/* ==========================================================================
 * 3. 核心 28 人 · 手工 look（按 appearance.look / id / name / 身份关键词匹配）
 *    - 12 名重点人物（设计稿 §11 姓名）
 *    - 16 名要人：按姓名/身份关键词（景和帝、首辅、家主、大帅、盟主、长公主、太后、太子…）
 * ========================================================================== */

const CORE_LOOKS = {
  pei_zhaoye: {
    match: /pei[_\s-]?zhaoye|裴照野/i, outfit: 'general', gender: 'male', age: 26,
    pal: P('#3a424b', '#8f3b2e', '#e0d9c6', { fur: '#d2ccba' }), hairStyle: 'topknot', hair: 'black',
    skin: 'warm', brow: 'sharp', expression: 'cold', scar: 'cheekL', beard: 'none', helmet: false, headband: '#8f3b2e',
  },
  gu_qinglan: {
    match: /gu[_\s-]?qinglan|顾青岚/i, outfit: 'sect', gender: 'female', age: 24,
    pal: P('#e9e6da', '#7fa9a2', '#f8f6ef', { ink: '#31505a' }), hairStyle: 'bun', hair: 'black',
    skin: 'fair', brow: 'calm', expression: 'cold', pin: 'jade', hairBand: '#7fa9a2',
  },
  shen_yanzhou: {
    match: /shen[_\s-]?yanzhou|沈砚舟/i, outfit: 'official', gender: 'male', age: 28,
    pal: P('#2f4a55', '#d5b26c'), hairStyle: 'topknot', hair: 'black',
    skin: 'pale', brow: 'thin', expression: 'sly', mole: 'eyeL',
  },
  su_wantang: {
    match: /su[_\s-]?wantang|苏晚棠/i, outfit: 'doctor', gender: 'female', age: 22,
    pal: P('#e6e7da', '#5d7f58', '#f7f4ea'), hairStyle: 'half', hair: 'black',
    skin: 'fair', brow: 'soft', expression: 'smile', pin: 'silver', mole: 'lip', blush: 1,
  },
  liu_jinghong: {
    match: /liu[_\s-]?jinghong|柳惊鸿/i, outfit: 'storyteller', gender: 'male', age: 23,
    pal: P('#a17a4e', '#3f6a68', '#eae2cc'), hairStyle: 'pony', hair: 'brown',
    skin: 'warm', brow: 'raised', expression: 'grin', hairBand: '#3f6a68',
  },
  xiao_yunqi: {
    match: /xiao[_\s-]?yunqi|萧云绮/i, outfit: 'captain', gender: 'female', age: 27,
    pal: P('#2c3440', '#b5442c', '#ded8c6', { cape: '#8f3b2e' }), hairStyle: 'pony', hair: 'black',
    skin: 'warm', brow: 'sharp', expression: 'stern', hairBand: '#b5442c', helmet: false,
  },
  lu_chenbi: {
    match: /lu[_\s-]?chenbi|陆沉璧/i, outfit: 'boatman', outfitFrom: ['boatman', 'merchant', 'commoner'], gender: 'male', age: 32,
    pal: P('#2c4a4a', '#d5b26c', '#e6dfcb'), hairStyle: 'half', hair: 'black',
    skin: 'warm', brow: 'raised', expression: 'smile', crown: 'jade', earring: false,
  },
  song_zhiwei: {
    match: /song[_\s-]?zhiwei|宋知微/i, outfit: 'noble', outfitFrom: ['noble', 'commoner', 'scholar'], gender: 'female', age: 19,
    pal: P('#dbe3da', '#5d8a80', '#f7f4ea', { trimGold: '#c9a35c' }), hairStyle: 'bun', hair: 'black',
    skin: 'pale', brow: 'soft', expression: 'pout', pin: 'pearl', blush: 1, pearl: true,
  },
  tuoba_yue: {
    match: /tuoba[_\s-]?yue|拓跋月/i, outfit: 'northerner', outfitFrom: ['northerner', 'commoner', 'noble'], gender: 'female', age: 24,
    pal: P('#3f5a62', '#9a4a30', '#e6dcc8', { fur: '#e2dccb' }), hairStyle: 'twinbraid', hair: 'brown',
    skin: 'tan', brow: 'sharp', expression: 'bold', earring: true, braidBead: '#c9a35c',
  },
  bai_hemian: {
    match: /bai[_\s-]?hemian|白鹤眠/i, outfit: 'assassin', outfitFrom: ['assassin', 'commoner', 'merchant', 'noble'], gender: 'male', age: 30,
    pal: P('#252b32', '#b9c6c8', '#2c343c', { feather: '#ece9df' }), hairStyle: 'half', hair: 'silver',
    skin: 'pale', brow: 'thin', expression: 'sly', mask: true, mole: 'eyeR',
  },
  wen_ruhui: {
    match: /wen[_\s-]?ruhui|温如晦/i, outfit: 'scholar', outfitFrom: ['scholar', 'official', 'commoner', 'noble'], gender: 'male', age: 36,
    pal: P('#c9cfc6', '#3f5a64', '#f3f0e4', { ink: '#3a4a50' }), hairStyle: 'topknot', hair: 'black',
    skin: 'pale', brow: 'thin', expression: 'calm', beard: 'goatee', pin: 'wood',
  },
  ye_hongxiao: {
    match: /ye[_\s-]?hongxiao|叶红绡/i, outfit: 'sect', outfitFrom: ['sect', 'disciple'], gender: 'female', age: 20,
    pal: P('#e8e4d6', '#b5442c', '#f7f4ea', { ink: '#2f4a52' }), hairStyle: 'twin', hair: 'black',
    skin: 'warm', brow: 'soft', expression: 'grin', hairBand: '#b5442c', pin: 'ribbon', blush: 1,
  },
  // 要人（按姓名/身份关键词匹配；也接受 appearance.look 显式指定）
  xiao_chengji: {
    match: /xiao[_\s-]?chengji|core_jinghe|萧承稷|景和帝|景和/i, outfit: 'emperor', gender: 'male', age: 42,
    pal: P('#b08a45', '#b5442c', '#f3ead4', { ink: '#3a2c20', gold: '#e0b25a' }), hairStyle: 'topknot', hair: 'black',
    skin: 'warm', brow: 'sharp', expression: 'stern', beard: 'mustache', older: 1,
  },
  chief_councillor: {
    match: /首辅|宰相|阁老|相国|chancellor|prime|chief_councillor/i, outfit: 'official', gender: 'male', age: 56,
    pal: P('#604a6e', '#d5b26c'), hairStyle: 'topknot', hair: 'grey',
    skin: 'warm', brow: 'thin', expression: 'calm', beard: 'long', older: 1,
  },
  clan_head: {
    match: /家主|族长|宗主|clan_head|patriarch/i, outfit: 'noble', gender: 'male', age: 54,
    pal: P('#3f3a44', '#c9a35c'), hairStyle: 'topknot', hair: 'grey',
    skin: 'warm', brow: 'thin', expression: 'stern', beard: 'goatee', older: 1, crown: 'jade',
  },
  frontier_marshal: {
    match: /大帅|元帅|marshal|朔方军大帅|朔方大帅/i, outfit: 'general', gender: 'male', age: 54,
    pal: P('#39414a', '#8f3b2e', '#e0d9c6', { fur: '#ddd8c8' }), hairStyle: 'topknot', hair: 'grey',
    skin: 'tan', brow: 'sharp', expression: 'stern', beard: 'full', older: 1, helmet: true,
  },
  alliance_leader: {
    match: /武林盟主|盟主|alliance_leader/i, outfit: 'sect_leader', gender: 'male', age: 50,
    pal: P('#27424a', '#c9a35c', '#e9e2d0'), hairStyle: 'topknot', hair: 'black',
    skin: 'warm', brow: 'sharp', expression: 'calm', beard: 'goatee', crown: 'gold',
  },
  elder_princess: {
    match: /长公主|公主|princess|elder_princess|萧明棠|mingtang/i, outfit: 'royal', gender: 'female', age: 40,
    pal: P('#6a3a52', '#e0b25a', '#f3ead4'), hairStyle: 'bun', hair: 'black',
    skin: 'fair', brow: 'soft', expression: 'calm', pin: 'gold', pearl: true,
  },
  empress_dowager: {
    match: /太后|empress_dowager|dowager/i, outfit: 'empress', gender: 'female', age: 52,
    pal: P('#7a3a52', '#e0b25a', '#f3ead4', { ink: '#3a2c20', gold: '#e0b25a' }), hairStyle: 'bun', hair: 'grey',
    skin: 'fair', brow: 'soft', expression: 'calm', older: 1, pearl: true,
  },
  crown_prince: {
    match: /太子|皇储|crown_prince/i, outfit: 'royal', gender: 'male', age: 20,
    pal: P('#27424a', '#e0b25a', '#f3ead4'), hairStyle: 'topknot', hair: 'black',
    skin: 'fair', brow: 'straight', expression: 'calm', crown: 'gold',
  },
  empress_shen: {
    match: /沈令仪|shen[_\s-]?lingyi|皇后|empress/i, outfit: 'empress', gender: 'female', age: 38,
    pal: P('#8f332e', '#e8c27a', '#f3ead4', { ink: '#3a2c20', gold: '#e8c27a' }), hairStyle: 'bun', hair: 'black',
    skin: 'fair', brow: 'soft', expression: 'calm', pearl: true,
  },
  sect_master: {
    match: /顾长庚|gu[_\s-]?changgeng|寒山掌门|掌门|sect_master/i, outfit: 'sect_leader', outfitFrom: ['sect_leader', 'sect', 'disciple'], gender: 'male', age: 52,
    pal: P('#dce3dc', '#c9a35c', '#f7f4ea', { ink: '#2f4a52' }), hairStyle: 'topknot', hair: 'grey',
    skin: 'warm', brow: 'thin', expression: 'calm', beard: 'long', crown: 'jade', older: 1,
  },
  su_wenqi: {
    match: /苏问岐|su[_\s-]?wenqi|药王谷主|谷主/i, outfit: 'doctor', outfitFrom: ['doctor', 'sect_leader', 'sect'], gender: 'female', age: 50,
    pal: P('#d6e0d4', '#5d7f58', '#f6f3e9'), hairStyle: 'bun', hair: 'grey',
    skin: 'fair', brow: 'soft', expression: 'calm', pin: 'silver', older: 1,
  },
  lu_hongsheng: {
    match: /陆鸿声|lu[_\s-]?hongsheng|漕帮帮主|帮主/i, outfit: 'sect_leader', outfitFrom: ['sect_leader'], gender: 'male', age: 54,
    pal: P('#2c4a4a', '#d5b26c', '#e6dfcb'), hairStyle: 'topknot', hair: 'grey',
    skin: 'tan', brow: 'sharp', expression: 'calm', beard: 'goatee', crown: 'gold', older: 1,
  },
  xiao_lie: {
    match: /萧烈|xiao[_\s-]?lie|金吾卫统领/i, outfit: 'captain', outfitFrom: ['captain', 'guard'], gender: 'male', age: 38,
    pal: P('#2c3440', '#b5442c', '#ded8c6', { cape: '#8f3b2e' }), hairStyle: 'topknot', hair: 'black',
    skin: 'warm', brow: 'sharp', expression: 'stern', beard: 'stubble', scar: 'browL',
  },
  tuoba_shuo: {
    match: /拓跋朔|tuoba[_\s-]?shuo|使团首领/i, outfit: 'northerner', outfitFrom: ['northerner'], gender: 'male', age: 30,
    pal: P('#4a4038', '#9a5a3e', '#e6dcc8', { fur: '#d8d0bc' }), hairStyle: 'braid', hair: 'brown',
    skin: 'tan', brow: 'sharp', expression: 'bold', earring: false, braidBead: '#c9a35c',
  },
  gao_rang: {
    match: /高让|gao[_\s-]?rang|内侍掌事/i, outfit: 'eunuch', outfitFrom: ['eunuch'], gender: 'male', age: 46,
    pal: P('#4f6b66', '#c9a35c', '#ded8c6'), hairStyle: 'topknot', hair: 'black',
    skin: 'pale', brow: 'thin', expression: 'calm', beard: 'none',
  },
  yan_songxue: {
    match: /严松雪|yan[_\s-]?songxue|寒山长老|长老/i, outfit: 'sect', outfitFrom: ['sect', 'sect_leader'], gender: 'male', age: 58,
    pal: P('#d4ded8', '#5d7f58', '#f6f3e9', { ink: '#2f4a52' }), hairStyle: 'topknot', hair: 'grey',
    skin: 'warm', brow: 'thin', expression: 'cold', beard: 'long', pin: 'jade', older: 1,
  },
  yun_hengwu: {
    match: /云蘅芜|yun[_\s-]?hengwu|教坊|琴师/i, outfit: 'performer', outfitFrom: ['performer'], gender: 'female', age: 25,
    pal: P('#e8dfd4', '#b5442c', '#f6f1e4'), hairStyle: 'bun', hair: 'black',
    skin: 'fair', brow: 'soft', expression: 'calm', pin: 'gold', pearl: true, blush: 1,
  },
  huo_qingfeng: {
    match: /霍青锋|huo[_\s-]?qingfeng|镖局|总镖头/i, outfit: 'guard', outfitFrom: ['sect', 'guard'], gender: 'male', age: 33,
    pal: P('#4a4038', '#b07a45', '#e0d9c6'), hairStyle: 'topknot', hair: 'black',
    skin: 'tan', brow: 'sharp', expression: 'stern', beard: 'stubble', scar: 'browR',
  },
};

/* ==========================================================================
 * 4. 输入解析（健壮、确定性）
 * ========================================================================== */

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normGender(v) {
  const s = String(v ?? '').toLowerCase();
  if (s === 'female' || s === 'f' || s === 'woman' || s === 'girl' || s === '女' || s === '女性' || s === '女子') return 'female';
  if (s === 'male' || s === 'm' || s === 'man' || s === 'boy' || s === '男' || s === '男性' || s === '男子') return 'male';
  return null;
}
function normOutfitKey(v) {
  if (v == null) return null;
  const raw = String(v).trim().toLowerCase();
  if (!raw) return null;
  if (OUTFIT_SET.has(raw)) return raw;
  if (OUTFIT_ALIASES[raw]) return OUTFIT_ALIASES[raw];
  if (OUTFIT_ALIASES[String(v).trim()]) return OUTFIT_ALIASES[String(v).trim()];
  // 子串/关键词
  for (const [k, target] of Object.entries(OUTFIT_ALIASES)) {
    if (k.length >= 2 && raw.includes(k.toLowerCase())) return target;
  }
  return null;
}
function keyFromText(text) {
  const t = String(text || '');
  if (!t) return null;
  // 先试完整别名
  for (const [k, target] of Object.entries(OUTFIT_ALIASES)) {
    if (/[\u4e00-\u9fa5]/.test(k) && t.includes(k)) return target;
  }
  const low = t.toLowerCase();
  for (const [k, target] of Object.entries(OUTFIT_ALIASES)) {
    if (!/[\u4e00-\u9fa5]/.test(k) && k.length >= 3 && low.includes(k)) return target;
  }
  return null;
}
function pickHairStyle(v) {
  const s = String(v ?? '').toLowerCase();
  const map = {
    bun: 'bun', highbun: 'bun', updo: 'bun', 高髻: 'bun', 发髻: 'bun',
    topknot: 'topknot', top: 'topknot', 束发: 'topknot', 小冠: 'topknot',
    loose: 'loose', long: 'loose', straight: 'loose', 披发: 'loose',
    half: 'half', halfup: 'half', 半披: 'half', 半束: 'half',
    pony: 'pony', ponytail: 'pony', 马尾: 'pony', 高马尾: 'pony',
    braid: 'braid', 辫: 'braid', 侧辫: 'braid',
    twinbraid: 'twinbraid', braids: 'twinbraid', 双辫: 'twinbraid',
    twin: 'twin', twintails: 'twin', 双髻: 'twin', 总角: 'twin', 双环髻: 'twin',
    short: 'short', bob: 'short', 短发: 'short',
    messy: 'messy', shaggy: 'messy', 乱发: 'messy',
    wrap: 'wrap', 布巾: 'wrap',
  };
  if (s && map[s]) return map[s];
  for (const [k, target] of Object.entries(map)) if (/[\u4e00-\u9fa5]/.test(k) && s.includes(k)) return target;
  return null;
}

function makeCfg(age, gender) {
  const female = gender === 'female';
  if (age >= 18) {
    return {
      child: false, tier: 'adult', cx: 48, sy: 56, sh: female ? 20 : 23, th: female ? 23 : 26, arm: female ? 20 : 21, bot: 96,
      face: [[43, 24], [52, 24], [55, 26], [57, 29], [58, 33], [58, 39], [57, 42], [54, 45], [51, 47], [49, 48], [48, 49], [47, 48], [45, 47], [42, 45], [39, 42], [38, 39], [38, 33], [39, 29], [41, 26]],
      faceTop: 24, chin: 49, eyeY: 38, browY: 33, noseY: 42, mouthY: 45, earX: 37, earY: 38.5, eyeL: 42, fx: 1.0, hairTop: 18,
    };
  }
  if (age >= 12) {
    return {
      child: true, tier: 'teen', cx: 48, sy: 58, sh: 19, th: 21, arm: 18, bot: 96,
      face: [[43, 23], [52, 23], [55, 25], [58, 29], [59, 33], [59, 39], [58, 43], [55, 46], [52, 48], [50, 48.6], [48, 49], [46, 48.6], [44, 48], [41, 46], [38, 43], [37, 39], [37, 33], [38, 29], [41, 25]],
      faceTop: 23, chin: 49, eyeY: 39, browY: 34, noseY: 43, mouthY: 46, earX: 36, earY: 39.5, eyeL: 41, fx: 1.1, hairTop: 16,
    };
  }
  const toddler = age < 7;
  return {
    child: true, tier: toddler ? 'toddler' : 'child', cx: 48, sy: toddler ? 61 : 60, sh: toddler ? 14 : 16, th: toddler ? 16 : 18, arm: toddler ? 13 : 15, bot: 96,
    face: [[43, 23], [52, 23], [56, 25], [59, 29], [61, 33], [61, 39], [60, 43], [57, 46], [54, 48], [51, 49], [48, 49.5], [45, 49], [42, 48], [39, 46], [36, 43], [35, 39], [35, 33], [37, 29], [40, 25]],
    faceTop: 23, chin: 50, eyeY: 39, browY: 35, noseY: 43, mouthY: 46, earX: 34.5, earY: 39.5, eyeL: 40, fx: 1.3, hairTop: 15,
  };
}

function resolveSkin(v, rng) {
  if (v && typeof v === 'object') {
    const base = v.base || '#eec9a4';
    return { base, lt: v.lt || lighten(base, 0.28), sh: v.sh || darken(base, 0.2), dp: v.dp || darken(base, 0.4) };
  }
  if (typeof v === 'string') {
    const s = v.trim();
    if (SKINS[s.toLowerCase()]) return SKINS[s.toLowerCase()];
    const zh = { 白皙: 'fair', 暖白: 'warm', 小麦: 'tan', 苍白: 'pale', 古铜: 'brown', 健康: 'warm' };
    if (zh[s]) return SKINS[zh[s]];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return { base: s, lt: lighten(s, 0.28), sh: darken(s, 0.2), dp: darken(s, 0.42) };
  }
  return SKINS[SKIN_ORDER[Math.floor(rng() * SKIN_ORDER.length)]];
}
function resolveHairColor(v, rng, age, fallbackName) {
  if (typeof v === 'string') {
    const s = v.trim();
    if (HAIRS[s.toLowerCase()]) return HAIRS[s.toLowerCase()];
    const zh = { 墨黑: 'black', 黑: 'black', 棕: 'brown', 褐: 'brown', 栗: 'chestnut', 灰: 'grey', 灰白: 'grey', 白: 'white', 银: 'silver', 银白: 'silver', 赤: 'auburn' };
    if (zh[s]) return HAIRS[zh[s]];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return { base: s, lt: lighten(s, 0.3), hi: lighten(s, 0.55), sh: darken(s, 0.45) };
  }
  if (fallbackName && HAIRS[fallbackName]) return HAIRS[fallbackName];
  return HAIRS[HAIR_NAMES[Math.floor(rng() * HAIR_NAMES.length)]];
}
function resolveEyeColor(v, rng) {
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (EYE_NAMES[s]) return EYE_NAMES[s];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return s;
  }
  return EYE_COLORS[Math.floor(rng() * EYE_COLORS.length)];
}

const EYE_DARK = '#241c1a';
const LIP_DARK = '#a9614f';
const LIP_ROSE = '#b05a52';
const BROW_DEFAULT = '#3a2b24';

function resolveNpc(npc) {
  const src = npc && typeof npc === 'object' ? npc : {};
  const app = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
  const id = String(src.id ?? src.npcId ?? app.id ?? src.name ?? 'npc');
  const name = String(src.name ?? src.npcName ?? '无名');
  const rawSeed = app.seed ?? src.seed;
  const seed = Number.isFinite(Number(rawSeed)) ? (Number(rawSeed) >>> 0) : hashStr(id + '|' + name);
  const rng = mulberry32(seed || 1);
  const lookHintRaw = app.look ?? app.coreLook ?? app.core ?? src.look ?? src.coreLook ?? '';
  const lookHint = String(lookHintRaw || '');

  // 性别
  let gender = normGender(src.gender ?? app.gender ?? src.sex);
  if (!gender) gender = (hashStr(id + '|g') & 1) === 0 ? 'female' : 'male';

  // 年龄
  let age = Number(src.age ?? app.age);
  if (!Number.isFinite(age)) age = 14 + (hashStr(id + '|a') % 46);
  age = Math.max(0, Math.min(88, Math.round(age)));
  const child = age < 18;
  const cfg = makeCfg(age, gender);

  // 核心 look：appearance.look 显式 → id/name 匹配 → 身份/姓名关键词
  let lookKey = null;
  const hintKey = String(lookHint).trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (hintKey && CORE_LOOKS[hintKey]) lookKey = hintKey;
  if (!lookKey) {
    for (const [k, l] of Object.entries(CORE_LOOKS)) {
      if (l.match && l.match.test(id + ' ' + name + ' ' + lookHint + ' ' + [src.identity, src.job, src.rankTitle, src.positionTitle].filter(Boolean).join(' '))) { lookKey = k; break; }
    }
  }
  const look = lookKey ? CORE_LOOKS[lookKey] : null;

  // 身份/职业文本
  const textAll = [src.identity, src.job, src.rankTitle, src.positionTitle, src.factionName, src.origin, src.title, lookHint].filter(Boolean).join(' ');
  const identity = String(src.identity ?? src.job ?? src.rankTitle ?? '');

  // outfitKey
  let engineKey = normOutfitKey(src.outfitKey ?? app.outfitKey ?? src.outfit);
  if (!engineKey) engineKey = keyFromText(textAll);
  let key = engineKey;
  if (look) {
    if (!key && look.outfit) key = look.outfit;
    else if (look.outfit && look.outfitFrom && look.outfitFrom.includes(key)) key = look.outfit;
    else if (look.outfit && !engineKey) key = look.outfit;
  }
  if (!key) {
    if (src.isEmperor || src.isEmpress) key = src.isEmperor ? 'emperor' : 'empress';
    else if (src.isRuler) key = 'sect_leader';
    else key = ['commoner', 'commoner', 'scholar', 'merchant', 'farmer', 'boatman', 'craftsman', 'guard', 'sect', 'disciple'][Math.floor(rng() * 10)];
  }
  if (src.isEmperor && !engineKey && !(key === 'emperor' || key === 'empress')) key = 'emperor';
  if (src.isEmpress && !engineKey) key = 'empress';
  if (src.isRuler && !engineKey && key !== 'emperor' && key !== 'empress') key = 'sect_leader';

  // 核心 look 可覆盖基础外观字段（不覆盖服装，除非 outfitFrom 允许）
  if (look && look.gender && !normGender(src.gender)) gender = look.gender;
  if (look && look.age && !Number.isFinite(Number(src.age))) age = look.age;
  // 重新计算 child/cfg（性别/年龄可能被 look 修正）
  const childFinal = age < 18;
  const cfgFinal = makeCfg(age, gender);

  // 调色
  let pal;
  if (look && look.pal) pal = look.pal;
  else {
    const arr = PALETTES[key] || PALETTES.commoner;
    pal = arr[Math.floor(rng() * arr.length)];
  }

  // 肤色
  let skin = look && look.skin ? resolveSkin(look.skin, rng) : resolveSkin(app.skin, rng);

  // 发色 + 年龄灰发（核心 look 优先）
  let hairPal;
  if (look && look.hair) {
    hairPal = HAIRS[look.hair] || resolveHairColor(look.hair, rng, age);
  } else if (app.hair != null) {
    hairPal = resolveHairColor(app.hair, rng, age);
  } else {
    hairPal = resolveHairColor(null, rng, age);
  }
  // 46+ 灰发（显式银白/白除外）
  if (age >= 46) {
    const explicitWhite = app.hair === 'white' || app.hair === 'silver' || look?.hair === 'white' || look?.hair === 'silver';
    if (!explicitWhite) {
      if (age >= 64) hairPal = HAIRS.white;
      else if (age >= 54) hairPal = HAIRS.grey;
      else hairPal = { base: mix(hairPal.base, HAIRS.grey.base, 0.55), lt: mix(hairPal.lt, HAIRS.grey.lt, 0.6), hi: HAIRS.grey.hi, sh: mix(hairPal.sh, HAIRS.grey.sh, 0.5) };
    }
  }
  if (look && look.older && look.hair === 'black' && age >= 50) hairPal = HAIRS.grey;

  // 眼睛
  let eyeCol = resolveEyeColor(app.eye, rng);
  if (look && look.eye) eyeCol = resolveEyeColor(look.eye, rng);

  // 发型
  const defaultHair = (() => {
    if (look && look.hairStyle) return look.hairStyle;
    if (child) {
      if (age < 7) return 'twin';
      if (age < 12) return gender === 'female' ? 'twin' : 'short';
      return gender === 'female' ? 'half' : 'short';
    }
    const f = { commoner: 'bun', farmer: 'wrap', scholar: 'bun', merchant: 'bun', boatman: 'pony', craftsman: 'wrap', beggar: 'messy', prisoner: 'messy', official: 'bun', eunuch: 'bun', general: 'pony', captain: 'pony', guard: 'bun', sect: 'bun', disciple: 'twin', sect_leader: 'bun', doctor: 'half', storyteller: 'bun', assassin: 'pony', northerner: 'twinbraid', noble: 'bun', royal: 'bun', emperor: 'bun', empress: 'bun', taoist: 'bun', performer: 'bun' };
    const m = { commoner: 'topknot', farmer: 'wrap', scholar: 'topknot', merchant: 'topknot', boatman: 'topknot', craftsman: 'short', beggar: 'messy', prisoner: 'messy', official: 'topknot', eunuch: 'topknot', general: 'topknot', captain: 'topknot', guard: 'topknot', sect: 'topknot', disciple: 'topknot', sect_leader: 'topknot', doctor: 'topknot', storyteller: 'topknot', assassin: 'topknot', northerner: 'braid', noble: 'topknot', royal: 'topknot', emperor: 'topknot', empress: 'topknot', taoist: 'topknot', performer: 'topknot' };
    return (gender === 'female' ? f : m)[key] || (gender === 'female' ? 'bun' : 'topknot');
  })();
  let hairStyle = (look && look.hairStyle) || pickHairStyle(app.hairStyle) || defaultHair;
  if (child && ['bun', 'topknot', 'wrap'].includes(hairStyle) && !look?.hairStyle) {
    hairStyle = age < 12 ? 'twin' : gender === 'female' ? 'half' : 'short';
  }
  // 布巾/头饰覆盖类
  if (app.hairStyle && pickHairStyle(app.hairStyle)) hairStyle = pickHairStyle(app.hairStyle);

  // 表情 / 眉 / 胡须 / 痣 / 疤 / 腮红
  const traitText = Array.isArray(src.traits) ? src.traits.map((t) => (typeof t === 'string' ? t : (t?.name || t?.id || ''))).join(' ') : '';
  let expression = String(app.expression || look?.expression || 'calm');
  if (!app.expression && !look?.expression) {
    const seedPick = ['calm', 'calm', 'smile', 'calm', 'cold', 'stern', 'smile', 'pout', 'sly', 'grin'][Math.floor(rng() * 10)];
    expression = seedPick;
    if (/笑|活泼|开朗|嘴甜|爱闹|乐观/.test(traitText)) expression = 'grin';
    else if (/冷|清冷|孤|寡言|腹黑|城府/.test(traitText)) expression = 'cold';
    else if (/傲|骄/.test(traitText)) expression = 'pout';
    else if (/野|直率|英气/.test(traitText)) expression = 'bold';
    else if (/病|弱|深沉/.test(traitText)) expression = 'calm';
  }
  let brow = String(app.brow || look?.brow || '');
  if (!brow) {
    if (child) brow = 'soft';
    else if (gender === 'female') brow = ['soft', 'soft', 'calm', 'sharp'][Math.floor(rng() * 4)];
    else brow = ['straight', 'straight', 'sharp', 'thin', 'raised'][Math.floor(rng() * 5)];
  }
  let beard = app.beard ?? look?.beard ?? null;
  if (beard == null) {
    if (gender === 'male' && !child) {
      if (age >= 62) beard = ['goatee', 'long', 'full', 'mustache'][Math.floor(rng() * 4)];
      else if (age >= 48) beard = ['none', 'mustache', 'goatee', 'stubble'][Math.floor(rng() * 4)];
      else if (age >= 34) beard = rng() < 0.22 ? 'stubble' : 'none';
      else beard = 'none';
    } else beard = 'none';
  }
  if (key === 'eunuch') beard = 'none';
  // appearance.accent（仅居民/无核心 look 时生效；核心用手工 look）
  const accRaw = String(app.accent || '').toLowerCase();
  let accentScar = null, accentMask = false, accentVeil = false, accentMark = false, accentEarring = false;
  if (!look) {
    if (accRaw === 'scar') accentScar = ['browL', 'cheekL', 'cheekR', 'browR'][Math.floor(rng() * 4)];
    else if (accRaw === 'mask') accentMask = true;
    else if (accRaw === 'veil') accentVeil = true;
    else if (accRaw === 'mark') accentMark = true;
    else if (accRaw === 'earring') accentEarring = true;
  }
  let mole = app.mole ?? look?.mole ?? null;
  if (mole == null && !look) {
    if (rng() < (gender === 'female' ? 0.24 : 0.12)) mole = ['eyeL', 'eyeR', 'lip', 'cheekL', 'cheekR'][Math.floor(rng() * 5)];
    else mole = null;
  }
  let scar = look?.scar ?? app.scar ?? accentScar ?? null;
  if (scar == null && !look && !child && rng() < 0.08) scar = ['browL', 'cheekL', 'cheekR', 'browR'][Math.floor(rng() * 4)];
  const freckles = app.freckles ?? (child ? rng() < 0.35 : !look && gender === 'female' && rng() < 0.1);
  const blush = app.blush ?? look?.blush ?? (child ? 1 : (gender === 'female' ? (rng() < 0.6 ? 1 : 0) : 0));
  const ageLines = age >= 60 ? 3 : age >= 52 ? 2 : age >= 46 ? 1 : 0;

  // 核心配饰开关
  const flags = {
    helmet: look?.helmet,
    crown: look?.crown || app.crown || null,
    pin: look?.pin || app.pin || null,
    mask: look?.mask ?? accentMask ?? (key === 'assassin' && !app.noMask) ?? false,
    veil: look?.veil ?? accentVeil ?? false,
    mark: look?.mark ?? accentMark ?? false,
    headband: look?.headband || app.headband || null,
    hairBand: look?.hairBand || app.hairBand || null,
    earring: look?.earring ?? accentEarring ?? (key === 'northerner' ? true : (gender === 'female' && !child ? rng() < 0.3 : false)),
    pearl: look?.pearl ?? false,
    scarf: look?.scarf ?? false,
    older: look?.older ?? 0,
    braidBead: look?.braidBead || null,
    feather: look?.feather || null,
    outfitOverride: false,
  };

  // 摘要 key（缓存）
  // 脸型（appearance.face：oval / sharp / round / long；不改变年龄模型）
  const faceShape = String(app.face || '').toLowerCase();
  if (faceShape && ['sharp', 'round', 'long'].includes(faceShape)) {
    const pts = cfgFinal.face.map(([x, y]) => [x, y]);
    if (faceShape === 'round') {
      for (const q of pts) { if (q[1] >= 32 && q[1] <= 46) q[0] += q[0] < 48 ? -1 : 1; }
      cfgFinal.fx += 0.08;
    } else if (faceShape === 'sharp') {
      for (const q of pts) { if (q[1] >= 41) q[0] += q[0] < 48 ? 1 : -1; else if (q[1] >= 33 && q[1] <= 39) q[0] += q[0] < 48 ? 0.5 : -0.5; }
    } else if (faceShape === 'long') {
      for (const q of pts) { if (q[1] >= 46) q[1] += 1; else if (q[1] >= 36) q[0] += q[0] < 48 ? 0.6 : -0.6; }
      cfgFinal.chin += 1; cfgFinal.mouthY += 0; cfgFinal.faceTop -= 0.5;
    }
    cfgFinal.face = pts;
  }

  const cacheKey = [key, gender, age, ageLines, seed, hairStyle, hairPal.base, skin.base, eyeCol, expression, brow, beard, mole, scar, freckles ? 1 : 0, blush ? 1 : 0, lookKey || '', flags.crown || '', flags.pin || '', flags.helmet === false ? 'noh' : 'h', flags.mask ? 'm' : '', flags.veil ? 'v' : '', flags.mark ? 'k' : '', flags.hairBand || '', flags.headband || '', flags.earring ? 'e' : '', flags.pearl ? 'p' : '', flags.older || '', flags.braidBead || '', faceShape].join('|');

  return {
    id, name, age, gender, child: childFinal, cfg: cfgFinal, seed, rng,
    key, lookKey, look, identity, isCore: !!src.isCore, isEmperor: !!src.isEmperor, isRuler: !!src.isRuler,
    pal, skin, hairPal, eyeCol, hairStyle, expression, brow, beard, mole, scar, freckles, blush, ageLines, flags,
    cacheKey,
  };
}

/* ==========================================================================
 * 5. 五官 / 头发
 * ========================================================================== */

function drawEye(L, x0, y, eyeCol, skin, female, child) {
  // 眼线
  rect(L, x0, y - 1, 5, 1, EYE_DARK);
  px(L, x0 - 1, y - 1, '#4a382e');
  // 眼白 / 高光 / 瞳
  px(L, x0, y, '#f6ecd9');
  px(L, x0 + 1, y, '#f3e7d1');
  px(L, x0 + 2, y, eyeCol);
  px(L, x0 + 3, y, EYE_DARK);
  px(L, x0 + 4, y, '#ead9bd');
  px(L, x0, y + 1, skin.sh);
  px(L, x0 + 1, y + 1, EYE_DARK);
  px(L, x0 + 2, y + 1, EYE_DARK);
  px(L, x0 + 3, y + 1, EYE_DARK);
  px(L, x0 + 4, y + 1, skin.sh);
  // 下眼睑柔光
  px(L, x0 + 1, y + 2, skin.lt, 0.65); px(L, x0 + 2, y + 2, skin.lt, 0.65); px(L, x0 + 3, y + 2, skin.lt, 0.6);
  if (female || child) px(L, x0 - 1, y - 1, '#3a2c26', 0.8);
}

function drawBrow(L, cfg, side, style, color, child, female) {
  const lx = side === 'L' ? cfg.eyeL - 1 : 95 - (cfg.eyeL + 4);
  const y = cfg.browY;
  const x = (i) => lx + i;
  const put = (i, dy, a = 1) => px(L, x(i), y + dy, color, a);
  if (child) {
    if (style === 'sharp') { put(0, 1); put(1, 1); put(2, 1); put(3, 0); put(4, 0); put(5, 0); }
    else { put(0, 1, 0.9); put(1, 1); put(2, 0); put(3, 0); put(4, 0); put(5, 1, 0.85); }
    return;
  }
  if (style === 'sharp') {
    // 英气：外高内低
    put(0, 0); put(1, 0); put(2, 1); put(3, 1); put(4, 1); put(5, 1);
    put(2, 0, 0.45); put(3, 0, 0.35);
  } else if (style === 'soft' || style === 'calm') {
    put(0, 1); put(1, 1); put(2, 0); put(3, 0); put(4, 0); put(5, 0);
    put(3, 1, 0.35);
  } else if (style === 'thin') {
    if (side === 'L') { put(0, 1); put(1, 0); put(2, 0); put(3, 0); put(4, 0); put(5, 0); }
    else { put(0, 0); put(1, 0); put(2, 0); put(3, 0); put(4, 0); put(5, 1); }
  } else if (style === 'raised') {
    put(0, 0); put(1, 0); put(2, 0); put(3, 0); put(4, 0); put(5, 0);
    put(0, 1, 0.5); put(1, 1, 0.5);
  } else { // straight
    put(0, 1); put(1, 1); put(2, 0); put(3, 0); put(4, 0); put(5, 0);
    put(2, 1, 0.7); put(3, 1, 0.7); put(4, 1, 0.5);
  }
}

function drawMouth(L, cfg, o) {
  const { cx, mouthY, child } = cfg;
  const female = o.gender === 'female';
  const ex = o.expression;
  if (child) {
    // 儿童小嘴
    if (ex === 'grin') {
      rect(L, cx - 2, mouthY, 5, 1, LIP_ROSE);
      px(L, cx - 3, mouthY - 1, '#c98a70'); px(L, cx + 3, mouthY - 1, '#c98a70');
      px(L, cx - 2, mouthY + 1, '#d98f80'); px(L, cx + 2, mouthY + 1, '#d98f80');
    } else {
      rect(L, cx - 2, mouthY, 4, 1, LIP_ROSE);
      px(L, cx - 3, mouthY - 1, '#c98a70', 0.8); px(L, cx + 2, mouthY - 1, '#c98a70', 0.8);
      px(L, cx - 1, mouthY + 1, '#d98f80', 0.8); px(L, cx, mouthY + 1, '#d98f80', 0.8);
    }
    return;
  }
  const w = female ? 6 : 4;
  const x0 = cx - Math.floor(w / 2) - (female ? 1 : 0); // female: cx-3..cx+2? center 47.5
  // 用中心 47.5 排列：成人女 6px: 45..50；男 4px: 46..49
  const left = 47.5 - (female ? 3 : 2) + 0.5 - 0.5; // 45 or 46
  const xa = female ? 45 : 46;
  const xb = female ? 50 : 49;
  const lip = female ? LIP_ROSE : LIP_DARK;
  if (ex === 'grin') {
    rect(L, xa - 1, mouthY, (xb - xa + 1) + 2, 1, lip);
    px(L, xa - 2, mouthY - 1, '#c98a70'); px(L, xb + 2, mouthY - 1, '#c98a70');
    rect(L, xa, mouthY + 1, xb - xa + 1, 1, female ? '#d98f80' : '#c98a70', 0.9);
    px(L, xa + 1, mouthY + 1, '#f0b8a0', 0.8);
  } else if (ex === 'pout') {
    rect(L, xa, mouthY, xb - xa + 1, 1, lip);
    px(L, xa - 1, mouthY, '#c98a70'); px(L, xb + 1, mouthY, '#c98a70');
    rect(L, xa + 1, mouthY + 1, xb - xa - 1, 1, '#d98f80', 0.95);
    px(L, xa, mouthY + 1, '#e0a08c', 0.6); px(L, xb, mouthY + 1, '#e0a08c', 0.6);
  } else if (ex === 'cold' || ex === 'stern') {
    rect(L, xa, mouthY, xb - xa + 1, 1, lip);
    px(L, xa - 1, mouthY + 1, '#c98a70', 0.7); px(L, xb + 1, mouthY + 1, '#c98a70', 0.7);
    px(L, xa + 1, mouthY + 1, '#c98a70', 0.45); px(L, xb - 1, mouthY + 1, '#c98a70', 0.45);
  } else if (ex === 'smile') {
    rect(L, xa, mouthY, xb - xa + 1, 1, lip);
    px(L, xa - 1, mouthY - 1, '#c98a70'); px(L, xb + 1, mouthY - 1, '#c98a70');
    px(L, xa, mouthY, '#b56e5b'); px(L, xb, mouthY, '#b56e5b');
    if (female) { px(L, xa + 1, mouthY + 1, '#d98f80', 0.9); px(L, xb - 1, mouthY + 1, '#d98f80', 0.9); }
    else { px(L, 47, mouthY + 1, '#d2a086', 0.8); px(L, 48, mouthY + 1, '#d2a086', 0.8); }
  } else if (ex === 'sly') {
    rect(L, xa, mouthY, xb - xa + 1, 1, lip);
    px(L, xa - 1, mouthY - 1, '#c98a70'); px(L, xb + 1, mouthY - 1, '#c98a70', 0.7);
    px(L, xa + 1, mouthY + 1, '#d98f80', 0.7);
  } else if (ex === 'bold') {
    rect(L, xa, mouthY, xb - xa + 1, 1, lip);
    px(L, xa - 1, mouthY - 1, '#c98a70'); px(L, xb + 1, mouthY - 1, '#c98a70');
    px(L, xa + 1, mouthY + 1, '#d2a086', 0.7); px(L, xb - 1, mouthY + 1, '#d2a086', 0.7);
  } else { // calm
    rect(L, xa, mouthY, xb - xa + 1, 1, lip);
    px(L, xa - 1, mouthY, '#c98a70', 0.8); px(L, xb + 1, mouthY, '#c98a70', 0.8);
    if (female) { px(L, xa + 1, mouthY + 1, '#d98f80', 0.85); px(L, xb - 1, mouthY + 1, '#d98f80', 0.85); }
    else { px(L, 47, mouthY + 1, '#d2a086', 0.7); px(L, 48, mouthY + 1, '#d2a086', 0.7); }
  }
}

function drawBeard(L, o) {
  const { beard, cfg, hairPal } = o;
  if (!beard || beard === 'none' || o.gender !== 'male' || o.child) return;
  const c = hairPal.base, lt = hairPal.lt, dp = hairPal.sh;
  const { cx, mouthY, chin } = cfg;
  if (beard === 'stubble') {
    for (const [x, y] of [[cx - 5, mouthY + 2], [cx - 3, mouthY + 3], [cx - 1, mouthY + 3], [cx + 1, mouthY + 3], [cx + 3, mouthY + 3], [cx + 5, mouthY + 2], [cx - 2, mouthY + 4], [cx + 2, mouthY + 4], [cx, mouthY + 4]]) px(L, x, y, c, 0.55);
  } else if (beard === 'mustache') {
    px(L, cx - 4, mouthY - 1, c, 0.9); px(L, cx - 3, mouthY - 2, c); px(L, cx - 2, mouthY - 2, c, 0.9);
    px(L, cx + 3, mouthY - 1, c, 0.9); px(L, cx + 2, mouthY - 2, c); px(L, cx + 1, mouthY - 2, c, 0.9);
    px(L, cx - 5, mouthY, c, 0.7); px(L, cx + 4, mouthY, c, 0.7);
  } else if (beard === 'goatee') {
    px(L, cx - 4, mouthY - 1, c, 0.9); px(L, cx - 3, mouthY - 2, c); px(L, cx - 2, mouthY - 2, c, 0.9);
    px(L, cx + 3, mouthY - 1, c, 0.9); px(L, cx + 2, mouthY - 2, c); px(L, cx + 1, mouthY - 2, c, 0.9);
    px(L, cx - 5, mouthY, c, 0.7); px(L, cx + 4, mouthY, c, 0.7);
    poly(L, [[cx - 2, chin - 1], [cx + 2, chin - 1], [cx + 3, chin + 3], [cx + 1, chin + 8], [cx, chin + 9], [cx - 1, chin + 8], [cx - 3, chin + 3]], c);
    px(L, cx - 1, chin + 1, lt); px(L, cx, chin + 3, lt, 0.8); px(L, cx + 2, chin + 4, dp, 0.8);
  } else if (beard === 'long') {
    px(L, cx - 4, mouthY - 1, c, 0.9); px(L, cx - 3, mouthY - 2, c); px(L, cx - 2, mouthY - 2, c, 0.9);
    px(L, cx + 3, mouthY - 1, c, 0.9); px(L, cx + 2, mouthY - 2, c); px(L, cx + 1, mouthY - 2, c, 0.9);
    px(L, cx - 5, mouthY + 1, c, 0.8); px(L, cx + 4, mouthY + 1, c, 0.8);
    poly(L, [[cx - 3, chin - 1], [cx + 3, chin - 1], [cx + 4, chin + 4], [cx + 3, chin + 10], [cx + 1, chin + 16], [cx, chin + 18], [cx - 1, chin + 16], [cx - 3, chin + 10], [cx - 4, chin + 4]], c);
    line(L, cx - 1, chin + 2, cx - 1, chin + 13, lt, 1, 0.8);
    line(L, cx + 1, chin + 4, cx + 1, chin + 14, dp, 1, 0.9);
    px(L, cx - 2, chin + 7, lt, 0.7); px(L, cx + 2, chin + 9, dp, 0.8);
    line(L, cx, chin + 16, cx, chin + 19, c, 1);
  } else if (beard === 'full') {
    // 络腮
    poly(L, [[cx - 8, mouthY - 1], [cx - 6, mouthY - 2], [cx - 2, mouthY - 2], [cx + 2, mouthY - 2], [cx + 6, mouthY - 2], [cx + 8, mouthY - 1], [cx + 7, chin + 3], [cx + 4, chin + 8], [cx, chin + 11], [cx - 4, chin + 8], [cx - 7, chin + 3]], c);
    px(L, cx - 4, mouthY - 1, c); px(L, cx - 3, mouthY - 2, c); px(L, cx + 3, mouthY - 1, c); px(L, cx + 2, mouthY - 2, c);
    line(L, cx - 5, mouthY + 2, cx - 4, chin + 4, lt, 1, 0.7);
    line(L, cx + 4, mouthY + 2, cx + 4, chin + 5, dp, 1, 0.8);
    px(L, cx - 1, chin + 5, lt, 0.7); px(L, cx + 2, chin + 6, dp, 0.7);
  }
}

function drawAgeLines(L, o) {
  const { ageLines, cfg, skin, eyeL } = o;
  if (!ageLines) return;
  const { cx, eyeY, browY, mouthY } = cfg;
  const c = skin.dp, a = 0.55;
  // 眼下细纹
  if (ageLines >= 2) { px(L, cfg.eyeL - 1, eyeY + 2, c, 0.45); px(L, 96 - cfg.eyeL, eyeY + 2, c, 0.45); }
  // 鱼尾纹
  px(L, cfg.eyeL - 2, eyeY - 1, c, a); px(L, cfg.eyeL - 3, eyeY, c, a * 0.8);
  px(L, 95 - (cfg.eyeL - 2), eyeY - 1, c, a); px(L, 95 - (cfg.eyeL - 3), eyeY, c, a * 0.8);
  // 法令纹
  px(L, cx - 5, mouthY - 2, c, a * 0.8); px(L, cx - 6, mouthY - 1, c, a * 0.7);
  px(L, cx + 5, mouthY - 2, c, a * 0.8); px(L, cx + 6, mouthY - 1, c, a * 0.7);
  if (ageLines >= 2) {
    px(L, cx - 3, browY - 4, skin.sh, 0.6); px(L, cx - 2, browY - 4, skin.sh, 0.6); px(L, cx - 1, browY - 4, skin.sh, 0.6);
    px(L, cx + 1, browY - 4, skin.sh, 0.6); px(L, cx + 2, browY - 4, skin.sh, 0.6); px(L, cx + 3, browY - 4, skin.sh, 0.6);
    px(L, cx - 4, browY - 5, skin.sh, 0.45); px(L, cx + 4, browY - 5, skin.sh, 0.45);
  }
  if (ageLines >= 3) {
    px(L, cx - 4, mouthY - 3, c, a * 0.6); px(L, cx - 5, mouthY - 4, c, a * 0.5);
    px(L, cx + 4, mouthY - 3, c, a * 0.6); px(L, cx + 5, mouthY - 4, c, a * 0.5);
    px(L, cfg.eyeL - 2, eyeY + 1, c, 0.45); px(L, 96 - cfg.eyeL, eyeY + 1, c, 0.45);
  }
}

function drawHead(d, o) {
  const { cfg, skin, eyeCol, gender } = o;
  const female = gender === 'female';
  const child = o.child;
  const cx = cfg.cx;
  const gy = o.beard === 'long' || o.beard === 'full' || o.beard === 'goatee'; // 胡须
  layer(d, (L) => {
    // 耳
    ellipse(L, cfg.earX, cfg.earY, 2.0, 2.9, skin.sh);
    ellipse(L, 96 - cfg.earX, cfg.earY, 2.0, 2.9, skin.sh);
    px(L, cfg.earX - 0.5, cfg.earY - 1.2, skin.base); px(L, cfg.earX - 0.5, cfg.earY - 0.2, skin.lt);
    px(L, 96 - cfg.earX - 0.5, cfg.earY - 0.2, skin.sh); px(L, 96 - cfg.earX, cfg.earY + 1, skin.dp);
    if (o.flags.earring) {
      const ex = 96 - cfg.earX;
      px(L, ex + 1.5, cfg.earY + 3, '#c9a35c'); px(L, ex + 1.5, cfg.earY + 4, '#e8cc89'); px(L, ex + 2.5, cfg.earY + 5, '#8a6a3e');
      px(L, ex + 1.5, cfg.earY + 6, '#b5442c'); px(L, ex + 1.5, cfg.earY + 7, '#7c2a2c');
    }

    // 颈
    poly(L, [[45, cfg.chin - 3], [51, cfg.chin - 3], [52, cfg.sy + 1], [50, cfg.sy + 4], [46, cfg.sy + 4], [44, cfg.sy + 1]], skin.sh);
    poly(L, [[46, cfg.chin - 1], [50, cfg.chin - 1], [50, cfg.sy + 2], [48, cfg.sy + 3], [46, cfg.sy + 1]], skin.base);
    px(L, 46, cfg.chin, skin.lt); px(L, 47, cfg.chin, skin.lt); px(L, 46, cfg.chin + 1, skin.lt);
    px(L, 49, cfg.chin + 2, skin.sh); px(L, 49, cfg.chin + 3, skin.sh);
    rect(L, 46, cfg.sy - 1, 4, 2, skin.sh, 0.8);

    // 脸
    poly(L, cfg.face, skin.base);
    fillMasked(L, polyMask(cfg.face), (T) => {
      const fx = cfg.fx, ft = cfg.faceTop;
      // 刘海投影
      rect(T, cx - 9 * fx, ft + 1, 18 * fx, 3, skin.sh, 0.42);
      // 右半脸暗面
      poly(T, [[cx + 2, ft + 2], [cx + 8 * fx, ft + 4], [cx + 10 * fx, ft + 10], [cx + 9 * fx, ft + 16], [cx + 6 * fx, ft + 20], [cx + 2, ft + 23], [cx, ft + 21], [cx + 4 * fx, ft + 17], [cx + 5 * fx, ft + 11], [cx + 4 * fx, ft + 6]], skin.sh, 0.9);
      // 下颌暗面
      rect(T, cx - 5, cfg.chin - 5, 11, 3, skin.sh, 0.4);
      // 左颊受光
      poly(T, [[cx - 8 * fx, ft + 9], [cx - 3, ft + 7], [cx - 2, ft + 14], [cx - 4, ft + 20], [cx - 6 * fx, ft + 18], [cx - 9 * fx, ft + 14]], skin.lt, 0.85);
      rect(T, cx - 3, ft + 3, 6, 4, skin.lt, 0.5);
      // 下巴高光
      px(T, cx - 1, cfg.chin - 4, skin.lt); px(T, cx, cfg.chin - 4, skin.lt);
      // 腮红
      if (o.blush) {
        px(T, cx - 7 * fx, ft + 17, '#e8a98c', 0.65); px(T, cx - 6 * fx, ft + 17, '#e8a98c', 0.45);
        px(T, cx + 6 * fx, ft + 17, '#e0a084', 0.5); px(T, cx + 7 * fx, ft + 17, '#e0a084', 0.35);
      }
      // 鼻梁受光
      px(T, cx - 1, cfg.noseY - 3, skin.lt, 0.75);
      // 雀斑
      if (o.freckles) {
        for (const [dx, dy] of [[-6, 15], [-5, 16], [-7, 16], [6, 15], [5, 16], [7, 16], [-4, 14], [4, 14]]) px(T, cx + Math.round(dx * 0.9), ft + dy, '#b07e5c', 0.6);
      }
      // 皱纹底纹
      if (o.ageLines >= 2) {
        px(T, cx - 5, cfg.mouthY - 2, skin.dp, 0.45); px(T, cx + 5, cfg.mouthY - 2, skin.dp, 0.45);
      }
    });

    // 眉
    drawBrow(L, cfg, 'L', o.brow, o.look?.browColor || BROW_DEFAULT, child, female);
    drawBrow(L, cfg, 'R', o.brow, o.look?.browColor || BROW_DEFAULT, child, female);

    // 眼
    drawEye(L, cfg.eyeL, cfg.eyeY, eyeCol, skin, female, child);
    drawEye(L, 95 - (cfg.eyeL + 4), cfg.eyeY, eyeCol, skin, female, child);

    // 鼻
    px(L, cx - 1, cfg.noseY - 1, '#fbead2');
    px(L, cx, cfg.noseY, skin.sh); px(L, cx + 1, cfg.noseY, '#e6c29e');
    px(L, cx, cfg.noseY + 1, skin.dp); px(L, cx - 1, cfg.noseY + 1, '#e8c3a0');
    if (!child) { px(L, cx + 1, cfg.noseY + 1, '#e0b690', 0.7); }

    // 唇
    drawMouth(L, cfg, o);

    // 胡须
    drawBeard(L, o);

    // 年龄纹
    drawAgeLines(L, o);

    // 额间花钿（appearance.accent === 'mark'）
    if (o.flags.mark) {
      const mx = cx, my = cfg.browY - 4;
      const R = '#c24d3a', RL = '#e07d60', RD = '#8f3327';
      px(L, mx, my, '#e8b06a'); px(L, mx, my - 1, RL); px(L, mx - 1, my, R); px(L, mx + 1, my, R); px(L, mx, my + 1, RD);
      px(L, mx - 2, my, RL, 0.85); px(L, mx + 2, my, RL, 0.85);
      px(L, mx - 1, my - 1, RL, 0.8); px(L, mx + 1, my - 1, RL, 0.8);
      px(L, cfg.eyeL - 2, cfg.eyeY, '#c05644', 0.8); px(L, 95 - (cfg.eyeL - 2), cfg.eyeY, '#c05644', 0.8);
    }

    // 痣
    if (o.mole) {
      const m = o.mole;
      const pos = {
        eyeL: [cfg.eyeL - 2, cfg.eyeY + 2], eyeR: [96 - cfg.eyeL + 1, cfg.eyeY + 2], lip: [cx + 3, cfg.mouthY + 2],
        cheekL: [cx - 6, cfg.mouthY - 2], cheekR: [cx + 6, cfg.mouthY - 2],
      }[m] || [cfg.eyeL - 2, cfg.eyeY + 2];
      px(L, pos[0], pos[1], '#3a2a24'); px(L, pos[0], pos[1] + 1, '#5a4136', 0.7);
    }
    // 疤
    if (o.scar) {
      const pts = o.scar === 'cheekL' || o.scar === 'browL'
        ? [[cfg.eyeL - 2, cfg.browY - 1], [cfg.eyeL - 3, cfg.browY + 1], [cfg.eyeL - 2, cfg.browY + 3], [cfg.eyeL - 2, cfg.eyeY + 1], [cfg.eyeL - 1, cfg.eyeY + 3], [cfg.eyeL, cfg.eyeY + 5], [cfg.eyeL + 1, cfg.eyeY + 6]]
        : [[96 - cfg.eyeL + 2, cfg.browY - 1], [96 - cfg.eyeL + 3, cfg.browY + 1], [96 - cfg.eyeL + 2, cfg.browY + 3], [96 - cfg.eyeL + 2, cfg.eyeY + 1], [96 - cfg.eyeL + 1, cfg.eyeY + 3], [96 - cfg.eyeL, cfg.eyeY + 5], [96 - cfg.eyeL - 1, cfg.eyeY + 6]];
      for (const [x, y] of pts) px(L, x, y, '#fbe9d6');
      px(L, pts[1][0] + 1, pts[1][1], '#c08a6c', 0.8); px(L, pts[3][0] + 1, pts[3][1], '#c08a6c', 0.8); px(L, pts[5][0] + 1, pts[5][1], '#c08a6c', 0.8);
    }
  }, INK);
}

/* ---------- 头发 ---------- */

function hairFrames(cfg, child) {
  // 返回 {sideL, sideR, cap}
  if (!child) {
    const sideL = [[38, 25], [42, 21], [47, 19], [49, 19], [47, 23], [43, 26], [40, 30], [39, 34], [39, 40], [39, 44], [38, 47], [36, 46], [33, 43], [33, 38], [34, 32], [35, 28]];
    const cap = [[36, 31], [37, 25], [41, 20], [46, 18], [50, 18], [54, 19], [58, 23], [60, 28], [60, 32], [58, 29], [54, 26], [50, 24], [47, 24], [43, 26], [40, 30], [38, 34]];
    return { sideL, sideR: mirrorPts(sideL), cap };
  }
  const sideL = [[35, 25], [39, 20], [44, 17], [47, 17], [46, 21], [42, 24], [38, 28], [36, 33], [35, 39], [35, 44], [34, 47], [31, 46], [29, 43], [29, 38], [30, 32], [32, 28]];
  const cap = [[32, 31], [33, 24], [38, 18], [44, 15], [50, 15], [56, 17], [61, 22], [63, 29], [63, 33], [60, 30], [56, 26], [51, 24], [47, 24], [42, 26], [38, 30], [36, 34]];
  return { sideL, sideR: mirrorPts(sideL), cap };
}

function drawHairBack(d, o) {
  const { hairStyle, hairPal, cfg, child } = o;
  if (!['loose', 'half', 'messy', 'twinbraid', 'braid', 'pony'].includes(hairStyle)) return;
  const { cx, sy } = cfg;
  layer(d, (L) => {
    if (hairStyle === 'loose' || hairStyle === 'half') {
      const w = child ? 17 : 18;
      poly(L, [[cx - 11, cfg.faceTop], [cx - w, cfg.faceTop + 8], [cx - w - 2, sy + 4], [cx - w - 3, 96], [cx + w + 3, 96], [cx + w + 2, sy + 4], [cx + w, cfg.faceTop + 8], [cx + 11, cfg.faceTop]], hairPal.base);
      poly(L, [[cx + 5, cfg.faceTop + 4], [cx + w, cfg.faceTop + 10], [cx + w + 1, 96], [cx + 5, 96]], hairPal.sh, 0.9);
      line(L, cx - w + 2, cfg.faceTop + 12, cx - w + 1, 94, hairPal.lt, 1, 0.55);
      line(L, cx + w - 3, cfg.faceTop + 16, cx + w - 2, 94, hairPal.sh, 1, 0.8);
    } else if (hairStyle === 'messy') {
      poly(L, [[cx - 12, cfg.faceTop], [cx - 16, cfg.faceTop + 10], [cx - 16, sy + 8], [cx - 13, sy + 18], [cx - 15, sy + 22], [cx - 8, sy + 20], [cx + 8, sy + 20], [cx + 15, sy + 22], [cx + 13, sy + 18], [cx + 16, sy + 8], [cx + 16, cfg.faceTop + 10], [cx + 12, cfg.faceTop]], hairPal.base);
      line(L, cx - 13, cfg.faceTop + 10, cx - 12, sy + 16, hairPal.lt, 1, 0.6);
      line(L, cx + 13, cfg.faceTop + 12, cx + 12, sy + 16, hairPal.sh, 1, 0.8);
    } else if (hairStyle === 'twinbraid' || hairStyle === 'braid') {
      poly(L, [[cx - 11, cfg.faceTop], [cx - 14, cfg.faceTop + 10], [cx - 14, sy + 2], [cx - 10, sy + 8], [cx + 10, sy + 8], [cx + 14, sy + 2], [cx + 14, cfg.faceTop + 10], [cx + 11, cfg.faceTop]], hairPal.base);
      line(L, cx + 11, cfg.faceTop + 12, cx + 12, sy + 4, hairPal.sh, 1, 0.8);
    } else if (hairStyle === 'pony') {
      // 马尾后层（前层另画）
      poly(L, [[cx - 10, cfg.faceTop], [cx - 13, cfg.faceTop + 10], [cx - 13, sy + 4], [cx - 8, sy + 10], [cx + 8, sy + 10], [cx + 13, sy + 4], [cx + 13, cfg.faceTop + 10], [cx + 10, cfg.faceTop]], hairPal.base);
    }
  }, HAIR_OUT);
}

function bangsFor(style, cfg, child, variant) {
  const top = cfg.faceTop, cx = cfg.cx;
  if (child) {
    const v = variant % 3;
    if (v === 0) { // 细碎齐刘海
      return { l: [[33, 29], [36, 22], [42, 18], [46, 18], [45, 21], [41, 25], [38, 30], [37, 34], [35, 33]], r: mirrorPts([[33, 29], [36, 22], [42, 18], [46, 18], [45, 21], [41, 25], [38, 30], [37, 34], [35, 33]]), strands: [[46, 21, 45, 31], [50, 20, 51, 30], [43, 23, 42, 32]] };
    }
    if (v === 1) { // 中分
      return { l: [[33, 29], [36, 22], [42, 18], [46, 18], [45, 21], [42, 24], [38, 29], [37, 34], [35, 33]], r: mirrorPts([[33, 29], [36, 22], [42, 18], [46, 18], [45, 21], [42, 24], [38, 29], [37, 34], [35, 33]]), strands: [[46, 20, 46, 29], [49, 20, 49, 29]] };
    }
    return { l: [[33, 29], [36, 22], [42, 18], [47, 18], [46, 22], [43, 26], [39, 31], [37, 35], [35, 33]], r: mirrorPts([[33, 29], [36, 22], [42, 18], [47, 18], [46, 22], [43, 26], [39, 31], [37, 35], [35, 33]]), strands: [[47, 21, 46, 31], [51, 21, 52, 30]] };
  }
  // 成人
  if (variant % 4 === 0) { // 中分/露额
    const l = [[38, 30], [41, 23], [46, 20], [47, 23], [44, 27], [42, 31], [41, 35], [39, 34]];
    return { l, r: mirrorPts(l), strands: [[46, 22, 45, 29], [50, 22, 51, 29]] };
  }
  if (variant % 4 === 1) { // 侧分斜刘海
    const l = [[38, 30], [41, 24], [46, 21], [47, 24], [44, 27], [42, 31], [41, 35], [39, 34]];
    const r = [[49, 21], [54, 21], [58, 25], [60, 30], [59, 35], [56, 38], [54, 34], [52, 30], [50, 26]];
    return { l, r, strands: [[47, 23, 46, 31], [51, 25, 52, 32], [55, 29, 55, 35]] };
  }
  if (variant % 4 === 2) { // 碎刘海
    const l = [[38, 30], [41, 23], [47, 20], [47, 23], [44, 27], [42, 31], [41, 35], [39, 34]];
    return { l, r: mirrorPts(l), strands: [[44, 24, 42, 34], [47, 22, 46, 32], [50, 22, 51, 33], [53, 24, 55, 34]] };
  }
  // 全/齐刘海（到眉上）
  const l = [[38, 30], [41, 23], [47, 20], [47, 23], [43, 27], [42, 31], [41, 32], [40, 34]];
  return { l, r: mirrorPts(l), strands: [[44, 25, 43, 34], [47, 22, 46, 33], [50, 21, 51, 33], [53, 24, 55, 33]] };
}

function drawHairFront(d, o) {
  const { cfg, hairPal, hairStyle, child } = o;
  const cx = cfg.cx;
  const frames = hairFrames(cfg, child);
  const base = hairPal.base, lt = hairPal.lt, hi = hairPal.hi, sh = hairPal.sh;
  layer(d, (L) => {
    // 后侧/侧发 + 顶盖
    poly(L, frames.sideL, base);
    poly(L, frames.sideR, base);
    poly(L, frames.cap, base);
    // 刘海
    const variant = o.seed % 4;
    const b = bangsFor(hairStyle, cfg, child, variant);
    poly(L, b.l, base);
    poly(L, b.r, base);
    for (const [x0, y0, x1, y1] of b.strands) line(L, x0, y0, x1, y1, base, 1);

    // 高光（成组沿发流）
    if (child) {
      line(L, 39, 20, 45, 17, hi, 1); line(L, 40, 21, 47, 18, lt, 1);
      px(L, 43, 17, hi); px(L, 48, 16, hi, 0.8); px(L, 51, 17, lt);
      line(L, 32, 30, 31, 38, lt, 1); line(L, 64, 30, 65, 38, lt, 1);
      px(L, 36, 27, hi); px(L, 59, 27, hi);
    } else {
      line(L, 43, 23, 47, 20, hi, 1); line(L, 44, 24, 48, 21, lt, 1);
      px(L, 45, 20, hi); px(L, 46, 19, hi, 0.9); px(L, 49, 21, lt);
      line(L, 36, 32, 35, 39, lt, 1); line(L, 60, 32, 61, 39, lt, 1);
      px(L, 37, 30, hi); px(L, 59, 30, hi);
      px(L, 40, 36, hi, 0.7); px(L, 56, 36, hi, 0.6);
    }

    // 发髻 / 顶髻 / 双髻
    if (hairStyle === 'bun') {
      if (child) {
        ellipse(L, cx - 10, cfg.hairTop - 1.5, 4.6, 4.4, base);
        ellipse(L, cx + 10, cfg.hairTop - 1.5, 4.6, 4.4, base);
        px(L, cx - 12, cfg.hairTop - 4, hi); px(L, cx + 9, cfg.hairTop - 4, hi);
        line(L, cx - 14, cfg.hairTop + 1, cx - 6, cfg.hairTop + 1, sh, 1);
        line(L, cx + 6, cfg.hairTop + 1, cx + 14, cfg.hairTop + 1, sh, 1);
      } else {
        ellipse(L, cx, cfg.hairTop - 3.4, 6.2, 5.6, base);
        line(L, cx - 4, cfg.hairTop - 5, cx - 2, cfg.hairTop - 7, hi, 1);
        line(L, cx - 5, cfg.hairTop - 3, cx - 4, cfg.hairTop - 5, lt, 1);
        px(L, cx - 2, cfg.hairTop - 7, hi); px(L, cx + 1, cfg.hairTop - 7, lt); px(L, cx + 3, cfg.hairTop - 5, hi, 0.8);
        line(L, cx - 4, cfg.hairTop, cx + 4, cfg.hairTop, sh, 1);
      }
    } else if (hairStyle === 'topknot') {
      if (child) {
        ellipse(L, cx, cfg.hairTop - 2, 4.2, 3.8, base);
        px(L, cx - 2, cfg.hairTop - 4, hi); px(L, cx + 1, cfg.hairTop - 4, lt);
      } else {
        ellipse(L, cx, cfg.hairTop - 1.6, 4.8, 4.4, base);
        line(L, cx - 3, cfg.hairTop - 3, cx - 1, cfg.hairTop - 4, hi, 1);
        px(L, cx - 1, cfg.hairTop - 4, hi); px(L, cx + 2, cfg.hairTop - 3, lt, 0.9);
        line(L, cx - 4, cfg.hairTop + 1, cx + 4, cfg.hairTop + 1, sh, 1);
      }
    } else if (hairStyle === 'twin') {
      if (child) {
        ellipse(L, cx - 10, cfg.hairTop - 1, 4.8, 4.6, base);
        ellipse(L, cx + 10, cfg.hairTop - 1, 4.8, 4.6, base);
        px(L, cx - 12, cfg.hairTop - 3, hi); px(L, cx + 9, cfg.hairTop - 3, hi);
        line(L, cx - 14, cfg.hairTop + 2, cx - 6, cfg.hairTop + 2, sh, 1);
        line(L, cx + 6, cfg.hairTop + 2, cx + 14, cfg.hairTop + 2, sh, 1);
      } else {
        ellipse(L, cx - 11, cfg.hairTop - 2.5, 5.0, 4.8, base);
        ellipse(L, cx + 11, cfg.hairTop - 2.5, 5.0, 4.8, base);
        px(L, cx - 13, cfg.hairTop - 5, hi); px(L, cx - 12, cfg.hairTop - 4, hi); px(L, cx + 9, cfg.hairTop - 5, hi);
        line(L, cx - 15, cfg.hairTop + 2, cx - 7, cfg.hairTop + 2, sh, 1);
        line(L, cx + 7, cfg.hairTop + 2, cx + 15, cfg.hairTop + 2, sh, 1);
        // 细碎发丝
        line(L, cx - 15, cfg.hairTop + 2, cx - 17, cfg.hairTop + 5, base, 1);
        line(L, cx + 15, cfg.hairTop + 2, cx + 17, cfg.hairTop + 5, base, 1);
      }
    }

    // 马尾（高马尾，向画面右侧垂落）
    if (hairStyle === 'pony') {
      const top = cfg.hairTop - (child ? 1 : 2);
      const P = child
        ? [[cx + 6, top], [cx + 13, top - 1], [cx + 19, top + 4], [cx + 21, top + 12], [cx + 20, top + 22], [cx + 18, top + 28], [cx + 15, top + 31], [cx + 14, top + 26], [cx + 13, top + 18], [cx + 11, top + 8], [cx + 7, top + 3]]
        : [[cx + 8, top], [cx + 16, top - 1], [cx + 23, top + 5], [cx + 25, top + 14], [cx + 24, top + 26], [cx + 22, top + 38], [cx + 19, top + 46], [cx + 17, top + 42], [cx + 16, top + 32], [cx + 14, top + 19], [cx + 11, top + 8]];
      poly(L, P, base);
      line(L, cx + 13, top + 2, cx + 19, top + 8, hi, 1);
      line(L, cx + 19, top + 8, cx + 22, top + 16, lt, 1);
      line(L, cx + 21, top + 18, cx + 20, top + 36, lt, 1, 0.8);
      line(L, cx + 16, top + 16, cx + 16, top + 34, sh, 1, 0.9);
      line(L, cx + 18, top + 38, cx + 19, top + 46, sh, 1);
      // 发带/银环
      const band = child ? '#b5442c' : '#c9cdd0';
      line(L, cx + 7, top + 1, cx + 12, top + 0, band, 2);
      line(L, cx + 8, top + 2, cx + 13, top + 1, darken(band, 0.35), 1);
    }

    // 披发（前侧长发，垂在肩前）
    if (hairStyle === 'loose' || hairStyle === 'half') {
      const len = hairStyle === 'loose' ? (child ? 66 : 86) : (child ? 64 : 80);
      const far = child ? 16 : 18;
      // 左侧
      const lf = [[38, 42], [42, 42], [42, 50], [40, 56], [39, 64], [40, 72], [38, len], [34, len + 2], [31, len - 2], [30, len - 10], [31, 62], [34, 52], [36, 46]];
      poly(L, lf, base);
      line(L, 36, 46, 33, 60, hi, 1, 0.8); line(L, 33, 62, 33, len - 6, lt, 1, 0.8); line(L, 38, 56, 37, len - 4, sh, 1, 0.8);
      // 右侧
      const rf = mirrorPts(lf);
      poly(L, rf, base);
      line(L, 60, 46, 63, 60, hi, 1, 0.7); line(L, 63, 62, 63, len - 6, lt, 1, 0.7); line(L, 58, 56, 59, len - 4, sh, 1, 0.8);
      if (hairStyle === 'half') {
        // 半披：肩前发束稍短，再收一束在耳后
        px(L, 34, len - 4, sh, 0.8); px(L, 62, len - 4, sh, 0.8);
      }
    }

    // 辫发
    if (hairStyle === 'braid') {
      const x0 = cx + 12, y0 = 44, len = child ? 18 : 30;
      for (let i = 0; i < len; i += 4) {
        const px0 = x0 + Math.round(i * 0.35), py0 = y0 + i;
        ellipse(L, px0 + 2, py0 + 2, 3.6, 3.0, base);
        line(L, px0, py0 + 1, px0 + 5, py0 + 2, hi, 1, 0.85);
        line(L, px0 + 1, py0 + 4, px0 + 5, py0 + 5, sh, 1, 0.9);
        if (i % 8 === 0) { px(L, px0 + 4, py0 + 1, '#c9a35c'); px(L, px0 + 5, py0 + 2, '#8a6a3e'); }
      }
      const ey = y0 + len;
      poly(L, [[x0 + 1, ey - 2], [x0 + 8, ey - 1], [x0 + 9, ey + 3], [x0 + 5, ey + 6], [x0 + 1, ey + 3]], '#b5442c');
      line(L, x0 + 2, ey, x0 + 8, ey + 1, '#dc6c50', 1);
      px(L, x0 + 5, ey + 7, base); px(L, x0 + 3, ey + 8, base, 0.9);
    }
    if (hairStyle === 'twinbraid') {
      for (const s of [-1, 1]) {
        const x0 = cx + s * (child ? 14 : 16), y0 = 46, len = child ? 20 : 32;
        for (let i = 0; i < len; i += 4) {
          const px0 = x0 + s * Math.round(i * 0.26), py0 = y0 + i + (i > len * 0.5 ? 1 : 0);
          ellipse(L, px0, py0 + 2, 3.4, 3.0, base);
          if (s < 0) { line(L, px0 - 2, py0 + 1, px0 + 2, py0 + 2, hi, 1, 0.85); line(L, px0 - 2, py0 + 4, px0 + 2, py0 + 5, sh, 1, 0.9); }
          else { line(L, px0 - 2, py0 + 1, px0 + 2, py0 + 2, hi, 1, 0.7); line(L, px0 - 2, py0 + 4, px0 + 2, py0 + 5, sh, 1, 0.9); }
          if (i % 8 === 0) { px(L, px0 + (s > 0 ? 1 : -1), py0 + 1, '#c9a35c'); px(L, px0 + (s > 0 ? 2 : -2), py0 + 2, '#8a6a3e'); }
        }
        const ey = y0 + len, ex = x0 + s * Math.round(len * 0.26);
        poly(L, [[ex - 3, ey - 1], [ex + 3, ey - 1], [ex + 4, ey + 3], [ex, ey + 7], [ex - 4, ey + 3]], '#b5442c');
        line(L, ex - 2, ey + 1, ex + 2, ey + 1, '#dc6c50', 1);
        px(L, ex, ey + 8, base); px(L, ex + s, ey + 9, base, 0.9);
      }
    }

    // 飞散碎发
    if (hairStyle === 'messy') {
      const top = cfg.faceTop;
      line(L, cx - 15, top + 4, cx - 19, top + 1, base, 1); line(L, cx - 13, top + 8, cx - 18, top + 8, base, 1);
      line(L, cx + 15, top + 4, cx + 20, top, base, 1); line(L, cx + 13, top + 9, cx + 19, top + 10, base, 1);
      px(L, cx - 18, top, hi, 0.8); px(L, cx + 18, top - 1, hi, 0.8);
    }
    if (hairStyle === 'short') {
      line(L, cx - 14, cfg.faceTop + 6, cx - 17, cfg.faceTop + 12, base, 1);
      line(L, cx + 14, cfg.faceTop + 6, cx + 17, cfg.faceTop + 12, base, 1);
    }
    // 布巾包发（wrap 基础）
    if (hairStyle === 'wrap') {
      // 发际外圈布巾（具体颜色由 FRONT 里再画头巾；这里只露鬓角）
      px(L, cx - 13, cfg.faceTop + 12, hi, 0.6);
    }
  }, HAIR_OUT);
}


/* ==========================================================================
 * 6. 衣身 / 纹样 / 道具 / 冠帽 通用部件
 * ========================================================================== */

function bodyHalf(cfg, sleeve) {
  const add = sleeve === 'large' ? 13 : sleeve === 'wide' ? 9 : sleeve === 'mid' ? 5 : 0;
  const arm = cfg.arm + add;
  return { arm, hb: Math.max(cfg.th, arm + 1) };
}
function bustPoly(cfg, sleeve) {
  const { cx, sy, sh, th, bot } = cfg;
  const { arm, hb } = bodyHalf(cfg, sleeve);
  return [
    [cx, sy - 4], [cx - sh + 5, sy - 2], [cx - sh - 1, sy + 3], [cx - sh - 1, sy + 9],
    [cx - Math.min(arm, sh + 9), sy + 16], [cx - arm, sy + 26], [cx - Math.max(arm, th - 3), sy + 34], [cx - hb, bot], [cx + hb, bot],
    [cx + Math.max(arm, th - 3), sy + 34], [cx + arm, sy + 26], [cx + Math.min(arm, sh + 9), sy + 16], [cx + sh + 1, sy + 9], [cx + sh + 1, sy + 3],
    [cx + sh - 5, sy - 2], [cx, sy - 4],
  ];
}

function drawCapeBehind(d, o, color, opts = {}) {
  const { cfg } = o;
  const { cx, sy, sh, child } = cfg;
  const c = color;
  const lt = lighten(c, 0.22), sh2 = darken(c, 0.28), dp = darken(c, 0.5);
  const trim = opts.trim || '#c9a35c';
  const w = opts.half || (child ? 27 : 34);
  const shE = sh + (child ? 3 : 5);
  layer(d, (L) => {
    const P = [[cx, sy - 6], [cx - shE, sy - 2], [cx - shE - 5, sy + 7], [cx - w, sy + 28], [cx - w - 2, 96], [cx + w + 2, 96], [cx + w, sy + 28], [cx + shE + 5, sy + 7], [cx + shE, sy - 2], [cx, sy - 6]];
    poly(L, P, c);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx + shE - 3, sy - 1], [cx + shE + 5, sy + 8], [cx + w + 1, sy + 30], [cx + w + 2, 96], [cx + w * 0.35, 96], [cx + w * 0.42, sy + 32], [cx + sh * 0.35, sy + 8]], sh2, 0.9);
      poly(T, [[cx + w - 7, sy + 34], [cx + w + 1, sy + 34], [cx + w + 2, 96], [cx + w - 9, 96]], dp, 0.75);
      poly(T, [[cx - shE + 2, sy], [cx - shE - 3, sy + 8], [cx - w + 2, sy + 30], [cx - w, 96], [cx - w + 7, 96], [cx - w + 8, sy + 30], [cx - shE + 4, sy + 8]], lt, 0.75);
      line(T, cx - w + 9, sy + 36, cx - w + 7, 95, sh2, 1, 0.75);
      line(T, cx + w - 11, sy + 36, cx + w - 10, 95, dp, 1, 0.7);
      line(T, cx - sh * 0.3, sy + 16, cx - sh * 0.4, 95, sh2, 1, 0.5);
      line(T, cx + sh * 0.35, sy + 16, cx + sh * 0.42, 95, dp, 1, 0.55);
      if (opts.trim !== false) {
        line(T, cx - shE + 1, sy + 1, cx - shE - 4, sy + 9, trim, 1, 0.9);
        line(T, cx - shE - 4, sy + 9, cx - w + 3, sy + 29, trim, 1, 0.9);
        line(T, cx - w + 3, sy + 29, cx - w + 1, 95, trim, 2, 0.92);
        line(T, cx + shE - 1, sy + 1, cx + shE + 4, sy + 9, trim, 1, 0.85);
        line(T, cx + shE + 4, sy + 9, cx + w - 3, sy + 29, trim, 1, 0.85);
        line(T, cx + w - 3, sy + 29, cx + w - 1, 95, trim, 2, 0.85);
        line(T, cx - w, 94, cx + w, 94, trim, 2, 0.9);
      }
    });
  }, INK);
}

function crossCollar(L, cfg, p, o = {}) {
  const { cx, sy, child } = cfg;
  const kx = child ? 0.84 : 1, ky = child ? 0.86 : 1;
  const X = (d) => Math.round(cx + d * kx);
  const Y = (d) => Math.round(sy + d * ky);
  poly(L, [[X(-8), Y(-5)], [X(-3), Y(-5)], [X(1), Y(11)], [X(2), Y(15)], [X(-2), Y(15)], [X(-9), Y(-1)]], p.inner);
  poly(L, [[X(-4), Y(-5)], [X(-3), Y(-5)], [X(1), Y(11)], [X(2), Y(15)], [X(0), Y(15)], [X(-4), Y(-1)]], p.innerSh);
  poly(L, [[X(3), Y(-5)], [X(7), Y(-5)], [X(7), Y(0)], [X(5), Y(15)], [X(2), Y(16)], [X(0), Y(14)], [X(2), Y(0)]], p.inner);
  poly(L, [[X(6), Y(-4)], [X(7), Y(-5)], [X(7), Y(0)], [X(5), Y(15)], [X(3), Y(16)], [X(3), Y(8)], [X(4), Y(1)]], p.innerSh);
  poly(L, [[X(4), Y(-6)], [X(10), Y(-5)], [X(-6), Y(29)], [X(-12), Y(27)]], p.lapel || p.lt);
  poly(L, [[X(8), Y(-4)], [X(10), Y(-5)], [X(-6), Y(29)], [X(-8), Y(29)]], p.lapelHi || p.hi);
  line(L, X(10), Y(-4), X(-6), Y(30), p.lapelSh || p.sh, 1);
  poly(L, [[X(4), Y(-6)], [X(7), Y(-6)], [X(-9), Y(28)], [X(-12), Y(27)]], p.acc);
  poly(L, [[X(4), Y(-6)], [X(5), Y(-6)], [X(-11), Y(27)], [X(-12), Y(27)]], p.accLt);
  line(L, X(6), Y(-4), X(-10), Y(28), p.accSh, 1);
  line(L, X(-9), Y(-1), X(-2), Y(15), p.innerDp, 1);
}

function roundCollar(L, cfg, p, o = {}) {
  const { cx, sy, child } = cfg;
  const rx = child ? 8.4 : 9.8, ry = child ? 4.4 : 5.4;
  const yy = sy - 1.5;
  ellipse(L, cx, yy, rx + 1.6, ry + 1.3, p.accSh);
  ellipse(L, cx, yy, rx, ry, p.acc);
  ellipse(L, cx - 0.8, yy - 0.8, rx * 0.78, ry * 0.62, p.accLt, 0.9);
  ellipse(L, cx, yy - 0.2, rx * 0.62, ry * 0.52, p.inner);
  ellipse(L, cx, yy + 0.2, rx * 0.42, ry * 0.36, p.innerSh);
  ellipse(L, cx, yy + 0.5, rx * 0.26, ry * 0.22, '#1e1a17', 0.9);
}

function drawSash(L, cfg, color, o = {}) {
  const { cx, th, bot } = cfg;
  const y = o.y ?? (bot - 10), h = o.h ?? 6;
  const w = Math.min(th, o.half || th);
  rect(L, cx - w + 1, y, w * 2 - 2, h, color);
  rect(L, cx - w + 1, y, w * 2 - 2, 1, lighten(color, 0.35));
  rect(L, cx - w + 1, y + h - 1, w * 2 - 2, 1, darken(color, 0.38));
  if (o.buckle !== false) {
    const bc = o.buckleColor || '#c9a35c';
    rect(L, cx - 4, y, 8, h, bc);
    rect(L, cx - 3, y + 1, 6, h - 2, darken(bc, 0.25));
    rect(L, cx - 2, y + 1, 4, 1, lighten(bc, 0.45));
    px(L, cx - 1, y + 2, lighten(bc, 0.6)); px(L, cx, y + 2, '#fff0c4'); px(L, cx + 2, y + h - 2, darken(bc, 0.5));
  }
}

function drawFurCollar(d, o, colors = {}, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child, sh } = cfg;
  const c = colors.fur || '#e6e0d0';
  const r = opts.r || (child ? 4.2 : 5.8);
  const y = opts.y ?? (sy + 2);
  const spread = opts.spread || (child ? 10 : (sh - 6));
  layerPair(d, (L) => {
    for (const [dx, dy, rx, ry] of [[spread, 0, r, r * 0.82], [spread + 2, r * 0.72, r * 0.82, r * 0.66], [spread - 3, r * 0.92, r * 0.72, r * 0.6], [spread - 6, r * 0.2, r * 0.62, r * 0.58], [spread + 7, r * 0.25, r * 0.5, r * 0.5]]) {
      ellipse(L, cx + dx, y + dy, rx, ry, c);
    }
    ellipse(L, cx + spread + 1, y + r * 0.6, r * 0.92, r * 0.55, darken(c, 0.22), 0.55);
    ellipse(L, cx + spread - 1.5, y - r * 0.45, r * 0.55, r * 0.36, lighten(c, 0.42), 0.85);
    ellipse(L, cx + spread + 4, y + r * 0.15, r * 0.42, r * 0.32, lighten(c, 0.3), 0.6);
    px(L, cx + spread - 2, y - r * 0.9, '#ffffff', 0.65);
    px(L, cx + spread + 5, y + r * 1.3, darken(c, 0.4), 0.6);
    px(L, cx + spread - 5, y + r * 1.2, darken(c, 0.32), 0.6);
  }, INK);
}

function drawPauldrons(d, o, pal, opts = {}) {
  const { cfg } = o;
  const { cx, sy, sh, child } = cfg;
  const iron = opts.iron || pal.main;
  const lt = lighten(iron, 0.32), hi = lighten(iron, 0.55), sh2 = darken(iron, 0.32), dp = darken(iron, 0.55);
  const trim = opts.trim || pal.acc || '#c9a35c';
  const big = opts.big ?? 1;
  layerPair(d, (L) => {
    const x0 = cx - sh - 2, y0 = sy - 1;
    const w = child ? 8 : 12 * big, h = child ? 9 : 11 * big;
    poly(L, [[x0 - 1, y0 + 4], [x0 + 3, y0 + 0], [x0 + w, y0 + 1], [x0 + w + 3, y0 + 6], [x0 + w + 1, y0 + h], [x0 + 4, y0 + h + 1], [x0 - 2, y0 + h - 1]], iron);
    fillMasked(L, polyMask([[x0 - 1, y0 + 4], [x0 + 3, y0 + 0], [x0 + w, y0 + 1], [x0 + w + 3, y0 + 6], [x0 + w + 1, y0 + h], [x0 + 4, y0 + h + 1], [x0 - 2, y0 + h - 1]]), (T) => {
      poly(T, [[x0 + 2, y0 + 2], [x0 + w, y0 + 2], [x0 + w, y0 + 5], [x0 + 3, y0 + 6]], lt, 0.9);
      line(T, x0 + 3, y0 + 2, x0 + w - 1, y0 + 2, hi, 1, 0.85);
      poly(T, [[x0 + w - 2, y0 + 6], [x0 + w + 3, y0 + 6], [x0 + w + 1, y0 + h], [x0 + 3, y0 + h + 1], [x0 + w - 3, y0 + h - 2]], sh2, 0.9);
      px(T, x0 + 4, y0 + 4, '#f0d795'); px(T, x0 + w - 2, y0 + 4, '#f0d795'); px(T, x0 + 5, y0 + h - 2, '#d9b56e');
    });
    const y1 = y0 + h - 1;
    poly(L, [[x0 + 1, y1], [x0 + w - 1, y1 - 1], [x0 + w + 2, y1 + 3], [x0 + w - 1, y1 + 7], [x0 + 3, y1 + 8], [x0 - 1, y1 + 4]], sh2);
    line(L, x0 + 2, y1 + 1, x0 + w, y1, lt, 1, 0.8);
    line(L, x0 + 1, y1 + 4, x0 + w, y1 + 4, dp, 1, 0.85);
    px(L, x0 + 3, y1 + 3, '#f0d795');
    line(L, x0 + 3, y0 + 0, x0 + w, y0 + 1, trim, 1, 0.9);
    line(L, x0 + w + 1, y0 + 4, x0 + w + 1, y0 + h + 1, trim, 1, 0.85);
    px(L, x0 - 1, y0 + 4, '#fff0c4', 0.8);
  }, INK);
}

function drawPibo(d, o, color, opts = {}) {
  const { cfg } = o;
  const { cx, sy, sh, child } = cfg;
  const c = color, lt = lighten(c, 0.35), sh2 = darken(c, 0.28);
  const x = child ? 13 : 18;
  const yy = opts.y ?? (sy + 2);
  layerPair(d, (L) => {
    const P = [[cx - x + 2, yy], [cx - x + 6, yy + 2], [cx - x + 7, yy + 14], [cx - x + 5, yy + 26], [cx - x + 6, 96], [cx - x - 1, 96], [cx - x, yy + 26], [cx - x + 1, yy + 12]];
    poly(L, P, c);
    line(L, cx - x + 4, yy + 4, cx - x + 3, yy + 28, lt, 1, 0.9);
    line(L, cx - x + 6, yy + 8, cx - x + 4, yy + 34, sh2, 1, 0.8);
    line(L, cx - x, yy + 6, cx - x - 1, 94, opts.trim || '#c9a35c', 1, 0.9);
    line(L, cx - x + 6, yy + 20, cx - x + 5, 94, opts.trim || '#c9a35c', 1, 0.7);
    px(L, cx - x + 4, 94, '#fff0c4', 0.8);
  }, INK);
}

function drawXiaPei(d, o, pal, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const main = opts.color || pal.acc || '#c9a35c';
  const edge = opts.edge || pal.gold || '#e0b25a';
  const x0 = child ? 9 : 11;
  const yy = sy + 2;
  layerPair(d, (L) => {
    const P = [[cx - x0 - 3, yy - 1], [cx - x0 + 3, yy], [cx - 4, 95], [cx - 11, 95]];
    poly(L, P, main);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - x0 - 3, yy], [cx - x0 - 1, yy], [cx - 7, 95], [cx - 11, 95]], edge, 0.95);
      poly(T, [[cx - x0 + 2, yy + 2], [cx - x0 + 3, yy + 2], [cx - 4, 94], [cx - 5, 94]], lighten(main, 0.35), 0.8);
      line(T, cx - x0, yy + 3, cx - 5, 93, edge, 1, 0.8);
      for (let i = 0; i < 5; i++) { const t = yy + 8 + i * 6; const xx = Math.round(cx - x0 + 2 - i * 1.4); px(T, xx, t, edge, 0.95); px(T, xx - 1, t, edge, 0.8); px(T, xx - 2, t + 1, edge, 0.9); px(T, xx, t + 2, edge, 0.75); }
    });
  }, INK);
}

/* ---------- 纹样 ---------- */

function ornCloud(T, x, y, c, lt, alpha = 1) {
  px(T, x + 1, y, c, alpha); px(T, x + 2, y, c, alpha);
  px(T, x, y + 1, c, alpha * 0.9); px(T, x + 3, y + 1, c, alpha * 0.9);
  px(T, x + 1, y + 1, lt || c, alpha * 0.95); px(T, x + 2, y + 2, c, alpha * 0.9);
  px(T, x, y + 2, c, alpha * 0.85); px(T, x + 1, y + 3, c, alpha * 0.8);
  px(T, x + 3, y + 2, c, alpha * 0.6); px(T, x + 4, y + 1, c, alpha * 0.55);
}
function ornCoin(T, x, y, c, lt, alpha = 1) {
  for (const [dx, dy] of [[1, 0], [2, 0], [0, 1], [3, 1], [0, 2], [3, 2], [1, 3], [2, 3]]) px(T, x + dx, y + dy, c, alpha);
  px(T, x, y, c, alpha * 0.7); px(T, x + 3, y, c, alpha * 0.7); px(T, x, y + 3, c, alpha * 0.7); px(T, x + 3, y + 3, c, alpha * 0.7);
  px(T, x + 1, y + 1, lt || c, alpha * 0.9); px(T, x + 2, y + 2, c, alpha * 0.8);
  px(T, x + 1, y + 2, '#3a2c1e', alpha); px(T, x + 2, y + 1, '#3a2c1e', alpha);
}
function ornWave(T, x, y, c, alpha = 1) {
  for (let i = 0; i < 9; i++) { const yy = y + (i % 4 === 0 ? 0 : i % 4 === 2 ? 2 : 1); px(T, x + i, yy, c, alpha * (i < 2 || i > 6 ? 0.7 : 1)); }
}
function ornSword(T, x, y, c, lt, alpha = 1) {
  px(T, x, y + 1, lt || c, alpha); px(T, x, y + 2, c, alpha); px(T, x, y + 3, c, alpha); px(T, x, y + 4, c, alpha); px(T, x, y + 5, c, alpha); px(T, x, y + 6, c, alpha);
  px(T, x + 1, y + 2, lt || c, alpha * 0.7); px(T, x + 1, y + 4, c, alpha * 0.8);
  px(T, x - 1, y + 7, c, alpha); px(T, x, y + 7, lt || c, alpha); px(T, x + 1, y + 7, c, alpha);
  px(T, x, y + 8, c, alpha); px(T, x, y + 9, c, alpha); px(T, x, y + 10, c, alpha);
  px(T, x + 1, y + 10, c, alpha * 0.7);
}
function ornFlower(T, x, y, c, lt, alpha = 1) {
  px(T, x, y - 1, c, alpha); px(T, x - 1, y, c, alpha); px(T, x + 1, y, c, alpha); px(T, x, y + 1, c, alpha);
  px(T, x, y, lt || c, alpha); px(T, x - 2, y, c, alpha * 0.7); px(T, x + 2, y, c, alpha * 0.7);
}
function ornPatch(T, x, y, w, h, c, sh, alpha = 1) {
  rect(T, x, y, w, h, c, alpha);
  rect(T, x, y, w, 1, lighten(c, 0.28), alpha * 0.9);
  rect(T, x, y + h - 1, w, 1, sh || darken(c, 0.35), alpha * 0.9);
  for (let i = 1; i < w - 1; i += 2) { px(T, x + i, y - 1, '#d9cdb0', alpha * 0.8); px(T, x + i, y + h, '#d9cdb0', alpha * 0.6); }
  for (let j = 1; j < h - 1; j += 2) { px(T, x - 1, y + j, '#d9cdb0', alpha * 0.8); px(T, x + w, y + j, '#d9cdb0', alpha * 0.6); }
  px(T, x + 1, y + 1, sh || darken(c, 0.4), alpha * 0.7);
}
function ornDragon(T, x, y, c, lt, red) {
  const body = [[x + 1, y + 6], [x + 3, y + 3], [x + 6, y + 2], [x + 9, y + 4], [x + 10, y + 7], [x + 13, y + 8], [x + 15, y + 6], [x + 16, y + 3]];
  for (let i = 0; i + 1 < body.length; i++) line(T, body[i][0], body[i][1], body[i + 1][0], body[i + 1][1], c, 2);
  for (let i = 0; i + 1 < body.length; i++) line(T, body[i][0], body[i][1] - 1, body[i + 1][0], body[i + 1][1] - 1, lt, 1, 0.85);
  px(T, x, y + 5, c); px(T, x - 1, y + 4, c); px(T, x, y + 3, c); px(T, x + 1, y + 2, c); px(T, x + 2, y + 2, c);
  px(T, x - 1, y + 5, red); px(T, x, y + 4, red); px(T, x - 2, y + 3, c); px(T, x - 1, y + 2, c);
  px(T, x + 5, y + 5, c); px(T, x + 6, y + 6, red, 0.9); px(T, x + 8, y + 2, c); px(T, x + 9, y + 1, lt);
  px(T, x + 12, y + 6, c); px(T, x + 13, y + 5, c); px(T, x + 16, y + 1, lt); px(T, x + 17, y + 2, c);
  ornCloud(T, x + 2, y + 8, c, lt, 0.8); ornCloud(T, x + 11, y + 1, c, lt, 0.7);
  px(T, x + 17, y + 5, red); px(T, x + 16, y + 6, c); px(T, x + 18, y + 6, c, 0.8);
}
function ornPhoenix(T, x, y, c, lt, red, pearl) {
  const body = [[x + 3, y + 5], [x + 6, y + 4], [x + 8, y + 6], [x + 7, y + 8], [x + 4, y + 8], [x + 2, y + 7]];
  poly(T, body, c);
  px(T, x + 5, y + 5, lt); px(T, x + 6, y + 6, lt);
  line(T, x + 4, y + 4, x + 1, y + 1, c, 2); line(T, x + 2, y + 2, x, y, lt, 1);
  line(T, x + 6, y + 3, x + 9, y, c, 2); line(T, x + 9, y, x + 11, y - 1, lt, 1);
  line(T, x + 8, y + 5, x + 10, y + 3, lt, 1); px(T, x + 10, y + 2, c); px(T, x + 11, y + 2, red); px(T, x + 10, y + 1, red);
  line(T, x + 2, y + 7, x - 1, y + 10, c, 2); line(T, x - 1, y + 10, x - 2, y + 12, red, 1);
  line(T, x + 3, y + 8, x + 1, y + 12, c, 2); line(T, x + 1, y + 12, x, y + 13, lt, 1);
  line(T, x + 5, y + 8, x + 4, y + 12, red, 1);
  if (pearl) { px(T, x + 13, y + 4, pearl); px(T, x + 14, y + 5, '#ffffff', 0.8); }
}

/* ---------- 面罩 / 面纱 ---------- */

function drawFaceMask(d, o, opts = {}) {
  const { cfg, pal } = o;
  const { cx, eyeY, chin, sy, child } = cfg;
  const c = opts.color || '#232a30';
  const lt = lighten(c, 0.28), sh = darken(c, 0.35), trim = opts.trim || pal.acc || '#7fa39a';
  const w = child ? 8.5 : 9.5;
  const top = eyeY + 2;
  layer(d, (L) => {
    const P = [[cx - w, top], [cx - w + 2, top - 1.5], [cx, top - 2], [cx + w - 2, top - 1.5], [cx + w, top], [cx + w, chin - 2], [cx + w - 2, sy + 1], [cx, sy + 3], [cx - w + 2, sy + 1], [cx - w, chin - 2]];
    poly(L, P, c);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - 3, top + 1], [cx - 1, top], [cx, top + 5], [cx - 2, top + 9], [cx - 4, top + 5]], lt, 0.8);
      poly(T, [[cx + 2, top], [cx + w, top + 1], [cx + w, chin], [cx + w - 3, sy + 2], [cx, sy + 3], [cx + 3, top + 9]], sh, 0.85);
      line(T, cx - 5, top + 6, cx - 4, sy, sh, 1, 0.8);
      line(T, cx + 4, top + 6, cx + 4, sy, sh, 1, 0.8);
      line(T, cx - 6, top + 10, cx + 5, top + 10, sh, 1, 0.6);
      line(T, cx - w + 1, top + 1, cx - w + 2, chin - 2, trim, 1, 0.9);
      line(T, cx + w - 1, top + 1, cx + w - 2, chin - 2, trim, 1, 0.8);
      line(T, cx - w + 3, sy, cx + w - 3, sy, trim, 1, 0.7);
      px(T, cx - 2, top + 11, trim, 0.8); px(T, cx - 1, top + 11, trim, 0.8); px(T, cx, top + 12, trim, 0.7);
      px(T, cx + 2, top + 11, trim, 0.7);
      if (opts.silver) { line(T, cx - 6, top + 4, cx - 5, chin - 2, '#cfd6d6', 1, 0.75); px(T, cx - 7, top + 2, '#eef0ec', 0.9); }
    });
    px(L, cx - w - 1, top + 2, '#3a2e26'); px(L, cx - w - 2, top + 4, '#3a2e26');
    px(L, cx + w + 1, top + 2, '#3a2e26'); px(L, cx + w + 2, top + 4, '#3a2e26');
  }, INK);
}

function drawVeil(d, o, opts = {}) {
  // 轻纱：半透明覆口鼻，眉眼清楚（appearance.accent === 'veil'）
  const { cfg } = o;
  const { cx, eyeY, chin, sy, child } = cfg;
  const c = opts.color || '#e3e6dc';
  const w = child ? 8.5 : 9.5;
  const top = eyeY + 2;
  layer(d, (L) => {
    const P = [[cx - w, top], [cx - w + 2, top - 2], [cx, top - 2.4], [cx + w - 2, top - 2], [cx + w, top], [cx + w - 1, chin + 1], [cx + w - 3, sy + 3], [cx, sy + 5], [cx - w + 3, sy + 3], [cx - w + 1, chin + 1]];
    poly(L, P, c, 0.82);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - w + 2, top], [cx - 1, top - 1], [cx - 1, top + 5], [cx - w + 2, top + 9]], '#fbfaf4', 0.45);
      poly(T, [[cx + 2, top], [cx + w, top + 1], [cx + w - 1, chin + 1], [cx + w - 3, sy + 3], [cx + 1, sy + 4]], '#b9c1bb', 0.6);
      line(T, cx - 4, top + 2, cx - 5, sy + 2, '#939d98', 1, 0.6);
      line(T, cx, top + 1, cx, sy + 4, '#939d98', 1, 0.5);
      line(T, cx + 4, top + 2, cx + 4, sy + 2, '#939d98', 1, 0.55);
      line(T, cx - w + 2, top + 1, cx - 4, top - 1, '#ffffff', 1, 0.8);
      line(T, cx, top - 1, cx + w - 2, top + 1, '#f2f1e8', 1, 0.7);
      // 纱下鼻唇淡影
      px(T, cx, top + 3, '#c2b3a4', 0.55); px(T, cx - 1, top + 3, '#c2b3a4', 0.5);
      px(T, cx - 2, top + 5, '#b99e8f', 0.5); px(T, cx - 1, top + 5, '#b99e8f', 0.55); px(T, cx, top + 5, '#b99e8f', 0.55); px(T, cx + 1, top + 5, '#b99e8f', 0.5);
      // 下摆褶
      line(T, cx - w + 3, sy + 1, cx + w - 3, sy + 1, '#9aa5a0', 1, 0.7);
      line(T, cx - 2, sy + 2, cx + 2, sy + 4, '#c2c9c3', 1, 0.8);
    });
    // 耳侧系带小玉珠
    px(L, cx + w + 1, top + 1, '#f6f1e4'); px(L, cx + w + 2, top + 3, '#c7c1b1');
  }, INK);
}

/* ---------- 道具 ---------- */

function drawWhisk(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const bx = cx + (child ? 22 : 27), by = 96;
  const tx = cx + (child ? 19 : 23), ty = sy + (child ? 10 : 12);
  const wood = '#5a4030', gold = '#c9a35c';
  layer(d, (L) => {
    line(L, bx, by, tx, ty, wood, 3);
    line(L, bx - 1, by - 2, tx - 1, ty + 2, '#8a6a4a', 1, 0.85);
    line(L, tx, ty + 1, tx, ty + 5, gold, 2);
    px(L, tx - 1, ty + 2, '#fff0c4'); px(L, tx + 1, ty + 4, '#7c5f2e');
    const hair = '#e9e6da', lt = '#fbf9f2', sh = '#c2c6bf';
    poly(L, [[tx - 1, ty], [tx + 2, ty], [tx + 1, ty - 5], [tx - 5, ty - 7], [tx - 10, ty - 3], [tx - 11, ty + 4], [tx - 8, ty + 11], [tx - 6, ty + 5], [tx - 4, ty + 9], [tx - 3, ty + 2]], hair);
    line(L, tx - 3, ty - 3, tx - 9, ty + 3, lt, 1, 0.9);
    line(L, tx - 4, ty, tx - 8, ty + 8, sh, 1, 0.8);
    line(L, tx - 8, ty - 1, tx - 11, ty + 5, sh, 1, 0.7);
    line(L, tx - 2, ty - 4, tx - 5, ty - 6, lt, 1, 0.8);
    px(L, tx - 9, ty + 8, hair); px(L, tx - 6, ty + 10, sh);
  }, INK);
}

function drawFanAt(d, o, px0, py0, R, opts = {}) {
  const A0 = (opts.a0 ?? -150) * Math.PI / 180, A1 = (opts.a1 ?? -28) * Math.PI / 180;
  const RIN = R * 0.34;
  const N = 7;
  const outer = [], inner = [];
  for (let i = 0; i <= N; i++) {
    const a = A0 + (A1 - A0) * (i / N);
    outer.push([px0 + Math.cos(a) * R, py0 + Math.sin(a) * R]);
    inner.push([px0 + Math.cos(a) * RIN, py0 + Math.sin(a) * RIN]);
  }
  const bodyPts = outer.concat(inner.slice().reverse());
  const bodyMask = polyMask(bodyPts);
  layer(d, (L) => {
    poly(L, bodyPts, '#f6efdc');
    fillMasked(L, bodyMask, (T) => {
      poly(T, [[px0 - 8, py0 - 8], [px0 + 2, py0 - 13], [px0 + 12, py0 - 8], [px0 + 14, py0 - 2], [px0 + 4, py0 - 3], [px0 - 6, py0 - 2]], '#ecd9a6', 0.65);
      poly(T, [[px0 - 4, py0 - 1], [px0 - 1, py0 - 6], [px0 + 1, py0 - 3], [px0 + 4, py0 - 8], [px0 + 7, py0 - 3], [px0 + 10, py0 - 5], [px0 + 12, py0 - 1], [px0 + 12, py0 + 1], [px0 - 4, py0 + 1]], '#5e767c');
      poly(T, [[px0 - 1, py0 - 5], [px0 + 1, py0 - 3], [px0 + 4, py0 - 7], [px0 + 6, py0 - 3], [px0 + 2, py0 - 2]], '#93a6a8', 0.9);
      ellipse(T, px0 + 2, py0 - 9, 2.2, 2.2, '#fbf6e8', 0.95);
      ellipse(T, px0 + 2, py0 - 9, 1.2, 1.2, '#f0e3c2', 0.9);
      line(T, px0 - 7, py0 - 1, px0 - 4, py0 - 10, '#33432f', 1);
      px(T, px0 - 4, py0 - 11, '#33432f'); px(T, px0 - 6, py0 - 9, '#33432f'); px(T, px0 - 8, py0 - 9, '#5b7660'); px(T, px0 - 4, py0 - 6, '#33432f'); px(T, px0 - 2, py0 - 6, '#5b7660');
      px(T, px0 - 3, py0 - 12, '#5b7660');
      for (const [dx, dy] of [[-5, -3], [0, -11], [7, -9], [-8, -5], [9, -2], [5, -7]]) { px(T, px0 + dx, py0 + dy, '#c9a35c', 0.95); px(T, px0 + dx + 1, py0 + dy, '#f6e3b0', 0.75); }
      rect(T, px0 + 9, py0 - 9, 2, 2, '#b5442c'); px(T, px0 + 9, py0 - 9, '#d76a4f');
      for (let i = 0; i < N; i++) {
        line(T, outer[i][0], outer[i][1], outer[i + 1][0], outer[i + 1][1], '#c9a35c', 2, 0.95);
        line(T, outer[i][0], outer[i][1], outer[i + 1][0], outer[i + 1][1], '#f4e0aa', 1, 0.7);
      }
      for (let i = 0; i <= N; i++) {
        const a = A0 + (A1 - A0) * (i / N);
        line(T, px0 + Math.cos(a) * RIN, py0 + Math.sin(a) * RIN, px0 + Math.cos(a) * (R - 0.5), py0 + Math.sin(a) * (R - 0.5), '#63492f', 1, 0.9);
      }
    });
    for (const a of [A0, A1]) {
      const ex = px0 + Math.cos(a) * (R + 1.6), ey = py0 + Math.sin(a) * (R + 1.6);
      line(L, px0, py0, ex, ey, '#33271f', 2);
      line(L, px0, py0, ex, ey, '#6b4f34', 1);
      px(L, ex, ey, '#f0d795');
    }
    ellipse(L, px0, py0, 1.9, 1.9, '#b08a4e');
    px(L, px0 - 1, py0 - 1, '#fff0c4');
    line(L, px0, py0 + 2, px0 + 1, py0 + 5, '#8a6a3e', 1);
    px(L, px0 + 1, py0 + 6, '#c24d3a'); px(L, px0 + 1, py0 + 7, '#e8cc89');
    line(L, px0 + 1, py0 + 8, px0, py0 + 11, '#b5442c', 1);
    line(L, px0 + 2, py0 + 8, px0 + 2, py0 + 11, '#dc6c50', 1);
    px(L, px0 + 1, py0 + 12, '#7c2a2c');
  }, INK);
}

function drawScroll(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const x = cx - (child ? 17 : 22), y = sy + (child ? 18 : 16);
  const w = child ? 6 : 8, h = child ? 16 : 22;
  layer(d, (L) => {
    rect(L, x, y, w, h, '#e9e0c8');
    rect(L, x, y, 2, h, '#f8f3e4');
    rect(L, x + w - 2, y, 2, h, '#c9bda0');
    line(L, x + 2, y + 3, x + 2, y + h - 3, '#a89a7c', 1, 0.6);
    line(L, x + 4, y + 5, x + 4, y + h - 5, '#a89a7c', 1, 0.5);
    rect(L, x - 1, y - 2, w + 2, 3, '#6b4a30');
    rect(L, x - 1, y + h - 1, w + 2, 3, '#6b4a30');
    px(L, x - 1, y - 1, '#a07a48'); px(L, x + w, y - 1, '#3e2d1b');
    rect(L, x - 1, y + 2, w + 2, 1, '#b5442c');
    line(L, x - 1, y + 2, x - 3, y + 5, '#b5442c', 1);
    px(L, x - 3, y + 6, '#dc6c50');
    rect(L, x + 2, y + 7, 3, 5, '#c9a35c'); px(L, x + 3, y + 8, '#f6e2ae'); px(L, x + 3, y + 9, '#7c5f2e');
  }, INK);
}

function drawMedicineBag(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const c = opts.color || '#3f5a46', lt = lighten(c, 0.28), sh2 = darken(c, 0.32), trim = opts.trim || '#c9a35c';
  const bx = cx + (child ? 10 : 13), by = sy + (child ? 20 : 22);
  const bw = child ? 9 : 12, bh = child ? 10 : 13;
  layer(d, (L) => {
    const sx = cx - (child ? 11 : 14), sy0 = sy + 4;
    line(L, sx, sy0, bx, by - 1, '#5a4030', 2);
    line(L, sx + 1, sy0, bx - 1, by - 2, '#8a6a4a', 1, 0.9);
    const P = [[bx - bw / 2, by], [bx + bw / 2, by], [bx + bw / 2 + 1, by + bh], [bx + bw / 2 - 2, by + bh + 3], [bx - bw / 2 + 1, by + bh + 3], [bx - bw / 2 - 1, by + bh]];
    poly(L, P, c);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[bx + 1, by], [bx + bw / 2, by], [bx + bw / 2 + 1, by + bh], [bx + bw / 2 - 2, by + bh + 3], [bx, by + bh + 1]], sh2, 0.9);
      poly(T, [[bx - bw / 2 + 1, by + 1], [bx - 1, by + 1], [bx - 1, by + bh], [bx - bw / 2 + 1, by + bh]], lt, 0.85);
      poly(T, [[bx - bw / 2, by], [bx + bw / 2, by], [bx + bw / 2 - 1, by + 5], [bx, by + 7], [bx - bw / 2 + 1, by + 5]], '#5a7355');
      line(T, bx - bw / 2 + 1, by + 1, bx + bw / 2 - 1, by + 1, lighten('#5a7355', 0.35), 1, 0.9);
      line(T, bx - bw / 2 + 1, by + 5, bx, by + 7, trim, 1, 0.85);
      line(T, bx + bw / 2 - 1, by + 5, bx, by + 7, trim, 1, 0.85);
      px(T, bx, by + 5, trim); px(T, bx, by + 6, '#fff0c4');
      px(T, bx - 2, by + 9, '#7fa39a'); px(T, bx - 3, by + 10, '#9fc2ad'); px(T, bx - 2, by + 11, '#5d7f58');
      ellipse(T, bx + 3, by + 10, 2.0, 2.2, '#b5442c'); ellipse(T, bx + 3, by + 7.5, 1.2, 1.2, '#c95a40');
      px(T, bx + 2, by + 8, '#f0b090'); px(T, bx + 3, by + 6, '#5a4030');
    });
  }, INK);
}

function drawGourd(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy } = cfg;
  const x = opts.x ?? (cx + 24), y = opts.y ?? (sy + 28);
  layer(d, (L) => {
    line(L, x, y - 5, x, y - 2, '#8a6a3e', 1);
    line(L, x - 1, y - 6, x + 1, y - 6, '#8a6a3e', 2);
    ellipse(L, x, y - 1, 2.6, 2.4, '#c9a35c');
    ellipse(L, x, y + 4, 4.0, 4.4, '#c9a35c');
    ellipse(L, x - 1.2, y - 1.6, 1.3, 1.1, '#f6e2ae');
    ellipse(L, x - 1.6, y + 2.8, 1.6, 1.8, '#f0d795');
    px(L, x + 2, y + 6, '#8a6a3e'); px(L, x + 3, y + 3, '#8a6a3e', 0.8);
    line(L, x, y, x, y + 1, '#8a6a3e', 1, 0.7);
  }, INK);
}

function drawPipa(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const bx = cx + (child ? 21 : 26), by = sy + (child ? 32 : 34);
  const wood = '#8a5a36', lt = '#c08a52', dk = '#4e3020';
  layer(d, (L) => {
    ellipse(L, bx, by, child ? 7.5 : 9.5, child ? 9 : 11.5, wood);
    ellipse(L, bx, by + 3, child ? 6.5 : 8, child ? 7 : 9, '#9a6a40');
    ellipse(L, bx - 2, by - 2, child ? 3.4 : 4.2, child ? 4 : 5, lt, 0.8);
    ellipse(L, bx, by + 1, child ? 4.6 : 5.8, child ? 5.6 : 7, '#d9b070');
    ellipse(L, bx - 1, by - 1, child ? 2.6 : 3.2, child ? 3 : 3.8, '#f0d795', 0.85);
    const nx = bx + (child ? 7 : 9), ny = by - (child ? 12 : 15);
    line(L, bx + 2, by - (child ? 6 : 8), nx, ny, dk, 3);
    line(L, bx + 1, by - (child ? 6 : 8), nx - 1, ny, wood, 1);
    rect(L, nx - 2, ny - 4, 5, 5, dk);
    px(L, nx - 1, ny - 3, '#c9a35c'); px(L, nx + 1, ny - 3, '#c9a35c'); px(L, nx - 1, ny - 1, '#c9a35c'); px(L, nx + 1, ny - 1, '#c9a35c');
    for (let i = -1; i <= 1; i++) line(L, nx + i, ny - 3, bx + i * 2, by + 6, '#f6f0dc', 1, 0.8);
    line(L, bx - 3, by + 7, bx + 3, by + 7, dk, 1, 0.8);
    line(L, bx - 4, by + 9, bx + 4, by + 9, dk, 1, 0.7);
    line(L, bx - 8, by + 8, bx - 11, by + 13, '#b5442c', 1);
  }, INK);
}

function drawRoundFan(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const fx = cx + (child ? 19 : 24), fy = sy + (child ? 12 : 12);
  const R = child ? 7 : 9;
  layer(d, (L) => {
    line(L, fx + 1, fy + R - 1, fx + 4, sy + (child ? 34 : 38), '#5a4030', 2);
    line(L, fx + 1, fy + R - 1, fx + 4, sy + (child ? 34 : 38), '#a07a48', 1, 0.7);
    ellipse(L, fx, fy, R, R, '#f3ead4');
    ellipse(L, fx - 1, fy - 1, R - 2, R - 2, '#fbf7ea', 0.8);
    line(L, fx - 3, fy + 3, fx - 1, fy - 3, '#3f5a44', 1);
    px(L, fx, fy - 4, '#3f5a44'); px(L, fx - 3, fy - 2, '#3f5a44'); px(L, fx + 1, fy - 2, '#5d7f58'); px(L, fx + 2, fy, '#3f5a44');
    ornFlower(L, fx + 2, fy + 1, '#b5442c', '#e07d60');
    for (let a = 0; a < 20; a++) { const t = a / 20 * Math.PI * 2; px(L, fx + Math.cos(t) * (R - 0.6), fy + Math.sin(t) * (R - 0.6), a % 2 ? '#c9a35c' : '#e8cc89'); }
    px(L, fx - 1, fy + R + 1, '#b5442c'); px(L, fx - 2, fy + R + 3, '#dc6c50'); px(L, fx, fy + R + 2, '#7c2a2c');
  }, INK);
}

function drawSaberHilt(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const x0 = cx + (child ? 17 : 22), y0 = 95;
  const x1 = x0 - (child ? 5 : 7), y1 = child ? 86 : 82;
  const bronze = '#b08a4e', lt = '#e8cc89', dk = '#755a2c';
  layer(d, (L) => {
    line(L, x0, y0, x1, y1, '#3b2d26', 4);
    line(L, x0, y0, x1, y1, '#6b4d3c', 2);
    for (let i = 0; i < 3; i++) { const t = i / 3; px(L, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, bronze); px(L, x0 + (x1 - x0) * t + 1, y0 + (y1 - y0) * t, '#8a6a3e'); }
    line(L, x1 - 5, y1 - 1, x1 + 3, y1 + 3, bronze, 3);
    line(L, x1 - 5, y1 - 2, x1 + 3, y1 + 1, lt, 1);
    line(L, x1 - 5, y1 + 1, x1 + 3, y1 + 4, dk, 1);
    px(L, x1 - 1, y1, '#fff0c4'); px(L, x1, y1 + 1, '#fff0c4');
    ellipse(L, x0 + 1, y0 + 1, 2.8, 2.8, bronze);
    ellipse(L, x0 + 1, y0 + 1, 1.2, 1.2, '#2a1c18');
    px(L, x0 - 1, y0 - 1, lt); px(L, x0 + 2, y0 + 2, dk);
    line(L, x0 + 2, y0 + 4, x0 + 3, y0 + 8, '#b5442c', 2);
    line(L, x0 + 1, y0 + 5, x0, y0 + 9, '#dc6c50', 1);
  }, INK);
}

function drawDagger(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const x0 = cx + (child ? 17 : 22), y0 = 94;
  const x1 = x0 - (child ? 5 : 6), y1 = child ? 82 : 77;
  layer(d, (L) => {
    const blade = [[x1, y1], [x1 + 3, y1 - 2], [x1 + 5, y1], [x0 + 2, y0 + 2], [x0 + 1, y0]];
    poly(L, blade, '#cfd7d8');
    fillMasked(L, polyMask(blade), (T) => {
      line(T, x1 + 1, y1 + 1, x0 + 2, y0 - 2, '#f6f8f4', 1);
      line(T, x1 + 3, y1 + 1, x0 + 4, y0 - 4, '#7b888e', 1);
      px(T, x1 + 3, y1, '#a7e0d6'); px(T, x1 + 2, y1 + 2, '#ffffff');
    });
    line(L, x1 - 3, y1 + 1, x1 + 3, y1 + 3, '#b08a4e', 2);
    line(L, x0, y0, x1 + 1, y1 + 3, '#2a2420', 3);
    line(L, x0, y0, x1 + 1, y1 + 3, '#5a4030', 1);
    px(L, x0 + 1, y0 + 1, '#b5442c'); px(L, x1, y1 + 4, '#e8cc89');
  }, INK);
}

function drawHammer(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const x0 = cx + (child ? 18 : 23), y0 = 95;
  const x1 = cx + (child ? 14 : 17), y1 = sy + (child ? 14 : 16);
  layer(d, (L) => {
    line(L, x0, y0, x1, y1, '#6b4a30', 3);
    line(L, x0 - 1, y0 - 2, x1 - 1, y1 + 2, '#a07a48', 1, 0.8);
    poly(L, [[x1 - 7, y1 - 2], [x1 + 2, y1 - 3], [x1 + 4, y1], [x1 + 3, y1 + 4], [x1 - 6, y1 + 4], [x1 - 8, y1 + 1]], '#5a6268');
    line(L, x1 - 6, y1 - 1, x1 + 1, y1 - 2, '#9aa3a8', 1);
    line(L, x1 - 4, y1 - 1, x1 - 3, y1 + 2, '#c9d0d0', 1, 0.7);
    rect(L, x1 - 8, y1, 3, 4, '#3f464b');
    px(L, x1 + 2, y1, '#d9dedc');
  }, INK);
}

function drawIronChain(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  layer(d, (L) => {
    const pts = child
      ? [[cx - 9, sy + 6], [cx - 5, sy + 12], [cx, sy + 14], [cx + 6, sy + 12], [cx + 10, sy + 6]]
      : [[cx - 13, sy + 5], [cx - 8, sy + 13], [cx - 1, sy + 17], [cx + 7, sy + 15], [cx + 13, sy + 8]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let k = 0; k < n; k++) {
        const t = k / n; const x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
        if (k % 2 === 0) { rect(L, x - 1, y - 1, 3, 3, '#8a9196'); px(L, x, y, '#d3d7d6'); px(L, x + 1, y + 1, '#4a5156'); }
        else { px(L, x, y, '#5c6368'); px(L, x + 1, y + 1, '#9aa0a4'); }
      }
    }
    ellipse(L, cx - (child ? 12 : 16), sy + (child ? 16 : 22), 4.2, 3.4, '#7c858a');
    ellipse(L, cx - (child ? 12 : 16), sy + (child ? 16 : 22), 2.6, 1.8, '#3c4246');
    px(L, cx - (child ? 14 : 18), sy + (child ? 14 : 20), '#d9dedc'); px(L, cx - (child ? 11 : 15), sy + (child ? 16 : 22), '#eef0ed', 0.7);
  }, INK);
}

function drawLongLock(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const y = sy + (child ? 8 : 10);
  layer(d, (L) => {
    line(L, cx - 10, sy + 2, cx - 4, y - 1, '#b5442c', 2);
    line(L, cx + 10, sy + 2, cx + 4, y - 1, '#b5442c', 2);
    line(L, cx - 9, sy + 3, cx - 4, y, '#dc6c50', 1, 0.8);
    const w = child ? 7 : 9, h = child ? 8 : 9;
    poly(L, [[cx - w, y], [cx - w + 2, y - 2], [cx - 2, y - 2], [cx, y - 1], [cx + 2, y - 2], [cx + w - 2, y - 2], [cx + w, y], [cx + w - 2, y + h], [cx + 2, y + h + 2], [cx, y + h + 3], [cx - 2, y + h + 2], [cx - w + 2, y + h]], '#d5b26c');
    line(L, cx - w + 2, y - 1, cx - 1, y + 1, '#f6e2ae', 1, 0.9);
    line(L, cx + 2, y + 1, cx + w - 2, y, '#f6e2ae', 1, 0.8);
    line(L, cx - w + 3, y + h, cx, y + h + 2, '#8a6a3e', 1, 0.9);
    line(L, cx + 2, y + h, cx + w - 2, y + h - 1, '#8a6a3e', 1, 0.8);
    px(L, cx - 2, y + 3, '#b5442c'); px(L, cx - 1, y + 2, '#b5442c'); px(L, cx, y + 3, '#b5442c'); px(L, cx + 1, y + 2, '#b5442c'); px(L, cx + 2, y + 3, '#b5442c');
    px(L, cx, y + 4, '#8a6a3e'); px(L, cx - 1, y + 5, '#7c5f2e'); px(L, cx, y + 5, '#fff0c4'); px(L, cx + 1, y + 5, '#7c5f2e');
    px(L, cx - w - 1, y + 4, '#c9a35c'); px(L, cx - w - 1, y + 5, '#f6e2ae');
    px(L, cx + w + 1, y + 4, '#c9a35c'); px(L, cx + w + 1, y + 6, '#f6e2ae');
  }, INK);
}

function drawJadePendant(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy } = cfg;
  const x = opts.x ?? (cx + 17), y = opts.y ?? (sy + 26);
  layer(d, (L) => {
    line(L, x, y - 4, x, y - 1, '#b5442c', 1);
    ellipse(L, x, y + 2, 3.4, 3.4, '#9fc2ad');
    ellipse(L, x, y + 2, 1.5, 1.5, '#3a4a42');
    px(L, x - 2, y, '#e2f2e8'); px(L, x - 1, y - 1, '#ffffff'); px(L, x + 2, y + 4, '#5f7f6c');
    line(L, x, y + 6, x, y + 9, '#b5442c', 1);
    px(L, x, y + 10, '#dc6c50'); px(L, x - 1, y + 11, '#b5442c'); px(L, x + 1, y + 11, '#7c2a2c');
  }, INK);
}

/* ---------- 冠帽 ---------- */

function drawWusha(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const c = opts.color || '#1b1f23', lt = lighten(c, 0.28), hi = lighten(c, 0.52), sh = darken(c, 0.35);
  const bottom = cfg.browY - 4, top = bottom - (child ? 15 : 16);
  const hw = child ? 11 : 12;
  const wingLen = opts.wingLen ?? (child ? 13 : 17);
  layer(d, (L) => {
    const wy = bottom - 5;
    for (const s of [-1, 1]) {
      const x0 = cx + s * (hw - 1), x1 = cx + s * (hw + wingLen);
      poly(L, [[x0, wy], [x1, wy - 1], [x1 + s * 2, wy + 1], [x1, wy + 3], [x0, wy + 3]], c);
      line(L, x0, wy, x1, wy - 1, lt, 1, 0.85);
      line(L, x0, wy + 2, x1, wy + 2, sh, 1, 0.8);
      px(L, x1, wy + 1, hi, 0.8);
    }
  }, INK);
  layer(d, (L) => {
    ellipse(L, cx, top + 5, hw, 5.5, c);
    rect(L, cx - hw, top + 5, hw * 2, bottom - top - 5, c);
    ellipse(L, cx, bottom - 2.5, hw, 3.6, c);
    ellipse(L, cx, bottom - 2.2, hw - 1, 2.6, lt, 0.85);
    ellipse(L, cx, bottom - 1.2, hw - 3, 1.7, sh, 0.8);
    line(L, cx - 5, top + 2, cx - 1, top + 1, hi, 1, 0.8);
    line(L, cx - 8, top + 6, cx - 8, bottom - 6, lt, 1, 0.6);
    if (opts.jade !== false) {
      const jy = top + 8;
      rect(L, cx - 2, jy, 4, 4, '#c9a35c');
      rect(L, cx - 1, jy + 1, 2, 2, '#9fc2ad');
      px(L, cx - 1, jy, '#fff0c4'); px(L, cx + 1, jy + 3, '#7c5f2e');
    }
    px(L, cx - 6, top + 11, lt, 0.45); px(L, cx + 5, top + 8, sh, 0.55);
  }, INK);
}

function drawFangjin(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const c = opts.color || '#252a2e', lt = lighten(c, 0.28), hi = lighten(c, 0.5), sh = darken(c, 0.35);
  const bottom = cfg.browY - 4, top = bottom - (child ? 15 : 17);
  const hw = child ? 10 : 12;
  layer(d, (L) => {
    poly(L, [[cx - hw, bottom], [cx - hw - 1, top + 7], [cx - hw + 2, top + 2], [cx - 4, top], [cx + 4, top], [cx + hw - 2, top + 2], [cx + hw + 1, top + 7], [cx + hw, bottom]], c);
    fillMasked(L, polyMask([[cx - hw, bottom], [cx - hw - 1, top + 7], [cx - hw + 2, top + 2], [cx - 4, top], [cx + 4, top], [cx + hw - 2, top + 2], [cx + hw + 1, top + 7], [cx + hw, bottom]]), (T) => {
      poly(T, [[cx + 2, top], [cx + hw - 2, top + 2], [cx + hw + 1, top + 7], [cx + hw, bottom], [cx + 2, bottom], [cx + 3, top + 8]], sh, 0.85);
      poly(T, [[cx - hw + 1, top + 7], [cx - hw + 3, top + 3], [cx - 2, top + 1], [cx - 2, top + 9], [cx - hw + 2, bottom]], lt, 0.8);
      line(T, cx - hw + 1, bottom - 3, cx + hw - 1, bottom - 3, '#3a2c20', 2, 0.9);
      line(T, cx - 5, top + 4, cx - 1, top + 2, hi, 1, 0.8);
      px(T, cx, top + 6, opts.jade || '#c9a35c'); px(T, cx, top + 7, '#fff0c4', 0.8);
      px(T, cx - hw + 1, bottom - 1, sh); px(T, cx + hw - 1, bottom - 1, sh);
    });
    line(L, cx + hw - 2, bottom - 2, cx + hw + 4, bottom + 5, c, 2);
    line(L, cx + hw - 1, bottom - 2, cx + hw + 5, bottom + 4, lt, 1, 0.8);
    line(L, cx - hw + 2, bottom - 2, cx - hw - 3, bottom + 4, c, 2);
  }, INK);
}

function drawClothWrap(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const c = opts.color || '#3f5a58', lt = lighten(c, 0.28), hi = lighten(c, 0.5), sh = darken(c, 0.35);
  const top = child ? 15 : 17;
  const bot = cfg.browY - 4;
  layer(d, (L) => {
    ellipse(L, cx, top + 5, child ? 16 : 15, 8, c);
    rect(L, cx - (child ? 15 : 14), top + 5, (child ? 30 : 28), bot - top - 5, c);
    ellipse(L, cx, bot - 1.5, child ? 15 : 14, 4.2, c);
    fillMasked(L, polyMask([[cx - 16, top], [cx + 16, top], [cx + 16, bot + 2], [cx - 16, bot + 2]]), (T) => {
      poly(T, [[cx + 4, top], [cx + 16, top + 2], [cx + 16, bot + 2], [cx + 5, bot + 2]], sh, 0.8);
      poly(T, [[cx - 14, top + 3], [cx - 5, top + 2], [cx - 5, bot], [cx - 13, bot]], lt, 0.8);
      line(T, cx - 11, top + 4, cx - 1, top + 2, hi, 1, 0.8);
      line(T, cx - 13, top + 8, cx + 12, top + 6, sh, 1, 0.65);
      line(T, cx - 13, top + 12, cx + 12, top + 10, sh, 1, 0.65);
      line(T, cx - 13, bot - 3, cx + 13, bot - 3, opts.band || lighten(c, 0.18), 2, 0.95);
      line(T, cx - 12, bot - 5, cx + 12, bot - 5, sh, 1, 0.7);
    });
    const kx = cx + 14, ky = top + 9;
    ellipse(L, kx, ky, 3.2, 3.0, c);
    px(L, kx - 1, ky - 2, hi); px(L, kx + 2, ky + 2, sh);
    line(L, kx + 1, ky + 2, kx + 5, ky + 8, c, 3);
    line(L, kx + 1, ky + 2, kx + 5, ky + 8, lt, 1, 0.8);
    line(L, kx + 1, ky + 2, kx + 7, ky + 5, sh, 2, 0.8);
    line(L, cx - 14, ky, cx - 19, ky + 6, c, 2);
    line(L, cx - 14, ky, cx - 19, ky + 6, lt, 1, 0.7);
  }, INK);
}

function drawStrawHat(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const STRAW = opts.color || '#c7a469', LT = lighten(STRAW, 0.26), HI = lighten(STRAW, 0.45), SH = darken(STRAW, 0.28), DP = darken(STRAW, 0.48);
  const apexY = child ? 11 : 9;
  const rimY = child ? 24 : 23;
  const rx = child ? 23 : 26, low = child ? 32 : 31;
  layer(d, (L) => {
    const P = [[cx, apexY], [cx + 8, apexY + 4], [cx + 16, apexY + 8], [cx + rx - 3, rimY], [cx + rx, rimY + 2], [cx + rx - 4, rimY + 4], [cx + 12, low - 2], [cx, low], [cx - 12, low - 2], [cx - rx + 4, rimY + 4], [cx - rx, rimY + 2], [cx - rx + 3, rimY], [cx - 16, apexY + 8], [cx - 8, apexY + 4]];
    poly(L, P, STRAW);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx + 1, apexY], [cx + 8, apexY + 4], [cx + 16, apexY + 8], [cx + rx - 3, rimY], [cx + rx, rimY + 2], [cx + rx - 4, rimY + 4], [cx + 12, low - 2], [cx + 1, low]], SH);
      poly(T, [[cx + 10, low - 4], [cx + rx - 4, rimY + 4], [cx + rx, rimY + 2], [cx + 18, low - 9]], DP, 0.85);
      poly(T, [[cx - 1, apexY + 1], [cx - 8, apexY + 5], [cx - 16, apexY + 9], [cx - rx + 4, rimY], [cx - 8, rimY + 2], [cx - 1, low - 1]], LT, 0.9);
      poly(T, [[cx - 3, apexY + 2], [cx - 10, apexY + 6], [cx - 18, apexY + 10], [cx - rx + 8, rimY - 1], [cx - 9, rimY + 1], [cx - 4, apexY + 8]], HI, 0.75);
      for (let i = 0; i < 7; i++) {
        const tx = cx + (i - 3) * 7;
        line(T, cx, apexY + 2, tx, low - 2 + (i === 3 ? 0 : -1), DP, 1, 0.5);
      }
      for (const [xx, yy] of [[15, 6], [22, 10]]) {
        line(T, cx - xx + 4, apexY + yy, cx, apexY + yy + 2, DP, 1, 0.55);
        line(T, cx, apexY + yy + 2, cx + xx - 4, apexY + yy, DP, 1, 0.55);
      }
      line(T, cx - rx + 2, rimY + 3, cx - 6, low - 1, HI, 1, 0.9);
      line(T, cx - 6, low - 1, cx + 6, low - 1, LT, 1, 0.85);
      line(T, cx + 8, low - 2, cx + rx - 3, rimY + 3, DP, 1, 0.9);
      rect(T, cx - 1, apexY - 1, 3, 3, DP); px(T, cx, apexY - 1, HI);
      line(T, cx - rx + 3, rimY + 3, cx - rx + 6, low + 2, '#7a4a34', 1, 0.9);
      line(T, cx + rx - 3, rimY + 3, cx + rx - 6, low + 2, '#7a4a34', 1, 0.9);
      if (opts.ragged) {
        px(T, cx + 17, low - 5, '#2a2520', 0.9); px(T, cx + 18, low - 6, '#2a2520', 0.9);
        px(T, cx - 19, rimY + 2, '#2a2520', 0.9); px(T, cx - 9, low - 1, '#2a2520', 0.8);
      }
    });
    px(L, cx + rx - 6, low + 3, '#c9a35c'); px(L, cx + rx - 5, low + 4, '#e8cc89');
    px(L, cx - rx + 6, low + 3, '#c9a35c');
  }, '#1c1712');
}

function drawHelmet(d, o, opts = {}) {
  const { cfg, pal } = o;
  const { cx } = cfg;
  const iron = opts.iron || pal.main, lt = lighten(iron, 0.32), hi = lighten(iron, 0.55), sh = darken(iron, 0.32), dp = darken(iron, 0.52);
  const gold = opts.trim || '#c9a35c', goldLt = '#f0d795';
  const top = 10, bottom = cfg.browY - 3;
  layer(d, (L) => {
    const red = opts.plume || '#b5442c', rlt = '#dc6c50', rsh = '#7c2a2c';
    poly(L, [[cx - 2, top - 1], [cx + 2, top - 1], [cx + 5, top - 5], [cx + 8, top - 7], [cx + 7, top - 3], [cx + 5, top + 1], [cx + 2, top + 3], [cx - 2, top + 3], [cx - 5, top + 1], [cx - 7, top - 3], [cx - 8, top - 7], [cx - 5, top - 5]], red);
    line(L, cx - 2, top - 1, cx - 6, top - 6, rlt, 1, 0.9); line(L, cx + 1, top - 1, cx + 4, top - 5, rlt, 1, 0.8);
    line(L, cx, top, cx + 2, top - 4, rsh, 1, 0.8);
    ellipse(L, cx, top + 5, 11, 6.5, iron);
    poly(L, [[cx - 13, top + 8], [cx - 12, bottom - 3], [cx - 9, bottom], [cx + 9, bottom], [cx + 12, bottom - 3], [cx + 13, top + 8]], iron);
    poly(L, [[cx - 15, bottom - 4], [cx - 13, bottom - 1], [cx - 8, bottom + 2], [cx, bottom + 3], [cx + 8, bottom + 2], [cx + 13, bottom - 1], [cx + 15, bottom - 4], [cx + 12, bottom - 5], [cx, bottom - 3], [cx - 12, bottom - 5]], sh);
    fillMasked(L, polyMask([[cx - 15, top], [cx + 15, top], [cx + 15, bottom + 3], [cx - 15, bottom + 3]]), (T) => {
      poly(T, [[cx - 10, top + 4], [cx - 2, top + 1], [cx - 2, top + 9], [cx - 11, top + 9]], lt, 0.85);
      poly(T, [[cx - 8, top + 5], [cx - 4, top + 3], [cx - 4, top + 7], [cx - 9, top + 8]], hi, 0.8);
      line(T, cx - 10, top + 5, cx - 3, top + 2, hi, 1, 0.85);
      poly(T, [[cx + 3, top + 2], [cx + 12, top + 6], [cx + 12, bottom - 2], [cx + 4, bottom + 1]], sh, 0.9);
      poly(T, [[cx + 7, bottom - 5], [cx + 14, bottom - 4], [cx + 12, bottom], [cx + 6, bottom + 1]], dp, 0.85);
      line(T, cx, top + 1, cx, bottom - 3, gold, 1, 0.9);
      line(T, cx - 1, top + 2, cx - 1, bottom - 4, goldLt, 1, 0.6);
      line(T, cx - 13, bottom - 4, cx - 4, bottom - 1, gold, 1, 0.95);
      line(T, cx - 4, bottom - 1, cx + 4, bottom - 1, gold, 1, 0.95);
      line(T, cx + 4, bottom - 1, cx + 13, bottom - 4, '#a17f45', 1, 0.9);
      line(T, cx - 11, bottom - 2, cx + 11, bottom - 2, goldLt, 1, 0.55);
      px(T, cx - 9, bottom - 7, goldLt); px(T, cx + 9, bottom - 7, goldLt);
      px(T, cx - 8, top + 11, goldLt); px(T, cx + 8, top + 11, goldLt);
      poly(T, [[cx - 15, bottom - 1], [cx - 17, bottom + 6], [cx - 15, bottom + 12], [cx - 11, bottom + 11], [cx - 11, bottom + 2]], sh);
      poly(T, [[cx + 15, bottom - 1], [cx + 17, bottom + 6], [cx + 15, bottom + 12], [cx + 11, bottom + 11], [cx + 11, bottom + 2]], dp);
      line(T, cx - 16, bottom + 3, cx - 16, bottom + 9, gold, 1, 0.8);
      line(T, cx + 16, bottom + 3, cx + 16, bottom + 9, gold, 1, 0.7);
      px(T, cx - 15, bottom + 8, goldLt); px(T, cx + 15, bottom + 8, goldLt);
    });
    ellipse(L, cx, top - 1, 2.6, 2.2, gold);
    px(L, cx - 1, top - 2, goldLt); px(L, cx, top - 2, '#fff0c4'); px(L, cx + 1, top, '#7c5f2e');
  }, INK);
}

function drawCrown(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const kind = opts.kind || 'jade';
  const base = kind === 'gold' ? '#c9a35c' : kind === 'iron' ? '#4a525b' : '#9fc2ad';
  const lt = lighten(base, 0.35), hi = lighten(base, 0.6), sh = darken(base, 0.34), dp = darken(base, 0.55);
  const metal = '#c9a35c', metalLt = '#f6e2ae', metalSh = '#7c5f2e';
  const top = child ? (cfg.hairTop - 7) : (cfg.hairTop - 9);
  const bottom = top + (child ? 8 : 10);
  const hw = child ? 6.5 : 8.5;
  layer(d, (L) => {
    if (kind === 'gold') {
      const P = [[cx - hw, bottom], [cx - hw - 1, top + 4], [cx - hw + 2, top + 1], [cx - hw + 5, top + 3], [cx - 2, top - 2], [cx, top - 3], [cx + 2, top - 2], [cx + hw - 5, top + 3], [cx + hw - 2, top + 1], [cx + hw + 1, top + 4], [cx + hw, bottom]];
      poly(L, P, base);
      fillMasked(L, polyMask(P), (T) => {
        poly(T, [[cx - hw + 1, top + 5], [cx - 2, top + 1], [cx - 2, top + 8], [cx - hw + 1, bottom - 1]], lt, 0.9);
        poly(T, [[cx + 2, top], [cx + hw - 3, top + 3], [cx + hw + 1, top + 5], [cx + hw, bottom], [cx + 2, bottom]], sh, 0.85);
        line(T, cx - hw + 2, top + 2, cx - 3, top - 1, hi, 1, 0.9);
        px(T, cx - 3, top + 4, metal); px(T, cx - 2, top + 4, metalLt); px(T, cx - 1, top + 5, metal);
        px(T, cx + 1, top + 5, metal); px(T, cx + 2, top + 4, metal); px(T, cx, top + 3, '#b5442c'); px(T, cx, top + 4, '#e8cc89');
        ornCloud(T, cx - 4, top + 7, metal, metalLt, 0.9); ornCloud(T, cx + 2, top + 7, metal, metalLt, 0.8);
        line(T, cx - hw + 1, bottom - 1, cx + hw - 1, bottom - 1, metal, 1, 0.95);
        line(T, cx - hw + 2, bottom - 3, cx - 4, bottom - 3, metalLt, 1, 0.8);
      });
    } else {
      const P = [[cx - hw, bottom], [cx - hw + 1, top + 3], [cx - hw + 3, top], [cx - 2, top - 1], [cx + 2, top - 1], [cx + hw - 3, top], [cx + hw - 1, top + 3], [cx + hw, bottom]];
      poly(L, P, base);
      fillMasked(L, polyMask(P), (T) => {
        poly(T, [[cx - hw + 1, top + 4], [cx - hw + 3, top + 1], [cx - 2, top], [cx - 2, top + 8], [cx - hw + 1, bottom - 1]], lt, 0.9);
        poly(T, [[cx + 2, top], [cx + hw - 3, top + 1], [cx + hw - 1, top + 4], [cx + hw, bottom], [cx + 2, bottom]], sh, 0.85);
        line(T, cx - hw + 2, top + 2, cx + hw - 2, top + 2, metal, 1, 0.95);
        line(T, cx - hw + 2, top + 1, cx + hw - 2, top + 1, metalLt, 1, 0.8);
        line(T, cx - hw + 1, bottom - 1, cx + hw - 1, bottom - 1, metal, 1, 0.9);
        px(T, cx, top + 4, kind === 'iron' ? '#e8cc89' : '#e9f5ec'); px(T, cx - 1, top + 4, kind === 'iron' ? '#b5442c' : '#ffffff'); px(T, cx + 1, top + 4, metal); px(T, cx, top + 5, metalSh);
        px(T, cx - 3, top + 5, metal, 0.85); px(T, cx + 3, top + 5, metal, 0.8);
        line(T, cx, top + 6, cx, bottom - 2, sh, 1, 0.7);
      });
    }
  }, INK);
  layer(d, (L) => {
    const py = bottom - 2;
    const pin = kind === 'gold' ? '#f0d795' : kind === 'iron' ? '#9aa3a8' : '#e6f4e8';
    const pinSh = kind === 'gold' ? '#8a6a3e' : kind === 'iron' ? '#4a5156' : '#7e9d8a';
    line(L, cx - hw - 6, py, cx + hw + 6, py - 1, pin, 1);
    line(L, cx - hw - 6, py + 1, cx + hw + 6, py, pinSh, 1);
    ellipse(L, cx + hw + 7, py - 1, 2.0, 2.0, kind === 'gold' ? '#f0d795' : '#c9a35c');
    px(L, cx + hw + 7, py - 2, '#fff4cf'); px(L, cx + hw + 8, py, '#7c5f2e');
    px(L, cx - hw - 7, py, pin); px(L, cx - hw - 7, py + 1, pinSh);
  }, INK);
}

function drawMianGuan(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const black = '#1c2024', lt = '#3a4046', hi = '#5a626a';
  const gold = '#c9a35c', goldLt = '#f6e2ae', goldSh = '#7c5f2e';
  const red = '#8f3b2e', redLt = '#c95a40';
  const top = child ? 8 : 6;
  const hw = child ? 13 : 19;
  layer(d, (L) => {
    const cy = top + (child ? 8 : 9);
    poly(L, [[cx - 10, cy + 3], [cx - 9, cy - 2], [cx - 4, cy - 4], [cx + 4, cy - 4], [cx + 9, cy - 2], [cx + 10, cy + 3], [cx + 8, cy + 7], [cx - 8, cy + 7]], black);
    line(L, cx - 7, cy - 1, cx - 2, cy - 3, hi, 1, 0.8);
    line(L, cx - 9, cy + 2, cx + 9, cy + 2, gold, 1, 0.95);
    line(L, cx - 8, cy + 3, cx + 8, cy + 3, goldSh, 1, 0.8);
    px(L, cx, cy, '#b5442c'); px(L, cx - 1, cy, goldLt); px(L, cx + 1, cy, goldLt);
    line(L, cx - hw + 2, cy + 1, cx + hw - 2, cy, '#e6f4e8', 1);
    px(L, cx + hw - 1, cy, gold); px(L, cx + hw, cy + 1, goldSh);
    line(L, cx - 10, cy + 4, cx - 13, cy + 11, red, 2); line(L, cx + 10, cy + 4, cx + 13, cy + 11, red, 2);
    line(L, cx - 12, cy + 7, cx - 14, cy + 13, redLt, 1, 0.8); line(L, cx + 12, cy + 7, cx + 14, cy + 13, redLt, 1, 0.8);
  }, INK);
  layer(d, (L) => {
    const by = top;
    const P = [[cx - hw, by + 3], [cx + hw, by + 2], [cx + hw + 1, by + 6], [cx - hw - 1, by + 7]];
    poly(L, P, black);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - hw + 1, by + 3], [cx + hw - 1, by + 2], [cx + hw, by + 4], [cx - hw, by + 5]], lt, 0.9);
      line(T, cx - hw, by + 3, cx + hw, by + 2, hi, 1, 0.8);
      line(T, cx - hw, by + 6, cx + hw, by + 5, gold, 1, 0.95);
      line(T, cx - hw - 1, by + 7, cx + hw + 1, by + 6, goldSh, 1, 0.9);
      line(T, cx - hw + 2, by + 7, cx + hw - 2, by + 6, red, 1, 0.9);
      px(T, cx, by + 4, goldLt); px(T, cx - 3, by + 4, gold, 0.8); px(T, cx + 3, by + 4, gold, 0.8);
    });
  }, INK);
  layer(d, (L) => {
    const n = child ? 7 : 9;
    const x0 = cx - hw + 3, x1 = cx + hw - 3;
    const yStart = top + 7;
    const len = child ? 8 : 10;
    for (let i = 0; i < n; i++) {
      const x = Math.round(x0 + (x1 - x0) * (i / (n - 1)));
      const start = yStart;
      for (let k = 0; k < len; k++) {
        const y = start + k;
        if (k % 3 === 0) { px(L, x, y, k % 6 === 0 ? '#b5442c' : '#e6e0cf'); px(L, x + 1, y, k % 6 === 0 ? '#e07d60' : '#ffffff', 0.8); }
        else if (k % 3 === 1) { px(L, x, y, gold); px(L, x + 1, y, goldSh, 0.7); }
        else { px(L, x, y, '#e6e0cf', 0.9); }
      }
      px(L, x, start + len, gold); px(L, x + 1, start + len + 1, '#b5442c');
    }
  }, INK);
}

function drawFengguan(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const gold = opts.gold || '#e0b25a', goldLt = '#f8e6b0', goldSh = '#8a6a3e';
  const red = opts.red || '#b5442c', redLt = '#e07d60';
  const pearl = '#f4efe2', pearlSh = '#c2bfb0';
  const jade = '#9fc2ad';
  const top = child ? 7 : 6;
  const hw = child ? 15 : 19;
  layer(d, (L) => {
    const by = top + 12;
    const P = [[cx - hw, by + 3], [cx - hw + 3, by - 1], [cx - 6, by - 3], [cx + 6, by - 3], [cx + hw - 3, by - 1], [cx + hw, by + 3], [cx + hw - 2, by + 8], [cx - hw + 2, by + 8]];
    poly(L, P, red);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - hw + 2, by + 2], [cx - 6, by - 2], [cx - 6, by + 4], [cx - hw + 2, by + 6]], '#c95a40', 0.9);
      poly(T, [[cx + 4, by - 2], [cx + hw - 3, by], [cx + hw, by + 4], [cx + hw - 2, by + 8], [cx + 4, by + 8]], '#7a2e26', 0.9);
      line(T, cx - hw + 1, by + 1, cx - 5, by - 2, gold, 1, 0.95);
      line(T, cx - hw + 1, by + 2, cx - 5, by - 1, goldLt, 1, 0.7);
      for (const [x, y, c] of [[cx - 9, by + 3, pearl], [cx - 4, by + 2, jade], [cx, by + 3, '#b5442c'], [cx + 4, by + 2, jade], [cx + 9, by + 3, pearl], [cx - 6, by + 5, pearl], [cx + 6, by + 5, pearl]]) { px(T, x, y, c); px(T, x - 1, y, '#ffffff', 0.6); }
      line(T, cx - hw + 2, by + 8, cx + hw - 2, by + 8, gold, 2, 0.95);
      line(T, cx - hw + 3, by + 7, cx + hw - 3, by + 7, goldLt, 1, 0.7);
    });
  }, INK);
  layer(d, (L) => {
    const fy = top + 1;
    poly(L, [[cx - 3, fy + 7], [cx, fy + 5], [cx + 3, fy + 7], [cx + 5, fy + 10], [cx + 2, fy + 12], [cx - 2, fy + 12], [cx - 5, fy + 10]], gold);
    px(L, cx - 1, fy + 7, goldLt); px(L, cx, fy + 6, goldLt); px(L, cx + 1, fy + 8, goldLt);
    poly(L, [[cx - 2, fy + 7], [cx - 8, fy + 2], [cx - 12, fy + 1], [cx - 13, fy + 4], [cx - 9, fy + 8], [cx - 4, fy + 10]], gold);
    poly(L, [[cx + 2, fy + 7], [cx + 8, fy + 2], [cx + 12, fy + 1], [cx + 13, fy + 4], [cx + 9, fy + 8], [cx + 4, fy + 10]], gold);
    line(L, cx - 3, fy + 7, cx - 10, fy + 2, goldLt, 1, 0.95); line(L, cx + 3, fy + 7, cx + 10, fy + 2, goldLt, 1, 0.9);
    line(L, cx - 6, fy + 4, cx - 11, fy + 3, goldSh, 1, 0.8); line(L, cx + 6, fy + 4, cx + 11, fy + 3, goldSh, 1, 0.8);
    px(L, cx - 12, fy + 1, goldLt); px(L, cx + 12, fy + 1, goldLt);
    poly(L, [[cx - 2, fy + 5], [cx - 4, fy + 2], [cx - 2, fy], [cx + 1, fy + 1], [cx + 2, fy + 4], [cx + 1, fy + 6]], goldLt);
    px(L, cx - 3, fy + 1, red); px(L, cx - 5, fy + 1, red); px(L, cx - 2, fy + 1, goldSh); px(L, cx - 1, fy + 2, '#3a2a20');
    line(L, cx + 3, fy + 11, cx + 9, fy + 14, gold, 2); line(L, cx + 8, fy + 14, cx + 12, fy + 12, goldLt, 1);
    line(L, cx, fy + 12, cx + 2, fy + 17, gold, 2); line(L, cx + 2, fy + 17, cx + 5, fy + 18, goldLt, 1);
    line(L, cx - 3, fy + 11, cx - 8, fy + 14, gold, 2); line(L, cx - 8, fy + 14, cx - 11, fy + 12, goldLt, 1);
    px(L, cx - 5, fy + 2, pearl); px(L, cx - 6, fy + 3, '#ffffff', 0.8);
    ornFlower(L, cx - hw + 5, top + 9, gold, goldLt); ornFlower(L, cx + hw - 5, top + 9, gold, goldLt);
    px(L, cx - hw + 5, top + 9, '#b5442c'); px(L, cx + hw - 5, top + 9, '#b5442c');
  }, INK);
  layer(d, (L) => {
    for (const s of [-1, 1]) {
      const sx = cx + s * (hw + 2), sy = top + 12;
      const n = child ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const x = sx + s * (i < 2 ? i : 1), y = sy + i * 4;
        line(L, x, y, x + s, y + 3, gold, 1);
        px(L, x + s, y + 1, i % 2 ? pearl : red); px(L, x + s + (i % 2 ? 0 : 1), y + 2, i % 2 ? pearlSh : redLt, 0.8);
        px(L, x + s, y + 3, goldLt, 0.8);
      }
      const ex = sx + s * 2, ey = sy + n * 4;
      px(L, ex, ey, gold); px(L, ex, ey + 1, goldLt); px(L, ex, ey + 2, red); px(L, ex, ey + 3, redLt);
      line(L, ex - 1, ey + 2, ex - 1, ey + 6, goldSh, 1); line(L, ex + 1, ey + 2, ex + 1, ey + 6, gold, 1);
    }
  }, INK);
}

function drawHairpin(d, o, type = 'jade', opts = {}) {
  const { cfg, pal } = o;
  const { cx, child } = cfg;
  if (type === 'ribbon' || opts.ribbon) {
    const c = opts.color || pal.acc || '#b5442c';
    layer(d, (L) => {
      const y = cfg.hairTop - 2;
      for (const s of [-1, 1]) {
        const bx = cx + s * (child ? 10 : 11), by = y + 1;
        poly(L, [[bx, by], [bx - s * 4, by - 3], [bx - s * 6, by - 1], [bx - s * 5, by + 2], [bx - s * 2, by + 2]], c);
        poly(L, [[bx, by], [bx + s * 3, by + 1], [bx + s * 4, by + 4], [bx + s * 2, by + 6], [bx, by + 3]], c);
        px(L, bx - s * 4, by - 2, lighten(c, 0.4)); px(L, bx - s * 5, by, lighten(c, 0.3));
        px(L, bx + s * 3, by + 3, darken(c, 0.3)); px(L, bx + s * 2, by + 5, darken(c, 0.35));
        line(L, bx, by, bx - s * 1, by + 8, c, 1);
        px(L, bx - s * 1, by + 9, darken(c, 0.3));
        px(L, bx, by, '#f6e2ae');
      }
    }, INK);
    return;
  }
  if (type === 'gold' || type === 'pearl') {
    const gold = '#e0b25a', goldLt = '#f8e6b0', goldSh = '#8a6a3e';
    const pearl = '#f4efe2';
    layer(d, (L) => {
      const top = child ? cfg.hairTop - 6 : cfg.hairTop - 8;
      const baseY = top + 5;
      line(L, cx + 2, baseY, cx + (child ? 13 : 16), baseY - 3, '#e8d9bc', 2);
      line(L, cx + 2, baseY + 1, cx + (child ? 13 : 16), baseY - 2, goldSh, 1);
      if (type === 'pearl') {
        ellipse(L, cx + 11, baseY - 2, 2.4, 2.4, pearl); px(L, cx + 10, baseY - 3, '#ffffff'); px(L, cx + 12, baseY - 1, '#b9b6a6');
        ornFlower(L, cx + 8, baseY, gold, goldLt); px(L, cx + 8, baseY, '#b5442c');
        for (let i = 0; i < 4; i++) { px(L, cx + 14 + (i % 2), baseY + 1 + i * 3, pearl); px(L, cx + 15 + (i % 2), baseY + 2 + i * 3, '#b9b6a6', 0.8); }
        px(L, cx + 15, baseY + 13, '#b5442c'); px(L, cx + 15, baseY + 14, '#e07d60');
      } else {
        poly(L, [[cx + 7, baseY + 1], [cx + 9, baseY - 3], [cx + 13, baseY - 4], [cx + 15, baseY - 2], [cx + 13, baseY + 1], [cx + 10, baseY + 2]], gold);
        px(L, cx + 9, baseY - 2, goldLt); px(L, cx + 12, baseY - 3, goldLt); px(L, cx + 8, baseY - 2, '#b5442c');
        line(L, cx + 15, baseY - 2, cx + 18, baseY - 4, gold, 2); px(L, cx + 18, baseY - 4, goldLt);
        line(L, cx + 13, baseY + 1, cx + 16, baseY + 5, gold, 1); px(L, cx + 16, baseY + 6, pearl); px(L, cx + 16, baseY + 7, '#b9b6a6');
        for (let i = 0; i < 5; i++) { px(L, cx + 17 + (i % 2), baseY + 5 + i * 3, i % 2 ? pearl : '#b5442c'); px(L, cx + 18 + (i % 2), baseY + 6 + i * 3, '#8a6a3e', 0.7); }
      }
    }, INK);
    return;
  }
  const c = type === 'wood' ? '#8a5a36' : type === 'silver' ? '#cfd3d2' : '#b7e0cc';
  const lt = type === 'wood' ? '#c08a52' : type === 'silver' ? '#ffffff' : '#f0fbf5';
  const sh = type === 'wood' ? '#4e3020' : type === 'silver' ? '#7c858a' : '#6f8f7c';
  layer(d, (L) => {
    const y = child ? cfg.hairTop - 3 : cfg.hairTop - 5;
    const x0 = cx - (child ? 10 : 12), x1 = cx + (child ? 11 : 14);
    line(L, x0, y + 2, x1, y - 2, c, 2);
    line(L, x0, y + 1, x1, y - 3, lt, 1, 0.9);
    line(L, x0, y + 3, x1, y - 1, sh, 1, 0.8);
    if (type === 'silver') {
      ellipse(L, x1 + 1, y - 2, 2.2, 2.2, '#e8eae6'); px(L, x1, y - 3, '#ffffff'); px(L, x1 + 2, y, '#8a9196');
      if (opts.tassel !== false) { for (let i = 0; i < 4; i++) { px(L, x1 + 2, y + 1 + i * 3, i % 2 ? '#e8eae6' : '#cfd3d2'); px(L, x1 + 3, y + 2 + i * 3, '#8a9196', 0.7); } px(L, x1 + 2, y + 13, '#b7d0d0'); }
    } else if (type === 'wood') {
      ellipse(L, x1 + 1, y - 2, 2.2, 2.2, '#c9a35c'); px(L, x1, y - 3, '#f6e2ae'); px(L, x1 + 2, y, '#7c5f2e');
    } else {
      ellipse(L, x1 + 1, y - 2, 2.4, 2.4, '#9fc2ad'); px(L, x1, y - 3, '#ffffff'); px(L, x1 + 2, y, '#5f7f6c');
      ornFlower(L, x1 + 2, y + 2, '#7fb0a6', '#d9eddd', 0.9);
      if (opts.tassel !== false) { line(L, x1 + 2, y + 4, x1 + 3, y + 9, '#7fa9a2', 1); px(L, x1 + 3, y + 10, '#b7e0cc'); px(L, x1 + 4, y + 11, '#5f7f6c'); }
    }
  }, INK);
}

function drawTaoistCrown(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const c = opts.color || '#2f3a40', lt = lighten(c, 0.3), hi = lighten(c, 0.55), sh = darken(c, 0.35);
  const gold = '#c9a35c', goldLt = '#f6e2ae';
  const top = child ? cfg.hairTop - 7 : cfg.hairTop - 9;
  layer(d, (L) => {
    const P = [[cx - 9, top + 9], [cx - 10, top + 4], [cx - 6, top + 1], [cx - 3, top + 3], [cx - 2, top], [cx, top - 2], [cx + 2, top], [cx + 3, top + 3], [cx + 6, top + 1], [cx + 10, top + 4], [cx + 9, top + 9]];
    poly(L, P, c);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - 8, top + 5], [cx - 5, top + 2], [cx - 3, top + 4], [cx - 3, top + 8], [cx - 8, top + 8]], lt, 0.9);
      poly(T, [[cx + 2, top + 1], [cx + 6, top + 2], [cx + 9, top + 5], [cx + 8, top + 8], [cx + 2, top + 8]], sh, 0.85);
      line(T, cx - 9, top + 8, cx + 9, top + 8, gold, 1, 0.95);
      line(T, cx - 9, top + 7, cx + 9, top + 7, goldLt, 1, 0.7);
      px(T, cx, top + 3, gold); px(T, cx, top + 4, goldLt); px(T, cx - 1, top + 4, '#b5442c'); px(T, cx + 1, top + 4, '#b5442c');
      line(T, cx, top - 1, cx, top + 2, gold, 1, 0.9);
    });
  }, INK);
  layer(d, (L) => {
    line(L, cx - 14, top + 6, cx + 14, top + 5, '#e6f4e8', 1);
    line(L, cx - 14, top + 7, cx + 14, top + 6, '#7e9d8a', 1);
    ellipse(L, cx + 15, top + 5, 1.9, 1.9, gold); px(L, cx + 15, top + 4, '#fff0c4');
  }, INK);
}

// 徽章/补子：一只简化的禽鸟（文官补子）
function drawRankBadge(d, o, pal, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const w = child ? 12 : 15, h = child ? 12 : 14;
  const x = cx - Math.floor(w / 2), y = sy + (child ? 13 : 13);
  const bg = opts.bg || '#2f4a55', edge = opts.edge || '#e0b25a', bird = opts.bird || '#f0ead8', red = '#b5442c';
  layer(d, (L) => {
    // 方形补子
    rect(L, x, y, w, h, bg);
    rect(L, x, y, w, 1, edge); rect(L, x, y + h - 1, w, 1, edge); rect(L, x, y, 1, h, edge); rect(L, x + w - 1, y, 1, h, edge);
    // 云气底
    ornCloud(L, x + 1, y + 2, '#4a6a74', '#6f8a92', 0.8); ornCloud(L, x + w - 6, y + h - 5, '#4a6a74', '#6f8a92', 0.7);
    // 禽鸟（鹭/鹤/雁）
    const bx = x + Math.floor(w / 2) - 2, by = y + Math.floor(h / 2) - 2;
    poly(L, [[bx, by + 2], [bx + 2, by], [bx + 4, by + 1], [bx + 4, by + 3], [bx + 2, by + 4], [bx, by + 4]], bird);
    line(L, bx + 1, by + 2, bx - 2, by - 1, bird, 2); line(L, bx + 3, by + 1, bx + 5, by - 1, bird, 1);
    px(L, bx - 2, by - 1, bird); px(L, bx - 3, by - 1, edge); px(L, bx + 5, by - 1, edge);
    px(L, bx + 1, by + 2, red); px(L, bx - 2, by - 2, red, 0.8);
    line(L, bx + 1, by + 4, bx, by + 6, edge, 1); line(L, bx + 3, by + 4, bx + 4, by + 6, edge, 1);
    // 水波
    ornWave(L, x + 2, y + h - 3, '#8fb0b2', 0.7);
    // 四角小点
    for (const [dx, dy] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) px(L, x + dx, y + dy, edge);
  }, INK);
}




/* ==========================================================================
 * 7. 通用衣身绘制 + 小道具
 * ========================================================================== */

function drawBust(d, o, opts = {}) {
  const cfg = o.cfg;
  const pal = opts.pal || o.pal;
  const sleeve = opts.sleeve || 'mid';
  if (opts.cape) drawCapeBehind(d, o, opts.cape, { trim: opts.capeTrim === false ? false : (opts.capeTrim || pal.gold || pal.acc), half: opts.capeHalf });
  layer(d, (L) => {
    const bp = bustPoly(cfg, sleeve);
    const mask = polyMask(bp);
    poly(L, bp, pal.main);
    const { cx, sy, sh, th, bot } = cfg;
    const { arm, hb } = bodyHalf(cfg, sleeve);
    fillMasked(L, mask, (T) => {
      // 左受光
      poly(T, [[cx - sh + 2, sy + 2], [cx - sh - 1, sy + 9], [cx - arm + 1, sy + 26], [cx - hb + 1, bot], [cx - hb + 9, bot], [cx - arm + 9, sy + 27], [cx - sh + 5, sy + 10], [cx - sh + 4, sy + 4]], pal.lt, 0.85);
      // 右暗面
      poly(T, [[cx + sh - 3, sy + 2], [cx + sh + 1, sy + 9], [cx + arm + 1, sy + 26], [cx + hb, bot], [cx + hb - 10, bot], [cx + arm - 10, sy + 27], [cx + sh - 7, sy + 10], [cx + sh - 6, sy + 4]], pal.sh, 0.92);
      poly(T, [[cx + arm - 5, sy + 28], [cx + arm + 1, sy + 26], [cx + hb, bot], [cx + hb - 7, bot]], pal.dp, 0.78);
      // 衣褶
      line(T, cx - th + 5, sy + 24, cx - th + 3, bot, pal.sh, 1, 0.65);
      line(T, cx + th - 6, sy + 22, cx + th - 4, bot, pal.dp, 1, 0.65);
      line(T, cx - th - 4, sy + 34, cx - th - 4, bot, pal.sh, 1, 0.7);
      line(T, cx + th + 4, sy + 34, cx + th + 4, bot, pal.dp, 1, 0.65);
      if (sleeve === 'wide' || sleeve === 'large') {
        line(T, cx - arm + 4, sy + 32, cx - arm + 2, bot, pal.sh, 1, 0.7);
        line(T, cx + arm - 5, sy + 32, cx + arm - 3, bot, pal.dp, 1, 0.7);
        line(T, cx - arm + 7, sy + 30, cx - arm + 6, bot, pal.lt, 1, 0.6);
        line(T, cx + arm - 8, sy + 30, cx + arm - 7, bot, pal.lt, 1, 0.45);
      } else if (sleeve === 'mid') {
        line(T, cx + th + 7, sy + 34, cx + th + 7, bot, pal.dp, 1, 0.55);
        line(T, cx - th - 7, sy + 34, cx - th - 7, bot, pal.sh, 1, 0.6);
      }
      if (opts.paint) opts.paint(T);
    });
    if (opts.collar === 'round') roundCollar(L, cfg, pal, opts);
    else if (opts.collar !== false) crossCollar(L, cfg, pal, opts);
  }, INK);
  if (opts.belt) drawBelt(d, o, opts.belt === true ? pal.acc : opts.belt, { buckleColor: opts.buckleColor || pal.accLt, y: opts.beltY, h: opts.beltH, buckle: opts.buckle, jade: opts.beltJade });
}

function drawBelt(d, o, color, opts = {}) {
  const cfg = o.cfg;
  layer(d, (L) => {
    drawSash(L, cfg, color, opts);
    if (opts.jade) {
      const { cx, bot } = cfg; const y = opts.y ?? (bot - 10), h = opts.h ?? 6;
      for (const dx of [-10, 6]) { rect(L, cx + dx, y + 1, 5, h - 2, '#9fc2ad'); rect(L, cx + dx, y + 1, 2, 2, '#e2f2e8'); px(L, cx + dx + 3, y + h - 2, '#5f7f6c'); px(L, cx + dx, y + 1, '#ffffff', 0.6); }
      line(L, cx - cfg.th + 2, y, cx + cfg.th - 2, y, '#f6e2ae', 1, 0.7);
    }
  }, INK);
}

function drawSwordBack(d, o, opts = {}) {
  const { cfg, child } = o;
  if (child) return;
  const { cx, sy } = cfg;
  const hilt = opts.hilt || '#3b302b', guard = opts.guard || '#c9a35c', wrap = opts.wrap || '#6b5a3a', tassel = opts.tassel;
  const len = opts.len || 10;
  const bx = cx + 17, by = sy + 1;
  const tx = bx + len, ty = by - len - 5;
  layer(d, (L) => {
    line(L, bx, by, tx, ty, hilt, 4);
    line(L, bx - 1, by - 1, tx - 1, ty + 1, wrap, 1, 0.9);
    for (let i = 0; i < 3; i++) { const t = 0.25 + i * 0.22; px(L, bx + (tx - bx) * t, by + (ty - by) * t, '#a07a48'); px(L, bx + (tx - bx) * t + 1, by + (ty - by) * t, '#3e2d1b', 0.8); }
    line(L, tx - 5, ty + 2, tx + 4, ty - 1, guard, 3);
    line(L, tx - 5, ty + 1, tx + 4, ty - 2, lighten(guard, 0.42), 1);
    line(L, tx - 5, ty + 3, tx + 4, ty, darken(guard, 0.45), 1);
    px(L, tx - 1, ty, '#fff0c4'); px(L, tx, ty + 1, '#fff0c4');
    ellipse(L, tx + 1, ty - 3, 2.8, 2.6, guard);
    px(L, tx, ty - 4, lighten(guard, 0.5)); px(L, tx + 2, ty - 2, darken(guard, 0.42));
    if (tassel) {
      for (let i = 0; i < 5; i++) { px(L, tx + 2 + (i % 2), ty + 1 + i * 3, i % 2 ? lighten(tassel, 0.3) : tassel); px(L, tx + 3 + (i % 2), ty + 2 + i * 3, darken(tassel, 0.35), 0.8); }
      px(L, tx + 2, ty + 17, darken(tassel, 0.2));
    }
  }, INK);
}

function drawSpear(d, o) {
  const { cx, child } = o.cfg;
  if (child) return;
  const x = cx + 35;
  layer(d, (L) => {
    rect(L, x, 22, 3, 74, '#6b4a30');
    rect(L, x, 22, 1, 74, '#a07a48'); rect(L, x + 2, 22, 1, 74, '#3e2d1b');
    const blade = [[x + 1, 6], [x + 4, 16], [x + 4, 24], [x - 2, 24], [x - 2, 16]];
    poly(L, blade, '#cfd7d8');
    fillMasked(L, polyMask(blade), (T) => {
      line(T, x + 1, 8, x + 1, 23, '#f6f8f4', 1);
      line(T, x + 3, 12, x + 3, 23, '#7b888e', 1);
      px(T, x + 1, 7, '#ffffff'); px(T, x, 16, '#a7e0d6');
    });
    line(L, x + 1, 24, x + 6, 28, '#b5442c', 2); line(L, x + 1, 25, x + 5, 32, '#dc6c50', 1); line(L, x + 1, 26, x + 3, 34, '#7c2a2c', 2);
    rect(L, x - 1, 24, 5, 2, '#c9a35c'); px(L, x, 24, '#fff0c4');
  }, INK);
}

function drawWuguan(d, o, opts = {}) {
  const { cfg } = o;
  const { cx } = cfg;
  const gold = '#c9a35c';
  drawWusha(d, o, { wingLen: opts.child ? 5 : 8, jade: false, color: opts.color || '#1c2024' });
  layer(d, (L) => {
    const bottom = cfg.browY - 4;
    rect(L, cx - 3, bottom - 4, 6, 3, gold); px(L, cx - 2, bottom - 4, '#fff0c4'); px(L, cx + 1, bottom - 2, '#7c5f2e');
    px(L, cx + 1, bottom - 7, '#b5442c'); px(L, cx + 2, bottom - 8, '#dc6c50'); px(L, cx, bottom - 7, '#7c2a2c');
  }, INK);
}

function drawHeadband(d, o, color, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const c = color || '#8f3b2e', lt = lighten(c, 0.32), sh = darken(c, 0.3);
  const y = cfg.browY - 5;
  const x = child ? 13 : 14;
  layer(d, (L) => {
    line(L, cx - x, y + 1, cx - 2, y, c, 2);
    line(L, cx + 2, y, cx + x, y + 1, c, 2);
    line(L, cx - x + 1, y, cx - 2, y - 1, lt, 1, 0.85);
    line(L, cx + 2, y - 1, cx + x - 1, y, lt, 1, 0.8);
    const kx = cx + x - 1, ky = y + 1;
    ellipse(L, kx + 1, ky + 1, 2.2, 2.0, c);
    line(L, kx + 2, ky + 2, kx + 5, ky + 6, c, 2); line(L, kx + 2, ky + 2, kx + 4, ky + 7, lt, 1, 0.8);
    px(L, kx, ky, lt);
    // 额前小珠
    if (opts.bead) { px(L, cx, y, opts.bead); px(L, cx, y + 1, darken(opts.bead, 0.4)); px(L, cx - 1, y, lighten(opts.bead, 0.4)); }
  }, INK);
}

function drawRoundCap(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, child } = cfg;
  const c = opts.color || '#23272c', lt = lighten(c, 0.28), hi = lighten(c, 0.5), sh = darken(c, 0.35);
  const bottom = cfg.browY - 4, top = bottom - (child ? 14 : 15);
  const hw = child ? 10.5 : 11.5;
  const band = opts.band || (opts.gold === false ? sh : '#c9a35c');
  layer(d, (L) => {
    ellipse(L, cx, top + 4.5, hw, 5, c);
    rect(L, cx - hw, top + 4.5, hw * 2, bottom - top - 5, c);
    ellipse(L, cx, bottom - 1.5, hw, 3.2, c);
    rect(L, cx - hw, bottom - 4, hw * 2, 3, band, 0.94);
    line(L, cx - hw + 1, bottom - 4, cx + hw - 1, bottom - 4, lighten(band, 0.35), 1, 0.9);
    line(L, cx - 5, top + 2, cx - 1, top + 1, hi, 1, 0.8);
    ellipse(L, cx, top - 0.5, 2.2, 1.8, opts.gold === false ? sh : '#c9a35c');
    px(L, cx - 1, top - 1, '#fff0c4');
    line(L, cx - hw + 2, top + 8, cx - hw + 2, bottom - 6, lt, 1, 0.7);
    px(L, cx + 3, top + 7, sh, 0.6);
  }, INK);
}

function drawCoinPouch(d, o, opts = {}) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const x = cx + (child ? 15 : 20), y = sy + (child ? 24 : 26);
  const c = opts.color || '#a17a4e';
  layer(d, (L) => {
    line(L, cx + 8, sy + 10, x, y, '#8a6a3e', 1);
    ellipse(L, x, y + 5, child ? 5 : 6.5, child ? 6 : 7.5, c);
    ellipse(L, x - 1, y + 3, child ? 2.6 : 3.4, child ? 2.6 : 3.2, lighten(c, 0.3));
    line(L, x - 4, y - 1, x + 4, y - 1, '#6b4a30', 2);
    px(L, x - 4, y - 2, '#c9a35c'); px(L, x + 4, y - 2, '#c9a35c');
    ellipse(L, x, y + 6, 2.6, 2.6, '#e8cc89'); px(L, x - 1, y + 6, '#7c5f2e'); px(L, x + 1, y + 6, '#7c5f2e'); px(L, x, y + 5, '#7c5f2e'); px(L, x, y + 7, '#7c5f2e'); px(L, x, y + 6, '#c9a35c');
    px(L, x + 3, y + 11, '#5a4030'); px(L, x, y + 12, '#5a4030');
  }, INK);
}

function drawAbacus(d, o) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const x = cx - (child ? 23 : 28), y = sy + (child ? 26 : 28);
  const w = child ? 11 : 13, h = child ? 9 : 10;
  layer(d, (L) => {
    rect(L, x - 1, y - 1, w + 2, h + 2, '#5a4030');
    rect(L, x, y, w, h, '#e9dcc0');
    line(L, x, y + 3, x + w - 1, y + 3, '#8a6a3e', 1);
    for (let i = 1; i < w - 1; i += 2) { px(L, x + i, y + 1, '#b5442c'); px(L, x + i, y + 2, '#7c2a2c'); px(L, x + i, y + 5, '#c9a35c'); px(L, x + i, y + 7, '#b07a45'); }
    rect(L, x, y, w, 1, '#f6e2ae', 0.7);
  }, INK);
}

function drawBowl(d, o) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  const x = cx - (child ? 17 : 22), y = sy + (child ? 30 : 32);
  layer(d, (L) => {
    poly(L, [[x - 5, y], [x + 5, y], [x + 3, y + 5], [x - 3, y + 5]], '#d9d0b8');
    line(L, x - 5, y, x + 5, y, '#f2ead4', 1); line(L, x - 4, y + 1, x + 4, y + 1, '#a89a7c', 1, 0.8);
    line(L, x - 3, y + 4, x + 3, y + 4, '#8a7d62', 1);
    px(L, x + 3, y, '#3a3026'); px(L, x + 4, y + 1, '#3a3026');
    px(L, x - 2, y + 2, '#b5442c'); px(L, x, y + 3, '#8a6a3e');
  }, INK);
}

function drawBeads(d, o, color = '#6b4a30') {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  layer(d, (L) => {
    const n = child ? 10 : 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n; const x = Math.round(cx - 10 + 20 * t); const arc = Math.sin(t * Math.PI); const y = Math.round(sy + 4 + arc * 11);
      const mid = i === Math.floor(n / 2);
      px(L, x, y, mid ? '#b5442c' : (i === 0 || i === n ? '#c9a35c' : color)); px(L, x, y + 1, darken(mid ? '#b5442c' : color, 0.35)); px(L, x - 1, y, lighten(mid ? '#b5442c' : color, 0.28), 0.85);
      if (mid) { px(L, x, y - 1, '#e07d60'); }
    }
  }, INK);
}

function drawArrows(d, o) {
  const { cfg, child } = o;
  if (child) return;
  const { cx, sy } = cfg;
  layer(d, (L) => {
    for (let i = 0; i < 3; i++) {
      const x0 = cx + 13 + i * 3, y0 = sy + 5, x1 = cx + 24 + i * 3, y1 = sy - 12 - i * 2;
      line(L, x0, y0, x1, y1, '#6b4a30', 2);
      line(L, x0, y0, x1, y1, '#a07a48', 1, 0.7);
      line(L, x1, y1, x1 - 2, y1 - 1, '#e9e2d0', 2); line(L, x1, y1 + 1, x1 - 2, y1, '#b5442c', 2);
      line(L, x1, y1, x1 + 1, y1 + 3, '#e9e2d0', 1); px(L, x1, y1, '#f6f3e8');
    }
  }, INK);
}

function drawFeather(d, o) {
  const { cx, sy } = o.cfg;
  layer(d, (L) => {
    const c = '#f0ede3', lt = '#ffffff', sh = '#c2c4ba';
    poly(L, [[cx - 20, sy + 4], [cx - 15, sy - 4], [cx - 10, sy - 6], [cx - 12, sy], [cx - 16, sy + 8], [cx - 20, sy + 14], [cx - 22, sy + 10]], c);
    line(L, cx - 16, sy - 3, cx - 20, sy + 8, lt, 1, 0.9);
    line(L, cx - 14, sy - 2, cx - 18, sy + 9, sh, 1, 0.8);
    line(L, cx - 19, sy + 1, cx - 22, sy + 7, sh, 1, 0.7);
    px(L, cx - 11, sy - 5, lt); px(L, cx - 12, sy, '#d9d8cc');
    px(L, cx - 20, sy + 6, '#b5442c'); px(L, cx - 20, sy + 7, '#e8cc89');
  }, INK);
}

function drawPearlNecklace(d, o) {
  const { cfg } = o;
  const { cx, sy, child } = cfg;
  layer(d, (L) => {
    const n = child ? 7 : 9;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1); const x = Math.round(cx - 8 + 16 * t); const y = Math.round(sy + 6 + Math.sin(t * Math.PI) * 6);
      px(L, x, y, '#f4efe2'); px(L, x, y + 1, '#b9b6a6', 0.85); px(L, x, y - 1, '#ffffff', 0.6);
    }
    px(L, cx, sy + 13, '#b5442c'); px(L, cx, sy + 14, '#e8cc89');
  }, INK);
}

/* ==========================================================================
 * 8. 身份服饰（26 个 key）
 * ========================================================================== */

/* ---------- 市井 ---------- */
function body_commoner(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    line(T, cx - 8, sy + 18, cx - 9, 94, p.sh, 1, 0.5);
    line(T, cx + 9, sy + 20, cx + 10, 94, p.dp, 1, 0.45);
    if (o.seed % 3 === 0) ornPatch(T, cx + 3, sy + 22, 8, 7, darken(p.main, 0.14), p.sh, 0.92);
    else { ornFlower(T, cx - 6, sy + 23, p.acc, p.accLt, 0.8); ornCloud(T, cx + 4, sy + 30, p.acc, p.accLt, 0.7); }
    if (o.gender === 'female' && !o.child) {
      poly(T, [[cx - 8, sy + 26], [cx + 8, sy + 26], [cx + 10, 96], [cx - 10, 96]], p.sh, 0.72);
      line(T, cx - 8, sy + 26, cx + 8, sy + 26, p.acc, 1, 0.9);
      line(T, cx - 9, sy + 28, cx - 11, 94, p.accSh, 1, 0.8);
      line(T, cx + 9, sy + 28, cx + 11, 94, p.accSh, 1, 0.8);
    }
  }, belt: p.acc, beltY: 88, beltH: 5, buckle: false });
}
function front_commoner(d, o) {
  const p = o.pal;
  if (o.hairStyle === 'wrap') drawClothWrap(d, o, { color: p.accSh });
  else if (o.child) {
    if (o.gender === 'female') drawHairpin(d, o, 'ribbon', { color: p.acc });
    else if (o.seed % 2 === 0) drawHeadband(d, o, p.acc);
    else drawHairpin(d, o, 'ribbon', { color: p.acc });
  } else if (o.gender === 'female') {
    drawHairpin(d, o, o.flags.pin || 'wood');
    drawHeadband(d, o, p.acc);
  } else {
    drawHeadband(d, o, p.accSh);
    if (o.seed % 2 === 0) drawHairpin(d, o, 'wood');
  }
}

function body_farmer(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    line(T, cx - 9, sy + 20, cx - 10, 94, p.sh, 1, 0.5);
    for (let y = sy + 14; y < 94; y += 7) line(T, cx - 11, y, cx + 11, y + 1, p.sh, 1, 0.2);
    poly(T, [[cx - 15, sy - 2], [cx - 9, sy - 4], [cx - 4, sy + 8], [cx - 8, sy + 12], [cx - 13, sy + 8]], p.inner);
    poly(T, [[cx - 12, sy + 1], [cx - 10, sy + 1], [cx - 7, sy + 9], [cx - 9, sy + 9]], p.acc, 0.9);
    ornPatch(T, cx + 4, sy + 24, 7, 6, p.sh, p.dp, 0.6);
  }, belt: p.accSh, beltY: 88, beltH: 5, buckle: false });
}
function front_farmer(d, o) {
  drawStrawHat(d, o, { color: '#c7a469' });
  if (!o.child) {
    layer(d, (L) => {
      const { cx, sy } = o.cfg;
      line(L, cx - 15, sy + 6, cx - 12, sy + 18, '#c9a35c', 1); px(L, cx - 13, sy + 12, '#e8cc89'); px(L, cx - 11, sy + 17, '#e8cc89'); px(L, cx - 15, sy + 16, '#f0d795');
    }, INK);
  }
}

function body_scholar(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornCloud(T, cx - 9, sy + 20, p.acc, p.accLt, 0.7);
    ornCloud(T, cx + 5, sy + 26, p.acc, p.accLt, 0.65);
    ornSword(T, cx + 8, sy + 16, p.acc, p.accLt, 0.55);
    line(T, cx - 8, sy + 16, cx - 9, 94, p.sh, 1, 0.5);
    line(T, cx + 9, sy + 18, cx + 10, 94, p.dp, 1, 0.45);
    px(T, cx - 5, sy + 30, p.acc, 0.7); px(T, cx - 4, sy + 31, p.acc, 0.6);
  }, belt: p.accSh, beltY: 89, beltH: 4, buckle: false });
}
function front_scholar(d, o) {
  const p = o.pal;
  drawScroll(d, o);
  if (o.child) {
    if (o.gender === 'female') drawHairpin(d, o, 'ribbon', { color: p.acc });
    else drawFangjin(d, o, { color: p.accSh });
  } else if (o.gender === 'female') {
    drawHairpin(d, o, o.flags.pin || 'wood');
    drawHeadband(d, o, p.acc);
  } else {
    drawFangjin(d, o, { color: o.flags.pin === 'wood' ? p.accSh : (p.ink || '#2a3036') });
    if (o.flags.pin === 'wood') drawHairpin(d, o, 'wood', { tassel: false });
  }
}

function body_merchant(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornCoin(T, cx - 12, sy + 22, p.acc, p.accLt, 0.95);
    ornCoin(T, cx + 8, sy + 28, p.acc, p.accLt, 0.9);
    ornCoin(T, cx - 9, sy + 33, p.acc, p.accLt, 0.85);
    ornCloud(T, cx + 6, sy + 18, p.acc, p.accLt, 0.8);
    line(T, cx - 2, sy + 16, cx - 3, 94, p.acc, 1, 0.85);
    line(T, cx + 2, sy + 16, cx + 3, 94, p.acc, 1, 0.85);
    px(T, cx - 1, sy + 24, p.accLt); px(T, cx + 1, sy + 32, p.accLt);
    for (let y = sy + 20; y < 92; y += 8) { px(T, cx - 13, y, p.acc, 0.55); px(T, cx + 12, y + 2, p.acc, 0.55); }
  }, belt: p.acc, beltY: 86, beltH: 7, buckleColor: '#9fc2ad' });
  drawJadePendant(d, o, { x: cx + 19, y: sy + 18 });
}
function front_merchant(d, o) {
  const p = o.pal;
  drawCoinPouch(d, o, { color: p.accSh });
  drawAbacus(d, o);
  if (o.child) {
    drawLongLock(d, o);
    if (o.gender === 'female') drawHairpin(d, o, 'ribbon', { color: p.acc });
    else drawRoundCap(d, o, { color: '#26221e', gold: true, band: p.acc });
  } else if (o.gender === 'female') {
    drawHairpin(d, o, o.flags.pin || 'gold');
    drawHeadband(d, o, p.acc);
  } else {
    drawRoundCap(d, o, { color: '#26221e', gold: true, band: p.acc });
  }
}

function body_boatman(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornWave(T, cx - 11, sy + 20, p.acc, 0.85); ornWave(T, cx - 4, sy + 27, p.acc, 0.75); ornWave(T, cx - 9, sy + 34, p.acc, 0.65);
    ornCloud(T, cx + 7, sy + 20, p.acc, p.accLt, 0.75);
    line(T, cx - 3, sy + 18, cx - 4, 84, p.acc, 2, 0.9);
    line(T, cx + 3, sy + 18, cx + 4, 84, p.acc, 2, 0.9);
    line(T, cx - 10, sy + 22, cx - 11, 94, p.sh, 1, 0.5);
    px(T, cx - 3, sy + 26, '#f6e2ae'); px(T, cx + 3, sy + 32, '#f6e2ae'); px(T, cx - 3, sy + 38, '#f6e2ae');
  }, belt: p.acc, beltY: 86, beltH: 7, buckleColor: '#e8cc89' });
  layer(d, (L) => {
    const x = cx - 18, y = sy + 28;
    line(L, x, sy + 20, x, y, '#8a6a3e', 2);
    rect(L, x - 3, y, 6, 8, '#8a6a3e'); rect(L, x - 2, y + 1, 4, 6, '#c9a35c'); px(L, x - 1, y + 2, '#f6e2ae'); px(L, x, y + 3, '#7c5f2e'); px(L, x, y + 4, '#7c5f2e'); px(L, x - 1, y + 5, '#7c5f2e');
    px(L, x - 3, y + 8, '#5a4030'); px(L, x + 2, y + 8, '#5a4030');
  }, INK);
}
function front_boatman(d, o) {
  const p = o.pal;
  if (o.lookKey === 'lu_chenbi') {
    drawCrown(d, o, { kind: o.flags.crown || 'jade' });
    drawJadePendant(d, o, { x: o.cfg.cx + 18, y: o.cfg.sy + 18 });
    drawFanAt(d, o, o.cfg.cx + 16, o.cfg.sy + 32, 12);
  } else if (o.child) {
    drawClothWrap(d, o, { color: p.accSh, band: p.acc });
    drawHairpin(d, o, 'ribbon', { color: p.acc });
  } else if (o.gender === 'female') {
    drawHeadband(d, o, p.acc);
    drawHairpin(d, o, 'wood');
  } else {
    drawClothWrap(d, o, { color: p.accSh, band: p.acc });
  }
}

function body_craftsman(d, o) {
  const p = o.pal, { cx, sy, child } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    line(T, cx - 9, sy + 20, cx - 10, 94, p.sh, 1, 0.5); line(T, cx + 9, sy + 22, cx + 10, 94, p.dp, 1, 0.45);
  } });
  const ax = child ? 11 : 13, ay = sy + (child ? 12 : 14);
  layer(d, (L) => {
    const P = [[cx - ax, ay], [cx + ax, ay], [cx + ax + 2, 96], [cx - ax - 2, 96]];
    poly(L, P, '#6b4a30');
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[cx - ax + 1, ay], [cx - 3, ay], [cx - 3, 96], [cx - ax - 1, 96]], '#8a6240', 0.9);
      poly(T, [[cx + ax - 2, ay], [cx + ax, ay], [cx + ax + 2, 96], [cx + 3, 96]], '#4e3522', 0.85);
      line(T, cx - ax + 2, ay + 2, cx - ax + 1, 94, '#b08a5a', 1, 0.7);
      line(T, cx - ax, ay + 1, cx + ax, ay + 1, '#c9a35c', 1, 0.85);
      for (let x = cx - ax + 2; x < cx + ax - 1; x += 3) px(T, x, ay + 2, '#d9c9a0', 0.7);
      rect(L === T ? T : T, cx - 6, ay + 10, 13, 10, '#5a3e28');
      line(T, cx - 6, ay + 10, cx + 6, ay + 10, '#c9a35c', 1, 0.8);
      for (let x = cx - 5; x < cx + 6; x += 3) px(T, x, ay + 11, '#d9c9a0', 0.6);
      line(T, cx - 5, ay + 19, cx + 5, ay + 19, '#3a281a', 1, 0.9);
      px(T, cx - 4, ay + 26, '#3a281a', 0.6); px(T, cx + 5, ay + 32, '#3a281a', 0.5); px(T, cx - 7, ay + 36, '#c9a35c', 0.7);
    });
    for (const s of [-1, 1]) {
      line(L, cx + s * (ax - 2), ay, cx + s * (ax + 4), sy + 4, '#6b4a30', 3);
      line(L, cx + s * (ax - 2), ay - 1, cx + s * (ax + 4), sy + 3, '#a07a48', 1, 0.8);
    }
  }, INK);
}
function front_craftsman(d, o) {
  const p = o.pal;
  if (o.child) {
    drawClothWrap(d, o, { color: p.accSh, band: p.acc });
    if (o.gender === 'female') drawHairpin(d, o, 'ribbon', { color: p.acc });
  } else {
    drawClothWrap(d, o, { color: o.gender === 'female' ? p.accSh : '#4a3a2a', band: p.acc });
    if (o.gender === 'female' && o.seed % 2 === 0) drawHairpin(d, o, 'wood', { tassel: false });
  }
  drawHammer(d, o);
}

function body_beggar(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornPatch(T, cx - 12, sy + 16, 8, 7, p.accSh, p.dp, 0.85);
    ornPatch(T, cx + 4, sy + 25, 9, 8, p.innerSh, p.dp, 0.9);
    ornPatch(T, cx - 10, sy + 31, 7, 6, p.sh, p.dp, 0.8);
    line(T, cx + 10, sy + 16, cx + 12, sy + 21, '#1c1814', 1, 0.7);
    line(T, cx - 13, sy + 26, cx - 11, sy + 30, '#1c1814', 1, 0.6);
    for (let x = cx - 15; x <= cx + 15; x += 2) { px(T, x, 88, '#c9a35c'); px(T, x + 1, 89, '#8a6a3e'); px(T, x, 90, '#a07a48'); }
    rect(T, cx - 2, 87, 5, 5, '#c9a35c'); px(T, cx - 1, 88, '#f6e2ae'); px(T, cx + 1, 90, '#7c5f2e');
    px(T, cx - 7, sy + 28, '#3a3026', 0.5); px(T, cx + 8, sy + 34, '#3a3026', 0.4);
  } });
}
function front_beggar(d, o) {
  const p = o.pal;
  drawGourd(d, o, { x: o.cfg.cx + (o.child ? 18 : 23), y: o.cfg.sy + (o.child ? 28 : 30) });
  if (!o.child) drawBowl(d, o);
  drawHeadband(d, o, p.accSh);
  if (o.child) drawHairpin(d, o, 'ribbon', { color: p.accSh });
  else if (o.seed % 3 === 0 || o.age >= 40) drawStrawHat(d, o, { color: '#b99a66', ragged: true });
}

function body_prisoner(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'narrow', paint: (T) => {
    rect(T, cx - 5, sy + 22, 10, 10, '#8f332e', 0.94);
    rect(T, cx - 4, sy + 23, 8, 8, '#c9b8a0');
    rect(T, cx - 4, sy + 23, 8, 1, '#8f332e'); rect(T, cx - 4, sy + 30, 8, 1, '#8f332e'); rect(T, cx - 4, sy + 23, 1, 8, '#8f332e'); rect(T, cx + 3, sy + 23, 1, 8, '#8f332e');
    rect(T, cx - 2, sy + 25, 4, 1, '#5a332a'); rect(T, cx - 2, sy + 26, 1, 3, '#5a332a'); rect(T, cx + 1, sy + 26, 1, 3, '#5a332a'); rect(T, cx - 2, sy + 28, 4, 1, '#5a332a');
    line(T, cx - 12, sy + 16, cx - 10, sy + 22, '#403a30', 1, 0.7); line(T, cx + 11, sy + 30, cx + 12, sy + 36, '#403a30', 1, 0.6);
    px(T, cx - 8, sy + 31, '#4a4034', 0.5); px(T, cx + 7, sy + 20, '#4a4034', 0.5);
    line(T, cx - 6, sy + 14, cx - 7, sy + 20, p.sh, 1, 0.6);
  } });
}
function front_prisoner(d, o) {
  if (o.age >= 12) drawIronChain(d, o);
  drawHeadband(d, o, '#8a7a62');
  if (o.child) drawHairpin(d, o, 'ribbon', { color: '#8a7a62' });
}

/* ---------- 朝堂 / 武 ---------- */
function body_official(d, o) {
  const p = o.pal, { cx, sy, th } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', collar: 'round', paint: (T) => {
    ornCloud(T, cx - 11, sy + 12, p.acc, p.accLt, 0.55); ornCloud(T, cx + 8, sy + 14, p.acc, p.accLt, 0.5);
    line(T, cx - th + 3, 92, cx - th + 1, 95, p.acc, 1, 0.7);
    px(T, cx - th + 2, 90, p.acc, 0.7); px(T, cx + th - 2, 90, p.acc, 0.7);
    line(T, cx - 10, sy + 30, cx - 11, 94, p.sh, 1, 0.45);
    line(T, cx + 10, sy + 32, cx + 11, 94, p.dp, 1, 0.45);
  }, belt: '#2f2a24', beltY: 87, beltH: 7, buckleColor: p.acc, beltJade: true });
  drawRankBadge(d, o, p, { bg: darken(p.main, 0.34), edge: p.acc, bird: '#f2ecdc' });
}
function front_official(d, o) {
  const p = o.pal;
  if (o.child) {
    drawWusha(d, o, { wingLen: 11 });
    if (o.gender === 'female') {
      layer(d, (L) => { const { cx } = o.cfg; px(L, cx + 11, 24, '#e8cc89'); px(L, cx + 11, 25, '#c9a35c'); px(L, cx + 12, 26, '#b5442c'); }, INK);
    }
    return;
  }
  drawWusha(d, o, { wingLen: 17 });
  if (o.gender === 'female') {
    layer(d, (L) => {
      const { cx, browY } = o.cfg; const y = browY - 9;
      ellipse(L, cx + 11, y, 2.6, 2.4, '#9fc2ad'); px(L, cx + 10, y - 1, '#ffffff'); px(L, cx + 13, y + 1, '#5f7f6c');
      line(L, cx + 12, y + 2, cx + 12, y + 6, '#e8cc89', 1); px(L, cx + 12, y + 7, '#b5442c');
    }, INK);
  }
  if (o.lookKey === 'shen_yanzhou' || o.lookKey === 'shen_chongli' || o.age >= 48) {
    layer(d, (L) => {
      const { cx, sy, child } = o.cfg;
      const x = cx - (child ? 22 : 24), y = sy + 8;
      poly(L, [[x, y], [x + 5, y - 1], [x + 7, y + 22], [x + 2, y + 23]], '#efe7d2');
      line(L, x + 1, y + 1, x + 2, y + 21, '#ffffff', 1, 0.85);
      line(L, x + 5, y + 1, x + 6, y + 22, '#b9ad90', 1, 0.9);
      line(L, x, y, x + 5, y - 1, '#c9a35c', 1, 0.9); line(L, x + 2, y + 23, x + 7, y + 22, '#8a6a3e', 1, 0.9);
      px(L, x + 3, y + 8, '#b5442c'); px(L, x + 4, y + 9, '#8a6a3e');
    }, INK);
  }
}

function body_eunuch(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', collar: 'round', paint: (T) => {
    ornCloud(T, cx - 10, sy + 16, p.acc, p.accLt, 0.65); ornCloud(T, cx + 7, sy + 26, p.acc, p.accLt, 0.6);
    line(T, cx - 9, sy + 28, cx - 10, 94, p.sh, 1, 0.45);
    line(T, cx + 9, sy + 30, cx + 10, 94, p.dp, 1, 0.45);
    px(T, cx - 2, 83, '#c9a35c'); px(T, cx - 1, 84, '#f6e2ae'); px(T, cx, 84, '#7c5f2e');
  }, belt: p.accSh, beltY: 86, beltH: 6, buckleColor: p.acc, beltJade: false });
}
function front_eunuch(d, o) {
  drawWusha(d, o, { wingLen: o.child ? 4 : 6, color: '#1c2024', jade: true });
  if (!o.child) drawWhisk(d, o);
}

function body_general(d, o) {
  const p = o.pal, { cx, sy, sh, child } = o.cfg;
  if (child) {
    drawBust(d, o, { sleeve: 'mid', cape: p.acc, capeHalf: 24, capeTrim: '#e0b25a', paint: (T) => {
      for (const y of [sy + 14, sy + 20, sy + 26]) { line(T, cx - 9, y, cx + 9, y, p.sh, 1, 0.7); for (let x = cx - 7; x < cx + 8; x += 5) line(T, x, y, x, y + 2, p.dp, 1, 0.7); }
      ornCloud(T, cx - 8, sy + 30, p.acc, p.accLt, 0.8); ornCloud(T, cx + 4, sy + 34, p.acc, p.accLt, 0.7);
      line(T, cx - 10, sy + 18, cx - 11, 94, p.sh, 1, 0.4);
    }, belt: p.accSh, beltY: 87, beltH: 6, buckleColor: p.acc });
    drawFurCollar(d, o, { fur: p.fur || '#d8d2c0' }, { r: 3.8, spread: 9, y: sy + 2 });
    return;
  }
  drawBust(d, o, {
    sleeve: 'mid', collar: 'round', cape: p.acc, capeHalf: 35, capeTrim: '#c9a35c',
    paint: (T) => {
      for (const y of [sy + 12, sy + 17, sy + 22, sy + 27, sy + 32, sy + 37]) {
        line(T, cx - 19, y, cx + 19, y, p.dp, 1, 0.9);
        line(T, cx - 18, y + 1, cx + 18, y + 1, p.lt, 1, 0.55);
      }
      for (const y of [sy + 12, sy + 17, sy + 22, sy + 27, sy + 32, sy + 37]) {
        for (let x = cx - 17 + (((y - sy) / 5) % 2) * 3; x < cx + 18; x += 6) line(T, x, y, x, y + 2, p.dp, 1, 0.8);
      }
      poly(T, [[cx - sh + 1, sy + 8], [cx - sh + 12, sy + 6], [cx - sh + 12, sy + 34], [cx - sh + 1, sy + 32]], p.sh, 0.45);
      px(T, cx - 20, sy + 36, '#b5442c', 0.8); px(T, cx + 20, sy + 36, '#8f3b2e', 0.8);
      px(T, cx - 8, sy + 14, '#dfe6e6', 0.6); px(T, cx + 6, sy + 26, '#dfe6e6', 0.5);
    },
    belt: p.acc, beltY: 85, beltH: 7, buckleColor: '#e0b25a',
  });
  drawPauldrons(d, o, p, { iron: p.main, trim: '#c9a35c', big: 1.05 });
  layer(d, (L) => {
    ellipse(L, cx, sy + 22, 6.4, 6.4, '#c9a35c');
    ellipse(L, cx, sy + 22, 5.2, 5.2, p.lt);
    ellipse(L, cx - 1, sy + 21, 2.6, 2.4, p.hi, 0.9);
    ellipse(L, cx, sy + 22, 1.8, 1.8, '#c9a35c');
    px(L, cx - 1, sy + 21, '#fff0c4');
    line(L, cx - 4, sy + 26, cx + 4, sy + 26, '#7c5f2e', 1, 0.8);
  }, INK);
  drawFurCollar(d, o, { fur: p.fur || '#d2ccba' }, { r: 6.0, spread: sh - 5, y: sy + 2 });
  layerPair(d, (L) => {
    ellipse(L, cx - sh + 4, sy + 4, 3.0, 3.0, '#c9a35c');
    ellipse(L, cx - sh + 4, sy + 4, 1.5, 1.5, '#b5442c');
    px(L, cx - sh + 3, sy + 3, '#fff0c4');
  }, INK);
  drawSpear(d, o);
}
function front_general(d, o) {
  const { child } = o.cfg;
  const p = o.pal;
  if (child) {
    drawHeadband(d, o, o.flags.hairBand || p.acc);
    drawHairpin(d, o, 'ribbon', { color: p.acc });
    return;
  }
  if (o.flags.helmet === false) {
    drawCrown(d, o, { kind: o.flags.crown || 'iron' });
    drawHeadband(d, o, o.flags.hairBand || '#8f3b2e');
  } else {
    drawHelmet(d, o, { iron: p.main, trim: '#e0b25a', plume: '#b5442c' });
  }
}

function body_captain(d, o) {
  const p = o.pal, { cx, sy, sh, child } = o.cfg;
  if (child) {
    drawBust(d, o, { sleeve: 'mid', cape: p.acc, capeHalf: 24, capeTrim: '#e0b25a', paint: (T) => {
      ornCloud(T, cx - 8, sy + 22, p.acc, p.accLt, 0.8);
      line(T, cx - 9, sy + 16, cx - 10, 94, p.sh, 1, 0.45);
      for (const y of [sy + 18, sy + 26]) { px(T, cx - 2, y, '#c9a35c'); px(T, cx + 2, y, '#c9a35c'); }
    }, belt: p.acc, beltY: 87, beltH: 6, buckleColor: '#e0b25a' });
    return;
  }
  drawBust(d, o, {
    sleeve: 'mid', cape: (p.cape || p.acc), capeHalf: 29, capeTrim: '#c9a35c',
    paint: (T) => {
      poly(T, [[cx - 18, sy + 12], [cx + 18, sy + 12], [cx + 19, sy + 38], [cx - 19, sy + 38]], p.sh, 0.72);
      for (const y of [sy + 15, sy + 21, sy + 27, sy + 33]) { line(T, cx - 17, y, cx + 17, y, p.dp, 1, 0.85); line(T, cx - 16, y + 1, cx + 16, y + 1, p.lt, 1, 0.5); }
      line(T, cx - 12, sy + 10, cx - 13, sy + 38, '#3a2c22', 2, 0.9); line(T, cx + 12, sy + 10, cx + 13, sy + 38, '#3a2c22', 2, 0.9);
      for (const [x, y] of [[cx - 10, sy + 18], [cx + 10, sy + 18], [cx - 10, sy + 30], [cx + 10, sy + 30]]) { px(T, x, y, '#f0d795'); px(T, x + 1, y + 1, '#7c5f2e'); }
      line(T, cx - sh + 2, sy + 8, cx - sh + 5, sy + 18, p.acc, 2, 0.8);
      line(T, cx + sh - 2, sy + 8, cx + sh - 5, sy + 18, p.acc, 2, 0.8);
    },
    belt: '#3a2c22', beltY: 86, beltH: 7, buckleColor: '#e0b25a',
  });
  drawPauldrons(d, o, p, { iron: '#4a4038', trim: '#c9a35c', big: 0.72 });
  layerPair(d, (L) => {
    poly(L, [[cx - sh + 1, sy - 3], [cx - sh - 7, sy + 3], [cx - sh - 9, sy + 16], [cx - sh - 2, sy + 19], [cx - sh + 4, sy + 10]], p.acc);
    line(L, cx - sh, sy - 1, cx - sh - 8, sy + 6, lighten(p.acc, 0.35), 1, 0.9);
    line(L, cx - sh - 8, sy + 6, cx - sh - 8, sy + 15, p.accSh, 1, 0.85);
    line(L, cx - sh - 8, sy + 15, cx - sh - 2, sy + 18, '#c9a35c', 1, 0.9);
  }, INK);
  drawSaberHilt(d, o);
}
function front_captain(d, o) {
  const { child } = o.cfg;
  const band = o.flags.hairBand || o.flags.headband || o.pal.acc;
  if (child) { drawHeadband(d, o, band); drawHairpin(d, o, 'ribbon', { color: band }); return; }
  if (o.gender === 'female') {
    drawHeadband(d, o, band);
    layer(d, (L) => { const { cx } = o.cfg; ellipse(L, cx + 12, 23, 3.0, 2.6, '#c9a35c'); px(L, cx + 11, 22, '#fff0c4'); px(L, cx + 13, 24, '#7c5f2e'); }, INK);
  } else {
    drawWuguan(d, o, { color: '#1c2024' });
  }
}

function body_guard(d, o) {
  const p = o.pal, { cx, sy, child } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    poly(T, [[cx - 15, sy + 8], [cx + 15, sy + 8], [cx + 16, sy + 26], [cx - 16, sy + 26]], p.sh, 0.55);
    line(T, cx - 14, sy + 9, cx + 14, sy + 9, p.dp, 1, 0.8);
    line(T, cx - 14, sy + 26, cx + 14, sy + 26, p.dp, 1, 0.8);
    line(T, cx - 15, sy + 8, cx - 10, sy + 26, '#3a2c22', 2, 0.85); line(T, cx + 15, sy + 8, cx + 10, sy + 26, '#3a2c22', 2, 0.85);
    for (const y of [sy + 14, sy + 20]) { px(T, cx - 6, y, '#f0d795'); px(T, cx + 6, y, '#f0d795'); }
    ornCloud(T, cx - 9, sy + 30, p.acc, p.accLt, 0.75);
    line(T, cx - 10, sy + 30, cx - 11, 94, p.sh, 1, 0.45);
  }, belt: p.acc, beltY: 87, beltH: 6, buckleColor: '#e0b25a' });
  if (!child) drawSaberHilt(d, o);
}
function front_guard(d, o) {
  const p = o.pal;
  if (o.child) { drawHeadband(d, o, p.acc); drawHairpin(d, o, 'ribbon', { color: p.acc }); return; }
  if (o.flags.headband) { drawHeadband(d, o, o.flags.headband); drawHairpin(d, o, 'wood', { tassel: false }); return; }
  if (o.gender === 'female') { drawHeadband(d, o, o.flags.hairBand || p.acc); drawHairpin(d, o, 'wood', { tassel: false }); }
  else drawRoundCap(d, o, { color: '#3a352e', gold: false, band: p.acc });
}

/* ---------- 江湖 ---------- */
function body_sect(d, o) {
  const p = o.pal, { cx, sy, th } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornSword(T, cx - 10, sy + 18, p.acc, p.accLt, 0.95);
    ornCloud(T, cx + 6, sy + 20, p.acc, p.accLt, 0.8);
    ornCloud(T, cx - 4, sy + 32, p.acc, p.accLt, 0.65);
    px(T, cx + 9, sy + 30, p.acc, 0.8); px(T, cx + 10, sy + 31, p.acc, 0.8); px(T, cx + 11, sy + 32, p.acc, 0.8); px(T, cx + 12, sy + 32, p.acc, 0.6);
    line(T, cx - 10, sy + 26, cx - 11, 94, p.sh, 1, 0.45);
    line(T, cx + 10, sy + 28, cx + 11, 94, p.dp, 1, 0.45);
    px(T, cx - th + 6, sy + 34, '#b5442c', 0.9); px(T, cx - th + 6, sy + 36, '#b5442c', 0.8); px(T, cx - th + 6, sy + 38, '#7c2a2c', 0.8);
  }, belt: p.acc, beltY: 86, beltH: 7, buckleColor: '#e6f4e8' });
  drawJadePendant(d, o, { x: cx - 18, y: sy + 26 });
}
function front_sect(d, o) {
  const p = o.pal;
  const band = o.flags.hairBand || p.acc;
  if (o.child) { drawHairpin(d, o, 'ribbon', { color: band }); drawHeadband(d, o, band); return; }
  if (o.lookKey === 'gu_qinglan') { drawHairpin(d, o, 'jade'); drawHeadband(d, o, band); return; }
  if (o.lookKey === 'ye_hongxiao') { drawHairpin(d, o, 'ribbon', { color: band }); drawHeadband(d, o, band); return; }
  if (o.gender === 'female') { drawHairpin(d, o, o.flags.pin || 'jade'); drawHeadband(d, o, band); }
  else { drawHeadband(d, o, band); drawHairpin(d, o, o.flags.pin || 'jade'); }
}

function body_disciple(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornCloud(T, cx - 8, sy + 22, p.acc, p.accLt, 0.75);
    ornSword(T, cx + 8, sy + 20, p.acc, p.accLt, 0.65);
    line(T, cx - 9, sy + 16, cx - 10, 94, p.sh, 1, 0.45);
    line(T, cx + 9, sy + 18, cx + 10, 94, p.dp, 1, 0.45);
    px(T, cx - 9, sy + 30, p.acc, 0.6); px(T, cx - 8, sy + 31, p.acc, 0.6);
  }, belt: p.acc, beltY: 87, beltH: 6, buckleColor: '#e6f4e8' });
}
function front_disciple(d, o) {
  const p = o.pal;
  if (o.child) { drawHairpin(d, o, 'ribbon', { color: p.acc }); drawHeadband(d, o, p.acc); }
  else if (o.gender === 'female') { drawHairpin(d, o, o.flags.pin || 'wood'); drawHeadband(d, o, p.acc); }
  else { drawHeadband(d, o, p.acc); drawHairpin(d, o, 'wood', { tassel: false }); }
}

function body_sect_leader(d, o) {
  const p = o.pal, { cx, sy, th } = o.cfg;
  const gold = p.gold || p.acc;
  drawBust(d, o, {
    sleeve: 'large', cape: p.sh, capeHalf: 35, capeTrim: gold,
    paint: (T) => {
      ornCloud(T, cx - 14, sy + 18, p.acc, p.accLt, 0.95); ornCloud(T, cx + 10, sy + 18, p.acc, p.accLt, 0.9);
      ornCloud(T, cx - 8, sy + 30, p.acc, p.accLt, 0.85); ornCloud(T, cx + 8, sy + 30, p.acc, p.accLt, 0.8);
      line(T, cx, sy + 18, cx, sy + 34, p.acc, 1, 0.9);
      px(T, cx - 1, sy + 16, p.accLt); px(T, cx + 1, sy + 16, p.accLt);
      line(T, cx - 5, sy + 22, cx + 5, sy + 22, p.acc, 1, 0.9); line(T, cx - 3, sy + 26, cx + 3, sy + 26, p.acc, 1, 0.85);
      line(T, cx - th - 6, sy + 34, cx - th - 7, 94, p.acc, 2, 0.8); line(T, cx + th + 6, sy + 34, cx + th + 7, 94, p.acc, 2, 0.75);
      line(T, cx - th + 3, sy + 24, cx - th + 2, 94, p.sh, 1, 0.5); line(T, cx + th - 3, sy + 24, cx + th - 2, 94, p.dp, 1, 0.5);
      ornWave(T, cx - 12, 90, p.acc, 0.8); ornWave(T, cx + 2, 90, p.acc, 0.75);
    },
    belt: p.acc, beltY: 84, beltH: 8, buckleColor: gold, beltJade: true,
  });
  drawJadePendant(d, o, { x: cx + 20, y: sy + 22 });
  layerPair(d, (L) => {
    ellipse(L, cx - o.cfg.sh + 3, sy + 4, 3.2, 3.2, p.acc);
    ellipse(L, cx - o.cfg.sh + 3, sy + 4, 1.7, 1.7, '#b5442c');
    px(L, cx - o.cfg.sh + 2, sy + 3, '#fff0c4');
  }, INK);
}
function front_sect_leader(d, o) {
  const p = o.pal;
  const kind = o.flags.crown || (o.gender === 'female' ? 'jade' : 'gold');
  drawCrown(d, o, { kind });
  if (o.gender === 'female') drawPibo(d, o, p.acc, { trim: p.gold || '#e0b25a' });
  if (o.lookKey === 'gu_qinglan') drawHeadband(d, o, '#7fa9a2');
}

function body_doctor(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornCloud(T, cx - 10, sy + 18, p.acc, p.accLt, 0.8);
    for (const [x, y] of [[cx - 8, sy + 28], [cx - 7, sy + 29], [cx - 6, sy + 30], [cx - 9, sy + 30], [cx - 8, sy + 31]]) px(T, x, y, p.acc, 0.85);
    px(T, cx + 8, sy + 34, p.acc, 0.8); px(T, cx + 9, sy + 35, p.acc, 0.8);
    line(T, cx - 9, sy + 22, cx - 10, 94, p.sh, 1, 0.45);
    line(T, cx + 9, sy + 20, cx + 10, 94, p.dp, 1, 0.45);
  }, belt: p.acc, beltY: 87, beltH: 6, buckleColor: '#e6f4e8' });
}
function front_doctor(d, o) {
  const p = o.pal;
  drawMedicineBag(d, o, { color: '#3f5a46', trim: '#c9a35c' });
  drawGourd(d, o, { x: o.cfg.cx + (o.child ? 17 : 23), y: o.cfg.sy + (o.child ? 30 : 32) });
  if (o.child) { drawHairpin(d, o, 'ribbon', { color: p.acc }); drawHeadband(d, o, p.acc); }
  else if (o.gender === 'female') { drawHairpin(d, o, o.flags.pin || 'silver'); if (o.lookKey !== 'su_wantang') drawHeadband(d, o, p.acc); }
  else { drawHeadband(d, o, p.acc); drawHairpin(d, o, o.flags.pin || 'wood'); }
}

function body_storyteller(d, o) {
  const p = o.pal, { cx, sy } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    ornCloud(T, cx - 10, sy + 18, p.acc, p.accLt, 0.8);
    line(T, cx - 8, sy + 28, cx - 5, sy + 38, p.acc, 1, 0.85); px(T, cx - 9, sy + 27, p.acc, 0.9); px(T, cx - 3, sy + 34, p.acc, 0.8); px(T, cx - 4, sy + 36, p.acc, 0.8);
    line(T, cx - 9, sy + 20, cx - 10, 94, p.sh, 1, 0.45);
    line(T, cx + 9, sy + 22, cx + 10, 94, p.dp, 1, 0.45);
    rect(T, cx - 14, 89, 7, 4, '#5a4030'); rect(T, cx - 14, 89, 7, 1, '#a07a48');
  }, belt: p.acc, beltY: 86, beltH: 6, buckleColor: '#e6f4e8' });
}
function front_storyteller(d, o) {
  const p = o.pal;
  drawFanAt(d, o, o.cfg.cx + (o.child ? 11 : 15), o.cfg.sy + (o.child ? 30 : 32), o.child ? 10 : (o.lookKey === 'liu_jinghong' ? 14 : 12.5));
  if (o.child) {
    if (o.gender === 'female') drawHairpin(d, o, 'ribbon', { color: p.acc });
    else drawFangjin(d, o, { color: p.accSh });
  } else if (o.gender === 'female') {
    drawHairpin(d, o, o.flags.pin || 'ribbon');
    drawHeadband(d, o, p.acc);
  } else if (o.lookKey === 'liu_jinghong' || o.flags.hairBand) {
    drawHeadband(d, o, o.flags.hairBand || p.acc);
  } else {
    drawFangjin(d, o, { color: p.accSh });
  }
}

function body_assassin(d, o) {
  const p = o.pal, { cx, sy, child } = o.cfg;
  drawBust(d, o, { sleeve: 'narrow', cape: p.dp || '#1a2025', capeHalf: child ? 24 : 28, capeTrim: false, paint: (T) => {
    for (const [x, y] of [[cx - 10, sy + 18], [cx - 9, sy + 19], [cx - 8, sy + 20], [cx - 7, sy + 19], [cx - 6, sy + 18]]) px(T, x, y, p.lt, 0.65);
    for (const [x, y] of [[cx + 6, sy + 22], [cx + 7, sy + 23], [cx + 8, sy + 24], [cx + 9, sy + 23], [cx + 10, sy + 22]]) px(T, x, y, p.lt, 0.6);
    ornWave(T, cx - 8, sy + 30, p.acc, 0.55); ornWave(T, cx + 1, sy + 36, p.acc, 0.5);
    line(T, cx - 12, sy + 10, cx + 8, sy + 38, '#0e1114', 2, 0.9); line(T, cx - 12, sy + 10, cx + 8, sy + 38, p.lt, 1, 0.5);
    ellipse(T, cx - 2, sy + 24, 2.0, 2.0, '#c9cdd0'); px(T, cx - 3, sy + 23, '#ffffff'); px(T, cx - 1, sy + 25, '#7c858a');
    line(T, cx + 13, sy + 19, cx + 16, sy + 30, '#3a2e26', 2); px(T, cx + 16, sy + 31, '#c9a35c');
    line(T, cx - 10, sy + 22, cx - 11, 94, p.sh, 1, 0.5);
  }, belt: p.acc, beltY: 86, beltH: 5, buckleColor: '#c9cdd0' });
  drawDagger(d, o);
}
function front_assassin(d, o) {
  const isBai = o.lookKey === 'bai_hemian';
  if (o.child) { drawHairpin(d, o, 'ribbon', { color: o.pal.acc }); drawHeadband(d, o, '#4a3a32'); return; }
  if (isBai) { drawFeather(d, o); drawHeadband(d, o, '#b9c6c8'); }
  else drawHeadband(d, o, o.flags.hairBand || '#7c2a2c');
}

function body_northerner(d, o) {
  const p = o.pal, { cx, sy, sh, child } = o.cfg;
  drawBust(d, o, { sleeve: 'mid', paint: (T) => {
    for (let i = 0; i < 4; i++) {
      const x = cx - 14 + i * 8, y = sy + 22 + (i % 2) * 2;
      px(T, x + 2, y, p.acc, 0.95); px(T, x + 1, y + 1, p.acc, 0.9); px(T, x + 3, y + 1, p.acc, 0.9); px(T, x, y + 2, p.acc, 0.85); px(T, x + 4, y + 2, p.acc, 0.85); px(T, x + 1, y + 3, p.acc, 0.8); px(T, x + 3, y + 3, p.acc, 0.8); px(T, x + 2, y + 4, p.acc, 0.8);
      px(T, x + 2, y + 1, p.accLt, 0.8);
    }
    for (let x = cx - 13; x <= cx + 13; x += 4) { px(T, x, sy + 30, p.acc, 0.7); px(T, x + 1, sy + 31, p.acc, 0.7); px(T, x + 2, sy + 32, p.acc, 0.65); }
    line(T, cx - 9, sy + 20, cx - 10, 94, p.sh, 1, 0.45);
    line(T, cx + 9, sy + 22, cx + 10, 94, p.dp, 1, 0.45);
    for (let i = 0; i < 6; i++) { const t = i / 5; px(T, Math.round(cx - 12 + t * 8), Math.round(sy + 14 + t * 20), p.fur || '#e6e0d0', 0.9); px(T, Math.round(cx - 13 + t * 8), Math.round(sy + 15 + t * 20), darken(p.fur || '#e6e0d0', 0.25), 0.8); }
  }, belt: '#6b4a30', beltY: 85, beltH: 8, buckleColor: '#c9a35c' });
  drawFurCollar(d, o, { fur: p.fur || '#e2dccb' }, { r: child ? 4.6 : 6.4, spread: (child ? 10 : sh - 4), y: sy + 2 });
  layerPair(d, (L) => {
    const { arm } = bodyHalf(o.cfg, 'mid');
    ellipse(L, cx - arm + 2, 93, 5, 4.2, p.fur || '#e6e0d0');
    ellipse(L, cx - arm + 2, 94, 4.4, 3.2, darken(p.fur || '#e6e0d0', 0.22), 0.7);
    px(L, cx - arm, 91, '#ffffff', 0.6);
  }, INK);
  layer(d, (L) => {
    for (const [dx, col] of [[-6, '#c9a35c'], [-3, '#e9e2d0'], [0, '#b5442c'], [3, '#e9e2d0'], [6, '#c9a35c']]) { px(L, cx + dx, sy + 12, col); px(L, cx + dx, sy + 13, darken(col, 0.35)); }
  }, INK);
}
function front_northerner(d, o) {
  const p = o.pal;
  const bead = o.flags.braidBead || '#c9a35c';
  if (o.child) {
    drawHeadband(d, o, '#6b4a30');
    if (o.gender === 'female') drawHairpin(d, o, 'ribbon', { color: p.acc });
    layer(d, (L) => { const { cx, browY } = o.cfg; px(L, cx - 12, browY - 5, bead); px(L, cx + 12, browY - 5, bead); }, INK);
  } else {
    drawHeadband(d, o, '#6b4a30');
    layer(d, (L) => {
      const { cx, browY } = o.cfg; const y = browY - 6;
      ellipse(L, cx, y, 3.2, 2.8, bead); ellipse(L, cx, y, 1.6, 1.3, '#b5442c'); px(L, cx - 1, y - 1, '#fff0c4');
      px(L, cx - 14, y + 1, bead); px(L, cx + 14, y + 1, bead);
    }, INK);
  }
}

function body_noble(d, o) {
  const p = o.pal, { cx, sy, th } = o.cfg;
  const gold = p.gold || p.acc;
  drawBust(d, o, { sleeve: 'wide', paint: (T) => {
    ornCloud(T, cx - 12, sy + 18, p.acc, p.accLt, 0.95); ornCloud(T, cx + 8, sy + 18, p.acc, p.accLt, 0.9);
    ornCloud(T, cx - 8, sy + 30, p.acc, p.accLt, 0.85); ornCloud(T, cx + 9, sy + 32, p.acc, p.accLt, 0.8);
    ornFlower(T, cx - 14, sy + 30, p.acc, p.accLt, 0.85);
    line(T, cx - th - 5, sy + 34, cx - th - 6, 94, p.acc, 2, 0.75); line(T, cx + th + 5, sy + 34, cx + th + 6, 94, p.acc, 2, 0.7);
    line(T, cx - 10, sy + 26, cx - 11, 94, p.sh, 1, 0.5); line(T, cx + 10, sy + 28, cx + 11, 94, p.dp, 1, 0.5);
    ornWave(T, cx - 12, 89, p.acc, 0.8);
  }, belt: p.acc, beltY: 85, beltH: 7, buckleColor: gold, beltJade: true });
  drawJadePendant(d, o, { x: cx + 20, y: sy + 22 });
}
function front_noble(d, o) {
  const p = o.pal;
  const pin = o.flags.pin || 'gold';
  if (o.child) {
    drawLongLock(d, o);
    if (o.gender === 'female') { drawHairpin(d, o, 'pearl'); drawHairpin(d, o, 'ribbon', { color: p.acc }); }
    else drawCrown(d, o, { kind: o.flags.crown || 'jade' });
    return;
  }
  if (o.gender === 'female') {
    drawHairpin(d, o, pin);
    drawPibo(d, o, p.acc, { trim: p.gold || '#c9a35c' });
  } else {
    drawCrown(d, o, { kind: o.flags.crown || 'jade' });
    if (o.flags.pin) drawHairpin(d, o, o.flags.pin, { tassel: false });
  }
  if (o.flags.pearl) drawPearlNecklace(d, o);
}

function body_royal(d, o) {
  const p = o.pal, { cx, sy, th, child } = o.cfg;
  const gold = p.gold || p.acc;
  drawBust(d, o, { sleeve: 'wide', cape: p.accSh || p.sh, capeHalf: child ? 26 : 31, capeTrim: gold, paint: (T) => {
    if (o.gender === 'female') {
      ornPhoenix(T, cx - 12, sy + 18, p.acc, p.accLt, '#b5442c', '#f4efe2');
      ornCloud(T, cx + 9, sy + 20, p.acc, p.accLt, 0.9); ornCloud(T, cx + 7, sy + 32, p.acc, p.accLt, 0.8);
      ornFlower(T, cx - 13, sy + 32, p.acc, p.accLt, 0.85);
    } else {
      ornDragon(T, cx - 14, sy + 18, p.acc, p.accLt, '#b5442c');
      ornCloud(T, cx + 9, sy + 28, p.acc, p.accLt, 0.9);
    }
    line(T, cx - th - 5, sy + 34, cx - th - 6, 94, p.acc, 2, 0.75); line(T, cx + th + 5, sy + 34, cx + th + 6, 94, p.acc, 2, 0.7);
    ornWave(T, cx - 12, 89, p.acc, 0.8);
    line(T, cx - 10, sy + 28, cx - 11, 94, p.sh, 1, 0.5); line(T, cx + 10, sy + 30, cx + 11, 94, p.dp, 1, 0.5);
  }, belt: p.acc, beltY: 85, beltH: 7, buckleColor: gold, beltJade: true });
  drawJadePendant(d, o, { x: cx + 20, y: sy + 22 });
}
function front_royal(d, o) {
  const p = o.pal;
  const gold = p.gold || p.acc;
  if (o.child) {
    drawLongLock(d, o);
    if (o.gender === 'female') { drawHairpin(d, o, 'pearl'); drawHairpin(d, o, 'ribbon', { color: gold }); drawPibo(d, o, p.acc, { trim: gold }); }
    else drawCrown(d, o, { kind: o.flags.crown || 'gold' });
    return;
  }
  if (o.gender === 'female') {
    drawHairpin(d, o, o.flags.pin || 'gold');
    drawPibo(d, o, p.acc, { trim: gold });
    if (o.flags.pearl) drawPearlNecklace(d, o);
  } else {
    drawCrown(d, o, { kind: o.flags.crown || 'gold' });
  }
}

function body_emperor(d, o) {
  const p = o.pal, { cx, sy, th, child } = o.cfg;
  const gold = p.gold || '#e0b25a';
  const dc = '#8a3628', dl = '#f6e2ae', dr = '#fff0c4';
  drawBust(d, o, {
    sleeve: 'large', cape: p.acc, capeHalf: child ? 28 : 35, capeTrim: gold,
    paint: (T) => {
      // 云纹（暗金）
      ornCloud(T, cx + 11, sy + 14, '#7a4a26', '#f0d795', 0.9); ornCloud(T, cx + 12, sy + 28, '#7a4a26', '#f0d795', 0.85);
      ornCloud(T, cx - 16, sy + 27, '#7a4a26', '#f0d795', 0.8);
      if (o.gender === 'female') {
        ornPhoenix(T, cx - 13, sy + 17, dc, dl, dr, '#f4efe2');
        ornDragon(T, cx - 4, sy + 29, dc, dl, dr);
      } else {
        ornDragon(T, cx - 13, sy + 16, dc, dl, dr);
        ornDragon(T, cx - 8, sy + 29, dc, dl, dr);
      }
      // 海水江崖
      for (let x = cx - 18; x <= cx + 16; x += 4) { line(T, x, 91, x + 2, 89, '#5a6a5a', 1, 0.9); line(T, x, 93, x + 3, 91, gold, 1, 0.8); }
      for (let x = cx - 15; x <= cx + 13; x += 6) line(T, x, 94, x + 2, 92, gold, 1, 0.85);
      line(T, cx - th - 5, sy + 34, cx - th - 6, 94, p.acc, 2, 0.8); line(T, cx + th + 5, sy + 34, cx + th + 6, 94, p.acc, 2, 0.75);
      line(T, cx - 10, sy + 28, cx - 11, 94, p.sh, 1, 0.45); line(T, cx + 10, sy + 30, cx + 11, 94, p.dp, 1, 0.45);
      // 金线滚边
      for (let i = 0; i < 7; i++) { const t = i / 6; px(T, Math.round(cx + th + 2 - t * 5), Math.round(sy + 36 + t * 24), gold, 0.9); px(T, Math.round(cx - th - 2 + t * 5), Math.round(sy + 36 + t * 24), '#fff0c4', 0.8); }
    },
    belt: p.acc, beltY: 84, beltH: 8, buckleColor: gold, beltJade: true,
  });
  drawJadePendant(d, o, { x: cx + 20, y: sy + 20 });
}
function front_emperor(d, o) {
  if (o.child) {
    if (o.gender === 'female') { drawFengguan(d, o, { gold: '#e0b25a' }); drawLongLock(d, o); }
    else { drawMianGuan(d, o); drawLongLock(d, o); }
    return;
  }
  if (o.gender === 'female') drawFengguan(d, o, { gold: '#e0b25a' });
  else drawMianGuan(d, o);
}

function body_empress(d, o) {
  const p = o.pal, { cx, sy, th, child } = o.cfg;
  const gold = p.gold || '#e0b25a';
  drawBust(d, o, {
    sleeve: 'large', cape: p.sh, capeHalf: child ? 28 : 35, capeTrim: gold,
    paint: (T) => {
      ornPhoenix(T, cx - 6, sy + 23, gold, '#fff4cf', '#c95a40', '#f4efe2');
      ornPhoenix(T, cx - 3, sy + 12, gold, '#fff4cf', '#c95a40', '#f4efe2');
      ornCloud(T, cx + 11, sy + 16, gold, '#fff4cf', 0.9); ornCloud(T, cx + 10, sy + 31, gold, '#fff4cf', 0.85);
      ornFlower(T, cx - 15, sy + 31, gold, '#fff4cf', 0.85);
      for (let x = cx - 16; x <= cx + 16; x += 4) { line(T, x, 91, x + 2, 89, p.acc, 1, 0.85); line(T, x, 93, x + 3, 91, p.accLt, 1, 0.7); }
      line(T, cx - th - 5, sy + 34, cx - th - 6, 94, p.acc, 2, 0.85); line(T, cx + th + 5, sy + 34, cx + th + 6, 94, p.acc, 2, 0.8);
      line(T, cx - 10, sy + 28, cx - 11, 94, p.sh, 1, 0.5); line(T, cx + 10, sy + 30, cx + 11, 94, p.dp, 1, 0.5);
    },
    belt: p.acc, beltY: 84, beltH: 8, buckleColor: gold, beltJade: true,
  });
  drawXiaPei(d, o, p, { color: p.acc, edge: '#fff0c4' });
  drawJadePendant(d, o, { x: cx - 20, y: sy + 22 });
}
function front_empress(d, o) {
  if (o.child) {
    drawFengguan(d, o, { gold: '#e0b25a' });
    drawLongLock(d, o);
    return;
  }
  if (o.gender === 'male') {
    drawCrown(d, o, { kind: o.flags.crown || 'gold' });
    drawPearlNecklace(d, o);
  } else {
    drawFengguan(d, o, { gold: '#e0b25a' });
    if (o.flags.pearl || o.age >= 30) drawPearlNecklace(d, o);
  }
}

function body_taoist(d, o) {
  const p = o.pal, { cx, sy, th } = o.cfg;
  drawBust(d, o, { sleeve: 'wide', paint: (T) => {
    ornCloud(T, cx - 12, sy + 18, p.acc, p.accLt, 0.8); ornCloud(T, cx + 9, sy + 20, p.acc, p.accLt, 0.8);
    // 太极小圆
    ellipse(T, cx - 4, sy + 30, 5.6, 5.6, p.acc, 0.9);
    ellipse(T, cx - 4, sy + 30, 4.6, 4.6, '#f3f0e4', 0.95);
    ellipse(T, cx - 4, sy + 28, 2.2, 2.2, p.sh, 0.95);
    ellipse(T, cx - 4, sy + 32, 2.2, 2.2, p.acc, 0.9);
    px(T, cx - 4, sy + 28, '#f3f0e4'); px(T, cx - 4, sy + 32, p.sh);
    line(T, cx - th - 5, sy + 34, cx - th - 6, 94, p.acc, 1, 0.7); line(T, cx + th + 5, sy + 34, cx + th + 6, 94, p.acc, 1, 0.65);
    line(T, cx - 10, sy + 28, cx - 11, 94, p.sh, 1, 0.45); line(T, cx + 10, sy + 30, cx + 11, 94, p.dp, 1, 0.45);
  }, belt: p.acc, beltY: 86, beltH: 6, buckleColor: '#e6f4e8' });
}
function front_taoist(d, o) {
  drawTaoistCrown(d, o, { color: o.pal.ink || '#2f3a40' });
  if (!o.child) { drawBeads(d, o, '#6b4a30'); drawWhisk(d, o); }
  else drawHairpin(d, o, 'ribbon', { color: o.pal.acc });
}

function body_performer(d, o) {
  const p = o.pal, { cx, sy, th } = o.cfg;
  drawBust(d, o, { sleeve: 'wide', paint: (T) => {
    ornFlower(T, cx - 13, sy + 19, p.acc, p.accLt, 0.95); ornFlower(T, cx - 10, sy + 28, p.acc, p.accLt, 0.9); ornFlower(T, cx - 14, sy + 34, p.acc, p.accLt, 0.8);
    ornCloud(T, cx + 8, sy + 19, p.acc, p.accLt, 0.85); ornCloud(T, cx + 9, sy + 31, p.acc, p.accLt, 0.75);
    line(T, cx - 13, sy + 23, cx - 9, sy + 30, p.acc, 1, 0.8); line(T, cx - 9, sy + 30, cx - 13, sy + 37, p.acc, 1, 0.75);
    line(T, cx - th - 5, sy + 34, cx - th - 6, 94, p.acc, 2, 0.7); line(T, cx + th + 5, sy + 34, cx + th + 6, 94, p.acc, 2, 0.65);
    line(T, cx - 10, sy + 28, cx - 11, 94, p.sh, 1, 0.45);
  }, belt: p.acc, beltY: 86, beltH: 5, buckleColor: '#e8cc89' });
}
function front_performer(d, o) {
  const p = o.pal;
  if (o.flags.pin) drawHairpin(d, o, o.flags.pin);
  else if (o.gender === 'female') drawHairpin(d, o, 'gold');
  else drawHairpin(d, o, 'wood');
  if (o.gender === 'female' && !o.child) drawPibo(d, o, p.acc, { trim: p.gold || '#c9a35c' });
  if (o.child) { drawHairpin(d, o, 'ribbon', { color: p.acc }); drawRoundFan(d, o); return; }
  if (o.lookKey === 'yun_hengwu' || o.seed % 2 === 0) drawPipa(d, o);
  else drawRoundFan(d, o);
}

/* ---------- 背面道具 / 分发 ---------- */
function drawBackProps(d, o) {
  const { key, child } = o;
  if (key === 'sect') {
    if (!child) drawSwordBack(d, o, { len: 10, guard: '#c9a35c', hilt: '#2f3a44', wrap: '#6b5a3a', tassel: o.lookKey === 'ye_hongxiao' ? '#b5442c' : '#7fa9a2' });
  } else if (key === 'sect_leader') {
    if (!child) drawSwordBack(d, o, { len: 11, guard: '#e0b25a', hilt: '#2f3a44', wrap: '#6b5a3a', tassel: '#e0b25a' });
  } else if (key === 'disciple') {
    if (!child) drawSwordBack(d, o, { len: 9, guard: '#8a6a45', hilt: '#8a6a45', wrap: '#c9a26b', tassel: null });
  } else if (key === 'northerner') {
    drawArrows(d, o);
  }
}

const BODY_FN = {
  commoner: body_commoner, farmer: body_farmer, scholar: body_scholar, merchant: body_merchant, boatman: body_boatman,
  craftsman: body_craftsman, beggar: body_beggar, prisoner: body_prisoner,
  official: body_official, eunuch: body_eunuch, general: body_general, captain: body_captain, guard: body_guard,
  sect: body_sect, disciple: body_disciple, sect_leader: body_sect_leader, doctor: body_doctor, storyteller: body_storyteller,
  assassin: body_assassin, northerner: body_northerner, noble: body_noble, royal: body_royal, emperor: body_emperor,
  empress: body_empress, taoist: body_taoist, performer: body_performer,
};
const FRONT_FN = {
  commoner: front_commoner, farmer: front_farmer, scholar: front_scholar, merchant: front_merchant, boatman: front_boatman,
  craftsman: front_craftsman, beggar: front_beggar, prisoner: front_prisoner,
  official: front_official, eunuch: front_eunuch, general: front_general, captain: front_captain, guard: front_guard,
  sect: front_sect, disciple: front_disciple, sect_leader: front_sect_leader, doctor: front_doctor, storyteller: front_storyteller,
  assassin: front_assassin, northerner: front_northerner, noble: front_noble, royal: front_royal, emperor: front_emperor,
  empress: front_empress, taoist: front_taoist, performer: front_performer,
};




/* ==========================================================================
 * 9. 渲染管线 / 缓存 / 对外 API
 * ========================================================================== */

function buildPixels(o) {
  const d = new Uint8ClampedArray(W * H * 4);
  drawBackProps(d, o);
  const bodyFn = BODY_FN[o.key] || BODY_FN.commoner;
  bodyFn(d, o);
  drawHead(d, o);
  drawHairFront(d, o);
  const frontFn = FRONT_FN[o.key] || FRONT_FN.commoner;
  frontFn(d, o);
  const isBai = o.lookKey === 'bai_hemian';
  if (o.flags.mask) drawFaceMask(d, o, { color: isBai ? '#1b2026' : '#20262c', trim: isBai ? '#cfd6d6' : o.pal.acc, silver: isBai });
  if (o.flags.veil) drawVeil(d, o);
  return { o, d };
}

const _cache = new Map();
const _CACHE_MAX = 400;

function getPortraitCanvas(npc, opts = {}) {
  const o = resolveNpc(npc);
  if (opts.cache === false) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const { d } = buildPixels(o);
    const img = ctx.createImageData(W, H);
    img.data.set(d);
    ctx.putImageData(img, 0, 0);
    return c;
  }
  const hit = _cache.get(o.cacheKey);
  if (hit) { _cache.delete(o.cacheKey); _cache.set(o.cacheKey, hit); return hit; }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const { d } = buildPixels(o);
  const img = ctx.createImageData(W, H);
  img.data.set(d);
  ctx.putImageData(img, 0, 0);
  _cache.set(o.cacheKey, c);
  if (_cache.size > _CACHE_MAX) { const k = _cache.keys().next().value; _cache.delete(k); }
  return c;
}

/**
 * 在给定 ctx 的 (0,0) 绘制 96×96 透明底头像（不改变 canvas 尺寸）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} npc getNpcView 或原 npc
 * @param {{scale?:number, cache?:boolean}} [opts]
 */
export function drawNpcPortrait(ctx, npc, opts = {}) {
  if (!ctx || typeof ctx.drawImage !== 'function') return null;
  try {
    if (typeof document === 'undefined') return null;
    const c = getPortraitCanvas(npc, opts);
    if (!c) return null;
    const scale = Math.max(1, Math.floor(Number(opts.scale) || 1));
    ctx.imageSmoothingEnabled = false;
    if (scale === 1) ctx.drawImage(c, 0, 0);
    else ctx.drawImage(c, 0, 0, W, H, 0, 0, W * scale, H * scale);
    return c;
  } catch (e) {
    try { console.warn('[wuxia/portraits] drawNpcPortrait failed:', e); } catch (_) { /* ignore */ }
    return null;
  }
}

/**
 * 把 canvas 设为 96×96 并绘制头像（UI 卡片头像标准入口）。
 * opts.background: 可选底色（如 '#1b2025'），默认透明。
 * @param {HTMLCanvasElement} canvas
 * @param {object} npc
 * @param {{background?:string, cache?:boolean}} [opts]
 */
export function renderNpcPortrait(canvas, npc, opts = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try {
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    if (opts.background) { ctx.fillStyle = opts.background; ctx.fillRect(0, 0, W, H); }
    ctx.drawImage(getPortraitCanvas(npc, opts), 0, 0);
    return canvas;
  } catch (e) {
    try { console.warn('[wuxia/portraits] renderNpcPortrait failed:', e); } catch (_) { /* ignore */ }
    return null;
  }
}

/**
 * 调试/测试：返回解析后的头像模型（不改动状态）。
 */
export function getPortraitModel(npc) {
  const o = resolveNpc(npc);
  const ageBand = o.age < 7 ? 'toddler' : o.age < 12 ? 'child' : o.age < 18 ? 'teen' : o.age >= 64 ? 'elder' : o.age >= 54 ? 'senior' : o.age >= 46 ? 'mature' : 'adult';
  return {
    id: o.id, name: o.name, gender: o.gender, age: o.age, child: o.child, ageBand,
    model: o.child ? 'child' : 'adult', tier: o.cfg.tier,
    outfitKey: o.key, outfitName: (OUTFIT_LABELS[o.key] || {}).name || o.key,
    lookKey: o.lookKey || null, isCore: !!o.lookKey,
    hairStyle: o.hairStyle, hairColor: o.hairPal.base, skin: o.skin.base,
    expression: o.expression, brow: o.brow, beard: o.beard, mole: o.mole || null, scar: o.scar || null,
    flags: { ...o.flags },
    palette: { main: o.pal.main, accent: o.pal.acc, inner: o.pal.inner },
    cacheKey: o.cacheKey, size: [W, H],
  };
}

/** 清空头像缓存（测试/热重载用） */
export function clearPortraitCache() { _cache.clear(); }

