// 这次在这个界面上要看的：agent 新出了几档、谁在改、你的标注等它回
export default {
  name: "这次", src: "skills/dc/stage/engine.js",
  css: `.why { display: flex; flex-wrap: wrap; gap: 6px; }
    .why em { font-style: normal; padding: 4px 9px; border-radius: 7px; font-size: 12.5px; font-weight: 650; }
    .why .nw { background: var(--accent); color: var(--on-accent); } .why .ed { background: var(--warn-soft); color: var(--warn-ink); } .why .wt { background: var(--hover-2); color: var(--ink-2); }`,
  render: (x) => (x.new || x.edit || x.wait ? `<div class="why">${x.new ? `<em class="nw">R${x.r ?? 2} 新出 ${x.new} 档</em>` : ""}${x.edit ? `<em class="ed">${x.edit}</em>` : ""}${x.wait ? `<em class="wt">${x.wait} 条标注等回</em>` : ""}</div>` : ""),
};
