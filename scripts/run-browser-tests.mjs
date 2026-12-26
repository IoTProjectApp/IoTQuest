// Runs browser test files and gives each failed test one more try. A test that passes on its second
// try is reported as flaky (a GitHub warning on CI) without failing the run, so a timing hiccup on a
// slow runner does not block a merge, while the warning keeps it from being forgotten. A test that
// fails twice fails the run. A file that stopped before its end is run again from the start.
//   node scripts/run-browser-tests.mjs tests/browser/app-world.browser.mjs [...more files]
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const files = process.argv.slice(2);
if (!files.length) throw Error('Name the browser test files to run.');

// Runs node --test, showing its usual output, and returns the names of the top-level tests that
// passed and failed (from a TAP copy of the results).
async function run(args) {
  const tap = join(await mkdtemp(join(tmpdir(), 'browser-tests-')), 'results.tap');
  const code = await new Promise((done) =>
    spawn(
      process.execPath,
      [
        '--test',
        // CI draws the world in software on a small machine: files that ran side by side there
        // took each other's time until clicks and waits ran out.
        ...(process.env.CI ? ['--test-concurrency=1'] : []),
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        '--test-reporter=tap',
        '--test-reporter-destination=' + tap,
        ...args,
      ],
      { stdio: 'inherit' },
    ).on('exit', done),
  );
  const passed = [],
    failed = [];
  for (const line of (await readFile(tap, 'utf8').catch(() => '')).split('\n')) {
    const [, not, name, note] = line.match(/^(not )?ok \d+ - (.*?)( # .*)?$/) || [];
    if (!name || /# SKIP/i.test(note || '')) continue;
    (not ? failed : passed).push(name.replace(/\\#/g, '#').replace(/\\\\/g, '\\'));
  }
  return { code, passed, failed };
}
const exactName = (name) => '^' + name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '$';

const first = await run(files);
if (first.code === 0) process.exit(0);
// A failure that no test or file was named for is not retried.
if (!first.failed.length) process.exit(first.code || 1);

// A file that would not load, or stopped half way, is listed under its own name in place of its
// tests. No test has that name, so picking it by name would run nothing and look like a pass.
const stopped = files.filter((file) =>
    first.failed.some((name) => resolve(name) === resolve(file)),
  ),
  tests = first.failed.filter((name) => !stopped.some((file) => resolve(name) === resolve(file))),
  flaky = [];
let failing = false;
console.log('\nTrying once more:\n- ' + [...stopped, ...tests].join('\n- ') + '\n');
if (stopped.length) {
  if ((await run(stopped)).code === 0) flaky.push(...stopped);
  else failing = true;
}
if (tests.length) {
  const again = await run([
    ...tests.map((name) => '--test-name-pattern=' + exactName(name)),
    ...files.filter((file) => !stopped.includes(file)),
  ]);
  // Only a test seen to pass has passed: one that did not run again still counts as failed.
  for (const name of tests)
    if (again.passed.includes(name) && !again.failed.includes(name)) flaky.push(name);
    else failing = true;
  if (again.code !== 0) failing = true;
}
for (const name of flaky) {
  const note = `Flaky browser test passed on its second try: ${name}`;
  console.log(process.env.GITHUB_ACTIONS ? `::warning title=Flaky test::${note}` : note);
}
process.exit(failing ? 1 : 0);
