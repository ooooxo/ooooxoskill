const isThis = (x) => x.new || x.wait || x.edit;
const ctxOf = (p, ui) => { const at = ui.at ?? p.at; return { at, cur: p.pages.find((x) => x.n === at) ?? {}, hot: p.pages.filter(isThis), rest: p.pages.filter((x) => !isThis(x)) }; };
export default {
  name: "其余进顶条",
  thesis: "左边一列只留这次要看的：这次的几个界面 + 这个界面的轮次、档、滑块；全部界面收进顶条那颗界面钮，点开一列，别的界面有新东西钮上亮点",
  parts: [["这次", "左边最上"], ["全部界面", "顶条一颗钮"], ["档 + 滑块", "左边往下"]],
  cost: "不是这次的界面平时看不见，要从顶条点开；顶条多一颗钮",
  css: `.lc { width: 264px; flex: none; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; } .lc > .cut { margin: 8px 4px; }
    .crumb { height: 34px; padding: 0 10px 0 12px; margin-right: 10px; border-radius: 9px; display: flex; align-items: center; gap: 7px; background: var(--hover); color: var(--ink); font-size: 14px; font-weight: 650; cursor: pointer; white-space: nowrap; }
    .crumb:hover { background: var(--hover-2); } .crumb small { font-weight: 500; color: var(--ink-4); }
    .mn { position: absolute; left: 92px; top: 68px; z-index: 2; width: 300px; max-height: 560px; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px;
      transform-origin: 60px 0; transition: opacity var(--t-fast) var(--ease-out), scale var(--t-fast) var(--ease-out), visibility var(--t-fast) var(--ease-out); }
    .mn:not(.open) { opacity: 0; scale: .96; visibility: hidden; }
    .out { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; } .bub { max-width: 300px; padding: 9px 13px; font-size: 13px; line-height: 1.5; color: var(--ink-2); }`,
  render: (p, { ui, kit }) => {
    const { at, cur, hot, rest } = ctxOf(p, ui), row = (x) => kit.界面({ ...x, on: x.n === at });
    const lead = `<span class="br">buzhou</span><span class="crumb" data-act="menu">全部界面<small>${p.pages.length}</small>${kit.图标({ k: "down", s: 14 })}</span>`;
    return `<div class="tz">${kit.顶条({ lead, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl lc">${hot.length ? `${hot.map(row).join("")}<div class="cut"></div>` : ""}${hot.some((x) => x.n === at) ? "" : row(cur)}${kit.检查器({ ...p, at, cur, params: [] })}</nav>
      <div class="stg">${kit.手机()}</div>${p.params.length ? `<aside class="isl dock">${p.params.map((q) => kit.滑块(q)).join("")}</aside>` : ""}</div>
      <div class="isl mn${ui.menu ? " open" : ""}">${hot.length ? `<div class="lbl">这次</div>${hot.map(row).join("")}<div class="cut"></div>` : ""}${rest.map(row).join("")}</div>
      <div class="out">${p.say ? `<div class="isl bub">${p.say}</div>` : ""}${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { menu: (p, { ui }) => { ui.menu = !ui.menu; }, go: (p, { ui, el }) => { ui.at = el.dataset.n; ui.menu = false; } },
};
