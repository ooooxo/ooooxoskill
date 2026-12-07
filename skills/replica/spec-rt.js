// spec-rt.js — 完整稿「量规格」的页面端（replica）：spec.sh 把它注进 ?shot&at=<节点>&pk=… 的完整稿页，不单独跑。
// 干什么：接管 setTimeout 当虚拟时钟、冻住全部过渡；做一个交互后，把它引起的每一条过渡（零件 · 属性 · 从 → 到 · 时长 · 延迟 · 曲线 · 第几毫秒开始）记成账，并能停在任意毫秒拍照。
// 需要什么：只有一格的舞台（.host 的影子里 .root）。挂在 window.__labSpec。
(() => {
  if (window.__labSpec) return;
  const host = document.querySelector(".host");
  if (!host?.shadowRoot) throw new Error("spec-rt：舞台上没有画面（地址要带 ?shot）");
  const sr = host.shadowRoot, face = sr.querySelector(".root");
  const realST = window.setTimeout.bind(window);
  /* 能点的：Vue 挂了点击 / 按下处理的元素（事件表在元素的 Symbol("_vei") 上）、遮罩（onclick），外加按钮、链接 */
  const VEI = /^on(Click|Pointerdown|Pointerup|Mousedown|Mouseup|Touchstart)/;
  const vei = (el) => { const k = Object.getOwnPropertySymbols(el).find((x) => x.description === "_vei"); return k ? el[k] : {}; };
  const trig = (el) => el.matches("button, a, [role=button]") || !!el.onclick || Object.entries(vei(el)).some(([k, v]) => VEI.test(k) && v?.value);
  const ATOM = "[data-part],button,a,input,select,textarea,[role=button],svg,img";
  const KEYS = ["color", "backgroundColor", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "borderRadius", "opacity", "filter", "transform", "boxShadow", "padding", "gap"];
  let now = 0, at0 = 0, seq = 0, q = [], rows = [];
  const known = new Map();   // 动画 → { t0 建出来的虚拟时刻, base 那时的 currentTime, pre 交互前就在（待机循环）}

  const tick = () => new Promise((r) => realST(r, 0));
  const anims = () => [...new Set([...sr.getAnimations(), ...document.getAnimations()])];
  const visible = (el) => {
    if (el.closest("[inert]")) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  };
  const cls = (el) => el.tagName.toLowerCase() + [...el.classList].slice(0, 3).map((c) => "." + c).join("");
  const pathOf = (el) => { const s = []; for (let e = el; e && e !== face && e.parentElement; e = e.parentElement) s.unshift(cls(e)); return s.join(" > "); };
  const nameOf = (el) => {
    const p = el.closest("[data-part]");
    const t = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 14);
    const sib = el.parentElement ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName) : [el];
    const me = cls(el) + (sib.length > 1 ? `#${sib.indexOf(el) + 1}` : "") + (t ? `「${t}」` : "");   // 没名字的兄弟（一排小角色）靠序号分开
    return p ? (p === el ? p.dataset.name : `${p.dataset.name} › ${me}`) : me;
  };

  /* 一条过渡记一行：transition 只有一个属性；animate() / @keyframes 把关键帧里出现的属性都列上 */
  const camel = (p) => p.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  /* 两个值画出来一样不：transform 的关键帧是函数串、算出来的是 matrix，换成矩阵比 */
  /* 只报 transform 里真对不上的：none 与 blur(0)、透明影子这类画出来一样的不报；带 % 的换不成矩阵，不报 */
  const same = (p, x, y) => {
    if (x === y || !/transform/.test(p) || /%/.test(String(x) + String(y))) return true;
    try { const m = new DOMMatrix(x), n = new DOMMatrix(y); return ["a", "b", "c", "d", "e", "f"].every((k) => Math.abs(m[k] - n[k]) < .01); } catch { return true; }
  };
  const SKIP = new Set(["offset", "computedOffset", "easing", "composite"]);
  function rowOf(a, k) {
    const ef = a.effect, tm = ef.getTiming(), kf = ef.getKeyframes(), el = ef.target;
    const props = a.transitionProperty ? [a.transitionProperty] : [...new Set(kf.flatMap((f) => Object.keys(f).filter((p) => !SKIP.has(p))))];
    const val = (f, p) => f?.[camel(p)] ?? f?.[p];
    return {
      at: Math.round(k.t0 - at0),
      part: el ? nameOf(el) : "?",
      path: el ? pathOf(el) : "",
      kind: a.transitionProperty ? "transition" : a.animationName ? `@keyframes ${a.animationName}` : "animate()",
      /* 两帧的只记从 → 到；关键帧多的（弹一下、晃一下）每一帧都记，中间那几帧才是动法 */
      props: props.map((p) => (kf.length > 2
        ? { p, stops: kf.filter((f) => val(f, p) !== undefined).map((f) => `${Math.round(f.computedOffset * 100)}% ${val(f, p)}`) }
        : { p, from: val(kf[0], p), to: val(kf.at(-1), p) })),
      dur: tm.duration, delay: tm.delay, ease: tm.easing !== "linear" ? tm.easing : kf[0]?.easing ?? "linear",
      iter: Number.isFinite(tm.iterations) ? tm.iterations : "∞", fill: tm.fill,
      origin: el && props.some((p) => /transform|scale|rotate/.test(p)) ? getComputedStyle(el).transformOrigin : undefined,   // 缩放、转从哪儿起：零件左上为 0 0
    };
  }
  /* 新出来的动画立刻停住、记下它是虚拟时间第几毫秒出来的；交互前就在的（待机小动作）冻在原地不记账 */
  function scan(pre = false) {
    for (const a of anims()) {
      if (known.has(a)) continue;
      a.pause();
      /* 交互引起的过渡一律从 0 算：从建出来到这里停住，真时间已经走了一两个事件循环（10–20ms），记成起点会让对照版的早几格整体超前；
         交互前就在的待机循环冻在它此刻的样子 */
      const k = { t0: now, base: pre ? a.currentTime ?? 0 : 0, pre };
      known.set(a, k);
      if (pre) continue;
      /* 画出来的起点：关键帧里的「从」有时不是屏上真的起点（2026-11-30：登录框关键帧写 translateY(120px)，屏上起点是 60）。
         停在 0 读一遍算出来的值，和关键帧不一样就记下，以屏上为准 */
      a.currentTime = 0;
      const row = rowOf(a, k), el = a.effect.target;
      if (el && a.transitionProperty) {
        const p = a.transitionProperty, read = () => getComputedStyle(el)[camel(p)], tm = a.effect.getTiming();
        const seen = read();
        if (seen !== undefined && !same(p, seen, row.props[0].from)) row.props[0].seen = seen;
        a.currentTime = tm.delay + tm.duration - 1;   // 终点也读一遍（停在最后一毫秒），再放回 0
        const seenTo = read();
        if (seenTo !== undefined && !same(p, seenTo, row.props[0].to)) row.props[0].seenTo = seenTo;
        a.currentTime = 0;
      }
      rows.push(row);
    }
  }
  const setAll = (t) => { for (const [a, k] of known) if (!k.pre && a.playState !== "idle") a.currentTime = k.base + (t - k.t0); };
  /* 走到虚拟时刻 T：途中到点的计时器按先后跑（跑之前先把画面摆到那一刻，新起的过渡从对的值出发），每跑一个就收新过渡 */
  async function to(T) {
    for (;;) {
      q.sort((a, b) => a.at - b.at || a.id - b.id);
      const x = q[0];
      if (!x || x.at > T) break;
      q.shift();
      now = x.at;
      setAll(now);
      x.fn();
      await tick(); await tick();
      scan();
    }
    now = Math.max(now, T);
    setAll(now);
    await tick();
    return now - at0;
  }
  const endAt = () => Math.max(now, ...[...known].filter(([a, k]) => !k.pre && a.playState !== "idle" && Number.isFinite(a.effect.getTiming().iterations))
    .map(([a, k]) => { const t = a.effect.getTiming(); return k.t0 - k.base + t.delay + t.duration * t.iterations; }));

  /* 此刻点得到：中心点打下去命中的就是它（收着的弹层、推走的那屏里的按钮、被盖住的都不算） */
  const hittable = (el) => {
    const r = el.getBoundingClientRect(), hit = sr.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  };
  function acts() {
    const seen = new Map();
    return [...face.querySelectorAll("*")].filter((el) => trig(el) && visible(el) && hittable(el)).map((el) => {
      let id = el.dataset.part || el.dataset.name || el.getAttribute("aria-label") || el.textContent.trim().slice(0, 8) || (el.classList.contains("dc-scrim") ? "遮罩" : cls(el));
      id = id.replace(/[/\\\s:*?"<>|]+/g, "_");
      const n = (seen.get(id) ?? 0) + 1;
      seen.set(id, n);
      if (n > 1) id += "~" + n;
      return { id, label: nameOf(el), path: pathOf(el), el };
    });
  }
  /* 停稳后的样子：格子里看得见的具名零件、控件、图、带字的元素各记位置（相对 .root，半像素）和关键样式；滑出格子的屏不算 */
  function boxes() {
    const fr = face.getBoundingClientRect(), rd = (v) => Math.round(v * 2) / 2;
    const inside = (el) => { const r = el.getBoundingClientRect(); return r.right > fr.left && r.left < fr.right && r.bottom > fr.top && r.top < fr.bottom; };
    return [...face.querySelectorAll("*")]
      .filter((el) => visible(el) && inside(el) && (el.matches(ATOM) || [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())))
      .slice(0, 400)
      .map((el) => {
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el), style = {};
        for (const k of KEYS) { const v = cs[k]; if (v && !["none", "normal", "0px", "rgba(0, 0, 0, 0)", "auto"].includes(v)) style[k] = v; }
        return { part: nameOf(el), path: pathOf(el), x: rd(r.x - fr.x), y: rd(r.y - fr.y), w: rd(r.width), h: rd(r.height), style };
      });
  }

  /* 数值表：此刻每个具名零件一行 [名, x, y, 宽, 高, 透明度]（相对 .root、半像素，框含变换）——和 flutter/film.dart 的 probe 同形状，fidelity.py diff 拿两边比。
     名 = data-part，或自己的字（去空白），或带类名的 svg / img（svg.lg）；同名按文档序加 ~2。正在退场的（inert）照记，它的淡出也是动法 */
  function track() {
    const fr = face.getBoundingClientRect(), rd = (v) => Math.round(v * 2) / 2, seen = new Map();
    const shown = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return (r.width || r.height) && cs.visibility !== "hidden" && cs.display !== "none"; };
    const op = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return Math.round(o * 100) / 100; };
    return [...face.querySelectorAll("*")].filter(shown).flatMap((el) => {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("").replace(/\s+/g, "");
      const id = el.dataset.part || own || (/^(svg|img)$/i.test(el.tagName) && el.classList[0] ? `${el.tagName.toLowerCase()}.${el.classList[0]}` : "");
      if (!id) return [];
      const n = (seen.get(id) ?? 0) + 1, r = el.getBoundingClientRect();
      seen.set(id, n);
      return [[n > 1 ? `${id}~${n}` : id, rd(r.x - fr.x), rd(r.y - fr.y), rd(r.width), rd(r.height), op(el)]];
    });
  }

  window.__labSpec = {
    track,
    acts: () => acts().map(({ el, ...x }) => x),
    /* 从这里起：待机循环冻住、计时器改走虚拟时钟 */
    async begin() {
      await tick();
      scan(true);
      window.setTimeout = (fn, ms = 0, ...args) => { const id = ++seq; q.push({ id, at: now + Math.max(0, Number(ms) || 0), fn: typeof fn === "function" ? () => fn(...args) : () => (0, eval)(fn) }); return id; };
      window.clearTimeout = (id) => { q = q.filter((x) => x.id !== id); };
    },
    /* 点一下这个交互，账从这一刻算起（返回这一下当场起了几条过渡）；「bind:键=值」是往输入框里填字（键 = 它的 data-part / name / placeholder） */
    async fire(id) {
      if (id.startsWith("bind:")) {
        const [k, ...v] = id.slice(5).split("=");
        const el = face.querySelector(`[data-part="${k}"], [name="${k}"], [placeholder="${k}"]`);
        if (!el) throw new Error(`spec-rt：没有输入框「${k}」（按 data-part / name / placeholder 找）`);
        at0 = now; rows = [];
        el.value = v.join("=");
        el.dispatchEvent(new Event("input", { bubbles: true }));
        await tick(); await tick();
        scan();
        return rows.length;
      }
      const a = acts().find((x) => x.id === id);
      if (!a) throw new Error(`spec-rt：没有交互「${id}」（此刻有：${acts().map((x) => x.id).join("、") || "无"}）`);
      at0 = now; rows = [];
      a.el.click();
      await tick(); await tick();
      scan();
      return rows.length;
    },
    to: (ms) => to(at0 + ms),
    /* 走到全部有限过渡播完、cap 毫秒内到点的计时器都跑完（链式的状态也走完）；返回停稳在第几毫秒 */
    async settle(cap = 6000) {
      const lim = at0 + cap;
      for (;;) {
        const nx = Math.min(...q.filter((x) => x.at <= lim).map((x) => x.at));
        const e = Math.min(Math.max(endAt(), Number.isFinite(nx) ? nx : 0), lim);
        if (e <= now) break;
        await to(e);
      }
      return now - at0;
    },
    rows: () => rows,
    boxes,
    box() { const r = host.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; },
  };
})();
