const isThis = (x) => x.new || x.wait || x.edit;
const ctxOf = (p, ui) => { const at = ui.at ?? p.at; return { at, cur: p.pages.find((x) => x.n === at) ?? {}, hot: p.pages.filter(isThis), rest: p.pages.filter((x) => !isThis(x)) }; };
export default {
  name: "最近和搜",
  thesis: "左边上面一座岛：这次的界面 + 最近看过的三个 + 一个搜框（按 / 就能打字），打一两个字就筛出来；不再把全部界面一字排开。下面一座是这个界面的轮次、档、滑块",
  parts: [["这次", "最上"], ["最近", "三个"], ["别的", "搜出来"], ["档 + 滑块", "下面一座岛"]],
  cost: "要知道名字才搜得到；第一次来不知道有哪些界面，得点搜框看全部",
  css: `.lc { width: 330px; flex: none; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
    .pg { flex: none; max-height: 52%; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 2px; }
    .ck2 { flex: 1; min-height: 0; overflow: hidden auto; scrollbar-width: none; padding: 12px 8px; }
    .q { display: flex; align-items: center; gap: 8px; height: 36px; margin: 2px 0 4px; padding: 0 10px; border-radius: 10px; background: var(--hover); }
    .q input { all: unset; flex: 1; min-width: 0; font-size: 13.5px; color: var(--ink); } .q input::placeholder { color: var(--ink-4); }
    .q kbd { padding: 1px 6px; border-radius: 5px; background: var(--hover-2); font: 500 11px var(--font-mono); color: var(--ink-3); }
    .none { padding: 8px 10px; font-size: 12.5px; color: var(--ink-4); }`,
  render: (p, { ui, kit }) => {
    const { at, cur, hot, rest } = ctxOf(p, ui), row = (x) => kit.界面({ ...x, on: x.n === at }), q = (ui.q ?? "").trim();
    const hits = rest.filter((x) => x.n.includes(q));
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <div class="lc"><nav class="isl pg"><label class="q">${kit.图标({ k: "find", s: 15 })}<input data-bind="q" placeholder="找界面（共 ${p.pages.length} 个）" value="${q}"><kbd>/</kbd></label>
        ${q ? (hits.length ? hits.map(row).join("") : `<div class="none">没有叫「${q}」的界面</div>`)
          : `${hot.length ? `<div class="lbl">这次</div>${hot.map(row).join("")}` : ""}<div class="lbl">最近看过</div>${rest.slice(0, 3).map(row).join("")}`}</nav>
        <aside class="isl ck2">${kit.检查器({ ...p, at, cur })}</aside></div>
      <div class="stg">${kit.手机()}</div></div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { go: (p, { ui, el }) => { ui.at = el.dataset.n; ui.q = ""; } },
};
