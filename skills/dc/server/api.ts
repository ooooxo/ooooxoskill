// 干什么：完整稿的服务端 /__dc/*——树、全量、编好的模块（一档 / 项目组件 / 场景 / 引擎源码）、读写一档（写前检查、留上一版、推热换）、检查、
//        认领（租约）、标注分批送给认领它的会话、done（这批改完了）、实装记录、页面事件。/docs/lab/<app>/ 发成引擎页。
//        盯 app 目录（轮询 mtime）：文件一改就检查、留上一版、只推那一个文件给页面热换。
// 怎么跑：serve.ts 里 stage({ ROOT, WATCH, STATE, json, body }) → { owns(路径), route(req, res, url), busy(), closing(why) }。cli.ts（和转给它的 mcp.mjs）是这套接口的壳。
// 需要什么：STATE = LAB_STATE_DIR（lab.sh 给 ~/.local/state/dc-lab/<项目>.d）：现选档、每个文件的上一版。认领、批只在内存。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadApp, check, checkAll, missingRoles, type App, type Result } from "./check.ts";
import { compile, stripTs, hashOf } from "./compile.ts";
import { vinfo, linksIn, kitsIn } from "../web/core.ts";

const LEASE_MIN = 15;   // 认领多久没有任何调用就过期（会话断了自己放开）
const POLL_MS = Number(process.env.LAB_POLL_MS ?? 400);   // 有页面开着时多久看一次文件
const PREV_KEEP = 5;    // 每个文件留几版旧的
const SHARED = "共用";  // token、项目组件、场景、app.json 算一个节点，同一时间只给一个会话
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, "../web");
const VUE = path.join(HERE, "../node_modules/vue/dist/vue.runtime.esm-browser.js");   // 开发版：带热更新运行时（只改模板时原地换 render，组件状态不丢）

class Http extends Error { code: number; constructor(code: number, msg: string) { super(msg); this.code = code; } }
type Json = (res: ServerResponse, o: unknown, code?: number) => void;
type Batch = { app: string; session: string | null; batch: number; at: string; 标注: { 节点: string; 序: number }[]; [k: string]: unknown };

export function stage({ ROOT, WATCH, STATE, json, body }: { ROOT: string; WATCH: string; STATE?: string; json: Json; body: (r: IncomingMessage) => Promise<string> }) {
  if (!STATE) throw new Error("没有 LAB_STATE_DIR：用 lab.sh 起服务");
  fs.mkdirSync(STATE, { recursive: true });
  const PICKS = path.join(STATE, "picks.json");
  const picks: Record<string, Record<string, string>> = fs.existsSync(PICKS) ? JSON.parse(fs.readFileSync(PICKS, "utf8")) : {};
  const claims = new Map<string, { session: string; at: number }>();   // app\0节点 → 谁
  const waiters: { res: ServerResponse; app: string; session: string }[] = [], conns = new Map<ServerResponse, string>();
  const errs = new Map<string, Result>();     // app\0文件 → 盯文件时查出来的
  const oops: Record<string, Record<string, { stamp: string; lines: string[] }>> = {};   // app → 文件 → 页面上跑出来、还没交给 agent 的错（stamp：报上来那一刻文件的样子）
  /* 批（排着、在改）和批号落盘，重起读回：页面拿它对账已发标注，丢了 agent 收不到、页面上也悄悄没了；批号重了会被新一批的 done 误摘 */
  const QF = path.join(STATE, "queue.json");
  const Q0: { seq: number; queue: Batch[]; working: [string, number[]][] } = fs.existsSync(QF) ? JSON.parse(fs.readFileSync(QF, "utf8")) : { seq: 0, queue: [], working: [] };
  const queue = Q0.queue, working = new Map(Q0.working);
  let seq = Q0.seq;
  const saveQ = () => fs.writeFileSync(QF, JSON.stringify({ seq, queue, working: [...working] }));
  const calls = new Map<string, number>();   // 会话 → 最近一次调用
  for (const k of working.keys()) calls.set(k.split("\0")[1], Date.now());   // 重起前在改的会话：从现在起再给一个租约

  const isApp = (a: string) => /^[^/\\.][^/\\]*$/.test(a) && fs.existsSync(path.join(WATCH, a, "app.json"));
  const dirOf = (a?: string) => { if (!a || !isApp(a)) throw new Http(404, `没有这个 app：${a}（docs/lab/<app>/app.json）`); return path.join(WATCH, a); };
  const appOf = (a?: string) => loadApp(ROOT, dirOf(a));
  const apps = () => fs.readdirSync(WATCH).filter(isApp);
  const relOk = (f?: string) => { if (!f || f.includes("..") || path.isAbsolute(f)) throw new Http(400, `文件路径不对：${f}`); return f; };
  const emit = (app: string, type: string, data: unknown) => { const s = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`; for (const [r, a] of conns) if (a === app) r.write(s); };

  /* ---- 认领：租约，任何带 session 的调用续租 ---- */
  const prune = () => { const t = Date.now() - LEASE_MIN * 60_000; for (const [k, v] of claims) if (v.at < t) claims.delete(k); };
  const touch = (s?: string) => { if (!s) return; calls.set(s, Date.now()); prune(); for (const v of claims.values()) if (v.session === s) v.at = Date.now(); };
  const nodeOf = (f: string) => f.match(/^n\/([^/]+)\//)?.[1] ?? SHARED;
  const srcOf = (A: App, n: string, f: string) => fs.readFileSync(path.join(A.dir, "n", n, f), "utf8");
  /* 嵌入关系（谁 <Node> 了谁）：认领一个节点 = 认领它嵌着的整棵子树，子树里别人单独认领的除外 */
  function parents(A: App) {
    const up: Record<string, Set<string>> = {};
    for (const [n, x] of Object.entries(A.nodes)) for (const f of x.files) for (const [to, k] of linksIn(srcOf(A, n, f))) if (k === "use") (up[to] ??= new Set()).add(n);
    return up;
  }
  function owner(app: string, n: string, up?: Record<string, Set<string>>) {
    prune();
    const seen = new Set<string>(), q = [n];
    while (q.length) {
      const x = q.shift()!;
      if (seen.has(x)) continue;
      seen.add(x);
      const c = claims.get(app + "\0" + x);
      if (c) return c.session;
      if (x !== SHARED) q.push(...(up?.[x] ?? []));
    }
    return null;
  }
  const claimsOf = (app: string) => (prune(), [...claims].filter(([k]) => k.startsWith(app + "\0")).map(([k, v]) => ({ node: k.split("\0")[1], session: v.session, at: new Date(v.at).toISOString() })));
  const hasClaims = (app: string, s: string) => claimsOf(app).some((c) => c.session === s);

  /* ---- 批：一批里的标注按节点归属拆开，各给认领它的会话；没人认领的给没认领任何东西的会话，都没有就排着（页面看得见） ---- */
  function hand() {
    for (let i = 0; i < waiters.length; ) {
      const w = waiters[i], solo = !hasClaims(w.app, w.session);
      const mine = queue.filter((b) => b.app === w.app && (b.session === w.session || (b.session === null && solo)));
      if (!mine.length) { i++; continue; }
      for (const b of mine) queue.splice(queue.indexOf(b), 1);
      const key = w.app + "\0" + w.session;
      working.set(key, [...(working.get(key) ?? []), ...mine.map((b) => b.batch)]);
      waiters.splice(i, 1);
      w.res.end(JSON.stringify(mine.map(({ app, session, ...b }) => b), null, 2) + "\n");
      saveQ();
      emit(w.app, "queue", queueOf(w.app));
    }
  }
  /* 页面拿「排着 + 在改」对账已发标注：领了批、租约那么久没任何调用也没挂着等的会话算断了，它的批不再算在改 */
  function dropDead() {
    const t = Date.now() - LEASE_MIN * 60_000;
    for (const k of working.keys()) { const [app, s] = k.split("\0"); if ((calls.get(s) ?? 0) < t && !waiters.some((w) => w.app === app && w.session === s)) { working.delete(k); saveQ(); } }
  }
  const queueOf = (app: string) => (dropDead(), { 排着: queue.filter((b) => b.app === app).map((b) => ({ batch: b.batch, session: b.session, n: b.标注.length })),
    在改: [...working].filter(([k]) => k.startsWith(app + "\0")).map(([k, v]) => ({ session: k.split("\0")[1], batches: v })), 在听: waiters.filter((w) => w.app === app).map((w) => w.session) });

  /* ---- 上一版：每次改动前的内容存进 STATE/prev/<app>/<文件>/<时刻> ---- */
  const prevDir = (app: string, f: string) => path.join(STATE!, "prev", app, f);
  function keepPrev(app: string, f: string, old?: string) {
    if (old === undefined) return;
    const d = prevDir(app, f);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, String(Date.now())), old);
    for (const x of fs.readdirSync(d).sort().slice(0, -PREV_KEEP)) fs.rmSync(path.join(d, x));
  }
  const prevOf = (app: string, f: string) => { const d = prevDir(app, f); const xs = fs.existsSync(d) ? fs.readdirSync(d).sort() : []; return xs.length ? fs.readFileSync(path.join(d, xs.at(-1)!), "utf8") : null; };

  /* ---- 盯文件：页面开着时轮询；改了就把旧内容存成上一版、检查、推给页面。app 目录外的 token 文件也盯（推 @tokens）；台子自己的 web/ 改了，开着的页面整页刷新 ---- */
  const cache = new Map<string, { stamp: string; text: string }>();
  const stamp = (f: string) => { const s = fs.statSync(f, { throwIfNoEntry: false }); return s ? `${s.mtimeMs}:${s.size}` : ""; };
  const walk = (d: string, out: string[] = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith(".")) continue; const f = path.join(d, e.name); e.isDirectory() ? walk(f, out) : out.push(f); } return out; };
  let polling = false, webStamp = "";
  const tokFileOf = (dir: string) => { const t = JSON.parse(fs.readFileSync(path.join(dir, "app.json"), "utf8")).tokens as string; return t.startsWith("/") ? path.join(ROOT, t) : path.join(dir, t); };
  async function poll(first = false) {
    if (polling) return;
    polling = true;
    try {
      const web = walk(WEB).map(stamp).join("|");
      if (!first && web !== webStamp) { for (const r of conns.keys()) r.write("event: reload\ndata: {}\n\n"); console.log("台子改了：开着的页面刷新"); }
      webStamp = web;
      for (const app of new Set(conns.values())) {
        const dir = path.join(WATCH, app), tok = tokFileOf(dir), now = new Set([...walk(dir), tok]), changed: string[] = [];
        const rel = (f: string) => (f === tok && !f.startsWith(dir + path.sep) ? "@tokens" : path.relative(dir, f));
        for (const f of now) {
          const s = stamp(f), c = cache.get(f);
          if (c?.stamp === s) continue;
          const text = fs.readFileSync(f, "utf8");
          if (c && c.text === text) { c.stamp = s; continue; }
          if (!first) { if (rel(f) !== "@tokens") keepPrev(app, rel(f), c?.text); changed.push(rel(f)); }
          cache.set(f, { stamp: s, text });
        }
        for (const f of [...cache.keys()]) if (f.startsWith(dir + path.sep) && !now.has(f)) { cache.delete(f); changed.push(rel(f)); }
        if (!changed.length) continue;
        const A = loadApp(ROOT, dir);
        for (const f of changed) {
          const r = f !== "@tokens" && fs.existsSync(path.join(dir, f)) ? await check(A, f) : { errors: [], warnings: [] };
          errs.set(app + "\0" + f, { errors: r.errors, warnings: r.warnings });
          emit(app, "hot", { f, errors: r.errors });
          console.log(`完整稿 ${app}：${f}${r.errors.length ? ` 有 ${r.errors.length} 个错` : ""}`);
        }
        const bad = Object.fromEntries(changed.map((f) => [f, errs.get(app + "\0" + f)?.errors ?? []]).filter(([, e]) => e.length));
        if (Object.keys(bad).length) wakeErr(app, bad);
      }
    } catch (e) { console.log("盯文件出错：", (e as Error).stack); }
    finally { polling = false; }
  }
  let pollT: NodeJS.Timeout | null = null;
  const watchOn = () => { if (!pollT) { poll(true); pollT = setInterval(poll, POLL_MS); } };
  const watchOff = () => { if (!conns.size && pollT) { clearInterval(pollT); pollT = null; cache.clear(); } };

  const defaultPick = (x: App["nodes"][string]) => {
    if (x.json.shipped?.v && x.files.includes(x.json.shipped.v)) return x.json.shipped.v;
    const top = Math.max(...x.files.map((g) => vinfo(g).r));
    return x.files.find((f) => vinfo(f).r === top) ?? null;
  };
  const pickOf = (app: string, x: App["nodes"][string], n: string) => (x.files.includes(picks[app]?.[n]) ? picks[app][n] : defaultPick(x));
  /* 全量查一遍这个 app（几秒）：agent 用 Write / 脚本直接落盘的档，盯文件那条路要等页面开着、等下一轮轮询才查得到，
     树和 wait 都先过这一遍，别让「刚写完、还没查」的档显示成干净（2026-12-06：四档引用没声明的变量，树里没报、用户在页面上先看见） */
  async function audit(app: string) {
    const out = await checkAll(appOf(app), false);
    for (const k of [...errs.keys()]) if (k.startsWith(app + "\0")) errs.delete(k);
    for (const [f, r] of Object.entries(out)) errs.set(app + "\0" + f, r);
    return Object.fromEntries(Object.entries(out).filter(([, r]) => r.errors.length).map(([f, r]) => [f, r.errors]));
  }
  /* 挂着 wait 的 agent：查出错就叫醒，回 { 有错: { 文件: [错…] } }（标注批照旧排着，改完再挂就拿到） */
  function wakeErr(app: string, bad: Record<string, string[]>) {
    let woke = 0;
    for (let i = 0; i < waiters.length; ) {
      const w = waiters[i];
      if (w.app !== app) { i++; continue; }
      waiters.splice(i, 1);
      w.res.end(JSON.stringify({ 有错: bad }, null, 1) + "\n");
      woke++;
    }
    emit(app, "queue", queueOf(app));
    return woke;
  }
  /* 页面报上来、还算数的错：那个文件之后改过的不算（还抛的话页面热换完会再报） */
  function oopsOf(app: string) {
    const m = oops[app] ?? {};
    for (const [f, x] of Object.entries(m)) if (stamp(path.join(WATCH, app, f)) !== x.stamp) delete m[f];
    return Object.fromEntries(Object.entries(m).map(([f, x]) => [f, x.lines]));
  }
  const fileErrs = (app: string, prefix: string) => [...errs].filter(([k, r]) => k.startsWith(`${app}\0${prefix}`) && r.errors.length).map(([k]) => k.split("\0")[1]);

  /* ---- 给 agent 的树：一屏读完 ---- */
  function tree(app: string) {
    const A = appOf(app), up = parents(A);
    const kitUse = Object.fromEntries(Object.keys(A.kit).map((k) => [k, 0]));
    const nodes: Record<string, unknown> = {};
    for (const [n, x] of Object.entries(A.nodes)) {
      const embeds = new Set<string>();
      const vs = x.files.map((f) => {
        const src = srcOf(A, n, f);
        for (const k of kitsIn(src)) if (k in kitUse) kitUse[k]++;
        for (const [to, k] of linksIn(src)) if (k === "use") embeds.add(to);
        let m: Record<string, unknown> = {};
        try { m = compile(src, `n/${n}/${f}`).meta; } catch (e) { m = { thesis: "（编不过：" + (e as Error).message + "）" }; }
        return `${f} — ${m.name ?? ""}${m.thesis ? "：" + m.thesis : ""}`;
      });
      const bad = fileErrs(app, `n/${n}/`);
      nodes[n] = { 现选: pickOf(app, x, n), 已实装: x.json.shipped ? `${x.json.shipped.v}（${x.json.shipped.commit ?? "没记提交"}）` : undefined, 档: vs, 嵌: embeds.size ? [...embeds] : undefined,
        源码: x.json.src, 认领: owner(app, n, up) ?? undefined, 排着的标注: queue.filter((b) => b.app === app).flatMap((b) => b.标注).filter((t) => t.节点 === n).length || undefined, 有错: bad.length ? bad : undefined };
    }
    return { app: A.app.name, 起点: A.app.start, 主题: A.app.themes, 目标: A.app.target, token: path.relative(ROOT, A.tokFile), 缺的token角色: missingRoles(A), 组件: kitUse, 节点: nodes, 认领: claimsOf(app), 批: queueOf(app), 页面报错: oopsOf(app) };
  }

  /* ---- 给页面的全量：每个文件的版本号、<dc> 块、样式原文；模块按版本号另取 ---- */
  /* links / kits：源码里写死的连线和用到的项目组件，台子据此排清单、替人走到不在屏上的节点；t：改动时间，页面一打开落在最近改的那档 */
  function entry(src: string, rel: string) {
    const refs = { links: linksIn(src), kits: kitsIn(src) };
    try { const c = compile(src, rel); return { v: c.v, cv: c.cv, sv: c.sv, meta: c.meta, css: c.css, ...refs }; }
    catch (e) { return { v: hashOf(src), cv: "", sv: "", meta: {}, css: "", err: (e as Error).message, ...refs }; }
  }
  function bundle(app: string) {
    const A = appOf(app);
    const nodes = Object.fromEntries(Object.entries(A.nodes).map(([n, x]) => [n, { json: x.json, css: x.css, pick: pickOf(app, x, n), files: Object.fromEntries(x.files.map((f) => [f, { ...entry(srcOf(A, n, f), `n/${n}/${f}`), t: fs.statSync(path.join(A.dir, "n", n, f)).mtimeMs }])) }]));
    const kit = Object.fromEntries(Object.entries(A.kit).map(([k, s]) => [k, entry(s, `kit/${k}.vue`)]));
    const bad = Object.fromEntries([...errs].filter(([k, r]) => k.startsWith(app + "\0") && r.errors.length).map(([k, r]) => [k.split("\0")[1], r.errors]));
    return { app: A.app, tokens: "/" + path.relative(ROOT, A.tokFile), scen: hashOf(A.scen), kit, nodes, claims: claimsOf(app), queue: queueOf(app), errs: bad };
  }
  /* 一个文件编好的模块（浏览器用：from "vue" / "dc" 由页面的 import map 接）；prev=1 取上一版 */
  function moduleOf(app: string, f: string, prev: boolean): { code: string; cv: string } {
    const A = appOf(app);
    const src = prev ? prevOf(app, f) : fs.existsSync(path.join(A.dir, f)) ? fs.readFileSync(path.join(A.dir, f), "utf8") : null;
    if (src === null) throw new Http(404, prev ? "这个文件还没有上一版" : `没有这个文件：${f}`);
    if (f === "scenarios.ts") return { code: stripTs(src, f), cv: hashOf(src) };
    try { const c = compile(src, f); return { code: c.code, cv: c.cv }; } catch (e) { throw new Http(422, (e as Error).message); }
  }
  const send = (res: ServerResponse, type: string, text: string, cache = "no-store") => { res.writeHead(200, { "content-type": type + "; charset=utf-8", "cache-control": cache }); res.end(text); };

  async function route(req: IncomingMessage, res: ServerResponse, u: URL) {
    const p = u.pathname, q = (k: string) => u.searchParams.get(k) ?? undefined, s = q("session") ?? "默认";
    try {
      if (!p.startsWith("/__dc/")) return send(res, "text/html", fs.readFileSync(path.join(WEB, "index.html"), "utf8"));
      const name = p.slice(6);
      /* 引擎、台子界面：.ts 去类型、.vue 编好（顺带导出样式，台子塞进自己的影子） */
      if (name === "vue.js") return send(res, "text/javascript", fs.readFileSync(VUE, "utf8"));   // 不缓存：换过版本（生产版 → 开发版）浏览器就该拿新的
      if (name.startsWith("web/")) {
        const f = path.join(WEB, decodeURIComponent(name.slice(4)));
        if (!f.startsWith(WEB + path.sep) || !fs.existsSync(f)) throw new Http(404, `没有 ${name}`);
        const src = fs.readFileSync(f, "utf8");
        if (f.endsWith(".ts")) return send(res, "text/javascript", stripTs(src, name));
        if (f.endsWith(".vue")) { const c = compile(src, name); return send(res, "text/javascript", c.code + `\nexport const css = ${JSON.stringify(c.css)};`); }
        throw new Http(404, `没有 ${name}`);
      }
      if (name === "ping") return json(res, { root: ROOT, watch: path.relative(ROOT, WATCH), pages: conns.size, waiters: waiters.length });
      touch(q("session"));
      const app = q("app")!;
      if (name === "apps") return json(res, apps());
      if (name === "tree") { await audit(app); return json(res, tree(app)); }
      if (name === "bundle") return json(res, bundle(app));
      if (name === "mod") {   // v 是页面要的版本：盘上已经又改了（对不上）就别让浏览器按这个地址永久缓存
        const m = moduleOf(app, relOk(q("f")), q("prev") === "1");
        return send(res, "text/javascript", m.code, !q("prev") && m.cv === q("v") ? "max-age=31536000, immutable" : "no-store");
      }
      if (name === "prev") { const t = prevOf(app, relOk(q("f"))); if (t === null) throw new Http(404, "这个文件还没有上一版"); return json(res, entry(t, q("f")!)); }
      if (name === "read") {
        const f = path.join(dirOf(app), relOk(q("f")));
        if (!fs.existsSync(f)) throw new Http(404, `没有这个文件：${q("f")}`);
        return send(res, "text/plain", fs.readFileSync(f, "utf8"));
      }
      if (name === "check") {
        const A = appOf(app);
        if (req.method === "POST") return json(res, await check(A, relOk(q("f")), await body(req)));
        if (q("f")) { const r = await check(A, relOk(q("f"))); return json(res, { [q("f")!]: { errors: r.errors, warnings: r.warnings } }); }
        return json(res, await checkAll(A, q("deep") === "1"));
      }
      if (name === "write" && req.method === "POST") {
        const dir = dirOf(app), f = relOk(q("f")), src = await body(req), n = nodeOf(f);
        const who = owner(app, n, parents(loadApp(ROOT, dir)));
        if (who && who !== s) throw new Http(409, `「${n}」归会话 ${who}，你（${s}）不能写；要改先请它 release，或等它的租约过期（${LEASE_MIN} 分钟没动静）`);
        const abs = path.join(dir, f);
        if (f.endsWith("/node.json") && !fs.existsSync(abs)) fs.mkdirSync(path.dirname(abs), { recursive: true });
        const r = await check(loadApp(ROOT, dir), f, src);
        if (r.errors.length) return json(res, { ok: false, errors: r.errors, warnings: r.warnings }, 422);
        const old = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : undefined;
        if (old === src) return json(res, { ok: true, same: true, errors: [], warnings: r.warnings });
        keepPrev(app, f, old);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, src);
        cache.set(abs, { stamp: stamp(abs), text: src });
        errs.set(app + "\0" + f, { errors: [], warnings: r.warnings });
        emit(app, "hot", { f, errors: [] });
        return json(res, { ok: true, errors: [], warnings: r.warnings });
      }
      if (name === "claim" && req.method === "POST") {
        const ns = (q("node") ?? "").split(",").filter(Boolean), A = appOf(app), up = parents(A);
        const bad = ns.filter((n) => n !== SHARED && !A.nodes[n]);
        if (bad.length) throw new Http(404, `没有这些节点：${bad.join("、")}`);
        const taken = ns.map((n) => [n, claims.get(app + "\0" + n)?.session ?? owner(app, n, up)]).filter(([, w]) => w && w !== s);
        if (taken.length) throw new Http(409, taken.map(([n, w]) => `「${n}」已归会话 ${w}`).join("；"));
        for (const n of ns) claims.set(app + "\0" + n, { session: s, at: Date.now() });
        emit(app, "claims", claimsOf(app)); hand();
        return json(res, { ok: true, 认领: claimsOf(app).filter((c) => c.session === s).map((c) => c.node), 租约分钟: LEASE_MIN });
      }
      if (name === "release" && req.method === "POST") {
        const ns = (q("node") ?? "").split(",").filter(Boolean);
        for (const [k, v] of claims) if (k.startsWith(app + "\0") && v.session === s && (!ns.length || ns.includes(k.split("\0")[1]))) claims.delete(k);
        emit(app, "claims", claimsOf(app)); hand();
        return json(res, { ok: true });
      }
      if (name === "pick" && req.method === "POST") {
        const { node, v } = JSON.parse(await body(req));
        (picks[app] ??= {})[node] = v;
        fs.writeFileSync(PICKS, JSON.stringify(picks, null, 1));
        emit(app, "pick", { node, v });
        return json(res, { ok: true });
      }
      if (name === "send" && req.method === "POST") {
        dirOf(app);
        const b = JSON.parse(await body(req)), up = parents(appOf(app)), groups = new Map<string | null, Batch["标注"]>();
        for (const t of b.标注) { const w = owner(app, t.节点, up); groups.set(w, [...(groups.get(w) ?? []), t]); }
        if (!b.标注.length) groups.set(null, []);
        const out = [];
        for (const [w, ts] of groups) { const x: Batch = { ...b, 标注: ts, app, session: w, batch: ++seq, at: new Date().toISOString() }; queue.push(x); out.push({ batch: x.batch, session: w, n: ts.length, 序: ts.map((t) => t.序) }); }
        saveQ();
        console.log(`完整稿 ${app} 第 ${out.map((x) => x.batch).join("、")} 批`);
        emit(app, "queue", queueOf(app)); hand();
        return json(res, out);
      }
      if (name === "wait") {
        dirOf(app);
        const bad = await audit(app);
        for (const [f, e] of Object.entries(oopsOf(app))) bad[f] = [...(bad[f] ?? []), ...e];   // 没人挂着时页面报上来的：这一次交出去
        delete oops[app];
        if (Object.keys(bad).length) return json(res, { 有错: bad });
        if (working.delete(app + "\0" + s)) saveQ();   // 又来等了 = 上一批改完了，忘了 done 也算
        waiters.push({ res, app, session: s });
        res.on("close", () => { const i = waiters.findIndex((w) => w.res === res); if (i >= 0) waiters.splice(i, 1); emit(app, "queue", queueOf(app)); });
        emit(app, "queue", queueOf(app));
        return hand();
      }
      /* 页面上跑出来的错（档在页面里渲染、点按、定时器里抛的；写入检查只画初始那一下，查不到）：当场叫醒挂着的 wait，没人挂着就留到下一次 wait / tree */
      if (name === "oops" && req.method === "POST") {
        dirOf(app);
        const x = JSON.parse(await body(req)), f = relOk(x.文件);
        const line = `页面上抛了（${[x.在哪, x.路线, x.场景 && `场景「${x.场景}」`].filter(Boolean).join("，")}）：${x.错}`;
        oopsOf(app);
        const e = ((oops[app] ??= {})[f] ??= { stamp: stamp(path.join(WATCH, app, f)), lines: [] });
        if (!e.lines.includes(line)) e.lines.push(line);
        console.log(`完整稿 ${app}：${f} ${line}`);
        if (wakeErr(app, oopsOf(app))) delete oops[app];
        return json(res, { ok: true });
      }
      /* 这一批改完了：页面上答过的标注消失；不带话（用户不看回话） */
      if (name === "done" && req.method === "POST") {
        const batches = working.get(app + "\0" + s) ?? [];
        working.delete(app + "\0" + s); saveQ();
        emit(app, "queue", queueOf(app));   // 页面拿它对账，答过的标注消失
        return json(res, { ok: true, batches, pages: [...conns.values()].filter((a) => a === app).length });
      }
      if (name === "ship" && req.method === "POST") {
        const dir = dirOf(app), n = q("node")!, f = path.join(dir, "n", n, "node.json");
        if (!fs.existsSync(f)) throw new Http(404, `没有节点 ${n}`);
        if (!fs.existsSync(path.join(dir, "n", n, q("v")!))) throw new Http(404, `节点 ${n} 没有档 ${q("v")}`);
        const old = fs.readFileSync(f, "utf8"), j = JSON.parse(old);
        j.shipped = { v: q("v"), commit: q("commit"), at: new Date().toISOString().slice(0, 10) };
        keepPrev(app, `n/${n}/node.json`, old);
        fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n");
        return json(res, { ok: true, shipped: j.shipped });
      }
      if (name === "events") {
        dirOf(app);
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
        res.write(`event: hello\ndata: {}\n\n`);
        conns.set(res, app); watchOn();
        const ping = setInterval(() => res.write("event: ping\ndata: {}\n\n"), 20_000);
        return res.on("close", () => { clearInterval(ping); conns.delete(res); watchOff(); });
      }
      throw new Http(404, `没有这个接口：${p}`);
    } catch (e) {
      if (!(e instanceof Http)) console.log((e as Error).stack);
      return json(res, { error: (e as Error).message }, e instanceof Http ? e.code : 500);
    }
  }

  return {
    owns: (p: string) => { const rel = path.relative(WATCH, path.join(ROOT, decodeURIComponent(p))); return p.endsWith("/") && !rel.includes(path.sep) && isApp(rel); },
    route, busy: () => conns.size > 0 || queue.length > 0,
    closing: (why: string) => { for (const w of waiters) w.res.end(JSON.stringify({ 关了: why }) + "\n"); },
  };
}
