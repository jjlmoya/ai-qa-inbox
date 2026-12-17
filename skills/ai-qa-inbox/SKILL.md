---
name: ai-qa-inbox
description: Record finished changes for later human QA when working in a project that uses AI QA Inbox.
---

After verifying each finished change, add one entry from the project root. Provide a short summary of what changed and the exact local URL where the human can test it. Include the commit ID when available so retries do not duplicate the entry.

```sh
npx --no-install ai-qa-inbox add --summary "Center the saga links on narrow screens" --url http://localhost:4321/sagas/ --commit abc123
```

**A pending inbox entry is never a request for the agent to stop.** Continue with the next change already authorized by the user while entries wait for human review. Do not wait for a checkbox, ask the human to approve an entry before continuing, or mark the task blocked because an entry is still pending. The inbox is a handoff for later QA, not an approval gate.

Leave review checkboxes for the human. Never mark your own entries reviewed. Run cleanup only when the human asks. Stop only when the authorized work is complete or there is a separate blocker that actually prevents progress. Use the existing inbox for the project.
