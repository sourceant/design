import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import captured from './fixtures/review-breaks.json'
import { rowsOf, statsOf } from './diff'
import { highlight, languageOf } from './highlight'

const file = captured.review.changed[0]
const spec = readFileSync(new URL('./fixtures/library-holds.flow', import.meta.url), 'utf8')

beforeAll(() => {
  globalThis.window ??= globalThis as unknown as Window & typeof globalThis
})

describe('a patch', () => {
  const rows = rowsOf(file.patch)

  it('is a new file when it only adds lines', () => {
    expect(statsOf(rows)).toEqual({ added: 46, removed: 0, created: true })
  })

  it('numbers each line as the file has it', () => {
    expect(rows.find((row) => row.after === 44)?.text).toContain('if failed and len(entry["tests"]) == 1')
  })
})

describe('colouring', () => {
  it('knows a language by its extension', () => {
    expect(languageOf(file.path)).toBe('python')
    expect(languageOf('spec.flow')).toBe('flowspec')
    expect(languageOf('Dockerfile')).toBeNull()
  })

  it('gives a spec one token list per line, with step names and actors apart from the words', async () => {
    const tokens = await highlight('spec.flow', spec)
    const lines = spec.split('\n')
    expect(tokens).toHaveLength(lines.length)
    const step = tokens![lines.findIndex((line) => line.trimStart().startsWith('check:'))]
    expect(step.map((token) => token.content.trim()).filter(Boolean)).toEqual(
      expect.arrayContaining(['check', 'Member', '->', 'Desk']),
    )
    const actor = step.find((token) => token.content === 'Desk')!
    const words = step.find((token) => token.content.includes('ask to borrow'))!
    expect(actor.htmlStyle).not.toEqual(words.htmlStyle)
  })

  it('leaves a language it does not know plain', async () => {
    expect(await highlight('notes.unknown', 'text')).toBeNull()
  })
})
