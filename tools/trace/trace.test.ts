import { describe, expect, it } from 'vitest'
import { formatReport, type SourceFile, trace } from './trace'

// Fixture IDs are built at runtime so this file doesn't mention them itself (it is scanned like any other test).
const ac = (area: string, n: number) => ['AC', area, n].join('-')
const doc = (text: string, path = 'docs/x.md'): SourceFile => ({ path, text })
const test = (text: string, path = 'src/x.test.ts'): SourceFile => ({ path, text })

describe('trace', () => {
  it('reads definitions, planned markers and test mentions', () => {
    const r = trace(
      [doc(`# X\n\n- **${ac('ENG', 1)}** A run has 3 tiles.\n  - **${ac('ENG', 2)}** (planned) Later.\n`)],
      [test(`it('${ac('ENG', 1)}: rejects a short run', () => {})`)],
    )
    expect(r.criteria.map((c) => [c.id, c.planned, c.line])).toEqual([
      [ac('ENG', 1), false, 3],
      [ac('ENG', 2), true, 4],
    ])
    expect(r.criteria[0]?.coveredBy).toEqual(['src/x.test.ts:1'])
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
  })

  it('ignores IDs that are mentioned in docs but not at the start of a bold list item', () => {
    const r = trace([doc(`See ${ac('ENG', 1)}. \`- **${ac('ENG', 2)}** example\`\n- **Note** ${ac('ENG', 3)}`)], [])
    expect(r.criteria).toEqual([])
  })

  it('AC-WF-6: the spec template defines no criteria', () => {
    const r = trace([doc(`- **${ac('XYZ', 1)}** (planned) Given …`, 'docs/spec-template.md')], [])
    expect(r.criteria).toEqual([])
    expect(r.errors).toEqual([])
  })

  it('AC-WF-1: reports an ID defined twice, with both places', () => {
    const r = trace([doc(`- **${ac('UI', 1)}** a`), doc(`\n- **${ac('UI', 1)}** b`, 'docs/y.md')], [test(ac('UI', 1))])
    expect(r.errors).toEqual([
      { path: 'docs/y.md', line: 2, message: `${ac('UI', 1)} is already defined at docs/x.md:1` },
    ])
  })

  it('AC-WF-2: reports a test that mentions an undefined ID', () => {
    const r = trace([], [test(`\n\nit('${ac('NET', 9)}', () => {})`)])
    expect(r.errors).toEqual([{ path: 'src/x.test.ts', line: 3, message: `${ac('NET', 9)} is not defined in docs/` }])
  })

  it('AC-WF-3: reports a criterion that is not planned and has no test', () => {
    const r = trace([doc(`- **${ac('NET', 1)}** x\n- **${ac('NET', 2)}** (planned) y`)], [])
    expect(r.errors).toEqual([{ path: 'docs/x.md', line: 1, message: `${ac('NET', 1)} has no test` }])
  })

  it('AC-WF-3: does not match an ID that is a prefix of another', () => {
    const r = trace([doc(`- **${ac('NET', 1)}** x`)], [test(ac('NET', 12))])
    expect(r.errors.map((e) => e.message)).toEqual([
      `${ac('NET', 12)} is not defined in docs/`,
      `${ac('NET', 1)} has no test`,
    ])
  })

  it('AC-WF-4: warns when a planned criterion already has a test', () => {
    const r = trace([doc(`- **${ac('UI', 3)}** (planned) z`)], [test(ac('UI', 3))])
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([
      { path: 'docs/x.md', line: 1, message: `${ac('UI', 3)} is marked (planned) but has a test; remove the marker` },
    ])
  })

  it('AC-WF-5: the report names file and line for each problem and says whether it passed', () => {
    const bad = formatReport(trace([doc(`- **${ac('UI', 1)}** a`)], []))
    expect(bad).toContain(`docs/x.md:1  ${ac('UI', 1)} has no test`)
    expect(bad).toMatch(/1 error/)
    const good = formatReport(trace([doc(`- **${ac('UI', 1)}** a`)], [test(ac('UI', 1))]))
    expect(good).toMatch(/1 criteria, 1 tested, 0 planned/)
    expect(good).not.toMatch(/error/)
  })
})
