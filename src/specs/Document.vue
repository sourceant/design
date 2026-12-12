<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from '../components/Button.vue'
import Sentence from './Sentence.vue'
import { Download } from 'lucide-vue-next'
import type { SpecIR, SpecStatus } from './model'
import { STATUS_LABEL, verifyFor } from './model'
import { ACTOR_LOOK, STATUS_DOT } from './visuals'

interface Constraint { id: string, text: string, when?: string, actor?: string, category?: string }
type FullIR = SpecIR & { rules?: Constraint[], policies?: Constraint[], invariants?: Constraint[], qualities?: Constraint[] }

const props = defineProps<{ ir: SpecIR, title: string, revision: string, markdown?: string | null }>()
const emit = defineEmits<{ play: [string] }>()
const ir = computed(() => props.ir as FullIR)
const root = ref<HTMLElement | null>(null)

const MARK: Record<SpecStatus, string> = {
  met: 'bg-emerald-200 text-emerald-950 dark:bg-emerald-400/25 dark:text-emerald-100',
  not_met: 'bg-red-200 text-red-950 dark:bg-red-400/30 dark:text-red-100',
  pending: 'bg-yellow-200 text-yellow-950 dark:bg-yellow-300/25 dark:text-yellow-100',
  simulated: 'bg-sky-200 text-sky-950 dark:bg-sky-400/25 dark:text-sky-100',
  uncovered: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-600/50 dark:text-zinc-100',
}
const HUE = {
  actors: { badge: 'bg-sky-500 text-white', head: 'bg-sky-50 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200', text: 'text-sky-600 dark:text-sky-300' },
  flows: { badge: 'bg-violet-500 text-white', head: 'bg-violet-50 text-violet-800 dark:bg-violet-400/10 dark:text-violet-200', text: 'text-violet-600 dark:text-violet-300' },
  constraints: { badge: 'bg-indigo-500 text-white', head: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-400/10 dark:text-indigo-200', text: 'text-indigo-600 dark:text-indigo-300' },
  data: { badge: 'bg-teal-500 text-white', head: 'bg-teal-50 text-teal-800 dark:bg-teal-400/10 dark:text-teal-200', text: 'text-teal-600 dark:text-teal-300' },
  scenarios: { badge: 'bg-emerald-500 text-white', head: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200', text: 'text-emerald-600 dark:text-emerald-300' },
  questions: { badge: 'bg-amber-500 text-white', head: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200', text: 'text-amber-600 dark:text-amber-300' },
} as const
const hueOf = (id: string) => HUE[id as keyof typeof HUE]
const TYPE_INK: Record<string, string> = {
  Rule: 'text-indigo-700 dark:text-indigo-300',
  Policy: 'text-teal-700 dark:text-teal-300',
  Invariant: 'text-violet-700 dark:text-violet-300',
  Quality: 'text-orange-700 dark:text-orange-300',
}

const functional = computed(() => props.ir.requirements.filter(one => one.type === 'functional'))
const byStep = computed(() => new Map(functional.value.map(one => [`${one.flow}.${one.step}`, one])))
const total = computed(() => Object.values(props.ir.summary).reduce((sum, n) => sum + n, 0) || 1)
const ORDER: SpecStatus[] = ['met', 'not_met', 'pending', 'simulated', 'uncovered']
const constraints = computed(() => [
  ...(ir.value.rules ?? []).map(one => ({ ...one, type: 'Rule' })),
  ...(ir.value.policies ?? []).map(one => ({ ...one, type: 'Policy' })),
  ...(ir.value.invariants ?? []).map(one => ({ ...one, type: 'Invariant' })),
  ...(ir.value.qualities ?? []).map(one => ({ ...one, type: 'Quality' })),
])

const scenarioStatus = (name: string): SpecStatus => {
  const run = props.ir.runs.find(one => one.scenario === name)
  const verified = verifyFor(props.ir, name)?.result
  if (verified === 'failed' || (run && !run.passed)) return 'not_met'
  if (verified === 'passed') return 'met'
  if (verified === 'pending') return 'pending'
  return 'simulated'
}
const SCENARIO_LABEL: Record<SpecStatus, string> = { met: 'Tested', not_met: 'Failing', pending: 'Pending', simulated: 'Simulated', uncovered: 'Uncovered' }

const sections = computed(() => [
  { id: 'actors', label: 'Actors', count: props.ir.actors.length, tone: '' },
  { id: 'flows', label: 'Behaviour', count: functional.value.length, alert: functional.value.filter(one => one.status === 'not_met').length },
  { id: 'constraints', label: 'Constraints', count: constraints.value.length },
  { id: 'data', label: 'Data', count: props.ir.entities?.length ?? 0 },
  { id: 'scenarios', label: 'Scenarios', count: props.ir.runs.length, alert: props.ir.runs.filter(one => scenarioStatus(one.scenario) === 'not_met').length },
  { id: 'questions', label: 'Questions', count: props.ir.questions.length, warn: props.ir.questions.length },
].filter(one => one.count).map((one, index) => ({ ...one, number: index + 1 })))
const numberOf = (id: string) => sections.value.find(one => one.id === id)?.number

function jump(id: string) {
  root.value?.querySelector(`#doc-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function download() {
  if (!props.markdown) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([props.markdown], { type: 'text/markdown' }))
  link.download = `${props.title}.md`
  link.click()
  URL.revokeObjectURL(link.href)
}
</script>

<template>
  <div ref="root" class="flex justify-center gap-10 py-6">
    <nav aria-label="Contents" class="sticky top-0 hidden w-48 shrink-0 self-start text-sm xl:block">
      <div class="mb-2 text-[11px] uppercase tracking-wider text-muted-foreground">Contents</div>
      <button
        v-for="one in sections" :key="one.id" type="button"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-muted-foreground hover:bg-muted hover:text-foreground" @click="jump(one.id)"
      >
        <span class="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold" :class="hueOf(one.id)?.badge">{{ one.number }}</span>
        <span class="flex-1">{{ one.label }}</span>
        <span v-if="one.alert" class="rounded px-1.5 text-[11px] font-semibold" :class="MARK.not_met">{{ one.alert }}</span>
        <span v-else-if="one.warn" class="rounded px-1.5 text-[11px] font-semibold" :class="MARK.pending">{{ one.warn }}</span>
        <span v-else class="text-[11px]">{{ one.count }}</span>
      </button>
      <Button v-if="markdown" variant="outline" size="sm" class="mt-4 w-full" @click="download"><Download class="mr-2 h-3.5 w-3.5" />Markdown</Button>
    </nav>

    <article class="spec-paper w-full max-w-[780px] rounded-sm bg-white px-8 py-10 text-zinc-800 shadow-xl ring-1 ring-black/5 sm:px-14 sm:py-14 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-white/10">
      <header class="border-b border-zinc-200 pb-8 dark:border-zinc-700">
        <div class="font-mono text-xs text-zinc-500 dark:text-zinc-400">Requirements · v{{ ir.system.version }} · {{ revision.slice(0, 12) }}</div>
        <h1 class="mt-2 text-[1.75rem] font-bold leading-tight text-zinc-950 dark:text-white">{{ title }}</h1>
        <p class="mt-3 text-[0.95rem] leading-7">{{ ir.system.purpose }}</p>
        <p class="mt-5 text-sm leading-7" aria-label="Summary">
          Of {{ functional.length }} requirements,
          <template v-for="(status, index) in ORDER.filter(one => ir.summary[one])" :key="status">
            <mark class="rounded px-1.5 py-0.5 font-semibold" :class="MARK[status]">{{ ir.summary[status] }} {{ STATUS_LABEL[status].toLowerCase() }}</mark><template v-if="index < ORDER.filter(one => ir.summary[one]).length - 1">, </template>
          </template>.
        </p>
        <div class="mt-3 flex h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <span v-for="status in ORDER" :key="status" :class="STATUS_DOT[status]" :style="{ width: `${(ir.summary[status] ?? 0) / total * 100}%` }" />
        </div>
      </header>

      <section id="doc-actors" class="scroll-mt-4 pt-10">
        <h2 class="doc-h2"><span class="doc-num" :class="HUE.actors.badge">{{ numberOf('actors') }}</span>Actors</h2>
        <table class="doc-table">
          <thead :class="HUE.actors.head"><tr><th>Actor</th><th>Type</th><th>Role</th></tr></thead>
          <tbody>
            <tr v-for="actor in ir.actors" :key="actor.id">
              <td class="whitespace-nowrap font-semibold" :class="ACTOR_LOOK[actor.type].text">
                <component :is="ACTOR_LOOK[actor.type].icon" class="mr-1.5 inline h-4 w-4 align-[-3px]" aria-hidden="true" />{{ actor.name }}
              </td>
              <td class="text-zinc-500 dark:text-zinc-400">{{ actor.type }}</td>
              <td>{{ actor.role }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-for="(flow, at) in ir.flows" :id="at === 0 ? 'doc-flows' : undefined" :key="flow.id" class="scroll-mt-4 pt-10">
        <h2 class="doc-h2"><span class="doc-num" :class="HUE.flows.badge">{{ numberOf('flows') }}<template v-if="ir.flows.length > 1">.{{ at + 1 }}</template></span>{{ flow.title }}</h2>
        <p v-if="flow.trigger" class="doc-p">This begins when <Sentence :text="flow.trigger" :actors="ir.actors" />.</p>
        <ol class="mt-4 space-y-4">
          <li v-for="(step, index) in flow.steps" :key="step.name" class="grid grid-cols-[2rem_1fr] gap-x-2">
            <span class="pt-0.5 text-right font-mono text-sm font-semibold" :class="HUE.flows.text">{{ index + 1 }}.</span>
            <div>
              <p class="doc-p">
                <Sentence :text="byStep.get(`${flow.id}.${step.name}`)?.text ?? step.action" :actors="ir.actors" />
                <mark v-if="byStep.get(`${flow.id}.${step.name}`)" class="ml-1.5 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold" :class="MARK[byStep.get(`${flow.id}.${step.name}`)!.status]">
                  {{ STATUS_LABEL[byStep.get(`${flow.id}.${step.name}`)!.status] }}
                </mark>
              </p>
              <p class="mt-1 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                <span class="font-mono font-medium" :class="HUE.flows.text">FR-{{ flow.id }}.{{ step.name }}</span>
                <template v-if="step.rules.length"> · enforces <span v-for="(rule, n) in step.rules" :key="rule" class="font-mono font-medium text-indigo-700 dark:text-indigo-300">{{ rule }}<template v-if="n < step.rules.length - 1">, </template></span></template>
                <template v-if="byStep.get(`${flow.id}.${step.name}`)?.scenarios.length"> · seen in
                  <template v-for="(name, n) in byStep.get(`${flow.id}.${step.name}`)!.scenarios" :key="name">
                    <a href="#" class="font-mono text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary" @click.prevent="emit('play', name)">{{ name }}</a><template v-if="n < byStep.get(`${flow.id}.${step.name}`)!.scenarios.length - 1">, </template>
                  </template>
                </template>
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section v-if="constraints.length" id="doc-constraints" class="scroll-mt-4 pt-10">
        <h2 class="doc-h2"><span class="doc-num" :class="HUE.constraints.badge">{{ numberOf('constraints') }}</span>Constraints</h2>
        <dl class="space-y-4">
          <div v-for="one in constraints" :key="one.id">
            <dt class="text-xs">
              <span class="font-semibold uppercase tracking-wide" :class="TYPE_INK[one.type]">{{ one.type }}</span>
              <span class="ml-2 font-mono text-zinc-500 dark:text-zinc-400">{{ one.id }}</span>
            </dt>
            <dd class="doc-p">
              <Sentence :text="one.text" :actors="ir.actors" />
              <code v-if="one.when" class="ml-1 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{{ one.when }}</code>
            </dd>
          </div>
        </dl>
      </section>

      <section v-if="ir.entities?.length" id="doc-data" class="scroll-mt-4 pt-10">
        <h2 class="doc-h2"><span class="doc-num" :class="HUE.data.badge">{{ numberOf('data') }}</span>Data</h2>
        <table class="doc-table">
          <thead :class="HUE.data.head"><tr><th>Record</th><th>Field</th><th>Values</th></tr></thead>
          <tbody>
            <template v-for="entity in ir.entities" :key="entity.id">
              <tr v-for="(field, n) in entity.fields" :key="`${entity.id}.${field.name}`">
                <td v-if="n === 0" :rowspan="entity.fields.length" class="align-top">
                  <div class="font-semibold" :class="HUE.data.text">{{ entity.id }}</div>
                  <div class="text-xs text-zinc-500 dark:text-zinc-400">{{ entity.description }}</div>
                </td>
                <td class="font-mono text-xs">{{ field.name }}</td>
                <td class="text-xs">
                  <template v-if="field.values.length">
                    <span v-for="value in field.values" :key="value" class="mr-1 inline-block rounded bg-teal-100 px-1.5 font-mono text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">{{ value }}</span>
                  </template>
                  <span v-else class="text-zinc-500 dark:text-zinc-400">{{ field.type }}</span>
                </td>
              </tr>
              <tr v-if="!entity.fields.length">
                <td class="font-semibold">{{ entity.id }}</td><td colspan="2" class="text-xs text-zinc-500">{{ entity.description }}</td>
              </tr>
            </template>
          </tbody>
        </table>
      </section>

      <section v-if="ir.runs.length" id="doc-scenarios" class="scroll-mt-4 pt-10">
        <h2 class="doc-h2"><span class="doc-num" :class="HUE.scenarios.badge">{{ numberOf('scenarios') }}</span>Scenarios</h2>
        <table class="doc-table">
          <thead :class="HUE.scenarios.head"><tr><th>Scenario</th><th>What happens</th><th>Ends</th><th>Result</th></tr></thead>
          <tbody>
            <tr v-for="run in ir.runs" :key="run.scenario">
              <td><a href="#" class="font-mono text-xs text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary" @click.prevent="emit('play', run.scenario)">{{ run.scenario }}</a></td>
              <td>{{ ir.scenarios.find(one => one.id === run.scenario)?.title }}</td>
              <td class="whitespace-nowrap font-mono text-xs font-medium" :class="HUE.scenarios.text">{{ run.outcome ?? 'open' }}</td>
              <td><mark class="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold" :class="MARK[scenarioStatus(run.scenario)]">{{ SCENARIO_LABEL[scenarioStatus(run.scenario)] }}</mark></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="ir.questions.length" id="doc-questions" class="scroll-mt-4 pt-10">
        <h2 class="doc-h2"><span class="doc-num" :class="HUE.questions.badge">{{ numberOf('questions') }}</span>Open questions</h2>
        <div class="space-y-3">
          <p v-for="one in ir.questions" :key="one.id" class="rounded-sm border-y border-amber-300 bg-amber-50 px-4 py-2.5 text-sm leading-6 text-amber-950 dark:border-amber-400/30 dark:bg-amber-300/10 dark:text-amber-100">
            <span class="mr-2 font-mono text-xs font-semibold text-amber-700 dark:text-amber-300">{{ one.id }}</span>{{ one.text }}
          </p>
        </div>
      </section>
    </article>
  </div>
</template>

<style scoped>
.spec-paper { font-family: 'Manrope', 'Inter', system-ui, sans-serif; }
.spec-paper :deep(.doc-h2) { display: flex; gap: 0.75rem; align-items: baseline; margin-bottom: 1rem; font-size: 1.15rem; font-weight: 600; line-height: 1.35; }
.spec-paper :deep(.doc-num) { display: inline-flex; align-items: center; justify-content: center; min-width: 1.4rem; height: 1.4rem; padding: 0 0.35rem; border-radius: 9999px; font-size: 0.7rem; font-weight: 700; align-self: center; }
.spec-paper :deep(.doc-table thead th:first-child) { padding-left: 0.75rem; }
.spec-paper :deep(.doc-table tbody td:first-child) { padding-left: 0.75rem; }
.spec-paper :deep(.doc-p) { font-size: 0.875rem; line-height: 1.7; }
.spec-paper :deep(.doc-table) { width: 100%; border-collapse: collapse; font-size: 0.8125rem; line-height: 1.55; }
.spec-paper :deep(.doc-table th) { text-align: left; font-size: 0.7rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: rgb(113 113 122); border-bottom: 2px solid rgb(228 228 231); padding: 0.5rem 1rem 0.5rem 0; }
.spec-paper :deep(.doc-table td) { border-bottom: 1px solid rgb(228 228 231); padding: 0.6rem 1rem 0.6rem 0; vertical-align: top; }
:global(.dark) .spec-paper :deep(.doc-table th) { border-bottom-color: rgb(63 63 70); color: rgb(161 161 170); }
:global(.dark) .spec-paper :deep(.doc-table td) { border-bottom-color: rgb(39 39 42); }
</style>
