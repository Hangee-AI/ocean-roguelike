#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q 单包收尾：写入正确启动说明/玩家可见更新/10 张代表截图并重打 zip。"""
from __future__ import annotations

import hashlib
import json
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[5]
EVD = ROOT / 'docs/review/p22q/14/evidence'
PKG_ROOT = pathlib.Path('/workspace/pkg-p22q-14')
PKG = PKG_ROOT / 'ocean-playtest-p22q'
VERSION = sys.argv[1] if len(sys.argv) > 1 else '8908f8e'
LABEL = 'P22-Q 质量候选（合 01/02/03/06/07/08/09/10/11/12/13）'

SHOTS = [
    ('01_main_menu.png', EVD / 'final/menu_1280x720.png', '主菜单：暗黑海面主视觉 + 唯一主按钮起锚出海 + 4 个次级入口'),
    ('02_ships_3tiers.png', EVD / 'final/shipviewer_1280x720.png', '船型/船阶：5 船与 3 阶外观、属性、特性与解锁状态'),
    ('03_worldmap.png', EVD / 'final/worldmap_1280x720.png', '海图：5 图规则/解锁/首次奖励与航路选择'),
    ('04_levelup.png', EVD / 'final/levelup_1280x720.png', '升级三选一：三卡对齐、单选、进化提示“由舷侧火炮·二选一”'),
    ('05_battle_hud.png', EVD / 'final/battle_1280x720.png', '战斗：最小 HUD + 可读性语义 + 5 家族反馈'),
    ('06_boss_telegraph.png', EVD / 'q02-after/scenes/after_boss_reef_telegraph_1280x720.png', 'Boss 预警：珊瑚礁母扇形礁刺前摇'),
    ('07_boss_phase2.png', EVD / 'q02-after/scenes/after_boss_village_phase2_1280x720.png', 'Boss 转阶段：焚村海妖二阶段演出'),
    ('08_evolve.png', EVD / 'q02-after/scenes/after_evolve_1280x720.png', '进化瞬间：连环炮阵 0.14s 停顿 + 镜头拉近 + 色调 + 文字'),
    ('09_result.png', EVD / 'final/result_1280x720.png', '结算：死因/亮点/下一局试什么/再来一局'),
    ('10_contract.png', EVD / 'final/contract_1280x720.png', '局内契约卡：代价/收益/拒绝与接受'),
]

LAUNCH = f"""怒潮孤帆 · P22-Q 单包启动说明
================================
版本：{LABEL}
构建：deliver/P22Q-14 @ {VERSION}
日期：2026-12-20

一、怎么启动（离线，不需要 Node / Python / 安装器）
1. 先把整个 zip 解压到任意文件夹（不要直接在 zip 里双击）。
2. 任选其一：
   - Windows：双击 start-windows.bat
   - macOS：双击 start-macos.command（首次若被拦，右键 → 打开）
   - Linux：双击 start-linux.sh
   - 或直接双击 ocean-roguelike.html，用 Chrome / Edge / Safari 打开。
3. 主菜单点「起锚出海」→ 出征准备页点「确认出航」（共 2 次确认）即进入对局。

二、操作
- 拖动屏幕任意处 = 虚拟摇杆移动；舷炮自动开火。
- 右下角「冲刺」「风暴之眼」两个动作键；桌面也可用 WASD / Space / K。
- 顶部中央「暂停」；暂停页可看战况摘要并回船坞。
- 一局约 3 分钟：活到 3:00 撤离；2:20 巨兽上涌，击败有额外奖励。

三、包含内容
- 5 张海图（珊瑚礁湖/冰裂海峡/渔村浅滩/沉船墓场/深渊裂谷）、5 个 Boss、5 艘船（含蓝图船破冰号/渔火号，每船 3 阶外观）。
- 18 把武器、22 条进化、11 个被动、8 件船体改造、15 件道具、8 类局内事件 + 5 海域二拍事件 + 4 组奇遇 + 6 种异象。
- 7 个模式：单人清图、同屏双人、海王试炼、每日潮汐、无尽航行、断粮航线、残躯试航。
- 3 张已接线契约：重潮/静海/献祭（0:35/0:55/1:10 各 80% 出现，可拒绝）。
- 图鉴 18 类 / 91 项；旧档（ocean_* / 生涯 v3/v5 / archive v1）自动迁移。

四、存档与离线
- 进度保存在浏览器 localStorage；清理站点数据会重置本地进度。
- 本包为离线单文件，不连服务器；「联机」入口在无服务器时灰显，不影响单人与同屏双人。

五、本包边界（如实）
- 本包是 P22-Q「质量候选（部分合入）」：已合入 Q01/Q02/Q03/Q06/Q07/Q08/Q09/Q10/Q11/Q12/Q13；
  Q04/Q05 未回传，8 契约中 5 张、部分低选取武器/进化与 C 级问题仍未解决，不代表最终发售版本。
- 真机/抖音模拟器/AppID/商店/5 人盲测未做，不计为已通过。
- 详细判定见 docs/review/p22q/14/matrix.md、c-list.md、docs/handoff/REPORT_P22Q-14.md。
"""

README = f"""# 怒潮孤帆 · 桌面可玩包（{LABEL}）

- 版本：deliver/P22Q-14 @ {VERSION}
- 一局 3 分钟：活到 3:00 撤离；击败 Boss 可得额外奖励。
- 不需要安装 Node / Python / 任何运行库；解压后双击即可玩。

## 三步开始

1. **解压**整个压缩包到任意文件夹（请先解压，不要只双击 zip 里的文件）。
2. **启动**：Windows 双击 `start-windows.bat`；macOS 双击 `start-macos.command`；Linux 双击 `start-linux.sh`；也可直接用 Chrome/Edge/Safari 打开 `ocean-roguelike.html`。
3. 主菜单点 **「起锚出海」** → 出征准备页点 **「确认出航」**（2 次确认）进入游戏。

## 操作

- 拖动屏幕 = 移动；舷炮自动开火；右下角「冲刺」「风暴之眼」；顶部中央「暂停」。
- 桌面：WASD 移动、Space 冲刺、K 风暴之眼；Esc 暂停。

## 模式

单人清图（5 海图）/ 同屏双人 / 海王试炼 / 每日潮汐 / 无尽航行 / 断粮航线 / 残躯试航。

## 常见问题

- Windows 提示“已保护你的电脑”：点「更多信息 → 仍要运行」。
- macOS 首次双击 `.command` 被拦：右键 → 打开；或终端 `chmod +x start-macos.command`。
- 画面卡顿：游戏中「设置 → 视觉显示」可切换画质（自动/高/中/低），并可开「降低震动」「降低特效」。
- 存档：保存在浏览器 localStorage；旧档自动迁移；清理站点数据会重置。
- 本包离线单文件，不含联机服务器；「联机」入口灰显不影响单人与同屏双人。
- 本包为质量候选，不代表最终发售版本；详见 `启动说明.txt`。
"""

NOTES = f"""# 怒潮孤帆 · 玩家可见更新（P22-Q 质量候选）

适用版本：`deliver/P22Q-14` @ {VERSION}（合入 P22-Q01/02/03/06/07/08/09/10/11/12/13）。
本包**没有新增海图/船只/武器/模式/货币**，只把现有内容做质量返修。

1. **操作与帧稳定更顺**：冲刺/技能/蓄力支持 100ms 输入缓冲，冷却尾部按键不再丢；双指操作不再抢摇杆；手指滑出按钮会正确松手；5 艘船起停/回正/转向惯性各不相同；升级面板打开时世界不再每帧重绘。
2. **打击反馈分清家族**：轻炮/重炮/撞角/区域/召唤/控制/连锁各有自己的炮口、弹道、命中粒子与音色；受击闪白 2 帧；撞角/重击有可见击退；连杀只播一层；精英/Boss 有独立受击音。
3. **战斗更好读**：我方/敌方弹幕、可拾取、危险区、护盾、治疗、Boss 预警有颜色+形状双编码；鱼/精英/Boss 预警有虚线圈、`!` 与屏幕外方向提示；战斗 HUD 精简为生命/等级/冲刺/技能/连杀/潮涌/Boss 条，其余进暂停与结算。
4. **5 张海图有 1:30 时刻**：88–94 秒各有一处主时刻；珊瑚礁湖改为“炮弹穿珊瑚、鱼触爆孢子、采珊瑚开缺口洋流”；沉船墓场改为慢速拖网打捞、1:30 双份免怨气；海图选择页写清规则/解锁/首次奖励。
5. **三把最弱武器重做**：鲸油喷筒 Lv2 起每 2 喷回火自燃；缚潮索把最硬鱼钉到船头并施加钉身易伤；拖网 Lv2 起兜住 3 条即收网爆发；卡面/图鉴/升级/模拟器统一单源。
6. **模式更有区别**：无尽 3:00 后每 60 秒轮换 5 种海况并每 2 段换海兽（不再只是堆怪）；每日潮汐条件/奖励写清；海王试炼出征提示改为“选 1 项”；所有模式结算页多一行“下一局试什么”。
7. **视觉与 UI 统一**：暗黑海面主视觉；主菜单一个主按钮「起锚出海」+ 4 个次级入口；船坞/船型/模式/图鉴/升级/结算在三档分辨率下重排，修复短屏裁切与文字重叠；去掉“广告未配置”等开发文案。
8. **声音层次**：7 个武器家族、5 个 Boss 入场/转阶段/击杀、5 张海图环境层都有可辨声音；音乐按常态—压力—Boss—二阶段叠层且不重置节拍；新增主音量四档；预警音走优先总线并短暂压低音效。
9. **Boss/敌人与道具/事件再返修**：珊瑚礁母内圈震击+红圈预警、焚村海妖燃屋 1.2s 红圈预警；12 类敌人审计并重做 5 类；屏外/组合/出生点/暂停恢复公平性；蓝图船不再假可选；静海契约封住全部 18 把主动武器；10 件纯数值道具重做（修理包护盾、顺风尾流、火药回火脉冲等）；漂流宝箱/祭坛/商船补二选一；剧情 10 段压成一屏短传记。
10. **存档与异常更稳**：存档写入中断自动从上一份完好档恢复；写入版本戳；无 WebGL/图片加载失败/无 WebAudio 均不白屏；20 游戏分钟/5 局 0 崩溃/0 丢档。
11. **仍待下一轮**：Q04 三分钟节奏、Q05 升级构筑未回传；5 张契约规格未接线、部分低选取进化/被动与 C 级问题尚未全部返修；本包是质量候选，不是发售版。
"""


def sha256(p: pathlib.Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


def main():
    if not (PKG / 'ocean-roguelike.html').exists():
        raise SystemExit(f'缺少包：{PKG}')
    shots_dir = PKG / 'screenshots'
    if shots_dir.exists():
        shutil.rmtree(shots_dir)
    shots_dir.mkdir(parents=True)
    items = []
    for name, src, desc in SHOTS:
        if not src.exists():
            raise SystemExit(f'缺少截图 {src}')
        dst = shots_dir / name
        shutil.copyfile(src, dst)
        items.append({'file': f'screenshots/{name}', 'source': str(src.relative_to(ROOT)), 'desc': desc, 'bytes': dst.stat().st_size})
    (PKG / '启动说明.txt').write_text(LAUNCH, encoding='utf-8')
    (PKG / 'README.md').write_text(README, encoding='utf-8')
    (PKG / '玩家可见更新.md').write_text(NOTES, encoding='utf-8')
    (shots_dir / 'MANIFEST.json').write_text(json.dumps({'version': VERSION, 'shots': items}, ensure_ascii=False, indent=2), encoding='utf-8')
    zip_path = PKG_ROOT / 'ocean-playtest-p22q.zip'
    if zip_path.exists():
        zip_path.unlink()
    subprocess.run(['zip', '-r', '-X', '-q', str(zip_path), PKG.name], cwd=str(PKG_ROOT), check=True)
    manifest = {
        'version': VERSION,
        'packageVersion': LABEL,
        'builtFrom': 'deliver/P22Q-14',
        'html': {'file': 'ocean-roguelike.html', 'bytes': (PKG / 'ocean-roguelike.html').stat().st_size, 'sha256': sha256(PKG / 'ocean-roguelike.html')},
        'zip': {'file': str(zip_path), 'bytes': zip_path.stat().st_size, 'sha256': sha256(zip_path)},
        'minigameZip': {'file': str(PKG_ROOT / 'ocean-roguelike-p22q-minigame.zip'), 'bytes': (PKG_ROOT / 'ocean-roguelike-p22q-minigame.zip').stat().st_size, 'sha256': sha256(PKG_ROOT / 'ocean-roguelike-p22q-minigame.zip')},
        'files': sorted(str(p.relative_to(PKG)) for p in PKG.rglob('*') if p.is_file()),
        'screenshots': items,
        'launchGuide': '启动说明.txt',
    }
    (PKG_ROOT / 'playable-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(manifest, ensure_ascii=False, indent=2)[:2500])


if __name__ == '__main__':
    main()
