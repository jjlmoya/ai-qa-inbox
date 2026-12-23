<div align="center">

# AI QA INBOX

### THE MISSING SCREEN BETWEEN “DONE” AND “APPROVED”

<p><strong>A local inbox for reviewing changes from coding agents.</strong><br>Your agent can finish ten changes while you focus on one. Each handoff keeps its preview, test steps, screenshots, and your feedback together so you can review when you’re ready.</p>

<a href="docs/images/cover-en.svg"><img src="docs/images/cover-en.svg" alt="Done is not reviewed: a coding agent hands over a change receipt with preview link, test steps and before and after evidence; the human chooses to approve or send notes" width="100%"></a>

<p><strong>One local queue. A clear next move on every change.</strong><br><code>PREVIEW</code> · <code>TEST STEPS</code> · <code>SCREENSHOTS</code> · <code>FEEDBACK</code> · <code>REVIEW STATE</code></p>

For developers using Codex, Claude Code, Cursor, Gemini CLI, Google Antigravity, GitHub Copilot, Cline, OpenCode, Roo Code, or Devin Desktop.

[⚡ Get started](#01--get-started)　·　[↻ Follow a handoff](#02--your-review-loop)　·　[◈ Compare visual changes](#04--review-visual-changes-at-a-glance)　·　[🤖 Connect an agent](#05--connect-your-agent)　·　[Leer en español](README.es.md)

[![npm version](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![npm downloads](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![GitHub stars](https://img.shields.io/github/stars/jjlmoya/ai-qa-inbox?style=social)](https://github.com/jjlmoya/ai-qa-inbox/stargazers)
[![license](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![CI checks](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=CI%20checks)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

</div>

<blockquote><strong>One requirement:</strong> Node.js 22.13 or newer for both the demo and your local inbox.</blockquote>

<blockquote><strong>Try the workflow before adding it to your project.</strong> Run a complete sample from any folder. Press <strong>Ctrl+C</strong> to close the demo and remove its temporary queue; your project files stay untouched.</blockquote>

```sh
npx ai-qa-inbox demo
```

<blockquote><strong>Ready to use it in your project?</strong> From your project root, copy this whole first run:</blockquote>

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox doctor
npx ai-qa-inbox serve
```

<p align="center"><a href="#01--get-started"><strong>What each step does ↓</strong></a>　·　<a href="#02--your-review-loop">See the loop first ↗</a></p>

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/dashboard.png"><img src="docs/images/dashboard.png" alt="AI QA Inbox with a live Codex progress update above the review queue, agent-reported checks, before and after screenshots, and reviewer feedback" width="100%"></a>
      <p align="center"><strong>One queue for finished changes</strong><br>See the agent’s latest milestone without creating another review entry.</p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/comparison.png"><img src="docs/images/comparison.png" alt="Visual comparison dialog with Before, After, Reveal, and pixel difference modes" width="100%"></a>
      <p align="center"><strong>See exactly what changed</strong><br>Switch between Before and After, drag Reveal, highlight changed pixels, then mark the handoff reviewed without leaving the viewer.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <p align="center"><a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="AI QA Inbox settings for deletion behavior, inbox order, status, and auto refresh" width="60%"></a></p>
      <p align="center"><strong>Make the review flow yours</strong><br>Set how rows are handled and choose your default inbox view.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <p align="center"><a href="docs/images/first-run.png"><img src="docs/images/first-run.png" alt="Empty Inbox with the expanded no-agent first-run guide and a copyable command to add a test handoff" width="80%"></a></p>
      <p align="center"><strong>Try the loop before connecting an agent</strong><br>Run one copyable command against your app's preview, then return to the Inbox and review it.</p>
    </td>
  </tr>
</table>

<details>
  <summary><strong>See the Inbox on a phone</strong> · Responsive review, without the desktop chrome</summary>
  <p align="center"><a href="docs/images/dashboard-mobile.png"><img src="docs/images/dashboard-mobile.png" alt="AI QA Inbox on a narrow phone screen, with each change title above its review actions and no horizontal scrolling" width="34%"></a></p>
  <p align="center"><em>Tap the image to open it full size.</em></p>
</details>

<p align="center"><strong>Start with the commands. Jump straight to the part you need.</strong><br>This is a product tour, a working setup guide, and a field manual for the whole review loop.</p>

<table>
  <tr>
    <td width="50%" valign="top"><strong>01 → 04 / THE REVIEW DESK</strong><br><a href="#01--get-started">Start here</a> · <a href="#02--your-review-loop">Follow a handoff</a> · <a href="#03--make-the-inbox-yours">Tune Settings</a> · <a href="#04--review-visual-changes-at-a-glance">Compare the pixels</a></td>
    <td width="50%" valign="top"><strong>05 → 08 / THE FIELD GUIDE</strong><br><a href="#05--connect-your-agent">Teach an agent</a> · <a href="#06--commands">Use the CLI</a> · <a href="#07--requirements-and-privacy">Check privacy</a> · <a href="#08--contributing-and-releases">Contribute</a></td>
  </tr>
</table>

<a href="docs/images/change-receipt.svg"><img src="docs/images/change-receipt.svg" alt="A change receipt that keeps the summary, preview link, test steps, before and after evidence, commit, and reviewer feedback together" width="100%"></a>

<p align="center"><strong>One review receipt for every finished change.</strong><br>Pick up the work where the agent left it, with enough context to make a real decision.</p>

<p align="center"><code>01 · THE CHANGE</code> &nbsp; → &nbsp; <code>02 · THE PROOF</code> &nbsp; → &nbsp; <code>03 · YOUR CALL</code></p>

<blockquote><strong>The useful unit is not a “done” message. It’s a change you can actually review.</strong><br>AI QA Inbox gives every handoff a place to land, a trail to follow, and a clear way to reply.</blockquote>

<h2 align="center">A better kind of “done”</h2>

<p align="center"><strong>This is not another task list. It is the review desk between an agent and your judgment.</strong><br>Start with setup, jump to the station you need, or unfold the field notes when you want the full detail.</p>

<p><strong>THE RECEIPT ROUTE</strong><br><code>01 / HAND OFF</code> — Agent leaves the context<br><code>02 / LINE UP</code> — Inbox keeps each change</p>

<p><strong>THE HUMAN CHECK</strong><br><code>03 / VERIFY</code> — You follow real test steps<br><code>04 / DECIDE</code> — Approve or send feedback</p>

<p align="center"><em>Don’t drop what you’re doing every time an agent finishes. Collect the handoffs; review them on your time.</em></p>

<p><strong>WHAT TRAVELS / Context that sticks with the change</strong><br>Every change can carry its exact preview, clear test steps, commit, screenshots, and the note that comes back from review.</p>

<p><strong>WHAT YOU SEE / Visual proof, in focus</strong><br>Open Before or After on its own, sweep Reveal, or inspect a pixel diff. Keep desktop and mobile pairs with the same handoff.</p>

<p><strong>WHAT STAYS YOURS / Your project stays yours</strong><br>Local queue, local screenshots, local browser. No account, hosted inbox, runtime dependencies, or cloud sync.</p>

Large inboxes render 50 changes at a time to keep the page responsive. Search and export still cover every matching change; choose **Show more changes** to add the next batch to the list.

If this makes reviewing agent work easier, [give the project a star](https://github.com/jjlmoya/ai-qa-inbox) or share the README with someone building with coding agents. It helps more developers find the project.

<details>
  <summary><strong>What does a reviewable handoff look like?</strong> · Peek at one</summary>

  <table>
    <tr><td><strong>What changed</strong><br>“Tighten the profile card layout”</td></tr>
    <tr><td><strong>Where to look</strong><br><code>http://localhost:3000/profile/</code></td></tr>
    <tr><td><strong>How to try it</strong><br>“Open the profile and check card spacing at desktop and mobile widths.”</td></tr>
    <tr><td><strong>What looks different</strong><br>Before and after captures of the same changed area</td></tr>
  </table>

  <p align="center"><em>Enough context to review. Small enough to keep moving.</em></p>
</details>

## 01 / Get started

<table>
  <tr><th colspan="2" align="left">⚡ Four commands. Your first review loop.</th></tr>
  <tr><td width="50%"><strong>01 · ADD IT</strong><br>Project dev dependency</td><td width="50%"><strong>02 · TEACH IT</strong><br>Install the agent skill</td></tr>
  <tr><td width="50%"><strong>03 · CHECK IT</strong><br>Find setup issues</td><td width="50%"><strong>04 · OPEN IT</strong><br>Start the local inbox</td></tr>
</table>

Requires **Node.js 22.13 or newer** and a terminal at your project root. The full install block is near the top so you can try it before reading the tour.

<blockquote><strong>Then you’re in.</strong> Open the address printed by <code>serve</code> (usually <a href="http://127.0.0.1:4317/">127.0.0.1:4317</a>). Leave that terminal running while you review; press <strong>Ctrl+C</strong> there to stop it cleanly. After a package upgrade, restart <code>serve</code>; the version badge and browser tab title show which version it loaded.</blockquote>

For scripts or agents auditing the whole review queue, run `npx ai-qa-inbox doctor --previews --json`. It checks every pending local preview, so a stopped server from an older handoff can fail the audit. For one new handoff, `add` checks only that URL and saves it with a structured warning if the preview is unavailable. Each diagnostic includes a stable code and optional recovery step so automation can act without interpreting message text.

<details>
<summary><strong>Teach your agent the handoff</strong> · supported folders, kickoff prompt, and a no-agent demo</summary>

`init` keeps the inbox database out of Git and installs the bundled Agent Skill. The default `.agents/skills/` target is shared by Codex and recognized by Gemini CLI, Google Antigravity, GitHub Copilot, Cursor, OpenCode, and Devin Desktop. Use `--agent antigravity` to name that shared target explicitly. For native skill folders, choose Claude Code, GitHub Copilot, Cursor, Cline, OpenCode, Roo Code, or Devin Desktop:

- **Claude Code:** `npx ai-qa-inbox init --agent claude` installs into `.claude/skills/`.
- **GitHub Copilot:** `npx ai-qa-inbox init --agent copilot` installs into `.github/skills/`.
- **Cursor:** `npx ai-qa-inbox init --agent cursor` installs into `.cursor/skills/`.
- **Cline:** `npx ai-qa-inbox init --agent cline` installs into `.cline/skills/`.
- **OpenCode:** `npx ai-qa-inbox init --agent opencode` installs into `.opencode/skills/`.
- **Roo Code:** `npx ai-qa-inbox init --agent roo` installs into `.roo/skills/`.
- **Devin Desktop (formerly Windsurf):** `npx ai-qa-inbox init --agent devin` installs into `.devin/skills/`.

Then ask your agent to use the skill for this project. For a first run, paste this kickoff:

```text
Use the ai-qa-inbox skill in this project. After each finished change, leave a handoff with the exact preview URL and clear steps I can follow to verify it. For visual frontend changes, capture the same area before and after when possible.
```

**Three ways to get a feel for the workflow:**

- **Explore the Inbox:** Run `npx ai-qa-inbox demo` from any folder. It opens a prefilled sample with a temporary queue; press **Ctrl+C** to remove it.
- **Try it on your app:** In an empty Inbox, expand **Try a handoff without an agent**. Copy its `add` command and replace the preview URL. The handoff appears immediately in connected Inbox tabs. If the live connection drops, the selected refresh interval takes over; choose **Refresh** to check immediately.
- **Connect an agent:** Choose **Copy agent setup prompt** in the empty Inbox. If clipboard access is blocked, the prompt is selected for manual copying.

Prefer to try the review flow without an agent? Start your app's preview server, then add an entry from a second terminal. Replace the example URL with the actual page you want to review:

```sh
npx ai-qa-inbox add --summary "Try the new profile filter" --url http://localhost:3000/profile/ --details "Filter by role and confirm every result matches." --checks-status passed --checks "npm test" --git-context
```

**Preview.** This command records a link; it does not start your app's preview server. Keep that server running while the entry waits for review.

**Automated checks.** `--checks-status` records the result reported by the agent, and `--checks` keeps the exact commands. The Inbox labels this status as agent-reported; it does not execute or verify the commands. Use `--checks-status not-run` when no automated checks ran. Put short, manual review steps in `--details`; if they are missing, the CLI warns and still saves the handoff.

**Git context.** `--git-context` adds the branch, common base commit, changed paths, and tracked line counts to the collapsed details. It includes committed branch changes and local edits. On GitHub, GitLab, and Bitbucket, expanded details link to the committed base-to-`HEAD` comparison; local uncommitted edits stay listed in the Inbox but are not part of that link. If Git cannot identify a branch base, context falls back to worktree changes from `HEAD`. The private `.ai-qa-inbox` queue is excluded, and no source code or diff text is stored. For a hexadecimal `--commit`, a GitHub, GitLab, or Bitbucket `origin` remote supplies the commit link unless you pass `--commit-url` explicitly.

> **Attach the right commit.** Use `--commit` for the committed change represented by this handoff. If you have new uncommitted work at a `HEAD` that already has an inbox row, omit `--commit` and keep `--git-context`; otherwise the retry guard will return the older handoff.

Keep `serve` open while you review: new handoffs appear in the Inbox as soon as the local queue changes, without waiting for the refresh interval. Turning auto refresh off stops periodic polling, but live updates still arrive while the Inbox is open; the selected interval is the fallback if the live connection drops. The Inbox shows when live updates disconnect and reloads the latest queue as soon as they reconnect. While developing AI QA Inbox itself, the dashboard also reloads automatically when `dashboard.html` changes.

</details>

## 02 / Your review loop

<p align="center"><strong>ONE RECEIPT. THREE MOVES.</strong><br><code>01 · CATCH THE HANDOFF</code>　→　<code>02 · PICK UP THE PROOF</code>　→　<code>03 · MAKE THE CALL</code></p>

<a href="docs/images/handoff-map.svg"><img src="docs/images/handoff-map.svg" alt="The handoff loop: an agent leaves a summary, preview link, and test steps; the local inbox keeps them with evidence and feedback; the developer reviews and replies" width="100%"></a>

<p align="center"><strong>The whole loop, in one frame.</strong><br>The agent hands off. The inbox keeps the context. You decide when to review and what should happen next.</p>

### A — The agent leaves a trail

<p align="center"><strong>A finished change should arrive with its own review kit.</strong><br>Not “done”. Here is the route, the proof, and the next step.</p>

<table>
  <tr><th align="left" width="50%">01 / THE CHANGE</th><th align="left" width="50%">02 / THE PROOF</th></tr>
  <tr><td>A short summary, the exact preview URL, and clear test steps.</td><td>Optional screenshots and a commit reference. Visual work can include matching before/after captures plus labelled desktop or mobile pairs.</td></tr>
  <tr><th align="left">03 / THE TIMELINE</th><th align="left">04 / THE FIRST CHECK</th></tr>
  <tr><td>Arrival time stays visible. Choose newest-first or oldest-first order in Settings.</td><td><code>add</code> checks local previews with <code>HEAD</code>, then a one-byte-range <code>GET</code> when needed. It warns about a stopped server, redirect, or HTTP error but saves the handoff either way.</td></tr>
</table>

<details>
  <summary><strong>Keep the preview alive</strong> · what to do when a local link stops working</summary>

  <p><strong>Keep the preview server running while changes wait for review.</strong> AI QA Inbox records the link but does not manage your app server.</p>

  <table>
  <tr><th align="left" width="30%">A local preview needs attention</th><td>Expand the handoff's <strong>Details</strong> for recovery guidance. A restart command stays separate from test notes and can be copied to restart the server; then recheck. If the port or route moved, choose <strong>Update preview URL</strong>, then <strong>Check preview</strong> in the edit form. Add it with <code>--preview-start-command</code>; the Inbox never runs it for you.</td></tr>
    <tr><th align="left">The port changed</th><td>You can also run <code>ai-qa-inbox update --commit &lt;sha&gt; --url &lt;new-url&gt;</code>. To repair a commit link, add <code>--commit-url &lt;url&gt;</code>.</td></tr>
    <tr><th align="left">The host is external</th><td>External preview hosts cannot be checked automatically. If the server cannot stay running, put its exact restart command in the test notes.</td></tr>
  </table>
</details>

<blockquote><strong>BEFORE YOU REVIEW /</strong> Run one queue-wide health check with <code>Check previews</code>.</blockquote>

<table>
  <tr><th align="left" width="25%">READY / ATTENTION / MANUAL</th><td>Each saved result returns after reload with its check time; after one minute it becomes <strong>Recheck</strong>.</td></tr>
  <tr><th align="left">RECHECK ONE</th><td>Select a preview badge to check just that link again; use <strong>Edit</strong> when the port or route has moved.</td></tr>
  <tr><th align="left">ONE-MINUTE CLOCK</th><td>After one minute, the result becomes <strong>Recheck</strong>, so an old check never looks current.</td></tr>
  <tr><th align="left">SAFE BOUNDARY</th><td>External links are skipped; identical local URLs are checked once; the check never edits a handoff.</td></tr>
</table>

<details>
  <summary><strong>While the agent is working</strong> · see progress without adding a review card</summary>

  <p>For longer tasks, an agent can replace its one-line status in the Inbox at each milestone. It appears live above the handoff list, stays out of review counts, and expires after 30 minutes without an update.</p>

```sh
npx --no-install ai-qa-inbox progress --agent Codex --message "Running the mobile checks"
# Update the same status as work moves on; clear it after the final handoff.
npx --no-install ai-qa-inbox progress --agent Codex --clear
```
</details>

### B — You review on your time

#### Find the handoff

<table>
  <tr><th align="left" width="28%">SEARCH THE RECEIPTS</th><td>Search summaries, test notes, branch names, changed file paths, viewport labels like <strong>Desktop</strong> or <strong>Mobile</strong>, commits, and preview URLs. Every word can match anywhere in an entry; accents are ignored.</td></tr>
  <tr><th align="left">JUMP IN / RESET</th><td>Press <strong>/</strong>, <strong>Ctrl+K</strong>, or <strong>⌘K</strong> to focus search. Press <strong>Escape</strong> to clear it.</td></tr>
  <tr><th align="left">NOTHING ON THE DESK?</th><td>Clear a search from the empty state. Change a status view in <strong>Settings</strong>. Then open the preview, expand <strong>Details</strong> or <strong>Before / after</strong>, and follow the test notes.</td></tr>
</table>

#### Open the comparison

The always-visible **Compare** button opens a large viewer with **Before**, **After**, and **Reveal** modes. Expand **Change notes & test steps** inside the viewer to read the handoff without closing the comparison. Mark the change reviewed or reopen it for review from this viewer, too.

<table>
  <tr><th align="left" width="25%">SWITCH VIEWPORT</th><td>Move between desktop and mobile pairs in the same viewer.</td></tr>
  <tr><th align="left">STAY IN SEQUENCE</th><td><strong>Previous visual change</strong> and <strong>Next visual change</strong> follow handoffs visible under the current search, status, and order.</td></tr>
  <tr><th align="left">DRAG / NUDGE</th><td>In Reveal, drag with a mouse or finger. Arrow keys move the divider or switch images.</td></tr>
  <tr><th align="left">OPEN A SIDE</th><td>Click an inline screenshot to open that exact side and viewport.</td></tr>
</table>

### C — Choose what happens next

#### Send the decision back

<table>
  <tr><th align="left" width="25%">KEEP THE DESK CLEAR</th><td>Search and Refresh stay in reach. Export and batch maintenance sit under <strong>Actions</strong>, so less-used controls do not compete with the review list.</td></tr>
  <tr><th align="left" width="25%">YOUR DECISION</th><td>Mark a row reviewed. Open <strong>More actions</strong> for Edit, Request changes, or Delete. Pending feedback stays with the handoff; the agent can read it with <code>ai-qa-inbox feedback</code>.</td></tr>
  <tr><th align="left">YOUR REPORT</th><td>Export the current view as a Markdown QA report. Check results and commands stay labelled as reported by the agent; the Inbox does not run or verify them. With screenshots, <strong>Export bundle</strong> puts the report and visual evidence in a portable ZIP. Relative links still work away from the original Inbox.</td></tr>
  <tr><th align="left">SHARE WITH CARE</th><td>Reports redact recognizable tokens and credentials in URL query strings and fragments while preserving ordinary parameters. Check screenshots for private information; URL redaction does not alter image pixels.</td></tr>
  <tr><th align="left">UNDO / CLEAR</th><td><strong>Undo delete</strong> restores the latest single-row removal for 30 seconds, including its screenshot and review mark. It also covers auto-removal on review. <strong>Clear reviewed</strong> is a separate, permanent bulk action and always asks for confirmation.</td></tr>
</table>

## 03 / Make the inbox yours

<p><strong>Settings is the control room.</strong> It has its own page, away from the review desk, so the Inbox stays focused. Choose how work arrives, how much it interrupts, and what each action does.</p>

<p align="center"><code>QUEUE</code> · <code>PACE</code> · <code>ALERTS</code> · <code>CLEANUP</code> · <code>BACKUP</code></p>

<details>
  <summary><strong>01 / The queue</strong> · Your opening view and order</summary>
  <p>Choose whether Inbox opens on all changes, only changes awaiting review, or reviewed changes. Sort newest first or oldest first.</p>
</details>

<details>
  <summary><strong>02 / The pace</strong> · Auto refresh and alerts</summary>
  <p>Turn auto refresh off or set it from 5 seconds to 5 minutes. It checks visible local previews, then quietly checks them again after their health result is one minute old. Turn auto refresh off to keep preview checks manual. Opt in to a generic desktop notification when a change arrives while Inbox is in the background. Permission is requested only when you enable alerts; notification text never includes summaries or preview URLs.</p>
</details>

<details>
  <summary><strong>03 / The cleanup</strong> · Decide what a click does</summary>
  <p>Ask before deleting, delete immediately, or remove a row when you mark it reviewed. Undo restores the latest single-row removal for 30 seconds, including auto-removed rows.</p>
</details>

<details>
  <summary><strong>04 / The language</strong> · Make the desk feel familiar</summary>
  <p>Choose English, Spanish, or <strong>Auto</strong> to follow your browser. The Inbox, Settings, actions, and comparison controls switch together; summaries, test notes, feedback, and capture labels stay exactly as the agent wrote them.</p>
</details>

<details>
  <summary><strong>Settings, across tabs and browsers</strong> · alert timing, language, backup, and storage</summary>

- Auto refresh checks visible local previews and rechecks them when their last health result is over one minute old. Only loopback URLs are checked; Inbox does not start or control your app's preview server. Setting refresh to **Off** keeps preview checks manual and pauses desktop alerts until refresh is turned back on.
- While Inbox is in another browser tab, its title shows the number of pending changes and updates when the queue refreshes. Returning to Inbox restores the normal title.
- Export review preferences, including the language choice, as a JSON file and import them in another browser or local Inbox address. Browser notification permission is not transferred; the imported alert preference still needs permission in that browser. Search text, queue entries, and screenshots are never included.
- Preferences stay in this browser and sync across open Inbox tabs for the same local address unless exported. Import validates the whole backup before applying it.
- Review marks and queued changes stay in the project and survive reloads and restarts. The Inbox and Settings report when the browser cannot save search or preferences.

</details>

<table>
  <tr><th align="left" width="23%">BULK CLEANUP</th><td><strong>Clear reviewed</strong> is a separate bulk action: it always asks first and permanently removes checked rows.</td></tr>
  <tr><th align="left">START FRESH</th><td><strong>Reset to defaults</strong> restores the preferences above, returns language to Auto, and clears the saved search.</td></tr>
</table>

## 04 / Review visual changes at a glance

<blockquote><strong>A visual handoff is a tiny, repeatable experiment.</strong><br>Same area. Same route. Same viewport. One intentional change in between.</blockquote>

<ol>
  <li><strong>01 · BEFORE</strong> — Capture the area before editing.</li>
  <li><strong>02 · CHANGE</strong> — The agent edits the component.</li>
  <li><strong>03 · AFTER</strong> — Capture that area again.</li>
</ol>

AI QA Inbox stores both screenshots locally and places them under **Before / after**. Every paired entry gets a **Compare** action, even while its details are collapsed. Move to the previous or next visible visual handoff, mark it reviewed, or reopen it for review inside the viewer.

<table>
  <tr><td><strong>BEFORE / AFTER</strong><br>Check either saved capture on its own, scaled to the viewer while keeping its proportions, then mark or reopen the handoff without leaving.</td></tr>
  <tr><td><strong>REVEAL</strong><br>Sweep the divider across the images with a mouse or finger, or use the arrow keys for precise movement.</td></tr>
  <tr><td><strong>DIFF</strong><br>Highlight changed pixels in magenta. Diff is calculated locally for same-size captures; tiny color changes are ignored, and large screenshots are downscaled to keep the viewer responsive.</td></tr>
</table>

<table>
  <tr><th align="left" width="23%">WHEN SIZES DIFFER</th><td>Diff explains why it cannot align the pixels and Reveal remains available.</td></tr>
  <tr><th align="left">ZOOM IN</th><td>Zoom Reveal up to 400% to inspect small details; turn on <strong>Pan image</strong> to drag around the zoomed screenshots, then reset the view in one click.</td></tr>
  <tr><th align="left">KEEP ALIGNMENT IN VIEW</th><td>Reveal automatically fits the screenshot's proportions to the viewer and reports when the before and after dimensions differ, since that can make alignment less reliable.</td></tr>
</table>

<details>
<summary><strong>The Before / After contract</strong> · What makes a comparison faithful</summary>

> **A faithful comparison starts with a faithful baseline.** The `add` command warns about mismatched PNG, JPEG, or WebP sizes before the reviewer opens the entry. Each side shows only its saved capture, fitted to the viewer without stretching; if a changed element is visible in **Before**, it is already in the baseline image. When sizes differ, empty margins on the before side stay neutral so the after image does not show through.
>
> Capture the same route, viewport, scroll position, and UI state before and after; inspect the saved baseline before attaching it. `add` warns with `visual_images_identical` if both files contain the same bytes, so confirm that **Before** predates the edit. A focused crop keeps attention on the changed area. For responsive work, compare up to four labelled viewports in one entry. If a trustworthy baseline is unavailable, send the finished screenshot alone.

</details>

<details>
<summary><strong>Capture setup and responsive examples</strong> · Playwright, selectors, auth, and viewports</summary>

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

Pass `--storage-state ./playwright/.auth/state.json` for an authenticated preview and `--wait-for '[data-qa="profile-ready"]'` when the area needs to finish loading. Use `--mask '[data-volatile]'` with the same selector before and after to cover a clock, blinking cursor, or other irrelevant motion in magenta. Capture stops with a clear error if the mask selector matches nothing; masks deliberately hide pixels from review, so keep important content outside them. Keep storage-state files out of version control.

For a full viewport lower down a long page, use the same `--scroll X,Y` position for both captures instead of `--selector`:

```sh
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-before.png --viewport 1280x900 --scroll 0,640
# Make the change, then use the same route, viewport, and scroll position.
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-after.png --viewport 1280x900 --scroll 0,640
```

If Google Chrome is already installed, `--browser chrome` uses it without downloading a Playwright browser. `capture` is optional and does not add a dependency to AI QA Inbox. Then attach both files with `--before-image` and `--image`, or create labelled desktop and mobile pairs with `--visuals-file`.

For responsive work, keep the same route, selector, viewport, and mask settings in the manifest for both sides. Capture **Before** before editing, **After** when the change is finished, then pass that exact file to `add`:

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
# Make the change; the saved route, selector, viewport, and mask stay the same.
npx --no-install ai-qa-inbox capture --visuals-file ./qa-captures.json --side after
npx ai-qa-inbox add --summary "Improve profile responsiveness" --url http://localhost:3000/profile/ --details "Check card spacing at desktop and mobile widths." --visuals-file ./qa-captures.json
```

Paths in the manifest are relative to that file. Each capture can also set `scroll`, `storageState`, `browser`, or `timeout`; `--url` is a fallback when a capture does not define its own route. Only the selected side is written, and all before/after paths must be unique PNG files. The browser process is reused for the whole set.

</details>

## 05 / Connect your agent

<p align="center"><strong>One small skill. One clear receipt every time an agent finishes.</strong><br><code>INSTALL</code> → <code>HAND OFF</code> → <code>REFRESH</code></p>

<details>
<summary><strong>Choose your agent folder and refresh the skill</strong> · all setup commands</summary>

`init` installs the bundled [Agent Skill](skills/ai-qa-inbox/SKILL.md) into `.agents/skills/ai-qa-inbox/`, shared by Codex and recognized by GitHub Copilot, Gemini CLI, Cursor, and OpenCode. The empty-Inbox prompt tells your agent how to install the skill and choose a native folder without making you scan a list of integrations. You can also choose another native project skill folder:

```sh
npx ai-qa-inbox init --agent claude  # .claude/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent opencode # .opencode/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent copilot # .github/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent cursor  # .cursor/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent cline   # .cline/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent roo     # .roo/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent devin   # .devin/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent antigravity # .agents/skills/ai-qa-inbox/
```

<table>
  <tr><th align="left" width="23%">WHAT IT TEACHES</th><td>A concise checklist for preview links, test notes, before/after captures, and continuing after handoff without waiting for you to finish reviewing earlier entries.</td></tr>
  <tr><th align="left">IF IT ALREADY EXISTS</th><td>If <code>init</code> finds an existing skill at that path, it leaves it unchanged.</td></tr>
  <tr><th align="left">WHEN YOU UPGRADE</th><td>Use <code>--update-skill</code> for the selected folder, or <code>--update-all-skills</code> to refresh every recognized copy across agents in one pass.</td></tr>
</table>

To upgrade the local package and refresh the installed skill, run both commands from the project root:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --update-skill
```

A normal `init` keeps an existing skill unchanged; the explicit flag replaces it with the version shipped in the upgraded package.

For projects with several agent integrations, `npx ai-qa-inbox init --update-all-skills` refreshes every recognized copy in one pass. It replaces local edits inside those skill files, so review customizations first.

</details>

## 06 / Commands

<p>Need the short version? Start here. The full command reference below has every switch and behavior.</p>

<details>
<summary><strong>Full CLI map</strong> · setup, handoff, capture, and maintenance</summary>

<ol>
  <li><strong><code>init</code></strong> — Install the Agent Skill in the selected agent's project skill folder. It leaves the local database alone.<br><code>--agent</code> <code>agents</code> / <code>codex</code> / <code>gemini</code> / <code>antigravity</code> / <code>roo</code> / <code>devin</code> / <code>opencode</code> / <code>claude</code> / <code>copilot</code> / <code>cursor</code> / <code>cline</code> · <code>--update-skill</code> replaces one copy · <code>--update-all-skills</code> refreshes every recognized copy.</li>
  <li><strong><code>doctor</code></strong> — Check Node.js, SQLite, Git ignore setup, installed Agent Skills in supported project folders, Playwright and its optional Chromium browser, queue integrity, and pending local preview links.<br><code>--url &lt;local-inbox-url&gt;</code> · <code>--previews</code> · <code>--json</code></li>
  <li><strong><code>progress</code></strong> — Share or replace a one-line live status in the Inbox without adding a review card; clear it at handoff. Statuses expire after 30 minutes.<br><code>--agent &lt;name&gt;</code> · <code>--message &lt;text&gt;</code> or <code>--clear</code> · <code>--json</code></li>
  <li><strong><code>feedback</code></strong> — Read reviewer notes on pending changes; scope them to one handoff with <code>--commit &lt;sha&gt;</code> when needed.<br><code>--commit &lt;sha&gt;</code> · <code>--json</code></li>
  <li><strong><code>add</code></strong> — Add a change with automated check results reported by the agent (AI QA Inbox does not run or verify them), manual review steps, screenshot or labelled before/after comparisons for up to four viewports, and clickable commit. JSON returns the result, entry ID, commit, and structured warnings.<br><code>--summary &lt;text&gt;</code> · <code>--url &lt;http(s)://…&gt;</code> · <code>--details &lt;text&gt;</code> or <code>--details-file &lt;path&gt;</code> · <code>--checks-status passed|mixed|failed|not-run</code> + <code>--checks</code> or <code>--checks-file</code> · <code>--before-image &lt;path&gt;</code> + <code>--image &lt;path&gt;</code> or <code>--visuals-file &lt;path&gt;</code> · <code>--commit &lt;sha&gt;</code> + <code>--commit-url &lt;url&gt;</code> · <code>--git-context</code> · <code>--json</code></li>
  <li><strong><code>update</code></strong> — Correct an existing entry's preview URL, test notes, or agent-reported automated check result without replacing screenshots or review state; AI QA Inbox does not run or verify the reported commands. JSON returns changed fields, structured warnings, and error codes.<br><code>--commit &lt;sha&gt;</code> · <code>--url &lt;url&gt;</code> · <code>--details &lt;text&gt;</code> or <code>--details-file &lt;path&gt;</code> · <code>--checks-status</code> + <code>--checks</code> or <code>--checks-file</code> · <code>--json</code></li>
  <li><strong><code>capture</code></strong> — Use project-installed Playwright to capture a viewport or CSS-selected element as a PNG; a visuals manifest keeps the same route, selector, viewport, and mask for the before and after runs.<br><code>--url &lt;http(s)://…&gt;</code> · <code>--output &lt;file.png&gt;</code> · <code>--visuals-file &lt;manifest&gt;</code> + <code>--side before|after</code> · <code>--selector &lt;css&gt;</code> · <code>--wait-for &lt;css&gt;</code> · <code>--mask &lt;css&gt;</code> · <code>--viewport &lt;WxH&gt;</code> · <code>--scroll &lt;x,y&gt;</code> · <code>--storage-state &lt;file&gt;</code> · <code>--browser chromium|chrome</code> · <code>--timeout &lt;ms&gt;</code></li>
  <li><strong><code>demo</code></strong> — Explore a prefilled Inbox, sample preview, and before/after comparison in a temporary queue; stop with <code>Ctrl+C</code> to remove it.<br><code>--port &lt;port&gt;</code></li>
  <li><strong><code>serve</code></strong> — Open the local dashboard; if the default port is busy, use the next available one.<br><code>--port &lt;port&gt;</code></li>
  <li><strong><code>clear --dry-run</code></strong> — Count reviewed rows that would be removed.</li>
  <li><strong><code>clear</code></strong> — Remove reviewed rows; pending rows stay.</li>
</ol>

See the [command reference](docs/commands.md) for all flags and behavior, or [troubleshooting](docs/troubleshooting.md) for setup help.

For quick terminal guidance:

- `npx ai-qa-inbox --help` — see the available commands.
- `npx ai-qa-inbox doctor` — check setup; add `--previews` to check pending local preview links (the output omits query strings).
- `npx ai-qa-inbox feedback` — read reviewer notes.
- `npx ai-qa-inbox demo` — explore the Inbox before configuring a project; it leaves the current folder untouched.
- `npx ai-qa-inbox add --help`, `npx ai-qa-inbox update --help`, or `npx ai-qa-inbox capture --help` — see command options and setup checks.
- `npx ai-qa-inbox --version` — check the installed version.

For integrations, `add --json` and `update --json` return the resulting commit URL alongside stable result fields and warning codes with recovery instructions; `doctor --json` returns stable check codes. Failed `add` and `update` commands also return structured error codes.

</details>

## 07 / Requirements and privacy

<table>
  <tr><td><strong>NEEDS</strong><br>Node.js <strong>22.13+</strong>, which provides the built-in <code>node:sqlite</code> module.</td></tr>
  <tr><td><strong>RUNS FROM</strong><br>Use your project root for its inbox; <code>demo</code> works from any folder and keeps its sample queue temporary.</td></tr>
  <tr><td><strong>STAYS LOCAL</strong><br>No account or cloud sync. Dashboard binds to <code>127.0.0.1</code> and requests only its local server.</td></tr>
  <tr><td><strong>YOUR QUEUE</strong><br>Entries, screenshots, and reviewer feedback stay in <code>.ai-qa-inbox/queue.sqlite</code> in your project.</td></tr>
  <tr><td><strong>YOUR BROWSER</strong><br>Review preferences stay in this browser unless exported. Backups exclude search text and all queue data.</td></tr>
</table>

<p align="center"><strong>ZERO runtime dependencies</strong></p>

## 08 / Contributing and releases

Issues and pull requests are welcome. See [Contributing](CONTRIBUTING.md) for the development and release workflow.

<details>
<summary><strong>What the project checks before a release</strong> · CI and publishing</summary>

<ul>
  <li><strong>Pull request into <code>main</code> or push to <code>main</code></strong><br>CI runs on Linux, Windows, and macOS with Node.js 22.13 and 24, visual checks, and a packed-package smoke test. Feature branch pushes do not start a separate CI run.</li>
  <li><strong>Matching <code>vX.Y.Z</code> tag</strong><br>Run CI, publish to npm, verify the registry installation, and create the GitHub release.</li>
  <li><strong>Manual workflow run on <code>main</code></strong><br>Run CI, publish to npm, and verify the registry installation.</li>
</ul>

CI checks do not publish the package.

</details>

[npm package](https://www.npmjs.com/package/ai-qa-inbox) · [GitHub repository](https://github.com/jjlmoya/ai-qa-inbox) · [Releases](https://github.com/jjlmoya/ai-qa-inbox/releases)
