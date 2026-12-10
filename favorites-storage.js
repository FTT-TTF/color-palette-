export const FAVORITES_KEY = 'chroma:favorites:v2';
const LEGACY_KEY = 'chroma:favorites:v1';
export const FAVORITES_LIMIT = 24;

export const FAVORITES_ERRORS = {
  'read-error': '无法读取本地收藏，未更改原有记录。请检查浏览器存储后重试。',
  'write-error': '无法保存收藏，本次更改未生效。请检查浏览器存储后重试。',
  'lock-error': '无法安全更新收藏。请在支持浏览器存储锁的页面重试。'
};

const isHex = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const nonempty = (value) => typeof value === 'string' && Boolean(value.trim());

function parseRecords(raw) {
  const records = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error('Invalid favorites');
  const ids = new Set();
  for (const record of records) {
    if (!nonempty(record?.id) || ids.has(record.id) ||
        !Number.isSafeInteger(record.createdAt) || record.createdAt < 0 ||
        !Array.isArray(record.colors) || !record.colors.length || record.colors.length > 8 ||
        !record.colors.every(isHex)) throw new Error('Invalid favorite record');
    ids.add(record.id);
    if (!Object.hasOwn(record, 'cinema')) continue;
    const film = record.cinema;
    if (!film || ![film.filmId, film.paletteId, film.sceneId, film.scene].every(nonempty) ||
        !(nonempty(film.titleZh) || nonempty(film.titleEn)) || !Number.isInteger(film.year) ||
        !Array.isArray(film.slots) || film.slots.length !== 5 || film.slots.length !== record.colors.length ||
        !film.slots.every((slot, index) => isHex(slot?.hex) && isHex(slot.originalHex) &&
          slot.hex.toLowerCase() === record.colors[index].toLowerCase())) throw new Error('Invalid cinema favorite');
  }
  return records;
}

function readSnapshot(storage) {
  const current = storage.getItem(FAVORITES_KEY);
  // A persisted empty array is authoritative too, including after clearing.
  if (current !== null) return { records: parseRecords(current), migrate: false };
  const legacy = storage.getItem(LEGACY_KEY);
  return { records: legacy === null ? [] : parseRecords(legacy), migrate: true, legacy };
}

export function readFavorites(browser) {
  try {
    return readSnapshot(browser.localStorage).records;
  } catch {
    return null;
  }
}

export async function updateFavorites(browser, update) {
  try {
    return await browser.navigator.locks.request(FAVORITES_KEY, () => {
      let storage;
      let snapshot;
      try {
        storage = browser.localStorage;
        snapshot = readSnapshot(storage);
      } catch {
        return { status: 'read-error' };
      }

      const { records, migrate, legacy } = snapshot;
      const next = update?.(records, FAVORITES_LIMIT) ?? null;
      if (next === null && !migrate) return { status: 'unchanged', records };

      if (migrate) {
        // Legacy pages do not take this lock. Detect changes before copying.
        try {
          if (storage.getItem(LEGACY_KEY) !== legacy) return { status: 'read-error' };
        } catch {
          return { status: 'read-error' };
        }
      }
      try {
        storage.setItem(FAVORITES_KEY, JSON.stringify(next ?? records));
      } catch {
        return { status: 'write-error', records };
      }
      return { status: next === null ? 'unchanged' : 'saved', records: next ?? records };
    });
  } catch {
    return { status: 'lock-error' };
  }
}
