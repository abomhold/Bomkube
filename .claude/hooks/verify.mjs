// Stop hook: if code changed, don't let Claude finish while `pnpm verify` (check without the build) fails. Rules: docs/workflow.md "Gates".
// Exit 2 sends the failure back to Claude. Runs once per turn (stop_hook_active), so it can't loop.
import { execFileSync, spawnSync } from 'node:child_process'

let input = ''
for await (const chunk of process.stdin) input += chunk
if (JSON.parse(input || '{}').stop_hook_active) process.exit(0)

const changed = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' })
  .split('\n')
  .some((l) => /\s(src|tools|docs)\/|package\.json|tsconfig\.json|vite\.config\.ts/.test(l))
if (!changed) process.exit(0)

const r = spawnSync('pnpm', ['-s', 'verify'], { encoding: 'utf8' })
if (r.status === 0) process.exit(0)
process.stderr.write(`pnpm verify fails; fix it before finishing:\n${(r.stdout + r.stderr).slice(-4000)}`)
process.exit(2)
