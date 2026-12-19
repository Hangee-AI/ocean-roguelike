// 主循环：串联五层中的 表现层(sea/hud) + 玩法层(ship/cannon/fish) + 数值层(config) + 调度(本文件的局内时钟)
// 原型A范围：海面+船+浪推+一门炮+鱼群+礁湖之眼地图生成（§11 落地顺序第一步）
import { CONFIG } from './config.js';
import { FEEL, bossMoveMeta, isTrialMode } from './content.js';
import { MapGen } from './mapgen.js';
import { drawIceRock, drawIceCrack, drawHut, drawNet, drawBoat, drawShoal, drawEmber, drawTrench } from './mapstyle.js';
import { updateBiome, renderBiomeWater, createBiomeState } from './mapbiome.js';
import { Sea } from './sea.js';
import { Seabed } from './seabed.js';
import { buildWaterTile, createWaterTileJob } from './watertile.js';
import { SeaGL } from './seagl.js';
import { SeaLife } from './sealife.js';
import { Shark } from './shark.js';
import { Ship } from './ship.js';
import { Cannon } from './cannon.js';
import { FishSchool } from './fish.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { Hud, ULTIMATE } from './hud.js';
import { createOnlineSession } from './pvp/session.js';
import { attachPvpToGame } from './pvp/pvp-mode.js';
import { Menu } from './menu.js';
import { UiKit } from './uikit.js';
import { Director } from './director.js';
import { LevelUp } from './levelup.js';
import { Meta } from './meta.js';
import { Result } from './result.js';
import { FxLayer } from './fx.js';
import { Vfx } from './vfx.js';
import { PostFX } from './postfx.js';
import { Images } from './images.js';
import { Lightning, Lantern, Dolphin, Whirlpool, Charge, FrostAura, Tentacle, Mine, Beacon, Ballista, Whalesong, Trawl, DepthCharge, WhaleOil, Cleaver, Tether, Ricochet } from './weapons.js';
import { statusSystem } from './statuses.js';
import { createMode } from './modes.js';
import { mulberry32, hashSeed, setLogicRand, lrand } from './rng.js';
import { Leaderboard } from './leaderboard.js';
import { Ads } from './ads.js';
import { Boss } from './boss.js';
import { BiomeBoss } from './biomeBoss.js';
import { BOSS_SHOW_SPECS, bossShowSpec, applyBossShow, updateBossShows, renderBossStageFx } from './bossshows.js';
import { RunEvents } from './runEvents.js';
import { SpectacleRuntime } from './spectacles.js';
import {
  MAPS, WEAPON_DESC, WEAPON_COST, WEAPON_LORE_SHORT, PASSIVE_LORE_SHORT,
  EVOLUTIONS, EVO_BY_CARD, EVO_BY_WEAPON, EVO_STATES, EVO_CHAINS,
  HULL_MODS, HULL_MOD_ORDER,
} from './codexdata.js';
import { initHullMods, applyHullMod, hullModSpeedBonus, onShipHit, updateHullMods, renderHullMods } from './hullmods.js';
import { Sound } from './audio.js';
import { Telemetry } from './telemetry.js';
import { Career } from './career.js';
import { Settings } from './settings.js';
import { Platform } from './platform.js';
import { Daily } from './daily.js';
import { Onboarding } from './onboarding.js';
import { Actions, controlLayout } from './actions.js';
import { getSaveNotices, flushSaveNoticeToast } from './storage.js';
import { initShipRule, updateShipRules, renderShipRules } from './shipRules.js';
import { applyShipMastery } from './mastery.js';
import { setUiScale, patchContext, E1, tintImage } from './ui.js';
import { COLOR as C, FONT, alpha as tokAlpha } from './design/tokens.js';
import { cutPath as inkCut, brassNail, brassTicks, Bar as GaugeBar, PaperCard, PrimaryButton, SecondaryButton, seal as inkSeal } from './design/components.js';
import { transitionDuration, transitionSpec, drawTransitionOverlay, TRANSITION_INPUT_LOCK } from './transition.js';
import { xpMarker, itemToken, worldTag } from './design/worldkit.js';
import { drawIcon as drawSvgIcon, hasSvgIcon } from './design/icons.js';
import { theme } from './theme.js';
import { hitProfile, feedbackSpec, WEAPON_SRC, FEEDBACK_TIERS } from './feedback.js';
import { ART, biomeArt, hexA as artHexA, inkStroke } from './artstyle.js';
import { cardRule, cardVerb, card3Signature } from './cards3.js';
import { ENCOUNTERS, buildEncounterChoices } from './encounters.js';

// P21-17 帧稳定：顿帧每秒累计预算（秒）。单次顿帧时长/触发分级仍由 FEEL/CONFIG 决定，
// 这里只限制连续重击时世界被反复冻结的总占比，避免高攻速/怪海把演出切成“一卡一卡”。
const HITSTOP_BUDGET_PER_SEC = 0.12;

// 道具名与配色（§8 四分法：生存/信息/干扰/强化；单人取生存+干扰+强化）
const ITEM_NAME = {
  repair: '修理包', sail: '顺风旗', powder: '超载火药',
  ghost: '幽灵帆', vortex: '漩涡瓶', horn: '海怪号角',
  recon: '海鸟侦察', light: '雾中灯塔', cloak: '海藻斗篷',
  raft: '救生筏', stasis: '静滞网',
  tar: '焦油罐', bell: '声饵铃', grapple: '拖钩索', moor: '定海锚',
};
const ITEM_COLOR = {
  repair: '#7fe0b0', sail: '#8ec8ff', powder: '#ffb56a',
  ghost: C.bone, vortex: '#7fd0c8', horn: '#d09a6a',
  recon: '#ffe08a', light: '#ffe9b0', cloak: '#8fd8a8',
  raft: '#a8e8c8', stasis: '#c8b8ff',
  tar: '#b89a6a', bell: '#d8e8a8', grapple: '#ffcf8e', moor: '#9fd8e8',
};
// 道具槽旁的“一句话效果”：槽里只有图标时玩家无法判断该先用哪件。
// 所有数值直接从 CONFIG.items 取，数值线调整后文案自动跟随，不再需要人肉同步。
function itemTip(kind) {
  const ic = CONFIG.items;
  const pct = (v) => `${Math.round(v * 100)}%`;
  switch (kind) {
    case 'repair': return `回血 ${pct(ic.repair)} · 解毒/解电`;
    case 'sail': return `极速 +${pct(ic.sailSpeed)} · ${ic.sailTime}s`;
    case 'powder': return `炮伤 +${pct(ic.powderDamage)} · ${ic.powderTime}s`;
    case 'ghost': return `${pct(ic.ghostThreshold)} 血触发虚影 ${ic.ghostInvincible}s · 清毒/解电`;
    case 'vortex': return `漩涡聚鱼 ${ic.vortexTime}s`;
    case 'horn': return '惊散周围鱼群';
    case 'recon': return `资源高亮 ${ic.reconTime}s · 威胁透视 ${ic.sonar.time}s`;
    case 'light': return `照明 + 风暴免伤 ${ic.lightTime}s`;
    case 'cloak': return `隐身 ${ic.cloakTime}s · 不被索敌`;
    case 'raft': return `持续回血 ${pct(ic.raft.heal)} / ${ic.raft.time}s`;
    case 'stasis': return `冻结鱼群 ${ic.stasis.time}s`;
    case 'tar': return `焦油区减速 ${pct(ic.tar.slow)} / ${ic.tar.time}s · 遇火成海`;
    case 'bell': return `声饵引鱼 ${ic.bell.time}s · 结束震散`;
    case 'grapple': return `钩鱼 ${ic.grapple.max} 条 · 定身 ${ic.grapple.stun}s`;
    case 'moor': return `定船 ${ic.moor.time}s · 吸鱼并减速`;
  }
  return '';
}
// 可变刷新池（幽灵帆只在宝箱区定点刷，不进随机池）：前 3 个是地图初始保底补给
// 初始三件给「修理 + 顺风 + 漩涡」：顺风+漩涡开即可触发组合，供给减少后组合仍可玩
const ITEM_POOL = ['repair', 'sail', 'vortex', 'powder', 'horn', 'recon', 'light', 'cloak', 'raft', 'stasis', 'tar', 'bell', 'grapple', 'moor'];
// 波次池不含修理/顺风：这两类仍由地图初始点与雾带保底供给，避免波次变成纯补给抬高胜率（保持原供给节奏）
// 休闲口径 B：修理包回到波次池，抬高“有道具”局的上限；顺风旗仍由地图初始点保底
const ITEM_WAVE_POOL = ITEM_POOL.filter((k) => k !== 'sail');

export class Game {
  constructor(canvas, systemInfo) {
    this.canvas = canvas;
    // 入口层分辨率分级（发售路线图 §0 性能行）：UI 永远按设备 DPR 清晰绘制；
    // 低端机只把「世界层」降到内部分辨率再放大合成，HUD/升级/结算仍是原生清晰度。
    const info = systemInfo || {};
    // 玩家设置先建：画面质量档位要在首帧前决定 DPR/分辨率缩放，不能等构造末尾
    this.settings = new Settings();
    const bench = Number(info.benchmarkLevel ?? -1);
    const mem = Number(info.memorySize || 0);
    let deviceTier = 'high';
    if ((bench > 0 && bench <= 10) || (mem > 0 && mem < 2048)) deviceTier = 'low';
    else if ((bench > 0 && bench <= 25) || (mem > 0 && mem < 4096)) deviceTier = 'mid';
    const forced = (typeof globalThis !== 'undefined' && globalThis.__RENDER_TIER) || info.renderTier;
    const forcedTier = (forced === 'low' || forced === 'mid' || forced === 'high') ? forced : null;
    this._deviceTier = deviceTier;
    this._forcedTier = forcedTier;
    let tier = deviceTier;
    const prefQ = this.settings.quality;
    if (prefQ === 'low' || prefQ === 'mid' || prefQ === 'high') tier = prefQ;
    if (forcedTier) tier = forcedTier;
    this.renderTier = tier;
    this.renderScale = this._scaleForTier(tier);
    this._appliedScale = this.renderScale;
    this._rawDpr = Math.max(1, Number(info.pixelRatio || 1));
    this.dpr = Math.min(this._rawDpr, this._dprCapForTier(tier));
    // 画布尺寸只认「整窗」：安全区只收 UI 排版区，绝不缩 canvas 本身
    this.viewW = Math.max(1, Math.round(info.windowWidth || 1));
    this.viewH = Math.max(1, Math.round(info.windowHeight || 1));
    canvas.width = Math.floor(this.viewW * this.dpr);
    canvas.height = Math.floor(this.viewH * this.dpr);
    this._applyCanvasCss(this.viewW, this.viewH);

    // 主 canvas = 2D（水下生物/船/鱼/UI）；两层水体由离屏 GL canvas 渲染后 drawImage 合成
    this.ctx = canvas.getContext('2d');
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 世界层离屏：仅在降级档启用，合成时放大回屏幕；UI 之后直接在主 canvas 绘制
    this.worldDpr = Math.max(0.5, this.dpr * this.renderScale);
    this.worldCanvas = null;
    this.worldCtx = null;
    if (this.renderScale < 1) {
      this.worldCanvas = tt.createCanvas();
      this.worldCanvas.width = Math.floor(this.viewW * this.worldDpr);
      this.worldCanvas.height = Math.floor(this.viewH * this.worldDpr);
      this.worldCtx = this.worldCanvas.getContext('2d');
      this.worldCtx.setTransform(this.worldDpr, 0, 0, this.worldDpr, 0, 0);
    }

    // GL 上下文只有一个：海底与水面两趟复用同一 canvas，每次渲染后立即合成
    this.glCanvas = tt.createCanvas();
    this.glCanvas.width = this.worldCanvas ? this.worldCanvas.width : canvas.width;
    this.glCanvas.height = this.worldCanvas ? this.worldCanvas.height : canvas.height;
    // GL 上下文在首帧后再建（见 _initWorld）：菜单底图由 keyart 铺满，不依赖海面

    // 像素特效层（pixelfx）：保留对象池接口，但不再生成发光爆点/命中光圈
    this.fx = new FxLayer();
    // 攻击特效层：三段式命中/开火/爆炸表现，纯表现层不碰结算
    this.vfx = new Vfx();
    // 像素特效层挂到战斗特效层：命中/爆炸/沉船按档位生成，vfx 未接入时自动跳过
    this.vfx.attachFx(this.fx);
    // 画面档位：low 关后处理/少粒子，mid 保留分级，high 全开（移动端 60fps 优先）
    this._fxTierBase = tier === 'low' ? 0 : tier === 'mid' ? 1 : 2;
    // 设置里勾「降低特效」时一律压到 0 档（粒子/像素特效/后处理同时收掉）
    this._fxTier = this.settings.reduceFx ? 0 : this._fxTierBase;
    this.vfx.setQuality(this._fxTier);
    this.fx.setQuality(this._fxTier);
    // 屏幕空间后处理：只保留极轻色彩分级；无轮廓光/无脉冲/无泛光（不读回画布）
    this.postfx = new PostFX(this.settings.reduceFx || tier === 'low' ? 'low' : tier);
    this.mode = createMode('solo');

    // 每日种子（§7.1 每日种子排行榜的低成本起点）：默认当天；
    // 分享/挑战链接携带 seed 时沿用同一条航线（tt 启动参数优先，开发页回退 location.search）
    const today = new Date();
    this.seed = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    try {
      let q = null;
      if (typeof tt !== 'undefined' && typeof tt.getLaunchOptionsSync === 'function') {
        const opt = tt.getLaunchOptionsSync();
        q = opt && opt.query;
      }
      if (!q && globalThis.location && globalThis.location.search) {
        q = Object.fromEntries(new URLSearchParams(globalThis.location.search));
      }
      const s = q && q.seed != null ? String(q.seed).trim() : '';
      if (/^[0-9A-Za-z_-]{4,32}$/.test(s)) this.seed = s;
    } catch (e) { /* 平台不支持启动参数：回退当天种子 */ }

    // 平台能力（安全区/前后台/分享/录屏）
    // 没有 tt API 的环境由 Settings/Platform 内部静默降级
    this.platform = new Platform();
    this.safe = this.platform.safe;
    this._clampSafe();
    this._hidden = false;

    // 首屏优先出菜单：海床/水面烘焙（模拟器实测 ~3.2s）挪到首帧之后，见 _ensureWorld
    this.input = new Input(this.canvas, this.viewW, this.viewH);
    this._worldReady = false;

    // 局外成长（§3 循环闭合）：遗物与船坞改造存在本地存储里
    this.meta = new Meta();
    // 每日种子排行榜 + 激励视频广告（§10 / §11 第六步）
    this.lb = new Leaderboard();
    this.ads = new Ads();
    this._pending = null;      // 未落库的结算（复活/翻倍会在落库前改写）
    // 回访钩子：每日目标（本地进度/领取）+ 首局引导/新手护航
    this.daily = new Daily();
    this.onboarding = new Onboarding();
    this._noviceArmed = false; // 只有玩家主动点「开始/再来一局」才给新手减伤，避免影响无头模拟

    // 生成素材（图标 / 主菜单主视觉）：异步加载，未就绪时各 UI 自动退回原样式
    this.images = new Images({ low: tier === 'low' });
    this.images.loadAll();

    // 音效与音乐（附录待补）：程序化合成，环境不支持时静默降级
    // 低端机把声部预算/分层一起收窄（见 js/audio.js 的 low 档）
    this.sound = new Sound({ tier });
    // 设置里的音乐/音效/画面档位/战斗反馈开关即时生效（不打断已排队的节点，只改总线增益）
    this.settings.subscribe(() => {
      this._applyAudioSettings();
      this._applyPresentationSettings();
      this._applyFeedbackSettings();
    });
    this._applyAudioSettings();

    // 上线观测：轻量事件 + 崩溃上报（本地缓存/失败退避/可后台关闭，不阻塞主循环）
    this.telemetry = new Telemetry({
      context: {
        platform: info.platform || '', model: info.model || '', system: info.system || '',
        tier, dpr: this.dpr, w: this.viewW, h: this.viewH,
      },
    });
    globalThis.__telemetry = this.telemetry; // 调试入口：__telemetry.debug()

    // 主菜单（首页）：船/模式/开始游戏都在这一页，后续内容挂这里
    this.scene = 'menu';
    this.menu = new Menu(this.viewW, this.viewH, this.meta, this.images, this.lb, this.settings, { tier, daily: this.daily, sound: this.sound });
    this.menu.setSafeArea(this.safe, this.viewW, this.viewH);
    // 主菜单在背景绘制后叠一层轻分级（UI 文字保持原生清晰、不被后处理影响）
    this.menu.postfx = this.postfx;
    this.result = new Result(this.viewW, this.viewH, this.images);
    this.fade = 0;               // 进局淡入
    this._fadeDur = transitionDuration('enter', this.settings.reduceMotion);
    this._menuTrans = null;      // 回菜单转场
    this._bossTrans = null;      // Boss 入场后转场
    this._bossIntroWas = false;
    this._transLog = [];         // 转场实测记录（探针/报告读取）
    this.paused = false;         // 局内暂停（纸签 + 两个按钮）
    this._pauseBtns = null;
    this._lastPauseAt = 0;
    this.input.enabled = false;  // 菜单态不接管摇杆
    // 返回 true = 点击被 UI 消费（不再成为摇杆原点）
    this.input.onTap = (x, y, primary = true) => {
      this.sound.unlock();   // 首次触摸恢复音频上下文
      if (this.uikit && this.uikit.active) {
        if (primary) this.uikit.onTap(x, y);
        return true;
      }
      if (this.scene === 'menu') {
        // 多指同帧按下：只让主触点操作菜单，其他触点吞掉，避免一次按下触发两个面板动作
        if (!primary) return true;
        // 每日目标领取与普通点击分开：领取成功用奖励音，其余保持轻量 UI 回执
        const claimedBefore = this.daily && this.daily.state ? Object.keys(this.daily.state.claimed).length : -1;
        const act = this.menu.onTap(x, y);
        const claimedAfter = this.daily && this.daily.state ? Object.keys(this.daily.state.claimed).length : -1;
        if (claimedBefore >= 0 && claimedAfter > claimedBefore) this.sound.play('item');
        else this.sound.play(this.menu._lastSfx || 'ui_btn');
        if (act === 'start') { this._noviceArmed = true; this.startRun(); }
        else if (act === 'world' && this.enterWorld) this.enterWorld();
        else if (act === 'online') this.startOnline();
        return true;
      }
      // 撤离结算：复活 / 遗物翻倍 / 再来一局 / 回主菜单
      if (this.scene === 'result') {
        if (!primary) return true;
        const act = this.result.onTap(x, y);
        // 结算页按钮统一给一次轻量回执；daily-claim 由 _claimDaily 按成功/失败选音
        if (act && act !== 'daily-claim') {
          const kind = /^disabled/.test(act) ? 'ui_error'
            : (act === 'again' || act === 'menu' || act === 'endgame') ? 'ui_confirm' : 'ui_btn';
          this.sound.play(kind);
        }
        if (act === 'again') {
          if (this.online) {
            // 仅房主发 room/rematch；客机按钮禁用，收到 room-rematched 后自动进新局
            if (!this.onlineSession || this.onlineSession.role !== 'host') return true;
            this._settleRun();
            this._toMenu();
            this.menu.showLobby = true;
            this.menu.requestRematch();
          } else {
            // P21-18：再战复用上次模式/船/初始武器，但仍先回战前备战确认/可改
            this._settleRun();
            this._prepareAgain();
          }
        }
        else if (act === 'menu') { this._settleRun(); this._toMenu(); }
        else if (act === 'revive') this._reviveByAd();
        else if (act === 'double') this._doubleRelics();
        else if (act === 'share') this._shareResult();
        else if (act === 'record') this._shareRecord();
        else if (act === 'daily-claim') this._claimDaily();
        else if (act === 'endgame' && typeof this._enterEndgameNext === 'function') this._enterEndgameNext();
        // 禁用按钮也要有回执：否则玩家只会看到「点了没反应」
        else if (act === 'disabled-ad') {
          this.result.flashNotice(this.ads.available ? '本局遗物已翻倍 · 不能重复' : '广告未配置 · 暂不可用');
        }
        else if (act === 'disabled-again') this.result.flashNotice('等待房主重开');
        return true;
      }
      // 局内：升级三选一（含重抽）
      if (this.levelup.active) {
        // 升级态只认主触点：另一根手指不参与选卡，防止一次多指按下连选两级
        if (!primary) return true;
        const idx = this.levelup.onTap(x, y);
        if (idx === 'reroll') this._rerollChoices();
        else if (idx >= 0) this._pickChoice(idx);
        return true;
      }
      // P20-09 暂停：暂停态只认暂停面板两个按钮；未暂停时先命中暂停纸签
      if (this.scene === 'game' && this.paused) {
        if (!primary) return true;
        this._pauseTap(x, y);
        return true;
      }
      if (this.scene === 'game' && !this.online && this._pauseBtnHit(x, y)) {
        this.openPause();
        return true;
      }
      // 局内：关键演出（海图引入/进化/BOSS 登场）点击任意处立即跳过
      if (this.hud && this.hud.skipCutscene && this.hud.skipCutscene()) return true;
      // 局内 HUD 画在安全区内：点击坐标同步减去安全区内边距
      const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const ux = x - sa.left, uy = y - sa.top;
      const sw = this.viewW - sa.left - sa.right;
      const sh = this.viewH - sa.top - sa.bottom;
      // 联机 PvP 2.0：先给非模态三选一面板；未命中再走道具/大招/摇杆
      if (this.online && this.mode && this.mode.onTap && this.mode.onTap(ux, uy, sw, sh, primary)) return true;
      // 局内：点击血条下方的道具槽使用道具
      if (this._tapItem(ux, uy, sw)) return true;
      // 局内：点击主动大招按钮（旧操作 A 走这里；新操作 B 由技能热区在按下的同一帧触发）
      if (this.settings.legacyControls) {
        const sid = this.hud.hitSkill(ux, uy, sw, sh, this.players.length);
        if (sid >= 0) { this._castSkill(this.players[sid]); return true; }
      }
      return false;
    };

    // 操作轴：按钮由 Input 在摇杆之前命中；按下冲刺、按住蓄力、拖动瞄准、松开发射。
    this.input.onZoneDown = (zone, x, y, touchId) => {
      this.sound.unlock();
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      const p = this.players[zone.playerId];
      if (!p || !p.actions || p.wreck || p.ship.hp <= 0) return;
      if (zone.kind === 'dash') this._tryDash(p);
      else if (zone.kind === 'skill') {
        this._castSkill(p);
        this._noteGuide('dash');
      } else if (zone.kind === 'charge') {
        p.actions.startCharge(p, x, y, touchId);
        this._noteGuide('dash');
      }
    };
    this.input.onZoneMove = (zone, x, y, touchId) => {
      if (zone.kind !== 'charge' || !this.players) return;
      const p = this.players[zone.playerId];
      if (p && p.actions) p.actions.aimDrag(x, y, touchId);
    };
    this.input.onZoneUp = (zone, x, y, touchId) => {
      if (zone.kind !== 'charge' || !this.players) return;
      const p = this.players[zone.playerId];
      if (!p || !p.actions) return;
      if (this.scene !== 'game' || (this.levelup && this.levelup.active)) p.actions.cancelCharge();
      else p.actions.releaseCharge(this, p, touchId);
    };
    // 双击冲刺只属于旧操作（A）；新操作（B）取消隐藏手势，冲刺只走明确按钮/键盘/手柄
    this.input.onDoubleTap = this.settings.legacyControls ? (x, y) => {
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      const id = this.players.length > 1 ? (x >= this.viewW / 2 ? 1 : 0) : 0;
      const p = this.players[id];
      if (p && p.actions && !p.wreck && p.ship.hp > 0) this._tryDash(p);
    } : null;
    // 键盘（Space/J 冲刺，K/L/E 风暴之眼）与手柄（A/RT 冲刺，B/X 风暴之眼）：只复用现有动作
    this.input.onAltDash = (pid) => {
      this.sound.unlock();
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      const p = this.players[pid] || this.players[0];
      if (p && p.actions && !p.wreck && p.ship.hp > 0) this._tryDash(p);
    };
    this.input.onAltSkill = (pid) => {
      this.sound.unlock();
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      const p = this.players[pid] || this.players[0];
      if (p) this._castSkill(p);
    };
    // P20-09 暂停快捷键：Esc / P（不占触控；仅单人/同屏离线局）
    try {
      if (typeof window !== 'undefined' && window.addEventListener) {
        this._onPauseKey = (e) => {
          if (!e || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
          if (this.scene !== 'game' || this.online || (this.levelup && this.levelup.active)) return;
          try { e.preventDefault(); } catch (err) { /* ignore */ }
          if (this.paused) this.closePause(true);
          else this.openPause();
        };
        window.addEventListener('keydown', this._onPauseKey);
      }
    } catch (e) { /* 无 window 环境：仅触控暂停按钮 */ }

    // 前后台恢复：隐藏时暂停推进并清空时间基准，回前台不会一次性补进一大段 dt
    this.platform.onHide(() => {
      this._hidden = true;
      this.lastTs = 0;
      if (this.input) this.input.reset();
      this._cancelCharges();
      if (this.sound) this.sound.suspend();   // 切后台：挂起音频上下文，停止持续音与调度
    });
    this.platform.onShow(() => {
      this._hidden = false;
      this.lastTs = 0;
      if (this.sound) this.sound.resume();
      // 回前台后系统信息可能已变（分屏/旋转/折叠屏）：整窗与安全区一起重算
      this._resizeViewport();
    });
    this._bindViewportEvents();
    this._resizeViewport();
    this._applyPresentationSettings(true);

    this.lastTs = 0;
    this.running = false;
    this.hitstop = 0;            // 命中顿帧（中/重档才触发）
    this._hitstopLock = 0;       // 顿帧最小间隔：连续命中不叠成"世界冻住"
    this._hitstopWin = { t: 0, used: 0 }; // 顿帧预算窗口（t=窗口内已过秒数，used=已用顿帧秒数）
    this._xpOrbPool = [];       // 经验荧光对象池（掉落/拾取不再逐颗 new）
    this.events = [];
    this.wakeParticles = [];
    this._wakePool = [];      // 尾迹/白沫对象池
    this._maxWakes = 400;     // 场上尾迹上限（双人高速满帆也不无界增长）
    this._wakeAcc = 0;
    this._debugBaseOnly = false; // 诊断开关：只显示海底合成层
    this._showProf = false;      // 渲染耗时剖面（需要时打开）
    // 性能预算剖面：把每帧拆成 海面/实体/AI/HUD 四段，记录最近 600 帧供 p50/p95/p99 统计
    this._prof = {
      on: false, acc: null, samples: [], max: 600,
      tUpdate: 0, tRender: 0, tFrame: 0, _last: 0, _frameStart: 0, _t0: 0,
    };
    // P20-02 组件示例页：真实构建内可由 ?uikit=1 或 设置→组件样张 打开
    this.uikit = new UiKit(this.viewW, this.viewH, { safe: this.safe });
    this.uikit.resize(this.viewW, this.viewH);
    this.menu.onUiKit = () => this.openUiKit();
    this._uikitLaunch = false;
    try {
      let q = null;
      if (typeof tt !== 'undefined' && typeof tt.getLaunchOptionsSync === 'function') {
        const opt = tt.getLaunchOptionsSync();
        q = opt && opt.query;
      }
      if (!q && globalThis.location && globalThis.location.search) q = Object.fromEntries(new URLSearchParams(globalThis.location.search));
      const v = q && (q.uikit != null ? q.uikit : q.kit);
      this._uikitLaunch = v === '1' || v === 1 || v === true || v === '';
    } catch (e) { /* 平台无启动参数 */ }
    if (this._uikitLaunch) this.openUiKit();
    this._syncSaveNotices();
  }

  openUiKit() {
    if (!this.uikit) this.uikit = new UiKit(this.viewW, this.viewH, { safe: this.safe });
    this.uikit.resize(this.viewW, this.viewH);
    this.uikit.setSafe(this.safe);
    if (this.menu) { this.menu.showSettings = false; this.menu.showFeedback = false; }
    this.uikit.open();
  }

  // 存档异常提示：升级/损坏/降级都汇总成一条可查文案（菜单提示 + 平台 toast），
  // 正常读档路径返回空数组，不改变任何界面布局与玩法。
  _syncSaveNotices() {
    const list = getSaveNotices();
    this.saveNotices = list;
    this.saveNoticeText = list.map((n) => n.text).join('；');
    if (this.menu && typeof this.menu.setSaveNotice === 'function') this.menu.setSaveNotice(this.saveNoticeText);
    flushSaveNoticeToast();
    return list;
  }

  // canvas 的 CSS 尺寸必须等于整窗（不是安全区）：否则右侧/底部会露白
  _applyCanvasCss(w, h) {
    const c = this.canvas;
    if (c && c.style) {
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    }
  }

  // 尺寸监听的四个时机：首帧前（构造末尾）、resize、横竖屏切换、切后台回前台
  _bindViewportEvents() {
    const onResize = (res) => { try { this._resizeViewport(res); } catch (e) { /* 尺寸异常不拖垮主循环 */ } };
    try {
      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('resize', () => onResize());
        window.addEventListener('orientationchange', () => setTimeout(() => onResize(), 80));
      }
    } catch (e) { /* 非浏览器环境 */ }
    try {
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            if (this.sound) this.sound.suspend();
          } else {
            if (this.sound) this.sound.resume();
            onResize();
          }
        });
      }
    } catch (e) { /* ignore */ }
    try {
      if (typeof tt !== 'undefined' && typeof tt.onWindowResize === 'function') tt.onWindowResize(onResize);
    } catch (e) { /* 平台不支持窗口尺寸事件 */ }
  }

  // 真机铺满：部分机型 windowWidth/windowHeight 扣掉了状态栏/导航条，
  // 直接拿它设 canvas 会在右侧/底部留黑边。只要屏幕与窗口同向且尺寸接近，
  // 就用 screenWidth/screenHeight 作为画布与渲染视口，安全区再由 platform 单独扣。
  _fullWindowSize(sys, w, h) {
    let sw = Math.round((sys && sys.screenWidth) || 0);
    let sh = Math.round((sys && sys.screenHeight) || 0);
    if (sw < 2 || sh < 2) return { w, h };
    // 部分机型在横屏下仍按竖屏顺序上报 screenWidth/screenHeight：先按窗口方向校正
    if ((w >= h) !== (sw >= sh)) { const t = sw; sw = sh; sh = t; }
    const close = sw / Math.max(1, w) < 1.35 && sh / Math.max(1, h) < 1.35;
    if (close && sw >= w && sh >= h) return { w: sw, h: sh };
    return { w, h };
  }

  // 统一尺寸入口：后备缓冲、CSS、排版视口、相机、各 UI 面板一次对齐
  _resizeViewport(info = null) {
    let sys = info && info.windowWidth ? info : null;
    if (!sys) {
      try { sys = tt.getSystemInfoSync(); } catch (e) { sys = null; }
    } else if (sys && !sys.screenWidth) {
      // onWindowResize 只带窗口尺寸：补齐屏幕尺寸再判断铺满
      try {
        const si = tt.getSystemInfoSync();
        sys = Object.assign({}, sys, { screenWidth: si.screenWidth, screenHeight: si.screenHeight });
      } catch (e) { /* ignore */ }
    }
    const winW = Math.max(1, Math.round((sys && sys.windowWidth) || (typeof window !== 'undefined' && window.innerWidth) || this.viewW));
    const winH = Math.max(1, Math.round((sys && sys.windowHeight) || (typeof window !== 'undefined' && window.innerHeight) || this.viewH));
    const full = this._fullWindowSize(sys, winW, winH);
    const w = Math.max(1, full.w);
    const h = Math.max(1, full.h);
    this._rawDpr = Math.max(1, Number((sys && sys.pixelRatio) || this._rawDpr || this.dpr || 1));
    const dpr = Math.min(this._rawDpr, this._dprCapForTier(this.renderTier));
    const same = w === this.viewW && h === this.viewH && dpr === this.dpr;
    // 尺寸没变也要保证 CSS 铺满（部分容器只改 CSS，不改 systemInfo）
    this._applyCanvasCss(w, h);
    if (same) {
      // 回前台可能只改安全区不改窗口尺寸：这里仍要刷新排版区
      this.safe = this.platform ? this.platform.refreshSafeArea() : this.safe;
      this._clampSafe();
      if (this.menu) this.menu.setSafeArea(this.safe, this.viewW, this.viewH);
      this._updateActionZones();
      return false;
    }

    // 相机保持画面中心不跳：旧中心 → 新视口下重新定位
    const cam = this.camera;
    const z = (cam && cam.zoom) || 1;
    const cx = cam ? cam.x + cam.viewW / 2 : 0;
    const cy = cam ? cam.y + cam.viewH / 2 : 0;

    this.viewW = w;
    this.viewH = h;
    this.dpr = dpr;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.worldDpr = Math.max(0.5, dpr * this.renderScale);
    if (this.worldCanvas && this.renderScale < 1) {
      this.worldCanvas.width = Math.floor(w * this.worldDpr);
      this.worldCanvas.height = Math.floor(h * this.worldDpr);
      this.worldCtx.setTransform(this.worldDpr, 0, 0, this.worldDpr, 0, 0);
      this.glCanvas.width = this.worldCanvas.width;
      this.glCanvas.height = this.worldCanvas.height;
    } else {
      this.glCanvas.width = this.canvas.width;
      this.glCanvas.height = this.canvas.height;
    }

    if (cam) {
      cam.viewW = w / z;
      cam.viewH = h / z;
      cam.x = cx - cam.viewW / 2;
      cam.y = cy - cam.viewH / 2;
      if (typeof cam._clamp === 'function') cam._clamp();
    }

    this.safe = this.platform ? this.platform.refreshSafeArea() : this.safe;
    this._clampSafe();
    if (this.menu) this.menu.setSafeArea(this.safe, w, h);
    if (this.uikit) { this.uikit.resize(w, h); this.uikit.setSafe(this.safe); }
    if (this.result) {
      this.result.w = w;
      this.result.h = h;
      if (this.result.active && typeof this.result._layout === 'function') this.result._layout();
    }
    if (this.levelup) {
      this.levelup.w = w;
      this.levelup.h = h;
      if (typeof this.levelup._layout === 'function') this.levelup._layout();
    }
    if (this.input) {
      this.input.screenW = w;
      this.input.screenH = h;
      this.input.setMode(this.input.mode);
    }
    this._cancelCharges();
    this._updateActionZones();
    return true;
  }

  // 安全区内边距上限：异常/竖屏系统信息不至于把 HUD 挤成一团
  _clampSafe() {
    const s = this.safe;
    if (!s) return;
    const mx = Math.max(0, this.viewW * 0.18);
    const my = Math.max(0, this.viewH * 0.18);
    s.left = Math.max(0, Math.min(s.left || 0, mx));
    s.right = Math.max(0, Math.min(s.right || 0, mx));
    s.top = Math.max(0, Math.min(s.top || 0, my));
    s.bottom = Math.max(0, Math.min(s.bottom || 0, my));
  }

  _applyAudioSettings() {
    if (!this.sound || !this.settings) return;
    this.sound.setMusicOn(this.settings.music);
    this.sound.setSfxOn(this.settings.sfx);
    if (this.sound.setMusicVolume) this.sound.setMusicVolume(this.settings.musicVolume);
    if (this.sound.setSfxVolume) this.sound.setSfxVolume(this.settings.sfxVolume);
  }

  // 画面质量三档：高/中/低分别决定世界分辨率缩放、DPR 上限与特效档
  _scaleForTier(tier) {
    return tier === 'low' ? 0.62 : tier === 'mid' ? 0.8 : 1;
  }

  _dprCapForTier(tier) {
    // 高端屏超采样 2.5x（比 2x 再清晰一档，内存/填充率仍可控）；中端 2x；低端 1.5x
    return tier === 'low' ? 1.5 : tier === 'mid' ? 2 : 2.5;
  }

  _fxReduced() {
    return !!(this.settings && this.settings.reduceFx);
  }

  // 运行时切换世界层分辨率（高 1.0 / 中 0.8 / 低 0.62）：UI 始终走原生 DPR
  _setRenderScale(scale) {
    const next = Math.max(0.5, Math.min(1, Number(scale) || 1));
    this.renderScale = next;
    this._appliedScale = next;
    if (!this.canvas) return;
    const w = this.viewW || 1, h = this.viewH || 1;
    const d = this.dpr || 1;
    this.worldDpr = Math.max(0.5, d * next);
    if (next < 1) {
      if (!this.worldCanvas) {
        this.worldCanvas = tt.createCanvas();
        this.worldCtx = this.worldCanvas.getContext('2d');
      }
      const ww = Math.max(1, Math.floor(w * this.worldDpr));
      const wh = Math.max(1, Math.floor(h * this.worldDpr));
      if (this.worldCanvas.width !== ww || this.worldCanvas.height !== wh) {
        this.worldCanvas.width = ww;
        this.worldCanvas.height = wh;
      }
      if (this.worldCtx) this.worldCtx.setTransform(this.worldDpr, 0, 0, this.worldDpr, 0, 0);
    }
    if (this.glCanvas) {
      const gw = next < 1 && this.worldCanvas ? this.worldCanvas.width : this.canvas.width;
      const gh = next < 1 && this.worldCanvas ? this.worldCanvas.height : this.canvas.height;
      if (this.glCanvas.width !== gw || this.glCanvas.height !== gh) {
        this.glCanvas.width = gw;
        this.glCanvas.height = gh;
      }
    }
  }

  // 画面设置总入口：设置面板改任意项、进入世界、新开一局都会调用。
  // 只改表现层档位，不碰地图/武器/伤害/节奏等玩法数据。
  _applyPresentationSettings(initial = false) {
    if (!this.settings) return;
    const pref = this.settings.quality;
    const nextTier = this._forcedTier
      || ((pref === 'low' || pref === 'mid' || pref === 'high') ? pref : this._deviceTier)
      || this.renderTier;
    this.renderTier = nextTier;
    const nextScale = this._scaleForTier(nextTier);
    this._appliedScale = this._appliedScale ?? this.renderScale;
    if (nextScale !== this._appliedScale) this._setRenderScale(nextScale);
    const cap = this._dprCapForTier(nextTier);
    const wantDpr = Math.min(this._rawDpr || this.dpr || 1, cap);
    if (!initial && Math.abs(wantDpr - this.dpr) > 1e-4) {
      try { this._resizeViewport(); } catch (e) { /* 尺寸刷新失败不影响下一帧 */ }
    }
    const reduceFx = this.settings.reduceFx;
    // 低端自动降级（连续 2s <45fps）与「降低特效」同样收掉特效/biome 细节；降低后不自动回弹
    const autoLow = !!this._lowQuality;
    const lowFx = reduceFx || autoLow;
    this._fxTierBase = nextTier === 'low' ? 0 : nextTier === 'mid' ? 1 : 2;
    // P18-C1 特效档位（自动跟随设备/画质档，或显式 高·中·低）与 E5 降低特效合并
    const prefFx = this.settings.fxPref;
    let fxTier = prefFx === 'low' ? 0 : prefFx === 'mid' ? 1 : prefFx === 'high' ? 2 : this._fxTierBase;
    if (lowFx) fxTier = 0;
    this._fxTier = fxTier;
    // 降低特效/显式画质档/自动降级锁定后，不再让 vfx 帧预算自动把档位升回去；仅「自动」档允许自适应
    if (this.vfx) {
      this.vfx.autoQuality = !lowFx && pref === 'auto' && prefFx === 'auto';
      this.vfx.setQuality(this._fxTier);
    }
    if (this.fx) this.fx.setQuality(this._fxTier);
    if (this.postfx) this.postfx.setTier((lowFx || nextTier === 'low') ? 'low' : nextTier);
    if (this.seaGL) {
      if (this.seaGL.setTier) this.seaGL.setTier(nextTier);
      if (this.seaGL.setLowQuality) this.seaGL.setLowQuality(lowFx || nextTier === 'low');
    }
    if (this.fishSchool && this.fishSchool.setTier) this.fishSchool.setTier(nextTier);
    if (this.menu && this.menu.bg && this.menu.bg.setTier) this.menu.bg.setTier(nextTier);
    this._maxWakes = (lowFx || nextTier === 'low') ? 180 : 400;
    this._fxTierApplied = this._fxTier;
    this._applyFeedbackSettings();
    return { tier: nextTier, renderScale: this.renderScale, dpr: this.dpr, fxTier: this._fxTier, reduceShake: this.settings.reduceShake, reduceFx };
  }

  // P18-C1 打击反馈设置 → 摄像机/鱼闪白/特效档/击退倍率 即时生效
  _applyFeedbackSettings() {
    const s = this.settings;
    if (!s) return;
    const shake = s.reduceShake ? 0 : s.shakeScale;
    if (this.camera) {
      if (this.camera.setShakeScale) this.camera.setShakeScale(shake);
      else this.camera.shakeScale = shake;
    }
    if (this.fishSchool) {
      const fl = s.flashScale;
      this.fishSchool.hitFlashOn = fl > 0;
      this.fishSchool.hitFlashDecay = fl >= 0.9 ? 1 / 0.06 : fl > 0 ? 1 / 0.035 : 0;
    }
    if (this.players) {
      for (const p of this.players) {
        if (p && p.ship) p.ship.knockScale = s.knockScale;
      }
    }
    // 特效档位：自动跟随设备档 / 显式 高·中·低；E5 降低特效与自动降级压到 0 档
    const pref = s.fxPref;
    const lowFx = !!s.reduceFx || !!this._lowQuality;
    let q = pref === 'low' ? 0 : pref === 'mid' ? 1 : pref === 'high' ? 2 : this._fxTierBase;
    if (lowFx) q = 0;
    this._fxTier = q;
    if (this.vfx) this.vfx.setQuality(q);
    if (this.fx && this.fx.setQuality) this.fx.setQuality(q);
    if (this.hud) this.hud.effectsLevel = q === 0 ? 'low' : q === 1 ? 'mid' : 'high';
    if (this.seaGL && this.seaGL.setLowQuality) {
      // 低特效档/E5 降低特效压低战斗粒子与海面细节，不改变世界渲染分辨率（性能降级走 _lowQuality）
      this.seaGL.setLowQuality(!!s.reduceFx || this._lowQuality || this.renderTier === 'low');
    }
  }

  // 调试/探针：读当前反馈规格与有效设置（只读）
  getFeedbackSpec() {
    return feedbackSpec(this.settings);
  }

  // ── P20-09 统一转场记录 + 暂停（纸签 + 两个按钮）──────────────────────
  _logTransition(kind, dur) {
    const rec = {
      kind, durMs: Math.round(Math.max(0, dur) * 1000),
      inputLockMs: TRANSITION_INPUT_LOCK,
      at: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now())),
    };
    this._transLog.push(rec);
    if (this._transLog.length > 24) this._transLog.shift();
    return rec;
  }

  _startBossTransition() {
    const dur = transitionDuration('boss', this.settings && this.settings.reduceMotion);
    if (dur <= 0) return;
    this._bossTrans = { t: 0, dur };
    this._logTransition('boss', dur);
  }

  // 探针/报告读取：统一规格 + 最近转场实测
  transitionInfo() {
    return {
      spec: transitionSpec(),
      log: this._transLog.slice(),
      active: {
        enter: this.fade > 0 ? 'enter' : null,
        boss: this._bossTrans ? 'boss' : null,
        menu: this._menuTrans ? 'menu' : null,
        result: (this.result && this.result.active && this.result.time < (this.result.appearDur || 0.36)) ? 'result' : null,
      },
      paused: !!this.paused,
    };
  }

  _pauseBtnRect(sw, sh) {
    const portrait = sw < 520;
    const w = 52, h = 24;
    // 竖屏左移：暂停 52×44 有效热区与右下冲刺键 (r+6) 热区留出间隔，避免重叠带内暂停抢点击
    if (portrait) return { x: Math.round(sw / 2 - w / 2 - 14), y: Math.round(sh - 62), w, h };
    return { x: Math.round(sw / 2 - w / 2), y: 54, w, h };
  }

  _pauseBtnHit(x, y) {
    const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
    const sw = Math.max(160, this.viewW - sa.left - sa.right);
    const sh = Math.max(160, this.viewH - sa.top - sa.bottom);
    const r = this._pauseBtnRect(sw, sh);
    const ux = x - sa.left, uy = y - sa.top;
    const hw = Math.max(r.w, 44), hh = Math.max(r.h, 44);
    const hx = r.x - (hw - r.w) / 2, hy = r.y - (hh - r.h) / 2;
    return ux >= hx && ux <= hx + hw && uy >= hy && uy <= hy + hh;
  }

  _renderPauseButton(ctx, sa, sw, sh) {
    const r = this._pauseBtnRect(sw, sh);
    const x = sa.left + r.x, y = sa.top + r.y;
    ctx.save();
    if (this.hud && typeof this.hud._paperTag === 'function') {
      this.hud._paperTag(ctx, x, y, r.w, r.h, {
        fill: C.paperHi, stroke: tokAlpha(C.paperShadow, 0.95), accent: C.cinnabar,
      });
    } else {
      inkCut(ctx, { x, y, w: r.w, h: r.h }, 4);
      ctx.fillStyle = C.paper;
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.paperShadow, 0.95);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    brassTicks(ctx, x + 8, y + r.h - 2, r.w - 16, 4, { dir: 'up', len: 2, alpha: 0.42 });
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold 11px ${FONT.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('暂停', Math.round(x + r.w / 2 + 3), Math.round(y + r.h / 2 + 1));
    ctx.restore();
  }

  openPause() {
    if (this.scene !== 'game' || this.online || this.paused) return false;
    if (this.levelup && this.levelup.active) return false;
    this.paused = true;
    if (this.input) this.input.reset();
    this._cancelCharges();
    if (this.sound) this.sound.play('ui_btn');
    return true;
  }

  closePause(resume = true) {
    if (!this.paused) return false;
    this.paused = false;
    this._pauseBtns = null;
    if (this.input) this.input.reset();
    if (this.sound) this.sound.play(resume ? 'ui_confirm' : 'ui_cancel');
    return true;
  }

  _pauseTap(x, y) {
    const b = this._pauseBtns;
    if (!b) return;
    const hit = (r) => {
      if (!r) return false;
      const hw = Math.max(r.w, 44), hh = Math.max(r.h, 44);
      const hx = r.x - (hw - r.w) / 2, hy = r.y - (hh - r.h) / 2;
      return x >= hx && x <= hx + hw && y >= hy && y <= hy + hh;
    };
    if (hit(b.continue)) { this.closePause(true); return; }
    if (hit(b.menu)) {
      this.paused = false;
      this._pauseBtns = null;
      if (this.input) this.input.reset();
      if (this.sound) this.sound.play('ui_cancel');
      this._toMenu();
      return;
    }
  }

  _renderPauseOverlay(ctx, w, h) {
    const portrait = w < 520;
    ctx.save();
    ctx.fillStyle = tokAlpha(C.inkWash, 0.84);
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(w - 32, portrait ? 360 : 420);
    const ph = Math.min(h - 32, portrait ? 292 : 272);
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    PaperCard(ctx, p, { cut: 12, nails: true, innerLine: true, fill: C.paper });
    brassTicks(ctx, p.x + 18, p.y + p.h - 10, p.w - 36, 12, { dir: 'up', len: 3, alpha: 0.48 });
    // 纸签：暂停
    const tagW = 74, tagH = 24;
    const tx = p.x + pw / 2 - tagW / 2, ty = p.y + 18;
    inkCut(ctx, { x: tx, y: ty, w: tagW, h: tagH }, 4);
    ctx.fillStyle = C.paperHi;
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.cinnabar, 0.9);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = C.cinnabar;
    ctx.fillRect(tx + 2.5, ty + 5, 2.5, tagH - 10);
    brassNail(ctx, tx + tagW - 6, ty + tagH / 2, 1.3, { alpha: 0.9 });
    ctx.fillStyle = C.cinnabar;
    ctx.font = `bold 12px ${FONT.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('暂 停', Math.round(tx + tagW / 2), Math.round(ty + tagH / 2 + 1));

    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${portrait ? 24 : 27}px ${FONT.display}`;
    ctx.fillText('潮 流 暂 歇', Math.round(p.x + pw / 2), Math.round(p.y + 74));
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `12px ${FONT.body}`;
    ctx.fillText('航程已暂停 · 世界静止', Math.round(p.x + pw / 2), Math.round(p.y + 102));

    const gap = 12;
    const bh = 48;
    const bw = Math.min(158, Math.floor((pw - 44 - gap) / 2));
    const bx0 = p.x + (pw - (bw * 2 + gap)) / 2;
    const by = p.y + ph - 26 - bh;
    const rContinue = { x: bx0, y: by, w: bw, h: bh, id: 'pause-continue' };
    const rMenu = { x: bx0 + bw + gap, y: by, w: bw, h: bh, id: 'pause-menu' };
    this._pauseBtns = { continue: rContinue, menu: rMenu };
    PrimaryButton(ctx, rContinue, { label: '继续航行', state: 'default', labelSize: 15, arrow: false });
    SecondaryButton(ctx, rMenu, { label: '回船坞', tone: 'paper', state: 'default', size: 15, borderAlpha: 0.8 });
    brassTicks(ctx, bx0 + 8, by + bh + 6, bw * 2 + gap - 16, 10, { dir: 'down', len: 3, alpha: 0.45 });
    ctx.restore();
  }

  _toMenu() {
    const wasRun = this.scene === 'game';
    if (this.onlineSession) {
      const s = this.onlineSession;
      this.telemetry.event('online_room_leave', {
        mode: s.mode, role: s.role, room: s.roomCode || '',
        match: s.matchId || 0, runTime: +(this.director ? this.director.time : 0).toFixed(1), reason: 'menu',
      });
      try { this.onlineSession.dispose(); } catch (e) { /* ignore */ }
      this.onlineSession = null;
    }
    this.online = false;
    const fromScene = this.scene;
    this.scene = 'menu';
    this.paused = false;
    this.input.enabled = false;
    this._bossTrans = null;
    this._bossIntroWas = false;
    // P20-09 回菜单转场：从局内/结算返回时走统一 0.36s（减少动效 0.12s）
    if (fromScene !== 'menu') {
      const dur = transitionDuration('menu', this.settings && this.settings.reduceMotion);
      this._menuTrans = { t: 0, dur };
      this._logTransition('menu', dur);
    }
    // 局中直接退出：结束本局录屏，避免录像状态跨局继续（结算页退出时已由 _finishRun 停过）
    if (wasRun && this.platform.hasRecorder()) this.platform.stopRecording();
    this.result.close();
    // 离开结算/局内时清掉残留局内状态：否则菜单下仍带着 finished/顿帧/慢动作/淡入，
    // 下一局开场的头几帧会继承上一局的计时。
    this.finished = false;
    this.fade = 0;
    this.hitstop = 0;
    this._hitstopLock = 0;
    this._hitstopWin = { t: 0, used: 0 };
    this.slowmo = 0;
    if (this.levelup) this.levelup.close();
    // 回到菜单首页：关掉上次可能停留的二级面板（编队/设置/图鉴/大厅等）
    if (this.menu) {
      this.menu.showCodex = false;
      this.menu.showSettings = false;
      this.menu.showFeedback = false;
      this.menu.showHelp = false;
      this.menu.showLobby = false;
      this.menu.showShipyard = false;
      this.menu.showBoard = false;
      this.menu.showPrep = false;
    }
  }

  // P21-18 再战：回主菜单并打开战前备战（沿用上次配置，确认/可改后才出航）
  _prepareAgain() {
    this._toMenu();
    if (this.menu && typeof this.menu.openPrep === 'function') this.menu.openPrep({ from: 'again' });
  }

  // 开局阶数：船坞「加固船肋 / 改良风帆」共同决定，1 + min(船肋, 风帆)，最高第 2 阶。
  // 第 3 阶留给局内成长，船坞满级也不会一进局就"成型"。
  _shipStartStage() {
    const g = CONFIG.ship.growth;
    if (!g || !this.meta) return 1;
    const lv = Math.min(this.meta.level('hull'), this.meta.level('sail'));
    return Math.max(1, Math.min(g.startCap, 1 + lv));
  }

  _makePlayer(id, pos, useMeta = true, shipId = 'sail') {
    const ship = new Ship(pos.x, pos.y);
    ship.playerId = id;
    const cannon = new Cannon(ship);
    if (useMeta && this.meta) {
      const b = this.meta.bonus();
      ship.maxHp = CONFIG.ship.hp + b.maxHp;
      ship.hp = ship.maxHp;
      ship.metaSpeed = b.speed;
      ship.skinId = b.skin || 0;
      cannon.damageAdd = b.damage;
    }
    // 起点阶数随船坞成长；外观缩放与碰撞半径由 Ship.setStage 同步
    ship.setStage(useMeta && this.meta ? this._shipStartStage() : 1, { silent: true });
    const lightning = new Lightning(ship);
    const lantern = new Lantern(ship);
    const dolphin = new Dolphin(ship);
    const whirlpool = new Whirlpool(ship);
    const charge = new Charge(ship);
    const frost = new FrostAura(ship);
    const tentacle = new Tentacle(ship);
    const mine = new Mine(ship);
    const beacon = new Beacon(ship);
    const ballista = new Ballista(ship);
    const whalesong = new Whalesong(ship);
    const trawl = new Trawl(ship);
    const depthcharge = new DepthCharge(ship);
    const whaleoil = new WhaleOil(ship);
    const cleaver = new Cleaver(ship);
    const tether = new Tether(ship);
    const ricochet = new Ricochet(ship);
    const weapons = {
      broadside: 1, sail: 0,
      lightning: 0, lantern: 0,
      dolphin: 0, whirlpool: 0, charge: 0,
      frost: 0, tentacle: 0,
      mine: 0, beacon: 0, ballista: 0, whalesong: 0,
      trawl: 0, depthcharge: 0, whaleoil: 0,
      cleaver: 0, tether: 0, ricochet: 0,
      compass: 0, ram: 0, net: 0, school: 0, tide: 0, keel: 0,
      loader: 0, ember: 0, undertow: 0, barnacle: 0,
    };
    // 船坞解锁的武器不再开局全塞：只带"出海前挑好的装备"（meta.loadout），
    // 其余靠局内升级拿，否则一进局就五把武器，三选一没有构筑空间。
    if (useMeta && this.meta) {
      const lset = new Set(this.meta.loadout || []);
      if (lset.has('ballista')) {
        weapons.ballista = 1;
        ballista.setLevel(1);
      }
      if (lset.has('lightning')) {
        weapons.lightning = 1;
        lightning.setLevel(1);
      }
      if (lset.has('dolphin')) {
        weapons.dolphin = 1;
        dolphin.setLevel(1);
      }
      if (lset.has('tentacle')) {
        weapons.tentacle = 1;
        tentacle.setLevel(1);
      }
      if (lset.has('frost')) {
        weapons.frost = 1;
        frost.setLevel(1);
      }
      if (lset.has('whirlpool')) {
        weapons.whirlpool = 1;
        whirlpool.setLevel(1);
      }
      if (lset.has('cleaver')) {
        weapons.cleaver = 1;
        cleaver.setLevel(1);
      }
      if (lset.has('tether')) {
        weapons.tether = 1;
        tether.setLevel(1);
      }
      if (lset.has('ricochet')) {
        weapons.ricochet = 1;
        ricochet.setLevel(1);
      }
    }
    // 船型起步套件：在默认武器之上补齐，不覆盖船坞解锁的更高等级
    const shipDef = CONFIG.ships.find((s) => s.id === shipId) || CONFIG.ships[0];
    // shipType 只驱动外观分层（蓝图船沿用既有船体贴图/船型标记，不重绘美术）；
    // shipId/rule 交给规则层，避免蓝图船把规则混进美术分支。
    ship.shipId = shipDef.id;
    ship.shipType = shipDef.mark || shipDef.id;
    ship.artHullId = shipDef.art || (ship.shipType === 'ram' ? 'shipRamHull'
      : ship.shipType === 'lantern' ? 'shipLanternHull' : 'shipMainHull');
    ship.shipRule = shipDef.rule || '';
    ship.ruleCfg = shipDef.ruleCfg || {};
    const comps = {
      lightning, lantern, dolphin, whirlpool, charge, frost, tentacle,
      mine, beacon, ballista, whalesong, trawl, depthcharge, whaleoil,
      cleaver, tether, ricochet,
    };
    for (const k of Object.keys(shipDef.kit || {})) {
      const lv = Math.max(weapons[k] || 0, shipDef.kit[k]);
      weapons[k] = lv;
      if (k === 'broadside') cannon.setLevel(Math.max(cannon.level, lv));
      else if (comps[k]) comps[k].setLevel(lv);
    }
    // 记录"开局套件"：卡池流派计分只看玩家进局后的主动投入，
    // 避免起始套件直接把流派锁死（例如撞角船想转召唤流却始终拿不到召唤卡）。
    const baseW = { ...weapons };
    const player = {
      id, ship, cannon,
      lightning,
      lantern,
      dolphin,
      whirlpool,
      charge,
      frost,
      tentacle,
      mine,
      beacon,
      ballista,
      whalesong,
      trawl,
      depthcharge,
      whaleoil,
      cleaver,
      tether,
      ricochet,
      weapons,
      baseW,
      xp: 0,
      level: 1,
      nextXp: this._xpForLevel(1),
      pendingLevels: 0,
      _naturalChoicePicks: 0,
      _openingSupplyPicks: 0,
      // P21-01：卡池 3.0 的本局状态（卡面去重 / 1:20 进化保底 / 抢修上限）
      _repairPicks: 0,
      _seenFaces: new Set(),
      _lastOfferFaces: new Set(),
      _evoPityUsed: false,
      _evoPityPending: false,
      _evoPityLast: null,
      // P21-01 v1.1：奇遇（每局 1–2 次替换升级三选一）；第 1 次升级固定卡牌教学
      _growthSeq: 0,
      _encounterDue: false,
      _seenEncounters: new Set(),
      _encounterLog: [],
      _surgeThresholdDelta: 0,
      _surgeMaxDelta: 0,
      // P21-08：连杀潮涌（Tide Surge）状态，由击杀事件累积、计时器推进
      surge: {
        meter: 0, comboT: 0, activeT: 0, cd: 0,
        count: 0, best: 0, total: 0, active: false,
        lastAt: null, peakMeter: 0,
      },
      kills: 0,
      lastCause: null,
      lastKind: null,
      lastSummoned: false,
      lastMoveName: null,
      lastBossMove: null,
      lastBossType: null,
      lastEliteAffix: null,
      wreck: false,
      _sinkFx: false,
      rescueProgress: 0,
      speedMul: 1,
      items: [],            // 持有道具（§8：上限 2，拾取后点击使用）
      ghost: false,         // 幽灵帆：被动保命，不占道具槽（全场限 1）
      usedLastStand: false, // 应急浮力：末段一次免费保命（基础生存）
      buffs: { sail: 0, powder: 0, recon: 0, light: 0, cloak: 0, raft: 0, sonar: 0, moor: 0 },
      itemCd: 0,
      // 主动大招（发售路线图 §0「主动技能（大招）与冷却 UI」）：字段名与 hud.js 的 ULTIMATE 对齐。
      // 冷却归玩法层计时，HUD 只读 cd/maxCd 画径向进度；世界/联机接入时保留这套字段即可。
      skill: { cd: 0, maxCd: ULTIMATE.maxCd, castT: 0 },
      // 操作轴：冲刺/闪避 + 穿甲炮（状态与数值见 js/actions.js、js/actionconfig.js）
      actions: new Actions(ship, this.settings ? this.settings.controlScheme : 'streamlined'),
      // P21-03 船体改造：本局持有的改造 + 第 3/7 次升级队列（不改武器/被动槽位）
      hullMods: {},
      hullModState: null,
      _upgradeNo: 0,
      _upgradeQueue: [],
      _currentOfferNo: null,
    };
    initShipRule(player, shipDef);
    initHullMods(player);
    // P18-B5：船型熟练度外观/规则（1 级保持原样；基础 Game 不读档，恒为 1）
    const masteryLv = this._shipMasteryLevel ? this._shipMasteryLevel(shipId) : 1;
    applyShipMastery(player, shipId, masteryLv);
    return player;
  }

  _bindPlayers(players) {
    this.players = players;
    // 保留原型 A/B 的调试与表现引用，全部指向 P1
    const p = players[0];
    this.ship = p.ship;
    this.cannon = p.cannon;
    this.weapons = p.weapons;
    this._pendingLevels = 0;
  }

  // 世界层按需构建：首帧先出主菜单，随后再烘焙海床/水面贴图
  _ensureWorld() {
    if (this._worldReady || this._bake) return;
    // 手绘沙地纹理未就绪时最多等约 1 秒再烘焙，避免整张海床回退成程序化沙纹
    if (this.images && !this.images.get('sandTex') && (this._sandWait = (this._sandWait || 0) + 1) < 60) {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setTimeout(() => this._ensureWorld(), 16));
      }
      return;
    }
    this._startBake();
  }

  // 分帧烘焙的启动：先建地图/海面，贴图只做准备工作（B1-5：静态海床有界缓存 + 水面贴图复用）
  _startBake() {
    setLogicRand(mulberry32(hashSeed(this.seed + '::logic')));
    this.mapGen = new MapGen(this.seed, this._worldStyle || null, this.renderTier);
    this._biome = createBiomeState(this.mapGen.map, this.renderTier);
    this.sea = new Sea(this.mapGen);
    const sandTex = this.images && this.images.get('sandTex');
    // 海床只取决于实际地图种子/模板/画质与沙地纹理状态；地图运行时对象会被玩法修改，
    // 因此缓存的是静态纹理，不缓存 MapGen，也不复用 rocks/items 等可变状态。
    const map = this.mapGen.map;
    const cacheKey = `${map.seed || this.seed}|${map.styleId || 'lagoon'}|${this.renderTier}|${sandTex ? 1 : 0}`;
    if (!this._seabedCache) this._seabedCache = new Map();
    const cachedEntry = this._seabedCache.get(cacheKey);
    const cached = cachedEntry && cachedEntry.seabed && cachedEntry.seabed.canvas ? cachedEntry.seabed : null;
    if (cachedEntry && !cached) this._seabedCache.delete(cacheKey);
    const total = 120 + Math.max(2, Math.floor(CONFIG.world.height * (CONFIG.seabed.resolution || 0.25))) + 512 + 1;
    this._bakeStartedAt = performance.now();
    this._bakePendingAt = this._pendingStart ? performance.now() : 0;
    if (cached) {
      this.seabed = cached;
      this.seabed.mapGen = this.mapGen;
      this.seabed.sandTex = sandTex;
      this._wtJob = null;
      this._bake = {
        stage: this._waterTile ? 'rest' : 'water',
        done: this._waterTile ? total - 1 : 120 + this.seabed.height,
        total, cacheKey,
      };
      return;
    }
    this.seabed = Object.create(Seabed.prototype);
    this.seabed.mapGen = this.mapGen;
    // 手绘沙地纹理：加载完成才叠进烘焙，未完成时自动退回程序化沙纹
    this.seabed.sandTex = sandTex;
    this.seabed.beginGrid();
    this.seabed.beginBuild();
    // 水面法线/泡沫与地图风格无关；同一 Game 实例只生成一次，重开/换图直接复用。
    this._wtJob = this._waterTile ? null : createWaterTileJob();
    this._bake = {
      stage: 'grid',
      done: 0,
      total: this.seabed._gh + this.seabed._bs.h + 512 + 1,
      cacheKey,
    };
  }

  // 每帧按时间预算推进：深度网格 → 海床 → 水面贴图 → 实体装配。
  // 每阶段至少推进一步，避免单步超过预算后永远只做最小批次、被 RAF 间隔拖长。
  _pumpBake(budgetMs) {
    if (!this._bake || this._worldReady) return;
    const t0 = performance.now();
    if (this._pendingStart && !this._bakePendingAt) this._bakePendingAt = t0;
    // 菜单空闲预烘保持低预算；玩家已点击启航后允许 24ms 分片，缩短遮罩但不改成同步阻塞。
    const budget = this._pendingStart ? 24 : Math.max(1, budgetMs || 5);
    let guard = 0;
    while (guard++ < 4096) {
      const b = this._bake;
      if (b.stage === 'grid') {
        b.done += 8;
        if (this.seabed.stepGrid(8)) b.stage = 'seabed';
      } else if (b.stage === 'seabed') {
        // 每批 8 行：800 宽纹理在桌面约 1.2ms/批；低端机超预算时也至少前进一批。
        const rows = 8;
        b.done += rows;
        if (this.seabed.stepBuild(rows)) {
          this.seabed.finishBuild();
          if (b.cacheKey && this.seabed.canvas) {
            const cap = this.renderTier === 'low' ? 1 : this.renderTier === 'mid' ? 2 : 4;
            this._seabedCache.delete(b.cacheKey);
            this._seabedCache.set(b.cacheKey, { seabed: this.seabed });
            while (this._seabedCache.size > cap) {
              this._seabedCache.delete(this._seabedCache.keys().next().value);
            }
          }
          b.stage = this._waterTile ? 'rest' : 'water';
        }
      } else if (b.stage === 'water') {
        if (!this._wtJob && !this._waterTile) this._wtJob = createWaterTileJob();
        b.done += 8;
        this._wtJob.step(8);
        if (this._wtJob.done) {
          this._waterTile = this._wtJob.result();
          b.stage = 'rest';
        }
      } else {
        this._finishWorldFromAssets();
        this._worldReady = true;
        this._bake = null;
        this._wtJob = null;
        if (this._pendingStart) { this._pendingStart = false; this._startRunNow(); }
        return;
      }
      if (performance.now() - t0 >= budget) return;
    }
  }

  _bakeProgress() {
    if (this._worldReady) return 1;
    if (!this._bake) return 0;
    return Math.max(0, Math.min(1, this._bake.done / this._bake.total));
  }

  // 玩家在世界没烘完时点了「开始航行」：短暂等待不闪遮罩；超过 250ms 才显示轻量进度。
  // 不铺全屏黑底，菜单/海图仍在底下出帧；这里只画状态，不吞点击（输入仍由原流程控制）。
  _renderBakeOverlay(ctx) {
    if (!this._pendingStart) return;
    if (!this._bakePendingAt) this._bakePendingAt = performance.now();
    const started = this._bakePendingAt || this._bakeStartedAt || 0;
    if (started && performance.now() - started < 250) return;
    const w = this.viewW, h = this.viewH;
    const p = this._bakeProgress();
    const bw = Math.floor(Math.min(280, Math.max(160, w * 0.42))), bh = 6;
    const bx = Math.floor((w - bw) / 2), by = Math.round(h - Math.max(54, h * 0.1));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pw = bw + 40, ph = 60, px = Math.floor((w - pw) / 2), py = Math.round(by - 30);
    // 回归/探针会用只实现基础方法的 mock ctx；完整路径只在真 Canvas 上画
    const rich = typeof ctx.moveTo === 'function' && typeof ctx.fill === 'function';
    if (rich) {
      inkCut(ctx, { x: px, y: py, w: pw, h: ph }, 8);
      ctx.fillStyle = tokAlpha(C.ink2, 0.94);
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.brass, 0.72);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      brassNail(ctx, px + 12, py + 12, 2);
      brassNail(ctx, px + pw - 12, py + ph - 12, 2);
    } else {
      ctx.fillStyle = tokAlpha(C.ink2, 0.94);
      ctx.fillRect(px, py, pw, ph);
    }
    ctx.fillStyle = C.bone;
    ctx.font = `bold 14px ${FONT.display}`;
    ctx.fillText('正在生成海域…', Math.round(w / 2), Math.round(by - 12));
    if (rich) {
      GaugeBar(ctx, { x: bx, y: Math.round(by + 8), w: bw, h: bh }, {
        value: p, fill: C.brass, ticks: 8, frame: true, frameAlpha: 0.8, frameWidth: 1, hi: C.brassHi,
      });
    } else {
      ctx.fillStyle = tokAlpha(C.bone, 0.16);
      ctx.fillRect(bx, Math.round(by + 8), bw, bh);
      ctx.fillStyle = C.brass;
      ctx.fillRect(bx, Math.round(by + 8), Math.round(bw * p), bh);
    }
    ctx.fillStyle = C.boneDim;
    ctx.font = `11px ${FONT.display}`;
    ctx.fillText(`${Math.round(p * 100)}%`, Math.round(w / 2), Math.round(by + 30));
    ctx.restore();
  }

  _initWorld() {
    // 局内逻辑随机流按种子重建：表现层 Math.random 的消耗顺序不再影响玩法结果
    setLogicRand(mulberry32(hashSeed(this.seed + '::logic')));
    this.mapGen = new MapGen(this.seed, this._worldStyle || null, this.renderTier);
    this._biome = createBiomeState(this.mapGen.map, this.renderTier);
    this.sea = new Sea(this.mapGen);
    this.seabed = new Seabed(this.mapGen, this.images);
    this._finishWorldFromAssets();
  }

  // 贴图烘焙完成后的世界装配（同步路径与分帧路径共用）
  _finishWorldFromAssets() {
    // 水面法线/泡沫贴图只烘焙一次（可平铺，重开不重算）
    if (!this._waterTile) this._waterTile = buildWaterTile();
    // 无 WebGL 设备不崩：SeaGL 取不到上下文返回 ok=false，改走 2D 海面兜底
    if (!this.seaGL) {
      try { this.seaGL = new SeaGL(this.glCanvas); } catch (e) { this.seaGL = null; }
    }
    this._seaFallback = !this.seaGL || this.seaGL.ok === false;
    if (!this._seaFallback) {
      // 海面档位跟随入口性能分级：low 关高光细节，mid 减半，high 全开
      if (this.seaGL.setTier) this.seaGL.setTier(this.renderTier);
      this.seaGL.setSeabed(this.seabed);
      this.seaGL.setWaterTile(this._waterTile);
    } else {
      this.seaGL = null;
    }
    // GL/2D 都已持有当前海床贴图；缓存不额外持有旧 MapGen/map
    if (this.seabed) this.seabed.mapGen = null;
    this._causticPattern = null; // 已废弃（焦散改为 GL 加法 draw）
    this.seaLife = new SeaLife(this.mapGen.map, mulberry32(hashSeed(this.seed + '::sealife')), this.seabed);
    this._initGulls();
    const spawn = this.mapGen.map.spawns[0];
    this._bindPlayers([this._makePlayer(0, spawn, false)]);
    this.fishSchool = new FishSchool(this.mapGen.map, mulberry32(hashSeed(this.seed + '::fish')), this.renderTier);
    this.shark = new Shark(this.mapGen.map, mulberry32(hashSeed(this.seed + '::shark')));
    if (!this.input) this.input = new Input(this.canvas, this.viewW, this.viewH);
    this.camera = this._makeCamera(spawn);
    this.hud = new Hud(this.settings);
    this.hud.onComboCue = (tier) => this._onComboCue(tier);
    this._applyFeedbackSettings();
    this.wakeParticles = [];
    this._applyPresentationSettings();
  }

  // 镜头放大：世界渲染在「视野单位」里进行，2D/GL 两趟同时按 zoom 放大到屏幕
  // 基础视野已整体拉远；船坞「瞭望台」每级再扩 9%，最多 3 级。
  _cameraZoom() {
    const c = CONFIG.camera || {};
    const per = c.lookoutPer || 0;
    const up = CONFIG.meta && CONFIG.meta.upgrades.lookout;
    const cap = (c.lookoutMax || (up && up.max) || 3);
    const lv = this.meta && up ? Math.max(0, Math.min(cap, this.meta.level('lookout'))) : 0;
    return ((c.zoom || 1) / Math.pow(1 + per, lv));
  }

  _makeCamera(target) {
    const zoom = this._cameraZoom();
    const cam = new Camera(this.viewW / zoom, this.viewH / zoom, target.x, target.y);
    cam.zoom = zoom;
    if (cam.setShakeScale && this.settings) {
      cam.setShakeScale(this.settings.reduceShake ? 0 : this.settings.shakeScale);
    }
    return cam;
  }

  restart() {
    // 同种子重开（校验公平性）；换日自动换新种子
    this._initWorld();
  }

  // 菜单 → 进局：复用已生成的地图/海床，只重置局内实体
  // （世界层已在首帧后预烘焙；若玩家点得极快、烘焙还没跑完，这里同步补完）
  // 菜单 → 进局：世界已烘完则直接开局；还在烘焙则挂起并显示「正在生成海域…」遮罩
  startRun() {
    if (!this._worldReady) {
      this._ensureWorld();
      this._pendingStart = true;
      this.input.enabled = false;
      if (this.sound) this.sound.play('ui');
      return;
    }
    this._startRunNow();
  }

  _startRunNow() {
    this._resetRun();
    this.result.close();
    this.scene = 'game';
    // 性能采样从进局重新计窗，避免菜单/烘焙期帧时污染首个 2s 自动降级判断
    this._perfT = 0;
    this._perfN = 0;
    this._fadeDur = transitionDuration('enter', this.settings && this.settings.reduceMotion);
    this.fade = 1;
    this._menuTrans = null;
    this._bossTrans = null;
    this._bossIntroWas = false;
    this.paused = false;
    this._logTransition('enter', this._fadeDur);
    this.input.enabled = true;
    // 埋点：开局（联机房间事件由 startOnline 另发）
    const modeId = (this.menu.modes[this.menu.selectedMode] || {}).id || 'solo';
    const shipId = this.menu.currentShipId ? this.menu.currentShipId() : ((this.menu.ships[this.menu.selectedShip] || {}).id || 'sail');
    this.telemetry.beginRun();
    this.telemetry.event('run_start', {
      mode: modeId, ship: shipId, seed: this.seed,
      players: this.players.length, tier: this.renderTier, online: false,
    });
    // 录屏能力存在时开局即录，失败结算页可直接分享高光；无 API 静默跳过
    if (this.platform.hasRecorder()) this.platform.startRecording(180);
    // 回访钩子：非首局玩家开局提示今日目标进度（首局让位给新手引导，避免横幅互相覆盖）
    if (this.daily && this.onboarding && !this.onboarding.active && this.hud && !this.hud.intro) {
      const d = this.daily.summary();
      if (d.done < d.total) {
        this.hud.onEvent({
          type: 'banner',
          text: `今日目标 ${d.done}/${d.total}${d.claimable ? ' · 局后可领取' : ''}`,
          color: C.brassHi,
        });
      }
    }
    // 无 WebGL 降级路径开局提示一次（不影响正常路径）
    if (this._seaFallback && !this._fallbackNoted) {
      this._fallbackNoted = true;
      if (this.hud) this.hud.onEvent({ type: 'banner', text: '当前设备不支持 WebGL · 已切换 2D 海面', color: C.brassHi, long: true });
    }
  }

  // 联机开局：复用本地 startRun 的场景/相机/HUD，再把手感与胜负交给 PvpSession（联机接入说明 §4-6）
  startOnline() {
    const client = this.menu.net;
    if (!client || !client.room) {
      this.menu.netError = '房间信息已丢失，请重新进房';
      return;
    }
    this.startRun();
    this.online = true;
    const session = createOnlineSession(client, { map: this.mapGen.map });
    if (!session) { this.online = false; return; }
    this.onlineSession = session;
    // 房间可能已经处于 playing（房主先点了开始）：手动同步一次，避免会话停在 waiting
    if (session.status !== 'playing') session._handleRoom(client.room);
    this.mode = attachPvpToGame(this, session);
    this.telemetry.event('online_room_enter', {
      mode: session.mode, role: session.role, room: session.roomCode || '',
      match: session.matchId || 0, players: this.players.length,
    });
  }

  // 开局鱼群：复用现有鱼对象（不增加总数），放在出生点两侧（船初始舷炮方向）与
  // 朝向地图中心的两簇开阔水面，让 0–30 秒始终有可打目标、3 秒镜头内能看见鱼群
  // （A2「前 90 秒重做」；不改鱼种数值、不改总刷新数）。
  // P18-B6R 难度校准：开局鱼群 12→8（去掉每舷 165px 的第二条），保留四弹道 130px 各 1 条
  // 与前方两簇各 2 条，仍覆盖首轮舷炮与 0–30s 目标，但不给前 90s 额外送击杀/经验。
  _seedOpeningPack() {
    const fs = this.fishSchool, p = this.players && this.players[0], map = this.mapGen && this.mapGen.map;
    if (!fs || !fs.fishes || !fs.fishes.length || !p || !p.ship || !map) return;
    const blockers = (map.rocks || [])
      .concat((map.fx && map.fx.wrecks) || [], (map.fx && map.fx.huts) || [], (map.fx && map.fx.floes) || [],
        (map.landmarks || []).filter((L) => L && L.type === 'coral'));
    const ship = p.ship;
    const side = (ship.angle || 0) + Math.PI / 2;
    let bx = map.center.x - ship.x, by = map.center.y - ship.y;
    const bl = Math.hypot(bx, by) || 1;
    bx /= bl; by /= bl;
    const base = Math.atan2(by, bx);
    const shotSpread = (CONFIG.weapons && CONFIG.weapons.broadside && CONFIG.weapons.broadside.spread) || 0.2;
    const packs = [
      // 四发首轮舷炮的弹道附近各 1 条鱼（130px；保证开场 1 秒内有目标与命中）
      { a: side - shotSpread, d: 130, n: 1 },
      { a: side + shotSpread, d: 130, n: 1 },
      { a: side + Math.PI - shotSpread, d: 130, n: 1 },
      { a: side + Math.PI + shotSpread, d: 130, n: 1 },
      // 另两簇放在前方中距离，形成可持续打法的小鱼群（3 秒镜头内可见）
      { a: base - 0.65, d: 200, n: 2 },
      { a: base + 0.65, d: 210, n: 2 },
    ];
    const blockedAt = (x, y, pad) => {
      for (const r of blockers) {
        if (!r || r.sunk) continue;
        const rr = (r.r || r.radius || 0) + pad;
        if ((x - r.x) * (x - r.x) + (y - r.y) * (y - r.y) < rr * rr) return true;
      }
      return false;
    };
    const clearLine = (x, y) => {
      for (const k of [0.35, 0.7, 1]) {
        if (blockedAt(ship.x + (x - ship.x) * k, ship.y + (y - ship.y) * k, 12)) return false;
      }
      return true;
    };
    let idx = 0;
    for (const pk of packs) {
      for (let j = 0; j < pk.n && idx < fs.fishes.length; j++, idx++) {
        let placed = false;
        for (let k = 0; k < 10 && !placed; k++) {
          const sideSign = k % 2 ? 1 : -1;
          const a = pk.a + sideSign * Math.ceil(k / 2) * 0.12;
          const d = pk.d + (j - (pk.n - 1) / 2) * 16 + (k % 3) * 10;
          const x = ship.x + Math.cos(a) * d;
          const y = ship.y + Math.sin(a) * d;
          if (x < 120 || x > map.width - 120 || y < 120 || y > map.height - 120) continue;
          if (blockedAt(x, y, 40) || !clearLine(x, y)) continue;
          const f = fs.fishes[idx];
          f.x = x; f.y = y; f.vx = 0; f.vy = 0;
          f.mode = 'approach'; f.modeT = 0;
          f.angle = a + Math.PI; f.wanderA = a + Math.PI;
          placed = true;
        }
      }
    }
  }

  _resetRun() {
    this.online = false;
    this.spectacle = null;
    this.spectacles = [];
    // P18-B5：潮汐难度（基础 Game 无海图档 → null = 原样）；契约由长线层按潮位创建
    this._tideMods = this._getTideMods ? this._getTideMods() : null;
    this.contractBoard = null;
    if (this.onlineSession) {
      try { this.onlineSession.dispose(); } catch (e) { /* ignore */ }
      this.onlineSession = null;
    }
    const modeId = (this.menu.modes[this.menu.selectedMode] || {}).id || 'solo';
    this.mode = createMode(modeId);
    const spawns = this.mode.spawns(this.mapGen.map);
    const shipId = this.menu.currentShipId ? this.menu.currentShipId() : ((this.menu.ships[this.menu.selectedShip] || {}).id || 'sail');
    const shipDef = CONFIG.ships.find((s) => s.id === shipId) || CONFIG.ships[0];
    this._bindPlayers(spawns.map((s, i) => this._makePlayer(i, s, true, shipId)));
    // 船型规则横幅：开局海图引入结束后播一次，让局内效果与船型页描述对得上。
    this._shipRuleBanner = shipDef && shipDef.feature
      ? { text: `${shipDef.name} · ${shipDef.feature}`, at: 0.8, done: false }
      : null;
    // 同种子可复现：海面时钟归零，避免菜单停留时长（波浪相位）改变开局浪推/船位
    if (this.sea) {
      this.sea.time = 0;
      if (this.sea._refreshWind) this.sea._refreshWind(0);
    }
    this.fishSchool = new FishSchool(this.mapGen.map, mulberry32(hashSeed(this.seed + '::fish')), this.renderTier,
      this._tideMods ? this._tideMods.fauna : null);
    this.shark = new Shark(this.mapGen.map, mulberry32(hashSeed(this.seed + '::shark')));
    this.seaLife = new SeaLife(this.mapGen.map, mulberry32(hashSeed(this.seed + '::sealife')), this.seabed);
    // P18-A2 开局鱼群：把前 8 条鱼（B6R 由 12 回收到 8）布在出生点两侧舷炮弹道与前方开阔水面，
    // 保证 3 秒内镜头里有鱼群、前 30 秒不断目标；不新增怪物数量、不改鱼种数值。
    this._seedOpeningPack();
    const target = this.mode.cameraTarget(this);
    this.camera = this._makeCamera(target);
    this.hud = new Hud(this.settings);
    this.hud.onComboCue = (tier) => this._onComboCue(tier);
    // 打击感/连杀/成长观测（结算用）
    this._lightStopCd = 0;
    this._dpsBuckets = new Array(19).fill(0);
    this._dpsPeak = 0;
    this._luck = { rareCards: 0, epicChest: 0, legendary: 0 };
    this._pacingIdx = 0;
    this._openingCard = false; // 6 秒开局补给：独立于自然经验升级统计
    this._firstNaturalLv3At = null;   // A2：首次自然经验 Lv2→Lv3 的局内时间（6 秒开局补给不计）
    this._firstNaturalChoiceAt = null;
    this._choiceSource = 'natural';
    this._phaseShown = 0;             // A2：已播报的压力阶段序号（0–90 秒阶段变化可感知）
    this._stageBannerQueue = []; // 局内升阶横幅（三选一关闭后再播）
    // 鱼种绘制路径预热（纯性能，不改变任何玩法）：见 FishSchool.prewarm
    if (this.fishSchool.prewarm) this.fishSchool.prewarm(this.ctx, this.camera, this.sea, this.images);
    // 首局轻引导 + 新手护航（设计文档 §2 / 发售路线图 §0）：只在第一次进局时给，二次进入不重复。
    // 只有玩家主动开始（_noviceArmed）才算新手局；无头模拟/自动化直接 startRun 不受减伤影响。
    const career = Career.load();
    const novice = !!this._noviceArmed;
    this._noviceArmed = false;
    // goal 由世界层入口传入（去哪个海、取什么），并进开局 4 秒引入，不额外叠横幅
    this.onboarding.begin(career.runs, novice, this._pendingGoal || '');
    this._pendingGoal = '';
    this._runTips = this.onboarding.tips;
    this._levelMarks = [];      // 升级时间点：结算预估“还差几秒进化”
    this._firstEvoAt = null;    // 第一次进化时刻
    this._pendingEvoFx = [];    // P19-04：等升级面板关闭后再播的进化演出
    this._evoQueuedAt = 0;
    this._evoPerf = null;       // 最近一次进化演出计时（探针/报告可读）
    this._dailyNoted = false;   // 本局是否已计入每日目标（复活不重复计）
    this.director = new Director();
    this.levelup = new LevelUp(this.viewW, this.viewH, this.images);
    this.levelup.sound = this.sound;
    this.slowmo = 0;
    this.hitstop = 0;          // 命中顿帧剩余时间（只给中/重档，避免小伤害抖屏）
    this._hitstopLock = 0;
    this._hitstopWin = { t: 0, used: 0 };
    this._xpOrbPool = [];
    this._applyFeedbackSettings();
    this.evacuating = false;   // 2:50 起撤离倒计时
    this.finished = false;     // 已结算（防止重复结算）
    this.lastCause = null;     // P1 最近一次受击来源（兼容旧探针）
    this.lastMoveName = null;
    this.lastBossMove = null;
    this.lastBossType = null;
    this.lastEliteAffix = null;
    this._attritionWarned = false;
    this._surgeWarned = false;
    this._surgeFired = false;
    this._bossHpPrev = null;
    this._bossHurtT = 0;
    this._bossHpLag = null;
    this._hullPatchFired = [];
    this.fx.clear();
    // 上一局的粒子/冲击环/闪白不跨局：世界坐标不同，残留会在新局开头闪一下
    this.vfx.clear();
    // 局末的风暴/低沉环境音与残血/BOSS 强度不延续到新局的开场静海
    if (this.sound) this.sound.resetRun();
    this._bossSeg = null;        // BOSS 血条 4 段推进计数
    this._evacSec = null;        // 撤离读秒上一秒
    this._sfxQueue = null;       // 结算页延迟音（避免和胜/败主题同帧叠响）
    this._lastResultNotice = '';
    this.wakeParticles = [];
    this.xpOrbs = [];
    this.events.length = 0;
    this.eventScore = 0;
    statusSystem.reset();
    // 道具点：地图已按危险区撒点，这里赋予类型并复原（前 3 个=开局保底：修理/顺风/火药）
    this.itemNodes = this.mapGen.map.items.map((it, i) => ({
      x: it.x, y: it.y, kind: ITEM_POOL[i % ITEM_POOL.length], taken: false,
    }));
    // 幽灵帆全场仅 1 个，刷在宝箱风险区（§8.1 翻盘瞬间 / §8.3 风险区）
    const chest = this.mapGen.map.chest;
    this.itemNodes.push({ x: chest.x + 56, y: chest.y - 34, kind: 'ghost', taken: false });
    this.mapGen.map.itemNodes = this.itemNodes; // 小地图动态点（拾取/刷新即时同步）
    // §6.3 雾墙边界：地图边缘雾带额外撒补给（高收益，代价是减速+视野）
    const fm = this.mapGen.map;
    const fg = CONFIG.fog;
    const frand = mulberry32(hashSeed(this.seed + '::fog'));
    const fogKinds = ['repair', 'light', 'recon', 'powder'];
    for (let i = 0; i < fg.items; i++) {
      const side = Math.floor(frand() * 4);
      let x, y;
      if (side === 0) { x = 44 + frand() * (fg.width - 84); y = 140 + frand() * (fm.height - 280); }
      else if (side === 1) { x = fm.width - 44 - frand() * (fg.width - 84); y = 140 + frand() * (fm.height - 280); }
      else if (side === 2) { x = 140 + frand() * (fm.width - 280); y = 44 + frand() * (fg.width - 84); }
      else { x = 140 + frand() * (fm.width - 280); y = fm.height - 44 - frand() * (fg.width - 84); }
      this.itemNodes.push({ x, y, kind: fogKinds[i % fogKinds.length], taken: false, fog: true });
    }
    this.tempVortices = [];
    // P18-B4 道具场地/暗流：跨局必须清空，避免上一局的焦油/声饵/暗流残留
    this.itemZones = [];
    this.undertows = [];
    this.activeDecoy = null;
    this._emberCd = 0;
    this._itemWaveT = 0;
    this._itemWaveN = 0;
    // 波次道具类型：独立随机流洗牌发牌（不扰动 eventRand 的潮汐/漩涡/风暴序列），防固定背板
    this.itemRand = mulberry32(hashSeed(this.seed + '::items'));
    this.itemBag = [];
    // §7.4 局内地图变化：地图跨局复用，潮汐/新漩涡/风暴状态必须复原
    const map = this.mapGen.map;
    // BOSS 触手/珊瑚礁柱/浮冰是动态插进礁石表的临时地形：跨局必须清掉，否则会残留挡路
    map.rocks = map.rocks.filter((r) => !r.tentacle && !r.bossTemp);
    if (map.fx && map.fx.floes) map.fx.floes = map.fx.floes.filter((r) => !r.bossTemp);
    // 渔屋燃烧状态每局复原：BOSS 点燃的屋子不能被上一局"烧过"锁死
    if (map.fx && map.fx.huts) {
      for (const L of map.fx.huts) {
        L.burning = 0;
        L.burnMax = 0;
        L.burnt = false;
      }
    }
    for (const rock of map.rocks) rock.sunk = false;
    // 每局重置海域机制计时/浮冰漂移相位：同种子重开时浮冰与地形必须回到同一初态
    this._biome = createBiomeState(this.mapGen.map, this.renderTier);
    map.liveVortex = null;
    map.storm = null;
    this.liveVortex = null;
    this.storm = null;
    this.tideFired = false;
    this.vortexFired = false;
    this.stormFrontFired = false;
    this.stormFired = false;
    this._squadFired = [];
    this._squadCenters = [];
    this._affixHinted = new Set();  // 精英词缀首次出现时的反制提示（每种每局一次）
    this.eventRand = mulberry32(hashSeed(this.seed + '::events'));
    // 敌群计划：保持 B 基线的固定 6 组；仅作为调试/HUD 只读快照
    this._squadPlan = (CONFIG.fish.squads || []).slice();
    this.sea.surge = 1; // 新一局从平静海面起步
    // 宝箱开启演出状态（纯表现：靠近触发一次，掉落走既有经验球/道具系统）
    this._chest = { fired: false, t: 0, looted: false };
    // 道具拾取反馈（纯表现：环 + 火花 + 图标上浮）
    this._pickupFx = [];
    // 拾取图标飞向道具槽（屏幕空间弧线，不参与玩法）
    this._pickupFly = [];
    this._slotFlash = null;
    this._bagFullPulse = null;   // 道具栏满时的槽位边框脉动（纯表现）
    // 精英入场/击杀演出（纯表现，不参与伤害与掉落概率）
    this._eliteFx = [];
    // 风暴环境光效状态：闪电计时/余辉（纯视觉，不参与伤害）
    this._stormFx = { flash: 0, next: 1.6, bolt: 0, boltA: 0, boltSeed: 0 };
    this.input.setMode(this.mode.id);
    this._updateActionZones();
    // 第六步：重抽（每局 1 次免费，之后看广告）、BOSS、未落库结算
    this._freeReroll = 1;
    this._rerollState = { free: true, ad: this.ads.available, used: false };
    this._pending = null;
    // 五海域专属终局：BOSS 由当前地图的 biome 决定（每片海一只，攻击绑地形）
    const biome = this.mapGen.map.biome || 'reef';
    this.boss = new BiomeBoss(this.mapGen.map, mulberry32(hashSeed(this.seed + '::boss')), biome, { trial: isTrialMode(modeId) });
    this.boss.tier = this.renderTier;
    this.bossKilled = false;
    this._bossWarned = false;
    // P19-07 三段演出：舞台叠层/观测日志每局清空
    this._bossStageFx = [];
    this._bossShowLog = [];
    this._bossShowState = null;
    // 局内随机事件：每局从 5 类里抽 3 类，顺序/落点走独立随机流（不扰动 eventRand）
    this.runEvents = new RunEvents(
      this.mapGen.map,
      mulberry32(hashSeed(this.seed + '::runevents')),
      this.renderTier,
      this.images,
      this._tideMods ? { eventCount: this._tideMods.eventCount, eventTimes: this._tideMods.eventTimes } : null
    );
    // P19-05 五海必见奇观：每图固定 1 次、确定性时刻触发；与 RunEvents 异象互不读写
    this.spectacle = new SpectacleRuntime(this.mapGen.map, this);
    if (this._makeContracts) {
      try { this.contractBoard = this._makeContracts(); } catch (e) { this.contractBoard = null; }
    }
    // 开局引入：每片海第一次进入时给 3~5 秒海域名 + 氛围文案；
    // 同一张图再次进入则跳过（同会话记过 / 图鉴已到访都算见过）。
    this._cine = null;
    this._rumble = null;
    this._applyPresentationSettings();
    this._showRunIntro(false);
  }

  // 开局海图引入：只做展示与轻推镜，不暂停世界、不接管输入。
  // force=true 供预览页截图使用；正常对局第二次进同一图会跳过。
  _showRunIntro(force = false) {
    const map = this.mapGen && this.mapGen.map;
    if (!map) return false;
    const style = map.styleId || 'lagoon';
    const info = MAPS[style] || MAPS.lagoon;
    this._introSeen = this._introSeen || new Set();
    const archived = !!(this.archive
      && typeof this.archive.unlocked === 'function'
      && this.archive.unlocked('maps', style));
    if (!force && (this._introSeen.has(style) || archived)) return false;
    this._introSeen.add(style);
    // 演出时长契约：单次遮挡 ≤2.8s，点击任意处可立即跳过
    this._cine = { t: 0, dur: 2.8, punch: 0.05 };
    if (this.hud && this.hud.showIntro) {
      const base = info.intro || info.bio;
      this.hud.showIntro({
        name: info.name,
        tag: info.biome,
        // 首局在氛围文案后接一句“去哪儿、为什么”，让短引入同时承担目标说明
        line: this.onboarding ? this.onboarding.introLine(base) : base,
        color: 'rgba(232,214,168,0.72)',
        dur: 2.8,
      });
    }
    return true;
  }

  // 演出运镜：整段缓慢收一点镜（punch 衰减），同时处理冰海余震等环境反应。
  _updateCine(dt) {
    if (this._cine) {
      const c = this._cine;
      c.t += dt;
      const p = Math.min(1, c.t / Math.max(0.01, c.dur));
      const s = this.settings || {};
      const camK = s.reduceShake ? 0 : (s.reduceFx ? 0.25 : 1);
      if (p < 0.85 && c.punch && camK > 0) {
        this.camera.punchK = Math.max(this.camera.punchK || 0, c.punch * camK * (1 - p / 0.85));
      }
      if (c.t >= c.dur) this._cine = null;
    }
    if (this._rumble) {
      this._rumble.t -= dt;
      if (this._rumble.t > 0) {
        this.camera.addShake(this._rumble.amp * (this._rumble.t / this._rumble.max));
      } else {
        this._rumble = null;
      }
    }
    // 裂谷登场：短暂增强既有向心吸力（只加推力、不新增伤害，不动 config）
    if (this._cine && this._cine.pull > 0 && this._cine.t <= this._cine.pull) {
      const T = this.mapGen.map && this.mapGen.map.fx && this.mapGen.map.fx.trench;
      if (T) {
        for (const p of this.players || []) {
          if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
          const s = p.ship;
          const dx = T.x - s.x, dy = T.y - s.y;
          const d = Math.hypot(dx, dy);
          if (d > T.r1 || d < 1) continue;
          const k = Math.pow(1 - d / T.r1, 1.4) * 110 * dt;
          s.vx += (dx / d) * k;
          s.vy += (dy / d) * k;
        }
      }
    }
  }

  // P19-07 海域 BOSS 登场：每张图用本图地形回应"它上来了"。
  // 演出只做表现与既有地形状态（点燃渔屋），不新增伤害/不碰 config 平衡。
  _bossEntrance(e) {
    const type = (this.boss && this.boss.type) || e.bossType || 'reef';
    const map = this.mapGen && this.mapGen.map;
    const fx = (map && map.fx) || {};
    const x = e.x, y = e.y;
    const show = applyBossShow(this, 'entrance', e);
    const deg = show.deg;
    const camSpec = show.spec.entrance.camera;
    // 运镜慢推由 _updateCine 读设置降级；reduceShake 时 punch=0
    this._cine = { t: 0, dur: camSpec.dur, punch: camSpec.punch };
    if (type === 'ice') {
      // 冰面震动：一段持续余震，震感从强到弱
      this._rumble = deg.camScale > 0
        ? { t: 1.8, max: 1.8, amp: 5 * deg.camScale }
        : null;
      this.vfx.shock(x, y, 240, ART.verdig, 0.9);
    } else if (type === 'village') {
      // 渔村火光：最近的两间渔屋被余波点燃，mapbiome 会继续烧完并留下补给
      const huts = fx.huts || [];
      const st = this._biome || (this._biome = createBiomeState(map, this.renderTier));
      const near = huts
        .filter((L) => L && !L.burnt && !(L.burning > 0))
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
        .slice(0, 2);
      for (const L of near) {
        L.burning = 4.2;
        L.burnMax = 4.2;
        if (st && st.burnFx) st.burnFx.push({ x: L.x, y: L.y, t: 4.2, max: 4.2, phase: Math.random() * Math.PI * 2 });
        this.vfx.shock(L.x, L.y, 62, ART.amber, 0.6);
      }
      this.vfx.shock(x, y, 200, ART.amber, 0.8);
    } else if (type === 'graveyard') {
      // 残骸作响：铁链绷紧、木板松动（低特效减少飞散数量）
      const wrecks = fx.wrecks || [];
      const n = Math.max(1, Math.round(3 * deg.fxScale));
      for (const L of wrecks.slice(0, n)) {
        this.vfx.wood(L.x, L.y, Math.random() * Math.PI * 2, 0.8);
      }
      this.vfx.shock(x, y, 210, ART.verdig, 0.8);
    } else if (type === 'trench') {
      // 裂谷吸力增强：沟缘同心压力环 + 更重的镜头压迫 + 1.8s 额外吸力
      this._cine.pull = 1.8;
      const T = fx.trench;
      if (T) this.vfx.shock(T.x, T.y, T.r1 * 0.72, ART.verdig, 1.1);
      this.vfx.shock(x, y, 200, ART.verdig, 0.8);
    } else {
      // 珊瑚礁湖：礁柱升起带起一圈浑水与碎屑
      this.vfx.splash(x, y, 1.4);
      this.vfx.shock(x, y, 220, ART.amber, 0.85);
    }
    e.segment = 'entrance';
    e.blocking = false;
    e.stageText = show.seg.stage.label;
    e.showColor = show.spec.color;
    e.showAccent = show.spec.accent;
    e.showDur = show.seg.dur;
  }

  // P19-07 二阶段转场：地形已由 biomeBoss._enrage 改写；这里叠加镜头/冲击/规则提示信号。
  // 规则层信号（招式池切换 + 新招名/提示）来自 bossRage.ruleSignal，HUD 展示并常驻血条副标。
  _bossPhase(e) {
    const type = (this.boss && this.boss.type) || e.bossType || 'reef';
    const show = applyBossShow(this, 'phase', e);
    const deg = show.deg;
    const x = e.x, y = e.y;
    // P21-08 转阶段慢动作 + 强音（强音由 _soundEvent 的 bossPhase/bossRage 负责）：
    // 短促 0.16s，减少动效/降低震动档压短或取消，不打断走位、不影响规则与预警时长。
    if (deg.camScale > 0) {
      const lowMotion = !!(deg.reduceFx || deg.reduceShake);
      const slow = lowMotion ? 0 : 0.16;
      if (slow > 0) this.slowmo = Math.max(this.slowmo || 0, slow);
      this._applyHitstop(lowMotion ? 0.03 : 0.06);
    }
    // 舞台冲击波随本图色；低特效由 vfx 档位与舞台叠层共同收敛
    this.vfx.shock(x, y, 170, show.spec.color, 0.5);
    if (type === 'graveyard') {
      const wrecks = (this.mapGen && this.mapGen.map && this.mapGen.map.fx && this.mapGen.map.fx.wrecks) || [];
      const n = Math.max(1, Math.round(2 * deg.fxScale));
      for (const L of wrecks.slice(0, n)) this.vfx.wood(L.x, L.y, Math.random() * Math.PI * 2, 0.7);
    }
    if (!e.ruleSignal) {
      const d = this.boss && this.boss.def;
      const mv = d && d.tideMove;
      if (mv) {
        const meta = (d.moves && d.moves[mv]) || {};
        e.ruleSignal = {
          kind: 'movePoolSwitch', phase: 2, added: [mv], newMove: mv,
          newMoveName: meta.name || mv, newMoveTip: meta.tip || '',
          text: `二阶段 · 招式池切换：解锁【${meta.name || mv}】`,
        };
      }
    }
    e.segment = 'phase';
    e.blocking = false;
    e.stageText = show.seg.stage.label;
    e.showColor = show.spec.color;
    e.showAccent = show.spec.accent;
    e.showDur = show.seg.dur;
  }

  // P19-07 击杀高潮：每只 BOSS 独立镜头/音效/舞台收束；撤离倒计时开始后不慢动作、不压倒计时。
  _bossKillClimax(e) {
    const type = (this.boss && this.boss.type) || e.bossType || 'reef';
    const def = (this.boss && this.boss.def) || {};
    const evac = !!(this.evacuating && !this.finished);
    const show = applyBossShow(this, 'kill', e);
    const deg = show.deg;
    const ex = FEEL.execute || {};
    const motionK = deg.reduceShake ? 0 : (deg.reduceFx ? 0.4 : 1);
    if (!evac) {
      if (ex.hitstop && motionK > 0) this._applyHitstop(ex.hitstop * motionK);
      if (ex.slowmo && motionK > 0) this.slowmo = Math.max(this.slowmo || 0, ex.slowmo * motionK);
    }
    // 既有水花/木屑/冲击保留；数量由 vfx 质量档在低特效时自然收敛
    this.vfx.boom(e.x, e.y, 2.4, 'boss');
    this.vfx.wood(e.x, e.y, Math.random() * Math.PI * 2, 2.2);
    this.vfx.shock(e.x, e.y, 320, null, 1.0);
    this.vfx.shock(e.x, e.y, 180, null, 0.7);
    this.vfx.splash(e.x, e.y, 2.1);
    if (this.settings && this.settings.vibrate) {
      this.platform.vibrate(evac || deg.degraded ? 'medium' : 'heavy');
    }
    e.segment = 'kill';
    e.blocking = false;
    e.evacCompact = evac;
    e.killName = e.killName || def.name || (this.boss && this.boss.bossName) || '巨兽';
    e.killLine = e.killLine || def.killLine || `斩杀${e.killName} · 遗物散落海面`;
    e.stageText = show.seg.stage.label;
    e.showColor = show.spec.color;
    e.showAccent = show.spec.accent;
    e.showDur = show.seg.dur;
  }

  // 结算叙事：胜利/失败各一句，绑定本局海图；失败时把既有死因拼在句首。
  // 文案与图鉴共用 codexdata.MAPS，避免两张嘴上说两套话。
  _runNarrative(win, cause) {
    const map = this.mapGen && this.mapGen.map;
    const style = (map && map.styleId) || 'lagoon';
    const info = MAPS[style] || MAPS.lagoon;
    if (win) return { map: info.name, text: info.win };
    // 渔村浅滩：失败句本身就是一句完整收束；死因另由结算页的死因卡展示，不再拼进句首。
    if (style === 'isles') return { map: info.name, text: info.lose };
    return { map: info.name, text: `${cause || '船体耗尽'}。${info.lose}` };
  }

  // ── §7.4 局内地图变化：1:00 潮汐 / 2:00 新漩涡 / 2:40 风暴缩圈
  _updateMapEvents(dt) {
    const R = CONFIG.run;
    const t = this.director.time;
    // A2：0–90 秒阶段变化要可感知——压力表阶跃（40s 起浪 / 90s 加压）给明确海况播报
    if (this._phaseShown == null) this._phaseShown = 0;
    const plist = CONFIG.pressure || [];
    let pi = 0;
    for (let i = 0; i < plist.length; i++) if (t >= plist[i].t) pi = i;
    while (this._phaseShown < pi && this._phaseShown < 2) {
      this._phaseShown++;
      const ph = plist[this._phaseShown];
      if (!ph) break;
      const text = ph.name === '起浪'
        ? '海况 · 起浪｜鱼群增援，浪涌加大'
        : (ph.name === '加压' ? '海况 · 加压｜成队鱼群与精英混入' : `海况 · ${ph.name}`);
      this.hud.onEvent({
        type: 'banner', text, long: true,
        color: ph.name === '加压' ? C.brassHi : '#9fe8d8',
      });
    }
    if (!this.tideFired && t >= R.tideAt) this._fireTide();
    if (!this.vortexFired && t >= R.vortexAt) this._fireVortex();
    // 船体自修：不依赖道具的基础回血，缓解 80–160s 的无道具生存压力
    if (R.hullPatchAt) {
      for (let i = 0; i < R.hullPatchAt.length; i++) {
        if (this._hullPatchFired[i] || t < R.hullPatchAt[i]) continue;
        this._hullPatchFired[i] = true;
        for (const p of this.players) {
          if (p.wreck || p.ship.hp <= 0) continue;
          p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * (R.hullPatchHeal || 0));
        }
        this.hud.onEvent({ type: 'banner', text: '船体自修 · 水手抢修完成', color: '#9fe8d8' });
      }
    }
    // 深海涌流：2:04 预警、2:06 结算（中场强度检查点）
    // 反制：预警内开大招/腾空/冲刺无敌帧可免这一下；结算不会直接击沉（最低留 1 点船体），
    // 真正沉船仍来自可躲避的鱼群/鲨鱼/BOSS 等最后一击。
    if (R.surgeAt) {
      if (!this._surgeWarned && t >= R.surgeWarnAt) {
        this._surgeWarned = true;
        this.hud.onEvent({ type: 'banner', text: '深海涌流逼近 · 补血或开大招/腾空无敌躲过（不会直接击沉）', color: '#ffb08a' });
      }
      if (!this._surgeFired && t >= R.surgeAt) {
        this._surgeFired = true;
        let hitAny = false;
        for (const p of this.players) {
          if (p.wreck || p.ship.hp <= 0) continue;
          if (p.ship.invincible > 0 || p.ship.airborne > 0) continue;
          p.ship.hp = Math.max(1, p.ship.hp - p.ship.maxHp * (R.surgeDmg || 0));
          hitAny = true;
        }
        this.hud.onEvent({
          type: 'banner',
          text: hitAny ? '深海涌流 · 船体震荡' : '深海涌流 · 无敌帧躲过冲击',
          color: hitAny ? '#ff9a8a' : '#9fe8ff',
        });
        if (hitAny) this.camera.addShake(7);
      }
    }
    if (!this.stormFrontFired && t >= R.stormFrontAt) this._fireStormFront();
    if (!this.stormFired && t >= R.stormAt) this._fireStorm();
    if (this._squadFired) this._updateThreatSquads();

    // 新漩涡 2 秒渐入（避免突兀）
    if (this.liveVortex) {
      this.liveVortex.t += dt;
      this.liveVortex.grow = Math.min(1, this.liveVortex.t / 2);
    }

    if (this.storm) {
      this.storm.t += dt;
      const r = this.stormRadius();
      this.storm.r = r;
      // 环境闪电：每隔几秒一次，只做全屏闪光 + 雾墙电光，不产生伤害
      const fx = this._stormFx || (this._stormFx = { flash: 0, next: 1.6, bolt: 0, boltA: 0, boltSeed: 0 });
      if (!this._stormFxFreeze) {
        fx.next -= dt;
        if (fx.next <= 0) {
          fx.next = 2.6 + Math.random() * 3.4;
          fx.flash = 1;
          fx.bolt = 0.42;
          fx.boltA = Math.random() * Math.PI * 2;
          fx.boltSeed = 1 + Math.floor(Math.random() * 997);
        }
        fx.flash = Math.max(0, fx.flash - dt * 2.6);
        fx.bolt = Math.max(0, fx.bolt - dt);
      }
      for (const p of this.players) {
        if (p.wreck || p.ship.hp <= 0) continue;
        if (p.ship.invincible > 0 || p.buffs.light > 0) { p.stormTick = 0; continue; }
        const dx = p.ship.x - this.storm.cx, dy = p.ship.y - this.storm.cy;
        if (dx * dx + dy * dy <= r * r) {
          p.stormTick = 0;
          continue;
        }
        // 圈外：持续掉血 + 每 0.6 秒一次飘字（不能静默死）
        p.ship.hp -= R.stormDps * dt * CONFIG.ship.dmgTaken;
        if (p.ship.hp <= 0) { p.lastCause = 'storm'; p.lastKind = 'storm'; }
        p.stormTick = (p.stormTick || 0) + dt;
        if (p.stormTick >= 0.6) {
          p.stormTick = 0;
          this.events.push({
            type: 'shipHit', x: p.ship.x, y: p.ship.y,
            damage: Math.round(R.stormDps * 0.6), source: 'storm', playerId: p.id,
          });
        }
      }
    }
  }

  // 风暴前锋（2:10）：只升浪与压迫感，不缩圈；2:40 才真正缩圈掉血
  _fireStormFront() {
    this.stormFrontFired = true;
    this.hud.onEvent({ type: 'banner', text: '风暴前锋 · 浪涌上升，海面变险', color: '#9fe8ff' });
    this.camera.addShake(5);
  }

  // 威胁节拍：按时间在船外圈整队刷新，每队带一条应对提示（读到威胁 → 做反应）
  _updateThreatSquads() {
    const list = this._squadPlan || CONFIG.fish.squads || [];
    const t = this.director.time;
    const stage = Math.max(0, CONFIG.pressure.indexOf(this.director.phase));
    if (!this.players.some((q) => !q.wreck && q.ship.hp > 0)) return;
    for (let i = 0; i < list.length; i++) {
      if (this._squadFired[i] || t < list[i].t) continue;
      this._squadFired[i] = true;
      this._spawnSquad(list[i], stage);
    }
  }

  // 编队落点：双人围绕两船中点，单人围绕本船；同时避开暗礁/未拾道具/宝箱/现有鱼堆/上一队
  _pickSquadSpot(sq) {
    const m = this.mapGen.map;
    const alive = this.players.filter((q) => !q.wreck && q.ship.hp > 0);
    if (!alive.length) return null;
    let px = 0, py = 0;
    for (const q of alive) { px += q.ship.x; py += q.ship.y; }
    px /= alive.length; py /= alive.length;
    let best = null, bestScore = -Infinity;
    for (let k = 0; k < 12; k++) {
      const a = this.eventRand() * Math.PI * 2;
      const d = sq.dist[0] + this.eventRand() * (sq.dist[1] - sq.dist[0]);
      const cx = Math.max(90, Math.min(m.width - 90, px + Math.cos(a) * d));
      const cy = Math.max(90, Math.min(m.height - 90, py + Math.sin(a) * d));
      const s = this._squadSpotScore(cx, cy, m);
      if (s > bestScore) { bestScore = s; best = { cx, cy, a }; }
      if (s >= 1) break;
    }
    return best;
  }

  _squadSpotScore(cx, cy, m) {
    let score = 1;
    for (const rock of m.rocks || []) {
      if (rock.sunk) continue;
      score = Math.min(score, (Math.hypot(cx - rock.x, cy - rock.y) - (rock.r || 0)) / 210);
    }
    for (const n of this.itemNodes || []) {
      if (n.taken) continue;
      score = Math.min(score, Math.hypot(cx - n.x, cy - n.y) / 140);
    }
    if (m.chest) {
      score = Math.min(score, (Math.hypot(cx - m.chest.x, cy - m.chest.y) - (m.chest.r || 0)) / 170);
    }
    let near = 0;
    for (const f of this.fishSchool.fishes) {
      if (!f.dead && (f.x - cx) ** 2 + (f.y - cy) ** 2 < 220 * 220) near++;
    }
    score = Math.min(score, 1 - near / 14);
    for (const c of this._squadCenters) {
      score = Math.min(score, Math.hypot(cx - c.x, cy - c.y) / 300);
    }
    if (this.boss && !this.boss.dead) {
      score = Math.min(score, Math.hypot(cx - this.boss.x, cy - this.boss.y) / 330);
    }
    return score;
  }

  _spawnSquad(sq, stage) {
    const spot = this._pickSquadSpot(sq);
    if (!spot) return;
    const m = this.mapGen.map;
    const { cx, cy, a } = spot;
    const add = (kind, x, y) => {
      const f = this.fishSchool._makeKind(x, y, kind, stage);
      f.fromSquad = true;
      this.fishSchool.fishes.push(f);
    };
    const n = Math.max(1, sq.count || 1);
    for (let i = 0; i < n; i++) {
      let ox = 0, oy = 0;
      if (sq.formation === 'line') {
        const perp = a + Math.PI / 2;
        const off = (i - (n - 1) / 2) * 58;
        ox = Math.cos(perp) * off; oy = Math.sin(perp) * off;
      } else if (sq.formation === 'ring') {
        const aa = (i / n) * Math.PI * 2;
        ox = Math.cos(aa) * 96; oy = Math.sin(aa) * 96;
      } else {
        ox = (this.eventRand() - 0.5) * 170;
        oy = (this.eventRand() - 0.5) * 170;
      }
      add(
        sq.kind,
        Math.max(50, Math.min(m.width - 50, cx + ox)),
        Math.max(50, Math.min(m.height - 50, cy + oy))
      );
    }
    if (sq.escort) {
      const en = sq.escort.count || 1;
      for (let i = 0; i < en; i++) {
        const aa = (i / en) * Math.PI * 2 + this.eventRand() * 0.4;
        const rr = 110 + this.eventRand() * 40;
        add(
          sq.escort.kind,
          Math.max(50, Math.min(m.width - 50, cx + Math.cos(aa) * rr)),
          Math.max(50, Math.min(m.height - 50, cy + Math.sin(aa) * rr))
        );
      }
    }
    this._squadCenters.push({ x: cx, y: cy });
    if (this._squadCenters.length > 4) this._squadCenters.shift();
    const kinds = [sq.kind];
    if (sq.escort) kinds.push(sq.escort.kind);
    this.events.push({
      type: 'squadSpawn', name: sq.name, x: cx, y: cy, kinds,
      count: n + (sq.escort ? sq.escort.count : 0), tip: sq.tip,
    });
    this.hud.onEvent({ type: 'banner', text: `威胁 · ${sq.name}｜${sq.tip}`, long: true, color: sq.color || C.brassHi });
  }

  _fireTide() {
    this.tideFired = true;
    let n = 0;
    for (const rock of this.mapGen.map.rocks) {
      if (rock.tide && !rock.sunk) { rock.sunk = true; n++; }
    }
    if (n > 0) {
      this.hud.onEvent({ type: 'banner', text: '涨潮 · 外圈暗礁沉没', color: '#9fe8d8' });
    }
  }

  _fireVortex() {
    this.vortexFired = true;
    const m = this.mapGen.map;
    const rnd = this.eventRand;
    const v = { x: m.center.x, y: m.center.y, r: 150, grow: 0, t: 0 };
    // 随机挑一处水面：避开礁石，不偏向任何玩家
    for (let i = 0; i < 16; i++) {
      v.x = 240 + rnd() * (m.width - 480);
      v.y = 240 + rnd() * (m.height - 480);
      let ok = true;
      for (const rock of m.rocks) {
        if (rock.sunk) continue;
        if (Math.hypot(v.x - rock.x, v.y - rock.y) < rock.r + v.r + 60) { ok = false; break; }
      }
      if (ok) break;
    }
    this.liveVortex = v;
    m.liveVortex = v;
    this.hud.onEvent({ type: 'banner', text: '新漩涡浮现 · 别被卷进去', color: '#8fd6e8' });
  }

  _fireStorm() {
    this.stormFired = true;
    const m = this.mapGen.map;
    const rnd = this.eventRand;
    const a = rnd() * Math.PI * 2;
    const off = CONFIG.run.stormOffset;
    this.storm = {
      cx: Math.max(480, Math.min(m.width - 480, m.center.x + Math.cos(a) * off)),
      cy: Math.max(400, Math.min(m.height - 400, m.center.y + Math.sin(a) * off)),
      t: 0,
    };
    m.storm = this.storm;
    this.hud.onEvent({ type: 'banner', text: '风暴来袭 · 向安全海域靠拢', color: '#ff9a82' });
  }

  stormRadius() {
    if (this._stormForceR) return this._stormForceR; // 预览调试用
    if (!this.storm) return Infinity;
    const dur = Math.max(1, CONFIG.run.duration - CONFIG.run.stormAt);
    const k = Math.max(0, Math.min(1, this.storm.t / dur));
    const roomy = 2400;
    return CONFIG.run.stormRadius + (roomy - CONFIG.run.stormRadius) * (1 - k) * (1 - k);
  }

  // 当前已进化标记（传给升级面板，卡面据此区分「可进化 / 已进化」）
  _evolvedMap(p) {
    const out = {};
    for (const [inst, wKey] of this._evoPathList()) out[wKey] = !!(p[inst] && p[inst].evolved);
    return out;
  }

  // 单张卡在当前玩家状态下是否合法（用于面板补位与清洗）
  _choiceLegal(p, ch) {
    if (!p || !ch) return false;
    const W = CONFIG.weapons || {};
    const w = p.weapons || {};
    const id = ch.id;
    if (ch.encounter) return true;
    if (ch.filler || String(id).indexOf('repair') === 0) return true;
    if (ch.hullmod) {
      return !!HULL_MODS[ch.modId] && !(p.hullMods && p.hullMods[ch.modId]);
    }
    if (ch.evolve) {
      const path = this._evoPathList().find(([, wKey]) => wKey === ch.kind);
      if (!path) return false;
      const [inst, wKey, pKey, needW] = path;
      if (p[inst] && p[inst].evolved) return false;
      // 1:20 保底进化卡：不要求等级/被动，但必须已持有该武器（由玩家在面板里自选）
      if (ch.pity) return (w[wKey] | 0) > 0;
      const evo = CONFIG.evolution || {};
      const needP = wKey === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
      return (w[wKey] | 0) >= needW && (w[pKey] | 0) >= needP;
    }
    const kind = ch.kind || ch.id;
    const cfg = W[kind];
    if (!cfg) return false;
    const cur = w[kind] | 0;
    if (cur >= cfg.maxLevel) return false;
    if (cur === 0) {
      const BF = CONFIG.buildFocus || {};
      const passiveSet = new Set(BF.passives || []);
      const SL = BF.slots || { weapons: 4, passives: 3 };
      if (passiveSet.has(kind)) {
        let n = 0;
        for (const k of BF.passives || []) if ((w[k] | 0) > 0) n++;
        if (n >= SL.passives) return false;
      } else {
        let n = 0;
        for (const k of Object.keys(W)) if (!passiveSet.has(k) && (w[k] | 0) > 0) n++;
        if (n >= SL.weapons) return false;
      }
    }
    return true;
  }

  // P21-03：第 3/7 次升级面板固定给 1 张未持有的船体改造牌（不新增暂停/按钮）
  _hullModCardFor(p, offerNo) {
    const hm = CONFIG.hullmods || {};
    const slots = Array.isArray(hm.slots) ? hm.slots : [3, 7];
    if (!offerNo || !slots.includes(offerNo)) return null;
    if (!p) return null;
    const owned = p.hullMods || {};
    const avail = HULL_MOD_ORDER.filter((id) => !owned[id] && HULL_MODS[id]);
    if (!avail.length) return null;
    const pick = avail[Math.floor(lrand() * avail.length) % avail.length];
    const def = HULL_MODS[pick];
    return {
      kind: 'hullmod', id: `hull_${pick}`, hullmod: true, modId: pick, icon: def.icon,
      title: def.name, desc: def.card || def.rule || '船体改造', level: `船体改造 · ${def.slot}`,
      rarity: 'hullmod',
    };
  }

  // P21-02：同一面板选了 A 分支后，另一张互斥分支失效时补一张可用的既有升级卡（不只补修理）
  _usefulReplacementCard(p, existing) {
    const W = CONFIG.weapons || {};
    const w = (p && p.weapons) || {};
    const taken = new Set((existing || []).map((c) => c && c.id).filter(Boolean));
    for (const id of Object.keys(W)) {
      if (taken.has(id)) continue;
      const cur = w[id] | 0;
      const max = W[id].maxLevel || 0;
      if (cur <= 0 || cur >= max) continue;
      const card = { kind: id, id };
      if (!this._choiceLegal(p, card)) continue;
      let desc = W[id].desc || '升级';
      if (id === 'broadside') desc = `每舷 ${W.broadside.shots[cur]} 发 · 伤害 ${W.broadside.damage[cur]}`;
      else if (id === 'sail') desc = `极速 +${Math.round(W.sail.speedBonus[cur] * 100)}%`;
      return {
        kind: id, id, title: W[id].name || id, desc,
        level: `Lv${cur} → Lv${cur + 1}`,
      };
    }
    return null;
  }

  // 确定性补位卡：候选池合法卡不足本级选择次数（或第二张前槽位已满）时按固定顺序补入
  // 回复量与 _pickChoice 的实际结算一致：30% / 20% / 10%
  _fillerChoices() {
    return [
      {
        kind: 'repair', id: 'repair', title: '船体修理',
        desc: '抢修 30% 船体解毒解电 · 马上再战',
        rule: cardRule('repair', 1), verb: '抢修',
        level: '消耗品', filler: true,
      },
      {
        kind: 'repair2', id: 'repair2', title: '应急修补',
        desc: '应急修补 20% 船体 · 立刻再战',
        rule: cardRule('repair2', 1), verb: '抢修',
        level: '消耗品', filler: true,
      },
      {
        kind: 'repair3', id: 'repair3', title: '应急补给',
        desc: '应急补给 10% 船体 · 立刻再战',
        rule: cardRule('repair3', 1), verb: '抢修',
        level: '消耗品', filler: true,
      },
    ];
  }

  // ── P21-01 v1.1「奇遇」：每局 1–2 次替换升级三选一 ──────────────────────
  // 第 1 次升级固定卡牌教学；成长第 3 次必出奇遇、第 7 次 60% 再出一次（每局 1–2 次，不每次升级都出）。
  _pickEncounter(p) {
    const seen = p._seenEncounters || (p._seenEncounters = new Set());
    let pool = ENCOUNTERS.filter((e) => !seen.has(e.id));
    if (!pool.length) pool = ENCOUNTERS.slice();
    if (!pool.length) return null;
    const pick = pool[Math.min(pool.length - 1, Math.floor(lrand() * pool.length))];
    if (pick) seen.add(pick.id);
    return pick || null;
  }

  _maybeOpenEncounter(p, seq, source) {
    if (!p || !seq) return false;
    let due = false;
    if (seq === 3) due = true;
    else if (seq === 7 && lrand() < 0.6) due = true;
    if (p._encounterDue) due = true;
    if (!due) return false;
    // 1:20 保底优先；奇遇顺延到下一面板
    if (p._evoPityPending && this._evolvedCount(p) === 0) { p._encounterDue = true; return false; }
    p._encounterDue = false;
    const enc = this._pickEncounter(p);
    if (!enc) return false;
    const choices = buildEncounterChoices(enc);
    if (!choices.length) return false;
    const t = +(this.director ? this.director.time : 0).toFixed(2);
    const meta = { t, seq, id: enc.id, options: enc.options.map((o) => ({ id: o.id, tag: o.tag, effect: o.effect })) };
    (p._encounterLog || (p._encounterLog = [])).push(meta);
    this.telemetry.event('run_encounter', meta);
    this._rerollState = { free: false, ad: false, used: true };
    if (this.input) { this._cancelCharges(); this.input.reset(); }
    this.levelup.open(
      choices,
      this.players.length > 1 ? p.id : null,
      this._rerollState,
      p.weapons,
      `奇遇 · ${enc.tagline}`,
      {
        picks: 1, evolved: this._evolvedMap(p),
        kind: 'encounter', eyebrow: 'E N C O U N T E R',
        title: `奇遇 · ${enc.name}`, hideReroll: true,
      }
    );
    if (this._chainPanelGate) this.levelup.gate = Math.max(this.levelup.gate || 0, 0.42);
    const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!this._choiceCueAt || nowMs - this._choiceCueAt > 80) {
      this._choiceCueAt = nowMs;
      this.sound.play('levelup');
      this.sound.play('cardFlip');
    }
    return true;
  }

  _spawnEncounterFish(p, kinds, n, r0, r1) {
    if (!p || !p.ship || !this.fishSchool || !this.fishSchool._makeKind) return;
    const map = this.mapGen && this.mapGen.map;
    const w = map ? map.width : CONFIG.world.width;
    const h = map ? map.height : CONFIG.world.height;
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 2 + lrand() * 0.4;
      const r = r0 + (r1 - r0) * lrand();
      const x = Math.max(50, Math.min(w - 50, p.ship.x + Math.cos(a) * r));
      const y = Math.max(50, Math.min(h - 50, p.ship.y + Math.sin(a) * r));
      const kind = kinds[i % kinds.length] || 'common';
      const f = this.fishSchool._makeKind(x, y, kind, 2);
      if (kind === 'elite') {
        f.elite = true;
        f.kind = 'elite';
        if (!f.affix) f.affix = ['swift', 'shell', 'venom', 'static', 'tidecaller'][Math.floor(lrand() * 5)];
      }
      f.x = x; f.y = y;
      this.fishSchool.fishes.push(f);
    }
  }

  _grantEncounterItem(p) {
    const kind = ITEM_POOL[Math.floor(lrand() * ITEM_POOL.length)];
    const cap = (CONFIG.items && CONFIG.items.maxCarry) || 2;
    const maxHp = p.ship.maxHp || CONFIG.ship.hp;
    if (p.items.length < cap) {
      p.items.push(kind);
      return `获得 ${ITEM_NAME[kind] || '补给'}`;
    }
    p.ship.hp = Math.min(maxHp, p.ship.hp + maxHp * 0.10);
    return '道具已满 · 改回 10% 船体';
  }

  _applyEncounter(p, ch) {
    if (!p || !p.ship || !ch) return;
    const maxHp = p.ship.maxHp || CONFIG.ship.hp;
    const sx = p.ship.x, sy = p.ship.y;
    const t = +(this.director ? this.director.time : 0).toFixed(2);
    let line = '';
    switch (ch.effect) {
      case 'lootAmbush': {
        const got = this._grantEncounterItem(p);
        this._spawnEncounterFish(p, ['common', 'common', 'swift', 'herring'], 6, 120, 190);
        line = `撬开暗格：${got} · 6 条鱼被惊动`;
        break;
      }
      case 'healSurgeCost': {
        p.ship.hp = Math.min(maxHp, p.ship.hp + maxHp * 0.25);
        p._surgeMaxDelta = (p._surgeMaxDelta || 0) - 1;
        line = '拆铜板：船体 +25% · 本局潮涌上限 -1';
        break;
      }
      case 'rerollHeal': {
        this._freeReroll = Math.max(0, (this._freeReroll || 0) + 1);
        p.ship.hp = Math.min(maxHp, p.ship.hp + maxHp * 0.10);
        line = '记下位置：免费重抽 +1 · 船体 +10%';
        break;
      }
      case 'bellSpawn': {
        this._spawnEncounterFish(p, ['common', 'herring', 'swift', 'common'], 12, 150, 240);
        line = '敲钟聚鱼：12 条鱼绕船现身';
        break;
      }
      case 'bellThreshold': {
        p._surgeThresholdDelta = (p._surgeThresholdDelta || 0) - 2;
        line = '拆钟带走：本局潮涌阈值 -2';
        break;
      }
      case 'barrelUnknown': {
        if (lrand() < 0.5) {
          line = `劈开酒桶：${this._grantEncounterItem(p)}`;
        } else {
          p.ship.hp = Math.max(1, p.ship.hp - maxHp * 0.15);
          this._spawnEncounterFish(p, ['swift', 'common'], 3, 110, 170);
          line = '劈开酒桶：船体 -15% · 3 条追鱼浮出';
        }
        break;
      }
      case 'burnRingRisk': {
        const R = 140;
        const fishes = (this.fishSchool && this.fishSchool.fishes) || [];
        for (const f of fishes) {
          if (f.dead) continue;
          const dx = f.x - sx, dy = f.y - sy;
          if (dx * dx + dy * dy > (R + (f.radius || 8)) ** 2) continue;
          const heavy = !!(f.elite || f.kind === 'elite');
          const d = heavy ? 18 : 40;
          f.hp -= d; f.hitFlash = 1;
          if (!heavy && !f.knockImmune) {
            const dd = Math.hypot(dx, dy) || 1;
            f.x += (dx / dd) * 20; f.y += (dy / dd) * 20;
          }
          if (f.hp <= 0) {
            f.dead = true;
            this.events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: d, src: 'fire' });
          } else {
            this.events.push({ type: 'hit', x: f.x, y: f.y, damage: d, src: 'fire', playerId: p.id });
          }
        }
        this.events.push({ type: 'pufferBoom', x: sx, y: sy, radius: R });
        if (this.vfx && this.vfx.fire) this.vfx.fire(sx, sy, 0, { evo: false, surge: false });
        this._spawnEncounterFish(p, ['elite'], 1, 210, 240);
        line = '点火烧桶：清船周普通鱼 · 招来 1 只精英';
        break;
      }
      case 'healGuard': {
        p.ship.hp = Math.min(maxHp, p.ship.hp + maxHp * 0.12);
        p.ship.invincible = Math.max(p.ship.invincible || 0, 1.5);
        line = '推回海里：船体 +12% · 护免 1.5 秒';
        break;
      }
      case 'fogUnknown': {
        if (lrand() < 0.5) line = `雾里有货：${this._grantEncounterItem(p)}`;
        else {
          p.ship.hp = Math.max(1, p.ship.hp - maxHp * 0.15);
          line = '雾里咬人：船体 -15%';
        }
        break;
      }
      case 'guardReroll': {
        p.ship.invincible = Math.max(p.ship.invincible || 0, 2);
        this._freeReroll = Math.max(0, (this._freeReroll || 0) + 1);
        line = '守灯不动：护免 2 秒 · 免费重抽 +1';
        break;
      }
      default:
        line = '奇遇已记下';
    }
    this.telemetry.event('run_encounter_result', { t, id: ch.encId, opt: ch.optId, tag: ch.tag, effect: ch.effect, line });
    if (this.hud) this.hud.onEvent({ type: 'banner', text: `奇遇 · ${ch.title}：${line}`, color: C.brassHi, long: true });
  }

  // 1:20 保底进化卡（P21-01）：只为玩家已持有的武器各给一张，让玩家自己挑方向；
  // 不按流派/构筑推断，也不自动选。三张里放满已持有武器的进化（最多 3 张），不足由普通卡补位。
  _pityEvoChoices(p) {
    const w = (p && p.weapons) || {};
    const out = [];
    for (const [inst, wKey] of this._evoPathList()) {
      if ((w[wKey] | 0) <= 0) continue;
      if (p[inst] && p[inst].evolved) continue;
      if (out.length >= 3) break;
      const list = EVO_BY_WEAPON[wKey] || [];
      const e = list.find((x) => !x.branch) || list[0];
      if (!e) continue;
      out.push({
        kind: wKey, id: `pityEvolve:${wKey}`, evolve: true, pity: true,
        branch: !!e.branch, evoVariant: e.branch ? 'branch' : 'base',
        icon: e.icon || `evo_${wKey}`,
        title: `进化·${e.name}`,
        rule: `1:20 保底：自选${e.name}，立刻形态质变`,
        desc: `1:20 保底：自选${e.name}，立刻形态质变`,
        level: '1:20 保底 · 自选一次',
        verb: cardVerb(wKey),
      });
    }
    return out;
  }

  // 当前可进入卡池的进化卡（P21-02：全部由 codexdata.EVOLUTIONS 单源生成；
  // 条件满足 + 不早于 evoCardGate；同门槛多分支时成对进同一面板二选一）
  _evoCardChoices(p) {
    const evo = CONFIG.evolution || {};
    const w = p.weapons || {};
    const gateFirst = evo.cardGate != null ? evo.cardGate : (FEEL.growth.evoCardGate || 0);
    const gateAfter = evo.cardGateAfter != null ? evo.cardGateAfter : gateFirst;
    const gate = this._evolvedCount(p) > 0 ? gateAfter : gateFirst;
    if (this.director && this.director.time < gate) return [];
    const out = [];
    for (const e of EVOLUTIONS) {
      const instKey = e.weapon === 'broadside' ? 'cannon' : e.weapon;
      const inst = p[instKey];
      if (!inst || inst.evolved) continue;
      const needW = e.weapon === 'broadside' ? (evo.broadsideLv || 3) : (evo.weaponLv || 2);
      const needP = e.weapon === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
      if ((w[e.weapon] | 0) < needW || (w[e.passive] | 0) < needP) continue;
      out.push({
        kind: e.weapon, id: e.cardId, evolve: true, branch: !!e.branch,
        evoVariant: e.branch ? 'branch' : 'base', icon: e.icon || `evo_${e.weapon}`,
        title: `${e.branch ? '分支进化' : '进化'} · ${e.name}`,
        desc: e.desc || e.lore || '形态质变',
        level: '形态质变', evoName: e.name,
      });
    }
    // P21-05：三把新武器各 1 条进化
    if (!p.cleaver.evolved && w.cleaver >= evo.weaponLv && w.ram >= evo.passiveLv) {
      out.push({
        kind: 'cleaver', id: 'evolveCleaver', evolve: true, icon: 'evo_cleaver',
        title: '进化 · 回澜斩',
        desc: '满势重斩化作环身回澜波；冲刺回斩一并触发，蓄势更稳',
        level: '形态质变',
      });
    }
    if (!p.tether.evolved && w.tether >= evo.weaponLv && w.tide >= evo.passiveLv) {
      out.push({
        kind: 'tether', id: 'evolveTether', evolve: true, icon: 'evo_tether',
        title: '进化 · 绞海双索',
        desc: '双索绕船绞拽；拖撞更重，并把拖到的冻鱼直接撞碎',
        level: '形态质变',
      });
    }
    if (!p.ricochet.evolved && w.ricochet >= evo.weaponLv && w.ember >= evo.passiveLv) {
      out.push({
        kind: 'ricochet', id: 'evolveRicochet', evolve: true, icon: 'evo_ricochet',
        title: '进化 · 裂潮轮刃',
        desc: '双刃回旋齐发；潮爆点燃邻近油污并给周围鱼挂燃烧',
        level: '形态质变',
      });
    }
    return out;
  }

  // 按权重无放回抽样：只影响出现概率/相关性，不预设卡位
  _weightedSample(items, count) {
    const rest = items.slice();
    const out = [];
    while (out.length < count && rest.length) {
      let total = 0;
      for (const it of rest) total += Math.max(0, it.weight);
      let pick = rest.length - 1;
      if (total > 0) {
        let r = lrand() * total;
        for (let i = 0; i < rest.length; i++) {
          r -= Math.max(0, rest[i].weight);
          if (r <= 0) { pick = i; break; }
        }
      }
      out.push(rest[pick].card);
      rest.splice(pick, 1);
    }
    return out;
  }

  // 三选一抽样（P21-01）：动词不同的卡优先，保证三张里至少两张不是同一件事。
  _sampleOffer(candidates, weights, count) {
    const rest = candidates.slice();
    const out = [];
    while (out.length < count && rest.length) {
      const usedVerbs = new Set(out.map((c) => c.verb || (c.evolve ? '进化' : '强化')));
      const localW = [];
      let total = 0;
      for (const c of rest) {
        let w = Math.max(0, weights.get(c.id) || 1);
        const v = c.verb || (c.evolve ? '进化' : '强化');
        if (out.length > 0) {
          if (usedVerbs.size < 2 && usedVerbs.has(v)) w *= 0.18;
          else if (usedVerbs.size >= 2 && usedVerbs.has(v)) w *= 0.55;
        }
        localW.push(w);
        total += w;
      }
      let pick = rest.length - 1;
      if (total > 0) {
        let r = lrand() * total;
        for (let i = 0; i < rest.length; i++) {
          r -= localW[i];
          if (r <= 0) { pick = i; break; }
        }
      }
      out.push(rest[pick]);
      rest.splice(pick, 1);
    }
    return out;
  }

  // 硬兜底：若抽出的牌动词只有一种，用候选池里动词不同的卡替换权重最低的一张。
  _ensureVerbDiversity(choices, candidates, weights, p) {
    const verbOf = (c) => c.verb || (c.evolve ? '进化' : '强化');
    const distinct = (arr) => new Set(arr.map(verbOf)).size;
    if (!choices || choices.length < 2 || distinct(choices) >= 2) return choices;
    const usedIds = new Set(choices.map((c) => c.id));
    const alt = candidates.filter((c) => c && !usedIds.has(c.id) && this._choiceLegal(p, c) && verbOf(c) !== verbOf(choices[0]));
    if (!alt.length) return choices;
    // 选出权重最高的异动词卡；替换选择中权重最低的非进化/非保底卡
    alt.sort((a, b) => (weights.get(b.id) || 1) - (weights.get(a.id) || 1));
    let ri = -1, rw = Infinity;
    for (let i = 0; i < choices.length; i++) {
      const c = choices[i];
      if (c.evolve) continue;
      const wt = weights.get(c.id) || 1;
      if (wt < rw - 1e-9) { rw = wt; ri = i; }
    }
    if (ri < 0) ri = choices.length - 1;
    const out = choices.slice();
    out[ri] = alt[0];
    return out;
  }

  // 第一张选完后：第二张前重新校验剩余卡（例如新武器/被动槽位刚被占满），
  // 不合法卡按确定性补位规则替换为补给卡；保证剩余合法卡数 ≥ picksLeft。
  _legalizePanel(p) {
    const lv = this.levelup;
    if (!p || !lv || !lv.active || lv.picksLeft <= 0) return;
    const used = new Set();
    for (let i = 0; i < lv.choices.length; i++) if (lv.choices[i]) used.add(lv.choices[i].id);
    let countChanged = false;
    for (let i = 0; i < lv.choices.length; i++) {
      if (lv.isPicked(i)) continue;
      const ch = lv.choices[i];
      if (ch && this._choiceLegal(p, ch)) continue;
      let fill = ch && ch.evolve ? this._usefulReplacementCard(p, lv.choices) : null;
      if (!fill) fill = this._fillerChoices().find((f) => !used.has(f.id));
      if (fill) {
        lv.choices[i] = fill;
        used.add(fill.id);
      } else {
        lv.choices[i] = null;
      }
    }
    let legalN = 0;
    for (let i = 0; i < lv.choices.length; i++) {
      if (!lv.isPicked(i) && lv.choices[i] && this._choiceLegal(p, lv.choices[i])) legalN++;
    }
    while (legalN < lv.picksLeft) {
      const fill = this._fillerChoices().find((f) => !used.has(f.id));
      if (!fill) break;
      const freeIdx = lv.choices.findIndex((c, i) => !lv.isPicked(i) && (!c || !this._choiceLegal(p, c)));
      if (freeIdx >= 0) {
        lv.choices[freeIdx] = fill;
      } else if (lv.choices.length < 3) {
        lv.choices.push(fill);
        countChanged = true;
      } else {
        break;
      }
      used.add(fill.id);
      legalN++;
    }
    if (countChanged) lv._layout();
    this._markChoices(p, lv.choices.filter(Boolean));
  }

  // 升级三选一（单选）：从可用池按权重抽 3 张，每次只拿 1 张；奇遇替换本次升级
  _openChoices(player = this.players[0], opts = {}) {
    const p = player;
    // A2/B1-2：6 秒开局补给与自然经验升级分开记账（口径：自然首升级 = Lv2→Lv3，不含开局补给）
    const source = opts.source
      || (opts.reroll ? this._choiceSource
        : (((p._openingSupplyPicks || 0) > 0 && (p._naturalChoicePicks || 0) <= 0) ? 'opening_supply' : 'natural'));
    if (!opts.reroll) this._choiceSource = source;
    // P21-01 v1.1：成长序（含 6s 开局补给）；第 1 次升级固定卡牌教学，之后按序穿插 1–2 次奇遇
    let growthSeq = null;
    if (!opts.reroll && (source === 'opening_supply' || source === 'natural')) {
      p._growthSeq = (p._growthSeq || 0) + 1;
      growthSeq = p._growthSeq;
      if (this._maybeOpenEncounter(p, growthSeq, source)) return;
    }
    const firstNatural = source === 'natural' && !opts.reroll
      && this._firstNaturalLv3At != null && this._firstNaturalChoiceAt == null;
    if (firstNatural) this._firstNaturalChoiceAt = this.director ? this.director.time : 0;
    // P21-03：每个自然升级入队一次；非重抽面板消费一个序号，第 3/7 次升级据此并入改造牌
    if (!opts.reroll) {
      if (source === 'opening_supply') {
        p._currentOfferNo = null;
      } else {
        const q = p._upgradeQueue;
        p._currentOfferNo = (Array.isArray(q) && q.length) ? q.shift() : null;
      }
    }
    const offerNo = p._currentOfferNo;
    // 每次新升级给一次重抽机会（每局 1 次免费，之后看广告）
    if (!opts.reroll) {
      this._rerollState = { free: this._freeReroll > 0, ad: this.ads.available, used: false };
      this.telemetry.event('run_levelup', {
        level: p.level, pending: p.pendingLevels,
        weapons: Object.keys(p.weapons).filter((k) => p.weapons[k] > 0).length,
        source, openingSupply: source === 'opening_supply', firstNaturalLv3: firstNatural,
        reachedAt: firstNatural ? this._firstNaturalLv3At : undefined,
      });
      if (firstNatural) {
        this.telemetry.event('run_first_upgrade', {
          fromLevel: 2, toLevel: 3,
          reachedAt: +(this._firstNaturalLv3At || 0).toFixed(2),
          openedAt: +(this._firstNaturalChoiceAt || 0).toFixed(2),
        });
      }
    }
    const W = CONFIG.weapons;
    const w = p.weapons;
    let pool = [];
    if (w.broadside < W.broadside.maxLevel) {
      const lv = w.broadside;
      pool.push({
        kind: 'broadside', id: 'broadside',
        title: '舷侧火炮',
        desc: `每舷 ${W.broadside.shots[lv]} 发 · 伤害 ${W.broadside.damage[lv]}`,
        level: `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.sail < W.sail.maxLevel) {
      pool.push({
        kind: 'sail', id: 'sail',
        title: '风帆',
        desc: `极速 +${Math.round(W.sail.speedBonus[w.sail] * 100)}%`,
        level: `Lv${w.sail} → Lv${w.sail + 1}`,
      });
    }
    // P18-A3：拖网 / 深水炸弹 / 鲸油喷筒（放在流派新卡前段，三选一里能稳定被看到）
    if (w.trawl < W.trawl.maxLevel) {
      const lv = w.trawl;
      pool.push({
        kind: 'trawl', id: 'trawl',
        title: w.trawl === 0 ? '获得 拖网' : '拖网',
        desc: w.trawl === 0
          ? `${WEAPON_DESC.trawl} ${WEAPON_COST.trawl}`
          : `网长 ${W.trawl.length[lv]} · 伤害 ${W.trawl.damage[lv]}`,
        level: w.trawl === 0 ? '新武器 · 拖曳' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.depthcharge < W.depthcharge.maxLevel) {
      const lv = w.depthcharge;
      pool.push({
        kind: 'depthcharge', id: 'depthcharge',
        title: w.depthcharge === 0 ? '获得 深水炸弹' : '深水炸弹',
        desc: w.depthcharge === 0
          ? `${WEAPON_DESC.depthcharge} ${WEAPON_COST.depthcharge}`
          : `爆炸 ${W.depthcharge.damage[lv]} · 范围 ${W.depthcharge.radius[lv]}`,
        level: w.depthcharge === 0 ? '新武器 · 远投' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.whaleoil < W.whaleoil.maxLevel) {
      const lv = w.whaleoil;
      pool.push({
        kind: 'whaleoil', id: 'whaleoil',
        title: w.whaleoil === 0 ? '获得 鲸油喷筒' : '鲸油喷筒',
        desc: w.whaleoil === 0
          ? `${WEAPON_DESC.whaleoil} ${WEAPON_COST.whaleoil}`
          : `射程 ${W.whaleoil.range[lv]} · 油池 ${W.whaleoil.slickTime[lv]}s`,
        level: w.whaleoil === 0 ? '新武器 · 喷油' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    // P21-05：三把新武器卡（近战蓄势 / 拖拽系留 / 潮印连锁）
    if (w.cleaver < W.cleaver.maxLevel) {
      const lv = w.cleaver;
      pool.push({
        kind: 'cleaver', id: 'cleaver',
        title: w.cleaver === 0 ? '获得 斩浪斧' : '斩浪斧',
        desc: w.cleaver === 0
          ? `${WEAPON_DESC.cleaver} ${WEAPON_COST.cleaver}`
          : `横扫 ${W.cleaver.damage[lv]} · 射程 ${W.cleaver.range[lv]}`,
        level: w.cleaver === 0 ? '新武器 · 近战蓄势' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.tether < W.tether.maxLevel) {
      const lv = w.tether;
      pool.push({
        kind: 'tether', id: 'tether',
        title: w.tether === 0 ? '获得 缚潮索' : '缚潮索',
        desc: w.tether === 0
          ? `${WEAPON_DESC.tether} ${WEAPON_COST.tether}`
          : `系留 ${W.tether.hold[lv]}s · 拖撞 ${W.tether.slam[lv]}`,
        level: w.tether === 0 ? '新武器 · 拖拽控制' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.ricochet < W.ricochet.maxLevel) {
      const lv = w.ricochet;
      pool.push({
        kind: 'ricochet', id: 'ricochet',
        title: w.ricochet === 0 ? '获得 回潮刃' : '回潮刃',
        desc: w.ricochet === 0
          ? `${WEAPON_DESC.ricochet} ${WEAPON_COST.ricochet}`
          : `弹射 ${W.ricochet.bounces[lv]} · 潮爆 ${W.ricochet.burstDmg[lv]}`,
        level: w.ricochet === 0 ? '新武器 · 潮印连锁' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    // §5.2 武器池扩展：引雷桅杆 / 照明灯笼
    if (w.lightning < W.lightning.maxLevel) {
      const lv = w.lightning;
      pool.push({
        kind: 'lightning', id: 'lightning',
        title: w.lightning === 0 ? '获得 引雷桅杆' : '引雷桅杆',
        desc: w.lightning === 0
          ? `${WEAPON_DESC.lightning} ${WEAPON_COST.lightning}`
          : `伤害 ${W.lightning.damage[lv]} · 连锁 +${W.lightning.extra[lv]}`,
        level: w.lightning === 0 ? '新武器' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.lantern < W.lantern.maxLevel) {
      const lv = w.lantern;
      pool.push({
        kind: 'lantern', id: 'lantern',
        title: w.lantern === 0 ? '获得 照明灯笼' : '照明灯笼',
        desc: w.lantern === 0
          ? `${WEAPON_DESC.lantern} ${WEAPON_COST.lantern}`
          : `诱怪半径 ${W.lantern.radius[lv]}`,
        level: w.lantern === 0 ? '新武器' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    // 附录·武器池扩展：召唤流派（海豚伙伴）与区域控制（唤潮螺）
    if (w.dolphin < W.dolphin.maxLevel) {
      const lv = w.dolphin;
      pool.push({
        kind: 'dolphin', id: 'dolphin',
        title: w.dolphin === 0 ? '获得 海豚伙伴' : '海豚伙伴',
        desc: w.dolphin === 0
          ? `${WEAPON_DESC.dolphin} ${WEAPON_COST.dolphin}`
          : `海豚 ×${W.dolphin.count[lv]} · 伤害 ${W.dolphin.damage[lv]}`,
        level: w.dolphin === 0 ? '新武器 · 召唤' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.whirlpool < W.whirlpool.maxLevel) {
      const lv = w.whirlpool;
      pool.push({
        kind: 'whirlpool', id: 'whirlpool',
        title: w.whirlpool === 0 ? '获得 唤潮螺' : '唤潮螺',
        desc: w.whirlpool === 0
          ? `${WEAPON_DESC.whirlpool} ${WEAPON_COST.whirlpool}`
          : `漩涡 ${W.whirlpool.maxPools[lv]} 个 · 伤害 ${W.whirlpool.damage[lv]}`,
        level: w.whirlpool === 0 ? '新武器 · 控场' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.charge < W.charge.maxLevel) {
      const lv = w.charge;
      pool.push({
        kind: 'charge', id: 'charge',
        title: w.charge === 0 ? '获得 突进冲角' : '突进冲角',
        desc: w.charge === 0
          ? `${WEAPON_DESC.charge} ${WEAPON_COST.charge}`
          : `冲撞伤害 ${W.charge.damage[lv]} · 冷却 ${W.charge.interval[lv]}s`,
        level: w.charge === 0 ? '新武器 · 冲撞' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.tentacle < W.tentacle.maxLevel) {
      const lv = w.tentacle;
      pool.push({
        kind: 'tentacle', id: 'tentacle',
        title: w.tentacle === 0 ? '获得 章鱼幼体' : '章鱼幼体',
        desc: w.tentacle === 0
          ? `${WEAPON_DESC.tentacle} ${WEAPON_COST.tentacle}`
          : `触手 ×${W.tentacle.count[lv]} · 伤害 ${W.tentacle.damage[lv]}`,
        level: w.tentacle === 0 ? '新武器 · 召唤' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.frost < W.frost.maxLevel) {
      const lv = w.frost;
      pool.push({
        kind: 'frost', id: 'frost',
        title: w.frost === 0 ? '获得 寒潮领域' : '寒潮领域',
        desc: w.frost === 0
          ? `${WEAPON_DESC.frost} ${WEAPON_COST.frost}`
          : `半径 ${W.frost.radius[lv]} · 伤害 ${W.frost.damage[lv]}`,
        level: w.frost === 0 ? '新武器 · 风暴' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    // 路线图 §3：水雷 / 灯塔光束 / 船首弩 / 鲸歌
    if (w.mine < W.mine.maxLevel) {
      const lv = w.mine;
      pool.push({
        kind: 'mine', id: 'mine',
        title: w.mine === 0 ? '获得 水雷' : '水雷',
        desc: w.mine === 0
          ? `${WEAPON_DESC.mine} ${WEAPON_COST.mine}`
          : `爆炸 ${W.mine.damage[lv]} · 范围 ${W.mine.radius[lv]}`,
        level: w.mine === 0 ? '新武器 · 控场' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.beacon < W.beacon.maxLevel) {
      const lv = w.beacon;
      pool.push({
        kind: 'beacon', id: 'beacon',
        title: w.beacon === 0 ? '获得 灯塔光束' : '灯塔光束',
        desc: w.beacon === 0
          ? `${WEAPON_DESC.beacon} ${WEAPON_COST.beacon}`
          : `伤害 ${W.beacon.damage[lv]} · 长度 ${W.beacon.length[lv]}`,
        level: w.beacon === 0 ? '新武器 · 光束' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.ballista < W.ballista.maxLevel) {
      const lv = w.ballista;
      pool.push({
        kind: 'ballista', id: 'ballista',
        title: w.ballista === 0 ? '获得 船首弩' : '船首弩',
        desc: w.ballista === 0
          ? `${WEAPON_DESC.ballista} ${WEAPON_COST.ballista}`
          : `伤害 ${W.ballista.damage[lv]} · 穿透 ${W.ballista.pierce[lv]}`,
        level: w.ballista === 0 ? '新武器 · 直射' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.whalesong < W.whalesong.maxLevel) {
      const lv = w.whalesong;
      pool.push({
        kind: 'whalesong', id: 'whalesong',
        title: w.whalesong === 0 ? '获得 鲸歌' : '鲸歌',
        desc: w.whalesong === 0
          ? `${WEAPON_DESC.whalesong} ${WEAPON_COST.whalesong}`
          : `伤害 ${W.whalesong.damage[lv]} · 半径 ${W.whalesong.radius[lv]}`,
        level: w.whalesong === 0 ? '新武器 · 环击' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    // 配套被动（进化条件）+ P18-B4 通用被动
    for (const id of ['compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']) {
      if (w[id] < W[id].maxLevel) {
        pool.push({
          kind: id, id,
          title: `${W[id].name}`,
          desc: W[id].desc,
          level: `Lv${w[id]} → Lv${w[id] + 1}`,
        });
      }
    }
    pool.push({
      kind: 'repair', id: 'repair',
      title: '船体修理',
      desc: `立即回复 ${Math.round(CONFIG.items.repair * 100)}% 船体 · 解毒/解电`,
      level: '消耗品',
    });
    const BF = CONFIG.buildFocus || {};
    const passiveSet = new Set(BF.passives || []);
    const SL = BF.slots || { weapons: 4, passives: 3 };
    const activeIds = Object.keys(W).filter((id) => !passiveSet.has(id));
    let ownedActive = 0, ownedPassive = 0;
    for (const id of activeIds) if (w[id] > 0) ownedActive++;
    for (const id of BF.passives || []) if ((w[id] | 0) > 0) ownedPassive++;
    if (ownedActive >= SL.weapons) {
      pool = pool.filter((c) => c.kind === 'repair' || passiveSet.has(c.id) || w[c.id] > 0);
    }
    if (ownedPassive >= SL.passives) {
      pool = pool.filter((c) => c.kind === 'repair' || !passiveSet.has(c.id) || w[c.id] > 0);
    }
    // P21-01 卡池 3.0：每张卡带“动词 + 一句拿了以后我要做什么”；纯回复卡设本局上限。
    const repairCap = Math.max(1, (CONFIG.progression && CONFIG.progression.repairCap) || 3);
    const repairUsed = p._repairPicks || 0;
    const isRepairCard = (c) => !!(c && (c.filler || String(c.id || '').indexOf('repair') === 0));
    const decorate = (c) => {
      if (!c) return c;
      if (c.evolve) {
        const id = c.kind || c.id || '';
        c.verb = c.verb || cardVerb(id);
        if (!c.rule) c.rule = String(c.desc || '').split(/[；;，,]/)[0].trim() || '形态质变';
        return c;
      }
      const id = c.kind || c.id;
      if (isRepairCard(c)) {
        c.verb = cardVerb(c.id);
        c.rule = cardRule(c.id, 1, W);
        c.desc = c.rule;
        if (c.id === 'repair') c.desc = `立即回复 ${Math.round(CONFIG.items.repair * 100)}% 船体 · ${c.rule}`;
        return c;
      }
      const cur = w[id] | 0;
      const nextLv = Math.min((W[id] && W[id].maxLevel) || 5, cur + 1);
      c.verb = cardVerb(id);
      c.rule = cardRule(id, nextLv, W);
      c.desc = c.rule;
      return c;
    };
    pool = pool.filter((c) => !(String(c.id || '') === 'repair' && repairUsed >= repairCap));
    pool.forEach(decorate);
    // 进化卡：条件满足才进候选池；只给普通权重，不置顶/不强制配对
    const evo = CONFIG.evolution || {};
    const evoChoices = this._evoCardChoices(p);
    evoChoices.forEach(decorate);
    // 1:20 保底（P21-01）：仅在仍未进化时触发一次；把玩家已持有武器的进化卡摆进面板自选
    let pityCards = [];
    if (!opts.reroll && p._evoPityPending && this._evolvedCount(p) === 0) {
      p._evoPityPending = false;
      pityCards = this._pityEvoChoices(p);
      p._evoPityLast = {
        t: +(this.director ? this.director.time : 0).toFixed(2),
        kinds: pityCards.map((c) => c.kind),
      };
      this.telemetry.event('run_evo_pity', {
        t: +(this.director ? this.director.time : 0).toFixed(2),
        kinds: pityCards.map((c) => c.kind),
      });
      if (pityCards.length) {
        this.hud.onEvent({ type: 'banner', text: '1:20 保底 · 自选一条已持有武器的形态质变', color: '#ffd98e' });
      }
    }
    const poolById = new Map(pool.map((c) => [c.id, c]));
    for (const c of evoChoices) {
      if (!poolById.has(c.id)) { pool.push(c); poolById.set(c.id, c); }
    }
    let candidates = pool.slice();
    // 一局内不出现两张完全重复的牌：同面板按 id/卡面严格去重（见下方 dedup）；
    // 跨面板对“上一面板同面卡”只做大幅降权（×0.08），不永久屏蔽，避免玩家没拿的牌再也刷不到。
    const faceOf = (c) => card3Signature(c);
    if (!p._seenFaces) p._seenFaces = new Set();
    if (!p._lastOfferFaces) p._lastOfferFaces = new Set();
    if (!opts.reroll) {
      // 一局内不得出现两张完全重复的牌：玩家真正选过牌的面板，其另外两张也记为“已出现”，
      // 后续面板不再重发同面卡（池子被抽空时才兜底放回，保证始终能给出三选）。
      const fresh = candidates.filter((c) => isRepairCard(c) || !p._seenFaces.has(faceOf(c)));
      if (fresh.length >= 4) candidates = fresh;
    }
    // 进化路径状态（仅用于“可推进卡”可达性保底，不推断流派/不给缺件加权）
    const paths = this._evoPathList().map(([inst, wKey, pKey, needW, wName, pName, evoName]) => {
      const evolved = !!(p[inst] && p[inst].evolved);
      const needP = wKey === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
      const wCur = w[wKey] | 0;
      const pCur = w[pKey] | 0;
      return {
        inst, wKey, pKey, needW, needP, wName, pName, evoName, evolved, wCur, pCur,
        ready: !evolved && wCur >= needW && pCur >= needP,
        steps: Math.max(0, needW - Math.min(wCur, needW)) + Math.max(0, needP - Math.min(pCur, needP)),
      };
    });
    const hpRatio = p.ship ? (p.ship.hp / Math.max(1, p.ship.maxHp)) : 1;
    const relevant = new Set();
    for (const c of candidates) {
      if (c.evolve) { relevant.add(c.id); continue; }
      const id = c.id || c.kind;
      if ((w[id] | 0) > 0) relevant.add(c.id);
      if (id === 'repair' && hpRatio < 0.45) relevant.add(c.id);
    }
    // 权重：只影响出现概率，不按流派倾向/进化缺件自动保送
    const weights = new Map();
    for (const c of candidates) {
      let weight = 1;
      if (c.evolve) {
        weight = this._evolvedCount(p) > 0 ? (evo.cardWeightAfter || 5) : (evo.cardWeight || 8);
      } else if (c.id === 'repair') {
        weight = hpRatio < 0.5 ? 1.5 : 0.75;
      } else {
        const id = c.id || c.kind;
        if ((w[id] | 0) > 0) weight *= 1.35;
        if (p._lastOfferFaces.has(faceOf(c))) weight *= 0.08;
        // P21-05：新武器进池但降低基础露出，避免把既有构筑的卡位/选卡挤坏
        if ((w[id] | 0) === 0 && Array.isArray(BF.newWeapons) && BF.newWeapons.includes(id)) {
          weight *= (BF.newWeaponWeight != null ? BF.newWeaponWeight : 0.45);
        }
      }
      weights.set(c.id, weight);
    }
    const per = Math.max(1, CONFIG.progression.picksPerLevel || 1);
    const want = opts.reroll
      ? Math.max(1, this.levelup.picksRequired || per)
      : (p.pendingLevels > 0 ? Math.min(per, p.pendingLevels) : per);
    const offerN = Math.min(3, Math.max(candidates.length, 1));
    let choices = this._sampleOffer(candidates, weights, offerN);
    // 保底面板：保底进化卡优先占位（最多 3 张；不足由普通抽样补）
    if (pityCards.length) {
      const pc = pityCards.slice(0, 3);
      const merged = pc.slice();
      for (const c of choices) {
        if (merged.length >= 3) break;
        if (!merged.some((x) => x.id === c.id)) merged.push(c);
      }
      choices = merged;
    }
    // 三张牌至少两张在动词上不同：抽样时已降权同动词，这里做一次硬兜底
    choices = this._ensureVerbDiversity(choices, candidates, weights, p);
    // 唯一一条“走不通时给可达性保底”规则：
    // 若抽出的卡里没有任何可推进当前构筑的卡（已有升级 / 可用进化 / 低血修理），
    // 用一张已有升级卡替换权重最低的一张；不预置“还缺哪个进化部件”。
    if (relevant.size && !choices.some((c) => (c.evolve || relevant.has(c.id)) && this._choiceLegal(p, c))) {
      let bestCard = null;
      const ownedCards = candidates.filter((c) => !c.evolve && !isRepairCard(c)
        && (w[c.id] | 0) > 0 && this._choiceLegal(p, c));
      if (ownedCards.length) {
        bestCard = ownedCards.slice().sort((a, b) => (weights.get(b.id) || 1) - (weights.get(a.id) || 1))[0];
      }
      if (!bestCard) bestCard = evoChoices.find((c) => this._choiceLegal(p, c)) || null;
      if (!bestCard && hpRatio < 0.45) bestCard = poolById.get('repair') || null;
      if (bestCard && !choices.some((c) => c.id === bestCard.id) && choices.length) {
        let ri = -1, rw = Infinity;
        for (let i = 0; i < choices.length; i++) {
          if (choices[i].evolve) continue;
          const wt = weights.get(choices[i].id) || 1;
          if (wt < rw - 1e-9 || (Math.abs(wt - rw) < 1e-9 && i >= ri)) { rw = wt; ri = i; }
        }
        if (ri >= 0) choices[ri] = bestCard;
      }
    }
    // P21-03：第 3/7 次升级在同一三选一里替换一张普通卡为船体改造牌（保留二选一进化对）
    const hullCard = this._hullModCardFor(p, offerNo);
    if (hullCard && !choices.some((c) => c && c.hullmod)) {
      const passiveSet = new Set((CONFIG.buildFocus && CONFIG.buildFocus.passives) || []);
      const isEvoPart = (id) => id === 'broadside' || id === 'sail' || passiveSet.has(id);
      let ri = -1, rw = Infinity, ri2 = -1, rw2 = Infinity;
      for (let i = 0; i < choices.length; i++) {
        const c = choices[i];
        if (!c || c.evolve || c.hullmod) continue;
        const wt = weights.get(c.id) || 1;
        if (!isEvoPart(c.id)) {
          if (wt < rw - 1e-9 || (Math.abs(wt - rw) < 1e-9 && i >= ri)) { rw = wt; ri = i; }
        } else if (wt < rw2 - 1e-9 || (Math.abs(wt - rw2) < 1e-9 && i >= ri2)) { rw2 = wt; ri2 = i; }
      }
      if (ri < 0) ri = ri2;
      if (ri >= 0) choices[ri] = hullCard;
      else if (choices.length < 3) choices.push(hullCard);
    }
    // 确定性补位：合法选项不足本级选择次数时，按固定顺序补 船体修理/应急修补/应急补给
    const used = new Set(choices.map((c) => c.id));
    const fillerPool = () => this._fillerChoices().concat([{
      kind: 'repair4', id: 'repair4', title: '应急抢修', desc: cardRule('repair3', 1, W),
      rule: cardRule('repair3', 1, W), verb: '抢修', level: '消耗品', filler: true,
    }]).map(decorate);
    let guardFill = 0;
    while (choices.length < 3 && guardFill++ < 12) {
      const fill = fillerPool().find((f) => !used.has(f.id));
      if (!fill) break;
      choices.push(fill);
      used.add(fill.id);
    }
    // 只保留当前合法卡并去重（同 id / 同面），再补齐到 3 张（防御）
    const dedup = [];
    const seenId = new Set();
    const seenFace = new Set();
    for (const c of choices) {
      if (!c || !this._choiceLegal(p, c)) continue;
      const f = faceOf(c);
      if (seenId.has(c.id) || seenFace.has(f)) continue;
      seenId.add(c.id); seenFace.add(f); dedup.push(c);
    }
    let guardFix = 0;
    while (dedup.length < 3 && guardFix++ < 12) {
      const fill = fillerPool().find((f) => !seenId.has(f.id) && !seenFace.has(faceOf(f)));
      if (!fill) break;
      seenId.add(fill.id); seenFace.add(faceOf(fill)); dedup.push(fill);
    }
    const finalChoices = dedup;
    // 记录本次面板的动词/去重/保底状态，供日志与回放核对
    p._lastOfferFaces = new Set(finalChoices.map(faceOf));
    if (!opts.reroll) {
      this._lastOfferMeta = {
        verbs: finalChoices.map((c) => c.verb || (c.evolve ? '进化' : '强化')),
        distinctVerbs: new Set(finalChoices.map((c) => c.verb || (c.evolve ? '进化' : '强化'))).size,
        pity: pityCards.length > 0,
        faces: finalChoices.map(faceOf),
      };
      const verbs = new Set(finalChoices.map((c) => c.verb || (c.evolve ? '进化' : '强化')));
      this.telemetry.event('run_card_offer', {
        level: p.level,
        verbs: finalChoices.map((c) => c.verb || (c.evolve ? '进化' : '强化')),
        distinctVerbs: verbs.size,
        pity: pityCards.length > 0,
        ids: finalChoices.map((c) => c.id),
      });
    }
    // 打乱顺序（保持同一套抽样结果；不把任何卡固定置顶）
    for (let i = finalChoices.length - 1; i > 0; i--) {
      const j = Math.floor(lrand() * (i + 1));
      const tmp = finalChoices[i]; finalChoices[i] = finalChoices[j]; finalChoices[j] = tmp;
    }
    const ritual = this._markChoices(p, finalChoices);
    const opening = source === 'opening_supply';
    const pityPanel = !opts.reroll && !!p._evoPityLast && source === 'pity';
    // v1.1：第 1 次升级固定卡牌教学（成长第 1/2 次面板不出奇遇，只教“三选一、看动词、只拿 1 张”）
    const tutorialPanel = !opts.reroll && (growthSeq === 1 || growthSeq === 2);
    const levelGuide = !opts.reroll && !opening && !pityPanel && !tutorialPanel && firstNatural && this.onboarding
      ? this.onboarding.guide('levelup') : null;
    const hintText = opts.hint || (tutorialPanel ? (opening ? '开局补给 · 卡牌教学：三张牌动词不同，只拿 1 张' : '卡牌教学 · 三张牌动词不同，只拿 1 张') : (pityPanel ? '1:20 保底 · 自选一次形态质变' : (levelGuide ? levelGuide.text : null)));
    if (!opts.reroll) {
      // 面板即暂停：清掉按住中的摇杆/蓄力/键盘手柄状态，关闭面板后不残留移动或按键
      if (this.input) { this._cancelCharges(); this.input.reset(); }
      this.levelup.open(
        finalChoices,
        this.players.length > 1 ? p.id : null,
        this._rerollState,
        p.weapons,
        hintText,
        {
          picks: want, evolved: this._evolvedMap(p),
          kind: pityPanel ? 'pity' : (opening ? 'opening_supply' : 'level'),
          eyebrow: tutorialPanel ? 'C A R D   T U T O R I A L' : (opening ? '开 局 补 给' : (pityPanel ? 'P I T Y   E V O L U T I O N' : null)),
          title: tutorialPanel ? '卡牌教学 · 三选一' : (pityCards.length ? '1:20 保底 · 自选进化' : null),
        }
      );
      if (this._chainPanelGate) {
        this.levelup.gate = Math.max(this.levelup.gate || 0, 0.42);
      }
    } else {
      this.levelup.setChoices(finalChoices);
    }
    // 连升/双方同时升级会在同一帧串行开面板：只让第一次发声，避免 levelup 同音源叠响
    const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!this._choiceCueAt || nowMs - this._choiceCueAt > 80) {
      this._choiceCueAt = nowMs;
      this.sound.play('levelup');
      this.sound.play('cardFlip');
      if (ritual.oneAway || ritual.hasEvolve || ritual.hasNewWeapon) this.sound.play('item');
    }
    if (ritual.hasEvolve) {
      if (this._luck) this._luck.legendary += 1;
    } else if (ritual.hasNewWeapon) {
      if (this._luck) this._luck.rareCards += 1;
    }
  }

  // 重抽（§10 刷新技能）：免费次数用完则看广告；广告不可用绝不白送
  _rerollChoices() {
    const st = this._rerollState;
    if (!st || st.used) return;
    if (this.levelup && this.levelup.picksLeft < this.levelup.picksRequired) return;
    const p = this.players[this.levelup.playerId ?? 0] || this.players[0];
    if (st.free) {
      this._freeReroll = Math.max(0, this._freeReroll - 1);
      st.used = true;
      this._openChoices(p, { reroll: true });
      return;
    }
    if (!this.ads.available) {
      this.hud.onEvent({ type: 'banner', text: '广告未配置 · 无法重抽', color: '#ff9a82' });
      return;
    }
    this.ads.show().then((ok) => {
      if (!ok) return;
      st.used = true;
      this._openChoices(p, { reroll: true });
    });
  }

  _pickChoice(idx) {
    const lv = this.levelup;
    if (!lv || !lv.active) return false;
    const ch = lv.choices[idx];
    if (!ch) return false;
    const p = this.players[lv.playerId ?? 0] || this.players[0];
    if (!lv.canSelect(idx)) {
      if (lv.isPicked(idx)) {
        lv.notice = '这张已选过 · 换个方向';
        lv.noticeT = 1.6;
        lv._deny = { idx, t: 0.18 };
        this.sound.play('cardDeny');
      }
      return false;
    }
    if (!this._choiceLegal(p, ch)) {
      // 理论不会走到：第一张选完后已通过 _legalizePanel 替换/补位
      this._legalizePanel(p);
      return false;
    }
    const W = CONFIG.weapons;
    if (ch.encounter) {
      this._applyEncounter(p, ch);
    } else if (String(ch.id || '').indexOf('pityEvolve:') === 0) {
      const wKey = String(ch.id).slice('pityEvolve:'.length);
      this._evolve(p, wKey, ch.evoVariant || 'base');
    } else if (ch.evolve) {
      const evoEntry = EVO_BY_CARD[ch.id];
      if (evoEntry) this._evolve(p, evoEntry.weapon, evoEntry.branch ? 'branch' : 'base');
    } else if (ch.hullmod) {
      this._applyHullMod(p, ch.modId);
    } else if (ch.id === 'broadside') {
      p.weapons.broadside++;
      p.cannon.setLevel(p.weapons.broadside);
    } else if (ch.id === 'lightning') {
      p.weapons.lightning++;
      p.lightning.setLevel(p.weapons.lightning);
    } else if (ch.id === 'lantern') {
      p.weapons.lantern++;
      p.lantern.setLevel(p.weapons.lantern);
    } else if (ch.id === 'dolphin') {
      p.weapons.dolphin++;
      p.dolphin.setLevel(p.weapons.dolphin);
    } else if (ch.id === 'whirlpool') {
      p.weapons.whirlpool++;
      p.whirlpool.setLevel(p.weapons.whirlpool);
    } else if (ch.id === 'charge') {
      p.weapons.charge++;
      p.charge.setLevel(p.weapons.charge);
    } else if (ch.id === 'frost') {
      p.weapons.frost++;
      p.frost.setLevel(p.weapons.frost);
    } else if (ch.id === 'tentacle') {
      p.weapons.tentacle++;
      p.tentacle.setLevel(p.weapons.tentacle);
    } else if (ch.id === 'mine') {
      p.weapons.mine++;
      p.mine.setLevel(p.weapons.mine);
    } else if (ch.id === 'beacon') {
      p.weapons.beacon++;
      p.beacon.setLevel(p.weapons.beacon);
    } else if (ch.id === 'ballista') {
      p.weapons.ballista++;
      p.ballista.setLevel(p.weapons.ballista);
    } else if (ch.id === 'whalesong') {
      p.weapons.whalesong++;
      p.whalesong.setLevel(p.weapons.whalesong);
    } else if (ch.id === 'trawl') {
      p.weapons.trawl++;
      p.trawl.setLevel(p.weapons.trawl);
    } else if (ch.id === 'depthcharge') {
      p.weapons.depthcharge++;
      p.depthcharge.setLevel(p.weapons.depthcharge);
    } else if (ch.id === 'whaleoil') {
      p.weapons.whaleoil++;
      p.whaleoil.setLevel(p.weapons.whaleoil);
    } else if (ch.id === 'cleaver') {
      p.weapons.cleaver++;
      p.cleaver.setLevel(p.weapons.cleaver);
    } else if (ch.id === 'tether') {
      p.weapons.tether++;
      p.tether.setLevel(p.weapons.tether);
    } else if (ch.id === 'ricochet') {
      p.weapons.ricochet++;
      p.ricochet.setLevel(p.weapons.ricochet);
    } else if (ch.id === 'sail') {
      p.weapons.sail++;
      p.ship.sailBonus = W.sail.speedBonus[p.weapons.sail - 1];
    } else if (ch.id === 'compass' || ch.id === 'ram' || ch.id === 'net'
      || ch.id === 'school' || ch.id === 'tide' || ch.id === 'keel' || ch.id === 'loader'
      || ch.id === 'ember' || ch.id === 'undertow' || ch.id === 'barnacle') {
      p.weapons[ch.id]++;
      this._syncWeaponMods(p);
    } else if (ch.filler || String(ch.id).indexOf('repair') === 0) {
      const k = ch.id === 'repair' ? 0.3 : ch.id === 'repair2' ? 0.2 : 0.1;
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * k);
      p._repairPicks = (p._repairPicks || 0) + 1;
    }
    this._syncWeaponMods(p);
    // P18-C1：选卡变强也给一眼可见的船周形体回执（武器按本系材质，被动走通用水环）
    if (!ch.evolve && p.ship && this.vfx && this.vfx.levelUp) {
      if (WEAPON_SRC[ch.id]) this.vfx.levelUp(p.ship.x, p.ship.y, ch.id);
      else if (ch.id !== 'repair') this.vfx.levelUp(p.ship.x, p.ship.y, null, '#b8e8dc');
      if (this.camera) {
        this.camera.punch(0.004);
        this.camera.addShake(1.2);
      }
    }
    lv.markPicked(idx);
    // P21-01：面板一旦被选择，就把本面板三张牌的面（含未选的两张）记为本局已出现，
    // 后续不再出现完全重复的牌（补给/修理除外，池子不足时自动放回）。
    if (p && lv.choices) {
      if (!p._seenFaces) p._seenFaces = new Set();
      for (const c of lv.choices) {
        if (!c) continue;
        // P21-01/P21-02 集成：进化卡/分支二选一不写入已见面，未选中的分支保留后续再出现机会
        if (c.evolve) continue;
        if (c.filler || String(c.id || '').indexOf('repair') === 0) continue;
        p._seenFaces.add(card3Signature(c));
      }
    }
    // 盖章短音效（选中反馈）；进化卡仍有专属 evolve 演出音
    this.sound.play('cardStamp');
    // 选卡确认：进化卡由 evolve 事件统一发声，普通卡给一声轻确认，船体改造用专属机械声
    if (!ch.evolve) this.sound.play(ch.hullmod ? 'hullmod' : 'item');
    const pickedSource = this._choiceSource;
    if (this.levelup.kind === 'pity') {
      // 1:20 保底面板是一次额外选择，不消耗自然升级待选
    } else {
      p.pendingLevels = Math.max(0, p.pendingLevels - 1);
    }
    if (pickedSource === 'opening_supply') {
      p._openingSupplyPicks = Math.max(0, (p._openingSupplyPicks || 0) - 1);
    } else {
      p._naturalChoicePicks = Math.max(0, (p._naturalChoicePicks || 0) - 1);
    }
    this._pendingLevels = this.players[0].pendingLevels;
    if (lv.picksLeft > 0) {
      // 同一面板继续第二张：不重开面板、不重置暂停；槽位等状态变化时确定性补位
      this._legalizePanel(p);
      return true;
    }
    lv.close();
    // 本级两张选完才关闭；若还有连升/另一名玩家的待选级，再开下一个面板
    const next = p.pendingLevels > 0 && !p.wreck
      ? p
      : this.players.find((q) => q.pendingLevels > 0 && !q.wreck);
    if (next) {
      // P21-01：连升/双人连开面板时，下一面板至少停留 0.42s 才可点击，
      // 避免“0.4 秒内闪过的双面板”（面板可见时长≥0.42s 且必须有玩家点击才收口）。
      this._chainPanelGate = true;
      this._openChoices(next);
      this._chainPanelGate = false;
    }
    // 面板已关且没有下一张面板时才播进化演出（保证演出不被面板遮挡、计时不被暂停冻结）
    if (!(this.levelup && this.levelup.active)) this._flushEvoFx();
    return true;
  }

  // 统计一名玩家已完成的进化形态数（结算与 HUD 的 ★ 用；P21-02 由 EVOLUTIONS 派生）
  _evolvedCount(p) {
    return EVO_STATES.reduce((n, k) => n + (p[k] && p[k].evolved ? 1 : 0), 0);
  }

  // 进化形态名称（结算页把 ★ 展开成玩家看得懂的名字；分支按 variant 取单源名称）
  _evolveNames(p) {
    return EVO_STATES.filter((k) => p[k] && p[k].evolved).map((k) => {
      const wKey = k === 'cannon' ? 'broadside' : k;
      const list = EVO_BY_WEAPON[wKey] || [];
      const wantBranch = p[k].variant === 'branch';
      const e = list.find((x) => !!x.branch === wantBranch) || list[0];
      return e ? e.name : k;
    });
  }

  // 进化路径表（与 _evolutionGap / 进化卡共用；P21-02 由 EVOLUTIONS 单源生成）
  _evoPathList() {
    const evo = CONFIG.evolution;
    const seen = new Set();
    const out = [];
    for (const e of EVOLUTIONS) {
      if (seen.has(e.weapon)) continue;
      seen.add(e.weapon);
      const inst = e.weapon === 'broadside' ? 'cannon' : e.weapon;
      const wLv = e.weapon === 'broadside' ? (evo.broadsideLv || 3) : (evo.weaponLv || 2);
      const wName = (CONFIG.weapons[e.weapon] || {}).name || e.weapon;
      const pName = (CONFIG.weapons[e.passive] || {}).name || e.passive;
      out.push([inst, e.weapon, e.passive, wLv, wName, pName, e.name]);
    }
    return out;
  }

  // 卡面稀有度与"进化临门"标记：只影响展示/仪式，不改概率与数值
  _markChoices(p, choices) {
    const w = p.weapons || {};
    const passiveSet = new Set(CONFIG.buildFocus.passives);
    const evo = CONFIG.evolution;
    let oneAway = false, hasEvolve = false, hasNewWeapon = false;
    const paths = this._evoPathList();
    for (const c of choices) {
      c.oneAway = false;
      if (c.evolve) {
        c.rarity = 'evolve';
        hasEvolve = true;
        continue;
      }
      if (c.hullmod) {
        c.rarity = 'hullmod';
        c.oneAway = false;
        continue;
      }
      if (c.filler || String(c.id).indexOf('repair') === 0) {
        c.rarity = 'numeric';
        continue;
      }
      const isPassive = passiveSet.has(c.id);
      const owned = (w[c.id] | 0) > 0;
      if (!owned && !isPassive) { c.rarity = 'newWeapon'; hasNewWeapon = true; }
      else if (isPassive) c.rarity = 'synergy';
      else c.rarity = 'numeric';
      // 差一张进化：这张卡补上武器最后一级，或补上最后一级被动
      for (const [inst, wKey, pKey, wLv] of paths) {
        if (p[inst] && p[inst].evolved) continue;
        const needP = wKey === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
        const wNow = w[wKey] | 0, pNow = w[pKey] | 0;
        if (c.id === wKey && wNow === wLv - 1 && pNow >= needP) { c.oneAway = true; oneAway = true; }
        if (c.id === pKey && pNow === needP - 1 && wNow >= wLv) { c.oneAway = true; oneAway = true; }
      }
      if (c.oneAway) c.rarity = 'synergy';
    }
    return { oneAway, hasEvolve, hasNewWeapon };
  }

  // 失败复盘：找离进化最近的一条路径，并用本局升级节奏估算“还差几秒”
  _evolutionGap(p) {
    if (!p) return null;
    const evo = CONFIG.evolution;
    const paths = this._evoPathList();
    const wv = p.weapons || {};
    let best = null;
    for (const [inst, wKey, pKey, wLv, wName, pName, evoName] of paths) {
      if (p[inst] && p[inst].evolved) continue;
      const needW = Math.max(0, wLv - (wv[wKey] | 0));
      const needP = Math.max(0, evo.passiveLv - (wv[pKey] | 0));
      const steps = needW + needP;
      if (!best || steps < best.steps) {
        best = { name: evoName, weapon: wName, passive: pName, needW, needP, steps, ready: steps === 0 };
      }
    }
    if (!best) return null;
    const marks = this._levelMarks || [];
    let avg = 14;
    if (marks.length >= 2) avg = (marks[marks.length - 1].t - marks[0].t) / (marks.length - 1);
    else if (p.level > 1 && this.director) avg = this.director.time / Math.max(1, p.level - 1);
    avg = Math.max(6, Math.min(30, avg));
    best.seconds = best.ready ? 0 : Math.max(1, Math.round(best.steps * avg));
    return best;
  }

  // 下一局建议：优先补最近的一条进化路径，其次给一条低血保命提醒，最后回落到死因建议
  _nextRunTip(causeKey, nm) {
    if (nm && nm.evoGap) {
      const g = nm.evoGap;
      if (g.ready) return `下局：升级先拿金色卡，${g.name}进化已就绪`;
      if (g.steps <= 2) {
        const need = [];
        if (g.needW > 0) need.push(`${g.weapon}升 ${g.needW} 级`);
        if (g.needP > 0) need.push(`补${g.passive}`);
        return `下局：${need.join(' + ')}，就能进化${g.name}`;
      }
    }
    if (nm && nm.hpGap != null && nm.hpGap <= 40) {
      return '下局：血低于 50% 先吃修理包，别为最后一下贪输出';
    }
    const tips = {
      puffer: '下局：看到河豚停住发亮就横切，别贴脸补刀',
      angler: '下局：被诱灯锁定时往外圈切，留大招断拖拽',
      summon: '下局：召唤物围上来先打本体，别原地站桩',
      fish: '下局：保持移动，蓄满冲撞开路，少停船对拼',
      shark: '下局：鲨鱼出水纹先外切，别在正面加速',
      eel: '下局：电鳗蓄电就横切，被电麻先拉开再还手',
      poison: '下局：被毒刺鱼挂毒先拉开，别继续贴脸硬换',
      rammer: '下局：裂礁鱼低头蓄力就横切，或引它撞礁换僵直再打',
      siphon: '下局：潮喷贝落点圈亮起就绕开，趁它蓄力先拆掉',
      herald: '下局：鸣潮鱼连线一亮先拆支援，或留鲸歌/静滞打断它',
      coral: '下局：别贴着珊瑚开火，孢子云起来立刻驶离',
      ice: '下局：冰面裂纹后先退开，别贴着冰盖补第二下',
      fire: '下局：着火渔屋别贴着绕，火舌会一直舔船',
      salvage: '下局：残血别在同一残骸贪深捞，怨气会补刀',
      stormEye: '下局：风暴眼掉血很快，血线不够就退出圈',
      tentacle: '下局：触手暗影一出现就横移，别贴着巨兽绕',
      cannon: '下局：借礁石卡视线，等对方装填再压上',
      storm: '下局：盯小地图雾墙，留 10 秒提前回安全区',
      surge: '下局：2:04 涌流前留血线/大招无敌/腾空，结算后先拉开补血',
      corrosion: '下局：55 秒后腐蚀持续压血线，2:00 自修/补给别提前用掉',
      boss: '下局：巨兽抬身就向外圈冲刺，别贪最后几炮',
    };
    return tips[causeKey] || '下局：先保船体再谈输出，补给能拾就拾';
  }

  _evolve(player = this.players[0], kind = 'broadside', variant = 'base') {
    const evo = CONFIG.evolution;
    const instKey = kind === 'broadside' ? 'cannon' : kind;
    const inst = player[instKey];
    if (!inst) return;
    // 同组进化互斥：已进化过就拒绝覆盖（主形态 / 分支二选一）
    if (inst.evolved) return;
    // 第一次进化时刻：失败结算的“差几秒进化”用它区分“还没进化过”与“已进化过”
    if (this._firstEvoAt == null) this._firstEvoAt = this.director ? this.director.time : 0;
    // P21-02：形态名/门槛/分支全部来自 codexdata.EVOLUTIONS 单源
    const list = EVO_BY_WEAPON[kind] || [];
    const wantBranch = variant === 'branch';
    const entry = list.find((e) => !!e.branch === wantBranch) || list[0] || null;
    const isBranch = !!(entry && entry.branch);
    const evoName = entry ? entry.name : '形态质变';
    this.telemetry.event('run_evolve', { kind, variant: isBranch ? 'branch' : 'base', level: player.level });
    // 玩法状态立即生效（选卡后同一面板的第二张卡/后续面板要读到最新形态）
    inst.evolved = true;
    inst.variant = isBranch ? 'branch' : 'base';
    if (typeof inst.evolve === 'function') inst.evolve(inst.variant);
    // P19-04：演出先排队，等升级面板关闭后再播，避免被面板压住或计时冻结；
    // 确认关闭面板后同一帧触发，总节奏（面板淡出 0.12s + 演出 ≤1.35s）≤1.8s。
    (this._pendingEvoFx || (this._pendingEvoFx = [])).push({
      player, kind, variant: isBranch ? 'branch' : 'base', evoName,
    });
    this._evoQueuedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!(this.levelup && this.levelup.active)) this._flushEvoFx();
  }

  // 减少动效：沿用设置里的「降低特效/降低震动」（或显式 reduceMotion）
  _evoMotionReduced() {
    const s = this.settings;
    if (!s) return false;
    if (typeof s.reduceMotion === 'boolean') return s.reduceMotion;
    return !!(s.reduceFx || s.reduceShake);
  }

  // 播放排队的进化演出（形态质变瞬间）：正常档慢动作+震屏+水墙；减少动效只留短横幅与持久形变
  _flushEvoFx() {
    const q = this._pendingEvoFx;
    if (!q || !q.length) return;
    this._pendingEvoFx = [];
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const reduced = this._evoMotionReduced();
    const efx = FEEL.evolveFx || {};
    const evo = CONFIG.evolution || {};
    const primary = q[q.length - 1];
    const p = primary.player;
    if (!reduced && this.settings.vibrate) this.platform.vibrate('heavy');
    for (const it of q) {
      this.events.push({
        type: 'evolve', x: it.player.ship.x, y: it.player.ship.y, playerId: it.player.id,
        kind: it.kind, evoVariant: it.variant, evoName: it.evoName,
      });
    }
    if (reduced) {
      // 减少动效：不慢动作、不震屏、不推镜头、不撒水墙/粒子；只留短横幅与持久形变
      this.slowmo = 0;
    } else {
      this.slowmo = Math.max(evo.slowmo || 0, efx.slowmo || 0);
      if (this.camera) {
        if (this.camera.addShake) this.camera.addShake(efx.shake || 12);
        if (this.camera.punch) this.camera.punch(efx.punch || 0.05);
        if (this.camera.addKick) {
          this.camera.addKick(Math.cos(p.ship.angle || 0), Math.sin(p.ship.angle || 0), 2.6);
        }
      }
      for (const it of q) {
        if (!this.vfx) continue;
        const sx = it.player.ship.x, sy = it.player.ship.y;
        // P21-08 去冗余全屏圆环：进化只保留一圈贴水浪冠 + 本系形体爆发
        if (this.vfx.shock) this.vfx.shock(sx, sy, 220, null, 0.8);
        if (this.vfx.evolveBurst) {
          this.vfx.evolveBurst(sx, sy, it.variant === 'branch' ? '#ffe0b0' : '#e8f6f4');
        }
        // P18-C1：按武器档再叠一圈本系形体爆发（15 条进化各自可辨）
        if (this.vfx.evolveSignature) this.vfx.evolveSignature(it.kind, sx, sy, it.variant);
      }
    }
    this._evoPerf = {
      queuedAt: this._evoQueuedAt || now,
      playedAt: now,
      delayMs: Math.max(0, now - (this._evoQueuedAt || now)),
      reduced,
      kinds: q.map((x) => x.kind),
      dur: reduced ? (efx.durReduced || 0.42) : ((this._fxTier === 0 || (this.hud && this.hud.effectsLevel === 'low')) ? (efx.durLowFx || 1.1) : (efx.dur || 1.35)),
    };
  }

  // P21-03：选中船体改造牌 → 立即挂到玩家船上（船体构件可见 + 战斗机制生效）
  _applyHullMod(p, modId) {
    if (!p || !HULL_MODS[modId]) return false;
    applyHullMod(p, modId);
    if (p.ship) p.ship.stageFlash = Math.max(p.ship.stageFlash || 0, 0.7);
    this.events.push({
      type: 'hullmod', modId, x: p.ship ? p.ship.x : 0, y: p.ship ? p.ship.y : 0,
      playerId: p.id, name: HULL_MODS[modId].name,
    });
    if (this.telemetry && this.telemetry.event) {
      this.telemetry.event('run_hullmod', { id: modId, level: p.level });
    }
    return true;
  }

  // 新流派被动加成（群游/潮汐/龙骨）：升级时同步到对应武器实例
  _syncWeaponMods(p) {
    const W = CONFIG.weapons;
    const w = p.weapons;
    if (p.dolphin) p.dolphin.dmgMul = 1 + W.school.per * (w.school || 0);
    if (p.tentacle) p.tentacle.dmgMul = 1 + W.school.per * (w.school || 0);
    if (p.whirlpool) p.whirlpool.radiusMul = 1 + W.tide.per * (w.tide || 0);
    if (p.frost) p.frost.dmgMul = 1 + W.tide.per * (w.tide || 0);
    if (p.charge) p.charge.dmgMul = 1 + W.keel.per * (w.keel || 0);
    if (p.cannon) {
      // 舷炮装填（重做）：击杀回填下一轮装填，不再走纯数值射速
      p.cannon.intervalMul = 1;
      p.cannon.loaderRefill = w.loader > 0 ? (W.loader.refill[w.loader - 1] || 0) : 0;
    }
    // 状态协同：被动不新增数值卡，只把已有被动接到状态链上（新数值见 statusConfig.js）
    if (p.ship) {
      p.ship.statusMods = {
        chainMul: 1 + 0.15 * (w.compass || 0),   // 罗盘：雷击/连锁范围
        chainExtra: (w.compass || 0) >= 3 ? 1 : 0,
        wetMul: 1 + 0.17 * (w.tide || 0),        // 潮汐：湿身更久
        burnMul: 1 + 0.12 * (w.net || 0),        // 渔网：灯油/燃烧更旺
        oilMul: 1 + 0.12 * (w.net || 0),         // 渔网：油污更久
        shatterMul: 1 + 0.20 * (w.keel || 0),    // 龙骨：碎冰更狠
        ramWet: (w.ram || 0) > 0,                // 撞角：冲撞附带湿身
      };
    }
    // 群游本能：召唤物命中附带湿身（只给"导体"，不直接加伤害）
    if (p.dolphin) p.dolphin.wetOnHit = (w.school || 0) > 0;
    if (p.tentacle) p.tentacle.wetOnHit = (w.school || 0) > 0;
  }

  // 道具槽：画在各自血条下方，点击即用（§8：上限 2，用掉还是留着的取舍）
  itemSlots(w) {
    if (this.players.length > 1) {
      return [
        { x: 16, y: 92, w: 72, h: 28, playerId: 0 },
        { x: w - 88, y: 92, w: 72, h: 28, playerId: 1 },
      ];
    }
    // 单人：竖屏槽位保留名称行，横屏压成单行；与 hud._leftLayout 的 itemY/itemH 同源
    const portrait = w < 520;
    return [{ x: 16, y: portrait ? 136 : 140, w: 76, h: portrait ? 38 : 32, playerId: 0, detail: portrait }];
  }

  _tapItem(x, y, w = this.viewW) {
    for (const s of this.itemSlots(w)) {
      // 手机热区：视觉槽高 24，命中区补到 44（上下各 10px），点图标不再"要点得准"
      const padY = Math.max(0, (44 - s.h) / 2);
      if (x >= s.x && x <= s.x + s.w && y >= s.y - padY && y <= s.y + s.h + padY) {
        const p = this.players[s.playerId];
        // 槽位两格：点右格就用第二件。槽满时两件可组合，顺序决定能否成组合；
        // 之前点哪一格都固定消耗第一件，点右图标会用错道具（如该先救生筏却先用了修理）。
        const idx = p && p.items.length > 1 && x >= s.x + s.w / 2 ? 1 : 0;
        this._useItem(p, idx);
        return true;
      }
    }
    return false;
  }

  _useItem(p, idx = 0) {
    if (!p) return;
    // 沉船后道具槽已不可用：点击给红边回执，而不是静默吞掉
    if (p.wreck || p.ship.hp <= 0) { p._itemDeny = 0.25; return; }
    if (!p.items.length) return;
    // 冷却中点击：给一次短促红边回执，明确"输入被吃了"而不是没反应
    if (p.itemCd > 0) { p._itemDeny = 0.25; return; }
    if (idx < 0 || idx >= p.items.length) idx = 0;
    const kind = p.items.splice(idx, 1)[0];
    p.itemCd = 0.4;
    const ic = CONFIG.items;
    // 组合窗口：记录上一件道具，连续使用两件时判定组合（§8 扩展）
    const last = p._lastItem;
    p._lastItem = { kind, t: ic.comboWindow };
    const comboWith = last && last.t > 0 ? last.kind : null;
    if (kind === 'repair') {
      // 修理包 + 救生筏 → 急救：把救生筏剩余回复量一次性兑现（用爆发换掉持续回复）
      const raftK = p.buffs.raft > 0 ? Math.min(1, p.buffs.raft / ic.raft.time) : 0;
      const firstAid = raftK >= ic.combo.firstAid.minRaft;
      const healK = ic.repair + (firstAid ? ic.raft.heal * raftK : 0);
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * healK);
      if (firstAid) p.buffs.raft = 0;
      // 修理包同时解毒/解电麻：毒刺鱼与电鳗的专属反制道具
      p.ship.poison = 0;
      p.ship.poisonDps = 0;
      p.ship.shock = 0;
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: firstAid ? `组合 · 急救 ${Math.round(healK * 100)}%` : `修理 +${Math.round(ic.repair * 100)}% · 解毒/解电`,
        playerId: p.id,
      });
    } else if (kind === 'sail') {
      p.buffs.sail = ic.sailTime;
      const wv = this._comboVortexNear(p.ship);
      if (wv) wv.combo = 'wind';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: wv ? `组合 · 疾风漩涡 · 极速 +${Math.round(ic.sailSpeed * 100)}%` : `极速 +${Math.round(ic.sailSpeed * 100)}%`, playerId: p.id,
      });
    } else if (kind === 'powder') {
      p.buffs.powder = ic.powderTime;
      // 火药后接漩涡（或漩涡已落地）→ 烈焰漩涡；火药点着焦油区（或使用焦油时已点燃）→ 火海
      const v = this._comboVortexNear(p.ship);
      const tz = this._comboTarNear(p.ship);
      if (tz) {
        tz.burning = true;
        tz.burnT = Math.max(tz.burnT || 0, ic.tar.burnTime);
      }
      const combo = !!v || comboWith === 'vortex';
      if (v) v.combo = 'fire';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: tz ? '组合 · 火海' : combo ? '组合 · 烈焰漩涡' : `炮伤 +${Math.round(ic.powderDamage * 100)}%`, playerId: p.id,
      });
    } else if (kind === 'vortex') {
      const a = p.ship.angle + Math.PI;
      const decoy = this.activeDecoy;
      const bellCombo = comboWith === 'bell' || !!(decoy && decoy.t > 0);
      const combo = comboWith === 'powder' ? 'fire'
        : comboWith === 'stasis' ? 'ice'
          : comboWith === 'sail' ? 'wind'
            : comboWith === 'horn' ? 'tide'
              : bellCombo ? 'wind'
                // 强化类道具的持续窗口内投放漩涡也算组合（火药/顺风 buff 期间）
                : p.buffs.powder > 0 ? 'fire'
                  : p.buffs.sail > 0 ? 'wind' : null;
      const rK = combo === 'wind' ? ic.combo.windVortex.radius
        : combo === 'tide' ? ic.combo.tideVortex.radius : 1;
      const vx = bellCombo && decoy ? decoy.x : p.ship.x + Math.cos(a) * 70;
      const vy = bellCombo && decoy ? decoy.y : p.ship.y + Math.sin(a) * 70;
      this.tempVortices.push({
        x: vx, y: vy,
        r: ic.vortexRadius * rK, t: ic.vortexTime, grow: 1,
        combo, ownerId: p.id, age: 0, tick: 0,
      });
      const label = bellCombo ? '聚渔漩涡' : { fire: '烈焰漩涡', ice: '冰封漩涡', wind: '疾风漩涡', tide: '惊涛漩涡' }[combo];
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: label ? `组合 · ${label}` : '投放 漩涡瓶',
        playerId: p.id,
      });
    } else if (kind === 'horn') {
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        if (dx * dx + dy * dy <= ic.hornRadius * ic.hornRadius) {
          f.scared = ic.hornScare;
          n++;
        }
      }
      const tv = this._comboVortexNear(p.ship);
      if (tv) tv.combo = 'tide';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: tv ? `组合 · 惊涛漩涡 · 惊散${n}条鱼` : `号角 惊散${n}条鱼`, playerId: p.id,
      });
    } else if (kind === 'recon') {
      // 海鸟侦察（P19-10 合并声呐浮标）：资源/宝箱高亮 + 威胁透视，两者各用原时长
      p.buffs.recon = ic.reconTime;
      p.buffs.sonar = ic.sonar.time;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '海鸟侦察 · 资源与威胁高亮', playerId: p.id });
    } else if (kind === 'light') {
      // 雾中灯塔：照明圈 + 风暴免伤 + 暗角减弱
      p.buffs.light = ic.lightTime;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '雾中灯塔 · 风暴免伤', playerId: p.id });
    } else if (kind === 'cloak') {
      // 海藻斗篷：鱼群/鲨鱼不再索敌，船体半透明（立即生效，不等下一帧）
      p.buffs.cloak = ic.cloakTime;
      p.ship.cloaked = true;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '海藻斗篷 · 隐身', playerId: p.id });
    } else if (kind === 'raft') {
      // 生存：持续回复（比修理包慢，但总量更高，适合拉开距离后回血）
      p.buffs.raft = ic.raft.time;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '救生筏 · 持续回复', playerId: p.id });
    } else if (kind === 'stasis') {
      // 干扰：静滞网冻结范围内鱼群（对怪生效，单人版）
      const R = ic.stasis.radius;
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        if (dx * dx + dy * dy > R * R) continue;
        f.frozenT = Math.max(f.frozenT || 0, ic.stasis.time);
        f.slowT = Math.max(f.slowT || 0, ic.stasis.time + ic.stasis.slow);
        n++;
      }
      this.vfx.shock(p.ship.x, p.ship.y, R, null, 0.5);
      // 静滞网后接漩涡（或漩涡已落地）→ 冰封漩涡
      const iv = this._comboVortexNear(p.ship);
      if (iv) iv.combo = 'ice';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: iv ? `组合 · 冰封漩涡 · 冻结${n}条鱼` : `静滞网 · 冻结${n}条鱼`,
        playerId: p.id,
      });
    } else if (kind === 'ghost') {
      // 幽灵帆被动生效，见 _updateGhostRevives（不进道具槽）
      p.ghost = true;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '幽灵帆 · 沉船时自动触发', playerId: p.id });
    } else if (kind === 'tar') {
      // 焦油罐：前方铺减速区；火药窗口/火药在身会直接点成火海
      const T = ic.tar;
      const a = p.ship.angle;
      const m = this.mapGen.map;
      const zx = Math.max(40, Math.min(m.width - 40, p.ship.x + Math.cos(a) * T.throwDist));
      const zy = Math.max(40, Math.min(m.height - 40, p.ship.y + Math.sin(a) * T.throwDist));
      const burning = comboWith === 'powder' || p.buffs.powder > 0;
      this.itemZones.push({
        type: 'tar', x: zx, y: zy, r: T.radius, t: T.time, max: T.time,
        burning, burnT: burning ? T.burnTime : 0, tick: 0, ownerId: p.id, seed: Math.random() * 6.28,
      });
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: burning ? '组合 · 火海' : '焦油罐 · 减速区', playerId: p.id,
      });
    } else if (kind === 'bell') {
      // 声饵铃：抛出固定声饵，范围内鱼群改扑声饵；结束时震散并打湿
      const Bc = ic.bell;
      const a = p.ship.angle;
      const m = this.mapGen.map;
      this.activeDecoy = {
        x: Math.max(40, Math.min(m.width - 40, p.ship.x + Math.cos(a) * Bc.throwDist)),
        y: Math.max(40, Math.min(m.height - 40, p.ship.y + Math.sin(a) * Bc.throwDist)),
        t: Bc.time, max: Bc.time, radius: Bc.radius, pulseRadius: Bc.pulseRadius,
        ownerId: p.id, seed: Math.random() * 6.28,
      };
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '声饵铃 · 引开鱼群', playerId: p.id });
    } else if (kind === 'grapple') {
      // 拖钩索：把船头前锥内最近的鱼钩到船首并定身打湿（面向与站位决定收益）
      const G = ic.grapple;
      const a = p.ship.angle, ca = Math.cos(a), sa = Math.sin(a);
      const cosHalf = Math.cos(G.halfAngle);
      const cand = [];
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        const dd = Math.hypot(dx, dy);
        if (dd < 1 || dd > G.range) continue;
        if ((dx * ca + dy * sa) / dd < cosHalf) continue;
        cand.push({ f, d: dd });
      }
      cand.sort((u, v) => u.d - v.d);
      const take = cand.slice(0, G.max);
      const m = this.mapGen.map;
      for (let i = 0; i < take.length; i++) {
        const f = take[i].f;
        const off = (i - (take.length - 1) / 2) * G.spread;
        const bx = p.ship.x + ca * G.landDist - sa * off;
        const by = p.ship.y + sa * G.landDist + ca * off;
        f.x = Math.max(30, Math.min(m.width - 30, bx));
        f.y = Math.max(30, Math.min(m.height - 30, by));
        f.frozenT = Math.max(f.frozenT || 0, G.stun);
        f.wetT = Math.max(f.wetT || 0, G.wet);
        f.wetStacks = Math.max(f.wetStacks || 1, 1);
        f._statusPid = p.id;
      }
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x + ca * G.landDist, p.ship.y + sa * G.landDist, 42, '#ffe0a0', 0.3);
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: take.length ? `拖钩索 · 钩住${take.length}条` : '拖钩索 · 前方无鱼', playerId: p.id,
      });
    } else if (kind === 'moor') {
      // 定海锚：短时间不能移动，船周持续聚鱼+减速；结束震开打湿
      const Mo = ic.moor;
      p.buffs.moor = Mo.time;
      p._moorActive = true;
      p.ship.vx = 0;
      p.ship.vy = 0;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `定海锚 · 收网 ${Mo.time}s`, playerId: p.id });
    }
  }

  // 船附近的焦油区（用于火药点火组合）
  _comboTarNear(ship) {
    for (let i = (this.itemZones || []).length - 1; i >= 0; i--) {
      const z = this.itemZones[i];
      if (z.type !== 'tar') continue;
      const rr = z.r + 120;
      if ((z.x - ship.x) ** 2 + (z.y - ship.y) ** 2 <= rr * rr) return z;
    }
    return null;
  }

  // 暗流：冲刺/跳浪落点留下聚鱼减速涡（P18-B4 被动「暗流锚」）
  _spawnUndertow(p, x, y) {
    const lv = (p.weapons && p.weapons.undertow) | 0;
    if (lv <= 0) return;
    const U = CONFIG.weapons.undertow;
    const i = Math.max(0, Math.min(U.maxLevel - 1, lv - 1));
    this.undertows.push({
      x, y, r: U.radius[i], t: U.time[i], max: U.time[i],
      pull: U.pull[i], ownerId: p.id, age: 0,
    });
    if (this.undertows.length > 8) this.undertows.splice(0, this.undertows.length - 8);
  }

  // 组合可发现性：拾取到可组合道具时，提示它能搭配谁（每种道具每局只提示一次）
  _hintCombo(p, kind) {
    if (!kind) return;
    const map = CONFIG.items.comboHint || {};
    const partners = [];
    for (const key of Object.keys(map)) {
      const parts = key.split('+');
      if (parts[0] === kind) partners.push(parts[1]);
      else if (parts[1] === kind) partners.push(parts[0]);
    }
    if (!partners.length) return;
    if (!p._comboHinted) p._comboHinted = new Set();
    if (p._comboHinted.has(kind)) return;
    p._comboHinted.add(kind);
    const names = partners.map((x) => ITEM_NAME[x] || x).join('/');
    this.hud.onEvent({
      type: 'banner', long: true, color: C.brassHi,
      text: `组合提示 · ${ITEM_NAME[kind] || kind} 可搭配 ${names}`,
    });
  }

  // 跳浪落地（§6.2）：船落在鱼堆中央时范围伤害 + 震飞
  _updateJumpLandings(dt) {
    const j = CONFIG.sea.jump;
    for (const p of this.players) {
      const land = p.ship.landed;
      if (!land) continue;
      p.ship.landed = null;
      // 暗流锚：跳浪落点同样留下暗流（与冲刺落点共用一套聚鱼涡）
      this._spawnUndertow(p, land.x, land.y);
      this.events.push({ type: 'jumpSlam', x: land.x, y: land.y, playerId: p.id });
      this.vfx.splash(land.x, land.y, 1.45);
      this.vfx.shock(land.x, land.y, j.radius * 0.9, null, 0.55);
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - land.x, dy = f.y - land.y;
        const rr = j.radius + f.radius;
        if (dx * dx + dy * dy > rr * rr) continue;
        f.hp -= j.damage;
        f.hitFlash = 1;
        f.scared = Math.max(f.scared, 0.8);
        const d = Math.hypot(dx, dy) || 1;
        f.x += (dx / d) * j.knock;
        f.y += (dy / d) * j.knock;
        if (f.hp <= 0) {
          f.dead = true;
          this.events.push({
            type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, kind: f.kind,
            playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, damage: j.damage, src: 'charge',
          });
        } else {
          this.events.push({ type: 'hit', x: f.x, y: f.y, damage: j.damage, src: 'charge' });
        }
      }
      this.camera.addShake(j.shake);
    }
  }

  _updateRunTips() {
    if (!this.onboarding || !this.director) return;
    // 开局引入（0–2.8s）显示期间先不取提示，避免提示被标记已看却没真正展示
    if (this.hud && this.hud.intro) return;
    const R = CONFIG.run && CONFIG.run.rhythm;
    // P19-03：开场两条引导（操作/前 30 秒目标）提前落位并用 2.6s 短横幅，保证 8s 内淡出；
    // 只影响开场轮询节奏，不删提示、不改内容、不改摇杆/血条/动作键布局。
    const lead = R && R.openingTipLead ? R.openingTipLead : 0;
    const tip = this.onboarding.poll(this.director.time + lead);
    if (tip) {
      const opening = tip.key === 'control' || tip.key === 'target';
      this.events.push({
        type: 'banner', text: tip.text, color: tip.color,
        long: opening ? false : !!tip.long, tip: true, tipKey: tip.key,
      });
    }
  }

  // 船型规则横幅：让"这艘船在局内到底改了什么"开局可见，和船型页描述同一句。
  _updateShipRuleBanner() {
    const b = this._shipRuleBanner;
    if (!b || b.done || !this.director) return;
    if (this.director.time < (b.at || 0.8)) return;
    if (this.hud && this.hud.intro) return;
    b.done = true;
    if (this.hud && this.hud.onEvent) {
      this.hud.onEvent({ type: 'banner', text: `船型规则 · ${b.text}`, color: C.brassHi, long: true });
    }
  }

  // 操作轴：冲刺方向优先跟随当前摇杆，静止时沿船头；冷却中给一次回执
  _tryDash(p) {
    if (!p || !p.actions || p.wreck || p.ship.hp <= 0) return false;
    const ch = this.input ? this.input.channel(p.id) : null;
    const a = ch && ch.active && ch.mag > 0.08 ? Math.atan2(ch.dy, ch.dx) : p.ship.angle;
    const ok = p.actions.tryDash(this, p, a);
    if (ok) this._noteGuide('dash');
    return ok;
  }

  // 新手引导：非时间触发的提示走这里；取一次即写档，不重复。
  _noteGuide(key) {
    if (!this.onboarding || !this.hud || !this.hud.onEvent) return;
    const tip = this.onboarding.guide(key);
    if (tip) this.hud.onEvent({ type: 'banner', text: tip.text, color: tip.color, long: !!tip.long, tip: true, tipKey: key });
  }

  // 给 runEvents 等外部模块取文本（只返回一次；无引导时返回空串）
  _guideText(key) {
    if (!this.onboarding) return '';
    const tip = this.onboarding.guide(key);
    return tip ? tip.text : '';
  }

  // 操作轴热区：位置与绘制共用 controlLayout，保证点得到、画得准
  _updateActionZones() {
    if (!this.input) return;
    const players = this.players || [];
    if (!players.length) { this.input.setZones([]); return; }
    const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
    const sw = Math.max(160, this.viewW - (sa.left || 0) - (sa.right || 0));
    const sh = Math.max(160, this.viewH - (sa.top || 0) - (sa.bottom || 0));
    const count = players.length;
    const scheme = this.settings ? this.settings.controlScheme : 'streamlined';
    const zones = [];
    for (const p of players) {
      const b = controlLayout(sw, sh, p.id, count, scheme);
      zones.push({ kind: 'dash', playerId: p.id, x: b.dash.x + (sa.left || 0), y: b.dash.y + (sa.top || 0), r: b.dash.r });
      if (scheme === 'legacy' && b.charge) {
        zones.push({ kind: 'charge', playerId: p.id, x: b.charge.x + (sa.left || 0), y: b.charge.y + (sa.top || 0), r: b.charge.r });
      } else if (scheme !== 'legacy' && b.skill) {
        zones.push({ kind: 'skill', playerId: p.id, x: b.skill.x + (sa.left || 0), y: b.skill.y + (sa.top || 0), r: b.skill.r });
      }
    }
    this.input.setZones(zones);
  }

  // 尺寸/切后台会清空触摸：正在蓄力的手已经“断了”，必须取消，避免蓄力卡住
  _cancelCharges() {
    for (const p of this.players || []) {
      if (p && p.actions) p.actions.cancelCharge();
    }
  }

  // 主动大招「风暴之眼」（发售路线图 §0）：贴身清场 + 短暂无敌 + 顿帧，作为节奏里的保底爽点。
  // 冷却/按钮表现由 hud.js 负责，这里只做玩法结算；世界与联机同步时沿用 p.skill.cd 即可。
  _castSkill(p) {
    if (!p || !p.skill) return false;
    if (p.wreck || p.ship.hp <= 0) {
      // 沉船后大招不可用：红圈回执，避免“点了没反应”
      if (this.hud) this.hud.denySkill(p.id);
      return false;
    }
    if (this.levelup.active) return false;
    if (p.skill.cd > 0) {
      // 冷却中点击：给一次红圈回执，而不是静默吞掉这次输入
      if (this.hud) this.hud.denySkill(p.id);
      return false;
    }
    const u = ULTIMATE;
    p.skill.cd = p.skill.maxCd;
    p.skill.castT = 0.55;
    p.ship.invincible = Math.max(p.ship.invincible || 0, u.invincible);
    this.events.push({ type: 'ultimate', x: p.ship.x, y: p.ship.y, playerId: p.id });
    this.camera.addShake(u.shake);
    this.camera.punch(0.045);
    this.slowmo = Math.max(this.slowmo, u.slowmo);
    // 大招的"清场"画面语言：水面形变 + 泡沫墙 + 水柱，没有发光环
    this.vfx.ultBurst(p.ship.x, p.ship.y, u.radius);

    for (const f of this.fishSchool.fishes) {
      if (f.dead) continue;
      const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
      const rr = u.radius + f.radius;
      if (dx * dx + dy * dy > rr * rr) continue;
      f.hp -= u.damage;
      f.hitFlash = 1;
      f.scared = Math.max(f.scared, 1.4);
      const d = Math.hypot(dx, dy) || 1;
      f.x += (dx / d) * u.knock;
      f.y += (dy / d) * u.knock;
      if (f.hp <= 0) {
        f.dead = true;
        this.events.push({
          type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, kind: f.kind,
          playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, damage: u.damage, src: 'storm',
        });
      }
    }
    // BOSS 在圈内也吃一发（BOSS 血条由 hud 读取，死亡由 boss.update 统一结算）
    if (this.boss && this.boss.active) {
      const d = Math.hypot(this.boss.x - p.ship.x, this.boss.y - p.ship.y);
      if (d <= u.radius + 90) {
        this.boss.hp = Math.max(0, this.boss.hp - u.bossDamage);
        this.boss.pendingShake = Math.max(this.boss.pendingShake || 0, 8);
      }
    }
    this.sound.play('bossSweep');
    return true;
  }

  // 雾墙边界（§6.3）：四条边缘雾带 + 四角灯塔微光；雾带补给需靠近/照明才显形
  _renderFog(ctx, cam) {
    const f = CONFIG.fog, map = this.mapGen.map, t = this.sea.time;
    const L = -cam.x, R = map.width - cam.x, T = -cam.y, B = map.height - cam.y;
    const w = this.viewW, h = this.viewH;
    ctx.save();
    // 边缘雾：外侧暗、靠水面一侧透出薄雾（不是一块均匀灰墙）
    const band = (x0, y0, x1, y1) => {
      if (x1 <= x0 && y1 <= y0) return;
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(7,14,18,0.95)');
      g.addColorStop(0.34, 'rgba(28,46,52,0.58)');
      g.addColorStop(0.7, 'rgba(146,168,168,0.14)');
      g.addColorStop(1, 'rgba(146,168,168,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || w, Math.abs(y1 - y0) || h);
    };
    const li = L + f.width;
    if (li > 0) band(0, 0, li, 0);
    const ri = R - f.width;
    if (ri < w) band(w, 0, Math.max(0, ri), 0);
    const ti = T + f.width;
    if (ti > 0) band(0, 0, 0, ti);
    const bi = B - f.width;
    if (bi < h) band(0, h, 0, Math.max(0, bi));
    // 雾丝：只在雾带内飘（画到全屏会变成横穿海面的"白线"）
    ctx.save();
    ctx.beginPath();
    if (li > 0) ctx.rect(0, 0, li, h);
    if (ri < w) ctx.rect(Math.max(0, ri), 0, w - Math.max(0, ri), h);
    if (ti > 0) ctx.rect(0, 0, w, ti);
    if (bi < h) ctx.rect(0, Math.max(0, bi), w, h - Math.max(0, bi));
    ctx.clip();
    ctx.strokeStyle = 'rgba(198,220,220,0.16)';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 7; i++) {
      const yy = ((t * f.drift * (0.6 + i * 0.08) + i * 97) % (h + 120)) - 60;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 48) {
        const sy = yy + Math.sin(x * 0.012 + t * 0.8 + i) * 11;
        if (x === 0) ctx.moveTo(x, sy); else ctx.lineTo(x, sy);
      }
      ctx.stroke();
    }
    ctx.restore();
    // 四角灯塔微光：把"雾里有个方向"讲清楚
    for (const [cx, cy] of [[0, 0], [map.width, 0], [0, map.height], [map.width, map.height]]) {
      const x = cx - cam.x, y = cy - cam.y;
      if (x < -120 || x > w + 120 || y < -120 || y > h + 120) continue;
      const pulse = 0.5 + Math.sin(t * 2 + cx * 0.01) * 0.2;
      ctx.globalAlpha = 0.55 * pulse;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
        ctx.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.9 * pulse;
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // 精英鱼掉落（§8.3）：随机补给落海，玩家得冒险去捡
  _dropEliteLoot(x, y) {
    const kind = ITEM_POOL[Math.floor(lrand() * ITEM_POOL.length)];
    this.itemNodes.push({ x, y, kind, taken: false });
    this.hud.onEvent({ type: 'banner', text: `精英鱼掉落 · ${ITEM_NAME[kind] || '补给'}`, color: C.brassHi });
  }

  // ── 精英入场 / 击杀演出（纯表现层：不改伤害、掉落概率与命中判定） ──
  _eliteEntry(x, y, affix) {
    this._eliteFx.push({ kind: 'entry', x, y, t: 0, life: 1.0, seed: Math.random() * 10 });
    const p = this.players[0];
    if (p && Math.hypot(x - p.ship.x, y - p.ship.y) < 520) this.camera.addShake(3);
    // 词缀首次出现：给一次"怎么看/怎么打"的提示，避免玩家把词缀机制当成 bug
    if (affix && this.hud && !this._affixHinted.has(affix)) {
      const info = (CONFIG.fish.affixes || {})[affix];
      const tip = (info && info.tip) || {
        swift: '高速追击，吃减速与灯塔',
        shell: '免疫击退，用船首弩/猎首重弩穿甲',
        splitter: '死亡分裂，优先范围清场',
      }[affix];
      if (tip && info) {
        this._affixHinted.add(affix);
        this.hud.onEvent({
          type: 'banner', long: true, color: info.ring || C.brassHi,
          text: `${info.name}精英 · ${tip}`,
        });
      }
    }
  }

  _eliteKill(e) {
    this.camera.addShake(9);
    this._eliteFx.push({ kind: 'kill', x: e.x, y: e.y, t: 0, life: 1.15, seed: Math.random() * 10 });
    const p = this.players[e.playerId ?? 0] || this.players[0];
    if (p && this.hud && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 760) {
      this.hud.onEvent({ type: 'banner', text: '精英击破 · 战利品落海', color: '#ffe0a0' });
    }
  }

  _updateEliteFx(dt) {
    if (!this._eliteFx || !this._eliteFx.length) return;
    if (this._eliteFxFreeze) return;
    for (const f of this._eliteFx) f.t += dt;
    this._eliteFx = this._eliteFx.filter((f) => f.t < f.life);
  }

  _renderEliteFx(ctx, cam, layer) {
    if (!this._eliteFx) return;
    for (const f of this._eliteFx) {
      const isEntry = f.kind === 'entry';
      if (layer === 'entry' ? !isEntry : isEntry) continue;
      const p = Math.min(1, f.t / f.life);
      const x = f.x - cam.x, y = f.y - cam.y;
      const fade = 1 - p;
      ctx.save();
      if (f.kind === 'entry') {
        // 精英从水下顶上来：两圈贴水面泡沫 + 向上翻的水珠 + 气泡，不用光柱/光点
        for (let i = 0; i < 2; i++) {
          const q = (p + i * 0.22) % 1;
          ctx.globalAlpha = (1 - q) * 0.5;
          ctx.strokeStyle = i ? ART.verdigLight : ART.paper;
          ctx.lineWidth = 2.4 * (1 - q) + 0.7;
          ctx.beginPath();
          ctx.ellipse(x, y, 10 + q * 62, (10 + q * 62) * 0.46, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // 翻起的水珠：沿椭圆边缘向上抛
        ctx.fillStyle = ART.paper;
        for (let i = 0; i < 8; i++) {
          const a = f.seed + i * 0.785;
          const dr = 12 + p * 40;
          const lift = Math.sin(p * Math.PI) * (10 + (i % 3) * 4);
          ctx.globalAlpha = fade * 0.7;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * dr, y + Math.sin(a) * dr * 0.46 - lift,
            1.2 + (i % 3) * 0.5, 2.0 + (i % 2), 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 上升气泡：从水面里翻出来
        ctx.strokeStyle = ART.verdigLight;
        ctx.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
          const q = (p * 1.4 + i * 0.25) % 1;
          ctx.globalAlpha = (1 - q) * 0.45;
          ctx.beginPath();
          ctx.arc(x + Math.cos(f.seed + i * 1.7) * (10 + q * 26), y - q * 30, 1.4 + q * 1.6, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (f.kind === 'splash') {
        // 普通鱼死亡：短促水花 + 几滴溅射，补上"鱼被打没了"的落点
        const rr = 4 + p * 16;
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = ART.paper;
        ctx.lineWidth = 1.4 * fade + 0.4;
        ctx.beginPath();
        ctx.ellipse(x, y, rr, rr * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = ART.verdigLight;
        for (let i = 0; i < 7; i++) {
          const a = f.seed + i * 0.9;
          const dr = 5 + p * 20;
          const dx = Math.cos(a) * dr;
          const dy = Math.sin(a) * dr * 0.6 - Math.sin(p * Math.PI) * (8 + i * 1.6);
          ctx.globalAlpha = fade * (0.55 + (i % 2) * 0.25);
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, 1.2 + (i % 3) * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // 击杀：碎屑外翻 + 水珠，不再用金色冲击环
        ctx.fillStyle = ART.amber;
        for (let i = 0; i < 6; i++) {
          const a = f.seed + i * 1.05 + p * 0.35;
          const rr = 10 + p * (36 + (i % 3) * 8);
          ctx.globalAlpha = fade * 0.7;
          ctx.save();
          ctx.translate(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8);
          ctx.rotate(a + p * 2.4);
          ctx.fillRect(-2.2, -1.1, 4.4, 2.2);
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  _updateItems(dt) {
    const ic = CONFIG.items;
    // §8.3 按 config.items.waveEvery 刷新道具波（位置半随机，防背板固定路线）
    this._itemWaveT += dt;
    if (this._itemWaveN < ic.maxWaves && this._itemWaveT >= ic.waveEvery) {
      this._itemWaveT -= ic.waveEvery;
      this._itemWaveN++;
      this._spawnItemWave();
    }
    this._updateItemFields(dt);
    this._updateTempVortices(dt);
    this._updateChest(dt);
    this._updateEliteFx(dt);
    this._updatePickupFx(dt);
    this._updatePickupFly(dt);
    if (this._bagFullPulse) {
      this._bagFullPulse.t -= dt;
      if (this._bagFullPulse.t <= 0) this._bagFullPulse = null;
    }
    for (const p of this.players) {
      if (p.itemCd > 0) p.itemCd -= dt;
      if (p._itemDeny > 0) p._itemDeny -= dt;
      // 道具组合窗口倒计时（§8 扩展）
      if (p._lastItem) {
        p._lastItem.t -= dt;
        if (p._lastItem.t <= 0) p._lastItem = null;
      }
      for (const id of ['sail', 'powder', 'recon', 'light', 'cloak', 'raft', 'sonar']) {
        if (p.buffs[id] > 0) p.buffs[id] = Math.max(0, p.buffs[id] - dt);
      }
      // 定海锚：持续聚鱼+减速，结束时震开打湿（期间主循环锁输入）
      if (p.buffs.moor > 0) {
        const Mo = ic.moor;
        p.buffs.moor = Math.max(0, p.buffs.moor - dt);
        if (!p.wreck) {
          const fs = this.fishSchool;
          if (p.buffs.moor > 0 && fs) {
            for (const f of fs.fishes) {
              if (f.dead) continue;
              const dx = p.ship.x - f.x, dy = p.ship.y - f.y;
              const dd = Math.hypot(dx, dy) || 1;
              if (dd > Mo.radius + f.radius) continue;
              const k = (1 - Math.min(1, dd / (Mo.radius + f.radius))) * Mo.pull * dt;
              f.x += (dx / dd) * k;
              f.y += (dy / dd) * k;
              f.slowT = Math.max(f.slowT || 0, 0.25);
            }
          } else if (p.buffs.moor <= 0) {
            // 收网释放：把仍贴着船周的鱼震开并打湿
            let n = 0;
            if (fs) {
              for (const f of fs.fishes) {
                if (f.dead) continue;
                const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
                const dd = Math.hypot(dx, dy) || 1;
                if (dd > Mo.radius + f.radius) continue;
                f.x += (dx / dd) * Mo.repel * 0.35;
                f.y += (dy / dd) * Mo.repel * 0.35;
                f.wetT = Math.max(f.wetT || 0, Mo.wet);
                f.wetStacks = Math.max(f.wetStacks || 1, 1);
                f._statusPid = p.id;
                n++;
              }
            }
            p._moorActive = false;
            if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, Mo.radius, '#bfeef5', 0.45);
            this.events.push({
              type: 'item', x: p.ship.x, y: p.ship.y,
              text: n ? `定海锚 · 震开${n}条鱼` : '定海锚 · 收锚',
              playerId: p.id,
            });
          }
        }
      }
      // 救生筏：持续回复（受上限约束）
      if (p.buffs.raft > 0 && !p.wreck) {
        p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * ic.raft.heal * dt / ic.raft.time);
      }
      // 海藻斗篷：鱼群/鲨鱼索敌时跳过隐身船
      p.ship.cloaked = p.buffs.cloak > 0;
      p.cannon.damageBuff = p.buffs.powder > 0 ? ic.powderDamage : 0;
      if (p.wreck) continue;
      // 满包提示限频：贴近补给但装不下时，2.5s 内最多提示一次（不改变拾取规则）
      if (p._fullHintCd > 0) p._fullHintCd -= dt;
      for (const n of this.itemNodes) {
        if (n.taken) continue;
        const dx = p.ship.x - n.x, dy = p.ship.y - n.y;
        if (dx * dx + dy * dy > ic.pickupRadius * ic.pickupRadius) continue;
        if (p.items.length >= ic.maxCarry) {
          if (!(p._fullHintCd > 0)) {
            p._fullHintCd = 2.5;
            this._bagFullPulse = { playerId: p.id, t: 0.8, max: 0.8 };
            // 满包是拒绝反馈，不是拾取成功：静音掉 item 奖励音，只给一声轻 UI 回执
            this.events.push({
              type: 'item', x: n.x, y: n.y, silent: true,
              text: '道具栏已满 · 先用一件再拾取', playerId: p.id,
            });
            if (this.sound) this.sound.play('ui');
          }
          continue;
        }
        n.taken = true;
        if (n.kind === 'ghost') p.ghost = true;
        else p.items.push(n.kind);
        if (n.kind !== 'ghost') this._hintCombo(p, n.kind);
        if (this._pickupFx.length < 14) {
          this._pickupFx.push({ x: n.x, y: n.y, kind: n.kind, t: 0.55, max: 0.55 });
        }
        if (n.kind !== 'ghost' && this._pickupFly.length < 6) {
          const cam = this.camera || { x: 0, y: 0, zoom: 1 };
          this._pickupFly.push({
            sx: (n.x - cam.x) * (cam.zoom || 1),
            sy: (n.y - cam.y) * (cam.zoom || 1),
            t: 0,
            dur: 0.55,
            kind: n.kind,
            playerId: p.id,
            slot: p.items.length - 1,
          });
        }
        this.events.push({ type: 'item', x: n.x, y: n.y, text: `拾取 ${ITEM_NAME[n.kind] || '补给'}`, playerId: p.id });
      }
    }
  }

  // 节奏起伏：每 30~40 秒一个强度抬升点。已有事件/涌流/精英之外，
  // 这里只补"海面躁动 · 援军入湾"：场上鱼少时从边缘补 2 条，场况不炸、节奏有波峰。
  _updatePacing() {
    if (!this.director || this.finished) return;
    const beats = FEEL.pacing.beats;
    if (this._pacingIdx == null) this._pacingIdx = 0;
    while (this._pacingIdx < beats.length && this.director.time >= beats[this._pacingIdx]) {
      this._pacingIdx++;
      const alive = this.fishSchool ? this.fishSchool.aliveCount : 0;
      if (alive >= 26 || !this.players.length) continue;
      const p = this.players[0];
      const n = FEEL.pacing.reinforcements || 2;
      for (let i = 0; i < n; i++) {
        const a = this.eventRand() * Math.PI * 2;
        const d = 480 + this.eventRand() * 160;
        const map = this.mapGen.map;
        const x = Math.max(40, Math.min(map.width - 40, p.ship.x + Math.cos(a) * d));
        const y = Math.max(40, Math.min(map.height - 40, p.ship.y + Math.sin(a) * d));
        const f = this.fishSchool._makeKind(x, y, 'herring', 4);
        f.fromPacing = true;
        this.fishSchool.fishes.push(f);
        this.vfx.splash(x, y, 0.45);
      }
      if (FEEL.pacing.banner) {
        this.hud.onEvent({ type: 'banner', text: '海面躁动 · 援军入湾', color: '#9fe8d8', long: true });
      }
      this.camera.addShake(1.8);
    }
  }

  // 宝箱开启：靠近高危圈宝箱触发一次演出（锁扣弹开 → 掀盖 → 光柱与战利品）
  _updateChest(dt) {
    const chest = this.mapGen.map.chest;
    if (!chest || !this._chest) return;
    const c = this._chest;
    if (!c.fired) {
      for (const p of this.players) {
        if (p.wreck) continue;
        const dx = p.ship.x - chest.x, dy = p.ship.y - chest.y;
        if (dx * dx + dy * dy < (chest.r * 0.8) ** 2) {
          this._openChest();
          break;
        }
      }
      return;
    }
    if (this._chestFreeze) return;
    c.t += dt;
    if (!c.looted && c.t >= 0.42) this._chestLoot(chest);
  }

  // 撤离最后 10 秒读秒：进入读秒给一记提示，之后每跨一秒一声轻 UI 音（不盖住命中）
  _updateEvacAudio() {
    if (!this.director || this.finished) return;
    if (!this.evacuating) { this._evacSec = null; return; }
    const remain = CONFIG.run.duration - this.director.time;
    const sec = Math.ceil(remain);
    if (this._evacSec == null) {
      this._evacSec = sec;
      if (this.sound) this.sound.play('item');
      return;
    }
    if (sec < this._evacSec) {
      this._evacSec = sec;
      if (sec > 0 && sec <= 10 && this.sound) this.sound.play('ui');
    }
  }

  // BOSS 血条 4 段：每打空一段播一记短促推进音，与暴怒（bossRage）/斩杀（bossDead）区分
  _updateBossBarAudio() {
    const b = this.boss;
    if (!b || !b.active || b.killed || b.done) { this._bossSeg = null; return; }
    const k = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    const seg = Math.ceil(k * 4);
    if (this._bossSeg == null) { this._bossSeg = seg; return; }
    if (seg < this._bossSeg) {
      this._bossSeg = seg;
      if (seg > 0 && this.sound) this.sound.play('bossSummon');
    }
  }

  _openChest() {
    this._chest.fired = true;
    this._chest.t = 0;
    // 宝箱稀有度：只做演出/记忆点，不改掉落数量与概率，避免动 B 区间
    const roll = lrand();
    const rarity = roll < 0.60 ? 'common' : roll < 0.90 ? 'rare' : 'epic';
    this._chest.rarity = rarity;
    const info = rarity === 'epic'
      ? { name: '史诗宝箱', color: C.brassHi, sound: 'levelup', shake: 7 }
      : rarity === 'rare'
        ? { name: '稀有宝箱', color: '#8ee8e0', sound: 'item', shake: 5 }
        : { name: '宝箱', color: 'rgba(200,230,235,0.9)', sound: 'xp', shake: 4 };
    this.camera.addShake(info.shake);
    if (info.sound) this.sound.play(info.sound);
    this.hud.onEvent({
      type: 'banner',
      text: `${info.name} · 锁扣弹开，遗物浮出水面`,
      color: info.color,
      long: true,
    });
    if (rarity === 'epic' && this._luck) this._luck.epicChest += 1;
  }

  _chestLoot(chest) {
    this._chest.looted = true;
    this.camera.addShake(9);
    for (let i = 0; i < 2; i++) {
      const a = -0.6 + i * 1.2 + lrand() * 0.5;
      this.itemNodes.push({
        x: chest.x + Math.cos(a) * 62,
        y: chest.y + Math.sin(a) * 46,
        kind: ITEM_POOL[Math.floor(lrand() * ITEM_POOL.length)],
        taken: false,
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      this._dropXp({
        x: chest.x + Math.cos(a) * 50,
        y: chest.y + Math.sin(a) * 40,
        xp: 4,
      });
    }
  }

  _updatePickupFx(dt) {
    if (this._pickupFreeze) return;
    for (let i = this._pickupFx.length - 1; i >= 0; i--) {
      this._pickupFx[i].t -= dt;
      if (this._pickupFx[i].t <= 0) this._pickupFx.splice(i, 1);
    }
  }

  _updatePickupFly(dt) {
    if (this._pickupFlyFreeze) return;
    for (let i = this._pickupFly.length - 1; i >= 0; i--) {
      const f = this._pickupFly[i];
      f.t += dt;
      if (f.t >= f.dur) {
        this._slotFlash = { playerId: f.playerId, idx: f.slot, t: 0.4, max: 0.4 };
        this._pickupFly.splice(i, 1);
      }
    }
    if (this._slotFlash) {
      this._slotFlash.t -= dt;
      if (this._slotFlash.t <= 0) this._slotFlash = null;
    }
  }

  // P18-B4 道具场地/声饵/暗流/余烬：每帧推进（在鱼群移动前结算，位置为上一帧，30Hz 足够）
  _updateItemFields(dt) {
    const ic = CONFIG.items;
    const fs = this.fishSchool;
    const fishes = fs ? fs.fishes : [];
    const events = this.events;
    // 焦油区：减速+油污；有火（或已被火药点着）转火海
    for (let i = this.itemZones.length - 1; i >= 0; i--) {
      const z = this.itemZones[i];
      z.t -= dt;
      if (z.t <= 0) { this.itemZones.splice(i, 1); continue; }
      const T = ic.tar;
      const owner = this.players[z.ownerId] || this.players[0];
      const mods = owner && owner.ship ? owner.ship.statusMods : null;
      let hasFire = false;
      if (z.burning) {
        z.burnT -= dt;
        if (z.burnT <= 0) z.burning = false;
      }
      for (const f of fishes) {
        if (f.dead) continue;
        const rr = z.r + (f.radius || 0);
        if ((f.x - z.x) ** 2 + (f.y - z.y) ** 2 > rr * rr) continue;
        f.oilT = Math.max(f.oilT || 0, 1.0);
        f.slowT = Math.max(f.slowT || 0, 0.3);
        if ((f.burnT || 0) > 0) hasFire = true;
      }
      if (!z.burning && hasFire) {
        z.burning = true;
        z.burnT = T.burnTime;
        events.push({ type: 'statusText', x: z.x, y: z.y, text: '焦油起火', color: '#ffb06a' });
      }
      if (z.burning) {
        z.tick = (z.tick || 0) - dt;
        if (z.tick <= 0) {
          z.tick = T.burnTick;
          for (const f of fishes) {
            if (f.dead) continue;
            const rr = z.r + (f.radius || 0);
            if ((f.x - z.x) ** 2 + (f.y - z.y) ** 2 > rr * rr) continue;
            f.burnT = Math.max(f.burnT || 0, 1.2);
            f.burnDps = Math.max(f.burnDps || 0, T.burnDps);
            if (f.burnTick == null) f.burnTick = 0;
            if (f._statusPid == null) f._statusPid = z.ownerId;
          }
        }
      }
    }
    // 声饵铃：到时震散并打湿
    if (this.activeDecoy) {
      const D = this.activeDecoy;
      D.t -= dt;
      if (D.t <= 0) {
        const Bc = ic.bell;
        let n = 0;
        for (const f of fishes) {
          if (f.dead) continue;
          const dx = f.x - D.x, dy = f.y - D.y;
          const dd = Math.hypot(dx, dy) || 1;
          if (dd > D.pulseRadius + (f.radius || 0)) continue;
          f.x += (dx / dd) * 24;
          f.y += (dy / dd) * 24;
          f.slowT = Math.max(f.slowT || 0, 0.4);
          f.wetT = Math.max(f.wetT || 0, Bc.wet);
          f.wetStacks = Math.max(f.wetStacks || 1, 1);
          f._statusPid = D.ownerId;
          n++;
        }
        if (this.vfx && this.vfx.shock) this.vfx.shock(D.x, D.y, D.pulseRadius, '#d8e8a8', 0.45);
        events.push({
          type: 'item', x: D.x, y: D.y,
          text: n ? `声饵铃 · 震散${n}条鱼` : '声饵铃 · 消散', playerId: D.ownerId,
        });
        this.activeDecoy = null;
      }
    }
    // 暗流（暗流锚）：持续把鱼往落点吸并减速
    for (let i = this.undertows.length - 1; i >= 0; i--) {
      const u = this.undertows[i];
      u.t -= dt;
      u.age += dt;
      if (u.t <= 0) { this.undertows.splice(i, 1); continue; }
      for (const f of fishes) {
        if (f.dead) continue;
        const dx = u.x - f.x, dy = u.y - f.y;
        const dd = Math.hypot(dx, dy) || 1;
        if (dd > u.r + (f.radius || 0) || dd < 6) continue;
        const k = (1 - Math.min(1, dd / u.r)) * u.pull * dt;
        f.x += (dx / dd) * k;
        f.y += (dy / dd) * k;
        f.slowT = Math.max(f.slowT || 0, 0.25);
      }
    }
    // 余烬引线（新被动）：燃烧的鱼把火引向附近未燃烧的鱼
    let emberOwner = null, emberLv = 0;
    for (const p of this.players) {
      const lv = (p.weapons && p.weapons.ember) | 0;
      if (lv > emberLv) { emberLv = lv; emberOwner = p; }
    }
    if (emberLv > 0) {
      this._emberCd = (this._emberCd || 0) - dt;
      if (this._emberCd <= 0) {
        const EW = CONFIG.weapons.ember;
        const idx = Math.max(0, Math.min(EW.maxLevel - 1, emberLv - 1));
        const R = EW.radius[idx];
        const srcs = [];
        for (const f of fishes) if (!f.dead && (f.burnT || 0) > 0) srcs.push(f);
        if (srcs.length) this._emberCd = EW.cd;
        let spread = 0;
        const hitSet = new Set();
        for (const s of srcs) {
          if (spread >= 3) break;
          let best = null, bd = R * R;
          for (const o of fishes) {
            if (o === s || o.dead || (o.burnT || 0) > 0 || hitSet.has(o)) continue;
            const d2 = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
            if (d2 < bd) { bd = d2; best = o; }
          }
          if (!best) continue;
          hitSet.add(best);
          spread++;
          statusSystem.apply(best, 'burn', {
            playerId: (s._statusPid != null ? s._statusPid : emberOwner.id),
            mods: emberOwner.ship.statusMods, fishes, events, x: best.x, y: best.y,
          });
          events.push({ type: 'statusText', x: best.x, y: best.y, text: '余烬传火', color: '#ffb06a' });
        }
        if (spread > 0) {
          // 传火后给一次小反馈：不叠大面积闪烁，沿用状态文字即可
        }
      }
    }
  }

  // 道具刷新波：资源点倾向中圈与危险区，位置经种子随机
  _spawnItemWave() {
    const m = this.mapGen.map;
    const ic = CONFIG.items;
    for (let k = 0; k < ic.waveCount; k++) {
      let x = m.center.x, y = m.center.y, ok = false;
      for (let i = 0; i < 24; i++) {
        const a = this.eventRand() * Math.PI * 2;
        // 裂谷：补给更倾向刷在危险圈内（越靠中心掉落越好，风险换收益）
        const innerBias = m.styleId === 'vortex' ? 0.32 : 0.6;
        const spanK = m.styleId === 'vortex' ? 0.72 : 0.9;
        const r = m.innerR * innerBias + this.eventRand() * m.midR * spanK;
        x = Math.max(80, Math.min(m.width - 80, m.center.x + Math.cos(a) * r));
        y = Math.max(80, Math.min(m.height - 80, m.center.y + Math.sin(a) * r));
        ok = true;
        for (const rock of m.rocks) {
          if (rock.sunk) continue;
          if (Math.hypot(x - rock.x, y - rock.y) < rock.r + 50) { ok = false; break; }
        }
        if (ok) {
          for (const n of this.itemNodes) {
            if (!n.taken && Math.hypot(x - n.x, y - n.y) < 110) { ok = false; break; }
          }
        }
        if (ok) break;
      }
      if (!ok) continue;
      // 洗牌发牌：一局 8 个波次道具从 9 件里不放回随机取 8 件，静滞网等后排道具也能进常规刷新
      if (!this.itemBag.length) {
        this.itemBag = ITEM_WAVE_POOL.slice();
        for (let i = this.itemBag.length - 1; i > 0; i--) {
          const j = Math.floor(this.itemRand() * (i + 1));
          [this.itemBag[i], this.itemBag[j]] = [this.itemBag[j], this.itemBag[i]];
        }
      }
      const kind = this.itemBag.pop();
      // 裂谷中心附近掉更好的货（吸力+落石的风险补偿）
      let finalKind = kind;
      if (m.styleId === 'vortex' && Math.hypot(x - m.center.x, y - m.center.y) < m.innerR * 0.95) {
        const GOOD = ['powder', 'ghost', 'vortex', 'horn', 'cloak'];
        finalKind = GOOD[Math.floor(this.itemRand() * GOOD.length)];
      }
      this.itemNodes.push({ x, y, kind: finalKind, taken: false });
    }
    this.hud.onEvent({ type: 'banner', text: '物资刷新 · 海面浮起新的补给', color: '#e8d8a0' });
  }

  // 漩涡瓶：临时漩涡只卷鱼，不卷自己的船
  // 组合态：fire=烈焰漩涡（持续灼烧）/ ice=冰封漩涡（持续冻结减速）
  _updateTempVortices(dt) {
    const ic = CONFIG.items;
    for (let i = this.tempVortices.length - 1; i >= 0; i--) {
      const v = this.tempVortices[i];
      v.t -= dt;
      v.age = (v.age || 0) + dt;
      if (v.t <= 0) { this.tempVortices.splice(i, 1); continue; }
      v.grow = Math.min(1, v.t / 0.6);
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = v.x - f.x, dy = v.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < v.r * v.r && d2 > 1) {
          const d = Math.sqrt(d2);
          const pullK = v.combo === 'wind' ? ic.combo.windVortex.pull : 1;
          const pull = (1 - d / v.r) * ic.vortexPull * pullK * dt;
          f.x += (dx / d) * pull;
          f.y += (dy / d) * pull;
          // 惊涛漩涡：向外推开并惊散（清场/开路）
          if (v.combo === 'tide') {
            const push = (1 - d / v.r) * ic.combo.tideVortex.push * dt;
            f.x -= (dx / d) * push;
            f.y -= (dy / d) * push;
            f.scared = Math.max(f.scared || 0, ic.combo.tideVortex.scare);
          }
        }
      }
      if (!v.combo) continue;
      v.tick = (v.tick || 0) - dt;
      if (v.tick > 0) continue;
      if (v.combo === 'fire') {
        // 烈焰漩涡：每个 tick 灼烧圈内鱼群
        const fb = ic.combo.fireVortex;
        v.tick = fb.tick;
        const dmg = fb.dps * fb.tick;
        for (const f of this.fishSchool.fishes) {
          if (f.dead) continue;
          const rr = v.r + f.radius;
          if ((f.x - v.x) ** 2 + (f.y - v.y) ** 2 > rr * rr) continue;
          f.hp -= dmg;
          f.hitFlash = 1;
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
            this.events.push({
              type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
              playerId: v.ownerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
              kind: f.kind, damage: dmg, src: 'fire',
            });
          } else {
            this.events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'fire' });
          }
        }
      } else if (v.combo === 'ice') {
        // 冰封漩涡：持续冻结/减速圈内鱼群
        const ib = ic.combo.iceVortex;
        v.tick = ib.tick;
        for (const f of this.fishSchool.fishes) {
          if (f.dead) continue;
          const rr = v.r + f.radius;
          if ((f.x - v.x) ** 2 + (f.y - v.y) ** 2 > rr * rr) continue;
          f.frozenT = Math.max(f.frozenT || 0, ib.freeze);
          f.slowT = Math.max(f.slowT || 0, ib.slow);
        }
      }
    }
  }

  // 组合窗口内落在船附近的临时漩涡（用于火药/静滞网反向触发组合）
  _comboVortexNear(ship) {
    for (let i = this.tempVortices.length - 1; i >= 0; i--) {
      const v = this.tempVortices[i];
      if ((v.age || 0) > CONFIG.items.comboWindow) continue;
      const rr = 280;
      if ((v.x - ship.x) ** 2 + (v.y - ship.y) ** 2 <= rr * rr) return v;
    }
    return null;
  }

  // 应急浮力（§8.4 依赖差收口）：末段船体首次见底时按 CONFIG.ship.lastStand 拉回，每局一次。
  _updateLastStand() {
    const c = CONFIG.ship.lastStand;
    if (!c || this.director.time < c.from) return;
    for (const p of this.players) {
      if (p.usedLastStand || p.wreck || p.ship.hp > 0) continue;
      p.usedLastStand = true;
      p.lastStandT = this.director.time;
      p.ship.hp = Math.max(1, p.ship.maxHp * c.hp);
      p._fatalGap = null; // 已被应急浮力救起，不算“差多少血”
      p.ship.invincible = Math.max(p.ship.invincible, c.invincible);
      p.ship.poison = 0;
      p.ship.shock = 0;
      p.wreck = false;
      this.events.push({ type: 'lastStand', x: p.ship.x, y: p.ship.y, playerId: p.id });
      this.hud.onEvent({ type: 'banner', text: '应急浮力 · 最后一搏', color: '#9fe8ff' });
    }
  }

  // 幽灵帆（§8.4 收口）：首次掉到阈值血时进入虚影窗口（无敌+清毒/电麻，数值读 CONFIG.items），
  // 不传送、不回血——给的是"脱离窗口"而不是"第二条命"，避免道具变成免死。
  _updateGhostRevives() {
    for (const p of this.players) {
      if (!p.ghost || p.ship.hp <= 0) continue;
      if (p.ship.hp > p.ship.maxHp * (CONFIG.items.ghostThreshold || 0.25)) continue;
      p.ghost = false;
      p.ship.invincible = Math.max(p.ship.invincible, CONFIG.items.ghostInvincible);
      p.ship.poison = 0;
      p.ship.shock = 0;
      this.camera.addShake(3);
      this.hud.onEvent({ type: 'banner', text: '幽灵帆 · 虚影脱离', color: C.bone });
    }
  }

  // P18-B4 道具场地与被动场：焦油区 / 声饵铃 / 暗流 / 定海锚（画在鱼群之下）
  _renderItemFields(ctx, cam) {
    const t = this.sea ? this.sea.time : 0;
    for (const z of this.itemZones || []) {
      const x = z.x - cam.x, y = z.y - cam.y;
      if (x < -z.r - 20 || x > cam.viewW + z.r + 20 || y < -z.r - 20 || y > cam.viewH + z.r + 20) continue;
      const k = Math.max(0, Math.min(1, z.t / (z.max || 1)));
      ctx.save();
      ctx.globalAlpha = 0.26 * k + 0.12;
      ctx.fillStyle = z.burning ? '#3a2418' : '#14100c';
      ctx.beginPath();
      ctx.ellipse(x, y, z.r, z.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.45 * k + 0.2;
      ctx.strokeStyle = z.burning ? '#ff9a4a' : '#b89a6a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, z.r * 0.94, z.r * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (z.burning) {
        ctx.globalAlpha = 0.5 * k + 0.25;
        ctx.fillStyle = '#ff9a4a';
        for (let i = 0; i < 10; i++) {
          const a = z.seed + i * 0.63 + t * 0.6;
          const rr = z.r * (0.2 + ((i * 0.37) % 0.6));
          const fx = x + Math.cos(a) * rr, fy = y + Math.sin(a) * rr * 0.66;
          const h = 6 + 8 * Math.abs(Math.sin(t * 5 + i));
          ctx.beginPath();
          ctx.moveTo(fx - 3, fy);
          ctx.quadraticCurveTo(fx, fy - h, fx + 3, fy);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.globalAlpha = 0.3 * k + 0.15;
        ctx.fillStyle = '#6a563c';
        for (let i = 0; i < 7; i++) {
          const a = z.seed + i * 1.1 + t * 0.15;
          const rr = z.r * (0.18 + ((i * 0.41) % 0.62));
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7, 5 + (i % 2) * 2, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    if (this.activeDecoy) {
      const D = this.activeDecoy;
      const x = D.x - cam.x, y = D.y - cam.y;
      const k = Math.max(0, Math.min(1, D.t / (D.max || 1)));
      ctx.save();
      ctx.globalAlpha = 0.16 + 0.14 * k;
      ctx.fillStyle = '#d8e8a8';
      ctx.beginPath();
      ctx.arc(x, y, D.radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#d8e8a8';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([12, 16]);
      ctx.stroke();
      ctx.setLineDash([]);
      const pulse = 1 + 0.1 * Math.sin(t * 6);
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#d8e8a8';
      ctx.beginPath();
      ctx.arc(x, y, 7 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#f0ffd0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 15 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const u of this.undertows || []) {
      const x = u.x - cam.x, y = u.y - cam.y;
      if (x < -u.r || x > cam.viewW + u.r || y < -u.r || y > cam.viewH + u.r) continue;
      const k = Math.max(0, Math.min(1, u.t / (u.max || 1)));
      ctx.save();
      ctx.globalAlpha = 0.35 * k + 0.16;
      ctx.strokeStyle = '#8fd8e8';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const a0 = t * 1.6 + i * 2.094;
        ctx.beginPath();
        ctx.arc(x, y, u.r * (0.35 + i * 0.2), a0, a0 + 1.35);
        ctx.stroke();
      }
      ctx.globalAlpha *= 0.7;
      ctx.beginPath();
      ctx.ellipse(x, y, u.r, u.r * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of this.players) {
      if (!p || p.wreck || !(p.buffs && p.buffs.moor > 0)) continue;
      const Mo = CONFIG.items.moor;
      const x = p.ship.x - cam.x, y = p.ship.y - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.12 * Math.sin(t * 5);
      ctx.strokeStyle = '#9fd8e8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y, Mo.radius, Mo.radius * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha *= 0.8;
      for (let i = 0; i < 4; i++) {
        const a = t * 1.2 + i * 1.571;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * Mo.radius * 0.92, y + Math.sin(a) * Mo.radius * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 洋流航道（§7.1 第③层）：沿线段画顺流虚线 + 少量箭头，方向可读
  _renderCurrents(ctx, cam) {
    const lanes = this.mapGen.map.currents || [];
    if (!lanes.length) return;
    const t = this.sea.time;
    const a = (CONFIG.sea.current && CONFIG.sea.current.streakAlpha) || 0.5;
    ctx.save();
    for (const L of lanes) {
      const dx = Math.cos(L.angle), dy = Math.sin(L.angle);
      // 只画视野内的航道（粗筛：线段包围盒）
      const pad = L.width + 160;
      const minX = Math.min(L.ax, L.bx) - pad, maxX = Math.max(L.ax, L.bx) + pad;
      const minY = Math.min(L.ay, L.by) - pad, maxY = Math.max(L.ay, L.by) + pad;
      if (maxX < cam.x || minX > cam.x + cam.viewW || maxY < cam.y || minY > cam.y + cam.viewH) continue;
      for (let i = -2; i <= 2; i++) {
        const off = i * L.width * 0.34;
        const x0 = L.ax - dy * off - cam.x, y0 = L.ay + dx * off - cam.y;
        const x1 = L.bx - dy * off - cam.x, y1 = L.by + dx * off - cam.y;
        ctx.globalAlpha = (0.07 + 0.05 * (2 - Math.abs(i))) * a;
        ctx.strokeStyle = '#bfeef2';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([24, 46]);
        ctx.lineDashOffset = -(t * 96 + i * 21);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      // 流向箭头：沿航道等距 3 个，弱化但能读出方向
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.14 * a;
      ctx.strokeStyle = '#d6f2f4';
      ctx.lineWidth = 1.6;
      for (let k = 1; k <= 3; k++) {
        const f = ((t * 0.07 + k * 0.29) % 1);
        const px = L.ax + (L.bx - L.ax) * f - cam.x;
        const py = L.ay + (L.by - L.ay) * f - cam.y;
        const s = 9;
        ctx.beginPath();
        ctx.moveTo(px - dx * s - dy * s * 0.5, py - dy * s + dx * s * 0.5);
        ctx.lineTo(px, py);
        ctx.lineTo(px - dx * s + dy * s * 0.5, py - dy * s - dx * s * 0.5);
        ctx.stroke();
      }
      // 涌流：整条航道的淡淡水色带 + 顺流漂移的泡沫点（低档只保留虚线/箭头）
      const q = this._fxTier === undefined ? 2 : this._fxTier;
      if (q > 0) {
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.05 * a;
        ctx.strokeStyle = '#8fe8e8';
        ctx.lineWidth = Math.max(4, L.width * 0.42);
        ctx.beginPath();
        ctx.moveTo(L.ax - cam.x, L.ay - cam.y);
        ctx.lineTo(L.bx - cam.x, L.by - cam.y);
        ctx.stroke();
        const flecks = q === 1 ? 5 : 9;
        ctx.fillStyle = '#eafcfa';
        for (let i = 0; i < flecks; i++) {
          const f = (t * 0.10 + i / flecks + ((L.ax * 0.013) % 1)) % 1;
          const px = L.ax + (L.bx - L.ax) * f - cam.x;
          const py = L.ay + (L.by - L.ay) * f - cam.y;
          const off = Math.sin(i * 2.7 + t * 0.7) * L.width * 0.32;
          ctx.globalAlpha = (0.16 + 0.08 * Math.sin(t + i)) * a;
          ctx.beginPath();
          ctx.arc(px - dy * off, py + dx * off, 1.1 + (i % 3) * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 顺浪方向提示（§6.2 借浪）：HUD 只在触发时显示「顺浪 +26%」，海面却没有方向线索，
  // 玩家难以复现。这里在船身两侧画两道贴着「当下浪的下坡方向」的短纹：
  // 朝向对了它们会变亮，配合船的帆腹鼓起，把"往哪边借浪"讲清楚。纯表现，不参与判定。
  _renderRideCue(ctx, cam) {
    if (!this.players || !this.sea) return;
    const t = this.sea.time;
    for (const p of this.players) {
      if (p.wreck) continue;
      const s = p.ship;
      const g = this.sea.gradientAt(s.x, s.y, t);
      const m = Math.hypot(g.gx, g.gy);
      if (m < 1e-5) continue;
      let dx = -g.gx / m, dy = -g.gy / m;
      // 方向低通：下坡方向会随浪峰通过而摆动，直接画会抖
      const prev = p._rideCue;
      if (prev) {
        dx = prev.x + (dx - prev.x) * 0.12;
        dy = prev.y + (dy - prev.y) * 0.12;
        const mm = Math.hypot(dx, dy) || 1;
        dx /= mm; dy /= mm;
      }
      p._rideCue = { x: dx, y: dy };
      const riding = !!s.riding;
      const px = s.x - cam.x, py = s.y - cam.y;
      const len = 26;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        // 两条纹分列船体两侧，避免被船身整个盖住（只在船头前方交汇）
        const off = (i === 0 ? -1 : 1) * 18;
        ctx.globalAlpha = riding ? 0.5 : 0.3;
        ctx.strokeStyle = riding ? '#ffe9b0' : '#cfeef2';
        ctx.lineWidth = riding ? 2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(-len - 6, off);
        ctx.quadraticCurveTo(0, off * 0.8, len, off * 0.25);
        ctx.stroke();
      }
      ctx.globalAlpha = riding ? 0.62 : 0.3;
      ctx.strokeStyle = riding ? '#fff2c8' : '#d6f2f4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(len - 6, -7);
      ctx.lineTo(len + 2, 0);
      ctx.lineTo(len - 6, 7);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 鱼的状态标记（纯表现，不改引信/召唤逻辑）：
  // ① 鲸歌吹过的河豚引信停摆（fuseLock）→ 冰蓝锁环 + 雪花，"为什么它不炸了"有答案；
  // ② 母巢召唤物（fromNest）→ 紫色幽光环，和普通鱼区分开，读得出"这是 BOSS 吐出来的"。
  _renderFishStatus(ctx, cam) {
    const fish = this.fishSchool && this.fishSchool.fishes;
    if (!fish || !fish.length) return;
    const t = this.sea.time;
    const vw = this.viewW, vh = this.viewH;
    let panicDrawn = 0;   // 受惊「！」上限：号角一大片时也不至于满屏刷字
    for (const f of fish) {
      if (f.dead) continue;
      const locked = f.fuseLock > 0;
      const summoned = !!f.fromNest;
      const slowed = f.slowT > 0 && !(f.frozenT > 0);
      const panicked = f.scared > 0;
      // 状态协同标记：燃烧/湿身/感电/冰霜/油污，只画"当前真的有"的那几枚
      const stBurn = (f.burnT || 0) > 0;
      const stWet = (f.wetT || 0) > 0;
      const stShock = (f.shockT || 0) > 0;
      const stIce = (f.chillT || 0) > 0 || (f.frozenT || 0) > 0;
      const stOil = (f.oilT || 0) > 0;
      const hasStatus = stBurn || stWet || stShock || stIce || stOil;
      // 精英词缀常驻小标签：入场横幅只出现一次，玩家之后再遇上仍需要知道
      // 该用穿甲/减速/范围去应对，标签把"要不要打、怎么打"提前摆出来。
      const eliteAf = f.elite && f.affix ? CONFIG.fish.affixes[f.affix] : null;
      if (!locked && !summoned && !slowed && !panicked && !eliteAf && !hasStatus) continue;
      const px = f.x - cam.x, py = f.y - cam.y;
      if (px < -70 || px > vw + 70 || py < -70 || py > vh + 70) continue;
      const r = Math.max(11, f.radius * 1.9);
      const pulse = 0.6 + 0.4 * Math.sin(t * 6 + (f.wobble || 0));
      ctx.save();
      if (summoned) {
        // 母巢召唤：紫色细环 + 缓慢上浮的幽光点，避免与普通鱼的冷青眼混淆
        ctx.globalAlpha = 0.34 + pulse * 0.18;
        ctx.strokeStyle = '#c89aff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 2; i++) {
          const a = t * 1.1 + i * Math.PI;
          ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 3 + i);
          ctx.fillStyle = '#d8bcff';
          ctx.beginPath();
          ctx.arc(px + Math.cos(a) * r * 0.7, py + Math.sin(a) * r * 0.7, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (locked) {
        // 引信冻结：虚线冰环随波流转 + 中心雪花，压住河豚自身的红圈
        ctx.globalAlpha = 0.55 * pulse;
        ctx.strokeStyle = '#bfe8ff';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 5]);
        ctx.lineDashOffset = -t * 20;
        ctx.beginPath();
        ctx.arc(px, py, r + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.75 * pulse;
        ctx.strokeStyle = '#eafcff';
        ctx.lineWidth = 1.1;
        // 雪花压在环顶，不盖住河豚本体
        const cy = py - r - 5;
        for (let i = 0; i < 3; i++) {
          const a = t * 1.6 + i * (Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4);
          ctx.lineTo(px - Math.cos(a) * 3.4, cy - Math.sin(a) * 3.4);
          ctx.stroke();
        }
      }
      // 减速（寒潮/冰封漩涡/进化水雷）：淡冰环，解决"鱼变慢了但不知道为什么"
      if (slowed) {
        ctx.globalAlpha = 0.16 + 0.06 * Math.sin(t * 3 + (f.wobble || 0));
        ctx.strokeStyle = '#bfe8ff';
        ctx.lineWidth = 1;
        ctx.setLineDash([2.5, 4]);
        ctx.beginPath();
        ctx.arc(px, py, r + 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // 受惊（号角/鲸歌/跳浪）：头顶「！」，读成"这条鱼在逃，不会撞我"
      if (panicked && panicDrawn < 24) {
        panicDrawn++;
        ctx.globalAlpha = Math.min(1, f.scared / 0.5) * 0.7;
        ctx.font = `bold 11px ${FONT.display}`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(24,14,4,0.7)';
        ctx.lineWidth = 2.5;
        ctx.strokeText('!', px, py - r - 7);
        ctx.fillStyle = '#ffe9b0';
        ctx.fillText('!', px, py - r - 7);
      }
      if (eliteAf) {
        ctx.globalAlpha = 0.88;
        ctx.font = `bold 9px ${FONT.display}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const label = eliteAf.name;
        const tw = Math.ceil(ctx.measureText(label).width) + 13;
        const tx = px - tw / 2;
        const ty = py - r - 21;
        ctx.fillStyle = 'rgba(4,12,18,0.74)';
        ctx.fillRect(tx, ty, tw, 12);
        ctx.fillStyle = eliteAf.ring || '#ffd67a';
        ctx.fillRect(tx, ty, 2, 12);
        ctx.fillStyle = eliteAf.ring || '#ffd67a';
        ctx.fillText(label, tx + 7, ty + 6.5);
      }
      // 状态图标：小方块 + 形状符号（火焰/水滴/闪电/冰晶/油滴），按获得顺序横排
      if (hasStatus) {
        const icons = [];
        if (stBurn) icons.push('burn');
        if (stWet) icons.push('wet');
        if (stShock) icons.push('shock');
        if (stIce) icons.push('ice');
        if (stOil) icons.push('oil');
        const iy = eliteAf ? py + r + 12 : py - r - 13;
        this._drawStatusIcons(ctx, icons, px, iy, f);
      }
      ctx.restore();
    }
  }

  // 状态图标：不用光晕，用可辨认的实体小图标（火焰三角/水滴/闪电/冰晶/油滴）
  _drawStatusIcons(ctx, icons, cx, cy, f) {
    const n = icons.length;
    const gap = 2, s = 11;
    const total = n * s + (n - 1) * gap;
    let x = cx - total / 2;
    const top = cy - s / 2;
    for (const type of icons) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = 'rgba(4,12,18,0.76)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, top, s, s, 2.5) : ctx.rect(x, top, s, s);
      ctx.fill();
      const mx = x + s / 2, my = top + s / 2;
      if (type === 'burn') {
        ctx.fillStyle = '#ff8a4a';
        ctx.beginPath();
        ctx.moveTo(mx, my - 3.6);
        ctx.quadraticCurveTo(mx + 3.2, my - 0.6, mx + 1.6, my + 2.8);
        ctx.quadraticCurveTo(mx, my + 1.4, mx - 1.6, my + 2.8);
        ctx.quadraticCurveTo(mx - 3.2, my - 0.6, mx, my - 3.6);
        ctx.fill();
        ctx.fillStyle = '#ffe0a0';
        ctx.beginPath();
        ctx.moveTo(mx, my - 1.2);
        ctx.quadraticCurveTo(mx + 1.2, my + 0.4, mx, my + 2.2);
        ctx.quadraticCurveTo(mx - 1.2, my + 0.4, mx, my - 1.2);
        ctx.fill();
      } else if (type === 'wet') {
        ctx.fillStyle = '#7fd8ff';
        ctx.beginPath();
        ctx.moveTo(mx, my - 3.6);
        ctx.quadraticCurveTo(mx + 3.2, my + 0.2, mx, my + 3.1);
        ctx.quadraticCurveTo(mx - 3.2, my + 0.2, mx, my - 3.6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(mx - 0.8, my + 0.4, 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'shock') {
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.moveTo(mx + 1.8, my - 3.8);
        ctx.lineTo(mx - 2.2, my + 0.4);
        ctx.lineTo(mx - 0.2, my + 0.4);
        ctx.lineTo(mx - 1.8, my + 3.8);
        ctx.lineTo(mx + 2.4, my - 0.6);
        ctx.lineTo(mx + 0.4, my - 0.6);
        ctx.closePath();
        ctx.fill();
      } else if (type === 'ice') {
        ctx.strokeStyle = '#bfe8ff';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          const a = i * (Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(mx - Math.cos(a) * 3.4, my - Math.sin(a) * 3.4);
          ctx.lineTo(mx + Math.cos(a) * 3.4, my + Math.sin(a) * 3.4);
          ctx.stroke();
        }
      } else if (type === 'oil') {
        ctx.fillStyle = '#2a2238';
        ctx.beginPath();
        ctx.ellipse(mx, my + 0.6, 3.2, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a88ad8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(mx, my + 0.6, 3.2, 2.6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(160,200,230,0.65)';
        ctx.beginPath();
        ctx.arc(mx - 0.9, my - 0.2, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      x += s + gap;
    }
  }

  // 声呐浮标：给视野内鱼群 / 鲨鱼 / BOSS 套青色高亮环（信息类道具的可读呈现）
  _renderSonar(ctx, cam) {
    const t = this.sea.time;
    const pulse = 0.6 + 0.4 * Math.sin(t * 4);
    ctx.save();
    ctx.strokeStyle = '#8fe8ff';
    ctx.lineWidth = 1.4;
    for (const f of this.fishSchool.fishes) {
      if (f.dead) continue;
      const px = f.x - cam.x, py = f.y - cam.y;
      if (px < -60 || px > cam.viewW + 60 || py < -60 || py > cam.viewH + 60) continue;
      ctx.globalAlpha = 0.10 + 0.16 * pulse;
      ctx.beginPath();
      ctx.arc(px, py, f.radius * 2.4 + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 鲨鱼：更大的威胁环
    if (this.shark && this.shark.state !== 'idle') {
      ctx.globalAlpha = 0.35 + 0.25 * pulse;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.shark.x - cam.x, this.shark.y - cam.y, 74, 0, Math.PI * 2);
      ctx.stroke();
    }
    // BOSS：外圈，提示"弱点在力竭窗口"
    if (this.boss && this.boss.active && this.boss.state !== 'dead') {
      ctx.globalAlpha = 0.22 + 0.18 * pulse;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(this.boss.x - cam.x, this.boss.y - cam.y, 130, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 漩涡：缓慢旋转的暗流向心，作为可读的地貌与决策点（含 2:00 渐入的新漩涡）
  _renderVortex(ctx, cam) {
    const t = this.sea.time;
    const list = [this.mapGen.map.vortex, this.liveVortex, ...(this.tempVortices || [])];
    for (const v of list) {
      if (!v) continue;
      const grow = v.grow === undefined ? 1 : v.grow;
      if (grow <= 0.01) continue;
      const x = v.x - cam.x, y = v.y - cam.y;
      const r = v.r * grow;
      if (x < -r || x > this.viewW + r || y < -r || y > this.viewH + r) continue;
      const fire = v.combo === 'fire', ice = v.combo === 'ice';
      const wind = v.combo === 'wind', tide = v.combo === 'tide';
      const colA = fire ? '#ffb56a' : ice ? '#8fd8ff' : wind ? '#8fe8c8' : tide ? C.brassHi : '#7fd0c8';
      const colB = fire ? '#c86a3a' : ice ? '#5aa8d4' : wind ? '#4fb8a0' : tide ? '#c8964a' : '#5aa8a4';
      const q = this._fxTier === undefined ? 2 : this._fxTier;
      ctx.save();
      ctx.globalAlpha = grow;
      ctx.translate(x, y);
      // 外圈水色压暗：漩涡先"挖掉"一块水面，再在里面转
      const dark = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.02);
      dark.addColorStop(0, fire ? 'rgba(42,18,8,0.55)' : ice ? 'rgba(6,26,42,0.55)' : wind ? 'rgba(6,42,34,0.52)' : tide ? 'rgba(42,30,8,0.5)' : 'rgba(4,22,26,0.52)');
      dark.addColorStop(0.62, fire ? 'rgba(42,18,8,0.30)' : ice ? 'rgba(6,26,42,0.3)' : wind ? 'rgba(6,42,34,0.28)' : 'rgba(4,22,26,0.28)');
      dark.addColorStop(1, tokAlpha(C.inkWash, 0));
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // 螺旋臂：从外圈收向中心，旋转越快越接近中心（吸力感）
      const arms = q === 0 ? 2 : q === 1 ? 3 : 4;
      for (let i = 0; i < arms; i++) {
        const a0 = t * (0.55 + i * 0.12) + (i / arms) * Math.PI * 2;
        ctx.globalAlpha = (0.16 + (i % 2) * 0.05) * grow;
        ctx.strokeStyle = i % 2 ? colB : colA;
        ctx.lineWidth = 2.6 - i * 0.35;
        ctx.beginPath();
        for (let s = 0; s <= 10; s++) {
          const f = s / 10;
          const rr = r * (0.96 - f * 0.86);
          const aa = a0 + f * 2.5;
          if (s === 0) ctx.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
          else ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
        }
        ctx.stroke();
      }

      // 原三层旋转弧保留：提供"水面被搅动"的厚度
      for (let i = 0; i < 3; i++) {
        const rr = r * (0.34 + i * 0.24);
        ctx.globalAlpha = (0.10 - i * 0.018) * grow;
        ctx.strokeStyle = i === 1 ? colA : colB;
        ctx.lineWidth = 14 - i * 3;
        ctx.beginPath();
        ctx.arc(0, 0, rr, t * (0.55 + i * 0.22), t * (0.55 + i * 0.22) + Math.PI * 1.4);
        ctx.stroke();
      }

      // 内芯：越往中心越亮，读到"这里会被卷进去"
      ctx.globalAlpha = 0.28 * grow;
      ctx.fillStyle = fire ? '#2a1206' : ice ? '#061a2a' : wind ? '#062a22' : tide ? '#2a1e06' : '#04161a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.34 * grow;
      ctx.strokeStyle = colA;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, t * 1.9, t * 1.9 + Math.PI * 1.2);
      ctx.stroke();

      // 泡沫点：沿螺旋臂向内漂，漩涡的"吸力"由运动方向读出来
      if (q > 0) {
        const dots = q === 1 ? 5 : 10;
        ctx.globalAlpha = 0.4 * grow;
        ctx.fillStyle = '#e8fbf8';
        for (let i = 0; i < dots; i++) {
          const seed = (i * 0.618) % 1;
          const ph = (t * 0.16 + seed) % 1;
          const aa = t * (0.5 + (i % 3) * 0.08) + i * 2.1 + ph * 1.6;
          const rr = r * (0.9 - ph * 0.72);
          ctx.globalAlpha = (0.45 * (1 - ph) + 0.08) * grow;
          ctx.beginPath();
          ctx.arc(Math.cos(aa) * rr, Math.sin(aa) * rr * 0.92, 1.2 + (i % 3) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 外缘亮边：一圈断续的涌流，和普通水面分开
      ctx.globalAlpha = (0.2 + 0.06 * Math.sin(t * 2 + r)) * grow;
      ctx.strokeStyle = colA;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.99, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 风暴缩圈（§7.4-3）：圈外压暗 + 青色圈边 + 雾墙/雨丝/环境闪电
  _renderStorm(ctx, cam) {
    const s = this.storm;
    if (!s) return;
    const time = this.sea.time;
    const cx = s.cx - cam.x, cy = s.cy - cam.y;
    const r = Math.max(1, this.stormRadius());
    const fx = this._stormFx || { flash: 0, bolt: 0 };
    const w = this.viewW, h = this.viewH;
    ctx.save();

    // 圈外压暗：能见度收缩到安全海域
    ctx.beginPath();
    ctx.rect(-40, -40, w + 80, h + 80);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(2,7,11,0.56)';
    ctx.fill('evenodd');

    // 圈内边缘的雾影：三层递减，让边界有厚度而不是一条线
    ctx.strokeStyle = '#0a1a20';
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.1 - i * 0.028;
      ctx.lineWidth = 46 - i * 12;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6 - i * 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 雾墙：外侧扩散两层 + 亮边，闪电时整体增亮
    const pulse = 0.34 + Math.sin(time * 2.6) * 0.08 + (fx.flash || 0) * 0.5;
    ctx.globalAlpha = 0.04;
    ctx.strokeStyle = '#4f8e98';
    ctx.lineWidth = 64;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = '#5fa6b0';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.13;
    ctx.strokeStyle = '#8fd6e0';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    // 断续亮边：能量沿墙流动，不再是完美一圈
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#bff4ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = Math.min(0.9, pulse);
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const a0 = time * 0.18 + i * 2.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a0 + 1.3);
      ctx.stroke();
    }

    // 贴墙的雾带：断续弧段，既有厚度又不会变成一颗颗圆球
    for (let i = 0; i < 12; i++) {
      const a0 = time * 0.05 + i * 0.52;
      const span = 0.3 + (i % 4) * 0.09;
      const rr = r + Math.sin(time * 0.8 + i * 1.3) * 10;
      ctx.globalAlpha = 0.055 + (i % 3) * 0.02;
      ctx.strokeStyle = '#d7f3f6';
      ctx.lineWidth = 10 + (i % 4) * 7;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, a0, a0 + span);
      ctx.stroke();
    }

    // 浪涌白沫弧：surge 越高越明显（风暴前锋只升浪不缩圈时也有反馈）
    const surgeK = Math.max(0, Math.min(1, (this.sea.surge - 1.08) / 0.5));
    if (surgeK > 0.02) {
      ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const y = ((i * 83 + time * (16 + (i % 4) * 7)) % (h + 90)) - 45;
        const x = ((i * 211 + time * 22) % (w + 220)) - 110;
        const len = 60 + (i % 5) * 24;
        ctx.globalAlpha = surgeK * (0.05 + (i % 3) * 0.022);
        ctx.strokeStyle = '#d8f4f6';
        ctx.lineWidth = 1.6 + (i % 3) * 0.7;
        ctx.beginPath();
        ctx.arc(x, y + 40, len, Math.PI * 1.14, Math.PI * 1.86);
        ctx.stroke();
      }
    }

    // 环境闪电：从雾墙向外劈出的锯齿 + 辉光重描
    if (fx.bolt > 0) {
      const k = Math.max(0, Math.min(1, fx.bolt / 0.42));
      const a0 = fx.boltA || 0;
      const dx = Math.cos(a0), dy = Math.sin(a0);
      const nx = -dy, ny = dx;
      let px = cx + dx * r;
      let py = cy + dy * r;
      const pts = [[px, py]];
      const seed = fx.boltSeed || 1;
      for (let i = 1; i <= 8; i++) {
        const perp = (i % 2 ? 1 : -1) * (18 + Math.abs(Math.sin(seed + i * 1.7)) * 26);
        px += dx * 24 + nx * perp;
        py += dy * 24 + ny * perp;
        pts.push([px, py]);
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.globalAlpha = k * 0.14;
      ctx.strokeStyle = '#9fe8ff';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = k * 0.9;
      ctx.strokeStyle = '#eaffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // 分叉：从第 4 段往侧后方再劈一小股
      const bidx = 4;
      ctx.globalAlpha = k * 0.5;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pts[bidx][0], pts[bidx][1]);
      let bx = pts[bidx][0], by = pts[bidx][1];
      for (let i = 0; i < 3; i++) {
        bx += dx * 18 - nx * (i % 2 ? -22 : 18);
        by += dy * 18 - ny * (i % 2 ? -22 : 18);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.globalAlpha = k * 0.5;
      ctx.fillStyle = '#eaffff';
      ctx.beginPath();
      ctx.arc(pts[pts.length - 1][0], pts[pts.length - 1][1], 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 雨丝：屏幕空间斜向下，给风暴一点"天气"而不是纯滤镜
    ctx.strokeStyle = '#a9dfe8';
    ctx.lineWidth = 1;
    for (let i = 0; i < 44; i++) {
      const x = ((i * 157 + time * 120) % (w + 160)) - 80;
      const y = ((i * 97 + time * 460) % (h + 100)) - 50;
      const len = 12 + (i % 4) * 6;
      ctx.globalAlpha = 0.07 + (i % 3) * 0.025;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len * 0.35, y + len);
      ctx.stroke();
    }

    // 全屏闪光：闪电瞬间照亮整片海域（压到几乎不可见，避免抢战斗读秒）
    if (fx.flash > 0) {
      ctx.globalAlpha = Math.min(0.04, fx.flash * 0.04);
      ctx.fillStyle = '#cff2f8';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  _drawItemNodes(ctx, cam) {
    const t = this.sea.time;
    for (const n of this.itemNodes || []) {
      if (n.taken) continue;
      // 雾带补给默认藏在浓雾里：靠近 / 灯塔 / 海鸟侦察才显形
      if (n.fog && !this.players.some((p) => {
        if (p.buffs.light > 0 || p.buffs.recon > 0) return true;
        const dx = p.ship.x - n.x, dy = p.ship.y - n.y;
        return dx * dx + dy * dy <= CONFIG.fog.reveal * CONFIG.fog.reveal;
      })) continue;
      const x = n.x - cam.x, y = n.y - cam.y;
      if (x < -40 || x > this.viewW + 40 || y < -40 || y > this.viewH + 40) continue;
      // P20-08：拾取物统一灯金/骨白，取消圆形光晕；用墨盘 + 菱形刻线 + 实线双弧聚焦
      const col = ITEM_COLOR[n.kind] || ART.amber;
      const iconId = n.kind === 'light' ? 'lantern' : n.kind;
      const icon = this.images && this.images.get(iconId);
      const bob = Math.sin(t * 2.1 + n.x * 0.012) * 2.4;
      const pulse = 0.94 + 0.06 * Math.sin(t * 2.6 + n.x * 0.03);
      const sz = n.kind === 'ghost' ? 38 : 34;
      const cy = y + bob;
      ctx.save();
      // 水面投影
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#03161B';
      ctx.beginPath();
      ctx.ellipse(x, y + 14, 15, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // 灯金四芒刻线（替代原来的三层圆形光晕）
      ctx.globalAlpha = 0.72 * pulse;
      ctx.strokeStyle = ART.amber;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.78;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 16, cy + Math.sin(a) * 16);
        ctx.lineTo(x + Math.cos(a) * 24, cy + Math.sin(a) * 24);
        ctx.stroke();
      }
      // 墨底盘 + 铜环：把图标从墨海里切出来
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = 'rgba(6,22,27,0.78)';
      ctx.beginPath();
      ctx.arc(x, cy, sz * 0.64, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = ART.amber;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, cy, sz * 0.64 + 2.6, 0, Math.PI * 2);
      ctx.stroke();
      if (icon) {
        ctx.globalAlpha = 0.98;
        ctx.drawImage(icon, x - sz / 2, cy - sz / 2, sz, sz);
      } else {
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x, cy - 8); ctx.lineTo(x + 8, cy); ctx.lineTo(x, cy + 8); ctx.lineTo(x - 8, cy);
        ctx.closePath();
        ctx.fill();
        inkStroke(ctx, 1.6, ART.ink);
      }
      // 实线双弧（无虚线）：远看也知道是"可拾取"，与敌方虚线+斜纹危险区分区
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = ART.paperLight;
      ctx.lineWidth = 2.8;
      const rot = t * 1.15 + n.x * 0.02;
      for (let i = 0; i < 2; i++) {
        const a0 = rot + i * Math.PI;
        ctx.beginPath();
        ctx.arc(x, cy, 22, a0, a0 + 1.05);
        ctx.stroke();
      }
      // 靠近时标出道具名
      let near = Infinity;
      for (const p of this.players) {
        if (p.wreck) continue;
        near = Math.min(near, Math.hypot(p.ship.x - n.x, p.ship.y - n.y));
      }
      if (near < 210) {
        const a = Math.min(1, (210 - near) / 80);
        ctx.globalAlpha = a;
        ctx.font = `bold 12px ${FONT.display}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = ITEM_NAME[n.kind] || '';
        const tw = Math.ceil(ctx.measureText(label).width) + 12;
        const ly = cy - 31;
        ctx.fillStyle = 'rgba(6,22,27,0.86)';
        ctx.fillRect(x - tw / 2, ly - 7, tw, 14);
        ctx.strokeStyle = ART.amber;
        ctx.lineWidth = 1;
        ctx.strokeRect(x - tw / 2 + 0.5, ly - 6.5, tw - 1, 13);
        ctx.fillStyle = ART.paperLight;
        ctx.fillText(label, x, ly);
      }
      ctx.restore();
    }
  }

  // 海鸟侦察：道具点/宝箱在世界里扩散金圈（时长见 config.items.reconTime）
  _drawReconPulse(ctx, cam) {
    const t = this.sea.time;
    const marks = [];
    for (const n of this.itemNodes || []) if (!n.taken) marks.push(n);
    marks.push(this.mapGen.map.chest);
    for (const n of marks) {
      const x = n.x - cam.x, y = n.y - cam.y;
      if (x < -60 || x > this.viewW + 60 || y < -60 || y > this.viewH + 60) continue;
      const k = (t * 0.75 + (n.x + n.y) * 0.001) % 1;
      ctx.save();
      // 灯金菱形脉冲（不用圆环，避免与预警圈混淆）
      const r = 14 + k * 34;
      ctx.globalAlpha = (1 - k) * 0.62;
      ctx.strokeStyle = ART.amber;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 局内道具槽：甲板黄铜仪表（墨底 + 铜边 + 刻度 + 木刻线描图标），不用旧深绿框与位图圆团
  _hudItemIcon(ctx, kind, cx, cy, s, color) {
    const h = s / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.2, s * 0.09);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'repair') {
      ctx.beginPath(); ctx.moveTo(cx - h * 0.7, cy); ctx.lineTo(cx + h * 0.7, cy);
      ctx.moveTo(cx, cy - h * 0.7); ctx.lineTo(cx, cy + h * 0.7); ctx.stroke();
    } else if (kind === 'sail') {
      ctx.beginPath(); ctx.moveTo(cx - h * 0.4, cy + h * 0.75); ctx.lineTo(cx - h * 0.4, cy - h * 0.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.35, cy - h * 0.7); ctx.lineTo(cx + h * 0.7, cy - h * 0.1); ctx.lineTo(cx - h * 0.35, cy + h * 0.2); ctx.stroke();
    } else if (kind === 'powder') {
      ctx.beginPath(); ctx.rect(cx - h * 0.55, cy - h * 0.45, s * 0.55, s * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.35, cy - h * 0.45); ctx.lineTo(cx, cy - h * 0.8); ctx.lineTo(cx + h * 0.35, cy - h * 0.45); ctx.stroke();
    } else if (kind === 'ghost') {
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.2, h * 0.55, Math.PI, 0); ctx.lineTo(cx + h * 0.55, cy + h * 0.7);
      ctx.lineTo(cx + h * 0.2, cy + h * 0.45); ctx.lineTo(cx - h * 0.2, cy + h * 0.7); ctx.lineTo(cx - h * 0.55, cy + h * 0.45); ctx.closePath(); ctx.stroke();
    } else if (kind === 'vortex') {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.09;
        ctx.beginPath(); ctx.arc(cx, cy, h * 0.25 + i * h * 0.16, a, a + 1.6); ctx.stroke();
      }
    } else if (kind === 'horn') {
      ctx.beginPath(); ctx.moveTo(cx - h * 0.7, cy + h * 0.4); ctx.quadraticCurveTo(cx - h * 0.1, cy + h * 0.4, cx + h * 0.7, cy - h * 0.45);
      ctx.lineTo(cx + h * 0.45, cy + h * 0.2); ctx.quadraticCurveTo(cx, cy + h * 0.7, cx - h * 0.7, cy + h * 0.4); ctx.stroke();
    } else if (kind === 'recon') {
      ctx.beginPath(); ctx.moveTo(cx, cy + h * 0.25); ctx.quadraticCurveTo(cx - h * 0.5, cy - h * 0.5, cx - h * 0.85, cy - h * 0.05);
      ctx.quadraticCurveTo(cx - h * 0.4, cy + h * 0.1, cx, cy + h * 0.25);
      ctx.quadraticCurveTo(cx + h * 0.5, cy - h * 0.5, cx + h * 0.85, cy - h * 0.05);
      ctx.quadraticCurveTo(cx + h * 0.4, cy + h * 0.1, cx, cy + h * 0.25); ctx.stroke();
    } else if (kind === 'light') {
      ctx.beginPath(); ctx.rect(cx - h * 0.4, cy - h * 0.45, s * 0.4, s * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.5, cy - h * 0.45); ctx.lineTo(cx, cy - h * 0.8); ctx.lineTo(cx + h * 0.5, cy - h * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + h * 0.1); ctx.lineTo(cx, cy + h * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.1, h * 0.18, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'cloak') {
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.75); ctx.quadraticCurveTo(cx + h * 0.7, cy - h * 0.2, cx + h * 0.55, cy + h * 0.65);
      ctx.lineTo(cx - h * 0.55, cy + h * 0.65); ctx.quadraticCurveTo(cx - h * 0.7, cy - h * 0.2, cx, cy - h * 0.75); ctx.stroke();
    } else if (kind === 'raft') {
      ctx.beginPath(); ctx.moveTo(cx - h * 0.75, cy - h * 0.25); ctx.lineTo(cx + h * 0.75, cy - h * 0.25);
      ctx.moveTo(cx - h * 0.75, cy + h * 0.25); ctx.lineTo(cx + h * 0.75, cy + h * 0.25);
      ctx.moveTo(cx - h * 0.35, cy - h * 0.55); ctx.lineTo(cx - h * 0.35, cy + h * 0.55);
      ctx.moveTo(cx + h * 0.35, cy - h * 0.55); ctx.lineTo(cx + h * 0.35, cy + h * 0.55); ctx.stroke();
    } else if (kind === 'stasis') {
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.75); ctx.lineTo(cx, cy + h * 0.75);
      ctx.moveTo(cx - h * 0.65, cy - h * 0.38); ctx.lineTo(cx + h * 0.65, cy + h * 0.38);
      ctx.moveTo(cx + h * 0.65, cy - h * 0.38); ctx.lineTo(cx - h * 0.65, cy + h * 0.38); ctx.stroke();
    } else if (kind === 'tar') {
      ctx.beginPath(); ctx.rect(cx - h * 0.5, cy - h * 0.25, s * 0.5, s * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.35, cy - h * 0.25); ctx.lineTo(cx, cy - h * 0.75); ctx.lineTo(cx + h * 0.35, cy - h * 0.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.15, h * 0.14, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'bell') {
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.75); ctx.quadraticCurveTo(cx + h * 0.7, cy - h * 0.35, cx + h * 0.55, cy + h * 0.4);
      ctx.lineTo(cx - h * 0.55, cy + h * 0.4); ctx.quadraticCurveTo(cx - h * 0.7, cy - h * 0.35, cx, cy - h * 0.75); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.62, h * 0.16, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'grapple') {
      ctx.beginPath(); ctx.moveTo(cx - h * 0.55, cy - h * 0.7); ctx.lineTo(cx + h * 0.45, cy + h * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + h * 0.45, cy + h * 0.55, h * 0.35, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
    } else if (kind === 'moor') {
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.62, h * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.45); ctx.lineTo(cx, cy + h * 0.65); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.35, cy - h * 0.15); ctx.lineTo(cx + h * 0.35, cy - h * 0.15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.6, cy + h * 0.2); ctx.quadraticCurveTo(cx - h * 0.5, cy + h * 0.68, cx, cy + h * 0.68);
      ctx.quadraticCurveTo(cx + h * 0.5, cy + h * 0.68, cx + h * 0.6, cy + h * 0.2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.62, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.5); ctx.lineTo(cx, cy + h * 0.5); ctx.stroke();
    }
    ctx.restore();
  }

  _drawItems(ctx, w) {
    const ic = CONFIG.items;
    for (const s of this.itemSlots(w)) {
      const p = this.players[s.playerId];
      if (!p || !p.items.length) continue;
      ctx.save();
      const portrait = w < 520;
      const titleSize = 10;
      const iconR = portrait ? 9 : 8.5;
      // 「墨海手记」纸签槽：旧纸底 + 纸墨字 + 黄铜扣/刻度，替代旧黑矩形
      inkCut(ctx, { x: s.x, y: s.y + 2, w: s.w, h: s.h }, 6);
      ctx.fillStyle = tokAlpha(C.shadow, 0.32);
      ctx.fill();
      inkCut(ctx, { x: s.x, y: s.y, w: s.w, h: s.h }, 6);
      ctx.fillStyle = C.paper;
      ctx.fill();
      ctx.save();
      inkCut(ctx, { x: s.x, y: s.y, w: s.w, h: s.h }, 6);
      ctx.clip();
      ctx.fillStyle = tokAlpha(C.paperHi, 0.7);
      ctx.fillRect(s.x, s.y, s.w, 1.2);
      ctx.fillStyle = tokAlpha(C.paperShadow, 0.32);
      ctx.fillRect(s.x, s.y + s.h - 1.2, s.w, 1.2);
      ctx.restore();
      ctx.strokeStyle = tokAlpha(C.brassDim, 0.9);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // 四角铜码 + 底缘刻度：纸签与黄铜刻度两种语言合在一枚槽位上
      ctx.strokeStyle = tokAlpha(C.brass, 0.72);
      ctx.lineWidth = 1;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const px = sx > 0 ? s.x + 2 : s.x + s.w - 2;
        const py = sy > 0 ? s.y + 2 : s.y + s.h - 2;
        ctx.beginPath();
        ctx.moveTo(px + sx * 4, py);
        ctx.lineTo(px, py);
        ctx.lineTo(px, py + sy * 4);
        ctx.stroke();
      }
      brassNail(ctx, s.x + 5, s.y + s.h / 2, 1.25, { alpha: 0.85 });
      brassTicks(ctx, s.x + 12, s.y + s.h - 1, s.w - 20, 5, { dir: 'up', len: 2.6, alpha: 0.45 });
      const rowCy = s.detail ? s.y + 12 : s.y + s.h / 2;
      if (p.wreck) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = C.inkWash;
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.globalAlpha = 1;
        ctx.fillStyle = C.cinnabar;
        ctx.font = `bold ${titleSize}px ${theme().font}`;
        ctx.textAlign = 'center';
        ctx.fillText('沉 船', s.x + s.w / 2, s.y + s.h / 2 + 4);
        ctx.restore();
        continue;
      }
      if (s.detail) {
        ctx.strokeStyle = tokAlpha(C.paperShadow, 0.75);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(s.x + s.w / 2 + 0.5, s.y + 3);
        ctx.lineTo(s.x + s.w / 2 + 0.5, s.y + s.h - 4);
        ctx.stroke();
      }
      for (let i = 0; i < ic.maxCarry; i++) {
        const kind = p.items[i];
        const cx = s.x + 18 + i * 36;
        const cy = rowCy;
        if (!kind) {
          ctx.globalAlpha = 0.58;
          ctx.setLineDash([3, 2]);
          ctx.strokeStyle = tokAlpha(C.brassDim, 0.8);
          ctx.lineWidth = 1;
          inkCut(ctx, { x: cx - iconR, y: cy - iconR, w: iconR * 2, h: iconR * 2 }, 3);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          continue;
        }
        // 木刻线描图标（纸面上用纸墨色，不再贴位图圆团/黑底）
        const ir = iconR;
        ctx.save();
        inkCut(ctx, { x: cx - ir - 1, y: cy - ir - 1, w: ir * 2 + 2, h: ir * 2 + 2 }, 3);
        ctx.fillStyle = C.paperHi;
        ctx.fill();
        ctx.strokeStyle = tokAlpha(C.brassDim, 0.9);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        this._hudItemIcon(ctx, kind, cx, cy, ir * 1.9, C.paperInk);
        if (s.detail) {
          ctx.fillStyle = C.paperInk;
          ctx.font = `bold 10px ${theme().font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ITEM_NAME[kind] || kind, cx, s.y + s.h - 8, 36);
          ctx.textAlign = 'left';
        }
        const fl = this._slotFlash;
        if (fl && fl.playerId === s.playerId && fl.idx === i) {
          const a = Math.max(0, fl.t / fl.max);
          ctx.globalAlpha = a * 0.5;
          ctx.fillStyle = tokAlpha(C.brassHi, 0.35);
          inkCut(ctx, { x: cx - 11, y: cy - 11, w: 22, h: 22 }, 4);
          ctx.fill();
          ctx.globalAlpha = a;
          ctx.strokeStyle = C.brassHi;
          ctx.lineWidth = 2;
          inkCut(ctx, { x: cx - 12 - (1 - a) * 4, y: cy - 12 - (1 - a) * 4, w: 24 + (1 - a) * 8, h: 24 + (1 - a) * 8 }, 6);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      const held = p.items.slice(0, ic.maxCarry);
      if (held.length && !s.detail) {
        const lines = held.map((k) => `${ITEM_NAME[k] || k} · ${itemTip(k)}`.trim());
        const comboKey = held.length === 2 ? [...held].sort().join('+') : '';
        const comboName = (CONFIG.items.comboHint || {})[comboKey];
        if (comboName) lines.push(`可组合 → ${comboName}${comboKey === 'raft+repair' ? '（先救生筏）' : ''}`);
        ctx.font = `10px ${theme().font}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        let tw = 0;
        for (const ln of lines) tw = Math.max(tw, ctx.measureText(ln).width);
        const bw = Math.min(200, Math.ceil(tw) + 16);
        const bh = 8 + lines.length * 11;
        let bx = s.x + s.w + 8;
        if (bx + bw > (w || this.viewW) - 4) bx = s.x - bw - 8;
        const by = s.y - 1;
        // 纸签提示：爪墨字 + 左侧色条，替代旧黑矩形小字块
        inkCut(ctx, { x: bx, y: by + 1.5, w: bw, h: bh }, 5);
        ctx.fillStyle = tokAlpha(C.shadow, 0.3);
        ctx.fill();
        inkCut(ctx, { x: bx, y: by, w: bw, h: bh }, 5);
        ctx.fillStyle = C.paper;
        ctx.fill();
        ctx.strokeStyle = tokAlpha(C.paperShadow, 0.95);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = comboName ? C.cinnabar : C.brassDim;
        ctx.fillRect(bx + 2, by + 4, 2, bh - 8);
        for (let i = 0; i < lines.length; i++) {
          ctx.fillStyle = comboName && i === lines.length - 1 ? C.cinnabar : C.paperInk;
          ctx.fillText(lines[i], bx + 8, by + 10 + i * 11);
        }
      }
      if (p.ghost) {
        // 幽灵帆：菱形标记（非圆点）+ 虚线外框
        const gx = s.x + s.w - 11, gy = s.y + 9;
        ctx.fillStyle = C.paperInk;
        ctx.beginPath(); ctx.moveTo(gx, gy - 4); ctx.lineTo(gx + 4, gy); ctx.lineTo(gx, gy + 4); ctx.lineTo(gx - 4, gy); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = C.paperInk;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath(); ctx.arc(gx, gy, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      if (p.items.length >= ic.maxCarry) {
        const bp = this._bagFullPulse;
        const pulse = bp && bp.playerId === s.playerId ? Math.max(0, bp.t / bp.max) : 0;
        ctx.strokeStyle = tokAlpha(C.cinnabar, 0.68 + pulse * 0.3);
        ctx.lineWidth = 1.5 + pulse * 1.2;
        inkCut(ctx, { x: s.x + 0.5, y: s.y + 0.5, w: s.w - 1, h: s.h - 1 }, 6);
        ctx.stroke();
        // 朱砂小印「满」：方章替代右上黑字
        ctx.fillStyle = C.cinnabar;
        inkCut(ctx, { x: s.x + s.w - 16, y: s.y - 8, w: 14, h: 14 }, 2);
        ctx.fill();
        ctx.fillStyle = C.paper;
        ctx.font = `bold 9px ${theme().font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('满', s.x + s.w - 9, s.y - 0.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      }
      const combo = p._lastItem;
      if (combo && combo.t > 0) {
        const ck = Math.max(0, Math.min(1, combo.t / ic.comboWindow));
        const breathe = 0.55 + 0.25 * Math.sin(this.sea.time * 5);
        ctx.strokeStyle = tokAlpha(C.brassHi, 0.35 + breathe * 0.4);
        ctx.lineWidth = 1.2;
        inkCut(ctx, { x: s.x + 0.5, y: s.y + 0.5, w: s.w - 1, h: s.h - 1 }, 6);
        ctx.stroke();
        ctx.fillStyle = C.brass;
        ctx.fillRect(s.x + 2, s.y + s.h + 1, (s.w - 4) * ck, 2);
        ctx.fillStyle = C.cinnabar;
        ctx.font = `bold 9px ${theme().font}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('连携', s.x + 8, s.y - 6);
        ctx.textBaseline = 'alphabetic';
      }
      if (p.itemCd > 0) {
        const cdk = Math.max(0, Math.min(1, p.itemCd / 0.4));
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = C.inkWash;
        inkCut(ctx, { x: s.x, y: s.y, w: s.w, h: s.h }, 6);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = tokAlpha(C.brass, 0.7);
        ctx.fillRect(s.x + 2, s.y + s.h - 2, (s.w - 4) * (1 - cdk), 2);
      }
      if (p._itemDeny > 0) {
        const dk = Math.max(0, Math.min(1, p._itemDeny / 0.25));
        ctx.globalAlpha = 0.5 + dk * 0.45;
        ctx.strokeStyle = C.cinnabarHi;
        ctx.lineWidth = 2;
        inkCut(ctx, { x: s.x + 0.5, y: s.y + 0.5, w: s.w - 1, h: s.h - 1 }, 6);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // 增益剩余时间：黄铜/潮纹细条压在槽底
      const buffRows = [
        ['sail', ic.sailTime, C.brassHi, 2], ['powder', ic.powderTime, C.brass, 2],
        ['recon', ic.reconTime, C.brassHi, 4], ['light', ic.lightTime, C.bone, 6],
        ['cloak', ic.cloakTime, C.wave, 8],
      ];
      for (const [id, max, col, off] of buffRows) {
        if ((p.buffs[id] || 0) > 0) {
          ctx.fillStyle = col;
          ctx.fillRect(s.x, s.y + s.h - off, s.w * Math.min(1, p.buffs[id] / max), 2);
        }
      }
      ctx.restore();
    }
  }

  // 局内船体成长：等级或破浪龙骨到线就升一阶；每跨一阶给一次横幅 + 船体局部亮起
  _updateShipStage(p) {
    const g = CONFIG.ship.growth;
    if (!g || !p || !p.ship || p.wreck || p.ship.hp <= 0) return;
    const lv = p.level || 1;
    const keel = (p.weapons && p.weapons.keel) || 0;
    let want = 1;
    for (let s = 2; s <= g.maxStage; s++) {
      if (lv >= g.level[s - 1] || keel >= g.keel[s - 1]) want = s;
    }
    while (p.ship.stage < want) {
      const next = p.ship.stage + 1;
      if (!p.ship.setStage(next)) break;
      const text = g.banner[next];
      if (text) this._queueStageBanner(text);
      if (this.camera) this.camera.addShake(3);
    }
  }

  // 升级三选一打开时先排队，关闭后再播，避免横幅被面板遮住/计时耗光
  _queueStageBanner(text) {
    if (this.levelup && this.levelup.active) {
      (this._stageBannerQueue || (this._stageBannerQueue = [])).push(text);
    } else {
      this.hud.onEvent({ type: 'banner', text, color: CONFIG.ship.growth.bannerColor });
    }
  }

  _flushStageBanners() {
    const q = this._stageBannerQueue;
    if (!q || !q.length || (this.levelup && this.levelup.active)) return;
    const text = q.shift();
    if (text) this.hud.onEvent({ type: 'banner', text, color: CONFIG.ship.growth.bannerColor });
  }

  // 等级需求：以 CONFIG 的 xpBase/xpGrowth 为底，再乘早鸟/节奏倍率。
  // P19-03：优先读 CONFIG.progression.levelXpMul（节奏配置单一事实源），缺省回退 FEEL 原表。
  _xpForLevel(level) {
    const g = CONFIG.progression;
    const base = g.xpBase * Math.pow(g.xpGrowth, level - 1);
    const cfgMul = Array.isArray(g.levelXpMul) ? g.levelXpMul[level - 1] : undefined;
    const em = cfgMul !== undefined ? cfgMul : (FEEL.growth.earlyLevelMul || [])[level - 1];
    return Math.round(base * (em != null ? em : 1));
  }

  _gainXp(player, amount) {
    const g = CONFIG.progression;
    player.xp += amount;
    let ups = 0;
    while (player.xp >= player.nextXp && player.level < g.maxLevel) {
      player.xp -= player.nextXp;
      const previousLevel = player.level;
      player.level++;
      // A2/B1-2：只有自然经验 Lv2→Lv3 才是「自然首升级」；6 秒开局补给不计入。
      if (previousLevel === 2 && player.level === 3 && this._firstNaturalLv3At == null && this.director) {
        this._firstNaturalLv3At = this.director.time;
      }
      // 属性点面板未接入：不再发点，避免“永远花不掉”的空承诺
      player.nextXp = this._xpForLevel(player.level);
      ups++;
    }
    if (player.level >= g.maxLevel) player.xp = Math.min(player.xp, player.nextXp);
    const picks = ups * (CONFIG.progression.picksPerLevel || 1);
    player.pendingLevels += picks;
    player._naturalChoicePicks = (player._naturalChoicePicks || 0) + picks;
    // P21-03：每次自然升级入队一个序号，第 3/7 次升级面板据此并入船体改造牌
    if (ups > 0) {
      if (!Array.isArray(player._upgradeQueue)) player._upgradeQueue = [];
      for (let k = 0; k < ups; k++) {
        player._upgradeNo = (player._upgradeNo || 0) + 1;
        player._upgradeQueue.push(player._upgradeNo);
      }
    }
    // 记升级时间点：失败结算用“每级平均耗时 × 还差几级”估算差几秒进化
    if (ups > 0 && this.director) {
      (this._levelMarks || (this._levelMarks = [])).push({ t: this.director.time, lv: player.level });
    }
  }

  // 击杀掉落：按鱼种给经验值，掉在死亡点附近
  _dropXp(e) {
    const c = CONFIG.progression.orb;
    const value = Math.max(1, e.xp || CONFIG.progression.killXp);
    if (this.xpOrbs.length >= c.max) {
      // 上限保护：并入最近一颗，避免场上无限堆积
      let near = null, bd = Infinity;
      for (const o of this.xpOrbs) {
        const d = (o.x - e.x) ** 2 + (o.y - e.y) ** 2;
        if (d < bd) { bd = d; near = o; }
      }
      if (near) near.value = Math.min(c.capMerge, near.value + value);
      return;
    }
    const pool = this._xpOrbPool || (this._xpOrbPool = []);
    const o = pool.pop() || {};
    o.x = e.x + (lrand() - 0.5) * 14;
    o.y = e.y + (lrand() - 0.5) * 14;
    o.value = value;
    o.t = c.life;
    o.phase = lrand() * 6.28;
    this.xpOrbs.push(o);
  }

  _updateOrbs(dt) {
    const c = CONFIG.progression.orb;
    const early = this.director && c.earlyMagnetUntil && this.director.time < c.earlyMagnetUntil;
    const magR = c.magnetRadius + (early ? (c.earlyMagnetBonus || 0) : 0);
    for (let i = this.xpOrbs.length - 1; i >= 0; i--) {
      const o = this.xpOrbs[i];
      o.t -= dt;
      o.phase += dt * 4;
      if (o.t <= 0) { this.xpOrbs.splice(i, 1); if (this._xpOrbPool.length < 128) this._xpOrbPool.push(o); continue; }
      // 截图调试：冻结吸附（只影响预览，不影响正常对局）
      if (this._orbFreeze) continue;

      // 吸附最近的可行动玩家；进入拾取半径才算真正捡到
      o.px = o.x;
      o.py = o.y;
      o.pull = 0;
      let best = null, bd = magR * magR;
      for (const p of this.players) {
        if (p.wreck || p.ship.hp <= 0) continue;
        const dx = p.ship.x - o.x, dy = p.ship.y - o.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = p; }
      }
      if (!best) continue;
      o.pull = 1;
      const dx = best.ship.x - o.x, dy = best.ship.y - o.y;
      const d = Math.sqrt(bd) || 1;
      const sp = c.magnetSpeed * (1.2 - Math.min(1, d / magR) * 0.6);
      o.x += (dx / d) * sp * dt;
      o.y += (dy / d) * sp * dt;
      if (d <= c.pickupRadius) {
        this._gainXp(best, o.value);
        this.events.push({ type: 'xp', x: o.x, y: o.y, value: o.value, playerId: best.id });
        this.xpOrbs.splice(i, 1);
        if (this._xpOrbPool.length < 128) this._xpOrbPool.push(o);
      }
    }
  }

  // 深海荧光：四角罗盘星（P20-05 统一拾取物编码，替代圆光球）；末段闪烁提示消失
  _renderOrbs(ctx, cam) {
    for (const o of this.xpOrbs) {
      const x = o.x - cam.x, y = o.y - cam.y;
      if (x < -30 || x > this.viewW + 30 || y < -30 || y > this.viewH + 30) continue;
      const fade = o.t < 3 ? 0.35 + 0.65 * Math.abs(Math.sin(o.t * 9)) : 1;
      const spr = 1 + Math.sin(o.phase) * 0.12;
      const big = Math.min(1.7, 1 + (o.value - 1) * 0.12);
      const gold = o.value > 1;
      ctx.save();
      // 磁吸拖尾：菱形晶片而非圆光点
      if (o.pull && o.px !== undefined) {
        const dx = o.px - o.x, dy = o.py - o.y;
        const len = Math.hypot(dx, dy);
        if (len > 1.5) {
          for (let k = 1; k <= 2; k++) {
            const px = x + dx * (k / 2.4), py = y + dy * (k / 2.4);
            const rr = (3.0 / k) * big;
            ctx.globalAlpha = (0.32 * fade) / k;
            ctx.fillStyle = gold ? ART.amberLight : ART.verdigLight;
            ctx.beginPath();
            ctx.moveTo(px, py - rr); ctx.lineTo(px + rr * 0.8, py); ctx.lineTo(px, py + rr); ctx.lineTo(px - rr * 0.8, py);
            ctx.closePath(); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      // 菱形晶体：墨线勾边 + 潮青/灯金平涂（不画圆形光晕）
      const r = 6.4 * spr * big;
      ctx.globalAlpha = 0.95 * fade;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.82, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.82, y);
      ctx.closePath();
      ctx.fillStyle = gold ? ART.amber : ART.verdigLight;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // 左上受光小菱面 + 中心刻线
      ctx.globalAlpha = 0.9 * fade;
      ctx.fillStyle = gold ? ART.paperLight : ART.paper;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.1, y - r * 0.7); ctx.lineTo(x + r * 0.28, y - r * 0.06);
      ctx.lineTo(x - r * 0.06, y + r * 0.06); ctx.lineTo(x - r * 0.42, y - r * 0.3);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.55 * fade;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.55); ctx.lineTo(x, y + r * 0.55);
      ctx.stroke();
      ctx.restore();
    }
  }

  hudExtra(player) {
    return {
      level: player.level,
      images: this.images,
      xp: player.xp,
      nextXp: player.nextXp,
      phase: this.director.phase.name,
      storm: !!this.storm,
      weapons: player.weapons,
      evolved: this._evolvedCount(player) > 0,
      kills: this.director.totalKills,
      evacuating: this.evacuating,
      remain: Math.max(0, CONFIG.run.duration - this.director.time),
      runT: this.director ? this.director.time : 0,
      finished: this.finished,
      wreck: !!player.wreck,
      riding: !!player.ship.riding,
      rideBoost: CONFIG.sea.rideBoost,
      jump: {
        charge: player.ship.jumpCharge || 0,
        airborne: player.ship.airborne || 0,
      },
      fog: !!player.ship.inFog,
      wave: Math.round((this.sea.surge || 1) * 100),
      squadPlan: this._squadPlan || [],
      // §8.1 信息/生存道具的 HUD 状态 + BOSS/鲨鱼探针（小地图高亮用）
      recon: player.buffs.recon > 0,
      light: player.buffs.light > 0,
      cloak: player.buffs.cloak > 0,
      // 新道具常驻 buff 条：救生筏（回血）/ 声呐浮标（探鱼）
      buffs: { raft: player.buffs.raft || 0, recon: player.buffs.recon || 0, sonar: player.buffs.sonar || 0 },
      shark: { x: this.shark.x, y: this.shark.y },
      // 主动大招：HUD 只读冷却，施放由 game._castSkill 结算（字段与 hud.js ULTIMATE 对齐）
      skill: player.skill,
      // P21-08：连杀潮涌计量（只读快照，HUD 负责画计量条/边缘反馈）
      surge: player.surge ? {
        meter: player.surge.meter || 0,
        threshold: this._surgeThreshold(player.surge, player),
        window: (CONFIG.surge && CONFIG.surge.window) || 2.8,
        comboT: player.surge.comboT || 0,
        activeT: player.surge.activeT || 0,
        duration: (CONFIG.surge && CONFIG.surge.duration) || 3.8,
        cd: player.surge.cd || 0,
        count: player.surge.count || 0,
        max: this._surgeMax(player),
        active: (player.surge.activeT || 0) > 0,
      } : null,
      boss: this.boss && this.boss.active
        ? (() => {
          const def = this.boss.def || null;
          const tideMove = def && def.tideMove ? def.tideMove : '';
          const tideMoveName = def && def.moves && def.moves[tideMove]
            ? def.moves[tideMove].name : '';
          return {
            hp: Math.round(this.boss.hp), maxHp: this.boss.maxHp, state: this.boss.state,
            enraged: !!this.boss.enraged, tide: !!this.boss.tide, trial: !!this.boss.trial,
            move: this.boss.attack, name: this.boss.name, type: this.boss.type,
            phase: this.boss.tide ? 2 : 1, tideMove, tideMoveName,
            stage: this.boss.state === 'recover' ? 'recover' : this.boss.state,
            hpLag: this._bossHpLag == null ? Math.round(this.boss.hp) : Math.round(this._bossHpLag),
            hurtK: Math.max(0, Math.min(1, (this._bossHurtT || 0) / 0.3)),
          };
        })()
        : null,
    };
  }

  _sharkTarget(alive) {
    // 海藻斗篷：隐身船不进入鲨鱼候选（已有的锁定目标也会因隐身而失效）
    const list = alive.filter((s) => !s.cloaked);
    if (!list.length) return null;
    const locked = list.find((s) => s.playerId === this.shark.targetId);
    if (locked) return locked;
    return list[Math.floor(this.shark.rand() * list.length)];
  }

  _updateWakes(dt) {
    this._wakeAcc += dt;
    const lowFx = this._fxReduced() || this.renderTier === 'low';
    const wakeGap = CONFIG.ship.wakeRate * (lowFx ? 1.7 : 1);
    for (const p of this.players) {
      const s = p.ship;
      if (p.wreck || s.hp <= 0) continue;
      if (s.speedNorm > 0.2 && this._wakeAcc >= wakeGap) {
        const backA = s.angle + Math.PI;
        const p = this._takeWake();
        p.x = s.x + Math.cos(backA) * CONFIG.ship.hullLength * 0.4 + (Math.random() - 0.5) * 10;
        p.y = s.y + Math.sin(backA) * CONFIG.ship.hullLength * 0.4 + (Math.random() - 0.5) * 10;
        p.vx = 0; p.vy = 0; p.bow = false;
        p.r = 3 + Math.random() * 4 * s.speedNorm;
        p.t = 0.9;
        this.wakeParticles.push(p);
      }
      // 船头劈浪：高速时船头两侧飞溅白沫（低特效档隔帧生成，降粒子不降可读性）
      if (s.speedNorm > 0.35 && (!lowFx || this._wakeAcc >= wakeGap)) {
        const bowX = s.x + Math.cos(s.angle) * CONFIG.ship.hullLength * 0.45;
        const bowY = s.y + Math.sin(s.angle) * CONFIG.ship.hullLength * 0.45;
        for (const side of [-1, 1]) {
          const a = s.angle + side * 1.15;
          const p = this._takeWake();
          p.x = bowX; p.y = bowY;
          p.vx = Math.cos(a) * 52 * s.speedNorm;
          p.vy = Math.sin(a) * 52 * s.speedNorm;
          p.r = 2.2 + Math.random() * 2.4;
          p.t = 0.5;
          p.bow = true;
          this.wakeParticles.push(p);
        }
      }
    }
    if (this._wakeAcc >= wakeGap) this._wakeAcc = 0;
    for (let i = this.wakeParticles.length - 1; i >= 0; i--) {
      const p = this.wakeParticles[i];
      p.t -= dt;
      p.r += dt * 10;
      if (p.vx) { p.x += p.vx * dt; p.y += p.vy * dt; }
      if (p.t <= 0) {
        this.wakeParticles.splice(i, 1);
        if (this._wakePool.length < 256) this._wakePool.push(p);
      }
    }
  }

  _takeWake() {
    if (this.wakeParticles.length >= this._maxWakes) {
      const old = this.wakeParticles.shift();
      if (this._wakePool.length < 256) this._wakePool.push(old);
    }
    return this._wakePool.pop() || {};
  }

  start() {
    this.running = true;
    // __PROBE__
    const __work = [], __interval = [];
    let __prevTs = 0, __saved = false;
    const loop = (ts) => {
      if (!this.running) return;
      const __w0 = performance.now();
      // 切后台：不推进、不渲染，回前台重新计时（避免 dt 跳变与后台耗电）
      if (this._hidden) {
        this.lastTs = 0;
        requestAnimationFrame(loop);
        return;
      }
      const dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.05) : 0.016;
      this.lastTs = ts;
      // 兜底：个别容器不派发 resize/旋转事件，每 1s 校正一次整窗尺寸
      this._vpT = (this._vpT || 0) + dt;
      if (this._vpT >= 1) {
        this._vpT = 0;
        try { this._resizeViewport(); } catch (e) { /* ignore */ }
      }
      // 世界层还在烘焙：每帧只给 8ms 预算，剩余时间留给菜单/遮罩继续出帧
      if (!this._worldReady) this._pumpBake(5);
      try {
        const prof = this._prof;
        if (prof.on) {
          const now = performance.now();
          prof._frameStart = now;
          prof._last = now;
          prof.acc = {};
        }
        this.update(dt);
        if (prof.on) {
          prof.tUpdate = performance.now() - prof._frameStart;
          prof._last = performance.now();
        }
        this.render();
        if (prof.on) {
          // render 内部的 _profMark 会推进 _last，这里必须从整帧起点计算总时长
          prof.tFrame = performance.now() - prof._frameStart;
          prof.tRender = Math.max(0, prof.tFrame - prof.tUpdate);
          this._profEnd();
        }
      } catch (err) {
        // 诊断：把异常画到屏幕上（console 在本环境不可靠）
        this._drawFatal(err);
        this.running = false;
        return;
      }
      // __PROBE__
      if (!this._worldReady) {
        __work.push(+(performance.now() - __w0).toFixed(2));
        if (__prevTs) __interval.push(+(ts - __prevTs).toFixed(2));
        __prevTs = ts;
      } else if (!__saved) {
        __saved = true;
        try {
          tt.setStorageSync('__frames_half', JSON.stringify({
            work: __work, interval: __interval,
            dpr: this.dpr, renderScale: this.renderScale, viewW: this.viewW, viewH: this.viewH,
          }));
        } catch (e) { /* ignore */ }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    // 菜单首帧出图后再烘焙世界层：首屏不再等海床/水面贴图（首帧 ~0.6s，此前 ~3.6s）
    requestAnimationFrame(() => setTimeout(() => this._ensureWorld(), 0));
  }

  _drawFatal(err) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(20,0,0,0.92)';
    ctx.fillRect(0, 0, this.viewW, 150);
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    const msg = String(err && err.message || err);
    ctx.fillText('FATAL: ' + msg.slice(0, 90), 12, 28);
    const stack = String(err && err.stack || '').split('\n').slice(0, 5);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#ffc0b0';
    stack.forEach((line, i) => {
      ctx.fillText(line.slice(0, 120), 12, 52 + i * 18);
    });
    ctx.restore();
  }

  update(dt) {
    // 组件样张页：独立交互层，只推进自身动画与焦点
    if (this.uikit && this.uikit.active) {
      this.uikit.update(dt);
      if (this.menu) this.menu.time += dt;
      return;
    }
    // 世界层还没烘焙完：只更新菜单，避免访问 this.sea/this.camera
    if (!this._worldReady) { if (this.menu) this.menu.update(dt); return; }
    // 统一转场计时：回菜单 / Boss 入场后（不锁输入）
    if (this._menuTrans) {
      this._menuTrans.t += dt;
      if (this._menuTrans.t >= this._menuTrans.dur) this._menuTrans = null;
    }
    if (this._bossTrans) {
      this._bossTrans.t += dt;
      if (this._bossTrans.t >= this._bossTrans.dur) this._bossTrans = null;
    }
    const rawDt = dt; // 慢动作会缩小 dt；演出计时/HUD 需要真实时间
    if (this._hitstopLock > 0) this._hitstopLock = Math.max(0, this._hitstopLock - dt);
    // 键盘/手柄：放在顿帧早退之前读取，命中顿帧期间按下的冲刺/大招不丢边沿；
    // 非局内/升级面板/暂停期间强制清空，避免暂停或切后台后残留按键。
    if (this.input) {
      const altActive = this.scene === 'game' && !(this.levelup && this.levelup.active) && !this.paused;
      this.input.pollAlt(altActive);
    }
    // 升级选择期间暂停世界（只保留海面呼吸）：优先于命中顿帧，避免顿帧冻结面板动画/入场门槛
    if (this.scene === 'game' && this.levelup && this.levelup.active) {
      this.hitstop = 0;
      this.levelup.update(dt);
      this.seaLife.update(dt * 0.3, this.ship);
      this.sound.update(dt, { storm: 0.18, scene: 'levelup' });
      return;
    }
    // P20-09 暂停：世界完全静止，只保留海面呼吸与压低的音频
    if (this.scene === 'game' && this.paused) {
      this.hitstop = 0;
      if (this.seaLife) this.seaLife.update(dt * 0.3, this.ship);
      if (this.hud) this.hud.update(dt * 0.3);
      this.sound.update(dt, { storm: 0.18, scene: 'levelup' });
      return;
    }
    // Boss 入场演出结束（或被跳过）后，接一段统一节奏转场
    if (this.scene === 'game' && this.hud) {
      const bi = !!this.hud.bossIntro;
      if (bi) this._bossIntroWas = true;
      else if (this._bossIntroWas) {
        this._bossIntroWas = false;
        this._startBossTransition();
      }
    }
    // 面板被外部硬关时，把排队的进化演出补播出来
    if (this.scene === 'game' && this._pendingEvoFx && this._pendingEvoFx.length
      && !(this.levelup && this.levelup.active)) {
      this._flushEvoFx();
    }
    // 顿帧预算窗口按真实帧时间推进（含顿帧帧本身），满 1 秒清零
    {
      const hw = this._hitstopWin || (this._hitstopWin = { t: 0, used: 0 });
      hw.t += dt;
      if (hw.t >= 1) { hw.t -= Math.floor(hw.t); hw.used = 0; }
    }
    // 命中顿帧（P21-17 / 手册 AC-HIT-02「不把走位冻住」）：
    // 只冻结世界模拟，玩家输入→移动、操作轴、武器开火节拍与命中反馈都按真实时间继续走。
    // 联机不冻结，避免本地时钟与权威快照错位。
    const hitstopping = this.scene === 'game' && this.hitstop > 0 && !this.online;
    if (hitstopping) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      // P21-17 集成：连续顿帧最多 6 帧（≤100ms），避免跨预算窗口连成“一卡一卡”
      this._hitstopRun = (this._hitstopRun || 0) + 1;
      if (this._hitstopRun >= 6) this.hitstop = 0;
    } else {
      this._hitstopRun = 0;
    }
    this._lightStopCd = Math.max(0, (this._lightStopCd || 0) - dt);
    if (!hitstopping) this.sea.update(dt);
    if (this.postfx) this.postfx.update(dt);
    this._profMark('sea');
    // 性能分级（路线图 §4）：连续 2 秒平均低于 ~45fps 时自动降一档海面细节
    this._perfT = (this._perfT || 0) + dt;
    this._perfN = (this._perfN || 0) + 1;
    if (this._perfT >= 2) {
      const avg = this._perfT / Math.max(1, this._perfN);
      // 局内 scene 为 'game'（旧代码误写 'play'，导致低端自动降级永不触发）
      if (this.scene === 'game' && !this._lowQuality && avg > 0.022 && this.director.time > 5) {
        this._lowQuality = true;
        this._applyPresentationSettings();
        this.hud.onEvent({ type: 'banner', text: '性能自动降级 · 海面细节降低', color: '#9fe8ff' });
      }
      this._perfT = 0;
      this._perfN = 0;
    }

    // ── 主菜单：只跑海面/水下生物 + 镜头缓慢漂移
    if (this.scene === 'menu') {
      this.menu.update(dt);
      // 大厅「等待 → 对局中」自动进局（转场更连贯，不用再点一次）
      if (this.menu.pendingOnlineStart) {
        this.menu.pendingOnlineStart = false;
        this.startOnline();
        return;
      }
      this.sea.setSurge(1, dt);
      // 镜头停在出生点附近的浅海（水色更亮，能看见海面质感），缓慢漂移
      const sp = this.mapGen.map.spawns[0];
      const t = this.sea.time;
      this.camera.x = sp.x - this.viewW / 2 + Math.sin(t * 0.07) * 170;
      this.camera.y = sp.y - this.viewH / 2 + Math.cos(t * 0.05) * 110;
      this.camera._clamp();
      this.seaLife.update(dt, { x: -99999, y: -99999 });
      this._updateGulls(dt);
      this.sound.setTheme('menu');
      this.sound.update(dt, { storm: 0.08, scene: 'menu' });
      return;
    }

    // ── 撤离结算：背后海面继续呼吸，世界静止
    if (this.scene === 'result') {
      // 客机结算页等待房主重开：room-rematched 到达后直接进新局
      if (this.menu.pendingOnlineStart) {
        this.menu.pendingOnlineStart = false;
        this._settleRun();
        this.startOnline();
        return;
      }
      this.sea.update(dt);
      // 沉船演出在结算页背后继续播：气泡上浮 / 碎木散开 / 船体下潜淡出
      this.vfx.update(dt);
      if (this.postfx) this.postfx.update(dt);
      this.seaLife.update(dt * 0.4, this.ship);
      this.camera.update(dt);
      this.result.update(dt);
      this.hud.update(dt);
      this._updateSfxQueue(dt);
      this._pollResultNotice();
      this.sound.setTheme('result');
      this.sound.update(dt, { storm: 0.1, scene: 'result', win: !!(this._pending && this._pending.win) });
      return;
    }

    // 世界时间（顿帧期间冻结）：转场/慢动作/导演/环境音/道具/经验球只在非顿帧推进
    let phase = null;
    if (!hitstopping) {
      // P20-09 进局转场：统一 0.36s（减少动效 0.12s），按 _fadeDur 递减
      if (this.fade > 0) this.fade = Math.max(0, this.fade - dt / Math.max(0.001, this._fadeDur));

      // 升阶横幅在三选一关闭后才播（避免被面板遮住、计时耗光）
      this._flushStageBanners();

      // 进化慢动作（§5.4 清屏/进化瞬间，时长见 config.evolution.slowmo）
      if (this.slowmo > 0) {
        this.slowmo = Math.max(0, this.slowmo - dt);
        dt *= 0.25;
      }

      this.director.update(dt);
      this._updateSurge(dt);
      this._updateEvoPity();
      this._updatePacing();
      this.telemetry.runTime = this.director.time; // 崩溃/事件自动带局内时间
      phase = this.director.phase;
      // §6.2 浪三档绑节奏曲线：平静→起伏→风暴巨浪，浪推/横摇/泡沫跟着压力走
      // 风暴前锋期给浪档兜底：2:10 起海面明显变险，2:40 缩圈时再升到 2.1
      let waveTarget = phase.wave === undefined ? 1 : phase.wave;
      if (this.stormFrontFired && !this.stormFired) {
        waveTarget = Math.max(waveTarget, CONFIG.run.stormFrontSurge);
      }
      // P21-08 潮涌：海面同步抬浪（可读的“海在跟你一起冲”），低端仍走同一浪档
      if (this.players.some((p) => p && p.surge && p.surge.activeT > 0)) {
        waveTarget = Math.max(waveTarget, 1.62);
      }
      this.sea.setSurge(waveTarget, dt);

      // 2:50 进入撤离倒计时（§5.3 收尾钩）
      if (!this.finished && !(this.mode && this.mode.noEvac) && this.director.time >= CONFIG.run.evacuateAt) {
        this.evacuating = true;
      }
      this._updateEvacAudio();
      if (!this.online && !(this.mode && this.mode.noMapEvents)) this._updateMapEvents(dt);
      this._updateRunTips();
      this._updateShipRuleBanner();

      // 环境音：风暴圈出现后逐步压暗，BOSS 上场再叠一层低频压迫
      const stormK = this.storm
        ? 0.55 + Math.min(1, this.storm.t / 12) * 0.45
        : Math.min(0.5, this.director.time / 150);
      // 动态混音四输入：怪物密度、剩余船体、BOSS 在场/残血、局内时间
      const bossOn = !!(this.boss && this.boss.active);
      const aliveFish = this.fishSchool ? this.fishSchool.aliveCount : 0;
      // 用整局最大预算归一化，而不是当前阶段上限：否则开局 12/12 会被读成"满压力"
      const maxCap = (CONFIG.pressure[CONFIG.pressure.length - 1] || {}).cap || 40;
      const density = Math.min(1, aliveFish / Math.max(1, maxCap));
      let hpRatio = 1;
      for (const p of this.players) {
        if (p.wreck || p.ship.hp <= 0) continue;
        hpRatio = Math.min(hpRatio, p.ship.hp / Math.max(1, p.ship.maxHp));
      }
      this.sound.setTheme(bossOn ? 'boss' : 'game');
      this.sound.update(dt, {
        storm: stormK, scene: 'game', t: this.director.time,
        density, hp: hpRatio, boss: bossOn,
        bossHp: this.boss && this.boss.maxHp ? this.boss.hp / this.boss.maxHp : 1,
      });

      this.mode.beforeUpdate(dt, this);
      this._updateItems(dt);
      this._updateOrbs(dt);
    }

    // 主动大招冷却（发售路线图 §0）：暂停/升级期间不扣；顿帧期间按真实时间继续走，
    // 避免连续命中把技能读条/可用节奏拖慢（P21-17 连续技能节拍稳定）。
    for (const p of this.players) {
      if (!p.skill) continue;
      p.skill.cd = Math.max(0, p.skill.cd - dt);
      p.skill.castT = Math.max(0, p.skill.castT - dt);
    }
    for (const p of this.players) {
      if (p.wreck || p.ship.hp <= 0) continue;
      // 操作轴：冲刺位移写进 Ship，蓄力期间降低航速（风险）；不蓄力时倍率为 1，不影响既有平衡
      // 定海锚期间禁用冲刺/蓄力动作，保证「定船」规则不被动作轴绕过
      if (p.buffs.moor > 0) { p.ship.dashT = 0; p.ship.ramming = 0; }
      if (p.actions && p.buffs.moor <= 0) p.actions.update(dt, this, p);
      // 暗流锚：冲刺结束在落点留下聚鱼暗流（高度/冲刺中不重复生成，只在结束帧触发）
      const wasDash = p._dashPrev || 0;
      if (wasDash > 0 && p.ship.dashT <= 0) this._spawnUndertow(p, p.ship.x, p.ship.y);
      p._dashPrev = p.ship.dashT;
      const surgeSpeed = (p.surge && p.surge.activeT > 0) ? (1 + ((CONFIG.surge && CONFIG.surge.speedBonus) || 0)) : 1;
      const spd = p.speedMul * (p.buffs.sail > 0 ? 1 + CONFIG.items.sailSpeed : 1)
        * (p.actions ? p.actions.speedMul() : 1) * surgeSpeed * (1 + hullModSpeedBonus(p));
      // 定海锚：生效期间锁住输入（船只被钉住），船只仍走同一套碰撞/浪推逻辑
      const inp = p.buffs.moor > 0 ? { active: false, dx: 0, dy: 0, mag: 0 } : this.input.channel(p.id);
      p.ship.update(dt, inp, this.sea, this.mapGen.map, p.buffs.moor > 0 ? 0 : spd);
      if (p.ship.hp <= 0 && p.ship._killedByPoison) { p.lastCause = 'poison'; p.lastKind = 'poison'; }
      // 联机：武器由主机 PvpSim 的 arsenal 统一结算，本地不再跑假弹道
      if (!this.online) {
        p.cannon.update(dt, this.fishSchool.fishes, this.events);
        p.lightning.update(dt, this.fishSchool.fishes, this.events, this.fishSchool.fishes);
        p.dolphin.update(dt, this.fishSchool.fishes, this.events);
        p.whirlpool.update(dt, this.fishSchool.fishes, this.events);
        p.charge.update(dt, this.fishSchool.fishes, this.events);
        p.frost.update(dt, this.fishSchool.fishes, this.events);
        p.tentacle.update(dt, this.fishSchool.fishes, this.events);
        p.mine.update(dt, this.fishSchool.fishes, this.events);
        p.beacon.update(dt, this.fishSchool.fishes, this.events);
        p.ballista.update(dt, this.fishSchool.fishes, this.events);
        p.whalesong.update(dt, this.fishSchool.fishes, this.events);
        p.trawl.update(dt, this.fishSchool.fishes, this.events);
        p.depthcharge.update(dt, this.fishSchool.fishes, this.events);
        p.whaleoil.update(dt, this.fishSchool.fishes, this.events);
        p.cleaver.update(dt, this.fishSchool.fishes, this.events);
        p.tether.update(dt, this.fishSchool.fishes, this.events);
        p.ricochet.update(dt, this.fishSchool.fishes, this.events);
      }
      // 局内成长：等级/破浪龙骨到线 → 升阶（外观 + 碰撞半径 + 横幅反馈）
      this._updateShipStage(p);
    }
    this.fx.update(dt);
    this.vfx.update(dt);

    // 世界模拟（顿帧期间冻结）：鱼群/状态/BOSS/地形/事件/镜头跟随/尾迹
    if (!hitstopping) {
    // 跳浪落地：范围伤害 + 震飞鱼群（§6.2 落怪堆高光）
      this._updateJumpLandings(dt);
      this._profMark('entity');

      const alive = this.players.filter((p) => !p.wreck && p.ship.hp > 0).map((p) => p.ship);
      for (const p of this.players) {
        p.ship.ramLevel = p.weapons.ram || 0;
        p.ship.barnacleLevel = p.weapons.barnacle || 0;
      }
      const phaseParams = this.mode.tunePhase(phase);
      phaseParams.stage = Math.max(0, CONFIG.pressure.indexOf(phase));
      // 声饵铃：范围内鱼群本帧改扑声饵（由 fish.js 读取）
      phaseParams.decoy = this.activeDecoy;
      this.fishSchool.update(dt, alive, this.camera, this.camera.viewW, this.camera.viewH, this.events, phaseParams);
      // 灯笼在鱼群移动后拉拽，聚怪才读得出来
      for (const p of this.players) {
        if (!p.wreck && p.ship.hp > 0) p.lantern.update(dt, this.fishSchool.fishes, this.events);
      }
      // 缚潮索也在鱼群移动后执行：把被系留的鱼真正拖回船侧并扫出拖撞
      for (const p of this.players) {
        if (!p.wreck && p.ship.hp > 0) p.tether.lateUpdate(dt, this.fishSchool.fishes, this.events);
      }
      // 状态协同结算：燃烧跳伤 / 湿身导电 / 冻结 / 油污区（在鱼群移动后，世界坐标已更新）
      statusSystem.update(dt, this.fishSchool.fishes, this.events);
      updateShipRules(dt, this);
      // P21-03：船体改造结算（在鱼群/状态之后，对应当帧位置；联机权威局由 PvpSim 统一结算）
      if (!this.online) updateHullMods(dt, this);
      const sharkTarget = this._sharkTarget(alive);
      if (sharkTarget && !(this.mode && this.mode.noShark)) this.shark.update(dt, sharkTarget, this.events, phaseParams.stage);
      if (this.shark.pendingShake > 0) {
        this.camera.addShake(this.shark.pendingShake);
        this.shark.pendingShake = 0;
      }

      // 第六步收尾勾：2:50 深海巨兽在安全圈中心上涌
      if (this.boss && !this._bossWarned && !(this.mode && this.mode.noTimeout) && this.director.time >= CONFIG.boss.at - 8) {
        this._bossWarned = true;
        // 登场前 8 秒的"水下闷响"：给一记低频预告，让玩家有时间收拢；正式登场仍由 bossRise 发声
        if (this.sound) this.sound.play('bossSummon');
        // 触觉预警：与闷响同一帧给一次中等短震（设置可关，无 tt 环境自动跳过）
        if (this.settings.vibrate) this.platform.vibrate('medium');
        // 新手局额外给出“可以不打”的退路：撤离只看撑到 3:00，不要求击杀 BOSS
        const runAway = this.onboarding && this.onboarding.novice ? ' · 打不过就绕圈跑，撑到 3:00 撤离' : '';
        this.hud.onEvent({ type: 'banner', text: `水下传来闷响 · ${this.boss.bossName}正在上涌${runAway}`, color: '#ffb48a', long: true });
      }
      if (this.boss) {
        const anchor = this.storm
          ? { x: this.storm.cx, y: this.storm.cy }
          : { x: this.mapGen.map.center.x, y: this.mapGen.map.center.y };
        // 联机 PvP 2.0：BOSS 由主机 PvpSim 单独生成/同步，本地不再刷第二只
        if (!this.online) this.boss.update(dt, alive, this.events, this.director.time, anchor);
        this._updateBossHurt(dt);
        if (this.boss.pendingShake > 0) {
          // 低特效/降低震动统一收敛 BOSS 事件震屏，避免绕过设置
          const s = this.settings || {};
          const psc = s.reduceShake ? 0 : (s.reduceFx ? 0.35 : 1);
          if (psc > 0) this.camera.addShake(this.boss.pendingShake * psc);
          this.boss.pendingShake = 0;
        }
        this._updateBossBarAudio();
      }

      const cameraTarget = this.mode.cameraTarget(this);
      this.seaLife.update(dt, cameraTarget);
      // 逐图机制：冰漂移/碎冰、渔屋燃烧、残骸挡弹与打捞、裂谷吸力与落石
      // 放在鱼群/炮弹更新之后，机制对当帧位置生效；事件随后统一结算
      if (!(this.mode && this.mode.noBiome)) updateBiome(this, dt);
      // 局内随机事件：到点浮出、停留交互、风暴眼持续结算（不暂停、不弹窗）
      if (this.runEvents && !(this.mode && this.mode.noRunEvents)) this.runEvents.update(dt, this);
      // P19-05 五海必见奇观：与异象同局并行；联机 PvP / BossRush(noRunEvents) 不叠加
      if (this.spectacle && !this.online && !(this.mode && this.mode.noRunEvents)) this.spectacle.update(dt, this);
      if (this.contractBoard && this.contractBoard.update) this.contractBoard.update(dt, this);
      this._updateGulls(dt);
      this.camera.update(dt);
      this.camera.follow(dt, cameraTarget);
      this._updateCine(dt);
      updateBossShows(this, dt);

      // 船尾迹与船头白沫（两艘船共用同一粒子系统）
      this._updateWakes(dt);
      this._profMark('ai');
    } else if (this.camera) {
      // 顿帧只保留镜头余震/后坐衰减（原行为），不做跟随
      this.camera.update(dt * 0.35);
    }

    // 事件 → 团队击杀 / 玩家个人经验与死因
    for (const e of this.events) {
      const p = this.players[e.playerId ?? 0] || this.players[0];
      // P21-08：击杀先累计潮涌计量（同一帧触发潮涌时清场伤害也在本循环结算）
      if (e.type === 'kill' && p && !p.wreck) this._surgeOnKill(p, e);
      // DPS 曲线：按 10s 桶累计玩家造成的伤害（结算页画折线，不参与任何战斗结算）
      if ((e.type === 'hit' || e.type === 'kill') && e.damage > 0 && this._dpsBuckets) {
        const bi = Math.max(0, Math.min(this._dpsBuckets.length - 1, Math.floor(this.director.time / 10)));
        this._dpsBuckets[bi] += e.damage;
      }
      if (e.type === 'kill') {
        this.director.totalKills++;
        p.kills++;
        // 不再原地加经验：怪死在哪儿，荧光就掉在哪儿，玩家要去捡
        this._dropXp(e);
        // §8.3 精英鱼：30% 掉落一件随机道具；击杀给震屏反馈（§5.4）
        if (e.kind === 'elite') {
          this._eliteKill(e);
          if (lrand() < 0.3) this._dropEliteLoot(e.x, e.y);
        }
        this._applyHitFeel(e);
      } else if (e.type === 'hit') {
        this._applyHitFeel(e);
      } else if (e.type === 'cannon') {
        // 开火震感：舰炮齐射时镜头轻推一下（进化炮/潮涌更明显），不遮挡视野
        const cp = this.players[e.playerId ?? 0];
        if (cp && !cp.wreck) {
          const evo = !!(cp.cannon && cp.cannon.evolved);
          const surge = !!(cp.surge && cp.surge.activeT > 0);
          const cam = CONFIG.camera;
          this.camera.addShake((evo ? cam.fireShakeEvo : cam.fireShake) * (surge ? 1.35 : 1));
          this.camera.punch((evo ? cam.firePunchEvo : cam.firePunch) * (surge ? 1.3 : 1));
          // 后坐方向：齐射向两舷，取船头朝向做一个很轻的整体回推
          this.camera.addKick(-Math.cos(cp.ship.angle), -Math.sin(cp.ship.angle), (evo ? 1.8 : 1.0) * (surge ? 1.25 : 1));
          // 炮口：起手收束 → 齐射爆发 + 硝烟（每舷一套；潮涌时带贴浪水线）
          this.vfx.fire(e.x, e.y, cp.ship.angle, { evo, surge });
        }
      } else if (e.type === 'charge') {
        const cp = this.players[e.playerId ?? 0];
        if (cp && !cp.wreck) this.vfx.dash(e.x, e.y, cp.ship.angle);
      } else if (e.type === 'causeTag' && e.source) {
        // 持续伤害（BOSS 火区等）逐帧声明归属，保证死亡原因与结算说明一致
        p.lastCause = e.source;
        p.lastMoveName = e.bossMoveName || null;
        p.lastBossMove = e.bossMove || null;
        p.lastBossType = e.bossType || null;
        p.lastEliteAffix = e.eliteAffix || null;
        if (p.id === 0) {
          this.lastCause = e.source;
          this.lastMoveName = p.lastMoveName;
          this.lastBossMove = p.lastBossMove;
          this.lastBossType = p.lastBossType;
          this.lastEliteAffix = p.lastEliteAffix;
        }
      } else if (e.type === 'shipHit' && e.source) {
        // 船体受击给一记中等震动（比命中鱼更"疼"，但不至于每帧震）
        if (p.id === 0 && this.settings.vibrate) this.platform.vibrate('medium');
        p.lastCause = e.source;
        p.lastKind = e.kind || null;
        p.lastSummoned = !!e.summoned;
        p.lastMoveName = e.bossMoveName || null;
        p.lastBossMove = e.bossMove || null;
        p.lastBossType = e.bossType || null;
        p.lastEliteAffix = e.eliteAffix || null;
        if (p.id === 0) {
          this.lastCause = e.source;
          this.lastMoveName = p.lastMoveName;
          this.lastBossMove = p.lastBossMove;
          this.lastBossType = p.lastBossType;
          this.lastEliteAffix = p.lastEliteAffix;
        }
        // 船体受击：水花 + 木屑 + 火花分层（伤害越高越重），让"挨了一下"有实体感
        if (!p.wreck) {
          const sc = Math.min(1.5, 0.55 + (e.damage || 0) / 45);
          const hf = FEEL.hit;
          const dtier = (e.damage || 0) >= 12 ? 2 : (e.damage || 0) >= 6 ? 1 : 0;
          // 受击方向：优先用来源坐标 sx/sy；旧事件没有来源时退回“来向 = 航速反方向”
          const sx = e.sx !== undefined ? e.sx : e.x;
          const sy = e.sy !== undefined ? e.sy : e.y;
          const offX = p.ship.x - sx, offY = p.ship.y - sy;
          const dir = (offX * offX + offY * offY > 16)
            ? Math.atan2(offY, offX)
            : Math.atan2(-(p.ship.vy || 0), -(p.ship.vx || 0));
          this.vfx.shipImpact(p.ship.x, p.ship.y, dir, sc);
          p.ship.hitDir = dir;
          p.ship.hitShake = Math.max(p.ship.hitShake || 0, 0.55 + 0.25 * dtier);
          // 船体受击位移 + 惯性：沿受击方向推，伤害越高越远，上限 22px/s，不打断走位
          const imp = hf.shipImpulse[dtier] || 0;
          if (imp > 0) {
            const cap = hf.shipImpulseMax;
            p.ship.vx = Math.max(-cap, Math.min(cap, (p.ship.vx || 0) + Math.cos(dir) * imp));
            p.ship.vy = Math.max(-cap, Math.min(cap, (p.ship.vy || 0) + Math.sin(dir) * imp));
          }
        }
        // 抗爆发（附三§2）：寒潮护体按等级减免伤害。伤害已在 fish/boss/shark 内结算，
        // 这里按比例返还，等价于减伤；只对持有寒潮领域的船生效。
        const wf = CONFIG.weapons.frost;
        const fl = (p.weapons && p.weapons.frost) || 0;
        if (e.damage > 0 && fl > 0 && p.ship.hp > 0) {
          const k = Math.min(0.3, (wf.guard[fl - 1] || 0) + (p.frost && p.frost.evolved ? wf.guardEvo : 0));
          if (k > 0) p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + e.damage * k);
        }
        // 新手护航：仅玩家主动开始的前 3 局、且在前 40 秒内生效。
        // 非致命伤返还一部分；第一次致命伤留 1 血 + 1 秒免伤，避免首局一开场就被打崩。
        const relief = this.onboarding ? this.onboarding.damageRelief(this.director.time) : 0;
        if (relief > 0 && e.damage > 0 && !p.wreck) {
          if (p.ship.hp > 0) {
            p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + e.damage * CONFIG.ship.dmgTaken * relief);
          } else if (!p._noviceSaved) {
            p._noviceSaved = true;
            p.ship.hp = Math.max(1, p.ship.maxHp * 0.1);
            p.ship.invincible = Math.max(p.ship.invincible || 0, 1);
            p.ship.poison = 0;
            p.ship.shock = 0;
            this.hud.onEvent({ type: 'banner', text: '新手护航 · 船体撑住了，先撤开', color: '#9fe8cf' });
          }
        }
        // 首局死里逃生：血量第一次掉到 30% 以下时给一次短暂无敌 + 少量回血，
        // 让前十分钟至少有一次“差点沉了”的记忆，但不白送通关。
        if (!p.wreck && p.ship.hp > 0 && this.onboarding && this.onboarding.closeCall(p)) {
          p.ship.hp = Math.max(p.ship.hp, p.ship.maxHp * 0.38);
          p.ship.invincible = Math.max(p.ship.invincible || 0, 1.2);
          p.ship.poison = 0;
          p.ship.shock = 0;
          this.hud.onEvent({ type: 'banner', text: '死里逃生 · 船体只剩一层，先拉满舵撤开', color: '#ff9f7a', long: true });
        }
        // P21-03：反震护舷——受击反制（有冷却；只在本船还活着时反震周围鱼群）
        if (!p.wreck && p.ship.hp > 0) onShipHit(p, this, e);
        // 真实致命伤：记下“还差多少血”（负血量绝对值），供失败结算复盘
        if (p.ship.hp <= 0 && !p.wreck) p._fatalGap = Math.max(1, Math.round(-p.ship.hp));
      } else if (e.type === 'bossKill') {
        this.bossKilled = true;
        this._bossSeg = 0;
        // P19-07 击杀高潮：五海域各自镜头/音效/舞台收束；撤离倒计时期间不慢动作不压屏
        this._bossKillClimax(e);
      } else if (e.type === 'bossSummon') {
        // 沉船母巢召唤：直接吐进鱼群，受场上数量预算约束（路线图 §4 同屏 ≤60）
        const cap = CONFIG.bossNest.summonCap;
        if (this.fishSchool.aliveCount < cap) {
          const n = Math.min(e.count || 3, cap - this.fishSchool.aliveCount);
          for (let i = 0; i < n; i++) {
            const a = this.eventRand() * Math.PI * 2;
            const d = 70 + this.eventRand() * 90;
            const nf = this.fishSchool._makeKind(
              e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, e.kind || 'herring', 4
            );
            nf.fromNest = true;
            this.fishSchool.fishes.push(nf);
          }
          this.vfx.splash(e.x, e.y, 0.55);
          this.vfx.shock(e.x, e.y, 58, null, 0.45);
        }
      } else if (e.type === 'bossRise') {
        this._bossSeg = 4;   // 新 BOSS / 二次上涌：血条分段重新计数
        // 五海域专属：把绰号 / 环境提示 / 本图色一并交给 HUD 的登场演出
        const def = this.boss && this.boss.def;
        if (def) {
          e.epithet = def.epithet || '';
          e.cue = def.cue || '';
          e.color = def.color || '';
        }
        this._bossEntrance(e);
        this._bossIntroWas = true; // P20-09：入场演出结束/跳过后接统一节奏转场
        // 上涌慢动作同样受降级：降低震动/特效时压短或取消，不打断 3 分钟节奏
        const s = this.settings || {};
        const slow = s.reduceShake ? 0 : (s.reduceFx ? 0.08 : 0.22);
        if (slow > 0) this.slowmo = Math.max(this.slowmo || 0, slow);
        if (this.settings && this.settings.vibrate) this.platform.vibrate(s.reduceShake || s.reduceFx ? 'medium' : 'heavy');
      } else if (e.type === 'bossRage') {
        // 二阶段转场：规则层信号（招式池切换）+ 本图镜头/音效/舞台回应；不慢动作、不锁输入
        this._bossPhase(e);
      } else if (e.type === 'eliteSpawn') {
        // 精英入场：落点水花 + 贴水面泡沫环，让玩家先看见再决定打/绕
        this._eliteEntry(e.x, e.y, e.affix);
        this.vfx.shock(e.x, e.y, 96, null, 0.5);
        this.vfx.splash(e.x, e.y, 1.0);
      } else if (e.type === 'eliteTell') {
        // 精英词缀蓄力：贴水面的短环（可见预警，不遮挡弹道）
        this.vfx.shock(e.x, e.y, e.radius || 72, e.color || null, 0.4);
      } else if (e.type === 'eliteSplit') {
        this.vfx.shock(e.x, e.y, e.radius || 60, e.color || null, 0.45);
      } else if (e.type === 'mineBoom') {
        // 水雷爆炸：近处震屏 + 暖橙爆点，远处不刷屏
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 620) {
          this.camera.addShake(4);
          this.vfx.boom(e.x, e.y, 1.15, e.branch ? 'mineBranch' : 'mine');
        }
      } else if (e.type === 'mineThrow') {
        // 迎潮猎雷：抛雷落点水环，和船尾滑雷区分
        if (p && Math.hypot(e.tx - p.ship.x, e.ty - p.ship.y) < 620) {
          this.vfx.shock(e.tx, e.ty, 34, null, 0.32);
        }
      } else if (e.type === 'ballistaRoot') {
        // 猎首重弩钉身：目标脚下收紧一圈锚环
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 620) {
          this.vfx.shock(e.x, e.y, 40, null, 0.36);
        }
      } else if (e.type === 'pufferBoom') {
        // 河豚爆炸：更绿更"生物"的爆点；近处强震屏，做成一瞬间的高危事件
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 520) {
          this.camera.addShake(7);
          this._applyHitstop(0.05);
          this.vfx.boom(e.x, e.y, 1.3, 'poison');
        }
      } else if (e.type === 'eelZap') {
        // 电鳗命中：水面被电得炸起细碎水花，提示"被电麻了"
        this.vfx.zap(e.x2, e.y2, 'electric');
      } else if (e.type === 'poison') {
        // 毒刺鱼/毒棘精英命中：船周爆开一小团绿雾，中毒瞬间有回执并记入死因
        this.vfx.boom(e.x, e.y, 0.7, 'poison');
        if (e.source === 'elite') {
          p.lastCause = 'elite';
          p.lastKind = 'elite';
          p.lastEliteAffix = e.affix || null;
          if (p.id === 0) { this.lastCause = 'elite'; this.lastEliteAffix = p.lastEliteAffix; }
        }
      } else if (e.type === 'pufferDefuse') {
        // 鲸歌吹灭河豚引信：贴水面的泡沫环，读成"这只河豚暂时哑火"
        this.vfx.shock(e.x, e.y, 46, null, 0.4);
      } else if (e.type === 'pierce') {
        // 船首弩/猎首重弩穿甲：木屑/硬壳碎块被打穿，说明"这一箭打对了"
        this.vfx.pierce(e.x, e.y);
      } else if (e.type === 'depthBoom') {
        // 深水炸弹落海：陡直水柱 + 双环；近处给震屏，和普通水雷爆点区分
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 720) {
          this.camera.addShake(e.evolved ? 6 : 5);
          this._applyHitstop(0.035);
        }
        this.vfx.depthBoom(e.x, e.y, e.radius || 120, !!e.evolved);
      } else if (e.type === 'netSnag') {
        // 拖网兜到鱼：湿网抖动 + 水珠，和炮火命中区分
        this.vfx.netSnag(e.x, e.y, !!e.evolved, e.count || 1);
      } else if (e.type === 'oilSpray') {
        // 鲸油喷筒：前锥油雾与油珠，读成「这片被浇了油」
        this.vfx.oilSpray(e.x, e.y, e.angle, e.range, e.half, !!e.evolved);
      } else if (e.type === 'hullmod') {
        // P21-03：选到船体改造——船上立刻长出构件，短横幅点明改造名
        if (p && p.ship && !p.wreck) {
          const col = (HULL_MODS[e.modId] || {}).color || '#8fe8ff';
          if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, 110, null, 0.45);
          if (this.hud) this.hud.onEvent({ type: 'banner', text: `船体改造 · ${e.name || '新部件'}`, color: col });
        }
      } else if (e.type === 'hullPulse') {
        if (p && p.ship && !p.wreck) {
          if (this.vfx && this.vfx.shock && (e.kind === 'anchor' || e.kind === 'counter' || e.kind === 'launch')) {
            this.vfx.shock(e.x, e.y, e.r || 120, null, 0.42);
          }
          if (this.camera && (e.kind === 'anchor' || e.kind === 'counter' || e.kind === 'launch')) {
            this.camera.addShake(e.kind === 'launch' ? 4 : 3);
          }
        }
      } else if (e.type === 'dolphinLaunch') {
        if (p && p.ship && !p.wreck && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 520) {
          if (this.vfx && this.vfx.splash) this.vfx.splash(e.x, e.y, 0.35);
        }
      } else if (e.type === 'cleaverSlash') {
        // 斩浪斧：前弧/环斩残影 + 重斩震屏
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          if (e.heavy) this.camera.addShake(3.2);
          this.vfx.cleaverSlash(e.x, e.y, e.angle, e.range, e.arc, !!e.heavy, !!e.evolved, !!e.dash);
        }
      } else if (e.type === 'tetherBind') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) this.vfx.tetherBind(e.sx, e.sy, e.x, e.y, !!e.evolved);
      } else if (e.type === 'tetherSlam') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) this.vfx.tetherSlam(e.x, e.y, !!e.evolved, !!e.dash);
      } else if (e.type === 'ricochetThrow') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) this.vfx.ricochetThrow(e.x, e.y, e.tx, e.ty, !!e.evolved);
      } else if (e.type === 'ricochetHit') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) this.vfx.ricochetHit(e.x, e.y, !!e.evolved, e.bounce || 0);
      } else if (e.type === 'markBurst') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          if ((e.depth || 1) >= 2) this.camera.addShake(2.4);
          this.vfx.markBurst(e.x, e.y, e.radius || 80, !!e.evolved);
        }
      }
      // 事件 → 音效（限频逻辑在 Sound 内部，怪海不会糊成噪音）
      this._soundEvent(e);
      if (this.mode && this.mode.onEvent) this.mode.onEvent(e, this);
    }
    // 深海腐蚀：55s 起持续掉血并逐秒衰减；反制：2:00 船体自修/补给抬血线，无敌帧可暂停结算；
    // 腐蚀同样不会直接击沉（最低留 1 点船体），避免无可躲避的全局伤害成为死因。
    const at = CONFIG.ship.attrition;
    if (!hitstopping && at && !(this.mode && this.mode.noAttrition) && this.director.time >= at.from) {
      if (!this._attritionWarned) {
        this._attritionWarned = true;
        this.hud.onEvent({ type: 'banner', text: '深海腐蚀 · 船体持续受损，2:00 自修与补给要留到中段（不会直接击沉）', color: '#ff9a8a' });
      }
      const k = at.dps * (1 + Math.max(0, this.director.time - at.from) / 60 * (at.ramp || 0));
      for (const p of this.players) {
        if (p.wreck || p.ship.hp <= 0) continue;
        if (p.ship.invincible > 0 || p.ship.airborne > 0) continue;
        p.ship.hp = Math.max(1, p.ship.hp - k * dt);
      }
    }
    this.mode.syncWrecks(this);
    // 沉船瞬时演出：双人局沉船不立刻结算，玩家留在场上时也能看到碎裂/气泡
    for (const p of this.players) {
      if (!p.ship) continue;
      const sunk = p.wreck || p.ship.hp <= 0;
      if (sunk && !p._sinkFx) {
        p._sinkFx = true;
        if (p.actions) p.actions.cancelAll();
        this.vfx.sink(p.ship.x, p.ship.y, p.ship.angle || 0, 1.1);
      } else if (!sunk) {
        p._sinkFx = false;
      }
    }
    this._updateGhostRevives();
    // 开局补给：第 6 秒送一次升级三选一（固定卡牌教学），避免前三四十秒只有数值、没有"变强"瞬间
    if (!this.online && !this._openingCard && this.director.time >= 6) {
      this._openingCard = true;
      for (const q of this.players) {
        if (q.wreck) continue;
        q.level++;
        q.nextXp = this._xpForLevel(q.level);
        const supplyPicks = (CONFIG.progression.picksPerLevel || 1);
        q.pendingLevels += supplyPicks;
        q._openingSupplyPicks = (q._openingSupplyPicks || 0) + supplyPicks;
      }
      // 三选一面板紧接着打开，横幅会被面板压住、选完才浮现，反而像"选完才提示"
      // 这里不再排队横幅：面板标题与卡面本身已经足够说明"先选一张"
    }
    this.director.level = Math.max(...this.players.map((p) => p.level));
    this._pendingLevels = this.players[0].pendingLevels;
    const upgradePlayer = this.players.find((p) => p.pendingLevels > 0 && !p.wreck);
    if (!this.online && upgradePlayer && !this.levelup.active) {
      this._openChoices(upgradePlayer);
    } else if (!this.online && !upgradePlayer && !this.levelup.active) {
      const pityP = this.players.find((p) => p._evoPityPending && !p.wreck && this._evolvedCount(p) === 0);
      if (pityP) this._openChoices(pityP, { source: 'pity' });
    }
    this._updateLastStand();
    for (const e of this.events) this.hud.onEvent(e);
    this.events.length = 0;
    this.hud.update(hitstopping ? dt * 0.6 : dt, rawDt);
    this._profMark('hud');

    // 联机局：权威会话一结束就进结算，不等本地 3 分钟计时
    if (this.onlineSession && !this.finished) {
      const view = this.onlineSession.getView();
      if (view && view.ended) {
        const win = view.mode === 'coop' ? !!view.teamWin : view.winner === this.onlineSession.selfId;
        this._finishRun(win);
      }
    }
    // 单人船沉即失败；双人仅双沉失败。撑到 3:00 均为团队撤离
    if (!this.finished) {
      // 联机 PvP 2.0 是 4:00，不能沿用单机 3:00 超时
      const timeout = !this.online && !(this.mode && this.mode.noTimeout) && this.director.time >= CONFIG.run.duration;
      if (this.mode.isDefeated(this)) this._finishRun(false);
      else if (timeout) this._finishRun(true);
    }
  }

  // 事件 → 音效（Sound 内部限频，这里只做映射表）
  _soundEvent(e) {
    switch (e.type) {
      case 'kill': this.sound.play('kill'); break;
      case 'hit':
        this.sound.play('hit', { src: e.src });
        // 暴击在普通命中之上叠一记短促高音确认（不同音源，限频由 Sound 内部处理）
        if (e.crit) this.sound.play('kill');
        break;
      case 'shipHit': this.sound.play('hurt', { damage: e.damage }); break;
      case 'xp': this.sound.play('xp'); break;
      case 'item': if (!e.silent) this.sound.play('item'); break;
      case 'evolve': this.sound.play('evolve', { weapon: e.kind, kind: e.kind, branch: e.evoVariant === 'branch' }); break;
      case 'hullmod': this.sound.play('hullmod'); break;
      case 'hullPulse': if (e.kind === 'launch' || e.kind === 'anchor' || e.kind === 'counter') this.sound.play('hullPulse', { kind: e.kind }); break;
      case 'dolphinLaunch': this.sound.play('dolphinLaunch'); break;
      case 'cannon': this.sound.play('cannon', { branch: !!e.branch }); break;
      case 'netSnag': this.sound.play('net'); break;
      case 'depthLaunch': this.sound.play('depthDrop'); break;
      case 'depthBoom': this.sound.play('depthBoom'); break;
      case 'oilSpray': this.sound.play('oil'); break;
      case 'cleaverSlash': this.sound.play('cleaver'); break;
      case 'tetherBind': this.sound.play('tether'); break;
      case 'ricochetThrow': this.sound.play('ricochet'); break;
      case 'markBurst': this.sound.play('markBurst'); break;
      case 'jumpSlam': this.sound.play('jump'); break;
      case 'bossKill':
        this.sound.play(BOSS_SHOW_SPECS[e.bossType] ? `bossKill_${e.bossType}` : 'bossDead');
        break;
      case 'bossRise':
        this.sound.play(BOSS_SHOW_SPECS[e.bossType] ? `bossRise_${e.bossType}` : 'bossRise');
        break;
      case 'bossRage':
        this.sound.play(BOSS_SHOW_SPECS[e.bossType] ? `bossPhase_${e.bossType}` : 'bossRage');
        break;
      case 'bossSummon': this.sound.play('bossSummon'); break;
      case 'bossTelegraph': this.sound.play('bossTell'); break;
      case 'bossSweep': this.sound.play('bossSweep'); break;
      case 'eliteTell': this.sound.play('bossSummon'); break;
      default: break;
    }
  }

  // ── P21-08 连杀潮涌（Tide Surge）：2.8s 内连杀累积，10 杀触发 3.8s 强化 ──
  // 设计成“主动冲进鱼群”的收益：不挂机、不自动清屏、不无敌、不控 BOSS/精英；
  // 每局最多 3 次，结束有退潮冷却，避免全程常驻或成为唯一获胜方式。
  _updateSurge(dt) {
    const cfg = CONFIG.surge || {};
    for (const p of this.players) {
      if (!p) continue;
      if (!p.surge) {
        p.surge = { meter: 0, comboT: 0, activeT: 0, cd: 0, count: 0, best: 0, total: 0, active: false, lastAt: null, peakMeter: 0 };
      }
      const s = p.surge;
      if (s.cd > 0) s.cd = Math.max(0, s.cd - dt);
      if (s.activeT > 0) {
        s.activeT = Math.max(0, s.activeT - dt);
        if (s.activeT <= 0) this._endSurge(p);
      } else if (s.comboT > 0) {
        s.comboT = Math.max(0, s.comboT - dt);
        if (s.comboT <= 0) { s.meter = 0; s.peakMeter = 0; }
      }
      s.active = s.activeT > 0;
      if (p.ship) {
        p.ship.surgeT = s.activeT;
        p.ship.surgeMax = cfg.duration || 3.8;
      }
    }
  }

  _surgeThreshold(s, p = null) {
    const cfg = CONFIG.surge || {};
    const delta = p ? (p._surgeThresholdDelta || 0) : 0;
    return Math.max(4, (cfg.threshold || 10) + Math.max(0, (s && s.count) || 0) * (cfg.thresholdStep || 0) + delta);
  }

  _surgeMax(p = null) {
    const cfg = CONFIG.surge || {};
    const delta = p ? (p._surgeMaxDelta || 0) : 0;
    return Math.max(1, (cfg.maxPerRun || 3) + delta);
  }

  _surgeOnKill(p, e) {
    if (!p || p.wreck) return;
    const cfg = CONFIG.surge || {};
    const maxN = this._surgeMax(p);
    const s = p.surge;
    if (!s) return;
    if (this.director && this.director.time < (cfg.minTime || 8)) return;
    if (s.count >= maxN || s.cd > 0 || s.activeT > 0) return;
    const th = this._surgeThreshold(s, p);
    const gain = e && e.kind === 'elite' ? 2 : 1;
    s.meter = Math.min(th, s.meter + gain);
    s.comboT = cfg.window || 2.8;
    s.peakMeter = Math.max(s.peakMeter || 0, s.meter);
    if (s.meter >= th) this._activateSurge(p);
  }

  _activateSurge(p) {
    const cfg = CONFIG.surge || {};
    const s = p.surge;
    if (!s) return;
    s.count += 1;
    s.total += 1;
    s.activeT = cfg.duration || 3.8;
    s.active = true;
    s.meter = 0;
    s.comboT = 0;
    s.peakMeter = 0;
    s.best = Math.max(s.best || 0, s.count);
    if (p.ship) {
      p.ship.surgeT = s.activeT;
      p.ship.surgeMax = cfg.duration || 3.8;
    }
    s.lastAt = +(this.director ? this.director.time : 0).toFixed(2);
    this.telemetry.event('run_surge', {
      t: s.lastAt, count: s.count, level: p.level,
      kills: this.director ? this.director.totalKills : 0,
      hp: p.ship ? Math.round(p.ship.hp) : 0,
    });
    if (this.sound) this.sound.play('surgeStart');
    if (this.camera) {
      this.camera.addShake(cfg.shake || 4.5);
      if (this.camera.punch) this.camera.punch(0.025);
    }
    if (this.settings && this.settings.vibrate) this.platform.vibrate('light');
    this._applyHitstop(cfg.hitstop || 0.05);
    const sx = p.ship ? p.ship.x : 0, sy = p.ship ? p.ship.y : 0;
    if (this.vfx && this.vfx.surgeStart) this.vfx.surgeStart(sx, sy, cfg.clearRadius || 150);
    // 触发瞬间的短促清场水波：只伤/推普通鱼，精英与 BOSS 不吃硬控也不被无限打断
    const R = cfg.clearRadius || 150;
    const dmg = cfg.clearDamage || 52;
    const knock = cfg.clearKnock || 26;
    if (this.fishSchool && this.fishSchool.fishes) {
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - sx, dy = f.y - sy;
        const rr = R + (f.radius || 8);
        if (dx * dx + dy * dy > rr * rr) continue;
        const heavy = !!(f.elite || f.kind === 'elite');
        const d = heavy ? dmg * 0.35 : dmg;
        f.hp -= d;
        f.hitFlash = 1;
        if (!heavy && !f.knockImmune) {
          const dd = Math.hypot(dx, dy) || 1;
          f.x += (dx / dd) * knock;
          f.y += (dy / dd) * knock;
        }
        if (f.hp <= 0) {
          f.dead = true;
          this.events.push({
            type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: p.id,
            xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: d, src: 'surge',
          });
        } else {
          this.events.push({ type: 'hit', x: f.x, y: f.y, damage: d, src: 'surge', playerId: p.id });
        }
      }
    }
    this.hud.onEvent({ type: 'surgeStart', x: sx, y: sy, playerId: p.id, count: s.count });
  }

  _endSurge(p) {
    const cfg = CONFIG.surge || {};
    const s = p && p.surge;
    if (!s) return;
    s.activeT = 0;
    s.active = false;
    s.cd = cfg.cooldown || 3.0;
    s.meter = 0;
    s.comboT = 0;
    s.peakMeter = 0;
    if (p.ship) p.ship.surgeT = 0;
    if (this.sound) this.sound.play('surgeEnd');
    if (this.hud) this.hud.onEvent({ type: 'surgeEnd', x: p.ship ? p.ship.x : 0, y: p.ship ? p.ship.y : 0, playerId: p.id });
    this.telemetry.event('run_surge_end', {
      t: +(this.director ? this.director.time : 0).toFixed(2), count: s.count,
    });
  }

  // P21-01：1:20 仍未进化 → 标记一次性保底（下个面板自选已持有武器的进化，不推断构筑）
  _updateEvoPity() {
    const cfg = CONFIG.evolution || {};
    const at = cfg.pityAt != null ? cfg.pityAt : 80;
    if (!this.director || this.director.time < at) return;
    for (const p of this.players) {
      if (!p || p.wreck || p._evoPityUsed) continue;
      // 真实局到 1:20 时至少已拿过几次升级（Lv4+）；测试/调试把时间直接跳到终局时不应弹保底面板
      if ((p.level || 1) < 4) continue;
      p._evoPityUsed = true;
      if (this._evolvedCount(p) > 0) continue;
      p._evoPityPending = true;
      this.telemetry.event('run_evo_pity_due', {
        t: +this.director.time.toFixed(2), level: p.level,
        weapons: Object.keys(p.weapons || {}).filter((k) => (p.weapons[k] | 0) > 0),
      });
      this.hud.onEvent({ type: 'banner', text: '1:20 仍未进化 · 下次升级给一次自选保底', color: '#ffd98e', long: true });
    }
  }

  // P21-08 Boss 受击条：记录掉血拖尾 + 短促白闪（只读表现，不改 Boss 数值/阶段）
  _updateBossHurt(dt) {
    const b = this.boss;
    this._bossHurtT = Math.max(0, (this._bossHurtT || 0) - dt);
    if (!b || !b.active || b.killed || b.done) {
      this._bossHpPrev = null;
      this._bossHpLag = null;
      return;
    }
    const hp = b.hp;
    if (this._bossHpPrev == null) {
      this._bossHpPrev = hp;
      this._bossHpLag = hp;
      return;
    }
    if (hp < this._bossHpPrev - 0.01) this._bossHurtT = 0.3;
    this._bossHpPrev = hp;
    if (this._bossHpLag == null) this._bossHpLag = hp;
    this._bossHpLag = Math.max(hp, this._bossHpLag - Math.max(1, b.maxHp) * 0.32 * dt);
    if (this._bossHpLag < hp) this._bossHpLag = hp;
  }

  // 命中顿帧统一入口：设置倍率 × 硬上限（≤110ms），联机不冻结
  // P21-17：不叠加/不延长进行中的顿帧；每秒累计顿帧受 HITSTOP_BUDGET_PER_SEC 约束。
  _applyHitstop(sec) {
    if (this.online || !(sec > 0)) return 0;
    const caps = CONFIG.feedback.caps || {};
    const cap = caps.hitstop || 0.11;
    const scale = this.settings ? this.settings.hitstopScale : 1;
    const v = Math.min(cap, sec * scale);
    if (!(v > 0)) return 0;
    // 已有顿帧进行中：忽略新触发（不延长、不重入），保证单次顿帧长度=规格值
    if (this.hitstop > 0) return 0;
    const w = this._hitstopWin || (this._hitstopWin = { t: 0, used: 0 });
    if (w.t >= 1) { w.t -= 1; w.used = 0; }
    // 集成口径：即便请求很短，也会冻结至少 1 帧；预算按帧粒度计入，避免短顿帧绕过每秒 0.12s 上限
    const cost = Math.max(v, 1 / 60);
    if (w.used + cost > HITSTOP_BUDGET_PER_SEC) return 0;
    if ((this._hitstopRun || 0) >= 6) return 0;
    w.used += cost;
    this.hitstop = Math.min(cap, Math.max(this.hitstop || 0, v));
    return v;
  }

  // 命中反馈分级：轻(<30)只飘字；中(30-69)/重(≥70、精英、BOSS)加顿帧、震屏与击退。
  // 阈值与数值集中在 FEEL.hit / CONFIG.feedback.caps / js/feedback.js，避免各武器各调一套。
  // 连杀档位提示：文字由 HUD 负责，这里只给音效/震屏/震动/短顿帧（同一帧触发）
  _onComboCue(tier) {
    if (!tier) return;
    if (this.sound) this.sound.play(tier.sound);
    if (this.camera) this.camera.addShake(tier.shake || 0);
    if (tier.hitstop) this._applyHitstop(tier.hitstop);
    if (this.settings.vibrate && this.platform && this.platform.vibrate && tier.vibrate) {
      this.platform.vibrate(tier.vibrate);
    }
  }

  _applyHitFeel(e) {
    const hf = FEEL.hit;
    const caps = CONFIG.feedback.caps || {};
    const dmg = e.damage || 0;
    let tier = dmg >= 70 ? 2 : dmg >= 30 ? 1 : 0;
    if (e.type === 'kill' && e.kind === 'elite') tier = Math.max(tier, 2);
    // 攻击特效：按武器档案走各自的命中形体，方向由攻击方向决定
    if (e.type === 'hit' && e.miss) {
      this.vfx.miss(e.x, e.y);
      return;
    }
    // 没有 src 的命中来自鱼撞船/河豚等环境伤害：统一用"撞击"冷白色，别伪装成玩家炮火
    if (!e.src) e.src = 'ram';
    const prof = hitProfile(e.src);
    const angle = this._vfxAngle(e);
    // 暴击是表现层分级：重击/精英击杀才显示"暴击"，不额外加伤害，避免破坏 B 区间
    e.crit = !!(e.crit || (tier === 2 && e.src !== 'ram') || (e.type === 'kill' && e.kind === 'elite'));
    this.vfx.hit(e, tier, angle, prof);
    // 顿帧分级：轻 22ms / 中 50ms / 重 75ms；击杀/暴击再加一点，总上限 110ms。
    // 轻击冷却 280ms；中/重击加最小间隔，连续命中不会把世界冻住。
    {
      let stop = tier === 2 ? hf.heavyStop : tier === 1 ? hf.midStop : hf.lightStop;
      let lock = 0;
      if (tier === 0) {
        if (this._lightStopCd > 0) stop = 0;
        else this._lightStopCd = hf.lightCd;
      }
      if (e.type === 'kill') stop += hf.killExtra;
      if (e.crit) stop += hf.critExtra;
      stop = Math.min(stop, hf.maxStop);
      if (stop > 0 && !(this._hitstopLock > 0)) {
        const applied = this._applyHitstop(stop);
        if (applied > 0) {
          // 中/重击最小间隔：连续命中时宁可跳过下一次顿帧，也不让世界持续冻住
          lock = tier === 2 ? FEEDBACK_TIERS.stop.heavyLock : tier === 1 ? FEEDBACK_TIERS.stop.midLock : 0;
          if (lock > 0) this._hitstopLock = lock;
        }
      }
    }
    // 震屏分级：轻击几乎不可见、重击短促小幅；按武器档案缩放并卡单次上限；
    // 镜头模块再乘设置倍率（标准/减弱/关闭）与全局上限，不做全屏泛白。
    const shakeBase = tier === 2 ? hf.heavyShake : tier === 1 ? hf.midShake : hf.lightShake;
    const shake = Math.min(caps.hitShake || 6.5, shakeBase * (prof.shake == null ? 1 : prof.shake));
    if (this.camera) {
      this.camera.addShake(shake);
      if (tier >= 1 && angle != null) {
        const kick = (prof.kick || 0) * (tier === 2 ? 1.25 : 0.7);
        if (kick > 0) this.camera.addKick(Math.cos(angle), Math.sin(angle), kick);
        if (tier === 2 && prof.punch) this.camera.punch(prof.punch);
      }
    }
    // 平台短震动：轻击不震，中/重才震（设置里可关，无 tt 环境自动跳过）
    if (this.settings.vibrate && tier >= 1) this.platform.vibrate(tier >= 2 ? 'medium' : 'light');
    // 击杀时鱼已 dead，不再找邻近鱼补击退，避免"打死了却推了旁边那条"
    if (e.type !== 'kill') this._knockFish(e, tier, hf, prof);
  }

  // 特效朝向：从最近的船指向受击点，火花朝外溅（没有方向的爆点看起来像原地闪）
  _vfxAngle(e) {
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (!p.ship || p.wreck) continue;
      const d2 = (e.x - p.ship.x) ** 2 + (e.y - p.ship.y) ** 2;
      if (d2 < bd) { bd = d2; best = p; }
    }
    if (!best) return null;
    return Math.atan2(e.y - best.ship.y, e.x - best.ship.x);
  }

  // 击退：只推动最小命中的那条鱼（按事件坐标就近找），位移小而明确；
  // 鱼每帧会重算 AI 速度，所以用"位移 + 受惊计时"而不是改 vx/vy。
  _knockFish(e, tier, hf, prof = null) {
    if (this.online || !this.fishSchool) return;
    const caps = CONFIG.feedback.caps || {};
    const knockScale = this.settings ? this.settings.knockScale : 1;
    if (knockScale <= 0) return;
    const fishes = this.fishSchool.fishes;
    let best = null, bd = 40 * 40;
    for (const f of fishes) {
      if (f.dead) continue;
      const d2 = (f.x - e.x) * (f.x - e.x) + (f.y - e.y) * (f.y - e.y);
      if (d2 < bd) { bd = d2; best = f; }
    }
    if (!best || best.knockImmune) return;
    // 方向：从最近的船指向鱼（武器都从船发出），找不到船就向上推
    let ax = 0, ay = -1;
    let bestD = Infinity;
    let ship = null;
    for (const p of this.players) {
      if (!p.ship || p.wreck) continue;
      const d2 = (best.x - p.ship.x) ** 2 + (best.y - p.ship.y) ** 2;
      if (d2 < bestD) {
        bestD = d2;
        ship = p.ship;
        ax = best.x - ship.x;
        ay = best.y - ship.y;
      }
    }
    const d = Math.hypot(ax, ay) || 1;
    const kBase = tier === 2 ? hf.heavyKnock : tier === 1 ? hf.midKnock : hf.lightKnock;
    const kProf = prof && prof.knock != null ? prof.knock : 1;
    const k = Math.min(caps.genericKnock || 14, kBase * kProf) * knockScale;
    best.x += (ax / d) * k;
    best.y += (ay / d) * k;
    best.scared = Math.max(best.scared || 0, CONFIG.feedback.hitScare[tier] || 0);
    // 撞礁 / 撞边界：把鱼压回表面并给一圈泡沫 + 轻震，让"推过去"有实体反馈
    const map = this.mapGen && this.mapGen.map;
    if (!map) return;
    let bumped = false;
    const br = best.r || 7;
    for (const rock of map.rocks || []) {
      if (rock.sunk) continue;
      const rr = (rock.r || 0) + br * 0.7;
      const dx = best.x - rock.x, dy = best.y - rock.y;
      const dd = Math.hypot(dx, dy);
      if (dd < rr) {
        best.x = rock.x + (dx / (dd || 1)) * rr;
        best.y = rock.y + (dy / (dd || 1)) * rr;
        bumped = true;
        break;
      }
    }
    const m = 30;
    if (best.x < m) { best.x = m; bumped = true; }
    else if (best.x > map.width - m) { best.x = map.width - m; bumped = true; }
    if (best.y < m) { best.y = m; bumped = true; }
    else if (best.y > map.height - m) { best.y = map.height - m; bumped = true; }
    if (bumped) {
      this.vfx.shock(best.x, best.y, 26, null, 0.26);
      this.fx.spawn('ripples', best.x, best.y, { life: 0.5 });
      if (ship && bestD < 460 * 460) this.camera.addShake(0.7);
    }
  }

  // 撤离结算（§3：结算分数/晒构筑 → 永久成长）
  // 注意：遗物/排行榜不立即落库——看广告复活会整局作废，翻倍会在落库前改写
  _finishRun(win) {
    if (this.finished) return;
    this.finished = true;
    this.paused = false;
    this._bossTrans = null;
    this._bossIntroWas = false;
    // 防御：任何路径在升级面板打开时结束本局，都不能把三选一叠在结算页上
    if (this.levelup) this.levelup.close();
    this.fx.clear();
    this.vfx.clear();
    // 失败：在结算页背后补一段沉船演出（碎裂木屑 + 气泡 + 船体下潜），
    // 让"沉船"有画面而不是直接切面板；成功撤离不播。
    if (!win) {
      const sunk = this.players.find((p) => p.wreck || p.ship.hp <= 0) || this.players[0];
      if (sunk && sunk.ship) {
        this.vfx.sink(sunk.ship.x, sunk.ship.y, sunk.ship.angle || 0, 1.35);
      }
    }
    const sc = CONFIG.meta.score;
    const totalLevels = this.players.reduce((sum, p) => sum + p.level, 0);
    const evolvedCount = this.players.reduce((sum, q) => sum + this._evolvedCount(q), 0);
    const bossBonus = this.bossKilled ? CONFIG.boss.score : 0;
    const bossRelics = this.bossKilled ? CONFIG.boss.relics : 0;
    const score = Math.round(
      this.director.totalKills * sc.kill +
      totalLevels * sc.level +
      this.director.time * sc.second +
      evolvedCount * sc.evolve +
      (win ? sc.win : 0) +
      bossBonus +
      (this.eventScore || 0)
    );
    const relics = Math.round(
      this.director.totalKills * CONFIG.meta.relicPerKill +
      (win ? CONFIG.meta.relicWin : 0) +
      bossRelics
    );
    const wreck = this.players.find((p) => p.wreck);
    // 单人局没有 wreck 标记：按玩家自己的 lastCause 归因，才能覆盖涌流/腐蚀/冰/火/孢子等无 shipHit 帧的致死
    const causePlayer = wreck || (this.players.length === 1 ? this.players[0] : null);
    const causeSource = causePlayer?.lastCause || this.lastCause;
    // 失败原因细分：河豚自爆 / 灯鮟鱇拖拽 / 母巢召唤物围杀 / 电鳗 / 毒刺，各给一句航行建议（仅在结算展示）
    const causeKey = causeSource === 'fish'
      ? (causePlayer?.lastSummoned ? 'summon'
        : causePlayer?.lastKind === 'puffer' ? 'puffer'
        : causePlayer?.lastKind === 'angler' ? 'angler'
        : causePlayer?.lastKind === 'eel' ? 'eel'
        : causePlayer?.lastKind === 'poison' ? 'poison'
        : causePlayer?.lastKind === 'rammer' ? 'rammer'
        : causePlayer?.lastKind === 'siphon' ? 'siphon'
        : causePlayer?.lastKind === 'herald' ? 'herald'
        : 'fish')
      : causeSource;
    const bossType = wreck?.lastBossType || this.lastBossType || (this.boss && this.boss.type) || 'reef';
    const bossMove = wreck?.lastBossMove || this.lastBossMove || null;
    const bossMoveName = wreck?.lastMoveName || this.lastMoveName
      || (bossMove ? bossMoveMeta(bossType, bossMove).name : null);
    const eliteAffix = wreck?.lastEliteAffix || this.lastEliteAffix || null;
    const eliteAffixName = eliteAffix && CONFIG.fish.affixes[eliteAffix]
      ? CONFIG.fish.affixes[eliteAffix].name : (eliteAffix || '');
    const cause = causeKey === 'shark' ? '被鲨鱼撕咬'
      : causeKey === 'puffer' ? '被河豚自爆炸沉'
      : causeKey === 'angler' ? '被灯鮟鱇拖进鱼群'
      : causeKey === 'summon' ? '被母巢召唤物围沉'
      : causeKey === 'tentacle' ? '被巨兽触手抽沉'
      : causeKey === 'fish' ? '被鱼群撞沉'
      : causeKey === 'eel' ? '被电鳗电麻击沉'
      : causeKey === 'poison' ? '被毒刺鱼毒伤耗沉'
      : causeKey === 'rammer' ? '被裂礁鱼撞沉'
      : causeKey === 'siphon' ? '被潮喷贝封路撞沉'
      : causeKey === 'herald' ? '被鸣潮鱼支援的鱼群围沉'
      : causeKey === 'coral' ? '被珊瑚孢子灼沉'
      : causeKey === 'ice' ? '被碎冰割沉'
      : causeKey === 'fire' ? '被渔屋大火烧沉'
      : causeKey === 'salvage' ? '被残骸怨气咬沉'
      : causeKey === 'stormEye' ? '被风暴眼耗沉'
      : causeKey === 'elite' ? `被${eliteAffixName ? `「${eliteAffixName}」` : ''}精英击沉`
      : causeKey === 'cannon' ? '被对方炮火击沉'
      : causeKey === 'storm' ? '被风暴吞没'
      : causeKey === 'surge' ? '被深海涌流掀翻'
      : causeKey === 'corrosion' ? '被深海腐蚀耗尽船体'
      : causeKey === 'boss' ? `被${this.boss ? this.boss.bossName : '终局海兽'}${bossMoveName ? `的「${bossMoveName}」` : ''}击沉`
      : '船体耗尽';
    const TIPS = {
      puffer: '河豚鼓刺后会引爆：看到它停住发亮，先横向拉开再输出。',
      angler: '灯光是饵：别直线追，贴着礁石走，用风暴之眼切断拖拽。',
      summon: '母巢召唤物会成圈围杀：优先打本体，留大招破包围。',
      fish: '鱼群从侧后包抄：保持移动，冲撞蓄满就用来开路。',
      shark: '鲨鱼扑咬先出水纹：提前外切，别在它正面加速。',
      eel: '电鳗蓄电时水面出电弧预警：横切离开直线，被电麻后先拉开再还手。',
      poison: '毒刺鱼命中后持续掉血：别贴着它缠斗，保持移动或用修理包解毒。',
      rammer: '裂礁鱼低头蓄力后会沿直线冲撞：横切让开冲撞道，或引它撞礁——僵直期更脆。',
      siphon: '潮喷贝停下张嘴就是锁落点：离开落点圈；蓄力时是它最脆的窗口。',
      herald: '鸣潮鱼连线一亮就给周围鱼清状态回血加速：先拆它，或留控制打断蓄力。',
      coral: '炮弹打中珊瑚会喷孢子：别贴着珊瑚开火，孢子云一起就驶离。',
      ice: '冰面出现裂纹后再撞一下就会碎：裂了就先退开，别贴着冰盖补刀。',
      fire: '渔屋起火后火舌会舔到船：别贴着燃烧的屋子绕圈。',
      salvage: '同一处残骸深捞会吃怨气：想深捞先把船体垫高，别残血贪第二网。',
      stormEye: '风暴眼抢分时船体持续受损：血线不够就退出来，别贪最后几秒。',
      tentacle: '触手落点先出现暗影：看到暗影立刻横移，别贴着巨兽绕圈。',
      cannon: '对炮别直线贴脸：借礁石卡视线，等对方装填再压上。',
      storm: '风暴边缘持续减速掉血：盯小地图雾墙，提前回安全区。',
      surge: '深海涌流固定扣 16% 最大船体但不会直接击沉（最低留 1 点）：预警内开大招/腾空/冲刺无敌可免，结算后立刻补血。',
      corrosion: '55 秒起深海腐蚀持续掉血且逐秒衰减，不直接击沉（最低留 1 点）：2:00 船体自修/补给留到中段，无敌帧可暂停结算。',
      boss: '终局海兽的大招都有长前摇：看到预警线/圈就向外圈跑，别贪输出。',
      elite: '精英词缀会先给预警：先看词缀环再决定远程、穿甲还是范围清场。',
    };
    // 死因与结算说明一致：BOSS 招式/精英词缀直接沿用同一份招式表里的反制提示
    let deathTip = TIPS[causeKey] || '';
    if (causeKey === 'boss' && bossMove) {
      const mv = bossMoveMeta(bossType, bossMove);
      deathTip = `${mv.name}：${mv.tip}`;
    } else if (causeKey === 'elite' && eliteAffix && CONFIG.fish.affixes[eliteAffix] && CONFIG.fish.affixes[eliteAffix].tip) {
      deathTip = `${eliteAffixName}精英：${CONFIG.fish.affixes[eliteAffix].tip}`;
    }
    // 复盘钩子：失败时算清“差多少血 / 差几秒进化”，并给下一局建议
    const failedP = wreck || this.players[0];
    const nearMiss = (!win && !this.online && failedP) ? {
      hpGap: Number.isFinite(failedP._fatalGap) ? failedP._fatalGap : null,
      evoGap: this._evolutionGap(failedP),
      evolved: evolvedCount,
      firstEvoAt: this._firstEvoAt,
    } : null;
    const nextTip = nearMiss ? this._nextRunTip(causeKey, nearMiss) : '';
    const narrative = this._runNarrative(win, cause);
    // 每日目标：一局真正打完就记一次（复活后重开也不会重复计本局）
    if (!this.online && !this._dailyNoted && this.daily) {
      this._dailyNoted = true;
      this.daily.noteRunEnd({ kills: this.director.totalKills, evolutions: evolvedCount });
    }
    // 引导状态在每条提示展示时即写入存档，这里不再整局补记。
    // 埋点：死亡（仅失败）+ 结算；flush 不等待网络，结算界面照常打开
    const modeId = (this.online && this.onlineSession) ? this.onlineSession.mode : ((this.mode && this.mode.id) || 'solo');
    if (!win) {
      this.telemetry.event('run_death', {
        cause: causeKey, causeText: cause, level: this.director.level,
        kills: this.director.totalKills, duration: +this.director.time.toFixed(1),
      });
    }
    this.telemetry.event('run_result', {
      win, score, relics, kills: this.director.totalKills,
      duration: +this.director.time.toFixed(1), level: this.director.level,
      evolved: evolvedCount, boss: !!this.bossKilled,
      cause: causeKey, mode: modeId, players: this.players.length, online: this.online,
    });
    this.telemetry.flush('result');
    this.telemetry.endRun();
    // 结算页展示的连杀/DPS/运气此前只统计未落进 _pending，导致结算与生涯恒为 0
    const comboBest = Math.max(
      (this.hud && this.hud.comboBest) || 0,
      (this.hud && this.hud.combo) || 0,
    );
    const bucketN = Math.max(2, Math.min(
      (this._dpsBuckets && this._dpsBuckets.length) || 2,
      Math.ceil((this.director.time || 0) / 10) || 2,
    ));
    const dpsCurve = (this._dpsBuckets || []).slice(0, bucketN).map((v) => Math.round(v));
    const dpsPeak = Math.round(Math.max(0, ...dpsCurve) / 10);
    this._pending = {
      win, score, relics, bossRelics,
      bossKills: this.bossKilled ? 1 : 0,
      kills: this.director.totalKills,
      time: this.director.time,
      level: this.director.level,
      cause, causeKey,
      tip: win ? '' : deathTip,
      nearMiss, nextTip,
      narrative,
      doubled: false,
      canRevive: !win && this.players.length === 1 && !this.online,
      comboBest, comboRuns: 0, dpsCurve, dpsPeak,
      luck: { ...(this._luck || {}) },
    };
    // 停录：失败页可把刚录的高光直接分享出去（能力缺失时无副作用）
    if (this.platform.hasRecorder()) this.platform.stopRecording();
    // 长线/终局层可在打开结算前改写本层摘要（不改玩法主循环）
    if (typeof this._onPendingReady === 'function') this._onPendingReady();
    // 沉船且单人：提供看广告原地复活（广告未配置时按钮灰显，不白送）
    const resDur = transitionDuration('result', this.settings && this.settings.reduceMotion);
    this.result.appearDur = resDur;
    this.result.colorblind = !!(this.settings && this.settings.colorblind);
    this._logTransition('result', resDur);
    this.result.open(this._resultStats());
    // 图鉴解锁：延后到胜/败短句之后，避免同帧两条大音叠在一起
    if (this.result.codexNew > 0) this._queueSfx('item', 0.9);
    // 结算瞬间先给一记和声短句，再交给 result 段落的胜/败主题
    this.sound.play(win ? 'victory' : 'defeat');
    this.scene = 'result';
    this.input.enabled = false;
    this.input.reset();
  }

  // 失败结算页：分享战绩 / 分享刚录下的高光（无 tt 能力时静默无动作）
  _shareResult() {
    const p = this._pending;
    if (!p) return;
    const mm = Math.floor(p.time / 60);
    const ss = String(Math.floor(p.time % 60)).padStart(2, '0');
    const ok = this.platform.share({
      title: `我在怒潮孤帆坚持了 ${mm}:${ss}，击杀 ${p.kills}`,
      desc: '每日种子挑战 · 来试试同一条航线',
      query: `seed=${this.seed}`,
    });
    // 分享失败不能静默：结算页给出可见回执
    this.result.flashNotice(ok ? '已发起分享' : '分享未完成 · 可稍后重试');
  }

  _shareRecord() {
    if (this.platform.shareVideo('我的深海高光')) {
      this.result.flashNotice('已发起高光分享');
      return;
    }
    // 没有可分享的录像时退回分享战绩；失败提示由 _shareResult 统一给出
    this._shareResult();
  }

  _resultStats(opts = {}) {
    const p = this._pending;
    if (!p) return null;
    const canRevive = opts.canRevive === undefined ? !!p.canRevive : opts.canRevive;
    const evolvedCount = this.players.reduce((sum, q) => sum + this._evolvedCount(q), 0);
    const solo = this.players.length === 1;
    const lb = solo ? this.lb.previewRank(this.seed, p.score) : null;
    const pv = this.onlineSession ? this.onlineSession.getView() : null;
    const pvpInfo = pv && pv.mode !== 'coop' && pv.ended ? (() => {
      const self = pv.self || {};
      const enemy = pv.enemy || {};
      return {
        winner: pv.winner,
        selfScore: self.score || 0,
        enemyScore: enemy.score || 0,
        selfKills: self.fishKills || 0,
        enemyKills: enemy.fishKills || 0,
        selfLevel: self.lvl || 1,
        enemyLevel: enemy.lvl || 1,
        names: pv.names || [],
        selfName: self.name || '我方',
        enemyName: enemy.name || '对手',
      };
    })() : null;
    const evoListFor = (q) => {
      if (!q) return [];
      try {
        return this._evoPathList().filter(([inst]) => q[inst] && q[inst].evolved)
          .map(([inst, wKey, pKey, needW, wName, pName, evoName]) => ({
            id: `evo_${wKey}`, weapon: wKey, name: evoName, base: wName, passive: pName,
          }));
      } catch (e) { return []; }
    };
    const anomalyInfo = (() => {
      const a = this.anomaly || (this.runEvents && this.runEvents.anomaly && this.runEvents.anomaly.def
        ? { id: this.runEvents.anomaly.id, name: this.runEvents.anomaly.def.name, line: this.runEvents.anomaly.def.line, color: this.runEvents.anomaly.def.color }
        : null);
      return a ? { id: a.id, name: a.name, line: a.line || '', color: a.color || '' } : null;
    })();
    const specInfo = (() => {
      const sp = this.spectacle;
      if (!sp || !sp.def) return null;
      const st = sp.stats || {};
      return {
        id: sp.def.id || sp.biome || '',
        biome: sp.biome || '',
        name: sp.def.name || sp.def.short || '',
        short: sp.def.short || sp.def.name || '',
        fired: !!(st.fired | 0),
        activated: !!(st.activated | 0),
      };
    })();
    const result = {
      win: p.win,
      canShare: !!this.platform.canShare,
      canRecord: !!this.platform.hasRecorder(),
      online: !!this.onlineSession,
      pvp: pvpInfo || (this.mode.id === 'race' && this.mode.winner ? { winner: this.mode.winner(this) } : null),
      seed: this.seed,
      cause: p.cause,
      causeKey: p.causeKey,
      tip: p.tip,
      nearMiss: p.nearMiss || null,
      nextTip: p.nextTip || '',
      narrative: p.narrative || null,
      kills: p.kills,
      time: p.time,
      level: p.level,
      comboBest: p.comboBest || 0,
      comboRuns: p.comboRuns || 0,
      dpsCurve: p.dpsCurve || [],
      dpsPeak: p.dpsPeak || 0,
      luck: p.luck || null,
      weapons: { ...((this.players[0] && this.players[0].weapons) || {}) },
      evolved: evolvedCount > 0,
      evoNames: this._evolveNames(this.players[0]),
      evoList: evoListFor(this.players[0]),
      bossName: this.boss && this.boss.bossName ? this.boss.bossName : '',
      anomaly: anomalyInfo,
      spectacle: specInfo,
      players: this.players.length > 1 ? this.players.map((q) => ({
        weapons: { ...q.weapons },
        evolved: this._evolvedCount(q) > 0,
        evoNames: this._evolveNames(q),
        evoList: evoListFor(q),
        wreck: q.wreck,
        level: q.level,
        kills: q.kills,
      })) : null,
      score: p.score,
      relics: p.relics,
      bossRelics: p.bossRelics,
      bossKilled: !!p.bossKills,
      bossId: this.boss ? this.boss.type : null,
      doubled: p.doubled,
      totalRelics: this.meta.relics + p.relics,
      canRevive,
      canRematch: !!(this.onlineSession && this.onlineSession.role === 'host'),
      adAvailable: this.ads.available,
      adConfigured: this.ads.configured,
      // 每日目标：每次取实时汇总（领取后 refresh 立刻反映已领/剩余）
      daily: this.daily ? this.daily.summary() : null,
      lb,
    };
    if (pvpInfo && pv) {
      // 联机 PvP 用权威 sim 的击杀/等级/比分，不显示单机遗物/图鉴/今日榜
      result.kills = pvpInfo.selfKills;
      result.time = pv.time;
      result.level = pvpInfo.selfLevel;
      result.score = pvpInfo.selfScore;
      result.comboBest = 0;
      result.relics = 0;
      result.bossRelics = 0;
      result.totalRelics = this.meta.relics;
      result.daily = null;
      result.lb = null;
      result.narrative = null;
      result.tip = '';
      result.cause = null;
      result.causeKey = null;
      result.weapons = { ...((pv.self && pv.self.build && pv.self.build.weapons) || {}) };
      result.evolved = false;
      result.evoNames = [];
      result.evoList = [];
      result.anomaly = null;
      result.spectacle = null;
      result.bossName = '';
    }
    return result;
  }

  // 真正落库：遗物入账 + 今日榜提交（离开结算时调用）
  _settleRun() {
    const p = this._pending;
    if (!p) return null;
    this._pending = null;
    this.meta.addRelics(p.relics);
    // 生涯战绩落库（路线图 §3 战绩页）：统一在真正结算时写，复活不计数
    Career.record({
      win: p.win, kills: p.kills, score: p.score, time: p.time,
      causeKey: p.causeKey, bossKills: p.bossKills,
      comboBest: p.comboBest || 0, dpsPeak: p.dpsPeak || 0,
    });
    let rank = null;
    if (this.players.length === 1 && !(this.mode && this.mode.noLeaderboard)) {
      const r = this.lb.submit(this.seed, {
        score: p.score, kills: p.kills, level: p.level, time: p.time,
      });
      rank = r.rank;
    }
    return rank;
  }

  // 领取今日目标：只发已达成未领取的部分，入账后局部刷新结算页
  _claimDaily() {
    const got = this.daily ? this.daily.claimAll() : null;
    if (!got || !got.relics) {
      this.result.flashNotice('今日目标暂无可领取');
      if (this.sound) this.sound.play('ui');
      return;
    }
    this.meta.addRelics(got.relics);
    this.telemetry.event('daily_claim', { relics: got.relics, goals: got.ids.join(',') });
    this.result.refresh(this._resultStats());
    this.result.flashNotice(`今日目标 +${got.relics} 遗物已入账`);
    if (this.sound) this.sound.play('item');
  }

  // 结算页延迟音：图鉴/成就等里程碑不与 victory/defeat 同帧叠响
  _queueSfx(name, delay = 0) {
    if (!this.sound) return;
    if (!this._sfxQueue) this._sfxQueue = [];
    this._sfxQueue.push({ name, t: delay });
  }

  _updateSfxQueue(dt) {
    const q = this._sfxQueue;
    if (!q || !q.length) return;
    for (let i = q.length - 1; i >= 0; i--) {
      q[i].t -= dt;
      if (q[i].t <= 0) {
        this.sound.play(q[i].name);
        q.splice(i, 1);
      }
    }
  }

  // 成就回执由长线层通过 result.flashNotice 发出；这里按文案识别，避免改长线模块
  _pollResultNotice() {
    const n = this.result ? this.result.notice : '';
    if (n === this._lastResultNotice) return;
    this._lastResultNotice = n;
    if (n && n.indexOf('成就达成') === 0) this._queueSfx('levelup', 0.05);
  }

  // 看广告 · 遗物翻倍（§10）：不可用则灰显，绝不白送
  _doubleRelics() {
    const p = this._pending;
    if (!p || p.doubled) return;
    if (!this.ads.available) {
      this.hud.onEvent({ type: 'banner', text: '广告未配置 · 无法翻倍', color: '#ff9a82' });
      return;
    }
    this.ads.show().then((ok) => {
      if (!ok || !this._pending) return;
      this._pending.doubled = true;
      this._pending.relics *= 2;
      // 供长线层同步“已翻倍”的待结算快照，避免结算页被系统杀掉后按原值补偿
      if (this._onPendingChanged) this._onPendingChanged();
      this.result.refresh(this._resultStats());
      if (this.sound) this.sound.play('item');
    });
  }

  // 看广告 · 原地复活（§10）：沉船结算作废，从安全中心半血再战
  _reviveByAd() {
    if (!this._pending) return;
    if (!this.ads.available) {
      // 广告未配置/加载失败：给出明确回执，避免"点了没反应"
      this.result.flashNotice(this.ads.configured ? '广告加载失败 · 暂不可用' : '广告未配置 · 暂不可用');
      return;
    }
    this.ads.show().then((ok) => {
      if (!ok || !this._pending) return;
      this._revive();
    });
  }

  _revive() {
    this._pending = null; // 复活：本次沉船不结算（遗物/排行榜都不落库）
    this.result.close();
    this.paused = false;
    if (this.sound) this.sound.play('levelup');
    const p = this.players[0];
    const s = p.ship;
    const m = this.mapGen.map;
    const c = this.storm ? { x: this.storm.cx, y: this.storm.cy } : m.center;
    s.x = c.x;
    s.y = c.y;
    s.vx = 0;
    s.vy = 0;
    s.hp = s.maxHp * CONFIG.ads.reviveHp;
    s.invincible = CONFIG.ads.reviveInvincible;
    s.cloaked = false;
    p.wreck = false;
    p._sinkFx = false;
    p._fatalGap = null;
    p.rescueProgress = 0;
    for (const id of ['sail', 'powder', 'recon', 'light', 'cloak']) p.buffs[id] = 0;
    p.lastCause = null;
    p.lastKind = null;
    p.lastSummoned = false;
    p.lastMoveName = null;
    p.lastBossMove = null;
    p.lastBossType = null;
    p.lastEliteAffix = null;
    this.lastCause = null;
    this.lastMoveName = null;
    this.lastBossMove = null;
    this.lastBossType = null;
    this.lastEliteAffix = null;
    this.finished = false;
    this.hitstop = 0;
    this._hitstopWin = { t: 0, used: 0 };
    this.evacuating = this.director.time >= CONFIG.run.evacuateAt;
    this.scene = 'game';
    this.input.enabled = true;
    this.input.reset();
    this.camera.x = c.x - this.camera.viewW / 2;
    this.camera.y = c.y - this.camera.viewH / 2;
    this.camera.addShake(6);
    this.hud.onEvent({ type: 'banner', text: '广告复活 · 从安全海域再战', color: '#9fe8cf' });
  }

  // ── 性能预算剖面：分段计时 ──────────────────────────────────────────────
  // 分段口径：sea=海面/水下环境；entity=武器/船/鱼/特效绘制；ai=鱼群/鲨鱼/BOSS 决策；hud=UI 与飘字
  _profMark(key) {
    const p = this._prof;
    if (!p.on) return;
    const now = performance.now();
    p.acc[key] = (p.acc[key] || 0) + (now - p._last);
    p._last = now;
  }

  _profEnd() {
    const p = this._prof;
    const a = p.acc || {};
    const sea = a.sea || 0;
    const entity = a.entity || 0;
    const ai = a.ai || 0;
    const hud = a.hud || 0;
    // 海面 GL 画布回读合成（真机是 GPU 直通，耗时≈0；无头 SwiftShader 下会独占大头）
    const composite = a.composite || 0;
    const frame = p.tFrame || (p.tUpdate + p.tRender);
    const s = {
      frame, update: p.tUpdate, render: p.tRender,
      sea, entity, ai, hud, composite,
      other: Math.max(0, frame - sea - entity - ai - hud - composite),
    };
    p.samples.push(s);
    if (p.samples.length > p.max) p.samples.shift();
  }

  profStart() {
    const p = this._prof;
    p.on = true;
    p.samples.length = 0;
    p.acc = {};
    p._t0 = performance.now();
    return true;
  }

  profStop() {
    this._prof.on = false;
    return this.profReport();
  }

  profReport() {
    const s = this._prof.samples;
    if (!s.length) return { frames: 0 };
    const keys = ['frame', 'update', 'render', 'sea', 'entity', 'ai', 'hud', 'composite', 'other'];
    const q = (arr, k) => {
      const a = arr.slice().sort((x, y) => x - y);
      return a[Math.min(a.length - 1, Math.floor((a.length - 1) * k))];
    };
    const ms = {};
    for (const k of keys) {
      const arr = s.map((x) => x[k] || 0);
      const sum = arr.reduce((x, y) => x + y, 0);
      ms[k] = {
        avg: +(sum / arr.length).toFixed(2),
        p50: +q(arr, 0.5).toFixed(2),
        p95: +q(arr, 0.95).toFixed(2),
        p99: +q(arr, 0.99).toFixed(2),
        max: +Math.max(...arr).toFixed(2),
      };
    }
    const total = ms.frame.avg || 1;
    const share = {};
    for (const k of ['sea', 'entity', 'ai', 'hud', 'composite', 'other']) share[k] = +(ms[k].avg / total * 100).toFixed(1);
    const now = performance.now();
    return {
      frames: s.length,
      fps: +((s.length * 1000) / Math.max(1, now - (this._prof._t0 || now))).toFixed(1),
      ms, share,
      mem: this.memStats(),
    };
  }

  // 内存/纹理预算：堆用量 + 所有已加载纹理与离屏画布的 RGBA 4B/px 估算 + 对象池水位
  memStats(forceGc = false) {
    if (forceGc && typeof globalThis.gc === 'function') { globalThis.gc(); globalThis.gc(); }
    const MB = 1048576;
    let heap = null;
    const pm = typeof performance !== 'undefined' && performance.memory;
    if (pm) {
      heap = {
        usedMB: +(pm.usedJSHeapSize / MB).toFixed(1),
        totalMB: +(pm.totalJSHeapSize / MB).toFixed(1),
        limitMB: +(pm.jsHeapSizeLimit / MB).toFixed(1),
      };
    }
    let px = 0;
    const add = (w, h) => { if (w > 0 && h > 0) px += w * h; };
    const tex = [];
    const pushTex = (name, w, h) => {
      if (w > 0 && h > 0) { add(w, h); tex.push({ name, w, h, kb: +((w * h * 4) / 1024).toFixed(0) }); }
    };
    if (this.images && this.images._imgs) {
      for (const k of Object.keys(this.images._imgs)) {
        const im = this.images._imgs[k];
        if (im && im.__ready) pushTex(k, im.naturalWidth || im.width, im.naturalHeight || im.height);
      }
    }
    pushTex('main-canvas', this.canvas.width, this.canvas.height);
    if (this.glCanvas) pushTex('gl-canvas', this.glCanvas.width, this.glCanvas.height);
    if (this.worldCanvas) pushTex('world-offscreen', this.worldCanvas.width, this.worldCanvas.height);
    const gl = this.seaGL;
    if (gl) {
      if (gl._seabed && gl._seabed.canvas) pushTex('seabed', gl._seabed.canvas.width, gl._seabed.canvas.height);
      if (gl._waterTile) pushTex('watertile', gl._waterTile.width, gl._waterTile.height);
    }
    if (this.hud) {
      if (this.hud._minimapBase) pushTex('minimap-base', this.hud._minimapBase.width, this.hud._minimapBase.height);
      if (this.hud._minimapCache) {
        for (const k of Object.keys(this.hud._minimapCache)) {
          const c = this.hud._minimapCache[k];
          if (c) pushTex('minimap-' + k, c.width, c.height);
        }
      }
    }
    if (this.fx && this.fx._canvases) {
      for (const [k, cv] of this.fx._canvases) pushTex('fx-' + k, cv.width, cv.height);
    }
    const fs = this.fishSchool;
    const pool = {
      fish: fs ? fs.fishes.length : 0,
      fishFree: fs && fs._free ? fs._free.length : 0,
      bullets: this.players ? this.players.reduce((n, p) => n + (p.cannon ? p.cannon.bullets.length : 0), 0) : 0,
      bulletFree: this.players ? this.players.reduce((n, p) => n + (p.cannon && p.cannon._pool ? p.cannon._pool.length : 0), 0) : 0,
      floaters: this.hud ? this.hud.floaters.length : 0,
      floatersFree: this.hud && this.hud._floaterPool ? this.hud._floaterPool.length : 0,
      impacts: this.hud ? this.hud.impacts.length : 0,
      wakes: this.wakeParticles ? this.wakeParticles.length : 0,
      wakesFree: this._wakePool ? this._wakePool.length : 0,
      fx: this.fx ? this.fx.items.length : 0,
      fxFree: this.fx && this.fx._free ? this.fx._free.length : 0,
      xpOrbs: this.xpOrbs ? this.xpOrbs.length : 0,
      events: this.events ? this.events.length : 0,
    };
    return {
      heap,
      textureMB: +((px * 4) / MB).toFixed(2),
      textureMPx: +(px / 1e6).toFixed(2),
      textures: tex.sort((a, b) => b.kb - a.kb),
      pool,
    };
  }

  // ── P19-08 友方/玩家区域视觉语言（只画不判）────────────────────────────
  // 敌方危险区 = 红虚线 + 45°斜纹 + 呼吸（artstyle.dangerPath 已有）；
  // 玩家伤害/自伤/友方区 = 琥珀亮环 + 实线双环 + 同心涟漪 + 8 向刻线（无斜纹、无移动虚线）。
  // 灰度/色弱下两者靠「纹样方向/形状 + 亮度」双重可分，不只靠红/琥珀色相。
  _drawFriendlyZone(ctx, x, y, r, t, opts = {}) {
    if (!(r > 0)) return;
    const k = opts.alpha === undefined ? 1 : opts.alpha;
    if (k <= 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + (opts.phase || 0));
    const bright = '#F6D79C';
    const amber = '#E8B36A';
    ctx.save();
    ctx.globalAlpha = k;
    // 暗底 + 亮琥珀柔填：灰度下整体亮度高于敌方深红底
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = tokAlpha(C.inkWash, 0.22);
    ctx.fill();
    ctx.fillStyle = `rgba(246,215,156,${(0.075 + 0.035 * pulse).toFixed(3)})`;
    ctx.fill();
    // 实线双环（墨底 + 亮琥珀）：与敌方「移动虚线」形成线型差异
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tokAlpha(C.inkWash, 0.86);
    ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = bright;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(246,215,156,${0.72 + 0.22 * pulse})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2); ctx.stroke();
    // 同心涟漪（2 圈实线环）
    for (const rr of [r * 0.62, r * 0.36]) {
      ctx.strokeStyle = `rgba(246,215,156,${0.34 + 0.2 * pulse})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
    }
    // 8 向实线刻线（玩家区标记；非移动、非虚线）
    ctx.lineCap = 'round';
    const rot = opts.rotate || 0;
    for (let i = 0; i < 8; i++) {
      const a = rot + i * Math.PI / 4;
      const r0 = r * 0.88, r1 = r * 1.02;
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.78);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      ctx.stroke();
      ctx.strokeStyle = bright;
      ctx.lineWidth = opts.tickW || 1.7;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      ctx.stroke();
    }
    // 中心菱形（友方归属标记）
    if (opts.center !== false) {
      const s = Math.max(3, Math.min(7, r * 0.06));
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.8);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = amber;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 玩家水雷 / 深弹落点等对手方友好的琥珀区域叠加同一套「实线双环+同心涟漪+刻线」语言
  _renderPlayerFriendlyZones(ctx, cam) {
    if (!this.players || this.online) return;
    const t = this.sea ? this.sea.time : 0;
    for (const p of this.players) {
      if (!p || p.wreck) continue;
      // 已上膛水雷的爆破范围（weapons.js 保留琥珀虚线，这里叠无斜纹的同心环/刻线）
      const mines = p.mine && p.mine.mines ? p.mine.mines : null;
      if (mines) {
        for (const m of mines) {
          if (!(m.age >= m.arm)) continue;
          const mx = m.x - cam.x, my = m.y - cam.y;
          if (mx < -m.r || mx > cam.viewW + m.r || my < -m.r || my > cam.viewH + m.r) continue;
          this._drawFriendlyZone(ctx, mx, my, m.r * 0.55, t, { alpha: 0.96, phase: m.seed, tickW: 1.8 });
        }
      }
      // 深水炸弹落点圈
      const bombs = p.depthcharge && p.depthcharge.bombs ? p.depthcharge.bombs : null;
      if (bombs) {
        for (const b of bombs) {
          const bx = b.tx - cam.x, by = b.ty - cam.y;
          if (bx < -b.radius || bx > cam.viewW + b.radius || by < -b.radius || by > cam.viewH + b.radius) continue;
          this._drawFriendlyZone(ctx, bx, by, b.radius, t, { alpha: 0.84, phase: b.seed, center: false, tickW: 1.6 });
        }
      }
    }
  }

  // BOSS 预警几何（世界危险区换算成屏幕坐标障碍；供飘字避让与重叠检测）
  _bossWarningObstacles(cam) {
    const b = this.boss;
    if (!b || !b.active || b.state === 'dead' || b.state === 'leave') return [];
    const out = [];
    const tag = 'boss_zone';
    const zoom = this.camera && cam.viewW ? this.viewW / cam.viewW : 1;
    const toS = (wx, wy) => [(wx - cam.x) * zoom, (wy - cam.y) * zoom];
    const [bx, by] = toS(b.x, b.y);
    const d = b.def || {};
    const addSeg = (x1, y1, x2, y2, width) => {
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const [cx, cy] = toS((x1 + x2) / 2, (y1 + y2) / 2);
      out.push({
        type: 'obb', cx, cy, ux: dx / len, uy: dy / len,
        hl: (len / 2) * zoom, hw: Math.max(6, width / 2) * zoom, tag,
      });
    };
    if (b.state === 'telegraph') {
      const atk = b.attack || (b.archetype === 'glacier' ? 'charge'
        : b.archetype === 'pyre' ? 'fire'
          : b.archetype === 'wrecklord' ? 'volley'
            : b.type === 'trench' ? 'ring' : 'sector');
      if (atk === 'sector' || atk === 'cross' || atk === 'triple') {
        const cfg = atk === 'sector' ? d.sector : atk === 'cross' ? d.cross : d.triple;
        if (cfg && cfg.radius) out.push({ type: 'circle', x: bx, y: by, r: cfg.radius * zoom, tag });
      } else if (atk === 'charge' || atk === 'glacierSurge') {
        const C = d.charge;
        if (C && C.length && C.width) {
          const [cx, cy] = toS(b.x + Math.cos(b.aim || 0) * C.length / 2, b.y + Math.sin(b.aim || 0) * C.length / 2);
          out.push({
            type: 'obb', cx, cy, ux: Math.cos(b.aim || 0), uy: Math.sin(b.aim || 0),
            hl: C.length / 2 * zoom, hw: C.width / 2 * zoom, tag,
          });
        }
      } else if (atk === 'fire') {
        const R = (d.fire && d.fire.radius) || 120;
        for (const c of (b.fireAt || [])) {
          const [sx, sy] = toS(c.x, c.y);
          out.push({ type: 'circle', x: sx, y: sy, r: R * zoom, tag });
        }
      } else if (atk === 'fireWall' || atk === 'pyreCross') {
        for (const w of (b.walls || [])) addSeg(w.x1, w.y1, w.x2, w.y2, w.width || 60);
      } else if (atk === 'volley' || atk === 'broadside') {
        const V = atk === 'volley' ? d.volley : d.tideVolley;
        if (V && V.length && V.width) {
          for (const a of (b.rays || [])) {
            addSeg(b.x, b.y, b.x + Math.cos(a) * V.length, b.y + Math.sin(a) * V.length, V.width);
          }
        }
      } else if (atk === 'ring' || atk === 'maelstrom') {
        const R = d.ring && d.ring.outer;
        if (R) out.push({ type: 'circle', x: bx, y: by, r: R * zoom, tag });
      }
      if (b.moveLabelT > 0) {
        out.push({ type: 'rect', x: bx - 110 * zoom, y: by - 178 * zoom, w: 220 * zoom, h: 36 * zoom, tag });
      }
    }
    for (const f of (b.fires || [])) {
      const [sx, sy] = toS(f.x, f.y);
      out.push({ type: 'circle', x: sx, y: sy, r: f.r * zoom, tag });
    }
    for (const f of (b.falls || [])) {
      const [sx, sy] = toS(f.x, f.y);
      out.push({ type: 'circle', x: sx, y: sy, r: f.r * zoom, tag });
    }
    return out;
  }

  _collectHudAvoid(cam, sw, sh, extra) {
    const ship = this.players && this.players[0] ? this.players[0].ship : null;
    const player = this.players && this.players[0] ? this.players[0] : null;
    const count = this.players ? this.players.length : 1;
    const avoid = this.hud ? this.hud.hudObstacles(sw, sh, extra, { ship, player, count }) : [];
    // 激活中的摇杆（外圈 + 杆头全包络）
    const jr = (CONFIG.joystick.radius || 68) + (CONFIG.joystick.knobRadius || 30) + 14;
    if (this.input && this.input.channels) {
      for (const ch of this.input.channels) {
        if (ch && ch.active) {
          avoid.push({
            type: 'circle', x: ch.originX, y: ch.originY, r: jr, tag: 'joystick',
            // 避让用外扩包络（含杆头行程）；重叠统计用实际画出来的底盘圈 + 杆头圈
            reportShapes: [
              { type: 'circle', x: ch.originX, y: ch.originY, r: CONFIG.joystick.radius || 68 },
              { type: 'circle', x: ch.knobX, y: ch.knobY, r: CONFIG.joystick.knobRadius || 30 },
            ],
          });
        }
      }
    }
    // 道具槽（含标题与说明区）
    if (this.players) {
      for (const s of this.itemSlots(sw)) {
        const p = this.players[s.playerId];
        if (p && p.items && p.items.length) {
          avoid.push({ type: 'rect', x: s.x - 4, y: s.y - 16, w: s.w + 8, h: s.h + 20, tag: 'other' });
        }
      }
    }
    // BOSS 预警（血条/横幅由 hudObstacles 给；这里是世界危险区 + 招式名）
    for (const s of this._bossWarningObstacles(cam)) avoid.push(s);
    return avoid;
  }

  render() {
    const ui = this.ctx;
    setUiScale(this.settings ? this.settings.textScale : 1);
    patchContext(ui);
    if (this.uikit && this.uikit.active) {
      this.uikit.render(ui, this.viewW, this.viewH);
      return;
    }
    const lowRes = this.renderScale < 1 && !!this.worldCtx;
    let ctx = lowRes ? this.worldCtx : this.ctx;
    const cam = this.camera;

    // ── 主菜单：海面做背景 + 菜单 UI
    if (this.scene === 'menu') {
      // 世界层未就绪时只画菜单（主视觉底图由 menu 自己铺满，视觉一致）
      if (!this._worldReady) { this.menu.render(ui, this.seed); this._renderBakeOverlay(ui); return; }
      if (this._seaFallback) {
        this._renderSea2D(ctx, cam, this.sea);
      } else {
        this.seaGL.render(cam, this.sea, null);
        ctx.drawImage(this.glCanvas, 0, 0, this.viewW, this.viewH);
      }
      this.seaLife.render(ctx, cam, this.viewW, this.viewH);
      if (lowRes) ui.drawImage(this.worldCanvas, 0, 0, this.viewW, this.viewH);
      this.menu.render(ui, this.seed);
      if (this._menuTrans) drawTransitionOverlay(ui, this.viewW, this.viewH, this._menuTrans.t / Math.max(0.001, this._menuTrans.dur), { kind: 'menu' });
      return;
    }

    // 震屏 + 定向后坐：临时偏移相机（GL 与 2D 共用同一偏移，画面一致）
    const baseX = cam.x, baseY = cam.y;
    cam.x += cam.kickX || 0;
    cam.y += cam.kickY || 0;
    if (cam.shake > 0.2) {
      cam.x += (Math.random() - 0.5) * cam.shake;
      cam.y += (Math.random() - 0.5) * cam.shake;
    }

    let _t0 = Date.now();

    // ① 海面：海底 + 水面两趟（GL 内混合，输出不透明）→ 2D；无 WebGL 走 2D 兜底
    if (this._seaFallback) {
      this._renderSea2D(ctx, cam, this.sea);
    } else {
      this.seaGL.render(cam, this.sea, this.ship);
      ctx.drawImage(this.glCanvas, 0, 0, this.viewW, this.viewH);
    }
    this._profMark('sea');
    this._profMark('composite');
    // ①.3 水面碎光 / ①.35 水下体积光：屏幕空间、不受镜头缩放影响，压在世界实体下面
    this._renderWaterDapple(ctx);
    this._renderGodRays(ctx);
    const _t1 = Date.now();
    // 世界层统一按镜头倍率放大；开火缩放脉冲只作用在世界层，HUD 不抖
    const zoom = (cam.zoom || 1) * (1 + (cam.punchK || 0));
    ctx.save();
    if (zoom !== 1) ctx.scale(zoom, zoom);
    // ①.4 逐图水体结构：环礁浅水/冰板/渔村暖水/墓场浑水/裂谷吸力纹
    // 画在通用水面之上、实体之下；每张图的水面"结构"不同，不只是换色
    renderBiomeWater(ctx, cam, this.mapGen.map, this._biome, this.sea.time, this.renderTier);
    this._renderMapSeal(ctx, cam);
    this._renderInkWaves(ctx, cam);

    // ①.5 雾墙边界（§6.3）：边缘浓雾 + 四角灯塔微光，进雾前先看见"危险"
    this._renderFog(ctx, cam);
    // ①.6 洋流航道（§7.1 第③层）：水面流线，读得出"往哪边推"
    this._renderCurrents(ctx, cam);
    // ①.65 深渊裂谷：压在水面之下、地标之上，读成"这张图有深沟"
    this._renderTrench(ctx, cam);
    // ①.7 海洋雪：三层视差微粒，补水下纵深（纯氛围）
    this._renderMarineSnow(ctx, cam);
    // ①.8 顺浪方向（§6.2 借浪）：贴船画出浪的下坡方向，解释 HUD 的「顺浪 +26%」
    this._renderRideCue(ctx, cam);
    // P19-05 奇观水下层：只在实体之下铺光/裂纹/潮纹，不挡任何预警
    if (this.spectacle && !this.online) this.spectacle.render(ctx, cam, this.sea.time, 'under');

    // ② 水下生物与鲨鱼暗影（半透明剪影，画在水面之上但按"水下"处理）
    this.seaLife.render(ctx, cam, this.viewW, this.viewH);
    this.shark.renderUnder(ctx, cam, this.sea, this.images);

    // ③ 鲨鱼破水特效
    this.shark.renderOver(ctx, cam);
    this._profMark('sea');
    const _t2 = Date.now();

    // ⑤ 地图资源：宝箱区（发光漩涡底纹+宝箱）与道具点（浮标灯）
    this._renderChest(ctx, cam);
    this._drawItemNodes(ctx, cam);
    // 局内事件的世界标记：先看见"这里有事可做"，再决定靠不靠过去
    if (this.runEvents) this.runEvents.render(ctx, cam, this.sea.time);

    // ③ 地标生态（海藻/沉船/浮标在水面，灯塔在礁石之上）
    this._renderLandmarks(ctx, cam, 'under');

    // ③ 礁石（暗黑岩礁+湿面受光+撞礁白沫）
    this._renderRocks(ctx, cam);
    this._renderLandmarks(ctx, cam, 'over');
    // BOSS 主体压在地标之上（仍在鱼群/弹道/船体之下），避免被渔屋/浮标遮住剪影
    if (this.boss) this.boss.renderUnder(ctx, cam, this.sea, this.images);
    // 专属事件交互圈压在地貌之上，避免被珊瑚/浮冰/残骸盖住
    if (this.runEvents && this.runEvents.renderOver) this.runEvents.renderOver(ctx, cam, this.sea.time);
    if (this.contractBoard && this.contractBoard.render) this.contractBoard.render(ctx, cam, this.sea.time);
    this._renderGulls(ctx, cam);
    // P21-12：背景退后 + 逐图大气色/动态环境 + 玩家聚焦微光（只绘制，不动逻辑）
    this._renderSceneMood(ctx, cam, this.sea.time);

    // ④ 尾迹与船头白沫：泡沫压成扁椭圆，船头水花带一点向上的水芒
    for (const p of this.wakeParticles) {
      const px = p.x - cam.x, py = p.y - cam.y;
      const k = Math.max(0, p.t);
      if (k <= 0) continue;
      if (p.bow) {
        ctx.save();
        const a = Math.atan2(p.vy || 0, p.vx || 0);
        ctx.translate(px, py);
        ctx.rotate(a);
        ctx.globalAlpha = k * 1.25;
        ctx.fillStyle = ART.paper;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.8, p.r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * 0.5;
        ctx.beginPath();
        ctx.ellipse(-p.r * 0.6, 0, p.r * 1.1, p.r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = k * 0.38;
        ctx.strokeStyle = ART.verdigLight;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(px, py, p.r * 1.25, p.r * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = k * 0.16;
        ctx.fillStyle = ART.paper;
        ctx.beginPath();
        ctx.ellipse(px, py, p.r * 1.25, p.r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // ⑤ 诱灯圈 → 道具点 → 经验荧光 → 鱼群 → 炮弹/火光 → 船 → 闪电
    for (const p of this.players) {
      if (!this.online && !p.wreck) p.lantern.render(ctx, cam);
    }
    this._drawItemNodes(ctx, cam);
    this._renderOrbs(ctx, cam);
    this._renderVortex(ctx, cam);
    for (const p of this.players) {
      if (!this.online && !p.wreck) p.whirlpool.render(ctx, cam);
    }
    // 油污区画在水面、鱼群下方；组合特效（电弧/爆燃/碎冰）压在鱼群与船体之下
    statusSystem.renderGround(ctx, cam);
    renderShipRules(ctx, cam, this);
    renderHullMods(ctx, cam, this);
    this._renderItemFields(ctx, cam);
    this._renderEliteFx(ctx, cam, 'entry');
    // ── 高频战斗特效层（电弧/连锁/冲击/水花）统一放在实体之前：
    //    玩家船、敌鱼、BOSS 的轮廓永远压在这些白线上，可读性优先于华丽度。
    statusSystem.renderFx(ctx, cam, this.players[0] ? this.players[0].ship : null);
    // P19-08：玩家水雷/深弹落点等友方琥珀区统一叠「实线双环 + 同心涟漪 + 8 向刻线」语言
    this._renderPlayerFriendlyZones(ctx, cam);
    if (!this.online) {
      for (const p of this.players) {
        p.frost.render(ctx, cam);
        p.lightning.render(ctx, cam);
        if (!p.wreck) p.dolphin.render(ctx, cam);
        if (!p.wreck) p.tentacle.render(ctx, cam);
        p.charge.render(ctx, cam);
        p.mine.render(ctx, cam);
        p.beacon.render(ctx, cam);
        p.ballista.render(ctx, cam);
        p.whalesong.render(ctx, cam);
        p.trawl.render(ctx, cam);
        p.depthcharge.render(ctx, cam);
        p.whaleoil.render(ctx, cam);
        p.cleaver.render(ctx, cam);
        p.tether.render(ctx, cam);
        p.ricochet.render(ctx, cam);
      }
    }
    this.fx.render(ctx, cam);
    // 攻击特效层：三段式爆点/残影/冲击环，世界层降级时跟随低分辨率合成
    this.vfx.render(ctx, cam);
    // P19-07 BOSS 三段舞台叠层：压在水面/战斗特效之上、鱼群与船体之下
    renderBossStageFx(ctx, cam, this);
    this._renderPickupFx(ctx, cam);
    // 鱼群实体压在所有战斗特效之上（同屏最大者优先不被遮挡）
    this.fishSchool.render(ctx, cam, this.sea, this.images);
    // 鱼的状态标记（引信冻结/母巢召唤）压在鱼身上、精英击破特效之下
    this._renderFishStatus(ctx, cam);
    // P19-05 奇观信号层：压在鱼群之上、船体与 BOSS 预警之下
    if (this.spectacle && !this.online) this.spectacle.render(ctx, cam, this.sea.time, 'over');
    this._renderEliteFx(ctx, cam, 'kill');
    // 声呐浮标（信息道具）：鱼群/鲨鱼/BOSS 高亮，穿雾读威胁
    if (this.players.some((p) => p.buffs.sonar > 0)) this._renderSonar(ctx, cam);
    // P18-C1：世界飘字（伤害/击杀）压在鱼群之上、BOSS 预警/弹幕与船体之下，
    // 并避让激活中的摇杆——保证预警、弹幕和操作区不被数字遮挡。
    if (this.scene !== 'result' && this.hud) {
      const hudExtraData = this.hudExtra(this.players[0]);
      const avoid = this._collectHudAvoid(cam, this.viewW, this.viewH, hudExtraData);
      this.hud.renderWorld(ctx, cam, this.players[0] ? this.players[0].ship : null, {
        w: this.viewW, h: this.viewH, avoid,
      });
    }
    for (const p of this.players) {
      if (p.actions) p.actions.renderWorld(ctx, cam, this.sea.time);
    }
    this.mode.renderWorld(ctx, this);
    // 跳浪落点预览：腾空时就画出落地伤害圈，告诉玩家"这一跳会砸到哪一圈"
    // P19-08：玩家友方区改用「琥珀实线双环+同心涟漪+8向刻线」，不再用移动虚线（避免与敌方危险区虚线混淆）
    for (const p of this.players) {
      if (p.wreck || !(p.ship.airborne > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const r = CONFIG.sea.jump.radius;
      const t = this.sea.time;
      this._drawFriendlyZone(ctx, sx, sy, r, t, {
        alpha: 0.76 + 0.1 * Math.sin(t * 6), phase: p.id * 1.3, tickW: 1.7,
      });
    }
    // 雾中灯塔：船周照明圈（暗角同步减弱，见 hud）
    for (const p of this.players) {
      if (p.wreck || !(p.buffs.light > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const r = CONFIG.items.lightRadius;
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.12;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 中毒：船周绿色毒雾（毒刺鱼命中后的持续伤害，必须看得见）
    for (const p of this.players) {
      if (p.wreck || !(p.ship.poison > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const a = t * 1.6 + i * 1.26;
        const rr = 20 + Math.sin(t * 2 + i) * 6;
        ctx.globalAlpha = 0.16 + 0.1 * Math.sin(t * 3 + i);
        ctx.fillStyle = '#8fd88a';
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.7, 4 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      // P19-08：中毒附加「点状虚线环」——灰度/色弱下与减速/护免的实线环区分
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#c8e89a';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([1.5, 5]);
      ctx.beginPath();
      ctx.arc(sx, sy, 31, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    // P19-08 减速：船尾双回退箭头 + 缺口实线环（不靠颜色；与中毒点线、护免双环、护盾分段弧区分）
    for (const p of this.players) {
      if (p.wreck) continue;
      const slowed = p.ship.inFog || p.ship.shock > 0 || (p.speedMul != null && p.speedMul < 0.999);
      if (!slowed) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      const back = (p.ship.angle || 0) + Math.PI;
      ctx.save();
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.85);
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(sx, sy, 29, 0.35, Math.PI * 2 - 0.35);
      ctx.stroke();
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sx, sy, 29, 0.35, Math.PI * 2 - 0.35);
      ctx.stroke();
      // 船尾两枚向后的实线箭头（速度下降的方向线索）
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const d = 34 + i * 8 + Math.sin(t * 5 + i) * 2;
        const ax = sx + Math.cos(back) * d;
        const ay = sy + Math.sin(back) * d;
        for (const s of [-1, 1]) {
          const a = back + s * 0.6;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax + Math.cos(a) * 7, ay + Math.sin(a) * 7);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // P19-08 护盾（寒潮护体）：船周三段厚实弧（分段=护盾纹样，与护免双整环/中毒点环区分）
    for (const p of this.players) {
      if (p.wreck) continue;
      const hasGuard = (p.weapons && (p.weapons.frost || 0) > 0);
      if (!hasGuard) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.5);
      for (let i = 0; i < 3; i++) {
        const a0 = i * (Math.PI * 2 / 3) + 0.16;
        const a1 = a0 + Math.PI * 2 / 3 - 0.32;
        ctx.strokeStyle = tokAlpha(C.inkWash, 0.82);
        ctx.lineWidth = 4.6;
        ctx.beginPath(); ctx.arc(0, 0, 36, a0, a1); ctx.stroke();
        ctx.strokeStyle = '#e8d8b4';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(0, 0, 36, a0, a1); ctx.stroke();
      }
      ctx.restore();
    }
    // 救生筏：船周缓慢上浮的青绿「＋」，把持续回血读出来（与中毒绿雾区分：更亮、向上飘）
    for (const p of this.players) {
      if (p.wreck || !(p.buffs.raft > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      const k = Math.min(1, p.buffs.raft / CONFIG.items.raft.time);
      ctx.save();
      ctx.strokeStyle = '#b8f4d8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.7 + i / 3) % 1;
        const xx = sx + Math.sin(t * 2 + i * 2.1) * 21;
        const yy = sy + 22 - ph * 52;
        ctx.globalAlpha = (1 - ph) * 0.75 * (0.45 + k * 0.55);
        ctx.beginPath();
        ctx.moveTo(xx - 4.2, yy);
        ctx.lineTo(xx + 4.2, yy);
        ctx.moveTo(xx, yy - 4.2);
        ctx.lineTo(xx, yy + 4.2);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 电麻：船周跳动的冷蓝电弧（电鳗命中后极速/转向下降，要让玩家知道"还没恢复"）
    for (const p of this.players) {
      if (p.wreck || !(p.ship.shock > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      ctx.save();
      ctx.globalAlpha = Math.min(0.72, 0.22 + p.ship.shock * 0.6);
      ctx.strokeStyle = '#9fe8ff';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const a = t * 14 + i * 2.1;
        const rr = 24 + (i % 2) * 7;
        const x0 = sx + Math.cos(a) * rr, y0 = sy + Math.sin(a) * rr * 0.8;
        const x1 = sx + Math.cos(a + 0.85) * (rr + 9), y1 = sy + Math.sin(a + 0.85) * (rr + 9) * 0.8;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo((x0 + x1) / 2 + Math.sin(a * 3 + i) * 5, (y0 + y1) / 2 + Math.cos(a * 2 + i) * 5);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 海鸟侦察：资源/宝箱的世界脉冲（小地图同步高亮）
    if (this.players.some((p) => p.buffs.recon > 0)) this._drawReconPulse(ctx, cam);
    // 幽灵帆/护免：船周淡蓝双环 + 4 枚菱形刻度（无伤窗口的非颜色线索）
    for (const p of this.players) {
      if (p.wreck || !(p.ship.invincible > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      const rr = 34 + Math.sin(t * 5) * 3;
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(t * 8) * 0.1;
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(sx, sy, rr - 5, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#e8f0ff';
      for (let i = 0; i < 4; i++) {
        const a = t * 1.6 + i * Math.PI / 2;
        const mx = sx + Math.cos(a) * rr;
        const my = sy + Math.sin(a) * rr;
        ctx.beginPath();
        ctx.moveTo(mx, my - 3); ctx.lineTo(mx + 3, my); ctx.lineTo(mx, my + 3); ctx.lineTo(mx - 3, my);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // 风暴缩圈：圈外压暗（能见度收缩到安全海域），圈边亮描边
    this._renderStorm(ctx, cam);

    // 玩家船体压在所有战斗特效之上：电弧/水花/冲击环都不得盖住船体轮廓
    for (const p of this.players) {
      if (p.wreck) continue;
      const psx = p.ship.x - cam.x, psy = p.ship.y - cam.y;
      const pr = p.ship.radius || 20;
      // P21-12：船底墨影（把船从海面托起来）+ 双人模式识别弧（1P 灯金 / 2P 青碧）
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#020a0c';
      ctx.beginPath();
      ctx.ellipse(psx + 3, psy + 6, pr * 1.28, pr * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (this.players.length > 1) {
        ctx.save();
        ctx.strokeStyle = p.id === 0 ? '#f0c060' : '#7fe0e8';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.arc(psx, psy, pr * 1.78, Math.PI * 0.16, Math.PI * 0.84);
        ctx.stroke();
        ctx.restore();
      }
      // 海藻斗篷：船体半透明，视觉上明确"隐身中"
      const cloaked = p.buffs.cloak > 0;
      if (cloaked) { ctx.save(); ctx.globalAlpha = 0.42; }
      p.ship.render(ctx, cam, this.sea.time, this.images, p);
      if (cloaked) ctx.restore();
    }

    // P19-04 进化演出：画在船体之上、BOSS 预警/弹幕与屏幕 HUD 之下：
    //   先让玩家看见标题与形变，再让预警圈/弹幕/击杀数/撤离倒计时压在最上层，互不遮挡。
    if (this.hud && this.hud.evo) {
      ctx.save();
      const z = zoom || 1;
      if (z !== 1) ctx.scale(1 / z, 1 / z);
      const p0 = this.players && this.players[0];
      const ex = p0 ? this.hudExtra(p0) : null;
      this.hud.renderEvolveBanner(ctx, this.viewW, this.viewH,
        ex ? { evacuating: ex.evacuating, finished: ex.finished } : null);
      ctx.restore();
    }
    // BOSS 预警/弹幕压在船体与进化演出之上，读得清、不被任何表演遮住
    if (this.boss) this.boss.renderOver(ctx, cam);
    for (const p of this.players) {
      if (!this.online) p.cannon.render(ctx, cam);
    }

    ctx.restore();
    this._profMark('entity');

    // 世界层降级：把低分辨率世界放大合成到主画布，之后的 UI 用原生 DPR 绘制
    if (lowRes) {
      ui.drawImage(this.worldCanvas, 0, 0, this.viewW, this.viewH);
      ctx = ui;
    }

    // 屏幕空间后处理：只保留极轻的色彩分级/暗角，压在 HUD 之下
    if (this.postfx) {
      // 径向聚焦以玩家船为中心：世界坐标 → 屏幕坐标
      const p0 = this.players[0];
      let focus = null;
      if (p0 && p0.ship && cam) {
        const z = cam.zoom || 1;
        focus = {
          x: (p0.ship.x - cam.x) * z + this.viewW / 2,
          y: (p0.ship.y - cam.y) * z + this.viewH / 2,
        };
      }
      this.postfx.render(ui, this.viewW, this.viewH, focus ? { focus } : undefined);
    }

    // P19-05 奇观屏外边缘指向：画在 HUD / 摇杆之下，不遮 BOSS 预警与操作
    if (this.spectacle && !this.online && this.scene !== 'result') {
      this.spectacle.renderScreen(ctx, this.viewW, this.viewH, this.sea.time);
    }
    // P20-04 升级三选图层级：遮罩先于 HUD / Boss 预警绘制，
    // 保证模态打开时战斗状态与 Boss 前摇预警仍然亮着可读，不被全屏遮罩吞掉。
    const lvLayer = !!(this.levelup && (this.levelup.active || this.levelup.isFading()));
    if (lvLayer) {
      if (this.settings) this.levelup.colorblind = !!this.settings.colorblind;
      this.levelup.renderBackdrop(ctx);
      if (this.boss && this.boss.active) {
        const bz = (cam.zoom || 1) * (1 + (cam.punchK || 0));
        ctx.save();
        if (bz !== 1) ctx.scale(bz, bz);
        this.boss.renderOver(ctx, cam);
        ctx.restore();
      }
    }
    // ⑥ 屏幕UI → 道具槽 → 摇杆（结算面板下隐藏，避免 HUD 与结算文案打架）
    if (this.scene !== 'result') {
      // 安全区适配：HUD/道具槽在扣除刘海/圆角后的矩形内排版；摇杆仍用整屏坐标
      const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const sw = Math.max(160, this.viewW - sa.left - sa.right);
      const sh = Math.max(160, this.viewH - sa.top - sa.bottom);
      ctx.save();
      ctx.translate(sa.left, sa.top);
      const ow = this.viewW, oh = this.viewH;
      this.viewW = sw;
      this.viewH = sh;
      // 升级/契约模态：压掉普通地图横幅与次要 HUD（道具槽/摇杆/小地图），只保留紧凑战斗状态条
      const modalActive = lvLayer || !!(this.contracts && this.contracts.activeOffer);
      if (this.hud) {
        this.hud.hideBanner = lvLayer;
        this.hud.modalCompact = modalActive;
      }
      this.mode.renderUI(this);
      if (!modalActive) {
        this._drawItems(ctx, sw);
        // 操作轴按钮：画在安全区内、道具槽之后，压不到 HUD 血条；热区用同一份几何
        if (this.players) {
          for (const p of this.players) {
            if (p.actions) p.actions.renderUI(ctx, sw, sh, p, this.players.length);
          }
        }
        this._renderPickupFly(ctx, sw, sa);
      }
      this.viewW = ow;
      this.viewH = oh;
      ctx.restore();
      if (!modalActive) this.input.render(ctx);
    }
    if (!(lvLayer || !!(this.contracts && this.contracts.activeOffer))) {
      // 非模态帧显式复位，避免下一帧模态关闭后 HUD 仍停在紧凑态
      if (this.hud && this.hud.modalCompact) this.hud.modalCompact = false;
    }

    // 升级三选一：只画卡面内容（遮罩已在 HUD 之前）；Boss 预警前摇再压一层，绝不被卡片遮住
    if (lvLayer) {
      this.levelup.render(ctx, { backdrop: false });
      if (this.boss && this.boss.active
        && (this.boss.state === 'telegraph' || this.boss.state === 'rise' || this.boss.moveLabelT > 0)) {
        const bz = (cam.zoom || 1) * (1 + (cam.punchK || 0));
        ctx.save();
        if (bz !== 1) ctx.scale(bz, bz);
        this.boss.renderOver(ctx, cam);
        ctx.restore();
      }
    }

    // 撤离结算（成功/沉船共用同一面板）
    if (this.scene === 'result' && this.result.active) this.result.render(ctx);

    // P20-09 暂停纸签按钮 / 暂停面板（屏幕层，安全区坐标换算）
    if (this.scene === 'game' && !lvLayer) {
      const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const sw = Math.max(160, this.viewW - sa.left - sa.right);
      const sh = Math.max(160, this.viewH - sa.top - sa.bottom);
      if (this.paused) {
        this._renderPauseOverlay(ui, this.viewW, this.viewH);
      } else if (!this.online && this.players && this.players.length && !this.finished) {
        this._renderPauseButton(ui, sa, sw, sh);
      }
    }
    // Boss 入场后转场（统一 0.36s / 减少动效 0.12s，不锁输入）
    if (this.scene === 'game' && this._bossTrans) {
      drawTransitionOverlay(ui, this.viewW, this.viewH, this._bossTrans.t / Math.max(0.001, this._bossTrans.dur), { kind: 'boss' });
    }
    this._profMark('hud');

    // 进局转场（统一 0.36s / 减少动效 0.12s）：从墨色海面过渡到战斗画面
    if (this.scene === 'game' && this.fade > 0) {
      drawTransitionOverlay(ui, this.viewW, this.viewH, 1 - this.fade, { kind: 'enter' });
    }

    // 恢复相机（震屏偏移只在渲染期生效）
    cam.x = baseX;
    cam.y = baseY;

    // 分段耗时剖面（_showProf 常显；profStart/profReport 供自动化测量取分位数）
    if (this._showProf) {
      const s = this._prof.samples[this._prof.samples.length - 1];
      ctx.save();
      ctx.fillStyle = 'rgba(255,180,120,0.85)';
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      if (s) {
        ctx.fillText(
          `frame=${s.frame.toFixed(1)} upd=${s.update.toFixed(1)} ren=${s.render.toFixed(1)} | `
          + `sea=${s.sea.toFixed(1)}(${(100 * s.sea / (s.frame || 1)).toFixed(0)}%) `
          + `ent=${s.entity.toFixed(1)}(${(100 * s.entity / (s.frame || 1)).toFixed(0)}%) `
          + `ai=${s.ai.toFixed(1)}(${(100 * s.ai / (s.frame || 1)).toFixed(0)}%) `
          + `hud=${s.hud.toFixed(1)}(${(100 * s.hud / (s.frame || 1)).toFixed(0)}%)`,
          20, this.viewH - 66);
      } else {
        const _t3 = Date.now();
        ctx.fillText(`water=${_t1 - _t0}ms life=${_t2 - _t1}ms world=${_t3 - _t2}ms total=${_t3 - _t0}ms`, 20, this.viewH - 66);
      }
      ctx.restore();
    }
  }

  // 拾取反馈（P20-08）：灯金菱形扩散 + 短刻线火花，不再画圆形扩散环/发光
  _renderPickupFx(ctx, cam) {
    for (const f of this._pickupFx) {
      const k = 1 - Math.max(0, f.t) / f.max; // 0→1
      const x = f.x - cam.x, y = f.y - cam.y;
      const ghost = f.kind === 'ghost';
      const col = ghost ? ART.paperLight : ART.amber;
      const r = 12 + k * 34;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // 8 向短刻线（无圆点）
      ctx.strokeStyle = ART.paperLight;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const r0 = 10 + k * 22, r1 = r0 + 7 * (1 - k * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.82);
        ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.82);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 拾取图标飞向槽位：屏幕空间二次贝塞尔弧线，落位时点亮槽位（灯金墨线，无圆形发光）
  _renderPickupFly(ctx, sw, sa) {
    if (!this._pickupFly.length) return;
    const slots = this.itemSlots(sw);
    ctx.save();
    for (const f of this._pickupFly) {
      const sx = f.sx - sa.left, sy = f.sy - sa.top;
      const slot = slots.find((s0) => s0.playerId === f.playerId) || slots[0];
      const ex = slot.x + 18 + Math.max(0, f.slot) * 36;
      const ey = slot.detail ? slot.y + (slot.h > 32 ? 15 : 13) : slot.y + slot.h / 2;
      const k = Math.min(1, f.t / f.dur);
      const ease = 1 - Math.pow(1 - k, 2);
      const mx = (sx + ex) / 2, my = (sy + ey) / 2;
      let nx = -(ey - sy), ny = ex - sx;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len; ny /= len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const cx = mx + nx * 60, cy = my + ny * 60;
      const bez = (u) => {
        const iu = 1 - u;
        return [
          iu * iu * sx + 2 * iu * u * cx + u * u * ex,
          iu * iu * sy + 2 * iu * u * cy + u * u * ey,
        ];
      };
      const img = this.images && this.images.get
        ? this.images.get(f.kind === 'light' ? 'lantern' : f.kind)
        : null;
      const sc = 36 * (1 - ease * 0.5);
      // 拖尾：短菱形刻度，不用发光团
      for (let j = 3; j >= 1; j--) {
        const u = Math.max(0, ease - j * 0.1);
        const [tx, ty] = bez(u);
        ctx.globalAlpha = 0.34 * (1 - j / 4);
        ctx.fillStyle = ART.amberLight;
        const rr = sc * 0.16;
        ctx.beginPath();
        ctx.moveTo(tx, ty - rr); ctx.lineTo(tx + rr, ty); ctx.lineTo(tx, ty + rr); ctx.lineTo(tx - rr, ty);
        ctx.closePath(); ctx.fill();
        if (img) {
          ctx.globalAlpha *= 0.7;
          ctx.drawImage(img, tx - sc * 0.35, ty - sc * 0.35, sc * 0.7, sc * 0.7);
        }
      }
      const [x, y] = bez(ease);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(k * Math.PI) * 0.24);
      // 墨底菱形托 + 灯金描边：暗海/低画质下轮廓也清楚
      const rad = sc * 0.62;
      ctx.fillStyle = 'rgba(6,22,27,0.86)';
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, -rad); ctx.lineTo(rad, 0); ctx.lineTo(0, rad); ctx.lineTo(-rad, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = ART.amber;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (img) ctx.drawImage(img, -sc / 2, -sc / 2, sc, sc);
      else {
        ctx.fillStyle = ITEM_COLOR[f.kind] || ART.amber;
        ctx.beginPath();
        ctx.moveTo(0, -sc / 2); ctx.lineTo(sc / 2, 0); ctx.lineTo(0, sc / 2); ctx.lineTo(-sc / 2, 0);
        ctx.closePath(); ctx.fill();
        inkStroke(ctx, 1.6, ART.ink);
      }
      ctx.restore();
      if (k > 0.8) {
        ctx.globalAlpha = ((k - 0.8) / 0.2) * 0.6;
        ctx.strokeStyle = ART.amberLight;
        ctx.lineWidth = 2;
        const rr = 8 + (k - 0.8) * 30;
        ctx.beginPath();
        ctx.moveTo(ex, ey - rr); ctx.lineTo(ex + rr, ey); ctx.lineTo(ex, ey + rr); ctx.lineTo(ex - rr, ey);
        ctx.closePath(); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 2D 海面兜底：无 WebGL 时复用已烘焙海床贴图 + 群系水色 + 低开销动态浪线
  _renderSea2D(ctx, cam, sea) {
    const W = CONFIG.world.width, H = CONFIG.world.height;
    const m = this.mapGen && this.mapGen.map;
    const pal = (m && m.palette) || {};
    const water = pal.water || {};
    const tint = water.tint || { r: 30, g: 96, b: 110 };
    const k = water.k == null ? 0.35 : water.k;
    const vw = this.viewW, vh = this.viewH;
    const t = sea ? sea.time : 0;
    const surge = sea && sea.surge ? sea.surge : 1;
    ctx.save();
    const cv = this.seabed && this.seabed.canvas;
    if (cv) {
      const sx = Math.max(0, cam.x / W * cv.width);
      const sy = Math.max(0, cam.y / H * cv.height);
      const sw = Math.max(1, cam.viewW / W * cv.width);
      const sh = Math.max(1, cam.viewH / H * cv.height);
      ctx.drawImage(cv, sx, sy, sw, sh, 0, 0, vw, vh);
    } else {
      ctx.fillStyle = '#071a20';
      ctx.fillRect(0, 0, vw, vh);
    }
    // 水体色：上浅下深，与 GL 水色的低饱和冷调保持一致
    const g = ctx.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, `rgba(${tint.r},${tint.g},${tint.b},${(0.34 + k * 0.35).toFixed(3)})`);
    g.addColorStop(1, `rgba(${Math.round(tint.r * 0.62)},${Math.round(tint.g * 0.62)},${Math.round(tint.b * 0.62)},${(0.52 + k * 0.28).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);
    // 动态浪线：随海面时间平移，风暴档加深加厚（低特效时只留 2 条）
    const lines = this._fxReduced() || this.renderTier === 'low' ? 2 : 7;
    ctx.lineWidth = 1.2 + Math.min(1.2, surge * 0.5);
    for (let i = 0; i < lines; i++) {
      const seed = (i * 97) / Math.max(1, lines);
      const y = (((seed + t * (0.012 + i * 0.0016)) % 1) * (vh + 90)) - 45;
      ctx.strokeStyle = `rgba(214,242,244,${(0.07 + 0.06 * Math.sin(t * 0.5 + i * 1.7)).toFixed(3)})`;
      ctx.beginPath();
      for (let x = -20; x <= vw + 20; x += 32) {
        const yy = y + Math.sin((x + t * 34 + i * 53) * 0.018 + i) * (5 + 2 * surge)
          + Math.sin((x - t * 22) * 0.007 + i * 1.7) * 4;
        if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // 左上主光斜向柔光：保持与全局主光一致的受光方向
    const lg = ctx.createLinearGradient(0, 0, vw * 0.7, vh * 0.8);
    lg.addColorStop(0, 'rgba(190,232,224,0.075)');
    lg.addColorStop(0.55, 'rgba(180,220,214,0.02)');
    lg.addColorStop(1, 'rgba(180,220,214,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  // 水面碎光：一次性生成柔光斑平铺图，逐帧只平移/平铺（低端档关闭）
  _renderWaterDapple(ctx) {
    if (this.renderTier === 'low' || this._fxReduced()) return;
    if (!this._dapple) {
      const S = 256;
      let c = null;
      try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
      if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
      if (!c) return;
      c.width = c.height = S;
      const g2 = c.getContext('2d');
      const wrap = [[0, 0], [-S, 0], [S, 0], [0, -S], [0, S], [-S, -S], [S, -S], [-S, S], [S, S]];
      for (let i = 0; i < 96; i++) {
        const x = (i * 97.13) % S;
        const y = (i * 57.71) % S;
        const r = 6 + ((i * 17) % 17);
        for (const [ox, oy] of wrap) {
          const gr = g2.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, r);
          gr.addColorStop(0, 'rgba(214,242,236,0.42)');
          gr.addColorStop(0.55, 'rgba(196,232,226,0.14)');
          gr.addColorStop(1, 'rgba(190,228,222,0)');
          g2.fillStyle = gr;
          g2.beginPath();
          g2.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          g2.fill();
        }
      }
      this._dapple = ctx.createPattern(c, 'repeat');
      if (!this._dapple) return;
    }
    const W = this.viewW, H = this.viewH, t = this.sea.time;
    const ox = ((-this.camera.x * 0.18 + t * 5) % 256 + 256) % 256;
    const oy = ((-this.camera.y * 0.18 + t * 3) % 256 + 256) % 256;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.065;
    ctx.translate(ox - 256, oy - 256);
    ctx.scale(0.95, 0.95);
    ctx.fillStyle = this._dapple;
    ctx.fillRect(0, 0, (W + 512) / 0.95, (H + 512) / 0.95);
    ctx.restore();
  }

  // 水下体积光：从左上（全局主光方向）斜射的几束柔光，纯氛围
  _renderGodRays(ctx) {
    if (this._fxReduced()) return;
    const W = this.viewW, H = this.viewH;
    const t = this.sea.time;
    const beams = this.renderTier === 'low' ? 2 : this.renderTier === 'mid' ? 3 : 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 左上角的太阳光晕：解释"光从哪来"，也把整屏从死黑里拉起来
    const sg = ctx.createRadialGradient(W * 0.08, -H * 0.2, 20, W * 0.08, -H * 0.2, W * 0.7);
    sg.addColorStop(0, 'rgba(176,224,218,0.06)');
    sg.addColorStop(0.45, 'rgba(150,206,202,0.022)');
    sg.addColorStop(1, 'rgba(140,200,198,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
    // 光柱：每束画三层由宽到窄的四边形，边缘自然变软
    for (let i = 0; i < beams; i++) {
      const k = beams === 1 ? 0 : i / (beams - 1);
      const drift = Math.sin(t * 0.11 + i * 1.9) * 26;
      const x0 = W * (-0.05 + 0.17 * k) + drift;
      const w0 = 26 + i * 15;
      const dy = H * 1.5, dx = dy * 0.9;   // 左上主光 → 向右下 45°
      for (let L = 0; L < 3; L++) {
        const wk = 1 + (2 - L) * 0.42;              // 外宽内窄
        const ak = L === 0 ? 0.26 : L === 1 ? 0.45 : 1;
        const g = ctx.createLinearGradient(x0, -H * 0.18, x0 + dx, dy);
        g.addColorStop(0, `rgba(200,236,230,${(0.024 * ak).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(184,226,220,${(0.013 * ak).toFixed(3)})`);
        g.addColorStop(1, 'rgba(172,216,212,0)');
        const halfTop = w0 * wk * 0.5;
        const halfBot = w0 * wk * 0.95;
        const cx0 = x0 + w0 * 0.5;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx0 - halfTop, -H * 0.18);
        ctx.lineTo(cx0 + halfTop, -H * 0.18);
        ctx.lineTo(cx0 + dx + halfBot, dy);
        ctx.lineTo(cx0 + dx - halfBot, dy);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 海洋雪：三层视差微粒 + 少量柔光大颗粒，补水下纵深（纯氛围，不参与判定）
  _renderMarineSnow(ctx, cam) {
    if (this._fxReduced()) return;
    const W = this.viewW + 80, H = this.viewH + 80;
    const t = this.sea.time;
    const wrap = (v, m) => ((v % m) + m) % m;
    const layers = this.renderTier === 'low' ? 1 : 3;
    ctx.save();
    for (let layer = 0; layer < layers; layer++) {
      const par = 0.1 + layer * 0.12;
      const n = 16 + layer * 9;
      const a0 = 0.05 + layer * 0.035;   // 低透明浮游颗粒，不再像白色噪点
      for (let i = 0; i < n; i++) {
        const sx = ((i * 37 + layer * 13) % 97) / 97;
        const sy = ((i * 61 + layer * 29) % 89) / 89;
        const drift = t * (3 + layer * 2.6);
        const x = wrap(sx * W + drift + cam.x * par, W) - 40;
        const y = wrap(sy * H + Math.sin(t * 0.35 + i * 1.7 + layer) * 14 + cam.y * par, H) - 40;
        const rr = 1 + layer * 0.7 + ((i * 13) % 7) / 10;
        ctx.globalAlpha = a0 * (0.7 + 0.3 * Math.sin(t * 0.45 + i * 2.1));   // 低频闪烁
        ctx.fillStyle = '#bcdfda';
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 少量带柔光的大颗粒：给近景一点"悬浮物"的实感
    const bigN = this.renderTier === 'low' ? 0 : 7;
    for (let i = 0; i < bigN; i++) {
      const sx = ((i * 53) % 71) / 71;
      const sy = ((i * 29) % 67) / 67;
      const x = wrap(sx * W + t * 5 + cam.x * 0.32, W) - 40;
      const y = wrap(sy * H + t * 1.6 + cam.y * 0.32, H) - 40;
      ctx.fillStyle = '#cfebe6';
      ctx.globalAlpha = 0.08;
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.03;
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _renderChest(ctx, cam) {
    const chest = this.mapGen.map.chest;
    if (!chest) return;
    const px = chest.x - cam.x, py = chest.y - cam.y;
    const t = this.sea.time;
    const c = this._chest || { fired: false, t: 0 };
    const openK = c.fired ? Math.min(1, c.t / 0.7) : 0;
    const ease = 1 - Math.pow(1 - openK, 3);
    const pulse = 0.5 + Math.sin(t * 2) * 0.15;

    ctx.save();

    // P20-08：宝箱区用灯金四芒刻线 + 菱形框定（去圆形底光，不与敌方预警圈混淆）
    ctx.save();
    ctx.globalAlpha = (0.55 + 0.25 * ease) * pulse + 0.2;
    ctx.strokeStyle = ART.amber;
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * (chest.r * 0.92 + ease * 6), py + Math.sin(a) * (chest.r * 0.72 + ease * 4));
      ctx.lineTo(px + Math.cos(a) * (chest.r * 1.30 + ease * 10), py + Math.sin(a) * (chest.r * 1.02 + ease * 8));
      ctx.stroke();
    }
    ctx.globalAlpha *= 0.6;
    const dR = chest.r * 1.02;
    ctx.beginPath();
    ctx.moveTo(px, py - dR * 0.78); ctx.lineTo(px + dR, py); ctx.lineTo(px, py + dR * 0.78); ctx.lineTo(px - dR, py);
    ctx.closePath(); ctx.stroke();
    ctx.restore();

    // 开箱扩散：墨线 + 灯金菱形（非圆环）
    if (c.fired && c.t < 1.2) {
      const q = c.t / 1.2;
      const rr = 26 + q * 92;
      ctx.save();
      ctx.globalAlpha = (1 - q) * 0.7;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(px, py - rr * 0.72); ctx.lineTo(px + rr, py); ctx.lineTo(px, py + rr * 0.72); ctx.lineTo(px - rr, py);
      ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }

    // 光柱与放射光：掀盖后出现，数秒后收回成余晖
    if (ease > 0.02) {
      const fade = c.t > 2.2 ? Math.max(0.18, 1 - (c.t - 2.2) / 2.4) : 1;
      const beam = ctx.createLinearGradient(0, py - 150, 0, py + 4);
      beam.addColorStop(0, 'rgba(240,230,210,0)');
      beam.addColorStop(0.55, `rgba(217,164,65,${0.2 * ease * fade})`);
      beam.addColorStop(1, `rgba(240,230,210,${0.36 * ease * fade})`);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(px - 8, py - 4);
      ctx.lineTo(px - 26 - ease * 10, py - 150);
      ctx.lineTo(px + 26 + ease * 10, py - 150);
      ctx.lineTo(px + 8, py - 4);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.1 * ease * fade;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.26 + Math.sin(t * 0.5 + i) * 0.02;
        const len = 90 + (i % 3) * 34;
        ctx.beginPath();
        ctx.moveTo(px, py - 6);
        ctx.lineTo(px + Math.cos(a) * len, py - 6 + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 海底投影
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py + 12, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 上升的火星/尘埃：开箱瞬间最密，之后留一点余烬
    if (c.fired) {
      for (let i = 0; i < 12; i++) {
        const ph = (c.t * 0.9 + i * 0.31) % 1;
        const sx2 = px + Math.sin(i * 2.1 + c.t * 0.8) * (10 + ph * 26);
        const sy2 = py - 4 - ph * 82;
        ctx.globalAlpha = (1 - ph) * (c.t > 2.4 ? 0.25 : 0.8);
        ctx.fillStyle = i % 3 ? ART.amberLight : ART.paperLight;
        ctx.beginPath();
        ctx.arc(sx2, sy2, 1 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 箱体：木箱 + 铁箍 + 铜锁，盖子掀开露出内部暖光
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1.3, 1.3);
    if (!c.fired) ctx.rotate(Math.sin(t * 0.8) * 0.02);
    // 箱内腔体：只有掀盖后才露出，关闭时被盖子完全遮住
    if (ease > 0.02) {
      ctx.fillStyle = '#241507';
      ctx.beginPath();
      ctx.moveTo(-15, -6);
      ctx.lineTo(15, -6);
      ctx.lineTo(13, 3);
      ctx.lineTo(-13, 3);
      ctx.closePath();
      ctx.fill();
      const ig = ctx.createLinearGradient(0, -6, 0, 3);
      ig.addColorStop(0, `rgba(217,164,65,${0.25 * ease})`);
      ig.addColorStop(1, `rgba(240,200,120,${0.75 * ease})`);
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.moveTo(-14, -5);
      ctx.lineTo(14, -5);
      ctx.lineTo(12, 2.5);
      ctx.lineTo(-12, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.85 * ease;
      ctx.fillStyle = ART.amberLight;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-8 + i * 4, 0.5 + (i % 2) * 1.2, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // 箱体
    ctx.fillStyle = '#3a2717';
    ctx.fillRect(-19, 2, 38, 14);
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(-19, 2, 38, 4);
    ctx.fillStyle = 'rgba(255,220,150,0.10)';
    ctx.fillRect(-19, 2, 38, 1.5);
    ctx.fillStyle = '#2b2f31';
    for (const bx of [-11, 8]) ctx.fillRect(bx, 2, 3.5, 14);
    // 铜锁
    ctx.fillStyle = '#d9b264';
    ctx.fillRect(-3, 9, 6, 6);
    ctx.fillStyle = '#5a3d1c';
    ctx.fillRect(-1, 11, 2, 2);
    // 箱盖：抬起并纵向压扁，读作向后掀开
    ctx.save();
    ctx.translate(0, -4 - ease * 10);
    ctx.scale(1, 1 - ease * 0.35);
    ctx.fillStyle = '#7a5630';
    ctx.fillRect(-19, -10, 38, 11);
    ctx.fillStyle = '#8f6838';
    ctx.fillRect(-19, -10, 38, 3.5);
    ctx.fillStyle = '#2b2f31';
    for (const bx of [-11, 8]) ctx.fillRect(bx, -10.5, 3.5, 12);
    ctx.fillStyle = 'rgba(255,226,170,0.85)';
    ctx.fillRect(-2.5, -1.5, 5, 3);
    ctx.restore();
    // 箱体描边、铰链与侧提环
    ctx.strokeStyle = 'rgba(20,12,6,0.75)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-19.5, -6.5, 39, 23);
    ctx.strokeStyle = 'rgba(255,214,120,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-17.5, -4.5, 35, 19);
    ctx.fillStyle = '#d9b264';
    ctx.fillRect(-16, -8, 5, 3);
    ctx.fillRect(11, -8, 5, 3);
    ctx.strokeStyle = '#d9b264';
    ctx.lineWidth = 1.4;
    for (const hx of [-21, 19]) {
      ctx.beginPath();
      ctx.arc(hx, 8, 3.2, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
    }
    // 未开启时锁扣呼吸高光
    if (!c.fired) {
      ctx.globalAlpha = 0.5 + pulse * 0.5;
      ctx.fillStyle = '#ffe6ac';
      ctx.beginPath();
      ctx.arc(0, 12, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    ctx.restore();
  }

  // 礁石轮廓：种子化的不规则闭合曲线（中点二次平滑，避免六边形/复制感）
  _rockPath(ctx, rock, k = 1) {
    const sh = rock.shape || [1, 1, 1, 1, 1, 1];
    const n = 10;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ph = rock.phase || 0;
      // 两层低频扰动：让石头有长轴/尖角，避免每块都是同一颗土豆
      const asym = 1 + 0.2 * Math.sin(a * 2 + ph * 1.7) + 0.11 * Math.sin(a * 3 - ph);
      const wob = (sh[i % sh.length] * 0.62 + sh[(i + 2) % sh.length] * 0.38) * asym
        * (0.94 + 0.06 * Math.sin(a * 5 + ph));
      pts.push({
        x: Math.cos(a) * rock.r * k * wob * (rock.sx || 1),
        y: Math.sin(a) * rock.r * k * wob * (rock.sy || 1),
      });
    }
    ctx.beginPath();
    const last = pts[n - 1];
    ctx.moveTo((last.x + pts[0].x) / 2, (last.y + pts[0].y) / 2);
    for (let i = 0; i < n; i++) {
      const cur = pts[i], nxt = pts[(i + 1) % n];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) / 2, (cur.y + nxt.y) / 2);
    }
    ctx.closePath();
  }

  // 环境海鸟：盘旋在鱼群/补给点上方的鸥群——看得见鸟就说明下面有东西
  // 纯氛围：不参与战斗、没有血条、打不到；玩家靠近会惊飞（水面涟漪 + 鸟群散开）
  _initGulls() {
    const m = this.mapGen.map;
    this.gulls = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.min(m.width, m.height) * (0.12 + Math.random() * 0.4);
      this.gulls.push({
        x: m.center.x + Math.cos(a) * r,
        y: m.center.y + Math.sin(a) * r,
        home: null, homeX: m.center.x, homeY: m.center.y,
        ang: Math.random() * Math.PI * 2,
        rad: 52 + Math.random() * 46,
        orb: (Math.random() < 0.5 ? -1 : 1) * (0.36 + Math.random() * 0.34),
        ph: Math.random() * Math.PI * 2,
        flap: 1.1 + Math.random() * 0.8,
        size: 4.2 + Math.random() * 3.2,
        dir: 1,
        spawned: false,
        scared: 0, fx: 0, fy: 0, ripple: 0,
      });
    }
  }

  _updateGulls(dt) {
    if (!this.gulls || !this.camera || this._gullsFreeze) return;
    const cam = this.camera;
    const cx = cam.x + cam.viewW / 2;
    const cy = cam.y + cam.viewH / 2;
    // 视野内的可标记点：未拾取的补给 + 安静的海底鱼群
    const marks = [];
    for (const n of this.itemNodes || []) {
      if (!n.taken && Math.hypot(n.x - cx, n.y - cy) < 300) marks.push(n);
    }
    for (const s of (this.seaLife && this.seaLife.schools) || []) {
      if (Math.hypot(s.x - cx, s.y - cy) < 300) marks.push(s);
    }

    for (let i = 0; i < this.gulls.length; i++) {
      const g = this.gulls[i];
      // 最近的船：靠近鸥群就惊飞（鸟群散开 + 水面涟漪）
      let nd = Infinity, ship = null;
      for (const p of this.players || []) {
        if (p.wreck) continue;
        const s = p.ship;
        if (!s) continue;
        const d = Math.hypot(s.x - g.x, s.y - g.y);
        if (d < nd) { nd = d; ship = s; }
      }
      if (g.scared > 0) {
        g.scared -= dt;
        g.x += g.fx * dt;
        g.y += g.fy * dt;
        const damp = Math.max(0, 1 - dt * 1.1);
        g.fx *= damp;
        g.fy *= damp;
        g.ph += dt * g.flap * 11;       // 惊飞时扇翅明显加快
        if (g.scared <= 0) { g.pvx = 0; g.pvy = 0; }
      } else if (ship && nd < 120) {
        g.scared = 1.25;
        g.ripple = 0.7;
        // 涟漪落在它刚才盘旋的东西上：直接指认"这里下面有鱼/补给"
        let rp = null, rd = Infinity;
        for (const o of marks) {
          const d = Math.hypot(o.x - g.x, o.y - g.y);
          if (d < rd) { rd = d; rp = o; }
        }
        g.homeX = rp && rd < 220 ? rp.x : g.x;
        g.homeY = rp && rd < 220 ? rp.y : g.y;
        const a = Math.atan2(g.y - ship.y, g.x - ship.x) || Math.random() * Math.PI * 2;
        g.fx = Math.cos(a) * 260;
        g.fy = Math.sin(a) * 200 - 90;  // 斜向上飞走
      } else if (marks.length) {
        // 标记点上方盘旋：看得见"鸟圈"就说明下面有东西
        const mk = marks[i % marks.length];
        if (!g.spawned) {
          g.spawned = true;
          g.x = mk.x + Math.cos(g.ang) * g.rad;
          g.y = mk.y + Math.sin(g.ang) * g.rad * 0.62;
        }
        g.pvx = 0;
        g.pvy = 0;
        g.ang += g.orb * dt;
        const tx = mk.x + Math.cos(g.ang) * g.rad;
        const ty = mk.y + Math.sin(g.ang) * g.rad * 0.62;
        g.x += (tx - g.x) * Math.min(1, dt * 2.6);
        g.y += (ty - g.y) * Math.min(1, dt * 2.6);
        g.ph += dt * g.flap * 5.2;
        g.homeX = mk.x;
        g.homeY = mk.y;
      } else {
        // 视野里没有可标记点：朝最近的补给/鱼群巡航，不是无意义乱飘
        if (!g.pvx && !g.pvy) {
          let goal = null, gd = Infinity;
          for (const n of this.itemNodes || []) {
            if (n.taken) continue;
            const d = Math.hypot(n.x - g.x, n.y - g.y);
            if (d < gd) { gd = d; goal = n; }
          }
          for (const s2 of (this.seaLife && this.seaLife.schools) || []) {
            const d = Math.hypot(s2.x - g.x, s2.y - g.y);
            if (d < gd) { gd = d; goal = s2; }
          }
          const a = goal ? Math.atan2(goal.y - g.y, goal.x - g.x) : Math.random() * Math.PI * 2;
          const sp = 34 + (g.size - 4) * 6;
          g.pvx = Math.cos(a) * sp;
          g.pvy = Math.sin(a) * sp;
        }
        g.x += g.pvx * dt;
        g.y += g.pvy * dt;
        g.ph += dt * g.flap * 5.2;
        // 从画面另一侧绕回来，海面始终有鸟在飞
        if (g.x < cam.x - 60) g.x = cam.x + cam.viewW + 50;
        else if (g.x > cam.x + cam.viewW + 60) g.x = cam.x - 50;
        if (g.y < cam.y - 60) g.y = cam.y + cam.viewH + 50;
        else if (g.y > cam.y + cam.viewH + 60) g.y = cam.y - 50;
        g.spawned = true;
      }
      // 朝向：盘旋取切线方向，巡航取飞行方向，惊飞取逃跑方向
      const vxNow = g.scared > 0 ? g.fx : (marks.length ? -Math.sin(g.ang) * g.orb * g.rad : g.pvx);
      if (Math.abs(vxNow) > 4) g.dir = vxNow >= 0 ? 1 : -1;
      if (g.ripple > 0) g.ripple -= dt;
    }
  }

  _renderGulls(ctx, cam) {
    if (!this.gulls) return;
    for (const g of this.gulls) {
      // 惊飞涟漪：从盘旋点扩散一圈水纹，把"下面有鱼/补给"直接说清楚
      if (g.ripple > 0) {
        const rx = g.homeX - cam.x, ry = g.homeY - cam.y;
        const k = 1 - Math.max(0, g.ripple) / 0.7;
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.strokeStyle = '#dff6ff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 10 + k * 46, (10 + k * 46) * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // 惊飞时整体抬高：飞离水面而不是贴着水滑
      const up = g.scared > 0 ? Math.min(1, g.scared / 1.25) * 16 : 0;
      const x = g.x - cam.x, y = g.y - cam.y - up;
      if (x < -50 || x > cam.viewW + 50 || y < -50 || y > cam.viewH + 50) continue;
      const s = g.size;
      const dir = g.dir || 1;
      const flap = Math.sin(g.ph);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      // 水面淡影：给"飞在上方"的高度感
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = '#021014';
      ctx.beginPath();
      ctx.ellipse(s * 1.2, s * 2.6, s * 1.5, s * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // 双翼：翼尖随扇动上下（先描深色轮廓，与海面白沫拉开层次）
      const lift = flap * s * 0.55;
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass === 0 ? 0.45 : 0.92;
        ctx.strokeStyle = pass === 0 ? 'rgba(8,20,26,0.9)' : '#e8f4f6';
        ctx.lineWidth = pass === 0 ? Math.max(2.4, s * 0.62) : Math.max(1.2, s * 0.34);
        ctx.beginPath();
        ctx.moveTo(-s * 0.6, -lift * 0.35);
        ctx.quadraticCurveTo(-s * 1.6, -s * 0.8 - lift, -s * 2.4, -s * 0.15 - lift * 0.3);
        ctx.moveTo(s * 0.6, -lift * 0.35);
        ctx.quadraticCurveTo(s * 1.6, -s * 0.8 - lift, s * 2.4, -s * 0.15 - lift * 0.3);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.95;
      // 身体与翼尖
      ctx.fillStyle = '#f2fafb';
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.85, s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(70,96,104,0.85)';
      ctx.beginPath();
      ctx.arc(-s * 2.35, -s * 0.15 - lift * 0.3, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s * 2.35, -s * 0.15 - lift * 0.3, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 地标层：海藻 / 沉船 / 浮标（水面之上、礁石之下）与灯塔（礁石之上）
  // Boss 出水时 over 层地标自动让位（近处半透明，最低 0.18），低画质档共用同一路径，确保不挡 Boss 剪影
  _renderLandmarks(ctx, cam, layer) {
    const t = this.sea.time;
    const boss = this.boss && this.boss.active ? this.boss : null;
    for (const L of this.mapGen.map.landmarks || []) {
      const x = L.x - cam.x, y = L.y - cam.y;
      if (x < -260 || x > cam.viewW + 260 || y < -260 || y > cam.viewH + 260) continue;
      if (layer === 'under') {
        if (L.type === 'kelp') this._drawKelp(ctx, x, y, L, t);
        else if (L.type === 'wreck') this._drawWreck(ctx, x, y, L, t);
        else if (L.type === 'buoy') this._drawBuoy(ctx, x, y, L, t);
        else if (L.type === 'coral') this._drawCoral(ctx, x, y, L, t);
        else if (L.type === 'vent') this._drawVent(ctx, x, y, L, t);
        else if (L.type === 'debris') this._drawDebris(ctx, x, y, L, t);
        else if (L.type === 'crack') drawIceCrack(ctx, x, y, L, t);
        else if (L.type === 'net') drawNet(ctx, x, y, L, t, this.images);
        else if (L.type === 'shoal') drawShoal(ctx, x, y, L, t);
        else if (L.type === 'ember') drawEmber(ctx, x, y, L, t);
      } else if (layer === 'over') {
        const drawOver = () => {
          if (L.type === 'lighthouse') this._drawLighthouse(ctx, x, y, L, t);
          else if (L.type === 'hut') drawHut(ctx, x, y, L, t, this.renderTier, this.images);
          else if (L.type === 'boat') drawBoat(ctx, x, y, L, t, this.images);
        };
        if (boss) {
          const yieldR = 260 + (L.r || 52) * (L.scale || 1);
          const bd = Math.hypot(L.x - boss.x, L.y - boss.y);
          if (bd < yieldR) {
            ctx.save();
            ctx.globalAlpha = Math.max(0.18, Math.min(0.58, 0.18 + 0.40 * (bd / yieldR)));
            drawOver();
            ctx.restore();
            continue;
          }
        }
        drawOver();
      }
    }
  }

  // 深渊裂谷：只有漩涡图有 map.trench，其它图直接跳过
  // P18-E2：绘本浪纹——世界锚定的粗墨浪脊 + 纸色受光弧，把海面从"泥水渐变"拉回成画出来的海
  // P20-08：P20-06 海图徽章作为海床铜印（低透明度、压在实体与预警之下，只做海域身份）
  // P21-12 画面层级：在背景/地标/海鸟之后压一层薄墨，让实体（鱼群/弹幕/船）从背景里跳出来；
  // 再叠逐图主色与动态环境元素（确定性哈希，不消费 Math.random，不影响玩法随机流）。
  _renderSceneMood(ctx, cam, t) {
    const w = this.viewW, h = this.viewH;
    if (!(w > 0 && h > 0)) return;
    const tier = this.renderTier || 'high';
    const map = this.mapGen && this.mapGen.map;
    const style = (this._biome && this._biome.style) || (map && (map.styleId || (map.fx && map.fx.style))) || 'lagoon';
    const MOOD = {
      lagoon: [96, 208, 198, 0.065],
      strait: [150, 214, 238, 0.075],
      isles: [255, 194, 116, 0.060],
      abyss: [128, 196, 150, 0.065],
      vortex: [116, 126, 232, 0.080],
    };
    const M = MOOD[style] || MOOD.lagoon;
    ctx.save();
    // ① 背景压暗 + 顶部逐图主色：合并为一次全屏渐变填充（比两层全屏填充省一半像素带宽）
    const veil = tier === 'low' ? 0.10 : 0.16;
    const mix = (c, m, k) => Math.round(c * (1 - k) + m * k);
    // 只覆盖上半屏（45%）做背景退后与逐图主色；外圈压暗交给既有 postfx 径向聚焦，省全屏填充带宽
    const bandH = h * 0.45;
    const tint = ctx.createLinearGradient(0, 0, 0, bandH);
    tint.addColorStop(0, `rgba(${mix(3, M[0], 0.22)},${mix(13, M[1], 0.22)},${mix(15, M[2], 0.22)},${veil + M[3]})`);
    tint.addColorStop(0.6, `rgba(${mix(3, M[0], 0.10)},${mix(13, M[1], 0.10)},${mix(15, M[2], 0.10)},${veil})`);
    tint.addColorStop(1, 'rgba(3,13,15,0)');
    ctx.fillStyle = tint;
    ctx.fillRect(-24, -24, w + 48, bandH + 24);

    const mod = (v, m) => ((v % m) + m) % m;
    const h1 = (i, k) => {
      const v = Math.sin(i * 127.1 + k * 311.7 + 0.37) * 43758.5453;
      return v - Math.floor(v);
    };
    // ③ 逐图动态环境元素：每图至少 1 种常驻动态（低画质只保留最轻的一层）
    if (tier !== 'low') {
      if (style === 'lagoon') {
        // 环礁：暖色浅水光带 + 漂浮孢点
        for (let i = 0; i < 3; i++) {
          const y0 = mod(i * h * 0.27 + t * 7, h + 120) - 60;
          ctx.globalAlpha = 0.055 + 0.02 * Math.sin(t * 0.5 + i);
          ctx.strokeStyle = '#8fe0d2';
          ctx.lineWidth = 14 + i * 6;
          ctx.beginPath();
          for (let x = -20; x <= w + 20; x += 48) {
            const yy = y0 + Math.sin(x * 0.012 + t * 0.4 + i * 1.7) * 12;
            if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(214,238,196,0.15)';
        for (let i = 0; i < 10; i++) {
          const px = mod(i * 197 + Math.sin(t * 0.3 + i) * 26 - cam.x * 0.2, w + 30) - 15;
          const py = mod(i * 113 + t * (4 + (i % 3) * 2) - cam.y * 0.15, h + 30) - 15;
          ctx.fillRect(px, py, 1.6, 1.6);
        }
      } else if (style === 'strait') {
        // 冰裂海峡：斜向吹雪 + 冷雾带
        ctx.fillStyle = 'rgba(226,242,244,0.19)';
        for (let i = 0; i < 26; i++) {
          const px = mod(i * 173 + t * (26 + (i % 4) * 7) - cam.x * 0.35, w + 40) - 20;
          const py = mod(i * 97 + t * (18 + (i % 3) * 5) - cam.y * 0.35, h + 40) - 20;
          const sz = 1 + (i % 3) * 0.6;
          ctx.fillRect(px, py, sz * 1.8, sz);
        }
        const fy = mod(t * 5, h + 160) - 80;
        ctx.fillStyle = 'rgba(190,224,232,0.035)';
        ctx.fillRect(0, fy - 56, w, 112);
        ctx.fillStyle = 'rgba(190,224,232,0.04)';
        ctx.fillRect(0, fy - 22, w, 44);
      } else if (style === 'isles') {
        // 渔村浅滩：上升灯烬 + 暖色水雾
        for (let i = 0; i < 16; i++) {
          const px = mod(i * 211 + Math.sin(t * 0.35 + i) * 18 - cam.x * 0.3, w + 30) - 15;
          const life = mod(t * (0.12 + (i % 5) * 0.03) + h1(i, 3), 1);
          const py = h - mod(i * 67 + life * h * 0.9, h + 20) + 10;
          ctx.globalAlpha = Math.sin(life * Math.PI) * 0.35;
          ctx.fillStyle = i % 3 === 0 ? '#ffe0a0' : '#f0b060';
          ctx.beginPath();
          ctx.arc(px, py, 1.3 + (i % 3) * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(240,176,84,0.028)';
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
      } else if (style === 'abyss') {
        // 沉船墓场：低绿雾带 + 游魂微光
        for (let i = 0; i < 2; i++) {
          const fy = h * (0.38 + i * 0.24) + Math.sin(t * 0.25 + i * 2) * 14;
          ctx.fillStyle = i === 0 ? 'rgba(120,206,158,0.032)' : 'rgba(120,206,158,0.024)';
          ctx.fillRect(0, fy - h * 0.09, w, h * 0.18);
        }
        const fx = mod(t * 11 - cam.x * 0.2, w + 240) - 120;
        ctx.fillStyle = 'rgba(120,206,158,0.04)';
        ctx.fillRect(fx - w * 0.18, h * 0.32, w * 0.36, h * 0.34);
        ctx.fillStyle = 'rgba(176,240,196,0.20)';
        for (let i = 0; i < 9; i++) {
          const px = mod(i * 241 + Math.sin(t * 0.22 + i * 1.3) * 30 - cam.x * 0.28, w + 30) - 15;
          const py = mod(i * 131 + t * (3 + (i % 3) * 2) - cam.y * 0.2, h + 30) - 15;
          ctx.fillRect(px - 2, py, 4, 1);
          ctx.fillRect(px, py - 2, 1, 4);
        }
      } else if (style === 'vortex') {
        // 深渊裂谷：吸力暗流弧 + 深紫孢点
        for (let i = 0; i < 2; i++) {
          ctx.globalAlpha = 0.10 + 0.04 * Math.sin(t * 0.6 + i * 2.1);
          ctx.strokeStyle = i === 0 ? '#7d8cf0' : '#a08cf0';
          ctx.lineWidth = 2 + i;
          ctx.beginPath();
          for (let x = -30; x <= w + 30; x += 36) {
            const yy = h * (0.34 + i * 0.26) + Math.sin(x * 0.008 - t * (0.5 + i * 0.2) + i * 2.4) * (22 + i * 8);
            if (x === -30) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(170,160,255,0.20)';
        for (let i = 0; i < 10; i++) {
          const px = mod(i * 227 + t * (8 + (i % 4) * 4) - cam.x * 0.3, w + 30) - 15;
          const py = mod(i * 151 + t * (5 + (i % 3) * 3) - cam.y * 0.25, h + 30) - 15;
          ctx.fillRect(px, py, 1.8, 1.8);
        }
      }
      ctx.globalAlpha = 1;
    }
    // ④ 玩家聚焦微光：只提亮船周一小圈（不是环形描边），让玩家船是画面最亮处
    const p0 = this.players && this.players[0];
    if (p0 && p0.ship && !p0.wreck) {
      const sx = p0.ship.x - cam.x, sy = p0.ship.y - cam.y;
      const rr = (p0.ship.radius || 20) * 4.4;
      const fg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
      fg.addColorStop(0, 'rgba(255,224,168,0.085)');
      fg.addColorStop(0.55, 'rgba(255,214,150,0.03)');
      fg.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(sx, sy, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderMapSeal(ctx, cam) {
    const m = this.mapGen && this.mapGen.map;
    if (!m) return;
    const style = m.styleId || 'lagoon';
    const img = this.images && this.images.get(`p20Map_${style}`);
    if (!img) return;
    const x = m.center.x - cam.x, y = m.center.y - cam.y;
    const size = Math.min(400, Math.max(240, (m.midR || 520) * 0.72));
    if (x < -size || x > cam.viewW + size || y < -size || y > cam.viewH + size) return;
    const low = this.renderTier === 'low' || this._fxReduced();
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = low ? 0.045 : 0.075;
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  _renderInkWaves(ctx, cam) {
    const m = this.mapGen && this.mapGen.map;
    if (!m) return;
    const pal = biomeArt(m.biome || m.styleId);
    const t = this.sea.time;
    const cell = 430;
    const gx0 = Math.floor((cam.x - 200) / cell), gx1 = Math.ceil((cam.x + cam.viewW + 200) / cell);
    const gy0 = Math.floor((cam.y - 140) / cell), gy1 = Math.ceil((cam.y + cam.viewH + 140) / cell);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const h1 = ((Math.imul(gx, 374761393) ^ Math.imul(gy, 668265263)) >>> 0) / 4294967296;
        const h2 = ((Math.imul(gx + 7, 1274126177) ^ Math.imul(gy + 3, 2246822519)) >>> 0) / 4294967296;
        if (h1 > 0.66) continue;
        const cx = gx * cell + h2 * cell * 0.72 + Math.sin(t * 0.24 + h1 * 6) * 14;
        const cy = gy * cell + h1 * cell * 0.78 + Math.cos(t * 0.19 + h2 * 5) * 10;
        const px = cx - cam.x, py = cy - cam.y;
        if (px < -240 || px > cam.viewW + 240 || py < -130 || py > cam.viewH + 130) continue;
        const len = 96 + h2 * 110;
        const tilt = (h1 - 0.5) * 0.5;
        // 墨色浪脊（压暗）
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(px - len / 2, py);
        ctx.bezierCurveTo(px - len * 0.2, py - 20 + tilt * 12, px + len * 0.12, py - 24 + tilt * 10, px + len / 2, py - 4);
        ctx.stroke();
        // 纸色受光弧（左上主光）
        ctx.globalAlpha = 0.30;
        ctx.strokeStyle = pal.foam;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px - len * 0.42, py - 3);
        ctx.bezierCurveTo(px - len * 0.16, py - 21 + tilt * 10, px + len * 0.12, py - 25 + tilt * 8, px + len * 0.36, py - 8);
        ctx.stroke();
        if (h1 < 0.36) {
          ctx.globalAlpha = 0.24;
          ctx.lineWidth = 1.8;
          for (let k = 0; k < 2; k++) {
            const tx = px - len * 0.18 + k * len * 0.26;
            const ty = py - 9 - k * 3;
            ctx.beginPath();
            ctx.moveTo(tx - 9, ty + 4);
            ctx.quadraticCurveTo(tx, ty - 5, tx + 9, ty + 3);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  _renderTrench(ctx, cam) {
    const T = this.mapGen.map.trench;
    if (!T) return;
    drawTrench(ctx, cam, T, this.sea.time, this.renderTier);
  }

  _drawKelp(ctx, x, y, L, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(L.rot || 0);
    // 根系暗影：先把海藻田压进海底，再长叶片
    const shadow = ctx.createRadialGradient(0, 4, 2, 0, 4, 44);
    shadow.addColorStop(0, 'rgba(3,14,12,0.34)');
    shadow.addColorStop(1, 'rgba(3,14,12,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, 5, 38, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Meowa 成品海藻丛优先；加载失败时退回矢量叶片
    const tex = this.images && this.images.get('kelp');
    if (tex) {
      const sc = 0.9 + Math.max(0, Math.min(3, (L.n || 6) - 5)) * 0.05;
      const h = 96 * sc;
      const w = h * (tex.width / tex.height);
      ctx.rotate(Math.sin(t * 1.05 + (L.seed || 0)) * 0.035);
      ctx.globalAlpha = 0.96;
      ctx.drawImage(tex, -w / 2, 6 - h, w, h);
      ctx.restore();
      return;
    }

    const swayBase = Math.sin(t * 1.15) * 4;
    for (let i = 0; i < L.n; i++) {
      const seed = L.seed + i * 1.7;
      const bx = Math.sin(seed * 3.1) * 27;
      const by = Math.cos(seed * 2.3) * 17;
      const h = 36 + ((seed * 37) % 42);
      const sway = swayBase * (0.6 + (i % 3) * 0.25) + Math.sin(t * 1.3 + seed) * 7;
      const w = 3 + (i % 3) * 0.8;
      const tipx = bx + sway, tipy = by - h;
      // 叶带：从根部到梢部收尖，不再是一条细线
      ctx.globalAlpha = 0.58 + (i % 3) * 0.08;
      ctx.fillStyle = i % 2 ? 'rgba(26,74,58,0.85)' : 'rgba(38,96,72,0.8)';
      ctx.beginPath();
      ctx.moveTo(bx - w, by);
      ctx.quadraticCurveTo(bx - w * 0.7 + sway * 0.35, by - h * 0.55, tipx, tipy);
      ctx.quadraticCurveTo(bx + w * 0.7 + sway * 0.35, by - h * 0.55, bx + w, by);
      ctx.closePath();
      ctx.fill();
      // 受光边：把叶片从深水里提出来
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = 'rgba(120,196,150,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(bx + w * 0.9, by - 1);
      ctx.quadraticCurveTo(bx + w * 0.6 + sway * 0.35, by - h * 0.55, tipx, tipy);
      ctx.stroke();
      // 侧叶：让一丛海藻有层次，不是一把草
      if (i % 3 !== 2) {
        ctx.globalAlpha = 0.34;
        ctx.fillStyle = 'rgba(88,150,104,0.9)';
        for (let k = 1; k <= 2; k++) {
          const kk = k * 0.32;
          const lx = bx + sway * kk * 0.9;
          const ly = by - h * kk;
          ctx.beginPath();
          ctx.ellipse(lx + (k === 1 ? 3.4 : -3.4), ly, 4.6, 1.5, (k === 1 ? 0.5 : -0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // 内层短叶：把"一丛"填实，避免看起来像稀疏的草
    for (let i = 0; i < 4; i++) {
      const sd = L.seed * 1.7 + i * 2.3;
      const bx = Math.sin(sd * 2.7) * 18;
      const by = Math.cos(sd * 1.9) * 11 + 3;
      const h = 18 + ((sd * 23) % 18);
      const sway = swayBase * 0.5 + Math.sin(t * 1.5 + sd) * 4;
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = 'rgba(22,62,50,0.9)';
      ctx.beginPath();
      ctx.moveTo(bx - 2.2, by);
      ctx.quadraticCurveTo(bx - 1.4 + sway * 0.3, by - h * 0.55, bx + sway, by - h);
      ctx.quadraticCurveTo(bx + 1.4 + sway * 0.3, by - h * 0.55, bx + 2.2, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawWreck(ctx, x, y, L, t) {
    const s = L.scale || 1;
    const bob = Math.sin(t * 0.9 + (L.phase || 0)) * 1.6;
    const ph = L.phase || 0;
    // Meowa 成品贴图优先；加载失败时退回矢量残骸
    const tex = this.images && this.images.get('wreck');
    if (tex) {
      ctx.save();
      ctx.translate(x, y + bob);
      // 阴影落在海床上，不跟着船体旋转
      const halo = ctx.createRadialGradient(4 * s, 9 * s, 8 * s, 1 * s, 9 * s, 84 * s);
      halo.addColorStop(0, 'rgba(2,12,18,0.34)');
      halo.addColorStop(0.6, 'rgba(2,12,18,0.15)');
      halo.addColorStop(1, 'rgba(2,12,18,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.ellipse(2 * s, 9 * s, 84 * s, 28 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // 船体：贴图是竖向长条，按船长缩放并缓慢摆动
      ctx.rotate((L.a || 0) + Math.sin(t * 0.6 + ph) * 0.012);
      const len = 140 * s;
      const wid = len * (tex.width / tex.height);
      // 轮廓墨边（不画圆形光晕）：让暗色残骸从墓场墨水里浮出来
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = Math.max(2, 3.2 * s);
      ctx.strokeRect(-wid * 0.46, -len * 0.47, wid * 0.92, len * 0.94);
      ctx.restore();
      ctx.drawImage(tex, -wid / 2, -len / 2, wid, len);
      // 水线泡沫：沿船帮两段极淡的弧
      const foamA = 0.16 + Math.max(0, this.sea.heightAt(L.x, L.y, t)) * 0.22;
      ctx.strokeStyle = '#d6eef2';
      ctx.lineWidth = 1.4 * s;
      for (let i = 0; i < 2; i++) {
        ctx.globalAlpha = foamA * (0.75 + 0.25 * Math.sin(t * 1.3 + i * 2));
        ctx.beginPath();
        ctx.ellipse(0, 0, wid * 0.55, len * 0.42, 0,
          i ? Math.PI * 0.15 : Math.PI * 1.15, i ? Math.PI * 0.85 : Math.PI * 1.85);
        ctx.stroke();
      }
      // 船内冒出的气泡
      ctx.strokeStyle = 'rgba(200,232,236,0.5)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i * 0.33) % 1;
        ctx.globalAlpha = (1 - k) * 0.4;
        ctx.beginPath();
        ctx.arc((i - 1) * 4 * s + Math.sin(t + i) * 2, -k * 26 * s, (1 + k * 1.2) * s, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(x, y + bob);

    // ① 残骸压出的暗水：阴影落在海床上，不跟着船体旋转
    const halo = ctx.createRadialGradient(4 * s, 9 * s, 8 * s, 1 * s, 9 * s, 88 * s);
    halo.addColorStop(0, 'rgba(2,12,18,0.38)');
    halo.addColorStop(0.6, 'rgba(2,12,18,0.17)');
    halo.addColorStop(1, 'rgba(2,12,18,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(2 * s, 9 * s, 88 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#04121a';
    ctx.beginPath();
    ctx.ellipse(3 * s, 11 * s, 64 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(L.a || 0);
    ctx.scale(s, s);

    // ② 船体轮廓：后面多处复用（填充/裁剪）
    const hullPath = () => {
      ctx.beginPath();
      ctx.moveTo(-58, -5);
      ctx.quadraticCurveTo(-20, -22, 30, -15);
      ctx.lineTo(58, -7);
      ctx.lineTo(66, 0);
      ctx.lineTo(56, 6);
      ctx.quadraticCurveTo(24, 13, -4, 11);
      ctx.lineTo(-38, 12);
      ctx.lineTo(-46, 5);
      ctx.lineTo(-42, -1);
      ctx.closePath();
    };
    const hull = ctx.createLinearGradient(0, -20, 0, 14);
    hull.addColorStop(0, '#553c25');
    hull.addColorStop(0.52, '#2a1d12');
    hull.addColorStop(1, '#120b06');
    ctx.globalAlpha = 0.98;
    ctx.fillStyle = hull;
    hullPath();
    ctx.fill();
    ctx.strokeStyle = '#0a0603';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // ③ 船板缝 + 船钉 + 水线暗带（裁剪在船体内）
    ctx.save();
    hullPath();
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const off = -8 + i * 7;
      // 板缝：跟着船体弧线走，不是三条直尺线
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#0d0905';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-58, off * 0.55 + 3);
      ctx.quadraticCurveTo(-10, off - 4, 66, off * 0.45 + 2);
      ctx.stroke();
      // 板缝上缘受光：一条极淡暖线，木纹才有厚度
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#a07a4c';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-56, off * 0.55 + 2.2);
      ctx.quadraticCurveTo(-10, off - 4.8, 64, off * 0.45 + 1.2);
      ctx.stroke();
      // 船钉：沿板缝密排的小点
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#c2a072';
      for (let k = 0; k < 9; k++) {
        const nx = -52 + k * 14;
        const ny = off * 0.55 + 3 - Math.sin(((nx + 52) / 118) * Math.PI) * 2.2;
        ctx.beginPath();
        ctx.arc(nx, ny, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 吃水线：下半截泡得发黑
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#081310';
    ctx.fillRect(-70, 5, 142, 14);
    // 船底受光斑：水下折光打在木板上，避免整船一块黑
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#7fb0a8';
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.18 + i * 0.34 + ph * 0.1) % 1;
      ctx.beginPath();
      ctx.ellipse(-34 + i * 30 + k * 8, -6 + k * 10, 12 - k * 4, 2.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // ④ 船艏上缘受光：只亮左上一道，和礁石同一套光照
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = '#bd9468';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-56, -4.6);
    ctx.quadraticCurveTo(-20, -21, 30, -14.4);
    ctx.lineTo(56, -6.6);
    ctx.stroke();

    // ⑤ 断裂的艉板：单独漂在船尾，断口露木茬
    ctx.save();
    ctx.translate(-62, 6);
    ctx.rotate(-0.28 + Math.sin(t * 0.7 + ph) * 0.03);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#241810';
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.lineTo(12, -9);
    ctx.lineTo(16, 5);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0d0804';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 断口木茬
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = '#6a4c2c';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(12 - i * 1.4, -6 + i * 3.6);
      ctx.lineTo(15 - i * 1.1, -4.6 + i * 3.4);
      ctx.stroke();
    }
    ctx.restore();
    // 断裂处的水缝：两截船体之间是暗水，不是粘在一起
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#04120f';
    ctx.beginPath();
    ctx.moveTo(-52, -4);
    ctx.lineTo(-40, -1);
    ctx.lineTo(-42, 11);
    ctx.lineTo(-52, 8);
    ctx.closePath();
    ctx.fill();

    // ⑥ 破开的舱口：暗腔 + 内舱水光 + 露出的船肋
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(7,5,3,0.92)';
    ctx.beginPath();
    ctx.moveTo(-26, -9);
    ctx.quadraticCurveTo(0, -19, 26, -11);
    ctx.quadraticCurveTo(2, -6, -26, -9);
    ctx.closePath();
    ctx.fill();
    // 舱底透上来的冷光
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#2f5a56';
    ctx.beginPath();
    ctx.ellipse(0, -9, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 船肋：粗肋 + 内侧暗线
    for (let i = -2; i <= 2; i++) {
      const rx = i * 12;
      const hh = 9 + (2 - Math.abs(i)) * 3;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#7a5a38';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(rx, -9);
      ctx.quadraticCurveTo(rx + 2, -10 - hh, rx + 5, -10);
      ctx.stroke();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#2a1c10';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(rx + 1, -9.4);
      ctx.quadraticCurveTo(rx + 3, -10 - hh * 0.9, rx + 5.6, -9.9);
      ctx.stroke();
    }
    // 舱口横梁：把船肋串起来
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#5a4228';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-25, -11.5);
    ctx.quadraticCurveTo(0, -16.5, 25, -12.5);
    ctx.stroke();

    // ⑦ 断桅 + 横桁 + 破帆 + 垂落的缆绳
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#1c130a';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -11);
    ctx.quadraticCurveTo(22, -30, 30, -46);
    ctx.stroke();
    // 桅杆受光侧
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(13, -11.6);
    ctx.quadraticCurveTo(21, -30, 28.6, -45.6);
    ctx.stroke();
    // 横桁
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#1a120a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(21, -30);
    ctx.lineTo(39, -27);
    ctx.stroke();
    // 破帆：两片撕裂的布，底缘参差
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = 'rgba(184,174,146,0.78)';
    ctx.beginPath();
    ctx.moveTo(30, -46);
    ctx.quadraticCurveTo(19, -37, 21, -24.5);
    ctx.quadraticCurveTo(25, -30, 27.5, -32);
    ctx.quadraticCurveTo(29, -35, 32, -36);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.moveTo(30, -46);
    ctx.quadraticCurveTo(35.5, -37, 37.5, -27.5);
    ctx.quadraticCurveTo(33, -31, 31, -34);
    ctx.closePath();
    ctx.fill();
    // 缆绳：从桅顶垂到船艏/舱口，带自然下垂
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = '#7a6a50';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(30, -45);
    ctx.quadraticCurveTo(46, -22, 60, -6);
    ctx.moveTo(30, -45);
    ctx.quadraticCurveTo(6, -34, -14, -13);
    ctx.stroke();

    // ⑧ 缠在船艏的旧渔网
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = '#8fb8ae';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(26 + i * 9, -14 + (i % 2));
      ctx.quadraticCurveTo(32 + i * 8, -6, 27 + i * 8.5, 2);
      ctx.stroke();
    }
    for (let j = 0; j < 2; j++) {
      ctx.beginPath();
      ctx.moveTo(25, -12 + j * 7);
      ctx.quadraticCurveTo(44, -8 + j * 7, 62, -6 + j * 6);
      ctx.stroke();
    }

    // ⑨ 挂在船帮上的海草：两种冷暖，随水摆
    for (let i = 0; i < 5; i++) {
      const kx = -34 + i * 13;
      ctx.globalAlpha = i % 2 ? 0.48 : 0.38;
      ctx.strokeStyle = i % 2 ? 'rgba(42,92,66,0.95)' : 'rgba(70,118,82,0.9)';
      ctx.lineWidth = i % 2 ? 1.6 : 1.2;
      ctx.beginPath();
      ctx.moveTo(kx, 6);
      ctx.quadraticCurveTo(kx + Math.sin(t * 1.2 + i) * 5, 15, kx + Math.sin(t * 1.1 + i) * 7, 24 + (i % 3) * 3);
      ctx.stroke();
    }

    // ⑩ 藤壶与贻贝：船帮上的浅色小点簇
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#b9c2ac';
    for (let i = 0; i < 10; i++) {
      const bx = -48 + i * 11;
      const by = 2 + ((i * 5) % 7) * 0.9;
      ctx.beginPath();
      ctx.arc(bx, by, 1 + (i % 3) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#5f6a60';
    for (let i = 0; i < 5; i++) {
      const bx = -40 + i * 15;
      const by = 6.4 + (i % 2) * 1.4;
      ctx.beginPath();
      ctx.ellipse(bx, by, 1.7, 1.1, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // ⑪ 吃水泡沫：沿船帮断续，不是一整条白线
    const foamA = 0.3 + Math.max(0, this.sea.heightAt(L.x, L.y, t)) * 0.3;
    ctx.strokeStyle = '#d6eef2';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const a0 = -3.05 + i * 1.2 + Math.sin(t * 0.5 + i) * 0.06;
      ctx.globalAlpha = foamA * (0.7 + 0.3 * Math.sin(t * 1.3 + i * 2));
      ctx.beginPath();
      ctx.ellipse(4, 9, 66, 13, 0, a0, a0 + 0.55);
      ctx.stroke();
    }
    // 船内冒出的气泡：读成“刚沉不久”
    ctx.strokeStyle = 'rgba(200,232,236,0.5)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.35 + i * 0.33) % 1;
      ctx.globalAlpha = (1 - k) * 0.4;
      ctx.beginPath();
      ctx.arc(8 + i * 6 + Math.sin(t + i) * 2, -2 - k * 30, 1 + k * 1.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawBuoy(ctx, x, y, L, t) {
    const bob = Math.sin(t * 2.1 + (L.phase || 0)) * 2.4;
    const ph = L.phase || 0;
    ctx.save();
    ctx.translate(x, y + bob);
    // 水面涟漪：随浮标呼吸外扩
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.3 + i * 0.5 + ph * 0.1) % 1;
      ctx.globalAlpha = (1 - k) * 0.32;
      ctx.strokeStyle = '#bfe8e4';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 2, 9 + k * 21, 3 + k * 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 水下倒影
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#b5563c';
    ctx.beginPath();
    ctx.ellipse(0, 7, 5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // 浮标主体：红白航标罐 + 金属护笼
    ctx.globalAlpha = 0.97;
    ctx.fillStyle = '#8f3828';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.4, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createLinearGradient(-6, 0, 6, 0);
    body.addColorStop(0, '#8f3828');
    body.addColorStop(0.45, '#c2603f');
    body.addColorStop(1, '#7a2f22');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-4.6, -12.5);
    ctx.lineTo(4.6, -12.5);
    ctx.lineTo(6, -1);
    ctx.quadraticCurveTo(0, 1.4, -6, -1);
    ctx.closePath();
    ctx.fill();
    // 白色反光带
    ctx.fillStyle = 'rgba(232,226,204,0.9)';
    ctx.beginPath();
    ctx.moveTo(-4.9, -9);
    ctx.lineTo(4.9, -9);
    ctx.lineTo(5.3, -6.6);
    ctx.lineTo(-5.3, -6.6);
    ctx.closePath();
    ctx.fill();
    // 护笼与顶灯
    ctx.strokeStyle = 'rgba(30,44,44,0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, -14.6, 3.6, Math.PI, Math.PI * 2);
    ctx.moveTo(-3.6, -14.6);
    ctx.lineTo(3.6, -14.6);
    ctx.stroke();
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 + ph);
    // 灯芯四芒刻线（去圆形光晕）
    ctx.globalAlpha = 0.55 + 0.35 * pulse;
    ctx.strokeStyle = ART.amberLight;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.35;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 3.4, -14.6 + Math.sin(a) * 3.4);
      ctx.lineTo(Math.cos(a) * (8 + 2.4 * pulse), -14.6 + Math.sin(a) * (8 + 2.4 * pulse));
      ctx.stroke();
    }
    // 灯芯
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(255,232,168,${(0.55 + 0.45 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, -14.6, 2.1, 0, Math.PI * 2);
    ctx.fill();
    // 锚链：向下没入水里
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#2c3a3a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.quadraticCurveTo(2 + Math.sin(t * 1.4 + ph) * 2, 9, 1, 15);
    ctx.stroke();
    ctx.restore();
  }

  // 礁湖群系：珊瑚簇（绘本平涂 + 粗墨线 + 柔和暖晕）
  _drawCoral(ctx, x, y, L, t) {
    const s = L.scale || 1;
    const ph = L.phase || 0;
    ctx.save();
    ctx.translate(x, y);
    // P20-08：珊瑚不画圆形光晕，用墨线/受光边立起来
    // 基岩：暗墨绿 + 墨线
    ctx.fillStyle = ART.slate;
    ctx.beginPath();
    ctx.ellipse(0, 6 * s, 36 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(ctx, 2.6, ART.ink);
    ctx.strokeStyle = artHexA(ART.verdig, 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-3 * s, 2 * s, 28 * s, 11 * s, 0, Math.PI * 1.05, Math.PI * 1.9);
    ctx.stroke();
    // 扇珊瑚：有限三块色（暗面 / 主面 / 受光面）+ 粗墨线
    ctx.beginPath();
    ctx.moveTo(-2 * s, 4 * s);
    ctx.quadraticCurveTo(-34 * s, -10 * s, -26 * s, -30 * s);
    ctx.quadraticCurveTo(-10 * s, -20 * s, 0, -34 * s);
    ctx.quadraticCurveTo(8 * s, -20 * s, 22 * s, -28 * s);
    ctx.quadraticCurveTo(30 * s, -8 * s, 2 * s, 4 * s);
    ctx.closePath();
    ctx.fillStyle = '#8A4A42';
    ctx.fill();
    inkStroke(ctx, 2.8, ART.ink);
    ctx.beginPath();
    ctx.moveTo(-1 * s, 2 * s);
    ctx.quadraticCurveTo(-26 * s, -10 * s, -22 * s, -27 * s);
    ctx.quadraticCurveTo(-8 * s, -16 * s, 0, -31 * s);
    ctx.quadraticCurveTo(6 * s, -16 * s, 18 * s, -25 * s);
    ctx.quadraticCurveTo(22 * s, -8 * s, 1 * s, 2 * s);
    ctx.closePath();
    ctx.fillStyle = ART.coral;
    ctx.fill();
    // 受光面（左上）
    ctx.beginPath();
    ctx.moveTo(0, -2 * s);
    ctx.quadraticCurveTo(-18 * s, -10 * s, -16 * s, -23 * s);
    ctx.quadraticCurveTo(-5 * s, -14 * s, 0, -28 * s);
    ctx.closePath();
    ctx.fillStyle = ART.coralLight;
    ctx.fill();
    // 扇骨：墨线而非彩色渐变
    ctx.strokeStyle = artHexA(ART.ink, 0.6);
    ctx.lineWidth = 1.2 * s;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 2 * s);
      ctx.quadraticCurveTo(i * 9 * s, -16 * s, i * 15 * s, -30 * s);
      ctx.stroke();
    }
    // 分支珊瑚：粗枝 + 分叉 + 顶端纸色息肉
    for (let i = 0; i < 9; i++) {
      const a = ph + i * 0.72;
      const bx = Math.cos(a) * 17 * s, by = Math.sin(a) * 8 * s + 2 * s;
      const h = (18 + (i % 3) * 9) * s;
      const sway = Math.sin(t * 1.1 + a) * 2.6;
      const tipx = bx + sway, tipy = by - h;
      const col = i % 2 ? ART.coral : ART.amber;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bx - 3.2 * s, by);
      ctx.quadraticCurveTo(bx - 2.0 * s + sway * 0.4, by - h * 0.55, tipx, tipy);
      ctx.quadraticCurveTo(bx + 2.0 * s + sway * 0.4, by - h * 0.55, bx + 3.2 * s, by);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      // 左缘受光短线
      ctx.strokeStyle = artHexA(ART.paperLight, 0.75);
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(bx - 0.6 * s, by - 2 * s);
      ctx.quadraticCurveTo(bx + sway * 0.5 - 0.6 * s, by - h * 0.6, tipx, tipy);
      ctx.stroke();
      // 顶端息肉
      ctx.fillStyle = (i + Math.floor(t * 2)) % 3 === 0 ? ART.paperLight : ART.amberLight;
      ctx.beginPath();
      ctx.arc(tipx, tipy, 2.3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1 * s;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 深渊群系：热泉（黑烟柱 + 底部余烬），读成"海里在冒东西"
  _drawVent(ctx, x, y, L, t) {
    const s = L.scale || 1;
    const ph = L.phase || 0;
    ctx.save();
    ctx.translate(x, y);
    // 烟囱岩体：两级锯齿，先把泉口立起来
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#0d1618';
    ctx.beginPath();
    ctx.moveTo(-24 * s, 14 * s);
    ctx.lineTo(-14 * s, -6 * s);
    ctx.lineTo(-7 * s, -2 * s);
    ctx.lineTo(-2 * s, -22 * s);
    ctx.lineTo(7 * s, -20 * s);
    ctx.lineTo(12 * s, -4 * s);
    ctx.lineTo(20 * s, -8 * s);
    ctx.lineTo(26 * s, 14 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(116,146,146,0.35)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // 受光边 + 层理：黑烟囱不是一块纯黑剪影
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = 'rgba(150,190,190,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -4 * s);
    ctx.lineTo(-2 * s, -20 * s);
    ctx.lineTo(6 * s, -19 * s);
    ctx.stroke();
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(-20 * s, 8 * s);
    ctx.lineTo(22 * s, 8 * s);
    ctx.moveTo(-16 * s, 2 * s);
    ctx.lineTo(18 * s, 2 * s);
    ctx.stroke();
    // 岩缝余烬
    ctx.globalAlpha = 0.35 + 0.18 * Math.sin(t * 2.2 + ph);
    ctx.strokeStyle = '#d2684a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7 * s, 2 * s);
    ctx.lineTo(-3 * s, 8 * s);
    ctx.lineTo(-6 * s, 13 * s);
    ctx.moveTo(9 * s, 3 * s);
    ctx.lineTo(12 * s, 10 * s);
    ctx.stroke();
    // 泉口：暗腔 + 呼吸的橙色核心
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#050c0e';
    ctx.beginPath();
    ctx.ellipse(0, -20 * s, 7 * s, 3.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.4 + 0.25 * Math.sin(t * 2.6 + ph);
    ctx.fillStyle = '#d2684a';
    ctx.beginPath();
    ctx.ellipse(0, -20 * s, 4.4 * s, 2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // 泉口热源：灯金四芒短刻线（不用圆形光晕）
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 2.6 + ph);
    ctx.strokeStyle = ART.amberLight;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6 * s, -22 * s + Math.sin(a) * 6 * s);
      ctx.lineTo(Math.cos(a) * (12 + 3 * Math.sin(t * 2 + i)) * s, -22 * s + Math.sin(a) * (12 + 3 * Math.sin(t * 2 + i)) * s);
      ctx.stroke();
    }
    // 烟柱：多股上升的黑烟，越上头越散
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.2 + i * 0.17 + ph) % 1;
      const drift = Math.sin(k * 5 + i * 1.3) * (4 + k * 9) * s;
      ctx.globalAlpha = (1 - k) * 0.24;
      ctx.fillStyle = '#16292b';
      ctx.beginPath();
      ctx.ellipse(drift, -22 * s - k * 58 * s, (7 + k * 17) * s, (5 + k * 11) * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 上升的余烬
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.5 + i * 0.21 + ph) % 1;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.fillStyle = i % 2 ? '#ffcf8a' : '#e07956';
      ctx.beginPath();
      ctx.arc(Math.sin(k * 6 + i) * 5 * s, -22 * s - k * 34 * s, (1.5 - k * 0.7) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 沉船墓场：漂浮残骸（断板/缆绳/破桶），不挡路，只做"这里出过事"
  _drawDebris(ctx, x, y, L, t) {
    const s = L.scale || 1;
    const bob = Math.sin(t * 0.8 + (L.phase || 0)) * 1.8;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate((L.phase || 0) * 0.4);
    ctx.scale(s, s);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#041210';
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // 断板
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#2a1d12';
    ctx.beginPath();
    ctx.moveTo(-26, -4);
    ctx.lineTo(18, -8);
    ctx.lineTo(30, 2);
    ctx.lineTo(-14, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#100a06';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 木纹
    ctx.strokeStyle = 'rgba(96,70,44,0.5)';
    ctx.lineWidth = 0.8;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-20, i * 2.2);
      ctx.lineTo(24, i * 2.2 - 2);
      ctx.stroke();
    }
    // 缆绳盘
    ctx.strokeStyle = 'rgba(150,130,96,0.5)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(20, 6, 5, 0, Math.PI * 2);
    ctx.stroke();
    // 吃水白沫
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#d6eef2';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-26, 7);
    ctx.quadraticCurveTo(2, 12, 30, 5);
    ctx.stroke();
    ctx.restore();
  }

  _drawLighthouse(ctx, x, y, L, t) {
    const s = (L.r || 50) / 50;
    const phase = L.phase || 0;
    // 光束呼吸 + 塔基水纹：灯在转，也照亮脚下的一圈浪
    const beamK = 0.80 + 0.20 * Math.sin(t * 1.35 + phase);
    const ripple = 0.5 + 0.5 * Math.sin(t * 2.1 + phase);
    // Meowa 成品塔身优先；加载失败时退回矢量灯塔
    const tex = this.images && this.images.get('lighthouse');
    if (tex) {
      const h = 80 * s;
      const w = h * (tex.width / tex.height);
      const top = 12 * s - h;
      const ly = top + h * 0.115;
      const beamA = t * 0.55 + phase;
      ctx.save();
      ctx.translate(x, y);
      // 塔基水纹：两圈缓慢扩散的冷白细环
      ctx.strokeStyle = `rgba(214,240,238,${(0.10 + 0.10 * ripple).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 8 * s, (24 + i * 12 + ripple * 6) * s, (11 + i * 4 + ripple * 2.4) * s, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 旋转光柱：从贴图灯室位置射出，压在塔身下面
      for (const off of [0, Math.PI]) {
        const a = beamA + off;
        const reach = 300 * (0.94 + 0.06 * beamK);
        const ex = Math.cos(a) * reach, ey = ly + Math.sin(a) * reach;
        const lg = ctx.createLinearGradient(0, ly, ex, ey);
        lg.addColorStop(0, `rgba(255,233,176,${(0.22 * beamK).toFixed(3)})`);
        lg.addColorStop(0.45, `rgba(255,233,176,${(0.075 * beamK).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(255,233,176,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(Math.cos(a - 0.13) * reach, ly + Math.sin(a - 0.13) * reach);
        ctx.lineTo(Math.cos(a + 0.13) * reach, ly + Math.sin(a + 0.13) * reach);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(tex, -w / 2, top, w, h);
      // 灯芯呼吸：灯金四芒刻线（不用圆形光晕）
      const pulse = 0.6 + 0.4 * Math.sin(t * 3 + (L.phase || 0));
      ctx.globalAlpha = 0.55 + 0.3 * pulse;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4 * s, ly + Math.sin(a) * 4 * s);
        ctx.lineTo(Math.cos(a) * (10 + 4 * pulse) * s, ly + Math.sin(a) * (10 + 4 * pulse) * s);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const H = 68 * s;
    const beam = (t * 0.55 + phase);
    ctx.save();
    ctx.translate(x, y);
    // 塔基水纹与灯芯同节奏呼吸
    ctx.strokeStyle = `rgba(214,240,238,${(0.10 + 0.10 * ripple).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 8 * s, (24 + i * 12 + ripple * 6) * s, (11 + i * 4 + ripple * 2.4) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 光柱：两束扇形（先画，压在塔下；沿光束方向渐隐，避免"纸板三角"）
    for (const off of [0, Math.PI]) {
      const a = beam + off;
      const reach = 300 * (0.94 + 0.06 * beamK);
      const ex = Math.cos(a) * reach, ey = -H * 0.7 + Math.sin(a) * reach;
      const lg = ctx.createLinearGradient(0, -H * 0.7, ex, ey);
      lg.addColorStop(0, `rgba(255,233,176,${(0.22 * beamK).toFixed(3)})`);
      lg.addColorStop(0.45, `rgba(255,233,176,${(0.075 * beamK).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(255,233,176,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, -H * 0.72);
      ctx.lineTo(Math.cos(a - 0.13) * reach, -H * 0.7 + Math.sin(a - 0.13) * reach);
      ctx.lineTo(Math.cos(a + 0.13) * reach, -H * 0.7 + Math.sin(a + 0.13) * reach);
      ctx.closePath();
      ctx.fill();
    }
    // 塔基与塔身（俯瞰：略向前倾的圆柱）
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#3a2c1e';
    ctx.beginPath();
    ctx.ellipse(0, 6, 17 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createLinearGradient(-14 * s, 0, 14 * s, 0);
    g.addColorStop(0, '#e6ddc8');
    g.addColorStop(0.5, '#cfc3a8');
    g.addColorStop(1, '#9d917a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11 * s, 4);
    ctx.lineTo(-6.5 * s, -H * 0.78);
    ctx.lineTo(6.5 * s, -H * 0.78);
    ctx.lineTo(11 * s, 4);
    ctx.closePath();
    ctx.fill();
    // 红环
    ctx.fillStyle = 'rgba(160,58,48,0.85)';
    ctx.beginPath();
    ctx.moveTo(-9.6 * s, -H * 0.24);
    ctx.lineTo(-8.6 * s, -H * 0.34);
    ctx.lineTo(8.6 * s, -H * 0.34);
    ctx.lineTo(9.6 * s, -H * 0.24);
    ctx.closePath();
    ctx.fill();
    // 灯室
    ctx.fillStyle = '#1c2a2e';
    ctx.fillRect(-6.5 * s, -H * 0.86, 13 * s, 6 * s);
    const pulse = 0.6 + 0.4 * Math.sin(t * 3 + (L.phase || 0));
    ctx.fillStyle = `rgba(255,232,168,${pulse.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, -H * 0.83, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55 + 0.3 * pulse;
    ctx.strokeStyle = ART.amberLight;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4 * s, -H * 0.83 + Math.sin(a) * 4 * s);
      ctx.lineTo(Math.cos(a) * (10 + 4 * pulse) * s, -H * 0.83 + Math.sin(a) * (10 + 4 * pulse) * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderRocks(ctx, cam) {
    const t = this.sea.time;
    for (const rock of this.mapGen.map.rocks) {
      if (rock.tentacle) continue; // BOSS 触手由 boss 自己绘制（带吸盘与泡沫环）
      const px = rock.x - cam.x, py = rock.y - cam.y;
      const span = rock.r * 2.2;
      if (px < -span || px > cam.viewW + span || py < -span || py > cam.viewH + span) continue;
      if (rock.sunk) {
        // 冰海：撞碎的冰盖变成一片碎冰（可通行，但仍有碎冰阻力）
        if (rock.kind === 'ice') {
          ctx.save();
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = 'rgba(206,236,244,0.5)';
          const ph = rock.phase || 0;
          for (let i = 0; i < 7; i++) {
            const a = ph + i * 0.9;
            const rr = rock.r * (0.5 + (i % 4) * 0.24);
            ctx.beginPath();
            ctx.moveTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr * 0.8);
            ctx.lineTo(px + Math.cos(a + 0.5) * rr * 1.2, py + Math.sin(a + 0.5) * rr * 0.9);
            ctx.lineTo(px + Math.cos(a + 0.2) * rr * 1.3, py + Math.sin(a + 0.2) * rr * 0.6);
            ctx.closePath();
            ctx.fill();
          }
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = '#eafcff';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px, py, rock.r * (1.1 + Math.sin(t * 1.2 + ph) * 0.06), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }
        // 潮汐沉没：只剩一片浅滩水色，路通了但会拖慢船
        const sr = rock.r * 1.5;
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#4f8f88';
        ctx.beginPath();
        ctx.ellipse(px, py, sr, sr * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = '#9fd8cf';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, rock.r * (1.02 + Math.sin(t * 1.4 + rock.x) * 0.05), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const h = this.sea.heightAt(rock.x, rock.y, t);
      const foamA = 0.35 + Math.max(0, h) * 0.55;
      ctx.save();
      ctx.translate(px, py);
      // 冰海浮冰：亮冰体 + 深色水线，远看也能和暗礁、可通行水面分开
      if (rock.kind === 'ice') {
        drawIceRock(ctx, rock, t, h, this.renderTier);
        ctx.restore();
        continue;
      }
      // 浅水光晕（礁盘：石头周围一圈更亮的墨青水）
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#3A8A80';
      this._rockPath(ctx, rock, 1.85);
      ctx.fill();
      ctx.globalAlpha = 0.10;
      this._rockPath(ctx, rock, 1.32);
      ctx.fill();
      // 撞礁白沫：断续弧线
      for (let i = 0; i < 3; i++) {
        const a0 = (rock.phase || 0) + i * 2.1 + Math.sin(t * 0.6 + i) * 0.22;
        const spread = 0.5 + 0.22 * Math.sin(t * 0.9 + i * 1.7);
        ctx.globalAlpha = foamA * (0.38 - i * 0.08);
        ctx.strokeStyle = '#CFDFD8';
        ctx.lineWidth = 1.8 + Math.max(0, h) * 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rock.r * (1.2 + i * 0.12), rock.r * (1.1 + i * 0.1), 0, a0, a0 + spread);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // 水面投影（唯一光向左上 → 影子落右下）
      ctx.save();
      ctx.translate(rock.r * 0.1, rock.r * 0.15);
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = '#02100f';
      this._rockPath(ctx, rock, 1.04);
      ctx.fill();
      ctx.restore();
      // 岩体：平涂三档（暗面 / 主面 / 受光面）+ 粗墨线，像绘本里挖出来的一块墨礁
      this._rockPath(ctx, rock, 1.0);
      ctx.fillStyle = rock.kind === 'flat' ? '#182A2C' : '#132224';
      ctx.fill();
      inkStroke(ctx, 2.8, ART.ink);
      ctx.save();
      ctx.translate(-rock.r * 0.10, -rock.r * 0.13);
      this._rockPath(ctx, rock, 0.80);
      ctx.fillStyle = rock.kind === 'flat' ? '#2C4346' : '#284248';
      ctx.fill();
      inkStroke(ctx, 1.5, artHexA(ART.ink, 0.7));
      ctx.restore();
      ctx.save();
      ctx.translate(-rock.r * 0.20, -rock.r * 0.25);
      this._rockPath(ctx, rock, 0.50);
      ctx.fillStyle = rock.kind === 'flat' ? '#3E585A' : '#3A565E';
      ctx.fill();
      ctx.restore();
      // 受光上缘：一道纸色细亮线（左上 45°）
      ctx.save();
      this._rockPath(ctx, rock, 1.0);
      ctx.clip();
      ctx.strokeStyle = artHexA(ART.verdigLight, 0.42);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-rock.r * 0.12, -rock.r * 0.16, rock.r * 0.92, Math.PI * 0.86, Math.PI * 1.94);
      ctx.stroke();
      ctx.restore();
      // 岩缝：墨线折线
      ctx.save();
      this._rockPath(ctx, rock, 1.0);
      ctx.clip();
      ctx.strokeStyle = artHexA(ART.ink, 0.7);
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 2; i++) {
        const a = (rock.phase || 0) + i * 2.3 + 0.4;
        const r0 = rock.r * (0.22 + i * 0.1);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a + 0.35) * r0 * 1.9, Math.sin(a + 0.35) * r0 * 1.9);
        ctx.lineTo(Math.cos(a + 0.1) * r0 * 2.5, Math.sin(a + 0.1) * r0 * 2.5);
        ctx.stroke();
      }
      ctx.restore();
      if ((rock.moss || 0) > 0.45) {
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = '#2F6A4C';
        ctx.beginPath();
        ctx.ellipse(-rock.r * 0.22, rock.r * 0.16, rock.r * 0.32, rock.r * 0.18, rock.phase || 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // 浪打礁石的飞沫点
      if (h > 0.12) {
        ctx.fillStyle = `rgba(226,244,246,${(0.35 * Math.min(1, h * 2)).toFixed(3)})`;
        for (let i = 0; i < 5; i++) {
          const a = t * 0.8 + i * 1.3 + (rock.phase || 0);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rock.r * 1.35, Math.sin(a) * rock.r * 1.2, 1.4 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // 模拟器状态探针（douyin-ide 验证用：miniapp-execute-js 读取）
  getState() {
    return {
      scene: this.scene,
      mode: this.mode.id,
      levelup: { active: !!(this.levelup && this.levelup.active), playerId: this.levelup ? this.levelup.playerId : null },
      players: this.players.map((p) => ({
        id: p.id,
        x: Math.round(p.ship.x), y: Math.round(p.ship.y),
        hp: Math.round(p.ship.hp),
        level: p.level,
        pendingLevels: p.pendingLevels,
        wreck: p.wreck,
        ghost: !!p.ghost,
        rescue: Math.round(p.rescueProgress * 100) / 100,
        weapons: { ...p.weapons },
      })),
      rope: this.mode.id === 'coop' ? Math.round(this.mode.ropeDistance) : null,
      actionHeld: [...this.input.actionHeld],
      sprites: { ship: !!this.images.get('ship'), fish: !!this.images.get('fish'), shark: !!this.images.get('shark') },
      seed: this.seed,
      template: this.mapGen.map.template,
      jump: {
        charge: Math.round((this.players[0].ship.jumpCharge || 0) * 100) / 100,
        airborne: Math.round((this.players[0].ship.airborne || 0) * 100) / 100,
        riding: !!this.players[0].ship.riding,
        fog: !!this.players[0].ship.inFog,
      },
      rerolls: this.mapGen.rerolls,
      validation: this.mapGen.validationReport,
      ship: {
        x: Math.round(this.ship.x), y: Math.round(this.ship.y),
        hp: Math.round(this.ship.hp),
        speed: Math.round(Math.sqrt(this.ship.vx ** 2 + this.ship.vy ** 2)),
        wavePush: { x: Math.round(this.ship.wavePush.x), y: Math.round(this.ship.wavePush.y) },
      },
      fish: { alive: this.fishSchool.aliveCount },
      bullets: this.cannon.bullets.length,
      score: this.hud.score,
      time: Math.round(this.hud.time * 10) / 10,
      fps: this.hud.fps,
      rocks: this.mapGen.map.rocks.length,
      items: this.mapGen.map.items.length,
      mapEvents: {
        tide: this.tideFired, sunk: this.mapGen.map.rocks.filter((r) => r.sunk).length,
        vortex: !!this.liveVortex,
        storm: !!this.storm, stormR: this.storm ? Math.round(this.stormRadius()) : null,
      },
      // 第六步探针：BOSS / 新道具 buff / 广告 / 今日榜
      boss: this.boss ? {
        active: this.boss.active, state: this.boss.state,
        hp: Math.round(this.boss.hp), killed: !!this.bossKilled,
      } : null,
      buffs: this.players[0] ? { ...this.players[0].buffs } : null,
      ads: { configured: !!this.ads.unitId, available: this.ads.available },
      lb: {
        seed: this.seed,
        top: this.lb.top(this.seed, 3),
        pending: this._pending
          ? { score: this._pending.score, relics: this._pending.relics, doubled: this._pending.doubled }
          : null,
      },
      // 水体与水下层探针
      water: {
        depthAtShip: Math.round(this.seabed.depthAt(this.ship.x, this.ship.y) * 100) / 100,
        seabedTex: `${this.seabed.width}x${this.seabed.height}`,
        sealife: {
          schools: this.seaLife.schools.length,
          jellies: this.seaLife.jellies.length,
          bubbles: this.seaLife.bubbles.length,
          giantActive: !!this.seaLife.giant,
        },
      },
      shark: {
        state: this.shark.state,
        x: Math.round(this.shark.x), y: Math.round(this.shark.y),
        dist: Math.round(Math.hypot(this.shark.x - this.ship.x, this.shark.y - this.ship.y)),
      },
    };
  }
}
