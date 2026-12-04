// 档的一行：序号 · 名字 · 新 / 现状；选中那档展开论点 · 零件 · 代价
export default {
  name: "档", src: "skills/dc/stage/engine.js",
  css: `.vi { display: grid; grid-template-columns: auto 1fr auto; column-gap: 10px; align-items: center; padding: 8px 10px; border-radius: 10px; color: var(--ink-3); }
    .vi.on { background: var(--hover); color: var(--ink); }
    .vi > b { min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .vi.on > b { font-weight: 700; }
    .bd { min-width: 24px; height: 24px; padding: 0 6px; border-radius: 7px; display: grid; place-items: center; box-sizing: border-box; font: 650 12px/1 var(--font-mono); background: var(--hover-2); color: var(--ink-3); }
    .vi.on .bd { background: var(--accent); color: var(--on-accent); }
    .vi em { font-style: normal; font-size: 11.5px; font-weight: 650; padding: 2px 7px; border-radius: 6px; background: var(--accent); color: var(--on-accent); }
    .vi i { font-style: normal; font-size: 11.5px; padding: 2px 7px; border-radius: 6px; background: var(--hover); color: var(--ink-3); }
    .vd { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 10px; padding: 10px 0 4px; }
    .vd p { margin: 0; font-size: 13px; line-height: 1.6; color: var(--ink-2); }
    .kv { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 12.5px; } .kv dt { color: var(--ink-4); } .kv dd { margin: 0; font-weight: 600; color: var(--ink); }
    .cost { padding: 9px 10px; border-radius: 9px; background: var(--warn-soft); font-size: 12.5px; line-height: 1.55; color: var(--ink-2); }
    .cost b { display: block; margin-bottom: 2px; font-size: 11px; color: var(--warn-ink); }`,
  render: (v) => `<div class="vi${v.on ? " on" : ""}"><span class="bd">${v.i}</span><b>${v.name}</b>${v.new ? "<em>新</em>" : v.now ? "<i>现状</i>" : "<span></span>"}
    ${v.on && v.thesis ? `<div class="vd"><p>${v.thesis}</p>${v.parts ? `<dl class="kv">${v.parts.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join("")}</dl>` : ""}${v.cost ? `<div class="cost"><b>代价</b>${v.cost}</div>` : ""}</div>` : ""}</div>`,
};
