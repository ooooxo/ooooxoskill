export default {
  name: "现状",
  thesis: "现在的台子：左栏上半列全部界面，下半接着选中界面的轮次和档；这次改了什么不标，没有滑块",
  parts: [["界面", "全列在上面"], ["档", "接在清单下面"], ["这次", "不标"], ["滑块", "没有"]],
  cost: "界面一多，档被挤到最底下；agent 改了哪里得自己找；不能细调",
  render: (p, { ui, kit }) => {
    const at = ui.at ?? p.at;
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl side">${p.pages.map((x) => kit.界面({ ...x, on: x.n === at, plain: true })).join("")}<div class="cut"></div>
        <div class="rr"><b>${at}</b>${kit.轮次({ rounds: p.rounds, round: p.round })}</div>
        <div class="vl">${p.list.map((v) => kit.档({ ...v, new: false, on: v.i === p.pick })).join("")}</div></nav>
      <div class="stg">${kit.手机()}</div></div><div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { go: (p, { ui, el }) => { ui.at = el.dataset.n; } },
};
