<dc>{"name": "切换钮", "thesis": "清单收成最上面一颗切换钮：平时只占一行，要换界面点开挑，挑完自己收回；下面整块都是档", "parts": [["钮", "现选界面名 · 这次几个"], ["点开", "这次的界面就地长开"], ["下面", "轮次 · 档"]], "cost": "换界面多点一下；这次改了什么平时看不见"}</dc>
<script setup lang="ts">
import { computed, reactive } from "vue";
import { data } from "dc";
type V = { name: string; thesis: string; parts: [string, string][]; cost: string; fresh: boolean };
type N = { here?: boolean; badges?: [string, number][]; rounds: V[][] };
const props = defineProps<{ hot: string[]; sel: string }>();
const ui = reactive({ sel: props.sel, r: {} as Record<string, number>, pick: {} as Record<string, [number, number]>, open: false });
const N = (n: string) => (data.nodes as Record<string, N>)[n];
const multi = (n: string) => N(n).rounds.flat().length > 1;
const pickOf = (n: string): [number, number] => ui.pick[n] ?? [N(n).rounds.length, Math.min(1, N(n).rounds.at(-1)!.length - 1)];
const rOf = (n: string) => ui.r[n] ?? pickOf(n)[0];
const rounds = (n: string) => Array.from({ length: N(n).rounds.length }, (_, i) => N(n).rounds.length - i);
const vs = computed(() => N(ui.sel).rounds[rOf(ui.sel) - 1].map((x, i) => ({ ...x, i })));
const BK: Record<string, string> = { 改: "nw", 新: "nw", 标: "nn", 等回: "wt" };
const bds = (n: string) => (N(n).badges ?? []).map(([k, c]) => ({ k: BK[k] ?? "ed", t: k === "标" ? String(c) : c ? `${k} ${c}` : k }));
const isOn = (i: number) => pickOf(ui.sel)[0] === rOf(ui.sel) && pickOf(ui.sel)[1] === i;
const pick = (i: number) => { ui.pick[ui.sel] = [rOf(ui.sel), i]; };
</script>
<template>
<div class="isl main">
  <button class="sw" :class="{ open: ui.open }" data-switch @click="ui.open = !ui.open">
    <b>{{ ui.sel }}</b><em v-if="hot.length" class="bd wt">这次 {{ hot.length }}</em>
    <svg width="14" height="14" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>
  <div class="fold" :class="{ on: ui.open }"><div><div class="pl list scroll"><template v-for="n in hot" :key="n"><div class="row" :class="{ on: n === ui.sel, here: N(n).here }" :data-n="n" @click="ui.sel = n; ui.open = false">
  <b>{{ n }}</b>
  <em v-for="x in bds(n)" :key="x.t" class="bd" :class="x.k">{{ x.t }}</em>
  <span v-if="multi(n)" class="tag">R{{ pickOf(n)[0] }} · {{ pickOf(n)[1] }}</span>
</div></template></div></div></div>
  <Transition name="fade"><div v-if="multi(ui.sel)" class="low"><div v-if="N(ui.sel).rounds.length > 1" class="rs"><button v-for="r in rounds(ui.sel)" :key="r" :class="{ on: r === rOf(ui.sel) }" :data-r="r" @click.stop="ui.r[ui.sel] = r">R{{ r }}</button></div><div class="scroll"><Transition name="swap" mode="out-in">
  <div :key="ui.sel + rOf(ui.sel)" class="vl">
    <div v-for="v in vs" :key="v.i" class="vi" :class="{ on: isOn(v.i) }" :data-v="v.i" @click="pick(v.i)">
      <span class="no">{{ v.i }}</span><b>{{ v.name }}</b><em v-if="v.fresh" class="bd nw">新</em><span v-else></span>
    <div class="fold" :class="{ on: isOn(v.i) && !!v.thesis }"><div><div class="vd"><p v-if="v.thesis">{{ v.thesis }}</p>
<dl v-if="v.parts.length" class="kv"><template v-for="[k, x] in v.parts" :key="k"><dt>{{ k }}</dt><dd>{{ x }}</dd></template></dl>
<div v-if="v.cost" class="cost"><b>代价</b>{{ v.cost }}</div></div></div></div>
    </div>
  </div>
</Transition></div></div></Transition>
</div>
</template>
<style>
.main { flex: 0 1 auto; }
.sw { flex: none; display: flex; align-items: center; gap: var(--sp-2); min-height: 44px; padding: 0 var(--sp-3); border-radius: var(--r-sm); background: var(--hover); color: var(--ink); transition: background-color var(--t-fast) var(--ease-hover); }
.sw:hover, .sw.open { background: var(--hover-2); } .sw b { flex: 1; min-width: 0; font-size: var(--fs-title); font-weight: 750; text-align: left; }
.sw svg { flex: none; color: var(--ink-3); transition: rotate var(--t-fast) var(--ease-out); } .sw.open svg { rotate: 180deg; }
.list { max-height: 300px; padding-top: 2px; }
.low { min-height: 0; flex: 1; display: flex; flex-direction: column; gap: var(--sp-2); } .low > .rs { flex: none; justify-content: flex-start; }
</style>
