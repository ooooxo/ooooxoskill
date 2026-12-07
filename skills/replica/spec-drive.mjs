// spec-drive.mjs — spec.sh 的浏览器那半（replica）：在 ego-browser 里跑（spec.sh 在头上拼一行 const P = {...} 再喂给 `ego-browser nodejs`），不单独跑。
// 干什么：每个交互都重开页面、从同一个起点量——注入 spec-rt.js，点一下，按 P.marks 各拍一张、拍停稳那一张，记账与前后两个状态的零件位置样式，写 spec.json；
//        每个时刻的零件数值表写 <交互>/track.json（和 flutter/film.dart 同形状，fidelity.py diff 用）。
// 需要什么：P = { url, rt, out, dpr, marks, only, pre }；dc 服务在跑。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const RT = readFileSync(P.rt, "utf8");
const task = await taskSpace("dc-spec");
const page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1200, deviceScaleFactor: P.dpr, mobile: false });

async function open() {
  await page.goto(P.url);
  await page.waitForFunction(() => {
    const h = document.querySelector(".host");
    return window.__dcReady && !!h?.shadowRoot?.querySelector(".root") && !h.shadowRoot.getAnimations().some((a) => a.playState === "running" && a.effect.getTiming().iterations !== Infinity);
  }, undefined, { timeout: 20000 });
  await page.evaluate((src) => { (0, eval)(src); }, RT);
  await page.evaluate(() => window.__labSpec.begin());
  for (const id of P.pre) {
    await page.evaluate((id) => window.__labSpec.fire(id), id);
    await page.evaluate(() => window.__labSpec.settle());
  }
}

try {
  await open();
  const all = await page.evaluate(() => window.__labSpec.acts());
  const ids = P.only.length ? P.only : all.map((a) => a.id);
  const out = { url: P.url, dpr: P.dpr, marks: P.marks, pre: P.pre, tile: null, acts: [] };
  for (const id of ids) {
    await open();
    const box = await page.evaluate(() => window.__labSpec.box());
    out.tile = { w: box.width, h: box.height };
    const before = await page.evaluate(() => window.__labSpec.boxes());
    await page.evaluate((id) => window.__labSpec.fire(id), id);
    mkdirSync(`${P.out}/${id}`, { recursive: true });
    const frames = {};
    for (const m of P.marks) {
      await page.evaluate((m) => window.__labSpec.to(m), m);
      frames[m] = await page.evaluate(() => window.__labSpec.track());
      await page.screenshot({ path: `${P.out}/${id}/${String(m).padStart(4, "0")}.png`, clip: box });
    }
    const end = await page.evaluate(() => window.__labSpec.settle());
    frames.end = await page.evaluate(() => window.__labSpec.track());
    writeFileSync(`${P.out}/${id}/track.json`, JSON.stringify({ marks: P.marks, frames }));
    await page.screenshot({ path: `${P.out}/${id}/end.png`, clip: box });
    const after = await page.evaluate(() => window.__labSpec.boxes());
    const rows = await page.evaluate(() => window.__labSpec.rows());
    out.acts.push({ id, label: all.find((a) => a.id === id)?.label ?? id, end, rows, before, after });
    console.log(`${id}：${rows.length} 条过渡，${end}ms 停稳`);
  }
  /* --only 只量了几个：和这个目录里上回量的合并（同 id 换新的），别把整屏的账冲掉 */
  const file = `${P.out}/spec.json`;
  if (P.only.length && existsSync(file)) {
    const old = JSON.parse(readFileSync(file, "utf8"));
    if (old.url === out.url && String(old.marks) === String(out.marks)) out.acts = [...old.acts.filter((a) => !ids.includes(a.id)), ...out.acts];
  }
  writeFileSync(file, JSON.stringify(out, null, 1));
} finally {
  await task.finish({ keep: [] });
}
