/* ==========================================================================
 * 《武侠的日常》· 场景像素美术  js/scenes.js
 * 480×270 · 纯 canvas 绘制 · 6 场景 × 4 相位 × 4 天气 + 标题封面
 * 风格：16-bit 像素 × 宋式水墨 —— 低饱和墨蓝/青灰/赭石/暖金/朱砂/月白
 * ========================================================================== */

const W = 480;
const H = 270;
const PHASES = ['morning', 'noon', 'dusk', 'night'];
const WEATHERS = ['sunny', 'rain', 'wind', 'snow'];

/* ---------- 颜色工具 ---------- */
function h2r(hex) {
  let s = hex.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function r2h(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function mix(a, b, t) {
  const A = h2r(a), B = h2r(b);
  return r2h(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function rgba(hex, a) {
  const c = h2r(hex);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
}
function tone(hex, sat = 1, light = 1, tint = null, amt = 0) {
  let [r, g, b] = h2r(hex);
  if (sat !== 1) {
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
  }
  r *= light; g *= light; b *= light;
  if (tint) {
    const t = h2r(tint);
    r = r * (1 - amt) + t[0] * amt; g = g * (1 - amt) + t[1] * amt; b = b * (1 - amt) + t[2] * amt;
  }
  return r2h(r, g, b);
}
function dk(hex, f = 0.72) { return mix(hex, '#141a24', 1 - f); }
function lt(hex, f = 0.25) { return mix(hex, '#fff4dc', f); }

/* ---------- 确定性随机 / 抖动矩阵 ---------- */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
function bayer(x, y) {
  return (BAYER[((y | 0) >> 1) & 3][((x | 0) >> 1) & 3] + 0.5) / 16;
}

/* ---------- 基础像素图元 ---------- */
function rect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.max(0, Math.round(w)), Math.max(0, Math.round(h)));
}
function px(c, x, y, col, s = 1) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), s, s);
}
function line(c, x0, y0, x1, y1, col, thick = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  c.fillStyle = col;
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / n);
    const y = Math.round(y0 + (y1 - y0) * i / n);
    c.fillRect(x, y, thick, thick);
  }
}
function pxCircle(c, cx, cy, r, col, step = 1) {
  if (r <= 0) return;
  c.fillStyle = col;
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y += step) {
    const dy = (y + step / 2) / r;
    if (Math.abs(dy) > 1) continue;
    const half = Math.sqrt(Math.max(0, 1 - dy * dy)) * r;
    c.fillRect(Math.round(cx - half), Math.round(cy + y), Math.round(half * 2), step);
  }
}
function pxEllipse(c, cx, cy, rx, ry, col, step = 1) {
  if (rx <= 0 || ry <= 0) return;
  c.fillStyle = col;
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y += step) {
    const dy = (y + step / 2) / ry;
    if (Math.abs(dy) > 1) continue;
    const half = Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
    c.fillRect(Math.round(cx - half), Math.round(cy + y), Math.round(half * 2), step);
  }
}
function fillPoly(c, pts, col, step = 1) {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
  c.fillStyle = col;
  const y0 = Math.floor(minY), y1 = Math.ceil(maxY);
  for (let y = y0; y < y1; y += step) {
    const yc = y + step / 2;
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
        xs.push(a[0] + (b[0] - a[0]) * (yc - a[1]) / (b[1] - a[1]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.floor(xs[k]), xb = Math.ceil(xs[k + 1]);
      if (xb > xa) c.fillRect(xa, y, xb - xa, step);
    }
  }
}

/* 有序抖动光晕：像素点阵式柔光 */
function glow(c, cx, cy, r, col, strength = 0.5, power = 2, sx = 1, sy = 1) {
  if (r <= 0) return;
  const rgb = h2r(col);
  const x0 = Math.max(0, Math.floor((cx - r * sx) / 2) * 2);
  const x1 = Math.min(W, Math.ceil((cx + r * sx) / 2) * 2);
  const y0 = Math.max(0, Math.floor((cy - r * sy) / 2) * 2);
  const y1 = Math.min(H, Math.ceil((cy + r * sy) / 2) * 2);
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const dx = (x + 1 - cx) / (r * sx);
      const dy = (y + 1 - cy) / (r * sy);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= 1) continue;
      const a = strength * Math.pow(1 - d, power);
      if (a > bayer(x, y) * 0.92) {
        c.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + Math.min(0.92, a * 1.7).toFixed(3) + ')';
        c.fillRect(x, y, 2, 2);
      }
    }
  }
}

/* 抖动薄雾带 */
function mist(c, y, h, col, alpha = 0.34, seed = 1, x0 = 0, x1 = W, shape = null) {
  const rgb = h2r(col);
  const yy0 = Math.max(0, Math.floor(y / 2) * 2);
  const yy1 = Math.min(H, Math.ceil((y + h) / 2) * 2);
  for (let yy = yy0; yy < yy1; yy += 2) {
    const t = 1 - Math.abs((yy - y) / Math.max(1, h - 2) - 0.5) * 2;
    for (let x = Math.max(0, Math.floor(x0 / 2) * 2); x < Math.min(W, x1); x += 2) {
      if (shape && !shape(x, yy)) continue;
      const n = 0.55 + 0.45 * Math.sin(x * 0.017 + seed * 1.7 + yy * 0.13);
      const a = alpha * t * n;
      if (a > bayer(x, yy)) {
        c.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + Math.min(0.9, a * 1.7).toFixed(3) + ')';
        c.fillRect(x, yy, 2, 2);
      }
    }
  }
}

/* 抖动天空：分段色带 + 4×4 Bayer 有序抖动 */
function drawSky(c, colors, bottom = H) {
  const bw = W, bh = Math.min(H, bottom);
  const img = c.createImageData(bw, bh);
  const data = img.data;
  const rgb = colors.map(h2r);
  const n = rgb.length;
  for (let y = 0; y < bh; y += 2) {
    const t = (y / Math.max(1, bh - 1)) * (n - 1);
    const i = Math.min(n - 2, Math.floor(t));
    const f = t - i;
    const A = rgb[i], B = rgb[i + 1];
    const row = (y >> 1) & 3;
    for (let x = 0; x < bw; x += 2) {
      const b = (BAYER[row][(x >> 1) & 3] + 0.5) / 16;
      const C = f > b ? B : A;
      const xEnd = Math.min(bw, x + 2), yEnd = Math.min(bh, y + 2);
      for (let yy = y; yy < yEnd; yy++) {
        for (let xx = x; xx < xEnd; xx++) {
          const o = (yy * bw + xx) * 4;
          data[o] = C[0]; data[o + 1] = C[1]; data[o + 2] = C[2]; data[o + 3] = 255;
        }
      }
    }
  }
  c.putImageData(img, 0, 0);
}

/* 星子 */
function stars(c, count, seed, col, yMax = 120, opts = {}) {
  const { x0 = 0, x1 = W, y0 = 0, ex = null, bright = 1 } = opts;
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = Math.round(x0 + r() * (x1 - x0));
    const y = Math.round(y0 + r() * (yMax - y0));
    if (ex && Math.hypot(x - ex[0], y - ex[1]) < ex[2]) continue;
    const b = r();
    if (b > 0.86) {
      const cc = mix(col, '#ffffff', 0.35);
      rect(c, x, y, 2, 1, cc);
      rect(c, x - 1, y, 1, 1, rgba(cc, 0.6));
      rect(c, x + 2, y, 1, 1, rgba(cc, 0.6));
      rect(c, x, y - 1, 1, 1, rgba(cc, 0.65));
      rect(c, x, y + 1, 1, 1, rgba(cc, 0.65));
    } else if (b > 0.55) {
      rect(c, x, y, 2, 2, rgba(col, 0.8 * bright));
    } else {
      rect(c, x, y, 1, 1, rgba(col, (0.35 + b * 0.5) * bright));
    }
  }
}

/* 月亮：温润大月 + 环形抖动月晕 + 月海 */
function drawMoon(c, cx, cy, r, P, opts = {}) {
  const { halo = 2.6, haloA = 0.42, glowCol = P.moonHalo, body = P.moon, shade = P.moonShade } = opts;
  glow(c, cx, cy, r * halo, glowCol, haloA, 2.2);
  glow(c, cx, cy, r * 1.5, glowCol, haloA * 0.7, 1.6);
  pxCircle(c, cx, cy, r, body, 1);
  // 月海 / 暗纹
  const rr = rng(77 + Math.round(r));
  const craters = [[-0.34, -0.22, 0.24, 0.15], [0.2, 0.05, 0.3, 0.2], [-0.12, 0.38, 0.26, 0.13], [0.42, -0.36, 0.16, 0.1], [-0.48, 0.16, 0.13, 0.1]];
  for (const [ox, oy, rx, ry] of craters) {
    c.save();
    c.globalAlpha = 0.55;
    pxEllipse(c, cx + ox * r, cy + oy * r, rx * r, ry * r, shade, 1);
    c.restore();
  }
  // 下缘暗部
  for (let a = 0.15; a < 1; a += 0.2) {
    const yy = cy + r * (0.45 + a * 0.5);
    const hw = Math.sqrt(Math.max(0, 1 - Math.pow((yy - cy) / r, 2))) * r;
    c.globalAlpha = 0.5;
    rect(c, cx - hw * 0.8, yy, hw * 1.6, 1, shade);
    c.globalAlpha = 1;
  }
  // 左上高光
  c.globalAlpha = 0.6;
  pxCircle(c, cx - r * 0.28, cy - r * 0.3, r * 0.34, lt(body, 0.55), 1);
  c.globalAlpha = 1;
  // 稀薄云丝横过月面
  if (opts.veil) {
    for (let i = 0; i < 3; i++) {
      const yy = cy - r * 0.3 + i * r * 0.45 + rr() * 3;
      const ww = r * (1.4 + rr() * 0.6);
      c.globalAlpha = 0.3;
      rect(c, cx - ww / 2 + rr() * 6, yy, ww, 2, opts.veil);
      c.globalAlpha = 0.18;
      rect(c, cx - ww / 3 + rr() * 8, yy + 3, ww * 0.7, 1, opts.veil);
      c.globalAlpha = 1;
    }
  }
}

/* 太阳：低角度圆日 + 暖色光晕；kind: 'morning' | 'noon' | 'dusk' */
function drawSun(c, cx, cy, r, P, kind = 'noon') {
  const core = kind === 'dusk' ? '#ffe2a2' : '#fff6d6';
  const rim = kind === 'dusk' ? '#ffb866' : P.sun;
  glow(c, cx, cy, r * (kind === 'noon' ? 3.2 : 4.4), kind === 'dusk' ? '#ff9450' : '#ffd98e', kind === 'noon' ? 0.38 : 0.5, 2.0);
  pxCircle(c, cx, cy, r + 3, rgba(kind === 'dusk' ? '#ffc070' : '#ffe9b0', 0.38), 1);
  pxCircle(c, cx, cy, r, rim, 1);
  pxCircle(c, cx, cy, Math.max(1, r - 2), core, 1);
  if (kind === 'dusk') {
    // 夕阳横纹
    for (let i = 0; i < 3; i++) {
      const yy = cy - r * 0.1 + i * Math.round(r * 0.32);
      c.globalAlpha = 0.35;
      rect(c, cx - r, yy, r * 2, 1, '#ffd48a');
      c.globalAlpha = 1;
    }
  }
}

/* 云：平底圆团 + 底缘抖动阴影 */
function cloud(c, x, y, w, h, col, shade, seed = 1, alpha = 1, opts = {}) {
  const r = rng(seed);
  c.save();
  c.globalAlpha = alpha;
  const cy = y + h * 0.66;
  pxEllipse(c, x + w * 0.5, cy, w * 0.5, h * 0.3, col);
  const n = opts.bumps || 3;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const bx = x + w * (0.17 + 0.66 * f + (r() - 0.5) * 0.08);
    const brx = w * (0.15 + r() * 0.11);
    const bry = h * (0.34 + r() * 0.24);
    const by = y + h * 0.58 - (i % 2) * h * 0.16 - r() * h * 0.08;
    pxEllipse(c, bx, by, brx, bry, col);
  }
  // 顶部受光高光
  for (let i = 0; i < 2; i++) {
    const bx = x + w * (0.32 + i * 0.26 + r() * 0.06);
    c.globalAlpha = alpha * 0.5;
    pxEllipse(c, bx, y + h * (0.38 + i * 0.06), w * 0.14, h * 0.13, lt(col, 0.5));
    c.globalAlpha = alpha;
  }
  // 底部阴影
  for (let i = 0; i < 5; i++) {
    const yy = y + h * 0.68 + i * 2;
    const hw = w * 0.46 * Math.sqrt(Math.max(0, 1 - Math.pow((yy - cy) / (h * 0.38), 2)));
    for (let xx = x + w * 0.5 - hw; xx < x + w * 0.5 + hw; xx += 2) {
      if (bayer(xx, yy) < 0.25 + i * 0.15) rect(c, xx, yy, 2, 2, shade);
    }
  }
  c.restore();
}

/* 远山：多层剪影 + 山脊高光 + 可选雪线 */
function ridge(c, x0, x1, baseY, amp, seed, col, opts = {}) {
  const { step = 2, freq = 1, rim = null, rimA = 0.5, snow = null, snowA = 0.85, ys = 0 } = opts;
  const r = rng(seed);
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  const r2 = rng(seed + 91);
  const jit = [];
  for (let x = x0; x <= x1 + step; x += step) jit.push((r2() - 0.5) * 2.2);
  const fn = (x) => baseY - amp * (0.55 + 0.27 * Math.sin(x * 0.011 * freq + ph[0]) + 0.16 * Math.sin(x * 0.027 * freq + ph[1]) + 0.1 * Math.sin(x * 0.061 * freq + ph[2]) + 0.06 * Math.sin(x * 0.13 * freq + ph[3]));
  let k = 0;
  for (let x = x0; x < x1; x += step, k++) {
    const y = Math.round(fn(x + step / 2) + jit[k % jit.length]) + ys;
    if (snow) {
      rect(c, x, y, step, 1, mix(col, snow, 0.35));
      rect(c, x, y + 1, step, 2, mix(col, snow, snowA * (0.5 + 0.3 * Math.sin(x * 0.08 + seed))));
      rect(c, x, y + 3, step, 4 + (k * 7 % 5), mix(col, snow, 0.45));
      rect(c, x, y + 7, step, 2, mix(col, snow, 0.18));
    }
    rect(c, x, y + (snow ? 8 : 0), step, H - y, col);
    if (snow) {
      // 再叠一层抖动雪向山腰渐隐
      for (let yy = y + 9; yy < y + 26; yy += 2) {
        for (let xx = x; xx < x + step; xx += 2) {
          if (bayer(xx, yy) < 0.55 - (yy - y - 9) / 34) rect(c, xx, yy, step, 2, mix(col, snow, 0.55));
        }
      }
    }
    if (rim) {
      c.globalAlpha = rimA;
      rect(c, x, y, step, 1, rim);
      c.globalAlpha = 1;
    }
  }
}

/* 水面：抖动底色 + 波纹 + 雨点/风纹 */
function waterBase(c, x0, x1, y0, y1, P, env, opts = {}) {
  const top = opts.top || mix(P.water, P.waterHi, 0.24);
  const bot = opts.bot || P.waterDeep;
  const cols = opts.colors || [top, mix(top, bot, 0.38), mix(top, bot, 0.74), bot];
  const nc = cols.length;
  for (let y = y0; y < y1; y += 2) {
    const f = (y - y0) / Math.max(1, y1 - y0 - 2);
    const p = Math.min(nc - 1.001, Math.max(0, f * (nc - 1)));
    const i = Math.floor(p), fr = p - i;
    for (let x = x0; x < x1; x += 2) {
      const col = fr > bayer(x, y) ? cols[i + 1] : cols[i];
      rect(c, x, y, 2, 2, col);
    }
  }
  const r = rng(opts.seed || 7);
  const area = (x1 - x0) * (y1 - y0);
  const n = opts.ripples ?? Math.round(area / 330);
  const wind = env.weather === 'wind';
  const rain = env.weather === 'rain';
  for (let i = 0; i < n; i++) {
    const rx = x0 + r() * (x1 - x0);
    const ry = y0 + 2 + r() * (y1 - y0 - 4);
    const len = wind ? 8 + r() * 16 : 4 + r() * (rain ? 8 : 9);
    const col = r() < 0.42 ? P.waterDeep : (r() < 0.62 ? P.waterHi : mix(P.water, P.waterHi, 0.45));
    c.globalAlpha = 0.3 + r() * 0.35;
    rect(c, rx, ry, len, 1, col);
    if (r() < 0.4) rect(c, rx + 3, ry + 1, len * 0.6, 1, col);
    c.globalAlpha = 1;
  }
  if (rain) {
    const r2 = rng((opts.seed || 7) + 31);
    const rn = Math.round(area / 190);
    for (let i = 0; i < rn; i++) {
      const rx = x0 + r2() * (x1 - x0);
      const ry = y0 + 2 + r2() * (y1 - y0 - 5);
      c.globalAlpha = 0.35 + r2() * 0.45;
      rect(c, rx, ry, 3 + r2() * 6, 1, P.waterHi);
      c.globalAlpha = 1;
      if (r2() < 0.45) {
        rect(c, rx + 2, ry - 2, 1, 2, P.waterHi);
        rect(c, rx - 1, ry - 1, 1, 1, P.waterHi);
        rect(c, rx + 4, ry - 1, 1, 1, P.waterHi);
      }
    }
  }
  if (opts.mistTop) mist(c, y0 - 6, 18, opts.mistTop, 0.4, (opts.seed || 7) + 3, x0, x1);
}

/* 水中倒影：竖向波光 */
function reflection(c, x, y0, y1, col, opts = {}) {
  const { width = 7, alpha = 0.75, seed = 3, amp = 2.4 } = opts;
  const r = rng(seed);
  c.save();
  for (let y = y0; y < y1; y += 2) {
    const t = (y - y0) / Math.max(1, y1 - y0);
    const off = Math.round(Math.sin(y * 0.34 + seed * 1.3) * amp * (0.4 + t));
    const w = Math.max(2, Math.round(width * (1 - t * 0.45)));
    c.globalAlpha = alpha * (1 - t * 0.55) * (0.6 + 0.4 * r());
    rect(c, x + off - w / 2, y, w, 2, col);
    if (r() < 0.35) rect(c, x + off - w / 2 + 2, y, Math.max(1, w - 4), 1, lt(col, 0.4));
  }
  c.restore();
}

/* ---------- 天气粒子 ---------- */
function drawRain(c, env, opts = {}) {
  const { strength = 1, x0 = 0, x1 = W, y0 = 0, y1 = H } = opts;
  const r = rng(20250307);
  const n = Math.round(120 * strength * ((x1 - x0) / W) * ((y1 - y0) / H) + 8);
  c.save();
  for (let layer = 0; layer < 2; layer++) {
    const count = layer === 0 ? n : Math.round(n * 0.4);
    for (let i = 0; i < count; i++) {
      const x = x0 + r() * (x1 - x0 + 30) - 10;
      const y = y0 + r() * (y1 - y0);
      const len = (layer === 0 ? 6 : 11) + r() * (layer === 0 ? 8 : 9);
      const slope = 0.42 + r() * 0.16;
      const a = layer === 0 ? 0.22 + r() * 0.24 : 0.14 + r() * 0.18;
      c.fillStyle = layer === 0 ? rgba('#dbe9ee', a) : rgba('#f2f8fa', a);
      for (let t = 0; t < len; t += 2) {
        const xx = Math.round(x - slope * t);
        const yy = Math.round(y + t);
        if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
        c.fillRect(xx, yy, layer === 0 ? 1 : 1, 2);
      }
    }
  }
  c.restore();
}

function drawSnow(c, env, opts = {}) {
  const { strength = 1, x0 = 0, x1 = W, y0 = 0, y1 = H } = opts;
  const r = rng(19870307);
  const n = Math.round(120 * strength * ((x1 - x0) / W) * ((y1 - y0) / H) + 6);
  c.save();
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + r() * (x1 - x0));
    const y = Math.round(y0 + r() * (y1 - y0));
    const b = r();
    if (b > 0.88) {
      rect(c, x, y, 3, 3, rgba('#ffffff', 0.92));
      rect(c, x + 1, y - 1, 1, 1, rgba('#ffffff', 0.75));
      rect(c, x - 1, y + 1, 1, 1, rgba('#ffffff', 0.7));
      rect(c, x + 1, y + 2, 1, 1, rgba('#c8d8e8', 0.7));
    } else if (b > 0.55) {
      rect(c, x, y, 2, 2, rgba('#f8fbfd', 0.85));
    } else {
      rect(c, x, y, 1, 1, rgba('#f0f6fa', 0.55 + r() * 0.3));
    }
  }
  c.restore();
}

/* 风吹落叶 / 飞絮 */
function drawWindMotes(c, env, opts = {}) {
  const { count = 16, colors = ['#c98a4a', '#a8653c', '#8a9a60', '#d9b06a'], seed = 55, y0 = 40, y1 = 250 } = opts;
  const r = rng(seed);
  c.save();
  for (let i = 0; i < count; i++) {
    const x = 20 + r() * (W - 40);
    const y = y0 + r() * (y1 - y0);
    const col = colors[Math.floor(r() * colors.length)];
    const len = 4 + Math.floor(r() * 5);
    const up = r() < 0.5 ? 1 : -1;
    for (let t = 0; t < len; t++) {
      px(c, x + t * 2, y - Math.round(t * t * 0.16) * up, col, 1);
    }
    if (r() < 0.4) px(c, x + 2, y + 2, mix(col, '#3a2a22', 0.4), 1);
    c.globalAlpha = 0.85;
  }
  c.restore();
}

/* 远处飞鸟 */
function birds(c, list, col, size = 1) {
  c.fillStyle = col;
  for (const [x, y, s = 1] of list) {
    const w = Math.round(3 * s);
    c.fillRect(Math.round(x - w), Math.round(y), w, 1);
    c.fillRect(Math.round(x - w + 1), Math.round(y - 1), w - 1, 1);
    c.fillRect(Math.round(x + 1), Math.round(y), w, 1);
    c.fillRect(Math.round(x + 1), Math.round(y - 1), w - 1, 1);
    c.fillRect(Math.round(x - 1), Math.round(y), 2, 1);
  }
}

/* 光柱 / 斜阳 */
function lightShaft(c, x0, y0, x1, y1, w, col, alpha = 0.12) {
  // 斜向像素光带（抖动）
  const steps = 46;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    for (let k = -w / 2; k < w / 2; k += 2) {
      const xx = Math.round(cx + k * (0.4 + t * 0.6));
      const yy = Math.round(cy + k * 0.18);
      if (bayer(xx, yy) < 0.5) rect(c, xx, yy, 2, 2, rgba(col, alpha * (1 - t * 0.7)));
    }
  }
}
/* ==========================================================================
 * 调色板：四相位基础色 + 天气变体
 * ========================================================================== */
const BASE_PAL = {
  morning: {
    sky: ['#3e5f7a', '#5b7f90', '#89a6a4', '#c0c8b2', '#ecd5a6', '#f8e5b8'],
    skyGlow: '#f9dca4', sun: '#fff2c8', sunCore: '#fffbe8',
    cloud: '#f4e6c8', cloudShade: '#b9b8ac',
    star: '#f5ecd0', moon: '#fbf2d0', moonShade: '#e7d9ae', moonHalo: '#f4e2b8',
    ink: '#1b2731', inkSoft: '#2c3a44',
    wall: '#e5d4b2', wallShade: '#bba98d', wallDeep: '#8a7c6a',
    wood: '#96643f', woodDark: '#5c3c2a', woodDeep: '#38261f', woodLight: '#c58c56',
    roof: '#40525e', roofDark: '#2a3843', roofLight: '#6b7f89',
    stone: '#beb8a5', stoneDark: '#888374', stoneDeep: '#5a5950',
    water: '#648c92', waterDeep: '#3a606c', waterHi: '#cfe0d6',
    hillFar: '#a9bdb8', hillMid: '#7d9a99', hillNear: '#516f74',
    foliage: '#5f7d54', foliageDark: '#3c5442', foliageLight: '#96ad6f',
    grass: '#7f8d5e', dirt: '#b58f62', dirtDark: '#806142',
    lantern: '#d45f38', lanternHi: '#ffe4a4', lanternDark: '#8e3a2a',
    cloth: '#b5442c', clothDark: '#7c2e24', gold: '#e3b76d',
    snow: '#f4f1e5', snowShade: '#c2c8c8',
    warm: '#ffd898', lit: '#ffd98e', litMid: '#eda45c', litDim: '#a85f3e', fire: '#ff9a4a',
  },
  noon: {
    sky: ['#2f6c8c', '#4a8ba5', '#77b1bc', '#b1d2cb', '#dbe5d2', '#edf0dd'],
    skyGlow: '#fff0c2', sun: '#fff8dc', sunCore: '#ffffff',
    cloud: '#f6f4e8', cloudShade: '#b9c8c8',
    star: '#f5ecd0', moon: '#fbf2d0', moonShade: '#e7d9ae', moonHalo: '#f4e2b8',
    ink: '#1b2731', inkSoft: '#2c3a44',
    wall: '#ebdab8', wallShade: '#c1b092', wallDeep: '#8e806d',
    wood: '#9c6a44', woodDark: '#5e3e2b', woodDeep: '#38261f', woodLight: '#cf9762',
    roof: '#475a66', roofDark: '#2d3c48', roofLight: '#7c9099',
    stone: '#c7c2af', stoneDark: '#918c7c', stoneDeep: '#64635b',
    water: '#6c9ca2', waterDeep: '#3c6b78', waterHi: '#dcece2',
    hillFar: '#aac4c4', hillMid: '#82a6a9', hillNear: '#567c82',
    foliage: '#648655', foliageDark: '#415c47', foliageLight: '#9fba75',
    grass: '#879560', dirt: '#bd996a', dirtDark: '#89694a',
    lantern: '#d9643c', lanternHi: '#ffe8b0', lanternDark: '#8e3a2a',
    cloth: '#bd472e', clothDark: '#823026', gold: '#e8bd74',
    snow: '#f6f5ec', snowShade: '#c6cfd2',
    warm: '#fff0c2', lit: '#ffe0a0', litMid: '#f0b06a', litDim: '#b06a44', fire: '#ffa050',
  },
  dusk: {
    sky: ['#1f2a4e', '#333661', '#5a4168', '#924f64', '#c96658', '#e88c58', '#f4b46c', '#f8ca86'],
    skyGlow: '#f7b062', sun: '#ffe0a0', sunCore: '#fff0c4',
    cloud: '#d98a72', cloudShade: '#7a5470',
    star: '#f5ecd0', moon: '#fbf2d0', moonShade: '#e7d9ae', moonHalo: '#f4e2b8',
    ink: '#1b2233', inkSoft: '#2c3046',
    wall: '#d3a883', wallShade: '#94736a', wallDeep: '#64505a',
    wood: '#7c4a37', woodDark: '#442c2b', woodDeep: '#2a1d22', woodLight: '#b86e4a',
    roof: '#34354c', roofDark: '#20223a', roofLight: '#7a5c6c',
    stone: '#ab8e82', stoneDark: '#705f67', stoneDeep: '#484353',
    water: '#b47e62', waterDeep: '#3c3a56', waterHi: '#f7c67e',
    hillFar: '#a87878', hillMid: '#6e5570', hillNear: '#3d3a55',
    foliage: '#5e5c48', foliageDark: '#3a3d3a', foliageLight: '#a08254',
    grass: '#7e6f50', dirt: '#a87a58', dirtDark: '#6c4c40',
    lantern: '#ee7040', lanternHi: '#ffe6a6', lanternDark: '#9c422c',
    cloth: '#c24a30', clothDark: '#7e2e26', gold: '#f0bd6e',
    snow: '#efd0b6', snowShade: '#a88a92',
    warm: '#ffd08a', lit: '#ffdd98', litMid: '#f4a85e', litDim: '#ad5c3c', fire: '#ff9a48',
  },
  night: {
    sky: ['#070e1c', '#0c1629', '#12233b', '#1a324b', '#24435c', '#30546c'],
    skyGlow: '#8a97a0', sun: '#fff2c8', sunCore: '#fffbe8',
    cloud: '#243750', cloudShade: '#16263c',
    star: '#f2ecd8', moon: '#f8eecb', moonShade: '#e4d6a8', moonHalo: '#f2e2b4',
    ink: '#0e1524', inkSoft: '#1c263a',
    wall: '#465064', wallShade: '#2e384e', wallDeep: '#1f283c',
    wood: '#443a42', woodDark: '#26212f', woodDeep: '#15141f', woodLight: '#7a5c50',
    roof: '#1b2439', roofDark: '#101627', roofLight: '#3a4862',
    stone: '#424e64', stoneDark: '#2c364c', stoneDeep: '#1c2538',
    water: '#142640', waterDeep: '#081526', waterHi: '#d6c18a',
    hillFar: '#33495f', hillMid: '#21354c', hillNear: '#132238',
    foliage: '#263a36', foliageDark: '#162925', foliageLight: '#405c4e',
    grass: '#2c3c3e', dirt: '#3c3c44', dirtDark: '#272a34',
    lantern: '#f47a42', lanternHi: '#ffe9ac', lanternDark: '#a84a2e',
    cloth: '#b84a34', clothDark: '#702a28', gold: '#e8bc74',
    snow: '#dfe7ee', snowShade: '#7e90a8',
    warm: '#ffd28a', lit: '#ffe4a4', litMid: '#f6ac60', litDim: '#b8683e', fire: '#ff9a4a',
  },
};

const WEATHER_SKY = {
  rain: {
    morning: ['#4b5f6e', '#637882', '#7f9094', '#9aa4a0', '#b8b6a8', '#c9c0ac'],
    noon: ['#3d5666', '#526e7a', '#6f8790', '#8fa0a0', '#adb3aa', '#c2c2b4'],
    dusk: ['#262f47', '#3a3e58', '#5a4a5c', '#7a5a62', '#9c6c66', '#b8826e'],
    night: ['#080f19', '#0e1826', '#172638', '#203346', '#2a3f51', '#33495a'],
  },
  snow: {
    morning: ['#5e7486', '#8195a0', '#a8b6b8', '#c9d0c8', '#e4e0d2', '#f2ecdc'],
    noon: ['#5d7c92', '#7d99a8', '#a3b8be', '#c9d4d2', '#e6e8dc', '#f4f2e4'],
    dusk: ['#343a58', '#4c4a6a', '#74607a', '#a27c84', '#cfa08e', '#ecc6a6'],
    night: ['#0b1322', '#122036', '#1b2e46', '#263c54', '#334c62', '#3f5a6e'],
  },
  wind: {
    morning: ['#48677e', '#668692', '#91a9a2', '#c5c8b2', '#ead2a8', '#f4ddb2'],
    noon: ['#3a748f', '#5a94a8', '#85b6ba', '#b8d2c6', '#dcdcc4', '#eadcba'],
    dusk: ['#2b3456', '#454068', '#744a68', '#b25e5a', '#e08454', '#f2b06a'],
    night: ['#080f1d', '#0e1a2d', '#162842', '#203a52', '#2c4d62', '#385b6e'],
  },
};

const CLOUD_COL = {
  rain: {
    morning: ['#9aa4a4', '#68767c'], noon: ['#93a0a2', '#636f76'], dusk: ['#8a6a70', '#4c4054'], night: ['#2a3c50', '#172638'],
  },
  snow: {
    morning: ['#ece9de', '#b8c0c2'], noon: ['#f2f0e6', '#bcc6c8'], dusk: ['#e8c2a6', '#9c7c88'], night: ['#40546a', '#24364c'],
  },
  wind: {
    morning: ['#efe0c4', '#b0ac9e'], noon: ['#f0eedc', '#b2bcb6'], dusk: ['#e09a7a', '#7c5670'], night: ['#2a3e56', '#18283e'],
  },
};

/* 天气对场景固有色的统一色调处理（天空/云/灯火另有单独替换） */
function weatherize(base, phase, weather) {
  const out = { ...base };
  if (WEATHER_SKY[weather] && WEATHER_SKY[weather][phase]) out.sky = WEATHER_SKY[weather][phase].slice();
  let sat = 1, light = 1, tint = null, amt = 0;
  if (weather === 'rain') {
    sat = 0.66; light = phase === 'night' ? 0.94 : 0.86;
    tint = phase === 'night' ? '#46607a' : '#4e6576'; amt = phase === 'night' ? 0.10 : 0.14;
  } else if (weather === 'snow') {
    sat = 0.66; light = phase === 'night' ? 1.08 : 1.09;
    tint = '#dbe7ee'; amt = 0.15;
  } else if (weather === 'wind') {
    sat = 0.9; light = phase === 'night' ? 1.0 : 0.98;
    tint = phase === 'dusk' ? '#d08a5a' : '#c9a66b'; amt = phase === 'dusk' ? 0.10 : 0.07;
  }
  const keys = ['ink', 'inkSoft', 'wall', 'wallShade', 'wallDeep', 'wood', 'woodDark', 'woodDeep', 'woodLight',
    'roof', 'roofDark', 'roofLight', 'stone', 'stoneDark', 'stoneDeep', 'water', 'waterDeep', 'waterHi',
    'hillFar', 'hillMid', 'hillNear', 'foliage', 'foliageDark', 'foliageLight', 'grass', 'dirt', 'dirtDark'];
  for (const k of keys) out[k] = tone(base[k], sat, light, tint, amt);
  if (CLOUD_COL[weather] && CLOUD_COL[weather][phase]) {
    out.cloud = CLOUD_COL[weather][phase][0];
    out.cloudShade = CLOUD_COL[weather][phase][1];
  }
  // 雨天的水面和湿石更冷、更亮一点，雪天雪色随相位
  if (weather === 'rain') {
    out.waterHi = phase === 'night' ? '#8fa8b4' : '#cfdde0';
    out.water = phase === 'night' ? '#1a3048' : mix(base.water, '#6d7f88', 0.35);
    out.waterDeep = phase === 'night' ? '#0b1a2c' : mix(base.waterDeep, '#3d4f5a', 0.3);
    out.groundWet = '#8fa4aa';
  }
  if (weather === 'snow') {
    out.snow = phase === 'night' ? '#dbe4ec' : (phase === 'dusk' ? '#f0d4bc' : '#f6f5ec');
    out.snowShade = phase === 'night' ? '#7e90a8' : (phase === 'dusk' ? '#b08e98' : '#c6cfd2');
    out.water = phase === 'night' ? '#1c3148' : mix(base.water, '#b9c9cc', 0.35);
  }
  if (weather === 'wind') {
    if (phase === 'dusk') out.skyGlow = '#f8b46a';
  }
  out.groundWet = out.groundWet || null;
  return out;
}

function makeEnv(scene, phase, weather) {
  if (!PHASES.includes(phase)) phase = 'morning';
  if (!WEATHERS.includes(weather)) weather = 'sunny';
  const P = weatherize(BASE_PAL[phase], phase, weather);
  const night = phase === 'night';
  const dusk = phase === 'dusk';
  const morning = phase === 'morning';
  const noon = phase === 'noon';
  // lamp：灯笼/窗火的点亮程度
  const lamp = night ? 1 : dusk ? 0.92 : (weather === 'rain' || weather === 'snow') ? 0.62 : 0;
  return {
    scene, phase, weather, P,
    night, dusk, morning, noon,
    lamp, lampOn: lamp > 0.2,
    rain: weather === 'rain', snow: weather === 'snow', wind: weather === 'wind',
    snowCap: weather === 'snow',
  };
}
/* ==========================================================================
 * 建筑与道具像素件：瓦顶 / 窗 / 灯笼 / 旗幡 / 石灯 / 火盆 / 小人
 * ========================================================================== */

/* 宋式歇山/悬山瓦顶：屋脊 + 下凹檐线 + 起翘檐角 + 瓦垄 + 积雪 */
function tiledRoof(c, cx, topY, baseW, h, P, opts = {}) {
  const tile = opts.tile || P.roof;
  const dark = opts.dark || P.roofDark;
  const light = opts.light || P.roofLight;
  const snowCol = opts.snow || P.snow;
  const snowOn = opts.snowCap ?? false;
  const tipLift = opts.tipLift ?? 7;
  const ridgeFrac = opts.ridgeFrac ?? 0.58;
  const yBase = topY + h;
  const halfMax = baseW / 2;
  const rim = opts.rim || null;
  for (let x = cx - halfMax; x < cx + halfMax; x += 2) {
    const u = (x + 1 - cx) / halfMax;
    const au = Math.abs(u);
    let top;
    if (au <= ridgeFrac) top = topY;
    else top = topY + (yBase - 7 - topY) * Math.pow((au - ridgeFrac) / (1 - ridgeFrac), 1.7);
    const eave = yBase - tipLift * Math.pow(au, 2.8);
    const yA = Math.round(top), yB = Math.round(eave);
    if (yB - yA < 2) continue;
    rect(c, x, yA, 2, yB - yA, tile);
    const idx = Math.round((x - cx) / 2);
    // 瓦垄
    if (idx % 3 === 1 && yB - yA > 6) rect(c, x, yA + 3, 2, yB - yA - 6, mix(tile, dark, 0.62));
    // 左上受光
    if (u < 0.1 && yB - yA > 8) {
      c.globalAlpha = 0.34;
      rect(c, x, yA + 2, 2, Math.min(9, yB - yA - 4), light);
      c.globalAlpha = 1;
    }
    // 檐口暗边
    rect(c, x, yB - 3, 2, 3, dark);
    // 檐口暖光边
    if (rim && au > 0.3) {
      c.globalAlpha = 0.6;
      rect(c, x, yB - 4, 2, 1, rim);
      c.globalAlpha = 1;
    }
    // 屋脊
    if (au <= ridgeFrac + 0.03) {
      rect(c, x, yA, 2, 2, dark);
      rect(c, x, yA, 2, 1, lt(tile, 0.3));
    }
    // 积雪
    if (snowOn) {
      const cap = 4 + Math.round(3 * (0.5 + 0.5 * Math.sin(x * 0.12 + (opts.seed || 11)))) + (idx % 2 ? 1 : 0);
      const capY = Math.min(yA + cap, yB - 3);
      if (capY > yA) {
        rect(c, x, yA, 2, capY - yA, snowCol);
        rect(c, x, yA, 2, 1, lt(snowCol, 0.5));
        if (bayer(x, capY) < 0.55) rect(c, x, capY, 2, 1, mix(snowCol, tile, 0.45));
      }
      if (au > 0.78 && yB - yA > 4) rect(c, x, yB - 4, 2, 1, snowCol);
    }
    // 檐角起翘小钩
    if (au > 0.9) {
      const dir = u < 0 ? -1 : 1;
      rect(c, x + dir * 2, yA - 2, 2, 3, dark);
      rect(c, x + dir * 4, yA - 5, 2, 4, dark);
      rect(c, x + dir * 4, yA - 5, 2, 1, lt(tile, 0.3));
    }
  }
  // 脊端鸱吻
  if (opts.ornament !== false) {
    const xl = Math.round(cx - ridgeFrac * halfMax);
    const xr = Math.round(cx + ridgeFrac * halfMax);
    rect(c, xl - 2, topY - 4, 4, 5, dark);
    rect(c, xl - 4, topY - 7, 3, 4, dark);
    rect(c, xl - 5, topY - 8, 2, 2, dark);
    rect(c, xr - 2, topY - 4, 4, 5, dark);
    rect(c, xr + 1, topY - 7, 3, 4, dark);
    rect(c, xr + 3, topY - 8, 2, 2, dark);
    if (opts.jewel) {
      rect(c, cx - 2, topY - 5, 4, 4, opts.jewel);
      rect(c, cx - 1, topY - 6, 2, 2, lt(opts.jewel, 0.55));
    }
  }
}

/* 木格窗：点灯时暖光 + 窗棂；不点灯时冷色反光 */
function latticeWindow(c, x, y, w, h, P, opts = {}) {
  const {
    lit = false, glowAmt = 1, frame = P.woodDark, bars = P.woodDeep,
    spacing = 9, glowR = 1.7, warm = true, plain = false, shade = null, alpha = 1,
  } = opts;
  if (lit) glow(c, x + w / 2, y + h / 2, Math.max(w, h) * glowR, P.warm, 0.28 * glowAmt * alpha, 2.0);
  rect(c, x + 2, y + 3, w, h, rgba('#0b1018', 0.35 * alpha));
  rect(c, x, y, w, h, frame);
  const inner = warm ? (lit ? P.lit : mix(P.ink, '#0d1826', 0.5)) : mix(P.woodDark, P.ink, 0.4);
  rect(c, x + 2, y + 2, w - 4, h - 4, inner);
  if (lit) {
    for (let yy = y + 2; yy < y + h - 2; yy += 2) {
      const f = (yy - y) / h;
      for (let xx = x + 2; xx < x + w - 2; xx += 2) {
        if (bayer(xx, yy) < f * 0.72) rect(c, xx, yy, 2, 2, P.litMid);
        else if (bayer(xx, yy) > 0.9) rect(c, xx, yy, 2, 2, mix(P.lit, '#fff8e0', 0.65));
      }
    }
    if (shade) { c.save(); c.globalAlpha = 0.6; shade(c); c.restore(); }
  } else {
    c.save();
    c.globalAlpha = 0.42;
    for (let i = 0; i < 3; i++) rect(c, x + 5 + i * 9, y + 4, 2, h - 8 - i * 4, P.skyGlow);
    c.restore();
  }
  if (!plain) {
    for (let xx = x + spacing; xx < x + w - 3; xx += spacing) rect(c, xx, y + 2, 2, h - 4, bars);
    for (let yy = y + spacing; yy < y + h - 3; yy += spacing) rect(c, x + 2, yy, w - 4, 2, bars);
    rect(c, x + 2, y + 2, w - 4, 1, rgba(lt(frame, 0.32), 0.6));
    rect(c, x, y, w, 2, mix(frame, P.woodLight, 0.32));
    rect(c, x, y + h - 3, w, 3, P.woodDeep);
  }
  rect(c, x - 1, y, 1, h, P.woodDeep);
  rect(c, x + w, y, 1, h, P.woodDeep);
}

/* 圆窗/月洞窗：窗框 + 室内暖光或室外景 */
function roundWindow(c, cx, cy, r, P, opts = {}) {
  const { lit = true, glowAmt = 1, frame = P.woodDark, content = null, ringW = 4, cross = true } = opts;
  if (lit) glow(c, cx, cy, r * 2.1, P.warm, 0.3 * glowAmt, 2.0);
  pxCircle(c, cx, cy, r + ringW, frame, 1);
  pxCircle(c, cx, cy, r + ringW - 1, mix(frame, P.woodLight, 0.3), 1);
  pxCircle(c, cx, cy, r, lit ? P.lit : mix(P.ink, '#0d1826', 0.5), 1);
  c.save();
  // 圆形裁切
  c.beginPath(); c.arc(cx, cy, r - 1, 0, Math.PI * 2); c.clip();
  if (content) content(c);
  else if (lit) {
    for (let yy = cy - r; yy < cy + r; yy += 2) {
      const f = (yy - (cy - r)) / (2 * r);
      for (let xx = cx - r; xx < cx + r; xx += 2) {
        if (bayer(xx, yy) < f * 0.7) rect(c, xx, yy, 2, 2, P.litMid);
      }
    }
  } else {
    c.globalAlpha = 0.45;
    rect(c, cx - r, cy - r * 0.3, r * 2, 2, P.skyGlow);
    c.globalAlpha = 1;
  }
  c.restore();
  // 窗棂十字 + 圆环高光
  const bars = P.woodDeep;
  if (cross) {
    rect(c, cx - 1, cy - r, 2, r * 2, bars);
    rect(c, cx - r, cy - 1, r * 2, 2, bars);
  }
  c.save();
  c.globalAlpha = 0.55;
  c.strokeStyle = lt(frame, 0.45);
  c.lineWidth = 1;
  c.beginPath(); c.arc(cx, cy, r + ringW - 0.5, Math.PI * 1.05, Math.PI * 1.65); c.stroke();
  c.restore();
}

/* 纸灯笼：灯身 + 竹骨 + 灯芯 + 流苏 + 光晕 */
function lantern(c, x, y, w, h, P, opts = {}) {
  const {
    lit = true, glowAmt = 1, string = 10, color = P.lantern, hi = P.lanternHi,
    dark = P.lanternDark, tassel = true, sway = 0,
  } = opts;
  const cx = x + sway;
  if (string > 0) {
    rect(c, cx, y - string, 1, string, P.woodDeep);
    rect(c, cx, y - string, 1, 1, P.gold);
  }
  if (lit) {
    glow(c, cx, y + h / 2, 26 + w * 5 + h * 2.2, P.warm, 0.38 * glowAmt, 2.0);
    glow(c, cx, y + h / 2, 14 + w * 2.5, color, 0.32 * glowAmt, 1.8);
  }
  // 上木盖
  rect(c, cx - w / 2 - 1, y - 2, w + 2, 3, P.woodDeep);
  rect(c, cx - w / 2, y - 2, w, 1, P.gold);
  // 灯身
  for (let r = 0; r < h; r++) {
    const t = (r + 0.5) / h;
    const hw = (w / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.94 + 0.03))), 0.5);
    const xx = Math.round(cx - hw), ww = Math.max(2, Math.round(hw * 2));
    if (lit) {
      const base = t < 0.35 ? mix(color, hi, 0.25) : color;
      rect(c, xx, y + r, ww, 1, base);
      const core = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.08) / 0.84)));
      const cw = Math.round(hw * 1.12 * core);
      if (cw > 0) {
        rect(c, cx - cw, y + r, cw * 2, 1, t < 0.55 ? hi : mix(hi, color, 0.35));
        if (cw > 2 && t > 0.2 && t < 0.72) rect(c, cx - Math.round(cw * 0.42), y + r, Math.max(1, cw), 1, '#fff6d8');
      }
    } else {
      rect(c, xx, y + r, ww, 1, mix(color, P.ink, 0.45));
      const hw2 = Math.round(hw * 0.5 * Math.sin(Math.PI * t));
      if (hw2 > 0) rect(c, cx - hw2, y + r, hw2 * 2, 1, mix(color, P.wall, 0.22));
    }
  }
  // 竹骨
  c.save();
  c.globalAlpha = 0.32;
  rect(c, cx - Math.round(w * 0.24), y + 2, 1, h - 4, dark);
  rect(c, cx + Math.round(w * 0.24), y + 2, 1, h - 4, dark);
  c.restore();
  // 下盖
  rect(c, cx - w / 2, y + h, w, 2, P.woodDeep);
  rect(c, cx - w / 2 + 1, y + h, w - 2, 1, P.gold);
  if (tassel) {
    rect(c, cx - 1, y + h + 2, 2, 3, dark);
    rect(c, cx - 1, y + h + 5, 1, 5, lit ? P.gold : dark);
    rect(c, cx + 1, y + h + 5, 1, 6, lit ? mix(P.gold, dark, 0.35) : dark);
    if (lit) rect(c, cx - 2, y + h + 10, 3, 2, P.cloth);
  }
}

/* 木柱 */
function pillar(c, x, y0, y1, w, P, opts = {}) {
  const base = opts.color || P.wood;
  rect(c, x, y0, w, y1 - y0, base);
  rect(c, x, y0, 1, y1 - y0, P.woodDeep);
  rect(c, x + 1, y0, 1, y1 - y0, dk(base, 0.8));
  rect(c, x + w - 2, y0, 2, y1 - y0, P.woodDark);
  rect(c, x + Math.round(w * 0.3), y0, 1, y1 - y0, mix(base, P.woodLight, 0.7));
  if (opts.base !== false) {
    rect(c, x - 2, y1 - 7, w + 4, 7, P.stoneDark);
    rect(c, x - 2, y1 - 7, w + 4, 2, P.stone);
    rect(c, x - 2, y1 - 2, w + 4, 2, P.stoneDeep);
  }
}

/* 横梁 */
function beam(c, x0, x1, y, h, P, opts = {}) {
  const col = opts.color || P.woodDark;
  rect(c, x0, y, x1 - x0, h, col);
  rect(c, x0, y, x1 - x0, 2, mix(col, P.woodLight, 0.45));
  rect(c, x0, y + h - 2, x1 - x0, 2, P.woodDeep);
  // 木纹
  const r = rng(opts.seed || 5);
  for (let i = 0; i < (x1 - x0) / 14; i++) {
    const xx = x0 + r() * (x1 - x0 - 10);
    rect(c, xx, y + 3 + Math.floor(r() * Math.max(1, h - 5)), 5 + r() * 7, 1, rgba(P.woodDeep, 0.6));
  }
  if (opts.carve) {
    for (let xx = x0 + 8; xx < x1 - 8; xx += 16) {
      rect(c, xx, y + Math.round(h / 2) - 1, 6, 2, opts.carve);
      rect(c, xx + 2, y + Math.round(h / 2) - 2, 2, 4, opts.carve);
    }
  }
}

/* 竖挂布幌/旗幡 */
function hangingBanner(c, x, y, w, h, P, opts = {}) {
  const { color = P.cloth, wind = 0, trim = P.gold, pole = true, emblem = false, seed = 1 } = opts;
  if (pole) {
    rect(c, x - 4, y - 12, 2, h + 22, P.woodDeep);
    rect(c, x - 4, y - 12, 1, h + 22, P.woodDark);
    px(c, x - 5, y - 15, P.gold, 3);
  }
  for (let r = 0; r < h; r += 2) {
    const t = r / h;
    const off = wind ? Math.round(Math.sin(t * 3.1 + seed * 0.6) * 2.2 * t + wind * t * 2.2) : 0;
    const ww = w - (t > 0.8 ? Math.round((t - 0.8) / 0.2 * w * 0.55) : 0);
    const base = r % 8 < 5 ? color : mix(color, '#2a1a1a', 0.18);
    rect(c, x + off, y + r, ww, 2, base);
    rect(c, x + off, y + r, 1, 2, dk(color, 0.72));
    rect(c, x + off + ww - 1, y + r, 1, 2, dk(color, 0.68));
    if (r < 4) rect(c, x + off, y + r, ww, 1, trim);
  }
  if (emblem) {
    const ex = x + Math.round(w / 2), ey = y + Math.round(h * 0.32);
    pxCircle(c, ex, ey, Math.min(5, w * 0.3), trim, 1);
    pxCircle(c, ex, ey, Math.min(3, w * 0.18), dk(color, 0.7), 1);
  }
}

/* 横飘长旗：旗杆 + 旗面（风起时拉长上扬） */
function streamFlag(c, x, yTop, yBase, len, hgt, P, opts = {}) {
  const { color = P.cloth, dark = P.clothDark, trim = P.gold, wind = 0, seed = 1, emblem = false, poleCol = P.woodDeep } = opts;
  // 旗杆
  rect(c, x, yTop, 3, yBase - yTop, poleCol);
  rect(c, x, yTop, 1, yBase - yTop, mix(poleCol, P.woodLight, 0.35));
  rect(c, x - 1, yBase - 3, 5, 3, P.stoneDark);
  pxCircle(c, x + 1, yTop - 3, 2, P.gold, 1);
  px(c, x + 1, yTop - 7, P.gold, 1);
  // 旗面
  const L = wind ? Math.round(len * 1.28) : Math.round(len * 0.82);
  const amp = wind ? 7 : 2.5;
  const droop = wind ? hgt * 0.2 : hgt * 0.75;
  const wavePh = seed * 1.3;
  for (let r = 0; r < L; r += 2) {
    const t = r / L;
    const yOff = Math.round(Math.sin(t * Math.PI * 2.3 + wavePh) * amp * t + droop * t * t);
    const hh = Math.round(hgt * (1 - t * (wind ? 0.42 : 0.25)));
    const yy = yTop + 6 + yOff;
    const xx = x + 3 + r;
    const base = (r % 8 < 5) ? color : dark;
    rect(c, xx, yy, 2, hh, base);
    // 上下金边
    rect(c, xx, yy, 2, 2, trim);
    rect(c, xx, yy + hh - 2, 2, 2, dark);
    // 波浪明暗
    if (t > 0.25 && t < 0.75) rect(c, xx, yy + 4, 2, Math.max(2, hh - 10), mix(color, '#ffd9a0', 0.22));
  }
  if (emblem) {
    const ex = x + 3 + Math.round(L * 0.34), ey = yTop + 6 + Math.round(hgt * 0.42) + Math.round(Math.sin(0.34 * Math.PI * 2.3 + wavePh) * amp * 0.34);
    pxCircle(c, ex, ey, 5, trim, 1);
    pxCircle(c, ex, ey, 3, dark, 1);
    px(c, ex - 1, ey - 2, trim, 1);
  }
}

/* 石灯笼 */
function stoneLantern(c, x, baseY, s, P, opts = {}) {
  const { lit = false, glowAmt = 1, snow = false } = opts;
  const stone = opts.stone || P.stone, dark = opts.stoneDark || P.stoneDark, deep = opts.stoneDeep || P.stoneDeep;
  rect(c, x - 9 * s, baseY - 5 * s, 18 * s, 5 * s, dark);
  rect(c, x - 10 * s, baseY - 2 * s, 20 * s, 2 * s, deep);
  rect(c, x - 8 * s, baseY - 6 * s, 16 * s, 2 * s, stone);
  rect(c, x - 3 * s, baseY - 22 * s, 6 * s, 17 * s, stone);
  rect(c, x + 1 * s, baseY - 22 * s, 2 * s, 17 * s, dark);
  rect(c, x - 3 * s, baseY - 22 * s, 1 * s, 17 * s, lt(stone, 0.3));
  const bx = x - 7 * s, by = baseY - 37 * s, bw = 14 * s, bh = 15 * s;
  rect(c, bx, by, bw, bh, stone);
  rect(c, bx + bw - 3 * s, by, 3 * s, bh, dark);
  if (lit) glow(c, x, by + bh / 2, 50 * s, P.warm, 0.5 * glowAmt, 2.0);
  rect(c, bx + 3 * s, by + 3 * s, 8 * s, 9 * s, lit ? P.lit : mix(P.ink, '#0b1420', 0.4));
  if (lit) {
    rect(c, bx + 4 * s, by + 4 * s, 6 * s, 4 * s, P.litMid);
    rect(c, bx + 5 * s, by + 6 * s, 4 * s, 5 * s, '#fff0c0');
  }
  rect(c, x - 1 * s, by + 3 * s, 2 * s, 9 * s, P.woodDeep);
  rect(c, bx + 3 * s, by + 7 * s, 8 * s, 1 * s, P.woodDeep);
  fillPoly(c, [[x - 11 * s, by - 1 * s], [x - 7 * s, by - 6 * s], [x - 2 * s, by - 9 * s], [x + 2 * s, by - 9 * s], [x + 7 * s, by - 6 * s], [x + 11 * s, by - 1 * s]], dark);
  fillPoly(c, [[x - 9 * s, by - 2 * s], [x - 6 * s, by - 5 * s], [x - 2 * s, by - 8 * s], [x + 1 * s, by - 8 * s], [x + 5 * s, by - 5 * s], [x + 8 * s, by - 2 * s]], stone);
  rect(c, x - 2 * s, by - 12 * s, 4 * s, 3 * s, dark);
  px(c, x - 1 * s, by - 14 * s, lit ? P.gold : stone, 2 * s);
  if (snow) {
    rect(c, x - 10 * s, by - 3 * s, 20 * s, 3 * s, P.snow);
    rect(c, x - 7 * s, by - 8 * s, 14 * s, 4 * s, P.snow);
    rect(c, x - 4 * s, by - 11 * s, 8 * s, 3 * s, P.snow);
    rect(c, x - 8 * s, baseY - 8 * s, 16 * s, 2 * s, P.snow);
    rect(c, x - 10 * s, baseY - 5 * s, 20 * s, 2 * s, P.snow);
  } else {
    c.save(); c.globalAlpha = 0.45;
    rect(c, x - 7 * s, baseY - 8 * s, 5 * s, 2 * s, P.foliage);
    rect(c, bx + 1 * s, by + 1 * s, 4 * s, 2 * s, P.foliage);
    c.restore();
  }
}

/* 火盆：夜里/黄昏的暖光点 */
function brazier(c, x, baseY, P, opts = {}) {
  const { lit = true, glowAmt = 1, s = 1 } = opts;
  const w = 16 * s, h = 9 * s;
  // 三脚架
  rect(c, x - 9 * s, baseY - 12 * s, 2 * s, 12 * s, P.woodDeep);
  rect(c, x + 7 * s, baseY - 12 * s, 2 * s, 12 * s, P.woodDeep);
  rect(c, x - 1 * s, baseY - 10 * s, 2 * s, 10 * s, P.woodDeep);
  // 盆
  fillPoly(c, [[x - w / 2 - 2 * s, baseY - 18 * s], [x + w / 2 + 2 * s, baseY - 18 * s], [x + w / 2 - 1 * s, baseY - 10 * s], [x - w / 2 + 1 * s, baseY - 10 * s]], dk(P.stoneDeep, 0.9));
  rect(c, x - w / 2 - 2 * s, baseY - 19 * s, w + 4 * s, 2 * s, P.stoneDark);
  if (lit) {
    glow(c, x, baseY - 26 * s, 56 * s, P.warm, 0.5 * glowAmt, 2.0);
    glow(c, x, baseY - 24 * s, 24 * s, P.fire, 0.5 * glowAmt, 1.6);
    // 火焰像素
    const r = rng(97);
    for (let i = 0; i < 9; i++) {
      const fx = x - 6 * s + i * 1.5 * s;
      const fh = 5 * s + Math.round(r() * 8 * s) * (i % 2 ? 0.7 : 1);
      rect(c, fx, baseY - 19 * s - fh, Math.max(1, Math.round(2 * s)), fh, i % 3 === 0 ? '#ffe9a8' : (i % 3 === 1 ? P.fire : '#ffb45a'));
      rect(c, fx + 1, baseY - 19 * s - Math.round(fh * 0.6), 1, Math.round(fh * 0.6), '#fff6d8');
    }
    // 火星
    for (let i = 0; i < 6; i++) {
      px(c, x - 8 * s + r() * 16 * s, baseY - 34 * s - r() * 16 * s, '#ffd98a', 1);
    }
  } else {
    rect(c, x - 6 * s, baseY - 20 * s, 12 * s, 2 * s, P.woodDeep);
  }
}

/* 市井小人剪影：约 16px 高 */
function tinyPerson(c, x, y, P, opts = {}) {
  const {
    coat = P.inkSoft, accent = P.cloth, hat = true, umbrella = false,
    h = 16, flip = false, umbrellaCol = P.clothDark, hair = P.ink, bundle = false,
  } = opts;
  const top = y - h;
  const dir = flip ? -1 : 1;
  // 腿
  rect(c, x - 3, y - 4, 2, 4, dk(coat, 0.7));
  rect(c, x + 1, y - 4, 2, 4, dk(coat, 0.7));
  rect(c, x - 4, y - 1, 3, 1, P.woodDeep);
  rect(c, x + 1, y - 1, 3, 1, P.woodDeep);
  // 袍身
  fillPoly(c, [[x - 4, top + 5], [x + 4, top + 5], [x + 6, y - 3], [x - 6, y - 3]], coat);
  rect(c, x - 4, top + 5, 8, 2, lt(coat, 0.22));
  rect(c, x - 1, top + 6, 2, h - 9, accent);
  rect(c, x + (dir > 0 ? 2 : -4), top + 7, 2, 5, dk(coat, 0.82));
  // 头
  pxCircle(c, x, top + 2, 3, '#d9b48c', 1);
  rect(c, x - 3, top - 1, 6, 2, hair);
  rect(c, x - 4, top, 8, 2, hair);
  if (hat) {
    rect(c, x - 6, top - 2, 12, 2, P.inkSoft);
    rect(c, x - 3, top - 3, 6, 1, P.inkSoft);
    rect(c, x - 9, top - 1, 18, 1, P.inkSoft);
  }
  if (bundle) rect(c, x + (dir > 0 ? 5 : -8), top + 5, 4, 5, P.gold);
  if (umbrella) {
    const ux = x + (dir > 0 ? 4 : -4);
    rect(c, ux, top - 16, 1, 20, P.woodDeep);
    fillPoly(c, [[ux - 13, top - 13], [ux - 8, top - 18], [ux, top - 20], [ux + 8, top - 18], [ux + 13, top - 13]], umbrellaCol);
    rect(c, ux - 13, top - 13, 26, 2, dk(umbrellaCol, 0.75));
    fillPoly(c, [[ux - 10, top - 15], [ux - 5, top - 18], [ux, top - 19], [ux + 5, top - 18], [ux + 10, top - 15]], mix(umbrellaCol, P.gold, 0.25));
    px(c, ux, top - 22, P.gold, 2);
  }
}
/* ==========================================================================
 * 室内道具：木地板 / 茶器 / 罐 / 瓶 / 烛 / 熏炉 / 挂画 / 梅枝
 * ========================================================================== */

/* 木地板：横向板缝 + 错缝 + 木纹 */
function woodFloor(c, x0, x1, y0, y1, P, opts = {}) {
  const base = opts.base || mix(P.woodDark, P.wood, 0.45);
  const dark = opts.dark || mix(P.woodDark, '#1a1418', 0.38);
  const light = opts.light || mix(base, P.woodLight, 0.52);
  rect(c, x0, y0, x1 - x0, y1 - y0, base);
  const rows = opts.rows || 4;
  const r = rng(opts.seed || 9);
  for (let i = 0; i <= rows; i++) {
    const yy = Math.round(y0 + (y1 - y0) * i / rows);
    rect(c, x0, yy, x1 - x0, 1, dark);
    if (i < rows) rect(c, x0, yy + 1, x1 - x0, 1, rgba(light, 0.4));
  }
  for (let i = 0; i < rows; i++) {
    const ya = Math.round(y0 + (y1 - y0) * i / rows) + 2;
    const yb = Math.round(y0 + (y1 - y0) * (i + 1) / rows);
    for (let xx = x0 + 16 + r() * 44; xx < x1 - 4; xx += 34 + r() * 36) {
      rect(c, xx, ya, 1, yb - ya, dark);
      rect(c, xx + 1, ya, 1, Math.max(0, yb - ya - 2), rgba(light, 0.3));
    }
  }
  for (let i = 0; i < (x1 - x0) / 14; i++) {
    const xx = x0 + r() * (x1 - x0 - 24), yy = y0 + 3 + r() * Math.max(1, y1 - y0 - 6);
    rect(c, xx, yy, 8 + r() * 22, 1, rgba(light, 0.26));
    rect(c, xx + 6, yy + 2, 5 + r() * 12, 1, rgba(dark, 0.32));
  }
  if (opts.topShade) { c.save(); c.globalAlpha = 0.32; rect(c, x0, y0, x1 - x0, 7, dark); c.restore(); }
}

/* 陶罐/茶罐 */
function jar(c, x, baseY, w, h, col, accent, P, opts = {}) {
  const hi = opts.hi || lt(col, 0.42);
  const dark = opts.dark || dk(col, 0.58);
  const r = rng(opts.seed || 1);
  for (let rY = 0; rY < h; rY++) {
    const t = (rY + 0.5) / h;
    const hw = (w / 2) * (0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.06)));
    const yy = baseY - h + rY;
    rect(c, x - hw, yy, hw * 2, 1, col);
    rect(c, x - hw, yy, Math.max(1, hw * 0.42), 1, hi);
    rect(c, x + hw - Math.max(1, hw * 0.3), yy, Math.max(1, hw * 0.3), 1, dark);
  }
  // 瓶口
  rect(c, x - w * 0.24, baseY - h - 2, w * 0.48, 2, dark);
  rect(c, x - w * 0.26, baseY - h - 3, w * 0.52, 1, accent);
  // 腰线
  if (accent) {
    rect(c, x - w * 0.46, baseY - h * 0.52, w * 0.92, 2, accent);
    rect(c, x - w * 0.3, baseY - h * 0.36, w * 0.6, 1, accent);
  }
  rect(c, x - w * 0.42, baseY - 1, w * 0.84, 1, dark);
}

/* 茶壶 */
function teapot(c, x, baseY, s, col, hi, P, accent) {
  const w = 14 * s, h = 10 * s;
  // 壶嘴
  fillPoly(c, [[x + w * 0.32, baseY - h * 0.72], [x + w * 0.72, baseY - h * 1.15], [x + w * 0.86, baseY - h * 1.08], [x + w * 0.48, baseY - h * 0.42]], col);
  rect(c, x + w * 0.66, baseY - h * 1.14, 2 * s, 2 * s, col);
  // 壶把
  pxEllipse(c, x - w * 0.56, baseY - h * 0.56, 3.4 * s, 4.6 * s, col, 1);
  pxEllipse(c, x - w * 0.56, baseY - h * 0.56, 1.9 * s, 2.8 * s, accent || dk(col, 0.6), 1);
  // 壶身
  pxEllipse(c, x, baseY - h * 0.52, w * 0.56, h * 0.5, col, 1);
  pxEllipse(c, x - w * 0.16, baseY - h * 0.6, w * 0.3, h * 0.3, hi, 1);
  pxEllipse(c, x + w * 0.2, baseY - h * 0.32, w * 0.32, h * 0.26, dk(col, 0.62), 1);
  // 壶盖与钮
  rect(c, x - w * 0.28, baseY - h * 1.02, w * 0.56, 2 * s, dk(col, 0.72));
  rect(c, x - w * 0.2, baseY - h * 1.02, w * 0.4, 1 * s, hi);
  pxCircle(c, x, baseY - h * 1.12, 2 * s, accent || col, 1);
  // 壶底
  rect(c, x - w * 0.34, baseY, w * 0.68, 1, dk(col, 0.55));
  // 高光点
  px(c, x - w * 0.26, baseY - h * 0.76, lt(hi, 0.5), 2);
}

/* 茶杯 */
function cup(c, x, baseY, s, col, hi, P) {
  const w = 6 * s, h = 4 * s;
  rect(c, x - w / 2, baseY - h, w, h, col);
  rect(c, x - w / 2, baseY - h, w, 1, hi);
  rect(c, x - w / 2 - 1 * s, baseY - h - 1 * s, w + 2 * s, 1, col);
  rect(c, x - w / 2, baseY - 1 * s, w, 1 * s, dk(col, 0.62));
  px(c, x - w * 0.26, baseY - h * 0.62, lt(hi, 0.45), 1);
  // 茶汤/热气
  if (s >= 1) {
    const t = P ? P.warm : '#f0d8a0';
    c.save(); c.globalAlpha = 0.4;
    px(c, x + 1, baseY - h - 4, t, 1); px(c, x - 2, baseY - h - 7, t, 1);
    c.restore();
  }
}

/* 花瓶（可插梅枝） */
function vase(c, x, baseY, w, h, col, hi, accent) {
  // 瓶身
  for (let rY = 0; rY < h; rY++) {
    const t = (rY + 0.5) / h;
    const hw = (w / 2) * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)));
    rect(c, x - hw, baseY - h + rY, hw * 2, 1, col);
    rect(c, x - hw, baseY - h + rY, Math.max(1, hw * 0.4), 1, hi);
    rect(c, x + hw - Math.max(1, hw * 0.3), baseY - h + rY, Math.max(1, hw * 0.3), 1, dk(col, 0.6));
  }
  rect(c, x - w * 0.2, baseY - h - 3, w * 0.4, 3, dk(col, 0.8));
  rect(c, x - w * 0.24, baseY - h - 4, w * 0.48, 2, accent || col);
  if (accent) rect(c, x - w * 0.36, baseY - h * 0.5, w * 0.72, 2, accent);
}

/* 梅枝：从瓶口斜出，点缀朱砂花 */
function plumBranch(c, x, y, len, dir, P, opts = {}) {
  const { seed = 3, blossom = true, col = null, flower = null } = opts;
  const r = rng(seed);
  const bark = col || mix(P.woodDark, '#241c1c', 0.4);
  const fl = flower || mix(P.cloth, '#e8b0a0', 0.25);
  let px0 = x, py0 = y;
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const nx = px0 + dir * (4 + r() * 5), ny = py0 - (5 + r() * 5);
    line(c, px0, py0, nx, ny, bark, 2);
    px0 = nx; py0 = ny;
    if (i > 0) {
      const bx = px0 + dir * (3 + r() * 7), by = py0 - (2 + r() * 5);
      line(c, px0, py0, bx, by, bark, 1);
      if (blossom) {
        px(c, bx, by, fl, 2);
        px(c, bx - 1, by + 1, fl, 1);
        px(c, bx + 2, by + 1, fl, 1);
        px(c, bx + 1, by - 1, lt(fl, 0.5), 1);
        if (r() < 0.5) px(c, bx + dir * 4, by + 2, fl, 1);
      }
    }
    if (blossom && r() < 0.8) {
      px(c, px0, py0, fl, 2);
      px(c, px0 - 1, py0 - 1, lt(fl, 0.55), 1);
    }
  }
}

/* 立轴挂画：纸本墨竹/远山 */
function hangingScroll(c, x, y, w, h, P, opts = {}) {
  const { ink = P.inkSoft, paper = null, motif = 'bamboo', seed = 4 } = opts;
  const r = rng(seed);
  const pp = paper || mix(P.wall, '#fff4dc', 0.35);
  // 挂绳与轴头
  rect(c, x + w * 0.25, y - 9, 1, 9, P.woodDeep);
  rect(c, x + w * 0.75, y - 9, 1, 10, P.woodDeep);
  // 上下绫边
  rect(c, x - 2, y - 1, w + 4, 6, mix(P.woodDark, P.gold, 0.25));
  rect(c, x - 2, y + h - 5, w + 4, 6, mix(P.woodDark, P.gold, 0.25));
  // 画心
  rect(c, x, y + 5, w, h - 10, pp);
  rect(c, x, y + 5, 1, h - 10, mix(pp, P.stoneDark, 0.45));
  rect(c, x + w - 1, y + 5, 1, h - 10, mix(pp, P.stoneDark, 0.45));
  c.save();
  c.beginPath(); c.rect(x + 1, y + 6, w - 2, h - 12); c.clip();
  if (motif === 'bamboo') {
    // 墨竹
    line(c, x + w * 0.42, y + h - 8, x + w * 0.36, y + 12, mix(ink, P.foliage, 0.35), 2);
    line(c, x + w * 0.6, y + h - 8, x + w * 0.68, y + 16, mix(ink, P.foliage, 0.3), 1);
    for (let i = 0; i < 8; i++) {
      const lx = x + w * (0.3 + r() * 0.5), ly = y + 12 + r() * (h - 26);
      const a = (r() < 0.5 ? 0.4 : 2.6) + (r() - 0.5) * 0.5;
      for (let k = 0; k < 6 + r() * 3; k++) px(c, lx + Math.cos(a) * k, ly + Math.sin(a) * k, mix(ink, P.foliage, 0.45), 1);
    }
    // 朱砂印
    rect(c, x + w - 9, y + h - 15, 4, 4, P.cloth);
  } else if (motif === 'mountain') {
    fillPoly(c, [[x + 2, y + h - 12], [x + w * 0.3, y + h * 0.42], [x + w * 0.48, y + h * 0.6], [x + w * 0.68, y + h * 0.34], [x + w - 2, y + h - 12]], mix(ink, pp, 0.45));
    fillPoly(c, [[x + 2, y + h - 10], [x + w * 0.36, y + h * 0.66], [x + w * 0.56, y + h * 0.76], [x + w * 0.74, y + h * 0.56], [x + w - 2, y + h - 10]], mix(ink, pp, 0.25));
    rect(c, x + w - 9, y + h - 15, 4, 4, P.cloth);
  } else if (motif === 'blossom') {
    line(c, x + 3, y + h * 0.62, x + w - 4, y + h * 0.4, ink, 2);
    line(c, x + w * 0.45, y + h * 0.52, x + w * 0.62, y + 10, ink, 1);
    for (let i = 0; i < 10; i++) {
      px(c, x + 5 + r() * (w - 10), y + 10 + r() * (h - 24), P.cloth, 2);
    }
    rect(c, x + w - 9, y + h - 15, 4, 4, P.cloth);
  }
  c.restore();
  // 轴杆与轴头
  rect(c, x - 4, y + h + 1, w + 8, 3, P.woodDark);
  rect(c, x - 5, y + h, 3, 5, P.gold);
  rect(c, x + w + 2, y + h, 3, 5, P.gold);
  rect(c, x - 4, y + h + 1, w + 8, 1, mix(P.woodDark, P.woodLight, 0.45));
}

/* 烛台（带烛火） */
function candle(c, x, baseY, h, P, opts = {}) {
  const { lit = true, s = 1, glowAmt = 1 } = opts;
  const gold = P.gold;
  // 底座
  fillPoly(c, [[x - 7 * s, baseY], [x + 7 * s, baseY], [x + 4 * s, baseY - 4 * s], [x - 4 * s, baseY - 4 * s]], dk(gold, 0.68));
  rect(c, x - 5 * s, baseY - 5 * s, 10 * s, 2 * s, gold);
  rect(c, x - 1 * s, baseY - h * s, 2 * s, h * s - 4 * s, gold);
  rect(c, x - 1 * s, baseY - h * s, 1 * s, h * s - 4 * s, lt(gold, 0.4));
  rect(c, x - 4 * s, baseY - h * s, 8 * s, 2 * s, gold);
  // 蜡烛
  rect(c, x - 2 * s, baseY - h * s - 9 * s, 4 * s, 10 * s, mix(P.wall, '#fff4dc', 0.5));
  rect(c, x + 1 * s, baseY - h * s - 9 * s, 2 * s, 10 * s, mix(P.wall, P.stoneDark, 0.35));
  if (lit) {
    glow(c, x, baseY - h * s - 15 * s, 42 * s, P.warm, 0.46 * glowAmt, 2.0);
    glow(c, x, baseY - h * s - 13 * s, 16 * s, P.fire, 0.5 * glowAmt, 1.6);
    rect(c, x - 1 * s, baseY - h * s - 15 * s, 2 * s, 4 * s, '#ffe9a8');
    rect(c, x - 1 * s, baseY - h * s - 17 * s, 1 * s, 3 * s, '#ffd070');
    rect(c, x, baseY - h * s - 18 * s, 1 * s, 2 * s, '#ff9a4a');
    px(c, x - 2 * s, baseY - h * s - 13 * s, '#fff6d8', 1);
  }
}

/* 铜熏炉 + 香烟 */
function incenseBurner(c, x, baseY, s, P, opts = {}) {
  const { lit = true, smoke = true, glowAmt = 1, seed = 2 } = opts;
  const bronze = mix(P.woodDark, P.gold, 0.42);
  const hi = mix(bronze, P.gold, 0.65);
  // 三足
  rect(c, x - 6 * s, baseY - 4 * s, 2 * s, 4 * s, dk(bronze, 0.6));
  rect(c, x + 4 * s, baseY - 4 * s, 2 * s, 4 * s, dk(bronze, 0.6));
  rect(c, x - 1 * s, baseY - 3 * s, 2 * s, 3 * s, dk(bronze, 0.65));
  // 炉身
  pxEllipse(c, x, baseY - 9 * s, 9 * s, 6 * s, bronze, 1);
  pxEllipse(c, x - 2 * s, baseY - 11 * s, 5 * s, 3 * s, hi, 1);
  rect(c, x - 10 * s, baseY - 15 * s, 20 * s, 2 * s, dk(bronze, 0.7));
  rect(c, x - 9 * s, baseY - 16 * s, 18 * s, 1 * s, hi);
  // 双耳
  rect(c, x - 11 * s, baseY - 14 * s, 2 * s, 4 * s, dk(bronze, 0.7));
  rect(c, x + 9 * s, baseY - 14 * s, 2 * s, 4 * s, dk(bronze, 0.7));
  // 炉盖
  fillPoly(c, [[x - 7 * s, baseY - 16 * s], [x - 4 * s, baseY - 21 * s], [x + 4 * s, baseY - 21 * s], [x + 7 * s, baseY - 16 * s]], mix(bronze, P.gold, 0.3));
  pxCircle(c, x, baseY - 23 * s, 2 * s, hi, 1);
  if (lit) glow(c, x, baseY - 16 * s, 26 * s, P.warm, 0.22 * glowAmt, 2.0);
  if (smoke) {
    const r = rng(seed);
    let sx = x + 1, sy = baseY - 27 * s;
    c.save();
    for (let i = 0; i < 16; i++) {
      const xx = sx + Math.sin(i * 0.6 + 1) * 4 + (r() - 0.5) * 2;
      c.globalAlpha = 0.34 * (1 - i / 18);
      px(c, xx, sy - i * 3, mix(P.wall, '#fff6e4', 0.6), 2);
      if (i % 3 === 0) px(c, xx + Math.cos(i * 0.5) * 3, sy - i * 3 + 1, mix(P.wall, '#fff6e4', 0.6), 2);
    }
    c.restore();
  }
}

/* 花纹地毯 */
function patternRug(c, x, y, w, h, P, opts = {}) {
  const base = opts.base || mix(P.cloth, P.woodDark, 0.45);
  const trim = opts.trim || mix(P.gold, P.cloth, 0.28);
  const dark = opts.dark || mix(P.clothDark, P.ink, 0.35);
  rect(c, x, y, w, h, base);
  rect(c, x, y, w, 2, trim); rect(c, x, y + h - 2, w, 2, trim);
  rect(c, x, y, 2, h, trim); rect(c, x + w - 2, y, 2, h, trim);
  rect(c, x + 4, y + 4, w - 8, 1, dark); rect(c, x + 4, y + h - 5, w - 8, 1, dark);
  for (let xx = x + 16; xx < x + w - 10; xx += 20) {
    const cy = y + Math.round(h / 2);
    fillPoly(c, [[xx, cy - 6], [xx + 6, cy], [xx, cy + 6], [xx - 6, cy]], dark);
    fillPoly(c, [[xx, cy - 3], [xx + 3, cy], [xx, cy + 3], [xx - 3, cy]], trim);
    rect(c, xx - 1, cy - 1, 2, 2, base);
    rect(c, xx + 10, cy - 4, 2, 8, dark);
  }
  if (opts.fringe !== false) {
    for (let xx = x + 2; xx < x + w; xx += 6) { rect(c, xx, y + h, 1, 3, trim); }
    rect(c, x, y + h, w, 1, dark);
  }
}
/* ==========================================================================
 * 自然物：阔叶树 / 枯树 / 松枝 / 竹 / 石 / 草 / 芦苇
 * ========================================================================== */

/* 阔叶树：老槐 / 枫树 */
function leafTree(c, x, baseY, h, P, opts = {}) {
  const {
    seed = 3, trunkW = 11, lean = 0, rx = 44, ry = 26, cyFrac = 0.72,
    colors = null, snow = false, wind = 0, leafDots = 34,
  } = opts;
  const cols = colors || { dark: P.foliageDark, mid: P.foliage, light: P.foliageLight };
  const r = rng(seed);
  const topX = x + lean + (wind ? -5 : 0);
  const topY = baseY - h + ry * 0.35;
  // 主干
  fillPoly(c, [
    [x - trunkW * 0.95, baseY], [x - trunkW * 0.52, baseY - h * 0.16], [topX - trunkW * 0.3, topY + 6],
    [topX + trunkW * 0.3, topY + 6], [x + trunkW * 0.58, baseY - h * 0.16], [x + trunkW * 0.95, baseY],
  ], P.woodDark);
  fillPoly(c, [
    [x - trunkW * 0.72, baseY], [x - trunkW * 0.36, baseY - h * 0.16], [topX - trunkW * 0.16, topY + 8],
    [topX + 1, topY + 8], [x - trunkW * 0.04, baseY - h * 0.14], [x - trunkW * 0.28, baseY],
  ], mix(P.woodDark, P.woodLight, 0.55));
  // 树根
  fillPoly(c, [[x - trunkW * 1.5, baseY], [x - trunkW * 0.9, baseY - 8], [x + trunkW * 0.9, baseY - 8], [x + trunkW * 1.5, baseY]], P.woodDark);
  // 树皮纹
  for (let i = 0; i < 7; i++) {
    const yy = baseY - 10 - r() * h * 0.45;
    rect(c, x - trunkW * 0.45 + r() * trunkW * 0.6, yy, 2 + r() * 4, 1, rgba(P.woodDeep, 0.7));
  }
  const cx = topX, cy = baseY - h * cyFrac;
  // 枝
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * 0.95 + (i / 4) * Math.PI * 0.9 + (r() - 0.5) * 0.22;
    const ex = cx + Math.cos(a) * rx * (0.65 + r() * 0.35);
    const ey = cy + Math.sin(a) * ry * (0.5 + r() * 0.5) + 4;
    line(c, topX, topY + 12 + i * 4, ex, ey, P.woodDark, 3);
    line(c, topX, topY + 12 + i * 4, ex, ey, mix(P.woodDark, P.woodLight, 0.35), 1);
  }
  // 树冠（暗→中→亮）
  const blobs = [];
  for (let i = 0; i < 20; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    blobs.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 7 + r() * 9, 5 + r() * 7]);
  }
  for (const [bx, by, brx, bry] of blobs) pxEllipse(c, bx + 2, by + 3, brx, bry, cols.dark);
  for (const [bx, by, brx, bry] of blobs) pxEllipse(c, bx, by, brx * 0.92, bry * 0.9, cols.mid);
  for (let i = 0; i < 13; i++) {
    const [bx, by, brx, bry] = blobs[i % blobs.length];
    pxEllipse(c, bx - brx * 0.24, by - bry * 0.32, brx * 0.55, bry * 0.48, cols.light);
  }
  // 叶缘碎点
  for (let i = 0; i < leafDots; i++) {
    const a = r() * Math.PI * 2, d = 0.82 + r() * 0.34;
    px(c, cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, r() < 0.5 ? cols.dark : cols.mid, 2);
  }
  if (snow) {
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (1.02 + r() * 0.96);
      pxEllipse(c, cx + Math.cos(a) * rx * 0.72, cy + Math.sin(a) * ry * 0.72, 5 + r() * 7, 2.5 + r() * 2, P.snow, 1);
    }
    rect(c, x - trunkW * 0.8, baseY - 3, trunkW * 1.6, 3, P.snow);
    for (let i = 0; i < 5; i++) rect(c, x - trunkW * 0.5 + r() * trunkW * 0.4, baseY - 12 - r() * 20, 3, 1, P.snow);
  }
  if (wind) {
    for (let i = 0; i < 12; i++) px(c, cx - 16 + r() * (rx * 2 + 12), cy - 6 + r() * ry * 1.4, (i % 2 ? cols.light : cols.mid), 2);
  }
}

/* 枯树：边关 / 寒林 */
function deadTree(c, x, baseY, h, P, opts = {}) {
  const { seed = 5, lean = 0, snow = false, wind = 0, thick = 1 } = opts;
  const r = rng(seed);
  const bark = mix(P.woodDark, '#2a2422', 0.4);
  const hi = mix(bark, P.woodLight, 0.42);
  const pts = [];
  let curX = x, curY = baseY;
  const segs = 4;
  for (let i = 0; i <= segs; i++) {
    pts.push([curX, curY]);
    curX += (lean + (wind ? -6 : 0)) / segs + (r() - 0.5) * 6;
    curY -= h / segs;
  }
  for (let i = 0; i < segs; i++) {
    const w0 = (8 - i * 1.6) * thick, w1 = (8 - (i + 1) * 1.6) * thick;
    fillPoly(c, [[pts[i][0] - w0, pts[i][1]], [pts[i + 1][0] - w1, pts[i + 1][1]], [pts[i + 1][0] + w1, pts[i + 1][1]], [pts[i][0] + w0, pts[i][1]]], bark);
    line(c, pts[i][0] - w0 * 0.45, pts[i][1], pts[i + 1][0] - w1 * 0.45, pts[i + 1][1], hi, 2);
  }
  const tips = [];
  for (let i = 0; i < 7; i++) {
    const base = pts[2 + Math.floor(r() * 3)] || pts[3];
    const dir = i % 2 ? 1 : -1;
    const ex = base[0] + dir * (16 + r() * 30);
    const ey = base[1] - 12 - r() * 30;
    const mx = base[0] + dir * (7 + r() * 12), my = base[1] - 6 - r() * 10;
    line(c, base[0], base[1], mx, my, bark, 3);
    line(c, mx, my, ex, ey, bark, 2);
    tips.push([mx, my], [ex, ey]);
    const tx = ex + dir * (4 + r() * 9), ty = ey - 4 - r() * 9;
    line(c, ex, ey, tx, ty, bark, 1);
    tips.push([tx, ty]);
  }
  if (snow) {
    for (const [tx, ty] of tips) rect(c, tx - 2, ty - 2, 5, 2, P.snow);
    rect(c, x - 7, baseY - 3, 14, 3, P.snow);
  }
}

/* 松枝（标题左侧前景） */
function pineBranch(c, x0, y0, len, dir, P, opts = {}) {
  const {
    seed = 9, needle = '#16282a', needleHi = '#3a5748', needleMid = '#243c38',
    snow = false, droop = 0,
  } = opts;
  const r = rng(seed);
  let px0 = x0, py0 = y0;
  for (let i = 0; i < len / 6; i++) {
    const nx = px0 + dir * 6, ny = py0 - 2 + (r() - 0.5) * 5 + droop * (i / (len / 6)) * 2;
    line(c, px0, py0, nx, ny, '#10181a', 3);
    line(c, px0, py0 - 1, nx, ny - 1, '#3a3228', 1);
    px0 = nx; py0 = ny;
    if (i % 2 === 0) {
      const clx = px0 + dir * (2 + r() * 6), cly = py0 - 5 - r() * 6;
      for (let k = 0; k < 5; k++) {
        const a = r() * 6.28, rr = 4 + r() * 6;
        pxEllipse(c, clx + Math.cos(a) * rr, cly + Math.sin(a) * rr * 0.65, 6 + r() * 5, 4 + r() * 3, needle);
      }
      for (let k = 0; k < 4; k++) pxEllipse(c, clx - 4 + r() * 8, cly - 4 + r() * 4, 4 + r() * 3, 2 + r() * 2, needleMid);
      for (let k = 0; k < 3; k++) pxEllipse(c, clx - 5 + r() * 7, cly - 6 + r() * 3, 3 + r() * 3, 1.5 + r() * 1.5, needleHi);
      if (snow) for (let k = 0; k < 5; k++) pxEllipse(c, clx - 6 + r() * 12, cly - 7 + r() * 3, 5 + r() * 5, 2 + r() * 1.2, P.snow);
    }
  }
}

/* 竹叶 */
function bambooLeaf(c, x, y, len, angle, col, thick = 2, snowCol = null) {
  // 沿叶脉每 2px 落一个 2×2 像素块：比逐像素省一半绘制调用，仍保持细长叶形
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let i = 0; i < len; i += 2) {
    const t = i / len;
    const xx = x + ca * i;
    const yy = y + sa * i + t * t * 3.2;
    px(c, xx, yy, col, 2);
    if (i + 1 < len) px(c, xx + ca, yy + sa + t * 0.5, col, 1);
  }
  if (snowCol) {
    for (let i = 2; i < len * 0.74; i += 4) {
      const t = i / len;
      px(c, x + ca * i, y + sa * i + t * t * 3.2 - 1, snowCol, 1);
    }
  }
}
function leafSpray(c, x, y, dir, scale, cols, opts = {}) {
  const r = rng(opts.seed || 1);
  const n = opts.n || 4;
  const snowCol = opts.snowCol || null;
  for (let i = 0; i < n; i++) {
    const a = (dir > 0 ? 0.18 : Math.PI - 0.18) + (i - (n - 1) / 2) * 0.36 + (r() - 0.5) * 0.2;
    const len = (7 + r() * 7) * scale;
    const col = i % 3 === 0 ? cols.light : (i % 3 === 1 ? cols.mid : cols.dark);
    bambooLeaf(c, x, y, len, a, col, 2, snowCol);
  }
}

/* 竹竿 */
function bambooStalk(c, x, baseY, topY, w, P, opts = {}) {
  const { lean = 0, cols = null, seed = 1, snow = false, leaves = true, leafScale = 1 } = opts;
  const col = cols || { dark: P.foliageDark, mid: P.foliage, light: P.foliageLight };
  const r = rng(seed);
  const h = Math.max(20, baseY - topY);
  const nodes = [];
  for (let yy = baseY - 10 - r() * 8; yy > topY + 10; yy -= 15 + r() * 8) nodes.push(yy);
  const stalkW = (yy) => {
    const t = (baseY - yy) / h;
    return Math.max(2, Math.round(w * (0.66 + 0.34 * (1 - t) + 0.08 * Math.sin(t * 9 + seed))));
  };
  for (let yy = topY; yy < baseY; yy += 2) {
    const t = (baseY - yy) / h;
    const xx = x + lean * t * t;
    const ww = stalkW(yy);
    rect(c, Math.round(xx - ww / 2), yy, ww, 2, col.mid);
    rect(c, Math.round(xx - ww / 2), yy, Math.max(1, Math.round(ww * 0.32)), 2, col.light);
    rect(c, Math.round(xx + ww / 2 - 1), yy, 1, 2, col.dark);
  }
  // 竹节
  for (const ny of nodes) {
    const t = (baseY - ny) / h;
    const xx = x + lean * t * t;
    const ww = stalkW(ny) + 2;
    rect(c, Math.round(xx - ww / 2), ny, ww, 2, col.dark);
    rect(c, Math.round(xx - ww / 2), ny - 1, ww, 1, col.light);
    if (snow) rect(c, Math.round(xx - ww / 2 - 1), ny - 2, ww + 2, 2, P.snow);
  }
  if (leaves) {
    const snowCol = snow ? P.snow : null;
    for (const ny of nodes) {
      const t = (baseY - ny) / h;
      const xx = x + lean * t * t;
      if (r() < 0.85) {
        const dir = r() < 0.5 ? -1 : 1;
        leafSpray(c, xx + dir * 2, ny - 2, dir, leafScale * (0.8 + r() * 0.5), col, { seed: Math.floor(r() * 9999), n: 3 + Math.floor(r() * 3), snowCol });
      }
      if (r() < 0.3) {
        const dir = r() < 0.5 ? -1 : 1;
        leafSpray(c, xx + dir * 2, ny - 9, dir, leafScale * 0.75, col, { seed: Math.floor(r() * 9999), n: 2 + Math.floor(r() * 2), snowCol });
      }
    }
    const tipX = x + lean;
    leafSpray(c, tipX, topY + 2, -1, leafScale, col, { seed: seed + 5, n: 3, snowCol });
    leafSpray(c, tipX, topY + 2, 1, leafScale, col, { seed: seed + 6, n: 3, snowCol });
  }
}

/* 一片竹林：按远近分层 */
function bambooGrove(c, x0, x1, baseY, topY, P, opts = {}) {
  const {
    count = 10, seed = 1, cols = null, lean = 0, snow = false, leafScale = 1, w = 4,
    farCol = null, minTop = 0, maxTop = 16, ampLean = 6, only = null,
  } = opts;
  const r = rng(seed);
  const list = [];
  for (let i = 0; i < count; i++) {
    const xx = only ? only[i % only.length] : x0 + (i + 0.15 + r() * 0.7) / count * (x1 - x0);
    list.push({ x: xx, t: r(), seed: Math.floor(r() * 9999), l: (r() - 0.5) * 2 });
  }
  list.sort((a, b) => a.t - b.t);
  list.forEach((s, i) => {
    const far = i < count * 0.42;
    const base = baseY + (far ? -5 : 5) + r() * 6;
    const top = topY + minTop + (far ? 24 : 0) + r() * (maxTop - minTop) * (far ? 1.4 : 1);
    const pal = cols || { dark: P.foliageDark, mid: P.foliage, light: P.foliageLight };
    const cc = far
      ? { dark: mix(pal.dark, farCol || P.hillMid, 0.52), mid: mix(pal.mid, farCol || P.hillMid, 0.46), light: mix(pal.light, farCol || P.hillMid, 0.38) }
      : pal;
    bambooStalk(c, s.x, base, top, far ? Math.max(2, w - 1) : w + (r() < 0.35 ? 1 : 0), P, {
      lean: (lean || 0) + (far ? 0 : s.l * ampLean), cols: cc, seed: s.seed, snow, leafScale: far ? leafScale * 0.72 : leafScale,
    });
  });
}

/* 石 */
function rock(c, x, baseY, w, h, P, opts = {}) {
  const { snow = false, moss = true, seed = 1, col = null, hiCol = null } = opts;
  const r = rng(seed);
  const col0 = col || P.stoneDark;
  const hi = hiCol || mix(col0, P.stone, 0.55);
  const deep = dk(col0, 0.6);
  fillPoly(c, [[x - w / 2, baseY], [x - w * 0.42, baseY - h * 0.55], [x - w * 0.28, baseY - h * 0.85], [x - w * 0.08, baseY - h], [x + w * 0.16, baseY - h * 0.9], [x + w * 0.34, baseY - h * 0.66], [x + w * 0.48, baseY - h * 0.3], [x + w / 2, baseY]], col0);
  fillPoly(c, [[x - w * 0.32, baseY], [x - w * 0.24, baseY - h * 0.6], [x - w * 0.08, baseY - h * 0.88], [x + w * 0.02, baseY - h * 0.8], [x - w * 0.04, baseY - h * 0.4], [x - w * 0.1, baseY]], hi);
  fillPoly(c, [[x + w * 0.05, baseY], [x + w * 0.12, baseY - h * 0.55], [x + w * 0.3, baseY - h * 0.62], [x + w * 0.4, baseY - h * 0.28], [x + w * 0.44, baseY]], deep);
  if (moss) {
    for (let i = 0; i < 5; i++) rect(c, x - w * 0.32 + r() * w * 0.56, baseY - h * 0.22 - r() * h * 0.34, 3 + r() * 6, 2, P.foliageDark);
    for (let i = 0; i < 3; i++) rect(c, x - w * 0.28 + r() * w * 0.4, baseY - h * 0.3 - r() * h * 0.3, 2 + r() * 3, 1, P.foliage);
  }
  if (snow) {
    pxEllipse(c, x - w * 0.04, baseY - h * 0.87, w * 0.33, Math.max(2, h * 0.13), P.snow, 1);
    pxEllipse(c, x + w * 0.2, baseY - h * 0.62, w * 0.19, Math.max(1.5, h * 0.08), P.snow, 1);
    rect(c, x - w * 0.52, baseY - 2, w * 1.04, 2, P.snow);
  }
  rect(c, x - w / 2, baseY - 2, w, 2, deep);
}

/* 草丛 */
function grassTuft(c, x, y, h, P, opts = {}) {
  const { wind = 0, col = P.grass, hi = P.foliageLight, seed = 1 } = opts;
  const r = rng(seed);
  for (let i = 0; i < 5; i++) {
    const bx = x + (i - 2) * 2 + r() * 2;
    const bh = Math.max(2, h * (0.5 + r() * 0.6));
    const bend = wind ? -Math.round(bh * 0.42) : (i - 2) * 0.9;
    for (let t = 0; t < bh; t++) {
      px(c, bx + bend * Math.pow(t / bh, 1.8), y - t, t > bh * 0.62 ? hi : col, 1);
    }
  }
}

/* 芦苇 / 芦花 */
function reeds(c, x, y, h, P, opts = {}) {
  const { count = 7, wind = 1, seed = 1, spread = 40, col = '#16242a', hi = '#3a4a48', plume = '#c9a66b' } = opts;
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const bx = x + (r() - 0.5) * spread;
    const bh = h * (0.52 + r() * 0.58);
    const bend = (wind + r() * 0.6) * 11;
    for (let t = 0; t < bh; t += 2) {
      px(c, bx + bend * Math.pow(t / bh, 2), y - t, col, 2);
      if (r() < 0.35) px(c, bx + bend * Math.pow(t / bh, 2) + 1, y - t, hi, 1);
    }
    const tx = bx + bend, ty = y - bh;
    for (let k = 0; k < 7; k++) {
      px(c, tx - 2 + r() * 5 + k * 0.4, ty - k * 1.4, k < 4 ? plume : mix(plume, col, 0.5), 2);
    }
  }
}
/* ==========================================================================
 * 场景一 · 听雨茶肆（临河檐廊）
 * 人物站位：x≈130-200, 脚底 y≈236，站立于檐廊木地板上
 * ========================================================================== */
function drawTea(c, env) {
  const { P, night, dusk, morning, noon, snow, rain, wind, lamp, lampOn } = env;

  /* ---------- 天空 ---------- */
  drawSky(c, P.sky, 174);
  if (night) stars(c, 90, 21, P.star, 100, { x0: 34, x1: 292, ex: [246, 54, 30] });
  if (dusk && !rain && !snow) stars(c, 16, 22, P.star, 62, { x0: 34, x1: 292, bright: 0.6 });
  if (!rain) {
    if (night) drawMoon(c, 246, 54, 15, P, { halo: 3.0, haloA: 0.42, veil: P.cloud });
    else if (morning) drawSun(c, 250, 112, 12, P, 'morning');
    else if (noon) drawSun(c, 250, 44, 9, P, 'noon');
    else drawSun(c, 250, 122, 15, P, 'dusk');
  } else {
    if (night) glow(c, 246, 54, 46, P.moonHalo, 0.22, 2.0);
    else glow(c, 250, 126, 62, P.skyGlow, 0.22, 2.0);
  }

  /* ---------- 云 ---------- */
  if (rain) {
    for (let i = 0; i < 5; i++) cloud(c, 28 + i * 50, 12 + (i % 2) * 10, 70 + (i % 3) * 16, 26, P.cloud, P.cloudShade, 40 + i, 0.9, { bumps: 4 });
  } else if (snow) {
    for (let i = 0; i < 4; i++) cloud(c, 44 + i * 62, 20 + (i % 2) * 12, 68 + (i % 2) * 18, 22, P.cloud, P.cloudShade, 50 + i, 0.82);
  } else if (dusk) {
    cloud(c, 58, 38, 84, 20, P.cloud, P.cloudShade, 61, 0.85, { bumps: 4 });
    cloud(c, 168, 26, 68, 15, P.cloud, P.cloudShade, 62, 0.72);
    cloud(c, 210, 104, 74, 16, mix(P.cloud, P.skyGlow, 0.4), P.cloudShade, 63, 0.7, { bumps: 4 });
    cloud(c, 40, 108, 64, 13, mix(P.cloud, P.skyGlow, 0.45), P.cloudShade, 64, 0.62);
  } else if (morning) {
    cloud(c, 52, 52, 72, 16, P.cloud, P.cloudShade, 65, 0.8);
    cloud(c, 198, 72, 66, 13, mix(P.cloud, P.skyGlow, 0.35), P.cloudShade, 66, 0.7);
    cloud(c, 250, 30, 54, 12, P.cloud, P.cloudShade, 67, 0.62);
  } else if (noon) {
    cloud(c, 48, 40, 84, 19, P.cloud, P.cloudShade, 68, 0.9, { bumps: 4 });
    cloud(c, 182, 22, 68, 15, P.cloud, P.cloudShade, 69, 0.82);
    cloud(c, 216, 78, 62, 12, mix(P.cloud, P.skyGlow, 0.3), P.cloudShade, 70, 0.68);
  } else {
    cloud(c, 36, 48, 100, 13, P.cloud, P.cloudShade, 71, 0.82, { bumps: 4 });
    cloud(c, 164, 26, 92, 12, P.cloud, P.cloudShade, 72, 0.72, { bumps: 4 });
    cloud(c, 206, 84, 76, 11, P.cloud, P.cloudShade, 73, 0.6, { bumps: 4 });
  }

  /* ---------- 远山 ---------- */
  ridge(c, 0, 302, 156, 34, 31, P.hillFar, { freq: 0.7, rim: mix(P.hillFar, P.skyGlow, 0.5), rimA: 0.55, snow: snow ? P.snow : null, snowA: 0.5 });
  mist(c, 140, 20, mix(P.hillFar, P.cloud, 0.55), 0.42, 5, 0, 302);
  ridge(c, 0, 302, 166, 22, 33, P.hillMid, { freq: 1.15, rim: mix(P.hillMid, P.skyGlow, 0.45), snow: snow ? P.snow : null, snowA: 0.7 });
  mist(c, 154, 16, mix(P.hillMid, P.cloud, 0.5), 0.42, 7, 0, 302);
  ridge(c, 0, 302, 176, 12, 35, P.hillNear, { freq: 1.5 });

  /* ---------- 对岸：柳、屋舍、塔、灯火 ---------- */
  const farWall = mix(P.wall, P.hillMid, 0.42);
  const farWallDark = mix(P.wallShade, P.hillNear, 0.5);
  const farRoof = mix(P.roof, P.hillMid, 0.36);
  const farRoofDark = mix(P.roofDark, P.hillNear, 0.3);
  const farRoofLight = mix(P.roofLight, P.hillFar, 0.35);
  const farSnow = mix(P.snow, P.hillFar, 0.28);
  const farWin = lamp > 0.2 ? mix(P.lit, P.litMid, 0.3) : mix(P.skyGlow, P.ink, 0.58);
  const farWinDark = mix(P.ink, P.woodDark, 0.35);
  const farTree = mix(P.foliage, P.hillMid, 0.42);
  const farTreeDark = mix(P.foliageDark, P.hillNear, 0.4);
  const farTreeLight = mix(P.foliageLight, P.hillMid, 0.35);

  function farRoofAt(cx, topY, w, h) {
    tiledRoof(c, cx, topY, w, h, P, { tile: farRoof, dark: farRoofDark, light: farRoofLight, snowCap: snow, snow: farSnow, ornament: false, tipLift: 4, ridgeFrac: 0.55 });
  }
  function farTreeAt(x, y, w, h, seed) {
    const r = rng(seed);
    pxEllipse(c, x, y - h * 0.4, w, h * 0.55, farTreeDark, 1);
    pxEllipse(c, x - w * 0.2, y - h * 0.52, w * 0.68, h * 0.42, farTree, 1);
    pxEllipse(c, x - w * 0.34, y - h * 0.66, w * 0.4, h * 0.26, farTreeLight, 1);
    if (snow) { pxEllipse(c, x - w * 0.2, y - h * 0.86, w * 0.6, 2.5, farSnow, 1); pxEllipse(c, x + w * 0.2, y - h * 0.68, w * 0.36, 2, farSnow, 1); }
    rect(c, x - 1, y - h * 0.24, 2, h * 0.24, mix(P.woodDark, P.hillNear, 0.3));
  }
  // 岸线
  rect(c, 0, 172, 304, 8, mix(P.hillNear, P.woodDark, 0.4));
  rect(c, 0, 172, 304, 2, mix(P.stoneDark, P.hillNear, 0.4));
  if (snow) rect(c, 0, 170, 304, 4, farSnow);

  // 柳树（左）
  (function willow() {
    const tx = 48, baseY = 176, topY = 142;
    fillPoly(c, [[tx - 3, baseY], [tx - 1, topY], [tx + 2, topY], [tx + 4, baseY]], mix(P.woodDark, P.hillNear, 0.25));
    for (let i = 0; i < 7; i++) {
      const sx = tx - 22 + i * 7, sy = topY + 2 + (i % 2) * 4, len = 22 + (i % 3) * 8;
      for (let k = 0; k < len; k += 2) {
        const xx = sx + Math.sin(k * 0.22 + i) * 3 + (wind ? k * 0.28 : 0);
        rect(c, xx, sy + k, 1, 2, k % 6 < 3 ? farTree : farTreeLight);
        if (k % 4 < 2) rect(c, xx + 1, sy + k, 1, 1, farTreeDark);
      }
    }
    pxEllipse(c, tx, topY - 2, 24, 7, farTreeDark, 1);
    pxEllipse(c, tx - 3, topY - 4, 20, 5, farTree, 1);
  })();

  // 屋舍群
  // 小肆（左）
  rect(c, 68, 160, 32, 14, farWall);
  rect(c, 68, 168, 32, 6, farWallDark);
  farRoofAt(84, 150, 42, 12);
  rect(c, 72, 163, 5, 5, farWin); rect(c, 81, 163, 5, 5, farWin); rect(c, 90, 163, 5, 5, farWin);
  // 二层茶楼
  rect(c, 104, 158, 38, 16, farWall);
  rect(c, 108, 147, 32, 11, farWallDark);
  farRoofAt(124, 137, 46, 12);
  rect(c, 104, 158, 38, 2, farRoofDark);
  rect(c, 110, 150, 6, 5, farWin); rect(c, 120, 150, 6, 5, farWin); rect(c, 130, 150, 6, 5, farWin);
  rect(c, 110, 163, 6, 7, farWin); rect(c, 122, 163, 6, 7, farWin); rect(c, 134, 165, 4, 9, farWallDark);
  // 中段屋顶
  rect(c, 144, 163, 26, 11, farWall);
  farRoofAt(157, 154, 38, 11);
  rect(c, 150, 166, 5, 5, farWin); rect(c, 160, 166, 4, 5, farWinDark);
  rect(c, 172, 164, 24, 10, farWallDark);
  farRoofAt(184, 156, 34, 10);
  // 塔
  (function pagoda() {
    const px0 = 208;
    const tiers = [[118, 30, 12, 10], [129, 26, 11, 9], [139, 22, 10, 9], [149, 18, 9, 9], [159, 14, 8, 10]];
    for (let i = 0; i < tiers.length; i++) {
      const [ty, tw, th, bh] = tiers[i];
      rect(c, px0 - tw * 0.24, ty, tw * 0.48, bh, mix(farWall, farRoof, 0.4));
      rect(c, px0 + tw * 0.1, ty, tw * 0.14, bh, farWallDark);
      tiledRoof(c, px0, ty - 3, tw, 7, P, { tile: farRoofDark, dark: farRoofDark, light: farRoofLight, snowCap: snow, snow: farSnow, ornament: false, tipLift: 3, ridgeFrac: 0.5 });
      if (i === 1 || i === 3) rect(c, px0 - 2, ty + 4, 3, 3, farWin);
    }
    rect(c, px0 - 1, 104, 2, 12, farRoofDark);
    pxCircle(c, px0, 103, 2, P.gold, 1);
    if (snow) rect(c, px0 - 2, 108, 4, 4, farSnow);
  })();
  // 右侧大茶楼（临河）
  rect(c, 226, 156, 56, 18, farWall);
  rect(c, 232, 143, 44, 13, farWallDark);
  farRoofAt(254, 131, 58, 14);
  rect(c, 226, 156, 56, 2, farRoofDark);
  rect(c, 236, 146, 7, 6, farWin); rect(c, 247, 146, 7, 6, farWin); rect(c, 258, 146, 7, 6, farWin);
  rect(c, 232, 162, 7, 8, farWin); rect(c, 244, 162, 7, 8, farWin); rect(c, 256, 164, 6, 8, farWinDark);
  rect(c, 270, 160, 9, 14, farWallDark);
  farRoofAt(276, 154, 26, 9);
  // 岸树
  farTreeAt(66, 176, 10, 16, 3);
  farTreeAt(100, 176, 9, 14, 5);
  farTreeAt(172, 176, 10, 16, 7);
  farTreeAt(198, 176, 8, 12, 9);
  farTreeAt(224, 176, 9, 13, 11);
  farTreeAt(286, 176, 9, 12, 13);

  // 酒旗
  hangingBanner(c, 140, 146, 7, 18, P, { color: mix(P.cloth, P.hillNear, 0.25), wind: wind ? 1 : 0, pole: true, seed: 2 });
  hangingBanner(c, 280, 142, 7, 20, P, { color: mix(P.cloth, P.hillNear, 0.3), wind: wind ? 1 : 0, pole: true, seed: 4 });

  // 对岸灯火（夜/暮/雨雪）
  const farLights = [[73, 165], [83, 165], [93, 165], [112, 152], [122, 152], [133, 152], [113, 166], [125, 166], [147, 175], [240, 148], [251, 148], [262, 148], [235, 165], [247, 165], [260, 166]];
  if (lampOn) {
    for (const [lx, ly] of farLights) {
      glow(c, lx, ly, 10 + 6 * lamp, P.warm, 0.42 * lamp + 0.12, 2.0);
      rect(c, lx - 1, ly - 1, 3, 3, mix(P.lit, '#fff2c8', 0.5));
    }
  } else {
    for (const [lx, ly] of farLights) rect(c, lx - 1, ly - 1, 2, 2, farWinDark);
  }

  /* ---------- 河水 ---------- */
  waterBase(c, 0, 300, 176, 222, P, env, { seed: 12, ripples: 38, mistTop: mix(P.cloud, P.waterHi, 0.4) });
  // 天光/日影
  if (!rain) {
    if (night) reflection(c, 246, 180, 216, mix(P.moon, P.waterHi, 0.35), { width: 13, alpha: 0.62, seed: 5, amp: 3 });
    else if (dusk) reflection(c, 250, 179, 218, '#f8c078', { width: 18, alpha: 0.68, seed: 6, amp: 3 });
    else if (morning) reflection(c, 252, 180, 210, '#f7e2b0', { width: 16, alpha: 0.5, seed: 7, amp: 2.4 });
    else reflection(c, 246, 180, 204, '#e8f2e4', { width: 14, alpha: 0.38, seed: 8, amp: 2 });
  }
  // 对岸灯火倒影
  if (lampOn) {
    const refl = [[73, 9], [83, 9], [93, 9], [112, 8], [122, 8], [133, 8], [147, 8], [240, 9], [251, 9], [262, 9], [113, 7], [125, 7], [235, 8], [247, 8]];
    for (const [rx, rw] of refl) {
      reflection(c, rx, 180, 206 + (rx % 4) * 3, mix(P.lit, '#ffd27a', 0.3), { width: rw, alpha: 0.5 * lamp + 0.12, seed: rx, amp: 2.2 });
    }
  }
  // 近岸树影倒影
  c.save(); c.globalAlpha = 0.32;
  for (let i = 0; i < 5; i++) rect(c, 60 + i * 9, 178, 5, 8 + i % 3 * 3, P.hillNear);
  c.restore();

  // 乌篷船
  (function boat() {
    const bx = 108, by = 196;
    reflection(c, bx + 18, by + 6, by + 15, P.woodDeep, { width: 26, alpha: 0.4, seed: 14, amp: 1.6 });
    fillPoly(c, [[bx, by], [bx + 36, by], [bx + 32, by + 6], [bx + 4, by + 6]], dk(P.woodDark, 0.8));
    rect(c, bx + 2, by - 1, 32, 2, P.woodDark);
    rect(c, bx + 4, by, 28, 1, mix(P.woodDark, P.woodLight, 0.45));
    fillPoly(c, [[bx + 11, by - 1], [bx + 15, by - 9], [bx + 25, by - 9], [bx + 29, by - 1]], mix(P.woodDark, P.wood, 0.35));
    for (let i = 0; i < 4; i++) rect(c, bx + 14 + i * 3, by - 9, 1, 8, P.woodDeep);
    rect(c, bx + 14, by - 9, 12, 1, mix(P.wood, P.woodLight, 0.4));
    // 船头撑篙人
    rect(c, bx + 4, by - 9, 4, 8, P.inkSoft);
    pxCircle(c, bx + 6, by - 11, 2, '#d9b48c', 1);
    rect(c, bx + 3, by - 13, 7, 2, P.ink);
    line(c, bx + 8, by - 16, bx + 13, by - 1, P.woodDark, 1);
    if (lampOn) {
      glow(c, bx + 32, by - 6, 24, P.warm, 0.46 * lamp, 2.0);
      rect(c, bx + 31, by - 10, 1, 5, P.woodDeep);
      rect(c, bx + 29, by - 9, 5, 6, P.lantern);
      rect(c, bx + 30, by - 8, 3, 4, P.lanternHi);
      rect(c, bx + 30, by - 10, 3, 1, P.woodDeep);
      reflection(c, bx + 31, by + 6, by + 16, P.lit, { width: 7, alpha: 0.55, seed: 22, amp: 1.5 });
    }
  })();

  // 雪天：河岸浮雪
  if (snow) {
    for (let i = 0; i < 16; i++) rect(c, 36 + i * 16 + (i % 3) * 3, 178 + (i % 2) * 2, 8 + (i % 4) * 3, 2, mix(P.snow, P.water, 0.25));
  }

  /* ---------- 栏杆 ---------- */
  const railY = 200;
  for (let x = 38; x <= 284; x += 12) {
    rect(c, x, railY + 4, 2, 20, P.woodDark);
    rect(c, x, railY + 4, 1, 20, mix(P.woodDark, P.woodLight, 0.35));
  }
  rect(c, 34, railY, 254, 4, P.woodDark);
  rect(c, 34, railY, 254, 1, mix(P.woodDark, P.woodLight, 0.62));
  rect(c, 34, railY + 4, 254, 2, P.woodDeep);
  for (const x of [36, 88, 234, 282]) {
    rect(c, x - 1, railY - 6, 5, 28, P.woodDark);
    rect(c, x - 1, railY - 6, 5, 2, mix(P.woodDark, P.woodLight, 0.55));
    rect(c, x, railY - 9, 3, 3, P.woodDark);
    px(c, x + 1, railY - 10, P.gold, 2);
  }
  if (snow) {
    rect(c, 34, railY - 2, 254, 2, P.snow);
    for (const x of [36, 88, 234, 282]) rect(c, x - 1, railY - 8, 5, 2, P.snow);
  }
  // 栏杆上歇脚的小雀（晴日晨/午）
  if (!rain && !snow && (morning || noon)) {
    const bx = 240, by = railY - 3;
    rect(c, bx + 3, by - 4, 6, 5, '#6b5a44');
    rect(c, bx + 4, by - 5, 4, 1, '#8a7454');
    pxCircle(c, bx + 2, by - 5, 2, '#6b5a44', 1);
    px(c, bx + 1, by - 6, '#8a7454', 1);
    rect(c, bx + 1, by - 4, 2, 1, '#d9a04a');
    rect(c, bx + 9, by - 3, 4, 2, '#4a3c2e');
    rect(c, bx + 5, by - 1, 1, 2, '#3a2e24'); rect(c, bx + 7, by - 1, 1, 2, '#3a2e24');
  }

  /* ---------- 檐廊木地板 ---------- */
  rect(c, 0, 222, 480, 2, P.woodDeep);
  woodFloor(c, 0, 480, 224, 270, P, { seed: 17, rows: 4 });
  rect(c, 0, 220, 480, 3, mix(P.woodDark, P.woodDeep, 0.35));
  rect(c, 0, 220, 480, 1, mix(P.woodDark, P.woodLight, 0.55));
  // 门口洒进来的天光/暖光
  if (lampOn) {
    glow(c, 250, 238, 52, P.warm, 0.22 * lamp, 2, 1.5, 0.45);
    glow(c, 430, 250, 56, P.warm, 0.24 * lamp, 2, 1.4, 0.5);
  }
  if (!rain && !night) {
    // 檐外天光在地板上洒下的细碎光斑
    for (let yy = 226; yy < 270; yy += 2) {
      for (let xx = 36; xx < 290; xx += 2) {
        const f = 0.3 * (1 - Math.abs(xx - 170) / 170) * (0.55 + 0.45 * Math.sin((xx + yy) * 0.07));
        if (bayer(xx, yy) < f) rect(c, xx, yy, 2, 2, rgba(P.warm, 0.28));
      }
    }
  }
  // 雨天地板湿润反光
  if (rain) {
    const r = rng(51);
    for (let i = 0; i < 24; i++) {
      const xx = 36 + r() * 250, yy = 226 + r() * 36;
      c.save(); c.globalAlpha = 0.22 + r() * 0.2;
      rect(c, xx, yy, 8 + r() * 22, 1, mix(P.waterHi, '#ffffff', 0.25));
      c.restore();
    }
    // 檐下滴水溅起的小水花
    for (let i = 0; i < 9; i++) {
      const xx = 44 + i * 27 + (i % 2) * 6, yy = 224 + (i % 3) * 3;
      c.save(); c.globalAlpha = 0.5;
      rect(c, xx - 3, yy, 7, 1, P.waterHi); rect(c, xx - 1, yy - 2, 1, 2, P.waterHi); rect(c, xx + 2, yy - 2, 1, 2, P.waterHi);
      c.restore();
    }
  }
  // 雪天檐下积雪
  if (snow) {
    for (let x = 32; x < 290; x += 2) {
      const hgt = 3 + Math.round(2 * Math.sin(x * 0.11) + 2 * Math.sin(x * 0.31 + 1));
      rect(c, x, 220 - Math.max(0, hgt), 2, Math.max(1, hgt + 2), P.snow);
    }
    for (let x = 34; x < 286; x += 2) if (bayer(x, 224) < 0.4) rect(c, x, 223, 2, 2, mix(P.snow, P.woodLight, 0.3));
  }

  /* ---------- 立柱与檐梁 ---------- */
  pillar(c, 14, 8, 226, 16, P, { color: P.woodDark });
  pillar(c, 286, 8, 226, 14, P, { color: P.woodDark });
  beam(c, 0, 300, 0, 13, P, { seed: 3 });
  rect(c, 0, 13, 300, 3, P.woodDeep);
  rect(c, 0, 13, 300, 1, mix(P.wood, P.woodDeep, 0.5));
  // 梁下挂落小牙子
  for (let x = 34; x < 290; x += 18) {
    rect(c, x, 15, 8, 2, P.woodDark);
    rect(c, x + 2, 17, 4, 2, P.woodDark);
  }
  // 左侧竹帘
  const bsw = wind ? 11 : 0;
  for (let i = 0; i < 7; i++) {
    const yy = 17 + i * 3;
    const off = Math.round(bsw * (i / 6));
    const ww = 64 - i * 2;
    rect(c, 40 + off, yy, ww, 2, i % 2 ? P.wood : P.woodLight);
    rect(c, 40 + off, yy + 1, ww, 1, P.woodDark);
    rect(c, 40 + off + ww - 2, yy, 2, 2, P.woodDeep);
  }
  rect(c, 44, 16, 1, 25, P.woodDeep); rect(c, 100, 16, 1, 25, P.woodDeep);
  if (wind) { line(c, 101, 16, 110, 41, P.woodDeep, 1); }
  // 檐下风铃（风起时斜曳）
  rect(c, 134, 14, 1, 8, P.woodDeep);
  if (wind) {
    line(c, 134, 22, 140, 28, P.gold, 1);
    rect(c, 138, 28, 6, 5, P.gold); rect(c, 139, 29, 4, 3, mix(P.gold, '#fff4dc', 0.55));
    rect(c, 143, 33, 1, 5, P.cloth); rect(c, 145, 36, 5, 2, P.cloth); rect(c, 148, 39, 4, 2, P.clothDark);
  } else {
    rect(c, 133, 22, 3, 6, P.gold);
    rect(c, 131, 28, 7, 5, P.gold); rect(c, 132, 29, 5, 3, mix(P.gold, '#fff4dc', 0.55));
    rect(c, 134, 33, 1, 7, P.cloth); rect(c, 133, 40, 3, 3, P.clothDark);
  }
  // 柱上小灯
  lantern(c, 22, 76, 11, 13, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.6, string: 16, sway: wind ? 3 : 0, seed: 3 });
  // 檐下灯笼（近柱）
  lantern(c, 268, 36, 13, 15, P, { lit: lampOn, glowAmt: 0.6 + lamp * 0.7, string: 14, sway: wind ? 3 : 0, seed: 5 });

  /* ---------- 右侧室内 ---------- */
  const wallIn = mix(P.wall, P.wood, 0.28);
  const wallInShade = mix(P.wallShade, P.wood, 0.36);
  rect(c, 300, 13, 180, 212, wallIn);
  // 墙面顶部与左侧阴影（抖动）
  for (let yy = 13; yy < 70; yy += 2) {
    for (let xx = 300; xx < 480; xx += 2) {
      if (bayer(xx, yy) < (70 - yy) / 86) rect(c, xx, yy, 2, 2, wallInShade);
    }
  }
  for (let yy = 70; yy < 170; yy += 2) {
    for (let xx = 300; xx < 330; xx += 2) {
      if (bayer(xx, yy) < (330 - xx) / 90) rect(c, xx, yy, 2, 2, wallInShade);
    }
  }
  // 墙面暗纹（云纹/斑驳）
  const wr = rng(88);
  for (let i = 0; i < 16; i++) {
    const xx = 316 + wr() * 150, yy = 30 + wr() * 130;
    c.save(); c.globalAlpha = 0.12; rect(c, xx, yy, 10 + wr() * 18, 2, P.wallDeep); c.restore();
  }
  // 室内横梁与挂落
  beam(c, 296, 480, 4, 16, P, { seed: 6, carve: mix(P.woodDark, P.gold, 0.35) });
  rect(c, 296, 20, 184, 2, P.woodDeep);
  for (let x = 310; x < 478; x += 22) { rect(c, x, 22, 10, 2, P.woodDark); rect(c, x + 3, 24, 4, 2, P.woodDark); }

  // 木裙墙
  const woodIn = mix(P.wood, P.woodDark, 0.52);
  rect(c, 300, 168, 180, 56, woodIn);
  rect(c, 300, 168, 180, 4, P.woodDark);
  rect(c, 300, 168, 180, 1, mix(P.wood, P.woodLight, 0.55));
  for (let xx = 318; xx < 480; xx += 26) {
    rect(c, xx, 172, 2, 52, P.woodDeep);
    rect(c, xx + 2, 172, 1, 52, mix(P.wood, P.woodLight, 0.35));
  }
  rect(c, 300, 188, 180, 2, P.woodDeep);
  rect(c, 300, 190, 180, 1, rgba(mix(P.wood, P.woodLight, 0.4), 0.5));
  rect(c, 300, 220, 180, 6, P.woodDeep);
  // 踢脚暗影
  c.save(); c.globalAlpha = 0.35; rect(c, 300, 214, 180, 6, P.ink); c.restore();

  // 挂画（墨竹）
  hangingScroll(c, 316, 44, 30, 42, P, { motif: 'bamboo', ink: P.inkSoft, paper: mix(P.wall, '#fff4dc', 0.28), seed: 4 });

  // 博古架
  (function shelf() {
    const sx = 304, sy = 94, sw = 84, sh = 80;
    rect(c, sx, sy, sw, sh, mix(P.woodDark, P.wood, 0.28));
    rect(c, sx, sy, sw, 4, P.woodDark);
    rect(c, sx, sy, sw, 1, mix(P.wood, P.woodLight, 0.55));
    rect(c, sx, sy, 4, sh, P.woodDark);
    rect(c, sx + sw - 4, sy, 4, sh, P.woodDark);
    rect(c, sx + 4, sy + 4, sw - 8, sh - 4, mix(P.woodDark, P.ink, 0.4));
    // 架内微光（夜）
    if (lampOn) { c.save(); c.globalAlpha = 0.18 * lamp; rect(c, sx + 6, sy + 6, sw - 12, sh - 8, P.warm); c.restore(); }
    const shelves = [sy + 26, sy + 52, sy + 78];
    for (const yy of shelves) {
      rect(c, sx + 4, yy, sw - 8, 3, P.woodDark);
      rect(c, sx + 4, yy, sw - 8, 1, mix(P.wood, P.woodLight, 0.5));
      rect(c, sx + 4, yy + 3, sw - 8, 1, rgba('#0c0a0e', 0.5));
    }
    // 第一层
    jar(c, 319, shelves[0], 15, 17, mix(P.foliage, '#a9c0b0', 0.4), P.gold, P, { seed: 2 });
    jar(c, 339, shelves[0], 12, 13, mix(P.woodLight, P.cloth, 0.28), P.gold, P, { seed: 3 });
    teapot(c, 364, shelves[0], 0.82, mix(P.cloth, P.woodDark, 0.35), lt(P.cloth, 0.38), P, P.woodDark);
    // 第二层：书册、白瓷瓶
    for (let i = 0; i < 5; i++) {
      const bh = 12 + (i % 2) * 2;
      rect(c, 309 + i * 5, shelves[1] - bh, 4, bh, i % 2 ? mix(P.wall, P.wood, 0.3) : mix(P.foliageDark, P.wood, 0.45));
      rect(c, 309 + i * 5, shelves[1] - bh, 4, 1, mix(P.wall, '#fff4dc', 0.3));
      rect(c, 309 + i * 5, shelves[1] - bh + 4, 4, 1, mix(P.cloth, P.gold, 0.3));
    }
    vase(c, 346, shelves[1], 12, 19, mix(P.wall, '#d6e2da', 0.45), '#fffaf0', P.cloth);
    jar(c, 366, shelves[1], 11, 9, mix(P.foliage, '#b8c8b8', 0.5), null, P, { seed: 7 });
    // 第三层：茶罐、卷轴、小炉
    jar(c, 320, shelves[2], 11, 12, mix(P.stoneDark, P.cloth, 0.25), P.gold, P, { seed: 9 });
    rect(c, 334, shelves[2] - 6, 22, 6, mix(P.wall, P.wood, 0.25));
    rect(c, 334, shelves[2] - 6, 22, 1, P.cloth); rect(c, 343, shelves[2] - 6, 2, 6, P.clothDark);
    vase(c, 370, shelves[2], 10, 14, mix(P.woodLight, P.cloth, 0.35), lt(P.woodLight, 0.35), P.gold);
    // 暖光提亮左边框
    if (lampOn) { c.save(); c.globalAlpha = 0.25 * lamp; rect(c, sx, sy, 2, sh, P.warm); c.restore(); }
  })();

  // 圆窗（窗外月/暮/雪）
  roundWindow(c, 430, 90, 27, P, {
    lit: false, cross: true, frame: P.woodDark, ringW: 4,
    content: (cc) => {
      const skyc = P.sky;
      for (let yy = 62; yy < 122; yy += 2) {
        const f = (yy - 62) / 60;
        rect(cc, 402, yy, 56, 2, f < 0.35 ? skyc[skyc.length - 3] : (f < 0.62 ? skyc[skyc.length - 2] : skyc[skyc.length - 1]));
      }
      if (night) {
        glow(cc, 433, 78, 24, P.moonHalo, 0.55, 2.0);
        pxCircle(cc, 433, 78, 7, P.moon, 1);
        pxCircle(cc, 435, 81, 4, P.moonShade, 1);
      } else if (dusk) {
        glow(cc, 441, 92, 28, '#ffb060', 0.62, 2.0);
        pxCircle(cc, 441, 92, 7, '#ffe0a0', 1);
      } else if (!rain) {
        glow(cc, 420, 76, 26, P.skyGlow, 0.5, 2.0);
        pxCircle(cc, 420, 76, 5, '#fff6d8', 1);
      }
      ridge(cc, 402, 458, 106, 15, 71, P.hillFar, { freq: 1.4, rim: mix(P.hillFar, P.skyGlow, 0.5), snow: snow ? P.snow : null, snowA: 0.6 });
      ridge(cc, 402, 458, 114, 9, 73, P.hillMid, { freq: 1.8 });
      // 窗外近处屋檐
      tiledRoof(cc, 430, 108, 64, 17, P, { tile: farRoof, dark: farRoofDark, light: farRoofLight, snowCap: snow, snow: farSnow, ornament: false, tipLift: 5 });
      rect(cc, 408, 122, 46, 12, farWallDark);
      rect(cc, 421, 125, 6, 5, farWin); rect(cc, 439, 125, 6, 5, farWin);
      // 竹影
      for (let i = 0; i < 2; i++) {
        const bx = 410 + i * 6;
        for (let yy = 64; yy < 112; yy += 2) rect(cc, bx + Math.sin(yy * 0.2 + i) * 1.6, yy, 2, 2, mix(P.foliageDark, P.ink, 0.22));
      }
      leafSpray(cc, 416, 74, 1, 0.9, { dark: mix(P.foliageDark, P.ink, 0.25), mid: mix(P.foliage, P.ink, 0.2), light: mix(P.foliageLight, P.ink, 0.2) }, { seed: 7, n: 4 });
    },
  });

  // 条案 + 梅瓶 + 熏炉
  rect(c, 398, 160, 78, 5, P.woodDark);
  rect(c, 398, 160, 78, 2, mix(P.wood, P.woodLight, 0.58));
  rect(c, 398, 165, 78, 2, P.woodDeep);
  rect(c, 402, 167, 4, 57, P.woodDark); rect(c, 468, 167, 4, 57, P.woodDark);
  rect(c, 402, 167, 1, 57, mix(P.wood, P.woodLight, 0.42));
  rect(c, 468, 167, 1, 57, mix(P.wood, P.woodLight, 0.42));
  rect(c, 406, 190, 60, 3, P.woodDark); rect(c, 406, 190, 60, 1, mix(P.wood, P.woodLight, 0.45));
  vase(c, 420, 160, 13, 20, mix(P.wall, '#d9e4dc', 0.42), '#fffaf0', P.cloth);
  plumBranch(c, 420, 140, 26, 1, P, { seed: 6 });
  incenseBurner(c, 452, 160, 0.62, P, { lit: true, smoke: true, glowAmt: 0.45 + lamp * 0.5, seed: 3 });

  // 右壁小灯
  lantern(c, 470, 56, 11, 13, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.6, string: 18, sway: wind ? 1 : 0, seed: 8 });
  // 上方主灯
  lantern(c, 368, 44, 13, 15, P, { lit: lampOn, glowAmt: 0.6 + lamp * 0.75, string: 14, sway: wind ? 3 : 0, seed: 9 });

  /* ---------- 前景：茶席 ---------- */
  patternRug(c, 356, 238, 126, 30, P, { base: mix(P.cloth, P.woodDark, 0.5), trim: mix(P.gold, P.cloth, 0.32), fringe: false });
  // 矮几
  rect(c, 392, 206, 84, 6, P.woodDark);
  rect(c, 392, 206, 84, 2, mix(P.wood, P.woodLight, 0.6));
  rect(c, 392, 212, 84, 2, P.woodDeep);
  rect(c, 398, 214, 5, 33, P.woodDark); rect(c, 398, 214, 1, 33, mix(P.wood, P.woodLight, 0.4));
  rect(c, 466, 214, 5, 33, P.woodDark); rect(c, 466, 214, 1, 33, mix(P.wood, P.woodLight, 0.4));
  rect(c, 403, 238, 63, 3, P.woodDark); rect(c, 403, 238, 63, 1, mix(P.wood, P.woodLight, 0.35));
  // 茶席布
  fillPoly(c, [[408, 206], [462, 206], [466, 220], [404, 220]], mix(P.cloth, P.woodDark, 0.32));
  rect(c, 408, 206, 54, 2, mix(P.gold, P.cloth, 0.35));
  for (let xx = 414; xx < 460; xx += 12) rect(c, xx, 213, 6, 2, rgba(P.gold, 0.55));
  // 茶器
  teapot(c, 428, 205, 0.95, mix(P.cloth, P.woodDark, 0.42), lt(P.cloth, 0.42), P, P.woodDark);
  cup(c, 450, 206, 1.1, mix(P.wall, '#d8e4dc', 0.45), '#fffaf0', P);
  cup(c, 462, 207, 1.1, mix(P.wall, '#d8e4dc', 0.45), '#fffaf0', P);
  cup(c, 410, 207, 1.1, mix(P.wall, '#d8e4dc', 0.45), '#fffaf0', P);
  // 小碟茶点
  pxEllipse(c, 472, 205, 7, 2.2, mix(P.wall, '#e8d8b8', 0.4), 1);
  px(c, 469, 203, '#c98a4a', 2); px(c, 472, 202, '#d9a05a', 2); px(c, 474, 204, '#b5723c', 2);
  // 几上小灯（夜里暖光落在茶席上）
  if (lampOn) {
    glow(c, 432, 196, 34, P.warm, 0.34 * lamp, 2.0);
    rect(c, 434, 190, 2, 12, P.gold);
    rect(c, 431, 188, 8, 3, P.gold);
    rect(c, 432, 192, 6, 7, P.lantern);
    rect(c, 433, 193, 4, 5, P.lanternHi);
    rect(c, 433, 195, 2, 2, '#fff6d8');
    rect(c, 430, 198, 10, 2, P.woodDeep);
  }

  /* ---------- 天气覆盖 ---------- */
  if (rain) {
    // 檐下雨帘
    const rr = rng(808);
    for (let i = 0; i < 30; i++) {
      const x = 36 + rr() * 248;
      const y0 = 16 + rr() * 8;
      const len = 14 + rr() * 28;
      for (let t = 0; t < len; t += 2) {
        c.save();
        c.globalAlpha = 0.24 + (1 - t / len) * 0.34;
        rect(c, x - t * 0.18, y0 + t, 1, 2, mix(P.waterHi, '#ffffff', 0.38));
        c.restore();
      }
      if (rr() < 0.7) rect(c, x - 1, y0 + len, 2, 2, P.waterHi);
    }
    drawRain(c, env, { strength: 1.05, x0: 8, x1: 310, y0: 0, y1: 264 });
    // 几缕飘进檐下的细雨
    drawRain(c, env, { strength: 0.25, x0: 300, x1: 360, y0: 30, y1: 220 });
  }
  if (snow) {
    drawSnow(c, env, { strength: 0.9, x0: 0, x1: 330 });
    drawSnow(c, env, { strength: 0.18, x0: 330, x1: 420 });
  }
  if (wind) {
    drawWindMotes(c, env, { count: 24, seed: 33, x0: 36, x1: 292, y0: 46, y1: 252, colors: ['#c98a4a', '#a8653c', '#8a9a60', '#d9b06a', '#f2c4b0'] });
    // 檐下竹帘与水面风纹更明显
    for (let i = 0; i < 8; i++) { c.save(); c.globalAlpha = 0.3; rect(c, 48 + i * 28, 186 + (i % 3) * 4, 10 + (i % 4) * 4, 1, P.waterHi); c.restore(); }
  }
  // 夜/暮：室内暖光对左前方的轻微漫射
  if (lampOn) {
    glow(c, 330, 120, 110, P.warm, 0.10 * lamp, 2.0, 1, 0.8);
  }
  if (night) {
    // 画面底部压暗，聚焦中间
    for (let y = 256; y < 270; y += 2) {
      c.save(); c.globalAlpha = 0.2 + (y - 256) / 40;
      rect(c, 0, y, W, 2, '#080c14');
      c.restore();
    }
  }
}
/* ==========================================================================
 * 场景二 · 州桥街市
 * 人物站位：x≈130-200, 脚底 y≈236，立于近岸石板街面
 * 构图：左近景摊位 / 中景河面与对岸茶楼 / 右侧虹桥与桥下灯火倒影
 * ========================================================================== */
function drawStreet(c, env) {
  const { P, night, dusk, morning, noon, snow, rain, wind, lamp, lampOn } = env;

  /* ---------- 天空 ---------- */
  drawSky(c, P.sky, 160);
  if (night) stars(c, 110, 42, P.star, 108, { ex: [398, 52, 32] });
  if (dusk && !rain && !snow) stars(c, 18, 43, P.star, 64, { bright: 0.6 });
  if (!rain) {
    if (night) drawMoon(c, 398, 52, 15, P, { halo: 3.2, haloA: 0.44, veil: P.cloud });
    else if (morning) drawSun(c, 246, 104, 12, P, 'morning');
    else if (noon) drawSun(c, 300, 34, 9, P, 'noon');
    else drawSun(c, 300, 116, 17, P, 'dusk');
  } else {
    if (night) glow(c, 398, 52, 46, P.moonHalo, 0.22, 2.0);
    else glow(c, 300, 112, 74, P.skyGlow, 0.22, 2.0);
  }
  // 云
  if (rain) {
    for (let i = 0; i < 7; i++) cloud(c, 6 + i * 68, 10 + (i % 2) * 12, 80 + (i % 3) * 20, 28, P.cloud, P.cloudShade, 40 + i, 0.92, { bumps: 4 });
  } else if (snow) {
    for (let i = 0; i < 5; i++) cloud(c, 20 + i * 90, 20 + (i % 2) * 12, 80 + (i % 2) * 22, 24, P.cloud, P.cloudShade, 50 + i, 0.85);
  } else if (dusk) {
    cloud(c, 36, 54, 96, 20, P.cloud, P.cloudShade, 61, 0.86, { bumps: 4 });
    cloud(c, 168, 36, 84, 16, P.cloud, P.cloudShade, 62, 0.74);
    cloud(c, 300, 82, 96, 16, mix(P.cloud, P.skyGlow, 0.35), P.cloudShade, 63, 0.7, { bumps: 4 });
    cloud(c, 400, 94, 72, 11, mix(P.cloud, P.skyGlow, 0.5), P.cloudShade, 64, 0.55);
  } else if (morning) {
    cloud(c, 40, 46, 84, 17, P.cloud, P.cloudShade, 65, 0.82);
    cloud(c, 158, 66, 76, 14, mix(P.cloud, P.skyGlow, 0.3), P.cloudShade, 66, 0.72);
    cloud(c, 330, 40, 76, 15, P.cloud, P.cloudShade, 67, 0.7);
    cloud(c, 414, 74, 62, 11, mix(P.cloud, P.skyGlow, 0.4), P.cloudShade, 68, 0.6);
  } else if (noon) {
    cloud(c, 36, 34, 96, 20, P.cloud, P.cloudShade, 69, 0.9, { bumps: 4 });
    cloud(c, 170, 22, 78, 16, P.cloud, P.cloudShade, 70, 0.82);
    cloud(c, 356, 46, 82, 16, P.cloud, P.cloudShade, 71, 0.8);
    cloud(c, 430, 72, 56, 11, mix(P.cloud, P.skyGlow, 0.3), P.cloudShade, 72, 0.62);
  } else {
    cloud(c, 20, 46, 110, 13, P.cloud, P.cloudShade, 73, 0.84, { bumps: 4 });
    cloud(c, 150, 28, 100, 12, P.cloud, P.cloudShade, 74, 0.74, { bumps: 4 });
    cloud(c, 300, 66, 104, 12, P.cloud, P.cloudShade, 75, 0.62, { bumps: 4 });
  }

  /* ---------- 远山与城郭 ---------- */
  ridge(c, 0, 480, 150, 30, 131, P.hillFar, { freq: 0.6, rim: mix(P.hillFar, P.skyGlow, 0.5), rimA: 0.55, snow: snow ? P.snow : null, snowA: 0.5 });
  mist(c, 130, 20, mix(P.hillFar, P.cloud, 0.55), 0.4, 15, 0, 480);
  ridge(c, 0, 480, 158, 18, 133, P.hillMid, { freq: 1.0, rim: mix(P.hillMid, P.skyGlow, 0.45), snow: snow ? P.snow : null, snowA: 0.65 });
  mist(c, 144, 16, mix(P.hillMid, P.cloud, 0.5), 0.42, 17, 0, 480);

  // 远景建筑配色
  const farWall = mix(P.wall, P.hillMid, 0.44);
  const farWallDark = mix(P.wallShade, P.hillNear, 0.5);
  const farRoof = mix(P.roof, P.hillMid, 0.36);
  const farRoofDark = mix(P.roofDark, P.hillNear, 0.3);
  const farRoofLight = mix(P.roofLight, P.hillFar, 0.35);
  const farSnow = mix(P.snow, P.hillFar, 0.2);
  const farWin = lamp > 0.2 ? mix(P.lit, P.litMid, 0.25) : mix(P.skyGlow, P.ink, 0.58);
  const farWinDark = mix(P.ink, P.woodDark, 0.35);
  const farTree = mix(P.foliage, P.hillMid, 0.42);
  const farTreeDark = mix(P.foliageDark, P.hillNear, 0.4);
  const farTreeLight = mix(P.foliageLight, P.hillMid, 0.35);

  function farRoofAt(cx, topY, w, h, tint) {
    tiledRoof(c, cx, topY, w, h, P, {
      tile: tint || farRoof, dark: farRoofDark, light: farRoofLight,
      snowCap: snow, snow: farSnow, ornament: false, tipLift: 4, ridgeFrac: 0.55,
    });
  }
  function farTreeAt(x, y, w, h) {
    pxEllipse(c, x, y - h * 0.4, w, h * 0.55, farTreeDark, 1);
    pxEllipse(c, x - w * 0.2, y - h * 0.52, w * 0.68, h * 0.42, farTree, 1);
    pxEllipse(c, x - w * 0.34, y - h * 0.66, w * 0.4, h * 0.26, farTreeLight, 1);
    if (snow) { pxEllipse(c, x - w * 0.2, y - h * 0.86, w * 0.6, 2.5, farSnow, 1); pxEllipse(c, x + w * 0.2, y - h * 0.68, w * 0.36, 2, farSnow, 1); }
    rect(c, x - 1, y - h * 0.24, 2, h * 0.24, mix(P.woodDark, P.hillNear, 0.3));
  }

  // 对岸岸线 / 河堤
  rect(c, 0, 156, 480, 8, mix(P.hillNear, P.woodDark, 0.42));
  rect(c, 0, 156, 480, 2, mix(P.stoneDark, P.hillNear, 0.42));
  if (snow) rect(c, 0, 154, 480, 5, farSnow);

  // 对岸屋舍（左段）
  rect(c, 0, 132, 30, 24, farWall);
  farRoofAt(14, 122, 44, 12);
  rect(c, 4, 137, 6, 6, farWin); rect(c, 15, 137, 6, 6, farWinDark);
  // 二层酒肆
  rect(c, 34, 132, 48, 24, farWall);
  rect(c, 40, 119, 38, 14, farWallDark);
  farRoofAt(59, 108, 54, 13);
  rect(c, 34, 132, 48, 2, farRoofDark);
  rect(c, 44, 122, 7, 6, farWin); rect(c, 56, 122, 7, 6, farWin); rect(c, 68, 122, 6, 6, farWinDark);
  rect(c, 40, 138, 7, 8, farWin); rect(c, 52, 138, 7, 8, farWin); rect(c, 66, 141, 5, 10, farWallDark);
  // 中段
  rect(c, 86, 138, 36, 18, farWall);
  farRoofAt(104, 128, 48, 12);
  rect(c, 90, 142, 6, 6, farWin); rect(c, 102, 142, 6, 6, farWinDark); rect(c, 113, 142, 5, 6, farWin);
  rect(c, 124, 134, 42, 22, farWallDark);
  rect(c, 130, 123, 30, 11, farWall);
  farRoofAt(145, 113, 44, 12);
  rect(c, 134, 126, 6, 6, farWin); rect(c, 145, 126, 6, 6, farWin); rect(c, 156, 126, 5, 6, farWinDark);
  rect(c, 128, 140, 7, 8, farWin); rect(c, 141, 140, 7, 8, farWin); rect(c, 155, 142, 5, 8, farWinDark);
  // 靠近人物身后的低矮屋顶
  rect(c, 170, 140, 34, 16, farWall);
  farRoofAt(187, 131, 46, 11);
  rect(c, 176, 143, 6, 6, farWin); rect(c, 188, 143, 6, 6, farWinDark);
  rect(c, 208, 138, 40, 18, farWall);
  farRoofAt(228, 128, 50, 12);
  rect(c, 214, 142, 6, 6, farWin); rect(c, 226, 142, 6, 6, farWin); rect(c, 238, 142, 5, 6, farWinDark);
  rect(c, 254, 136, 34, 20, farWallDark);
  farRoofAt(271, 126, 44, 12);
  rect(c, 260, 141, 6, 6, farWin); rect(c, 272, 141, 5, 6, farWinDark);

  // 城楼与城墙（右侧地标）
  (function cityGate() {
    // 城墙
    rect(c, 286, 136, 130, 22, mix(P.stoneDark, P.hillNear, 0.32));
    for (let x = 288; x < 416; x += 10) {
      rect(c, x, 131, 6, 6, mix(P.stoneDark, P.hillNear, 0.32));
      rect(c, x, 131, 6, 2, snow ? farSnow : mix(P.stone, P.hillNear, 0.4));
    }
    rect(c, 286, 136, 130, 2, mix(P.stone, P.hillNear, 0.35));
    // 城台
    rect(c, 318, 118, 60, 18, farWallDark);
    rect(c, 318, 118, 60, 2, mix(P.stone, P.hillNear, 0.3));
    // 下层屋身
    rect(c, 326, 102, 44, 16, farWall);
    rect(c, 328, 104, 8, 8, farWin); rect(c, 340, 104, 8, 8, farWin); rect(c, 352, 104, 8, 8, farWin);
    farRoofAt(348, 90, 64, 13);
    // 上层
    rect(c, 338, 78, 20, 12, farWall);
    rect(c, 340, 81, 5, 6, farWin); rect(c, 350, 81, 5, 6, farWin);
    tiledRoof(c, 348, 64, 44, 14, P, { tile: farRoof, dark: farRoofDark, light: farRoofLight, snowCap: snow, snow: farSnow, ornament: true, jewel: P.gold, tipLift: 6, ridgeFrac: 0.56 });
    // 城楼红幡
    if (lampOn) { glow(c, 338, 104, 12, P.warm, 0.4, 2.0); }
    hangingBanner(c, 372, 100, 7, 22, P, { color: mix(P.cloth, P.hillNear, 0.22), wind: wind ? 1 : 0, pole: true, seed: 3 });
    // 城墙门洞
    fillPoly(c, [[330, 158], [330, 148], [334, 143], [340, 142], [346, 143], [350, 148], [350, 158]], mix(P.ink, P.hillNear, 0.35));
    // 城楼灯火
    if (lampOn) {
      for (const [lx, ly] of [[338, 108], [349, 108], [360, 108], [342, 84], [352, 84]]) {
        glow(c, lx, ly, 12 + 6 * lamp, P.warm, 0.4 * lamp + 0.12, 2.0);
        rect(c, lx - 1, ly - 1, 3, 3, mix(P.lit, '#fff2c8', 0.5));
      }
    }
  })();

  // 塔（更远处，右侧）
  (function pagoda() {
    const px0 = 436;
    const tiers = [[118, 28, 11, 10], [128, 24, 10, 9], [138, 20, 9, 9], [147, 17, 8, 9], [156, 14, 7, 8]];
    for (let i = 0; i < tiers.length; i++) {
      const [ty, tw, th, bh] = tiers[i];
      rect(c, px0 - tw * 0.24, ty, tw * 0.48, bh, mix(farWall, farRoof, 0.4));
      rect(c, px0 + tw * 0.1, ty, tw * 0.14, bh, farWallDark);
      tiledRoof(c, px0, ty - 3, tw, 7, P, { tile: farRoofDark, dark: farRoofDark, light: farRoofLight, snowCap: snow, snow: farSnow, ornament: false, tipLift: 3, ridgeFrac: 0.5 });
      if (i === 1 || i === 3) rect(c, px0 - 2, ty + 4, 3, 3, farWin);
    }
    rect(c, px0 - 1, 104, 2, 12, farRoofDark);
    pxCircle(c, px0, 103, 2, P.gold, 1);
  })();

  // 右端远屋
  rect(c, 456, 134, 24, 22, farWall);
  farRoofAt(468, 124, 36, 12);
  rect(c, 462, 140, 6, 6, farWin);

  // 对岸树与幡
  farTreeAt(32, 158, 9, 14);
  farTreeAt(84, 158, 8, 13);
  farTreeAt(124, 158, 9, 15);
  farTreeAt(168, 158, 8, 12);
  farTreeAt(206, 158, 9, 14);
  farTreeAt(252, 158, 8, 13);
  farTreeAt(284, 158, 8, 12);
  farTreeAt(412, 158, 9, 14);
  farTreeAt(454, 158, 8, 12);
  hangingBanner(c, 82, 128, 8, 22, P, { color: mix(P.cloth, P.hillNear, 0.22), wind: wind ? 1 : 0, pole: true, seed: 5 });
  hangingBanner(c, 280, 122, 8, 24, P, { color: mix(P.cloth, P.hillNear, 0.26), wind: wind ? 1 : 0, pole: true, seed: 6 });
  hangingBanner(c, 405, 126, 7, 20, P, { color: mix(P.cloth, P.hillNear, 0.24), wind: wind ? 1 : 0, pole: true, seed: 7 });

  // 对岸灯火
  const farLights = [[6, 139], [17, 139], [46, 124], [58, 124], [69, 124], [43, 140], [55, 140], [93, 144], [105, 144], [116, 144], [136, 128], [147, 128], [158, 128], [131, 142], [144, 142], [179, 145], [191, 145], [217, 144], [229, 144], [240, 144], [263, 143], [338, 108], [349, 108], [360, 108], [342, 84], [352, 84], [338, 142], [465, 142]];
  if (lampOn) {
    for (const [lx, ly] of farLights) {
      glow(c, lx, ly, 10 + 7 * lamp, P.warm, 0.4 * lamp + 0.12, 2.0);
      rect(c, lx - 1, ly - 1, 3, 3, mix(P.lit, '#fff2c8', 0.5));
    }
  } else {
    for (const [lx, ly] of farLights) rect(c, lx - 1, ly - 1, 2, 2, farWinDark);
  }

  /* ---------- 河水（中景 + 右下前景） ---------- */
  waterBase(c, 0, 480, 160, 204, P, env, { seed: 22, ripples: 44, mistTop: mix(P.cloud, P.waterHi, 0.4) });
  // 右下近水（桥下及桥前）
  waterBase(c, 342, 480, 204, 270, P, env, { seed: 24, ripples: 30 });
  // 近水更深一点
  for (let yy = 236; yy < 270; yy += 2) {
    for (let xx = 342; xx < 480; xx += 2) {
      const f = (yy - 236) / 40;
      if (bayer(xx, yy) < f * 0.5) rect(c, xx, yy, 2, 2, mix(P.waterDeep, '#081420', 0.4));
    }
  }
  // 水面天光
  if (!rain) {
    if (night) reflection(c, 398, 206, 266, mix(P.moon, P.waterHi, 0.35), { width: 16, alpha: 0.62, seed: 5, amp: 3.2 });
    else if (dusk) reflection(c, 300, 163, 202, '#f8c078', { width: 20, alpha: 0.66, seed: 6, amp: 3 });
    else if (morning) reflection(c, 246, 162, 198, '#f7e2b0', { width: 16, alpha: 0.46, seed: 7, amp: 2.4 });
    else reflection(c, 300, 162, 196, '#e8f2e4', { width: 15, alpha: 0.36, seed: 8, amp: 2 });
  }
  // 对岸灯火倒影
  if (lampOn) {
    const refl = [[46, 8], [58, 8], [93, 7], [105, 7], [136, 8], [147, 8], [179, 7], [191, 7], [217, 8], [229, 8], [263, 7], [338, 9], [349, 9], [360, 9]];
    for (const [rx, rw] of refl) reflection(c, rx, 163, 194 + (rx % 5) * 2, mix(P.lit, '#ffd27a', 0.3), { width: rw, alpha: 0.46 * lamp + 0.14, seed: rx, amp: 2.2 });
  }

  // 河上小舟
  function boat(bx, by, len, hasLamp, seed) {
    reflection(c, bx + len / 2, by + 6, by + 16, P.woodDeep, { width: len * 0.8, alpha: 0.42, seed, amp: 1.8 });
    fillPoly(c, [[bx, by], [bx + len, by], [bx + len - 5, by + 6], [bx + 5, by + 6]], dk(P.woodDark, 0.82));
    rect(c, bx + 2, by - 1, len - 4, 2, P.woodDark);
    rect(c, bx + 3, by - 1, len - 8, 1, mix(P.woodDark, P.woodLight, 0.45));
    fillPoly(c, [[bx + len * 0.3, by - 1], [bx + len * 0.38, by - 9], [bx + len * 0.66, by - 9], [bx + len * 0.74, by - 1]], mix(P.woodDark, P.wood, 0.35));
    for (let i = 0; i < 4; i++) rect(c, bx + len * 0.38 + i * 3, by - 9, 1, 8, P.woodDeep);
    rect(c, bx + len * 0.38, by - 9, len * 0.26, 1, mix(P.wood, P.woodLight, 0.4));
    if (hasLamp && lampOn) {
      glow(c, bx + len - 5, by - 8, 26, P.warm, 0.48 * lamp, 2.0);
      rect(c, bx + len - 6, by - 13, 1, 6, P.woodDeep);
      rect(c, bx + len - 9, by - 12, 6, 6, P.lantern);
      rect(c, bx + len - 8, by - 11, 4, 4, P.lanternHi);
      reflection(c, bx + len - 5, by + 6, by + 18, P.lit, { width: 8, alpha: 0.55, seed: seed + 3, amp: 1.6 });
    }
  }
  boat(214, 188, 38, true, 41);
  boat(404, 196, 30, true, 43);
  // 雪天浮冰
  if (snow) {
    for (let i = 0; i < 10; i++) rect(c, 20 + i * 26 + (i % 3) * 4, 164 + (i % 2) * 3, 9 + (i % 4) * 3, 2, mix(P.snow, P.water, 0.25));
  }

  /* ---------- 近岸街面 ---------- */
  const pav = mix(mix(P.stone, P.stoneDark, 0.42), P.warm, 0.14);
  const pavDark = mix(P.stoneDark, P.stoneDeep, 0.42);
  const pavHi = mix(P.stone, '#fff4dc', 0.22);
  rect(c, 0, 200, 346, 70, pav);
  // 街沿石
  rect(c, 0, 200, 346, 6, mix(P.stone, P.stoneDark, 0.2));
  rect(c, 0, 200, 346, 2, pavHi);
  rect(c, 0, 206, 346, 2, pavDark);
  // 石板缝
  for (let row = 0; row < 5; row++) {
    const yy = 208 + row * 13;
    rect(c, 0, yy, 346, 1, pavDark);
    rect(c, 0, yy + 1, 346, 1, rgba(pavHi, 0.32));
    const off = row % 2 ? 18 : 0;
    for (let xx = off + 8; xx < 346; xx += 42 + (row % 3) * 6) {
      rect(c, xx, yy, 1, 13, pavDark);
      rect(c, xx + 1, yy + 1, 1, 11, rgba(pavHi, 0.22));
    }
  }
  // 石材斑驳与明暗
  const pr = rng(303);
  for (let i = 0; i < 60; i++) {
    const xx = pr() * 336, yy = 210 + pr() * 56;
    c.save(); c.globalAlpha = 0.22 + pr() * 0.2;
    rect(c, xx, yy, 5 + pr() * 14, 1, pr() < 0.5 ? pavDark : pavHi);
    c.restore();
  }
  // 街面湿/雪
  if (rain) {
    for (let i = 0; i < 26; i++) {
      c.save(); c.globalAlpha = 0.16 + pr() * 0.16;
      rect(c, 8 + pr() * 320, 210 + pr() * 54, 10 + pr() * 26, 1, mix(P.waterHi, '#ffffff', 0.3));
      c.restore();
    }
  }
  if (snow) {
    for (let i = 0; i < 40; i++) {
      const xx = 4 + pr() * 322, yy = 208 + pr() * 58;
      pxEllipse(c, xx, yy, 5 + pr() * 9, 1.4 + pr() * 1.6, P.snow, 1);
    }
    // 街沿与摊边的积雪
    for (let x = 0; x < 344; x += 2) {
      const hgt = 2 + Math.round(2 * Math.sin(x * 0.13) + 1.4 * Math.sin(x * 0.37 + 1));
      rect(c, x, 199 - Math.max(0, hgt), 2, Math.max(1, hgt + 3), P.snow);
    }
    for (let x = 0; x < 346; x += 2) if (bayer(x, 271) < 0.72) rect(c, x, 268 + (x % 3), 2, 2, P.snow);
  }
  // 街面暖光/天光
  if (lampOn) {
    glow(c, 60, 224, 74, P.warm, 0.26 * lamp, 2, 1.4, 0.6);
    glow(c, 286, 240, 62, P.warm, 0.3 * lamp, 2, 1.3, 0.6);
    glow(c, 180, 254, 110, P.warm, 0.16 * lamp, 2, 1.5, 0.5);
    glow(c, 410, 252, 70, P.warm, 0.2 * lamp, 2, 1.3, 0.55);
  } else {
    for (let yy = 208; yy < 270; yy += 2) {
      for (let xx = 0; xx < 340; xx += 2) {
        if (bayer(xx, yy) < 0.16 * (0.5 + 0.5 * Math.sin((xx - yy) * 0.06))) rect(c, xx, yy, 2, 2, rgba(P.warm, 0.3));
      }
    }
  }

  // 街边灯笼杆（x≈288）
  (function post() {
    const x = 290;
    rect(c, x, 144, 3, 60, P.woodDark);
    rect(c, x, 144, 1, 60, mix(P.woodDark, P.woodLight, 0.4));
    rect(c, x - 2, 140, 7, 5, P.woodDark);
    rect(c, x - 2, 140, 7, 2, P.gold);
    px(c, x + 1, 137, P.gold, 2);
    // 挑杆
    rect(c, x + 2, 148, 14, 2, P.woodDark);
    rect(c, x + 12, 150, 2, 5, P.woodDark);
    lantern(c, x + 13, 156, 13, 16, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.8, string: 5, sway: wind ? 2 : 0, seed: 11 });
    // 柱脚石
    rect(c, x - 3, 200, 9, 6, P.stoneDark);
    rect(c, x - 3, 200, 9, 2, P.stone);
    // 挂旗
    hangingBanner(c, x - 8, 160, 8, 26, P, { color: P.cloth, wind: wind ? 1 : 0, pole: false, emblem: true, seed: 4 });
    if (snow) { rect(c, x - 2, 139, 7, 2, P.snow); rect(c, x, 199, 3, 3, P.snow); }
  })();

  // 摊位（左前景）
  (function stall() {
    // 布篷
    const awn = mix(P.cloth, P.gold, 0.24);
    const awnD = mix(P.cloth, P.woodDark, 0.28);
    const tw = wind ? 5 : 0;
    for (let i = 0; i < 10; i++) {
      const x0 = 0 + i * 9.4, near = 170 + (i < 2 ? 0 : 0);
      const yy = 174 + Math.round(Math.sin(i * 0.6) * 1.5) + (i === 0 ? 4 : i === 1 ? 2 : 0);
      const off = Math.round(tw * (i / 9));
      rect(c, x0 + off, yy, 10, 12, i % 2 ? awn : awnD);
      rect(c, x0 + off, yy, 10, 2, mix(awn, P.gold, 0.4));
      rect(c, x0 + off + 8, yy + 2, 2, 10, rgba('#2a1a1a', 0.3));
    }
    // 波浪下摆
    for (let i = 0; i < 10; i++) {
      const x0 = i * 9.4 + (i < 2 ? 0 : 0);
      const yy = 186 + Math.round(Math.sin(i * 0.9) * 1.4) + (i < 2 ? 3 : 0);
      rect(c, x0, yy, 9, 3, i % 2 ? awnD : awn);
      if (snow) rect(c, x0, 170 + (i < 2 ? 0 : 0), 9, 3, P.snow);
    }
    // 支柱
    rect(c, 4, 178, 4, 64, P.woodDark); rect(c, 4, 178, 1, 64, mix(P.woodDark, P.woodLight, 0.42));
    rect(c, 84, 174, 4, 68, P.woodDark); rect(c, 84, 174, 1, 68, mix(P.woodDark, P.woodLight, 0.42));
    // 摊台
    rect(c, 8, 208, 80, 34, mix(P.wood, P.woodDark, 0.42));
    rect(c, 8, 208, 80, 5, mix(P.wood, P.woodLight, 0.38));
    rect(c, 8, 208, 80, 1, mix(P.wood, P.woodLight, 0.62));
    rect(c, 8, 213, 80, 2, P.woodDeep);
    for (let xx = 16; xx < 86; xx += 16) rect(c, xx, 216, 2, 24, P.woodDeep);
    rect(c, 8, 238, 80, 4, P.woodDeep);
    // 摊台布
    fillPoly(c, [[12, 208], [70, 208], [74, 222], [10, 222]], mix(P.cloth, P.woodDark, 0.34));
    rect(c, 12, 208, 58, 2, mix(P.gold, P.cloth, 0.35));
    // 蒸笼
    for (let i = 0; i < 3; i++) {
      const sx = 22 + i * 14, sy = 208 - i * 0 - (i === 1 ? 6 : 0);
      pxEllipse(c, sx, sy - 4, 8, 4, mix(P.woodLight, P.wood, 0.35), 1);
      rect(c, sx - 8, sy - 4, 16, 3, mix(P.woodLight, P.wood, 0.25));
      rect(c, sx - 8, sy - 4, 16, 1, mix(P.woodLight, '#fff2d8', 0.35));
      rect(c, sx - 8, sy - 2, 16, 1, P.woodDark);
      if (snow) pxEllipse(c, sx, sy - 8, 7, 2, P.snow, 1);
    }
    if (lampOn || morning) {
      // 蒸汽
      const sr = rng(71);
      c.save();
      for (let i = 0; i < 8; i++) {
        c.globalAlpha = 0.22 + (i % 3) * 0.06;
        const px0 = 24 + sr() * 18, py0 = 198 - i * 3;
        rect(c, px0 + Math.sin(i * 0.7) * 3, py0, 3, 2, mix(P.wall, '#fff6e4', 0.6));
        rect(c, px0 + Math.sin(i * 0.7) * 3 + 2, py0 - 2, 2, 2, mix(P.wall, '#fff6e4', 0.6));
      }
      c.restore();
    }
    // 摊主
    tinyPerson(c, 54, 208, P, { coat: mix(P.woodDark, P.ink, 0.25), accent: mix(P.gold, P.cloth, 0.4), hat: true, h: 17 });
    // 摊上小灯
    lantern(c, 10, 182, 11, 13, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.7, string: 8, sway: wind ? 2 : 0, seed: 13 });
    lantern(c, 82, 184, 10, 12, P, { lit: lampOn, glowAmt: 0.5 + lamp * 0.65, string: 8, sway: wind ? 2 : 0, seed: 14 });
    // 摊边酒坛与竹筐
    jar(c, 98, 248, 15, 18, mix(P.wood, P.woodDark, 0.35), P.cloth, P, { seed: 5 });
    jar(c, 110, 250, 13, 15, mix(P.wood, P.woodDark, 0.45), P.cloth, P, { seed: 6 });
    pxEllipse(c, 102, 258, 10, 3, P.woodDeep, 1);
  })();

  // 街边竹筐/货担（x≈250-276，人物右侧）
  (function crates() {
    rect(c, 252, 228, 22, 16, mix(P.wood, P.woodDark, 0.35));
    rect(c, 252, 228, 22, 3, mix(P.wood, P.woodLight, 0.42));
    rect(c, 252, 228, 1, 16, P.woodDeep); rect(c, 273, 228, 1, 16, P.woodDeep);
    for (let i = 0; i < 4; i++) pxCircle(c, 256 + i * 5, 226, 2.4, i % 2 ? '#d9a04a' : '#c9883e', 1);
    pxEllipse(c, 262, 245, 13, 3, P.woodDeep, 1);
    // 竹篮
    pxEllipse(c, 280, 246, 9, 6, mix(P.woodLight, P.wood, 0.35), 1);
    rect(c, 270, 241, 20, 2, P.woodDark);
    for (let i = 0; i < 3; i++) rect(c, 273 + i * 4, 243, 1, 5, P.woodDark);
    if (snow) { rect(c, 251, 226, 24, 3, P.snow); pxEllipse(c, 280, 239, 8, 2, P.snow, 1); }
  })();

  // 街边行人（不进入人物站位核心）
  const walkers = [
    [74, 232, { coat: mix(P.inkSoft, P.woodDark, 0.3), accent: P.cloth, umbrella: rain, hat: true, h: 18, flip: true }],
    [238, 226, { coat: mix(P.foliageDark, P.ink, 0.3), accent: mix(P.gold, P.cloth, 0.4), umbrella: rain, hat: !rain, h: 17, bundle: true }],
    [316, 230, { coat: mix(P.clothDark, P.ink, 0.35), accent: P.gold, umbrella: rain, hat: true, h: 18, flip: true }],
    [30, 230, { coat: mix(P.stoneDark, P.ink, 0.35), accent: P.cloth, umbrella: rain, hat: true, h: 16 }],
  ];
  for (const [wx, wy, wo] of walkers) {
    tinyPerson(c, wx, wy, P, { ...wo, umbrellaCol: rain ? mix(P.clothDark, P.ink, 0.25) : P.clothDark });
  }
  // 行人脚下小影
  for (const [wx, wy] of walkers) { c.save(); c.globalAlpha = 0.26; pxEllipse(c, wx, wy, 8, 2, P.ink, 1); c.restore(); }

  /* ---------- 虹桥（右侧：自近岸街沿起坡，跨河上拱，落向对岸） ---------- */
  (function bridge() {
    const deckY = (x) => {
      if (x <= 300) return 202;
      if (x <= 372) return 202 - 36 * Math.sin(((x - 300) / 72) * Math.PI / 2);
      return 166 - 3 * Math.sin(Math.min(1, (x - 372) / 108) * Math.PI / 2);
    };
    const archTop = (x) => {
      const dx = (x - 388) / 58;
      if (Math.abs(dx) >= 1) return 204;
      return 204 - 26 * Math.sqrt(1 - dx * dx);
    };
    const bStone = mix(mix(P.stone, P.stoneDark, 0.18), P.warm, 0.16);
    const bDark = mix(P.stoneDark, P.stoneDeep, 0.42);
    const bLight = mix(bStone, '#fff4dc', 0.36);
    // 桥身
    for (let x = 300; x < 480; x += 2) {
      const top = Math.round(deckY(x + 1));
      const inArch = x > 328 && x < 448;
      const bot = inArch ? Math.round(archTop(x + 1)) : 206;
      if (bot <= top) continue;
      rect(c, x, top, 2, bot - top, bStone);
      // 桥面石带
      rect(c, x, top, 2, 4, bLight);
      rect(c, x, top, 2, 1, '#f2e4c4');
      rect(c, x, top + 4, 2, 1, bDark);
      // 石缝（横向层 + 错缝）
      const idx = Math.round(x / 2);
      if (idx % 5 === 0) rect(c, x, top + 5, 2, Math.max(0, bot - top - 5), rgba(bDark, 0.62));
      if (idx % 3 === 1 && bot - top > 10) {
        for (let yy = top + 10 + (idx % 2) * 5; yy < bot - 3; yy += 11) rect(c, x, yy, 2, 1, rgba(bDark, 0.66));
      }
      if (idx % 4 === 2 && bot - top > 14) {
        for (let yy = top + 6; yy < bot - 4; yy += 2) if (bayer(x, yy) < 0.22) rect(c, x, yy, 2, 2, rgba(bDark, 0.42));
      }
      // 右半略暗
      if (x > 388) { c.save(); c.globalAlpha = 0.18; rect(c, x, top + 5, 2, bot - top - 5, '#0a1018'); c.restore(); }
      // 桥腹阴影
      rect(c, x, bot - 4, 2, 4, bDark);
      // 拱圈亮边
      if (inArch && bot < 204) {
        rect(c, x, bot - 5, 2, 2, '#e8d8b8');
        rect(c, x, bot - 3, 2, 3, bDark);
      }
      // 积雪
      if (snow) {
        rect(c, x, top - 3, 2, 4, P.snow);
        rect(c, x, top - 3, 2, 1, lt(P.snow, 0.4));
        if (bot - top > 6) rect(c, x, top + 3, 2, 1, mix(P.snow, bStone, 0.35));
      }
    }
    // 拱洞内暗部（水面上方）
    for (let x = 330; x < 446; x += 2) {
      const at = Math.round(archTop(x + 1));
      if (at < 202) {
        for (let yy = at + 3; yy < 204; yy += 2) {
          if (bayer(x, yy) < 0.66 - (yy - at) * 0.025) rect(c, x, yy, 2, 2, rgba('#060c16', 0.52));
        }
      }
    }
    // 桥身投在水面的暗影
    for (let x = 300; x < 480; x += 2) {
      c.save(); c.globalAlpha = 0.3;
      rect(c, x, 206, 2, 4 + Math.round(2 * Math.sin(x * 0.2)), '#060c16');
      c.restore();
    }
    // 桥栏
    const posts = [304, 338, 372, 406, 440, 472];
    for (let x = 300; x < 480; x += 2) {
      const y = Math.round(deckY(x + 1));
      rect(c, x, y - 12, 2, 3, P.woodDark);
      rect(c, x, y - 12, 2, 1, mix(P.woodDark, P.woodLight, 0.6));
      if ((x >> 1) % 5 === 0) rect(c, x, y - 9, 2, 9, P.woodDark);
    }
    for (const x of posts) {
      const y = Math.round(deckY(x));
      rect(c, x - 2, y - 18, 5, 20, P.woodDark);
      rect(c, x - 2, y - 18, 5, 2, mix(P.woodDark, P.woodLight, 0.6));
      rect(c, x - 2, y - 18, 1, 20, mix(P.woodDark, P.woodLight, 0.35));
      rect(c, x - 3, y - 21, 7, 3, P.woodDark);
      rect(c, x - 3, y - 21, 7, 1, mix(P.woodDark, P.woodLight, 0.5));
      px(c, x, y - 23, P.gold, 2);
      if (snow) { rect(c, x - 3, y - 22, 7, 2, P.snow); }
      // 望柱灯笼（近岸端的柱子只作柱头）
      if (x !== 304) {
        rect(c, x + 3, y - 20, 8, 2, P.woodDark);
        rect(c, x + 9, y - 18, 2, 4, P.woodDark);
        lantern(c, x + 10, y - 13, 11, 13, P, { lit: lampOn, glowAmt: 0.5 + lamp * 0.85, string: 3, sway: wind ? 2 : 0, seed: x });
      }
    }
    // 桥上行人
    const ppl = [
      [322, { coat: mix(P.inkSoft, P.woodDark, 0.2), accent: P.gold, hat: true, h: 17, flip: true }],
      [352, { coat: mix(P.clothDark, P.ink, 0.25), accent: P.gold, hat: true, h: 16, umbrella: rain }],
      [386, { coat: mix(P.foliageDark, P.ink, 0.3), accent: P.cloth, hat: true, h: 18, flip: true }],
      [418, { coat: mix(P.inkSoft, P.ink, 0.3), accent: mix(P.gold, P.cloth, 0.4), hat: !rain, h: 17, umbrella: rain }],
      [452, { coat: mix(P.stoneDark, P.ink, 0.3), accent: P.cloth, hat: true, h: 16, flip: true }],
    ];
    for (const [x, wo] of ppl) {
      const y = Math.round(deckY(x));
      c.save(); c.globalAlpha = 0.28; pxEllipse(c, x, y + 1, 7, 2, P.ink, 1); c.restore();
      tinyPerson(c, x, y, P, { ...wo, umbrellaCol: rain ? mix(P.clothDark, P.ink, 0.2) : P.clothDark });
    }
    // 桥灯倒影（右下近水）
    if (lampOn) {
      for (const x of [348, 382, 416, 450, 476]) {
        reflection(c, x, 210 + (x % 3) * 3, 262 - (x % 5) * 4, mix(P.lit, '#ffd27a', 0.25), { width: 9, alpha: 0.52 * lamp + 0.12, seed: x + 5, amp: 2.6 });
      }
    }
  })();

  // 近岸河沿石壁（x≈330-346，向下延伸）
  (function quayFace() {
    const x0 = 330;
    rect(c, x0, 204, 14, 66, mix(mix(P.stoneDark, P.stoneDeep, 0.25), P.warm, 0.12));
    rect(c, x0, 204, 14, 5, mix(P.stone, P.stoneDark, 0.2));
    rect(c, x0, 204, 14, 2, mix(P.stone, '#fff4dc', 0.32));
    rect(c, x0, 209, 14, 2, P.stoneDeep);
    for (let yy = 210; yy < 270; yy += 10) {
      rect(c, x0, yy, 14, 1, P.stoneDeep);
      rect(c, x0 + 2 + ((yy / 10) % 2) * 6, yy, 1, 10, P.stoneDeep);
      rect(c, x0 + 1, yy + 1, 1, 8, rgba(P.stone, 0.25));
    }
    for (let x = 0; x < 14; x += 2) {
      for (let yy = 208; yy < 270; yy += 2) {
        if (bayer(x + x0, yy) < 0.3) rect(c, x0 + x, yy, 2, 2, mix(P.stoneDeep, '#081420', 0.4));
      }
    }
    if (snow) { rect(c, x0, 202, 16, 4, P.snow); for (let yy = 214; yy < 260; yy += 16) rect(c, x0 + 2, yy, 8, 2, mix(P.snow, P.stoneDark, 0.35)); }
    if (rain) {
      for (let yy = 214; yy < 262; yy += 12) { c.save(); c.globalAlpha = 0.3; rect(c, x0 + 2, yy, 2, 8, P.waterHi); rect(c, x0 + 7, yy + 4, 2, 7, P.waterHi); c.restore(); }
    }
  })();

  // 街边小草/苔（近景细节）
  if (!snow) {
    for (const gx of [104, 124, 246, 272, 334]) grassTuft(c, gx, 268, 8, P, { seed: gx, wind: wind ? 1 : 0 });
  }

  /* ---------- 天气覆盖 ---------- */
  if (rain) {
    drawRain(c, env, { strength: 1.25 });
    // 街面雨点溅花
    const rr = rng(505);
    for (let i = 0; i < 26; i++) {
      const x = rr() * 340, y = 212 + rr() * 52;
      c.save(); c.globalAlpha = 0.42 + rr() * 0.2;
      rect(c, x - 2, y, 5, 1, P.waterHi); rect(c, x, y - 2, 1, 2, P.waterHi); rect(c, x + 2, y - 1, 1, 1, P.waterHi);
      c.restore();
    }
  }
  if (snow) drawSnow(c, env, { strength: 1.1 });
  if (wind) {
    drawWindMotes(c, env, { count: 20, seed: 77, y0: 60, y1: 256, colors: ['#c98a4a', '#a8653c', '#8a9a60', '#d9b06a', '#b5442c'] });
  }
  // 夜晚压暗四角（不压主体）
  if (night) {
    for (let y = 0; y < 26; y += 2) {
      c.save(); c.globalAlpha = 0.2 * (1 - y / 26); rect(c, 0, y, W, 2, '#060a12'); c.restore();
    }
  }
}
/* ==========================================================================
 * 场景三 · 演武场
 * 人物站位：x≈130-200, 脚底 y≈236，立于场中青石板上
 * 地标：白墙黛瓦、木人桩、朱漆大鼓、兵器架、旗幡、老树与红枫
 * ========================================================================== */
function drawTraining(c, env) {
  const { P, night, dusk, morning, noon, snow, rain, wind, lamp, lampOn } = env;

  /* ---------- 天空 ---------- */
  drawSky(c, P.sky, 158);
  if (night) stars(c, 100, 52, P.star, 100, { ex: [272, 48, 32] });
  if (dusk && !rain && !snow) stars(c, 16, 53, P.star, 62, { bright: 0.6 });
  if (!rain) {
    if (night) drawMoon(c, 272, 48, 16, P, { halo: 3.1, haloA: 0.44, veil: P.cloud });
    else if (morning) drawSun(c, 250, 106, 12, P, 'morning');
    else if (noon) drawSun(c, 298, 32, 9, P, 'noon');
    else drawSun(c, 262, 114, 17, P, 'dusk');
  } else {
    if (night) glow(c, 272, 48, 46, P.moonHalo, 0.22, 2.0);
    else glow(c, 262, 108, 74, P.skyGlow, 0.22, 2.0);
  }
  // 云
  if (rain) {
    for (let i = 0; i < 6; i++) cloud(c, 14 + i * 82, 8 + (i % 2) * 12, 86 + (i % 3) * 18, 28, P.cloud, P.cloudShade, 40 + i, 0.92, { bumps: 4 });
  } else if (snow) {
    for (let i = 0; i < 5; i++) cloud(c, 30 + i * 94, 18 + (i % 2) * 12, 82 + (i % 2) * 24, 24, P.cloud, P.cloudShade, 50 + i, 0.85);
  } else if (dusk) {
    cloud(c, 30, 52, 100, 20, P.cloud, P.cloudShade, 61, 0.86, { bumps: 4 });
    cloud(c, 150, 32, 88, 16, P.cloud, P.cloudShade, 62, 0.74);
    cloud(c, 286, 82, 100, 17, mix(P.cloud, P.skyGlow, 0.35), P.cloudShade, 63, 0.7, { bumps: 4 });
    cloud(c, 390, 96, 82, 12, mix(P.cloud, P.skyGlow, 0.5), P.cloudShade, 64, 0.55);
  } else if (morning) {
    cloud(c, 42, 48, 84, 17, P.cloud, P.cloudShade, 65, 0.82);
    cloud(c, 158, 68, 78, 14, mix(P.cloud, P.skyGlow, 0.35), P.cloudShade, 66, 0.72);
    cloud(c, 330, 40, 84, 16, P.cloud, P.cloudShade, 67, 0.72);
    cloud(c, 420, 74, 62, 11, mix(P.cloud, P.skyGlow, 0.4), P.cloudShade, 68, 0.6);
  } else if (noon) {
    cloud(c, 32, 34, 98, 20, P.cloud, P.cloudShade, 69, 0.9, { bumps: 4 });
    cloud(c, 170, 22, 80, 16, P.cloud, P.cloudShade, 70, 0.82);
    cloud(c, 360, 44, 86, 16, P.cloud, P.cloudShade, 71, 0.8);
    cloud(c, 436, 70, 56, 11, mix(P.cloud, P.skyGlow, 0.3), P.cloudShade, 72, 0.62);
  } else {
    cloud(c, 24, 44, 114, 13, P.cloud, P.cloudShade, 73, 0.84, { bumps: 4 });
    cloud(c, 156, 26, 104, 12, P.cloud, P.cloudShade, 74, 0.74, { bumps: 4 });
    cloud(c, 310, 62, 106, 12, P.cloud, P.cloudShade, 75, 0.62, { bumps: 4 });
  }
  // 飞鸟
  if (!rain && !snow && (morning || noon || dusk)) {
    birds(c, [[182, 62, 1], [196, 56, 0.9], [212, 66, 0.8], [152, 76, 0.7]], rgba(P.ink, 0.55));
  }
  if (night) birds(c, [[340, 44, 0.8], [356, 38, 0.7]], rgba('#0a1018', 0.8));

  /* ---------- 远山 ---------- */
  ridge(c, 0, 480, 138, 42, 231, P.hillFar, { freq: 0.62, rim: mix(P.hillFar, P.skyGlow, 0.5), rimA: 0.55, snow: snow ? P.snow : null, snowA: 0.5 });
  mist(c, 118, 22, mix(P.hillFar, P.cloud, 0.55), 0.42, 25, 0, 480);
  ridge(c, 0, 480, 148, 26, 233, P.hillMid, { freq: 1.0, rim: mix(P.hillMid, P.skyGlow, 0.45), snow: snow ? P.snow : null, snowA: 0.68 });
  mist(c, 134, 18, mix(P.hillMid, P.cloud, 0.5), 0.44, 27, 0, 480);
  ridge(c, 0, 480, 158, 14, 235, P.hillNear, { freq: 1.4 });

  // 围墙
  const wallCol = mix(P.wall, P.stone, 0.28);
  const wallShade = mix(P.wallShade, P.stoneDark, 0.3);
  // 墙后树冠
  const bgTree = { dark: mix(P.foliageDark, P.hillMid, 0.35), mid: mix(P.foliage, P.hillMid, 0.3), light: mix(P.foliageLight, P.hillFar, 0.3) };
  for (const [tx, ty, tw, th] of [[118, 160, 34, 22], [236, 158, 30, 18], [300, 160, 26, 16], [478, 158, 34, 24]]) {
    pxEllipse(c, tx, ty - th * 0.4, tw, th * 0.7, bgTree.dark, 1);
    pxEllipse(c, tx - tw * 0.2, ty - th * 0.62, tw * 0.68, th * 0.5, bgTree.mid, 1);
    pxEllipse(c, tx - tw * 0.32, ty - th * 0.82, tw * 0.4, th * 0.28, bgTree.light, 1);
    if (snow) pxEllipse(c, tx - tw * 0.1, ty - th * 1.05, tw * 0.62, 2.5, P.snow, 1);
  }

  // 墙体
  rect(c, 0, 158, 480, 46, wallCol);
  // 墙面明暗与斑驳
  for (let yy = 158; yy < 204; yy += 2) {
    for (let xx = 0; xx < 480; xx += 2) {
      const f = (yy - 158) / 46;
      if (bayer(xx, yy) < 0.18 + f * 0.28) rect(c, xx, yy, 2, 2, wallShade);
    }
  }
  const wr = rng(66);
  for (let i = 0; i < 26; i++) {
    const xx = wr() * 470, yy = 164 + wr() * 30;
    c.save(); c.globalAlpha = 0.18 + wr() * 0.14;
    rect(c, xx, yy, 8 + wr() * 22, 2 + (wr() < 0.4 ? 2 : 0), wr() < 0.5 ? wallShade : mix(P.foliageDark, P.stoneDark, 0.4));
    c.restore();
  }
  // 墙脚石基
  rect(c, 0, 194, 480, 10, mix(P.stoneDark, P.stoneDeep, 0.35));
  rect(c, 0, 194, 480, 2, P.stoneDark);
  for (let x = 4; x < 480; x += 26) {
    rect(c, x, 196, 1, 8, P.stoneDeep);
    rect(c, x + 1, 196, 1, 8, rgba(P.stone, 0.25));
  }
  for (let x = 0; x < 480; x += 2) {
    for (let yy = 196; yy < 204; yy += 2) if (bayer(x, yy) < 0.35) rect(c, x, yy, 2, 2, mix(P.stoneDeep, P.foliageDark, 0.3));
  }
  // 压顶瓦
  rect(c, 0, 148, 480, 10, P.roofDark);
  for (let x = 0; x < 480; x += 6) {
    rect(c, x, 147, 6, 4, P.roof);
    rect(c, x, 147, 6, 1, P.roofLight);
    rect(c, x + 4, 150, 2, 3, P.roofDark);
    rect(c, x, 154, 6, 2, P.roofDark);
  }
  rect(c, 0, 156, 480, 2, rgba(P.ink, 0.45));
  if (snow) {
    for (let x = 0; x < 480; x += 6) {
      const cap = 3 + ((x / 6) % 3 === 0 ? 2 : 0);
      rect(c, x, 146 - cap + 1, 6, cap + 2, P.snow);
      rect(c, x, 146 - cap + 1, 6, 1, lt(P.snow, 0.4));
    }
  }

  /* ---------- 场地地面 ---------- */
  const dirtTop = mix(P.dirt, P.stone, 0.32);
  const dirtMid = mix(P.dirt, P.dirtDark, 0.42);
  const dirtBot = mix(P.dirtDark, P.stoneDeep, 0.35);
  const gcols = [dirtTop, mix(dirtTop, dirtMid, 0.5), dirtMid, mix(dirtMid, dirtBot, 0.55), dirtBot];
  for (let y = 200; y < 270; y += 2) {
    const f = (y - 200) / 68;
    const pp = Math.min(gcols.length - 1.001, Math.max(0, f * (gcols.length - 1)));
    const gi = Math.floor(pp), gf = pp - gi;
    for (let x = 0; x < 480; x += 2) {
      rect(c, x, y, 2, 2, gf > bayer(x, y) ? gcols[gi + 1] : gcols[gi]);
    }
  }
  // 墙根阴影
  for (let y = 202; y < 218; y += 2) {
    for (let x = 0; x < 480; x += 2) {
      if (bayer(x, y) < (218 - y) / 40) rect(c, x, y, 2, 2, rgba(P.ink, 0.28));
    }
  }
  // 地面纹理：碎石、扫痕、草
  const gr = rng(77);
  for (let i = 0; i < 60; i++) {
    const xx = gr() * 480, yy = 208 + gr() * 58;
    c.save(); c.globalAlpha = 0.3 + gr() * 0.3;
    rect(c, xx, yy, 3 + gr() * 7, 1, gr() < 0.5 ? P.dirtDark : mix(P.dirt, '#fff4dc', 0.3));
    if (gr() < 0.3) px(c, xx + 4, yy - 1, P.stoneDark, 2);
    c.restore();
  }
  for (let i = 0; i < 14; i++) {
    const xx = 8 + gr() * 460, yy = 214 + gr() * 50;
    c.save(); c.globalAlpha = 0.3;
    pxEllipse(c, xx, yy, 6 + gr() * 10, 1.6 + gr() * 1.4, P.stoneDark, 1);
    c.restore();
  }
  // 草
  for (const [gx, gy, gh] of [[8, 226, 7], [26, 242, 6], [88, 218, 6], [104, 260, 8], [244, 218, 6], [478, 240, 8], [462, 262, 7], [352, 264, 6]]) {
    grassTuft(c, gx, gy, gh, P, { seed: gx, wind: wind ? 1 : 0 });
  }
  // 月夜冷光轻扫场地，避免夜场过暗
  if (night) glow(c, 236, 168, 216, '#9ab2d2', 0.11, 2.0);

  /* ---------- 人物站立的青石板台 ---------- */
  (function platform() {
    const x0 = 102, x1 = 240, y0 = 228, y1 = 258;
    // 台沿浅影（贴着地面，不做成悬空的台子）
    c.save(); c.globalAlpha = 0.22; rect(c, x0 + 2, y1, x1 - x0 - 4, 3, P.ink); c.restore();
    rect(c, x0, y0, x1 - x0, y1 - y0, mix(P.stone, P.stoneDark, 0.42));
    // 石板：三行
    const rows = [y0, y0 + 10, y0 + 21, y1];
    for (let r = 0; r < 3; r++) {
      const ya = rows[r], yb = rows[r + 1];
      rect(c, x0, ya, x1 - x0, 1, mix(P.stoneDark, P.stoneDeep, 0.5));
      rect(c, x0, ya + 1, x1 - x0, 1, rgba(mix(P.stone, '#fff4dc', 0.3), 0.5));
      const off = r % 2 ? 22 : 0;
      for (let xx = x0 + 14 + off; xx < x1 - 4; xx += 34) {
        rect(c, xx, ya + 1, 1, yb - ya - 1, mix(P.stoneDark, P.stoneDeep, 0.5));
        rect(c, xx + 1, ya + 2, 1, yb - ya - 3, rgba(mix(P.stone, '#fff4dc', 0.3), 0.35));
      }
    }
    // 台边（压进土里：只在脚下铺石，不做硬边）
    rect(c, x0, y0, x1 - x0, 2, mix(P.stone, '#fff4dc', 0.34));
    rect(c, x0, y1 - 2, x1 - x0, 2, mix(P.stoneDark, P.stoneDeep, 0.42));
    rect(c, x0, y0, 1, y1 - y0, rgba(P.stoneDeep, 0.62));
    rect(c, x1 - 1, y0, 1, y1 - y0, rgba(P.stoneDeep, 0.62));
    // 四角与边缘让土、草漫上来
    for (const [tx, ty, rx, ry] of [[x0 + 1, y0 + 6, 6, 2.4], [x1 - 3, y0 + 12, 7, 2.6], [x0 + 4, y1 - 1, 9, 2.6], [x1 - 8, y1 - 1, 10, 2.8], [x0 + 40, y1 - 1, 8, 2], [x1 - 44, y1 - 1, 9, 2.2]]) {
      pxEllipse(c, tx, ty, rx, ry, mix(P.dirt, P.dirtDark, 0.45), 1);
    }
    grassTuft(c, x0 + 1, y0 + 7, 5, P, { seed: 7, wind: wind ? 1 : 0 });
    grassTuft(c, x1 - 2, y0 + 14, 6, P, { seed: 9, wind: wind ? 1 : 0 });
    // 石纹与苔
    const r = rng(81);
    for (let i = 0; i < 8; i++) {
      const xx = x0 + 10 + r() * (x1 - x0 - 30), yy = y0 + 4 + r() * 22;
      c.save(); c.globalAlpha = 0.4;
      rect(c, xx, yy, 6 + r() * 14, 1, P.stoneDeep);
      c.restore();
    }
    for (let i = 0; i < 5; i++) {
      const xx = x0 + 4 + r() * 20 + (i % 2) * 108, yy = y0 + 4 + r() * 22;
      c.save(); c.globalAlpha = 0.55;
      pxEllipse(c, xx, yy, 4 + r() * 4, 1.6, P.foliageDark, 1);
      c.restore();
    }
    if (snow) {
      for (let x = x0; x < x1; x += 2) {
        const hgt = 2 + Math.round(2 * Math.sin(x * 0.2) + 1);
        if (x < x0 + 26 || x > x1 - 26 || bayer(x, 230) < 0.5) rect(c, x, y0 - hgt, 2, hgt + 2, P.snow);
      }
      for (let x = x0; x < x1; x += 2) if (bayer(x, y1) < 0.55) rect(c, x, y1 - 2, 2, 3, P.snow);
    }
    if (rain) {
      // 湿石板反光
      const rr = rng(83);
      for (let i = 0; i < 14; i++) {
        c.save(); c.globalAlpha = 0.22 + rr() * 0.2;
        rect(c, x0 + 4 + rr() * (x1 - x0 - 24), y0 + 4 + rr() * 24, 8 + rr() * 18, 1, P.waterHi);
        c.restore();
      }
    }
    // 天光/灯光
    if (lampOn) glow(c, 198, 242, 94, P.warm, 0.27 * lamp, 2, 1.5, 0.55);
  })();

  /* ---------- 左侧：老槐与兵器架 ---------- */
  // 老槐（左上）
  leafTree(c, 34, 208, 150, P, {
    seed: 13, trunkW: 14, lean: 12, rx: 56, ry: 32, cyFrac: 0.7,
    colors: { dark: mix(P.foliageDark, '#26382e', 0.15), mid: mix(P.foliage, P.woodDark, 0.12), light: mix(P.foliageLight, P.gold, 0.2) },
    snow, wind: wind ? 1 : 0,
  });
  // 树影
  c.save(); c.globalAlpha = 0.22; pxEllipse(c, 62, 214, 44, 7, P.ink, 1); c.restore();

  // 兵器架
  (function weaponRack() {
    const x0 = 42, x1 = 94, top = 180, base = 234;
    // 架身
    rect(c, x0, top, 5, base - top, P.woodDark);
    rect(c, x1 - 5, top, 5, base - top, P.woodDark);
    rect(c, x0, top, 5, 2, mix(P.woodDark, P.woodLight, 0.5));
    rect(c, x1 - 5, top, 5, 2, mix(P.woodDark, P.woodLight, 0.5));
    rect(c, x0, top + 8, x1 - x0, 4, P.woodDark);
    rect(c, x0, top + 8, x1 - x0, 1, mix(P.wood, P.woodLight, 0.42));
    rect(c, x0, base - 6, x1 - x0, 4, P.woodDark);
    rect(c, x0, base - 6, x1 - x0, 1, mix(P.wood, P.woodLight, 0.4));
    // 长枪（三杆）
    for (let i = 0; i < 3; i++) {
      const sx = x0 + 12 + i * 12, lean = i === 1 ? 2 : 0;
      rect(c, sx, top - 26 + i * 3, 2, base - top + 22, mix(P.wood, P.woodDark, 0.3));
      rect(c, sx, top - 26 + i * 3, 1, base - top + 22, mix(P.wood, P.woodLight, 0.42));
      // 枪头
      fillPoly(c, [[sx - 2, top - 26 + i * 3], [sx + 1, top - 38 + i * 3], [sx + 4, top - 26 + i * 3]], mix(P.stone, '#e8eef0', 0.35));
      rect(c, sx + 1, top - 38 + i * 3, 1, 12 + 0, '#e8eef0');
      rect(c, sx - 2, top - 26 + i * 3, 6, 2, P.gold);
      // 红缨
      rect(c, sx - 3, top - 24 + i * 3, 8, 3, P.cloth);
      rect(c, sx - 2, top - 21 + i * 3, 2, 4, P.clothDark);
      rect(c, sx + 3, top - 21 + i * 3, 2, 5, P.cloth);
    }
    // 挂剑（两把）
    for (let i = 0; i < 2; i++) {
      const sx = x0 + 50 + i * 10;
      rect(c, sx, top - 8, 3, 30, mix(P.stoneDark, P.ink, 0.35));
      rect(c, sx, top - 8, 1, 30, mix(P.stone, '#e8eef0', 0.4));
      rect(c, sx - 3, top + 2, 9, 2, P.gold);
      rect(c, sx + 1, top - 14, 2, 7, P.woodDark);
      rect(c, sx - 1, top - 16, 6, 2, P.gold);
      rect(c, sx + 1, top - 18, 2, 2, P.cloth);
      // 剑穗
      rect(c, sx + 1, top - 22, 1, 5, P.cloth);
    }
    // 架脚石
    rect(c, x0 - 3, base - 2, 11, 4, P.stoneDark);
    rect(c, x1 - 8, base - 2, 11, 4, P.stoneDark);
    if (snow) {
      rect(c, x0, top, x1 - x0, 2, P.snow);
      for (let i = 0; i < 3; i++) rect(c, x0 + 10 + i * 12, top - 30 + i * 3, 6, 2, P.snow);
    }
    // 影
    c.save(); c.globalAlpha = 0.24; pxEllipse(c, 68, 238, 34, 5, P.ink, 1); c.restore();
  })();

  // 兵器架旁的小石锁
  (function stoneLock(x, y, s) {
    rect(c, x - 9 * s, y - 8 * s, 18 * s, 8 * s, P.stoneDark);
    rect(c, x - 9 * s, y - 8 * s, 18 * s, 2 * s, P.stone);
    rect(c, x - 4 * s, y - 12 * s, 8 * s, 5 * s, P.stoneDark);
    rect(c, x - 4 * s, y - 12 * s, 8 * s, 2 * s, P.stone);
    rect(c, x - 7 * s, y - 6 * s, 4 * s, 2 * s, P.stoneDeep);
    if (snow) { rect(c, x - 9 * s, y - 10 * s, 18 * s, 2 * s, P.snow); rect(c, x - 4 * s, y - 14 * s, 8 * s, 2 * s, P.snow); }
  })(104, 250, 0.7);

  /* ---------- 右侧：木人桩、门楼、火盆、大鼓、旗、红枫 ---------- */
  // 门楼（在墙上）
  (function gate() {
    const gx = 310, gw = 56;
    // 门洞
    rect(c, gx, 162, gw, 40, mix(P.ink, P.woodDark, 0.35));
    // 门板
    rect(c, gx + 4, 166, gw - 8, 36, mix(P.clothDark, P.woodDark, 0.5));
    rect(c, gx + 4, 166, 2, 36, P.woodDark);
    rect(c, gx + gw - 6, 166, 2, 36, P.woodDark);
    rect(c, gx + gw / 2 - 1, 166, 2, 36, P.woodDeep);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        const sx = gx + 9 + col * 7 + (col > 2 ? 4 : 0);
        const sy = 171 + row * 8;
        pxCircle(c, sx, sy, 1.2, mix(P.gold, P.woodDark, 0.35), 1);
        px(c, sx - 1, sy - 1, P.gold, 1);
      }
    }
    // 门环
    pxCircle(c, gx + 22, 188, 4, P.gold, 1);
    pxCircle(c, gx + 22, 188, 2.2, mix(P.ink, P.woodDark, 0.3), 1);
    pxCircle(c, gx + 34, 188, 4, P.gold, 1);
    pxCircle(c, gx + 34, 188, 2.2, mix(P.ink, P.woodDark, 0.3), 1);
    // 门框柱
    pillar(c, gx - 6, 162, 204, 7, P, { color: P.woodDark });
    pillar(c, gx + gw - 1, 162, 204, 7, P, { color: P.woodDark });
    // 春联
    rect(c, gx - 4, 168, 3, 28, P.cloth);
    rect(c, gx - 4, 168, 1, 28, mix(P.cloth, P.gold, 0.4));
    rect(c, gx + gw + 2, 168, 3, 28, P.cloth);
    rect(c, gx + gw + 2, 168, 1, 28, mix(P.cloth, P.gold, 0.4));
    for (let i = 0; i < 4; i++) { rect(c, gx - 3, 172 + i * 6, 1, 3, P.gold); rect(c, gx + gw + 3, 172 + i * 6, 1, 3, P.gold); }
    // 门楼瓦顶
    tiledRoof(c, gx + gw / 2, 146, 82, 18, P, {
      snowCap: snow, ornament: true, jewel: P.gold, tipLift: 7, ridgeFrac: 0.56,
      rim: night || dusk ? P.warm : null,
    });
    // 檐下阴影
    c.save(); c.globalAlpha = 0.32; rect(c, gx - 6, 164, gw + 12, 5, P.ink); c.restore();
    // 门灯
    lantern(c, gx - 8, 174, 10, 12, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.72, string: 4, sway: wind ? 1 : 0, seed: 21 });
    lantern(c, gx + gw + 8, 174, 10, 12, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.72, string: 4, sway: wind ? 1 : 0, seed: 22 });
  })();

  // 木人桩
  (function dummy() {
    const x = 286, baseY = 238;
    // 底座
    c.save(); c.globalAlpha = 0.26; pxEllipse(c, x + 6, baseY + 2, 20, 5, P.ink, 1); c.restore();
    fillPoly(c, [[x - 14, baseY], [x + 16, baseY], [x + 10, baseY - 8], [x - 8, baseY - 8]], P.woodDark);
    rect(c, x - 14, baseY - 2, 30, 3, mix(P.wood, P.woodDark, 0.35));
    // 桩身
    rect(c, x - 6, 186, 13, 48, mix(P.wood, P.woodDark, 0.28));
    rect(c, x - 6, 186, 3, 48, mix(P.wood, P.woodLight, 0.48));
    rect(c, x + 4, 186, 3, 48, P.woodDark);
    // 桩头
    rect(c, x - 7, 180, 15, 7, mix(P.wood, P.woodDark, 0.2));
    rect(c, x - 7, 180, 15, 2, mix(P.wood, P.woodLight, 0.5));
    // 三臂
    rect(c, x - 24, 194, 22, 5, mix(P.wood, P.woodDark, 0.25));
    rect(c, x - 24, 194, 22, 2, mix(P.wood, P.woodLight, 0.45));
    rect(c, x - 25, 192, 4, 9, P.woodDark);
    rect(c, x + 7, 202, 22, 5, mix(P.wood, P.woodDark, 0.25));
    rect(c, x + 7, 202, 22, 2, mix(P.wood, P.woodLight, 0.45));
    rect(c, x + 26, 200, 4, 9, P.woodDark);
    rect(c, x - 12, 216, 18, 5, mix(P.wood, P.woodDark, 0.3));
    rect(c, x - 12, 216, 18, 2, mix(P.wood, P.woodLight, 0.4));
    // 红布条
    rect(c, x - 6, 198, 13, 3, P.cloth);
    rect(c, x - 6, 198, 13, 1, mix(P.cloth, P.gold, 0.35));
    rect(c, x + 5, 200, 2, 8, P.clothDark);
    // 绳圈
    rect(c, x - 7, 210, 15, 2, mix(P.wall, P.wood, 0.35));
    if (snow) {
      rect(c, x - 7, 179, 15, 3, P.snow);
      rect(c, x - 24, 193, 22, 2, P.snow);
      rect(c, x + 7, 201, 22, 2, P.snow);
      rect(c, x - 14, baseY - 3, 30, 3, P.snow);
    }
  })();

  // 火盆
  brazier(c, 378, 238, P, { lit: lampOn || morning, glowAmt: 0.6 + lamp * 0.6, s: 1.05 });

  // 大鼓
  (function drum() {
    const cx = 428, cy = 204;
    c.save(); c.globalAlpha = 0.3; pxEllipse(c, cx, 240, 34, 6, P.ink, 1); c.restore();
    // 鼓架
    rect(c, cx - 26, 214, 6, 28, P.woodDark); rect(c, cx - 26, 214, 2, 28, mix(P.wood, P.woodLight, 0.42));
    rect(c, cx + 22, 214, 6, 28, P.woodDark); rect(c, cx + 22, 214, 2, 28, mix(P.wood, P.woodLight, 0.42));
    rect(c, cx - 30, 238, 14, 4, P.woodDark); rect(c, cx + 20, 238, 14, 4, P.woodDark);
    fillPoly(c, [[cx - 26, 228], [cx + 26, 212], [cx + 26, 218], [cx - 26, 234]], P.woodDark);
    fillPoly(c, [[cx - 26, 228], [cx + 26, 212], [cx + 26, 214], [cx - 26, 230]], mix(P.wood, P.woodLight, 0.35));
    // 鼓身（侧面向右延伸）
    pxEllipse(c, cx + 6, cy, 26, 23, mix(P.clothDark, P.woodDark, 0.38), 1);
    pxEllipse(c, cx + 6, cy - 3, 24, 17, P.cloth, 1);
    pxEllipse(c, cx + 6, cy + 8, 22, 11, P.clothDark, 1);
    // 鼓面（朝左前）
    pxEllipse(c, cx - 8, cy, 17, 20, mix(P.gold, P.woodLight, 0.35), 1);
    pxEllipse(c, cx - 8, cy, 14, 17, mix(P.wall, '#f2e6c8', 0.5), 1);
    pxEllipse(c, cx - 9, cy - 3, 9, 11, mix(P.wall, '#fff8e6', 0.65), 1);
    // 鼓钉
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      pxCircle(c, cx - 8 + Math.cos(ang) * 15.2, cy + Math.sin(ang) * 18.2, 1.3, P.gold, 1);
    }
    // 鼓面朱砂纹
    pxCircle(c, cx - 8, cy, 5, rgba(P.cloth, 0.5), 1);
    pxCircle(c, cx - 8, cy, 2, rgba(P.cloth, 0.75), 1);
    // 鼓沿阴影
    c.save(); c.globalAlpha = 0.4; pxEllipse(c, cx + 20, cy + 4, 8, 16, P.ink, 1); c.restore();
    // 鼓槌
    line(c, cx + 18, 236, cx + 40, 224, P.woodDark, 2);
    line(c, cx + 18, 236, cx + 40, 224, mix(P.wood, P.woodLight, 0.4), 1);
    pxCircle(c, cx + 41, 223, 3, P.cloth, 1);
    if (snow) {
      pxEllipse(c, cx + 4, cy - 20, 22, 4, P.snow, 1);
      rect(c, cx - 26, 213, 6, 3, P.snow); rect(c, cx + 22, 213, 6, 3, P.snow);
    }
    if (lampOn) glow(c, cx - 8, cy, 42, P.warm, 0.2 * lamp, 2.0);
  })();

  // 红枫（右缘）
  leafTree(c, 466, 206, 140, P, {
    seed: 19, trunkW: 12, lean: -8, rx: 46, ry: 30, cyFrac: 0.68,
    colors: {
      dark: mix('#7e3a2c', P.foliageDark, 0.4),
      mid: mix('#b24a30', P.foliage, 0.2),
      light: mix('#dd7a3e', P.foliageLight, 0.25),
    },
    snow, wind: wind ? 1 : 0, leafDots: 40,
  });
  c.save(); c.globalAlpha = 0.22; pxEllipse(c, 458, 212, 30, 6, P.ink, 1); c.restore();

  // 大旗（鼓后、枫前）
  streamFlag(c, 392, 80, 200, 48, 29, P, { wind: wind ? 1.5 : 0, color: P.cloth, dark: P.clothDark, trim: P.gold, emblem: true, seed: 2 });
  streamFlag(c, 440, 90, 196, 40, 25, P, { wind: wind ? 1.4 : 0, color: mix(P.cloth, P.clothDark, 0.35), dark: P.clothDark, trim: P.gold, seed: 5 });

  // 灯杆（人物右侧，x≈250）
  (function lampPost() {
    const x = 250;
    c.save(); c.globalAlpha = 0.26; pxEllipse(c, x + 2, 236, 12, 4, P.ink, 1); c.restore();
    rect(c, x, 154, 4, 84, P.woodDark);
    rect(c, x, 154, 1, 84, mix(P.woodDark, P.woodLight, 0.45));
    rect(c, x - 3, 150, 10, 5, P.woodDark);
    rect(c, x - 3, 150, 10, 2, P.gold);
    px(c, x + 1, 146, P.gold, 3);
    // 挑杆
    rect(c, x + 3, 160, 16, 2, P.woodDark);
    rect(c, x + 15, 162, 2, 5, P.woodDark);
    lantern(c, x + 16, 168, 13, 15, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.82, string: 4, sway: wind ? 2 : 0, seed: 31 });
    // 柱脚石
    rect(c, x - 4, 234, 12, 5, P.stoneDark);
    rect(c, x - 4, 234, 12, 2, P.stone);
    if (snow) { rect(c, x - 2, 149, 8, 2, P.snow); rect(c, x - 1, 233, 6, 2, P.snow); }
  })();

  // 右侧石锁
  (function stoneLocks() {
    const x = 258, y = 250;
    c.save(); c.globalAlpha = 0.25; pxEllipse(c, x, y + 2, 24, 4, P.ink, 1); c.restore();
    // 石锁一
    rect(c, x - 14, y - 12, 22, 12, P.stoneDark);
    rect(c, x - 14, y - 12, 22, 3, P.stone);
    rect(c, x - 14, y - 12, 22, 1, mix(P.stone, '#fff4dc', 0.35));
    rect(c, x - 8, y - 18, 10, 7, P.stoneDark);
    rect(c, x - 8, y - 18, 10, 2, P.stone);
    rect(c, x - 8, y - 18, 10, 1, mix(P.stone, '#fff4dc', 0.35));
    rect(c, x - 11, y - 8, 5, 2, P.stoneDeep);
    // 石锁二
    rect(c, x + 12, y - 9, 16, 9, P.stoneDark);
    rect(c, x + 12, y - 9, 16, 2, P.stone);
    rect(c, x + 16, y - 14, 8, 6, P.stoneDark);
    rect(c, x + 16, y - 14, 8, 2, P.stone);
    if (snow) { rect(c, x - 14, y - 14, 22, 3, P.snow); rect(c, x - 8, y - 20, 10, 3, P.snow); rect(c, x + 12, y - 11, 16, 3, P.snow); }
  })();

  /* ---------- 天气覆盖 ---------- */
  if (rain) {
    drawRain(c, env, { strength: 1.2 });
    // 地面溅花
    const rr = rng(606);
    for (let i = 0; i < 24; i++) {
      const x = rr() * 470, y = 214 + rr() * 52;
      c.save(); c.globalAlpha = 0.4 + rr() * 0.2;
      rect(c, x - 2, y, 5, 1, P.waterHi); rect(c, x, y - 2, 1, 2, P.waterHi); rect(c, x + 2, y - 1, 1, 1, P.waterHi);
      c.restore();
    }
    // 水洼
    const rp = rng(607);
    for (let i = 0; i < 7; i++) {
      const x = 16 + rp() * 440, y = 220 + rp() * 40;
      c.save(); c.globalAlpha = 0.42;
      pxEllipse(c, x, y, 14 + rp() * 14, 3.4, mix(P.water, '#98a8ac', 0.4), 1);
      rect(c, x - 8, y - 2, 10, 1, P.waterHi);
      c.restore();
    }
  }
  if (snow) {
    // 地面积雪
    const rs = rng(608);
    for (let i = 0; i < 26; i++) {
      const x = 8 + rs() * 460, y = 216 + rs() * 46;
      pxEllipse(c, x, y, 10 + rs() * 20, 2.4 + rs() * 2, P.snow, 1);
    }
    for (let x = 0; x < 480; x += 2) if (bayer(x, 268) < 0.7) rect(c, x, 266 + (x % 3), 2, 2, P.snow);
    drawSnow(c, env, { strength: 1.15 });
  }
  if (wind) {
    drawWindMotes(c, env, { count: 26, seed: 91, y0: 40, y1: 252, colors: ['#c9563a', '#dd7a3e', '#a8653c', '#d9b06a', '#8a9a60'] });
  }
  if (night) {
    for (let y = 0; y < 24; y += 2) { c.save(); c.globalAlpha = 0.22 * (1 - y / 24); rect(c, 0, y, W, 2, '#060a12'); c.restore(); }
  }
}
/* ==========================================================================
 * 场景四 · 寒山竹林
 * 人物站位：x≈130-200, 脚底 y≈236，立于竹林石径上
 * 地标：层叠竹海、竹亭、飞瀑清潭、石灯笼、雾与月
 * ========================================================================== */
function drawBamboo(c, env) {
  const { P, night, dusk, morning, noon, snow, rain, wind, lamp, lampOn } = env;

  /* ---------- 天空 ---------- */
  drawSky(c, P.sky, 168);
  if (night) stars(c, 50, 321, P.star, 80, { ex: [242, 54, 34] });
  if (dusk && !rain && !snow) stars(c, 10, 322, P.star, 54, { bright: 0.55 });
  if (!rain) {
    if (night) drawMoon(c, 242, 54, 16, P, { halo: 3.2, haloA: 0.44, veil: P.cloud });
    else if (morning) drawSun(c, 244, 96, 11, P, 'morning');
    else if (noon) drawSun(c, 242, 32, 9, P, 'noon');
    else drawSun(c, 248, 112, 15, P, 'dusk');
  } else {
    if (night) glow(c, 242, 54, 46, P.moonHalo, 0.22, 2.0);
    else glow(c, 246, 104, 66, P.skyGlow, 0.22, 2.0);
  }
  // 云
  if (rain) {
    for (let i = 0; i < 5; i++) cloud(c, 70 + i * 70, 6 + (i % 2) * 12, 90 + (i % 3) * 18, 28, P.cloud, P.cloudShade, 40 + i, 0.9, { bumps: 4 });
  } else if (snow) {
    for (let i = 0; i < 4; i++) cloud(c, 100 + i * 76, 16 + (i % 2) * 12, 86 + (i % 2) * 20, 24, P.cloud, P.cloudShade, 50 + i, 0.82);
  } else if (dusk) {
    cloud(c, 112, 46, 96, 18, P.cloud, P.cloudShade, 61, 0.84, { bumps: 4 });
    cloud(c, 204, 28, 78, 14, P.cloud, P.cloudShade, 62, 0.72);
    cloud(c, 248, 96, 88, 14, mix(P.cloud, P.skyGlow, 0.4), P.cloudShade, 63, 0.68, { bumps: 4 });
  } else if (morning) {
    cloud(c, 110, 44, 84, 16, P.cloud, P.cloudShade, 65, 0.8);
    cloud(c, 206, 64, 78, 13, mix(P.cloud, P.skyGlow, 0.4), P.cloudShade, 66, 0.68);
  } else if (noon) {
    cloud(c, 104, 34, 92, 18, P.cloud, P.cloudShade, 69, 0.86, { bumps: 4 });
    cloud(c, 208, 20, 80, 15, P.cloud, P.cloudShade, 70, 0.8);
    cloud(c, 264, 70, 66, 12, mix(P.cloud, P.skyGlow, 0.3), P.cloudShade, 71, 0.62);
  } else {
    cloud(c, 96, 44, 108, 12, P.cloud, P.cloudShade, 73, 0.8, { bumps: 4 });
    cloud(c, 206, 26, 100, 12, P.cloud, P.cloudShade, 74, 0.7, { bumps: 4 });
    cloud(c, 250, 86, 86, 11, P.cloud, P.cloudShade, 75, 0.56, { bumps: 4 });
  }
  if (!rain && !snow && (morning || dusk)) {
    birds(c, [[206, 64, 0.9], [220, 58, 0.8], [236, 68, 0.7]], rgba(P.ink, 0.5));
  }

  /* ---------- 远山 ---------- */
  ridge(c, 0, 480, 150, 46, 331, P.hillFar, { freq: 0.62, rim: mix(P.hillFar, P.skyGlow, 0.5), rimA: 0.55, snow: snow ? P.snow : null, snowA: 0.5 });
  mist(c, 126, 24, mix(P.hillFar, P.cloud, 0.6), 0.46, 35, 0, 480);
  ridge(c, 0, 480, 162, 28, 333, P.hillMid, { freq: 1.0, rim: mix(P.hillMid, P.skyGlow, 0.45), snow: snow ? P.snow : null, snowA: 0.65 });
  mist(c, 150, 22, mix(P.hillMid, P.cloud, 0.55), 0.48, 37, 0, 480);
  ridge(c, 0, 480, 176, 16, 335, P.hillNear, { freq: 1.4 });
  mist(c, 166, 20, mix(P.hillNear, P.cloud, 0.55), 0.5, 39, 0, 480);

  const bcols = {
    dark: mix(P.foliageDark, '#1e3a30', 0.34),
    mid: mix(P.foliage, P.foliageDark, 0.28),
    light: mix(P.foliageLight, '#b6c98c', 0.3),
  };
  const hazy = {
    dark: mix(bcols.dark, P.hillFar, 0.74),
    mid: mix(bcols.mid, P.hillFar, 0.68),
    light: mix(bcols.light, P.hillFar, 0.62),
  };
  const half = {
    dark: mix(bcols.dark, P.hillMid, 0.4),
    mid: mix(bcols.mid, P.hillMid, 0.34),
    light: mix(bcols.light, P.hillMid, 0.28),
  };

  /* ---------- 远处雾中竹海（人物身后，低对比） ---------- */
  bambooGrove(c, 86, 328, 208, 28, P, {
    count: 10, seed: 301, cols: hazy, w: 3, leafScale: 0.82, minTop: 16, maxTop: 54,
    lean: wind ? -8 : 0, ampLean: 4, snow: false, farCol: mix(P.hillFar, P.cloud, 0.4),
  });
  mist(c, 150, 46, mix(P.cloud, P.hillFar, 0.38), 0.58, 41, 60, 360);
  mist(c, 184, 34, mix(P.cloud, P.hillFar, 0.45), 0.44, 42, 70, 360);
  if (snow) mist(c, 150, 34, P.snow, 0.24, 43, 60, 360);

  /* ---------- 右侧：山石飞瀑与清潭 ---------- */
  const rockCol = mix(P.stoneDark, P.foliageDark, 0.36);
  const rockHi = mix(P.stone, P.foliage, 0.35);
  // 崖石
  rock(c, 470, 192, 72, 86, P, { col: rockCol, hiCol: rockHi, seed: 41 });
  rock(c, 430, 188, 46, 56, P, { col: mix(rockCol, P.stoneDark, 0.3), hiCol: rockHi, seed: 43 });
  rock(c, 404, 198, 34, 34, P, { col: rockCol, hiCol: rockHi, seed: 45 });
  // 瀑口
  rect(c, 436, 110, 18, 8, mix(P.stoneDark, P.foliageDark, 0.4));
  // 瀑布
  (function waterfall() {
    const x0 = 436, x1 = 454, y0 = 112, y1 = 192;
    rect(c, x0, y0, x1 - x0, y1 - y0, mix(P.water, '#dfeeee', 0.5));
    const r = rng(47);
    for (let i = 0; i < 7; i++) {
      const xx = x0 + 1 + i * 2.4;
      for (let yy = y0 + (i % 2) * 3; yy < y1; yy += 4 + (i % 3)) {
        c.save(); c.globalAlpha = 0.35 + r() * 0.45;
        rect(c, xx + Math.sin(yy * 0.25 + i) * 0.8, yy, 1 + (i % 2), 3 + r() * 4, i % 3 === 0 ? '#f8fcfc' : mix(P.waterHi, '#ffffff', 0.5));
        c.restore();
      }
    }
    // 落水处水雾
    for (let i = 0; i < 7; i++) {
      c.save(); c.globalAlpha = 0.2 + i * 0.03;
      pxEllipse(c, 445 + (i - 3) * 5, 190 + (i % 2) * 2, 9 + i * 2, 4, '#eef6f4', 1);
      c.restore();
    }
    if (snow) {
      // 瀑边冰凌
      for (let i = 0; i < 4; i++) { rect(c, 434 + i * 5, 112, 2, 5 + (i % 2) * 4, mix(P.snow, P.waterHi, 0.4)); }
    }
    // 飞溅水花
    const r2 = rng(49);
    for (let i = 0; i < 16; i++) {
      c.save(); c.globalAlpha = 0.5 + r2() * 0.3;
      px(c, 434 + r2() * 24, 178 + r2() * 14, '#f4fbfa', 2);
      c.restore();
    }
  })();

  /* ---------- 地面与石径 ---------- */
  const gTop = mix(P.grass, P.dirtDark, 0.42);
  const gMid = mix(P.foliageDark, P.dirtDark, 0.42);
  const gDeep = mix(P.foliageDark, P.ink, 0.35);
  for (let y = 204; y < 270; y += 2) {
    const f = (y - 204) / 66;
    for (let x = 0; x < 480; x += 2) {
      const b = bayer(x, y);
      if (b < f * 0.55) rect(c, x, y, 2, 2, gMid);
      else if (b < f * 0.55 + 0.2) rect(c, x, y, 2, 2, gDeep);
      else rect(c, x, y, 2, 2, gTop);
    }
  }
  // 地面苔藓与草
  const gr = rng(55);
  for (let i = 0; i < 46; i++) {
    const xx = gr() * 480, yy = 210 + gr() * 56;
    c.save(); c.globalAlpha = 0.25 + gr() * 0.3;
    pxEllipse(c, xx, yy, 6 + gr() * 14, 1.8 + gr() * 2, gr() < 0.5 ? P.foliageDark : P.foliage, 1);
    c.restore();
  }
  // 石径
  const pathPts = [[104, 270], [112, 250], [120, 238], [126, 226], [150, 216], [182, 206], [206, 198], [222, 196], [240, 196], [238, 198], [232, 206], [232, 216], [236, 226], [246, 238], [250, 250], [258, 270]];
  fillPoly(c, pathPts, mix(P.dirt, P.stoneDark, 0.4));
  // 径面碎土与苔边
  for (let y = 198; y < 270; y += 2) {
    for (let x = 100; x < 262; x += 2) {
      // 粗略在径内：距中心线附近
      const cxx = 178 + (y - 236) * 0.16;
      const halfW = 44 + (y - 236) * 0.34 + (y > 250 ? 8 : 0);
      const inside = y > 236 ? Math.abs(x - (178 + (y - 236) * 0.14)) < halfW : false;
      if (!inside) continue;
      if (bayer(x, y) < 0.3) rect(c, x, y, 2, 2, mix(P.dirt, P.stone, 0.32));
      if (bayer(x + 3, y + 1) < 0.18) rect(c, x, y, 2, 2, mix(P.dirtDark, P.foliageDark, 0.4));
    }
  }
  // 踏石
  function stepStone(cx, cy, rx, ry, seed) {
    const r = rng(seed);
    c.save(); c.globalAlpha = 0.34; pxEllipse(c, cx + 2, cy + ry * 0.72, rx * 1.04, ry * 0.7, P.ink, 1); c.restore();
    pxEllipse(c, cx, cy, rx, ry, mix(P.stoneDark, P.stoneDeep, 0.25), 1);
    pxEllipse(c, cx, cy - 1.4, rx - 1.5, ry - 1.6, mix(P.stone, P.stoneDark, 0.42), 1);
    pxEllipse(c, cx - rx * 0.16, cy - 2.6, rx * 0.62, Math.max(1.4, ry * 0.38), mix(P.stone, '#fff4dc', 0.28), 1);
    // 石缝苔
    for (let i = 0; i < 2; i++) {
      c.save(); c.globalAlpha = 0.55;
      pxEllipse(c, cx + (r() - 0.5) * rx * 1.3, cy + ry * 0.5 + r() * 1.5, 4 + r() * 4, 1.2, P.foliageDark, 1);
      c.restore();
    }
    if (snow) pxEllipse(c, cx - 1, cy - 2.6, rx * 0.86, ry * 0.62, P.snow, 1);
    if (rain) {
      c.save(); c.globalAlpha = 0.32;
      rect(c, cx - rx * 0.5, cy - 1, rx * 0.7, 1, P.waterHi);
      rect(c, cx - rx * 0.2, cy + 1.5, rx * 0.45, 1, P.waterHi);
      c.restore();
    }
  }
  // 人物站位的踏石（保持干净平整）
  stepStone(142, 238, 24, 6, 1);
  stepStone(176, 239, 26, 7, 2);
  stepStone(210, 237, 23, 6, 3);
  stepStone(131, 251, 24, 7, 4);
  stepStone(164, 254, 28, 8, 5);
  stepStone(206, 252, 26, 7, 6);
  stepStone(142, 265, 27, 7, 7);
  stepStone(186, 266, 30, 8, 8);
  stepStone(232, 264, 25, 7, 9);
  stepStone(158, 226, 22, 5, 10);
  stepStone(190, 224, 22, 5, 11);
  stepStone(218, 219, 18, 4.4, 12);
  stepStone(198, 211, 18, 4.2, 13);
  stepStone(220, 203, 16, 4, 14);
  // 径边苔草
  for (const [gx, gy, gh] of [[112, 234, 8], [102, 250, 8], [120, 262, 7], [248, 246, 8], [258, 262, 8], [126, 222, 5], [236, 212, 5], [242, 230, 7]]) {
    grassTuft(c, gx, gy, gh, P, { seed: gx, wind: wind ? 1 : 0 });
  }

  /* ---------- 清潭与溪流 ---------- */
  waterBase(c, 396, 480, 188, 270, P, env, { seed: 61, ripples: 24 });
  // 溪中乱石
  rock(c, 404, 220, 22, 12, P, { col: rockCol, hiCol: rockHi, seed: 51, snow });
  rock(c, 398, 248, 18, 10, P, { col: rockCol, hiCol: rockHi, seed: 53, snow });
  rock(c, 464, 238, 22, 12, P, { col: rockCol, hiCol: rockHi, seed: 55, snow });
  rock(c, 458, 264, 26, 14, P, { col: rockCol, hiCol: rockHi, seed: 57, snow });
  // 潭面落瀑白沫
  for (let i = 0; i < 12; i++) {
    const xx = 432 + (i % 6) * 3 + (i > 5 ? 2 : 0), yy = 190 + Math.floor(i / 6) * 2;
    c.save(); c.globalAlpha = 0.5 + (i % 3) * 0.12;
    rect(c, xx, yy, 6 + (i % 3) * 2, 2, '#f2faf8');
    c.restore();
  }
  // 溪流方向的水纹
  const sr = rng(63);
  for (let i = 0; i < 16; i++) {
    const xx = 408 + sr() * 64, yy = 212 + sr() * 54;
    c.save(); c.globalAlpha = 0.34 + sr() * 0.26;
    rect(c, xx, yy + (xx - 408) * 0.16, 6 + sr() * 10, 1, mix(P.waterHi, '#ffffff', 0.35));
    c.restore();
  }
  // 潭边石岸
  rock(c, 392, 214, 20, 16, P, { col: rockCol, hiCol: rockHi, seed: 59, snow });
  for (const [fx, fy, fh] of [[388, 228, 10], [384, 246, 12], [376, 262, 12], [480, 222, 9]]) {
    fern(c, fx, fy, fh, P, { seed: fx, wind: wind ? 1 : 0 });
  }
  // 水中天光/灯火
  if (!rain) {
    if (night) reflection(c, 444, 190, 246, mix(P.moon, P.waterHi, 0.35), { width: 12, alpha: 0.55, seed: 65, amp: 2.6 });
    else if (dusk) reflection(c, 420, 204, 262, '#f4b46a', { width: 14, alpha: 0.5, seed: 66, amp: 2.6 });
  }
  if (lampOn) {
    reflection(c, 372, 214, 258, P.lit, { width: 9, alpha: 0.4 * lamp + 0.1, seed: 67, amp: 2.2 });
    reflection(c, 444, 196, 240, P.lit, { width: 10, alpha: 0.42 * lamp + 0.1, seed: 68, amp: 2.4 });
  }
  if (snow) {
    for (let i = 0; i < 8; i++) rect(c, 400 + i * 9 + (i % 2) * 3, 192 + (i % 3) * 3, 8 + (i % 3) * 3, 2, mix(P.snow, P.water, 0.3));
  }

  /* ---------- 竹亭（右中景，亭后先铺一层竹） ---------- */
  bambooGrove(c, 348, 414, 204, 40, P, { count: 5, seed: 311, cols: half, w: 3, leafScale: 0.86, lean: wind ? -8 : 0, snow: false, ampLean: 5 });
  (function pavilion() {
    const cx = 362, baseY = 208;
    // 台基
    rect(c, 334, 200, 58, 8, mix(P.stoneDark, P.stoneDeep, 0.3));
    rect(c, 334, 200, 58, 2, mix(P.stone, P.stoneDark, 0.3));
    rect(c, 334, 200, 58, 1, mix(P.stone, '#fff4dc', 0.28));
    rect(c, 350, 208, 30, 4, P.stoneDark);
    rect(c, 350, 208, 30, 1, P.stone);
    // 亭内暖光
    if (lampOn) {
      glow(c, cx, 180, 46, P.warm, 0.34 * lamp, 2.0);
      c.save(); c.globalAlpha = 0.3 * lamp; rect(c, 350, 160, 28, 42, P.litMid); c.restore();
    }
    // 后柱
    pillar(c, 348, 160, 200, 4, P, { color: P.woodDark, base: false });
    pillar(c, 372, 160, 200, 4, P, { color: P.woodDark, base: false });
    // 美人靠
    rect(c, 346, 186, 34, 2, P.woodDark);
    rect(c, 346, 186, 34, 1, mix(P.wood, P.woodLight, 0.45));
    for (let x = 348; x < 380; x += 5) rect(c, x, 188, 2, 10, P.woodDark);
    rect(c, 346, 198, 34, 2, P.woodDark);
    // 内小灯
    rect(c, 360, 152, 1, 12, P.woodDeep);
    lantern(c, cx, 164, 11, 13, P, { lit: lampOn, glowAmt: 0.5 + lamp * 0.7, string: 0, sway: wind ? 2 : 0, tassel: false, seed: 71 });
    // 前柱
    pillar(c, 338, 158, 201, 5, P, { color: P.wood, base: false });
    pillar(c, 382, 158, 201, 5, P, { color: P.wood, base: false });
    // 檐下横枋
    rect(c, 338, 158, 49, 4, P.woodDark);
    rect(c, 338, 158, 49, 1, mix(P.wood, P.woodLight, 0.45));
    // 屋顶
    tiledRoof(c, cx, 136, 76, 23, P, {
      snowCap: snow, ornament: true, jewel: P.gold, tipLift: 9, ridgeFrac: 0.56,
      rim: (night || dusk) ? P.warm : null, seed: 73,
    });
    c.save(); c.globalAlpha = 0.3; rect(c, 336, 158, 52, 4, P.ink); c.restore();
    // 台阶青苔
    c.save(); c.globalAlpha = 0.5;
    rect(c, 338, 207, 9, 2, P.foliageDark); rect(c, 378, 205, 10, 2, P.foliageDark);
    c.restore();
    if (snow) {
      rect(c, 334, 198, 58, 3, P.snow);
      rect(c, 350, 206, 30, 3, P.snow);
    }
  })();

  /* ---------- 中景竹丛（左右环抱，不挡竹亭） ---------- */
  // 左竹林
  bambooGrove(c, -6, 100, 212, 8, P, { count: 9, seed: 313, cols: bcols, w: 5, leafScale: 1.05, lean: wind ? -12 : 0, snow, ampLean: 7, minTop: 0, maxTop: 26 });
  bambooGrove(c, 2, 106, 226, 36, P, { count: 6, seed: 315, cols: { dark: mix(bcols.dark, P.ink, 0.15), mid: mix(bcols.mid, P.ink, 0.1), light: bcols.light }, w: 6, leafScale: 1.12, lean: wind ? -13 : 0, snow, ampLean: 8, minTop: 4, maxTop: 34 });
  // 右竹林（亭左与最右缘，让出亭子与飞瀑）
  bambooGrove(c, 298, 338, 216, 24, P, { count: 5, seed: 317, cols: bcols, w: 5, leafScale: 0.98, lean: wind ? -12 : 0, snow, ampLean: 7, minTop: 6, maxTop: 36 });
  bambooGrove(c, 464, 486, 214, 16, P, { count: 3, seed: 319, cols: { dark: mix(bcols.dark, P.ink, 0.1), mid: bcols.mid, light: bcols.light }, w: 6, leafScale: 0.95, lean: wind ? -12 : 0, snow, ampLean: 7, minTop: 6, maxTop: 30 });

  /* ---------- 石灯笼（人物右侧） ---------- */
  stoneLantern(c, 278, 238, 0.9, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.65, snow });
  c.save(); c.globalAlpha = 0.28; pxEllipse(c, 282, 240, 18, 4, P.ink, 1); c.restore();

  /* ---------- 前景：岩石、蕨草、近竹 ---------- */
  rock(c, 26, 258, 42, 30, P, { col: rockCol, hiCol: rockHi, seed: 81, snow });
  rock(c, 84, 268, 26, 16, P, { col: mix(rockCol, P.stoneDark, 0.3), hiCol: rockHi, seed: 83, snow });
  fern(c, 58, 262, 14, P, { seed: 91, wind: wind ? 1 : 0 });
  fern(c, 14, 250, 12, P, { seed: 92, wind: wind ? 1 : 0 });
  fern(c, 474, 270, 16, P, { seed: 93, wind: wind ? 1 : 0 });
  fern(c, 300, 264, 12, P, { seed: 94, wind: wind ? 1 : 0 });
  // 最前景竹（左右画框）
  (function fgBamboo() {
    // 左
    for (const [bx, topY, w, seed] of [[4, -20, 9, 101], [22, 8, 8, 103]]) {
      bambooStalk(c, bx, 272, topY, w, P, { lean: wind ? -10 : 2, cols: { dark: mix(bcols.dark, P.ink, 0.35), mid: mix(bcols.mid, P.ink, 0.28), light: mix(bcols.light, P.mid || P.ink, 0.2) }, seed, snow: false, leafScale: 1.35 });
    }
    // 右
    for (const [bx, topY, w, seed] of [[476, -16, 9, 105], [462, 28, 7, 107]]) {
      bambooStalk(c, bx, 272, topY, w, P, { lean: wind ? -10 : -2, cols: { dark: mix(bcols.dark, P.ink, 0.32), mid: mix(bcols.mid, P.ink, 0.24), light: bcols.light }, seed, snow: false, leafScale: 1.3 });
    }
  })();
  if (snow) {
    for (const [fx, fy] of [[20, 246], [86, 260], [470, 262]]) pxEllipse(c, fx, fy, 12, 3, P.snow, 1);
  }

  /* ---------- 光效与环境 ---------- */
  // 晨/午光柱
  if (!rain && !snow && (morning || noon)) {
    const col = morning ? P.skyGlow : '#fff6d8';
    lightShaft(c, 352, 0, 208, 190, 54, col, morning ? 0.13 : 0.09);
    lightShaft(c, 402, 0, 268, 168, 40, col, morning ? 0.1 : 0.07);
    lightShaft(c, 300, 0, 150, 180, 38, col, morning ? 0.08 : 0.06);
  }
  if (dusk && !rain && !snow) {
    lightShaft(c, 300, 0, 190, 200, 64, '#ffcf8a', 0.1);
  }
  // 夜/暮雾气与萤火
  if (night && !rain && !snow) {
    const fr = rng(707);
    for (let i = 0; i < 16; i++) {
      const fx = 90 + fr() * 280, fy = 120 + fr() * 120;
      const a = 0.45 + fr() * 0.4;
      glow(c, fx, fy, 7, '#f2e59a', 0.5 * a, 2.0);
      px(c, fx, fy, '#fff6c0', 2);
    }
  }
  if (dusk && !rain) {
    const fr = rng(709);
    for (let i = 0; i < 6; i++) {
      const fx = 110 + fr() * 230, fy = 150 + fr() * 90;
      glow(c, fx, fy, 6, '#ffe6a0', 0.36, 2.0);
      px(c, fx, fy, '#fff2c0', 1);
    }
  }
  // 人物站位处保持干净：不加高对比物

  /* ---------- 天气覆盖 ---------- */
  if (rain) {
    drawRain(c, env, { strength: 1.25 });
    // 径面雨点与雾气
    const rr = rng(616);
    for (let i = 0; i < 16; i++) {
      const x = 122 + rr() * 118, y = 226 + rr() * 38;
      c.save(); c.globalAlpha = 0.42 + rr() * 0.2;
      rect(c, x - 2, y, 5, 1, P.waterHi); rect(c, x, y - 2, 1, 2, P.waterHi);
      c.restore();
    }
    mist(c, 176, 34, mix(P.cloud, P.waterHi, 0.35), 0.28, 77, 80, 420);
  }
  if (snow) drawSnow(c, env, { strength: 1.2 });
  if (wind) {
    drawWindMotes(c, env, { count: 28, seed: 113, y0: 50, y1: 250, colors: ['#7d9a5e', '#a8b46a', '#5a7355', '#c9b06a', '#8a9a60'] });
    // 竹叶被风卷起
    const lr = rng(115);
    for (let i = 0; i < 14; i++) {
      const lx = 60 + lr() * 360, ly = 60 + lr() * 170;
      bambooLeaf(c, lx, ly, 9 + lr() * 5, 0.3 + lr() * 0.5, i % 2 ? bcols.mid : bcols.light, 2);
    }
  }
  if (night) {
    for (let y = 0; y < 22; y += 2) { c.save(); c.globalAlpha = 0.2 * (1 - y / 22); rect(c, 0, y, W, 2, '#060a12'); c.restore(); }
  }
}

/* 蕨类：从根部向外弯垂的羽状叶 */
function fern(c, x, y, h, P, opts = {}) {
  const { seed = 1, wind = 0, col = null } = opts;
  const r = rng(seed);
  const cc = col || mix(P.foliage, P.foliageDark, 0.28);
  const hi = mix(cc, P.foliageLight, 0.55);
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? 1 : -1;
    const len = h * (0.6 + r() * 0.6);
    const bend = (wind ? -0.5 : 0) + dir * 0.5;
    let px0 = x + (i - 2.5) * 1.6, py0 = y;
    for (let t = 0; t < len; t++) {
      const f = t / len;
      const xx = px0 + dir * Math.pow(f, 1.6) * len * 0.9 + (wind ? -f * len * 0.5 : 0);
      const yy = py0 - Math.sin(f * Math.PI * 0.72) * len * 0.82;
      px(c, xx, yy, f > 0.6 ? hi : cc, 2);
      if (t > 2 && t % 3 === 0) {
        px(c, xx + dir * 2, yy + 1, f > 0.5 ? hi : cc, 1);
        px(c, xx - dir * 2, yy + 1, cc, 1);
      }
    }
  }
}
/* ==========================================================================
 * 场景五 · 朔方关
 * 人物站位：x≈130-200, 脚底 y≈236，立于关前石台
 * 地标：关楼、长城垛口、烽燧、赤旗、枯树、苍茫群山与残阳/冷月
 * ========================================================================== */
function drawFrontier(c, env) {
  const { P, night, dusk, morning, noon, snow, rain, wind, lamp, lampOn } = env;

  /* ---------- 天空 ---------- */
  drawSky(c, P.sky, 170);
  if (night) stars(c, 110, 521, P.star, 104, { ex: [252, 52, 34] });
  if (dusk && !rain && !snow) stars(c, 20, 522, P.star, 60, { bright: 0.55 });
  // 云：边塞的云更横、更长
  if (rain) {
    for (let i = 0; i < 7; i++) cloud(c, 6 + i * 70, 10 + (i % 2) * 12, 92 + (i % 3) * 22, 28, P.cloud, P.cloudShade, 40 + i, 0.92, { bumps: 4 });
  } else if (snow) {
    for (let i = 0; i < 5; i++) cloud(c, 18 + i * 96, 20 + (i % 2) * 12, 90 + (i % 2) * 26, 24, P.cloud, P.cloudShade, 50 + i, 0.85);
  } else if (dusk) {
    cloud(c, 28, 56, 116, 22, P.cloud, P.cloudShade, 61, 0.86, { bumps: 4 });
    cloud(c, 160, 34, 100, 18, P.cloud, P.cloudShade, 62, 0.74);
    cloud(c, 300, 88, 112, 18, mix(P.cloud, P.skyGlow, 0.38), P.cloudShade, 63, 0.7, { bumps: 4 });
    cloud(c, 408, 102, 86, 12, mix(P.cloud, P.skyGlow, 0.52), P.cloudShade, 64, 0.55);
  } else if (morning) {
    cloud(c, 34, 50, 100, 18, P.cloud, P.cloudShade, 65, 0.82);
    cloud(c, 160, 70, 88, 15, mix(P.cloud, P.skyGlow, 0.35), P.cloudShade, 66, 0.72);
    cloud(c, 330, 42, 96, 17, P.cloud, P.cloudShade, 67, 0.72);
    cloud(c, 420, 78, 66, 12, mix(P.cloud, P.skyGlow, 0.42), P.cloudShade, 68, 0.6);
  } else if (noon) {
    cloud(c, 28, 36, 108, 21, P.cloud, P.cloudShade, 69, 0.9, { bumps: 4 });
    cloud(c, 170, 24, 86, 17, P.cloud, P.cloudShade, 70, 0.82);
    cloud(c, 362, 46, 92, 17, P.cloud, P.cloudShade, 71, 0.8);
    cloud(c, 438, 74, 58, 11, mix(P.cloud, P.skyGlow, 0.3), P.cloudShade, 72, 0.62);
  } else {
    cloud(c, 16, 46, 122, 13, P.cloud, P.cloudShade, 73, 0.84, { bumps: 4 });
    cloud(c, 152, 26, 112, 12, P.cloud, P.cloudShade, 74, 0.74, { bumps: 4 });
    cloud(c, 310, 64, 114, 12, P.cloud, P.cloudShade, 75, 0.62, { bumps: 4 });
  }
  // 苍鹰
  if (!rain && !snow) {
    const birdCol = rgba(mix(P.ink, P.cloudShade, 0.25), night ? 0.8 : 0.65);
    birds(c, [[196, 62, 1.2], [214, 54, 1.0], [230, 68, 0.9], [172, 76, 0.8]], birdCol);
    if (dusk) birds(c, [[310, 44, 1.0], [328, 52, 0.8]], birdCol);
  }

  /* ---------- 苍茫群山 ---------- */
  const hFar = mix(P.hillFar, phaseTint(env), 0.32);
  const hMid = mix(P.hillMid, phaseTint(env), 0.3);
  const hNear = mix(P.hillNear, phaseTint(env), 0.24);
  function phaseTint(e) {
    if (e.night) return '#2c3a50';
    if (e.dusk) return '#b06a60';
    if (e.weather === 'snow') return '#c8c8c0';
    return '#9a8468';
  }
  ridge(c, 0, 480, 152, 54, 431, hFar, { freq: 0.56, rim: mix(hFar, P.skyGlow, 0.55), rimA: 0.6, snow: snow ? P.snow : null, snowA: 0.55 });
  // 日月置于远山之前、中景山之后：落日/朝日半沉山脊
  if (!rain) {
    if (night) drawMoon(c, 252, 52, 17, P, { halo: 3.2, haloA: 0.44, veil: P.cloud });
    else if (morning) drawSun(c, 250, 100, 14, P, 'morning');
    else if (noon) drawSun(c, 306, 32, 9, P, 'noon');
    else drawSun(c, 252, 112, 19, P, 'dusk');
  } else {
    if (night) glow(c, 252, 52, 48, P.moonHalo, 0.22, 2.0);
    else glow(c, 252, 112, 84, P.skyGlow, 0.24, 2.0);
  }
  mist(c, 124, 24, mix(hFar, P.cloud, 0.55), 0.42, 45, 0, 480);
  ridge(c, 0, 480, 164, 36, 433, hMid, { freq: 0.86, rim: mix(hMid, P.skyGlow, 0.5), rimA: 0.6, snow: snow ? P.snow : null, snowA: 0.72 });
  mist(c, 144, 22, mix(hMid, P.cloud, 0.5), 0.46, 47, 0, 480);
  ridge(c, 0, 480, 176, 22, 435, hNear, { freq: 1.2, rim: mix(hNear, P.skyGlow, 0.36), rimA: 0.35, snow: snow ? P.snow : null, snowA: 0.6 });

  /* ---------- 远山上的烽燧与长城残线 ---------- */
  (function beacon() {
    const bx = 52, by = 158;
    // 烽燧台
    fillPoly(c, [[bx - 13, by], [bx - 9, by - 34], [bx + 9, by - 34], [bx + 13, by]], mix(hNear, P.stoneDark, 0.42));
    rect(c, bx - 10, by - 36, 20, 4, mix(hNear, P.stoneDark, 0.5));
    for (let i = 0; i < 3; i++) rect(c, bx - 9 + i * 7, by - 40, 4, 5, mix(hNear, P.stoneDark, 0.42));
    for (let i = 0; i < 3; i++) rect(c, bx - 7 + i * 6, by - 30 + (i % 2) * 8, 3, 4, mix(P.ink, hNear, 0.3));
    // 烽火
    const lit = lampOn || dusk;
    if (lit) {
      glow(c, bx, by - 46, 34, P.warm, 0.5, 2.0);
      rect(c, bx - 3, by - 48, 6, 6, P.fire);
      rect(c, bx - 2, by - 54, 4, 7, '#ffd27a');
      rect(c, bx - 1, by - 58, 2, 5, '#fff0b8');
      for (let i = 0; i < 6; i++) px(c, bx - 8 + i * 3, by - 56 - (i % 3) * 4, '#ffcf80', 1);
    }
    // 烟（风起时斜向左）
    const sr = rng(91);
    for (let i = 0; i < 9; i++) {
      c.save(); c.globalAlpha = 0.16 - i * 0.012;
      const sx = bx - (wind ? i * 4 : 0) + Math.sin(i * 0.6) * 3;
      const sy = by - 58 - i * 5;
      pxEllipse(c, sx, sy, 5 + i * 1.6, 3 + i * 0.7, mix(P.cloudShade, P.ink, 0.35), 1);
      c.restore();
    }
    // 顺山脊而下的长城线
    let lx = bx + 10, ly = by - 12;
    for (let i = 0; i < 14; i++) {
      lx += 6; ly += 2 + (i % 3 === 0 ? 1 : 0);
      rect(c, lx, ly - 6, 7, 8, mix(hMid, P.stoneDark, 0.35));
      rect(c, lx + 1, ly - 9, 3, 4, mix(hMid, P.stoneDark, 0.35));
      if (snow) rect(c, lx, ly - 7, 7, 2, mix(P.snow, hMid, 0.25));
    }
  })();

  /* ---------- 城墙与关楼 ---------- */
  const wallCol = mix(P.stone, '#a07a50', 0.32);
  const wallDark = mix(P.stoneDark, '#5a4236', 0.36);
  const wallHi = mix(P.stone, '#f0d6a8', 0.34);
  const wallDeep = mix(P.stoneDeep, '#2a2228', 0.35);
  const towerWood = mix(P.wood, P.woodDark, 0.35);
  const roofCol = mix(P.roof, '#3c3438', 0.35);
  const roofDark = mix(P.roofDark, '#1e1a20', 0.35);
  const roofLight = mix(P.roofLight, '#8a7a70', 0.32);

  // 城墙主体（左段 + 右段）
  rect(c, 0, 156, 480, 56, wallCol);
  // 砖石层
  for (let row = 0; row < 7; row++) {
    const yy = 160 + row * 8;
    rect(c, 0, yy, 480, 1, rgba(wallDark, 0.6));
    for (let x = (row % 2 ? 16 : 0); x < 480; x += 30) {
      rect(c, x, yy, 1, 8, rgba(wallDark, 0.52));
      rect(c, x + 1, yy + 1, 1, 6, rgba(wallHi, 0.26));
      if ((x + row * 7) % 5 === 0) rect(c, x + 4, yy + 2, 8 + (x % 9), 2, rgba(wallDark, 0.28));
    }
  }
  // 墙面受光与风化
  for (let yy = 156; yy < 212; yy += 2) {
    for (let xx = 0; xx < 480; xx += 2) {
      const f = (yy - 156) / 56;
      if (bayer(xx, yy) < 0.12 + f * 0.24) rect(c, xx, yy, 2, 2, rgba(wallDark, 0.5));
      else if (bayer(xx + 2, yy) < 0.1) rect(c, xx, yy, 2, 2, rgba(wallHi, 0.4));
    }
  }
  // 墙脚土石
  rect(c, 0, 204, 480, 8, mix(wallDark, wallDeep, 0.45));
  for (let x = 0; x < 480; x += 26) { rect(c, x, 204, 1, 8, wallDeep); rect(c, x + 1, 205, 1, 6, rgba(wallHi, 0.2)); }

  // 垛口
  for (let x = 0; x < 480; x += 16) {
    rect(c, x, 148, 10, 9, wallCol);
    rect(c, x, 148, 10, 2, wallHi);
    rect(c, x, 148, 2, 9, wallHi);
    rect(c, x + 8, 150, 2, 7, wallDark);
    rect(c, x, 157, 10, 3, rgba(wallDark, 0.7));
    if (snow) { rect(c, x - 1, 145, 12, 4, P.snow); rect(c, x - 1, 145, 12, 1, lt(P.snow, 0.4)); }
    // 箭孔
    if ((x / 16) % 3 === 1) {
      rect(c, x + 4, 164, 2, 7, mix(P.ink, wallDeep, 0.3));
      rect(c, x + 3, 166, 4, 2, mix(P.ink, wallDeep, 0.3));
    }
  }
  rect(c, 0, 156, 480, 4, rgba(wallHi, 0.35));
  rect(c, 0, 158, 480, 2, rgba(wallDark, 0.55));

  // 墙上悬挂的破旧赤旗
  hangingBanner(c, 122, 168, 10, 28, P, { color: mix(P.cloth, P.woodDark, 0.18), wind: wind ? 1.2 : 0, pole: false, trim: P.gold, emblem: true, seed: 6 });
  hangingBanner(c, 286, 168, 10, 28, P, { color: mix(P.cloth, P.woodDark, 0.25), wind: wind ? 1.2 : 0, pole: false, trim: P.gold, emblem: true, seed: 9 });
  hangingBanner(c, 420, 166, 10, 30, P, { color: mix(P.cloth, P.woodDark, 0.2), wind: wind ? 1.2 : 0, pole: false, trim: P.gold, emblem: true, seed: 11 });

  // 关楼
  (function gateTower() {
    const cx = 360;
    // 城台
    rect(c, 318, 142, 84, 18, mix(wallCol, wallDark, 0.3));
    rect(c, 318, 142, 84, 3, wallHi);
    rect(c, 318, 156, 84, 4, rgba(wallDark, 0.6));
    // 下层楼身
    rect(c, 326, 112, 68, 34, towerWood);
    rect(c, 326, 112, 68, 4, P.woodDark);
    rect(c, 326, 112, 3, 34, P.woodDeep);
    rect(c, 391, 112, 3, 34, P.woodDeep);
    // 红柱
    for (const px0 of [334, 352, 368, 384]) {
      rect(c, px0, 116, 4, 30, mix(P.cloth, P.woodDark, 0.4));
      rect(c, px0, 116, 1, 30, mix(P.cloth, P.woodLight, 0.3));
    }
    // 窗（夜里透暖光）
    for (const wx0 of [342, 359, 375]) {
      rect(c, wx0, 121, 9, 12, lampOn ? mix(P.lit, P.litMid, 0.25) : mix(P.ink, '#0d1622', 0.45));
      rect(c, wx0 + 4, 121, 1, 12, P.woodDark);
      rect(c, wx0, 126, 9, 1, P.woodDark);
      if (lampOn) { rect(c, wx0 + 1, 123, 3, 4, '#fff0c0'); glow(c, wx0 + 4, 127, 16, P.warm, 0.34 * lamp, 2.0); }
    }
    // 下层屋顶
    tiledRoof(c, cx, 94, 100, 20, P, {
      tile: roofCol, dark: roofDark, light: roofLight,
      snowCap: snow, ornament: true, jewel: P.gold, tipLift: 8, ridgeFrac: 0.56,
      rim: night || dusk ? P.warm : null, seed: 93,
    });
    // 上层楼身
    rect(c, 340, 72, 40, 24, towerWood);
    rect(c, 340, 72, 40, 3, P.woodDark);
    rect(c, 340, 72, 3, 24, P.woodDeep);
    rect(c, 377, 72, 3, 24, P.woodDeep);
    for (const px0 of [344, 360, 374]) {
      rect(c, px0, 76, 4, 20, mix(P.cloth, P.woodDark, 0.4));
      rect(c, px0, 76, 1, 20, mix(P.cloth, P.woodLight, 0.3));
    }
    for (const wx0 of [351, 365]) {
      rect(c, wx0, 79, 7, 9, lampOn ? mix(P.lit, P.litMid, 0.25) : mix(P.ink, '#0d1622', 0.45));
      rect(c, wx0 + 3, 79, 1, 9, P.woodDark);
      if (lampOn) { rect(c, wx0 + 1, 81, 2, 4, '#fff0c0'); }
    }
    // 上层屋顶
    tiledRoof(c, cx, 54, 76, 20, P, {
      tile: roofCol, dark: roofDark, light: roofLight,
      snowCap: snow, ornament: true, jewel: P.gold, tipLift: 9, ridgeFrac: 0.56,
      rim: night || dusk ? P.warm : null, seed: 95,
    });
    // 顶脊旌旗
    rect(c, cx, 40, 2, 16, P.woodDark);
    rect(c, cx - 2, 38, 6, 3, P.gold);
    if (wind) {
      fillPoly(c, [[cx + 2, 42], [cx + 26, 38], [cx + 22, 46], [cx + 2, 48]], P.cloth);
      fillPoly(c, [[cx + 2, 42], [cx + 22, 39], [cx + 20, 43], [cx + 2, 45]], mix(P.cloth, P.gold, 0.3));
    } else {
      fillPoly(c, [[cx + 2, 42], [cx + 18, 44], [cx + 16, 52], [cx + 2, 50]], mix(P.cloth, P.woodDark, 0.15));
    }
    // 檐下灯笼
    lantern(c, 318, 118, 11, 13, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.8, string: 6, sway: wind ? 2 : 0, seed: 97 });
    lantern(c, 402, 118, 11, 13, P, { lit: lampOn, glowAmt: 0.55 + lamp * 0.8, string: 6, sway: wind ? 2 : 0, seed: 98 });
    // 关楼匾额（金框黑底）
    rect(c, cx - 15, 108, 30, 8, P.woodDeep);
    rect(c, cx - 15, 108, 30, 2, P.gold);
    rect(c, cx - 15, 114, 30, 2, P.gold);
    for (let i = 0; i < 3; i++) { rect(c, cx - 10 + i * 8, 110, 5, 5, P.gold); rect(c, cx - 9 + i * 8, 111, 3, 3, P.woodDeep); }
    // 积雪
    if (snow) {
      rect(c, 318, 140, 84, 3, P.snow);
      rect(c, 326, 110, 68, 3, P.snow);
      rect(c, 340, 70, 40, 3, P.snow);
    }
  })();

  // 城门洞（垛口下方）
  (function gateArch() {
    const gx = 360;
    // 门洞半圆拱
    fillPoly(c, [[gx - 24, 212], [gx - 24, 196], [gx - 20, 188], [gx - 12, 183], [gx, 181], [gx + 12, 183], [gx + 20, 188], [gx + 24, 196], [gx + 24, 212]], mix(wallDark, wallDeep, 0.4));
    // 拱圈石
    for (let a = 0; a < 11; a++) {
      const ang = Math.PI + (a / 10) * Math.PI;
      const sx = gx + Math.cos(ang) * 27, sy = 198 + Math.sin(ang) * 18;
      rect(c, sx - 2, sy - 2, 4, 4, wallHi);
      rect(c, sx - 1, sy - 1, 2, 2, wallDark);
    }
    rect(c, gx - 27, 198, 5, 14, wallHi);
    rect(c, gx + 22, 198, 5, 14, wallHi);
    // 木门
    fillPoly(c, [[gx - 20, 212], [gx - 20, 197], [gx - 16, 190], [gx - 8, 186], [gx, 185], [gx + 8, 186], [gx + 16, 190], [gx + 20, 197], [gx + 20, 212]], mix(P.woodDark, P.clothDark, 0.35));
    rect(c, gx - 1, 186, 2, 26, P.woodDeep);
    for (let r = 0; r < 4; r++) {
      for (let cI = 0; cI < 5; cI++) {
        const sx = gx - 16 + cI * 7 + (cI > 2 ? 2 : 0);
        const sy = 191 + r * 5;
        if (Math.abs(sx - gx) < 20) px(c, sx, sy, P.gold, 2);
      }
    }
    // 门上暖光（火把）
    if (lampOn) {
      glow(c, gx, 200, 40, P.warm, 0.34 * lamp, 2.0);
      rect(c, gx - 2, 204, 4, 5, P.fire);
      rect(c, gx - 1, 202, 2, 4, '#ffe6a8');
    }
    // 两侧火盆
    for (const sx of [gx - 30, gx + 30]) {
      glow(c, sx, 200, 26, P.warm, 0.36 * (0.4 + lamp * 0.6), 2.0);
      rect(c, sx - 4, 206, 8, 5, mix(P.stoneDeep, P.ink, 0.35));
      rect(c, sx - 4, 205, 8, 2, P.stoneDark);
      if (lampOn) {
        rect(c, sx - 3, 199, 6, 7, P.fire);
        rect(c, sx - 2, 197, 4, 7, '#ffd27a');
        rect(c, sx - 1, 195, 2, 5, '#fff0b8');
      }
    }
  })();

  // 城前石阶
  (function steps() {
    for (let i = 0; i < 4; i++) {
      const yy = 212 + i * 5;
      const w = 76 + i * 10;
      rect(c, 360 - w / 2, yy, w, 5, i % 2 ? mix(wallCol, wallDark, 0.35) : mix(wallCol, wallDark, 0.5));
      rect(c, 360 - w / 2, yy, w, 2, wallHi);
      rect(c, 360 - w / 2, yy + 3, w, 2, wallDeep);
      if (snow) rect(c, 360 - w / 2 + 2, yy - 2, w - 4, 3, P.snow);
      if (rain) { c.save(); c.globalAlpha = 0.3; rect(c, 360 - w / 2 + 8, yy, w * 0.5, 1, P.waterHi); c.restore(); }
    }
    // 阶旁石栏
    rect(c, 310, 208, 12, 22, mix(wallCol, wallDark, 0.3)); rect(c, 310, 208, 12, 3, wallHi);
    rect(c, 398, 208, 12, 22, mix(wallCol, wallDark, 0.3)); rect(c, 398, 208, 12, 3, wallHi);
    if (snow) { rect(c, 308, 206, 16, 4, P.snow); rect(c, 396, 206, 16, 4, P.snow); }
  })();

  /* ---------- 前景石台 ---------- */
  const platTop = 226;
  const pl = mix(P.stone, '#8a7258', 0.28);
  const plDark = mix(P.stoneDark, '#4a3c38', 0.36);
  const plDeep = mix(P.stoneDeep, '#221e26', 0.36);
  const plHi = mix(P.stone, '#f4dcb4', 0.28);
  // 台沿
  rect(c, 0, platTop - 4, 480, 5, plDark);
  rect(c, 0, platTop - 4, 480, 2, plHi);
  rect(c, 0, platTop, 480, 270 - platTop, pl);
  // 大石板
  for (let yy = platTop + 8; yy < 270; yy += 14) {
    rect(c, 0, yy, 480, 1, plDark);
    rect(c, 0, yy + 1, 480, 1, rgba(plHi, 0.3));
    for (let xx = (yy / 14 % 2) * 30 + 12; xx < 480; xx += 62) {
      rect(c, xx, yy, 1, 14, plDark);
      rect(c, xx + 1, yy + 1, 1, 12, rgba(plHi, 0.22));
    }
  }
  // 台面明暗
  for (let yy = platTop; yy < 270; yy += 2) {
    for (let xx = 0; xx < 480; xx += 2) {
      const f = (yy - platTop) / (270 - platTop);
      if (bayer(xx, yy) < f * 0.28) rect(c, xx, yy, 2, 2, rgba(plDark, 0.5));
      if (bayer(xx + 2, yy) < 0.08) rect(c, xx, yy, 2, 2, rgba(plHi, 0.35));
    }
  }
  // 台沿垛口矮墙 / 缺口（人物身后 y 220-226）
  for (let x = 0; x < 480; x += 24) {
    if (x > 36 && x < 116) continue; // 左侧不挡
    rect(c, x, 218, 16, 8, mix(wallCol, wallDark, 0.3));
    rect(c, x, 218, 16, 2, wallHi);
    rect(c, x + 13, 220, 3, 6, wallDark);
    if (snow) rect(c, x - 1, 215, 18, 4, P.snow);
  }
  // 裂纹与碎石
  const rr = rng(87);
  for (let i = 0; i < 16; i++) {
    const x = 20 + rr() * 440, y = 232 + rr() * 34;
    c.save(); c.globalAlpha = 0.34;
    let px0 = x, py0 = y;
    for (let k = 0; k < 4; k++) { const nx = px0 + 4 + rr() * 6, ny = py0 + (rr() - 0.5) * 5; line(c, px0, py0, nx, ny, plDeep, 1); px0 = nx; py0 = ny; }
    c.restore();
  }
  for (let i = 0; i < 10; i++) {
    const x = rr() * 470, y = 242 + rr() * 24;
    pxEllipse(c, x, y, 4 + rr() * 5, 1.6 + rr(), plDark, 1);
    px(c, x - 2, y - 1, plHi, 2);
  }
  // 雪/雨
  if (snow) {
    for (let i = 0; i < 26; i++) {
      const x = 6 + rr() * 468, y = 228 + rr() * 38;
      pxEllipse(c, x, y, 10 + rr() * 22, 2.2 + rr() * 2.4, P.snow, 1);
    }
    for (let x = 0; x < 480; x += 2) if (bayer(x, 268) < 0.72) rect(c, x, 266 + (x % 3), 2, 2, P.snow);
    for (let x = 0; x < 480; x += 24) { if (x > 36 && x < 116) continue; rect(c, x - 1, 216, 18, 2, P.snow); }
  }
  if (rain) {
    for (let i = 0; i < 22; i++) {
      c.save(); c.globalAlpha = 0.16 + rr() * 0.18;
      rect(c, 8 + rr() * 460, 230 + rr() * 34, 12 + rr() * 26, 1, mix(P.waterHi, '#ffffff', 0.3));
      c.restore();
    }
    for (let i = 0; i < 6; i++) {
      const x = 20 + rr() * 430, y = 236 + rr() * 26;
      c.save(); c.globalAlpha = 0.4; pxEllipse(c, x, y, 12 + rr() * 14, 3, mix(P.water, '#8a9aa0', 0.35), 1); c.restore();
    }
  }
  // 火光/天光
  if (lampOn) {
    glow(c, 224, 234, 70, P.warm, 0.28 * lamp, 2, 1.3, 0.6);
    glow(c, 360, 240, 80, P.warm, 0.22 * lamp, 2, 1.4, 0.6);
  } else if (!rain && !night) {
    for (let yy = 230; yy < 270; yy += 2) {
      for (let xx = 20; xx < 460; xx += 2) {
        if (bayer(xx, yy) < 0.14 * (0.5 + 0.5 * Math.sin((xx - yy) * 0.05))) rect(c, xx, yy, 2, 2, rgba(P.warm, 0.28));
      }
    }
  }

  /* ---------- 前景道具 ---------- */
  // 枯树（左）
  deadTree(c, 30, 240, 136, P, { seed: 7, lean: 18, snow, wind: wind ? 1 : 0, thick: 1.15 });
  rock(c, 42, 258, 40, 24, P, { col: mix(plDark, '#3a302c', 0.3), hiCol: plHi, seed: 61, snow, moss: false });
  rock(c, 92, 266, 26, 16, P, { col: mix(plDark, '#3a302c', 0.25), hiCol: plHi, seed: 63, snow, moss: false });
  // 枯草
  for (const [gx, gy, gh] of [[8, 256, 12], [60, 268, 10], [104, 262, 9], [116, 270, 8], [246, 268, 10], [300, 266, 9], [460, 262, 11], [478, 270, 9], [86, 238, 8]]) {
    grassTuft(c, gx, gy, gh, P, { seed: gx, wind: wind ? 1 : 0, col: mix(P.grass, '#a89058', 0.45), hi: mix(P.foliageLight, '#e0c880', 0.45) });
  }
  // 火盆（人物右侧）
  (function fireBowl() {
    c.save(); c.globalAlpha = 0.3; pxEllipse(c, 226, 242, 22, 5, P.ink, 1); c.restore();
    brazier(c, 224, 244, P, { lit: lampOn || morning, glowAmt: 0.6 + lamp * 0.7, s: 0.98 });
  })();
  // 残破的盾与长矛（火盆旁）
  (function gear() {
    // 盾
    pxEllipse(c, 252, 242, 11, 14, mix(P.wood, P.woodDark, 0.3), 1);
    pxEllipse(c, 252, 242, 8, 11, mix(P.cloth, P.woodDark, 0.45), 1);
    pxCircle(c, 252, 242, 3, P.gold, 1);
    rect(c, 240, 228, 24, 2, mix(P.gold, P.woodDark, 0.4));
    for (let a = 0; a < 6; a++) { const ang = a * Math.PI / 3; px(c, 252 + Math.cos(ang) * 9, 242 + Math.sin(ang) * 11, P.gold, 2); }
    // 长矛斜倚
    line(c, 268, 254, 282, 198, P.woodDark, 2);
    line(c, 268, 254, 282, 198, mix(P.wood, P.woodLight, 0.4), 1);
    fillPoly(c, [[280, 200], [283, 186], [286, 200]], mix(P.stone, '#f0f4f4', 0.35));
    rect(c, 279, 198, 6, 3, P.cloth);
    rect(c, 277, 201, 3, 7, P.cloth);
    if (snow) { pxEllipse(c, 252, 228, 10, 3, P.snow, 1); rect(c, 280, 197, 5, 2, P.snow); }
  })();
  // 旗杆与赤旗（右）
  streamFlag(c, 438, 82, 256, 56, 34, P, { wind: wind ? 1.7 : 0, color: P.cloth, dark: P.clothDark, trim: P.gold, emblem: true, seed: 21 });
  streamFlag(c, 466, 104, 262, 42, 28, P, { wind: wind ? 1.5 : 0, color: mix(P.cloth, P.clothDark, 0.35), dark: P.clothDark, trim: P.gold, seed: 23 });
  // 旗杆旁破车/石堆
  rock(c, 422, 268, 34, 18, P, { col: mix(plDark, '#3a302c', 0.25), hiCol: plHi, seed: 65, snow, moss: false });
  rock(c, 458, 270, 24, 12, P, { col: mix(plDark, '#3a302c', 0.3), hiCol: plHi, seed: 67, snow, moss: false });
  // 左缘旌旗（远景感）
  streamFlag(c, 6, 128, 230, 34, 24, P, { wind: wind ? 1.4 : 0, color: mix(P.cloth, P.ink, 0.2), dark: P.clothDark, trim: P.gold, seed: 27 });

  /* ---------- 天气覆盖 ---------- */
  if (rain) {
    drawRain(c, env, { strength: 1.3 });
    const r2 = rng(626);
    for (let i = 0; i < 22; i++) {
      const x = r2() * 470, y = 230 + r2() * 36;
      c.save(); c.globalAlpha = 0.42 + r2() * 0.2;
      rect(c, x - 2, y, 5, 1, P.waterHi); rect(c, x, y - 2, 1, 2, P.waterHi);
      c.restore();
    }
    // 雨幕压暗远山
    c.save(); c.globalAlpha = 0.18; rect(c, 0, 100, W, 90, mix(P.cloudShade, P.hillMid, 0.5)); c.restore();
  }
  if (snow) {
    drawSnow(c, env, { strength: 1.35 });
    mist(c, 150, 26, P.snow, 0.22, 79, 0, 480);
  }
  if (wind) {
    drawWindMotes(c, env, { count: 26, seed: 131, y0: 50, y1: 262, colors: ['#b08a58', '#8a7a4a', '#c9563a', '#d9b06a', '#a8653c'] });
    // 风沙横掠
    const dr = rng(133);
    for (let i = 0; i < 8; i++) {
      const y = 206 + dr() * 56, x = 40 + dr() * 380;
      c.save(); c.globalAlpha = 0.16 + dr() * 0.12;
      rect(c, x, y, 24 + dr() * 40, 2, mix(P.dirt, '#fff0d0', 0.35));
      c.restore();
    }
  }
  if (night) {
    for (let y = 0; y < 24; y += 2) { c.save(); c.globalAlpha = 0.22 * (1 - y / 24); rect(c, 0, y, W, 2, '#060a12'); c.restore(); }
  }
}
/* ==========================================================================
 * 场景六 · 归云阁（衣橱雅室）
 * 人物站位：x≈30-45%（约 144-216），脚底 y≈238；人物更大更居中偏左
 * 左侧保持整洁：花窗、素墙、挂画、矮柜；右侧：屏风、妆台铜镜、烛台、衣架华服
 * ========================================================================== */
function drawGallery(c, env) {
  const { P, night, dusk, morning, noon, snow, rain, wind, lamp, lampOn } = env;

  /* ---------- 室内底色 ---------- */
  const wallBase = mix(P.wall, P.wood, 0.38);
  const wallShade = mix(P.wallShade, P.woodDark, 0.36);
  const wallHi = mix(P.wall, P.warm, 0.34);
  const woodIn = mix(P.wood, P.woodDark, 0.48);

  // 整体铺底
  rect(c, 0, 0, W, H, wallBase);

  /* ---------- 后墙 ---------- */
  // 墙面大关系：上暗下亮、左冷右暖
  for (let yy = 30; yy < 230; yy += 2) {
    for (let xx = 0; xx < W; xx += 2) {
      const f = (yy - 30) / 200;
      const warm = Math.max(0, (xx - 120) / 360);
      if (bayer(xx, yy) < Math.pow(1 - f, 2) * 0.34) rect(c, xx, yy, 2, 2, wallShade);
      if (bayer(xx + 2, yy) < warm * 0.06) rect(c, xx, yy, 2, 2, wallHi);
      if (xx < 96 && bayer(xx + 1, yy) < 0.1) rect(c, xx, yy, 2, 2, wallShade);
    }
  }
  // 素墙分板缝（低对比，给人物身后一点结构）
  for (const sx of [128, 196, 264]) {
    rect(c, sx, 38, 1, 146, rgba(wallShade, 0.5));
    rect(c, sx + 1, 38, 1, 146, rgba(wallHi, 0.35));
  }
  rect(c, 96, 36, 344, 2, rgba(wallShade, 0.4));
  rect(c, 96, 38, 344, 1, rgba(wallHi, 0.3));
  // 墙面暗纹：缠枝/云气（低对比）
  const wr = rng(88);
  for (let i = 0; i < 26; i++) {
    const xx = 20 + wr() * 440, yy = 44 + wr() * 130;
    c.save(); c.globalAlpha = 0.1 + wr() * 0.08;
    pxEllipse(c, xx, yy, 7 + wr() * 10, 2 + wr() * 2, P.wallDeep, 1);
    pxEllipse(c, xx + 6, yy - 3, 4 + wr() * 5, 1.6, P.wallDeep, 1);
    c.restore();
  }
  // 护墙板（木裙）
  rect(c, 0, 184, W, 46, woodIn);
  rect(c, 0, 184, W, 4, P.woodDark);
  rect(c, 0, 184, W, 1, mix(P.wood, P.woodLight, 0.55));
  for (let xx = 22; xx < W; xx += 34) {
    rect(c, xx, 188, 2, 42, P.woodDeep);
    rect(c, xx + 2, 188, 1, 42, mix(P.wood, P.woodLight, 0.38));
  }
  rect(c, 0, 198, W, 2, P.woodDeep);
  rect(c, 0, 200, W, 1, rgba(mix(P.wood, P.woodLight, 0.4), 0.45));
  // 踢脚线
  rect(c, 0, 222, W, 8, P.woodDeep);
  rect(c, 0, 222, W, 2, mix(P.woodDark, P.wood, 0.4));

  /* ---------- 顶梁与帷幔 ---------- */
  beam(c, 0, W, 0, 20, P, { seed: 9, carve: mix(P.woodDark, P.gold, 0.4) });
  rect(c, 0, 20, W, 3, P.woodDeep);
  // 帷幔（垂帘）
  const valCol = mix(P.cloth, P.woodDark, 0.42);
  const valCol2 = mix(P.foliageDark, P.woodDark, 0.35);
  for (let i = 0; i < 20; i++) {
    const x0 = i * 25;
    const sw = wind ? 3 * Math.sin(i * 0.7) : 0;
    const yy = 23 + Math.round(Math.sin(i * 0.9) * 1.5);
    const col = i % 4 === 0 ? valCol2 : (i % 4 === 2 ? mix(valCol2, P.woodDark, 0.35) : valCol);
    rect(c, x0 + sw, yy, 23, 13, col);
    rect(c, x0 + sw, yy, 23, 2, mix(P.gold, P.cloth, 0.35));
    rect(c, x0 + sw + 2, yy + 5, 19, 2, rgba(P.gold, 0.4));
    // 下摆弧
    fillPoly(c, [[x0 + sw, yy + 13], [x0 + sw + 23, yy + 13], [x0 + sw + 23, yy + 17], [x0 + sw + 12, yy + 20], [x0 + sw, yy + 17]], col);
    rect(c, x0 + sw, yy + 14, 23, 1, rgba(P.gold, 0.5));
    // 流苏
    rect(c, x0 + sw + 11, yy + 20, 1, 4, P.gold);
  }

  /* ---------- 左侧花窗（窗外竹月） ---------- */
  const winX = 18, winY = 56, winW = 64, winH = 100;
  (function leftWindow() {
    // 窗框外沿阴影
    rect(c, winX - 3, winY - 2, winW + 8, winH + 8, rgba('#1a1410', 0.35));
    // 窗框（先画整框，再把窗景盖在窗心上）
    rect(c, winX, winY, winW, winH, P.woodDark);
    rect(c, winX, winY, winW, 3, mix(P.wood, P.woodLight, 0.42));
    rect(c, winX, winY, 3, winH, mix(P.wood, P.woodLight, 0.35));
    rect(c, winX + winW - 3, winY, 3, winH, P.woodDeep);
    rect(c, winX, winY + winH - 3, winW, 3, P.woodDeep);
    // 窗洞内景
    c.save();
    c.beginPath(); c.rect(winX + 4, winY + 4, winW - 8, winH - 8); c.clip();
    const ix = winX + 4, iy = winY + 4, iw = winW - 8, ih = winH - 8;
    // 天空
    for (let yy = iy; yy < iy + ih; yy += 2) {
      const f = (yy - iy) / ih;
      const idx = Math.min(P.sky.length - 2, Math.floor(f * (P.sky.length - 1)));
      rect(c, ix, yy, iw, 2, P.sky[idx]);
      if (bayer(ix + 3, yy) < ((f * (P.sky.length - 1)) % 1) * 0.8) rect(c, ix, yy, iw, 2, P.sky[Math.min(P.sky.length - 1, idx + 1)]);
    }
    // 窗外天光（月/日只画在妆台上方的圆窗里，避免两轮月亮穿帮）
    if (night) {
      glow(c, 44, 82, 30, P.moonHalo, 0.34, 2.0);
      stars(c, 12, 511, P.star, 100, { x0: ix, x1: ix + iw, y0: iy, y1: iy + 42, bright: 0.8 });
    } else if (dusk) {
      glow(c, 56, 118, 34, '#ffb060', 0.5, 2.0);
    } else if (!rain) {
      glow(c, 44, 84, 30, P.skyGlow, 0.46, 2.0);
    }
    // 远山
    ridge(c, ix - 4, ix + iw + 4, 146, 22, 511, P.hillFar, { freq: 1.5, rim: mix(P.hillFar, P.skyGlow, 0.5), snow: snow ? P.snow : null, snowA: 0.6 });
    ridge(c, ix - 4, ix + iw + 4, 154, 12, 513, P.hillMid, { freq: 2.0 });
    // 竹影
    const wlean = wind ? -8 : 0;
    const wcols = { dark: mix(P.foliageDark, P.hillNear, 0.3), mid: mix(P.foliage, P.hillMid, 0.25), light: mix(P.foliageLight, P.hillFar, 0.25) };
    bambooStalk(c, 34, 160, 40, 5, P, { lean: wlean, cols: wcols, seed: 21, snow, leafScale: 0.9 });
    bambooStalk(c, 62, 160, 56, 4, P, { lean: wlean * 0.8, cols: wcols, seed: 23, snow, leafScale: 0.82 });
    bambooStalk(c, 76, 160, 78, 3, P, { lean: wlean * 0.6, cols: { dark: mix(wcols.dark, P.hillMid, 0.35), mid: mix(wcols.mid, P.hillMid, 0.35), light: mix(wcols.light, P.hillMid, 0.3) }, seed: 25, snow, leafScale: 0.74 });
    // 窗内天气
    if (rain) drawRain(c, env, { strength: 0.55, x0: ix, x1: ix + iw, y0: iy, y1: iy + ih });
    if (snow) drawSnow(c, env, { strength: 0.5, x0: ix, x1: ix + iw, y0: iy, y1: iy + ih });
    c.restore();
    // 窗棂
    for (let xx = winX + 14; xx < winX + winW - 4; xx += 14) {
      rect(c, xx, winY + 3, 3, winH - 6, P.woodDark);
      rect(c, xx, winY + 3, 1, winH - 6, mix(P.wood, P.woodLight, 0.42));
    }
    for (let yy = winY + 18; yy < winY + winH - 4; yy += 22) {
      rect(c, winX + 3, yy, winW - 6, 3, P.woodDark);
      rect(c, winX + 3, yy, winW - 6, 1, mix(P.wood, P.woodLight, 0.42));
    }
    // 窗台
    rect(c, winX - 6, winY + winH, winW + 12, 6, P.woodDark);
    rect(c, winX - 6, winY + winH, winW + 12, 2, mix(P.wood, P.woodLight, 0.55));
    rect(c, winX - 6, winY + winH + 4, winW + 12, 2, P.woodDeep);
    if (snow) {
      rect(c, winX - 4, winY + winH - 3, winW + 8, 4, P.snow);
      for (let xx = winX + 4; xx < winX + winW - 4; xx += 8) rect(c, xx, winY + winH - 4, 5, 2, P.snow);
    }
    // 窗边小盆栽（兰草）
    rect(c, 74, winY + winH - 12, 13, 10, mix(P.foliageDark, P.wood, 0.35));
    rect(c, 74, winY + winH - 12, 13, 2, mix(P.wood, P.woodLight, 0.4));
    rect(c, 75, winY + winH - 9, 2, 6, mix(P.gold, P.cloth, 0.3));
    for (let i = 0; i < 6; i++) {
      const lx = 80 + (i - 2.5) * 2, ly = winY + winH - 12;
      const dir = i % 2 ? 1 : -1;
      for (let k = 0; k < 12 + (i % 3) * 5; k++) {
        px(c, lx + dir * k * 0.62 + (wind ? -k * 0.2 : 0), ly - k * 0.82, k > 8 ? P.foliageLight : P.foliage, 1);
      }
    }
  })();

  // 窗边轻纱
  (function curtain() {
    const cx0 = 84, y0 = 52, hh = 118;
    const sw = wind ? 8 : 0;
    for (let yy = 0; yy < hh; yy += 2) {
      const t = yy / hh;
      const off = Math.round(Math.sin(t * 2.2 + 0.4) * 3 + sw * t * t);
      c.save();
      c.globalAlpha = 0.82;
      const col = mix(P.gold, P.cloth, 0.34);
      const colHi = mix(col, '#fff2d0', 0.36);
      const colD = mix(col, P.woodDark, 0.36);
      rect(c, cx0 + off, y0 + yy, 12, 2, col);
      rect(c, cx0 + off, y0 + yy, 2, 2, colHi);
      rect(c, cx0 + off + 5, y0 + yy, 2, 2, colD);
      rect(c, cx0 + off + 12, y0 + yy, 3, 2, colD);
      rect(c, cx0 + off + 1, y0 + yy, 1, 2, mix(colHi, '#ffffff', 0.25));
      c.restore();
    }
    // 束带
    rect(c, cx0 + 2 + Math.round(sw * 0.5), y0 + 74, 16, 4, mix(P.gold, P.cloth, 0.3));
    rect(c, cx0 + 2 + Math.round(sw * 0.5), y0 + 74, 16, 1, P.gold);
    rect(c, cx0 + 8 + Math.round(sw * 0.5), y0 + 78, 2, 12, P.cloth);
    // 帘杆
    rect(c, 12, 46, 104, 4, P.woodDark);
    rect(c, 12, 46, 104, 1, mix(P.wood, P.woodLight, 0.5));
    pxCircle(c, 12, 48, 3, P.gold, 1);
    pxCircle(c, 116, 48, 3, P.gold, 1);
  })();

  /* ---------- 素墙上的挂画（左侧） ---------- */
  hangingScroll(c, 100, 62, 30, 62, P, { motif: 'mountain', ink: P.inkSoft, paper: mix(P.wall, '#fff4dc', 0.34), seed: 9 });
  // 小幅花鸟/竹
  hangingScroll(c, 258, 58, 24, 44, P, { motif: 'bamboo', ink: P.inkSoft, paper: mix(P.wall, '#fff4dc', 0.3), seed: 11 });

  /* ---------- 屏风（右中景） ---------- */
  (function screen() {
    const x0 = 268, y0 = 98, pw = 22, ph = 126;
    // 屏风底影
    c.save(); c.globalAlpha = 0.26; rect(c, x0 + 4, y0 + 6, pw * 3 + 8, ph, P.ink); c.restore();
    for (let p = 0; p < 3; p++) {
      const x = x0 + p * (pw + 2);
      const lean = p === 0 ? 0 : 0;
      // 木框
      rect(c, x, y0, pw, ph, P.woodDark);
      rect(c, x, y0, pw, 3, mix(P.wood, P.woodLight, 0.5));
      rect(c, x, y0, 2, ph, mix(P.wood, P.woodLight, 0.35));
      rect(c, x + pw - 2, y0, 2, ph, P.woodDeep);
      // 画心
      const pp = mix(P.wall, '#fff4dc', 0.28);
      rect(c, x + 3, y0 + 5, pw - 6, ph - 10, pp);
      rect(c, x + 3, y0 + 5, pw - 6, 2, mix(pp, P.wallShade, 0.5));
      c.save();
      c.beginPath(); c.rect(x + 3, y0 + 5, pw - 6, ph - 10); c.clip();
      // 每扇不同画面：远山 / 墨竹 / 梅枝
      if (p === 0) {
        fillPoly(c, [[x + 2, y0 + 92], [x + 9, y0 + 62], [x + 15, y0 + 74], [x + 20, y0 + 54], [x + 26, y0 + 92]], mix(P.inkSoft, pp, 0.55));
        fillPoly(c, [[x + 2, y0 + 100], [x + 8, y0 + 84], [x + 15, y0 + 90], [x + 20, y0 + 78], [x + 26, y0 + 100]], mix(P.inkSoft, pp, 0.38));
        rect(c, x + 16, y0 + 98, 4, 4, P.cloth);
      } else if (p === 1) {
        line(c, x + 11, y0 + 112, x + 9, y0 + 22, mix(P.inkSoft, P.foliage, 0.4), 2);
        line(c, x + 9, y0 + 26, x + 14, y0 + 14, mix(P.inkSoft, P.foliage, 0.4), 1);
        for (let i = 0; i < 5; i++) {
          const lx = x + 5 + (i % 2) * 7, ly = y0 + 26 + i * 13;
          for (let k = 0; k < 8; k++) px(c, lx + (i % 2 ? k * 0.5 : -k * 0.5), ly + k * 0.6, mix(P.inkSoft, P.foliage, 0.5), 1);
        }
        rect(c, x + 16, y0 + 116, 4, 4, P.cloth);
      } else {
        line(c, x + 4, y0 + 82, x + 19, y0 + 60, mix(P.inkSoft, P.woodDark, 0.3), 2);
        line(c, x + 11, y0 + 71, x + 15, y0 + 42, mix(P.inkSoft, P.woodDark, 0.3), 1);
        for (let i = 0; i < 9; i++) px(c, x + 5 + ((i * 7) % 14), y0 + 44 + ((i * 11) % 40), P.cloth, 2);
        rect(c, x + 16, y0 + 116, 4, 4, P.cloth);
      }
      c.restore();
    }
    // 屏风顶饰
    rect(c, x0 - 2, y0 - 4, pw * 3 + 8, 5, P.woodDark);
    rect(c, x0 - 2, y0 - 4, pw * 3 + 8, 2, mix(P.wood, P.woodLight, 0.5));
    for (let p = 0; p < 3; p++) { px(c, x0 + p * (pw + 2) + 10, y0 - 7, P.gold, 3); }
    // 底脚
    rect(c, x0 - 2, y0 + ph, pw * 3 + 8, 5, P.woodDark);
    rect(c, x0 - 2, y0 + ph, pw * 3 + 8, 2, mix(P.wood, P.woodLight, 0.4));
  })();

  /* ---------- 圆窗（妆台上方） ---------- */
  roundWindow(c, 382, 86, 28, P, {
    lit: false, cross: true, frame: P.woodDark, ringW: 4,
    content: (cc) => {
      for (let yy = 56; yy < 118; yy += 2) {
        const f = (yy - 56) / 62;
        const idx = Math.min(P.sky.length - 2, Math.floor(f * (P.sky.length - 1)));
        rect(cc, 352, yy, 62, 2, P.sky[idx]);
      }
      if (night) {
        glow(cc, 394, 78, 24, P.moonHalo, 0.55, 2.0);
        pxCircle(cc, 394, 78, 7, P.moon, 1);
        pxCircle(cc, 396, 81, 4, P.moonShade, 1);
      } else if (dusk) {
        glow(cc, 400, 96, 28, '#ffb060', 0.62, 2.0);
        pxCircle(cc, 400, 96, 7, '#ffe0a0', 1);
      } else if (!rain) {
        glow(cc, 372, 76, 26, P.skyGlow, 0.5, 2.0);
        pxCircle(cc, 372, 76, 5, '#fff6d8', 1);
      }
      ridge(cc, 352, 414, 110, 16, 521, P.hillFar, { freq: 1.5, rim: mix(P.hillFar, P.skyGlow, 0.5), snow: snow ? P.snow : null, snowA: 0.6 });
      ridge(cc, 352, 414, 118, 10, 523, P.hillMid, { freq: 2.0 });
      // 竹影
      const wl = wind ? -7 : 0;
      bambooStalk(cc, 366, 130, 58, 4, P, { lean: wl, cols: { dark: mix(P.foliageDark, P.hillNear, 0.3), mid: mix(P.foliage, P.hillMid, 0.25), light: mix(P.foliageLight, P.hillFar, 0.25) }, seed: 31, snow, leafScale: 1.0 });
      bambooStalk(cc, 408, 130, 66, 3, P, { lean: wl * 0.7, cols: { dark: mix(P.foliageDark, P.hillNear, 0.35), mid: mix(P.foliage, P.hillMid, 0.3), light: mix(P.foliageLight, P.hillFar, 0.3) }, seed: 33, snow, leafScale: 0.9 });
      if (rain) drawRain(cc, env, { strength: 0.5, x0: 352, x1: 414, y0: 56, y1: 118 });
      if (snow) drawSnow(cc, env, { strength: 0.45, x0: 352, x1: 414, y0: 56, y1: 118 });
    },
  });

  /* ---------- 左：矮柜与织物 ---------- */
  (function cabinet() {
    // 柜体
    c.save(); c.globalAlpha = 0.3; rect(c, 8, 244, 66, 5, P.ink); c.restore();
    rect(c, 6, 200, 64, 44, mix(P.wood, P.woodDark, 0.4));
    rect(c, 6, 200, 64, 5, mix(P.wood, P.woodLight, 0.42));
    rect(c, 6, 200, 64, 1, mix(P.wood, P.woodLight, 0.68));
    rect(c, 6, 205, 64, 2, P.woodDeep);
    for (let xx = 22; xx < 68; xx += 22) {
      rect(c, xx, 208, 2, 32, P.woodDeep);
      rect(c, xx + 2, 208, 1, 32, mix(P.wood, P.woodLight, 0.36));
    }
    rect(c, 6, 238, 64, 6, P.woodDeep);
    rect(c, 8, 240, 60, 2, mix(P.wood, P.woodLight, 0.32));
    // 铜环
    for (const hx of [28, 48]) { pxCircle(c, hx, 220, 3, P.gold, 1); pxCircle(c, hx, 220, 1.4, P.woodDeep, 1); }
    // 柜上叠衣
    const cloths = [[14, 189, 26, 6, mix(P.cloth, P.woodDark, 0.3)], [16, 183, 22, 6, mix(P.wall, '#f2e8d0', 0.55)], [15, 177, 24, 6, mix(P.foliage, P.woodDark, 0.3)], [18, 192, 18, 4, mix(P.gold, P.cloth, 0.35)]];
    for (const [cx0, cy0, cw, ch, cc] of cloths) {
      rect(c, cx0, cy0, cw, ch, cc);
      rect(c, cx0, cy0, cw, 1, lt(cc, 0.35));
      rect(c, cx0 + 2, cy0 + 2, cw - 4, 1, rgba(P.woodDeep, 0.4));
      rect(c, cx0 + cw - 3, cy0, 3, ch, dk(cc, 0.7));
    }
    // 花瓶与梅
    vase(c, 54, 200, 12, 22, mix(P.wall, '#d9e4dc', 0.42), '#fffaf0', P.cloth);
    plumBranch(c, 54, 178, 30, 1, P, { seed: 12, flower: mix(P.cloth, '#ffd0c0', 0.2) });
    // 小灯（夜里）
    if (lampOn) {
      c.save(); c.globalAlpha = 0.35 * lamp; rect(c, 6, 200, 64, 44, P.warm); c.restore();
    }
    // 柜边绣鞋
    pxEllipse(c, 84, 250, 8, 3, mix(P.cloth, P.woodDark, 0.35), 1);
    pxEllipse(c, 82, 249, 5, 2, mix(P.cloth, P.gold, 0.3), 1);
    px(c, 80, 248, P.gold, 2);
  })();

  /* ---------- 地毯（人物脚下，保持整洁） ---------- */
  patternRug(c, 76, 234, 226, 34, P, {
    base: mix(P.cloth, P.woodDark, 0.52), trim: mix(P.gold, P.cloth, 0.28), dark: mix(P.clothDark, P.ink, 0.3), fringe: false,
  });
  // 毯边流苏
  for (let xx = 80; xx < 300; xx += 6) rect(c, xx, 268, 1, 3, mix(P.gold, P.cloth, 0.3));
  // 毯面暖光
  if (lampOn) glow(c, 196, 246, 84, P.warm, 0.18 * lamp, 2, 1.5, 0.55);

  /* ---------- 木地板（地毯两侧） ---------- */
  // 左右露出的地板：用木地板铺满再压上地毯（已铺地毯，补两侧）
  woodFloor(c, 0, 76, 230, 270, P, { seed: 41, rows: 3, base: mix(P.woodDark, P.wood, 0.5), dark: mix(P.woodDark, '#141018', 0.35), light: mix(P.wood, P.woodLight, 0.55) });
  woodFloor(c, 302, 480, 230, 270, P, { seed: 43, rows: 3, base: mix(P.woodDark, P.wood, 0.48), dark: mix(P.woodDark, '#141018', 0.35), light: mix(P.wood, P.woodLight, 0.52) });
  // 地板与墙交界
  rect(c, 0, 228, W, 3, rgba('#100c0e', 0.45));

  /* ---------- 右侧：高脚烛台 ---------- */
  candle(c, 322, 240, 50, P, { lit: true, s: 1.05, glowAmt: 0.5 + lamp * 0.55 });

  /* ---------- 妆台与铜镜 ---------- */
  (function vanity() {
    const x0 = 336, x1 = 414, top = 198;
    // 台影
    c.save(); c.globalAlpha = 0.34; rect(c, x0 + 4, 242, x1 - x0, 6, P.ink); c.restore();
    // 台腿
    rect(c, x0 + 4, top + 8, 7, 40, P.woodDark); rect(c, x0 + 4, top + 8, 2, 40, mix(P.wood, P.woodLight, 0.42));
    rect(c, x1 - 11, top + 8, 7, 40, P.woodDark); rect(c, x1 - 11, top + 8, 2, 40, mix(P.wood, P.woodLight, 0.42));
    rect(c, x0 + 11, top + 12, x1 - x0 - 22, 22, mix(P.wood, P.woodDark, 0.3));
    // 抽屉
    rect(c, x0 + 16, top + 14, 22, 16, mix(P.wood, P.woodDark, 0.42));
    rect(c, x0 + 16, top + 14, 22, 2, mix(P.wood, P.woodLight, 0.5));
    rect(c, x0 + 41, top + 14, 22, 16, mix(P.wood, P.woodDark, 0.42));
    rect(c, x0 + 41, top + 14, 22, 2, mix(P.wood, P.woodLight, 0.5));
    pxCircle(c, x0 + 27, top + 22, 2.4, P.gold, 1);
    pxCircle(c, x0 + 52, top + 22, 2.4, P.gold, 1);
    // 台面
    rect(c, x0, top, x1 - x0, 7, P.woodDark);
    rect(c, x0, top, x1 - x0, 3, mix(P.wood, P.woodLight, 0.58));
    rect(c, x0, top, x1 - x0, 1, mix(P.wood, '#fff0d0', 0.4));
    rect(c, x0, top + 7, x1 - x0, 2, P.woodDeep);
    // 台布
    fillPoly(c, [[x0 + 22, top], [x0 + 50, top], [x0 + 53, top + 16], [x0 + 19, top + 16]], mix(P.cloth, P.woodDark, 0.34));
    rect(c, x0 + 22, top, 28, 2, mix(P.gold, P.cloth, 0.3));
    for (let i = 0; i < 3; i++) rect(c, x0 + 26 + i * 7, top + 8, 4, 2, rgba(P.gold, 0.55));

    // 铜镜架
    rect(c, x0 + 32, top - 20, 32, 22, P.woodDark);
    fillPoly(c, [[x0 + 36, top - 2], [x0 + 36, top - 10], [x0 + 40, top - 18], [x0 + 48, top - 18], [x0 + 52, top - 10], [x0 + 52, top - 2]], mix(P.wood, P.woodDark, 0.35));
    rect(c, x0 + 39, top - 14, 12, 2, P.gold);
    // 镜面
    const mc = x0 + 36, my = 160;
    glow(c, mc, my, 40, P.warm, (0.18 + 0.28 * lamp), 2.0);
    pxCircle(c, mc, my, 21, P.woodDark, 1);
    pxCircle(c, mc, my, 20, mix(P.gold, P.woodDark, 0.26), 1);
    pxCircle(c, mc, my, 18, mix(P.gold, '#e8d4a0', 0.4), 1);
    // 镜面反光
    pxCircle(c, mc, my, 16, mix(P.gold, '#f0e0b0', 0.35), 1);
    c.save();
    c.beginPath(); c.arc(mc, my, 16, 0, Math.PI * 2); c.clip();
    for (let yy = my - 16; yy < my + 16; yy += 2) {
      for (let xx = mc - 16; xx < mc + 16; xx += 2) {
        const d = Math.hypot(xx - mc + 1, yy - my + 1) / 16;
        if (bayer(xx, yy) < 0.3 + d * 0.3) rect(c, xx, yy, 2, 2, mix(P.gold, '#8a6a3a', 0.45));
        if (bayer(xx + 2, yy) > 0.9) rect(c, xx, yy, 2, 2, '#fff6d8');
      }
    }
    // 镜中烛影
    glow(c, mc + 4, my - 2, 12, P.warm, 0.55 + 0.2 * lamp, 2.0);
    rect(c, mc + 3, my - 8, 3, 7, P.fire);
    rect(c, mc + 4, my - 10, 1, 4, '#fff0b8');
    // 斜向高光
    c.save(); c.globalAlpha = 0.5; c.strokeStyle = '#fff6dc'; c.lineWidth = 2;
    c.beginPath(); c.arc(mc, my, 11, Math.PI * 1.08, Math.PI * 1.44); c.stroke(); c.restore();
    c.restore();
    // 镜框雕花
    for (let a = 0; a < 10; a++) {
      const ang = a / 10 * Math.PI * 2;
      pxCircle(c, mc + Math.cos(ang) * 20.5, my + Math.sin(ang) * 20.5, 1.6, P.gold, 1);
    }
    pxCircle(c, mc, my - 22, 3, P.gold, 1);
    px(c, mc - 1, my - 24, P.cloth, 2);
    // 镜架底座
    rect(c, mc - 12, top - 4, 24, 5, P.woodDark);
    rect(c, mc - 12, top - 4, 24, 2, mix(P.wood, P.woodLight, 0.5));

    // 台面小物：首饰盒
    rect(c, x0 + 6, top - 9, 16, 9, mix(P.cloth, P.woodDark, 0.35));
    rect(c, x0 + 6, top - 10, 16, 3, mix(P.wood, P.woodLight, 0.35));
    rect(c, x0 + 12, top - 12, 4, 3, P.gold);
    for (let i = 0; i < 3; i++) px(c, x0 + 8 + i * 4, top - 5, P.gold, 2);
    // 发簪
    line(c, x0 + 30, top - 2, x0 + 40, top - 8, P.gold, 1);
    pxCircle(c, x0 + 41, top - 9, 2, P.cloth, 1);
    line(c, x0 + 32, top - 1, x0 + 43, top - 5, mix(P.wall, '#fff4dc', 0.5), 1);
    // 粉盒
    pxEllipse(c, x0 + 62, top - 2, 6, 2.4, mix(P.wall, '#f2e8d0', 0.5), 1);
    pxEllipse(c, x0 + 62, top - 4, 6, 2.4, mix(P.wall, '#fff8e8', 0.65), 1);
    px(c, x0 + 60, top - 6, P.cloth, 2);
    // 小烛
    candle(c, x0 + 74, top - 2, 9, P, { lit: true, s: 0.62, glowAmt: 0.45 + lamp * 0.35 });
    // 香炉
    incenseBurner(c, x0 + 20, top - 2, 0.5, P, { lit: true, smoke: true, glowAmt: 0.3 + lamp * 0.3, seed: 5 });
    // 小瓶梅
    vase(c, x0 + 57, top - 2, 8, 14, mix(P.wall, '#d9e4dc', 0.45), '#fffaf0', P.cloth);
    plumBranch(c, x0 + 57, top - 16, 22, 1, P, { seed: 9, flower: mix(P.cloth, '#ffd0c0', 0.25) });
  })();

  /* ---------- 衣架与华服（右侧） ---------- */
  (function rack() {
    // 架影
    c.save(); c.globalAlpha = 0.3; rect(c, 416, 248, 64, 5, P.ink); c.restore();
    // 立柱
    for (const px0 of [420, 474]) {
      rect(c, px0, 108, 5, 140, P.woodDark);
      rect(c, px0, 108, 2, 140, mix(P.wood, P.woodLight, 0.48));
      rect(c, px0 - 4, 246, 13, 5, P.woodDark);
      rect(c, px0 - 4, 246, 13, 2, mix(P.wood, P.woodLight, 0.4));
      px(c, px0 + 1, 104, P.gold, 3);
    }
    // 顶横杆
    rect(c, 416, 110, 68, 5, P.woodDark);
    rect(c, 416, 110, 68, 2, mix(P.wood, P.woodLight, 0.55));
    rect(c, 416, 115, 68, 1, P.woodDeep);
    // 挂衣：三件（朱砂长袍 / 月白长衫 / 青竹氅）
    // 1) 朱砂长袍（金边、宽袖）
    (function robeA() {
      const x = 430, y = 122;
      const main = mix(P.cloth, '#c8522f', 0.34);
      const mainD = mix(main, P.woodDark, 0.34);
      const mainL = mix(main, '#ffc890', 0.28);
      line(c, x + 8, 116, x + 2, y + 2, P.woodDark, 1);
      line(c, x + 8, 116, x + 14, y + 2, P.woodDark, 1);
      px(c, x + 8, 115, P.gold, 2);
      // 后袖
      fillPoly(c, [[x - 9, y + 10], [x - 14, y + 22], [x - 15, y + 54], [x - 8, y + 56], [x - 5, y + 28]], mainD);
      fillPoly(c, [[x + 20, y + 10], [x + 26, y + 22], [x + 27, y + 54], [x + 20, y + 56], [x + 18, y + 28]], mainD);
      // 衣身
      fillPoly(c, [[x - 6, y + 10], [x + 6, y + 2], [x + 18, y + 10], [x + 20, y + 34], [x + 21, y + 74], [x + 19, y + 84], [x - 7, y + 84], [x - 9, y + 74], [x - 8, y + 34]], main);
      fillPoly(c, [[x + 8, y + 12], [x + 18, y + 10], [x + 20, y + 34], [x + 21, y + 74], [x + 19, y + 84], [x + 9, y + 84]], mainD);
      fillPoly(c, [[x - 6, y + 12], [x, y + 8], [x + 1, y + 60], [x - 4, y + 58]], mainL);
      // 交领（月白内衬 + 金缘）
      fillPoly(c, [[x + 2, y + 3], [x + 7, y + 2], [x + 12, y + 20], [x + 9, y + 28], [x + 4, y + 16]], mix(P.wall, '#fff4dc', 0.55));
      fillPoly(c, [[x + 7, y + 2], [x + 11, y + 3], [x + 15, y + 22], [x + 12, y + 30], [x + 8, y + 22]], mix(P.gold, P.cloth, 0.2));
      // 宽袖垂下
      fillPoly(c, [[x - 9, y + 12], [x - 12, y + 20], [x - 12, y + 50], [x - 6, y + 54], [x - 4, y + 28]], main);
      fillPoly(c, [[x - 12, y + 48], [x - 6, y + 52], [x - 5, y + 56], [x - 12, y + 54]], P.gold);
      fillPoly(c, [[x + 20, y + 12], [x + 23, y + 20], [x + 23, y + 50], [x + 17, y + 54], [x + 15, y + 28]], mainD);
      fillPoly(c, [[x + 17, y + 50], [x + 23, y + 48], [x + 23, y + 54], [x + 17, y + 56]], P.gold);
      // 腰带与佩绦
      rect(c, x - 8, y + 42, 28, 4, '#2a2226');
      rect(c, x - 8, y + 42, 28, 1, mix(P.gold, P.wall, 0.3));
      rect(c, x + 2, y + 43, 7, 7, P.gold);
      rect(c, x + 4, y + 44, 3, 5, P.cloth);
      rect(c, x + 5, y + 50, 3, 16, P.gold);
      rect(c, x + 6, y + 52, 1, 12, mix(P.gold, P.cloth, 0.5));
      // 下摆金边
      rect(c, x - 8, y + 80, 28, 3, P.gold);
      rect(c, x - 8, y + 80, 28, 1, mix(P.gold, '#fff4dc', 0.45));
      rect(c, x + 5, y + 66, 5, 8, P.gold);
      for (let i = 0; i < 4; i++) { px(c, x - 3 + (i % 2) * 9, y + 26 + i * 11, mix(P.gold, main, 0.4), 2); px(c, x - 1 + (i % 2) * 9, y + 24 + i * 11, P.gold, 1); }
      rect(c, x - 7, y + 82, 26, 3, rgba(P.woodDeep, 0.45));
    })();
    // 2) 月白长衫（竹青边、金带）
    (function robeB() {
      const x = 450, y = 124;
      const body = mix(P.wall, '#f6eeda', 0.58);
      const bodyD = mix(body, P.wallShade, 0.45);
      const jade = mix(P.foliage, '#93b07e', 0.4);
      line(c, x + 7, 116, x + 1, y + 2, P.woodDark, 1);
      line(c, x + 7, 116, x + 13, y + 2, P.woodDark, 1);
      px(c, x + 7, 115, P.gold, 2);
      fillPoly(c, [[x - 8, y + 10], [x - 13, y + 22], [x - 13, y + 50], [x - 7, y + 54], [x - 4, y + 28]], bodyD);
      fillPoly(c, [[x + 18, y + 10], [x + 23, y + 22], [x + 24, y + 50], [x + 18, y + 54], [x + 15, y + 28]], bodyD);
      fillPoly(c, [[x - 5, y + 10], [x + 6, y + 2], [x + 17, y + 10], [x + 19, y + 34], [x + 20, y + 78], [x + 18, y + 88], [x - 6, y + 88], [x - 8, y + 78], [x - 7, y + 34]], body);
      fillPoly(c, [[x + 8, y + 12], [x + 17, y + 10], [x + 19, y + 34], [x + 20, y + 78], [x + 18, y + 88], [x + 9, y + 88]], bodyD);
      fillPoly(c, [[x - 4, y + 12], [x + 1, y + 8], [x + 2, y + 64], [x - 3, y + 60]], mix(body, '#ffffff', 0.5));
      // 竹青交领
      fillPoly(c, [[x + 2, y + 3], [x + 6, y + 2], [x + 11, y + 20], [x + 8, y + 28], [x + 4, y + 16]], mix(body, '#ffffff', 0.4));
      fillPoly(c, [[x + 6, y + 2], [x + 10, y + 3], [x + 14, y + 22], [x + 11, y + 30], [x + 7, y + 22]], jade);
      fillPoly(c, [[x - 8, y + 12], [x - 11, y + 20], [x - 11, y + 48], [x - 6, y + 52], [x - 3, y + 28]], body);
      fillPoly(c, [[x - 11, y + 46], [x - 6, y + 50], [x - 5, y + 54], [x - 11, y + 52]], jade);
      fillPoly(c, [[x + 19, y + 12], [x + 22, y + 20], [x + 22, y + 48], [x + 17, y + 52], [x + 14, y + 28]], bodyD);
      fillPoly(c, [[x + 17, y + 48], [x + 22, y + 46], [x + 22, y + 52], [x + 17, y + 54]], jade);
      // 腰带、下摆
      rect(c, x - 7, y + 42, 26, 4, mix(jade, P.woodDark, 0.25));
      rect(c, x - 7, y + 42, 26, 1, mix(jade, '#fff4dc', 0.35));
      rect(c, x + 2, y + 43, 6, 6, P.gold);
      rect(c, x + 4, y + 49, 2, 14, P.gold);
      rect(c, x - 7, y + 84, 26, 3, jade);
      rect(c, x - 7, y + 84, 26, 1, mix(jade, '#fff4dc', 0.4));
      for (let i = 0; i < 4; i++) { px(c, x + 3 + (i % 2) * 8, y + 26 + i * 12, rgba(jade, 0.8), 2); px(c, x + 5 + (i % 2) * 8, y + 23 + i * 12, rgba(jade, 0.6), 1); }
      rect(c, x - 6, y + 86, 24, 3, rgba(P.woodDeep, 0.4));
    })();
    // 3) 青竹氅（挂最右）
    (function robeC() {
      const x = 467, y = 128;
      const body = mix(P.foliage, P.foliageDark, 0.3);
      line(c, x + 5, 116, x + 5, y + 2, P.woodDark, 1);
      px(c, x + 5, 115, P.gold, 2);
      fillPoly(c, [[x - 4, y + 6], [x + 5, y + 2], [x + 13, y + 8], [x + 14, y + 40], [x + 15, y + 82], [x + 13, y + 90], [x - 6, y + 90], [x - 8, y + 82], [x - 8, y + 40]], body);
      fillPoly(c, [[x + 5, y + 6], [x + 13, y + 8], [x + 14, y + 40], [x + 15, y + 82], [x + 13, y + 90], [x + 5, y + 90]], mix(body, P.ink, 0.35));
      fillPoly(c, [[x - 4, y + 8], [x + 1, y + 4], [x - 1, y + 60], [x - 4, y + 56]], mix(body, '#c8d4a8', 0.28));
      fillPoly(c, [[x - 2, y + 3], [x + 3, y + 2], [x + 5, y + 16], [x + 2, y + 20]], mix(P.wall, '#f0e8d0', 0.5));
      rect(c, x - 7, y + 42, 21, 4, P.gold);
      rect(c, x + 1, y + 43, 5, 5, mix(P.gold, P.cloth, 0.3));
      rect(c, x - 7, y + 86, 22, 3, mix(P.gold, body, 0.35));
      for (let i = 0; i < 5; i++) { px(c, x - 1 + (i % 2) * 6, y + 26 + i * 10, mix(P.foliageLight, P.gold, 0.35), 2); }
      rect(c, x - 6, y + 88, 21, 3, rgba(P.woodDeep, 0.4));
    })();
    // 架侧挂的斗笠与轻纱
    pxEllipse(c, 419, 152, 11, 5, mix(P.woodLight, P.wood, 0.35), 1);
    pxEllipse(c, 419, 150, 9, 4, mix(P.woodLight, '#f0dcb0', 0.45), 1);
    rect(c, 414, 148, 10, 2, P.woodDark);
    px(c, 419, 144, P.cloth, 2);
    // 架上披帛
    for (let yy = 0; yy < 34; yy += 2) {
      const off = Math.round(Math.sin(yy * 0.16 + 1) * 1.5 + (wind ? yy * 0.16 : 0));
      rect(c, 480 + off, 120 + yy, 5, 2, mix(P.cloth, P.gold, 0.4));
    }
    // 烛光提亮衣架
    if (lampOn) { c.save(); c.globalAlpha = 0.12 + 0.14 * lamp; rect(c, 420, 110, 60, 136, P.warm); c.restore(); }
  })();

  /* ---------- 低位圆凳与绣垫（妆台前） ---------- */
  (function stool() {
    pxEllipse(c, 372, 254, 16, 6, mix(P.cloth, P.woodDark, 0.4), 1);
    pxEllipse(c, 372, 251, 15, 6, mix(P.cloth, P.gold, 0.22), 1);
    pxEllipse(c, 372, 250, 11, 4, mix(P.cloth, '#d8a070', 0.3), 1);
    for (let i = 0; i < 4; i++) px(c, 366 + i * 4, 251 + (i % 2), P.gold, 1);
    rect(c, 364, 255, 3, 10, P.woodDark); rect(c, 377, 255, 3, 10, P.woodDark);
    pxEllipse(c, 372, 258, 13, 4, mix(P.cloth, P.gold, 0.25), 1);
  })();

  /* ---------- 悬挂宫灯（右侧上方） ---------- */
  lantern(c, 250, 44, 12, 14, P, { lit: lampOn, glowAmt: 0.5 + lamp * 0.72, string: 20, sway: wind ? 2 : 0, seed: 51 });
  lantern(c, 462, 40, 11, 13, P, { lit: lampOn, glowAmt: 0.5 + lamp * 0.68, string: 16, sway: wind ? 2 : 0, seed: 53 });

  /* ---------- 整体光氛围 ---------- */
  // 右侧烛暖漫射
  glow(c, 340, 170, 190, P.warm, 0.18 + 0.14 * lamp, 2.0);
  // 窗侧冷光/天光
  if (morning || noon) {
    glow(c, 52, 104, 110, P.skyGlow, 0.16, 2.0);
  } else if (night) {
    glow(c, 52, 100, 90, '#9ab0cc', 0.16, 2.0);
  }
  // 晨/午：窗光斜落在地毯与地板上
  if (!rain && (morning || noon)) {
    lightShaft(c, 56, 150, 176, 256, 46, morning ? P.skyGlow : '#fff6d8', morning ? 0.16 : 0.11);
    // 光尘
    const dr = rng(91);
    for (let i = 0; i < 18; i++) {
      const t = dr(), x = 58 + t * 112 + (dr() - 0.5) * 30, y = 154 + t * 92 + (dr() - 0.5) * 24;
      c.save(); c.globalAlpha = 0.35 + dr() * 0.35;
      px(c, x, y, '#fff6d8', 1);
      c.restore();
    }
  }
  if (dusk && !rain) lightShaft(c, 52, 152, 150, 250, 42, '#ffc47a', 0.14);
  if (night) lightShaft(c, 54, 152, 160, 250, 40, '#b8c8e0', 0.08);

  /* ---------- 天气的室内可见部分 ---------- */
  if (rain) {
    // 窗下溅湿的反光
    c.save(); c.globalAlpha = 0.35 * (night ? 0.7 : 1);
    for (let i = 0; i < 5; i++) rect(c, 24 + i * 11, 250 + (i % 2) * 3, 8 + (i % 3) * 4, 1, P.waterHi);
    c.restore();
    // 窗台滴水
    for (let i = 0; i < 4; i++) {
      const dx = 30 + i * 13;
      c.save(); c.globalAlpha = 0.5;
      rect(c, dx, winY + winH + 2 + (i % 2) * 2, 1, 5, mix(P.waterHi, '#ffffff', 0.4));
      c.restore();
    }
  }
  if (snow) {
    // 窗台积雪与冷光
    c.save(); c.globalAlpha = 0.5;
    pxEllipse(c, 110, 250, 26, 3, P.snow, 1);
    c.restore();
    glow(c, 52, 110, 90, '#dfeaf4', 0.12, 2.0);
  }
  if (wind) {
    // 室内飘入的落花与竹叶
    drawWindMotes(c, env, { count: 9, seed: 171, x0: 16, x1: 250, y0: 60, y1: 250, colors: ['#e8b0a0', '#c9563a', '#8a9a60', '#d9b06a'] });
    // 烛火轻晃
    if (lampOn) {
      for (const [fx, fy] of [[322, 176], [318, 184]]) px(c, fx - 1, fy, '#ffd98a', 1);
    }
  }
  if (night) {
    for (let y = 0; y < 16; y += 2) { c.save(); c.globalAlpha = 0.2 * (1 - y / 16); rect(c, 0, y, W, 2, '#060a12'); c.restore(); }
  }
}
/* ==========================================================================
 * 标题封面：夜色汴京 · 月下桥头
 * 左侧约 40% 留给标题（暗天空/远山/雾/松枝/芦苇）；右侧 55% 焦点：
 * 大月、层叠远山、飞檐楼阁灯火、石桥水面、披风佩刀侠客背影、落花流萤
 * ========================================================================== */
function drawTitle(c, env) {
  const { P } = env;
  const sky = ['#070c1a', '#0a1426', '#101e35', '#182b44', '#223a50', '#2f4c5c', '#44565c', '#665c54'];

  /* ---------- 天空与星月 ---------- */
  drawSky(c, sky, 216);
  // 地平线暖霭
  glow(c, 360, 200, 190, '#e8a45c', 0.24, 2.2, 1.6, 0.55);
  // 星子：右侧让位给月亮
  stars(c, 130, 9001, '#f2ecd8', 150, { ex: [394, 62, 48] });
  stars(c, 30, 9002, '#fff6e0', 80, { x0: 200, x1: 480, ex: [394, 62, 44], bright: 0.8 });
  // 大月亮（温润、略偏暖）
  drawMoon(c, 394, 62, 28, P, {
    halo: 3.5, haloA: 0.54, body: '#fbf0c8', shade: '#e6d3a0', moonHalo: '#f4dfa8',
    veil: '#2c4058',
  });
  // 月晕外圈淡暖光
  glow(c, 394, 62, 150, '#f0c078', 0.16, 2.2);
  // 横云：几缕薄云拂过月下，右侧暖边
  cloud(c, 250, 96, 150, 15, '#1a2a40', '#0f1a2c', 31, 0.72, { bumps: 4 });
  cloud(c, 330, 112, 128, 14, '#2a3448', '#162033', 33, 0.62, { bumps: 4 });
  cloud(c, 48, 74, 150, 17, '#16243a', '#0d1728', 35, 0.7, { bumps: 4 });
  cloud(c, 128, 42, 110, 13, '#1a2a40', '#101b2e', 37, 0.55, { bumps: 3 });
  // 月前薄云丝
  c.save();
  c.globalAlpha = 0.34;
  rect(c, 366, 76, 66, 2, '#3a4a5c');
  rect(c, 378, 80, 56, 2, '#2e3e52');
  rect(c, 388, 86, 42, 1, '#2a3a4e');
  c.restore();
  // 掠过月下的归鸟
  birds(c, [[334, 86, 1.3], [350, 78, 1.1], [364, 84, 0.9], [322, 96, 0.8]], rgba('#0a1018', 0.85));

  /* ---------- 层叠远山与雾 ---------- */
  ridge(c, 0, 480, 178, 46, 811, '#2e465a', { freq: 0.52, rim: '#c98f62', rimA: 0.42 });
  mist(c, 150, 26, '#7f8e96', 0.34, 81, 0, 480);
  ridge(c, 0, 480, 196, 34, 813, '#1e3246', { freq: 0.8, rim: '#b07a58', rimA: 0.4 });
  mist(c, 170, 22, '#647684', 0.36, 83, 0, 480);
  ridge(c, 0, 480, 212, 22, 815, '#122234', { freq: 1.1, rim: '#6a6670', rimA: 0.3 });

  /* ---------- 左侧远城（暗、低对比，给标题留白） ---------- */
  // 远塔
  (function farPagoda() {
    const px0 = 204;
    const tiers = [[140, 24, 9, 8], [149, 21, 8, 8], [158, 18, 8, 8], [167, 15, 7, 8], [176, 12, 7, 10]];
    for (let i = 0; i < tiers.length; i++) {
      const [ty, tw, th, bh] = tiers[i];
      rect(c, px0 - tw * 0.24, ty, tw * 0.48, bh, '#1a2a3e');
      tiledRoof(c, px0, ty - 3, tw, 6, P, { tile: '#162436', dark: '#0d1828', light: '#3a4a5e', ornament: false, tipLift: 3, ridgeFrac: 0.5 });
      if (i === 1 || i === 3) { rect(c, px0 - 1, ty + 4, 3, 3, '#e8b060'); glow(c, px0, ty + 5, 9, '#f0b868', 0.4, 2.0); }
    }
    rect(c, px0 - 1, 128, 2, 13, '#0d1828');
    pxCircle(c, px0, 127, 2, '#8a7a52', 1);
  })();
  // 远处城郭剪影
  fillPoly(c, [[0, 190], [0, 176], [26, 172], [52, 178], [84, 170], [120, 177], [150, 172], [176, 180], [200, 176], [222, 184], [240, 192], [240, 212], [0, 212]], '#0d1828');
  for (let x = 8; x < 230; x += 18) rect(c, x, 168 + ((x * 7) % 9), 8, 6, '#0d1828');
  // 左侧零星远灯（克制）
  for (const [lx, ly, s] of [[38, 184, 0.9], [62, 188, 0.7], [88, 182, 0.8], [118, 188, 0.7], [148, 186, 0.8], [176, 190, 0.6], [214, 194, 0.8]]) {
    glow(c, lx, ly, 11, '#f2b468', 0.34 * s, 2.0);
    rect(c, lx - 1, ly, 2, 2, '#ffd890');
  }
  // 左岸低矮树影
  for (const [tx, ty, tw, th] of [[22, 196, 20, 22], [70, 198, 18, 16], [112, 196, 22, 20], [158, 198, 16, 14], [192, 196, 18, 18]]) {
    pxEllipse(c, tx, ty - th * 0.5, tw, th * 0.55, '#0f1c2c', 1);
    pxEllipse(c, tx - 3, ty - th * 0.72, tw * 0.65, th * 0.36, '#152538', 1);
    if (tx % 3 === 0) pxEllipse(c, tx - 4, ty - th * 0.9, tw * 0.4, 2, '#5a6a78', 1);
  }
  mist(c, 188, 20, '#7a8a90', 0.32, 87, 0, 236);

  /* ---------- 右侧：汴京楼阁灯火 ---------- */
  const roofC = '#172238', roofD = '#0d1626', roofL = '#3e4e66';
  const warm = '#ffd98e', warmMid = '#f4b060', warmDeep = '#b8623a';
  // 远处塔楼（关楼式高阁）
  (function tower() {
    const px0 = 306;
    const tiers = [[124, 34, 11, 10], [136, 30, 10, 9], [147, 26, 9, 9], [158, 22, 9, 9], [169, 18, 8, 12]];
    for (let i = 0; i < tiers.length; i++) {
      const [ty, tw, th, bh] = tiers[i];
      rect(c, px0 - tw * 0.26, ty, tw * 0.52, bh, '#1b2a3e');
      rect(c, px0 + tw * 0.1, ty, tw * 0.16, bh, '#101b2c');
      tiledRoof(c, px0, ty - 3, tw, 7, P, { tile: roofC, dark: roofD, light: roofL, ornament: false, tipLift: 4, ridgeFrac: 0.52, rim: '#e0a05c' });
      if (i === 1 || i === 3) { rect(c, px0 - 2, ty + 4, 4, 4, warm); glow(c, px0, ty + 6, 12, '#f4b060', 0.44, 2.0); }
    }
    rect(c, px0 - 1, 112, 2, 12, '#0d1626');
    pxCircle(c, px0, 111, 2, '#c8a15a', 1);
    // 塔顶小旗
    if (true) {
      fillPoly(c, [[px0 + 2, 114], [px0 + 16, 111], [px0 + 13, 118], [px0 + 2, 119]], '#b5442c');
      rect(c, px0 + 2, 119, 2, 5, '#7c2e24');
    }
  })();

  // 主茶楼（两层，飞檐暖窗；整体右移，给桥头侠客留出天空剪影）
  (function teaHouse() {
    const x0 = 368, x1 = 440, mid = (x0 + x1) / 2; // 404
    // 楼基/河岸台
    rect(c, 336, 198, 144, 14, '#162438');
    rect(c, 336, 198, 144, 3, '#34465c');
    rect(c, 336, 198, 144, 1, '#8a7a62');
    for (let x = 338; x < 480; x += 18) { rect(c, x, 202, 1, 10, '#0c1524'); rect(c, x + 1, 203, 1, 8, '#2a3a50'); }
    // 一层墙身
    rect(c, x0, 166, x1 - x0, 34, '#1c283c');
    rect(c, x0, 166, x1 - x0, 3, '#101a2a');
    rect(c, x0, 166, 4, 34, '#101a2a');
    rect(c, x1 - 4, 166, 4, 34, '#101a2a');
    // 红柱
    for (const px0 of [x0 + 5, x0 + 29, x0 + 51, x0 + 67]) {
      rect(c, px0, 170, 4, 30, '#7a3428');
      rect(c, px0, 170, 1, 30, '#c05a3a');
      rect(c, px0, 170, 4, 2, '#e0a05c');
    }
    // 一层暖窗（三扇）
    for (const [wx0, ww] of [[x0 + 9, 16], [x0 + 33, 16], [x0 + 54, 13]]) {
      glow(c, wx0 + ww / 2, 183, 24, '#ffce80', 0.4, 2.0);
      rect(c, wx0, 175, ww, 18, '#ffdd98');
      for (let yy = 175; yy < 193; yy += 2) for (let xx = wx0; xx < wx0 + ww; xx += 2) {
        if (bayer(xx, yy) < ((yy - 175) / 18) * 0.7) rect(c, xx, yy, 2, 2, warmMid);
      }
      for (let xx = wx0 + 5; xx < wx0 + ww; xx += 6) rect(c, xx, 175, 2, 18, '#3a2a24');
      for (let yy = 181; yy < 193; yy += 6) rect(c, wx0, yy, ww, 2, '#3a2a24');
      // 窗内茶客剪影
      rect(c, wx0 + 4, 184, 5, 9, 'rgba(60,36,32,0.7)');
      pxCircle(c, wx0 + 6, 182, 2, 'rgba(60,36,32,0.7)', 1);
      rect(c, wx0, 192, ww, 2, '#3a2a24');
    }
    // 楼前红灯笼
    for (const lx of [x0 + 29, x0 + 67]) {
      glow(c, lx, 178, 22, '#ffcf80', 0.6, 2.0);
      rect(c, lx - 4, 176, 8, 10, '#e0683a');
      rect(c, lx - 3, 177, 5, 7, '#ffdd98');
      rect(c, lx - 2, 179, 3, 4, '#fff4d0');
      rect(c, lx - 4, 174, 8, 2, '#3a2a24');
      rect(c, lx - 3, 186, 6, 2, '#3a2a24');
      rect(c, lx, 188, 2, 5, '#c8a15a');
      glow(c, lx, 200, 18, '#ffd080', 0.3, 2.0);
    }
    // 一层檐口
    tiledRoof(c, mid, 148, 92, 20, P, {
      tile: roofC, dark: roofD, light: roofL, ornament: true, jewel: '#e8bc74',
      tipLift: 9, ridgeFrac: 0.56, rim: '#f0b468', seed: 121,
    });
    c.save(); c.globalAlpha = 0.36; rect(c, x0 - 4, 164, x1 - x0 + 8, 3, '#ffce80'); c.restore();
    // 二层墙身
    rect(c, x0 + 12, 126, x1 - x0 - 24, 24, '#1c283c');
    rect(c, x0 + 12, 126, x1 - x0 - 24, 3, '#101a2a');
    rect(c, x0 + 12, 126, 4, 24, '#101a2a');
    rect(c, x1 - 16, 126, 4, 24, '#101a2a');
    for (const px0 of [x0 + 17, x0 + 36, x0 + 55]) {
      rect(c, px0, 130, 4, 20, '#7a3428');
      rect(c, px0, 130, 1, 20, '#c05a3a');
    }
    // 二层暖窗
    for (const [wx0, ww] of [[x0 + 21, 11], [x0 + 43, 11]]) {
      glow(c, wx0 + ww / 2, 138, 18, '#ffce80', 0.42, 2.0);
      rect(c, wx0, 132, ww, 14, '#ffdd98');
      for (let yy = 132; yy < 146; yy += 2) for (let xx = wx0; xx < wx0 + ww; xx += 2) {
        if (bayer(xx, yy) < ((yy - 132) / 14) * 0.6) rect(c, xx, yy, 2, 2, warmMid);
      }
      for (let xx = wx0 + 4; xx < wx0 + ww; xx += 5) rect(c, xx, 132, 2, 14, '#3a2a24');
      rect(c, wx0, 138, ww, 2, '#3a2a24');
    }
    // 二层檐
    tiledRoof(c, mid, 108, 76, 20, P, {
      tile: roofC, dark: roofD, light: roofL, ornament: true, jewel: '#e8bc74',
      tipLift: 10, ridgeFrac: 0.56, rim: '#f0b468', seed: 123,
    });
    // 二层小灯笼
    for (const lx of [x0 + 20, x1 - 20]) {
      glow(c, lx, 128, 16, '#ffcf80', 0.52, 2.0);
      rect(c, lx - 3, 126, 6, 8, '#e0683a');
      rect(c, lx - 2, 127, 4, 5, '#ffdd98');
      rect(c, lx - 3, 124, 6, 2, '#3a2a24');
      rect(c, lx, 134, 1, 4, '#c8a15a');
    }
    // 顶脊小旗（向左飘，不遮月）
    const fx0 = mid - 2;
    rect(c, fx0, 96, 2, 14, '#0d1626');
    fillPoly(c, [[fx0, 98], [fx0 - 17, 94], [fx0 - 14, 102], [fx0, 104]], '#c04a30');
    fillPoly(c, [[fx0, 98], [fx0 - 13, 95], [fx0 - 12, 99], [fx0, 101]], '#e08a50');
    // 檐角风铃
    for (const fx of [x0 - 8, x1 + 4]) {
      rect(c, fx, 166, 1, 6, '#c8a15a');
      rect(c, fx - 2, 172, 4, 4, '#e0b060');
      px(c, fx - 3, 177, '#e8bc74', 1);
    }
    // 楼前幌子（挂在右侧）
    hangingBanner(c, 442, 168, 8, 22, P, { color: '#c04a30', wind: 1, pole: true, trim: '#e8bc74', emblem: true, seed: 3 });
  })();

  // 右侧邻屋（低屋，衬在茶楼右边）
  (function rightHouses() {
    rect(c, 450, 164, 32, 36, '#1a263a');
    rect(c, 450, 164, 32, 3, '#101a2a');
    rect(c, 450, 164, 3, 36, '#101a2a');
    for (const [wx0, ww] of [[454, 11], [468, 10]]) {
      glow(c, wx0 + ww / 2, 180, 18, '#ffce80', 0.38, 2.0);
      rect(c, wx0, 173, ww, 15, '#ffdd98');
      for (let yy = 173; yy < 188; yy += 2) for (let xx = wx0; xx < wx0 + ww; xx += 2) {
        if (bayer(xx, yy) < ((yy - 173) / 15) * 0.62) rect(c, xx, yy, 2, 2, warmMid);
      }
      for (let xx = wx0 + 4; xx < wx0 + ww; xx += 5) rect(c, xx, 173, 2, 15, '#3a2a24');
      rect(c, wx0, 180, ww, 2, '#3a2a24');
    }
    tiledRoof(c, 466, 150, 46, 17, P, { tile: roofC, dark: roofD, light: roofL, ornament: true, jewel: '#e8bc74', tipLift: 8, ridgeFrac: 0.56, rim: '#f0b468', seed: 125 });
    // 屋檐下灯笼
    glow(c, 478, 176, 20, '#ffcf80', 0.55, 2.0);
    rect(c, 475, 170, 7, 9, '#e0683a');
    rect(c, 476, 171, 5, 6, '#ffdd98');
    rect(c, 475, 168, 7, 2, '#3a2a24');
    rect(c, 478, 179, 1, 5, '#c8a15a');
    // 河岸矮墙垛
    for (let x = 446; x < 480; x += 14) {
      rect(c, x, 194, 9, 6, '#1c2c42');
      rect(c, x, 194, 9, 2, '#4a5a6e');
    }
    for (const lx of [452, 478]) {
      rect(c, lx, 188, 2, 12, '#0d1626');
      glow(c, lx + 1, 188, 18, '#ffcf80', 0.5, 2.0);
      rect(c, lx - 2, 183, 6, 7, '#e0683a');
      rect(c, lx - 1, 184, 4, 5, '#ffe0a0');
      rect(c, lx - 2, 181, 6, 2, '#3a2a24');
    }
  })();

  /* ---------- 水面与倒影 ---------- */
  const wm = makeEnv('title', 'night', 'sunny');
  waterBase(c, 150, 480, 212, 270, wm.P, { seed: 901, ripples: 42, top: '#1a2e48', bot: '#0a1626' });
  // 远处岸灯倒影（左）
  for (const [rx, rw] of [[38, 5], [62, 4], [88, 5], [118, 4], [148, 5], [176, 4]]) {
    reflection(c, rx, 214, 238, '#e8a45c', { width: rw, alpha: 0.26, seed: rx, amp: 1.6 });
  }
  // 月影
  glow(c, 394, 218, 60, '#f4dfa8', 0.24, 2.0, 1, 0.5);
  reflection(c, 394, 210, 266, '#f8e8b8', { width: 18, alpha: 0.8, seed: 913, amp: 4 });
  reflection(c, 390, 230, 268, '#fff6d8', { width: 7, alpha: 0.7, seed: 915, amp: 3 });
  // 楼阁灯火倒影
  for (const [rx, rw, a] of [[372, 9, 0.62], [386, 11, 0.66], [400, 12, 0.68], [414, 11, 0.66], [428, 9, 0.62], [440, 8, 0.56], [462, 8, 0.56], [476, 7, 0.5]]) {
    reflection(c, rx, 213 + (rx % 5) * 2, 264 - (rx % 7) * 2, '#ffcb78', { width: rw, alpha: a, seed: rx + 7, amp: 3.2 });
    reflection(c, rx + 2, 226, 268, '#ffdf9a', { width: Math.max(3, rw - 4), alpha: a * 0.6, seed: rx + 17, amp: 2.6 });
  }
  // 水面碎金
  const sr = rng(917);
  for (let i = 0; i < 46; i++) {
    const xx = 230 + sr() * 250, yy = 218 + sr() * 48;
    c.save(); c.globalAlpha = 0.24 + sr() * 0.4;
    rect(c, xx, yy, 4 + sr() * 10, 1, sr() < 0.42 ? '#ffd98e' : '#f8e8b8');
    c.restore();
  }

  /* ---------- 石桥（横跨水面，人物立于桥顶） ---------- */
  const deckY = (x) => {
    if (x <= 352) return 222 - 31 * Math.sin(((x - 220) / 132) * Math.PI / 2);
    return 191 + 9 * (1 - Math.cos(((x - 352) / 128) * Math.PI / 2));
  };
  const archTop = (x) => {
    const dx = (x - 356) / 58;
    if (Math.abs(dx) >= 1) return 230;
    return 230 - 27 * Math.sqrt(1 - dx * dx);
  };
  (function bridge() {
    const bStone = '#25344a', bDark = '#141f33', bHi = '#4a5c72', bWarm = '#e0a05c';
    // 桥身
    for (let x = 220; x < 480; x += 2) {
      const top = Math.round(deckY(x + 1));
      const bot = Math.round(archTop(x + 1));
      if (bot <= top) continue;
      rect(c, x, top, 2, bot - top, bStone);
      // 桥面石带
      rect(c, x, top, 2, 3, '#5a6c80');
      rect(c, x, top, 2, 1, '#94a0aa');
      rect(c, x, top + 3, 2, 1, bDark);
      // 石缝
      const idx = Math.round(x / 2);
      if (idx % 4 === 0) rect(c, x, top + 4, 2, bot - top - 4, 'rgba(10,16,26,0.55)');
      if (idx % 3 === 1 && bot - top > 9) {
        for (let yy = top + 9 + (idx % 2) * 4; yy < bot - 3; yy += 10) rect(c, x, yy, 2, 1, 'rgba(10,16,26,0.55)');
      }
      // 桥腹阴影
      rect(c, x, bot - 4, 2, 4, bDark);
      // 拱圈亮边
      if (x > 298 && x < 414 && bot < 230) {
        rect(c, x, bot - 4, 2, 2, '#7a8a98');
        rect(c, x, bot - 2, 2, 2, bDark);
      }
      // 暖光落于桥面（右侧）
      if (x > 350 && x < 470) {
        c.save(); c.globalAlpha = 0.3;
        rect(c, x, top, 2, 2, bWarm);
        c.restore();
      }
    }
    // 拱洞内暗部
    for (let x = 300; x < 414; x += 2) {
      const at = Math.round(archTop(x + 1));
      if (at < 230) {
        for (let yy = at + 3; yy < 230; yy += 2) {
          if (bayer(x, yy) < 0.6 - (yy - at) * 0.03) rect(c, x, yy, 2, 2, 'rgba(5,9,16,0.5)');
        }
      }
    }
    // 护栏：栏杆沿桥面曲线
    for (let x = 226; x < 480; x += 2) {
      const y = Math.round(deckY(x + 1));
      rect(c, x, y - 11, 2, 2, '#182438');
      rect(c, x, y - 11, 2, 1, '#5a6a7c');
      if ((x >> 1) % 4 === 0) rect(c, x, y - 9, 2, 9, '#182438');
    }
    // 望柱与灯
    const posts = [252, 286, 322, 390, 426, 460];
    for (const x of posts) {
      const y = Math.round(deckY(x));
      rect(c, x - 2, y - 17, 5, 19, '#1a263a');
      rect(c, x - 2, y - 17, 5, 2, '#5c6e82');
      rect(c, x - 2, y - 17, 1, 19, '#3a4a5e');
      rect(c, x - 3, y - 20, 7, 3, '#1a263a');
      rect(c, x - 3, y - 20, 7, 1, '#6a7a8c');
      px(c, x, y - 22, '#c8a15a', 2);
      if (x !== 252 && x !== 322 && x !== 390) {
        // 柱头灯笼
        rect(c, x + 3, y - 20, 8, 2, '#0d1626');
        rect(c, x + 9, y - 18, 2, 4, '#0d1626');
        glow(c, x + 10, y - 9, 30, '#ffcf80', 0.62, 2.0);
        glow(c, x + 10, y - 9, 14, '#ff9a50', 0.5, 1.8);
        rect(c, x + 6, y - 14, 9, 12, '#e0683a');
        rect(c, x + 7, y - 13, 6, 9, '#ffdd98');
        rect(c, x + 8, y - 11, 4, 6, '#fff6d8');
        rect(c, x + 6, y - 15, 9, 2, '#3a2a24');
        rect(c, x + 6, y - 2, 9, 2, '#3a2a24');
        rect(c, x + 10, y, 1, 5, '#c8a15a');
      }
    }
  })();

  /* ---------- 近岸（左）：石岸、芦苇、石灯、小舟 ---------- */
  (function nearBank() {
    // 岸石
    fillPoly(c, [[0, 216], [48, 220], [100, 224], [150, 228], [190, 234], [218, 242], [236, 252], [246, 264], [250, 270], [0, 270]], '#0c1626');
    fillPoly(c, [[0, 218], [48, 222], [100, 226], [150, 230], [188, 236], [210, 242], [200, 248], [140, 240], [70, 236], [0, 232]], '#1a2a3e');
    fillPoly(c, [[0, 224], [60, 228], [120, 232], [160, 236], [180, 240], [160, 244], [100, 240], [30, 236], [0, 236]], '#263a50');
    // 岸边石块
    for (const [rx, ry, rw, rh] of [[20, 244, 30, 16], [64, 250, 26, 14], [106, 246, 22, 12], [196, 252, 28, 14], [226, 262, 26, 12]]) {
      rock(c, rx, ry, rw, rh, { stoneDark: '#22344a', stone: '#46586c', stoneDeep: '#0c1626' }, { col: '#1c2e42', hiCol: '#4a5e74', seed: rx, moss: true, snow: false });
    }
    // 芦苇（左前景）
    reeds(c, 28, 264, 64, wm, { count: 9, wind: 1, seed: 3, spread: 50, col: '#0a141e', hi: '#3a4c52', plume: '#b89a68' });
    reeds(c, 88, 268, 52, wm, { count: 7, wind: 1, seed: 7, spread: 38, col: '#0a141e', hi: '#3a4c52', plume: '#c8a878' });
    reeds(c, 138, 268, 40, wm, { count: 5, wind: 1, seed: 11, spread: 28, col: '#0a141e', hi: '#3a4c52', plume: '#b89a68' });
    // 石灯（左岸暖点）
    const lampP = { ...P, stone: '#2c3c50', stoneDark: '#1a283a', stoneDeep: '#0e1828', warm: '#ffd28a', lit: '#ffe0a0', litMid: '#f4ac60', gold: '#e0b060', woodDeep: '#141c28', snow: '#e8eef4' };
    glow(c, 166, 230, 46, '#ffc878', 0.32, 2.0);
    stoneLantern(c, 166, 248, 0.86, lampP, { lit: true, glowAmt: 0.72, snow: false });
    // 小舟（左下水边）
    (function boat() {
      const bx = 198, by = 254;
      reflection(c, bx + 18, by + 6, by + 15, '#0a1422', { width: 26, alpha: 0.45, seed: 31, amp: 1.6 });
      fillPoly(c, [[bx, by], [bx + 38, by], [bx + 33, by + 6], [bx + 5, by + 6]], '#141e2e');
      rect(c, bx + 2, by - 1, 34, 2, '#2c3a4e');
      rect(c, bx + 4, by - 1, 28, 1, '#6a6a68');
      fillPoly(c, [[bx + 11, by - 1], [bx + 15, by - 9], [bx + 26, by - 9], [bx + 30, by - 1]], '#1a2638');
      for (let i = 0; i < 4; i++) rect(c, bx + 14 + i * 3, by - 9, 1, 8, '#0c1422');
      rect(c, bx + 14, by - 9, 12, 1, '#4a5a6c');
      // 舟子剪影
      rect(c, bx + 4, by - 10, 4, 9, '#0c1422');
      pxCircle(c, bx + 6, by - 12, 2.4, '#0c1422', 1);
      rect(c, bx + 2, by - 15, 9, 2, '#182438');
      line(c, bx + 8, by - 17, bx + 13, by - 1, '#2a3446', 1);
      // 舟灯
      glow(c, bx + 33, by - 7, 34, '#ffcf80', 0.62, 2.0);
      glow(c, bx + 33, by - 7, 14, '#ff9a50', 0.5, 1.8);
      rect(c, bx + 18, by - 16, 1, 7, '#0c1422');
      rect(c, bx + 30, by - 11, 1, 6, '#0c1422');
      rect(c, bx + 28, by - 10, 7, 7, '#e0683a');
      rect(c, bx + 29, by - 9, 5, 5, '#ffdd98');
      rect(c, bx + 30, by - 8, 3, 3, '#fff6d8');
      rect(c, bx + 28, by - 12, 7, 2, '#3a2a24');
      reflection(c, bx + 31, by + 6, by + 18, '#ffcf80', { width: 8, alpha: 0.68, seed: 33, amp: 1.8 });
    })();
  })();

  /* ---------- 浮灯（水面荷花灯） ---------- */
  for (const [lx, ly, s] of [[300, 247, 1], [338, 260, 0.9], [440, 262, 1], [466, 247, 0.8]]) {
    glow(c, lx, ly, 26 * s, '#ffcf80', 0.56, 2.0);
    reflection(c, lx, ly + 3, ly + 16, '#ffcf80', { width: 7 * s, alpha: 0.55, seed: lx, amp: 1.6 });
    // 花瓣
    pxEllipse(c, lx, ly, 7 * s, 2.6 * s, '#e8a070', 1);
    pxEllipse(c, lx - 4 * s, ly - 1, 3.4 * s, 2.2 * s, '#f2c090', 1);
    pxEllipse(c, lx + 4 * s, ly - 1, 3.4 * s, 2.2 * s, '#f2c090', 1);
    pxEllipse(c, lx, ly - 2.4 * s, 2.6 * s, 2 * s, '#ffe6b8', 1);
    rect(c, lx - 1, ly - 6 * s, 2, 3 * s, '#fff2c0');
    glow(c, lx, ly - 4, 12 * s, '#fff0b0', 0.6, 1.8);
  }

  /* ---------- 桥顶侠客背影（披风 · 斗笠 · 佩刀） ---------- */
  // 楼灯与提灯在人物身后晕开，让剪影更清楚
  glow(c, 396, 138, 36, '#ffd890', 0.34, 2.0);
  glow(c, 382, 168, 32, '#ffcf80', 0.32, 2.0);
  titleSwordsman(c, 388, Math.round(deckY(388)) + 1);

  /* ---------- 落花 · 流萤 ---------- */
  const pr = rng(7001);
  for (let i = 0; i < 46; i++) {
    const x = 30 + pr() * 440, y = 40 + pr() * 210;
    const b = pr();
    if (b < 0.5) {
      // 花瓣：2-3px
      c.save(); c.globalAlpha = 0.5 + pr() * 0.4;
      rect(c, x, y, 3, 2, pr() < 0.5 ? '#f2c4b0' : '#ffe0cc');
      rect(c, x + 2, y - 1, 2, 1, '#e8a898');
      if (pr() < 0.3) rect(c, x + 4, y, 2, 1, '#f2c4b0');
      c.restore();
    } else if (b < 0.8) {
      // 细碎白点/流萤
      c.save(); c.globalAlpha = 0.5 + pr() * 0.4;
      rect(c, x, y, 1, 1, '#fff6e0');
      c.restore();
    } else {
      glow(c, x, y, 7, '#f2e59a', 0.5, 2.0);
      px(c, x, y, '#fff6c0', 2);
    }
  }
  // 水岸流萤（更集中）
  for (const [fx, fy] of [[34, 214], [70, 204], [112, 218], [146, 206], [228, 226], [252, 218], [270, 232], [318, 226], [438, 214]]) {
    glow(c, fx, fy, 8, '#f2e59a', 0.48, 2.0);
    px(c, fx, fy, '#fff8c8', 2);
  }

  /* ---------- 前景画框：左缘松枝、右缘芦苇 ---------- */
  pineBranch(c, -8, 22, 112, 1, wm, { seed: 21, needle: '#0c181c', needleMid: '#16282a', needleHi: '#2e4a42', droop: 1 });
  pineBranch(c, -8, 54, 76, 1, wm, { seed: 23, needle: '#0c181c', needleMid: '#16282a', needleHi: '#2e4a42', droop: 1 });
  reeds(c, 454, 270, 54, wm, { count: 6, wind: 1, seed: 31, spread: 34, col: '#0a141e', hi: '#34464c', plume: '#b89a68' });
  reeds(c, 480, 270, 44, wm, { count: 5, wind: 1, seed: 37, spread: 24, col: '#0a141e', hi: '#34464c', plume: '#c8a878' });

  /* ---------- 左侧压暗（给标题留出安静、较暗的区域） ---------- */
  for (let x = 0; x < 236; x += 2) {
    const a = 0.34 * Math.pow(1 - x / 236, 1.5);
    for (let y = 0; y < 270; y += 2) {
      if (bayer(x, y) < a * 1.5) rect(c, x, y, 2, 2, 'rgba(4,8,15,0.55)');
    }
  }
  // 四角轻压
  for (let y = 250; y < 270; y += 2) {
    c.save(); c.globalAlpha = 0.22 * ((y - 250) / 20); rect(c, 0, y, W, 2, '#04070d'); c.restore();
  }
  for (let y = 0; y < 16; y += 2) {
    c.save(); c.globalAlpha = 0.18 * (1 - y / 16); rect(c, 0, y, W, 2, '#04070d'); c.restore();
  }
}

/* 标题画面侠客背影：斗笠、披风、佩刀；高约 64px */
function titleSwordsman(c, x, footY) {
  const H0 = 64;
  const top = footY - H0;
  const ink = '#080e18';
  const ink2 = '#101a2c';
  const ink3 = '#1c2a42';
  const rim = '#ffd08a';
  const rimDim = '#c98a50';
  const cool = '#4a6880';

  // 落地影
  c.save(); c.globalAlpha = 0.5; pxEllipse(c, x + 1, footY + 1, 19, 3.4, '#04070d', 1); c.restore();

  // 靴与腿
  rect(c, x - 7, footY - 15, 6, 15, ink);
  rect(c, x + 2, footY - 15, 6, 15, ink);
  rect(c, x - 9, footY - 5, 9, 5, '#060b13');
  rect(c, x + 2, footY - 5, 9, 5, '#060b13');
  rect(c, x - 9, footY - 5, 9, 1, '#3c4e62');
  rect(c, x + 2, footY - 5, 9, 1, '#3c4e62');

  // 披风主体：肩宽、下摆向左扬起
  fillPoly(c, [
    [x - 10, top + 12], [x + 8, top + 12], [x + 13, top + 26], [x + 14, footY - 7],
    [x + 4, footY - 4], [x - 8, footY - 5], [x - 22, footY - 11], [x - 34, footY - 21],
    [x - 30, footY - 33], [x - 18, top + 32], [x - 14, top + 18],
  ], ink2);
  // 披风亮面与暗褶
  fillPoly(c, [[x - 8, top + 16], [x + 2, top + 14], [x + 6, footY - 8], [x - 5, footY - 8], [x - 13, footY - 14], [x - 16, top + 30]], ink3);
  fillPoly(c, [[x - 12, top + 22], [x - 8, top + 20], [x - 14, footY - 12], [x - 27, footY - 23], [x - 26, footY - 29]], ink);
  fillPoly(c, [[x + 6, top + 16], [x + 10, top + 20], [x + 11, footY - 8], [x + 5, footY - 7]], '#1a2840');
  // 下摆扬起的布角
  fillPoly(c, [[x - 34, footY - 21], [x - 42, footY - 26], [x - 36, footY - 30], [x - 30, footY - 33]], ink2);
  fillPoly(c, [[x - 42, footY - 26], [x - 46, footY - 23], [x - 40, footY - 21], [x - 34, footY - 21]], ink);
  // 右侧暖光轮廓（来自楼灯）
  for (let yy = top + 14; yy < footY - 7; yy += 2) {
    const t = (yy - top) / H0;
    const xx = Math.round(x + 8 + t * 6);
    c.save(); c.globalAlpha = 0.55 + 0.3 * Math.sin(yy * 0.22);
    rect(c, xx, yy, 2, 2, rimDim);
    c.restore();
  }
  rect(c, x + 9, top + 15, 2, 5, rim);
  rect(c, x + 11, top + 22, 2, 6, rimDim);
  rect(c, x + 11, footY - 10, 4, 2, rim);
  rect(c, x + 5, footY - 7, 7, 2, rimDim);
  // 下摆暖边
  for (let i = 0; i < 10; i++) {
    c.save(); c.globalAlpha = 0.4;
    rect(c, x - 24 + i * 2.8, footY - 11 - Math.round(Math.sin(i * 0.55) * 1.5), 4, 1, rimDim);
    c.restore();
  }
  // 左缘冷光
  rect(c, x - 31, footY - 32, 2, 7, cool);
  rect(c, x - 26, footY - 24, 2, 5, cool);
  rect(c, x - 18, top + 30, 1, 10, cool);

  // 朱砂束带/飘带（向左，两条，干净）
  for (let i = 0; i < 7; i++) {
    const yy = top + 37 + i * 2;
    const xx = x - 9 - i * 3.2;
    const oy = Math.round(Math.sin(i * 0.8) * 1.6) - Math.round(i * 0.5);
    rect(c, xx, yy + oy, 6, 2, i < 5 ? '#c04a30' : '#9a382a');
    rect(c, xx + 1, yy - 1 + oy, 4, 1, '#e07a4a');
  }
  for (let i = 0; i < 4; i++) {
    const yy = top + 44 + i * 2;
    rect(c, x - 12 - i * 2.6, yy + Math.round(Math.sin(i * 1.1 + 1) * 1.8), 5, 2, i < 3 ? '#a8402c' : '#7a2c26');
  }

  // 腰封
  rect(c, x - 7, top + 34, 16, 4, '#241c24');
  rect(c, x - 7, top + 34, 16, 1, '#5c4438');
  rect(c, x + 2, top + 35, 4, 3, '#d8b060');

  // 左手提灯（暖光勾出披风下摆与桥面）
  {
    const lx = x - 21, ly = top + 50;
    // 左臂与手
    fillPoly(c, [[x - 14, top + 25], [x - 10, top + 26], [x - 15, top + 43], [x - 20, top + 42]], ink3);
    rect(c, x - 21, top + 41, 4, 4, '#c89a78');
    line(c, x - 20, top + 43, lx, ly - 3, '#1a2233', 2);
    glow(c, lx, ly + 5, 44, '#ffcf80', 0.58, 2.0);
    glow(c, lx, ly + 5, 20, '#ff9a50', 0.52, 1.8);
    rect(c, lx - 6, ly - 3, 12, 2, '#2a2228');
    rect(c, lx - 5, ly - 1, 10, 12, '#e0683a');
    rect(c, lx - 4, ly, 8, 9, '#ffdd98');
    rect(c, lx - 3, ly + 2, 6, 6, '#fff6d8');
    rect(c, lx - 1, ly + 4, 2, 3, '#ffb45a');
    rect(c, lx - 6, ly + 11, 12, 2, '#2a2228');
    rect(c, lx - 1, ly + 13, 2, 5, '#c8a15a');
    rect(c, lx - 2, ly + 17, 4, 2, '#b5442c');
    // 提灯在披风左缘的暖光
    for (let i = 0; i < 6; i++) {
      c.save(); c.globalAlpha = 0.55 - i * 0.06;
      rect(c, x - 33 + i, footY - 31 + Math.round(Math.sin(i * 0.7) * 2), 2, 2, '#e8a860');
      c.restore();
    }
  }

  // 背刀：刀鞘自左下斜向右上，刀柄探出右肩
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const bx = x - 13 + t * 24, by = top + 46 - t * 32;
    rect(c, bx, by, 4, 3, '#0c1420');
    rect(c, bx + 1, by, 2, 1, '#3c4e64');
    if (i === 5 || i === 17 || i === 31) { rect(c, bx - 1, by - 1, 6, 5, '#c8a15a'); rect(c, bx, by - 1, 4, 1, '#f2d488'); }
  }
  // 刀镡与刀柄（右上）
  rect(c, x + 8, top + 12, 8, 4, '#d8b060');
  rect(c, x + 9, top + 11, 6, 2, '#f8dc98');
  for (let i = 0; i < 7; i++) {
    rect(c, x + 14 + i, top + 11 - i, 4, 3, i % 2 ? '#2a2630' : '#3c343c');
    rect(c, x + 14 + i, top + 11 - i, 4, 1, '#6a5a50');
  }
  pxCircle(c, x + 22, top + 3, 2.6, '#e0b868', 1);
  px(c, x + 21, top + 2, '#fff0b8', 2);
  // 刀穗（朱红，向左飘）
  for (let i = 0; i < 7; i++) {
    const tx = x + 21 - i * 2.6, ty = top + 5 + Math.round(i * 0.8) + Math.round(Math.sin(i * 0.8) * 1.4);
    rect(c, tx, ty, 4, 2, i < 4 ? '#d05a34' : '#a8402c');
    rect(c, tx + 1, ty - 1, 2, 1, '#e88450');
  }

  // 后脑与侧脸
  pxCircle(c, x + 1, top + 10, 5, '#080d15', 1);
  rect(c, x - 1, top + 6, 9, 6, ink);
  // 侧脸（向右，暖色微光）
  rect(c, x + 6, top + 8, 2, 4, '#b88a6a');
  rect(c, x + 7, top + 10, 1, 2, '#d8a888');
  rect(c, x + 3, top + 13, 5, 2, '#c89a78');
  // 发带/马尾向左
  for (let i = 0; i < 8; i++) {
    const hx = x - 4 - i * 1.8, hy = top + 8 + Math.round(Math.sin(i * 0.55) * 1.5) + Math.floor(i * 0.35);
    rect(c, hx, hy, 3, 2, i < 2 ? '#080d15' : '#152030');
  }
  rect(c, x - 7, top + 9, 3, 3, '#b5442c');
  rect(c, x - 11, top + 11, 5, 2, '#c04a30');

  // 斗笠（宽檐）
  fillPoly(c, [[x - 20, top + 8], [x - 12, top + 3], [x - 2, top + 0], [x + 9, top + 2], [x + 21, top + 8], [x + 14, top + 11], [x - 13, top + 11]], '#0c1524');
  fillPoly(c, [[x - 14, top + 6], [x - 7, top + 2], [x + 1, top + 1], [x + 9, top + 3], [x + 15, top + 6], [x + 3, top + 8], [x - 9, top + 8]], '#1e2c44');
  // 篾纹
  for (let i = 0; i < 5; i++) {
    const yy = top + 2 + i * 1.3;
    const hw = 6 + i * 2.6;
    c.save(); c.globalAlpha = 0.55;
    rect(c, x + 1 - hw, yy, hw * 2, 1, i % 2 ? '#2c3c56' : '#40506a');
    c.restore();
  }
  // 笠沿暖光（右侧受灯）
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    rect(c, x + 4 + t * 16, top + 6 + t * 3, 2, 2, rim);
  }
  rect(c, x - 19, top + 8, 7, 2, '#34465e');
  // 系带向左
  for (let i = 0; i < 5; i++) {
    rect(c, x - 3 - i * 2.6, top + 12 + i * 1.5 + Math.round(Math.sin(i * 0.9)), 3, 2, i < 3 ? '#c04a30' : '#8a3026');
  }
  // 左肩冷光
  rect(c, x - 14, top + 15, 2, 6, cool);
  rect(c, x - 17, top + 21, 2, 6, '#3e5468');
}
/* ==========================================================================
 * 对外 API：缓存、绘制入口
 * ========================================================================== */
export const SCENE_W = W;
export const SCENE_H = H;

const SCENE_KEYS = ['tea', 'street', 'training', 'bamboo', 'frontier', 'gallery'];
const SCENE_DRAW = {
  tea: drawTea,
  street: drawStreet,
  training: drawTraining,
  bamboo: drawBamboo,
  frontier: drawFrontier,
  gallery: drawGallery,
};
const SCENE_CACHE = new Map();
const CACHE_LIMIT = 96;

function getCached(key, render) {
  let cv = SCENE_CACHE.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  render(c);
  if (SCENE_CACHE.size >= CACHE_LIMIT) {
    // 简单淘汰：删掉最早插入的一项（Map 保持插入顺序）
    const first = SCENE_CACHE.keys().next().value;
    if (first !== undefined && first !== key) SCENE_CACHE.delete(first);
  }
  SCENE_CACHE.set(key, cv);
  return cv;
}

function prepareTarget(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/**
 * 绘制场景。
 * @param {HTMLCanvasElement} canvas 目标画布（会被设为 480×270）
 * @param {{scene?: string, phase?: string, weather?: string}} opts
 *   scene: 'tea'|'street'|'training'|'bamboo'|'frontier'|'gallery'
 *   phase: 'morning'|'noon'|'dusk'|'night'
 *   weather: 'sunny'|'rain'|'wind'|'snow'
 */
export function drawScene(canvas, opts = {}) {
  const ctx = prepareTarget(canvas);
  if (!ctx) return;
  const o = opts || {};
  let scene = o.scene;
  if (!SCENE_KEYS.includes(scene)) scene = 'tea';
  let phase = o.phase;
  if (!PHASES.includes(phase)) phase = 'morning';
  let weather = o.weather;
  if (!WEATHERS.includes(weather)) weather = 'sunny';
  const key = 'scene|' + scene + '|' + phase + '|' + weather;
  const off = getCached(key, (c) => {
    const env = makeEnv(scene, phase, weather);
    SCENE_DRAW[scene](c, env);
    // 统一裁切在 480×270 内，避免任何越界绘制残留
    c.clearRect(0, H, W, 0);
  });
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(off, 0, 0);
}

/**
 * 绘制标题封面（480×270，夜色汴京 · 月下桥头）。
 * 左侧约 40% 留白给标题文字，右侧为主要视觉焦点。
 * @param {HTMLCanvasElement} canvas
 */
export function drawTitleScene(canvas) {
  const ctx = prepareTarget(canvas);
  if (!ctx) return;
  const off = getCached('title|v1', (c) => {
    const env = makeEnv('bamboo', 'night', 'sunny');
    drawTitle(c, env);
  });
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(off, 0, 0);
}

/** 清空内部离屏缓存（一般无需调用；供调试/热更新用） */
export function clearSceneCache() {
  SCENE_CACHE.clear();
}
