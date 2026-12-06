// 干什么：完整稿的公用件，浏览器引擎和服务端（检查、树）都用——档文件名、把样式圈进节点、从源码里扫出节点之间的连线。
// 怎么跑：ES 模块，不碰 DOM。浏览器经 /__dc/web/core.ts 取（服务去掉类型），Node 直接 import。
// 需要什么：无。

export type Kind = "use" | "go" | "tab" | "sheet" | "pop" | "dialog";
export const LAYER_NAME = { sheet: "抽屉", pop: "弹出", dialog: "对话框" } as const;
export type LayerKind = keyof typeof LAYER_NAME;

/* 档文件 r<轮>/<序>-<名>.vue → 排序键与显示名 */
export function vinfo(file: string) {
  const m = file.match(/^(?:__before__\/)?r(\d+)\/(\d+)-(.+)\.vue$/);
  if (!m) throw new Error(`档文件名要是 r<轮>/<序>-<名>.vue：${file}`);
  return { r: +m[1], i: +m[2], name: m[3] };
}
export const byV = (a: string, b: string) => { const x = vinfo(a), y = vinfo(b); return x.r - y.r || x.i - y.i; };

/* 节点的样式只管自己：@scope 圈在这个节点的边界里、到嵌进来的别的节点为止。@keyframes / @font-face / @property 不能进 @scope，提到外面 */
export function scopeCss(css: string, sel: string, stop: string) {
  const hoist: string[] = [];
  let body = "", i = 0;
  while (i < css.length) {
    const m = /@(-webkit-)?(keyframes|font-face|property)\b/g;
    m.lastIndex = i;
    const hit = m.exec(css);
    if (!hit) { body += css.slice(i); break; }
    body += css.slice(i, hit.index);
    let j = css.indexOf("{", hit.index), depth = 0;
    for (; j < css.length; j++) { if (css[j] === "{") depth++; else if (css[j] === "}" && !--depth) break; }
    hoist.push(css.slice(hit.index, j + 1));
    i = j + 1;
  }
  return `${hoist.join("\n")}\n@scope (${sel}) to (${stop}) {\n${body}\n}`;
}
export const nodeSel = (n: string) => `[data-dc-n="${n}"]`;
export const nodeStop = (n: string) => `[data-dc-n]:not([data-dc-n="${n}"])`;
export const kitSel = (k: string) => `[data-kit="${k}"]`;
export const kitStop = (k: string) => `[data-kit]:not([data-kit="${k}"]), [data-dc-n]`;

/* 源码里写死的连线：<Node n="名">（嵌）· nav.go / tab / sheet / pop / dialog("名")。拼出来的名字认不出，所以文档要求写字面量 */
export function linksIn(src: string): [string, Kind][] {
  const out: [string, Kind][] = [];
  for (const m of src.matchAll(/<Node\b[^>]*?\sn=["']([^"']+)["']/g)) out.push([m[1], "use"]);
  for (const m of src.matchAll(/\bnav\.(go|tab|sheet|pop|dialog)\(\s*["'`]([^"'`$]+)["'`]/g)) out.push([m[2], m[1] as Kind]);
  return out;
}
/* 调用方给的参数（样本、跳转带的、<Node> 上写的）只交给这一档声明过的 props：没声明的不往根元素上挂成属性 */
export function propsFor(decl: unknown, p: Record<string, unknown>) {
  const keys = Array.isArray(decl) ? decl : decl && typeof decl === "object" ? Object.keys(decl) : [];
  return Object.fromEntries(Object.entries(p).filter(([k]) => keys.includes(k)));
}
export const kitsIn = (src: string) => [...new Set([...src.matchAll(/<Kit\b[^>]*?\sn=["']([^"']+)["']/g)].map((m) => m[1]))];
