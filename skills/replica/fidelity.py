#!/usr/bin/env python3
# 干什么：复刻保真的两样产物（replica）——ledger：把 spec.sh 量出的 spec.json 写成人读的规格账 ledger.md；
#        compare：把对照版的胶片和实装侧同名胶片按同一逻辑尺度并排，出一页 HTML（给用户看，可叠图）和每个交互一张 PNG（给 agent 用 Read 看）
# 怎么跑：fidelity.py ledger <规格目录>
#        fidelity.py compare <规格目录> <实装胶片目录> --impl-w 402 [--map 交互id=胶片前缀,…] [--name app] [--crop 上:下 [--bottom]]（逻辑像素，只比这一截；--bottom 从屏底量）
#        实装胶片命名：<前缀>-<毫秒>.png（毫秒补不补零都认）或 <前缀>/<毫秒>.png，停稳那张叫 end；前缀默认就是交互 id
#        fidelity.py diff <对照版 track.json> <实装 track.json> [--map 对照版名=实装名,…] [--twins docs/lab/<app>/app.json] [--tol 4]
#        --twins：完整稿 app.json 的 twins（台子行为件 / 零件名 → 实装组件名，ADR 0001 第 13 条）当默认配对，--map 再盖
#        （对照版那份是 spec.sh 写的 <规格目录>/<交互>/track.json，实装那份是 flutter/film.dart 写的 build/film/<名>/track.json；比的是各零件离自己终点的位移、缩放、透明度，静态版面差不算进来）
# 需要什么：python3；出 PNG 要 Pillow（没有就只出 HTML）
import argparse, html, json, math, os, re, shutil, sys



def pn(r):
    """零件名：没起名的零件 spec-rt.js 只给 path"""
    return r.get("part") or r.get("path", "?")

def load(spec_dir):
    p = os.path.join(spec_dir, "spec.json")
    if not os.path.exists(p):
        sys.exit(f"没有 {p}：先跑 spec.sh")
    return json.load(open(p, encoding="utf-8"))


def prop_text(x):
    if "stops" in x:
        return " · ".join(x["stops"])
    seen = f"（⚠ 屏上起点 {x['seen']}，以它为准）" if x.get("seen") else ""
    seen += f"（⚠ 屏上终点 {x['seenTo']}，以它为准）" if x.get("seenTo") else ""
    return f"{x.get('from', '')} → {x.get('to', '')}{seen}"


def fmt_props(r):
    return "<br>".join(f"`{x['p']}` {prop_text(x)}" for x in r["props"])


def ease_name(e):
    """曲线读成人话：冲不冲过头、快慢落在哪头"""
    if not e.startswith("cubic-bezier"):
        return e
    x1, y1, x2, y2 = (float(v) for v in e[e.index("(") + 1:-1].split(","))
    if y1 > 1 or y2 > 1:
        return f"弹簧式（冲过头约 {round((max(y1, y2) - 1) * 100)}%）"
    if x1 < .3 and y1 > .8:
        return "急出缓停（缓出）"
    if x1 > .3 and y2 > .9 and x2 > .5:
        return "缓入缓出"
    return "缓入" if y1 < .2 and x1 > .3 else "缓出"


def grammar(acts):
    """速度总结：这一组交互里的过渡按「时长 × 曲线」归类，各管哪些属性；再列延迟（进场等多久、错开多少）"""
    from collections import defaultdict
    by = defaultdict(lambda: {"props": defaultdict(int), "n": 0})
    delays = defaultdict(set)
    for a in acts:
        for r in a["rows"]:
            if r["iter"] != 1:
                continue
            k = (round(r["dur"]), r["ease"])
            by[k]["n"] += 1
            for x in r["props"]:
                by[k]["props"][x["p"]] += 1
            if r["delay"]:
                delays[round(r["delay"])].add(pn(r).split("「")[0])
    L = ["## 速度总结（动效语法）", "", "| 时长 | 曲线 | 读作 | 管哪些属性（条数） | 共几条 |", "|---|---|---|---|---|"]
    for (d, e), v in sorted(by.items(), key=lambda kv: -kv[1]["n"]):
        props = "、".join(f"{p}×{n}" for p, n in sorted(v["props"].items(), key=lambda pn: -pn[1]))
        L.append(f"| {d} | `{e}` | {ease_name(e)} | {props} | {v['n']} |")
    if delays:
        L += ["", "延迟（同一下里谁晚动、晚多少）：", ""]
        L += [f"- {d}ms：{'、'.join(sorted(p)[:6])}" for d, p in sorted(delays.items())]
    return L + [""]


def ledger(spec_dir):
    sp = load(spec_dir)
    L = [f"# 规格账", "", f"- 地址：{sp['url']}", f"- 格子 {sp['tile']['w']:.0f}×{sp['tile']['h']:.0f}（逻辑像素）· 拍的时刻 {' '.join(map(str, sp['marks']))} ms + 停稳"
         + (f" · 先做了 {', '.join(sp['pre'])}" if sp["pre"] else ""), "",
         "每一行都要在实装里有对应（同零件、同属性、同时长曲线延迟、同开始时刻），对不上的写明为什么。", ""]
    L += grammar(sp["acts"])
    for a in sp["acts"]:
        L += [f"## `{a['id']}` {a['label']}", "", f"{len(a['rows'])} 条过渡，{a['end']}ms 停稳。", ""]
        if a["rows"]:
            L += ["| 开始 | 零件 | 属性 从 → 到 | 时长 | 延迟 | 曲线 | 种类 |", "|---|---|---|---|---|---|---|"]
            for r in sorted(a["rows"], key=lambda r: (r["at"], pn(r))):
                it = "" if r["iter"] == 1 else f" ×{r['iter']}"
                og = f" · 原点 {r['origin']}" if r.get("origin") else ""
                L.append(f"| {r['at']} | {pn(r)} | {fmt_props(r)} | {r['dur']:.0f}{it} | {r['delay']:.0f} | `{r['ease']}` | {r['kind']}{og} |")
            L.append("")
        named = [b for b in a["after"] if "part" in b and "›" not in b["part"]][:80]   # 没起名的零件只有 path（spec-rt.js），不进账
        if named:
            L += ["停稳后（零件 · 位置 x,y,宽×高 · 关键样式）：", ""]
            L += [f"- {b['part']} · {b['x']},{b['y']} {b['w']}×{b['h']} · " + "; ".join(f"{k} {v}" for k, v in b["style"].items()) for b in named]
            L.append("")
    out = os.path.join(spec_dir, "ledger.md")
    open(out, "w", encoding="utf-8").write("\n".join(L))
    print(out)


def led_row(r):
    props = "<br>".join(html.escape(f"{x['p']} {prop_text(x)}") for x in r["props"])
    it = "" if r["iter"] == 1 else f" ×{r['iter']}"
    return (f"<tr><td>{r['at']}</td><td>{html.escape(pn(r))}</td><td>{props}</td><td>{r['dur']:.0f}{it}</td>"
            f"<td>{r['delay']:.0f}</td><td><code>{html.escape(str(r['ease']))}</code></td></tr>")


def find_frame(impl, prefix, m):
    names = ["end"] if m == "end" else [f"{m:04d}", f"{m:03d}", str(m)]
    for n in names:
        for p in (os.path.join(impl, f"{prefix}-{n}.png"), os.path.join(impl, prefix, f"{n}.png")):
            if os.path.exists(p):
                return p
    return None


def compare(spec_dir, impl, impl_w, mapping, name, crop, bottom=False, pick=None):
    sp = load(spec_dir)
    tw, th = sp["tile"]["w"], sp["tile"]["h"]
    base = os.path.join(spec_dir, "compare", name)
    shutil.rmtree(base, ignore_errors=True)
    os.makedirs(base)
    marks = sp["marks"] + ["end"]
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        Image = None
    sections, sheets, missing = [], [], []
    skipped = []
    for a in sp["acts"]:
        prefix = mapping.get(a["id"], a["id"])
        if not any(find_frame(impl, prefix, m) for m in marks):   # 实装侧一张都没拍的交互不出（只比拍了的）
            skipped.append(a["id"])
            continue
        rows = []
        pairs = []
        for m in marks:
            d = os.path.join(spec_dir, a["id"], "end.png" if m == "end" else f"{m:04d}.png")
            f = find_frame(impl, prefix, m)
            if not f:
                missing.append(f"{a['id']} @ {m}（找的是 {prefix}-{m}）")
            rel_d = os.path.relpath(d, base)
            rel_f = ""
            if f:
                os.makedirs(os.path.join(base, "impl"), exist_ok=True)
                dst = os.path.join(base, "impl", f"{a['id']}-{m}.png")
                shutil.copyfile(f, dst)
                rel_f = os.path.relpath(dst, base)
            pairs.append((m, d, f))
            label = "停稳" if m == "end" else f"{m} ms"
            rows.append(f"""<div class="row"><div class="t">{label}</div>
  <figure><img src="{html.escape(rel_d)}" style="width:{tw}px"><figcaption>对照版</figcaption></figure>
  <figure>{f'<img src="{html.escape(rel_f)}" style="width:{impl_w}px">' if rel_f else '<div class="miss">没有这张</div>'}<figcaption>实装</figcaption></figure>
  <figure class="ov">{f'<div class="stack"><img src="{html.escape(rel_d)}" style="width:{tw}px"><img class="top" src="{html.escape(rel_f)}" style="width:{impl_w}px"></div>' if rel_f else ''}<figcaption>叠图（拖上面的滑块）</figcaption></figure></div>""")
        led = "".join(led_row(r) for r in sorted(a["rows"], key=lambda r: (r["at"], pn(r))))
        sections.append(f"""<section><h2><code>{html.escape(a['id'])}</code> {html.escape(a['label'])} <small>{len(a['rows'])} 条过渡 · {a['end']}ms 停稳</small></h2>
<details><summary>规格账</summary><table><tr><th>开始</th><th>零件</th><th>属性 从 → 到</th><th>时长</th><th>延迟</th><th>曲线</th></tr>{led}</table></details>
{''.join(rows)}</section>""")
        if Image:
            sheets.append(sheet(Image, ImageDraw, a["id"], [x for x in pairs if not pick or str(x[0]) in pick], tw, impl_w, crop, base, bottom))
    page = f"""<!doctype html><meta charset="utf-8"><title>实装对照 · {html.escape(name)}</title>
<style>
body {{ margin: 0; padding: 24px; background: #111; color: #ddd; font: 13px/1.5 -apple-system, system-ui, sans-serif; }}
h1 {{ font-size: 18px; margin: 0 0 4px; }} h2 {{ font-size: 15px; margin: 32px 0 8px; }} small {{ color: #888; font-weight: 400; }}
.bar {{ position: sticky; top: 0; z-index: 5; display: flex; gap: 16px; align-items: center; padding: 10px 0; background: #111; }}
.row {{ display: flex; gap: 16px; align-items: flex-start; margin: 10px 0; }}
.t {{ width: 56px; flex: none; color: #888; padding-top: 4px; }}
figure {{ margin: 0; }} figcaption {{ color: #777; font-size: 11px; }}
img {{ display: block; image-rendering: auto; border-radius: 6px; }}
.stack {{ position: relative; }} .stack .top {{ position: absolute; left: 0; top: 0; opacity: var(--ov, .5); }}
.miss {{ width: 200px; padding: 20px; border: 1px dashed #555; color: #888; border-radius: 6px; }}
table {{ border-collapse: collapse; margin: 6px 0 12px; font-size: 12px; }} td, th {{ border-bottom: 1px solid #2a2a2a; padding: 3px 8px; text-align: left; vertical-align: top; }}
code {{ color: #9cf; }}
</style>
<h1>实装对照 · {html.escape(name)}</h1><div>{html.escape(sp['url'])} · 同一逻辑尺度（对照版格子 {tw:.0f} 宽 · 实装 {impl_w} 宽）</div>
<div class="bar">叠图里实装的透明度 <input type="range" min="0" max="1" step=".05" value=".5" oninput="document.body.style.setProperty('--ov', this.value)"></div>
{''.join(sections)}"""
    out = os.path.join(base, "index.html")
    open(out, "w", encoding="utf-8").write(page)
    for s in sheets:
        print(s)
    if skipped:
        print("实装侧没拍、没比的交互：" + "、".join(skipped), file=sys.stderr)
    if missing:
        print("实装侧缺这些胶片：" + "；".join(missing), file=sys.stderr)
    print(out)


def sheet(Image, ImageDraw, aid, pairs, tw, impl_w, crop, base, bottom=False):
    W = 390   # 每边画多宽（px）；两边都按自己的逻辑宽缩到这个宽，1 逻辑像素一样大
    y0, y1 = crop if crop else (None, None)
    rows = []
    for m, d, f in pairs:
        cells = []
        for path, lw in ((d, tw), (f, impl_w)):
            if not path:
                cells.append(None)
                continue
            im = Image.open(path).convert("RGB")
            k = im.width / lw   # 设备像素 / 逻辑像素
            if y0 is not None:   # --bottom：上:下 量的是离屏底多远（输入条这类贴底的，两边屏高不同也对得齐）
                top, bot = (im.height - y1 * k, im.height - y0 * k) if bottom else (y0 * k, y1 * k)
                im = im.crop((0, int(top), min(im.width, int(tw * k)), int(bot)))
            cells.append(im.resize((W, int(im.height * W / im.width))))
        h = max(c.height for c in cells if c) if any(cells) else 40
        row = Image.new("RGB", (W * 2 + 24, h + 20), "white")
        for i, c in enumerate(cells):
            if c:
                row.paste(c, (i * (W + 24), 20))
        ImageDraw.Draw(row).text((4, 4), f"{aid}  {'end' if m == 'end' else str(m) + 'ms'}   design | impl", fill="black")   # Pillow 默认字体没有中文
        rows.append(row)
    out = Image.new("RGB", (rows[0].width, sum(r.height for r in rows)), "white")
    y = 0
    for r in rows:
        out.paste(r, (0, y))
        y += r.height
    p = os.path.join(base, f"sheet-{aid}.png")
    out.save(p)
    return p


def track_of(p):
    t = json.load(open(p, encoding="utf-8"))
    return t["marks"], {m: {re.sub(r"\s+", "", r[0]): r[1:] for r in rows} for m, rows in t["frames"].items()}


def motion(fr, name, marks):
    """一个零件每个时刻相对它停稳时的样子：(dx, dy, 缩放, 透明度)；dx / dy = 中心离终点多远，缩放 = 宽 ÷ 终点宽。那一刻不在 = None。
    停稳时已经摘掉的（退场的）拿它最后还在的那一刻当终点"""
    x, y, w, h, _ = fr["end"].get(name) or next(fr[str(m)][name] for m in reversed(marks) if name in fr[str(m)])
    out = {}
    for m in marks:
        r = fr[str(m)].get(name)
        out[m] = None if r is None else (r[0] + r[2] / 2 - x - w / 2, r[1] + r[3] / 2 - y - h / 2, r[2] / w if w else 1.0, r[4])
    return out


def half(mo, marks):
    """位移走完一半的时刻（读速度用：同一段路，谁先过半谁快）；起点离终点不到 2px = 没在移"""
    v = [(m, math.hypot(mo[m][0], mo[m][1])) for m in marks if mo[m]]
    if not v or v[0][1] < 2:
        return None
    return next((m for m, d in v if d <= v[0][1] / 2), None)


def moves(mo):
    v = [x for x in mo.values() if x]
    return any(math.hypot(a, b) > 2 or abs(s - 1) > .03 for a, b, s, _ in v) or (max(o for *_, o in v) - min(o for *_, o in v) > .05)


def diff(lab, app, mapping, tol):
    """对照版和实装同一串毫秒上的数值表做差：按名字配对（两边同名的自动配，--map 补名字不一样的），每对给最大差和过线的时刻"""
    ml, L = track_of(lab)
    ma, A = track_of(app)
    if ml != ma:
        sys.exit(f"两边时刻串不一样：对照版 {ml} / 实装 {ma}")
    norm = lambda n: re.sub(r"\s+", "", n)
    mp = {norm(a): norm(b) for a, b in mapping.items()}
    seen = lambda fr, n: any(n in f for f in fr.values())
    named = set(mp) | set(mp.values())
    pairs = [(n, n) for n in L["0"] if n in A["0"] and n not in named] + [(a, b) for a, b in mp.items() if b]   # --map 优先；写成「名=」丢掉一个配错的同名
    miss = [f"{a}={b}" for a, b in pairs if not seen(L, a) or not seen(A, b)]
    if miss:
        sys.exit("--map 里这几对有一边从头到尾都不在：" + "、".join(miss))
    f = lambda v: "—" if v is None else f"{v[0]:+.0f},{v[1]:+.0f} ×{v[2]:.2f} o{v[3]:.2f}"
    head = ["| 零件（对照版 → 实装） | 位移最大差 | 缩放最大差 | 透明度最大差 | 过半：对照版 / 实装 |", "|---|---|---|---|---|"]
    rows, detail, bad = [], [], 0
    for a, b in pairs:
        lm, am = motion(L, a, ml), motion(A, b, ml)
        if not (moves(lm) or moves(am)):
            continue
        both = [m for m in ml if lm[m] and am[m]]
        dp = max(both, key=lambda m: math.hypot(am[m][0] - lm[m][0], am[m][1] - lm[m][1]), default=None)
        ds = max(both, key=lambda m: abs(am[m][2] - lm[m][2]), default=None)
        do = max(both, key=lambda m: abs(am[m][3] - lm[m][3]), default=None)
        pv = math.hypot(am[dp][0] - lm[dp][0], am[dp][1] - lm[dp][1]) if dp is not None else 0
        sv = abs(am[ds][2] - lm[ds][2]) if ds is not None else 0
        ov = abs(am[do][3] - lm[do][3]) if do is not None else 0
        over = pv > tol or sv > .05 or ov > .1 or len(both) < len(ml)
        bad += over
        hl, ha = half(lm, ml), half(am, ml)
        rows.append(f"| {'⚠ ' if over else ''}{a}{'' if a == b else ' → ' + b} | {pv:.1f}px @{dp}ms | {sv:.2f} @{ds}ms | {ov:.2f} @{do}ms | {hl if hl is not None else '—'} / {ha if ha is not None else '—'} |")
        if over:
            detail += [f"\n### {a}{'' if a == b else ' → ' + b}", "", "| 毫秒 | 对照版 dx,dy ×缩放 o透明度 | 实装 |", "|---|---|---|"]
            detail += [f"| {m} | {f(lm[m])} | {f(am[m])} |" for m in ml]
    loose = [n for n in L["0"] if n not in {a for a, _ in pairs} and n not in mp and moves(motion(L, n, ml))]
    out = [f"## 动法差异（{len(rows)} 对在动的零件，{bad} 对过线：位移 > {tol}px、缩放 > 0.05、透明度 > 0.1，或某些时刻一边不在）", ""] + head + rows + detail
    if loose:
        out += ["", "对照版里在动、实装没配上的（名字不一样就用 --map 对照版名=实装名 配上）：" + "、".join(loose[:15])]
    text = "\n".join(out)
    print(text)
    open(os.path.join(os.path.dirname(os.path.abspath(app)), "diff.md"), "w", encoding="utf-8").write(text + "\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("ledger")
    a.add_argument("spec")
    c = sub.add_parser("compare")
    c.add_argument("spec")
    c.add_argument("impl")
    c.add_argument("--impl-w", type=float, required=True)
    c.add_argument("--map", default="")
    c.add_argument("--name", default="app")
    c.add_argument("--crop", default="")
    c.add_argument("--bottom", action="store_true")
    c.add_argument("--pick", default="", help="PNG 只放这几个时刻（逗号分隔，end = 停稳）；HTML 照放全部")
    d = sub.add_parser("diff")
    d.add_argument("lab")
    d.add_argument("app")
    d.add_argument("--map", default="")
    d.add_argument("--tol", type=float, default=4)
    d.add_argument("--twins", default="")
    x = ap.parse_args()
    if x.cmd == "ledger":
        ledger(x.spec)
    elif x.cmd == "diff":
        tw = json.load(open(x.twins, encoding="utf-8")).get("twins", {}) if x.twins else {}
        diff(x.lab, x.app, {**tw, **dict(kv.split("=", 1) for kv in x.map.split(",") if kv)}, x.tol)
    else:
        mp = dict(kv.split("=", 1) for kv in x.map.split(",") if kv)
        cr = tuple(float(v) for v in x.crop.split(":")) if x.crop else None
        compare(x.spec, x.impl, x.impl_w, mp, x.name, cr, x.bottom, set(x.pick.split(",")) if x.pick else None)
