<dc>{ "name": "三项", "thesis": "置顶、归档、删除" }</dc>
<template><div class="menu"><button v-for="t in ['置顶', '归档', '删除']" :key="t" @click="nav.close()">{{ t }}</button></div></template>
<style>
.menu { display: flex; flex-direction: column; padding: var(--sp-1); min-width: 120px; }
.menu button { padding: var(--sp-2) var(--sp-3); border: 0; background: none; color: var(--ink); text-align: left; }
</style>
