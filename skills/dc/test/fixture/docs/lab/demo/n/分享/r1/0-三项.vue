<dc>{ "name": "三项", "thesis": "竖排三个去处，底下取消" }</dc>
<script setup lang="ts">
import { nav } from "dc";
const OPTS = [["微信", "M4 4h16v12H8l-4 4z"], ["微博", "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z"], ["复制链接", "M5 5h10v10H5z"]];
</script>
<template>
  <button v-for="[t, d] in OPTS" :key="t" class="opt"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path :d="d" /></svg><span>{{ t }}</span></button>
  <button class="cancel" @click="nav.close()">取消</button>
</template>
<style>
:scope { display: flex; flex-direction: column; gap: var(--sp-1); padding: var(--sp-4); }
.opt { display: flex; align-items: center; gap: var(--sp-3); padding: var(--sp-3); border: 0; background: none; color: var(--ink); font: inherit; text-align: left; }
</style>
