import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

if (!/^multi_school_qa_[a-z0-9_]+$/.test(process.env.DB_NAME ?? '')) {
  console.error('Set DB_NAME to a separate multi_school_qa_ database before running tests.');
  process.exit(1);
}
const tests = readdirSync('tests').filter(name => name.endsWith('.test.ts')).sort().map(name => 'tests/' + name);
const result = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', '--test', '--test-concurrency=1', ...tests],
  { stdio: 'inherit', env: { ...process.env, NODE_ENV: 'test' } });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
