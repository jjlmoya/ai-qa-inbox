<div align="center">

# AI QA INBOX

### Your agents ship. Your inbox remembers what to check.

```text
  AGENT SAYS “DONE”  ──────▶  A REVIEWABLE HANDOFF  ──────▶  YOU TAKE A LOOK
  preview · test steps       screenshots · feedback        approve · iterate
```

**AI QA Inbox catches the moment between “the agent finished” and “I checked it.”**

Every finished change gets a home with its preview, test steps, screenshots, and reviewer feedback. Your agent can keep moving; you can review when you have a clear moment. Everything stays in your project and browser. No account. No hosted service.

For developers using Codex, Claude Code, Cursor, Gemini CLI, GitHub Copilot, or Cline.

[⚡ Get started](#get-started)　·　[↻ Follow a handoff](#your-review-loop)　·　[◈ Compare visual changes](#review-visual-changes-at-a-glance)　·　[🤖 Connect an agent](#connect-your-agent)　·　[Leer en español](README.es.md)

[![npm version](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![npm downloads](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![GitHub stars](https://img.shields.io/github/stars/jjlmoya/ai-qa-inbox?style=social)](https://github.com/jjlmoya/ai-qa-inbox/stargazers)
[![license](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![publish](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=publish)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/dashboard.png"><img src="docs/images/dashboard.png" alt="AI QA Inbox with a pending review note, before and after screenshots, and a request changes action" width="100%"></a>
      <p align="center"><strong>One queue for finished changes</strong><br>Open previews, follow test notes, compare screenshots, and track what still needs review.</p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/comparison.png"><img src="docs/images/comparison.png" alt="Visual comparison dialog with Before, After, Reveal, and pixel difference modes" width="100%"></a>
      <p align="center"><strong>See exactly what changed</strong><br>Switch between Before and After, drag Reveal, or highlight changed pixels.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <p align="center"><a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="AI QA Inbox settings for deletion behavior, inbox order, status, and auto refresh" width="60%"></a></p>
      <p align="center"><strong>Make the review flow yours</strong><br>Set how rows are handled and choose your default inbox view.</p>
    </td>
  </tr>
</table>

</div>

<table>
  <tr>
    <td align="center" width="25%"><strong>01 · CATCH</strong><br>Agent leaves a handoff</td>
    <td align="center" width="25%"><strong>02 · SEE</strong><br>Preview and screenshots</td>
    <td align="center" width="25%"><strong>03 · CHECK</strong><br>Follow the test steps</td>
    <td align="center" width="25%"><strong>04 · LOOP</strong><br>Approve or send feedback</td>
  </tr>
</table>

> **The point:** don’t interrupt your flow every time an agent finishes. Collect the handoffs; review them on your time. Each entry stays beside the work in your project, ready for the next iteration.

Large inboxes render 50 changes at a time to keep the page responsive. Search and export still cover every matching change; choose **Show more changes** to add the next batch to the list.

If this makes reviewing agent work easier, [give the project a star](https://github.com/jjlmoya/ai-qa-inbox) or share the README with someone building with coding agents. It helps more developers find the project.

<details>
  <summary><strong>On this page · pick your next move</strong></summary>

  [Get started](#get-started) · [Your review loop](#your-review-loop) · [Settings](#make-the-inbox-yours) · [Visual QA](#review-visual-changes-at-a-glance) · [Connect an agent](#connect-your-agent) · [Commands](#commands) · [Requirements & privacy](#requirements-and-privacy) · [Contributing](#contributing-and-releases)
</details>

<table>
  <tr><th colspan="2" align="left">A good handoff feels like a tiny, useful pull request.</th></tr>
  <tr><td><strong>What changed</strong></td><td>“Tighten the profile card layout”</td></tr>
  <tr><td><strong>Where to look</strong></td><td><code>http://localhost:3000/profile/</code></td></tr>
  <tr><td><strong>How to try it</strong></td><td>“Open the profile and check card spacing at desktop and mobile widths.”</td></tr>
  <tr><td><strong>What looks different</strong></td><td>Before and after captures of the same changed area</td></tr>
</table>

<p align="center"><em>Enough context to review. Small enough to keep moving.</em></p>

## Get started

<table>
  <tr><th colspan="2" align="left">⚡ From zero to your first review</th></tr>
  <tr><td><strong>1 · Install</strong></td><td>Run this from your project root.</td></tr>
  <tr><td><strong>2 · Initialize</strong></td><td>Keep the local queue out of Git and install the agent instructions.</td></tr>
  <tr><td><strong>3 · Check</strong></td><td>Catch setup issues and find out how to fix them.</td></tr>
  <tr><td><strong>4 · Open</strong></td><td>Start your local review inbox.</td></tr>
</table>

Requires **Node.js 22.13 or newer**. Run these commands from your project root:

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox doctor
npx ai-qa-inbox serve
```

Open the address printed by `serve` (usually <http://127.0.0.1:4317/>). Leave that terminal running while you review; press **Ctrl+C** there to stop it cleanly. After a package upgrade, restart `serve`; the version badge and browser tab title show which version it loaded.

For scripts or agents that need to act on setup problems, run `npx ai-qa-inbox doctor --previews --json`. Each check includes a stable code and optional recovery step so automation can act without interpreting message text; failures still exit with code 1.

### Teach your agent the handoff

`init` keeps the inbox database out of Git and installs the bundled Agent Skill. Choose the folder your agent discovers:

- **Codex, Gemini CLI, GitHub Copilot, or Cursor:** the default `.agents/skills/` folder is shared by these agents; run `npx ai-qa-inbox init`.
- **Claude Code:** replace the `init` line above with `npx ai-qa-inbox init --agent claude`.
- **Cline:** replace the `init` line above with `npx ai-qa-inbox init --agent cline`.

Then ask your agent to use the skill for this project. For a first run, paste this kickoff:

```text
Use the ai-qa-inbox skill in this project. After each finished change, leave a handoff with the exact preview URL and clear steps I can follow to verify it. For visual frontend changes, capture the same area before and after when possible.
```

The empty Inbox also has **Copy agent setup prompt** with the install and handoff instructions. If clipboard access is blocked, it selects the prompt for manual copying.

Prefer to try the review flow without an agent? Start your app's preview server, then add an entry from a second terminal. Replace the example URL with the actual page you want to review:

```sh
npx ai-qa-inbox add --summary "Try the new profile filter" --url http://localhost:3000/profile/ --details "Filter by role, then confirm every result matches."
```

The command records a link; it does not start your app's preview server. Keep that server running while you review the entry. Include short, actionable test steps; if they are missing, the CLI warns but still saves the handoff.

## Your review loop

### 01 / The agent leaves a trail

Each entry includes a short summary, reachable preview URL, and clear test steps; screenshots and commit references are optional. The Inbox shows when each handoff arrived, so newest-first or oldest-first order has a clear time reference.

For local URLs, `add` checks that the preview responds and warns about a stopped server, redirect, or HTTP error without discarding the entry. For a visual frontend change, it can capture the exact area before and after editing so the inbox shows the difference side by side; responsive changes can include labelled desktop and mobile pairs.

**Keep the preview server running while changes wait for review.** AI QA Inbox records the link but does not manage your app server. If it restarts on another port, use **Edit** and **Check preview** to verify a local URL before saving it, or run `ai-qa-inbox update --commit <sha> --url <new-url>`. External preview hosts cannot be checked automatically. If the server cannot stay running, the test notes should include the exact command to start it again.

### 02 / You review on your time

Search summaries, test notes, viewport labels such as **Desktop** or **Mobile**, commits, and preview URLs to find a change. Each search word can match anywhere in the entry, and accents are ignored. Use `/`, `Ctrl+K`, or `⌘K` to jump to search; press `Escape` to clear it.

If a search hides every entry, clear it from the empty state; if the status view hides everything, open **Settings** to change it. Open a preview, expand **Details** or **Before / after**, and follow the test notes.

**Go deeper without losing your place:** a visible **Compare** button opens a large viewer with **Before**, **After**, and **Reveal** modes. Expand **Change notes & test steps** inside the viewer to read the handoff without closing the comparison. If the entry includes multiple viewport pairs, switch between them in the same viewer.

In Reveal, drag the divider with a mouse or finger to sweep across the matching screenshots; arrow keys move the divider or switch images. Click an inline screenshot to open the viewer directly on that side and viewport.

### 03 / Choose what happens next

Mark a row reviewed, send a note back to the coding agent with **Request changes**, export the current view as a Markdown QA report, or clear reviewed rows. Pending feedback stays with its change, and the agent can read it with `ai-qa-inbox feedback`.

Exported reports redact recognizable tokens and credentials in URL query strings and fragments while preserving ordinary parameters. **Undo delete** restores the latest single-row removal for 30 seconds, including its screenshot and review mark. This also covers a row auto-removed when marked reviewed.

> **Bulk delete is deliberate:** **Clear reviewed** is a separate, permanent action and always asks for confirmation.

## Make the inbox yours

The standalone **Settings** page keeps your review preferences together. Set it up once, then get back to the queue:

- **Default status:** show all changes, only changes to review, or reviewed changes.
- **Default order:** newest first or oldest first.
- **Auto refresh:** turn it off or check every 5 seconds to 5 minutes.
- **New handoff alerts:** opt in to a generic desktop notification when a new change arrives while the Inbox is in the background. Permission is requested only when you enable alerts; notification text never includes summaries or preview URLs. Background checks run at your selected auto-refresh interval; setting refresh to **Off** pauses alerts until refresh is turned back on.
- **Background tab awareness:** while Inbox is in another browser tab, its title shows the number of pending changes and updates when the queue refreshes; returning to Inbox restores the normal title.
- **Single-row behavior:** ask before deleting, delete immediately, or remove a row when you mark it reviewed. Undo restores the latest single-row removal for 30 seconds, including auto-removed rows.
- **Back up settings:** export these review preferences as a JSON file and import them in another browser or local Inbox address. Browser notification permission is not transferred; the imported alert preference still needs permission in that browser. Search text, queue entries, and screenshots are never included.

> **Your queue and your preferences have different homes.** Preferences stay in this browser and sync across open Inbox tabs for the same local address unless you export them. Importing validates the whole backup before applying it. Review marks and queued changes stay in the project and survive reloads and restarts. The Inbox and Settings report when the browser cannot save search or preferences.

**Clear reviewed** is a separate bulk action: it always asks first and permanently removes checked rows. **Reset to defaults** restores the preferences above and clears the saved search.

## Review visual changes at a glance

For a frontend change, the agent can capture the affected component before editing and the same area after editing. AI QA Inbox stores both screenshots locally and shows them together under **Before / after**. Every paired entry gets a **Compare** action, even while its details are collapsed.

| Mode | What it’s for |
| --- | --- |
| **Before / After** | Check either saved capture on its own. |
| **Reveal** | Sweep the divider across the images with a mouse or finger, or use the arrow keys for precise movement. |
| **Diff** | Highlight changed pixels in magenta. Diff is calculated locally for same-size captures; tiny color changes are ignored, and large screenshots are downscaled to keep the viewer responsive. |

When dimensions differ, Diff explains why it cannot align the pixels and Reveal remains available. Zoom Reveal up to 400% to inspect small details; turn on **Pan image** to drag around the zoomed screenshots, then reset the view in one click. Reveal automatically fits the screenshot's proportions to the viewer and reports when the before and after dimensions differ, since that can make alignment less reliable.

> **A faithful comparison starts with a faithful baseline.** The `add` command warns about mismatched PNG, JPEG, or WebP sizes before the reviewer opens the entry. Each side shows its saved capture as-is; if a changed element is visible in **Before**, it is already in the baseline image. When sizes differ, empty margins on the before side stay neutral so the after image does not show through.
>
> Capture the same route, viewport, scroll position, and UI state before and after; inspect the saved baseline before attaching it. A focused crop keeps attention on the changed area. For responsive work, compare up to four labelled viewports in one entry. If a trustworthy baseline is unavailable, send the finished screenshot alone.

```sh
npx ai-qa-inbox add --summary "Tighten the profile card layout" --url http://localhost:3000/profile/ --before-image ./artifacts/profile-before.png --image ./artifacts/profile-after.png --details "Open the profile page and check the card spacing at desktop and mobile widths."
```

Each screenshot must be PNG, JPEG, or WebP and under 3 MB. `--before-image` requires `--image`; if a trustworthy baseline is unavailable, send the finished screenshot alone.

To make captures repeatable, install Playwright in the project and use the optional `capture` command. It can save the whole viewport or just the changed element, and keeps the selected viewport the same between runs:

```sh
npm install --save-dev playwright
npx playwright install chromium
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-before.png --selector '[data-qa="profile-card"]' --viewport 1280x900
# Make the change, then run the same command with profile-after.png as the output.
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-after.png --selector '[data-qa="profile-card"]' --viewport 1280x900
```

Pass `--storage-state ./playwright/.auth/state.json` for an authenticated preview and `--wait-for '[data-qa="profile-ready"]'` when the area needs to finish loading. Keep storage-state files out of version control.

If Google Chrome is already installed, `--browser chrome` uses it without downloading a Playwright browser. `capture` is optional and does not add a dependency to AI QA Inbox. Then attach both files with `--before-image` and `--image`, or create labelled desktop and mobile pairs with `--visuals-file`.

For responsive work, a JSON manifest keeps desktop and mobile captures together. Save paths relative to the manifest file:

```json
{
  "captures": [
    { "label": "Desktop", "before": "artifacts/profile-desktop-before.png", "after": "artifacts/profile-desktop-after.png" },
    { "label": "Mobile", "before": "artifacts/profile-mobile-before.png", "after": "artifacts/profile-mobile-after.png" }
  ]
}
```

```sh
npx ai-qa-inbox add --summary "Improve profile responsiveness" --url http://localhost:3000/profile/ --details "Check card spacing at desktop and mobile widths." --visuals-file ./qa-captures.json
```

## Connect your agent

<p><em>One project. One skill. A better “done.”</em></p>

`init` installs the bundled [Agent Skill](skills/ai-qa-inbox/SKILL.md) into `.agents/skills/ai-qa-inbox/`, shared by Codex and recognized by GitHub Copilot, Gemini CLI, and Cursor. The empty-inbox setup prompt includes the right command for each agent. You can also choose another native project skill folder:

```sh
npx ai-qa-inbox init --agent claude  # .claude/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent copilot # .github/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent cursor  # .cursor/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent cline   # .cline/skills/ai-qa-inbox/
```

Compatible agents can use its concise checklist for preview links, test notes, before/after captures, and continuing after handoff, without waiting for you to finish reviewing earlier entries. If `init` finds an existing skill at that path, it leaves it unchanged. To refresh after upgrading, add `--update-skill` to the same command.

To upgrade the local package and refresh the installed skill, run both commands from the project root:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --update-skill
```

A normal `init` keeps an existing skill unchanged; the explicit flag replaces it with the version shipped in the upgraded package.

## Commands

<p>Need the short version? Start here. The full command reference below has every switch and behavior.</p>

| Command | What it does |
| --- | --- |
| `ai-qa-inbox init [--agent agents\|codex\|gemini\|claude\|copilot\|cursor\|cline] [--update-skill]` | Ignore the local database and install the Agent Skill in the selected agent's project skill folder; replace an existing copy only with `--update-skill` |
| `ai-qa-inbox doctor [--url <local-inbox-url>] [--previews] [--json]` | Check Node.js, SQLite, Git ignore setup, installed Agent Skills in supported project folders, Playwright and its optional Chromium browser, queue integrity, and pending local preview links |
| `ai-qa-inbox feedback [--json]` | Read reviewer notes on pending changes so an agent can address them in the next authorized iteration |
| `ai-qa-inbox add --summary <text> --url <http(s)://…> [--details <text> or --details-file <path>] [--before-image <path> --image <path> or --visuals-file <path>] [--commit <sha> --commit-url <url>] [--json]` | Add a change with optional test notes, screenshot or labelled before/after comparisons for up to four viewports, and clickable commit; `--json` returns the result, entry ID, commit, and structured warnings |
| `ai-qa-inbox update --commit <sha> [--url <url>] [--details <text> or --details-file <path>] [--json]` | Correct an existing entry's preview URL or test notes without replacing screenshots or review state; `--json` returns changed fields, structured warnings, and error codes |
| `ai-qa-inbox capture --url <http(s)://…> --output <file.png> [options]` | Use project-installed Playwright to capture a viewport or CSS-selected element as a PNG |
| `ai-qa-inbox serve [--port <port>]` | Open the local dashboard; if the default port is busy, use the next available one |
| `ai-qa-inbox clear --dry-run` | Count reviewed rows that would be removed |
| `ai-qa-inbox clear` | Remove reviewed rows; pending rows stay |

See the [command reference](docs/commands.md) for all flags and behavior, or [troubleshooting](docs/troubleshooting.md) for setup help.

For quick terminal guidance:

- `npx ai-qa-inbox --help` — see the available commands.
- `npx ai-qa-inbox doctor` — check setup; add `--previews` to check pending local preview links (the output omits query strings).
- `npx ai-qa-inbox feedback` — read reviewer notes.
- `npx ai-qa-inbox add --help`, `npx ai-qa-inbox update --help`, or `npx ai-qa-inbox capture --help` — see command options and setup checks.
- `npx ai-qa-inbox --version` — check the installed version.

For integrations, `add --json`, `update --json`, and `doctor --json` return stable result fields and warning codes with recovery instructions; failed `add` and `update` commands also return structured error codes.

## Requirements and privacy

- Node.js **22.13+**, which provides the built-in `node:sqlite` module.
- Run commands from the project root so the CLI finds the right inbox.
- No account or cloud sync. The dashboard binds to `127.0.0.1` and makes requests only to its local server.
- Queue entries, screenshots, and reviewer feedback stay in `.ai-qa-inbox/queue.sqlite` in the project; review preferences stay in this browser unless you export a settings backup. Backups exclude search text and all queue data.
- No runtime dependencies.

## Contributing and releases

Issues and pull requests are welcome. See [Contributing](CONTRIBUTING.md) for the development and release workflow.

| Change | What runs |
| --- | --- |
| Push to any branch or pull request | CI on Linux, Windows, and macOS with Node.js 22.13 and 24, visual checks, and a packed-package smoke test. |
| Matching `vX.Y.Z` tag or manual release run on `main` | Publish to npm, verify the registry installation, and create the GitHub release. |

CI checks do not publish the package.

[npm package](https://www.npmjs.com/package/ai-qa-inbox) · [GitHub repository](https://github.com/jjlmoya/ai-qa-inbox) · [Releases](https://github.com/jjlmoya/ai-qa-inbox/releases)
