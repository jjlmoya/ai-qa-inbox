import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_ATTEMPTS = 3;

export function unstartedMacRunnerJobs(jobs) {
  return jobs.filter(job => typeof job?.name === 'string'
    && /^test \(macos-[^,]+,/.test(job.name)
    && job.conclusion === 'cancelled'
    && Array.isArray(job.steps)
    && job.steps.length === 0
    && (job.runner_id == null || job.runner_id === 0));
}

export async function retryUnstartedMacJobs({ runId, runAttempt, conclusion, triggeringActor, repository, token }, fetchImpl = fetch) {
  if (!['failure', 'cancelled'].includes(conclusion)) return { retried: false, reason: 'workflow_not_failed' };
  if (conclusion === 'cancelled' && triggeringActor !== 'github-actions[bot]') {
    return { retried: false, reason: 'cancelled_by_human_or_unknown_actor' };
  }
  if (!Number.isInteger(Number(runAttempt)) || Number(runAttempt) < 1) throw new Error('Provide a valid workflow run attempt.');
  if (Number(runAttempt) >= MAX_ATTEMPTS) return { retried: false, reason: 'retry_limit_reached' };
  if (!/^\d+$/.test(String(runId))) throw new Error('Provide a valid workflow run ID.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(String(repository))) throw new Error('Provide a valid GitHub repository.');
  if (!token) throw new Error('Provide a GitHub Actions token.');

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const jobsUrl = `https://api.github.com/repos/${repository}/actions/runs/${runId}/jobs?per_page=100`;
  const jobsResponse = await fetchImpl(jobsUrl, { headers });
  if (!jobsResponse.ok) throw new Error(`Could not inspect workflow jobs (HTTP ${jobsResponse.status}).`);
  const jobsPayload = await jobsResponse.json();
  const jobs = Array.isArray(jobsPayload.jobs) ? jobsPayload.jobs : [];
  const runnerFailures = unstartedMacRunnerJobs(jobs)
    .filter(job => Number.isInteger(Number(job.id)) && Number(job.id) > 0);
  if (!runnerFailures.length) return { retried: false, reason: 'no_unstarted_mac_jobs' };

  const runnerFailureIds = new Set(runnerFailures.map(job => String(job.id)));
  const otherFailures = jobs.filter(job => ['failure', 'cancelled', 'timed_out', 'action_required'].includes(job?.conclusion)
    && !runnerFailureIds.has(String(job.id)));
  if (otherFailures.length) return { retried: false, reason: 'other_failed_jobs', jobs: otherFailures.map(job => job.name) };

  const rerunUrl = `https://api.github.com/repos/${repository}/actions/runs/${runId}/rerun-failed-jobs`;
  const rerunResponse = await fetchImpl(rerunUrl, { method: 'POST', headers });
  if (rerunResponse.status === 403) {
    return { retried: false, reason: 'rerun_not_authorized', jobs: runnerFailures.map(job => job.name) };
  }
  if (!rerunResponse.ok) throw new Error(`Could not rerun unstarted macOS jobs (HTTP ${rerunResponse.status}).`);
  return { retried: true, jobs: runnerFailures.map(job => job.name) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await retryUnstartedMacJobs({
      runId: process.env.WORKFLOW_RUN_ID,
      runAttempt: Number(process.env.WORKFLOW_RUN_ATTEMPT),
      conclusion: process.env.WORKFLOW_RUN_CONCLUSION,
      triggeringActor: process.env.WORKFLOW_RUN_TRIGGERING_ACTOR,
      repository: process.env.GITHUB_REPOSITORY,
      token: process.env.GH_TOKEN,
    });
    if (result.retried) console.log(`Rerunning unstarted macOS jobs: ${result.jobs.join(', ')}.`);
    else if (result.reason === 'other_failed_jobs') console.log(`Skipping retry because other jobs failed: ${result.jobs.join(', ')}.`);
    else if (result.reason === 'rerun_not_authorized') {
      const message = `GitHub did not authorize rerunning unstarted macOS jobs: ${result.jobs.join(', ')}. The original CI run remains authoritative; rerun it manually if needed.`;
      console.warn(`::warning title=macOS retry not authorized::${message}`);
      console.log(message);
      if (process.env.GITHUB_STEP_SUMMARY) {
        const { appendFile } = await import('node:fs/promises');
        await appendFile(process.env.GITHUB_STEP_SUMMARY, `### macOS retry not authorized\n\n${message}\n`);
      }
    }
    else console.log(`No workflow retry needed (${result.reason}).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
