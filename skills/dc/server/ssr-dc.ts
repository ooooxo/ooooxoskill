// 干什么：写入检查在 Node 里渲染一档时顶替 "dc" 模块——和浏览器的 web/dc.ts 同一组名字，只是不跳转、不计时。
// 怎么跑：check.ts 把编出来的档里的 from "dc" 换成本文件的地址。需要什么：vue。
import { reactive } from "vue";

export const data: Record<string, any> = reactive({});
export function setData(d: Record<string, unknown>) {
  for (const k of Object.keys(data)) delete data[k];
  Object.assign(data, structuredClone(d));
}
const known = { nodes: new Set<string>() };
export const setNodes = (ns: string[]) => { known.nodes = new Set(ns); };
const to = (how: string) => (n: string) => { if (!known.nodes.has(n)) throw new Error(`nav.${how}("${n}")：没有这个节点`); };
export const nav = { go: to("go"), tab: to("tab"), sheet: to("sheet"), pop: to("pop"), dialog: to("dialog"), back() {}, close() {}, toast(_t: string) {}, after(_ms: number, _fn: () => void) {} };
export const useUi = <T extends object>(init: T): T => reactive(structuredClone(init)) as T;
export const defineMotion = (_name: string, _def: unknown) => {};
export const pt = (e: { clientX: number; clientY: number }) => ({ x: e.clientX, y: e.clientY });
