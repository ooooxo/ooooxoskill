// 干什么：dc 的 MCP 薄壳——每个工具调用转成一次 `dc <命令>`（cli.ts），跑完就退：dc_tree / read / write / check / shot（直接回图）/ done / claim / release / ship。等标注仍用命令行 dc wait 挂后台。
//        这个进程每个 Claude 会话常驻一个，所以写成纯 JS、不载 TS：Node 跑 .ts 要多载一份去类型的 WASM（实测常驻多 22MB 起）。
// 怎么跑：claude mcp add -s user dc -- node ~/.claude/skills/dc/mcp.mjs   （stdio，一行一条 JSON-RPC）
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const DC = path.join(path.dirname(fileURLToPath(import.meta.url)), "dc");
/* 跑一次 dc；出错时 dc 把原因打在 stderr（写入检查没过的每一条都在里面） */
const dc = (args, input = "") => new Promise((ok, no) => {
  const c = execFile(DC, args, { maxBuffer: 64 << 20 }, (e, out, err) => (e ? no(new Error((err || out || e.message).trim())) : ok(out.trim())));
  c.stdin.end(input);
});
const sess = (a) => (a.session ? ["--session", a.session] : []);

const P = { projectPath: { type: "string", description: "项目根（绝对路径）" }, app: { type: "string", description: "docs/lab/<app>/ 的 app 名" } };
const S = { session: { type: "string", description: "会话名：几个会话改同一个 app 时各用各的（默认「默认」）" } };
const LIST = { type: "array", items: { type: "string" } };
const tool = (name, description, props, required, run) => ({ name, description, inputSchema: { type: "object", properties: props, required }, run });
const TOOLS = [
  tool("dc_tree", "完整稿的树：节点、各档名与论点、现选、已实装、嵌入关系、认领、排着的标注、有错的文件、缺的 token 角色", P, ["projectPath", "app"], (a) => dc(["tree", a.projectPath, a.app])),
  tool("dc_read", "读一个文件（一档 n/<节点>/r<轮>/<序>-<名>.vue、node.css、kit/<名>.vue …）", { ...P, file: { type: "string" } }, ["projectPath", "app", "file"], (a) => dc(["read", a.projectPath, a.app, a.file])),
  tool("dc_write", "写一个文件：先过写入检查（报错不落盘、原样返回错），落盘留上一版、开着的页面只热换这一个", { ...P, ...S, file: { type: "string" }, content: { type: "string" } }, ["projectPath", "app", "file", "content"],
    (a) => dc(["write", a.projectPath, a.app, a.file, ...sess(a)], a.content)),
  tool("dc_check", "检查：不给 files 就查整个 app；deep 再比同一轮的档像不像（发散轮写完一轮时用）", { ...P, files: LIST, deep: { type: "boolean" } }, ["projectPath", "app"],
    (a) => dc(["check", a.projectPath, a.app, ...(a.files ?? []), ...(a.deep ? ["--deep", "1"] : [])])),
  tool("dc_shot", "截图 + 自查（截断、裁掉、出界、按钮字折行、单键独占一行）。target：app（用：从起点或 st 快照那一步）· app/节点（比：档 × 样本拼图）",
    { projectPath: P.projectPath, target: { type: "string" }, themes: { type: "string", description: "dark,light" }, st: { type: "string", description: "标注里的「快照」号" }, round: { type: "string" } }, ["projectPath", "target"],
    async (a) => {
      const text = await dc(["shot", a.projectPath, a.target, ...(a.themes ? ["--t", a.themes] : []), ...(a.st ? ["--st", a.st] : []), ...(a.round ? ["--r", a.round] : [])]);
      return [text, ...[...text.matchAll(/^图 [^：]+：(.+\.png)$/gm)].map((m) => m[1])];
    }),
  tool("dc_done", "这一批改完了：页面上答过的标注消失。不带话——用户不看回话", { ...P, ...S }, ["projectPath", "app"], (a) => dc(["done", a.projectPath, a.app, ...sess(a)])),
  tool("dc_claim", "认领节点（连同它嵌着的子树）；「共用」= token、项目组件、场景。租约 15 分钟没调用就过期", { ...P, ...S, nodes: LIST }, ["projectPath", "app", "nodes"], (a) => dc(["claim", a.projectPath, a.app, ...a.nodes, ...sess(a)])),
  tool("dc_release", "放开认领（不给 nodes = 全放）", { ...P, ...S, nodes: LIST }, ["projectPath", "app"], (a) => dc(["release", a.projectPath, a.app, ...(a.nodes ?? []), ...sess(a)])),
  tool("dc_ship", "记下某节点实装了哪一档（和提交号）", { ...P, node: { type: "string" }, file: { type: "string" }, commit: { type: "string" } }, ["projectPath", "app", "node", "file"],
    (a) => dc(["ship", a.projectPath, a.app, a.node, a.file, ...(a.commit ? [a.commit] : [])])),
];

const send = (o) => process.stdout.write(JSON.stringify(o) + "\n");
async function handle(m) {
  if (m.method === "initialize") return { protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "dc", version: "2.0.0" } };
  if (m.method === "tools/list") return { tools: TOOLS.map(({ run, ...t }) => t) };
  if (m.method === "tools/call") {
    const t = TOOLS.find((x) => x.name === m.params.name);
    if (!t) throw new Error("没有这个工具：" + m.params.name);
    try {
      const out = [await t.run(m.params.arguments ?? {})].flat();
      return { content: out.map((x, i) => (i && /\.png$/.test(x) ? { type: "image", mimeType: "image/png", data: fs.readFileSync(x).toString("base64") } : { type: "text", text: String(x) })) };
    } catch (e) { return { isError: true, content: [{ type: "text", text: e.message }] }; }
  }
  if (m.method === "ping") return {};
  throw Object.assign(new Error("不支持：" + m.method), { code: -32601 });
}
readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  if (!line.trim()) return;
  const m = JSON.parse(line);
  if (m.id === undefined) return;   // 通知（notifications/initialized 等）不回
  try { send({ jsonrpc: "2.0", id: m.id, result: await handle(m) }); }
  catch (e) { send({ jsonrpc: "2.0", id: m.id, error: { code: e.code ?? -32000, message: e.message } }); }
});
