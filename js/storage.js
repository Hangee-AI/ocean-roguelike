


export function readStored(newKey, oldKey) {
  try {
    const nv = tt.getStorageSync(newKey);
    if (nv !== '' && nv !== undefined && nv !== null) return nv;
    const ov = tt.getStorageSync(oldKey);
    if (ov !== '' && ov !== undefined && ov !== null) {
      try { tt.setStorageSync(newKey, ov); } catch (e) {  }
      return ov;
    }
  } catch (e) {  }
  return '';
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
