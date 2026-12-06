// @ts-nocheck —— 纯 DOM 小函数，验收靠 test/anchor.sh
// 干什么：标注锚点——指针下取哪个元素、把它记成一份描述、页面重画或 agent 改版后按描述找回它；找不回就报失位，绝不按序号硬猜（ADR 0001 第 11 条）。
// 怎么跑：ES 模块，纯函数，只读 DOM。引擎 import；验收 test/anchor.sh。
// 需要什么：浏览器 DOM。边界由台子打标：data-lab-b="画面:名" / "抽屉:名" / "菜单"；嵌块是 data-lab-use。

export const BOUND = "[data-lab-b], [data-lab-use]";
const GROUP = "button, a, input, select, textarea, label, [role=button], [data-part]";

const bid = (b) => b.dataset.labB ?? "嵌:" + b.dataset.labUse;
const squash = (s) => s.trim().replace(/\s+/g, " ").slice(0, 80);
const nameOf = (el) => el.dataset.name || el.getAttribute("aria-label") || el.getAttribute("title") || "";
const clsOf = (el) => [...el.classList].filter((c) => !c.startsWith("lab-") && c !== "sized").sort().join(" ");
export const textOf = (el) => squash(el.textContent);
export const htmlOf = (el) => el.outerHTML.replace(/ data-lab-[a-z-]+="[^"]*"/g, "").replace(/\s+/g, " ");
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const sibOf = (el) => [el.previousElementSibling, el.nextElementSibling].map((x) => (x ? textOf(x) : "")).join("|");
const visible = (el) => el.checkVisibility({ visibilityProperty: true });

/* el 归哪个边界：往上第一个边界（不含自己），没有就是 face */
function ownerOf(el, face) {
  for (let n = el.parentElement; n && n !== face; n = n.parentElement) if (n.matches(BOUND)) return n;
  return face;
}
/* face 到 el 经过的边界，外 → 内（el 自己是边界也算） */
function chainOf(el, face) {
  const c = [];
  for (let n = el; n !== face; n = n.parentElement) if (n.matches(BOUND)) c.unshift(n);
  return c;
}
/* 同一层里同名、看得见的边界：栈里同一画面推了两次（底下那张藏着）、同一块嵌了两处 */
const peers = (scope, id, face) => [...scope.querySelectorAll(BOUND)].filter((b) => bid(b) === id && ownerOf(b, face) === scope && visible(b));
const pathIn = (el, B) => { const p = []; for (let n = el; n !== B; n = n.parentElement) p.unshift([...n.parentElement.children].indexOf(n)); return p.join("."); };
const sigOf = (n) => n.tagName.toLowerCase() + (n.classList[0] ? "." + n.classList[0] : "");
const ancIn = (el, B) => { const p = []; for (let n = el.parentElement; n !== B; n = n.parentElement) p.unshift(sigOf(n)); return p.join(" > "); };
const keysIn = (el, B) => { const p = []; for (let n = el; n !== B; n = n.parentElement) if (n.dataset.key) p.unshift(n.dataset.key); return p.join("/"); };
/* 上下文：往上三层内第一个字比自己多的祖先的字——同样的「删除」在哪一行 */
function ctxOf(el, B) {
  const t = textOf(el);
  for (let n = el.parentElement, d = 0; d < 3 && n; n = n === B ? null : n.parentElement, d++) { const u = textOf(n); if (u !== t) return u; }
  return "";
}
const ownIn = (B, tag, face) => [...B.querySelectorAll(tag)].filter((c) => ownerOf(c, face) === B);

/* 指针下取哪个：最深的那个元素；svg 里的 path / g 算整枚图标；⌥ 抓它所在的具名组 */
export function pick(t, face, group) {
  if (!face.contains(t)) return null;
  let el = t instanceof SVGElement ? t.closest("svg") : t;
  if (group) el = el.closest("[data-part]") ?? el;
  return face.contains(el) ? el : face;
}

/* 记下：所在边界链（各带同名里第几个）+ 边界内的路径 + 能认人的几样（具名、data-key、名字、字、类、样子、左右邻、所在那一行） */
export function describe(el, face) {
  const bs = chainOf(el, face), B = bs.at(-1) ?? face;
  const b = bs.map((x, j) => { const id = bid(x); return { id, i: peers(j ? bs[j - 1] : face, id, face).indexOf(x) }; });
  if (el === B) return { b, path: "" };
  const all = ownIn(B, el.tagName, face), text = textOf(el), html = hash(htmlOf(el)), sib = sibOf(el);
  const g = el.parentElement.closest(GROUP);
  return {
    b, path: pathIn(el, B), tag: el.tagName, part: el.dataset.part ?? "", keys: keysIn(el, B), name: nameOf(el), text, cls: clsOf(el), anc: ancIn(el, B),
    html, sib, ctx: ctxOf(el, B),
    nt: all.filter((c) => textOf(c) === text).length, nh: all.filter((c) => hash(htmlOf(c)) === html).length, ns: all.filter((c) => sibOf(c) === sib).length,
    in: g && B.contains(g) && g !== B ? `${sigOf(g)}「${nameOf(g) || textOf(g).slice(0, 12)}」` : "",
  };
}

/* 找回：{ at: "ok", el } · { at: "away" }（所在边界此刻没开：抽屉收着、菜单关着）· { at: "lost" }（边界在、人没了或认不准）。
   候选 = 同一边界里同标签的元素。至少一样「认人」的信号对上才算候选：唯一的字 / 唯一的样子 / 唯一的左右邻 / 具名 / data-key，
   或位置与样子都没变且这种样子的个数也没变；字相同时所在那一行也对上才算。最高分要比第二名高出 2 分，否则算认不准 */
export function resolve(face, d) {
  let B = face;
  for (const { id, i } of d.b) { B = peers(B, id, face)[i]; if (!B) return { at: "away" }; }
  if (!d.path) return { at: "ok", el: B };
  const cs = ownIn(B, d.tag, face).map((el) => ({ el, text: textOf(el), html: hash(htmlOf(el)), sib: sibOf(el) }));
  const sameT = cs.filter((c) => c.text === d.text).length, sameH = cs.filter((c) => c.html === d.html).length, sameS = cs.filter((c) => c.sib === d.sib).length;
  const nPart = d.part ? cs.filter((c) => c.el.dataset.part === d.part).length : 0;
  let best = null, second = -Infinity;
  for (const c of cs) {
    let s = 0, id = false;
    const el = c.el, sameHtml = c.html === d.html;
    if (d.part) { if (el.dataset.part === d.part) { s += 6; id ||= nPart === 1; } else s -= 6; }
    if (d.keys) { if (keysIn(el, B) === d.keys) { s += 4; id = true; } else s -= 4; }
    if (d.name !== undefined && (d.name || nameOf(el))) s += nameOf(el) === d.name ? 3 : -3;
    if (d.text) {
      if (c.text === d.text) { s += 6; id ||= d.nt === 1 && sameT === 1; if (d.ctx && ctxOf(el, B) === d.ctx) { s += 5; id = true; } }
      else s -= 4;
    }
    if (sameHtml) { s += 4; id ||= d.nh === 1 && sameH === 1; }
    if (pathIn(el, B) === d.path) { s += 3; id ||= sameHtml && sameH === d.nh; }
    if (d.cls !== undefined && clsOf(el) === d.cls) s += 2;
    if (d.anc !== undefined && ancIn(el, B) === d.anc) s += 2;
    if (d.sib && d.sib !== "|" && c.sib === d.sib) { s += 5; id ||= d.ns === 1 && sameS === 1; }
    if (!id) continue;
    if (!best || s > best.s) { if (best) second = best.s; best = { el, s }; }
    else if (s > second) second = s;
  }
  return best && best.s - second >= 2 ? { at: "ok", el: best.el } : { at: "lost" };
}
