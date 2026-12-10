// `pnpm trace`: checks that acceptance criteria in docs/ and tests agree. See docs/workflow.md.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { formatReport, type SourceFile, trace } from './trace.ts'

const root = process.cwd()
const SKIP = new Set(['node_modules', 'dist', '.git'])

function walk(dir: string, keep: (name: string) => boolean): SourceFile[] {
  const out: SourceFile[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full, keep))
    else if (keep(entry.name)) out.push({ path: relative(root, full), text: readFileSync(full, 'utf8') })
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : 1))
}

const docs = walk(join(root, 'docs'), (n) => n.endsWith('.md'))
const tests = ['src', 'tools'].flatMap((d) => walk(join(root, d), (n) => n.endsWith('.test.ts')))
const browserTests = walk(join(root, 'e2e'), (n) => n.endsWith('.spec.ts'))
const report = trace(docs, [...tests, ...browserTests])
console.log(formatReport(report))
process.exitCode = report.errors.length > 0 ? 1 : 0
