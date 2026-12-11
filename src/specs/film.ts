/* A scenario run, staged as a short film.
 *
 * Everything here is a pure function of the compiled spec (its runs and its
 * look), so the same spec always plays the same way. Nothing in this file
 * knows the name of any actor, field, step or outcome. */

export type Tone = 'good' | 'warn' | 'bad' | 'neutral'
export type State = Record<string, Record<string, unknown>>

export interface Box { x: number, y: number, w: number, h: number }
export interface LookIcon { body: string, width: number, height: number, left: number, top: number }
export interface ScreenPart { type: string, texts: string[], from?: string, of?: number, icon?: string }
export interface Screen { title: string, parts: ScreenPart[], like?: string }
export interface Look {
  written: boolean
  brand: { name: string, icon: string | null } | null
  places: { id: string, frame: string, name: string, icon: string | null, default?: boolean }[]
  actors: Record<string, { place: string, icon: string | null, screen: string | null, caption: string | null }>
  things: Record<string, { label: string, icon: string, shows: string | null }>
  carry: Record<string, { thing: string, label: string | null, leaves: boolean }>
  shows: { path: string, label: string, icon: string | null, as: string, of: number | null, unit: string | null, values: Record<string, string> }[]
  tones: Record<string, Tone>
  screens: Record<string, Screen>
  say: Record<string, string>
  twins: { scenarios: string[], caption: string, same: boolean, screens: (Screen | null)[] }[]
  icons: Record<string, LookIcon>
}
export interface TraceEvent {
  type: string
  step?: string
  from?: string
  to?: string
  changes?: { path: string, from: unknown, to: unknown }[]
  rules?: { id: string, value: boolean | null }[]
  policies?: { id: string, value: boolean }[]
  answer?: string | null
  state?: State
  label?: string | null
  expression?: string
  value?: boolean
  line?: number
  outcome?: string
  code?: string
  reason?: string
}
export interface Run { scenario: string, flow: string, outcome: string | null, passed: boolean, start: State | null, trace: TraceEvent[], expectations?: { expect: string, held: boolean }[], stop?: { code: string, reason: string } | null }
export interface BodyNode { type: string, step?: string | null, label?: string | null, expression?: string | null, answer?: string | null, line?: number, body?: BodyNode[], target?: string | null, text?: string | null }
export interface Ir {
  system: { name: string | null, purpose?: string | null }
  actors: { id: string, type: string, name: string, role: string }[]
  rules: { id: string, text: string, when?: string }[]
  policies: { id: string, text: string }[]
  invariants: { id: string, text: string }[]
  flows: { id: string, title: string, trigger: string | null, steps: { name: string, from: string, to: string, action: string }[], body: BodyNode[] }[]
  scenarios: { id: string, title: string, flow: string | null }[]
  requirements: { id: string, type: string, text: string, flow: string, step: string }[]
  runs: Run[]
  look: Look
}

/** The frame the viewer sees. The world behind it is as wide as the spec
 * needs, and the camera frames part or all of it. */
export const STAGE = { width: 1280, height: 720, pad: 24, gap: 28, header: 46, rail: 250, caption: 0 }

/* Natural sizes, so a phone is always phone sized however many places a spec has. */
const SCREEN_SIZE: Record<string, { w: number, h: number }> = {
  phone: { w: 250, h: 500 },
  tablet: { w: 330, h: 440 },
  browser: { w: 470, h: 320 },
  terminal: { w: 470, h: 300 },
}
const AVATAR = 92
const TILE = 112
const LABEL = 30
const SHELF = 190
const PLACE_MIN = 230
const INNER_GAP = 22
const MAX_ZOOM = 1.15


export interface ActorSlot { id: string, box: Box, kind: 'screen' | 'person' | 'tile', screen: string | null }
export interface PlaceSlot { id: string, frame: string, name: string, icon: string | null, box: Box, shelf: Box | null }
export interface Layout { width: number, height: number, view: Box, places: PlaceSlot[], actors: Record<string, ActorSlot> }

export function actorType (ir: Ir, id: string): string {
  return ir.actors.find(one => one.id === id)?.type ?? 'service'
}

function receivesCards (ir: Ir, place: string): boolean {
  return Object.entries(ir.look.carry).some(([key, carry]) => {
    if (!carry.leaves) return false
    const step = stepOf(ir, key)
    return !!step && ir.look.actors[step.to]?.place === place
  })
}

/** Whether the film keeps a column for the state panel: a look that shows
 * fields, or any run that changes one. */
export function hasRail (ir: Ir): boolean {
  return ir.look.shows.length > 0 || ir.runs.some(run => run.trace.some(event => event.changes?.length))
}

export function viewOf (ir: Ir): Box {
  return { x: 0, y: 0, w: STAGE.width - (hasRail(ir) ? STAGE.rail : 0), h: STAGE.height - STAGE.caption }
}

export function layout (ir: Ir): Layout {
  const { pad, gap, header } = STAGE
  const look = ir.look
  const view = viewOf(ir)
  const height = view.h - pad
  const inner = height - pad - header - 16
  const places: PlaceSlot[] = []
  const actors: Record<string, ActorSlot> = {}
  let x = pad
  for (const place of look.places) {
    const ids = Object.keys(look.actors).filter(id => look.actors[id].place === place.id)
    const screens = ids.filter(id => look.actors[id].screen)
    const persons = ids.filter(id => !look.actors[id].screen && actorType(ir, id) === 'person')
    const tiles = ids.filter(id => !screens.includes(id) && !persons.includes(id))
    const shelf = receivesCards(ir, place.id) ? SHELF : 0
    const area = inner - (shelf ? shelf + 12 : 0)
    const top = pad + header

    const sizes = screens.map((id) => {
      const natural = SCREEN_SIZE[look.actors[id].screen ?? 'phone'] ?? SCREEN_SIZE.phone
      const fit = Math.min(1, area / natural.h)
      return { w: natural.w * fit, h: natural.h * fit }
    })
    const rows = Math.max(1, Math.floor((area + INNER_GAP) / (TILE + LABEL + INNER_GAP)))
    const cols = Math.ceil(tiles.length / rows)
    const personRows = Math.max(1, Math.floor((area + INNER_GAP) / (AVATAR + LABEL + INNER_GAP)))
    const personCols = Math.ceil(persons.length / personRows)
    const columns = [
      ...(persons.length ? [personCols * AVATAR + (personCols - 1) * INNER_GAP] : []),
      ...sizes.map(one => one.w),
      ...(tiles.length ? [cols * TILE + (cols - 1) * INNER_GAP] : []),
    ]
    const content = columns.reduce((a, b) => a + b, 0) + INNER_GAP * Math.max(0, columns.length - 1)
    const width = Math.max(PLACE_MIN, content + 48)
    const box = { x, y: pad, w: width, h: height - pad }
    let cursor = x + (width - content) / 2

    const stack = (list: string[], size: number, perColumn: number, kind: 'person' | 'tile') => {
      list.forEach((id, i) => {
        const col = Math.floor(i / perColumn)
        const inColumn = Math.min(perColumn, list.length - col * perColumn)
        const used = inColumn * (size + LABEL) + (inColumn - 1) * INNER_GAP
        const row = i % perColumn
        actors[id] = {
          id,
          box: { x: cursor + col * (size + INNER_GAP), y: top + (area - used) / 2 + row * (size + LABEL + INNER_GAP), w: size, h: size },
          kind,
          screen: null,
        }
      })
      const count = Math.ceil(list.length / perColumn)
      cursor += count * size + (count - 1) * INNER_GAP + INNER_GAP
    }
    if (persons.length) stack(persons, AVATAR, personRows, 'person')
    screens.forEach((id, i) => {
      const size = sizes[i]
      actors[id] = { id, box: { x: cursor, y: top + (area - size.h) / 2, w: size.w, h: size.h }, kind: 'screen', screen: look.actors[id].screen }
      cursor += size.w + INNER_GAP
    })
    if (tiles.length) stack(tiles, TILE, rows, 'tile')
    places.push({
      id: place.id,
      frame: place.frame,
      name: place.name,
      icon: place.icon,
      box,
      shelf: shelf ? { x: x + 16, y: top + area + 12, w: width - 32, h: shelf } : null,
    })
    x += width + gap
  }
  return { width: Math.max(x - gap + pad, view.w), height: Math.max(height, view.h), view, places, actors }
}


export function stepOf (ir: Ir, key: string) {
  const [flow, name] = key.split('.')
  return ir.flows.find(one => one.id === flow)?.steps.find(one => one.name === name)
}

export function requirementFor (ir: Ir, flow: string, step: string) {
  return ir.requirements.find(one => one.type === 'functional' && one.flow === flow && one.step === step)
}

export function value (state: State | null | undefined, path: string): unknown {
  const [entity, field] = path.split('.')
  return state?.[entity]?.[field]
}

export function fill (text: string | null | undefined, state: State | null | undefined): string {
  return String(text ?? '').replace(/\{([A-Za-z_]\w*\.[A-Za-z_]\w*)\}/g, (_, path) => String(value(state, path)))
}

/** Where a branch leads if taken, what it does first, and what follows it
 * when it is not taken. */
export interface Branch {
  line: number
  type: string
  label: string
  leads: { type: 'end' | 'goto' | 'continue', target: string | null }
  inside: BodyNode | null
  after: BodyNode | null
}

export function branches (ir: Ir, flow: string): Map<number, Branch> {
  const found = new Map<number, Branch>()
  const walk = (body: BodyNode[], outer: BodyNode | null) => {
    body.forEach((node, index) => {
      const after = body[index + 1] ?? outer
      if ((node.type === 'if' || node.type === 'on') && node.line != null) {
        const last = [...(node.body ?? [])].reverse().find(one => ['end', 'goto', 'continue'].includes(one.type))
        found.set(node.line, {
          line: node.line,
          type: node.type,
          label: node.label || node.expression || `${node.step} answers ${node.answer}`,
          leads: last ? { type: last.type as 'end' | 'goto' | 'continue', target: last.target ?? null } : { type: 'continue', target: null },
          inside: node.body?.[0] ?? null,
          after,
        })
        walk(node.body ?? [], after)
      }
    })
  }
  walk(ir.flows.find(one => one.id === flow)?.body ?? [], null)
  return found
}

export interface Road { text: string, tone: Tone, outcome: string | null }

/** Where the run goes next from a point in the flow, in words. */
export function road (ir: Ir, flow: string, node: BodyNode | null): Road {
  if (!node) return { text: 'Carries on', tone: 'neutral', outcome: null }
  if (node.type === 'end') return { text: `Ends ${node.target}`, tone: outcomeTone(ir, flow, node.target ?? null), outcome: node.target ?? null }
  if (node.type === 'goto') return { text: `Back to ${actionOf(ir, flow, node.target)}`, tone: 'neutral', outcome: null }
  if (node.type === 'step') {
    const step = stepOf(ir, `${flow}.${node.step}`)
    const who = ir.actors.find(one => one.id === step?.from)?.name
    return { text: `Next: ${who ? `${who}, ` : ''}${step?.action ?? node.step}`, tone: 'neutral', outcome: null }
  }
  if (node.type === 'if' || node.type === 'on') return { text: `Next check: ${node.label || node.expression}`, tone: 'neutral', outcome: null }
  return { text: 'Carries on', tone: 'neutral', outcome: null }
}

function actionOf (ir: Ir, flow: string, step: string | null | undefined): string {
  return stepOf(ir, `${flow}.${step}`)?.action ?? String(step)
}

/** The fields an expression reads, through the rules it names, with their values at that moment. */
export function reasons (ir: Ir, expression: string, state: State | null | undefined): { path: string, label: string, value: string }[] {
  const paths: string[] = []
  const seen = new Set<string>()
  const read = (text: string) => {
    for (const [path] of text.matchAll(/\b[A-Za-z_]\w*\.[A-Za-z_]\w*\b/g)) if (!paths.includes(path)) paths.push(path)
    for (const [word] of text.matchAll(/\b[A-Za-z_]\w*\b/g)) {
      const rule = ir.rules.find(one => one.id === word)
      if (rule?.when && !seen.has(rule.id)) { seen.add(rule.id); read(rule.when) }
    }
  }
  read(expression)
  return paths
    .filter(path => value(state, path) !== undefined)
    .map((path) => {
      const shown = ir.look.shows.find(one => one.path === path)
      const raw = value(state, path)
      const word = shown?.values?.[String(raw)]
      const [entity, field] = path.split('.')
      return {
        path,
        label: shown?.label ?? `${entity} ${field.replace(/_/g, ' ')}`,
        value: word ?? (typeof raw === 'boolean' ? (raw ? 'yes' : 'no') : `${raw}${shown?.unit ? ` ${shown.unit}` : ''}`),
      }
    })
}

/** The ending the flow's main path reaches, which reads as the good one by default. */
export function mainOutcome (ir: Ir, flow: string): string | null {
  const body = ir.flows.find(one => one.id === flow)?.body ?? []
  return [...body].reverse().find(one => one.type === 'end')?.target ?? null
}

export function outcomeTone (ir: Ir, flow: string, outcome: string | null): Tone {
  if (!outcome) return 'bad'
  return ir.look.tones[`${flow}.${outcome}`] ?? (outcome === mainOutcome(ir, flow) ? 'good' : 'neutral')
}

export function answerTone (ir: Ir, flow: string, step: string, answer: string): Tone {
  return ir.look.tones[`${flow}.${step}.${answer}`] ?? 'neutral'
}

/** A scenario of the same flow that ends with this outcome, to play instead. */
export function scenarioEnding (ir: Ir, flow: string, outcome: string): string | null {
  return ir.runs.find(run => run.flow === flow && run.outcome === outcome)?.scenario ?? null
}


export type BeatType = 'title' | 'step' | 'blocked' | 'decision' | 'answer' | 'goto' | 'end' | 'stop'
export interface Beat { type: BeatType, key: string, index: number, t0: number, dur: number, event: TraceEvent | null, before: State, after: State }
export interface Reel { run: Run, beats: Beat[], total: number }

const DURATION: Record<BeatType, number> = { title: 1900, step: 1800, blocked: 2600, decision: 2100, answer: 1800, goto: 1300, end: 3000, stop: 3200 }

function typesField (ir: Ir, run: Run, event: TraceEvent): boolean {
  if (actorType(ir, event.from ?? '') !== 'person') return false
  const screen = ir.look.screens[`${run.flow}.${event.step}`]
  return !!screen?.parts.some(part => part.type === 'field' && (part.texts[1] || part.from))
}

const READ_MS = 260
const LANDS = 0.56
const SETTLE_TIME = 700
/** Extra time a beat needs so its words can be read at an unhurried pace. */
function reading (text: string, covered: number): number {
  return Math.max(0, text.split(/\s+/).filter(Boolean).length * READ_MS - covered)
}

function stepText (ir: Ir, flow: string, step: string): string {
  return requirementFor(ir, flow, step)?.text ?? ir.flows.find(one => one.id === flow)?.steps.find(one => one.name === step)?.action ?? step
}

/** Time to leave after a spoken line before the next beat starts. */
const SPOKEN_PAUSE = 500

/** The beats of a run. `spoken` gives, by beat key, how long a recorded line
 * runs in milliseconds, so a narrated beat lasts until its line is said. */
export function reel (ir: Ir, run: Run, spoken: Record<string, number> = {}): Reel {
  const beats: Beat[] = []
  let state: State = run.start ?? {}
  let t = 0
  const push = (type: BeatType, key: string, event: TraceEvent | null, after: State, extra = 0) => {
    const said = spoken[key]
    const dur = Math.max(DURATION[type] + extra, said ? said + SPOKEN_PAUSE : 0)
    beats.push({ type, key, index: beats.length, t0: t, dur, event, before: state, after })
    t += dur
    state = after
  }
  push('title', 'title', null, state)
  let previous: string | null = null
  run.trace.forEach((event, index) => {
    const key = `e${index}`
    if (event.type === 'step') {
      const self = event.from === event.to
      const text = stepText(ir, run.flow, event.step ?? '')
      push('step', key, event, event.state ?? state, (self ? -300 : typesField(ir, run, event) ? 700 : 0) + reading(text, 0))
    } else if (event.type === 'decision' || event.type === 'answer') {
      const arrive = previous === 'decision' || previous === 'answer' ? 0 : SETTLE_TIME
      push(event.type, key, event, state, arrive + reading(event.label ?? event.expression ?? '', 700))
    } else if (event.type in DURATION) {
      push(event.type as BeatType, key, event, state)
    }
    previous = event.type
  })
  return { run, beats, total: t }
}

export function beatAt (reelOf: Reel, time: number): { beat: Beat, progress: number } {
  const t = Math.max(0, Math.min(reelOf.total - 0.001, time))
  const beat = reelOf.beats.find(one => t < one.t0 + one.dur) ?? reelOf.beats[reelOf.beats.length - 1]
  return { beat, progress: Math.max(0, Math.min(1, (t - beat.t0) / beat.dur)) }
}


export interface Camera { scale: number, x: number, y: number }
export type Point = [number, number]
export interface Hop { from: string, to: string, path: Point[], at: { x: number, y: number }, visible: boolean, label: string, icon: string | null, self: boolean }
export interface ShownScreen { actor: string, kind: string, screen: Screen, typed: number | null, sentence: boolean }
export interface Card { actor: string, label: string, icon: string | null, answer: { text: string, tone: Tone } | null, fresh: boolean }
export interface Stamp { actor: string, text: string, tone: Tone }
export interface ShownValue { path: string, label: string, icon: string | null, as: string, of: number | null, unit: string | null, value: unknown, was: unknown, words: Record<string, string>, changed: boolean }
export interface CheckRow {
  key: string
  question: string
  answer: string | null
  reasons: { path: string, label: string, value: string }[]
  goes: Road
  other: (Road & { answer: string, scenario: string | null }) | null
  now: boolean
}
export interface Overlay {
  type: 'title' | 'checks' | 'outcome' | 'stop'
  title: string
  text: string
  tone: Tone
  ways?: { label: string, leads: string, tone: Tone, taken: boolean | null, scenario: string | null }[]
  checks?: { text: string, held: boolean }[]
  rows?: CheckRow[]
  box?: Box
}
export interface Caption { id: string, text: string, say: string | null, rules: { text: string, checked: boolean }[] }
export interface Note { actor: string, box: Box, id: string, text: string, say: string | null, rules: { text: string, checked: boolean }[], tone: Tone }
export interface Frame {
  beat: Beat
  note: Note | null
  settled: boolean
  progress: number
  camera: Camera
  active: string[]
  hop: Hop | null
  screens: ShownScreen[]
  cards: Card[]
  stamps: Stamp[]
  values: ShownValue[]
  overlay: Overlay | null
  caption: Caption
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

export function edgeToward (box: Box, point: { x: number, y: number }) {
  const c = centre(box)
  const dx = point.x - c.x
  const dy = point.y - c.y
  const s = Math.min((box.w / 2) / Math.abs(dx || 1e-6), (box.h / 2) / Math.abs(dy || 1e-6))
  return { x: c.x + dx * s, y: c.y + dy * s }
}

/** The whole world, as large as the view allows and never larger than life. */
export function overview (stage: Layout): Camera {
  const used = { w: Math.max(...stage.places.map(p => p.box.x + p.box.w)) + STAGE.pad, h: Math.max(...stage.places.map(p => p.box.y + p.box.h)) + STAGE.pad }
  const scale = Math.min(1, stage.view.w / used.w, stage.view.h / used.h)
  return { scale, x: (stage.view.w - used.w * scale) / 2, y: Math.min(STAGE.pad, (stage.view.h - used.h * scale) / 2) }
}

/** A camera that keeps these boxes, and a margin around them, in view. */
export function cameraOn (stage: Layout, boxes: Box[], zoom = true): Camera {
  const whole = overview(stage)
  if (!boxes.length || !zoom) return whole
  const view = stage.view
  const margin = 56
  const x0 = Math.min(...boxes.map(b => b.x)) - margin
  const y0 = Math.min(...boxes.map(b => b.y)) - margin - 30
  const x1 = Math.max(...boxes.map(b => b.x + b.w)) + margin
  const y1 = Math.max(...boxes.map(b => b.y + b.h)) + margin + LABEL
  const scale = clamp(Math.min(view.w / (x1 - x0), view.h / (y1 - y0)), whole.scale, MAX_ZOOM)
  if (scale === whole.scale) return whole
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  return {
    scale,
    x: clamp(view.w / 2 - cx * scale, view.w - stage.width * scale, 0),
    y: clamp(view.h / 2 - cy * scale, view.h - stage.height * scale, 0),
  }
}

export function stepActors (ir: Ir, run: Run, event: TraceEvent): string[] {
  const step = stepOf(ir, `${run.flow}.${event.step}`)
  return [...new Set([event.from ?? step?.from, event.to ?? step?.to].filter(Boolean) as string[])]
}

function cameraFor (ir: Ir, stage: Layout, run: Run, beats: Beat[], index: number, zoom: boolean): Camera {
  for (let i = index; i >= 0; i--) {
    const beat = beats[i]
    if (beat.type === 'title' || beat.type === 'end' || beat.type === 'stop') return overview(stage)
    const focus = focusOf(ir, stage, run, beats, i)
    if (focus) return cameraOn(stage, focus, zoom)
  }
  return overview(stage)
}

/** What a beat needs in view: the actors it moves between and the words placed beside them. */
function focusOf (ir: Ir, stage: Layout, run: Run, beats: Beat[], index: number): Box[] | null {
  const beat = beats[index]
  const event = beat.event
  if (!event) return null
  if (beat.type === 'step' || beat.type === 'blocked') {
    const boxes = stepActors(ir, run, event).map(id => stage.actors[id]?.box).filter(Boolean) as Box[]
    const note = noteBox(ir, stage, run, beats, index)
    return note ? [...boxes, note] : boxes
  }
  if (beat.type === 'decision' || beat.type === 'answer') {
    const actor = deciderOf(ir, run, beats, index)
    if (!actor || !stage.actors[actor]) return null
    return [stage.actors[actor].box, checksBox(ir, stage, run, beats, index)]
  }
  if (beat.type === 'goto') {
    const actor = anchorOf(ir, run, beats, index)
    const note = noteBox(ir, stage, run, beats, index)
    return actor && stage.actors[actor] && note ? [stage.actors[actor].box, note] : null
  }
  return null
}

/** The actor a run of checks happens at: whoever received the last message before it. */
export function deciderOf (ir: Ir, run: Run, beats: Beat[], index: number): string | null {
  for (let i = index; i >= 0; i--) {
    const event = beats[i].event
    if (beats[i].type === 'step' && event) return event.to ?? stepOf(ir, `${run.flow}.${event.step}`)?.to ?? null
  }
  const first = ir.flows.find(one => one.id === run.flow)?.steps[0]
  return first?.to ?? first?.from ?? null
}

/** The actor a beat's words are written beside. */
export function anchorOf (ir: Ir, run: Run, beats: Beat[], index: number): string | null {
  const beat = beats[index]
  const event = beat.event
  if (!event) return null
  if (beat.type === 'step' || beat.type === 'blocked') {
    const step = stepOf(ir, `${run.flow}.${event.step}`)
    const to = event.to ?? step?.to ?? null
    const from = event.from ?? step?.from ?? null
    return to && from && actorType(ir, to) === 'person' && actorType(ir, from) !== 'person' ? from : to
  }
  if (beat.type === 'goto') return stepOf(ir, `${run.flow}.${event.step}`)?.from ?? null
  if (beat.type === 'decision' || beat.type === 'answer') return deciderOf(ir, run, beats, index)
  return null
}

export const NOTE_WIDTH = 340
export const CHECKS_WIDTH = 420
const SIDE_GAP = 20

function overlaps (a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** A w by h box next to an actor, inside the world, that never covers the
 * actors in play and covers as little else as it can. */
export function beside (stage: Layout, actor: string, w: number, h: number, play: string[] = [actor]): Box {
  const a = stage.actors[actor].box
  const below = a.y + a.h + LABEL + 8
  const above = a.y - SIDE_GAP - h
  const right = a.x + a.w + SIDE_GAP
  const left = a.x - SIDE_GAP - w
  const sides: Box[] = [
    { x: right, y: a.y + a.h / 2 - h / 2, w, h },
    { x: left, y: a.y + a.h / 2 - h / 2, w, h },
    { x: right, y: a.y, w, h },
    { x: left, y: a.y, w, h },
    { x: right, y: a.y + a.h - h, w, h },
    { x: left, y: a.y + a.h - h, w, h },
    { x: a.x + a.w / 2 - w / 2, y: below, w, h },
    { x: a.x + a.w / 2 - w / 2, y: above, w, h },
    { x: a.x, y: below, w, h },
    { x: a.x + a.w - w, y: below, w, h },
    { x: a.x, y: above, w, h },
    { x: a.x + a.w - w, y: above, w, h },
  ].map(one => ({
    ...one,
    x: Math.max(STAGE.pad, Math.min(stage.width - STAGE.pad - w, one.x)),
    y: Math.max(STAGE.pad, Math.min(stage.height - STAGE.pad - h, one.y)),
  }))
  const key = `${actor}|${w}|${h}|${play.join(',')}`
  const known = placed.get(stage) ?? new Map<string, Box>()
  placed.set(stage, known)
  if (known.has(key)) return known.get(key)!
  const others = Object.values(stage.actors).map(one => ({ id: one.id, box: { x: one.box.x - 8, y: one.box.y - 8, w: one.box.w + 16, h: one.box.h + LABEL + 12 } }))
  const plates = nameplates(stage)
  const cost = (box: Box) =>
    others.reduce((sum, other) => sum + overlaps(box, other.box) * (play.includes(other.id) ? 100 : 0.004), 0) +
    plates.reduce((sum, plate) => sum + overlaps(box, plate) * 0.05, 0)
  const fit = (box: Box): Box => ({
    ...box,
    x: Math.max(STAGE.pad, Math.min(stage.width - STAGE.pad - w, box.x)),
    y: Math.max(STAGE.pad, Math.min(stage.height - STAGE.pad - h, box.y)),
  })
  const c = centre(a)
  const near = (box: Box) => Math.hypot(
    Math.max(0, a.x - (box.x + box.w), box.x - (a.x + a.w)),
    Math.max(0, a.y - (box.y + box.h), box.y - (a.y + a.h)),
  )
  const grid: Box[] = []
  for (let dx = -720; dx <= 720; dx += 40) {
    for (let dy = -480; dy <= 480; dy += 40) grid.push(fit({ x: c.x + dx - w / 2, y: c.y + dy - h / 2, w, h }))
  }
  let best = sides[0]
  let least = Infinity
  for (const side of [...sides, ...grid]) {
    const score = cost(side) + near(side) * 2 + (sides.includes(side) ? 0 : 30)
    if (score < least) { least = score; best = side }
  }
  known.set(key, best)
  return best
}

const placed = new WeakMap<Layout, Map<string, Box>>()

function lines (text: string, perLine: number): number {
  return Math.max(1, Math.ceil(text.length / perLine))
}

function noteBox (ir: Ir, stage: Layout, run: Run, beats: Beat[], index: number): Box | null {
  const actor = anchorOf(ir, run, beats, index)
  if (!actor || !stage.actors[actor]) return null
  const caption = captionAt(ir, run, beats[index], 1)
  const height = 40 + lines(caption.text, 34) * 24 + (caption.say ? lines(caption.say, 40) * 21 + 6 : 0) + (caption.rules.length ? 30 : 0)
  const event = beats[index].event
  const play = beats[index].type === 'goto' || !event ? [actor] : [actor, ...stepActors(ir, run, event)]
  return beside(stage, actor, NOTE_WIDTH, height, play)
}

function checkGroup (beats: Beat[], index: number): [number, number] {
  const asks = (one: Beat | undefined) => one?.type === 'decision' || one?.type === 'answer'
  let first = index
  while (asks(beats[first - 1])) first--
  let last = index
  while (asks(beats[last + 1])) last++
  return [first, last]
}

function checksBox (ir: Ir, stage: Layout, run: Run, beats: Beat[], index: number): Box {
  const [first, last] = checkGroup(beats, index)
  const height = 44 + (last - first) * 44 + 128
  return beside(stage, deciderOf(ir, run, beats, first) ?? '', CHECKS_WIDTH, height)
}

function screenActors (stage: Layout) {
  return Object.values(stage.actors).filter(one => one.kind === 'screen')
}

function screensAt (ir: Ir, stage: Layout, run: Run, beats: Beat[], index: number, progress: number): ShownScreen[] {
  const flow = ir.flows.find(one => one.id === run.flow)
  const devices = screenActors(stage)
  const declared = (actor: string) => Object.keys(ir.look.screens).some((key) => {
    if (key.endsWith('.start')) return false
    const step = stepOf(ir, key)
    return !!step && (step.from === actor || step.to === actor)
  })
  const firstDevice = flow?.steps
    .flatMap(step => [step.from, step.to])
    .find(id => devices.some(one => one.id === id))
  const shown: ShownScreen[] = []
  for (const device of devices) {
    let screen: Screen | null = device.id === firstDevice ? ir.look.screens[`${run.flow}.start`] ?? null : null
    let state: State = run.start ?? {}
    let typed: number | null = null
    let sentence = false
    for (let i = 1; i <= index; i++) {
      const beat = beats[i]
      const event = beat.event
      if (beat.type !== 'step' || !event || (event.from !== device.id && event.to !== device.id)) continue
      const typing = actorType(ir, event.from ?? '') === 'person'
      const switchAt = typing ? 0.12 : 0.6
      if (i === index && progress < switchAt) continue
      const own = ir.look.screens[`${run.flow}.${event.step}`]
      if (own) {
        screen = own
        sentence = false
      } else if (!declared(device.id)) {
        const req = requirementFor(ir, run.flow, event.step ?? '')
        screen = { title: flow?.steps.find(one => one.name === event.step)?.action ?? '', parts: req ? [{ type: 'text', texts: [req.text] }] : [] }
        sentence = true
      } else continue
      state = beat.after
      typed = i === index && typing && own ? clamp((progress - 0.12) / 0.55) : null
    }
    if (screen) shown.push({ actor: device.id, kind: device.screen ?? 'phone', screen: fillScreen(screen, state), typed, sentence })
  }
  return shown
}

export function fillScreen (screen: Screen, state: State): Screen {
  return {
    title: fill(screen.title, state),
    parts: screen.parts.map(part => ({
      ...part,
      texts: part.texts.map(text => fill(text, state)),
      ...(part.from ? { value: value(state, part.from) } : {}),
    })),
  }
}

function cardsAt (ir: Ir, run: Run, beats: Beat[], index: number, progress: number): Card[] {
  const cards: Card[] = []
  for (let i = 1; i <= index; i++) {
    const beat = beats[i]
    const event = beat.event
    if (!event) continue
    if (beat.type === 'step') {
      const carry = ir.look.carry[`${run.flow}.${event.step}`]
      if (!carry?.leaves || (i === index && progress < 0.62)) continue
      const thing = ir.look.things[carry.thing]
      const answer = event.answer && ir.flows.find(one => one.id === run.flow)?.steps.find(one => one.name === event.step)
        ? { text: event.answer, tone: answerTone(ir, run.flow, event.step ?? '', event.answer) }
        : null
      cards.push({ actor: event.to ?? '', label: fill(carry.label ?? thing?.label, beat.after), icon: thing?.icon ?? null, answer, fresh: i === index })
    }
  }
  return cards
}

function hopAt (ir: Ir, stage: Layout, run: Run, beat: Beat, progress: number): Hop | null {
  const event = beat.event
  if (beat.type !== 'step' || !event?.from || !event.to) return null
  const from = stage.actors[event.from]?.box
  const to = stage.actors[event.to]?.box
  if (!from || !to) return null
  const carry = ir.look.carry[`${run.flow}.${event.step}`]
  const thing = carry ? ir.look.things[carry.thing] : undefined
  const state = progress > 0.62 ? beat.after : beat.before
  let label = carry ? fill(carry.label ?? thing?.label, state) : ir.flows.find(one => one.id === run.flow)?.steps.find(one => one.name === event.step)?.action ?? ''
  if (thing?.shows) label += ` · ${String(value(state, thing.shows))}`
  if (event.from === event.to) {
    const c = centre(from)
    const q = clamp((progress - 0.15) / 0.6)
    return { from: event.from, to: event.to, path: [[c.x, from.y]], at: { x: c.x, y: from.y - 22 - q * 12 }, visible: progress > 0.12 && progress < 0.9, label, icon: thing?.icon ?? null, self: true }
  }
  const path = route(stage, event.from, event.to)
  const q = ease(clamp((progress - 0.31) / (LANDS - 0.33)))
  const [x, y] = along(path, q)
  return { from: event.from, to: event.to, path, at: { x, y }, visible: progress > 0.3 && progress < LANDS, label, icon: thing?.icon ?? null, self: false }
}

function segmentHits (a: Point, z: Point, b: Box): boolean {
  const pad = 6
  const x0 = b.x - pad; const x1 = b.x + b.w + pad; const y0 = b.y - pad; const y1 = b.y + b.h + LABEL
  let t0 = 0
  let t1 = 1
  const dx = z[0] - a[0]
  const dy = z[1] - a[1]
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
    if (p === 0) { if (q < 0) return false; continue }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return false
  }
  return true
}

/** Where each place's name is written, so lines can keep off it. */
export function nameplates (stage: Layout): Box[] {
  return stage.places.map(place => ({
    x: place.box.x + 10,
    y: place.box.y + 8,
    w: Math.min(place.box.w - 20, 30 + place.name.length * 8),
    h: STAGE.header - 16,
  }))
}

/** How many other actors a route runs through. */
export function crossings (stage: Layout, path: Point[], from: string, to: string): number {
  const others = Object.values(stage.actors).filter(one => one.id !== from && one.id !== to)
  return others.filter(one => path.slice(1).some((point, i) => segmentHits(path[i], point, one.box))).length
}

/** A step line, all right angles: straight down or up between actors in one
 * column, out of the facing side and across between actors side by side, and
 * around through a clear lane above or below when anything stands between. */
export function route (stage: Layout, from: string, to: string): Point[] {
  const a = stage.actors[from].box
  const b = stage.actors[to].box
  const lo = Math.max(a.x, b.x)
  const hi = Math.min(a.x + a.w, b.x + b.w)
  let direct: Point[]
  if (hi - lo > 12) {
    const x = (lo + hi) / 2
    direct = a.y < b.y ? [[x, a.y + a.h], [x, b.y]] : [[x, a.y], [x, b.y + b.h]]
  } else {
    const rightward = b.x >= a.x + a.w
    const sx = rightward ? a.x + a.w : a.x
    const ex = rightward ? b.x : b.x + b.w
    const ay = centre(a).y
    const by = centre(b).y
    const mx = (sx + ex) / 2
    direct = Math.abs(ay - by) < 1 ? [[sx, ay], [ex, ay]] : [[sx, ay], [mx, ay], [mx, by], [ex, by]]
  }
  if (!crossings(stage, direct, from, to) && !nameplates(stage).some(plate => direct.slice(1).some((point, i) => segmentHits(direct[i], point, { ...plate, h: plate.h - LABEL })))) return direct
  return search(stage, from, to) ?? direct
}

const CELL = 12
const TURN = 8
const found = new WeakMap<Layout, Map<string, Point[] | null>>()

/** The shortest right-angle path between two actors that keeps clear of every
 * other actor and its name, preferring fewer turns. */
function search (stage: Layout, from: string, to: string): Point[] | null {
  const known = found.get(stage) ?? new Map<string, Point[] | null>()
  found.set(stage, known)
  const key = `${from}>${to}`
  if (known.has(key)) return known.get(key)!
  const cols = Math.ceil(stage.width / CELL)
  const rows = Math.ceil(stage.height / CELL)
  const blocked = new Uint8Array(cols * rows)
  const keep = (b: Box, below: number) => {
    for (let r = Math.max(0, Math.floor((b.y - 10) / CELL)); r <= Math.min(rows - 1, Math.floor((b.y + b.h + below) / CELL)); r++) {
      for (let c = Math.max(0, Math.floor((b.x - 10) / CELL)); c <= Math.min(cols - 1, Math.floor((b.x + b.w + 10) / CELL)); c++) blocked[r * cols + c] = 1
    }
  }
  for (const one of Object.values(stage.actors)) if (one.id !== from && one.id !== to) keep(one.box, LABEL + 6)
  for (const plate of nameplates(stage)) keep(plate, 4)
  const a = stage.actors[from].box
  const z = stage.actors[to].box
  const cell = (p: { x: number, y: number }) => [Math.min(cols - 1, Math.floor(p.x / CELL)), Math.min(rows - 1, Math.floor(p.y / CELL))]
  const [sc, sr] = cell(centre(a))
  const [gc, gr] = cell(centre(z))
  const size = cols * rows * 4
  const cost = new Float64Array(size).fill(Infinity)
  const back = new Int32Array(size).fill(-1)
  const moves = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const open: number[] = []
  const push = (state: number) => {
    open.push(state)
    let i = open.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (cost[open[up]] <= cost[open[i]]) break
      ;[open[up], open[i]] = [open[i], open[up]]
      i = up
    }
  }
  const pop = () => {
    const top = open[0]
    const last = open.pop()!
    if (open.length) {
      open[0] = last
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < open.length && cost[open[l]] < cost[open[m]]) m = l
        if (r < open.length && cost[open[r]] < cost[open[m]]) m = r
        if (m === i) break
        ;[open[m], open[i]] = [open[i], open[m]]
        i = m
      }
    }
    return top
  }
  for (let d = 0; d < 4; d++) {
    const state = (sr * cols + sc) * 4 + d
    cost[state] = 0
    push(state)
  }
  let end = -1
  while (open.length) {
    const state = pop()
    const at = state >> 2
    const dir = state & 3
    const c = at % cols
    const r = (at - c) / cols
    if (c === gc && r === gr) { end = state; break }
    moves.forEach(([dc, dr], d) => {
      const nc = c + dc
      const nr = r + dr
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || blocked[nr * cols + nc]) return
      const next = (nr * cols + nc) * 4 + d
      const step = cost[state] + 1 + (d === dir ? 0 : TURN)
      if (step < cost[next]) { cost[next] = step; back[next] = state; push(next) }
    })
  }
  if (end < 0) { known.set(key, null); return null }
  const cells: Point[] = []
  for (let state = end; state >= 0; state = back[state]) {
    const at = state >> 2
    cells.push([(at % cols) * CELL + CELL / 2, Math.floor(at / cols) * CELL + CELL / 2])
  }
  cells.reverse()
  const inside = (p: Point, b: Box) => p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h
  let first = 0
  while (first < cells.length - 1 && inside(cells[first + 1], a)) first++
  let last = cells.length - 1
  while (last > first + 1 && inside(cells[last - 1], z)) last--
  const run = cells.slice(first, last + 1)
  const corners: Point[] = [run[0]]
  for (let i = 1; i < run.length - 1; i++) {
    const flat = run[i - 1][1] === run[i][1] && run[i][1] === run[i + 1][1]
    const upright = run[i - 1][0] === run[i][0] && run[i][0] === run[i + 1][0]
    if (!flat && !upright) corners.push(run[i])
  }
  corners.push(run[run.length - 1])
  const onEdge = (p: Point, q: Point, b: Box): Point => {
    if (p[0] === q[0]) return [p[0], q[1] > p[1] ? b.y + b.h : b.y]
    return [q[0] > p[0] ? b.x + b.w : b.x, p[1]]
  }
  corners[0] = onEdge(corners[0], corners[1] ?? corners[0], a)
  const n = corners.length - 1
  corners[n] = onEdge(corners[n], corners[n - 1] ?? corners[n], z)
  known.set(key, corners)
  return corners
}

/** The point a share q of the way along a route. */
export function along (path: Point[], q: number): Point {
  if (path.length < 2) return path[0]
  const lengths = path.slice(1).map((point, i) => Math.hypot(point[0] - path[i][0], point[1] - path[i][1]))
  let left = lengths.reduce((sum, one) => sum + one, 0) * clamp(q)
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] ? left / lengths[i] : 0
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]
    }
    left -= lengths[i]
  }
  return path[path.length - 1]
}

function stampsAt (ir: Ir, run: Run, beat: Beat, progress: number): Stamp[] {
  const event = beat.event
  if (!event || progress < 0.6) return []
  const text = (id: string) => ir.rules.find(one => one.id === id)?.id ?? ir.policies.find(one => one.id === id)?.id ?? id
  if (beat.type === 'blocked') {
    const failed = [...(event.rules ?? []), ...(event.policies ?? [])].filter(one => one.value === false)
    return failed.map(one => ({ actor: stepOf(ir, `${run.flow}.${event.step}`)?.from ?? '', text: `${text(one.id)} blocks`, tone: 'bad' as Tone }))
  }
  if (beat.type !== 'step') return []
  const stamps: Stamp[] = (event.rules ?? []).map(rule => ({ actor: event.to ?? '', text: `${rule.id} ${rule.value === true ? 'holds' : 'applies'}`, tone: rule.value === true ? 'good' : 'neutral' }))
  if (event.answer) stamps.push({ actor: event.to ?? '', text: `answers ${event.answer}`, tone: answerTone(ir, run.flow, event.step ?? '', event.answer) })
  return stamps
}

function valuesAt (ir: Ir, run: Run, reelOf: Reel, beat: Beat, progress: number): ShownValue[] {
  const settled = beat.type === 'step' && progress > 0.62
  const state = settled ? beat.after : beat.before
  const changed = new Set(settled ? (beat.event?.changes ?? []).map(one => one.path) : [])
  const shows = ir.look.shows.length
    ? ir.look.shows
    : [...new Set(run.trace.flatMap(event => (event.changes ?? []).map(one => one.path)))].map(path => ({ path, label: path, icon: null, as: 'value', of: null, unit: null, values: {} }))
  void reelOf
  return shows.map(show => ({
    path: show.path,
    label: show.label,
    icon: show.icon,
    as: show.as,
    of: show.of,
    unit: show.unit,
    value: value(state, show.path),
    was: changed.has(show.path) ? value(beat.before, show.path) : undefined,
    words: show.values,
    changed: changed.has(show.path),
  }))
}

function overlayAt (ir: Ir, run: Run, beats: Beat[], beat: Beat, progress: number, stage?: Layout): Overlay | null {
  const flow = ir.flows.find(one => one.id === run.flow)
  const event = beat.event
  if (beat.type === 'title') {
    const title = ir.scenarios.find(one => one.id === run.scenario)?.title || run.scenario
    return { type: 'title', title, text: flow?.trigger ? `When ${flow.trigger}.` : flow?.title ?? '', tone: 'neutral' }
  }
  if ((beat.type === 'decision' || beat.type === 'answer') && event) {
    const asks = (one: Beat | undefined) => one?.type === 'decision' || one?.type === 'answer'
    let first = beat.index
    while (asks(beats[first - 1])) first--
    const answerAt = first === beat.index ? 0.55 : 0.35
    const rows = beats.slice(first, beat.index + 1).map(one => checkRow(ir, run, one, one.index < beat.index || progress > answerAt, one.index === beat.index))
    return { type: 'checks', title: '', text: '', tone: 'neutral', rows, box: stage ? checksBox(ir, stage, run, beats, beat.index) : undefined }
  }
  if (beat.type === 'end' && event) {
    const outcome = event.outcome ?? ''
    const text = flow?.body ? findEnding(flow.body, outcome) : ''
    return {
      type: 'outcome',
      title: outcome,
      text,
      tone: outcomeTone(ir, run.flow, outcome),
      checks: [
        { text: run.passed ? 'scenario passes' : 'scenario fails', held: run.passed },
        ...(run.expectations ?? []).filter(one => one.expect !== outcome).map(one => ({ text: one.expect, held: one.held })),
      ],
    }
  }
  if (beat.type === 'stop' && event) {
    return {
      type: 'stop',
      title: 'Stopped',
      text: event.reason ?? '',
      tone: run.passed ? 'warn' : 'bad',
      checks: [
        { text: run.passed ? 'scenario passes' : 'scenario fails', held: run.passed },
        ...(run.expectations ?? []).map(one => ({ text: one.expect, held: one.held })),
      ],
    }
  }
  return null
}

function checkRow (ir: Ir, run: Run, beat: Beat, shown: boolean, now: boolean): CheckRow {
  const event = beat.event!
  const branch = event.line != null ? branches(ir, run.flow).get(event.line) : undefined
  const enters = branch
    ? (branch.leads.type === 'end' || branch.leads.type === 'goto'
        ? road(ir, run.flow, { type: branch.leads.type, target: branch.leads.target })
        : road(ir, run.flow, branch.inside))
    : road(ir, run.flow, null)
  const skips = road(ir, run.flow, branch?.after ?? null)
  if (beat.type === 'answer') {
    const step = stepOf(ir, `${run.flow}.${event.step}`)
    const who = ir.actors.find(one => one.id === step?.to)?.name ?? event.step
    return {
      key: `answer:${event.step}:${beat.index}`,
      question: `What does ${who} answer?`,
      answer: shown ? event.answer ?? null : null,
      reasons: [],
      goes: { ...enters, tone: enters.outcome ? enters.tone : answerTone(ir, run.flow, event.step ?? '', event.answer ?? '') },
      other: { ...skips, answer: 'Other answers', scenario: null },
      now,
    }
  }
  const taken = !!event.value
  const yes = { ...enters, answer: 'Yes' }
  const no = { ...skips, answer: 'No' }
  const missed = taken ? no : yes
  return {
    key: `decision:${event.line}:${beat.index}`,
    question: `${branch?.label ?? event.label ?? event.expression}?`,
    answer: shown ? (taken ? 'Yes' : 'No') : null,
    reasons: reasons(ir, event.expression ?? '', beat.before),
    goes: taken ? yes : no,
    other: { ...missed, scenario: missed.outcome ? scenarioEnding(ir, run.flow, missed.outcome) : null },
    now,
  }
}

function findEnding (body: BodyNode[], outcome: string): string {
  for (const node of body) {
    if (node.type === 'end' && node.target === outcome) return node.text ?? ''
    const inner = node.body ? findEnding(node.body, outcome) : ''
    if (inner) return inner
  }
  return ''
}

function captionAt (ir: Ir, run: Run, beat: Beat, progress: number): Caption {
  const event = beat.event
  if (beat.type === 'step' && event) {
    const req = requirementFor(ir, run.flow, event.step ?? '')
    const step = ir.flows.find(one => one.id === run.flow)?.steps.find(one => one.name === event.step)
    const rules = progress > 0.6
      ? (event.rules ?? []).map(rule => ({ text: ir.rules.find(one => one.id === rule.id)?.text ?? rule.id, checked: rule.value === true }))
      : []
    const say = ir.look.say[`${run.flow}.${event.step}`]
    return { id: req?.id ?? event.step ?? '', text: req?.text ?? step?.action ?? '', say: say && progress > 0.45 ? fill(say, beat.after) : null, rules }
  }
  if (beat.type === 'blocked' && event) {
    const failed = [...(event.rules ?? []), ...(event.policies ?? [])].filter(one => one.value === false)
    return { id: event.step ?? '', text: `Stopped because a rule fails: ${failed.map(one => ir.rules.find(r => r.id === one.id)?.text ?? ir.policies.find(p => p.id === one.id)?.text ?? one.id).join(' ')}`, say: null, rules: [] }
  }
  if (beat.type === 'decision' && event) return { id: event.expression ?? '', text: `${event.label ?? event.expression}? ${progress > 0.35 ? (event.value ? 'Yes.' : 'No.') : ''}`.trim(), say: null, rules: [] }
  if (beat.type === 'answer' && event) return { id: `${event.step}.${event.answer}`, text: event.label ?? `${event.step} answers ${event.answer}`, say: null, rules: [] }
  if (beat.type === 'goto' && event) return { id: 'goto', text: `Back to: ${stepOf(ir, `${run.flow}.${event.step}`)?.action ?? event.step}`, say: null, rules: [] }
  if (beat.type === 'end' && event) return { id: `${run.flow}.${event.outcome}`, text: findEnding(ir.flows.find(one => one.id === run.flow)?.body ?? [], event.outcome ?? ''), say: null, rules: [] }
  if (beat.type === 'stop' && event) return { id: event.code ?? 'stop', text: event.reason ?? '', say: null, rules: [] }
  return { id: run.scenario, text: ir.scenarios.find(one => one.id === run.scenario)?.title ?? '', say: null, rules: [] }
}

export function frameAt (ir: Ir, stage: Layout, reelOf: Reel, time: number, { zoom = true } = {}): Frame {
  const { beat, progress } = beatAt(reelOf, time)
  const { beats, run } = reelOf
  const previous = cameraFor(ir, stage, run, beats, beat.index - 1, zoom)
  const here = cameraFor(ir, stage, run, beats, beat.index, zoom)
  const moves = Math.abs(previous.scale - here.scale) > 1e-6 || Math.abs(previous.x - here.x) > 0.5 || Math.abs(previous.y - here.y) > 0.5
  const travel = moves ? 0.3 : 0
  const p = travel ? ease(clamp(progress / travel)) : 1
  const camera = { scale: lerp(previous.scale, here.scale, p), x: lerp(previous.x, here.x, p), y: lerp(previous.y, here.y, p) }
  const settled = progress >= travel
  const active = (beat.type === 'step' || beat.type === 'blocked') && beat.event
    ? stepActors(ir, run, beat.event)
    : (beat.type === 'decision' || beat.type === 'answer') && settled ? [deciderOf(ir, run, beats, beat.index)].filter(Boolean) as string[] : []
  const anchor = anchorOf(ir, run, beats, beat.index)
  const caption = captionAt(ir, run, beat, progress)
  const noted = (beat.type === 'step' || beat.type === 'blocked' || beat.type === 'goto') && anchor && stage.actors[anchor]
  const hops = beat.type === 'step' && !!beat.event?.from && !!beat.event?.to && beat.event.from !== beat.event.to
  const note: Note | null = noted && settled && (!hops || progress >= LANDS)
    ? { actor: anchor!, box: noteBox(ir, stage, run, beats, beat.index)!, id: caption.id, text: caption.text, say: caption.say, rules: caption.rules, tone: beat.type === 'blocked' ? 'bad' : 'neutral' }
    : null

  return {
    beat,
    progress,
    camera,
    active,
    note,
    settled,
    hop: hopAt(ir, stage, run, beat, progress),
    screens: screensAt(ir, stage, run, beats, beat.index, progress),
    cards: cardsAt(ir, run, beats, beat.index, progress),
    stamps: stampsAt(ir, run, beat, progress),
    values: valuesAt(ir, run, reelOf, beat, progress),
    overlay: beat.type === 'decision' || beat.type === 'answer' ? (settled ? overlayAt(ir, run, beats, beat, progress, stage) : null) : overlayAt(ir, run, beats, beat, progress, stage),
    caption,
  }
}


export interface PathRow { depth: number, type: 'step' | 'branch' | 'end' | 'goto', key: string, text: string, sub: string, state: 'ahead' | 'done' | 'now' | 'skipped' | 'taken' | 'blocked', leads: string | null, scenario: string | null, tone: Tone }

export function pathRows (ir: Ir, reelOf: Reel, index: number): PathRow[] {
  const { run, beats } = reelOf
  const flow = ir.flows.find(one => one.id === run.flow)
  if (!flow) return []
  const seen = new Set<string>()
  const blocked = new Set<string>()
  const lines = new Map<number, boolean>()
  let now = ''
  for (const beat of beats.slice(0, index + 1)) {
    const event = beat.event
    if (!event) continue
    if (beat.type === 'step' || beat.type === 'blocked') {
      ;(beat.type === 'step' ? seen : blocked).add(`step:${event.step}`)
      if (beat.index === index) now = `step:${event.step}`
    }
    if ((beat.type === 'decision' || beat.type === 'answer') && event.line != null) {
      lines.set(event.line, beat.type === 'answer' ? true : !!event.value)
      if (beat.index === index) now = `branch:${event.line}`
    }
    if (beat.type === 'end') { seen.add(`end:${event.outcome}`); if (beat.index === index) now = `end:${event.outcome}` }
  }
  const rows: PathRow[] = []
  const walk = (body: BodyNode[], depth: number) => {
    for (const node of body) {
      if (node.type === 'step' && node.step) {
        const step = flow.steps.find(one => one.name === node.step)
        const key = `step:${node.step}`
        rows.push({ depth, type: 'step', key, text: ir.actors.find(one => one.id === step?.from)?.name ?? node.step, sub: step?.action ?? '', state: blocked.has(key) ? 'blocked' : now === key ? 'now' : seen.has(key) ? 'done' : 'ahead', leads: null, scenario: null, tone: 'neutral' })
      } else if ((node.type === 'if' || node.type === 'on') && node.line != null) {
        const branch = branches(ir, flow.id).get(node.line)!
        const key = `branch:${node.line}`
        const taken = lines.get(node.line)
        const leads = branch.leads.type === 'end' ? branch.leads.target : branch.leads.type === 'goto' ? `back to ${branch.leads.target}` : null
        rows.push({
          depth,
          type: 'branch',
          key,
          text: `${branch.label}?`,
          sub: '',
          state: now === key ? 'now' : taken === undefined ? 'ahead' : taken ? 'taken' : 'skipped',
          leads,
          scenario: branch.leads.type === 'end' && branch.leads.target && taken !== true ? scenarioEnding(ir, flow.id, branch.leads.target) : null,
          tone: branch.leads.type === 'end' ? outcomeTone(ir, flow.id, branch.leads.target) : 'neutral',
        })
        walk(node.body ?? [], depth + 1)
      } else if (node.type === 'end' && node.target) {
        const key = `end:${node.target}`
        rows.push({ depth, type: 'end', key, text: node.target, sub: node.text ?? '', state: now === key ? 'now' : seen.has(key) ? 'done' : 'ahead', leads: null, scenario: seen.has(key) ? null : scenarioEnding(ir, flow.id, node.target), tone: outcomeTone(ir, flow.id, node.target) })
      } else if (node.type === 'goto' && node.target) {
        rows.push({ depth, type: 'goto', key: `goto:${node.line ?? rows.length}`, text: `Back to ${node.target}`, sub: '', state: 'ahead', leads: null, scenario: null, tone: 'neutral' })
      }
    }
  }
  walk(flow.body, 0)
  return rows
}


export function iconMarkup (ir: Ir, name: string | null | undefined, size = 20): string {
  const icon = name ? ir.look.icons[name] : undefined
  if (!icon) return ''
  return `<svg viewBox="${icon.left} ${icon.top} ${icon.width} ${icon.height}" width="${size}" height="${size}" aria-hidden="true" focusable="false">${icon.body}</svg>`
}
