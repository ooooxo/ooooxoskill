// 舞台上那台手机：只占位，看的是台子怎么排
export default {
  name: "手机", src: "skills/dc/stage/engine.js",
  css: `.ph { width: 305px; height: 660px; box-sizing: border-box; padding: 16px 14px; border-radius: 40px; background: var(--bg-window); box-shadow: 0 0 0 1px var(--sep-strong), var(--shadow-lg); display: flex; flex-direction: column; gap: 10px; }
    .ph .st { display: flex; justify-content: space-between; padding: 2px 10px 8px; font-size: 12px; font-weight: 600; color: var(--ink); }
    .ph .hd { display: flex; gap: 6px; } .ph .hd i { width: 52px; height: 24px; border-radius: 12px; background: var(--panel); } .ph .hd i:first-child { background: var(--panel-hi); }
    .ph .gr { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .ph .gr i { height: 96px; border-radius: 14px; background: var(--panel); } .ph .gr i.wd { grid-column: 1 / -1; height: 64px; }
    .ph .sp { flex: 1; }
    .ph .ln { height: 10px; width: 70%; border-radius: 5px; background: var(--panel-hi); } .ph .ln.s { width: 44%; }
    .ph .bar { display: flex; gap: 8px; align-items: center; } .ph .bar i { width: 36px; height: 36px; border-radius: 18px; background: var(--panel); } .ph .bar b { flex: 1; height: 38px; border-radius: 19px; background: var(--ink); }`,
  render: () => `<div class="ph"><div class="st"><span>9:41</span><span>●●●</span></div><div class="hd"><i></i><i></i></div><div class="gr"><i></i><i></i><i class="wd"></i><i></i><i></i></div><div class="sp"></div><i class="ln"></i><i class="ln s"></i><div class="bar"><i></i><b></b><i></i></div></div>`,
};
