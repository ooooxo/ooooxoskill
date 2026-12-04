export default {
  name: "描边", thesis: "胶囊描边，字在框里，更像标签",
  css: `.tag { display: inline-block; padding: 0 var(--sp-2); border: 1px solid var(--accent); border-radius: var(--r-pill); color: var(--accent-ink); font-size: var(--fs-cap); }`,
  render: (p) => `<em class="tag">${p.label}</em>`,
};
