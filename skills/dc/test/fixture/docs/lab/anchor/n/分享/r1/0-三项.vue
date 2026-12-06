<dc>{ "name": "三项", "thesis": "三个去处" }</dc>
<script setup lang="ts">
const OPTS = [["微信", "M4 4h16v12H8l-4 4z"], ["微博", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z"], ["复制链接", "M5 5h10v10H5z"]];
</script>
<template>
  <div class="opts"><button v-for="[t, d] in OPTS" :key="t" class="opt"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path :d="d" /></svg><span>{{ t }}</span></button></div>
</template>
<style>
.opts { display: flex; flex-direction: column; gap: var(--sp-1); padding: var(--sp-4); }
.opt { display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-3); border: 0; background: none; color: var(--ink); text-align: left; }
</style>
