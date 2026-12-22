# Troubleshooting

Start with `npx ai-qa-inbox doctor` from the project root. It checks the runtime, Git ignore rule, Agent Skill, optional Playwright screenshot setup, and existing queue database without changing files.

## The command says Node is too old or `node:sqlite` is unavailable

Use Node.js 22.13 or newer, then check `node --version` in the same terminal where you run the CLI.

## The dashboard does not open

Run `npx ai-qa-inbox serve` from the project root and open the URL it prints. The default starts at port `4317` and tries higher ports if that one is occupied. If you request an explicit port with `--port` and it is occupied, choose another port or use `--port 0` for an operating-system-selected port. If an Inbox load times out after 15 seconds, the last loaded list stays visible; check that the server is responding, then select **Refresh**.

## The dashboard still looks like an older version

Check the version badge in the top-right of the dashboard or run `npx ai-qa-inbox doctor --url http://127.0.0.1:4317/` to verify which AI QA Inbox version the server loaded. This command exits with an error when the server is unreachable, older, or cannot report its version. An already-running `serve` process keeps the dashboard files it loaded at startup, even after the package is upgraded. Stop that process in its terminal, run `npx ai-qa-inbox serve` again, then refresh the page. The response also includes the running version in the `X-AI-QA-Inbox-Version` header.

## The Before image already shows the changed state

Choose **Before** in the comparison viewer to inspect the saved baseline by itself. The viewer shows each uploaded capture as-is; it does not add pixels from **After** to **Before**. If the changed state is already visible in **Before**, replace the baseline with a capture made before the change. Use the same route, viewport, scroll position, and UI state for both captures. If the original state cannot be reproduced reliably, submit the after screenshot without a before/after pair.

If the CLI reports different screenshot dimensions when adding the pair, check that both files show the same component at the same viewport. The warning is advisory; the pair is still added so intentionally different sizes remain supported.

## A screenshot capture fails

Run `npx ai-qa-inbox doctor` to check whether Playwright and its Chromium browser executable are installed. If either is missing, follow the install steps in the [capture command reference](commands.md#capture). Then check that the preview server is running and that the route in `--url` opens in a browser. Capture errors show the origin and route while omitting query strings and fragments. If navigation times out, check the route or increase `--timeout`. A `--wait-for` selector must match an element that becomes visible; verify the CSS selector and that the page reaches that state.

## My coding agent does not add changes to the inbox

Run `npx ai-qa-inbox init` from the project root, then `npx ai-qa-inbox doctor` to check the installed skill. The default `.agents/skills/ai-qa-inbox/SKILL.md` is shared by Codex and recognized by Gemini CLI, Google Antigravity, GitHub Copilot, Cursor, OpenCode, and Devin Desktop. You can name that shared target with `init --agent codex`, `gemini`, or `antigravity`. For native folders, use `init --agent claude`, `copilot`, `cursor`, `cline`, `opencode`, `roo`, or `devin`. Start a new agent session so it can discover the installed skill, then ask it to use **ai-qa-inbox** after its next finished change. If the file already existed before you installed or upgraded the package, refresh it with the matching agent option and `--update-skill`:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --agent claude --update-skill
```

If the project contains skills for several agents, run `npx ai-qa-inbox init --update-all-skills` to refresh every recognized copy in one pass. The command replaces local edits inside those skill files, so review them first.

If the agent still does not use repository skills, ask it to follow the `add` example in the [command reference](commands.md); an entry needs a summary, a reachable preview URL, and short test notes.

## My coding agent cannot find reviewer feedback

Run `npx ai-qa-inbox feedback` from the same project root used by `serve`. The command lists notes attached to pending changes; feedback on reviewed changes is hidden until a reviewer opens **Edit feedback** in the Inbox and saves the note again. Use `--json` for machine-readable output.

## A change is missing

Run `npx ai-qa-inbox add` from the same project root used by `serve`. Check that `--url` is an absolute HTTP or HTTPS URL and that its local app is running. Select **Refresh** in the dashboard.

## A preview link does not open

The preview server may have stopped after the agent finished. Recover the link without losing the handoff:

1. In the Inbox, select the preview badge on that handoff to check just its URL. If you want to audit every pending local preview, run `npx ai-qa-inbox doctor --previews`; it checks the whole queue, so an older stopped server can also make the command report a failure. Expand **Details** and run the provided start command if available.
2. Before reviewing several changes, choose **Check previews** in the Inbox. It checks visible local links together and adds a ready, attention, or manual-check badge with its check time. Select a badge to recheck just that handoff. If a link needs attention, expand that row's **Details** for recovery steps and use **Update preview URL** if its route or port has moved. After one minute the result becomes **Recheck**. With auto refresh enabled and the Inbox visible, that local link is checked again automatically; with auto refresh off, select the badge to recheck manually. External hosts are skipped; open them yourself to confirm access and authentication.
3. If the preview server moved to another port, use its exact printed URL and run `npx ai-qa-inbox update --commit <sha> --url <new-url>`. This repairs the existing entry and preserves its screenshots and review state. If there is no commit reference, choose **Edit** on the Inbox row instead.
4. If you use `add` to create the handoff, it warns when a local URL is unreachable or returns an HTTP error but keeps the entry. Repeating `add` with the same commit will not replace it; use `update --commit <sha>` after correcting the link. If you have a separate uncommitted handoff at the same `HEAD`, omit `--commit` and keep `--git-context` if useful.

Ask the agent to keep its preview server running while changes wait for QA. If you may need to restart it, ask the agent to pass the exact command with `--preview-start-command "npm run dev -- --host 127.0.0.1"`. This command is stored separately from reviewer notes and appears in the recovery panel when the local preview fails; inspect it before running it. The Inbox never executes commands. Older entries that kept `Preview start command: …` inside their notes are moved into the separate field when the queue opens.

## A review mark disappeared

Review marks are stored in `.ai-qa-inbox/queue.sqlite`. Make sure you are using the same project directory and that the folder has not been removed or replaced.

## A commit was not added twice

When `--commit` matches an existing entry, the retry is ignored to prevent duplicate rows. Use `update --commit <sha>` to correct the existing handoff. For a separate, uncommitted change at that same `HEAD`, omit `--commit` so it receives its own row; `--git-context` can still capture the current branch and worktree.
