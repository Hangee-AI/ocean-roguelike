

import { P20Atlas } from './p20atlas.js';
import { P24_RUNTIME_SPRITES, P24_CARDUI_SPRITES } from './p24art.js';

const SPRITES = {
  ship: 'assets/sprites/ship.png',
  fish: 'assets/sprites/fish.png',
  shark: 'assets/sprites/shark.png',
  
  shipMainHull: 'assets/sprites/ship_main_hull.png',
  shipRamHull: 'assets/sprites/ship_ram_hull.png',
  shipLanternHull: 'assets/sprites/ship_lantern_hull.png',
  
  shipIcebreakerHull: 'assets/sprites/ship_icebreaker_hull.png',
  shipFisherHull: 'assets/sprites/ship_fisher_hull.png',
  
  shipArt: 'assets/sprites/ship_art.png',
  shipArtLit: 'assets/sprites/ship_art_lit.png',
  
  sandTex: 'assets/tex/sand_ground.jpg',
  
  hut: 'assets/sprites/hut_stilt.png',
  netRack: 'assets/sprites/net_rack.png',
  
  boatRow: 'assets/sprites/boat_row.png',
  
  wreck: 'assets/sprites/wreck.png',
  
  lighthouse: 'assets/sprites/lighthouse.png',
  
  kelp: 'assets/sprites/kelp.png',
  fishBarracuda: 'assets/sprites/fish_barracuda.png',
  fishPuffer: 'assets/sprites/fish_puffer.png',
  fishAngler: 'assets/sprites/fish_angler.png',
  
  fishCommon: 'assets/sprites/fish_common.png',
  fishArmored: 'assets/sprites/fish_armored.png',
  fishPoison: 'assets/sprites/fish_poison.png',
  fishEel: 'assets/sprites/fish_eel.png',
  fishHerring: 'assets/sprites/fish_herring.png',
  fishElite: 'assets/sprites/fish_elite.png',
  
  eventChest: 'assets/sprites/event_chest.png',
  eventAltar: 'assets/sprites/event_altar.png',
  eventMerchant: 'assets/sprites/event_merchant.png',
  eventStormEye: 'assets/art/p24/legacy/event_stormEye.png',
  eventSurvivor: 'assets/sprites/event_survivor.png',
};



const P20_ON_DEMAND = new Set();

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
// P24 视觉线接入：只有 status='ready' 的槽位才会进加载表（未交付的槽位不发请求）
for (const [id, src] of Object.entries(P24_RUNTIME_SPRITES)) { SPRITES[id] = src; P20_ON_DEMAND.add(id); }



const LAZY_SPRITES = new Set([
  'fishCommonArt', 'fishSwiftArt', 'fishArmoredArt', 'fishPoisonArt', 'fishPufferArt',
  'fishEelArt', 'fishAnglerArt', 'fishHerringArt', 'fishEliteArt',
  'bossReefClose', 'bossIceClose', 'bossVillageClose', 'bossGraveyardClose', 'bossTrenchClose',
  'bossBeast', 'bossNest', 'coverNoSupply', 'coverBareHull',
  'coverStory', 'coverCoop', 'coverEndless', 'eventStormEye',
]);

const ICONS = {
  broadside: 'assets/icons/broadside.png',
  anchor: 'assets/icons/anchor.png',
  sail: 'assets/icons/sail.png',
  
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
  
  mine: 'assets/icons/mine.png',
  beacon: 'assets/icons/beacon.png',
  ballista: 'assets/icons/ballista.png',
  whalesong: 'assets/icons/whalesong.png',
  vortexAnchor: 'assets/icons/vortexAnchor.png',
  
  raft: 'assets/icons/raft.png',
  sonar: 'assets/icons/sonar.png',
  stasis: 'assets/icons/stasis.png',
  
  powder: 'assets/icons/powder.png',
  vortex: 'assets/icons/vortex.png',
  horn: 'assets/icons/horn.png',
  recon: 'assets/icons/recon.png',
  cloak: 'assets/icons/cloak.png',
  ghost: 'assets/icons/ghost.png',
  
  light: 'assets/icons/lantern.png',
  
  compass: 'assets/icons/compass.png',
  ram: 'assets/icons/ram.png',
  net: 'assets/icons/net.png',
  school: 'assets/icons/school.png',
  tide: 'assets/icons/tide.png',
  keel: 'assets/icons/keel.png',
  loader: 'assets/icons/loader.png',
  draught: 'assets/icons/draught.png',
  
  ember: 'assets/icons/lantern.png',
  undertow: 'assets/icons/whirlpool.png',
  barnacle: 'assets/icons/keel.png',
  tar: 'assets/icons/powder.png',
  bell: 'assets/icons/horn.png',
  grapple: 'assets/icons/harpoon.png',
  moor: 'assets/icons/anchor.png',
  repair: 'assets/icons/repair.png',
  evolve: 'assets/icons/evolve.png',
  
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
  
  bossReef: 'assets/art/p24/runtime/bosses/boss_reef_p1.png',
  bossIce: 'assets/art/p24/runtime/bosses/boss_ice_p1.png',
  bossVillage: 'assets/art/p24/runtime/bosses/boss_village_p1.png',
  bossGraveyard: 'assets/art/p24/runtime/bosses/boss_graveyard_p1.png',
  bossTrench: 'assets/art/p24/runtime/bosses/boss_trench_p1.png',
  mapLagoon: 'assets/art/codex/map_lagoon.png',
  mapStrait: 'assets/art/codex/map_strait.png',
  mapIsles: 'assets/art/codex/map_isles.png',
  mapAbyss: 'assets/art/codex/map_abyss.png',
  mapVortex: 'assets/art/codex/map_vortex.png',
  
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
  
  mode_endless: 'assets/art/icons/mode_endless.png',
  mode_no_supply: 'assets/art/icons/mode_no_supply.png',
  mode_bare_hull: 'assets/art/icons/mode_bare_hull.png',
  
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
  
  
  fishCommonArt: 'assets/art/codex/fish_common_art.png',
  fishSwiftArt: 'assets/art/codex/fish_swift_art.png',
  fishArmoredArt: 'assets/art/codex/fish_armored_art.png',
  fishPoisonArt: 'assets/art/codex/fish_poison_art.png',
  fishPufferArt: 'assets/art/codex/fish_puffer_art.png',
  fishEelArt: 'assets/art/codex/fish_eel_art.png',
  fishAnglerArt: 'assets/art/codex/fish_angler_art.png',
  fishHerringArt: 'assets/art/codex/fish_herring_art.png',
  fishEliteArt: 'assets/art/codex/fish_elite_art.png',
  
  bossReefClose: 'assets/art/p24/runtime/bosses/boss_reef_p2.png',
  bossIceClose: 'assets/art/p24/runtime/bosses/boss_ice_p2.png',
  bossVillageClose: 'assets/art/p24/runtime/bosses/boss_village_p2.png',
  bossGraveyardClose: 'assets/art/p24/runtime/bosses/boss_graveyard_p2.png',
  bossTrenchClose: 'assets/art/p24/runtime/bosses/boss_trench_p2.png',
  
  statRuns: 'assets/art/icons/stat_runs.png',
  statWinrate: 'assets/art/icons/stat_winrate.png',
  statBestkills: 'assets/art/icons/stat_bestkills.png',
  statBestscore: 'assets/art/icons/stat_bestscore.png',
  statLongest: 'assets/art/icons/stat_longest.png',
  statBosskills: 'assets/art/icons/stat_bosskills.png',
  
  bossBeast: 'assets/art/boss/boss_beast.png',
  bossNest: 'assets/art/boss/boss_nest.png',
  coverNoSupply: 'assets/art/covers/cover_no_supply.png',
  coverBareHull: 'assets/art/covers/cover_bare_hull.png',
  coverStory: 'assets/art/covers/cover_story.png',
  coverCoop: 'assets/art/covers/cover_coop.png',
  coverEndless: 'assets/art/covers/cover_endless.png',
};

// P24-CARDUI 升级选卡 v2 图标/背景：随 ensureIcons 预热，首帧即可用
Object.assign(ICONS, P24_CARDUI_SPRITES);

export class Images {
  constructor(opts = {}) {
    this._imgs = {};
    this._iconsLoaded = false;
    this.low = !!opts.low; 
    
    
    this.p20 = new P20Atlas();
    this._p20Loading = null;
    this._p20Hud = null;
    this._artPkg = null;
    this._artReady = false; 
  }

  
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

  
  ensureP20() {
    if (this.p20.manifest) return Promise.resolve(this.p20);
    if (this._p20Loading) return this._p20Loading;
    this._p20Loading = this.p20.load().then(() => this.p20).catch(() => null);
    return this._p20Loading;
  }

  
  ensureP20Group(group) {
    const groups = Array.isArray(group) ? group : [group];
    return this.ensureP20().then((atlas) => {
      if (!atlas) return null;
      
      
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
    
    for (const id of Object.keys(SPRITES)) {
      if (LAZY_SPRITES.has(id) || P20_ON_DEMAND.has(id)) continue;
      this.load(id, SPRITES[id]);
    }
    this.load('keyart', this.low ? 'assets/art/p24/bg/keyart_1024.jpg' : 'assets/art/p24/bg/keyart.jpg');
    
    
    if (!this._iconsLoaded) {
      const kick = () => this.ensureIcons();
      if (typeof setTimeout === 'function') setTimeout(kick, 1200);
      else kick();
    }
    
    if (!this._extraLoaded && !this._extraLoading) {
      const kick = () => this.ensureExtra();
      if (typeof setTimeout === 'function') setTimeout(kick, 1800);
      else kick();
    }
    
    if (!this._p20Hud && typeof setTimeout === 'function') setTimeout(() => this.ensureP20Hud(), 1600);
  }

  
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

  
  
  ensureIcons() {
    if (this._iconsLoaded) return;
    this._iconsLoaded = true;
    this._warming = true; 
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

  
  _warm(img) {
    if (this._warmCtx === undefined) {
      try {
        const cv = tt.createCanvas();
        cv.width = 32; cv.height = 32;
        this._warmCtx = cv.getContext('2d');
      } catch (e) { this._warmCtx = null; }
    }
    if (!this._warmCtx) return;
    try { this._warmCtx.drawImage(img, 0, 0, 24, 24); } catch (e) {  }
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
        
        // 加载完成即预热（含大图/懒加载 Boss 立绘），把首帧同步解码移出战斗帧
        this._warm(img);
        if (typeof img.decode === 'function') {
          try { img.decode().catch(() => {}); } catch (e) {  }
        }
      };
      img.onerror = () => { img.__ready = false; };
      img.src = src;
      this._imgs[id] = img;
    } catch (e) {
      
    }
  }

  get(id) {
    if (P20_ON_DEMAND.has(id) && !this._imgs[id]) this.load(id, SPRITES[id]);
    
    
    if (LAZY_SPRITES.has(id) && !this._imgs[id]) this.load(id, SPRITES[id] || ICONS[id]);
    if (!this._iconsLoaded && ICONS[id]) this.ensureIcons();
    const img = this._imgs[id];
    return img && img.__ready ? img : null;
  }
}
