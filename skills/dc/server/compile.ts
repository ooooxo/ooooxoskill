// 干什么：把一个 .vue 单文件（一档、项目组件、台子界面）编成一段 ES 模块：脚本和模板分开编（模板是单独的 render，热更新只改模板时页面原地换 render、组件状态不丢）、TS 去掉类型；
//        顺带取出 <dc> 块（名字、论点……）和样式原文，给三个版本号：v 源码 · cv 编出来的代码（只改样式不变，页面不用换模块）· sv 脚本那段（只改模板不变）。
// 怎么跑：服务和检查 import { compile }；同一份源码按内容缓存，只编一次。
// 需要什么：@vue/compiler-sfc；Node 自带的 stripTypeScriptTypes（只认能直接擦掉的 TS 写法：别用 enum、namespace、参数属性）。
import { parse, parseCache, compileScript, compileTemplate } from "@vue/compiler-sfc";
import { stripTypeScriptTypes } from "node:module";
import crypto from "node:crypto";

export type Param = { key: string; label: string; min: number; max: number; step: number; def: number; unit?: string; tick?: number };
export type Meta = { name?: string; thesis?: string; cost?: string; parts?: [string, string][]; params?: Param[]; own?: string[]; src?: string; [k: string]: unknown };
export type Compiled = { code: string; css: string; meta: Meta; script: string; template: string; v: string; cv: string; sv: string };

const CUSTOM = (tag: string) => tag.startsWith("lab-");   // 动态稿的 <lab-motion> 是自定义元素，不当 Vue 组件找
const cache = new Map<string, Compiled>();
const CACHE_MAX = 300;   // 编过的留多少份：够一次全量检查加最近的改动；多了就是越用越大
export const hashOf = (s: string) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);

const at = (e: { message: string; loc?: { start: { line: number } } | null }) => e.message + (e.loc ? `（第 ${e.loc.start.line} 行）` : "");

/* 编一个文件。出错就抛，消息里带行号；file 只用来起名、报错 */
export function compile(src: string, file: string): Compiled {
  const v = hashOf(file + "\0" + src), hit = cache.get(v);
  if (hit) { cache.delete(v); cache.set(v, hit); return hit; }   // 挪到最新：Map 按插入顺序，最旧的在最前
  const { descriptor: d, errors } = parse(src, { filename: file, templateParseOptions: { isCustomElement: CUSTOM } });   // 元素是不是组件在解析时就定了，这里也要给
  if (errors.length) throw new Error("写法错：" + errors.map((e) => at(e as never)).join("；"));
  const blocks = d.customBlocks.filter((b) => b.type === "dc");
  if (blocks.length > 1) throw new Error("<dc> 块只能有一个");
  let meta: Meta = {};
  if (blocks[0]) {
    try { meta = JSON.parse(blocks[0].content); } catch (e) { throw new Error(`<dc> 块要是 JSON：${(e as Error).message}`); }
    if (typeof meta !== "object" || Array.isArray(meta) || meta === null) throw new Error("<dc> 块要是一个 JSON 对象");
  }
  for (const s of d.styles) if (s.lang && s.lang !== "css") throw new Error(`<style lang="${s.lang}">：只认纯 CSS`);
  const ts = (d.scriptSetup ?? d.script)?.lang;
  if (ts && ts !== "ts") throw new Error(`<script lang="${ts}">：只认 ts 或不写`);
  if (!d.template && !d.script && !d.scriptSetup) throw new Error("空文件：要有 <template>");
  const id = "dc" + v;
  let script = "const _sfc_main = {};", render = "";
  try {
    let bindings;
    if (d.script || d.scriptSetup) {
      const sc = compileScript(d, { id, inlineTemplate: false });
      script = sc.content.replace(/^export default\s+/m, "const _sfc_main = ");
      bindings = sc.bindings;
    }
    if (d.template) {
      const t = compileTemplate({ source: d.template.content, filename: file, id, compilerOptions: { isCustomElement: CUSTOM, bindingMetadata: bindings, expressionPlugins: ts ? ["typescript"] : [] } });
      if (t.errors.length) throw new Error(t.errors.map((e) => (typeof e === "string" ? e : at(e))).join("；"));
      render = t.code.replace(/^export function render/m, "function render") + "\n_sfc_main.render = render;";
    }
  } catch (e) { throw new Error("编不过：" + (e as Error).message.replace(/\n[\s\S]*/, "")); }
  if (ts) {
    try { script = stripTypeScriptTypes(script, { mode: "strip" }); render = stripTypeScriptTypes(render, { mode: "strip" }); }
    catch (e) { throw new Error("TS 去不掉类型（别用 enum / namespace / 参数属性这类要编译的写法）：" + (e as Error).message); }
  }
  const code = `${script}\n${render}\nexport default _sfc_main;`;
  const out = { code, css: d.styles.map((s) => s.content).join("\n"), meta, script: (d.scriptSetup ?? d.script)?.content ?? "", template: d.template?.content ?? "", v, cv: hashOf(code), sv: hashOf(script) };
  parseCache.clear();   // 编译器自己按源码留着整棵语法树（最多 500 份，一份约百 KB）；结果这里已经按内容存了，它的不用留
  cache.set(v, out);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return out;
}

/* 一个纯 .ts 模块（引擎、场景）去掉类型 */
export function stripTs(src: string, file: string) {
  try { return stripTypeScriptTypes(src, { mode: "strip", sourceUrl: file }); }
  catch (e) { throw new Error(`${file}：TS 去不掉类型：${(e as Error).message}`); }
}
