# 完整稿 · 细验配方（ego-browser）

`dc shot` 已经管了全景（每个主题、用或比、量毛病）。下面是它管不到的：放大看细节、动效逐帧、按下的中途。
每段是一发 `ego-browser nodejs <<'EOF' … EOF`，开头 `const task = await taskSpace('dc-<app>'), page = task.page('p1');`，同一轮同一个名字；做完单独一发 `finish({ keep: [] })`。
**一律走截图模式 `?shot`**：状态只从地址读、只活在内存里——ego 的档案可能就是用户自己的浏览器，用户开着的那页（选档、标注）不受影响。

地址参数：`?shot` · `cmp=<节点>[&r=<轮>]`（比）· `at=<节点>`（从它起步）· `st=<快照>`（走回标注那一步）· `t=dark|light` · `sc=<场景名或序号>` · `pk=<节点>:<档文件>,…`（临时换档）。
页面准备好的信号是 `window.__dcReady`；起不来时 `window.__dcFail` 是原因。画面是 `#dc-stage .host` 的影子里的 `.root`。

## 1. 放大裁切（看 1px 的发丝、凹角、影）

```js
import { writeFileSync } from 'node:fs';
await page.goto('<地址>/docs/lab/<app>/?shot&at=<节点>&t=dark');
await page.waitForFunction(() => window.__dcReady, undefined, { timeout: 15000 });
const r = await page.evaluate(() => { const b = document.querySelector('#dc-stage .host').shadowRoot.querySelector('<选择器>').getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
const s = await page.cdp('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 3 } });   // scale 写在 clip 里面
writeFileSync('/tmp/dc-zoom.png', Buffer.from(s.data, 'base64'));
```

`getBoundingClientRect()` 直接回是 `{}`，拆成普通对象。不开 `captureBeyondViewport`（会把面的底色渲丢）。

## 2. 动效逐帧

后台标签页的 rAF 停着、计时器被节流，**实时录的动画不作数**，只认停在某一毫秒拍出来的帧：

```js
await page.evaluate(() => document.querySelector('#dc-stage .host').shadowRoot.querySelector('<触发的按钮>').click());
for (const ms of [0, 60, 120, 180, 240, 400]) {
  await page.evaluate((ms) => { const sr = document.querySelector('#dc-stage .host').shadowRoot; for (const a of [...sr.getAnimations(), ...document.getAnimations()]) { a.pause(); a.currentTime = ms; } }, ms);
  await page.screenshot({ path: `/tmp/dc-f${ms}.png` });
}
```

转场（推屏、抽屉、弹出）是台子的 WAAPI 动画，档里的 CSS 过渡也在 `getAnimations()` 里，一起停。中间帧也要成立：没有尖刺、没探出屏幕、内容没被盖住。
要量一段交互的规格账（每条过渡的属性、时长、曲线、开始时刻）用 `replica/spec.sh`。动态稿照 MOTION.md 的 `?mt=`。

## 3. 按下 / 悬停的中途

```js
const p = await page.evaluate(() => { const b = document.querySelector('#dc-stage .host').shadowRoot.querySelector('<按钮>').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
await page.mouse.move(p[0], p[1], { label: 'hover the button' }); await page.mouse.down();
await page.screenshot({ path: '/tmp/dc-press.png' });
await page.mouse.up();
```

拖动同理：`mouse.down()` 之后几次 `mouse.move()`，每步拍一张。

## 4. ego 证明不了的

ego 是 Chromium：`backdrop-filter`、`mask`、`filter`、字体渲染在 WebKit / Flutter 里可能不一样，交付时明说「WebKit 未验」。触摸手势（双指、惯性滚动）只能在真机上验。
