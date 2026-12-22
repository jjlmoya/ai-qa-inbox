import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const workflow = readFileSync(fileURLToPath(new URL('../.github/workflows/publish.yml', import.meta.url)), 'utf8');

test('pull requests and release branches each run CI once', () => {
  assert.match(workflow, /^  pull_request:\r?\n    branches: \[main\]$/m, 'Pull requests into main must run CI.');
  assert.match(workflow, /^  push:\r?\n    branches: \[main\]\r?\n    tags: \['v\*'\]$/m, 'Only main pushes and release tags should run push CI.');

  const group = workflow.match(/^  group: (.+)$/m)?.[1];
  assert.ok(group, 'The release workflow must define a concurrency group.');
  assert.match(group, /\$\{\{\s*github\.ref_type\s*\}\}/);
  assert.match(group, /\$\{\{\s*github\.head_ref\s*\|\|\s*github\.ref_name\s*\}\}/);
  assert.match(group, /github\.event_name\s*==\s*'workflow_dispatch'\s*&&\s*'manual'\s*\|\|\s*'auto'/);
  assert.match(workflow, /^  cancel-in-progress: true$/m);
});

test('npm release verification waits quietly for registry metadata before installing once', () => {
  const publishJob = workflow.match(/^  publish:[\s\S]+?(?=^  [a-z][\w-]*:|$(?![\s\S]))/m)?.[0] || '';
  assert.match(publishJob, /^    timeout-minutes: 20$/m, 'Registry propagation must fit inside the publish job timeout.');
  assert.match(publishJob, /npm view "ai-qa-inbox@\$version" version --prefer-online --fetch-retries=0 --fetch-timeout=10000/);
  assert.match(publishJob, /deadline=\$\(\(SECONDS \+ 600\)\)/, 'Registry visibility gets a bounded ten-minute window.');
  assert.match(publishJob, /Waiting for ai-qa-inbox@\$version to appear in npm/);
  assert.match(publishJob, /did not appear in npm after 10 minutes/);
  assert.equal((publishJob.match(/npm install --save-dev "ai-qa-inbox@\$version"/g) || []).length, 1, 'Install the package once after its version is visible.');
});
