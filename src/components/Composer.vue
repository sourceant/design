<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { ArrowUp, AtSign, FileText, Loader2, Paperclip, X } from 'lucide-vue-next'
import Button from './Button.vue'

export type ComposerAttachment =
  | { type: 'file', name: string, content: string }
  | { type: 'reference', target: string }

export interface ComposerMention { id: string, label: string, detail?: string }

const props = withDefaults(defineProps<{
  placeholder?: string
  busy?: boolean
  mentions?: ComposerMention[]
  accept?: string
  maxFileChars?: number
  attach?: boolean
}>(), {
  placeholder: 'Ask anything',
  busy: false,
  mentions: () => [],
  accept: '.md,.txt,.csv,.json,.yaml,.yml,.flow,.feature,.log',
  maxFileChars: 100_000,
  attach: true,
})

const text = defineModel<string>({ default: '' })
const attachments = defineModel<ComposerAttachment[]>('attachments', { default: () => [] })
const emit = defineEmits<{ send: [string, ComposerAttachment[]], error: [string] }>()

const area = ref<HTMLTextAreaElement | null>(null)
const picker = ref<HTMLInputElement | null>(null)
const query = ref<string | null>(null)
const active = ref(0)
const uid = useId()

const matches = computed(() => {
  if (query.value === null) return []
  const q = query.value.toLowerCase()
  const taken = new Set(attachments.value.flatMap(one => (one.type === 'reference' ? [one.target] : [])))
  return props.mentions
    .filter(one => !taken.has(one.id) && (one.id.toLowerCase().includes(q) || one.label.toLowerCase().includes(q)))
    .slice(0, 8)
})
const canSend = computed(() => !props.busy && !!text.value.trim())

function resize() {
  const el = area.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 220)}px`
}

function track() {
  const el = area.value
  if (!el) return
  const before = text.value.slice(0, el.selectionStart)
  const at = before.match(/(?:^|\s)@([\w.-]*)$/)
  query.value = at ? at[1] ?? '' : null
  active.value = 0
}

function mention(one: ComposerMention) {
  const el = area.value
  const end = el?.selectionStart ?? text.value.length
  const start = text.value.slice(0, end).lastIndexOf('@')
  text.value = `${text.value.slice(0, start)}${text.value.slice(end)}`.replace(/ {2,}/g, ' ')
  attachments.value = [...attachments.value, { type: 'reference', target: one.id }]
  query.value = null
  nextTick(() => { area.value?.focus(); resize() })
}

function startMention() {
  text.value = `${text.value}${text.value && !text.value.endsWith(' ') ? ' ' : ''}@`
  nextTick(() => {
    area.value?.focus()
    area.value?.setSelectionRange(text.value.length, text.value.length)
    track()
  })
}

async function addFiles(event: Event) {
  const files = [...((event.target as HTMLInputElement).files ?? [])]
  for (const file of files) {
    const content = await file.text()
    if (content.length > props.maxFileChars) {
      emit('error', `${file.name} is longer than ${props.maxFileChars.toLocaleString()} characters`)
      continue
    }
    attachments.value = [...attachments.value, { type: 'file', name: file.name, content }]
  }
  if (picker.value) picker.value.value = ''
}

function remove(index: number) {
  attachments.value = attachments.value.filter((_, at) => at !== index)
}

function send() {
  if (!canSend.value) return
  emit('send', text.value.trim(), attachments.value)
}

function keydown(event: KeyboardEvent) {
  if (matches.value.length) {
    if (event.key === 'ArrowDown') { event.preventDefault(); active.value = (active.value + 1) % matches.value.length; return }
    if (event.key === 'ArrowUp') { event.preventDefault(); active.value = (active.value + matches.value.length - 1) % matches.value.length; return }
    if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); mention(matches.value[active.value]!); return }
    if (event.key === 'Escape') { query.value = null; return }
  }
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    send()
  }
}

const label = (one: ComposerAttachment) => (one.type === 'file' ? one.name : props.mentions.find(m => m.id === one.target)?.id ?? one.target)

watch(text, () => nextTick(resize))
defineExpose({ focus: () => area.value?.focus(), send })
</script>

<template>
  <form class="relative rounded-xl border bg-card shadow-lg focus-within:border-primary/50" aria-label="Composer" @submit.prevent="send">
    <ul
      v-if="matches.length" :id="`${uid}-mentions`" role="listbox" aria-label="Mentions"
      class="absolute bottom-full left-2 mb-2 max-h-64 w-80 overflow-y-auto rounded-md border bg-popover p-1 text-sm shadow-lg"
    >
      <li
        v-for="(one, index) in matches" :id="`${uid}-mention-${index}`" :key="one.id" role="option" :aria-selected="index === active"
        class="cursor-pointer rounded px-2 py-1.5" :class="index === active ? 'bg-accent' : ''" @mousedown.prevent="mention(one)"
      >
        <div class="font-mono text-xs">{{ one.id }}</div>
        <div v-if="one.detail" class="truncate text-xs text-muted-foreground">{{ one.detail }}</div>
      </li>
    </ul>

    <div v-if="attachments.length" class="flex flex-wrap gap-1.5 px-3 pt-2.5" aria-label="Attachments">
      <span v-for="(one, index) in attachments" :key="index" class="inline-flex h-6 items-center gap-1.5 rounded-full border bg-muted px-2 text-xs">
        <FileText v-if="one.type === 'file'" class="h-3 w-3 text-muted-foreground" /><AtSign v-else class="h-3 w-3 text-primary" />
        <span class="max-w-48 truncate" :class="one.type === 'reference' ? 'font-mono' : ''">{{ label(one) }}</span>
        <button type="button" class="text-muted-foreground hover:text-foreground" :aria-label="`Remove ${label(one)}`" @click="remove(index)"><X class="h-3 w-3" /></button>
      </span>
    </div>

    <textarea
      ref="area" v-model="text" rows="1" :placeholder="placeholder" aria-label="Message"
      :role="mentions.length ? 'combobox' : undefined" :aria-expanded="mentions.length ? matches.length > 0 : undefined"
      :aria-controls="mentions.length ? `${uid}-mentions` : undefined"
      class="block max-h-[220px] min-h-[44px] w-full resize-none bg-transparent px-3.5 py-3 text-sm outline-none placeholder:text-muted-foreground"
      @input="track" @click="track" @keydown="keydown"
    />

    <div class="flex items-center gap-1 px-2 pb-2">
      <template v-if="props.attach">
        <input ref="picker" type="file" class="hidden" multiple :accept="accept" aria-label="Files" @change="addFiles">
        <Button type="button" size="icon" variant="ghost" class="h-8 w-8" aria-label="Attach" @click="picker?.click()"><Paperclip class="h-4 w-4" /></Button>
      </template>
      <Button v-if="mentions.length" type="button" size="icon" variant="ghost" class="h-8 w-8" aria-label="Mention" @click="startMention"><AtSign class="h-4 w-4" /></Button>
      <slot name="actions" />
      <Button type="submit" size="icon" class="ml-auto h-8 w-8" aria-label="Send" :disabled="!canSend">
        <Loader2 v-if="busy" class="h-4 w-4 animate-spin" /><ArrowUp v-else class="h-4 w-4" />
      </Button>
    </div>
  </form>
</template>
