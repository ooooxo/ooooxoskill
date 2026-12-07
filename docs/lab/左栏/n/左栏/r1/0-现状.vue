<dc>{"name": "现状", "thesis": "一张清单：这次的界面一行一行，选中的那行下面就地长开它的轮次和档"}</dc>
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
<div v-if="hot.length || multi(ui.sel)" class="isl scroll">
  <div class="pl">
    <template v-for="n in [...hot, ...(hot.includes(ui.sel) || !multi(ui.sel) ? [] : [ui.sel])]" :key="n">
      <div class="row" :class="{ on: n === ui.sel, here: N(n).here }" :data-n="n" @click="ui.sel = n">
  <b>{{ n }}</b>
  <em v-for="x in bds(n)" :key="x.t" class="bd" :class="x.k">{{ x.t }}</em>
  <span v-if="multi(n)" class="tag">R{{ pickOf(n)[0] }} · {{ pickOf(n)[1] }}</span>
</div>
      <div class="fold" :class="{ on: n === ui.sel && multi(n) }"><div><div class="vb"><div v-if="N(ui.sel).rounds.length > 1" class="rs"><button v-for="r in rounds(ui.sel)" :key="r" :class="{ on: r === rOf(ui.sel) }" :data-r="r" @click.stop="ui.r[ui.sel] = r">R{{ r }}</button></div><Transition name="swap" mode="out-in">
  <div :key="ui.sel + rOf(ui.sel)" class="vl">
    <div v-for="v in vs" :key="v.i" class="vi" :class="{ on: isOn(v.i) }" :data-v="v.i" @click="pick(v.i)">
      <span class="no">{{ v.i }}</span><b>{{ v.name }}</b><em v-if="v.fresh" class="bd nw">新</em><span v-else></span>
    <div class="fold" :class="{ on: isOn(v.i) && !!v.thesis }"><div><div class="vd"><p v-if="v.thesis">{{ v.thesis }}</p>
<dl v-if="v.parts.length" class="kv"><template v-for="[k, x] in v.parts" :key="k"><dt>{{ k }}</dt><dd>{{ x }}</dd></template></dl>
<div v-if="v.cost" class="cost"><b>代价</b>{{ v.cost }}</div></div></div></div>
    </div>
  </div>
</Transition></div></div></div>
    </template>
  </div>
</div>
</template>
<style>
.vb { display: flex; flex-direction: column; gap: var(--sp-2); padding: var(--sp-1) 0 var(--sp-2); } .vb > .rs { flex: none; justify-content: flex-start; }
</style>
