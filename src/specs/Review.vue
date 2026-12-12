<script setup lang="ts">
import { computed } from 'vue'
import Empty from '../components/Empty.vue'
import Finding from './Finding.vue'
import { Users } from 'lucide-vue-next'
import type { FindingSeverity, SpecDetail, SpecFinding } from './model'

const props = defineProps<{ spec: SpecDetail, busy?: boolean }>()
const emit = defineEmits<{ fix: [SpecFinding], contest: [SpecFinding] }>()

const review = computed(() => props.spec.review ?? {})
const findings = computed(() => review.value.findings ?? [])
const ORDER: FindingSeverity[] = ['blocker', 'major', 'nit']
const LABEL: Record<FindingSeverity, string> = { blocker: 'Blockers', major: 'Major', nit: 'Nits' }
const HINT: Record<FindingSeverity, string> = {
  blocker: 'Approval waits until each one is fixed or contested.',
  major: 'Real gaps a person should decide on.',
  nit: 'Wording, naming or test details.',
}
const groups = computed(() => ORDER
  .map(severity => ({ severity, items: findings.value.filter(one => (one.severity ?? 'nit') === severity) }))
  .filter(one => one.items.length))
const open = computed(() => findings.value.filter(one => !one.resolution).length)
</script>

<template>
  <section class="mx-auto max-w-3xl space-y-6 py-2" aria-label="Review">
    <div class="flex items-start gap-3 rounded-lg border bg-card p-4">
      <Users class="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <div class="space-y-1 text-sm">
        <p class="font-medium">Fresh readers checked revision {{ (review.revision ?? spec.current_revision).slice(0, 12) }} without the conversation.</p>
        <p class="text-muted-foreground">
          <template v-if="review.request">They judged it against: "{{ review.request }}". </template>
          {{ open }} of {{ findings.length }} still open. Fix sends one to the assistant; Contest keeps it as an accepted trade-off.
        </p>
      </div>
    </div>

    <Empty v-if="!findings.length" title="Clear" compact>No findings on this revision.</Empty>

    <div v-for="group in groups" :key="group.severity" class="space-y-3">
      <div>
        <h3 class="text-sm font-semibold">{{ LABEL[group.severity] }} <span class="font-normal text-muted-foreground">{{ group.items.length }}</span></h3>
        <p class="text-xs text-muted-foreground">{{ HINT[group.severity] }}</p>
      </div>
      <Finding
        v-for="finding in group.items" :key="`${finding.target}-${finding.text}`"
        :finding="finding" :ir="spec.compiled" :busy="busy" @fix="emit('fix', finding)" @contest="emit('contest', finding)"
      />
    </div>
  </section>
</template>
