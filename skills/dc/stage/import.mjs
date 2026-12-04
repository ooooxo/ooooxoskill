// 干什么：把旧对照页里现选的档导成完整稿节点的第 0 档（ADR 0001 P3d）——在 Node 里载入旧页、按每个样本画一遍，存成静态快照（legacy: true）；
//        样式里和 token 同值的裸色值换成 var(--角色)，换不了的照留（检查里记成警告）。嵌着的别的界面：也导了的换成 use(节点)，没导的留空。
// 怎么跑：node import.mjs <项目根> <旧页.html> <app> '<界面>=R<轮>·<档>[=><节点>]' … [--live] [--round]   （dc import 同参数）。app 目录没有 app.json 就建一个（起点 = 第一个节点；tokens 要先有）。
//        --live：用 ego 开旧页截图模式、取画好以后的 DOM（卡片堆这类挂上以后才由 JS 摆的内容，Node 里画不出来）。
//        --round：那一轮的档全导（r1/<旧序>-<名>.js，旧页第 0 档仍是现状），给的档记成 node.json 的 pick（服务里没人选过时就选它）；不给只导那一档、成第 0 档。
// 需要什么：Node 18+（--live 还要 ego-browser 与对照版服务）。只读旧页、只写 docs/lab/<app>/n/<节点>/（已有第 0 档就覆盖）。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const LIVE = process.argv.includes("--live"), ROUND = process.argv.includes("--round");
const [root, page, app, ...maps] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!maps.length) throw new Error("用法：import.mjs <项目根> <旧页.html> <app> '<界面>=R<轮>·<档>[=><节点>]' …");
const src = path.join(root, "docs/lab", path.basename(page));
const dir = path.join(root, "docs/lab", app);

/* 旧台子的图标与零件命名：从 lab.js 原样取，画出来和页面上一样 */
const lab = fs.readFileSync(path.join(DIR, "../lab.js"), "utf8");
const helpers = lab.slice(lab.indexOf("const ICON = {"), lab.indexOf("\n", lab.indexOf("const part = ")));
const html = fs.readFileSync(src, "utf8");
const mod = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
let cfg = null;
const sb = { console, structuredClone, Math, JSON, Date, Intl, URLSearchParams, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
  localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: true, addEventListener() {} }),
  document: { documentElement: { dataset: {} }, querySelector: () => null, addEventListener() {} }, addEventListener() {}, location: { search: "" }, HTMLElement: class {}, customElements: { define() {}, get() {} } };
sb.window = sb; sb.globalThis = sb;
vm.runInNewContext(`${helpers}\nObject.assign(globalThis, { ICON, ic, pa, part, labStart: (c) => { globalThis.__cfg = c; } });`, sb);
await vm.runInNewContext(`(async () => {${mod}\n})()`, sb, { timeout: 10_000, filename: src });
cfg = sb.__cfg;
if (!cfg) throw new Error(`${page} 没调 labStart`);
const PAGES = cfg.PAGES ?? [{ name: cfg.TOPIC, specs: cfg.SPECS, rounds: cfg.ROUNDS }];

/* token 里一个颜色一个角色：裸值同值就换 */
const want = maps.map((m) => { const [ui, rv, node] = m.split(/=>?/); const [r, v] = rv.replace(/^R/, "").split("·").map((x) => +x.trim()); return { ui, r, v, node: node ?? ui }; });
const nodeOf = Object.fromEntries(want.map((w) => [w.ui, w.node]));
let A = fs.existsSync(path.join(dir, "app.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "app.json"), "utf8")) : null;
if (!A) {
  const tok = ["docs/lab/tokens.css", path.join("docs/lab", app, "tokens.css")].find((f) => fs.existsSync(path.join(root, f)));
  if (!tok) throw new Error(`先写 token：${root}/docs/lab/tokens.css（照真主题，角色名用 skills/dc/Token.css 那张表）`);
  const p0 = PAGES.find((p) => p.name === want[0].ui), tile = p0.rounds[want[0].r - 1].tile ?? { w: 390, h: 844 };
  A = { name: app, start: want[0].node, device: { w: tile.w, h: tile.h }, themes: /\[data-theme="light"\]/.test(fs.readFileSync(path.join(root, tok), "utf8")) ? ["dark", "light"] : ["dark"], tokens: "/" + tok, target: fs.existsSync(path.join(root, "pubspec.yaml")) ? "flutter" : "web" };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "app.json"), JSON.stringify(A, null, 2) + "\n");
  if (!fs.existsSync(path.join(dir, "scenarios.js"))) fs.writeFileSync(path.join(dir, "scenarios.js"), `// app 数据：形状照项目真 schema，值一律造\nexport default [\n  { from: "默认", data: {} },\n];\n`);
}
const tokens = fs.readFileSync(path.join(root, A.tokens.replace(/^\//, "")), "utf8");
const norm = (c) => { c = c.toLowerCase(); if (/^#[0-9a-f]{3}$/.test(c)) c = "#" + [...c.slice(1)].map((x) => x + x).join(""); if (/^#[0-9a-f]{8}$/.test(c) && c.endsWith("ff")) c = c.slice(0, 7); return c; };
const roleOf = new Map();
for (const m of tokens.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) if (!roleOf.has(norm(m[2]))) roleOf.set(norm(m[2]), m[1]);
let swapped = 0, left = 0;
const tokenize = (css) => css.replace(/#[0-9a-fA-F]{3,8}\b/g, (c) => { const r = roleOf.get(norm(c)); if (r) { swapped++; return `var(${r})`; } left++; return c; });
/* 旧台子的根 .root、交互稿的屏 .fl-scr、:host → 新引擎里这个节点的边界 :scope */
const rescope = (css) => css.replace(/:host\b/g, ":scope").replace(/\.root\b/g, ":scope").replace(/\.fl-scr\b/g, ":scope");
const tpl = (s) => "`" + s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${") + "`";

/* --live：旧页截图模式逐个样本开、等动画停、取这一格的 DOM（交互稿取最上面那屏）；嵌着的、也导了的界面换成 use 记号 */
function grab(w, p, vs) {
  const base = spawnSync(path.join(DIR, "../lab.sh"), [root], { encoding: "utf8" }).stdout.trim().split("\n").at(-1);
  const urls = vs.flatMap((v) => p.specs.map((sp) => [v, sp.from, `${PAGES.indexOf(p)}.${w.r - 1}.${v}`, `${base}/docs/lab/${path.basename(page)}?shot&bare&w=one&g=${PAGES.indexOf(p)}&r=${w.r}&v=${v}&s=${encodeURIComponent(sp.from)}`]));
  const js = `const task = await taskSpace("dc-import"), page = task.page("p1"), out = {};
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
for (const [v, k, vk, u] of ${JSON.stringify(urls)}) {
  await page.goto(u);
  const H = '.host[data-vk="' + vk + '"]';
  await page.waitForFunction((H) => document.querySelector(H)?.shadowRoot?.querySelector(".root")?.childElementCount, H, { timeout: 15000 });
  await page.waitForFunction((H) => document.querySelector(H).shadowRoot.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity), H, { timeout: 8000 });
  (out[v] ??= {})[k] = await page.evaluate(({ map, H }) => {
    const R = document.querySelector(H).shadowRoot.querySelector(".root"), top = [...R.querySelectorAll(".fl-scr")].filter((e) => e.style.visibility !== "hidden").at(-1) ?? R;
    const c = top.cloneNode(true);
    for (const u of c.querySelectorAll("[data-lab-use]")) { const n = map[u.dataset.labUse.split(".")[0]] ?? map[u.dataset.labUse]; if (n) u.replaceWith(document.createComment("use:" + n)); }
    return c.innerHTML;
  }, { map: ${JSON.stringify(nodeOf)}, H });
}
console.log("@@" + JSON.stringify(out));`;
  const r = spawnSync("ego-browser", ["nodejs"], { input: js, encoding: "utf8", maxBuffer: 256 << 20 });
  spawnSync("ego-browser", ["nodejs"], { input: 'await (await taskSpace("dc-import")).finish({ keep: [] })', encoding: "utf8" });
  const line = (r.stdout + r.stderr).split("\n").find((l) => l.startsWith("@@"));
  if (!line) throw new Error("ego 没取到：" + (r.stdout + r.stderr).slice(-600));
  return JSON.parse(line.slice(2));
}

const fileName = (v, va) => `${v}-${va.name.replace(/[\/\\:*?"<>|\s]+/g, "")}.js`;
for (const w of want) {
  const p = PAGES.find((x) => x.name === w.ui);
  if (!p) throw new Error(`${page} 里没有界面「${w.ui}」（有：${PAGES.map((x) => x.name).join("、")}）`);
  const rd = p.rounds[w.r - 1];
  if (!rd?.list[w.v]) throw new Error(`「${w.ui}」没有 R${w.r}·${w.v}`);
  const vs = ROUND ? rd.list.map((_, i) => i) : [w.v];
  const use = (name) => (nodeOf[name] ? `<!--use:${nodeOf[name]}-->` : "");
  const nav = { use: (name) => use(name), go() {}, back() {}, tab() {}, sheet() {}, close() {}, toast() {}, after() {}, set() {} };
  const got = LIVE ? grab(w, p, vs) : {};
  const nd = path.join(dir, "n", w.node);
  fs.rmSync(path.join(nd, "r1"), { recursive: true, force: true });
  fs.mkdirSync(path.join(nd, "r1"), { recursive: true });
  /* 页、界面、轮共用的样式和滑块默认值进 node.css 一份；每档只带自己的 */
  const params = [...(p.params ?? []), ...(rd.params ?? [])].map((x) => `--p-${x.key}: ${x.def}${x.unit ?? ""};`);   // 旧台子滑块的默认值（旧页在 host 上设）
  fs.writeFileSync(path.join(nd, "node.css"), tokenize(rescope([params.length ? `:scope { ${params.join(" ")} }` : "", cfg.CSS ?? "", p.css ?? "", rd.css ?? ""].filter(Boolean).join("\n"))) + "\n");
  const specs = p.specs.map((sp) => JSON.parse(JSON.stringify(sp)));
  const shared = [...(p.params ?? []), ...(rd.params ?? [])];   // 旧页的共用滑块 → node.json 的 params
  fs.writeFileSync(path.join(nd, "node.json"), JSON.stringify({ name: w.node, specs, tile: rd.tile, ...(shared.length && { params: shared }), ...(rd.name && { rounds: { 1: rd.name.replace(/^R\d+\s*/, "") } }), ...(ROUND && { pick: "r1/" + fileName(w.v, rd.list[w.v]) }),
    legacy: `${path.relative(root, src)} 「${w.ui}」R${w.r}${ROUND ? "（整轮）" : ""}·${w.v}「${rd.list[w.v].name}」` }, null, 2) + "\n");
  for (const v of vs) {
    const va = rd.list[v], S = got[v] ?? {};
    if (!LIVE) for (const sp of p.specs) {
      if (va.flow) { const F = va.flow, st = F.state(sp); S[sp.from] = F.screens[typeof F.start === "function" ? F.start(sp) : F.start](st, nav); }
      else S[sp.from] = va.render(sp, { use, ...nav });
    }
    const vp = (va.params ?? []).map((x) => `--p-${x.key}: ${x.def}${x.unit ?? ""};`);
    const css = tokenize(rescope([vp.length ? `:scope { ${vp.join(" ")} }` : "", va.css ?? ""].filter(Boolean).join("\n")));
    const f = ROUND ? fileName(v, va) : fileName(0, va), cur = v === w.v;
    fs.writeFileSync(path.join(nd, "r1", f),
`// ${path.relative(root, src)} 「${w.ui}」R${w.r}·${v}「${va.name}」${cur ? "（旧页现选）" : ""}：静态快照（dc import${LIVE ? " --live" : ""} 生成），每个样本一份。改到这一档时把它改成活的、裸色值换成 token 角色
const S = {
${Object.entries(S).map(([k, x]) => `  ${JSON.stringify(k)}: ${tpl(x)},`).join("\n")}
};
export default {
  name: ${JSON.stringify(va.name + (cur && !ROUND ? "（旧页现选）" : ""))}, legacy: true,${va.params?.length ? `\n  params: ${JSON.stringify(va.params)},` : ""}
  thesis: ${JSON.stringify(va.thesis ?? va.desc ?? va.name)},${va.cost ? `\n  cost: ${JSON.stringify(va.cost)},` : ""}${va.parts ? `\n  parts: ${JSON.stringify(va.parts)},` : ""}
  css: ${tpl(css)},
  render: (p, { use }) => (S[p.from] ?? Object.values(S)[0]).replace(/<!--use:([^>]+)-->/g, (_, n) => use(n)),
};
`);
    console.log(`${w.ui} R${w.r}·${v}「${va.name}」→ n/${w.node}/r1/${f}（${p.specs.length} 个样本，${Math.round(fs.statSync(path.join(nd, "r1", f)).size / 1024)} KB）${cur && ROUND ? " ← 现选" : ""}`);
  }
}
console.log(`裸色值：换成 token 角色 ${swapped} 处，留着 ${left} 处`);
