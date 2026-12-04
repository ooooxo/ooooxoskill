#!/usr/bin/env node
// 干什么：dc 命令行——对照版服务的一张脸（另一张是 mcp.mjs，同一组函数）。旧对照页（<页>.html）：shot · wait · say；
//        完整稿（docs/lab/<app>/）：tree · read · write · check · shot · wait · say · claim · release · ship · new · import · open。
// 怎么跑：~/.claude/skills/dc/dc <命令> <项目根> …（不带参数打印用法）。服务没起会先用 lab.sh 起。
// 需要什么：Node 18+；shot 要 ego-browser（ego-lite 开着）。会话名：--session 或环境变量 DC_SESSION（几个会话改同一个 app 时各用各的，默认「默认」）。
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(os.homedir(), ".local/state/dc-lab/shots");
const VIEW = { legacy: [1440, 900, 1], sheet: [1440, 900, 1] };   // 视口宽、高、像素比；「用」视图按设备尺寸 ×2
const USAGE = `用法（<根> = 项目根；<页> = docs/lab 下的 xx.html；<app> = docs/lab/<app>/）：
  dc tree <根> <app>                       节点、档、现选、认领、排着的标注、缺的 token 角色
  dc read <根> <app> <文件>                 例：n/首页/r2/1-卡片.js
  dc write <根> <app> <文件> < 内容           先检查，报错不落盘；落盘留上一版、页面只热换这一个
  dc check <根> <app> [文件…]               不给文件 = 整个 app（直接改盘上文件后跑这条）
  dc shot <根> <页|app|app/节点> [--t dark,light] [--st 快照] [--r 轮] [--q 'g=1&r=2']   截图 + 自查，打印图路径与毛病
  dc wait <根> <页|app> [--max 秒]          长轮询等一批（套 waitfor -p 放后台；--max 只给测试用）
  dc say <根> <页|app> <话…>                 回话
  dc claim <根> <app> <节点…|共用>  ·  dc release <根> <app> [节点…]
  dc ship <根> <app> <节点> <档文件> [提交号]  记下实装了哪档
  dc new <根> <app> <起点节点> [宽x高]        搭一个完整稿（要先有 tokens.css）
  dc import <根> <页> <app> '<界面>=R<轮>·<档>[=><节点>]'…   旧页现选的档导成节点第 0 档（静态快照）
  dc open <根> <页|app>                      用系统浏览器开一次`;

/* ---- 服务 ---- */
const bases = new Map();
export function base(root) {
  if (bases.has(root)) return bases.get(root);
  const r = spawnSync(path.join(DIR, "lab.sh"), [root], { encoding: "utf8" });
  if (r.status) throw new Error("服务起不来：" + r.stderr.trim());
  const u = r.stdout.trim().split("\n").at(-1);
  bases.set(root, u);
  return u;
}
const isPage = (t) => t.endsWith(".html");
const pagePath = (t) => "/" + (t.startsWith("docs/") ? t : "docs/lab/" + t);
const session = (o) => o.session ?? process.env.DC_SESSION ?? "默认";
async function call(root, p, q = {}, { method = "GET", body } = {}) {
  const u = new URL(base(root) + p);
  for (const [k, v] of Object.entries(q)) if (v !== undefined) u.searchParams.set(k, v);
  const r = await fetch(u, { method, body, signal: p.endsWith("/wait") ? (q.max && AbortSignal.timeout(q.max * 1000)) : AbortSignal.timeout(30_000) });
  const t = await r.text();
  const j = /^\s*[[{]/.test(t) ? JSON.parse(t) : t;
  if (!r.ok) throw Object.assign(new Error(j.error ?? t), { body: j });
  return j;
}

/* ---- 完整稿 ---- */
export async function tree(root, app) {
  const t = await call(root, "/__dc/tree", { app });
  const L = [`${t.app} · 起点 ${t.起点} · 主题 ${t.主题.join("/")} · 目标 ${t.目标 ?? "web"} · token ${t.token}`,
    `缺的 token 角色：${t.缺的token角色.length ? t.缺的token角色.join(" ") + "（未定：照真主题补进 token 文件，别拿默认值填）" : "无"}`,
    `项目组件：${Object.entries(t.组件).map(([k, n]) => `${k}×${n}`).join(" ") || "无"}`, "节点："];
  for (const [n, x] of Object.entries(t.节点)) {
    L.push(`  ${n}  现选 ${x.现选}${x.已实装 ? `  已实装 ${x.已实装}` : ""}${x.嵌 ? `  嵌 ${x.嵌.join("、")}` : ""}${x.源码 ? `  源码 ${x.源码}` : ""}${x.认领 ? `  归 ${x.认领}` : ""}${x.排着的标注 ? `  排着 ${x.排着的标注} 条标注` : ""}${x.有错 ? `  有错：${x.有错.join(" ")}` : ""}`);
    for (const v of x.档) L.push(`    ${v}`);
  }
  const q = t.批;
  L.push(`认领：${t.认领.map((c) => `${c.node}→${c.session}`).join(" ") || "无"} · 排着 ${q.排着.length} 批 · 在改 ${q.在改.map((x) => `${x.session}#${x.batches.join(",")}`).join(" ") || "无"} · 在听 ${q.在听.join("、") || "无"}`);
  return L.join("\n");
}
export const read = (root, app, f) => call(root, "/__dc/read", { app, f });
const fmtCheck = (res) => {
  const L = [];
  for (const [f, r] of Object.entries(res)) { for (const e of r.errors) L.push(`✗ ${f}：${e}`); for (const w of r.warnings) L.push(`! ${f}：${w}`); }
  return L.length ? L.join("\n") : "全过";
};
export async function write(root, app, f, src, o = {}) {
  try {
    const r = await call(root, "/__dc/write", { app, f, session: session(o) }, { method: "POST", body: src });
    return (r.same ? "没变" : "写好了") + (r.warnings.length ? "\n" + r.warnings.map((w) => "! " + w).join("\n") : "");
  } catch (e) {
    if (e.body?.errors) throw new Error("没落盘：\n" + e.body.errors.map((x) => "✗ " + x).join("\n") + (e.body.warnings?.length ? "\n" + e.body.warnings.map((w) => "! " + w).join("\n") : ""));
    throw e;
  }
}
export async function check(root, app, files = []) {
  const res = files.length ? Object.assign({}, ...(await Promise.all(files.map((f) => call(root, "/__dc/check", { app, f }))))) : await call(root, "/__dc/check", { app });
  const out = fmtCheck(res);
  if (Object.values(res).some((r) => r.errors.length)) throw new Error(out);
  return out;
}
export const claim = (root, app, nodes, o = {}) => call(root, "/__dc/claim", { app, node: nodes.join(","), session: session(o) }, { method: "POST" }).then((r) => `认领了 ${r.认领.join("、")}（${r.租约分钟} 分钟没任何调用就过期；wait 挂着就算续）`);
export const release = (root, app, nodes, o = {}) => call(root, "/__dc/release", { app, node: nodes.join(",") || undefined, session: session(o) }, { method: "POST" }).then(() => "放开了");
export function ship(root, app, node, v, commit) {
  commit ??= spawnSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).stdout.trim() || undefined;
  return call(root, "/__dc/ship", { app, node, v, commit }, { method: "POST" }).then((r) => `记下了：${node} 实装 ${r.shipped.v}（${r.shipped.commit ?? "没提交号"}）`);
}

/* ---- 等与回话：页 → /__lab/*，app → /__dc/* ---- */
export async function wait(root, t, o = {}) {
  // Node 的 fetch（undici）等响应头最多 300 秒，长轮询超过就抛 UND_ERR_HEADERS_TIMEOUT：只这种接着等，别的照常抛
  for (;;) {
    try {
      const r = isPage(t) ? await call(root, "/__lab/wait", { page: pagePath(t), max: o.max }) : await call(root, "/__dc/wait", { app: t, session: session(o), max: o.max });
      return JSON.stringify(r, null, 1);
    } catch (e) {
      if (e.cause?.code !== "UND_ERR_HEADERS_TIMEOUT") throw e;
    }
  }
}
export async function say(root, t, text, o = {}) {
  if (isPage(t)) await call(root, "/__lab/say", { page: pagePath(t) }, { method: "POST", body: text });
  else await call(root, "/__dc/say", { app: t, session: session(o) }, { method: "POST", body: text });
  return "说了";
}

/* ---- 截图：ego 开截图模式（不碰用户开着那页的本机存储），等画完、动画停，量毛病，整页截 ---- */
export async function shot(root, t, o = {}) {
  const b = base(root), slug = path.basename(root);
  let urls, view, name;
  if (isPage(t)) {
    const extra = new URLSearchParams(o.q ?? "");
    if (!extra.has("w")) extra.set("w", "all");
    if (o.st) extra.set("st", o.st);
    const themes = (o.t ?? "dark,light").split(",");
    urls = themes.map((th) => [th, `${b}${pagePath(t)}?shot&bare&${extra}&t=${th}`]);
    view = VIEW.legacy; name = t.replace(/\.html$/, "");
  } else {
    const [app, node] = t.split("/"), A = JSON.parse(fs.readFileSync(path.join(root, "docs/lab", app, "app.json"), "utf8"));
    const themes = (o.t ?? A.themes.join(",")).split(",");
    const q = new URLSearchParams(o.q ?? "");
    if (node) q.set("cmp", node);
    if (o.r) q.set("r", o.r);
    if (o.st) q.set("st", o.st);
    urls = themes.map((th) => [th, `${b}/docs/lab/${encodeURIComponent(app)}/?shot&${q}&t=${th}`]);
    view = node ? VIEW.sheet : [A.device.w, A.device.h, 2]; name = t.replace("/", "-") + (o.st ? "-" + o.st : "");
  }
  const dir = path.join(SHOTS, slug);
  fs.mkdirSync(dir, { recursive: true });
  const lint = fs.readFileSync(path.join(DIR, "stage/lint.js"), "utf8");
  const space = "dc-shot-" + process.pid;
  const js = `
const task = await taskSpace(${JSON.stringify(space)}), page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: ${view[0]}, height: ${view[1]}, deviceScaleFactor: ${view[2]}, mobile: false });
const out = [];
for (const [th, url] of ${JSON.stringify(urls)}) {
  await page.goto(url);
  await page.waitForFunction(() => window.__dcReady || ([...document.querySelectorAll(".host")].length && [...document.querySelectorAll(".host")].every((h) => h.shadowRoot?.querySelector(".root")?.childElementCount)), undefined, { timeout: 15000 });
  await page.waitForFunction(() => document.fonts.status === "loaded" && [document, ...[...document.querySelectorAll(".host")].map((h) => h.shadowRoot)].flatMap((r) => r.getAnimations()).every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity), undefined, { timeout: 8000 });
  const lint = await page.evaluate((src) => { (0, eval)(src); const fs = window.__dc ? window.__dc.faces() : [...document.querySelectorAll(".host")].map((h, i) => [h.dataset.vk ?? h.title ?? String(i), h.shadowRoot.querySelector(".root")]); return dcLint(fs); }, ${JSON.stringify(lint)});
  const p = ${JSON.stringify(dir)} + "/" + ${JSON.stringify(name)} + "-" + th + ".png";
  await page.screenshot({ path: p, fullPage: true });
  out.push({ th, p, lint });
}
console.log("@@" + JSON.stringify(out));
`;
  const r = spawnSync("ego-browser", ["nodejs"], { input: js, encoding: "utf8", maxBuffer: 64 << 20 });
  spawnSync("ego-browser", ["nodejs"], { input: `await (await taskSpace(${JSON.stringify(space)})).finish({ keep: [] })`, encoding: "utf8" });
  const line = (r.stdout + r.stderr).split("\n").find((l) => l.startsWith("@@"));
  if (!line) throw new Error("ego 没截成：\n" + (r.stdout + r.stderr).trim().split("\n").slice(-8).join("\n"));
  const L = [];
  for (const x of JSON.parse(line.slice(2))) {
    L.push(`图 ${x.th}：${x.p}`);
    for (const l of x.lint) L.push(`  ${l.毛病}  ${l.格} · ${l.谁}  ${l.量}`);
    if (!x.lint.length) L.push("  自查：没量出截断、裁掉、出界、折行、单键独占一行");
  }
  return L.join("\n");
}

/* ---- 搭一个完整稿 ---- */
export function create(root, app, start, size = "390x844") {
  const dir = path.join(root, "docs/lab", app);
  if (fs.existsSync(path.join(dir, "app.json"))) throw new Error(`已经有了：${dir}`);
  const cands = ["docs/lab/tokens.css", "src/styles/tokens.css", "src/tokens.css", "styles/tokens.css"].filter((f) => fs.existsSync(path.join(root, f)));
  if (!cands.length) throw new Error(`没有 tokens.css：先从真主题文件抄值写 ${root}/docs/lab/tokens.css——角色名用 ${DIR}/Token.css 那张表，文件头写来源，项目没有的角色留空列「未定」、不拿默认值填，只出项目有的明暗。写好再跑这条。`);
  const tok = fs.readFileSync(path.join(root, cands[0]), "utf8"), themes = /\[data-theme="light"\]/.test(tok) ? ["dark", "light"] : ["dark"];
  const [w, h] = size.split("x").map(Number);
  fs.mkdirSync(path.join(dir, "n", start, "r1"), { recursive: true });
  fs.mkdirSync(path.join(dir, "kit"), { recursive: true });
  fs.writeFileSync(path.join(dir, "app.json"), JSON.stringify({ name: app, start, device: { w, h }, themes, tokens: "/" + cands[0], target: fs.existsSync(path.join(root, "pubspec.yaml")) ? "flutter" : "web" }, null, 2) + "\n");
  fs.writeFileSync(path.join(dir, "scenarios.js"), `// app 数据：形状照项目真 schema，值一律造（真实姓名、电话别进库）\nexport default [\n  { from: "新用户", data: {} },\n];\n`);
  fs.writeFileSync(path.join(dir, "n", start, "node.json"), JSON.stringify({ name: start, specs: [{ from: "默认" }] }, null, 2) + "\n");
  return `搭好了 ${path.relative(root, dir)}/（token ${cands[0]}，主题 ${themes.join("/")}）。下一步：写 n/${start}/r1/0-现状.js，然后 dc open ${root} ${app}`;
}
export function open(root, t) {
  const u = isPage(t) ? base(root) + pagePath(t) : `${base(root)}/docs/lab/${encodeURIComponent(t)}/`;
  spawnSync("/usr/bin/open", [u]);
  return u;
}

/* ---- 命令行 ---- */
async function main(argv) {
  const o = {}, a = [];
  for (let i = 0; i < argv.length; i++) argv[i].startsWith("--") ? (o[argv[i].slice(2)] = argv[++i]) : a.push(argv[i]);
  const [cmd, root_, ...rest] = a;
  if (!cmd || !root_) return console.log(USAGE);
  const root = fs.realpathSync(root_);
  const run = {
    tree: () => tree(root, rest[0]), read: () => read(root, rest[0], rest[1]), write: () => write(root, rest[0], rest[1], fs.readFileSync(0, "utf8"), o),
    check: () => check(root, rest[0], rest.slice(1)), shot: () => shot(root, rest[0], o), wait: () => wait(root, rest[0], o), say: () => say(root, rest[0], rest.slice(1).join(" "), o),
    claim: () => claim(root, rest[0], rest.slice(1), o), release: () => release(root, rest[0], rest.slice(1), o), ship: () => ship(root, ...rest),
    new: () => create(root, ...rest), open: () => open(root, rest[0]),
    import: () => { const r = spawnSync(process.execPath, [path.join(DIR, "stage/import.mjs"), root, ...rest], { stdio: "inherit" }); if (r.status) throw new Error("导入失败"); return ""; },
  }[cmd];
  if (!run) return console.log(USAGE);
  console.log(await run());
}
if (fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
