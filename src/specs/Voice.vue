<script setup lang="ts">
import { computed } from 'vue'
import Button from '../components/Button.vue'
import Notice from '../components/Notice.vue'
import type { NarrationAction, SpecNarration } from './model'
import { narrationNotice } from './model'

const props = defineProps<{ narration: SpecNarration | null | undefined, offers?: NarrationAction[] }>()
const emit = defineEmits<{ act: [NarrationAction] }>()

const notice = computed(() => narrationNotice(props.narration))
const offered = computed(() => {
  const action = notice.value?.action
  return action && (!props.offers || props.offers.includes(action)) ? action : null
})
const LABEL: Record<NarrationAction, string> = { billing: 'Billing', settings: 'Settings', narrate: 'Narrate', retry: 'Retry' }
</script>

<template>
  <Notice v-if="notice" :tone="notice.tone" aria-label="Narration">
    {{ notice.text }}
    <template v-if="offered" #actions>
      <Button size="sm" variant="outline" @click="emit('act', offered)">{{ LABEL[offered] }}</Button>
    </template>
  </Notice>
</template>
