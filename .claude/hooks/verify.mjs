// Stop hook: if code changed, don't let Claude finish while `pnpm verify` (check without the build) fails. Rules: docs/workflow.md "Gates".
// Exit 2 sends the failure back to Claude. Runs once per turn (stop_hook_active), so it can't loop.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

let input = ''
for await (const chunk of process.stdin) input += chunk
if (JSON.parse(input || '{}').stop_hook_active) process.exit(0)

const changed = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' })
  .split('\n')
  .some((l) => /\s(src|tools|docs)\/|package\.json|tsconfig\.json|vite\.config\.ts/.test(l))
if (!changed) process.exit(0)

// No pnpm on PATH: fall back to corepack, which runs the version pinned in package.json.
let r = spawnSync('pnpm', ['-s', 'verify'], { encoding: 'utf8' })
if (r.error?.code === 'ENOENT') {
  const bin = mkdtempSync(join(tmpdir(), 'pnpm-shim-'))
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexec corepack pnpm "$@"\n', { mode: 0o755 })
  const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' }
  r = spawnSync('pnpm', ['-s', 'verify'], { encoding: 'utf8', env })
  rmSync(bin, { recursive: true, force: true })
}
if (r.status === 0) process.exit(0)
process.stderr.write(`pnpm verify fails; fix it before finishing:\n${(r.stdout + r.stderr).slice(-4000)}`)
process.exit(2)
