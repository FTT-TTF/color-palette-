(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const mod = (value, n) => ((value % n) + n) % n;
  const MAX_FILE_SIZE = 20 * 1024 * 1024;
  const MAX_COLORS = 8;
  const MAX_ITEMS = 16;
  const REGION_MIN_ALPHA = 128;
  const loadFavoriteStore = () => import('./favorites-storage.js?v=2');
  const PENDING_KEY = 'chroma:pending-colors';

  let randomState = 0x9e3779b9;
  function random() {
    randomState = (randomState + 0x6d2b79f5) | 0;
    let value = randomState;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }
  function seedRandom(seed) {
    randomState = seed >>> 0;
  }

  const els = {
    input: $('#image-input'),
    drop: $('#image-drop'),
    editor: $('#image-editor'),
    preview: $('#image-preview'),
    layer: $('#image-layer'),
    viewport: $('#image-viewport'),
    markers: $('#image-markers'),
    name: $('#image-name'),
    dimensions: $('#image-dimensions'),
    readout: $('#image-readout'),
    readoutSwatch: $('#readout-swatch'),
    readoutHex: $('#readout-hex'),
    readoutCoords: $('#readout-coords'),
    status: $('#upload-status'),
    replace: $('#replace-image'),
    remove: $('#remove-image'),
    zoomOut: $('#zoom-out'),
    zoomIn: $('#zoom-in'),
    zoomRange: $('#zoom-range'),
    zoomValue: $('#zoom-value'),
    zoomReset: $('#zoom-reset'),
    paletteEmpty: $('#palette-empty'),
    paletteContent: $('#palette-content'),
    paletteList: $('#palette-list'),
    summary: $('#palette-summary-text'),
    sort: $('#sort-select'),
    backgroundMode: $('#background-mode'),
    analysisScope: $('#analysis-scope'),
    compositionDonut: $('#composition-donut'),
    donutCenterValue: $('#donut-center-value'),
    donutCenterLabel: $('#donut-center-label'),
    donutCenterDetail: $('#donut-center-detail'),
    compositionLegend: $('#composition-legend'),
    compositionMeta: $('#composition-meta'),
    analysisCharts: $('#analysis-charts'),
    analysisSummary: $('#analysis-summary'),
    countButtons: $$('.extract-count button'),
    strategyButtons: $$('.palette-strategy [data-strategy]'),
    apply: $('#apply-palette'),
    copyAll: $('#copy-palette'),
    save: $('#save-palette'),
    export: $('#export-palette'),
    reextract: $('#reextract'),
    actionHint: $('#action-hint'),
    regionOverlay: $('#region-overlay'),
    regionToolbar: $('#region-toolbar'),
    regionPanel: $('#region-panel'),
    regionCurrentDot: $('#region-current-dot'),
    regionCurrentHex: $('#region-current-hex'),
    regionModes: $$('.region-modes [data-region-mode]'),
    regionPresets: $$('.region-presets [data-region-preset]'),
    regionRange: $('#region-range'),
    regionClose: $('#region-close'),
    regionTargetHex: $('#region-target-hex'),
    regionTargetName: $('#region-target-name'),
    regionCoverage: $('#region-coverage'),
    regionClusterShare: $('#region-cluster-share'),
    regionCount: $('#region-count'),
    regionPixelCount: $('#region-pixel-count'),
    regionThumbs: $('#region-thumbs'),
    regionDetails: $('#region-details'),
    regionExpand: $('#region-expand'),
    regionSmooth: $('#region-smooth'),
    regionMinArea: $('#region-min-area'),
    regionHeadDot: $('#region-head-dot'),
    regionHeadName: $('#region-head-name'),
    regionCoverageDetail: $('#region-coverage-detail'),
    regionCountDetail: $('#region-count-detail'),
    regionEmpty: $('#region-empty'),
    regionNote: $('#region-note'),
    toast: $('#toast'),
    toastText: $('#toast-text'),
    toastDot: $('#toast-dot'),
    themeToggle: $('#image-theme-toggle'),
    year: $('#year')
  };

  const state = {
    imageUrl: null,
    imageFile: null,
    imageName: '',
    imageWidth: 0,
    imageHeight: 0,
    samplerCanvas: null,
    samplerContext: null,
    zoom: 100,
    items: [],
    analysis: null,
    composition: [],
    groups: [],
    accentCandidates: [],
    strategy: 'balanced',
    compositionKey: '',
    compositionDisplay: [],
    activeComposition: -1,
    pinnedComposition: -1,
    stats: null,
    autoCount: 5,
    backgroundMode: 'keep',
    sortMode: 'share',
    toastTimer: 0,
    loadToken: 0,
    region: {
      cache: null,
      maskCache: new Map(),
      activeId: null,
      pinnedId: null,
      previewId: null,
      mode: 'mask',
      range: 50,
      preset: 'standard',
      result: null,
      focusIndex: -1,
      smooth: 1.5,
      minArea: 0.00012,
      detail: null,
      sourceValidity: null,
      sourceScan: null,
      overlayValidity: null,
      frame: 0,
      redrawTimer: 0,
      token: 0
    }
  };

  /* ============================================================
     Color conversion
     ============================================================ */

  function normalizeHex(value) {
    let hex = String(value || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(hex)) {
      hex = hex.split('').map((char) => char + char).join('');
    }
    return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
  }

  function hexToRgb(hex) {
    const value = normalizeHex(hex) || '#000000';
    return {
      r: parseInt(value.slice(1, 3), 16),
      g: parseInt(value.slice(3, 5), 16),
      b: parseInt(value.slice(5, 7), 16)
    };
  }

  function rgbToHex(r, g, b) {
    return `#${[r, g, b].map((value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0')).join('')}`;
  }

  function srgbToLinear(value) {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }

  function linearToSrgb(value) {
    const v = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
    return clamp(Math.round(v * 255), 0, 255);
  }

  const linearRgbBytes = Float64Array.from({ length: 256 }, (_, value) => srgbToLinear(value));

  function rgbToOklab(r, g, b) {
    const lr = linearRgbBytes[r] ?? srgbToLinear(r);
    const lg = linearRgbBytes[g] ?? srgbToLinear(g);
    const lb = linearRgbBytes[b] ?? srgbToLinear(b);
    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);
    return {
      L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
      a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
      b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
    };
  }

  function oklabToRgb(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ ** 3;
    const m = m_ ** 3;
    const s = s_ ** 3;
    return {
      r: linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      g: linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      b: linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
    };
  }

  function oklchToHex(L, C, h) {
    const rad = (h * Math.PI) / 180;
    const rgb = oklabToRgb(L, C * Math.cos(rad), C * Math.sin(rad));
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }

  function rgbToOklch(r, g, b) {
    const lab = rgbToOklab(r, g, b);
    return {
      l: lab.L,
      c: Math.sqrt(lab.a * lab.a + lab.b * lab.b),
      h: mod((Math.atan2(lab.b, lab.a) * 180) / Math.PI, 360)
    };
  }

  function hexToOklch(hex) {
    const rgb = hexToRgb(hex);
    return rgbToOklch(rgb.r, rgb.g, rgb.b);
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const lightness = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l: lightness };
    const delta = max - min;
    const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let hue;
    if (max === rn) hue = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) hue = ((bn - rn) / delta + 2) * 60;
    else hue = ((rn - gn) / delta + 4) * 60;
    return { h: hue, s: saturation, l: lightness };
  }

  function colorDetails(hex) {
    const rgb = hexToRgb(hex);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const lch = hexToOklch(hex);
    return {
      hex,
      rgb,
      hsl,
      lch,
      rgbText: `${rgb.r}, ${rgb.g}, ${rgb.b}`,
      hslText: `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s * 100)}%, ${Math.round(hsl.l * 100)}%)`,
      lchText: `oklch(${(lch.l * 100).toFixed(1)}% ${lch.c.toFixed(3)} ${lch.h.toFixed(1)})`
    };
  }

  function inkFor(hex) {
    const rgb = hexToRgb(hex);
    const luminance = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
    return luminance > 150 ? '#0b0b0d' : '#ffffff';
  }

  function colorDistance(a, b) {
    return Math.sqrt((a.L - b.L) ** 2 + (a.a - b.a) ** 2 + (a.b - b.b) ** 2);
  }

  function hexToLab(hex) {
    const rgb = hexToRgb(hex);
    return rgbToOklab(rgb.r, rgb.g, rgb.b);
  }

  const HUE_BINS = [
    { key: 'red', label: '红', color: '#e05a62', from: 340, to: 28 },
    { key: 'orange', label: '橙', color: '#e8884b', from: 28, to: 60 },
    { key: 'yellow', label: '黄', color: '#d9b84c', from: 60, to: 110 },
    { key: 'green', label: '绿', color: '#6aa66a', from: 110, to: 155 },
    { key: 'cyan', label: '青', color: '#58a9a5', from: 155, to: 200 },
    { key: 'blue', label: '蓝', color: '#5b83c6', from: 200, to: 270 },
    { key: 'purple', label: '紫', color: '#8972c3', from: 270, to: 320 },
    { key: 'pink', label: '粉紫', color: '#c477a5', from: 320, to: 340 }
  ];

  function hueBinIndex(hue) {
    return HUE_BINS.findIndex((bin) => (
      bin.from < bin.to
        ? hue >= bin.from && hue < bin.to
        : hue >= bin.from || hue < bin.to
    ));
  }

  /* ============================================================
     Toast / clipboard
     ============================================================ */

  function announceStatus(message) {
    $('#action-status')?.replaceChildren(message);
  }

  function showToast(message, color = '#ff6b35') {
    if (!els.toast) return;
    window.clearTimeout(state.toastTimer);
    if (els.toastText) els.toastText.textContent = message;
    if (els.toastDot) els.toastDot.style.background = color;
    els.toast.classList.add('is-on');
    state.toastTimer = window.setTimeout(() => els.toast.classList.remove('is-on'), 2600);
  }

  async function copyText(text) {
    try {
      window.focus();
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const ok = document.execCommand('copy');
        textarea.remove();
        return ok;
      } catch (fallbackError) {
        return false;
      }
    }
  }

  /* ============================================================
     Image loading
     ============================================================ */

  function setStatus(message) {
    if (els.status) els.status.textContent = message || '';
  }

  function acceptedFile(file) {
    const type = String(file.type || '').toLowerCase();
    const extension = String(file.name || '').split('.').pop().toLowerCase();
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];
    return allowedTypes.includes(type) || allowedExtensions.includes(extension);
  }

  function clearObjectUrl() {
    if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
    state.imageUrl = null;
  }

  function releaseSampler() {
    if (state.samplerCanvas) {
      state.samplerCanvas.width = 1;
      state.samplerCanvas.height = 1;
    }
    state.samplerCanvas = null;
    state.samplerContext = null;
  }

  let workspaceDatabase;
  let storageWarningShown = false;

  function openWorkspaceDatabase() {
    if (!workspaceDatabase) {
      workspaceDatabase = new Promise((resolve, reject) => {
        const request = window.indexedDB.open('chroma-image-workspace', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('workspace');
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => {
            database.close();
            workspaceDatabase = null;
          };
          resolve(database);
        };
        request.onerror = () => reject(request.error);
      }).catch((error) => {
        workspaceDatabase = null;
        throw error;
      });
    }
    return workspaceDatabase;
  }

  async function workspaceRequest(mode, operation) {
    const database = await openWorkspaceDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('workspace', mode);
      const request = operation(transaction.objectStore('workspace'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || request.error);
    });
  }

  function warnWorkspaceStorage() {
    if (storageWarningShown) return;
    storageWarningShown = true;
    showToast('无法更新本地图片记录，本次仍可继续取色。');
  }

  function saveWorkspace() {
    if (!state.imageFile) return;
    const record = {
      version: 1,
      blob: state.imageFile,
      name: state.imageName,
      settings: {
        autoCount: state.autoCount,
        strategy: state.strategy,
        backgroundMode: state.backgroundMode,
        sortMode: state.sortMode,
        mode: state.region.mode,
        preset: state.region.preset,
        range: state.region.range,
        smooth: state.region.smooth,
        minArea: state.region.minArea
      },
      items: state.items.map(({ hex, source, share, kind, family, tone, groupKey, locked, pick, role, supplemental }) => ({
        hex, source, share, kind, family, tone, groupKey, locked, pick, role, supplemental
      }))
    };
    workspaceRequest('readwrite', (store) => store.put(record, 'current')).catch(warnWorkspaceStorage);
  }

  function clearSavedWorkspace() {
    workspaceRequest('readwrite', (store) => store.delete('current')).catch(() => {
      const message = '图片已从当前页面移除，但未能清除本地记录。';
      showToast(message);
      announceStatus(message);
    });
  }

  function workspaceSettings(saved) {
    const value = saved || {};
    const allowed = (entry, options, fallback) => options.includes(entry) ? entry : fallback;
    const within = (entry, min, max, fallback) => Number.isFinite(entry) ? clamp(entry, min, max) : fallback;
    return {
      autoCount: allowed(value.autoCount, [3, 5, 8, 10], 5),
      strategy: allowed(value.strategy, ['balanced', 'faithful'], 'balanced'),
      backgroundMode: allowed(value.backgroundMode, ['keep', 'ignore-white', 'ignore-black', 'ignore-both'], 'keep'),
      sortMode: allowed(value.sortMode, ['share', 'hue', 'light', 'sat'], 'share'),
      mode: allowed(value.mode, ['region', 'mask', 'isolate'], 'mask'),
      preset: allowed(value.preset, ['precise', 'standard', 'wide', 'custom'], 'standard'),
      range: within(value.range, 0, 100, 50),
      smooth: within(value.smooth, 0, 3, 1.5),
      minArea: within(value.minArea, 0.00004, 0.00204, 0.00012)
    };
  }

  function restoreWorkspaceItems(items) {
    if (!Array.isArray(items) || items.length > MAX_ITEMS) return null;
    const restored = [];
    const token = (value) => typeof value === 'string' && /^[a-z0-9-]+$/.test(value) ? value : undefined;
    for (const [index, item] of items.entries()) {
      const hex = normalizeHex(item?.hex);
      if (!hex || !['auto', 'manual'].includes(item.source)) return null;
      const point = item.pick;
      const pick = point && [point.x, point.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
        ? { x: point.x, y: point.y }
        : null;
      if (item.source === 'manual' && !pick) return null;
      restored.push({
        id: `restored-${index}`,
        hex,
        lch: hexToOklch(hex),
        source: item.source,
        share: Number.isFinite(item.share) && item.share >= 0 && item.share <= 1 ? item.share : null,
        kind: token(item.kind),
        family: token(item.family),
        tone: token(item.tone),
        groupKey: token(item.groupKey),
        locked: item.locked === true,
        supplemental: item.supplemental === true,
        role: ['手动', '锁定', '主色候选', '辅助色候选', '背景色候选', '点缀色候选', '中性色'].includes(item.role)
          ? item.role
          : '',
        pick
      });
    }
    return restored;
  }

  function applyWorkspaceSettings(settings) {
    const { autoCount, strategy, backgroundMode, sortMode, ...region } = settings;
    Object.assign(state, { autoCount, strategy, backgroundMode, sortMode });
    Object.assign(state.region, region);
    const setPressed = (buttons, predicate) => buttons.forEach((button) => {
      const active = predicate(button);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    setPressed(els.countButtons, (button) => Number(button.dataset.count) === autoCount);
    setPressed(els.strategyButtons, (button) => button.dataset.strategy === strategy);
    setPressed(els.regionModes, (button) => button.dataset.regionMode === region.mode);
    setPressed(els.regionPresets, (button) => button.dataset.regionPreset === region.preset);
    if (els.backgroundMode) els.backgroundMode.value = backgroundMode;
    if (els.sort) els.sort.value = sortMode;
    if (els.regionRange) els.regionRange.value = region.range;
    if (els.regionSmooth) els.regionSmooth.value = Math.round(region.smooth / 3 * 100);
    if (els.regionMinArea) els.regionMinArea.value = Math.round((region.minArea - 0.00004) / 0.002 * 100);
  }

  async function restoreWorkspace() {
    const token = state.loadToken;
    try {
      const record = await workspaceRequest('readonly', (store) => store.get('current'));
      if (token !== state.loadToken || !record) return;
      if (record.version !== 1 || !(record.blob instanceof Blob) || !record.blob.size ||
          record.blob.size > MAX_FILE_SIZE || typeof record.name !== 'string' || !record.name) {
        clearSavedWorkspace();
        return;
      }
      loadImage(record.blob, record.name, record);
    } catch {
      // The upload flow remains available when browser storage cannot be read.
    }
  }

  function resetWorkspace(showDrop = true) {
    state.loadToken += 1;
    state.imageFile = null;
    clearObjectUrl();
    releaseSampler();
    resetRegionFinder();
    state.imageName = '';
    state.imageWidth = 0;
    state.imageHeight = 0;
    state.items = [];
    state.analysis = null;
    state.composition = [];
    state.groups = [];
    state.accentCandidates = [];
    state.compositionKey = '';
    state.compositionDisplay = [];
    state.activeComposition = -1;
    state.pinnedComposition = -1;
    state.stats = null;
    state.zoom = 100;
    els.preview.removeAttribute('src');
    els.layer.style.width = '100%';
    els.markers.innerHTML = '';
    els.readout.hidden = true;
    if (els.editor) els.editor.hidden = true;
    if (els.drop) els.drop.hidden = !showDrop;
    if (els.replace) els.replace.hidden = true;
    if (els.remove) els.remove.hidden = true;
    setStatus('');
    renderPalette();
  }

  function loadFile(file) {
    if (!file) return;
    if (!acceptedFile(file)) {
      setStatus('暂不支持这个格式，请上传 JPG、JPEG、PNG 或 WEBP 图片。');
      showToast('图片格式不支持');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setStatus('图片超过 20 MB，请压缩后再上传。');
      showToast('图片文件过大');
      return;
    }

    loadImage(file, file.name);
  }

  function loadImage(blob, name, restored = null) {
    const token = ++state.loadToken;
    state.imageFile = null;
    clearObjectUrl();
    releaseSampler();
    resetRegionFinder();
    state.imageUrl = URL.createObjectURL(blob);
    state.imageName = name;
    els.preview.alt = `${name} 图片预览`;
    state.imageWidth = 0;
    state.imageHeight = 0;
    state.items = [];
    state.analysis = null;
    state.composition = [];
    state.groups = [];
    state.accentCandidates = [];
    state.compositionKey = '';
    state.compositionDisplay = [];
    state.activeComposition = -1;
    state.pinnedComposition = -1;
    state.stats = null;
    state.zoom = 100;
    els.layer.style.width = '100%';
    els.markers.innerHTML = '';
    els.readout.hidden = true;
    setStatus('正在读取图片…');

    if (els.drop) els.drop.hidden = true;
    if (els.editor) els.editor.hidden = false;
    if (els.replace) els.replace.hidden = false;
    if (els.remove) els.remove.hidden = false;
    if (els.name) els.name.textContent = name;
    if (els.dimensions) els.dimensions.textContent = '读取中…';
    if (els.zoomRange) els.zoomRange.value = '100';
    if (els.zoomValue) els.zoomValue.textContent = '100%';
    renderPalette();

    els.preview.onload = () => {
      if (token !== state.loadToken) return;
      state.imageWidth = els.preview.naturalWidth;
      state.imageHeight = els.preview.naturalHeight;
      setZoom(100);
      drawSampler();
      if (els.dimensions) {
        els.dimensions.textContent = `${state.imageWidth} × ${state.imageHeight} px`;
      }
      setStatus('');
      renderPalette();
      window.setTimeout(() => {
        if (token !== state.loadToken) return;
        const settings = restored ? workspaceSettings(restored.settings) : null;
        if (settings) applyWorkspaceSettings(settings);
        extractAuto();
        if (settings) {
          const items = restoreWorkspaceItems(restored.items);
          if (items) state.items = items;
          applyWorkspaceSettings(settings);
          renderPalette();
        }
        state.imageFile = blob;
        if (!restored) saveWorkspace();
      }, 30);
    };
    els.preview.onerror = () => {
      if (token !== state.loadToken) return;
      resetWorkspace(true);
      if (restored) clearSavedWorkspace();
      setStatus(restored ? '本地图片无法恢复，请重新上传。' : '图片无法读取，请换一张图片试试。');
      showToast('图片读取失败');
    };
    els.preview.src = state.imageUrl;
  }

  function drawSampler() {
    if (!els.preview || !els.preview.naturalWidth) return;
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(els.preview.naturalWidth, els.preview.naturalHeight));
    const width = Math.max(1, Math.round(els.preview.naturalWidth * scale));
    const height = Math.max(1, Math.round(els.preview.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(els.preview, 0, 0, width, height);
    state.samplerCanvas = canvas;
    state.samplerContext = context;
  }

  function samplePixel(nx, ny) {
    if (!state.samplerContext) return null;
    const x = clamp(Math.floor(nx * state.samplerCanvas.width), 0, state.samplerCanvas.width - 1);
    const y = clamp(Math.floor(ny * state.samplerCanvas.height), 0, state.samplerCanvas.height - 1);
    const data = state.samplerContext.getImageData(x, y, 1, 1).data;
    if (data[3] < 20) return null;
    return {
      hex: rgbToHex(data[0], data[1], data[2]),
      alpha: data[3]
    };
  }

  /* ============================================================
     Color Region Finder
     ============================================================ */

  function resetRegionFinder() {
    state.region.token += 1;
    els.layer?.classList.remove('is-region-isolate');
    state.region.cache = null;
    state.region.maskCache.clear();
    state.region.detail = null;
    state.region.sourceValidity = null;
    state.region.sourceScan = null;
    state.region.overlayValidity = null;
    state.region.activeId = null;
    state.region.pinnedId = null;
    state.region.previewId = null;
    state.region.result = null;
    if (state.region.frame) cancelAnimationFrame(state.region.frame);
    state.region.frame = 0;
    if (els.regionOverlay) {
      els.regionOverlay.hidden = true;
      els.regionOverlay.classList.remove('is-visible');
      const context = els.regionOverlay.getContext('2d');
      if (context) context.clearRect(0, 0, els.regionOverlay.width, els.regionOverlay.height);
    }
    if (els.regionToolbar) els.regionToolbar.hidden = true;
    if (els.regionPanel) els.regionPanel.hidden = true;
    if (els.regionThumbs) els.regionThumbs.innerHTML = '';
    syncRegionRowState();
  }

  function regionThreshold() {
    // 0..100 映射到 OKLab 感知半径 0.024..0.120。
    // 默认档(50) = 0.072，正好是原先"拉到最满"才够用的那一档。
    return clamp(0.024 + (state.region.range / 100) * 0.096, 0.024, 0.120);
  }

  function regionPresetRange(preset) {
    if (preset === 'precise') return 25;
    if (preset === 'wide') return 78;
    return 50;
  }

  function* scanRegionSourceValidity(image, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(width, 2048);
    canvas.height = Math.min(height, 128);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.globalCompositeOperation = 'copy';
    let invalid = null;
    let invalidCount = 0;

    // 按原始像素分块读取，避免缩放混合 alpha，也避免申请原图大小的 RGBA 画布。
    for (let top = 0; top < height; top += canvas.height) {
      const rows = Math.min(canvas.height, height - top);
      for (let left = 0; left < width; left += canvas.width) {
        const cols = Math.min(canvas.width, width - left);
        context.drawImage(image, left, top, cols, rows, 0, 0, cols, rows);
        const { data } = context.getImageData(0, 0, cols, rows);
        for (let y = 0; y < rows; y += 1) {
          const sourceRow = (top + y) * width + left;
          const tileRow = y * cols;
          for (let x = 0; x < cols; x += 1) {
            if (data[(tileRow + x) * 4 + 3] >= REGION_MIN_ALPHA) continue;
            invalid ??= new Uint32Array(Math.ceil(width * height / 32));
            const index = sourceRow + x;
            invalid[index >>> 5] |= 1 << (index & 31);
            invalidCount += 1;
          }
        }
        yield;
      }
    }
    return { width, height, invalid, invalidCount };
  }

  function advanceRegionWork(iterator, deadline) {
    let step;
    do {
      step = iterator.next();
    } while (!step.done && (deadline === Infinity || performance.now() < deadline));
    return step;
  }

  function advanceRegionSourceScan(deadline) {
    state.region.sourceScan ??= scanRegionSourceValidity(els.preview, state.imageWidth, state.imageHeight);
    const step = advanceRegionWork(state.region.sourceScan, deadline);
    if (step.done) {
      state.region.sourceValidity = step.value;
      state.region.sourceScan = null;
    }
  }

  function ensureRegionSourceValidity() {
    if (!state.region.sourceValidity) advanceRegionSourceScan(Infinity);
    return state.region.sourceValidity;
  }

  function projectRegionValidity(source, width, height) {
    const validMask = new Uint8Array(width * height);
    if (source.invalidCount === source.width * source.height) return validMask;
    validMask.fill(1);
    if (!source.invalid) return validMask;

    // 任一原始无效像素只排除与其实际相交的目标格，不重复缩放二值掩膜。
    const clearRun = (first, last) => {
      const row = Math.floor(first / source.width);
      const left = Math.floor((first % source.width) * width / source.width);
      const right = Math.ceil(((last % source.width) + 1) * width / source.width);
      const top = Math.floor(row * height / source.height);
      const bottom = Math.ceil((row + 1) * height / source.height);
      for (let y = top; y < bottom; y += 1) {
        validMask.fill(0, y * width + left, y * width + right);
      }
    };

    let first = -1;
    let last = -2;
    for (let i = 0; i < source.invalid.length; i += 1) {
      let word = source.invalid[i];
      while (word) {
        const index = i * 32 + 31 - Math.clz32(word & -word);
        if (index !== last + 1 || index % source.width === 0) {
          if (first >= 0) clearRun(first, last);
          first = index;
        }
        last = index;
        word &= word - 1;
      }
    }
    if (first >= 0) clearRun(first, last);
    return validMask;
  }

  // 细节层只用于区域边缘的高分辨率采样，不参与聚类。
  function ensureDetailCache() {
    if (!els.preview || !els.preview.naturalWidth) return null;
    const key = `${state.imageUrl || state.imageName}|${state.imageWidth}x${state.imageHeight}`;
    if (state.region.detail && state.region.detail.key === key) return state.region.detail;
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(state.imageWidth, state.imageHeight));
    const width = Math.max(1, Math.round(state.imageWidth * scale));
    const height = Math.max(1, Math.round(state.imageHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(els.preview, 0, 0, width, height);
    const imageData = context.getImageData(0, 0, width, height);
    const validMask = projectRegionValidity(ensureRegionSourceValidity(), width, height);
    state.region.detail = { key, width, height, canvas, imageData, validMask };
    return state.region.detail;
  }

  function maskCoverage(mask, mw, mh, fx, fy) {
    const x = clamp(fx, 0, mw - 1);
    const y = clamp(fy, 0, mh - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(mw - 1, x0 + 1);
    const y1 = Math.min(mh - 1, y0 + 1);
    const tx = x - x0;
    const ty = y - y0;
    const a = mask[y0 * mw + x0];
    const b = mask[y0 * mw + x1];
    const c = mask[y1 * mw + x0];
    const d = mask[y1 * mw + x1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  function* ensureRegionCache() {
    if (!els.preview || !els.preview.naturalWidth) return null;
    const key = `${state.imageUrl || state.imageName}|${state.imageWidth}x${state.imageHeight}`;
    if (state.region.cache && state.region.cache.key === key) return state.region.cache;

    const maxSide = 900;
    const scale = Math.min(1, maxSide / Math.max(state.imageWidth, state.imageHeight));
    const width = Math.max(1, Math.round(state.imageWidth * scale));
    const height = Math.max(1, Math.round(state.imageHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(els.preview, 0, 0, width, height);
    const imageData = context.getImageData(0, 0, width, height);
    const data = imageData.data;
    const total = width * height;
    const lab = new Float32Array(total * 3);
    const validMask = projectRegionValidity(ensureRegionSourceValidity(), width, height);
    let valid = 0;
    for (let index = 0; index < total; index += 1) {
      if ((index & 16383) === 0) yield;
      const offset = index * 4;
      if (!validMask[index]) continue;
      valid += 1;
      const converted = rgbToOklab(data[offset], data[offset + 1], data[offset + 2]);
      lab[index * 3] = converted.L;
      lab[index * 3 + 1] = converted.a;
      lab[index * 3 + 2] = converted.b;
    }
    state.region.cache = { key, width, height, canvas, imageData, lab, validMask, valid };
    state.region.maskCache.clear();
    return state.region.cache;
  }

  function regionHueDistance(a, b) {
    return Math.abs(mod(a - b + 180, 360) - 180);
  }

  function buildRegionComponents(mask, width, height, valid, matched) {
    const total = width * height;
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    const minPixels = Math.max(3, Math.round(valid * state.region.minArea));
    const components = [];
    for (let start = 0; start < total; start += 1) {
      if (!mask[start] || visited[start]) continue;
      let top = 0;
      stack[top++] = start;
      visited[start] = 1;
      let count = 0;
      let minX = width;
      let minY = height;
      let maxX = 0;
      let maxY = 0;
      let sumX = 0;
      let sumY = 0;
      while (top) {
        const index = stack[--top];
        const x = index % width;
        const y = (index / width) | 0;
        count += 1;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const left = x > 0 && mask[index - 1] && !visited[index - 1];
        const right = x + 1 < width && mask[index + 1] && !visited[index + 1];
        const up = y > 0 && mask[index - width] && !visited[index - width];
        const down = y + 1 < height && mask[index + width] && !visited[index + width];
        if (left) { visited[index - 1] = 1; stack[top++] = index - 1; }
        if (right) { visited[index + 1] = 1; stack[top++] = index + 1; }
        if (up) { visited[index - width] = 1; stack[top++] = index - width; }
        if (down) { visited[index + width] = 1; stack[top++] = index + width; }
        if (x > 0 && y > 0 && mask[index - width - 1] && !visited[index - width - 1]) {
          visited[index - width - 1] = 1; stack[top++] = index - width - 1;
        }
        if (x + 1 < width && y > 0 && mask[index - width + 1] && !visited[index - width + 1]) {
          visited[index - width + 1] = 1; stack[top++] = index - width + 1;
        }
        if (x > 0 && y + 1 < height && mask[index + width - 1] && !visited[index + width - 1]) {
          visited[index + width - 1] = 1; stack[top++] = index + width - 1;
        }
        if (x + 1 < width && y + 1 < height && mask[index + width + 1] && !visited[index + width + 1]) {
          visited[index + width + 1] = 1; stack[top++] = index + width + 1;
        }
      }
      if (count >= minPixels) {
        components.push({
          count,
          x: minX,
          y: minY,
          w: maxX - minX + 1,
          h: maxY - minY + 1,
          cx: sumX / count,
          cy: sumY / count,
          share: matched ? count / matched : 0
        });
      }
    }
    components.sort((a, b) => b.count - a.count);
    return components;
  }

  // 3x3 形态学：erode 去孤立噪点，dilate 补小孔洞。
  // 只在分析分辨率上处理二值 mask，不触碰原图像素。
  function morphMask(mask, validMask, width, height, erode) {
    const out = mask.slice();
    for (let y = 1; y < height - 1; y += 1) {
      const row = y * width;
      for (let x = 1; x < width - 1; x += 1) {
        const i = row + x;
        if (!validMask[i]) continue;
        const neighbours = mask[i - 1] + mask[i + 1] + mask[i - width] + mask[i + width] + mask[i];
        if (erode) {
          // 透明边界不参与腐蚀判断，避免误删紧邻透明像素的匹配色。
          const validNeighbours = validMask[i - 1] + validMask[i + 1] + validMask[i - width] + validMask[i + width] + 1;
          out[i] = neighbours === validNeighbours ? 1 : 0;
        } else {
          out[i] = neighbours > 1 ? 1 : 0;
        }
      }
    }
    return out;
  }

  function* computeRegionResult(item) {
    const cache = yield* ensureRegionCache();
    if (!cache || !item) return null;
    const key = `${item.hex.toLowerCase()}|${state.region.range}|${state.region.minArea.toFixed(6)}`;
    if (state.region.maskCache.has(key)) return state.region.maskCache.get(key);

    const targetLch = item.lch || hexToOklch(item.hex);
    const rgb = hexToRgb(item.hex);
    const targetLab = rgbToOklab(rgb.r, rgb.g, rgb.b);
    const threshold = regionThreshold();
    const targetChroma = Math.sqrt(targetLab.a * targetLab.a + targetLab.b * targetLab.b);
    const targetHue = mod((Math.atan2(targetLab.b, targetLab.a) * 180) / Math.PI, 360);
    // 只有真正接近无彩色的目标才走中性分支（浅粉、浅米色不算）。
    const trulyNeutral = targetChroma < 0.013;
    const neutralChromaCap = 0.024 + threshold * 0.55;
    // 门控随档位放宽，但要封顶：否则放宽后浅色会重新串味。
    const hueLimit = Math.min(46, 24 + threshold * 215);
    const chromaAllowance = Math.min(0.05, 0.016 + threshold * 0.45);

    const matchLab = (L, a, b) => {
      const chroma = Math.sqrt(a * a + b * b);
      const dL = L - targetLab.L;
      const da = a - targetLab.a;
      const db = b - targetLab.b;
      const distance = Math.sqrt((dL * 0.82) ** 2 + da * da + db * db);

      if (trulyNeutral) {
        if (chroma > neutralChromaCap) return false;
        return distance <= threshold;
      }
      // 彩色目标：纯中性像素不参与，避免整片白/灰被吸进来
      if (chroma < 0.007) return false;
      if (Math.abs(chroma - targetChroma) > chromaAllowance) return false;
      const hue = mod((Math.atan2(b, a) * 180) / Math.PI, 360);
      if (regionHueDistance(hue, targetHue) > hueLimit) return false;
      return distance <= threshold;
    };

    // 1) 低分辨率预筛
    const { width: cw, height: ch, validMask } = cache;
    const total = cw * ch;
    const coarse = new Uint8Array(total);
    for (let index = 0; index < total; index += 1) {
      if ((index & 16383) === 0) yield;
      if (!validMask[index]) continue;
      const labIndex = index * 3;
      const L = cache.lab[labIndex];
      const a = cache.lab[labIndex + 1];
      const b = cache.lab[labIndex + 2];
      if (matchLab(L, a, b)) coarse[index] = 1;
    }

    // 2) 形态学：开运算去噪点、闭运算补孔洞
    yield;
    let shaped = morphMask(coarse, validMask, cw, ch, true);
    yield;
    shaped = morphMask(shaped, validMask, cw, ch, false);
    yield;
    shaped = morphMask(shaped, validMask, cw, ch, false);
    yield;
    shaped = morphMask(shaped, validMask, cw, ch, true);
    yield;
    let matched = 0;
    for (let i = 0; i < total; i += 1) matched += shaped[i];

    // 3) 精细采样：在边缘和粗层无效格内重算色差。
    const detail = ensureDetailCache();
    let fineMask = null;
    let fineWidth = 0;
    let fineHeight = 0;
    if (detail && matched > 0) {
      fineWidth = detail.width;
      fineHeight = detail.height;
      fineMask = new Uint8Array(fineWidth * fineHeight);
      const data = detail.imageData.data;
      const stepX = cw / fineWidth;
      const stepY = ch / fineHeight;
      for (let y = 0; y < fineHeight; y += 1) {
        if (y % 16 === 0) yield;
        const cy = clamp(Math.floor((y + 0.5) * stepY), 0, ch - 1);
        const rowBase = y * fineWidth;
        for (let x = 0; x < fineWidth; x += 1) {
          const cx = clamp(Math.floor((x + 0.5) * stepX), 0, cw - 1);
          const ci = cy * cw + cx;
          const fineIndex = rowBase + x;
          const di = fineIndex * 4;
          if (!detail.validMask[fineIndex] || (validMask[ci] && !shaped[ci])) continue;
          const interior = shaped[ci] && cx > 0 && cx < cw - 1 && cy > 0 && cy < ch - 1 &&
            shaped[ci - 1] && shaped[ci + 1] && shaped[ci - cw] && shaped[ci + cw];
          if (interior) {
            fineMask[fineIndex] = 1;
            continue;
          }
          const lab = rgbToOklab(data[di], data[di + 1], data[di + 2]);
          if (matchLab(lab.L, lab.a, lab.b)) fineMask[fineIndex] = 1;
        }
      }
    }

    yield;
    const result = {
      key,
      width: cache.width,
      height: cache.height,
      mask: shaped,
      fineMask,
      fineWidth,
      fineHeight,
      matched,
      valid: cache.valid,
      coverage: cache.valid ? matched / cache.valid : 0,
      components: buildRegionComponents(shaped, cache.width, cache.height, cache.valid, matched),
      threshold
    };
    if (state.region.maskCache.size > 36) state.region.maskCache.clear();
    state.region.maskCache.set(key, result);
    return result;
  }

  function regionThumbnail(cache, component) {
    const thumb = document.createElement('canvas');
    thumb.width = 84;
    thumb.height = 54;
    const context = thumb.getContext('2d');
    context.fillStyle = '#0b0c0f';
    context.fillRect(0, 0, thumb.width, thumb.height);
    const pad = Math.max(2, Math.round(Math.max(component.w, component.h) * 0.06));
    const sx = Math.max(0, component.x - pad);
    const sy = Math.max(0, component.y - pad);
    const sw = Math.min(cache.width - sx, component.w + pad * 2);
    const sh = Math.min(cache.height - sy, component.h + pad * 2);
    if (sw > 0 && sh > 0) {
      context.drawImage(cache.canvas, sx, sy, sw, sh, 0, 0, thumb.width, thumb.height);
    }
    return thumb.toDataURL('image/png');
  }

  function* renderRegionOverlay(result, item) {
    if (!els.regionOverlay || !result) return;
    if (!result.matched) {
      els.regionOverlay.hidden = true;
      els.regionOverlay.classList.remove('is-visible');
      els.layer.classList.remove('is-region-isolate');
      return;
    }
    const cache = state.region.cache;
    const canvas = els.regionOverlay;

    const mask = result.fineMask || result.mask;
    const mw = result.fineMask ? result.fineWidth : result.width;
    const mh = result.fineMask ? result.fineHeight : result.height;

    const shownWidth = Math.max(1, Math.round((els.layer && els.layer.clientWidth) || mw));
    const upscale = clamp(shownWidth / mw, 1, 1.3);
    const width = Math.min(1600, Math.max(1, Math.round(mw * upscale)));
    const height = Math.max(1, Math.round(mh * (width / mw)));
    const context = canvas.getContext('2d');
    const out = context.createImageData(width, height);
    const data = out.data;
    const source = cache.imageData.data;
    if (state.region.overlayValidity?.width !== width || state.region.overlayValidity.height !== height) {
      const validMask = projectRegionValidity(ensureRegionSourceValidity(), width, height);
      state.region.overlayValidity = { width, height, validMask };
    }
    const { validMask } = state.region.overlayValidity;
    const target = hexToRgb(item.hex);
    const isolate = state.region.mode === 'isolate';
    const grayscale = state.region.mode === 'mask';
    const stepX = mw / width;
    const stepY = mh / height;
    const cacheStepX = cache.width / width;
    const cacheStepY = cache.height / height;
    const EDGE = [255, 122, 69];
    const FEATHER = state.region.smooth;

    for (let y = 0; y < height; y += 1) {
      if (y % 16 === 0) yield;
      const fy = (y + 0.5) * stepY - 0.5;
      const cy = clamp(Math.floor((y + 0.5) * cacheStepY), 0, cache.height - 1);
      const cacheRow = cy * cache.width;
      const rowBase = y * width;
      for (let x = 0; x < width; x += 1) {
        const fx = (x + 0.5) * stepX - 0.5;
        const cx = clamp(Math.floor((x + 0.5) * cacheStepX), 0, cache.width - 1);
        const ci = cacheRow + cx;
        if (!validMask[rowBase + x]) continue;
        let cover = maskCoverage(mask, mw, mh, fx, fy);
        if (FEATHER > 0) {
          const spread = FEATHER;
          const s1 = maskCoverage(mask, mw, mh, fx + spread, fy);
          const s2 = maskCoverage(mask, mw, mh, fx - spread, fy);
          const s3 = maskCoverage(mask, mw, mh, fx, fy + spread);
          const s4 = maskCoverage(mask, mw, mh, fx, fy - spread);
          cover = (cover * 2 + s1 + s2 + s3 + s4) / 6;
        }
        const oi = (rowBase + x) * 4;

        const band = cover > 0.08 && cover < 0.92;

        if (isolate) {
          if (cover < 0.5) continue;
          const si = ci * 4;
          data[oi] = source[si];
          data[oi + 1] = source[si + 1];
          data[oi + 2] = source[si + 2];
          data[oi + 3] = 255;
          continue;
        }

        const si = ci * 4;
        if (cover >= 0.92) {
          if (grayscale) {
            data[oi] = target.r;
            data[oi + 1] = target.g;
            data[oi + 2] = target.b;
            data[oi + 3] = 255;
          }
          continue;
        }

        // 过渡带：橙线只铺在这一圈，宽度由羽化决定
        if (band) {
          const strength = clamp(1 - Math.abs(cover - 0.5) * 2, 0, 1);
          const mix = 0.35 + strength * 0.6;
          data[oi] = Math.round(source[si] * (1 - mix) + EDGE[0] * mix);
          data[oi + 1] = Math.round(source[si + 1] * (1 - mix) + EDGE[1] * mix);
          data[oi + 2] = Math.round(source[si + 2] * (1 - mix) + EDGE[2] * mix);
          data[oi + 3] = Math.round(strength * 235);
          continue;
        }

        if (grayscale) {
          const gray = source[si] * 0.2126 + source[si + 1] * 0.7152 + source[si + 2] * 0.0722;
          data[oi] = Math.round(gray * 0.9);
          data[oi + 1] = Math.round(gray * 0.9);
          data[oi + 2] = Math.round(gray * 0.9);
          data[oi + 3] = 230;
          continue;
        }

        const lum = source[si] * 0.2126 + source[si + 1] * 0.7152 + source[si + 2] * 0.0722;
        data[oi] = Math.round((source[si] * 0.5 + lum * 0.5) * 0.82);
        data[oi + 1] = Math.round((source[si + 1] * 0.5 + lum * 0.5) * 0.82);
        data[oi + 2] = Math.round((source[si + 2] * 0.5 + lum * 0.5) * 0.82);
        data[oi + 3] = 224;
      }
    }

    if (FEATHER !== state.region.smooth) return false;
    canvas.width = width;
    canvas.height = height;
    context.putImageData(out, 0, 0);
    els.layer.classList.toggle('is-region-isolate', isolate);
    canvas.hidden = false;
    canvas.classList.add('is-visible');
  }

  function syncRegionRowState() {
    if (!els.paletteList) return;
    $$('.extracted-row', els.paletteList).forEach((row) => {
      const selected = row.dataset.id === state.region.pinnedId;
      const preview = row.dataset.id === state.region.previewId;
      row.classList.toggle('is-region-selected', selected);
      row.classList.toggle('is-region-preview', preview && !selected);
      row.querySelector('.extracted-swatch')?.setAttribute('aria-pressed', String(selected));
    });
  }

  function regionItemById(id) {
    return state.items.find((entry) => entry.id === id) || null;
  }

  function renderRegionPanel(result, item) {
    if (!els.regionToolbar || !els.regionPanel) return;
    const thresholdLabel = state.region.preset === 'custom'
      ? '自定义'
      : state.region.preset === 'precise' ? '精确' : state.region.preset === 'wide' ? '宽泛' : '标准';
    els.regionToolbar.hidden = false;
    els.regionPanel.hidden = false;
    if (els.regionCurrentDot) els.regionCurrentDot.style.background = item.hex;
    if (els.regionCurrentHex) els.regionCurrentHex.textContent = item.hex.toUpperCase();
    if (els.regionTargetHex) els.regionTargetHex.textContent = item.hex.toUpperCase();
    if (els.regionTargetName) els.regionTargetName.textContent = colorName(item.lch || hexToOklch(item.hex));
    if (els.regionHeadDot) els.regionHeadDot.style.background = item.hex;
    if (els.regionHeadName) {
      els.regionHeadName.textContent = `${item.hex.toUpperCase()} · ${colorName(item.lch || hexToOklch(item.hex))}`;
    }
    const coverageText = `${(result.coverage * 100).toFixed(1)}%`;
    if (els.regionCoverage) els.regionCoverage.textContent = coverageText;
    if (els.regionCoverageDetail) els.regionCoverageDetail.textContent = coverageText;
    if (els.regionClusterShare) {
      els.regionClusterShare.textContent = item.share === null
        ? (item.source === 'manual' ? '手动' : '—')
        : `${(item.share * 100).toFixed(1)}%`;
    }
    if (els.regionCount) els.regionCount.textContent = String(result.components.length);
    if (els.regionCountDetail) els.regionCountDetail.textContent = String(result.components.length);
    if (els.regionPixelCount) {
      els.regionPixelCount.textContent = `${result.matched.toLocaleString()} / ${result.valid.toLocaleString()} 有效像素`;
    }
    if (els.regionEmpty) els.regionEmpty.hidden = result.matched > 0;
    if (els.regionThumbs) {
      const top = result.components.slice(0, 6);
      els.regionThumbs.innerHTML = top.map((region, index) => {
        const image = regionThumbnail(state.region.cache, region);
        return `<button class="region-thumb" type="button" data-region-index="${index}" title="定位区域 ${index + 1}">
          <img src="${image}" alt="">
          <span><b>区域 ${index + 1}</b><small>${(region.share * 100).toFixed(1)}% 匹配面积</small></span>
        </button>`;
      }).join('');
    }
    if (els.regionNote) {
      const extra = result.components.length > 6 ? ` · 仅显示前 6 个区域` : '';
      els.regionNote.textContent = `分析 ${result.width}×${result.height} · 匹配范围 ${thresholdLabel} · 含透明像素的采样格不计入${extra}`;
    }
    els.regionModes.forEach((button) => {
      const active = button.dataset.regionMode === state.region.mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    els.regionPresets.forEach((button) => {
      const active = button.dataset.regionPreset === state.region.preset;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (els.regionRange) els.regionRange.value = String(state.region.range);
    syncRegionRowState();
    syncRegionThumbState();
  }

  function scheduleRegionRedraw() {
    if (!state.region.activeId || !state.region.result) return;
    if (state.region.redrawTimer) window.clearTimeout(state.region.redrawTimer);
    state.region.redrawTimer = window.setTimeout(() => {
      state.region.redrawTimer = 0;
      const activeItem = regionItemById(state.region.activeId);
      if (activeItem && state.region.result) {
        advanceRegionWork(renderRegionOverlay(state.region.result, activeItem), Infinity);
      }
    }, 140);
  }

  function syncRegionThumbState() {
    if (!els.regionThumbs) return;
    $$('.region-thumb', els.regionThumbs).forEach((thumb) => {
      const active = Number(thumb.dataset.regionIndex) === state.region.focusIndex;
      thumb.classList.toggle('is-active', active);
    });
  }

  function setRegionDetails(open) {
    if (els.regionExpand) {
      els.regionExpand.setAttribute('aria-expanded', String(open));
      els.regionExpand.textContent = open ? '收起' : '详情';
    }
    if (els.regionDetails) els.regionDetails.hidden = !open;
  }

  async function refreshActiveRegion() {
    const token = ++state.region.token;
    const item = regionItemById(state.region.activeId);
    if (!item) {
      clearRegionSelection();
      return;
    }
    const work = updateRegionPreview(item);
    if (state.imageWidth * state.imageHeight <= 1600 * 1600) {
      advanceRegionWork(work, Infinity);
      return;
    }
    // Large images keep the same pixel operations, spread across tasks so the page can paint.
    state.region.result = null;
    if (!state.region.sourceScan && !state.region.sourceValidity && !document.hidden) {
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (token !== state.region.token) return;
    }
    let step;
    do {
      if (window.scheduler?.yield) await window.scheduler.yield();
      else await new Promise((resolve) => setTimeout(resolve, 0));
      if (token !== state.region.token) return;
      step = advanceRegionWork(work, performance.now() + 8);
    } while (!step.done);
  }

  function* updateRegionPreview(item) {
    if (!state.region.sourceValidity && state.imageWidth * state.imageHeight > 1600 * 1600) {
      do {
        advanceRegionSourceScan(performance.now() + 8);
        yield;
      } while (!state.region.sourceValidity);
    }
    const result = yield* computeRegionResult(item);
    if (!result) return;
    while ((yield* renderRegionOverlay(result, item)) === false) yield;
    state.region.result = result;
    renderRegionPanel(result, item);
  }

  function selectRegion(item, { pinned = false, preview = false } = {}) {
    if (!item) {
      clearRegionSelection();
      return;
    }
    if (state.region.activeId !== item.id) state.region.focusIndex = -1;
    state.region.activeId = item.id;
    state.region.previewId = preview ? item.id : null;
    if (pinned) {
      state.region.pinnedId = item.id;
      state.region.previewId = null;
    }
    refreshActiveRegion();
    syncRegionRowState();
  }

  function clearRegionSelection() {
    state.region.activeId = null;
    state.region.pinnedId = null;
    state.region.previewId = null;
    state.region.result = null;
    state.region.token += 1;
    if (els.regionOverlay) {
      els.regionOverlay.hidden = true;
      els.regionOverlay.classList.remove('is-visible');
    }
    if (els.layer) els.layer.classList.remove('is-region-isolate');
    if (els.regionToolbar) els.regionToolbar.hidden = true;
    if (els.regionPanel) els.regionPanel.hidden = true;
    if (els.regionThumbs) els.regionThumbs.innerHTML = '';
    state.region.focusIndex = -1;
    setRegionDetails(false);
    syncRegionRowState();
  }

  function restorePinnedRegion() {
    const item = regionItemById(state.region.pinnedId);
    if (item) selectRegion(item, { pinned: true });
    else clearRegionSelection();
  }

  function focusRegion(index) {
    const result = state.region.result;
    const cache = state.region.cache;
    if (!result || !cache || !result.components[index]) return;
    const region = result.components[index];
    const normW = region.w / cache.width;
    const normH = region.h / cache.height;
    const desired = clamp(Math.round(100 * 0.52 / Math.max(normW, normH, 0.02)), 140, 400);
    setZoom(desired);
    centerPreviewAt(region.cx / cache.width, region.cy / cache.height);
  }

  /* ============================================================
     Automatic extraction
     ============================================================ */

  function quantile(values, ratio) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[clamp(Math.floor(sorted.length * ratio), 0, sorted.length - 1)];
  }

  function isNearWhite(lch) {
    return lch.l >= 0.92 && lch.c <= 0.04;
  }

  function isNearBlack(lch) {
    return lch.l <= 0.12 && lch.c <= 0.045;
  }

  function collectAnalysisPixels(mode) {
    if (!els.preview || !els.preview.naturalWidth) {
      return { samples: [], stats: null };
    }
    const maxSide = 420;
    const scale = Math.min(1, maxSide / Math.max(els.preview.naturalWidth, els.preview.naturalHeight));
    const width = Math.max(1, Math.round(els.preview.naturalWidth * scale));
    const height = Math.max(1, Math.round(els.preview.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(els.preview, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height).data;
    const samples = [];
    let opaque = 0;
    let excludedWhite = 0;
    let excludedBlack = 0;
    const ignoreWhite = mode === 'ignore-white' || mode === 'ignore-both';
    const ignoreBlack = mode === 'ignore-black' || mode === 'ignore-both';
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4;
        if (data[index + 3] < 125) continue;
        opaque += 1;
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        const lab = rgbToOklab(r, g, b);
        const lch = {
          l: lab.L,
          c: Math.sqrt(lab.a * lab.a + lab.b * lab.b),
          h: mod((Math.atan2(lab.b, lab.a) * 180) / Math.PI, 360)
        };
        if (ignoreWhite && isNearWhite(lch)) {
          excludedWhite += 1;
          continue;
        }
        if (ignoreBlack && isNearBlack(lch)) {
          excludedBlack += 1;
          continue;
        }
        samples.push({ r, g, b, lab, lch });
      }
    }
    canvas.width = 1;
    canvas.height = 1;
    return {
      samples,
      stats: {
        width,
        height,
        total: width * height,
        opaque,
        kept: samples.length,
        excludedWhite,
        excludedBlack,
        mode
      }
    };
  }

  function nearestCentroid(point, centroids) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < centroids.length; i += 1) {
      const centroid = centroids[i];
      const distance = (point.L - centroid.L) ** 2 + (point.a - centroid.a) ** 2 + (point.b - centroid.b) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    return { index: bestIndex, distance: bestDistance };
  }

  function kmeans(samples, k, iterations = 12) {
    if (!samples.length) return [];
    const centroids = [];
    const first = samples[Math.floor(random() * samples.length)];
    centroids.push({ L: first.lab.L, a: first.lab.a, b: first.lab.b });
    while (centroids.length < k) {
      const distances = samples.map((sample) => nearestCentroid(sample.lab, centroids).distance);
      const total = distances.reduce((sum, value) => sum + value, 0);
      if (!total) break;
      let pick = random() * total;
      let index = 0;
      for (; index < distances.length; index += 1) {
        pick -= distances[index];
        if (pick <= 0) break;
      }
      const sample = samples[Math.min(index, samples.length - 1)];
      centroids.push({ L: sample.lab.L, a: sample.lab.a, b: sample.lab.b });
    }

    const assignments = new Int16Array(samples.length);
    for (let iteration = 0; iteration < iterations; iteration += 1) {
      const sums = centroids.map(() => ({ L: 0, a: 0, b: 0, count: 0 }));
      for (let i = 0; i < samples.length; i += 1) {
        const { index } = nearestCentroid(samples[i].lab, centroids);
        assignments[i] = index;
        const sum = sums[index];
        sum.L += samples[i].lab.L;
        sum.a += samples[i].lab.a;
        sum.b += samples[i].lab.b;
        sum.count += 1;
      }
      for (let i = 0; i < centroids.length; i += 1) {
        const sum = sums[i];
        if (sum.count) {
          centroids[i] = { L: sum.L / sum.count, a: sum.a / sum.count, b: sum.b / sum.count };
        } else {
          const farthest = samples[Math.floor(random() * samples.length)];
          centroids[i] = { L: farthest.lab.L, a: farthest.lab.a, b: farthest.lab.b };
        }
      }
    }

    const counts = new Array(centroids.length).fill(0);
    for (let i = 0; i < samples.length; i += 1) counts[assignments[i]] += 1;
    return centroids
      .map((centroid, index) => ({
        lab: centroid,
        share: counts[index] / samples.length,
        chroma: Math.sqrt(centroid.a * centroid.a + centroid.b * centroid.b),
        hue: mod((Math.atan2(centroid.b, centroid.a) * 180) / Math.PI, 360),
        hex: oklchToHex(centroid.L, Math.sqrt(centroid.a * centroid.a + centroid.b * centroid.b), mod((Math.atan2(centroid.b, centroid.a) * 180) / Math.PI, 360))
      }))
      .filter((cluster) => cluster.share > 0.0005)
      .sort((a, b) => b.share - a.share);
  }

  function isBlueGray({ c, h }) {
    // Near-neutral hues are unstable below this chroma floor.
    return c >= 0.01 && c < 0.03 && h >= 200 && h < 270;
  }

  function buildComposition(samples) {
    if (!samples.length) return [];
    const k = Math.min(32, samples.length);
    const raw = kmeans(samples, k, 14);
    const merged = [];
    raw.forEach((cluster) => {
      if (cluster.share < 0.0008) return;
      const blueGray = isBlueGray({ c: cluster.chroma, h: cluster.hue });
      const nearby = merged.find((entry) => (
        colorDistance(entry.lab, cluster.lab) < 0.035 &&
        isBlueGray({ c: entry.chroma, h: entry.hue }) === blueGray
      ));
      if (nearby) {
        nearby.share += cluster.share;
        nearby.accent = nearby.accent || cluster.accent;
        return;
      }
      merged.push({ ...cluster });
    });
    const total = merged.reduce((sum, cluster) => sum + cluster.share, 0) || 1;
    return merged
      .map((cluster, index) => ({
        ...cluster,
        id: `comp-${index}`,
        lch: { l: cluster.lab.L, c: cluster.chroma, h: cluster.hue },
        share: cluster.share / total
      }))
      .filter((cluster) => cluster.share > 0.0005)
      .sort((a, b) => b.share - a.share);
  }

  function neutralTone(lightness) {
    if (lightness >= 0.92) return 'white';
    if (lightness >= 0.82) return 'light';
    if (lightness >= 0.7) return 'light-mid';
    if (lightness >= 0.56) return 'mid';
    if (lightness >= 0.42) return 'mid-dark';
    if (lightness >= 0.26) return 'dark';
    if (lightness >= 0.14) return 'deep';
    return 'black';
  }

  function chromaTone(lightness) {
    if (lightness >= 0.68) return 'light';
    if (lightness < 0.36) return 'dark';
    return 'mid';
  }

  function buildColorGroups(composition) {
    if (!composition.length) return [];
    const groups = new Map();
    composition.forEach((cluster) => {
      const lch = cluster.lch;
      let key;
      let kind;
      let family;
      let tone;
      let hueBin = -1;
      if (isBlueGray(lch)) {
        kind = 'color';
        hueBin = hueBinIndex(lch.h);
        family = 'blue';
        tone = neutralTone(lch.l);
        key = `bg-${tone}`;
      } else if (lch.c < 0.03) {
        kind = 'neutral';
        tone = neutralTone(lch.l);
        family = 'neutral';
        key = `n-${tone}`;
      } else {
        kind = 'color';
        hueBin = hueBinIndex(lch.h);
        family = hueBin >= 0 ? HUE_BINS[hueBin].key : 'other';
        tone = chromaTone(lch.l);
        key = `c-${hueBin}-${tone}`;
      }
      if (!groups.has(key)) {
        groups.set(key, {
          id: `group-${key}`,
          key,
          kind,
          family,
          tone,
          hueBin,
          share: 0,
          L: 0,
          a: 0,
          b: 0,
          members: 0
        });
      }
      const group = groups.get(key);
      group.share += cluster.share;
      group.L += cluster.lab.L * cluster.share;
      group.a += cluster.lab.a * cluster.share;
      group.b += cluster.lab.b * cluster.share;
      group.members += 1;
    });
    return Array.from(groups.values())
      .map((group) => {
        const share = group.share || 1;
        const lab = { L: group.L / share, a: group.a / share, b: group.b / share };
        const chroma = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
        const hue = mod((Math.atan2(lab.b, lab.a) * 180) / Math.PI, 360);
        return {
          id: group.id,
          key: group.key,
          kind: group.kind,
          family: group.family,
          tone: group.tone,
          hueBin: group.hueBin,
          share: group.share,
          lab,
          lch: { l: lab.L, c: chroma, h: hue },
          chroma,
          hue,
          hex: oklchToHex(lab.L, chroma, hue),
          members: group.members
        };
      })
      .filter((group) => group.share > 0.0005)
      .sort((a, b) => b.share - a.share);
  }

  function buildAccentCandidates(samples, groups) {
    if (!samples.length) return [];
    const total = samples.length;
    const byBin = HUE_BINS.map(() => []);
    samples.forEach((sample) => {
      if (sample.lch.c < 0.045) return;
      const bin = hueBinIndex(sample.lch.h);
      if (bin >= 0) byBin[bin].push(sample);
    });
    const candidates = [];
    byBin.forEach((binSamples, bin) => {
      const binShare = binSamples.length / total;
      if (binShare < 0.002) return;
      const k = Math.min(3, Math.max(1, Math.round(binSamples.length / 180)));
      kmeans(binSamples, k, 10).forEach((cluster) => {
        const share = cluster.share * binShare;
        if (share < 0.002 || share > 0.2 || cluster.chroma < 0.06) return;
        if (groups.some((group) => colorDistance(group.lab, cluster.lab) < 0.075)) return;
        candidates.push({
          id: `accent-${bin}-${cluster.hex}`,
          key: `accent-${bin}-${cluster.hex}`,
          kind: 'color',
          family: HUE_BINS[bin].key,
          tone: chromaTone(cluster.lab.L),
          hueBin: bin,
          share,
          lab: cluster.lab,
          lch: { l: cluster.lab.L, c: cluster.chroma, h: cluster.hue },
          chroma: cluster.chroma,
          hue: cluster.hue,
          hex: cluster.hex,
          supplemental: true
        });
      });
    });
    return candidates.sort((a, b) => b.share - a.share);
  }
  function selectFaithful(groups, count) {
    const sorted = groups.slice().sort((a, b) => b.share - a.share);
    const chosen = [];
    const familyCounts = new Map();
    const add = (group) => {
      if (!group || chosen.length >= count) return false;
      if (group.share < 0.0015) return false;
      if (chosen.some((entry) => colorDistance(entry.lab, group.lab) < 0.025)) return false;
      chosen.push(group);
      return true;
    };
    sorted.forEach((group) => {
      if (chosen.length >= count) return;
      if (group.kind === 'color') {
        const familyCount = familyCounts.get(group.family) || 0;
        if (familyCount >= 2) return;
        if (!add(group)) return;
        familyCounts.set(group.family, familyCount + 1);
        return;
      }
      add(group);
    });
    sorted.forEach((group) => {
      if (chosen.length < count) add(group);
    });
    return chosen.sort((a, b) => b.share - a.share);
  }

  function selectBalanced(groups, count) {
    const remaining = groups
      .filter((group) => group.share >= 0.0015)
      .sort((a, b) => b.share - a.share);
    if (!count || !remaining.length) return [];

    const chosen = [remaining.shift()];
    while (chosen.length < count) {
      let bestIndex = -1;
      let bestScore = 0;
      remaining.forEach((group, index) => {
        if (chosen.some((entry) => colorDistance(entry.lab, group.lab) < 0.025)) return;
        const distance = Math.min(...chosen.map((entry) => Math.hypot(
          (entry.lab.L - group.lab.L) * 0.33,
          entry.lab.a - group.lab.a,
          entry.lab.b - group.lab.b
        )));
        // Downweight lightness so several shades of one hue do not crowd out other colors.
        // Cap the distance so tiny outliers cannot win on color difference alone.
        const score = Math.sqrt(group.share) * Math.min(distance, 0.32);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      });
      if (bestIndex < 0) break;
      chosen.push(remaining.splice(bestIndex, 1)[0]);
    }
    return chosen.sort((a, b) => b.share - a.share);
  }

  function selectPaletteFromComposition(groups, analysis, count, strategy = state.strategy) {
    if (!groups.length) return [];
    return strategy === 'faithful'
      ? selectFaithful(groups, count)
      : selectBalanced(groups, count);
  }
  function findAccentClusters(samples, mainClusters, count) {
    if (!samples.length || !mainClusters.length) return [];
    const mainCentroids = mainClusters.slice(0, 12).map((cluster) => cluster.lab);
    const chromas = samples.map((sample) => sample.lch.c);
    const threshold = Math.max(0.055, quantile(chromas, 0.62));
    const accentSamples = samples.filter((sample) => {
      const nearest = Math.min(...mainCentroids.map((centroid) => colorDistance(sample.lab, centroid)));
      return sample.lch.c >= threshold || (sample.lch.c >= 0.04 && nearest >= 0.13);
    });
    if (accentSamples.length < 24) return [];
    const k = Math.min(8, Math.max(3, Math.ceil(count / 2) + 1));
    const factor = accentSamples.length / samples.length;
    return kmeans(accentSamples, k, 10)
      .map((cluster) => {
        const isolation = Math.min(...mainCentroids.map((centroid) => colorDistance(cluster.lab, centroid)));
        return {
          ...cluster,
          share: cluster.share * factor,
          accent: true,
          isolation
        };
      })
      .filter((cluster) => cluster.share >= 0.004 && cluster.chroma >= 0.04)
      .sort((a, b) => {
        const scoreA = a.chroma * (0.45 + a.isolation) * Math.sqrt(a.share);
        const scoreB = b.chroma * (0.45 + b.isolation) * Math.sqrt(b.share);
        return scoreB - scoreA;
      });
  }

  function representativeForHueBin(samples, bin) {
    const matches = samples
      .filter((sample) => sample.lch.c > 0.04 && hueBinIndex(sample.lch.h) === bin.index)
      .sort((a, b) => b.lch.c - a.lch.c)
      .slice(0, 240);
    if (!matches.length) return null;
    const total = matches.length;
    const lab = matches.reduce((sum, sample) => ({
      L: sum.L + sample.lab.L,
      a: sum.a + sample.lab.a,
      b: sum.b + sample.lab.b
    }), { L: 0, a: 0, b: 0 });
    lab.L /= total;
    lab.a /= total;
    lab.b /= total;
    const chroma = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    const hue = mod((Math.atan2(lab.b, lab.a) * 180) / Math.PI, 360);
    return {
      lab,
      share: total / samples.length,
      chroma,
      hue,
      hex: oklchToHex(lab.L, chroma, hue),
      accent: true,
      source: 'hue'
    };
  }

  function selectPalette(mainClusters, accentClusters, count, analysis, samples) {
    const merged = [];
    const mergeCandidate = (cluster, isAccent) => {
      const nearby = merged.find((candidate) => colorDistance(candidate.lab, cluster.lab) < 0.04);
      if (nearby) {
        nearby.accent = nearby.accent || isAccent;
        nearby.isolation = Math.max(nearby.isolation || 0, cluster.isolation || 0);
        if (isAccent) nearby.accentShare = Math.max(nearby.accentShare || 0, cluster.share);
        return;
      }
      merged.push({
        ...cluster,
        accent: isAccent,
        source: isAccent ? 'accent' : 'main'
      });
    };
    mainClusters.forEach((cluster) => mergeCandidate(cluster, false));
    accentClusters.forEach((cluster) => mergeCandidate(cluster, true));

    const chosen = [];
    const add = (cluster, threshold = 0.04) => {
      if (!cluster || chosen.length >= count) return false;
      if (chosen.some((candidate) => colorDistance(candidate.lab, cluster.lab) < threshold)) return false;
      chosen.push(cluster);
      return true;
    };
    const rankedByShare = merged.slice().sort((a, b) => b.share - a.share);
    add(rankedByShare[0], 0);

    const accentQuota = Math.min(2, Math.max(1, Math.floor(count / 2)));
    const accentBins = new Set();
    merged
      .filter((cluster) => cluster.accent)
      .sort((a, b) => {
        const scoreA = a.chroma * (0.45 + (a.isolation || 0)) * Math.sqrt(a.share);
        const scoreB = b.chroma * (0.45 + (b.isolation || 0)) * Math.sqrt(b.share);
        return scoreB - scoreA;
      })
      .forEach((cluster) => {
        if (accentBins.size >= accentQuota) return;
        const bin = hueBinIndex(cluster.hue);
        if (bin < 0 || accentBins.has(bin)) return;
        if (add(cluster)) accentBins.add(bin);
      });

    const binKey = (cluster) => {
      if (cluster.chroma < 0.035) return 'neutral';
      if (cluster.hue >= 250 && cluster.hue < 345) return 'violet';
      return hueBinIndex(cluster.hue);
    };
    const binLimit = (key) => (key === 'neutral' ? 4 : 2);
    merged
      .slice()
      .sort((a, b) => b.share - a.share)
      .forEach((cluster) => {
        const key = binKey(cluster);
        const inBin = chosen.filter((entry) => binKey(entry) === key).length;
        if (inBin >= binLimit(key)) return;
        if (add(cluster)) return;
      });

    if (analysis) {
      const dominantBins = analysis.hueBins
        .map((bin, index) => ({ ...bin, index }))
        .filter((bin) => bin.share >= 0.07)
        .sort((a, b) => b.share - a.share);
      dominantBins.forEach((bin) => {
        const represented = chosen.some((cluster) => (
          cluster.chroma > 0.035 && hueBinIndex(cluster.hue) === bin.index
        ));
        if (represented) return;
        const candidate = merged
          .filter((cluster) => hueBinIndex(cluster.hue) === bin.index && cluster.chroma > 0.04)
          .sort((a, b) => (b.share * (1 + b.chroma)) - (a.share * (1 + a.chroma)))[0] ||
          representativeForHueBin(samples, bin);
        if (!candidate) return;
        if (chosen.some((cluster) => colorDistance(cluster.lab, candidate.lab) < 0.001)) return;
        if (chosen.length < count) {
          add(candidate);
          return;
        }
        let replaceIndex = -1;
        let lowestShare = Infinity;
        chosen.forEach((cluster, index) => {
          if (index === 0) return;
          const clusterBin = hueBinIndex(cluster.hue);
          const sameBinCount = chosen.filter((entry) => hueBinIndex(entry.hue) === clusterBin).length;
          const isCoveredDominant = dominantBins.some((entry) => entry.index === clusterBin && sameBinCount <= 1);
          if (isCoveredDominant) return;
          if (cluster.share < lowestShare) {
            lowestShare = cluster.share;
            replaceIndex = index;
          }
        });
        if (replaceIndex >= 0) chosen.splice(replaceIndex, 1, candidate);
      });

      const accentHueBins = analysis.hueBins
        .map((bin, index) => ({ ...bin, index }))
        .filter((bin) => bin.share >= 0.02 && bin.share < 0.07)
        .sort((a, b) => b.share - a.share);
      for (const bin of accentHueBins) {
        const represented = chosen.some((cluster) => (
          cluster.chroma > 0.03 && hueBinIndex(cluster.hue) === bin.index
        ));
        if (represented) continue;
        const candidate = merged
          .filter((cluster) => hueBinIndex(cluster.hue) === bin.index && cluster.chroma > 0.03)
          .sort((a, b) => (b.share * (1 + b.chroma)) - (a.share * (1 + a.chroma)))[0] ||
          representativeForHueBin(samples, bin);
        if (!candidate || candidate.chroma < 0.03) continue;
        if (chosen.length < count) {
          add(candidate);
          break;
        }
        const neutralIndex = chosen
          .map((cluster, index) => ({ cluster, index }))
          .filter(({ cluster }) => cluster.chroma < 0.035)
          .sort((a, b) => a.cluster.share - b.cluster.share)[0];
        if (neutralIndex) {
          chosen.splice(neutralIndex.index, 1, candidate);
          break;
        }
      }

      const hasWarm = chosen.some((cluster) => (
        cluster.chroma > 0.035 && (cluster.hue < 90 || cluster.hue >= 330)
      ));
      if (!hasWarm) {
        const warmBins = analysis.hueBins
          .map((bin, index) => ({ ...bin, index }))
          .filter((bin) => (bin.key === 'yellow' || bin.key === 'orange') && bin.share >= 0.015);
        const warmBin = warmBins.find((bin) => bin.key === 'yellow') ||
          warmBins.sort((a, b) => b.share - a.share)[0];
        if (warmBin) {
          const candidate = merged
            .filter((cluster) => hueBinIndex(cluster.hue) === warmBin.index && cluster.chroma > 0.03)
            .sort((a, b) => (b.share * (1 + b.chroma)) - (a.share * (1 + a.chroma)))[0] ||
            representativeForHueBin(samples, warmBin);
          if (candidate && candidate.chroma > 0.03) {
            if (chosen.length < count) {
              add(candidate);
            } else {
              const replace = chosen
                .map((cluster, index) => ({ cluster, index }))
                .filter(({ index }) => index !== 0)
                .sort((a, b) => a.cluster.share - b.cluster.share)[0];
              if (replace) chosen.splice(replace.index, 1, candidate);
            }
          }
        }
      }
    }
    return chosen.sort((a, b) => b.share - a.share);
  }

  function assignCandidateRoles(items) {
    items.forEach((item) => {
      if (item.source === 'manual') item.role = '手动';
      else if (item.locked) item.role = '锁定';
      else item.role = '';
    });
    const auto = items
      .filter((item) => item.source === 'auto' && item.share > 0)
      .sort((a, b) => b.share - a.share);
    if (!auto.length) return;
    const isColored = (item) => (
      item.kind === 'color' && (item.lch.c >= 0.03 || isBlueGray(item.lch))
    );
    const neutral = auto.filter((item) => !isColored(item));
    const colored = auto.filter(isColored);

    const background = neutral.find((item) => item.share >= 0.15) || null;
    if (background) background.role = '背景色候选';

    const main = colored.find((item) => item !== background) || null;
    if (main) main.role = '主色候选';

    const support = colored.find((item) => (
      item !== main &&
      item !== background &&
      item.family !== (main && main.family) &&
      item.share >= 0.015
    )) || colored.find((item) => (
      item !== main &&
      item !== background &&
      item.tone !== (main && main.tone) &&
      item.share >= 0.015
    ));
    if (support) support.role = '辅助色候选';

    const accent = colored
      .filter((item) => item !== main && item !== support && item !== background)
      .sort((a, b) => (b.lch.c * Math.sqrt(b.share)) - (a.lch.c * Math.sqrt(a.share)))[0];
    if (accent) accent.role = '点缀色候选';

    neutral.forEach((item) => {
      if (item !== background && item !== main && item !== support && !item.role) {
        item.role = '中性色';
      }
    });
  }

  function buildAnalysis(samples) {
    const total = samples.length || 1;
    const hueCounts = HUE_BINS.map(() => 0);
    let neutral = 0;
    let warm = 0;
    let cool = 0;
    let neutralTemp = 0;
    let lowLight = 0;
    let midLight = 0;
    let highLight = 0;
    let lowSat = 0;
    let midSat = 0;
    let highSat = 0;
    samples.forEach((sample) => {
      const { l, c, h } = sample.lch;
      if (c < 0.022) {
        neutral += 1;
        neutralTemp += 1;
      } else {
        const index = hueBinIndex(h);
        if (index >= 0) hueCounts[index] += 1;
        if (h < 110 || h >= 340) warm += 1;
        else cool += 1;
      }
      if (l < 0.35) lowLight += 1;
      else if (l > 0.65) highLight += 1;
      else midLight += 1;
      if (c < 0.07) lowSat += 1;
      else if (c > 0.16) highSat += 1;
      else midSat += 1;
    });
    return {
      total,
      hueBins: HUE_BINS.map((bin, index) => ({
        ...bin,
        share: hueCounts[index] / total
      })),
      neutral: neutral / total,
      warm: warm / total,
      cool: cool / total,
      neutralTemp: neutralTemp / total,
      light: {
        low: lowLight / total,
        mid: midLight / total,
        high: highLight / total
      },
      saturation: {
        low: lowSat / total,
        mid: midSat / total,
        high: highSat / total
      },
      richness: HUE_BINS.filter((bin, index) => hueCounts[index] / total >= 0.03).length
    };
  }

  function computeContrast(items) {
    const auto = items.filter((item) => item.source === 'auto' && item.share > 0);
    if (auto.length < 2) return { lightRange: 0, hueSpread: 0 };
    const lightness = auto.map((item) => item.lch.l);
    const chromatic = auto.filter((item) => item.lch.c > 0.035);
    let hueSpread = 0;
    for (let i = 0; i < chromatic.length; i += 1) {
      for (let j = i + 1; j < chromatic.length; j += 1) {
        const diff = Math.abs(chromatic[i].lch.h - chromatic[j].lch.h);
        hueSpread = Math.max(hueSpread, Math.min(diff, 360 - diff));
      }
    }
    return {
      lightRange: Math.max(...lightness) - Math.min(...lightness),
      hueSpread
    };
  }

  function buildSummary(analysis, contrast, items) {
    if (!analysis) return '上传图片后生成。';
    const topHues = analysis.hueBins
      .filter((bin) => bin.share >= 0.04)
      .sort((a, b) => b.share - a.share);
    const temp = analysis.neutralTemp > 0.56
      ? '整体以中性色为底'
      : analysis.warm > analysis.cool * 1.18
        ? '整体偏暖'
        : analysis.cool > analysis.warm * 1.18
          ? '整体偏冷'
          : '冷暖相对平衡';
    const parts = [temp];
    if (topHues.length >= 2) {
      parts.push(`${topHues[0].label}色与${topHues[1].label}色构成主要色彩关系`);
    } else if (topHues.length === 1) {
      parts.push(`${topHues[0].label}色是最主要的色相方向`);
    } else {
      parts.push('主要色彩集中在低彩度中性色');
    }
    if (analysis.light.high > 0.55) parts.push('整体明度偏高');
    else if (analysis.light.low > 0.55) parts.push('整体明度偏低');
    else parts.push('明度分布相对均衡');
    if (analysis.saturation.high > 0.45) parts.push('彩度偏高');
    else if (analysis.saturation.low > 0.55) parts.push('整体低彩度');
    else parts.push('饱和度适中');
    const lightContrast = contrast.lightRange > 0.5 ? '较强' : contrast.lightRange > 0.28 ? '适中' : '较弱';
    const hueContrast = contrast.hueSpread > 80 ? '较强' : contrast.hueSpread > 35 ? '适中' : '较弱';
    parts.push(`自动提取的代表色的明度对比${lightContrast}，色相对比${hueContrast}`);
    return `${parts.join('；')}。`;
  }

  function rebuildPaletteFromComposition() {
    if (!state.composition.length || !state.analysis) return;
    const selected = selectPaletteFromComposition(state.groups, state.analysis, state.autoCount, state.strategy);
    const preserved = state.items.filter((item) => item.source === 'manual' || item.locked);
    const autoItems = selected.map((cluster, index) => {
      const details = colorDetails(cluster.hex);
      return {
        id: `auto-${Date.now().toString(36)}-${index}`,
        source: 'auto',
        hex: details.hex,
        lch: details.lch,
        share: cluster.share,
        kind: cluster.kind,
        family: cluster.family,
        tone: cluster.tone,
        groupKey: cluster.key,
        supplemental: Boolean(cluster.supplemental),
        accent: cluster.kind === 'color' && cluster.chroma >= 0.08,
        isolation: 0,
        locked: false,
        role: '',
        pick: null
      };
    });
    preserved.forEach((item) => {
      if (item.source === 'manual') {
        autoItems.push(item);
        return;
      }
      const nearbyIndex = autoItems.findIndex((entry) => colorDistance(hexToLab(entry.hex), hexToLab(item.hex)) < 0.04);
      const nearbyShare = nearbyIndex >= 0 ? autoItems[nearbyIndex].share : null;
      if (nearbyIndex >= 0) autoItems.splice(nearbyIndex, 1);
      autoItems.push({
        ...item,
        share: nearbyShare,
        locked: true,
        pick: item.pick || null
      });
    });
    state.items = autoItems;
    assignCandidateRoles(state.items);
    renderPalette();
  }

  function extractAuto({ force = false } = {}) {
    if (!els.preview || !state.imageWidth) return;
    const compositionKey = `${state.imageName}|${state.imageWidth}x${state.imageHeight}|${state.backgroundMode}`;
    const needsAnalysis = !state.composition.length || compositionKey !== state.compositionKey;
    if (needsAnalysis) {
      setStatus('正在分析图片中的色彩构成…');
      let seed = 2166136261;
      for (const char of compositionKey) seed = Math.imul(seed ^ char.codePointAt(0), 16777619);
      seedRandom(seed);
      const { samples, stats } = collectAnalysisPixels(state.backgroundMode);
      state.stats = stats;
      if (!samples.length) {
        setStatus('当前过滤条件下没有可用的有效像素，请尝试保留背景或更换图片。');
        showToast('没有可提取的颜色');
        state.analysis = null;
        state.composition = [];
        state.groups = [];
        state.accentCandidates = [];
        state.compositionKey = '';
        state.compositionDisplay = [];
        state.items = state.items.filter((item) => item.source === 'manual' || item.locked);
        renderPalette();
        return;
      }
      state.analysis = buildAnalysis(samples);
      state.composition = buildComposition(samples);
      state.groups = buildColorGroups(state.composition);
      state.compositionKey = compositionKey;
    }
    if (force || needsAnalysis) {
      state.compositionDisplay = [];
      state.activeComposition = -1;
      state.pinnedComposition = -1;
      state.sortMode = 'share';
      if (els.sort) els.sort.value = 'share';
    }
    setStatus('');
    rebuildPaletteFromComposition();
  }

  /* ============================================================
     Palette rendering
     ============================================================ */

  function visibleItems() {
    const copy = state.items.slice();
    if (state.sortMode === 'manual') return copy;
    if (state.sortMode === 'light') {
      return copy.sort((a, b) => b.lch.l - a.lch.l);
    }
    if (state.sortMode === 'hue') {
      return copy.sort((a, b) => {
        const ah = a.lch.c < 0.015 ? 999 : a.lch.h;
        const bh = b.lch.c < 0.015 ? 999 : b.lch.h;
        return ah - bh;
      });
    }
    if (state.sortMode === 'sat') {
      return copy.sort((a, b) => b.lch.c - a.lch.c);
    }
    return copy.sort((a, b) => {
      if (a.share === null && b.share === null) return 0;
      if (a.share === null) return 1;
      if (b.share === null) return -1;
      return b.share - a.share;
    });
  }

  function backgroundModeLabel(mode) {
    if (mode === 'ignore-white') return '忽略近白背景';
    if (mode === 'ignore-black') return '忽略近黑背景';
    if (mode === 'ignore-both') return '忽略近白与近黑';
    return '保留背景';
  }

  function colorName(lch) {
    const { l, c, h } = lch;
    if (isBlueGray(lch)) return l < 0.42 ? '深蓝灰' : '蓝灰';
    if (c < 0.024) {
      if (l >= 0.94) return '象牙白';
      if (l >= 0.8) return '浅灰';
      if (l <= 0.16) return '墨黑';
      if (l < 0.38) return '深灰';
      if (l < 0.62) return '中性灰';
      return '浅灰';
    }
    let name;
    if (h < 28 || h >= 340) name = '莓红';
    else if (h < 60) name = l < 0.45 ? '陶土棕' : '蜜桃橙';
    else if (h < 85) name = l > 0.7 ? '香槟金' : '暖金';
    else if (h < 110) name = l > 0.86 ? '浅金' : '金黄';
    else if (h < 155) name = l > 0.75 ? '浅草绿' : '森林绿';
    else if (h < 200) name = l > 0.8 ? '浅青绿' : '青绿';
    else if (h < 235) name = '雾蓝';
    else if (h < 270) name = '深海蓝';
    else if (h < 320) name = l >= 0.58 ? '薰衣草紫' : '紫罗兰';
    else if (h < 340) name = l >= 0.58 && c <= 0.18 ? '薰衣草紫' : '莓紫';
    else name = '玫瑰粉';
    if (l < 0.3) return `深${name}`;
    if (l > 0.8 && !/紫|金|浅/.test(name)) return `浅${name}`;
    if (c > 0.2) return `鲜${name}`;
    return name;
  }

  function renderScope() {
    if (!els.analysisScope) return;
    if (!state.stats) {
      els.analysisScope.textContent = '统计口径：—';
      return;
    }
    const { kept, opaque, excludedWhite, excludedBlack } = state.stats;
    const excluded = (excludedWhite || 0) + (excludedBlack || 0);
    const ratio = opaque ? (kept / opaque) * 100 : 0;
    els.analysisScope.textContent = `${backgroundModeLabel(state.backgroundMode)} · 有效 ${kept.toLocaleString()} · 已排除 ${excluded.toLocaleString()} · 非透明 ${opaque.toLocaleString()}（有效 ${ratio.toFixed(1)}%）`;
  }

  function compositionDisplayData() {
    if (!state.groups.length) return [];
    const limit = 16;
    const chosen = [];
    const add = (group) => {
      if (!group || chosen.length >= limit) return false;
      if (group.share < 0.0015) return false;
      if (chosen.some((entry) => entry.key === group.key)) return false;
      if (chosen.some((entry) => colorDistance(entry.lab, group.lab) < 0.018)) return false;
      chosen.push({ ...group });
      return true;
    };
    const sorted = state.groups.slice().sort((a, b) => b.share - a.share);
    sorted.slice(0, 8).forEach((group) => add(group));

    const neutralMacro = new Map();
    sorted.filter((group) => group.kind === 'neutral').forEach((group) => {
      const macro = group.lch.l >= 0.68 ? 'light' : group.lch.l < 0.38 ? 'dark' : 'mid';
      if (group.share < 0.002) return;
      if (!neutralMacro.has(macro) || group.share > neutralMacro.get(macro).share) {
        neutralMacro.set(macro, group);
      }
    });
    Array.from(neutralMacro.values()).forEach((group) => add(group));

    const familyTop = new Map();
    sorted.filter((group) => group.kind === 'color').forEach((group) => {
      if (group.share < 0.002) return;
      if (!familyTop.has(group.family) || group.share > familyTop.get(group.family).share) {
        familyTop.set(group.family, group);
      }
    });
    Array.from(familyTop.values()).forEach((group) => add(group));

    sorted.forEach((group) => {
      if (chosen.length < limit) add(group);
    });

    chosen.sort((a, b) => b.share - a.share);
    const totalTop = chosen.reduce((sum, group) => sum + group.share, 0);
    const rest = Math.max(0, 1 - totalTop);
    if (rest > 0.004) {
      chosen.push({
        id: 'composition-other',
        hex: '#6f7078',
        share: rest,
        chroma: 0,
        hue: 0,
        lch: { l: 0.48, c: 0, h: 0 },
        kind: 'other',
        key: 'other'
      });
    }
    const total = chosen.reduce((sum, group) => sum + group.share, 0) || 1;
    const normalized = chosen.map((group) => ({ ...group, share: group.share / total }));
    const percents = normalized.map((group) => Math.round(group.share * 1000) / 10);
    const diff = Math.round((100 - percents.reduce((sum, value) => sum + value, 0)) * 10) / 10;
    if (percents.length) percents[percents.length - 1] = Math.round((percents[percents.length - 1] + diff) * 10) / 10;
    return normalized.map((group, index) => ({ ...group, percent: percents[index] }));
  }
  function donutCenterDefault() {
    if (els.donutCenterValue) els.donutCenterValue.textContent = '100%';
    if (els.donutCenterLabel) els.donutCenterLabel.textContent = '有效像素';
    if (els.donutCenterDetail) els.donutCenterDetail.textContent = '完整色彩构成';
  }

  function setCompositionActive(index, pinned = false) {
    const segments = state.compositionDisplay;
    if (pinned) state.pinnedComposition = index;
    if (index < 0 || !segments[index]) {
      state.activeComposition = -1;
      state.pinnedComposition = -1;
      els.compositionDonut.classList.remove('has-active');
      $$('.donut-segment', els.compositionDonut).forEach((segment) => {
        segment.classList.remove('is-active', 'is-selected');
      });
      $$('.composition-legend-item', els.compositionLegend).forEach((item) => {
        item.classList.remove('is-active', 'is-selected');
      });
      $$('.extracted-row').forEach((row) => row.classList.remove('is-highlighted'));
      donutCenterDefault();
      return;
    }
    state.activeComposition = index;
    els.compositionDonut.classList.add('has-active');
    const segment = segments[index];
    const isOther = segment.kind === 'other';
    const name = isOther ? '其他颜色' : colorName(segment.lch);
    $$('.donut-segment', els.compositionDonut).forEach((entry) => {
      const entryIndex = Number(entry.dataset.compIndex);
      entry.classList.toggle('is-active', entryIndex === index);
      entry.classList.toggle('is-selected', pinned && entryIndex === index);
    });
    $$('.composition-legend-item', els.compositionLegend).forEach((entry) => {
      const entryIndex = Number(entry.dataset.compIndex);
      entry.classList.toggle('is-active', entryIndex === index);
      entry.classList.toggle('is-selected', pinned && entryIndex === index);
    });
    $$('.extracted-row').forEach((row) => {
      row.classList.toggle('is-highlighted', !isOther && normalizeHex(row.dataset.hex) === segment.hex);
    });
    if (els.donutCenterValue) els.donutCenterValue.textContent = `${(segment.percent ?? segment.share * 100).toFixed(1)}%`;
    if (els.donutCenterLabel) els.donutCenterLabel.textContent = name;
    if (els.donutCenterDetail) els.donutCenterDetail.textContent = isOther ? '剩余有效像素' : segment.hex.toUpperCase();
  }

  function bindCompositionInteraction(element) {
    if (!element) return;
    element.addEventListener('pointerover', (event) => {
      const target = event.target.closest('[data-comp-index]');
      if (!target || state.pinnedComposition >= 0) return;
      setCompositionActive(Number(target.dataset.compIndex));
    });
    element.addEventListener('pointerout', (event) => {
      if (state.pinnedComposition >= 0) return;
      const related = event.relatedTarget;
      if (related && element.contains(related)) return;
      setCompositionActive(-1);
    });
    element.addEventListener('click', (event) => {
      const target = event.target.closest('[data-comp-index]');
      if (!target) return;
      const index = Number(target.dataset.compIndex);
      if (state.pinnedComposition === index) setCompositionActive(-1);
      else setCompositionActive(index, true);
    });
    element.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target.closest('[data-comp-index]');
      if (!target) return;
      event.preventDefault();
      const index = Number(target.dataset.compIndex);
      if (state.pinnedComposition === index) setCompositionActive(-1);
      else setCompositionActive(index, true);
    });
  }

  function renderComposition() {
    if (!els.compositionDonut || !els.compositionLegend) return;
    const segments = compositionDisplayData();
    state.compositionDisplay = segments;
    if (!segments.length) {
      els.compositionDonut.innerHTML = '';
      els.compositionDonut.classList.remove('has-active');
      els.compositionLegend.innerHTML = '';
      if (els.compositionMeta) els.compositionMeta.textContent = '';
      donutCenterDefault();
      return;
    }
    const radius = 82;
    const circumference = 2 * Math.PI * radius;
    const gap = 0.7;
    let offset = 0;
    const circles = segments.map((segment, index) => {
      const share = segment.share * 100;
      const visible = Math.max(0.15, share - gap);
      const dash = (visible / 100) * circumference;
      const remainder = Math.max(0, circumference - dash);
      const dashOffset = -(offset / 100) * circumference;
      offset += share;
      const label = segment.kind === 'other' ? '其他' : colorName(segment.lch);
      return `<circle class="donut-segment${segment.kind === 'other' ? ' is-other' : ''}" cx="110" cy="110" r="${radius}" fill="none" stroke="${segment.hex}" stroke-width="23" stroke-linecap="butt" stroke-dasharray="${dash.toFixed(2)} ${remainder.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 110 110)" data-comp-index="${index}" tabindex="0" role="button" aria-label="${label} ${segment.hex.toUpperCase()} ${(segment.percent ?? share).toFixed(1)}%"></circle>`;
    }).join('');
    els.compositionDonut.innerHTML = `<g class="donut-track"><circle class="donut-track-circle" cx="110" cy="110" r="${radius}" fill="none" stroke-width="23"></circle></g>${circles}`;
    els.compositionLegend.innerHTML = segments.map((segment, index) => {
      const isOther = segment.kind === 'other';
      const name = isOther ? '其他颜色' : colorName(segment.lch);
      return `<button class="composition-legend-item" type="button" data-comp-index="${index}">
        <i style="--c:${segment.hex}" class="${isOther ? 'is-other' : ''}"></i>
        <span class="legend-name">${name}</span>
        <code>${isOther ? '剩余' : segment.hex.toUpperCase()}</code>
        <b>${(segment.percent ?? segment.share * 100).toFixed(1)}%</b>
      </button>`;
    }).join('');
    if (els.compositionMeta) {
      els.compositionMeta.textContent = `${segments.length} 个色区`;
    }
    if (state.activeComposition >= 0 && segments[state.activeComposition]) {
      setCompositionActive(state.activeComposition, state.pinnedComposition === state.activeComposition);
    } else {
      setCompositionActive(-1);
    }
  }

  function analysisRow(label, segments, legend) {
    const visible = segments.filter((segment) => segment.share > 0.001);
    return `<div class="analysis-row">
      <div class="analysis-row-head"><span>${label}</span></div>
      <div class="analysis-bar">${visible.map((segment) => `<span style="width:${(segment.share * 100).toFixed(3)}%;background:${segment.color}" title="${segment.label} · ${(segment.share * 100).toFixed(1)}%"></span>`).join('')}</div>
      <div class="analysis-legend">${legend || visible.map((segment) => `<span><i style="--c:${segment.color}"></i>${segment.label} <b>${(segment.share * 100).toFixed(0)}%</b></span>`).join('')}</div>
    </div>`;
  }

  function renderAnalysis() {
    if (!els.analysisCharts) return;
    if (!state.analysis) {
      els.analysisCharts.innerHTML = '';
      if (els.analysisSummary) els.analysisSummary.textContent = '上传图片后生成。';
      return;
    }
    const analysis = state.analysis;
    const contrast = computeContrast(state.items);
    const hueSegments = [
      ...analysis.hueBins,
      { label: '中性', color: '#777780', share: analysis.neutral }
    ].filter((segment) => segment.share > 0.001);
    const tempSegments = [
      { label: '暖', color: '#df7b4b', share: analysis.warm },
      { label: '冷', color: '#6480c9', share: analysis.cool },
      { label: '中性', color: '#777780', share: analysis.neutralTemp }
    ];
    const lightSegments = [
      { label: '低明度', color: '#4b4b52', share: analysis.light.low },
      { label: '中明度', color: '#8b8b94', share: analysis.light.mid },
      { label: '高明度', color: '#dddde2', share: analysis.light.high }
    ];
    const satSegments = [
      { label: '低彩度', color: '#5f6068', share: analysis.saturation.low },
      { label: '中彩度', color: '#a28674', share: analysis.saturation.mid },
      { label: '高彩度', color: '#d87e4b', share: analysis.saturation.high }
    ];
    const roles = state.items.filter((item) => item.role);
    const lightLabel = contrast.lightRange > 0.5 ? '强' : contrast.lightRange > 0.28 ? '中' : '弱';
    const hueLabel = contrast.hueSpread > 80 ? '强' : contrast.hueSpread > 35 ? '中' : '弱';
    const tempLabel = analysis.neutralTemp > 0.56 ? '中性' : analysis.warm > analysis.cool * 1.18 ? '偏暖' : analysis.cool > analysis.warm * 1.18 ? '偏冷' : '均衡';
    els.analysisCharts.innerHTML = `
      <div class="analysis-row-head"><span>有效像素分布</span><small>占比以纳入统计的有效像素为基准</small></div>
      ${analysisRow('色相分布', hueSegments)}
      ${analysisRow('冷暖倾向', tempSegments)}
      ${analysisRow('明度分布', lightSegments)}
      ${analysisRow('彩度分布（OKLCH C）', satSegments)}
      <div class="analysis-metrics">
        <div><span>主要色相</span><strong>${analysis.richness}</strong><small>个</small></div>
        <div><span>冷暖</span><strong>${tempLabel}</strong><small>暖 ${(analysis.warm * 100).toFixed(0)}% / 冷 ${(analysis.cool * 100).toFixed(0)}%</small></div>
      </div>
      <div class="analysis-row-head"><span>自动提取的代表色对比</span><small>不含手动取色</small></div>
      <div class="analysis-metrics">
        <div><span>明度对比</span><strong>${lightLabel}</strong><small>明度跨度（ΔL × 100）${(contrast.lightRange * 100).toFixed(0)}</small></div>
        <div><span>色相对比</span><strong>${hueLabel}</strong><small>色相跨度 ${Math.round(contrast.hueSpread)}°</small></div>
      </div>
      <div class="analysis-candidates">
        <span class="analysis-candidates-label">色彩角色 · 候选</span>
        <div>${roles.length ? roles.map((item) => `<span><i style="--c:${item.hex}"></i><b>${item.hex.toUpperCase()}</b>${item.role}</span>`).join('') : '<span class="is-empty">暂不判断</span>'}</div>
      </div>`;
    if (els.analysisSummary) {
      els.analysisSummary.textContent = buildSummary(analysis, contrast, state.items);
    }
  }

  function renderMarkers() {
    if (!els.markers) return;
    const manual = state.items.filter((item) => item.source === 'manual' && item.pick);
    els.markers.innerHTML = manual.map((item, index) => `<span class="image-marker is-manual" style="left:${(item.pick.x * 100).toFixed(3)}%;top:${(item.pick.y * 100).toFixed(3)}%;--c:${item.hex};--ink:${inkFor(item.hex)}"><b>${index + 1}</b></span>`).join('');
  }

  function renderPalette() {
    const hasItems = state.items.length > 0;
    if (!hasItems && state.region.activeId) clearRegionSelection();
    if (els.paletteEmpty) els.paletteEmpty.hidden = hasItems;
    if (els.paletteContent) els.paletteContent.hidden = !hasItems;
    if (els.summary) {
      const covered = state.items.reduce((sum, item) => sum + (item.share || 0), 0);
      const summary = hasItems
        ? `${state.items.length} 个代表色 · 覆盖 ${Math.min(100, Math.round(covered * 100))}% 有效像素`
        : '0 个代表色';
      if (els.summary.textContent !== summary) els.summary.textContent = summary;
    }
    if (els.apply) els.apply.disabled = !hasItems;
    if (els.copyAll) els.copyAll.disabled = !hasItems;
    if (els.save) els.save.disabled = !hasItems;
    if (els.export) els.export.disabled = !hasItems;
    if (els.reextract) els.reextract.disabled = !state.imageWidth;
    if (els.actionHint) {
      els.actionHint.textContent = hasItems
        ? state.items.length > MAX_COLORS ? `将按当前排序应用前 ${MAX_COLORS} 色。` : ''
        : `配色台最多接收 ${MAX_COLORS} 色。`;
    }
    renderScope();
    renderComposition();
    if (!hasItems) {
      document.body.style.removeProperty('--prism-picked-accent');
      document.body.style.removeProperty('--prism-picked-ink');
      if (els.paletteList) els.paletteList.innerHTML = '';
      if (els.analysisCharts) els.analysisCharts.innerHTML = '';
      if (els.analysisSummary) els.analysisSummary.textContent = '上传图片后生成。';
      renderMarkers();
      return;
    }
    assignCandidateRoles(state.items);
    renderAnalysis();
    const items = visibleItems();
    const accent = items[0].hex;
    const { r, g, b } = hexToRgb(accent);
    const luminance = 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
    document.body.style.setProperty('--prism-picked-accent', accent);
    document.body.style.setProperty('--prism-picked-ink', (luminance + 0.05) ** 2 >= 1.05 * 0.05 ? '#000000' : '#ffffff');
    if (!els.paletteList) return;
    els.paletteList.innerHTML = `<div class="extracted-list">${items.map((item) => {
      const name = colorName(item.lch);
      const share = item.share === null
        ? (item.locked ? '锁定' : '手动')
        : item.supplemental
          ? '点缀'
          : `${(item.share * 100).toFixed(1)}%`;
      const role = item.role || '';
      return `<article class="extracted-row${item.source === 'manual' ? ' is-manual' : ''}${item.locked ? ' is-locked' : ''}${state.region.pinnedId === item.id ? ' is-region-selected' : ''}${state.region.previewId === item.id ? ' is-region-preview' : ''}" data-id="${item.id}" data-hex="${item.hex}">
        <button class="extracted-swatch" type="button" data-copy="${item.hex}" style="--c:${item.hex}" aria-label="定位 ${item.hex.toUpperCase()} 的颜色区域" aria-pressed="${state.region.pinnedId === item.id}" aria-controls="region-panel" title="点击定位，再点取消"></button>
        <div class="extracted-copy">
          <div class="extracted-title"><code>${item.hex.toUpperCase()}</code><span>${name}</span></div>
          <div class="extracted-meta"><span>${share}</span>${role ? `<span class="extracted-role">${role}</span>` : ''}</div>
        </div>
        <div class="extracted-actions">
          <button type="button" data-copy="${item.hex}" aria-label="复制 HEX ${item.hex.toUpperCase()}" title="复制 HEX">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>
          </button>
          <button type="button" data-lock aria-label="${item.locked ? '取消锁定' : '锁定颜色'}" aria-pressed="${item.locked ? 'true' : 'false'}" title="${item.locked ? '取消锁定' : '锁定颜色'}" class="${item.locked ? 'is-on' : ''}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
          </button>
          <button type="button" data-remove aria-label="删除 ${item.hex.toUpperCase()}" title="删除">×</button>
        </div>
      </article>`;
    }).join('')}</div>`;
    if (state.region.activeId && !state.items.some((item) => item.id === state.region.activeId)) {
      clearRegionSelection();
    } else {
      syncRegionRowState();
    }
    if (state.activeComposition >= 0) {
      setCompositionActive(state.activeComposition, state.pinnedComposition === state.activeComposition);
    }
    renderMarkers();
  }

  /* ============================================================
     Image interaction
     ============================================================ */

  function normalizedPoint(event) {
    const rect = els.preview.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x, y };
  }

  function updateReadout(event) {
    const point = normalizedPoint(event);
    if (!point || !els.readout) {
      if (els.readout) els.readout.hidden = true;
      return;
    }
    const pixel = samplePixel(point.x, point.y);
    if (!pixel) {
      els.readout.hidden = true;
      return;
    }
    els.readout.hidden = false;
    els.readout.style.setProperty('--c', pixel.hex);
    if (els.readoutSwatch) els.readoutSwatch.style.background = pixel.hex;
    if (els.readoutHex) els.readoutHex.textContent = pixel.hex.toUpperCase();
    if (els.readoutCoords) {
      els.readoutCoords.textContent = `${Math.round(point.x * state.imageWidth)}, ${Math.round(point.y * state.imageHeight)}`;
    }
  }

  function addManualColor(event) {
    const point = normalizedPoint(event);
    if (!point) return;
    // 再点一次同一个位置 = 撤销这次手动取色（不必回右侧面板）
    const repeat = state.items
      .filter((entry) => entry.source === 'manual' && entry.pick)
      .find((entry) => Math.abs(entry.pick.x - point.x) < 0.02 && Math.abs(entry.pick.y - point.y) < 0.02);
    if (repeat) {
      if (state.region.activeId === repeat.id || state.region.pinnedId === repeat.id) {
        clearRegionSelection();
      }
      state.items = state.items.filter((entry) => entry.id !== repeat.id);
      renderPalette();
      saveWorkspace();
      showToast('已撤销这次取色');
      return;
    }
    const pixel = samplePixel(point.x, point.y);
    if (!pixel) {
      showToast('这个位置是透明像素');
      return;
    }
    if (state.items.length >= MAX_ITEMS) {
      showToast('色板最多保留 16 个颜色');
      return;
    }
    state.items.push({
      id: `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`,
      source: 'manual',
      hex: pixel.hex,
      lch: hexToOklch(pixel.hex),
      share: null,
      locked: false,
      role: '手动',
      pick: point
    });
    state.sortMode = els.sort ? els.sort.value : state.sortMode;
    setStatus('');
    renderPalette();
    saveWorkspace();
    showToast(`已取色 ${pixel.hex.toUpperCase()}`, pixel.hex);
  }

  function fittedImageSize(imageWidth, imageHeight, viewportWidth, viewportHeight, zoom) {
    const scale = Math.min(1, viewportWidth / imageWidth, viewportHeight / imageHeight) * zoom / 100;
    return { width: imageWidth * scale, height: imageHeight * scale };
  }

  function centerPreviewAt(x, y) {
    const { layer, viewport } = els;
    viewport.scrollLeft = layer.offsetLeft + x * layer.offsetWidth - viewport.clientWidth / 2;
    viewport.scrollTop = layer.offsetTop + y * layer.offsetHeight - viewport.clientHeight / 2;
  }

  function layoutPreview() {
    const { layer, viewport } = els;
    if (!state.imageWidth || !state.imageHeight || !viewport.offsetWidth) return;
    const x = (viewport.scrollLeft + viewport.clientWidth / 2 - layer.offsetLeft) / (layer.offsetWidth || 1);
    const y = (viewport.scrollTop + viewport.clientHeight / 2 - layer.offsetTop) / (layer.offsetHeight || 1);
    const size = fittedImageSize(
      state.imageWidth, state.imageHeight,
      viewport.offsetWidth - 2 * viewport.clientLeft,
      viewport.offsetHeight - 2 * viewport.clientTop,
      state.zoom
    );
    layer.style.width = `${size.width}px`;
    layer.classList.toggle('is-zoomed', state.zoom > 100);
    if (state.zoom === 100) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    } else {
      centerPreviewAt(clamp(x, 0, 1), clamp(y, 0, 1));
    }
    scheduleRegionRedraw();
  }

  function setZoom(nextZoom) {
    state.zoom = clamp(Math.round(nextZoom / 10) * 10, 100, 400);
    if (els.zoomRange) els.zoomRange.value = String(state.zoom);
    if (els.zoomValue) els.zoomValue.textContent = `${state.zoom}%`;
    layoutPreview();
  }

  /* ============================================================
     Actions
     ============================================================ */

  async function copyAllHex() {
    const hexes = visibleItems().map((item) => item.hex.replace(/^#/, '').toUpperCase()).join(', ');
    if (!hexes) return;
    const ok = await copyText(hexes);
    showToast(ok ? `已复制 ${state.items.length} 个 HEX` : '复制失败');
  }

  async function applyPalette() {
    if (!state.items.length) return;
    const items = visibleItems().slice(0, MAX_COLORS);
    const colors = items.map((item) => item.hex);
    const locks = [...new Set(items.filter((item) => item.locked).map((item) => item.hex))];
    try {
      window.localStorage.setItem(PENDING_KEY, JSON.stringify({ version: 1, colors, locks }));
    } catch (err) {
      showToast('浏览器存储不可用，无法应用');
      return;
    }
    if (colors.length < state.items.length) showToast(`已应用前 ${colors.length} 个颜色`);
    window.setTimeout(() => {
      window.location.href = 'index.html?from=image#studio';
    }, 280);
  }

  async function savePalette() {
    if (!state.items.length) return;
    const colors = visibleItems().map((item) => item.hex).slice(0, MAX_COLORS);
    if (!colors.length) return;
    try {
      const store = await loadFavoriteStore();
      const result = await store.updateFavorites(window, (records) => {
        if (records.some((record) => !record.cinema &&
            record.colors.join(',').toLowerCase() === colors.join(',').toLowerCase())) {
          showToast('这套配色已经收藏过了');
          return null;
        }
        if (records.length >= store.FAVORITES_LIMIT) {
          showToast('收藏已满，请先删除不需要的配色。');
          return null;
        }
        return [{ id: `fav-${window.crypto.randomUUID()}`, colors, createdAt: Date.now() }, ...records];
      });
      const error = store.FAVORITES_ERRORS[result.status];
      if (error) showToast(error);
      if (result.status === 'saved') showToast(`已收藏 ${colors.length} 色色板`);
    } catch {
      showToast('无法打开收藏存储，请刷新页面后重试。');
    }
  }

  function exportPalette() {
    const items = visibleItems();
    if (!items.length) return;
    const width = 1600;
    const height = 700;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a0b0e';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#f3f1ec';
    ctx.font = '600 44px system-ui, sans-serif';
    ctx.fillText('IMAGE TO PALETTE', 80, 100);
    ctx.fillStyle = '#8b8a90';
    ctx.font = '18px ui-monospace, monospace';
    ctx.fillText(`CHROMA / ${items.length} COLORS`, 80, 132);
    const top = 200;
    const cardWidth = 1440;
    const gap = 8;
    const swatchWidth = (cardWidth - gap * (items.length - 1)) / items.length;
    items.forEach((item, index) => {
      const x = 80 + index * (swatchWidth + gap);
      ctx.fillStyle = item.hex;
      ctx.fillRect(x, top, swatchWidth, 390);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(x, top, swatchWidth, 1);
      ctx.fillStyle = item.hex.toUpperCase();
      ctx.font = '500 20px ui-monospace, monospace';
      ctx.fillText(item.hex.toUpperCase(), x + 14, top + 420);
      ctx.fillStyle = '#76757b';
      ctx.font = '13px ui-monospace, monospace';
      ctx.fillText(item.role || 'COLOR', x + 14, top + 443);
    });
    ctx.fillStyle = '#55545b';
    ctx.font = '14px ui-monospace, monospace';
    ctx.fillText('LOCAL IMAGE ANALYSIS / OKLCH', 80, 640);
    canvas.toBlob((blob) => {
      if (!blob) {
        showToast('导出失败');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      link.href = url;
      link.download = `chroma-image-palette-${stamp}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('已导出 PNG 色板');
    }, 'image/png');
  }

  /* ============================================================
     Events
     ============================================================ */

  function applyImageTheme(mode, persist = true) {
    const next = mode === 'light' ? 'light' : 'dark';
    document.body.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    if (els.themeToggle) {
      els.themeToggle.title = next === 'light' ? '切换深色主题' : '切换浅色主题';
      els.themeToggle.setAttribute('aria-checked', String(next === 'light'));
    }
    if (persist) {
      try {
        window.localStorage.setItem('chroma:site-theme', next);
      } catch (err) {
        // Theme persistence is optional.
      }
    }
  }

  function bindEvents() {
    if (els.year) els.year.textContent = String(new Date().getFullYear());
    let initialTheme = 'dark';
    try {
      initialTheme = window.localStorage.getItem('chroma:site-theme') === 'light' ? 'light' : 'dark';
    } catch (err) {
      initialTheme = 'dark';
    }
    applyImageTheme(initialTheme, false);
    if (els.themeToggle) {
      els.themeToggle.addEventListener('click', () => {
        applyImageTheme(document.body.dataset.theme === 'light' ? 'dark' : 'light');
      });
    }
    if (els.backgroundMode) {
      state.backgroundMode = els.backgroundMode.value;
      els.backgroundMode.addEventListener('change', () => {
        state.backgroundMode = els.backgroundMode.value;
        if (state.imageWidth) {
          extractAuto({ force: true });
          saveWorkspace();
        }
      });
    }

    if (els.drop) {
      els.drop.addEventListener('click', () => els.input && els.input.click());
      els.drop.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (els.input) els.input.click();
        }
      });
      ['dragenter', 'dragover'].forEach((type) => {
        els.drop.addEventListener(type, (event) => {
          event.preventDefault();
          els.drop.classList.add('is-dragging');
        });
      });
      ['dragleave', 'drop'].forEach((type) => {
        els.drop.addEventListener(type, (event) => {
          event.preventDefault();
          els.drop.classList.remove('is-dragging');
        });
      });
      els.drop.addEventListener('drop', (event) => {
        const file = event.dataTransfer && event.dataTransfer.files[0];
        if (file) loadFile(file);
      });
    }

    if (els.input) {
      els.input.addEventListener('change', () => {
        const file = els.input.files && els.input.files[0];
        if (file) loadFile(file);
        els.input.value = '';
      });
    }
    if (els.replace) els.replace.addEventListener('click', () => els.input && els.input.click());
    if (els.remove) {
      els.remove.addEventListener('click', () => {
        resetWorkspace(true);
        clearSavedWorkspace();
        announceStatus('已移除图片');
      });
    }

    if (els.preview) {
      els.preview.addEventListener('dragstart', (event) => event.preventDefault());
    }
    if (els.layer) {
      let gesture = null;
      els.layer.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        gesture = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          left: els.viewport.scrollLeft,
          top: els.viewport.scrollTop,
          moved: false
        };
        els.layer.setPointerCapture(event.pointerId);
      });
      els.layer.addEventListener('pointermove', (event) => {
        updateReadout(event);
        if (!gesture || gesture.id !== event.pointerId) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (Math.hypot(dx, dy) > 7) gesture.moved = true;
        if (!gesture.moved || state.zoom === 100) return;
        els.viewport.classList.add('is-panning');
        els.viewport.scrollLeft = gesture.left - dx;
        els.viewport.scrollTop = gesture.top - dy;
      });
      els.layer.addEventListener('pointerleave', () => {
        if (els.readout) els.readout.hidden = true;
      });
      const endGesture = (event) => {
        if (!gesture || gesture.id !== event.pointerId) return;
        const pick = event.type === 'pointerup' && !gesture.moved;
        gesture = null;
        els.viewport.classList.remove('is-panning');
        if (pick) addManualColor(event);
      };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
        els.layer.addEventListener(type, endGesture);
      });
      if (typeof ResizeObserver === 'function') {
        const observer = new ResizeObserver(layoutPreview);
        observer.observe(els.viewport, { box: 'border-box' });
      } else {
        window.addEventListener('resize', layoutPreview);
      }
    }

    if (els.zoomOut) els.zoomOut.addEventListener('click', () => setZoom(state.zoom - 20));
    if (els.zoomIn) els.zoomIn.addEventListener('click', () => setZoom(state.zoom + 20));
    if (els.zoomReset) els.zoomReset.addEventListener('click', () => setZoom(100));
    if (els.zoomRange) els.zoomRange.addEventListener('input', () => setZoom(Number(els.zoomRange.value)));
    if (els.viewport) {
      els.viewport.addEventListener('wheel', (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        setZoom(state.zoom + (event.deltaY < 0 ? 20 : -20));
      }, { passive: false });
    }

    bindCompositionInteraction(els.compositionDonut);
    bindCompositionInteraction(els.compositionLegend);

    els.countButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const count = Number(button.dataset.count);
        if (!count || count === state.autoCount) return;
        state.autoCount = count;
        state.activeComposition = -1;
        state.pinnedComposition = -1;
        els.countButtons.forEach((item) => {
          item.classList.toggle('is-active', item === button);
          item.setAttribute('aria-pressed', String(item === button));
        });
        if (state.composition.length) rebuildPaletteFromComposition();
        else if (state.imageWidth) extractAuto();
        saveWorkspace();
      });
    });

    els.strategyButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const strategy = button.dataset.strategy;
        if (!strategy || strategy === state.strategy) return;
        state.strategy = strategy;
        els.strategyButtons.forEach((item) => {
          item.classList.toggle('is-active', item === button);
          item.setAttribute('aria-pressed', String(item === button));
        });
        if (state.groups.length) rebuildPaletteFromComposition();
        saveWorkspace();
      });
    });

    if (els.sort) {
      els.sort.addEventListener('change', () => {
        state.sortMode = els.sort.value;
        renderPalette();
        saveWorkspace();
      });
    }

    if (els.paletteList) {
      els.paletteList.addEventListener('click', async (event) => {
        const item = event.target.closest('[data-id]');
        if (!item) return;
        const id = item.dataset.id;
        const swatch = event.target.closest('.extracted-swatch');
        if (swatch) {
          // 色卡主体 = 定位；复制交给旁边的复制按钮，两者不再耦合
          if (!state.imageWidth) return;
          const entry = state.items.find((candidate) => candidate.id === id);
          if (!entry) return;
          if (state.region.pinnedId === id) clearRegionSelection();
          else selectRegion(entry, { pinned: true });
          return;
        }
        const copyButton = event.target.closest('[data-copy]');
        if (copyButton) {
          const hex = copyButton.dataset.copy;
          const code = hex.replace(/^#/, '').toUpperCase();
          const ok = await copyText(code);
          showToast(ok ? `已复制 ${code}` : '复制失败', hex);
          return;
        }
        if (event.target.closest('[data-lock]')) {
          const entry = state.items.find((item) => item.id === id);
          if (entry) {
            entry.locked = !entry.locked;
            renderPalette();
            saveWorkspace();
          }
          return;
        }
        if (event.target.closest('[data-remove]')) {
          if (state.region.activeId === id) clearRegionSelection();
          state.items = state.items.filter((entry) => entry.id !== id);
          assignCandidateRoles(state.items);
          renderPalette();
          saveWorkspace();
          if (!state.items.length) announceStatus('已删除最后一个颜色');
          return;
        }
        if (!state.imageWidth) return;
        const entry = state.items.find((candidate) => candidate.id === id);
        if (!entry) return;
        if (state.region.pinnedId === id) {
          clearRegionSelection();
        } else {
          selectRegion(entry, { pinned: true });
        }
      });

      els.paletteList.addEventListener('pointerover', (event) => {
        const row = event.target.closest('.extracted-row');
        if (!row || !state.imageWidth) return;
        const related = event.relatedTarget;
        if (related && row.contains(related)) return;
        const entry = state.items.find((candidate) => candidate.id === row.dataset.id);
        if (!entry) return;
        if (state.region.pinnedId === entry.id) return;
        selectRegion(entry, { preview: true });
      });

      els.paletteList.addEventListener('pointerout', (event) => {
        const row = event.target.closest('.extracted-row');
        if (!row) return;
        const related = event.relatedTarget;
        if (related && els.paletteList.contains(related)) return;
        if (state.region.pinnedId) restorePinnedRegion();
        else clearRegionSelection();
      });
    }

    if (els.regionModes) {
      els.regionModes.forEach((button) => {
        button.addEventListener('click', () => {
          state.region.mode = button.dataset.regionMode || 'region';
          if (state.region.activeId) refreshActiveRegion();
          saveWorkspace();
        });
      });
    }
    if (els.regionPresets) {
      els.regionPresets.forEach((button) => {
        button.addEventListener('click', () => {
          const preset = button.dataset.regionPreset || 'standard';
          state.region.preset = preset;
          state.region.range = regionPresetRange(preset);
          if (els.regionRange) els.regionRange.value = String(state.region.range);
          if (state.region.activeId) refreshActiveRegion();
          saveWorkspace();
        });
      });
    }
    if (els.regionRange) {
      els.regionRange.addEventListener('input', () => {
        state.region.range = clamp(Number(els.regionRange.value) || 0, 0, 100);
        state.region.preset = 'custom';
        if (state.region.activeId) refreshActiveRegion();
      });
    }
    if (els.regionClose) {
      els.regionClose.addEventListener('click', clearRegionSelection);
    }
    if (els.regionSmooth) {
      els.regionSmooth.addEventListener('input', () => {
        state.region.smooth = clamp(Number(els.regionSmooth.value) || 0, 0, 100) / 100 * 3;
        scheduleRegionRedraw();
      });
    }
    if (els.regionMinArea) {
      els.regionMinArea.addEventListener('input', () => {
        const value = clamp(Number(els.regionMinArea.value) || 0, 0, 100);
        state.region.minArea = 0.00004 + (value / 100) * 0.002;
        if (state.region.activeId) refreshActiveRegion();
      });
    }
    [els.regionRange, els.regionSmooth, els.regionMinArea].forEach((input) => {
      input?.addEventListener('change', saveWorkspace);
    });
    if (els.regionExpand) {
      els.regionExpand.addEventListener('click', () => {
        const open = els.regionExpand.getAttribute('aria-expanded') !== 'true';
        setRegionDetails(open);
      });
    }
    if (els.regionThumbs) {
      els.regionThumbs.addEventListener('click', (event) => {
        const button = event.target.closest('[data-region-index]');
        if (!button) return;
        const index = Number(button.dataset.regionIndex);
        state.region.focusIndex = index;
        syncRegionThumbState();
        focusRegion(index);
      });
    }

    if (els.copyAll) els.copyAll.addEventListener('click', copyAllHex);
    if (els.apply) els.apply.addEventListener('click', applyPalette);
    if (els.save) els.save.addEventListener('click', savePalette);
    if (els.export) els.export.addEventListener('click', exportPalette);
    if (els.reextract) {
      els.reextract.addEventListener('click', () => {
        if (!state.imageWidth) return;
        extractAuto({ force: true });
        saveWorkspace();
      });
    }
    restoreWorkspace();
  }

  bindEvents();
  renderPalette();
})();
