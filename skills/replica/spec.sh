#!/usr/bin/env bash
# 干什么：从对照版量出一档的「规格」（replica SKILL.md ①）：每个交互引起的每条过渡记成账（ledger.md），在同一批时刻各拍一张、各记一份零件数值表（<交互>/track.json，给 fidelity.py diff），再拍停稳那张，前后两个状态的零件位置与样式进 spec.json
# 怎么跑：spec.sh <项目根> <topic> <界面> <轮号> <档> [样本] [--only id,id] [--pre id,id] [--marks "0 40 80 …"] [--dpr 3] [--theme dark|light] [--use 子界面:轮.档,…]
#        完整稿（docs/lab/<app>/app.json）：spec.sh <项目根> <app> <节点> <轮号> <档序号> [场景] …——从这个节点起步（at=），这一档钉住（pk=），--use 写 节点:r<轮>/<序>-<名>.js,…
#        --use 交互稿里嵌着的子界面用哪档（不写就是各自第 0 档；照用户的「选档」填）
#        --only 只量这几个交互（id 见 ledger.md 或先不带跑一遍）；--pre 先点这几下、停稳再量（量「返回」「收起」这类第二步；bind:字段=值 往输入框填字）；最后一行打印输出目录
# 需要什么：dc 的对照版服务（本脚本用 ../dc/lab.sh 起）、ego-browser、python3；输出在 ~/.local/state/dc-lab/spec/，不进仓库
set -euo pipefail

MARKS_DEF="0 40 80 120 160 200 240 280 320 400 480 560 640 720"   # 默认拍这些毫秒：前 320ms 每 40ms 一张（弹簧冲过头的最高点在这段），之后疏一点；实装侧胶片对齐的就是这串
DIR=$(cd "$(dirname "$0")" && pwd)
[ $# -ge 5 ] || { sed -n '2,4p' "$0" >&2; exit 2; }
ROOT=$1 TOPIC=$2 G=$3 R=$4 V=$5; shift 5
S=""; [ $# -gt 0 ] && [[ $1 != --* ]] && { S=$1; shift; }
ONLY="" PRE="" MARKS=$MARKS_DEF DPR=3 THEME=dark USE=""
while [ $# -gt 0 ]; do
  case $1 in
    --only) ONLY=$2; shift 2 ;;
    --pre) PRE=$2; shift 2 ;;
    --marks) MARKS=$2; shift 2 ;;
    --dpr) DPR=$2; shift 2 ;;
    --theme) THEME=$2; shift 2 ;;
    --use) USE=$2; shift 2 ;;
    *) echo "spec.sh：不认识的参数 $1" >&2; exit 2 ;;
  esac
done
[ -f "$ROOT/docs/lab/$TOPIC.html" ] || [ -f "$ROOT/docs/lab/$TOPIC/app.json" ] || { echo "没有这页、也没有这个完整稿：$ROOT/docs/lab/$TOPIC(.html|/app.json)" >&2; exit 1; }

ADDR=$("$DIR/../dc/lab.sh" "$ROOT" | tail -1)
SLUG=$(basename "$(cd "$ROOT" && pwd -P)")
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
python3 - "$ADDR" "$TOPIC" "$G" "$R" "$V" "$S" "$THEME" "$DPR" "$MARKS" "$ONLY" "$PRE" "$SLUG" "$DIR" "$TMP/run.mjs" "$USE" "$ROOT" <<'PY'
import glob, json, os, re, sys, urllib.parse as up
addr, topic, g, r, v, s, theme, dpr, marks, only, pre, slug, skill, run, use, root = sys.argv[1:]
appdir = f"{root}/docs/lab/{topic}"
if os.path.isfile(f"{appdir}/app.json"):   # 完整稿：按节点取址
    hit = glob.glob(f"{appdir}/n/{g}/r{r}/{v}-*.js")
    if len(hit) != 1: sys.exit(f"节点 {g} 没有 r{r}/{v}-*.js")
    q = {"at": g, "pk": ",".join([f"{g}:r{r}/{os.path.basename(hit[0])}", *([use] if use else [])]), "t": theme}
    if s: q["sc"] = s
    url = f"{addr}/docs/lab/{up.quote(topic)}/?shot&" + up.urlencode(q)
else:
    q = {"g": g, "r": r, "v": v, "t": theme, "w": "one"}
    if s: q["s"] = s
    if use: q["pk"] = use
    url = f"{addr}/docs/lab/{topic}.html?shot&bare&" + up.urlencode(q)
safe = lambda x: re.sub(r'[/\\\s:*?"<>|]+', "_", x).replace(",", "+")
out = os.path.expanduser(f"~/.local/state/dc-lab/spec/{safe(slug)}/{safe(topic)}/{safe(g)}-R{r}-v{v}" + (f"-{safe(s)}" if s else "") + (f"-after-{safe(pre)}" if pre else ""))
os.makedirs(out, exist_ok=True)
P = {"url": url, "rt": f"{skill}/spec-rt.js", "out": out, "dpr": float(dpr), "marks": [int(m) for m in marks.split()],
     "only": [x for x in only.split(",") if x], "pre": [x for x in pre.split(",") if x]}
src = open(f"{skill}/spec-drive.mjs", encoding="utf-8").read()
open(run, "w", encoding="utf-8").write("const P = " + json.dumps(P, ensure_ascii=False) + ";\n" + src)
print(out, file=open(run + ".out", "w"))
PY
OUT=$(cat "$TMP/run.mjs.out")
ego-browser nodejs < "$TMP/run.mjs"
python3 "$DIR/fidelity.py" ledger "$OUT"
echo "$OUT"
