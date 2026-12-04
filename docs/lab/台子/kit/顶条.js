// 顶条：题目（或 lead 换掉）· 用 / 比 · 标注 · agent 回话一行 · 情况 · 明暗 · 键位
export default {
  name: "顶条", src: "skills/dc/stage/engine.js",
  css: `.tb { height: 52px; display: flex; align-items: center; gap: 6px; padding: 0 9px 0 18px; box-sizing: border-box; border-radius: var(--r-md); border: .5px solid var(--chin-edge); background: var(--chin-glass); box-shadow: var(--shadow-float); }
    .br { margin-right: 8px; font-size: 15px; font-weight: 700; color: var(--ink); white-space: nowrap; }
    .sg { display: flex; gap: 2px; padding: 2px; border-radius: 11px; background: var(--hover); }
    .sg b { height: 32px; padding: 0 13px; border-radius: 9px; display: grid; place-items: center; font-size: 13px; font-weight: 500; color: var(--ink-3); white-space: nowrap; }
    .sg b.on { background: var(--accent); color: var(--on-accent); font-weight: 650; }
    .bt { height: 34px; padding: 0 11px; border-radius: 9px; display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--ink-2); white-space: nowrap; }
    .say { flex: 1; min-width: 0; padding: 0 14px; text-align: center; font-size: 13px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`,
  render: (p, kit) => `<div class="tb">${p.lead ?? '<span class="br">buzhou</span>'}<span class="sg"><b class="on">用</b><b>比</b></span><span class="bt">${kit.图标({ k: "pen" })}标注</span>
    <span class="say">${p.say ?? ""}</span>${p.sits?.length > 1 ? `<span class="sg">${p.sits.map((s, i) => `<b class="${i === p.sit ? "on" : ""}">${s}</b>`).join("")}</span>` : ""}
    <span class="bt">${kit.图标({ k: "theme" })}系统</span><span class="bt">${kit.图标({ k: "keys", s: 18 })}</span></div>`,
};
