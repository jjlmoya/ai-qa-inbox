<div align="center">

# AI QA INBOX

### THE MISSING SCREEN BETWEEN “DONE” AND “APPROVED”

<p><strong>Your coding agent can finish ten changes while you focus on one.</strong><br>AI QA Inbox catches every handoff, keeps the proof beside it, and lets you review when you’re ready.</p>

<a href="docs/images/cover-en.svg"><img src="docs/images/cover-en.svg" alt="Done is not reviewed: a coding agent hands over a change receipt with preview link, test steps and before and after evidence; the human chooses to approve or send notes" width="100%"></a>

<p><strong>One local queue. A clear next move on every change.</strong><br><code>PREVIEW</code> · <code>TEST STEPS</code> · <code>SCREENSHOTS</code> · <code>FEEDBACK</code> · <code>REVIEW STATE</code></p>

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

<a href="docs/images/change-receipt.svg"><img src="docs/images/change-receipt.svg" alt="A change receipt that keeps the summary, preview link, test steps, before and after evidence, commit, and reviewer feedback together" width="100%"></a>

<p align="center"><strong>One review receipt for every finished change.</strong><br>Pick up the work where the agent left it, with enough context to make a real decision.</p>

<h2 align="center">A better kind of “done”</h2>

<table>
  <tr>
    <td align="center" width="25%"><strong>01 / HAND OFF</strong><br>Agent leaves the context</td>
    <td align="center" width="25%"><strong>02 / LINE UP</strong><br>Inbox keeps each change</td>
    <td align="center" width="25%"><strong>03 / VERIFY</strong><br>You follow real test steps</td>
    <td align="center" width="25%"><strong>04 / KEEP THE LOOP</strong><br>Approve or send feedback</td>
  </tr>
</table>

<p align="center"><em>Don’t drop what you’re doing every time an agent finishes. Collect the handoffs; review them on your time.</em></p>

<table>
  <tr>
    <td width="33%" valign="top"><strong>🧭 Context that travels</strong><br>Every change can carry its exact preview, clear test steps, commit, screenshots, and the note that comes back from review.</td>
    <td width="33%" valign="top"><strong>🪟 Visual proof, in focus</strong><br>Open Before or After on its own, sweep Reveal, or inspect a pixel diff. Keep desktop and mobile pairs with the same handoff.</td>
    <td width="33%" valign="top"><strong>🔒 Your project stays yours</strong><br>Local queue, local screenshots, local browser. No account, hosted inbox, runtime dependencies, or cloud sync.</td>
  </tr>
</table>

Large inboxes render 50 changes at a time to keep the page responsive. Search and export still cover every matching change; choose **Show more changes** to add the next batch to the list.

If this makes reviewing agent work easier, [give the project a star](https://github.com/jjlmoya/ai-qa-inbox) or share the README with someone building with coding agents. It helps more developers find the project.

<details>
  <summary><strong>On this page · pick your next move</strong></summary>

  [Get started](#get-started) · [Your review loop](#your-review-loop) · [Settings](#make-the-inbox-yours) · [Visual QA](#review-visual-changes-at-a-glance) · [Connect an agent](#connect-your-agent) · [Commands](#commands) · [Requirements & privacy](#requirements-and-privacy) · [Contributing](#contributing-and-releases)
</details>

<details>
  <summary><strong>What does a reviewable handoff look like?</strong> · Peek at one</summary>

  <table>
    <tr><th align="left">The reviewer needs</th><th align="left">A useful handoff says</th></tr>
    <tr><td><strong>What changed</strong></td><td>“Tighten the profile card layout”</td></tr>
    <tr><td><strong>Where to look</strong></td><td><code>http://localhost:3000/profile/</code></td></tr>
    <tr><td><strong>How to try it</strong></td><td>“Open the profile and check card spacing at desktop and mobile widths.”</td></tr>
    <tr><td><strong>What looks different</strong></td><td>Before and after captures of the same changed area</td></tr>
  </table>

  <p align="center"><em>Enough context to review. Small enough to keep moving.</em></p>
</details>

## Get started

<table>
  <tr><th colspan="4" align="left">⚡ Four commands. Your first review loop.</th></tr>
  <tr><td align="center"><strong>01 · ADD IT</strong><br>Project dev dependency</td><td align="center"><strong>02 · TEACH IT</strong><br>Install the agent skill</td><td align="center"><strong>03 · CHECK IT</strong><br>Find setup issues</td><td align="center"><strong>04 · OPEN IT</strong><br>Start the local inbox</td></tr>
</table>

Requires **Node.js 22.13 or newer**. Run these commands from your project root:

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox doctor
npx ai-qa-inbox serve
```

<blockquote><strong>Then you’re in.</strong> Open the address printed by <code>serve</code> (usually <a href="http://127.0.0.1:4317/">127.0.0.1:4317</a>). Leave that terminal running while you review; press <strong>Ctrl+C</strong> there to stop it cleanly. After a package upgrade, restart <code>serve</code>; the version badge and browser tab title show which version it loaded.</blockquote>

For scripts or agents that need to act on setup problems, run `npx ai-qa-inbox doctor --previews --json`. Each check includes a stable code and optional recovery step so automation can act without interpreting message text; failures still exit with code 1.

<details>
<summary><strong>Teach your agent the handoff</strong> · supported folders, kickoff prompt, and a no-agent demo</summary>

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

</details>

## Your review loop

<p align="center"><strong>Three moves. No archaeology.</strong><br>Catch the handoff → pick up the proof → make the call.</p>

### 01 / The agent leaves a trail

Each entry is a small review packet, not a vague “done” message:

<table>
  <tr><td align="center"><strong>THE CHANGE</strong></td><td>Short summary, exact preview URL, clear test steps.</td></tr>
  <tr><td align="center"><strong>THE PROOF</strong></td><td>Optional screenshots and commit reference; visual work can include matching before/after captures and labelled desktop or mobile pairs.</td></tr>
  <tr><td align="center"><strong>THE TIMELINE</strong></td><td>Arrival time stays visible. Choose newest-first or oldest-first order in Settings.</td></tr>
</table>

<table>
  <tr><th align="left" width="23%">THE HANDOFF</th><td><strong>Local preview check:</strong> <code>add</code> warns about a stopped server, redirect, or HTTP error without discarding the entry.<br><br><strong>Visual proof:</strong> capture the exact area before and after editing; responsive changes can carry labelled desktop and mobile pairs.</td></tr>
  <tr><th align="left">KEEP THE PREVIEW ALIVE</th><td><strong>Keep the preview server running while changes wait for review.</strong> AI QA Inbox records the link but does not manage your app server.<br><br>If it restarts on another port, use <strong>Edit</strong> and <strong>Check preview</strong> to verify a local URL before saving it, or run <code>ai-qa-inbox update --commit &lt;sha&gt; --url &lt;new-url&gt;</code>.<br><br>External preview hosts cannot be checked automatically. If the server cannot stay running, put its exact restart command in the test notes.</td></tr>
  <tr><th align="left">CHECK THE QUEUE</th><td>Choose <strong>Check previews</strong> before a review session to check local URLs in the visible queue together.<br><br>Each result gets a ready, attention, or manual-check badge with its check time. After one minute it changes to <strong>Recheck</strong>, so an old result never looks current.<br><br>External links are skipped; identical local URLs are checked once; the check never edits a handoff.</td></tr>
</table>

### 02 / You review on your time

<table>
  <tr><th align="left" width="23%">FIND A CHANGE</th><td>Search summaries, test notes, viewport labels such as <strong>Desktop</strong> or <strong>Mobile</strong>, commits, and preview URLs.<br><br>Each word can match anywhere in an entry; accents are ignored. Use <code>/</code>, <code>Ctrl+K</code>, or <code>⌘K</code> to jump to search; <code>Escape</code> clears it.</td></tr>
  <tr><th align="left">GET UNSTUCK</th><td>Search hid everything? Clear it from the empty state.<br><br>Status view hid everything? Open <strong>Settings</strong> to change it.<br><br>Ready to review? Open the preview, expand <strong>Details</strong> or <strong>Before / after</strong>, and follow the test notes.</td></tr>
  <tr><th align="left">OPEN THE COMPARISON</th><td>The always-visible <strong>Compare</strong> button opens a large viewer with <strong>Before</strong>, <strong>After</strong>, and <strong>Reveal</strong> modes. Expand <strong>Change notes &amp; test steps</strong> inside the viewer to read the handoff without closing the comparison.<br><br>With multiple viewport pairs, switch between them in the same viewer. Use <strong>Previous visual change</strong> and <strong>Next visual change</strong> to review the next paired handoff without returning to the list; navigation follows the current search, status, and order.</td></tr>
  <tr><th align="left">MOVE THE DIVIDER</th><td>In Reveal, drag with a mouse or finger across matching screenshots. Arrow keys move the divider or switch images.<br><br>Click an inline screenshot to open the viewer directly on that side and viewport.</td></tr>
</table>

### 03 / Choose what happens next

<table>
  <tr><th align="left" width="23%">APPROVE OR REPLY</th><td>Mark a row reviewed, send a note back to the coding agent with <strong>Request changes</strong>, export the current view as a Markdown QA report, or clear reviewed rows. Pending feedback stays with its change, and the agent can read it with <code>ai-qa-inbox feedback</code>.</td></tr>
  <tr><th align="left">UNDO IS THERE</th><td>Exported reports redact recognizable tokens and credentials in URL query strings and fragments while preserving ordinary parameters. <strong>Undo delete</strong> restores the latest single-row removal for 30 seconds, including its screenshot and review mark. This also covers a row auto-removed when marked reviewed.</td></tr>
  <tr><th align="left">CLEAR WITH INTENT</th><td><strong>Bulk delete is deliberate:</strong> <strong>Clear reviewed</strong> is a separate, permanent action and always asks for confirmation.</td></tr>
</table>

## Make the inbox yours

The standalone **Settings** page keeps your review preferences together. Set it up once, then get back to the queue:

<table>
  <tr><td><strong>THE QUEUE</strong><br>What you see · how it arrives</td><td><strong>THE LOOP</strong><br>When it checks · how it alerts</td><td><strong>THE CLEANUP</strong><br>What a click does · what can be restored</td></tr>
  <tr><td>Default status: all changes, only changes to review, or reviewed changes.<br><br>Default order: newest first or oldest first.</td><td>Auto refresh: off or every 5 seconds to 5 minutes.<br><br>New handoff alerts: opt in to a generic desktop notification when a new change arrives while Inbox is in the background. Permission is requested only when you enable alerts. Notification text never includes summaries or preview URLs.</td><td>Single-row behavior: ask before deleting, delete immediately, or remove a row when you mark it reviewed. Undo restores the latest single-row removal for 30 seconds, including auto-removed rows.</td></tr>
</table>

<details>
  <summary><strong>Settings, across tabs and browsers</strong> · alert timing, backup, and storage</summary>

- Background checks for alerts use your selected auto-refresh interval. Setting refresh to **Off** pauses alerts until refresh is turned back on.
- While Inbox is in another browser tab, its title shows the number of pending changes and updates when the queue refreshes. Returning to Inbox restores the normal title.
- Export review preferences as a JSON file and import them in another browser or local Inbox address. Browser notification permission is not transferred; the imported alert preference still needs permission in that browser. Search text, queue entries, and screenshots are never included.
- Preferences stay in this browser and sync across open Inbox tabs for the same local address unless exported. Import validates the whole backup before applying it.
- Review marks and queued changes stay in the project and survive reloads and restarts. The Inbox and Settings report when the browser cannot save search or preferences.

</details>

<table>
  <tr><th align="left" width="23%">BULK CLEANUP</th><td><strong>Clear reviewed</strong> is a separate bulk action: it always asks first and permanently removes checked rows.</td></tr>
  <tr><th align="left">START FRESH</th><td><strong>Reset to defaults</strong> restores the preferences above and clears the saved search.</td></tr>
</table>

## Review visual changes at a glance

<table>
  <tr><th colspan="3" align="left">A visual handoff is a tiny, repeatable experiment.</th></tr>
  <tr><td align="center"><strong>BEFORE</strong><br>The same area before the change</td><td align="center"><strong>CHANGE</strong><br>Agent edits the component</td><td align="center"><strong>AFTER</strong><br>Same route, state, and viewport</td></tr>
  <tr><td colspan="3">The agent can capture the affected component before editing and the same area after editing. AI QA Inbox stores both screenshots locally and shows them together under <strong>Before / after</strong>. Every paired entry gets a <strong>Compare</strong> action, even while its details are collapsed. Inside the viewer, move to the previous or next visible visual handoff and keep the comparison open while you review.</td></tr>
</table>

| Mode | What it’s for |
| --- | --- |
| **Before / After** | Check either saved capture on its own. |
| **Reveal** | Sweep the divider across the images with a mouse or finger, or use the arrow keys for precise movement. |
| **Diff** | Highlight changed pixels in magenta. Diff is calculated locally for same-size captures; tiny color changes are ignored, and large screenshots are downscaled to keep the viewer responsive. |

<table>
  <tr><th align="left" width="23%">WHEN SIZES DIFFER</th><td>Diff explains why it cannot align the pixels and Reveal remains available.</td></tr>
  <tr><th align="left">ZOOM IN</th><td>Zoom Reveal up to 400% to inspect small details; turn on <strong>Pan image</strong> to drag around the zoomed screenshots, then reset the view in one click.</td></tr>
  <tr><th align="left">KEEP ALIGNMENT IN VIEW</th><td>Reveal automatically fits the screenshot's proportions to the viewer and reports when the before and after dimensions differ, since that can make alignment less reliable.</td></tr>
</table>

<details>
<summary><strong>Capture setup and responsive examples</strong> · Playwright, selectors, auth, and viewports</summary>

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

</details>

## Connect your agent

<p><em>One project. One skill. A better “done.”</em></p>

<details>
<summary><strong>Choose your agent folder and refresh the skill</strong> · all setup commands</summary>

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

</details>

## Commands

<p>Need the short version? Start here. The full command reference below has every switch and behavior.</p>

<details>
<summary><strong>Full CLI map</strong> · setup, handoff, capture, and maintenance</summary>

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

</details>

## Requirements and privacy

<table>
  <tr><td><strong>NEEDS</strong><br>Node.js <strong>22.13+</strong>, which provides the built-in <code>node:sqlite</code> module.</td><td><strong>RUNS FROM</strong><br>Your project root, so the CLI finds the right inbox.</td><td><strong>STAYS LOCAL</strong><br>No account or cloud sync. Dashboard binds to <code>127.0.0.1</code> and requests only its local server.</td></tr>
  <tr><td colspan="2"><strong>YOUR QUEUE</strong><br>Entries, screenshots, and reviewer feedback stay in <code>.ai-qa-inbox/queue.sqlite</code> in your project.</td><td><strong>YOUR BROWSER</strong><br>Review preferences stay in this browser unless exported. Backups exclude search text and all queue data.</td></tr>
  <tr><td colspan="3" align="center"><strong>ZERO runtime dependencies</strong></td></tr>
</table>

## Contributing and releases

Issues and pull requests are welcome. See [Contributing](CONTRIBUTING.md) for the development and release workflow.

<details>
<summary><strong>What the project checks before a release</strong> · CI and publishing</summary>

| Change | What runs |
| --- | --- |
| Push to any branch or pull request | CI on Linux, Windows, and macOS with Node.js 22.13 and 24, visual checks, and a packed-package smoke test. |
| Matching `vX.Y.Z` tag or manual release run on `main` | Publish to npm, verify the registry installation, and create the GitHub release. |

CI checks do not publish the package.

</details>

[npm package](https://www.npmjs.com/package/ai-qa-inbox) · [GitHub repository](https://github.com/jjlmoya/ai-qa-inbox) · [Releases](https://github.com/jjlmoya/ai-qa-inbox/releases)
