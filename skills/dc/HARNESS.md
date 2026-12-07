# dc 台子维护（给改 dc 本身的人看，做设计不用读）

决定见仓库根 `docs/adr/0001-dc完整稿.md`、`docs/adr/0002-dc改用Vue.md`。台子的长相不进 `SKILL.md`（ADR 0001 第 15 条）。
Vue 3 + TypeScript，不打包：Node 23.6+ 直接跑 `.ts`（自带去类型）；浏览器拿的是服务编好 / 去过类型的源码，`vue` 和 `dc` 走页面的 import map。

## 文件

| 文件 | 干什么 |
|---|---|
| `lab.sh` | 每项目一个服务：端口、pid、日志、状态目录（`~/.local/state/dc-lab/<名>.d`）、参考图目录 |
| `server/serve.ts` | 服务本体：托管项目目录的静态件、参考图（`/__dc/img` 贴图、`/__dc/fetch` 链接取图）、状态快照 `/__dc/snap`、闲置自关；其余交给 `api.ts` |
| `server/api.ts` | 树、全量（每个文件的版本号、`<dc>` 块、样式原文、连线）、编好的模块 `/__dc/mod`、读写（写前检查、留上一版）、检查、认领租约、按认领分批、`done`、实装记录、事件、页面报上来的错（`/__dc/oops`：叫醒 `wait`、进树，那个文件改过就作废）；盯 app 目录、只推改到的文件；`/__dc/web/*` 发引擎（`.ts` 去类型、`.vue` 编好并导出 `css`） |
| `server/compile.ts` | `.vue` → ES 模块（模板编进渲染函数、TS 去类型）+ `<dc>` 块 + 样式原文；按内容缓存 |
| `server/check.ts` | 写入检查：编译、import 白名单、每个样本 × 场景在 Node 里渲染一遍（`ssr-dc.ts` 顶替 `dc`）、样式规矩、连线；`--deep` 比同一轮的档像不像。`node server/check.ts <根> <app 目录> [文件…]` 单独跑 |
| `web/index.html` · `web/engine.ts` | 引擎页：用 / 比、行为件（推屏、抽屉、弹出、对话框、toast、按下）、每个盒子挂一个 Vue app（`<Node>` `<Kit>`）、热换、按住 B、标注、按连线走到选中的节点、改完自动跳到最新、档里抛的错报给服务（`oops`：只报栈里有档 / 项目组件的，台子自己和浏览器的不报） |
| `web/dc.ts` | 档能 import 的 `dc`：`data` `nav` `useUi` `pt` `defineMotion` |
| `web/model.ts` | 引擎和台子界面共用的响应式状态 `S`、推算（轮次、清单顺序、「这次」、滑块、标注怎么发）、动作表 `act` |
| `web/chrome/*.vue` · `web/chrome/moves.ts` | 台子界面：自己一个影子，只用 `--lab-*`；浮出来的都走 `<Transition name="pop">`（有来有回）；切换的动（分段钮选中块、论点长开收起、左栏换场）在 moves.ts，走 WAAPI |
| `web/core.ts` | 浏览器和 Node 共用：档文件名、`@scope` 圈样式、从源码扫连线 |
| `web/anchor.ts` · `web/lint.ts` · `web/motion.ts` | 标注锚点 · 页面自查（截断、裁掉、出界、折行、单键独占一行）· 动态稿时间轴 |
| `cli.ts`（`dc` 软链）· `mcp.mjs` | 命令行；MCP 是纯 JS 薄壳，每个工具调用跑一次 `dc`（每个会话常驻一个，不载 TS 省一份去类型的 WASM） |
| `Token.css` | 角色名的表；检查据此列「缺的 token 角色」，引擎不补值 |

## 验收（改了台子就跑）

`npm test` = `tsc` 类型检查 + `test/anchor.sh`（锚点 30 次核对落错 0）+ `test/stage.sh`（完整稿 40 多项：检查拦截、认领拒写、走一遍、拖动、抽屉开着换档不丢路线 / 数据 / 草稿、热换不刷新并选中、按住 B、两会话分批、标注带原文 / html、改版后标注不失位、done 清批、新一轮自动跳、场景加键旧数据补上、页面上抛的错叫醒 wait / 进树、改好红框重试）。都要 ego-lite 开着；末行 `PASS`。

## 约定

- 行为件只读 token 角色：缺了就是缺，不兜底。要加一个台子读的角色，同时加进 `Token.css` 和 `check.ts` 的 `HARNESS_ROLES`。
- 档只能 import `vue` 和 `dc`；`dc` 的名字在浏览器（`web/dc.ts`）和检查（`server/ssr-dc.ts`）两边要一致。
- `@scope` 里的普通选择器只管根的后代：节点的根是引擎摆的盒子，项目组件外面包一层 `span.dc-kit`（`display: contents`）。
- 热更新：页面用 Vue 开发版运行时（`__VUE_HMR_RUNTIME__`）。一个档文件一份组件定义（`defs`，按文件登记、vnode key 不带版本）；清单里每个文件给 `cv`（编出来的代码）和 `sv`（脚本那段）：`cv` 没变不载、`sv` 没变 `rerender`、否则 `reload`。所以编译要脚本和模板分开编（`inlineTemplate: false`）。app 目录外的 token 文件也盯（`@tokens`），`web/` 改了推 `reload` 整页刷新。
- 台子动效（照 morii-design MOTION）：台子自己一套 `--lab-t-* / --lab-ease-*`；浮层从触发点长出来、退场 0.7 倍；切换都有动：换档 / 情况 / 场景 / 用比 / 明暗走 View Transition（`engine.ts` 的 `morph`，只截画面交叉淡化、台子照常可点；用 ↔ 比旧的缩回新的长出），分段钮和轮次的选中块滑过去，现选档的论点长开收起，左栏下段（选中节点的档）换节点 / 换轮淡出再淡入；连按时下一下先把上一下就地落下（`flushMorph`），不读旧状态；钉子按号常驻、进出走 WAAPI；agent 改完的地方闪一圈（`flashChanged`）；选中态是「提一层」（`--lab-lift`），强调色只给开着的模式和要处理的数。
- 后台标签页里 rAF 不跑：Vue 的过渡会停在半路。退场中的东西不接点击（`.pop-leave-active`），钉子的摆放走 `nextTick` 不走 rAF。
- 截图模式（`?shot`）不读写本机存储；测试只清自己那个 app 的键。
- 服务端改了要重启（`lab.sh <根> stop` 再起）；`web/` 下的文件每次请求现编，不用重启。
- 内存：服务常驻约 100MB（node 46 + 去类型 22 + Vue 编译器 22），连写几百次也只涨十几 MB。别回到 `import()` 求值检查的档（ES 模块放不掉，每改一次漏一份）；编译缓存有上限，编完清掉 Vue 自己的 `parseCache`；`lab.sh` 起服务带 `--max-semi-space-size=1`（新生代小，RSS 压下 30–100MB，开发服务吞吐低不在乎）。
