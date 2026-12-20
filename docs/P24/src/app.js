const A = '../assets';
const qs = new URLSearchParams(location.search);
const screen = qs.get('screen') || 'menu';
const mode = qs.get('mode') || 'hifi';
const withSafe = qs.get('safe') === '1';
const ts = qs.get('ts') || '100';
document.documentElement.dataset.ts = ts;

const root = document.getElementById('root');

function setSize() {
  const w = window.innerWidth, h = window.innerHeight;
  let size = '1280';
  if (w <= 850 || h <= 400) size = '844';
  else if (w <= 1000 || h <= 560) size = '960';
  document.documentElement.dataset.size = size;
  return size;
}
const size = setSize();
window.addEventListener('resize', setSize);

/* ---------- inline SVG marks (vector iconography, never glyph/emoji) ---------- */
const svgArrow = (cls = 'btn-arrow') => `
<svg class="${cls}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M4 12h14M12 5l7 7-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
const svgWave = `
<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <path d="M5 18c3.2 0 3.2-3 6.4-3s3.2 3 6.4 3 3.2-3 6.4-3 3.2 3 6.4 3" stroke="#F0E6D2" stroke-width="1.7" stroke-linecap="round"/>
  <path d="M7 24c2.6 0 2.6-2.2 5.2-2.2s2.6 2.2 5.2 2.2 2.6-2.2 5.2-2.2 2.6 2.2 5.2 2.2" stroke="#F0E6D2" stroke-width="1.3" stroke-linecap="round" opacity=".72"/>
  <path d="M16 3l2.2 5.6L16 12l-2.2-3.4L16 3z" fill="#F0E6D2" opacity=".9"/>
</svg>`;
const svgPathArrow = `
<svg class="path-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
  <path d="M2 8h10M8 4l4 4-4 4" stroke="#D9A441" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
const svgCheck = `<svg class="ico-check" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function safeOverlay() {
  if (!withSafe) return '';
  let l, t, r, b;
  if (size === '844') { l = 44; r = 44; t = 16; b = 16; }
  else if (size === '960') { l = 24; r = 24; t = 24; b = 24; }
  else { l = 32; r = 32; t = 32; b = 32; }
  const w = window.innerWidth - l - r;
  const h = window.innerHeight - t - b;
  const note = size === '844'
    ? `安全区 ${w}×${h} · 左/右 44 · 上/下 16`
    : `安全区 ${w}×${h} · 四周 ${l}`;
  return `
  <div class="safe-overlay">
    <div class="safe-box" style="left:${l}px;top:${t}px;width:${w}px;height:${h}px">
      <div class="safe-label">安全区 SAFE AREA · ${window.innerWidth}×${window.innerHeight}</div>
      <div class="safe-note">${note}</div>
    </div>
  </div>`;
}

/* ---------- shared data (from repo config/codex/report) ---------- */
const BUILD = {
  weapons: [
    { id: 'broadside', name: '舷侧火炮', lv: 4, icon: `${A}/weapons/icon_broadside.png` },
    { id: 'whirlpool', name: '唤潮螺', lv: 2, icon: `${A}/weapons/icon_whirlpool.png` },
    { id: 'ballista', name: '船首弩', lv: 2, icon: `${A}/weapons/icon_ballista.png` },
  ],
  evo: { id: 'chain', name: '连环炮阵', icon: `${A}/weapons/icon_evo_chain_battery.png`, from: '舷侧火炮 Lv4 + 风帆 Lv1' },
  passives: '风帆 Lv1 · 潮汐共鸣 Lv1 · 破浪龙骨 Lv1',
};

const RUN_BUILD = {
  weapons: [
    { id: 'broadside', name: '舷侧火炮', lv: 4, icon: `${A}/weapons/icon_broadside.png` },
    { id: 'whirlpool', name: '唤潮螺', lv: 1, icon: `${A}/weapons/icon_whirlpool.png` },
    { id: 'ballista', name: '船首弩', lv: 2, icon: `${A}/weapons/icon_ballista.png` },
  ],
  passives: '风帆 Lv1 · 潮汐共鸣 Lv1 · 破浪龙骨 Lv1',
};

// P24-02 真实目标：取自 js/achievements.js（boss_slayer / tide_rise_clear / map_lagoon_clear）
const GOAL = {
  inRun: { id: 'boss_slayer', name: '猎兽人', desc: '斩杀 珊瑚礁母「环礁的活体」', hint: '2:45 后在安全圈中心击杀 BOSS', time: '1:24 / 3:00' },
  next: { id: 'tide_rise_clear', name: '趁涨潮', desc: '在涨潮或更高档位成功撤离', progress: '0 / 1' },
};

const UPGRADES = [
  {
    kind: 'evo', tag: '进化', tagCls: '', subTag: '形态质变', name: '连环炮阵',
    lineage: '侧舷火炮 × 风帆 · 已满足',
    rule: '两舷扇形 <b>5 连发</b>；炮弹引燃，油污遇火爆燃。',
    pathTitle: '进化路径',
    nodes: [{ t: '舷侧火炮 Lv4', cls: 'done' }, { t: '连环炮阵', cls: 'next' }],
    note: '需 舷侧火炮 Lv2 + 风帆 Lv1 · 已满足',
    deltas: ['每舷 <b>4→5</b> 发', '附燃 <b>6/秒 × 2.5s</b>', '爆燃半径 <b>44</b>'],
    icon: `${A}/weapons/icon_evo_chain_battery.png`,
    lv: 'Lv4 → 质变', pick: '择定此牌',
  },
  {
    kind: 'branch', tag: '分支进化', tagCls: 'verm', subTag: '破甲', name: '猎首重弩',
    lineage: '船首弩 × 破浪龙骨 · 已满足',
    rule: '只猎船头精英/硬壳 · <b>伤害 ×2.2</b> · 穿透 2 · 定身 1.4s。',
    pathTitle: '进化路径 · 分支',
    nodes: [{ t: '船首弩 Lv2', cls: 'done' }, { t: '猎首重弩', cls: 'next' }],
    note: '需 船首弩 Lv2 + 破浪龙骨 Lv1 · 分支同台',
    deltas: ['伤害 <b>×2.2</b>', '穿透 <b>2</b>', '定身 <b>1.4s</b>', '只取船头高价值目标'],
    icon: `${A}/weapons/icon_evo_headhunter_ballista.png`,
    lv: 'Lv2 → 分支', pick: '选择此牌',
  },
  {
    kind: 'weapon', tag: '武器升级', tagCls: 'teal', subTag: '控场', name: '唤潮螺',
    lineage: '唤潮螺 Lv1 → Lv2 · 补强',
    rule: '最密处聚怪·船底生涡；<b>伤害 8</b> · 半径 105 · 拉力 54。',
    pathTitle: '进化路径',
    nodes: [{ t: '唤潮螺 Lv1', cls: 'done' }, { t: '深渊潮汐', cls: '' }],
    note: '需 唤潮螺 Lv2 + 潮汐共鸣 Lv1 · 当前 1/2',
    deltas: ['伤害 <b>6→8</b>', '半径 <b>90→105</b>', '间隔 <b>3.2→2.85s</b>', '涡数 <b>1→2</b>'],
    icon: `${A}/weapons/icon_whirlpool.png`,
    lv: 'Lv1 → Lv2', pick: '选择此牌',
  },
];

/* ---------- screens ---------- */
function menuScreen() {
  const bench = mode === 'bench';
  return `
  <img class="bg" src="${A}/backgrounds/bg_menu.png" alt="">
  <div class="scrim${bench ? ' readability' : ''}"></div>
  <div class="grain"></div>
  <div class="fog"></div>
  <div class="menu-wrap">
    <div class="menu-top">
      <div class="age-badge">
        <span class="age-mark">12+</span>
        <span>适龄提示 · 本游戏适龄级别为 12+</span>
      </div>
      <div class="menu-stats">
        <div class="menu-stat"><span class="k">本机最佳</span><span class="v">9910</span></div>
        <div class="menu-stat"><span class="k">遗物</span><span class="v">128</span></div>
      </div>
    </div>
    <div class="menu-body">
      <div class="menu-left">
        <div class="title-plaque bone-plaque">
          <div class="kicker">NUCHAO GUFAN · 暗海航行</div>
          <div class="title-main">怒潮孤帆</div>
          <div class="title-sub"><span>三分钟一潮 · 活着回港</span><span class="rule"></span></div>
          <div class="plaque-seal seal">${svgWave}</div>
        </div>
        <div class="menu-tagline">潮门已开，<b>起锚</b>。</div>
        <div class="menu-actions">
          <button class="btn btn-primary">
            <span class="btn-text">
              <span class="btn-title">起锚出海</span>
              <span class="btn-sub">三分钟一潮 · 活着回港</span>
            </span>
            ${svgArrow()}
          </button>
          <div class="secondary-grid">
            <button class="btn btn-secondary">船坞</button>
            <button class="btn btn-secondary">图鉴</button>
            <button class="btn btn-secondary">每日</button>
            <button class="btn btn-secondary">设置</button>
          </div>
        </div>
      </div>
      <div class="menu-right">
        <div class="menu-goal panel">
          <div class="mg-row"><span class="mg-k">当前目标</span><span class="mg-name">${GOAL.next.name}</span><span class="mg-prog">${GOAL.next.progress}</span></div>
          <div class="mg-desc">${GOAL.next.desc}</div>
          <div class="mg-build">
            <span class="mg-k">上局构筑</span>
            <span class="mg-icons">${[...BUILD.weapons, BUILD.evo].map(x => `<img src="${x.icon}" alt="${x.name || x.evo}">`).join('')}</span>
            <span class="mg-build-t">舷侧火炮 Lv4 · 唤潮螺 Lv2 · 船首弩 Lv2 · 连环炮阵</span>
          </div>
        </div>
        <div class="ship-card panel rivets">
          <div class="ship-card-head"><span class="k">当前船型</span><span class="v">帆船 · 第 2 阶</span></div>
          <div class="ship-thumb"><img src="${A}/ships/ship_sail_tier2.png" alt="帆船三阶外观 · 第2阶 加固"></div>
          <div class="ship-stage-row">
            <div class="stage-steps"><i class="stage-step on"></i><i class="stage-step on"></i><i class="stage-step"></i></div>
            <span class="t">加固 · 铜箍船壳</span>
          </div>
        </div>
      </div>
    </div>
    <div class="menu-legal">
      <div class="links">
        <span>隐私政策</span><span class="dot">/</span><span>用户协议</span><span class="dot">/</span><span>适龄提示 12+</span>
      </div>
      <div class="health">健康游戏忠告：抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。</div>
    </div>
  </div>
  ${bench ? `<div class="bench-mark"><span class="line"></span><span>P24-01 视觉标杆 · <b>01 主菜单</b> · 暗黑海面 / 老英雄船 / 暖灯火 / 骨白题签</span></div>` : ''}
  `;
}

function combatScreen() {
  return `
  <img class="bg" src="${A}/backgrounds/bg_combat.png" alt="">
  <div class="scrim" style="background:linear-gradient(180deg, rgba(4,16,19,.62) 0%, rgba(4,16,19,.04) 22%, rgba(4,16,19,.04) 70%, rgba(4,16,19,.72) 100%);"></div>
  <div class="grain"></div>
  <div class="hud-top">
    <div class="hud-ship panel rivets">
      <div class="ship-badge"><img src="${A}/ships/ship_sail_tier2.png" alt=""></div>
      <div class="hud-bars">
        <div class="hud-bar-row">
          <span class="hud-bar-label">船体</span>
          <div class="bar"><i style="width:78%"></i></div>
          <span class="bar-num">78 / 100</span>
        </div>
        <div class="hud-bar-row" style="margin-bottom:0">
          <span class="hud-bar-label">经验</span>
          <div class="bar xp"><i style="width:64%"></i></div>
          <span class="bar-num">Lv 10</span>
        </div>
        <div class="hud-level"><span class="pill">帆船 · 第 2 阶</span><span class="pill">武器 3 / 4 · 被动 3 / 3</span></div>
      </div>
    </div>
    <div class="hud-center">
      <div class="timer">1:42 <span style="font-size:12px;letter-spacing:.1em;color:#B7AC96">/ 3:00 · 加压</span></div>
      <div class="boss-bar panel">
        <div class="boss-name"><span>珊瑚礁母 · 环礁的活体</span><span class="verm">62%</span></div>
        <div class="bar"><i style="width:62%"></i></div>
      </div>
    </div>
    <div class="hud-right">
      <div class="hud-stat-row">
        <div class="hud-stat panel"><div class="k">击杀</div><div class="v">412</div></div>
        <div class="hud-stat panel"><div class="k">连杀</div><div class="v">×24</div></div>
        <div class="hud-stat panel"><div class="k">评分</div><div class="v">6240</div></div>
      </div>
      <div class="pill">珊瑚礁湖 · 环礁缺口</div>
    </div>
  </div>
  <div class="hud-bottom">
    <div class="build-strip panel">
      ${BUILD.weapons.map(w => `<div class="build-item"><img src="${w.icon}" alt="${w.name}"><span class="lv">${w.lv}</span></div>`).join('')}
      <div class="build-item evo"><img src="${BUILD.evo.icon}" alt="${BUILD.evo.name}"><span class="lv">进化</span></div>
    </div>
    <div class="warn-banner">
      <div>
        <div class="warn-k">警示 · 扇形礁刺 · 内圈震击</div>
        <div class="warn-t">见红扇区沿径向退出；内圈也会震击，只能力竭期贴核心</div>
      </div>
    </div>
  </div>
  <div class="bench-mark"><span class="line"></span><span>P24-01 视觉标杆 · <b>02 珊瑚礁湖中段战斗</b> · 暗底轮廓 / 暖火焦点 / 朱红预警</span></div>
  `;
}

function upgradeScreen() {
  return `
  <img class="bg" src="${A}/backgrounds/bg_upgrade.png" alt="">
  <div class="scrim readability"></div>
  <div class="grain"></div>
  <div class="upgrade-head">
    <div>
      <div class="upgrade-title-wrap">
        <div class="seal">${svgWave}</div>
        <div>
          <div class="upgrade-title">潮 流 闸 口</div>
          <div class="upgrade-sub">单张择牌 · 三选一 · 第 7 次择牌 · 1:24 / 3:00<span class="ts-hint"> · 滑动看 3 张牌</span></div>
        </div>
      </div>
    </div>
    <div class="upgrade-meta">
      <span class="pill">P1 · 帆船 · 第 2 阶</span>
      <span class="pill">Lv 10</span>
      <span class="pill">武器 3 / 4 · 被动 3 / 3</span>
      <span class="pill">1:20 保底已启用</span>
    </div>
  </div>
  <div class="upgrade-cards">
    ${UPGRADES.map((u, i) => `
      <div class="up-card panel rivets${i === 0 ? ' is-selected' : ''}">
        <div class="up-card-top">
          <div class="up-icon"><img src="${u.icon}" alt="${u.name}"></div>
          <div class="up-tags">
            <span class="tag ${u.tagCls}">${u.tag}</span>
            <span class="tag bone">${u.subTag}</span>
          </div>
        </div>
        <div class="up-name-row">
          <div class="up-name">${u.name}</div>
          <div class="up-lv">${u.lv}</div>
        </div>
        <div class="up-lineage">${u.lineage}</div>
        <div class="up-rule">${u.rule}</div>
        <div class="up-path">
          <div class="up-path-title">${u.pathTitle}</div>
          <div class="path-flow">
            ${u.nodes.map((n, j) => `${j ? svgPathArrow : ''}<div class="path-node ${n.cls}">${n.t}</div>`).join('')}
          </div>
          <div class="path-note">${u.note}</div>
        </div>
        <div class="up-delta">${u.deltas.map(d => `<span class="delta">${d}</span>`).join('')}</div>
        <button class="btn up-pick ${i === 0 ? 'btn-primary' : 'btn-secondary'}">${u.pick}</button>
      </div>
    `).join('')}
  </div>
  <div class="upgrade-foot">
    <div class="left">
      <button class="btn btn-ghost">重抽 1 次（保底不重置）</button>
      <div class="foot-build">
        <span class="fb-k">本局构筑</span>
        <span class="fb-icons">${RUN_BUILD.weapons.map(w => `<span class="fb-ico"><img src="${w.icon}" alt="${w.name}"><i>${w.lv}</i></span>`).join('')}</span>
        <span class="fb-text"><b>舷侧火炮 Lv4 · 唤潮螺 Lv1 · 船首弩 Lv2</b><em>被动 风帆 Lv1 · 潮汐共鸣 Lv1 · 破浪龙骨 Lv1</em></span>
      </div>
    </div>
    <div class="right">
      <div class="foot-goal"><span class="fg-k">本局目标</span><span class="fg-t">${GOAL.inRun.name} · 斩杀 珊瑚礁母</span><span class="fg-p">${GOAL.inRun.time}</span></div>
      <span class="upgrade-hint">点击卡牌即择定 · 卡池 62 张</span>
    </div>
  </div>
  `;
}

function resultScreen() {
  return `
  <img class="bg" src="${A}/backgrounds/bg_result.png" alt="">
  <div class="scrim readability"></div>
  <div class="grain"></div>
  <div class="fog"></div>
  <div class="result-left">
    <div class="result-shipline panel">
      <div class="thumb"><img src="${A}/ships/ship_sail_tier2.png" alt=""></div>
      <div>
        <div class="t1">帆船 · 第 2 阶「加固」</div>
        <div class="t2">三分钟一潮 · 活着回港</div>
      </div>
    </div>
  </div>
  <div class="result-panel panel rivets">
    <div class="result-head">
      <div>
        <div class="result-kicker">RESULT · 珊瑚礁湖 · 单局结算</div>
        <div class="result-title-row">
          <div class="result-title">撤 离 成 功</div>
        </div>
        <div class="result-sub">帆船 · 第 2 阶 · 已斩 珊瑚礁母「环礁的活体」 · 180.0s</div>
      </div>
      <div class="grade-seal"><span class="g">S</span><span class="gl">GRADE</span></div>
    </div>
    <div class="score-row">
      <div class="score-main">
        <div class="k">本局评分</div>
        <div class="v">9910<span>分</span></div>
      </div>
      <div class="score-breakdown">
        <span class="delta">击杀 <b>671×10</b></span>
        <span class="delta">等级 <b>10×80</b></span>
        <span class="delta">存活 <b>180s×5</b></span>
        <span class="delta">进化 <b>500</b></span>
        <span class="delta">胜利 <b>1000</b></span>
      </div>
    </div>
    <div class="result-stats">
      <div class="rstat"><div class="k">击杀</div><div class="v">671</div></div>
      <div class="rstat"><div class="k">存活</div><div class="v">180.0s</div></div>
      <div class="rstat"><div class="k">等级</div><div class="v">Lv 10</div></div>
      <div class="rstat"><div class="k">最高连杀</div><div class="v">×24</div></div>
    </div>
    <div class="result-goal">
      <div class="rg-item done"><span class="gk">本局目标</span><span class="gt">${GOAL.inRun.name} · 斩杀 珊瑚礁母</span><span class="gd">${svgCheck}已达成</span></div>
      <div class="rg-item"><span class="gk">下一目标</span><span class="gt">${GOAL.next.name} · 涨潮档成功撤离</span><span class="gp">${GOAL.next.progress}</span></div>
    </div>
    <div class="result-section">
      <div class="result-section-title"><span>本局构筑 · BUILD</span><span>武器 3 / 4 · 被动 3 / 3</span></div>
      <div class="build-row">
        ${BUILD.weapons.map(w => `
          <div class="build-card">
            <div class="ico"><img src="${w.icon}" alt="${w.name}"></div>
            <div><div class="n">${w.name}</div><div class="l">Lv ${w.lv}</div></div>
          </div>`).join('')}
        <div class="build-card evo">
          <div class="ico"><img src="${BUILD.evo.icon}" alt="${BUILD.evo.name}"></div>
          <div><div class="n">${BUILD.evo.name}</div><div class="l">进化 · 舷炮 × 风帆</div></div>
        </div>
      </div>
      <div class="passive-line" style="margin-top:7px">被动：<b>${BUILD.passives}</b></div>
    </div>
    <div class="result-summary">
      <div class="sum-row"><span class="k">战果</span><span class="t">撤离成功 · <b>斩杀巨兽 珊瑚礁母</b></span></div>
      <div class="sum-row"><span class="k">亮点</span><span class="t">最佳 <b>舷炮 Lv4</b> · 连杀 <b>×24</b> · 进化 <b>连环炮阵</b></span></div>
      <div class="sum-row"><span class="k">下局</span><span class="t">换个流派或换艘船，再冲更高分</span></div>
    </div>
    <div class="result-actions">
      <button class="btn btn-primary"><span class="btn-title">再来一局</span>${svgArrow()}</button>
      <button class="btn btn-secondary">回船坞</button>
      <button class="btn btn-secondary">图鉴</button>
    </div>
  </div>
  `;
}

function comboBenchmark() {
  const mini = (u, i) => `
    <div class="mini-card${i === 0 ? ' is-selected' : ''}">
      <div class="ico"><img src="${u.icon}" alt="${u.name}"></div>
      <div class="mc-main">
        <div class="mc-top"><span class="mc-name">${u.name}</span><span class="tag ${u.tagCls}">${u.tag}</span></div>
        <div class="mc-rule">${u.rule}</div>
        <div class="mc-deltas">${u.deltas.slice(0, 3).map(d => `<span class="delta">${d}</span>`).join('')}</div>
        <div class="mc-meta">${u.note}</div>
      </div>
    </div>`;
  return `
  <img class="bg" src="${A}/backgrounds/bg_upgrade.png" alt="">
  <div class="scrim readability"></div>
  <div class="grain"></div>
  <div class="combo-wrap">
    <div class="combo-col">
      <div class="combo-label"><span>升级三选一 · 单张择牌</span><span>潮流闸口 · 1:24 / 3:00</span></div>
      <div class="combo-upgrade-grid">${UPGRADES.map(mini).join('')}</div>
    </div>
    <div class="combo-col">
      <div class="combo-label"><span>结算 · 三句摘要 + 构筑</span><span>珊瑚礁湖 · 180.0s</span></div>
      <div class="mini-result panel rivets">
        <div class="combo-result-head">
          <div class="combo-result-title">撤 离 成 功</div>
          <div class="grade-seal" style="width:56px;height:56px"><span class="g" style="font-size:30px">S</span></div>
        </div>
        <div class="combo-score"><span class="v">9910</span><span class="k">分 · 已斩 珊瑚礁母</span></div>
        <div class="combo-stats">
          <div class="rstat"><div class="k">击杀</div><div class="v">671</div></div>
          <div class="rstat"><div class="k">存活</div><div class="v">180.0s</div></div>
          <div class="rstat"><div class="k">等级</div><div class="v">Lv 10</div></div>
          <div class="rstat"><div class="k">连杀</div><div class="v">×24</div></div>
        </div>
        <div class="combo-evo-row">
          <div class="ico"><img src="${BUILD.evo.icon}" alt=""></div>
          <div>
            <div class="t1">连环炮阵 · 舷侧火炮 Lv4 + 风帆 Lv1</div>
            <div class="t2">唤潮螺 Lv2 · 船首弩 Lv2 · 潮汐共鸣 Lv1 · 破浪龙骨 Lv1</div>
          </div>
        </div>
        <div class="combo-build-row">
          ${BUILD.weapons.map(w => `<div class="combo-build-chip"><img src="${w.icon}" alt=""><span>${w.name} Lv${w.lv}</span></div>`).join('')}
        </div>
        <div class="combo-summary">
          <div class="sum-row"><span class="k">战果</span><span class="t">撤离成功 · <b>斩杀巨兽</b></span></div>
          <div class="sum-row"><span class="k">亮点</span><span class="t">最佳 <b>舷炮 Lv4</b> · 连杀 <b>×24</b> · 进化 <b>连环炮阵</b></span></div>
          <div class="sum-row"><span class="k">下局</span><span class="t">换个流派或换艘船，再冲更高分</span></div>
        </div>
        <div class="combo-actions">
          <button class="btn btn-primary"><span class="btn-title">再来一局</span>${svgArrow()}</button>
          <button class="btn btn-secondary">回船坞</button>
          <button class="btn btn-secondary">图鉴</button>
        </div>
      </div>
    </div>
  </div>
  <div class="bench-mark"><span class="line"></span><span>P24-01 视觉标杆 · <b>03 升级 / 结算组合界面</b> · 同一组件语言 / 暗底高对比</span></div>
  `;
}

function render() {
  let html = '';
  if (screen === 'menu') html = menuScreen();
  else if (screen === 'combat') html = combatScreen();
  else if (screen === 'upgrade') html = upgradeScreen();
  else if (screen === 'result') html = resultScreen();
  else if (screen === 'combo') html = comboBenchmark();
  root.innerHTML = html + safeOverlay();
  root.classList.toggle('is-bench', mode === 'bench' && screen === 'menu');
  // mark selected for screenshots/state
  root.dataset.screen = screen;
  root.dataset.mode = mode;
  // expose layout check
  window.__P24_READY = true;
}
render();
