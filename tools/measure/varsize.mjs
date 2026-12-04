// 干什么：旧对照页里「一档自己的代码」占整页多少——每档 render / 流程函数 + 档样式的字数 vs 整页模块字数；估新格式（一档一文件、壳和样式复用）写一档要写多少
// 怎么跑：node varsize.mjs <项目根>/docs/lab/*.html
// 需要什么：Node 18+；只读页面、只出汇总数
import fs from "node:fs";
import vm from "node:vm";

const lab = fs.readFileSync(new URL("../../skills/dc/lab.js", import.meta.url), "utf8");
const helpers = lab.slice(lab.indexOf("const ICON = {"), lab.indexOf("\n", lab.indexOf("const part = ")));
const rows = [];
for (const f of process.argv.slice(2)) {
  const mod = [...fs.readFileSync(f, "utf8").matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const sb = { console, structuredClone, Math, JSON, Date, Intl, URLSearchParams, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
    localStorage: { getItem: () => null, setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: true, addEventListener() {} }),
    document: { documentElement: { dataset: {} }, querySelector: () => null, addEventListener() {} }, addEventListener() {}, location: { search: "" }, HTMLElement: class {}, customElements: { define() {}, get() {} } };
  sb.window = sb; sb.globalThis = sb;
  try {
    vm.runInNewContext(`${helpers}\nObject.assign(globalThis, { ICON, ic, pa, part, labStart: (c) => { globalThis.__cfg = c; } });`, sb);
    await vm.runInNewContext(`(async () => {${mod}\n})()`, sb, { timeout: 10_000 });
  } catch { continue; }
  const cfg = sb.__cfg;
  if (!cfg?.PAGES) continue;
  for (const p of cfg.PAGES) for (const r of p.rounds) for (const v of r.list) {
    const code = v.flow ? [...Object.values(v.flow.screens ?? {}), ...Object.values(v.flow.sheets ?? {}), ...Object.values(v.flow.on ?? {})].map(String).join("") : String(v.render ?? "");
    rows.push({ page: f, own: code.length + (v.css ?? "").length, round: (r.css ?? "").length, total: mod.length });
  }
}
const med = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const pages = [...new Set(rows.map((r) => r.page))];
console.log(`页 ${pages.length} · 档 ${rows.length}`);
console.log(`一档自己的代码（render / 流程函数 + 档样式）：中位 ${med(rows.map((r) => r.own))} 字`);
console.log(`那一轮共用样式：中位 ${med(rows.map((r) => r.round))} 字`);
console.log(`整页模块：中位 ${med(pages.map((p) => rows.find((r) => r.page === p).total))} 字`);
console.log(`一档自己的代码 / 整页：中位 ${(med(rows.map((r) => r.own / r.total)) * 100).toFixed(1)}%`);
