// Traceability between acceptance criteria in docs/ and the tests that check them. Rules: docs/workflow.md.
// Pure: takes file contents, returns a report. The CLI (cli.ts) does the file system.

export type SourceFile = { path: string; text: string }
export type Problem = { path: string; line: number; message: string }
export type Criterion = { id: string; planned: boolean; path: string; line: number; coveredBy: string[] }
export type Report = { criteria: Criterion[]; errors: Problem[]; warnings: Problem[] }

const DEFINITION = /^\s*[-*]\s+\*\*(AC-[A-Z]+-\d+)\*\*(\s*\(planned\))?/
const MENTION = /\bAC-[A-Z]+-\d+\b/g
/** Its example IDs show the format; they aren't criteria (AC-WF-6). */
const TEMPLATE = /(^|\/)spec-template\.md$/

export function trace(docs: SourceFile[], tests: SourceFile[]): Report {
  const byId = new Map<string, Criterion>()
  const errors: Problem[] = []
  const warnings: Problem[] = []

  for (const file of docs) {
    if (TEMPLATE.test(file.path)) continue
    file.text.split('\n').forEach((text, i) => {
      const m = DEFINITION.exec(text)
      if (!m) return
      const id = m[1]!
      const line = i + 1
      const first = byId.get(id)
      if (first) {
        errors.push({ path: file.path, line, message: `${id} is already defined at ${first.path}:${first.line}` })
        return
      }
      byId.set(id, { id, planned: m[2] !== undefined, path: file.path, line, coveredBy: [] })
    })
  }

  for (const file of tests) {
    file.text.split('\n').forEach((text, i) => {
      const line = i + 1
      const seen = new Set<string>()
      for (const [id] of text.matchAll(MENTION)) {
        if (seen.has(id)) continue
        seen.add(id)
        const c = byId.get(id)
        if (c) c.coveredBy.push(`${file.path}:${line}`)
        else errors.push({ path: file.path, line, message: `${id} is not defined in docs/` })
      }
    })
  }

  const criteria = [...byId.values()]
  for (const c of criteria) {
    if (!c.planned && c.coveredBy.length === 0)
      errors.push({ path: c.path, line: c.line, message: `${c.id} has no test` })
    if (c.planned && c.coveredBy.length > 0)
      warnings.push({
        path: c.path,
        line: c.line,
        message: `${c.id} is marked (planned) but has a test; remove the marker`,
      })
  }
  return { criteria, errors, warnings }
}

export function formatReport(r: Report): string {
  const tested = r.criteria.filter((c) => c.coveredBy.length > 0).length
  const planned = r.criteria.filter((c) => c.planned).length
  const lines = [`trace: ${r.criteria.length} criteria, ${tested} tested, ${planned} planned`]
  for (const w of r.warnings) lines.push(`warning ${w.path}:${w.line}  ${w.message}`)
  for (const e of r.errors) lines.push(`error   ${e.path}:${e.line}  ${e.message}`)
  if (r.errors.length > 0) lines.push(`${r.errors.length} error${r.errors.length === 1 ? '' : 's'}`)
  return lines.join('\n')
}
