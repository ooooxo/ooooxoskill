# 干什么：量 Flutter 复刻那部分——拍胶片、并排比、量规格各跑了多少次、多久、失败多少；用户说「不一样 / 动效不对」的次数；dc 会话有没有同时开着
# 怎么跑：python3 replica.py <会话目录>
# 需要什么：python3；只出汇总数，不打印会话内容
import json, sys, glob, os, statistics as st, collections, re
from datetime import datetime
D = sys.argv[1]
ts = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
def kind(cmd):
    if 'spec.sh' in cmd: return '量规格 spec.sh'
    if 'fidelity.py' in cmd: return '并排比 fidelity.py'
    if re.search(r'integration_test|flutter drive|motion_test', cmd): return '拍实装胶片（模拟器）'
    if re.search(r'flutter test\b', cmd): return 'flutter test（无设备）'
    if re.search(r'flutter (analyze|build|run|pub)|dart (analyze|format)', cmd): return 'flutter analyze / build / run'
    if re.search(r'simctl|xcrun|xcodebuild', cmd): return '模拟器操作'
    return None
COMPLAIN = re.compile(r'不一样|对不上|不对|没有动|动效|动画|复刻|还原|卡顿|闪|跟设计')
dur = collections.defaultdict(list); err = collections.Counter(); spans = []; complain = 0; prompts = 0; dart_edits = 0; dart_chars = 0; film_sessions = 0
for f in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    uses = {}; t_dc = []; had_film = False
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if '"timestamp"' not in line or ('"type":"user"' not in line and '"type":"assistant"' not in line): continue
            try: o = json.loads(line)
            except Exception: continue
            if o.get('type') not in ('user', 'assistant') or o.get('isSidechain') or 'timestamp' not in o: continue
            t = ts(o['timestamp']); c = (o.get('message') or {}).get('content'); blocks = c if isinstance(c, list) else []
            if o['type'] == 'user':
                is_res = any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in blocks)
                if not is_res:
                    txt = c if isinstance(c, str) else ' '.join(b.get('text', '') for b in blocks if isinstance(b, dict) and b.get('type') == 'text')
                    if txt and not txt.lstrip().startswith('<') and len(txt) < 2000:
                        prompts += 1
                        if COMPLAIN.search(txt): complain += 1
                for b in blocks:
                    if isinstance(b, dict) and b.get('type') == 'tool_result' and b.get('tool_use_id') in uses:
                        k, t0 = uses.pop(b['tool_use_id']); dur[k].append(t - t0)
                        if b.get('is_error'): err[k] += 1
                continue
            for b in blocks:
                if not (isinstance(b, dict) and b.get('type') == 'tool_use'): continue
                inp = b.get('input') or {}; cmd = inp.get('command') or ''; p = inp.get('file_path') or ''
                if '__lab/' in cmd or 'lab.sh' in cmd: t_dc.append(t)
                if b.get('name') == 'Bash':
                    k = kind(cmd)
                    if k: uses[b['id']] = (k, t); had_film |= k.startswith('拍实装')
                    if re.search(r'\.dart', cmd) and len(cmd) > 400 and re.search(r'python3?\b|sed -i|perl -|cat >|<<', cmd): dart_edits += 1; dart_chars += len(cmd)
                elif b.get('name') in ('Edit', 'Write') and p.endswith('.dart'): dart_edits += 1; dart_chars += len(inp.get('new_string') or inp.get('content') or '')
    if t_dc: spans.append((min(t_dc), max(t_dc)))
    film_sessions += had_film
q = lambda v, p: sorted(v)[min(len(v) - 1, int(len(v) * p))]
print(f"会话 {len(glob.glob(os.path.join(D, '*.jsonl')))} 个 · 用户发的话 {prompts} 条，其中提到「不一样 / 动效 / 动画 / 复刻…」的 {complain} 条（{100*complain/max(1,prompts):.0f}%）· 拍过实装胶片的会话 {film_sessions} 个")
for k, v in sorted(dur.items(), key=lambda kv: -sum(kv[1])):
    print(f"   {k:28s} {len(v):4d} 次 · 合计 {sum(v)/60:6.1f} 分 · 每次中位 {st.median(v):6.1f}s · p90 {q(v,.9):6.1f}s · 报错 {err[k]}（{100*err[k]/len(v):.0f}%）")
print(f"   改 .dart：{dart_edits} 次 · 写入 {dart_chars/1000:.0f}K 字符")
ov = 0; pairs = 0
for i in range(len(spans)):
    for j in range(i + 1, len(spans)):
        a, b = spans[i], spans[j]; o = min(a[1], b[1]) - max(a[0], b[0])
        if o > 0: pairs += 1; ov += o
print(f"用到 dc 的会话 {len(spans)} 个；两两时间段重叠的有 {pairs} 对，重叠合计 {ov/3600:.1f} 小时（同一项目同时开着多个 dc 会话）")
