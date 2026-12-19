#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 docs/review/p21/compare/index.html（离线单页，图片内嵌）并渲染 PNG。"""
from __future__ import annotations

import argparse
import base64
import io
import pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]  # repo root
SHOTS = ROOT / "docs/review/p21/16pack/shots"
OUT_DIR = ROOT / "docs/review/p21/compare"

GROUPS = [
    {
        "id": "menu",
        "title": "主菜单",
        "old_cap": "P19-rc1 旧主菜单",
        "before_cap": "P21 前 · p20-rc2 主菜单",
        "after_cap": "P21 后 · 最终主菜单（0a5ed24）",
        "changes": [
            "主视觉由 P20 深色海面 + 纸面入口区改为 `assets/keyart.jpg` 全屏英雄船（`js/menubg.js`：焦点裁切 + 动态浪线/雨丝/灯塔扫光）。",
            "控制台由纸面多入口改为深墨面板 + 黄铜描边：唯一主按钮「出发」，次级入口仅保留「海图」「船坞」。",
            "原常驻的模式/海王试炼/每日潮汐/图鉴/联机/设置等入口收进「手记」抽屉，主菜单不再常驻工具行与「下一步」条。",
            "移除英文 kicker、`ENTER THE SEA` 副标与开发状态串，标题与副标改为中文。",
            "主菜单船只改用上一版完整船体模型 `assets/sprites/ship_*_hull.png` 并叠帆装/索具。",
        ],
    },
    {
        "id": "prep",
        "title": "战前备战",
        "old_cap": "P20 船型查看（旧版无战前备战页）",
        "before_cap": "P21 前 · p20-rc2 船型查看（无备战页）",
        "after_cap": "P21 后 · 战前备战（5 船 + 初始武器）",
        "changes": [
            "主菜单「出发」不再直接进局，改为先打开「战前备战」面板（`js/menu.js` `openPrep`）。",
            "备战左侧提供 5 艘船的选用/未解锁状态、特性、当前阶数与船坞入口。",
            "备战右侧新增初始武器「选 1–2 把」列表，显示已解锁/未解锁与已选计数。",
            "底部新增「确认出航」与「返回」，并把在用船/初始武器写入存档；旧版只有船型查看，没有出战前确认。",
        ],
    },
    {
        "id": "levelup",
        "title": "升级三选一",
        "old_cap": "P19-rc1 旧升级三选（旧纸面/旧样式）",
        "before_cap": "P21 前 · p20-rc2 纸卡三选（双选 2 张）",
        "after_cap": "P21 后 · 最终升级三选（深墨卡·单选 1 张）",
        "changes": [
            "每次升级由 P20 的「双选 2 张」改为「单选 1 张」：`CONFIG.progression.picksPerLevel 2→1`，面板 `picksRequired=1`。",
            "卡面由 P20 纸面 `CardFrame` 改为深墨 `CardFrame dark`（墨青底 + 黄铜/朱砂边 + 骨白字），页眉去掉「双选 N/2」计数。",
            "首两次成长面板加「卡牌教学 · 三选一」标题与提示（第一次为开局补给）。",
            "1:05（65 秒）未进化时进入保底自选进化面板（P21-CAL 将保底从 1:20 调整到 1:05）。",
            "三张卡保留动词差异校验与不可用/已选态，旧版的重抽按钮与布局保留。",
        ],
    },
    {
        "id": "hullmod",
        "title": "船体改造",
        "old_cap": "P20 纸面升级三选（旧版无船体改造卡）",
        "before_cap": "P21 前 · p20-rc2 普通升级三选（无改造卡）",
        "after_cap": "P21 后 · 第 3 次升级插入船体改造牌（弹射甲板）",
        "changes": [
            "新增 8 件船体改造（撞角船首/绞盘钩/弹射甲板/暴风帆/反震护舷/撞角炮门/尾流舵/定锚脉冲），配置在 `CONFIG.hullmods`、定义在 `HULL_MODS`。",
            "只在第 3、7 次自然升级的三选一面板各插入 1 张改造牌（`CONFIG.hullmods.slots=[3,7]`），不新增暂停/按钮/货币。",
            "卡框新增「改造」卡种与页脚「船体改造 · 槽位」，并显示「船体改造 · 常驻」提示与 8 个专属线描图标。",
            "选中后改造常驻，并在船上显示对应构件/轮廓/帆/炮口/光效；旧版没有改造卡池。",
        ],
    },
    {
        "id": "surge",
        "title": "潮涌激活",
        "old_cap": "P19-rc1 旧战斗 HUD（无潮涌）",
        "before_cap": "P21 前 · p20-rc2 同场景战斗 HUD（无潮涌计量）",
        "after_cap": "P21 后 · 潮涌激活（计量条/贴边潮线/抬浪）",
        "changes": [
            "HUD 新增潮涌计量条（10 格）、「潮涌！」小签、激活/冷却倒计时与次数 `×n/3`，并加贴边潮线/渐隐带。",
            "触发改为 2.8 秒窗口内连杀累积（精英 +2）：任务书 v1.1 首阈 10 杀；基线 CAL 当前 `CONFIG.surge.threshold=9`，后续阈值步进 12。",
            "每次潮涌持续 4.0 秒、每局上限 3 次、结束冷却 3 秒；激活期间射速 ×0.72、穿透 +1、移速 +12%，并触发一次范围清场（伤害 60/半径 150）。",
            "海面抬浪、炮口泡沫、潮涌状态音与边缘反馈随激活出现；旧版无潮涌状态机与计量。",
        ],
    },
    {
        "id": "boss_phase2",
        "title": "Boss 二阶段",
        "old_cap": "P19 Boss 战（单阶段）",
        "before_cap": "P21 前 · p20-rc2 Boss 狂潮相位（无二阶段招式池/场地机关）",
        "after_cap": "P21 后 · 珊瑚礁母二阶段·珊瑚狂潮（56% 血量）",
        "changes": [
            "5 个 Boss 的二阶段阈值统一落在血量 50–60%：reef 56% / ice 54% / village 57% / graveyard 53% / trench 52%（`js/bossPhase2.js`）。",
            "每个 Boss 新增二阶段名称、专属招式序列与旧招升级（珊瑚狂潮/冰川奔涌/十字火局/五线绞杀/狂潮吸噬）。",
            "二阶段改变场地与掩体机制：珊瑚柱挡礁刺、浮冰撞僵直、点燃渔屋出补给、残骸被拖走改掩体、沟缘塌落。",
            "Boss 血条在阈值处加刻线，HUD 显示「二阶段/狂潮相位 · 新招【…】」，转阶段有横幅/台词与慢动作，并给出弱点/拆招提示。",
        ],
    },
    {
        "id": "trials",
        "title": "海王试炼",
        "old_cap": "P19 Boss Rush 开场",
        "before_cap": "P21 前 · p20-rc2 海王试炼模式入口（旧 Boss Rush）",
        "after_cap": "P21 后 · 海王试炼局内（HUD 海王试炼 1/5）",
        "changes": [
            "Boss Rush 改为「海王试炼」：五王固定顺序连战，每斩一王回复 30% 船体并进入三选一强化/改造（`BOSS_RUSH.heal=0.30`）。",
            "新增出征整备与每王节点三选一（最终 `openPicks=1` / `nodePicks=1`，只选 1 项）；无道具、无撤离倒计时、无地图事件。",
            "新增 S/A/B/C 评级与本地记录 `nuchaogufan_bossrush_v1`（按王记录阶段/招式/用时/血线/承伤与最佳成绩）。",
            "结算增加「为什么死/差在哪/下次试什么」三行复盘，提供「再战一轮」/「回船坞」，HUD 显示「海王试炼 N/5」。",
        ],
    },
]


def img_data_uri(path: pathlib.Path, width: int = 960, quality: int = 84) -> str:
    im = Image.open(path).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=quality, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def build_html() -> str:
    styles = """
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #071116; color: #e9e2d0;
      font-family: "Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif; }
    .wrap { max-width: 1720px; margin: 0 auto; padding: 36px 44px 56px; }
    header { border-bottom: 2px solid #c9a86a; padding-bottom: 18px; margin-bottom: 26px; }
    h1 { margin: 0 0 8px; font-size: 34px; letter-spacing: 1px; color: #f2ead6; }
    .sub { color: #b9c4c2; font-size: 14px; line-height: 1.75; }
    .sub code { color: #e0c080; }
    .legend { display: flex; gap: 18px; margin-top: 10px; font-size: 13px; color: #9fb0ae; flex-wrap: wrap; }
    .group { margin: 30px 0 40px; padding: 20px 22px 18px; background: #0b181e;
      border: 1px solid #24414a; border-radius: 6px; }
    .group h2 { margin: 0 0 14px; font-size: 24px; color: #f2ead6; display: flex; align-items: baseline; gap: 12px; }
    .group h2 .num { font-size: 14px; color: #c9a86a; letter-spacing: 2px; }
    .cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
    figure { margin: 0; background: #050c10; border: 1px solid #1c333b; border-radius: 4px; overflow: hidden; }
    figure img { display: block; width: 100%; height: auto; }
    figcaption { padding: 8px 10px; font-size: 12px; color: #aebdbc; border-top: 1px solid #1c333b; min-height: 38px; }
    figcaption b { color: #e0c080; font-weight: 600; }
    .changes { margin-top: 14px; }
    .changes h3 { margin: 0 0 6px; font-size: 14px; color: #c9a86a; font-weight: 600; }
    .changes ol { margin: 0; padding-left: 22px; }
    .changes li { font-size: 13.5px; line-height: 1.75; color: #d8ded8; margin: 2px 0; }
    .changes code { color: #8fd6e8; font-size: 12.5px; }
    footer { margin-top: 28px; color: #7f9291; font-size: 12px; line-height: 1.8; border-top: 1px solid #1c333b; padding-top: 14px; }
    .note { color: #cfb47a; }
    """
    parts = []
    parts.append("<!DOCTYPE html><html lang='zh-CN'><head><meta charset='utf-8'>")
    parts.append("<meta name='viewport' content='width=device-width, initial-scale=1'>")
    parts.append("<title>怒潮孤帆 · P21 前后对比册</title>")
    parts.append(f"<style>{styles}</style></head><body><div class='wrap'>")
    parts.append("<header><h1>《怒潮孤帆》P21 前后对比册</h1>")
    parts.append("<div class='sub'>三栏：<b>P19/P20 旧版</b>（仓库历史图，不重画） / <b>P21 前</b>（tag <code>p20-rc2</code> @ <code>5747608</code>，同机位重新采集） / <b>P21 后</b>（<code>deliver/P21-INT1</code> @ <code>0a5ed24</code>，同机位实跑）。"
                 "所有截图均为 1280×720 视口、同场景优先；下方文字按「这轮改了哪几处」一行一条。</div>")
    parts.append("<div class='legend'><span>旧版来源：<code>docs/handoff/P20-01/…/old</code>、<code>P20-04</code>、<code>P20-07</code>、<code>P19-01</code>、<code>docs/性能/P19-INT2</code></span>"
                 "<span>P21 前/后采集：<code>docs/review/p21/16pack/tools/capture_compare.py</code></span></div></header>")
    for i, g in enumerate(GROUPS, 1):
        gid = g["id"]
        old_uri = img_data_uri(SHOTS / "old" / f"{gid}.png")
        bef_uri = img_data_uri(SHOTS / "p21_before" / f"{gid}.png")
        aft_uri = img_data_uri(SHOTS / "p21_after" / f"{gid}.png")
        parts.append(f"<section class='group' id='{gid}'>")
        parts.append(f"<h2><span class='num'>{i:02d}</span>{g['title']}</h2>")
        parts.append("<div class='cols'>")
        parts.append(f"<figure><img src='{old_uri}' alt='{g['title']} old'><figcaption><b>P19/P20 旧版</b> · {g['old_cap']}</figcaption></figure>")
        parts.append(f"<figure><img src='{bef_uri}' alt='{g['title']} before'><figcaption><b>P21 前</b> · {g['before_cap']}</figcaption></figure>")
        parts.append(f"<figure><img src='{aft_uri}' alt='{g['title']} after'><figcaption><b>P21 后</b> · {g['after_cap']}</figcaption></figure>")
        parts.append("</div>")
        parts.append("<div class='changes'><h3>这轮改了哪几处</h3><ol>")
        for c in g["changes"]:
            parts.append(f"<li>{c}</li>")
        parts.append("</ol></div></section>")
    parts.append("<footer>说明：旧版列为仓库已有历史截图（若该功能在 P19/P20 尚不存在，旧版列展示同场景旧屏或最接近的旧入口并在图注写明）；"
                 "P21 前/后为同一采集脚本、1280×720、seed scan0（Boss 二阶段/潮涌/海王试炼为受控状态，未改数值）。"
                 "<span class='note'>潮涌首阈：任务书 v1.1 为 10 杀，最终基线 CAL 配置为 9（见 `docs/handoff/REPORT_P21-16-PACK.md` 口径差异）。</span></footer>")
    parts.append("</div></body></html>")
    return "\n".join(parts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--width", type=int, default=1720)
    args = ap.parse_args()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    html = build_html()
    html_path = OUT_DIR / "index.html"
    html_path.write_text(html, encoding="utf-8")
    print(f"[ok] html {html_path} {html_path.stat().st_size / 1024 / 1024:.2f} MB")
    png_path = OUT_DIR / "P21-compare.png"
    with sync_playwright() as pw:
        launch_args = ["--no-sandbox", "--disable-dev-shm-usage"]
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True, args=launch_args)
        except Exception:
            browser = pw.chromium.launch(headless=True, args=launch_args)
        page = browser.new_page(viewport={"width": args.width, "height": 1100}, device_scale_factor=1)
        page.goto(html_path.resolve().as_uri(), wait_until="load")
        try:
            page.evaluate("async () => { await document.fonts.ready; }")
        except Exception:
            pass
        page.wait_for_timeout(500)
        page.screenshot(path=str(png_path), full_page=True)
        dims = page.evaluate("() => ({w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})")
        browser.close()
    print(f"[ok] png {png_path} {png_path.stat().st_size / 1024:.0f}KB page={dims}")


if __name__ == "__main__":
    main()
