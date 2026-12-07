<script setup lang="ts">
// 台子版面：顶条（全部界面 · 用 / 比 · 标注 · 情况 · 场景 · 明暗 · 键位）· 左栏 · 右上滑块 · 右下标注与发送 · 写标注的框。
// 浮出来的东西都走 <Transition name="pop">：怎么淡入放大就怎么淡出缩回
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { S, act, order, isThis, sitOf, knobsShown, TOP, GAP, SIDE, KNW } from "../model.ts";
import Icon from "./Icon.vue";
import NodeRow from "./NodeRow.vue";
import Inspector from "./Inspector.vue";
import Knobs from "./Knobs.vue";
import Dock from "./Dock.vue";
import Composer from "./Composer.vue";
import { vThumb } from "./moves.ts";
const KEYS = [["换档", "0–9 · ← →"], ["换界面", "↑ ↓"], ["换轮次", "E"], ["刷新", "R"], ["收起滑块", "I"], ["撤回 / 重做", "⌘Z · ⇧⌘Z"], ["换情况", "S"], ["标注", "F"],
  ["发送 / 实装", "⌘ ⏎"], ["用 / 比", "C"], ["明暗", "T"], ["按住看改前", "B"], ["收起 / 返回", "Esc"]];
const TH = { auto: "系统", light: "亮", dark: "暗" };
const all = computed(() => order());
const hot = computed(() => all.value.filter(([n]) => isThis(n)));
const sit = computed(() => sitOf());
const menu = ref({ x: 0, o: "60px 0" });
/* 清单从「全部界面」钮下面长出来：左边对齐钮，缩放原点在钮的中点 */
function toggleMenu(e: MouseEvent) { const r = (e.currentTarget as Element).getBoundingClientRect(); menu.value = { x: r.left, o: `${r.width / 2}px -8px` }; S.menu = !S.menu; }
/* 菜单、键位开着时按到别处就收起 */
function outside(e: PointerEvent) {
  const p = e.composedPath() as Element[], in_ = (c: string) => p.some((x) => x.classList?.contains(c));
  if (S.menu && !in_("mn") && !in_("crumb")) S.menu = false;
  if (S.help && !in_("help") && !in_("hb")) S.help = false;
}
onMounted(() => addEventListener("pointerdown", outside, true));
onBeforeUnmount(() => removeEventListener("pointerdown", outside, true));
const vars = { "--top": TOP + "px", "--gap": GAP + "px", "--side": SIDE + "px", "--knw": KNW + "px" };
</script>
<template>
  <div class="ch-root" :style="vars">
    <header class="isl top">
      <b class="brand">{{ S.B.app.name }}</b>
      <button class="crumb" :class="{ open: S.menu }" data-menu @click="toggleMenu"><span>全部界面</span><small>{{ Object.keys(S.B.nodes).length }}</small><Icon k="down" :s="14" /></button>
      <div v-thumb class="seg view">
        <button :class="{ on: !S.cmp }" data-view="用" @click="act.setView(null)">用</button>
        <button :class="{ on: !!S.cmp }" data-view="比" @click="act.setView(S.sel)">比</button>
      </div>
      <button class="tbtn" :class="{ on: S.noting }" data-note @click="act.setNoting(!S.noting)"><Icon k="pen" />标注</button>
      <div class="sp"></div>
      <Transition name="fade">
        <div v-if="sit && sit.specs.length > 1" v-thumb class="seg sit">
          <button v-for="(s, i) in sit.specs" :key="i" :class="{ on: i === sit.i }" :data-sit="i" @click="act.setSit(i)">{{ s.from }}</button>
        </div>
      </Transition>
      <div v-if="S.scens.length > 1" v-thumb class="seg scen">
        <button v-for="(s, i) in S.scens" :key="i" :class="{ on: i === S.scen }" :data-scen="i" @click="act.setScen(i)">{{ s.from }}</button>
      </div>
      <button class="tbtn" data-theme @click="act.nextTheme()"><Icon k="theme" />{{ TH[S.themePref] }}</button>
      <button class="tbtn ico hb" data-help title="键位 ?" @click="S.help = !S.help"><Icon k="keys" :s="18" /></button>
    </header>
    <Transition name="pop">
      <nav v-if="S.menu" class="isl mn" :style="{ left: menu.x + 'px', transformOrigin: menu.o }">
        <template v-if="hot.length">
          <div class="lbl">这次</div>
          <NodeRow v-for="[n] in hot" :key="'h' + n" :n="n" />
          <div class="cut"></div>
        </template>
        <NodeRow v-for="[n, d] in all.filter(([m]) => !isThis(m))" :key="n" :n="n" :d="d" />
      </nav>
    </Transition>
    <Inspector />
    <Transition name="fade"><Knobs v-if="knobsShown()" /></Transition>
    <Dock />
    <Transition name="pop">
      <div v-if="S.help" class="isl help"><div v-for="[a, k] in KEYS" :key="a"><span>{{ a }}</span><code>{{ k }}</code></div></div>
    </Transition>
    <Composer />
  </div>
</template>
<style>
:host { all: initial; position: fixed; inset: 0; z-index: 40; pointer-events: none; font: 14px/1.45 -apple-system, BlinkMacSystemFont, "PingFang SC", system-ui, sans-serif; color: var(--lab-ink-2);
  --lab-glass: color-mix(in srgb, #202022 86%, transparent); --lab-edge: rgb(255 255 255 / .08); --lab-shadow: 0 1px 2px rgb(0 0 0 / .4), 0 12px 30px rgb(0 0 0 / .38);
  --lab-ink: #f3f4f6; --lab-ink-2: #c8ccd2; --lab-ink-3: #8e949e; --lab-ink-4: #5c626c; --lab-hover: rgb(255 255 255 / .055); --lab-hover-2: rgb(255 255 255 / .1);
  --lab-acc: #4c8dff; --lab-on-acc: #fff; --lab-warn: #d97706; --lab-bad: #ff6b7d; --lab-pin: #5a6cff; --lab-ground: #0d0d0f;
  --lab-lift: rgb(255 255 255 / .13); --lab-lift-shadow: 0 1px 2px rgb(0 0 0 / .35);   /* 选中：提一层底面，不铺强调色 */
  /* 台子自己的动效角色（不读项目 token）：进出 ease-out、退场是进场的 0.7、从不 ease-in；高频的东西不位移 */
  --lab-ease-out: cubic-bezier(0.23, 1, 0.32, 1); --lab-ease-hover: cubic-bezier(0.4, 0, 0.2, 1);
  --lab-t-press: 120ms; --lab-t-fast: 160ms; --lab-t-exit: 110ms; --lab-t-med: 220ms; --lab-pop: .96; --lab-press: .97; --lab-shift: 6px; }
:host([data-t="light"]) { --lab-glass: color-mix(in srgb, #f5f5f7 86%, transparent); --lab-edge: rgb(0 0 0 / .08); --lab-shadow: 0 1px 2px rgb(0 0 0 / .05), 0 12px 30px rgb(0 0 0 / .1);
  --lab-ink: #1d1d1f; --lab-ink-2: #424245; --lab-ink-3: #6e6e73; --lab-ink-4: #aeaeb2; --lab-hover: rgb(0 0 0 / .035); --lab-hover-2: rgb(0 0 0 / .06); --lab-warn: #b45309; --lab-bad: #d8253f; --lab-ground: #fff;
  --lab-lift: #fff; --lab-lift-shadow: 0 1px 2px rgb(0 0 0 / .12), 0 0 0 .5px rgb(0 0 0 / .06); }
@media (prefers-reduced-motion: reduce) { :host { --lab-pop: 1; --lab-press: 1; --lab-shift: 0px; } }   /* 减少动效：只留淡入淡出 */
* { box-sizing: border-box; }
/* 浮层从触发它的地方长出来（transform-origin 在触发点），原路缩回去；fade 给切节点时跟着出没的岛（高频，不缩放） */
.pop-enter-active { transition: opacity var(--lab-t-fast) var(--lab-ease-out), scale var(--lab-t-fast) var(--lab-ease-out); }
.pop-leave-active { transition: opacity var(--lab-t-exit) var(--lab-ease-out), scale var(--lab-t-exit) var(--lab-ease-out); }
.pop-enter-from, .pop-leave-to { opacity: 0; scale: var(--lab-pop); }
.fade-enter-active { transition: opacity var(--lab-t-fast) var(--lab-ease-out); } .fade-leave-active { transition: opacity var(--lab-t-exit) var(--lab-ease-out); }
.fade-enter-from, .fade-leave-to { opacity: 0; }
/* 标注列表一条进出：进来从下面浮上来，走的时候淡出、别的条目顺着挪（FLIP，只动 transform） */
.row-enter-active { transition: opacity var(--lab-t-med) var(--lab-ease-out), translate var(--lab-t-med) var(--lab-ease-out); }
.row-leave-active { transition: opacity var(--lab-t-exit) var(--lab-ease-out); position: absolute; left: 6px; right: 6px; }
.row-enter-from { opacity: 0; translate: 0 var(--lab-shift); } .row-leave-to { opacity: 0; }
.row-move { transition: transform var(--lab-t-med) var(--lab-ease-out); }
:is(.pop-leave-active, .fade-leave-active, .row-leave-active) { pointer-events: none !important; }   /* 退场中的不接点击：后台标签页里过渡会停在半路，别挡住下一下 */
button { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;
  transition: background-color var(--lab-t-fast) var(--lab-ease-hover), color var(--lab-t-fast) var(--lab-ease-hover), scale var(--lab-t-press) var(--lab-ease-out); }
button:focus-visible { outline: 2px solid var(--lab-acc); outline-offset: 2px; }
button:active { scale: var(--lab-press); }
.isl { pointer-events: auto; border-radius: 16px; border: .5px solid var(--lab-edge); background: var(--lab-glass); box-shadow: var(--lab-shadow); backdrop-filter: blur(20px) saturate(1.4); -webkit-backdrop-filter: blur(20px) saturate(1.4); }
.top { position: fixed; left: var(--gap); right: var(--gap); top: var(--gap); height: var(--top); display: flex; align-items: center; gap: 6px; padding: 0 9px 0 18px; }
.brand { margin-right: 4px; font-size: 15px; font-weight: 700; color: var(--lab-ink); white-space: nowrap; }
.crumb { height: 36px; max-width: 320px; padding: 0 10px 0 12px; margin-right: 8px; border-radius: 8px; background: var(--lab-hover); color: var(--lab-ink); font-size: 15px; font-weight: 700; }
.crumb.open { background: var(--lab-hover-2); } .crumb small { font-size: 12.5px; font-weight: 500; color: var(--lab-ink-4); }
.crumb svg { flex: none; transition: rotate var(--lab-t-fast) var(--lab-ease-out); } .crumb.open svg { rotate: 180deg; }
.sp { flex: 1; min-width: 0; }
.tbtn { height: 34px; padding: 0 12px; border-radius: 8px; font-weight: 600; color: var(--lab-ink-2); } .tbtn.on { background: var(--lab-acc); color: var(--lab-on-acc); } .tbtn.ico { width: 34px; padding: 0; }
.seg { position: relative; display: flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--lab-hover); }
.seg button { position: relative; height: 32px; padding: 0 13px; border-radius: 8px; color: var(--lab-ink-3); } .seg button.on { color: var(--lab-ink); font-weight: 650; }
/* 分段钮和轮次的选中块：一块滑到现选那颗（位置由 moves.ts 的 v-thumb 量好写进 --tx/--ty/--tw/--th） */
:is(.seg, .rs)::before { content: ""; position: absolute; left: 0; top: 0; width: var(--tw, 0); height: var(--th, 0); translate: var(--tx, 0) var(--ty, 0); border-radius: 8px;
  background: var(--lab-lift); box-shadow: var(--lab-lift-shadow); opacity: 0; pointer-events: none;
  transition: translate var(--lab-t-med) var(--lab-ease-out), width var(--lab-t-med) var(--lab-ease-out), height var(--lab-t-med) var(--lab-ease-out), opacity var(--lab-t-fast) var(--lab-ease-out); }
:is(.seg, .rs).has-on::before { opacity: 1; }
.mn { position: fixed; z-index: 2; top: calc(var(--top) + var(--gap) + 8px); width: 340px; max-height: calc(100vh - var(--top) - var(--gap) * 4); overflow-y: auto; scrollbar-width: none; padding: 6px; display: flex; flex-direction: column; gap: 2px; transform-origin: 60px 0; }
.lbl { padding: 8px 10px 3px; font-size: 12px; color: var(--lab-ink-4); } .cut { flex: none; height: 1px; margin: 6px 4px; background: var(--lab-hover-2); }
.pi { display: flex; align-items: center; gap: 7px; min-height: 36px; padding: 0 10px; border-radius: 10px; cursor: pointer; color: var(--lab-ink-3); flex: none; } .pi.on { background: var(--lab-hover-2); color: var(--lab-ink); }
.pi b { flex: 1; min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pi.on b { font-weight: 700; } .pi.bad b { color: var(--lab-bad); }
.pi.sub { margin-left: calc(var(--d) * 14px); box-shadow: inset 1.5px 0 0 var(--lab-hover-2); border-radius: 0 10px 10px 0; }
em { flex: none; font-style: normal; padding: 2px 7px; border-radius: 6px; font-size: 11.5px; font-weight: 650; white-space: nowrap; }
.nw { background: var(--lab-acc); color: var(--lab-on-acc); } .ed { background: color-mix(in srgb, var(--lab-warn) 18%, transparent); color: var(--lab-warn); } .wt { background: var(--lab-hover-2); color: var(--lab-ink-2); }
.nn { background: var(--lab-pin); color: #fff; }
.tag { flex: none; padding: 2px 7px; border-radius: 6px; font: 600 11.5px/1.3 ui-monospace, Menlo, monospace; background: var(--lab-hover); color: var(--lab-ink-3); }
.pi.on .tag { background: var(--lab-lift); color: var(--lab-ink-2); }
.ins { position: fixed; left: var(--gap); top: calc(var(--top) + var(--gap) * 2); width: var(--side); max-height: calc(100vh - var(--top) - var(--gap) * 3); overflow: hidden; padding: 6px; display: flex; flex-direction: column; gap: 10px; }
/* 上段「这次」最多六行、自己滚；下段选中界面的档自己滚 */
.ins .hot { flex: none; max-height: calc(36px * 6 + 10px); overflow-y: auto; scrollbar-width: none; }
.low { min-height: 0; flex: 0 1 auto; display: flex; flex-direction: column; gap: 10px; } .vs { min-height: 0; overflow-y: auto; scrollbar-width: none; }
.fh { flex: none; display: flex; align-items: center; gap: 8px; padding: 4px 0 0 10px; } .fh > b { flex: none; max-width: 45%; font-size: 19px; font-weight: 750; color: var(--lab-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pl { display: flex; flex-direction: column; gap: 2px; }
.pi, .vi, .badge { transition: background-color var(--lab-t-fast) var(--lab-ease-hover), color var(--lab-t-fast) var(--lab-ease-hover); } .ins > .cut { margin: 0 4px; }
/* 此刻在屏上的界面：行首一个小点（进出只淡） */
.pi { position: relative; } .pi::before { content: ""; position: absolute; left: 3px; top: 50%; width: 4px; height: 4px; margin-top: -2px; border-radius: 2px; background: var(--lab-acc); opacity: 0; transition: opacity var(--lab-t-fast) var(--lab-ease-out); }
.pi.here::before { opacity: 1; }
.rs { position: relative; flex: 1; min-width: 0; display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 2px; }
.rs button { position: relative; height: 28px; min-width: 34px; padding: 0 8px; border-radius: 8px; font: 650 12.5px/1 ui-monospace, Menlo, monospace; color: var(--lab-ink-3); } .rs button.on { color: var(--lab-ink); }
.rs button.pk:not(.on) { box-shadow: inset 0 0 0 1px var(--lab-hover-2); }
.rs button.f::after { content: ""; position: absolute; top: 3px; right: 3px; width: 6px; height: 6px; border-radius: 3px; background: var(--lab-acc); }
.vl { display: flex; flex-direction: column; gap: 2px; }
.vi { display: grid; grid-template-columns: auto 1fr auto; column-gap: 10px; align-items: center; padding: 8px 10px; border-radius: 10px; color: var(--lab-ink-3); cursor: pointer; } .vi.on { background: var(--lab-hover); color: var(--lab-ink); cursor: default; }
.vi .now { background: var(--lab-hover); color: var(--lab-ink-3); font-weight: 500; }
.vi > b { min-width: 0; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .vi.on > b { font-weight: 700; } .vi > b.bad { color: var(--lab-bad); }
.badge { flex: none; min-width: 24px; height: 24px; padding: 0 6px; border-radius: 7px; display: inline-grid; place-items: center; font: 650 12px/1 ui-monospace, Menlo, monospace; background: var(--lab-hover-2); color: var(--lab-ink-3); }
.on > .badge { background: var(--lab-acc); color: var(--lab-on-acc); }
.vd { box-sizing: border-box; grid-column: 1 / -1; display: flex; flex-direction: column; gap: 10px; padding: 10px 0 4px; cursor: auto; }
.vd p { margin: 0; font-size: 13px; line-height: 1.6; color: var(--lab-ink-2); }
.kv { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 12.5px; line-height: 1.45; } .kv dt { color: var(--lab-ink-4); white-space: nowrap; } .kv dd { margin: 0; font-weight: 600; color: var(--lab-ink); }
.cost { padding: 9px 10px; border-radius: 9px; background: color-mix(in srgb, var(--lab-warn) 12%, transparent); font-size: 12.5px; line-height: 1.55; color: var(--lab-ink-2); }
.cost b { display: block; margin-bottom: 2px; font-size: 11px; color: var(--lab-warn); }
.err { padding: 2px 10px 8px; font-size: 12px; line-height: 1.5; color: var(--lab-bad); white-space: pre-wrap; }
.kd { position: fixed; right: var(--gap); top: calc(var(--top) + var(--gap) * 2); width: var(--knw); max-height: calc(100vh - var(--top) - var(--gap) * 5 - 48px); overflow-y: auto; scrollbar-width: none; padding: 12px 8px; transform-origin: top right; }
.kns { display: flex; flex-direction: column; gap: 16px; padding: 0 6px; }
.kn { display: flex; flex-direction: column; gap: 6px; }
.kh { display: flex; align-items: center; gap: 6px; min-height: 22px; padding: 0 2px; font-size: 12.5px; color: var(--lab-ink-2); } .kh span:not(.badge) { flex: 1; } .kh small { font: 500 11px ui-monospace, Menlo, monospace; color: var(--lab-ink-4); }
.kh .badge { min-width: 20px; height: 20px; font-size: 10.5px; }
.dl { padding: 2px 6px; border-radius: 6px; font: 500 11.5px ui-monospace, Menlo, monospace; color: var(--lab-ink-4); opacity: 0; } .kn.dirty .dl { opacity: 1; } .dl b { color: var(--lab-ink); }
.tr { position: relative; height: 32px; border-radius: 10px; background: var(--lab-hover); cursor: pointer; touch-action: none; }
.rl { position: absolute; left: 20px; right: 20px; top: 0; bottom: 0; pointer-events: none; }
.tk { position: absolute; top: 50%; width: 2px; height: 8px; margin: -4px 0 0 -1px; border-radius: 1px; background: var(--lab-hover-2); } .tk.end { height: 12px; margin-top: -6px; } .tk.on { background: var(--lab-acc); }
.nt { position: absolute; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 2px; background: var(--lab-ink-3); }
.cu { position: absolute; top: 50%; translate: -50% -50%; height: 26px; min-width: 40px; padding: 0 8px; border-radius: 7px; display: grid; place-items: center; font-size: 13px; font-weight: 650; font-variant-numeric: tabular-nums; background: var(--lab-acc); color: var(--lab-on-acc); }
.dock { position: fixed; right: var(--gap); bottom: var(--gap); width: 300px; max-height: calc(100vh - var(--top) - var(--gap) * 4); display: flex; flex-direction: column; gap: 10px; pointer-events: none; }
.bub { align-self: flex-end; max-width: 100%; padding: 9px 13px; font-size: 13px; line-height: 1.5; color: var(--lab-ink-2); cursor: pointer; transform-origin: bottom right; }
.tray { flex: 0 1 auto; min-height: 0; list-style: none; margin: 0; overflow-y: auto; scrollbar-width: none; position: relative; padding: 6px; display: flex; flex-direction: column; gap: 2px; transform-origin: bottom right; }
.tray li { display: flex; gap: 8px; align-items: flex-start; padding: 7px 8px; border-radius: 9px; font-size: 13px; line-height: 1.45; color: var(--lab-ink-2); cursor: pointer; } .tray li { transition: opacity var(--lab-t-med) var(--lab-ease-out); } .tray li.sent { opacity: .45; } .tray li > span { flex: 1; min-width: 0; white-space: pre-wrap; } .tray li small { color: var(--lab-ink-3); }
.tray li .badge { min-width: 22px; height: 22px; background: var(--lab-pin); color: #fff; }
.tray li button { color: var(--lab-ink-3); opacity: 0; transition: opacity var(--lab-t-fast) var(--lab-ease-hover); }
@media not ((hover: hover) and (pointer: fine)) { .tray li button { opacity: 1; } }
.fab { pointer-events: auto; align-self: flex-end; flex: none; height: 48px; padding: 0 20px 0 16px; border-radius: 24px; font-size: 15px; font-weight: 650; background: var(--lab-ink); color: var(--lab-ground); box-shadow: var(--lab-shadow); }
.fab.idle { background: var(--lab-ink-4); }
.fab .n { min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; font: 650 12px/22px ui-monospace, Menlo, monospace; text-align: center; background: var(--lab-acc); color: var(--lab-on-acc); } .fab .n:empty { display: none; }
.help { position: fixed; z-index: 2; top: calc(var(--top) + var(--gap) * 2); right: var(--gap); width: 260px; padding: 6px; transform-origin: calc(100% - 26px) -20px; }   /* 从键位钮长出来 */
.help div { display: flex; justify-content: space-between; padding: 7px 8px; font-size: 13px; } .help code { font: 500 12px ui-monospace, Menlo, monospace; color: var(--lab-ink-3); }
.tpin { position: fixed; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px 10px 10px 2px; translate: 0 -100%; transform-origin: 0 100%; display: grid; place-items: center; font: 650 10.5px/1 ui-monospace, Menlo, monospace; background: var(--lab-pin); color: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .3); }
.comp { position: fixed; z-index: 3; width: 320px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
.ch { display: flex; align-items: center; gap: 8px; min-height: 24px; } .ch .badge { background: var(--lab-pin); color: #fff; } .ch span { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 650; color: var(--lab-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ch button { width: 24px; height: 24px; border-radius: 7px; color: var(--lab-ink-3); }
.comp textarea { all: unset; box-sizing: border-box; width: 100%; min-height: 62px; max-height: 180px; overflow-y: auto; padding: 9px 11px; border-radius: 10px; background: var(--lab-hover); font: inherit; font-size: 13.5px; line-height: 1.55; color: var(--lab-ink); white-space: pre-wrap; field-sizing: content; }
.comp.drop { box-shadow: 0 0 0 2px var(--lab-acc), var(--lab-shadow); }
.ims { display: flex; flex-wrap: wrap; gap: 6px; }
.ims figure { position: relative; margin: 0; width: 64px; height: 64px; border-radius: 8px; overflow: hidden; background: var(--lab-hover); }
.ims img, .ims video { display: block; width: 100%; height: 100%; object-fit: cover; }
.ims .ld { display: grid; place-items: center; font-size: 11px; color: var(--lab-ink-3); }
.ims i, .ims button { position: absolute; width: 18px; height: 18px; border-radius: 9px; display: grid; place-items: center; background: rgb(0 0 0 / .55); color: #fff; }
.ims i { left: 4px; bottom: 4px; } .ims button { top: 3px; right: 3px; }
.comp .er { font-size: 12px; color: var(--lab-bad); }
.comp textarea::placeholder { color: var(--lab-ink-4); } .comp p { margin: 0; font-size: 11.5px; color: var(--lab-ink-4); }
@media (hover: hover) and (pointer: fine) {   /* 悬停只给有鼠标的设备；几何不动，只换底色和墨 */
  .crumb:hover { background: var(--lab-hover-2); }
  .tbtn:hover { background: var(--lab-hover-2); color: var(--lab-ink); }
  .seg button:hover { color: var(--lab-ink); }
  .pi:hover { background: var(--lab-hover); color: var(--lab-ink); }
  .rs button:not(.on):hover { background: var(--lab-hover); color: var(--lab-ink); }
  .vi:hover { background: var(--lab-hover); color: var(--lab-ink); }
  .dl:hover { background: var(--lab-hover-2); }
  .tray li:hover { background: var(--lab-hover-2); }
  .tray li:hover button { opacity: 1; }
  .tray li button:hover { color: var(--lab-ink); }
  .ch button:hover { background: var(--lab-hover-2); color: var(--lab-ink); }
}
</style>
