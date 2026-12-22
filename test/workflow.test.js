import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const workflow = readFileSync(fileURLToPath(new URL('../.github/workflows/publish.yml', import.meta.url)), 'utf8');

test('push and pull-request runs use separate concurrency groups', () => {
  const group = workflow.match(/^  group: (.+)$/m)?.[1];
  assert.ok(group, 'The release workflow must define a concurrency group.');
  assert.match(group, /\$\{\{\s*github\.event_name\s*\}\}/);
  assert.match(group, /\$\{\{\s*github\.ref_type\s*\}\}/);
  assert.match(group, /github\.event\.pull_request\.head\.repo\.full_name\s*\|\|\s*github\.repository/);
  assert.match(group, /\$\{\{\s*github\.head_ref\s*\|\|\s*github\.ref_name\s*\}\}/);
  assert.match(group, /github\.event_name\s*==\s*'workflow_dispatch'\s*&&\s*'manual'\s*\|\|\s*'auto'/);
  assert.match(workflow, /^  cancel-in-progress: true$/m);
});
