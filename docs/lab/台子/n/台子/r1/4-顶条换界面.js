const isThis = (x) => x.new || x.wait || x.edit;
export default {
  name: "顶条换界面",
  thesis: "最像原来的单页台子：左岛只放这个界面的轮次和档；界面名挪进顶条当一颗钮，点开列全部界面（这次的在最上），有新东西时钮上亮一颗点",
  parts: [["界面", "顶条一颗钮 · 点开一列"], ["档", "左岛整列"], ["这次", "钮上的点 + 列表最上"], ["滑块", "右边一座岛（原来的位置）"]],
  cost: "别的界面平时看不见，要点开才知道；顶条又多一样东西",
  css: `.crumb { height: 34px; padding: 0 10px 0 12px; margin-right: 10px; border-radius: 9px; display: flex; align-items: center; gap: 7px; background: var(--hover); color: var(--ink); font-size: 15px; font-weight: 700; cursor: pointer; white-space: nowrap; }
    .crumb:hover { background: var(--hover-2); }
    .crumb i { width: 7px; height: 7px; border-radius: 4px; background: var(--accent); }
    .mn { position: absolute; left: 92px; top: 68px; z-index: 2; width: 300px; max-height: 560px; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px;
      transform-origin: 60px 0; transition: opacity var(--t-fast) var(--ease-out), scale var(--t-fast) var(--ease-out), visibility var(--t-fast) var(--ease-out); }
    .mn:not(.open) { opacity: 0; scale: .96; visibility: hidden; }
    .side { gap: 10px; } .hd2 { display: flex; padding: 2px 2px 0 6px; } .side .why { padding: 0 6px; }`,
  render: (p, { ui, kit }) => {
    const at = ui.at ?? p.at, cur = p.pages.find((x) => x.n === at) ?? {};
    const row = (x) => kit.界面({ ...x, on: x.n === at }), hot = p.pages.filter(isThis), rest = p.pages.filter((x) => !isThis(x));
    const lead = `<span class="br">buzhou</span><span class="crumb" data-act="menu">${hot.some((x) => x.n !== at) ? "<i></i>" : ""}${at}${kit.图标({ k: "down", s: 14 })}</span>`;
    return `<div class="tz">${kit.顶条({ lead, say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl side"><div class="hd2">${kit.轮次({ rounds: p.rounds, round: p.round, fresh: p.fresh })}</div>${kit.这次(cur)}
        <div class="vl">${p.list.map((v) => kit.档({ ...v, on: v.i === p.pick })).join("")}</div></nav>
      <div class="stg">${kit.手机()}</div>${p.params.length ? `<aside class="isl dock">${p.params.map((q) => kit.滑块(q)).join("")}</aside>` : ""}</div>
      <div class="isl mn${ui.menu ? " open" : ""}">${hot.length ? `<div class="lbl">这次</div>${hot.map(row).join("")}<div class="cut"></div>` : ""}${rest.map(row).join("")}</div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { menu: (p, { ui }) => { ui.menu = !ui.menu; }, go: (p, { ui, el }) => { ui.at = el.dataset.n; ui.menu = false; } },
};
