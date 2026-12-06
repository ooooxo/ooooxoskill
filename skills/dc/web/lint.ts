// @ts-nocheck —— 纯 DOM 量尺，验收靠 test/stage.sh
// 干什么：页面自查（ADR 0001 P2）——在样本里量出看得见的毛病：字被截断、内容被裁、伸出格子、按钮字折行、一排里单个按钮被挤到下一行独占。
// 怎么跑：引擎 import，挂 globalThis.dcLint([[名, 根元素], …]) → [{ 格, 毛病, 谁, 量 }]；dc shot 经 window.__dc.lint() 调。
// 需要什么：浏览器 DOM。
export const dcLint = (globalThis.dcLint = (faces, max = 12) => {
  const out = [];
  const BTN = "button, [role=button], a";
  const who = (el) => {
    const t = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 16);
    return el.tagName.toLowerCase() + (el.classList[0] ? "." + el.classList[0] : "") + (t ? `「${t}」` : "");
  };
  const lines = (el) => {
    const r = document.createRange(); r.selectNodeContents(el);
    return new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size;
  };
  const scrolls = (el, face) => { for (let n = el.parentElement; n && n !== face; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if (o === "auto" || o === "scroll") return true; } return false; };
  for (const [name, face] of faces) {
    const fr = face.getBoundingClientRect(), mine = [];
    const add = (kind, el, m) => mine.push({ 格: name, 毛病: kind, 谁: who(el), 量: m });
    const outside = new Set();
    for (const el of face.querySelectorAll("*")) {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest("[inert]")) continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const text = el.childNodes.length && [...el.childNodes].some((c) => c.nodeType === 3 && c.data.trim());
      if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) add("截断", el, `宽 ${el.clientWidth} < 字 ${el.scrollWidth}`);
      else if (cs.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 1) add("截断", el, `截到 ${cs.webkitLineClamp} 行`);
      else if (text && /hidden|clip/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) add("裁掉", el, `宽 ${el.clientWidth} < 内容 ${el.scrollWidth}`);
      if ((r.right > fr.right + 1 || r.left < fr.left - 1) && !outside.has(el.parentElement) && !scrolls(el, face) && cs.position !== "fixed") { outside.add(el); add("出界", el, `伸出 ${Math.round(Math.max(r.right - fr.right, fr.left - r.left))}px`); }
      else if (outside.has(el.parentElement)) outside.add(el);
      if (el.matches(BTN) && text && cs.whiteSpace !== "nowrap" && lines(el) > 1) add("字折行", el, `${lines(el)} 行`);
      if (cs.display.includes("flex") && cs.flexWrap === "wrap" && cs.flexDirection.startsWith("row")) {
        const kids = [...el.children].filter((k) => k.checkVisibility());
        const rows = Object.values(Object.groupBy(kids, (k) => Math.round(k.getBoundingClientRect().top)));
        if (rows.length > 1 && rows.at(-1).length === 1 && rows.at(-1)[0].matches(BTN) && rows.slice(0, -1).some((x) => x.length > 1)) add("单键独占一行", rows.at(-1)[0], `${rows.length} 行`);
      }
    }
    out.push(...mine.slice(0, max));
    if (mine.length > max) out.push({ 格: name, 毛病: "还有", 谁: "", 量: `${mine.length - max} 处` });
  }
  return out;
});
