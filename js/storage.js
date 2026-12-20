

export const BUILD_ID = 'p22q-13';
export const APP_VERSION = '0.5.0';
export const BUILD_STAMP_KEY = 'nuchaogufan_build_v1';

// 各存档号清单（写入 nuchaogufan_build_v1，供问题追溯；版本号与各模块常量保持一致）
export const SAVE_SCHEMA = Object.freeze({
  archive: { key: 'nuchaogufan_archive_v1', version: 2 },
  career: { key: 'nuchaogufan_career_v1', version: 5 },
  meta: { key: 'nuchaogufan_meta_v1', version: 1 },
  daily: { key: 'nuchaogufan_daily_v1', version: 1 },
  leaderboard: { key: 'nuchaogufan_lb_v1', version: 1 },
  world: { key: 'nuchaogufan_world_v1', version: 2 },
  settings: { key: 'nuchaogufan_settings_v1', version: 1 },
  tide: { key: 'nuchaogufan_tide_v1', version: 1 },
  bossrush: { key: 'nuchaogufan_bossrush_v1', version: 1 },
  onboarding: { key: 'nuchaogufan_run_tips_v4', version: 4 },
  pending: { key: 'nuchaogufan_pending_v1', version: 1 },
  theme: { key: 'nuchaogufan_theme_v1', version: 1 },
  ship: { key: 'nuchaogufan_ship_v1', version: 1 },
});

const PREV_SUFFIX = '__prev';

function rawState(raw) {
  if (raw === '' || raw === undefined || raw === null) return 'empty';
  let d = raw;
  for (let i = 0; i < 2 && typeof d === 'string'; i++) {
    if (!d) return 'bad';
    try { d = JSON.parse(d); } catch (e) { return 'bad'; }
  }
  if (d === null || d === undefined) return 'bad';
  if (typeof d === 'object') return Array.isArray(d) ? 'bad' : 'ok';
  return 'scalar';
}

function rawCorrupt(raw) {
  return rawState(raw) === 'bad';
}

function readPrev(key) {
  try {
    const pv = tt.getStorageSync(key + PREV_SUFFIX);
    if (pv !== '' && pv !== undefined && pv !== null && !rawCorrupt(pv)) return pv;
  } catch (e) {  }
  return '';
}

// 原子化写入：先保留上一份可读档为 __prev，再写主档并回读校验。
// 写入中断（抛错/截断/空串）时主档不会覆盖掉唯一可用版本，下次读取会从 __prev 恢复。
export function writeStored(key, value) {
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    const cur = tt.getStorageSync(key);
    if (cur !== '' && cur !== undefined && cur !== null && cur !== raw && !rawCorrupt(cur)) {
      try { tt.setStorageSync(key + PREV_SUFFIX, cur); } catch (e) {  }
    }
  } catch (e) {  }
  try {
    tt.setStorageSync(key, raw);
  } catch (e) {
    return false;
  }
  try {
    const chk = tt.getStorageSync(key);
    if (chk === '' || chk === undefined || chk === null || rawCorrupt(chk)) return false;
  } catch (e) {
    return false;
  }
  return true;
}

export function readStored(newKey, oldKey) {
  try {
    const nv = tt.getStorageSync(newKey);
    if (nv !== '' && nv !== undefined && nv !== null) {
      if (!rawCorrupt(nv)) return nv;
      const pv = readPrev(newKey);
      if (pv !== '') {
        try { tt.setStorageSync(newKey, pv); } catch (e) {  }
        reportSaveNotice(newKey, 'recovered', '检测到存档写入中断，已从上次完好存档恢复');
        return pv;
      }
      return nv;
    }
    const pv = readPrev(newKey);
    if (pv !== '') {
      try { tt.setStorageSync(newKey, pv); } catch (e) {  }
      reportSaveNotice(newKey, 'recovered', '检测到存档写入中断，已从上次完好存档恢复');
      return pv;
    }
    if (oldKey) {
      const ov = tt.getStorageSync(oldKey);
      if (ov !== '' && ov !== undefined && ov !== null) {
        writeStored(newKey, ov);
        return ov;
      }
    }
  } catch (e) {  }
  return '';
}

export function stampSaveInfo(extra = {}) {
  const info = {
    v: 1,
    app: APP_VERSION,
    build: BUILD_ID,
    at: Date.now(),
    schema: Object.fromEntries(Object.entries(SAVE_SCHEMA).map(([k, v]) => [k, { key: v.key, version: v.version }])),
    ...extra,
  };
  try { tt.setStorageSync(BUILD_STAMP_KEY, JSON.stringify(info)); } catch (e) {  }
  return info;
}

export function readSaveInfo() {
  try {
    const raw = tt.getStorageSync(BUILD_STAMP_KEY);
    const p = parseSaveRaw(raw);
    return p.empty || p.bad ? null : p.data;
  } catch (e) { return null; }
}

const SAVE_NOTICES = [];
const SAVE_NOTICE_SEEN = new Set();
let SAVE_TOAST_SHOWN = false;

export function reportSaveNotice(key, kind, text) {
  const id = `${key}::${kind}`;
  if (SAVE_NOTICE_SEEN.has(id)) return;
  SAVE_NOTICE_SEEN.add(id);
  SAVE_NOTICES.push({ key, kind, text });
}

export function getSaveNotices() {
  return SAVE_NOTICES.map((n) => ({ ...n }));
}

export function clearSaveNotices() {
  SAVE_NOTICES.length = 0;
  SAVE_NOTICE_SEEN.clear();
  SAVE_TOAST_SHOWN = false;
}

export function flushSaveNoticeToast() {
  if (SAVE_TOAST_SHOWN) return;
  const list = getSaveNotices();
  if (!list.length) return;
  SAVE_TOAST_SHOWN = true;
  try {
    if (typeof tt !== 'undefined' && typeof tt.showToast === 'function') {
      const title = list.length === 1
        ? list[0].text
        : `存档提示：${list[0].text} 等 ${list.length} 项`;
      tt.showToast({ title, icon: 'none', duration: 5000 });
    }
  } catch (e) {  }
}

export function parseSaveRaw(raw) {
  if (raw === '' || raw === undefined || raw === null) return { empty: true, bad: false, data: null };
  let d = raw;
  for (let i = 0; i < 2 && typeof d === 'string'; i++) {
    if (!d) return { empty: false, bad: true, data: null };
    try { d = JSON.parse(d); } catch (e) { return { empty: false, bad: true, data: null }; }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { empty: false, bad: true, data: null };
  return { empty: false, bad: false, data: d };
}

export function backupCorruptSave(key, raw) {
  const bkey = `${key}__backup`;
  try {
    const payload = {
      at: Date.now(),
      key,
      raw: typeof raw === 'string' ? raw : JSON.stringify(raw),
    };
    tt.setStorageSync(bkey, JSON.stringify(payload));
  } catch (e) {  }
  return bkey;
}

export function isFutureSave(key, maxVersion) {
  try {
    const p = parseSaveRaw(tt.getStorageSync(key));
    return !p.empty && !p.bad && (p.data.v | 0) > maxVersion;
  } catch (e) {
    return false;
  }
}
