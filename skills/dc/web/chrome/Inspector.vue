<script setup lang="ts">
// 左栏：这次要看的界面 → 选中界面的轮次（R1 R2 …，默认最新；只一轮不列）→ 这一轮的档（现选那档摊开论点、零件、代价；只一档的节点就是一屏，不列）
// 换节点整块淡出淡入，换轮只换档列表，换档时论点在两档之间收起 / 长开（moves.ts）
import { computed, watch, nextTick, useTemplateRef } from "vue";
import { S, act, order, isThis, whyOf, pickOf, roundsOf, roundOf, roundFiles, entryOf, errsOf, solo, isNow } from "../model.ts";
import { vinfo } from "../core.ts";
import NodeRow from "./NodeRow.vue";
import { vThumb, unfold, refold, swapIn, swapOut } from "./moves.ts";
const n = computed(() => S.sel);
const hot = computed(() => order().map(([m]) => m).filter(isThis));
const w = computed(() => whyOf(n.value));
const fresh = computed(() => new Set([...w.value.新, ...w.value.改]));
const freshR = computed(() => new Set([...fresh.value].map((f) => vinfo(f).r)));
const cur = computed(() => pickOf(n.value));
const r = computed(() => roundOf(n.value));
const vs = computed(() => roundFiles(n.value, r.value).map((f) => ({ f, ...vinfo(f), e: entryOf(n.value, f)! })));
const boxEl = useTemplateRef<HTMLElement>("box");
watch(cur, () => nextTick(() => boxEl.value?.querySelector(".vi.on")?.scrollIntoView({ block: "nearest" })));
</script>
<template>
  <section ref="box" class="isl ins" v-if="S.B.nodes[n]">
    <template v-if="hot.length">
      <div class="pl"><NodeRow v-for="m in hot" :key="m" :n="m" /></div>
      <div class="cut"></div>
    </template>
    <div class="pl" v-if="!hot.includes(n)"><NodeRow :n="n" /></div>
    <Transition :css="false" mode="out-in" @enter="swapIn" @leave="swapOut">
      <div :key="n" class="nb">
        <div v-if="!solo(n)" class="fh">
          <b>{{ n }}</b>
          <div v-if="roundsOf(n).length > 1" v-thumb class="rs">
            <button v-for="x in roundsOf(n).toReversed()" :key="x" :class="{ on: x === r, f: freshR.has(x) && x !== r, pk: x === vinfo(cur).r }" :data-r="x" @click="act.setRound(n, x)">R{{ x }}</button>
          </div>
        </div>
        <div v-for="[f, e] in errsOf(n)" :key="f" class="err">{{ f }}：{{ e.join("\n") }}</div>
        <Transition :css="false" mode="out-in" @enter="swapIn" @leave="swapOut">
          <div v-if="!solo(n)" :key="r" class="vl">
            <div v-for="v in vs" :key="v.f" class="vi" :class="{ on: v.f === cur }" :data-v="v.f" @click="act.pick(n, v.f)">
              <span class="badge">{{ v.i }}</span>
              <b :class="{ bad: v.e.err }">{{ v.e.meta.name ?? v.name }}</b>
              <em v-if="fresh.has(v.f)" class="nw">{{ w.新.includes(v.f) ? "新" : "改" }}</em>
              <em v-else-if="isNow(v.f) && (v.e.meta.name ?? v.name) !== '现状'" class="now">现状</em>
              <span v-else></span>
              <Transition :css="false" @enter="unfold" @leave="refold">
                <div v-if="v.f === cur && !v.e.err" class="vd">
                  <p v-if="v.e.meta.thesis">{{ v.e.meta.thesis }}</p>
                  <dl v-if="v.e.meta.parts?.length" class="kv"><template v-for="[k, x] in v.e.meta.parts" :key="k"><dt>{{ k }}</dt><dd>{{ x }}</dd></template></dl>
                  <div v-if="v.e.meta.cost" class="cost"><b>代价</b>{{ v.e.meta.cost }}</div>
                </div>
              </Transition>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </section>
</template>
