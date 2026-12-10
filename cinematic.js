/* ============================================================
   Cinematic palette data + CIEDE2000 matching
   30 core film palettes × 5 colours, plus 150 extra scene /
   film palettes from cinematic-extra.js. Core data adapted from
   filmpalettes (Esquire's "50 Iconic Films and Their Color Palettes"):
   https://rdrr.io/github/enield/filmpalettes/
   Scene labels are representative scenes.
   ============================================================ */
'use strict';

(() => {
  const FILMS = [
    {
      id: 'blade-runner',
      titleZh: '银翼杀手',
      titleEn: 'Blade Runner',
      year: 1982,
      scene: '泰瑞尔公司 · 雨夜金字塔',
      colors: ['#1F6C64', '#69C0B8', '#94B4B1', '#547FA2', '#223F6B']
    },
    {
      id: 'godfather',
      titleZh: '教父',
      titleEn: 'The Godfather',
      year: 1972,
      scene: '教父书房 · 婚礼暗部',
      colors: ['#4F2A17', '#844D14', '#1C1B17', '#CFBF9D', '#BF2316']
    },
    {
      id: 'amelie',
      filmId: 'am-lie',
      titleZh: '天使爱美丽',
      titleEn: 'Amélie',
      year: 2001,
      scene: '双风车咖啡馆 · 午后',
      colors: ['#361E02', '#7B3803', '#C5732A', '#561101', '#2A3A09']
    },
    {
      id: 'matrix',
      titleZh: '黑客帝国',
      titleEn: 'The Matrix',
      year: 1999,
      scene: '矩阵代码 · 绿色走廊',
      colors: ['#1C2F2D', '#334745', '#60807B', '#7A9A85', '#9DBEB3']
    },
    {
      id: 'mad-max',
      filmId: 'mad-max-fury-road',
      titleZh: '疯狂的麦克斯 4',
      titleEn: 'Mad Max: Fury Road',
      year: 2015,
      scene: '沙暴追逐 · 荒漠',
      colors: ['#0D646B', '#16383A', '#404740', '#B88F73', '#ED8F49']
    },
    {
      id: 'pulp-fiction',
      titleZh: '低俗小说',
      titleEn: 'Pulp Fiction',
      year: 1994,
      scene: "Jack Rabbit Slim's · 扭扭舞",
      colors: ['#060503', '#B88B61', '#EADAC3', '#720906', '#49413F']
    },
    {
      id: 'her',
      titleZh: '她',
      titleEn: 'Her',
      year: 2013,
      scene: '洛杉矶公寓 · 黄昏',
      colors: ['#2F2A27', '#544524', '#A3431B', '#8E5E38', '#862D1F']
    },
    {
      id: 'lost-in-translation',
      titleZh: '迷失东京',
      titleEn: 'Lost in Translation',
      year: 2003,
      scene: '东京柏悦酒吧 · 深夜',
      colors: ['#512630', '#6E546F', '#A29BBD', '#DEDCF4', '#76809B']
    },
    {
      id: 'shining',
      titleZh: '闪灵',
      titleEn: 'The Shining',
      year: 1980,
      scene: 'Overlook 酒店 · 金色走廊',
      colors: ['#0D0A03', '#5C0D08', '#A06F5E', '#2D3743', '#564531']
    },
    {
      id: 'alien',
      titleZh: '异形',
      titleEn: 'Alien',
      year: 1979,
      scene: 'Nostromo 号 · 冷却舱',
      colors: ['#0B3241', '#445766', '#AFBBCB', '#D4D9DC', '#B7A2A1']
    },
    {
      id: 'akira',
      titleZh: '阿基拉',
      titleEn: 'Akira',
      year: 1988,
      scene: '新东京 · 霓虹夜',
      colors: ['#115363', '#9C3111', '#5C4454', '#7EA228', '#7E2835']
    },
    {
      id: 'life-of-pi',
      titleZh: '少年派的奇幻漂流',
      titleEn: 'Life of Pi',
      year: 2012,
      scene: '夜光海 · 飞鱼',
      colors: ['#5A4824', '#AB8D44', '#F0E186', '#FCDF1F', '#C58B0E']
    },
    {
      id: 'revenant',
      titleZh: '荒野猎人',
      titleEn: 'The Revenant',
      year: 2015,
      scene: '雪原 · 篝火',
      colors: ['#262E31', '#7F7C77', '#E6E1DE', '#B0B9C2', '#92AFBF']
    },
    {
      id: 'american-beauty',
      titleZh: '美国丽人',
      titleEn: 'American Beauty',
      year: 1999,
      scene: '玫瑰花瓣 · 卧室',
      colors: ['#E2A8B4', '#AF6B84', '#78404B', '#4C2329', '#341211']
    },
    {
      id: 'fight-club',
      titleZh: '搏击俱乐部',
      titleEn: 'Fight Club',
      year: 1999,
      scene: '地下室 · 搏击',
      colors: ['#292B15', '#99D4E6', '#5B1714', '#A69B6E', '#F2BE37']
    },
    {
      id: 'truman-show',
      titleZh: '楚门的世界',
      titleEn: 'The Truman Show',
      year: 1998,
      scene: '海港 · 出口阶梯',
      colors: ['#133268', '#5776AD', '#869DD3', '#A1B9D5', '#BAC1D3']
    },
    {
      id: 'edward-scissorhands',
      titleZh: '剪刀手爱德华',
      titleEn: 'Edward Scissorhands',
      year: 1990,
      scene: '粉色街区 · 剪影',
      colors: ['#5B709B', '#B3897D', '#5F5D22', '#7C554E', '#F49987']
    },
    {
      id: 'blue-velvet',
      titleZh: '蓝丝绒',
      titleEn: 'Blue Velvet',
      year: 1986,
      scene: '夜访 · 公寓',
      colors: ['#3F0C11', '#5A050C', '#79022A', '#971E54', '#E25B9E']
    },
    {
      id: 'silence-lambs',
      titleZh: '沉默的羔羊',
      titleEn: 'The Silence of the Lambs',
      year: 1991,
      scene: '玻璃牢房 · 对峙',
      colors: ['#726554', '#371A16', '#A25E4B', '#C7BDBB', '#9F1B04']
    },
    {
      id: 'big-lebowski',
      filmId: 'the-big-lebowski',
      titleZh: '谋杀绿脚趾',
      titleEn: 'The Big Lebowski',
      year: 1998,
      scene: '保龄球馆 · 地毯',
      colors: ['#6A6D76', '#6F270E', '#272727', '#755347', '#9FA5E3']
    },
    {
      id: 'royal-tenenbaums',
      filmId: 'the-royal-tenenbaums',
      titleZh: '天才一族',
      titleEn: 'The Royal Tenenbaums',
      year: 2001,
      scene: 'Tenenbaum 宅邸 · 走廊',
      colors: ['#579913', '#86704B', '#CE5D01', '#C3A978', '#D99300']
    },
    {
      id: 'rushmore',
      titleZh: '青春年少',
      titleEn: 'Rushmore',
      year: 1998,
      scene: 'Rushmore 校园 · 剧场',
      colors: ['#1F2032', '#967566', '#788567', '#5F5D6A', '#4D2120']
    },
    {
      id: 'eternal-sunshine',
      filmId: 'eternal-sunshine-of-the-spotless-mind',
      titleZh: '美丽心灵的永恒阳光',
      titleEn: 'Eternal Sunshine of the Spotless Mind',
      year: 2004,
      scene: '蒙托克海滩 · 记忆',
      colors: ['#460008', '#774747', '#2F2935', '#B8B0AE', '#9C2831']
    },
    {
      id: 'clockwork-orange',
      filmId: 'a-clockwork-orange',
      titleZh: '发条橙',
      titleEn: 'A Clockwork Orange',
      year: 1971,
      scene: 'Korova 牛奶吧',
      colors: ['#D8C500', '#C18103', '#F76035', '#DE2418', '#1E131B']
    },
    {
      id: 'fargo',
      titleZh: '冰血暴',
      titleEn: 'Fargo',
      year: 1996,
      scene: '雪原公路 · 明尼苏达',
      colors: ['#41494B', '#3C1414', '#FFBDCF', '#AA7B75', '#47423C']
    },
    {
      id: 'star-wars',
      titleZh: '星球大战',
      titleEn: 'Star Wars',
      year: 1977,
      scene: '塔图因 · 双日落',
      colors: ['#495B83', '#2A2432', '#F46249', '#87758D', '#839DB4']
    },
    {
      id: 'taxi-driver',
      titleZh: '出租车司机',
      titleEn: 'Taxi Driver',
      year: 1976,
      scene: '纽约夜街 · 出租车',
      colors: ['#271B1B', '#ADA4A7', '#5D474A', '#443A31', '#735D34']
    },
    {
      id: 'top-gun',
      titleZh: '壮志凌云',
      titleEn: 'Top Gun',
      year: 1986,
      scene: '落日机库 · 跑道',
      colors: ['#180D07', '#3C1808', '#785A38', '#F2D87B', '#D1992C']
    },
    {
      id: 'moulin-rouge',
      titleZh: '红磨坊',
      titleEn: 'Moulin Rouge!',
      year: 2001,
      scene: '红磨坊 · 舞台',
      colors: ['#E67701', '#AD4858', '#720A00', '#93066F', '#53399A']
    },
    {
      id: 'mean-girls',
      titleZh: '贱女孩',
      titleEn: 'Mean Girls',
      year: 2004,
      scene: 'North Shore 高中 · 粉色',
      colors: ['#6D0216', '#8D0E45', '#A0356D', '#A75F8D', '#BDA0BF']
    }
  ];

  function normalizeHex(input) {
    if (typeof input !== 'string') return null;
    let s = input.trim().toLowerCase();
    if (s.startsWith('#')) s = s.slice(1);
    if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map((ch) => ch + ch).join('');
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

  function srgbToLinear(v) {
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function hexToLab(hex) {
    const { r, g, b } = hexToRgb(hex);
    const lr = srgbToLinear(r);
    const lg = srgbToLinear(g);
    const lb = srgbToLinear(b);
    const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
    const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
    const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
    const f = (t) => (t > 0.008856451679 ? Math.cbrt(t) : 7.787037037 * t + 16 / 116);
    const fx = f(x);
    const fy = f(y);
    const fz = f(z);
    return {
      L: 116 * fy - 16,
      a: 500 * (fx - fy),
      b: 200 * (fy - fz)
    };
  }

  function deltaE2000(lab1, lab2) {
    const [L1, a1, b1] = [lab1.L, lab1.a, lab1.b];
    const [L2, a2, b2] = [lab2.L, lab2.a, lab2.b];
    const C1 = Math.hypot(a1, b1);
    const C2 = Math.hypot(a2, b2);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Math.pow(Cbar, 7);
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
    const a1p = (1 + G) * a1;
    const a2p = (1 + G) * a2;
    const C1p = Math.hypot(a1p, b1);
    const C2p = Math.hypot(a2p, b2);
    const h1p = C1p === 0 ? 0 : (Math.atan2(b1, a1p) * 180) / Math.PI + (Math.atan2(b1, a1p) < 0 ? 360 : 0);
    const h2p = C2p === 0 ? 0 : (Math.atan2(b2, a2p) * 180) / Math.PI + (Math.atan2(b2, a2p) < 0 ? 360 : 0);

    const dLp = L2 - L1;
    const dCp = C2p - C1p;
    let dhp = 0;
    if (C1p * C2p !== 0) {
      dhp = h2p - h1p;
      if (dhp > 180) dhp -= 360;
      else if (dhp < -180) dhp += 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * Math.PI) / 360);

    const Lbar = (L1 + L2) / 2;
    const Cbarp = (C1p + C2p) / 2;
    let hbarp = h1p + h2p;
    if (C1p * C2p !== 0) {
      if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
      else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
      else hbarp = (h1p + h2p - 360) / 2;
    }

    const rad = (deg) => (deg * Math.PI) / 180;
    const T =
      1 -
      0.17 * Math.cos(rad(hbarp - 30)) +
      0.24 * Math.cos(rad(2 * hbarp)) +
      0.32 * Math.cos(rad(3 * hbarp + 6)) -
      0.2 * Math.cos(rad(4 * hbarp - 63));
    const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
    const Cbarp7 = Math.pow(Cbarp, 7);
    const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
    const SL = 1 + (0.015 * Math.pow(Lbar - 50, 2)) / Math.sqrt(20 + Math.pow(Lbar - 50, 2));
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RT = -Math.sin(rad(2 * dTheta)) * RC;

    return Math.sqrt(
      Math.pow(dLp / SL, 2) +
        Math.pow(dCp / SC, 2) +
        Math.pow(dHp / SH, 2) +
        RT * (dCp / SC) * (dHp / SH)
    );
  }

  // Merge the 150 additional scene / film palettes shipped in
  // cinematic-extra.js (loaded before this file).
  if (Array.isArray(window.ChromaExtraFilms)) {
    window.ChromaExtraFilms.forEach((film) => {
      if (!film || !Array.isArray(film.colors) || film.colors.length < 5) return;
      FILMS.push({
        ...film,
        colors: film.colors.slice(0, 5)
      });
    });
  }

  // Resolve the source record identifiers once. Display titles never determine identity.
  const filmAliases = new Map();
  FILMS.forEach((film) => {
    film.filmId = film.filmId || film.key || film.id;
    film.paletteId = film.id;
    film.sceneId = film.sceneId || film.duplicateOf || film.paletteId;
    if (!filmAliases.has(film.filmId)) filmAliases.set(film.filmId, new Set());
    const aliases = filmAliases.get(film.filmId);
    [film.titleZh, film.titleEn, ...(film.aliases || [])].filter(Boolean).forEach((title) => aliases.add(title));
    film.labs = film.colors.map(hexToLab);
  });
  FILMS.forEach((film) => {
    film.aliases = [...filmAliases.get(film.filmId)];
  });

  function roleNames(colors) {
    const labels = ['深影', '暗部', '中调', '亮部', '点睛'];
    return colors
      .map((hex, index) => ({ index, L: hexToLab(hex).L }))
      .sort((a, b) => a.L - b.L)
      .reduce((names, item, rank) => {
        names[item.index] = labels[rank] || `色块 ${rank + 1}`;
        return names;
      }, []);
  }

  const MATCH_LIMIT = 3;
  const MATCH_THRESHOLD = 12;

  const COMPOSITE_TOLERANCE = 1.35;
  const W_ANCHOR = 0.6;
  const W_AUX = 0.25;
  const W_RELATION = 0.15;

  function labToLch(lab) {
    const C = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
    if (h < 0) h += 360;
    return { L: lab.L, C, h };
  }

  function signedHueDelta(h1, h2) {
    let d = (h1 - h2) % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  }

  function pairRelation(labA, labB) {
    const a = labToLch(labA);
    const b = labToLch(labB);
    return {
      dL: b.L - a.L,
      dC: b.C - a.C,
      dh: signedHueDelta(b.h, a.h),
      neutral: a.C < 5 || b.C < 5
    };
  }

  // 0 = 两个输入色的关系形状与两个槽位完全一致
  function relationPenalty(userPair, slotPair) {
    const rL = Math.min(2, Math.abs(userPair.dL - slotPair.dL) / 10);
    const rC = Math.min(2, Math.abs(userPair.dC - slotPair.dC) / 8);
    const rH = Math.min(2, Math.abs(userPair.dh - slotPair.dh) / 30);
    const hueWeight = userPair.neutral || slotPair.neutral ? 0.1 : 0.4;
    return 0.4 * rL + 0.2 * rC + hueWeight * rH;
  }

  function evaluateFilm(film, userLabs) {
    const slots = film.labs;
    const anchorLab = userLabs[0];
    let anchorIndex = 0;
    let primaryDistance = deltaE2000(anchorLab, slots[0]);
    for (let index = 1; index < slots.length; index += 1) {
      const distance = deltaE2000(anchorLab, slots[index]);
      if (distance < primaryDistance) {
        primaryDistance = distance;
        anchorIndex = index;
      }
    }

    const anchorMatch = { userIndex: 0, index: anchorIndex, distance: primaryDistance };
    if (primaryDistance > MATCH_THRESHOLD || userLabs.length === 1) {
      return {
        primaryDistance,
        composite: primaryDistance,
        assignment: [anchorMatch]
      };
    }

    const available = slots.map((_, index) => index).filter((index) => index !== anchorIndex);
    const slotRelations = available.map((index) => pairRelation(slots[anchorIndex], slots[index]));
    const auxiliaries = userLabs.slice(1, slots.length).map((lab) => {
      const userRelation = pairRelation(anchorLab, lab);
      return available.map((index, position) => ({
        index,
        distance: deltaE2000(lab, slots[index]),
        relation: relationPenalty(userRelation, slotRelations[position])
      }));
    });

    // Compare assignments using the mean auxiliary distance and relation penalty.
    // Reserve the closest anchor slot before scoring any of the remaining slots.
    let best = null;
    const assignment = [];
    function search(userIndex, used, distanceSum, relationSum) {
      if (userIndex === auxiliaries.length) {
        const score = W_AUX * distanceSum + W_RELATION * relationSum;
        if (!best || score < best.score) best = { score, assignment: assignment.slice() };
        return;
      }
      auxiliaries[userIndex].forEach((slot, position) => {
        const bit = 1 << position;
        if (used & bit) return;
        assignment.push({ userIndex: userIndex + 1, index: slot.index, distance: slot.distance });
        search(userIndex + 1, used | bit, distanceSum + slot.distance, relationSum + slot.relation);
        assignment.pop();
      });
    }
    search(0, 0, 0, 0);

    return {
      primaryDistance,
      composite: W_ANCHOR * primaryDistance + best.score / auxiliaries.length,
      assignment: [anchorMatch, ...best.assignment]
    };
  }

  function buildMatch(film, users, evaluation) {
    const output = film.colors.map((hex, index) => ({
      hex: hex.toUpperCase(),
      originalHex: hex.toUpperCase(),
      name: '色块',
      index
    }));
    const names = roleNames(film.colors);
    output.forEach((color, index) => {
      color.name = names[index];
    });

    const used = new Set();
    const mappings = [];
    const applyMapping = (userIndex, index, distance) => {
      if (used.has(index)) return false;
      used.add(index);
      const anchor = userIndex === 0;
      output[index] = {
        hex: users[userIndex].toUpperCase(),
        originalHex: film.colors[index].toUpperCase(),
        name: names[index],
        index,
        isUser: true,
        isAnchor: anchor,
        userHex: users[userIndex].toUpperCase(),
        distance
      };
      mappings.push({
        userHex: users[userIndex].toUpperCase(),
        userIndex,
        index,
        distance,
        anchor
      });
      return true;
    };

    (evaluation.assignment || []).forEach((item) => {
      applyMapping(item.userIndex, item.index, item.distance);
    });

    const anchorMapping = mappings.find((mapping) => mapping.anchor) || mappings[0];
    if (anchorMapping) {
      output[anchorMapping.index].isAnchor = true;
      output[anchorMapping.index].name = '锚点';
    }

    return {
      film,
      users,
      colors: output,
      mappings,
      anchorIndex: anchorMapping ? anchorMapping.index : -1,
      primaryDistance: evaluation.primaryDistance,
      score: evaluation.composite
    };
  }

  function match(hexes) {
    const users = (Array.isArray(hexes) ? hexes : [])
      .map(normalizeHex)
      .filter(Boolean)
      .slice(0, 8);
    if (!users.length || !FILMS.length) return { users: [], matches: [] };

    const userLabs = users.map(hexToLab);
    const candidates = [];

    FILMS.forEach((film, sourceIndex) => {
      if (film.duplicateOf) return;
      const evaluation = evaluateFilm(film, userLabs);
      // 锚点色必须真的落在色板里
      if (evaluation.primaryDistance > MATCH_THRESHOLD) return;
      candidates.push({
        film,
        sourceIndex,
        evaluation,
        primaryDistance: evaluation.primaryDistance,
        score: evaluation.composite
      });
    });

    // 相对门槛：综合分只需接近本批最优值，不再用绝对常数。
    // 这样辅助色"有没有近似槽位"才真正决定谁能留下。
    let ranked = candidates;
    // 单色输入时综合分就等于锚点 ΔE，没有"辅助色匹配"可言，不做相对裁剪。
    if (userLabs.length > 1 && candidates.length) {
      const bestComposite = candidates.reduce((min, item) => Math.min(min, item.score), Infinity);
      const cutoff = bestComposite * COMPOSITE_TOLERANCE;
      ranked = candidates.filter((item) => item.score <= cutoff);
    }

    // 只按锚点色的 ΔE 数值升序排序；综合分只用于过滤，不参与排序。
    ranked.sort((a, b) => a.primaryDistance - b.primaryDistance || a.sourceIndex - b.sourceIndex);
    const selected = [];
    const seen = new Set();
    for (const item of ranked) {
      const { filmId } = item.film;
      if (seen.has(filmId)) continue;
      seen.add(filmId);
      selected.push(item);
      if (selected.length >= MATCH_LIMIT) break;
    }
    const matches = selected.map((item) =>
      buildMatch(item.film, users, item.evaluation)
    );

    return {
      users,
      matches,
      threshold: MATCH_THRESHOLD
    };
  }

  window.ChromaCinema = {
    FILMS,
    match,
    hexToLab,
    deltaE2000
  };
})();
