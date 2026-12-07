<dc>{"name": "两座岛", "thesis": "清单和档本来就是两样东西：上面一座岛挑界面，下面一座岛挑档，各滚各的，谁也不把谁挤走", "parts": [["上岛", "这次的界面，最多占四成高"], ["下岛", "选中界面名 · 轮次 · 档"]], "cost": "多一层边框和阴影；两座岛中间的缝占地方"}</dc>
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
<div v-if="hot.length" class="isl scroll a"><div class="pl"><template v-for="n in hot" :key="n"><div class="row" :class="{ on: n === ui.sel, here: N(n).here }" :data-n="n" @click="ui.sel = n">
  <b>{{ n }}</b>
  <em v-for="x in bds(n)" :key="x.t" class="bd" :class="x.k">{{ x.t }}</em>
  <span v-if="multi(n)" class="tag">R{{ pickOf(n)[0] }} · {{ pickOf(n)[1] }}</span>
</div></template></div></div>
<Transition name="fade">
  <div v-if="multi(ui.sel)" class="isl b"><div class="fh"><b>{{ ui.sel }}</b><div v-if="N(ui.sel).rounds.length > 1" class="rs"><button v-for="r in rounds(ui.sel)" :key="r" :class="{ on: r === rOf(ui.sel) }" :data-r="r" @click.stop="ui.r[ui.sel] = r">R{{ r }}</button></div></div><div class="scroll"><Transition name="swap" mode="out-in">
  <div :key="ui.sel + rOf(ui.sel)" class="vl">
    <div v-for="v in vs" :key="v.i" class="vi" :class="{ on: isOn(v.i) }" :data-v="v.i" @click="pick(v.i)">
      <span class="no">{{ v.i }}</span><b>{{ v.name }}</b><em v-if="v.fresh" class="bd nw">新</em><span v-else></span>
    <div class="fold" :class="{ on: isOn(v.i) && !!v.thesis }"><div><div class="vd"><p v-if="v.thesis">{{ v.thesis }}</p>
<dl v-if="v.parts.length" class="kv"><template v-for="[k, x] in v.parts" :key="k"><dt>{{ k }}</dt><dd>{{ x }}</dd></template></dl>
<div v-if="v.cost" class="cost"><b>代价</b>{{ v.cost }}</div></div></div></div>
    </div>
  </div>
</Transition></div></div>
</Transition>
</template>
<style>
.a { flex: 0 1 auto; max-height: 40%; } .b { flex: 0 1 auto; }
</style>
