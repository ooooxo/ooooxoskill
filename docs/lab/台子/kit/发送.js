// 右下角发送：几条没发的标注；一条都没有时叫「实装」
export default {
  name: "发送", src: "skills/dc/stage/engine.js",
  css: `.fab { height: 48px; padding: 0 20px 0 16px; border-radius: 24px; display: inline-flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 650; background: var(--ink); color: var(--bg-content); box-shadow: var(--shadow-float); }
    .fab b { min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: 11px; display: grid; place-items: center; font: 650 12px/1 var(--font-mono); background: var(--accent); color: var(--on-accent); }`,
  render: (p, kit) => `<span class="fab">${kit.图标({ k: "up" })}${p.n ? `发送<b>${p.n}</b>` : "实装"}</span>`,
};
