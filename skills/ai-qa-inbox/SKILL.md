---
name: ai-qa-inbox
description: Record finished changes for later human QA when working in a project that uses AI QA Inbox.
---

After verifying each finished change, add one entry from the project root. Provide a short summary of what changed and the exact local URL where the human can test it. Include the commit ID when available so retries do not duplicate the entry.

```sh
npx --no-install ai-qa-inbox add --summary "Center the saga links on narrow screens" --url http://localhost:4321/sagas/ --commit abc123
```

Continue with the next authorized change while the entry waits for review. Leave review checkboxes for the human. Run cleanup only when requested. Use the existing inbox for the project.
