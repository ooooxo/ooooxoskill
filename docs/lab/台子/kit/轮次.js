// 轮次：钮上写这一轮的全名；不止一轮时 ‹ › 一轮一轮翻、点名字摊开全部轮次。没看过的轮带一颗点
export default {
  name: "轮次", src: "skills/dc/stage/engine.js",
  css: `.rh { flex: 1; display: flex; align-items: center; gap: 4px; min-width: 0; }
    .rh > i { flex: none; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; font-style: normal; color: var(--ink-3); }
    .rn { position: relative; flex: 1; min-width: 0; height: 32px; padding: 0 10px; border-radius: 9px; display: flex; align-items: center; gap: 8px; background: var(--hover); color: var(--ink); }
    .rn b { flex: none; font: 650 12.5px/1 var(--font-mono); } .rn span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; font-weight: 600; }
    .rn svg { flex: none; margin-left: auto; }
    .f::after { content: ""; position: absolute; top: 5px; right: 5px; width: 6px; height: 6px; border-radius: 3px; background: var(--accent); }`,
  render: (p, kit) => {
    const nm = `<b>R${p.round}</b>${p.names?.[p.round] ? `<span>${p.names[p.round]}</span>` : ""}`;
    if (p.rounds.length === 1) return `<div class="rh"><span class="rn">${nm}</span></div>`;
    return `<div class="rh"><i>‹</i><span class="rn${p.fresh?.some((r) => r !== p.round) ? " f" : ""}">${nm}${kit.图标({ k: "down", s: 14 })}</span><i>›</i></div>`;
  },
};
