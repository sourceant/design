<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheck, CircleX, FileCode, FlaskConical } from 'lucide-vue-next'
import type { SpecCodeLink, SpecRequirement } from './model'

/** Where a requirement lives in the code, and what the last test run and
 * review said about it. `linkTo` turns a code link into an address where the
 * application has one to give; without it the paths are plain. */

const props = defineProps<{
  requirement: SpecRequirement
  approved?: boolean
  earlier?: boolean
  linkTo?: (link: SpecCodeLink) => string | undefined
}>()

const links = computed(() => props.requirement.code ?? [])
const results = computed(() => (['test', 'review'] as const)
  .map(method => ({ method, result: props.requirement.results?.[method] }))
  .filter(one => one.result))
const LABEL = { test: 'Tests', review: 'Review' } as const
const failed = (one: { result?: { outcome: string } }) => one.result?.outcome === 'failed'
</script>

<template>
  <div class="space-y-1 text-xs">
    <div v-if="links.length || approved" class="flex flex-wrap items-center gap-1.5">
      <component
        :is="linkTo?.(link) ? 'a' : 'span'"
        v-for="link in links"
        :key="`${link.repository}:${link.path}`"
        :href="linkTo?.(link)"
        :target="linkTo?.(link) ? '_blank' : undefined"
        :rel="linkTo?.(link) ? 'noopener' : undefined"
        :title="link.repository"
        class="inline-flex h-6 items-center gap-1 rounded-md bg-muted px-1.5 font-mono text-[11px]"
        :class="linkTo?.(link) ? 'hover:bg-muted/70' : ''"
      >
        <component :is="link.type === 'test' ? FlaskConical : FileCode" class="h-3 w-3" aria-hidden="true" />{{ link.path }}
      </component>
      <span v-if="!links.length" class="text-muted-foreground">No code linked yet. The next review that touches it links it.</span>
    </div>
    <p v-for="one in results" :key="one.method" class="flex items-start gap-1.5 text-muted-foreground">
      <component
        :is="failed(one) ? CircleX : CircleCheck"
        class="mt-0.5 h-3.5 w-3.5 shrink-0"
        :class="failed(one) ? 'text-destructive' : 'text-success'"
        aria-hidden="true"
      />
      <span><span class="font-medium text-foreground">{{ LABEL[one.method] }}</span> {{ one.result!.rationale }}<template v-if="earlier"> (approved revision)</template><template v-else-if="one.result!.state === 'needs_review'"> (spec changed since)</template></span>
    </p>
  </div>
</template>
