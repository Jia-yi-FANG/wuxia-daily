/* ============================================================================
 * 《武侠的日常》 · 人物像素美术（js/characters.js）
 * ----------------------------------------------------------------------------
 * 96 × 128 逻辑像素，透明底，纯 canvas 绘制，无外部图片/网络资源。
 * 导出：
 *   CHAR_W = 96, CHAR_H = 128
 *   drawCharacter(ctx, outfit, opts)  在 ctx 左上角画 96×128 人物（脚底 y≈121）
 *   renderCharacter(canvas, outfit, opts)  设置 canvas 尺寸、清空并绘制
 *
 * outfit = { robe, cloak, hair, face, weapon, dye }，未知 id 安全回退。
 * 绘制思路：自写像素缓冲（ImageData 级）→ 分层描边 → 缓存到离屏 canvas。
 * 立体感：左上受光；每件衣袍保留主色，染料只替换镶边/腰带/内衬/里衬/穗子。
 * ========================================================================== */

export const CHAR_W = 96;
export const CHAR_H = 128;

const W = CHAR_W;
const H = CHAR_H;
const INK = '#13171b';
const HAIR_OUT = '#0a0c0f';
const GROUND = 121; // 脚底（最下一行像素为 120，边沿落在 121）

/* ==========================================================================
 * 1. 像素引擎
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
  if (sa === 255) {
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    return;
  }
  if (sa === 0) return;
  const da = d[i + 3];
  if (da === 0) {
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = sa;
    return;
  }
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
      for (let xx = x0; xx < x1; xx++) {
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; i += 4;
      }
    }
  } else {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) putPx(d, xx, yy, c);
  }
}

function px(d, x, y, color, alpha = 1) {
  putPx(d, Math.round(x), Math.round(y), col(color, alpha));
}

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
  for (let i = 0; i < pts.length; i++) {
    const y = pts[i][1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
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
      for (let x = xa; x <= xb; x++) {
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; i += 4;
      }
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

function orMask(a, b) {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = a[i] || b[i] ? 1 : 0;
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

// 由中心线 + 每点宽度生成带状多边形（发束、穗子、刀剑、伞柄等）
function ribbon(pts, widths) {
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const w = (widths[Math.min(i, widths.length - 1)] ?? 1) / 2;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    left.push([p[0] - dy * w, p[1] + dx * w]);
    right.push([p[0] + dy * w, p[1] - dx * w]);
  }
  return left.concat(right.reverse());
}

const _bufPool = [];
const _alphaScratch = new Uint8Array(W * H);
function getBuf() {
  const b = _bufPool.pop();
  if (b) { b.fill(0); return b; }
  return new Uint8ClampedArray(W * H * 4);
}
function putBuf(b) {
  if (_bufPool.length < 8) _bufPool.push(b);
}

function composite(dst, src) {
  for (let i = 0; i < dst.length; i += 4) {
    const sa = src[i + 3];
    if (sa === 0) continue;
    if (sa === 255) {
      dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = 255;
      continue;
    }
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

// 画一个独立图层并自动描边，再合成到主缓冲
function layer(d, fn, outline = INK, opts) {
  const L = getBuf();
  fn(L);
  if (outline) addOutline(L, outline, opts);
  composite(d, L);
  putBuf(L);
}

// 以 x=48 为轴镜像：左半边的画法自动成对生成（双袖、双手、双靴、肩甲）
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

// 在蒙版内叠画细节（褶皱、阴影、纹样、镶边），不会溢出衣片
function fillMasked(d, mask, fn) {
  const L = getBuf();
  fn(L);
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) { const j = i * 4; L[j] = 0; L[j + 1] = 0; L[j + 2] = 0; L[j + 3] = 0; }
  }
  composite(d, L);
  putBuf(L);
}

const MX = (x) => W - 1 - x;

/* ==========================================================================
 * 2. 数据 / 调色
 * ========================================================================== */

const ROBE_IDS = ['robe_ink', 'robe_bamboo', 'robe_rain', 'robe_merchant', 'robe_night', 'robe_armor', 'robe_gold', 'robe_white'];
const CLOAK_IDS = ['cloak_none', 'cloak_ink', 'cloak_bamboo', 'cloak_crimson', 'cloak_white', 'cloak_grey'];
const HAIR_IDS = ['hair_bun', 'hair_pony', 'hair_loose', 'hair_hat', 'hair_phoenix', 'hair_braid'];
const FACE_IDS = ['face_none', 'face_veil', 'face_mask', 'face_mark', 'face_scar'];
const WEAPON_IDS = ['weapon_none', 'weapon_sword', 'weapon_saber', 'weapon_fan', 'weapon_umbrella', 'weapon_flute'];
const DYE_HEX = {
  dye_none: null,
  dye_ink: '#3f5960',
  dye_cinnabar: '#b5442c',
  dye_moon: '#e6e0cf',
  dye_gold: '#c8a15a',
  dye_pine: '#5a7355',
  dye_violet: '#7b4f6a',
  dye_ash: '#7e827c',
};

function resolveOutfit(outfit) {
  const o = outfit && typeof outfit === 'object' ? outfit : {};
  return {
    robe: ROBE_IDS.includes(o.robe) ? o.robe : 'robe_ink',
    cloak: CLOAK_IDS.includes(o.cloak) ? o.cloak : 'cloak_none',
    hair: HAIR_IDS.includes(o.hair) ? o.hair : 'hair_bun',
    face: FACE_IDS.includes(o.face) ? o.face : 'face_none',
    weapon: WEAPON_IDS.includes(o.weapon) ? o.weapon : 'weapon_none',
    dye: Object.prototype.hasOwnProperty.call(DYE_HEX, o.dye) ? o.dye : 'dye_none',
  };
}

/* ==========================================================================
 * 3. 通用配色与基础形体
 * ========================================================================== */

const SKIN = '#efcba6';
const SKIN_LT = '#f8e3c8';
const SKIN_SH = '#d9ad86';
const SKIN_DP = '#b98a66';
const SKIN_LINE = '#3a2a22';

const HAIR = '#1e2126';
const HAIR_SH = '#111318';
const HAIR_LT = '#2f2c30';
const HAIR_HI = '#443730';
const HAIR_GLINT = '#5e4b3d';

const SILVER = '#c9cdd0';
const SILVER_LT = '#f0f2ef';
const SILVER_SH = '#8a9196';
const JADE = '#a9c9b8';
const JADE_LT = '#dcefe0';
const JADE_SH = '#769583';
const GOLD = '#c9a35c';
const GOLD_LT = '#f0d795';
const GOLD_SH = '#8d6d36';

const EYE_DARK = '#2b211e';

// 躯干（肩到腰）
const TORSO = [[38,51],[42,49],[54,49],[58,51],[63,54],[65,60],[63,68],[61,73],[60,78],[36,78],[35,73],[33,68],[31,60],[33,54]];
const TORSO_MASK = polyMask(TORSO);

// 左靴（x 35..47），镜像成右靴
const BOOT_L = [[39,110],[46,110],[46,114],[47,116],[47,119],[45,120],[37,120],[35,119],[35,117],[37,115],[38,113],[39,112]];

function drawBoots(d, p = {}) {
  const base = p.base || '#262a2f';
  const light = p.light || '#3d434a';
  const hi = p.hi || '#565e66';
  const shadow = p.shadow || '#16191d';
  const sole = p.sole || '#0c0e11';
  const cuff = p.cuff || null;
  const metal = p.metal || null;
  const toe = p.toe || null;
  layerPair(d, (L) => {
    poly(L, BOOT_L, base);
    const m = polyMask(BOOT_L);
    fillMasked(L, m, (T) => {
      // 左侧受光
      poly(T, [[39,111],[41,111],[41,120],[37,120],[36,118],[38,115]], light);
      poly(T, [[37,116],[40,116],[40,117],[37,117]], hi);
      // 右侧暗面
      poly(T, [[44,111],[46,111],[47,116],[47,119],[45,120],[44,120],[45,114]], shadow);
      // 鞋底
      rect(T, 35, 120, 13, 1, sole);
      rect(T, 36, 119, 2, 1, shadow);
      // 靴筒中缝 / 折痕
      line(T, 42, 114, 42, 119, shadow, 1, 0.7);
      line(T, 40, 117, 44, 116, shadow, 1, 0.55);
      if (toe) {
        // 翘头 / 云头靴尖
        poly(T, [[35,117],[39,116],[40,118],[39,119],[36,119]], toe);
        px(T, 37, 117, lighten(toe, 0.35), 0.9);
        px(T, 36, 118, darken(toe, 0.35), 0.8);
      }
      if (cuff) {
        rect(T, 38, 110, 9, 3, cuff);
        rect(T, 38, 110, 9, 1, lighten(cuff, 0.25));
        rect(T, 44, 110, 3, 3, darken(cuff, 0.3));
      }
      if (metal) {
        // 护脚铁片
        poly(T, [[36,117],[45,116],[46,119],[44,120],[37,120],[35,119]], metal);
        poly(T, [[36,117],[42,116],[40,118],[37,118]], lighten(metal, 0.3), 0.85);
        rect(T, 38, 119, 5, 1, darken(metal, 0.4), 0.8);
        px(T, 46, 117, lighten(metal, 0.45));
      }
    });
  }, INK);
}

function drawPants(d, p = {}) {
  const base = p.base || '#2c2e33';
  const light = p.light || '#3d4046';
  const shadow = p.shadow || '#191b1f';
  const topY = p.topY ?? 86;
  layerPair(d, (L) => {
    const pts = [[40,topY],[46,topY],[47,topY + 4],[47,113],[40,113],[40,topY + 4]];
    poly(L, pts, base);
    const m = polyMask(pts);
    fillMasked(L, m, (T) => {
      rect(T, 40, topY, 2, 113 - topY, light);
      rect(T, 45, topY, 2, 113 - topY, shadow);
      line(T, 43, topY + 4, 43, 110, shadow, 1, 0.65);
      // 绑腿
      if (p.wrap) {
        for (let y = topY + 10; y < 109; y += 5) {
          rect(T, 40, y, 7, 2, p.wrap);
          rect(T, 40, y, 7, 1, lighten(p.wrap, 0.25));
          rect(T, 45, y, 2, 2, darken(p.wrap, 0.32));
        }
      }
    });
  }, INK);
}

// 双手（在袖口之后、兵刃之前）
function drawHands(d, p = {}) {
  const base = p.base || SKIN;
  const light = p.light || SKIN_LT;
  const shadow = p.shadow || SKIN_SH;
  layerPair(d, (L) => {
    const pts = [[27,86],[31,86],[32,87],[32,90],[31,92],[29,92],[27,91],[26,89],[26,87]];
    poly(L, pts, base);
    const m = polyMask(pts);
    fillMasked(L, m, (T) => {
      // 手背受光
      rect(T, 27, 87, 2, 3, light);
      px(T, 28, 86, light); px(T, 29, 86, light);
      // 指缝 / 阴影
      rect(T, 30, 89, 2, 3, shadow);
      line(T, 28, 89, 31, 89, shadow, 1, 0.8);
      line(T, 28, 91, 30, 91, shadow, 1, 0.8);
      px(T, 31, 88, shadow);
      px(T, 27, 91, shadow, 0.8);
    });
  }, INK);
}

// 交领右衽：内领 V + 压在外面的右襟长带
// c = { inner, innerSh, innerDp, lapel, lapelHi, lapelSh, edge, edgeLt, edgeSh }
function drawCollar(L, c) {
  // 内领：画面左侧那一片（可见）
  poly(L, [[42,48],[46,48],[50,62],[51,65],[48,66],[41,52]], c.inner);
  poly(L, [[45,48],[46,48],[50,62],[51,65],[49,65],[46,52]], c.innerSh);
  // 内领：画面右侧（被外襟压住大半）
  poly(L, [[50,48],[54,48],[53,53],[52,65],[49,66],[47,64],[50,52]], c.inner);
  poly(L, [[52,49],[54,48],[53,53],[52,65],[50,66],[50,58],[51,52]], c.innerSh);
  // 内领底边深线
  line(L, 42, 53, 48, 66, c.innerDp, 1);
  line(L, 50, 53, 48, 64, c.innerDp, 1);
  // 外襟长带：从画面右侧颈 → 画面左侧腰
  poly(L, [[51,47],[57,48],[44,76],[39,74]], c.lapel);
  // 外襟受光
  poly(L, [[55,49],[57,48],[44,76],[42,76]], c.lapelHi || c.lapel);
  // 外襟深边
  line(L, 57, 49, 44, 76, c.lapelSh || c.lapel, 1);
  // 镶边（染料主战场）
  poly(L, [[51,47],[54,47],[41,75],[39,74]], c.edge);
  poly(L, [[51,47],[52,47],[40,74],[39,74]], c.edgeLt || c.edge);
  line(L, 53, 49, 40, 75, c.edgeSh || c.edge, 1);
  // 领口高光点
  px(L, 55, 49, c.lapelHi || c.lapel);
  px(L, 54, 50, c.edgeSh || c.edge);
}

// 通用刘海与侧发（后发、发饰另画）
const BANGS = {
  hair_bun: {
    l: [[41,29],[44,25],[47,24],[47,26],[46,28],[45,30],[44,32],[43,35],[42,34],[41,32]],
    r: [[48,24],[52,24],[55,27],[57,31],[56,35],[54,36],[53,33],[52,30],[50,28],[49,26]],
    strands: [[47,25,46,32],[50,25,51,31],[55,33,54,38]],
  },
  hair_pony: {
    l: [[41,29],[44,25],[47,24],[46,27],[44,30],[43,33],[42,35],[41,32]],
    r: [[48,24],[53,24],[56,26],[57,29],[58,33],[57,37],[55,37],[54,34],[53,31],[51,29],[49,28]],
    strands: [[47,25,46,32],[51,28,54,35],[55,36,54,40]],
  },
  hair_loose: {
    l: [[41,29],[44,25],[47,24],[47,26],[46,28],[45,30],[44,32],[43,35],[42,35],[41,32]],
    r: [[48,24],[52,24],[55,27],[57,31],[56,35],[54,36],[53,33],[52,30],[50,28],[49,26]],
    strands: [[47,25,46,32],[50,26,51,32]],
  },
  hair_phoenix: {
    l: [[41,29],[44,25],[47,24],[47,26],[46,28],[45,30],[44,32],[43,35],[42,35],[41,32]],
    r: [[48,24],[52,24],[55,27],[57,31],[56,35],[54,36],[53,33],[52,30],[50,28],[49,26]],
    strands: [[47,25,46,32],[50,26,52,32],[54,29,55,34]],
  },
  hair_braid: {
    l: [[41,29],[44,25],[47,24],[46,27],[44,30],[43,33],[42,35],[41,32]],
    r: [[49,24],[53,24],[56,27],[57,31],[56,35],[54,33],[52,30],[50,28]],
    strands: [[47,26,45,33],[49,26,51,32],[51,28,54,35],[44,30,42,36]],
  },
};

function drawHairFront(d, hair) {
  layer(d, (L) => {
    if (hair === 'hair_hat') {
      // 斗笠压住大半头发，只露两侧发束
      poly(L, [[40,31],[42,32],[43,36],[42,40],[41,44],[39,45],[37,44],[36,41],[37,35]], HAIR);
      poly(L, [[54,31],[56,31],[58,35],[59,39],[59,43],[57,45],[55,44],[55,40],[54,36]], HAIR);
      line(L, 39, 35, 38, 42, HAIR_LT, 1);
      line(L, 57, 36, 58, 42, HAIR_LT, 1);
      line(L, 41, 35, 41, 41, HAIR_HI, 1, 0.8);
      return;
    }
    // 两侧发束
    poly(L, [[40,27],[42,26],[43,29],[42,32],[41,35],[40,37],[39,40],[39,43],[37,44],[36,42],[37,37],[38,31]], HAIR);
    poly(L, [[54,26],[56,27],[58,31],[59,36],[59,39],[58,42],[56,44],[54,42],[55,38],[55,35],[54,31]], HAIR);
    // 顶部发盖
    poly(L, [[40,28],[41,24],[45,21],[50,21],[54,22],[57,25],[58,29],[56,31],[54,29],[51,27],[48,26],[45,27],[42,30],[41,32],[39,30]], HAIR);
    // 刘海
    const bf = BANGS[hair] || BANGS.hair_bun;
    poly(L, bf.l, HAIR);
    poly(L, bf.r, HAIR);
    for (const [x0, y0, x1, y1] of bf.strands) line(L, x0, y0, x1, y1, HAIR, 1);
    // 发丝高光（深墨黑带微棕，沿发流成组出现）
    line(L, 43, 24, 47, 22, HAIR_HI, 1);
    line(L, 44, 25, 48, 23, HAIR_LT, 1);
    px(L, 45, 22, HAIR_GLINT); px(L, 46, 21, HAIR_GLINT); px(L, 48, 23, HAIR_LT);
    line(L, 38, 33, 37, 39, HAIR_LT, 1);
    line(L, 58, 33, 59, 39, HAIR_LT, 1);
    px(L, 39, 34, HAIR_HI); px(L, 57, 34, HAIR_HI);
    line(L, 42, 29, 44, 27, HAIR_HI, 1);
    line(L, 52, 26, 55, 28, HAIR_HI, 1);
    px(L, 38, 40, HAIR_HI, 0.7); px(L, 58, 40, HAIR_HI, 0.6);
  }, HAIR_OUT);
}

function drawBackHair(d, hair) {
  layer(d, (L) => {
    // 后脑与发尾
    poly(L, [[42,22],[48,20],[54,21],[58,25],[59,31],[59,37],[58,42],[56,46],[53,49],[50,52],[46,52],[43,49],[40,46],[38,42],[37,37],[37,31],[38,25]], HAIR);
    poly(L, [[43,43],[53,43],[51,52],[45,52]], HAIR_SH);
    if (hair === 'hair_loose') {
      poly(L, [[36,38],[60,38],[62,46],[63,55],[62,63],[59,68],[56,67],[53,71],[49,68],[46,72],[42,68],[38,71],[35,67],[33,61],[34,52],[34,45]], HAIR);
      line(L, 38, 44, 36, 60, HAIR_LT, 1);
      line(L, 36, 52, 35, 64, HAIR_HI, 1);
      line(L, 58, 46, 60, 62, HAIR_SH, 2);
      line(L, 40, 58, 39, 66, HAIR_SH, 1);
      line(L, 56, 50, 57, 62, HAIR_LT, 1);
    } else if (hair === 'hair_phoenix') {
      ellipse(L, 48, 20, 6.5, 6.5, HAIR);
      ellipse(L, 48, 15.5, 3.6, 3, HAIR);
    } else if (hair === 'hair_bun') {
      ellipse(L, 48, 18.5, 5.8, 5.6, HAIR);
    } else if (hair === 'hair_braid') {
      poly(L, [[56,30],[59,36],[61,42],[60,47],[57,46],[55,40],[54,35]], HAIR);
    } else if (hair === 'hair_pony') {
      // 高马尾的发根（后层）
      ellipse(L, 51, 21, 4.4, 3.6, HAIR);
    } else {
      // 斗笠：低髻
      ellipse(L, 48, 22.5, 5.2, 4.4, HAIR);
    }
  }, HAIR_OUT);
}

/* ==========================================================================
 * 4. 头面与发饰
 * ========================================================================== */

const FACE_PTS = [[44,26],[52,26],[54,28],[55,31],[56,34],[55,38],[54,41],[52,43],[50,45],[49,46],[48,47],[47,46],[46,45],[44,43],[42,41],[41,38],[40,34],[41,31],[42,28]];
const FACE_MASK = polyMask(FACE_PTS);

function drawHead(d, face) {
  layer(d, (L) => {
    // 颈（窄而挺）
    poly(L, [[46,43],[50,43],[50,51],[49,53],[47,54],[46,51]], SKIN_SH);
    poly(L, [[47,48],[50,48],[50,52],[48,53],[47,51]], SKIN);
    px(L, 47, 48, SKIN_LT); px(L, 48, 48, SKIN_LT); px(L, 47, 49, SKIN_LT);
    px(L, 49, 49, SKIN_SH); px(L, 49, 50, SKIN_SH);
    rect(L, 47, 52, 3, 2, SKIN_SH, 0.85);

    // 耳
    ellipse(L, 40.2, 37.3, 2.1, 2.9, SKIN_SH);
    ellipse(L, 55.8, 37.3, 2.1, 2.9, SKIN_SH);
    px(L, 39, 36, SKIN); px(L, 39, 37, SKIN);
    px(L, 56, 36, SKIN_SH); px(L, 55, 39, SKIN_DP);

    // 脸
    poly(L, FACE_PTS, SKIN);

    fillMasked(L, FACE_MASK, (T) => {
      // 刘海投影
      rect(T, 39, 27, 18, 3, SKIN_SH, 0.6);
      // 右半脸暗面
      poly(T, [[53,30],[56,34],[55,38],[54,41],[52,43],[50,45],[48,46],[47,44],[50,42],[52,39],[52,34],[51,31]], SKIN_SH);
      // 下颌 / 下唇阴影
      rect(T, 45, 44, 7, 2, SKIN_SH, 0.55);
      // 左颊受光
      poly(T, [[42,36],[45,37],[45,41],[43,42],[41,39]], SKIN_LT);
      rect(T, 45, 31, 6, 5, SKIN_LT, 0.6);
      // 下巴高光
      px(T, 47, 45, SKIN_LT); px(T, 48, 45, SKIN_LT);
      // 腮红
      px(T, 42, 40, '#efb99b', 0.75); px(T, 43, 40, '#efb99b', 0.5);
      px(T, 53, 40, '#e4a88c', 0.6); px(T, 54, 40, '#e4a88c', 0.4);
      // 鼻梁受光
      px(T, 47, 38, SKIN_LT, 0.7);
    });

    // 眉
    line(L, 43, 33, 46, 32, '#3a2b24');
    line(L, 52, 33, 49, 32, '#3a2b24');
    px(L, 42, 33, '#6b5546', 0.65); px(L, 53, 33, '#6b5546', 0.65);
    px(L, 44, 32, '#3a2b24'); px(L, 51, 32, '#3a2b24');

    // 眼（画面左）
    rect(L, 43, 36, 4, 1, EYE_DARK);
    px(L, 42, 36, '#4a382e');
    px(L, 43, 37, '#f5ead6'); px(L, 44, 37, '#f3e8d3'); px(L, 45, 37, '#3a2c25'); px(L, 46, 37, '#ecdbc0');
    px(L, 43, 38, '#e6c8a8'); px(L, 44, 38, EYE_DARK); px(L, 45, 38, EYE_DARK); px(L, 46, 38, '#e6c8a8');
    px(L, 44, 39, '#f2d6b8', 0.6); px(L, 45, 39, '#f2d6b8', 0.6);
    // 眼（画面右，镜像）
    rect(L, 49, 36, 4, 1, EYE_DARK);
    px(L, 53, 36, '#4a382e');
    px(L, 49, 37, '#ecdbc0'); px(L, 50, 37, '#3a2c25'); px(L, 51, 37, '#f3e8d3'); px(L, 52, 37, '#f5ead6');
    px(L, 49, 38, '#e6c8a8'); px(L, 50, 38, EYE_DARK); px(L, 51, 38, EYE_DARK); px(L, 52, 38, '#e6c8a8');
    px(L, 50, 39, '#f2d6b8', 0.5); px(L, 51, 39, '#f2d6b8', 0.5);

    // 鼻
    px(L, 47, 39, '#fbe9d0');
    px(L, 48, 40, '#d8ab84'); px(L, 49, 40, '#e6c29e');
    px(L, 48, 41, '#c99a76'); px(L, 47, 41, '#e8c3a0'); px(L, 49, 41, '#e0b690', 0.7);

    // 唇：浅笑
    px(L, 45, 42, '#c98a70'); px(L, 50, 42, '#c98a70');
    rect(L, 46, 43, 4, 1, '#a9614f');
    px(L, 47, 44, '#d2a086', 0.8); px(L, 48, 44, '#d2a086', 0.8);
    px(L, 46, 43, '#b56e5b'); px(L, 49, 43, '#b56e5b');

    // 剑痕会削掉一点眉尾
    if (face === 'face_scar') {
      px(L, 43, 33, SKIN); px(L, 42, 32, SKIN);
    }
  }, INK);
}

/* ---------- 面饰 ---------- */

function drawFaceAcc(d, s) {
  const face = s.face;
  if (face === 'face_none') return;

  if (face === 'face_veil') {
    // 月白轻纱：掩住口鼻与下颌，垂下一段纱摆，只露眉眼
    layer(d, (L) => {
      const P = [[40,40],[43,39],[46,38.4],[48,38.2],[50,38.4],[53,39],[56,40],[56.6,43],[56,46],[55,48.5],[53,50.5],[51,52.5],[49.6,54.2],[48,54.8],[46.4,54.2],[45,52.5],[43,50.5],[41,48.5],[40,46],[39.4,43]];
      poly(L, P, '#cfd8d3', 0.95);
      fillMasked(L, polyMask(P), (T) => {
        // 左侧受光
        poly(T, [[41,41],[45,39.4],[48,39.4],[47,44],[46,49],[44,52],[42,50],[41,44]], '#e9ede7');
        poly(T, [[42,41],[45,40],[47,40],[46,43],[44,42]], '#fafaf5');
        // 右侧暗面（脸 + 纱摆）
        poly(T, [[51,39.6],[55,41],[56,45],[54,48],[52,50.5],[49,54.4],[48,53],[50,48],[51,44],[50,41]], '#adb9b4');
        poly(T, [[54,43],[56,44],[56,46],[55,48.5],[53,50.5],[51,52.5],[49.6,54.2],[51,51],[54,48],[55,44]], '#8d9c98', 0.9);
        // 顶部卷边
        line(T, 41, 40.4, 46, 39.3, '#fbfbf6', 1, 0.95);
        line(T, 46, 39.3, 48, 39.0, '#fbfbf6', 1, 0.95);
        line(T, 48, 39.0, 50, 39.3, '#f0f2ec', 1, 0.9);
        line(T, 50, 39.3, 55, 40.6, '#e2e7e1', 1, 0.85);
        line(T, 41, 41.4, 47, 40.3, '#8b9a96', 1, 0.6);
        line(T, 48, 40.3, 55, 41.6, '#8b9a96', 1, 0.65);
        // 垂褶：自鼻梁与两颊垂下
        line(T, 46, 41, 45, 47, '#93a19d', 1, 0.7);
        line(T, 47, 41, 46.5, 48, '#b7c1bc', 1, 0.8);
        line(T, 49, 41, 49, 49, '#a6b2ad', 1, 0.7);
        line(T, 51, 41, 51.5, 47, '#87968f', 1, 0.8);
        line(T, 53, 42, 53, 46, '#7d8d88', 1, 0.7);
        // 鼻唇起伏（纱下隐约的鼻与唇，很淡的暖影）
        px(T, 47, 42, '#c2b3a4', 0.65); px(T, 48, 42, '#c2b3a4', 0.65);
        px(T, 46, 44, '#b99e8f', 0.55); px(T, 47, 44, '#b99e8f', 0.6); px(T, 48, 44, '#b99e8f', 0.6); px(T, 49, 44, '#b99e8f', 0.55);
        // 下颌收束的横褶
        line(T, 43, 47.6, 48, 48.9, '#8d9c98', 1, 0.75);
        line(T, 48, 48.9, 54, 47.6, '#7d8c88', 1, 0.8);
        // 纱摆垂褶
        line(T, 46, 48.6, 46.4, 53.6, '#b7c1bc', 1, 0.85);
        line(T, 48, 49.2, 48, 54.4, '#93a19d', 1, 0.7);
        line(T, 50, 48.6, 49.6, 53.6, '#85948f', 1, 0.85);
        line(T, 44.6, 50.2, 46, 53.8, '#a6b2ad', 1, 0.7);
        line(T, 52, 50.4, 50.4, 54, '#7d8c88', 1, 0.75);
        // 摆缘暗线
        line(T, 43, 50.4, 46, 53.8, '#7f8e89', 1, 0.8);
        line(T, 46, 53.8, 48, 54.7, '#687874', 1, 0.9);
        line(T, 48, 54.7, 50.4, 53.8, '#687874', 1, 0.9);
        line(T, 50.4, 53.8, 53, 50.6, '#7f8e89', 1, 0.8);
        // 摆角银线小云 + 玉珠
        px(T, 49, 51, '#eef1eb', 0.9); px(T, 50, 51, '#eef1eb', 0.85); px(T, 49, 52, '#b7c1bc', 0.8);
        px(T, 47, 52, '#dfe4de', 0.8); px(T, 51, 50, '#dfe4de', 0.75);
      });
      // 耳侧系带结 + 垂带
      ellipse(L, 56, 40.5, 2.2, 2.2, '#e9ece4');
      px(L, 55, 39, '#ffffff'); px(L, 57, 42, '#a9b5b0');
      poly(L, [[56,42],[58,42],[59,46],[58,49],[56,48],[56,45]], '#d9e0da');
      line(L, 57, 43, 58, 47, '#a9b5b0', 1, 0.8);
      line(L, 58, 46, 58, 51, '#c2ccc6', 1); px(L, 58, 52, '#e9ece4'); px(L, 57, 51, '#8b9a96');
      // 摆角坠一颗小玉珠
      ellipse(L, 48, 55.8, 1.7, 1.7, '#9fc2ad');
      px(L, 47, 55, '#e2f2e8'); px(L, 48, 55, '#ffffff'); px(L, 49, 57, '#5f7f6c');
    }, INK);
    return;
  }

  if (face === 'face_mask') {
    // 玄铁半面：覆画面右侧（角色左脸），暗红錾纹 + 旧金边；只露左眼
    layer(d, (L) => {
      const P = [[49,27],[53,28],[56,31],[57,35],[56,39],[54,42],[52,44],[49,44],[47,42],[47,38],[48,35],[47,31]];
      poly(L, P, '#484e57');
      fillMasked(L, polyMask(P), (T) => {
        // 额与颧的受光斜面
        poly(T, [[49,28],[53,29],[55,32],[54,33],[51,31],[49,31]], '#838b94');
        poly(T, [[49,39],[52,40],[53,41],[50,43],[48,42],[47,39]], '#646b73');
        // 右下暗面
        poly(T, [[56,33],[57,36],[56,40],[54,43],[50,44],[53,42],[55,39],[56,36]], '#2a2e35');
        // 旧金錾边：额缘 / 颧缘 / 鼻梁侧
        line(T, 50, 28, 55, 30, '#d9b56e', 1);
        line(T, 55, 30, 57, 34, '#d9b56e', 1);
        line(T, 57, 35, 55, 41, '#a17f45', 1);
        line(T, 54, 42, 51, 44, '#a17f45', 1);
        line(T, 48, 32, 47, 38, '#22262c', 1);
        line(T, 48, 32, 49, 31, '#d9b56e', 1);
        // 暗红云纹 / 鳞纹
        px(T, 53, 32, '#a04736'); px(T, 54, 33, '#c06048'); px(T, 55, 34, '#8a3a2e');
        px(T, 52, 34, '#7a3229'); px(T, 53, 39, '#a04736'); px(T, 54, 38, '#c06048');
        px(T, 55, 39, '#8a3a2e'); px(T, 52, 41, '#a04736'); px(T, 53, 42, '#c06048');
        px(T, 51, 30, '#8a3a2e'); px(T, 55, 36, '#7a3229');
        // 铆钉
        px(T, 53, 29, '#f6dfa6'); px(T, 56, 34, '#f6dfa6'); px(T, 50, 43, '#d9b56e'); px(T, 55, 40, '#d9b56e');
        // 眉骨压线
        line(T, 51, 35, 55, 35, '#2c3138', 1);
      });
      // 眼缝：只留一道冷光
      rect(L, 51, 36, 4, 1, '#111418');
      px(L, 51, 37, '#9a885f'); px(L, 52, 37, '#f6e0a2'); px(L, 53, 37, '#c9b27a'); px(L, 54, 37, '#5c5140');
      px(L, 52, 36, '#3a3226', 0.8);
      // 面甲下缘与下颌的暗影
      line(L, 48, 44, 52, 44, '#262a30', 1);
      // 束带：向耳后没入发中
      px(L, 57, 36, '#2f2620'); px(L, 57, 37, '#4a3b2f'); px(L, 58, 37, '#2f2620');
    }, INK);
    return;
  }

  if (face === 'face_mark') {
    // 花钿：额间朱砂花 + 眼尾淡红 + 眉心一点
    layer(d, (L) => {
      const R = '#c24d3a', RL = '#e07d60', RD = '#8f3327';
      px(L, 46, 33, RL); px(L, 50, 33, RL);
      px(L, 48, 32, RL); px(L, 48, 34, R);
      px(L, 47, 33, R); px(L, 48, 33, '#e8b06a'); px(L, 49, 33, R);
      px(L, 47, 32, RL, 0.9); px(L, 49, 32, RL, 0.9);
      px(L, 47, 34, RD, 0.8); px(L, 49, 34, RD, 0.8);
      px(L, 48, 36, R, 0.85);
      px(L, 42, 36, '#c05644'); px(L, 41, 35, '#d4785e');
      px(L, 53, 36, '#c05644'); px(L, 54, 35, '#d4785e');
      px(L, 41, 37, '#d4785e', 0.7); px(L, 54, 36, '#d4785e', 0.7);
    }, null);
    return;
  }

  if (face === 'face_scar') {
    // 剑痕：眉骨到颧骨一道浅疤（擦过眼尾外侧）
    layer(d, (L) => {
      const pts = [[43,31],[43,32],[42,33],[42,34],[42,35],[42,36],[42,37],[42,38],[42,39],[43,40],[44,41],[44,42],[45,43]];
      for (const [x, y] of pts) px(L, x, y, '#fbe9d6');
      px(L, 43, 34, '#c08a6c', 0.9); px(L, 43, 36, '#c08a6c', 0.8); px(L, 43, 38, '#c08a6c', 0.85);
      px(L, 43, 40, '#c08a6c', 0.8); px(L, 45, 42, '#c08a6c', 0.8); px(L, 44, 43, '#c08a6c', 0.8);
      px(L, 45, 40, '#f7dfc8'); px(L, 45, 41, '#e8c2a4');
      px(L, 43, 33, '#f3d9c1');
    }, null);
  }
}

/* ---------- 发饰 / 盘发 / 斗笠 / 马尾 / 辫子 ---------- */

function drawHairWear(d, s) {
  const hair = s.hair;

  if (hair === 'hair_bun') {
    // 高束发髻 + 玉冠 + 玉簪
    layer(d, (L) => {
      ellipse(L, 48, 18.0, 5.5, 5.0, HAIR);
      line(L, 45, 16, 47, 14, HAIR_HI, 1);
      line(L, 44, 18, 45, 16, HAIR_LT, 1);
      px(L, 46, 14, HAIR_GLINT); px(L, 49, 14, HAIR_HI); px(L, 47, 15, HAIR_GLINT);
      line(L, 51, 16, 52, 20, HAIR_LT, 1);
      line(L, 45, 21, 51, 21, HAIR_SH, 1);
    }, HAIR_OUT);
    // 玉冠与簪
    layer(d, (L) => {
      poly(L, [[45,20],[47,19],[50,19],[52,20],[53,22],[52,24],[51,25],[50,23],[48,22],[47,23],[46,25],[44,24],[44,21]], '#9fc2ad');
      poly(L, [[45,20],[47,19],[49,19],[49,22],[47,23],[45,23]], '#d9eddd');
      poly(L, [[50,20],[52,20],[53,22],[52,24],[51,25],[50,23]], '#6f8f7c');
      line(L, 45, 19, 51, 19, GOLD, 1);
      line(L, 45, 22, 47, 22, GOLD_LT, 1);
      px(L, 48, 20, GOLD_LT); px(L, 48, 21, GOLD);
      line(L, 40, 18, 56, 16, '#e6f4e8', 1);
      line(L, 40, 19, 56, 17, '#7e9d8a', 1);
      px(L, 39, 18, '#d9eddd'); px(L, 39, 19, '#7e9d8a');
      ellipse(L, 57.5, 17, 2.1, 2.1, GOLD_LT);
      px(L, 57, 16, '#fff4cf'); px(L, 58, 18, GOLD_SH); px(L, 59, 17, GOLD);
    }, INK);
    return;
  }

  if (hair === 'hair_pony') {
    // 高马尾：自头顶高束，向画面右侧甩出，垂至肩背
    layer(d, (L) => {
      const P = [[51,20],[56,18],[61,20],[65,24],[68,30],[69,38],[69,46],[68,53],[67,59],[68,64],[67,70],[65,74],[63,75],[62,70],[62,64],[61,58],[60,51],[59,44],[58,36],[56,29],[53,24]];
      poly(L, P, HAIR);
      const m = polyMask(P);
      fillMasked(L, m, (T) => {
        line(T, 55, 20, 61, 22, HAIR_HI, 1);
        line(T, 60, 23, 65, 28, HAIR_HI, 1);
        line(T, 65, 28, 68, 36, HAIR_HI, 1);
        line(T, 67, 37, 69, 46, HAIR_LT, 2);
        line(T, 64, 32, 66, 42, HAIR_HI, 1);
        line(T, 67, 50, 68, 60, HAIR_LT, 1);
        line(T, 63, 46, 63, 58, HAIR_SH, 1, 0.9);
        line(T, 64, 62, 66, 71, HAIR_SH, 1);
        line(T, 66, 46, 65, 60, HAIR_LT, 1, 0.7);
        px(T, 65, 29, HAIR_GLINT); px(T, 63, 26, HAIR_GLINT); px(T, 67, 33, HAIR_GLINT);
        line(T, 64, 71, 64, 75, HAIR_SH, 1);
        line(T, 66, 68, 66, 72, HAIR_SH, 1);
      });
    }, HAIR_OUT);
    // 银环束发（细环）
    layer(d, (L) => {
      const ring = ribbon([[52,22],[58,20]], [2.6, 2.6]);
      poly(L, ring, '#aeb5b8');
      fillMasked(L, polyMask(ring), (T) => {
        line(T, 53, 21, 57, 19.6, '#f1f3f0', 1);
        line(T, 53, 23, 58, 21.4, '#7c858a', 1);
        px(T, 56, 20, '#ffffff');
      });
      px(L, 59, 23, '#c9cdd0'); px(L, 60, 24, '#8a9196'); px(L, 59, 25, '#c9cdd0'); px(L, 58, 24, '#f0f2ef');
      const ring2 = ribbon([[63,44],[67.6,43.2]], [2.4, 2.4]);
      poly(L, ring2, '#aeb5b8');
      fillMasked(L, polyMask(ring2), (T) => {
        line(T, 64, 43.4, 67, 42.8, '#f1f3f0', 1);
        line(T, 64, 45, 67, 44.4, '#7c858a', 1);
        px(T, 66, 43, '#ffffff');
      });
    }, INK);
    return;
  }

  if (hair === 'hair_loose') {
    // 半束半披：小髻 + 素银流苏发簪 + 两肩长发
    layer(d, (L) => {
      ellipse(L, 48, 17.6, 4.7, 4.5, HAIR);
      line(L, 45, 16, 47, 14, HAIR_HI, 1);
      px(L, 46, 14, HAIR_GLINT); px(L, 50, 15, HAIR_LT); px(L, 47, 15, HAIR_GLINT);
      line(L, 46, 20, 51, 20, HAIR_SH, 1);
    }, HAIR_OUT);
    // 素银发簪 + 流苏（细长）
    layer(d, (L) => {
      line(L, 40, 18, 56, 16, '#f0f2ef', 1);
      line(L, 40, 19, 56, 17, '#7c858a', 1);
      px(L, 39, 18, '#ffffff'); px(L, 39, 19, '#aeb5b8');
      px(L, 56, 19, SILVER_SH); px(L, 56, 20, SILVER);
      px(L, 56, 21, SILVER_LT); px(L, 56, 22, SILVER);
      px(L, 55, 22, SILVER); px(L, 56, 23, '#ffffff'); px(L, 57, 23, SILVER); px(L, 57, 24, SILVER_SH); px(L, 56, 24, SILVER_SH);
      px(L, 56, 26, SILVER); px(L, 56, 27, SILVER_LT);
      rect(L, 56, 28, 2, 3, SILVER);
      px(L, 56, 28, '#ffffff'); px(L, 57, 30, SILVER_SH); px(L, 56, 31, SILVER_SH);
      line(L, 56, 32, 55, 35, SILVER, 1); line(L, 57, 32, 58, 35, SILVER_SH, 1); line(L, 56, 31, 55, 36, SILVER_LT, 1, 0.8);
      px(L, 55, 36, SILVER_LT); px(L, 58, 35, SILVER_SH);
    }, INK);
    // 两肩披发（压在衣领/披风之上，不遮脸）
    layer(d, (L) => {
      poly(L, [[39,36],[42,37],[42,42],[41,47],[40,52],[39,58],[39,63],[40,67],[37,68],[34,66],[33,61],[34,55],[36,49],[38,43]], HAIR);
      const ml = polyMask([[39,36],[42,37],[42,42],[41,47],[40,52],[39,58],[39,63],[40,67],[37,68],[34,66],[33,61],[34,55],[36,49],[38,43]]);
      fillMasked(L, ml, (T) => {
        line(T, 38, 40, 37, 50, HAIR_HI, 1);
        line(T, 36, 50, 35, 60, HAIR_HI, 1);
        line(T, 39, 44, 38, 56, HAIR_LT, 1);
        line(T, 36, 62, 36, 67, HAIR_SH, 1);
        line(T, 40, 54, 39, 66, HAIR_SH, 1);
      });
      poly(L, [[54,37],[57,36],[59,41],[60,47],[61,53],[62,58],[62,63],[60,67],[58,65],[57,60],[56,54],[55,48],[55,42]], HAIR);
      const mr = polyMask([[54,37],[57,36],[59,41],[60,47],[61,53],[62,58],[62,63],[60,67],[58,65],[57,60],[56,54],[55,48],[55,42]]);
      fillMasked(L, mr, (T) => {
        line(T, 56, 40, 57, 49, HAIR_HI, 1);
        line(T, 58, 48, 59, 58, HAIR_HI, 1);
        line(T, 60, 50, 61, 62, HAIR_LT, 1);
        line(T, 58, 60, 59, 66, HAIR_SH, 1);
        line(T, 55, 48, 56, 58, HAIR_SH, 1);
      });
      line(L, 41, 36, 40, 43, HAIR, 1);
      line(L, 55, 36, 56, 42, HAIR, 1);
    }, HAIR_OUT);
    return;
  }

  if (hair === 'hair_hat') {
    // 竹编斗笠：宽檐压眉（压住额发，露出眉眼），编织纹 + 阴影
    layer(d, (L) => {
      const STRAW = '#c7a469', STRAW_LT = '#e6c98f', STRAW_HI = '#f4dfb0', STRAW_SH = '#9a7a48', STRAW_DP = '#6e5631';
      const P = [[48,13],[55,16],[62,20],[69,23.8],[75,26.6],[78,28.4],[73,29.3],[67,30.2],[61,31.0],[55,31.6],[48,31.8],[41,31.6],[35,31.0],[29,30.2],[23,29.3],[18,28.4],[21,26.6],[27,23.8],[34,20],[41,16]];
      poly(L, P, STRAW);
      const m = polyMask(P);
      fillMasked(L, m, (T) => {
        poly(T, [[50,13],[56,16],[63,20],[70,23.8],[78,28.4],[73,29.3],[67,30.2],[61,31.0],[56,30.8],[56,27],[54,22],[51,18]], STRAW_SH);
        poly(T, [[62,28.6],[70,27.8],[77,28.4],[73,29.3],[66,30.2],[59,31.0]], STRAW_DP, 0.85);
        poly(T, [[47,13.6],[41,16.6],[34,20.6],[27,24.4],[22,27.4],[27,27.3],[34,25.2],[42,22.4],[47,19.6]], STRAW_LT);
        poly(T, [[44,16],[38,19.6],[31,23.4],[26,26.0],[31,24.5],[39,20.8]], STRAW_HI, 0.85);
        const rib = (x0, y0, x1, y1) => line(T, x0, y0, x1, y1, STRAW_DP, 1, 0.55);
        rib(48, 14.2, 24, 29.0); rib(48, 14.2, 30, 30.0); rib(48, 14.2, 37, 30.9);
        rib(48, 14.2, 44, 31.5); rib(48, 14.2, 52, 31.5); rib(48, 14.2, 58, 30.9);
        rib(48, 14.2, 65, 30.0); rib(48, 14.2, 72, 29.0);
        const ring = (pts) => { for (let i = 0; i + 1 < pts.length; i++) line(T, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], STRAW_DP, 1, 0.5); };
        ring([[38,18.4],[48,20.4],[58,18.4]]);
        ring([[32,22.4],[40,25.2],[48,26.2],[56,25.2],[64,22.4]]);
        ring([[26,26.0],[36,28.8],[48,29.7],[60,28.8],[70,26.0]]);
        line(T, 22, 27.5, 38, 29.9, STRAW_HI, 1, 0.9);
        line(T, 38, 29.9, 48, 30.8, STRAW_HI, 1, 0.85);
        line(T, 48, 30.8, 58, 30.3, STRAW_LT, 1, 0.7);
        line(T, 58, 30.3, 73, 27.9, STRAW_SH, 1, 0.8);
        line(T, 28, 29.9, 48, 31.6, STRAW_DP, 1, 0.8);
        line(T, 48, 31.6, 68, 30.1, STRAW_DP, 1, 0.9);
        rect(T, 47, 13, 3, 2, STRAW_DP);
        px(T, 48, 13, STRAW_HI);
      });
      ellipse(L, 48, 13.2, 2.2, 1.6, STRAW_SH);
      px(L, 47, 12, STRAW_LT); px(L, 48, 12, STRAW_HI);
      line(L, 22, 29.0, 25, 38, '#7a4a34', 1);
      line(L, 25, 38, 28, 44, '#7a4a34', 1);
      line(L, 74, 29.0, 71, 38, '#7a4a34', 1);
      line(L, 71, 38, 68, 44, '#7a4a34', 1);
    }, '#1c1610');
    return;
  }

  if (hair === 'hair_phoenix') {
    // 高髻 + 金凤衔珠步摇 + 两侧垂珠流苏
    layer(d, (L) => {
      // 高髻双层
      ellipse(L, 48, 19.5, 6.2, 5.4, HAIR);
      ellipse(L, 48.5, 14.6, 3.8, 3.1, HAIR);
      line(L, 44, 17, 46, 15, HAIR_HI, 1);
      px(L, 45, 15, HAIR_GLINT); px(L, 51, 13, HAIR_LT);
      line(L, 45, 21, 52, 21, HAIR_SH, 1);
    }, HAIR_OUT);
    // 金凤与步摇
    layer(d, (L) => {
      // 凤身：伏在髻前
      poly(L, [[46,17],[49,15],[51,16],[53,15],[55,17],[56,20],[54,22],[51,22],[49,21],[48,20],[46,20]], GOLD);
      // 凤头与喙
      poly(L, [[43,15],[45,13],[47,13],[48,15],[47,17],[45,17],[44,16]], GOLD_LT);
      px(L, 42, 15, GOLD); px(L, 41, 16, GOLD_SH);
      px(L, 45, 14, '#a93f2f'); // 凤目朱砂
      // 凤翼上扬
      poly(L, [[49,14],[52,10],[56,9],[58,11],[56,14],[53,15],[51,16]], GOLD_LT);
      poly(L, [[52,11],[55,10],[57,11],[55,13],[53,14]], GOLD);
      line(L, 50, 15, 55, 11, GOLD_SH, 1);
      // 尾羽三缕
      line(L, 56, 17, 61, 15, GOLD, 2);
      line(L, 60, 15, 64, 17, GOLD_LT, 1);
      line(L, 56, 20, 62, 21, GOLD, 2);
      line(L, 61, 21, 65, 24, GOLD_SH, 1);
      line(L, 55, 22, 59, 26, GOLD_SH, 2);
      // 凤身受光
      px(L, 49, 16, GOLD_LT); px(L, 50, 17, GOLD_LT); px(L, 51, 18, GOLD_LT);
      px(L, 52, 19, GOLD_SH); px(L, 50, 20, GOLD_SH);
      // 口衔红珠
      px(L, 41, 17, '#e0b25a'); px(L, 41, 18, '#c24d3a'); px(L, 40, 19, '#e07d60');
      // 髻前金梳
      poly(L, [[44,21],[52,21],[53,24],[51,23],[48,24],[45,23],[43,24]], GOLD);
      line(L, 44, 22, 52, 22, GOLD_LT, 1);
      px(L, 46, 23, GOLD_SH); px(L, 50, 23, GOLD_SH);
    }, INK);
    // 两侧垂珠流苏（金链 + 朱砂/珍珠）
    layer(d, (L) => {
      const chain = (side) => {
        const sx = side === 'l' ? -1 : 1;
        const pts = side === 'l'
          ? [[41,24],[39,28],[38,32],[37,36],[36,40],[36,44]]
          : [[55,24],[57,28],[58,32],[59,36],[60,40],[60,44]];
        for (let i = 0; i + 1 < pts.length; i++) {
          line(L, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], GOLD, 1);
        }
        // 点缀
        const beads = side === 'l'
          ? [[39,27,'#c24d3a'],[38,31,'#f4e8d2'],[37,35,'#c24d3a'],[36,39,'#f4e8d2']]
          : [[57,27,'#c24d3a'],[58,31,'#f4e8d2'],[59,35,'#c24d3a'],[60,39,'#f4e8d2']];
        for (const [x, y, c] of beads) { px(L, x, y, c); px(L, x, y + 1, darken(c, 0.35)); px(L, x + (side === 'l' ? 1 : -1), y, lighten(c, 0.4), 0.8); }
        // 坠子
        const end = side === 'l' ? [36,45] : [60,45];
        px(L, end[0], end[1], GOLD_LT); px(L, end[0], end[1] + 1, GOLD); px(L, end[0], end[1] + 2, GOLD_SH);
        px(L, end[0] + (side === 'l' ? -1 : 1), end[1] + 3, '#c24d3a');
        line(L, end[0] - 1, end[1] + 1, end[0] - 1, end[1] + 4, GOLD_SH, 1);
        line(L, end[0] + 1, end[1] + 1, end[0] + 1, end[1] + 4, GOLD, 1);
      };
      chain('l'); chain('r');
      // 鬓边金花
      px(L, 40, 30, GOLD_LT); px(L, 41, 29, GOLD); px(L, 56, 30, GOLD_LT); px(L, 57, 29, GOLD);
      px(L, 40, 29, '#c24d3a'); px(L, 57, 30, '#c24d3a');
    }, INK);
    return;
  }

  if (hair === 'hair_braid') {
    // 额前红绳 + 铜珠，右侧侧编发辫（避开面部与面甲）
    layer(d, (L) => {
      // 红绳额带
      const P = [[40,30],[44,28],[48,27],[52,28],[56,30],[56,32],[52,30],[48,29],[44,30],[40,32]];
      poly(L, P, '#9a4433');
      line(L, 41, 30, 45, 28, '#c96a50', 1);
      line(L, 48, 28, 54, 29, '#7e3327', 1);
      // 右侧铜珠
      ellipse(L, 57.5, 31, 2.2, 2.2, '#c98a4a');
      px(L, 56, 30, '#f0c47e'); px(L, 57, 30, '#e2aa5e'); px(L, 58, 32, '#8a5a2c'); px(L, 59, 32, '#6e4622');
    }, INK);
    // 侧编发辫：从右鬓垂到右肩前
    layer(d, (L) => {
      const P = [[58,35],[61,37],[64,41],[66,46],[67,52],[68,58],[69,64],[69,70],[68,75],[66,78],[64,76],[63,71],[62,66],[61,60],[60,54],[58,48],[56,43],[55,39]];
      poly(L, P, HAIR);
      const m = polyMask(P);
      fillMasked(L, m, (T) => {
        // 编发分节：亮暗交错的斜纹，一节一节向下
        const segs = [[58,38,63,43],[60,44,65,49],[62,50,67,55],[63,56,68,61],[64,62,69,67],[65,68,69,73]];
        for (let i = 0; i < segs.length; i++) {
          const [x0, y0, x1, y1] = segs[i];
          line(T, x0 + 2, y0, x1 - 1, y0 + 2, HAIR_HI, 2, 0.9);
          line(T, x0 + 1, y0 + 3, x1 - 2, y0 + 5, HAIR_LT, 1, 0.9);
          line(T, x0, y0 + 4, x1, y0 + 5, HAIR_SH, 1);
        }
        // 右侧暗面
        poly(T, [[63,39],[66,46],[68,58],[69,68],[68,76],[66,76],[65,64],[63,52],[60,43]], HAIR_SH, 0.9);
        line(T, 59, 40, 62, 48, HAIR_HI, 1);
        line(T, 64, 42, 66, 50, HAIR_LT, 1, 0.8);
      });
      // 发辫尾端红绳
      poly(L, [[65,71],[69,70],[70,74],[68,77],[64,76]], '#9a4433');
      line(L, 65, 72, 69, 71, '#c96a50', 1);
      // 铜珠两颗
      ellipse(L, 63.5, 50, 1.6, 1.6, '#d99a52'); px(L, 63, 49, '#f6d08a'); px(L, 64, 51, '#8a5a2c');
      ellipse(L, 66.5, 60, 1.6, 1.6, '#d99a52'); px(L, 66, 59, '#f6d08a'); px(L, 67, 61, '#8a5a2c');
      // 辫梢散开
      line(L, 66, 77, 65, 82, HAIR, 2);
      line(L, 68, 77, 69, 83, HAIR, 2);
      line(L, 70, 76, 72, 80, HAIR, 1);
      line(L, 66, 78, 65, 82, HAIR_HI, 1);
      line(L, 69, 79, 70, 82, HAIR_LT, 1, 0.8);
    }, HAIR_OUT);
    // 左鬓碎发
    layer(d, (L) => {
      line(L, 41, 35, 40, 42, HAIR, 1);
      line(L, 40, 42, 39, 46, HAIR, 1);
      line(L, 42, 36, 41, 40, HAIR_LT, 1);
    }, HAIR_OUT);
    return;
  }
}

/* ==========================================================================
 * 5. 衣袍
 * ========================================================================== */

// 交领配色小工具：由主色 + 染料生成整套配色
function robePalette(main, o = {}) {
  const acc = o.acc; // 已解析好的点缀色（染料 or 原配）
  return {
    main,
    lt: o.lt || lighten(main, 0.18),
    hi: o.hi || lighten(main, 0.4),
    sh: o.sh || darken(main, 0.3),
    dp: o.dp || darken(main, 0.52),
    acc,
    accLt: lighten(acc, 0.34),
    accHi: lighten(acc, 0.56),
    accSh: darken(acc, 0.32),
    accDp: darken(acc, 0.56),
    inner: o.inner || '#eae4d3',
    innerSh: o.innerSh || '#c2beae',
    innerDp: o.innerDp || '#969487',
  };
}

function collarColors(p, over = {}) {
  return {
    inner: over.inner || p.inner,
    innerSh: over.innerSh || p.innerSh,
    innerDp: over.innerDp || p.innerDp,
    lapel: over.lapel || p.lt,
    lapelHi: over.lapelHi || p.hi,
    lapelSh: over.lapelSh || p.sh,
    edge: over.edge || p.acc,
    edgeLt: over.edgeLt || p.accLt,
    edgeSh: over.edgeSh || p.accSh,
  };
}

// 窄袖（墨衣、夜行、甲胄内衬）
function sleevesNarrow(d, p, cuff, extra) {
  const P = [[29,52],[34,52],[36,59],[35,68],[33,77],[32,86],[27,86],[26,79],[25,70],[25,62],[27,56]];
  layerPair(d, (L) => {
    poly(L, P, p.main);
    const m = polyMask(P);
    fillMasked(L, m, (T) => {
      poly(T, [[29,53],[32,53],[31,62],[29,74],[28,86],[27,86],[26,79],[25,70],[25,62]], p.lt);
      poly(T, [[33,54],[35,59],[34,68],[33,77],[32,86],[35,86],[35,76],[36,66],[35,57]], p.sh);
      line(T, 31, 66, 30, 78, p.sh, 1, 0.85);
      line(T, 29, 60, 28, 70, p.lt, 1, 0.9);
      line(T, 32, 74, 31, 84, p.sh, 1, 0.7);
      if (extra) extra(T);
      if (cuff) {
        poly(T, [[26,82],[33,82],[32,86],[27,86]], cuff.base);
        rect(T, 27, 83, 3, 1, cuff.lt || lighten(cuff.base, 0.3));
        rect(T, 31, 83, 2, 3, cuff.sh || darken(cuff.base, 0.3), 0.9);
      }
    });
  }, INK);
}

// 中袖（竹影、白裘）
function sleevesMedium(d, p, cuff, extra) {
  const P = [[28,52],[35,52],[37,59],[38,68],[38,77],[37,83],[35,88],[24,89],[21,86],[21,79],[22,70],[23,62],[25,56]];
  layerPair(d, (L) => {
    poly(L, P, p.main);
    const m = polyMask(P);
    fillMasked(L, m, (T) => {
      // 外侧受光
      poly(T, [[28,53],[32,53],[34,62],[35,72],[34,82],[32,87],[24,88],[21,85],[21,79],[22,70],[23,62]], p.lt);
      // 内侧暗面
      poly(T, [[35,54],[37,59],[38,68],[38,77],[37,83],[35,88],[34,88],[36,82],[37,74],[36,64],[34,57]], p.sh);
      // 袖口阴影
      poly(T, [[34,83],[38,83],[35,88],[33,88],[24,89],[23,87]], p.dp, 0.85);
      line(T, 28, 62, 27, 76, p.sh, 1, 0.85);
      line(T, 25, 70, 25, 82, p.lt, 1, 0.8);
      line(T, 31, 72, 30, 84, p.lt, 1, 0.75);
      if (cuff) {
        // 袖口镶边
        poly(T, [[21,84],[38,83],[36,88],[24,89]], cuff.base);
        rect(T, 24, 85, 8, 1, cuff.lt || lighten(cuff.base, 0.35));
        poly(T, [[32,84],[38,83],[36,88],[32,88]], cuff.sh || darken(cuff.base, 0.3), 0.9);
      }
      if (extra) extra(T);
    });
  }, INK);
}

// 宽袖（绯衣、金缕）
function sleevesWide(d, p, cuff, lining, extra) {
  const P = [[28,52],[35,52],[38,59],[40,68],[41,77],[40,84],[38,89],[23,90],[19,87],[19,82],[21,74],[22,66],[23,59],[25,54]];
  layerPair(d, (L) => {
    poly(L, P, p.main);
    const m = polyMask(P);
    fillMasked(L, m, (T) => {
      // 外侧受光
      poly(T, [[28,53],[32,53],[35,61],[37,71],[37,81],[35,88],[24,89],[19,86],[19,82],[21,74],[22,66],[23,59]], p.lt);
      poly(T, [[28,54],[30,57],[31,66],[29,78],[27,86],[25,89],[21,86],[23,74],[25,62]], p.hi, 0.55);
      // 内侧暗面
      poly(T, [[35,54],[38,59],[40,68],[41,77],[40,84],[38,89],[35,89],[37,83],[38,76],[37,66],[34,58]], p.sh);
      poly(T, [[38,70],[40,78],[40,84],[38,89],[37,89],[38,82]], p.dp, 0.8);
      // 垂褶
      line(T, 32, 58, 33, 76, p.sh, 1, 0.8);
      line(T, 28, 62, 26, 80, p.lt, 1, 0.85);
      line(T, 30, 68, 29, 84, p.sh, 1, 0.65);
      line(T, 34, 74, 34, 86, p.sh, 1, 0.75);
      // 袖口内衬
      if (lining) {
        poly(T, [[26,88],[39,86],[38,90],[24,91]], lining.base || lining);
        poly(T, [[34,87],[39,86],[38,90],[35,90]], lining.sh || darken(lining.base || lining, 0.3), 0.9);
      }
      // 袖口宽镶边
      if (cuff) {
        poly(T, [[19,83],[41,82],[38,89],[23,90],[19,87]], cuff.base);
        poly(T, [[19,83],[41,82],[41,84],[19,85]], cuff.lt || lighten(cuff.base, 0.35));
        poly(T, [[33,84],[41,82],[38,89],[33,90]], cuff.sh || darken(cuff.base, 0.3), 0.9);
        // 金线小纹
        px(T, 25, 86, cuff.hi || lighten(cuff.base, 0.55)); px(T, 29, 86, cuff.hi || lighten(cuff.base, 0.55));
        px(T, 36, 86, cuff.sh || darken(cuff.base, 0.3));
      }
      if (extra) extra(T);
    });
  }, INK);
}

/* ---------- 纹样小件 ---------- */

// 竹叶（dir=1 斜向左下，dir=-1 斜向右下）
function bambooLeaf(T, x, y, dir, c, sh) {
  px(T, x, y, c);
  px(T, x + dir, y + 1, c, 0.9);
  px(T, x + 2 * dir, y + 2, c);
  px(T, x + 3 * dir, y + 3, c, 0.92);
  px(T, x + dir, y + 2, sh || c, 0.55);
  px(T, x + 2 * dir, y + 1, sh || c, 0.45);
  // 侧叶
  px(T, x + dir, y - 1, c, 0.85);
  px(T, x + 2 * dir, y - 1, c, 0.85);
  px(T, x + 3 * dir, y, c, 0.75);
}

// 云纹（织金小云头）
function ornCloud(T, x, y, c, lt, sh) {
  px(T, x + 1, y, c); px(T, x + 2, y, c, 0.95);
  px(T, x, y + 1, c, 0.9); px(T, x + 3, y + 1, c, 0.9);
  px(T, x + 1, y + 1, lt || c, 0.95); px(T, x + 2, y + 2, c, 0.9);
  px(T, x, y + 2, c, 0.85); px(T, x + 1, y + 3, c, 0.8);
  px(T, x + 3, y + 2, sh || c, 0.7); px(T, x + 4, y + 1, c, 0.65);
}

// 雪花 / 冰纹
function snowflake(T, x, y, c, a = 1) {
  px(T, x, y, c, a);
  px(T, x - 1, y, c, a * 0.8); px(T, x + 1, y, c, a * 0.8);
  px(T, x, y - 1, c, a * 0.8); px(T, x, y + 1, c, a * 0.8);
  px(T, x - 1, y - 1, c, a * 0.5); px(T, x + 1, y + 1, c, a * 0.5);
  px(T, x + 1, y - 1, c, a * 0.5); px(T, x - 1, y + 1, c, a * 0.5);
}

// 云鹤（金缕华服上的翔鹤）：约 12×13 像素，头向右上
function crane(T, x, y, c, lt, sh) {
  const W = '#f4eede', W2 = '#d8d1be';
  // 双翼上扬
  line(T, x + 3, y + 5, x - 1, y + 1, W, 2);
  line(T, x, y + 1, x + 1, y - 1, W2, 1);
  line(T, x + 5, y + 4, x + 8, y, W, 2);
  line(T, x + 7, y, x + 10, y - 2, W2, 1);
  // 鹤身
  poly(T, [[x + 3, y + 4], [x + 6, y + 3], [x + 9, y + 5], [x + 8, y + 7], [x + 4, y + 7], [x + 2, y + 6]], W);
  px(T, x + 4, y + 6, W2); px(T, x + 6, y + 6, W2); px(T, x + 7, y + 5, W2);
  // 颈 + 头（向右上）
  line(T, x + 7, y + 4, x + 10, y + 2, W2, 1);
  px(T, x + 10, y + 2, W); px(T, x + 11, y + 2, c);
  px(T, x + 10, y + 1, '#c24d3a');
  // 腿 + 尾
  line(T, x + 3, y + 7, x + 1, y + 11, c, 1);
  line(T, x + 5, y + 7, x + 4, y + 12, c, 1);
  px(T, x + 4, y + 12, sh || c);
  // 翼羽金线
  line(T, x + 2, y + 4, x - 1, y + 2, c, 1, 0.75);
  line(T, x + 5, y + 3, x + 8, y + 1, c, 1, 0.75);
  px(T, x + 9, y, c); px(T, x + 2, y + 2, c, 0.7);
  px(T, x + 1, y - 1, W2, 0.8);
}

/* ---------- 各袍 ---------- */

function drawRobe_ink(d, s) {
  const P = robePalette('#2e4a53', {
    acc: s.accent, lt: '#3c5e67', hi: '#5a8088', sh: '#203740', dp: '#162a31',
    inner: '#e9e3d2', innerSh: '#bdbaa9', innerDp: '#8f8d80',
  });
  drawBoots(d, { base: '#23272c', light: '#3b4047', shadow: '#15181c', cuff: P.accSh });

  // 下摆 + 躯干
  const skirt = [[36,77],[60,77],[63,88],[66,100],[69,112],[68,117],[65,120],[31,120],[28,117],[27,112],[30,100],[33,88]];
  const sm = polyMask(skirt);
  layer(d, (L) => {
    poly(L, skirt, P.main);
    fillMasked(L, sm, (T) => {
      // 右侧暗面
      poly(T, [[56,77],[61,77],[64,90],[68,104],[71,120],[62,120],[59,106],[55,90]], P.sh);
      poly(T, [[60,78],[63,90],[68,106],[70,120],[67,120],[64,106],[60,90]], P.dp);
      // 左侧受光
      poly(T, [[36,78],[40,78],[36,96],[33,112],[32,120],[28,120],[30,108],[33,94]], P.lt);
      poly(T, [[37,80],[39,80],[36,96],[34,108],[33,112]], P.hi, 0.5);
      // 衣褶
      line(T, 44, 82, 39, 104, P.sh, 1);
      line(T, 43, 86, 38, 108, P.lt, 1, 0.9);
      line(T, 51, 82, 49, 100, P.sh, 1);
      line(T, 57, 86, 58, 114, P.sh, 1);
      line(T, 54, 92, 55, 116, P.lt, 1, 0.9);
      line(T, 61, 94, 63, 116, P.dp, 1, 0.8);
      // 下摆镶边
      poly(T, [[27,115],[70,115],[70,121],[27,121]], P.acc);
      poly(T, [[27,115],[70,115],[70,117],[27,117]], P.accSh, 0.85);
      rect(T, 29, 118, 14, 1, P.accLt);
      rect(T, 50, 118, 10, 1, P.accLt, 0.75);
      // 中缝：露出月白内裙 + 镶边
      poly(T, [[47,104],[50,104],[56,121],[40,121]], P.inner);
      poly(T, [[47,104],[48,104],[44,121],[40,121]], '#f7f3e5');
      poly(T, [[49,105],[50,104],[56,121],[53,121]], P.innerSh);
      line(T, 47, 104, 40, 121, P.innerSh, 1);
      line(T, 46, 103, 39, 121, P.acc, 2);
      line(T, 51, 103, 58, 121, P.acc, 2);
      line(T, 46, 103, 39, 121, P.accLt, 1, 0.8);
      // 开衩顶暗影
      poly(T, [[46,103],[51,103],[52,107],[45,107]], P.dp, 0.75);
    });
    // 躯干
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,49],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      line(T, 41, 59, 39, 73, P.sh, 1);
      line(T, 55, 60, 52, 74, P.sh, 1);
      line(T, 52, 58, 50, 68, P.lt, 1, 0.8);
      // 胸前暗纹：云水一线
      px(T, 37, 63, P.hi, 0.7); px(T, 38, 62, P.hi, 0.7); px(T, 39, 62, P.hi, 0.6);
      px(T, 58, 66, P.lt, 0.8); px(T, 57, 65, P.lt, 0.8);
    });
    drawCollar(L, collarColors(P, { lapel: P.lt, lapelHi: P.hi, lapelSh: P.sh }));
  }, INK);

  // 腰带 + 结 + 穗子 + 玉佩
  layer(d, (L) => {
    poly(L, [[35,74],[61,74],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,74],[61,74],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 75, 9, 2, P.accLt);
    rect(L, 36, 74, 25, 1, P.accLt);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 结
    poly(L, [[43,72],[48,72],[50,76],[48,81],[44,81],[42,78]], P.acc);
    line(L, 45, 75, 45, 79, P.accSh, 2);
    line(L, 44, 74, 47, 74, P.accLt, 1);
    px(L, 48, 77, P.accHi); px(L, 43, 79, P.accDp);
    // 垂带
    poly(L, [[43,80],[46,80],[45,90],[42,92],[40,90]], P.acc);
    poly(L, [[46,80],[49,80],[49,88],[47,93],[45,92],[46,86]], P.acc);
    line(L, 44, 82, 43, 89, P.accSh, 1);
    line(L, 47, 82, 47, 89, P.accLt, 1);
    // 穗子
    line(L, 42, 92, 41, 96, P.accSh, 1);
    line(L, 44, 92, 43, 97, P.acc, 1);
    line(L, 46, 93, 47, 98, P.accSh, 1);
    line(L, 48, 91, 49, 96, P.acc, 1);
    px(L, 42, 93, P.accLt); px(L, 45, 93, P.accLt);
    // 青玉坠
    line(L, 55, 80, 56, 84, P.accSh, 1);
    poly(L, [[55,84],[58,84],[59,87],[57,90],[55,88],[54,86]], JADE);
    px(L, 56, 85, JADE_LT); px(L, 57, 85, JADE_LT); px(L, 58, 87, JADE_SH);
    px(L, 56, 88, JADE_SH);
    line(L, 57, 90, 57, 93, P.acc, 1);
    px(L, 56, 94, P.accLt); px(L, 58, 94, P.accSh);
  }, INK);

  sleevesNarrow(d, P, { base: P.acc, lt: P.accLt, sh: P.accSh });
  drawHands(d);
}

/* ---- 竹影素衣：月白开襟长衫，浅青内裙，竹青滚边与竹叶 ---- */
function drawRobe_bamboo(d, s) {
  const P = robePalette('#e8e4d5', {
    acc: s.accent, lt: '#f6f3e8', hi: '#fffdf6', sh: '#c3c8b8', dp: '#9ba594',
    inner: '#f5f2e6', innerSh: '#d5d2c2', innerDp: '#a9a695',
  });
  const CEL = '#c8d5c5', CEL_LT = '#dde7da', CEL_SH = '#9fb3a1', CEL_DP = '#7f9585';
  // 固定竹青：让竹影在任意染料（尤其月白）下都保留辨识度
  const G = '#5d7f58', G_LT = '#7c9d74', G_DK = '#45623f', G_DP = '#3b5437';
  drawBoots(d, { base: '#3c4a41', light: '#5c6e61', shadow: '#222c26', cuff: G_DK, toe: P.acc });

  // 内层浅青长裙（中缝可见）
  const innerPts = [[40,78],[56,78],[61,94],[64,108],[64,118],[62,120],[34,120],[32,118],[32,108],[35,94]];
  layer(d, (L) => {
    poly(L, innerPts, CEL);
    fillMasked(L, polyMask(innerPts), (T) => {
      poly(T, [[54,79],[59,94],[63,108],[64,120],[57,120],[55,106],[52,92]], CEL_SH);
      poly(T, [[48,80],[50,80],[52,106],[54,120],[50,120],[47,104],[46,90]], CEL_SH, 0.75);
      poly(T, [[41,79],[45,79],[43,96],[40,112],[39,120],[34,120],[34,108],[37,94]], CEL_LT);
      line(T, 44, 84, 41, 108, CEL_DP, 1, 0.7);
      line(T, 51, 86, 54, 110, CEL_DP, 1, 0.65);
      // 内裙下摆：竹青细边 + 染料镶线
      poly(T, [[31,115],[65,115],[65,121],[31,121]], P.acc, 0.95);
      poly(T, [[31,115],[65,115],[65,117],[31,117]], P.accSh, 0.7);
      rect(T, 33, 119, 13, 1, P.accLt, 0.85);
      line(T, 31, 114, 65, 114, G_DK, 1, 0.85);
      // 竹叶暗纹
      bambooLeaf(T, 43, 109, 1, G, G_DK);
      bambooLeaf(T, 52, 100, -1, G, G_DK);
      px(T, 48, 114, G_DK, 0.75); px(T, 49, 115, G_DK, 0.7);
    });
  }, INK);

  // 外层月白开襟两片
  const outerL = [[36,77],[47,77],[46,88],[44,100],[41,110],[39,117],[40,120],[27,120],[24,117],[25,109],[28,98],[31,89],[34,82]];
  const outerR = [[49,77],[60,77],[62,86],[65,94],[68,104],[71,113],[70,118],[66,120],[57,120],[56,117],[55,110],[52,101],[51,90]];
  layer(d, (L) => {
    poly(L, outerL, P.main);
    poly(L, outerR, P.main);
    fillMasked(L, polyMask(outerL), (T) => {
      poly(T, [[36,78],[39,78],[36,94],[32,108],[29,120],[25,120],[24,116],[26,108],[29,97],[32,88]], P.lt);
      poly(T, [[30,98],[32,96],[29,108],[27,116],[26,116],[28,106]], P.hi, 0.8);
      poly(T, [[44,78],[47,78],[44,100],[41,110],[39,120],[36,120],[38,112],[41,102],[44,90]], P.sh);
      line(T, 36, 86, 31, 108, P.sh, 1, 0.8);
      line(T, 34, 92, 29, 110, P.lt, 1, 0.9);
      line(T, 39, 96, 35, 114, P.sh, 1, 0.65);
      // 镶边：染料 + 固定竹青细线（里侧）
      line(T, 46, 77, 44, 100, P.acc, 2);
      line(T, 44, 100, 39, 118, P.acc, 2);
      line(T, 46, 77, 44, 100, P.accLt, 1, 0.7);
      line(T, 45, 79, 43, 100, G_DK, 1, 0.85);
      line(T, 43, 100, 38, 118, G_DK, 1, 0.85);
      poly(T, [[23,116],[41,116],[41,121],[23,121]], P.acc);
      poly(T, [[23,116],[41,116],[41,118],[23,118]], P.accSh, 0.8);
      rect(T, 25, 119, 12, 1, P.accLt, 0.9);
      line(T, 24, 115, 40, 115, G_DK, 1, 0.9);
      // 竹叶纹（固定竹青）
      bambooLeaf(T, 31, 100, 1, G, G_DK);
      bambooLeaf(T, 35, 108, 1, G, G_DK);
      bambooLeaf(T, 29, 109, 1, G, G_DK);
      line(T, 33, 105, 33, 111, G_DP, 1, 0.85);
      line(T, 35, 94, 34, 99, G_DP, 1, 0.8);
      line(T, 33, 84, 30, 94, P.hi, 1, 0.8);
    });
    fillMasked(L, polyMask(outerR), (T) => {
      poly(T, [[56,78],[60,78],[62,86],[65,94],[68,104],[71,113],[70,120],[66,120],[68,112],[65,102],[62,92],[58,84]], P.sh);
      poly(T, [[66,106],[71,114],[70,119],[67,120],[67,114]], P.dp, 0.8);
      poly(T, [[50,78],[54,78],[55,94],[58,106],[59,120],[56,120],[56,110],[52,100],[51,88]], P.lt, 0.9);
      line(T, 56, 86, 60, 106, P.sh, 1, 0.8);
      line(T, 58, 96, 64, 114, P.dp, 1, 0.55);
      line(T, 52, 86, 54, 98, P.lt, 1, 0.9);
      line(T, 50, 77, 52, 100, P.acc, 2);
      line(T, 52, 100, 57, 118, P.acc, 2);
      line(T, 50, 77, 52, 100, P.accLt, 1, 0.65);
      line(T, 51, 79, 53, 100, G_DK, 1, 0.8);
      line(T, 53, 100, 58, 118, G_DK, 1, 0.8);
      poly(T, [[55,116],[73,116],[73,121],[55,121]], P.acc);
      poly(T, [[55,116],[73,116],[73,118],[55,118]], P.accSh, 0.8);
      rect(T, 58, 119, 10, 1, P.accLt, 0.85);
      line(T, 56, 115, 72, 115, G_DK, 1, 0.9);
      bambooLeaf(T, 62, 101, -1, G, G_DK);
      bambooLeaf(T, 66, 109, -1, G, G_DK);
      bambooLeaf(T, 60, 110, -1, G, G_DK);
      line(T, 63, 106, 63, 112, G_DP, 1, 0.85);
      line(T, 63, 86, 65, 91, G_DP, 1, 0.8);
    });
  }, INK);

  // 躯干 + 交领
  layer(d, (L) => {
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,49],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp, 0.85);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,74],[34,68],[33,60]], P.hi, 0.65);
      line(T, 41, 59, 39, 73, P.sh, 1, 0.85);
      line(T, 55, 60, 52, 74, P.sh, 1, 0.8);
      line(T, 52, 58, 50, 68, P.lt, 1, 0.7);
      // 胸前竹叶暗纹（固定竹青）
      px(T, 36, 63, G, 0.9); px(T, 37, 64, G, 0.9); px(T, 38, 65, G, 0.8); px(T, 37, 65, G_DK, 0.8);
      px(T, 58, 64, G, 0.85); px(T, 57, 65, G, 0.85); px(T, 58, 66, G_DK, 0.75);
    });
    drawCollar(L, collarColors(P, {
      lapel: '#d7e0d3', lapelHi: '#eef3e9', lapelSh: '#a9b8a7',
      edge: P.acc, edgeLt: P.accLt, edgeSh: P.accSh,
    }));
    // 领缘竹青细线
    line(L, 54, 50, 42, 73, G_DK, 1, 0.9);
    px(L, 43, 52, G, 0.9); px(L, 44, 54, G, 0.9); px(L, 44, 58, G, 0.85);
  }, INK);

  // 腰带 + 垂带 + 竹节玉坠
  layer(d, (L) => {
    poly(L, [[35,74],[61,74],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,74],[61,74],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 75, 10, 2, P.accLt);
    rect(L, 36, 74, 25, 1, P.accHi, 0.8);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 固定竹青腰缘（染料为月白时仍保住竹青）
    rect(L, 37, 81, 22, 1, G_DK, 0.95);
    rect(L, 36, 75, 1, 4, G_DK, 0.9);
    rect(L, 60, 75, 1, 4, G_DK, 0.9);
    // 结
    ellipse(L, 45, 77, 3.2, 3.4, P.acc);
    px(L, 44, 75, P.accHi); px(L, 45, 75, P.accHi); px(L, 47, 78, P.accSh); px(L, 45, 79, P.accSh);
    px(L, 44, 77, P.accSh);
    px(L, 47, 75, G_DK); px(L, 43, 78, G_DK);
    // 细长垂带
    poly(L, [[43,80],[46,80],[45,88],[43,94],[40,95],[39,93],[42,86]], P.acc);
    poly(L, [[46,80],[49,80],[49,88],[48,94],[46,97],[44,96],[46,90],[45,85]], P.acc);
    line(L, 44, 82, 42, 92, P.accSh, 1, 0.85);
    line(L, 47, 82, 47, 91, P.accLt, 1, 0.9);
    line(L, 42, 86, 40, 93, G_DK, 1, 0.7);
    // 穗子
    line(L, 41, 95, 40, 99, P.accSh, 1); line(L, 43, 95, 43, 99, P.acc, 1);
    line(L, 45, 97, 45, 100, P.accSh, 1); line(L, 47, 96, 47, 100, P.acc, 1);
    px(L, 42, 96, P.accHi);
    // 竹节玉坠
    line(L, 55, 80, 56, 84, G_DK, 1);
    poly(L, [[55,84],[58,84],[58,88],[56,91],[54,87]], JADE);
    px(L, 56, 85, JADE_LT); px(L, 57, 85, JADE_LT); px(L, 57, 88, JADE_SH); px(L, 55, 88, JADE_SH);
    px(L, 55, 87, JADE_SH); px(L, 58, 87, JADE_SH);
    px(L, 57, 86, JADE_LT);
    line(L, 57, 91, 57, 93, P.acc, 1);
    px(L, 56, 94, P.accLt); px(L, 58, 94, P.accSh);
  }, INK);

  // 中袖 + 竹青暗纹 + 染料袖缘
  sleevesMedium(d, P, { base: P.acc, lt: P.accLt, sh: P.accSh }, (T) => {
    bambooLeaf(T, 27, 67, 1, G, G_DK);
    bambooLeaf(T, 31, 74, 1, G, G_DK);
    line(T, 21, 84, 38, 83, G_DK, 1, 0.9);
    px(T, 31, 60, G, 0.75); px(T, 32, 61, G, 0.75);
  });
  drawHands(d);
}

/* ---- 烟雨绯衣：绯红织金宽袖，月白内裙，金边 ---- */
function drawRobe_rain(d, s) {
  const P = robePalette('#a63c34', {
    acc: s.accent, lt: '#c15545', hi: '#dd7f62', sh: '#7c2a2c', dp: '#5a1e24',
    inner: '#eee7d6', innerSh: '#c9c0ac', innerDp: '#9c9483',
  });
  drawBoots(d, { base: '#332326', light: '#4e3638', shadow: '#1c1315', cuff: P.accSh, toe: P.acc });

  // 内层月白长裙
  const innerPts = [[41,78],[55,78],[59,94],[62,108],[63,118],[61,120],[35,120],[33,118],[34,108],[37,94]];
  layer(d, (L) => {
    poly(L, innerPts, P.inner);
    fillMasked(L, polyMask(innerPts), (T) => {
      poly(T, [[52,79],[56,92],[60,106],[63,120],[56,120],[54,106],[50,90]], P.innerSh);
      poly(T, [[48,80],[50,80],[52,106],[55,120],[51,120],[47,106],[46,90]], P.innerSh, 0.7);
      poly(T, [[42,79],[46,79],[44,96],[41,112],[40,120],[35,120],[34,108],[37,94]], '#faf6ec');
      line(T, 44, 86, 41, 108, P.innerDp, 1, 0.6);
      line(T, 50, 88, 53, 112, P.innerDp, 1, 0.55);
      line(T, 57, 92, 59, 112, P.innerDp, 1, 0.5);
      // 内裙下摆金边
      poly(T, [[32,115],[64,115],[64,121],[32,121]], P.acc);
      poly(T, [[32,115],[64,115],[64,117],[32,117]], P.accSh, 0.85);
      rect(T, 37, 118, 14, 1, P.accLt, 0.9);
      rect(T, 54, 118, 7, 1, P.accLt, 0.7);
      // 织金小团花
      ornCloud(T, 46, 100, P.acc, P.accLt);
      ornCloud(T, 52, 94, P.acc, P.accLt);
      ornCloud(T, 42, 109, P.acc, P.accLt);
      px(T, 55, 108, P.acc, 0.8); px(T, 54, 107, P.acc, 0.8);
    });
  }, INK);

  // 外层绯红外衫（开襟两片）
  const outerL = [[36,77],[46,77],[44,90],[42,102],[42,112],[40,119],[38,120],[25,120],[23,116],[24,108],[28,96],[32,86]];
  const outerR = [[50,77],[60,77],[64,86],[68,96],[72,108],[73,116],[71,120],[58,120],[56,119],[54,112],[54,102],[52,90]];
  layer(d, (L) => {
    poly(L, outerL, P.main);
    poly(L, outerR, P.main);
    fillMasked(L, polyMask(outerL), (T) => {
      poly(T, [[36,78],[40,78],[36,94],[30,108],[28,120],[25,120],[23,114],[27,100],[31,88]], P.lt);
      poly(T, [[28,98],[31,94],[28,108],[26,118],[24,118],[26,108]], P.hi, 0.65);
      poly(T, [[43,78],[46,78],[47,84],[44,100],[42,112],[40,120],[36,120],[39,112],[41,101],[43,90]], P.sh);
      line(T, 37, 86, 32, 106, P.sh, 1, 0.85);
      line(T, 35, 90, 30, 110, P.lt, 1, 0.85);
      line(T, 39, 96, 36, 114, P.sh, 1, 0.7);
      // 金边：内缘 + 下摆
      line(T, 45, 77, 43, 100, P.acc, 2);
      line(T, 43, 100, 39, 119, P.acc, 2);
      line(T, 45, 77, 43, 100, P.accLt, 1, 0.7);
      poly(T, [[21,116],[42,116],[42,121],[21,121]], P.acc);
      poly(T, [[21,116],[42,116],[42,118],[21,118]], P.accSh, 0.8);
      rect(T, 23, 119, 12, 1, P.accLt);
      // 织金云纹
      ornCloud(T, 29, 100, P.acc, P.accLt);
      ornCloud(T, 33, 108, P.acc, P.accLt);
      px(T, 33, 88, P.acc, 0.85); px(T, 35, 90, P.acc, 0.85); px(T, 31, 92, P.acc, 0.8);
      px(T, 27, 94, P.acc, 0.75); px(T, 36, 100, P.acc, 0.7);
    });
    fillMasked(L, polyMask(outerR), (T) => {
      poly(T, [[56,78],[60,78],[64,86],[68,96],[72,108],[73,120],[68,120],[66,108],[62,96],[58,86]], P.sh);
      poly(T, [[68,100],[72,108],[73,120],[69,120],[69,112],[66,102]], P.dp, 0.85);
      poly(T, [[51,78],[55,78],[56,94],[58,106],[59,120],[56,120],[56,112],[53,102],[52,90]], P.lt, 0.9);
      line(T, 56, 86, 62, 104, P.sh, 1, 0.85);
      line(T, 58, 94, 66, 114, P.dp, 1, 0.6);
      line(T, 53, 88, 55, 100, P.lt, 1, 0.85);
      line(T, 49, 77, 51, 100, P.acc, 2);
      line(T, 51, 100, 57, 119, P.acc, 2);
      line(T, 49, 77, 51, 100, P.accLt, 1, 0.65);
      poly(T, [[54,116],[75,116],[75,121],[54,121]], P.acc);
      poly(T, [[54,116],[75,116],[75,118],[54,118]], P.accSh, 0.8);
      rect(T, 57, 119, 12, 1, P.accLt, 0.85);
      ornCloud(T, 59, 98, P.acc, P.accLt);
      ornCloud(T, 64, 106, P.acc, P.accLt);
      px(T, 62, 88, P.acc, 0.85); px(T, 64, 90, P.acc, 0.85);
      px(T, 66, 98, P.acc, 0.75); px(T, 67, 112, P.acc, 0.7);
    });
  }, INK);

  // 躯干 + 交领（金边）
  layer(d, (L) => {
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,49],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp, 0.85);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,74],[34,68],[33,60]], P.hi, 0.55);
      line(T, 41, 59, 39, 73, P.sh, 1, 0.85);
      line(T, 55, 60, 52, 74, P.sh, 1, 0.8);
      line(T, 52, 58, 50, 68, P.lt, 1, 0.7);
      // 胸前织金云纹
      ornCloud(T, 36, 62, P.acc, P.accLt);
      ornCloud(T, 55, 64, P.acc, P.accLt);
      px(T, 38, 70, P.acc, 0.8); px(T, 58, 71, P.acc, 0.8);
    });
    drawCollar(L, collarColors(P, {
      lapel: '#b84a3d', lapelHi: '#d66a54', lapelSh: '#7c2a2c',
      inner: '#f1ead9', innerSh: '#cec5b1', innerDp: '#9c9483',
      edge: P.acc, edgeLt: P.accLt, edgeSh: P.accSh,
    }));
  }, INK);

  // 金腰带 + 玉扣 + 金穗 + 玉佩
  layer(d, (L) => {
    poly(L, [[35,74],[61,74],[61,78],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,74],[61,74],[61,78],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 75, 10, 2, P.accLt);
    rect(L, 36, 74, 25, 1, P.accHi, 0.8);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 中央玉扣
    ellipse(L, 48, 77, 3.2, 3.2, P.acc);
    px(L, 46, 76, P.accHi); px(L, 47, 75, P.accHi); px(L, 49, 79, P.accDp);
    poly(L, [[46,75],[50,75],[51,77],[50,79],[46,79],[45,77]], JADE);
    px(L, 46, 76, JADE_LT); px(L, 47, 76, JADE_LT); px(L, 49, 78, JADE_SH); px(L, 46, 78, JADE_SH);
    px(L, 48, 77, '#8a3a2e');
    // 左侧结 + 金穗
    poly(L, [[41,73],[46,73],[47,77],[45,81],[42,81],[40,78]], P.acc);
    line(L, 43, 75, 43, 79, P.accSh, 2);
    px(L, 42, 74, P.accHi); px(L, 45, 74, P.accHi);
    poly(L, [[41,80],[44,80],[43,89],[41,94],[38,93],[39,88]], P.acc);
    poly(L, [[44,80],[47,80],[47,88],[45,95],[43,94],[44,87]], P.acc);
    line(L, 42, 82, 41, 90, P.accSh, 1);
    line(L, 46, 82, 45, 91, P.accLt, 1);
    line(L, 40, 94, 39, 99, P.acc, 1); line(L, 42, 95, 42, 100, P.accLt, 1);
    line(L, 44, 95, 44, 101, P.acc, 1); line(L, 46, 94, 47, 99, P.accSh, 1);
    px(L, 40, 96, P.accHi); px(L, 44, 97, P.accHi);
    // 右侧玉佩
    line(L, 55, 80, 56, 84, P.accSh, 1);
    poly(L, [[54,84],[58,84],[59,87],[57,90],[55,88],[53,86]], JADE);
    px(L, 55, 85, JADE_LT); px(L, 56, 85, JADE_LT); px(L, 58, 88, JADE_SH); px(L, 56, 89, JADE_SH);
    line(L, 57, 90, 57, 94, P.acc, 1);
    px(L, 56, 95, P.accLt); px(L, 58, 95, P.accSh);
    px(L, 56, 84, P.accHi); px(L, 55, 83, P.acc);
  }, INK);

  sleevesWide(d, P, { base: P.acc, lt: P.accLt, hi: P.accHi, sh: P.accSh }, { base: P.inner, sh: P.innerSh }, (T) => {
    // 袖身织金云纹
    ornCloud(T, 29, 61, P.acc, P.accLt);
    px(T, 33, 69, P.acc, 0.8); px(T, 34, 70, P.acc, 0.8); px(T, 35, 69, P.acc, 0.7);
    px(T, 28, 72, P.acc, 0.75); px(T, 29, 73, P.acc, 0.75);
    line(T, 23, 70, 22, 82, P.acc, 1, 0.55);
    // 袖口金线回纹
    px(T, 22, 86, P.accHi); px(T, 25, 87, P.accHi); px(T, 28, 86, P.accHi); px(T, 31, 87, P.accHi); px(T, 34, 86, P.accHi); px(T, 37, 86, P.accHi);
  });
  drawHands(d);
}

/* ---- 听雨掌柜：赭石短袄，米白内衬，墨绿围裳，挽袖 ---- */
function drawRobe_merchant(d, s) {
  const P = robePalette('#b47e48', {
    acc: s.accent, lt: '#cf9a5e', hi: '#e8bd86', sh: '#8a5c32', dp: '#684222',
    inner: '#eae1cd', innerSh: '#c9bfa8', innerDp: '#a39a86',
  });
  const AP = { base: '#3b5643', lt: '#53725b', hi: '#6e8d73', sh: '#2b4033', dp: '#1c2b22' };
  drawPants(d, { base: '#3a3530', light: '#544c43', shadow: '#211e1b', topY: 84 });
  drawBoots(d, { base: '#2b2622', light: '#4a4139', shadow: '#171412', cuff: P.accSh });

  // 米白内衬（下摆）
  const innerPts = [[36,77],[60,77],[62,84],[62,90],[60,95],[58,97],[38,97],[36,95],[34,90],[34,84]];
  layer(d, (L) => {
    poly(L, innerPts, P.inner);
    fillMasked(L, polyMask(innerPts), (T) => {
      poly(T, [[54,78],[60,78],[62,90],[58,97],[52,97],[56,88],[55,82]], P.innerSh);
      poly(T, [[36,78],[40,78],[38,90],[37,96],[36,95],[34,90],[34,84]], '#faf5e8');
      line(T, 42, 84, 41, 96, P.innerDp, 1, 0.6);
      line(T, 52, 86, 52, 96, P.innerDp, 1, 0.55);
      poly(T, [[34,93],[62,93],[62,97],[34,97]], P.acc, 0.95);
      poly(T, [[34,93],[62,93],[62,95],[34,95]], P.accSh, 0.75);
    });
  }, INK);

  // 赭石短袄（短摆 + 前开衩）
  const jacket = [[38,51],[42,49],[54,49],[58,51],[63,54],[65,60],[63,67],[64,74],[66,81],[65,86],[63,89],[54,89],[51,86],[48,83],[45,86],[42,89],[33,89],[31,86],[30,81],[32,74],[33,67],[31,60],[33,54]];
  layer(d, (L) => {
    poly(L, jacket, P.main);
    fillMasked(L, polyMask(jacket), (T) => {
      poly(T, [[55,50],[63,54],[65,60],[63,67],[64,74],[66,81],[65,86],[63,89],[55,89],[57,82],[58,74],[58,62]], P.sh);
      poly(T, [[61,54],[65,60],[63,67],[64,74],[66,81],[65,86],[63,89],[60,89],[62,82],[62,72],[61,64],[60,58]], P.dp, 0.85);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[34,82],[32,86],[33,89],[35,88],[35,78],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,77],[34,84],[33,84],[33,74],[33,62]], P.hi, 0.55);
      line(T, 41, 59, 38, 76, P.sh, 1, 0.8);
      line(T, 43, 78, 41, 86, P.sh, 1, 0.75);
      line(T, 56, 60, 54, 74, P.sh, 1, 0.8);
      line(T, 52, 58, 50, 68, P.lt, 1, 0.7);
      // 下摆镶边
      poly(T, [[29,84],[67,84],[67,91],[29,91]], P.acc);
      poly(T, [[29,84],[67,84],[67,86],[29,86]], P.accSh, 0.8);
      rect(T, 33, 87, 8, 1, P.accLt); rect(T, 56, 87, 7, 1, P.accLt, 0.8);
      line(T, 36, 86, 34, 89, P.dp, 1); line(T, 60, 86, 62, 89, P.dp, 1);
      // 胸口小袋
      poly(T, [[35,62],[41,62],[41,68],[35,68]], P.lt);
      line(T, 35, 62, 41, 62, P.sh, 1); line(T, 35, 68, 41, 68, P.sh, 1);
      px(T, 36, 63, P.sh); px(T, 40, 67, P.sh);
      px(T, 36, 64, P.acc); px(T, 37, 64, P.acc);
    });
    drawCollar(L, collarColors(P, {
      lapel: '#cf9a5e', lapelHi: '#ecc38d', lapelSh: '#8a5c32',
      inner: '#f1ead9', innerSh: '#cfc5ae', innerDp: '#a39a86',
      edge: P.acc, edgeLt: P.accLt, edgeSh: P.accSh,
    }));
  }, INK);

  // 墨绿围裳（大口袋、下摆镶边）
  const apron = [[40,77],[56,77],[58,82],[59,90],[61,100],[62,108],[60,113],[57,115],[39,115],[36,113],[34,108],[35,100],[37,90],[38,82]];
  layer(d, (L) => {
    poly(L, apron, AP.base);
    fillMasked(L, polyMask(apron), (T) => {
      poly(T, [[52,78],[56,78],[58,82],[59,90],[61,100],[62,108],[60,113],[57,115],[52,115],[56,108],[55,98],[53,88]], AP.sh);
      poly(T, [[57,104],[61,106],[60,113],[57,115],[56,112],[58,108]], AP.dp, 0.85);
      poly(T, [[40,78],[43,78],[41,90],[39,100],[38,112],[37,114],[36,112],[35,104],[37,94]], AP.lt);
      poly(T, [[41,80],[43,80],[41,92],[39,104],[39,112],[38,112],[38,102],[40,90]], AP.hi, 0.45);
      line(T, 45, 84, 43, 112, AP.sh, 1, 0.8);
      line(T, 51, 84, 53, 112, AP.dp, 1, 0.65);
      line(T, 47, 88, 46, 112, AP.lt, 1, 0.6);
      line(T, 55, 88, 57, 110, AP.sh, 1, 0.7);
      // 围裳下摆：加深 + 镶边
      poly(T, [[33,111],[63,111],[63,117],[33,117]], AP.dp, 0.7);
      poly(T, [[33,112],[63,112],[63,116],[33,116]], P.acc, 0.95);
      poly(T, [[33,112],[63,112],[63,114],[33,114]], P.accSh, 0.7);
      rect(T, 38, 115, 12, 1, P.accLt, 0.8);
      // 大口袋 + 镶边
      poly(T, [[44,92],[55,92],[56,103],[53,105],[46,105],[43,103]], AP.lt);
      poly(T, [[44,92],[55,92],[55,94],[44,94]], AP.sh, 0.8);
      line(T, 44, 93, 43, 103, P.acc, 2);
      line(T, 55, 93, 56, 103, P.acc, 2);
      line(T, 44, 104, 55, 104, P.acc, 2);
      line(T, 45, 95, 54, 95, P.accSh, 1, 0.7);
      // 口袋插着的抹布角
      poly(T, [[46,91],[51,91],[50,95],[46,95]], P.inner);
      px(T, 47, 92, P.innerSh); px(T, 49, 93, P.innerSh);
      px(T, 49, 99, P.accSh); px(T, 50, 100, P.accSh);
    });
  }, INK);

  // 围裙腰带 + 结 + 钱袋 + 搭巾 + 竹牌
  layer(d, (L) => {
    poly(L, [[35,74],[61,74],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,74],[61,74],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 75, 10, 2, P.accLt);
    rect(L, 36, 74, 25, 1, P.accHi, 0.8);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 结 + 短垂带
    poly(L, [[44,72],[49,72],[51,76],[49,81],[45,81],[43,78]], P.acc);
    line(L, 46, 75, 46, 79, P.accSh, 2);
    line(L, 45, 74, 48, 74, P.accHi, 1);
    px(L, 49, 77, P.accHi);
    poly(L, [[45,80],[48,80],[47,88],[45,92],[43,91],[44,85]], P.acc);
    poly(L, [[48,80],[50,80],[51,87],[49,93],[47,92],[48,86]], P.acc);
    line(L, 46, 82, 45, 90, P.accSh, 1);
    line(L, 49, 83, 49, 90, P.accLt, 1);
    // 右腰钱袋（赭石浅）
    poly(L, [[54,82],[60,82],[61,86],[60,90],[56,91],[53,88],[53,84]], P.lt);
    poly(L, [[54,83],[60,83],[60,85],[54,85]], P.hi, 0.8);
    line(L, 54, 85, 53, 87, P.sh, 1); line(L, 60, 85, 61, 87, P.sh, 1);
    px(L, 57, 86, P.acc); px(L, 57, 87, P.accSh);
    line(L, 55, 82, 55, 84, P.acc, 1); line(L, 59, 82, 59, 84, P.acc, 1);
    px(L, 56, 88, P.sh); px(L, 58, 89, P.sh);
    // 左腰搭巾
    line(L, 38, 81, 39, 86, P.accSh, 1);
    poly(L, [[38,86],[43,86],[44,94],[42,97],[38,96],[37,92]], P.inner);
    poly(L, [[40,87],[43,87],[43,94],[41,96],[39,94]], P.innerSh, 0.8);
    poly(L, [[38,92],[44,92],[44,95],[42,97],[38,96]], P.acc);
    // 竹牌
    line(L, 46, 81, 46, 84, P.accSh, 1);
    rect(L, 45, 84, 4, 5, '#c9a26b'); px(L, 46, 85, '#eed9a8'); px(L, 47, 86, '#8a6a3e'); px(L, 47, 87, '#8a6a3e');
    px(L, 46, 88, '#eed9a8');
  }, INK);

  // 挽袖：上臂赭石袖 → 翻折袖口 → 小臂
  layerPair(d, (L) => {
    const P0 = [[29,52],[35,52],[37,59],[37,66],[36,73],[35,77],[26,77],[25,71],[24,63],[25,56]];
    poly(L, P0, P.main);
    fillMasked(L, polyMask(P0), (T) => {
      poly(T, [[29,53],[32,53],[33,62],[32,72],[31,77],[26,77],[25,71],[24,63]], P.lt);
      poly(T, [[34,54],[37,59],[37,66],[36,73],[35,77],[33,77],[34,68],[34,60]], P.sh);
      line(T, 30, 62, 29, 72, P.sh, 1, 0.85);
      line(T, 28, 58, 27, 68, P.lt, 1, 0.9);
      // 翻折袖口（略浅，带镶边）
      poly(T, [[25,74],[37,74],[36,79],[26,79]], P.lt);
      poly(T, [[25,74],[37,74],[37,76],[25,76]], P.hi);
      line(T, 26, 78, 36, 78, P.accSh, 2);
      line(T, 26, 78, 36, 78, P.acc, 1);
      px(T, 29, 76, P.sh); px(T, 33, 75, P.sh);
    });
  }, INK);
  // 小臂（皮肤）+ 内衬白边
  layerPair(d, (L) => {
    const P1 = [[27,78],[33,78],[34,82],[33,86],[32,87],[27,87],[26,85],[26,81]];
    poly(L, P1, SKIN);
    fillMasked(L, polyMask(P1), (T) => {
      rect(T, 27, 79, 2, 6, SKIN_LT);
      rect(T, 32, 80, 2, 6, SKIN_SH);
      line(T, 28, 83, 31, 83, SKIN_SH, 1, 0.6);
      // 袖口内衬白边
      poly(T, [[27,78],[33,78],[34,80],[27,80]], P.inner);
      rect(T, 27, 80, 6, 1, P.innerSh);
    });
  }, INK);
  drawHands(d);
}

/* ---- 夜行玄衣：玄黑窄袖劲装，靛青束腰，束腕，短摆 ---- */
function drawRobe_night(d, s) {
  const P = robePalette('#2b2f36', {
    acc: s.accent, lt: '#3b4149', hi: '#535c67', sh: '#1d2025', dp: '#111317',
    inner: '#d6d6ce', innerSh: '#a3a8a7', innerDp: '#72787b',
  });
  const LEATHER = '#3e332b', LEATHER_LT = '#5b4a3c', METAL = '#8f979b';
  drawPants(d, { base: '#25282e', light: '#343941', shadow: '#131519', topY: 84, wrap: P.acc });
  drawBoots(d, { base: '#1b1d21', light: '#33373d', shadow: '#0d0f12', cuff: P.accSh });

  // 短摆左右开衩
  const tunicL = [[36,77],[48,77],[48,86],[47,92],[45,99],[43,104],[38,104],[34,101],[32,96],[32,88],[34,82]];
  const tunicR = [[48,77],[60,77],[62,82],[64,88],[64,96],[62,101],[58,104],[53,104],[51,99],[49,92],[48,86]];
  layer(d, (L) => {
    poly(L, tunicL, P.main);
    poly(L, tunicR, P.main);
    fillMasked(L, polyMask(tunicL), (T) => {
      poly(T, [[36,78],[39,78],[37,92],[36,100],[36,104],[34,101],[32,96],[32,88]], P.lt);
      poly(T, [[43,80],[47,80],[46,92],[44,100],[43,104],[40,104],[41,98],[43,90]], P.sh);
      line(T, 40, 82, 38, 100, P.sh, 1, 0.8);
      line(T, 36, 86, 35, 98, P.lt, 1, 0.9);
      // 开襟镶边
      line(T, 48, 80, 47, 92, P.acc, 2);
      line(T, 47, 92, 43, 104, P.acc, 2);
      line(T, 48, 80, 47, 92, P.accLt, 1, 0.65);
      // 下摆镶边
      line(T, 32, 100, 44, 104, P.acc, 2);
      line(T, 32, 100, 44, 104, P.accSh, 1, 0.5);
      // 暗纹：云雷细纹
      px(T, 38, 88, P.hi, 0.7); px(T, 39, 87, P.hi, 0.7); px(T, 40, 87, P.hi, 0.6);
      px(T, 37, 94, P.hi, 0.6); px(T, 38, 93, P.hi, 0.6);
      px(T, 42, 96, P.hi, 0.55); px(T, 43, 95, P.hi, 0.55);
    });
    fillMasked(L, polyMask(tunicR), (T) => {
      poly(T, [[56,78],[60,78],[62,82],[64,88],[64,96],[62,101],[58,104],[56,104],[60,98],[61,90],[59,82]], P.sh);
      poly(T, [[62,96],[64,96],[62,101],[58,104],[56,104],[60,99]], P.dp, 0.85);
      poly(T, [[50,78],[54,78],[54,90],[56,98],[57,104],[54,104],[52,96],[50,88]], P.lt, 0.9);
      line(T, 55, 86, 57, 98, P.sh, 1, 0.8);
      line(T, 59, 88, 60, 100, P.dp, 1, 0.6);
      line(T, 48, 80, 49, 92, P.acc, 2);
      line(T, 49, 92, 53, 104, P.acc, 2);
      line(T, 48, 80, 49, 92, P.accLt, 1, 0.6);
      line(T, 52, 104, 64, 100, P.acc, 2);
      line(T, 52, 104, 64, 100, P.accSh, 1, 0.5);
      px(T, 58, 88, P.hi, 0.65); px(T, 57, 87, P.hi, 0.65);
      px(T, 60, 94, P.hi, 0.55); px(T, 59, 93, P.hi, 0.55);
    });
  }, INK);

  // 躯干 + 交领（墨黑暗纹）
  layer(d, (L) => {
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,49],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp, 0.85);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,74],[34,68],[33,60]], P.hi, 0.5);
      line(T, 41, 59, 39, 73, P.sh, 1, 0.85);
      line(T, 55, 60, 52, 74, P.sh, 1, 0.8);
      line(T, 52, 58, 50, 68, P.lt, 1, 0.7);
      // 暗纹：夜云
      px(T, 37, 63, P.hi, 0.75); px(T, 38, 62, P.hi, 0.75); px(T, 39, 62, P.hi, 0.6);
      px(T, 36, 67, P.hi, 0.6); px(T, 37, 68, P.hi, 0.6);
      px(T, 57, 65, P.lt, 0.85); px(T, 56, 64, P.lt, 0.85);
      px(T, 58, 69, P.lt, 0.7); px(T, 57, 70, P.lt, 0.7);
    });
    drawCollar(L, collarColors(P, {
      lapel: '#363b43', lapelHi: '#4a515b', lapelSh: '#1b1e23',
      inner: '#d6d6ce', innerSh: '#a3a8a7', innerDp: '#72787b',
      edge: P.acc, edgeLt: P.accLt, edgeSh: P.accSh,
    }));
  }, INK);

  // 靛青腰封 + 革带铜扣 + 结 + 皮囊
  layer(d, (L) => {
    poly(L, [[35,73],[61,73],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,73],[61,73],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 74, 10, 2, P.accLt);
    rect(L, 36, 73, 25, 1, P.accLt);
    line(L, 36, 76, 60, 76, P.accSh, 1, 0.7);
    line(L, 36, 78, 50, 78, P.accSh, 1, 0.6);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 革带 + 铜扣
    poly(L, [[36,77],[60,77],[60,79],[36,79]], LEATHER);
    rect(L, 37, 77, 23, 1, LEATHER_LT);
    poly(L, [[45,75],[51,75],[52,78],[50,81],[46,81],[44,78]], METAL);
    rect(L, 46, 76, 4, 2, '#d3d7d6');
    px(L, 45, 76, '#eef0ed'); px(L, 46, 77, '#7d8589'); px(L, 51, 79, '#5c6367');
    px(L, 48, 78, P.accSh);
    // 结 + 垂带 + 穗子
    poly(L, [[42,72],[47,72],[48,76],[46,81],[42,81],[40,78]], P.acc);
    line(L, 44, 75, 44, 79, P.accSh, 2);
    px(L, 43, 74, P.accLt);
    poly(L, [[41,80],[44,80],[43,88],[41,93],[38,92],[39,87]], P.acc);
    poly(L, [[44,80],[47,80],[47,87],[45,94],[43,93],[44,86]], P.acc);
    line(L, 42, 82, 41, 89, P.accSh, 1);
    line(L, 46, 82, 45, 90, P.accLt, 1);
    line(L, 40, 92, 39, 97, P.acc, 1); line(L, 42, 93, 42, 98, P.accLt, 1);
    line(L, 44, 94, 44, 99, P.acc, 1); line(L, 46, 93, 47, 97, P.accSh, 1);
    // 右腰皮囊
    const pouch = [[54,81],[61,81],[62,86],[61,91],[57,93],[53,90],[52,85]];
    poly(L, pouch, LEATHER);
    fillMasked(L, polyMask(pouch), (T) => {
      poly(T, [[54,82],[57,82],[56,90],[54,88]], LEATHER_LT);
      poly(T, [[59,82],[61,82],[62,86],[61,91],[58,92],[59,87]], '#261f1a');
      rect(T, 53, 82, 8, 2, P.accSh);
      rect(T, 54, 82, 6, 1, P.acc);
      px(T, 54, 82, P.accLt); px(T, 58, 86, METAL); px(T, 58, 87, '#5a4a3b');
    });
  }, INK);

  // 窄袖 + 护腕缠带
  layerPair(d, (L) => {
    const P0 = [[29,52],[34,52],[36,59],[35,68],[34,77],[33,86],[27,86],[26,79],[25,70],[25,62],[27,56]];
    poly(L, P0, P.main);
    fillMasked(L, polyMask(P0), (T) => {
      poly(T, [[29,53],[32,53],[31,62],[29,74],[28,86],[27,86],[26,79],[25,70],[25,62]], P.lt);
      poly(T, [[33,54],[35,59],[34,68],[33,77],[33,86],[35,86],[35,76],[36,66],[35,57]], P.sh);
      line(T, 31, 66, 30, 78, P.sh, 1, 0.85);
      line(T, 29, 60, 28, 70, P.lt, 1, 0.9);
      px(T, 30, 63, P.hi, 0.7); px(T, 31, 62, P.hi, 0.7); px(T, 32, 63, P.hi, 0.55);
      // 护腕缠带（染料）
      for (let y = 77; y <= 86; y += 3) {
        rect(T, 26, y, 8, 2, P.acc);
        rect(T, 26, y, 3, 2, P.accLt, 0.85);
        rect(T, 32, y, 2, 2, P.accSh);
        rect(T, 26, y + 2, 8, 1, P.accSh, 0.8);
      }
    });
  }, INK);
  drawHands(d);
}

/* ---- 朔风玄甲：玄铁鳞甲 + 赭红战袍 + 肩甲护腕 ---- */
function drawRobe_armor(d, s) {
  const P = robePalette('#3c424a', {
    acc: s.accent, lt: '#5a626c', hi: '#7e8791', sh: '#272b32', dp: '#171a1f',
    inner: '#ded7c4', innerSh: '#b3ac99', innerDp: '#827d6f',
  });
  const R = { base: '#8f3b2e', lt: '#b3543e', hi: '#d07a5a', sh: '#6a2a24', dp: '#481b19' };
  const LEATHER = '#5c4632', LEATHER_LT = '#806548', LEATHER_SH = '#3a2c1e';
  const OLDGOLD = '#b08a4e', OLDGOLD_LT = '#e6c88a', OLDGOLD_SH = '#7d5f30';
  drawPants(d, { base: '#3a2c28', light: '#553b33', shadow: '#211816', topY: 86 });
  drawBoots(d, { base: '#2b2f35', light: '#474d55', shadow: '#14161a', cuff: LEATHER, metal: '#5b636d', toe: P.acc });

  // 赭红战袍下摆
  const skirt = [[36,77],[60,77],[64,88],[68,100],[71,112],[70,117],[67,120],[29,120],[26,117],[25,112],[28,100],[32,88]];
  layer(d, (L) => {
    poly(L, skirt, R.base);
    fillMasked(L, polyMask(skirt), (T) => {
      poly(T, [[56,78],[61,78],[66,92],[70,104],[72,120],[64,120],[60,106],[56,92]], R.sh);
      poly(T, [[62,84],[68,100],[71,112],[70,117],[68,120],[65,120],[67,108],[63,94]], R.dp, 0.9);
      poly(T, [[36,79],[40,79],[35,96],[31,110],[30,120],[27,120],[26,114],[28,104],[32,90]], R.lt);
      poly(T, [[36,82],[38,82],[34,98],[31,112],[30,118],[29,118],[30,108],[33,94]], R.hi, 0.5);
      line(T, 44, 84, 40, 104, R.sh, 1, 0.85);
      line(T, 42, 88, 38, 108, R.lt, 1, 0.9);
      line(T, 54, 86, 55, 112, R.sh, 1, 0.8);
      line(T, 59, 92, 62, 114, R.dp, 1, 0.7);
      line(T, 50, 94, 51, 114, R.lt, 1, 0.6);
      // 下摆：霜色镶边 + 赭金线
      poly(T, [[24,113],[72,113],[72,121],[24,121]], P.acc);
      poly(T, [[24,113],[72,113],[72,116],[24,116]], P.accSh, 0.85);
      rect(T, 29, 118, 12, 1, P.accLt); rect(T, 56, 118, 12, 1, P.accLt, 0.8);
      line(T, 25, 112, 71, 112, R.lt, 1, 0.7);
      for (const [x, y] of [[32, 104], [34, 108], [33, 112], [62, 104], [64, 106]]) {
        px(T, x, y, R.lt, 0.75); px(T, x + 1, y, R.lt, 0.75); px(T, x + 1, y + 1, R.lt, 0.7);
      }
    });
  }, INK);

  // 前幅战袍（蔽膝）
  layer(d, (L) => {
    const tab = [[42,79],[54,79],[57,92],[58,108],[56,119],[40,119],[38,108],[39,92]];
    poly(L, tab, R.base);
    fillMasked(L, polyMask(tab), (T) => {
      poly(T, [[52,80],[54,80],[57,94],[58,108],[56,119],[52,119],[54,108],[53,94]], R.sh);
      poly(T, [[44,80],[46,80],[44,96],[43,112],[42,119],[40,119],[38,108],[39,92]], R.lt, 0.9);
      line(T, 48, 88, 48, 118, R.sh, 1, 0.7);
      // 霜色边
      line(T, 42, 80, 39, 100, P.acc, 2);
      line(T, 39, 100, 40, 119, P.acc, 2);
      line(T, 54, 80, 57, 100, P.acc, 2);
      line(T, 57, 100, 56, 119, P.acc, 2);
      line(T, 42, 80, 39, 100, P.accLt, 1, 0.7);
      // 云纹徽记（旧金）
      px(T, 46, 95, OLDGOLD_LT); px(T, 47, 94, OLDGOLD_LT); px(T, 48, 93, OLDGOLD); px(T, 49, 94, OLDGOLD_LT); px(T, 50, 95, OLDGOLD_LT);
      px(T, 48, 96, OLDGOLD); px(T, 47, 97, OLDGOLD); px(T, 49, 97, OLDGOLD); px(T, 48, 98, OLDGOLD_SH);
      px(T, 45, 97, OLDGOLD_SH); px(T, 51, 97, OLDGOLD_SH);
      px(T, 48, 94, R.hi);
      line(T, 43, 104, 53, 104, OLDGOLD, 1, 0.8);
      px(T, 44, 105, OLDGOLD_SH); px(T, 52, 105, OLDGOLD_SH);
      line(T, 42, 117, 54, 117, P.acc, 2);
    });
  }, INK);

  // 两侧鳞甲腿裙（tassets）
  layerPair(d, (L) => {
    const tas = [[31,80],[42,80],[44,88],[44,96],[41,102],[37,105],[31,102],[28,96],[28,88]];
    poly(L, tas, P.main);
    fillMasked(L, polyMask(tas), (T) => {
      poly(T, [[32,81],[37,81],[34,88],[33,96],[31,100],[28,94],[28,88]], P.lt);
      poly(T, [[40,82],[42,81],[44,88],[44,96],[41,102],[37,105],[37,100],[40,94],[41,88]], P.sh);
      for (const y of [85, 90, 95]) {
        line(T, 29, y, 44, y - 1, P.dp, 1, 0.85);
        line(T, 29, y + 1, 42, y, P.hi, 1, 0.55);
      }
      line(T, 35, 81, 35, 100, P.dp, 1, 0.6);
      line(T, 39, 81, 40, 100, P.dp, 1, 0.55);
      // 霜色包边
      line(T, 31, 80, 42, 80, P.acc, 2);
      line(T, 42, 81, 44, 96, P.acc, 2);
      line(T, 44, 96, 38, 104, P.acc, 2);
      line(T, 31, 81, 28, 94, P.accSh, 1);
      // 旧金铆钉
      px(T, 35, 84, OLDGOLD_LT); px(T, 39, 84, OLDGOLD_LT);
      px(T, 34, 89, OLDGOLD); px(T, 40, 89, OLDGOLD); px(T, 36, 94, OLDGOLD); px(T, 39, 94, OLDGOLD);
      px(T, 33, 86, P.accLt); px(T, 37, 92, P.accLt);
    });
  }, INK);

  // 躯干：鳞甲
  layer(d, (L) => {
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,50],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp, 0.9);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,74],[34,68],[33,60]], P.hi, 0.5);
      // 鳞甲横排（胸口）
      for (const y of [57, 61, 65, 69, 73]) {
        line(T, 35, y, 59, y, P.dp, 1, 0.9);
        line(T, 36, y + 1, 58, y + 1, P.lt, 1, 0.5);
      }
      for (const y of [57, 61, 65, 69, 73]) {
        for (let x = 37 + ((y - 57) / 4 % 2) * 3; x < 58; x += 6) line(T, x, y, x, y + 1, P.dp, 1, 0.75);
      }
      // 左胸皮带
      line(T, 42, 58, 44, 74, LEATHER_SH, 2, 0.8);
      line(T, 42, 58, 44, 74, LEATHER_LT, 1, 0.8);
      px(T, 43, 63, OLDGOLD_LT); px(T, 43, 64, OLDGOLD);
      // 右肩下革带
      line(T, 57, 56, 52, 76, LEATHER, 2);
      line(T, 57, 56, 52, 76, LEATHER_LT, 1, 0.7);
      px(T, 54, 67, OLDGOLD_LT); px(T, 53, 68, OLDGOLD);
      // 霜色擦痕
      px(T, 36, 58, P.accLt, 0.7); px(T, 37, 66, P.accLt, 0.55);
    });
    drawCollar(L, collarColors(P, {
      lapel: '#4b525c', lapelHi: '#6c7480', lapelSh: '#242830',
      inner: '#ded7c4', innerSh: '#b3ac99', innerDp: '#827d6f',
      edge: P.acc, edgeLt: P.accLt, edgeSh: P.accSh,
    }));
  }, INK);

  // 腰封 + 革带 + 大铜扣 + 战袍系带
  layer(d, (L) => {
    poly(L, [[35,73],[61,73],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,73],[61,73],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 74, 10, 2, P.accLt);
    rect(L, 36, 73, 25, 1, P.accLt);
    rect(L, 37, 80, 22, 1, P.accDp);
    poly(L, [[36,76],[60,76],[60,79],[36,79]], LEATHER);
    rect(L, 37, 77, 23, 1, LEATHER_LT);
    // 中央大扣
    poly(L, [[44,74],[52,74],[54,77],[52,81],[44,81],[42,77]], P.main);
    poly(L, [[45,75],[51,75],[52,77],[51,79],[45,79],[44,77]], P.lt);
    rect(L, 46, 75, 4, 1, P.hi); rect(L, 46, 78, 4, 1, P.dp);
    ellipse(L, 48, 77, 1.8, 1.8, OLDGOLD_LT);
    px(L, 47, 76, '#fff0c4'); px(L, 48, 78, OLDGOLD_SH);
    px(L, 43, 76, OLDGOLD_LT); px(L, 53, 76, OLDGOLD_LT);
    px(L, 43, 78, OLDGOLD); px(L, 53, 78, OLDGOLD);
    // 左侧结 + 垂带 + 穗
    poly(L, [[40,72],[45,72],[46,76],[44,81],[40,81],[38,78]], P.acc);
    line(L, 42, 75, 42, 79, P.accSh, 2);
    px(L, 41, 74, P.accLt);
    poly(L, [[39,80],[42,80],[41,89],[39,94],[36,93],[37,87]], P.acc);
    poly(L, [[42,80],[45,80],[45,88],[43,95],[41,94],[42,86]], P.acc);
    line(L, 40, 82, 39, 90, P.accSh, 1);
    line(L, 44, 82, 43, 91, P.accLt, 1);
    line(L, 38, 93, 37, 98, P.acc, 1); line(L, 40, 94, 40, 99, P.accLt, 1);
    line(L, 42, 95, 42, 100, P.acc, 1); line(L, 44, 94, 45, 98, P.accSh, 1);
    // 右腰战袍系带
    poly(L, [[55,80],[58,80],[60,88],[59,93],[56,92],[55,86]], R.base);
    line(L, 56, 81, 58, 91, R.sh, 1);
    line(L, 57, 81, 59, 90, R.lt, 1, 0.8);
    px(L, 58, 93, P.acc); px(L, 59, 94, P.accSh);
  }, INK);

  // 上臂内袖
  sleevesNarrow(d, { ...P, main: '#343940', lt: '#464d56', hi: '#5c646e', sh: P.sh, dp: P.dp }, null, (T) => {
    px(T, 30, 60, P.accLt, 0.5); px(T, 31, 61, P.accLt, 0.5);
  });

  // 肩甲（层叠甲片）
  layerPair(d, (L) => {
    const plates = [
      { p: [[24,55],[29,50],[36,50],[39,53],[39,57],[36,60],[29,61],[23,58]], base: P.lt, lit: P.hi, dark: P.main },
      { p: [[27,59],[36,58],[41,60],[42,64],[40,67],[34,68],[28,65],[25,62]], base: P.main, lit: P.lt, dark: P.sh },
      { p: [[29,66],[37,65],[42,67],[42,70],[38,73],[33,73],[29,70]], base: '#343940', lit: '#4b525c', dark: P.dp },
    ];
    for (const pl of plates) {
      poly(L, pl.p, pl.base);
      fillMasked(L, polyMask(pl.p), (T) => {
        const xs = pl.p.map((q) => q[0]), ys = pl.p.map((q) => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        rect(T, x0, y0, Math.ceil((x1 - x0) * 0.45), 2, pl.lit, 0.85);
        rect(T, x1 - 3, y0, 3, y1 - y0, pl.dark, 0.75);
      });
    }
    // 霜色包边 + 旧金铆钉
    line(L, 23, 58, 29, 61, P.acc, 2);
    line(L, 24, 56, 29, 51, P.acc, 1);
    line(L, 25, 62, 34, 68, P.acc, 1);
    line(L, 29, 70, 38, 73, P.acc, 2);
    for (const [x, y] of [[27, 57], [34, 56], [30, 64], [38, 63], [33, 70], [39, 70]]) {
      px(L, x, y, OLDGOLD_LT); px(L, x, y + 1, OLDGOLD_SH);
    }
    px(L, 26, 54, P.accLt); px(L, 33, 52, P.accLt); px(L, 36, 52, P.accLt);
    px(L, 31, 55, '#e9eeee', 0.8); px(L, 35, 62, '#e9eeee', 0.6);
  }, INK);

  // 护臂
  layerPair(d, (L) => {
    const P1 = [[25,79],[34,79],[34,86],[32,88],[27,88],[25,86]];
    poly(L, P1, P.main);
    fillMasked(L, polyMask(P1), (T) => {
      poly(T, [[25,80],[28,80],[28,87],[26,86]], P.lt);
      poly(T, [[31,80],[34,80],[34,86],[32,88],[31,88]], P.sh);
      line(T, 26, 82, 34, 82, P.dp, 1, 0.85); line(T, 26, 84, 34, 84, P.dp, 1, 0.85);
      line(T, 26, 83, 33, 83, P.hi, 1, 0.5);
      line(T, 25, 79, 34, 79, P.acc, 2);
      line(T, 25, 87, 32, 88, P.acc, 2);
      px(T, 27, 81, OLDGOLD_LT); px(T, 30, 81, OLDGOLD_LT); px(T, 30, 85, OLDGOLD);
    });
  }, INK);
  drawHands(d);
}

/* ---- 金缕华服：玄黑锦袍，金线云鹤，金玉腰带，宽袖 ---- */
function drawRobe_gold(d, s) {
  const P = robePalette('#22252b', {
    acc: s.accent, lt: '#31353d', hi: '#464c57', sh: '#16181c', dp: '#0d0f12',
    inner: '#ede5cf', innerSh: '#c8bfa9', innerDp: '#9c9480',
  });
  drawBoots(d, { base: '#1c1f24', light: '#383d45', shadow: '#0d0f12', cuff: P.acc, toe: P.acc });

  // 宽摆长裙
  const skirt = [[36,77],[60,77],[64,88],[69,100],[72,111],[72,117],[70,120],[26,120],[24,117],[24,111],[27,100],[32,88]];
  layer(d, (L) => {
    poly(L, skirt, P.main);
    fillMasked(L, polyMask(skirt), (T) => {
      poly(T, [[56,78],[62,78],[67,92],[71,104],[74,120],[65,120],[61,106],[57,92]], P.sh);
      poly(T, [[64,90],[69,102],[72,112],[72,118],[70,120],[67,120],[68,110],[65,96]], P.dp, 0.9);
      poly(T, [[36,78],[40,78],[35,96],[30,108],[28,118],[26,120],[24,114],[27,102],[31,90]], P.lt);
      poly(T, [[36,80],[38,80],[33,98],[29,112],[27,118],[26,118],[28,106],[33,90]], P.hi, 0.55);
      // 大褶
      line(T, 43, 82, 37, 108, P.dp, 1, 0.9);
      line(T, 41, 86, 35, 112, P.lt, 1, 0.65);
      line(T, 50, 84, 47, 114, P.dp, 1, 0.8);
      line(T, 57, 86, 58, 114, P.dp, 1, 0.85);
      line(T, 55, 92, 55, 116, P.lt, 1, 0.6);
      line(T, 62, 96, 65, 116, P.dp, 1, 0.7);
      // 暗花锦纹（细密斜点）
      for (let y = 86; y < 112; y += 5) for (let x = 29 + ((y / 5) % 2) * 3; x < 67; x += 7) {
        px(T, x, y, P.hi, 0.5); px(T, x + 1, y + 1, P.hi, 0.4);
      }
      // 云鹤（右摆）
      crane(T, 60, 98, P.acc, P.accHi, P.accSh);
      // 下摆金边（三线）
      poly(T, [[22,113],[74,113],[74,121],[22,121]], P.acc);
      poly(T, [[22,113],[74,113],[74,116],[22,116]], P.accSh, 0.85);
      rect(T, 26, 118, 16, 1, P.accHi, 0.9);
      rect(T, 48, 118, 10, 1, P.accLt, 0.8);
      rect(T, 62, 118, 8, 1, P.accLt, 0.7);
      line(T, 24, 111, 72, 111, P.acc, 1, 0.75);
      line(T, 25, 110, 71, 110, P.accSh, 1, 0.7);
      // 云纹（左摆）
      ornCloud(T, 30, 98, P.acc, P.accHi);
      ornCloud(T, 34, 104, P.acc, P.accHi);
      ornCloud(T, 29, 107, P.acc, P.accSh);
      px(T, 36, 92, P.acc, 0.8); px(T, 37, 93, P.acc, 0.8); px(T, 33, 94, P.acc, 0.75);
      ornCloud(T, 65, 104, P.acc, P.accHi);
    });
  }, INK);

  // 前幅蔽膝（金边云鹤）
  layer(d, (L) => {
    const panel = [[43,79],[53,79],[56,90],[58,104],[57,115],[55,119],[41,119],[39,115],[38,104],[40,90]];
    poly(L, panel, '#2a2e35');
    fillMasked(L, polyMask(panel), (T) => {
      poly(T, [[50,80],[53,80],[56,90],[58,104],[57,115],[55,119],[51,119],[53,108],[52,94]], P.sh);
      poly(T, [[43,80],[45,80],[42,96],[41,110],[42,119],[41,119],[39,115],[38,104],[40,90]], P.lt, 0.9);
      // 金边
      line(T, 43, 79, 39, 104, P.acc, 2);
      line(T, 39, 104, 41, 119, P.acc, 2);
      line(T, 53, 79, 57, 104, P.acc, 2);
      line(T, 57, 104, 55, 119, P.acc, 2);
      line(T, 43, 79, 39, 104, P.accHi, 1, 0.65);
      // 云鹤 + 云纹
      crane(T, 44, 94, P.acc, P.accHi, P.accSh);
      ornCloud(T, 43, 86, P.acc, P.accHi);
      ornCloud(T, 51, 106, P.acc, P.accHi);
      ornCloud(T, 44, 110, P.acc, P.accSh);
      line(T, 42, 117, 54, 117, P.acc, 1, 0.9);
    });
  }, INK);

  // 躯干 + 金领
  layer(d, (L) => {
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,49],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp, 0.9);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,74],[34,68],[33,60]], P.hi, 0.55);
      line(T, 41, 59, 39, 73, P.dp, 1, 0.9);
      line(T, 55, 60, 52, 74, P.dp, 1, 0.85);
      // 胸前金线云纹
      ornCloud(T, 36, 61, P.acc, P.accHi);
      ornCloud(T, 56, 64, P.acc, P.accHi);
      px(T, 39, 68, P.acc, 0.8); px(T, 38, 69, P.acc, 0.8);
      px(T, 57, 70, P.acc, 0.8); px(T, 58, 69, P.acc, 0.8);
      for (let y = 60; y < 72; y += 4) for (let x = 36 + ((y / 4) % 2) * 3; x < 58; x += 7) {
        px(T, x, y, P.hi, 0.5); px(T, x + 1, y + 1, P.hi, 0.35);
      }
    });
    drawCollar(L, {
      inner: P.inner, innerSh: P.innerSh, innerDp: P.innerDp,
      lapel: P.acc, lapelHi: P.accHi, lapelSh: P.accSh,
      edge: P.accHi, edgeLt: P.accHi, edgeSh: P.accSh,
    });
    // 领口金线
    px(L, 55, 48, P.accHi); px(L, 56, 49, P.accHi);
  }, INK);

  // 金玉腰带 + 玉佩 + 长穗
  layer(d, (L) => {
    poly(L, [[35,73],[61,73],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,73],[61,73],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 74, 10, 2, P.accLt);
    rect(L, 36, 73, 25, 1, P.accHi, 0.85);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 玉带板
    for (const [x, y] of [[38, 75], [55, 75]]) {
      rect(L, x, y, 4, 4, JADE);
      rect(L, x, y, 2, 2, JADE_LT);
      rect(L, x + 2, y + 2, 2, 2, JADE_SH);
      px(L, x + 1, y + 1, '#ffffff');
      line(L, x - 1, y + 4, x + 4, y + 4, P.accSh, 1);
    }
    // 中央金扣（镶玉）
    poly(L, [[44,73],[52,73],[54,77],[52,81],[44,81],[42,77]], P.acc);
    poly(L, [[45,74],[51,74],[52,77],[51,79],[45,79],[44,77]], P.accLt);
    rect(L, 46, 75, 4, 1, P.accHi);
    rect(L, 46, 78, 4, 1, P.accSh);
    ellipse(L, 48, 77, 1.9, 1.9, JADE);
    px(L, 47, 76, JADE_LT); px(L, 48, 76, JADE_LT); px(L, 49, 78, JADE_SH);
    px(L, 43, 76, P.accHi); px(L, 53, 76, P.accHi);
    // 结 + 垂带 + 穗子
    poly(L, [[40,72],[45,72],[46,76],[44,81],[40,81],[38,78]], P.acc);
    line(L, 42, 75, 42, 79, P.accSh, 2);
    px(L, 41, 74, P.accHi); px(L, 44, 74, P.accHi);
    poly(L, [[39,80],[42,80],[41,89],[39,94],[36,93],[37,87]], P.acc);
    poly(L, [[42,80],[45,80],[45,88],[43,95],[41,94],[42,86]], P.acc);
    line(L, 40, 82, 39, 90, P.accSh, 1);
    line(L, 44, 82, 43, 91, P.accLt, 1);
    line(L, 38, 93, 37, 98, P.acc, 1); line(L, 40, 94, 40, 99, P.accLt, 1);
    line(L, 42, 95, 42, 100, P.acc, 1); line(L, 44, 94, 45, 98, P.accSh, 1);
    // 右侧玉佩：玉环 + 长穗
    line(L, 55, 80, 56, 84, P.accSh, 1);
    ellipse(L, 57, 86.5, 2.8, 2.8, JADE);
    ellipse(L, 57, 86.5, 1.2, 1.2, '#2a2e35');
    px(L, 55, 85, JADE_LT); px(L, 56, 84, JADE_LT); px(L, 59, 88, JADE_SH);
    line(L, 57, 90, 57, 93, P.acc, 2);
    line(L, 55, 93, 54, 98, P.acc, 1); line(L, 57, 93, 57, 99, P.accLt, 1); line(L, 59, 93, 60, 97, P.accSh, 1);
    px(L, 56, 95, P.accHi);
  }, INK);

  sleevesWide(d, P, { base: P.acc, lt: P.accLt, hi: P.accHi, sh: P.accSh }, { base: P.inner, sh: P.innerSh }, (T) => {
    ornCloud(T, 29, 63, P.acc, P.accHi);
    ornCloud(T, 33, 72, P.acc, P.accHi);
    px(T, 27, 73, P.acc, 0.8); px(T, 28, 74, P.acc, 0.8); px(T, 29, 75, P.acc, 0.7);
    line(T, 23, 64, 22, 78, P.hi, 1, 0.5);
    // 袖口金线回纹
    px(T, 21, 86, P.accHi); px(T, 24, 87, P.accHi); px(T, 27, 86, P.accHi); px(T, 30, 87, P.accHi); px(T, 33, 86, P.accHi); px(T, 36, 87, P.accHi);
    px(T, 23, 88, P.accHi, 0.8); px(T, 26, 89, P.accHi, 0.8);
  });
  drawHands(d);
}

/* ---- 雪落白裘：霜白厚袍，冰蓝内衫，白毛领，银线暗纹 ---- */
function drawRobe_white(d, s) {
  const P = robePalette('#ece9df', {
    acc: s.accent, lt: '#fbf9f2', hi: '#ffffff', sh: '#c5cdc9', dp: '#9eaaa7',
    inner: '#b7d0d6', innerSh: '#8fb0ba', innerDp: '#648592',
  });
  const FUR = '#f7f4ea', FUR_LT = '#ffffff', FUR_SH = '#cdd4d0', FUR_DP = '#a8b3af';
  drawBoots(d, { base: '#5a6466', light: '#869294', shadow: '#333c3e', cuff: P.acc, toe: P.accLt });

  // 冰蓝内裙
  const innerPts = [[41,78],[55,78],[60,94],[63,108],[63,119],[61,120],[35,120],[33,119],[33,108],[36,94]];
  layer(d, (L) => {
    poly(L, innerPts, P.inner);
    fillMasked(L, polyMask(innerPts), (T) => {
      poly(T, [[52,79],[57,92],[61,106],[63,120],[56,120],[54,106],[50,90]], P.innerSh);
      poly(T, [[48,80],[50,80],[52,106],[55,120],[51,120],[47,106],[46,90]], P.innerSh, 0.65);
      poly(T, [[42,79],[46,79],[43,96],[40,112],[39,120],[35,120],[33,108],[36,94]], '#d8e7ea');
      line(T, 44, 86, 41, 110, P.innerDp, 1, 0.55);
      line(T, 50, 88, 53, 112, P.innerDp, 1, 0.5);
      line(T, 56, 92, 58, 112, P.innerDp, 1, 0.45);
      // 内裙下摆：银蓝镶边
      poly(T, [[32,115],[64,115],[64,121],[32,121]], P.acc);
      poly(T, [[32,115],[64,115],[64,117],[32,117]], P.accSh, 0.8);
      rect(T, 37, 118, 12, 1, P.accLt, 0.9);
      snowflake(T, 46, 100, P.accHi, 0.9);
      snowflake(T, 53, 108, P.accHi, 0.8);
      snowflake(T, 42, 108, P.accHi, 0.8);
      px(T, 50, 96, P.accHi, 0.85); px(T, 51, 94, P.accHi, 0.7);
      px(T, 44, 92, P.accHi, 0.7);
    });
  }, INK);

  // 外层霜白厚袍两片（下摆毛边）
  const outerL = [[36,77],[47,77],[45,90],[43,102],[42,112],[40,118],[39,120],[24,120],[22,116],[24,106],[28,94],[32,84]];
  const outerR = [[49,77],[60,77],[64,84],[68,94],[72,106],[74,116],[72,120],[57,120],[56,118],[54,112],[53,102],[51,90]];
  layer(d, (L) => {
    poly(L, outerL, P.main);
    poly(L, outerR, P.main);
    fillMasked(L, polyMask(outerL), (T) => {
      poly(T, [[36,78],[40,78],[36,94],[30,108],[28,120],[24,120],[22,114],[26,100],[31,88]], P.lt);
      poly(T, [[30,94],[34,90],[30,104],[27,116],[25,118],[25,110],[28,100]], P.hi, 0.85);
      poly(T, [[43,78],[47,78],[45,90],[43,102],[42,112],[40,120],[36,120],[38,112],[40,102],[42,92]], P.sh);
      line(T, 37, 86, 32, 108, P.sh, 1, 0.8);
      line(T, 35, 90, 30, 110, P.lt, 1, 0.9);
      line(T, 40, 96, 37, 114, P.sh, 1, 0.65);
      // 银蓝镶边（内缘）
      line(T, 46, 77, 44, 100, P.acc, 2);
      line(T, 44, 100, 40, 118, P.acc, 2);
      line(T, 46, 77, 44, 100, P.accLt, 1, 0.75);
      // 下摆毛边
      poly(T, [[20,113],[46,113],[46,121],[20,121]], FUR);
      for (let x = 21; x < 46; x += 4) {
        px(T, x, 114, FUR_SH, 0.85); px(T, x + 1, 115, FUR_DP, 0.6); px(T, x + 2, 117, FUR_SH, 0.7);
        px(T, x, 116, FUR_LT); px(T, x + 2, 114, FUR_LT);
      }
      rect(T, 21, 119, 25, 1, FUR_SH, 0.85);
      poly(T, [[22,111],[46,111],[46,114],[22,114]], P.acc);
      rect(T, 24, 112, 12, 1, P.accLt, 0.9);
      // 银线暗纹
      snowflake(T, 31, 98, P.acc, 0.95);
      snowflake(T, 35, 106, P.acc, 0.9);
      snowflake(T, 28, 108, P.acc, 0.8);
      px(T, 33, 90, P.acc, 0.8); px(T, 34, 91, P.acc, 0.8);
      line(T, 27, 104, 31, 102, P.acc, 1, 0.6); line(T, 36, 94, 39, 92, P.acc, 1, 0.6);
    });
    fillMasked(L, polyMask(outerR), (T) => {
      poly(T, [[56,78],[60,78],[64,84],[68,94],[72,106],[74,116],[74,120],[68,120],[66,108],[62,96],[58,86]], P.sh);
      poly(T, [[68,100],[72,106],[74,116],[74,120],[70,120],[69,112],[66,102]], P.dp, 0.85);
      poly(T, [[50,78],[54,78],[55,92],[58,102],[59,120],[56,120],[56,112],[54,102],[52,90]], P.lt, 0.9);
      line(T, 56, 86, 62, 106, P.sh, 1, 0.8);
      line(T, 58, 94, 66, 116, P.dp, 1, 0.6);
      line(T, 53, 88, 55, 100, P.lt, 1, 0.85);
      line(T, 50, 77, 52, 100, P.acc, 2);
      line(T, 52, 100, 56, 118, P.acc, 2);
      line(T, 50, 77, 52, 100, P.accLt, 1, 0.7);
      poly(T, [[50,113],[76,113],[76,121],[50,121]], FUR);
      for (let x = 51; x < 76; x += 4) {
        px(T, x, 114, FUR_SH, 0.85); px(T, x + 1, 115, FUR_DP, 0.6); px(T, x + 2, 117, FUR_SH, 0.7);
        px(T, x, 116, FUR_LT); px(T, x + 2, 114, FUR_LT);
      }
      rect(T, 50, 119, 26, 1, FUR_SH, 0.85);
      poly(T, [[50,111],[74,111],[74,114],[50,114]], P.acc);
      rect(T, 58, 112, 12, 1, P.accLt, 0.8);
      snowflake(T, 62, 98, P.acc, 0.95);
      snowflake(T, 66, 106, P.acc, 0.9);
      snowflake(T, 60, 108, P.acc, 0.8);
      px(T, 61, 90, P.acc, 0.8); px(T, 62, 91, P.acc, 0.8);
      line(T, 66, 104, 70, 102, P.acc, 1, 0.6); line(T, 58, 94, 61, 92, P.acc, 1, 0.6);
    });
  }, INK);

  // 躯干 + 冰蓝交领
  layer(d, (L) => {
    poly(L, TORSO, P.main);
    fillMasked(L, TORSO_MASK, (T) => {
      poly(T, [[55,49],[63,54],[65,60],[63,68],[61,73],[60,78],[50,78],[55,70],[58,62],[58,54]], P.sh);
      poly(T, [[61,54],[65,60],[63,68],[61,73],[60,78],[57,78],[59,72],[61,64],[61,58]], P.dp, 0.85);
      poly(T, [[34,54],[40,51],[43,53],[42,62],[40,70],[38,77],[36,77],[34,70],[32,60]], P.lt);
      poly(T, [[35,55],[38,53],[39,60],[37,70],[35,74],[34,68],[33,60]], P.hi, 0.8);
      line(T, 41, 59, 39, 73, P.sh, 1, 0.85);
      line(T, 55, 60, 52, 74, P.sh, 1, 0.8);
      px(T, 36, 64, P.acc, 0.8); px(T, 37, 63, P.acc, 0.8); px(T, 38, 64, P.acc, 0.7);
      px(T, 57, 66, P.acc, 0.8); px(T, 56, 65, P.acc, 0.8);
    });
    drawCollar(L, {
      inner: P.inner, innerSh: P.innerSh, innerDp: P.innerDp,
      lapel: '#dbe7e9', lapelHi: '#f7fbfb', lapelSh: '#a9c0c7',
      edge: P.acc, edgeLt: P.accLt, edgeSh: P.accSh,
    });
  }, INK);

  // 银蓝腰带 + 绒尾垂带 + 白玉佩
  layer(d, (L) => {
    poly(L, [[35,74],[61,74],[61,79],[59,81],[37,81],[35,79]], P.acc);
    poly(L, [[51,74],[61,74],[61,79],[59,81],[52,81],[55,77]], P.accSh);
    rect(L, 37, 75, 10, 2, P.accLt);
    rect(L, 36, 74, 25, 1, P.accHi, 0.8);
    rect(L, 37, 80, 22, 1, P.accDp);
    // 结
    poly(L, [[43,72],[48,72],[50,76],[48,81],[44,81],[42,78]], P.acc);
    line(L, 45, 75, 45, 79, P.accSh, 2);
    px(L, 44, 74, P.accHi); px(L, 47, 74, P.accHi);
    // 垂带（尾端白绒）
    poly(L, [[43,80],[46,80],[45,89],[43,94],[40,93],[41,88]], P.acc);
    poly(L, [[46,80],[49,80],[49,88],[48,94],[45,95],[46,88]], P.acc);
    line(L, 44, 82, 43, 89, P.accSh, 1);
    line(L, 47, 82, 47, 90, P.accLt, 1);
    ellipse(L, 41, 95, 2.4, 1.8, FUR);
    ellipse(L, 46, 96, 2.6, 1.9, FUR);
    px(L, 40, 95, FUR_LT); px(L, 45, 95, FUR_LT); px(L, 42, 97, FUR_SH); px(L, 47, 98, FUR_SH);
    // 白玉佩
    line(L, 55, 80, 56, 84, P.accSh, 1);
    poly(L, [[54,84],[58,84],[59,87],[57,90],[55,88],[53,86]], '#e8efec');
    px(L, 55, 85, '#ffffff'); px(L, 56, 85, '#ffffff'); px(L, 58, 88, '#a9bcbc'); px(L, 56, 89, '#a9bcbc');
    line(L, 57, 90, 57, 93, P.acc, 1);
    px(L, 56, 94, P.accLt); px(L, 58, 94, P.accSh);
    line(L, 57, 93, 56, 97, P.acc, 1); px(L, 55, 97, P.accSh);
  }, INK);

  // 中袖 + 银蓝袖缘 + 白毛袖口
  sleevesMedium(d, P, null, (T) => {
    poly(T, [[21,80],[38,80],[38,83],[21,83]], P.acc);
    rect(T, 23, 81, 8, 1, P.accLt, 0.9);
    line(T, 21, 80, 38, 80, P.accHi, 1, 0.7);
    snowflake(T, 31, 68, P.acc, 0.85);
    px(T, 27, 64, P.acc, 0.75); px(T, 28, 65, P.acc, 0.75);
  });
  drawHands(d);
  // 白毛领（两肩毛簇，不遮交领与脸）
  const furMaskL = polyMask([[27,47],[43,47],[43,54],[42,59],[39,61],[34,60],[29,58],[26,54],[26,50]]);
  layerPair(d, (L) => {
    ellipse(L, 37.5, 50.5, 5.4, 3.8, FUR);
    ellipse(L, 33.5, 54.5, 4.8, 4.3, FUR);
    ellipse(L, 38, 56.8, 4.2, 3.5, FUR);
    ellipse(L, 31, 51, 3.6, 3.2, FUR);
    ellipse(L, 30.5, 56.5, 3.2, 2.8, FUR);
    fillMasked(L, furMaskL, (T) => {
      poly(T, [[27,55],[31,58],[36,60],[40,60],[42,57],[41,61],[36,62],[30,60],[26,57]], FUR_SH);
      poly(T, [[31,58],[38,60],[41,58],[40,61],[35,62],[30,60]], FUR_DP, 0.6);
      px(T, 36, 48, FUR_LT); px(T, 37, 48, FUR_LT); px(T, 33, 47, FUR_LT);
      px(T, 30, 50, FUR_LT); px(T, 31, 49, FUR_LT); px(T, 35, 53, FUR_LT); px(T, 36, 52, FUR_LT);
      px(T, 29, 55, FUR_SH); px(T, 32, 57, FUR_SH); px(T, 36, 58, FUR_SH); px(T, 39, 57, FUR_SH);
      px(T, 28, 53, FUR_SH); px(T, 32, 52, FUR_SH); px(T, 35, 55, FUR_SH); px(T, 38, 54, FUR_SH);
      px(T, 34, 59, FUR_DP); px(T, 37, 59, FUR_DP);
    });
  }, INK);
  // 白毛袖口（覆盖腕部，露出手）
  layerPair(d, (L) => {
    ellipse(L, 27.5, 85, 5.0, 3.6, FUR);
    ellipse(L, 23.5, 86.5, 3.6, 3.2, FUR);
    ellipse(L, 31.5, 86, 4.6, 3.4, FUR);
    ellipse(L, 35, 84.5, 3.2, 3.0, FUR);
    fillMasked(L, polyMask([[18,82],[38,82],[38,87],[36,89],[28,90],[20,89],[17,86]]), (T) => {
      poly(T, [[18,86],[24,88],[31,88],[37,86],[37,89],[31,90],[24,90],[19,88]], FUR_SH);
      px(T, 25, 83, FUR_LT); px(T, 26, 83, FUR_LT); px(T, 30, 83, FUR_LT); px(T, 33, 84, FUR_LT); px(T, 22, 85, FUR_LT);
      px(T, 29, 87, FUR_SH); px(T, 34, 86, FUR_SH); px(T, 21, 87, FUR_SH); px(T, 25, 88, FUR_SH);
      px(T, 27, 89, FUR_DP); px(T, 31, 89, FUR_DP);
    });
  }, INK);
}

/* ---------- 衣袍分发（其余袍在下方补充） ---------- */

function drawRobe(d, s) {
  const impl = {
    robe_ink: typeof drawRobe_ink === 'function' ? drawRobe_ink : null,
    robe_bamboo: typeof drawRobe_bamboo === 'function' ? drawRobe_bamboo : null,
    robe_rain: typeof drawRobe_rain === 'function' ? drawRobe_rain : null,
    robe_merchant: typeof drawRobe_merchant === 'function' ? drawRobe_merchant : null,
    robe_night: typeof drawRobe_night === 'function' ? drawRobe_night : null,
    robe_armor: typeof drawRobe_armor === 'function' ? drawRobe_armor : null,
    robe_gold: typeof drawRobe_gold === 'function' ? drawRobe_gold : null,
    robe_white: typeof drawRobe_white === 'function' ? drawRobe_white : null,
  }[s.robe];
  return (impl || drawRobe_ink)(d, s);
}

/* ==========================================================================
 * 6. 外氅：后摆铺在身后，肩领压在内层之上；前后均开襟，不遮腰线
 * ========================================================================== */

const CLOAK_ACCENT = {
  cloak_none: null,
  cloak_ink: '#728b93',
  cloak_bamboo: '#6f8f66',
  cloak_crimson: '#d5b26c',
  cloak_white: '#8fb4c0',
  cloak_grey: '#98a8ad',
};
function cloakAcc(s) { return s.dyeHex || CLOAK_ACCENT[s.cloak] || '#86ac9c'; }

function cloakBackInk(d, acc) {
  const base = '#2b2f35', lt = '#3d434b', hi = '#555d67', sh = '#1b1e22', dp = '#101216';
  const P = [[27,51],[69,51],[73,56],[77,67],[80,79],[79,84],[72,84],[62,83],[48,82],[34,83],[24,84],[17,84],[16,79],[19,67],[23,56]];
  layer(d, (L) => {
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[60,51],[69,51],[73,56],[77,67],[80,79],[79,84],[72,84],[68,80],[72,72],[70,62],[66,55]], sh);
      poly(T, [[74,64],[80,79],[79,84],[73,84],[75,78],[73,68]], dp, 0.85);
      poly(T, [[27,51],[31,51],[27,60],[23,72],[20,80],[22,84],[17,84],[16,79],[19,67],[23,56]], lt);
      poly(T, [[26,53],[29,53],[25,64],[21,78],[19,82],[20,76],[23,65]], hi, 0.6);
      line(T, 21, 62, 18, 80, sh, 1, 0.8);
      line(T, 25, 58, 21, 78, lt, 1, 0.7);
      line(T, 74, 60, 78, 80, dp, 1, 0.8);
      line(T, 70, 64, 74, 82, sh, 1, 0.7);
      // 里衬 / 下摆镶边（染料）
      poly(T, [[15,80],[81,80],[79,86],[72,86],[62,84],[48,83],[34,85],[24,86],[17,86]], acc);
      poly(T, [[15,80],[81,80],[80,82],[16,82]], lighten(acc, 0.3), 0.85);
      poly(T, [[70,83],[81,81],[79,86],[72,86]], darken(acc, 0.3), 0.85);
      line(T, 17, 79, 79, 79, sh, 1, 0.8);
    });
  }, INK);
}

function cloakFrontInk(d, acc) {
  const base = '#2e3238', lt = '#41474f', hi = '#5a626c', sh = '#1c1f23', dp = '#101216';
  layerPair(d, (L) => {
    const P = [[38,50],[33,50],[27,52],[23,56],[21,61],[22,66],[26,70],[31,70],[34,66],[36,61],[38,56],[40,52]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      // 外肩受光
      poly(T, [[36,51],[33,51],[27,53],[24,57],[23,63],[25,67],[28,68],[30,65],[33,59],[36,55]], lt);
      poly(T, [[32,52],[28,54],[25,58],[24,62],[26,60],[30,56],[34,53]], hi, 0.7);
      // 下摆暗
      poly(T, [[22,64],[24,67],[28,70],[31,70],[34,66],[37,61],[39,56],[38,58],[34,68],[29,69],[24,67]], sh);
      poly(T, [[27,68],[31,69],[35,65],[34,67],[30,71],[26,70]], dp, 0.8);
      // 里衬镶边（染料）
      line(T, 39, 52, 36, 61, acc, 2);
      line(T, 36, 61, 35, 66, acc, 2);
      line(T, 35, 66, 27, 70, acc, 2);
      line(T, 38, 53, 37, 58, lighten(acc, 0.35), 1, 0.7);
      line(T, 26, 69, 33, 67, lighten(acc, 0.35), 1, 0.7);
      // 折痕
      line(T, 32, 56, 28, 64, sh, 1, 0.8);
      line(T, 29, 60, 26, 67, sh, 1, 0.7);
    });
    // 金属扣 + 坠饰（染料）
    ellipse(L, 39, 53, 1.9, 1.9, '#c9a35c');
    px(L, 38, 52, '#f4e0ad'); px(L, 40, 54, '#7c5f2e');
    rect(L, 37, 55, 2, 1, acc);
    rect(L, 37, 56, 2, 5, acc);
    rect(L, 37, 56, 1, 4, lighten(acc, 0.35));
    px(L, 37, 61, acc); px(L, 38, 61, acc);
    line(L, 36, 61, 36, 64, acc, 1); line(L, 38, 61, 39, 64, acc, 1); line(L, 37, 62, 38, 65, darken(acc, 0.3), 1);
  }, INK);
}

function cloakBackBamboo(d, acc) {
  const base = '#bacfbe', lt = '#d8e5d9', hi = '#f0f7ef', sh = '#8fa895', dp = '#708b78';
  const G = '#4f7250', G_LT = '#6f9068', G_DK = '#3d5b3f';
  const P = [[27,51],[69,51],[73,58],[77,70],[79,82],[80,94],[80,104],[78,112],[74,116],[67,115],[58,116],[48,115],[38,116],[29,115],[22,116],[18,112],[16,104],[16,94],[18,82],[21,70],[23,58]];
  layer(d, (L) => {
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      // 右暗
      poly(T, [[60,51],[69,51],[73,58],[77,70],[79,82],[80,94],[80,104],[78,112],[74,116],[66,116],[70,106],[72,96],[71,82],[67,68],[63,58]], sh);
      poly(T, [[74,70],[79,84],[80,98],[80,106],[77,114],[74,116],[68,115],[72,108],[74,98],[73,84]], dp, 0.85);
      // 左亮
      poly(T, [[27,51],[31,51],[27,60],[22,72],[19,84],[17,94],[17,104],[20,113],[24,116],[20,106],[20,96],[22,84],[26,72],[30,60]], lt);
      poly(T, [[25,54],[28,54],[24,66],[21,80],[19,94],[19,102],[18,94],[20,82],[24,68]], hi, 0.9);
      // 布褶
      line(T, 22, 66, 18, 96, sh, 1, 0.75);
      line(T, 26, 62, 21, 96, lt, 1, 0.85);
      line(T, 72, 64, 77, 96, dp, 1, 0.7);
      line(T, 68, 70, 72, 100, sh, 1, 0.65);
      line(T, 58, 84, 62, 112, sh, 1, 0.55);
      line(T, 38, 86, 35, 112, sh, 1, 0.5);
      line(T, 30, 84, 27, 110, lt, 1, 0.6);
      // 外缘固定竹青镶边（2px + 亮线）
      line(T, 23, 58, 19, 70, G, 2);
      line(T, 19, 70, 17, 82, G, 2);
      line(T, 17, 82, 16, 94, G, 2);
      line(T, 16, 94, 16, 104, G, 2);
      line(T, 16, 104, 18, 112, G, 2);
      line(T, 18, 112, 22, 116, G, 2);
      line(T, 73, 58, 77, 70, G, 2);
      line(T, 77, 70, 79, 82, G, 2);
      line(T, 79, 82, 80, 94, G, 2);
      line(T, 80, 94, 80, 104, G, 2);
      line(T, 80, 104, 78, 112, G, 2);
      line(T, 78, 112, 74, 116, G, 2);
      line(T, 25, 58, 21, 70, G_LT, 1, 0.85);
      line(T, 21, 70, 19, 82, G_LT, 1, 0.85);
      line(T, 19, 82, 18, 94, G_LT, 1, 0.8);
      line(T, 19, 94, 19, 104, G_LT, 1, 0.75);
      // 竹叶纹（固定竹青）
      const leaf = (x, y, dir) => bambooLeaf(T, x, y, dir, G, G_DK);
      leaf(23, 97, 1); leaf(25, 105, 1); leaf(20, 107, 1); leaf(27, 90, 1);
      leaf(72, 99, -1); leaf(74, 106, -1); leaf(69, 110, -1); leaf(71, 92, -1);
      line(T, 23, 99, 22, 107, G_DK, 1, 0.85);
      line(T, 72, 101, 73, 109, G_DK, 1, 0.85);
      px(T, 29, 82, G, 0.7); px(T, 30, 84, G, 0.7); px(T, 66, 82, G, 0.65);
      // 下摆：染料里衬 + 固定竹青上缘
      poly(T, [[18,111],[80,111],[80,117],[74,118],[22,118]], acc, 0.95);
      poly(T, [[18,111],[80,111],[80,113],[18,113]], darken(acc, 0.35), 0.65);
      line(T, 18, 110, 80, 110, G, 1, 0.9);
      line(T, 20, 114, 38, 114, G_DK, 1, 0.65);
      line(T, 60, 114, 78, 114, G_DK, 1, 0.65);
    });
  }, INK);
}

function cloakFrontBamboo(d, acc) {
  const base = '#bfd3c2', lt = '#dbe8dc', hi = '#f3f8f1', sh = '#93ab99', dp = '#77917f';
  const G = '#4f7250', G_LT = '#6f9068', G_DK = '#3d5b3f';
  layerPair(d, (L) => {
    const P = [[38,50],[32,50],[26,53],[22,58],[21,64],[23,68],[28,71],[34,69],[36,63],[38,57],[40,52]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[36,51],[32,51],[27,54],[24,58],[23,64],[25,68],[28,69],[30,66],[33,60],[36,56]], lt);
      poly(T, [[33,52],[29,55],[26,59],[25,63],[27,61],[31,57],[35,53]], hi, 0.9);
      poly(T, [[22,65],[25,68],[28,71],[34,69],[36,63],[39,56],[38,58],[34,67],[28,70]], sh);
      poly(T, [[27,69],[31,70],[35,66],[34,68],[30,71],[26,70]], dp, 0.7);
      line(T, 32, 56, 28, 64, sh, 1, 0.75);
      // 肩头竹叶（固定竹青）
      bambooLeaf(T, 30, 58, 1, G, G_DK);
      bambooLeaf(T, 34, 64, 1, G, G_DK);
      px(T, 32, 55, G, 0.85); px(T, 33, 56, G, 0.85);
      // 外缘固定竹青镶边
      line(T, 35, 66, 27, 70, G, 2);
      line(T, 26, 69, 20, 64, G, 2);
      line(T, 35, 66, 27, 70, G_LT, 1, 0.75);
      line(T, 30, 50, 24, 55, G, 2);
      line(T, 24, 55, 21, 62, G, 2);
      line(T, 30, 50, 24, 55, G_LT, 1, 0.75);
      // 内缘（靠领口）：染料镶边
      line(T, 39, 52, 36, 61, acc, 2);
      line(T, 36, 61, 35, 66, acc, 2);
      line(T, 37, 54, 37, 59, lighten(acc, 0.4), 1, 0.8);
    });
    // 青玉扣 + 系带
    ellipse(L, 39, 53, 2.0, 2.0, JADE);
    px(L, 38, 52, JADE_LT); px(L, 39, 52, '#ffffff'); px(L, 40, 54, JADE_SH);
    line(L, 37, 56, 36, 65, acc, 1);
    line(L, 38, 56, 38, 62, darken(acc, 0.3), 1);
    px(L, 36, 66, G_DK); px(L, 37, 67, G);
  }, INK);
}

function cloakBackCrimson(d, acc) {
  const base = '#9c352f', lt = '#bd4d3c', hi = '#d97557', sh = '#72262a', dp = '#4f1b21';
  const P = [[27,50],[69,50],[74,56],[78,66],[81,78],[83,92],[83,104],[81,114],[77,119],[70,119],[60,118],[48,118],[36,118],[26,119],[19,119],[15,114],[13,104],[13,92],[15,78],[18,66],[22,56]];
  layer(d, (L) => {
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[60,50],[69,50],[74,56],[78,66],[81,78],[83,92],[83,104],[81,114],[77,119],[66,119],[71,108],[73,96],[72,82],[67,68],[63,58]], sh);
      poly(T, [[74,68],[80,82],[83,96],[83,106],[80,115],[77,119],[69,118],[73,110],[76,98],[75,84]], dp, 0.85);
      poly(T, [[27,50],[31,50],[27,58],[22,70],[18,82],[15,94],[15,106],[19,115],[23,118],[19,108],[19,96],[21,84],[25,72],[29,60]], lt);
      poly(T, [[25,54],[28,54],[23,66],[19,80],[17,94],[17,102],[16,94],[18,82],[22,68]], hi, 0.7);
      line(T, 22, 64, 17, 96, sh, 1, 0.8);
      line(T, 26, 60, 20, 96, lt, 1, 0.8);
      line(T, 72, 62, 78, 96, dp, 1, 0.7);
      line(T, 68, 68, 73, 100, sh, 1, 0.65);
      line(T, 58, 84, 63, 114, sh, 1, 0.55);
      line(T, 38, 86, 34, 114, sh, 1, 0.5);
      line(T, 30, 84, 26, 112, lt, 1, 0.55);
      // 金边：外缘 + 下摆
      line(T, 23, 56, 18, 68, acc, 2);
      line(T, 18, 68, 15, 80, acc, 2);
      line(T, 15, 80, 13, 94, acc, 2);
      line(T, 13, 94, 13, 106, acc, 2);
      line(T, 13, 106, 15, 114, acc, 2);
      line(T, 15, 114, 19, 119, acc, 2);
      line(T, 73, 56, 78, 68, acc, 2);
      line(T, 78, 68, 81, 80, acc, 2);
      line(T, 81, 80, 83, 94, acc, 2);
      line(T, 83, 94, 83, 106, acc, 2);
      line(T, 83, 106, 81, 114, acc, 2);
      line(T, 81, 114, 77, 119, acc, 2);
      // 下摆金边
      poly(T, [[15,113],[83,113],[83,121],[15,121]], acc);
      poly(T, [[15,113],[83,113],[83,116],[15,116]], darken(acc, 0.32), 0.8);
      rect(T, 20, 118, 15, 1, lighten(acc, 0.35), 0.9);
      rect(T, 62, 118, 13, 1, lighten(acc, 0.35), 0.75);
      line(T, 16, 112, 82, 112, sh, 1, 0.8);
      // 织金云纹
      ornCloud(T, 21, 100, acc, lighten(acc, 0.35));
      ornCloud(T, 24, 107, acc, lighten(acc, 0.35));
      ornCloud(T, 72, 101, acc, lighten(acc, 0.35));
      ornCloud(T, 75, 108, acc, lighten(acc, 0.35));
      px(T, 21, 90, acc, 0.8); px(T, 22, 91, acc, 0.8); px(T, 74, 91, acc, 0.8);
    });
  }, INK);
}

function cloakFrontCrimson(d, acc) {
  const base = '#9c352f', lt = '#bf4f3e', hi = '#da775a', sh = '#72262a', dp = '#4f1b21';
  // 立领（颈后两侧）
  layerPair(d, (L) => {
    const P = [[36,44],[40,42],[43,45],[43,52],[41,56],[37,56],[34,52],[34,47]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[36,45],[39,43],[41,45],[40,50],[38,53],[36,51],[35,48]], lt);
      poly(T, [[41,47],[43,46],[43,52],[41,56],[38,56],[40,53]], sh);
      line(T, 36, 45, 35, 48, acc, 1);
      line(T, 38, 44, 40, 43, acc, 1);
      line(T, 40, 44, 42, 46, acc, 1, 0.8);
    });
  }, INK);
  // 微蓬肩披
  layerPair(d, (L) => {
    const P = [[39,50],[34,48],[27,50],[21,54],[19,59],[20,64],[24,68],[30,70],[36,68],[38,63],[40,57]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      // 蓬起受光
      poly(T, [[36,50],[33,49],[27,51],[22,55],[21,59],[23,61],[28,59],[34,56],[37,54]], lt);
      poly(T, [[32,51],[27,53],[23,57],[23,59],[27,57],[32,54],[35,52]], hi, 0.8);
      // 下摆暗
      poly(T, [[20,62],[21,65],[24,68],[30,70],[36,68],[38,63],[39,58],[37,62],[33,66],[28,68],[24,66]], sh);
      poly(T, [[26,67],[30,69],[35,67],[34,68],[29,71],[25,69]], dp, 0.8);
      line(T, 30, 55, 25, 64, sh, 1, 0.75);
      line(T, 33, 57, 28, 66, sh, 1, 0.6);
      // 金边
      line(T, 39, 52, 36, 61, acc, 2);
      line(T, 36, 61, 35, 66, acc, 2);
      line(T, 35, 66, 27, 70, acc, 2);
      line(T, 26, 69, 20, 64, acc, 2);
      line(T, 38, 53, 37, 58, lighten(acc, 0.4), 1, 0.75);
      line(T, 26, 68, 34, 66, lighten(acc, 0.35), 1, 0.75);
      // 织金云纹
      ornCloud(T, 29, 58, acc, lighten(acc, 0.35));
      px(T, 33, 63, acc, 0.8); px(T, 25, 62, acc, 0.8);
    });
    // 金扣 + 流苏
    ellipse(L, 39, 53, 2.1, 2.1, '#c9a35c');
    px(L, 38, 52, '#f4e0ad'); px(L, 39, 52, '#fff0c8'); px(L, 40, 54, '#7c5f2e');
    line(L, 37, 55, 36, 64, acc, 2);
    line(L, 38, 55, 38, 62, darken(acc, 0.3), 1);
    px(L, 35, 65, acc); px(L, 36, 66, acc); px(L, 37, 67, acc);
    line(L, 36, 65, 35, 69, acc, 1); line(L, 38, 65, 39, 68, acc, 1);
  }, INK);
}

function cloakBackWhite(d, acc) {
  const base = '#e9e6db', lt = '#fbf9f2', hi = '#ffffff', sh = '#c3cbc7', dp = '#9faaa7';
  const FUR = '#f8f5ec', FUR_LT = '#ffffff', FUR_SH = '#cdd4d0', FUR_DP = '#a8b3af';
  const P = [[27,51],[69,51],[74,58],[78,70],[81,83],[82,96],[82,108],[80,116],[77,120],[69,119],[60,120],[48,119],[36,120],[27,119],[19,120],[15,116],[14,108],[14,96],[15,83],[18,70],[22,58]];
  layer(d, (L) => {
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[60,51],[69,51],[74,58],[78,70],[81,83],[82,96],[82,108],[80,116],[77,120],[66,120],[70,108],[72,96],[71,82],[67,68],[63,58]], sh);
      poly(T, [[74,70],[80,84],[82,98],[82,110],[79,118],[77,120],[69,119],[73,110],[75,98],[74,84]], dp, 0.8);
      poly(T, [[27,51],[31,51],[27,60],[22,72],[18,84],[16,96],[16,108],[20,117],[24,119],[20,108],[20,96],[22,84],[26,72],[30,60]], lt);
      poly(T, [[25,54],[28,54],[24,66],[20,80],[18,94],[18,104],[17,94],[19,82],[23,68]], hi, 0.9);
      line(T, 22, 66, 17, 98, sh, 1, 0.7);
      line(T, 26, 62, 21, 98, lt, 1, 0.8);
      line(T, 72, 64, 78, 98, dp, 1, 0.6);
      line(T, 68, 70, 73, 102, sh, 1, 0.55);
      line(T, 58, 86, 62, 114, sh, 1, 0.5);
      line(T, 38, 86, 35, 114, sh, 1, 0.45);
      // 冰蓝里衬线 + 银线暗纹
      line(T, 23, 58, 18, 70, acc, 2);
      line(T, 18, 70, 15, 83, acc, 2);
      line(T, 15, 83, 14, 96, acc, 2);
      line(T, 14, 96, 14, 108, acc, 2);
      line(T, 14, 108, 16, 116, acc, 2);
      line(T, 73, 58, 78, 70, acc, 2);
      line(T, 78, 70, 81, 83, acc, 2);
      line(T, 81, 83, 82, 96, acc, 2);
      line(T, 82, 96, 82, 108, acc, 2);
      line(T, 82, 108, 80, 116, acc, 2);
      snowflake(T, 22, 94, acc, 0.95);
      snowflake(T, 24, 104, acc, 0.9);
      snowflake(T, 19, 108, acc, 0.8);
      snowflake(T, 73, 96, acc, 0.9);
      snowflake(T, 75, 106, acc, 0.85);
      snowflake(T, 71, 111, acc, 0.8);
      line(T, 28, 86, 24, 92, acc, 1, 0.6);
      line(T, 68, 88, 72, 94, acc, 1, 0.6);
      // 毛边：外缘 + 下摆
      for (let y = 88; y < 112; y += 5) {
        poly(T, [[13, y], [19, y], [19, y + 4], [13, y + 4]], FUR);
        poly(T, [[77, y], [84, y], [84, y + 4], [77, y + 4]], FUR);
      }
      poly(T, [[13,112],[84,112],[84,121],[13,121]], FUR);
      for (let x = 14; x < 84; x += 4) {
        px(T, x, 113, FUR_SH, 0.85); px(T, x + 1, 114, FUR_DP, 0.6); px(T, x + 2, 116, FUR_SH, 0.7);
        px(T, x, 115, FUR_LT); px(T, x + 2, 113, FUR_LT); px(T, x + 1, 118, FUR_SH, 0.6);
      }
      rect(T, 14, 119, 70, 1, FUR_SH, 0.85);
      line(T, 14, 111, 83, 111, acc, 1, 0.8);
      line(T, 14, 111, 14, 88, acc, 1, 0.7);
      line(T, 83, 111, 83, 88, acc, 1, 0.7);
    });
  }, INK);
}

function cloakFrontWhite(d, acc) {
  const base = '#eeebe1', lt = '#fdfbf6', hi = '#ffffff', sh = '#c6cec9', dp = '#a3aeaa';
  const FUR = '#f8f5ec', FUR_LT = '#ffffff', FUR_SH = '#cdd4d0', FUR_DP = '#a8b3af';
  // 肩披
  layerPair(d, (L) => {
    const P = [[39,50],[33,48],[26,51],[20,56],[19,62],[21,67],[27,71],[34,69],[37,64],[39,58]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[36,50],[32,50],[26,52],[22,57],[21,62],[23,65],[28,64],[33,60],[37,55]], lt);
      poly(T, [[32,51],[27,54],[23,58],[23,62],[26,58],[31,55],[35,52]], hi, 0.9);
      poly(T, [[21,64],[23,67],[27,70],[34,69],[37,64],[39,58],[37,62],[33,67],[27,68]], sh);
      line(T, 31, 56, 25, 65, sh, 1, 0.65);
      // 冰蓝里衬 + 镶边
      line(T, 39, 52, 37, 61, acc, 2);
      line(T, 37, 61, 35, 67, acc, 2);
      line(T, 38, 53, 37, 58, lighten(acc, 0.4), 1, 0.8);
      snowflake(T, 29, 57, acc, 0.85);
      px(T, 32, 63, acc, 0.75);
    });
  }, INK);
  // 雪白大毛领
  const furMask = polyMask([[26,46],[44,46],[44,53],[43,59],[39,62],[33,62],[28,60],[24,56],[23,51]]);
  layerPair(d, (L) => {
    ellipse(L, 37, 50.5, 6.2, 4.6, FUR);
    ellipse(L, 32, 54.5, 5.6, 5.0, FUR);
    ellipse(L, 37.5, 57.5, 5.0, 4.2, FUR);
    ellipse(L, 28.5, 51.5, 4.4, 4.0, FUR);
    ellipse(L, 28, 57, 4.0, 3.6, FUR);
    ellipse(L, 31, 49, 4.6, 3.6, FUR);
    fillMasked(L, furMask, (T) => {
      poly(T, [[25,55],[30,59],[35,61],[40,60],[43,57],[42,62],[36,63],[30,62],[25,59]], FUR_SH);
      poly(T, [[30,59],[37,62],[41,60],[40,63],[34,64],[28,61]], FUR_DP, 0.6);
      px(T, 35, 47, FUR_LT); px(T, 36, 47, FUR_LT); px(T, 32, 46, FUR_LT); px(T, 33, 46, FUR_LT);
      px(T, 29, 48, FUR_LT); px(T, 30, 47, FUR_LT); px(T, 34, 51, FUR_LT); px(T, 35, 50, FUR_LT);
      px(T, 26, 53, FUR_LT); px(T, 27, 52, FUR_LT); px(T, 38, 54, FUR_LT); px(T, 39, 53, FUR_LT);
      px(T, 30, 53, FUR_SH); px(T, 33, 55, FUR_SH); px(T, 36, 56, FUR_SH); px(T, 39, 55, FUR_SH);
      px(T, 26, 55, FUR_SH); px(T, 29, 57, FUR_SH); px(T, 32, 58, FUR_SH); px(T, 35, 59, FUR_SH);
      px(T, 31, 58, FUR_DP); px(T, 34, 60, FUR_DP); px(T, 37, 60, FUR_DP);
      px(T, 41, 57, FUR_SH); px(T, 41, 59, FUR_DP, 0.7);
    });
  }, INK);
  // 领口冰蓝系带 + 玉扣
  layer(d, (L) => {
    poly(L, [[45,55],[48,57],[45,60],[42,58],[42,56]], acc);
    poly(L, [[51,55],[48,57],[51,60],[54,58],[54,56]], acc);
    px(L, 43, 56, lighten(acc, 0.35)); px(L, 53, 56, lighten(acc, 0.35));
    px(L, 44, 59, darken(acc, 0.3)); px(L, 52, 59, darken(acc, 0.3));
    ellipse(L, 48, 57.2, 2.2, 2.2, JADE);
    px(L, 47, 56, JADE_LT); px(L, 48, 56, '#ffffff'); px(L, 49, 58, JADE_SH);
    line(L, 48, 60, 47, 64, acc, 1); line(L, 48, 60, 49, 64, acc, 1);
    line(L, 46, 64, 45, 68, acc, 1); line(L, 48, 64, 48, 69, lighten(acc, 0.35), 1); line(L, 50, 64, 51, 67, darken(acc, 0.25), 1);
    px(L, 47, 64, acc); px(L, 48, 65, acc);
    px(L, 45, 68, FUR); px(L, 46, 69, FUR_SH); px(L, 50, 68, FUR); px(L, 49, 69, FUR_SH);
  }, INK);
}

function cloakBackGrey(d, acc) {
  const base = '#5b6a73', lt = '#76878f', hi = '#93a4aa', sh = '#3e4a52', dp = '#2b353b';
  const P = [[27,50],[69,50],[73,57],[77,68],[80,80],[81,94],[81,106],[79,114],[76,118],[68,117],[58,118],[48,117],[38,118],[28,117],[20,118],[17,114],[15,106],[15,94],[16,80],[19,68],[23,57]];
  // 兜帽（垂在颈后）
  layer(d, (L) => {
    const H = [[36,44],[38,38],[43,34],[48,32],[53,34],[58,38],[60,44],[62,50],[60,55],[55,56],[51,53],[48,50],[45,53],[41,56],[36,55],[34,50]];
    poly(L, H, base);
    fillMasked(L, polyMask(H), (T) => {
      poly(T, [[39,39],[43,35],[48,33],[48,38],[45,43],[41,48],[37,52],[36,49],[37,43]], lt);
      poly(T, [[48,33],[53,35],[58,39],[60,44],[62,50],[60,55],[55,56],[53,52],[56,47],[55,40],[52,36]], sh);
      line(T, 40, 40, 37, 48, hi, 1, 0.65);
      line(T, 45, 36, 42, 43, sh, 1, 0.7);
      line(T, 56, 38, 59, 46, dp, 1, 0.7);
      line(T, 37, 42, 36, 48, acc, 2);
      line(T, 36, 48, 38, 53, acc, 2);
      line(T, 57, 40, 60, 47, acc, 2);
      line(T, 60, 47, 60, 53, acc, 2);
      line(T, 39, 37, 44, 34, acc, 1, 0.8);
      line(T, 52, 34, 57, 37, acc, 1, 0.7);
    });
  }, INK);
  layer(d, (L) => {
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[60,50],[69,50],[73,57],[77,68],[80,80],[81,94],[81,106],[79,114],[76,118],[66,118],[70,108],[72,96],[71,82],[67,68],[63,58]], sh);
      poly(T, [[74,68],[80,82],[81,96],[81,108],[79,114],[76,118],[69,117],[73,110],[75,98],[74,84]], dp, 0.85);
      poly(T, [[27,50],[31,50],[27,58],[22,70],[18,82],[16,94],[16,106],[20,115],[24,118],[20,108],[20,96],[22,84],[26,72],[30,60]], lt);
      poly(T, [[25,54],[28,54],[23,66],[19,80],[17,94],[17,102],[16,94],[18,82],[22,68]], hi, 0.6);
      line(T, 22, 64, 17, 96, sh, 1, 0.8);
      line(T, 26, 60, 20, 96, lt, 1, 0.8);
      line(T, 72, 62, 78, 96, dp, 1, 0.7);
      line(T, 68, 68, 73, 100, sh, 1, 0.65);
      line(T, 58, 84, 63, 114, sh, 1, 0.55);
      line(T, 38, 86, 34, 114, sh, 1, 0.5);
      // 外缘镶边
      line(T, 23, 56, 18, 68, acc, 2);
      line(T, 18, 68, 15, 80, acc, 2);
      line(T, 15, 80, 15, 94, acc, 2);
      line(T, 15, 94, 15, 106, acc, 2);
      line(T, 15, 106, 17, 114, acc, 2);
      line(T, 17, 114, 20, 118, acc, 2);
      line(T, 73, 56, 78, 68, acc, 2);
      line(T, 78, 68, 80, 80, acc, 2);
      line(T, 80, 80, 81, 94, acc, 2);
      line(T, 81, 94, 81, 106, acc, 2);
      line(T, 81, 106, 79, 114, acc, 2);
      line(T, 79, 114, 76, 118, acc, 2);
      // 下摆
      poly(T, [[17,113],[81,113],[81,121],[17,121]], acc, 0.9);
      line(T, 17, 113, 81, 113, darken(acc, 0.35), 1, 0.7);
      line(T, 17, 113, 81, 113, lighten(acc, 0.25), 1, 0.5);
      // 远山暗纹
      line(T, 20, 100, 24, 96, sh, 1, 0.8); line(T, 24, 96, 28, 99, sh, 1, 0.8);
      line(T, 70, 104, 74, 100, dp, 1, 0.8); line(T, 74, 100, 78, 104, dp, 1, 0.8);
      px(T, 22, 104, acc, 0.65); px(T, 24, 105, acc, 0.65);
      px(T, 74, 108, acc, 0.65); px(T, 76, 109, acc, 0.65);
    });
  }, INK);
}

function cloakFrontGrey(d, acc) {
  const base = '#5b6a73', lt = '#7b8c94', hi = '#99a9ae', sh = '#3e4a52', dp = '#2b353b';
  // 高立领
  layerPair(d, (L) => {
    const P = [[36,46],[39,43],[43,44],[44,48],[43,53],[41,58],[36,59],[33,55],[33,49]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[36,47],[39,44],[41,45],[40,50],[38,55],[36,56],[34,52],[34,49]], lt);
      poly(T, [[41,46],[43,45],[44,49],[43,53],[41,58],[38,58],[40,53],[41,49]], sh);
      line(T, 36, 46, 45, 44, acc, 2);
      line(T, 34, 50, 33, 55, acc, 2);
      line(T, 33, 55, 36, 59, acc, 2);
      line(T, 38, 46, 36, 50, hi, 1, 0.7);
      px(T, 38, 51, acc); px(T, 40, 51, acc);
    });
    ellipse(L, 40, 55, 2.0, 2.0, '#b08a4e');
    px(L, 39, 54, '#f0d795'); px(L, 40, 54, '#fff0c4'); px(L, 41, 56, '#6e5327');
  }, INK);
  // 肩披
  layerPair(d, (L) => {
    const P = [[38,50],[32,49],[25,52],[21,57],[20,63],[22,68],[27,71],[33,70],[36,65],[38,59],[40,53]];
    poly(L, P, base);
    fillMasked(L, polyMask(P), (T) => {
      poly(T, [[36,51],[32,50],[26,53],[23,58],[22,63],[24,66],[28,67],[31,63],[34,58],[36,54]], lt);
      poly(T, [[32,51],[27,54],[24,58],[24,62],[26,60],[30,56],[34,53]], hi, 0.75);
      poly(T, [[21,64],[24,67],[27,70],[33,70],[36,65],[38,59],[37,62],[33,68],[27,69]], sh);
      line(T, 31, 56, 26, 65, sh, 1, 0.75);
      line(T, 39, 52, 37, 61, acc, 2);
      line(T, 37, 61, 36, 66, acc, 2);
      line(T, 36, 66, 27, 71, acc, 2);
      line(T, 38, 53, 37, 58, lighten(acc, 0.35), 1, 0.75);
      line(T, 29, 60, 32, 57, acc, 1, 0.7); line(T, 32, 57, 34, 59, acc, 1, 0.7);
      px(T, 28, 63, acc, 0.7); px(T, 30, 64, acc, 0.7);
    });
    ellipse(L, 39, 54, 2.0, 2.0, '#8f9a9d');
    px(L, 38, 53, '#d9dedc'); px(L, 39, 53, '#f4f6f3'); px(L, 40, 55, '#4a5459');
    line(L, 37, 57, 36, 65, acc, 1);
    rect(L, 36, 65, 2, 3, acc);
    px(L, 36, 66, lighten(acc, 0.35)); px(L, 37, 67, darken(acc, 0.3));
  }, INK);
}

function drawCloakBack(d, s) {
  switch (s.cloak) {
    case 'cloak_ink': return cloakBackInk(d, cloakAcc(s));
    case 'cloak_bamboo': return cloakBackBamboo(d, cloakAcc(s));
    case 'cloak_crimson': return cloakBackCrimson(d, cloakAcc(s));
    case 'cloak_white': return cloakBackWhite(d, cloakAcc(s));
    case 'cloak_grey': return cloakBackGrey(d, cloakAcc(s));
    default: return;
  }
}

function drawCloakFront(d, s) {
  switch (s.cloak) {
    case 'cloak_ink': return cloakFrontInk(d, cloakAcc(s));
    case 'cloak_bamboo': return cloakFrontBamboo(d, cloakAcc(s));
    case 'cloak_crimson': return cloakFrontCrimson(d, cloakAcc(s));
    case 'cloak_white': return cloakFrontWhite(d, cloakAcc(s));
    case 'cloak_grey': return cloakFrontGrey(d, cloakAcc(s));
    default: return;
  }
}

/* ==========================================================================
 * 7. 兵刃
 * ========================================================================== */

// 握持处的手指覆压：让兵刃看起来被右手握住
function drawGripOver(d) {
  layer(d, (L) => {
    const pts = [[64,87],[68,87],[69,88],[69,91],[68,92],[65,92],[64,91]];
    poly(L, pts, SKIN);
    fillMasked(L, polyMask(pts), (T) => {
      rect(T, 65, 88, 2, 3, SKIN_LT);
      line(T, 65, 89, 68, 89, SKIN_SH, 1, 0.85);
      line(T, 65, 91, 68, 91, SKIN_SH, 1, 0.8);
      px(T, 68, 88, SKIN_SH); px(T, 68, 90, SKIN_SH);
      px(T, 64, 90, SKIN_SH, 0.8);
    });
  }, INK);
}

/* ---------- 青锋剑 ---------- */
function drawSword(d) {
  const STEEL = '#c4cdd0', STEEL_HI = '#f5f7f3', STEEL_LT = '#dde4e4', STEEL_SH = '#849197', STEEL_DP = '#5c6a71';
  const BRONZE = '#b08a4e', BRONZE_LT = '#e8cc89', BRONZE_SH = '#755a2c';
  const TASSEL = '#7fa89a';
  layer(d, (L) => {
    // 剑穗（青瓷）：细穗三股，自剑首玉珠垂下
    const tas = ribbon([[64.6, 96.6],[63.6, 99.6],[62.6, 102.6],[61.6, 105.6],[61, 108]], [2.6, 2.8, 2.4, 1.8, 1.0]);
    poly(L, tas, TASSEL);
    fillMasked(L, polyMask(tas), (T) => {
      line(T, 64, 98, 62, 104, lighten(TASSEL, 0.35), 1, 0.9);
      line(T, 65, 98, 63, 104, darken(TASSEL, 0.3), 1, 0.8);
      px(T, 62, 100, lighten(TASSEL, 0.5)); px(T, 61, 105, TASSEL);
    });
    // 穗端散开
    line(L, 60.5, 108, 59, 110, darken(TASSEL, 0.25), 1);
    line(L, 61, 108, 61, 111, TASSEL, 1);
    line(L, 62, 108, 63, 110, darken(TASSEL, 0.2), 1);
    line(L, 63, 107, 64, 109, TASSEL, 1, 0.8);
    // 剑首金环
    ellipse(L, 65.5, 94.5, 2.4, 2.4, BRONZE);
    ellipse(L, 65.5, 94.5, 1.2, 1.2, '#5f8f7e');
    px(L, 64, 93, '#f6e6b8'); px(L, 65, 93, '#fff4cf'); px(L, 67, 96, BRONZE_SH);
    // 剑首玉珠 + 剑柄
    ellipse(L, 65.5, 94.5, 2.4, 2.4, '#8fbfae');
    px(L, 64, 93, '#d9f0e4'); px(L, 65, 93, '#f0fbf5'); px(L, 67, 96, '#4f7a6d');
    const grip = ribbon([[66.3, 93.2],[67.6, 90.2],[68.9, 86.6]], [3.4, 3.4, 3.4]);
    poly(L, grip, '#3b302b');
    fillMasked(L, polyMask(grip), (T) => {
      rect(T, 65, 91, 2, 3, '#5a463c');
      rect(T, 66, 88, 2, 3, '#6a5142');
      line(T, 65, 90, 69, 88, BRONZE, 1, 0.9);
      line(T, 65, 93, 68, 91, BRONZE_SH, 1, 0.8);
    });
    // 剑格（护手）
    line(L, 66.5, 82.4, 74.5, 85.2, BRONZE, 4);
    line(L, 66.5, 82.2, 74.5, 84.9, BRONZE_LT, 2);
    line(L, 66.5, 83.4, 74.5, 86.2, BRONZE_SH, 1);
    px(L, 70, 83, '#fff0c4'); px(L, 71, 84, '#fff0c4'); px(L, 67, 82, '#f2d996');
    // 剑身
    const pts = [[70.5, 83.2],[75.0, 69.0],[79.5, 55.0],[84.5, 40.0]];
    const bp = ribbon(pts, [4.4, 4.2, 3.4, 0.4]);
    const bm = polyMask(bp);
    poly(L, bp, STEEL);
    fillMasked(L, bm, (T) => {
      // 左侧刃口高光
      line(T, 69.4, 82, 83.2, 41, STEEL_HI, 2);
      line(T, 69.8, 82, 83.6, 41, STEEL_LT, 1, 0.8);
      // 右侧暗面
      line(T, 72.0, 83, 86.0, 42, STEEL_SH, 2);
      line(T, 72.4, 83, 86.4, 42, STEEL_DP, 1, 0.8);
      // 血槽
      line(T, 71.4, 80.5, 83.0, 44, '#96a3a7', 1);
      // 青锋寒光
      px(T, 71, 80, '#a7e0d6'); px(T, 72, 78, '#8fd0c6'); px(T, 71, 79, '#c8f0e8');
      px(T, 74, 70, '#b7e6dd', 0.8); px(T, 78, 58, '#b7e6dd', 0.6);
      // 刃尖
      px(T, 83, 44, STEEL_HI); px(T, 84, 41, '#ffffff');
      // 近格处云纹
      px(T, 72, 79, BRONZE_LT, 0.9); px(T, 73, 80, BRONZE, 0.9);
    });
    // 剑穗小珠
    px(L, 64, 96, '#f0fbf5');
  }, INK);
  drawGripOver(d);
}

/* ---------- 雁翎刀 ---------- */
function drawSaber(d) {
  const STEEL = '#b9c3c6', STEEL_HI = '#f2f5f0', STEEL_LT = '#d8e0e0', STEEL_SH = '#7b888e', STEEL_DP = '#55636a';
  const BRONZE = '#b08a4e', BRONZE_LT = '#e8cc89', BRONZE_SH = '#755a2c';
  const RED = '#b5442c', RED_LT = '#dc6c50', RED_SH = '#7c2a2c';
  layer(d, (L) => {
    // 赤红刀穗（铜环下）
    const tas = ribbon([[62,97],[60.5,100],[59.5,103],[58,107],[57,110]], [4.4, 4.2, 3.4, 2.6, 1.2]);
    poly(L, tas, RED);
    fillMasked(L, polyMask(tas), (T) => {
      line(T, 62, 98, 58, 108, RED_LT, 1, 0.9);
      line(T, 63, 99, 60, 105, RED_SH, 1, 0.85);
      px(T, 60, 101, '#f08a68'); px(T, 59, 105, RED);
      line(T, 57, 109, 56, 112, RED_SH, 1); line(T, 58, 110, 58, 112, RED, 1);
      line(T, 60, 108, 61, 111, RED_SH, 1);
    });
    // 铜环刀首
    ellipse(L, 62.5, 94.5, 2.9, 2.9, BRONZE);
    ellipse(L, 62.5, 94.5, 1.3, 1.3, '#2a1c18');
    px(L, 61, 92, BRONZE_LT); px(L, 62, 92, '#fff0c4'); px(L, 64, 96, BRONZE_SH);
    // 刀柄
    const grip = ribbon([[64.2, 92.2],[66.5, 88.5],[68.8, 85.0]], [3.8, 3.8, 3.8]);
    poly(L, grip, '#3b2d26');
    fillMasked(L, polyMask(grip), (T) => {
      rect(T, 64, 91, 2, 3, '#5c4336');
      rect(T, 66, 88, 2, 3, '#6b4d3c');
      line(T, 64, 90, 68, 88, BRONZE, 1, 0.9);
      line(T, 65, 92, 69, 89, BRONZE_SH, 1, 0.8);
    });
    // 刀镡（护手）
    line(L, 67.2, 81.8, 74.5, 85.4, BRONZE, 4);
    line(L, 67.2, 81.6, 74.5, 85.1, BRONZE_LT, 2);
    line(L, 67.2, 82.8, 74.5, 86.6, BRONZE_SH, 1);
    px(L, 70, 82, '#fff0c4'); px(L, 71, 83, '#fff0c4');
    // 弧背刀身
    const pts = [[70.8, 82.2],[75.6, 77.6],[80.6, 71.4],[84.8, 64.2],[87.6, 56.0],[88.2, 48.0],[86.2, 41.0]];
    const bp = ribbon(pts, [5.2, 6.0, 6.4, 7.0, 7.0, 6.0, 0.4]);
    const bm = polyMask(bp);
    poly(L, bp, STEEL);
    fillMasked(L, bm, (T) => {
      // 弧背（右侧）亮刃
      line(T, 73, 81, 78, 76, STEEL_HI, 2);
      line(T, 78, 76, 83, 69, STEEL_HI, 2);
      line(T, 83, 69, 87, 61, STEEL_HI, 2);
      line(T, 87, 61, 90, 52, STEEL_LT, 2);
      line(T, 90, 52, 89, 45, STEEL_HI, 1);
      line(T, 89, 45, 87, 41, '#ffffff', 1);
      // 刀背（左侧）暗面
      line(T, 69, 82, 74, 77, STEEL_SH, 2);
      line(T, 74, 77, 79, 70, STEEL_SH, 2);
      line(T, 79, 70, 83, 62, STEEL_SH, 2);
      line(T, 83, 62, 85, 54, STEEL_DP, 2);
      line(T, 85, 54, 86, 46, STEEL_DP, 1);
      // 血槽 / 锻纹
      line(T, 72, 80, 77, 74, '#95a2a6', 1);
      line(T, 77, 74, 82, 66, '#95a2a6', 1);
      line(T, 82, 66, 85, 58, '#95a2a6', 1);
      px(T, 84, 59, '#a7e0d6'); px(T, 83, 62, '#8fd0c6', 0.9);
      // 近镡处铜纹
      px(T, 72, 80, BRONZE_LT); px(T, 73, 79, BRONZE);
      // 雁翎刀尖
      px(T, 86, 42, '#ffffff'); px(T, 87, 43, STEEL_HI);
    });
  }, INK);
  drawGripOver(d);
}

/* ---------- 折扇 ---------- */
function drawFan(d) {
  const PX = 67, PY = 90;
  const A0 = -151 * Math.PI / 180, A1 = -27 * Math.PI / 180;
  const R = 17.6, RIN = 5.4;
  const N = 8;
  const outer = [], inner = [];
  for (let i = 0; i <= N; i++) {
    const a = A0 + (A1 - A0) * (i / N);
    outer.push([PX + Math.cos(a) * R, PY + Math.sin(a) * R]);
    inner.push([PX + Math.cos(a) * RIN, PY + Math.sin(a) * RIN]);
  }
  const bodyPts = outer.concat(inner.slice().reverse());
  const bodyMask = polyMask(bodyPts);
  layer(d, (L) => {
    // 洒金扇面
    poly(L, bodyPts, '#f6efdc');
    fillMasked(L, bodyMask, (T) => {
      // 上缘金色晕染
      poly(T, [[57,79],[66,73],[79,77],[83,83],[76,84],[66,80]], '#ecd9a6', 0.55);
      // 受光
      poly(T, [[58,80],[66,75],[74,77],[70,80],[62,84]], '#fefcf4', 0.75);
      // 右下阴影
      poly(T, [[73,79],[84,84],[82,88],[74,89],[68,87]], '#d9caa4', 0.75);
      // 金边（沿外弧）
      for (let i = 0; i < N; i++) {
        line(T, outer[i][0], outer[i][1], outer[i + 1][0], outer[i + 1][1], '#c9a35c', 2, 0.95);
        line(T, outer[i][0], outer[i][1], outer[i + 1][0], outer[i + 1][1], '#f4e0aa', 1, 0.7);
      }
      // 远山：三层青灰山影
      poly(T, [[66,88],[69,82],[71,85],[74,80],[77,84],[80,82],[83,86],[83,89],[66,89]], '#627b81');
      poly(T, [[69,84],[71,85],[74,81],[76,85],[73,87],[70,87]], '#93a6a8', 0.9);
      poly(T, [[77,85],[80,83],[82,86],[80,88],[77,88]], '#7e9296', 0.85);
      // 淡月
      ellipse(T, 74, 77.8, 3.0, 3.0, '#e8d49a', 0.75);
      ellipse(T, 74, 77.8, 2.3, 2.3, '#fdfaf0', 0.95);
      ellipse(T, 74, 77.8, 1.4, 1.4, '#f6e9c6', 0.9);
      // 墨竹：一枝斜出，五叶
      line(T, 59.5, 86, 62.5, 75, '#33432f', 2);
      line(T, 60, 84, 63, 76, '#5b7660', 1, 0.85);
      const leaf = (x, y, dx, dy) => { line(T, x, y, x + dx, y + dy, '#33432f', 2); px(T, x + dx + (dx > 0 ? 1 : -1), y + dy + 1, '#5b7660'); };
      leaf(62, 79, -5, -2); leaf(62, 80, 4, -2); leaf(61, 82, -5, -3); leaf(62, 83, 3, -3); leaf(62, 77, -2, -3);
      // 金屑
      const dust = [[58,79],[66,77],[71,76],[61,86],[68,82],[73,84],[60,81],[70,86],[79,75]];
      for (const [x, y] of dust) { px(T, x, y, '#c9a35c', 0.95); px(T, x + 1, y, '#f6e3b0', 0.8); }
      // 朱印
      rect(T, 79, 80, 2, 2, '#b5442c'); px(T, 79, 80, '#d76a4f');
      // 扇骨：细而清楚
      for (let i = 0; i <= N; i++) {
        const a = A0 + (A1 - A0) * (i / N);
        line(T, PX + Math.cos(a) * RIN, PY + Math.sin(a) * RIN, PX + Math.cos(a) * (R - 0.6), PY + Math.sin(a) * (R - 0.6), '#63492f', 1, 0.9);
      }
    });
    // 两侧大骨
    for (const a of [A0, A1]) {
      const ex = PX + Math.cos(a) * (R + 2.2), ey = PY + Math.sin(a) * (R + 2.2);
      line(L, PX, PY, ex, ey, '#33271f', 3);
      line(L, PX, PY, ex, ey, '#6b4f34', 1);
      px(L, ex, ey, '#f0d795'); px(L, ex + (a < -Math.PI / 2 ? -1 : 1), ey + 1, '#b08a4e');
    }
    // 扇钉
    ellipse(L, PX, PY, 2.4, 2.4, '#b08a4e');
    px(L, PX - 1, PY - 1, '#fff0c4'); px(L, PX, PY, '#e8cc89'); px(L, PX + 1, PY + 1, '#755a2c');
    // 扇坠
    line(L, PX, PY + 2, PX + 1, PY + 5, '#8a6a3e', 1);
    px(L, PX + 1, PY + 6, '#c24d3a'); px(L, PX + 1, PY + 7, '#e8cc89');
    line(L, PX + 1, PY + 8, PX, PY + 11, '#b5442c', 1);
    line(L, PX + 2, PY + 8, PX + 2, PY + 11, '#dc6c50', 1);
    line(L, PX + 1, PY + 8, PX + 1, PY + 12, '#7c2a2c', 1);
    px(L, PX, PY + 12, '#b5442c');
  }, INK);
  drawGripOver(d);
}

/* ---------- 油纸伞 ---------- */
function drawUmbrellaCanopy(d) {
  const CX = 76, CY = 33.5, RX = 17.8, RY = 14.5;
  const HUBX = 73.5, HUBY = 20.5;
  const PAPER = '#7f9aa1', PAPER_LT = '#a9c0c2', PAPER_HI = '#cddbd8', PAPER_SH = '#58737c', PAPER_DP = '#3f5962';
  const RIM = '#c9a46b', RIM_LT = '#eed7a0', RIM_SH = '#8f6f3f';
  const RIB = '#33474e';
  const RIM_ANGLES = [185, 160, 135, 110, 85, 60, 35, 10, -15];
  layer(d, (L) => {
    // 伞面（椭圆）
    ellipse(L, CX, CY, RX, RY, PAPER);
    const mask = polyMask(Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2;
      return [CX + Math.cos(a) * RX, CY + Math.sin(a) * RY];
    }));
    fillMasked(L, mask, (T) => {
      // 上左受光
      poly(T, [[60,30],[64,22],[72,19],[82,19],[74,23],[67,28],[63,36],[58,36]], PAPER_LT);
      poly(T, [[65,25],[70,21],[78,20],[84,21],[78,24],[72,27],[67,31],[63,34]], PAPER_HI, 0.75);
      // 右侧 / 下缘暗面
      poly(T, [[82,20],[90,26],[95,34],[95,40],[90,45],[84,47],[88,42],[90,36],[86,29],[80,24]], PAPER_SH);
      poly(T, [[80,42],[88,40],[94,36],[95,39],[91,44],[85,47],[78,48],[74,47],[77,44]], PAPER_DP, 0.8);
      // 伞面烟雨远山
      poly(T, [[64,42],[67,38],[69,40],[72,36],[75,41],[78,42],[74,44],[67,44]], '#445c64');
      poly(T, [[66,40],[68,39],[70,41],[72,38],[74,41],[70,42]], '#6c858b', 0.9);
      poly(T, [[80,42],[83,38],[85,40],[88,37],[90,41],[86,43],[81,43]], '#4c656d');
      poly(T, [[83,39],[85,40],[87,38],[88,41],[85,42]], '#71898e', 0.85);
      // 雨丝
      const rain = [[63,32,62,36],[69,30,68,34],[76,28,75,32],[84,30,83,34],[88,34,87,38],[60,37,59,40],[72,33,71,37]];
      for (const [x0, y0, x1, y1] of rain) line(T, x0, y0, x1, y1, '#c6d8d8', 1, 0.65);
      // 水面雾线
      line(T, 67, 45, 74, 45, '#b6c9c9', 1, 0.55); line(T, 80, 44, 87, 44, '#b6c9c9', 1, 0.5);
      // 朱印
      rect(T, 84, 27, 2, 2, '#b5442c'); px(T, 84, 27, '#d76a4f');
      // 伞骨（自伞顶向伞缘放射）
      for (let i = 0; i < RIM_ANGLES.length; i++) {
        const a = RIM_ANGLES[i] * Math.PI / 180;
        const ex = CX + Math.cos(a) * (RX - 1), ey = CY + Math.sin(a) * (RY - 1);
        line(T, HUBX, HUBY, ex, ey, RIB, 1, 0.88);
        // 骨端小钉
        px(T, ex, ey, RIM_LT);
      }
      // 编圈：靠近伞缘的弧线
      for (const f of [0.68, 0.84]) {
        for (let i = 0; i < 24; i++) {
          const a0 = (-20 + i * 9) * Math.PI / 180, a1 = (-20 + (i + 1) * 9) * Math.PI / 180;
          line(T, CX + Math.cos(a0) * RX * f, CY + Math.sin(a0) * RY * f, CX + Math.cos(a1) * RX * f, CY + Math.sin(a1) * RY * f, RIB, 1, 0.42);
        }
      }
      // 伞缘：赭色包边
      for (let i = 0; i < 36; i++) {
        const a0 = (i * 10) * Math.PI / 180, a1 = ((i + 1) * 10) * Math.PI / 180;
        // 仅下半圈 + 两侧可见缘
        if (a0 > Math.PI * 0.98 && a0 < Math.PI * 2.05) {
          line(T, CX + Math.cos(a0) * (RX - 0.6), CY + Math.sin(a0) * (RY - 0.6), CX + Math.cos(a1) * (RX - 0.6), CY + Math.sin(a1) * (RY - 0.6), RIM, 2);
          line(T, CX + Math.cos(a0) * (RX - 1.5), CY + Math.sin(a0) * (RY - 1.5), CX + Math.cos(a1) * (RX - 1.5), CY + Math.sin(a1) * (RY - 1.5), RIM_LT, 1, 0.75);
        }
      }
      // 伞面边缘的暗线
      line(T, 58, 33, 62, 42, RIM_SH, 1, 0.7);
      line(T, 94, 34, 92, 42, RIM_SH, 1, 0.8);
    });
    // 伞顶小钮
    ellipse(L, HUBX, HUBY, 2.4, 2.2, '#33271f');
    px(L, HUBX - 1, HUBY - 1, '#8a6a3e'); px(L, HUBX, HUBY - 2, '#c9a35c');
    // 伞骨外露的短尖（檐口）
    for (const a of RIM_ANGLES) {
      const r = a * Math.PI / 180;
      const x = Math.min(93, CX + Math.cos(r) * (RX + 0.5)), y = CY + Math.sin(r) * (RY + 0.5);
      if (y > 32) { px(L, x, y, '#6b4f2e'); px(L, x, y + 1, '#33271f'); }
    }
  }, '#15181a');
}

function drawUmbrellaShaft(d) {
  // 伞柄：从伞面下缘斜向右手
  const P = ribbon([[73.2, 44.5],[70.4, 66],[67.2, 88.5]], [3.2, 3.2, 3.4]);
  layer(d, (L) => {
    poly(L, P, '#6b5030');
    fillMasked(L, polyMask(P), (T) => {
      line(T, 72.2, 46, 66.2, 87, '#a07a48', 1);
      line(T, 73.8, 47, 68.4, 87, '#3e2d1b', 1);
      line(T, 72.8, 48, 67.4, 86, '#c9a46b', 1, 0.55);
      // 竹节
      for (const y of [52, 62, 72, 82]) {
        const x = 73.2 - (y - 44.5) * (6.0 / 44);
        line(T, x - 2, y, x + 2, y - 1, '#3e2d1b', 1, 0.9);
        line(T, x - 2, y - 1, x + 2, y - 2, '#c9a46b', 1, 0.6);
      }
      // 伞面下缘铜箍
      poly(T, [[71.2, 45],[75.4, 44.4],[75.8, 47.6],[71.6, 48.2]], '#c9a46b');
      rect(T, 72, 45, 2, 2, '#eed7a0');
      px(T, 74, 47, '#8f6f3f');
    });
    // 伞柄尾端小铜头
    px(L, 66, 88, '#b08a4e'); px(L, 67, 88, '#e8cc89');
  }, INK);
  drawGripOver(d);
}

/* ---------- 玉笛 ---------- */
function drawFlute(d) {
  const JADE_W = '#e6ede3', JADE_LT = '#fbfdf7', JADE_SH = '#a9c0b6', JADE_DP = '#6f8a80';
  const GREEN = '#5a8a74', GREEN_LT = '#8fbfa4', GREEN_SH = '#3c6352';
  layer(d, (L) => {
    // 青玉流苏（自笛尾玉环垂下）
    line(L, 82, 78, 82, 82, '#8fb4a0', 1);
    ellipse(L, 81.5, 84, 2.0, 2.0, '#7fa88c');
    px(L, 80, 83, '#d9f0e2'); px(L, 82, 85, '#4f735d');
    const tas = ribbon([[81, 88],[80.5, 92],[79.5, 96],[79, 99]], [3.4, 3.2, 2.6, 1.0]);
    poly(L, tas, GREEN);
    fillMasked(L, polyMask(tas), (T) => {
      line(T, 80, 89, 79, 97, GREEN_LT, 1, 0.9);
      line(T, 82, 89, 81, 96, GREEN_SH, 1, 0.85);
      px(T, 80, 91, '#b7d8c4');
    });
    // 穗端散开
    line(L, 78.5, 99, 77, 102, GREEN_SH, 1); line(L, 79, 99, 79, 103, GREEN, 1); line(L, 80, 99, 81, 101, GREEN_SH, 1);
    // 笛身
    const pts = [[55, 96],[62, 91],[69, 86],[76, 80],[82, 76]];
    const widths = [4.4, 4.6, 4.6, 4.4, 4.2];
    const bp = ribbon(pts, widths);
    const bm = polyMask(bp);
    poly(L, bp, JADE_W);
    fillMasked(L, bm, (T) => {
      // 上侧受光
      line(T, 56, 93, 62, 89, JADE_LT, 2);
      line(T, 62, 89, 69, 84, JADE_LT, 2);
      line(T, 69, 84, 76, 78, JADE_LT, 2);
      line(T, 76, 78, 81, 74.5, JADE_LT, 2);
      // 下侧暗面
      line(T, 56, 97, 62, 92.5, JADE_SH, 2);
      line(T, 62, 92.5, 69, 87.5, JADE_SH, 2);
      line(T, 69, 87.5, 76, 81.5, JADE_SH, 2);
      line(T, 76, 81.5, 81, 77.5, JADE_SH, 2);
      // 两端青玉箍
      poly(T, [[53, 95],[57, 92],[59, 95],[55, 98]], '#4f6b63');
      poly(T, [[79, 75],[83, 72],[85, 75],[81, 78]], '#4f6b63');
      px(T, 55, 94, '#a9cfc0'); px(T, 82, 73, '#a9cfc0');
      // 笛孔
      for (const [x, y] of [[61, 89], [65, 86], [69, 83], [73, 80]]) {
        px(T, x, y, '#3c5049'); px(T, x + 1, y, '#5c756b'); px(T, x, y + 1, '#6f8a80', 0.7);
      }
      // 缠丝
      line(T, 66, 88, 68, 86.5, '#b08a4e', 1, 0.9);
      line(T, 67, 89, 69, 87.5, '#7c5f2e', 1, 0.8);
      // 冰裂高光
      px(T, 58, 92, '#ffffff'); px(T, 70, 82, '#ffffff', 0.9); px(T, 75, 77, '#ffffff', 0.8);
    });
  }, INK);
  drawGripOver(d);
}

function drawWeaponBack(d, s) {
  if (s.weapon === 'weapon_umbrella') drawUmbrellaCanopy(d);
}

function drawWeapon(d, s) {
  switch (s.weapon) {
    case 'weapon_sword': return drawSword(d);
    case 'weapon_saber': return drawSaber(d);
    case 'weapon_fan': return drawFan(d);
    case 'weapon_umbrella': return drawUmbrellaShaft(d);
    case 'weapon_flute': return drawFlute(d);
    default: return;
  }
}

/* ==========================================================================
 * 8. 合成与导出
 * ========================================================================== */

function renderBuffer(outfit) {
  const s = resolveOutfit(outfit);
  const dyeHex = DYE_HEX[s.dye] || null;
  const acc = { ...s, dyeHex };

  // 每件衣袍的原始点缀色（dye_none 时使用）
  const ROBE_ACCENT = {
    robe_ink: '#86ac9c',
    robe_bamboo: '#5d7f58',
    robe_rain: '#cdaa62',
    robe_merchant: '#5d7c62',
    robe_night: '#465a86',
    robe_armor: '#a7b4b8',
    robe_gold: '#c9a35c',
    robe_white: '#86a9b4',
  };
  acc.accentBase = ROBE_ACCENT[s.robe] || '#86ac9c';
  acc.accent = dyeHex || acc.accentBase;

  const d = new Uint8ClampedArray(W * H * 4);
  drawWeaponBack(d, acc);   // 伞面在最后层
  drawBackHair(d, s.hair);  // 后发
  drawCloakBack(d, acc);    // 披风后层
  drawRobe(d, acc);         // 腿/靴 + 衣袍 + 腰带 + 袖 + 手
  drawCloakFront(d, acc);   // 披风肩领 / 兜帽
  drawHead(d, s.face);      // 颈 + 头 + 五官
  drawHairFront(d, s.hair); // 刘海 / 侧发
  drawFaceAcc(d, acc);      // 面饰
  drawHairWear(d, s);       // 发饰 / 斗笠 / 马尾 / 辫子 / 披发
  drawWeapon(d, acc);       // 兵刃
  return d;
}

function bufToCanvas(buf) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const cx = c.getContext('2d');
  const img = cx.createImageData(W, H);
  img.data.set(buf);
  cx.putImageData(img, 0, 0);
  return c;
}

const CACHE_LIMIT = 240;
const _cache = new Map();
const _cacheOrder = [];

function cacheKey(o) {
  return [o.robe, o.cloak, o.hair, o.face, o.weapon, o.dye].join('|');
}

function getCharacterCanvas(outfit) {
  const o = resolveOutfit(outfit);
  const key = cacheKey(o);
  let c = _cache.get(key);
  if (!c) {
    c = bufToCanvas(renderBuffer(o));
    _cache.set(key, c);
    _cacheOrder.push(key);
    if (_cacheOrder.length > CACHE_LIMIT) {
      const old = _cacheOrder.shift();
      _cache.delete(old);
    }
  }
  return c;
}

/**
 * 在给定 ctx 的左上角绘制 96×128 透明底人物。
 * @param {CanvasRenderingContext2D} ctx
 * @param {{robe?:string,cloak?:string,hair?:string,face?:string,weapon?:string,dye?:string}} outfit
 * @param {object} [opts] 预留参数（如 opts.cache=false 可禁用缓存）
 */
export function drawCharacter(ctx, outfit, opts = {}) {
  if (!ctx) return;
  const o = resolveOutfit(outfit);
  if (opts && opts.cache === false) {
    const tmp = bufToCanvas(renderBuffer(o));
    ctx.drawImage(tmp, 0, 0);
    return;
  }
  ctx.drawImage(getCharacterCanvas(o), 0, 0);
}

/**
 * 把人物渲染进一张 canvas：设置 96×128、清空并绘制。
 * @param {HTMLCanvasElement} canvas
 * @param {object} outfit
 * @param {object} [opts]
 */
export function renderCharacter(canvas, outfit, opts = {}) {
  if (!canvas || !canvas.getContext) return;
  canvas.width = CHAR_W;
  canvas.height = CHAR_H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, CHAR_W, CHAR_H);
  ctx.imageSmoothingEnabled = false;
  drawCharacter(ctx, outfit, opts);
}

// 供调试/自检使用（不属于对外契约）
export const __ART_DEBUG__ = {
  resolveOutfit,
  renderBuffer,
  GROUND,
};
