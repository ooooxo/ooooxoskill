---
name: replica
description: >
  「复刻」—— port a picked design (a dc 对照版 lab variant, or any running web design) into the real app (Flutter, web, …)
  so it matches frame by frame, motion included. Theory first: a design is a timeline (states + every transition:
  part · property · from → to · start · duration · easing · delay), and its motion has a grammar (how many speeds, which
  properties each governs, enter delays, stagger, hand-offs) that must be understood before porting (PRINCIPLES.md).
  Tools: spec.sh measures the running lab (virtual clock, every transition into a ledger with a speed summary, dense
  filmstrips, per-millisecond part positions), the app side is filmed in `flutter test` on a fake clock (no simulator), fidelity.py diffs both
  position tables and puts lab and app filmstrips side by side at the same milliseconds and scale.
  Use it whenever implementing from a design or when the implementation "doesn't look like the design":
  「实装 / 照对照版做 / 复刻 / 还原设计稿 / 跟设计稿不一样 / 动效对不上 / 动画不对 / 复刻能力差 / 照着做出来」.
  Triggers: 实装, 复刻, 还原, 照设计稿, 跟设计稿不一样, 动效对不上, 动画对不上, port design, match the design, replicate.
---

# replica —— 复刻

**复刻做完的标准：同样本、同一毫秒、同一尺度下，实装和设计逐格一样。**「照着改了」不算做完，自己并排比过才算。**并排页是 agent 自己验收用的，不给用户**（2026-12-01 用户：「以后不用出实装对照给我，只需要让 agent 做好就行」）——不 `open`、不在回话里贴路径，用户要看才给。

一句话流程：**量（spec.sh）→ 懂（读速度总结，写出动效语法）→ 对数据 → 按角色搬 → 同毫秒拍实装 → 并排比（fidelity.py）→ 比到只剩允许的偏差再交。**

| 文件 | 讲什么 |
|---|---|
| **PRINCIPLES.md** | 动画原理：每个过渡回答的五个问题、怎么从账里读出语法、复刻最常见的 9 种走样、对照版没有的情况怎么推、怎么验动效。**动手前必读** |
| **FLUTTER.md** | 落到 Flutter：语法写成一个模块、CSS → Flutter 翻译表、先后放时间轴不放计时器、怎么拍胶片 |
| `spec.sh` · `spec-rt.js` · `spec-drive.mjs` | 量规格 |
| `fidelity.py` | 写规格账（含速度总结）、出并排比 |

## 为什么会走样（2026-11-30 不周办公两轮返工查出来的）

照 ADR 文字或记忆重写；读源码搬（对照版样式按轮叠，grep 一个类名漏掉早一轮的「换屏时旧屏糊 6px、半透明」）；只比停稳截图（差别全在中间几百毫秒）；
截帧不准（截一张要几百毫秒）；平台语义不同（PageView 过半才报、懒建子件丢动画）；拿通用件套（一个零件一种动法）；**没懂这套动效的语法，逐行抄数也抄不出那个感觉**。

## 路径

**⓪ 定范围**：选定的档 × 样本（1–2 条：用户截图那条 + 最容易翻车的）× 交互清单。清单不用自己想：`spec.sh` 不带 `--only` 跑一遍，账里列出这一屏所有能点的。

**① 量**：
```bash
~/.claude/skills/replica/spec.sh <项目根> <topic> <界面> <轮号> <档> [样本] [--only id,…] [--pre id,…] [--marks "…"] [--theme dark|light]
~/.claude/skills/replica/spec.sh <项目根> <app> <节点> <轮号> <档序号> [场景] …   # 完整稿（docs/lab/<app>/）：按节点取址，从这个节点起步
```
- 出 `ledger.md`（开头是**速度总结**，后面每个交互一张过渡表、停稳后零件位置样式）、每个交互一卷胶片（默认 0–320ms 每 40ms、之后 400/480/560/640/720 + 停稳）和同一串时刻的零件数值表（`<交互>/track.json`）、`spec.json`。
- `--pre` 先走到那一步再量：「返回」「收起」这类第二步，或填完表再提交（`bind:键=值` 往输入框填字，键是它的 `data-part` / `name` / `placeholder`）：`--pre "next,bind:email=a@b.c,next,bind:pw=123" --only next`（id 只认此刻点得到的，同名的才带 `~2`；先不带 `--only` 跑一遍看账里的 id）。
- 计时器排出来的后续状态（提交 → 1100ms 后进门）在同一本账里，「开始」列就是第几毫秒起的。
- 输出在 `~/.local/state/dc-lab/spec/<项目>/<topic>/…`，不进仓库。

**② 懂**：先看账里带 **⚠** 的行——关键帧写的值和屏上真画出来的起点 / 终点对不上（2026-11-30 不周办公的对照页里所有位移屏上都只走关键帧的一半：写 120 画 60），**以屏上为准**，别照关键帧抄。再读速度总结，按 PRINCIPLES.md §二 写出这套设计的**动效语法**（几种速度、各管什么、进场晚多少、错开多少、谁接谁），给每种起角色名。
跟语法不合的个别值（一处 680、一条 `.34, 1.25` 的弹簧）先当成对照版自己写散了，问用户，别照抄。语法第一次定下来时写进项目的 ADR。

**③ 对数据**：实装侧用同形状的数据（条数、长短、状态和样本一样）。做不到就挑最接近的，回话里说。

**④ 搬**：照 FLUTTER.md（别的平台同理）：页面只用按角色拼好的件，不写裸时长；同零件不同速度的属性各走各的；同一个东西移过去，不做成交叉淡化；先后放时间轴。代码里一行注释写对照版出处（`对照版 .sgm：底色走「显」、名字宽度走「移」`）。对照版里没有的不加；没有的情况按语法推（PRINCIPLES §四）。

**⑤ 拍**：实装侧同一串毫秒拍同名胶片——Flutter 用 `flutter test` 假时钟（FLUTTER.md §四），不开模拟器；每格同时出零件数值表。

**⑥ 比**：先比数，再看图。
```bash
~/.claude/skills/replica/fidelity.py diff <规格目录>/<交互>/track.json <实装>/track.json [--map 对照版名=实装名,…] [--twins docs/lab/<app>/app.json]
~/.claude/skills/replica/fidelity.py compare <规格目录> <实装胶片目录> --impl-w <逻辑宽> [--map 交互id=胶片前缀,…] [--crop 上:下]
```
每个交互一张 `sheet-<id>.png`（Read 看；`--crop` 只比那一截，时刻密时必用）+ `index.html`（并排 + 叠图滑块）。看三样：起止值、最高点冲过头多少、谁先到谁后到。差了回 ④。

**⑦ 交**：过完关口，回话说做成了什么、和对照版有意不同的地方（豁免了哪些行、为什么）、哪些没验。并排页不 `open`、不给路径。

## 关口（交之前逐条过）

- [ ] 速度总结读过，语法写出来了；实装里没有裸时长（和动效无关的计时器除外）
- [ ] 账上每一行在实装里有对应，或写明豁免
- [ ] 每个交互 `fidelity.py diff` 过线的行都改掉或写明豁免；对照版在动、没配上的零件都配上了
- [ ] 每个交互的每一格并排看过，剩下的只有允许的偏差（字形抗锯齿、安全区整体位移、待机循环相位、真数据文字不同）
- [ ] 停稳后零件位置样式和 `spec.json` 一致（字号、字重、颜色、圆角、间距）
- [ ] 每个交互自己并排看过（并排页不给用户）

## 局限（量不到的，靠人对着规则搬）

- 只认 CSS 过渡、`@keyframes`、`element.animate()`；手写 rAF 的动效（dc 动态稿 `<lab-motion>`）按它自己的时间轴比。
- 脚本里是 `el.click()`：`:active` 按下那一下不触发，照 `.press` 规则搬。
- 打字过程不量（`bind:` 一次填满）；手势拖动不量（按 PRINCIPLES §四 推）。
- 交互稿里嵌着的子界面默认是各自现选那档：量之前按批里的「选档」带 `--use 子界面:轮.档,…`（如 `--use "框下面:2.3,选去哪:1.3"`），量出来的才是用户选的那套。
- 规格从 dc 完整稿量（`?shot&at=<节点>&pk=…`，`.host` 影子里的 `.root`）；能点的按 Vue 挂的事件找（拖动这类手势量不了，靠胶片看）。别的网页设计稿要先包成完整稿的节点，或照 `spec-rt.js` 的做法自己注。
