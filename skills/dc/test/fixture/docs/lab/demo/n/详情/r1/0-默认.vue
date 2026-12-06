<dc>{ "name": "默认", "thesis": "只有标题和返回" }</dc>
<template>
  <h1>详情</h1>
  <p>{{ data.user.name }} 点了 {{ data.count }} 次</p>
  <button class="share" @click="nav.sheet('分享')">分享</button>
  <button class="back" @click="nav.back()">返回</button>
</template>
<style>
:scope { padding: var(--sp-6) var(--sp-5); display: flex; flex-direction: column; gap: var(--sp-3); }
h1 { margin: 0; font-size: var(--fs-title); }
</style>
