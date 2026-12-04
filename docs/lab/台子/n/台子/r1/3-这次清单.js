const isThis = (x) => x.new || x.wait || x.edit;
export default {
  name: "这次清单",
  thesis: "一打开先看这次：每个有改动的界面一张卡（新出几档、谁在改、标注等回、新档的名字），别的界面缩成一片小块；点卡或小块钻进去看档，‹ 回来",
  parts: [["默认", "这次的卡"], ["别的界面", "一片小块"], ["档", "钻进去才看"], ["滑块", "右边一座岛"]],
  cost: "要看档总得多点一下；没改动的时候上面空着，只剩小块",
  css: `.dr { position: relative; padding: 0; }
    .pane { position: absolute; inset: 0; overflow: hidden auto; scrollbar-width: none; padding: 8px; display: flex; flex-direction: column; gap: 8px;
      transition: translate var(--t-med) var(--ease-out), opacity var(--t-med) var(--ease-out), visibility var(--t-med) var(--ease-out); }
    .dr.fo .all { translate: -32px 0; opacity: 0; visibility: hidden; }
    .dr:not(.fo) .one { translate: 32px 0; opacity: 0; visibility: hidden; }
    .cd { padding: 12px; border-radius: 12px; background: var(--hover); display: flex; flex-direction: column; gap: 9px; cursor: pointer; }
    .cd:hover { background: var(--hover-2); }
    .ct { display: flex; align-items: center; gap: 8px; } .ct b { flex: 1; font-size: 16px; font-weight: 700; color: var(--ink); }
    .tg { padding: 2px 7px; border-radius: 6px; font: 600 11.5px/1.3 var(--font-mono); background: var(--hover-2); color: var(--ink-3); }
    .nl { font-size: 12.5px; color: var(--ink-3); }
    .chs { display: flex; flex-wrap: wrap; gap: 6px; padding: 2px; }
    .ch { padding: 7px 11px; border-radius: 9px; background: var(--hover); font-size: 13px; font-weight: 600; color: var(--ink-3); cursor: pointer; }
    .ch:hover { background: var(--hover-2); color: var(--ink); } .ch.on { background: var(--accent-soft); color: var(--accent-ink); }
    .one .why { padding: 0 6px; }
    .fh { display: flex; align-items: center; gap: 6px; } .fh > b { flex: 1; min-width: 0; font-size: 19px; font-weight: 750; color: var(--ink); }
    .bk { width: 34px; height: 34px; flex: none; border-radius: 10px; display: grid; place-items: center; color: var(--ink-2); cursor: pointer; }
    .bk:hover { background: var(--hover-2); color: var(--ink); }`,
  render: (p, { ui, kit }) => {
    const at = ui.at ?? p.at, fo = ui.focus ?? false, cur = p.pages.find((x) => x.n === at) ?? {};
    const hot = p.pages.filter(isThis), rest = p.pages.filter((x) => !isThis(x));
    const card = (x) => `<div class="cd" data-act="go" data-n="${x.n}"><div class="ct"><b>${x.n}</b><span class="tg">${x.t}</span></div>${kit.这次(x)}${x.n === p.at && x.new ? `<div class="nl">${p.list.filter((v) => v.new).map((v) => v.name).join(" · ")}</div>` : ""}</div>`;
    return `<div class="tz">${kit.顶条({ say: p.say, sits: p.sits, sit: p.sit })}<div class="m">
      <nav class="isl side dr${fo ? " fo" : ""}">
        <div class="pane all">${hot.map(card).join("")}${hot.length ? '<div class="lbl">其它</div>' : ""}<div class="chs">${rest.map((x) => `<span class="ch${x.n === at ? " on" : ""}" data-act="go" data-n="${x.n}">${x.n}</span>`).join("")}</div></div>
        <div class="pane one"><div class="fh"><span class="bk" data-act="back">${kit.图标({ k: "back", s: 18 })}</span><b>${at}</b>${kit.轮次({ rounds: p.rounds, round: p.round, fresh: p.fresh })}</div>
          ${kit.这次(cur)}<div class="vl">${p.list.map((v) => kit.档({ ...v, on: v.i === p.pick })).join("")}</div></div>
      </nav><div class="stg">${kit.手机()}</div>${p.params.length ? `<aside class="isl dock">${p.params.map((q) => kit.滑块(q)).join("")}</aside>` : ""}</div>
      <div class="out">${kit.发送({ n: p.notes })}</div></div>`;
  },
  on: { back: (p, { ui }) => { ui.focus = false; }, go: (p, { ui, el }) => { ui.at = el.dataset.n; ui.focus = true; } },
};
