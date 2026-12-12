<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cn } from '../lib/utils'
import { highlight, type CodeToken } from '../lib/highlight'
import CodeLine from './CodeLine.vue'

/** A whole file, numbered and coloured by its language, with anything said
 * about a line written beside it. Each row carries `id="L<n>"`, so a link or
 * a scroll can land on it. */

interface Remark {
  line: number
  code?: string
  message: string
  severity?: 'error' | 'warning'
}

interface Props {
  source: string
  /** Names the language by its extension: `spec.flow`, `src/app.py`. */
  path: string
  remarks?: Remark[]
  class?: string
}

const props = withDefaults(defineProps<Props>(), { remarks: () => [] })

const tokens = ref<CodeToken[][] | null>(null)
watch(
  () => [props.path, props.source] as const,
  async ([path, source]) => {
    tokens.value = await highlight(path, source).catch(() => null)
  },
  { immediate: true },
)

const lines = computed(() => props.source.split('\n'))
const byLine = computed(() => {
  const out = new Map<number, Remark[]>()
  for (const one of props.remarks) out.set(one.line, [...(out.get(one.line) ?? []), one])
  return out
})
</script>

<template>
  <div :class="cn('overflow-x-auto font-mono text-xs leading-5', props.class)">
    <table class="w-full border-collapse">
      <tbody>
        <tr
          v-for="(line, index) in lines"
          :id="`L${index + 1}`"
          :key="index"
          :class="byLine.get(index + 1) ? 'bg-destructive/5' : ''"
        >
          <td class="w-10 select-none border-r px-2 text-right align-top text-muted-foreground">{{ index + 1 }}</td>
          <td class="whitespace-pre pl-3 pr-4 align-top">
            <CodeLine :text="line" :tokens="tokens?.[index]" />
            <span
              v-for="one in byLine.get(index + 1) ?? []"
              :key="`${one.code}-${one.message}`"
              class="ml-4 font-sans"
              :class="one.severity === 'warning' ? 'text-warning' : 'text-destructive'"
            >{{ one.code ? `${one.code}: ` : '' }}{{ one.message }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
