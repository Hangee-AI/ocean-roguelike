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
