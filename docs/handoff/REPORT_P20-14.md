# P20-14 回归热区/重叠修复 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p20/integration` @ `ce61b35`（读取 `deliver/P20-12` 的 `docs/handoff/REPORT_P20-12.md` 与 `docs/handoff/P20-12/evidence/`）
- 交付分支：`deliver/P20-14`
- 范围：只修 P20-12 指出的 3 条 P1（结算辅助热区、图鉴成就翻页热区、390×844 三处重叠）+ 2 条 P2（390 暂停×冲刺 7px、960 船坞改造行 6px）；不改玩法数值、不放宽探针阈值。
- 改前/改后截图与探针：`docs/handoff/P20-14/screenshots/{before,after}/`、`docs/handoff/P20-14/evidence/`；探针脚本 `docs/handoff/P20-14/tools/probe_p20_14.py`（只读状态）。

## 1. 改了什么

| 问题 | 文件 | 改动 |
|---|---|---|
| P1-2 结算页辅助热区 | `js/result.js` | 辅助行（终局/广告/分享录屏）按 ≥44px 有效热区独立占位，行间 1px 分界；每个按钮在布局时生成 `hit` 矩形；`onTap` 直接使用 `hit`（去掉原先 mini 只向下扩/普通只对称扩导致与 endgame 重叠 10px 的算法）；主/次按钮同样写 `hit`。 |
| P1-3 图鉴成就翻页 | `js/menu.js` | 成就页翻页按钮视觉高度 20→44（宽 56）、`hitBox(...,0,44)`；`footerH` 24→48 为按钮预留空间；`_codexTap` 中不可见的 action 热区仅在 `codexTab < 6` 生效，避免 tab8 时 action 矩形拦截翻页点击（基线实测 next 仅 4×1/4×2 可点）。 |
| P1-1 390×844 重叠 | `js/hud.js` | 竖屏 Boss 条 `y=max(340,h-286)`（390×844 为 558，避让激活摇杆包络）；`_topBannerY(w,L)` 支持在有撤离倒计时时下移到倒计时牌下方（`evacEy+60`=336，避让 evac_countdown）。重叠检测与绘制共用同一几何。 |
| P2-1 390 暂停×冲刺 | `js/game.js` | 竖屏暂停纸签 `x` 左移 8px（`sw/2-w/2-14`，390 宽下 x=155..207），与冲刺键 (238,792,r24) 的 r+6 热区（左缘 208）留 1px 间隔。 |
| P2-2 960 船坞改造行 | `js/menu.js` | compact 横屏船坞面板高度 330→440（`min(440,h-56)`），960×540 下改造行 30→48 高、行距 38→56，≥44 且相邻行零重叠。 |

## 2. 改前 → 改后

### 2.1 结算页 `result-hit-test`（三视口一致）

| 项 | 改前 | 改后 |
|---|---|---|
| share / record 有效热区 | `92×35` | `92×44` |
| 有效热区与 endgame 重叠 | 2 对 × `92×10` | 0 |
| 点 share/record 下缘 +5px | 返回 `endgame` | 返回自身 `share` / `record` |
| 所有按钮有效热区 ≥44×44 | false | true（1280×720 / 960×540 / 390×844） |

证据：`evidence/result-hit-test.json`（含 before/after）、`result-hit-test-{before,after}.json`。

### 2.2 图鉴成就页翻页

| 项 | 改前 | 改后 |
|---|---|---|
| 视觉尺寸 | `56×20`（P20-12 记 64×36 几何） | `56×44` |
| 实际可点范围（三视口实测） | 1280/960 prev 65×45、next 4×1~4×2；390 prev/next 均 4×2（被 action 矩形拦截） | prev / next 均 `57×45` 扫描值（连续几何 `56×44`，含端点采样） |

证据：`evidence/hud-hit-test.json`、`evidence/probe-{before,after}.json`；截图 `screenshots/{before,after}/codex_tab8_*`。

### 2.3 P19-08 重叠检测（`tools/p19_08_overlap.py` 原脚本、未改阈值）

| 视口 | 改前 overlap | 改后 overlap |
|---|---:|---:|
| 390×844 | 3（`boss_warning×evac_countdown:1`、`boss_warning×joystick:2`） | 0 |
| 960×540 | 0 | 0 |
| 1280×720 | 0 | 0 |

证据：`evidence/overlap-before/`、`evidence/overlap-after/overlap-summary.json`；截图 `screenshots/{before,after}/overlap_{390x844,960x540}_*.png`。

### 2.4 两条 P2

| 项 | 改前 | 改后 |
|---|---|---|
| 390×844 暂停×冲刺 | 暂停有效热区 x163..215 与冲刺 r+6（左缘208）重叠 7px；点 (210,792) → `pauseHit=true, paused=true` | 暂停 x155..207，overlap=false；点 (210,792) → `pauseHit=false, dashHit=true, pausedAfterTap=false` |
| 960×540 船坞改造行 | 11 行两列共 9 对相邻行各重叠 `249×6`；`rowH=30, rowGap=38`；(400,214) 命中 hull「还差 30」 | 9 对重叠→0；`rowH=48, rowGap=56`；(400,214) 命中 lookout「还差 80」 |

证据：`evidence/hud-hit-test.json`、`screenshots/{before,after}/game_hud_390x844_*.png`、`yard_960x540_*.png`。

## 3. 门禁与探针复跑

```bash
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node server/package-check.mjs
python3 tools/p18_gate.py
python tools/regress/run.py
python3 tools/p19_08_overlap.py --viewports 390x844,960x540,1280x720 --out-dir docs/handoff/P20-14/evidence/overlap-after
python3 docs/handoff/P20-14/tools/probe_p20_14.py --phase after
python3 docs/handoff/P20-04/tools/probe_p20_04.py
python3 docs/handoff/P20-05/tools/probe_p20_05.py
python3 docs/handoff/P20-07/tools/probe_p20_07.py
python3 docs/handoff/P20-09/tools/probe_p20_09.py
```

| 项 | 结果 |
|---|---|
| `build-gate --skip-sim` | PASS（121 文件 / 346 import，缺失 0） |
| `check:text` | 33 项 / 失败 0 |
| `check:pack` | PASS（主包 218 文件 3.90 MB ≤4 MB；分包 92 文件 1.35 MB；忽略规则 24/24） |
| `p18_gate` | PASS 22 / FAIL 0 / BLOCKED 0 |
| `test:regress` | PASS 650 / 失败 0（含 20 局混合模式与 660 次 Monkey） |
| P20-04 探针 | PASS 81/81 |
| P20-05 探针 | PASS 39/39 + 随机 10 帧 |
| P20-07 探针 | PASS 138/138 |
| P20-09 探针 | PASS 65/65 |
| P19-08 overlap | PASS，三视口全 0 |
| P20-14 探针 | result 三视口 0 重叠/全 ≥44/下缘命中自身；codex 翻页 ≥44；pauseDash 0 重叠；yard 0 重叠 |

## 4. 残留

- 无本单阻塞项；P20-12 的 P2-3（分包不可用时 `ensureP20Group` 仍发起 4 个必败请求）不在本次范围，未改。
- `tools/p19_08_overlap.py` 仍未纳入 `npm test` 门禁（沿用 P20-12 观察，本次不改工具链）。
- 本次未改玩法数值与探针阈值；P20-04/05/07/09 原任务证据文件未改（复跑副本输出留在 `docs/handoff/P20-14/evidence/`）。
