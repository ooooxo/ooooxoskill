<script setup lang="ts">
// 右上滑块：拉的时候只改 CSS 变量 --p-<key>，按 step 吸附；「默认 → 现值」点一下回默认
import { computed } from "vue";
import { S, act, paramsOf, pickOf, type Param } from "../model.ts";
import { vinfo } from "../core.ts";
const n = computed(() => S.sel);
const ps = computed(() => paramsOf(n.value));
const frac = (p: Param, v: number) => (v - p.min) / (p.max - p.min);
const ticks = (p: Param) => { const k = Math.round((p.max - p.min) / (p.tick ?? p.step)); return k <= 40 ? Array.from({ length: k + 1 }, (_, i) => ({ i, end: i === 0 || i === k, at: i / k, v: p.min + (i * (p.max - p.min)) / k })) : []; };
function drag(e: PointerEvent, src: string, p: Param) {
  const tr = e.currentTarget as HTMLElement, rl = tr.querySelector(".rl")!;
  const at = (x: number) => { const r = rl.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - r.left) / r.width)); return +(Math.round((f * (p.max - p.min)) / p.step) * p.step + p.min).toFixed(4); };
  const move = (ev: PointerEvent) => act.setParam(n.value, src, p.key, at(ev.clientX));
  tr.setPointerCapture(e.pointerId); move(e);
  tr.onpointermove = move;
  tr.onpointerup = tr.onpointercancel = () => { tr.onpointermove = tr.onpointerup = tr.onpointercancel = null; };
}
</script>
<template>
  <aside class="isl kd">
    <div class="kns">
      <div v-for="{ src, p, v } in ps" :key="src + p.key" class="kn" :class="{ dirty: v !== p.def }" :data-k="p.key">
        <div class="kh">
          <span v-if="src === 'o'" class="badge" title="只有这一档有">{{ vinfo(pickOf(n)).i }}</span>
          <span>{{ p.label }} <small>{{ p.unit ?? "" }}</small></span>
          <button class="dl" title="回默认" @click="act.setParam(n, src, p.key, p.def)">{{ p.def }} → <b>{{ v }}</b></button>
        </div>
        <div class="tr" @pointerdown="drag($event, src, p)">
          <div class="rl">
            <i v-for="t in ticks(p)" :key="t.i" class="tk" :class="{ end: t.end, on: t.v <= v + 1e-9 }" :style="{ left: t.at * 100 + '%' }"></i>
            <i class="nt" :style="{ left: frac(p, p.def) * 100 + '%' }"></i>
            <b class="cu" :style="{ left: frac(p, v) * 100 + '%' }">{{ v }}</b>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>
