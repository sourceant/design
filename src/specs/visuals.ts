import { CircleHelp, Gauge, Globe, Lock, Monitor, Play, Scale, Server, ShieldCheck, User } from 'lucide-vue-next'
import type { SpecActor, SpecIR, SpecStatus } from './model'

export const ACTOR_LOOK: Record<SpecActor['type'], { icon: unknown, chip: string, text: string }> = {
  person: { icon: User, chip: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300', text: 'text-sky-700 dark:text-sky-300' },
  ui: { icon: Monitor, chip: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300', text: 'text-violet-700 dark:text-violet-300' },
  service: { icon: Server, chip: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300', text: 'text-cyan-700 dark:text-cyan-300' },
  external: { icon: Globe, chip: 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300', text: 'text-fuchsia-700 dark:text-fuchsia-300' },
}

export const STATUS_DOT: Record<SpecStatus, string> = {
  met: 'bg-success',
  not_met: 'bg-destructive',
  pending: 'bg-warning',
  simulated: 'bg-sky-500',
  uncovered: 'bg-muted-foreground/40',
}

export const STATUS_PILL: Record<SpecStatus, string> = {
  met: 'bg-success/15 text-success',
  not_met: 'bg-destructive/15 text-destructive',
  pending: 'bg-warning/15 text-warning',
  simulated: 'bg-muted text-muted-foreground',
  uncovered: 'bg-muted/60 text-muted-foreground',
}

export type RefType = 'requirement' | 'rule' | 'policy' | 'invariant' | 'quality' | 'scenario' | 'question' | 'actor' | 'other'

export const REF_ICON: Record<RefType, unknown> = {
  requirement: null,
  rule: Scale,
  policy: ShieldCheck,
  invariant: Lock,
  quality: Gauge,
  scenario: Play,
  question: CircleHelp,
  actor: User,
  other: null,
}

/** What an ID in a spec names, so a chip for it can show the right icon and status. */
export function refOf(ir: SpecIR | null | undefined, id: string): { type: RefType, status?: SpecStatus, actor?: SpecActor } {
  if (!ir) return { type: 'other' }
  const requirement = ir.requirements.find(one => one.id === id)
  if (requirement) return { type: 'requirement', status: requirement.status }
  const named = (list: { id: string }[] | undefined) => list?.some(one => one.id === id)
  const extra = ir as SpecIR & { rules?: { id: string }[], policies?: { id: string }[], invariants?: { id: string }[], qualities?: { id: string }[] }
  if (named(extra.rules)) return { type: 'rule' }
  if (named(extra.policies)) return { type: 'policy' }
  if (named(extra.invariants)) return { type: 'invariant' }
  if (named(extra.qualities)) return { type: 'quality' }
  if (named(ir.scenarios)) return { type: 'scenario' }
  if (named(ir.questions)) return { type: 'question' }
  const actor = ir.actors.find(one => one.id === id)
  if (actor) return { type: 'actor', actor }
  return { type: 'other' }
}

export interface SentencePart { text: string, actor?: SpecActor }

/** A sentence split so every actor it names can be drawn in that actor's colour. */
export function sentenceParts(text: string, actors: SpecActor[]): SentencePart[] {
  const names = [...actors].sort((a, b) => b.name.length - a.name.length)
  if (!names.length) return [{ text }]
  const pattern = new RegExp(`\\b(${names.map(one => one.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g')
  const parts: SentencePart[] = []
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) })
    parts.push({ text: match[0], actor: names.find(one => one.name === match[0]) })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
