<script setup lang="ts">
// 左栏下段：选中界面的名字 · 轮次（R1 R2 …，默认最新；只一轮不列）→ 这一轮的档（现选那档摊开论点、零件、代价），档列表自己滚；写坏的档报错也在这
// 换轮只换档列表，换档时论点在两档之间收起 / 长开（moves.ts）
import { computed } from "vue";
import { act, whyOf, pickOf, roundsOf, roundOf, roundFiles, entryOf, errsOf, solo, isNow } from "../model.ts";
import { vinfo } from "../core.ts";
import { vThumb, unfold, refold, swapIn, swapOut } from "./moves.ts";
const props = defineProps<{ n: string }>();
const w = computed(() => whyOf(props.n));
const fresh = computed(() => new Set([...w.value.新, ...w.value.改]));
const freshR = computed(() => new Set([...fresh.value].map((f) => vinfo(f).r)));
const cur = computed(() => pickOf(props.n));
const r = computed(() => roundOf(props.n));
const vs = computed(() => roundFiles(props.n, r.value).map((f) => ({ f, ...vinfo(f), e: entryOf(props.n, f)! })));
</script>
<template>
  <div class="low">
    <div class="fh">
      <b>{{ n }}</b>
      <div v-if="roundsOf(n).length > 1" v-thumb class="rs">
        <button v-for="x in roundsOf(n).toReversed()" :key="x" :class="{ on: x === r, f: freshR.has(x) && x !== r, pk: x === vinfo(cur).r }" :data-r="x" @click="act.setRound(n, x)">R{{ x }}</button>
      </div>
    </div>
    <div v-for="[f, e] in errsOf(n)" :key="f" class="err">{{ f }}：{{ e.join("\n") }}</div>
    <div class="vs">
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
  </div>
</template>
