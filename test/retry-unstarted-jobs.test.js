import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryUnstartedMacJobs, unstartedMacRunnerJobs } from '../scripts/retry-unstarted-jobs.mjs';

const failedJobs = [
  { id: 501, name: 'test (macos-latest, 22.13.0)', conclusion: 'cancelled', runner_id: 0, steps: [] },
  { id: 502, name: 'test (macos-latest, 24)', conclusion: 'failure', runner_id: 42, steps: [{ name: 'Run test suite', conclusion: 'failure' }] },
  { id: 503, name: 'test (windows-latest, 22.13.0)', conclusion: 'cancelled', runner_id: 0, steps: [] },
  { id: 504, name: 'test (macos-latest, 24)', conclusion: 'cancelled', runner_id: 44, steps: [{ name: 'Set up job', conclusion: 'success' }] },
  { id: 505, name: 'test (macos-latest, 24)', conclusion: 'cancelled', runner_id: 0, steps: [] },
];

function response(payload = {}) {
  return { ok: true, status: 200, json: async () => payload };
}

test('only cancelled macOS jobs with no runner and no steps qualify for retry', () => {
  assert.deepEqual(unstartedMacRunnerJobs(failedJobs), [failedJobs[0], failedJobs[4]]);
});

test('successful or manually cancelled workflows do not request GitHub job data', async () => {
  let requests = 0;
  const fetchImpl = async () => { requests++; return response({ jobs: failedJobs }); };
  for (const conclusion of ['success', 'cancelled']) {
    const result = await retryUnstartedMacJobs({ runId: '123', runAttempt: 1, conclusion, repository: 'owner/repo', token: 'test-token' }, fetchImpl);
    assert.deepEqual(result, { retried: false, reason: 'workflow_not_failed' });
  }
  assert.equal(requests, 0);
});

test('real test failures and the retry limit never trigger another workflow attempt', async () => {
  const calls = [];
  const fetchImpl = async (...args) => { calls.push(args); return response({ jobs: failedJobs.slice(1, 4) }); };
  const actualTestFailure = await retryUnstartedMacJobs({ runId: '123', runAttempt: 1, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(actualTestFailure, { retried: false, reason: 'no_unstarted_mac_jobs' });
  const retryLimit = await retryUnstartedMacJobs({ runId: '123', runAttempt: 3, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(retryLimit, { retried: false, reason: 'retry_limit_reached' });
  assert.equal(calls.length, 1);
});

test('only the unstarted macOS job IDs are rerun', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return url.includes('/jobs?') ? response({ jobs: failedJobs }) : response();
  };
  const result = await retryUnstartedMacJobs({ runId: '508', runAttempt: 1, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(result, { retried: true, jobs: ['test (macos-latest, 22.13.0)', 'test (macos-latest, 24)'] });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].options.method, undefined);
  assert.equal(calls[1].options.method, 'POST');
  assert.match(calls[1].url, /\/actions\/jobs\/501\/rerun$/);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls[2].options.method, 'POST');
  assert.match(calls[2].url, /\/actions\/jobs\/505\/rerun$/);
});
