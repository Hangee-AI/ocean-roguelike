# REPORT P22Q-11 · 视觉与 UI 系统重做

**碰热文件**：
- `js/levelup.js`（仅呈现层：短屏布局 / 进化提示回退 / 重抽与横幅文案；**未改抽卡逻辑与概率**）
- `js/actions.js`（仅按钮纵向定位：横屏 520+ 的冲刺/技能整体上移 6px；`controlLayout` 仍为唯一输入区域来源）
- `js/game.js`（仅 4 处玩家可见文案：「广告未配置」→「广告暂不可用 / 重抽暂不可用 / 遗物翻倍暂不可用」）
- `js/legal.js`（仅 1 处法务文案：提示「联机未配置」→「联机暂未开放」）
- `tools/ui_snapshots/baseline/`（18 张基线随本次 UI 重做更新；快照自测仍 PASS）

**未触碰**：`js/config.js` 数值、`js/contracts.js`、`js/biomeBoss.js`、`js/levelup.js` 抽卡/概率逻辑、`preview.html`、`tools/regress`、token/keystore。

## 基础信息
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-11`（不 force，不推 main / `p20/integration`）
- 主视觉锁定：P18/P19 暗黑海面 + 旧英雄船背景 + 旧船体模型 + 灯笼暖光 + 青绿/琥珀点缀；P20 纸面/扁平剪影不作主视觉。

## 交付物
- 视觉规范一页：[VISUAL_SPEC.md](docs/review/p22q/11/VISUAL_SPEC.md)
- 修复清单：[FIXES.md](docs/review/p22q/11/FIXES.md)
- 三张参考屏（+Boss HUD）× 三档：
  - `docs/review/p22q/11/reference/01_menu_{1280x720,960x540,844x390}.png`
  - `docs/review/p22q/11/reference/02_battle_{...}.png`（局内 HUD）
  - `docs/review/p22q/11/reference/03_boss_{...}.png`（Boss 血条/阶段）
  - `docs/review/p22q/11/reference/04_levelup_{...}.png`（升级三选一）
- 全界面 19 屏 × 3 档 = 57 张：`docs/review/p22q/11/screens/`
  （menu / more / modes / prep / shipyard / shipviewer / codex / settings / feedback / daily / board / help / worldmap / battle / boss / levelup / result / pause / contract）
- 修复前同口径 57 张：`docs/review/p22q/11/before/`
- 三档对比：
  - `compare/reference_3res.png`（参考屏 × 3 档）
  - `compare/all_screens_1280x720.png` / `all_screens_960x540.png` / `all_screens_844x390.png`
  - `compare/before_after_1280x720.png` / `before_after_844x390.png`（8 个重点屏前后对比）
- 复现：`python3 tools/p22q_11_capture.py --set p22q --out <dir>`；844×390 统一注入横屏刘海安全区 `left/right=44`。

## 本轮改动摘要
1. **主菜单**：唯一主按钮「起锚出海」+ 副标；次入口 2×2「海图 / 船坞 / 图鉴 / 联机」；底部收拢「每日 / 最佳 / 手记 / 设置」；主视觉完整露出；去掉隐藏式「手记 · 图鉴/联机/设置」入口；竖屏 390×844 同步重排验证。
2. **局内 HUD**：移除两行武器构筑条（进暂停/结算），左侧仅留生命/等级/状态/道具；冲刺+技能上移 6px 离底边；击杀飘字下移 6px 与小地图/连杀分层；Boss 血条标题显式「一阶段 / 狂潮相位 / 力竭」。
3. **升级三选一**：新增短屏布局，844×390 下三卡对齐、内容不压、重抽按钮完整；清除 `由evolve进化` 与「广告未配置」测试/开发文案。
4. **船坞备战**：中文 kicker；短屏重排解决按钮与预览重叠；补三阶外观路径；蓝图船只显示未解锁与真实解锁条件。
5. **船型与船阶**：短屏紧凑熟练度区，修复右侧属性/熟练度/下一阶重叠；三阶外观保留。
6. **船坞改装 / 模式选择 / 航海图鉴**：短屏高度重算，修复末行裁切、行内文字溢出、标题与 kicker/页签相压。
7. **其余屏**（手记/设置/每日/排行/帮助/结算/海图/暂停/契约/反馈）：统一深墨+铜线视觉与文案；清除「联机大厅」「联机未配置」「广告未配置」等开发/旧称；三档 0 重叠 0 裁切 0 占位。

## 门禁结果（全部通过）
- `node tools/build-gate.mjs --skip-sim`：PASS（127 文件语法/模块图）
- `npm run check:text`：PASS（33 项）
- `npm run assets:check`：PASS
- `npm run check:fonts`：PASS（缺字 0）
- `npm run check:p20-guards`：PASS
- `npm run check:pack`：PASS（224 文件 / 3.73MB）
- `npm run test:snapshots`：PASS（18 张，6 屏 × 3 视口）
- `npm run test:snapshots:self`：PASS
- `node tools/check_ui_clean.mjs`：PASS（126 个 JS 命中文 0；7 关键界面接入 tokens+components）
- `npm run test:server`：PASS（26/26）
- `npm run release:check:ci`：PASS（5 项；模拟器重编译/console 扫描按 --skip-sim 未跑）
- `npm run test:regress:quick`：PASS（608 项，失败 0）

## 推送状态（代理环境 401；改为 bundle 交接）
- 本地分支：`deliver/P22Q-11`（提交见 `git log -1`），父提交 `0a5ed24`（与 `origin/deliver/P21-INT1` 一致）。
- 推送前 `git fetch origin`：`deliver/P21-INT1` 仍在 `0a5ed24`；`main` 为 `28244a0`；远端不存在 `deliver/P22Q-11`（新分支，不会覆盖任何他人分支）。
- 直连（清除 `http_proxy`/`https_proxy`/`HTTP_PROXY`/`HTTPS_PROXY`，并 `git -c http.proxy= -c https.proxy= -c http.sslVerify=true`）单次尝试在 45s 超时（exit 124），当前沙箱无直连出口；未继续直连重试。
- 同 token 经本地代理 `127.0.0.1:18080` 时 GitHub 返回 401 `Bad credentials`（无鉴权同端点可通 200），判定为代理环节所致；临时 askpass 脚本已删除，token 未落盘/未进 commit/remote/报告。
- 最终交接：已生成离线 bundle（仅含 `0a5ed24..deliver/P22Q-11`，可 fast-forward 到基线之上）：
  `/trae/shared/agv2_681539c301555f33b7b2051d2234c88e86596a81/p22q11/deliver-P22Q-11.bundle`
  由 lead 在干净沙箱 `git fetch <bundle> deliver/P22Q-11` 后推送；交付消息附当前 HEAD SHA、bundle 大小与 sha256。
- 推送完成后复核：`git ls-remote origin refs/heads/deliver/P22Q-11`。

## 说明 / 待 lead 定
- `contracts.js` 属明确禁改的热文件，契约弹层 844×390 未改代码；实拍截图显示卡片在屏内（16..378），仅背景 HUD 在弹层外沿可见，如需全屏暗化请契约负责人调整。
- `tools/ui_snapshots/baseline` 因本次 UI 重做与菜单入口增加而更新；快照自测与回归均通过。
- 未执行模拟器重编译（环境无模拟器，按仓库脚本 `--skip-sim` 口径）。
