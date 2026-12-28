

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
// 备战页可选的 P27 新武器（不在 CONFIG.weapons 的也要能直接开局带入）
const STARTER_WEAPON_IDS = new Set(['mirrorcannon', 'mirrorblade', 'refractlance', 'twincase', 'moltencannon', 'oilbag', 'steamcloud', 'emberlamp']);
import { Director } from './director.js';
import { LevelUp } from './levelup.js';
import { Meta } from './meta.js';
import { Result } from './result.js';
import { FxLayer } from './fx.js';
import { Vfx } from './vfx.js';
import { PostFX } from './postfx.js';
import { Images } from './images.js';
import { Lightning, Lantern, Dolphin, Whirlpool, Charge, FrostAura, Tentacle, Mine, Beacon, Ballista, Whalesong, Trawl, DepthCharge, WhaleOil, Cleaver, Tether, Ricochet, FrostLance, TideStele } from './weapons.js';
import { statusSystem } from './statuses.js';
import { createMode } from './modes.js';
import { mulberry32, hashSeed, setLogicRand, lrand } from './rng.js';
import { Leaderboard } from './leaderboard.js';
import { Ads } from './ads.js';
import { Boss } from './boss.js';
import { BiomeBoss } from './biomeBoss.js';
import { BOSS_SHOW_SPECS, bossShowSpec, applyBossShow, updateBossShows, renderBossStageFx } from './bossshows.js';
import { RunEvents } from './runEvents.js';
import { OPENINGS, BOSS_ENTRIES, storyCardsFor, JOURNAL_BY_ID } from './narrative.js';
const BIOME_KEY_BY_STYLE = { lagoon: 'reef', strait: 'ice', isles: 'village', abyss: 'graveyard', vortex: 'trench' };
import { SpectacleRuntime } from './spectacles.js';
import {
  MAPS, WEAPON_DESC, WEAPON_COST, WEAPON_LORE_SHORT, PASSIVE_LORE_SHORT,
  EVOLUTIONS, EVO_BY_CARD, EVO_BY_WEAPON, EVO_STATES, EVO_CHAINS,
  HULL_MODS, HULL_MOD_ORDER,
  cardDirectionOf, cardTagOf,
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
import { getSaveNotices, flushSaveNoticeToast, stampSaveInfo } from './storage.js';
import { initShipRule, updateShipRules, renderShipRules } from './shipRules.js';
import { applyShipMastery } from './mastery.js';
import { setUiScale, patchContext, E1, tintImage } from './ui.js';
import { COLOR as C, FONT, alpha as tokAlpha } from './design/tokens.js';
import { SEMANTICS, drawPickupRing, drawShieldRing, drawHealPlus, drawThreatWarning, drawOffscreenCue } from './readability.js';
import { cutPath as inkCut, brassNail, brassTicks, Bar as GaugeBar, PaperCard, PrimaryButton, SecondaryButton, seal as inkSeal } from './design/components.js';
import { transitionDuration, transitionSpec, drawTransitionOverlay, TRANSITION_INPUT_LOCK } from './transition.js';
import { xpMarker, itemToken, worldTag } from './design/worldkit.js';
import { drawIcon as drawSvgIcon, hasSvgIcon } from './design/icons.js';
import { theme } from './theme.js';
import { hitProfile, feedbackSpec, WEAPON_SRC, FEEDBACK_TIERS, WEAPON_FAMILIES } from './feedback.js';
import { ART, biomeArt, hexA as artHexA, inkStroke } from './artstyle.js';
import { cardRule, cardVerb, card3Signature, CARD_HEAL, SAIL_DASH_CD } from './cards3.js';
import { ENCOUNTERS, buildEncounterChoices } from './encounters.js';



const HITSTOP_BUDGET_PER_SEC = 0.12;
const INPUT_BUFFER_MS = 100;
const _nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const ZERO_INPUT = Object.freeze({ active: false, dx: 0, dy: 0, mag: 0 });


const ITEM_NAME = {
  repair: '修理包', sail: '顺风旗', powder: '超载火药',
  ghost: '幽灵帆', vortex: '漩涡瓶', horn: '海怪号角',
  recon: '海鸟侦察', light: '雾中灯塔', cloak: '海藻斗篷',
  raft: '救生筏', stasis: '静滞网',
  tar: '焦油罐', bell: '声饵铃', grapple: '拖钩索', moor: '定海锚',
  bloodpact: '赤潮血契', shipwright: '船匠铃', painter: '拾荒秤', moonmirror: '月镜灯',
  abyssLantern: '归墟灯', chainHook: '连锁锚镖', mirrorTide: '镜潮盘', whalesiphon: '鲸息囊', inkCloud: '墨潮囊',
  boneTrap: '骨刺陷阱', starCompass: '星痕罗盘', tideCrown: '潮汐王冠', frostPearl: '霜珠', echoBell: '回声螺',
};
const ITEM_COLOR = {
  repair: '#7fe0b0', sail: '#8ec8ff', powder: '#ffb56a',
  ghost: C.bone, vortex: '#7fd0c8', horn: '#d09a6a',
  recon: '#ffe08a', light: '#ffe9b0', cloak: '#8fd8a8',
  raft: '#a8e8c8', stasis: '#c8b8ff',
  tar: '#b89a6a', bell: '#d8e8a8', grapple: '#ffcf8e', moor: '#9fd8e8',
  bloodpact: '#ff7a6a', shipwright: '#ffd98e', painter: '#d8c890', moonmirror: '#bfe8ff',
};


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
    case 'bloodpact': return `耗 ${pct(ic.bloodpact.costPct)} 现血 · ${ic.bloodpact.time}s 伤害 +${pct(ic.bloodpact.dmgBonus)}`;
    case 'shipwright': return `修船 ${pct(ic.shipwright.heal)} · 清冲刺 · 立刻触发船规`;
    case 'painter': return `空位折遗物币 + 免费重抽`;
    case 'moonmirror': return `自身回 ${pct(ic.moonmirror.heal)} · 队友回 ${pct(ic.moonmirror.allyHeal)} · 护盾 ${ic.moonmirror.guard}s`;
    case 'abyssLantern': return '照出渊眼破绽 8s · 下一轮伤害 +40%';
    case 'chainHook': return '连锁拖来 3 条鱼 · 打湿并聚拢';
    case 'mirrorTide': return '镜潮分身 5s · 挡下一次受击';
    case 'whalesiphon': return `回复 ${pct(ic.whalesiphon.heal)} 并震开贴身鱼群`;
    case 'inkCloud': return '墨潮遮目 4s · 鱼群失去索敌';
    case 'boneTrap': return '骨刺陷阱 6s · 范围伤害并流血';
    case 'starCompass': return '标记宝箱与补给 · 免费重抽 +1';
    case 'tideCrown': return '8s 伤害 +25% · 受到伤害 +10%';
    case 'frostPearl': return '冻结附近鱼群 2s · 留下霜区';
    case 'echoBell': return '回响上一件道具（60% 效果）';
  }
  return '';
}


const ITEM_POOL = ['repair', 'sail', 'vortex', 'powder', 'horn', 'recon', 'light', 'cloak', 'raft', 'stasis', 'tar', 'bell', 'grapple', 'moor', 'bloodpact', 'shipwright', 'painter', 'moonmirror', 'abyssLantern', 'chainHook', 'mirrorTide', 'whalesiphon', 'inkCloud', 'boneTrap', 'starCompass', 'tideCrown', 'frostPearl', 'echoBell'];


const ITEM_WAVE_POOL = ITEM_POOL.filter((k) => k !== 'sail');

export class Game {
  constructor(canvas, systemInfo) {
    this.canvas = canvas;
    
    
    const info = systemInfo || {};
    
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
    
    this.viewW = Math.max(1, Math.round(info.windowWidth || 1));
    this.viewH = Math.max(1, Math.round(info.windowHeight || 1));
    canvas.width = Math.floor(this.viewW * this.dpr);
    canvas.height = Math.floor(this.viewH * this.dpr);
    this._applyCanvasCss(this.viewW, this.viewH);

    
    this.ctx = canvas.getContext('2d');
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    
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

    
    this.glCanvas = tt.createCanvas();
    this.glCanvas.width = this.worldCanvas ? this.worldCanvas.width : canvas.width;
    this.glCanvas.height = this.worldCanvas ? this.worldCanvas.height : canvas.height;
    

    
    this.fx = new FxLayer();
    
    this.vfx = new Vfx();
    
    this.vfx.attachFx(this.fx);
    
    this._fxTierBase = tier === 'low' ? 0 : tier === 'mid' ? 1 : 2;
    
    this._fxTier = this.settings.reduceFx ? 0 : this._fxTierBase;
    this.vfx.setQuality(this._fxTier);
    this.fx.setQuality(this._fxTier);
    
    this.postfx = new PostFX(this.settings.reduceFx || tier === 'low' ? 'low' : tier);
    this.mode = createMode('solo');

    
    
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
      if (q && (String(q.perf) === '1' || globalThis.__P22Q_PERF)) this._perfAutoStart = true;
    } catch (e) {  }

    
    
    this.platform = new Platform();
    this.safe = this.platform.safe;
    this._clampSafe();
    this._hidden = false;

    
    this.input = new Input(this.canvas, this.viewW, this.viewH);
    this._worldReady = false;

    
    this.meta = new Meta();
    
    this.lb = new Leaderboard();
    this.ads = new Ads();
    this._pending = null;      
    
    this.daily = new Daily();
    this.onboarding = new Onboarding();
    this._noviceArmed = false; 

    
    this.images = new Images({ low: tier === 'low' });
    this.images.loadAll();

    
    
    this.sound = new Sound({ tier });
    
    this.settings.subscribe(() => {
      this._applyAudioSettings();
      this._applyPresentationSettings();
      this._applyFeedbackSettings();
    });
    this._applyAudioSettings();

    
    this.telemetry = new Telemetry({
      context: {
        platform: info.platform || '', model: info.model || '', system: info.system || '',
        tier, dpr: this.dpr, w: this.viewW, h: this.viewH,
      },
    });
    globalThis.__telemetry = this.telemetry; 

    
    this.scene = 'menu';
    this.menu = new Menu(this.viewW, this.viewH, this.meta, this.images, this.lb, this.settings, { tier, daily: this.daily, sound: this.sound });
    this.menu.setSafeArea(this.safe, this.viewW, this.viewH);
    
    this.menu.postfx = this.postfx;
    this.result = new Result(this.viewW, this.viewH, this.images);
    this.fade = 0;               
    this._fadeDur = transitionDuration('enter', this.settings.reduceMotion);
    this._menuTrans = null;      
    this._bossTrans = null;      
    this._bossIntroWas = false;
    this._transLog = [];         
    this.paused = false;         
    this._pauseBtns = null;
    this._lastPauseAt = 0;
    this.input.enabled = false;  
    
    this.input.onTap = (x, y, primary = true) => {
      this.sound.unlock();   
      if (this.uikit && this.uikit.active) {
        if (primary) this.uikit.onTap(x, y);
        return true;
      }
      if (this.scene === 'menu') {
        if (!primary) return true;
        // 长夜灯下 · 可滑动界面：菜单点击延后到抬手判定；拖动超过阈值只滚动不误触
        this._menuTapPending = { x, y };
        return true;
      }
      
      if (this.scene === 'result') {
        if (!primary) return true;
        const act = this.result.onTap(x, y);
        
        if (act && act !== 'daily-claim') {
          const kind = /^disabled/.test(act) ? 'ui_error'
            : (act === 'again' || act === 'menu' || act === 'endgame') ? 'ui_confirm' : 'ui_btn';
          this.sound.play(kind);
        }
        if (act === 'again') {
          if (this.online) {
            
            if (!this.onlineSession || this.onlineSession.role !== 'host') return true;
            this._settleRun();
            this._toMenu();
            this.menu.showLobby = true;
            this.menu.requestRematch();
          } else {
            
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
        
        else if (act === 'disabled-ad') {
          this.result.flashNotice(this.ads.available ? '本局遗物已翻倍 · 不能重复' : '广告暂不可用 · 稍后再试');
        }
        else if (act === 'disabled-again') this.result.flashNotice('等待房主重开');
        return true;
      }
      
      if (this.levelup.active) {
        
        if (!primary) return true;
        const idx = this.levelup.onTap(x, y);
        if (idx === 'reroll') this._rerollChoices();
        else if (idx === 'skip') this._skipChoice();
        else if (idx >= 0) this._pickChoice(idx);
        return true;
      }
      
      if (this.scene === 'game' && this.paused) {
        if (!primary) return true;
        this._pauseTap(x, y);
        return true;
      }
      if (this.scene === 'game' && !this.online && this._pauseBtnHit(x, y)) {
        this.openPause();
        return true;
      }
      
      if (this.hud && this.hud.skipCutscene && this.hud.skipCutscene()) return true;
      
      const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const ux = x - sa.left, uy = y - sa.top;
      const sw = this.viewW - sa.left - sa.right;
      const sh = this.viewH - sa.top - sa.bottom;
      
      if (this.online && this.mode && this.mode.onTap && this.mode.onTap(ux, uy, sw, sh, primary)) return true;
      
      if (this._tapItem(ux, uy, sw)) return true;
      
      if (this.settings.legacyControls) {
        const sid = this.hud.hitSkill(ux, uy, sw, sh, this.players.length);
        if (sid >= 0) { this._castSkill(this.players[sid]); return true; }
      }
      return false;
    };

    
    this.input.onZoneDown = (zone, x, y, touchId) => {
      this.sound.unlock();
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      const p = this.players[zone.playerId];
      if (!p || !p.actions || p.wreck || p.ship.hp <= 0) return;
      this.perfSampleMark(zone.kind === 'skill' ? 'skill' : (zone.kind === 'charge' ? 'charge' : 'dash'));
      if (zone.kind === 'dash') this._tryDash(p);
      else if (zone.kind === 'skill') {
        this._castSkill(p);
        this._noteGuide('dash');
      } else if (zone.kind === 'charge') {
        p.actions.startCharge(p, x, y, touchId);
        this._noteGuide('dash');
      }
    };
    this.input.onChannelStart = (id) => { this.perfSampleMark('move', { channel: id }); };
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
    
    this.input.onDoubleTap = this.settings.legacyControls ? (x, y) => {
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      const id = this.players.length > 1 ? (x >= this.viewW / 2 ? 1 : 0) : 0;
      const p = this.players[id];
      if (p && p.actions && !p.wreck && p.ship.hp > 0) this._tryDash(p);
    } : null;
    
    this.input.onAltDash = (pid) => {
      this.sound.unlock();
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      this.perfSampleMark('dash', { alt: true });
      const p = this.players[pid] || this.players[0];
      if (p && p.actions && !p.wreck && p.ship.hp > 0) this._tryDash(p);
    };
    this.input.onAltSkill = (pid) => {
      this.sound.unlock();
      if (this.scene !== 'game' || !this.players || (this.levelup && this.levelup.active)) return;
      this.perfSampleMark('skill', { alt: true });
      const p = this.players[pid] || this.players[0];
      if (p) this._castSkill(p);
    };
    // P24-CARDUI：升级面板的滑动（844 单列 scroll-snap）与悬停；
    // 长夜灯下：菜单/海图的拖动滚动、手风琴展开与回弹惯性也走同一组原始指针事件
    this.input.onRawStart = (x, y, id) => {
      if (this.levelup && this.levelup.active) { this.levelup.onRawStart(x, y, id); return; }
      if (this.scene === 'menu' && this.menu && this.menu.onRawStart) this.menu.onRawStart(x, y, id);
    };
    this.input.onRawMove = (x, y, id) => {
      if (this.levelup && this.levelup.active) { this.levelup.onRawMove(x, y, id); return; }
      if (this.scene === 'menu' && this.menu && this.menu.onRawMove) this.menu.onRawMove(x, y, id);
    };
    this.input.onRawEnd = (x, y, id) => {
      if (this.levelup && this.levelup.active) {
        const idx = this.levelup.onRawEnd(x, y, id);
        if (idx >= 0) this._pickChoice(idx);
        return;
      }
      if (this.scene === 'menu' && this.menu) {
        const consumed = this.menu.onRawEnd ? this.menu.onRawEnd(x, y, id) : false;
        const pend = this._menuTapPending;
        this._menuTapPending = null;
        if (pend && !consumed) this._actMenuTap(pend.x, pend.y);
      }
    };
    
    try {
      if (typeof window !== 'undefined' && window.addEventListener) {
        this._onPauseKey = (e) => {
          if (!e || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
          if (this.scene !== 'game' || this.online || (this.levelup && this.levelup.active)) return;
          try { e.preventDefault(); } catch (err) {  }
          if (this.paused) this.closePause(true);
          else this.openPause();
        };
        window.addEventListener('keydown', this._onPauseKey);
        // 长夜灯下：桌面预览支持滚轮滚动船坞/手记/图鉴抽屉
        this._onWheel = (e) => {
          if (this.scene !== 'menu' || !this.menu || !this.menu.onWheel) return;
          try {
            if (this.menu.onWheel(e.deltaX || 0, e.deltaY || 0, e.clientX || 0, e.clientY || 0)) {
              if (e.preventDefault) e.preventDefault();
            }
          } catch (err) {  }
        };
        window.addEventListener('wheel', this._onWheel, { passive: false });
      }
    } catch (e) {  }

    
    this.platform.onHide(() => {
      this._hidden = true;
      this.lastTs = 0;
      if (this.input) this.input.reset();
      this._cancelCharges();
      if (this.sound) this.sound.suspend();   
      if (this.menu && this.menu.bg && this.menu.bg.setPaused) this.menu.bg.setPaused(true);
    });
    this.platform.onShow(() => {
      this._hidden = false;
      this.lastTs = 0;
      // P22-Q07：回到前台给 0.6s 恢复缓冲，暂停/切后台恢复不偷袭
      if (this.scene === 'game') this._resumeGrace = 0.6;
      if (this.sound) this.sound.resume();
      if (this.menu && this.menu.bg && this.menu.bg.setPaused) this.menu.bg.setPaused(false);
      
      this._resizeViewport();
    });
    this._bindViewportEvents();
    this._resizeViewport();
    this._applyPresentationSettings(true);

    this.lastTs = 0;
    this.running = false;
    this.hitstop = 0;            
    this._hitstopLock = 0;       
    this._hitstopWin = { t: 0, used: 0 }; 
    this._cinePause = 0;         
    this._xpOrbPool = [];       
    this.events = [];
    this.wakeParticles = [];
    this._wakePool = [];      
    this._maxWakes = 400;     
    this._wakeAcc = 0;
    this._debugBaseOnly = false; 
    this._showProf = false;      
    
    this._prof = {
      on: false, acc: null, samples: [], max: 600,
      tUpdate: 0, tRender: 0, tFrame: 0, _last: 0, _frameStart: 0, _t0: 0,
    };
    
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
    } catch (e) {  }
    if (this._uikitLaunch) this.openUiKit();
    this._syncSaveNotices();
    stampSaveInfo({ viewport: [this.viewW, this.viewH], tier: this.renderTier, seed: this.seed });
  }

  openUiKit() {
    if (!this.uikit) this.uikit = new UiKit(this.viewW, this.viewH, { safe: this.safe });
    this.uikit.resize(this.viewW, this.viewH);
    this.uikit.setSafe(this.safe);
    if (this.menu) { this.menu.showSettings = false; this.menu.showFeedback = false; }
    this.uikit.open();
  }

  
  
  _syncSaveNotices() {
    const list = getSaveNotices();
    this.saveNotices = list;
    this.saveNoticeText = list.map((n) => n.text).join('；');
    if (this.menu && typeof this.menu.setSaveNotice === 'function') this.menu.setSaveNotice(this.saveNoticeText);
    flushSaveNoticeToast();
    return list;
  }

  
  _applyCanvasCss(w, h) {
    const c = this.canvas;
    if (c && c.style) {
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    }
  }

  
  _bindViewportEvents() {
    const onResize = (res) => { try { this._resizeViewport(res); } catch (e) {  } };
    try {
      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('resize', () => onResize());
        window.addEventListener('orientationchange', () => setTimeout(() => onResize(), 80));
      }
    } catch (e) {  }
    try {
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            if (this.sound) this.sound.suspend();
            if (this.menu && this.menu.bg && this.menu.bg.setPaused) this.menu.bg.setPaused(true);
          } else {
            if (this.sound) this.sound.resume();
            if (this.menu && this.menu.bg && this.menu.bg.setPaused) this.menu.bg.setPaused(false);
            onResize();
          }
        });
      }
    } catch (e) {  }
    try {
      if (typeof tt !== 'undefined' && typeof tt.onWindowResize === 'function') tt.onWindowResize(onResize);
    } catch (e) {  }
  }

  
  
  
  _fullWindowSize(sys, w, h) {
    let sw = Math.round((sys && sys.screenWidth) || 0);
    let sh = Math.round((sys && sys.screenHeight) || 0);
    if (sw < 2 || sh < 2) return { w, h };
    
    if ((w >= h) !== (sw >= sh)) { const t = sw; sw = sh; sh = t; }
    const close = sw / Math.max(1, w) < 1.35 && sh / Math.max(1, h) < 1.35;
    if (close && sw >= w && sh >= h) return { w: sw, h: sh };
    return { w, h };
  }

  
  _resizeViewport(info = null) {
    let sys = info && info.windowWidth ? info : null;
    if (!sys) {
      try { sys = tt.getSystemInfoSync(); } catch (e) { sys = null; }
    } else if (sys && !sys.screenWidth) {
      
      try {
        const si = tt.getSystemInfoSync();
        sys = Object.assign({}, sys, { screenWidth: si.screenWidth, screenHeight: si.screenHeight });
      } catch (e) {  }
    }
    const winW = Math.max(1, Math.round((sys && sys.windowWidth) || (typeof window !== 'undefined' && window.innerWidth) || this.viewW));
    const winH = Math.max(1, Math.round((sys && sys.windowHeight) || (typeof window !== 'undefined' && window.innerHeight) || this.viewH));
    const full = this._fullWindowSize(sys, winW, winH);
    const w = Math.max(1, full.w);
    const h = Math.max(1, full.h);
    this._rawDpr = Math.max(1, Number((sys && sys.pixelRatio) || this._rawDpr || this.dpr || 1));
    const dpr = Math.min(this._rawDpr, this._dprCapForTier(this.renderTier));
    const same = w === this.viewW && h === this.viewH && dpr === this.dpr;
    
    this._applyCanvasCss(w, h);
    if (same) {
      
      this.safe = this.platform ? this.platform.refreshSafeArea() : this.safe;
      this._clampSafe();
      if (this.menu) this.menu.setSafeArea(this.safe, this.viewW, this.viewH);
      this._updateActionZones();
      return false;
    }

    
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

  _mapBiome() {
    const m = this.mapGen && this.mapGen.map;
    return (m && m.biome) || 'reef';
  }

  _applyAudioSettings() {
    if (!this.sound || !this.settings) return;
    if (this.sound.setMasterVolume) this.sound.setMasterVolume(this.settings.masterVolume);
    if (this.sound.setMusicVolume) this.sound.setMusicVolume(this.settings.musicVolume);
    if (this.sound.setSfxVolume) this.sound.setSfxVolume(this.settings.sfxVolume);
    this.sound.setMusicOn(this.settings.music);
    this.sound.setSfxOn(this.settings.sfx);
  }

  
  _scaleForTier(tier) {
    return tier === 'low' ? 0.62 : tier === 'mid' ? 0.8 : 1;
  }

  _dprCapForTier(tier) {
    
    return tier === 'low' ? 1.5 : tier === 'mid' ? 2 : 2.5;
  }

  _fxReduced() {
    return !!(this.settings && this.settings.reduceFx);
  }

  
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

  
  
  _applyPresentationSettings(initial = false) {
    if (!this.settings) return;
    const pref = this.settings.quality;
    const nextTier = this._forcedTier
      || ((pref === 'low' || pref === 'mid' || pref === 'high') ? pref : this._deviceTier)
      || this.renderTier;
    this.renderTier = nextTier;
    // 分辨率自适应只在真实主循环运行中生效，避免离线步进/截图脚本误降世界分辨率
    const autoScaleLow = !!this._lowQuality && !!this.running;
    let nextScale = this._scaleForTier(nextTier);
    if (autoScaleLow) nextScale = Math.min(nextScale, nextTier === 'low' ? 0.5 : nextTier === 'mid' ? 0.68 : 0.78);
    this._appliedScale = this._appliedScale ?? this.renderScale;
    if (nextScale !== this._appliedScale) this._setRenderScale(nextScale);
    const cap = this._dprCapForTier(nextTier);
    const wantDpr = Math.min(this._rawDpr || this.dpr || 1, cap);
    if (!initial && Math.abs(wantDpr - this.dpr) > 1e-4) {
      try { this._resizeViewport(); } catch (e) {  }
    }
    const reduceFx = this.settings.reduceFx;
    
    const autoLow = !!this._lowQuality;
    const lowFx = reduceFx || autoLow;
    this._fxTierBase = nextTier === 'low' ? 0 : nextTier === 'mid' ? 1 : 2;
    
    const prefFx = this.settings.fxPref;
    let fxTier = prefFx === 'low' ? 0 : prefFx === 'mid' ? 1 : prefFx === 'high' ? 2 : this._fxTierBase;
    if (lowFx) fxTier = 0;
    this._fxTier = fxTier;
    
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
      this.fishSchool.hitFlashDecay = fl >= 0.9 ? 1 / 0.032 : fl > 0 ? 1 / 0.035 : 0;
    }
    if (this.players) {
      for (const p of this.players) {
        if (p && p.ship) p.ship.knockScale = s.knockScale;
      }
    }
    
    const pref = s.fxPref;
    const lowFx = !!s.reduceFx || !!this._lowQuality;
    let q = pref === 'low' ? 0 : pref === 'mid' ? 1 : pref === 'high' ? 2 : this._fxTierBase;
    if (lowFx) q = 0;
    this._fxTier = q;
    if (this.vfx) this.vfx.setQuality(q);
    if (this.fx && this.fx.setQuality) this.fx.setQuality(q);
    if (this.hud) this.hud.effectsLevel = q === 0 ? 'low' : q === 1 ? 'mid' : 'high';
    if (this.seaGL && this.seaGL.setLowQuality) {
      
      this.seaGL.setLowQuality(!!s.reduceFx || this._lowQuality || this.renderTier === 'low');
    }
  }

  
  getFeedbackSpec() {
    return feedbackSpec(this.settings);
  }

  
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
    // P22-Q07：暂停恢复 0.6s 缓冲，Boss/鱼群计时冻结后再走
    this._resumeGrace = resume ? 0.6 : 0;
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

    {
      const pl = this.players && this.players[0];
      const T = this.director ? this.director.time : 0;
      const mm = Math.floor(T / 60), ss = Math.floor(T % 60);
      const WNAME = {
        broadside: '舷炮', lightning: '引雷', lantern: '灯笼', dolphin: '海豚', whirlpool: '唤潮',
        charge: '撞角', frost: '寒潮', mine: '水雷', beacon: '灯塔', ballista: '船首弩',
        whalesong: '鲸歌', tentacle: '触手', trawl: '拖网', depthcharge: '深弹', whaleoil: '鲸油',
        cleaver: '斩浪斧', tether: '缚潮索', ricochet: '回潮刃', frostlance: '霜铳', tidestele: '镇潮碑',
      };
      const parts = [];
      if (pl && pl.weapons) {
        for (const k of Object.keys(WNAME)) {
          if ((pl.weapons[k] | 0) > 0) parts.push(`${WNAME[k]}${pl.weapons[k]}`);
        }
      }
      const items = pl && pl.items && pl.items.length
        ? pl.items.map((k) => ITEM_NAME[k] || k).join(' / ') : '无';
      const evolved = pl && this._evolvedCount ? this._evolvedCount(pl) : 0;
      const phase = this.director && this.director.phase ? this.director.phase.name : '';
      const score = this.hud ? this.hud.score : 0;
      const kills = this.director ? this.director.totalKills : 0;
      const lines = [
        `击杀 ${score} · 鱼获 ${kills} · 计时 ${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} · ${phase}`,
        `等级 Lv${pl ? pl.level : 1} · 进化 ${evolved} · 连杀 ${this.hud ? this.hud.combo : 0} · 道具：${items}`,
        `构筑：${parts.length ? parts.slice(0, 8).join(' · ') : '无'}`,
        this.evacuating ? `撤离倒计时 ${Math.ceil(Math.max(0, CONFIG.run.duration - T))}s` : '继续航行可返回战斗；结算页查看完整战报',
      ];
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${portrait ? 10 : 11}px ${FONT.body}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillStyle = i === 0 ? C.paperInk : C.paperInkSoft;
        ctx.fillText(this._clip ? this._clip(ctx, lines[i], pw - 44) : lines[i],
          Math.round(p.x + pw / 2), Math.round(p.y + 126 + i * 16), pw - 44);
      }
      ctx.restore();
    }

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
      try { this.onlineSession.dispose(); } catch (e) {  }
      this.onlineSession = null;
    }
    this.online = false;
    const fromScene = this.scene;
    this.scene = 'menu';
    this.paused = false;
    this.input.enabled = false;
    this._bossTrans = null;
    this._bossIntroWas = false;
    
    if (fromScene !== 'menu') {
      const dur = transitionDuration('menu', this.settings && this.settings.reduceMotion);
      this._menuTrans = { t: 0, dur };
      this._logTransition('menu', dur);
    }
    
    if (wasRun && this.platform.hasRecorder()) this.platform.stopRecording();
    this.result.close();
    
    
    this.finished = false;
    this.fade = 0;
    this.hitstop = 0;
    this._hitstopLock = 0;
    this._hitstopWin = { t: 0, used: 0 };
    this._cinePause = 0;
    this.slowmo = 0;
    if (this.levelup) this.levelup.close();
    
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

  
  _prepareAgain() {
    this._toMenu();
    if (this.menu && typeof this.menu.openPrep === 'function') this.menu.openPrep({ from: 'again' });
  }

  
  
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
    const frostlance = new FrostLance(ship);
    const tidestele = new TideStele(ship);
    const weapons = {
      broadside: 0, sail: 0,
      lightning: 0, lantern: 0,
      dolphin: 0, whirlpool: 0, charge: 0,
      frost: 0, tentacle: 0,
      mine: 0, beacon: 0, ballista: 0, whalesong: 0,
      trawl: 0, depthcharge: 0, whaleoil: 0,
      cleaver: 0, tether: 0, ricochet: 0, frostlance: 0, tidestele: 0,
      compass: 0, ram: 0, net: 0, school: 0, tide: 0, keel: 0,
      loader: 0, ember: 0, undertow: 0, barnacle: 0,
    };
    
    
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
      if (lset.has('frostlance')) {
        weapons.frostlance = 1;
        frostlance.setLevel(1);
      }
      if (lset.has('tidestele')) {
        weapons.tidestele = 1;
        tidestele.setLevel(1);
      }
    }
    
    const shipDef = CONFIG.ships.find((s) => s.id === shipId) || CONFIG.ships[0];
    
    
    ship.shipId = shipDef.id;
    ship.shipType = shipDef.mark || shipDef.id;
    ship.artHullId = shipDef.art || (ship.shipType === 'ram' ? 'shipRamHull'
      : ship.shipType === 'lantern' ? 'shipLanternHull' : 'shipMainHull');
    ship.shipRule = shipDef.rule || '';
    ship.ruleCfg = shipDef.ruleCfg || {};
    const comps = {
      lightning, lantern, dolphin, whirlpool, charge, frost, tentacle,
      mine, beacon, ballista, whalesong, trawl, depthcharge, whaleoil,
      cleaver, tether, ricochet, frostlance, tidestele,
    };
    // 初始武器：按备战页所选带入本局（默认舷侧火炮）；选了别的就不再硬塞舷炮
    const starterId = (useMeta && this.meta && typeof this.meta.starterWeapon === 'function')
      ? this.meta.starterWeapon() : 'broadside';
    const starter = (starterId && starterId !== 'broadside'
      && (CONFIG.weapons[starterId] || STARTER_WEAPON_IDS.has(starterId))) ? starterId : 'broadside';
    weapons[starter] = 1;
    if (starter === 'broadside') cannon.setLevel(1);
    else if (comps[starter]) comps[starter].setLevel(1);
    for (const k of Object.keys(shipDef.kit || {})) {
      if (k === 'broadside' && starter !== 'broadside') continue;
      const lv = Math.max(weapons[k] || 0, shipDef.kit[k]);
      weapons[k] = lv;
      if (k === 'broadside') cannon.setLevel(Math.max(cannon.level, lv));
      else if (comps[k]) comps[k].setLevel(lv);
    }
    
    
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
      frostlance,
      tidestele,
      weapons,
      baseW,
      xp: 0,
      level: 1,
      nextXp: this._xpForLevel(1),
      pendingLevels: 0,
      _naturalChoicePicks: 0,
      _openingSupplyPicks: 0,
      
      _repairPicks: 0,
      _seenFaces: new Set(),
      _lastOfferFaces: new Set(),
      _evoPityUsed: false,
      _evoPityPending: false,
      _evoPityLast: null,
      
      _growthSeq: 0,
      _encounterDue: false,
      _seenEncounters: new Set(),
      _encounterLog: [],
      _surgeThresholdDelta: 0,
      _surgeMaxDelta: 0,
      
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
      items: [],            
      ghost: false,         
      usedLastStand: false, 
      buffs: { sail: 0, powder: 0, recon: 0, light: 0, cloak: 0, raft: 0, sonar: 0, moor: 0 },
      itemCd: 0,
      
      
      skill: { cd: 0, maxCd: ULTIMATE.maxCd, castT: 0 },
      
      actions: new Actions(ship, this.settings ? this.settings.controlScheme : 'streamlined'),
      
      hullMods: {},
      hullModState: null,
      _upgradeNo: 0,
      _upgradeQueue: [],
      _currentOfferNo: null,
    };
    initShipRule(player, shipDef);
    initHullMods(player);
    
    const masteryLv = this._shipMasteryLevel ? this._shipMasteryLevel(shipId) : 1;
    applyShipMastery(player, shipId, masteryLv);
    return player;
  }

  _bindPlayers(players) {
    this.players = players;
    
    const p = players[0];
    this.ship = p.ship;
    this.cannon = p.cannon;
    this.weapons = p.weapons;
    this._pendingLevels = 0;
  }

  
  _ensureWorld() {
    if (this._worldReady || this._bake) return;
    
    if (this.images && !this.images.get('sandTex') && (this._sandWait = (this._sandWait || 0) + 1) < 60) {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setTimeout(() => this._ensureWorld(), 16));
      }
      return;
    }
    this._startBake();
  }

  
  _startBake() {
    setLogicRand(mulberry32(hashSeed(this.seed + '::logic')));
    this.mapGen = new MapGen(this.seed, this._worldStyle || null, this.renderTier);
    this._biome = createBiomeState(this.mapGen.map, this.renderTier);
    this.sea = new Sea(this.mapGen);
    const sandTex = this.images && this.images.get('sandTex');
    
    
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
    
    this.seabed.sandTex = sandTex;
    this.seabed.beginGrid();
    this.seabed.beginBuild();
    
    this._wtJob = this._waterTile ? null : createWaterTileJob();
    this._bake = {
      stage: 'grid',
      done: 0,
      total: this.seabed._gh + this.seabed._bs.h + 512 + 1,
      cacheKey,
    };
  }

  
  
  _pumpBake(budgetMs) {
    if (!this._bake || this._worldReady) return;
    const t0 = performance.now();
    if (this._pendingStart && !this._bakePendingAt) this._bakePendingAt = t0;
    
    const budget = this._pendingStart ? 24 : Math.max(1, budgetMs || 5);
    let guard = 0;
    while (guard++ < 4096) {
      const b = this._bake;
      if (b.stage === 'grid') {
        b.done += 8;
        if (this.seabed.stepGrid(8)) b.stage = 'seabed';
      } else if (b.stage === 'seabed') {
        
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
    
    setLogicRand(mulberry32(hashSeed(this.seed + '::logic')));
    this.mapGen = new MapGen(this.seed, this._worldStyle || null, this.renderTier);
    this._biome = createBiomeState(this.mapGen.map, this.renderTier);
    this.sea = new Sea(this.mapGen);
    this.seabed = new Seabed(this.mapGen, this.images);
    this._finishWorldFromAssets();
  }

  
  _finishWorldFromAssets() {
    
    if (!this._waterTile) this._waterTile = buildWaterTile();
    
    if (!this.seaGL) {
      try { this.seaGL = new SeaGL(this.glCanvas); } catch (e) { this.seaGL = null; }
    }
    this._seaFallback = !this.seaGL || this.seaGL.ok === false;
    if (!this._seaFallback) {
      
      if (this.seaGL.setTier) this.seaGL.setTier(this.renderTier);
      this.seaGL.setSeabed(this.seabed);
      this.seaGL.setWaterTile(this._waterTile);
    } else {
      this.seaGL = null;
    }
    
    if (this.seabed) this.seabed.mapGen = null;
    this._causticPattern = null; 
    this.seaLife = new SeaLife(this.mapGen.map, mulberry32(hashSeed(this.seed + '::sealife')), this.seabed);
    this._initGulls();
    const spawn = this.mapGen.map.spawns[0];
    this._bindPlayers([this._makePlayer(0, spawn, false)]);
    this.fishSchool = new FishSchool(this.mapGen.map, mulberry32(hashSeed(this.seed + '::fish')), this.renderTier);
    this.fishSchool.hitFlashDecay = 1 / 0.032;
    this.shark = new Shark(this.mapGen.map, mulberry32(hashSeed(this.seed + '::shark')));
    if (!this.input) this.input = new Input(this.canvas, this.viewW, this.viewH);
    this.camera = this._makeCamera(spawn);
    this.hud = new Hud(this.settings);
    this.hud.onComboCue = (tier) => this._onComboCue(tier);
    this._applyFeedbackSettings();
    this.wakeParticles = [];
    this._applyPresentationSettings();
  }

  
  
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
    
    this._initWorld();
  }

  
  
  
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
    
    this._perfT = 0;
    this._perfN = 0;
    this._fadeDur = transitionDuration('enter', this.settings && this.settings.reduceMotion);
    this.fade = 1;
    this._menuTrans = null;
    this._bossTrans = null;
    this._bossIntroWas = false;
    this.paused = false;
    this._resumeGrace = 0;
    this._logTransition('enter', this._fadeDur);
    this.input.enabled = true;
    
    const modeId = (this.menu.modes[this.menu.selectedMode] || {}).id || 'solo';
    const shipId = this.menu.currentShipId ? this.menu.currentShipId() : ((this.menu.ships[this.menu.selectedShip] || {}).id || 'sail');
    this.telemetry.beginRun();
    this.telemetry.event('run_start', {
      mode: modeId, ship: shipId, seed: this.seed,
      players: this.players.length, tier: this.renderTier, online: false,
    });
    
    if (this.platform.hasRecorder()) this.platform.startRecording(180);
    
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
    
    if (this._seaFallback && !this._fallbackNoted) {
      this._fallbackNoted = true;
      if (this.hud) this.hud.onEvent({ type: 'banner', text: '当前设备不支持 WebGL · 已切换 2D 海面', color: C.brassHi, long: true });
    }
  }

  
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
    
    if (session.status !== 'playing') session._handleRoom(client.room);
    this.mode = attachPvpToGame(this, session);
    this.telemetry.event('online_room_enter', {
      mode: session.mode, role: session.role, room: session.roomCode || '',
      match: session.matchId || 0, players: this.players.length,
    });
  }

  
  
  
  
  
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
      
      { a: side - shotSpread, d: 130, n: 1 },
      { a: side + shotSpread, d: 130, n: 1 },
      { a: side + Math.PI - shotSpread, d: 130, n: 1 },
      { a: side + Math.PI + shotSpread, d: 130, n: 1 },
      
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
    
    this._tideMods = this._getTideMods ? this._getTideMods() : null;
    this.contractBoard = null;
    if (this.onlineSession) {
      try { this.onlineSession.dispose(); } catch (e) {  }
      this.onlineSession = null;
    }
    const modeId = (this.menu.modes[this.menu.selectedMode] || {}).id || 'solo';
    this.mode = createMode(modeId);
    const spawns = this.mode.spawns(this.mapGen.map);
    const shipId = this.menu.currentShipId ? this.menu.currentShipId() : ((this.menu.ships[this.menu.selectedShip] || {}).id || 'sail');
    const shipDef = CONFIG.ships.find((s) => s.id === shipId) || CONFIG.ships[0];
    this._bindPlayers(spawns.map((s, i) => this._makePlayer(i, s, true, shipId)));
    
    this._shipRuleBanner = shipDef && shipDef.feature
      ? { text: `${shipDef.name} · ${shipDef.feature}`, at: 0.8, done: false }
      : null;
    
    if (this.sea) {
      this.sea.time = 0;
      if (this.sea._refreshWind) this.sea._refreshWind(0);
    }
    this.fishSchool = new FishSchool(this.mapGen.map, mulberry32(hashSeed(this.seed + '::fish')), this.renderTier,
      this._tideMods ? this._tideMods.fauna : null);
    this.fishSchool.hitFlashDecay = 1 / 0.032;
    this.shark = new Shark(this.mapGen.map, mulberry32(hashSeed(this.seed + '::shark')));
    this.seaLife = new SeaLife(this.mapGen.map, mulberry32(hashSeed(this.seed + '::sealife')), this.seabed);
    
    
    this._seedOpeningPack();
    const target = this.mode.cameraTarget(this);
    this.camera = this._makeCamera(target);
    this.hud = new Hud(this.settings);
    this.hud.onComboCue = (tier) => this._onComboCue(tier);
    
    this._lightStopCd = 0;
    this._dpsBuckets = new Array(19).fill(0);
    this._dpsPeak = 0;
    this._luck = { rareCards: 0, epicChest: 0, legendary: 0 };
    this._pacingIdx = 0;
    this._openingCard = false; 
    this._firstNaturalLv3At = null;   
    this._firstNaturalChoiceAt = null;
    this._choiceSource = 'natural';
    this._phaseShown = 0;             
    this._stageBannerQueue = []; 
    
    if (this.fishSchool.prewarm) this.fishSchool.prewarm(this.ctx, this.camera, this.sea, this.images);
    
    
    const career = Career.load();
    const novice = !!this._noviceArmed;
    this._noviceArmed = false;
    
    this.onboarding.begin(career.runs, novice, this._pendingGoal || '');
    this._pendingGoal = '';
    this._runTips = this.onboarding.tips;
    this._levelMarks = [];      
    this._firstEvoAt = null;    
    this._pendingEvoFx = [];    
    this._evoQueuedAt = 0;
    this._evoPerf = null;       
    this._dailyNoted = false;   
    this.director = new Director();
    this.levelup = new LevelUp(this.viewW, this.viewH, this.images);
    this.levelup.sound = this.sound;
    this.slowmo = 0;
    this.hitstop = 0;          
    this._hitstopLock = 0;
    this._hitstopWin = { t: 0, used: 0 };
    this._cinePause = 0;
    this._xpOrbPool = [];
    this._applyFeedbackSettings();
    this.evacuating = false;   
    this.finished = false;     
    this.lastCause = null;     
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
    
    this.vfx.clear();
    
    if (this.sound) this.sound.resetRun();
    this._bossSeg = null;        
    this._evacSec = null;        
    this._sfxQueue = null;       
    this._lastResultNotice = '';
    this.wakeParticles = [];
    this.xpOrbs = [];
    this.events.length = 0;
    this.eventScore = 0;
    statusSystem.reset();
    
    this.itemNodes = this.mapGen.map.items.map((it, i) => ({
      x: it.x, y: it.y, kind: ITEM_POOL[i % ITEM_POOL.length], taken: false,
    }));
    
    const chest = this.mapGen.map.chest;
    this.itemNodes.push({ x: chest.x + 56, y: chest.y - 34, kind: 'ghost', taken: false });
    this.mapGen.map.itemNodes = this.itemNodes; 
    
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
    
    this.itemZones = [];
    this.undertows = [];
    this.activeDecoy = null;
    this._emberCd = 0;
    this._itemWaveT = 0;
    this._itemWaveN = 0;
    
    this.itemRand = mulberry32(hashSeed(this.seed + '::items'));
    this.itemBag = [];
    
    const map = this.mapGen.map;
    
    map.rocks = map.rocks.filter((r) => !r.tentacle && !r.bossTemp);
    if (map.fx && map.fx.floes) map.fx.floes = map.fx.floes.filter((r) => !r.bossTemp);
    
    if (map.fx && map.fx.huts) {
      for (const L of map.fx.huts) {
        L.burning = 0;
        L.burnMax = 0;
        L.burnt = false;
      }
    }
    for (const rock of map.rocks) rock.sunk = false;
    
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
    this._affixHinted = new Set();  
    this.eventRand = mulberry32(hashSeed(this.seed + '::events'));
    
    this._squadPlan = (CONFIG.fish.squads || []).slice();
    this.sea.surge = 1; 
    
    this._chest = { fired: false, t: 0, looted: false };
    
    this._pickupFx = [];
    
    this._pickupFly = [];
    this._slotFlash = null;
    this._bagFullPulse = null;   
    
    this._eliteFx = [];
    
    this._stormFx = { flash: 0, next: 1.6, bolt: 0, boltA: 0, boltSeed: 0 };
    this.input.setMode(this.mode.id);
    this._updateActionZones();
    
    this._freeReroll = 1;
    this._rerollState = { free: true, ad: this.ads.available, used: false };
    this._pending = null;
    
    const biome = this.mapGen.map.biome || 'reef';
    this.boss = new BiomeBoss(this.mapGen.map, mulberry32(hashSeed(this.seed + '::boss')), biome, { trial: isTrialMode(modeId) });
    try {
      const bt = this.boss.type;
      if (this.images && this.images.get) { this.images.get(`p24Boss_${bt}`); this.images.get(`p24Boss_${bt}_p2`); }
    } catch (e) { }
    this.boss.tier = this.renderTier;
    this.bossKilled = false;
    this._bossWarned = false;
    
    this._bossStageFx = [];
    this._bossShowLog = [];
    this._bossShowState = null;
    
    this.runEvents = new RunEvents(
      this.mapGen.map,
      mulberry32(hashSeed(this.seed + '::runevents')),
      this.renderTier,
      this.images,
      this._tideMods ? { eventCount: this._tideMods.eventCount, eventTimes: this._tideMods.eventTimes } : null
    );
    
    this.spectacle = new SpectacleRuntime(this.mapGen.map, this);
    if (this._makeContracts) {
      try { this.contractBoard = this._makeContracts(); } catch (e) { this.contractBoard = null; }
    }
    
    
    this._cine = null;
    this._rumble = null;
    this._applyPresentationSettings();
    this._showRunIntro(false);
  }

  
  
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
    
    this._story = { t: 0, shown: new Set(), notes: new Set(), queue: [], style, mapKey: BIOME_KEY_BY_STYLE[style] || 'reef' };
    this._note(`open_${style}`);
    this._cine = { t: 0, dur: 2.8, punch: 0.05 };
    if (this.hud && this.hud.showIntro) {
      const op = OPENINGS[style] || null;
      const base = op ? op.lines.join(' ') : (info.intro || info.bio);
      const story = !!(op && !this.onboarding);
      this.hud.showIntro({
        name: info.name,
        tag: info.biome,
        line: this.onboarding ? this.onboarding.introLine(base) : base,
        lines: story ? op.lines : null,
        story,
        color: 'rgba(232,214,168,0.72)',
        dur: story ? 5.4 : 2.8,
      });
    }
    return true;
  }

  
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

  
  
  _bossEntrance(e) {
    const type = (this.boss && this.boss.type) || e.bossType || 'reef';
    const map = this.mapGen && this.mapGen.map;
    const fx = (map && map.fx) || {};
    const x = e.x, y = e.y;
    const show = applyBossShow(this, 'entrance', e);
    const deg = show.deg;
    const camSpec = show.spec.entrance.camera;
    
    this._cine = { t: 0, dur: camSpec.dur, punch: camSpec.punch };
    if (type === 'ice') {
      
      this._rumble = deg.camScale > 0
        ? { t: 1.8, max: 1.8, amp: 5 * deg.camScale }
        : null;
      this.vfx.shock(x, y, 240, ART.verdig, 0.9);
    } else if (type === 'village') {
      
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
      
      const wrecks = fx.wrecks || [];
      const n = Math.max(1, Math.round(3 * deg.fxScale));
      for (const L of wrecks.slice(0, n)) {
        this.vfx.wood(L.x, L.y, Math.random() * Math.PI * 2, 0.8);
      }
      this.vfx.shock(x, y, 210, ART.verdig, 0.8);
    } else if (type === 'trench') {
      
      this._cine.pull = 1.8;
      const T = fx.trench;
      if (T) this.vfx.shock(T.x, T.y, T.r1 * 0.72, ART.verdig, 1.1);
      this.vfx.shock(x, y, 200, ART.verdig, 0.8);
    } else {
      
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

  
  
  _bossPhase(e) {
    const type = (this.boss && this.boss.type) || e.bossType || 'reef';
    const show = applyBossShow(this, 'phase', e);
    const deg = show.deg;
    const x = e.x, y = e.y;
    
    
    const lowMotion = !!(deg.reduceFx || deg.reduceShake);
    if (deg.camScale > 0) {
      const slow = lowMotion ? 0 : 0.16;
      if (slow > 0) this.slowmo = Math.max(this.slowmo || 0, slow);
      this._applyHitstop(lowMotion ? 0.03 : 0.06);
      this._cinePause = Math.max(this._cinePause || 0, lowMotion ? 0.1 : 0.14);
      const tintCol = (this.boss && this.boss.def && this.boss.def.color) || show.spec.color || '#ff9a82';
      this._cine = { t: 0, dur: 0.9, punch: 0.05, zoom: lowMotion ? 0.02 : 0.07, tint: tintCol };
    }
    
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

  
  
  _runNarrative(win, cause) {
    const map = this.mapGen && this.mapGen.map;
    const style = (map && map.styleId) || 'lagoon';
    const info = MAPS[style] || MAPS.lagoon;
    if (win) return { map: info.name, text: info.win };
    
    if (style === 'isles') return { map: info.name, text: info.lose };
    return { map: info.name, text: `${cause || '船体耗尽'}。${info.lose}` };
  }

  
  _storyState() {
    if (!this._story) {
      const style = (this.mapGen && this.mapGen.map && this.mapGen.map.styleId) || 'lagoon';
      this._story = { t: 0, shown: new Set(), notes: new Set(), queue: [], style, mapKey: BIOME_KEY_BY_STYLE[style] || 'reef' };
    }
    return this._story;
  }

  _note(id) {
    if (!id || !JOURNAL_BY_ID[id]) return;
    this._storyState().notes.add(id);
  }

  _showStoryCard(card) {
    if (!this.hud || !this.hud.showIntro || !card) return;
    this.hud.showIntro({
      name: card.title, tag: '手记',
      line: (card.lines || []).join(' '), lines: card.lines || [card.line || ''],
      story: true, dur: 6.2, color: 'rgba(232,214,168,0.72)',
    });
  }

  _updateNarrative(dt) {
    const st = this._storyState();
    st.t += dt;
    const style = st.style;
    const mapNote = { lagoon: 'map_reef', strait: 'map_ice', abyss: 'map_grave', vortex: 'map_trench', isles: 'map_village' }[style];
    if (mapNote && st.t >= 6) this._note(mapNote);
    if (st.t >= 15) this._note('field_15');
    if (st.t >= 35) this._note('field_35');
    if (st.t >= 55) this._note('field_55');
    if (st.t >= 75) this._note('field_75');
    if (st.t >= 105) this._note('field_105');
    const kills = (this.director && this.director.totalKills) || 0;
    if (kills >= 15) this._note('field_kill_15');
    if (kills >= 45) this._note('field_kill_45');
    if (kills >= 90) this._note('field_kill_90');
    const log = (this.runEvents && this.runEvents._chainLog) || [];
    for (const it of log) {
      if (it && it.kind === 'lanternFleet' && (it.done || it.step === 3)) this._note('ev_lantern');
      if (it && it.kind === 'whaleFall' && (it.done || it.step === 3)) this._note('ev_whale');
    }
    if (log.length) this._note('map_chains');
    if (!st.shown || !this.hud) return;
    if (!st.shown.firstCard) {
      st.shown.firstCard = true;
      for (const card of storyCardsFor(style)) {
        if (!st.shown.has(card.id) && st.t >= card.at) {
          st.shown.add(card.id);
          st.queue.push({ t: 0.6, card });
        }
      }
    }
    for (let i = st.queue.length - 1; i >= 0; i--) {
      const q = st.queue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      if (this.hud.intro || this.hud.evo || this.hud.bossIntro) { q.t = 0.8; continue; }
      this._showStoryCard(q.card);
      st.queue.splice(i, 1);
    }
  }

  _shipRuleLine(p) {
    const s = (p && p.ship) || {};
    const sid = s.shipId || 'sail';
    const rs = s.ruleStats || {};
    const ss = (p && p.shipRuleState && p.shipRuleState.stats) || {};
    if (sid === 'sail') return `帆船 · 顺浪追射 ${rs.sailFollow | 0} 次`;
    if (sid === 'ram') return `撞角船 · 船首撞角 ${((rs.ramFront | 0) + (rs.ramFlank | 0))} 次`;
    if (sid === 'lantern') return `灯船 · 灯域庇护 ${((rs.wardRepel | 0) + (rs.wardDanger | 0))} 次`;
    if (sid === 'ship_icebreaker') return `破冰号 · 冲刺撞开 ${ss.dashHits | 0} 次 / 撞沉 ${ss.dashKills | 0}`;
    if (sid === 'ship_fisher') return `渔火号 · 余烬引燃 ${ss.emberHits | 0} 次 / 烧沉 ${ss.emberKills | 0}`;
    return '';
  }

  _updateMapEvents(dt) {
    this._updateNarrative(dt);
    const R = CONFIG.run;
    const t = this.director.time;
    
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

    
    if (this.liveVortex) {
      this.liveVortex.t += dt;
      this.liveVortex.grow = Math.min(1, this.liveVortex.t / 2);
    }

    if (this.storm) {
      this.storm.t += dt;
      const r = this.stormRadius();
      this.storm.r = r;
      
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

  
  _fireStormFront() {
    this.stormFrontFired = true;
    this.hud.onEvent({ type: 'banner', text: '风暴前锋 · 浪涌上升，海面变险', color: '#9fe8ff' });
    this.camera.addShake(5);
  }

  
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
    if (this._stormForceR) return this._stormForceR; 
    if (!this.storm) return Infinity;
    const dur = Math.max(1, CONFIG.run.duration - CONFIG.run.stormAt);
    const k = Math.max(0, Math.min(1, this.storm.t / dur));
    const roomy = 2400;
    return CONFIG.run.stormRadius + (roomy - CONFIG.run.stormRadius) * (1 - k) * (1 - k);
  }

  
  _evolvedMap(p) {
    const out = {};
    for (const [inst, wKey] of this._evoPathList()) out[wKey] = !!(p[inst] && p[inst].evolved);
    return out;
  }

  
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
      const desc = cardRule(id, cur + 1, W) || W[id].desc || '升级';
      return {
        kind: id, id, title: W[id].name || id, desc,
        level: `Lv${cur} → Lv${cur + 1}`,
      };
    }
    return null;
  }

  
  
  _fillerChoices() {
    const mk = (id, title, dir) => {
      const rule = cardRule(id, 1);
      return { kind: id, id, title, desc: rule, rule, verb: cardVerb(id), level: '消耗品', filler: true, dir };
    };
    return [
      mk('repair', '船体修理', '生存'),
      mk('repair2', '应急修补', '生存'),
      mk('repair3', '应急补给', '机动'),
    ];
  }

  
  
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
    // P22-Q04：首次奇遇面板移到第 5 次成长（约 1:30 前后），0:35–0:50 留给次牌/船改
    if (seq === 5) due = true;
    else if (seq === 7 && lrand() < 0.6) due = true;
    if (p._encounterDue) due = true;
    if (!due) return false;
    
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
        meta: this._levelupMeta(p),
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

  
  
  _pityEvoChoices(p) {
    const w = (p && p.weapons) || {};
    const evo = CONFIG.evolution || {};
    const E = (() => {
      try { return (typeof EVOLUTIONS !== 'undefined') ? EVOLUTIONS : []; } catch (e) { return []; }
    })();
    const paths = [];
    for (const [inst, wKey] of this._evoPathList()) {
      if ((w[wKey] | 0) <= 0) continue;
      if (p[inst] && p[inst].evolved) continue;
      const list = EVO_BY_WEAPON[wKey] || [];
      if (!list.length) continue;
      const base = list.find((x) => !x.branch) || list[0];
      const branch = list.find((x) => x.branch && x !== base) || null;
      const fork = [base, branch].filter(Boolean);
      const needW = wKey === 'broadside' ? (evo.broadsideLv || 3) : (evo.weaponLv || 2);
      const needP = wKey === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
      const ready = (w[wKey] | 0) >= needW && (w[base.passive] | 0) >= needP;
      paths.push({ wKey, base, branch, fork, ready, wCur: w[wKey] | 0, pCur: w[base.passive] | 0 });
    }
    // P22Q-INT：保底优先展示已满足配套的进化线，并优先保留完整分叉组，避免前面的分叉把后面的分支挤出 3 格。
    paths.sort((a, b) => (b.ready ? 1 : 0) - (a.ready ? 1 : 0) || b.wCur - a.wCur || b.pCur - a.pCur);
    const out = [];
    const mk = (wKey, base, branch, e) => {
      const isBranch = !!e.branch;
      return {
        kind: wKey, id: `pityEvolve:${wKey}${isBranch ? ':branch' : ''}`, evolve: true, pity: true,
        branch: isBranch, evoVariant: isBranch ? 'branch' : 'base',
        icon: e.icon || `evo_${wKey}`,
        title: `保底进化 · ${e.name}`,
        rule: e.desc || e.lore || '形态质变',
        desc: e.desc || e.lore || '形态质变',
        level: branch ? '1:20 保底 · 分叉二选一' : '1:20 保底 · 自选一次',
        verb: cardVerb(wKey),
        evoPair: branch ? [base.name, branch.name] : null,
        evoName: e.name,
      };
    };
    for (const path of paths) {
      if (out.length + path.fork.length > 3) continue;
      for (const e of path.fork) out.push(mk(path.wKey, path.base, path.branch, e));
    }
    for (const path of paths) {
      for (const e of path.fork) {
        if (out.length >= 3) return out;
        const id = `pityEvolve:${path.wKey}${e.branch ? ':branch' : ''}`;
        if (!out.some((x) => x.id === id)) out.push(mk(path.wKey, path.base, path.branch, e));
      }
    }
    return out.slice(0, 3);
  }

  
  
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
      const list = EVO_BY_WEAPON[e.weapon] || [];
      const base = list.find((x) => !x.branch) || list[0];
      const br = list.find((x) => x.branch && x !== base) || null;
      out.push({
        kind: e.weapon, id: e.cardId, evolve: true, branch: !!e.branch,
        evoVariant: e.branch ? 'branch' : 'base', icon: e.icon || `evo_${e.weapon}`,
        title: `${e.branch ? '分支进化' : '进化'} · ${e.name}`,
        rule: e.desc || e.lore || '形态质变',
        desc: e.desc || e.lore || '形态质变',
        level: '形态质变', evoName: e.name,
        evoPair: br ? [base.name, br.name] : null,
        synergy: e.synergy || '',
      });
    }
    return out;
  }

  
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

  
  _ensureVerbDiversity(choices, candidates, weights, p) {
    const verbOf = (c) => c.verb || (c.evolve ? '进化' : '强化');
    const distinct = (arr) => new Set(arr.map(verbOf)).size;
    if (!choices || choices.length < 2 || distinct(choices) >= 2) return choices;
    const usedIds = new Set(choices.map((c) => c.id));
    const alt = candidates.filter((c) => c && !usedIds.has(c.id) && this._choiceLegal(p, c) && verbOf(c) !== verbOf(choices[0]));
    if (!alt.length) return choices;
    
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

  // P22-Q05：三张候选至少两张给不同决策方向（攻/守/控/机动/功能/构筑），避免三张同一类加伤。
  _ensureDirectionDiversity(choices, candidates, weights, p) {
    if (!choices || choices.length < 2) return choices;
    const dirOf = (c) => c.dir || cardDirectionOf(c);
    const distinct = (arr) => new Set(arr.map(dirOf)).size;
    const wantDistinct = Math.min(choices.length, 3);
    if (distinct(choices) >= wantDistinct) return choices;
    const usedIds = new Set(choices.map((c) => c.id));
    const out = choices.slice();
    let guard = 0;
    while (distinct(out) < wantDistinct && guard++ < 6) {
      const have = new Set(out.map(dirOf));
      const alt = candidates
        .filter((c) => c && !usedIds.has(c.id) && this._choiceLegal(p, c) && !have.has(dirOf(c)))
        .sort((a, b) => (weights.get(b.id) || 1) - (weights.get(a.id) || 1));
      if (!alt.length) break;
      let ri = -1, rw = Infinity, riNew = -1, rwNew = Infinity;
      for (let i = 0; i < out.length; i++) {
        const c = out[i];
        if (!c || c.evolve || c.pity) continue;
        const wt = weights.get(c.id) || 1;
        if (c.isNewWeapon) {
          if (wt < rwNew - 1e-9) { rwNew = wt; riNew = i; }
          continue;
        }
        if (wt < rw - 1e-9) { rw = wt; ri = i; }
      }
      if (ri < 0) ri = riNew >= 0 ? riNew : out.length - 1;
      usedIds.delete(out[ri].id);
      out[ri] = alt[0];
      usedIds.add(alt[0].id);
    }
    return out;
  }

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

  
  _openChoices(player = this.players[0], opts = {}) {
    const p = player;
    
    const source = opts.source
      || (opts.reroll ? this._choiceSource
        : (((p._openingSupplyPicks || 0) > 0 && (p._naturalChoicePicks || 0) <= 0) ? 'opening_supply' : 'natural'));
    if (!opts.reroll) this._choiceSource = source;
    
    let growthSeq = null;
    if (!opts.reroll && (source === 'opening_supply' || source === 'natural')) {
      p._growthSeq = (p._growthSeq || 0) + 1;
      growthSeq = p._growthSeq;
      if (this._maybeOpenEncounter(p, growthSeq, source)) return;
    }
    const firstNatural = source === 'natural' && !opts.reroll
      && this._firstNaturalLv3At != null && this._firstNaturalChoiceAt == null;
    if (firstNatural) this._firstNaturalChoiceAt = this.director ? this.director.time : 0;
    
    if (!opts.reroll) {
      if (source === 'opening_supply') {
        p._currentOfferNo = null;
      } else {
        const q = p._upgradeQueue;
        p._currentOfferNo = (Array.isArray(q) && q.length) ? q.shift() : null;
      }
    }
    const offerNo = p._currentOfferNo;
    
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
    if (w.frostlance < W.frostlance.maxLevel) {
      const lv = w.frostlance;
      pool.push({
        kind: 'frostlance', id: 'frostlance',
        title: w.frostlance === 0 ? '获得 霜铳' : '霜铳',
        desc: w.frostlance === 0
          ? `${WEAPON_DESC.frostlance} ${WEAPON_COST.frostlance}`
          : `贯穿 ${W.frostlance.pierce[lv]} · 伤害 ${W.frostlance.damage[lv]} · 挂霜 ${W.frostlance.slowT[lv]}s`,
        level: w.frostlance === 0 ? '新武器 · 船头贯列' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    if (w.tidestele < W.tidestele.maxLevel) {
      const lv = w.tidestele;
      pool.push({
        kind: 'tidestele', id: 'tidestele',
        title: w.tidestele === 0 ? '获得 镇潮碑' : '镇潮碑',
        desc: w.tidestele === 0
          ? `${WEAPON_DESC.tidestele} ${WEAPON_COST.tidestele}`
          : `碑圈 ${W.tidestele.radius[lv]} · 碎碑 ${W.tidestele.sealDmg[lv]} · 镇 ${W.tidestele.sealStun[lv]}s`,
        level: w.tidestele === 0 ? '新武器 · 落碑镇潮' : `Lv${lv} → Lv${lv + 1}`,
      });
    }
    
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
      desc: cardRule('repair', 1, W),
      rule: cardRule('repair', 1, W),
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
    
    const repairCap = Math.max(1, (CONFIG.progression && CONFIG.progression.repairCap) || 3);
    const repairUsed = p._repairPicks || 0;
    const isRepairCard = (c) => !!(c && (c.filler || String(c.id || '').indexOf('repair') === 0));
    const decorate = (c) => {
      if (!c) return c;
      if (c.evolve) {
        const id = c.kind || c.id || '';
        c.verb = c.verb || cardVerb(id);
        if (!c.rule) c.rule = String(c.desc || '').split(/[；;，,]/)[0].trim() || '形态质变';
        c.tag = cardTagOf(c);
        c.dir = c.dir || cardDirectionOf(c);
        return c;
      }
      const id = c.kind || c.id;
      c.tag = cardTagOf(c);
      c.dir = c.dir || cardDirectionOf(c);
      if (isRepairCard(c)) {
        c.verb = cardVerb(c.id);
        c.rule = cardRule(c.id, 1, W);
        c.desc = c.rule;
        return c;
      }
      const cur = w[id] | 0;
      const nextLv = Math.min((W[id] && W[id].maxLevel) || 5, cur + 1);
      c.verb = cardVerb(id);
      c.rule = cardRule(id, nextLv, W);
      c.desc = c.rule;
      c.isNewWeapon = !!(Array.isArray(BF.newWeapons) && BF.newWeapons.includes(id) && cur === 0);
      return c;
    };
    pool = pool.filter((c) => !(String(c.id || '') === 'repair' && repairUsed >= repairCap));
    pool.forEach(decorate);
    
    const evo = CONFIG.evolution || {};
    const evoChoices = this._evoCardChoices(p);
    evoChoices.forEach(decorate);
    
    let pityCards = [];
    if (!opts.reroll && p._evoPityPending && this._evolvedCount(p) === 0) {
      p._evoPityPending = false;
      pityCards = this._pityEvoChoices(p);
      p._evoPityLast = {
        t: +(this.director ? this.director.time : 0).toFixed(2),
        kinds: pityCards.map((c) => c.kind),
        ids: pityCards.map((c) => c.id),
      };
      this.telemetry.event('run_evo_pity', {
        t: +(this.director ? this.director.time : 0).toFixed(2),
        kinds: pityCards.map((c) => c.kind),
      });
      if (pityCards.length) {
        this.hud.onEvent({ type: 'banner', text: '1:20 保底 · 自选一条已持有武器的形态质变', color: '#ffd98e' });
      }
    } else if (opts.reroll && source === 'pity' && p._evoPityLast && this._evolvedCount(p) === 0) {
      // P22-Q05：重抽不重置 1:20 保底 —— 重抽仍保留本次保底进化卡
      pityCards = this._pityEvoChoices(p);
    }
    const poolById = new Map(pool.map((c) => [c.id, c]));
    for (const c of evoChoices) {
      if (!poolById.has(c.id)) { pool.push(c); poolById.set(c.id, c); }
    }
    let candidates = pool.slice();
    
    
    const faceOf = (c) => card3Signature(c);
    if (!p._seenFaces) p._seenFaces = new Set();
    if (!p._lastOfferFaces) p._lastOfferFaces = new Set();
    if (!opts.reroll) {
      // 已持有的构筑升级不受“见一次就冷落”影响，保证玩家能主动把武器/被动升进进化线
      const ownedProgress = (c) => !c.evolve && !isRepairCard(c) && ((w[c.id || c.kind] | 0) > 0);
      const fresh = candidates.filter((c) => isRepairCard(c) || ownedProgress(c) || !p._seenFaces.has(faceOf(c)));
      if (fresh.length >= 4) candidates = fresh;
    }
    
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
    
    // 记录“差一步就能进化”的部件（只提高出现机会，不替玩家选）；见 P22-Q05 三流派可主动成型。
    const pathBoost = new Map();
    for (const path of paths) {
      if (path.evolved) continue;
      if (path.wCur <= 0) continue;
      if (path.wCur < path.needW) {
        pathBoost.set(path.wKey, Math.max(pathBoost.get(path.wKey) || 1, path.wCur === path.needW - 1 ? 5 : 3.2));
      }
      if (path.pCur < path.needP) {
        pathBoost.set(path.pKey, Math.max(pathBoost.get(path.pKey) || 1, 5));
      }
    }
    const weights = new Map();
    const pInst = (wKey) => p[wKey === 'broadside' ? 'cannon' : wKey];
    for (const c of candidates) {
      let weight = 1;
      if (c.evolve) {
        weight = this._evolvedCount(p) > 0 ? (evo.cardWeightAfter || 8) : (evo.cardWeight || 12);
      } else if (c.id === 'repair') {
        weight = hpRatio < 0.5 ? 1.5 : 0.75;
      } else {
        const id = c.id || c.kind;
        const owned = (w[id] | 0) > 0;
        if (owned) weight *= (passiveSet.has(id) ? 1.8 : 2.2);
        if (passiveSet.has(id)) {
          let partnerOwned = false;
          for (const [k, chain] of Object.entries(EVO_CHAINS)) {
            if (chain.withId !== id) continue;
            if ((w[k] | 0) > 0 && !(pInst(k) && pInst(k).evolved)) { partnerOwned = true; break; }
          }
          if (partnerOwned && !owned) weight *= 2.0;
        }
        if (pathBoost.has(id)) weight *= pathBoost.get(id);
        if (p._lastOfferFaces.has(faceOf(c)) && !owned) weight *= 0.08;
        if (!owned && Array.isArray(BF.newWeapons) && BF.newWeapons.includes(id)) {
          weight *= (BF.newWeaponWeight != null ? BF.newWeaponWeight : 1.8);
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
    
    if (pityCards.length) {
      const pc = pityCards.slice(0, 3);
      const merged = pc.slice();
      for (const c of choices) {
        if (merged.length >= 3) break;
        if (!merged.some((x) => x.id === c.id)) merged.push(c);
      }
      choices = merged;
    }
    
    // 进化条件满足时，把该武器的进化卡（双分支则两张一起）摆上候选台：出牌前就看得到分叉。
    const legalEvos = evoChoices.filter((c) => this._choiceLegal(p, c));
    if (legalEvos.length) {
      const firstKind = legalEvos[0].kind;
      const evoGroup = legalEvos.filter((c) => c.kind === firstKind).slice(0, 2);
      for (const evoCard of evoGroup) {
        if (choices.some((c) => c.id === evoCard.id)) continue;
        let ri = -1, rw = Infinity;
        for (let i = 0; i < choices.length; i++) {
          const c = choices[i];
          if (!c || c.evolve || c.pity || c.hullmod) continue;
          const wt = weights.get(c.id) || 1;
          if (wt < rw - 1e-9) { rw = wt; ri = i; }
        }
        if (ri >= 0) choices[ri] = evoCard;
        else if (choices.length < 3) choices.push(evoCard);
      }
    }
    choices = this._ensureVerbDiversity(choices, candidates, weights, p);
    choices = this._ensureDirectionDiversity(choices, candidates, weights, p);
    
    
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
    
    const used = new Set(choices.map((c) => c.id));
    const fillerPool = () => this._fillerChoices().map(decorate);
    let guardFill = 0;
    while (choices.length < 3 && guardFill++ < 12) {
      const fill = fillerPool().find((f) => !used.has(f.id));
      if (!fill) break;
      choices.push(fill);
      used.add(fill.id);
    }
    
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
    
    for (let i = finalChoices.length - 1; i > 0; i--) {
      const j = Math.floor(lrand() * (i + 1));
      const tmp = finalChoices[i]; finalChoices[i] = finalChoices[j]; finalChoices[j] = tmp;
    }
    const ritual = this._markChoices(p, finalChoices);
    const opening = source === 'opening_supply';
    const pityPanel = !opts.reroll && !!p._evoPityLast && source === 'pity';
    
    const tutorialPanel = !opts.reroll && growthSeq === 1;
    const levelGuide = !opts.reroll && !opening && !pityPanel && !tutorialPanel && firstNatural && this.onboarding
      ? this.onboarding.guide('levelup') : null;
    const hintText = opts.hint || (tutorialPanel ? (opening ? '开局补给 · 卡牌教学：三张牌动词不同，只拿 1 张' : '卡牌教学 · 三张牌方向不同，只拿 1 张') : (pityPanel ? '1:20 保底 · 自选一次形态质变' : (levelGuide ? levelGuide.text : null)));
    if (!opts.reroll) {
      
      if (this.input) { this._cancelCharges(); this.input.reset(); }
      for (const q of this.players || []) if (q) q._skillBufUntil = 0;
      this._lvSnapState = 'idle';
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
          meta: this._levelupMeta(p, pityCards.length),
        }
      );
      if (this._chainPanelGate) {
        this.levelup.gate = Math.max(this.levelup.gate || 0, 0.42);
      }
    } else {
      this.levelup.setChoices(finalChoices);
    }
    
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

  
  _levelupMeta(p, pityCardsN = 0) {
    const shipDef = CONFIG.ships && p && p.ship
      ? CONFIG.ships.find((s) => s.id === p.ship.shipId) : null;
    const t = this.director ? this.director.time : 0;
    const pityAt = CONFIG.evolution && CONFIG.evolution.pityAt;
    return {
      level: p ? p.level : null,
      time: t,
      totalTime: CONFIG.run && CONFIG.run.duration,
      shipName: shipDef ? shipDef.name : '',
      pity: (pityCardsN > 0 || (pityAt != null && t >= pityAt)) ? 1 : 0,
    };
  }

  // P24-CARDUI：页脚「跳过」——放弃本次选牌，消耗 1 次待选并回到战斗/下一面
  _skipChoice() {
    const lv = this.levelup;
    if (!lv || !lv.active) return false;
    if (lv.kind === 'encounter' || lv.kind === 'pity') return false;
    if (lv.picksLeft < lv.picksRequired) return false;
    const p = this.players[lv.playerId ?? 0] || this.players[0];
    if (p && lv.kind !== 'pity') p.pendingLevels = Math.max(0, p.pendingLevels - 1);
    if (p) {
      const pickedSource = this._choiceSource;
      if (pickedSource === 'opening_supply') {
        p._openingSupplyPicks = Math.max(0, (p._openingSupplyPicks || 0) - 1);
      } else {
        p._naturalChoicePicks = Math.max(0, (p._naturalChoicePicks || 0) - 1);
      }
    }
    if (this.players && this.players[0]) this._pendingLevels = this.players[0].pendingLevels;
    this.telemetry.event('run_levelup_skip', {
      t: +(this.director ? this.director.time : 0).toFixed(2),
      player: lv.playerId, kind: lv.kind || 'level',
    });
    lv._hardClose();
    const next = p && p.pendingLevels > 0 && !p.wreck
      ? p
      : (this.players || []).find((q) => q && q.pendingLevels > 0 && !q.wreck);
    if (next) {
      this._chainPanelGate = true;
      this._openChoices(next);
      this._chainPanelGate = false;
    }
    if (!(this.levelup && this.levelup.active)) this._flushEvoFx();
    return true;
  }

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
      this.hud.onEvent({ type: 'banner', text: '重抽暂不可用 · 继续航行', color: '#ff9a82' });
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
      
      this._legalizePanel(p);
      return false;
    }
    const W = CONFIG.weapons;
    if (ch.encounter) {
      this._applyEncounter(p, ch);
    } else if (String(ch.id || '').indexOf('pityEvolve:') === 0) {
      const parts = String(ch.id).slice('pityEvolve:'.length).split(':');
      const wKey = parts[0];
      const variant = parts[1] === 'branch' || ch.evoVariant === 'branch' ? 'branch' : 'base';
      this._evolve(p, wKey, variant);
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
    } else if (ch.id === 'frostlance') {
      p.weapons.frostlance++;
      p.frostlance.setLevel(p.weapons.frostlance);
    } else if (ch.id === 'tidestele') {
      p.weapons.tidestele++;
      p.tidestele.setLevel(p.weapons.tidestele);
    } else if (ch.id === 'sail') {
      p.weapons.sail++;
      p.ship.sailBonus = W.sail.speedBonus[p.weapons.sail - 1];
    } else if (ch.id === 'compass' || ch.id === 'ram' || ch.id === 'net'
      || ch.id === 'school' || ch.id === 'tide' || ch.id === 'keel' || ch.id === 'loader'
      || ch.id === 'ember' || ch.id === 'undertow' || ch.id === 'barnacle') {
      p.weapons[ch.id]++;
      this._syncWeaponMods(p);
    } else if (ch.filler || String(ch.id).indexOf('repair') === 0) {
      const k = CARD_HEAL[ch.id] || CARD_HEAL.repair;
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * k);
      if (ch.id === 'repair') {
        p.ship.poison = 0; p.ship.poisonDps = 0; p.ship.shock = 0;
      } else if (ch.id === 'repair2') {
        p.ship.invincible = Math.max(p.ship.invincible || 0, 1.5);
      } else if (ch.id === 'repair3' && p.actions) {
        p.actions.dashCd = 0;
        if (p.actions.chargeCd != null) p.actions.chargeCd = 0;
      }
      p._repairPicks = (p._repairPicks || 0) + 1;
    }
    this._syncWeaponMods(p);
    
    if (!ch.evolve && p.ship && this.vfx && this.vfx.levelUp) {
      if (WEAPON_SRC[ch.id]) this.vfx.levelUp(p.ship.x, p.ship.y, ch.id);
      else if (ch.id !== 'repair') this.vfx.levelUp(p.ship.x, p.ship.y, null, '#b8e8dc');
      if (this.camera) {
        this.camera.punch(0.004);
        this.camera.addShake(1.2);
      }
    }
    lv.markPicked(idx);
    
    
    if (p && lv.choices) {
      if (!p._seenFaces) p._seenFaces = new Set();
      for (const c of lv.choices) {
        if (!c) continue;
        
        if (c.evolve) continue;
        if (c.filler || String(c.id || '').indexOf('repair') === 0) continue;
        p._seenFaces.add(card3Signature(c));
      }
    }
    
    this.sound.play('cardStamp');
    
    if (!ch.evolve) this.sound.play(ch.hullmod ? 'hullmod' : 'item');
    const pickedSource = this._choiceSource;
    if (this.levelup.kind === 'pity') {
      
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
      
      this._legalizePanel(p);
      return true;
    }
    lv.close();
    
    const next = p.pendingLevels > 0 && !p.wreck
      ? p
      : this.players.find((q) => q.pendingLevels > 0 && !q.wreck);
    if (next) {
      
      
      this._chainPanelGate = true;
      this._openChoices(next);
      this._chainPanelGate = false;
    }
    
    if (!(this.levelup && this.levelup.active)) this._flushEvoFx();
    return true;
  }

  
  _evolvedCount(p) {
    return EVO_STATES.reduce((n, k) => n + (p[k] && p[k].evolved ? 1 : 0), 0);
  }

  
  _evolveNames(p) {
    return EVO_STATES.filter((k) => p[k] && p[k].evolved).map((k) => {
      const wKey = k === 'cannon' ? 'broadside' : k;
      const list = EVO_BY_WEAPON[wKey] || [];
      const wantBranch = p[k].variant === 'branch';
      const e = list.find((x) => !!x.branch === wantBranch) || list[0];
      return e ? e.name : k;
    });
  }

  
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

  
  _winNextTip() {
    const p = this.players && this.players[0];
    const evoN = p && this._evolvedCount ? this._evolvedCount(p) : 0;
    if (!evoN) return '下局：围绕一件主武器升满并凑齐被动，1:20 前完成进化';
    if (!this.bossKilled) return '下局：2:20 巨兽上涌后绕到力竭窗口再集火，斩杀可多带遗物';
    if (evoN < 2) return '下局：给主武器再留一张配套被动，第二进化能把火力抬一档';
    return '下局：换个流派或换艘船，再冲更高分';
  }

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
    
    if (inst.evolved) return;
    
    if (this._firstEvoAt == null) this._firstEvoAt = this.director ? this.director.time : 0;
    
    const list = EVO_BY_WEAPON[kind] || [];
    const wantBranch = variant === 'branch';
    const entry = list.find((e) => !!e.branch === wantBranch) || list[0] || null;
    const isBranch = !!(entry && entry.branch);
    const evoName = entry ? entry.name : '形态质变';
    this.telemetry.event('run_evolve', { kind, variant: isBranch ? 'branch' : 'base', level: player.level });
    
    inst.evolved = true;
    inst.variant = isBranch ? 'branch' : 'base';
    if (typeof inst.evolve === 'function') inst.evolve(inst.variant);
    
    
    (this._pendingEvoFx || (this._pendingEvoFx = [])).push({
      player, kind, variant: isBranch ? 'branch' : 'base', evoName,
    });
    this._evoQueuedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!(this.levelup && this.levelup.active)) this._flushEvoFx();
  }

  
  _evoMotionReduced() {
    const s = this.settings;
    if (!s) return false;
    if (typeof s.reduceMotion === 'boolean') return s.reduceMotion;
    return !!(s.reduceFx || s.reduceShake);
  }

  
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
    this._cinePause = Math.max(this._cinePause || 0, reduced ? 0.1 : 0.14);
    const evoColor = (EVOLUTIONS.find((x) => x.name === primary.evoName) || {}).color || '#e8f6f4';
    this._cine = { t: 0, dur: Math.min(0.95, Math.max(0.55, efx.dur || 0.9)), punch: efx.punch || 0.05, zoom: reduced ? 0.02 : 0.08, tint: evoColor };
    if (reduced) {
      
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
        
        if (this.vfx.shock) this.vfx.shock(sx, sy, 220, null, 0.8);
        if (this.vfx.evolveBurst) {
          this.vfx.evolveBurst(sx, sy, it.variant === 'branch' ? '#ffe0b0' : '#e8f6f4');
        }
        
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

  
  _syncWeaponMods(p) {
    const W = CONFIG.weapons;
    const w = p.weapons;
    if (p.dolphin) p.dolphin.dmgMul = 1 + W.school.per * (w.school || 0);
    if (p.tentacle) p.tentacle.dmgMul = 1 + W.school.per * (w.school || 0);
    if (p.whirlpool) p.whirlpool.radiusMul = 1 + W.tide.per * (w.tide || 0);
    if (p.frost) p.frost.dmgMul = 1 + W.tide.per * (w.tide || 0);
    if (p.charge) p.charge.dmgMul = 1 + W.keel.per * (w.keel || 0);
    if (p.cannon) {
      
      p.cannon.intervalMul = 1;
      p.cannon.loaderRefill = w.loader > 0 ? (W.loader.refill[w.loader - 1] || 0) : 0;
    }
    
    if (p.ship) {
      p.ship.statusMods = {
        chainMul: 1 + 0.15 * (w.compass || 0),   
        chainExtra: (w.compass || 0) >= 3 ? 1 : 0,
        wetMul: 1 + 0.17 * (w.tide || 0),        
        burnMul: 1 + 0.12 * (w.net || 0),        
        oilMul: 1 + 0.12 * (w.net || 0),         
        netSlowT: (w.net || 0) > 0 ? (W.net.slowT[Math.min(W.net.slowT.length - 1, (w.net | 0) - 1)] || 0) : 0,
        shatterMul: 1 + 0.20 * (w.keel || 0),    
        ramWet: (w.ram || 0) > 0,                
      };
    }
    
    if (p.dolphin) p.dolphin.wetOnHit = (w.school || 0) > 0;
    if (p.tentacle) p.tentacle.wetOnHit = (w.school || 0) > 0;
  }

  
  itemSlots(w) {
    if (this.players.length > 1) {
      return [
        { x: 16, y: 92, w: 72, h: 28, playerId: 0 },
        { x: w - 88, y: 92, w: 72, h: 28, playerId: 1 },
      ];
    }
    
    const portrait = w < 520;
    return [{ x: 16, y: portrait ? 136 : 140, w: 76, h: portrait ? 38 : 32, playerId: 0, detail: portrait }];
  }

  _tapItem(x, y, w = this.viewW) {
    for (const s of this.itemSlots(w)) {
      
      const padY = Math.max(0, (44 - s.h) / 2);
      if (x >= s.x && x <= s.x + s.w && y >= s.y - padY && y <= s.y + s.h + padY) {
        const p = this.players[s.playerId];
        
        
        const idx = p && p.items.length > 1 && x >= s.x + s.w / 2 ? 1 : 0;
        this._useItem(p, idx);
        return true;
      }
    }
    return false;
  }

  _useItem(p, idx = 0) {
    if (!p) return;
    
    if (p.wreck || p.ship.hp <= 0) { p._itemDeny = 0.25; return; }
    if (!p.items.length) return;
    
    if (p.itemCd > 0) { p._itemDeny = 0.25; return; }
    if (idx < 0 || idx >= p.items.length) idx = 0;
    const kind = p.items.splice(idx, 1)[0];
    p.itemCd = 0.4;
    const ic = CONFIG.items;
    
    const last = p._lastItem;
    p._lastItem = { kind, t: ic.comboWindow };
    const comboWith = last && last.t > 0 ? last.kind : null;
    if (kind === 'repair') {
      
      const raftK = p.buffs.raft > 0 ? Math.min(1, p.buffs.raft / ic.raft.time) : 0;
      const firstAid = raftK >= ic.combo.firstAid.minRaft;
      const healK = ic.repair + (firstAid ? ic.raft.heal * raftK : 0);
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * healK);
      if (firstAid) p.buffs.raft = 0;
      
      p.ship.poison = 0;
      p.ship.poisonDps = 0;
      p.ship.shock = 0;
      p.ship.invincible = Math.max(p.ship.invincible || 0, ic.repairGuard || 0.8);
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: firstAid ? `组合 · 急救 ${Math.round(healK * 100)}%` : `修理 +${Math.round(ic.repair * 100)}% · 解毒/解电 · 护盾 ${ic.repairGuard || 0.8}s`,
        playerId: p.id,
      });
    } else if (kind === 'sail') {
      p.buffs.sail = ic.sailTime;
      p._sailWakeT = 0;
      const wv = this._comboVortexNear(p.ship);
      if (wv) wv.combo = 'wind';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: wv ? `组合 · 疾风漩涡 · 极速 +${Math.round(ic.sailSpeed * 100)}%` : `极速 +${Math.round(ic.sailSpeed * 100)}% · 尾流减速`, playerId: p.id,
      });
    } else if (kind === 'powder') {
      p.buffs.powder = ic.powderTime;
      p._powderPulseT = 0;
      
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
        text: tz ? '组合 · 火海' : combo ? '组合 · 烈焰漩涡' : `炮伤 +${Math.round(ic.powderDamage * 100)}% · 回火脉冲`, playerId: p.id,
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
          f.slowT = Math.max(f.slowT || 0, ic.hornSlow || 1.2);
          n++;
        }
      }
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, ic.hornRadius * 0.55, '#d8a8ff', 0.45);
      const tv = this._comboVortexNear(p.ship);
      if (tv) tv.combo = 'tide';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: tv ? `组合 · 惊涛漩涡 · 惊散${n}条鱼` : `号角 惊散${n}条鱼 · 减速 ${ic.hornSlow || 1.2}s`, playerId: p.id,
      });
    } else if (kind === 'recon') {
      
      p.buffs.recon = ic.reconTime;
      p.buffs.sonar = ic.sonar.time;
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        if (dx * dx + dy * dy > (ic.reconPushR || 160) ** 2) continue;
        f.scared = Math.max(f.scared || 0, 0.6);
        const d = Math.hypot(dx, dy) || 1;
        if (!f.knockImmune) { f.x += (dx / d) * (ic.reconPush || 30); f.y += (dy / d) * (ic.reconPush || 30); }
        n++;
      }
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `海鸟侦察 · 高亮 6s/透视 10s · 惊起${n}条鱼`, playerId: p.id });
    } else if (kind === 'light') {
      
      p.buffs.light = ic.lightTime;
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        if (dx * dx + dy * dy > (ic.lightRadius || 400) ** 2) continue;
        f.slowT = Math.max(f.slowT || 0, ic.lightSlow || 0.8);
        f.scared = Math.max(f.scared || 0, ic.lightScare || 0.6);
        n++;
      }
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `雾中灯塔 · 风暴免伤 · 定身${n}条鱼`, playerId: p.id });
    } else if (kind === 'cloak') {
      
      p.buffs.cloak = ic.cloakTime;
      p.ship.cloaked = true;
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        if (dx * dx + dy * dy > (ic.cloakScareR || 150) ** 2) continue;
        f.scared = Math.max(f.scared || 0, ic.cloakScare || 1.2);
        n++;
      }
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `海藻斗篷 · 隐身 · 藻屑惊鱼${n}条`, playerId: p.id });
    } else if (kind === 'raft') {
      
      p.buffs.raft = ic.raft.time;
      p._raftPulseT = 0;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '救生筏 · 持续回复 · 保底不沉', playerId: p.id });
    } else if (kind === 'stasis') {
      
      const R = ic.stasis.radius;
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        if (dx * dx + dy * dy > R * R) continue;
        f.frozenT = Math.max(f.frozenT || 0, ic.stasis.time);
        f.slowT = Math.max(f.slowT || 0, ic.stasis.time + ic.stasis.slow);
        n++;
        const burst = ic.stasis.burst || 0;
        if (burst > 0) {
          f.hp -= burst;
          f.hitFlash = 1;
          if (f.hp <= 0) {
            f.dead = true;
            this.events.push({
              type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: p.id,
              xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: burst, src: 'stasis',
            });
          } else {
            this.events.push({ type: 'hit', x: f.x, y: f.y, damage: burst, src: 'stasis', playerId: p.id });
          }
        }
      }
      this.vfx.shock(p.ship.x, p.ship.y, R, null, 0.5);
      
      const iv = this._comboVortexNear(p.ship);
      if (iv) iv.combo = 'ice';
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: iv ? `组合 · 冰封漩涡 · 冻结${n}条鱼` : `静滞网 · 冻结${n}条鱼 · 碎冰 ${ic.stasis.burst || 0}`,
        playerId: p.id,
      });
    } else if (kind === 'ghost') {
      
      p.ghost = true;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '幽灵帆 · 沉船时自动触发', playerId: p.id });
    } else if (kind === 'tar') {
      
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
      
      const Mo = ic.moor;
      p.buffs.moor = Mo.time;
      p._moorActive = true;
      p.ship.vx = 0;
      p.ship.vy = 0;
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `定海锚 · 收网 ${Mo.time}s`, playerId: p.id });
    } else if (kind === 'bloodpact') {
      // P24-21 风险收益遗物：燃烧现血换十秒重击，血线越低越要谨慎
      const Bp = ic.bloodpact;
      const cost = Math.min(Math.max(0, p.ship.hp - 1), Math.max(1, Math.round(p.ship.hp * Bp.costPct)));
      p.ship.hp = Math.max(1, p.ship.hp - cost);
      p.buffs.bloodpact = Bp.time;
      p.ship.invincible = Math.max(p.ship.invincible || 0, Bp.guard || 0.6);
      this._applyBloodpact(p, true);
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, 150, '#ff7a6a', 0.5);
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: `赤潮血契 · -${Math.round(cost)} 船体 · ${Bp.time}s 伤害 +${Math.round(Bp.dmgBonus * 100)}%`, playerId: p.id,
      });
    } else if (kind === 'shipwright') {
      // P24-21 船构筑遗物：回血 + 立刻结算一次本船船规资源
      const Sw = ic.shipwright;
      p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * Sw.heal);
      p.ship.invincible = Math.max(p.ship.invincible || 0, Sw.guard || 1.2);
      if (p.actions) p.actions.dashCd = 0;
      const st = p.shipRuleState || {};
      st.emberT = 0;
      if (st.prevX != null) { st.prevX = p.ship.x; st.prevY = p.ship.y; }
      const shipId = p.ship.shipId || 'sail';
      let extra = '';
      const fishes = (this.fishSchool && this.fishSchool.fishes) || [];
      if (shipId === 'ship_fisher') {
        const cfg = p.ship.ruleCfg || {};
        for (let i = 0; i < (Sw.freeEmbers || 4); i++) {
          const a = p.ship.angle + Math.PI + (i - 1.5) * 0.42;
          st.embers.push({
            x: p.ship.x + Math.cos(a) * (26 + i * 10), y: p.ship.y + Math.sin(a) * (26 + i * 10),
            r: cfg.radius || 32, life: cfg.life || 1.8, max: cfg.life || 1.8, tick: 0, seed: Math.random() * 6.28,
          });
        }
        if (st.stats) st.stats.emberDrops += (Sw.freeEmbers || 4);
        extra = ' · 渔火重燃';
      } else if (shipId === 'ship_icebreaker') {
        if (!Array.isArray(st.patches)) st.patches = [];
        st.patches.push({ x: p.ship.x, y: p.ship.y, r: Math.max(52, (p.ship.ruleCfg?.hitRadius || 42) + 14), life: 1.6, max: 1.6, tick: 0 });
        extra = ' · 碎冰铺路';
      } else if (shipId === 'lantern') {
        let n = 0;
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = f.x - p.ship.x, dy = f.y - p.ship.y, dd = Math.hypot(dx, dy) || 1;
          if (dd > (p.ship.ruleCfg?.radius || 130) * 1.4) continue;
          if (!f.knockImmune) { f.x += (dx / dd) * 34; f.y += (dy / dd) * 34; }
          f.scared = Math.max(f.scared || 0, 0.5); n++;
        }
        if (p.ship.ruleStats) p.ship.ruleStats.wardRepel = (p.ship.ruleStats.wardRepel || 0) + n;
        extra = ` · 灯域震开${n}条`;
      } else if (shipId === 'ram') {
        const cfg = p.ship.ruleCfg || {};
        const R = (cfg.frontRadius || 64) * 1.6;
        const dmg = (cfg.frontDmg || 10) * 2.2;
        let n = 0;
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = f.x - p.ship.x, dy = f.y - p.ship.y, dd = Math.hypot(dx, dy) || 1;
          const ang = Math.atan2(dy, dx) - (p.ship.angle || 0);
          if (dd > R || Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) > 1.0) continue;
          f.hp -= dmg; f.hitFlash = 1; n++;
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
            this.events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: dmg, src: 'ram' });
          } else {
            this.events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'ram' });
          }
        }
        if (p.ship.ruleStats) p.ship.ruleStats.ramFront = (p.ship.ruleStats.ramFront || 0) + 1;
        extra = ` · 撞角重响${n}条`;
      } else {
        if (p.ship.ruleStats) p.ship.ruleStats.sailFollow = (p.ship.ruleStats.sailFollow || 0) + 1;
        extra = ' · 顺风再起';
      }
      p._dashCdResetPulse = 0.5;
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, 160, '#ffd98e', 0.5);
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `船匠铃 · 修船 +${Math.round(Sw.heal * 100)}% · 清冲刺${extra}`, playerId: p.id });
    } else if (kind === 'painter') {
      // P24-21 经济取舍遗物：背包留空位换遗物币和重抽，越空越赚
      const Pa = ic.painter;
      const empty = Math.max(0, (ic.maxCarry || 2) - p.items.length);
      const gain = (Pa.base || 8) + empty * (Pa.perEmpty || 7);
      p.relics = (p.relics || 0) + gain;
      this._bonusRelics = (this._bonusRelics || 0) + gain;
      this._freeReroll = Math.max(0, (this._freeReroll || 0) + (Pa.reroll || 1));
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `拾荒秤 · 空位${empty} 折 +${gain} 遗物 · 免费重抽 +${Pa.reroll || 1}`, playerId: p.id });
    } else if (kind === 'moonmirror') {
      // P24-21 双人生存遗物：自身与队友共享回复/护盾，单人也有稳定自保
      const Mm = ic.moonmirror;
      const mates = this.players.filter((q) => q && q.ship && q !== p);
      for (const q of this.players) {
        if (!q || !q.ship) continue;
        if (q.wreck || q.ship.hp <= 0) continue;
        const pctH = q === p ? Mm.heal : Mm.allyHeal;
        q.ship.hp = Math.min(q.ship.maxHp, q.ship.hp + q.ship.maxHp * pctH);
        q.ship.invincible = Math.max(q.ship.invincible || 0, Mm.guard || 2.2);
        if (q !== p && q.actions) q.actions.dashCd = 0;
        if (q.ship.poison > 0) { q.ship.poison = 0; q.ship.poisonDps = 0; }
      }
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, Mm.radius || 240, '#bfe8ff', 0.55);
      this.events.push({
        type: 'item', x: p.ship.x, y: p.ship.y,
        text: mates.length ? `月镜灯 · 自身+${Math.round(Mm.heal * 100)}% · 队友+${Math.round(Mm.allyHeal * 100)}% 护盾 ${Mm.guard}s` : `月镜灯 · 回复 ${Math.round(Mm.heal * 100)}% · 护盾 ${Mm.guard}s`,
        playerId: p.id,
      });
    }
  }

  _applyBloodpact(p, on) {
    if (!p) return;
    const comps = ['cannon', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil', 'cleaver', 'tether', 'ricochet', 'frostlance', 'tidestele'];
    const mult = on ? (1 + (CONFIG.items.bloodpact?.dmgBonus || 0.55)) : 1;
    for (const k of comps) {
      const c = p[k];
      if (!c) continue;
      if (c._baseDmgMul === undefined) c._baseDmgMul = (c.dmgMul === undefined ? 1 : c.dmgMul);
      if (k === 'cannon') {
        if (on) { if (c._prevDamageBuff === undefined) c._prevDamageBuff = c.damageBuff || 0; c.damageBuff = (c._prevDamageBuff || 0) + (CONFIG.items.bloodpact?.dmgBonus || 0.55); }
        else if (c._prevDamageBuff !== undefined) { c.damageBuff = c._prevDamageBuff; c._prevDamageBuff = undefined; }
      } else {
        c.dmgMul = c._baseDmgMul * mult;
      }
    }
    p.bloodpactActive = on ? 1 : 0;
  }

  
  _comboTarNear(ship) {
    for (let i = (this.itemZones || []).length - 1; i >= 0; i--) {
      const z = this.itemZones[i];
      if (z.type !== 'tar') continue;
      const rr = z.r + 120;
      if ((z.x - ship.x) ** 2 + (z.y - ship.y) ** 2 <= rr * rr) return z;
    }
    return null;
  }

  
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

  
  _updateJumpLandings(dt) {
    const j = CONFIG.sea.jump;
    for (const p of this.players) {
      const land = p.ship.landed;
      if (!land) continue;
      p.ship.landed = null;
      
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
    
    if (this.hud && this.hud.intro) return;
    const R = CONFIG.run && CONFIG.run.rhythm;
    
    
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

  
  _tryDash(p) {
    if (!p || !p.actions || p.wreck || p.ship.hp <= 0) return false;
    const ch = this.input ? this.input.channel(p.id) : null;
    const a = ch && ch.active && ch.mag > 0.08 ? Math.atan2(ch.dy, ch.dx) : p.ship.angle;
    const ok = p.actions.tryDash(this, p, a);
    if (ok) {
      // P22-Q05 风帆重做：航速之外再减冲刺冷却（与 cardRule 的 -0.06s/级一致）
      const sailLv = (p.weapons && p.weapons.sail) | 0;
      if (sailLv > 0 && p.actions.dashCd > 0) {
        p.actions.dashCd = Math.max(0.5, p.actions.dashCd - SAIL_DASH_CD * sailLv);
      }
      this._noteGuide('dash');
    }
    return ok;
  }

  
  _noteGuide(key) {
    if (!this.onboarding || !this.hud || !this.hud.onEvent) return;
    const tip = this.onboarding.guide(key);
    if (tip) this.hud.onEvent({ type: 'banner', text: tip.text, color: tip.color, long: !!tip.long, tip: true, tipKey: key });
  }

  
  _guideText(key) {
    if (!this.onboarding) return '';
    const tip = this.onboarding.guide(key);
    return tip ? tip.text : '';
  }

  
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

  
  _cancelCharges() {
    for (const p of this.players || []) {
      if (p && p.actions) p.actions.cancelCharge();
    }
  }

  
  
  _castSkill(p) {
    if (!p || !p.skill) return false;
    if (p.wreck || p.ship.hp <= 0) {
      
      if (this.hud) this.hud.denySkill(p.id);
      return false;
    }
    if (this.levelup.active) return false;
    if (p.skill.cd > 0) {
      
      if (p.skill.cd <= INPUT_BUFFER_MS / 1000) {
        p._skillBufUntil = _nowMs() + INPUT_BUFFER_MS;
        p._skillBuffered = (p._skillBuffered || 0) + 1;
      }
      if (this.hud) this.hud.denySkill(p.id);
      return false;
    }
    return this._castSkillNow(p);
  }

  _castSkillNow(p) {
    if (!p || !p.skill) return false;
    if (p.wreck || p.ship.hp <= 0) return false;
    if (p.skill.cd > 0) return false;
    p._skillBufUntil = 0;
    this._skillCasts = (this._skillCasts || 0) + 1;
    const u = ULTIMATE;
    p.skill.cd = p.skill.maxCd;
    p.skill.castT = 0.55;
    p.ship.invincible = Math.max(p.ship.invincible || 0, u.invincible);
    this.events.push({ type: 'ultimate', x: p.ship.x, y: p.ship.y, playerId: p.id });
    this.camera.addShake(u.shake);
    this.camera.punch(0.045);
    this.slowmo = Math.max(this.slowmo, u.slowmo);
    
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

  
  _renderFog(ctx, cam) {
    const f = CONFIG.fog, map = this.mapGen.map, t = this.sea.time;
    const L = -cam.x, R = map.width - cam.x, T = -cam.y, B = map.height - cam.y;
    const w = this.viewW, h = this.viewH;
    ctx.save();
    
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

  
  _dropEliteLoot(x, y) {
    const kind = ITEM_POOL[Math.floor(lrand() * ITEM_POOL.length)];
    this.itemNodes.push({ x, y, kind, taken: false });
    this.hud.onEvent({ type: 'banner', text: `精英鱼掉落 · ${ITEM_NAME[kind] || '补给'}`, color: C.brassHi });
  }

  
  _eliteEntry(x, y, affix) {
    this._eliteFx.push({ kind: 'entry', x, y, t: 0, life: 1.0, seed: Math.random() * 10 });
    const p = this.players[0];
    if (p && Math.hypot(x - p.ship.x, y - p.ship.y) < 520) this.camera.addShake(3);
    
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
        
        for (let i = 0; i < 2; i++) {
          const q = (p + i * 0.22) % 1;
          ctx.globalAlpha = (1 - q) * 0.5;
          ctx.strokeStyle = i ? ART.verdigLight : ART.paper;
          ctx.lineWidth = 2.4 * (1 - q) + 0.7;
          ctx.beginPath();
          ctx.ellipse(x, y, 10 + q * 62, (10 + q * 62) * 0.46, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        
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
      
      if (p._lastItem) {
        p._lastItem.t -= dt;
        if (p._lastItem.t <= 0) p._lastItem = null;
      }
      for (const id of ['sail', 'powder', 'recon', 'light', 'cloak', 'raft', 'sonar', 'bloodpact']) {
        const was = p.buffs[id] > 0;
        if (was) p.buffs[id] = Math.max(0, p.buffs[id] - dt);
        if (id === 'bloodpact' && was && p.buffs[id] <= 0) this._applyBloodpact(p, false);
      }
      
      if (p.buffs.sail > 0 && !p.wreck) {
        p._sailWakeT = (p._sailWakeT || 0) - dt;
        if (p._sailWakeT <= 0) {
          p._sailWakeT = ic.sailWakeEvery || 0.3;
          this.itemZones.push({
            type: 'sailWake', x: p.ship.x, y: p.ship.y, r: ic.sailWakeR || 70,
            t: ic.sailWakeLife || 1.2, max: ic.sailWakeLife || 1.2,
            ownerId: p.id, slow: ic.sailWakeSlow || 0.5,
          });
          if (this.itemZones.length > 40) this.itemZones.splice(0, this.itemZones.length - 40);
        }
      }
      if (p.buffs.powder > 0 && !p.wreck) {
        p._powderPulseT = (p._powderPulseT || 0) - dt;
        if (p._powderPulseT <= 0) {
          p._powderPulseT = ic.powderPulseEvery || 1.5;
          const R = ic.powderPulseR || 130;
          const kn = ic.powderPulseKnock || 26;
          let n = 0;
          for (const f of this.fishSchool.fishes) {
            if (f.dead) continue;
            const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
            const dd = Math.hypot(dx, dy);
            if (dd > R + (f.radius || 0) || dd < 1) continue;
            if (!f.knockImmune) { f.x += (dx / dd) * kn; f.y += (dy / dd) * kn; }
            f.scared = Math.max(f.scared || 0, 0.35);
            n++;
          }
          if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, R * 0.75, '#ffb56a', 0.28);
          if (n > 0) this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `超载回火 · 震开${n}条鱼`, playerId: p.id });
        }
      }
      if (p.buffs.raft > 0 && !p.wreck) {
        p._raftPulseT = (p._raftPulseT || 0) - dt;
        if (p._raftPulseT <= 0) {
          p._raftPulseT = (ic.raft && ic.raft.pulseEvery) || 0.9;
          const R = (ic.raft && ic.raft.pulseR) || 140;
          const kn = (ic.raft && ic.raft.pulseKnock) || 40;
          let n = 0;
          for (const f of this.fishSchool.fishes) {
            if (f.dead) continue;
            const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
            const dd = Math.hypot(dx, dy);
            if (dd > R + (f.radius || 0) || dd < 1) continue;
            if (!f.knockImmune) { f.x += (dx / dd) * kn; f.y += (dy / dd) * kn; }
            f.slowT = Math.max(f.slowT || 0, 0.4);
            n++;
          }
          if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, R * 0.8, '#9fe8cf', 0.3);
          if (n > 0) this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: `救生筏 · 震开${n}条鱼`, playerId: p.id });
        }
      }
      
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
      
      if (p.buffs.raft > 0 && !p.wreck) {
        p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * ic.raft.heal * dt / ic.raft.time);
      }
      
      p.ship.cloaked = p.buffs.cloak > 0;
      p.cannon.damageBuff = p.buffs.powder > 0 ? ic.powderDamage : 0;
      if (p.wreck) continue;
      
      if (p._fullHintCd > 0) p._fullHintCd -= dt;
      for (const n of this.itemNodes) {
        if (n.taken) continue;
        const dx = p.ship.x - n.x, dy = p.ship.y - n.y;
        if (dx * dx + dy * dy > (ic.pickupRadius * (p.ship.p25PickMul || 1)) ** 2) continue;
        if (p.items.length >= ic.maxCarry) {
          if (!(p._fullHintCd > 0)) {
            p._fullHintCd = 2.5;
            this._bagFullPulse = { playerId: p.id, t: 0.8, max: 0.8 };
            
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

  
  _updateItemFields(dt) {
    const ic = CONFIG.items;
    const fs = this.fishSchool;
    const fishes = fs ? fs.fishes : [];
    const events = this.events;
    
    for (let i = this.itemZones.length - 1; i >= 0; i--) {
      const z = this.itemZones[i];
      z.t -= dt;
      if (z.t <= 0) { this.itemZones.splice(i, 1); continue; }
      if (z.type === 'sailWake') {
        const slow = z.slow || 0.5;
        for (const f of fishes) {
          if (f.dead) continue;
          const rr = z.r + (f.radius || 0);
          if ((f.x - z.x) ** 2 + (f.y - z.y) ** 2 > rr * rr) continue;
          f.slowT = Math.max(f.slowT || 0, slow);
        }
        continue;
      }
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
          
        }
      }
    }
  }

  
  _spawnItemWave() {
    const m = this.mapGen.map;
    const ic = CONFIG.items;
    for (let k = 0; k < ic.waveCount; k++) {
      let x = m.center.x, y = m.center.y, ok = false;
      for (let i = 0; i < 24; i++) {
        const a = this.eventRand() * Math.PI * 2;
        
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
      
      if (!this.itemBag.length) {
        this.itemBag = ITEM_WAVE_POOL.slice();
        for (let i = this.itemBag.length - 1; i > 0; i--) {
          const j = Math.floor(this.itemRand() * (i + 1));
          [this.itemBag[i], this.itemBag[j]] = [this.itemBag[j], this.itemBag[i]];
        }
      }
      const kind = this.itemBag.pop();
      
      let finalKind = kind;
      if (m.styleId === 'vortex' && Math.hypot(x - m.center.x, y - m.center.y) < m.innerR * 0.95) {
        const GOOD = ['powder', 'ghost', 'vortex', 'horn', 'cloak'];
        finalKind = GOOD[Math.floor(this.itemRand() * GOOD.length)];
      }
      this.itemNodes.push({ x, y, kind: finalKind, taken: false });
    }
    this.hud.onEvent({ type: 'banner', text: '物资刷新 · 海面浮起新的补给', color: '#e8d8a0' });
  }

  
  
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

  
  _comboVortexNear(ship) {
    for (let i = this.tempVortices.length - 1; i >= 0; i--) {
      const v = this.tempVortices[i];
      if ((v.age || 0) > CONFIG.items.comboWindow) continue;
      const rr = 280;
      if ((v.x - ship.x) ** 2 + (v.y - ship.y) ** 2 <= rr * rr) return v;
    }
    return null;
  }

  
  _updateLastStand() {
    const ic = CONFIG.items || {};
    // 救生筏：船体归零时保底浮起一次（优先于终局判负与最后抵抗）。
    for (const p of this.players) {
      if (!p || p.wreck || !p.buffs || !(p.buffs.raft > 0) || p.ship.hp > 0) continue;
      p.buffs.raft = 0;
      p.ship.hp = 1;
      p.ship.invincible = Math.max(p.ship.invincible || 0, 0.8);
      p.ship.poison = 0;
      p.ship.shock = 0;
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, 180, '#9fe8cf', 0.5);
      this.events.push({ type: 'lastStand', x: p.ship.x, y: p.ship.y, playerId: p.id });
      this.events.push({ type: 'item', x: p.ship.x, y: p.ship.y, text: '救生筏 · 保底浮起', playerId: p.id });
      this.hud.onEvent({ type: 'banner', text: '救生筏托住船底 · 保住 1 点船体', color: '#9fe8cf', long: true });
    }
    const c = CONFIG.ship.lastStand;
    if (!c || this.director.time < c.from) return;
    for (const p of this.players) {
      if (p.usedLastStand || p.wreck || p.ship.hp > 0) continue;
      p.usedLastStand = true;
      p.lastStandT = this.director.time;
      p.ship.hp = Math.max(1, p.ship.maxHp * c.hp);
      p._fatalGap = null; 
      p.ship.invincible = Math.max(p.ship.invincible, c.invincible);
      p.ship.poison = 0;
      p.ship.shock = 0;
      p.wreck = false;
      this.events.push({ type: 'lastStand', x: p.ship.x, y: p.ship.y, playerId: p.id });
      this.hud.onEvent({ type: 'banner', text: '应急浮力 · 最后一搏', color: '#9fe8ff' });
    }
  }

  
  
  _updateGhostRevives() {
    const ic = CONFIG.items || {};
    for (const p of this.players) {
      if (!p.ghost || p.ship.hp <= 0) continue;
      if (p.ship.hp > p.ship.maxHp * (ic.ghostThreshold || 0.25)) continue;
      p.ghost = false;
      p.ship.invincible = Math.max(p.ship.invincible, ic.ghostInvincible);
      p.ship.poison = 0;
      p.ship.shock = 0;
      const R = ic.ghostBurstR || 160;
      const kn = ic.ghostBurstKnock || 60;
      let n = 0;
      for (const f of this.fishSchool.fishes) {
        if (f.dead) continue;
        const dx = f.x - p.ship.x, dy = f.y - p.ship.y;
        const dd = Math.hypot(dx, dy);
        if (dd > R + (f.radius || 0) || dd < 1) continue;
        if (!f.knockImmune) { f.x += (dx / dd) * kn; f.y += (dy / dd) * kn; }
        f.scared = Math.max(f.scared || 0, 0.8);
        f.slowT = Math.max(f.slowT || 0, 0.6);
        n++;
      }
      if (this.vfx && this.vfx.shock) this.vfx.shock(p.ship.x, p.ship.y, R * 0.8, C.bone, 0.5);
      this.camera.addShake(3);
      this.hud.onEvent({ type: 'banner', text: n ? `幽灵帆 · 虚影脱离 · 震开${n}条鱼` : '幽灵帆 · 虚影脱离', color: C.bone });
    }
  }

  
  _renderItemFields(ctx, cam) {
    const t = this.sea ? this.sea.time : 0;
    for (const z of this.itemZones || []) {
      const x = z.x - cam.x, y = z.y - cam.y;
      if (x < -z.r - 20 || x > cam.viewW + z.r + 20 || y < -z.r - 20 || y > cam.viewH + z.r + 20) continue;
      const k = Math.max(0, Math.min(1, z.t / (z.max || 1)));
      const wake = z.type === 'sailWake';
      ctx.save();
      ctx.globalAlpha = wake ? (0.16 * k + 0.06) : (0.26 * k + 0.12);
      ctx.fillStyle = wake ? '#2a5a66' : (z.burning ? '#3a2418' : '#14100c');
      ctx.beginPath();
      ctx.ellipse(x, y, z.r, z.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = wake ? (0.4 * k + 0.16) : (0.45 * k + 0.2);
      ctx.strokeStyle = wake ? '#8fe8ff' : (z.burning ? '#ff9a4a' : '#b89a6a');
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, z.r * 0.94, z.r * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (wake) {
        ctx.globalAlpha = 0.3 * k + 0.12;
        ctx.strokeStyle = '#c8f6ff';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(x, y, z.r * (0.45 + i * 0.16), z.r * 0.34 * (0.45 + i * 0.16), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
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

  
  _renderCurrents(ctx, cam) {
    const lanes = this.mapGen.map.currents || [];
    if (!lanes.length) return;
    const t = this.sea.time;
    const a = (CONFIG.sea.current && CONFIG.sea.current.streakAlpha) || 0.5;
    ctx.save();
    for (const L of lanes) {
      const dx = Math.cos(L.angle), dy = Math.sin(L.angle);
      
      const pad = L.width + 160;
      const minX = Math.min(L.ax, L.bx) - pad, maxX = Math.max(L.ax, L.bx) + pad;
      const minY = Math.min(L.ay, L.by) - pad, maxY = Math.max(L.ay, L.by) + pad;
      if (maxX < cam.x || minX > cam.x + cam.viewW || maxY < cam.y || minY > cam.y + cam.viewH) continue;
      for (let i = -2; i <= 2; i++) {
        const off = i * L.width * 0.5;
        const x0 = L.ax - dy * off - cam.x, y0 = L.ay + dx * off - cam.y;
        const x1 = L.bx - dy * off - cam.x, y1 = L.by + dx * off - cam.y;
        ctx.globalAlpha = (i === -2 || i === 2 ? 0.16 : 0.07 + 0.05 * (2 - Math.abs(i))) * a;
        ctx.strokeStyle = i === -2 || i === 2 ? '#e8fbfa' : '#bfeef2';
        ctx.lineWidth = i === -2 || i === 2 ? 2.2 : 1.4;
        ctx.setLineDash([24, 46]);
        ctx.lineDashOffset = -(t * 96 + i * 21);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      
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
      
      const q = this._fxTier === undefined ? 2 : this._fxTier;
      if (q > 0) {
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.07 * a;
        ctx.strokeStyle = '#8fe8e8';
        ctx.lineWidth = Math.max(6, L.width * 0.72);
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

  
  
  
  _renderFishStatus(ctx, cam) {
    const fish = this.fishSchool && this.fishSchool.fishes;
    if (!fish || !fish.length) return;
    const t = this.sea.time;
    const vw = this.viewW, vh = this.viewH;
    let panicDrawn = 0;   
    for (const f of fish) {
      if (f.dead) continue;
      const locked = f.fuseLock > 0;
      const summoned = !!f.fromNest;
      const slowed = f.slowT > 0 && !(f.frozenT > 0);
      const panicked = f.scared > 0;
      
      const stBurn = (f.burnT || 0) > 0;
      const stWet = (f.wetT || 0) > 0;
      const stShock = (f.shockT || 0) > 0;
      const stIce = (f.chillT || 0) > 0 || (f.frozenT || 0) > 0;
      const stOil = (f.oilT || 0) > 0;
      const hasStatus = stBurn || stWet || stShock || stIce || stOil;
      
      
      const eliteAf = f.elite && f.affix ? CONFIG.fish.affixes[f.affix] : null;
      if (!locked && !summoned && !slowed && !panicked && !eliteAf && !hasStatus) continue;
      const px = f.x - cam.x, py = f.y - cam.y;
      if (px < -70 || px > vw + 70 || py < -70 || py > vh + 70) continue;
      const r = Math.max(11, f.radius * 1.9);
      const pulse = 0.6 + 0.4 * Math.sin(t * 6 + (f.wobble || 0));
      ctx.save();
      if (summoned) {
        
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
        
        const cy = py - r - 5;
        for (let i = 0; i < 3; i++) {
          const a = t * 1.6 + i * (Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4);
          ctx.lineTo(px - Math.cos(a) * 3.4, cy - Math.sin(a) * 3.4);
          ctx.stroke();
        }
      }
      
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
    
    if (this.shark && this.shark.state !== 'idle') {
      ctx.globalAlpha = 0.35 + 0.25 * pulse;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.shark.x - cam.x, this.shark.y - cam.y, 74, 0, Math.PI * 2);
      ctx.stroke();
    }
    
    if (this.boss && this.boss.active && this.boss.state !== 'dead') {
      ctx.globalAlpha = 0.22 + 0.18 * pulse;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(this.boss.x - cam.x, this.boss.y - cam.y, 130, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  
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
      
      const dark = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.02);
      dark.addColorStop(0, fire ? 'rgba(42,18,8,0.55)' : ice ? 'rgba(6,26,42,0.55)' : wind ? 'rgba(6,42,34,0.52)' : tide ? 'rgba(42,30,8,0.5)' : 'rgba(4,22,26,0.52)');
      dark.addColorStop(0.62, fire ? 'rgba(42,18,8,0.30)' : ice ? 'rgba(6,26,42,0.3)' : wind ? 'rgba(6,42,34,0.28)' : 'rgba(4,22,26,0.28)');
      dark.addColorStop(1, tokAlpha(C.inkWash, 0));
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      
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

      
      for (let i = 0; i < 3; i++) {
        const rr = r * (0.34 + i * 0.24);
        ctx.globalAlpha = (0.10 - i * 0.018) * grow;
        ctx.strokeStyle = i === 1 ? colA : colB;
        ctx.lineWidth = 14 - i * 3;
        ctx.beginPath();
        ctx.arc(0, 0, rr, t * (0.55 + i * 0.22), t * (0.55 + i * 0.22) + Math.PI * 1.4);
        ctx.stroke();
      }

      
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
      
      ctx.globalAlpha = (0.2 + 0.06 * Math.sin(t * 2 + r)) * grow;
      ctx.strokeStyle = colA;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.99, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  
  _renderStorm(ctx, cam) {
    const s = this.storm;
    if (!s) return;
    const time = this.sea.time;
    const cx = s.cx - cam.x, cy = s.cy - cam.y;
    const r = Math.max(1, this.stormRadius());
    const fx = this._stormFx || { flash: 0, bolt: 0 };
    const w = this.viewW, h = this.viewH;
    ctx.save();

    
    ctx.beginPath();
    ctx.rect(-40, -40, w + 80, h + 80);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(2,7,11,0.56)';
    ctx.fill('evenodd');

    
    ctx.strokeStyle = '#0a1a20';
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.1 - i * 0.028;
      ctx.lineWidth = 46 - i * 12;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6 - i * 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    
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
      
      if (n.fog && !this.players.some((p) => {
        if (p.buffs.light > 0 || p.buffs.recon > 0) return true;
        const dx = p.ship.x - n.x, dy = p.ship.y - n.y;
        return dx * dx + dy * dy <= CONFIG.fog.reveal * CONFIG.fog.reveal;
      })) continue;
      const x = n.x - cam.x, y = n.y - cam.y;
      if (x < -40 || x > this.viewW + 40 || y < -40 || y > this.viewH + 40) continue;
      
      const col = ITEM_COLOR[n.kind] || ART.amber;
      const iconId = n.kind === 'light' ? 'lantern' : n.kind;
      const icon = this.images && this.images.get(iconId);
      const bob = Math.sin(t * 2.1 + n.x * 0.012) * 2.4;
      const pulse = 0.94 + 0.06 * Math.sin(t * 2.6 + n.x * 0.03);
      const sz = n.kind === 'ghost' ? 38 : 34;
      const cy = y + bob;
      ctx.save();
      
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#03161B';
      ctx.beginPath();
      ctx.ellipse(x, y + 14, 15, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      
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
    } else if (kind === 'bloodpact') {
      // 赤潮血契：一滴血 + 上升的火焰尖
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.78); ctx.quadraticCurveTo(cx + h * 0.62, cy - h * 0.05, cx + h * 0.42, cy + h * 0.4);
      ctx.quadraticCurveTo(cx, cy + h * 0.85, cx - h * 0.42, cy + h * 0.4); ctx.quadraticCurveTo(cx - h * 0.62, cy - h * 0.05, cx, cy - h * 0.78); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.16, cy + h * 0.34); ctx.quadraticCurveTo(cx, cy - h * 0.1, cx + h * 0.16, cy + h * 0.34); ctx.stroke();
    } else if (kind === 'shipwright') {
      // 船匠铃：铃身 + 船锚柄
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.72); ctx.quadraticCurveTo(cx + h * 0.65, cy - h * 0.35, cx + h * 0.52, cy + h * 0.36);
      ctx.lineTo(cx - h * 0.52, cy + h * 0.36); ctx.quadraticCurveTo(cx - h * 0.65, cy - h * 0.35, cx, cy - h * 0.72); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.58, h * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.5, cy + h * 0.72); ctx.quadraticCurveTo(cx, cy + h * 0.98, cx + h * 0.5, cy + h * 0.72); ctx.stroke();
    } else if (kind === 'painter') {
      // 拾荒秤：天平杆 + 两盘
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.72); ctx.lineTo(cx, cy + h * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.72, cy - h * 0.32); ctx.lineTo(cx + h * 0.72, cy - h * 0.12); ctx.stroke();
      for (const sx of [-0.62, 0.62]) {
        ctx.beginPath(); ctx.moveTo(cx + sx * h, cy - (sx < 0 ? 0.32 : 0.12) * h);
        ctx.lineTo(cx + sx * h - h * 0.2, cy + h * 0.2); ctx.moveTo(cx + sx * h, cy - (sx < 0 ? 0.32 : 0.12) * h);
        ctx.lineTo(cx + sx * h + h * 0.2, cy + h * 0.2);
        ctx.moveTo(cx + sx * h - h * 0.26, cy + h * 0.22); ctx.quadraticCurveTo(cx + sx * h, cy + h * 0.48, cx + sx * h + h * 0.26, cy + h * 0.22); ctx.stroke();
      }
    } else if (kind === 'moonmirror') {
      // 月镜灯：圆镜 + 月牙与十字光
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.56, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + h * 0.12, cy - h * 0.06, h * 0.3, 0.3, Math.PI * 1.72); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.86); ctx.lineTo(cx, cy - h * 0.66); ctx.moveTo(cx - h * 0.86, cy); ctx.lineTo(cx - h * 0.7, cy);
      ctx.moveTo(cx + h * 0.86, cy); ctx.lineTo(cx + h * 0.7, cy); ctx.stroke();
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

  
  
  _xpForLevel(level) {
    const g = CONFIG.progression;
    const base = g.xpBase * Math.pow(g.xpGrowth, level - 1);
    const cfgMul = Array.isArray(g.levelXpMul) ? g.levelXpMul[level - 1] : undefined;
    const em = cfgMul !== undefined ? cfgMul : (FEEL.growth.earlyLevelMul || [])[level - 1];
    return Math.round(base * (em != null ? em : 1));
  }

  _gainXp(player, amount) {
    const g = CONFIG.progression;
    // U2-23：仅首局（新手教学局）给予经验提速，确保首次升级在 25 秒内到来；第二局起恢复正常曲线。
    const firstRunBoost = (this.onboarding && this.onboarding.firstRun) ? 1.65 : 1;
    player.xp += amount * firstRunBoost;
    let ups = 0;
    while (player.xp >= player.nextXp && player.level < g.maxLevel) {
      player.xp -= player.nextXp;
      const previousLevel = player.level;
      player.level++;
      
      if (previousLevel === 2 && player.level === 3 && this._firstNaturalLv3At == null && this.director) {
        this._firstNaturalLv3At = this.director.time;
      }
      
      player.nextXp = this._xpForLevel(player.level);
      ups++;
    }
    if (player.level >= g.maxLevel) player.xp = Math.min(player.xp, player.nextXp);
    const picks = ups * (CONFIG.progression.picksPerLevel || 1);
    player.pendingLevels += picks;
    player._naturalChoicePicks = (player._naturalChoicePicks || 0) + picks;
    
    if (ups > 0) {
      if (!Array.isArray(player._upgradeQueue)) player._upgradeQueue = [];
      for (let k = 0; k < ups; k++) {
        player._upgradeNo = (player._upgradeNo || 0) + 1;
        player._upgradeQueue.push(player._upgradeNo);
      }
    }
    
    if (ups > 0 && this.director) {
      (this._levelMarks || (this._levelMarks = [])).push({ t: this.director.time, lv: player.level });
    }
  }

  
  _dropXp(e) {
    const c = CONFIG.progression.orb;
    const value = Math.max(1, e.xp || CONFIG.progression.killXp);
    if (this.xpOrbs.length >= c.max) {
      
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
      
      if (this._orbFreeze) continue;

      
      o.px = o.x;
      o.py = o.y;
      o.pull = 0;
      let best = null, bd = Infinity, bestR = magR;
      for (const p of this.players) {
        if (p.wreck || p.ship.hp <= 0) continue;
        const r = magR * (p.ship.p25PickMul || 1);
        const dx = p.ship.x - o.x, dy = p.ship.y - o.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r && d2 < bd) { bd = d2; best = p; bestR = r; }
      }
      if (!best) continue;
      o.pull = 1;
      const dx = best.ship.x - o.x, dy = best.ship.y - o.y;
      const d = Math.sqrt(bd) || 1;
      const sp = c.magnetSpeed * (1.2 - Math.min(1, d / bestR) * 0.6);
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

  
  _renderOrbs(ctx, cam) {
    for (const o of this.xpOrbs) {
      const x = o.x - cam.x, y = o.y - cam.y;
      if (x < -30 || x > this.viewW + 30 || y < -30 || y > this.viewH + 30) continue;
      const fade = o.t < 3 ? 0.35 + 0.65 * Math.abs(Math.sin(o.t * 9)) : 1;
      const spr = 1 + Math.sin(o.phase) * 0.12;
      const big = Math.min(1.7, 1 + (o.value - 1) * 0.12);
      const gold = o.value > 1;
      ctx.save();
      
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
      
      const r = 6.4 * spr * big;
      ctx.save();
      ctx.globalAlpha = fade;
      drawPickupRing(ctx, x, y, r * 1.55 + 4, (this.sea ? this.sea.time : 0) + (o.phase || 0),
        gold ? SEMANTICS.pickup.accent : SEMANTICS.pickup.color);
      ctx.restore();
      ctx.globalAlpha = 0.95 * fade;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.82, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.82, y);
      ctx.closePath();
      ctx.fillStyle = gold ? SEMANTICS.pickup.accent : SEMANTICS.pickup.color;
      ctx.fill();
      ctx.strokeStyle = SEMANTICS.pickup.outline.split(' ')[0] || ART.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      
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
      
      recon: player.buffs.recon > 0,
      light: player.buffs.light > 0,
      cloak: player.buffs.cloak > 0,
      
      buffs: { raft: player.buffs.raft || 0, recon: player.buffs.recon || 0, sonar: player.buffs.sonar || 0 },
      shark: { x: this.shark.x, y: this.shark.y },
      
      skill: player.skill,
      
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
    
    const loop = (ts) => {
      if (!this.running) return;
      if (this._hidden) {
        this.lastTs = 0;
        requestAnimationFrame(loop);
        return;
      }
      const dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.05) : 0.016;
      this.lastTs = ts;
      const __ps = this._p22q;
      if (__ps && __ps.on) {
        if (__ps.lastTs) {
          const iv = ts - __ps.lastTs;
          if (iv > 0) {
            __ps.intervals.push(+iv.toFixed(2));
            if (iv > 33) __ps.long33++;
            if (iv > 50) __ps.long50++;
            if (iv > __ps.expectedMs * 1.5) __ps.dropped++;
            if (iv > 33 && __ps.spikes.length < 32) __ps.spikes.push({ frame: __ps.frames, ms: +iv.toFixed(1) });
          }
        }
        __ps.lastTs = ts;
      }
      
      this._vpT = (this._vpT || 0) + dt;
      if (this._vpT >= 1) {
        this._vpT = 0;
        try { this._resizeViewport(); } catch (e) {  }
      }
      
      if (!this._worldReady) this._pumpBake(5);
      try {
        const prof = this._prof;
        if (prof.on) {
          const now = performance.now();
          prof._frameStart = now;
          prof._last = now;
          prof.acc = {};
        }
        const __u0 = (__ps && __ps.on) ? performance.now() : 0;
        this.update(dt);
        if (prof.on) {
          prof.tUpdate = performance.now() - prof._frameStart;
          prof._last = performance.now();
        }
        if (__ps && __ps.on) __ps.updateMs.push(+(performance.now() - __u0).toFixed(2));
        const __r0 = (__ps && __ps.on) ? performance.now() : 0;
        this.render();
        if (__ps && __ps.on) {
          const __now = performance.now();
          __ps.renderMs.push(+(__now - __r0).toFixed(2));
          this._perfResolveMarks(__now);
        }
        if (prof.on) {
          
          prof.tFrame = performance.now() - prof._frameStart;
          prof.tRender = Math.max(0, prof.tFrame - prof.tUpdate);
          this._profEnd();
        }
      } catch (err) {
        
        this._drawFatal(err);
        this.running = false;
        return;
      }
      
      requestAnimationFrame(loop);
    };
    if (this._perfAutoStart) this.perfSampleStart();
    requestAnimationFrame(loop);
    
    requestAnimationFrame(() => setTimeout(() => this._ensureWorld(), 0));
  }

  // 长夜灯下：抬手确认的菜单点击（与原先按下即触发的行为一致，只是多了一步拖动判定）
  _actMenuTap(x, y) {
    if (this.scene !== 'menu') return;
    this.sound.unlock();
    if (this.uikit && this.uikit.active) { this.uikit.onTap(x, y); return; }
    const claimedBefore = this.daily && this.daily.state ? Object.keys(this.daily.state.claimed).length : -1;
    const act = this.menu.onTap(x, y);
    const claimedAfter = this.daily && this.daily.state ? Object.keys(this.daily.state.claimed).length : -1;
    if (claimedBefore >= 0 && claimedAfter > claimedBefore) this.sound.play('item');
    else this.sound.play(this.menu._lastSfx || 'ui_btn');
    if (act === 'start') { this._noviceArmed = true; this.startRun(); }
    else if (act === 'world' && this.enterWorld) this.enterWorld();
    else if (act === 'online') this.startOnline();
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
    if (this._p22q && this._p22q.on) this._p22q.frames++;
    
    if (this.uikit && this.uikit.active) {
      this.uikit.update(dt);
      if (this.menu) this.menu.time += dt;
      return;
    }
    
    if (!this._worldReady) { if (this.menu) this.menu.update(dt); return; }
    
    if (this._menuTrans) {
      this._menuTrans.t += dt;
      if (this._menuTrans.t >= this._menuTrans.dur) this._menuTrans = null;
    }
    if (this._bossTrans) {
      this._bossTrans.t += dt;
      if (this._bossTrans.t >= this._bossTrans.dur) this._bossTrans = null;
    }
    const rawDt = dt; 
    if (this._hitstopLock > 0) this._hitstopLock = Math.max(0, this._hitstopLock - dt);
    
    
    if (this.input) {
      const altActive = this.scene === 'game' && !(this.levelup && this.levelup.active) && !this.paused;
      this.input.pollAlt(altActive);
    }
    
    if (this.scene === 'game' && this.levelup && this.levelup.active) {
      this.hitstop = 0;
      this.levelup.update(dt);
      this.seaLife.update(dt * 0.3, this.ship);
      this.sound.update(dt, { storm: 0.18, scene: 'levelup', biome: this._mapBiome() });
      return;
    }
    
    if (this.scene === 'game' && this.paused) {
      this.hitstop = 0;
      if (this.seaLife) this.seaLife.update(dt * 0.3, this.ship);
      if (this.hud) this.hud.update(dt * 0.3);
      this.sound.update(dt, { storm: 0.18, scene: 'paused', biome: this._mapBiome() });
      return;
    }
    
    if (this.scene === 'game' && this.hud) {
      const bi = !!this.hud.bossIntro;
      if (bi) this._bossIntroWas = true;
      else if (this._bossIntroWas) {
        this._bossIntroWas = false;
        this._startBossTransition();
      }
    }
    
    if (this.scene === 'game' && this._pendingEvoFx && this._pendingEvoFx.length
      && !(this.levelup && this.levelup.active)) {
      this._flushEvoFx();
    }
    
    {
      const hw = this._hitstopWin || (this._hitstopWin = { t: 0, used: 0 });
      hw.t += dt;
      if (hw.t >= 1) { hw.t -= Math.floor(hw.t); hw.used = 0; }
    }
    
    
    
    const cineFreeze = this.scene === 'game' && !this.online && (this._cinePause || 0) > 0;
    if (cineFreeze) this._cinePause = Math.max(0, (this._cinePause || 0) - dt);
    const hitstopping = this.scene === 'game' && !this.online && (this.hitstop > 0 || cineFreeze);
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      
      this._hitstopRun = (this._hitstopRun || 0) + 1;
      if (this._hitstopRun >= 6) this.hitstop = 0;
    } else {
      this._hitstopRun = 0;
    }
    this._lightStopCd = Math.max(0, (this._lightStopCd || 0) - dt);
    if (!hitstopping) this.sea.update(dt);
    if (this.postfx) this.postfx.update(dt);
    this._profMark('sea');
    
    this._perfT = (this._perfT || 0) + dt;
    this._perfN = (this._perfN || 0) + 1;
    if (this._perfT >= 2) {
      const avg = this._perfT / Math.max(1, this._perfN);
      
      if (this.scene === 'game' && !this._lowQuality && avg > 0.022 && this.director.time > 5) {
        this._lowQuality = true;
        this._applyPresentationSettings();
        this.hud.onEvent({ type: 'banner', text: '性能自动降级 · 分辨率与海面细节降低', color: '#9fe8ff' });
      }
      this._perfT = 0;
      this._perfN = 0;
    }

    
    if (this.scene === 'menu') {
      this.menu.update(dt);
      
      if (this.menu.pendingOnlineStart) {
        this.menu.pendingOnlineStart = false;
        this.startOnline();
        return;
      }
      this.sea.setSurge(1, dt);
      
      const sp = this.mapGen.map.spawns[0];
      const t = this.sea.time;
      this.camera.x = sp.x - this.viewW / 2 + Math.sin(t * 0.07) * 170;
      this.camera.y = sp.y - this.viewH / 2 + Math.cos(t * 0.05) * 110;
      this.camera._clamp();
      this.seaLife.update(dt, { x: -99999, y: -99999 });
      this._updateGulls(dt);
      this.sound.setTheme('menu');
      this.sound.update(dt, { storm: 0.08, scene: 'menu', biome: this._mapBiome() });
      return;
    }

    
    if (this.scene === 'result') {
      
      if (this.menu.pendingOnlineStart) {
        this.menu.pendingOnlineStart = false;
        this._settleRun();
        this.startOnline();
        return;
      }
      this.sea.update(dt);
      
      this.vfx.update(dt);
      if (this.postfx) this.postfx.update(dt);
      this.seaLife.update(dt * 0.4, this.ship);
      this.camera.update(dt);
      this.result.update(dt);
      this.hud.update(dt);
      this._updateSfxQueue(dt);
      this._pollResultNotice();
      this.sound.setTheme('result');
      this.sound.update(dt, { storm: 0.1, scene: 'result', win: !!(this._pending && this._pending.win), biome: this._mapBiome() });
      return;
    }

    
    let phase = null;
    if (!hitstopping) {
      
      if (this.fade > 0) this.fade = Math.max(0, this.fade - dt / Math.max(0.001, this._fadeDur));

      
      this._flushStageBanners();

      
      if (this.slowmo > 0) {
        this.slowmo = Math.max(0, this.slowmo - dt);
        dt *= 0.25;
      }

      this.director.update(dt);
      this._updateSurge(dt);
      this._updateEvoPity();
      this._updatePacing();
      this.telemetry.runTime = this.director.time; 
      phase = this.director.phase;
      
      
      let waveTarget = phase.wave === undefined ? 1 : phase.wave;
      if (this.stormFrontFired && !this.stormFired) {
        waveTarget = Math.max(waveTarget, CONFIG.run.stormFrontSurge);
      }
      
      if (this.players.some((p) => p && p.surge && p.surge.activeT > 0)) {
        waveTarget = Math.max(waveTarget, 1.62);
      }
      this.sea.setSurge(waveTarget, dt);

      
      if (!this.finished && !(this.mode && this.mode.noEvac) && this.director.time >= CONFIG.run.evacuateAt) {
        this.evacuating = true;
      }
      this._updateEvacAudio();
      if (!this.online && !(this.mode && this.mode.noMapEvents)) this._updateMapEvents(dt);
      this._updateRunTips();
      this._updateShipRuleBanner();

      
      const stormK = this.storm
        ? 0.55 + Math.min(1, this.storm.t / 12) * 0.45
        : Math.min(0.5, this.director.time / 150);
      
      const bossOn = !!(this.boss && this.boss.active && !this.boss.killed && !this.boss.done);
      const aliveFish = this.fishSchool ? this.fishSchool.aliveCount : 0;
      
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
        bossPhase: (this.boss && (this.boss.enraged || this.boss.tide)) ? 2 : 1,
        biome: this._mapBiome(),
      });

      this.mode.beforeUpdate(dt, this);
      this._updateItems(dt);
      this._updateOrbs(dt);
    }

    
    
    for (const p of this.players) {
      if (!p.skill) continue;
      p.skill.cd = Math.max(0, p.skill.cd - dt);
      p.skill.castT = Math.max(0, p.skill.castT - dt);
    }
    for (const p of this.players) {
      if (!p._skillBufUntil || !p.skill) continue;
      if (_nowMs() > p._skillBufUntil) { p._skillBufUntil = 0; continue; }
      if (p.skill.cd > 0 || p.wreck || p.ship.hp <= 0) continue;
      p._skillBufUntil = 0;
      this._castSkillNow(p);
    }
    for (const p of this.players) {
      if (p.wreck || p.ship.hp <= 0) continue;
      
      
      if (p.buffs.moor > 0) { p.ship.dashT = 0; p.ship.ramming = 0; }
      if (p.actions && p.buffs.moor <= 0) p.actions.update(dt, this, p);
      
      const wasDash = p._dashPrev || 0;
      if (wasDash > 0 && p.ship.dashT <= 0) this._spawnUndertow(p, p.ship.x, p.ship.y);
      p._dashPrev = p.ship.dashT;
      const surgeSpeed = (p.surge && p.surge.activeT > 0) ? (1 + ((CONFIG.surge && CONFIG.surge.speedBonus) || 0)) : 1;
      const spd = p.speedMul * (p.buffs.sail > 0 ? 1 + CONFIG.items.sailSpeed : 1)
        * (p.actions ? p.actions.speedMul() : 1) * surgeSpeed * (1 + hullModSpeedBonus(p));
      
      const inp = p.buffs.moor > 0 ? ZERO_INPUT : this.input.channel(p.id);
      p.ship.update(dt, inp, this.sea, this.mapGen.map, p.buffs.moor > 0 ? 0 : spd);
      if (p.ship.dashT > 0) {
        p._dashGhostAcc = (p._dashGhostAcc || 0) + rawDt;
        if (p._dashGhostAcc >= 0.032) {
          p._dashGhostAcc = 0;
          if (this.vfx && this.vfx.afterimage) {
            this.vfx.afterimage(p.ship.x, p.ship.y, p.ship.dashAngle || p.ship.angle || 0, '#bfe8ff', 1.25, 0.26, 0);
          }
        }
      } else {
        p._dashGhostAcc = 0;
      }
      if (p.ship.hp <= 0 && p.ship._killedByPoison) { p.lastCause = 'poison'; p.lastKind = 'poison'; }
      
      if (!this.online) {
        if ((p.weapons.broadside | 0) > 0) p.cannon.update(dt, this.fishSchool.fishes, this.events);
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
        p.frostlance.update(dt, this.fishSchool.fishes, this.events);
        p.tidestele.update(dt, this.fishSchool.fishes, this.events);
      }
      
      this._updateShipStage(p);
    }
    this.fx.update(dt);
    this.vfx.update(dt);

    
    if (!hitstopping) {
    
      this._updateJumpLandings(dt);
      this._profMark('entity');

      const alive = this._aliveShips || (this._aliveShips = []);
      alive.length = 0;
      for (const p of this.players) { if (!p.wreck && p.ship.hp > 0) alive.push(p.ship); }
      for (const p of this.players) {
        p.ship.ramLevel = p.weapons.ram || 0;
        p.ship.barnacleLevel = p.weapons.barnacle || 0;
      }
      const phaseParams = this.mode.tunePhase(phase);
      phaseParams.stage = Math.max(0, CONFIG.pressure.indexOf(phase));
      
      phaseParams.decoy = this.activeDecoy;
      const graceNow = (this._resumeGrace || 0) > 0;
      if (graceNow) this._resumeGrace = Math.max(0, this._resumeGrace - dt);
      phaseParams.bossBusy = !!(this.boss && this.boss.active
        && (this.boss.state === 'telegraph' || this.boss.state === 'strike' || this.boss.state === 'rise'));
      this.fishSchool._holdNewAttacks = !!(this.boss && this.boss.active && (this.boss.state === 'telegraph' || this.boss.state === 'strike'));
      if (!graceNow) this.fishSchool.update(dt, alive, this.camera, this.camera.viewW, this.camera.viewH, this.events, phaseParams);
      
      for (const p of this.players) {
        if (!p.wreck && p.ship.hp > 0) p.lantern.update(dt, this.fishSchool.fishes, this.events);
      }
      
      for (const p of this.players) {
        if (!p.wreck && p.ship.hp > 0) p.tether.lateUpdate(dt, this.fishSchool.fishes, this.events);
      }
      
      statusSystem.update(dt, this.fishSchool.fishes, this.events);
      updateShipRules(dt, this);
      
      if (!this.online) updateHullMods(dt, this);
      const sharkTarget = this._sharkTarget(alive);
      if (sharkTarget && !(this.mode && this.mode.noShark) && !graceNow) this.shark.update(dt, sharkTarget, this.events, phaseParams.stage);
      if (this.shark.pendingShake > 0) {
        this.camera.addShake(this.shark.pendingShake);
        this.shark.pendingShake = 0;
      }

      
      if (this.boss && !this._bossWarned && !(this.mode && this.mode.noTimeout) && this.director.time >= CONFIG.boss.at - 8) {
        this._bossWarned = true;
        
        if (this.sound) this.sound.play('bossSummon');
        
        if (this.settings.vibrate) this.platform.vibrate('medium');
        
        const runAway = this.onboarding && this.onboarding.novice ? ' · 打不过就绕圈跑，撑到 2:50 撤离' : '';
        this.hud.onEvent({ type: 'banner', text: `水下传来闷响 · ${this.boss.bossName}正在上涌${runAway}`, color: '#ffb48a', long: true });
      }
      if (this.boss) {
        const anchor = this.storm
          ? { x: this.storm.cx, y: this.storm.cy }
          : { x: this.mapGen.map.center.x, y: this.mapGen.map.center.y };
        
        if (!this.online && !graceNow) this.boss.update(dt, alive, this.events, this.director.time, anchor);
        this._updateBossHurt(dt);
        if (this.boss.pendingShake > 0) {
          
          const s = this.settings || {};
          const psc = s.reduceShake ? 0 : (s.reduceFx ? 0.35 : 1);
          if (psc > 0) this.camera.addShake(this.boss.pendingShake * psc);
          this.boss.pendingShake = 0;
        }
        this._updateBossBarAudio();
      }

      const cameraTarget = this.mode.cameraTarget(this);
      this.seaLife.update(dt, cameraTarget);
      
      
      if (!(this.mode && this.mode.noBiome)) updateBiome(this, dt);
      
      if (this.runEvents && !(this.mode && this.mode.noRunEvents)) this.runEvents.update(dt, this);
      
      if (this.spectacle && !this.online && !(this.mode && this.mode.noRunEvents)) this.spectacle.update(dt, this);
      if (this.contractBoard && this.contractBoard.update) this.contractBoard.update(dt, this);
      this._updateGulls(dt);
      this.camera.update(dt);
      this.camera.follow(dt, cameraTarget);
      this._updateCine(dt);
      updateBossShows(this, dt);

      
      this._updateWakes(dt);
      this._profMark('ai');
    } else if (this.camera) {
      
      this.camera.update(dt * 0.35);
    }

    
    for (const e of this.events) {
      const p = this.players[e.playerId ?? 0] || this.players[0];
      
      if (e.type === 'kill' && p && !p.wreck) this._surgeOnKill(p, e);
      
      if ((e.type === 'hit' || e.type === 'kill') && e.damage > 0 && this._dpsBuckets) {
        const bi = Math.max(0, Math.min(this._dpsBuckets.length - 1, Math.floor(this.director.time / 10)));
        this._dpsBuckets[bi] += e.damage;
      }
      if (e.type === 'kill') {
        this.director.totalKills++;
        p.kills++;
        
        this._dropXp(e);
        
        if (e.kind === 'elite') {
          this._note('map_elite');
          this._eliteKill(e);
          if (lrand() < 0.3) this._dropEliteLoot(e.x, e.y);
        }
        this._applyHitFeel(e);
      } else if (e.type === 'hit') {
        this._applyHitFeel(e);
      } else if (e.type === 'cannon') {
        
        const cp = this.players[e.playerId ?? 0];
        if (cp && !cp.wreck) {
          const evo = !!(cp.cannon && cp.cannon.evolved);
          const surge = !!(cp.surge && cp.surge.activeT > 0);
          const cam = CONFIG.camera;
          this.camera.addShake((evo ? cam.fireShakeEvo : cam.fireShake) * (surge ? 1.35 : 1));
          this.camera.punch((evo ? cam.firePunchEvo : cam.firePunch) * (surge ? 1.3 : 1));
          
          this.camera.addKick(-Math.cos(cp.ship.angle), -Math.sin(cp.ship.angle), (evo ? 1.8 : 1.0) * (surge ? 1.25 : 1));
          
          this.vfx.fire(e.x, e.y, cp.ship.angle, { evo, surge });
        }
      } else if (e.type === 'charge') {
        const cp = this.players[e.playerId ?? 0];
        if (cp && !cp.wreck) {
          this.vfx.dash(e.x, e.y, cp.ship.angle);
          if (!e.back) {
            this.vfx.familyMuzzle('ram', e.x, e.y, cp.ship.angle, { evo: !!(cp.charge && cp.charge.evolved) });
            this.camera.addKick(-Math.cos(cp.ship.angle), -Math.sin(cp.ship.angle), 1.6);
          }
        }
      } else if (e.type === 'causeTag' && e.source) {
        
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
        
        if (!p.wreck) {
          const sc = Math.min(1.5, 0.55 + (e.damage || 0) / 45);
          const hf = FEEL.hit;
          const dtier = (e.damage || 0) >= 12 ? 2 : (e.damage || 0) >= 6 ? 1 : 0;
          
          const sx = e.sx !== undefined ? e.sx : e.x;
          const sy = e.sy !== undefined ? e.sy : e.y;
          const offX = p.ship.x - sx, offY = p.ship.y - sy;
          const dir = (offX * offX + offY * offY > 16)
            ? Math.atan2(offY, offX)
            : Math.atan2(-(p.ship.vy || 0), -(p.ship.vx || 0));
          this.vfx.shipImpact(p.ship.x, p.ship.y, dir, sc);
          p.ship.hitDir = dir;
          p.ship.hitShake = Math.max(p.ship.hitShake || 0, 0.55 + 0.25 * dtier);
          
          const imp = hf.shipImpulse[dtier] || 0;
          if (imp > 0) {
            const cap = hf.shipImpulseMax;
            p.ship.vx = Math.max(-cap, Math.min(cap, (p.ship.vx || 0) + Math.cos(dir) * imp));
            p.ship.vy = Math.max(-cap, Math.min(cap, (p.ship.vy || 0) + Math.sin(dir) * imp));
          }
        }
        
        
        const wf = CONFIG.weapons.frost;
        const fl = (p.weapons && p.weapons.frost) || 0;
        if (e.damage > 0 && fl > 0 && p.ship.hp > 0) {
          const k = Math.min(0.3, (wf.guard[fl - 1] || 0) + (p.frost && p.frost.evolved ? wf.guardEvo : 0));
          if (k > 0) p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + e.damage * k);
        }
        
        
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
        
        
        if (!p.wreck && p.ship.hp > 0 && this.onboarding && this.onboarding.closeCall(p)) {
          p.ship.hp = Math.max(p.ship.hp, p.ship.maxHp * 0.38);
          p.ship.invincible = Math.max(p.ship.invincible || 0, 1.2);
          p.ship.poison = 0;
          p.ship.shock = 0;
          this.hud.onEvent({ type: 'banner', text: '死里逃生 · 船体只剩一层，先拉满舵撤开', color: '#ff9f7a', long: true });
        }
        
        if (!p.wreck && p.ship.hp > 0) onShipHit(p, this, e);
        
        if (p.ship.hp <= 0 && !p.wreck) p._fatalGap = Math.max(1, Math.round(-p.ship.hp));
      } else if (e.type === 'bossKill') {
        this.bossKilled = true;
        this._bossSeg = 0;
        
        this._bossKillClimax(e);
      } else if (e.type === 'bossSummon') {
        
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
        this._bossSeg = 4;   
        
        const def = this.boss && this.boss.def;
        if (def) {
          e.epithet = def.epithet || '';
          e.cue = def.cue || '';
          e.color = def.color || '';
        }
        this._bossEntrance(e);
        {
          const st = this._storyState();
          const bk = BOSS_ENTRIES[e.bossType] ? e.bossType : st.mapKey;
          const entry = BOSS_ENTRIES[bk];
          if (entry) {
            this._note(`boss_${bk}`);
            st.queue.push({ t: 2.5, card: { title: entry.title, lines: entry.lines } });
          }
        }
        this._bossIntroWas = true; 
        
        const s = this.settings || {};
        const slow = s.reduceShake ? 0 : (s.reduceFx ? 0.08 : 0.22);
        if (slow > 0) this.slowmo = Math.max(this.slowmo || 0, slow);
        if (this.settings && this.settings.vibrate) this.platform.vibrate(s.reduceShake || s.reduceFx ? 'medium' : 'heavy');
      } else if (e.type === 'bossRage') {
        
        this._bossPhase(e);
      } else if (e.type === 'eliteSpawn') {
        
        this._eliteEntry(e.x, e.y, e.affix);
        this.vfx.shock(e.x, e.y, 96, null, 0.5);
        this.vfx.splash(e.x, e.y, 1.0);
      } else if (e.type === 'eliteTell') {
        
        this.vfx.shock(e.x, e.y, e.radius || 72, e.color || null, 0.4);
      } else if (e.type === 'eliteSplit') {
        this.vfx.shock(e.x, e.y, e.radius || 60, e.color || null, 0.45);
      } else if (e.type === 'mineBoom') {
        
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 620) {
          this.camera.addShake(4);
          this.vfx.boom(e.x, e.y, 1.15, e.branch ? 'mineBranch' : 'mine');
        }
      } else if (e.type === 'mineThrow') {
        
        if (p && Math.hypot(e.tx - p.ship.x, e.ty - p.ship.y) < 620) {
          this.vfx.shock(e.tx, e.ty, 34, null, 0.32);
          this.vfx.familyMuzzle('area', e.x, e.y, Math.atan2(e.ty - e.y, e.tx - e.x), { color: '#ffc07a' });
        }
      } else if (e.type === 'ballistaRoot') {
        
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 620) {
          this.vfx.shock(e.x, e.y, 40, null, 0.36);
        }
      } else if (e.type === 'pufferBoom') {
        
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 520) {
          this.camera.addShake(7);
          this._applyHitstop(0.05);
          this.vfx.boom(e.x, e.y, 1.3, 'poison');
        }
      } else if (e.type === 'eelZap') {
        
        this.vfx.zap(e.x2, e.y2, 'electric');
      } else if (e.type === 'poison') {
        
        this.vfx.boom(e.x, e.y, 0.7, 'poison');
        if (e.source === 'elite') {
          p.lastCause = 'elite';
          p.lastKind = 'elite';
          p.lastEliteAffix = e.affix || null;
          if (p.id === 0) { this.lastCause = 'elite'; this.lastEliteAffix = p.lastEliteAffix; }
        }
      } else if (e.type === 'pufferDefuse') {
        
        this.vfx.shock(e.x, e.y, 46, null, 0.4);
      } else if (e.type === 'pierce') {
        
        this.vfx.pierce(e.x, e.y);
      } else if (e.type === 'depthBoom') {
        
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 720) {
          this.camera.addShake(e.evolved ? 6 : 5);
          this._applyHitstop(0.035);
        }
        this.vfx.depthBoom(e.x, e.y, e.radius || 120, !!e.evolved);
        this.vfx.familyMuzzle('area', e.x, e.y, 0, { evo: !!e.evolved, color: '#dff2f4' });
      } else if (e.type === 'netSnag') {
        
        this.vfx.netSnag(e.x, e.y, !!e.evolved, e.count || 1);
        this.vfx.familyMuzzle('control', e.x, e.y, Math.random() * 6.28);
      } else if (e.type === 'oilSpray') {
        
        this.vfx.oilSpray(e.x, e.y, e.angle, e.range, e.half, !!e.evolved);
        this.vfx.familyMuzzle('area', e.x, e.y, e.angle, { evo: !!e.evolved, color: '#d8b06a' });
      } else if (e.type === 'hullmod') {
        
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
          this.vfx.familyMuzzle('area', e.x, e.y, e.angle || 0, { color: '#9fe8ff' });
        }
      } else if (e.type === 'cleaverSlash') {
        
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          if (e.heavy) this.camera.addShake(3.2);
          this.vfx.cleaverSlash(e.x, e.y, e.angle, e.range, e.arc, !!e.heavy, !!e.evolved, !!e.dash);
          this.vfx.familyMuzzle('ram', e.x, e.y, e.angle || 0, { evo: !!e.evolved });
        }
      } else if (e.type === 'tetherBind') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          this.vfx.tetherBind(e.sx, e.sy, e.x, e.y, !!e.evolved);
          this.vfx.familyMuzzle('control', e.x, e.y, Math.atan2(e.y - e.sy, e.x - e.sx));
        }
      } else if (e.type === 'tetherSlam') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          this.vfx.tetherSlam(e.x, e.y, !!e.evolved, !!e.dash);
          this.vfx.familyMuzzle('control', e.x, e.y, 0);
        }
      } else if (e.type === 'ricochetThrow') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          this.vfx.ricochetThrow(e.x, e.y, e.tx, e.ty, !!e.evolved);
          this.vfx.familyMuzzle('chain', e.x, e.y, Math.atan2(e.ty - e.y, e.tx - e.x));
        }
      } else if (e.type === 'ricochetHit') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          this.vfx.ricochetHit(e.x, e.y, !!e.evolved, e.bounce || 0);
          this.vfx.familyMuzzle('chain', e.x, e.y, Math.random() * 6.28);
        }
      } else if (e.type === 'markBurst') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 640) {
          if ((e.depth || 1) >= 2) this.camera.addShake(2.4);
          this.vfx.markBurst(e.x, e.y, e.radius || 80, !!e.evolved);
          this.vfx.familyMuzzle('chain', e.x, e.y, 0);
        }
      } else if (e.type === 'frostLance') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 680) {
          this.vfx.familyMuzzle('harpoon', e.x, e.y, e.angle || 0, { color: '#9fe8ff', evo: !!e.evolved });
          if ((e.hits || 0) > 0) this.camera.addShake(e.evolved ? 1.9 : 1.2);
          if (e.evolved) this.vfx.shock(e.x + Math.cos(e.angle || 0) * e.len * 0.5, e.y + Math.sin(e.angle || 0) * e.len * 0.5, 46, '#9fe8ff', 0.4);
        }
      } else if (e.type === 'steleDrop') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 680) {
          this.vfx.shock(e.x, e.y, (e.radius || 110) * 0.72, '#8fe8ff', 0.45);
          this.vfx.familyMuzzle('control', e.x, e.y, 0);
        }
      } else if (e.type === 'steleSeal') {
        if (p && Math.hypot(e.x - p.ship.x, e.y - p.ship.y) < 680) {
          this.camera.addShake(e.evolved ? 3.0 : 2.2);
          this.vfx.shock(e.x, e.y, (e.radius || 110) * 1.12, '#d8fbff', 0.55);
          this.vfx.familyMuzzle('control', e.x, e.y, 0, { color: '#8fe8ff', evo: !!e.evolved });
        }
      }
      
      this._soundEvent(e);
      if (this.mode && this.mode.onEvent) this.mode.onEvent(e, this);
    }
    
    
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
    
    if (!this.online && !this._openingCard && this.director.time >= 6) {
      // P22-Q04/Q05：0:06 不再额外交付一张“开局补给”牌；首个三选一由自然升级在 0:20–0:25 打开，
      // 0:06 只保留第一局的 1 条操作提示（由 Onboarding 播报）。
      this._openingCard = true;
    }
    let __maxLv = 0;
    for (const p of this.players) if (p.level > __maxLv) __maxLv = p.level;
    this.director.level = __maxLv;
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

    
    if (this.onlineSession && !this.finished) {
      const view = this.onlineSession.getView();
      if (view && view.ended) {
        const win = view.mode === 'coop' ? !!view.teamWin : view.winner === this.onlineSession.selfId;
        this._finishRun(win);
      }
    }
    
    if (!this.finished) {
      
      const timeout = !this.online && !(this.mode && this.mode.noTimeout) && this.director.time >= CONFIG.run.duration;
      if (this.mode.isDefeated(this)) this._finishRun(false);
      else if (timeout) this._finishRun(true);
    }
  }

  
  _soundEvent(e) {
    switch (e.type) {
      case 'kill': this.sound.play('kill'); break;
      case 'hit':
        this.sound.play('hit', { src: e.src, family: e.family, target: e.hitKind, crit: e.crit });
        
        if (e.crit && e.hitKind !== 'elite' && e.hitKind !== 'boss') this.sound.play('kill');
        break;
      case 'charge': this.sound.play('charge', { back: !!e.back }); break;
      case 'shipHit': this.sound.play('hurt', { damage: e.damage }); break;
      case 'xp': this.sound.play('xp'); break;
      case 'item': if (!e.silent) this.sound.play('item'); break;
      case 'evolve': this.sound.play('evolve', { weapon: e.kind, kind: e.kind, branch: e.evoVariant === 'branch' }); break;
      case 'hullmod': this.sound.play('hullmod'); break;
      case 'hullPulse': if (e.kind === 'launch' || e.kind === 'anchor' || e.kind === 'counter') this.sound.play('hullPulse', { kind: e.kind }); break;
      case 'dolphinLaunch': this.sound.play('dolphinLaunch'); break;
      case 'cannon': this.sound.play('cannon', { branch: !!e.branch, heavy: !!e.heavy }); break;
      case 'charge': this.sound.play('charge', { back: !!e.back }); break;
      case 'netSnag': this.sound.play('trawlSnag', { count: e.count, evolved: !!e.evolved }); break;
      case 'depthLaunch': this.sound.play('depthDrop'); break;
      case 'depthBoom': this.sound.play('depthBoom'); break;
      case 'oilSpray': this.sound.play('oil'); break;
      case 'cleaverSlash': this.sound.play('cleaver', { heavy: !!e.heavy, evolved: !!e.evolved }); break;
      case 'tetherBind': this.sound.play('tetherBind'); break;
      case 'tetherSlam': this.sound.play('tetherSlam'); break;
      case 'tetherSnap': this.sound.play('tetherSnap'); break;
      case 'ricochetThrow': this.sound.play('ricochetThrow', { evolved: !!e.evolved }); break;
      case 'ricochetHit': this.sound.play('ricochetHit', { evolved: !!e.evolved }); break;
      case 'markBurst': this.sound.play('markBurst'); break;
      case 'frostLance': this.sound.play('frostLance', { evolved: !!e.evolved, hits: e.hits || 0 }); break;
      case 'steleDrop': this.sound.play('steleDrop', { evolved: !!e.evolved }); break;
      case 'steleSeal': this.sound.play('steleSeal', { evolved: !!e.evolved }); break;
      case 'jumpSlam': this.sound.play('jump'); break;
      case 'lightningCast': this.sound.play('lightningCast'); break;
      case 'vortexCast': this.sound.play('vortexCast'); break;
      case 'frostPulse': this.sound.play('frostPulse'); break;
      case 'tentacleLash': this.sound.play('tentacleLash'); break;
      case 'beaconPulse': this.sound.play('beaconPulse'); break;
      case 'ballistaShot': this.sound.play('ballistaShot', { hunt: !!e.hunt }); break;
      case 'sonicWave': this.sound.play('sonicWave', { evolved: !!e.evolved }); break;
      case 'lanternWave': this.sound.play('lanternWave'); break;
      case 'mineThrow': this.sound.play('mineThrow'); break;
      case 'mineBoom': this.sound.play('mineBoom', { branch: !!e.branch }); break;
      case 'ballistaRoot': this.sound.play('ballistaHit'); break;
      case 'pierce': this.sound.play('ballistaHit'); break;
      case 'pufferBoom': this.sound.play('pufferBoom'); break;
      case 'pufferDefuse': this.sound.play('pufferDefuse'); break;
      case 'eelZap': this.sound.play('eelZap'); break;
      case 'sharkBreach': this.sound.play('sharkBreach'); break;
      case 'rammerRush': this.sound.play('rammerRush'); break;
      case 'rammerCrash': this.sound.play('rammerCrash'); break;
      case 'ultimate': this.sound.play('ultimate'); break;
      case 'eliteSpawn': this.sound.play('eliteSpawn'); break;
      case 'eliteTell': this.sound.play('eliteTell'); break;
      case 'eliteSplit': this.sound.play('eliteSplit'); break;
      case 'bossKill':
        this.sound.play(BOSS_SHOW_SPECS[e.bossType] ? `bossKill_${e.bossType}` : 'bossDead');
        break;
      case 'bossRise':
        this.sound.play(BOSS_SHOW_SPECS[e.bossType] ? `bossRise_${e.bossType}` : 'bossRise');
        break;
      case 'bossRage':
        this.sound.play(BOSS_SHOW_SPECS[e.bossType] ? `bossPhase_${e.bossType}` : 'bossRage');
        break;
      case 'bossSummon': this.sound.play('bossSummon', { bossType: e.bossType }); break;
      case 'bossTelegraph':
        this.sound.play('bossTell', {
          bossType: e.bossType,
          phase: e.phase || ((this.boss && (this.boss.enraged || this.boss.tide)) ? 2 : 1),
          move: e.move || '',
        });
        break;
      case 'bossSweep': this.sound.play('bossSweep', { bossType: e.bossType, move: e.move || '' }); break;
      default: break;
    }
  }

  
  
  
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

  
  _updateEvoPity() {
    const cfg = CONFIG.evolution || {};
    const at = (cfg.pityAt != null ? cfg.pityAt : 80) - 0.05; // 留一帧容差，保证 1:20 前给到保底
    if (!this.director || this.director.time < at) return;
    for (const p of this.players) {
      if (!p || p.wreck || p._evoPityUsed) continue;
      if ((p.level || 1) < 4) continue;
      p._evoPityUsed = true;
      if (this._evolvedCount(p) > 0) continue;
      p._evoPityPending = true;
      this.telemetry.event('run_evo_pity_due', {
        t: +this.director.time.toFixed(2), level: p.level,
        weapons: Object.keys(p.weapons || {}).filter((k) => (p.weapons[k] | 0) > 0),
      });
      this.hud.onEvent({ type: 'banner', text: '1:20 仍未进化 · 下一次升级给一次自选保底', color: '#ffd98e', long: true });
    }
  }

  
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

  
  
  _applyHitstop(sec) {
    if (this.online || !(sec > 0)) return 0;
    const caps = CONFIG.feedback.caps || {};
    const cap = caps.hitstop || 0.11;
    const scale = this.settings ? this.settings.hitstopScale : 1;
    const v = Math.min(cap, sec * scale);
    if (!(v > 0)) return 0;
    
    if (this.hitstop > 0) return 0;
    const w = this._hitstopWin || (this._hitstopWin = { t: 0, used: 0 });
    if (w.t >= 1) { w.t -= 1; w.used = 0; }
    
    const cost = Math.max(v, 1 / 60);
    if (w.used + cost > HITSTOP_BUDGET_PER_SEC) return 0;
    if ((this._hitstopRun || 0) >= 6) return 0;
    w.used += cost;
    this.hitstop = Math.min(cap, Math.max(this.hitstop || 0, v));
    return v;
  }

  
  
  
  _onComboCue(tier) {
    if (!tier) return;
    if (this.sound) this.sound.play(tier.sound);
    if (this.camera) this.camera.addShake(tier.shake || 0);
    if (tier.hitstop) this._applyHitstop(tier.hitstop);
    if (this.settings.vibrate && this.platform && this.platform.vibrate && tier.vibrate) {
      this.platform.vibrate(tier.vibrate);
    }
  }

  _hitTargetKind(e) {
    if (e.hitKind) return e.hitKind;
    if (e.type === 'kill') return e.kind === 'elite' || e.kind === 'boss' || e.kind === 'eliteBounty' ? (e.kind === 'eliteBounty' ? 'elite' : e.kind) : '';
    if (e.boss) return 'boss';
    if (e.kind === 'boss') return 'boss';
    if (e.kind === 'elite') return 'elite';
    const b = this.boss;
    if (b && b.active && !b.killed) {
      const r = (b.radius || 64) + 42;
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 <= r * r) return 'boss';
    }
    const fs = this.fishSchool && this.fishSchool.fishes;
    if (fs) {
      for (let i = 0; i < fs.length; i++) {
        const f = fs[i];
        if (!f || f.dead || f.kind !== 'elite') continue;
        const r = (f.radius || 28) + 26;
        if ((e.x - f.x) ** 2 + (e.y - f.y) ** 2 <= r * r) return 'elite';
      }
    }
    return '';
  }

  _applyHitFeel(e) {
    const hf = FEEL.hit;
    const caps = CONFIG.feedback.caps || {};
    const dmg = e.damage || 0;
    let tier = dmg >= 70 ? 2 : dmg >= 30 ? 1 : 0;
    const targetKind = this._hitTargetKind(e);
    if (targetKind) e.hitKind = targetKind;
    const heavyTarget = targetKind === 'elite' || targetKind === 'boss';
    
    if (e.type === 'hit' && e.miss) {
      this.vfx.miss(e.x, e.y);
      return;
    }
    
    if (!e.src) e.src = 'ram';
    const prof = hitProfile(e.src);
    const fam = WEAPON_FAMILIES[prof.family] || WEAPON_FAMILIES.area;
    e.family = prof.family;
    e.fxKind = targetKind || e.kind;
    const angle = this._vfxAngle(e);
    
    e.crit = !!(e.crit || (tier === 2 && e.src !== 'ram') || (e.type === 'kill' && e.kind === 'elite'));
    this.vfx.hit(e, tier, angle, prof);
    
    
    {
      const heavyLayer = prof.layer === 'heavy' || heavyTarget;
      let stop = tier === 2 ? hf.heavyStop : tier === 1 ? hf.midStop : hf.lightStop;
      let lock = 0;
      if (prof.layer === 'light' && tier === 0 && e.type !== 'kill' && !e.crit) stop = 0;
      if (prof.family === 'ram' && stop > 0) stop *= 1.18;
      if (heavyTarget && stop > 0) stop *= 1.15;
      if (tier === 0 && stop > 0) {
        if (this._lightStopCd > 0) stop = 0;
        else this._lightStopCd = hf.lightCd;
      }
      if (e.type === 'kill') stop += hf.killExtra;
      if (e.crit) stop += hf.critExtra;
      stop = Math.min(stop, hf.maxStop);
      if (stop > 0 && !(this._hitstopLock > 0)) {
        const applied = this._applyHitstop(stop);
        if (applied > 0) {
          
          lock = tier === 2 ? FEEDBACK_TIERS.stop.heavyLock : tier === 1 ? FEEDBACK_TIERS.stop.midLock : 0;
          if (lock > 0 && heavyLayer) this._hitstopLock = lock;
        }
      }
    }
    
    
    const shakeBase = tier === 2 ? hf.heavyShake : tier === 1 ? hf.midShake : 0;
    let shake = 0;
    if (shakeBase > 0) shake = shakeBase * (prof.shake == null ? 1 : prof.shake) * (fam.shake || 1);
    if (prof.layer === 'light' && tier < 2 && !e.crit && e.type !== 'kill' && !heavyTarget) shake = 0;
    if (heavyTarget && tier < 1) shake = Math.max(shake, 0.9);
    if (targetKind === 'boss') shake *= 1.3;
    else if (targetKind === 'elite') shake *= 1.18;
    shake = Math.min(caps.hitShake || 6.5, shake);
    if (this.camera) {
      if (shake > 0) this.camera.addShake(shake);
      if (tier >= 1 && angle != null) {
        const kick = (prof.kick || 0) * (tier === 2 ? 1.25 : 0.7) * (prof.family === 'ram' ? 1.5 : 1);
        if (kick > 0) this.camera.addKick(Math.cos(angle), Math.sin(angle), kick);
        if ((tier === 2 || targetKind === 'boss') && prof.punch) this.camera.punch(prof.punch);
      }
    }
    
    if (this.settings.vibrate && (tier >= 1 || heavyTarget)) {
      this.platform.vibrate(targetKind === 'boss' || tier >= 2 ? 'medium' : 'light');
    }
    
    if (e.type !== 'kill') this._knockFish(e, tier, hf, prof);
  }

  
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
    const famKey = prof && prof.family;
    const famK = famKey === 'ram' ? 2.0 : famKey === 'broadside' ? 1.25 : famKey === 'chain' ? 0.85 : 1;
    const heavyK = tier === 2 || e.crit ? 1.35 : 1;
    const k = Math.min(caps.knock || 42, kBase * kProf * famK * heavyK) * knockScale;
    best.x += (ax / d) * k;
    best.y += (ay / d) * k;
    best.scared = Math.max(best.scared || 0, CONFIG.feedback.hitScare[tier] || 0);
    if (k >= 8) {
      const kx = best.x - (ax / d) * k * 0.5, ky = best.y - (ay / d) * k * 0.5;
      this.vfx._ring(kx, ky, 3, 16 + k * 0.6, 0.22, 0, 1.4, 0.34, Math.random() * 9);
      if (this.vfx.quality > 0) {
        this.vfx._foam(kx, ky, Math.atan2(ay, ax) + (Math.random() - 0.5) * 1.2,
          28 + k, 0.24 + Math.random() * 0.14, 1.4 + Math.random() * 1.4, '#dcefec');
      }
    }
    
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

  
  
  _finishRun(win) {
    if (this.finished) return;
    this.finished = true;
    this.paused = false;
    this._bossTrans = null;
    this._bossIntroWas = false;
    
    if (this.levelup) this.levelup.close();
    this.fx.clear();
    this.vfx.clear();
    
    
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
    ) + (this._bonusRelics || 0);
    const wreck = this.players.find((p) => p.wreck);
    
    const causePlayer = wreck || (this.players.length === 1 ? this.players[0] : null);
    const causeSource = causePlayer?.lastCause || this.lastCause;
    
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
    
    let deathTip = TIPS[causeKey] || '';
    if (causeKey === 'boss' && bossMove) {
      const mv = bossMoveMeta(bossType, bossMove);
      deathTip = `${mv.name}：${mv.tip}`;
    } else if (causeKey === 'elite' && eliteAffix && CONFIG.fish.affixes[eliteAffix] && CONFIG.fish.affixes[eliteAffix].tip) {
      deathTip = `${eliteAffixName}精英：${CONFIG.fish.affixes[eliteAffix].tip}`;
    }
    
    const failedP = wreck || this.players[0];
    const nearMiss = (!win && !this.online && failedP) ? {
      hpGap: Number.isFinite(failedP._fatalGap) ? failedP._fatalGap : null,
      evoGap: this._evolutionGap(failedP),
      evolved: evolvedCount,
      firstEvoAt: this._firstEvoAt,
    } : null;
    const nextTip = nearMiss ? this._nextRunTip(causeKey, nearMiss) : (win ? this._winNextTip() : '');
    const narrative = this._runNarrative(win, cause);
    {
      const st = this._storyState();
      if (win) this._note(`win_${st.style}`);
      const log = (this.runEvents && this.runEvents._chainLog) || [];
      for (const it of log) {
        if (it && it.kind === 'lanternFleet' && it.done) this._note('ev_lantern');
        if (it && it.kind === 'whaleFall' && it.done) this._note('ev_whale');
      }
      if (log.length) this._note('map_chains');
    }
    
    if (!this.online && !this._dailyNoted && this.daily) {
      this._dailyNoted = true;
      this.daily.noteRunEnd({ kills: this.director.totalKills, evolutions: evolvedCount });
    }
    
    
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
      shipId: (this.players[0] && this.players[0].ship && this.players[0].ship.shipId) || 'sail',
      shipRuleLine: this._shipRuleLine(this.players[0]),
      doubled: false,
      canRevive: !win && this.players.length === 1 && !this.online,
      comboBest, comboRuns: 0, dpsCurve, dpsPeak,
      luck: { ...(this._luck || {}) },
    };
    
    if (this.platform.hasRecorder()) this.platform.stopRecording();
    
    if (typeof this._onPendingReady === 'function') this._onPendingReady();
    
    const resDur = transitionDuration('result', this.settings && this.settings.reduceMotion);
    this.result.appearDur = resDur;
    this.result.colorblind = !!(this.settings && this.settings.colorblind);
    this._logTransition('result', resDur);
    this.result.open(this._resultStats());
    
    if (this.result.codexNew > 0) this._queueSfx('item', 0.9);
    
    this.sound.play(win ? 'victory' : 'defeat');
    this.scene = 'result';
    this.input.enabled = false;
    this.input.reset();
  }

  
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
    
    this.result.flashNotice(ok ? '已发起分享' : '分享未完成 · 可稍后重试');
  }

  _shareRecord() {
    if (this.platform.shareVideo('我的深海高光')) {
      this.result.flashNotice('已发起高光分享');
      return;
    }
    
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
        const out = [];
        for (const k of EVO_STATES) {
          if (!q[k] || !q[k].evolved) continue;
          const wKey = k === 'cannon' ? 'broadside' : k;
          const list = EVO_BY_WEAPON[wKey] || [];
          const wantBranch = q[k].variant === 'branch';
          const evo = list.find((x) => !!x.branch === wantBranch) || list[0];
          if (!evo) continue;
          out.push({
            id: evo.icon || `evo_${wKey}${wantBranch ? '_branch' : ''}`,
            weapon: wKey,
            name: evo.name,
            base: (CONFIG.weapons[wKey] || {}).name || wKey,
            passive: (CONFIG.weapons[evo.passive] || {}).name || evo.passive,
          });
        }
        return out;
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
      shipId: p.shipId || '',
      shipRuleLine: p.shipRuleLine || '',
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
      
      daily: this.daily ? this.daily.summary() : null,
      lb,
    };
    if (pvpInfo && pv) {
      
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

  
  _settleRun() {
    const p = this._pending;
    if (!p) return null;
    this._pending = null;
    this.meta.addRelics(p.relics);
    
    const _p0 = this.players[0] || {};
    const _wpNames = Object.keys(_p0.weapons || {}).filter((k) => (_p0.weapons[k] | 0) > 0)
      .map((k) => (CONFIG.weapons[k] && CONFIG.weapons[k].name) || k).slice(0, 4);
    const _evNames = this._evolveNames ? this._evolveNames(_p0) : [];
    Career.record({
      win: p.win, kills: p.kills, score: p.score, time: p.time,
      causeKey: p.causeKey, bossKills: p.bossKills,
      comboBest: p.comboBest || 0, dpsPeak: p.dpsPeak || 0,
      ship: p.shipId || (_p0.ship && _p0.ship.shipId) || '', weapons: _wpNames, evos: _evNames,
      relics: p.relics | 0, event: (p.narrative && p.narrative.name) || (p.spectacle && p.spectacle.name) || '',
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

  
  _pollResultNotice() {
    const n = this.result ? this.result.notice : '';
    if (n === this._lastResultNotice) return;
    this._lastResultNotice = n;
    if (n && n.indexOf('成就达成') === 0) this._queueSfx('levelup', 0.05);
  }

  
  _doubleRelics() {
    const p = this._pending;
    if (!p || p.doubled) return;
    if (!this.ads.available) {
      this.hud.onEvent({ type: 'banner', text: '遗物翻倍暂不可用', color: '#ff9a82' });
      return;
    }
    this.ads.show().then((ok) => {
      if (!ok || !this._pending) return;
      this._pending.doubled = true;
      this._pending.relics *= 2;
      
      if (this._onPendingChanged) this._onPendingChanged();
      this.result.refresh(this._resultStats());
      if (this.sound) this.sound.play('item');
    });
  }

  
  _reviveByAd() {
    if (!this._pending) return;
    if (!this.ads.available) {
      
      this.result.flashNotice(this.ads.configured ? '广告加载失败 · 暂不可用' : '广告暂不可用 · 稍后再试');
      return;
    }
    this.ads.show().then((ok) => {
      if (!ok || !this._pending) return;
      this._revive();
    });
  }

  _revive() {
    this._pending = null; 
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

  
  
  // ── P22-Q01 本地验收性能采样（默认关闭；?perf=1 或显式 perfSampleStart 才开启）──
  perfSampleStart(opts = {}) {
    this._p22q = {
      on: true, t0: _nowMs(), lastTs: 0, frames: 0,
      expectedMs: Number(opts.expectedMs) || 16.67,
      intervals: [], updateMs: [], renderMs: [],
      long33: 0, long50: 0, dropped: 0, marks: [], pending: [], spikes: [],
    };
    return true;
  }

  perfSampleStop() {
    const p = this._p22q;
    if (!p) return null;
    p.on = false;
    const q = (arr, k) => {
      if (!arr.length) return 0;
      const a = arr.slice().sort((x, y) => x - y);
      return +a[Math.min(a.length - 1, Math.floor(a.length * k))].toFixed(2);
    };
    const stats = (arr) => ({
      p50: q(arr, 0.5), p95: q(arr, 0.95), p99: q(arr, 0.99), max: q(arr, 1),
      over33: arr.filter((v) => v > 33).length,
    });
    return {
      frames: p.frames,
      durationMs: +(_nowMs() - p.t0).toFixed(0),
      rAF: {
        expectedMs: p.expectedMs,
        p50: q(p.intervals, 0.5), p95: q(p.intervals, 0.95), p99: q(p.intervals, 0.99), max: q(p.intervals, 1),
        over33: p.long33, over50: p.long50, dropped: p.dropped,
      },
      updateMs: stats(p.updateMs),
      renderMs: stats(p.renderMs),
      marks: p.marks.slice(),
      pending: p.pending.length,
      spikes: p.spikes.slice(),
    };
  }

  perfSampleMark(kind, extra = null) {
    const p = this._p22q;
    if (!p || !p.on) return;
    const pl = this.players && this.players[0];
    p.pending.push({
      kind, t: _nowMs(), frame: p.frames, extra,
      dash: pl && pl.actions ? pl.actions.stats.dash : 0,
      charge: pl && pl.actions ? pl.actions.stats.chargeShots : 0,
      chargeStarted: pl && pl.actions ? (pl.actions.stats.chargeStarted || 0) : 0,
      charging: !!(pl && pl.actions && pl.actions.charging),
      casts: this._skillCasts || 0,
      x: pl && pl.ship ? pl.ship.x : 0, y: pl && pl.ship ? pl.ship.y : 0,
    });
    if (p.pending.length > 64) p.pending.shift();
  }

  _perfResolveMarks(now) {
    const p = this._p22q;
    if (!p || !p.on || !p.pending.length) return;
    const pl = this.players && this.players[0];
    for (let i = p.pending.length - 1; i >= 0; i--) {
      const m = p.pending[i];
      let ok = false;
      if (m.kind === 'dash') ok = !!(pl && pl.actions && pl.actions.stats.dash > m.dash);
      else if (m.kind === 'skill') ok = (this._skillCasts || 0) > m.casts;
      else if (m.kind === 'charge') {
        ok = !!(pl && pl.actions && (pl.actions.stats.chargeShots > m.charge
          || (!m.charging && pl.actions.charging)
          || (pl.actions.stats.chargeStarted || 0) > (m.chargeStarted || 0)));
      } else if (m.kind === 'move') {
        ok = !!(pl && pl.ship && Math.hypot(pl.ship.x - m.x, pl.ship.y - m.y) > 0.15);
      }
      const age = now - m.t;
      if (ok) {
        p.marks.push({
          kind: m.kind, frames: p.frames - m.frame, ms: +age.toFixed(2), extra: m.extra,
        });
        p.pending.splice(i, 1);
      } else if (p.frames - m.frame > 90 || age > 2000) {
        p.marks.push({ kind: m.kind, frames: -1, ms: +age.toFixed(2), timeout: true, extra: m.extra });
        p.pending.splice(i, 1);
      }
    }
  }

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

  
  
  
  
  _drawFriendlyZone(ctx, x, y, r, t, opts = {}) {
    if (!(r > 0)) return;
    const k = opts.alpha === undefined ? 1 : opts.alpha;
    if (k <= 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + (opts.phase || 0));
    const bright = '#F6D79C';
    const amber = '#E8B36A';
    ctx.save();
    ctx.globalAlpha = k;
    
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = tokAlpha(C.inkWash, 0.22);
    ctx.fill();
    ctx.fillStyle = `rgba(246,215,156,${(0.075 + 0.035 * pulse).toFixed(3)})`;
    ctx.fill();
    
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
    
    for (const rr of [r * 0.62, r * 0.36]) {
      ctx.strokeStyle = `rgba(246,215,156,${0.34 + 0.2 * pulse})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
    }
    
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

  
  _renderPlayerFriendlyZones(ctx, cam) {
    if (!this.players || this.online) return;
    const t = this.sea ? this.sea.time : 0;
    for (const p of this.players) {
      if (!p || p.wreck) continue;
      
      const mines = p.mine && p.mine.mines ? p.mine.mines : null;
      if (mines) {
        for (const m of mines) {
          if (!(m.age >= m.arm)) continue;
          const mx = m.x - cam.x, my = m.y - cam.y;
          if (mx < -m.r || mx > cam.viewW + m.r || my < -m.r || my > cam.viewH + m.r) continue;
          this._drawFriendlyZone(ctx, mx, my, m.r * 0.55, t, { alpha: 0.96, phase: m.seed, tickW: 1.8 });
        }
      }
      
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
    
    const jr = (CONFIG.joystick.radius || 68) + (CONFIG.joystick.knobRadius || 30) + 14;
    if (this.input && this.input.channels) {
      for (const ch of this.input.channels) {
        if (ch && ch.active) {
          avoid.push({
            type: 'circle', x: ch.originX, y: ch.originY, r: jr, tag: 'joystick',
            
            reportShapes: [
              { type: 'circle', x: ch.originX, y: ch.originY, r: CONFIG.joystick.radius || 68 },
              { type: 'circle', x: ch.knobX, y: ch.knobY, r: CONFIG.joystick.knobRadius || 30 },
            ],
          });
        }
      }
    }
    
    if (this.players) {
      for (const s of this.itemSlots(sw)) {
        const p = this.players[s.playerId];
        if (p && p.items && p.items.length) {
          avoid.push({ type: 'rect', x: s.x - 4, y: s.y - 16, w: s.w + 8, h: s.h + 20, tag: 'other' });
        }
      }
    }
    
    for (const s of this._bossWarningObstacles(cam)) avoid.push(s);
    return avoid;
  }

  _captureLvSnap(ui, key) {
    try {
      const lowRes = this.renderScale < 1 && !!this.worldCtx;
      const src = lowRes && this.worldCanvas ? this.worldCanvas : this.canvas;
      const w = Math.max(1, src.width || Math.floor(this.viewW * this.dpr));
      const h = Math.max(1, src.height || Math.floor(this.viewH * this.dpr));
      let cv = this._lvSnap;
      if (!cv) {
        if (typeof tt !== 'undefined' && tt.createCanvas) cv = tt.createCanvas();
        else if (typeof document !== 'undefined') cv = document.createElement('canvas');
        if (!cv) return;
        this._lvSnap = cv;
      }
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const g = cv.getContext('2d');
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.drawImage(src, 0, 0, w, h);
      this._lvSnapKey = key;
      this._lvSnapState = 'active';
    } catch (e) {
      this._lvSnapState = 'idle';
      this._lvSnapErr = String(e && e.message || e);
    }
  }

  _readabilityThreats(cam) {
    const list = [];
    const fs = this.fishSchool;
    if (fs && fs.fishes) {
      for (const f of fs.fishes) {
        if (!f || f.dead) continue;
        const charging = (f.tel || 0) > 0.08 || f.mode === 'windup' || (f.rushWindup || 0) > 0
          || (f.zapCharge || 0) > 0 || (f.lureCharge || 0) > 0 || (f.inkCharge || 0) > 0
          || (f.summonCharge || 0) > 0 || (f.siphonCharge || 0) > 0 || (f.empowerCharge || 0) > 0
          || (f.affixCharge || 0) > 0 || (f.wardenCharge || 0) > 0 || (f.bulwarkCharge || 0) > 0
          || (f.reaverCharge || 0) > 0 || (f.hookCharge || 0) > 0 || (f.venomCharge || 0) > 0
          || (f.sniperCharge || 0) > 0 || (f.trapCharge || 0) > 0;
        if (charging) {
          let label = '来袭';
          if (f.kind === 'elite' && f.affix) {
            const a = (CONFIG.fish.affixes || {})[f.affix];
            label = `精英·${a ? a.name : '鲈'}`;
          } else if (f.kind === 'eel') label = '电鳗蓄电';
          else if (f.kind === 'puffer') label = '河豚引爆';
          else if (f.kind === 'rammer') label = '裂礁冲刺';
          else if (f.kind === 'angler') label = '诱灯/墨袭';
          else if (f.kind === 'swift') label = '梭鱼突刺';
          else if (f.kind === 'siphon') label = '潮喷蓄力';
          else if (f.kind === 'herald') label = '鸣潮强化';
          let r = (f.radius || 14) * 2.3;
          if (f.kind === 'puffer' && CONFIG.fish.kinds.puffer && CONFIG.fish.kinds.puffer.puff) {
            r = Math.max(r, CONFIG.fish.kinds.puffer.puff.radius * 0.82);
          } else if (f.kind === 'elite') r = Math.max(r, 56);
          list.push({
            kind: 'fish', x: f.x, y: f.y, r, label, tel: Math.min(1, f.tel || 0.4),
            color: f.kind === 'elite' ? '#FFE08A' : SEMANTICS.danger.color, elite: f.kind === 'elite',
          });
        }
        if ((f.spawnTell || 0) > 0 && f.spawnTell <= 1.1) {
          list.push({
            kind: 'spawn', x: f.x, y: f.y, r: 26, label: f.elite ? '精英来袭' : '来袭',
            tel: 1 - f.spawnTell / 1.1, color: '#FFE08A', edgeOnly: true,
          });
        }
      }
    }
    const b = this.boss;
    if (b && b.active && !b.killed && b.state !== 'dead' && b.state !== 'leave' && b.state === 'telegraph') {
      const meta = (b.def && b.def.moves && b.def.moves[b.attack]) || {};
      list.push({
        kind: 'boss', x: b.x, y: b.y, r: 120,
        label: `${b.name || '巨兽'}·${meta.name || b.attack || '攻击'}`,
        tel: Math.min(1, 1 - (b.timer || 0) / Math.max(0.01, b.telegraphDur || 1)),
        color: (b.def && b.def.color) || SEMANTICS.bossWarn.color, boss: true,
      });
    }
    return list;
  }

  _renderThreatMarkers(ctx, cam) {
    const list = this._readabilityThreats(cam);
    if (!list.length) return;
    const t = this.sea ? this.sea.time : 0;
    const vw = cam.viewW || this.viewW, vh = cam.viewH || this.viewH;
    let drawn = 0;
    for (const th of list) {
      if (th.kind !== 'fish') continue;
      const x = th.x - cam.x, y = th.y - cam.y;
      if (x < -80 || x > vw + 80 || y < -80 || y > vh + 80) continue;
      if (drawn >= 12) break;
      drawn++;
      drawThreatWarning(ctx, x, y, th.r, t, {
        color: th.elite ? '#FFE08A' : SEMANTICS.danger.color,
        alpha: th.elite ? 0.9 : 0.72,
      });
    }
  }

  _renderEdgeCues(ctx, cam, w, h) {
    const list = this._readabilityThreats(cam);
    if (!list.length) return;
    const zoom = (cam.zoom || 1);
    const margin = 24;
    const buckets = new Map();
    for (const th of list) {
      if (th.boss) continue;
      if (th.kind === 'fish' && !th.elite && th.tel < 0.2) continue;
      const sx = (th.x - cam.x) * zoom;
      const sy = (th.y - cam.y) * zoom;
      if (sx > margin && sx < w - margin && sy > margin && sy < h - margin) continue;
      const ang = Math.atan2(sy - h / 2, sx - w / 2);
      const key = Math.round(ang * 3);
      const prev = buckets.get(key);
      if (!prev || th.elite) buckets.set(key, { ...th, ang });
    }
    let n = 0;
    for (const th of buckets.values()) {
      if (n >= 6) break;
      n++;
      const cx = w / 2, cy = h / 2;
      const ax = Math.abs(Math.cos(th.ang)), ay = Math.abs(Math.sin(th.ang));
      const tx = ax > 1e-4 ? ((w / 2 - margin) / ax) : 1e9;
      const ty = ay > 1e-4 ? ((h / 2 - margin) / ay) : 1e9;
      const dist = Math.min(tx, ty);
      const ex = Math.max(margin, Math.min(w - margin, cx + Math.cos(th.ang) * dist));
      const ey = Math.max(margin, Math.min(h - margin, cy + Math.sin(th.ang) * dist));
      drawOffscreenCue(ctx, ex, ey, th.ang, { color: th.color, t: this.sea ? this.sea.time : 0 });
      ctx.save();
      ctx.font = `bold ${w < 560 ? 9 : 10}px ${theme().font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = Math.min(w * 0.42, ctx.measureText(th.label).width + 16);
      const lx = Math.max(margin + tw / 2, Math.min(w - margin - tw / 2, ex - Math.cos(th.ang) * 28));
      const ly = Math.max(margin + 10, Math.min(h - margin - 10, ey - Math.sin(th.ang) * 28));
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = tokAlpha(C.inkWash, 0.82);
      ctx.fillRect(lx - tw / 2, ly - 8, tw, 16);
      ctx.strokeStyle = th.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(lx - tw / 2 + 0.5, ly - 7.5, tw - 1, 15);
      ctx.fillStyle = C.bone;
      ctx.fillText(th.label, lx, ly + 1, tw - 8);
      ctx.restore();
    }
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

    
    if (this.scene === 'menu') {
      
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

    
    const baseX = cam.x, baseY = cam.y;
    cam.x += cam.kickX || 0;
    cam.y += cam.kickY || 0;
    if (cam.shake > 0.2) {
      cam.x += (Math.random() - 0.5) * cam.shake;
      cam.y += (Math.random() - 0.5) * cam.shake;
    }

    let _t0 = Date.now();
    let _t1 = _t0;
    let _t2 = _t0;
    const lvActiveNow = !!(this.scene === 'game' && this.levelup && this.levelup.active);
    const lvSnapKey = `${this.viewW}x${this.viewH}x${this.dpr}x${this.renderScale}`;
    if (!lvActiveNow) this._lvSnapState = 'idle';
    const lvReusing = lvActiveNow && this._lvSnapState === 'active' && this._lvSnap && this._lvSnapKey === lvSnapKey;
    const lvCapturing = lvActiveNow && !lvReusing;


    worldLayer: {
    if (lvReusing) {
      ui.save();
      ui.drawImage(this._lvSnap, 0, 0, this.viewW, this.viewH);
      ui.restore();
      ctx = ui;
      break worldLayer;
    }
    if (this._seaFallback) {
      this._renderSea2D(ctx, cam, this.sea);
    } else {
      this.seaGL.render(cam, this.sea, this.ship);
      ctx.drawImage(this.glCanvas, 0, 0, this.viewW, this.viewH);
    }
    this._profMark('sea');
    this._profMark('composite');
    
    this._renderWaterDapple(ctx);
    this._renderGodRays(ctx);
    _t1 = Date.now();
    
    const cineZoom = this._cine && this._cine.zoom
      ? Math.sin(Math.min(1, this._cine.t / Math.max(0.01, this._cine.dur)) * Math.PI) * this._cine.zoom
      : 0;
    const zoom = (cam.zoom || 1) * (1 + (cam.punchK || 0)) * (1 + cineZoom);
    ctx.save();
    if (zoom !== 1) ctx.scale(zoom, zoom);
    
    
    renderBiomeWater(ctx, cam, this.mapGen.map, this._biome, this.sea.time, this.renderTier);
    this._renderMapSeal(ctx, cam);
    this._renderInkWaves(ctx, cam);

    
    this._renderFog(ctx, cam);
    
    this._renderCurrents(ctx, cam);
    
    this._renderTrench(ctx, cam);
    
    this._renderMarineSnow(ctx, cam);
    
    this._renderRideCue(ctx, cam);
    
    if (this.spectacle && !this.online) this.spectacle.render(ctx, cam, this.sea.time, 'under');

    
    this.seaLife.render(ctx, cam, this.viewW, this.viewH);
    this.shark.renderUnder(ctx, cam, this.sea, this.images);

    
    this.shark.renderOver(ctx, cam);
    this._profMark('sea');
    _t2 = Date.now();

    
    this._renderChest(ctx, cam);
    this._drawItemNodes(ctx, cam);
    
    if (this.runEvents) this.runEvents.render(ctx, cam, this.sea.time);

    
    this._renderLandmarks(ctx, cam, 'under');

    
    this._renderRocks(ctx, cam);
    this._renderLandmarks(ctx, cam, 'over');
    
    if (this.boss) this.boss.renderUnder(ctx, cam, this.sea, this.images);
    if (this.contractBoard && this.contractBoard.render) this.contractBoard.render(ctx, cam, this.sea.time);
    this._renderGulls(ctx, cam);
    
    this._renderSceneMood(ctx, cam, this.sea.time);

    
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

    
    for (const p of this.players) {
      if (!this.online && !p.wreck) p.lantern.render(ctx, cam);
    }
    this._drawItemNodes(ctx, cam);
    this._renderOrbs(ctx, cam);
    this._renderVortex(ctx, cam);
    for (const p of this.players) {
      if (!this.online && !p.wreck) p.whirlpool.render(ctx, cam);
    }
    
    statusSystem.renderGround(ctx, cam);
    renderShipRules(ctx, cam, this);
    renderHullMods(ctx, cam, this);
    this._renderItemFields(ctx, cam);
    this._renderEliteFx(ctx, cam, 'entry');
    
    
    statusSystem.renderFx(ctx, cam, this.players[0] ? this.players[0].ship : null);
    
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
        p.frostlance.render(ctx, cam);
        p.tidestele.render(ctx, cam);
      }
    }
    this.fx.render(ctx, cam);
    
    this.vfx.render(ctx, cam);
    
    renderBossStageFx(ctx, cam, this);
    this._renderPickupFx(ctx, cam);
    
    this.fishSchool.render(ctx, cam, this.sea, this.images);
    
    this._renderThreatMarkers(ctx, cam);
    this._renderFishStatus(ctx, cam);
    
    if (this.spectacle && !this.online) this.spectacle.render(ctx, cam, this.sea.time, 'over');
    this._renderEliteFx(ctx, cam, 'kill');
    
    if (this.players.some((p) => p.buffs.sonar > 0)) this._renderSonar(ctx, cam);
    
    // 事件选项浮在鱼群 / 武器特效之上，避免被灯域、碑圈、贯穿线盖住，仍在 HUD 之下
    if (this.runEvents && this.runEvents.renderOver) this.runEvents.renderOver(ctx, cam, this.sea.time);
    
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
    
    
    for (const p of this.players) {
      if (p.wreck || !(p.ship.airborne > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const r = CONFIG.sea.jump.radius;
      const t = this.sea.time;
      this._drawFriendlyZone(ctx, sx, sy, r, t, {
        alpha: 0.76 + 0.1 * Math.sin(t * 6), phase: p.id * 1.3, tickW: 1.7,
      });
    }
    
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
    
    for (const p of this.players) {
      if (p.wreck) continue;
      const hasGuard = (p.weapons && (p.weapons.frost || 0) > 0);
      if (!hasGuard) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      ctx.save();
      drawShieldRing(ctx, sx, sy, 37, t * 0.5, { alpha: 0.72, color: SEMANTICS.shield.color });
      ctx.restore();
    }
    
    for (const p of this.players) {
      if (p.wreck || !(p.buffs.raft > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      const k = Math.min(1, p.buffs.raft / CONFIG.items.raft.time);
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.7 + i / 3) % 1;
        const xx = sx + Math.sin(t * 2 + i * 2.1) * 21;
        const yy = sy + 22 - ph * 52;
        ctx.globalAlpha = (1 - ph) * 0.85 * (0.45 + k * 0.55);
        drawHealPlus(ctx, xx, yy, t + i, 0.85, SEMANTICS.heal.color);
      }
      ctx.restore();
    }
    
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
    
    if (this.players.some((p) => p.buffs.recon > 0)) this._drawReconPulse(ctx, cam);
    
    for (const p of this.players) {
      if (p.wreck || !(p.ship.invincible > 0)) continue;
      const sx = p.ship.x - cam.x, sy = p.ship.y - cam.y;
      const t = this.sea.time;
      const rr = 34 + Math.sin(t * 5) * 3;
      const blink = 0.55 + 0.45 * (Math.sin(t * 22) > 0 ? 1 : 0.25);
      ctx.save();
      
      ctx.globalAlpha = blink * 0.85;
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = blink * 0.5;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 26;
      ctx.beginPath(); ctx.arc(sx, sy, rr - 5, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      
      ctx.globalAlpha = blink * 0.92;
      ctx.strokeStyle = '#dff2ff';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a0 = t * 1.6 + i * Math.PI / 2;
        ctx.beginPath(); ctx.arc(sx, sy, rr + 4, a0, a0 + 0.7); ctx.stroke();
      }
      ctx.fillStyle = '#e8f0ff';
      drawShieldRing(ctx, sx, sy, rr, t, { alpha: 0.88, color: SEMANTICS.shield.color });
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = SEMANTICS.shield.accent;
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

    
    this._renderStorm(ctx, cam);

    
    for (const p of this.players) {
      if (p.wreck) continue;
      const psx = p.ship.x - cam.x, psy = p.ship.y - cam.y;
      const pr = p.ship.radius || 20;
      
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
      
      const cloaked = p.buffs.cloak > 0;
      if (cloaked) { ctx.save(); ctx.globalAlpha = 0.42; }
      p.ship.render(ctx, cam, this.sea.time, this.images, p);
      if (cloaked) ctx.restore();
    }

    
    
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
    
    if (this.boss) this.boss.renderOver(ctx, cam);
    for (const p of this.players) {
      if (!this.online) p.cannon.render(ctx, cam);
    }

    ctx.restore();
    this._profMark('entity');

    
    if (lowRes) {
      ui.drawImage(this.worldCanvas, 0, 0, this.viewW, this.viewH);
      ctx = ui;
    }
    } // end worldLayer
    if (lvCapturing) this._captureLvSnap(ui, lvSnapKey);

    
    if (this.postfx) {
      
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
    if (this._cine && this._cine.tint) {
      const c = this._cine;
      const k = Math.min(1, c.t / Math.max(0.01, c.dur));
      const a = Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5) * (1 - k) * 0.16;
      if (a > 0.004) {
        ui.save();
        const g = ui.createRadialGradient(this.viewW / 2, this.viewH / 2, Math.min(this.viewW, this.viewH) * 0.24,
          this.viewW / 2, this.viewH / 2, Math.max(this.viewW, this.viewH) * 0.72);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.72, tokAlpha(c.tint, a * 0.6));
        g.addColorStop(1, tokAlpha(c.tint, a));
        ui.fillStyle = g;
        ui.fillRect(0, 0, this.viewW, this.viewH);
        ui.restore();
      }
    }
    if (this.scene !== 'result') {
      this._renderEdgeCues(ui, { x: baseX, y: baseY, zoom: cam.zoom, viewW: this.viewW, viewH: this.viewH }, this.viewW, this.viewH);
    }

    
    if (this.spectacle && !this.online && this.scene !== 'result') {
      this.spectacle.renderScreen(ctx, this.viewW, this.viewH, this.sea.time);
    }
    
    
    const lvLayer = !!(this.levelup && (this.levelup.active || this.levelup.isFading()));
    if (lvLayer) {
      if (this.settings) {
        this.levelup.colorblind = !!this.settings.colorblind;
        this.levelup.reduceMotion = !!this.settings.reduceMotion;
      }
      this.levelup.dpr = this.dpr || 1;
      this.levelup.renderBackdrop(ctx);
      if (this.boss && this.boss.active) {
        const bz = (cam.zoom || 1) * (1 + (cam.punchK || 0));
        ctx.save();
        if (bz !== 1) ctx.scale(bz, bz);
        this.boss.renderOver(ctx, cam);
        ctx.restore();
      }
    }
    
    if (this.scene !== 'result') {
      
      const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const sw = Math.max(160, this.viewW - sa.left - sa.right);
      const sh = Math.max(160, this.viewH - sa.top - sa.bottom);
      ctx.save();
      ctx.translate(sa.left, sa.top);
      const ow = this.viewW, oh = this.viewH;
      this.viewW = sw;
      this.viewH = sh;
      
      const modalActive = lvLayer || !!(this.contracts && this.contracts.activeOffer);
      if (this.hud) {
        this.hud.hideBanner = lvLayer;
        this.hud.modalCompact = modalActive;
      }
      if (!lvLayer) this.mode.renderUI(this);
      if (!modalActive) {
        this._drawItems(ctx, sw);
        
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
      
      if (this.hud && this.hud.modalCompact) this.hud.modalCompact = false;
    }

    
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

    
    if (this.scene === 'result' && this.result.active) this.result.render(ctx);

    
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
    
    if (this.scene === 'game' && this._bossTrans) {
      drawTransitionOverlay(ui, this.viewW, this.viewH, this._bossTrans.t / Math.max(0.001, this._bossTrans.dur), { kind: 'boss' });
    }
    this._profMark('hud');

    
    if (this.scene === 'game' && this.fade > 0) {
      drawTransitionOverlay(ui, this.viewW, this.viewH, 1 - this.fade, { kind: 'enter' });
    }

    
    cam.x = baseX;
    cam.y = baseY;

    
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

  
  _renderPickupFx(ctx, cam) {
    for (const f of this._pickupFx) {
      const k = 1 - Math.max(0, f.t) / f.max; 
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
    
    const g = ctx.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, `rgba(${tint.r},${tint.g},${tint.b},${(0.34 + k * 0.35).toFixed(3)})`);
    g.addColorStop(1, `rgba(${Math.round(tint.r * 0.62)},${Math.round(tint.g * 0.62)},${Math.round(tint.b * 0.62)},${(0.52 + k * 0.28).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);
    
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
    
    const lg = ctx.createLinearGradient(0, 0, vw * 0.7, vh * 0.8);
    lg.addColorStop(0, 'rgba(190,232,224,0.075)');
    lg.addColorStop(0.55, 'rgba(180,220,214,0.02)');
    lg.addColorStop(1, 'rgba(180,220,214,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  
  _renderWaterDapple(ctx) {
    if (this.renderTier === 'low' || this._fxReduced()) return;
    if (!this._dapple) {
      const S = 256;
      let c = null;
      try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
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

  
  _renderGodRays(ctx) {
    if (this._fxReduced()) return;
    const W = this.viewW, H = this.viewH;
    const t = this.sea.time;
    const beams = this.renderTier === 'low' ? 2 : this.renderTier === 'mid' ? 3 : 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    
    const sg = ctx.createRadialGradient(W * 0.08, -H * 0.2, 20, W * 0.08, -H * 0.2, W * 0.7);
    sg.addColorStop(0, 'rgba(176,224,218,0.06)');
    sg.addColorStop(0.45, 'rgba(150,206,202,0.022)');
    sg.addColorStop(1, 'rgba(140,200,198,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
    
    for (let i = 0; i < beams; i++) {
      const k = beams === 1 ? 0 : i / (beams - 1);
      const drift = Math.sin(t * 0.11 + i * 1.9) * 26;
      const x0 = W * (-0.05 + 0.17 * k) + drift;
      const w0 = 26 + i * 15;
      const dy = H * 1.5, dx = dy * 0.9;   
      for (let L = 0; L < 3; L++) {
        const wk = 1 + (2 - L) * 0.42;              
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
      const a0 = 0.05 + layer * 0.035;   
      for (let i = 0; i < n; i++) {
        const sx = ((i * 37 + layer * 13) % 97) / 97;
        const sy = ((i * 61 + layer * 29) % 89) / 89;
        const drift = t * (3 + layer * 2.6);
        const x = wrap(sx * W + drift + cam.x * par, W) - 40;
        const y = wrap(sy * H + Math.sin(t * 0.35 + i * 1.7 + layer) * 14 + cam.y * par, H) - 40;
        const rr = 1 + layer * 0.7 + ((i * 13) % 7) / 10;
        ctx.globalAlpha = a0 * (0.7 + 0.3 * Math.sin(t * 0.45 + i * 2.1));   
        ctx.fillStyle = '#bcdfda';
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    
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

    
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py + 12, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    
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

    
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1.3, 1.3);
    if (!c.fired) ctx.rotate(Math.sin(t * 0.8) * 0.02);
    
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
    
    ctx.fillStyle = '#3a2717';
    ctx.fillRect(-19, 2, 38, 14);
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(-19, 2, 38, 4);
    ctx.fillStyle = 'rgba(255,220,150,0.10)';
    ctx.fillRect(-19, 2, 38, 1.5);
    ctx.fillStyle = '#2b2f31';
    for (const bx of [-11, 8]) ctx.fillRect(bx, 2, 3.5, 14);
    
    ctx.fillStyle = '#d9b264';
    ctx.fillRect(-3, 9, 6, 6);
    ctx.fillStyle = '#5a3d1c';
    ctx.fillRect(-1, 11, 2, 2);
    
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

  
  _rockPath(ctx, rock, k = 1) {
    const sh = rock.shape || [1, 1, 1, 1, 1, 1];
    const n = 10;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ph = rock.phase || 0;
      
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
    
    const marks = [];
    for (const n of this.itemNodes || []) {
      if (!n.taken && Math.hypot(n.x - cx, n.y - cy) < 300) marks.push(n);
    }
    for (const s of (this.seaLife && this.seaLife.schools) || []) {
      if (Math.hypot(s.x - cx, s.y - cy) < 300) marks.push(s);
    }

    for (let i = 0; i < this.gulls.length; i++) {
      const g = this.gulls[i];
      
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
        g.ph += dt * g.flap * 11;       
        if (g.scared <= 0) { g.pvx = 0; g.pvy = 0; }
      } else if (ship && nd < 120) {
        g.scared = 1.25;
        g.ripple = 0.7;
        
        let rp = null, rd = Infinity;
        for (const o of marks) {
          const d = Math.hypot(o.x - g.x, o.y - g.y);
          if (d < rd) { rd = d; rp = o; }
        }
        g.homeX = rp && rd < 220 ? rp.x : g.x;
        g.homeY = rp && rd < 220 ? rp.y : g.y;
        const a = Math.atan2(g.y - ship.y, g.x - ship.x) || Math.random() * Math.PI * 2;
        g.fx = Math.cos(a) * 260;
        g.fy = Math.sin(a) * 200 - 90;  
      } else if (marks.length) {
        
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
        
        if (g.x < cam.x - 60) g.x = cam.x + cam.viewW + 50;
        else if (g.x > cam.x + cam.viewW + 60) g.x = cam.x - 50;
        if (g.y < cam.y - 60) g.y = cam.y + cam.viewH + 50;
        else if (g.y > cam.y + cam.viewH + 60) g.y = cam.y - 50;
        g.spawned = true;
      }
      
      const vxNow = g.scared > 0 ? g.fx : (marks.length ? -Math.sin(g.ang) * g.orb * g.rad : g.pvx);
      if (Math.abs(vxNow) > 4) g.dir = vxNow >= 0 ? 1 : -1;
      if (g.ripple > 0) g.ripple -= dt;
    }
  }

  _renderGulls(ctx, cam) {
    if (!this.gulls) return;
    for (const g of this.gulls) {
      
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
      
      const up = g.scared > 0 ? Math.min(1, g.scared / 1.25) * 16 : 0;
      const x = g.x - cam.x, y = g.y - cam.y - up;
      if (x < -50 || x > cam.viewW + 50 || y < -50 || y > cam.viewH + 50) continue;
      const s = g.size;
      const dir = g.dir || 1;
      const flap = Math.sin(g.ph);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = '#021014';
      ctx.beginPath();
      ctx.ellipse(s * 1.2, s * 2.6, s * 1.5, s * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      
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
    
    const veil = tier === 'low' ? 0.10 : 0.16;
    const mix = (c, m, k) => Math.round(c * (1 - k) + m * k);
    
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
    
    if (tier !== 'low') {
      if (style === 'lagoon') {
        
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
        
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(px - len / 2, py);
        ctx.bezierCurveTo(px - len * 0.2, py - 20 + tilt * 12, px + len * 0.12, py - 24 + tilt * 10, px + len / 2, py - 4);
        ctx.stroke();
        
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
    
    const shadow = ctx.createRadialGradient(0, 4, 2, 0, 4, 44);
    shadow.addColorStop(0, 'rgba(3,14,12,0.34)');
    shadow.addColorStop(1, 'rgba(3,14,12,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, 5, 38, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    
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
      
      ctx.globalAlpha = 0.58 + (i % 3) * 0.08;
      ctx.fillStyle = i % 2 ? 'rgba(26,74,58,0.85)' : 'rgba(38,96,72,0.8)';
      ctx.beginPath();
      ctx.moveTo(bx - w, by);
      ctx.quadraticCurveTo(bx - w * 0.7 + sway * 0.35, by - h * 0.55, tipx, tipy);
      ctx.quadraticCurveTo(bx + w * 0.7 + sway * 0.35, by - h * 0.55, bx + w, by);
      ctx.closePath();
      ctx.fill();
      
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = 'rgba(120,196,150,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(bx + w * 0.9, by - 1);
      ctx.quadraticCurveTo(bx + w * 0.6 + sway * 0.35, by - h * 0.55, tipx, tipy);
      ctx.stroke();
      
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
    
    const tex = this.images && this.images.get('wreck');
    if (tex) {
      ctx.save();
      ctx.translate(x, y + bob);
      
      const halo = ctx.createRadialGradient(4 * s, 9 * s, 8 * s, 1 * s, 9 * s, 84 * s);
      halo.addColorStop(0, 'rgba(2,12,18,0.34)');
      halo.addColorStop(0.6, 'rgba(2,12,18,0.15)');
      halo.addColorStop(1, 'rgba(2,12,18,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.ellipse(2 * s, 9 * s, 84 * s, 28 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.rotate((L.a || 0) + Math.sin(t * 0.6 + ph) * 0.012);
      const len = 140 * s;
      const wid = len * (tex.width / tex.height);
      
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = Math.max(2, 3.2 * s);
      ctx.strokeRect(-wid * 0.46, -len * 0.47, wid * 0.92, len * 0.94);
      ctx.restore();
      ctx.drawImage(tex, -wid / 2, -len / 2, wid, len);
      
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

    
    ctx.save();
    hullPath();
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const off = -8 + i * 7;
      
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#0d0905';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-58, off * 0.55 + 3);
      ctx.quadraticCurveTo(-10, off - 4, 66, off * 0.45 + 2);
      ctx.stroke();
      
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#a07a4c';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-56, off * 0.55 + 2.2);
      ctx.quadraticCurveTo(-10, off - 4.8, 64, off * 0.45 + 1.2);
      ctx.stroke();
      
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
    
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#081310';
    ctx.fillRect(-70, 5, 142, 14);
    
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#7fb0a8';
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.18 + i * 0.34 + ph * 0.1) % 1;
      ctx.beginPath();
      ctx.ellipse(-34 + i * 30 + k * 8, -6 + k * 10, 12 - k * 4, 2.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = '#bd9468';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-56, -4.6);
    ctx.quadraticCurveTo(-20, -21, 30, -14.4);
    ctx.lineTo(56, -6.6);
    ctx.stroke();

    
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
    
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#04120f';
    ctx.beginPath();
    ctx.moveTo(-52, -4);
    ctx.lineTo(-40, -1);
    ctx.lineTo(-42, 11);
    ctx.lineTo(-52, 8);
    ctx.closePath();
    ctx.fill();

    
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(7,5,3,0.92)';
    ctx.beginPath();
    ctx.moveTo(-26, -9);
    ctx.quadraticCurveTo(0, -19, 26, -11);
    ctx.quadraticCurveTo(2, -6, -26, -9);
    ctx.closePath();
    ctx.fill();
    
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#2f5a56';
    ctx.beginPath();
    ctx.ellipse(0, -9, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    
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
    
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#5a4228';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-25, -11.5);
    ctx.quadraticCurveTo(0, -16.5, 25, -12.5);
    ctx.stroke();

    
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#1c130a';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -11);
    ctx.quadraticCurveTo(22, -30, 30, -46);
    ctx.stroke();
    
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(13, -11.6);
    ctx.quadraticCurveTo(21, -30, 28.6, -45.6);
    ctx.stroke();
    
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#1a120a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(21, -30);
    ctx.lineTo(39, -27);
    ctx.stroke();
    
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
    
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = '#7a6a50';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(30, -45);
    ctx.quadraticCurveTo(46, -22, 60, -6);
    ctx.moveTo(30, -45);
    ctx.quadraticCurveTo(6, -34, -14, -13);
    ctx.stroke();

    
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
    
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.3 + i * 0.5 + ph * 0.1) % 1;
      ctx.globalAlpha = (1 - k) * 0.32;
      ctx.strokeStyle = '#bfe8e4';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 2, 9 + k * 21, 3 + k * 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#b5563c';
    ctx.beginPath();
    ctx.ellipse(0, 7, 5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    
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
    
    ctx.fillStyle = 'rgba(232,226,204,0.9)';
    ctx.beginPath();
    ctx.moveTo(-4.9, -9);
    ctx.lineTo(4.9, -9);
    ctx.lineTo(5.3, -6.6);
    ctx.lineTo(-5.3, -6.6);
    ctx.closePath();
    ctx.fill();
    
    ctx.strokeStyle = 'rgba(30,44,44,0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, -14.6, 3.6, Math.PI, Math.PI * 2);
    ctx.moveTo(-3.6, -14.6);
    ctx.lineTo(3.6, -14.6);
    ctx.stroke();
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 + ph);
    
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
    
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(255,232,168,${(0.55 + 0.45 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, -14.6, 2.1, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#2c3a3a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.quadraticCurveTo(2 + Math.sin(t * 1.4 + ph) * 2, 9, 1, 15);
    ctx.stroke();
    ctx.restore();
  }

  
  _drawCoral(ctx, x, y, L, t) {
    const s = L.scale || 1;
    const ph = L.phase || 0;
    ctx.save();
    ctx.translate(x, y);
    
    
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
    
    ctx.beginPath();
    ctx.moveTo(0, -2 * s);
    ctx.quadraticCurveTo(-18 * s, -10 * s, -16 * s, -23 * s);
    ctx.quadraticCurveTo(-5 * s, -14 * s, 0, -28 * s);
    ctx.closePath();
    ctx.fillStyle = ART.coralLight;
    ctx.fill();
    
    ctx.strokeStyle = artHexA(ART.ink, 0.6);
    ctx.lineWidth = 1.2 * s;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 2 * s);
      ctx.quadraticCurveTo(i * 9 * s, -16 * s, i * 15 * s, -30 * s);
      ctx.stroke();
    }
    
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
      
      ctx.strokeStyle = artHexA(ART.paperLight, 0.75);
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(bx - 0.6 * s, by - 2 * s);
      ctx.quadraticCurveTo(bx + sway * 0.5 - 0.6 * s, by - h * 0.6, tipx, tipy);
      ctx.stroke();
      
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

  
  _drawVent(ctx, x, y, L, t) {
    const s = L.scale || 1;
    const ph = L.phase || 0;
    ctx.save();
    ctx.translate(x, y);
    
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
    
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.2 + i * 0.17 + ph) % 1;
      const drift = Math.sin(k * 5 + i * 1.3) * (4 + k * 9) * s;
      ctx.globalAlpha = (1 - k) * 0.24;
      ctx.fillStyle = '#16292b';
      ctx.beginPath();
      ctx.ellipse(drift, -22 * s - k * 58 * s, (7 + k * 17) * s, (5 + k * 11) * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    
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
    
    ctx.strokeStyle = 'rgba(96,70,44,0.5)';
    ctx.lineWidth = 0.8;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-20, i * 2.2);
      ctx.lineTo(24, i * 2.2 - 2);
      ctx.stroke();
    }
    
    ctx.strokeStyle = 'rgba(150,130,96,0.5)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(20, 6, 5, 0, Math.PI * 2);
    ctx.stroke();
    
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
    
    const beamK = 0.80 + 0.20 * Math.sin(t * 1.35 + phase);
    const ripple = 0.5 + 0.5 * Math.sin(t * 2.1 + phase);
    
    const tex = this.images && this.images.get('lighthouse');
    if (tex) {
      const h = 80 * s;
      const w = h * (tex.width / tex.height);
      const top = 12 * s - h;
      const ly = top + h * 0.115;
      const beamA = t * 0.55 + phase;
      ctx.save();
      ctx.translate(x, y);
      
      ctx.strokeStyle = `rgba(214,240,238,${(0.10 + 0.10 * ripple).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 8 * s, (24 + i * 12 + ripple * 6) * s, (11 + i * 4 + ripple * 2.4) * s, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      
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
    
    ctx.strokeStyle = `rgba(214,240,238,${(0.10 + 0.10 * ripple).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 8 * s, (24 + i * 12 + ripple * 6) * s, (11 + i * 4 + ripple * 2.4) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    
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
    
    ctx.fillStyle = 'rgba(160,58,48,0.85)';
    ctx.beginPath();
    ctx.moveTo(-9.6 * s, -H * 0.24);
    ctx.lineTo(-8.6 * s, -H * 0.34);
    ctx.lineTo(8.6 * s, -H * 0.34);
    ctx.lineTo(9.6 * s, -H * 0.24);
    ctx.closePath();
    ctx.fill();
    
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
      if (rock.tentacle) continue; 
      const px = rock.x - cam.x, py = rock.y - cam.y;
      const span = rock.r * 2.2;
      if (px < -span || px > cam.viewW + span || py < -span || py > cam.viewH + span) continue;
      if (rock.sunk) {
        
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
      
      if (rock.kind === 'ice') {
        drawIceRock(ctx, rock, t, h, this.renderTier);
        ctx.restore();
        continue;
      }
      
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#3A8A80';
      this._rockPath(ctx, rock, 1.85);
      ctx.fill();
      ctx.globalAlpha = 0.10;
      this._rockPath(ctx, rock, 1.32);
      ctx.fill();
      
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
      
      ctx.save();
      ctx.translate(rock.r * 0.1, rock.r * 0.15);
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = '#02100f';
      this._rockPath(ctx, rock, 1.04);
      ctx.fill();
      ctx.restore();
      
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
      
      ctx.save();
      this._rockPath(ctx, rock, 1.0);
      ctx.clip();
      ctx.strokeStyle = artHexA(ART.verdigLight, 0.42);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-rock.r * 0.12, -rock.r * 0.16, rock.r * 0.92, Math.PI * 0.86, Math.PI * 1.94);
      ctx.stroke();
      ctx.restore();
      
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
