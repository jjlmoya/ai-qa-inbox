# Changelog

Notable changes are recorded here. Versions follow the matching npm package and GitHub release.

## Unreleased

## [0.33.0] - 2026-12-23

### Added

- Let agents share one replaceable live progress line per agent without adding review rows; statuses expire after 30 minutes and can be cleared at handoff.

### Improved

- Shorten and localize the empty-Inbox agent setup prompt while preserving the handoff and visual review instructions.
- Show a quiet Inbox notice when live updates disconnect, then load the current queue automatically after they reconnect.
- Make the README's first screen define AI QA Inbox as a local review inbox for coding-agent changes.
- Put the Node.js 22.13 prerequisite before the README demo command in English and Spanish.
- Expire live agent statuses in the open dashboard even if an Inbox refresh fails.
- Refresh the README Inbox screenshots to show live agent progress in English and Spanish.
- Run visual CI from the version-matched Playwright image, avoiding repeated Chromium system dependency installs.
- Keep long agent progress names inside narrow Inbox layouts.

### Reliability

- Give transient local HTTP failures in the Windows server tests a longer bounded retry window, while still stopping immediately if the shared server exits.

## [0.32.0] - 2026-12-23

### Improved

- Capture labelled before/after viewport sets from one manifest so routes, selectors, masks, and dimensions stay aligned across desktop and mobile.
- Localize the copyable first-run handoff command in the Spanish Inbox.
- Refresh English and Spanish README screenshots to show the 0.31.0 review flow.

## [0.31.0] - 2026-12-23

### Improved

- Keep change titles readable on narrow phone screens by placing Compare and More below the title and shortening the search hint.
- Mark check statuses as agent-reported in the Inbox so a reported pass cannot look like an Inbox-verified result.
- Preserve that distinction in exported Markdown reports and bundles.
- Make the agent-reported check provenance explicit in CLI help, the installed skill, and both command references.
- Clarify in the README command map that AI QA Inbox records check results reported by the agent and does not run them.
- Warn when before and after screenshots are byte-identical, with a recovery hint for agents and reviewers.
- Keep live handoffs and reconnect refresh separate from the optional periodic auto-refresh setting.

## [0.30.1] - 2026-12-22

### Fixed

- Stop `capture` with a clear error when a `--mask` selector matches no elements, instead of silently saving an unmasked screenshot.

## [0.30.0] - 2026-12-22

### Added

- Let agents mask volatile screenshot elements with `capture --mask <css>` so visual comparisons can focus on the intended change.

### Improved

- Refresh the English and Spanish README screenshots to show the current v0.30.0 Inbox, Settings, comparison, and first-run flows.

## [0.29.0] - 2026-12-22

### Improved

- Keep Compare and More beside each handoff summary, with preview details following the metadata instead of a vertically centered action row.
- Recheck visible local previews when their health result expires during enabled auto refresh, and schedule the next expiry after each successful check.
- Put the no-setup interactive demo ahead of project installation in both READMEs, so developers can try the review loop before adding a dependency.
- Match the README release tables to the workflow triggers and give the Spanish README the same separate contribution and publishing guide.
- Add `capture --scroll X,Y` for repeatable full-viewport screenshots of the same lower-page section before and after a frontend change.
- Keep Search and Refresh visible while grouping export, bulk cleanup, and preview checks in one accessible Actions menu; return keyboard focus and keep the menu inside narrow viewports.
- Return keyboard focus to the visible row control after Edit, feedback, or delete confirmation closes, including after saving changes.
- Break the English and Spanish README onboarding and handoff notes into scannable blocks while preserving setup, check-reporting, and Git-context details.

## [0.28.0] - 2026-12-22

### Improved

- Store `--preview-start-command` separately from reviewer notes and migrate commands from older note lines automatically; reviewers can copy it from local preview recovery, and the Inbox never runs it.
- Add Spanish command and troubleshooting guides, linked from the Spanish README and checked against the English guide for CLI coverage.

### Reliability

- Avoid a browser-context race after the visual Settings export check; the following navigation already restores the page storage methods.
- Run feature branch CI from the pull request instead of also running a duplicate push matrix; keep checks on pushes to `main` and release tags.
- Retry local preview health checks with a one-byte-range `GET` when a server does not support `HEAD`, avoiding false manual-review warnings.

## [0.27.0] - 2026-12-22

### Added

- Add `npx ai-qa-inbox demo` to explore a prefilled review Inbox, responsive sample preview, and real screenshot comparison without touching the current project.

### Improved

- Refresh the English and Spanish README screenshots to match the current dashboard version and layout.

## [0.26.0] - 2026-12-22

### Improved

- Return a structured recovery hint when a handoff repeats a commit already in the queue, and show agents when to omit `--commit` for separate uncommitted work at the same `HEAD`.
- Align the English agent setup and troubleshooting guides with the supported shared and native skill folders.

## [0.25.0] - 2026-12-22

### Improved

- Add direct GitHub, GitLab, and Bitbucket comparison links to expanded Git context, so reviewers can inspect committed branch changes while local edits remain clearly separate.

### Reliability

- Skip empty expired-undo cleanup writes and ignore temporary SQLite busy/locked errors so the local Inbox server stays available and retries on the next pass.

## [0.24.0] - 2026-12-21

### Improved

- Label the GitHub Actions badge as CI in both READMEs so it reports workflow checks without implying that each passing run publishes an npm release.
- Search Git branch names and changed file paths directly from the Inbox, alongside summaries, notes, commits, and preview URLs.
- Show desktop and mobile dashboard examples in the English and Spanish README so first-time users can see the review flow at phone sizes.
- Keep recovery guidance available for failed local previews after the health result expires, with a shortcut to update the saved preview URL.
- Let agents scope reviewer feedback to one exact commit when a project has several pending handoffs.

## [0.23.1] - 2026-12-21

### Improved

- Align Inbox row actions with the summary and metadata block, removing the empty band below Compare while preserving touch-sized controls on narrow screens.
- Refresh the English and Spanish README screenshots to show the current Inbox, Settings, first-run guide, and visual comparison.

### Reliability

- Report a GitHub `403` from the macOS retry endpoint as a clear warning in the recovery workflow summary. The original CI result remains authoritative and manual reruns are still required when GitHub denies the retry.

## [0.23.0] - 2026-12-21

### Improved

- Make commit references clickable automatically when `add` receives a hexadecimal SHA and a recognized GitHub, GitLab, or Bitbucket `origin` remote. An explicit `--commit-url` still takes priority.
- Let agents repair or clear a saved commit link with `update --commit <sha> --commit-url <url>`.
- Include saved test notes and reported check results in `feedback --json`, so agents can act on reviewer notes with the handoff context.
- Scale Before and After captures to the comparison area while preserving their aspect ratio, so small screenshots remain easy to inspect.

### Reliability

- Recover a CI retry when GitHub cancels an unstarted macOS job without assigning a runner. Retry at most twice only for bot-triggered retry runs where every failed or cancelled job is an unstarted macOS check; preserve manual cancellations and never retry a test that actually ran and failed. Run both supported Node versions in one macOS job on the Intel runner pool to avoid the documented arm64 capacity constraint.

## [0.22.0] - 2026-12-21

### Improved

- Git context now includes committed branch changes relative to the common base, alongside local edits, so a clean worktree after a commit still tells the reviewer which paths changed. Reports show the base-to-HEAD range and exclude the private `.ai-qa-inbox` queue; they store no source code or diff text.

## [0.21.0] - 2026-12-21

### Improved

- New handoffs now reach connected Inbox tabs immediately through a local server event stream instead of waiting for the selected refresh interval. The interval stays available as a fallback and still controls preview health checks and desktop alerts.

## [0.20.2] - 2026-12-21

### Improved

- Auto refresh checks visible local previews and rechecks them when their saved health result expires, so a stopped preview is surfaced while a handoff waits for review. Turning auto refresh off keeps checks manual.
- The Inbox server now answers `HEAD` on its dashboard routes, so its own local preview passes the health check used by agent handoffs.
- The local dashboard reloads itself when `dashboard.html` changes, so an open QA preview picks up UI edits without a manual refresh.
- Inbox actions now sit beside each change summary, with supporting metadata directly below them.
- Keep each row focused on Compare and an accessible More actions control; move Settings to a compact, labelled icon in the header.

## [0.20.1] - 2026-12-21

### Fixed

- Clear a saved local preview result when the handoff's URL changes, so a previous port or route is never shown as the current preview's health.

## [0.20.0] - 2026-12-20

### Improved

- Keep the latest local preview check and its timestamp with each handoff, restore it after reload, and clearly mark it stale after one minute. Queue-wide checks still deduplicate identical URLs, and Undo preserves the result.

## [0.19.0] - 2026-12-20

### Added

- Optional `add --git-context` handoffs show the worktree branch, base commit, changed paths, and tracked line counts without storing source code or diff contents. The same context appears in the collapsed entry details and Markdown exports.
- Recheck a local preview directly from its status badge after a queue-wide check; dead links now have a shorter recovery path without opening Edit.
- Refresh every recognized installed Agent Skill in a project with one `init --update-all-skills` command, avoiding version drift across agent folders.
- The Agent Skill and quick-start examples now ask agents to report the exact automated checks they ran and their outcome separately from manual review steps.
- Add explicit automated check status and command fields to `add` and `update`, with visible Inbox badges and Markdown report output.

## [0.18.1] - 2026-12-20

### Fixed

- Translate the Inbox's dynamic pending, matching, and pagination summary in the Spanish interface.

## [0.18.0] - 2026-12-20

### Improved

- Add a copyable no-agent handoff path to the empty Inbox so first-time users can try the review loop from the app.
- Add a native `init --agent opencode` target and include `.opencode/skills` in `doctor` and the installed-package smoke check.
- Add a native `init --agent roo` target and include `.roo/skills` in `doctor`, first-run setup, and the installed-package smoke check.
- Add a native `init --agent devin` target for Devin Desktop and include `.devin/skills` in `doctor`, first-run setup, and the installed-package smoke check.
- Add an explicit `init --agent antigravity` alias for Google Antigravity's shared `.agents/skills` folder.
- Localize the review desk in English or Spanish, follow the browser language automatically, and keep the chosen language in portable Settings backups.
- Reframe the English and Spanish review loop as a three-stage handoff route, with compact decision tables and expandable preview recovery notes while retaining the complete operating guide.
- Add a Spanish no-agent first-run walkthrough that creates a reviewable handoff from a running app preview.

## [0.17.0] - 2026-12-20

### Added

- Export a filtered QA report with its screenshots in a portable ZIP bundle, using relative evidence links and a 100 MB size limit.

### Improved

- Rework the English and Spanish README tours as a visual review desk and field guide, keeping the full setup and product reference while breaking dense explanations into scannable sections.

## [0.16.1] - 2026-12-20

### Improved

- Put the four-command quick start above the README tour, localize the handoff illustrations, and open the Settings guide as separate, skimmable control panels.

## [0.16.0] - 2026-12-20

### Improved

- Redesign the English and Spanish README covers around the “done is not reviewed” idea, break the review walkthrough into clearer stages, and keep the new illustrations in the npm package.
- Navigate to the previous or next visible visual handoff from the comparison viewer, keep the selected comparison mode, and respect the current Inbox filters and order.
- Mark a visual handoff reviewed or reopen it for review from the comparison viewer, and reshape both READMEs into numbered, easier-to-scan chapters without dropping setup or reference details.
- Refresh the README's Inbox, Settings, and visual comparison screenshots from the current product, including the review action inside the comparison viewer.

## [0.15.1] - 2026-12-20

### Improved

- Add the check time to local preview health badges and change results to **Recheck** after one minute, so a stopped preview is less likely to look ready.
- Give the English and Spanish README a more visual review guide with a custom change receipt illustration and scan-friendly panels, split command and preview recovery guidance into quick-action sections, and clarify the npm listing's review-first value while retaining the full setup detail.

## [0.15.0] - 2026-12-20

### Improved

- Check the local preview links in the visible Inbox together, deduplicate identical URLs, and show a small health badge on each handoff without changing its saved data. External links are skipped and the accessible summary reports the result counts.
- Rebuild the README as a visual product walkthrough with an original handoff illustration, scannable feature panels, and expandable technical guides; bring the Spanish README up to the same depth and refresh the product screenshots.

## [0.14.0] - 2026-12-20

### Improved

- Add opt-in desktop alerts for new handoffs, including privacy-safe notification text, background polling at the chosen refresh interval, cross-tab settings sync, and migration support for older settings backups.

## [0.13.0] - 2026-12-19

### Improved

- Check a local preview URL from the Inbox edit form before saving it, and explain when external URLs are skipped.
- Return a structured `add --json` result so agent integrations can distinguish new handoffs and duplicates, with suggested recovery steps for preview warnings.
- Return structured `doctor --json` diagnostics with stable check codes and suggested recovery steps so agents can act without parsing terminal text.
- Return structured `update --json` results, warnings, and command errors with stable codes, so agents can create, diagnose, and repair handoffs without parsing terminal text.
- Clarify agent-specific skill setup and add a ready-to-use first task prompt to the README quickstart.
- Sharpen the README's product message, add a clear path to key workflows, invite GitHub stars and sharing, and include a Spanish quickstart landing page.

## [0.12.0] - 2026-12-19

### Improved

- Add a local pixel-difference view that highlights changed pixels in magenta for same-size captures, while keeping mismatched captures on the safe Before, After, and Reveal views.
- Show when each handoff arrived, preserve that time in Markdown exports, and use an honest fallback for entries created before timestamp tracking.
- Give keyboard users a visible-on-focus jump to the active Inbox or Settings page.
- Show the pending review count in the Inbox browser tab title while it is in the background, and restore the normal title when the reviewer returns.
- Warn when a handoff has no test steps after `add` or `update`, while still saving it so agents can repair or supplement it later.
- Add `ai-qa-inbox update` to correct a queued entry's preview URL or test notes by commit without replacing screenshots or review state.
- Let reviewers leave notes on a pending change and give coding agents a read-only `feedback` command to pick them up on the next authorized iteration.
- Export and import a validated settings backup to carry review preferences between browsers or local Inbox addresses without including search text or queue data.
- Let `init` install the bundled Agent Skill in shared, Claude Code, GitHub Copilot, Cursor, or Cline project skill folders, with Codex and Gemini CLI aliases for the shared folder; have `doctor` check each supported location.
- Smoke-test every supported `init --agent` target from the packed npm artifact and confirm `doctor` recognizes each installed copy.
- Tailor the empty-inbox setup prompt so agents install the skill in the folder their tool discovers.
- Tell agents to load the newly installed skill in the current session and limit follow-up work to tasks already authorized by the user.
- Reorganize the bundled Agent Skill into clear handoff, preview-check, visual-capture, and setup steps.
- Offer a direct way to clear a search or change the status view when Inbox filters hide every entry.
- Render long inboxes in batches of 50 while keeping search and Markdown export across the complete queue, and announce the loaded and matching counts to screen readers.
- Sync saved order, status, auto-refresh, search, and delete behavior across open Inbox and Settings tabs on the same local address.
- Focus Inbox search with `/`, `Ctrl+K`, or `⌘K`, without intercepting typing or moving focus behind open dialogs.
- Decode screenshot thumbnails asynchronously while keeping them lazy-loaded, so large captures are less likely to stall the Inbox.
- Respect reduced-motion preferences in the loading skeleton.
- Teach agents in the empty-inbox setup prompt to verify a Before capture on its own and attach only a reliable baseline.
- Select the setup prompt text when clipboard access is unavailable so it can be copied with the keyboard or touch.
- Give `capture` actionable navigation and `--wait-for` errors without printing URL query strings or fragments.
- Have `doctor` detect when Playwright is installed but its Chromium browser executable is missing.
- Render Inbox, Settings, and the Before / After / draggable Reveal comparison in Chromium at desktop and mobile widths as part of pull request checks; verify agent text stays inert, touch and keyboard divider control, and Settings save, import, and reset behavior.
- Generate the README's Inbox, Settings, and comparison screenshots from the current dashboard and version with a repeatable browser script.
- Run tests and packed-package smoke checks on pull requests and pushes to `main`; cover Linux, Windows, and macOS with the minimum supported Node.js version and current LTS before publishing.
- Keep npm OIDC permissions on the publishing job only, which runs for release tags or manual dispatches on `main`.
- Smoke-test the packed package before publishing and the registry-installed package afterward, covering `init`, `doctor`, `add`, and `serve` in disposable projects.

### Fixed

- Strip terminal control characters from agent-provided labels, preview summaries, selectors, and CLI errors before displaying them.
- Keep an unknown commit reference out of terminal errors from `update` so untrusted terminal control codes are not echoed.
- Keep change notes and test steps available in the visual comparison viewer without closing it.
- Report when browser storage prevents Settings from saving or clearing preferences.
- Announce when browser storage cannot save the Inbox search, and clear the error after storage recovers.
- Tell reviewers to use **Refresh** after an inbox reload fails, even when automatic refresh is off.
- Announce when a later inbox load recovers after a network failure.
- Point reviewers to the row's **Delete** action when auto-removal after review fails.
- Preserve visible error notices during list updates and clear stale errors after a successful review action.
- Abort inbox loads that do not respond within 15 seconds, preserve the current list, and leave Refresh available.
- Redact recognizable tokens and credentials from preview and commit URLs in exported QA reports.
- Close the local server and release the queue database cleanly when `serve` receives Ctrl+C or SIGTERM.
- Ignore late screenshot loads from a closed or switched comparison view so they cannot show a stale size warning.
- Clarify wildcard, unreachable-route, HTTP-error, and warning-only behavior in `doctor --previews --help`.
- Show the local route in preview diagnostics while keeping URL query strings and fragments out of terminal output.
- Make `doctor --previews` fail for unreachable local previews and most HTTP errors; authentication and unsupported-`HEAD` responses remain warnings.
- Flag wildcard bind addresses that cannot work as reviewer preview URLs.

## [0.11.9] - 2026-12-19

### Improved

- Warn when a local preview fails its lightweight reachability check during `add`, while preserving the entry.
- Add `doctor --previews` to find unreachable local preview links in pending inbox entries.
- Search Inbox changes by their labelled screenshot viewports, including Desktop and Mobile.
- Match each Inbox search word independently across entry fields.

## [0.11.8] - 2026-12-19

### Changed

- `doctor --url` now exits with an error when the requested server is unreachable, outdated, or cannot report its version.

## [0.11.7] - 2026-12-19

### Fixed

- Escape visual comparison labels in exported Markdown reports so agent-provided labels cannot break the report structure.

## [0.11.6] - 2026-12-19

### Added

- `add` warns when a before/after pair has different PNG, JPEG, or WebP dimensions so agents can correct captures before QA.

## [0.11.5] - 2026-12-19

### Changed

- The visual comparison warning now explains that each side shows its saved capture, so pixels in the Before image come from that baseline.
- Updated the Agent Skill and troubleshooting guide to help agents verify the baseline before attaching a comparison.

## [0.11.4] - 2026-12-18

### Changed

- `doctor` now reports whether optional project Playwright is installed for screenshot capture.
- `doctor --url` can compare a loopback inbox server's version with the installed CLI to detect stale previews.

### Fixed

- `doctor` now fails clearly on a corrupt queue database while leaving its bytes untouched.

## [0.11.3] - 2026-12-18

### Added

- A read-only `doctor` command checks Node.js, SQLite, Git ignore setup, the installed Agent Skill, and queue database integrity.
- The dashboard header displays the version loaded by the running server, including on the Settings page.

### Fixed

- Reset the browser's default figure margins on inline before/after screenshots so both thumbnails keep usable width on mobile.

### Documentation

- Refreshed the README screenshots to show the current inbox, Reveal comparison, Settings, and running version.

## [0.11.2] - 2026-12-18

### Fixed

- Reveal fills empty space around a smaller before screenshot with the neutral stage color, preventing after pixels from showing through when screenshot dimensions differ.
- The before/after labels and divider remain visible above the clipped before layer.

## [0.11.1] - 2026-12-18

### Added

- The browser tab title and `X-AI-QA-Inbox-Version` response header identify the version loaded by the running inbox server.
- Troubleshooting now explains that `serve` must be restarted after upgrading the package because it loads the dashboard at startup.

## [0.11.0] - 2026-12-18

### Added

- An optional `capture` command uses Playwright installed in the current project to save viewport or single-element PNGs with a fixed viewport, readiness selector, and optional authentication state.
- The command can use an installed Google Chrome, reports ambiguous selectors clearly, and keeps Playwright out of AI QA Inbox's dependencies.
- The README, command reference, and Agent Skill now explain repeatable before/after captures.

## [0.10.1] - 2026-12-18

### Fixed

- Reveal now layers the clipped before screenshot above the after screenshot, so moving the divider shows both sides of the comparison.

## [0.10.0] - 2026-12-18

### Added

- A visual manifest can attach up to four labelled before/after viewport pairs to one change, with quick viewport switching in the comparison viewer.
- Extra viewport captures survive single-row delete and undo, disappear with permanent reviewed cleanup, and remain stored locally in the project queue.
- The Agent Skill, README, and command reference now show how to submit comparable desktop and mobile captures.

## [0.9.0] - 2026-12-17

### Added

- Reveal can zoom both screenshots together up to 400%, pan the enlarged area, and reset the view. The divider stays fixed while panning and remains keyboard accessible.
- Reveal reports when the before and after screenshot dimensions differ and recommends capturing the same route, viewport, and scroll position.
- The README now explains dimension warnings and the zoom and pan controls.

## [0.8.0] - 2026-12-17

### Added

- The visual comparison viewer can reveal the before screenshot over the after screenshot with a draggable, keyboard-accessible divider.

### Fixed

- The comparison viewer now fully hides the inactive image when switching between single-image and reveal modes.
- The Reveal canvas follows the screenshot's aspect ratio and fits the viewer height more naturally on smaller screens.

## [0.7.0] - 2026-12-17

### Added

- Agents can attach before and after screenshots of the same changed frontend area; the inbox presents a focused, responsive visual comparison and preserves both images through undo.
- Paired screenshots can be opened from a visible row action or either inline image, with instant Before/After switching and arrow-key support in a responsive viewer.
- The Agent Skill and README now explain how to capture comparable visual baselines without inventing a before state.
- Preview and commit URLs are rejected if they contain embedded usernames or passwords, preventing credentials from appearing in the dashboard or exported QA reports.
- `init` now configures `.gitignore` and the Agent Skill without importing SQLite or creating an empty queue; the database is created when an entry is added or the dashboard starts.
- The CLI now provides focused `--help` / `-h` output for each command, including required `add` fields and supported screenshot and notes options.
- `--version` / `-v` prints the installed package version without initializing the local queue.
- The README and command reference now show both steps needed to upgrade the package and refresh its installed Agent Skill.
- Troubleshooting now explains how to verify, refresh, and prompt an agent to use the bundled skill.
- `init --update-skill` refreshes an existing project copy of the bundled Agent Skill after package upgrades while keeping ordinary `init` runs non-destructive.
- Inbox changes now expose their summaries as navigable headings, and each preview link announces which change it opens.
- Inbox order, status filter, and auto-refresh controls now live together on the Settings page, leaving the main inbox focused on search and review actions.
- A dedicated Settings page can choose inbox order, auto-refresh, confirmation, immediate row deletion, or automatic removal when marking a row reviewed; bulk cleanup always keeps its confirmation.
- Settings now resets all browser preferences with one action; the button sits directly below the cards and fills the width on narrow screens.
- The inbox toolbar, refresh state, filters, and change list now share one continuous surface.
- The empty inbox guides first-time setup with a copyable agent prompt and a preview for manual copying.
- The bundled Agent Skill now asks for actionable test steps on every QA entry.
- First-time setup and agent handoffs now explain how to keep preview links available for later QA.

### Fixed

- When a reviewed row leaves a filtered inbox view, keyboard focus now moves to the next visible row or back to Search instead of a hidden Settings control.
- A stale auto-refresh response can no longer overwrite a review, edit, delete, or undo that finished while the request was in flight.

### Changed

- The README now states the no-account, no-cloud privacy model and separates project-local queue data from browser preferences.
- The README now presents Settings choices as a scannable list and distinguishes browser preferences from project-local queue data.
- Removed unused legacy dashboard captures that showed inbox controls before they moved to Settings, along with duplicate screenshot files.
- README product screenshots now sit side by side with captions that explain the Inbox and Settings at a glance.
- Settings and setup docs now distinguish the 30-second undo for single-row removals, including auto-removal on review, from permanent bulk clearing.
- README dashboard and Settings screenshots now link to their full-size images instead of the repository homepage.
- The README now clarifies that AI QA Inbox records preview links but does not manage the app's preview server; agents should keep it running or include its exact restart command.
- The README now shows the clean inbox and standalone Settings page; setup, filtering, and export guidance match the new control locations.
- Reworked the README around a quick setup, a three-step review loop, agent connection, and local privacy; refreshed the dashboard screenshot to match the current interface.
- Improved contrast for secondary text, placeholders, reviewed rows, inline code, and keyboard focus indicators.
- Mobile controls now have 44px touch areas, including the review checkbox, toolbar buttons, search, and selects.
- On very narrow screens, filters now stack to keep select labels readable, and toolbar actions align in a two-column grid.

## [0.6.0] - 2026-12-17

### Added

- Inbox search matches summaries, test notes, commit references, and preview or commit URLs; matching ignores letter accents, combines with the review status filter, and persists in the browser.
- Empty search results explain how to adjust the current view.
- Search can be focused with `/` and cleared with `Escape`; auto-refresh now offers 5-second through 5-minute intervals.
- The dashboard shows the last successful refresh time and keeps loaded entries visible if a later refresh fails.
- Search spans both columns on narrow screens so the field stays easy to use.
- Auto-refresh choices use shorter labels on phones so the selected interval remains readable.
- Row delete actions meet a 44px minimum touch target on mobile.
- Individual rows can be deleted after confirmation; **Clear reviewed** now also confirms before removing rows.
- Inbox entries can be edited in place, preserving review marks and screenshots; URL validation and duplicate commit references are handled inline.
- The edit dialog cannot be dismissed mid-save and shows clear progress while the update is in flight.
- The last individually deleted entry can be restored for 30 seconds, including its review state and screenshot.
- Undo remains available after refreshing the dashboard while the 30-second recovery window is open.
- The dashboard title and header show the current project folder name to distinguish parallel inboxes.
- The CLI enforces the same 500-character summary limit as the dashboard editor.
- Invalid `add` values and `serve` ports are rejected before creating or opening the inbox database.
- The current inbox view can be exported as a Markdown QA report with review status, links, notes, and screenshot availability.
- `npm test` exercises local route authorization, editing, undo availability across reloads, expiry, screenshot/review preservation, reviewed cleanup, and dashboard controls without adding dependencies.

## [0.5.0] - 2026-12-17

### Added

- Optional PNG, JPEG, or WebP screenshots on entries, stored locally and shown inside the expandable details section.
- Screenshot attachments are limited to 3 MB and served from the local dashboard with an allowlisted image type.
- Multiline test instructions can be read from a file with `--details-file` instead of shell-quoted `--details` text.
- Inbox rows can be filtered to all, pending, or reviewed; the view preference persists without deleting any entries.
- Commit IDs can link directly to their remote commit page with `--commit-url`.

## [0.4.0] - 2026-12-17

### Changed

- The default dashboard server automatically tries the next port when `4317` is occupied and prints the URL it selected.
- `serve --port 0` can request an available port from the operating system.

## [0.3.0] - 2026-12-17

### Added

- One-command project setup with `ai-qa-inbox init`, which ignores the local queue and installs the bundled agent skill.
- Safe repeat setup: existing ignore rules are retained, and an existing skill is never overwritten.

## [0.2.0] - 2026-12-17

### Added

- Optional plain-text test notes on inbox entries, shown in a collapsible **Details** section.
- Newest-first or oldest-first sorting and configurable automatic refresh intervals.
- Empty-inbox guidance for the first QA entry.

### Changed

- Inbox preferences persist in the browser, and expanded details survive refreshes when the entry is unchanged.
- Inbox controls have clearer spacing and inset custom chevrons while retaining native select behavior.
- README screenshots now show the current dashboard and a complete review walkthrough.

## [0.1.4] - 2026-12-17

### Fixed

- Cleanup feedback uses singular wording when one reviewed change is removed, including its accessible pending-count label.

## [0.1.3] - 2026-12-17

### Changed

- The dashboard labels the pending count so visitors can see at a glance how many changes still need review.
- npm package description now explains the summary, preview link, and persistent review flow.
- GitHub releases include the matching changelog notes.

## [0.1.2] - 2026-12-17

### Added

- Responsive dashboard with persistent review marks and a reviewed-only **Clear reviewed** action.
- Automatic queue loading when the dashboard opens.
- Agent skill explicitly treats pending reviews as a non-blocking handoff.
- Product screenshot, short review walkthrough, command reference, troubleshooting, and contribution guide.
- npm discovery metadata and OIDC publishing with npm provenance from GitHub Actions.

### Changed

- Dashboard copy is reduced to the queue and review controls.
- Dashboard and CLI cleanup use the same reviewed-row deletion function.

## [0.1.1] - 2026-12-17

Includes the local QA dashboard, persistent review marks, the CLI, and the reusable agent skill.
