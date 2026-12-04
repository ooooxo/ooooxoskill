const isThis = (x) => x.new || x.wait || x.edit;
const ctxOf = (p, ui) => { const at = ui.at ?? p.at; return { at, cur: p.pages.find((x) => x.n === at) ?? {}, hot: p.pages.filter(isThis), rest: p.pages.filter((x) => !isThis(x)) }; };
export default {
  name: "其余小块",
  thesis: "左边两座岛：上面是界面——这次的一行一行带标记，其余的缩成一片名字小块（不标轮次档位），二十几个也就五六行；下面一座是这个界面的轮次、档、滑块",
  parts: [["这次", "整行，带标记"], ["其余", "一片小块"], ["档 + 滑块", "下面一座岛"]],
  cost: "小块里看不到每个界面现选第几档；名字长的小块会很宽",
  css: `.lc { width: 330px; flex: none; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
    .pg { flex: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; }
    .ck2 { flex: 1; min-height: 0; overflow: hidden auto; scrollbar-width: none; padding: 12px 8px; }
    .bl { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px 2px 2px; }
    .nm { padding: 5px 9px; border-radius: 8px; background: var(--hover); font-size: 12.5px; color: var(--ink-2); cursor: pointer; white-space: nowrap; }
    .nm:hover { background: var(--hover-2); color: var(--ink); } .nm.on { background: var(--accent); color: var(--on-accent); font-weight: 650; } .nm.sub { color: var(--ink-4); }`,
  render: (p, { ui, kit }) => {
    const { at, cur, hot, rest } = ctxOf(p, ui);
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <div class="lc"><nav class="isl pg">${hot.length ? `<div class="lbl">这次</div>${hot.map((x) => kit.界面({ ...x, on: x.n === at })).join("")}<div class="cut"></div>` : ""}
        <div class="bl">${rest.map((x) => `<span class="nm${x.n === at ? " on" : ""}${x.d ? " sub" : ""}" data-act="go" data-n="${x.n}">${x.n}</span>`).join("")}</div></nav>
        <aside class="isl ck2">${kit.检查器({ ...p, at, cur })}</aside></div>
      <div class="stg">${kit.手机()}</div></div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { go: (p, { ui, el }) => { ui.at = el.dataset.n; } },
};
