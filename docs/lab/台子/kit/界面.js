// 界面清单的一行：名字 · 这次的标记（新几档 / 有人在改 / 标注等回）· 现选的「R轮 · 档」。plain = 不标这次（现状台子）
export default {
  name: "界面", src: "skills/dc/stage/engine.js",
  css: `.pi { display: flex; align-items: center; gap: 7px; min-height: 36px; padding: 0 10px; border-radius: 10px; color: var(--ink-3); cursor: pointer; }
    .pi:hover { background: var(--hover); color: var(--ink); } .pi.on { background: var(--hover-2); color: var(--ink); }
    .pi b { flex: 1; min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pi.on b { font-weight: 700; }
    .pi.sub { margin-left: 14px; box-shadow: inset 1.5px 0 0 var(--hover-2); border-radius: 0 10px 10px 0; }
    .pi em { flex: none; padding: 2px 7px; border-radius: 6px; font-style: normal; font-size: 11.5px; font-weight: 650; }
    .nw { background: var(--accent); color: var(--on-accent); } .ed { background: var(--warn-soft); color: var(--warn-ink); } .wt { background: var(--hover-2); color: var(--ink-2); }
    .tg { flex: none; padding: 2px 7px; border-radius: 6px; font: 600 11.5px/1.3 var(--font-mono); background: var(--hover); color: var(--ink-3); }
    .pi.on .tg { background: var(--accent-soft); color: var(--accent-ink); }`,
  render: (x) => `<div class="pi${x.on ? " on" : ""}${x.d ? " sub" : ""}" data-act="go" data-n="${x.n}"><b>${x.n}</b>${x.plain ? "" : `${x.new ? `<em class="nw">新 ${x.new}</em>` : ""}${x.edit ? `<em class="ed">${x.edit}</em>` : ""}${x.wait ? `<em class="wt">等回 ${x.wait}</em>` : ""}`}${x.tagless ? "" : `<span class="tg">${x.t}</span>`}</div>`,
};
