<script setup lang="ts">
import { computed } from 'vue'
import Button from '../components/Button.vue'
import Empty from '../components/Empty.vue'
import Finding from './Finding.vue'
import { CircleHelp, CircleDashed, TriangleAlert, Users } from 'lucide-vue-next'
import type { FindingSeverity, SpecDetail, SpecFinding, SpecQuestion } from './model'
import { openFindings, reviewStateOf, short } from './model'

const props = defineProps<{ spec: SpecDetail, busy?: boolean, readonly?: boolean }>()
const emit = defineEmits<{ fix: [SpecFinding], contest: [SpecFinding], answer: [SpecQuestion], review: [] }>()

const review = computed(() => props.spec.review ?? {})
const state = computed(() => reviewStateOf(props.spec))
const revision = computed(() => short(review.value.revision ?? props.spec.revision ?? props.spec.current_revision))
const findings = computed(() => review.value.findings ?? [])
const questions = computed(() => props.spec.compiled?.questions ?? [])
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
const open = computed(() => openFindings(findings.value).length)
const clear = computed(() => state.value === 'reviewed' && !open.value && !questions.value.length)
</script>

<template>
  <section class="mx-auto max-w-3xl space-y-6 py-2" aria-label="Review">
    <div v-if="state === 'unreviewed'" class="flex items-start gap-3 rounded-lg border bg-card p-4">
      <CircleDashed class="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div class="min-w-0 flex-1 space-y-1 text-sm">
        <p class="font-medium">Not reviewed</p>
        <p class="text-muted-foreground">No fresh readers have checked revision {{ revision }}. A review reads it without the conversation and lists what is unclear, missing or not asked for.</p>
      </div>
      <Button v-if="!readonly" size="sm" class="h-7 shrink-0" :disabled="busy" @click="emit('review')">Review</Button>
    </div>
    <div v-else-if="state === 'incomplete'" class="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4">
      <TriangleAlert class="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
      <div class="min-w-0 flex-1 space-y-1 text-sm">
        <p class="font-medium">Review incomplete</p>
        <p class="text-muted-foreground">
          Fresh readers checked revision {{ revision }}, but {{ (review.unread ?? []).join(', ') }} could not answer, so what they look for is unchecked.
          {{ open }} of {{ findings.length }} findings still open.
        </p>
      </div>
      <Button v-if="!readonly" size="sm" class="h-7 shrink-0" :disabled="busy" @click="emit('review')">Review</Button>
    </div>
    <div v-else class="flex items-start gap-3 rounded-lg border bg-card p-4">
      <Users class="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <div class="space-y-1 text-sm">
        <p class="font-medium">Fresh readers checked revision {{ revision }} without the conversation.</p>
        <p class="text-muted-foreground">
          <template v-if="review.request">They judged it against: "{{ review.request }}". </template>
          <template v-if="findings.length">{{ open }} of {{ findings.length }} still open. Fix sends one to the assistant; Contest keeps it as an accepted trade-off.</template>
          <template v-else>No findings.</template>
        </p>
      </div>
    </div>

    <Empty v-if="clear" title="Clear" compact>No findings on this revision and the spec asks no questions.</Empty>

    <div v-if="questions.length" class="space-y-3">
      <div>
        <h3 class="text-sm font-semibold">Questions <span class="font-normal text-muted-foreground">{{ questions.length }}</span></h3>
        <p class="text-xs text-muted-foreground">What the spec cannot decide without a person.</p>
      </div>
      <div v-for="question in questions" :key="question.id" class="flex gap-3 rounded-lg border p-3">
        <CircleHelp class="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p class="min-w-0 flex-1 text-sm leading-6">{{ question.text }}</p>
        <Button v-if="!readonly" size="sm" class="h-7" :disabled="busy" @click="emit('answer', question)">Answer</Button>
      </div>
    </div>

    <div v-for="group in groups" :key="group.severity" class="space-y-3">
      <div>
        <h3 class="text-sm font-semibold">{{ LABEL[group.severity] }} <span class="font-normal text-muted-foreground">{{ group.items.length }}</span></h3>
        <p class="text-xs text-muted-foreground">{{ HINT[group.severity] }}</p>
      </div>
      <Finding
        v-for="finding in group.items" :key="`${finding.target}-${finding.text}`"
        :finding="finding" :ir="spec.compiled" :busy="busy" :readonly="readonly" @fix="emit('fix', finding)" @contest="emit('contest', finding)"
      />
    </div>
  </section>
</template>
