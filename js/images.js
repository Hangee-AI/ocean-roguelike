// 图片资源注册表：tt.createImage 异步加载，未就绪时 UI 自动退回简笔图标
// 只在启动时创建一次，不参与每帧纹理上传
import { P20Atlas } from './p20atlas.js';
// 首屏只加载主视觉与局内精灵；卡面图标延迟到首次使用（图鉴/升级/HUD）再加载
const SPRITES = {
  ship: 'assets/sprites/ship.png',
  fish: 'assets/sprites/fish.png',
  shark: 'assets/sprites/shark.png',
  // 三船型分层船体：Meowa 成品贴图，帆/索具/撞角/尾灯由代码矢量层叠加
  shipMainHull: 'assets/sprites/ship_main_hull.png',
  shipRamHull: 'assets/sprites/ship_ram_hull.png',
  shipLanternHull: 'assets/sprites/ship_lantern_hull.png',
  // P18-E2：两艘图纸船也有独立剪影（不再复用三基础船体贴图）
  shipIcebreakerHull: 'assets/sprites/ship_icebreaker_hull.png',
  shipFisherHull: 'assets/sprites/ship_fisher_hull.png',
  // 成品美术（Meowa 生成）：玩家船与三种代表敌鱼
  shipArt: 'assets/sprites/ship_art.png',
  shipArtLit: 'assets/sprites/ship_art_lit.png',
  // 海床手绘沙地纹理（可平铺，仅取亮度叠进海床烘焙，不占 alpha）
  sandTex: 'assets/tex/sand_ground.jpg',
  // 渔村高脚屋（Meowa 成品，透明底；代码叠加浮动/暖灯/燃烧）
  hut: 'assets/sprites/hut_stilt.png',
  netRack: 'assets/sprites/net_rack.png',
  // 渔村小木船（Meowa 成品，透明底；代码叠加船尾灯）
  boatRow: 'assets/sprites/boat_row.png',
  // 沉船残骸（Meowa 成品，透明底；代码叠加浮动/水线泡沫）
  wreck: 'assets/sprites/wreck.png',
  // 灯塔塔身（Meowa 成品，透明底；旋转光柱与灯芯呼吸由代码绘制）
  lighthouse: 'assets/sprites/lighthouse.png',
  // 海藻丛（Meowa 成品，透明底；代码叠加整体摇曳与根部投影）
  kelp: 'assets/sprites/kelp.png',
  fishBarracuda: 'assets/sprites/fish_barracuda.png',
  fishPuffer: 'assets/sprites/fish_puffer.png',
  fishAngler: 'assets/sprites/fish_angler.png',
  // 九种敌鱼各自的成品剪影（Meowa 生成，透明底；朝向统一为 +x）
  fishCommon: 'assets/sprites/fish_common.png',
  fishArmored: 'assets/sprites/fish_armored.png',
  fishPoison: 'assets/sprites/fish_poison.png',
  fishEel: 'assets/sprites/fish_eel.png',
  fishHerring: 'assets/sprites/fish_herring.png',
  fishElite: 'assets/sprites/fish_elite.png',
  // 局内事件场景物件（Meowa 成品，透明底；海浪底座自带对比度）
  eventChest: 'assets/sprites/event_chest.png',
  eventAltar: 'assets/sprites/event_altar.png',
  eventMerchant: 'assets/sprites/event_merchant.png',
  eventStormEye: 'assets/sprites/event_stormEye.png',
  eventSurvivor: 'assets/sprites/event_survivor.png',
};

// P20-08：P20-06 关键插画运行时子集（船 5×3 阶、海图徽章 5、Boss 肖像 5；源资产在 assets/p20 不打包）
// 按需加载：只在当前局实际画到的那一张时 get() 才加载，避免一次性把 25 张文纹理塞进内存。
const P20_ON_DEMAND = new Set();
// 显式字面量登记：便于离线可玩包构建把运行时子集内联为 data URL（INT6）
const P20_RUNTIME_SPRITES = {
  p20Ship_sail_s1: 'assets/art/p20/runtime/ships/ship_sail_s1.png',
  p20Ship_sail_s2: 'assets/art/p20/runtime/ships/ship_sail_s2.png',
  p20Ship_sail_s3: 'assets/art/p20/runtime/ships/ship_sail_s3.png',
  p20Ship_ram_s1: 'assets/art/p20/runtime/ships/ship_ram_s1.png',
  p20Ship_ram_s2: 'assets/art/p20/runtime/ships/ship_ram_s2.png',
  p20Ship_ram_s3: 'assets/art/p20/runtime/ships/ship_ram_s3.png',
  p20Ship_lantern_s1: 'assets/art/p20/runtime/ships/ship_lantern_s1.png',
  p20Ship_lantern_s2: 'assets/art/p20/runtime/ships/ship_lantern_s2.png',
  p20Ship_lantern_s3: 'assets/art/p20/runtime/ships/ship_lantern_s3.png',
  p20Ship_icebreaker_s1: 'assets/art/p20/runtime/ships/ship_icebreaker_s1.png',
  p20Ship_icebreaker_s2: 'assets/art/p20/runtime/ships/ship_icebreaker_s2.png',
  p20Ship_icebreaker_s3: 'assets/art/p20/runtime/ships/ship_icebreaker_s3.png',
  p20Ship_fisher_s1: 'assets/art/p20/runtime/ships/ship_fisher_s1.png',
  p20Ship_fisher_s2: 'assets/art/p20/runtime/ships/ship_fisher_s2.png',
  p20Ship_fisher_s3: 'assets/art/p20/runtime/ships/ship_fisher_s3.png',
  p20Map_lagoon: 'assets/art/p20/runtime/maps/map_lagoon_badge.png',
  p20Map_strait: 'assets/art/p20/runtime/maps/map_strait_badge.png',
  p20Map_isles: 'assets/art/p20/runtime/maps/map_isles_badge.png',
  p20Map_abyss: 'assets/art/p20/runtime/maps/map_abyss_badge.png',
  p20Map_vortex: 'assets/art/p20/runtime/maps/map_vortex_badge.png',
  p20Boss_reef: 'assets/art/p20/runtime/bosses/boss_reef_portrait.png',
  p20Boss_ice: 'assets/art/p20/runtime/bosses/boss_ice_portrait.png',
  p20Boss_village: 'assets/art/p20/runtime/bosses/boss_village_portrait.png',
  p20Boss_graveyard: 'assets/art/p20/runtime/bosses/boss_graveyard_portrait.png',
  p20Boss_trench: 'assets/art/p20/runtime/bosses/boss_trench_portrait.png',
};
for (const [id, src] of Object.entries(P20_RUNTIME_SPRITES)) { SPRITES[id] = src; P20_ON_DEMAND.add(id); }

// 非战斗重图：图鉴立绘 / 五区 BOSS 特写 / 挑战封面。启动不加载，菜单空闲期分批预热；
// 首次使用时 get() 兜底触发单张加载，避免开局把解码成本压在首帧。
const LAZY_SPRITES = new Set([
  'fishCommonArt', 'fishSwiftArt', 'fishArmoredArt', 'fishPoisonArt', 'fishPufferArt',
  'fishEelArt', 'fishAnglerArt', 'fishHerringArt', 'fishEliteArt',
  'bossReefClose', 'bossIceClose', 'bossVillageClose', 'bossGraveyardClose', 'bossTrenchClose',
  'bossBeast', 'bossNest', 'coverNoSupply', 'coverBareHull',
  'coverStory', 'coverCoop', 'coverEndless',
]);

const ICONS = {
  broadside: 'assets/icons/broadside.png',
  anchor: 'assets/icons/anchor.png',
  sail: 'assets/icons/sail.png',
  // 武器卡面（Meowa 生成素材；未就绪时 levelup 自动退回矢量图标）
  lightning: 'assets/icons/lightning.png',
  harpoon: 'assets/icons/harpoon.png',
  lantern: 'assets/icons/lantern.png',
  dolphin: 'assets/icons/dolphin.png',
  whirlpool: 'assets/icons/whirlpool.png',
  charge: 'assets/icons/charge.png',
  thunderhead: 'assets/icons/thunderhead.png',
  seagull: 'assets/icons/seagull.png',
  tentacle: 'assets/icons/tentacle.png',
  frost: 'assets/icons/frost.png',
  // 第二批武器卡面（内容扩充：水雷/信标/弩炮/鲸歌/漩涡锚）
  mine: 'assets/icons/mine.png',
  beacon: 'assets/icons/beacon.png',
  ballista: 'assets/icons/ballista.png',
  whalesong: 'assets/icons/whalesong.png',
  vortexAnchor: 'assets/icons/vortexAnchor.png',
  // 第二批道具卡面（救生筏/声呐浮标/静滞网）
  raft: 'assets/icons/raft.png',
  sonar: 'assets/icons/sonar.png',
  stasis: 'assets/icons/stasis.png',
  // 其余道具卡面（火药桶/漩涡/雾角/侦察/斗篷/幽灵帆）与灯塔复用 lantern
  powder: 'assets/icons/powder.png',
  vortex: 'assets/icons/vortex.png',
  horn: 'assets/icons/horn.png',
  recon: 'assets/icons/recon.png',
  cloak: 'assets/icons/cloak.png',
  ghost: 'assets/icons/ghost.png',
  // 雾中灯塔没有独立卡面，复用灯塔图标（此前漏配导致图鉴里出现占位菱形）
  light: 'assets/icons/lantern.png',
  // 被动卡面
  compass: 'assets/icons/compass.png',
  ram: 'assets/icons/ram.png',
  net: 'assets/icons/net.png',
  school: 'assets/icons/school.png',
  tide: 'assets/icons/tide.png',
  keel: 'assets/icons/keel.png',
  loader: 'assets/icons/loader.png',
  draught: 'assets/icons/draught.png',
  // P18-B4 新被动/新道具：复用同题材既有卡面，不新增美术资产、不动 UI 视觉
  ember: 'assets/icons/lantern.png',
  undertow: 'assets/icons/whirlpool.png',
  barnacle: 'assets/icons/keel.png',
  tar: 'assets/icons/powder.png',
  bell: 'assets/icons/horn.png',
  grapple: 'assets/icons/harpoon.png',
  moor: 'assets/icons/anchor.png',
  repair: 'assets/icons/repair.png',
  evolve: 'assets/icons/evolve.png',
  // 进化形态卡面：evo_<原武器 id>，与原武器共用同一套视角/描边/光照
  evo_broadside: 'assets/icons/evo_broadside.png',
  evo_lightning: 'assets/icons/evo_lightning.png',
  evo_whirlpool: 'assets/icons/evo_whirlpool.png',
  evo_frost: 'assets/icons/evo_frost.png',
  evo_tentacle: 'assets/icons/evo_tentacle.png',
  evo_mine: 'assets/icons/evo_mine.png',
  evo_beacon: 'assets/icons/evo_beacon.png',
  evo_ballista: 'assets/icons/evo_ballista.png',
  evo_whalesong: 'assets/icons/evo_whalesong.png',
  evacuate: 'assets/icons/evacuate.png',
  // 图鉴立绘（Meowa 生成）：5 海域终局 BOSS + 5 张海图场景
  bossReef: 'assets/art/codex/boss_reef.png',
  bossIce: 'assets/art/codex/boss_ice.png',
  bossVillage: 'assets/art/codex/boss_village.png',
  bossGraveyard: 'assets/art/codex/boss_graveyard.png',
  bossTrench: 'assets/art/codex/boss_trench.png',
  mapLagoon: 'assets/art/codex/map_lagoon.png',
  mapStrait: 'assets/art/codex/map_strait.png',
  mapIsles: 'assets/art/codex/map_isles.png',
  mapAbyss: 'assets/art/codex/map_abyss.png',
  mapVortex: 'assets/art/codex/map_vortex.png',
  // 长线成就图标（本批 Meowa 生成）
  ach_first_win: 'assets/art/icons/ach_first_win.png',
  ach_no_item_win: 'assets/art/icons/ach_no_item_win.png',
  ach_triple_evo: 'assets/art/icons/ach_triple_evo.png',
  ach_ice_survive: 'assets/art/icons/ach_ice_survive.png',
  ach_boss_slayer: 'assets/art/icons/ach_boss_slayer.png',
  ach_kill_300: 'assets/art/icons/ach_kill_300.png',
  ach_endless_5min: 'assets/art/icons/ach_endless_5min.png',
  ach_all_fish: 'assets/art/icons/ach_all_fish.png',
  ach_deep_hunter: 'assets/art/icons/ach_deep_hunter.png',
  ach_challenge_clear: 'assets/art/icons/ach_challenge_clear.png',
  ach_veteran: 'assets/art/icons/ach_veteran.png',
  // 模式图标（无尽 / 断粮 / 残躯）
  mode_endless: 'assets/art/icons/mode_endless.png',
  mode_no_supply: 'assets/art/icons/mode_no_supply.png',
  mode_bare_hull: 'assets/art/icons/mode_bare_hull.png',
  // 结算页死因图标
  cause_shark: 'assets/art/icons/cause_shark.png',
  cause_puffer: 'assets/art/icons/cause_puffer.png',
  cause_angler: 'assets/art/icons/cause_angler.png',
  cause_summon: 'assets/art/icons/cause_summon.png',
  cause_fish: 'assets/art/icons/cause_fish.png',
  cause_cannon: 'assets/art/icons/cause_cannon.png',
  cause_storm: 'assets/art/icons/cause_storm.png',
  cause_surge: 'assets/art/icons/cause_surge.png',
  cause_corrosion: 'assets/art/icons/cause_corrosion.png',
  cause_tentacle: 'assets/art/icons/cause_tentacle.png',
  cause_boss: 'assets/art/icons/cause_boss.png',
  // 稀有度边框（普通 / 稀有 / 史诗 / 传说）
  // 图鉴鱼群专绘（本批 Meowa 生成）
  fishCommonArt: 'assets/art/codex/fish_common_art.png',
  fishSwiftArt: 'assets/art/codex/fish_swift_art.png',
  fishArmoredArt: 'assets/art/codex/fish_armored_art.png',
  fishPoisonArt: 'assets/art/codex/fish_poison_art.png',
  fishPufferArt: 'assets/art/codex/fish_puffer_art.png',
  fishEelArt: 'assets/art/codex/fish_eel_art.png',
  fishAnglerArt: 'assets/art/codex/fish_angler_art.png',
  fishHerringArt: 'assets/art/codex/fish_herring_art.png',
  fishEliteArt: 'assets/art/codex/fish_elite_art.png',
  // 五海域 BOSS 特写（结算页备用立绘）
  bossReefClose: 'assets/art/codex/boss_reef_close.png',
  bossIceClose: 'assets/art/codex/boss_ice_close.png',
  bossVillageClose: 'assets/art/codex/boss_village_close.png',
  bossGraveyardClose: 'assets/art/codex/boss_graveyard_close.png',
  bossTrenchClose: 'assets/art/codex/boss_trench_close.png',
  // 战绩页统计图标
  statRuns: 'assets/art/icons/stat_runs.png',
  statWinrate: 'assets/art/icons/stat_winrate.png',
  statBestkills: 'assets/art/icons/stat_bestkills.png',
  statBestscore: 'assets/art/icons/stat_bestscore.png',
  statLongest: 'assets/art/icons/stat_longest.png',
  statBosskills: 'assets/art/icons/stat_bosskills.png',
  // BOSS 半身像与挑战关封面
  bossBeast: 'assets/art/boss/boss_beast.png',
  bossNest: 'assets/art/boss/boss_nest.png',
  coverNoSupply: 'assets/art/covers/cover_no_supply.png',
  coverBareHull: 'assets/art/covers/cover_bare_hull.png',
  coverStory: 'assets/art/covers/cover_story.png',
  coverCoop: 'assets/art/covers/cover_coop.png',
  coverEndless: 'assets/art/covers/cover_endless.png',
};

export class Images {
  constructor(opts = {}) {
    this._imgs = {};
    this._iconsLoaded = false;
    this.low = !!opts.low; // 低端机：主视觉改用 1024 宽版本，省约 2.5MB 解码内存
    // P20 图集按需加载：new Images 时不拉 manifest/图集，避免拖慢首屏；
    // UI 首次需要新图标时调用 ensureP20()，失败由调用方保留矢量/文字回退。
    this.p20 = new P20Atlas();
    this._p20Loading = null;
    this._p20Hud = null;
    this._artPkg = null;
    this._artReady = false; // 非战斗重图分包（assets/art）是否可用；浏览器/无平台 API 直接为 true
  }

  // 非战斗重图分包：仅当平台提供 tt.loadSubpackage 时按需拉取；失败/超时静默回退（Images.get 返回 null）
  ensureArtPackage() {
    if (this._artPkg) return this._artPkg;
    this._artPkg = new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        this._artReady = !!ok;
        resolve(!!ok);
      };
      try {
        if (typeof tt === 'undefined' || typeof tt.loadSubpackage !== 'function') { finish(true); return; }
        const task = tt.loadSubpackage({
          name: 'art',
          success: () => finish(true),
          fail: () => finish(false),
          complete: (res) => finish(!res || !res.errMsg || /ok|success/i.test(String(res.errMsg))),
        });
        if (task && typeof task.then === 'function') task.then(() => finish(true)).catch(() => finish(false));
        if (typeof setTimeout === 'function') setTimeout(() => finish(false), 4000);
      } catch (e) {
        finish(false);
      }
    });
    return this._artPkg;
  }

  _isArtAsset(src) {
    return typeof src === 'string' && src.startsWith('assets/art/');
  }

  // 按需加载 P20 图集 manifest（只拉索引，不预载全部图集，避免拖慢首屏）
  ensureP20() {
    if (this.p20.manifest) return Promise.resolve(this.p20);
    if (this._p20Loading) return this._p20Loading;
    this._p20Loading = this.p20.load().then(() => this.p20).catch(() => null);
    return this._p20Loading;
  }

  // 按分组加载图集：卡框按稀有度懒加载 / HUD 图集延后预热
  ensureP20Group(group) {
    const groups = Array.isArray(group) ? group : [group];
    return this.ensureP20().then((atlas) => {
      if (!atlas) return null;
      // P20-07 分包图集（ships/maps/anomalies/bosses/p20icons）：先等 assets/art 分包就绪再拉图集；
      // 小游戏端按需 loadSubpackage，浏览器/失败时 ensureArtPackage 直接 resolve，不阻塞页面。
      const needArt = groups.some((g) => {
        const a = atlas.manifest && atlas.manifest.atlases && atlas.manifest.atlases[g];
        return !!(a && String(a.file || '').startsWith('assets/art/'));
      });
      const ready = needArt ? this.ensureArtPackage() : Promise.resolve(true);
      return ready.then(() => atlas.preload(groups).then(() => atlas)).catch(() => null);
    });
  }

  ensureP20Hud() {
    if (this._p20Hud) return this._p20Hud;
    this._p20Hud = this.ensureP20Group('hud');
    return this._p20Hud;
  }

  loadAll() {
    // 首屏只加载主视觉与局内精灵，避免一次性拉 40+ 张卡面
    for (const id of Object.keys(SPRITES)) {
      if (LAZY_SPRITES.has(id) || P20_ON_DEMAND.has(id)) continue;
      this.load(id, SPRITES[id]);
    }
    this.load('keyart', this.low ? 'assets/keyart_1024.jpg' : 'assets/keyart.jpg');
    // 菜单空闲期分批预热卡面：否则第一次升级三选一会在局内同时触发 60 张图加载，
    // 实机表现为打开面板时一次明显掉帧（无头实测首开 79ms，预热后 12ms）。
    if (!this._iconsLoaded) {
      const kick = () => this.ensureIcons();
      if (typeof setTimeout === 'function') setTimeout(kick, 1200);
      else kick();
    }
    // 非战斗重图排在图标之后预热，不抢启动带宽
    if (!this._extraLoaded && !this._extraLoading) {
      const kick = () => this.ensureExtra();
      if (typeof setTimeout === 'function') setTimeout(kick, 1800);
      else kick();
    }
    // HUD 图集延后预热：首帧与菜单稳定后再加载，不占首屏带宽；失败静默回退矢量图标
    if (!this._p20Hud && typeof setTimeout === 'function') setTimeout(() => this.ensureP20Hud(), 1600);
  }

  // 非战斗重图分批预热（每帧 4 张），全部就绪后标记 _extraLoaded
  ensureExtra() {
    if (this._extraLoaded || this._extraLoading) return;
    this._extraLoading = true;
    this.ensureArtPackage().then((artOk) => {
      const ids = [...LAZY_SPRITES].filter((id) => {
        const src = SPRITES[id] || ICONS[id];
        return src && !this._imgs[id] && (!this._isArtAsset(src) || artOk);
      });
      let i = 0;
      const step = () => {
        const end = Math.min(ids.length, i + 4);
        for (; i < end; i++) this.load(ids[i], SPRITES[ids[i]] || ICONS[ids[i]]);
        if (i < ids.length) {
          if (typeof setTimeout === 'function') setTimeout(step, 0);
          else step();
        } else {
          this._extraLoaded = true;
          this._extraLoading = false;
        }
      };
      step();
    });
  }

  // 首次打开图鉴 / 升级三选一 / HUD 取图标时触发，全生命周期只执行一次；
  // 每帧最多 8 张，避免一次性 set src 造成长任务。
  ensureIcons() {
    if (this._iconsLoaded) return;
    this._iconsLoaded = true;
    this._warming = true; // 之后的 onload 顺手解码，避免首次升级时在局内解码
    this.ensureArtPackage().then((artOk) => {
      const ids = Object.keys(ICONS).filter((id) => !this._isArtAsset(ICONS[id]) || artOk);
      let i = 0;
      const step = () => {
        const end = Math.min(ids.length, i + 8);
        for (; i < end; i++) this.load(ids[i], ICONS[ids[i]]);
        if (i < ids.length) {
          if (typeof setTimeout === 'function') setTimeout(step, 0);
          else step();
        }
      };
      step();
    });
  }

  // 把解码成本挪到加载完成的那次事件里；每张图一次 drawImage 到 32×32 预热画布。
  _warm(img) {
    if (this._warmCtx === undefined) {
      try {
        const cv = tt.createCanvas();
        cv.width = 32; cv.height = 32;
        this._warmCtx = cv.getContext('2d');
      } catch (e) { this._warmCtx = null; }
    }
    if (!this._warmCtx) return;
    try { this._warmCtx.drawImage(img, 0, 0, 24, 24); } catch (e) { /* 解码失败不阻塞 */ }
  }

  load(id, src) {
    if (this._imgs[id]) return;
    if (this._isArtAsset(src) && !this._artReady) {
      this.ensureArtPackage().then((ok) => { if (ok) this.load(id, src); });
      return;
    }
    try {
      const img = tt.createImage();
      img.onload = () => {
        img.__ready = true;
        // 主动解码：把解码成本放在加载期，而不是首次 drawImage 的那一帧
        if (this._warming) this._warm(img);
        if (typeof img.decode === 'function') {
          try { img.decode().catch(() => {}); } catch (e) { /* 平台不支持 decode */ }
        }
      };
      img.onerror = () => { img.__ready = false; };
      img.src = src;
      this._imgs[id] = img;
    } catch (e) {
      // 图片加载失败不阻塞游戏
    }
  }

  get(id) {
    if (P20_ON_DEMAND.has(id) && !this._imgs[id]) this.load(id, SPRITES[id]);
    // 挑战封面同时登记在 LAZY_SPRITES，但地址在 ICONS 而不是 SPRITES；
    // 两处都查，避免把 undefined 当成图片地址去请求 /undefined。
    if (LAZY_SPRITES.has(id) && !this._imgs[id]) this.load(id, SPRITES[id] || ICONS[id]);
    if (!this._iconsLoaded && ICONS[id]) this.ensureIcons();
    const img = this._imgs[id];
    return img && img.__ready ? img : null;
  }
}
