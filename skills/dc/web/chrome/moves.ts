// 干什么：台子界面里的切换动效：分段钮的选中块滑过去，现选档的论点长开、收起，左栏换节点或换轮时旧内容淡出、新内容淡入。
// 怎么跑：Chrome.vue / Inspector.vue 引入。全走 WAAPI：后台标签页没有 rAF，Vue 的 CSS 过渡会停在半路。
// 需要什么：时长、曲线和 Chrome.vue 的 --lab-t-med / --lab-ease-out 取同一组值；退场按进场 × 0.7。
import type { Directive } from "vue";
const EASE = "cubic-bezier(0.23, 1, 0.32, 1)", MED = 220, EXIT = 150, SWAP_IN = 160, SWAP_OUT = 110;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const run = (el: Element, kf: Keyframe[], duration: number, done: () => void) => { const a = el.animate(kf, { duration, easing: EASE }); a.onfinish = a.oncancel = done; };

/* 分段钮（用 / 比、情况、场景、轮次）：量出现选那颗的位置，选中块（::before）滑过去，不是各颗各自亮 */
function measure(el: HTMLElement) {
  const on = el.querySelector<HTMLElement>(":scope > .on");
  el.classList.toggle("has-on", !!on);
  if (on) for (const [k, v] of [["--tx", on.offsetLeft], ["--ty", on.offsetTop], ["--tw", on.offsetWidth], ["--th", on.offsetHeight]] as const) el.style.setProperty(k, v + "px");
}
export const vThumb: Directive<HTMLElement> = { mounted: measure, updated: measure };

/* 现选那档的论点：从 0 高长开，收起原路缩回（另一档同时长开，左栏总高差不多不跳） */
function fold(el: HTMLElement, open: boolean, done: () => void) {
  if (calm()) return done();
  const cs = getComputedStyle(el), full = { height: el.offsetHeight + "px", paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, opacity: 1 };
  const none = { height: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0 };
  el.style.overflow = "hidden";
  run(el, open ? [none, full] : [full, none], open ? MED : EXIT, () => { el.style.overflow = ""; done(); });
}
export const unfold = (el: Element, done: () => void) => fold(el as HTMLElement, true, done);
export const refold = (el: Element, done: () => void) => fold(el as HTMLElement, false, done);

/* 左栏换节点 / 换轮（out-in）：旧的淡出，新的从下面几像素淡进来 */
export const swapIn = (el: Element, done: () => void) => run(el, [{ opacity: 0, translate: calm() ? "0 0" : "0 6px" }, { opacity: 1, translate: "0 0" }], SWAP_IN, done);
export const swapOut = (el: Element, done: () => void) => run(el, [{ opacity: 1 }, { opacity: 0 }], SWAP_OUT, done);
