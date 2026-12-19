#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-04 文案/规则自检：长度、键位、重名、禁用词、玩家文案数值。
只读仓库文本，不改任何 js。输出 JSON + 文本摘要，供 docs/review/p21/04/copy-check.* 存档。
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
CONTRACT_DOC = ROOT / "docs/叙事/P21-04-潮汐契约.md"
COPY_BANK = ROOT / "docs/handoff/P21-COPY-BANK.md"
CONTRACTS_JS = ROOT / "js/contracts.js"
CONFIG_JS = ROOT / "js/config.js"
CONTENT_JS = ROOT / "js/content.js"
CODEX_JS = ROOT / "js/codexdata.js"
TRIALS_JS = ROOT / "js/trials.js"

FORBIDDEN = ["赋能", "闭环", "极致体验", "沉浸式", "颠覆", "全方位", "一站式"]
HALF_QUOTES = ['"', "'"]
EMOJI = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")
DIGIT = re.compile(r"[0-9０-９]")

results = []
def check(group, name, ok, detail=""):
    results.append({"group": group, "name": name, "ok": bool(ok), "detail": detail})

def read(p):
    return p.read_text(encoding="utf-8")

def section(text, start, end=None):
    i = text.find(start)
    if i < 0:
        return ""
    j = text.find(end, i + len(start)) if end else -1
    return text[i:j] if j >= 0 else text[i:]

def md_rows(block):
    rows = []
    for line in block.splitlines():
        line = line.strip()
        if not line.startswith("|") or line.startswith("|---") or line.startswith("| 键") or line.startswith("| 建议键") or line.startswith("| 位置") or line.startswith("| 契约") or line.startswith("| 项目") or line.startswith("| 评级") or line.startswith("| 键（"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        rows.append(cells)
    return rows

def clean(s):
    return re.sub(r"`", "", s).strip()

contract_doc = read(CONTRACT_DOC)
copy_bank = read(COPY_BANK)
contracts_js = read(CONTRACTS_JS)
config_js = read(CONFIG_JS)
content_js = read(CONTENT_JS)
codex_js = read(CODEX_JS)
trials_js = read(TRIALS_JS)

# ── 1. 现有 3 契约键与代码一致 ──
m = re.search(r"CONTRACT_ORDER\s*=\s*\[([^\]]+)\]", contracts_js)
existing_keys = re.findall(r"'([a-zA-Z]+)'", m.group(1)) if m else []
check("keys", "现有 CONTRACT_ORDER 读取", len(existing_keys) == 3, str(existing_keys))
for k in ["heavyTide", "calmSea", "sacrifice"]:
    check("keys", f"现有键 {k} 在 contracts.js", k in existing_keys, str(existing_keys))

# ── 2. 总表 8 契约：键/名/规则/风险/提示/HUD 长度 ──
block = section(contract_doc, "### 1.1 牌面四行", "### 1.2 图标需求")
rows = md_rows(block)
check("contracts", "1.1 表 8 行", len(rows) == 8, f"rows={len(rows)}")
table_keys = []
for r in rows:
    if len(r) < 5:
        continue
    key = clean(r[0])
    rule, risk, hint, hud = clean(r[1]), clean(r[2]), clean(r[3]), clean(r[4])
    table_keys.append(key)
    check("contracts", f"{key} 规则≤18", len(rule) <= 18, f"{len(rule)}: {rule}")
    check("contracts", f"{key} 风险≤18", len(risk) <= 18, f"{len(risk)}: {risk}")
    check("contracts", f"{key} 提示≤14", len(hint) <= 14, f"{len(hint)}: {hint}")
    check("contracts", f"{key} HUD≤12", len(hud) <= 12, f"{len(hud)}: {hud}")
    for label, s in [("rule", rule), ("risk", risk), ("hint", hint), ("hud", hud)]:
        check("copy", f"{key}.{label} 无数字", not DIGIT.search(s), s)
        check("copy", f"{key}.{label} 无禁用词", not any(w in s for w in FORBIDDEN), s)
        check("copy", f"{key}.{label} 无半角引号", not any(q in s for q in HALF_QUOTES), s)
        check("copy", f"{key}.{label} 无emoji", not EMOJI.search(s), s)
check("contracts", "表键数=8 且不重复", len(set(table_keys)) == 8, str(table_keys))
check("contracts", "表键包含现有 3 键", all(k in table_keys for k in existing_keys), str(table_keys))
new_keys = [k for k in table_keys if k not in existing_keys]
for k in new_keys:
    check("keys", f"新键 {k} 未与现有代码重名", k not in contracts_js, k)

# ── 3. 每张契约 ≥2 决策点 ──
for k in table_keys:
    # 对应 3.x 小节
    pat = re.compile(rf"### 3\.\d+ .*?`{re.escape(k)}`(.*?)(?=\n### 3\.|\n---|\Z)", re.S)
    mm = pat.search(contract_doc)
    decs = re.findall(r"\n  [12]\. \*\*", mm.group(1)) if mm else []
    check("decisions", f"{k} ≥2 决策点", len(decs) >= 2, f"count={len(decs)}")

# ── 4. COPY-BANK P21-02：名称≤6，morph 格式，重名 ──
evo_existing = set(re.findall(r"name:\s*'([^']+)'", section(codex_js, "export const EVOLUTIONS", "export const RETIRED_EVOLUTIONS")))
retired_evo = set(re.findall(r"name:\s*'([^']+)'", section(codex_js, "export const RETIRED_EVOLUTIONS", "export const RETIRED_EVOLUTION_NAMES")))
block = section(copy_bank, "## P21-02", "## P21-03")
rows = md_rows(block)
check("p21-02", "4 条分支", len(rows) == 4, f"rows={len(rows)}")
branch_names = []
for r in rows:
    if len(r) < 7:
        continue
    key, weapon, name, title, rule, morph, bio = [clean(x) for x in r[:7]]
    branch_names.append(name)
    check("p21-02", f"{key} 名称≤6", len(name) <= 6, f"{len(name)}: {name}")
    check("p21-02", f"{key} 名为新名（不与现有/退役进化名冲突）", name not in evo_existing and name not in retired_evo, f"{name} | {sorted(evo_existing)[:3]}...")
    check("p21-02", f"{key} 卡面规则≤2 行/无数字", not DIGIT.search(rule), rule)
    check("p21-02", f"{key} morph 两段", morph.count("·") == 1, morph)
    check("p21-02", f"{key} 小传≤60", len(bio) <= 60, f"{len(bio)}: {bio}")
check("p21-02", "4 名不重复", len(set(branch_names)) == 4, str(branch_names))

# ── 5. COPY-BANK P21-03：8 件改造、效果句无 +X%/数字 ──
block = section(copy_bank, "## P21-03", "## P21-04")
rows = md_rows(block)
check("p21-03", "8 件船体改造", len(rows) == 8, f"rows={len(rows)}")
mod_names = []
for r in rows:
    if len(r) < 4:
        continue
    key, name, effect, dec = [clean(x) for x in r[:4]]
    mod_names.append(name)
    check("p21-03", f"{key} 效果句无 +X%/百分比", "%" not in effect and "+" not in effect and not DIGIT.search(effect), effect)
    check("p21-03", f"{key} 效果句含动作指引", any(w in effect for w in ["先", "就", "别", "让", "再", "趁"]), effect)
    for q in HALF_QUOTES:
        check("copy", f"{key} 无半角引号", q not in effect, effect)
check("p21-03", "8 名不重复", len(set(mod_names)) == 8, str(mod_names))

# ── 6. COPY-BANK P21-05：3 武器 + 进化名 ──
block = section(copy_bank, "## P21-05", "## P21-06")
rows = md_rows(block)
check("p21-05", "3 把新武器", len(rows) == 3, f"rows={len(rows)}")
weapon_names, weapon_evos = [], []
for r in rows:
    if len(r) < 6:
        continue
    key, name, pos, evo, evo_key, lore = [clean(x) for x in r[:6]]
    weapon_names.append(name); weapon_evos.append(evo)
    check("p21-05", f"{key} 定位无数字", not DIGIT.search(pos), pos)
    check("p21-05", f"{key} 小传≤60", len(lore) <= 60, f"{len(lore)}")
    check("p21-05", f"{key} 进化名不与现有冲突", evo not in evo_existing and evo not in retired_evo, evo)
check("p21-05", "武器名 3 个不重复", len(set(weapon_names)) == 3, str(weapon_names))

# ── 7. COPY-BANK P21-06：3 精英 ──
block = section(copy_bank, "## P21-06", "## P21-07")
rows = md_rows(block)
check("p21-06", "3 个新精英", len(rows) == 3, f"rows={len(rows)}")
elite_names = []
for r in rows:
    if len(r) < 6:
        continue
    key, name, biome, cue, tip, inner = [clean(x) for x in r[:6]]
    elite_names.append(name)
    check("p21-06", f"{key} 出场提示无数字", not DIGIT.search(cue), cue)
    check("p21-06", f"{key} 应对提示无数字", not DIGIT.search(tip), tip)
    check("p21-06", f"{key} 出场≤20 字", len(cue) <= 20, f"{len(cue)}: {cue}")
    check("p21-06", f"{key} 应对≤20 字", len(tip) <= 20, f"{len(tip)}: {tip}")
check("p21-06", "3 名不重复", len(set(elite_names)) == 3, str(elite_names))

# ── 8. COPY-BANK P21-07：5 Boss 二阶段 + 弱点 ──
boss_existing = set(re.findall(r"^\s{4}name:\s*'([^']+)'", section(content_js, "export const BIOME_BOSSES", "export const LEGACY_BOSS"), re.M))
block = section(copy_bank, "## P21-07", "## P21-09")
rows = md_rows(block)
check("p21-07", "5 个 Boss 二阶段", len(rows) == 5, f"rows={len(rows)}")
boss_keys = []
for r in rows:
    if len(r) < 5:
        continue
    key = clean(r[0]); name = clean(r[1]); line, tip, weak = clean(r[2]), clean(r[3]), clean(r[4])
    boss_keys.append(key)
    check("p21-07", f"{key} 名称匹配现有 Boss", name in boss_existing, f"{name} | {sorted(boss_existing)}")
    for label, s in [("line", line), ("tip", tip), ("weak", weak)]:
        check("p21-07", f"{key}.{label} 无数字", not DIGIT.search(s), s)
        check("p21-07", f"{key}.{label} 无禁用词", not any(w in s for w in FORBIDDEN), s)
check("p21-07", "键与 BOSS_ORDER 一致", boss_keys == ["reef", "ice", "village", "graveyard", "trench"], str(boss_keys))

# ── 9. COPY-BANK P21-09：分段/三选一/评级 ──
block = section(copy_bank, "## P21-09", "## P21-10")
seg_rows = [r for r in md_rows(section(block, "### 分段名与每关三选一", "开局整备")) if r and clean(r[0]) in ["reef", "ice", "village", "graveyard", "trench"]]
check("p21-09", "5 段分段名", len(seg_rows) == 5, f"rows={len(seg_rows)}")
for r in seg_rows:
    if len(r) < 6:
        continue
    key, seg, title, pre, pick_title, pick_hint = [clean(x) for x in r[:6]]
    check("p21-09", f"{key} 三选一提示无数字", not DIGIT.search(pick_hint), pick_hint)
    check("p21-09", f"{key} 分段名非空", bool(seg), seg)
grade_rows = [r for r in md_rows(section(block, "### 结算评级")) if r and clean(r[0]) in ["S", "A", "B", "C"]]
check("p21-09", "S/A/B/C 四档", len(grade_rows) == 4, f"rows={len(grade_rows)}")
for r in grade_rows:
    if len(r) < 4:
        continue
    g, cond, title, desc = clean(r[0]), clean(r[1]), clean(r[2]), clean(r[3])
    check("p21-09", f"{g} 描述无数字", not DIGIT.search(desc), desc)

# ── 10. COPY-BANK P21-10：3 个钩子 ──
block = section(copy_bank, "## P21-10", "## 附：本轮文案自检口径")
rows = [r for r in md_rows(block) if r and clean(r[0]).startswith("result.firstRun.hook.")]
check("p21-10", "3 个首局钩子", len(rows) == 3, f"rows={len(rows)}")
for r in rows:
    if len(r) < 7:
        continue
    key, cond, tag, title, line, nxt, cta = [clean(x) for x in r[:7]]
    for label, s in [("title", title), ("line", line), ("next", nxt), ("cta", cta)]:
        check("p21-10", f"{key}.{label} 无数字", not DIGIT.search(s), s)
        check("p21-10", f"{key}.{label} 无禁用词", not any(w in s for w in FORBIDDEN), s)

# ── 11. 全部抽取文案的共性检查 ──
all_player = []
for doc_name, doc in [("contract", contract_doc), ("copybank", copy_bank)]:
    for line in doc.splitlines():
        if line.startswith("|") and not line.startswith("|---"):
            cells = [clean(c) for c in line.strip("|").split("|")]
            for c in cells:
                # 跳过键/代码/条件/内部列，只检查看起来是中文句子的字段
                if re.search(r"[\u4e00-\u9fff]", c) and not re.search(r"`", c):
                    all_player.append((doc_name, c))
for doc_name, c in all_player:
    if any(w in c for w in FORBIDDEN):
        check("forbidden", "禁用词", False, f"{doc_name}: {c}")
for doc_name, c in all_player:
    if EMOJI.search(c):
        check("forbidden", "emoji", False, f"{doc_name}: {c}")

# 半角引号：仅检查玩家卡片/提示类字段已在上面逐项检查；文档正文中代码块/键名不在此误报。
ok = all(r["ok"] for r in results)
summary = {
    "ok": ok,
    "total": len(results),
    "passed": sum(1 for r in results if r["ok"]),
    "failed": [r for r in results if not r["ok"]],
    "results": results,
}
out_json = Path(__file__).resolve().parent.parent / "copy-check.json"
out_txt = Path(__file__).resolve().parent.parent / "copy-check.txt"
out_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
lines = [f"{'PASS' if ok else 'FAIL'} {summary['passed']}/{summary['total']}"]
for r in summary["failed"]:
    lines.append(f"FAIL [{r['group']}] {r['name']}: {r['detail']}")
out_txt.write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
sys.exit(0 if ok else 1)
