// 这个界面怎么改：大字界面名 · 轮次（全名）· 这一轮的档 · 滑块
export default {
  name: "检查器", src: "skills/dc/stage/engine.js",
  css: `.ck { display: flex; flex-direction: column; gap: 10px; }
    .fh { display: flex; align-items: center; gap: 8px; padding: 0 2px 0 10px; }
    .fh > b { flex: none; max-width: 45%; font-size: 19px; font-weight: 750; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .vl { display: flex; flex-direction: column; gap: 2px; }
    .kns { display: flex; flex-direction: column; gap: 16px; padding: 4px 6px; } .ln { height: 1px; margin: 2px 4px; background: var(--hover-2); }`,
  render: (p, kit) => `<div class="ck"><div class="fh"><b>${p.at}</b>${kit.轮次(p)}</div>
    <div class="vl">${p.list.map((v) => kit.档({ ...v, on: v.i === p.pick })).join("")}</div>
    ${p.params.length ? `<div class="ln"></div><div class="kns">${p.params.map((q) => kit.滑块(q)).join("")}</div>` : ""}</div>`,
};
