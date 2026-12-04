// 一条滑块：名字 · 单位；拉过了标「默认 → 现在」；轨上有刻度、默认值的小点、现在值的块
export default {
  name: "滑块", src: "skills/dc/stage/engine.js",
  css: `.kn { display: flex; flex-direction: column; gap: 6px; }
    .kh { display: flex; align-items: baseline; gap: 6px; padding: 0 2px; font-size: 12.5px; color: var(--ink-2); }
    .kh span { flex: 1; } .kh small { font: 500 11px var(--font-mono); color: var(--ink-4); }
    .kh i { font-style: normal; font: 500 11.5px var(--font-mono); color: var(--ink-4); } .kh i b { color: var(--ink); }
    .tr { position: relative; height: 32px; border-radius: 10px; background: var(--hover); }
    .rl { position: absolute; left: 20px; right: 20px; top: 0; bottom: 0; }
    .tk { position: absolute; top: 50%; width: 2px; height: 8px; margin: -4px 0 0 -1px; border-radius: 1px; background: var(--sep-strong); } .tk.on { background: var(--accent); }
    .nt { position: absolute; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 2px; background: var(--ink-3); }
    .cu { position: absolute; top: 50%; translate: -50% -50%; height: 26px; min-width: 40px; padding: 0 8px; box-sizing: border-box; border-radius: 7px; display: grid; place-items: center; font-size: 13px; font-weight: 650; background: var(--accent); color: var(--on-accent); }`,
  render: (p) => {
    const fr = (v) => ((v - p.min) / (p.max - p.min)) * 100, n = Math.round((p.max - p.min) / (p.tick ?? p.step ?? 1));
    return `<div class="kn"><div class="kh"><span>${p.label} <small>${p.unit ?? ""}</small></span>${p.val !== p.def ? `<i>${p.def} → <b>${p.val}</b></i>` : ""}</div>
      <div class="tr"><div class="rl">${Array.from({ length: n + 1 }, (_, i) => `<i class="tk${p.min + (i * (p.max - p.min)) / n <= p.val ? " on" : ""}" style="left:${(i / n) * 100}%"></i>`).join("")}<i class="nt" style="left:${fr(p.def)}%"></i><b class="cu" style="left:${fr(p.val)}%">${p.val}</b></div></div></div>`;
  },
};
