// 干什么：完整稿的写入检查（ADR 0001 第 8 条）——一档 / 节点样式 / 项目组件 / 场景落盘前过一遍：报错不落盘，警告照写。
//        错：语法、import、形状不对、任一样本 × 场景渲染抛异常、跳去不存在的节点、用不存在的组件、不存在的 var(--x)、裸色值、裸时长与裸曲线、自己的计时器、手写浮层（own 放开）。
//        警告：目标是 Flutter 时没有便宜做法的 CSS；同一轮里结构几乎一样的档（「死板」）；旧页导进来的第 0 档里的裸值（legacy）。
// 怎么跑：api.mjs / dc.mjs import；单独跑 node check.mjs <项目根> <app 目录> [文件…]。需要什么：Node 18+。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { evalSrc, refsIn, vinfo } from "./core.js";

const SAME = 0.9;   // 同一轮两档结构相似度到这个数就提醒（按标签 + 类名的 4 连串算）
const FLUTTER_COSTLY = [[/backdrop-filter/, "backdrop-filter（Flutter 要 BackdropFilter，整层重画）"], [/mix-blend-mode/, "mix-blend-mode"], [/(^|[;{\s])(-webkit-)?mask(-image)?\s*:/, "mask"],
  [/filter\s*:\s*url\(/, "filter: url()"], [/shape-outside/, "shape-outside"], [/writing-mode/, "writing-mode"], [/text-stroke/, "text-stroke"]];
const OVERLAY = /(scrim|sheet|drawer|modal|overlay|backdrop|dialog|popover|toast|mask)/i;
const HARNESS_VARS = new Set();   // 台子给样本的变量：没有（台子长相只读项目 token）
const ROLES = new Set([...fs.readFileSync(new URL("../Token.css", import.meta.url), "utf8").matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]));
/* 台子的行为件（抽屉、弹出、对话框、toast、转场、按下）读的角色：项目 token 没有，浮层就没底色 / 没动效 */
const HARNESS_ROLES = ["--bg-window", "--ink", "--font", "--scrim", "--panel", "--panel-hi", "--r-xl", "--r-lg", "--r-pill", "--shadow-lg", "--shadow-pop", "--shadow-md",
  "--sp-2", "--sp-4", "--sp-5", "--sp-6", "--fs-label", "--t-press", "--t-fast", "--t-med", "--t-slow", "--t-sheet", "--ease-out", "--ease-drawer"];

const declsOf = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)].map((m) => [m[1].toLowerCase(), m[2].trim()]);
const varsUsed = (s) => [...s.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
const varsDeclared = (s) => [...s.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?:^|[\s,(])(white|black|red|blue|green|gr[ae]y|yellow|orange|purple|pink|silver|navy)(?=$|[\s,)])/;
const RAW_CURVE = /cubic-bezier\(|(?<![\w-])linear\(/;

/* 一个 app 的全部：app.json · token 变量 · 节点（node.json / node.css / 档文件）· 项目组件 · 场景 */
export function loadApp(root, dir) {
  const rd = (f) => fs.readFileSync(path.join(dir, f), "utf8");
  const app = JSON.parse(rd("app.json"));
  const tokFile = app.tokens.startsWith("/") ? path.join(root, app.tokens) : path.join(dir, app.tokens);
  const tokens = fs.readFileSync(tokFile, "utf8");
  const ls = (d) => (fs.existsSync(path.join(dir, d)) ? fs.readdirSync(path.join(dir, d)).filter((x) => !x.startsWith(".")) : []);
  const nodes = {};
  for (const n of ls("n")) {
    const base = `n/${n}`;
    const files = ls(base).filter((r) => /^r\d+$/.test(r)).flatMap((r) => ls(`${base}/${r}`).filter((f) => f.endsWith(".js")).map((f) => `${r}/${f}`));
    nodes[n] = { json: JSON.parse(rd(`${base}/node.json`)), css: fs.existsSync(path.join(dir, base, "node.css")) ? rd(`${base}/node.css`) : "", files };
  }
  const kit = Object.fromEntries(ls("kit").filter((f) => f.endsWith(".js")).map((f) => [f.slice(0, -3), rd(`kit/${f}`)]));
  const scen = fs.existsSync(path.join(dir, "scenarios.js")) ? rd("scenarios.js") : "export default [{ from: \"默认\", data: {} }];";
  return { root, dir, app, tokFile, tokens, tokVars: new Set(varsDeclared(tokens)), nodes, kit, scen };
}

/* token 表里缺的角色（Token.css 有、项目 token 没有）：列成「未定」，不拿默认值填 */
export function missingRoles(A) {
  const used = new Set(HARNESS_ROLES);
  for (const [n, x] of Object.entries(A.nodes)) { varsUsed(x.css).forEach((v) => used.add(v)); for (const f of x.files) varsUsed(fs.readFileSync(path.join(A.dir, "n", n, f), "utf8")).forEach((v) => used.add(v)); }
  return [...used].filter((r) => ROLES.has(r) && !A.tokVars.has(r));
}

/* 求值：先用 vm 编译拿到带行号的语法错，再求值 */
function evaluate(src, rel) {
  if (/^[ \t]*import[\s{*"']|\bimport\s*\(/m.test(src)) throw new Error("不许 import：要用的都从 render 的参数拿（data · ui · nav · use · kit）");
  try { new vm.Script(`(function(){${src.replace(/^([ \t]*)export\s+default\s+/m, "$1return ")}\n})`, { filename: rel }); }
  catch (e) { const ln = e.stack.split("\n")[0].match(/:(\d+)$/)?.[1]; throw new Error(`语法错：${e.message}${ln ? `（第 ${ln} 行）` : ""}`); }
  return evalSrc(src, rel);
}

/* 滑块：{ key, label, min, max, step, def, unit?, tick? }，台子把值设成 --p-<key> */
function badParams(ps, where) {
  if (ps == null) return [];
  if (!Array.isArray(ps)) return [`${where} 要是数组`];
  return ps.flatMap((p, i) => {
    const at = `${where}[${i}]${p?.key ? `（${p.key}）` : ""}`;
    if (typeof p?.key !== "string" || !/^[\w-]+$/.test(p.key) || typeof p.label !== "string") return [`${at}：要有 key（字母数字 - _）和 label`];
    if (![p.min, p.max, p.step, p.def].every(Number.isFinite) || p.min >= p.max || p.step <= 0) return [`${at}：min < max、step > 0、def 都要是数`];
    return p.def < p.min || p.def > p.max ? [`${at}：def ${p.def} 不在 ${p.min}–${p.max} 里`] : [];
  });
}
/* 样式里的裸值、未知变量、手写浮层、Flutter 贵的写法 */
function cssProblems(css, known, { own = [], flutter = false } = {}) {
  const err = [], warn = [];
  for (const [prop, val] of declsOf(css)) {
    if (prop.startsWith("--")) continue;
    if (RAW_COLOR.test(val) && !/^(content|font-family|grid-template-areas)$/.test(prop)) err.push(`裸色值 ${prop}: ${val}（用 token 角色）`);
    if (/^(transition|animation)(-duration|-delay)?$/.test(prop) && /(^|[\s,])\d*\.?\d+m?s\b/.test(val.replace(/\b0m?s\b/g, ""))) err.push(`裸时长 ${prop}: ${val}（用 --t-* 角色）`);
    if (RAW_CURVE.test(val)) err.push(`裸曲线 ${prop}: ${val}（用 --ease-* / --spring 角色）`);
  }
  for (const v of varsUsed(css)) if (!known.has(v)) err.push(`没有这个变量 var(${v})（token 里没有、这里也没声明）`);
  if (!own.length) {
    if (/position\s*:\s*fixed/.test(css)) err.push("手写浮层：position: fixed（抽屉 / 弹出 / 对话框 / toast 用 nav.sheet / pop / dialog / toast；这一题比的就是浮层本身就写 own: [\"sheet\"]）");
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (OVERLAY.test(m[1]) && /position\s*:\s*(absolute|fixed)/.test(m[2]) && /(inset\s*:\s*0|bottom\s*:\s*0)/.test(m[2])) err.push(`手写浮层：${m[1].trim()}（用台子的 nav.sheet / pop / dialog；比的就是浮层本身就写 own: ["sheet"]）`);
    }
  }
  if (flutter) for (const [re, what] of FLUTTER_COSTLY) if (re.test(css)) warn.push(`Flutter 里没有便宜做法：${what}`);
  return { err: [...new Set(err)], warn };
}

/* 渲染一档：每个样本 × 每个场景；use 只验节点在不在（不往里画），kit 真画 */
function renderAll(A, n, mod, rel) {
  const err = [], htmls = [], thrown = {};
  const specs = A.nodes[n].json.specs?.length ? A.nodes[n].json.specs : [{ from: "默认" }];
  const scens = evaluate(A.scen, "scenarios.js");
  const kitMods = Object.fromEntries(Object.entries(A.kit).map(([k, s]) => [k, evaluate(s, `kit/${k}.js`)]));
  const kit = new Proxy({}, { get: (_, k) => { if (!kitMods[k]) throw new Error(`没有这个项目组件 kit.${String(k)}（有：${Object.keys(kitMods).join("、") || "无"}）`); return (p = {}) => `<span data-kit="${k}">${kitMods[k].render(p, kit)}</span>`; } });
  const go = (what) => (m) => { if (!A.nodes[m]) throw new Error(`nav.${what}("${m}")：没有这个节点`); };
  const nav = { go: go("go"), tab: go("tab"), sheet: go("sheet"), pop: go("pop"), dialog: go("dialog"), back() {}, close() {}, toast() {}, after() {} };
  for (const sc of scens) for (const p of specs) {
    const use = (m, q) => { if (!A.nodes[m]) throw new Error(`use("${m}")：没有这个节点`); if (m === n) throw new Error(`use("${m}")：嵌了自己`); return `<div data-dc-n="${m}"></div>`; };
    try {
      const h = mod.render(structuredClone(p), { data: structuredClone(sc.data), ui: {}, nav, use, kit });
      if (typeof h !== "string") throw new Error(`render 要回字符串，回的是 ${typeof h}`);
      htmls.push(h);
    } catch (e) { (thrown[e.message] ??= []).push(`样本「${p.from}」· 场景「${sc.from}」`); }
  }
  for (const [msg, at] of Object.entries(thrown)) err.push(`渲染抛了（${at[0]}${at.length > 1 ? ` 等 ${at.length} 处` : ""}）：${msg}`);
  return { err, htmls };
}

/* 结构指纹：标签 + 类名的序列切成 4 连串 */
const shingles = (h) => { const t = [...h.matchAll(/<([a-z][\w-]*)([^>]*)>/gi)].map((m) => m[1] + (m[2].match(/class="([^"]*)"/)?.[1].split(/\s+/).sort().join(".") ?? "")); return new Set(t.map((_, i) => t.slice(i, i + 4).join(" ")).slice(0, Math.max(1, t.length - 3))); };
const jaccard = (a, b) => { let x = 0; for (const s of a) if (b.has(s)) x++; return x / (a.size + b.size - x || 1); };

/* 检查一个文件（src 不给就读盘上的）：{ errors, warnings } */
export function check(A, rel, src = fs.readFileSync(path.join(A.dir, rel), "utf8")) {
  const errors = [], warnings = [], flutter = A.app.target === "flutter";
  const fail = (e) => ({ errors: [...errors, e.message ?? e], warnings });
  if (rel === "app.json") { try { const a = JSON.parse(src); for (const k of ["name", "start", "device", "themes", "tokens"]) if (!(k in a)) errors.push(`app.json 缺 ${k}`); if (a.start && !A.nodes[a.start]) errors.push(`起点 ${a.start} 不是节点`); } catch (e) { errors.push("app.json 不是合法 JSON：" + e.message); } return { errors, warnings }; }
  if (rel === "scenarios.js") { try { const s = evaluate(src, rel); if (!Array.isArray(s) || !s.every((x) => x.from && x.data)) errors.push("scenarios.js 要导出 [{ from, data }, …]"); } catch (e) { return fail(e); } return { errors, warnings }; }
  if (rel.endsWith(".css") && !rel.startsWith("n/")) return { errors, warnings };   // tokens.css：裸值只许写在这里
  const m = rel.match(/^n\/([^/]+)\/(.+)$/), k = rel.match(/^kit\/(.+)\.js$/);
  if (rel.endsWith("node.json")) { try { const j = JSON.parse(src); if (!j.name) errors.push("node.json 缺 name"); } catch (e) { errors.push("node.json 不是合法 JSON：" + e.message); } return { errors, warnings }; }
  if (m && m[2] === "node.css") {
    const known = new Set([...A.tokVars, ...varsDeclared(src), ...HARNESS_VARS]);
    const c = cssProblems(src, known, { flutter });
    if (A.nodes[m[1]]?.json.legacy && c.err.length) return { errors: [], warnings: [`旧页带来的共用样式：毛病 ${c.err.length} 处（裸值、运行时才设的变量；改到这个节点时换成 token 角色）`, ...c.warn] };
    return { errors: c.err, warnings: c.warn };
  }
  let mod;
  try { mod = evaluate(src, rel); } catch (e) { return fail(e); }
  if (k) {
    if (typeof mod?.render !== "function") errors.push("项目组件要有 render(p, kit)");
    if (!mod?.src) warnings.push("项目组件最好带 src：对应的真实源码路径（复刻时对得上）");
    const c = cssProblems(mod?.css ?? "", new Set([...A.tokVars, ...varsDeclared(mod?.css ?? "")]), { flutter });
    return { errors: [...errors, ...c.err], warnings: [...warnings, ...c.warn] };
  }
  if (!m) return fail(new Error(`不认识的文件：${rel}（档在 n/<节点>/r<轮>/<序>-<名>.js）`));
  const n = m[1];
  if (!A.nodes[n]) return fail(new Error(`没有节点 ${n}：先建 n/${n}/node.json`));
  try { vinfo(m[2]); } catch (e) { return fail(e); }
  if (typeof mod !== "object" || typeof mod.render !== "function" || typeof mod.name !== "string") return fail(new Error("一档要导出 { name, thesis, render(p, { data, ui, nav, use, kit }), css?, on?, own? }"));
  const extra = Object.keys(mod).filter((x) => !["name", "thesis", "parts", "cost", "css", "render", "on", "own", "legacy", "params"].includes(x));
  errors.push(...badParams(mod.params, "params"), ...badParams(A.nodes[n].json.params, "node.json 的 params"));
  const rn = A.nodes[n].json.rounds;
  if (rn != null && (typeof rn !== "object" || Array.isArray(rn) || Object.entries(rn).some(([k, v]) => !/^[1-9]\d*$/.test(k) || typeof v !== "string"))) errors.push(`node.json 的 rounds 要写成 { "2": "这一轮叫什么" }`);
  if (extra.length) warnings.push(`不认识的字段：${extra.join("、")}`);
  if (!mod.thesis && !mod.legacy) warnings.push("没写 thesis（这一档的论点）");
  const own = mod.own ?? [];
  const code = src.replace(/`[^`]*`/g, (s) => s.replace(/[^\n]/g, " "));   // 只看代码，不看模板字符串里的字
  if (RAW_CURVE.test(code)) errors.push("裸曲线（JS 里的 cubic-bezier / linear()）：用 --ease-* 角色");
  if (/\b(duration|delay)\s*:\s*\d/.test(code)) errors.push("裸时长（JS 里的 duration / delay 数字）：读 --t-* 角色");
  if (/\b(setTimeout|setInterval|requestAnimationFrame)\s*\(/.test(code)) errors.push("自己的计时器：用 nav.after(毫秒, 函数)（假时钟和规格账才量得到）");
  const { err, htmls } = renderAll(A, n, mod, rel);
  errors.push(...err);
  const allCss = A.nodes[n].css + "\n" + (mod.css ?? "") + "\n" + Object.values(A.kit).join("\n");
  const known = new Set([...A.tokVars, ...varsDeclared(allCss), ...HARNESS_VARS]);
  const inline = htmls.flatMap((h) => [...h.matchAll(/style="([^"]*)"/g)].map((x) => x[1])).join(";");
  for (const h of htmls) for (const v of varsDeclared(h)) known.add(v);
  const c = cssProblems((mod.css ?? "") + "\n" + inline.replace(/;/g, ";\n"), known, { own, flutter });
  const attrColor = htmls.flatMap((h) => [...h.matchAll(/\b(fill|stroke|stop-color|color)="([^"]+)"/g)].filter((x) => RAW_COLOR.test(x[2])).map((x) => `裸色值 ${x[1]}="${x[2]}"`));
  const raw = [...c.err.filter((e) => /^(裸|手写)/.test(e)), ...new Set(attrColor)], unknown = c.err.filter((e) => !/^(裸|手写)/.test(e));
  if (mod.legacy) {   // 旧页快照：是过去的记录，毛病记成警告；改到这档时就按新规矩来
    if (raw.length) warnings.push(`旧页带来的裸值 ${raw.length} 处（改到这档时换成 token 角色）`);
    if (unknown.length) warnings.push(`旧页运行时才设的变量 ${unknown.length} 个：${unknown.map((e) => e.match(/var\((--[\w-]+)/)?.[1]).join(" ")}（快照里没有值）`);
  } else errors.push(...raw, ...unknown);
  warnings.push(...c.warn);
  for (const h of htmls) for (const [a, to] of refsIn(h)) if (!A.nodes[to]) errors.push(`data-${a}="${to}"：没有这个节点`);
  /* 「死板」：同一轮里别的档结构几乎一样 */
  const r = m[2].split("/")[0], sib = A.nodes[n].files.filter((f) => f.startsWith(r + "/") && f !== m[2]);
  if (htmls[0] && sib.length) {
    const me = shingles(htmls[0]);
    for (const f of sib) {
      let o;
      try { o = renderAll(A, n, evaluate(fs.readFileSync(path.join(A.dir, "n", n, f), "utf8"), f), f).htmls[0]; } catch { continue; }
      const s = o && jaccard(me, shingles(o));
      if (s >= SAME) warnings.push(`和 ${f} 结构 ${Math.round(s * 100)}% 一样：论点没落到结构上（换的只是字或颜色？发散轮要真不同的做法）`);
    }
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

/* 整个 app 查一遍：只回有问题的文件 */
export function checkAll(A) {
  const out = {};
  const files = ["app.json", "scenarios.js", ...Object.keys(A.kit).map((k) => `kit/${k}.js`),
    ...Object.entries(A.nodes).flatMap(([n, x]) => [`n/${n}/node.json`, ...(x.css ? [`n/${n}/node.css`] : []), ...x.files.map((f) => `n/${n}/${f}`)])];
  for (const f of files) {
    if (!fs.existsSync(path.join(A.dir, f))) continue;
    const r = check(A, f);
    if (r.errors.length || r.warnings.length) out[f] = r;
  }
  return out;
}

if (import.meta.url === `file://${fs.realpathSync(process.argv[1] ?? "")}`) {
  const [root, dir, ...fs_] = process.argv.slice(2);
  const A = loadApp(path.resolve(root), path.resolve(dir));
  const res = fs_.length ? Object.fromEntries(fs_.map((f) => [f, check(A, f)])) : checkAll(A);
  console.log(JSON.stringify(res, null, 2));
  process.exit(Object.values(res).some((r) => r.errors.length) ? 1 : 0);
}
