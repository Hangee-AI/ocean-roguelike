






import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';
import {
  WORLD, REGION_ORDER, CLUES, CLUE_ORDER, BLUEPRINT_IDS, STORY, STORY_ORDER,
} from './worlddata.js';

const KEY = WORLD.key;
const VERSION = WORLD.version;
const FUTURE_TEXT = '大世界存档来自更高版本，已只读保护，不会覆盖原档';
const CORRUPT_TEXT = '大世界存档损坏，原档已备份，已回落到初始海图';

function blank() {
  const regions = {};
  for (const id of REGION_ORDER) {
    regions[id] = { state: 'unknown', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
  }
  
  regions.lagoon = { state: 'located', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
  const clues = {};
  for (const id of CLUE_ORDER) clues[id] = 0;
  
  clues.frag_lagoon = 1;
  return {
    v: VERSION,
    regions,
    clues,
    blueprints: [],
    
    story: { chapter: 1, stage: 1, ending: false, nodes: [] },
    pity: { clueMiss: 0 },
    daily: { day: '', runs: {} },
    
    tide: {},
    updatedAt: 0,
  };
}

function clampInt(v, a, b) {
  const n = Number(v) | 0;
  return Math.max(a, Math.min(b, n));
}


function dayKey(d = new Date()) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function regionState(v) {
  return v === 'surveyed' || v === 'located' ? v : 'unknown';
}

function readState() {
  const out = blank();
  try {
    const raw = readStored(KEY, '');
    const p = parseSaveRaw(raw);
    if (p.bad) {
      backupCorruptSave(KEY, raw);
      reportSaveNotice(KEY, 'corrupt', CORRUPT_TEXT);
      return { data: out, locked: false };
    }
    if (p.empty) return { data: out, locked: false };
    const d = p.data;
    if ((d.v | 0) > VERSION) {
      reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return { data: blank(), locked: true };
    }
    const oldV = d.v | 0;

    const src = d.regions && typeof d.regions === 'object' ? d.regions : {};
    for (const id of REGION_ORDER) {
      const r = src[id];
      if (!r || typeof r !== 'object') continue;
      const state = regionState(r.state);
      const progress = clampInt(r.progress, 0, WORLD.surveyMax);
      const cleared = !!r.cleared;
      out.regions[id] = {
        state: progress >= WORLD.surveyMax ? 'surveyed' : state,
        progress,
        cleared,
        boss: !!r.boss,
        firstClear: !!r.firstClear,
        
        clears: Math.max(cleared ? 1 : 0, clampInt(r.clears, 0, 999)),
      };
    }
    
    if (oldV < 2) {
      out.regions.isles = { state: 'unknown', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
      if (out.regions.lagoon.state === 'unknown') out.regions.lagoon.state = 'located';
    }

    const sc = d.clues && typeof d.clues === 'object' ? d.clues : {};
    for (const id of CLUE_ORDER) {
      if (sc[id] === undefined) continue;
      out.clues[id] = clampInt(sc[id], 0, CLUES[id].total);
    }
    out.clues.frag_lagoon = Math.max(1, out.clues.frag_lagoon | 0);

    const allow = new Set(BLUEPRINT_IDS);
    const bp = Array.isArray(d.blueprints) ? d.blueprints : [];
    out.blueprints = [...new Set(bp.filter((x) => typeof x === 'string' && allow.has(x)))];

    const story = d.story && typeof d.story === 'object' ? d.story : {};
    out.story.chapter = clampInt(story.chapter, 0, 99);
    out.story.stage = clampInt(story.stage, 0, 99);
    out.story.ending = !!story.ending;
    const known = new Set(STORY_ORDER);
    const nodes = Array.isArray(story.nodes) ? story.nodes : [];
    out.story.nodes = [...new Set(nodes.filter((x) => typeof x === 'string' && known.has(x)))];
    
    if (out.story.nodes.includes('isles_clear')) out.story.ending = true;

    const pity = d.pity && typeof d.pity === 'object' ? d.pity : {};
    out.pity.clueMiss = clampInt(pity.clueMiss, 0, 999);

    const daily = d.daily && typeof d.daily === 'object' ? d.daily : {};
    out.daily.day = typeof daily.day === 'string' ? daily.day.slice(0, 8) : '';
    const runs = daily.runs && typeof daily.runs === 'object' ? daily.runs : {};
    for (const id of REGION_ORDER) {
      if (runs[id] !== undefined) out.daily.runs[id] = clampInt(runs[id], 0, 999);
    }
    const tide = d.tide && typeof d.tide === 'object' ? d.tide : {};
    for (const id of REGION_ORDER) {
      if (tide[id] === undefined) continue;
      out.tide[id] = clampInt(tide[id], 0, 2);
    }
    out.updatedAt = Math.max(0, Number(d.updatedAt) || 0);
  } catch (e) {
    return { data: blank(), locked: false };
  }
  return { data: out, locked: false };
}

function write(data) {
  if (isFutureSave(KEY, VERSION)) {
    reportSaveNotice(KEY, 'future', FUTURE_TEXT);
    return false;
  }
  try { tt.setStorageSync(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
}

export class WorldSave {
  constructor() {
    const st = readState();
    this.data = st.data;
    this._locked = st.locked;
  }

  reload() {
    const st = readState();
    this.data = st.data;
    this._locked = st.locked;
    return this.data;
  }

  save() {
    if (this._locked || isFutureSave(KEY, VERSION)) {
      if (isFutureSave(KEY, VERSION)) reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return false;
    }
    this.data.updatedAt = Date.now();
    return write(this.data);
  }

  region(id) { return this.data.regions[id] || null; }
  stateOf(id) { const r = this.region(id); return r ? r.state : 'unknown'; }
  isLocated(id) { return this.stateOf(id) !== 'unknown'; }
  tideTier(id) { return Math.max(0, Math.min(2, (this.data.tide && this.data.tide[id]) | 0)); }
  setTide(id, tier) {
    if (!this.data.tide || typeof this.data.tide !== 'object') this.data.tide = {};
    this.data.tide[id] = Math.max(0, Math.min(2, tier | 0));
    return this.data.tide[id];
  }

  prevOf(id) {
    const i = REGION_ORDER.indexOf(id);
    return i > 0 ? REGION_ORDER[i - 1] : null;
  }

  nextOf(id) {
    const i = REGION_ORDER.indexOf(id);
    return i >= 0 && i < REGION_ORDER.length - 1 ? REGION_ORDER[i + 1] : null;
  }

  
  isLaunchable(id) {
    const r = this.region(id);
    if (!r || r.state === 'unknown') return false;
    if (!WORLD.storyForceOrder) return true;
    const prev = this.prevOf(id);
    return !prev || !!(this.region(prev) && this.region(prev).cleared);
  }

  
  recommended() {
    for (const id of REGION_ORDER) {
      const r = this.region(id);
      if (!r) continue;
      if (r.state === 'unknown') {
        const clue = CLUE_ORDER.find((k) => CLUES[k].leads === id);
        return clue ? { type: 'clue', id: clue, regionId: id } : null;
      }
      if (!r.cleared) return { type: 'region', id, regionId: id };
    }
    return { type: 'region', id: REGION_ORDER[REGION_ORDER.length - 1], regionId: REGION_ORDER[REGION_ORDER.length - 1] };
  }

  locate(id) {
    const r = this.region(id);
    if (!r) return false;
    if (r.state === 'unknown') { r.state = 'located'; return true; }
    return false;
  }

  addSurvey(id, n, flags = {}) {
    const r = this.region(id);
    if (!r) return null;
    const before = r.progress;
    r.progress = Math.max(0, Math.min(WORLD.surveyMax, before + Math.max(0, n | 0)));
    if (r.progress > 0 && r.state === 'unknown') r.state = 'located';
    if (r.progress >= WORLD.surveyMax) r.state = 'surveyed';
    if (flags.cleared) {
      r.cleared = true;
      if (!r.firstClear) r.firstClear = true;
      r.clears = Math.max(1, (r.clears | 0) + 1);
    }
    if (flags.boss) r.boss = true;
    return { before, after: r.progress, gained: r.progress - before };
  }

  addBlueprint(id) {
    if (!BLUEPRINT_IDS.includes(id)) return false;
    if (this.data.blueprints.includes(id)) return false;
    this.data.blueprints.push(id);
    return true;
  }

  hasBlueprint(id) { return this.data.blueprints.includes(id); }
  blueprintCount() { return this.data.blueprints.length; }
  blueprintIds() { return [...this.data.blueprints]; }

  
  hasStory(id) { return this.data.story.nodes.includes(id); }
  markStory(id) {
    const node = STORY[id];
    if (!node || !STORY_ORDER.includes(id)) return false;
    let changed = false;
    if (!this.hasStory(id)) {
      this.data.story.nodes.push(id);
      changed = true;
    }
    if (node.ending && !this.data.story.ending) {
      this.data.story.ending = true;
      changed = true;
    }
    return changed;
  }
  storyNodes() { return [...this.data.story.nodes]; }
  isEnding() { return !!this.data.story.ending; }

  clueProgress(id) {
    const c = CLUES[id];
    if (!c) return 0;
    return Math.max(0, Math.min(c.total, this.data.clues[id] | 0));
  }

  addClue(id, n = 1) {
    const c = CLUES[id];
    if (!c) return 0;
    this.data.clues[id] = Math.max(0, Math.min(c.total, (this.data.clues[id] | 0) + (n | 0)));
    return this.data.clues[id];
  }

  
  clueMiss() { return this.data.pity.clueMiss | 0; }
  bumpClueMiss(n = 1) { this.data.pity.clueMiss = clampInt(this.clueMiss() + n, 0, 999); }
  resetClueMiss() { this.data.pity.clueMiss = 0; }

  surveyTotal() {
    let n = 0;
    for (const id of REGION_ORDER) n += this.region(id) ? this.region(id).progress : 0;
    return n;
  }

  clueResolvedCount() {
    let n = 0;
    for (const key of CLUE_ORDER) {
      if (this.isLocated(CLUES[key].leads)) n++;
    }
    return n;
  }

  surveyedRegions() {
    return REGION_ORDER.filter((id) => this.stateOf(id) === 'surveyed');
  }

  
  dailyRuns(id) {
    const dl = this.data.daily || {};
    if (dl.day !== dayKey()) return 0;
    return Math.max(0, dl.runs && dl.runs[id] | 0);
  }

  bumpDailyRun(id) {
    const today = dayKey();
    if (!this.data.daily || typeof this.data.daily !== 'object') this.data.daily = { day: today, runs: {} };
    if (this.data.daily.day !== today) {
      this.data.daily.day = today;
      this.data.daily.runs = {};
    }
    if (!this.data.daily.runs || typeof this.data.daily.runs !== 'object') this.data.daily.runs = {};
    this.data.daily.runs[id] = Math.max(0, this.data.daily.runs[id] | 0) + 1;
  }
}
