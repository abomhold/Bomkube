// PostToolUse hook: format the TypeScript file Claude just edited with Biome. Never blocks.
import { execFileSync } from 'node:child_process'

let input = ''
for await (const chunk of process.stdin) input += chunk
const file = JSON.parse(input || '{}').tool_input?.file_path
if (typeof file === 'string' && /\.(ts|tsx|js|mjs|json)$/.test(file)) {
  try {
    execFileSync('pnpm', ['exec', 'biome', 'check', '--write', '--no-errors-on-unmatched', file], { stdio: 'ignore' })
  } catch {
    // Lint errors that Biome can't fix are left for `pnpm check`.
  }
}
