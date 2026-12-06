<dc>{ "name": "圆点", "thesis": "小圆点加字，最轻" }</dc>
<script setup lang="ts">
defineProps<{ label: string }>();
</script>
<template><span class="badge"><i class="dot"></i><b>{{ label }}</b></span></template>
<style>
.badge { display: inline-flex; align-items: center; gap: var(--sp-1); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
</style>
