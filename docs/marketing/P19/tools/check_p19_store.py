#!/usr/bin/env python3
"""P19 发行物料自检：禁用词、短描述字数、卖点代码/截图证据。

只读检查，不构建、不改运行时文件。
输出 JSON 到 docs/marketing/P19/evidence/check-result.json 并打印到 stdout。
"""
from __future__ import annotations

import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve()
P19_DIR = HERE.parent.parent
REPO = HERE.parents[4]
EVIDENCE_JSON = P19_DIR / "evidence" / "check-result.json"
MANIFEST = P19_DIR / "卖点证据.json"

SCAN_FILES = [
    P19_DIR / "玩家可见更新.md",
    P19_DIR / "商店描述.md",
    P19_DIR / "分镜-竖屏15s-30s-60s.md",
    P19_DIR / "封面与发布.md",
]

# 禁用词：按「夸大/绝对化」「回报承诺」「未实现/虚假状态」分类。
# 只扫描对外净稿，不扫描合规检查表本身。
BANNED = {
    "夸大/绝对化": [
        "最", "第一", "No.1", "NO.1", "顶级", "顶尖", "极致", "无敌", "绝对",
        "百分百", "100%", "全网", "史上", "唯一", "秒杀", "碾压", "空前",
        "绝无仅有", "必赢", "必胜", "一定", "肯定", "永远", "永久", "必",
    ],
    "回报承诺": [
        "稳赚", "躺赚", "包过", "保证", "返利", "返现", "提现", "兑现",
        "赚钱", "收益", "回报", "充值", "内购", "付费", "零风险", "暴富",
    ],
    "未实现/虚假状态": [
        "PvP", "PVP", "pvp", "联机", "在线对战", "多人联机", "开黑", "公会",
        "好友", "聊天", "交易行", "抽卡", "广告", "已上线", "已过审",
        "已备案", "已提审", "上线", "过审", "备案",
    ],
}


def git(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", "-C", str(REPO), *args],
        text=True,
        capture_output=True,
    )


def check_banned() -> dict:
    hits = []
    for path in SCAN_FILES:
        if not path.exists():
            hits.append({
                "file": str(path.relative_to(REPO)),
                "line": 0,
                "category": "缺失文件",
                "term": "",
                "context": "文件不存在",
            })
            continue
        text = path.read_text(encoding="utf-8")
        for lineno, line in enumerate(text.splitlines(), 1):
            for category, terms in BANNED.items():
                for term in terms:
                    if term in line:
                        hits.append({
                            "file": str(path.relative_to(REPO)),
                            "line": lineno,
                            "category": category,
                            "term": term,
                            "context": line.strip()[:160],
                        })
    return {"total": len(hits), "hits": hits}


def check_short_descriptions(manifest: dict) -> dict:
    path = P19_DIR / "商店描述.md"
    text = path.read_text(encoding="utf-8")
    found = {}
    for m in re.finditer(r"^- 短描述\s*(\d+)：(.*)$", text, re.M):
        idx = m.group(1)
        body = m.group(2).strip()
        found[idx] = {
            "index": idx,
            "text": body,
            "chars": len(body),
            "limit": 40,
            "within_limit": len(body) <= 40,
            "mapped_selling_points": manifest.get("store_short_map", {}).get(idx, []),
        }
    rows = [found[k] for k in sorted(found, key=lambda x: int(x))]
    missing = [str(i) for i in (1, 2, 3) if str(i) not in found]
    ok = (
        len(rows) == 3
        and not missing
        and all(r["within_limit"] for r in rows)
        and all(r["mapped_selling_points"] for r in rows)
    )
    return {"ok": ok, "missing_indices": missing, "items": rows}


def check_evidence(manifest: dict) -> dict:
    sp_list = manifest.get("selling_points", [])
    by_id = {sp.get("id"): sp for sp in sp_list}
    results = []
    for sp in sp_list:
        code_rows = []
        for ev in sp.get("code_evidence", []):
            commit = ev.get("commit", "")
            ref = ev.get("ref", "")
            path = ev.get("path", "")
            target = f"{commit}:{path}" if commit else f"{ref}:{path}"
            ps = git(["cat-file", "-e", target])
            code_rows.append({
                **ev,
                "exists": ps.returncode == 0,
                "checked_target": target,
                "git_error": ps.stderr.strip() if ps.returncode != 0 else "",
            })
        shot_rows = []
        for ev in sp.get("screenshot_evidence", []):
            local = REPO / ev.get("path", "")
            exists = local.is_file()
            size = local.stat().st_size if exists else 0
            shot_rows.append({
                **ev,
                "local_exists": exists,
                "local_bytes": size,
                "ok": exists and size > 0,
            })
        code_ok = len(code_rows) > 0 and all(r["exists"] for r in code_rows)
        shots_ok = all(r["ok"] for r in shot_rows) if shot_rows else True
        has_any = len(code_rows) + len(shot_rows) > 0
        results.append({
            "id": sp.get("id"),
            "title": sp.get("title"),
            "claim": sp.get("claim"),
            "player_update": sp.get("player_update"),
            "code_evidence_count": len(code_rows),
            "code_ok": code_ok,
            "screenshot_evidence_count": len(shot_rows),
            "screenshots_ok": shots_ok,
            "has_evidence": has_any and code_ok and shots_ok,
            "code_evidence": code_rows,
            "screenshot_evidence": shot_rows,
        })

    missing_refs = []
    for group in manifest.get("store_main_selling_points", []):
        if not group.get("ids"):
            missing_refs.append(f"空组:{group.get('name')}")
        for sid in group.get("ids", []):
            sp = by_id.get(sid)
            if not sp:
                missing_refs.append(f"不存在:{sid}")
            elif not any(r["id"] == sid and r["has_evidence"] for r in results):
                missing_refs.append(f"无证据:{sid}")
    for sid in manifest.get("store_extra_points", []):
        if sid not in by_id:
            missing_refs.append(f"不存在:{sid}")
        elif not any(r["id"] == sid and r["has_evidence"] for r in results):
            missing_refs.append(f"无证据:{sid}")

    ok = (
        len(results) >= 1
        and all(r["has_evidence"] for r in results)
        and not missing_refs
    )
    return {
        "ok": ok,
        "selling_points": results,
        "missing_refs": missing_refs,
    }


def main() -> int:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    banned = check_banned()
    short_desc = check_short_descriptions(manifest)
    evidence = check_evidence(manifest)

    branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).stdout.strip()
    head = git(["rev-parse", "HEAD"]).stdout.strip()
    summary = {
        "banned_hits": banned["total"],
        "short_descriptions_ok": short_desc["ok"],
        "evidence_ok": evidence["ok"],
        "all_ok": banned["total"] == 0 and short_desc["ok"] and evidence["ok"],
    }
    out = {
        "ok": summary["all_ok"],
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "branch": branch,
        "head": head,
        "base": manifest.get("base"),
        "scanned_files": [str(p.relative_to(REPO)) for p in SCAN_FILES],
        "banned": banned,
        "short_descriptions": short_desc,
        "evidence": evidence,
        "summary": summary,
    }
    EVIDENCE_JSON.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE_JSON.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0 if summary["all_ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
