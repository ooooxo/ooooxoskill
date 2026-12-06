<script setup lang="ts">
const IC: Record<string, string> = {
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', x: '<path d="M7 7l10 10M17 7L7 17"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>', down: '<path d="M6 9l6 6 6-6"/>', l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M8 14h8"/>', theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
};
defineProps<{ k: string; s?: number }>();
</script>
<template>
  <svg :width="s ?? 16" :height="s ?? 16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="IC[k]"></svg>
</template>
