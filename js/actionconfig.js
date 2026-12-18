// 操作轴专用数值（冲刺 / 蓄力炮）
// 约定：js/config.js 的平衡数值不动；这里只放本轮新增操作需要的参数，
// 后续要调只改这一份，避免影响已验证的 B 区间。
import { COLOR as C } from './design/tokens.js';
export const ACTION = {
  dash: {
    // 极速下调 27.5% 后的"冲刺补偿"：单次位移略增，保证 3 分钟内仍能跨图到位
    speed: 800,             // 冲刺速度（px/s，原 760）
    duration: 0.24,         // 冲刺时长（秒，原 0.20）→ 单次约 192px
    invincible: 0.28,       // 无敌帧（0.2~0.3 秒）
    cooldown: 3.2,          // 冷却（3~4 秒，原 3.4）
    doubleTapMs: 300,       // 双击判定窗口
    tapMaxMs: 220,          // 单次点击最长时长（超过算拖动）
    tapMaxMove: 16,         // 单次点击最大位移（超过算拖动）
    doubleTapRadius: 56,    // 两次点击最大间距
    wakeEvery: 0.02,        // 冲刺尾浪生成间隔
  },
  // 操作方案（P18-E4）：
  //   legacy      = 旧操作（A）：双击/按钮冲刺 + 按住拖动蓄力 + 独立大招键（3 键 + 隐藏手势）
  //   streamlined = 新操作（B）：1 摇杆 + 2 动作键（冲刺 / 风暴之眼），穿甲炮自动充能、去双击
  scheme: {
    default: 'streamlined',
  },
  charge: {
    holdFull: 1.15,         // 蓄满所需按住时长
    minHold: 0.30,          // 低于此时长松手＝取消（不发射）
    moveMul: 0.40,          // 蓄力期间航速倍率（走位受限）
    cooldown: 0.60,         // 发射后的短冷却
    damageMin: 30,          // 最低蓄力伤害
    damageMax: 84,          // 蓄满伤害
    armoredMul: 1.40,       // 穿甲：对铁甲鱼/硬壳精英的额外倍率
    speed: 1000,            // 弹速（px/s）
    life: 0.95,             // 飞行时间（秒）
    radius: 10,             // 命中半径
    pierce: 4,              // 最多穿透目标数
    aimDragMin: 18,         // 拖动超过此距离才改写瞄准方向
    bossRange: 340,         // 只有 BOSS 力竭窗口内、且在此距离内可破甲
    autoFullTime: 2.2,     // B 方案自动充能到满所需秒数（满格沿船头自动发射；转向即瞄准）
  },
  ui: {
    dashColor: C.brassHi,
    chargeColor: C.bone,
    fullColor: C.brassHi,
  },
};
