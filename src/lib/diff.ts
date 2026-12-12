export interface DiffRow {
  type: 'hunk' | 'added' | 'removed' | 'kept' | 'meta'
  text: string
  before: number | null
  after: number | null
}

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/

/** A unified patch as rows. The patch already carries the line numbers on
 * both sides, so they are read out of it rather than counted: a hunk header
 * says where it starts, and every line after it moves one side, the other, or
 * both. What git says before the first hunk names the file, which the page
 * has already said. */
export function rowsOf(patch: string): DiffRow[] {
  const rows: DiffRow[] = []
  let before = 0
  let after = 0
  let started = false
  for (const line of (patch ?? '').split('\n')) {
    const hunk = HUNK.exec(line)
    if (hunk) {
      before = Number(hunk[1])
      after = Number(hunk[2])
      started = true
      rows.push({ type: 'hunk', text: hunk[3].trim(), before: null, after: null })
      continue
    }
    if (!started || line === '') continue
    if (line.startsWith('+')) rows.push({ type: 'added', text: line.slice(1), before: null, after: after++ })
    else if (line.startsWith('-')) rows.push({ type: 'removed', text: line.slice(1), before: before++, after: null })
    else if (line.startsWith('\\')) rows.push({ type: 'meta', text: line.slice(2), before: null, after: null })
    else rows.push({ type: 'kept', text: line.slice(1), before: before++, after: after++ })
  }
  return rows
}

/** How much changed, and whether the file is new: only added lines, nothing kept. */
export function statsOf(rows: DiffRow[]) {
  const added = rows.filter((row) => row.type === 'added').length
  const removed = rows.filter((row) => row.type === 'removed').length
  return { added, removed, created: added > 0 && removed === 0 && !rows.some((row) => row.type === 'kept') }
}
