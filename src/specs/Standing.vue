<script setup lang="ts">
import { computed } from 'vue'
import Notice from '../components/Notice.vue'
import type { SpecDetail } from './model'
import { revisionNotice } from './model'

const props = defineProps<{ spec: SpecDetail | null | undefined }>()
const notice = computed(() => revisionNotice(props.spec))
</script>

<template>
  <Notice v-if="notice" :tone="notice.tone" aria-label="Approval">
    {{ notice.text }}
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </Notice>
</template>
