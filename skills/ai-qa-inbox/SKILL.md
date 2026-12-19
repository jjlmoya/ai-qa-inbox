---
name: ai-qa-inbox
description: Record finished changes for later human QA when working in a project that uses AI QA Inbox.
---

After verifying each finished change, add one entry from the project root. Provide a short summary of what changed, the exact reachable local URL where the human can test it, and concise, actionable verification steps in `--details` (up to 1,000 characters) or `--details-file` for multiline instructions. Explain what to click, change, or confirm; do not repeat the summary. Keep any preview server you start running for later QA. If the reviewer must start it, include the exact command in the details; never invent a preview URL. For local URLs, `add` makes a brief `HEAD` request and warns if the server is unreachable, redirects, or returns an HTTP error; the entry is still saved. Fix the preview URL or keep its server running before handing off. This check is limited to loopback addresses and does not probe external preview links. Before handing off, run `ai-qa-inbox doctor --previews` to recheck pending local preview links. If the Inbox server may have been started before a package upgrade, run `ai-qa-inbox doctor --url <local-inbox-url>` and resolve any version error before handing it off. For a visual frontend change, capture the affected component or area before editing and capture that same area after the change. Use the same route, viewport, scroll position, and relevant UI state when possible; crop to the changed area rather than showing the whole page. Before attaching the pair, inspect the saved before image on its own and confirm it shows only the pre-change state; the comparison viewer displays each saved capture as-is and cannot remove after-state pixels from a bad baseline. The `add` command warns when pair dimensions differ, but intentionally different sizes are still accepted. For responsive work, capture matching desktop and mobile views and label each pair in a `--visuals-file` manifest. Otherwise attach one pair with `--image` and `--before-image`. Do not invent a baseline: if the previous state was not captured or cannot be reproduced reliably, attach only the finished screenshot with `--image`. Screenshots must be PNG, JPEG, or WebP and each under 3 MB. Include `--commit-url` with a commit page link and the commit ID when available so retries do not duplicate the entry.

When Playwright is installed in the project, use `ai-qa-inbox capture` to keep screenshot dimensions and crops consistent. For an authenticated app, pass its Playwright storage state and keep that file out of Git:

```sh
npx --no-install ai-qa-inbox capture --url http://localhost:4321/profiles/ --output ./artifacts/profiles-before.png --selector '[data-qa="profile-list"]' --viewport 1280x900
# After editing, repeat the same URL, selector, and viewport with profiles-after.png.
```

For first-time setup, run `npx --no-install ai-qa-inbox init` from the project root. It adds the local queue to `.gitignore` and installs this skill if it is missing.

```sh
npx --no-install ai-qa-inbox add --summary "Show the new profile filter" --url http://localhost:4321/profiles/ --details "Filter by role and confirm every result matches." --before-image ./artifacts/profiles-before.png --image ./artifacts/profiles-after.png --commit abc123
```

For a responsive change, save a `qa-captures.json` manifest with one labelled pair per viewport and pass it with `--visuals-file`:

```json
{
  "captures": [
    { "label": "Desktop", "before": "artifacts/profile-desktop-before.png", "after": "artifacts/profile-desktop-after.png" },
    { "label": "Mobile", "before": "artifacts/profile-mobile-before.png", "after": "artifacts/profile-mobile-after.png" }
  ]
}
```

```sh
npx --no-install ai-qa-inbox add --summary "Improve profile responsiveness" --url http://localhost:4321/profiles/ --details "Check card spacing at desktop and mobile widths." --visuals-file ./qa-captures.json
```

**A pending inbox entry is never a request for the agent to stop.** Continue with the next change already authorized by the user while entries wait for human review. Do not wait for a checkbox, ask the human to approve an entry before continuing, or mark the task blocked because an entry is still pending. The inbox is a handoff for later QA, not an approval gate.

Leave review checkboxes for the human. Never mark your own entries reviewed. Run cleanup only when the human asks. Stop only when the authorized work is complete or there is a separate blocker that actually prevents progress. Use the existing inbox for the project.
