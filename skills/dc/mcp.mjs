#!/usr/bin/env node
// 干什么：dc 的 MCP 薄壳（ADR 0001 P4）——把 dc.mjs 那组函数包成工具：dc_tree / read / write / check / shot（直接回图）/ say / claim / release / ship。等标注仍用命令行 dc wait 挂后台。
// 怎么跑：claude mcp add -s user dc -- node ~/.claude/skills/dc/mcp.mjs   （stdio，一行一条 JSON-RPC）
// 需要什么：Node 18+，零依赖；按 projectPath 找那个项目的对照版服务（没起就用 lab.sh 起）。
import fs from "node:fs";
import readline from "node:readline";
import * as dc from "./dc.mjs";

const P = { projectPath: { type: "string", description: "项目根（绝对路径）" }, app: { type: "string", description: "docs/lab/<app>/ 的 app 名" } };
const S = { session: { type: "string", description: "会话名：几个会话改同一个 app 时各用各的（默认「默认」）" } };
const tool = (name, description, props, required, run) => ({ name, description, inputSchema: { type: "object", properties: props, required }, run });
const TOOLS = [
  tool("dc_tree", "完整稿的树：节点、各档名与论点、现选、已实装、嵌入关系、认领、排着的标注、有错的文件、缺的 token 角色", P, ["projectPath", "app"], (a) => dc.tree(a.projectPath, a.app)),
  tool("dc_read", "读一个文件（一档 n/<节点>/r<轮>/<序>-<名>.js、node.css、kit/<名>.js …）", { ...P, file: { type: "string" } }, ["projectPath", "app", "file"], (a) => dc.read(a.projectPath, a.app, a.file)),
  tool("dc_write", "写一个文件：先过写入检查（报错不落盘、原样返回错），落盘留上一版、开着的页面只热换这一个", { ...P, ...S, file: { type: "string" }, content: { type: "string" } }, ["projectPath", "app", "file", "content"], (a) => dc.write(a.projectPath, a.app, a.file, a.content, a)),
  tool("dc_check", "检查：不给 files 就查整个 app（直接改了盘上文件之后用）", { ...P, files: { type: "array", items: { type: "string" } } }, ["projectPath", "app"], (a) => dc.check(a.projectPath, a.app, a.files ?? [])),
  tool("dc_shot", "截图 + 自查（截断、裁掉、出界、按钮字折行、单键独占一行）。target：旧页 xx.html · app（用：从起点或 st 快照那一步）· app/节点（比：档 × 样本拼图）", { projectPath: P.projectPath, target: { type: "string" }, themes: { type: "string", description: "dark,light" }, st: { type: "string", description: "标注里的「快照」号" }, round: { type: "string" }, query: { type: "string", description: "旧页的截图参数，如 g=1&r=2" } }, ["projectPath", "target"],
    async (a) => { const text = await dc.shot(a.projectPath, a.target, { t: a.themes, st: a.st, r: a.round, q: a.query }); return [text, ...[...text.matchAll(/^图 [^：]+：(.+\.png)$/gm)].map((m) => m[1])]; }),
  tool("dc_say", "回话给页面（app 或旧页 xx.html）", { projectPath: P.projectPath, target: { type: "string" }, text: { type: "string" }, ...S }, ["projectPath", "target", "text"], (a) => dc.say(a.projectPath, a.target, a.text, a)),
  tool("dc_claim", "认领节点（连同它嵌着的子树）；「共用」= token、项目组件、场景。租约 15 分钟没调用就过期", { ...P, ...S, nodes: { type: "array", items: { type: "string" } } }, ["projectPath", "app", "nodes"], (a) => dc.claim(a.projectPath, a.app, a.nodes, a)),
  tool("dc_release", "放开认领（不给 nodes = 全放）", { ...P, ...S, nodes: { type: "array", items: { type: "string" } } }, ["projectPath", "app"], (a) => dc.release(a.projectPath, a.app, a.nodes ?? [], a)),
  tool("dc_ship", "记下某节点实装了哪一档（和提交号）", { ...P, node: { type: "string" }, file: { type: "string" }, commit: { type: "string" } }, ["projectPath", "app", "node", "file"], (a) => dc.ship(a.projectPath, a.app, a.node, a.file, a.commit)),
];

const send = (o) => process.stdout.write(JSON.stringify(o) + "\n");
async function handle(m) {
  if (m.method === "initialize") return { protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "dc", version: "1.0.0" } };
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
