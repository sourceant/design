import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  STAGE,
  overview,
  crossings,
  anchorOf,
  deciderOf,
  nameplates,
  beatAt,
  branches,
  frameAt,
  layout,
  pathRows,
  reel,
  value,
  type Beat,
  type Box,
  type Ir,
} from './film'

const DIR = join(__dirname, 'fixtures', 'compiled')
const overlapArea = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const SPECS: [string, Ir][] = readdirSync(DIR)
  .filter(name => name.endsWith('.json'))
  .map(name => [name.replace('.json', ''), JSON.parse(readFileSync(join(DIR, name), 'utf8'))])
const RUNS = SPECS.flatMap(([name, ir]) => ir.runs.map(run => [`${name} ${run.scenario}`, ir, run] as const))

const inside = (a: Box, b: Box) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe.each(SPECS)('the stage of %s', (_, ir) => {
  const stage = layout(ir)
  const whole = { x: 0, y: 0, w: stage.width, h: stage.height }

  it('gives every actor a slot inside its place, and every place fits the stage', () => {
    expect(Object.keys(stage.actors).sort()).toEqual(ir.actors.map(one => one.id).sort())
    for (const place of stage.places) {
      expect(inside(place.box, whole)).toBe(true)
      expect(place.box.y + place.box.h, place.id).toBeLessThanOrEqual(stage.view.h)
    }
    for (const [id, slot] of Object.entries(stage.actors)) {
      const place = stage.places.find(one => one.id === ir.look.actors[id].place)!
      expect(inside(slot.box, place.box), id).toBe(true)
      expect(slot.box.w).toBeGreaterThan(40)
      if (place.shelf) expect(overlap(slot.box, place.shelf), id).toBe(false)
    }
  })

  it('overlaps nothing', () => {
    const boxes = [...stage.places.map(one => one.box)]
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j])).toBe(false)
    const slots = Object.values(stage.actors)
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) expect(overlap(slots[i].box, slots[j].box), `${slots[i].id} ${slots[j].id}`).toBe(false)
    }
  })
})

describe.each(RUNS)('the film of %s', (_, ir, run) => {
  const stage = layout(ir)
  const film = reel(ir, run)
  const samples = Array.from({ length: Math.ceil(film.total / 120) + 1 }, (_, i) => Math.min(i * 120, film.total - 1))

  it('has one beat per event the trace records, in order and back to back', () => {
    const events = run.trace.filter(event => ['step', 'blocked', 'decision', 'answer', 'goto', 'end', 'stop'].includes(event.type))
    expect(film.beats.map(beat => beat.event)).toEqual([null, ...events])
    film.beats.forEach((beat, i) => {
      expect(beat.dur).toBeGreaterThan(0)
      if (i) expect(beat.t0).toBe(film.beats[i - 1].t0 + film.beats[i - 1].dur)
    })
    expect(beatAt(film, film.total + 5000).beat).toBe(film.beats.at(-1))
  })

  it('plays the same frames every time', () => {
    for (const t of samples.filter((_, i) => i % 7 === 0)) {
      expect(JSON.stringify(frameAt(ir, layout(ir), reel(ir, run), t))).toBe(JSON.stringify(frameAt(ir, stage, film, t)))
    }
  })

  it('frames both actors of every step, and the whole world for titles and endings', () => {
    const whole = overview(stage)
    const view = stage.view
    for (const t of samples) {
      const { camera, hop, active, beat, progress } = frameAt(ir, stage, film, t)
      expect(camera.scale).toBeGreaterThanOrEqual(whole.scale - 1e-9)
      expect(camera.scale).toBeLessThanOrEqual(1.15 + 1e-9)
      if (hop) expect(active).toEqual(expect.arrayContaining([hop.from, hop.to]))
      if (['title', 'end', 'stop'].includes(beat.type) && progress >= 0.35) expect(camera).toEqual(whole)
      if (['step', 'blocked'].includes(beat.type) && progress >= 0.35) {
        for (const id of active) {
          const b = stage.actors[id].box
          const seen = { x: camera.x + b.x * camera.scale, y: camera.y + b.y * camera.scale, w: b.w * camera.scale, h: b.h * camera.scale }
          expect(inside(seen, view), `${beat.event?.step} ${id}`).toBe(true)
        }
      }
    }
  })

  it('never shows the world smaller than half size', () => {
    expect(overview(stage).scale).toBeGreaterThan(0.45)
  })

  it('shows the state the trace recorded, never a value of its own', () => {
    for (const t of samples) {
      const frame = frameAt(ir, stage, film, t)
      const { beat } = frame
      for (const shown of frame.values) {
        const candidates = [value(beat.before, shown.path), value(beat.after, shown.path)]
        expect(candidates).toContainEqual(shown.value)
      }
      for (const screen of frame.screens) {
        expect(JSON.stringify(screen.screen)).not.toMatch(/\{[A-Za-z_]\w*\.[A-Za-z_]\w*\}/)
      }
    }
  })

  it('carries only what the look says leaves, to the actor it went to', () => {
    const last = frameAt(ir, stage, film, film.total - 1)
    const left = run.trace.filter(event => event.type === 'step' && ir.look.carry[`${run.flow}.${event.step}`]?.leaves)
    expect(last.cards.map(card => card.actor)).toEqual(left.map(event => event.to))
  })

  it('keeps one card through a run of checks, answering each the way the run went, for the reasons in its state', () => {
    for (const beat of film.beats.filter(one => one.type === 'decision' || one.type === 'answer')) {
      const before = frameAt(ir, stage, film, beat.t0 + beat.dur * 0.32).overlay!
      const after = frameAt(ir, stage, film, beat.t0 + beat.dur * 0.9).overlay!
      expect(after.type).toBe('checks')
      const row = after.rows!.at(-1)!
      expect(before.rows!.at(-1)!.answer).toBeNull()
      expect(row.now).toBe(true)
      if (beat.type === 'decision') {
        expect(row.answer).toBe(beat.event!.value ? 'Yes' : 'No')
        for (const reason of row.reasons) expect(reason.path).toMatch(/^[A-Za-z_]\w*\.[A-Za-z_]\w*$/)
      } else {
        expect(row.answer).toBe(beat.event!.answer)
      }
      const previous = film.beats[beat.index - 1]
      const earlier = previous.type === 'decision' || previous.type === 'answer'
      expect(after.rows!.length > 1).toBe(earlier)
      expect(after.rows!.slice(0, -1).every(one => one.answer !== null && !one.now)).toBe(true)
      if (row.other?.scenario) {
        expect(ir.runs.find(one => one.scenario === row.other!.scenario)!.outcome).toBe(row.other.outcome)
      }
    }
  })

  it('moves the camera first, then shows words beside the actor they are about, inside the view', () => {
    const inView = (box: Box, c: { scale: number, x: number, y: number }) => {
      const x0 = box.x * c.scale + c.x
      const y0 = box.y * c.scale + c.y
      return x0 >= -1 && y0 >= -1 && x0 + box.w * c.scale <= stage.view.w + 1 && y0 + box.h * c.scale <= stage.view.h + 1
    }
    for (const beat of film.beats) {
      const start = frameAt(ir, stage, film, beat.t0 + 1)
      const end = frameAt(ir, stage, film, beat.t0 + beat.dur * 0.95)
      if (!start.settled) {
        expect(start.note).toBeNull()
        expect(start.hop?.visible ?? false).toBe(false)
        if (beat.type === 'decision' || beat.type === 'answer') expect(start.overlay).toBeNull()
      }
      expect(end.settled).toBe(true)
      if (end.note) {
        expect(end.note.actor).toBe(anchorOf(ir, film.run, film.beats, beat.index))
        expect(inView(end.note.box, end.camera), `note for ${beat.event?.step} out of view`).toBe(true)
        expect(end.note.text.length).toBeGreaterThan(0)
        expect(end.hop?.visible ?? false, 'words and the moving message at once').toBe(false)
        const n = end.note.box
        const r = stage.actors[end.note.actor].box
        const gap = Math.hypot(Math.max(0, r.x - (n.x + n.w), n.x - (r.x + r.w)), Math.max(0, r.y - (n.y + n.h), n.y - (r.y + r.h)))
        expect(gap, 'note far from its actor').toBeLessThanOrEqual(80)
        for (const id of new Set([end.note.actor, ...end.active])) {
          expect(overlapArea(end.note.box, stage.actors[id].box), `note covers ${id}`).toBe(0)
        }
      }
      if (end.overlay?.type === 'checks') {
        const decider = deciderOf(ir, film.run, film.beats, beat.index)!
        expect(inView(end.overlay.box!, end.camera), 'checks out of view').toBe(true)
        expect(inView(stage.actors[decider].box, end.camera), 'decider out of view').toBe(true)
        expect(overlapArea(end.overlay.box!, stage.actors[decider].box), 'checks cover the decider').toBe(0)
        const d = stage.actors[decider].box
        const c = end.overlay.box!
        const gap = Math.hypot(Math.max(0, d.x - (c.x + c.w), c.x - (d.x + d.w)), Math.max(0, d.y - (c.y + c.h), c.y - (d.y + d.h)))
        expect(gap, 'checks far from the service doing them').toBeLessThanOrEqual(80)
        expect(end.active).toEqual([decider])
      }
    }
  })

  it('holds the camera still through a run of checks', () => {
    film.beats.forEach((beat, i) => {
      const previous = film.beats[i - 1]
      const asks = (one?: Beat) => one?.type === 'decision' || one?.type === 'answer'
      if (!asks(beat) || !asks(previous)) return
      const a = frameAt(ir, stage, film, beat.t0 + 1).camera
      const b = frameAt(ir, stage, film, beat.t0 + beat.dur * 0.9).camera
      expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.scale - b.scale)).toBeLessThan(1e-6)
    })
  })

  it('gives every beat time to read its words', () => {
    film.beats.forEach((beat) => {
      if (beat.type === 'step') {
        const words = frameAt(ir, stage, film, beat.t0 + beat.dur * 0.95).caption.text.split(/\s+/).length
        expect(beat.dur).toBeGreaterThanOrEqual(Math.min(words * 260, 1500))
      }
    })
  })

  it('draws every hop as a step line from the sender to the receiver', () => {
    for (const beat of film.beats.filter(one => one.type === 'step' && one.event!.from !== one.event!.to)) {
      const { hop } = frameAt(ir, stage, film, beat.t0 + beat.dur / 2)
      const path = hop!.path
      path.slice(1).forEach((point, i) => {
        const flat = Math.abs(point[1] - path[i][1]) < 1e-6
        const upright = Math.abs(point[0] - path[i][0]) < 1e-6
        expect(flat || upright, `${beat.event!.step} segment ${i}`).toBe(true)
      })
      const touches = (p: number[], b: Box) => p[0] >= b.x - 0.5 && p[0] <= b.x + b.w + 0.5 && p[1] >= b.y - 0.5 && p[1] <= b.y + b.h + 0.5
      expect(touches(path[0], stage.actors[hop!.from].box)).toBe(true)
      expect(touches(path.at(-1)!, stage.actors[hop!.to].box)).toBe(true)
      expect(crossings(stage, path, hop!.from, hop!.to), `${beat.event!.step} runs through an actor`).toBe(0)
      for (const plate of nameplates(stage)) {
        const hits = path.slice(1).some((point, i) => {
          const [x0, x1] = [Math.min(point[0], path[i][0]), Math.max(point[0], path[i][0])]
          const [y0, y1] = [Math.min(point[1], path[i][1]), Math.max(point[1], path[i][1])]
          return x1 >= plate.x && x0 <= plate.x + plate.w && y1 >= plate.y && y0 <= plate.y + plate.h
        })
        expect(hits, `${beat.event!.step} runs through a place name`).toBe(false)
      }
    }
  })

  it('ends on the outcome and verdict the run reached', () => {
    const end = frameAt(ir, stage, film, film.total - 1)
    if (run.outcome && !run.stop) {
      expect(end.overlay?.type).toBe('outcome')
      expect(end.overlay?.title).toBe(run.outcome)
    } else {
      expect(end.overlay?.type).toBe('stop')
    }
    expect(end.overlay?.checks?.[0].held).toBe(run.passed)
  })

  it('marks the path walked so far and offers the scenarios for paths not taken', () => {
    const rows = pathRows(ir, film, film.beats.length - 1)
    const walked = new Set(run.trace.filter(event => event.type === 'step').map(event => `step:${event.step}`))
    const stopped = new Set(run.trace.filter(event => event.type === 'blocked').map(event => `step:${event.step}`))
    for (const row of rows.filter(one => one.type === 'step')) {
      expect(['done', 'now'].includes(row.state)).toBe(walked.has(row.key) && !stopped.has(row.key))
      expect(row.state === 'blocked').toBe(stopped.has(row.key))
    }
    for (const row of rows.filter(one => one.scenario)) {
      const other = ir.runs.find(one => one.scenario === row.scenario)!
      expect(other.outcome).toBe(row.type === 'end' ? row.text : row.leads)
    }
  })
})

describe('the player source', () => {
  it('names no actor, entity, step, outcome or scenario of any spec', () => {
    const source = readFileSync(join(__dirname, 'film.ts'), 'utf8') + readFileSync(join(__dirname, 'Film.vue'), 'utf8')
    const words = new Set(source.match(/[A-Za-z_]\w+/g))
    for (const [, ir] of SPECS) {
      const names = [
        ...ir.actors.map(one => one.id),
        ...ir.flows.flatMap(flow => [flow.id, ...flow.steps.map(step => step.name)]),
        ...ir.scenarios.map(one => one.id),
        ...ir.runs.map(one => one.outcome ?? ''),
        ...Object.keys(ir.runs[0]?.start ?? {}),
      ].filter(name => name.length > 4 && /[A-Z]/.test(name[0]))
      expect(names.filter(name => words.has(name))).toEqual([])
    }
  })
})

describe('a narrated film', () => {
  const ir = SPECS.find(([name]) => name === 'shoplite-checkout')![1]
  const recorded = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'narration', 'shoplite-checkout.json'), 'utf8')).data

  it.each(ir.runs.map(run => [run.scenario, run] as const))('keys %s the way the core narrates it', (scenario, run) => {
    const lines = recorded.runs[scenario] as { key: string, seconds: number }[]
    expect(reel(ir, run).beats.map(beat => beat.key)).toEqual(lines.map(line => line.key))
  })

  it('holds each beat until its line is said', () => {
    const run = ir.runs[0]
    const lines = recorded.runs[run.scenario] as { key: string, seconds: number }[]
    const long = Object.fromEntries(lines.map(line => [line.key, 9000]))
    const plain = reel(ir, run)
    const spoken = reel(ir, run, long)
    spoken.beats.forEach((beat, i) => {
      expect(beat.dur).toBe(Math.max(plain.beats[i].dur, 9500))
    })
    expect(spoken.total).toBe(spoken.beats.reduce((sum, beat) => sum + beat.dur, 0))
    const short = reel(ir, run, Object.fromEntries(lines.map(line => [line.key, 10])))
    expect(short.beats.map(beat => beat.dur)).toEqual(plain.beats.map(beat => beat.dur))
  })
})
