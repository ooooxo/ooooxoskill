#!/usr/bin/env bash
# 干什么：标注锚点验收——在 test/fixture 的「锚点」app 上打 8 条标注（整行按钮里的小字、列表行、行里重复的「删除」、弹出菜单项、嵌块、抽屉里的小图标），
#        再换场景重开（原样 · 上方插一行 · 删掉一行），逐条核对钉落在哪：该在的落在原元素上、被删的报失位、所在菜单 / 抽屉没开的藏起来。落错 0 次、全对才 PASS。
# 怎么跑：skills/dc/test/anchor.sh → 末行 PASS / FAIL（退出码 0 / 1）。需要什么：node 23.6+、ego-browser（ego-lite 开着）；起 / 关 fixture 的服务，只碰这个 app 的本机存储。
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
URL="$("$DIR/../lab.sh" "$DIR/fixture" 2>/dev/null | tail -1)/docs/lab/anchor/"
SPACE=dc-anchor-test
trap '"$DIR/../lab.sh" "$DIR/fixture" stop >/dev/null; ego-browser nodejs <<<"await (await taskSpace(\"$SPACE\")).finish({ keep: [] })" >/dev/null' EXIT

OUT=$(sed -e "s|__URL__|$URL|" -e "s|__SPACE__|$SPACE|" <<'JS' | ego-browser nodejs 2>&1
const task = await taskSpace("__SPACE__"), page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });

/* 按名字找测试要点的元素（只给测试用：用文字和类名找，锚点本身不知道这些名字） */
const FIND = `(key) => {
  const R = document.querySelector("#dc-stage .host").shadowRoot, vis = (el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest("[inert]");
  const li = (t) => [...R.querySelectorAll("li")].find((l) => l.querySelector(".nm")?.textContent === t);
  const top = (sel) => [...R.querySelectorAll(sel)].filter(vis).at(-1);
  return {
    hint: () => R.querySelector("button.row small.hint"),
    banana: () => li("香蕉")?.querySelector(".nm"), bananaDel: () => li("香蕉")?.querySelector(".del"),
    cherry: () => li("樱桃")?.querySelector(".nm"), cherryDel: () => li("樱桃")?.querySelector(".del"),
    more: () => R.querySelector("button.more"),
    pin: () => [...R.querySelectorAll(".menu button")].find((b) => b.textContent === "置顶"),
    badge: () => top(".dc-scr")?.querySelector(".badge b"),
    go: () => top(".dc-scr .go"), share: () => top(".dc-scr .share"),
    weibo: () => top(".dc-sheet .dc-panel")?.querySelectorAll(".opt")[1]?.querySelector("svg"),
  }[key]();
}`;
const settle = () => page.waitForFunction(() => [...document.querySelectorAll(".host")].every((h) => !h.shadowRoot.getAnimations().some((a) => a.playState === "running")), undefined, { timeout: 5000 });
const ready = () => page.waitForFunction(() => window.__dcReady, undefined, { timeout: 10000 });
async function click(key) {
  const p = await page.evaluate(({ src, key }) => { const el = new Function("return " + src)()(key); if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, { src: FIND, key });
  if (!p) throw new Error("找不到 " + key + "：" + await page.evaluate(() => JSON.stringify({ route: window.__dc.route().route, noting: window.__dc.S.noting, comp: !!window.__dc.S.comp })));
  await page.mouse.click(p[0], p[1], { label: "click " + key });
  await settle();
}
async function noting(on) { if ((await page.evaluate(() => window.__dc.S.noting)) !== on) await page.keyboard.press("f"); }
async function note(key, text) { await click(key); await page.keyboard.type(text); await page.keyboard.press("Enter"); await settle(); }
async function at(n) { await page.evaluate((n) => window.__dc.nav.tab(n), n); await page.waitForFunction((n) => window.__dc.route().route.stack.at(-1).n === n, n, { timeout: 5000 }); await settle(); }
async function reopen(sc) {
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("__URL__?sc=" + encodeURIComponent(sc)); await ready(); await settle();
}

const res = [];
/* 一条标注此刻：ok（钉在）· lost（失位）· away（没钉）；ok 时悬停它，描出来的框要和期望元素一模一样 */
async function check(stage, no, key, want) {
  const r = await page.evaluate(({ src, no, key }) => {
    const pin = [...document.querySelectorAll(".lab-pin")].find((b) => b.textContent === String(no));
    if (!pin) return { got: "away" };
    pin.dispatchEvent(new PointerEvent("pointerenter"));
    const ring = [...document.querySelectorAll("body > div")].find((d) => d.style.zIndex === "38"), got = pin.classList.contains("lost") ? "lost" : "ok";
    let right = null;
    if (got === "ok") {
      const el = new Function("return " + src)()(key), a = ring.style.display === "block" ? ring.getBoundingClientRect() : null, b = el?.getBoundingClientRect();
      right = !!(a && b && ["x", "y", "width", "height"].every((k) => Math.abs(a[k] - b[k]) < 1));
    }
    pin.dispatchEvent(new PointerEvent("pointerleave"));
    return { got, right };
  }, { src: FIND, no, key });
  const wrong = r.got === "ok" && (want !== "ok" || !r.right);
  res.push({ stage, no, key, want, ...r, pass: r.got === want && !wrong, wrong });
}

await page.goto("__URL__?at=清单"); await ready();   // 带 at= 不落点；等引擎起来（关页时记下时刻），清空后重开才不会把旧改动当成没看过
await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith("dc:/docs/lab/anchor/")).forEach((k) => localStorage.removeItem(k)); sessionStorage.clear(); });
await reopen("原样");

/* 打标注：清单 1–6（6 在弹出菜单里），流程 7–8（8 在首页拉起的抽屉里） */
await noting(true);
await note("hint", "小字再浅一点"); await note("banana", "香蕉加粗"); await note("bananaDel", "香蕉这行的删除改红");
await note("cherry", "樱桃换图标"); await note("cherryDel", "樱桃这行的删除去掉");
await noting(false); await click("more"); await noting(true);
await note("pin", "置顶换个说法");
await noting(false); await page.keyboard.press("Escape"); await settle();
await at("首页");
await noting(true); await note("badge", "徽章换色");
await noting(false); await click("share"); await noting(true);
await note("weibo", "微博图标太小");
await noting(false);

const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("dc:/docs/lab/anchor/:notes")));
const by = (no) => saved.find((n) => n.no === no);
const facts = {
  "8 记在抽屉边界里": by(8)?.a?.b?.map((x) => x.id).join(" › ") === "抽屉:分享",
  "8 带路线": by(8)?.rt?.route.layers?.[0]?.n === "分享" && by(8)?.rt?.route.stack?.[0]?.n === "首页",
  "7 记在首页里的嵌块": by(7)?.a?.b?.map((x) => x.id).join(" › ") === "画面:首页 › 嵌:徽章",
  "6 记在弹出边界里": by(6)?.a?.b?.[0]?.id === "弹出:菜单",
  "1 取到小字本身": by(1)?.a?.tag === "SMALL",
  "2 带原文": by(2)?.原文 === "香蕉",
};

for (const [stage, sc] of [["重开", "原样"], ["上方插一行", "插一行"], ["删掉樱桃那行", "删一行"]]) {
  await reopen(sc);
  const gone = sc === "删一行" ? "lost" : "ok";
  await at("清单");
  for (const [no, key, want] of [[1, "hint", "ok"], [2, "banana", "ok"], [3, "bananaDel", "ok"], [4, "cherry", gone], [5, "cherryDel", gone], [6, "pin", "away"]]) await check(stage, no, key, want);
  await click("more"); await check(stage, 6, "pin", "ok"); await page.keyboard.press("Escape"); await settle();
  await at("首页");
  await check(stage, 7, "badge", "ok"); await check(stage, 8, "weibo", "away");
  await click("go"); await click("share"); await check(stage + "·栈深 2", 8, "weibo", "ok");
}

for (const r of res.filter((x) => !x.pass)) console.log(`✗ ${r.stage} #${r.no} ${r.key}：要 ${r.want}，得 ${r.got}${r.wrong ? "（落错元素）" : ""}`);
for (const [k, v] of Object.entries(facts)) if (!v) console.log("✗ " + k);
const wrong = res.filter((x) => x.wrong).length, bad = res.filter((x) => !x.pass).length + Object.values(facts).filter((v) => !v).length;
console.log(`核对 ${res.length} 次 · 落错 ${wrong} · 不对 ${bad}`);
console.log(bad ? "FAIL" : "PASS");
JS
) || true
echo "$OUT"
grep -qx PASS <<<"$OUT"
