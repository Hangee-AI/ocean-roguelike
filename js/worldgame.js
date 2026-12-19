// 世界层入口：独立挂在 LonglineGame 之上，只接管 scene === 'world'。
// 主菜单「海图」进入；点已定位区域启航进入现有标准幸存者局；结算后回写测绘度/图纸。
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
    this._worldStyle = null;    // 本次启航强制使用的地图模板 id
    this._worldRegion = null;   // 本次启航的区域 id
    this._worldQuick = false;   // 是否快速模式（不写探索档）
    this._worldTide = 0;        // P18-B5：本次启航的潮汐难度档位（0/1/2，来自海图选档）
    this._launching = false;
    this._worldPerks = [];      // 本次启航生效的图纸效果（用于开局横幅）
    this._perkPend = 0;         // 图纸横幅延迟：等开局海图引入结束再显示

    // scene === 'world' 时接管点击；其余场景仍走 game.js 原逻辑（菜单/局内/结算）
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

  // 主菜单 → 海图
  enterWorld() {
    if (this.scene === 'game' || this.scene === 'result') return;
    try { this.worldSave.reload(); } catch (e) { /* 坏档回落已在 WorldSave 内处理 */ }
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

  // M5 探索成就：世界档变化后补记；silent 用于进海图时静默补发旧档
  _checkWorldAch(announce = true) {
    if (!this.worldSave || !this.archive) return [];
    let ids = [];
    try { ids = evaluateWorld(this.worldSave); } catch (e) { return []; }
    const data = this.archive.data || (this.archive.data = {});
    if (!data.ach || typeof data.ach !== 'object') data.ach = {};
    const fresh = ids.filter((id) => !data.ach[id]);
    if (!fresh.length) return [];
    for (const id of fresh) data.ach[id] = { at: Date.now(), run: data.runs | 0 };
    try { this.archive.save(); } catch (e) { /* 落库失败不影响回港 */ }
    if (this.menu && this.menu.archive) { try { this.menu.archive.reload(); } catch (e) { /* ignore */ } }
    if (announce && this.result && this.result.active && this.result.flashNotice) {
      try { this.result.flashNotice(`探索成就 · ${namesOf(fresh).join(' / ')}`, 4); } catch (e) { /* ignore */ }
    }
    return fresh;
  }

  // 进海图时自动补看：首通收束（含结局）优先，其次区域引子。
  // 只弹一次，关闭即记为已读；五区按剧情顺序依次补。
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

  // 启航：先播一段船沿航线移动的短动画，再按区域 styleId 重烘地图、走现有 startRun。
  // 快速模式保持原来的一键直开（它本来就不经过海图）。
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

    // 区域引子：还没读过时，先在启航前弹一次；关闭剧情卡即视为已读并直接启航。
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

  // 动画结束（或快速模式）后真正开局。世界启航固定单人标准局；船型沿用菜单当前选择。
  _doLaunchRegion(regionId, quick = false) {
    const region = REGIONS[regionId];
    if (!region) return false;
    const mi = this.menu.modes.findIndex((m) => m.id === 'solo');
    if (mi >= 0) this.menu.selectedMode = mi;

    this._worldRegion = regionId;
    this._worldQuick = !!quick;
    this._worldStyle = region.styleId;
    this._worldTide = this.worldSave && this.worldSave.tideTier ? this.worldSave.tideTier(regionId) : 0;
    // 海图启航同样是“玩家主动开始”：首局也要吃到新手护航与局内引导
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

  // 普通入口（菜单/测试）重置世界上下文；世界启航与「再闯一潮」都保留同一区域。
  startRun() {
    if (!this._worldRegion) {
      this._worldQuick = false;
      this._worldStyle = null;
      this._worldTide = 0;
    }
    super.startRun();
  }

  // P21-18 再战：保留本次海域上下文，但先回战前备战确认/修改配置再出航
  _prepareAgain() {
    this._keepWorldForPrep = true;
    this._toMenu();
    this._keepWorldForPrep = false;
    if (this.menu && typeof this.menu.openPrep === 'function') this.menu.openPrep({ from: 'again' });
  }

  // 结算后回港：剧情航次直接回到海图，让玩家看到「下一步」而不是先回主菜单。
  _toMenu() {
    if (this._keepWorldForPrep) {
      super._toMenu();
      try { if (this.worldSave) { this.worldSave.reload(); this.world.sync(this.worldSave); } } catch (e) { /* ignore */ }
      return;
    }
    const fromWorld = !!this._worldRegion && !this._worldQuick;
    this._worldRegion = null;
    this._worldQuick = false;
    this._worldStyle = null;
    this._worldTide = 0;
    super._toMenu();
    try { if (this.worldSave) { this.worldSave.reload(); this.world.sync(this.worldSave); } } catch (e) { /* ignore */ }
    if (fromWorld) this.enterWorld();
  }

  update(dt) {
    if (this.scene === 'world') {
      this.world.setViewport(this.viewW, this.viewH, this.safe);
      this.world.update(dt);
      return;
    }
    super.update(dt);
    // 图纸横幅让位给开局海图引入（HUD 在 intro 期间不画 banner），等引入结束再报。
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

  // 世界启航的每局重置：在原有玩家/武器建好之后，叠加已解锁图纸的效果。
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
    // 有图纸横幅时把船型规则横幅往后错开，避免同帧覆盖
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
    } catch (e) { /* 横幅失败不影响开局 */ }
  }

  // 图纸效果：只读取世界档，不改 config 平衡值；同一图纸每局生效一次。
  // 属性点死系统已删（P19-10）：图纸的转向加成直接写进 ship.attrTurn，不会再有刷新覆盖。
  // 非船型蓝图（武器/被动）在世界启航时全局生效；船型蓝图只跟"设为在用"的船走本船规则。
  _applyWorldPerks() {
    const p = this.players && this.players[0];
    if (!p || !p.weapons || !this.worldSave) return;
    this._bpTurn = 0;
    const ids = this.worldSave.blueprintIds ? this.worldSave.blueprintIds() : [];
    for (const id of ids) {
      const region = regionForBlueprint(id);
      const bp = region && region.blueprint;
      // 船型蓝图只在"船型页设为在用"时由本船规则生效，解锁后不做全局增益。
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
      // 航速走 metaSpeed：它不会被属性点刷新覆盖，图纸加成整局都在。
      if (perk.speed && p.ship) p.ship.metaSpeed = (p.ship.metaSpeed || 0) + perk.speed;
      // 被动强化：船体上限；同时补满新增的那一截，开局就能感到更抗打。
      if (perk.hull && p.ship) {
        const add = p.ship.maxHp * perk.hull;
        p.ship.maxHp += add;
        p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + add);
      }
      if (!label && (perk.turn || perk.speed || perk.hull)) label = `${bp.name}：${bp.short || bp.effect}`;
      if (label) this._worldPerks.push(label);
    }
  }

  // 快速模式：不给图纸/线索/测绘度，遗物按比例结算（默认 60%）
  _finishRun(win) {
    const regionId = this._worldRegion;
    const quick = this._worldQuick;
    const egLayer = this._eg ? this._eg.layer : 1;
    super._finishRun(win);
    const p = this._pending;
    if (!p) return;
    // 终局第 2/3 层独立结算：不再改写世界档/图纸/测绘（第 1 层已在层间落库）
    if (egLayer >= 2) return;
    if (quick) {
      p.relics = Math.max(0, Math.round(p.relics * WORLD.quickRelicRate));
      if (!p.win) p.relics = Math.max(0, Math.round(p.relics * WORLD.failRelicRate));
      this._nextStep = null;
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) { /* 展示失败不影响落库 */ }
        try { this.result.flashNotice(`快速航行 · 遗物按 ${Math.round(WORLD.quickRelicRate * 100)}% 结算`); } catch (e) { /* ignore */ }
      }
      if (typeof this._onPendingChanged === 'function') {
        try { this._onPendingChanged(); } catch (e) { /* ignore */ }
      }
      return;
    }
    // 胜利当帧就写世界档：结算页能立即看到图纸/线索/下一区，退出 App 也不丢。
    if (regionId && p.win) {
      const res = this._settleWorld(p, regionId);
      if (res) {
        this._nextStep = this._makeWinStep(res, regionId);
        if (this.result && this.result.active) {
          try { this.result.refresh(this._resultStats()); } catch (e) { /* 展示失败不影响落库 */ }
          try { this.result.flashNotice(this._unlockNotice(res), 9, true); } catch (e) { /* 展示失败不影响落库 */ }
        }
      }
    } else if (regionId) {
      // 失败返还：沉船仍带回 50% 已拾取遗物（快速模式在上面已先乘 60%）
      if (!p.win) {
        p.relics = Math.max(0, Math.round((p.relics | 0) * WORLD.failRelicRate));
        if (typeof this._onPendingChanged === 'function') {
          try { this._onPendingChanged(); } catch (e) { /* ignore */ }
        }
      }
      // 失败：还没落库，但结算页也要明确指向“下一步”（回港 +1 测绘，再来一潮）
      this._nextStep = this._makeFailStep(regionId);
      if (this.result && this.result.active) {
        try { this.result.refresh(this._resultStats()); } catch (e) { /* 展示失败不影响原有结算 */ }
      }
    }
  }

  // 结算页的“下一步”：这片海散了多少雾、哪片海亮了、图纸下次启航怎么生效。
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
    // 卡片正文只留“图纸怎么用 + 哪片海亮了”，完整清单仍在 lines 里供其他入口使用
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

  // 把世界层的“下一步”塞进结算数据；result.js 只在存在时多画一块，不影响普通模式。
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

  // 线索保底（说清版）：
  //   · 只有"当前区已通关"才会给出下一区线索，失败航次不会跳过当前区；
  //   · 首通一次把线索补齐（碎片类同样是首通拼齐 3 片），所以每区首通必定位下一区；
  //   · 兜底：若旧档/异常导致首通后线索仍缺，连续 2 次返航没推进，第 3 次直接补齐。
  // 结论：主线不会因为随机/掉落卡住，最多 1 次首通 + 2 次返航兜底。
  _advanceStoryClue(regionId, { firstClear = false, win = false } = {}) {
    const info = REGIONS[regionId];
    if (!info || !info.next) return null;
    const cur = this.worldSave.region(regionId);
    if (!cur || !cur.cleared) return null;        // 没通关当前区，不提前定位下一区
    const next = info.next;
    if (this.worldSave.isLocated(next)) return null;
    const clue = clueForRegion(next);
    if (!clue) {
      const located = this.worldSave.locate(next);
      return { nextRegion: next, clue: null, clueProgress: 0, located };
    }
    const before = this.worldSave.clueProgress(clue.id);
    let add = 0;
    if (firstClear) add = clue.total - before;    // 首通必补齐（碎片一次拼齐）
    else if (win) add = 1;                        // 重复通关顺手补 1（不影响已定位）
    if (add === 0 && this.worldSave.clueMiss() >= WORLD.cluePity) {
      add = clue.total - before;                  // 酒馆保底：直接补齐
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

  // 首通写回：测绘度、图纸、下一区线索；线索未集齐时只给碎片，不提前定位。
  _settleWorld(p, regionId) {
    const info = REGIONS[regionId];
    const before = this.worldSave.region(regionId);
    if (!info || !before) return null;
    // 防刷：首通 100%；重复 60%/30%；每区每天前 3 局按比例，之后固定 30%
    const clearsBefore = before.clears | 0;
    const dailyBefore = this.worldSave.dailyRuns(regionId);
    const rate = worldRelicRate({ win: true, clears: clearsBefore, dailyRuns: dailyBefore });
    if (rate < 1) {
      p.relics = Math.max(0, Math.round((p.relics | 0) * rate));
      if (typeof this._onPendingChanged === 'function') {
        try { this._onPendingChanged(); } catch (e) { /* 快照同步失败不影响结算 */ }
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
    // 终点区域首通即视为航线收束；结局卡仍然要读，但不会被"没读卡"卡住自由探索。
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

  // 结算：失败航次补测绘度并推进残图保底；胜利已在 _finishRun 当帧落档，避免重复写。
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
      } catch (e) { /* 世界档写入失败不影响原有结算 */ }
    }
    // 不清世界上下文：结算页「再闯一潮」沿用同一区域；回港时由 _toMenu 清理。
    return rank;
  }
}
