<script setup lang="ts">
import { useId } from 'vue'
defineProps<{ text: string }>()
const id = useId()
</script>

<template>
  <span class="group/hint relative inline-flex">
    <span class="inline-flex" :aria-describedby="id"><slot /></span>
    <span
      :id="id" role="tooltip"
      class="pointer-events-none invisible absolute right-0 top-full z-30 mt-1.5 w-64 rounded-md border bg-popover px-3 py-2 text-left text-xs font-normal leading-5 text-popover-foreground opacity-0 shadow-md transition-opacity group-focus-within/hint:visible group-focus-within/hint:opacity-100 group-hover/hint:visible group-hover/hint:opacity-100"
    >{{ text }}</span>
  </span>
</template>
