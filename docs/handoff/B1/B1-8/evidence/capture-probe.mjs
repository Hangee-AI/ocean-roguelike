#!/usr/bin/env node
/**
 * Reproduce B1-8 real-canvas event captures without changing game source.
 * Node + Playwright required. Example:
 *   B18_BASE_URL=http://127.0.0.1:8123 \
 *   B18_CHROME=/opt/google/chrome/chrome \
 *   node docs/handoff/B1/B1-8/evidence/capture-probe.mjs
 * Outputs to B18_OUT (default /tmp/b18-reprobe), never to the repo by default.
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.B18_BASE_URL || 'http://127.0.0.1:8123';
const out = process.env.B18_OUT || '/tmp/b18-reprobe';
const executablePath = process.env.B18_CHROME || undefined;
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
await page.goto(`${base}/_sim_harness.html?ui=1`, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction('window.__ready === true', { timeout: 60000 });
await page.evaluate(() => window.__boot());
await page.waitForTimeout(1000);

await page.evaluate(() => {
  const g = window.__game;
  window.__shots = {};
  window.__shotMeta = [];
  window.__picks = [];
  window.__bossStates = [];
  const save = (label, kind = 'live') => {
    if (window.__shots[label]) return;
    try {
      g.render();
      window.__shots[label] = g.canvas.toDataURL('image/png');
      const p = g.players?.[0];
      window.__shotMeta.push({
        label, kind, t: +((g.director?.time) || 0).toFixed(2),
        hudTime: +(g.hud?.time || 0).toFixed(2),
        level: p?.level ?? null, stage: p?.ship?.stage ?? null,
        evolved: g._evolvedCount && p ? g._evolvedCount(p) : null,
        bossState: g.boss?.state ?? null, hp: p ? Math.round(p.ship.hp) : null,
      });
    } catch (e) { window.__shotMeta.push({ label, error: String(e) }); }
  };
  window.__saveChoice = (label) => {
    const lu = g.levelup;
    if (!lu?.active) return false;
    lu.time = 1;
    lu.appear = 1;
    if (lu.cards) for (const c of lu.cards) c.appear = 1;
    save(label, 'same-run-panel-replay');
    return true;
  };
  const origOpen = g._openChoices.bind(g);
  g._openChoices = function (...args) {
    const r = origOpen(...args);
    const choices = g.levelup?.choices || [];
    window.__pendingChoiceShot = choices.some((c) => c.evolve) ? 'evolve-card-first' : 'levelup-first';
    return r;
  };
  const origPick = g._pickChoice.bind(g);
  g._pickChoice = function (i) {
    const ch = g.levelup.choices?.[i];
    if (ch) {
      window.__picks.push({ t: +g.director.time.toFixed(2), id: ch.id, evolve: !!ch.evolve });
      if (window.__pendingChoiceShot) {
        window.__saveChoice(window.__pendingChoiceShot);
        window.__pendingChoiceShot = null;
      }
    }
    return origPick(i);
  };
  const origEvo = g._evolve.bind(g);
  g._evolve = function (p, kind) {
    const r = origEvo(p, kind);
    window.__evoAt = g.director.time;
    window.__evoKind = kind;
    return r;
  };
  const origUpdate = g.update.bind(g);
  g.update = function (dt) {
    const r = origUpdate(dt);
    const t = g.director?.time || 0;
    if (t >= 2) save('opening-02s');
    if (t >= 30) save('combat-30s');
    if (t >= 90) save('combat-90s');
    if (t >= 130) save('storm-130s');
    if (window.__evoAt && t >= window.__evoAt + 0.5) save('evolve-after');
    const B = g.boss;
    if (B?.active) {
      const last = window.__bossStates.at(-1);
      if (!last || last.state !== B.state || t - last.t > 5) {
        window.__bossStates.push({ t: +t.toFixed(2), hudTime: +g.hud.time.toFixed(2), state: B.state, hp: Math.round(B.hp) });
      }
      if (['rise', 'telegraph', 'sweep'].includes(B.state)) save('boss-telegraph');
      if (B.state === 'recover') save('boss-recover');
    }
    if (g.result?.active) {
      g.result.time = 1;
      g.result.gradeK = 1;
      save('result', 'same-run-result-replay');
    }
    return r;
  };
});

const result = await page.evaluate(() => window.__runSim({
  arch: 'gunner', seed: 'marketing008', tpl: 'isles', ship: 'sail', engage: 2,
}));
const labels = await page.evaluate(() => Object.keys(window.__shots));
for (const label of labels) {
  const dataUrl = await page.evaluate((l) => window.__shots[l], label);
  await writeFile(path.join(out, `${label}-960x540.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
}
const evidence = {
  base: '28244a074c7b9d66eeaa8784973392cf43709bac',
  capturedAt: new Date().toISOString(),
  environment: `${base}; Chromium; 960x540; existing gunner bot; fixed update(0.05); no config changes`,
  options: { arch: 'gunner', seed: 'marketing008', tpl: 'isles', ship: 'sail', engage: 2 },
  result,
  shotMeta: await page.evaluate(() => window.__shotMeta),
  picks: await page.evaluate(() => window.__picks),
  bossStates: await page.evaluate(() => window.__bossStates),
  pageErrors,
};
await writeFile(path.join(out, 'probe-run-reproduced.json'), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ out, labels, win: result.win, time: result.time, bossSpawnT: result.bossSpawnT, pageErrors }, null, 2));
await browser.close();
