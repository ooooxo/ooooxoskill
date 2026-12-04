// 干什么：试验现有对照页的 render / 画面函数能不能脱离浏览器、在 Node 里对每条样本跑一遍（验证「写入时先试画」这条路）
// 怎么跑：node noderender.mjs <页面.html> …
// 需要什么：Node 18+；只读页面文件，不写任何东西
import fs from 'node:fs'; import vm from 'node:vm';
let pages = 0, loaded = 0, ok = 0, fail = 0, ms = 0; const why = new Map();
for (const f of process.argv.slice(2)) {
  const t = fs.readFileSync(f, 'utf8'); if (!t.includes('__lab/lab.js')) continue;
  const m = [...t.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((x) => x[1]).join('\n'); if (!m) continue;
  pages++;
  let cfg = null; const ICON = new Proxy({}, { get: () => '', set: () => true });
  const sb = { ICON, ic: () => '<svg></svg>', pa: (id, n) => `data-part="${id}" data-name="${n}"`, part: (id, n, h) => `<div data-part="${id}">${h}</div>`, labStart: (c) => { cfg = c; }, console: { log() {}, warn() {}, error() {} }, structuredClone, setTimeout: () => 0, clearTimeout() {}, Math, JSON, Date, Intl, URLSearchParams };
  sb.window = sb; sb.globalThis = sb;
  sb.HTMLElement = class {}; sb.customElements = { define() {}, get() {} };
  try { await vm.runInNewContext(`(async () => {${m}\n})()`, sb, { timeout: 5000 }); } catch (e) { why.set('载入：' + String(e.message).slice(0, 60), (why.get('载入：' + String(e.message).slice(0, 60)) ?? 0) + 1); continue; }
  await new Promise((r) => setImmediate(r));
  if (!cfg) { why.set('载入：没走到 labStart（顶层用了浏览器对象）', (why.get('载入：没走到 labStart（顶层用了浏览器对象）') ?? 0) + 1); continue; }
  loaded++;
  const PG = cfg.PAGES ?? [{ name: cfg.TOPIC, specs: cfg.SPECS, rounds: cfg.ROUNDS }];
  const nav = new Proxy({}, { get: (_, k) => (k === 'use' ? () => '' : () => {}) });
  const t0 = performance.now();
  for (const p of PG) for (const r of p.rounds ?? []) for (const v of r.list ?? []) for (const sp of p.specs ?? []) {
    try {
      if (v.flow) { const s = structuredClone(v.flow.state(sp)); const h = v.flow.screens[v.flow.start](s, nav, undefined); if (typeof h !== 'string') throw new Error('画面没返回字符串'); }
      else { const h = v.render(sp, { use: () => '' }); if (typeof h !== 'string') throw new Error('render 没返回字符串'); }
      ok++;
    } catch (e) { fail++; const k = '渲染：' + String(e.message).replace(/['"「」][^'"「」]*['"「」]/g, '…').slice(0, 50); why.set(k, (why.get(k) ?? 0) + 1); }
  }
  ms += performance.now() - t0;
}
console.log(`新式页面 ${pages} · 能在 Node 里载入 ${loaded} · 档×样本 渲染成功 ${ok} / 失败 ${fail}（成功率 ${(100 * ok / Math.max(1, ok + fail)).toFixed(1)}%）· 全部渲染共 ${ms.toFixed(0)}ms`);
for (const [k, n] of [...why].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log('  ', n, k);
