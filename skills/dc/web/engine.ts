// 干什么：完整稿引擎——一个地址一个 app：从起点一路用下去（推屏、抽屉、弹出、对话框、toast，有来有回）；任一节点切档就地换，路线和 app 数据不动；
//        「比」平铺一个节点这一轮的档 × 样本；标注用 anchor.ts 记在节点边界里，发出去按认领分给各会话；改一个文件只热换那一个；按住 B 看改前。
//        每个画面是 .host 影子里的 .root（replica 认这个形状）；屏和浮层是引擎自己摆的盒子（好做进退场动画），盒子里各挂一个 Vue app 画节点，共用一份响应式状态。
// 怎么跑：服务把 /docs/lab/<app>/ 发成 index.html，它载入本文件。地址参数：?shot（截图：不画台子、不读写本机存储）· cmp=<节点>[&r=<轮>]（比）· at=<节点>（从它起步）·
//        st=<快照号>（走回标注那一步）· t=<主题> · sc=<场景序号或名> · pk=<节点>:<档文件>,…（临时换档）。
// 需要什么：同一服务的 /__dc/*。档的长相全读项目 token；台子自己的版面只用 --lab-*（chrome/）。
import { createApp, defineComponent, h, inject, provide, shallowReactive, shallowRef, computed, watch, watchEffect, effectScope, onErrorCaptured, nextTick, reactive,
  type Component, type App as VApp, type InjectionKey, type EffectScope } from "vue";
import { data, bindNav, NODE, type Nav } from "./dc.ts";
import * as A from "./anchor.ts";
import { dcLint } from "./lint.ts";
import { vinfo, scopeCss, nodeSel, nodeStop, kitSel, kitStop, propsFor, LAYER_NAME, type LayerKind } from "./core.ts";
import { S, act, DEL, type Entry, pickOf, filesOf, entryOf, roundsOf, roundOf, roundFiles, order, refsOf, paramsOf, paramVars, paramChanges, pkey, markSeen, settleNotes, RECENT_MS, sitOf, topEntry, labelOf, isNow,
  insets, where, hashS, compose, flash, takeSkip, type Bundle, type Note, type Route, type Layer } from "./model.ts";
import { mountChrome } from "./chrome/index.ts";

const TOAST_MS = 1800;       // toast 停多久（台子的行为，不是长相）
const PUSH_SHIFT = "-28%";   // 推屏时底下那屏让开多少
const SEEN_MS = 1500;        // 在一个节点上停多久才算看过
const APP = decodeURIComponent(location.pathname.split("/").filter(Boolean).at(-1)!);
const Q = new URLSearchParams(location.search), SHOT = Q.has("shot");
const KEY = `dc:${location.pathname}:`;
const store = { get: <T>(k: string, d: T): T => (SHOT ? d : JSON.parse(localStorage.getItem(KEY + k) ?? "null") ?? d), set: (k: string, v: unknown) => { if (!SHOT) localStorage.setItem(KEY + k, JSON.stringify(v)); } };
const session = { get: (k: string) => (SHOT ? null : JSON.parse(sessionStorage.getItem(KEY + k) ?? "null")), set: (k: string, v: unknown) => { if (!SHOT) sessionStorage.setItem(KEY + k, JSON.stringify(v)); } };
const enc = encodeURIComponent;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

const getB = async (): Promise<Bundle> => { const r = await fetch(`/__dc/bundle?app=${enc(APP)}`); const b = await r.json(); if (!r.ok) throw new Error(b.error); return b; };
S.B = await getB();
const snap = Q.get("st") ? await (await fetch("/__dc/snap?id=" + Q.get("st"))).json() : null;
if (snap?.error) throw new Error(snap.error);

/* ---------- 模块：一个档文件一份组件定义（defs），登记给 Vue 的热更新运行时。新版本来了：
   编出来的代码没变（只改了样式）→ 不载；脚本没变（只改了模板）→ 原地换 render，组件状态都在；脚本变了 → reload，组件重建（useUi 的状态照样在） ---------- */
type Def = { comp: Component & { __hmrId?: string; render?: unknown }; cv: string; sv: string };
const HMR = (globalThis as any).__VUE_HMR_RUNTIME__ as { createRecord(id: string, c: unknown): boolean; rerender(id: string, r: unknown): void; reload(id: string, c: unknown): void };
const defs = shallowReactive(new Map<string, Def | Error>());
const loading = new Map<string, Promise<void>>();
const modUrl = (f: string, v: string, prev = false) => `/__dc/mod?app=${enc(APP)}&f=${enc(f)}&v=${v}${prev ? "&prev=1" : ""}`;
function load(file: string, e: Entry | undefined) {
  if (!e || e.err) return Promise.resolve();
  const d = defs.get(file), k = file + "@" + e.cv;
  if (d && !(d instanceof Error) && d.cv === e.cv) return Promise.resolve();
  if (!loading.has(k)) loading.set(k, import(modUrl(file, e.cv)).then((m) => {
    const c = { ...m.default, __hmrId: file }, was = defs.get(file);   // 抄一份再登记：Vue 热更新原地改登记的那个对象，直接登记 m.default 的话，文件改回这一版时浏览器给回的是被改过的它（画面不跟着回去）
    if (!was || was instanceof Error) { HMR.createRecord(file, c); return void defs.set(file, { comp: c, cv: e.cv, sv: e.sv }); }
    if (was.sv === e.sv) HMR.rerender(file, c.render); else HMR.reload(file, c);   // 都是改 was.comp 本身：页面上的 key 不变，不重建
    defs.set(file, { comp: was.comp, cv: e.cv, sv: e.sv });
  }, (err) => { defs.set(file, err instanceof Error ? err : new Error(String(err))); }).finally(() => loading.delete(k)));
  return loading.get(k)!;
}
const ensureFile = (n: string, f: string, B = S.B) => load(`n/${n}/${f}`, B.nodes[n]?.files[f]);
const ensureKits = (B = S.B) => Promise.all(Object.keys(B.kit).map((k) => load(`kit/${k}.vue`, B.kit[k])));
/* 按住 B 的上一版：不登记热更新，单独一份 */
const befores = shallowReactive(new Map<string, Component | Error>());
const preload = (B: Bundle) => Promise.all([ensureKits(B), ...Object.keys(B.nodes).map((n) => { const f = S.pinned[n] ?? B.nodes[n].pick; return f ? ensureFile(n, f, B) : null; })]);

/* ---------- 会话状态 ---------- */
S.pinned = Object.fromEntries((Q.get("pk") ?? "").split(",").filter(Boolean).map((x) => x.split(":")));
S.scens = (await import(modUrl("scenarios.ts", S.B.scen))).default;
const sysDark = matchMedia("(prefers-color-scheme: dark)");
S.themePref = (Q.get("t") as never) ?? store.get("tp", "auto");
const themeOf = () => (S.themePref === "auto" ? (sysDark.matches ? "dark" : "light") : S.themePref);
S.theme = themeOf();
const sc = Q.get("sc");
S.scen = sc ? (/^\d+$/.test(sc) ? +sc : S.scens.findIndex((s) => s.from === sc)) : store.get("sc", 0);
if (!S.scens[S.scen]) throw new Error(`没有场景 ${sc}（有：${S.scens.map((s) => s.from).join("、")}）`);
const D = S.B.app.device;
const p0 = (n: string) => clone(S.B.nodes[n]?.json.specs?.[0] ?? {});   // 没传参数 = 这个节点的第一个情况
const fresh = () => ({ data: clone(S.scens[S.scen].data), route: { stack: [{ n: Q.get("at") ?? S.B.app.start, p: p0(Q.get("at") ?? S.B.app.start) }], layers: [] } as Route });
const setData = (d: Record<string, unknown>) => { for (const k of Object.keys(data)) delete data[k]; Object.assign(data, clone(d)); };
{
  let st = snap ?? session.get("live") ?? fresh();
  if (!st.route.stack.every((r: { n: string }) => S.B.nodes[r.n])) st = fresh();
  /* 留着的那份数据是照旧场景长出来的：场景后来加的键补上（和 useUi 一个规矩），不然用到新键的档一画就抛（2026-12-07：场景加了 pend，页面重载后读回旧数据） */
  for (const [k, v] of Object.entries(clone(S.scens[S.scen].data))) if (!(k in st.data)) st.data[k] = v;
  setData(st.data); S.route = st.route;
}
S.cmp = SHOT ? Q.get("cmp") : Q.get("cmp") ?? store.get("cmp", null);
if (S.cmp && !S.B.nodes[S.cmp]) S.cmp = null;
S.notes = store.get<Note[]>("notes", []).map((n) => ({ ...n, imgs: (n.imgs ?? []).filter((x) => !x.pending) }));   // 取图半路关了页：占位丢掉
S.pv = store.get("pv", {}); S.pvSent = store.get("pvSent", {}); S.kdOff = store.get("kdOff", false);
settleNotes(); S.since = Date.now() - RECENT_MS;
const firstSeen = store.get<Record<string, string> | null>("seen", null);
if (firstSeen) S.seen = firstSeen; else Object.keys(S.B.nodes).forEach(markSeen);   // 头一回开：都算看过
/* 页面关着的时候改的（头一回开 = 全部）：一打开就落在最近改的那个节点、它最新一轮里头一个改过的档（新方案先于现状）。开着时改的由热换选中，重开不再拽走 */
const shut = store.get("shut", 0);
const landAt = SHOT || Q.has("at") || S.cmp ? null : lastChange((n) => filesOf(n).filter((f) => entryOf(n, f)!.t > shut));
if (!SHOT) addEventListener("pagehide", () => store.set("shut", Date.now()));
if (landAt && pickOf(landAt.n) !== landAt.f) { S.B.nodes[landAt.n].pick = landAt.f; void fetch(`/__dc/pick?app=${enc(APP)}`, { method: "POST", body: JSON.stringify({ node: landAt.n, v: landAt.f }) }); }   // 先换好再画，免得画两遍
function lastChange(changed: (n: string) => string[]) {
  let best: { n: string; f: string; t: number } | null = null;
  for (const n of Object.keys(S.B.nodes)) for (const f of changed(n)) { const t = entryOf(n, f)!.t; if (!best || t > best.t) best = { n, f, t }; }
  if (!best) return null;
  const fs = changed(best.n);
  const inR = roundFiles(best.n, roundOf(best.n)).filter((f) => fs.includes(f));
  return { n: best.n, f: inR.find((f) => !isNow(f)) ?? inR[0] ?? best.f };
}
if (!SHOT) {
  const keep = (k: string, get: () => unknown, where_ = store) => watch(get, (v) => where_.set(k, v), { deep: true });
  keep("notes", () => S.notes); keep("pv", () => S.pv); keep("pvSent", () => S.pvSent); keep("kdOff", () => S.kdOff); keep("seen", () => S.seen);
  keep("tp", () => S.themePref); keep("sc", () => S.scen); keep("cmp", () => S.cmp);
  watch([() => data, () => S.route], () => session.set("live", { data, route: S.route }), { deep: true });
}
let lastHot: string | null = null, selTop: string | null = null;

/* ---------- 页面上跑出来的错回报给服务：档在这里渲染、点按、定时器里抛的，写入检查查不到（它只画初始那一下、不点、不带人留下的数据）。
   挂着 wait 的 agent 当场被叫醒，没挂着的留到下一次；同一条在两次热换之间只报一回 ---------- */
const told = new Set<string>(), hotGen = shallowRef(0);
const WHERE: Record<string, string> = { "render function": "渲染", "component update": "重画", "setup function": "setup", "native event handler": "事件处理", "component event handler": "组件事件", "watcher callback": "watch", "watcher getter": "watch" };   // Vue 开发版给的出处
function oops(e: unknown, where: string, n?: string, f?: string) {
  const x = e instanceof Error ? e : new Error(String(e));
  const src = decodeURIComponent(x.stack?.match(/\/__dc\/mod\?(?:[^\s)]*&)?f=([^&\s)]+)/)?.[1] ?? "") || (n && f ? `n/${n}/${f}` : "");   // 栈里最上面那个档 / 项目组件：抛在哪个文件
  if (!src) return;   // 栈里没有档、也不是哪个节点里抛的：台子自己或浏览器的（转场被打断的「Transition was skipped」之类），不归写档的管
  const key = src + "|" + x.message;
  if (told.has(key)) return;
  told.add(key);
  const 路线 = S.cmp ? `比 ${S.cmp}` : [...(S.route?.stack ?? []), ...(S.route?.layers ?? [])].map((r) => r.n).join(" › ");
  void fetch(`/__dc/oops?app=${enc(APP)}`, { method: "POST", body: JSON.stringify({ 文件: src, 错: x.message, 在哪: WHERE[where] ?? where, 路线, 场景: S.scens?.[S.scen]?.from }) }).catch(() => {});
}
addEventListener("error", (ev) => oops(ev.error, "定时器 / 回调"));
addEventListener("unhandledrejection", (ev) => oops(ev.reason, "没接住的 Promise"));

/* ---------- 画节点：每个盒子挂一个 Vue app；<Node> 嵌别的节点，<Kit> 用项目组件 ---------- */
type Face = { host: HTMLElement; sr: ShadowRoot; root: HTMLElement & { label?: string }; over: Record<string, string>; scope: EffectScope; apps: VApp[]; box?: HTMLElement; w: number; h: number; k: number; f?: string; spec?: string };
const FACE: InjectionKey<Face> = Symbol("face"), TRAIL: InjectionKey<string[]> = Symbol("trail");
const ui: Record<string, Record<string, any>> = {}, gen = reactive<Record<string, number>>({});
const resetUi = (n: string) => { delete ui[n]; gen[n] = (gen[n] ?? 0) + 1; };   // 换档 / 换情况：界面状态重来（组件也重建）
const fileFor = (n: string, face: Face) => face.over[n] ?? pickOf(n);
const errBox = (msg: string) => h("div", { class: "dc-err" }, msg);
const listeners = (a: Record<string, unknown>) => Object.fromEntries(Object.entries(a).filter(([k]) => /^on[A-Z]/.test(k)));

const DcNode = defineComponent({
  name: "Node", inheritAttrs: false,
  props: { n: { type: String, required: true }, p: Object, top: Boolean },
  setup(props, { attrs }) {
    const face = inject(FACE)!, trail = inject(TRAIL, [] as string[]);
    provide(TRAIL, [...trail, props.n]);
    provide(NODE, { n: props.n, ui });
    const err = shallowRef<Error | null>(null);
    onErrorCaptured((e, _i, info) => { console.error(e); err.value = e as Error; oops(e, info, props.n, at.value.f); return false; });
    const at = computed(() => {
      const n = props.n;
      if (!S.B.nodes[n]) return { n, bad: `没有节点「${n}」` };
      if (trail.includes(n)) return { n, bad: `「${n}」嵌回了自己` };
      const f = fileFor(n, face), e = entryOf(n, f);
      if (!e) return { n, f, bad: `${n}：没有档 ${f}` };
      const b = S.before?.n === n && S.before.f === f ? S.before : null;
      return { n, f, e, file: `n/${n}/${f}`, key: (b ? `before:${n}/${f}@${b.v}` : `n/${n}/${f}`) + "#" + (gen[n] ?? 0), before: !!b };   // key 不带版本：改版走热更新，不重建
    });
    watch([() => at.value.key, hotGen], () => { err.value = null; });   // 换了档、或者刚热换过：红框重试一次（改好了就回来，没改好再抛、再报）
    return () => {
      const t = at.value;
      let inner = null;
      if (t.bad) inner = errBox(t.bad);
      else if (err.value) inner = errBox(`${t.n} · ${t.f} 渲染抛了：${err.value.message}`);
      else if (t.e!.err && !t.before) inner = errBox(`${t.n} · ${t.f}：${t.e!.err}`);
      else {
        const d = t.before ? befores.get(t.key!.split("#")[0]) : defs.get(t.file!), c = d && !(d instanceof Error) && "comp" in d ? d.comp : d;
        if (!c) void ensureFile(t.n, t.f!);
        else if (c instanceof Error) inner = errBox(`${t.n} · ${t.f} 载不进来：${c.message}`);
        else inner = h(c, { ...propsFor((c as { props?: unknown }).props, { ...(props.p ?? {}), ...attrs }), ...listeners(attrs), key: t.key });
      }
      if (props.top) return inner;
      return h("div", { class: ["dc-use", attrs.class], style: [t.f ? paramVars(t.n, t.f) : {}, attrs.style as never], "data-lab-use": t.n, "data-dc-n": t.n }, [inner]);
    };
  },
});
const Kit = defineComponent({
  name: "Kit", inheritAttrs: false,
  props: { n: { type: String, required: true } },
  setup(props, { attrs, slots }) {
    return () => {
      const e = S.B.kit[props.n];
      if (!e) return errBox(`没有项目组件「${props.n}」（有：${Object.keys(S.B.kit).join("、") || "无"}）`);
      if (e.err) return errBox(`项目组件 ${props.n}：${e.err}`);
      const d = defs.get(`kit/${props.n}.vue`);
      if (!d) { void ensureKits(); return null; }
      if (d instanceof Error) return errBox(`项目组件 ${props.n} 载不进来：${d.message}`);
      const c = d.comp;
      return h("span", { class: "dc-kit", "data-kit": props.n }, [h(c, attrs, slots)]);   // 包一层：@scope 里的选择器只管根的后代，组件自己的根也要算进去
    };
  },
});
/* 一个盒子（一屏、一个浮层的面板、比的一格）挂一个 app：盒子本身就是这个节点的边界（:scope），滑块变量也挂在它上面 */
function mountIn(el: HTMLElement, n: string, getP: () => Record<string, unknown>, face: Face) {
  const app = createApp({
    setup() {
      provide(FACE, face);
      watchEffect(() => { if (S.B.nodes[n]) for (const [k, v] of Object.entries(paramVars(n, fileFor(n, face)))) el.style.setProperty(k, v); });
      return () => h(DcNode, { n, p: getP(), top: true });
    },
  });
  Object.assign(app.config.globalProperties, { data, nav });
  app.config.errorHandler = (e, _i, info) => { console.error(e); oops(e, info, n, fileFor(n, face)); };
  app.component("Node", DcNode); app.component("Kit", Kit);
  app.mount(el);
  face.apps.push(app);
  return app;
}

/* ---------- 一个画面：.host 的影子里一个 .root。样式：台子给样本的底（只管行为和摆放，长相全读 token）+ 项目组件 + 用到的每个节点 ---------- */
const BASE = `
  :host { display: block; }
  * { box-sizing: border-box; }
  .root { position: relative; width: var(--dc-w); height: var(--dc-h); overflow: hidden; isolation: isolate; background: var(--bg-window); color: var(--ink); font-family: var(--font); }
  .dc-scr { position: absolute; inset: 0; display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: none; background: var(--bg-window); }
  .dc-use { display: block; }
  .dc-kit { display: contents; }
  .dc-layer { position: absolute; inset: 0; z-index: 10; }
  .dc-scrim { position: absolute; inset: 0; background: var(--scrim); }
  .dc-sheet { display: flex; flex-direction: column; justify-content: flex-end; }
  .dc-panel { position: relative; overflow-y: auto; scrollbar-width: none; background: var(--panel); }
  .dc-sheet > .dc-panel { max-height: 92%; border-radius: var(--r-xl) var(--r-xl) 0 0; box-shadow: var(--shadow-lg); }
  .dc-dialog { display: grid; place-items: center; }
  .dc-dialog > .dc-panel { max-width: calc(100% - 2 * var(--sp-6)); border-radius: var(--r-xl); box-shadow: var(--shadow-pop); }
  .dc-pop > .dc-scrim { background: none; }
  .dc-pop > .dc-panel { position: absolute; border-radius: var(--r-lg); box-shadow: var(--shadow-pop); }
  .dc-toast { position: absolute; z-index: 30; top: var(--sp-5); left: 50%; translate: -50% 0; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill);
    background: var(--panel-hi); color: var(--ink); box-shadow: var(--shadow-md); font-size: var(--fs-label); white-space: nowrap; pointer-events: none; }
  :where(button, a, [role=button]) { cursor: pointer; transition: scale var(--t-press) var(--ease-out); }
  :where(button, a, [role=button]):active { scale: .97; }
  .dc-err { margin: 8px; padding: 10px; border-radius: 8px; background: #3a1418; color: #ffb4bd; font: 12px/1.5 ui-monospace, Menlo, monospace; white-space: pre-wrap; }
  :host([data-note]) .root, :host([data-note]) .root * { cursor: crosshair !important; }
`;
function faceCss(face: Face) {
  const kits = Object.entries(S.B.kit).map(([k, e]) => (e.css ? scopeCss(e.css, kitSel(k), kitStop(k)) : "")).join("\n");
  const nodes = Object.entries(S.B.nodes).map(([n, x]) => {
    const f = fileFor(n, face), b = S.before?.n === n && S.before.f === f ? S.before : null;
    return scopeCss(x.css + "\n" + (b ? b.css : x.files[f]?.css ?? ""), nodeSel(n), nodeStop(n));
  }).join("\n");
  return kits + "\n" + nodes;
}
function makeFace(w: number, h: number, label: string, over: Record<string, string> = {}): Face {
  const host = document.createElement("div");
  host.className = "host";
  const sr = host.attachShadow({ mode: "open" });
  sr.innerHTML = `<style>${BASE}</style><style></style><div class="root" style="--dc-w:${w}px;--dc-h:${h}px"></div>`;
  const root = sr.lastChild as Face["root"], st = sr.children[1] as HTMLStyleElement;
  root.label = label;
  const face: Face = { host, sr, root, over, scope: effectScope(), apps: [], w, h, k: 1 };
  face.scope.run(() => watchEffect(() => { st.textContent = faceCss(face); }));
  if (S.noting) host.toggleAttribute("data-note", true);
  wireNotes(face);
  return face;
}
const dropFace = (f: Face) => { f.apps.forEach((a) => a.unmount()); f.scope.stop(); };

/* ---------- 「用」：一台设备，栈里的画面 + 浮层 ---------- */
const stage = document.getElementById("dc-stage")!;
let live: Face | null = null, scrEls: HTMLElement[] = [], layEls: HTMLElement[] = [], tiles: Face[] = [];
const faces = () => (S.cmp ? tiles : live ? [live] : []);
const appOf = new WeakMap<HTMLElement, VApp>();
const ms = (name: string) => { const t = document.createElement("i"); t.style.transitionDuration = `var(${name})`; live!.root.append(t); const v = parseFloat(getComputedStyle(t).transitionDuration) * 1000; t.remove(); return v; };
const ease = (name: string) => getComputedStyle(live!.root).getPropertyValue(name).trim();
const play = (el: Element, kf: Keyframe[], t: string, e: string) => el.animate(kf, { duration: ms(t), easing: ease(e), fill: "both" }).finished;
const settle = (an: Promise<Animation>) => an.then((a) => { a.cancel(); pinsSoon(); });
const box = (cls: string) => { const el = document.createElement("div"); el.className = cls; return el; };
function mkScr(r: Route["stack"][number]) {
  const el = box("dc-scr");
  el.dataset.labB = "画面:" + r.n; el.dataset.dcN = r.n;
  live!.root.append(el);
  appOf.set(el, mountIn(el, r.n, () => r.p, live!));
  return el;
}
function mkLayer(L: Layer) {
  const el = box(`dc-layer dc-${L.kind}`), scrim = box("dc-scrim"), pn = box("dc-panel");
  scrim.onclick = () => { if (!S.noting) nav.close(); };
  pn.dataset.labB = LAYER_NAME[L.kind] + ":" + L.n; pn.dataset.dcN = L.n;
  el.append(scrim, pn);
  live!.root.append(el);
  appOf.set(el, mountIn(pn, L.n, () => L.p, live!));
  if (L.kind === "pop") placePop(pn, L.at!);
  return el;
}
const unmount = (el: HTMLElement) => { const a = appOf.get(el); if (a) { a.unmount(); live?.apps.splice(live.apps.indexOf(a), 1); } el.remove(); };
const hide = (el: HTMLElement) => { el.inert = true; el.style.visibility = "hidden"; };
const show = (el: HTMLElement) => { el.inert = false; el.style.visibility = ""; };
function syncInert() {
  layEls.forEach((el, i) => (el.inert = i < layEls.length - 1));
  if (scrEls.length) scrEls.at(-1)!.inert = layEls.length > 0;
}
function teardown() { if (live) dropFace(live); tiles.forEach(dropFace); live = null; tiles = []; scrEls = []; layEls = []; }
function buildLive() {
  teardown();
  live = makeFace(D.w, D.h, "用");
  stage.replaceChildren(fitBox(live));
  live.box!.classList.add("dc-dev");
  live.root.addEventListener("scroll", pinsSoon, true);
  scrEls = S.route.stack.map(mkScr); layEls = S.route.layers.map(mkLayer);
  scrEls.slice(0, -1).forEach(hide);
  syncInert();
  after();
}
function placePop(pn: HTMLElement, at: Layer["at"]) {
  const W = D.w, H = D.h, k = live!.k, r = pn.getBoundingClientRect(), w = r.width / k, h = r.height / k, a = at ?? { x: W / 2, y: H / 3, w: 0, h: 0 };
  const left = Math.min(Math.max(8, a.x), W - w - 8), top = a.y + a.h + 6 + h > H - 8 ? Math.max(8, a.y - h - 6) : a.y + a.h + 6;
  Object.assign(pn.style, { left: left + "px", top: top + "px", transformOrigin: `${a.x + a.w / 2 - left}px ${a.y > top ? "100%" : "0"}` });
}
const need = (n: string, how: string) => { if (!S.B.nodes[n]) throw new Error(`nav.${how}("${n}")：没有这个节点`); };
/* 浮层进退：退场是同样的帧倒着放 */
function layerAnim(el: HTMLElement, kind: LayerKind, out: boolean) {
  const [s, p] = el.children, o = (kf: Keyframe[]) => (out ? kf.toReversed() : kf);
  if (kind === "sheet") return Promise.all([play(s, o([{ opacity: 0 }, { opacity: 1 }]), "--t-sheet", "--ease-out"), play(p, o([{ translate: "0 100%" }, { translate: "0 0" }]), "--t-sheet", "--ease-drawer")]);
  if (kind === "dialog") return Promise.all([play(s, o([{ opacity: 0 }, { opacity: 1 }]), "--t-med", "--ease-out"), play(p, o([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }]), "--t-med", "--ease-out")]);
  return Promise.all([play(p, o([{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }]), "--t-fast", "--ease-out")]);
}
function inLive(how: string) { if (live) return true; flash(`比里不跳转（nav.${how}）：按 C 回「用」`); return false; }
async function open(kind: LayerKind, n: string, p: Record<string, unknown> | undefined, from?: Element | null) {
  need(n, kind);
  if (!inLive(kind)) return;
  await ensureFile(n, pickOf(n));
  const r = live!.root.getBoundingClientRect(), a = from?.getBoundingClientRect(), k = live!.k;
  S.route.layers.push({ kind, n, p: p ?? p0(n), ...(a && { at: { x: (a.left - r.left) / k, y: (a.top - r.top) / k, w: a.width / k, h: a.height / k } }) });
  const el = mkLayer(S.route.layers.at(-1)!);
  layEls.push(el); syncInert(); after();
  layerAnim(el, kind, false).then((as) => { as.forEach((x) => x.cancel()); pinsSoon(); });
}
function closeTop() {
  const L = S.route.layers.pop(), el = layEls.pop();
  if (!L || !el) return;
  el.inert = true; syncInert(); after();
  layerAnim(el, L.kind, true).then(() => { unmount(el); pinsSoon(); });
}
const anchorEl = (x: unknown) => (x instanceof Event ? ((x.currentTarget ?? x.target) as Element) : x instanceof Element ? x : null);
const nav: Nav = {
  go(n, p) {
    need(n, "go");
    if (!inLive("go")) return;
    void ensureFile(n, pickOf(n)).then(() => {
      while (S.route.layers.length) closeTop();
      S.route.stack.push({ n, p: p ?? p0(n) });
      const el = mkScr(S.route.stack.at(-1)!), prev = scrEls.at(-1)!;
      scrEls.push(el); prev.inert = true; after();
      play(prev, [{ translate: "0 0" }, { translate: `${PUSH_SHIFT} 0` }], "--t-slow", "--ease-out").then(() => { if (scrEls.at(-1) !== prev) hide(prev); });   // 推到一半就返回了：它已经回到最上面，别再藏
      settle(play(el, [{ translate: "100% 0" }, { translate: "0 0" }], "--t-slow", "--ease-out"));
    });
  },
  back() {
    if (!live) return;
    if (S.route.layers.length) return closeTop();
    if (S.route.stack.length < 2) return;
    S.route.stack.pop();
    const el = scrEls.pop()!, prev = scrEls.at(-1)!;
    show(prev); el.inert = true; syncInert(); after();
    play(el, [{ translate: "0 0" }, { translate: "100% 0" }], "--t-slow", "--ease-out").then(() => unmount(el));
    settle(play(prev, [{ translate: `${PUSH_SHIFT} 0` }, { translate: "0 0" }], "--t-slow", "--ease-out"));
  },
  tab(n, p) {
    need(n, "tab");
    if (!inLive("tab")) return;
    void ensureFile(n, pickOf(n)).then(() => {
      while (S.route.layers.length) closeTop();
      scrEls.forEach(unmount);
      S.route.stack = [{ n, p: p ?? p0(n) }];
      scrEls = [mkScr(S.route.stack[0])]; syncInert(); after();
      settle(play(scrEls[0], [{ opacity: 0 }, { opacity: 1 }], "--t-fast", "--ease-out"));
    });
  },
  sheet: (n, p) => void open("sheet", n, p),
  dialog: (n, p) => void open("dialog", n, p),
  pop: (n, at, p) => void open("pop", n, p, anchorEl(at)),
  close: closeTop,
  toast(text) {
    if (!live) return;
    const t = box("dc-toast");
    t.textContent = text;
    live.root.append(t);
    const kf = [{ opacity: 0, translate: "-50% -8px" }, { opacity: 1, translate: "-50% 0" }];
    play(t, kf, "--t-med", "--ease-out");
    setTimeout(() => play(t, kf.toReversed(), "--t-med", "--ease-out").then(() => t.remove()), TOAST_MS);
  },
  after(t, fn) { setTimeout(fn, t); },
};
bindNav(nav);

/* ---------- 「比」：一个节点这一轮的档 × 样本平铺，一格一个画面 ---------- */
async function drawCmp() {
  const n = S.cmp!, x = S.B.nodes[n], tile = x.json.tile ?? D, files = roundFiles(n, Q.get("r") ? +Q.get("r")! : roundOf(n));
  const specs = x.json.specs?.length ? x.json.specs : [{ from: "默认" }];
  await Promise.all(files.map((f) => ensureFile(n, f)));
  teardown();
  stage.replaceChildren();
  let k = 0;
  for (const f of files) for (const sp of specs) {
    const face = makeFace(tile.w, tile.h, `${labelOf(n, f)} · ${sp.from}`, { [n]: f });
    Object.assign(face.root.dataset, { labB: "画面:" + n, dcN: n });
    Object.assign(face, { f, spec: sp.from });
    mountIn(face.root, n, () => sp, face);
    const b = box("dc-tile");
    b.innerHTML = `<b></b>`;
    b.firstElementChild!.textContent = face.root.label!;
    b.append(fitBox(face, tile.w, tile.h));
    b.style.viewTransitionName = "dc-t" + k++;   // 每格各自淡（见 index.html 的 view-transition）
    stage.append(b);
    tiles.push(face);
  }
  after();
}
const redrawView = () => (S.cmp ? drawCmp() : buildLive());

/* ---------- 标注（anchor.ts）：记在节点边界里，发出去带原文、html、路线、数据、快照 ---------- */
const faceKey = (face: Face) => (face === live ? "用" : `比:${S.cmp}:${face.f}:${face.spec}`);
const ownerOf = (el: Element) => el.closest<HTMLElement>("[data-dc-n]");
const BLOCK = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "dblclick", "contextmenu"];
function wireNotes(face: Face) {
  for (const t of BLOCK) face.root.addEventListener(t, (e) => { if (S.noting) { e.stopPropagation(); if (t !== "pointerdown") e.preventDefault(); } }, true);   // 标注时点下去不触发拖动、按下
  face.root.addEventListener("pointermove", (e) => { if (S.noting) ring(A.pick(e.composedPath()[0], face.root, e.altKey)); });
  face.root.addEventListener("click", async (e) => {
    if (!S.noting) return;
    e.preventDefault(); e.stopPropagation();
    const el = A.pick(e.composedPath()[0], face.root, e.altKey) as HTMLElement | null;
    if (!el || takeSkip()) return;   // takeSkip：这一下是为了收起正在写的那条
    ring(el);
    const no = Math.max(0, ...S.notes.map((x) => x.no)) + 1, name = el.dataset.name || el.getAttribute("aria-label") || (el.textContent ?? "").trim().slice(0, 24), r = el.getBoundingClientRect();
    const got = await compose({ x: e.clientX, y: e.clientY, no, name });
    ring(null);
    if (!got || got === DEL) return;
    const n = ownerOf(el)?.dataset.dcN ?? S.cmp!, fr = face.root.getBoundingClientRect();
    S.notes.push({ no, face: faceKey(face), 节点: n, 档: face.over[n] ?? pickOf(n), 话: got.text, imgs: got.imgs, a: A.describe(el, face.root), state: "open", name,
      原文: A.textOf(el), html: A.htmlOf(el).replace(/ data-v-app=""/g, "").slice(0, 320),
      ex: (e.clientX - r.left) / r.width, ey: (e.clientY - r.top) / r.height, fx: (e.clientX - fr.left) / fr.width, fy: (e.clientY - fr.top) / fr.height,
      ...(face === live && { rt: clone({ data, route: S.route }) }), 场景: S.scens[S.scen].from, 主题: S.theme });
    if (got.send) send();
  }, true);
}
/* 钉子、描边压在台子外壳（z 40）底下：不画到写标注的框上 */
const pinLayer = document.createElement("div");
pinLayer.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;z-index:39";
const ringEl = document.createElement("div");
/* 选中描边要轻：细线 + 一层很淡的底，认得出是哪块就够，不抢画面 */
ringEl.style.cssText = "position:absolute;pointer-events:none;z-index:38;border-radius:4px;box-shadow:0 0 0 1px rgb(90 108 255 / .8);background:rgb(90 108 255 / .07);display:none";
/* 台子自己的动效（钉子、描边、改动闪一下）：进出 ease-out，退场是进场的 0.7，可中途掉头 */
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)", T_FAST = 160, T_EXIT = 110;
let ringOut: Animation | null = null;
function ring(el: Element | null) {
  if (!el) {   // 淡出再藏；淡出途中又要描别的：掐掉淡出，接着用
    if (ringEl.style.display === "none" || ringOut) return;
    ringOut = ringEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_EXIT, easing: EASE_OUT, fill: "forwards" });
    ringOut.finished.then(() => { ringEl.style.display = "none"; ringOut?.cancel(); ringOut = null; }, () => {});
    return;
  }
  const shown = ringEl.style.display !== "none" && !ringOut;
  if (ringOut) { ringOut.cancel(); ringOut = null; }
  const r = el.getBoundingClientRect();
  Object.assign(ringEl.style, { display: "block", left: r.left + scrollX + "px", top: r.top + scrollY + "px", width: r.width + "px", height: r.height + "px" });
  if (!shown) ringEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T_FAST, easing: EASE_OUT });   // 跟着指针换元素时不再淡：高频，直接跳过去
}
const scrolledOut = (el: Element, root: Element, r: DOMRect) => { for (let x = el.parentElement; x && x !== root; x = x.parentElement) { if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(x).overflow)) continue; const s = x.getBoundingClientRect(); if (r.bottom < s.top || r.top > s.bottom || r.right < s.left || r.left > s.right) return true; } return false; };
/* 钉子：小水滴尖朝点过的地方，发过的灰、淡；元素此刻看不见（收起、切走、滚出去）就藏。点开接着改、✕ 删；发过的改了话就退回没发。
   一条标注一颗钉子常驻（按号认）：新的从尖上长出来，答完 / 删掉 / 看不见了缩回尖上；位置变了只挪，不重建 */
type Pin = HTMLButtonElement & { out?: Animation | null };
const pins = new Map<number, Pin>();
const PIN_KF = [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }];
function pinOut(no: number) {
  const b = pins.get(no);
  if (!b || b.out) return;
  b.style.pointerEvents = "none";   // 缩回去的半路不接点击
  b.out = b.animate(PIN_KF.toReversed(), { duration: T_EXIT, easing: EASE_OUT, fill: "forwards" });
  b.out.finished.then(() => { b.remove(); pins.delete(no); }, () => {});
}
function placePins() {
  if (SHOT) return;
  const want = new Set<number>();
  for (const face of faces()) {
    const fr = face.root.getBoundingClientRect();
    for (const n of S.notes.filter((x) => x.face === faceKey(face))) {
      const { at, el } = A.resolve(face.root, n.a), r = el?.getBoundingClientRect();
      if (at === "away" || (el && (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || scrolledOut(el, face.root, r)))) continue;
      want.add(n.no);
      let b = pins.get(n.no);
      if (b?.out) { b.out.cancel(); b.out = null; }   // 缩回去的半路又该出现：掐掉，就在原地
      if (!b) { b = document.createElement("button") as Pin; pins.set(n.no, b); pinLayer.append(b); b.animate(PIN_KF, { duration: T_FAST, easing: EASE_OUT }); }
      const lost = at === "lost", sent = n.state === "sent";
      b.textContent = String(n.no); b.title = (lost ? "失位：认不出原来那个元素了（被删或改得认不出）· " : "") + n.话;
      b.className = "lab-pin" + (lost ? " lost" : "");
      const x = r ? r.left + (n.ex ?? 1) * r.width : fr.left + n.fx * fr.width, y = r ? r.top + (n.ey ?? 0) * r.height : fr.top + n.fy * fr.height;
      b.style.cssText = `position:absolute;left:${x + scrollX}px;top:${y + scrollY}px;min-width:20px;height:20px;padding:0 6px;box-sizing:border-box;border:0;border-radius:10px 10px 10px 2px;translate:0 -100%;transform-origin:0 100%;
        display:grid;place-items:center;pointer-events:auto;cursor:pointer;font:650 10.5px/1 ui-monospace,Menlo,monospace;transition:scale 120ms ${EASE_OUT},background-color 220ms ${EASE_OUT},opacity 220ms ${EASE_OUT};
        ${lost ? "background:rgb(0 0 0 / .45);color:#c8ccd2;box-shadow:inset 0 0 0 1.5px #8e949e" : `color:#fff;background:${sent ? "#8e949e" : "#5a6cff"};opacity:${sent ? 0.6 : 1};box-shadow:0 1px 4px rgb(0 0 0 / .3)`}`;
      b.onclick = () => editNote(n, el, x, y);
      b.onpointerenter = () => { b!.style.scale = "1.15"; ring(el); };
      b.onpointerleave = () => { b!.style.scale = "1"; if (!S.comp) ring(null); };   // 框开着时描边留在它改的那块上
    }
  }
  for (const no of [...pins.keys()]) if (!want.has(no)) pinOut(no);
}
/* 点开一条标注接着改（钉子、右下列表都走这里）：发过的改了话就退回没发 */
async function editNote(n: Note, el: Element | undefined, x: number, y: number) {
  ring(el ?? null);
  const got = await compose({ x, y, no: n.no, name: n.name, text: n.话, imgs: n.imgs, edit: true });
  ring(null);
  const i = S.notes.findIndex((m) => m.no === n.no);
  if (got === DEL) S.notes.splice(i, 1);
  else if (got && (got.text !== n.话 || JSON.stringify(got.imgs) !== JSON.stringify(n.imgs ?? []))) Object.assign(S.notes[i], { 话: got.text, imgs: got.imgs, state: "open", batch: undefined });
  if (got && got !== DEL && got.send) send();
}
/* agent 改完：改到的那个节点（或项目组件）在屏上闪一圈再淡掉，看得出改在哪。只描边、不盖内容 */
function flashChanged(f: string) {
  const m = f.match(/^n\/([^/]+)\/(r\d+\/|node\.css)/), k = f.match(/^kit\/(.+)\.vue$/);
  const sel = m ? `[data-dc-n="${CSS.escape(m[1])}"]` : k ? `[data-kit="${CSS.escape(k[1])}"]` : null;
  if (!sel || SHOT) return;
  const els = faces().flatMap((face) => [face.root, ...face.root.querySelectorAll<HTMLElement>(sel)]
    .filter((e) => e.matches(sel) && !e.closest("[inert]") && e.checkVisibility({ visibilityProperty: true })).map((e) => [face, e] as const)).slice(0, 12);
  for (const [face, e] of els) {
    const box = e.classList.contains("dc-kit") ? (e.firstElementChild as HTMLElement) ?? e : e, r = box.getBoundingClientRect();   // 项目组件外面那层是 display: contents，没有盒子
    if (!r.width || !r.height) continue;
    /* 圈的圆角跟着它圈的东西：整屏（或整格）用画面外框的圆角，别的用元素自己的（按缩放换成屏幕像素） */
    const whole = box === face.root || box.classList.contains("dc-scr"), rad = whole ? getComputedStyle(face.box ?? face.host).borderRadius : `${(parseFloat(getComputedStyle(box).borderTopLeftRadius) || 4) * face.k}px`;
    const d = document.createElement("div");
    d.style.cssText = `position:absolute;left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;pointer-events:none;z-index:37;border-radius:${rad};box-shadow:0 0 0 2px #5a6cff,0 0 0 6px rgb(90 108 255 / .16)`;
    document.body.append(d);
    d.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 1300, easing: "linear" }).finished.then(() => d.remove());
  }
}
let pinQ = false;
function pinsSoon() { if (pinQ) return; pinQ = true; void nextTick(() => { pinQ = false; placePins(); markHere(); }); }   // 等 Vue 画完再摆；不用 rAF：后台标签页里它不跑
/* 此刻屏上有哪些节点：左栏给这些行打点 */
function markHere() { const h = shown(); if (h.join() !== S.here.join()) S.here = h; }

async function send() {
  const open_ = S.notes.filter((n) => n.state === "open"), params = paramChanges();
  const ship = !open_.length && !Object.keys(params).length;   // 没标注也没拉滑块 = 定了，叫 agent 照选档实装
  const snaps = Object.fromEntries(open_.filter((n) => n.rt).map((n) => [hashS(JSON.stringify(n.rt)), n.rt]));
  if (Object.keys(snaps).length) await fetch("/__dc/snap", { method: "POST", body: JSON.stringify(snaps) });
  const picks = Object.fromEntries(Object.keys(S.B.nodes).map((n) => [n, pickOf(n)]));
  const r = await fetch(`/__dc/send?app=${enc(APP)}`, { method: "POST", body: JSON.stringify({ 标注: open_.map(where), ...(Object.keys(params).length && { 参数: params }), ...(ship && { 实装: true }), 选档: picks, 在看: { 场景: S.scens[S.scen].from, 主题: S.theme, 视图: S.cmp ? "比 " + S.cmp : "用" } }) });
  const got = await r.json();
  if (!r.ok) return flash("没发出去：" + got.error);
  for (const n of open_) Object.assign(n, { state: "sent", batch: got.find((g: { 序: number[] }) => g.序.includes(n.no))?.batch });
  S.pvSent = clone(S.pv);
  S.since = Date.now() - RECENT_MS;
  if (ship) flash("叫实装了");
}

/* ---------- 热换：改了哪个文件只换哪个；app.json / 场景改了整页重来 ---------- */
async function hot(f: string) {
  lastHot = f;
  if (f === "app.json" || f === "scenarios.ts") return location.reload();
  const nb = await getB();
  await preload(nb);
  if (S.cmp && nb.nodes[S.cmp]) { const r = Q.get("r") ? +Q.get("r")! : roundOf(S.cmp); await Promise.all(Object.keys(nb.nodes[S.cmp].files).filter((x) => vinfo(x).r === r).map((x) => ensureFile(S.cmp!, x, nb))); }
  if (f === "@tokens" || (f.endsWith(".css") && !f.startsWith("n/"))) (document.getElementById("dc-tokens") as HTMLLinkElement).href = nb.tokens + "?v=" + Date.now();
  const cmpFiles = S.cmp ? Object.keys(S.B.nodes[S.cmp]?.files ?? {}).join() : "";
  const m = f.match(/^n\/([^/]+)\/(r\d+\/.+\.vue)$/), existed = !!(m && S.B.nodes[m[1]]?.files[m[2]]);
  S.B = nb; S.since = Date.now() - RECENT_MS;
  told.clear(); hotGen.value++;
  if (S.cmp && !S.B.nodes[S.cmp]) { S.cmp = null; buildLive(); }
  else if (S.cmp && Object.keys(S.B.nodes[S.cmp].files).join() !== cmpFiles) await drawCmp();
  /* 改完直接看最新：新开一轮 → 换上新一轮第一档；改了已有的一档 → 换上它；新加的档只标「新」，除非现在看的是现状（先写现状再写新方案：换到头一个新方案）。都选中那个节点、看最新一轮 */
  void nextTick(() => flashChanged(f));
  const nr = newRounds();
  if (nr) select(nr);
  else if (m && nb.nodes[m[1]]?.files[m[2]]) {
    delete S.rv[m[1]];
    if (existed || isNow(pickOf(m[1]))) await pick(m[1], m[2], true);
    select(m[1]);
  }
  after();
}
/* 按住 B：改前（最后一个热换的档的上一版）；松开回来 */
async function holdBefore(on: boolean) {
  if (!on) { S.before = null; return pinsSoon(); }
  const f = lastHot, m = f?.match(/^n\/([^/]+)\/(r\d+\/.+\.vue)$/);
  if (!m || S.before) return;
  const r = await fetch(`/__dc/prev?app=${enc(APP)}&f=${enc(f!)}`);
  if (!r.ok) return flash("这个档还没有上一版");
  const e = await r.json();
  const k = `before:${m[1]}/${m[2]}@${e.v}`;
  if (!befores.has(k)) befores.set(k, await import(modUrl(f!, e.v, true)).then((x) => x.default, (err) => err));
  S.before = { n: m[1], f: m[2], v: e.v, css: e.css };
  pinsSoon();
}

/* ---------- 缩放：画面按台子让出来的地方放到最大（截图模式不缩） ---------- */
const PAD = 16, TGAP = 24, LAB = 24, ZMAX = 1.6, ZMIN = 0.45;
function fitBox(face: Face, w = D.w, h = D.h) { const b = box("dc-fit"); face.host.style.transformOrigin = "0 0"; b.append(face.host); Object.assign(face, { box: b, w, h, k: 1 }); return b; }
function scaleTo(face: Face, k: number) { face.k = k; face.host.style.transform = k === 1 ? "" : `scale(${k})`; face.box!.style.width = face.w * k + "px"; face.box!.style.height = face.h * k + "px"; }
function fit() {
  if (SHOT) return;
  const I = insets(), W = innerWidth - I.left - I.right - 2 * PAD, H = innerHeight - I.top - I.bottom - 2 * PAD;
  Object.entries(I).forEach(([k, v]) => stage.style.setProperty("--in-" + k, v + "px"));
  if (live) return scaleTo(live, Math.min(ZMAX, W / D.w, H / D.h));
  if (!tiles.length) return;
  const { w, h } = tiles[0];
  let k = 0;
  for (let cols = 1; cols <= tiles.length; cols++) { const rows = Math.ceil(tiles.length / cols); k = Math.max(k, Math.min(ZMAX, (W - (cols - 1) * TGAP) / (cols * w), (H - rows * LAB - (rows - 1) * TGAP) / (rows * h))); }
  tiles.forEach((f) => scaleTo(f, Math.max(k, ZMIN)));   // 太多格放不下就不再缩，往下滚
}

/* ---------- 选节点：不在屏上就替人走过去 ---------- */
const topNode = () => topEntry().n;
function shown() {   // 此刻屏上的节点：最上面那层在前；推走的那屏不算，哪怕还在滑
  if (!live) return [S.cmp!];
  const els = [scrEls.at(-1)!, ...layEls].flatMap((r) => [r, ...r.querySelectorAll<HTMLElement>("[data-dc-n]")]).filter((e) => e.dataset.dcN && e.checkVisibility());
  const top = topNode(), ns = [...new Set(els.map((e) => e.dataset.dcN!))];
  return [top, ...ns.filter((n) => n !== top)];
}
function hostOf(n: string) {   // 谁嵌着它 / 谁拉起它：屏上就有的优先，否则按清单顺序第一个
  const here = live ? shown() : [], hs = order().flatMap(([m]) => refsOf(m).filter(([to, k]) => to === n && k !== "go" && k !== "tab").map(([, k]) => [m, k] as const));
  return hs.find(([m]) => here.includes(m)) ?? hs[0] ?? null;
}
function reveal(n: string) {
  if (S.cmp) return setView(n);
  if (shown().includes(n)) return;
  const chain: [string, string][] = [], seen = new Set([n]);
  let x = n;
  for (let hh; (hh = hostOf(x)) && !seen.has(hh[0]); x = hh[0]) { seen.add(hh[0]); chain.unshift([x, hh[1]]); }
  const go = async () => {
    await Promise.all([x, ...chain.map(([m]) => m)].map((m) => ensureFile(m, pickOf(m))));
    if (topNode() !== x || S.route.layers.length) {
      while (S.route.layers.length) closeTop();
      scrEls.forEach(unmount);
      S.route.stack = [{ n: x, p: p0(x) }]; scrEls = [mkScr(S.route.stack[0])];
    }
    for (const [m, how] of chain) if (how !== "use") await open(how as LayerKind, m, undefined);
    if (want === n) S.sel = n;   // 半路关浮层、换屏时 after() 会把选中换成最上面那屏：走到了再选回它
    selTop = topNode();   // 走到了：选中的还是它，不换成走到的那屏
    syncInert(); after();
    await nextTick();
    if (S.sel === n && !shown().includes(n)) flash(`「${n}」嵌在别的屏里，此刻的数据下没出现：先走到它出现的那一步，或按 C 单独看它`);
  };
  void go();
}
let want = "";   // 人（或热换）最后点名要看的节点
function select(n: string) { want = n; reveal(n); S.sel = n; if (live) selTop = topNode(); trackSeen(); }

/* 离开一个节点（看过 1.5 秒以上）才算看过：只摘「新 / 改」徽标 */
let selAt = { n: "", t: 0 };
function trackSeen() {
  if (SHOT) return;
  if (selAt.n === S.sel) return;
  if (selAt.n && S.B.nodes[selAt.n] && performance.now() - selAt.t > SEEN_MS) markSeen(selAt.n);
  selAt = { n: S.sel, t: performance.now() };
}
addEventListener("pagehide", () => { if (selAt.n && S.B.nodes[selAt.n] && performance.now() - selAt.t > SEEN_MS) markSeen(selAt.n); });
/* agent 开了新一轮：换上新一轮的第一档、选中它（看最新一轮是默认） */
let rc = store.get<Record<string, number> | null>("rc", null);
function newRounds() {
  const now = Object.fromEntries(Object.keys(S.B.nodes).map((n) => [n, Math.max(0, ...roundsOf(n))]));
  const got = rc ? Object.keys(now).filter((n) => rc![n] != null && now[n] > rc![n]) : [];
  rc = now; store.set("rc", rc);
  for (const n of got) { delete S.rv[n]; void pick(n, roundFiles(n, now[n])[0]); }
  return got[0];
}

/* ---------- 换档、视图、情况、主题、滑块；撤回 ---------- */
type Undo = { k: "pick"; n: string; from: string; to: string } | { k: "pv"; n: string; src: string; f: string; key: string; from: number; to: number; t: number };
const undos: Undo[] = [], redos: Undo[] = [];
function did(x: Undo) {
  const l = undos.at(-1);
  if (x.k === "pv" && l?.k === "pv" && l.key === x.key && l.n === x.n && l.src === x.src && l.f === x.f && x.t - l.t < 800) Object.assign(l, { to: x.to, t: x.t });   // 一次拖动记一条
  else undos.push(x);
  redos.length = 0;
}
/* 排队一下一下来：连按两下时上一下还在等换档，并发会让先按的那下最后才设选中，停在错的节点上 */
let undoQ = Promise.resolve();
function undo(re: boolean) { const p = undoQ.then(() => undoOne(re)); undoQ = p.catch(() => {}); return p; }   // 一下抛了照样报给调用方，后面的不被卡死
async function undoOne(re: boolean) {
  flushMorph();
  const x = (re ? redos : undos).pop();
  if (!x) return;
  (re ? undos : redos).push(x);
  if (x.k === "pick") await pick(x.n, re ? x.to : x.from, true);
  else { if (pickOf(x.n) !== x.f) await pick(x.n, x.f, true); setParam(x.n, x.src, x.key, re ? x.to : x.from, true); }
  S.sel = x.n;
}
async function pick(n: string, f: string, quiet = false) {
  flushMorph();
  if (pickOf(n) === f && !S.pinned[n]) return after();   // 已经是它：别重建（热换要留住输入框里的字）
  if (!quiet) did({ k: "pick", n, from: pickOf(n), to: f });
  await ensureFile(n, f);
  await morph(() => { S.B.nodes[n].pick = f; delete S.pinned[n]; resetUi(n); });
  if (!SHOT) void fetch(`/__dc/pick?app=${enc(APP)}`, { method: "POST", body: JSON.stringify({ node: n, v: f }) });
  after();
}
function setParam(n: string, src: string, key: string, v: number, quiet = false) {
  const k = pkey(n, src, pickOf(n)), o = (S.pv[k] ??= {}), { p } = paramsOf(n).find((x) => x.src === src && x.p.key === key)!, was = o[key] ?? p.def;
  if (!quiet && was !== v) did({ k: "pv", n, src, f: pickOf(n), key, from: was, to: v, t: performance.now() });
  if (v === p.def) delete o[key]; else o[key] = v;
  if (!Object.keys(o).length) delete S.pv[k];
}
/* 换档、情况、场景、轮次（比）、用 / 比：画面原地交叉淡化（View Transition 只截画面，台子照常可点）；明暗整页淡过去。
   改动要等下一帧截完旧画面才落下：连按时下一下先把上一下就地落下（flushMorph），否则读到的还是旧的现选 */
let pend: { fn: () => unknown; t: ViewTransition } | null = null;
function flushMorph() { if (!pend) return; const { fn, t } = pend; pend = null; t.skipTransition(); void fn(); }
function morph(fn: () => unknown, all = false) {
  flushMorph();
  if (SHOT || !document.startViewTransition || document.hidden) return Promise.resolve(fn());
  document.documentElement.toggleAttribute("data-vt-all", all);
  const t = document.startViewTransition(async () => { if (pend?.t !== t) return; pend = null; await fn(); await nextTick(); });
  pend = { fn, t };
  t.finished.finally(() => { if (!pend) document.documentElement.removeAttribute("data-vt-all"); });
  return t.updateCallbackDone;
}
function setView(n: string | null) { return morph(() => { S.cmp = n; return redrawView(); }); }
function setScen(i: number) { return morph(() => { S.scen = i; const f = fresh(); setData(f.data); S.route = f.route; Object.keys(ui).forEach(resetUi); return redrawView(); }); }
function setTheme(pref: typeof S.themePref) { return morph(() => { S.themePref = pref; S.theme = themeOf(); document.documentElement.dataset.theme = S.theme; }, true); }
const nextTheme = () => (flushMorph(), setTheme(({ auto: "light", light: "dark", dark: "auto" } as const)[S.themePref]));   // 系统 → 亮 → 暗 → 系统
sysDark.addEventListener("change", () => S.themePref === "auto" && setTheme("auto"));
function setNoting(on: boolean) { S.noting = on; document.body.classList.toggle("noting", on); for (const f of faces()) f.host.toggleAttribute("data-note", on); if (!on) ring(null); }
function setSit(i: number) { const e = topEntry(); return morph(() => { e.p = clone(S.B.nodes[e.n].json.specs![i]); resetUi(e.n); }); }
function setRound(n: string, r: number) { S.rv[n] = r; if (S.cmp) void morph(drawCmp); }
function after() {
  if (S.cmp) S.sel = S.cmp;
  else if (live && topNode() !== selTop) S.sel = selTop = topNode();
  trackSeen(); fit(); pinsSoon();
}
const step = (d: number) => { const fs = roundFiles(S.sel, roundOf(S.sel)), i = fs.indexOf(pickOf(S.sel)); if (fs.length) void pick(S.sel, fs[i < 0 ? 0 : (i + d + fs.length) % fs.length]); };
const cyc = <T>(xs: T[], x: T, d: number) => xs[(xs.indexOf(x) + d + xs.length) % xs.length];
const stepNode = (d: number) => { const o = order().map(([n]) => n); select(cyc(o, S.sel, d)); };

Object.assign(act, {
  select, pick: (n: string, f: string) => void pick(n, f), setRound, setSit, setView, setScen, nextTheme, setNoting, send: () => void send(), setParam,
  knobs: () => { S.kdOff = !S.kdOff; },
  locate(note: Note | null) { if (!note) return void (S.comp || ring(null)); const f = faces().find((x) => faceKey(x) === note.face); ring(f ? A.resolve(f.root, note.a).el : null); },
  goto(note: Note) {   // 标注列表点一条：走回标它时那一屏（路线、数据、情况都回去），在钉子那儿把它打开接着改
    const [v, n] = note.face.split(":");
    const then = () => nextTick(() => {
      const f = faces().find((x) => faceKey(x) === note.face);
      if (!f) return;
      const fr = f.root.getBoundingClientRect(), { el } = A.resolve(f.root, note.a), r = el?.getBoundingClientRect();
      void editNote(note, el, r ? r.left + (note.ex ?? 1) * r.width : fr.left + note.fx * fr.width, r ? r.top + (note.ey ?? 0) * r.height : fr.top + note.fy * fr.height);
    });
    if (v === "比") { if (S.cmp !== n) setView(n); return then(); }
    if (!note.rt) return then();
    const i = S.scens.findIndex((x) => x.from === note.场景);
    if (i >= 0) S.scen = i;
    setData(note.rt.data); S.route = clone(note.rt.route); Object.keys(ui).forEach(resetUi);
    S.cmp = null;
    void Promise.all([...S.route.stack, ...S.route.layers].map((r) => ensureFile(r.n, pickOf(r.n)))).then(() => { buildLive(); then(); });
  },
});

addEventListener("keydown", (e) => {
  if ((e.target as Element).closest?.("input, textarea, select, [contenteditable]") || (e.composedPath()[0] as Element).closest?.("input, textarea, [contenteditable]")) return;
  if ((e.metaKey || e.ctrlKey) && (e.key === "z" || e.key === "Z" || e.key === "y")) { e.preventDefault(); return void undo(e.key === "y" || e.shiftKey); }
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return void send(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  flushMorph();
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === "f") setNoting(!S.noting);
  else if (k === "ArrowLeft" || k === "ArrowRight") step(k === "ArrowLeft" ? -1 : 1);
  else if (k === "ArrowUp" || k === "ArrowDown") { e.preventDefault(); stepNode(k === "ArrowUp" ? -1 : 1); }
  else if (k === "s") { const s = sitOf(); if (s && s.specs.length > 1) setSit((s.i + (e.shiftKey ? s.specs.length - 1 : 1)) % s.specs.length); }
  else if (k === "e") setRound(S.sel, cyc(roundsOf(S.sel), roundOf(S.sel), e.shiftKey ? -1 : 1));
  else if (k === "r") redrawView();   // 刷新：整屏重建，路线和数据不动，入场动画重播
  else if (k === "i") act.knobs();
  else if (k === "c") setView(S.cmp ? null : S.sel);
  else if (k === "t") nextTheme();
  else if (k === "?") S.help = !S.help;
  else if (k === "Escape") { if (S.help || S.menu) { S.help = S.menu = false; } else if (S.noting) setNoting(false); else nav.back(); }
  else if (k === "b" && !e.repeat) void holdBefore(true);
  else if (/^\d$/.test(k)) { const f = roundFiles(S.sel, roundOf(S.sel)).find((x) => vinfo(x).i === +k); if (f) void pick(S.sel, f); }
});
addEventListener("keyup", (e) => { if (e.key === "b" || e.key === "B") void holdBefore(false); });

/* ---------- 起 ---------- */
const tok = Object.assign(document.createElement("link"), { rel: "stylesheet", id: "dc-tokens", href: S.B.tokens });
document.head.append(tok, ...(S.B.app.fonts ?? []).map((href) => Object.assign(document.createElement("link"), { rel: "stylesheet", href })));
await new Promise((ok, no) => { tok.onload = ok; tok.onerror = () => no(new Error("token 文件载不进来：" + S.B.tokens)); });
document.documentElement.dataset.theme = S.theme;
document.body.classList.toggle("shot", SHOT);
watch(() => S.cmp, (c) => document.body.classList.toggle("cmp", !!c), { immediate: true });
await preload(S.B);
await Promise.all(S.route.stack.concat(S.route.layers as never).map((r) => ensureFile(r.n, pickOf(r.n))));
await (S.cmp ? drawCmp() : buildLive());
S.sel = S.cmp ?? topNode();
if (!SHOT) { mountChrome(); document.body.append(pinLayer, ringEl); fit(); }
if (!SHOT) newRounds();
if (landAt) select(landAt.n);
if (!SHOT) {
  addEventListener("resize", () => { fit(); pinsSoon(); });
  watch(() => [S.notes, S.pv, S.before, S.B, S.route.layers.length], pinsSoon, { deep: true });
  watch(insets, () => { fit(); pinsSoon(); }, { deep: true });
  const es = new EventSource(`/__dc/events?app=${enc(APP)}`);
  es.addEventListener("hot", (e) => void hot(JSON.parse(e.data).f));
  es.addEventListener("reload", () => location.reload());   // 台子自己（web/）改了
  es.addEventListener("pick", (e) => { const { node, v } = JSON.parse(e.data); if (S.B.nodes[node]?.pick !== v) void ensureFile(node, v).then(() => { S.B.nodes[node].pick = v; resetUi(node); }); });
  es.addEventListener("claims", (e) => { S.B.claims = JSON.parse(e.data); });
  es.addEventListener("queue", (e) => { S.B.queue = JSON.parse(e.data); settleNotes(); });   // 答过的标注消失：不回话
}
await document.fonts.ready;
await nextTick();
if (!SHOT) void Promise.all(Object.keys(S.B.nodes).flatMap((n) => roundFiles(n, roundOf(n)).map((f) => ensureFile(n, f))));   // 这一轮的档先载好：数字键换档是瞬时的
/* 给 dc shot / replica 用：画好了、此刻有哪几格、量毛病、此刻的路线 */
Object.assign(window, { __dcReady: true, __dc: { faces: () => faces().map((f) => [f.root.label, f.root]), lint: () => dcLint(faces().map((f) => [f.root.label, f.root])), route: () => clone({ data, route: S.route }), pick, nav, S } });
