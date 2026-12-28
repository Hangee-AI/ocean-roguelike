

import { CONFIG } from './config.js';
import { LonglineGame } from './longline.js';
import { WorldSave } from './worldsave.js';
import { WorldMap } from './worldmap.js';
import { evaluateWorld, namesOf } from './achievements.js';
import {
  WORLD, REGIONS, REGION_ORDER, clueForRegion, storyForRegion, regionForBlueprint, worldRelicRate,
} from './worlddata.js';

export class WorldGame extends LonglineGame {
  constructor(canvas, systemInfo) {
    super(canvas, systemInfo);
    this.worldSave = new WorldSave();
    this.world = new WorldMap(this.worldSave, this.images);
    this.world.setViewport(this.viewW, this.viewH, this.safe);
    this._syncSaveNotices();
    this._worldStyle = null;    
    this._worldRegion = null;   
    this._worldQuick = false;   
    this._worldTide = 0;        
    this._launching = false;
    this._worldPerks = [];      
    this._perkPend = 0;         

    
    const baseTap = this.input.onTap;
    this.input.onTap = (x, y, primary = true) => {
      if (this.scene === 'world') {
        this.sound.unlock();
        if (!primary) return true;
        this.sound.play('ui');
        const sa = this.safe || { top: 0, left: 0 };
        const act = this.world.onTap(x - (sa.left || 0), y - (sa.top || 0));
        this._worldAction(act);
        return true;
      }
      return baseTap(x, y, primary);
    };
  }

  
  enterWorld() {
    if (this.scene === 'game' || this.scene === 'result') return;
    try { this.worldSave.reload(); } catch (e) {  }
    this.world.sync(this.worldSave);
    this.world.mode = 'story';
    this.world.selectRecommended();
    this.scene = 'world';
    this.input.enabled = false;
    this.result.close();
    this._worldToast = null;
    this._openEntryStory();
    this._checkWorldAch(false);
  }

  
  _checkWorldAch(announce = true) {
    if (!this.worldSave || !this.archive) return [];
    let ids = [];
    try { ids = evaluateWorld(this.worldSave); } catch (e) { return []; }
    const data = this.archive.data || (this.archive.data = {});
    if (!data.ach || typeof data.ach !== 'object') data.ach = {};
    const fresh = ids.filter((id) => !data.ach[id]);
    if (!fresh.length) return [];
    for (const id of fresh) data.ach[id] = { at: Date.now(), run: data.runs | 0 };
    try { this.archive.save(); } catch (e) {  }
    if (this.menu && this.menu.archive) { try { this.menu.archive.reload(); } catch (e) {  } }
    if (announce && this.result && this.result.active && this.result.flashNotice) {
      try { this.result.flashNotice(`探索成就 · ${namesOf(fresh).join(' / ')}`, 4); } catch (e) {  }
    }
    return fresh;
  }

  
  
  _openEntryStory() {
    const s = this.worldSave;
    if (!s) return false;
    for (const id of REGION_ORDER) {
      const r = s.region(id);
      if (!r || !r.cleared) continue;
      const node = storyForRegion(id, 'clear');
      if (node && !s.hasStory(node.id)) return this.world.openStory(node.id, { mode: 'info' });
    }
    for (const id of REGION_ORDER) {
      if (!s.isLocated(id)) continue;
      const node = storyForRegion(id, 'intro');
      if (node && !s.hasStory(node.id)) return this.world.openStory(node.id, { mode: 'info' });
    }
    return false;
  }

  _worldAction(act) {
    if (!act) return;
    if (act.type === 'back') { this._toMenu(); return; }
    if (act.type === 'launch') this.launchRegion(act.regionId, !!act.quick);
  }

  
  
  launchRegion(regionId, quick = false) {
    const region = REGIONS[regionId];
    if (!region) return false;
    const r = this.worldSave.region(regionId);
    if (!r) return false;
    if (quick) {
      if (r.state !== 'surveyed') return false;
    } else if (!this.worldSave.isLaunchable(regionId)) {
      return false;
    }

    
    if (!quick) {
      const intro = storyForRegion(regionId, 'intro');
      if (intro && !this.worldSave.hasStory(intro.id)) {
        if (this.world.openStory(intro.id, { mode: 'launch', regionId, quick: false })) return true;
      }
    }

    if (!quick && this.world && this.world.beginVoyage) {
      const started = this.world.beginVoyage(regionId, () => {
        if (this.scene === 'world') this._doLaunchRegion(regionId, false);
      });
      if (started) return true;
    }
    return this._doLaunchRegion(regionId, quick);
  }

  
  _doLaunchRegion(regionId, quick = false) {
    const region = REGIONS[regionId];
    if (!region) return false;
    const cm = this.menu.modes[this.menu.selectedMode];
    if (!cm || cm.locked || cm.mapEntry || cm.id === 'solo') {
      const mi = this.menu.modes.findIndex((m) => m.id === 'solo');
      if (mi >= 0) this.menu.selectedMode = mi;
    }

    this._worldRegion = regionId;
    this._worldQuick = !!quick;
    this._worldStyle = region.styleId;
    this._worldTide = this.worldSave && this.worldSave.tideTier ? this.worldSave.tideTier(regionId) : 0;
    
    this._noviceArmed = true;
    const bp = region.blueprint;
    this._pendingGoal = quick
      ? `去${region.name}快速采一船遗物：撑到 2:50 撤离`
      : `去${region.name}取回${bp ? bp.name : '海图图纸'}：撑到 2:50 撤离`;
    this._launching = true;
    this._worldReady = false;
    this._bake = null;
    try { this._ensureWorld(); } catch (e) { this._worldReady = false; }
    this.startRun();
    this._launching = false;
    return true;
  }

  
  startRun() {
    if (!this._worldRegion && !this._p25ForceStyle) {
      this._worldQuick = false;
      this._worldStyle = null;
      this._worldTide = 0;
    }
    super.startRun();
  }

  
  _prepareAgain() {
    this._keepWorldForPrep = true;
    this._toMenu();
    this._keepWorldForPrep = false;
    if (this.menu && typeof this.menu.openPrep === 'function') this.menu.openPrep({ from: 'again' });
  }

  
  _toMenu() {
    if (this._keepWorldForPrep) {
      super._toMenu();
      try { if (this.worldSave) { this.worldSave.reload(); this.world.sync(this.worldSave); } } catch (e) {  }
      return;
    }
    const fromWorld = !!this._worldRegion && !this._worldQuick;
    this._worldRegion = null;
    this._worldQuick = false;
    this._worldStyle = null;
    this._worldTide = 0;
    super._toMenu();
    try { if (this.worldSave) { this.worldSave.reload(); this.world.sync(this.worldSave); } } catch (e) {  }
    if (fromWorld) this.enterWorld();
  }

  update(dt) {
    if (this.scene === 'world') {
      this.world.setViewport(this.viewW, this.viewH, this.safe);
      this.world.update(dt);
      return;
    }
    super.update(dt);
    
    if (this._perkPend > 0) {
      this._perkPend -= dt;
      if (this._perkPend <= 0) {
        if (this.hud && this.hud.intro) this._perkPend = 0.4;
        else this._showPerkBanner();
      }
    }
  }

  render() {
    if (this.scene === 'world' && this.world) {
      const ui = this.ctx;
      const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const uw = Math.max(1, this.viewW - (sa.left || 0) - (sa.right || 0));
      const uh = Math.max(1, this.viewH - (sa.top || 0) - (sa.bottom || 0));
      this.world.setViewport(this.viewW, this.viewH, this.safe);
      ui.save();
      ui.translate(sa.left || 0, sa.top || 0);
      this.world.render(ui);
      ui.restore();
      if (this._pendingStart) this._renderBakeOverlay(ui);
      return;
    }
    super.render();
  }

  
  _resetRun() {
    this._bpTurn = 0;
    this._nextStep = null;
    super._resetRun();
    this._worldPerks = [];
    if (this._worldRegion) this._applyWorldPerks();
  }

  _startRunNow() {
    super._startRunNow();
    this._perkPend = this._worldPerks.length ? 0.2 : 0;
    
    if (this._perkPend > 0 && this._shipRuleBanner) this._shipRuleBanner.at = 5.4;
  }

  _showPerkBanner() {
    this._perkPend = 0;
    if (!this._worldPerks.length || !this.hud || !this.hud.onEvent) return;
    try {
      this.hud.onEvent({
        type: 'banner',
        text: `图纸生效 · ${this._worldPerks.join(' / ')}`,
        color: '#8fc4b0',
        long: true,
      });
    } catch (e) {  }
  }

  
  
  
  _applyWorldPerks() {
    const p = this.players && this.players[0];
    if (!p || !p.weapons || !this.worldSave) return;
    this._bpTurn = 0;
    const ids = this.worldSave.blueprintIds ? this.worldSave.blueprintIds() : [];
    for (const id of ids) {
      const region = regionForBlueprint(id);
      const bp = region && region.blueprint;
      
      if (!bp || bp.kind === 'ship') continue;
      const perk = bp.perk;
      if (!perk) continue;
      let label = '';
      if (perk.weapon && p.weapons[perk.weapon] !== undefined) {
        const lv = Math.max(1, perk.level | 0, p.weapons[perk.weapon] | 0);
        p.weapons[perk.weapon] = lv;
        const comp = p[perk.weapon];
        if (comp && comp.setLevel) comp.setLevel(lv);
        const wn = (CONFIG.weapons[perk.weapon] || {}).name || perk.weapon;
        label = `${bp.name}：${bp.short || wn}`;
      }
      if (perk.turn && p.ship) {
        p.ship.attrTurn = (p.ship.attrTurn || 0) + perk.turn;
        this._bpTurn += perk.turn;
      }
      
      if (perk.speed && p.ship) p.ship.metaSpeed = (p.ship.metaSpeed || 0) + perk.speed;
      
      if (perk.hull && p.ship) {
        const add = p.ship.maxHp * perk.hull;
        p.ship.maxHp += add;
        p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + add);
      }
      if (!label && (perk.turn || perk.speed || perk.hull)) label = `${bp.name}：${bp.short || bp.effect}`;
      if (label) this._worldPerks.push(label);
    }
  }

  
  _finishRun(win) {
    const regionId = this._worldRegion;
    const quick = this._worldQuick;
    const egLayer = this._eg ? this._eg.layer : 1;
    super._finishRun(win);
    const p = this._pending;
    if (!p) return;
    
    if (egLayer >= 2) return;
    if (quick) {
      p.relics = Math.max(0, Math.round(p.relics * WORLD.quickRelicRate));
      if (!p.win) p.relics = Math.max(0, Math.round(p.relics * WORLD.failRelicRate));
      this._nextStep = null;
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) {  }
        try { this.result.flashNotice(`快速航行 · 遗物按 ${Math.round(WORLD.quickRelicRate * 100)}% 结算`); } catch (e) {  }
      }
      if (typeof this._onPendingChanged === 'function') {
        try { this._onPendingChanged(); } catch (e) {  }
      }
      return;
    }
    
    if (regionId && p.win) {
      const res = this._settleWorld(p, regionId);
      if (res) {
        this._nextStep = this._makeWinStep(res, regionId);
        if (this.result && this.result.active) {
          try { this.result.refresh(this._resultStats()); } catch (e) {  }
          try { this.result.flashNotice(this._unlockNotice(res), 9, true); } catch (e) {  }
        }
      }
    } else if (regionId) {
      
      if (!p.win) {
        p.relics = Math.max(0, Math.round((p.relics | 0) * WORLD.failRelicRate));
        if (typeof this._onPendingChanged === 'function') {
          try { this._onPendingChanged(); } catch (e) {  }
        }
      }
      
      this._nextStep = this._makeFailStep(regionId);
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) {  }
      }
    }
  }

  
  _makeWinStep(res, regionId) {
    const info = REGIONS[regionId];
    const lines = [];
    const shipBp = !!(res.unlocked && res.unlocked.kind === 'ship');
    if (res.unlocked) {
      lines.push(shipBp
        ? `${res.unlocked.name}：${res.unlocked.short || res.unlocked.effect}，已解锁 · 在船型页设为在用`
        : `${res.unlocked.name}：${res.unlocked.short || res.unlocked.effect}，下次启航自动生效`);
    }
    if (res.nextRegion && res.located) {
      lines.push(`${REGIONS[res.nextRegion].name}的雾散开一角，海图上已点亮`);
    } else if (res.clue) {
      lines.push(`${res.clue.typeName}「${res.clue.title}」 ${res.clueProgress}/${res.clue.total}`);
    } else if (res.progress) {
      lines.push(`${info.name}测绘 ${res.progress}/${WORLD.surveyMax}`);
    }
    if (res.ending) lines.push('航线收束 · 自由探索已开启');
    if (!lines.length) lines.push('已测绘海域可反复启航，继续刷图纸与遗物');
    const title = res.nextRegion && res.located
      ? `下一步 · ${REGIONS[res.nextRegion].name}已点亮`
      : res.ending ? '下一步 · 航线收束，自由探索' : '下一步 · 回海图选下一片海';
    
    let short = '';
    if (res.unlocked) short = shipBp
      ? `${res.unlocked.name}：已解锁 · 船型页设为在用`
      : `${res.unlocked.name}：${res.unlocked.short || '下次启航生效'}`;
    if (res.nextRegion && res.located) {
      short += `${short ? ' · ' : ''}${REGIONS[res.nextRegion].name}已点亮`;
    }
    if (!short) short = lines.join(' · ');
    return { title, short, lines };
  }

  _makeFailStep(regionId) {
    const info = REGIONS[regionId];
    const cur = info ? this.worldSave.region(regionId) : null;
    const before = cur ? (cur.progress | 0) : 0;
    const after = WORLD.materialToSurvey ? Math.min(WORLD.surveyMax, before + 1) : before;
    const bp = info && info.blueprint;
    const lines = [];
    if (WORLD.materialToSurvey) lines.push(`回港后${info.name}测绘 ${before}→${after}/${WORLD.surveyMax}`);
    if (bp) lines.push(`撑到 2:50 就能带走${bp.name}`);
    const short = WORLD.materialToSurvey
      ? `测绘 ${after}/${WORLD.surveyMax} · 再闯一潮带走${bp ? '图纸' : '遗物'}`
      : '再闯一潮 · 撑到 2:50 撤离';
    return { title: '下一步 · 再来一潮', short, lines };
  }

  
  _resultStats(opts = {}) {
    const s = super._resultStats(opts);
    if (s && this._nextStep && (!this._eg || this._eg.layer < 2)) {
      s.nextStep = { ...this._nextStep };
      if (!s.win && s.nearMiss && s.nearMiss.hpGap) {
        s.nextStep.short = `${s.nextStep.short} · 差 ${s.nearMiss.hpGap} 血`;
      }
    }
    return s;
  }

  _unlockNotice(res) {
    const parts = [];
    if (res.unlocked) {
      parts.push(res.unlocked.kind === 'ship'
        ? `${res.unlocked.name}：已解锁 · 船型页设为在用`
        : `${res.unlocked.name}：${res.unlocked.short || '已解锁'}`);
    }
    if (res.nextRegion && res.located) {
      parts.push(`${REGIONS[res.nextRegion].name}已点亮`);
    } else if (res.clue) {
      parts.push(`${res.clue.typeName}「${res.clue.title}」 ${res.clueProgress}/${res.clue.total}`);
    }
    if (res.ending) parts.push('航线收束 · 回港看结局');
    if (!parts.length && res.progress) parts.push(`测绘 ${res.progress}/${WORLD.surveyMax}`);
    return parts.length ? `本局收获 · ${parts.join(' · ')}` : '';
  }

  
  
  
  
  
  _advanceStoryClue(regionId, { firstClear = false, win = false } = {}) {
    const info = REGIONS[regionId];
    if (!info || !info.next) return null;
    const cur = this.worldSave.region(regionId);
    if (!cur || !cur.cleared) return null;        
    const next = info.next;
    if (this.worldSave.isLocated(next)) return null;
    const clue = clueForRegion(next);
    if (!clue) {
      const located = this.worldSave.locate(next);
      return { nextRegion: next, clue: null, clueProgress: 0, located };
    }
    const before = this.worldSave.clueProgress(clue.id);
    let add = 0;
    if (firstClear) add = clue.total - before;    
    else if (win) add = 1;                        
    if (add === 0 && this.worldSave.clueMiss() >= WORLD.cluePity) {
      add = clue.total - before;                  
    }
    if (add > 0) {
      this.worldSave.addClue(clue.id, add);
      this.worldSave.resetClueMiss();
    } else {
      this.worldSave.bumpClueMiss();
    }
    const clueProgress = this.worldSave.clueProgress(clue.id);
    let located = false;
    if (clueProgress >= clue.total) located = this.worldSave.locate(next);
    return { nextRegion: next, clue, clueProgress, located };
  }

  
  _settleWorld(p, regionId) {
    const info = REGIONS[regionId];
    const before = this.worldSave.region(regionId);
    if (!info || !before) return null;
    
    const clearsBefore = before.clears | 0;
    const dailyBefore = this.worldSave.dailyRuns(regionId);
    const rate = worldRelicRate({ win: true, clears: clearsBefore, dailyRuns: dailyBefore });
    if (rate < 1) {
      p.relics = Math.max(0, Math.round((p.relics | 0) * rate));
      if (typeof this._onPendingChanged === 'function') {
        try { this._onPendingChanged(); } catch (e) {  }
      }
    }
    const wasCleared = !!before.cleared;
    const first = !!(p.win && !wasCleared);
    const gain = WORLD.materialToSurvey
      ? 1 + (p.win ? 1 : 0) + (p.bossKills ? 1 : 0)
      : 0;
    this.worldSave.addSurvey(regionId, gain, { cleared: !!p.win, boss: !!p.bossKills });
    let unlocked = null;
    if (first && info.blueprint && this.worldSave.addBlueprint(info.blueprint.id)) {
      unlocked = info.blueprint;
    }
    
    if (first && !info.next) this.worldSave.data.story.ending = true;
    const adv = this._advanceStoryClue(regionId, { firstClear: first, win: !!p.win });
    this.worldSave.bumpDailyRun(regionId);
    this.worldSave.save();
    this.worldSave.reload();
    this.world.sync(this.worldSave);
    this.world.selectRecommended();
    if (this.world._layout) this.world._layout();
    this._checkWorldAch(true);
    const after = this.worldSave.region(regionId);
    return {
      firstClear: first,
      ending: first && !info.next,
      unlocked,
      nextRegion: adv ? adv.nextRegion : null,
      clue: adv ? adv.clue : null,
      clueProgress: adv ? adv.clueProgress : 0,
      located: adv ? adv.located : false,
      progress: after ? after.progress : before.progress,
      rate,
    };
  }

  
  _settleRun() {
    const p = this._pending;
    const regionId = this._worldRegion;
    const quick = this._worldQuick;
    const eg = p && p.endgame;
    const rank = super._settleRun();
    if (p && regionId && !quick && !p.win && (!eg || (eg.layer | 0) < 2)) {
      try {
        const gain = WORLD.materialToSurvey ? 1 : 0;
        this.worldSave.addSurvey(regionId, gain, { cleared: false, boss: !!p.bossKills });
        const adv = this._advanceStoryClue(regionId, { firstClear: false, win: false });
        this.worldSave.bumpDailyRun(regionId);
        this.worldSave.save();
        this.worldSave.reload();
        this.world.sync(this.worldSave);
        this.world.selectRecommended();
        this._checkWorldAch(true);
        if (adv && adv.clue && this.result && this.result.active && this.result.flashNotice) {
          const tail = adv.located ? `→ ${REGIONS[adv.nextRegion].name}已定位` : ` ${adv.clueProgress}/${adv.clue.total}`;
          this.result.flashNotice(`残图保底 · ${adv.clue.title}${tail}`, 5);
        }
      } catch (e) {  }
    }
    
    return rank;
  }
}
