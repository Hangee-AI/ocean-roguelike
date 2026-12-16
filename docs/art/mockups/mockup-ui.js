// P18-E1 原型外壳：视口切换、工具栏、全屏截图参数、低特效/色弱演示开关
(function () {
  const PAGES = [
    ['battle', '战斗 / HUD'],
    ['levelup', '升级面板'],
    ['result', '结算页'],
    ['menu', '主菜单'],
    ['silhouettes', '40px 剪影'],
    ['index', '索引'],
  ];
  const qs = new URLSearchParams(location.search);
  const page = document.body.dataset.page || '';
  const stage = document.getElementById('stage');
  let vp = qs.get('vp') || (stage ? (stage.dataset.vp || '1280') : '1280');
  const bare = qs.get('bare') === '1';
  const cb = qs.get('cb') === '1';
  const low = qs.get('low') === '1';

  if (bare) document.body.classList.add('bare');

  function buildToolbar() {
    const host = document.getElementById('toolbar');
    if (!host) return;
    host.className = 'toolbar';
    host.innerHTML = `
      <span class="brand">怒潮孤帆 · P18 视觉原型</span>
      <nav>${PAGES.map(([id, label]) =>
        `<a href="mockup-${id}.html${id === 'index' || id === 'silhouettes' ? '' : ''}" class="${id === page ? 'on' : ''}">${label}</a>`
      ).join('')}</nav>
      <span class="grow"></span>
      <div class="toggles">
        <button type="button" data-toggle="low" class="${low ? 'on' : ''}" title="降低粒子与动态">低特效</button>
        <button type="button" data-toggle="cb" class="${cb ? 'on' : ''}" title="色弱安全模式">色弱</button>
      </div>
      <div class="vp-switch">
        <button type="button" data-vp="390" class="${vp === '390' ? 'on' : ''}">390×844</button>
        <button type="button" data-vp="1280" class="${vp === '1280' ? 'on' : ''}">1280×720</button>
      </div>
      <button type="button" id="bareLink" title="隐藏工具栏，仅保留画面">全屏预览</button>
    `;
    host.querySelectorAll('[data-vp]').forEach((b) => b.addEventListener('click', () => setVp(b.dataset.vp)));
    host.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.toggle;
      const on = !b.classList.contains('on');
      b.classList.toggle('on', on);
      if (stage) {
        if (key === 'low') stage.classList.toggle('fx-low', on);
        if (key === 'cb') stage.classList.toggle('cb-mode', on);
      }
      window.dispatchEvent(new CustomEvent('p18-toggle', { detail: { key, on } }));
    }));
    const link = host.querySelector('#bareLink');
    if (link) link.addEventListener('click', () => {
      const q = new URLSearchParams(location.search);
      q.set('bare', '1');
      q.set('vp', vp);
      location.search = q.toString();
    });
  }

  function fit() {
    if (!stage || bare) return;
    const w = stage.offsetWidth, h = stage.offsetHeight;
    if (!w || !h) return;
    const availW = Math.max(240, window.innerWidth - 32);
    const availH = Math.max(240, window.innerHeight - 88);
    const s = Math.min(1, availW / w, availH / h);
    stage.style.transform = `scale(${s})`;
    const wrap = stage.parentElement;
    if (wrap) wrap.style.height = Math.round(h * s) + 'px';
  }

  function setVp(next) {
    if (!stage) return;
    vp = next;
    stage.dataset.vp = vp;
    document.documentElement.dataset.vp = vp;
    document.querySelectorAll('.toolbar [data-vp]').forEach((b) => b.classList.toggle('on', b.dataset.vp === vp));
    window.dispatchEvent(new CustomEvent('p18-vp', { detail: { vp } }));
    requestAnimationFrame(fit);
  }

  window.P18UI = { get vp() { return vp; }, get bare() { return bare; }, get cb() { return cb || !!stage?.classList.contains('cb-mode'); }, get low() { return low || !!stage?.classList.contains('fx-low'); }, setVp, fit };

  buildToolbar();
  if (stage) {
    stage.dataset.vp = vp;
    document.documentElement.dataset.vp = vp;
    if (cb) stage.classList.add('cb-mode');
    if (low) stage.classList.add('fx-low');
  }
  window.addEventListener('resize', fit);
  window.addEventListener('load', () => { fit(); window.dispatchEvent(new CustomEvent('p18-ready')); });
  fit();
  setTimeout(fit, 60);
})();
