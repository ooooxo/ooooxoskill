---
name: dc
description: >
  「对照版 / 完整稿」—— whenever the user wants to SEE design options before deciding, or to use a whole
  app prototype end to end. One app = one 完整稿 at docs/lab/<app>/ (in the repo): nodes (a screen, a module,
  a sheet's content), each with its own variants (档 = one Vue single-file component with TypeScript, ≥5 in a
  divergent round, 第 0 档 = the current state; a node with one variant is just a screen), one URL that walks from the start node through every screen, sheet
  and popover; any node can be compared side by side (比) or swapped in place without losing route or data. Every
  interaction works (click, drag, swipe, long-press, input, keyboard). Reads the project's real tokens; a write-time
  check blocks raw colors, unknown vars, imports, hand-rolled overlays. The user pins notes (标注) and hits 发送; the
  agent parked on `dc wait` wakes, opens a new round on each noted node (variant 1 = the note applied to the picked one,
  the rest = other takes on that suggestion; only plain fixes edit in place), then `dc done` (no reply text). Several sessions can
  claim different nodes of one app. Commands: dc tree/read/write/check/shot/wait/done/claim/ship (CLI and MCP dc_*).
  Use it for any 「出几套方案 / 给我 5–10 套设计 / 对照版 / 对比一下几种做法 / A/B / 哪种好看 / 换个样式看看 /
  这个不好看给我几种 / 做个交互稿 / 走一遍完整流程 / 做个原型 / 连起来用用看」 about UI, layout, components,
  motion, color. Also 动态稿 (MOTION.md). Porting a picked variant into the real app (实装 / 复刻 / 还原) is the
  sibling skill `replica`. Not for single-answer fixes and not for data cards (morii-card).
  Triggers: 对照版, 完整稿, 出几套, 5 套, 10 套, 对比方案, 几种样式, A/B, 对照一下, 交互稿, 原型, 完整流程, 标注, compare designs.
---

# dc —— 完整稿

**一个 app 一份完整稿**（`docs/lab/<app>/`，进库，当参考稿）。里面只有一种单位：**节点**（一屏、一个模块、抽屉里那一段），每个节点有自己的几档，一档一个 `.vue` 文件。
同一份稿有三种看法：**用**（从起点一路点下去）· **比**（一个节点这一轮的档 × 样本平铺）· **动**（动态稿，MOTION.md）。

命令都是 `~/.claude/skills/dc/dc <命令> <项目根> …`（下文简写 `dc`；同名 MCP 工具 `dc_tree` `dc_write` `dc_shot` `dc_done` … 参数一样，`dc_shot` 直接回图）。服务没起命令会自己起。

## ① 开工

1. `dc tree <根> <app>`：节点、每档名字与论点、现选、已实装、谁认领着、排着的标注、有错的文件、页面上抛的错、**缺的 token 角色**。一屏读完再动手。
2. 还没有这个 app：`dc new <根> <app> <起点节点> [宽x高]`。
3. 项目没有 token 文件：**你来补**——从真主题（`tokens.dart` / `theme.ts` / `colors.xml` …）抄值写 `docs/lab/tokens.css`，角色名用 `~/.claude/skills/dc/Token.css` 那张表（只抄名字，不抄值），文件头写来源；项目没有的角色**留空**、在文件头列成「未定」，不拿默认值填；只出项目真有的明暗。
4. 动手前问清（能从代码查到的去查，不问；一次一个问题，附推荐答案）：**比的是什么维度**（哪些可以变、哪些已定不许动）· **痛点原话**（用户圈出来的那几处就是验收标准）· 样本从哪来。

## ② 设计方法

**样本**（`scenarios.ts` 是整个 app 的数据处境，`node.json` 的 `specs` 是这一屏的参数处境）：
- 字段、动作、状态照项目真 schema 抄，值一律造（稿进库：不放真实姓名、电话）。用户截图里那一条必须在。
- 按**真实展示场景**挑这一题最容易翻车的 ≥3 种：首次 / 空 · 日常 · 重度（多、长、满、字超长）· 异常（出错、断网、没权限、过期）· 过程中（加载、提交中、做了一半回来）。`from` 写场景名（「新用户」「断网」），不写「稀 / 中 / 满」。
- 一条样本暴露不了某个毛病，就补一条能暴露它的，别调参数假装。

**档**：
- 发散轮（新节点、用户要「几套」）**≥5 档（不含现状），建议 6–8**；第 0 档是**现状**，照现行代码抄（类名、间距、墨阶照搬），不画成稻草人。
- 不比的屏（外壳、宿主、已定的）只写第 0 档；台子把只有一档的节点当一屏，不列档。
- **每档是一套完整方案**，所有样本、所有部位画全；在 `<dc>` 里写一句**论点**（它相信什么）、一排**零件**（`parts`）、一行**代价**（它牺牲了什么；写不出代价 = 没想透）。
- **每档都要有崭新的区别，主要拉开玩法，其次结构**：玩法 = 交互模型本身（就地展开还是推一层、点按还是滑 / 拖、单条还是批量、先选后做还是先做后撤销、常驻还是按需长出来）；结构 = 怎么分组、主角是谁、几栏、什么先看见；token 级（换视觉语言）少用，只有用户点名比风格时，在那一档自己的 `<style>` 里给 `:scope` 重取角色值，不改项目 token 文件。两档说不出「是两种不同的想法」就合成一档、再想一个。
- **收敛轮**：用户的标注就是方向。标注落在哪个节点，就给它开新一轮（`r<轮+1>/`）：底子是 `选档` 里那档，第 1 档照标注原话改，其余档在这条建议上各走一种做法（≥4 档，不含现状）；上一轮原样留着当判据，不在原档上改。只一档的屏也一样，标注一来就开第二轮出对照。
- 只有**纠错**就地改现选那档、不开轮：错字、数据不对、点了没反应、页面报错、明显的 bug（服务留上一版，页面按住 B 看改前）。拿不准算不算纠错，就开新一轮。
- **每档带完整 motion**：入场、状态切换（展开、选中、加载、成功 / 失败）、按下反馈、退场，**全部有来有回**（怎么出来就怎么回去）。时长、曲线取 token。
- 一屏里两块各自独立、都要重画的部位 → **拆成两个节点**分开比（父节点里 `<Node n="子块">` 嵌它，各切各的档）；比一个子组件也是新开一个节点嵌进去，不往父节点里加一轮。
- 用户否过的方向可以放一档当对照，代价里写明「否过」。每定下一条，写进项目的 CONTEXT.md 或 ADR。

**纪律（每档都过）**：
1. 先排重要度再排版：主角 · 支撑 · 附注三级，各一组「字号 + 字重 + 墨阶」，一屏只有一个最重的；附注靠降墨阶退后，不靠缩小。
2. 元素的生成逻辑说得出来：同类同长相、同对齐线；组内间距明显小于组间（约 1.5–2 倍）。说不出为什么在这儿的，挪或删。
3. 用满空间、留白为分组：不许单颗按钮独占一行；短内容不撑满整宽；首屏给主角。
4. 控件分主次：一屏一颗主键，危险动作不挨着主动作。

## ③ 写一档

```
docs/lab/<app>/
  app.json        { name, start: 起点节点, device: { w, h }, themes: ["dark","light"], tokens: "/docs/lab/tokens.css", target: "flutter"|"web", twins: { 台子件/零件名: 实装组件名 } }
  scenarios.ts    export default [{ from: "新用户", data: {…} }, …]
  kit/<名>.vue    项目组件（<dc>{ "src": "lib/…/button.dart" }</dc>，要 props 就 defineProps）
  n/<节点>/node.json   { name, specs: [{ from: "样本名", …这一屏的 props }], params?: 滑块, tile?: { w, h }, src?: 真实源码 }
  n/<节点>/node.css    这个节点各档共用的样式
  n/<节点>/r<轮>/<序>-<名>.vue     序 0 = 现状，新方案从 1 起
```

```vue
<dc>{ "name": "右滑归档", "thesis": "一句话论点", "cost": "代价", "parts": [["动作", "右滑"]] }</dc>
<script setup lang="ts">
import { ref } from "vue";
import { data, nav, pt, useUi } from "dc";
const props = defineProps<{ filter?: string }>();          // 样本 specs、跳转带的、<Node> 上写的都从这里进
const ui = useUi({ draft: "", open: false });               // 节点的界面状态：热换不丢，换档 / 换情况重来
const drag = ref<{ id: string; x0: number; dx: number } | null>(null);   // 只这一刻的状态用 ref
const down = (e: PointerEvent, id: string) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); drag.value = { id, x0: pt(e).x, dx: 0 }; };
const move = (e: PointerEvent) => { if (drag.value) drag.value.dx = Math.max(0, pt(e).x - drag.value.x0); };
const up = () => { const d = drag.value; if (d && d.dx > 120) data.items = data.items.filter((x: { id: string }) => x.id !== d.id); drag.value = null; };
</script>
<template>
  <ul>
    <li v-for="x in data.items" :key="x.id" data-part="行" :style="{ translate: (drag?.id === x.id ? drag.dx : 0) + 'px 0' }"
      @pointerdown="down($event, x.id)" @pointermove="move" @pointerup="up">{{ x.title }}</li>
  </ul>
  <Node n="输入条" hint="说一句" />
  <Kit n="按钮" text="完成" @click="nav.toast('清空了')" />
  <button @click="nav.sheet('筛选')">筛选</button>
</template>
<style>
:scope { display: flex; flex-direction: column; gap: var(--sp-3); }
li { color: var(--ink-2); touch-action: none; transition: translate var(--t-fast) var(--ease-out); }
</style>
```

- **热更新**：只改样式，组件不重建；只改模板，原地换渲染、组件里的 `ref` 都在；改了脚本才重建，这时只有 `useUi` 的状态留得住——跨改动要留的界面状态（展开、草稿、选中）放 `useUi`。
- **只 import `vue` 和 `dc`**。`dc` 给：`data`（app 数据，所有节点共用，换档不丢）· `nav` · `useUi(初值)` · `pt(事件, 元素?)`（指针换成设计像素：台子会缩放画面，拖动、手势一律用它算位移）· `defineMotion`。只写 `<template>` 的档也能直接用 `data`、`nav`。
- **什么操作都能做**：点、拖、滑、长按、滚、双指、键盘、输入、`v-model`，用 Vue 的事件和状态照常写；手势跟手可以用 `requestAnimationFrame`。延时（模拟加载、对方回复）用 `nav.after(毫秒, 函数)`，replica 的规格账量得到。
- `nav.go(节点, props?)` 推一屏 · `back()` · `tab(节点)` 换底 · `sheet(节点)` 抽屉 · `dialog(节点)` · `pop(节点, $event)` 从这颗长出来的弹出层 · `close()` · `toast(字)`。
  `<Node n="名" …props>` 把别的节点嵌在这里（它的档各切各的）· `<Kit n="名" …>` 项目组件。**节点名写字面量**：台子和检查靠扫源码认连线。
- 样式写在 `<style>` / `node.css`，自动圈在这个节点里（`:scope` = 这个节点的根盒子，管不到嵌进来的别的节点）。**只用 token 角色**：颜色、圆角、间距、字号、时长（`--t-*`）、曲线（`--ease-*` `--spring`）都是 `var(--角色)`，没有的先补进 token 文件。
- **浮层不自己写**：抽屉、弹出、对话框、toast、推屏转场、按下回弹都是台子的行为件（有来有回、长相全读 token、实装有成对组件）。这一题比的就是浮层本身，才在 `<dc>` 里写 `"own": ["sheet"]` 自己画。
- 列表行写 `:key`，零件用 `data-part` / `data-name` 起名：标注认得更准、replica 拍帧有名字。
- **滑块**（要用户自己细调的数，2–6 条）：`"params": [{ "key": "gap", "label": "间距", "min": 8, "max": 32, "step": 4, "def": 16, "unit": "px" }]`，样式里写 `var(--p-gap)`。各档共用的写进 `node.json`，只这一档有的写进 `<dc>`。
- TS 只用能直接擦掉的写法（类型标注、`as`、泛型）；`enum`、`namespace`、参数属性不行。

## ④ 写入检查（服务自己跑，你不用每次跑）

- 用 Edit / Write 直接改文件，或 `dc write <根> <app> <文件> < 内容`（报错不落盘）。服务盯着文件，一落盘就检查、页面热换；**有错的档在页面上那一块显示错在哪、左栏标红，`dc tree` 里列「有错」**。
- **错会自己找上门**：`dc tree`、`dc wait` 都先把整个 app 查一遍（几秒），用 Write / 脚本直接落盘的档也查得到；`wait` 一挂上有错就不挂、立刻回 `{"有错": {文件: [错…]}}`，挂着时新落盘的档查出错也立刻叫醒。收到「有错」= 自己写坏的，**先改掉再挂**（还有错会马上又回来），别让用户先在页面上看见红字。
- **页面上跑出来的错也会找上门**：检查只在服务端把每个样本 × 场景画初始那一下，点到某个状态才抛的、事件处理和 `nav.after` 里抛的、用户页面留着的数据下才抛的，它查不到。开着的页面（用户那页、你 `?shot` 开的都算）把这些报给服务：挂着的 `wait` 立刻回 `{"有错": {文件: ["页面上抛了（在哪，路线，场景）：原话"]}}`，没挂着就留到下一次 `wait`，`dc tree` 末尾也列。照「路线」「场景」走到那一步复现（`?shot` 页），改那个文件；一落盘页面上的红框自己重试，还抛会再报。
- **往 `scenarios.ts` 加键**：页面留着的是用户点出来的旧数据，重载后只补上顶层没有的新键，已有的键原样不动。给已有的条目加字段（旧的那几条没有）补不了：档里读新字段时兼容没有它的旧条目。
- 错：编不过、import 了别的、任一样本 × 场景渲染抛异常、没有的节点 / 项目组件 / 组件、没有的 `var(--x)`、裸色值、裸时长与裸曲线、手写浮层。警告：Flutter 没有便宜做法的 CSS、没写论点、`setTimeout`。
- **`dc check <根> <app> --deep 1` 只在一轮发散档写完时跑一次**：它再比同一轮的档结构像不像（「死板」）。平时不跑。

## ⑤ 看：新东西拍一次

`dc shot <根> <app>`（用：从起点）· `dc shot <根> <app>/<节点> [--r 轮]`（比：档 × 样本拼图）· `--st <快照>`（走回某条标注那一步）· `--t dark,light`。
一条命令：截图模式（不碰用户开着那页的本机存储）、等画完、**量毛病**（截断、裁掉、出界、按钮字折行、单键独占一行）、整页截。用 Read 看图，毛病先修。
**只在新节点、新一轮发散档写完时拍**；回标注时不拍（用户就在看），除非改的地方你没把握。放大裁切、逐帧动效照 `VERIFY.md`。

## ⑥ 交付、挂着等

1. 第一次：`dc open <根> <app>`（之后改文件页面自己热换，不再 open）。
2. 挂着等（`run_in_background`，同一时间一个会话只挂一个）：
   ```bash
   ~/.claude/tools/waitfor -p -l dc-wait-<app> -t 等标注 0 -- ~/.claude/skills/dc/dc wait <项目根> <app> [--session <名>]
   ```
   回来的是 `{"关了": …}` = 没人看服务自己关了：别重起、别再挂。回来的是 `{"有错": …}` = 档写坏了，或者页面上跑着抛了（「页面上抛了」开头）：照着改，改完再挂。
3. 终端里一张表（节点 · 档 · 一句论点），写明第 0 档是现状；最后一句：标注要改的地方、切到想要的档，点「发送」（⌘⏎），我在等。

用户在页面上：顶条「全部界面」拉出全部节点（「这次」有改动的排最上，别的顺着连线排、嵌着的缩进），点一个不在屏上的，台子顺着连线替他走过去。左栏一座岛切两段：上段「这次」（最近一小时改过档、有新档、有标注、有人在改的界面；按文件时间算，换标签页、服务重起都一样），最多六行、自己滚，只看不改时行不进不出、只挪选中，此刻屏上的界面行首一个点，别的界面从顶条「全部界面」找；下段是选中界面的名字 · 轮次（`R1 R2 …`，默认最新一轮，`E` 翻）· 这一轮的档（数字键、`← →`；`↑ ↓` 换节点），自己滚。你一改完，页面自动选中那个节点、换上改的那档；开了新一轮就换上新一轮第一档；一打开页面就落在最近改的那个节点、那一档（新方案先于现状）。右上滑块（`I` 收起）· 右下标注列表（点一条走回那屏、就地打开接着改）和发送 · 顶条情况（`S`）、场景、明暗（`T`）· `C` 用 / 比 · `F` 标注（可贴图、贴链接取图；点钉子接着改或删）· `⌘⏎` 发送 · 按住 `B` 看改前 · `R` 刷新 · `⌘Z` / `⇧⌘Z` 撤回换档和滑块 · `Esc` 收起 / 返回。

## ⑦ 收到一批之后：快

**先在后台重新挂上 wait，再动手。** 一条标注：
`文件`（就是要改的 `n/<节点>/r<轮>/<序>-<名>.vue`）· `档`（`R2 · 3 卡片`）· `话` · `原文`（点的那个元素的字）· `那一行`（它所在那一行 / 那一组的字，分得清是哪一行的「删除」）· `html`（那个元素的样子，≤320 字）· `组件` · `在`（边界：画面 / 抽屉 / 弹出 / 嵌块）· `路径` · `路线` · `数据`（和场景比改过的键与值）· `图` / `视频` / `链接`（参考：有就先用 Read 看图）· `快照`。
另有 `选档`（每个节点此刻选的哪档，就是用户的挑选）、`在看`；拉过滑块有 `参数`——用户定下的值，改进对应 `params` 的 `def`。

1. 按节点归拢这批标注，**每个节点开一轮新的**（见 ⑤「收敛轮」）：读 `文件`（`选档` 那档），用 `原文` + `html` + `路径` 找到元素；新一轮第 1 档照话改，其余档在这条建议上各走一种做法。一个节点几条标注合进同一轮。只有纠错的就地改。标注没提的部位不动，想到的别的事记下来，攒到最后一起问。
2. 改完 → **`dc done <根> <app>`**。不回话、不写总结（用户不看）；页面上那批标注自己消失（页面以服务为准对账，关着时 done 的也会消）。`--session` 用了什么名，`done` 也带同一个；忘了 done，下一次 `wait` 也算这批改完了。不跑 check（服务查过了，`dc write` 报错就照改）、不截图。
3. 标注失位（页面上虚线钉）= 那个元素被删或改得认不出：用户会重标，你不猜。
4. **`实装: true`、没有标注** = 用户点了「实装」，定了：照 `选档` 实装（`replica`），做完 `dc ship` 记一笔，**收尾，不再挂 wait**。

## ⑧ 几个会话一起改

- 每个会话起个名（`--session 名` 或 `DC_SESSION`），`dc claim <根> <app> <节点…>`：连同它嵌着的子树都归你；`共用` = token、项目组件、场景、app.json。
- 标注落在谁的节点就送给谁；没人认领的给没认领任何东西的会话，都没有就排着。写别人认领的节点被拒。租约 15 分钟没动静过期；干完 `dc release`。
- 发散轮要并行出档就开分身——**先问用户**开几个、各出哪几档。

## ⑨ 实装

- `dc ship <根> <app> <节点> <档文件> [提交号]`：记进 `node.json`，`dc tree` 看得到。
- 量规格：`replica/spec.sh <根> <app> <节点> <轮> <档序号> [场景]`；台子行为件、零件名对应到实装组件写在 `app.json` 的 `twins`。详见 replica。

## ⑩ 收尾

- ego 截图空间：`dc shot` 自己开自己关；你另开的当场 `finish({ keep: [] })`。截图一律走 `?shot`，不往用户浏览器的本机存储写东西。
- 用户说定稿 / 先这样：停掉挂着的 wait、`dc release`、`~/.claude/skills/dc/lab.sh <根> stop`，一句话交代。

## 反模式

| 反模式 | 为什么错 |
|---|---|
| 用文字描述 N 套方案让用户选 | 用户只能凭想象判，判完还要再做一遍 |
| 第 0 档画成稻草人 / 每档只差间距颜色 | 对照失去意义；拉开的是玩法和结构 |
| 档与档同时变好几样、两块独立部位捆在一档 | 判不出是哪一样好；一个部位一个节点 |
| 在档里写颜色、时长、曲线的值 | token 是唯一来源；档里的值就成了第二套 |
| 自己画抽屉 / 遮罩 / toast | 台子的行为件有来有回、读 token、实装有成对组件 |
| 跟用户说「dc 不支持拖动 / 手势」 | 什么操作都能写：事件照常绑，位移用 `pt()` 换算 |
| 拖动直接用 `clientX` 差算位移 | 画面被缩放过，差出来的是屏幕像素；用 `pt(e)` |
| 回标注时写一段回话、总结、每批都 check + shot | 用户不看回话，节奏被拖慢；改完 `dc done` 就走 |
| 取到一批先改完再挂 wait | 补充的标注排着等你，对着旧版 |
| 回标注时在原档上改（纠错之外） | 用户要的是在建议上再出一组对照，上一轮留着当判据 |
| 为看前后对比另出一档 | 按住 B 就是改前；要对照就开新一轮 |
| 节点名拼出来（`nav.go(name)`） | 台子和检查认不出连线；写字面量 |
| 收到没标注的一批还追问 / 再开一轮 | 没有意见 = 定了，按选档实装 |
| 测试往用户浏览器的存储里写状态 | ego 就是用户自己的浏览器；截图走 `?shot` |
