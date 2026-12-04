# 干什么：小改回合里，模型输出的 token 有多少是看得见的（改稿 / 截图脚本 / 命令 / 回复），多少是在想；每回合几次调用、几次找位置
# 怎么跑：python3 overhead.py <会话目录>
# 需要什么：python3；只出汇总数
import json, sys, glob, os, statistics as st, collections
D = sys.argv[1]; turns = []
for f in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    cur = None; seen = set()
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if '"timestamp"' not in line or ('"type":"user"' not in line and '"type":"assistant"' not in line): continue
            try: o = json.loads(line)
            except Exception: continue
            if o.get('type') not in ('user', 'assistant') or o.get('isSidechain'): continue
            m = o.get('message') or {}; c = m.get('content'); blocks = c if isinstance(c, list) else []
            if o['type'] == 'user':
                if not any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in blocks):
                    if cur: turns.append(cur)
                    cur = dict(lab=0, out=0, vis=collections.Counter(), calls=0, n=collections.Counter(), think_blocks=0)
                continue
            if cur is None: continue
            mid = m.get('id')
            if mid not in seen: seen.add(mid); cur['out'] += (m.get('usage') or {}).get('output_tokens', 0); cur['calls'] += 1
            for b in blocks:
                if not isinstance(b, dict): continue
                if b.get('type') == 'thinking': cur['think_blocks'] += 1
                if b.get('type') == 'text': cur['vis']['回复'] += len(b.get('text') or '')
                if b.get('type') != 'tool_use': continue
                inp = b.get('input') or {}; cmd = inp.get('command') or ''; p = inp.get('file_path') or ''; n = len(json.dumps(inp, ensure_ascii=False)); name = b.get('name')
                is_lab_edit = (name in ('Edit', 'Write') and 'docs/lab' in p) or (name == 'Bash' and ('docs/lab' in cmd or '.html' in cmd) and len(cmd) > 400 and 'ego-browser' not in cmd and '__lab/' not in cmd)
                if is_lab_edit: cur['lab'] += n; k = '改稿'
                elif name == 'Bash' and 'ego-browser' in cmd: k = '截图脚本'
                elif name == 'Bash' and ('docs/lab' in cmd or '.html' in cmd): k = '找位置'
                elif name == 'Read' and ('docs/lab' in p): k = '找位置'
                elif name == 'Read': k = '读图 / 读别的'
                else: k = '其它命令'
                cur['vis'][k] += n; cur['n'][k] += 1
    if cur: turns.append(cur)
def rep(name, xs):
    out = sum(x['out'] for x in xs); vis = collections.Counter(); n = collections.Counter()
    for x in xs: vis.update(x['vis']); n.update(x['n'])
    V = sum(vis.values())
    print(f"\n{name}: {len(xs)} 回合 · 模型输出合计 {out/1e6:.2f}M token · 看得见的输出 {V/1e6:.2f}M 字符（折成 token 约占输出的 {100*V/3.5/out:.0f}%–{100*V/2.5/out:.0f}%，其余是在想）")
    print(f"   每回合中位：模型调用 {st.median([x['calls'] for x in xs]):.0f} 次 · 找位置 {st.median([x['n']['找位置'] for x in xs]):.0f} 次 · 截图脚本 {st.median([x['n']['截图脚本'] for x in xs]):.0f} 次 · 读图/读别的 {st.median([x['n']['读图 / 读别的'] for x in xs]):.0f} 次 · 带思考块的调用占 {100*sum(x['think_blocks'] for x in xs)/max(1,sum(x['calls'] for x in xs)):.0f}%")
    for k, v in vis.most_common(): print(f"   {k:10s} 占看得见的 {100*v/V:4.0f}% · 约占全部输出 {100*v/3/out:4.1f}%")
rep('小改回合（写进对照页 1–15K 字符）', [x for x in turns if 1000 <= x['lab'] < 15000])
rep('大段写稿回合（≥15K 字符）', [x for x in turns if x['lab'] >= 15000])
