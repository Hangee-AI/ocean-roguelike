/* P24-CARDUI：升级选卡（三选一）重做静态稿数据与渲染
 * 使用的卡牌、数值、进化链均取自仓库现有实现：
 * - js/codexdata.js: EVOLUTIONS（连环炮阵 / 裂浪重炮 / 深渊潮汐）
 * - js/config.js: weapons.broadside / weapons.whirlpool / evolution
 * - js/cards3.js: cardRule（唤潮螺当前等级→下一级数值）
 */
const A = '../assets';
const BG = '../bg/ink-tide-home/composite-1280x720.webp';

const ICON = {
  chain: `${A}/weapons/icon_evo_chain_battery.png`,
  branch: `${A}/weapons/icon_broadside.png`, // 裂浪重炮暂无 512 专门图，暂用同家族舷炮 P24 插画；主线补图后直接替换槽位
  whirlpool: `${A}/weapons/icon_whirlpool.png`,
  abyss: `${A}/weapons/icon_evo_abyss_tide.png`,
  broadside: `${A}/weapons/icon_broadside.png`,
  ballista: `${A}/weapons/icon_ballista.png`,
};

const SVG = {
  wave: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M5 18c3.2 0 3.2-3 6.4-3s3.2 3 6.4 3 3.2-3 6.4-3 3.2 3 6.4 3" stroke="#F0E6D2" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M7 24c2.6 0 2.6-2.2 5.2-2.2s2.6 2.2 5.2 2.2 2.6-2.2 5.2-2.2 2.6 2.2 5.2 2.2" stroke="#F0E6D2" stroke-width="1.3" stroke-linecap="round" opacity=".72"/>
    <path d="M16 3l2.2 5.6L16 12l-2.2-3.4L16 3z" fill="#F0E6D2" opacity=".9"/>
  </svg>`,
  arrow: `<svg class="cv-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M2 8h10M8 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  lock: `<svg class="cv-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="3.2" y="7" width="9.6" height="6.6" rx="1.4" stroke="currentColor" stroke-width="1.5"/>
    <path d="M5.2 7V5.4a2.8 2.8 0 0 1 5.6 0V7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M8 9.6v1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,
  check: `<svg class="cv-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3 8.5l3.2 3.2L13 4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  refresh: `<svg class="cv-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M12.8 6.2A5.2 5.2 0 1 0 13 9.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M13.4 3.4v3h-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  skip: `<svg class="cv-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3 4l5 4-5 4V4zM8.2 4l5 4-5 4V4z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
  </svg>`,
  dot: `<svg class="cv-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="3" fill="currentColor"/>
  </svg>`,
  sealLock: `<svg class="cv-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4 3h8v3a4 4 0 0 1-8 0V3z" stroke="currentColor" stroke-width="1.4"/>
    <path d="M5.5 11.5h5M8 10v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,
};

const CARDS = {
  chain: {
    id: 'evolveBroadside',
    kind: 'evo',
    tags: [{ t: '进化', cls: 'amber' }, { t: '形态质变', cls: 'bone' }],
    name: '连环炮阵',
    lv: 'Lv4 → 质变',
    icon: ICON.chain,
    iconAlt: '连环炮阵 · 铜甲炮廊',
    lineage: '舷侧火炮 × 风帆 · 已满足',
    rule: '两舷扇形连发，炮弹引燃油污，炸开一整片火墙。',
    rulePlain: '两舷扇形连发，炮弹引燃油污，炸开一整片火墙。',
    pathTitle: '进化路径',
    pathNodes: [{ t: '舷侧火炮 Lv4 + 风帆 Lv1', cls: 'done' }, { t: '连环炮阵', cls: 'next' }],
    pathNote: '分支：裂浪重炮 二选一 · 条件已满足',
    deltas: ['每舷 <b>4→5</b> 发', '伤害 <b>10→11</b>', '附燃 <b>6/秒 × 2.5s</b>', '爆燃半径 <b>44</b>'],
    cta: '选择此牌',
  },
  branch: {
    id: 'evolveBroadsideBranch',
    kind: 'branch',
    tags: [{ t: '分支进化', cls: 'verm' }, { t: '破甲', cls: 'bone' }],
    name: '裂浪重炮',
    lv: 'Lv4 → 分支',
    icon: ICON.branch,
    iconAlt: '裂浪重炮 · 舷炮底座',
    lineage: '舷侧火炮 × 风帆 · 已满足',
    rule: '压成双舷重炮，重弹贯穿鱼群，震湿点燃并掀开水墙。',
    rulePlain: '压成双舷重炮，重弹贯穿鱼群，震湿点燃并掀开水墙。',
    pathTitle: '进化路径 · 分支',
    pathNodes: [{ t: '舷侧火炮 Lv4 + 风帆 Lv1', cls: 'done' }, { t: '裂浪重炮', cls: 'next' }],
    pathNote: '与 连环炮阵 二选一 · 条件已满足',
    deltas: ['每舷 <b>5</b> 发', '伤害 <b>×1.15</b>', '穿透 <b>4</b>', '射速 <b>×1.22</b>（更慢）'],
    cta: '选择此牌',
  },
  whirlpool: {
    id: 'whirlpool',
    kind: 'weapon',
    tags: [{ t: '武器升级', cls: 'teal' }, { t: '控场', cls: 'bone' }],
    name: '唤潮螺',
    lv: 'Lv1 → Lv2',
    icon: ICON.whirlpool,
    iconAlt: '唤潮螺 · 船底生涡',
    lineage: '唤潮螺 Lv1 → Lv2 · 补强',
    rule: '在最密处聚怪，船底生涡，把鱼群往涡心拖拽。',
    rulePlain: '在最密处聚怪，船底生涡，把鱼群往涡心拖拽。',
    pathTitle: '进化路径',
    pathNodes: [{ t: '唤潮螺 Lv1', cls: 'done' }, { t: '深渊潮汐', cls: 'next' }],
    pathNote: '需 唤潮螺 Lv2 + 潮汐共鸣 Lv1 · 当前 1/2',
    deltas: ['伤害 <b>6→8</b>', '半径 <b>90→105</b>', '间隔 <b>3.2→2.85s</b>', '涡数 <b>1→2</b>'],
    cta: '选择此牌',
  },
  abyss: {
    id: 'evolveWhirlpool',
    kind: 'evo',
    tags: [{ t: '进化', cls: 'amber' }, { t: '控场', cls: 'bone' }],
    name: '深渊潮汐',
    lv: '需 唤潮螺 Lv2',
    icon: ICON.abyss,
    iconAlt: '深渊潮汐 · 四臂深涡',
    lineage: '唤潮螺 × 潮汐共鸣',
    rule: '漩涡不再消失，持续打湿周围鱼群，接雷接冰。',
    rulePlain: '漩涡不再消失，持续打湿周围鱼群，接雷接冰。',
    pathTitle: '进化路径',
    pathNodes: [{ t: '唤潮螺 Lv2 + 潮汐共鸣 Lv1', cls: 'done' }, { t: '深渊潮汐', cls: 'next' }],
    pathNote: '未解锁 · 当前 1/2（唤潮螺 Lv1）',
    deltas: ['漩涡 <b>+1</b>', '半径 <b>×1.18</b>', '拉力 <b>×1.35</b>', '持续打湿 <b>接雷 / 冰</b>'],
    cta: '未满足条件',
  },
};

const BUILD = {
  weapons: [
    { name: '舷侧火炮', lv: '4', icon: ICON.broadside },
    { name: '唤潮螺', lv: '1', icon: ICON.whirlpool },
    { name: '船首弩', lv: '2', icon: ICON.ballista },
  ],
  text: '舷侧火炮 Lv4 · 唤潮螺 Lv1 · 船首弩 Lv2',
  passives: '被动 风帆 Lv1 · 潮汐共鸣 Lv1 · 破浪龙骨 Lv1',
};

const qs = new URLSearchParams(location.search);
const VIEW = qs.get('view') || 'screen';
const STATE = qs.get('state') || 'default';
const SCROLL_TO = qs.get('scroll') || 'top';
const REDUCED = qs.get('reduced') === '1';

function setSize() {
  if (VIEW === 'board') {
    document.documentElement.dataset.size = 'board';
    return;
  }
  const w = window.innerWidth, h = window.innerHeight;
  let size = '1280';
  if (w <= 850 || h <= 400) size = '844';
  else if (w <= 1000 || h <= 560) size = '960';
  document.documentElement.dataset.size = size;
}
setSize();
window.addEventListener('resize', setSize);
if (REDUCED) document.documentElement.classList.add('is-reduced');
if (qs.get('anim') === '0') document.documentElement.classList.add('no-anim');

const STATE_META = {
  available: { label: '可选', cls: 'avail', icon: '' },
  hover: { label: '可择定', cls: 'hover', icon: '' },
  pressed: { label: '松手择定', cls: 'pressed', icon: '' },
  selected: { label: '已选', cls: 'selected', icon: SVG.check },
  unpicked: { label: '未选', cls: 'unpicked', icon: '' },
  locked: { label: '未解锁', cls: 'locked', icon: SVG.lock },
  evolved: { label: '已进化', cls: 'evolved', icon: SVG.check },
};

function tagsHTML(tags) {
  return tags.map((t) => `<span class="cv-tag ${t.cls}">${t.t}</span>`).join('');
}

function pathHTML(c) {
  const flow = c.pathNodes.map((n, i) => `${i ? SVG.arrow : ''}<span class="cv-node ${n.cls}">${n.t}</span>`).join('');
  return `
    <div class="cv-path">
      <div class="cv-path-head"><span class="cv-label">${c.pathTitle}</span><span class="cv-path-note">${c.pathNote}</span></div>
      <div class="cv-path-flow">${flow}</div>
    </div>`;
}

function cardHTML(c, state, i, caption) {
  const meta = STATE_META[state];
  const disabled = state === 'locked' || state === 'evolved' || state === 'unpicked';
  const ctaCls = state === 'selected' || state === 'pressed' ? 'is-primary'
    : (disabled ? 'is-disabled' : (state === 'hover' ? 'is-hover' : ''));
  const ctaText = state === 'selected' || state === 'pressed' ? '择定此牌'
    : (state === 'unpicked' ? '未选' : c.cta);
  const evolvedBand = state === 'evolved'
    ? `<div class="cv-evolved-band">${SVG.check} 已进化 · 形态质变</div>` : '';
  const selectedBand = state === 'selected'
    ? `<div class="cv-selected-band">${SVG.check} 已选 · 待确认</div>` : '';
  return `
  <article class="cv-card st-${state}${disabled ? ' is-disabled' : ''}" data-state="${state}" data-card="${c.id}" style="--i:${i}" tabindex="0"
    aria-label="${c.name}，${meta.label}" aria-disabled="${disabled ? 'true' : 'false'}">
    <div class="cv-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="cv-flash" aria-hidden="true"></div>
    ${selectedBand}${evolvedBand}
    <div class="cv-top">
      <div class="cv-tags">${tagsHTML(c.tags)}</div>
      <span class="cv-statechip">${meta.icon}${meta.label}</span>
    </div>
    <div class="cv-hero">
      <div class="cv-iconwrap">
        <div class="cv-icon"><img src="${c.icon}" alt="${c.iconAlt}"></div>
        ${state === 'evolved' ? `<span class="cv-icon-check">${SVG.check}</span>` : ''}
        ${state === 'locked' ? `<span class="cv-icon-lock">${SVG.lock}</span>` : ''}
      </div>
      <div class="cv-ident">
        <div class="cv-name-row">
          <h2 class="cv-name">${c.name}</h2>
          <span class="cv-lv">${c.lv}</span>
        </div>
        <div class="cv-lineage">${c.lineage}</div>
        <p class="cv-rule">${c.rule}</p>
      </div>
    </div>
    ${pathHTML(c)}
    <div class="cv-deltas" aria-label="数值变化">${c.deltas.map((d) => `<span class="cv-delta">${d}</span>`).join('')}</div>
    <button class="cv-cta ${ctaCls}" type="button" ${disabled ? 'disabled' : ''}>${ctaText}</button>
    ${caption ? `<div class="cv-caption">${caption}</div>` : ''}
  </article>`;
}

function headerHTML() {
  return `
  <header class="cv-head">
    <div class="cv-title-wrap">
      <div class="cv-seal">${SVG.wave}</div>
      <div>
        <div class="cv-kicker">潮 流 闸 口 · 择 卡</div>
        <div class="cv-title-row">
          <h1 class="cv-title">潮流闸口</h1>
          <span class="cv-sub">单张择牌 · 三选一 · 第 7 次择牌 · 1:24 / 3:00</span>
          <span class="cv-mobile-hint">滑动看 3 张牌</span>
        </div>
      </div>
    </div>
    <div class="cv-meta">
      <span class="cv-pill">帆船 · 第 2 阶</span>
      <span class="cv-pill">Lv 10</span>
      <span class="cv-pill">武器 3/4 · 被动 3/3</span>
      <span class="cv-pill is-amber">1:20 保底已启用</span>
    </div>
  </header>`;
}

function footerHTML() {
  const icons = BUILD.weapons.map((w) => `
    <span class="cv-build-ico"><img src="${w.icon}" alt="${w.name}"><i>${w.lv}</i></span>`).join('');
  return `
  <footer class="cv-foot">
    <div class="cv-foot-left">
      <button class="cv-btn ghost" type="button">${SVG.refresh} 重抽 1 次<span class="cv-btn-note">（保底不重置）</span></button>
      <button class="cv-btn ghost" type="button">${SVG.skip} 跳过</button>
      <div class="cv-build">
        <span class="cv-foot-k">本局构筑</span>
        <span class="cv-build-icons">${icons}</span>
        <span class="cv-build-text"><b>${BUILD.text}</b><em>${BUILD.passives}</em></span>
      </div>
    </div>
    <div class="cv-foot-right">
      <div class="cv-goal">
        <span class="k">本局目标</span><span class="t">猎兽人 · 斩杀 珊瑚礁母</span><span class="p">1:24 / 3:00</span>
      </div>
      <span class="cv-hint">点击卡牌选中，再点「择定此牌」确认</span>
    </div>
    <div class="cv-mobile-foot">
      <span class="cv-mobile-hint2">滑动看 3 张牌</span>
      <span class="cv-dots"><i class="on"></i><i></i><i></i></span>
      <span class="cv-pager">1 / 3</span>
    </div>
  </footer>`;
}

function screenData() {
  if (STATE === 'locked') {
    return { cards: [CARDS.chain, CARDS.branch, CARDS.abyss], states: ['available', 'available', 'locked'] };
  }
  if (STATE === 'selected') {
    return { cards: [CARDS.chain, CARDS.branch, CARDS.whirlpool], states: ['selected', 'unpicked', 'unpicked'] };
  }
  if (STATE === 'hover') {
    return { cards: [CARDS.chain, CARDS.branch, CARDS.whirlpool], states: ['available', 'hover', 'available'] };
  }
  if (STATE === 'pressed') {
    return { cards: [CARDS.chain, CARDS.branch, CARDS.whirlpool], states: ['available', 'pressed', 'available'] };
  }
  return { cards: [CARDS.chain, CARDS.branch, CARDS.whirlpool], states: ['available', 'available', 'available'] };
}

function renderScreen() {
  const data = screenData();
  const cards = data.cards.map((c, i) => cardHTML(c, data.states[i], i)).join('');
  document.getElementById('root').innerHTML = `
  <div class="stage cv-stage">
    <img class="cv-bg" src="${BG}" alt="">
    <div class="cv-scrim"></div>
    <div class="cv-fog"></div>
    <div class="grain"></div>
    ${headerHTML()}
    <div class="cv-scroll" id="cvScroll">
      <div class="cv-cards">${cards}</div>
    </div>
    ${footerHTML()}
  </div>`;
}

function renderBoard() {
  const items = [
    { c: CARDS.whirlpool, st: 'available', cap: '① 可选 · Default' },
    { c: CARDS.chain, st: 'hover', cap: '② 悬停 · Hover' },
    { c: CARDS.branch, st: 'pressed', cap: '③ 按下 · Pressed' },
    { c: CARDS.chain, st: 'selected', cap: '④ 已选 · 高亮收束' },
    { c: CARDS.abyss, st: 'locked', cap: '⑤ 不可选 · 未解锁' },
    { c: CARDS.chain, st: 'evolved', cap: '⑥ 不可选 · 已进化' },
  ];
  const cards = items.map((it, i) => cardHTML(it.c, it.st, i, it.cap)).join('');
  document.getElementById('root').innerHTML = `
  <div class="stage cv-stage cv-board-stage">
    <img class="cv-bg" src="${BG}" alt="">
    <div class="cv-scrim"></div>
    <div class="cv-fog"></div>
    <div class="grain"></div>
    <header class="cv-board-head">
      <div>
        <div class="cv-kicker">P24-CARDUI · 升级选卡重做 v2</div>
        <h1 class="cv-board-title">四种状态 · 卡面层级固定 · 暗黑墨青材质</h1>
      </div>
      <div class="cv-board-note">图标（插画）→ 名称 → 一句话规则 → 进化路径 → 数值变化 → 操作<br>选中 140ms 收束 · 入场 3 张 60ms 错峰 · 减少动效直接显示</div>
    </header>
    <div class="cv-board-grid">${cards}</div>
  </div>`;
}

function mount() {
  if (VIEW === 'board') renderBoard(); else renderScreen();
  const scroll = document.getElementById('cvScroll');
  if (scroll) {
    const setPager = () => {
      const cards = [...document.querySelectorAll('.cv-card')];
      const dots = [...document.querySelectorAll('.cv-dots i')];
      const pager = document.querySelector('.cv-pager');
      if (!cards.length) return;
      const sr = scroll.getBoundingClientRect();
      let idx = 0;
      cards.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        if (r.top <= sr.top + Math.min(60, r.height * 0.35)) idx = i;
      });
      idx = Math.max(0, Math.min(cards.length - 1, idx));
      dots.forEach((d, i) => d.classList.toggle('on', i === idx));
      if (pager) pager.textContent = `${idx + 1} / ${cards.length}`;
    };
    scroll.addEventListener('scroll', setPager, { passive: true });
    setPager();
    const go = (n) => {
      const target = document.querySelectorAll('.cv-card')[n];
      if (!target) return;
      const sr = scroll.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      scroll.scrollTop += tr.top - sr.top - 2;
      setPager();
    };
    if (SCROLL_TO === 'locked' || SCROLL_TO === '3') go(2);
    else if (SCROLL_TO === '2') go(1);
  }
}
mount();

// 等待字体与图片，给截图脚本一个稳定信号
const ready = () => {
  Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    ...Array.from(document.images).map((img) => (img.complete ? Promise.resolve() : new Promise((res) => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', res, { once: true });
    }))),
  ]).then(() => {
    setTimeout(() => { window.__CARDUI_READY = true; }, 80);
  });
};
ready();
