// 干什么：完整稿引擎（ADR 0001 P3）——一个地址一个 app：从起点一路用下去（推屏、抽屉、弹出、对话框、toast，有来有回）；任一节点切档就地换，路线和 app 数据不动；
//        「比」平铺一个节点的档 × 样本；标注用 anchor.js 记在节点边界里，发出去按认领分给各会话；改一个文件只热换那一个；按住 B 看改前。
// 怎么跑：服务把 /docs/lab/<app>/ 发成 index.html，它载入本文件。地址参数：?shot（截图：不画台子、不读写本机存储）· cmp=<节点>[&r=<轮>]（比）· at=<节点>（从它起步）·
//        st=<快照号>（走回标注那一步）· t=<主题> · sc=<场景序号> · pk=<节点>:<档文件>,…（临时换档）。
// 需要什么：同一服务的 /__dc/*、/__lab/anchor.js、/__lab/snap。档的长相全读项目 token；台子自己的版面只用 --lab-*。
import * as A from "/__lab/anchor.js";
import { evalSrc, scopeCss, nodeSel, nodeStop, vinfo } from "/__dc/core.js";
import "/__dc/lint.js";

const TOAST_MS = 1800;   // toast 停多久（台子的行为，不是长相）
const PUSH_SHIFT = "-28%";   // 推屏时底下那屏让开多少
const APP = decodeURIComponent(location.pathname.split("/").filter(Boolean).at(-1));
const Q = new URLSearchParams(location.search), SHOT = Q.has("shot");
const KEY = `dc:${location.pathname}:`;
const store = { get: (k, d) => (SHOT ? d : JSON.parse(localStorage.getItem(KEY + k) ?? "null") ?? d), set: (k, v) => SHOT || localStorage.setItem(KEY + k, JSON.stringify(v)) };
const session = { get: (k) => (SHOT ? null : JSON.parse(sessionStorage.getItem(KEY + k) ?? "null")), set: (k, v) => SHOT || sessionStorage.setItem(KEY + k, JSON.stringify(v)) };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const KIND = { sheet: "抽屉", pop: "弹出", dialog: "对话框" };

const getB = async () => { const r = await fetch(`/__dc/bundle?app=${encodeURIComponent(APP)}`); const b = await r.json(); if (!r.ok) throw new Error(b.error); return b; };
let B = await getB();
const snap = Q.get("st") ? await (await fetch("/__lab/snap?id=" + Q.get("st"))).json() : null;
if (snap?.error) throw new Error(snap.error);

/* ---------- 源码 → 对象（按文件缓存，热换时只丢改到的那个） ---------- */
const mods = new Map();
function modOf(n, f) {
  const k = `n/${n}/${f}`;
  if (!mods.has(k)) { try { mods.set(k, evalSrc(B.nodes[n].files[f], k)); } catch (e) { mods.set(k, e); } }
  return mods.get(k);
}
let kitMods = {}, scens = [];
const loadShared = () => { kitMods = Object.fromEntries(Object.entries(B.kit).map(([k, s]) => [k, evalSrc(s, `kit/${k}.js`)])); scens = evalSrc(B.scen, "scenarios.js"); };
loadShared();

/* ---------- 会话状态：选档（服务存）· 场景 · 主题 · 路线 + app 数据 · 节点界面状态（换档就丢） ---------- */
const pinned = Object.fromEntries((Q.get("pk") ?? "").split(",").filter(Boolean).map((x) => x.split(":")));
const pickOf = (n) => pinned[n] ?? B.nodes[n].pick;
const sysDark = matchMedia("(prefers-color-scheme: dark)");
let themePref = Q.get("t") ?? store.get("tp", "auto");   // 系统 / light / dark：明暗永远能切，默认跟系统
const themeOf = () => (themePref === "auto" ? (sysDark.matches ? "dark" : "light") : themePref);
let theme = themeOf();
let scen = Q.has("sc") ? (/^\d+$/.test(Q.get("sc")) ? +Q.get("sc") : scens.findIndex((s) => s.from === Q.get("sc"))) : store.get("sc", 0);
if (!scens[scen]) throw new Error(`没有场景 ${Q.get("sc")}（有：${scens.map((s) => s.from).join("、")}）`);
let data, route, ui = {};
const p0 = (n) => structuredClone(B.nodes[n]?.json.specs?.[0] ?? {});   // 没传参数 = 这个节点的第一个情况
const fresh = () => ({ data: structuredClone(scens[scen].data), route: { stack: [{ n: Q.get("at") ?? B.app.start, p: p0(Q.get("at") ?? B.app.start) }], layers: [] } });   // at=<节点>：从这个节点起步（replica 量一个节点）
({ data, route } = snap ?? session.get("live") ?? fresh());
if (!route.stack.every((r) => B.nodes[r.n])) ({ data, route } = fresh());
let cmp = SHOT ? Q.get("cmp") : Q.get("cmp") ?? store.get("cmp", null);
let noting = false, lastHot = null, before = null;
let sel = null, selTop = null;   // 台子上「换的是哪个节点」：路线换了就跟到最上面那一层
let notes = store.get("notes", []);

/* ---------- 台子给样本的底：只管行为和摆放，长相全读 token（ADR 0001 第 12 条） ---------- */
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
  :is([data-go], [data-back], [data-tab], [data-sheet], [data-pop], [data-dialog], [data-act]) { cursor: pointer; transition: scale var(--t-press) var(--ease-out); }
  :is([data-go], [data-back], [data-tab], [data-sheet], [data-pop], [data-dialog], [data-act]):active { scale: .97; }
  .dc-err { margin: 8px; padding: 10px; border-radius: 8px; background: #3a1418; color: #ffb4bd; font: 12px/1.5 ui-monospace, Menlo, monospace; white-space: pre-wrap; }
  :host([data-note]) .root, :host([data-note]) .root * { cursor: crosshair !important; }
`;
const nodeCss = (n, f = pickOf(n)) => { const m = modOf(n, f); return scopeCss(B.nodes[n].css + "\n" + (m instanceof Error ? "" : m.css ?? ""), nodeSel(n), nodeStop(n)); };
const kitCss = () => Object.entries(kitMods).map(([k, m]) => (m.css ? scopeCss(m.css, `[data-kit="${k}"]`, `[data-kit]:not([data-kit="${k}"])`) : "")).join("\n");

/* 一个画面：.host 的影子里一个 .root（replica 的 spec-rt 认这个形状） */
function makeFace(w, h, label) {
  const host = document.createElement("div");
  host.className = "host";
  const sr = host.attachShadow({ mode: "open" });
  sr.innerHTML = `<style data-k="base">${BASE}</style><style data-k="kit">${kitCss()}</style><div class="root" style="--dc-w:${w}px;--dc-h:${h}px"></div>`;
  const root = sr.lastChild;
  root.label = label;
  return { host, sr, root };
}
/* 这个画面里用到的节点各一份样式（按需补，换档 / 热换时换那一份） */
function styleNodes(face, over = {}) {
  const want = new Set([face.root, ...face.root.querySelectorAll("[data-dc-n]")].filter((e) => e.dataset.dcN).map((e) => e.dataset.dcN));
  for (const n of want) {
    let st = face.sr.querySelector(`style[data-k="n:${CSS.escape(n)}"]`);
    if (!st) { st = document.createElement("style"); st.dataset.k = "n:" + n; face.sr.insertBefore(st, face.root); }
    const css = B.nodes[n] ? nodeCss(n, over[n]) : "";
    if (st.textContent !== css) st.textContent = css;
  }
}

/* ---------- 画节点 ---------- */
let inst = [];   // 这一趟画出来的节点实例的参数：data-dc-i → p
const errBox = (msg) => `<div class="dc-err">${esc(msg)}</div>`;
function nodeHtml(n, p, trail, over = {}) {
  if (!B.nodes[n]) return errBox(`没有节点「${n}」`);
  if (trail.includes(n)) return errBox(`「${n}」嵌回了自己`);
  const f = over[n] ?? pickOf(n), m = modOf(n, f);
  if (m instanceof Error) return errBox(`${n} · ${f}：${m.message}`);
  try { return m.render(p ?? {}, ctxOf(n, trail, over)); }
  catch (e) { console.error(e); return errBox(`${n} · ${f} 渲染抛了：${e.message}`); }
}
const kit = new Proxy({}, { get: (_, k) => { if (!kitMods[k]) throw new Error(`没有项目组件 kit.${String(k)}`); return (p = {}) => `<span class="dc-kit" data-kit="${k}">${kitMods[k].render(p, kit)}</span>`; } });
function ctxOf(n, trail, over) {
  return { data, ui: (ui[n] ??= {}), nav, kit,
    use: (m, p = {}) => { inst.push(p); return `<div class="dc-use" data-lab-use="${esc(m)}" data-dc-n="${esc(m)}" data-dc-i="${inst.length - 1}">${nodeHtml(m, p, [...trail, n], over)}</div>`; } };
}

/* ---------- 重画：新旧两棵按位置比对，只改变了的（输入框里正在打的字、跑着的动画都留着） ---------- */
function morph(live, html) { const t = document.createElement("template"); t.innerHTML = html; kids(live, t.content); }
function kids(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((y, i) => {
    const x = an[i];
    if (!x) return a.append(y);
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && x.dataset.key !== y.dataset.key)) return x.replaceWith(y);
    if (x.nodeType !== 1) { if (x.data !== y.data) x.data = y.data; return; }
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    kids(x, y);
    if ("value" in x && x.getRootNode().activeElement !== x && x.value !== y.value) x.value = y.value;
  });
  for (let i = an.length - 1; i >= bn.length; i--) an[i].remove();
}

/* ---------- 「用」：一台设备，栈里的画面 + 浮层 ---------- */
const stage = document.getElementById("dc-stage");
const D = B.app.device;
let live = null, scrEls = [], layEls = [];
const ms = (name) => { const t = document.createElement("i"); t.style.transitionDuration = `var(${name})`; live.root.append(t); const v = parseFloat(getComputedStyle(t).transitionDuration) * 1000; t.remove(); return v; };
const ease = (name) => getComputedStyle(live.root).getPropertyValue(name).trim();
const play = (el, kf, t, e) => el.animate(kf, { duration: ms(t), easing: ease(e), fill: "both" }).finished;
const settle = (an) => an.then((a) => a.cancel?.());
function mkScr(r) { const el = document.createElement("div"); el.className = "dc-scr"; el.dataset.labB = "画面:" + r.n; el.dataset.dcN = r.n; live.root.append(el); return el; }
function mkLayer(L) {
  const el = document.createElement("div");
  el.className = `dc-layer dc-${L.kind}`;
  el.innerHTML = `<div class="dc-scrim" data-close></div><div class="dc-panel" data-lab-b="${KIND[L.kind]}:${esc(L.n)}" data-dc-n="${esc(L.n)}"></div>`;
  live.root.append(el);
  return el;
}
function buildLive() {
  live = makeFace(D.w, D.h, "用");
  stage.replaceChildren(fitBox(live));
  live.box.classList.add("dc-dev");
  scrEls = route.stack.map(mkScr); layEls = route.layers.map(mkLayer);
  wire(live);
  redraw();
  scrEls.slice(0, -1).forEach(hide);
}
const hide = (el) => { el.inert = true; el.style.visibility = "hidden"; };
const show = (el) => { el.inert = false; el.style.visibility = ""; };
function redraw() {
  if (!live) return drawCmp();
  inst = [];
  const over = before?.over ?? {};
  route.stack.forEach((r, i) => { inst.push(r.p); scrEls[i].dataset.dcI = inst.length - 1; morph(scrEls[i], nodeHtml(r.n, r.p, [], over)); });
  route.layers.forEach((L, i) => {
    const pn = layEls[i].lastChild;
    inst.push(L.p); pn.dataset.dcI = inst.length - 1; morph(pn, nodeHtml(L.n, L.p, [], over));
    layEls[i].inert = i < route.layers.length - 1;
  });
  scrEls.at(-1).inert = route.layers.length > 0;
  styleNodes(live, over);
  route.layers.forEach((L, i) => L.kind === "pop" && placePop(layEls[i].lastChild, L.at));
  session.set("live", { data, route });
  after();
}
function placePop(pn, at, k = live.s ?? 1) {   // k：台子把画面缩放了多少（量出来的是屏幕像素）
  const W = D.w, H = D.h, r = pn.getBoundingClientRect(), w = r.width / k, h = r.height / k;
  pn.style.left = Math.min(Math.max(8, at.x), W - w - 8) + "px";
  pn.style.top = (at.y + at.h + 6 + h > H - 8 ? Math.max(8, at.y - h - 6) : at.y + at.h + 6) + "px";
  pn.style.transformOrigin = `${at.x + at.w / 2 - parseFloat(pn.style.left)}px ${at.y > parseFloat(pn.style.top) ? "100%" : "0"}`;
}
const need = (n, how) => { if (!B.nodes[n]) throw new Error(`nav.${how}("${n}")：没有这个节点`); };
function enterLayer(el, kind) {
  const [s, p] = el.children;
  if (kind === "sheet") return Promise.all([play(s, [{ opacity: 0 }, { opacity: 1 }], "--t-sheet", "--ease-out"), play(p, [{ translate: "0 100%" }, { translate: "0 0" }], "--t-sheet", "--ease-drawer")]);
  if (kind === "dialog") return Promise.all([play(s, [{ opacity: 0 }, { opacity: 1 }], "--t-med", "--ease-out"), play(p, [{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], "--t-med", "--ease-out")]);
  return play(p, [{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }], "--t-fast", "--ease-out");
}
const leaveLayer = (el, kind) => {   // 原路回去：同样的帧倒着放
  const [s, p] = el.children;
  if (kind === "sheet") return Promise.all([play(s, [{ opacity: 1 }, { opacity: 0 }], "--t-sheet", "--ease-out"), play(p, [{ translate: "0 0" }, { translate: "0 100%" }], "--t-sheet", "--ease-drawer")]);
  if (kind === "dialog") return Promise.all([play(s, [{ opacity: 1 }, { opacity: 0 }], "--t-med", "--ease-out"), play(p, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.96 }], "--t-med", "--ease-out")]);
  return play(p, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.92 }], "--t-fast", "--ease-out");
};
function open(kind, n, p = p0(n), from) {
  need(n, kind);
  const r = from && live.root.getBoundingClientRect(), a = from?.getBoundingClientRect(), k = live.s ?? 1;
  const L = { kind, n, p, ...(a && { at: { x: (a.left - r.left) / k, y: (a.top - r.top) / k, w: a.width / k, h: a.height / k } }) };
  route.layers.push(L);
  const el = mkLayer(L);
  layEls.push(el);
  redraw();
  enterLayer(el, kind).then((as) => [as].flat().forEach((x) => x?.cancel?.()));
}
function closeTop() {
  const L = route.layers.pop(), el = layEls.pop();
  if (!L) return;
  el.inert = true;
  redraw();
  leaveLayer(el, L.kind).then(() => el.remove());
}
const nav = {
  go(n, p = p0(n)) {
    need(n, "go");
    while (route.layers.length) closeTop();
    route.stack.push({ n, p });
    const el = mkScr(route.stack.at(-1)), prev = scrEls.at(-1);
    scrEls.push(el); prev.inert = true;
    redraw();
    play(prev, [{ translate: "0 0" }, { translate: `${PUSH_SHIFT} 0` }], "--t-slow", "--ease-out").then(() => scrEls.at(-1) !== prev && hide(prev));   // 推到一半就返回了：它已经回到最上面，别再藏
    settle(play(el, [{ translate: "100% 0" }, { translate: "0 0" }], "--t-slow", "--ease-out"));
  },
  back() {
    if (route.layers.length) return closeTop();
    if (route.stack.length < 2) return;
    route.stack.pop();
    const el = scrEls.pop(), prev = scrEls.at(-1);
    show(prev); el.inert = true;
    redraw();
    play(el, [{ translate: "0 0" }, { translate: "100% 0" }], "--t-slow", "--ease-out").then(() => el.remove());
    settle(play(prev, [{ translate: `${PUSH_SHIFT} 0` }, { translate: "0 0" }], "--t-slow", "--ease-out"));
  },
  tab(n, p = p0(n)) {
    need(n, "tab");
    while (route.layers.length) closeTop();
    scrEls.forEach((e) => e.remove());
    route.stack = [{ n, p }]; scrEls = [mkScr(route.stack[0])];
    redraw();
    settle(play(scrEls[0], [{ opacity: 0 }, { opacity: 1 }], "--t-fast", "--ease-out"));
  },
  sheet: (n, p) => open("sheet", n, p),
  pop: (n, p, el) => open("pop", n, p, el),
  dialog: (n, p) => open("dialog", n, p),
  close: closeTop,
  toast(text) {
    const t = document.createElement("div");
    t.className = "dc-toast"; t.textContent = text;
    live.root.append(t);
    const kf = [{ opacity: 0, translate: "-50% -8px" }, { opacity: 1, translate: "-50% 0" }];
    play(t, kf, "--t-med", "--ease-out");
    setTimeout(() => play(t, kf.toReversed(), "--t-med", "--ease-out").then(() => t.remove()), TOAST_MS);
  },
  after(t, fn) { setTimeout(() => { fn?.(); redraw(); }, t); },
};

/* ---------- 接线：data-go / back / tab / sheet / pop / dialog / close / act / toggle / bind ---------- */
const ownerOf = (el) => el.closest("[data-dc-n]");
const pOf = (b) => inst[+b.dataset.dcI] ?? {};
function setKey(el, key, fn) {
  const b = ownerOf(el), [obj, k] = key.startsWith("data.") ? [key.slice(5).split(".").slice(0, -1).reduce((o, x) => (o[x] ??= {}), data), key.split(".").at(-1)] : [(ui[b.dataset.dcN] ??= {}), key];
  obj[k] = fn(obj[k]);
}
function act(el, name) {
  for (let b = ownerOf(el); b; b = b.parentElement && ownerOf(b.parentElement)) {
    const n = b.dataset.dcN, m = modOf(n, pickOf(n));
    if (m.on?.[name]) return m.on[name](pOf(b), { data, ui: (ui[n] ??= {}), nav, el });
  }
  const n = ownerOf(el)?.dataset.dcN;
  if (modOf(n, pickOf(n)).legacy) return chrome.flash(`「${n}」是旧页快照，data-act="${name}" 还没接（要用就在这档的 on 里接上）`);
  throw new Error(`data-act="${name}"：「${n}」和它外层节点的 on 里都没有`);
}
function wire(face) {
  face.root.addEventListener("click", (e) => {
    if (noting) return;
    const t = e.target.closest("[data-go],[data-back],[data-tab],[data-sheet],[data-pop],[data-dialog],[data-close],[data-act],[data-toggle]");
    if (!t || !face.root.contains(t) || face !== live) return;
    e.preventDefault();
    const d = t.dataset, p = d.arg ? JSON.parse(d.arg) : {};
    if ("toggle" in d) setKey(t, d.toggle, (v) => !v);
    if ("act" in d) act(t, d.act);
    if ("go" in d) nav.go(d.go, p);
    else if ("tab" in d) nav.tab(d.tab, p);
    else if ("sheet" in d) nav.sheet(d.sheet, p);
    else if ("pop" in d) nav.pop(d.pop, p, t);
    else if ("dialog" in d) nav.dialog(d.dialog, p);
    else if ("close" in d) nav.close();
    else if ("back" in d) nav.back();
    else redraw();
  });
  face.root.addEventListener("input", (e) => {
    const b = e.target.closest("[data-bind]");
    if (!b || face !== live) return;
    setKey(b, b.dataset.bind, () => (b.type === "checkbox" ? b.checked : b.value));
    redraw();
  });
  noteWire(face);
}

/* ---------- 「比」：一个节点的档 × 样本平铺，一格一个画面 ---------- */
let tiles = [];
function drawCmp() {
  const x = B.nodes[cmp], tile = x.json.tile ?? D;
  const files = roundFiles(cmp, Q.get("r") ? +Q.get("r") : roundOf(cmp));
  const specs = x.json.specs?.length ? x.json.specs : [{ from: "默认" }];
  stage.replaceChildren(); tiles = []; live = null;
  for (const f of files) for (const sp of specs) {
    const face = makeFace(tile.w, tile.h, `${vinfo(f).label} · ${sp.from}`);
    face.root.dataset.labB = "画面:" + cmp;
    face.root.dataset.dcN = cmp;
    face.f = f; face.s = sp.from;
    inst = [sp];
    face.root.dataset.dcI = 0;
    const bf = before?.over?.[cmp], over = { ...(before?.over ?? {}), [cmp]: bf === "__before__/" + f ? bf : f };
    face.root.innerHTML = nodeHtml(cmp, sp, [], over);
    styleNodes(face, over);
    const box = document.createElement("div");
    box.className = "dc-tile";
    box.innerHTML = `<b title="${esc(face.root.label)}">${esc(face.root.label)}</b>`;
    box.append(fitBox(face, tile.w, tile.h));
    stage.append(box);
    wire(face);
    tiles.push(face);
  }
  after();
}
const faces = () => (cmp ? tiles : [live]);

/* ---------- 标注（anchor.js）：记在节点边界里，发出去带路线、数据、快照 ---------- */
const hashS = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const faceKey = (face) => (face === live ? "用" : `比:${cmp}:${face.f}:${face.s}`);
function noteWire(face) {
  face.root.addEventListener("pointermove", (e) => { if (noting) ring(A.pick(e.composedPath()[0], face.root, e.altKey)); });
  face.root.addEventListener("click", async (e) => {
    if (!noting) return;
    e.preventDefault(); e.stopPropagation();
    const el = A.pick(e.composedPath()[0], face.root, e.altKey);
    if (!el) return;
    ring(el);
    const no = Math.max(0, ...notes.map((x) => x.no)) + 1, name = el.dataset.name || el.getAttribute("aria-label") || (el.textContent ?? "").trim().slice(0, 24), r = el.getBoundingClientRect();
    const text = await chrome.compose({ x: e.clientX, y: e.clientY, no, name });   // 钉子落在点的地方，跟存下以后一样
    ring(null);
    if (!text) return;
    const n = ownerOf(el)?.dataset.dcN ?? cmp, a = A.describe(el, face.root), fr = face.root.getBoundingClientRect();
    notes.push({ no, face: faceKey(face), 节点: n, 档: face.f ?? pickOf(n), 话: text, a, state: "open", name, ex: (e.clientX - r.left) / r.width, ey: (e.clientY - r.top) / r.height, fx: (e.clientX - fr.left) / fr.width, fy: (e.clientY - fr.top) / fr.height,
      ...(face === live && { rt: structuredClone({ data, route }) }), 场景: scens[scen].from, 主题: theme });
    store.set("notes", notes);
    after();
  }, true);
}
const DEL = Symbol("删");
const pinLayer = document.createElement("div");
pinLayer.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;z-index:39";   // 钉子、描边都压在台子外壳（z 40）底下，不然会画到写标注的框上
/* 钉子照旧台子的样子：小水滴尖朝点过的地方，发过的灰、淡；元素此刻看不见（收起、切走、滚出去）就藏 */
const scrolledOut = (el, root, r) => { for (let x = el.parentElement; x && x !== root; x = x.parentElement) { if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(x).overflow)) continue; const s = x.getBoundingClientRect(); if (r.bottom < s.top || r.top > s.bottom || r.right < s.left || r.left > s.right) return true; } return false; };
function placePins() {
  pinLayer.replaceChildren();
  if (SHOT) return;
  for (const face of faces()) {
    if (face.host.inert) continue;
    const fr = face.root.getBoundingClientRect();
    for (const n of notes.filter((x) => x.face === faceKey(face))) {
      const { at, el } = A.resolve(face.root, n.a), r = el?.getBoundingClientRect();
      if (at === "away" || (el && (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || scrolledOut(el, face.root, r)))) continue;
      const b = document.createElement("button"), lost = at === "lost", sent = n.state === "sent";
      b.textContent = n.no; b.title = (lost ? "失位：认不出原来那个元素了（被删或改得认不出）· " : "") + n.话;
      b.className = "lab-pin" + (lost ? " lost" : "");
      const x = r ? r.left + (n.ex ?? 1) * r.width : fr.left + n.fx * fr.width, y = r ? r.top + (n.ey ?? 0) * r.height : fr.top + n.fy * fr.height;   // ex 没有 = 早先存的标注，落在元素右上角
      b.style.cssText = `position:absolute;left:${x + scrollX}px;top:${y + scrollY}px;min-width:20px;height:20px;padding:0 6px;box-sizing:border-box;border:0;border-radius:10px 10px 10px 2px;translate:0 -100%;transform-origin:0 100%;
        display:grid;place-items:center;pointer-events:auto;cursor:pointer;font:650 10.5px/1 ui-monospace,Menlo,monospace;transition:scale 120ms ease-out;
        ${lost ? "background:rgb(0 0 0 / .45);color:#c8ccd2;box-shadow:inset 0 0 0 1.5px #8e949e" : `color:#fff;background:${sent ? "#8e949e" : "#5a6cff"};opacity:${sent ? 0.6 : 1};box-shadow:0 1px 4px rgb(0 0 0 / .3)`}`;
      b.onclick = async () => {   // 点开接着改、✕ 删；发过的改了话就退回没发，下次发送重发
        ring(el);
        const text = await chrome.compose({ x, y, no: n.no, name: n.name, text: n.话 });
        ring(null);
        if (text === DEL) notes = notes.filter((x) => x !== n);
        else if (text && text !== n.话) { n.话 = text; n.state = "open"; delete n.batch; }
        else return;
        store.set("notes", notes); after();
      };
      b.onpointerenter = () => { b.style.scale = 1.15; ring(el); };
      b.onpointerleave = () => { b.style.scale = 1; ring(null); };
      pinLayer.append(b);
    }
  }
}
const ringEl = document.createElement("div");
ringEl.style.cssText = "position:absolute;pointer-events:none;z-index:38;border-radius:4px;box-shadow:0 0 0 1.5px #5a6cff, 0 0 0 4px rgb(90 108 255 / .25);display:none";
function ring(el) {
  if (!el) return void (ringEl.style.display = "none");
  const r = el.getBoundingClientRect();
  Object.assign(ringEl.style, { display: "block", left: r.left + scrollX + "px", top: r.top + scrollY + "px", width: r.width + "px", height: r.height + "px" });
}
const where = (n) => {
  const a = n.a, rt = n.rt;
  const d = rt && Object.keys(rt.data).filter((k) => JSON.stringify(rt.data[k]) !== JSON.stringify(scens.find((s) => s.from === n.场景)?.data[k]));
  return { 序: n.no, 节点: n.节点, 档: n.档, 话: n.话, 在: a.b.map((x) => x.id).join(" › ") || undefined, 组件: n.name + (a.in ? `（在 ${a.in}里）` : ""),
    路径: [a.anc, a.tag && a.tag.toLowerCase() + (a.cls ? "." + a.cls.split(" ")[0] : "")].filter(Boolean).join(" > ") || "（整块）",
    路线: rt ? [...rt.route.stack.map((r) => r.n), ...rt.route.layers.map((L) => KIND[L.kind] + " " + L.n)].join(" → ") : undefined,
    数据: d?.length ? d : undefined, 快照: rt ? hashS(JSON.stringify(rt)) : undefined, 视图: n.face === "用" ? undefined : n.face };
};
async function send() {
  const open_ = notes.filter((n) => n.state === "open"), params = paramChanges();
  const ship = !open_.length && !Object.keys(params).length;   // 没标注也没拉滑块 = 定了，叫 agent 照选档实装
  const snaps = Object.fromEntries(open_.filter((n) => n.rt).map((n) => [hashS(JSON.stringify(n.rt)), n.rt]));
  if (Object.keys(snaps).length) await fetch("/__lab/snap", { method: "POST", body: JSON.stringify(snaps) });
  const nonDefault = Object.fromEntries(Object.entries(B.nodes).map(([n, x]) => [n, pickOf(n)]));
  const r = await fetch(`/__dc/send?app=${encodeURIComponent(APP)}`, { method: "POST", body: JSON.stringify({ 标注: open_.map(where), ...(Object.keys(params).length && { 参数: params }), ...(ship && { 实装: true }), 选档: nonDefault, 在看: { 场景: scens[scen].from, 主题: theme, 视图: cmp ? "比 " + cmp : "用" } }) });
  const got = await r.json();
  if (!r.ok) throw new Error(got.error);
  for (const n of open_) Object.assign(n, { state: "sent", batch: got.find((g) => g.序.includes(n.no))?.batch });
  store.set("notes", notes);
  pvSent = structuredClone(pv); store.set("pvSent", pvSent);
  chrome.flash(`${ship ? "叫实装了" : `发了 ${open_.length} 条`}${Object.keys(params).length ? " + 滑块" : ""} · 第 ${got.map((g) => g.batch).join("、")} 批${got.some((g) => !g.session) ? "" : "（按认领分给 " + got.map((g) => g.session).join("、") + "）"}`);
  after();
}

/* ---------- 热换：改了哪个文件只换哪个；app.json / 场景改了整页重来 ---------- */
async function hot(f) {
  lastHot = f;
  if (f === "app.json" || f === "scenarios.js") return location.reload();
  B = await getB();
  if (f.startsWith("kit/")) loadShared();
  for (const k of [...mods.keys()]) if (k === f || !B.nodes[k.split("/")[1]]?.files[k.split("/").slice(2).join("/")]) mods.delete(k);
  if (f.endsWith(".css") && !f.startsWith("n/")) document.getElementById("dc-tokens").href = B.tokens + "?v=" + Date.now();
  for (const face of faces()) face.sr.querySelector('style[data-k="kit"]').textContent = kitCss();
  if (cmp && !B.nodes[cmp]) cmp = null;
  cmp ? drawCmp() : redraw();
}
/* 按住 B：改前（最后一个热换的文件的上一版）；松开回来 */
async function holdBefore(on) {
  if (!on) { if (before) { mods.delete(before.k); before = null; redraw(); chrome.update(); } return; }
  const f = lastHot, m = f?.match(/^n\/([^/]+)\/(r\d+\/.+\.js)$/);
  if (!m || before) return;
  const r = await fetch(`/__dc/prev?app=${encodeURIComponent(APP)}&f=${encodeURIComponent(f)}`);
  if (!r.ok) return chrome.flash("这个文件还没有上一版");
  const k = `n/${m[1]}/__before__/${m[2]}`;
  B.nodes[m[1]].files["__before__/" + m[2]] = await r.text();
  before = { k, over: { [m[1]]: "__before__/" + m[2] } };
  redraw(); chrome.update();
}

/* ---------- 缩放：画面按台子让出来的地方放到最大（截图模式不缩） ---------- */
const PAD = 16, GAP = 24, LAB = 24, ZMAX = 1.6, ZMIN = 0.45;
function fitBox(face, w = D.w, h = D.h) { const b = document.createElement("div"); b.className = "dc-fit"; face.host.style.transformOrigin = "0 0"; b.append(face.host); Object.assign(face, { box: b, w, h, s: 1 }); return b; }
function scaleTo(face, s) { face.s = s; face.host.style.transform = s === 1 ? "" : `scale(${s})`; face.box.style.width = face.w * s + "px"; face.box.style.height = face.h * s + "px"; }
function fit() {
  if (SHOT) return;
  const I = chrome.insets, W = innerWidth - I.left - I.right - 2 * PAD, H = innerHeight - I.top - I.bottom - 2 * PAD;
  Object.entries(I).forEach(([k, v]) => stage.style.setProperty("--in-" + k, v + "px"));
  if (live) return scaleTo(live, Math.min(ZMAX, W / D.w, H / D.h));
  if (!tiles.length) return;
  const { w, h } = tiles[0];
  let s = 0;
  for (let cols = 1; cols <= tiles.length; cols++) { const rows = Math.ceil(tiles.length / cols); s = Math.max(s, Math.min(ZMAX, (W - (cols - 1) * GAP) / (cols * w), (H - rows * LAB - (rows - 1) * GAP) / (rows * h))); }
  tiles.forEach((f) => scaleTo(f, Math.max(s, ZMIN)));   // 太多格放不下就不再缩，往下滚
}
/* ---------- 节点之间怎么连着（读现选那档的源码）：嵌、拉起浮层、跳过去 ---------- */
function refsOf(n) {   // 连同它用到的项目组件（kit.卡 里写着 data-sheet="卡详情"，也算这个节点拉起卡详情）
  const out = [], kits = new Set();
  const scan = (src) => {
    for (const m of src.matchAll(/\buse\(\s*["'`]([^"'`]+)["'`]|<!--use:([^>]+?)-->/g)) out.push([m[1] ?? m[2], "use"]);
    for (const m of src.matchAll(/data-(sheet|pop|dialog|go|tab)="([^"$]+)"|\bnav\.(sheet|pop|dialog|go|tab)\(\s*["'`]([^"'`]+)["'`]/g)) out.push([m[2] ?? m[4], m[1] ?? m[3]]);
    for (const m of src.matchAll(/\bkit(?:\.([\p{L}\p{N}_$]+)|\[\s*["'`]([^"'`]+)["'`]\s*\])/gu)) { const k = m[1] ?? m[2]; if (B.kit[k] != null && !kits.has(k)) { kits.add(k); scan(B.kit[k]); } }
  };
  scan(B.nodes[n]?.files[pickOf(n)] ?? "");
  return out.filter(([to]) => B.nodes[to] && to !== n);
}
function hostOf(n) {   // 谁嵌着它 / 谁拉起它：屏上就有的优先（就地拉起），否则按清单顺序第一个（跟清单挂在谁下面一致）
  const here = live ? shown() : [], hs = order().flatMap(([m]) => refsOf(m).filter(([to, k]) => to === n && k !== "go" && k !== "tab").map(([, k]) => [m, k]));
  return hs.find(([m]) => here.includes(m)) ?? hs[0] ?? null;
}
/* 清单的顺序：从起点顺着连线走，嵌着的、拉起的挂在它下面；没连上的排最后 */
function order() {
  const out = [], seen = new Set(), next = [B.app.start];
  const visit = (n, d) => {
    if (seen.has(n)) return;
    seen.add(n); out.push([n, d]);
    for (const [to, k] of refsOf(n)) (k === "go" || k === "tab" ? next.push(to) : visit(to, d + 1));
  };
  while (next.length) visit(next.shift(), 0);
  for (const n of Object.keys(B.nodes)) visit(n, 0);
  return out;
}
/* 选了不在屏上的节点：替你走过去——嵌在谁里就去谁那，是谁拉起的浮层就去谁那再拉起，都不是就把它当一屏换过去 */
function reveal(n) {
  if (cmp) return setView(n);
  if (shown().includes(n)) return;
  const chain = [], seen = new Set([n]);
  let x = n;
  for (let h; (h = hostOf(x)) && !seen.has(h[0]); x = h[0]) { seen.add(h[0]); chain.unshift([x, h[1]]); }
  if (route.stack.at(-1).n !== x || route.layers.length) nav.tab(x);
  for (const [m, how] of chain) if (how !== "use") how === "pop" ? nav.pop(m, undefined, live.root.querySelector(`[data-pop="${CSS.escape(m)}"]`) ?? live.root) : nav[how](m);
}

const filesOf = (n) => Object.keys(B.nodes[n].files).filter((f) => !f.startsWith("__before__/"));
/* 轮次：每个节点在看哪一轮，默认是现选那档所在的轮；比、数字键、← → 都只管这一轮 */
const rv = {};
const roundsOf = (n) => [...new Set(filesOf(n).map((f) => vinfo(f).r))].sort((a, b) => a - b);
const roundOf = (n) => rv[n] ?? Math.max(vinfo(pickOf(n)).r, ...unseen(n).map((f) => vinfo(f).r));   // 有没看过的新一轮就落到那轮
const roundFiles = (n, r) => filesOf(n).filter((f) => vinfo(f).r === r).sort((a, b) => vinfo(a).i - vinfo(b).i);
function setRound(n, r) { rv[n] = r; cmp ? drawCmp() : chrome.update(); }
/* 情况：最上面那屏（或浮层）用它哪一个样本当参数 */
const topEntry = () => route.layers.at(-1) ?? route.stack.at(-1);
function sitOf() { const e = topEntry(), specs = B.nodes[e.n].json.specs ?? []; return { n: e.n, specs, i: specs.findIndex((s) => s.from === e.p?.from) }; }
function setSit(i) { const e = topEntry(); e.p = structuredClone(B.nodes[e.n].json.specs[i]); delete ui[e.n]; redraw(); }
/* 这次：agent 改过、你还没看过的档（按内容比上回看过的）· 有人认领在改 · 你的标注发了还没回。离开一个节点（看过 1.5 秒以上）才算看过 */
const fkey = (n, f) => n + "/" + f, hc = new Map();
function hashOf(n, f) { const s = B.nodes[n].files[f], c = hc.get(fkey(n, f)); if (c?.[0] === s) return c[1]; const h = hashS(s); hc.set(fkey(n, f), [s, h]); return h; }
let seenMap = store.get("seen", null);
function markSeen(n) { if (!B.nodes[n]) return; for (const f of filesOf(n)) seenMap[fkey(n, f)] = hashOf(n, f); store.set("seen", seenMap); }
if (!seenMap) { seenMap = {}; Object.keys(B.nodes).forEach(markSeen); }   // 头一回开：都算看过
const unseen = (n) => filesOf(n).filter((f) => seenMap[fkey(n, f)] !== hashOf(n, f));
const thisSet = new Set(session.get("this") ?? []);   // 这一趟（这个标签页）里有过改动的节点：看过了也留在「这次」
function whyOf(n) {
  const u = unseen(n), mine = notes.filter((x) => x.节点 === n);
  return { 新: u.filter((f) => !(fkey(n, f) in seenMap)), 改: u.filter((f) => fkey(n, f) in seenMap), 在改: B.claims.find((c) => c.node === n)?.session, 等回: mine.filter((x) => x.state === "sent").length, 没发: mine.filter((x) => x.state === "open").length };
}
function isThis(n) { const w = whyOf(n); return !!(w.新.length || w.改.length || w.在改 || w.等回 || w.没发 || thisSet.has(n)); }
let selAt = { n: null, t: 0 };
function trackSeen() {   // 选中的节点换了：上一个看够了就记成看过；这次有改动的记进 thisSet
  for (const n of Object.keys(B.nodes)) if (unseen(n).length && !thisSet.has(n)) { thisSet.add(n); session.set("this", [...thisSet]); }
  if (selAt.n === sel) return;
  if (selAt.n && performance.now() - selAt.t > 1500) markSeen(selAt.n);
  selAt = { n: sel, t: performance.now() };
}
addEventListener("pagehide", () => { if (selAt.n && performance.now() - selAt.t > 1500) markSeen(selAt.n); });

/* 滑块：node.json 的 params（这个节点各档共用）+ 档自己的 params（只这一档有）；值存本机，拉的时候只改 CSS 变量 --p-<key>，不重画 */
let pv = store.get("pv", {}), pvSent = store.get("pvSent", {});
const pkey = (n, src, f) => (src === "s" ? n : n + "|" + f);
function paramsOf(n, f = pickOf(n)) {
  const m = modOf(n, f), own = m instanceof Error ? [] : m.params ?? [];
  return [...(B.nodes[n].json.params ?? []).map((p) => ({ src: "s", p })), ...own.map((p) => ({ src: "o", p }))].map((x) => ({ ...x, v: pv[pkey(n, x.src, f)]?.[x.p.key] ?? x.p.def }));
}
function setParam(n, src, key, v) {
  const k = pkey(n, src, pickOf(n)), o = (pv[k] ??= {}), { p } = paramsOf(n).find((x) => x.src === src && x.p.key === key);
  if (v === p.def) delete o[key]; else o[key] = v;
  if (!Object.keys(o).length) delete pv[k];
  store.set("pv", pv); applyParams();
}
function applyParams() {
  for (const face of faces()) for (const el of [face.root, ...face.root.querySelectorAll("[data-dc-n]")]) {
    const n = el.dataset.dcN;
    if (!n || !B.nodes[n]) continue;
    for (const { p, v } of paramsOf(n, n === cmp && face.f ? face.f : pickOf(n))) el.style.setProperty("--p-" + p.key, v + (p.unit ?? ""));
  }
}
function paramChanges() {   // 拉过、还没发出去的：{ "<节点>": {键: 值}, "<节点> · <档名>": {…} }
  const out = {};
  for (const [k, o] of Object.entries(pv)) for (const [key, v] of Object.entries(o)) if (pvSent[k]?.[key] !== v) {
    const [n, f] = k.split("|"), m = f && modOf(n, f);
    (out[f ? `${n} · ${m?.name ?? f}` : n] ??= {})[key] = v;
  }
  return out;
}

/* ---------- 台子版面要的：此刻屏上有谁、选中哪个 ---------- */
const topNode = () => (route.layers.at(-1) ?? route.stack.at(-1)).n;
function shown() {   // 此刻屏上的节点：最上面那层在前
  if (!live) return [cmp];
  const els = [scrEls.at(-1), ...layEls].flatMap((r) => [r, ...r.querySelectorAll("[data-dc-n]")]).filter((e) => e.dataset.dcN && e.checkVisibility());   // 最上面那屏 + 开着的浮层（压在浮层下面的也算）；推走的那屏不算，哪怕还在滑
  const top = topNode(), ns = [...new Set(els.map((e) => e.dataset.dcN))];
  return [top, ...ns.filter((n) => n !== top)];
}
function select(n) { reveal(n); sel = n; if (live) selTop = topNode(); trackSeen(); chrome.update(); }
const ctx = {
  APP, esc, vinfo,
  get B() { return B; }, get cmp() { return cmp; }, get theme() { return theme; }, get themePref() { return themePref; }, get scen() { return scen; }, get scens() { return scens; }, get noting() { return noting; },
  get before() { return before; }, get notes() { return notes; }, get sel() { return sel; },
  order, pickOf, mod: modOf, select, roundsOf, roundOf, roundFiles, setRound, sitOf: () => (live ? sitOf() : null), setSit, nextTheme: () => nextTheme(),
  files: filesOf, whyOf, isThis, paramsOf, setParam, paramChanges,
  claimOf: (n) => B.claims.find((c) => c.node === n)?.session,
  errsOf: (n) => Object.entries(B.errs).filter(([f]) => f.startsWith(`n/${n}/`)),
  pick, setView, setNoting, send, setScen,
  locate(note) { if (!note) return ring(null); const f = faces().find((x) => faceKey(x) === note.face); ring(f ? A.resolve(f.root, note.a).el : null); },
  drop(note) { notes = notes.filter((x) => x !== note); store.set("notes", notes); after(); },
};
/* ---------- 台子版面（台子稿 docs/lab/台子 R2 挑的「其余进顶条」）：顶条（全部界面钮 · 用 / 比 · 标注 · 情况 · 明暗）· 左栏（这次的界面 · 这个界面的轮次 · 档）· 右上滑块 · 右下（回话气泡 → 标注 → 发送）；
   自己一个影子，只用 --lab-*，不读项目 token（ADR 0001 第 15 条） ---------- */
function makeChrome(ctx) {
  const TOP = 52, GAP = 10, SIDE = 264, KNW = 260;   // 顶条高 · 岛离窗边 · 左栏宽· 右上滑块岛宽
  const IC = { pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', x: '<path d="M7 7l10 10M17 7L7 17"/>', down: '<path d="M6 9l6 6 6-6"/>',
    l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>',
    keys: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M8 14h8"/>', theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>' };
  const ic = (k, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
  const KEYS = [["换档", "0–9 · ← →"], ["换界面", "↑ ↓"], ["换轮次", "R"], ["换情况", "S"], ["标注", "F"], ["发送 / 实装", "⌘ ⏎"], ["用 / 比", "C"], ["明暗", "T"], ["按住看改前", "B"], ["收起 / 返回", "Esc"]];
  const TH = { auto: "系统", light: "亮", dark: "暗" };
  const host = document.createElement("div");
  document.body.append(host);
  const sr = host.attachShadow({ mode: "open" });
  sr.innerHTML = `<style>
    :host { all: initial; position: fixed; inset: 0; z-index: 40; pointer-events: none; font: 14px/1.45 -apple-system, BlinkMacSystemFont, "PingFang SC", system-ui, sans-serif; color: var(--lab-ink-2);
      --lab-glass: color-mix(in srgb, #202022 86%, transparent); --lab-edge: rgb(255 255 255 / .08); --lab-shadow: 0 1px 2px rgb(0 0 0 / .4), 0 12px 30px rgb(0 0 0 / .38);
      --lab-ink: #f3f4f6; --lab-ink-2: #c8ccd2; --lab-ink-3: #8e949e; --lab-ink-4: #5c626c; --lab-hover: rgb(255 255 255 / .055); --lab-hover-2: rgb(255 255 255 / .1);
      --lab-acc: #4c8dff; --lab-on-acc: #fff; --lab-warn: #d97706; --lab-bad: #ff6b7d; --lab-pin: #5a6cff; --lab-ground: #0d0d0f; }
    :host([data-t="light"]) { --lab-glass: color-mix(in srgb, #f5f5f7 86%, transparent); --lab-edge: rgb(0 0 0 / .08); --lab-shadow: 0 1px 2px rgb(0 0 0 / .05), 0 12px 30px rgb(0 0 0 / .1);
      --lab-ink: #1d1d1f; --lab-ink-2: #424245; --lab-ink-3: #6e6e73; --lab-ink-4: #aeaeb2; --lab-hover: rgb(0 0 0 / .035); --lab-hover-2: rgb(0 0 0 / .06); --lab-warn: #b45309; --lab-bad: #d8253f; --lab-ground: #fff; }
    * { box-sizing: border-box; } [hidden] { display: none !important; }
    button { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; transition: background-color 120ms, color 120ms; }
    button:active { scale: .97; }
    .isl { pointer-events: auto; border-radius: 14px; border: .5px solid var(--lab-edge); background: var(--lab-glass); box-shadow: var(--lab-shadow); backdrop-filter: blur(20px) saturate(1.4); -webkit-backdrop-filter: blur(20px) saturate(1.4); }
    .top { position: fixed; left: ${GAP}px; right: ${GAP}px; top: ${GAP}px; height: ${TOP}px; display: flex; align-items: center; gap: 6px; padding: 0 9px 0 18px; }
    .brand { margin-right: 4px; font-size: 15px; font-weight: 700; color: var(--lab-ink); white-space: nowrap; }
    .crumb { height: 36px; max-width: 320px; padding: 0 10px 0 12px; margin-right: 8px; border-radius: 10px; background: var(--lab-hover); color: var(--lab-ink); font-size: 15px; font-weight: 700; }
    .crumb:hover, .crumb.open { background: var(--lab-hover-2); } .crumb span { overflow: hidden; text-overflow: ellipsis; }
    .crumb small { font-size: 12.5px; font-weight: 500; color: var(--lab-ink-4); }
    .crumb svg { flex: none; transition: rotate 160ms ease-out; } .crumb.open svg { rotate: 180deg; }
    .sp { flex: 1; min-width: 0; display: flex; justify-content: center; }
    .bub { pointer-events: auto; align-self: flex-end; max-width: 100%; padding: 9px 13px; font-size: 13px; line-height: 1.5; color: var(--lab-ink-2); cursor: pointer; transform-origin: bottom right; }
    .tbtn { height: 34px; padding: 0 12px; border-radius: 9px; font-weight: 600; color: var(--lab-ink-2); }
    .tbtn:hover { background: var(--lab-hover-2); color: var(--lab-ink); } .tbtn.on { background: var(--lab-acc); color: var(--lab-on-acc); } .tbtn.ico { width: 34px; padding: 0; }
    .seg { display: flex; gap: 2px; padding: 2px; border-radius: 11px; background: var(--lab-hover); }
    .seg button { height: 32px; padding: 0 13px; border-radius: 9px; color: var(--lab-ink-3); }
    .seg button:hover { color: var(--lab-ink); } .seg button.on { background: var(--lab-acc); color: var(--lab-on-acc); font-weight: 650; }
    /* 界面清单：从界面钮长出来，原路收回 */
    .mn { position: fixed; z-index: 2; left: var(--x); top: ${TOP + GAP + 8}px; width: 340px; max-height: calc(100vh - ${TOP + GAP * 4}px); overflow-y: auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; transform-origin: 60px 0; }
    .lbl { padding: 8px 10px 3px; font-size: 12px; color: var(--lab-ink-4); } .cut { flex: none; height: 1px; margin: 6px 4px; background: var(--lab-hover-2); }
    .pi { display: flex; align-items: center; gap: 7px; min-height: 36px; padding: 0 10px; border-radius: 10px; cursor: pointer; color: var(--lab-ink-3); flex: none; }
    .pi:hover { background: var(--lab-hover); color: var(--lab-ink); } .pi.on { background: var(--lab-hover-2); color: var(--lab-ink); }
    .pi b { flex: 1; min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pi.on b { font-weight: 700; } .pi.bad b { color: var(--lab-bad); }
    .pi.sub { margin-left: calc(var(--d) * 14px); box-shadow: inset 1.5px 0 0 var(--lab-hover-2); border-radius: 0 10px 10px 0; }
    em { flex: none; font-style: normal; padding: 2px 7px; border-radius: 6px; font-size: 11.5px; font-weight: 650; white-space: nowrap; }
    .nw { background: var(--lab-acc); color: var(--lab-on-acc); } .ed { background: color-mix(in srgb, var(--lab-warn) 18%, transparent); color: var(--lab-warn); } .wt { background: var(--lab-hover-2); color: var(--lab-ink-2); }
    .nn { background: var(--lab-pin); color: #fff; }
    .tag { flex: none; padding: 2px 7px; border-radius: 6px; font: 600 11.5px/1.3 ui-monospace, Menlo, monospace; background: var(--lab-hover); color: var(--lab-ink-3); }
    .pi.on .tag { background: color-mix(in srgb, var(--lab-acc) 18%, transparent); color: var(--lab-acc); }
    /* 左栏：这次要看的界面 → 这个界面怎么改 */
    .ins { position: fixed; left: ${GAP}px; top: ${TOP + GAP * 2}px; bottom: ${GAP}px; width: ${SIDE}px; overflow-y: auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 10px; }
    .pl { display: flex; flex-direction: column; gap: 2px; } .ins > .cut { margin: 0 4px; }
    .fh { display: flex; align-items: center; gap: 8px; padding: 4px 0 0 10px; } .fh > b { flex: none; max-width: 45%; font-size: 19px; font-weight: 750; color: var(--lab-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* 右下：标注 → 发送 */
    .dock { position: fixed; right: ${GAP}px; bottom: ${GAP}px; width: 300px; max-height: calc(100vh - ${TOP + GAP * 4}px); display: flex; flex-direction: column; gap: 10px; pointer-events: none; }
    .rh { display: flex; align-items: center; gap: 6px; padding: 0 2px; }
    .rh { flex: 1; min-width: 0; } .step { flex: none; }
    .rn { flex: 1; min-width: 0; height: 32px; padding: 0 10px; border-radius: 9px; justify-content: flex-start; gap: 8px; background: var(--lab-hover); color: var(--lab-ink); position: relative; }
    button.rn:hover, .rn.open { background: var(--lab-hover-2); } span.rn { display: flex; align-items: center; }
    .rn b, .rg b { flex: none; font: 650 12.5px/1 ui-monospace, Menlo, monospace; } .rn span, .rg span { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: 13.5px; font-weight: 600; }
    .rn svg { flex: none; margin-left: auto; transition: rotate 160ms ease-out; } .rn.open svg { rotate: 180deg; }
    .f::after { content: ""; position: absolute; top: 5px; right: 5px; width: 6px; height: 6px; border-radius: 3px; background: var(--lab-acc); }
    .gx { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 180ms ease-out, opacity 180ms ease-out; } .gx.open { grid-template-rows: 1fr; opacity: 1; }
    .rg { min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 2px; padding: 0 4px; }
    .rg button { position: relative; justify-content: flex-start; gap: 8px; min-height: 32px; padding: 0 10px; border-radius: 8px; color: var(--lab-ink-3); }
    .rg button:hover { background: var(--lab-hover); color: var(--lab-ink); } .rg button.on { background: var(--lab-hover-2); color: var(--lab-ink); }
    .vl { display: flex; flex-direction: column; gap: 2px; }
    .vi { display: grid; grid-template-columns: auto 1fr auto; column-gap: 10px; align-items: center; padding: 8px 10px; border-radius: 10px; color: var(--lab-ink-3); cursor: pointer; }
    .vi:hover { background: var(--lab-hover); color: var(--lab-ink); } .vi.on { background: var(--lab-hover); color: var(--lab-ink); cursor: default; }
    .vi > b { min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .vi.on > b { font-weight: 700; } .vi > b.bad { color: var(--lab-bad); }
    .vi .now { background: var(--lab-hover); color: var(--lab-ink-3); font-weight: 500; }
    .badge { flex: none; min-width: 24px; height: 24px; padding: 0 6px; border-radius: 7px; display: inline-grid; place-items: center; font: 650 12px/1 ui-monospace, Menlo, monospace; background: var(--lab-hover-2); color: var(--lab-ink-3); }
    .on > .badge { background: var(--lab-acc); color: var(--lab-on-acc); }
    .vd { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 10px; padding: 10px 0 4px; cursor: auto; }
    .vd p { margin: 0; font-size: 13px; line-height: 1.6; color: var(--lab-ink-2); }
    .kv { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 12.5px; line-height: 1.45; } .kv dt { color: var(--lab-ink-4); white-space: nowrap; } .kv dd { margin: 0; font-weight: 600; color: var(--lab-ink); }
    .cost { padding: 9px 10px; border-radius: 9px; background: color-mix(in srgb, var(--lab-warn) 12%, transparent); font-size: 12.5px; line-height: 1.55; color: var(--lab-ink-2); }
    .cost b { display: block; margin-bottom: 2px; font-size: 11px; color: var(--lab-warn); }
    .err { padding: 2px 10px 8px; font-size: 12px; line-height: 1.5; color: var(--lab-bad); white-space: pre-wrap; }
    /* 滑块 */
    .kd { position: fixed; right: ${GAP}px; top: ${TOP + GAP * 2}px; width: ${KNW}px; max-height: calc(100vh - ${TOP + GAP * 5 + 48}px); overflow-y: auto; scrollbar-width: none; padding: 12px 8px; transform-origin: top right; }
    .kns { display: flex; flex-direction: column; gap: 16px; padding: 0 6px; }
    .kn { display: flex; flex-direction: column; gap: 6px; }
    .kh { display: flex; align-items: center; gap: 6px; min-height: 22px; padding: 0 2px; font-size: 12.5px; color: var(--lab-ink-2); } .kh span { flex: 1; } .kh small { font: 500 11px ui-monospace, Menlo, monospace; color: var(--lab-ink-4); }
    .kh .badge { min-width: 20px; height: 20px; font-size: 10.5px; }
    .dl { padding: 2px 6px; border-radius: 6px; font: 500 11.5px ui-monospace, Menlo, monospace; color: var(--lab-ink-4); opacity: 0; } .kn.dirty .dl { opacity: 1; } .dl b { color: var(--lab-ink); } .dl:hover { background: var(--lab-hover-2); }
    .tr { position: relative; height: 32px; border-radius: 10px; background: var(--lab-hover); cursor: pointer; touch-action: none; }
    .rl { position: absolute; left: 20px; right: 20px; top: 0; bottom: 0; pointer-events: none; }
    .tk { position: absolute; top: 50%; width: 2px; height: 8px; margin: -4px 0 0 -1px; border-radius: 1px; background: var(--lab-hover-2); } .tk.end { height: 12px; margin-top: -6px; } .tk.on { background: var(--lab-acc); }
    .nt { position: absolute; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 2px; background: var(--lab-ink-3); }
    .cu { position: absolute; top: 50%; translate: -50% -50%; height: 26px; min-width: 40px; padding: 0 8px; border-radius: 7px; display: grid; place-items: center; font-size: 13px; font-weight: 650; font-variant-numeric: tabular-nums; background: var(--lab-acc); color: var(--lab-on-acc); }
    .tray { flex: 0 1 auto; min-height: 0; list-style: none; margin: 0; overflow-y: auto; scrollbar-width: none; padding: 6px; display: flex; flex-direction: column; gap: 2px; }
    .tray li { display: flex; gap: 8px; align-items: flex-start; padding: 7px 8px; border-radius: 9px; font-size: 13px; line-height: 1.45; color: var(--lab-ink-2); cursor: default; }
    .tray li:hover { background: var(--lab-hover-2); } .tray li.sent { opacity: .45; } .tray li > span { flex: 1; min-width: 0; white-space: pre-wrap; } .tray li small { color: var(--lab-ink-3); }
    .tray li .badge { min-width: 22px; height: 22px; background: var(--lab-pin); color: #fff; }
    .tray li button { color: var(--lab-ink-3); opacity: 0; } .tray li:hover button { opacity: 1; } .tray li button:hover { color: var(--lab-ink); }
    .fab { pointer-events: auto; align-self: flex-end; flex: none; height: 48px; padding: 0 20px 0 16px; border-radius: 24px; font-size: 15px; font-weight: 650; background: var(--lab-ink); color: var(--lab-ground); box-shadow: var(--lab-shadow); }
    .fab .n { min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; font: 650 12px/22px ui-monospace, Menlo, monospace; text-align: center; background: var(--lab-acc); color: var(--lab-on-acc); } .fab .n:empty { display: none; }
    .help { position: fixed; z-index: 2; top: ${TOP + GAP * 2}px; right: ${GAP}px; width: 260px; padding: 8px; transform-origin: top right; }
    .help div { display: flex; justify-content: space-between; padding: 7px 8px; font-size: 13px; } .help code { font: 500 12px ui-monospace, Menlo, monospace; color: var(--lab-ink-3); }
    /* 标注：钉子先落在它会在的地方（元素右上角），写的框贴着钉子 */
    .tpin { position: fixed; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px 10px 10px 2px; translate: 0 -100%; transform-origin: 0 100%; display: grid; place-items: center; font: 650 10.5px/1 ui-monospace, Menlo, monospace; background: var(--lab-pin); color: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .3); }
    .comp { position: fixed; width: 320px; padding: 10px; display: flex; flex-direction: column; gap: 8px; transform-origin: 0 0; }
    .ch { display: flex; align-items: center; gap: 8px; min-height: 24px; } .ch .badge { background: var(--lab-pin); color: #fff; } .ch span { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 650; color: var(--lab-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ch button { width: 24px; height: 24px; border-radius: 7px; color: var(--lab-ink-3); } .ch button:hover { background: var(--lab-hover-2); color: var(--lab-ink); }
    .comp textarea { all: unset; box-sizing: border-box; width: 100%; min-height: 62px; max-height: 180px; overflow-y: auto; padding: 9px 11px; border-radius: 10px; background: var(--lab-hover); font: inherit; font-size: 13.5px; line-height: 1.55; color: var(--lab-ink); white-space: pre-wrap; field-sizing: content; }
    .comp textarea::placeholder { color: var(--lab-ink-4); } .comp p { margin: 0; font-size: 11.5px; color: var(--lab-ink-4); }
  </style>
  <header class="isl top"><b class="brand"></b><button class="crumb" data-menu></button><div class="seg view"><button data-view="用">用</button><button data-view="比">比</button></div><button class="tbtn" data-note>${ic("pen")}标注</button>
    <div class="sp"></div><div class="seg sit"></div><div class="seg scen"></div><button class="tbtn" data-theme></button><button class="tbtn ico" data-help title="键位 ?">${ic("keys", 18)}</button></header>
  <nav class="isl mn" hidden></nav>
  <section class="isl ins"></section><aside class="isl kd" hidden></aside><div class="dock"><div class="isl bub" hidden title="点一下收起"></div><ul class="isl tray" hidden></ul><button class="fab" data-send title="⌘⏎">${ic("up")}<span class="lb"></span><span class="n"></span></button></div>
  <div class="isl help" hidden>${KEYS.map(([a, k]) => `<div><span>${a}</span><code>${k}</code></div>`).join("")}</div>
  <i class="tpin" hidden></i><form class="isl comp" hidden><div class="ch"></div><textarea rows="2" placeholder="这里要怎么改"></textarea><p>Enter 存 · ⇧Enter 换行 · Esc 不要</p></form>`;
  const $ = (s) => sr.querySelector(s), mn = $(".mn"), ins = $(".ins"), kd = $(".kd"), help = $(".help"), comp = $(".comp"), cin = comp.querySelector("textarea"), tpin = $(".tpin");
  /* 浮出来的东西原路回去：怎么淡入放大就怎么淡出缩回 */
  const KF = [{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }];
  const show = (el, on) => {   // 退场没播完又要出来：先掐掉退场，不然播完会把它藏起来
    if (on === !(el.hidden || el.out)) return;
    el.out?.cancel(); el.out = null;
    if (on) { el.hidden = false; el.animate(KF, { duration: 160, easing: "ease-out" }); return; }
    const a = (el.out = el.animate(KF.toReversed(), { duration: 120, easing: "ease-in" }));
    a.finished.then(() => { el.hidden = true; el.out = null; }, () => {});   // 被掐掉 = 又要出来了，不藏
  };
  const { esc, vinfo } = ctx;
  let rgrid = false, sigM = "", sigI = "";
  const chips = (w) => `${w.新.length ? `<em class="nw">新 ${w.新.length}</em>` : ""}${w.改.length ? `<em class="nw">改 ${w.改.length}</em>` : ""}${w.在改 ? `<em class="ed">${esc(w.在改)} 在改</em>` : ""}${w.等回 ? `<em class="wt">等回 ${w.等回}</em>` : ""}`;
  /* 一行界面（顶条清单和左栏共用）：名字 · 新几档 / 谁在改 / 标注等回 · 没发的标注 · 现选「R轮 · 档」 */
  const row = ([n, d]) => {
    const w = ctx.whyOf(n), cur = vinfo(ctx.pickOf(n));
    return `<div class="pi${n === ctx.sel ? " on" : ""}${d ? " sub" : ""}${ctx.errsOf(n).length ? " bad" : ""}" style="--d:${d}" data-n="${esc(n)}"><b>${esc(n)}</b>${chips(w)}${w.没发 ? `<em class="nn">${w.没发}</em>` : ""}<span class="tag">R${cur.r} · ${cur.i}</span></div>`;
  };
  const hotOf = () => ctx.order().filter(([n]) => ctx.isThis(n));
  /* 全部界面：「这次」的排最上，别的按连线排、嵌着的缩进 */
  function menu() {
    const hot = hotOf();
    return (hot.length ? `<div class="lbl">这次</div>${hot.map(([n]) => row([n, 0])).join("")}<div class="cut"></div>` : "") + ctx.order().filter(([n]) => !ctx.isThis(n)).map(row).join("");
  }
  /* 轮次：钮上写这一轮的全名（node.json 的 rounds 起的名），‹ › 一轮一轮翻，点名字摊开全部轮次 */
  function rounds(n) {
    const rs = ctx.roundsOf(n), r = ctx.roundOf(n), names = ctx.B.nodes[n].json.rounds ?? {}, fresh = new Set(ctx.whyOf(n).新.concat(ctx.whyOf(n).改).map((f) => vinfo(f).r));
    const nm = (x) => `<b>R${x}</b>${names[x] ? `<span>${esc(names[x])}</span>` : ""}`;
    if (rs.length === 1) return [`<div class="rh"><span class="rn">${nm(r)}</span></div>`, ""];
    return [`<div class="rh"><button class="step" data-rs="-1" title="上一轮 ⇧R">${ic("l")}</button><button class="rn${rgrid ? " open" : ""}${[...fresh].some((x) => x !== r) ? " f" : ""}" data-rgrid>${nm(r)}${ic("down", 14)}</button><button class="step" data-rs="1" title="下一轮 R">${ic("r")}</button></div>`,
      `<div class="gx${rgrid ? " open" : ""}"><div class="rg">${rs.toReversed().map((x) => `<button data-r="${x}" class="${x === r ? "on" : ""}${fresh.has(x) ? " f" : ""}">${nm(x)}</button>`).join("")}</div></div>`];
  }
  function variants(n) {
    const cur = ctx.pickOf(n), r = ctx.roundOf(n), w = ctx.whyOf(n), fresh = new Set([...w.新, ...w.改]);
    return ctx.errsOf(n).map(([f, e]) => `<div class="err">${esc(f)}：${esc(e.join("\n"))}</div>`).join("") + ctx.roundFiles(n, r).map((f) => {
      const v = ctx.mod(n, f), on = f === cur, { i, label } = vinfo(f);
      const mark = fresh.has(f) ? `<em class="nw">${w.新.includes(f) ? "新" : "改"}</em>` : r === 1 && i === 0 ? '<em class="now">现状</em>' : "<span></span>";
      if (v instanceof Error) return `<div class="vi${on ? " on" : ""}" data-v="${esc(f)}"><span class="badge">${i}</span><b class="bad">${esc(label)}</b>${mark}</div>`;
      const parts = v.parts?.length ? `<dl class="kv">${v.parts.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(x)}</dd>`).join("")}</dl>` : "";
      return `<div class="vi${on ? " on" : ""}" data-v="${esc(f)}"><span class="badge">${i}</span><b>${esc(v.name ?? label)}</b>${mark}
        ${on ? `<div class="vd">${v.thesis ? `<p>${esc(v.thesis)}</p>` : ""}${parts}${v.cost ? `<div class="cost"><b>代价</b>${esc(v.cost)}</div>` : ""}</div>` : ""}</div>`;
    }).join("");
  }
  const frac = (p, v) => (v - p.min) / (p.max - p.min);
  function knob({ src, p, v }) {
    const n = Math.round((p.max - p.min) / (p.tick ?? p.step)), ticks = n <= 40 ? Array.from({ length: n + 1 }, (_, i) => `<i class="tk${i === 0 || i === n ? " end" : ""}" data-tk="${p.min + (i * (p.max - p.min)) / n}" style="left:${(i / n) * 100}%"></i>`).join("") : "";
    return `<div class="kn" data-src="${src}" data-k="${esc(p.key)}"><div class="kh">${src === "o" ? `<span class="badge" title="只有这一档有">${vinfo(ctx.pickOf(ctx.sel)).i}</span>` : ""}<span>${esc(p.label)} <small>${esc(p.unit ?? "")}</small></span><button class="dl" data-reset title="回默认"></button></div>
      <div class="tr"><div class="rl">${ticks}<i class="nt" style="left:${frac(p, p.def) * 100}%"></i><b class="cu"></b></div></div></div>`;
  }
  function paintKnobs() {
    for (const el of sr.querySelectorAll(".kn")) {
      const { p, v } = ctx.paramsOf(kd.dataset.n).find((x) => x.src === el.dataset.src && x.p.key === el.dataset.k);   // 按画它时的节点找：换到没滑块的节点时旧的还在退场
      el.classList.toggle("dirty", v !== p.def);
      el.querySelector(".dl").innerHTML = `${p.def} → <b>${v}</b>`;
      el.querySelectorAll(".tk").forEach((t) => t.classList.toggle("on", +t.dataset.tk <= v + 1e-9));
      Object.assign(el.querySelector(".cu"), { textContent: v }).style.left = frac(p, v) * 100 + "%";
    }
  }
  function update() {
    const B = ctx.B, n = ctx.sel;
    host.dataset.t = ctx.theme;
    $(".brand").textContent = B.app.name;
    $(".crumb").innerHTML = `<span>全部界面</span><small>${Object.keys(B.nodes).length}</small>${ic("down", 14)}`;
    $(".crumb").classList.toggle("open", !mn.hidden);
    for (const b of sr.querySelectorAll(".view button")) b.classList.toggle("on", (b.dataset.view === "比") === !!ctx.cmp);
    $("[data-note]").classList.toggle("on", ctx.noting);
    const st = ctx.sitOf();
    $(".sit").hidden = !st || st.specs.length < 2;
    if (st) $(".sit").innerHTML = st.specs.map((s, i) => `<button data-sit="${i}" class="${i === st.i ? "on" : ""}" title="${esc(s.note ?? "")}">${esc(s.from)}</button>`).join("");
    $(".scen").hidden = ctx.scens.length < 2;
    $(".scen").innerHTML = ctx.scens.map((s, i) => `<button data-scen="${i}" class="${i === ctx.scen ? "on" : ""}">${esc(s.from)}</button>`).join("");
    $("[data-theme]").innerHTML = `${ic("theme")}${TH[ctx.themePref]}`;
    const pc = Object.values(ctx.paramChanges()).reduce((a, o) => a + Object.keys(o).length, 0);
    const nOpen = ctx.notes.filter((x) => x.state === "open").length + pc;
    $(".fab .n").textContent = nOpen || "";
    $(".fab .lb").textContent = nOpen ? "发送" : "实装";
    $(".tray").hidden = !ctx.notes.length;
    $(".tray").innerHTML = ctx.notes.map((x, i) => `<li class="${x.state === "sent" ? "sent" : ""}" data-i="${i}"><b class="badge">${x.no}</b><span><small>${esc(x.节点)}</small> ${esc(x.话)}</span>${x.state === "open" ? `<button data-drop="${i}" title="删掉">${ic("x", 14)}</button>` : ""}</li>`).join("");
    const state = JSON.stringify([n, Object.keys(B.nodes).map((m) => [m, ctx.pickOf(m), ctx.files(m).length, ctx.whyOf(m)]), B.errs, ctx.notes.length]);
    if (!mn.hidden && state !== sigM) { sigM = state; mn.innerHTML = menu(); }
    const si = JSON.stringify([state, ctx.roundOf(n), ctx.paramsOf(n).map((x) => [x.src, x.p])]);
    if (si !== sigI) {
      sigI = si;
      const ps = ctx.paramsOf(n);
      const hot = hotOf().map(([m]) => m);
      ins.innerHTML = `${hot.length ? `<div class="pl">${hot.map((m) => row([m, 0])).join("")}</div><div class="cut"></div>` : ""}${hot.includes(n) ? "" : `<div class="pl">${row([n, 0])}</div>`}
        <div class="fh"><b>${esc(n)}</b>${rounds(n)[0]}</div>${rounds(n)[1]}<div class="vl">${variants(n)}</div>`;
      if (ps.length) { kd.dataset.n = n; kd.innerHTML = `<div class="kns">${ps.map(knob).join("")}</div>`; }   // 滑块在右上一座岛（旧台子的位置）；没滑块时旧的留着播完退场
      show(kd, !!ps.length);
      ins.querySelector(".vi.on")?.scrollIntoView({ block: "nearest" });
    }
    paintKnobs();
  }
  const openMenu = (on) => { if (on) { mn.style.setProperty("--x", $(".crumb").getBoundingClientRect().left + "px"); sigM = ""; mn.hidden = false; update(); mn.hidden = true; mn.querySelector(".pi.on")?.scrollIntoView({ block: "nearest" }); } show(mn, on); $(".crumb").classList.toggle("open", on); };
  sr.addEventListener("click", (e) => {
    const t = e.target.closest(".bub,[data-n],[data-v],[data-r],[data-rs],[data-rgrid],[data-sit],[data-menu],[data-view],[data-scen],[data-theme],[data-note],[data-send],[data-help],[data-drop],[data-reset]");
    if (!help.hidden && !e.target.closest(".help,[data-help]")) show(help, false);
    if (!mn.hidden && !e.target.closest(".mn,[data-menu]")) openMenu(false);
    if (!t) return;
    const d = t.dataset, n = ctx.sel;
    if (d.v) ctx.pick(n, d.v);
    else if (d.n) { openMenu(false); ctx.select(d.n); }
    else if (d.r) { rgrid = false; ctx.setRound(n, +d.r); }
    else if (d.rs) { const rs = ctx.roundsOf(n); ctx.setRound(n, rs[Math.min(rs.length - 1, Math.max(0, rs.indexOf(ctx.roundOf(n)) + +d.rs))]); }
    else if ("rgrid" in d) { rgrid = !rgrid; t.classList.toggle("open", rgrid); ins.querySelector(".gx").classList.toggle("open", rgrid); }   // 只换 class：摊开 / 收起都走过渡
    else if (d.sit) ctx.setSit(+d.sit);
    else if ("menu" in d) openMenu(mn.hidden);
    else if (d.view) ctx.setView(d.view === "比" ? n : null);
    else if (d.scen) ctx.setScen(+d.scen);
    else if ("theme" in d) ctx.nextTheme();
    else if ("note" in d) ctx.setNoting(!ctx.noting);
    else if ("send" in d) ctx.send();
    else if ("help" in d) show(help, help.hidden);
    else if (e.target.closest(".bub")) show($(".bub"), false);
    else if (d.drop) ctx.drop(ctx.notes[+d.drop]);
    else if ("reset" in d) { const k = t.closest(".kn"), { p } = ctx.paramsOf(n).find((x) => x.src === k.dataset.src && x.p.key === k.dataset.k); ctx.setParam(n, k.dataset.src, p.key, p.def); update(); }
  });
  /* 拉滑块：只改变量、按 step 吸附，不重画 */
  sr.addEventListener("pointerdown", (e) => {
    const tr = e.target.closest(".tr");
    if (!tr) return;
    const k = tr.closest(".kn"), n = ctx.sel, { p } = ctx.paramsOf(n).find((x) => x.src === k.dataset.src && x.p.key === k.dataset.k), rl = tr.querySelector(".rl");
    const at = (x) => { const r = rl.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - r.left) / r.width)); return +(Math.round((f * (p.max - p.min)) / p.step) * p.step + p.min).toFixed(4); };
    const move = (ev) => { const v = at(ev.clientX); if (v !== ctx.paramsOf(n).find((x) => x.src === k.dataset.src && x.p.key === p.key).v) { ctx.setParam(n, k.dataset.src, p.key, v); update(); } };
    tr.setPointerCapture(e.pointerId); move(e);
    tr.onpointermove = move;
    tr.onpointerup = tr.onpointercancel = () => { tr.onpointermove = tr.onpointerup = tr.onpointercancel = null; };
  });
  sr.addEventListener("pointerover", (e) => { const li = e.target.closest(".tray li"); if (li) ctx.locate(ctx.notes[+li.dataset.i]); });
  sr.addEventListener("pointerout", (e) => { if (e.target.closest(".tray li") && !e.relatedTarget?.closest?.(".tray li")) ctx.locate(null); });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!help.hidden) { e.stopImmediatePropagation(); show(help, false); } else if (!mn.hidden) { e.stopImmediatePropagation(); openMenu(false); }
  }, true);
  let done = null;
  const finish = (v) => { if (!done) return; const ok = done; done = null; cin.blur(); show(comp, false); show(tpin, false); ok(v); };
  cin.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finish(cin.value.trim() || null); }
    else if (e.key === "Escape") finish(null);
  });
  cin.addEventListener("blur", () => finish(cin.value.trim() || null));   // 点到别处：写了就存
  comp.addEventListener("pointerdown", (e) => { if (e.target.closest("[data-del]")) { e.preventDefault(); finish(DEL); } });   // pointerdown 抢在 textarea 失焦存档之前
  return {
    update, help: () => show(help, help.hidden),
    get insets() { return { top: TOP + GAP * 2, right: ctx.sel && ctx.paramsOf(ctx.sel).length ? KNW + GAP * 2 : GAP, bottom: GAP, left: SIDE + GAP * 2 }; },
    flash(text) {   // agent 回话、发出去了：发送钮上面冒一句，过一会儿自己收回（用户嫌顶条中间那行怪）
      const b = $(".bub"); b.textContent = text; show(b, true);
      clearTimeout(b.t); b.t = setTimeout(() => show(b, false), 6000);
    },
    compose({ x, y, no, name, text = "" }) {   // text 有 = 改一条没发的：带删除钮，删掉回 DEL
      Object.assign(tpin.style, { left: x + "px", top: y + "px" }); tpin.textContent = no; show(tpin, true);
      $(".ch").innerHTML = `<b class="badge">${no}</b><span>${esc(name || "这一块")}</span>` + (text ? `<button type="button" data-del title="删掉这条">${ic("x", 14)}</button>` : "");
      const left = x + 30 + 320 > innerWidth - GAP ? x - 12 - 320 : x + 30;   // 放在钉子右边，放不下就放左边
      Object.assign(comp.style, { left: Math.max(GAP, left) + "px", top: Math.min(Math.max(GAP, y - 26), innerHeight - 170) + "px", transformOrigin: left < x ? "100% 0" : "0 0" });
      cin.value = text; show(comp, true); cin.focus(); cin.setSelectionRange(text.length, text.length);
      return new Promise((ok) => (done = ok));
    },
  };
}
const chrome = SHOT ? { update() {}, flash() {}, insets: { top: 0, right: 0, bottom: 0, left: 0 } } : makeChrome(ctx);
document.body.append(pinLayer, ringEl);

/* ---------- 换档、换视图、换主题 ---------- */
function pick(n, f) {
  B.nodes[n].pick = f; delete pinned[n]; delete ui[n]; delete rv[n];
  if (!SHOT) fetch(`/__dc/pick?app=${encodeURIComponent(APP)}`, { method: "POST", body: JSON.stringify({ node: n, v: f }) });
  cmp ? drawCmp() : redraw();
}
function setView(n) { cmp = n; store.set("cmp", n); n ? drawCmp() : buildLive(); }
function setScen(i) { scen = i; store.set("sc", scen); ({ data, route } = fresh()); ui = {}; cmp ? drawCmp() : buildLive(); }
function setTheme(pref) { themePref = pref; store.set("tp", pref); theme = themeOf(); document.documentElement.dataset.theme = theme; chrome.update(); }
const nextTheme = () => setTheme({ auto: "light", light: "dark", dark: "auto" }[themePref]);   // 系统 → 亮 → 暗 → 系统
sysDark.addEventListener("change", () => themePref === "auto" && setTheme("auto"));
function setNoting(on) { noting = on; for (const f of faces()) f.host.toggleAttribute("data-note", on); if (!on) ring(null); chrome.update(); }
function after() {
  if (cmp) sel = cmp;
  else if (live && topNode() !== selTop) sel = selTop = topNode();
  if (!SHOT) trackSeen();
  applyParams(); fit(); placePins(); chrome.update();
}
function step(d) {   // ← →：选中那个节点在看的这一轮里上一档 / 下一档
  const fs = roundFiles(sel, roundOf(sel)), i = fs.indexOf(pickOf(sel));
  if (fs.length) pick(sel, fs[i < 0 ? 0 : (i + d + fs.length) % fs.length]);
}
const cyc = (xs, x, d) => xs[(xs.indexOf(x) + d + xs.length) % xs.length];
const stepNode = (d) => { const o = order().map(([n]) => n), i = o.indexOf(sel); select(o[(i + d + o.length) % o.length]); };   // ↑ ↓：清单里上一个 / 下一个节点（不在屏上就走过去）

addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, select, [contenteditable]") || e.composedPath()[0].closest?.("input, textarea, [contenteditable]")) return;
  if (e.metaKey && e.key !== "Enter") return;
  if (e.key === "f" || e.key === "F") setNoting(!noting);
  else if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === "ArrowLeft" ? -1 : 1);
  else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); stepNode(e.key === "ArrowUp" ? -1 : 1); }
  else if ((e.key === "s" || e.key === "S") && live && sitOf().specs.length > 1) { const s = sitOf(); setSit((s.i + (e.shiftKey ? s.specs.length - 1 : 1)) % s.specs.length); }
  else if (e.key === "r" || e.key === "R") setRound(sel, cyc(roundsOf(sel), roundOf(sel), e.shiftKey ? -1 : 1));
  else if (e.key === "c" || e.key === "C") setView(cmp ? null : sel);
  else if (e.key === "t" || e.key === "T") nextTheme();
  else if (e.key === "?") chrome.help?.();
  else if (e.key === "Escape") noting ? setNoting(false) : live && nav.back();
  else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
  else if ((e.key === "b" || e.key === "B") && !e.repeat) holdBefore(true);
  else if (/^\d$/.test(e.key)) { const f = roundFiles(sel, roundOf(sel)).find((x) => vinfo(x).i === +e.key); if (f) pick(sel, f); }
});
addEventListener("keyup", (e) => { if (e.key === "b" || e.key === "B") holdBefore(false); });

/* ---------- 起 ---------- */
const tok = document.createElement("link");
tok.rel = "stylesheet"; tok.id = "dc-tokens"; tok.href = B.tokens;
document.head.append(tok, ...(B.app.fonts ?? []).map((h) => Object.assign(document.createElement("link"), { rel: "stylesheet", href: h })));
await new Promise((ok, no) => { tok.onload = ok; tok.onerror = () => no(new Error("token 文件载不进来：" + B.tokens)); });
document.documentElement.dataset.theme = theme;
document.body.classList.toggle("shot", SHOT);
document.body.classList.toggle("cmp", !!cmp);
cmp ? drawCmp() : buildLive();
const land = !SHOT && !Q.has("at") && !cmp && order().map(([n]) => n).find((n) => unseen(n).length);   // agent 改了东西：一打开就落在那
if (land) select(land);
if (!SHOT) {
  addEventListener("resize", () => { fit(); placePins(); });
  const es = new EventSource(`/__dc/events?app=${encodeURIComponent(APP)}`);
  es.addEventListener("hot", (e) => hot(JSON.parse(e.data).f));
  es.addEventListener("pick", (e) => { const { node, v } = JSON.parse(e.data); if (B.nodes[node].pick !== v) { B.nodes[node].pick = v; delete ui[node]; cmp ? drawCmp() : redraw(); } });
  es.addEventListener("claims", (e) => { B.claims = JSON.parse(e.data); chrome.update(); });
  es.addEventListener("queue", (e) => { B.queue = JSON.parse(e.data); chrome.update(); });
  es.addEventListener("say", (e) => {
    const x = JSON.parse(e.data);
    notes = notes.filter((n) => !(n.state === "sent" && x.batches.includes(n.batch)));
    store.set("notes", notes); chrome.flash(x.session === "默认" ? x.text : `${x.session}：${x.text}`);   // 只有一个没起名的会话时不挂名字 after();
  });
}
await document.fonts.ready;
/* 给 dc shot / replica 用：画好了、此刻有哪几格、量毛病、此刻的路线 */
Object.assign(window, { __dcReady: true, __dc: { faces: () => faces().map((f) => [f.root.label, f.root]), lint: () => dcLint(faces().map((f) => [f.root.label, f.root])), route: () => structuredClone({ data, route }), pick, nav } });
