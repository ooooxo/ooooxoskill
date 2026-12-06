// 干什么：档能 import 的唯一模块 "dc"（另一个是 "vue"）——app 数据、跳转、跨热换留住的界面状态、指针换算成设计像素、动态稿。
// 怎么跑：页面 import map 把 "dc" 指到 /__dc/web/dc.ts；引擎 import 同一个地址，拿到的是同一份。写入检查在 Node 里换成 server/ssr-dc.ts。
// 需要什么：vue。nav 的实现由引擎接上（bindNav），没接上就调用会报错。
import { reactive, inject, type InjectionKey } from "vue";
export { defineMotion } from "./motion.ts";

/* app 数据：场景给的初值，整个 app 共用一份，改了处处跟着变；换场景、走回快照时就地换内容 */
export const data: Record<string, any> = reactive({});

type At = Event | Element | null | undefined;
type P = Record<string, unknown>;
export type Nav = {
  go(n: string, p?: P): void; back(): void; tab(n: string, p?: P): void;
  sheet(n: string, p?: P): void; dialog(n: string, p?: P): void; pop(n: string, at?: At, p?: P): void; close(): void;
  toast(text: string): void; after(ms: number, fn: () => void): void;
};
let impl: Nav | null = null;
export const bindNav = (x: Nav) => { impl = x; };
const call = <K extends keyof Nav>(k: K) => ((...a: unknown[]) => { if (!impl) throw new Error(`nav.${k}：引擎还没接上`); return (impl[k] as (...a: unknown[]) => void)(...a); }) as Nav[K];
/* 跳转：go 推一屏 · back 退一层 · tab 换掉整个栈 · sheet / dialog / pop 拉起浮层（pop 贴着 at 那个元素或事件的元素）· close 收最上面的浮层 · toast · after(毫秒, 函数) 延时 */
export const nav: Nav = { go: call("go"), back: call("back"), tab: call("tab"), sheet: call("sheet"), dialog: call("dialog"), pop: call("pop"), close: call("close"), toast: call("toast"), after: call("after") };

/* 节点的界面状态（输入框里的字、展开没展开）：热换不丢，换档 / 换情况才重来。init 只在头一回生效，后加的键补上 */
export const NODE: InjectionKey<{ n: string; ui: Record<string, Record<string, any>> }> = Symbol("dc-node");
export function useUi<T extends Record<string, any>>(init: T): T {
  const x = inject(NODE);
  if (!x) throw new Error("useUi 只能在档的 <script setup> 里用");
  const o = (x.ui[x.n] ??= reactive({}));
  for (const [k, v] of Object.entries(init)) if (!(k in o)) o[k] = structuredClone(v);
  return o as T;
}

/* 指针在设计像素里的位置：台子会把画面缩放，clientX 是屏幕像素。el 给了就相对 el 的左上角，不给相对整个画面 */
export function pt(e: { clientX: number; clientY: number; currentTarget?: EventTarget | null }, el?: Element | null) {
  const t = el ?? (e.currentTarget instanceof Element ? e.currentTarget : null);
  if (!t) throw new Error("pt(e, el)：不知道相对谁量");
  const root = (t.getRootNode() as ShadowRoot).host?.shadowRoot?.querySelector(".root") as HTMLElement | null;
  const k = root ? root.getBoundingClientRect().width / root.offsetWidth || 1 : 1, base = (el ? t : root ?? t).getBoundingClientRect();
  return { x: (e.clientX - base.left) / k, y: (e.clientY - base.top) / k, k };
}
