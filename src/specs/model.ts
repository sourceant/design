export type SpecStatus = 'met' | 'not_met' | 'pending' | 'simulated' | 'uncovered'

export interface SpecDiagnostic { line: number, severity: 'error' | 'warning', code: string, message: string }
export interface SpecRequirement {
  id: string
  type: 'functional' | 'performance'
  text: string
  status: SpecStatus
  flow: string
  step: string
  conditions: string[]
  rules: string[]
  scenarios: string[]
  line: number
  compiled_status?: SpecStatus
  results?: Partial<Record<'review' | 'test', SpecResult>>
  code?: SpecCodeLink[]
}
export interface SpecResult {
  outcome: 'passed' | 'failed' | 'inconclusive' | 'waived'
  state: string
  rationale: string
  evidence: string[]
  recorded_at: string
}
export interface SpecCodeLink { type: 'code' | 'test', path: string, repository: string, source_ref: string }
export interface SpecActor { id: string, name: string, type: 'person' | 'ui' | 'service' | 'external', role: string }
export interface SpecStep { name: string, from: string, to: string, action: string, rules: string[], line: number }
export interface SpecFlow { id: string, title: string, trigger: string, steps: SpecStep[] }
export interface SpecQuestion { id: string, text: string, flow: string | null, after: string | null }
export type SpecState = Record<string, Record<string, unknown>>
export interface SpecTraceEvent {
  type: 'step' | 'decision' | string
  step?: string
  from?: string
  to?: string
  answer?: string | null
  label?: string
  expression?: string
  value?: unknown
  changes?: { path: string, from: unknown, to: unknown }[]
  rules?: { id: string, value: boolean | null }[]
  state?: SpecState
}
export interface SpecRun {
  scenario: string
  flow: string
  passed: boolean
  outcome: string | null
  stop: string | null
  start?: SpecState
  expectations?: { expect: string, held: boolean, actual?: string }[]
  trace: SpecTraceEvent[]
}
export interface SpecField {
  name: string
  type: string
  values: string[]
  start: string | null
  moves: Record<string, string[]>
}
export interface SpecEntity { id: string, description: string, fields: SpecField[] }
export interface SpecVerify { target: string, method: string, evidence: string, result: 'passed' | 'failed' | 'pending' | string }
export interface SpecIR {
  ok: boolean
  revision: string
  system: { name: string, version: string, purpose: string }
  diagnostics: SpecDiagnostic[]
  actors: SpecActor[]
  flows: SpecFlow[]
  requirements: SpecRequirement[]
  scenarios: { id: string, title: string, flow: string }[]
  runs: SpecRun[]
  questions: SpecQuestion[]
  summary: Record<SpecStatus, number>
  entities?: SpecEntity[]
  verify?: SpecVerify[]
}
export type FindingSeverity = 'blocker' | 'major' | 'nit'
export interface SpecFinding {
  reader: string
  type: 'question' | 'missing_branch' | 'unrequested'
  target: string
  text: string
  severity?: FindingSeverity
  introduced?: 'by_change' | 'already_there'
  question?: string
  question_id?: string
  resolution?: '' | 'contested' | 'fixed'
  note?: string
}
export interface SpecSummary {
  id: string
  title: string
  state: 'draft' | 'approved'
  current_revision: string
  approved_revision: string | null
  approved_by: string | null
  approved_at: string | null
  updated_at: string
}
export interface SpecOverview {
  id: string
  title: string
  state: 'draft' | 'approved'
  approved: boolean
  changed: boolean
  updated_at: string
  summary: Partial<Record<SpecStatus, number>>
  requirements: number
  questions: number
  unlinked: number
  ok: boolean
}
export type ReviewState = 'unreviewed' | 'incomplete' | 'reviewed'
export interface SpecNarration {
  state: 'ready' | 'running' | 'failed' | 'none' | 'off' | 'locked'
  revision?: string
  voice?: string
  error?: string
  message?: string
  runs?: Record<string, { key: string, text: string, clip: string, seconds: number }[]>
}
export interface SpecDetail extends SpecSummary {
  revision: string
  source: string
  compiled: SpecIR
  review_state?: ReviewState
  review: {
    summary?: string
    request?: string
    revision?: string
    repairs?: number
    findings?: SpecFinding[]
    existing?: SpecFinding[]
    rejected?: number
    unread?: string[]
  }
}
export interface SpecApproval extends SpecSummary {
  narration?: SpecNarration
}
export interface SpecHistoryEntry { revision: string, recorded_by: string, recorded_at: string, ok: boolean, errors: number, warnings: number }
export interface SpecDocument { spec: string, revision: string, approved: boolean, markdown: string }

export const STATUS_LABEL: Record<SpecStatus, string> = {
  met: 'Met',
  not_met: 'Failing',
  pending: 'Pending',
  simulated: 'Simulated',
  uncovered: 'Uncovered',
}

export const STATUS_MEANING: Record<SpecStatus, string> = {
  met: 'A test that names it passed.',
  not_met: 'A test that names it failed, or a review found a change that breaks it.',
  pending: 'A check is recorded but has no result yet.',
  simulated: 'A scenario walks through it as the spec expects. No real test has confirmed the code does it.',
  uncovered: 'No scenario walks through it, so nothing exercises it yet. Add a scenario that reaches it.',
}

export const STATUS_TONE: Record<SpecStatus, 'success' | 'danger' | 'warning' | 'info' | 'neutral'> = {
  met: 'success',
  not_met: 'danger',
  pending: 'warning',
  simulated: 'neutral',
  uncovered: 'neutral',
}

export const FINDING_LABEL: Record<SpecFinding['type'], string> = {
  question: 'Question',
  missing_branch: 'Missing branch',
  unrequested: 'Unrequested',
}

export interface SequenceMessage { type: 'message', index: number, step: string, from: number, to: number, label: string, answer: string | null }
export interface SequenceNote { type: 'note', index: number, text: string, value: boolean }
export interface Sequence { actors: SpecActor[], rows: (SequenceMessage | SequenceNote)[] }

export const actorOf = (ir: SpecIR | null | undefined, id: string): SpecActor =>
  ir?.actors?.find(actor => actor.id === id) ?? { id, name: id, type: 'service', role: '' }

/** One scenario run drawn as a sequence: lanes are actors in the order they
 * first speak, decisions sit between the messages as notes. */
export function sequenceOf(ir: SpecIR, run: SpecRun): Sequence {
  const flow = ir?.flows?.find(one => one.id === run.flow)
  const steps = new Map((flow?.steps ?? []).map(step => [step.name, step]))
  const order: string[] = []
  for (const event of run.trace ?? []) {
    if (event.type !== 'step') continue
    for (const name of [event.from, event.to]) if (name && !order.includes(name)) order.push(name)
  }
  const rows: Sequence['rows'] = []
  ;(run.trace ?? []).forEach((event, index) => {
    if (event.type === 'step' && event.step && event.from && event.to) {
      rows.push({
        type: 'message',
        index,
        step: event.step,
        from: order.indexOf(event.from),
        to: order.indexOf(event.to),
        label: steps.get(event.step)?.action ?? event.step,
        answer: event.answer ?? null,
      })
    } else if (event.type === 'decision') {
      rows.push({ type: 'note', index, text: event.label || event.expression || '', value: event.value === true })
    }
  })
  return { actors: order.map(id => actorOf(ir, id)), rows }
}

export type AssistantBlock =
  | { type: 'step', label: string, ok: boolean }
  | { type: 'file', name: string, content: string }
  | { type: 'reference', target: string }
  | { type: 'play', spec: string, revision: string, scenario: string }
  | { type: 'question', question: string, options: string[] }
  | {
    type: 'edit'
    spec: string
    reason: string
    previous: string | null
    revision: string
    diff: string
    ok: boolean
    errors: number
    warnings: number
    passed: number
    scenarios: number
  }
  | { type: 'review', spec: string, revision: string, findings: SpecFinding[] }
  | {
    type: 'proposal'
    spec: string
    revision: string
    findings: SpecFinding[]
    existing: SpecFinding[]
    unread: string[]
    blockers: number
    changes: { new: string[], changed: string[], retired: string[] }
  }

export type AssistantAttachment = Extract<AssistantBlock, { type: 'file' | 'reference' }>

/** How an application reaches a spec's conversation: the same three calls on any backend. */
export interface AssistantService {
  conversation: (id: string) => Promise<AssistantMessage[]>
  say: (id: string, body: string, attachments: AssistantAttachment[]) => Promise<AssistantMessage[]>
  revert: (id: string, revision: string) => Promise<SpecDetail | null>
}

export interface AssistantMessage {
  id: number
  role: 'user' | 'assistant'
  author: string
  body: string
  blocks: AssistantBlock[]
  attachments: AssistantAttachment[]
  status: 'succeeded' | 'failed'
  error: string | null
  created_at: string
}

export const SEVERITY_LABEL: Record<FindingSeverity, string> = { blocker: 'Blocker', major: 'Major', nit: 'Nit' }
export const SEVERITY_TONE: Record<FindingSeverity, 'danger' | 'warning' | 'neutral'> = { blocker: 'danger', major: 'warning', nit: 'neutral' }

export const openBlockers = (findings: SpecFinding[] = []) =>
  findings.filter(one => one.severity === 'blocker' && !one.resolution)

export interface PlayerStep {
  index: number
  step: string
  action: string
  requirement: string
  from: string
  to: string
  answer: string | null
  changes: { path: string, from: unknown, to: unknown }[]
  rules: { id: string, value: boolean | null }[]
  state: SpecState
  status: SpecStatus
}

/** The steps of one run, each with the requirement it stands for, that
 * requirement's status, and what the step changed. */
export function playerSteps(ir: SpecIR, run: SpecRun | null | undefined): PlayerStep[] {
  const status = new Map((ir?.requirements ?? []).map(one => [one.id, one.status]))
  const flow = ir?.flows?.find(one => one.id === run?.flow)
  const actions = new Map((flow?.steps ?? []).map(step => [step.name, step.action]))
  const out: PlayerStep[] = []
  for (const event of run?.trace ?? []) {
    if (event.type !== 'step' || !event.step || !event.from || !event.to) continue
    const requirement = `FR-${run!.flow}.${event.step}`
    out.push({
      index: out.length,
      step: event.step,
      action: actions.get(event.step) ?? event.step,
      requirement,
      from: event.from,
      to: event.to,
      answer: event.answer ?? null,
      changes: event.changes ?? [],
      rules: event.rules ?? [],
      state: event.state ?? {},
      status: status.get(requirement) ?? 'uncovered',
    })
  }
  return out
}

/** What the evidence says about a scenario: a recorded result, or none yet. */
export function verifyFor(ir: SpecIR, scenario: string): SpecVerify | null {
  return ir?.verify?.find(one => one.target === scenario) ?? null
}

/** The first enum field that declares its moves: the life cycle the States view draws. */
export function lifecycle(ir: SpecIR): { entity: string, field: SpecField } | null {
  for (const entity of ir?.entities ?? []) {
    const field = entity.fields.find(one => one.type === 'enum' && Object.keys(one.moves ?? {}).length)
    if (field) return { entity: entity.id, field }
  }
  return null
}

/** The state at one step as rows, the fields that step changed first. */
export function stateRows(step: PlayerStep | null | undefined) {
  if (!step) return []
  const changed = new Set(step.changes.map(one => one.path))
  const rows: { path: string, value: unknown, changed: boolean }[] = []
  for (const [entity, fields] of Object.entries(step.state)) {
    for (const [field, value] of Object.entries(fields ?? {})) {
      const path = `${entity}.${field}`
      rows.push({ path, value, changed: changed.has(path) })
    }
  }
  return rows.sort((a, b) => Number(b.changed) - Number(a.changed))
}

/** How a run reads at a glance: failed beats passed beats only simulated. */
export function scenarioTone(ir: SpecIR, run: SpecRun | null | undefined) {
  if (!run) return 'neutral'
  const result = verifyFor(ir, run.scenario)?.result
  if (result === 'failed' || !run.passed) return 'danger'
  if (result === 'passed') return 'success'
  return 'info'
}

export const functional = (ir: SpecIR | null | undefined) => (ir?.requirements ?? []).filter(one => one.type === 'functional')

const unlinked = (one: SpecRequirement) => !(one.code ?? []).length

/** The filter chips over a spec's requirements: every status that occurs, and
 * the unlinked ones once the spec is approved, because only then do reviews
 * look for them. */
export function filters(ir: SpecIR | null | undefined, approved: boolean) {
  const items = functional(ir)
  const out: { id: string, label: string, count: number, tone: string | null }[] = [{ id: 'all', label: 'All', count: items.length, tone: null }]
  for (const status of Object.keys(STATUS_LABEL) as SpecStatus[]) {
    const count = items.filter(one => one.status === status).length
    if (count) out.push({ id: status, label: STATUS_LABEL[status], count, tone: STATUS_TONE[status] })
  }
  if (approved) out.push({ id: 'unlinked', label: 'Unlinked', count: items.filter(unlinked).length, tone: null })
  return out
}

export function shown(ir: SpecIR | null | undefined, filter: string) {
  return functional(ir).filter((one) => {
    if (filter === 'all') return true
    if (filter === 'unlinked') return unlinked(one)
    return one.status === filter
  })
}

export const openFindings = (findings: SpecFinding[] = []) => findings.filter(one => !one.resolution)

/** Why approving is not possible, in words, or '' when it is. */
export function approval(spec: SpecDetail | null | undefined) {
  if (!spec || spec.state === 'approved') return 'Approved'
  if (!spec.compiled?.ok) return 'Fix the errors in the source first'
  const blockers = openBlockers(spec.review?.findings).length
  if (blockers) return `${blockers} blocking finding${blockers > 1 ? 's' : ''} open`
  return ''
}

/** Three things worth asking the assistant about this spec now. */
export function suggestionsFor(spec: SpecDetail | null | undefined) {
  const ir = spec?.compiled
  if (!ir) return ['Draft this area from a short summary']
  const out: string[] = []
  const failing = functional(ir).find(one => one.status === 'not_met')
  if (failing) out.push(`Why does ${failing.id} fail?`)
  if ((ir.questions ?? []).length) out.push('Help me answer the open questions')
  if (functional(ir).some(one => one.status === 'uncovered' || one.status === 'simulated')) out.push('What has no test yet?')
  if (spec!.approved_revision && functional(ir).some(unlinked)) out.push('Find the code for the unlinked requirements')
  return out.slice(0, 3)
}

export type ApprovalState = 'draft' | 'approved' | 'changed'

export const STATE_LABEL: Record<ApprovalState, string> = { draft: 'Draft', approved: 'Approved', changed: 'Changed' }

export const STATE_MEANING: Record<ApprovalState, string> = {
  draft: 'Not approved yet. Nothing checks code against it until it is.',
  approved: 'Reviews and test runs check code against these requirements.',
  changed: 'Changed since approval. Reviews and test runs still check the requirements approved before the change.',
}

export const STATE_TONE: Record<ApprovalState, 'success' | 'warning' | 'secondary'> = { draft: 'secondary', approved: 'success', changed: 'warning' }

export const short = (revision: string | null | undefined) => (revision ?? '').slice(0, 12)

export function stateOf(spec: Partial<SpecOverview & SpecSummary> | null | undefined): ApprovalState {
  if (!spec) return 'draft'
  const changed = 'changed' in spec
    ? !!spec.changed
    : !!spec.approved_revision && spec.approved_revision !== spec.current_revision
  if (changed) return 'changed'
  return spec.state === 'approved' ? 'approved' : 'draft'
}

export function standing(overview: SpecOverview): { tone: 'danger' | 'warning' | 'success' | 'neutral', text: string } {
  if (!overview.ok) return { tone: 'danger', text: 'Does not compile' }
  if (!overview.approved) return { tone: 'warning', text: 'Waiting for approval' }
  const failing = overview.summary?.not_met ?? 0
  if (failing) return { tone: 'danger', text: `${failing} failing` }
  if (overview.changed) return { tone: 'warning', text: 'Changed since approval' }
  const met = overview.summary?.met ?? 0
  return { tone: met ? 'success' : 'neutral', text: `${met} of ${overview.requirements} met` }
}

export const historical = (spec: SpecDetail | null | undefined) =>
  !!spec && !!spec.revision && spec.revision !== spec.current_revision

export const fromApproval = (spec: SpecDetail | null | undefined) =>
  !!spec?.approved_revision && spec.revision !== spec.approved_revision

export function revisionNotice(spec: SpecDetail | null | undefined): { tone: 'info' | 'warning', text: string } | null {
  if (!spec) return null
  const approved = short(spec.approved_revision)
  if (historical(spec)) {
    const which = spec.revision === spec.approved_revision ? 'the approved revision, which reviews and test runs check' : 'an earlier revision'
    return { tone: 'info', text: `Revision ${short(spec.revision)} is ${which}. It is read only; open the latest to change or approve it.` }
  }
  if (spec.state === 'approved') return null
  const why = approval(spec)
  const still = approved
    ? `Reviews and test runs still check the requirements approved at revision ${approved}.`
    : 'Nothing checks code until it is.'
  if (why) return { tone: 'warning', text: `${why} before it can be approved. ${still}` }
  if (approved) return { tone: 'warning', text: `Changed since approval. ${still} Approve this revision to check code against it instead.` }
  return { tone: 'info', text: 'Read it, then approve. Once approved, reviews and test runs check code against these requirements.' }
}

export function reviewStateOf(spec: SpecDetail | null | undefined): ReviewState {
  if (spec?.review_state) return spec.review_state
  const review = spec?.review ?? {}
  if (!spec?.compiled?.ok || !Array.isArray(review.findings)) return 'unreviewed'
  return review.unread?.length ? 'incomplete' : 'reviewed'
}

export const openCount = (spec: SpecDetail | null | undefined) =>
  openFindings(spec?.review?.findings).length + (spec?.compiled?.questions?.length ?? 0)

export type NarrationAction = 'billing' | 'settings' | 'narrate' | 'retry'

export function narrationNotice(narration: SpecNarration | null | undefined): { tone: 'info' | 'warning', text: string, action: NarrationAction | null } | null {
  switch (narration?.state) {
    case 'locked':
      return { tone: 'info', text: narration.message || 'Narrated films are not part of this plan.', action: 'billing' }
    case 'off':
      return { tone: 'info', text: 'Narration is off, so the films play without a voice. Choose a voice to hear them.', action: 'settings' }
    case 'none':
      return { tone: 'info', text: 'The films of this revision have no voice yet.', action: 'narrate' }
    case 'running':
      return { tone: 'info', text: 'Voicing the films. Voice plays once every line is recorded.', action: null }
    case 'failed':
      return { tone: 'warning', text: narration.error || 'Voicing the films failed.', action: 'retry' }
    default:
      return null
  }
}
