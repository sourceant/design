<script setup lang="ts">
import type { SpecActor } from './model'
import { ACTOR_LOOK } from './visuals'

defineProps<{ actor: SpecActor }>()
</script>

<template>
  <span class="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-xs font-medium" :class="ACTOR_LOOK[actor.type].chip" :title="actor.role || actor.type">
    <component :is="ACTOR_LOOK[actor.type].icon" class="h-3.5 w-3.5" aria-hidden="true" />{{ actor.name }}
  </span>
</template>
