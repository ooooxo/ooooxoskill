# 干什么：dc 回合里模型写出的 token 按用途拆开（改稿内容 / 截图脚本 / 协议命令 / 其它），并数会话压缩次数
# 怎么跑：python3 timing3.py <会话目录>
# 需要什么：python3；只出汇总数
import json, sys, glob, os, statistics as st, collections, re
D = sys.argv[1]
def kind(name, inp):
    cmd = inp.get('command') or ''; p = inp.get('file_path') or ''
    if name == 'Bash':
        if 'ego-browser' in cmd: return '截图 / 验收脚本(ego)'
        if '__lab/' in cmd or 'lab.sh' in cmd or 'waitfor' in cmd and 'lab' in cmd: return '协议命令(wait / say / lab.sh)'
        if ('.html' in cmd or 'docs/lab' in cmd) and len(cmd) > 400: return '改稿(Bash 补丁脚本)'
        if 'docs/lab' in cmd or '.html' in cmd: return '在稿里找位置(grep / sed -n)'
        return '其它 Bash'
    if name in ('Edit', 'Write'): return '改稿(Edit / Write)' if 'docs/lab' in p else '改别的文件'
    if name == 'Read': return '读文件 / 读图'
    return '其它工具'
tot = collections.Counter(); cnt = collections.Counter(); text = 0; rounds = 0; compact = 0; newround = collections.Counter(); files = 0
for f in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    files += 1; cur = None; turns = []
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if '"isCompactSummary":true' in line or '"subtype":"compact_boundary"' in line: compact += 1
            if '"timestamp"' not in line or ('"type":"user"' not in line and '"type":"assistant"' not in line): continue
            try: o = json.loads(line)
            except Exception: continue
            if o.get('type') not in ('user', 'assistant') or o.get('isSidechain'): continue
            c = (o.get('message') or {}).get('content'); blocks = c if isinstance(c, list) else []
            if o['type'] == 'user':
                if not any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in blocks):
                    cur = dict(k=collections.Counter(), n=collections.Counter(), text=0, say=False); turns.append(cur)
                continue
            if cur is None: continue
            for b in blocks:
                if not isinstance(b, dict): continue
                if b.get('type') == 'text': cur['text'] += len(b.get('text') or '')
                if b.get('type') == 'tool_use':
                    inp = b.get('input') or {}; k = kind(b.get('name'), inp); n = len(json.dumps(inp, ensure_ascii=False))
                    cur['k'][k] += n; cur['n'][k] += 1
                    if '__lab/say' in (inp.get('command') or ''): cur['say'] = True
    for x in turns:
        if not x['say']: continue
        rounds += 1; tot.update(x['k']); cnt.update(x['n']); text += x['text']
S = sum(tot.values()) + text
print(f"会话 {files} 个 · 压缩 {compact} 次 · 回标注回合 {rounds} 个 · 模型写出 {S/1e6:.2f}M 字符")
for k, v in tot.most_common(): print(f"   {k:28s} {100*v/S:5.1f}%   {cnt[k]:5d} 次   每次 {v/cnt[k]:6.0f} 字符")
print(f"   {'给用户的回复文字':28s} {100*text/S:5.1f}%")
