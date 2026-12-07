// 干什么：完整稿页面的状态与推算——引擎和台子界面共用一份响应式状态 S，和从它推出来的东西（现选档、轮次、清单顺序、「这次」、滑块、标注怎么发）。
//        改状态的动作（换档、换视图、发送……）由引擎实现后填进 act，台子界面只调 act。
// 怎么跑：浏览器模块，engine.ts 与 chrome/*.vue 都 import。需要什么：vue。
import { reactive } from "vue";
import { vinfo, type Kind, LAYER_NAME, type LayerKind } from "./core.ts";

export type Param = { key: string; label: string; min: number; max: number; step: number; def: number; unit?: string; tick?: number };
export type Meta = { name?: string; thesis?: string; cost?: string; parts?: [string, string][]; params?: Param[]; own?: string[] };
export type Entry = { v: string; cv: string; sv: string; t: number; meta: Meta; css: string; err?: string; links: [string, Kind][]; kits: string[] };
export type NodeB = { json: { name?: string; specs?: Spec[]; params?: Param[]; tile?: { w: number; h: number }; src?: string; shipped?: { v: string } }; css: string; pick: string | null; files: Record<string, Entry> };
export type Spec = { from: string; [k: string]: unknown };
export type Bundle = { app: { name: string; start: string; device: { w: number; h: number }; themes: string[]; fonts?: string[]; target?: string }; tokens: string; scen: string;
  kit: Record<string, Entry>; nodes: Record<string, NodeB>; claims: { node: string; session: string }[]; queue: Queue; errs: Record<string, string[]> };
export type Queue = { 排着: { batch: number }[]; 在改: { session: string; batches: number[] }[]; 在听: string[] };
export type Layer = { kind: LayerKind; n: string; p: Record<string, unknown>; at?: { x: number; y: number; w: number; h: number } };
export type Route = { stack: { n: string; p: Record<string, unknown> }[]; layers: Layer[] };
export type Ref = { kind: "img" | "video"; url: string; path: string; poster?: { url: string; path: string } | null; src?: string; pending?: boolean; label?: string };
export type Note = { no: number; face: string; 节点: string; 档: string; 话: string; imgs: Ref[]; a: any; state: "open" | "sent"; batch?: number; name: string;
  原文: string; html: string; ex: number; ey: number; fx: number; fy: number; rt?: { data: Record<string, unknown>; route: Route }; 场景: string; 主题: string };
export type Compose = { x: number; y: number; no: number; name: string; text: string; imgs: Ref[]; edit: boolean };

export const DEL = Symbol("删");
export const S = reactive({
  B: null as unknown as Bundle,
  scens: [] as { from: string; data: Record<string, unknown> }[],
  scen: 0, theme: "dark", themePref: "auto" as "auto" | "light" | "dark",
  cmp: null as string | null, noting: false, sel: "",
  route: { stack: [], layers: [] } as Route,
  pinned: {} as Record<string, string>,       // 地址 pk= 临时换的档
  rv: {} as Record<string, number>,           // 每个节点在看哪一轮
  pv: {} as Record<string, Record<string, number>>, pvSent: {} as Record<string, Record<string, number>>,
  seen: {} as Record<string, string>,         // 节点/档 → 看过时的版本号
  since: 0,                                   // 「这次」从哪一刻算起：开页 / 热换 / 发送时取「此刻 − RECENT_MS」
  here: [] as string[],                       // 此刻屏上的节点（引擎摆钉子时量）
  notes: [] as Note[],
  before: null as null | { n: string; f: string; v: string; css: string },   // 按住 B：这一档换成上一版
  kdOff: false, menu: false, help: false,
  flash: "", comp: null as Compose | null,
});

/* 引擎填：台子界面只调这些 */
export const act = {} as {
  select(n: string): void; pick(n: string, f: string): void; setRound(n: string, r: number): void; setSit(i: number): void; setView(n: string | null): void;
  setScen(i: number): void; nextTheme(): void; setNoting(on: boolean): void; send(): void; setParam(n: string, src: string, key: string, v: number): void;
  goto(note: Note): void; locate(note: Note | null): void; knobs(): void;
};

/* ---- 推算 ---- */
export const pickOf = (n: string) => S.pinned[n] ?? S.B.nodes[n].pick ?? Object.keys(S.B.nodes[n].files)[0];
export const filesOf = (n: string) => Object.keys(S.B.nodes[n]?.files ?? {});
export const entryOf = (n: string, f: string): Entry | undefined => S.B.nodes[n]?.files[f];
export const errsOf = (n: string) => Object.entries(S.B.errs).filter(([f]) => f.startsWith(`n/${n}/`));
export const labelOf = (n: string, f: string) => { const { r, i, name } = vinfo(f), m = entryOf(n, f)?.meta; return `R${r} · ${i} ${name}` + (m?.name && m.name !== name ? `「${m.name}」` : ""); };
/* 第 0 档 = 现状（第一轮的 0）；只有一档的节点就是一屏，不算对照 */
export const isNow = (f: string) => { const { r, i } = vinfo(f); return r === 1 && i === 0; };
export const solo = (n: string) => filesOf(n).length === 1;

export const fkey = (n: string, f: string) => n + "/" + f;
export const unseen = (n: string) => filesOf(n).filter((f) => S.seen[fkey(n, f)] !== entryOf(n, f)!.v);
export const markSeen = (n: string) => { for (const f of filesOf(n)) S.seen[fkey(n, f)] = entryOf(n, f)!.v; };
export const roundsOf = (n: string) => [...new Set(filesOf(n).map((f) => vinfo(f).r))].sort((a, b) => a - b);
export const roundOf = (n: string) => S.rv[n] ?? Math.max(...roundsOf(n));   // 默认看最新一轮；E / ‹ › 翻旧轮只在这一趟里记着
export const roundFiles = (n: string, r: number) => filesOf(n).filter((f) => vinfo(f).r === r).sort((a, b) => vinfo(a).i - vinfo(b).i);
export const claimOf = (n: string) => S.B.claims.find((c) => c.node === n)?.session;

/* 「这次」：新档 · 改过的档 · 有人在改 · 标注等回 · 没发的标注 · 最近一小时改过档。
   「最近」按文件时间算、不按标签页记：换标签页、服务重起都一样。只看不改（点节点、换屏、看过）不让一行进出：
   看过只摘「新 / 改」徽标；S.since 只在开页、热换、发送时往前挪，过期的行不会在人看着时跳走 */
export const RECENT_MS = 60 * 60_000;
export function whyOf(n: string) {
  const u = unseen(n), mine = S.notes.filter((x) => x.节点 === n);
  return { 新: u.filter((f) => !(fkey(n, f) in S.seen)), 改: u.filter((f) => fkey(n, f) in S.seen), 在改: claimOf(n), 等回: mine.filter((x) => x.state === "sent").length, 没发: mine.filter((x) => x.state === "open").length };
}
export function isThis(n: string) { const w = whyOf(n); return !!(w.新.length || w.改.length || w.在改 || w.等回 || w.没发 || filesOf(n).some((f) => entryOf(n, f)!.t > S.since)); }
/* 已发的标注以服务为准：批不在「排着」也不在「在改」= 改完了、或服务重起忘了，摘掉——页面关着时 done 的也不会卡在「等回」 */
export function settleNotes() {
  const live = new Set([...S.B.queue.排着.map((b) => b.batch), ...S.B.queue.在改.flatMap((x) => x.batches)]);
  S.notes = S.notes.filter((n) => n.state !== "sent" || live.has(n.batch!));
}

/* 节点之间怎么连（读现选那档 + 它用到的项目组件写死的连线） */
export function refsOf(n: string) {
  const e = entryOf(n, pickOf(n)), out: [string, Kind][] = [...(e?.links ?? [])], kits = new Set<string>(), q = [...(e?.kits ?? [])];
  while (q.length) { const k = q.shift()!; if (kits.has(k) || !S.B.kit[k]) continue; kits.add(k); out.push(...S.B.kit[k].links); q.push(...S.B.kit[k].kits); }
  return out.filter(([to]) => S.B.nodes[to] && to !== n);
}
/* 清单顺序：从起点顺着连线走，嵌着的、拉起的挂在它下面；没连上的排最后 */
export function order() {
  const out: [string, number][] = [], seen = new Set<string>(), next = [S.B.app.start];
  const visit = (n: string, d: number) => {
    if (seen.has(n) || !S.B.nodes[n]) return;
    seen.add(n); out.push([n, d]);
    for (const [to, k] of refsOf(n)) (k === "go" || k === "tab" ? next.push(to) : visit(to, d + 1));
  };
  while (next.length) visit(next.shift()!, 0);
  for (const n of Object.keys(S.B.nodes)) visit(n, 0);
  return out;
}

/* 滑块：node.json 的 params（各档共用）+ 档自己的 params（只这一档有）；值 → CSS 变量 --p-<key> */
export const pkey = (n: string, src: string, f: string) => (src === "s" ? n : n + "|" + f);
export function paramsOf(n: string, f = pickOf(n)) {
  const own = entryOf(n, f)?.meta.params ?? [];
  return [...(S.B.nodes[n].json.params ?? []).map((p) => ({ src: "s", p })), ...own.map((p) => ({ src: "o", p }))].map((x) => ({ ...x, v: S.pv[pkey(n, x.src, f)]?.[x.p.key] ?? x.p.def }));
}
export function paramVars(n: string, f: string) {
  return Object.fromEntries(paramsOf(n, f).map(({ p, v }) => ["--p-" + p.key, v + (p.unit ?? "")]));
}
export function paramChanges() {   // 拉过、还没发出去的：{ "<节点>": {键: 值}, "<节点> · <档名>": {…} }
  const out: Record<string, Record<string, number>> = {};
  for (const [k, o] of Object.entries(S.pv)) for (const [key, v] of Object.entries(o)) if (S.pvSent[k]?.[key] !== v) {
    const [n, f] = k.split("|");
    (out[f ? `${n} · ${entryOf(n, f)?.meta.name ?? f}` : n] ??= {})[key] = v;
  }
  return out;
}

/* 情况：最上面那屏（或浮层）用它哪一个样本当参数 */
export const topEntry = () => S.route.layers.at(-1) ?? S.route.stack.at(-1)!;
export function sitOf() { if (S.cmp) return null; const e = topEntry(), specs = S.B.nodes[e.n].json.specs ?? []; return { n: e.n, specs, i: specs.findIndex((s) => s.from === e.p?.from) }; }

/* 台子占掉的四边（引擎据此缩放画面） */
export const TOP = 52, GAP = 10, SIDE = 264, KNW = 260;
export const knobsShown = () => !!S.sel && !!S.B.nodes[S.sel] && paramsOf(S.sel).length > 0 && !S.kdOff;
/* 右边给滑块岛留的地方：整个 app 有滑块就一直留着（I 收起才不留）——画面大小不跟着切节点一会儿大一会儿小，比的时候像素尺度不变 */
const anyParams = () => Object.values(S.B.nodes).some((x) => x.json.params?.length || Object.values(x.files).some((e) => e.meta.params?.length));
export const insets = () => ({ top: TOP + GAP * 2, right: anyParams() && !S.kdOff ? KNW + GAP * 2 : GAP, bottom: GAP, left: SIDE + GAP * 2 });

/* ---- 标注怎么发：给 agent 的一条 ---- */
export const hashS = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const refPaths = (xs: Ref[]) => {
  xs = xs.filter((x) => !x.pending);
  const pic = xs.map((x) => (x.kind === "video" ? x.poster?.path : x.path)).filter(Boolean), vid = xs.filter((x) => x.kind === "video").map((x) => x.path), src = xs.map((x) => x.src).filter(Boolean);
  return { 图: pic.length ? pic : undefined, 视频: vid.length ? vid : undefined, 链接: src.length ? src : undefined };
};
const routeText = (r: Route) => [...r.stack.map((x) => x.n), ...r.layers.map((L) => LAYER_NAME[L.kind] + " " + L.n)].join(" → ");
export function where(n: Note) {
  const a = n.a, rt = n.rt, sc = S.scens.find((s) => s.from === n.场景)?.data ?? {};
  const d = rt && Object.keys(rt.data).filter((k) => JSON.stringify(rt.data[k]) !== JSON.stringify(sc[k]));
  return {
    序: n.no, 节点: n.节点, 档: labelOf(n.节点, n.档), 文件: `n/${n.节点}/${n.档}`, 话: n.话,
    原文: n.原文 || undefined, 那一行: a.ctx && a.ctx !== n.原文 ? a.ctx : undefined, html: n.html,
    在: a.b.map((x: { id: string }) => x.id).join(" › ") || undefined, 组件: n.name + (a.in ? `（在 ${a.in}里）` : ""),
    路径: [a.anc, a.tag && a.tag.toLowerCase() + (a.cls ? "." + a.cls.split(" ")[0] : "")].filter(Boolean).join(" > ") || "（整块）",
    路线: rt ? routeText(rt.route) : undefined, 数据: d?.length ? Object.fromEntries(d.map((k) => [k, rt!.data[k]])) : undefined,
    ...refPaths(n.imgs ?? []), 快照: rt ? hashS(JSON.stringify(rt)) : undefined, 视图: n.face === "用" ? undefined : n.face, 场景: n.场景, 主题: n.主题,
  };
}

/* ---- 写标注的框：引擎要一条话，台子界面的框回答 ---- */
export type Got = { text: string; imgs: Ref[]; send?: boolean } | null | typeof DEL;   // send：⌘⏎ 存下就发
let answer: ((v: Got) => void) | null = null;
export function compose(c: Omit<Compose, "text" | "imgs" | "edit"> & Partial<Compose>) {
  answer?.(null);
  S.comp = { text: "", imgs: [], edit: false, ...c };
  return new Promise<Got>((ok) => (answer = ok));
}
export function answerCompose(v: Got) { const ok = answer; answer = null; S.comp = null; ok?.(v); }
/* 框开着时按到框外：框自己存下那条，这一下也不算新标注（引擎点画面时先问 takeSkip） */
let skip = false;
export const setSkip = (v: boolean) => { skip = v; };
export const takeSkip = () => { const s = skip; skip = false; return s; };
let flashT: ReturnType<typeof setTimeout> | undefined;
export function flash(text: string) { S.flash = text; clearTimeout(flashT); flashT = setTimeout(() => (S.flash = ""), 6000); }
