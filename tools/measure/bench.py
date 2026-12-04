# 干什么：旧 dc 流程里每类工具调用的「单价」——模型为它写了多少字、跑了多久、失败几成（截图脚本 / 协议命令 / 改稿补丁 / Edit 改页 / 读页 / 搜页），给新旧对比当底数
# 怎么跑：python3 bench.py <会话目录>   （例：~/.claude/projects/-Users-rainy-AllProject-buzhou）
# 需要什么：python3；只出汇总数，不打印会话内容
import json, sys, glob, os, statistics as st, collections
from datetime import datetime

D = sys.argv[1]
ts = lambda s: datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()

def kind(name, inp):
    if name == "Bash":
        c = inp.get("command", "")
        if "ego-browser" in c: return "截图 / 验收脚本(ego)"
        if "__lab/" in c or ("lab.sh" in c and len(c) < 400): return "协议命令(wait / say / lab.sh)"
        if ("docs/lab" in c or ".html" in c) and len(c) > 400: return "改稿(Bash 补丁脚本)"
        if "docs/lab" in c and ("grep" in c or "sed -n" in c or "rg " in c): return "在页里找(grep / sed -n)"
        return None
    p = inp.get("file_path", "")
    if "docs/lab" not in p or not p.endswith(".html"): return None
    return {"Edit": "改稿(Edit)", "Write": "整页重写(Write)", "Read": "读页(Read)"}.get(name)

def size(name, inp):
    if name == "Bash": return len(inp.get("command", ""))
    if name == "Edit": return len(inp.get("old_string", "")) + len(inp.get("new_string", ""))
    if name == "Write": return len(inp.get("content", ""))
    return 0

calls, res = {}, {}
for f in glob.glob(os.path.join(D, "*.jsonl")):
    for line in open(f, encoding="utf-8"):
        try: o = json.loads(line)
        except Exception: continue
        m = o.get("message") or {}
        c = m.get("content")
        if not isinstance(c, list) or "timestamp" not in o: continue
        for b in c:
            if not isinstance(b, dict): continue
            if b.get("type") == "tool_use":
                k = kind(b.get("name"), b.get("input") or {})
                if k: calls[b["id"]] = (k, size(b["name"], b["input"]), ts(o["timestamp"]), (b.get("input") or {}).get("limit"))
            elif b.get("type") == "tool_result" and b.get("tool_use_id") in calls:
                t = b.get("content")
                t = t if isinstance(t, str) else " ".join(x.get("text", "") for x in (t or []) if isinstance(x, dict))
                res[b["tool_use_id"]] = (ts(o["timestamp"]), bool(b.get("is_error")) or "Error:" in t[:4000] or "timed out" in t[:4000], len(t))

by = collections.defaultdict(list)
for i, (k, n, t0, lim) in calls.items():
    r = res.get(i)
    by[k].append((n, (r[0] - t0) if r else None, r[1] if r else None, r[2] if r else 0, lim))
q = lambda xs, p: sorted(xs)[min(len(xs) - 1, int(len(xs) * p))] if xs else 0
print(f"{'类':<28}{'次数':>6}{'写字中位':>9}{'写字p90':>9}{'写字合计':>10}{'耗时中位s':>10}{'耗时合计分':>11}{'失败率':>8}{'回来的字中位':>12}")
for k, xs in sorted(by.items(), key=lambda kv: -sum(x[0] for x in kv[1])):
    n = [x[0] for x in xs]; d = [x[1] for x in xs if x[1] is not None and x[1] < 1800]; e = [x[2] for x in xs if x[2] is not None]; back = [x[3] for x in xs]
    print(f"{k:<28}{len(xs):>6}{st.median(n):>9.0f}{q(n, .9):>9}{sum(n):>10}{(st.median(d) if d else 0):>10.1f}{sum(d) / 60:>11.1f}{(sum(e) / len(e) if e else 0):>8.0%}{st.median(back):>12.0f}")
