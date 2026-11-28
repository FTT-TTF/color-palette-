/* ============================================================
   CHROMA — 色谱
   OKLCH color engine + palette generation + interactions
   ============================================================ */
'use strict';

(() => {
  const MAX_COLORS = 8;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const mod = (n, m) => ((n % m) + m) % m;

  const ICON = {
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
    image: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="m4 17 4.5-4.5 3.5 3 2.5-2.5L20 17"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m0 0-5-5m5 5-5 5"/></svg>'
  };

  const SCENE_ICONS = {
    tech: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
    food: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v7a3 3 0 0 0 6 0V3M9 10v11M17 3c-1.7 1.7-2.5 3.8-2.5 6.5S15.3 15 17 17v4"/></svg>',
    fashion: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a2 2 0 1 0 0 4c0 2-2 2.5-4 3.5S5 13 5 15s2 4 7 4 7-2 7-4-1-3.5-3-4.5S12 9 12 7"/></svg>',
    beauty: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.5 4.2 5.5 7.2 5.5 10a5.5 5.5 0 1 1-11 0C6.5 10.2 8.5 7.2 12 3Z"/><path d="M9.5 13.5a2.5 2.5 0 0 0 2.5 2.5"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-4M8 18V6M12 15V9M16 20V4M20 13v-2"/></svg>',
    interior: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M3 12h18v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5ZM6 19v2M18 19v2"/></svg>',
    finance: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg>',
    kids: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 10h.01M15.5 10h.01M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8"/></svg>',
    travel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 17 5-5 3 3 4-4 6 6M3 21h18"/><circle cx="7" cy="7" r="2"/></svg>',
    gaming: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="20" height="10" rx="4"/><path d="M7 10v4M5 12h4M16 11h.01M18 13h.01"/></svg>',
    health: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.5-7 10-7 10Z"/><path d="M12 9v4M10 11h4"/></svg>',
    automotive: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16V12l2-4h12l2 4v4M3 16h18M6 19v2M18 19v2"/><circle cx="7" cy="16" r="1.5"/><circle cx="17" cy="16" r="1.5"/></svg>',
    editorial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 1-2-2V5ZM13 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5V3Z"/></svg>',
    photography: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 7 1.5-2h5L16 7"/><circle cx="12" cy="13" r="3.5"/></svg>'
  };

  /* ============================================================
     Color math — sRGB / OKLab / OKLCH
     ============================================================ */
  function normalizeHex(input) {
    if (typeof input !== 'string') return null;
    let s = input.trim().toLowerCase();
    if (s.startsWith('#')) s = s.slice(1);
    if (/^[0-9a-f]{3}$/.test(s)) {
      s = s.split('').map((ch) => ch + ch).join('');
    }
    if (/^[0-9a-f]{8}$/.test(s)) s = s.slice(0, 6);
    if (!/^[0-9a-f]{6}$/.test(s)) return null;
    return '#' + s;
  }

  function hexToRgb(hex) {
    const h = normalizeHex(hex);
    if (!h) return { r: 0, g: 0, b: 0 };
    const n = parseInt(h.slice(1), 16);
    return {
      r: ((n >> 16) & 255) / 255,
      g: ((n >> 8) & 255) / 255,
      b: (n & 255) / 255
    };
  }

  function rgbToHex(rgb) {
    const to = (v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');
    return '#' + to(rgb.r) + to(rgb.g) + to(rgb.b);
  }

  function srgbToLinear(v) {
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(v) {
    return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  }

  function rgbToOklab(rgb) {
    const r = srgbToLinear(rgb.r);
    const g = srgbToLinear(rgb.g);
    const b = srgbToLinear(rgb.b);
    const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
    const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
    const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);
    return {
      L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
      a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
      b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    };
  }

  function oklabToLinearRgb(lab) {
    const l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
    const m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
    const s_ = lab.L - 0.0894841775 * lab.a - 1.2914855480 * lab.b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    return {
      r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      b: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    };
  }

  function oklchToLinearRgb(l, c, h) {
    const rad = (h * Math.PI) / 180;
    return oklabToLinearRgb({ L: l, a: c * Math.cos(rad), b: c * Math.sin(rad) });
  }

  function inGamut(rgb) {
    const eps = 0.0004;
    return rgb.r >= -eps && rgb.r <= 1 + eps && rgb.g >= -eps && rgb.g <= 1 + eps && rgb.b >= -eps && rgb.b <= 1 + eps;
  }

  function oklchToHex(l, c, h) {
    const L = clamp(l, 0, 1);
    const C = Math.max(0, c);
    const H = mod(h, 360);
    let rgb = oklchToLinearRgb(L, C, H);
    if (!inGamut(rgb)) {
      let lo = 0;
      let hi = C;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        if (inGamut(oklchToLinearRgb(L, mid, H))) lo = mid;
        else hi = mid;
      }
      rgb = oklchToLinearRgb(L, lo, H);
    }
    return rgbToHex({
      r: linearToSrgb(clamp(rgb.r, 0, 1)),
      g: linearToSrgb(clamp(rgb.g, 0, 1)),
      b: linearToSrgb(clamp(rgb.b, 0, 1))
    });
  }

  function hexToOklch(hex) {
    const lab = rgbToOklab(hexToRgb(hex));
    const c = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
    if (h < 0) h += 360;
    return { l: lab.L, c, h };
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  }

  function contrastRatio(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function rgbToHsb(rgb) {
    const max = Math.max(rgb.r, rgb.g, rgb.b);
    const min = Math.min(rgb.r, rgb.g, rgb.b);
    const delta = max - min;
    let h = 0;
    if (delta > 0.00001) {
      if (max === rgb.r) h = ((rgb.g - rgb.b) / delta) % 6;
      else if (max === rgb.g) h = (rgb.b - rgb.r) / delta + 2;
      else h = (rgb.r - rgb.g) / delta + 4;
      h *= 60;
    }
    return { h: mod(h, 360), s: max === 0 ? 0 : delta / max, b: max };
  }

  function hsbToRgb(h, s, b) {
    const hue = mod(h, 360);
    const sat = clamp(s, 0, 1);
    const val = clamp(b, 0, 1);
    const c = val * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = val - c;
    let r = 0;
    let g = 0;
    let bl = 0;
    if (hue < 60) [r, g, bl] = [c, x, 0];
    else if (hue < 120) [r, g, bl] = [x, c, 0];
    else if (hue < 180) [r, g, bl] = [0, c, x];
    else if (hue < 240) [r, g, bl] = [0, x, c];
    else if (hue < 300) [r, g, bl] = [x, 0, c];
    else [r, g, bl] = [c, 0, x];
    return { r: r + m, g: g + m, b: bl + m };
  }

  function hsbHex(h, s, b) {
    return rgbToHex(hsbToRgb(h, s, b)).toUpperCase();
  }

  function hslToRgb(h, s, l) {
    const hue = mod(h, 360) / 360;
    const sat = clamp(s, 0, 1);
    const lum = clamp(l, 0, 1);
    if (sat === 0) return { r: lum, g: lum, b: lum };
    const q = lum < 0.5 ? lum * (1 + sat) : lum + sat - lum * sat;
    const p = 2 * lum - q;
    const channel = (t) => {
      let value = t;
      if (value < 0) value += 1;
      if (value > 1) value -= 1;
      if (value < 1 / 6) return p + (q - p) * 6 * value;
      if (value < 1 / 2) return q;
      if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
      return p;
    };
    return { r: channel(hue + 1 / 3), g: channel(hue), b: channel(hue - 1 / 3) };
  }

  function hslHex(h, s, l) {
    return rgbToHex(hslToRgb(h, s, l));
  }

  function inkFor(hex) {
    return contrastRatio(hex, '#ffffff') >= contrastRatio(hex, '#0b0b0d') ? '#ffffff' : '#0b0b0d';
  }

  function rgbString(hex) {
    const { r, g, b } = hexToRgb(hex);
    return [r, g, b].map((v) => Math.round(v * 255)).join(', ');
  }

  function mixHue(a, b, t) {
    const d = mod(b - a + 540, 360) - 180;
    return mod(a + d * t, 360);
  }

  function mixHex(a, b, t) {
    const A = hexToOklch(a);
    const B = hexToOklch(b);
    if (A.c < 0.008 && B.c < 0.008) {
      return oklchToHex(A.l + (B.l - A.l) * t, 0, A.h);
    }
    return oklchToHex(
      A.l + (B.l - A.l) * t,
      A.c + (B.c - A.c) * t,
      mixHue(A.h, B.h, t)
    );
  }

  const HUE_NAMES = [
    [18, '玫红'], [35, '红'], [55, '朱橙'], [75, '橙'], [98, '金'],
    [122, '黄'], [146, '黄绿'], [170, '绿'], [194, '青绿'], [216, '青'],
    [240, '蓝青'], [263, '蓝'], [286, '靛蓝'], [310, '紫'], [332, '品红'],
    [348, '玫红'], [360, '红']
  ];

  function hueName(c, h) {
    if (c < 0.012) return '中性';
    const hue = mod(h, 360);
    for (const [limit, name] of HUE_NAMES) {
      if (hue < limit) return name;
    }
    return '红';
  }

  function cAt(l, c, h, name) {
    return { hex: oklchToHex(l, c, h), name };
  }

  function ensureHex(hex) {
    return normalizeHex(hex) || '#000000';
  }

  /* ============================================================
     Palette builders
     ============================================================ */
  function makePalette({ id, group, tag, title, subtitle, colors, footerLeft, footerRight }) {
    const palette = { id, group, tag, title, subtitle, colors, footerLeft, footerRight };
    palette.css = `.palette--${id} {\n${colors
      .map((c, i) => `  --color-${i + 1}: ${c.hex.toUpperCase()};`)
      .join('\n')}\n}`;
    return palette;
  }

  function buildMono(ctx) {
    return ctx.bases.map((base, index) => {
      const anchor = clamp(base.l, 0.14, 0.91);
      const down = Math.min(0.34, anchor - 0.04);
      const up = Math.min(0.29, 0.985 - anchor);
      const levels = [
        anchor - down,
        anchor - down * 0.5,
        anchor,
        anchor + up * 0.55,
        anchor + up
      ];
      const chromaScale = [0.5, 0.8, 1, 0.55, 0.25];
      const names = ['深影', '暗调', '主色', '浅调', '雾白'];
      const colors = levels.map((l, i) =>
        cAt(clamp(l, 0.035, 0.985), base.c * chromaScale[i], base.h, names[i])
      );
      return makePalette({
        id: `mono-${index + 1}`,
        group: 'mono',
        tag: `MONO / 0${index + 1}`,
        title: `单色 · ${hueName(base.c, base.h)}`,
        subtitle: '同一色相 · 五级明度',
        colors,
        footerLeft: `H ${Math.round(base.h)}° · C ${base.c.toFixed(3)}`,
        footerRight: '5 STEPS'
      });
    });
  }

  function buildAnalogousExplorer(ctx) {
    const specs = [
      {
        key: 'wide',
        title: '宽域邻近',
        en: 'WIDE',
        desc: '±45° 舒展过渡，层次最丰富',
        offsets: [-45, -22, 0, 22, 45],
        levels: [0.42, 0.54, 0.66, 0.78, 0.9],
        chroma: [0.55, 0.8, 1, 0.7, 0.45],
        range: 'H−45° → H+45°'
      },
      {
        key: 'forward',
        title: '正向邻近',
        en: 'FORWARD',
        desc: '沿色环 +52° 展开，明度同步抬升',
        offsets: [0, 13, 26, 39, 52],
        levels: [0.5, 0.58, 0.66, 0.74, 0.82],
        chroma: [1, 0.95, 0.85, 0.7, 0.5],
        range: 'H → H+52°'
      },
      {
        key: 'backward',
        title: '逆向邻近',
        en: 'BACKWARD',
        desc: '沿色环 −52° 展开，由暗到亮收束',
        offsets: [-52, -39, -26, -13, 0],
        levels: [0.5, 0.58, 0.66, 0.74, 0.82],
        chroma: [0.5, 0.7, 0.85, 0.95, 1],
        range: 'H−52° → H'
      },
      {
        key: 'narrow',
        title: '窄域邻近',
        en: 'NARROW',
        desc: '±12° 微差，靠明度拉开节奏',
        offsets: [-12, -6, 0, 6, 12],
        levels: [0.28, 0.43, 0.58, 0.73, 0.88],
        chroma: [0.5, 0.78, 1, 0.72, 0.42],
        range: 'H ± 12°'
      },
      {
        key: 'highkey',
        title: '柔光高调',
        en: 'HIGH KEY',
        desc: '高亮低饱和，轻盈而有呼吸感',
        offsets: [-30, -15, 0, 15, 30],
        levels: [0.84, 0.88, 0.91, 0.94, 0.96],
        chroma: [0.45, 0.5, 0.55, 0.5, 0.45],
        range: 'HIGH KEY · H ± 30°'
      }
    ];

    return ctx.bases.map((base, index) => {
      const C = Math.max(base.c, 0.09);
      const variants = specs.map((spec) => {
        const colors = spec.offsets.map((offset, i) => {
          const hue = mod(base.h + offset, 360);
          const chroma = C * spec.chroma[i];
          return cAt(spec.levels[i], chroma, hue, hueName(chroma, hue));
        });
        const palette = makePalette({
          id: `analog-${index + 1}-${spec.key}`,
          group: 'analogous',
          tag: `ANALOG / ${spec.en}`,
          title: `邻近 · ${spec.title}`,
          subtitle: `${spec.desc} · 基于 ${ctx.colorHexes[index].toUpperCase()}`,
          colors,
          footerLeft: spec.range,
          footerRight: '5 COLORS'
        });
        palette.baseHex = ctx.colorHexes[index];
        palette.baseName = hueName(base.c, base.h);
        return palette;
      });
      return {
        index,
        hex: ctx.colorHexes[index],
        name: hueName(base.c, base.h),
        base,
        variants
      };
    });
  }

  function buildHarmony(ctx) {
    const H = ctx.H;
    const C = ctx.C;
    const baseHex = ensureHex(ctx.primaryHex);
    const baseColor = { hex: baseHex, name: '主色' };
    const dark = cAt(0.18, C * 0.6, H, '深调');
    const cream = cAt(0.95, 0.018, mod(H + 30, 360), '奶白');
    const specs = [
      {
        key: 'split',
        en: 'SPLIT',
        title: '分裂互补',
        desc: '避开正对冲突，张弛更耐看',
        colors: [
          dark,
          baseColor,
          cAt(0.46, C * 0.85, H + 150, '分裂 A'),
          cAt(0.64, C * 0.7, H + 210, '分裂 B'),
          cream
        ],
        footerLeft: `H ${Math.round(mod(H, 360))}° / 150° · 210°`
      },
      {
        key: 'triad',
        en: 'TRIAD',
        title: '三角配色',
        desc: '120° 三等分，饱满又平衡',
        colors: [
          dark,
          baseColor,
          cAt(0.44, C * 0.85, H + 120, '三角 A'),
          cAt(0.62, C * 0.8, H + 240, '三角 B'),
          cream
        ],
        footerLeft: `H ${Math.round(mod(H, 360))}° / 120° · 240°`
      },
      {
        key: 'tetrad',
        en: 'TETRAD',
        title: '四角配色',
        desc: '四组色相，适合丰富而有秩序的画面',
        colors: [
          dark,
          baseColor,
          cAt(0.46, C * 0.8, H + 90, '四角 A'),
          cAt(0.6, C * 0.75, H + 180, '四角 B'),
          cAt(0.74, C * 0.65, H + 270, '四角 C')
        ],
        footerLeft: `H ${Math.round(mod(H, 360))}° / 4-WAY`
      }
    ];

    return specs.map((spec) =>
      makePalette({
        id: `harmony-${spec.key}`,
        group: 'harmony',
        tag: `HARMONY / ${spec.en}`,
        title: spec.title,
        subtitle: spec.desc,
        colors: spec.colors,
        footerLeft: spec.footerLeft,
        footerRight: '5 COLORS'
      })
    );
  }

  /* ------------------------------------------------------------
     Harmonize + application recommendations
     ------------------------------------------------------------ */
  function average(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  }

  function stdDev(values) {
    if (values.length < 2) return 0;
    const mean = average(values);
    return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
  }

  function circularMeanHue(bases) {
    let x = 0;
    let y = 0;
    let weight = 0;
    bases.forEach((base) => {
      const w = Math.max(base.c, 0.02);
      const rad = (base.h * Math.PI) / 180;
      x += Math.cos(rad) * w;
      y += Math.sin(rad) * w;
      weight += w;
    });
    if (!weight) return 0;
    return mod((Math.atan2(y / weight, x / weight) * 180) / Math.PI, 360);
  }

  function hueSpread(bases) {
    if (bases.length < 2) return 0;
    let max = 0;
    for (let i = 0; i < bases.length; i++) {
      for (let j = i + 1; j < bases.length; j++) {
        const d = Math.abs(mod(bases[i].h - bases[j].h + 180, 360) - 180);
        max = Math.max(max, d);
      }
    }
    return max / 180;
  }

  function paletteStats(bases) {
    const ls = bases.map((base) => base.l);
    const cs = bases.map((base) => base.c);
    const lStd = stdDev(ls);
    const cStd = stdDev(cs);
    const spread = hueSpread(bases);
    const score = Math.round(
      clamp(100 - Math.max(0, lStd - 0.1) * 110 - Math.max(0, cStd - 0.055) * 180 - spread * 34, 28, 98)
    );
    return {
      avgL: average(ls),
      avgC: average(cs),
      lStd,
      cStd,
      spread,
      score,
      meanHue: circularMeanHue(bases)
    };
  }

  function makeMetric(before, after) {
    const parts = [];
    if (before.lStd > 0.002 && after.lStd < before.lStd) {
      const delta = Math.round((1 - after.lStd / before.lStd) * 100);
      if (delta >= 4) parts.push(`明度差 −${delta}%`);
    }
    if (before.spread > 0.002 && after.spread < before.spread) {
      const delta = Math.round((1 - after.spread / before.spread) * 100);
      if (delta >= 4) parts.push(`色相差 −${delta}%`);
    }
    return parts.length ? parts.join(' · ') : '已接近理想状态';
  }

  function optimizeColors(ctx, mode) {
    const bases = ctx.bases;
    const stats = paletteStats(bases);
    const single = bases.length === 1;

    if (single) {
      const base = bases[0];
      if (mode === 'balance') {
        return [0.42, 0.52, 0.62, 0.72, 0.82].map((l, i) =>
          cAt(l, base.c * [0.45, 0.7, 1, 0.7, 0.45][i], base.h, ['深调', '暗调', '主色', '浅调', '雾白'][i])
        );
      }
      if (mode === 'unify') {
        return [-26, -13, 0, 13, 26].map((offset, i) => {
          const hue = base.h + offset;
          const chroma = base.c * 0.85;
          return cAt([0.44, 0.52, 0.6, 0.68, 0.76][i], chroma, hue, hueName(chroma, hue));
        });
      }
      return [0.42, 0.52, 0.62, 0.72, 0.82].map((l, i) =>
        cAt(l, base.c * 0.36, base.h + [-16, -8, 0, 8, 16][i], hueName(base.c * 0.36, base.h))
      );
    }

    const items = bases.map((base, index) => ({ ...base, isPrimary: index === 0 }));
    const sorted = [...items].sort((a, b) => a.h - b.h);
    const n = sorted.length;
    const maxC = Math.max(...bases.map((base) => base.c), 0.001);
    const targetC = clamp(stats.avgC, 0.075, 0.16);

    let colors;
    if (mode === 'balance') {
      const targetL = clamp(stats.avgL, 0.48, 0.66);
      colors = sorted.map((base, i) => {
        const hue = base.c > 0.02 ? mixHue(base.h, stats.meanHue, 0.28) : stats.meanHue;
        const l = clamp(targetL + (i - (n - 1) / 2) * 0.025, 0.3, 0.84);
        const c = clamp(targetC * (0.8 + 0.4 * (base.c / maxC)), 0.05, 0.18);
        return { hex: oklchToHex(l, c, hue), name: hueName(c, hue), isPrimary: base.isPrimary };
      });
    } else if (mode === 'unify') {
      colors = sorted.map((base, i) => {
        const hue = mixHue(base.h, stats.meanHue, 0.55);
        const l = clamp(0.47 + (i / (n - 1)) * 0.31, 0.4, 0.82);
        const c = clamp(targetC * 0.9 * (0.85 + 0.3 * (base.c / maxC)), 0.055, 0.17);
        return { hex: oklchToHex(l, c, hue), name: hueName(c, hue), isPrimary: base.isPrimary };
      });
    } else {
      colors = items.map((base) => {
        const hue = mixHue(base.h, stats.meanHue, 0.25);
        const l = clamp(stats.avgL + (base.l - stats.avgL) * 0.35, 0.25, 0.92);
        const c = clamp(base.c * 0.42, 0.035, 0.09);
        return { hex: oklchToHex(l, c, hue), name: hueName(c, hue), isPrimary: base.isPrimary };
      });
    }

    if (mode !== 'soften') {
      const primaryIndex = colors.findIndex((color) => color.isPrimary);
      if (primaryIndex > 0) colors.unshift(colors.splice(primaryIndex, 1)[0]);
    }
    return colors.map(({ hex, name }) => ({ hex, name }));
  }

  function buildHarmonize(ctx) {
    const before = paletteStats(ctx.bases);
    const single = ctx.bases.length === 1;
    const specs = [
      {
        key: 'balance',
        en: 'BALANCE',
        title: '明度平衡',
        desc: '把颜色拉到相近的视觉重量，保留色相差异，让每个颜色拥有同样的存在感。'
      },
      {
        key: 'unify',
        en: 'UNIFY',
        title: '色温归一',
        desc: '把色相收拢到同一段色温，并排出一条明度节奏，适合做完整视觉系统。'
      },
      {
        key: 'soften',
        en: 'SOFTEN',
        title: '低饱和柔化',
        desc: '降低彩度、压缩明度差，把尖锐的对比变成更耐看的灰调。'
      }
    ];

    return specs.map((spec) => {
      const colors = optimizeColors(ctx, spec.key);
      const after = paletteStats(colors.map((color) => hexToOklch(color.hex)));
      const scoreBefore = single ? null : before.score;
      const scoreAfter = single ? null : Math.max(after.score, before.score);
      const metric = single ? '从单一颜色展开成完整配色' : makeMetric(before, after);
      const palette = makePalette({
        id: `harmonize-${spec.key}`,
        group: 'harmonize',
        tag: `OPTION / ${spec.en}`,
        title: spec.title,
        subtitle: spec.desc,
        colors,
        footerLeft: single ? 'SINGLE COLOR EXPANSION' : `SCORE ${scoreBefore} → ${scoreAfter}`,
        footerRight: `${colors.length} COLORS`
      });
      palette.en = spec.en;
      palette.scoreBefore = scoreBefore;
      palette.scoreAfter = scoreAfter;
      palette.metric = metric;
      palette.single = single;
      return palette;
    });
  }

  function buildApplications(ctx) {
    const bases = ctx.bases;
    const n = bases.length;
    const total = Math.max(n, 1);
    const avgL = average(bases.map((base) => base.l));
    const avgC = average(bases.map((base) => base.c));
    const meanHue = circularMeanHue(bases);
    const spread = hueSpread(bases);
    const warm = bases.filter((base) => base.c > 0.025 && base.h >= 15 && base.h <= 115).length / total;
    const cool = bases.filter((base) => base.c > 0.025 && base.h >= 160 && base.h <= 300).length / total;
    const pink = bases.filter((base) => base.c > 0.025 && (base.h >= 300 || base.h < 20)).length / total;
    const vivid = bases.filter((base) => base.c >= 0.13).length / total;
    const dark = bases.filter((base) => base.l < 0.45).length / total;
    const light = bases.filter((base) => base.l > 0.72).length / total;
    const luminances = ctx.colorHexes.map((hex) => relativeLuminance(hex));
    const contrast =
      ctx.colorHexes.length > 1
        ? (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05)
        : 4.5;
    const scenes = [
      {
        id: 'tech',
        title: '科技与 SaaS',
        icon: 'tech',
        uses: ['数字产品', '发布会视觉'],
        signal: cool > 0.3 ? '冷调专业' : '高对比',
        reason: () =>
          cool > 0.3
            ? '冷色占比高，天然带有专业、未来与秩序感。'
            : '不依赖蓝色，也能用层级与对比建立科技感。',
        score: () =>
          32 +
          cool * 22 +
          (avgC > 0.07 && avgC < 0.2 ? 8 : 0) +
          (contrast >= 4 ? 10 : 0) +
          (avgL < 0.6 ? 8 : 0) +
          (spread < 0.5 ? 6 : 0)
      },
      {
        id: 'food',
        title: '餐饮与食品',
        icon: 'food',
        uses: ['餐饮品牌', '包装与菜单'],
        signal: warm > 0.3 ? '暖色食欲' : '精品调性',
        reason: () =>
          warm > 0.3
            ? '暖色与较高的彩度会放大食欲和热闹感。'
            : '克制的暖调更适合精品餐饮、咖啡与烘焙品牌。',
        score: () =>
          32 + warm * 24 + (avgC >= 0.12 ? 14 : avgC >= 0.08 ? 7 : 0) + (contrast >= 3.5 ? 8 : 0) + (avgL < 0.7 ? 6 : 0)
      },
      {
        id: 'fashion',
        title: '时尚与奢侈',
        icon: 'fashion',
        uses: ['品牌视觉', '高端零售'],
        signal: avgC < 0.1 ? '低饱和' : '设计感',
        reason: () =>
          avgC < 0.1
            ? '低饱和与强对比制造距离感，适合时尚、珠宝与高端零售。'
            : '有记忆点的色彩更适合做年轻化、设计师品牌。',
        score: () =>
          31 +
          (avgC < 0.1 ? 16 : 0) +
          (contrast >= 5 ? 20 : contrast >= 3 ? 8 : 0) +
          (dark > 0.3 || light > 0.35 ? 10 : 0) +
          (warm > 0.3 ? 6 : 0)
      },
      {
        id: 'beauty',
        title: '美妆与护理',
        icon: 'beauty',
        uses: ['美妆品牌', '生活方式'],
        signal: pink > 0.3 ? '粉调柔和' : '明度柔和',
        reason: () =>
          pink > 0.3
            ? '粉调与高明度传递洁净、温柔和轻盈。'
            : '柔和的明度关系适合强调舒适与护理感的产品。',
        score: () =>
          31 + pink * 20 + (avgL > 0.62 ? 16 : 0) + (avgC < 0.14 ? 12 : 0) + light * 8 + (contrast < 4.5 ? 5 : 0)
      },
      {
        id: 'music',
        title: '音乐与潮流',
        icon: 'music',
        uses: ['音乐节', '夜间视觉'],
        signal: vivid > 0.35 ? '高饱和' : '亚文化',
        reason: () =>
          vivid > 0.35
            ? '高饱和的色彩有舞台感，适合音乐节、潮流活动与夜间视觉。'
            : '克制的色彩更适合独立音乐与亚文化品牌。',
        score: () =>
          28 +
          (avgC >= 0.14 ? 18 : 0) +
          vivid * 16 +
          dark * 12 +
          (contrast >= 6 ? 10 : 0) +
          ((meanHue > 270 && meanHue < 340) || (meanHue > 170 && meanHue < 210) ? 8 : 0)
      },
      {
        id: 'interior',
        title: '家居与空间',
        icon: 'interior',
        uses: ['室内设计', '长期界面'],
        signal: avgC < 0.09 ? '低饱和' : '局部强调',
        reason: () =>
          avgC < 0.09
            ? '低饱和中性色耐看、包容，适合家居空间与长期使用的产品。'
            : '有层次的色彩适合做空间里的局部强调。',
        score: () =>
          36 +
          (avgC < 0.09 ? 18 : 0) +
          (avgL > 0.5 && avgL < 0.82 ? 14 : 0) +
          warm * 10 +
          (contrast < 4 ? 8 : 0) +
          (spread < 0.4 ? 6 : 0) -
          (avgC >= 0.14 ? 10 : 0)
      },
      {
        id: 'finance',
        title: '金融与商务',
        icon: 'finance',
        uses: ['金融服务', 'B 端产品'],
        signal: cool > 0.3 ? '可信赖' : '克制',
        reason: () =>
          cool > 0.3
            ? '蓝色相与克制的彩度，是可信赖感的通用语言。'
            : '清晰的层级与对比，适合需要稳定感的商务场景。',
        score: () =>
          32 + cool * 18 + (avgC < 0.12 ? 14 : 0) + (contrast >= 5 ? 12 : 0) + (avgL < 0.65 ? 8 : 0) + (spread < 0.4 ? 6 : 0)
      },
      {
        id: 'kids',
        title: '母婴与教育',
        icon: 'kids',
        uses: ['母婴产品', '儿童教育'],
        signal: avgL > 0.7 ? '高明度' : '亲和',
        reason: () =>
          avgL > 0.7
            ? '明亮、低刺激，亲和力强，适合家庭与教育场景。'
            : '柔和的对比比高饱和更适合长时间陪伴型产品。',
        score: () =>
          28 +
          (avgL > 0.7 ? 20 : 0) +
          (avgC < 0.13 ? 14 : 0) +
          light * 10 +
          warm * 8 +
          (contrast < 4.5 ? 6 : 0) -
          (avgC >= 0.14 ? 12 : 0)
      },
      {
        id: 'travel',
        title: '旅游与酒店',
        icon: 'travel',
        uses: ['旅行品牌', '酒店与民宿'],
        signal: warm > 0.3 ? '自然暖调' : '清透冷调',
        reason: () =>
          warm > 0.3
            ? '暖色与自然感让旅行、度假和目的地品牌更有温度。'
            : '清透的冷调与留白更适合酒店、航空和高端旅行。',
        score: () =>
          31 +
          (warm > 0.3 ? 14 : cool > 0.3 ? 12 : 4) +
          (avgC < 0.14 ? 10 : 2) +
          (avgL > 0.55 ? 10 : 0) +
          (spread > 0.4 ? 6 : 0) +
          (contrast >= 3 ? 6 : 0)
      },
      {
        id: 'gaming',
        title: '游戏与电竞',
        icon: 'gaming',
        uses: ['游戏视觉', '电竞活动'],
        signal: vivid > 0.35 ? '高能霓虹' : '暗调叙事',
        reason: () =>
          vivid > 0.35
            ? '高彩度与深色背景形成屏幕发光感，适合游戏与电竞赛事。'
            : '暗调、低饱和的层级更适合叙事型游戏与沉浸式界面。',
        score: () =>
          30 +
          vivid * 22 +
          (avgC >= 0.14 ? 14 : 0) +
          dark * 12 +
          (contrast >= 5 ? 10 : 0) +
          ((meanHue > 250 && meanHue < 340) || (meanHue > 160 && meanHue < 210) ? 8 : 0)
      },
      {
        id: 'health',
        title: '医疗与健康',
        icon: 'health',
        uses: ['医疗品牌', '健康产品'],
        signal: cool > 0.3 ? '冷静可信' : '洁净柔和',
        reason: () =>
          cool > 0.3
            ? '冷色与清晰对比传递专业、洁净和可信赖感。'
            : '低刺激的柔和色调更适合日常健康与护理产品。',
        score: () =>
          33 +
          cool * 18 +
          (avgL > 0.62 ? 14 : 0) +
          (avgC < 0.1 ? 14 : 0) +
          (contrast >= 4 ? 8 : 0) +
          (contrast < 5 ? 4 : 0)
      },
      {
        id: 'automotive',
        title: '汽车与工业',
        icon: 'automotive',
        uses: ['汽车品牌', '工业设计'],
        signal: dark > 0.3 ? '深色金属' : '精密中性',
        reason: () =>
          dark > 0.3
            ? '深色与高对比适合汽车、机械和工业产品的力量感。'
            : '中性、精确的色阶更适合工业设计和制造品牌。',
        score: () =>
          30 +
          (avgC < 0.12 ? 14 : 0) +
          (contrast >= 5 ? 16 : 0) +
          dark * 12 +
          cool * 8 +
          (avgL < 0.55 ? 8 : 0)
      },
      {
        id: 'editorial',
        title: '出版与编辑',
        icon: 'editorial',
        uses: ['杂志版面', '文化出版'],
        signal: avgC < 0.1 ? '纸感低饱和' : '编辑强调',
        reason: () =>
          avgC < 0.1
            ? '低饱和与清晰层级适合长阅读、杂志和文化出版。'
            : '有节制的强调色适合做栏目、封面和专题视觉。',
        score: () =>
          32 +
          (avgC < 0.1 ? 16 : 0) +
          (contrast >= 5 ? 14 : 0) +
          (avgL > 0.55 ? 8 : 0) +
          light * 8 +
          (spread < 0.5 ? 6 : 0)
      },
      {
        id: 'photography',
        title: '摄影与影像',
        icon: 'photography',
        uses: ['摄影集', '影像后期'],
        signal: avgC < 0.08 ? '单色层次' : '色彩叙事',
        reason: () =>
          avgC < 0.08
            ? '低彩度与强明暗对比让画面把注意力留给主体和质感。'
            : '明确的色彩关系更适合做系列影像和后期调色参考。',
        score: () =>
          31 +
          (avgC < 0.08 ? 18 : 0) +
          (contrast >= 6 ? 18 : 0) +
          (dark > 0.3 || light > 0.35 ? 10 : 0) +
          (spread < 0.4 ? 6 : 0) +
          (vivid < 0.2 ? 6 : 0)
      }
    ];

    const ranked = scenes
      .map((scene) => {
        const score = Math.round(clamp(scene.score() + 18, 42, 97));
        return {
          ...scene,
          score,
          reason: scene.reason(),
          tags: [...scene.uses, scene.signal],
          hexes: ctx.colorHexes.slice(0, 8),
          dominant: ctx.primaryHex
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 9);

    return ranked;
  }

  function buildCinematicLegacy(ctx) {
    const hsb = ctx.colorHexes.map((hex) => rgbToHsb(hexToRgb(hex)));
    const H = ctx.primary.c < 0.02 ? 210 : ctx.primary.h;
    const avgS = average(hsb.map((item) => item.s));
    const avgB = average(hsb.map((item) => item.b));
    const warm = H >= 15 && H <= 115;
    const cool = H >= 160 && H <= 300;
    const hs = (h, s, l, name) => ({ hex: hslHex(h, s, l), name });
    const coolH = warm ? 198 : cool ? H : 198;
    const warmH = warm ? H : 38;
    const redH = H < 25 || H > 335 ? H : 354;
    const greenH = H >= 120 && H <= 170 ? H : 150;
    const pinkH = H > 300 || H < 20 ? H : 338;

    const specs = [
      {
        key: 'teal-orange',
        title: '银翼杀手 · 雾蓝灰橙',
        en: 'TEAL / ORANGE',
        desc: '冷雾蓝压暗，暖橙做点睛，商业大片的通用语法。',
        colors: [
          hs(coolH, 0.18, 0.1, '夜幕'),
          hs(coolH, 0.22, 0.24, '阴影'),
          hs(coolH, 0.15, 0.42, '中调'),
          hs(warmH, 0.36, 0.8, '高光'),
          hs(warmH, 0.62, 0.58, '点睛')
        ],
        score: () => 55 + (warm ? 20 : cool ? 18 : 10) + (avgS > 0.4 ? 8 : 2)
      },
      {
        key: 'red-green',
        title: '花样年华 · 暗红墨绿',
        en: 'RED / GREEN',
        desc: '酒红与墨绿压出年代感，一点金色收尾。',
        colors: [
          hs(redH, 0.45, 0.12, '酒窖'),
          hs(redH, 0.4, 0.24, '暗红'),
          hs(greenH, 0.25, 0.3, '墨绿'),
          hs(42, 0.35, 0.62, '旧金'),
          hs(42, 0.22, 0.88, '米白')
        ],
        score: () => 50 + (warm ? 20 : 4) + (avgB < 0.6 ? 12 : 4) + (avgS > 0.5 ? 5 : 0)
      },
      {
        key: 'retro-pink',
        title: '韦斯·安德森 · 复古粉',
        en: 'RETRO PINK',
        desc: '对称粉彩与奶油色，轻快、怪趣、像一帧定格。',
        colors: [
          hs(pinkH, 0.32, 0.78, '复古粉'),
          hs(24, 0.55, 0.82, '蜜桃'),
          hs(46, 0.38, 0.92, '奶油'),
          hs(182, 0.18, 0.55, '薄荷'),
          hs(pinkH, 0.42, 0.38, '深玫瑰')
        ],
        score: () => 50 + (warm ? 10 : 0) + (avgB > 0.6 ? 16 : 4) + (H > 300 || H < 30 ? 10 : 0)
      },
      {
        key: 'morandi',
        title: '莫兰迪 · 灰调静物',
        en: 'MORANDI',
        desc: '把彩度退到背景里，留一个安静但明确的层次。',
        colors: [
          hs(H, 0.08, 0.28, '岩灰'),
          hs(H + 28, 0.1, 0.46, '灰调'),
          hs(H + 170, 0.07, 0.62, '灰蓝'),
          hs(40, 0.08, 0.78, '麦色'),
          hs(H, 0.06, 0.9, '纸白')
        ],
        score: () => 55 + (avgS < 0.5 ? 18 : 2) + (avgB > 0.5 ? 10 : 2)
      },
      {
        key: 'noir-gold',
        title: '黑色电影 · 冷灰金',
        en: 'NOIR / GOLD',
        desc: '黑灰打底，一束金色把注意力留在画面中心。',
        colors: [
          hs(H, 0.05, 0.06, '黑场'),
          hs(H, 0.06, 0.16, '炭灰'),
          hs(H, 0.07, 0.34, '钢灰'),
          hs(42, 0.12, 0.82, '骨白'),
          hs(42, 0.45, 0.54, '旧金')
        ],
        score: () => 50 + (avgB < 0.5 ? 16 : 4) + (avgS < 0.5 ? 10 : 0) + (H > 180 && H < 280 ? 8 : 0)
      }
    ];

    return specs
      .sort((a, b) => b.score() - a.score())
      .slice(0, 3)
      .map((spec, index) => {
        const palette = makePalette({
          id: `cinema-${spec.key}`,
          group: 'cinematic',
          tag: `CINEMA / ${String(index + 1).padStart(2, '0')}`,
          title: spec.title,
          subtitle: spec.desc,
          colors: spec.colors,
          footerLeft: `${warm ? 'WARM' : cool ? 'COOL' : 'NEUTRAL'} · LOW SAT`,
          footerRight: '5 COLORS'
        });
        palette.filmStyle = spec.title;
        palette.filmEn = spec.en;
        return palette;
      });
  }

  function buildCinematic(ctx) {
    const matcher = window.ChromaCinema;
    if (!matcher) return [];
    const result = matcher.match(ctx.colorHexes);
    if (!result || !result.matches.length) return [];

    return result.matches.map((match, index) => {
      const anchor = match.colors[match.anchorIndex] || match.colors[0];
      const anchorHex = (anchor && anchor.hex ? anchor.hex : ctx.primaryHex).toUpperCase();
      const palette = makePalette({
        id: `cinema-${match.film.id}-${index + 1}`,
        group: 'cinematic',
        tag: `CINEMA / 0${index + 1} · ΔE2000`,
        title: `${match.film.titleZh} / ${match.film.titleEn}`,
        subtitle: `${match.film.year} · ${match.film.scene}`,
        colors: match.colors,
        footerLeft: `${match.film.year} · ${match.film.scene}`,
        footerRight: '5 COLORS'
      });
      palette.film = match.film;
      palette.match = match;
      palette.anchorHex = anchorHex;
      palette.anchorIndex = match.anchorIndex;
      palette.primaryDistance = match.primaryDistance;
      palette.filmStyle = match.film.titleEn;
      palette.filmEn = match.film.titleEn;
      return palette;
    });
  }

  /* ------------------------------------------------------------
     Gradients
     ------------------------------------------------------------ */
  function gradientStops(hexes, stepsPerSegment = 2) {
    const out = [];
    for (let i = 0; i < hexes.length - 1; i++) {
      for (let s = 0; s < stepsPerSegment; s++) {
        const t = s / stepsPerSegment;
        out.push({
          hex: mixHex(hexes[i], hexes[i + 1], t),
          pos: ((i + t) / (hexes.length - 1)) * 100
        });
      }
    }
    out.push({ hex: hexes[hexes.length - 1], pos: 100 });
    return out;
  }

  function linearGradient(angle, hexes) {
    const stops = gradientStops(hexes)
      .map((s) => `${s.hex.toUpperCase()} ${s.pos.toFixed(1)}%`)
      .join(', ');
    return `linear-gradient(${angle}deg, ${stops})`;
  }

  function radialGradient(position, hexes) {
    const stops = gradientStops(hexes)
      .map((s) => `${s.hex.toUpperCase()} ${s.pos.toFixed(1)}%`)
      .join(', ');
    return `radial-gradient(circle at ${position}, ${stops})`;
  }

  function conicFromHexes(hexes, from = 210) {
    const stops = hexes
      .map((hex, index) => `${hex.toUpperCase()} ${((index / Math.max(hexes.length - 1, 1)) * 100).toFixed(1)}%`)
      .join(', ');
    return `conic-gradient(from ${from}deg, ${stops})`;
  }

  function buildGradientsLegacy(ctx) {
    const H = ctx.H;
    const C = Math.max(ctx.C, 0.09);
    const baseHex = ensureHex(ctx.primaryHex);
    const all = ctx.colorHexes;
    const pale = oklchToHex(0.95, Math.min(C * 0.28, 0.045), H);
    const deep = oklchToHex(0.12, 0.055, mixHue(H, 218, 0.45));
    const directColors = all.length > 1 ? all : [baseHex, oklchToHex(0.76, C * 0.7, H + 36)];
    const balanced = optimizeColors(ctx, 'balance').map((color) => color.hex);
    const unified = optimizeColors(ctx, 'unify').map((color) => color.hex);
    const softened = optimizeColors(ctx, 'soften').map((color) => color.hex);
    const mid = directColors[Math.floor(directColors.length / 2)] || baseHex;

    const directSpectrum = linearGradient(120, [...directColors, pale]);
    const directAurora = linearGradient(110, [deep, ...directColors, oklchToHex(0.9, 0.05, H + 160)]);
    const directRadial = radialGradient('30% 24%', [pale, ...directColors, deep]);
    const directWheel = conicFromHexes([...directColors, directColors[0]], 210);

    const balancedFlow = linearGradient(135, [...balanced, pale]);
    const unifiedAurora = linearGradient(110, [deep, ...unified, pale]);
    const softFade = linearGradient(150, [...softened, oklchToHex(0.96, 0.022, H)]);
    const unifiedWheel = conicFromHexes([...unified, unified[0]], 210);

    const specs = [
      {
        key: 'full-spectrum',
        group: 'direct',
        title: '全色流光',
        en: 'FULL SPECTRUM',
        desc: '直接串联你输入的全部颜色，保留原始关系，适合大面积背景。',
        type: 'LINEAR',
        label: '120°',
        css: directSpectrum,
        size: '150% 150%',
        preview: mid
      },
      {
        key: 'multi-aurora',
        group: 'direct',
        title: '多色极光',
        en: 'AURORA',
        desc: '深色底承托全部输入色，像夜空中缓慢移动的光带。',
        type: 'LINEAR',
        label: '110°',
        css: directAurora,
        size: '160% 160%',
        preview: directColors[0]
      },
      {
        key: 'radial-field',
        group: 'direct',
        title: '径向色场',
        en: 'RADIAL FIELD',
        desc: '以你选的颜色为半径，从中心向外铺开。',
        type: 'RADIAL',
        label: '30 / 24',
        css: directRadial,
        size: '100% 100%',
        preview: mid
      },
      {
        key: 'direct-wheel',
        group: 'direct',
        title: '锥形色环',
        en: 'CONIC WHEEL',
        desc: '把你选的颜色首尾相接，绕成完整一圈。',
        type: 'CONIC',
        label: 'FROM 210°',
        css: directWheel,
        size: '100% 100%',
        preview: directColors[0]
      },
      {
        key: 'balanced-flow',
        group: 'optimized',
        title: '平衡流光',
        en: 'BALANCED FLOW',
        desc: '先做明度平衡，再拉成顺滑渐变，冲突更少。',
        type: 'LINEAR',
        label: '135°',
        css: balancedFlow,
        size: '150% 150%',
        preview: balanced[Math.floor(balanced.length / 2)]
      },
      {
        key: 'unified-aurora',
        group: 'optimized',
        title: '归一极光',
        en: 'UNIFIED AURORA',
        desc: '色温归一后的低冲突渐变，适合做完整视觉系统。',
        type: 'LINEAR',
        label: '110°',
        css: unifiedAurora,
        size: '160% 160%',
        preview: unified[Math.floor(unified.length / 2)]
      },
      {
        key: 'soft-fade',
        group: 'optimized',
        title: '柔化雾面',
        en: 'SOFT FADE',
        desc: '降低彩度后的柔和过渡，安静、耐看、不刺眼。',
        type: 'LINEAR',
        label: '150°',
        css: softFade,
        size: '150% 150%',
        preview: softened[0]
      },
      {
        key: 'harmonized-wheel',
        group: 'optimized',
        title: '优化色环',
        en: 'HARMONIZED WHEEL',
        desc: '把优化后的颜色排成完整锥形色环，适合图表与装饰。',
        type: 'CONIC',
        label: 'FROM 210°',
        css: unifiedWheel,
        size: '100% 100%',
        preview: unified[0]
      }
    ];

    return specs.map((spec) => {
      const gradient = {
        ...spec,
        id: `grad-${spec.key}`,
        code: `background: ${spec.css};`
      };
      gradient.cssExport = `.gradient--${spec.key} {\n  background: ${spec.css};\n  background-size: ${spec.size};\n}`;
      return gradient;
    });
  }

  const GRADIENT_CATEGORIES = [
    {
      id: 'basic',
      title: '基础渐变',
      en: 'FOUNDATION',
      desc: '线性与径向，方向明确、结构稳定，是界面与品牌最常用的底色。'
    },
    {
      id: 'fluid-optical',
      title: '流体光学',
      en: 'FLUID / OPTICAL',
      desc: '液态、网格、极光、波浪、全息、虹彩、棱镜与蛋白石，用流体和光谱制造折射。'
    },
    {
      id: 'material-light',
      title: '材质光效',
      en: 'MATERIAL / LIGHT',
      desc: '金属、玻璃、霓虹、辉光、日光、Bloom、双色调与叠加，用反射和发光建立能量。'
    },
    {
      id: 'atmosphere-texture',
      title: '氛围纹理',
      en: 'ATMOSPHERE / TEXTURE',
      desc: '梦境、烟雾、雾霭、空灵、颗粒、噪点、半调与抖动，用低对比和肌理建立情绪。'
    },
    {
      id: 'digital-geometry',
      title: '数字几何',
      en: 'DIGITAL / GEOMETRY',
      desc: '像素、故障、RGB、扫描线、等高线、图案、几何与渐变映射，用屏幕和结构语言建立秩序。'
    }
  ];

  const GRADIENT_CATEGORY_MAP = {
    basic: 'basic',
    creative: 'fluid-optical',
    fluid: 'fluid-optical',
    optical: 'fluid-optical',
    material: 'material-light',
    light: 'material-light',
    atmosphere: 'atmosphere-texture',
    texture: 'atmosphere-texture',
    digital: 'digital-geometry',
    geometry: 'digital-geometry',
    effect: 'material-light',
    image: 'digital-geometry'
  };

  const GRADIENT_TITLE_ZH = {
    Liquid: '液态',
    Aurora: '极光',
    Wave: '波浪',
    Holographic: '全息',
    Iridescent: '虹彩',
    Prismatic: '棱镜',
    Opal: '蛋白石',
    Chrome: '铬',
    Metallic: '金属',
    Glass: '玻璃',
    Neon: '霓虹',
    Glow: '辉光',
    Solar: '日光',
    Bloom: '泛光',
    Dreamy: '梦幻',
    Smoke: '烟雾',
    Fog: '雾霭',
    Ethereal: '空灵',
    Grainy: '颗粒',
    Noise: '噪点',
    Halftone: '半调',
    Dither: '抖动',
    Pixel: '像素',
    Glitch: '故障',
    RGB: '红绿蓝通道',
    Scanline: '扫描线',
    Contour: '等高线',
    Pattern: '图案',
    Geometric: '几何'
  };

  function buildGradients(ctx) {
    const H = ctx.H;
    const C = Math.max(ctx.C, 0.09);
    const baseHex = ensureHex(ctx.primaryHex);
    const all = ctx.colorHexes.map(ensureHex).filter(Boolean);
    const pale = oklchToHex(0.95, Math.min(C * 0.28, 0.045), H);
    const deep = oklchToHex(0.12, 0.055, mixHue(H, 218, 0.45));
    const colors = [...new Set([baseHex, ...all])].slice(0, 4);
    while (colors.length < 3) {
      colors.push(colors.length === 1 ? oklchToHex(0.74, C * 0.75, H + 36) : pale);
    }
    const c1 = colors[0];
    const c2 = colors[1];
    const c3 = colors[2];
    const c4 = colors[3] || pale;
    const spectral = [
      oklchToHex(0.64, 0.2, H),
      oklchToHex(0.68, 0.17, H + 48),
      oklchToHex(0.72, 0.15, H + 96),
      oklchToHex(0.68, 0.17, H + 158),
      oklchToHex(0.62, 0.2, H + 220),
      oklchToHex(0.66, 0.18, H + 292)
    ];
    const iridescent = [
      oklchToHex(0.82, 0.09, H),
      oklchToHex(0.78, 0.12, H + 52),
      oklchToHex(0.84, 0.08, H + 112),
      oklchToHex(0.76, 0.13, H + 188),
      oklchToHex(0.88, 0.06, H + 260)
    ];

    const specs = [
      {
        key: 'linear',
        category: 'basic',
        title: '线性渐变',
        en: 'LINEAR',
        type: 'LINEAR',
        label: '120°',
        desc: '一条方向明确的平滑过渡，最适合大面积底色和界面分区。',
        css: `linear-gradient(120deg, ${c1} 0%, ${c2} 48%, ${c3} 100%)`,
        canvasType: 'linear',
        colors: [c1, c2, c3],
        size: '150% 150%'
      },
      {
        key: 'radial',
        category: 'basic',
        title: '径向渐变',
        en: 'RADIAL',
        type: 'RADIAL',
        label: 'CENTER',
        desc: '从中心向外扩散的光圈式过渡，适合聚焦和空间纵深。',
        css: `radial-gradient(circle at 32% 28%, ${pale} 0%, ${c1} 34%, ${deep} 100%)`,
        canvasType: 'radial',
        colors: [pale, c1, deep],
        size: '100% 100%'
      },
      {
        key: 'mesh',
        category: 'fluid',
        title: '网格渐变',
        en: 'MESH',
        type: 'MESH',
        label: '3 BLOBS',
        desc: '多个色域互相融合，形成没有明确边界的网格光场。',
        css: `radial-gradient(circle at 18% 22%, ${c1} 0%, transparent 52%), radial-gradient(circle at 82% 18%, ${c2} 0%, transparent 54%), radial-gradient(circle at 52% 88%, ${c3} 0%, transparent 58%), ${deep}`,
        canvasType: 'mesh',
        colors: [c1, c2, c3, deep],
        size: '100% 100%'
      },
      {
        key: 'free',
        category: 'creative',
        title: '自由渐变',
        en: 'FREE',
        type: 'FREE',
        label: 'IRREGULAR',
        desc: '不均匀的节点和节奏，让渐变像一段有机的色带。',
        css: `linear-gradient(115deg, ${c1} 0%, ${c2} 16%, ${c3} 39%, ${c2} 61%, ${c1} 83%, ${pale} 100%)`,
        canvasType: 'free',
        colors: [c1, c2, c3, pale],
        size: '150% 150%'
      },
      {
        key: 'duotone',
        category: 'effect',
        title: '双色调渐变',
        en: 'DUOTONE',
        type: 'DUOTONE',
        label: '2 TONES',
        desc: '只用两种色相压出强对比，像电影海报的双色印刷。',
        css: `linear-gradient(135deg, ${deep} 0%, ${c1} 100%)`,
        canvasType: 'duotone',
        colors: [deep, c1],
        size: '150% 150%'
      },
      {
        key: 'gradient-overlay',
        category: 'effect',
        title: '渐变叠加',
        en: 'OVERLAY',
        type: 'OVERLAY',
        label: 'LAYERED',
        desc: '在底色上叠一层透明光，适合做卡片、封面和氛围层。',
        css: `linear-gradient(160deg, transparent 0%, ${c2} 55%, ${c1} 100%), ${baseHex}`,
        canvasType: 'overlay',
        colors: [baseHex, c2, c1],
        size: '100% 100%'
      },
      {
        key: 'gradient-map',
        category: 'image',
        title: '渐变映射',
        en: 'GRADIENT MAP',
        type: 'GRADIENT MAP',
        label: 'LUMINANCE',
        desc: '把画面的暗部到高光映射成一组颜色，适合照片与影像调色。',
        css: `linear-gradient(90deg, ${deep} 0%, ${c1} 24%, ${c2} 55%, ${c3} 78%, ${pale} 100%)`,
        canvasType: 'map',
        colors: [deep, c1, c2, c3, pale],
        size: '100% 100%'
      },
      {
        key: 'liquid',
        category: 'fluid',
        title: 'Liquid',
        en: 'LIQUID',
        type: 'FLUID',
        label: 'VISCOSITY',
        desc: '像高光液体一样互相融合的色域，边缘保留柔软的流动感。',
        css: `radial-gradient(circle at 20% 24%, ${c1} 0%, transparent 44%), radial-gradient(circle at 82% 20%, ${c2} 0%, transparent 48%), radial-gradient(circle at 58% 86%, ${c3} 0%, transparent 52%), linear-gradient(135deg, ${deep}, ${c2} 52%, ${pale})`,
        colors: [c1, c2, c3, pale],
        size: '100% 100%'
      },
      {
        key: 'aurora',
        category: 'fluid',
        title: 'Aurora',
        en: 'AURORA',
        type: 'FLUID',
        label: 'CURTAIN',
        desc: '像极光帘幕一样横向摆动，暗部与高彩度交替出现。',
        css: `linear-gradient(112deg, ${deep} 0%, ${c1} 14%, ${c2} 31%, ${c3} 47%, ${c2} 63%, ${c1} 80%, ${deep} 100%)`,
        colors: [deep, c1, c2, c3],
        size: '160% 160%'
      },
      {
        key: 'wave',
        category: 'fluid',
        title: 'Wave',
        en: 'WAVE',
        type: 'FLUID',
        label: 'RIPPLE',
        desc: '重复的波峰与波谷，让渐变色产生横向流动的节奏。',
        css: `repeating-linear-gradient(112deg, ${deep} 0 9%, ${c2} 16%, ${c1} 24%, ${pale} 30%, ${c3} 38%, ${deep} 48% 58%)`,
        colors: [deep, c1, c2, c3],
        size: '140% 140%'
      },
      {
        key: 'holographic',
        category: 'optical',
        title: 'Holographic',
        en: 'HOLOGRAPHIC',
        type: 'OPTICAL',
        label: 'SPECTRUM',
        desc: '全息膜式的多光谱渐变，像光栅一样随角度变化。',
        css: `linear-gradient(120deg, ${spectral.join(', ')})`,
        colors: spectral,
        size: '150% 150%'
      },
      {
        key: 'iridescent',
        category: 'optical',
        title: 'Iridescent',
        en: 'IRIDESCENT',
        type: 'OPTICAL',
        label: 'THIN FILM',
        desc: '低饱和的薄膜虹彩，像肥皂泡与贝壳内壁一样柔和。',
        css: `radial-gradient(circle at 28% 22%, ${pale} 0%, transparent 38%), linear-gradient(128deg, ${iridescent.join(', ')})`,
        colors: iridescent,
        size: '130% 130%'
      },
      {
        key: 'prismatic',
        category: 'optical',
        title: 'Prismatic',
        en: 'PRISMATIC',
        type: 'OPTICAL',
        label: 'PRISM',
        desc: '硬边光谱分段，模拟棱镜把白光拆成纯色光带。',
        css: `linear-gradient(112deg, ${spectral[0]} 0 11%, ${spectral[1]} 11% 22%, ${spectral[2]} 22% 33%, ${spectral[3]} 33% 50%, ${spectral[4]} 50% 67%, ${spectral[5]} 67% 84%, ${spectral[0]} 84% 100%)`,
        colors: spectral,
        size: '120% 120%'
      },
      {
        key: 'opal',
        category: 'optical',
        title: 'Opal',
        en: 'OPAL',
        type: 'OPTICAL',
        label: 'MINERAL',
        desc: '蛋白石一样的乳白底与局部虹彩，安静但不单调。',
        css: `radial-gradient(circle at 26% 20%, ${pale} 0%, transparent 42%), radial-gradient(circle at 78% 72%, ${iridescent[2]} 0%, transparent 44%), linear-gradient(135deg, ${iridescent[0]}, ${iridescent[3]} 55%, ${c2})`,
        colors: [pale, ...iridescent, c2],
        size: '120% 120%'
      },
      {
        key: 'chrome',
        category: 'material',
        title: 'Chrome',
        en: 'CHROME',
        type: 'MATERIAL',
        label: 'REFLECT',
        desc: '高对比金属反射带，像铬面一样把明暗折成硬朗的条带。',
        css: `linear-gradient(115deg, #08090b 0%, #7f8790 12%, #f5f7f8 20%, #59616a 31%, #111317 46%, #b9c1c7 56%, #f8f9fa 64%, #4c535b 78%, #08090b 100%)`,
        colors: ['#08090B', '#F5F7F8', '#59616A', '#B9C1C7', '#4C535B'],
        size: '150% 150%'
      },
      {
        key: 'metallic',
        category: 'material',
        title: 'Metallic',
        en: 'METALLIC',
        type: 'MATERIAL',
        label: 'BRUSHED',
        desc: '带彩色金属光泽的反射渐变，适合汽车、硬件与工业感。',
        css: `linear-gradient(118deg, ${deep} 0%, ${c1} 18%, ${pale} 31%, ${c2} 47%, ${deep} 64%, ${c3} 82%, ${pale} 100%)`,
        colors: [deep, c1, pale, c2, c3],
        size: '150% 150%'
      },
      {
        key: 'glass',
        category: 'material',
        title: 'Glass',
        en: 'GLASS',
        type: 'MATERIAL',
        label: 'TRANSLUCENT',
        desc: '透明玻璃式叠层，用高光与冷色边缘制造通透的厚度。',
        css: `linear-gradient(135deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0.03) 34%, rgba(255,255,255,0.32) 54%, rgba(255,255,255,0.04) 78%), linear-gradient(135deg, ${c2}, ${c1} 58%, ${deep})`,
        colors: [pale, c2, c1, deep],
        size: '130% 130%'
      },
      {
        key: 'neon',
        category: 'light',
        title: 'Neon',
        en: 'NEON',
        type: 'LIGHT',
        label: 'GLOW TUBE',
        desc: '近黑底上的高亮霓虹中心，像灯管在暗处发光。',
        css: `radial-gradient(circle at 50% 48%, ${pale} 0%, ${c1} 16%, ${c2} 34%, transparent 62%), linear-gradient(135deg, #05060a, ${deep} 60%, #05060a)`,
        colors: [pale, c1, c2, deep],
        size: '120% 120%'
      },
      {
        key: 'glow',
        category: 'light',
        title: 'Glow',
        en: 'GLOW',
        type: 'LIGHT',
        label: 'HALO',
        desc: '柔和的中心光晕向四周衰减，适合做发光背景。',
        css: `radial-gradient(circle at 50% 50%, ${pale} 0%, ${c2} 24%, ${c1} 46%, ${deep} 82%)`,
        colors: [pale, c2, c1, deep],
        size: '100% 100%'
      },
      {
        key: 'solar',
        category: 'light',
        title: 'Solar',
        en: 'SOLAR',
        type: 'LIGHT',
        label: 'SUN',
        desc: '太阳式的暖色核心，从白热过渡到橙红与深褐。',
        css: `radial-gradient(circle at 50% 66%, #fff3b0 0%, #ffc247 14%, ${c1} 34%, #b73b13 58%, #1b0906 100%)`,
        colors: ['#FFF3B0', '#FFC247', c1, '#B73B13', '#1B0906'],
        size: '120% 120%'
      },
      {
        key: 'bloom',
        category: 'light',
        title: 'Bloom',
        en: 'BLOOM',
        type: 'LIGHT',
        label: 'BLOSSOM',
        desc: '粉色光晕从中心扩散，像镜头高光溢出后的柔焦。',
        css: `radial-gradient(circle at 46% 44%, #ffe6ef 0%, ${c2} 24%, ${c1} 48%, ${deep} 88%)`,
        colors: ['#FFE6EF', c2, c1, deep],
        size: '120% 120%'
      },
      {
        key: 'dreamy',
        category: 'atmosphere',
        title: 'Dreamy',
        en: 'DREAMY',
        type: 'ATMOSPHERE',
        label: 'SOFT FOCUS',
        desc: '低对比的粉彩过渡，像隔着柔光镜看一层梦境。',
        css: `linear-gradient(120deg, ${pale} 0%, ${c2} 25%, ${c1} 52%, ${c3} 76%, ${pale} 100%)`,
        colors: [pale, c2, c1, c3],
        size: '140% 140%'
      },
      {
        key: 'smoke',
        category: 'atmosphere',
        title: 'Smoke',
        en: 'SMOKE',
        type: 'ATMOSPHERE',
        label: 'DARK HAZE',
        desc: '深色烟雾在画面里缓慢聚散，边缘没有明确边界。',
        css: `radial-gradient(ellipse at 24% 32%, ${c1} 0%, transparent 46%), radial-gradient(ellipse at 76% 62%, ${c2} 0%, transparent 52%), linear-gradient(135deg, ${deep}, #080a0d 58%, ${c3})`,
        colors: [c1, c2, c3, deep],
        size: '140% 140%'
      },
      {
        key: 'fog',
        category: 'atmosphere',
        title: 'Fog',
        en: 'FOG',
        type: 'ATMOSPHERE',
        label: 'MIST',
        desc: '灰白雾霭压低彩度，让画面像清晨的远山一样安静。',
        css: `linear-gradient(120deg, #d7d9d8 0%, ${pale} 24%, #aeb4b3 52%, ${c2} 74%, #5c6465 100%)`,
        colors: ['#D7D9D8', pale, '#AEB4B3', c2, '#5C6465'],
        size: '130% 130%'
      },
      {
        key: 'ethereal',
        category: 'atmosphere',
        title: 'Ethereal',
        en: 'ETHEREAL',
        type: 'ATMOSPHERE',
        label: 'AIR',
        desc: '几乎透明的空气感渐变，适合轻盈、空灵的品牌氛围。',
        css: `linear-gradient(120deg, rgba(255,255,255,0.8) 0%, ${pale} 30%, ${c2} 62%, ${c3} 100%)`,
        colors: [pale, c2, c3],
        size: '130% 130%'
      },
      {
        key: 'grainy',
        category: 'texture',
        title: 'Grainy',
        en: 'GRAINY',
        type: 'TEXTURE',
        label: 'FILM GRAIN',
        desc: '细密胶片颗粒压进渐变，适合印刷与复古影像。',
        css: `repeating-linear-gradient(0deg, rgba(0,0,0,0.14) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 4px), linear-gradient(120deg, ${c1}, ${c2} 52%, ${c3})`,
        colors: [c1, c2, c3],
        size: '120% 120%'
      },
      {
        key: 'noise',
        category: 'texture',
        title: 'Noise',
        en: 'NOISE',
        type: 'TEXTURE',
        label: 'RANDOM',
        desc: '随机噪点叠在深色渐变上，带一点电子与岩层质感。',
        css: `repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.22) 0 1px, transparent 1px 4px), repeating-radial-gradient(circle at 70% 65%, rgba(0,0,0,0.18) 0 1px, transparent 1px 5px), linear-gradient(120deg, ${deep}, ${c2} 48%, ${pale})`,
        colors: [deep, c2, pale],
        size: '120% 120%'
      },
      {
        key: 'halftone',
        category: 'texture',
        title: 'Halftone',
        en: 'HALFTONE',
        type: 'TEXTURE',
        label: 'DOTS',
        desc: '印刷网点在半调里形成明暗，适合海报与波普视觉。',
        css: `radial-gradient(circle, rgba(0,0,0,0.3) 1px, transparent 1.6px) 0 0 / 8px 8px, linear-gradient(135deg, ${c2}, ${c1} 56%, ${pale})`,
        colors: [c2, c1, pale],
        size: '100% 100%'
      },
      {
        key: 'dither',
        category: 'texture',
        title: 'Dither',
        en: 'DITHER',
        type: 'TEXTURE',
        label: 'CHECKER',
        desc: '棋盘式抖动把渐变拆成像素级的明暗交替。',
        css: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.18) 0 25%, transparent 0 50%) 0 0 / 6px 6px, linear-gradient(120deg, ${c1}, ${c2}, ${c3})`,
        colors: [c1, c2, c3],
        size: '100% 100%'
      },
      {
        key: 'pixel',
        category: 'digital',
        title: 'Pixel',
        en: 'PIXEL',
        type: 'DIGITAL',
        label: 'GRID',
        desc: '像素网格把颜色切成方块，像低分辨率的屏幕画面。',
        css: `repeating-linear-gradient(0deg, rgba(0,0,0,0.2) 0 2px, transparent 2px 8px), repeating-linear-gradient(90deg, rgba(0,0,0,0.2) 0 2px, transparent 2px 8px), linear-gradient(120deg, ${c1}, ${c2} 52%, ${c3})`,
        colors: [c1, c2, c3],
        size: '100% 100%'
      },
      {
        key: 'glitch',
        category: 'digital',
        title: 'Glitch',
        en: 'GLITCH',
        type: 'DIGITAL',
        label: 'DATAMOSH',
        desc: '错位的色带和透明断层，模拟数据损坏时的屏幕故障。',
        css: `linear-gradient(90deg, ${c1} 0 12%, transparent 12% 18%, ${c2} 18% 32%, transparent 32% 36%, ${c3} 36% 58%, transparent 58% 62%, ${c1} 62% 100%), linear-gradient(180deg, ${deep}, ${c2} 55%, ${pale})`,
        colors: [c1, c2, c3, pale],
        size: '120% 120%'
      },
      {
        key: 'rgb',
        category: 'digital',
        title: 'RGB',
        en: 'RGB',
        type: 'DIGITAL',
        label: 'CHANNELS',
        desc: '红绿蓝三个通道错位叠加，像显示器色散与色差。',
        css: `linear-gradient(90deg, rgba(255,0,70,0.34), transparent 34%), linear-gradient(90deg, transparent 28%, rgba(0,255,170,0.3) 50%, transparent 72%), linear-gradient(90deg, transparent 58%, rgba(70,110,255,0.35)), linear-gradient(120deg, ${deep}, ${pale})`,
        colors: ['#FF0046', '#00FFAA', '#466EFF', deep, pale],
        size: '120% 120%'
      },
      {
        key: 'scanline',
        category: 'digital',
        title: 'Scanline',
        en: 'SCANLINE',
        type: 'DIGITAL',
        label: 'CRT',
        desc: '细密扫描线覆盖渐变，像老式 CRT 屏幕的刷新。',
        css: `repeating-linear-gradient(0deg, rgba(0,0,0,0.24) 0 1px, transparent 1px 4px), linear-gradient(120deg, ${c1}, ${c2} 48%, ${deep})`,
        colors: [c1, c2, deep],
        size: '120% 120%'
      },
      {
        key: 'contour',
        category: 'geometry',
        title: 'Contour',
        en: 'CONTOUR',
        type: 'GEOMETRY',
        label: 'RINGS',
        desc: '重复的等高线环带，把渐变变成地图一样的层级。',
        css: `repeating-radial-gradient(circle at 50% 50%, ${c1} 0 8%, ${c2} 8% 14%, ${deep} 14% 20%, ${c3} 20% 26%)`,
        colors: [c1, c2, c3, deep],
        size: '130% 130%'
      },
      {
        key: 'pattern',
        category: 'geometry',
        title: 'Pattern',
        en: 'PATTERN',
        type: 'GEOMETRY',
        label: 'STRIPES',
        desc: '斜向重复色带，把渐变换成可以无限延展的图案。',
        css: `repeating-linear-gradient(45deg, ${c1} 0 8%, ${c2} 8% 16%, ${c3} 16% 24%, ${pale} 24% 32%)`,
        colors: [c1, c2, c3, pale],
        size: '120% 120%'
      },
      {
        key: 'geometric',
        category: 'geometry',
        title: 'Geometric',
        en: 'GEOMETRIC',
        type: 'GEOMETRY',
        label: 'CONIC',
        desc: '锥形几何把颜色分成明确的角度扇区，适合图形化视觉。',
        css: `conic-gradient(from 210deg at 50% 50%, ${c1}, ${c2}, ${c3}, ${pale}, ${c1})`,
        colors: [c1, c2, c3, pale],
        size: '100% 100%'
      }
    ];

    return specs.map((spec) => {
      const categoryId = GRADIENT_CATEGORY_MAP[spec.category] || spec.category;
      const category = GRADIENT_CATEGORIES.find((item) => item.id === categoryId);
      return {
        ...spec,
        title: GRADIENT_TITLE_ZH[spec.title] || spec.title,
        category: categoryId,
        id: `grad-${spec.key}`,
        categoryTitle: category ? category.title : '',
        code: `background: ${spec.css};`,
        cssExport: `.gradient--${spec.key} {\n  background: ${spec.css};\n  background-size: ${spec.size};\n}`
      };
    });
  }

  function gradientGroupsHTML(gradients) {
    const groups = [
      {
        key: 'direct',
        tag: 'DIRECT / 你的颜色',
        title: '直接使用你的颜色',
        desc: '不改变色相关系，把你选择的全部颜色直接变成渐变。'
      },
      {
        key: 'optimized',
        tag: 'OPTIMIZED / 优化后',
        title: '优化后再生成',
        desc: '先收敛明度、色温与饱和度，再生成更顺滑的渐变。'
      }
    ];
    return groups
      .map((group, groupIndex) => {
        const items = gradients.filter((gradient) => gradient.group === group.key);
        return `<section class="gradient-group">
          <div class="gradient-group-head">
            <span class="gradient-group-index">${String.fromCharCode(65 + groupIndex)}</span>
            <div class="gradient-group-copy">
              <p class="eyebrow">${group.tag}</p>
              <h3>${group.title}</h3>
              <p>${group.desc}</p>
            </div>
            <span class="gradient-group-count">${items.length} RECIPES</span>
          </div>
          <div class="grid grid--two">${items.map((g, i) => gradientCardHTML(g, i)).join('')}</div>
        </section>`;
      })
      .join('');
  }

  /* ------------------------------------------------------------
     Interface themes
     ------------------------------------------------------------ */
  function buildThemes(ctx) {
    const H = ctx.H;
    const C = Math.max(ctx.C, 0.08);
    const base = ctx.primary;

    const lightPrimary = oklchToHex(clamp(base.l, 0.5, 0.62), clamp(base.c, 0.09, 0.2), H);
    const lightPrimaryInk = inkFor(lightPrimary);
    const light = {
      id: 'theme-light',
      group: 'interface',
      dark: false,
      tag: 'INTERFACE / LIGHT',
      title: '浅色主题',
      subtitle: '米白底 + 深墨文字，适合日间阅读与文档',
      colors: {
        bg: oklchToHex(0.972, 0.006, H),
        surface: '#ffffff',
        text: oklchToHex(0.17, 0.014, H),
        muted: oklchToHex(0.46, 0.02, H),
        primary: lightPrimary,
        primaryInk: lightPrimaryInk,
        border: oklchToHex(0.9, 0.012, H)
      },
      preview: [
        oklchToHex(0.88, 0.045, H),
        oklchToHex(0.72, 0.09, H),
        oklchToHex(0.55, 0.11, H),
        oklchToHex(0.3, 0.05, H),
        oklchToHex(0.955, 0.02, mod(H + 30, 360))
      ]
    };

    const darkPrimary = oklchToHex(clamp(base.l, 0.66, 0.78), clamp(base.c, 0.1, 0.2), H);
    const darkPrimaryInk = inkFor(darkPrimary);
    const dark = {
      id: 'theme-dark',
      group: 'interface',
      dark: true,
      tag: 'INTERFACE / DARK',
      title: '深色主题',
      subtitle: '近黑底 + 高亮主色，适合夜间与沉浸界面',
      colors: {
        bg: oklchToHex(0.105, 0.01, H),
        surface: oklchToHex(0.16, 0.014, H),
        text: oklchToHex(0.95, 0.008, H),
        muted: oklchToHex(0.66, 0.02, H),
        primary: darkPrimary,
        primaryInk: darkPrimaryInk,
        border: oklchToHex(0.255, 0.016, H)
      },
      preview: [
        oklchToHex(0.34, 0.06, H),
        oklchToHex(0.5, 0.1, H),
        oklchToHex(0.68, 0.15, H),
        oklchToHex(0.85, 0.06, H),
        oklchToHex(0.94, 0.03, mod(H + 30, 360))
      ]
    };

    return [light, dark].map((theme) => {
      const tk = theme.colors;
      theme.tokens = [
        { key: 'bg', label: '背景', hex: tk.bg },
        { key: 'surface', label: '表面', hex: tk.surface },
        { key: 'text', label: '文字', hex: tk.text },
        { key: 'muted', label: '次要', hex: tk.muted },
        { key: 'primary', label: '主色', hex: tk.primary },
        { key: 'border', label: '边框', hex: tk.border }
      ];
      theme.tokenMap = tk;
      theme.css = `.theme--${theme.id.replace('theme-', '')} {\n${[
        `  --bg: ${tk.bg.toUpperCase()};`,
        `  --surface: ${tk.surface.toUpperCase()};`,
        `  --text: ${tk.text.toUpperCase()};`,
        `  --muted: ${tk.muted.toUpperCase()};`,
        `  --primary: ${tk.primary.toUpperCase()};`,
        `  --primary-ink: ${tk.primaryInk.toUpperCase()};`,
        `  --border: ${tk.border.toUpperCase()};`
      ].join('\n')}\n}`;
      return theme;
    });
  }

  /* ============================================================
     Build everything
     ============================================================ */
  function buildAll(colorHexes) {
    const bases = colorHexes.map(hexToOklch);
    const primary = bases[0];
    const ctx = {
      colorHexes,
      bases,
      primary,
      primaryHex: colorHexes[0],
      H: primary.c < 0.02 ? 255 : primary.h,
      C: Math.max(primary.c, 0.07)
    };
    return {
      ctx,
      mono: buildMono(ctx),
      analogous: buildAnalogousExplorer(ctx),
      harmonize: buildHarmonize(ctx),
      cinematic: buildCinematic(ctx),
      gradients: buildGradients(ctx),
      themes: buildThemes(ctx),
      applications: buildApplications(ctx)
    };
  }

  /* ============================================================
     State
     ============================================================ */
  const state = {
    colors: ['#ff6b35', '#2ec4b6'],
    registry: new Map(),
    gradients: new Map(),
    themes: new Map(),
    harmonized: new Map(),
    data: null,
    exportTab: 'css',
    export: { css: '', json: '' },
    siteThemeMode: null,
    appliedThemeId: null,
    themeAnimating: false,
    analogIndex: 0,
    gradientCategory: 'basic'
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const els = {
    header: $('#site-header'),
    chips: $('#chips'),
    colorInput: $('#color-input'),
    form: $('#color-form'),
    hsvTrigger: $('#hsv-trigger'),
    hsvOverlay: $('#hsv-overlay'),
    hsvFlipper: $('#hsv-flipper'),
    hsvHueRing: $('#hsv-hue-ring'),
    hsvMarker: $('#hsv-marker'),
    hsvSvSquare: $('#hsv-sv-square'),
    hsvSvMarker: $('#hsv-sv-marker'),
    hsvHex: $('#hsv-hex'),
    hsvValues: $('#hsv-values'),
    hsvPreview: $('#hsv-preview'),
    hsvFrontSwatch: $('#hsv-front-swatch'),
    hsvLiveDot: $('#hsv-live-dot'),
    hsvApply: $('#hsv-apply'),
    error: $('#form-error'),
    count: $('#color-count'),
    countLabel: $('#color-count-label'),
    monoCount: $('#mono-count'),
    monoLabel: $('#mono-scheme-label'),
    harmonizeCount: $('#harmonize-count'),
    harmonizeLabel: $('#harmonize-label'),
    total: $('#palette-total'),
    heroBars: $('#hero-bars'),
    heroHex: $('#hero-hex'),
    heroHue: $('#hero-hue'),
    toast: $('#toast'),
    toastText: $('#toast-text'),
    toastDot: $('#toast-dot'),
    modal: $('#export-modal'),
    exportCode: $('#export-code'),
    exportHint: $('#export-hint'),
    exportCopy: $('#export-copy'),
    exportDownload: $('#export-download'),
    spotlight: $('#spotlight')
  };

  let errorTimer = 0;
  let toastTimer = 0;
  let lastFocused = null;
  let gradientLabState = null;
  let gradientObserver = null;
  let gradientLoopRaf = 0;
  let gradientData = [];
  let gradientLastStep = 0;
  let hsvOpen = false;
  let hsvLastFocus = null;
  let hsvCloseTimer = 0;
  const hsv = { h: 20, s: 0.8, v: 1 };

  /* ============================================================
     DOM rendering
     ============================================================ */
  function gridEl(name) {
    return document.querySelector(`[data-grid="${name}"]`);
  }

  function paletteCardHTML(palette, index) {
    const swatches = palette.colors
      .map((c) => {
        const hex = c.hex.toUpperCase();
        return `<button class="swatch" type="button" style="--swatch:${c.hex};--ink:${inkFor(c.hex)}" data-hex="${hex}" aria-label="复制颜色 ${hex} ${c.name}">
          <span class="swatch-name">${c.name}</span>
          <span class="swatch-hex">${hex}</span>
        </button>`;
      })
      .join('');

    return `<article class="palette-card tilt reveal" data-palette-id="${palette.id}" style="--d:${index % 6}">
      <div class="card-top">
        <div class="card-heading">
          <div class="card-meta">
            <span class="card-num">${String(index + 1).padStart(2, '0')}</span>
            <span class="card-tag">${palette.tag}</span>
          </div>
          <h3 class="card-title">${palette.title}</h3>
          <p class="card-sub">${palette.subtitle}</p>
        </div>
        <button class="icon-btn js-copy-palette" type="button" data-palette-id="${palette.id}" title="导出这组配色 PNG" aria-label="导出「${palette.title}」为 PNG 色卡">
          ${ICON.image}
        </button>
      </div>
      <div class="swatches">${swatches}</div>
      <div class="card-footer">
        <span>${palette.footerLeft}</span>
        <span>${palette.footerRight}</span>
      </div>
    </article>`;
  }

  function cinematicMatchHTML(palette, index) {
    const film = palette.film;
    const match = palette.match;
    const mappings = match.mappings || [];
    const anchorMapping = mappings.find((mapping) => mapping.anchor) || mappings[0];
    const anchorHex = (anchorMapping && anchorMapping.userHex) || palette.anchorHex;
    const anchorDistance = anchorMapping ? anchorMapping.distance : palette.primaryDistance;
    const preservedCount = mappings.length;

    const swatches = palette.colors
      .map((color, swatchIndex) => {
        const hex = color.hex.toUpperCase();
        const isAnchor = color.isAnchor;
        const isKept = color.isUser && !isAnchor;
        const role = isAnchor ? '锚点' : color.name;
        const original = color.originalHex && color.originalHex !== hex ? `电影原色 ${color.originalHex}` : '';
        return `<button class="cinema-swatch js-copy-color ${isAnchor ? 'is-anchor' : ''} ${isKept ? 'is-kept' : ''}"
          type="button" style="--c:${hex};--ink:${inkFor(hex)}" data-hex="${hex}"
          aria-label="复制 ${hex}${isAnchor ? '，锚点色，原样保留' : ''}"
          title="复制 ${hex}${original ? ` · ${original} 已替换为输入色` : ''}">
          <span class="cinema-swatch-top">
            <span class="cinema-swatch-index">${String(swatchIndex + 1).padStart(2, '0')}</span>
            ${isAnchor ? '<span class="cinema-swatch-badge">锚点</span>' : isKept ? '<span class="cinema-swatch-badge is-soft">你的颜色</span>' : ''}
          </span>
          <span class="cinema-swatch-name">${role}</span>
          <span class="cinema-swatch-hex">${hex}</span>
          ${isAnchor || isKept ? '<span class="cinema-ring" aria-hidden="true"></span>' : ''}
        </button>`;
      })
      .join('');

    return `<section class="cinema-film" data-palette-id="${palette.id}">
      <div class="cinema-film-head">
        <div class="cinema-film-title">
          <p class="eyebrow">MATCH 0${index + 1} / CIEDE2000</p>
          <h3>${film.titleZh}<span>${film.titleEn}</span></h3>
          <p>${film.year} · ${film.scene}</p>
        </div>
        <div class="cinema-match-meta">
          <div class="cinema-de">
            <span>锚点匹配</span>
            <strong>ΔE ${anchorDistance.toFixed(1)}</strong>
            <small>CIEDE2000</small>
          </div>
          <button class="btn btn-ghost btn-sm js-copy-cinema" type="button"
            data-palette-id="${palette.id}" title="导出这组电影配色 PNG" aria-label="导出这组电影配色为 PNG 色卡">
            ${ICON.image} 导出 PNG
          </button>
        </div>
      </div>

      <div class="cinema-swatches">${swatches}</div>

      <div class="cinema-film-foot">
        <span>${preservedCount} 个输入色已原样保留 · 锚点 ${anchorHex}</span>
        <span>FILM DATA / 180 PALETTES</span>
      </div>
    </section>`;
  }

  function cinematicHTML(palettes, inputHexes) {
    const matches = Array.isArray(palettes) ? palettes.filter(Boolean) : [];
    const firstMatch = matches[0] && matches[0].match;
    const users = (firstMatch && firstMatch.users ? firstMatch.users : (Array.isArray(inputHexes) ? inputHexes : []))
      .slice(0, 8)
      .map((hex) => String(hex).toUpperCase());
    const overflowNote =
      users.length > 5
        ? `<span class="cinema-note-warn">输入色超过 5 个，电影色板最多保留前 5 个不同色格。</span>`
        : '';

    const userChips = users
      .map((hex, index) => {
        const isAnchor = index === 0;
        return `<button class="cinema-user js-copy-color ${isAnchor ? 'is-anchor' : ''}" type="button"
          style="--c:${hex};--ink:${inkFor(hex)}" data-hex="${hex}"
          aria-label="复制输入颜色 ${hex}${isAnchor ? '，锚点' : ''}" title="复制 ${hex}">
          <span class="cinema-user-tag">${isAnchor ? 'ANCHOR / 锚点' : `INPUT / 0${index + 1}`}</span>
          <strong>${hex}</strong>
          <span class="cinema-user-note">${isAnchor ? '原样保留' : '参与匹配'}</span>
          ${isAnchor ? '<span class="cinema-user-ring" aria-hidden="true"></span>' : ''}
        </button>`;
      })
      .join('');

    const cards = matches.map((palette, index) => cinematicMatchHTML(palette, index)).join('');
    const empty = `<div class="cinema-empty">
      <p class="eyebrow">NO CLOSE MATCH</p>
      <h3>没有足够接近的电影色板</h3>
      <p>锚点色与已收录的 ${window.ChromaCinema ? window.ChromaCinema.FILMS.length : 0} 部电影色板都超过 ΔE2000 12，先不显示不准确的电影配色。</p>
    </div>`;

    return `<article class="cinema-panel tilt reveal" style="--d:0">
      <div class="cinema-top">
        <div class="cinema-top-head">
          <div>
            <p class="eyebrow">YOUR COLORS / 锚点色</p>
            <h3>你的输入色</h3>
          </div>
          <span class="cinema-count">${users.length} COLOR${users.length > 1 ? 'S' : ''}${matches.length ? ` · ${matches.length} MATCH${matches.length > 1 ? 'ES' : ''}` : ''}</span>
        </div>
        <div class="cinema-user-row">${userChips}</div>
        <p class="cinema-top-note">第一个颜色是锚点，输出的电影配色中会原样保留；最多展示 3 组锚点 ΔE2000 ≤ 12 的最接近色板。${overflowNote}</p>
      </div>
      ${matches.length ? `<div class="cinema-matches">${cards}</div>` : empty}
    </article>`;
  }

  function analogMapInner(group) {
    const branches = group.variants
      .map((palette, i) => {
        const swatches = palette.colors
          .map((color) => {
            const hex = color.hex.toUpperCase();
            return `<button class="branch-swatch js-copy-color" type="button" style="--swatch:${color.hex};--ink:${inkFor(color.hex)}" data-hex="${hex}" aria-label="复制颜色 ${hex} ${color.name}" title="复制 ${hex}">
              <span class="branch-swatch-name">${color.name}</span>
              <span class="branch-swatch-hex">${hex}</span>
            </button>`;
          })
          .join('');
        return `<div class="analog-branch" style="--d:${i}">
          <span class="analog-branch-node" style="--c:${palette.colors[2].hex}"></span>
          <div class="analog-branch-inner">
            <div class="analog-branch-head">
              <div>
                <strong>${palette.title.replace('邻近 · ', '')}</strong>
                <span>${palette.tag.replace('ANALOG / ', '')} · ${palette.footerLeft}</span>
              </div>
              <button class="icon-btn js-copy-palette" type="button" data-palette-id="${palette.id}" title="导出这组邻近色 PNG" aria-label="导出「${palette.title}」为 PNG 色卡">
                ${ICON.image}
              </button>
            </div>
            <div class="analog-branch-swatches">${swatches}</div>
          </div>
        </div>`;
      })
      .join('');

    return `<div class="analog-map-head">
      <span class="eyebrow">MIND MAP / ${group.hex.toUpperCase()}</span>
      <span class="analog-map-hint">点击左侧颜色切换 · 当前 ${group.name}</span>
    </div>
    <div class="analog-tree">
      <div class="analog-root">
        <span class="analog-root-orb" style="--c:${group.hex}"></span>
        <strong>${group.hex.toUpperCase()}</strong>
        <span>${group.name} · H ${Math.round(group.base.h)}°</span>
      </div>
      <div class="analog-branches">${branches}</div>
    </div>`;
  }

  function analogExplorerHTML(groups, activeIndex) {
    const active = groups[activeIndex] || groups[0];
    if (!active) return '';
    const rail = groups
      .map(
        (group, index) => `<button class="analog-color${index === activeIndex ? ' is-active' : ''}" type="button" data-analog-index="${index}" aria-pressed="${index === activeIndex}" aria-label="查看 ${group.hex.toUpperCase()} 的邻近色">
          <span class="analog-color-orb" style="--c:${group.hex}"></span>
          <span class="analog-color-hex">${group.hex.toUpperCase()}</span>
        </button>`
      )
      .join('');
    return `<div class="analog-layout">
      <aside class="analog-rail" aria-label="基准色列表">
        <span class="analog-rail-label">BASE<br>COLORS</span>
        ${rail}
      </aside>
      <div class="analog-stage">
        <div class="analog-map" data-analog-map id="analog-map-panel" role="region" aria-label="邻近色思维导图">${analogMapInner(active)}</div>
      </div>
    </div>`;
  }

  let analogSwitchTimer = 0;
  function selectAnalogColor(index) {
    const groups = state.data && state.data.analogous;
    if (!groups || !groups[index]) return;
    if (index === state.analogIndex) return;
    const layout = $('.analog-layout');
    if (!layout) return;
    state.analogIndex = index;
    $$('.analog-color', layout).forEach((button, i) => {
      const active = i === index;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const map = $('[data-analog-map]', layout);
    if (!map) return;
    window.clearTimeout(analogSwitchTimer);
    map.classList.remove('is-entering');
    map.classList.add('is-switching');
    analogSwitchTimer = window.setTimeout(() => {
      map.innerHTML = analogMapInner(groups[index]);
      map.classList.remove('is-switching');
      map.classList.add('is-entering');
      window.setTimeout(() => map.classList.remove('is-entering'), 500);
    }, 180);
  }

  function themeMockHTML(theme) {
    const t = theme.tokenMap;
    const vars = [
      `--mock-bg:${t.bg}`,
      `--mock-surface:${t.surface}`,
      `--mock-text:${t.text}`,
      `--mock-muted:${t.muted}`,
      `--mock-primary:${t.primary}`,
      `--mock-primary-ink:${t.primaryInk}`,
      `--mock-border:${t.border}`
    ].join(';');

    const swatches = theme.preview
      .map(
        (hex) =>
          `<button class="mock-swatch js-copy-color" type="button" style="--c:${hex}" data-hex="${hex.toUpperCase()}" aria-label="复制颜色 ${hex.toUpperCase()}" title="复制 ${hex.toUpperCase()}"></button>`
      )
      .join('');
    const bars = [42, 66, 50, 84, 60, 92];
    const chart = bars
      .map((h, i) => `<i style="--h:${h}%;--o:${0.45 + (i % 3) * 0.18}"></i>`)
      .join('');

    return `<div class="theme-mock" style="${vars}">
      <div class="mock-bar">
        <span class="mock-dots"><i></i><i></i><i></i></span>
        <span class="mock-url">chroma.studio / ${theme.dark ? 'night' : 'day'}</span>
        <span class="mock-avatar"></span>
      </div>
      <div class="mock-body">
        <div class="mock-copy">
          <span class="mock-kicker">COLOR SYSTEM / 2026</span>
          <strong>${theme.dark ? '让深色更有层次。' : '把颜色变成秩序。'}</strong>
          <p>从一枚主色出发，生成可落地的界面语义色板。</p>
          <div class="mock-btns">
            <span class="mock-btn is-primary">开始配色</span>
            <span class="mock-btn">查看规范</span>
          </div>
        </div>
        <div class="mock-visual">
          <div class="mock-swatches">${swatches}</div>
          <div class="mock-panel">
            <div class="mock-panel-head"><span>USAGE</span><span>${t.primary.toUpperCase()}</span></div>
            <div class="mock-chart">${chart}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function themeCardHTML(theme, index) {
    const applied = state.appliedThemeId === theme.id;
    return `<article class="theme-card tilt reveal${applied ? ' is-applied' : ''}" data-theme-id="${theme.id}" style="--d:${index}">
      <div class="theme-head">
        <div class="card-heading">
          <div class="card-meta">
            <span class="card-num">${String(index + 1).padStart(2, '0')}</span>
            <span class="card-tag">${theme.tag}</span>
            ${applied ? '<span class="applied-badge">当前</span>' : ''}
          </div>
          <h3 class="card-title">${theme.title}</h3>
          <p class="card-sub">${theme.subtitle}</p>
        </div>
        <button class="icon-btn js-copy-theme" type="button" data-theme-id="${theme.id}" title="复制主题 CSS 变量" aria-label="复制「${theme.title}」CSS 变量">
          ${ICON.copy}
        </button>
      </div>
      ${themeMockHTML(theme)}
      <div class="theme-tokens">
        ${theme.tokens
          .map(
            (token) =>
              `<button class="token js-copy-color" type="button" data-hex="${token.hex.toUpperCase()}" title="复制 ${token.hex.toUpperCase()}"><i style="--c:${token.hex}"></i>${token.label}<b>${token.hex.toUpperCase()}</b></button>`
          )
          .join('')}
      </div>
      <div class="theme-apply-row">
        <button class="theme-apply js-apply-site-theme${applied ? ' is-active' : ''}" type="button" data-theme-id="${theme.id}" aria-pressed="${applied}">
          ${applied ? `${ICON.check} 正在使用` : `应用此主题 ${ICON.arrow}`}
        </button>
        <span class="theme-apply-hint">点击卡片任意位置也可切换</span>
      </div>
    </article>`;
  }

  function harmonizeCardHTML(palette, index) {
    const beforeChips = state.colors
      .map(
        (hex) =>
          `<button class="h-chip js-copy-color" type="button" style="--c:${hex}" data-hex="${hex.toUpperCase()}" aria-label="复制原始颜色 ${hex.toUpperCase()}" title="复制 ${hex.toUpperCase()}"></button>`
      )
      .join('');
    const afterChips = palette.colors
      .map((color) => {
        const hex = color.hex.toUpperCase();
        return `<button class="h-swatch js-copy-color" type="button" style="--swatch:${color.hex};--ink:${inkFor(color.hex)}" data-hex="${hex}" aria-label="复制优化颜色 ${hex} ${color.name}">
          <span class="h-swatch-name">${color.name}</span>
          <span class="h-swatch-hex">${hex}</span>
        </button>`;
      })
      .join('');

    const scoreBlock = palette.single
      ? `<div class="h-score h-score--single"><span class="h-score-cap">SINGLE</span><strong>单色扩展</strong></div>`
      : `<div class="h-score">
          <span class="h-score-cap">协调度</span>
          <div class="h-score-line"><b>${palette.scoreBefore}</b><span>→</span><strong>${palette.scoreAfter}</strong></div>
          <span class="h-score-delta">+${palette.scoreAfter - palette.scoreBefore}</span>
        </div>`;

    return `<article class="harmonize-card tilt reveal${palette.colors.length > 5 ? ' is-dense' : ''}" data-harmonized-id="${palette.id}" style="--d:${index}">
      <div class="harmonize-head">
        <div class="card-heading">
          <div class="card-meta">
            <span class="card-num">${String(index + 1).padStart(2, '0')}</span>
            <span class="card-tag">${palette.tag}</span>
          </div>
          <h3 class="card-title">${palette.title}</h3>
          <p class="card-sub">${palette.subtitle}</p>
        </div>
        <div class="harmonize-head-right">
          ${scoreBlock}
          <button class="icon-btn js-copy-palette" type="button" data-palette-id="${palette.id}" title="导出这组优化配色 PNG" aria-label="导出「${palette.title}」为 PNG 色卡">
            ${ICON.image}
          </button>
        </div>
      </div>

      <div class="h-compare">
        <div class="h-row h-row--before">
          <span class="h-row-label">原始</span>
          <div class="h-strip h-strip--before">${beforeChips}</div>
        </div>
        <div class="h-row h-row--after">
          <span class="h-row-label">优化</span>
          <div class="h-strip h-strip--after">${afterChips}</div>
        </div>
      </div>

      <div class="harmonize-foot">
        <span class="h-metric">${palette.metric}</span>
        <button class="btn btn-sm btn-apply-optimized js-apply-harmonized" type="button" data-harmonized-id="${palette.id}">
          应用优化配色 ${ICON.arrow}
        </button>
      </div>
    </article>`;
  }

  function applicationCardHTML(app, index) {
    const tags = app.tags.slice(0, 3);
    const strip = app.hexes
      .map((hex) => `<i style="--c:${hex}" title="${hex.toUpperCase()}"></i>`)
      .join('');
    return `<article class="scene-card tilt reveal" style="--d:${index};--scene:${app.dominant}" data-scene-id="${app.id}">
      <div class="scene-top">
        <span class="scene-icon">${SCENE_ICONS[app.icon] || SCENE_ICONS.tech}</span>
        <div class="scene-score">
          <span class="scene-score-num"><b>${app.score}</b><em>%</em></span>
          <span class="scene-score-cap">MATCH</span>
        </div>
      </div>
      <div class="scene-body">
        <h3>${app.title}</h3>
        <p>${app.reason}</p>
      </div>
      <div class="scene-tags">
        ${tags.map((tag) => `<span>${tag}</span>`).join('')}
      </div>
      <div class="scene-bottom">
        <div class="scene-strip">${strip}</div>
        <span class="scene-rank">SCENE ${String(index + 1).padStart(2, '0')}</span>
      </div>
      <div class="scene-meter"><i style="--w:${app.score}%"></i></div>
    </article>`;
  }

  function gradientCardHTML(gradient, index) {
    return `<article class="gradient-card tilt reveal" data-gradient-id="${gradient.id}" style="--d:${index % 6}">
      <div class="gradient-head">
        <div class="card-heading">
          <div class="card-meta">
            <span class="card-num">${String(index + 1).padStart(2, '0')}</span>
            <span class="card-tag">${gradient.type} / ${gradient.en}</span>
          </div>
          <h3 class="card-title">${gradient.title}</h3>
          <p class="card-sub">${gradient.desc}</p>
        </div>
        <span class="gradient-angle">${gradient.label}</span>
      </div>
      <button class="gradient-preview js-copy-gradient" type="button" data-gradient-id="${gradient.id}" style="--grad:${gradient.css};--grad-size:${gradient.size}" aria-label="复制「${gradient.title}」渐变 CSS">
        <span class="preview-tag">${gradient.type} · ${gradient.label}</span>
        <span class="preview-aa" aria-hidden="true">Aa</span>
        <span class="preview-copy">${ICON.copy} 点击复制 CSS</span>
      </button>
      <div class="gradient-code">
        <code>${gradient.code}</code>
        <button class="icon-btn js-copy-gradient" type="button" data-gradient-id="${gradient.id}" title="复制渐变 CSS" aria-label="复制「${gradient.title}」渐变 CSS">
          ${ICON.copy}
        </button>
      </div>
    </article>`;
  }

  function gradientExplorerHTML(gradients) {
    const activeId = GRADIENT_CATEGORIES.some((category) => category.id === state.gradientCategory)
      ? state.gradientCategory
      : GRADIENT_CATEGORIES[0].id;
    state.gradientCategory = activeId;
    const activeCategory = GRADIENT_CATEGORIES.find((category) => category.id === activeId);
    const activeItems = gradients.filter((gradient) => gradient.category === activeId);

    const categories = GRADIENT_CATEGORIES.map((category) => {
      const items = gradients.filter((gradient) => gradient.category === category.id);
      const active = category.id === activeId;
      return `<button class="gradient-category${active ? ' is-active' : ''}" type="button"
        data-gradient-category="${category.id}" aria-pressed="${active}">
        <span class="gradient-category-node" aria-hidden="true"></span>
        <span class="gradient-category-copy">
          <strong>${category.title}</strong>
          <small>${items.length} 种渐变</small>
          <em>${category.desc}</em>
        </span>
        <span class="gradient-category-count">${String(items.length).padStart(2, '0')}</span>
      </button>`;
    }).join('');

    return `<div class="gradient-explorer">
      <aside class="gradient-rail">
        <div class="gradient-rail-head">
          <p class="eyebrow">渐变地图</p>
          <h3>渐变方案</h3>
          <p>按使用定位分为五类。点击分类，右侧标签会重新落下。</p>
        </div>
        <div class="gradient-tree">
          <div class="gradient-root">
            <span class="gradient-root-node"></span>
            <div><strong>36 种</strong><small>5 类</small></div>
          </div>
          ${categories}
        </div>
        <p class="gradient-rail-note">拖动标签 / 拨开堆叠 / 切换分类</p>
      </aside>
      <div class="gradient-stage-wrap">
        <div class="gradient-stage-head">
          <div>
            <p class="eyebrow" id="gradient-stage-eyebrow">${activeCategory.title} / ${activeItems.length} 种</p>
            <h3 id="gradient-stage-title">${activeCategory.title}</h3>
            <p id="gradient-stage-desc">${activeCategory.desc}</p>
          </div>
          <span class="gradient-drag-hint">拖动 / 悬停导出</span>
        </div>
        <div class="gradient-stage" id="gradient-stage">
          <span class="gradient-stage-note">拖动 / 悬停右上角导出 PNG</span>
        </div>
      </div>
    </div>`;
  }

  function destroyGradientLab() {
    if (gradientLoopRaf) {
      window.cancelAnimationFrame(gradientLoopRaf);
      gradientLoopRaf = 0;
    }
    if (gradientObserver) {
      gradientObserver.disconnect();
      gradientObserver = null;
    }
    if (gradientLabState) {
      const { engine, bodies } = gradientLabState;
      try {
        bodies.forEach((body) => {
          if (body.el) body.el.remove();
        });
        Matter.Composite.clear(engine.world, false);
        Matter.Engine.clear(engine);
      } catch (err) {
        // A failed teardown must not block a re-render.
      }
      gradientLabState = null;
    }
  }

  function syncGradientCategoryUI() {
    const category = GRADIENT_CATEGORIES.find((item) => item.id === state.gradientCategory);
    if (!category) return;
    const items = gradientData.filter((gradient) => gradient.category === category.id);
    $$('.gradient-category').forEach((button) => {
      const active = button.dataset.gradientCategory === category.id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const eyebrow = $('#gradient-stage-eyebrow');
    const title = $('#gradient-stage-title');
    const desc = $('#gradient-stage-desc');
    if (eyebrow) eyebrow.textContent = `${category.title} / ${items.length} 种`;
    if (title) title.textContent = category.title;
    if (desc) desc.textContent = category.desc;
  }

  function selectGradientCategory(id) {
    if (!GRADIENT_CATEGORIES.some((category) => category.id === id)) return;
    state.gradientCategory = id;
    syncGradientCategoryUI();
    if (gradientLabState) {
      spawnGradientBodies();
    }
  }

  function startGradientLoop() {
    if (gradientLoopRaf) return;
    gradientLastStep = 0;
    gradientLoopRaf = window.requestAnimationFrame(gradientLoop);
  }

  function stopGradientLoop() {
    if (gradientLoopRaf) {
      window.cancelAnimationFrame(gradientLoopRaf);
      gradientLoopRaf = 0;
    }
  }

  function gradientLoop(now) {
    gradientLoopRaf = 0;
    if (!gradientLabState) return;
    const lowPower =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    const interval = lowPower ? 33 : 16;
    if (!gradientLastStep || now - gradientLastStep >= interval) {
      gradientLastStep = now;
      const wallClock = performance.now();
      gradientLabState.bodies.forEach((body) => {
        if (body.pending && wallClock >= body.releaseAt) {
          body.pending = false;
          Matter.Composite.add(gradientLabState.engine.world, body);
        }
      });
      Matter.Engine.update(gradientLabState.engine, 1000 / 60);
      const lab = gradientLabState;
      lab.bodies.forEach((body) => {
        if (body.pending) return;
        const halfW = body.cardW / 2;
        const halfH = body.cardH / 2;
        const minX = halfW;
        const maxX = lab.width - halfW;
        const maxY = lab.height - halfH;
        const nextX = clamp(body.position.x, minX, maxX);
        const nextY = Math.min(body.position.y, maxY);
        if (nextX !== body.position.x || nextY !== body.position.y) {
          Matter.Body.setPosition(body, { x: nextX, y: nextY });
          Matter.Body.setVelocity(body, {
            x: 0,
            y: Math.max(0, body.velocity.y)
          });
        }
      });
      syncGradientTags();
    }
    gradientLoopRaf = window.requestAnimationFrame(gradientLoop);
  }

  function initGradientLab() {
    if (gradientLabState || !window.Matter) return;
    const stage = $('#gradient-stage');
    if (!stage) return;
    const width = Math.max(320, stage.clientWidth);
    const height = Math.max(300, stage.clientHeight);

    const { Engine, Bodies, Composite, Mouse, MouseConstraint } = Matter;
    const engine = Engine.create({
      gravity: { x: 0, y: 1 },
      enableSleeping: true
    });
    const wallOptions = {
      isStatic: true,
      restitution: 0.1,
      friction: 0.4,
      render: { visible: false }
    };
    const walls = [
      Bodies.rectangle(width / 2, height + 30, width + 120, 60, wallOptions),
      Bodies.rectangle(-30, height / 2, 60, height * 2, wallOptions),
      Bodies.rectangle(width + 30, height / 2, 60, height * 2, wallOptions)
    ];
    Composite.add(engine.world, walls);

    // On touch devices, let the page own vertical gestures. Matter's mouse
    // constraint would otherwise capture the stage and block scrolling.
    const canDrag = !window.matchMedia('(pointer: coarse)').matches;
    const mouse = canDrag ? Mouse.create(stage) : null;
    const mouseConstraint = canDrag
      ? MouseConstraint.create(engine, {
          mouse,
          constraint: {
            stiffness: 0.2,
            render: { visible: false }
          }
        })
      : null;
    if (mouseConstraint) Composite.add(engine.world, mouseConstraint);

    gradientLabState = {
      engine,
      stage,
      width,
      height,
      walls,
      mouse,
      mouseConstraint,
      bodies: [],
      hovered: null
    };
    stage.addEventListener('pointermove', onGradientPointerMove);
    stage.addEventListener('pointerleave', onGradientPointerLeave);
    spawnGradientBodies();
    startGradientLoop();
  }

  function spawnGradientBodies() {
    if (!gradientLabState || !window.Matter) return;
    const lab = gradientLabState;
    const { Bodies, Composite, Body } = Matter;
    lab.bodies.forEach((body) => {
      if (body.el) body.el.remove();
      Composite.remove(lab.engine.world, body);
    });
    lab.bodies = [];
    lab.hovered = null;
    const items = gradientData.filter((gradient) => gradient.category === state.gradientCategory);
    if (!items.length) return;

    const mobileCards =
      window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    const cardW = mobileCards
      ? Math.min(146, Math.max(122, lab.width * 0.34))
      : Math.min(184, Math.max(138, lab.width * 0.205));
    const cardH = Math.round(cardW * 0.62);
    const margin = cardW / 2 + 14;
    const maxX = Math.max(margin, lab.width - margin);
    const now = performance.now();
    const dropOrder = items.map((_, index) => index);
    // Fisher-Yates shuffle: drop order is random, not DOM order.
    for (let i = dropOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dropOrder[i], dropOrder[j]] = [dropOrder[j], dropOrder[i]];
    }
    const rankOf = new Map(dropOrder.map((itemIndex, rank) => [itemIndex, rank]));
    const laneCount = Math.max(2, Math.floor((lab.width - 24) / (cardW + 8)));
    const laneStep = laneCount > 1 ? (maxX - margin) / (laneCount - 1) : 0;
    items.forEach((item, index) => {
      const rank = rankOf.get(index);
      // Random lane assignment keeps the pile from clustering in the middle.
      const lane = rank % laneCount;
      const x = margin + lane * laneStep + (Math.random() - 0.5) * 20;
      const y = -cardH - 18 - Math.random() * (lab.height * 0.22);
      const radius = 14 + (index % 3) * 4;
      const body = Bodies.rectangle(x, y, cardW, cardH, {
        chamfer: { radius },
        restitution: 0.5,
        friction: 0.28,
        frictionStatic: 0.72,
        frictionAir: 0.009 + Math.random() * 0.006,
        density: 0.0014 + Math.random() * 0.0006,
        inertia: Infinity,
        sleepThreshold: 70,
        angle: (Math.random() - 0.5) * 0.055
      });
      body.gradientItem = item;
      body.cardW = cardW;
      body.cardH = cardH;
      body.pending = true;
      body.releaseAt = now + 60 + rank * 165 + Math.random() * 55;
      Body.setAngularVelocity(body, 0);
      Body.setVelocity(body, {
        x: (Math.random() - 0.5) * 1.5,
        y: 0.7 + Math.random() * 1.3
      });

      const el = document.createElement('div');
      el.className = 'gradient-tag';
      el.style.setProperty('--w', `${cardW}px`);
      el.style.setProperty('--h', `${cardH}px`);
      el.style.setProperty('--radius', `${radius}px`);
      el.style.setProperty('--grad', item.css);
      el.innerHTML = `<div class="gradient-tag-inner">
        <span class="gradient-tag-wash"></span>
        <span class="gradient-tag-glare"></span>
        <span class="gradient-tag-scrim"></span>
        <span class="gradient-tag-copy">
          <strong>${item.title}</strong>
          <small>${item.categoryTitle}</small>
        </span>
        <button class="gradient-tag-copy-action" type="button" title="导出渐变 PNG" aria-label="导出 ${item.title} 渐变 PNG">
          ${ICON.image}
        </button>
      </div>`;
      const copyButton = el.querySelector('.gradient-tag-copy-action');
      if (copyButton) {
        const stop = (event) => event.stopPropagation();
        let lastExport = 0;
        const runExport = (event) => {
          event.stopPropagation();
          const now = Date.now();
          if (now - lastExport < 450) return;
          lastExport = now;
          exportGradientImage(item);
        };
        copyButton.addEventListener('pointerdown', stop);
        copyButton.addEventListener('pointerup', runExport);
        copyButton.addEventListener('mousedown', stop);
        copyButton.addEventListener('touchstart', stop, { passive: true });
        copyButton.addEventListener('touchend', runExport, { passive: true });
        copyButton.addEventListener('click', runExport);
      }
      body.el = el;
      lab.stage.appendChild(el);
      lab.bodies.push(body);
    });
    syncGradientTags();
  }

  function saveGradientImage(canvas, label) {
    // Keep the download synchronous: mobile browsers can reject a download
    // whose anchor click happens after an async toBlob callback.
    const fileName = uniquePngName('gradient');
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast(`已导出渐变 PNG · ${fileName}`, '#08090b');
  }

  function paintGradientExport(ctx, item, width, height) {
    const colors = item.colors;
    const dark = '#08090b';
    const alpha = (hex, a) => {
      const { r, g, b } = hexToRgb(hex);
      return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a})`;
    };
    const linear = (list, x0 = 0, y0 = 0, x1 = width, y1 = height) => {
      const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
      list.forEach((color, index) => {
        gradient.addColorStop(index / Math.max(list.length - 1, 1), color);
      });
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    };
    const radial = (list, cx = width * 0.5, cy = height * 0.5, radius = Math.max(width, height) * 0.72) => {
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      list.forEach((color, index) => {
        gradient.addColorStop(index / Math.max(list.length - 1, 1), color);
      });
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    };
    const bands = (list, vertical = false) => {
      const span = vertical ? width / list.length : height / list.length;
      list.forEach((color, index) => {
        ctx.fillStyle = color;
        if (vertical) ctx.fillRect(index * span, 0, span + 1, height);
        else ctx.fillRect(0, index * span, width, span + 1);
      });
    };
    const blobs = (list, base = dark) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);
      const spots = [
        [width * 0.22, height * 0.28, list[0]],
        [width * 0.78, height * 0.22, list[1] || list[0]],
        [width * 0.55, height * 0.84, list[2] || list[1] || list[0]]
      ];
      spots.forEach(([cx, cy, color]) => {
        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.48);
        gradient.addColorStop(0, alpha(color, 0.9));
        gradient.addColorStop(0.55, alpha(color, 0.45));
        gradient.addColorStop(1, alpha(color, 0));
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      });
    };
    const grain = (count = 9000) => {
      for (let i = 0; i < count; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const size = Math.random() < 0.85 ? 1 : 2;
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.1)';
        ctx.fillRect(x, y, size, size);
      }
    };
    const dotGrid = (step, radius, color) => {
      ctx.fillStyle = color;
      for (let y = step / 2; y < height; y += step) {
        for (let x = step / 2; x < width; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const key = item.key;
    if (key === 'mesh' || key === 'liquid' || key === 'opal' || key === 'smoke') {
      blobs(colors);
    } else if (key === 'radial' || key === 'glow' || key === 'solar' || key === 'bloom') {
      radial(colors);
    } else if (key === 'neon') {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, width, height);
      radial(colors, width * 0.5, height * 0.48, width * 0.4);
    } else if (key === 'duotone') {
      linear([colors[0], colors[1]]);
    } else if (key === 'gradient-overlay') {
      ctx.fillStyle = colors[0];
      ctx.fillRect(0, 0, width, height);
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, alpha(colors[1], 0));
      gradient.addColorStop(0.55, alpha(colors[1], 0.55));
      gradient.addColorStop(1, alpha(colors[2], 0.92));
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    } else if (key === 'chrome') {
      bands(['#08090b', '#7f8790', '#f5f7f8', '#59616a', '#111317', '#b9c1c7', '#f8f9fa', '#4c535b', '#08090b']);
    } else if (key === 'metallic') {
      bands(colors);
    } else if (key === 'prismatic') {
      bands(colors, true);
    } else if (key === 'glass') {
      linear(colors);
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(0, 0, width, height);
      const sheen = ctx.createLinearGradient(0, 0, width, height);
      sheen.addColorStop(0, 'rgba(255,255,255,0.45)');
      sheen.addColorStop(0.3, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, width, height);
    } else if (key === 'grainy') {
      linear(colors);
      grain();
    } else if (key === 'noise') {
      blobs(colors);
      grain(12000);
    } else if (key === 'halftone') {
      linear(colors);
      dotGrid(18, 5, 'rgba(0,0,0,0.24)');
    } else if (key === 'dither') {
      linear(colors);
      for (let y = 0; y < height; y += 16) {
        for (let x = 0; x < width; x += 16) {
          if ((x / 16 + y / 16) % 2 < 1) {
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fillRect(x, y, 16, 16);
          }
        }
      }
    } else if (key === 'pixel') {
      linear(colors);
      for (let x = 0; x < width; x += 34) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, 0, 4, height);
      }
      for (let y = 0; y < height; y += 34) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, y, width, 4);
      }
    } else if (key === 'glitch') {
      linear(colors);
      for (let i = 0; i < 18; i++) {
        const y = Math.random() * height;
        ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.18)' : alpha(colors[i % colors.length], 0.25);
        ctx.fillRect(Math.random() * width * 0.15, y, width, 3 + Math.random() * 18);
      }
    } else if (key === 'rgb') {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'screen';
      const channels = [
        ['rgba(255,0,70,0.42)', 0],
        ['rgba(0,255,170,0.36)', width * 0.08],
        ['rgba(70,110,255,0.4)', -width * 0.06]
      ];
      channels.forEach(([color, offset]) => {
        const g = ctx.createLinearGradient(offset, 0, width + offset, height);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      });
      ctx.globalCompositeOperation = 'source-over';
    } else if (key === 'scanline') {
      linear(colors);
      for (let y = 0; y < height; y += 5) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y, width, 1);
      }
    } else if (key === 'contour') {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, width, height);
      for (let r = Math.max(width, height); r > 0; r -= 34) {
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2);
        ctx.strokeStyle = colors[Math.floor(r / 34) % colors.length];
        ctx.lineWidth = 13;
        ctx.stroke();
      }
    } else if (key === 'pattern') {
      linear(colors);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-Math.PI / 4);
      for (let x = -width; x < width; x += 160) {
        ctx.fillStyle = colors[Math.abs(Math.floor(x / 160)) % colors.length];
        ctx.globalAlpha = 0.58;
        ctx.fillRect(x, -height, 72, height * 2);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (key === 'geometric') {
      const centerX = width / 2;
      const centerY = height / 2;
      const count = colors.length;
      for (let i = 0; i < count; i++) {
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, Math.max(width, height), (i / count) * Math.PI * 2, ((i + 1) / count) * Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = colors[i];
        ctx.fill();
      }
    } else {
      linear(colors);
    }
  }

  function exportGradientImage(item) {
    if (!item) return;
    const width = 1600;
    const height = 600;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#08090b';
    ctx.fillRect(0, 0, width, height);
    paintGradientExport(ctx, item, width, height);
    saveGradientImage(canvas, item.title);
  }

  function syncGradientTags() {
    if (!gradientLabState) return;
    gradientLabState.bodies.forEach((body) => {
      if (!body.el) return;
      body.el.style.transform = `translate3d(${body.position.x - body.cardW / 2}px, ${body.position.y - body.cardH / 2}px, 0) rotate(${body.angle}rad)`;
    });
  }

  function gradientBodyAt(clientX, clientY) {
    if (!gradientLabState || !window.Matter) return null;
    const rect = gradientLabState.stage.getBoundingClientRect();
    const point = { x: clientX - rect.left, y: clientY - rect.top };
    const activeBodies = gradientLabState.bodies.filter((body) => !body.pending);
    return Matter.Query.point(activeBodies, point)[0] || null;
  }

  function resetGradientTilt(body = gradientLabState && gradientLabState.hovered) {
    if (!body || !body.el) return;
    body.el.classList.remove('is-hovered');
    const inner = body.el.querySelector('.gradient-tag-inner');
    if (!inner) return;
    inner.style.setProperty('--rx', '0deg');
    inner.style.setProperty('--ry', '0deg');
  }

  function onGradientPointerMove(event) {
    if (!gradientLabState || event.pointerType === 'touch') return;
    const body = gradientBodyAt(event.clientX, event.clientY);
    if (!body) {
      resetGradientTilt();
      gradientLabState.hovered = null;
      return;
    }
    if (gradientLabState.hovered && gradientLabState.hovered !== body) {
      resetGradientTilt(gradientLabState.hovered);
    }
    gradientLabState.hovered = body;
    if (body.el) body.el.classList.add('is-hovered');
    const inner = body.el && body.el.querySelector('.gradient-tag-inner');
    if (!inner) return;
    const rect = gradientLabState.stage.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const nx = clamp((point.x - body.position.x) / (body.cardW / 2), -1, 1);
    const ny = clamp((point.y - body.position.y) / (body.cardH / 2), -1, 1);
    inner.style.setProperty('--rx', `${(-ny * 15).toFixed(2)}deg`);
    inner.style.setProperty('--ry', `${(nx * 15).toFixed(2)}deg`);
  }

  function onGradientPointerLeave() {
    if (!gradientLabState) return;
    resetGradientTilt();
    gradientLabState.hovered = null;
  }

  function renderGradientExplorer(gradients) {
    destroyGradientLab();
    gradientData = gradients;
    gradientLabState = null;
    const container = gridEl('gradients');
    if (!container) return;
    container.innerHTML = gradientExplorerHTML(gradients);
    $$('.gradient-category', container).forEach((button) => {
      button.addEventListener('click', () => selectGradientCategory(button.dataset.gradientCategory));
    });
    if (gradientObserver) gradientObserver.disconnect();
    const stage = $('#gradient-stage', container);
    if (!stage) return;
    if (!('IntersectionObserver' in window)) {
      initGradientLab();
      startGradientLoop();
      return;
    }
    gradientObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible) {
          initGradientLab();
          startGradientLoop();
        } else {
          stopGradientLoop();
        }
      },
      { threshold: 0.12 }
    );
    gradientObserver.observe(stage);
  }

  function renderAll(data) {
    state.registry.clear();
    state.gradients.clear();
    state.themes.clear();
    state.harmonized.clear();
    state.data = data;

    const monoGrid = gridEl('mono');
    monoGrid.className = 'grid grid--mono' + (data.mono.length > 2 ? ' grid--mono-multi' : '');
    monoGrid.innerHTML = data.mono.map((p, i) => paletteCardHTML(p, i)).join('');

    if (!data.analogous[state.analogIndex]) state.analogIndex = 0;
    gridEl('analogous').innerHTML = analogExplorerHTML(data.analogous, state.analogIndex);

    gridEl('harmonize').innerHTML = data.harmonize.map((p, i) => harmonizeCardHTML(p, i)).join('');
    gridEl('cinematic').innerHTML = cinematicHTML(data.cinematic, data.ctx.colorHexes);
    renderGradientExplorer(data.gradients);
    gridEl('interface').innerHTML = data.themes.map((t, i) => themeCardHTML(t, i)).join('');
    gridEl('applications').innerHTML = data.applications.map((a, i) => applicationCardHTML(a, i)).join('');

    data.mono.forEach((p) => state.registry.set(p.id, p));
    data.analogous.forEach((group) => group.variants.forEach((p) => state.registry.set(p.id, p)));
    data.harmonize.forEach((p) => {
      state.registry.set(p.id, p);
      state.harmonized.set(p.id, p);
    });
    data.cinematic.forEach((p) => state.registry.set(p.id, p));
    data.gradients.forEach((g) => state.gradients.set(g.id, g));
    data.themes.forEach((t) => state.themes.set(t.id, t));

    const analogTotal = data.analogous.reduce((sum, group) => sum + group.variants.length, 0);
    const total =
      data.mono.length +
      analogTotal +
      data.harmonize.length +
      data.cinematic.length;
    if (els.monoCount) els.monoCount.textContent = data.mono.length;
    if (els.monoLabel) els.monoLabel.textContent = data.mono.length > 1 ? 'SCHEMES' : 'SCHEME';
    if (els.harmonizeCount) els.harmonizeCount.textContent = state.colors.length;
    if (els.harmonizeLabel) els.harmonizeLabel.textContent = state.colors.length > 1 ? 'COLORS' : 'COLOR';
    if (els.total) els.total.textContent = total;

    observeReveals();
    bindTilt();
    syncThemeCards();
  }

  /* ============================================================
     Hero / theme
     ============================================================ */
  function updateHero(data) {
    const base = data.ctx.primary;
    const mono = data.mono[0];
    if (els.heroHex) els.heroHex.textContent = data.ctx.primaryHex.toUpperCase();
    if (els.heroHue) {
      els.heroHue.textContent = `${hueName(base.c, base.h)} · H ${Math.round(base.h)}°`;
    }
    if (els.heroBars && mono) {
      const heights = [38, 60, 88, 66, 44];
      const hueLabel = `${hueName(base.c, base.h)} · H ${Math.round(base.h)}°`;
      els.heroBars.innerHTML = mono.colors
        .map(
          (c, i) =>
            `<button class="hero-bar js-copy-color" type="button" style="--c:${c.hex};--h:${heights[i]}%" data-hex="${c.hex.toUpperCase()}" aria-label="复制颜色 ${c.hex.toUpperCase()}" title="复制 ${c.hex.toUpperCase()}"></button>`
        )
        .join('');
      $$('.hero-bar', els.heroBars).forEach((bar) => {
        const show = () => {
          if (els.heroHue) els.heroHue.textContent = bar.dataset.hex;
        };
        const restore = () => {
          if (els.heroHue) els.heroHue.textContent = hueLabel;
        };
        bar.addEventListener('pointerenter', show);
        bar.addEventListener('pointerleave', restore);
        bar.addEventListener('focus', show);
        bar.addEventListener('blur', restore);
      });
    }
    $$('.brand-mark').forEach((mark) => {
      $$('i', mark).forEach((bar, i) => {
        const color = mono && mono.colors[i] ? mono.colors[i].hex : data.ctx.primaryHex;
        bar.style.background = color;
      });
    });
  }

  function applyTheme(hex) {
    const base = hexToOklch(hex);
    const neutral = base.c < 0.02;
    const hue = neutral ? 70 : base.h;
    const accent = oklchToHex(
      clamp(base.l, neutral ? 0.7 : 0.62, neutral ? 0.82 : 0.8),
      neutral ? 0.04 : clamp(Math.max(base.c, 0.07), 0.07, 0.2),
      hue
    );
    const accent2 = neutral
      ? oklchToHex(0.76, 0.035, 96)
      : oklchToHex(0.72, 0.1, mod(hue + 150, 360));
    const root = document.documentElement;
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-rgb', rgbString(accent));
    root.style.setProperty('--accent-2', accent2);
    root.style.setProperty('--accent-2-rgb', rgbString(accent2));
    root.style.setProperty(
      '--accent-ink',
      contrastRatio(accent, '#0b0b0d') >= contrastRatio(accent, '#ffffff') ? '#0b0b0d' : '#ffffff'
    );
    window.ChromaFluid?.setPalette({
      accent,
      accent2,
      mode: document.body.dataset.theme || 'dark'
    });
  }

  const LIGHT_THEME_VARS = [
    '--bg',
    '--bg-soft',
    '--panel',
    '--text',
    '--text-2',
    '--text-3',
    '--line',
    '--line-strong',
    '--surface',
    '--surface-2',
    '--accent',
    '--accent-rgb',
    '--accent-2',
    '--accent-2-rgb',
    '--accent-ink'
  ];

  function clearLightThemeVars() {
    LIGHT_THEME_VARS.forEach((name) => document.body.style.removeProperty(name));
  }

  function updateMetaColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const theme = state.appliedThemeId ? state.themes.get(state.appliedThemeId) : null;
    meta.setAttribute('content', state.siteThemeMode === 'light' && theme ? theme.tokenMap.bg : '#08090b');
  }

  function applyLightThemeVars(theme) {
    const tk = theme.tokenMap;
    const primary = tk.primary;
    const p = hexToOklch(primary);
    const accent2 = oklchToHex(clamp(p.l + 0.08, 0.45, 0.9), Math.max(p.c * 0.75, 0.05), mod(p.h + 38, 360));
    const text3 = mixHex(tk.muted, tk.bg, 0.35);
    const vars = {
      '--bg': tk.bg,
      '--bg-soft': tk.bg,
      '--panel': tk.surface,
      '--text': tk.text,
      '--text-2': tk.muted,
      '--text-3': text3,
      '--line': `rgba(${rgbString(tk.border)}, 0.55)`,
      '--line-strong': `rgba(${rgbString(tk.border)}, 0.82)`,
      '--surface': `rgba(${rgbString(tk.surface)}, 0.72)`,
      '--surface-2': `rgba(${rgbString(tk.surface)}, 0.9)`,
      '--accent': primary,
      '--accent-rgb': rgbString(primary),
      '--accent-2': accent2,
      '--accent-2-rgb': rgbString(accent2),
      '--accent-ink': tk.primaryInk
    };
    Object.entries(vars).forEach(([name, value]) => document.body.style.setProperty(name, value));
    document.body.dataset.theme = 'light';
    document.documentElement.style.colorScheme = 'light';
    document.documentElement.style.setProperty('--accent', primary);
    document.documentElement.style.setProperty('--accent-rgb', rgbString(primary));
    document.documentElement.style.setProperty('--accent-2', accent2);
    document.documentElement.style.setProperty('--accent-2-rgb', rgbString(accent2));
    document.documentElement.style.setProperty('--accent-ink', tk.primaryInk);
    window.ChromaFluid?.setPalette({ accent: primary, accent2, mode: 'light' });
  }

  function syncThemeCards() {
    $$('.theme-card').forEach((card) => {
      const active = Boolean(state.appliedThemeId) && card.dataset.themeId === state.appliedThemeId;
      card.classList.toggle('is-applied', active);
      const button = $('.js-apply-site-theme', card);
      if (button) {
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
        button.innerHTML = active ? `${ICON.check} 正在使用` : `应用此主题 ${ICON.arrow}`;
      }
      const meta = $('.card-meta', card);
      const badge = $('.applied-badge', card);
      if (active && meta && !badge) {
        meta.insertAdjacentHTML('beforeend', '<span class="applied-badge">当前</span>');
      } else if (!active && badge) {
        badge.remove();
      }
    });
  }

  function commitSiteTheme(theme) {
    if (theme.dark) {
      state.siteThemeMode = 'dark';
      state.appliedThemeId = theme.id;
      clearLightThemeVars();
      document.body.dataset.theme = 'dark';
      document.documentElement.style.colorScheme = 'dark';
      applyTheme(state.colors[0]);
      toast('已切换回深色主题', theme.tokenMap.primary);
    } else {
      state.siteThemeMode = 'light';
      state.appliedThemeId = theme.id;
      applyLightThemeVars(theme);
      toast('已切换到浅色主题', theme.tokenMap.primary);
    }
    syncThemeCards();
    updateMetaColor();
  }

  function applySiteTheme(theme, { animate = false, origin = null } = {}) {
    if (!theme || state.themeAnimating) return;
    if (state.appliedThemeId === theme.id && state.siteThemeMode) {
      toast('已是当前主题', theme.tokenMap.primary);
      return;
    }

    if (!animate || reducedMotion || !origin) {
      commitSiteTheme(theme);
      return;
    }

    state.themeAnimating = true;
    const rect = origin.getBoundingClientRect();
    const x = clamp(rect.left + rect.width / 2, 0, window.innerWidth);
    const y = clamp(rect.top + rect.height / 2, 0, window.innerHeight);
    const wipe = document.createElement('div');
    wipe.className = 'theme-wipe';
    wipe.style.setProperty('--x', `${x}px`);
    wipe.style.setProperty('--y', `${y}px`);
    wipe.style.background = theme.dark ? '#08090b' : theme.tokenMap.bg;
    document.body.appendChild(wipe);
    window.setTimeout(() => wipe.classList.add('is-expanding'), 30);
    window.setTimeout(() => {
      commitSiteTheme(theme);
      wipe.classList.add('is-fading');
    }, 620);
    window.setTimeout(() => {
      wipe.remove();
      state.themeAnimating = false;
    }, 1000);
  }

  /* ============================================================
     Chips / input
     ============================================================ */
  function renderChips() {
    if (!els.chips) return;
    els.chips.innerHTML = state.colors
      .map(
        (hex, i) => `<span class="chip${i === 0 ? ' is-primary' : ''}">
          <button class="chip-main" type="button" data-primary="${i}" aria-label="${i === 0 ? '当前主色' : '将'} ${hex.toUpperCase()}${i === 0 ? '' : ' 设为主色'}" title="${i === 0 ? '当前主色' : '点击设为主色'}">
            <span class="chip-dot" style="--c:${hex}"></span>
            <span>${hex.toUpperCase()}</span>
            ${i === 0 ? '<span class="chip-badge">主</span>' : ''}
          </button>
          <button class="chip-remove" type="button" data-remove="${i}" aria-label="移除颜色 ${hex.toUpperCase()}">${ICON.x}</button>
        </span>`
      )
      .join('');
    if (els.count) els.count.textContent = state.colors.length;
    if (els.countLabel) els.countLabel.textContent = state.colors.length > 1 ? 'COLORS' : 'COLOR';
    if (els.form) els.form.classList.toggle('is-many', state.colors.length > 4);
    syncHsvAccent();
  }

  function showError(message) {
    if (!els.error) return;
    els.error.textContent = message;
    els.error.classList.add('is-on');
    window.clearTimeout(errorTimer);
    errorTimer = window.setTimeout(() => {
      els.error.classList.remove('is-on');
    }, 4200);
  }

  function clearError() {
    if (!els.error) return;
    els.error.classList.remove('is-on');
    els.error.textContent = '';
    window.clearTimeout(errorTimer);
  }

  function parseColorList(raw) {
    const tokens = raw.split(/[\s,;，；、]+/).filter(Boolean);
    const colors = [];
    const invalid = [];
    tokens.forEach((token) => {
      const hex = normalizeHex(token);
      if (hex) colors.push(hex);
      else invalid.push(token);
    });
    return { colors, invalid };
  }

  function generate() {
    clearError();
    const data = buildAll(state.colors);
    renderAll(data);
    applyTheme(state.colors[0]);
    updateHero(data);
    buildExport(data);

    if (state.siteThemeMode === 'light') {
      const theme = data.themes.find((item) => !item.dark);
      if (theme) {
        state.appliedThemeId = theme.id;
        applyLightThemeVars(theme);
        syncThemeCards();
        updateMetaColor();
      }
    } else if (state.siteThemeMode === 'dark') {
      const theme = data.themes.find((item) => item.dark);
      if (theme) {
        state.appliedThemeId = theme.id;
        clearLightThemeVars();
        document.body.dataset.theme = 'dark';
        document.documentElement.style.colorScheme = 'dark';
        applyTheme(state.colors[0]);
        syncThemeCards();
        updateMetaColor();
      }
    } else {
      clearLightThemeVars();
      document.body.dataset.theme = 'dark';
      document.documentElement.style.colorScheme = 'dark';
      updateMetaColor();
    }

    if (els.exportCode && !els.modal.hidden) updateExportCode();
  }

  /* ============================================================
     Export
     ============================================================ */
  function buildExport(data) {
    const stamp = new Date().toLocaleString('zh-CN', { hour12: false });
    const css = [];
    css.push(`/* CHROMA — 配色导出
 * 基准色：${state.colors.map((c) => c.toUpperCase()).join(', ')}
 * 生成时间：${stamp}
 */`);
    css.push(`:root {\n${state.colors
      .map((c, i) => `  --base-${i + 1}: ${c.toUpperCase()};`)
      .join('\n')}\n}`);

    const groups = [
      ['mono', '单色搭配'],
      ['analogous', '邻近色搭配'],
      ['harmonize', '和谐优化'],
      ['cinematic', '电影级配色']
    ];
    groups.forEach(([group, label]) => {
      const palettes = [...state.registry.values()].filter((p) => p.group === group);
      if (!palettes.length) return;
      css.push(`\n/* ---------- ${label} ---------- */`);
      palettes.forEach((p) => {
        css.push(`/* ${p.title} — ${p.subtitle} */\n${p.css}`);
      });
    });

    css.push('\n/* ---------- 渐变色 ---------- */');
    [...state.gradients.values()].forEach((g) => {
      css.push(`/* ${g.title} — ${g.en} */\n${g.cssExport}`);
    });

    css.push('\n/* ---------- 界面主题 ---------- */');
    [...state.themes.values()].forEach((t) => {
      css.push(`/* ${t.title} — ${t.tag} */\n${t.css}`);
    });

    const json = {
      generator: 'CHROMA',
      generatedAt: new Date().toISOString(),
      baseColors: state.colors.map((c) => c.toUpperCase()),
      palettes: [...state.registry.values()].map((p) => ({
        group: p.group,
        title: p.title,
        description: p.subtitle,
        colors: p.colors.map((c) => c.hex.toUpperCase()),
        names: p.colors.map((c) => c.name)
      })),
      gradients: [...state.gradients.values()].map((g) => ({
        title: g.title,
        type: g.type,
        css: g.css
      })),
      themes: [...state.themes.values()].map((t) => ({
        title: t.title,
        tokens: t.tokenMap
      })),
      applications: data.applications.map((app) => ({
        title: app.title,
        score: app.score,
        tags: app.tags
      }))
    };

    state.export = {
      css: css.join('\n\n'),
      json: JSON.stringify(json, null, 2)
    };

    if (els.exportHint) {
      els.exportHint.textContent = `包含 ${state.registry.size} 组配色、${state.gradients.size} 款渐变与 ${state.themes.size} 套主题`;
    }
  }

  function updateExportCode() {
    if (!els.exportCode) return;
    els.exportCode.textContent = state.export[state.exportTab] || '';
  }

  function syncExportTabs() {
    $$('.modal-tab').forEach((tab) => {
      const active = tab.dataset.exportTab === state.exportTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    updateExportCode();
  }

  function openExport() {
    lastFocused = document.activeElement;
    syncExportTabs();
    els.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    $$('.site-header, main, .site-footer').forEach((region) => {
      region.inert = true;
    });
    const panel = $('.modal-panel', els.modal);
    if (panel) panel.focus();
  }

  function closeExport() {
    els.modal.hidden = true;
    document.body.style.overflow = '';
    $$('.site-header, main, .site-footer').forEach((region) => {
      region.inert = false;
    });
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  let pngExportSequence = 0;

  function uniquePngName(kind) {
    pngExportSequence += 1;
    return `chroma-${kind}-${Date.now().toString(36)}-${pngExportSequence}.png`;
  }

  function exportPalettePng(palette = state.data && state.data.mono && state.data.mono[0]) {
    const colors = palette && Array.isArray(palette.colors)
      ? palette.colors.slice(0, 5).map((color) => color.hex.toUpperCase())
      : [];
    if (!colors.length) {
      toast('还没有可导出的配色');
      return;
    }

    const width = 1600;
    const height = 600;
    const swatchHeight = 480;
    const cellWidth = width / colors.length;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      toast('当前浏览器无法生成 PNG');
      return;
    }

    // Same dark surface as the page, with five equal swatches and a
    // dark strip underneath for each HEX value.
    ctx.fillStyle = '#08090b';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#08090b';
    ctx.fillRect(0, swatchHeight, width, height - swatchHeight);

    colors.forEach((hex, index) => {
      const x = index * cellWidth;
      ctx.fillStyle = hex;
      ctx.fillRect(x, 0, cellWidth, swatchHeight);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.fillRect(x, swatchHeight - 1, cellWidth, 1);
      ctx.fillStyle = '#f3f1ec';
      ctx.font = '600 27px "Cascadia Mono", "SFMono-Regular", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hex, x + cellWidth / 2, swatchHeight + (height - swatchHeight) / 2 + 1);
    });

    const fileName = uniquePngName('swatch');
    const save = (href, revoke) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (revoke) window.setTimeout(() => URL.revokeObjectURL(href), 1200);
      toast(`已下载 ${fileName}`, colors[0]);
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          save(URL.createObjectURL(blob), true);
        } else {
          save(canvas.toDataURL('image/png'), false);
        }
      }, 'image/png');
    } else {
      save(canvas.toDataURL('image/png'), false);
    }
  }

  function downloadExport() {
    const isCss = state.exportTab === 'css';
    const content = state.export[state.exportTab];
    const blob = new Blob([content], { type: isCss ? 'text/css;charset=utf-8' : 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chroma-palette.${isCss ? 'css' : 'json'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    toast(`已下载 ${a.download}`, state.colors[0]);
  }

  /* ============================================================
     Clipboard / toast
     ============================================================ */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      // fall through to the legacy path
    }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  function toast(message, color) {
    if (!els.toast) return;
    els.toastText.textContent = message;
    if (color && els.toastDot) els.toastDot.style.background = color;
    els.toast.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove('is-on');
    }, 2300);
  }

  /* ============================================================
     Random / presets
     ============================================================ */
  function randomPalette() {
    const baseH = Math.random() * 360;
    const neutral = Math.random() < 0.12;
    const baseC = neutral ? 0.012 + Math.random() * 0.035 : 0.07 + Math.random() * 0.16;
    const baseL = 0.36 + Math.random() * 0.46;
    const count = 2 + Math.floor(Math.random() * 4);
    const scheme = ['analog', 'complement', 'split', 'triad', 'tetrad', 'random'][
      Math.floor(Math.random() * 6)
    ];
    const colors = [oklchToHex(baseL, baseC, baseH)];

    for (let i = 1; i < count; i++) {
      let hue = baseH;
      if (scheme === 'analog') {
        hue = baseH + (i % 2 === 0 ? 1 : -1) * (18 + Math.random() * 48);
      } else if (scheme === 'complement') {
        hue = baseH + 180 + (Math.random() - 0.5) * 34;
      } else if (scheme === 'split') {
        hue = baseH + (i % 2 === 0 ? 1 : -1) * 150 + (Math.random() - 0.5) * 22;
      } else if (scheme === 'triad') {
        hue = baseH + i * 120 + (Math.random() - 0.5) * 24;
      } else if (scheme === 'tetrad') {
        hue = baseH + i * 90 + (Math.random() - 0.5) * 20;
      } else {
        hue = baseH + (Math.random() - 0.5) * 360;
      }
      const lightness = clamp(baseL + (Math.random() - 0.5) * 0.38, 0.18, 0.94);
      const chroma = clamp(baseC * (0.5 + Math.random() * 0.95), 0.015, 0.23);
      colors.push(oklchToHex(lightness, chroma, hue));
    }

    state.colors = colors;
    if (els.colorInput) els.colorInput.value = '';
    renderChips();
    generate();
    toast(`换了一组 ${colors.length} 色灵感`, colors[0]);
    if (window.scrollY > 420) {
      const target = document.getElementById('mono');
      if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  /* ============================================================
     Interactions
     ============================================================ */
  let lastSpy = null;
  function setActiveSection(id) {
    $$('[data-spy]').forEach((link) => {
      const active = link.dataset.spy === id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });

    if (id === lastSpy) return;
    lastSpy = id;

    const nav = document.getElementById('mobile-nav');
    if (!nav || nav.offsetParent === null || !id) return;
    const activeLink = nav.querySelector(`[data-spy="${id}"]`);
    if (!activeLink || nav.scrollWidth <= nav.clientWidth + 2) return;
    const navRect = nav.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    if (linkRect.left >= navRect.left + 6 && linkRect.right <= navRect.right - 6) return;
    const target = nav.scrollLeft + (linkRect.left - navRect.left) - nav.clientWidth / 2 + linkRect.width / 2;
    nav.scrollTo({ left: Math.max(0, target), behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  let scrollTicking = false;
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(() => {
      if (els.header) els.header.classList.toggle('is-scrolled', window.scrollY > 8);
      const marker = 170;
      let current = null;
      ['mono', 'analogous', 'gradients', 'harmonize', 'cinematic', 'applications', 'interface'].forEach((id) => {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= marker) current = id;
      });
      setActiveSection(current);
      scrollTicking = false;
    });
  }

  let revealObserver = null;
  function initRevealObserver() {
    if (!('IntersectionObserver' in window)) return;
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: '0px 0px -4% 0px' }
    );
  }

  function observeReveals() {
    if (!revealObserver) {
      $$('.reveal').forEach((el) => el.classList.add('is-in'));
      return;
    }
    revealObserver.disconnect();
    $$('.reveal:not(.is-in)').forEach((el) => revealObserver.observe(el));
  }

  function bindTilt() {
    if (!canHover || reducedMotion) return;
    $$('.tilt').forEach((card) => {
      if (card.dataset.tiltBound === '1') return;
      card.dataset.tiltBound = '1';

      card.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch') return;
        card.classList.add('is-tilting');
      });

      card.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return;
        const rect = card.getBoundingClientRect();
        const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
        card.style.setProperty('--rx', ((0.5 - y) * 5.2).toFixed(2) + 'deg');
        card.style.setProperty('--ry', ((x - 0.5) * 6).toFixed(2) + 'deg');
        card.style.setProperty('--mx', (x * 100).toFixed(2) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(2) + '%');
      });

      card.addEventListener('pointerleave', () => {
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  function initSpotlight() {
    if (!els.spotlight || reducedMotion || !canHover) return;

    const move = (event) => {
      if (event.pointerType === 'touch') return;
      els.spotlight.style.transform = `translate3d(${event.clientX.toFixed(1)}px, ${event.clientY.toFixed(1)}px, 0)`;
      els.spotlight.classList.add('is-on');
    };

    // pointerrawupdate tracks the hardware pointer without waiting for the
    // compositor frame, so the spotlight stays glued to the cursor.
    const eventName = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove';
    window.addEventListener(eventName, move, { passive: true });
    if (eventName !== 'pointermove') {
      window.addEventListener('pointermove', move, { passive: true });
    }

    document.documentElement.addEventListener('mouseleave', () => {
      els.spotlight.classList.remove('is-on');
    });
    document.documentElement.addEventListener('mouseenter', () => {
      els.spotlight.classList.add('is-on');
    });
  }

  function applyInputAndGenerate() {
    const raw = els.colorInput ? els.colorInput.value.trim() : '';
    if (!raw) {
      generate();
      return;
    }
    const { colors, invalid } = parseColorList(raw);
    if (invalid.length) {
      showError(`无法识别「${invalid[0]}」，请输入 3 或 6 位 HEX`);
      return;
    }
    if (!colors.length) {
      showError('请输入至少一个有效颜色');
      return;
    }
    const merged = [...state.colors];
    let added = 0;
    colors.forEach((hex) => {
      if (!merged.includes(hex)) {
        merged.push(hex);
        added += 1;
      }
    });
    if (!added) {
      els.colorInput.value = '';
      toast('这些颜色已经在列表里了', colors[0]);
      return;
    }
    if (merged.length > MAX_COLORS) {
      showError(`最多支持 ${MAX_COLORS} 个基准色，请先移除一些`);
      return;
    }
    state.colors = merged;
    els.colorInput.value = '';
    renderChips();
    generate();
    toast(`已添加 ${added} 个颜色`, colors[0]);
  }

  function currentHsvHex() {
    return hsbHex(hsv.h, hsv.s, hsv.v);
  }

  function syncHsvAccent(hex = state.colors[0]) {
    const color = normalizeHex(hex) || '#ff6b35';
    if (els.hsvTrigger) els.hsvTrigger.style.setProperty('--pick', color);
    if (els.hsvOverlay) els.hsvOverlay.style.setProperty('--pick', color);
  }

  function setHsvVisual(hex) {
    [els.hsvOverlay, els.hsvFrontSwatch, els.hsvPreview, els.hsvLiveDot, els.hsvTrigger].forEach((el) => {
      if (el) el.style.setProperty('--pick', hex);
    });
  }

  function syncHsvMarker() {
    if (els.hsvMarker) {
      const angle = (hsv.h * Math.PI) / 180;
      const radius = 44;
      els.hsvMarker.style.left = `${50 + Math.sin(angle) * radius}%`;
      els.hsvMarker.style.top = `${50 - Math.cos(angle) * radius}%`;
    }
    if (els.hsvSvSquare) {
      els.hsvSvSquare.style.backgroundColor = `hsl(${hsv.h}, 100%, 50%)`;
    }
    if (els.hsvSvMarker) {
      els.hsvSvMarker.style.left = `${hsv.s * 100}%`;
      els.hsvSvMarker.style.top = `${(1 - hsv.v) * 100}%`;
    }
  }

  function updateHsvUi() {
    const hex = currentHsvHex();
    setHsvVisual(hex);
    syncHsvMarker();
    if (els.hsvHex) els.hsvHex.textContent = hex;
    if (els.hsvValues) {
      els.hsvValues.textContent = `H ${Math.round(hsv.h)}° / S ${Math.round(hsv.s * 100)}% / V ${Math.round(hsv.v * 100)}%`;
    }
  }

  function setHsvFromHex(hex) {
    const hsb = rgbToHsb(hexToRgb(hex));
    hsv.h = hsb.h;
    hsv.s = hsb.s;
    hsv.v = hsb.b;
    updateHsvUi();
  }

  function openHsvPicker() {
    if (!els.hsvOverlay) return;
    window.clearTimeout(hsvCloseTimer);
    hsvLastFocus = document.activeElement;
    hsvOpen = true;
    setHsvFromHex(state.colors[0] || '#ff6b35');
    els.hsvFlipper.classList.remove('is-flipped');
    els.hsvOverlay.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      els.hsvOverlay.classList.add('is-visible');
      window.setTimeout(() => {
        if (hsvOpen) els.hsvFlipper.classList.add('is-flipped');
      }, 160);
    });
  }

  function closeHsvPicker() {
    if (!els.hsvOverlay || !hsvOpen) return;
    hsvOpen = false;
    els.hsvFlipper.classList.remove('is-flipped');
    els.hsvOverlay.classList.remove('is-visible');
    syncHsvAccent();
    window.clearTimeout(hsvCloseTimer);
    hsvCloseTimer = window.setTimeout(() => {
      els.hsvOverlay.hidden = true;
      document.body.style.overflow = '';
      if (hsvLastFocus && typeof hsvLastFocus.focus === 'function') hsvLastFocus.focus();
    }, 620);
  }

  function applyHsvColor() {
    const hex = currentHsvHex().toLowerCase();
    if (state.colors.includes(hex)) {
      toast('这个颜色已经在列表里了', hex);
      return;
    }
    if (state.colors.length >= MAX_COLORS) {
      showError(`最多支持 ${MAX_COLORS} 个基准色`);
      return;
    }
    state.colors.push(hex);
    if (els.colorInput) els.colorInput.value = '';
    renderChips();
    generate();
    toast(`已添加 ${hex.toUpperCase()}`, hex);
    closeHsvPicker();
  }

  function pickHueAt(event) {
    if (!els.hsvHueRing) return;
    const rect = els.hsvHueRing.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    hsv.h = mod((Math.atan2(dx, -dy) * 180) / Math.PI, 360);
    updateHsvUi();
  }

  function pickSvAt(event) {
    if (!els.hsvSvSquare) return;
    const rect = els.hsvSvSquare.getBoundingClientRect();
    hsv.s = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    hsv.v = 1 - clamp((event.clientY - rect.top) / rect.height, 0, 1);
    updateHsvUi();
  }

  function bindHsvDrag(element, handler) {
    if (!element) return;
    let dragging = false;
    element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      dragging = true;
      element.setPointerCapture?.(event.pointerId);
      handler(event);
    });
    element.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      event.preventDefault();
      handler(event);
    });
    ['pointerup', 'pointercancel'].forEach((name) => {
      element.addEventListener(name, () => {
        dragging = false;
      });
    });
  }

  function initHsvPicker() {
    if (!els.hsvTrigger || !els.hsvOverlay) return;
    els.hsvTrigger.addEventListener('click', openHsvPicker);
    $$('[data-hsv-close]', els.hsvOverlay).forEach((button) => {
      button.addEventListener('click', closeHsvPicker);
    });
    if (els.hsvApply) els.hsvApply.addEventListener('click', applyHsvColor);
    bindHsvDrag(els.hsvHueRing, pickHueAt);
    bindHsvDrag(els.hsvSvSquare, pickSvAt);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && hsvOpen) closeHsvPicker();
    });
    setHsvFromHex(state.colors[0] || '#ff6b35');
  }

  function bindEvents() {
    if (els.form) {
      els.form.addEventListener('submit', (event) => {
        event.preventDefault();
        applyInputAndGenerate();
      });
    }

    if (els.colorInput) {
      els.colorInput.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault();
          applyInputAndGenerate();
        }
      });
    }

    if (els.chips) {
      els.chips.addEventListener('click', (event) => {
        const primary = event.target.closest('.chip-main');
        if (primary) {
          const index = Number(primary.dataset.primary);
          if (index === 0 || !Number.isInteger(index)) {
            toast('这已经是主色', state.colors[0]);
            return;
          }
          const [hex] = state.colors.splice(index, 1);
          state.colors.unshift(hex);
          renderChips();
          generate();
          toast(`已设 ${hex.toUpperCase()} 为主色`, hex);
          return;
        }

        const remove = event.target.closest('.chip-remove');
        if (!remove) return;
        if (state.colors.length <= 1) {
          showError('至少保留一个基准色');
          return;
        }
        const index = Number(remove.dataset.remove);
        if (!Number.isInteger(index)) return;
        state.colors.splice(index, 1);
        renderChips();
        generate();
        toast('已移除颜色');
      });
    }

    $$('.preset').forEach((button) => {
      button.addEventListener('click', () => {
        const colors = button.dataset.colors
          .split(',')
          .map((value) => normalizeHex(value))
          .filter(Boolean)
          .slice(0, MAX_COLORS);
        if (!colors.length) return;
        state.colors = colors;
        if (els.colorInput) els.colorInput.value = '';
        renderChips();
        generate();
        toast(`已应用「${button.dataset.name || '预设'}」`, colors[0]);
      });
    });

    document.addEventListener('click', async (event) => {
      const action = event.target.closest('[data-action]');
      if (action) {
        if (action.dataset.action === 'random') randomPalette();
        return;
      }

      const analogButton = event.target.closest('[data-analog-index]');
      if (analogButton) {
        selectAnalogColor(Number(analogButton.dataset.analogIndex));
        return;
      }

      const swatch = event.target.closest('.swatch');
      if (swatch) {
        const hex = swatch.dataset.hex;
        const ok = await copyText(hex);
        if (ok) {
          swatch.classList.add('is-copied');
          window.setTimeout(() => swatch.classList.remove('is-copied'), 900);
          toast(`已复制 ${hex}`, hex);
        } else {
          toast('复制失败，请手动选择', hex);
        }
        return;
      }

      const colorBlock = event.target.closest('.js-copy-color');
      if (colorBlock) {
        const hex = colorBlock.dataset.hex;
        if (!hex) return;
        const ok = await copyText(hex);
        if (ok) {
          colorBlock.classList.add('is-copied');
          window.setTimeout(() => colorBlock.classList.remove('is-copied'), 900);
          toast(`已复制 ${hex}`, hex);
        } else {
          toast('复制失败，请手动选择', hex);
        }
        return;
      }

      const applyHarmonized = event.target.closest('.js-apply-harmonized');
      if (applyHarmonized) {
        const palette = state.registry.get(applyHarmonized.dataset.harmonizedId);
        if (!palette) return;
        state.colors = palette.colors.map((color) => color.hex);
        renderChips();
        generate();
        toast(`已应用「${palette.title}」优化配色`, palette.colors[0].hex);
        const section = document.getElementById('harmonize');
        if (section) {
          section.classList.add('is-applied-pulse');
          window.setTimeout(() => section.classList.remove('is-applied-pulse'), 900);
        }
        return;
      }

      const copyCinema = event.target.closest('.js-copy-cinema');
      if (copyCinema) {
        const palette = state.registry.get(copyCinema.dataset.paletteId);
        if (!palette) return;
        exportPalettePng(palette);
        return;
      }

      const copyPalette = event.target.closest('.js-copy-palette');
      if (copyPalette) {
        const palette = state.registry.get(copyPalette.dataset.paletteId);
        if (!palette) return;
        exportPalettePng(palette);
        return;
      }

      const copyGradient = event.target.closest('.js-copy-gradient');
      if (copyGradient) {
        const gradient = state.gradients.get(copyGradient.dataset.gradientId);
        if (!gradient) return;
        const ok = await copyText(gradient.code);
        toast(ok ? `已复制「${gradient.title}」渐变 CSS` : '复制失败', gradient.preview);
        return;
      }

      const copyTheme = event.target.closest('.js-copy-theme');
      if (copyTheme) {
        const theme = state.themes.get(copyTheme.dataset.themeId);
        if (!theme) return;
        const ok = await copyText(theme.css);
        toast(ok ? `已复制「${theme.title}」CSS 变量` : '复制失败', theme.tokenMap.primary);
        return;
      }

      const themeCard = event.target.closest('.theme-card');
      if (themeCard) {
        const theme = state.themes.get(themeCard.dataset.themeId);
        applySiteTheme(theme, { animate: true, origin: themeCard });
        return;
      }

      if (event.target.closest('#copy-primary')) {
        const hex = state.colors[0].toUpperCase();
        const ok = await copyText(hex);
        toast(ok ? `已复制 ${hex}` : '复制失败', state.colors[0]);
      }
    });

    if (els.exportCopy) {
      els.exportCopy.addEventListener('click', async () => {
        const ok = await copyText(state.export[state.exportTab] || '');
        toast(ok ? '已复制导出内容' : '复制失败', state.colors[0]);
      });
    }

    if (els.exportDownload) {
      els.exportDownload.addEventListener('click', downloadExport);
    }

    $$('.modal-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.exportTab = tab.dataset.exportTab === 'json' ? 'json' : 'css';
        syncExportTabs();
      });
    });

    $$('[data-close-modal]').forEach((element) => {
      element.addEventListener('click', closeExport);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && els.modal && !els.modal.hidden) {
        closeExport();
        return;
      }
      if (event.key === 'Tab' && els.modal && !els.modal.hidden) {
        const focusable = $$(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          els.modal
        ).filter((el) => el.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  /* ============================================================
     Boot
     ============================================================ */
  function boot() {
    const year = document.getElementById('year');
    if (year) year.textContent = String(new Date().getFullYear());
    document.documentElement.style.colorScheme = 'dark';

    initRevealObserver();
    renderChips();
    generate();
    bindEvents();
    initHsvPicker();
    initSpotlight();
    onScroll();

    // Safety net: if intersection observation is delayed, still show content.
    window.setTimeout(() => {
      $$('.reveal:not(.is-in)').forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
      });
    }, 700);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
