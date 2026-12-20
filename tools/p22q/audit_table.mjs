#!/usr/bin/env node
// P22-Q05 卡池审计表生成器：逐张列出标签 / 方向 / 审计动作 / 理由 / 候选与选取数据。
// 用法：node tools/p22q/audit_table.mjs --runs <evidence.json> [--runs baseline.json] --out card_audit.md [--out-json audit.json]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
function join(...a) { return a.join('/').replace(/\/+/g, '/'); }
import { CONFIG } from '../../js/config.js';
import * as CD from '../../js/codexdata.js';
import { cardRule } from '../../js/cards3.js';

const argv = process.argv.slice(2);
const opt = (k, d = '') => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const runsFiles = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--runs' && argv[i + 1]) runsFiles.push(argv[i + 1]);
const outMd = opt('--out', join(ROOT, 'docs/review/p22q/05/card_audit.md'));
const outJson = opt('--out-json', '');
const W = CONFIG.weapons || {};

function aggregate(files) {
  const off = {}, pick = {};
  let runs = 0;
  for (const f of files) {
    const j = JSON.parse(readFileSync(f, 'utf8'));
    for (const r of (j.runs || [])) {
      if (!r.ok) continue;
      runs++;
      for (const p of (r.panelLog || [])) {
        for (const c of (p.choices || [])) {
          if (!c || !c.id) continue;
          let id = c.id;
          if (id.startsWith('enc:')) id = 'encounter';
          if (id.startsWith('pityEvolve:')) id = 'pityEvolve';
          off[id] = (off[id] || 0) + 1;
        }
      }
      for (const p of (r.pickLog || [])) {
        let id = p.id || '';
        if (id.startsWith('enc:')) id = 'encounter';
        if (id.startsWith('pityEvolve:')) id = 'pityEvolve';
        pick[id] = (pick[id] || 0) + 1;
      }
    }
  }
  return { off, pick, runs };
}

const after = aggregate(runsFiles.filter(Boolean));
const rows = [];
const push = (id, name, type, ch, extra = {}) => {
  const tag = CD.cardTagOf(ch);
  const dir = CD.cardDirectionOf(ch);
  const audit = CD.cardAuditOf(id) || null;
  const action = audit ? audit.action : 'keep';
  const cfg = W[id] || {};
  let rule = '';
  if (type === 'weapon' || type === 'passive') rule = cardRule(id, Math.min(cfg.maxLevel || 1, 1), W);
  else if (type === 'repair') rule = cardRule(id, 1, W);
  else if (type === 'evolve') rule = extra.desc || '';
  else if (type === 'hullmod') rule = extra.desc || '';
  rows.push({
    id, name, type, tag, dir, action,
    reason: audit ? audit.reason : '保留：规则与关键数值一致，有独立决策方向',
    rule,
    offers: after.off[id] || 0,
    picks: after.pick[id] || 0,
    ...extra,
  });
};
for (const id of CD.WEAPON_ORDER) push(id, W[id]?.name || id, 'weapon', { id, kind: id });
for (const id of CD.PASSIVE_ORDER) push(id, W[id]?.name || id, 'passive', { id, kind: id });
for (const id of ['repair', 'repair2', 'repair3']) push(id, { repair: '船体修理', repair2: '应急修补', repair3: '应急补给' }[id], 'repair', { id, kind: id });
for (const id of CD.HULL_MOD_ORDER) {
  const m = CD.HULL_MODS[id];
  push('hull_' + id, m.name, 'hullmod', { id: 'hull_' + id, kind: id, hullmod: true, modId: id }, { desc: m.rule || m.card || '' });
}
for (const e of CD.EVOLUTIONS) {
  push(e.cardId, e.name, 'evolve', { evolve: true, kind: e.weapon, id: e.cardId }, { desc: e.desc, branch: !!e.branch, weapon: e.weapon, passive: e.passive });
}
// deleted / dynamic entries
for (const [id, a] of Object.entries(CD.CARD_AUDIT)) {
  if (a.action !== 'delete') continue;
  if (rows.some((r) => r.id === id)) continue;
  const names = {
    repair4: '应急抢修（重复）', evolveCleaver: '回澜斩（重复手写项）',
    evolveTether: '绞海双索（重复手写项）', evolveRicochet: '裂潮轮刃（重复手写项）',
    opening_supply: '开局补给（0:06 额外发牌）',
  };
  rows.push({ id, name: names[id] || id, type: 'deleted', tag: '—', dir: '—', action: 'delete', reason: a.reason, rule: '已删除', offers: 0, picks: 0 });
}
if (after.off.pityEvolve || after.pick.pityEvolve) {
  rows.push({
    id: 'pityEvolve', name: '1:20 保底进化', type: 'pity', tag: '进化', dir: '构筑',
    action: CD.CARD_AUDIT.pityEvolve.action, reason: CD.CARD_AUDIT.pityEvolve.reason,
    rule: '1:20 保底：自选分叉之一', offers: after.off.pityEvolve || 0, picks: after.pick.pityEvolve || 0,
  });
}

const label = { keep: '保留', rework: '重做', delete: '删除' };
const lines = [];
lines.push('# P22-Q05 卡池逐张审计表');
lines.push('');
lines.push(`- 证据样本：${after.runs} 局（${runsFiles.join(' + ')}）`);
lines.push(`- 覆盖：武器 ${CD.WEAPON_ORDER.length} / 被动 ${CD.PASSIVE_ORDER.length} / 补给 3 / 船改 ${CD.HULL_MOD_ORDER.length} / 进化 ${CD.EVOLUTIONS.length} + 保底/已删除项`);
lines.push(`- 处理统计：重做 ${rows.filter((r) => r.action === 'rework').length} 张 · 删除 ${rows.filter((r) => r.action === 'delete').length} 张 · 保留 ${rows.filter((r) => r.action === 'keep').length} 张`);
lines.push('');
lines.push('| 卡牌 | 类型/标签 | 方向 | 审计 | 卡面（一句话规则+关键数值） | 候选 | 选取 | 理由/备注 |');
lines.push('|---|---|---|---|---|---:|---:|---|');
for (const r of rows) {
  lines.push(`| ${r.name} \`${r.id}\` | ${r.tag} | ${r.dir} | **${label[r.action] || r.action}** | ${String(r.rule || '').replace(/\|/g, '/')} | ${r.offers} | ${r.picks} | ${String(r.reason).replace(/\|/g, '/')} |`);
}
lines.push('');
lines.push('> 说明：候选/选取来自真实 `Game.update` 的无头证据局；`保底/已删除` 项不计入常规 3 选。');
const md = lines.join('\n') + '\n';
mkdirSync(dirname(outMd), { recursive: true });
writeFileSync(outMd, md, 'utf8');
if (outJson) {
  mkdirSync(dirname(outJson), { recursive: true });
  writeFileSync(outJson, JSON.stringify({ runs: after.runs, rows }, null, 2), 'utf8');
}
console.log(`audit: ${rows.length} rows (rework ${rows.filter(r => r.action === 'rework').length}, delete ${rows.filter(r => r.action === 'delete').length}) -> ${outMd}`);
