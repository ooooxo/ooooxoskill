// 台子上的小图标：线性、currentColor
const P = {
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M8 14h8"/>',
  theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
};
export default {
  name: "图标", src: "skills/dc/stage/engine.js",
  render: (p) => `<svg width="${p.s ?? 16}" height="${p.s ?? 16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[p.k]}</svg>`,
};
