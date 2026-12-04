// 干什么：完整稿的公用件，浏览器引擎（engine.js）和写入检查（check.mjs）都用——把一档 / 项目组件 / 场景的源码求值成对象、把节点样式圈进节点、列出一段 HTML 里跳去哪些节点。
// 怎么跑：ES 模块，不碰 DOM。服务在 /__dc/core.js 下发。
// 需要什么：无。

/* 接线属性：值是节点名的那几个（检查要它们指向真节点） */
export const NAV_ATTRS = ["go", "tab", "sheet", "pop", "dialog"];

/* 一份源码 = 顶上几行 const / function + 一个 export default {…}；不许 import（ADR 0001 第 5 条：单档热换不留旧模块）。
   求值 = 把 export default 换成 return 跑一遍；sourceURL 让报错栈带上文件名 */
export function evalSrc(src, file) {
  const n = src.match(/^[ \t]*export\s+default\s+/gm)?.length ?? 0;
  if (n !== 1) throw new Error(`要有且只有一个顶格的 export default（现在 ${n} 个）`);
  return new Function(src.replace(/^([ \t]*)export\s+default\s+/m, "$1return ") + `\n//# sourceURL=dc:/${encodeURI(file)}`)();
}

/* 节点的样式只管自己：@scope 圈在这个节点的边界里、到嵌进来的别的节点为止。@keyframes / @font-face / @property 不能进 @scope，提到外面 */
export function scopeCss(css, sel, stop) {
  const hoist = [];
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
export const nodeSel = (n) => `[data-dc-n="${n}"]`;
export const nodeStop = (n) => `[data-dc-n]:not([data-dc-n="${n}"])`;

/* 一段 HTML 里接线属性指向的节点名 */
export function refsIn(html) {
  const out = [];
  for (const m of html.matchAll(new RegExp(`data-(${NAV_ATTRS.join("|")})="([^"]*)"`, "g"))) out.push([m[1], m[2]]);
  return out;
}

/* 档文件路径 r<轮>/<序>-<名>.js → 排序键与显示名 */
export function vinfo(file) {
  const m = file.match(/^r(\d+)\/(\d+)-(.+)\.js$/);
  if (!m) throw new Error(`档文件名要是 r<轮>/<序>-<名>.js：${file}`);
  return { r: +m[1], i: +m[2], label: `R${m[1]} · ${m[2]} ${m[3]}` };
}
export const byV = (a, b) => { const x = vinfo(a), y = vinfo(b); return x.r - y.r || x.i - y.i; };
