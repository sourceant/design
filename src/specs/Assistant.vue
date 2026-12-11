<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { AtSign, CircleAlert, CircleCheck, CircleHelp, FilePen, FileText, Play, Sparkles, Undo2, Users } from 'lucide-vue-next'
import Button from '../components/Button.vue'
import Composer from '../components/Composer.vue'
import Loading from '../components/Loading.vue'
import Markdown from '../components/Markdown.vue'
import Notice from '../components/Notice.vue'
import type { AssistantAttachment, AssistantBlock, AssistantMessage, AssistantService, SpecDetail, SpecFinding } from './model'
import { suggestionsFor } from './model'

/** The assistant beside a spec. It reads and changes the spec with tools,
 * and every edit can be undone. `service` is how the application reaches the
 * conversation: the same three calls on any backend. */

const props = defineProps<{ id: string, spec: SpecDetail | null, service: AssistantService }>()
const emit = defineEmits<{ changed: [SpecDetail | null], play: [string], review: [] }>()

const messages = ref<AssistantMessage[]>([])
const text = ref('')
const attachments = ref<AssistantAttachment[]>([])
const busy = ref(false)
const failure = ref('')
const thread = ref<HTMLElement | null>(null)

const review = computed(() => props.spec?.review ?? {})
const findings = computed(() => review.value.findings ?? [])
const lastQuestion = computed(() => {
  const last = messages.value.at(-1)
  const block = last?.role === 'assistant' ? last.blocks.at(-1) : undefined
  return block?.type === 'question' ? block : null
})
const mentions = computed(() => {
  const ir = props.spec?.compiled
  if (!ir) return []
  return [
    ...(ir.scenarios ?? []).map(one => ({ id: one.id, label: one.title, detail: one.title })),
    ...(ir.requirements ?? []).map(one => ({ id: one.id, label: one.text, detail: one.text })),
  ]
})
const suggestions = computed(() => suggestionsFor(props.spec))
const counts = (list: SpecFinding[]) => (['blocker', 'major', 'nit'] as const)
  .map(severity => ({ severity, count: list.filter(one => (one.severity ?? 'nit') === severity && !one.resolution).length }))
  .filter(one => one.count)
const COUNT_PILL = { blocker: 'bg-destructive/15 text-destructive', major: 'bg-warning/15 text-warning', nit: 'bg-muted text-muted-foreground' }
const diffLine = (line: string) => {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) return 'text-muted-foreground'
  if (line.startsWith('+')) return 'bg-success/10 text-success'
  if (line.startsWith('-')) return 'bg-destructive/10 text-destructive'
  return 'text-muted-foreground'
}
const latestProposal = computed(() => {
  for (let at = messages.value.length - 1; at >= 0; at -= 1) {
    const found = messages.value[at]!.blocks.findLast(block => block.type === 'proposal')
    if (found) return { message: at, block: found }
  }
  return null
})
const said = (error: unknown, fallback: string) => (error instanceof Error && error.message) || fallback

async function scrollDown() {
  await nextTick()
  thread.value?.scrollTo({ top: thread.value.scrollHeight })
}

async function load() {
  try {
    messages.value = (await props.service.conversation(props.id)) ?? []
    await scrollDown()
  } catch (error) {
    failure.value = said(error, 'Could not load the conversation')
  }
}

async function send(message: string, attached: AssistantAttachment[] = []) {
  if (!message?.trim() || busy.value) return
  busy.value = true
  failure.value = ''
  const kept = { text: text.value, attachments: attachments.value }
  text.value = ''
  attachments.value = []
  messages.value.push({ id: -1, role: 'user', author: '', body: message, blocks: [], attachments: attached, status: 'succeeded', error: null, created_at: '' })
  await scrollDown()
  try {
    const pair = await props.service.say(props.id, message, attached)
    messages.value.splice(-1, 1, ...pair)
    const answered = pair.at(-1)
    if (answered?.blocks.some(block => block.type === 'edit' || block.type === 'proposal')) emit('changed', null)
    const played = answered?.blocks.filter(block => block.type === 'play').at(-1)
    if (played?.type === 'play') emit('play', played.scenario)
  } catch (error) {
    messages.value.pop()
    text.value = kept.text
    attachments.value = kept.attachments
    failure.value = said(error, 'The assistant could not answer')
  } finally {
    busy.value = false
    await scrollDown()
  }
}

async function undo(block: Extract<AssistantBlock, { type: 'edit' }>) {
  if (!block.previous || busy.value) return
  busy.value = true
  try {
    emit('changed', await props.service.revert(props.id, block.previous))
  } catch (error) {
    failure.value = said(error, 'Could not undo that edit')
  } finally {
    busy.value = false
  }
}

const current = (revision: string) => revision === props.spec?.current_revision

watch(() => props.id, load)
onMounted(load)
defineExpose({ send, attach: (target: string) => {
  if (!attachments.value.some(one => one.type === 'reference' && one.target === target)) attachments.value = [...attachments.value, { type: 'reference', target }]
} })
</script>

<template>
  <section aria-label="Assistant" class="flex min-h-0 flex-col overflow-hidden rounded-lg border bg-card">
    <div ref="thread" aria-label="Thread" class="min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden p-4 text-sm">
      <p v-if="!messages.length && !busy" class="text-muted-foreground">
        Ask about this spec or describe a change. Every edit is compiled, its scenarios run, and fresh readers check it.
      </p>
      <div v-for="(message, at) in messages" :key="`${message.id}-${at}`" :class="message.role === 'user' ? 'flex flex-col items-end gap-1.5' : 'space-y-2.5'">
        <template v-if="message.role === 'user'">
          <p class="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-sm border border-primary/20 bg-primary/10 px-3.5 py-2 leading-6">{{ message.body }}</p>
          <div v-if="message.attachments.length" class="flex flex-wrap justify-end gap-1">
            <span v-for="(block, index) in message.attachments" :key="index" class="inline-flex h-6 items-center gap-1 rounded-full border bg-muted/50 px-2 text-[11px] text-muted-foreground">
              <template v-if="block.type === 'file'"><FileText class="h-3 w-3" />{{ block.name }}</template>
              <template v-else-if="block.type === 'reference'"><AtSign class="h-3 w-3 text-primary" /><span class="font-mono text-foreground">{{ block.target }}</span></template>
            </span>
          </div>
        </template>
        <template v-else>
          <template v-for="(block, index) in message.blocks" :key="index">
            <div v-if="block.type === 'step'" class="flex items-center gap-2 text-xs text-muted-foreground">
              <CircleCheck v-if="block.ok" class="h-3.5 w-3.5 text-success" /><CircleAlert v-else class="h-3.5 w-3.5 text-destructive" />
              <span>{{ block.label }}</span>
            </div>
            <button
              v-else-if="block.type === 'play'" type="button"
              class="inline-flex h-7 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/15" @click="emit('play', block.scenario)"
            >
              <Play class="h-3.5 w-3.5" />Played {{ block.scenario }}
            </button>
            <div v-else-if="block.type === 'edit'" class="overflow-hidden rounded-lg border">
              <div class="flex items-center gap-2 border-b bg-muted/40 px-3 py-2">
                <FilePen class="h-4 w-4 text-primary" aria-hidden="true" />
                <span class="min-w-0 flex-1 truncate font-medium">{{ block.reason }}</span>
                <Button v-if="block.previous && current(block.revision)" size="sm" variant="ghost" class="h-7" :disabled="busy" @click="undo(block)">
                  <Undo2 class="mr-1 h-3.5 w-3.5" />Undo
                </Button>
              </div>
              <pre class="max-h-48 overflow-auto py-1 font-mono text-[11px] leading-5"><span v-for="(line, n) in block.diff.split('\n')" :key="n" class="block px-3" :class="diffLine(line)">{{ line || ' ' }}</span></pre>
              <div class="flex items-center gap-2 border-t px-3 py-1.5 text-xs">
                <span class="h-2 w-2 rounded-full" :class="block.passed === block.scenarios && !block.errors ? 'bg-success' : 'bg-destructive'" />
                <span class="text-muted-foreground">{{ block.passed }}/{{ block.scenarios }} scenarios pass<template v-if="block.errors"> · {{ block.errors }} errors</template></span>
              </div>
            </div>
            <div v-else-if="block.type === 'proposal'" class="space-y-2" aria-label="Review">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <Users class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span class="font-medium">Fresh readers</span>
                <span v-for="one in counts(latestProposal?.block === block ? findings : block.findings)" :key="one.severity" class="rounded-full px-2 py-0.5 font-medium" :class="COUNT_PILL[one.severity]">{{ one.count }} {{ one.severity }}</span>
                <span v-if="!block.findings.length" class="rounded-full bg-success/15 px-2 py-0.5 font-medium text-success">Clear</span>
                <span class="ml-auto flex gap-1 font-mono text-[11px]">
                  <span v-if="block.changes.new.length" class="text-success">+{{ block.changes.new.length }}</span>
                  <span v-if="block.changes.changed.length" class="text-warning">~{{ block.changes.changed.length }}</span>
                  <span v-if="block.changes.retired.length" class="text-destructive">−{{ block.changes.retired.length }}</span>
                </span>
              </div>
              <Notice v-if="block.unread.length" tone="warning">Incomplete review: {{ block.unread.join(', ') }} did not answer.</Notice>
              <button v-if="block.findings.length" type="button" class="text-xs font-medium text-primary hover:underline" @click="emit('review')">Open review</button>
            </div>
            <div v-else-if="block.type === 'question'" class="flex gap-2.5 rounded-lg border border-primary/25 bg-primary/5 p-3">
              <CircleHelp class="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <p class="font-medium leading-6">{{ block.question }}</p>
            </div>
          </template>
          <Markdown v-if="message.body" :source="message.body" class="text-sm leading-6" />
          <p v-if="message.status === 'failed'" class="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <CircleAlert class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Not answered: {{ message.error ?? 'the assistant stopped' }}
          </p>
        </template>
      </div>

      <div v-if="lastQuestion?.options?.length" class="grid gap-2">
        <button
          v-for="option in lastQuestion.options" :key="option" type="button" :disabled="busy"
          class="rounded-lg border px-3 py-2 text-left text-sm leading-5 hover:border-primary/40 hover:bg-muted/50 disabled:opacity-50" @click="send(option)"
        >
          {{ option }}
        </button>
      </div>
      <Loading v-if="busy" label="Working" />
    </div>

    <div class="space-y-2 border-t p-3">
      <p v-if="failure" role="alert" class="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
        <CircleAlert class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Not sent: {{ failure }}
      </p>
      <div v-if="!busy && !lastQuestion" class="flex flex-wrap gap-1.5" aria-label="Suggestions">
        <button
          v-for="one in suggestions" :key="one" type="button"
          class="inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground" @click="send(one)"
        >
          <Sparkles class="h-3 w-3 text-primary" aria-hidden="true" />{{ one }}
        </button>
      </div>
      <Composer
        v-model="text" v-model:attachments="attachments" class="shadow-none"
        :busy="busy" :mentions="mentions" placeholder="Ask, or describe a change. @ to mention"
        @send="send" @error="(message: string) => (failure = message)"
      />
    </div>
  </section>
</template>
