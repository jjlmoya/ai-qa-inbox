import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryUnstartedMacJobs, unstartedMacRunnerJobs } from '../scripts/retry-unstarted-jobs.mjs';

const failedJobs = [
  { id: 501, name: 'test (macos-latest, 22.13.0)', conclusion: 'cancelled', runner_id: 0, steps: [] },
  { id: 502, name: 'test (macos-latest, 24)', conclusion: 'failure', runner_id: 42, steps: [{ name: 'Run test suite', conclusion: 'failure' }] },
  { id: 503, name: 'test (windows-latest, 22.13.0)', conclusion: 'success', runner_id: 43, steps: [{ name: 'Run test suite', conclusion: 'success' }] },
  { id: 504, name: 'test (macos-latest, 24)', conclusion: 'cancelled', runner_id: 44, steps: [{ name: 'Set up job', conclusion: 'success' }] },
  { id: 505, name: 'test (macos-latest, 24)', conclusion: 'cancelled', runner_id: 0, steps: [] },
  { id: 506, name: 'test (macos-26-intel, 22.13.0 + 24)', conclusion: 'cancelled', runner_id: 0, steps: [] },
];

function response(payload = {}) {
  return { ok: true, status: 200, json: async () => payload };
}

test('only cancelled macOS jobs with no runner and no steps qualify for retry', () => {
  assert.deepEqual(unstartedMacRunnerJobs(failedJobs), [failedJobs[0], failedJobs[4], failedJobs[5]]);
});

test('successful workflows do not request GitHub job data', async () => {
  let requests = 0;
  const fetchImpl = async () => { requests++; return response({ jobs: failedJobs }); };
  for (const conclusion of ['success']) {
    const result = await retryUnstartedMacJobs({ runId: '123', runAttempt: 1, conclusion, repository: 'owner/repo', token: 'test-token' }, fetchImpl);
    assert.deepEqual(result, { retried: false, reason: 'workflow_not_failed' });
  }
  assert.equal(requests, 0);
});

test('only bot-triggered cancelled retries proceed when every other job succeeded', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return url.includes('/jobs?')
      ? response({ jobs: [failedJobs[0], failedJobs[2], failedJobs[4]] })
      : response();
  };
  const result = await retryUnstartedMacJobs({ runId: '123', runAttempt: 2, conclusion: 'cancelled', triggeringActor: 'github-actions[bot]', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(result, { retried: true, jobs: ['test (macos-latest, 22.13.0)', 'test (macos-latest, 24)'] });
  assert.equal(calls.length, 2);

  const manualCancel = await retryUnstartedMacJobs({ runId: '123', runAttempt: 2, conclusion: 'cancelled', triggeringActor: 'github-actions[bot]', repository: 'owner/repo', token: 'test-token' }, async () => response({
    jobs: [failedJobs[0], { ...failedJobs[2], conclusion: 'cancelled' }, failedJobs[4]],
  }));
  assert.deepEqual(manualCancel, { retried: false, reason: 'other_failed_jobs', jobs: ['test (windows-latest, 22.13.0)'] });

  let humanCancellationRequests = 0;
  const humanCancel = await retryUnstartedMacJobs({ runId: '123', runAttempt: 2, conclusion: 'cancelled', triggeringActor: 'jjlmoya', repository: 'owner/repo', token: 'test-token' }, async () => {
    humanCancellationRequests++;
    return response({ jobs: failedJobs });
  });
  assert.deepEqual(humanCancel, { retried: false, reason: 'cancelled_by_human_or_unknown_actor' });
  assert.equal(humanCancellationRequests, 0);
});

test('real test failures block workflow reruns, and the retry limit never triggers another attempt', async () => {
  const calls = [];
  const responses = [
    [failedJobs[0], { ...failedJobs[2], conclusion: 'failure', steps: [{ name: 'Run test suite', conclusion: 'failure' }] }, failedJobs[4]],
    failedJobs,
  ];
  const fetchImpl = async (...args) => { calls.push(args); return response({ jobs: responses.shift() }); };
  const actualWindowsFailure = await retryUnstartedMacJobs({ runId: '123', runAttempt: 1, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(actualWindowsFailure, {
    retried: false,
    reason: 'other_failed_jobs',
    jobs: ['test (windows-latest, 22.13.0)'],
  });
  const startedMacJob = await retryUnstartedMacJobs({ runId: '123', runAttempt: 1, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(startedMacJob, {
    retried: false,
    reason: 'other_failed_jobs',
    jobs: ['test (macos-latest, 24)', 'test (macos-latest, 24)'],
  });
  const retryLimit = await retryUnstartedMacJobs({ runId: '123', runAttempt: 3, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(retryLimit, { retried: false, reason: 'retry_limit_reached' });
  assert.equal(calls.length, 2);
});

test('all unstarted macOS jobs are rerun in one request after confirming no other job failed', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return url.includes('/jobs?') ? response({ jobs: [failedJobs[0], failedJobs[2], failedJobs[4], failedJobs[5]] }) : response();
  };
  const result = await retryUnstartedMacJobs({ runId: '508', runAttempt: 1, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(result, { retried: true, jobs: ['test (macos-latest, 22.13.0)', 'test (macos-latest, 24)', 'test (macos-26-intel, 22.13.0 + 24)'] });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.method, undefined);
  assert.equal(calls[1].options.method, 'POST');
  assert.match(calls[1].url, /\/actions\/runs\/508\/rerun-failed-jobs$/);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
});

test('a GitHub permission denial is reported without failing the recovery workflow', async () => {
  const fetchImpl = async url => url.includes('/jobs?')
    ? response({ jobs: [failedJobs[0]] })
    : { ok: false, status: 403, json: async () => ({}) };
  const result = await retryUnstartedMacJobs({ runId: '508', runAttempt: 1, conclusion: 'failure', repository: 'owner/repo', token: 'test-token' }, fetchImpl);
  assert.deepEqual(result, {
    retried: false,
    reason: 'rerun_not_authorized',
    jobs: ['test (macos-latest, 22.13.0)'],
  });
});
