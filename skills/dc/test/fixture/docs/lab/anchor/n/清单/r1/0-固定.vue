<dc>{ "name": "固定", "thesis": "整行按钮里的小字、菜单、列表行与行里重复的删除" }</dc>
<template>
  <div class="pad">
    <button class="row"><span class="t">通知</span><small class="hint">已开启</small></button>
    <button class="more" aria-label="更多" @click="nav.pop('菜单', $event)">⋯</button>
    <ul><li v-for="x in data.items" :key="x"><span class="nm">{{ x }}</span><button class="del">删除</button></li></ul>
  </div>
</template>
<style>
.pad { display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-4); }
.row { display: flex; justify-content: space-between; align-items: center; padding: var(--sp-3) var(--sp-4); border: 0; border-radius: var(--r-md); background: var(--panel); color: var(--ink); }
.hint { font-size: var(--fs-cap); color: var(--ink-3); }
ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--sp-1); }
li { display: flex; justify-content: space-between; align-items: center; padding: var(--sp-2) var(--sp-3); border-radius: var(--r-md); background: var(--panel); }
</style>
