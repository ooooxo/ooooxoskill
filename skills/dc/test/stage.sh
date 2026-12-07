#!/usr/bin/env bash
# 干什么：完整稿验收——在 test/fixture 的演示 app 上：一个地址从首页走到详情、拉抽屉、返回；拖动；抽屉开着时换嵌着的模块的档，路线、app 数据、别的节点的草稿都不动；
#        改一档只热换那一档（页面不刷新）并选中它、按住 B 看改前；两个假会话各认领一个节点，标注各自只收到自己的（带原文、html）；done 后那批标注消失；
#        标注在节点改版后还落在原元素上；写入检查拦下裸色值、不存在的变量、import、手写抽屉（不落盘）；场景加了键旧数据补上；
#        只在页面此刻的数据下才抛的档：页面报给服务、叫醒挂着的 wait、进树，文件改回去红框自己重试。全对才 PASS。
# 怎么跑：skills/dc/test/stage.sh → 末行 PASS / FAIL（退出码 0 / 1）。需要什么：node 23.6+、ego-browser（ego-lite 开着）；起 / 关 fixture 的服务，只碰这个 app 的本机存储，跑完把改过的档文件还原。
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
FX="$DIR/fixture" APP="$DIR/fixture/docs/lab/demo" DC="$DIR/../dc"
SPACE=dc-stage-test
cp "$APP/n/分享/r1/0-三项.vue" /tmp/dc-stage-share.bak; cp "$APP/n/首页/r1/0-列表.vue" /tmp/dc-stage-home.bak; cp "$APP/scenarios.ts" /tmp/dc-stage-scen.bak
restore() {
  cp /tmp/dc-stage-share.bak "$APP/n/分享/r1/0-三项.vue"; cp /tmp/dc-stage-home.bak "$APP/n/首页/r1/0-列表.vue"; cp /tmp/dc-stage-scen.bak "$APP/scenarios.ts"
  rm -f "$APP/n/徽章/r1/9-"*.vue; rm -rf "$APP/n/徽章/r2"
  "$DIR/../lab.sh" "$FX" stop >/dev/null
  rm -f "$HOME"/.local/state/dc-lab/lab-fixture-*.d/{picks,queue}.json
  ego-browser nodejs <<<"await (await taskSpace(\"$SPACE\")).finish({ keep: [] })" >/dev/null
}
trap restore EXIT
"$DIR/../lab.sh" "$FX" stop >/dev/null 2>&1 || true
rm -f "$HOME"/.local/state/dc-lab/lab-fixture-*.d/{picks,queue}.json   # 现选、排着的批从头来（只是 fixture 的）
URL="$("$DIR/../lab.sh" "$FX" 2>/dev/null | tail -1)/docs/lab/demo/"
FAIL=0
ok() { echo "✓ $1"; }
no() { echo "✗ $1"; FAIL=1; }

# ---- 写入检查：这几种都不该落盘 ----
for c in '裸色值|.a { color: #ff0000; }|<i class="a"></i>' '不存在的变量|.a { color: var(--nope); }|<i class="a"></i>' '手写抽屉|.drawer { position: absolute; inset: 0; background: var(--scrim); }|<div class="drawer"></div>'; do
  IFS='|' read -r what css html <<<"$c"
  if printf '<dc>{ "name": "坏", "thesis": "t" }</dc>\n<template>%s</template>\n<style>%s</style>\n' "$html" "$css" | "$DC" write "$FX" demo n/徽章/r1/9-坏.vue >/dev/null 2>&1 || [ -e "$APP/n/徽章/r1/9-坏.vue" ]; then no "检查没拦下：$what"; else ok "检查拦下：$what"; fi
done
if printf '<dc>{ "name": "坏" }</dc>\n<script setup lang="ts">\nimport x from "y";\n</script>\n<template><i></i></template>\n' | "$DC" write "$FX" demo n/徽章/r1/9-坏.vue >/dev/null 2>&1; then no "检查没拦下：import"; else ok "检查拦下：import"; fi

# ---- 认领：A 首页、B 详情；B 写首页被拒 ----
"$DC" claim "$FX" demo 首页 --session A >/dev/null && "$DC" claim "$FX" demo 详情 --session B >/dev/null
if "$DC" write "$FX" demo n/首页/r1/0-列表.vue --session B < "$APP/n/首页/r1/0-列表.vue" >/dev/null 2>&1; then no "B 写了 A 认领的首页"; else ok "B 写 A 的节点被拒"; fi

run_js() { local o; o=$(sed -e "s|__URL__|$URL|" -e "s|__SPACE__|$SPACE|" -e "s|__APP__|$APP|" | ego-browser nodejs 2>&1) || { echo "$o" >&2; return 1; }; echo "$o"; }   # 浏览器那段挂了要把报错吐出来

# ---- 一：走一遍、抽屉开着换模块的档、打两条标注 ----
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await page.goto("__URL__?at=首页");   // 带 at= 不落点：免得落点半路把路线写回刚清空的存储
await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith("dc:/docs/lab/demo/")).forEach((k) => localStorage.removeItem(k)); sessionStorage.clear(); });
await page.reload();
await page.waitForFunction(() => window.__dcReady, undefined, { timeout: 10000 });
const R = () => `document.querySelector("#dc-stage .host").shadowRoot`;
const settle = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running") && [...document.querySelectorAll(".host, body > *")].every((h) => !h.shadowRoot || h.shadowRoot.getAnimations().every((a) => a.playState !== "running")), undefined, { timeout: 5000 });
async function tap(sel, chromeSel) {
  const find = ({ sel, chromeSel }) => {
    const root = chromeSel ? [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot : document.querySelector("#dc-stage .host").shadowRoot;
    const el = [...root.querySelectorAll(sel)].filter((e) => !e.closest("[inert]") && e.checkVisibility()).at(-1);
    if (!el) return null;
    const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
  };
  await page.waitForFunction(find, { sel, chromeSel }, { timeout: 5000 }).catch(() => 0);   // 左栏换节点是淡出再淡入：等新的进来
  const p = await page.evaluate(find, { sel, chromeSel });
  if (!p) throw new Error("找不到 " + sel);
  await page.mouse.click(p[0], p[1], { label: "tap " + sel.slice(0, 20) });
  await settle();
}
const st = () => page.evaluate(() => window.__dc.route());
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
/* 左栏上下两段：上段只挂「这次」，选别的节点、换档行不进不出；下段换成选中节点的名字和档 */
const insRows = () => page.evaluate(() => [...[...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelectorAll(".ins .pi")].map((e) => e.dataset.n));
await tap(".inc"); await tap(".inc");
/* 拖动：首页的滑钮往右拖 100 屏幕像素，档里按设计像素算（台子缩放过） */
const kn = await page.evaluate(() => { const r = document.querySelector("#dc-stage .host").shadowRoot.querySelector(".knob").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.move(kn[0], kn[1], { label: "hover slider knob" }); await page.mouse.down();
for (let i = 1; i <= 5; i++) await page.mouse.move(kn[0] + i * 20, kn[1], { label: "drag slider knob" });
await page.mouse.up();
say("拖动", await page.evaluate(() => { const sr = document.querySelector("#dc-stage .host").shadowRoot, k = sr.querySelector(".root").getBoundingClientRect().width / sr.querySelector(".root").offsetWidth, t = parseFloat(sr.querySelector(".knob").style.translate); return Math.abs(t - 100 / k) < 2 ? "对" : `差：${t} vs ${100 / k}`; }));
await tap(".go");
say("详情显示", await page.evaluate(() => [...document.querySelector("#dc-stage .host").shadowRoot.querySelectorAll(".dc-scr")].at(-1).textContent.includes("点了 2 次")));
await tap(".dc-scr .share");
say("详情上的抽屉", JSON.stringify((await st()).route.layers.map((l) => l.n)) + "|" + (await st()).route.stack.length);
await tap(".cancel"); await tap(".back");
say("回到首页", (await st()).route.stack.map((r) => r.n).join(">") + "|" + (await st()).route.layers.length);
/* 草稿、+1、拉抽屉，然后在左栏换徽章的档 */
await tap("input"); await page.keyboard.type("草稿");
await tap(".inc");
await tap(".share");
await tap('.crumb', true);
const rows0 = (await insRows()).toSorted().join();
await tap('.mn .pi[data-n="徽章"]', true);   // 清单盖在左栏上：左栏此刻也列着徽章，点清单里那一行
await tap('.vi[data-v="r1/1-描边.vue"]', true);
say("选了清单不变", (await insRows()).toSorted().join() === rows0 && await page.evaluate(() => [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".ins .fh b")?.textContent === "徽章"));
const s2 = await st();
say("换档后路线", s2.route.stack.map((r) => r.n).join(">") + "|" + s2.route.layers.map((l) => l.n).join(","));
say("换档后数据", s2.data.count);
say("换档后草稿", await page.evaluate(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector("input").value));
say("徽章换成描边", await page.waitForFunction(() => !!document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr .tag"), undefined, { timeout: 5000 }).then(() => true, () => false));
await page.evaluate(() => { window.__marker = 1; });
JS
)
echo "$OUT" | grep -v '^@' | grep -v '^\s*$' | head -5 || true
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 拖动)" = '"对"' ] && ok "拖动：指针换成设计像素，滑钮跟着走" || no "拖动：$(val 拖动)"
[ "$(val 详情显示)" = true ] && ok "一个地址：+1 两次后推到详情，数据跟着" || no "详情没带上数据：$(val 详情显示)"
[ "$(val 详情上的抽屉)" = '"[\"分享\"]|2"' ] && ok "详情上拉起抽屉（栈深 2）" || no "详情上的抽屉：$(val 详情上的抽屉)"
[ "$(val 回到首页)" = '"首页|0"' ] && ok "关抽屉、返回回到首页" || no "返回：$(val 回到首页)"
[ "$(val 换档后路线)" = '"首页|分享"' ] && ok "抽屉开着换模块的档：路线不动" || no "换档后路线：$(val 换档后路线)"
[ "$(val 换档后数据)" = 3 ] && ok "换档：app 数据不动（count 3）" || no "换档后数据：$(val 换档后数据)"
[ "$(val 换档后草稿)" = '"草稿"' ] && ok "换档：别的节点的草稿不动" || no "换档后草稿：$(val 换档后草稿)"
[ "$(val 徽章换成描边)" = true ] && ok "徽章换成描边档" || no "徽章没换：$(val 徽章换成描边)"
[ "$(val 选了清单不变)" = true ] && ok "左栏：上段「这次」的行不进不出，下段换成选中节点的档" || no "左栏选了节点后行变了"

# ---- 热更新保状态：只改样式不重建；只改模板，组件里的状态（展开）留着；改脚本重建，useUi 的草稿留着 ----
H="$APP/n/首页/r1/0-列表.vue"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
await page.evaluate(() => window.__dc.nav.close());
await page.waitForFunction(() => !window.__dc.route().route.layers.length, undefined, { timeout: 5000 });
await page.evaluate(() => { const sr = document.querySelector("#dc-stage .host").shadowRoot; sr.querySelector(".more").click(); });
await page.waitForFunction(() => !!document.querySelector("#dc-stage .host").shadowRoot.querySelector(".extra"), undefined, { timeout: 5000 });
await page.evaluate(() => { document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr h1").__mark = 1; });
console.log("@ready=1");
JS
)
sed -i '' 's/\.rail { position: relative; height: var(--h-md); border-radius: var(--r-pill); background: var(--panel); }/.rail { position: relative; height: var(--h-md); border-radius: var(--r-pill); background: var(--panel-hi); }/' "$H"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
await page.waitForFunction(() => [...document.querySelector("#dc-stage .host").shadowRoot.querySelectorAll("style")].some((x) => x.textContent.includes("--panel-hi); }")), undefined, { timeout: 5000 });
say("改样式", await page.evaluate(() => { const sr = document.querySelector("#dc-stage .host").shadowRoot; return (sr.querySelector(".dc-scr h1").__mark === 1) + "|" + !!sr.querySelector(".extra"); }));
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 改样式)" = '"true|true"' ] && ok "热更新只改样式：组件不重建、展开还在" || no "只改样式：$(val 改样式)"
sed -i '' 's/>去详情</>去看详情</' "$H"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
await page.waitForFunction(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".go")?.textContent === "去看详情", undefined, { timeout: 5000 });
say("改模板", await page.evaluate(() => { const sr = document.querySelector("#dc-stage .host").shadowRoot; return (sr.querySelector(".dc-scr h1").__mark === 1) + "|" + !!sr.querySelector(".extra") + "|" + (window.__marker === 1); }));
JS
)
[ "$(val 改模板)" = '"true|true|true"' ] && ok "热更新只改模板：原地换渲染，组件里的展开状态留着、页面没刷新" || no "只改模板：$(val 改模板)"
sed -i '' 's|const more = ref(false);   // 只活在组件里：热更新只改模板时要留住|const more = ref(false);   // 只活在组件里：热更新只改模板时要留住（改过脚本）|' "$H"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
await page.waitForFunction(() => !document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr h1").__mark, undefined, { timeout: 5000 });
say("改脚本", await page.evaluate(() => { const sr = document.querySelector("#dc-stage .host").shadowRoot; return sr.querySelector("input").value + "|" + !!sr.querySelector(".extra"); }));
await page.evaluate(() => window.__dc.nav.sheet("分享"));
await page.waitForFunction(() => window.__dc.route().route.layers.length === 1, undefined, { timeout: 5000 });
JS
)
[ "$(val 改脚本)" = '"草稿|false"' ] && ok "热更新改了脚本：组件重建，useUi 的草稿还在" || no "改脚本：$(val 改脚本)"

# ---- 二：热换（抽屉开着改分享那一档）、按住 B 看改前 ----
sed -i '' 's/底下取消/底下取消（新）/; s/<span>{{ t }}<\/span>/<span>去 {{ t }}<\/span>/' "$APP/n/分享/r1/0-三项.vue"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
const txt = () => page.evaluate(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-panel").textContent);
await page.waitForFunction(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-panel")?.textContent.includes("去 微博"), undefined, { timeout: 5000 });
say("热换没刷新", await page.evaluate(() => window.__marker === 1));
say("热换后路线", await page.evaluate(() => window.__dc.route().route.layers.map((l) => l.n).join(",") + "|" + window.__dc.S.sel));
await page.keyboard.down("b");
await page.waitForFunction(() => !document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-panel").textContent.includes("去 微博"), undefined, { timeout: 5000 });
say("按住B是改前", !(await txt()).includes("去 微博"));
await page.keyboard.up("b");
await page.waitForFunction(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-panel").textContent.includes("去 微博"), undefined, { timeout: 5000 });
say("松开回来", (await txt()).includes("去 微博"));
/* 左栏点一个不在屏上的节点：台子走过去（徽章嵌在首页里，人在详情） */
await page.keyboard.press("Escape");
await page.evaluate(() => window.__dc.nav.go("详情"));
await page.waitForFunction(() => { const r = window.__dc.route().route; return r.stack.at(-1).n === "详情" && !r.layers.length; }, undefined, { timeout: 5000 });
await page.evaluate(() => [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".crumb").click());
await page.waitForFunction(() => !!([...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".mn")), undefined, { timeout: 5000 });
const jp = await page.evaluate(() => { const r = [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector('.pi[data-n="徽章"]').getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; });
await page.mouse.click(jp.x, jp.y, { label: "pick off-screen node" });
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).n === "首页", undefined, { timeout: 5000 }).catch(() => 0);
say("跳过去", await page.evaluate(() => window.__dc.route().route.stack.map((r) => r.n).join(">")));
/* 顶条的情况：在详情按 S 换成第二个样本；T 两下：系统 → 亮 → 暗 */
await page.evaluate(() => window.__dc.nav.go("详情"));
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).n === "详情", undefined, { timeout: 5000 });
const key = (k) => page.evaluate((k) => dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })), k);
await key("s");
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).p.from === "别人", undefined, { timeout: 5000 }).catch(() => 0);   // 换情况画面交叉淡化：等换上
say("换情况", await page.evaluate(() => window.__dc.route().route.stack.at(-1).p.from + "|" + [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".sit .on")?.textContent));
await key("t"); await key("t");
await page.waitForFunction(() => document.documentElement.dataset.theme === "dark", undefined, { timeout: 5000 }).catch(() => 0);   // 明暗整页淡过去：等落下
say("明暗", await page.evaluate(() => document.documentElement.dataset.theme));
await key("t");   // 回到系统，后面的步骤照原样
await page.evaluate(() => window.__dc.nav.back());
await page.waitForFunction(() => window.__dc.route().route.stack.length === 1 && [...document.querySelectorAll(".host")].every((h) => h.shadowRoot.getAnimations().every((a) => a.playState !== "running")), undefined, { timeout: 5000 });
/* 右列的滑块：首页的「边距」默认 16px；点轨道最右 → 32px，只改变量 */
const top = () => page.evaluate(() => [...document.querySelector("#dc-stage .host").shadowRoot.querySelectorAll(".dc-scr")].at(-1).style.getPropertyValue("--p-pad"));
const pad0 = await top();
const kp = await page.evaluate(() => { const r = [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector('.kn[data-k="pad"] .tr').getBoundingClientRect(); return { x: r.right - 3, y: r.y + r.height / 2 }; });
await page.mouse.click(kp.x, kp.y, { label: "slider to max" });
say("滑块", pad0 + "|" + (await top()));
/* ⌘Z 先撤滑块、再撤徽章换档；⇧⌘Z 两下原样回来 */
const tag = () => page.evaluate(() => !!document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr .tag"));
await page.keyboard.press("ControlOrMeta+z"); const u1 = (await top()) + "|" + (await tag());
const tagIs = (v) => page.waitForFunction((v) => !!document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr .tag") === v, v, { timeout: 5000 }).catch(() => 0);   // 换档交叉淡化：等换上
await page.keyboard.press("ControlOrMeta+z"); await tagIs(false); const u2 = (await top()) + "|" + (await tag());
await page.keyboard.press("ControlOrMeta+Shift+z"); await page.keyboard.press("ControlOrMeta+Shift+z"); await tagIs(true);
say("撤回", [u1, u2, (await top()) + "|" + (await tag())].join(" "));
/* I 收起 / 放出滑块岛；R 刷新：整屏重建，路线、数据不动 */
const kdHidden = () => page.evaluate(() => ![...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".kd:not(.fade-leave-active)"));   // 后台标签页里退场会停在半路：看还有没有不在退场的
await key("i"); await page.waitForFunction(() => ![...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".kd:not(.fade-leave-active)"), undefined, { timeout: 5000 });
const k1 = await kdHidden(); await key("i");
const k2 = await page.waitForFunction(() => !![...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".kd:not(.fade-leave-active)"), undefined, { timeout: 5000 }).then(() => false, () => true);   // 放出来要等 Vue 画上
say("收起滑块", k1 + "|" + k2);
const st = () => page.evaluate(() => window.__dc.route());
const r0 = JSON.stringify(await st());
await page.evaluate(() => { document.querySelector("#dc-stage .host").__old = 1; });
await key("r");
say("刷新", await page.evaluate(() => !document.querySelector("#dc-stage .host").__old) + "|" + (JSON.stringify(await st()) === r0));
/* 开着抽屉重开页面：路线连浮层一起回来，不崩 */
await page.evaluate(() => window.__dc.nav.sheet("分享"));
await page.goto("__URL__");
await page.waitForFunction(() => window.__dcReady, undefined, { timeout: 10000 });
say("带浮层重开", await page.evaluate(() => window.__dc.route().route.layers.map((l) => l.n).join(",")));
/* 页面关着时改了一档（挑现选以外的那档）：重开就落在那个节点、换上那档 */
const want = (await page.evaluate(() => window.__dc.S.B.nodes["徽章"].pick)) === "r1/1-描边.vue" ? "r1/0-圆点.vue" : "r1/1-描边.vue";
await page.goto("about:blank");
{ const { utimesSync } = await import("node:fs"), t = new Date(); utimesSync("__APP__/n/徽章/" + want, t, t); }
await page.goto("__URL__");
await page.waitForFunction(() => window.__dcReady && window.__dc.route().route.stack.at(-1).n === "首页", undefined, { timeout: 10000 }).catch(() => 0);
say("关着改了重开", await page.evaluate((want) => window.__dc.S.sel + "|" + (window.__dc.S.B.nodes["徽章"].pick === want) + "|" + window.__dc.route().route.stack.at(-1).n, want));
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 热换没刷新)" = true ] && ok "改一档只热换那一档（页面没刷新）" || no "热换：$(val 热换没刷新) $(tail -3 <<<"$OUT")"
[ "$(val 热换后路线)" = '"分享|分享"' ] && ok "热换后抽屉还开着，选中改了的节点" || no "热换后路线：$(val 热换后路线)"
[ "$(val 跳过去)" = '"首页"' ] && ok "左栏点不在屏上的节点：走到它所在的那屏" || no "跳过去：$(val 跳过去)"
[ "$(val 换情况)" = '"别人|别人"' ] && ok "S 换最上面那屏的情况，顶条跟着亮" || no "换情况：$(val 换情况)"
[ "$(val 明暗)" = '"dark"' ] && ok "T：系统 → 亮 → 暗（app 只配一种也能切）" || no "明暗：$(val 明暗)"
[ "$(val 带浮层重开)" = '"分享"' ] && ok "开着抽屉重开页面：浮层跟着回来" || no "带浮层重开：$(val 带浮层重开)"
[ "$(val 关着改了重开)" = '"徽章|true|首页"' ] && ok "页面关着时改了一档：重开落在那档、走到它所在那屏" || no "关着改了重开：$(val 关着改了重开)"
[ "$(val 滑块)" = '"16px|32px"' ] && ok "滑块：默认值落到 --p-*，拉到头只改变量" || no "滑块：$(val 滑块)"
[ "$(val 撤回)" = '"16px|true 16px|false 32px|true"' ] && ok "⌘Z 撤滑块再撤换档，⇧⌘Z 回来" || no "撤回：$(val 撤回)"
[ "$(val 收起滑块)" = '"true|false"' ] && ok "I 收起 / 放出滑块" || no "收起滑块：$(val 收起滑块)"
[ "$(val 刷新)" = '"true|true"' ] && ok "R 刷新：重建画面，路线数据不动" || no "刷新：$(val 刷新)"
[ "$(val 按住B是改前)" = true ] && [ "$(val 松开回来)" = true ] && ok "按住 B 看改前，松开回来" || no "改前：$(val 按住B是改前) $(val 松开回来)"

# ---- 三：两条标注（首页归 A、详情归 B）→ 发送 → 各收各的；首页改版后标注还在原元素 ----
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
const settle = () => page.waitForFunction(() => [...document.querySelectorAll(".host")].every((h) => h.shadowRoot.getAnimations().every((a) => a.playState !== "running")), undefined, { timeout: 5000 });
async function tap(sel) {
  const p = await page.evaluate((sel) => { const el = [...document.querySelector("#dc-stage .host").shadowRoot.querySelectorAll(sel)].filter((e) => !e.closest("[inert]") && e.checkVisibility()).at(-1); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  await page.mouse.click(p[0], p[1], { label: "tap " + sel.slice(0, 20) }); await settle();
}
await page.keyboard.press("Escape"); await settle();
await page.keyboard.press("f");
await tap(".dc-scr h1"); await page.keyboard.type("标题再大一点"); await page.keyboard.press("Enter");
await page.keyboard.press("f");
// 没发的钉点开接着改：框里是原话、描边压在框底下；✕ 删掉
const compText = () => page.evaluate(() => [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelector(".comp textarea")).find(Boolean).value);
const notesNow = () => page.evaluate(() => JSON.parse(localStorage.getItem("dc:/docs/lab/demo/:notes")));
async function tapPin(no) {
  const p = await page.evaluate((no) => { const r = [...document.querySelectorAll(".lab-pin")].find((x) => x.textContent === String(no)).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, no);
  await page.mouse.click(p[0], p[1], { label: "tap pin " + no }); await settle();
}
await tapPin(1);
say("重开原话", await compText());
say("描边在框下", await page.evaluate(() => { const ch = [...document.querySelectorAll("body > *")].find((h) => h.shadowRoot?.querySelector(".comp")), ring = [...document.querySelectorAll("body > div")].find((d) => d.style.zIndex && d.style.borderRadius === "4px"); return +getComputedStyle(ring).zIndex < +getComputedStyle(ch).zIndex && ring.style.display === "block"; }));
await page.keyboard.type("，加粗"); await page.keyboard.press("Enter"); await settle();
say("改后", (await notesNow()).map((n) => n.话).join("|"));
// 参考图：框里 ⌘V 贴一张图、再拖进它的链接（服务按直链取回）；存下以后发出去带本机路径
await tapPin(1);
await page.evaluate(async () => {
  const sr = [...document.querySelectorAll("body > *")].find((h) => h.shadowRoot?.querySelector(".comp")).shadowRoot, t = sr.querySelector(".comp textarea");
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const dt = new DataTransfer(); dt.items.add(new File([png], "a.png", { type: "image/png" }));
  t.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
});
await page.waitForFunction(() => [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelector(".ims img")).find(Boolean), undefined, { timeout: 5000 });
await page.evaluate(() => {
  const sr = [...document.querySelectorAll("body > *")].find((h) => h.shadowRoot?.querySelector(".comp")).shadowRoot, dt = new DataTransfer();
  dt.setData("text/uri-list", new URL(sr.querySelector(".ims img").getAttribute("src"), location.href).href);
  sr.querySelector(".comp").dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, composed: true }));
});
await page.waitForFunction(() => [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelectorAll(".ims img").length).find(Boolean) === 2, undefined, { timeout: 5000 });
await page.keyboard.press("Enter"); await settle();
say("参考", (await notesNow()).filter((n) => n.no === 1).map((n) => n.imgs.map((x) => x.kind + (x.src ? "+链接" : "")).join(",")).join());
await page.keyboard.press("f");
await tap(".dc-scr .cnt"); await page.keyboard.type("临时一条"); await page.keyboard.press("Enter");
await page.keyboard.press("f");
await tapPin(2);
const del = await page.evaluate(() => { const r = [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelector(".comp [data-del]")).find(Boolean).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(del[0], del[1], { label: "delete note 2" }); await settle();
say("删后", (await notesNow()).map((n) => n.no).join(","));
await tap(".go");
await page.keyboard.press("f");
await tap(".dc-scr:last-child h1"); await page.keyboard.type("详情标题换个说法"); await page.keyboard.press("Enter");
await page.keyboard.press("f");
await page.keyboard.press("ControlOrMeta+Enter");
await page.waitForFunction(() => JSON.parse(localStorage.getItem("dc:/docs/lab/demo/:notes") ?? "[]").every((n) => n.state === "sent"), undefined, { timeout: 5000 });
await tap(".back");
say("发出", JSON.parse(await page.evaluate(() => localStorage.getItem("dc:/docs/lab/demo/:notes"))).map((n) => n.节点 + ":" + n.batch).join(","));
// 标注列表点一条：从详情走回标它的首页
await page.evaluate(() => window.__dc.nav.go("详情"));
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).n === "详情", undefined, { timeout: 5000 }); await settle();
await page.evaluate(() => [...document.body.children].find((x) => x.shadowRoot?.querySelector(".tray")).shadowRoot.querySelector('.tray li[data-i="0"]').click());
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).n === "首页", undefined, { timeout: 5000 }).catch(() => 0); await settle();
say("走回", await page.evaluate(() => window.__dc.route().route.stack.map((r) => r.n).join(">")));
await page.waitForFunction(() => [...document.querySelectorAll("body > *")].some((h) => h.shadowRoot?.querySelector(".comp textarea")), undefined, { timeout: 5000 }).catch(() => 0);
say("列表点开", await compText().catch(() => null));
await page.keyboard.press("Escape"); await settle();
// 发过的钉也点开改（不弹原生确认框）：改了话就退回没发
await tapPin(1);
say("发过重开", await compText());
await page.keyboard.type("，再大"); await page.keyboard.press("Enter"); await settle();
say("发过改后", (await notesNow()).filter((n) => n.no === 1).map((n) => n.state + ":" + n.话).join());
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 重开原话)" = '"标题再大一点"' ] && ok "点没发的钉：框里是原话，接着改" || no "重开原话：$(val 重开原话)"
[ "$(val 描边在框下)" = true ] && ok "描边压在写标注的框底下" || no "描边在框下：$(val 描边在框下)"
[ "$(val 改后)" = '"标题再大一点，加粗"' ] && ok "改完 Enter 存回原条" || no "改后：$(val 改后)"
[ "$(val 参考)" = '"img,img+链接"' ] && ok "框里贴图、拖链接都取成参考图" || no "参考：$(val 参考)"
[ "$(val 删后)" = '"1"' ] && ok "框里 ✕ 删掉这条" || no "删后：$(val 删后)"
echo "  发出：$(val 发出)"
[ "$(val 走回)" = '"首页"' ] && ok "点标注列表一条：走回标它的那一屏" || no "走回：$(val 走回)"
[ "$(val 列表点开)" = '"标题再大一点，加粗"' ] && ok "点标注列表一条：就地打开写标注的框接着改" || no "列表点开：$(val 列表点开)"
[ "$(val 发过重开)" = '"标题再大一点，加粗"' ] && ok "点发过的钉：同一个框打开，不弹原生确认" || no "发过重开：$(val 发过重开)"
[ "$(val 发过改后)" = '"open:标题再大一点，加粗，再大"' ] && ok "发过的改了话退回没发" || no "发过改后：$(val 发过改后)"
WA=$("$DC" wait "$FX" demo --session A --max 10) || true
WB=$("$DC" wait "$FX" demo --session B --max 10) || true
grep -q '"节点": "首页"' <<<"$WA" && ! grep -q '"节点": "详情"' <<<"$WA" && ok "会话 A 只收到首页的标注" || no "A 收到：$WA"
grep -q '"节点": "详情"' <<<"$WB" && ! grep -q '"节点": "首页"' <<<"$WB" && ok "会话 B 只收到详情的标注" || no "B 收到：$WB"
grep -q '"图": \[' <<<"$WA" && grep -q '"链接": \[' <<<"$WA" && ok "发出去的标注带参考图本机路径和链接" || no "A 的标注缺参考：$WA"
grep -q '"路线": "首页 → 详情"' <<<"$WB" && grep -q '"快照"' <<<"$WB" && ok "标注带路线和快照" || no "B 的标注缺路线 / 快照"
grep -q '"原文": "你好，小周"' <<<"$WA" && grep -q '"html": "<h1>' <<<"$WA" && grep -q '"档": "R1 · 0 列表"' <<<"$WA" && ok "标注带原文、html 片段、档名" || no "A 的标注缺原文 / html / 档名：$WA"
# 首页改版：标题上面插一行（A 写自己的节点），标注 1 要还在 h1 上
sed -i '' 's|<h1>你好|<p class="hello">早上好</p><h1>你好|' "$APP/n/首页/r1/0-列表.vue"
"$DC" check "$FX" demo n/首页/r1/0-列表.vue >/dev/null && ok "改版后的首页过检查" || no "改版后的首页没过检查"
"$DC" done "$FX" demo --session B >/dev/null
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
await page.waitForFunction(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".hello"), undefined, { timeout: 5000 });
await page.waitForFunction(() => JSON.parse(localStorage.getItem("dc:/docs/lab/demo/:notes")).length === 1, undefined, { timeout: 5000 });
const pin = await page.evaluate(() => {
  const b = [...document.querySelectorAll(".lab-pin")].find((x) => x.textContent === "1");
  if (!b) return "没有钉";
  const h = document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr h1").getBoundingClientRect(), r = b.getBoundingClientRect();
  return b.classList.contains("lost") ? "失位" : r.left >= h.left - 1 && r.left <= h.right + 1 && r.bottom >= h.top - 1 && r.bottom <= h.bottom + 1 ? "在 h1 上" : `偏了：钉尖 ${r.left},${r.bottom} · h1 ${h.left}–${h.right},${h.top}–${h.bottom}`;   // 水滴的尖（左下角）落在点过的地方
});
say("钉", pin);
say("剩下", JSON.parse(await page.evaluate(() => localStorage.getItem("dc:/docs/lab/demo/:notes"))).map((n) => n.节点).join(","));
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 钉)" = '"在 h1 上"' ] && ok "首页上方插了一行，标注 1 还钉在标题上" || no "标注 1：$(val 钉) $(tail -2 <<<"$OUT")"
[ "$(val 剩下)" = '"首页"' ] && ok "B done 后详情那条消失，A 的还在" || no "done 后剩下：$(val 剩下)"

# ---- agent 给徽章开了第二轮：开着的页面选中徽章、换上新一轮第一档 ----
printf '<dc>{ "name": "实心", "thesis": "实心胶囊，最醒目" }</dc>\n<script setup lang="ts">\ndefineProps<{ label: string }>();\n</script>\n<template><em class="solid">{{ label }}</em></template>\n<style>.solid { display: inline-block; padding: 0 var(--sp-2); border-radius: var(--r-pill); background: var(--accent); color: var(--on-accent); font-size: var(--fs-cap); }</style>\n' | "$DC" write "$FX" demo n/徽章/r2/0-实心.vue --session A >/dev/null || no "新一轮写不进去"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
await page.waitForFunction(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr .solid") && [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".fh b")?.textContent === "徽章" && [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".rs .on"), undefined, { timeout: 5000 }).catch(() => 0);   // 左栏换节点淡出再淡入
say("新一轮", await page.evaluate(() => !!document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr .solid") + "|" + [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".fh b").textContent + "|" + [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ch-root")).shadowRoot.querySelector(".rs .on").textContent));
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 新一轮)" = '"true|徽章|R2"' ] && ok "agent 开新一轮：自动选中那个节点、换上新一轮第一档" || no "新一轮：$(val 新一轮)"

# ---- 场景后来加了键：页面重载读回的是旧数据，新键要补上 ----
run_js >/dev/null <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
await page.evaluate(async () => { (await import("/__dc/web/dc.ts")).data.count = 7; });   // 人留下的数据：重载后要原样读回
JS
node -e 'const fs = require("fs"), f = process.argv[1]; fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll("count:", "tags: [\"a\"], count:"));' "$APP/scenarios.ts"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
for (let i = 0; i < 3; i++) if (await page.waitForFunction(() => window.__dcReady && window.__dc.route().data.tags, undefined, { timeout: 6000 }).then(() => 1, () => 0)) break;   // 页面正在重载时这一句会断，再等
say("补键", await page.evaluate(() => window.__dc.route().data.tags ?? null));
say("旧数据还在", await page.evaluate(() => window.__dc.route().data.count === 7));
await page.evaluate(async () => { (await import("/__dc/web/dc.ts")).data.count = 101; });   // 下面那档只在这个状态才抛
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 补键)" = '["a"]' ] && [ "$(val 旧数据还在)" = true ] && ok "场景加了键：留着的旧数据补上新键，别的不动" || no "补键：$(val 补键) 旧数据还在：$(val 旧数据还在)"

# ---- 页面上跑出来的错回报：写了一档，样本下都画得出（过检查），只在页面此刻的数据下才抛 → 挂着的 wait 被叫醒；改好红框自己重试；没人挂着时抛的留到 tree / 下一次 wait ----
breakHome() { node -e 'const fs = require("fs"), f = process.argv[1]; fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("<h1>", "<p v-if=\"data.count > 100\">{{ data.nope.x }}</p><h1>"));' "$APP/n/首页/r1/0-列表.vue"; }
homeIs() { run_js <<JS
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const st = () => { const r = document.querySelector("#dc-stage .host").shadowRoot; return r.querySelector(".dc-err") ? "红框：" + r.querySelector(".dc-err").textContent : r.querySelector(".dc-scr h1") ? "好的" : "空"; };
await page.waitForFunction((want) => { const r = document.querySelector("#dc-stage .host").shadowRoot; return want === "红框" ? !!r.querySelector(".dc-err") : !r.querySelector(".dc-err") && !!r.querySelector(".dc-scr h1"); }, "$1", { timeout: 8000 }).catch(() => 0);
console.log("@首页=" + JSON.stringify(await page.evaluate(st)));
JS
}
cp "$APP/n/首页/r1/0-列表.vue" /tmp/dc-stage-home-ok.bak
"$DC" wait "$FX" demo --session C --max 30 >/tmp/dc-stage-wait.out 2>&1 &
WPID=$!
run_js >/dev/null <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const on = await page.evaluate(async () => { for (let i = 0; i < 150; i++) { if ((await (await fetch("/__dc/ping")).json()).waiters) return true; await new Promise((r) => setTimeout(r, 100)); } return false; });
if (!on) throw new Error("wait 没挂上");
JS
breakHome
OUT=$(homeIs 红框)
grep -q "渲染抛了" <<<"$(val 首页)" && ok "点到那个状态才抛的档：首页那一块显示错在哪" || no "首页：$(val 首页)"
wait $WPID || true
WC=$(cat /tmp/dc-stage-wait.out)
grep -q '"有错"' <<<"$WC" && grep -q '"n/首页/r1/0-列表.vue"' <<<"$WC" && grep -q "页面上抛了.*首页.*reading 'x'" <<<"$WC" && ok "页面上抛的错叫醒挂着的 wait：带文件、路线、原话" || no "wait 收到：$WC"
cp /tmp/dc-stage-home-ok.bak "$APP/n/首页/r1/0-列表.vue"
OUT=$(homeIs 好的)
[ "$(val 首页)" = '"好的"' ] && ok "改好那个文件：红框自己重试，画面回来" || no "改好后：$(val 首页)"
breakHome
OUT=$(homeIs 红框)
grep -q "✗ n/首页/r1/0-列表.vue：页面上抛了" <<<"$("$DC" tree "$FX" demo)" && ok "没人挂着时抛的：tree 列出" || no "tree 没列页面报错（$(val 首页)）"
WC=$("$DC" wait "$FX" demo --session C --max 10) || true
grep -q "页面上抛了.*reading 'x'" <<<"$WC" && ok "下一次 wait 一挂就拿到" || no "下一次 wait：$WC"

[ $FAIL = 0 ] && echo PASS || { echo FAIL; exit 1; }
