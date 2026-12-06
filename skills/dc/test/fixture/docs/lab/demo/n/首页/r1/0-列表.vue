<dc>{ "name": "列表", "thesis": "数字在标题下面，动作排成一行" }</dc>
<script setup lang="ts">
import { ref } from "vue";
import { data, nav, pt, useUi } from "dc";
const ui = useUi({ draft: "", x: 0 });
const more = ref(false);   // 只活在组件里：热更新只改模板时要留住
/* 拖动：按下记起点，指针换成设计像素再算位移 */
let from: { x: number; at: number } | null = null;
function down(e: PointerEvent) { (e.currentTarget as Element).setPointerCapture(e.pointerId); from = { x: pt(e).x, at: ui.x }; }
function move(e: PointerEvent) { if (from) ui.x = Math.max(0, Math.min(200, from.at + pt(e).x - from.x)); }
</script>
<template>
  <h1>你好，{{ data.user.name }}</h1>
  <div class="cnt">点了 {{ data.count }} 次 <Node n="徽章" :label="data.count > 2 ? '热' : '新'" /></div>
  <input v-model="ui.draft" placeholder="写点什么">
  <div class="acts">
    <Kit n="按钮" text="+1" class="inc" @click="data.count++" />
    <button class="go" @click="nav.go('详情')">去详情</button>
    <button class="share" @click="nav.sheet('分享')">分享</button>
  </div>
  <button class="more" @click="more = !more">更多</button>
  <p v-if="more" class="extra">展开的内容</p>
  <div class="rail"><i class="knob" :style="{ translate: ui.x + 'px 0' }" @pointerdown="down" @pointermove="move" @pointerup="from = null"></i></div>
</template>
<style>
.rail { position: relative; height: var(--h-md); border-radius: var(--r-pill); background: var(--panel); }
.knob { position: absolute; left: 0; top: 0; width: var(--h-md); height: var(--h-md); border-radius: var(--r-pill); background: var(--accent); touch-action: none; cursor: grab; }
</style>
