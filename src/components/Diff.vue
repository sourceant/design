<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { FileMinus, FilePen, FilePlus, MessageSquare } from 'lucide-vue-next'
import { cn } from '../lib/utils'
import { highlight, type CodeToken } from '../lib/highlight'
import { rowsOf, statsOf, type DiffRow } from '../lib/diff'
import CodeLine from './CodeLine.vue'
import DotIndicator from './DotIndicator.vue'
import Markdown from './Markdown.vue'

/** What changed in one file, with room for things said about a line.
 *
 * Given the file's path it names the file, counts what changed and colours
 * the code by its language. A file that is new is shown as the file, without
 * marking every line as added. Each row of the new side carries `id="L<n>"`.
 */

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

interface Note {
  line?: number | null
  severity?: string
  /** Markdown, because a model writes backticks and lists whether or not
   * anybody asked it to. Rendered as text it shows the punctuation. */
  detail: string
  /** What to put there instead, where whoever said it offered one. */
  code?: string
  /** What it replaces. Without it a suggestion is an addition out of nowhere,
   * and the reader has to find what is going away themselves. */
  replacing?: string
  /** Who said it: a skill's name, or what kind of suggestion it is. */
  from?: string
  /** What kind of thing it is, in colour. */
  tone?: Tone
}

interface Props {
  patch?: string
  /** Anything said about a line, drawn where it was said. */
  notes?: Note[]
  /** The file, which names its language and heads the diff. */
  path?: string
  /** added, deleted or modified, as git reports it. */
  change?: string
  class?: string
}

const props = withDefaults(defineProps<Props>(), { patch: '', notes: () => [], path: '', change: '' })

const rows = computed(() => rowsOf(props.patch))
const stats = computed(() => statsOf(rows.value))
const showNotes = ref(true)
const folder = computed(() => (props.path.includes('/') ? props.path.slice(0, props.path.lastIndexOf('/') + 1) : ''))
const name = computed(() => props.path.split('/').pop() ?? '')
const ICON: Record<string, unknown> = { added: FilePlus, deleted: FileMinus }

const painted = ref<Map<DiffRow, CodeToken[]>>(new Map())
watch(
  () => [props.path, rows.value] as const,
  async ([path, all]) => {
    painted.value = new Map()
    if (!path) return
    const out = new Map<DiffRow, CodeToken[]>()
    let start = 0
    while (start < all.length) {
      let end = start + 1
      while (end < all.length && all[end].type !== 'hunk') end++
      const hunk = all.slice(start, end)
      for (const side of ['before', 'after'] as const) {
        const lines = hunk.filter((row) => row[side] !== null)
        const tokens = await highlight(path, lines.map((row) => row.text).join('\n')).catch(() => null)
        if (!tokens) return
        lines.forEach((row, index) => {
          if (side === 'after' || row.type === 'removed') out.set(row, tokens[index] ?? [])
        })
      }
      start = end
    }
    painted.value = out
  },
  { immediate: true },
)

const said = computed(() => {
  const by = new Map<number, Note[]>()
  for (const note of props.notes ?? []) {
    if (!note.line) continue
    by.set(note.line, [...(by.get(note.line) ?? []), note])
  }
  return by
})
const overall = computed(() => (props.notes ?? []).filter((note) => !note.line))
const notesAt = (row: DiffRow) =>
  showNotes.value && row.type !== 'removed' && row.after !== null ? said.value.get(row.after) ?? [] : []
const flagged = (row: DiffRow) => row.type !== 'removed' && row.after !== null && said.value.has(row.after)

const TONE: Record<string, string> = {
  added: 'bg-success/10',
  removed: 'bg-destructive/10',
  hunk: 'bg-muted/60 text-muted-foreground',
  meta: 'text-muted-foreground',
  kept: '',
}
const tint = (row: DiffRow) => (stats.value.created && row.type === 'added' ? '' : TONE[row.type])
const MARK: Record<string, string> = { added: '+', removed: '−' }
const columns = computed(() => (stats.value.created ? 2 : 4))

const toneOf = (note: Note): Tone => (note.severity === 'blocking' ? 'danger' : note.tone ?? 'neutral')
const severityOf = (note: Note) => (note.severity === 'blocking' ? 'Blocking' : '')
</script>

<template>
  <div :class="cn('overflow-hidden rounded-md border bg-card', props.class)">
    <header v-if="path" class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-2">
      <component :is="ICON[change] ?? FilePen" class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <h3 class="min-w-0 flex-1 truncate font-mono text-sm" :title="path">
        <span class="text-muted-foreground">{{ folder }}</span><span class="font-semibold">{{ name }}</span>
      </h3>
      <span class="font-mono text-xs">
        <span class="text-success">+{{ stats.added }}</span>
        <span class="ml-1.5 text-destructive">−{{ stats.removed }}</span>
      </span>
      <button
        v-if="notes.length"
        type="button"
        class="inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors hover:bg-muted"
        :class="showNotes ? 'text-foreground' : 'text-muted-foreground'"
        :aria-pressed="showNotes"
        :title="showNotes ? 'Hide notes' : 'Show notes'"
        @click="showNotes = !showNotes"
      >
        <MessageSquare class="h-3.5 w-3.5" aria-hidden="true" />{{ notes.length }}
      </button>
    </header>

    <div v-if="overall.length && showNotes" class="space-y-2 border-b bg-muted/30 p-3">
      <article v-for="(note, index) in overall" :key="index" class="rounded-md border bg-card px-3 py-2 text-sm">
        <p v-if="note.from" class="mb-1 flex items-center gap-2 text-xs">
          <DotIndicator :tone="toneOf(note)" :title="String(note.from)" />
          <span class="font-medium">{{ note.from }}</span>
          <span v-if="severityOf(note)" class="text-muted-foreground">{{ severityOf(note) }}</span>
        </p>
        <Markdown :source="note.detail" />
      </article>
    </div>

    <div v-if="!rows.length" class="p-4 text-sm text-muted-foreground">
      Nothing to show for this one. It may be a file git stores whole rather than as lines.
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full border-collapse font-mono text-xs leading-5">
        <tbody>
          <template v-for="(row, index) in rows" :key="index">
            <tr v-if="row.type === 'hunk'" :class="TONE.hunk">
              <td :colspan="columns" class="px-3 py-1 text-[11px]">⋯ {{ row.text }}</td>
            </tr>
            <tr v-else :id="row.type !== 'removed' && row.after !== null ? `L${row.after}` : undefined" :class="tint(row)">
              <td v-if="!stats.created" class="w-10 select-none border-r px-2 text-right align-top text-muted-foreground">
                {{ row.before ?? '' }}
              </td>
              <td
                class="w-10 select-none border-r px-2 text-right align-top"
                :class="flagged(row) ? 'font-semibold text-warning' : 'text-muted-foreground'"
              >
                {{ row.after ?? '' }}
              </td>
              <td
                v-if="!stats.created"
                class="w-5 select-none text-center align-top"
                :class="row.type === 'added' ? 'text-success' : 'text-destructive'"
              >
                {{ MARK[row.type] ?? '' }}
              </td>
              <td class="whitespace-pre pl-3 pr-4 align-top">
                <CodeLine :text="row.text" :tokens="painted.get(row)" />
              </td>
            </tr>
            <tr v-if="notesAt(row).length">
              <td :colspan="columns" class="border-y bg-muted/30 px-3 py-2 font-sans">
                <div class="max-w-3xl space-y-2">
                  <article v-for="(note, at) in notesAt(row)" :key="at" class="overflow-hidden rounded-md border bg-card text-sm">
                    <div class="px-3 py-2">
                      <p v-if="note.from" class="mb-1 flex items-center gap-2 text-xs">
                        <DotIndicator :tone="toneOf(note)" :title="String(note.from)" />
                        <span class="font-medium">{{ note.from }}</span>
                        <span v-if="severityOf(note)" class="text-muted-foreground">{{ severityOf(note) }}</span>
                      </p>
                      <Markdown :source="note.detail" />
                    </div>
                    <pre
                      v-if="note.replacing"
                      class="overflow-x-auto border-t bg-destructive/10 px-3 py-2 font-mono text-xs"
                    >{{ note.replacing }}</pre>
                    <pre v-if="note.code" class="overflow-x-auto border-t bg-success/10 px-3 py-2 font-mono text-xs">{{ note.code }}</pre>
                  </article>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>
