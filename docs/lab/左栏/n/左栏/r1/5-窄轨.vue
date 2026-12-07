<dc>{"name": "窄轨", "thesis": "左边一条窄轨竖排这次的界面，右边是选中界面的档：两样并排，谁也挤不走谁", "parts": [["轨", "这次的界面，名字竖排"], ["右", "轮次 · 档"]], "cost": "档那栏只剩两百宽，论点折行多；名字超过五个字要截"}</dc>
<script setup lang="ts">
import { computed, reactive } from "vue";
import { data } from "dc";
type V = { name: string; thesis: string; parts: [string, string][]; cost: string; fresh: boolean };
type N = { here?: boolean; badges?: [string, number][]; rounds: V[][] };
const props = defineProps<{ hot: string[]; sel: string }>();
const ui = reactive({ sel: props.sel, r: {} as Record<string, number>, pick: {} as Record<string, [number, number]> });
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
  <div v-if="hot.length" class="rail scroll">
    <button v-for="n in hot" :key="n" class="ri" :class="{ on: n === ui.sel, mark: bds(n).length, here: N(n).here }" :data-n="n" @click="ui.sel = n">{{ n }}</button>
  </div>
  <div class="right">
    <div class="nm"><b>{{ ui.sel }}</b></div>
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
</div>
</template>
<style>
.main { flex: 0 1 auto; flex-direction: row; gap: var(--sp-1); }
.rail { flex: none; width: 84px; display: flex; flex-direction: column; gap: 2px; padding-right: var(--sp-1); border-right: 1px solid var(--sep); }
.ri { position: relative; flex: none; min-height: 34px; padding: 0 var(--sp-2) 0 var(--sp-3); border-radius: var(--r-sm); display: flex; align-items: center; font-size: var(--fs-sub); font-weight: 600; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  transition: background-color var(--t-fast) var(--ease-hover), color var(--t-fast) var(--ease-hover); }
.ri:hover { background: var(--hover); color: var(--ink); } .ri.on { background: var(--hover-2); color: var(--ink); }
.ri.mark::after { content: ""; position: absolute; top: 6px; right: 4px; width: 6px; height: 6px; border-radius: 3px; background: var(--accent); }
.ri.here::before { content: ""; position: absolute; left: 3px; top: 50%; width: 4px; height: 4px; margin-top: -2px; border-radius: 2px; background: var(--accent); }
.right { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--sp-2); }
.nm { padding: var(--sp-1) var(--sp-2) 0; } .nm b { font-size: var(--fs-title); font-weight: 750; color: var(--ink); }
.low { min-height: 0; flex: 1; display: flex; flex-direction: column; gap: var(--sp-2); } .low > .rs { flex: none; justify-content: flex-start; }
.vi { padding: var(--sp-2); }
</style>
