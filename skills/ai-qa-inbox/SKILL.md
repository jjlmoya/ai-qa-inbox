---
name: ai-qa-inbox
description: Record finished changes for later human QA when working in a project that uses AI QA Inbox.
---

# Hand off finished changes

After finishing and verifying a change, add it to the inbox from the project root. A pending entry is a handoff for later review, not a request to stop working.

Include:

- A short summary of what changed.
- The exact, reachable preview URL for the changed page. Never invent a URL.
- Clear, actionable steps in `--details` or `--details-file` (up to 1,000 characters). Say what to click, change, or confirm; do not repeat the summary.
- Report checks the agent actually ran with `--checks-status passed|mixed|failed --checks "exact commands and outcomes"`. Use `--checks-status not-run` when none ran. AI QA Inbox records the agent's report; it does not run or verify those commands. Keep the results separate from the short manual review steps in `--details`; never claim an unrun check passed.
- `--commit` when the handoff is for a distinct committed change, so a retry for that commit is ignored instead of creating a duplicate. Omit `--commit` for new uncommitted work when `HEAD` is still the same as an earlier handoff; `--git-context` can still describe the branch and worktree. Add `--commit-url` for an exact commit link when known; otherwise `add` can infer one from a GitHub, GitLab, or Bitbucket `origin` remote for a hexadecimal SHA.
- `--git-context` when the current project is a Git worktree, so the reviewer can see the branch, common base and `HEAD` commits, changed paths, and line counts beside the preview. It includes committed branch changes and local edits, and stores metadata and paths, never source code or diff text. On GitHub, GitLab, and Bitbucket, the expanded code details link to the committed base-to-`HEAD` comparison; that link does not include uncommitted edits. Mention the link in the handoff summary when it will help the reviewer open the code change quickly.

Keep the app's preview server running while the entry waits for review. If the reviewer may need to restart it, pass its exact command with `--preview-start-command "npm run dev -- --host 127.0.0.1"`. This is stored separately from reviewer notes. Do not invent a command or include credentials, tokens, or other secrets. The Inbox shows it in preview recovery and offers to copy it; it never runs the command. Older handoffs may still contain the equivalent `Preview start command: …` line in `--details`; the queue migrates it automatically.

```sh
npx --no-install ai-qa-inbox add --summary "Show the new profile filter" --url http://localhost:4321/profiles/ --details "Filter by role and confirm every result matches." --preview-start-command "npm run dev -- --host 127.0.0.1" --checks-status passed --checks "npm test" --commit abc123 --git-context
```

When another tool needs to consume the result, pass `--json` to `add` or `update`. Read the stable `result`, `id`, `commit`, and `commitUrl` fields; `update` also returns the changed field names in `updated`. For duplicate adds, `commitUrl` is the link already saved on that entry and the `duplicate_commit` warning explains whether to update the same handoff or omit `--commit` for separate uncommitted work. If `result` is `error`, use its stable `code` and optional `remediation` to decide what to do. Handle successful warnings by their `code` and optional `remediation` instead of parsing `message`. Use `doctor --previews --json` for a structured check of all pending local preview links.

## Check the preview link

- For loopback URLs (`localhost`, `127.0.0.1`, or `[::1]`), `add` makes a brief `HEAD` request. It warns if the preview is unreachable, redirects, or returns an HTTP error, but still saves the entry.
- If a preview server is already running on a different port, use the exact URL it printed; do not start a duplicate server just to reuse a guessed port. If the server's port changes after handoff, update the existing entry with `ai-qa-inbox update --commit <sha> --url <new-url>` when it has a commit reference; otherwise, tell the reviewer to use **Edit**. This changes only the URL, preserves screenshots and review state, and avoids the duplicate guard on `add`. Use `update --json` when an integration needs the update result and preview warnings in a stable format.
- Never use `0.0.0.0` or `[::]`; those wildcard bind addresses cannot be opened by a reviewer. Fix the URL or keep the app server running before handing off.
- `add` checks the exact loopback URL for this handoff and saves it with a structured warning if the preview is unreachable. Do not run `doctor --previews` as a gate for each handoff: it checks every pending local preview, so a stopped server from an older entry can fail an unrelated new handoff. Run `doctor --previews` when a queue-wide audit is needed; HTTP 401/403, redirects, and 405/501 responses are warnings that need a manual browser check, and external preview hosts are skipped. Add `--json` when automation consumes the audit; use each stable `code` and optional `remediation` instead of interpreting `message` text.
- If the Inbox server may have started before a package upgrade, run `ai-qa-inbox doctor --url <local-inbox-url>` and resolve any version error.

## Attach before and after captures

For a visual frontend change, capture the affected area before editing and capture the same area after editing. Keep the route, viewport, scroll position, and relevant UI state the same; crop to the changed area when possible.

Inspect the saved **Before** capture on its own before attaching it. The comparison viewer displays each saved capture as-is; it cannot remove after-state pixels from a bad baseline. If `add` reports `visual_images_identical`, confirm that **Before** was captured before editing; if the old state was not captured or cannot be reproduced reliably, attach only the finished screenshot. The CLI warns when pair dimensions differ, but intentionally different dimensions are supported.

For one pair, pass `--before-image` and `--image`. For responsive work, capture matching desktop and mobile views and label each pair in a `--visuals-file` manifest. The inbox supports up to four viewport pairs per entry. Each image must be PNG, JPEG, or WebP under 3 MB.

When Playwright is installed in the project, use `capture` to keep the route, selector, and viewport consistent between screenshots. For full-viewport captures below the top of a long page, pass the same `--scroll X,Y` coordinates before and after the change; omit it with `--selector`, which scrolls its target into view. If a clock, blinking cursor, or similar volatile element creates noise, pass the same `--mask <css>` selector before and after; its pixels are covered in magenta and excluded from review, so never mask content the reviewer should assess. For authenticated apps, pass `--storage-state` and keep that file out of Git.

```sh
npx --no-install ai-qa-inbox capture --url http://localhost:4321/profiles/ --output ./artifacts/profiles-before.png --selector '[data-qa="profile-list"]' --viewport 1280x900
# After editing, repeat the same URL, selector, and viewport with profiles-after.png.
```

For responsive work, prefer one `--visuals-file` manifest for both capture runs. Keep each label, route, selector, viewport, mask, and before/after output path together so the settings cannot drift between desktop and mobile. Capture only the before paths before editing, then only the after paths afterward; pass the same file to `add --visuals-file`:

```json
{
  "captures": [
    { "label": "Desktop", "url": "http://localhost:4321/profiles/", "before": "artifacts/profiles-desktop-before.png", "after": "artifacts/profiles-desktop-after.png", "selector": "[data-qa=profile-list]", "viewport": "1280x900" },
    { "label": "Mobile", "url": "http://localhost:4321/profiles/", "before": "artifacts/profiles-mobile-before.png", "after": "artifacts/profiles-mobile-after.png", "selector": "[data-qa=profile-list]", "viewport": "390x844" }
  ]
}
```

```sh
npx --no-install ai-qa-inbox capture --visuals-file ./qa-captures.json --side before
# Make the change, then run the same manifest for the after screenshots.
npx --no-install ai-qa-inbox capture --visuals-file ./qa-captures.json --side after
npx --no-install ai-qa-inbox add --summary "Improve profile responsiveness" --url http://localhost:4321/profiles/ --details "Check card spacing at desktop and mobile widths." --visuals-file ./qa-captures.json
```

Manifest image paths are relative to the manifest and must be unique PNG paths. The optional per-capture fields are `url`, `selector`, `waitFor`, `mask`, `viewport`, `scroll`, `storageState`, `browser`, and `timeout`; `--url` is a fallback. Only the chosen side is written. Capture stops on an invalid selector or unavailable route; inspect the saved before image before attaching it.

Example responsive manifest (`qa-captures.json`), with paths relative to that file:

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

## Set up and keep working

For a longer task, share a concise progress milestone in the open Inbox without creating a review entry. Replace the same agent's status as work moves along, then clear it after the handoff or if the work stops. Statuses expire after 30 minutes without an update.

```sh
npx --no-install ai-qa-inbox progress --agent Codex --message "Running the mobile checks"
npx --no-install ai-qa-inbox progress --agent Codex --clear
```

When resuming an existing task or QA handoff, check for reviewer notes with `npx --no-install ai-qa-inbox feedback`. If you know the handoff's commit reference, add `--commit <sha>` to keep the notes scoped to that change when the project has several active handoffs. Use `--json` when automation needs the feedback together with the saved test notes and reported check result. Address notes that apply to the user's authorized work, then add a new handoff with the updated commit and test steps. Do not mark the earlier entry reviewed or clear its feedback; the reviewer controls that status.

For first-time setup, install the package if needed with `npm install --save-dev ai-qa-inbox`, then run `npx --no-install ai-qa-inbox init` from the project root. It adds the local queue to `.gitignore` and installs this skill if it is missing. Use `--agent codex` or `--agent gemini` to name the shared `.agents/skills/` target explicitly, or `--agent claude`, `--agent copilot`, `--agent cursor`, or `--agent cline` for that agent's native skill folder.

After handing off a change, continue with the next task already authorized by the user. Do not wait for a checkbox, ask the human to approve an entry before continuing, mark your own entries reviewed, or run cleanup unless the human asks. Use the existing inbox for the project; stop only when the authorized work is complete or a separate blocker actually prevents progress.
