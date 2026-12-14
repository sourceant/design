import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import captured from './fixtures/specs-http.json'
import { STATE_LABEL, approval, filters, fromApproval, historical, lifecycle, narrationNotice, openCount, playerSteps, reviewStateOf, revisionNotice, sequenceOf, shown, standing, stateOf, stateRows, suggestionsFor } from './model'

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

describe('reader states captured from core', () => {
  const states = JSON.parse(readFileSync(new URL('./fixtures/reader-states.json', import.meta.url)))
  const locked = JSON.parse(readFileSync(new URL('./fixtures/narration-locked-http.json', import.meta.url)))
  const changed = states.changed.data
  const loop = JSON.parse(readFileSync(new URL('./fixtures/spec-local-loop.json', import.meta.url))).data

  it('tells a saved spec nobody reviewed from one reviewed with nothing found', () => {
    expect(reviewStateOf(states.unreviewed.data)).toBe('unreviewed')
    expect(reviewStateOf(states.reviewed.data)).toBe('reviewed')
    expect(reviewStateOf(states.incomplete.data)).toBe('incomplete')
  })

  it('works the review state out the way core does when core leaves it out', () => {
    for (const name of ['unreviewed', 'reviewed', 'incomplete']) {
      const { review_state: said, ...rest } = states[name].data
      expect(reviewStateOf(rest)).toBe(said)
    }
    expect(reviewStateOf(loop)).toBe('reviewed')
  })

  it('counts questions with open findings on the Open tab', () => {
    expect(openCount(states.unreviewed.data)).toBe(states.unreviewed.data.compiled.questions.length)
    expect(openCount(states.unreviewed.data)).toBeGreaterThan(0)
    const blocked = { ...draft, review: { findings: [{ severity: 'blocker', text: 'x' }, { severity: 'nit', text: 'y', resolution: 'fixed' }] } }
    expect(openCount(blocked)).toBe(1 + draft.compiled.questions.length)
  })

  it('reads a draft made after approval as changed, in a list and on its page', () => {
    expect(stateOf(states.changed_list.data[0])).toBe('changed')
    expect(standing(states.changed_list.data[0])).toEqual({ tone: 'danger', text: '4 failing' })
    expect(standing({ ...states.changed_list.data[0], summary: { ...states.changed_list.data[0].summary, not_met: 0 } }))
      .toEqual({ tone: 'warning', text: 'Changed since approval' })
    expect(stateOf(changed)).toBe('changed')
    expect(stateOf(captured.approved.data)).toBe('approved')
    expect(stateOf(draft)).toBe('draft')
    expect(STATE_LABEL[stateOf(changed)]).toBe('Changed')
  })

  it('says reviews still check the approved requirements while a change waits', () => {
    const notice = revisionNotice(changed)
    expect(notice.tone).toBe('warning')
    expect(notice.text).toContain('Changed since approval')
    expect(notice.text).toContain(`still check the requirements approved at revision ${changed.approved_revision.slice(0, 12)}`)
    expect(revisionNotice(captured.approved.data)).toBe(null)
    expect(revisionNotice(draft).text).toContain('Read it, then approve')
  })

  it('marks recorded results as the approved revision\'s on any other revision', () => {
    expect(fromApproval(changed)).toBe(true)
    expect(fromApproval(states.historical.data)).toBe(false)
    expect(fromApproval(captured.approved.data)).toBe(false)
    expect(fromApproval(draft)).toBe(false)
  })

  it('reads an older revision as read only', () => {
    const older = states.historical.data
    expect(historical(older)).toBe(true)
    expect(historical(changed)).toBe(false)
    expect(revisionNotice(older).text).toContain('is the approved revision')
    expect(revisionNotice(older).text).toContain('read only')
    expect(states.historical_document.data.revision).toBe(older.revision)
  })

  it('explains every narration state that leaves the film silent', () => {
    expect(narrationNotice(locked.data).action).toBe('billing')
    expect(narrationNotice({ ...locked.data, message: locked.message })).toEqual({ tone: 'info', text: locked.message, action: 'billing' })
    expect(narrationNotice(states.narration_off.data).action).toBe('settings')
    expect(narrationNotice(states.approved_narration_off.data.narration).action).toBe('settings')
    expect(narrationNotice(states.narration_none.data).action).toBe('narrate')
    expect(narrationNotice({ state: 'running' }).action).toBe(null)
    expect(narrationNotice({ state: 'failed', error: 'The narration key was refused' })).toEqual({ tone: 'warning', text: 'The narration key was refused', action: 'retry' })
    expect(narrationNotice({ state: 'ready' })).toBe(null)
  })
})
