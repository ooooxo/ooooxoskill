export default {
  name: "圆点", thesis: "小圆点加字，最轻",
  css: `.badge { display: inline-flex; align-items: center; gap: var(--sp-1); } .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }`,
  render: (p) => `<span class="badge"><i class="dot"></i><b>${p.label}</b></span>`,
};
