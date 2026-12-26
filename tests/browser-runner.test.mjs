// scripts/run-browser-tests.mjs decides whether a merge may go ahead, so it is run here on small
// files that pass, fail, fail once and stop half way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HEAD = `import test from 'node:test';
import { existsSync, writeFileSync } from 'node:fs';
const second = existsSync(import.meta.filename + '.tried');
writeFileSync(import.meta.filename + '.tried', '');
`;
function run(files) {
  const dir = mkdtempSync(join(tmpdir(), 'browser-runner-'));
  try {
    const paths = Object.entries(files).map(([name, body]) => {
      writeFileSync(join(dir, name), HEAD + body);
      return join(dir, name);
    });
    const env = { ...process.env };
    // Otherwise the runner under test would report to this one.
    delete env.NODE_TEST_CONTEXT;
    delete env.GITHUB_ACTIONS;
    const { status, stdout } = spawnSync(
      process.execPath,
      ['scripts/run-browser-tests.mjs', ...paths],
      { env, encoding: 'utf8' },
    );
    return { status, stdout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const good = `test('good', () => {});`;

test('passing browser tests pass, and one that fails twice fails the run', () => {
  assert.equal(run({ 'a.mjs': good }).status, 0);
  const { status } = run({ 'a.mjs': good, 'b.mjs': `test('bad', () => { throw Error('no'); });` });
  assert.equal(status, 1);
});

test('a test that passes on its second try is named as flaky', () => {
  const { status, stdout } = run({
    'a.mjs': good + `test('shaky (1/2) #3', () => { if (!second) throw Error('slow'); });`,
  });
  assert.equal(status, 0);
  assert.match(stdout, /Flaky browser test passed on its second try: shaky \(1\/2\) #3/);
});

test('a file that stops half way is run again whole, and is never taken for a pass', () => {
  const stops = `test('one', () => {}); test('two', () => process.exit(7)); test('three', () => {});`;
  assert.equal(run({ 'a.mjs': good, 'b.mjs': stops }).status, 1);
  assert.equal(run({ 'b.mjs': `import './missing.mjs';` + good }).status, 1);
  const once = run({ 'b.mjs': `test('two', () => { if (!second) process.exit(7); });` });
  assert.equal(once.status, 0);
  assert.match(once.stdout, /Flaky browser test passed on its second try: .*b\.mjs/);
});
