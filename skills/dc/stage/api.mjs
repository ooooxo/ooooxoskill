// 干什么：完整稿的服务端 /__dc/*（ADR 0001 P3）——树、读写一档（写前检查、留上一版、推热换）、检查、认领（租约）、标注分批送给认领它的会话、回话、实装记录、页面事件；
//        /docs/lab/<app>/ 发成引擎页。盯 app 目录（轮询 mtime）：文件一改就检查、留上一版、只推那一个文件给页面热换。
// 怎么跑：serve.mjs 里 stage({ ROOT, WATCH, STATE, json, body }) → { owns(路径), route(req, res, url), busy(), closing(why) }。命令行 dc.mjs 与 mcp.mjs 都是这套接口的壳。
// 需要什么：Node 18+，零依赖。STATE = LAB_STATE_DIR（lab.sh 给 ~/.local/state/dc-lab/<项目>.d）：现选档、每个文件的上一版。认领、批只在内存。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadApp, check, checkAll, missingRoles } from "./check.mjs";
import { evalSrc, vinfo, byV } from "./core.js";

const LEASE_MIN = 15;   // 认领多久没有任何调用就过期（会话断了自己放开）
const POLL_MS = 400;    // 有页面开着时多久看一次文件
const PREV_KEEP = 5;    // 每个文件留几版旧的
const SHARED = "共用";  // token、项目组件、场景、app.json 算一个节点，同一时间只给一个会话（ADR 0001 第 16 条）
const ENGINE = path.dirname(fileURLToPath(import.meta.url));
const STATIC = { "core.js": "text/javascript", "engine.js": "text/javascript", "lint.js": "text/javascript" };

class Http extends Error { constructor(code, msg) { super(msg); this.code = code; } }

export function stage({ ROOT, WATCH, STATE, json, body }) {
  if (!STATE) throw new Error("没有 LAB_STATE_DIR：用 lab.sh 起服务");
  fs.mkdirSync(STATE, { recursive: true });
  const PICKS = path.join(STATE, "picks.json");
  const picks = fs.existsSync(PICKS) ? JSON.parse(fs.readFileSync(PICKS, "utf8")) : {};
  const claims = new Map();   // app\0节点 → { session, at }
  const queue = [], waiters = [], conns = new Map(), working = new Map(), said = new Map();
  const errs = new Map();     // app\0文件 → 盯文件时查出来的 { errors, warnings }
  let seq = 0;

  const isApp = (a) => /^[^/\\.][^/\\]*$/.test(a) && fs.existsSync(path.join(WATCH, a, "app.json"));
  const dirOf = (a) => { if (!isApp(a)) throw new Http(404, `没有这个 app：${a}（docs/lab/<app>/app.json）`); return path.join(WATCH, a); };
  const apps = () => fs.readdirSync(WATCH).filter(isApp);
  const relOk = (f) => { if (!f || f.includes("..") || path.isAbsolute(f)) throw new Http(400, `文件路径不对：${f}`); return f; };
  const emit = (app, type, data) => { const s = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`; for (const [r, a] of conns) if (a === app) r.write(s); };

  /* ---- 认领：租约，任何带 session 的调用续租 ---- */
  const prune = () => { const t = Date.now() - LEASE_MIN * 60_000; for (const [k, v] of claims) if (v.at < t) claims.delete(k); };
  const touch = (s) => { if (!s) return; prune(); for (const v of claims.values()) if (v.session === s) v.at = Date.now(); };
  const nodeOf = (f) => f.match(/^n\/([^/]+)\//)?.[1] ?? SHARED;
  /* 嵌入关系（谁 use 了谁）：认领一个节点 = 认领它嵌着的整棵子树，子树里别人单独认领的除外 */
  function parents(A) {
    const up = {};
    for (const [n, x] of Object.entries(A.nodes)) for (const f of x.files) {
      for (const m of fs.readFileSync(path.join(A.dir, "n", n, f), "utf8").matchAll(/\buse\(\s*["'`]([^"'`]+)["'`]/g)) (up[m[1]] ??= new Set()).add(n);
    }
    return up;
  }
  function owner(app, n, up) {
    prune();
    const seen = new Set(), q = [n];
    while (q.length) {
      const x = q.shift();
      if (seen.has(x)) continue;
      seen.add(x);
      const c = claims.get(app + "\0" + x);
      if (c) return c.session;
      if (x !== SHARED) q.push(...(up?.[x] ?? []));
    }
    return null;
  }
  const claimsOf = (app) => (prune(), [...claims].filter(([k]) => k.startsWith(app + "\0")).map(([k, v]) => ({ node: k.split("\0")[1], session: v.session, at: new Date(v.at).toISOString() })));
  const hasClaims = (app, s) => claimsOf(app).some((c) => c.session === s);

  /* ---- 批：一批里的标注按节点归属拆开，各给认领它的会话；没人认领的给没认领任何东西的会话，都没有就排着（页面看得见） ---- */
  function hand() {
    for (let i = 0; i < waiters.length; ) {
      const w = waiters[i], solo = !hasClaims(w.app, w.session);
      const mine = queue.filter((b) => b.app === w.app && (b.session === w.session || (b.session === null && solo)));
      if (!mine.length) { i++; continue; }
      for (const b of mine) queue.splice(queue.indexOf(b), 1);
      working.set(w.app + "\0" + w.session, [...(working.get(w.app + "\0" + w.session) ?? []), ...mine.map((b) => b.batch)]);
      waiters.splice(i, 1);
      w.res.end(JSON.stringify(mine.map(({ app, session, ...b }) => b), null, 2) + "\n");
      emit(w.app, "queue", queueOf(w.app));
    }
  }
  const queueOf = (app) => ({ 排着: queue.filter((b) => b.app === app).map((b) => ({ batch: b.batch, session: b.session, n: b.标注.length })), 在改: [...working].filter(([k]) => k.startsWith(app + "\0")).map(([k, v]) => ({ session: k.split("\0")[1], batches: v })), 在听: waiters.filter((w) => w.app === app).map((w) => w.session) });

  /* ---- 上一版：每次改动前的内容存进 STATE/prev/<app>/<文件>/<时刻> ---- */
  const prevDir = (app, f) => path.join(STATE, "prev", app, f);
  function keepPrev(app, f, old) {
    if (old === undefined) return;
    const d = prevDir(app, f);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, String(Date.now())), old);
    for (const x of fs.readdirSync(d).sort().slice(0, -PREV_KEEP)) fs.rmSync(path.join(d, x));
  }
  const prevOf = (app, f) => { const d = prevDir(app, f); const xs = fs.existsSync(d) ? fs.readdirSync(d).sort() : []; return xs.length ? fs.readFileSync(path.join(d, xs.at(-1)), "utf8") : null; };

  /* ---- 盯文件：页面开着时轮询；内容记在内存里，改了就把旧内容存成上一版、检查、推给页面 ---- */
  const cache = new Map();   // 绝对路径 → { stamp, text }
  const stamp = (f) => { const s = fs.statSync(f, { throwIfNoEntry: false }); return s ? `${s.mtimeMs}:${s.size}` : ""; };
  const walk = (d, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith(".")) continue; const f = path.join(d, e.name); e.isDirectory() ? walk(f, out) : out.push(f); } return out; };
  function poll(first = false) {
    for (const app of apps()) {
      const dir = path.join(WATCH, app), now = new Set(walk(dir));
      const changed = [];
      for (const f of now) {
        const s = stamp(f), c = cache.get(f);
        if (c?.stamp === s) continue;
        const text = fs.readFileSync(f, "utf8");
        if (c && c.text === text) { c.stamp = s; continue; }
        if (!first) { keepPrev(app, path.relative(dir, f), c?.text); changed.push(path.relative(dir, f)); }
        cache.set(f, { stamp: s, text });
      }
      for (const f of [...cache.keys()]) if (f.startsWith(dir + path.sep) && !now.has(f)) { cache.delete(f); changed.push(path.relative(dir, f)); }
      if (!changed.length) continue;
      const A = loadApp(ROOT, dir);
      for (const f of changed) {
        const r = fs.existsSync(path.join(dir, f)) ? check(A, f) : { errors: [], warnings: [] };
        errs.set(app + "\0" + f, r);
        emit(app, "hot", { f, ...r });
        console.log(`完整稿 ${app}：${f}${r.errors.length ? ` 有 ${r.errors.length} 个错` : ""}`);
      }
    }
  }
  let pollT = null;
  const watchOn = () => { if (!pollT) { poll(true); pollT = setInterval(poll, POLL_MS); } };
  const watchOff = () => { if (!conns.size && pollT) { clearInterval(pollT); pollT = null; cache.clear(); } };

  /* ---- 给 agent 的树：一屏读完 ---- */
  function tree(app) {
    const A = loadApp(ROOT, dirOf(app)), up = parents(A), P = picks[app] ?? {};
    const kitUse = Object.fromEntries(Object.keys(A.kit).map((k) => [k, 0]));
    const nodes = {};
    for (const [n, x] of Object.entries(A.nodes)) {
      const vs = x.files.sort(byV).map((f) => {
        const src = fs.readFileSync(path.join(A.dir, "n", n, f), "utf8");
        for (const k of Object.keys(kitUse)) kitUse[k] += src.split(`kit.${k}(`).length - 1;
        let m = {};
        try { m = evalSrc(src, f); } catch (e) { m = { thesis: "（读不出来：" + e.message + "）" }; }
        return `${f} — ${m.name ?? ""}${m.thesis ? "：" + m.thesis : ""}`;
      });
      const pick = x.files.includes(P[n]) ? P[n] : defaultPick(x);
      const embeds = [...new Set(x.files.flatMap((f) => [...fs.readFileSync(path.join(A.dir, "n", n, f), "utf8").matchAll(/\buse\(\s*["'`]([^"'`]+)["'`]/g)].map((m) => m[1])))];
      const bad = Object.entries(Object.fromEntries([...errs].filter(([k]) => k.startsWith(`${app}\0n/${n}/`)))).filter(([, r]) => r.errors.length).map(([k]) => k.split("\0")[1]);
      nodes[n] = { 现选: pick, 已实装: x.json.shipped ? `${x.json.shipped.v}（${x.json.shipped.commit ?? "没记提交"}）` : undefined, 档: vs, 嵌: embeds.length ? embeds : undefined,
        源码: x.json.src, 认领: owner(app, n, up) ?? undefined, 排着的标注: queue.filter((b) => b.app === app).flatMap((b) => b.标注).filter((t) => t.节点 === n).length || undefined, 有错: bad.length ? bad : undefined };
    }
    return { app: A.app.name, 起点: A.app.start, 主题: A.app.themes, 目标: A.app.target, token: path.relative(ROOT, A.tokFile), 缺的token角色: missingRoles(A), 组件: kitUse, 节点: nodes, 认领: claimsOf(app), 批: queueOf(app) };
  }
  const defaultPick = (x) => x.json.shipped?.v ?? (x.files.includes(x.json.pick) ? x.json.pick : null) ?? x.files.sort(byV).filter((f) => vinfo(f).r === Math.max(...x.files.map((g) => vinfo(g).r)))[0];

  /* ---- 给页面的全量：源码都带上，页面自己求值 ---- */
  function bundle(app) {
    const A = loadApp(ROOT, dirOf(app)), rd = (f) => fs.readFileSync(path.join(A.dir, f), "utf8");
    const nodes = Object.fromEntries(Object.entries(A.nodes).map(([n, x]) => [n, { json: x.json, css: x.css, pick: x.files.includes(picks[app]?.[n]) ? picks[app][n] : defaultPick(x), files: Object.fromEntries(x.files.sort(byV).map((f) => [f, rd(`n/${n}/${f}`)])) }]));
    const bad = Object.fromEntries([...errs].filter(([k, r]) => k.startsWith(app + "\0") && r.errors.length).map(([k, r]) => [k.split("\0")[1], r.errors]));
    return { app: A.app, tokens: "/" + path.relative(ROOT, A.tokFile), scen: A.scen, kit: A.kit, nodes, claims: claimsOf(app), queue: queueOf(app), said: said.get(app) ?? null, errs: bad };
  }

  async function route(req, res, u) {
    const p = u.pathname, q = (k) => u.searchParams.get(k) ?? undefined, s = q("session") ?? "默认";
    try {
      if (!p.startsWith("/__dc/")) { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); return fs.createReadStream(path.join(ENGINE, "index.html")).pipe(res); }
      const name = p.slice(6);
      if (STATIC[name]) { res.writeHead(200, { "content-type": STATIC[name] + "; charset=utf-8", "cache-control": "no-store" }); return fs.createReadStream(path.join(ENGINE, name)).pipe(res); }
      touch(q("session"));
      const app = q("app");
      if (name === "apps") return json(res, apps());
      if (name === "tree") return json(res, tree(app));
      if (name === "bundle") return json(res, bundle(app));
      if (name === "read") {
        const f = path.join(dirOf(app), relOk(q("f")));
        if (!fs.existsSync(f)) throw new Http(404, `没有这个文件：${q("f")}`);
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); return res.end(fs.readFileSync(f, "utf8"));
      }
      if (name === "prev") { const t = prevOf(app, relOk(q("f"))); if (t === null) throw new Http(404, "这个文件还没有上一版"); res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); return res.end(t); }
      if (name === "check") {
        const A = loadApp(ROOT, dirOf(app));
        if (req.method === "POST") return json(res, check(A, relOk(q("f")), await body(req)));
        return json(res, q("f") ? { [q("f")]: check(A, relOk(q("f"))) } : checkAll(A));
      }
      if (name === "write" && req.method === "POST") {
        const dir = dirOf(app), f = relOk(q("f")), src = await body(req), n = nodeOf(f);
        const who = owner(app, n, parents(loadApp(ROOT, dir)));
        if (who && who !== s) throw new Http(409, `「${n}」归会话 ${who}，你（${s}）不能写；要改先请它 release，或等它的租约过期（${LEASE_MIN} 分钟没动静）`);
        const abs = path.join(dir, f);
        if (f.endsWith("/node.json") && !fs.existsSync(abs)) fs.mkdirSync(path.dirname(abs), { recursive: true });
        const r = check(loadApp(ROOT, dir), f, src);
        if (r.errors.length) return json(res, { ok: false, ...r }, 422);
        const old = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : undefined;
        if (old === src) return json(res, { ok: true, same: true, ...r });
        keepPrev(app, f, old);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, src);
        cache.set(abs, { stamp: stamp(abs), text: src });
        errs.set(app + "\0" + f, r);
        emit(app, "hot", { f, ...r });
        return json(res, { ok: true, ...r });
      }
      if (name === "claim" && req.method === "POST") {
        const ns = (q("node") ?? "").split(",").filter(Boolean), A = loadApp(ROOT, dirOf(app)), up = parents(A);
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
        const b = JSON.parse(await body(req)), up = parents(loadApp(ROOT, dirOf(app))), groups = new Map();
        for (const t of b.标注) { const w = owner(app, t.节点, up); groups.set(w, [...(groups.get(w) ?? []), t]); }
        if (!b.标注.length) groups.set(null, []);
        const out = [];
        for (const [w, ts] of groups) { const x = { ...b, 标注: ts, app, session: w, batch: ++seq, at: new Date().toISOString() }; queue.push(x); out.push({ batch: x.batch, session: w, n: ts.length, 序: ts.map((t) => t.序) }); }
        console.log(`完整稿 ${app} 第 ${out.map((x) => x.batch).join("、")} 批`);
        emit(app, "queue", queueOf(app)); hand();
        return json(res, out);
      }
      if (name === "wait") {
        dirOf(app);
        waiters.push({ res, app, session: s });
        res.on("close", () => { const i = waiters.findIndex((w) => w.res === res); if (i >= 0) waiters.splice(i, 1); emit(app, "queue", queueOf(app)); });
        emit(app, "queue", queueOf(app));
        return hand();
      }
      if (name === "say" && req.method === "POST") {
        const x = { text: (await body(req)).trim(), session: s, batches: working.get(app + "\0" + s) ?? [], at: new Date().toISOString() };
        working.delete(app + "\0" + s); said.set(app, x);
        emit(app, "say", x); emit(app, "queue", queueOf(app));
        return json(res, { ok: true, pages: [...conns.values()].filter((a) => a === app).length });
      }
      if (name === "ship" && req.method === "POST") {
        const dir = dirOf(app), n = q("node"), f = path.join(dir, "n", n, "node.json");
        if (!fs.existsSync(f)) throw new Http(404, `没有节点 ${n}`);
        if (!fs.existsSync(path.join(dir, "n", n, q("v")))) throw new Http(404, `节点 ${n} 没有档 ${q("v")}`);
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
      if (!(e instanceof Http)) console.log(e.stack);
      return json(res, { error: e.message }, e instanceof Http ? e.code : 500);
    }
  }

  return {
    /* /docs/lab/<app>/ 是引擎页 */
    owns: (p) => { const rel = path.relative(WATCH, path.join(ROOT, decodeURIComponent(p))); return p.endsWith("/") && !rel.includes(path.sep) && isApp(rel); },
    route, busy: () => conns.size > 0 || queue.length > 0,
    closing: (why) => { for (const w of waiters) w.res.end(JSON.stringify({ 关了: why }) + "\n"); },
  };
}
