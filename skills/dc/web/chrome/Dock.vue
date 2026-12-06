<script setup lang="ts">
// 右下：一句提示（自己收回）→ 标注列表（点一条走回标它的那一屏）→ 发送 / 实装（没人挂着 dc wait 时灰：发了只会排着）
import { computed } from "vue";
import { S, act, paramChanges } from "../model.ts";
import Icon from "./Icon.vue";
const nOpen = computed(() => S.notes.filter((x) => x.state === "open").length + Object.values(paramChanges()).reduce((a, o) => a + Object.keys(o).length, 0));
</script>
<template>
  <div class="dock">
    <Transition name="pop"><div v-if="S.flash" class="isl bub" @click="S.flash = ''">{{ S.flash }}</div></Transition>
    <Transition name="pop">
      <TransitionGroup v-if="S.notes.length" tag="ul" name="row" class="isl tray">
        <li v-for="(x, i) in S.notes" :key="x.no" :class="{ sent: x.state === 'sent' }" :data-i="i" @click="act.goto(x)" @pointerenter="act.locate(x)" @pointerleave="act.locate(null)">
          <b class="badge">{{ x.no }}</b>
          <span><small>{{ x.节点 }}</small> {{ x.话 }}<small v-if="x.imgs?.length"> · {{ x.imgs.length }} 参考</small></span>
          <button v-if="x.state === 'open'" :data-drop="i" title="删掉" @click.stop="S.notes.splice(i, 1); act.locate(null)"><Icon k="x" :s="14" /></button>
        </li>
      </TransitionGroup>
    </Transition>
    <button class="fab" :class="{ idle: !S.B.queue.在听.length }" data-send title="⌘⏎" @click="act.send()"><Icon k="up" /><span class="lb">{{ nOpen ? "发送" : "实装" }}</span><span class="n">{{ nOpen || "" }}</span></button>
  </div>
</template>
