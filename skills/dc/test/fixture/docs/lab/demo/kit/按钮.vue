<dc>{ "src": "lib/ui/button.dart" }</dc>
<script setup lang="ts">
defineProps<{ text: string }>();
</script>
<template><button class="b">{{ text }}</button></template>
<style>
.b { display: inline-flex; align-items: center; justify-content: center; height: var(--h-md); padding: 0 var(--sp-4); border: 0; border-radius: var(--r-pill); background: var(--accent); color: var(--on-accent); font: inherit; font-weight: var(--weight-strong); }
</style>
