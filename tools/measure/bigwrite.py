# 干什么：量「大段写对照页」的回合（搭新页 / 开新一轮）——每回合写了多少、花多久、模型输出多少 token（去重）
# 怎么跑：python3 bigwrite.py <会话目录>
# 需要什么：python3；只出汇总数
import json, sys, glob, os, statistics as st, re
from datetime import datetime
D = sys.argv[1]
ts = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
turns = []
for f in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    cur = None; seen = set()
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if '"timestamp"' not in line or ('"type":"user"' not in line and '"type":"assistant"' not in line): continue
            try: o = json.loads(line)
            except Exception: continue
            if o.get('type') not in ('user', 'assistant') or o.get('isSidechain') or 'timestamp' not in o: continue
            t = ts(o['timestamp']); m = o.get('message') or {}; c = m.get('content'); blocks = c if isinstance(c, list) else []
            if o['type'] == 'user':
                if not any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in blocks):
                    if cur: turns.append(cur)
                    cur = dict(t0=t, t1=t, lab=0, out=0, new=False)
                elif cur: cur['t1'] = t
                continue
            if cur is None: continue
            cur['t1'] = t
            mid = m.get('id')
            if mid not in seen: seen.add(mid); cur['out'] += (m.get('usage') or {}).get('output_tokens', 0)
            for b in blocks:
                if not (isinstance(b, dict) and b.get('type') == 'tool_use'): continue
                inp = b.get('input') or {}; cmd = inp.get('command') or ''; p = inp.get('file_path') or ''
                if 'lab.sh' in cmd and ' new ' in cmd: cur['new'] = True
                if b.get('name') in ('Edit', 'Write') and 'docs/lab' in p: cur['lab'] += len(inp.get('new_string') or inp.get('content') or '')
                elif b.get('name') == 'Bash' and ('docs/lab' in cmd or '.html' in cmd) and len(cmd) > 400 and 'ego-browser' not in cmd and '__lab/' not in cmd: cur['lab'] += len(cmd)
    if cur: turns.append(cur)
q = lambda v, p: sorted(v)[min(len(v) - 1, int(len(v) * p))]
def rep(name, xs):
    if not xs: print(name, '无'); return
    d = [x['t1'] - x['t0'] for x in xs]; lab = [x['lab'] for x in xs]; out = [x['out'] for x in xs]
    print(f"{name}: {len(xs)} 回合 · 用时 中位 {st.median(d)/60:.1f} 分 · p90 {q(d,.9)/60:.1f} 分 · 合计 {sum(d)/3600:.1f} 小时 ｜ 写进对照页 中位 {st.median(lab)/1000:.0f}K 字符 · p90 {q(lab,.9)/1000:.0f}K ｜ 模型输出 中位 {st.median(out)/1000:.1f}K token · p90 {q(out,.9)/1000:.0f}K ｜ 写稿占输出约 {100*sum(lab)/3/max(1,sum(out)):.0f}%")
big = [x for x in turns if x['lab'] >= 15000]
rep('大段写稿的回合（一回合写进对照页 ≥15K 字符）', big)
rep('  其中搭新页', [x for x in big if x['new']])
rep('  其中在已有页上加（新一轮 / 新界面）', [x for x in big if not x['new']])
rep('小改的回合（写进对照页 1–15K 字符）', [x for x in turns if 1000 <= x['lab'] < 15000])
tot = sum(x['t1'] - x['t0'] for x in turns if x['lab'] >= 1000)
print(f"所有改到对照页的回合合计 {tot/3600:.1f} 小时，其中大段写稿占 {100*sum(x['t1']-x['t0'] for x in big)/max(1,tot):.0f}%")
