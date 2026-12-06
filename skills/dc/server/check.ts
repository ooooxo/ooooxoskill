// 干什么：完整稿的写入检查——一档 / 项目组件 / 节点样式 / 场景落盘前过一遍：报错不落盘，警告照写。
//        错：编不过、import 了 vue 和 dc 以外的东西、<dc> 块不对、任一样本 × 场景渲染抛异常、用了没有的组件、跳去 / 嵌入不存在的节点、
//            不存在的 var(--x)、裸色值、裸时长与裸曲线、自己的计时器、手写浮层（<dc> 里 own 放开）。
//        警告：目标是 Flutter 时没有便宜做法的 CSS；没写论点；同一轮结构几乎一样的档（只在全量检查 deep 时算，写一个文件不算）。
// 怎么跑：api.ts / cli.ts import；单独跑 node server/check.ts <项目根> <app 目录> [文件…]。需要什么：vue、@vue/server-renderer。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Vue from "vue";
import { createSSRApp, defineComponent, h, type Component } from "vue";
import { renderToString } from "@vue/server-renderer";
import { compile, stripTs, type Param, type Meta } from "./compile.ts";
import { vinfo, byV, linksIn, kitsIn, propsFor } from "../web/core.ts";
import * as dcStub from "./ssr-dc.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAME = 0.9;   // 同一轮两档结构相似度到这个数就提醒（标签 + 类名的 4 连串）
const FLUTTER_COSTLY: [RegExp, string][] = [[/backdrop-filter/, "backdrop-filter（Flutter 要 BackdropFilter，整层重画）"], [/mix-blend-mode/, "mix-blend-mode"], [/(^|[;{\s])(-webkit-)?mask(-image)?\s*:/, "mask"],
  [/filter\s*:\s*url\(/, "filter: url()"], [/shape-outside/, "shape-outside"], [/writing-mode/, "writing-mode"], [/text-stroke/, "text-stroke"]];
const BROWSER_ONLY = /\b(window|document|navigator|location|localStorage|sessionStorage|requestAnimationFrame|cancelAnimationFrame|matchMedia|getComputedStyle|ResizeObserver|IntersectionObserver|MutationObserver|HTMLElement|Element|innerWidth|innerHeight|addEventListener|removeEventListener|performance|customElements) is not defined/;
const OVERLAY = /(scrim|sheet|drawer|modal|overlay|backdrop|dialog|popover|toast|mask)/i;
const ROLES = new Set([...fs.readFileSync(path.join(HERE, "../Token.css"), "utf8").matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]));
/* 台子的行为件（抽屉、弹出、对话框、toast、转场、按下）读的角色：项目 token 没有，浮层就没底色 / 没动效 */
const HARNESS_ROLES = ["--bg-window", "--ink", "--font", "--scrim", "--panel", "--panel-hi", "--r-xl", "--r-lg", "--r-pill", "--shadow-lg", "--shadow-pop", "--shadow-md",
  "--sp-2", "--sp-4", "--sp-5", "--sp-6", "--fs-label", "--t-press", "--t-fast", "--t-med", "--t-slow", "--t-sheet", "--ease-out", "--ease-drawer"];
const META_KEYS = new Set(["name", "thesis", "cost", "parts", "params", "own", "src"]);

export type Result = { errors: string[]; warnings: string[] };
type Checked = Result & { html?: string };   // html：第一个样本 × 场景渲染出来的样子，全量检查比「死板」用
export type NodeInfo = { json: Record<string, any>; css: string; files: string[] };
export type App = { root: string; dir: string; app: Record<string, any>; tokFile: string; tokens: string; tokVars: Set<string>; nodes: Record<string, NodeInfo>; kit: Record<string, string>; scen: string };
type Scen = { from: string; data: Record<string, unknown> };

const declsOf = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)].map((m) => [m[1].toLowerCase(), m[2].trim()]);
const varsUsed = (s: string) => [...s.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
const varsDeclared = (s: string) => [...s.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?:^|[\s,(])(white|black|red|blue|green|gr[ae]y|yellow|orange|purple|pink|silver|navy)(?=$|[\s,)])/;
const RAW_CURVE = /cubic-bezier\(|(?<![\w-])linear\(/;

/* 一个 app 的全部：app.json · token 变量 · 节点（node.json / node.css / 档文件）· 项目组件 · 场景 */
export function loadApp(root: string, dir: string): App {
  const rd = (f: string) => fs.readFileSync(path.join(dir, f), "utf8");
  const app = JSON.parse(rd("app.json"));
  const tokFile = app.tokens.startsWith("/") ? path.join(root, app.tokens) : path.join(dir, app.tokens);
  const tokens = fs.readFileSync(tokFile, "utf8");
  const ls = (d: string) => (fs.existsSync(path.join(dir, d)) ? fs.readdirSync(path.join(dir, d)).filter((x) => !x.startsWith(".")) : []);
  const nodes: Record<string, NodeInfo> = {};
  for (const n of ls("n")) {
    const base = `n/${n}`;
    if (!fs.existsSync(path.join(dir, base, "node.json"))) continue;
    const files = ls(base).filter((r) => /^r\d+$/.test(r)).flatMap((r) => ls(`${base}/${r}`).filter((f) => f.endsWith(".vue")).map((f) => `${r}/${f}`)).sort(byV);
    nodes[n] = { json: JSON.parse(rd(`${base}/node.json`)), css: fs.existsSync(path.join(dir, base, "node.css")) ? rd(`${base}/node.css`) : "", files };
  }
  const kit = Object.fromEntries(ls("kit").filter((f) => f.endsWith(".vue")).map((f) => [f.slice(0, -4), rd(`kit/${f}`)]));
  const scen = fs.existsSync(path.join(dir, "scenarios.ts")) ? rd("scenarios.ts") : 'export default [{ from: "默认", data: {} }];';
  return { root, dir, app, tokFile, tokens, tokVars: new Set(varsDeclared(tokens)), nodes, kit, scen };
}

/* token 表里有、项目 token 没有的角色（台子读的 + 稿子里用到的）：列成「未定」，不拿默认值填 */
export function missingRoles(A: App) {
  const used = new Set(HARNESS_ROLES);
  for (const [n, x] of Object.entries(A.nodes)) { varsUsed(x.css).forEach((v) => used.add(v)); for (const f of x.files) varsUsed(fs.readFileSync(path.join(A.dir, "n", n, f), "utf8")).forEach((v) => used.add(v)); }
  return [...used].filter((r) => ROLES.has(r) && !A.tokVars.has(r));
}

/* 编好的代码在 Node 里求值：import 换成从 MODS 取（dc 换成替身），export default 换成交出来。
   不用 import()：ES 模块载进来就再也放不掉，服务开一天、改几百次就漏几百份（实测 300 次检查堆涨 31MB） */
const MODS: Record<string, unknown> = { vue: Vue, dc: dcStub };
function load(code: string): any {
  const body = code
    .replace(/^\s*import\s*\{([^}]*)\}\s*from\s*["'](vue|dc)["'];?/gm, (_, names: string, m: string) => `const {${names.replace(/([\w$]+)\s+as\s+([\w$]+)/g, "$1: $2")}} = __m[${JSON.stringify(m)}];`)
    .replace(/^\s*import\s*\*\s*as\s+([\w$]+)\s+from\s*["'](vue|dc)["'];?/gm, (_, n: string, m: string) => `const ${n} = __m[${JSON.stringify(m)}];`)
    .replace(/^export default\s+/m, "__out.default = ");
  if (/^\s*(import|export)\b/m.test(body)) throw new Error("只认 import { … } from \"vue\" / \"dc\" 和 export default");
  const out: { default?: unknown } = {};
  new Function("__m", "__out", '"use strict";\n' + body)(MODS, out);
  return out;
}
export async function scenariosOf(A: App, src = A.scen): Promise<Scen[]> {
  if (/^\s*import\b/m.test(src)) throw new Error("scenarios.ts 不许 import");
  const s = load(stripTs(src, "scenarios.ts")).default;
  if (!Array.isArray(s) || !s.length || !s.every((x) => typeof x?.from === "string" && x.data && typeof x.data === "object")) throw new Error("scenarios.ts 要 export default [{ from, data }, …]");
  return s;
}

/* 滑块：{ key, label, min, max, step, def, unit?, tick? }，台子把值设成 --p-<key> */
function badParams(ps: unknown, where: string) {
  if (ps == null) return [];
  if (!Array.isArray(ps)) return [`${where} 要是数组`];
  return (ps as Param[]).flatMap((p, i) => {
    const at = `${where}[${i}]${p?.key ? `（${p.key}）` : ""}`;
    if (typeof p?.key !== "string" || !/^[\w-]+$/.test(p.key) || typeof p.label !== "string") return [`${at}：要有 key（字母数字 - _）和 label`];
    if (![p.min, p.max, p.step, p.def].every(Number.isFinite) || p.min >= p.max || p.step <= 0) return [`${at}：min < max、step > 0、def 都要是数`];
    return p.def < p.min || p.def > p.max ? [`${at}：def ${p.def} 不在 ${p.min}–${p.max} 里`] : [];
  });
}
/* 样式里的裸值、未知变量、手写浮层、Flutter 贵的写法 */
function cssProblems(css: string, known: Set<string>, { own = [] as string[], flutter = false } = {}) {
  const err: string[] = [], warn: string[] = [];
  for (const [prop, val] of declsOf(css)) {
    if (prop.startsWith("--")) continue;
    if (RAW_COLOR.test(val) && !/^(content|font-family|grid-template-areas)$/.test(prop)) err.push(`裸色值 ${prop}: ${val}（用 token 角色）`);
    if (/^(transition|animation)(-duration|-delay)?$/.test(prop) && /(^|[\s,])\d*\.?\d+m?s\b/.test(val.replace(/\b0m?s\b/g, ""))) err.push(`裸时长 ${prop}: ${val}（用 --t-* 角色）`);
    if (RAW_CURVE.test(val)) err.push(`裸曲线 ${prop}: ${val}（用 --ease-* / --spring 角色）`);
  }
  for (const v of varsUsed(css)) if (!known.has(v)) err.push(`没有这个变量 var(${v})（token 里没有、这里也没声明）`);
  if (!own.length) {
    if (/position\s*:\s*fixed/.test(css)) err.push("手写浮层：position: fixed（抽屉 / 弹出 / 对话框 / toast 用 nav.sheet / pop / dialog / toast；比的就是浮层本身就在 <dc> 里写 \"own\": [\"sheet\"]）");
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (OVERLAY.test(m[1]) && /position\s*:\s*(absolute|fixed)/.test(m[2]) && /(inset\s*:\s*0|bottom\s*:\s*0)/.test(m[2])) err.push(`手写浮层：${m[1].trim()}（用 nav.sheet / pop / dialog；比的就是浮层本身就在 <dc> 里写 "own": ["sheet"]）`);
    }
  }
  if (flutter) for (const [re, what] of FLUTTER_COSTLY) if (re.test(css)) warn.push(`Flutter 里没有便宜做法：${what}`);
  return { err: [...new Set(err)], warn };
}
/* 脚本里只许 import vue 和 dc；不许写死时长和曲线。拖动、手势要的 requestAnimationFrame 照用；延时用 nav.after（规格账量得到），用了 setTimeout 只提醒 */
function scriptProblems(script: string) {
  const err: string[] = [], warn: string[] = [];
  for (const m of script.matchAll(/^\s*import\b[^'"]*?from\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']/gm)) {
    const what = m[1] ?? m[2] ?? m[3];
    if (what !== "vue" && what !== "dc") err.push(`不许 import "${what}"：只认 "vue" 和 "dc"（要的组件用 <Kit>、别的节点用 <Node>）`);
  }
  const code = script.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, (s) => s.replace(/[^\n]/g, " "));   // 只看代码，不看字符串里的字
  if (RAW_CURVE.test(code)) err.push("裸曲线（脚本里的 cubic-bezier / linear()）：用 --ease-* 角色");
  if (/\b(duration|delay)\s*:\s*\d/.test(code)) err.push("裸时长（脚本里的 duration / delay 数字）：读 --t-* 角色");
  if (/\b(setTimeout|setInterval)\s*\(/.test(code)) warn.push("setTimeout / setInterval：延时用 nav.after(毫秒, 函数)，replica 的规格账才量得到");
  return { err, warn };
}

/* 一个 app 内同一时刻只渲染一份：替身 dc 的 data 是共用的 */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

async function kitComps(A: App) {
  const out: Record<string, Component | Error> = {};
  for (const [k, s] of Object.entries(A.kit)) { try { out[k] = load(compile(s, `kit/${k}.vue`).code).default; } catch (e) { out[k] = e as Error; } }
  return out;
}
/* 渲染：每个样本 × 每个场景。<Node> 只占位（嵌进来的节点各查各的），<Kit> 真画 */
async function renderAll(A: App, comp: Component, specs: Record<string, unknown>[], scens: Scen[]) {
  const kits = await kitComps(A), htmls: string[] = [], thrown: Record<string, string[]> = {}, warns = new Set<string>();
  dcStub.setNodes(Object.keys(A.nodes));
  for (const sc of scens) for (const p of specs) {
    dcStub.setData(sc.data);
    const app = createSSRApp(comp, propsFor((comp as any).props, p));
    app.config.globalProperties.data = dcStub.data;
    app.config.globalProperties.nav = dcStub.nav;
    app.config.warnHandler = (msg) => { if (/Failed to resolve component/.test(msg)) warns.add(msg.replace("Failed to resolve component: ", "没有这个组件 <").replace(/\n[\s\S]*/, "") + ">（项目组件写 <Kit n=\"名\">，别的节点写 <Node n=\"名\">）"); };
    app.component("Node", defineComponent({ props: { n: { type: String, required: true } }, inheritAttrs: false, setup: (q) => () => h("div", { class: "dc-use", "data-dc-n": q.n }) }));
    app.component("Kit", defineComponent({ props: { n: { type: String, required: true } }, inheritAttrs: false, setup: (q, { attrs, slots }) => () => {
      const k = kits[q.n];
      if (!k) throw new Error(`没有这个项目组件 <Kit n="${q.n}">（有：${Object.keys(kits).join("、") || "无"}）`);
      if (k instanceof Error) throw new Error(`项目组件 ${q.n} 编不过：${k.message}`);
      return h("span", { class: "dc-kit", "data-kit": q.n }, [h(k, attrs, slots)]);
    } }));
    try { htmls.push(await renderToString(app)); }
    catch (e) { (thrown[(e as Error).message] ??= []).push(`样本「${p.from ?? "默认"}」· 场景「${sc.from}」`); }
  }
  const say = ([msg, at]: [string, string[]]) => `渲染抛了（${at[0]}${at.length > 1 ? ` 等 ${at.length} 处` : ""}）：${msg}`;
  /* 检查在 Node 里渲染，没有浏览器的东西：用到它们不算错（页面里照常能用），只提醒挪进 onMounted / 事件里 */
  const browserOnly = ([msg]: [string, string[]]) => BROWSER_ONLY.test(msg);
  const all = Object.entries(thrown);
  return { err: [...all.filter((x) => !browserOnly(x)).map(say), ...warns], warn: all.filter(browserOnly).map((x) => say(x) + "（检查在 Node 里渲染没有它；页面里能用，最好放进 onMounted 或事件里）"), htmls };
}

/* 结构指纹：标签 + 类名的序列切成 4 连串 */
const shingles = (html: string) => { const t = [...html.matchAll(/<([a-z][\w-]*)([^>]*)>/gi)].map((m) => m[1] + (m[2].match(/class="([^"]*)"/)?.[1].split(/\s+/).sort().join(".") ?? "")); return new Set(t.map((_, i) => t.slice(i, i + 4).join(" ")).slice(0, Math.max(1, t.length - 3))); };
const jaccard = (a: Set<string>, b: Set<string>) => { let x = 0; for (const s of a) if (b.has(s)) x++; return x / (a.size + b.size - x || 1); };

/* 检查一个文件（src 不给就读盘上的） */
export function check(A: App, rel: string, src?: string): Promise<Checked> {
  return serial(() => checkOne(A, rel, src ?? fs.readFileSync(path.join(A.dir, rel), "utf8")));
}
async function checkOne(A: App, rel: string, src: string): Promise<Checked> {
  const errors: string[] = [], warnings: string[] = [], flutter = A.app.target === "flutter";
  const json = (what: string, keys: string[]) => { try { const j = JSON.parse(src); for (const k of keys) if (!(k in j)) errors.push(`${what} 缺 ${k}`); return j; } catch (e) { errors.push(`${what} 不是合法 JSON：${(e as Error).message}`); return null; } };
  if (rel === "app.json") { const a = json("app.json", ["name", "start", "device", "themes", "tokens"]); if (a?.start && !A.nodes[a.start]) errors.push(`起点 ${a.start} 不是节点`); return { errors, warnings }; }
  if (rel === "scenarios.ts") { try { await scenariosOf(A, src); } catch (e) { errors.push((e as Error).message); } return { errors, warnings }; }
  if (rel.endsWith(".css") && !rel.startsWith("n/")) return { errors, warnings };   // tokens.css：裸值只许写在这里
  const m = rel.match(/^n\/([^/]+)\/(.+)$/), k = rel.match(/^kit\/(.+)\.vue$/);
  if (m && m[2] === "node.json") { const j = json("node.json", ["name"]); if (j) { errors.push(...badParams(j.params, "node.json 的 params")); } return { errors, warnings }; }
  if (m && m[2] === "node.css") { const c = cssProblems(src, new Set([...A.tokVars, ...varsDeclared(src), ...(A.nodes[m[1]]?.json.params ?? []).map((p: Param) => "--p-" + p.key)]), { flutter }); return { errors: c.err, warnings: c.warn }; }
  if (!k && !m) return { errors: [`不认识的文件：${rel}（档在 n/<节点>/r<轮>/<序>-<名>.vue，项目组件在 kit/<名>.vue）`], warnings };
  if (m) { if (!A.nodes[m[1]]) return { errors: [`没有节点 ${m[1]}：先建 n/${m[1]}/node.json`], warnings }; try { vinfo(m[2]); } catch (e) { return { errors: [(e as Error).message], warnings }; } }
  let c;
  try { c = compile(src, rel); } catch (e) { return { errors: [(e as Error).message], warnings }; }
  const meta = c.meta as Meta, sp = scriptProblems(c.script);
  errors.push(...sp.err); warnings.push(...sp.warn);
  for (const x of Object.keys(meta)) if (!META_KEYS.has(x)) warnings.push(`<dc> 里不认识的字段：${x}`);
  for (const [to] of linksIn(src)) if (!A.nodes[to]) errors.push(`连到没有的节点「${to}」`);
  for (const kk of kitsIn(src)) if (!(kk in A.kit)) errors.push(`没有这个项目组件 <Kit n="${kk}">（有：${Object.keys(A.kit).join("、") || "无"}）`);
  const allCss = (m ? A.nodes[m[1]].css : "") + "\n" + c.css + "\n" + Object.values(A.kit).join("\n");
  const paramVars = [...(m ? A.nodes[m[1]].json.params ?? [] : []), ...(meta.params ?? [])].map((p: Param) => "--p-" + p.key);   // 滑块的值台子设成 --p-<key>
  const known = new Set([...A.tokVars, ...varsDeclared(allCss), ...paramVars]);
  if (k) {
    if (!meta.src) warnings.push("项目组件最好在 <dc> 里写 src：对应的真实源码路径（复刻时对得上）");
    const cp = cssProblems(c.css, known, { flutter });
    return { errors: [...new Set([...errors, ...cp.err])], warnings: [...warnings, ...cp.warn] };
  }
  const n = m![1], node = A.nodes[n];
  if (typeof meta.name !== "string") errors.push('一档要在 <dc> 里写名字：<dc>{ "name": "右滑归档", "thesis": "一句话论点" }</dc>');
  if (!meta.thesis) warnings.push("<dc> 里没写 thesis（这一档的论点）");
  errors.push(...badParams(meta.params, "<dc> 的 params"));
  if (linksIn(src).some(([to, kind]) => to === n && kind === "use")) errors.push(`<Node n="${n}">：嵌了自己`);
  if (errors.length) return { errors: [...new Set(errors)], warnings };
  let comp: Component;
  try { comp = load(c.code).default; } catch (e) { return { errors: [`载不进来：${(e as Error).message}`], warnings }; }
  const specs = node.json.specs?.length ? node.json.specs : [{ from: "默认" }];
  let scens: Scen[];
  try { scens = await scenariosOf(A); } catch (e) { return { errors: [(e as Error).message], warnings }; }
  const { err, warn, htmls } = await renderAll(A, comp, specs, scens);
  errors.push(...err); warnings.push(...warn);
  for (const html of htmls) for (const v of varsDeclared(html)) known.add(v);
  const inline = htmls.flatMap((x) => [...x.matchAll(/style="([^"]*)"/g)].map((y) => y[1])).join(";").replace(/;/g, ";\n");
  const cp = cssProblems(c.css + "\n" + inline, known, { own: meta.own ?? [], flutter });
  const attrColor = htmls.flatMap((x) => [...x.matchAll(/\b(fill|stroke|stop-color|color)="([^"]+)"/g)].filter((y) => RAW_COLOR.test(y[2])).map((y) => `裸色值 ${y[1]}="${y[2]}"`));
  errors.push(...cp.err, ...new Set(attrColor));
  warnings.push(...cp.warn);
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], html: htmls[0] };
}

/* 整个 app 查一遍，只回有问题的文件；deep 才比同一轮里的档像不像（要把每档都渲染一遍） */
export async function checkAll(A: App, deep = false) {
  const out: Record<string, Result> = {}, first: Record<string, string> = {};
  const files = ["app.json", "scenarios.ts", ...Object.keys(A.kit).map((k) => `kit/${k}.vue`),
    ...Object.entries(A.nodes).flatMap(([n, x]) => [`n/${n}/node.json`, ...(x.css ? [`n/${n}/node.css`] : []), ...x.files.map((f) => `n/${n}/${f}`)])];
  for (const f of files) {
    if (!fs.existsSync(path.join(A.dir, f))) continue;
    const r = await check(A, f);
    if (r.html) first[f] = r.html;
    if (r.errors.length || r.warnings.length) out[f] = { errors: r.errors, warnings: r.warnings };
  }
  if (deep) for (const [n, x] of Object.entries(A.nodes)) {
    const byR = Object.groupBy(x.files, (f) => String(vinfo(f).r));
    for (const fs_ of Object.values(byR)) for (const [i, a] of (fs_ ?? []).entries()) for (const b of (fs_ ?? []).slice(i + 1)) {
      const ha = first[`n/${n}/${a}`], hb = first[`n/${n}/${b}`];
      const s = ha && hb ? jaccard(shingles(ha), shingles(hb)) : 0;
      if (s >= SAME) (out[`n/${n}/${b}`] ??= { errors: [], warnings: [] }).warnings.push(`和 ${a} 结构 ${Math.round(s * 100)}% 一样：论点没落到结构上（换的只是字或颜色？发散轮要真不同的做法）`);
    }
  }
  return out;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [root, dir, ...files] = process.argv.slice(2);
  const A = loadApp(path.resolve(root), path.resolve(dir));
  const res = files.length ? Object.fromEntries(await Promise.all(files.map(async (f) => [f, await check(A, f)]))) : await checkAll(A, true);
  console.log(JSON.stringify(res, null, 2));
  process.exit(Object.values(res).some((r) => (r as Result).errors.length) ? 1 : 0);
}
