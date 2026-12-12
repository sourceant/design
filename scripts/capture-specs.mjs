// Compile Flowspec files through a running SourceAnt and keep what it answers,
// so player tests read real compiler output rather than objects written by hand.
//
//   node scripts/capture-specs.mjs <out-dir> <file.flow>... [--base http://127.0.0.1:8930]
//   node scripts/capture-specs.mjs <out-dir> --saved <spec-id>... [--base …]
//
// --saved reads specs already saved there, such as ones an agent wrote over MCP.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const args = process.argv.slice(2)
const at = args.indexOf('--base')
const base = at >= 0 ? args.splice(at, 2)[1] : 'http://127.0.0.1:8930'
const saved = args.includes('--saved')
const [out, ...names] = args.filter((one) => one !== '--saved')
if (!out || !names.length) {
  console.error('Usage: capture-specs.mjs <out-dir> <file.flow>... | --saved <id>...')
  process.exit(2)
}
mkdirSync(out, { recursive: true })

for (const name of names) {
  const response = saved
    ? await fetch(`${base}/api/specs/${encodeURIComponent(name)}`)
    : await fetch(`${base}/api/specs/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: readFileSync(name, 'utf8') }),
    })
  if (!response.ok) throw new Error(`${name}: ${response.status} ${await response.text()}`)
  const data = (await response.json()).data
  const ir = saved ? data.compiled : data
  const id = saved ? name : basename(name, '.flow')
  writeFileSync(join(out, `${id}.json`), `${JSON.stringify(ir)}\n`)
  console.log(`${id}: ${ir.runs.length} runs, ${ir.diagnostics.length} diagnostics, look ${ir.look?.written ? 'written' : 'default'}`)
}
