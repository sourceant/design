<script setup lang="ts">
import { computed } from 'vue'
import Status from '../components/Status.vue'
import Code from './Code.vue'
import Hint from './Hint.vue'
import Ref from './Ref.vue'
import Sentence from './Sentence.vue'
import { Play } from 'lucide-vue-next'
import type { SpecCodeLink, SpecIR, SpecStatus } from './model'
import { STATUS_LABEL, STATUS_MEANING, STATUS_TONE, filters, shown } from './model'

const props = defineProps<{
  ir: SpecIR
  approved?: boolean
  earlier?: boolean
  linkTo?: (link: SpecCodeLink) => string | undefined
}>()
const emit = defineEmits<{ play: [string] }>()
const filter = defineModel<string>('filter', { default: 'all' })

const chips = computed(() => filters(props.ir, !!props.approved))
const rows = computed(() => shown(props.ir, filter.value))
const meaning = (id: string) => STATUS_MEANING[id as SpecStatus] ?? ''
const DOT: Record<string, string> = { success: 'bg-success', danger: 'bg-destructive', warning: 'bg-warning', info: 'bg-primary', neutral: 'bg-muted-foreground' }
</script>

<template>
  <section class="space-y-3" aria-label="Functional requirements">
    <p class="text-xs text-muted-foreground">Functional requirements, one for each step a flow takes. Time limits on steps are performance requirements and are not listed here.</p>
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Status">
      <component :is="meaning(one.id) ? Hint : 'span'" v-for="one in chips" :key="one.id" :text="meaning(one.id)">
        <button
          type="button" :aria-pressed="filter === one.id"
          class="inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs transition-colors"
          :class="filter === one.id ? 'border-foreground/30 bg-muted font-medium' : 'hover:bg-muted/50'" @click="filter = one.id"
        >
          <span v-if="one.tone" class="h-2 w-2 rounded-full" :class="DOT[one.tone]" aria-hidden="true" />
          {{ one.label }}<span class="text-muted-foreground">{{ one.count }}</span>
        </button>
      </component>
    </div>
    <div class="divide-y rounded-md border bg-card">
      <div v-for="one in rows" :key="one.id" class="grid gap-x-6 gap-y-1 px-4 py-3 text-sm md:grid-cols-[220px_1fr_auto] md:items-center">
        <span class="font-mono text-xs text-muted-foreground">{{ one.id }}</span>
        <div class="min-w-0 space-y-1">
          <p><Sentence :text="one.text" :actors="ir.actors" /></p>
          <div v-if="one.scenarios.length || one.rules.length" class="flex flex-wrap gap-1.5">
            <Ref v-for="rule in one.rules" :id="rule" :key="rule" :ir="ir" />
            <button
              v-for="name in one.scenarios" :key="name" type="button" :title="`Play ${name}`"
              class="inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-mono text-[11px] text-primary hover:bg-primary/10" @click="emit('play', name)"
            >
              <Play class="h-3 w-3" aria-hidden="true" />{{ name }}
            </button>
          </div>
          <Code :requirement="one" :approved="approved" :earlier="earlier" :link-to="linkTo" />
        </div>
        <Hint :text="STATUS_MEANING[one.status]">
          <span tabindex="0" class="rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Status :tone="STATUS_TONE[one.status]" :label="STATUS_LABEL[one.status]" /></span>
        </Hint>
      </div>
      <p v-if="!rows.length" class="px-4 py-6 text-center text-sm text-muted-foreground">None here. Choose All to see every functional requirement.</p>
    </div>
  </section>
</template>
