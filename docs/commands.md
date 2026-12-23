# Command reference

Run project commands from the project root so they use the right inbox; `demo` works from any folder. Node.js 22.13 or newer is required.
Run `npx ai-qa-inbox --help` for the command list, append `--help` (or `-h`) to `init`, `doctor`, `add`, `update`, `progress`, `feedback`, `capture`, `demo`, `serve`, or `clear` for that command’s options, or run `npx ai-qa-inbox --version` to check the installed version.

## `demo`

```sh
npx ai-qa-inbox demo
```

Starts a temporary, prefilled Inbox with a responsive sample preview, a before/after screenshot pair, test notes, and a passed check badge. The queue lives in the operating system's temporary directory; the command does not create or change files in the current project. Press **Ctrl+C** to stop the server and remove the temporary queue. Use `--port <port>` to choose an exact port; the default `--port 0` asks the operating system for an available one. This is a safe way to explore review actions before installing AI QA Inbox in an app.

## `init`

```sh
npx ai-qa-inbox init
npx ai-qa-inbox init --agent claude
npx ai-qa-inbox init --agent copilot
npx ai-qa-inbox init --agent cursor
npx ai-qa-inbox init --agent cline
npx ai-qa-inbox init --agent codex
npx ai-qa-inbox init --agent gemini
npx ai-qa-inbox init --agent antigravity
npx ai-qa-inbox init --agent roo
npx ai-qa-inbox init --agent devin
npx ai-qa-inbox init --agent opencode
npx ai-qa-inbox init --update-all-skills
```

Adds `.ai-qa-inbox/` to the project’s `.gitignore` and installs the bundled agent skill. By default it uses `.agents/skills/ai-qa-inbox/SKILL.md`, shared by Codex and recognized by Gemini CLI, Google Antigravity, GitHub Copilot, Cursor, OpenCode, and Devin Desktop. Pass `--agent codex`, `gemini`, or `antigravity` to name the shared target explicitly. Use `--agent roo`, `devin`, `opencode`, `claude`, `copilot`, `cursor`, or `cline` to use the native `.roo/skills/`, `.devin/skills/`, `.opencode/skills/`, `.claude/skills/`, `.github/skills/`, `.cursor/skills/`, or `.cline/skills/` folder. Existing ignore rules and skills are left in place. Safe to run again. To upgrade the package and its skill together, run:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --update-skill
```

The explicit flag replaces the existing project copy of the skill in the selected agent folder with the version bundled in the newly installed package. If the project has copies for several agents, use `npx ai-qa-inbox init --update-all-skills` to refresh every recognized copy in one pass. This replaces local edits inside those skill files; review customizations first. If no recognized copy exists yet, it installs the default shared skill. See [Claude Code's skills guide](https://code.claude.com/docs/en/skills), [GitHub Copilot's skills guide](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills), [Gemini CLI's skills guide](https://geminicli.com/docs/cli/skills/), [Google Antigravity's skills guide](https://antigravity.google/docs/skills/), [Roo Code's skills guide](https://docs.roocode.com/features/skills), [Devin Desktop's customization guide](https://docs.devin.ai/desktop/devin-local/customizations), [Cursor's Agent Skills guide](https://cursor.com/docs/context/skills), [Cline's skills guide](https://docs.cline.bot/customization/skills), and [OpenCode's skills guide](https://opencode.ai/docs/skills/) for discovery behavior.

If the inbox is empty, use **Copy agent setup prompt** and paste it into your coding agent. It includes the install and initialization steps plus what each QA entry should contain. If clipboard access is blocked, the prompt opens selected for manual copying.

## `doctor`

```sh
npx ai-qa-inbox doctor
npx ai-qa-inbox doctor --url http://127.0.0.1:4317/
npx ai-qa-inbox doctor --previews --json
```

Checks that Node.js and built-in SQLite meet the requirements, `.ai-qa-inbox/` is ignored by Git, every installed Agent Skill in `.agents/skills`, `.roo/skills`, `.opencode/skills`, `.claude/skills`, `.github/skills`, `.cursor/skills`, and `.cline/skills` matches the package, Playwright and its Chromium browser executable are available for optional screenshot capture, and an existing queue database passes SQLite's quick integrity check. If Playwright is installed but its Chromium browser is missing, `doctor` prints the install command; Google Chrome can also be used with `capture --browser chrome`. Pass `--url` to compare a running local Inbox server's `X-AI-QA-Inbox-Version` with this CLI. Because this is an explicit version check, `doctor` exits with an error if the server is unreachable, outdated, or does not report its version. The URL must point to the root of a server on `127.0.0.1`, `localhost`, or `[::1]`; remote hosts and paths are rejected. Use `--previews` to audit every pending local preview; external URLs are skipped. This is a queue-wide check, so a stopped server from an older handoff can make the command exit nonzero even when a new handoff's URL is healthy. For one new or updated handoff, `add` or `update` checks only the supplied local URL and saves it with a structured warning if it is unavailable. Diagnostics show the local origin and route while omitting query strings and fragments. Wildcard bind URLs such as `0.0.0.0` and `[::]` fail without being probed because reviewers cannot open them. An unreachable local preview or most HTTP errors make `doctor` exit with an error. It checks with `HEAD` first, then retries once with a one-byte-range `GET` if the server rejects `HEAD` with 405 or 501. Authentication responses, redirects, and servers that reject both methods are reported as warnings and need a manual browser check. The checks are read-only and never change entries or stop processes.

Add `--json` when a script or agent needs to consume the result without parsing terminal text. Standard output contains one object with the package `version`, an overall `status` (`pass`, `warning`, or `fail`), counts in `summary` (`pass`, `info`, `warn`, and `fail`), and a `checks` array of `{ "status", "code", "message", "remediation?" }` objects. Treat `code` as the stable identifier; `remediation` is present when a check suggests a recovery step. Warnings keep the exit code at 0; failed checks still exit with code 1.

When no queue database exists, `doctor` explains that `add`, `progress`, or `serve` will create it. The diagnostic remains read-only.

## `add`

```sh
npx ai-qa-inbox add --summary "What changed" --url http://localhost:3000/page/ [--details "What to check" | --details-file ./qa/steps.md] [--preview-start-command "npm run dev -- --host 127.0.0.1"] [--checks-status passed|mixed|failed|not-run --checks "Command and result" | --checks-file ./qa/checks.txt] [--before-image ./artifacts/before.png --image ./artifacts/after.png | --visuals-file ./qa/captures.json] [--commit <sha> --commit-url https://github.com/org/project/commit/<sha>] [--git-context] [--json]
```

| Option | Required | Details |
| --- | --- | --- |
| `--summary` | Yes | Short description shown in the inbox (up to 500 characters) |
| `--url` | Yes | Absolute `http:` or `https:` URL for the running change; embedded usernames and passwords are rejected |
| `--details` | No | Plain-text description or test steps (up to 1,000 characters), shown in the entry and the comparison viewer's collapsed notes disclosure; if omitted, the CLI warns but still saves the handoff |
| `--details-file` | No | Read up to 1,000 characters of plain-text notes from a project file; use instead of `--details` for multiline instructions |
| `--preview-start-command` | No | Exact one-line command stored separately from reviewer notes and shown to copy if the local preview server stops; do not include credentials. Existing `Preview start command: …` notes are moved into this field when the queue opens. |
| `--checks-status` | No | Agent-reported automated check result: `passed`, `mixed`, `failed`, or `not-run`. The Inbox does not run or verify checks. |
| `--checks` | No | Exact commands run by the agent and their outcomes (up to 1,000 characters); requires `--checks-status`, except `not-run` must omit it |
| `--checks-file` | No | Read the agent-reported commands and outcomes from a file instead of `--checks` |
| `--image` | No | PNG, JPEG, or WebP screenshot (up to 3 MB), copied into the local queue and shown in the disclosure |
| `--before-image` | No | Baseline PNG, JPEG, or WebP screenshot (up to 3 MB each); requires `--image` and is shown side by side with it |
| `--visuals-file` | No | JSON manifest for 1 to 4 labelled before/after viewport pairs; replaces `--image` and `--before-image`, with paths relative to the manifest |
| `--commit` | No | Identifier for the committed change; retries for that commit are ignored. Omit it for separate uncommitted work at an already handed-off `HEAD`; `--git-context` can still record the worktree |
| `--commit-url` | No | Absolute HTTP or HTTPS link to the commit page; requires `--commit`, makes the ID clickable, and cannot contain an embedded username or password. When omitted, `add` infers the link from `origin` for GitHub, GitLab, and Bitbucket if `--commit` is a full or short hexadecimal SHA. |
| `--git-context` | No | Snapshot the branch, common base commit, changed paths, and tracked line counts, including committed branch changes and local edits. Stores no source code or diff text. |
| `--json` | No | Print exactly one JSON object with `result` (`added` or `duplicate`), entry `id`, `commit`, `commitUrl`, and any structured `warnings`; useful when another tool consumes the handoff |

Use `--checks-status` and `--checks` to put the agent-reported result on the row and record exact commands. AI QA Inbox does not run or verify those commands. Use `--checks-status not-run` to make it explicit when the agent ran no automated checks. Keep the reviewer's manual steps in `--details`. If `--details` and `--details-file` are both omitted, `add` warns that the reviewer has no test steps; the handoff is still saved. For `localhost`, `127.0.0.1`, and `[::1]` URLs, `add` checks with `HEAD` and retries once with a one-byte-range `GET` if `HEAD` is unsupported. It prints a non-blocking warning if the server cannot be reached, redirects, or returns an HTTP error. It does not probe external preview URLs, and it keeps the entry even when a local preview check fails.

If the reviewer may need to restart a local preview, pass its exact command with `--preview-start-command "npm run dev -- --host 127.0.0.1"`. It is stored separately from the reviewer's test notes and shown in the recovery panel if the preview fails, with a copy action; the Inbox never runs it. Existing handoffs can set or replace it with `ai-qa-inbox update --commit <sha> --preview-start-command "<exact command>"`; pass an empty value to clear it. Do not invent a command or include credentials.

The saved status is reported by the agent; AI QA Inbox does not run or verify the listed commands.

With `--json`, these conditions are returned in `warnings` instead of human-readable log lines. Warning objects have a stable `code` and `message`; local preview warnings also include their `severity` and suggested `remediation`. A duplicate commit returns the existing entry ID and does not replace the saved handoff. Its `duplicate_commit` warning suggests `update --commit <sha>` for a retry of the same change, or omitting `--commit` when a separate uncommitted handoff shares the current `HEAD`.

Use `--git-context` when the reviewer needs to see what the change contains alongside the preview. It records the branch, short common base and `HEAD` commits, up to 50 changed paths, and tracked additions/deletions from that base through the committed branch changes and current worktree edits. On GitHub, GitLab, and Bitbucket, expanded code details include a link to the committed base-to-`HEAD` comparison; local uncommitted edits are still listed in the Inbox but do not appear in that link. The base is Git's merge base with the configured origin default branch when available, then a recognized local default branch or upstream. If none is available, Git context explicitly shows worktree edits from `HEAD`. The private `.ai-qa-inbox` queue is excluded. It never reads or stores diff contents. If Git context cannot be collected, the handoff still saves and JSON includes `git_context_unavailable`.

When `--commit` is a full or short hexadecimal SHA and `--commit-url` is omitted, `add` makes the commit clickable by deriving a link from the `origin` remote for `github.com`, `gitlab.com`, or `bitbucket.org`. An explicit `--commit-url` always wins. Unknown or self-hosted remote formats are left unlinked so the CLI does not invent a destination.

Manifest shape:

```json
{
  "captures": [
    { "label": "Desktop", "before": "artifacts/before-desktop.png", "after": "artifacts/after-desktop.png" },
    { "label": "Mobile", "before": "artifacts/before-mobile.png", "after": "artifacts/after-mobile.png" }
  ]
}
```

Labels must be unique and each image must be PNG, JPEG, or WebP under 3 MB. In the inbox, each viewport pair has its own thumbnails and **Compare** opens a viewer with a quick viewport switch. Reveal supports zoom, pan, and size-mismatch feedback for the selected pair. If aspect ratios differ, it keeps the before layer opaque so after pixels do not bleed through its empty margins.

When you add a pair, the CLI reads PNG, JPEG, and WebP dimensions and prints a non-blocking warning for each pair with different sizes. It also reports the `visual_images_identical` warning when the before and after files contain the same bytes. Check that the baseline was captured before editing; if no reliable baseline is available, attach only the final screenshot. Capture the same component at the same viewport and state to make the comparison easier to align; intentionally different sizes are still accepted.

## `update`

```sh
npx ai-qa-inbox update --commit <sha> [--url http://localhost:4321/new-page/] [--commit-url https://github.com/org/project/commit/<sha>] [--details "What to check" | --details-file ./qa/steps.md] [--preview-start-command "<exact command>"] [--checks-status passed|mixed|failed|not-run --checks "Command and result" | --checks-file ./qa/checks.txt] [--json]
```

Updates an existing entry selected by its exact `--commit` reference. Supply `--url`, `--commit-url`, `--details`, `--preview-start-command`, an agent-reported check result, or a combination. AI QA Inbox does not run or verify the reported checks. `--commit-url` accepts an absolute HTTP or HTTPS link and rejects embedded credentials; pass `--commit-url ""` to clear a link. Use an empty `--details ""` to clear the notes; the command then warns that the handoff has no test steps but still saves it. Pass an empty `--preview-start-command ""` to clear the restart command. Replacement notes and check results are limited to 1,000 characters; `--details` and `--details-file` cannot be combined, and the same is true of `--checks` and `--checks-file`. `--checks-status not-run` clears any saved check commands. The command warns if a new local preview URL is unreachable, but saves it so you can correct it after starting the server. It does not create an entry when the commit cannot be found, and it preserves the entry's screenshots, reviewer feedback, and review state.

For scripts and agent integrations, add `--json` to print one object with `result: "updated"`, the entry `id`, `commit`, its resulting `commitUrl`, changed field names, and structured `warnings`. Each warning has a stable `code`, `severity`, and `message`; supported warnings also include `remediation`. A successful update with an unavailable local preview, for example, returns `preview_unavailable` and the recovery guidance used by `add --json`.

If the command fails, it exits with code 1 and prints a JSON error object instead. Input errors use `input.invalid`; a commit that does not match an Inbox entry uses `entry.not_found` with a recovery step. Agents should branch on the top-level `result` and `code`, and use `message` only for display.

```json
{
  "result": "error",
  "command": "update",
  "code": "entry.not_found",
  "message": "No inbox entry matches that commit reference.",
  "remediation": "Check the exact commit reference shown on the Inbox card, then retry the update."
}
```

```json
{
  "result": "updated",
  "id": "<entry-id>",
  "commit": "abc123",
  "updated": ["url", "details"],
  "warnings": [
    {
      "code": "preview_unavailable",
      "severity": "FAIL",
      "message": "Local preview could not be reached (ECONNREFUSED). Start its server and verify the URL. If it moved to another port, run `ai-qa-inbox update --commit <sha> --url <url>` or edit the Preview URL in the Inbox.",
      "remediation": "Start the app server and verify the URL. If it moved to another port, run `ai-qa-inbox update --commit <sha> --url <url>` or edit the Preview URL in the Inbox."
    }
  ]
}
```

## `capture`

```sh
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-after.png [options]
npx --no-install ai-qa-inbox capture --visuals-file ./qa-captures.json --side before
```

`capture` launches Playwright from the current project's `node_modules`; AI QA Inbox does not install or bundle a browser. Install Playwright in the project and its Chromium browser once:

```sh
npm install --save-dev playwright
npx playwright install chromium
```

| Option | Required | Details |
| --- | --- | --- |
| `--url` | Yes for a single capture; optional fallback with a manifest | Absolute HTTP or HTTPS preview URL; embedded usernames and passwords are rejected |
| `--output` | Yes for a single capture | PNG path; parent folders are created as needed and files larger than 3 MB are rejected |
| `--visuals-file` | Yes with `--side` for a capture set | Manifest with 1 to 4 labelled pairs; each pair keeps the same route, output paths, and capture settings for both runs |
| `--side` | Yes with `--visuals-file` | Capture only `before` or `after`; the other side's files are not changed |
| `--selector` | No | Capture the visible element matching this CSS selector; it must match exactly one element. Without it, capture the viewport |
| `--wait-for` | No | Wait for a CSS selector to become visible before capturing |
| `--mask` | No | Cover matching elements with a visible magenta overlay in the PNG; capture fails if nothing matches |
| `--viewport` | No | `WIDTHxHEIGHT` in pixels, from 200 to 8192; defaults to `1280x800` |
| `--scroll` | No | Set the viewport page scroll as non-negative `X,Y` CSS pixels, for example `0,640`; use only without `--selector`, which scrolls its target into view |
| `--storage-state` | No | Playwright JSON storage state for a signed-in preview; keep the file out of version control |
| `--browser` | No | `chromium` (default) or `chrome` to use an installed Google Chrome |
| `--timeout` | No | Navigation and selector timeout in milliseconds, from 500 to 120000; defaults to `10000` |

Capture the same route, selector or scroll position, viewport, and UI state before and after editing. Use `--scroll 0,640` when capturing a full viewport section below the top of a page; use the same coordinates for both captures. Use the same `--mask` CSS selector before and after to cover volatile elements such as a clock or blinking cursor with a visible magenta block. This excludes the matched pixels from review, so do not mask content whose changes matter. Use `--storage-state` when authentication is required. If the project already has Google Chrome, `--browser chrome` avoids installing a separate browser. Save the two PNG files and pass them to `add` with `--before-image` and `--image`, or include them in a labelled `--visuals-file` manifest.

For desktop and mobile, keep routes and capture settings in the same manifest you will later attach with `add`. Paths are relative to the manifest; each pair needs unique PNG paths. Capture the before side before editing and the after side once editing is complete:

```json
{
  "captures": [
    { "label": "Desktop", "url": "http://localhost:3000/profile/", "before": "artifacts/profile-desktop-before.png", "after": "artifacts/profile-desktop-after.png", "selector": "[data-qa=profile-card]", "waitFor": "[data-qa=profile-ready]", "viewport": "1280x900", "mask": ".clock" },
    { "label": "Mobile", "url": "http://localhost:3000/profile/", "before": "artifacts/profile-mobile-before.png", "after": "artifacts/profile-mobile-after.png", "selector": "[data-qa=profile-card]", "viewport": "390x844", "mask": ".clock" }
  ]
}
```

```sh
npx --no-install ai-qa-inbox capture --visuals-file ./qa-captures.json --side before
# Make the change, then run the same manifest for the after side.
npx --no-install ai-qa-inbox capture --visuals-file ./qa-captures.json --side after
npx --no-install ai-qa-inbox add --summary "Improve profile responsiveness" --url http://localhost:3000/profile/ --details "Check card spacing at desktop and mobile widths." --visuals-file ./qa-captures.json
```

Manifest entries can set `url`, `selector`, `waitFor`, `mask`, `viewport`, `scroll`, `storageState`, `browser`, and `timeout`; `--url` supplies a fallback route. Keep storage-state files out of version control. `capture` reuses one browser process for the set and writes only the selected side. The output must be PNG, and all before and after paths must be unique.

## `serve`

```sh
npx ai-qa-inbox serve [--port <port>]
```

Serves the dashboard on `127.0.0.1` and stays in the foreground. Leave this terminal open during review; use another terminal for `add`, `capture`, and other commands. The default port is `4317`; if it is occupied, the command tries higher ports until it finds one and prints the URL. An explicit port stays exact and reports an error if it is occupied. Use `--port 0` to let the operating system choose an available port. Choose another explicit port to run multiple project inboxes at once; each dashboard title and header identifies the project folder so the queues are easy to tell apart. Press **Ctrl+C** to close the listener and release the queue database cleanly.

By default, entries appear newest-first and all review states are shown. With the dashboard connected and visible, new handoffs appear as soon as the local queue changes, even when periodic auto-refresh is off. The selected interval is a fallback if the live connection drops; it also controls local preview checks and background alerts. Long inboxes render 50 changes at a time; **Show more changes** adds the next batch. Search and Markdown export still cover every matching change.

When visible rows include local preview URLs, **Check previews** checks those handoffs together. Results are saved with each local handoff and restored when the Inbox reloads: reachable, needs attention, or should be checked manually. Each badge includes its check time and changes to **Recheck** after one minute, so an old result is never presented as current. With auto-refresh on and the Inbox visible, expired local previews are checked again automatically; turn it off to keep checks manual. The server checks each unique local URL once and skips external links.

Select a status badge to recheck only that handoff's local preview. The check is read-only and uses the saved URL. When a local preview needs attention, expand that handoff's **Details** for recovery guidance; **Update preview URL** opens its existing edit form if the port or route moved.

Set the default order, status view, auto-refresh interval, and row deletion behavior on the dedicated **Settings** page. Auto-refresh offers intervals from 5 seconds to 5 minutes, or can be turned off. Live handoffs still appear while the Inbox is open and connected; this setting controls periodic polling, local preview checks, and background alerts. Desktop alerts are opt-in: enable them in Settings to request this browser's notification permission. When enabled, background refresh follows the selected interval and a new handoff produces a generic alert without its summary or preview URL.

Export settings to carry those preferences to another browser or local Inbox address; import accepts only a validated settings file and does not include search text or queue data. Alert permission is browser-specific and is never transferred in a backup. Preferences sync across open Inbox tabs in the same browser when they use the same local address.

Search matches summaries, test notes, Git branch names, changed file paths, labelled screenshot viewports, commits, and preview or commit URLs without requiring accent marks. Each word can match a different field, and search applies within the saved status view. Press `/`, `Ctrl+K`, or `⌘K` to focus search, and `Escape` to clear it. When a reviewed row leaves the current status view, keyboard focus moves to the next visible row or back to Search. The dashboard shows the last successful refresh time and keeps existing entries visible when a later refresh fails. These preferences are saved in the current browser.

## Dashboard actions

| Review action | What it does |
| --- | --- |
| **Edit a handoff** | Correct its summary, preview URL, test notes, or commit details. Editing keeps the review mark and screenshots. Summary and notes are limited to 500 and 1,000 characters; preview and commit links must use HTTP or HTTPS, and a commit reference can belong to only one row. |
| **Request changes** | Saves a separate note with the entry, returns it to the pending queue, and makes it available through `ai-qa-inbox feedback`. The coding agent cannot mark it reviewed or clear it. |
| **Compare screenshots** | A paired entry shows **Compare** even while details are collapsed. Entries with multiple viewports show each labelled pair inline and let you switch viewports in the viewer. The large viewer provides **Before / After** switching and **Reveal**, which uncovers the screenshots with a draggable divider. Left/right arrow keys switch images or move the divider; Reveal also offers zoom up to 400%, pan, and screenshot-size feedback. Clicking an inline screenshot opens the viewer on that side and viewport. |
| **Export the current view** | **Export view** downloads the visible changes as a Markdown QA report with review status, preview and commit links, test notes, and the active order, status view, and search. Recognizable tokens and credentials in URL query strings or fragments are replaced with `[redacted]`; ordinary parameters such as `tab` and `view` are preserved. When the filtered view contains screenshots, **Export bundle** downloads a ZIP with `review.md` and the matching evidence under `evidence/`; its Markdown links work within the extracted folder. Bundles over 100 MB are stopped with a message so you can narrow the view or export Markdown only. URL redaction does not alter screenshot pixels, so inspect images before sharing. |
| **Find hidden rows** | Set the default order and status view in **Settings**, then search to narrow the report. If the current search hides every entry, clear it from the empty state; if the status view hides everything, use the link there to open **Settings**. |
| **Choose deletion behavior** | **Settings** offers ask before deleting (default), delete immediately, or auto-remove a row when it is marked reviewed. **Reset to defaults** restores all browser preferences and clears the saved search. Auto-removed rows keep their review mark if restored. |
| **Undo or clear** | **Undo delete** restores the latest single-row removal for 30 seconds, including a row auto-removed when marked reviewed, its screenshots, and its review mark; undo availability survives reloading the page. **Clear reviewed** always asks before permanently deleting checked rows; this bulk action cannot be undone. |

## `progress`

```sh
npx --no-install ai-qa-inbox progress --agent Codex --message "Running the mobile checks"
npx --no-install ai-qa-inbox progress --agent Codex --clear
npx --no-install ai-qa-inbox progress --agent Codex --message "Checks complete" --json
```

Show one replaceable, one-line status per agent above the Inbox handoff list. Status updates are stored in the project's local SQLite queue and appear through the live Inbox connection; they do not create review entries or change the pending count. `--agent` defaults to `Agent` and accepts 1–40 printable characters. Messages accept 1–280 printable characters on one line. Use `--clear` when work is handed off or stopped. A status expires after 30 minutes without an update. `--json` returns a stable result object for automation.

## `feedback`

```sh
npx ai-qa-inbox feedback
npx ai-qa-inbox feedback --commit <sha>
npx ai-qa-inbox feedback --json
npx ai-qa-inbox feedback --commit <sha> --json
```

Reads reviewer notes attached to pending changes in the current project. Use `--commit <sha>` to show notes for one exact commit reference when a project has several active handoffs. Use the plain text output in an agent session; `--json` returns an array with each entry's ID, summary, optional commit, feedback, test notes (`details`), and reported check status and commands (`checks_status`, `checks`). Preview URLs are omitted so query-string credentials and tokens are not passed into agent logs. Saving a note reopens a reviewed entry as pending. The command is read-only; the reviewer clears the note or marks the entry reviewed in the Inbox.

## `clear`

```sh
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

The command removes rows whose checkbox is checked; pending rows remain. Use `--dry-run` to count the rows first.

## Data location

The SQLite database is `.ai-qa-inbox/queue.sqlite` under the current project root. Add `.ai-qa-inbox/` to `.gitignore` if the queue should stay out of version control. Removing the folder removes the local queue.
