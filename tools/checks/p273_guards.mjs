#!/usr/bin/env node
// P27.3 静态守卫：进化单源 / Boss 就近上涌 / 结算文案 / 28 张成品图标与 forgeWarden 落盘、注册一致。
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const fails = [];
const ok = (label, cond, detail = '') => { if (cond) console.log(`[PASS] ${label}${detail ? ' · ' + detail : ''}`); else { fails.push(label + (detail ? '：' + detail : '')); console.log(`[FAIL] ${label}${detail ? ' · ' + detail : ''}`); } };

// 1) Boss 就近上涌（P27.3-01）
const bossSrc = read('js/biomeBoss.js');
ok('P27.3-01 Boss 在玩家朝地图中心 440px 上涌', /s0\.x \+ \(dx \/ dd\) \* 440/.test(bossSrc) && /spawnNearPlayer/.test(bossSrc));
ok('P27.3-01 仅 mirror/ember 改变出生点', /this\.type === 'mirror' \|\| this\.type === 'ember'/.test(bossSrc));
const spawnBlock = bossSrc.slice(bossSrc.indexOf("if (this.type === 'mirror' || this.type === 'ember')") - 50, bossSrc.indexOf('this.spawn(sp);') + 100);
ok('P27.3-01 出生点 clamp 在 [160, map-160]', /clamp\(ox, 160, this\.map\.width - 160\)/.test(spawnBlock) && /clamp\(oy, 160, this\.map\.height - 160\)/.test(spawnBlock));

// 2) 进化单源 + 结算 + nextTip（P27.3-02）
const pgSrc = read('assets/art/code/p27game.js');
ok('P27.3-02 _evolvedCount 包装读取 p.p27Evolved', /Game\.prototype\._evolvedCount = function p27EvCount/.test(pgSrc) && /p\.p27Evolved/.test(pgSrc.slice(pgSrc.indexOf('p27EvCount') - 20, pgSrc.indexOf('p27EvCount') + 400)));
ok('P27.3-02 _evolveNames 包装读取 P27_EVO_DEFS 名称', /Game\.prototype\._evolveNames = function p27EvNames/.test(pgSrc) && /P27_EVO_NAME\[p\.p27Evolved\[k\]\]/.test(pgSrc));
ok('P27.3-02 nextTip：到 Boss 阶段不再给 1:20 建议', /Game\.prototype\._winNextTip = function p27WinNextTip/.test(pgSrc) && /!evoN && bossStage/.test(pgSrc));
const uiSrc = read('assets/art/code/p26ui.js');
ok('P27.3-02 未斩 Boss 胜利标题「撑满航程」', /p27WinNoKill \? '撑满航程' : '满载归港'/.test(uiSrc));
ok('P27.3-02 未斩 Boss 胜利文案「未斩终局海兽…航程撑满」', /未斩终局海兽「\$\{st\.bossName \|\| '终局海兽'\}」/.test(uiSrc));
ok('P27.3-03 第三流派可达：本海域第三/第四把新武器在已有首把 P27 武器后优先进入候选', /branchIds = region === 'ember' \? \['steamcloud', 'emberlamp'\] : \['refractlance', 'twincase'\]/.test(pgSrc) && /isBranch && owned\.length > 0 && !hasBranch/.test(pgSrc));
ok('P27.3-03 第三流派可达：协同被动按对应武器 Lv2 注入（不再只锁首张）', /P27_EVO_DEFS\.find\(\(e\) => !e\.branch && e\.passive === id\)/.test(pgSrc) && /wl\(p, evoDef\.weapon\) < 2/.test(pgSrc) && !/hasAnyPassive/.test(pgSrc));
ok('P27.3-02 P27 胜利战绩文案在统计源写对（_finishRun 包装）', /Game\.prototype\._finishRun = function p27FinishRun/.test(pgSrc) && /击退终局海兽「\$\{bn\}」/.test(pgSrc) && /未斩终局海兽「\$\{bn\}」/.test(pgSrc) && /pd\.causeKey = this\.bossKilled \? 'bossKill' : 'voyage'/.test(pgSrc));

// 3) 成品图标注册 + 文件存在（P27.3-04）
const coreSrc = read('assets/art/code/p27core.js');
const ids = [];
{
  const D = await import(pathToFileURL(join(ROOT, 'assets/art/code/p27data.js')).href);
  for (const id of D.P27_WEAPONS) ids.push(id);
  for (const id of D.P27_ITEMS) ids.push(id);
  for (const e of D.P27_EVO_DEFS) ids.push(e.icon);
}
const iconIds = [...new Set(ids)];
const want = ['mirrorcannon', 'mirrorblade', 'refractlance', 'twincase', 'moltencannon', 'oilbag', 'steamcloud', 'emberlamp',
  'mirrorShard', 'echoPearl', 'refractedLens', 'twinTideFlag', 'oilGourd', 'emberHeart', 'steamJar', 'forgeBellows',
  'evo_mirrorcannon', 'evo_mirrorblade', 'evo_refractlance', 'evo_twincase', 'evo_moltencannon', 'evo_oilbag', 'evo_steamcloud', 'evo_emberlamp',
  'evo_branchLightning', 'evo_branchFrost', 'evo_branchWhaleoil', 'evo_branchFrostlance'];
for (const id of want) {
  const hasReg = coreSrc.includes(`P27_PNG['${id}'] = 'assets/art/p27/icon/${id}.png'`) || (coreSrc.includes(`'${id}'`) && /assets\/art\/p27\/icon\/\$\{id\}\.png/.test(coreSrc));
  const hasFile = existsSync(join(ROOT, 'assets/art/p27/icon', id + '.png'));
  ok(`P27.3-04 成品图标注册+落盘 ${id}`, hasReg && hasFile);
}
ok('P27.3-04 成品图标共 28 张（8 武器 + 8 遗物 + 12 进化）', want.length === 28 && new Set(want).size === 28 && iconIds.length === 28 && iconIds.every((x) => want.includes(x)), `数据表 icon id ${iconIds.length} 个`);
ok('P27.3-04 forgeWarden.png 注册且落盘', existsSync(join(ROOT, 'assets/art/p27/enemy/forgeWarden.png')) && (coreSrc.includes("P27_PNG['p27Elite_forgeWarden'] = 'assets/art/p27/enemy/forgeWarden.png'") || (/p27Elite_\$\{id\}/.test(coreSrc) && /'forgeWarden'/.test(coreSrc))));
ok('P27.3-04 Canvas 仅作兜底（P27_ART.build 仍在 PNG 之后）', coreSrc.indexOf('const png = P27_PNG[id]') > -1 && coreSrc.indexOf('const png = P27_PNG[id]') < coreSrc.indexOf('P27_ART.build(id)'));

// 4) 零抖屏（用户红线）：不允许新增相机/屏幕抖动调用；设置页固定写“已关闭（永久）”
const shakeHits = ['p27game.js', 'p26ui.js', 'p27core.js'].filter((f) => {
  const src = read('assets/art/code/' + f);
  return /(?:camera|cam|screen|world)\.(?:shake|jitter|offsetY|offsetX)\s*[+\-]?=|shakeT\s*[+\-]?=|screenShake|cameraShake|\bjitter\s*\(/.test(src);
});
ok('P27.3 战斗攻击无新抖屏代码（p27game/p27core/p26ui）', shakeHits.length === 0, shakeHits.join(','));
ok('P27.3 设置页写明“攻击抖动屏幕 已关闭（永久）”', /攻击抖动屏幕/.test(read('assets/art/code/p26ui.js')) && /已关闭（永久）/.test(read('assets/art/code/p26ui.js')));

// 5) 局内俯视船图同步 + 初始武器可选（用户最新返修）
const metaSrc = read('js/meta.js');
const gameSrc = read('js/game.js');
const shipSrc = read('js/ship.js');
const topKinds = ['sail', 'ram', 'lantern', 'icebreaker', 'fisher', 'mirrorship', 'embership'];
ok('局内俯视船图 7 张落盘并注册', topKinds.every((k) => existsSync(join(ROOT, `assets/art/p27/ship_top/ship_${k}_top_s1.png`)) && (coreSrc.includes(`P27_PNG['p27ShipTop_${k}'] = 'assets/art/p27/ship_top/ship_${k}_top_s1.png'`) || (coreSrc.includes('p27ShipTop_') && /'sail', 'ram', 'lantern', 'icebreaker', 'fisher', 'mirrorship', 'embership'/.test(coreSrc)))));
ok('局内船直接画俯视图，不再叠侧视全身图', /const topShip = images && this\.artShip !== false && images\.get\(`p27ShipTop_\$\{kind\}`\)/.test(shipSrc) && !/drawImage\(p24Ship,/.test(shipSrc) && /images\.get\(`p27ShipTop_\$\{s\.kind\}`\)/.test(coreSrc));
ok('备战初始武器全量直接可选（28 把，不再锁解锁节点）', /STARTER_WEAPONS = \[/.test(metaSrc) && (metaSrc.match(/\{ id: '[a-zA-Z]+', name:/g) || []).length >= 28 && /unlocked: true/.test(metaSrc) && /setStarterWeapon/.test(metaSrc));
ok('开局按所选初始武器带入，未选火炮不再自动开炮', /starterWeapon\(\)/.test(gameSrc) && /broadside: 0, sail: 0/.test(gameSrc) && /if \(\(p\.weapons\.broadside \| 0\) > 0\) p\.cannon\.update/.test(gameSrc) && /k === 'broadside' && starter !== 'broadside'/.test(gameSrc));
ok('备战页点选即换并持久化', /setStarterWeapon\(d\.id\)/.test(uiSrc) && /初始武器已换/.test(uiSrc) && /starter: this\.starter/.test(metaSrc));
if (fails.length) { console.log(`P27.3 GUARDS: FAIL (${fails.length})`); process.exit(1); }
console.log('P27.3 GUARDS: PASS');
