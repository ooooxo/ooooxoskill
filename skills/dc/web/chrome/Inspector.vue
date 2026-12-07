<script setup lang="ts">
// 左栏一座岛切两段（docs/lab/左栏 r1/1-上下分段）：上段「这次」的界面，最多六行、多了自己滚；下段选中界面的名字 · 轮次 · 档，自己滚——换界面永远不用往回翻。
// 只看不改（点节点、换屏、看过）上段的行不进不出，只挪选中；全部界面在顶条清单里。选中的只一档就没有下段
import { computed, watch, nextTick, useTemplateRef } from "vue";
import { S, order, isThis, pickOf, errsOf, solo } from "../model.ts";
import NodeRow from "./NodeRow.vue";
import Variants from "./Variants.vue";
import { swapIn, swapOut } from "./moves.ts";
const hot = computed(() => order().map(([m]) => m).filter(isThis));
const low = computed(() => !!S.B.nodes[S.sel] && (!solo(S.sel) || errsOf(S.sel).length > 0));
const boxEl = useTemplateRef<HTMLElement>("box");
watch([() => pickOf(S.sel), () => S.sel], () => nextTick(() => { boxEl.value?.querySelector(".hot .pi.on")?.scrollIntoView({ block: "nearest" }); boxEl.value?.querySelector(".vi.on")?.scrollIntoView({ block: "nearest" }); }));
</script>
<template>
  <Transition name="fade">
    <section ref="box" class="isl ins" v-if="hot.length || low">
      <div v-if="hot.length" class="pl hot"><NodeRow v-for="m in hot" :key="m" :n="m" /></div>
      <div v-if="hot.length && low" class="cut"></div>
      <Transition :css="false" mode="out-in" @enter="swapIn" @leave="swapOut">
        <Variants v-if="low" :key="S.sel" :n="S.sel" />
      </Transition>
    </section>
  </Transition>
</template>
