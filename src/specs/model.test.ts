import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import captured from './fixtures/specs-http.json'
import { approval, filters, lifecycle, playerSteps, sequenceOf, shown, stateRows, suggestionsFor } from './model'

const draft = captured.draft.data
const approved = captured.approved.data

describe('approving', () => {
  it('is open for a draft that compiles with nothing blocking', () => {
    expect(approval(draft)).toBe('')
  })

  it('says why it is closed', () => {
    const blocked = {
      ...draft,
      review: { findings: [{ severity: 'blocker', text: 'x' }, { severity: 'blocker', text: 'y', resolution: 'contested' }] },
    }
    expect(approval(blocked)).toBe('1 blocking finding open')
    expect(approval({ ...draft, compiled: { ...draft.compiled, ok: false } })).toBe('Fix the errors in the source first')
    expect(approval(approved)).toBe('Approved')
  })
})

describe('filtering requirements', () => {
  it('offers Unlinked only once approved, since only then do reviews look', () => {
    expect(filters(draft.compiled, false).map((one) => one.id)).not.toContain('unlinked')
    const offered = filters(approved.compiled, true)
    expect(offered.find((one) => one.id === 'unlinked').count).toBe(17)
    expect(offered.find((one) => one.id === 'all').count).toBe(18)
  })

  it('narrows to the chosen status', () => {
    const failing = shown(approved.compiled, 'not_met')
    expect(failing.length).toBe(4)
    expect(failing.every((one) => one.status === 'not_met')).toBe(true)
    expect(shown(approved.compiled, 'unlinked').some((one) => one.id === 'FR-PlaceOrder.charge')).toBe(false)
  })
})

describe('asking the assistant', () => {
  it('suggests what this spec needs', () => {
    expect(suggestionsFor(approved)).toEqual([
      `Why does ${approved.compiled.requirements.find((one) => one.status === 'not_met' && one.type === 'functional').id} fail?`,
      'Help me answer the open questions',
      'What has no test yet?',
    ])
    expect(suggestionsFor(null)).toEqual(['Draft this area from a short summary'])
  })
})

describe('the scenario player', () => {
  const spec = JSON.parse(readFileSync(new URL('./fixtures/spec-local-loop.json', import.meta.url))).data
  const ir = spec.compiled
  const run = ir.runs.find((one) => one.scenario === 'drafts_with_a_link')

  it('plays each step as the requirement it stands for, with that requirement standing', () => {
    const steps = playerSteps(ir, run)
    expect(steps.map((one) => one.requirement)).toContain('FR-Draft.link')
    expect(steps.find((one) => one.requirement === 'FR-Draft.link').status).toBe('met')
    expect(steps.every((one, index) => one.index === index)).toBe(true)
  })

  it('draws lanes in the order actors first speak and keeps decisions between messages', () => {
    const { actors, rows } = sequenceOf(ir, run)
    expect(actors[0].id).toBe(run.trace.find((one) => one.type === 'step').from)
    expect(rows.some((one) => one.type === 'note')).toBe(true)
    expect(rows.map((one) => one.index)).toEqual([...rows.map((one) => one.index)].sort((a, b) => a - b))
  })

  it('shows the state a step changed before the rest', () => {
    const steps = playerSteps(ir, run)
    const step = steps.find((one) => one.changes.length)
    const rows = stateRows(step)
    expect(rows[0].changed).toBe(true)
    expect(rows.some((one) => !one.changed)).toBe(true)
  })

  it('has no life cycle to draw when no field declares its moves', () => {
    expect(lifecycle(ir)).toBe(null)
  })
})

describe('a played step', () => {
  const ir = JSON.parse(readFileSync(new URL('./fixtures/spec-local-loop.json', import.meta.url))).data.compiled
  it('says what happens, from the flow, not only the step name', () => {
    const run = ir.runs.find((one) => one.scenario === 'drafts_with_a_link')
    const ask = playerSteps(ir, run).find((one) => one.step === 'ask')
    expect(ask.action).toBe('ask for a spec drafted from a short description')
  })
})
