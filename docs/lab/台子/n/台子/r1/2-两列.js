const isThis = (x) => x.new || x.wait || x.edit;
export default {
  name: "两列",
  thesis: "界面一条窄栏、档一整列，并排常开：左边挑界面（这次的在最上），右边就是这个界面的轮次和档，不用来回进出",
  parts: [["界面", "窄栏，只留名字和这次的标签"], ["档", "第二列常开"], ["这次", "两列都标"], ["滑块", "右边一座岛"]],
  cost: "左边占掉近 500 宽，舞台和滑块挤一点；窄栏里界面名太长会截断",
  css: `.rail { width: 196px; flex: none; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; }
    .col { width: 300px; flex: none; overflow: hidden auto; scrollbar-width: none; padding: 12px 8px 8px; display: flex; flex-direction: column; gap: 10px; }
    .fh { display: flex; align-items: center; gap: 8px; padding: 0 2px 0 10px; }
    .fh > b { flex: 1; min-width: 0; font-size: 19px; font-weight: 750; color: var(--ink); }
    .col .why { padding: 0 10px; }`,
  render: (p, { ui, kit }) => {
    const at = ui.at ?? p.at, cur = p.pages.find((x) => x.n === at) ?? {};
    const row = (x) => kit.界面({ ...x, on: x.n === at, tagless: true }), hot = p.pages.filter(isThis), rest = p.pages.filter((x) => !isThis(x));
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl rail">${hot.length ? `<div class="lbl">这次</div>${hot.map(row).join("")}<div class="cut"></div>` : ""}${rest.map(row).join("")}</nav>
      <section class="isl col"><div class="fh"><b>${at}</b>${kit.轮次({ rounds: p.rounds, round: p.round, fresh: p.fresh })}</div>${kit.这次(cur)}
        <div class="vl">${p.list.map((v) => kit.档({ ...v, on: v.i === p.pick })).join("")}</div></section>
      <div class="stg">${kit.手机()}</div>${p.params.length ? `<aside class="isl dock">${p.params.map((q) => kit.滑块(q)).join("")}</aside>` : ""}</div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { go: (p, { ui, el }) => { ui.at = el.dataset.n; } },
};
