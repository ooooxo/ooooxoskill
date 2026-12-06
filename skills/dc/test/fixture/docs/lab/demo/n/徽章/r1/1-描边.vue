<dc>{ "name": "描边", "thesis": "胶囊描边，字在框里，更像标签" }</dc>
<script setup lang="ts">
defineProps<{ label: string }>();
</script>
<template><em class="tag">{{ label }}</em></template>
<style>
.tag { display: inline-block; padding: 0 var(--sp-2); border: 1px solid var(--accent); border-radius: var(--r-pill); color: var(--accent-ink); font-size: var(--fs-cap); }
</style>
