// 本地存储键兼容层：游戏定名《怒潮孤帆》后，键前缀从 ocean_* 迁到 nuchaogufan_*
// 规则：新键优先；新键没有就把旧键数据抄到新键，旧键保留一个版本不删（回滚安全），
// 下个版本确认无回滚需求后再统一清理。
export function readStored(newKey, oldKey) {
  try {
    const nv = tt.getStorageSync(newKey);
    if (nv !== '' && nv !== undefined && nv !== null) return nv;
    const ov = tt.getStorageSync(oldKey);
    if (ov !== '' && ov !== undefined && ov !== null) {
      try { tt.setStorageSync(newKey, ov); } catch (e) { /* 迁移写失败不影响本局读取 */ }
      return ov;
    }
  } catch (e) { /* 存储不可用：按空档处理 */ }
  return '';
}

// ── 存档诊断与保护（D4 存档 v2）────────────────────────────────────────
// 降级（读到更高版本）/ 损坏（JSON 解析失败或不是对象）时必须做到：
//   1) 明确提示：记入 saveNotices，启动后由菜单提示行与平台 toast 展示；
//   2) 不白屏：各存档类照常返回安全默认值，调用方零异常；
//   3) 不清档：损坏档先把原始值完整备份到 `<key>__backup` 再修复；未来档只读锁定不写回。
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

// 平台有 tt.showToast 时，启动后一次性给出系统级提示（浏览器/预览页无 toast 时由菜单提示行兜底）。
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
  } catch (e) { /* toast 不可用不影响游戏 */ }
}

// 解析原始存档值：兼容旧版双重 JSON 编码；明确区分「空档」(empty) 与「损坏」(bad)。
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

// 把损坏的原始档完整留一份，供人工排查/后续恢复；绝不因为自动修复而把玩家原档清掉。
export function backupCorruptSave(key, raw) {
  const bkey = `${key}__backup`;
  try {
    const payload = {
      at: Date.now(),
      key,
      raw: typeof raw === 'string' ? raw : JSON.stringify(raw),
    };
    tt.setStorageSync(bkey, JSON.stringify(payload));
  } catch (e) { /* 备份失败也不能阻塞启动；read 内仍不删原键 */ }
  return bkey;
}

// 当前磁盘上的档是否来自更高版本（用户回滚/降级场景）。
export function isFutureSave(key, maxVersion) {
  try {
    const p = parseSaveRaw(tt.getStorageSync(key));
    return !p.empty && !p.bad && (p.data.v | 0) > maxVersion;
  } catch (e) {
    return false;
  }
}
