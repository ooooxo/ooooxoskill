const isThis = (x) => x.new || x.wait || x.edit;
export default {
  name: "钻进去",
  thesis: "左岛默认就钻在一个界面里，和原来的单页台子一样：‹ 返回 · 大字界面名 · 这次的改动 · 轮次 · 档；点 ‹ 退到全部界面，「这次」那几个排最上",
  parts: [["默认", "钻在这次的界面"], ["全部界面", "‹ 退出来看"], ["这次", "界面名下一排标签"], ["滑块", "右边一座岛"]],
  cost: "换界面要先退一层再点进去；钻着的时候看不到别的界面有没有新东西（只有顶条回话提一句）",
  css: `.dr { position: relative; padding: 0; }
    .pane { position: absolute; inset: 0; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px;
      transition: translate var(--t-med) var(--ease-out), opacity var(--t-med) var(--ease-out), visibility var(--t-med) var(--ease-out); }
    .dr.fo .all { translate: -32px 0; opacity: 0; visibility: hidden; }
    .dr:not(.fo) .one { translate: 32px 0; opacity: 0; visibility: hidden; }
    .one { gap: 10px; } .one .why { padding: 0 6px; }
    .fh { display: flex; align-items: center; gap: 6px; }
    .fh > b { flex: 1; min-width: 0; font-size: 19px; font-weight: 750; color: var(--ink); }
    .bk { width: 34px; height: 34px; flex: none; border-radius: 10px; display: grid; place-items: center; color: var(--ink-2); cursor: pointer; }
    .bk:hover { background: var(--hover-2); color: var(--ink); }`,
  render: (p, { ui, kit }) => {
    const at = ui.at ?? p.at, fo = ui.focus ?? true, cur = p.pages.find((x) => x.n === at) ?? {};
    const row = (x) => kit.界面({ ...x, on: x.n === at }), hot = p.pages.filter(isThis), rest = p.pages.filter((x) => !isThis(x));
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl side dr${fo ? " fo" : ""}">
        <div class="pane all">${hot.length ? `<div class="lbl">这次</div>${hot.map(row).join("")}<div class="cut"></div>` : ""}${rest.map(row).join("")}</div>
        <div class="pane one"><div class="fh"><span class="bk" data-act="back">${kit.图标({ k: "back", s: 18 })}</span><b>${at}</b>${kit.轮次({ rounds: p.rounds, round: p.round, fresh: p.fresh })}</div>
          ${kit.这次(cur)}<div class="vl">${p.list.map((v) => kit.档({ ...v, on: v.i === p.pick })).join("")}</div></div>
      </nav><div class="stg">${kit.手机()}</div>${p.params.length ? `<aside class="isl dock">${p.params.map((q) => kit.滑块(q)).join("")}</aside>` : ""}</div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { back: (p, { ui }) => { ui.focus = false; }, go: (p, { ui, el }) => { ui.at = el.dataset.n; ui.focus = true; } },
};
