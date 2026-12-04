# 干什么：把 dc「回标注」回合里模型那部分时间拆开——每次模型调用的上下文多大、输出多少、花多久；改对照页是用什么改的
# 怎么跑：python3 timing2.py <会话目录>
# 需要什么：python3；只出汇总数
import json, sys, glob, os, statistics as st, collections, re
from datetime import datetime
D = sys.argv[1]
ts = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
EDITISH = re.compile(r'python3?\b|sed -i|perl -|cat >|tee |node -e|apply_patch|<<')
calls = []; turns = []
for f in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    ents = []
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if '"timestamp"' not in line or ('"type":"user"' not in line and '"type":"assistant"' not in line): continue
            try: o = json.loads(line)
            except Exception: continue
            if o.get('type') in ('user', 'assistant') and not o.get('isSidechain') and 'timestamp' in o: ents.append(o)
    ents.sort(key=lambda o: o['timestamp'])
    cur = None; prev_t = None; msg = None
    for o in ents:
        t = ts(o['timestamp']); m = o.get('message') or {}; c = m.get('content'); blocks = c if isinstance(c, list) else []
        is_res = any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in blocks)
        if o['type'] == 'user' and not is_res:
            if cur and cur['calls']: turns.append(cur)
            cur = dict(t0=t, t1=t, calls=[], say=False, lab_edit_chars=0, lab_edit_n=collections.Counter(), think=0, text=0, toolin=0); prev_t = t; msg = None; continue
        if cur is None: continue
        if o['type'] == 'assistant':
            mid = m.get('id'); u = m.get('usage') or {}
            if msg is None or msg['id'] != mid:
                msg = dict(id=mid, start=prev_t, end=t, out=u.get('output_tokens', 0), ctx=u.get('input_tokens', 0) + u.get('cache_read_input_tokens', 0) + u.get('cache_creation_input_tokens', 0), fresh=u.get('input_tokens', 0) + u.get('cache_creation_input_tokens', 0))
                cur['calls'].append(msg)
            msg['end'] = t; msg['out'] = max(msg['out'], u.get('output_tokens', 0))
            for b in blocks:
                if not isinstance(b, dict): continue
                if b.get('type') == 'thinking': cur['think'] += len(b.get('thinking') or '')
                if b.get('type') == 'text': cur['text'] += len(b.get('text') or '')
                if b.get('type') == 'tool_use':
                    inp = b.get('input') or {}; cmd = inp.get('command') or ''; p = inp.get('file_path') or ''
                    cur['toolin'] += len(json.dumps(inp, ensure_ascii=False))
                    if '__lab/say' in cmd: cur['say'] = True
                    if b.get('name') in ('Edit', 'Write') and 'docs/lab' in p: cur['lab_edit_n'][b['name']] += 1; cur['lab_edit_chars'] += len(inp.get('new_string') or inp.get('content') or '')
                    elif b.get('name') == 'Bash' and ('.html' in cmd or 'docs/lab' in cmd) and EDITISH.search(cmd) and 'ego-browser' not in cmd and '__lab/' not in cmd and len(cmd) > 400:
                        cur['lab_edit_n']['Bash脚本'] += 1; cur['lab_edit_chars'] += len(cmd)
        cur['t1'] = t; prev_t = t
    if cur and cur['calls']: turns.append(cur)
dc = [x for x in turns if x['say']]
allc = [c for x in dc for c in x['calls']]
q = lambda v, p: sorted(v)[min(len(v) - 1, int(len(v) * p))]
tot = sum(x['t1'] - x['t0'] for x in dc); mt = sum(c['end'] - c['start'] for c in allc)
print(f"回标注回合 {len(dc)} 个，模型调用 {len(allc)} 次（每回合中位 {st.median([len(x['calls']) for x in dc]):.0f} 次），模型时间占 {100*mt/tot:.0f}%")
print(f"每次调用：上下文 中位 {st.median([c['ctx'] for c in allc])/1000:.0f}K · p90 {q([c['ctx'] for c in allc],.9)/1000:.0f}K · 最大 {max(c['ctx'] for c in allc)/1000:.0f}K ｜ 输出 中位 {st.median([c['out'] for c in allc]):.0f} token · p90 {q([c['out'] for c in allc],.9):.0f}")
print("按上下文大小分桶（每次模型调用）：")
for lo, hi in [(0, 100), (100, 250), (250, 500), (500, 800), (800, 2000)]:
    b = [c for c in allc if lo * 1000 <= c['ctx'] < hi * 1000]
    if not b: continue
    small = [c['end'] - c['start'] for c in b if c['out'] < 400]
    rate = [(c['end'] - c['start']) / c['out'] * 1000 for c in b if c['out'] >= 1500]
    print(f"   {lo:>4}–{hi:<4}K：{len(b):5d} 次 · 占模型时间 {100*sum(c['end']-c['start'] for c in b)/mt:4.0f}% · 小输出(<400tok)那些每次 中位 {st.median(small) if small else 0:4.1f}s (n={len(small)}) · 大输出每千 token 中位 {st.median(rate) if rate else 0:4.1f}s (n={len(rate)})")
big = sorted(allc, key=lambda c: -(c['end'] - c['start']))[:max(1, len(allc) // 10)]
print(f"最慢的 10% 调用占模型时间 {100*sum(c['end']-c['start'] for c in big)/mt:.0f}%：它们输出中位 {st.median([c['out'] for c in big]):.0f} token · 每次中位 {st.median([c['end']-c['start'] for c in big]):.0f}s")
print(f"每回合输出（去重后）：中位 {st.median([sum(c['out'] for c in x['calls']) for x in dc]):.0f} token · p90 {q([sum(c['out'] for c in x['calls']) for x in dc],.9):.0f}")
T = sum(x['think'] for x in dc); X = sum(x['text'] for x in dc); I = sum(x['toolin'] for x in dc); L = sum(x['lab_edit_chars'] for x in dc)
print(f"模型写出的字符：思考 {100*T/(T+X+I):.0f}% · 给用户的话 {100*X/(T+X+I):.0f}% · 工具入参 {100*I/(T+X+I):.0f}%（其中改对照页的内容占全部的 {100*L/(T+X+I):.0f}%）")
n = collections.Counter()
for x in dc: n.update(x['lab_edit_n'])
print("改对照页用的是：", dict(n), "｜ 有改动的回合", sum(1 for x in dc if x['lab_edit_chars']), "/", len(dc), "｜ 每个有改动的回合写入 中位", st.median([x['lab_edit_chars'] for x in dc if x['lab_edit_chars']] or [0]), "字符")
