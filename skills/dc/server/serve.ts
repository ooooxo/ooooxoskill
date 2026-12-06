// 干什么：dc 服务——托管项目目录（token、图这些静态件），/docs/lab/<app>/ 发完整稿，/__dc/* 走 api.ts；另管标注的参考图（贴图、链接取图）和状态快照。没人用了自己关。
// 怎么跑：本机 node 进程（开发工具，不进 Docker），用 lab.sh <项目根> 起（端口自动分、幂等、pid 与日志它管）。
// 需要什么：Node 23.6+（直接跑 .ts）。环境变量：LAB_PORT · LAB_WATCH（默认 docs/lab）· LAB_IDLE_MIN（默认 60）· LAB_STATE_DIR · LAB_IMG_DIR（参考图，不进仓库）。
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { stage } from "./api.ts";

const ROOT = path.resolve(process.argv[2] ?? ".");
const PORT = Number(process.env.LAB_PORT ?? 4777);
const WATCH = path.join(ROOT, process.env.LAB_WATCH ?? "docs/lab");
const IDLE_MIN = Number(process.env.LAB_IDLE_MIN ?? 60);
const IMG = process.env.LAB_IMG_DIR;
const IMG_EXT: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp" };
const VID_EXT: Record<string, string> = { "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov" };
const IMG_MAX = 20 * 1024 * 1024, VID_MAX = 200 * 1024 * 1024;
const GRAB_MS = 60_000;   // 取一个链接最多等多久（视频大，给宽一点）
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
};

if (!fs.statSync(WATCH, { throwIfNoEntry: false })?.isDirectory()) fs.mkdirSync(WATCH, { recursive: true });

const body = (req: IncomingMessage) => new Promise<string>((ok, no) => { let s = ""; req.setEncoding("utf8"); req.on("data", (c) => (s += c)); req.on("end", () => ok(s)); req.on("error", no); });
const raw = (req: IncomingMessage, max: number) => new Promise<Buffer>((ok, no) => { const cs: Buffer[] = []; let n = 0; req.on("data", (c: Buffer) => { n += c.length; if (n > max) { req.destroy(); no(new Error("too big")); } else cs.push(c); }); req.on("end", () => ok(Buffer.concat(cs))); req.on("error", no); });
const json = (res: ServerResponse, o: unknown, code = 200) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o) + "\n"); };

/* 参考图：按内容哈希起名，同一份只存一份；返回 { url 给页面, path 给 agent 用 Read 看 } */
type Ref = { kind: "img" | "video"; url: string; path: string; poster?: { url: string; path: string } | null };
function keep(buf: Buffer, ext: string) {
  const name = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16) + ext, f = path.join(IMG!, name);
  fs.mkdirSync(IMG!, { recursive: true });
  if (!fs.existsSync(f)) fs.writeFileSync(f, buf);
  return { url: "/__dc/img/" + name, path: f };
}
/* 视频抽一帧当封面（agent 读不了视频）：先取第 1 秒，太短取第 0 帧；没装 ffmpeg 就不给 */
function poster(v: { path: string }) {
  const out = v.path.replace(/\.[^.]+$/, ".jpg");
  for (const ss of ["1", "0"]) {
    if (fs.existsSync(out)) break;
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", ss, "-i", v.path, "-frames:v", "1", "-vf", "scale=720:-2", out], { timeout: 20_000 });
    if (r.error) { console.log("没有 ffmpeg，视频不出封面：", r.error.message); return null; }
  }
  return fs.existsSync(out) ? { url: "/__dc/img/" + path.basename(out), path: out } : null;
}
/* 链接 → 图 / 视频：直链按 content-type 存；网页读 og:video / og:image */
async function grab(link: string, depth = 0): Promise<Ref> {
  const r = await fetch(link, { redirect: "follow", signal: AbortSignal.timeout(GRAB_MS), headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36" } });
  if (!r.ok) throw new Error(`${r.status} ${link}`);
  const type = (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (IMG_EXT[type] || VID_EXT[type]) {
    const max = IMG_EXT[type] ? IMG_MAX : VID_MAX;
    if (Number(r.headers.get("content-length") ?? 0) > max) throw new Error(`太大，上限 ${max / 1048576}MB`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > max) throw new Error(`太大，上限 ${max / 1048576}MB`);
    if (IMG_EXT[type]) return { kind: "img", ...keep(buf, IMG_EXT[type]) };
    const v = keep(buf, VID_EXT[type]);
    return { kind: "video", ...v, poster: poster(v) };
  }
  if (type !== "text/html" || depth) throw new Error(`不是图也不是视频（${type || "没报类型"}）`);
  const html = (await r.text()).slice(0, 3_000_000);
  const meta = (k: string) => (html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']+)`, "i")) ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${k}["']`, "i")))?.[1];
  const abs = (u?: string) => u && new URL(u.replace(/&amp;/g, "&"), r.url).href;
  const vid = abs(meta("og:video:secure_url") ?? meta("og:video:url") ?? meta("og:video")), img = abs(meta("og:image:secure_url") ?? meta("og:image") ?? meta("twitter:image"));
  if (vid) { const got = await grab(vid, 1).catch(() => null); if (got) return got; }
  if (img) return grab(img, 1);
  throw new Error("这页没有 og:image / og:video，转不成图");
}

function serveFile(res: ServerResponse, p: string) {
  const f = path.join(ROOT, decodeURIComponent(p));
  if (f !== ROOT && !f.startsWith(ROOT + path.sep)) return json(res, { error: "出了根目录" }, 403);
  const st = fs.statSync(f, { throwIfNoEntry: false });
  if (!st?.isFile()) return json(res, { error: `没有这个文件：${p}` }, 404);
  res.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(f).pipe(res);
}

/* 状态快照（一批里的「快照」号 → 路线 + 数据）：截图 ?shot&st=<号> 走回那一步。只在内存 */
const snaps = new Map<string, unknown>();
const dc = stage({ ROOT, WATCH, STATE: process.env.LAB_STATE_DIR, json, body });

/* 自动关：没有页面开着、没批排队，连续 IDLE_MIN 分钟就退出。挂着的 agent 不算有人在用（会话常挂几天）；退出前告诉它关了，别重起 */
let busyAt = Date.now();
setInterval(() => {
  if (dc.busy()) return void (busyAt = Date.now());
  if (Date.now() - busyAt < IDLE_MIN * 60_000) return;
  const why = `闲了 ${IDLE_MIN} 分钟没人看，服务自己关了；要用时 lab.sh 再起（端口不变，页面刷新就接上）`;
  console.log(why);
  dc.closing(why);
  process.exit(0);
}, 10_000);

http.createServer(async (req, res) => {
  const u = new URL(req.url!, "http://x"), p = u.pathname;
  if (p === "/__dc/snap") {
    if (req.method === "POST") { for (const [k, v] of Object.entries(JSON.parse(await body(req)))) snaps.set(k, v); return json(res, { ok: true }); }
    const s = snaps.get(u.searchParams.get("id") ?? "");
    return s ? json(res, s) : json(res, { error: "没有这个快照（服务重启过就没了）" }, 404);
  }
  if (p === "/__dc/img" && req.method === "POST") {
    if (!IMG) return json(res, { error: "没配 LAB_IMG_DIR：用 lab.sh 起服务" }, 500);
    const ext = IMG_EXT[req.headers["content-type"] ?? ""];
    if (!ext) return json(res, { error: `只收 ${Object.keys(IMG_EXT).join(" / ")}，来的是 ${req.headers["content-type"]}` }, 415);
    const buf = await raw(req, IMG_MAX).catch(() => null);
    if (!buf) return json(res, { error: `图太大，上限 ${IMG_MAX / 1048576}MB` }, 413);
    return json(res, { kind: "img", ...keep(buf, ext) });
  }
  if (p === "/__dc/fetch" && req.method === "POST") {
    if (!IMG) return json(res, { error: "没配 LAB_IMG_DIR：用 lab.sh 起服务" }, 500);
    const link = (await body(req)).trim();
    if (!/^https?:\/\//.test(link)) return json(res, { error: "不是 http(s) 链接" }, 400);
    try { return json(res, { ...(await grab(link)), src: link }); }
    catch (e) { console.log("链接转不成图：", link, (e as Error).message); return json(res, { error: (e as Error).message }, 422); }
  }
  if (p.startsWith("/__dc/img/")) {
    const name = p.slice(10);
    if (!IMG || !/^[0-9a-f]{16}\.(png|jpg|gif|webp|mp4|webm|mov)$/.test(name)) return json(res, { error: "没有这张图" }, 404);
    res.writeHead(200, { "content-type": MIME[path.extname(name)], "cache-control": "max-age=31536000, immutable" });
    return fs.createReadStream(path.join(IMG, name)).on("error", () => res.end()).pipe(res);
  }
  if (p.startsWith("/__dc/") || dc.owns(p)) return dc.route(req, res, u);
  serveFile(res, p);
}).listen(PORT, "127.0.0.1", () => console.log(`dc 服务 http://127.0.0.1:${PORT}/  根 ${ROOT}  盯 ${path.relative(ROOT, WATCH)}  没人看 ${IDLE_MIN} 分钟自己关`));
