# 0002 dc 的档改成 Vue 单文件组件（TypeScript），台子一起用 Vue 重写，旧单页对照版退场

状态：定稿（2026-12-06）。验收：`skills/dc/test/anchor.sh` 30 次核对落错 0；`skills/dc/test/stage.sh` 全过；`tsc` 无错；`replica/spec.sh` 在演示 app 上量出 4 个交互（含拖动的滑钮）。

## 为什么

- 用户的技术栈是 TS / Vue。旧档是「返回 HTML 字符串的 render + `data-act` 接线 + `on` 表」，交互只能走台子认得的几种属性：拖动、手势、长按这类写不出来，agent 会跟用户说「不支持拖动」。
- 重画靠新旧 HTML 按位置比对（morph），输入框、动画状态靠运气保住；组件状态没有地方放。
- 回标注慢：agent 每批都 `dc check` + `dc shot` + 一段回话，用户说「检查过于频繁、节奏拖沓」「回话没人看、不要总结」。
- agent 读不懂标注：完整稿的标注比旧页少了 `原文` 和 `html`，设计方法挪进了 LEGACY.md 没人读。

## 决定

1. **一档 = 一个 `.vue` 文件**（`n/<节点>/r<轮>/<序>-<名>.vue`）：`<dc>{ JSON }</dc>` 放名字、论点、代价、零件、滑块；`<script setup lang="ts">` 只许 import `vue` 和 `dc`；`<template>` 里 `<Node n="名">` 嵌别的节点、`<Kit n="名">` 用项目组件；`<style>` 自动 `@scope` 到节点。项目组件 `kit/<名>.vue`，场景 `scenarios.ts`。
2. **`dc` 模块**：`data`（app 数据，响应式，全 app 共用）· `nav`（go / back / tab / sheet / pop / dialog / close / toast / after）· `useUi`（热换不丢的节点界面状态）· `pt`（指针换成设计像素，拖动用）· `defineMotion`。**什么操作都能写**，事件照常绑。
3. **不打包**：服务用 `@vue/compiler-sfc` 现编、Node 自带的 `stripTypeScriptTypes` 去类型，浏览器 import map 指 `vue` 和 `dc`；按内容哈希缓存，热换只多载改到的那个模块。台子本身（服务、引擎、台子界面、CLI）也改成 TS + Vue SFC；MCP 例外，是纯 JS 薄壳、每次调用跑一次 `dc`——它每个会话常驻一个，载 TS 要多 22MB。
4. **热更新保状态**：页面用 Vue 开发版的热更新运行时，脚本和模板分开编；只改样式不换模块，只改模板原地换 render（组件状态都在），改脚本才重建（`useUi` 的状态在）。app 目录外的 token 文件、台子自己的 `web/` 也盯。
5. **写入检查在服务里自动跑**（落盘就查、页面上显示错）；渲染检查用 Vue 服务端渲染，每个样本 × 场景跑一遍。「死板」相似度只在 `dc check --deep` 时算。
6. **回标注**：改完 `dc done`，不带话；页面上那批标注消失。不每批 check / shot。标注带 `原文`、`那一行`、`html`、`文件`、人读得懂的档名。
7. **轮次**：默认看最新一轮；agent 改了哪档页面就选中那个节点、换上那档；新开一轮换上第一档。轮次不再起名，只有 `R<数字>`。
8. **旧单页对照版退场**：`lab.js` / `lab.css` / `template.html` / `LEGACY.md` / 旧页导入删掉，服务不再发 `/__lab/*`。仓库里的 `docs/lab/台子`（旧格式）不迁。

## 代价

- dc 依赖 Node 23.6+ 和 `npm install`（vue、@vue/compiler-sfc、@vue/server-renderer）。
- 写档只能用能直接擦掉的 TS（不许 `enum` / `namespace` / 参数属性）。
- 服务常驻约 100MB（旧版 54MB）：Node 去类型的 WASM 22MB + Vue 编译器 22MB。检查不用 `import()` 求值（否则每改一次漏一份），编译缓存有上限并清掉 Vue 的 `parseCache`，服务带 `--max-semi-space-size=1`：连写 300 次只涨 14MB。
- 后台标签页里 rAF 不跑，Vue 过渡会停在半路：台子退场中的元素不接点击，钉子摆放不靠 rAF。
- 旧格式的完整稿和旧单页都打不开了，要用就照新格式重写。
