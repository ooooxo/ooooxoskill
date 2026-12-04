# 干什么：量 dc 会话里每个「回标注」回合的时间花在哪（只出汇总数，不打印会话内容）
# 怎么跑：python3 timing.py <会话目录>
# 需要什么：python3；会话 jsonl 里带 timestamp 的 user / assistant 记录
import json, sys, glob, os, statistics as st, collections
from datetime import datetime
D = sys.argv[1]
ts = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
def cat(name, inp):
    p = (inp.get('file_path') or '')
    cmd = inp.get('command') or ''
    if name == 'Bash':
        if 'ego-browser' in cmd: return 'ego'
        if '__lab/say' in cmd: return 'say'
        if '__lab/wait' in cmd: return 'wait'
        if 'docs/lab' in cmd: return 'bash-lab'
        if 'skills/replica' in cmd or 'fidelity' in cmd or 'spec.sh' in cmd: return 'replica'
        return 'bash-other'
    if name == 'Read':
        if p.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')): return 'read-img'
        if 'docs/lab' in p: return 'read-lab'
        if 'skills/dc' in p: return 'read-skill'
        return 'read-other'
    if name in ('Edit', 'Write'):
        return 'edit-lab' if 'docs/lab' in p else 'edit-other'
    if name == 'Skill': return 'skill'
    return 'other'
turns = []
for f in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    ents = []
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if '"timestamp"' not in line or ('"type":"user"' not in line and '"type":"assistant"' not in line): continue
            try: o = json.loads(line)
            except Exception: continue
            if o.get('type') not in ('user', 'assistant') or o.get('isSidechain') or 'timestamp' not in o: continue
            ents.append(o)
    ents.sort(key=lambda o: o['timestamp'])
    cur = None; uses = {}; prev_t = None
    def close():
        if cur and cur['n_tools']: turns.append(cur)
    for o in ents:
        t = ts(o['timestamp']); c = (o.get('message') or {}).get('content')
        blocks = c if isinstance(c, list) else []
        is_res = any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in blocks)
        if o['type'] == 'user' and not is_res:
            close()
            cur = dict(f=os.path.basename(f)[:8], t0=t, t1=t, model=0.0, tool=collections.Counter(), n=collections.Counter(), err=collections.Counter(), n_tools=0, out_chars=0, out_tok={}, ctx=0, has_say=False, has_new=False)
            prev_t = t; continue
        if cur is None: continue
        if o['type'] == 'assistant':
            if prev_t is not None: cur['model'] += max(0, t - prev_t)
            u = (o.get('message') or {}).get('usage') or {}
            mid = (o.get('message') or {}).get('id'); cur['out_tok'][mid] = max(cur['out_tok'].get(mid, 0), u.get('output_tokens', 0))  # usage 在同一条消息的每个内容块上重复
            cur['ctx'] = max(cur['ctx'], u.get('input_tokens', 0) + u.get('cache_read_input_tokens', 0) + u.get('cache_creation_input_tokens', 0))
            for b in blocks:
                if isinstance(b, dict) and b.get('type') == 'tool_use':
                    inp = b.get('input') or {}; k = cat(b.get('name'), inp)
                    uses[b['id']] = (k, t); cur['n'][k] += 1; cur['n_tools'] += 1
                    if k == 'say': cur['has_say'] = True
                    if k == 'edit-lab': cur['out_chars'] += len(inp.get('new_string') or inp.get('content') or '')
                    if 'lab.sh' in (inp.get('command') or '') and ' new ' in (inp.get('command') or ''): cur['has_new'] = True
        else:
            for b in blocks:
                if isinstance(b, dict) and b.get('type') == 'tool_result' and b.get('tool_use_id') in uses:
                    k, t0 = uses.pop(b['tool_use_id']); cur['tool'][k] += max(0, t - t0)
                    if b.get('is_error'): cur['err'][k] += 1
        cur['t1'] = t; prev_t = t
    close()
def report(name, ts_):
    if not ts_: print(name, 'none'); return
    dur = [x['t1'] - x['t0'] for x in ts_]; tot = sum(dur)
    model = sum(x['model'] for x in ts_); tool = collections.Counter(); n = collections.Counter(); err = collections.Counter()
    for x in ts_: tool.update(x['tool']); n.update(x['n']); err.update(x['err'])
    q = lambda v, p: sorted(v)[min(len(v) - 1, int(len(v) * p))]
    print(f"\n== {name}: {len(ts_)} 回合 | 每回合 中位 {st.median(dur)/60:.1f} 分 · p90 {q(dur,.9)/60:.1f} 分 · 最长 {max(dur)/60:.1f} 分 | 合计 {tot/3600:.1f} 小时")
    print(f"   模型在想 / 在写：{100*model/tot:.0f}%   工具在跑：{100*sum(tool.values())/tot:.0f}%")
    for k, v in tool.most_common(9): print(f"   {k:11s} {100*v/tot:5.1f}%  次数 {n[k]:5d}  每回合 {n[k]/len(ts_):5.1f}  平均 {v/max(1,n[k]):5.1f}s  报错 {err[k]}")
    print(f"   每回合：写进对照页 {st.median([x['out_chars'] for x in ts_]):.0f} 字符(中位) · 输出 {st.median([sum(x['out_tok'].values()) for x in ts_]):.0f} token(中位) · 上下文峰值 {st.median([x['ctx'] for x in ts_])/1000:.0f}K(中位) · 工具调用 {st.median([x['n_tools'] for x in ts_]):.0f} 次(中位)")
dc = [x for x in turns if x['has_say']]
new = [x for x in turns if x['has_new'] and not x['has_say']]
print('会话文件', len(glob.glob(os.path.join(D, '*.jsonl'))), '有工具调用的回合', len(turns))
report('回标注的回合（含 /__lab/say）', dc)
report('搭新页的回合（lab.sh new）', new)
