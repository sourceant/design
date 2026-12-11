<script setup lang="ts">
import { computed } from 'vue'
import type { SpecIR } from './model'
import { STATUS_LABEL } from './model'
import { ACTOR_LOOK, REF_ICON, STATUS_DOT, refOf } from './visuals'

const props = defineProps<{ id: string, ir?: SpecIR | null }>()
const emit = defineEmits<{ open: [string] }>()
const ref_ = computed(() => refOf(props.ir, props.id))
const icon = computed(() => (ref_.value.actor ? ACTOR_LOOK[ref_.value.actor.type].icon : REF_ICON[ref_.value.type]))
const title = computed(() => (ref_.value.status ? `${ref_.value.type}: ${STATUS_LABEL[ref_.value.status]}` : ref_.value.type))
</script>

<template>
  <button
    type="button" :title="title"
    class="inline-flex h-6 max-w-full items-center gap-1.5 rounded-md border bg-muted/40 px-1.5 font-mono text-[11px] text-foreground hover:bg-muted"
    @click="emit('open', id)"
  >
    <span v-if="ref_.status" class="h-1.5 w-1.5 shrink-0 rounded-full" :class="STATUS_DOT[ref_.status]" aria-hidden="true" />
    <component :is="icon" v-else-if="icon" class="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="truncate">{{ id }}</span>
  </button>
</template>
