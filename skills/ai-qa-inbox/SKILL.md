---
name: ai-qa-inbox
description: Record finished changes for later human QA when working in a project that uses AI QA Inbox.
---

After verifying each finished change, add one entry from the project root. Provide a short summary of what changed, the exact reachable local URL where the human can test it, and concise, actionable verification steps in `--details` (up to 1,000 characters) or `--details-file` for multiline instructions. Explain what to click, change, or confirm; do not repeat the summary. Keep any preview server you start running for later QA. If the reviewer must start it, include the exact command in the details; never invent a preview URL. For a visual frontend change, capture the affected component or area before editing and capture that same area after the change. Use the same route, viewport, and relevant UI state when possible; crop to the changed area rather than showing the whole page. Attach the finished capture with `--image` and the baseline with `--before-image`. Do not invent a baseline: if the previous state was not captured or cannot be reproduced reliably, attach only the finished screenshot with `--image`. Screenshots must be PNG, JPEG, or WebP and each under 3 MB. Include `--commit-url` with a commit page link and the commit ID when available so retries do not duplicate the entry.

For first-time setup, run `npx --no-install ai-qa-inbox init` from the project root. It adds the local queue to `.gitignore` and installs this skill if it is missing.

```sh
npx --no-install ai-qa-inbox add --summary "Show the new profile filter" --url http://localhost:4321/profiles/ --details "Filter by role and confirm every result matches." --before-image ./artifacts/profiles-before.png --image ./artifacts/profiles-after.png --commit abc123
```

**A pending inbox entry is never a request for the agent to stop.** Continue with the next change already authorized by the user while entries wait for human review. Do not wait for a checkbox, ask the human to approve an entry before continuing, or mark the task blocked because an entry is still pending. The inbox is a handoff for later QA, not an approval gate.

Leave review checkboxes for the human. Never mark your own entries reviewed. Run cleanup only when the human asks. Stop only when the authorized work is complete or there is a separate blocker that actually prevents progress. Use the existing inbox for the project.
