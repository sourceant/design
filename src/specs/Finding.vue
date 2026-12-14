<script setup lang="ts">
import Button from '../components/Button.vue'
import Ref from './Ref.vue'
import { CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-vue-next'
import type { FindingSeverity, SpecFinding, SpecIR } from './model'
import { SEVERITY_LABEL } from './model'

defineProps<{ finding: SpecFinding, ir?: SpecIR | null, busy?: boolean, readonly?: boolean }>()
const emit = defineEmits<{ fix: [], contest: [] }>()

const LOOK: Record<FindingSeverity, { icon: unknown, card: string, tone: string }> = {
  blocker: { icon: OctagonAlert, card: 'border-destructive/30 bg-destructive/10', tone: 'text-destructive' },
  major: { icon: TriangleAlert, card: 'border-warning/30 bg-warning/10', tone: 'text-warning' },
  nit: { icon: Info, card: 'border-border bg-muted/40', tone: 'text-muted-foreground' },
}
const TYPE: Record<SpecFinding['type'], string> = { question: 'Unclear', missing_branch: 'Missing branch', unrequested: 'Not asked for' }
</script>

<template>
  <div class="space-y-2 rounded-lg border p-3" :class="finding.resolution ? 'border-border bg-transparent opacity-70' : LOOK[finding.severity ?? 'nit'].card">
    <div class="flex flex-wrap items-center gap-2 text-xs">
      <component :is="finding.resolution ? CircleCheck : LOOK[finding.severity ?? 'nit'].icon" class="h-4 w-4 shrink-0" :class="finding.resolution ? 'text-muted-foreground' : LOOK[finding.severity ?? 'nit'].tone" aria-hidden="true" />
      <span class="font-semibold" :class="finding.resolution ? 'text-muted-foreground' : LOOK[finding.severity ?? 'nit'].tone">{{ SEVERITY_LABEL[finding.severity ?? 'nit'] }}</span>
      <span class="text-muted-foreground">{{ TYPE[finding.type] }}</span>
      <Ref :id="finding.target" :ir="ir" class="ml-auto" />
    </div>
    <p class="text-sm leading-6" :class="finding.resolution ? 'text-muted-foreground' : ''">{{ finding.text }}</p>
    <div v-if="finding.resolution" class="text-xs text-muted-foreground">{{ finding.resolution === 'contested' ? 'Contested' : 'Fixed' }}<template v-if="finding.note">: {{ finding.note }}</template></div>
    <div v-else-if="!readonly" class="flex gap-2">
      <Button size="sm" class="h-7" :disabled="busy" @click="emit('fix')">Fix</Button>
      <Button size="sm" variant="ghost" class="h-7 text-muted-foreground" :disabled="busy" @click="emit('contest')">Contest</Button>
    </div>
  </div>
</template>
