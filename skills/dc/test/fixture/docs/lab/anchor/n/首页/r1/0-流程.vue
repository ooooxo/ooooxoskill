<dc>{ "name": "流程", "thesis": "嵌着徽章，能去详情、拉分享" }</dc>
<template>
  <div class="pad">
    <Node n="徽章" />
    <button class="go" @click="nav.go('详情')">去详情</button>
    <button class="share" @click="nav.sheet('分享')">分享</button>
  </div>
</template>
<style>.pad { display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-4); }</style>
