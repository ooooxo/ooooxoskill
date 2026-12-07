<script setup lang="ts">
// 一行界面（顶条清单和左栏共用）：此刻在屏上的行首一点 · 名字 · 新几档 / 改几档 / 谁在改 / 等回 · 没发的标注 · 现选「R轮 · 档」（只一档不写）
import { computed } from "vue";
import { S, act, whyOf, pickOf, errsOf, solo } from "../model.ts";
import { vinfo } from "../core.ts";
const props = defineProps<{ n: string; d?: number }>();
const w = computed(() => whyOf(props.n));
const cur = computed(() => vinfo(pickOf(props.n)));
</script>
<template>
  <div class="pi" :class="{ on: n === S.sel, sub: d, bad: errsOf(n).length, here: S.here.includes(n) }" :style="{ '--d': d ?? 0 }" :data-n="n" @click="S.menu = false; act.select(n)">
    <b>{{ n }}</b>
    <em v-if="w.新.length" class="nw">新 {{ w.新.length }}</em>
    <em v-if="w.改.length" class="nw">改 {{ w.改.length }}</em>
    <em v-if="w.在改" class="ed">{{ w.在改 }} 在改</em>
    <em v-if="w.等回" class="wt">等回 {{ w.等回 }}</em>
    <em v-if="w.没发" class="nn">{{ w.没发 }}</em>
    <span v-if="!solo(n)" class="tag">R{{ cur.r }} · {{ cur.i }}</span>
  </div>
</template>
