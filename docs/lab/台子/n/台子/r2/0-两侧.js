const isThis = (x) => x.new || x.wait || x.edit;
export default {
  name: "两侧（上轮挑的）",
  thesis: "左边管「看哪儿」：全部界面（这次的在最上）；右边管「怎么改」：这个界面的轮次、档、滑块一整列；手机夹在中间",
  parts: [["界面", "左岛常开"], ["档 + 滑块", "右岛一整列"], ["这次", "两边都标"]],
  cost: "眼睛要在左右两边来回；发送钮得让开右岛",
  css: `.side { width: 244px; }
    .ins { width: 330px; flex: none; margin-bottom: 64px; overflow: hidden auto; scrollbar-width: none; padding: 12px 8px 12px; display: flex; flex-direction: column; gap: 10px; }
    .fh { display: flex; align-items: center; gap: 8px; padding: 0 2px 0 10px; } .fh > b { flex: 1; min-width: 0; font-size: 19px; font-weight: 750; color: var(--ink); }
    .ins .why { padding: 0 10px; } .kns { display: flex; flex-direction: column; gap: 16px; padding: 4px 6px; }`,
  render: (p, { ui, kit }) => {
    const at = ui.at ?? p.at, cur = p.pages.find((x) => x.n === at) ?? {};
    const row = (x) => kit.界面({ ...x, on: x.n === at }), hot = p.pages.filter(isThis), rest = p.pages.filter((x) => !isThis(x));
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl side">${hot.length ? `<div class="lbl">这次</div>${hot.map(row).join("")}<div class="cut"></div>` : ""}${rest.map(row).join("")}</nav>
      <div class="stg">${kit.手机()}</div>
      <aside class="isl ins"><div class="fh"><b>${at}</b>${kit.轮次({ rounds: p.rounds, round: p.round, fresh: p.fresh })}</div>${kit.这次(cur)}
        <div class="vl">${p.list.map((v) => kit.档({ ...v, on: v.i === p.pick })).join("")}</div>
        ${p.params.length ? `<div class="cut"></div><div class="kns">${p.params.map((q) => kit.滑块(q)).join("")}</div>` : ""}</aside></div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { go: (p, { ui, el }) => { ui.at = el.dataset.n; } },
};
