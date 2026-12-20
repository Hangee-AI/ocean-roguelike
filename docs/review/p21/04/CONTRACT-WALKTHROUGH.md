# P21-04 契约界面文案走查记录

- 分支：`deliver/P21-04`｜基线：`p20-rc2`（`5747608`）
- **历史草案标注（P22-Q INT）**：本走查的 8 契约/开局三选一从未接入 `js/contracts.js`；5 张新契约与 8 契约口径已删除，实装口径为 3 张，见 `docs/叙事/P21-04-潮汐契约.md`。本文件仅作历史记录保留。
- 性质：**文案/排版走查稿（HTML 静态稿 + 截图），不是实机截图**；8 契约代码由主线按 `docs/叙事/P21-04-潮汐契约.md` §7 接线后，需再用实机复拍。
- 走查文件：
  - `contract-open-960x540.png`（开局三选一横屏）
  - `contract-open-390x844.png`（开局三选一竖屏）
  - `contract-all-1280x800.png`（8 契约总表 + HUD/回述）
  - 源稿：`contract-open-960x540.html`、`contract-open-390x844.html`、`contract-all-1280x800.html`
  - 自检：`docs/review/p21/04/tools/validate_copy.py` → `copy-check.txt` / `copy-check.json`（**PASS 339/339**）

## 1. 开局三选一可读性走查

| 检查项 | 结果 |
|---|---|
| 标题 / 副句 / 倒计时是否一眼读完 | 标题 `潮汐契约 · 选一张带上船`，副句 `本局只签一张；不选不扣东西`，倒计时 `剩 8 秒 · 超时本局不签`，均 1 行 |
| 三张卡是否等宽、同层信息一致 | 960 横屏 3 列等宽；390 竖屏 3 行堆叠；每张只放名称/题签/规则/风险/提示/页脚 |
| 8 秒决策是否可能 | 每张卡：名称 4 字 + 规则 ≤18 字 + 风险 ≤18 字 + 提示 ≤14 字；无长段数值说明；点卡即签，次按钮不签 |
| 文字溢出/裁切 | 960/390 走查截图未见溢出；规则行最长 18 字仍在卡宽内；主线用 `CardFrame` 时继续由 `checkCardSpec` 断言 0 违规 |
| 与现有 3 契约卡框一致 | 沿用纸面 + 稀有度边饰 + 图标主视觉位 + 名称/规则/风险/提示/页脚，不另起卡框 |

## 2. 八张契约决策覆盖矩阵

| 契约 | 决策 1 | 决策 2 | 非“加血加伤”的证据 |
|---|---|---|---|
| 重潮 `heavyTide` | 升级保底高质卡：拿新武器/进化线还是修理稳血 | 敌密下的绕圈与资源取舍 | 卡质保底 + 遗物倍率；不只是敌人数值 |
| 静海 `calmSea` | 主动武器停火，改拿被动/改造/道具/走位 | 撑时长换遗物还是冒险开箱 | 关闭主动火力通道 + 时间结算 |
| 献祭 `sacrifice` | 立刻舷炮进化，后续押炮击流 | 最大船体与补给先花哪件 | 不可逆进化 + 船体/补给代价 |
| 残船 `leakTide` | 禁自修/修船，道具池与保命路线改写 | 残血吃加成还是先保血 | 关闭回血通道 + 残血火力/航速收益 |
| 悬赏 `bountyTide` | 找精英队还是绕开 | 单体/破甲构筑优先，补经验/移速 | 改收益来源与目标选择，改经验结构 |
| 贪潮 `lootTide` | 绕路开箱还是走安全线 | 开箱前清场/留控制还是开完就跑 | 改地图资源分布 + 开箱伏兵时机 |
| 速成 `ripenTide` | 先冲武器等级早进化还是补被动 | 被动槽少一格：放弃被动还是留保命 | 改进化条件 + 槽位上限 |
| 赶潮 `squallTide` | 早进圈还是贪外围 | 位移/控场 vs 纯输出，BOSS 入场站位 | 改风暴时间/半径 + 圈内收益 |

## 3. 兼容性走查

| 对象 | 走查结论 |
|---|---|
| 5 船 | 船型规则不算主动武器（静海下仍生效）；残船/悬赏/赶潮/速成与各船有明确强弱倾向（见契约文档 §4） |
| 进化分支 | 速成免配套被动仍保留分支二选一；献祭固定基础形态；不破坏现有 3 分支与新 4 分支 |
| 船体改造 | 规定“改造先结算、契约后覆盖”的顺序；残船对回血/修船改造标灰，速成在外部槽位加成后 -1（最低 1） |
| Boss Rush | `_b1` 守卫不弹三选一、不写 `store.runs`、不残留；不影响 Boss 二阶段与 P21-07 文案 |
| 同屏双人 / 联机 | `players !== 1` / `online` 不弹、不写档；不出现半生效状态 |
| 每日潮汐 / 异象 / 事件 / 深海契约 | 不重名；契约走独立 `_rng`，不共用异象/事件随机流；`ContractBoard` 深海契约不改 |

## 4. 记录点（盲测可直接用）

- 代码侧：`store.drafts[]`（最近 20 次：`offered/picked/skipped/seconds/reason/shipId/biome/win`）、`store.contract[id].picked`、`Contracts.snapshot().draft`、`result.contract.recall`；`store.runs` 只统计标准单人完成局。
- 盲测表：`blind-test-record-template.csv`（表头已备，**未填任何数据**）。收集口径：
  - 10 局至少 4 个不同契约被实际选择：按 `picked` 去重计数；
  - ≥3/5 愿意换契约重开：记录 `willing_switch_1to5`（≥4 记愿意）；
  - ≥3/5 能复述规则：记录 `restate_rule_correct`（是/否）+ 玩家原话；
  - “这局特殊在哪”：记录 `special_this_run_verbatim`，不要由测试者代写。

## 5. 复现命令

```bash
cd /workspace/ocean
python3 docs/review/p21/04/tools/validate_copy.py
# 输出：copy-check.txt / copy-check.json（PASS 339/339）

# 重拍走查截图（需要 chrome/chromium）：
cd docs/review/p21/04
/opt/google/chrome/chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=960,540 --virtual-time-budget=1500 \
  --screenshot=contract-open-960x540.png file:///workspace/ocean/docs/review/p21/04/contract-open-960x540.html
```
