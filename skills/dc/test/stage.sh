#!/usr/bin/env bash
# 干什么：完整稿验收（ADR 0001 P3）——在 test/fixture 的演示 app 上：一个地址从首页走到详情、拉抽屉、返回；抽屉开着时换嵌着的模块的档，路线、app 数据、别的节点的草稿都不动；
#        改一档只热换那一档（页面不刷新）、按住 B 看改前；两个假会话各认领一个节点，标注各自只收到自己的；回话后那批标注消失；标注在节点改版后还落在原元素上；
#        写入检查拦下裸色值、不存在的变量、import、手写抽屉（不落盘）。全对才 PASS。
# 怎么跑：skills/dc/test/stage.sh → 末行 PASS / FAIL（退出码 0 / 1）。需要什么：node 18+、ego-browser（ego-lite 开着）；起 / 关 fixture 的服务，只碰这个 app 的本机存储，跑完把改过的档文件还原。
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
FX="$DIR/fixture" APP="$DIR/fixture/docs/lab/demo" DC="$DIR/../dc"
SPACE=dc-stage-test
cp "$APP/n/分享/r1/0-三项.js" /tmp/dc-stage-share.bak; cp "$APP/n/首页/r1/0-列表.js" /tmp/dc-stage-home.bak
restore() {
  cp /tmp/dc-stage-share.bak "$APP/n/分享/r1/0-三项.js"; cp /tmp/dc-stage-home.bak "$APP/n/首页/r1/0-列表.js"
  rm -f "$APP/n/徽章/r1/9-"*.js
  "$DIR/../lab.sh" "$FX" stop >/dev/null
  rm -f "$HOME"/.local/state/dc-lab/lab-fixture-*.d/picks.json
  ego-browser nodejs <<<"await (await taskSpace(\"$SPACE\")).finish({ keep: [] })" >/dev/null
}
trap restore EXIT
"$DIR/../lab.sh" "$FX" stop >/dev/null 2>&1 || true
rm -f "$HOME"/.local/state/dc-lab/lab-fixture-*.d/picks.json   # 现选从头来（只是 fixture 的）
URL="$("$DIR/../lab.sh" "$FX" 2>/dev/null | tail -1)/docs/lab/demo/"
FAIL=0
ok() { echo "✓ $1"; }
no() { echo "✗ $1"; FAIL=1; }

# ---- 写入检查：这几种都不该落盘 ----
for c in '裸色值|.a { color: #ff0000; }|<i class="a"></i>' '不存在的变量|.a { color: var(--nope); }|<i class="a"></i>' '手写抽屉|.drawer { position: absolute; inset: 0; background: var(--scrim); }|<div class="drawer"></div>'; do
  IFS='|' read -r what css html <<<"$c"
  if printf 'export default { name: "坏", thesis: "t", css: `%s`, render: () => `%s` };' "$css" "$html" | "$DC" write "$FX" demo n/徽章/r1/9-坏.js >/dev/null 2>&1 || [ -e "$APP/n/徽章/r1/9-坏.js" ]; then no "检查没拦下：$what"; else ok "检查拦下：$what"; fi
done
if printf 'import x from "y";\nexport default { name: "坏", render: () => "" };' | "$DC" write "$FX" demo n/徽章/r1/9-坏.js >/dev/null 2>&1; then no "检查没拦下：import"; else ok "检查拦下：import"; fi

# ---- 认领：A 首页、B 详情；B 写首页被拒 ----
"$DC" claim "$FX" demo 首页 --session A >/dev/null && "$DC" claim "$FX" demo 详情 --session B >/dev/null
if "$DC" write "$FX" demo n/首页/r1/0-列表.js --session B < "$APP/n/首页/r1/0-列表.js" >/dev/null 2>&1; then no "B 写了 A 认领的首页"; else ok "B 写 A 的节点被拒"; fi

run_js() { local o; o=$(sed -e "s|__URL__|$URL|" -e "s|__SPACE__|$SPACE|" | ego-browser nodejs 2>&1) || { echo "$o" >&2; return 1; }; echo "$o"; }   # 浏览器那段挂了要把报错吐出来

# ---- 一：走一遍、抽屉开着换模块的档、打两条标注 ----
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await page.goto("__URL__");
await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith("dc:/docs/lab/demo/")).forEach((k) => localStorage.removeItem(k)); sessionStorage.clear(); });
await page.reload();
await page.waitForFunction(() => window.__dcReady, undefined, { timeout: 10000 });
const R = () => `document.querySelector("#dc-stage .host").shadowRoot`;
const settle = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running") && [...document.querySelectorAll(".host")].every((h) => h.shadowRoot.getAnimations().every((a) => a.playState !== "running")), undefined, { timeout: 5000 });
async function tap(sel, chromeSel) {
  const p = await page.evaluate(({ sel, chromeSel }) => {
    const root = chromeSel ? [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ins")).shadowRoot : document.querySelector("#dc-stage .host").shadowRoot;
    const el = [...root.querySelectorAll(sel)].filter((e) => !e.closest("[inert]") && e.checkVisibility()).at(-1);
    if (!el) return null;
    const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
  }, { sel, chromeSel });
  if (!p) throw new Error("找不到 " + sel);
  await page.mouse.click(p[0], p[1], { label: "tap " + sel.slice(0, 20) });
  await settle();
}
const st = () => page.evaluate(() => window.__dc.route());
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
await tap('[data-act="inc"]'); await tap('[data-act="inc"]');
await tap('[data-go="详情"]');
say("详情显示", await page.evaluate(() => [...document.querySelector("#dc-stage .host").shadowRoot.querySelectorAll(".dc-scr")].at(-1).textContent.includes("点了 2 次")));
await tap('.dc-scr [data-sheet="分享"]');
say("详情上的抽屉", JSON.stringify((await st()).route.layers.map((l) => l.n)) + "|" + (await st()).route.stack.length);
await tap(".cancel"); await tap('[data-back]');
say("回到首页", (await st()).route.stack.map((r) => r.n).join(">") + "|" + (await st()).route.layers.length);
/* 草稿、+1、拉抽屉，然后在左栏换徽章的档 */
await tap("input"); await page.keyboard.type("草稿");
await tap('[data-act="inc"]');
await tap('[data-sheet="分享"]');
await tap('.crumb', true);
await tap('.pi[data-n="徽章"]', true);
await tap('.vi[data-v="r1/1-描边.js"]', true);
const s2 = await st();
say("换档后路线", s2.route.stack.map((r) => r.n).join(">") + "|" + s2.route.layers.map((l) => l.n).join(","));
say("换档后数据", s2.data.count);
say("换档后草稿", await page.evaluate(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector("input").value));
say("徽章换成描边", await page.evaluate(() => !!document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-scr .tag")));
await page.evaluate(() => { window.__marker = 1; });
JS
)
echo "$OUT" | grep -v '^@' | grep -v '^\s*$' | head -5 || true
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 详情显示)" = true ] && ok "一个地址：+1 两次后推到详情，数据跟着" || no "详情没带上数据：$(val 详情显示)"
[ "$(val 详情上的抽屉)" = '"[\"分享\"]|2"' ] && ok "详情上拉起抽屉（栈深 2）" || no "详情上的抽屉：$(val 详情上的抽屉)"
[ "$(val 回到首页)" = '"首页|0"' ] && ok "关抽屉、返回回到首页" || no "返回：$(val 回到首页)"
[ "$(val 换档后路线)" = '"首页|分享"' ] && ok "抽屉开着换模块的档：路线不动" || no "换档后路线：$(val 换档后路线)"
[ "$(val 换档后数据)" = 3 ] && ok "换档：app 数据不动（count 3）" || no "换档后数据：$(val 换档后数据)"
[ "$(val 换档后草稿)" = '"草稿"' ] && ok "换档：别的节点的草稿不动" || no "换档后草稿：$(val 换档后草稿)"
[ "$(val 徽章换成描边)" = true ] && ok "徽章换成描边档" || no "徽章没换：$(val 徽章换成描边)"

# ---- 二：热换（抽屉开着改分享那一档）、按住 B 看改前 ----
sed -i '' 's/底下取消/底下取消（新）/; s/<span>\${t}<\/span>/<span>去 ${t}<\/span>/' "$APP/n/分享/r1/0-三项.js"
OUT=$(run_js <<'JS'
const task = await taskSpace("__SPACE__"), page = task.page("p1");
const say = (k, v) => console.log(`@${k}=${JSON.stringify(v)}`);
const txt = () => page.evaluate(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-panel").textContent);
await page.waitForFunction(() => document.querySelector("#dc-stage .host").shadowRoot.querySelector(".dc-panel")?.textContent.includes("去 微博"), undefined, { timeout: 5000 });
say("热换没刷新", await page.evaluate(() => window.__marker === 1));
say("热换后路线", await page.evaluate(() => window.__dc.route().route.layers.map((l) => l.n).join(",")));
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
await page.evaluate(() => [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ins")).shadowRoot.querySelector(".crumb").click());
await page.waitForFunction(() => !([...document.body.children].find((x) => x.shadowRoot?.querySelector(".ins")).shadowRoot.querySelector(".mn").hidden), undefined, { timeout: 5000 });
const jp = await page.evaluate(() => { const r = [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ins")).shadowRoot.querySelector('.pi[data-n="徽章"]').getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; });
await page.mouse.click(jp.x, jp.y, { label: "pick off-screen node" });
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).n === "首页", undefined, { timeout: 5000 }).catch(() => 0);
say("跳过去", await page.evaluate(() => window.__dc.route().route.stack.map((r) => r.n).join(">")));
/* 顶条的情况：在详情按 S 换成第二个样本；T 两下：系统 → 亮 → 暗 */
await page.evaluate(() => window.__dc.nav.go("详情"));
await page.waitForFunction(() => window.__dc.route().route.stack.at(-1).n === "详情", undefined, { timeout: 5000 });
const key = (k) => page.evaluate((k) => dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })), k);
await key("s");
say("换情况", await page.evaluate(() => window.__dc.route().route.stack.at(-1).p.from + "|" + [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ins")).shadowRoot.querySelector(".sit .on")?.textContent));
await key("t"); await key("t");
say("明暗", await page.evaluate(() => document.documentElement.dataset.theme));
await key("t");   // 回到系统，后面的步骤照原样
await page.evaluate(() => window.__dc.nav.back());
await page.waitForFunction(() => window.__dc.route().route.stack.length === 1 && [...document.querySelectorAll(".host")].every((h) => h.shadowRoot.getAnimations().every((a) => a.playState !== "running")), undefined, { timeout: 5000 });
/* 右列的滑块：首页的「边距」默认 16px；点轨道最右 → 32px，只改变量 */
const top = () => page.evaluate(() => [...document.querySelector("#dc-stage .host").shadowRoot.querySelectorAll(".dc-scr")].at(-1).style.getPropertyValue("--p-pad"));
const pad0 = await top();
const kp = await page.evaluate(() => { const r = [...document.body.children].find((x) => x.shadowRoot?.querySelector(".ins")).shadowRoot.querySelector('.kn[data-k="pad"] .tr').getBoundingClientRect(); return { x: r.right - 3, y: r.y + r.height / 2 }; });
await page.mouse.click(kp.x, kp.y, { label: "slider to max" });
say("滑块", pad0 + "|" + (await top()));
/* 开着抽屉重开页面：路线连浮层一起回来，不崩 */
await page.evaluate(() => window.__dc.nav.sheet("分享"));
await page.goto("__URL__");
await page.waitForFunction(() => window.__dcReady, undefined, { timeout: 10000 });
say("带浮层重开", await page.evaluate(() => window.__dc.route().route.layers.map((l) => l.n).join(",")));
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 热换没刷新)" = true ] && ok "改一档只热换那一档（页面没刷新）" || no "热换：$(val 热换没刷新) $(tail -3 <<<"$OUT")"
[ "$(val 热换后路线)" = '"分享"' ] && ok "热换后抽屉还开着" || no "热换后路线：$(val 热换后路线)"
[ "$(val 跳过去)" = '"首页"' ] && ok "左栏点不在屏上的节点：走到它所在的那屏" || no "跳过去：$(val 跳过去)"
[ "$(val 换情况)" = '"别人|别人"' ] && ok "S 换最上面那屏的情况，顶条跟着亮" || no "换情况：$(val 换情况)"
[ "$(val 明暗)" = '"dark"' ] && ok "T：系统 → 亮 → 暗（app 只配一种也能切）" || no "明暗：$(val 明暗)"
[ "$(val 带浮层重开)" = '"分享"' ] && ok "开着抽屉重开页面：浮层跟着回来" || no "带浮层重开：$(val 带浮层重开)"
[ "$(val 滑块)" = '"16px|32px"' ] && ok "滑块：默认值落到 --p-*，拉到头只改变量" || no "滑块：$(val 滑块)"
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
const notesNow = () => page.evaluate(() => JSON.parse(localStorage.getItem("dc:/docs/lab/demo/:notes")));
async function tapPin(no) {
  const p = await page.evaluate((no) => { const r = [...document.querySelectorAll(".lab-pin")].find((x) => x.textContent === String(no)).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, no);
  await page.mouse.click(p[0], p[1], { label: "tap pin " + no }); await settle();
}
await tapPin(1);
say("重开原话", await page.evaluate(() => [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelector(".comp textarea")).find(Boolean).value));
say("描边在框下", await page.evaluate(() => { const ch = [...document.querySelectorAll("body > *")].find((h) => h.shadowRoot?.querySelector(".comp")), ring = [...document.querySelectorAll("body > div")].find((d) => d.style.zIndex && d.style.borderRadius === "4px"); return +getComputedStyle(ring).zIndex < +getComputedStyle(ch).zIndex && ring.style.display === "block"; }));
await page.keyboard.type("，加粗"); await page.keyboard.press("Enter"); await settle();
say("改后", (await notesNow()).map((n) => n.话).join("|"));
await page.keyboard.press("f");
await tap(".dc-scr .cnt"); await page.keyboard.type("临时一条"); await page.keyboard.press("Enter");
await page.keyboard.press("f");
await tapPin(2);
const del = await page.evaluate(() => { const r = [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelector(".comp [data-del]")).find(Boolean).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(del[0], del[1], { label: "delete note 2" }); await settle();
say("删后", (await notesNow()).map((n) => n.no).join(","));
await tap('[data-go="详情"]');
await page.keyboard.press("f");
await tap(".dc-scr:last-child h1"); await page.keyboard.type("详情标题换个说法"); await page.keyboard.press("Enter");
await page.keyboard.press("f");
await page.keyboard.press("ControlOrMeta+Enter");
await page.waitForFunction(() => JSON.parse(localStorage.getItem("dc:/docs/lab/demo/:notes") ?? "[]").every((n) => n.state === "sent"), undefined, { timeout: 5000 });
await tap("[data-back]");
say("发出", JSON.parse(await page.evaluate(() => localStorage.getItem("dc:/docs/lab/demo/:notes"))).map((n) => n.节点 + ":" + n.batch).join(","));
// 发过的钉也点开改（不弹原生确认框）：改了话就退回没发
await tapPin(1);
say("发过重开", await page.evaluate(() => [...document.querySelectorAll("body > *")].map((h) => h.shadowRoot?.querySelector(".comp textarea")).find(Boolean).value));
await page.keyboard.type("，再大"); await page.keyboard.press("Enter"); await settle();
say("发过改后", (await notesNow()).filter((n) => n.no === 1).map((n) => n.state + ":" + n.话).join());
JS
)
val() { grep "^@$1=" <<<"$OUT" | head -1 | cut -d= -f2-; }
[ "$(val 重开原话)" = '"标题再大一点"' ] && ok "点没发的钉：框里是原话，接着改" || no "重开原话：$(val 重开原话)"
[ "$(val 描边在框下)" = true ] && ok "描边压在写标注的框底下" || no "描边在框下：$(val 描边在框下)"
[ "$(val 改后)" = '"标题再大一点，加粗"' ] && ok "改完 Enter 存回原条" || no "改后：$(val 改后)"
[ "$(val 删后)" = '"1"' ] && ok "框里 ✕ 删掉这条" || no "删后：$(val 删后)"
echo "  发出：$(val 发出)"
[ "$(val 发过重开)" = '"标题再大一点，加粗"' ] && ok "点发过的钉：同一个框打开，不弹原生确认" || no "发过重开：$(val 发过重开)"
[ "$(val 发过改后)" = '"open:标题再大一点，加粗，再大"' ] && ok "发过的改了话退回没发" || no "发过改后：$(val 发过改后)"
WA=$("$DC" wait "$FX" demo --session A --max 10) || true
WB=$("$DC" wait "$FX" demo --session B --max 10) || true
grep -q '"节点": "首页"' <<<"$WA" && ! grep -q '"节点": "详情"' <<<"$WA" && ok "会话 A 只收到首页的标注" || no "A 收到：$WA"
grep -q '"节点": "详情"' <<<"$WB" && ! grep -q '"节点": "首页"' <<<"$WB" && ok "会话 B 只收到详情的标注" || no "B 收到：$WB"
grep -q '"路线": "首页 → 详情"' <<<"$WB" && grep -q '"快照"' <<<"$WB" && ok "标注带路线和快照" || no "B 的标注缺路线 / 快照"
# 首页改版：标题上面插一行（A 写自己的节点），标注 1 要还在 h1 上
sed -i '' 's|<h1>你好|<p class="hello">早上好</p><h1>你好|' "$APP/n/首页/r1/0-列表.js"
"$DC" check "$FX" demo n/首页/r1/0-列表.js >/dev/null && ok "改版后的首页过检查" || no "改版后的首页没过检查"
"$DC" say "$FX" demo --session B "详情标题改好了" >/dev/null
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
[ "$(val 剩下)" = '"首页"' ] && ok "B 回话后详情那条消失，A 的还在" || no "回话后剩下：$(val 剩下)"

[ $FAIL = 0 ] && echo PASS || { echo FAIL; exit 1; }
