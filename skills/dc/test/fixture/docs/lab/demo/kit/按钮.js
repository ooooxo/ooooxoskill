export default {
  name: "按钮", src: "lib/ui/button.dart",
  css: `.b { display: inline-flex; align-items: center; justify-content: center; height: var(--h-md); padding: 0 var(--sp-4); border: 0; border-radius: var(--r-pill); background: var(--accent); color: var(--on-accent); font: inherit; font-weight: var(--weight-strong); }`,
  render: (p) => `<button class="b" ${p.attr ?? ""}>${p.text}</button>`,
};
