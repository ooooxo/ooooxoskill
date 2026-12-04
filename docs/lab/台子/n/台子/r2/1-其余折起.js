const isThis = (x) => x.new || x.wait || x.edit;
const ctxOf = (p, ui) => { const at = ui.at ?? p.at; return { at, cur: p.pages.find((x) => x.n === at) ?? {}, hot: p.pages.filter(isThis), rest: p.pages.filter((x) => !isThis(x)) }; };
export default {
  name: "其余折起",
  thesis: "左边一列管到底：这次的几个界面在最上，其余的折成一行「其余 20 个界面」，点开在原地摊成两列名字；下面紧跟这个界面的轮次、档、滑块",
  parts: [["这次", "最上，带标记"], ["其余", "折成一行，点开两列名字"], ["档 + 滑块", "同一列往下"]],
  cost: "要换到不是这次的界面得多点一下；摊开时下面的档被推下去",
  css: `.lc { width: 330px; flex: none; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; }
    .fold { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 10px; border-radius: 10px; font-size: 13px; color: var(--ink-3); cursor: pointer; }
    .fold:hover { background: var(--hover); color: var(--ink); } .fold span { flex: 1; } .fold svg { transition: rotate var(--t-fast) var(--ease-out); } .fold.open svg { rotate: 180deg; }
    .gx { display: grid; grid-template-rows: 0fr; transition: grid-template-rows var(--t-fast) var(--ease-out); } .gx.open { grid-template-rows: 1fr; }
    .gx > div { min-height: 0; overflow: hidden; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; }
    .nm { padding: 7px 10px; border-radius: 9px; font-size: 13px; color: var(--ink-3); cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nm:hover { background: var(--hover); color: var(--ink); } .nm.on { background: var(--hover-2); color: var(--ink); font-weight: 650; } .nm.sub { color: var(--ink-4); }
    .lc > .cut { margin: 8px 4px; }`,
  render: (p, { ui, kit }) => {
    const { at, cur, hot, rest } = ctxOf(p, ui);
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl lc">${hot.length ? `<div class="lbl">这次</div>${hot.map((x) => kit.界面({ ...x, on: x.n === at })).join("")}` : ""}
        <div class="fold${ui.more ? " open" : ""}" data-act="more"><span>其余 ${rest.length} 个界面</span>${kit.图标({ k: "down", s: 14 })}</div>
        <div class="gx${ui.more ? " open" : ""}"><div>${rest.map((x) => `<span class="nm${x.n === at ? " on" : ""}${x.d ? " sub" : ""}" data-act="go" data-n="${x.n}">${x.d ? "· " : ""}${x.n}</span>`).join("")}</div></div>
        <div class="cut"></div>${kit.检查器({ ...p, at, cur })}</nav>
      <div class="stg">${kit.手机()}</div></div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { more: (p, { ui }) => { ui.more = !ui.more; }, go: (p, { ui, el }) => { ui.at = el.dataset.n; ui.more = false; } },
};
