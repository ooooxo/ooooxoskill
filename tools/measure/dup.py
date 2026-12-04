# 干什么：量现有对照页里有多少内容是重复写的——同项目别的页里已经有的、同一页里各档之间重复的（估复用能省多少）
# 怎么跑：python3 dup.py <项目根> …
# 需要什么：python3；只读 docs/lab/*.html
import re, sys, glob, os, collections, statistics as st
def frags(t, n):
    # 行级（下限）：整行一字不差；片段级（上限）：按标签 / 样式声明切开的小段
    lines = [l.strip() for l in t.split('\n') if len(l.strip()) >= n]
    fr = [f.strip() for f in re.split(r'(?=<[a-zA-Z/])|[;{}]', t) if len(f.strip()) >= 25]
    return lines, fr
for root in sys.argv[1:]:
    pages = {}
    for f in sorted(glob.glob(os.path.join(root, 'docs/lab/*.html'))):
        t = open(f, encoding='utf-8', errors='ignore').read()
        if '__lab/lab.js' not in t: continue
        m = '\n'.join(x for x in re.findall(r'<script type="module">([\s\S]*?)</script>', t))
        if len(m) > 5000: pages[f] = m
    if len(pages) < 3: print(os.path.basename(root), '新式页面不足 3 个，跳过'); continue
    res = collections.defaultdict(list)
    seen_l = collections.Counter(); seen_f = collections.Counter(); per = {}
    for f, m in pages.items():
        L, F = frags(m, 40); per[f] = (L, F)
        for x in set(L): seen_l[x] += 1
        for x in set(F): seen_f[x] += 1
    for f, (L, F) in per.items():
        for name, items, seen in (('行', L, seen_l), ('片段', F, seen_f)):
            tot = sum(map(len, items)) or 1
            cross = sum(len(x) for x in items if seen[x] >= 2)                       # 别的页里也有
            c = collections.Counter(items)
            within = sum(len(x) * (k - 1) for x, k in c.items() if k >= 2 and seen[x] < 2)   # 只在本页里、重复出现的多余那几遍
            res[name + '·别的页也有'].append(100 * cross / tot); res[name + '·本页内重复'].append(100 * within / tot)
    sizes = [len(m) for m in pages.values()]
    print(f"{os.path.basename(root.rstrip('/'))}: {len(pages)} 页 · 每页中位 {st.median(sizes)/1000:.0f}K 字符")
    for k in ('行·别的页也有', '行·本页内重复', '片段·别的页也有', '片段·本页内重复'):
        v = res[k]; print(f"   {k:12s} 中位 {st.median(v):4.0f}% · 最高 {max(v):4.0f}%")
