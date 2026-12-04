---
name: dc
description: >
  「对照版 / 完整稿」—— whenever the user wants to SEE design options before deciding, or to use a whole
  app prototype end to end. One app = one 完整稿 at docs/lab/<app>/ (in the repo): nodes (a screen, a module,
  a sheet's content), each with its own variants (档, one small file each, ≥5 in a divergent round, 第 0 档 = the
  current state), one URL that walks from the start node through every screen, sheet and popover; any node can be
  compared side by side (比) or swapped in place without losing route or data. Reads the project's real tokens; a
  write-time check blocks raw colors, unknown vars, imports, hand-rolled overlays. The user pins notes (标注) and hits
  发送; the agent parked on `dc wait` wakes, edits the one variant file, replies with `dc say`. Several sessions can
  claim different nodes of one app. Commands: dc tree/read/write/check/shot/wait/say/claim/ship (CLI and MCP dc_*).
  Use it for any 「出几套方案 / 给我 5–10 套设计 / 对照版 / 对比一下几种做法 / A/B / 哪种好看 / 换个样式看看 /
  这个不好看给我几种 / 做个交互稿 / 走一遍完整流程 / 做个原型 / 连起来用用看」 about UI, layout, components,
  motion, color. Also 动态稿 (MOTION.md). Old single-page labs (docs/lab/<topic>.html) are frozen: LEGACY.md.
  Porting a picked variant into the real app (实装 / 复刻 / 还原) is the sibling skill `replica`.
  Not for single-answer fixes and not for data cards (morii-card).
  Triggers: 对照版, 完整稿, 出几套, 5 套, 10 套, 对比方案, 几种样式, A/B, 对照一下, 交互稿, 原型, 完整流程, 标注, compare designs.
---

# dc —— 完整稿

**一个 app 一份完整稿**（`docs/lab/<app>/`，进库，当参考稿）。里面只有一种单位：**节点**（一屏、一个模块、抽屉里那一段），每个节点有自己的几档。
同一份稿有三种看法：**用**（从起点一路点下去）· **比**（一个节点的档 × 样本平铺）· **动**（动态稿，MOTION.md）。你不用选「出哪种稿」。

命令都是 `~/.claude/skills/dc/dc <命令> <项目根> …`（下文简写 `dc`；同名 MCP 工具 `dc_tree` `dc_write` `dc_shot` … 参数一样，`dc_shot` 直接回图）。服务没起命令会自己起。

旧的单页对照页（`docs/lab/<topic>.html`）**冻结**：用户要改旧页就照 `LEGACY.md`，只修不加；新题一律进完整稿。

## ① 开工

1. `dc tree <根> <app>`：节点、每档名字与论点、现选、已实装、谁认领着、排着的标注、有错的文件、**缺的 token 角色**。一屏读完再动手，不去翻文件。
2. 还没有这个 app：`dc new <根> <app> <起点节点> [宽x高]`。
3. 项目没有 token 文件：**你来补**——从真主题（`tokens.dart` / `theme.ts` / `colors.xml` …）抄值写 `docs/lab/tokens.css`，角色名用 `~/.claude/skills/dc/Token.css` 那张表（只抄名字，不抄值），文件头写来源；项目没有的角色**留空**、在文件头列成「未定」，不拿默认值填；只出项目真有的明暗。时长、曲线和颜色同一个来源。
4. 旧页里用户已经选过的档：`dc import <根> <旧页.html> <app> '<界面>=R<轮>·<档>[=><节点>]' … --live` 导成节点的第 0 档（画好以后的样子、静态快照）。要能点就在那档的 `on` 里接上（例：`on: { next: (p, { nav }) => nav.go("首页") }`）。

## ② 设计方法（和旧页一样）

样本怎么挑、档怎么出（≥5 套完整方案、每档一个论点、写代价、第 0 档照现状不画稻草人）、设计纪律：照 `LEGACY.md` 的 ②、③、③¼，同样适用。

- 发散轮（新节点、用户要「几套」）≥5 档：`n/<节点>/r<轮>/<序>-<名>.js`，第 0 档是现状。档之间要**结构上**不同（检查会对结构几乎一样的两档提醒「死板」）。
- 其余小改直接改现选那一档：每次改动服务自动留上一版，页面上**按住 B 看改前**，不必为前后对比另出档。
- 下一轮：同一个节点开 `r<轮+1>/`，上一轮原样留着当判据；在 `node.json` 的 `rounds` 里给这一轮起个名（`{ "2": "桌面再收" }`），台子的轮次钮上写全名。

## ③ 写一档

```
docs/lab/<app>/
  app.json        { name, start: 起点节点, device: { w, h }, themes: ["dark"], tokens: "/docs/lab/tokens.css", target: "flutter"|"web", twins: { 台子件/零件名: 实装组件名 } }
  scenarios.js    export default [{ from: "新用户", data: {…} }, …]   ← app 数据：形状照项目真 schema，值一律造
  kit/<名>.js     项目组件：export default { name, src: "lib/…/button.dart", css, render(p, kit) }
  n/<节点>/node.json   { name, specs: [{ from: "样本名", …参数 }], tile?: { w, h }, src?: 真实源码 }
  n/<节点>/node.css    这个节点各档共用的样式
  n/<节点>/r<轮>/<序>-<名>.js
```

```js
const ROWS = (data) => data.items.map((x) => `<li data-key="${x.id}">${x.title}</li>`).join("");   // 顶上可以有自己的小函数、常量
export default {
  name: "右滑归档", thesis: "一句话论点", cost: "代价", parts: [["动作", "右滑"]],
  css: `:scope { display: flex; flex-direction: column; gap: var(--sp-3); } li { color: var(--ink-2); }`,
  render: (p, { data, ui, nav, use, kit }) => `
    <ul>${ROWS(data)}</ul>
    ${use("输入条", { hint: "说一句" })}
    ${kit.按钮({ text: "完成", attr: 'data-act="done"' })}
    <button data-sheet="筛选">筛选</button>`,
  on: { done: (p, { data, ui, nav, el }) => { data.items = []; nav.toast("清空了"); } },
};
```

- **不许 `import`**，要用的都从参数拿：`data`（app 数据，所有档共用，换档不丢）· `ui`（这个节点自己的界面状态：开合、草稿，换档就丢）· `nav` · `use(节点, 参数)`（把别的节点嵌在这里，它的档各切各的）· `kit.<名>(参数)`（项目组件）。`p` 是调用方给的参数（嵌入时给的、跳转带的、比的时候是样本）。
- 接线属性：`data-go`（推一屏）`data-back` `data-tab`（换底）`data-sheet`（抽屉）`data-pop`（从这颗长出来的弹出层）`data-dialog` `data-close` `data-act="动作"` `data-toggle="键"` `data-bind="键"`（输入框；`data.` 开头写 app 数据，否则写 `ui`）`data-arg='{"id":3}'`（带参数）。
  `nav.go / back / tab / sheet / pop / dialog / close / toast / after(毫秒, 函数)` 在 `on` 里用。动作先找这一档的 `on`，找不到沿嵌入关系往外找。
- 样式写在 `css` / `node.css`，自动圈在这个节点里（`:scope` = 这个节点的根，管不到嵌进来的别的节点；要摆嵌块的位置就给它包一层自己的元素）。
- **只用 token 角色**：颜色、圆角、间距、字号、时长（`--t-*`）、曲线（`--ease-*` `--spring`）都是 `var(--角色)`。没有的角色先补进 token 文件，别在档里写值。
- **浮层不自己写**：抽屉、弹出、对话框、toast、推屏转场、按下回弹都是台子的行为件（有来有回、长相全读 token）。这一题比的就是浮层本身，才写 `own: ["sheet"]` 自己画。
- 要用的计时：`nav.after(毫秒, 函数)`，不写 `setTimeout`（规格账和假时钟量得到）。
- 列表行带 `data-key`，零件用 `data-part` / `data-name` 起名：标注认得更准、replica 拍帧有名字。
- **滑块**（要用户自己细调的数，2–6 条）：`params: [{ key: "gap", label: "间距", min: 8, max: 32, step: 4, def: 16, unit: "px", tick? }]`，样式里写 `var(--p-gap)`。一轮共用的写进 `node.json` 的 `params`，只这一档有的写进档的 `params`。台子在右列画滑块，拉动只改变量、不重画。

## ④ 写入检查

- 直接用 Edit / Write 改文件就行（只写差异最省），改完 **`dc check <根> <app>`**（不给文件 = 整个 app，毫秒级）。也可以 `dc write <根> <app> <文件> < 内容`：先检查，报错不落盘。
- 错（必须改）：语法、`import`、形状不对、任一样本 × 场景渲染抛异常、跳去 / 嵌入不存在的节点、不存在的项目组件、不存在的 `var(--x)`、裸色值、裸时长与裸曲线、自己的计时器、手写浮层。
- 警告（看情况）：目标是 Flutter 时没有便宜做法的 CSS（`backdrop-filter`、`mask`、`mix-blend-mode` …）；同一轮结构几乎一样的档；旧页导进来的快照里的裸值。
- 页面上：有错的档在左栏标红、舞台那一块显示错在哪；别的节点照常能用。

## ⑤ 看：拍了再交

`dc shot <根> <app>`（用：从起点）· `dc shot <根> <app>/<节点> [--r 轮]`（比：档 × 样本拼图）· `--st <快照>`（走回某条标注时的那一步）· `--t dark,light`。
一条命令：开截图模式（不碰用户开着那页的本机存储）、等画完动画停、**量出毛病**（截断、裁掉、出界、按钮字折行、单键独占一行）、整页截，打印图路径和毛病。用 Read 看图；毛病先修再拍。
放大裁切、逐帧拍动效照 `VERIFY.md`。ego 截的是 Chromium：`filter` / `mask` / `backdrop` 这类交付时明说「WebKit 未验」。

## ⑥ 交付、挂着等

1. 第一次：`dc open <根> <app>`（系统浏览器开一次；之后改文件页面自己热换，不再 open）。
2. 挂着等（`run_in_background`，同一时间一个会话只挂一个）：
   ```bash
   ~/.claude/tools/waitfor -p -l dc-wait-<app> -t 等标注 0 -- ~/.claude/skills/dc/dc wait <项目根> <app> [--session <名>]
   ```
   回来的是 `{"关了": …}` = 没人看服务自己关了：别重起、别再挂，说一句「闲置已关，要接着看叫我」。
3. 回复里一张表（节点 · 档 · 一句话），写明第 0 档是现状、哪些已验；最后一句：**标注要改的地方、切到想要的档，点「发送」，我在等。**

用户在页面上：顶条「全部界面」钮拉出全部节点（「这次」有新档 / 有人在改 / 标注等回的排最上，别的顺着连线排、嵌着的缩进），点一个不在屏上的，台子顺着源码里的 `use` / `data-sheet` 这些连线（连项目组件里写的也算）替他走过去，抽屉内容就在它的宿主上拉起；打开页面先落到有新档的那个节点。左栏最上是「这次」的几个节点，下面是选中节点：轮次（钮上写这一轮的全名，`‹ ›` / `R` 翻，点开列全部轮次）· 这一轮的档（数字键、`← →` 切，`↑ ↓` 换节点，新出 / 改过的标「新」）· 滑块；右下是标注和发送 · 顶条切最上面那屏的情况（`node.json` 的 `specs`，`S` 换；所以 specs 要写成这一屏能直接拿去渲染的参数）和明暗（`T`：系统 → 亮 → 暗）· 「比」平铺选中节点这一轮的档 × 情况 · `F` 标注（带号的小水滴落在点的地方，旁边多行框写，Enter 存；发过的变灰变淡，回了就消失）· `⌘⏎` 发送 · 按住 `B` 看改前 · `Esc` 收起最上面一层。所以节点之间的连线要写成 `use("名")`、`data-sheet="名"`、`nav.go("名")` 这种字面量，拼出来的名字台子认不出。

## ⑦ 收到一批之后

**先在后台重新挂上 wait，再动手。** 一批里每条标注：`节点 · 档`（就是要改的文件 `n/<节点>/<档>`）· `话` · `在`（边界：画面 / 抽屉 / 弹出 / 嵌块）· `组件` · `路径`（在那个节点里的位置）· `路线`（当时怎么走到的）· `数据`（和场景比改过的键）· `快照`（`dc shot --st` 用）。
另有 `选档`（每个节点此刻选的哪档）和 `在看`（场景、主题、视图）；拉过滑块还有 `参数`：`{ "<节点>": {键: 值}, "<节点> · <档>": {…} }`——用户定下的值，改进对应 `params` 的 `def`。

1. 按 `节点 · 档` 打开那个文件，按 `路径` 找到元素——不用在大页面里搜。
2. 改 → `dc check` → `dc shot <根> <app> --st <快照>` 看那一步 → 回话：`dc say <根> <app> '一句：做成了什么'`。
3. 标注失位（页面上红钉）= 那个元素被删或改得认不出：用户会重标，你不用猜。

## ⑧ 几个会话一起改

- 每个会话起个名（`--session 名` 或环境变量 `DC_SESSION`），`dc claim <根> <app> <节点…>` 认领：连同它嵌着的子树都归你；`共用` = token、项目组件、场景、app.json，同一时间只给一个会话。
- 标注落在谁的节点就送给谁；没人认领的给没认领任何东西的会话，都没有就排着（页面看得见）。写别人认领的节点会被拒。
- 租约：任何调用都续，15 分钟没动静自己过期；干完 `dc release`。
- 发散轮要并行出档（一档一个文件，互不冲突）就开分身——**先问用户**开几个、各出哪几档。

## ⑨ 实装

- 实装了哪档：`dc ship <根> <app> <节点> <档文件> [提交号]`，记进 `node.json`，`dc tree` 里看得到。
- 批里 `实装: true`、没有标注 = 用户没东西要改了、点了「实装」：照 `选档` 把定下的档实装进真 app（`replica`），做完 `dc ship` 记一笔、`dc say` 回一句，**就收尾：不再挂 wait**。
- 量规格：`replica/spec.sh <根> <app> <节点> <轮> <档序号> [场景]`（按节点取址）；台子行为件和零件名对应到实装组件写在 `app.json` 的 `twins`，`fidelity.py diff … --twins docs/lab/<app>/app.json` 当默认配对。详见 replica。

## ⑩ 收尾

- ego 截图空间：`dc shot` 自己开自己关；你另开的当场 `finish({ keep: [] })`。
- 用户说定稿 / 先这样：停掉挂着的 wait、`dc release`、`~/.claude/skills/dc/lab.sh <根> stop`，一句话交代。

## 反模式

| 反模式 | 为什么错 |
|---|---|
| 在档里写颜色、时长、曲线的值 | token 是唯一来源；实装照 token 走，档里的值就成了第二套 |
| 自己画抽屉 / 遮罩 / toast | 台子的行为件有来有回、读 token、实装有成对组件；自己画的每个都要单独复刻 |
| 为看前后对比另出一档 | 按住 B 就是改前 |
| 每档换的只是字或颜色 | 论点没落到结构上，用户比不出东西（检查会提醒） |
| 改了文件不 `dc check` | 错的档在用户那边是一块红；检查毫秒级 |
| 写 ego 脚本截图、curl 回话 | `dc shot` / `dc say` 一条命令，省下的是你的输出 |
| 在旧单页上加新题 | 旧页冻结；新题进完整稿 |
| 样本里放真实姓名、电话 | 稿进库；形状照真的，值一律造 |
