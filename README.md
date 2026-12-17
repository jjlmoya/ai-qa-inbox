<div align="center">

# AI QA Inbox

**Keep your coding agent moving. QA its changes when you’re ready.**

[![npm version](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![npm downloads](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![license](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![publish](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=publish)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

Run coding agents in the background without losing track of what they changed. Each finished task lands in a local inbox with a working preview link, a short test guide, optional screenshot and commit, and a review checkbox. Pick up QA when it fits your day; your agent can keep working while you do.

[![AI QA Inbox dashboard](docs/images/dashboard.png)](https://github.com/jjlmoya/ai-qa-inbox)

</div>

![Demo: agent changes arrive, you review one, then clear reviewed rows](docs/images/demo.gif)

## Get your review inbox running

Requires **Node.js 22.13 or newer**. From your project root:

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox serve
```

`init` keeps the local database out of Git and installs the AI QA Inbox skill for your coding agent. Tell your agent: **“Use the ai-qa-inbox skill in this project. After each finished change, add a working preview URL and short steps I can follow to verify it.”** Open the address printed by `serve` (usually <http://127.0.0.1:4317/>). Finished tasks will appear there while the agent continues with its next task.

Starting from an empty inbox? Use **Copy agent setup prompt** to give your coding agent the exact instructions, then it can add its next finished change automatically.

Open a preview from the inbox, follow its test notes, and mark the change reviewed when you are done. Use search and status filters to find work, or **Export view** to share a Markdown QA report. The standalone **Settings** page lets you choose sort order, auto-refresh, and whether deleting a row asks first or happens immediately; it can also remove rows automatically when you mark them reviewed. Preferences stay in this browser, and review marks and the queue survive reloads and restarts. Everything stays on your machine.

Want to see the flow before connecting an agent? Add a sample change manually:

```sh
npx ai-qa-inbox add --summary "Try the new profile filter" --url http://localhost:3000/profile/ --details "Filter by role, then confirm every result matches."
```

## How it works

1. Your agent finishes a change and records its summary, working test URL, optional verification steps and screenshot, and commit.
2. The inbox links straight to the running change. Expand **Details** for context or test steps, use **Edit** to correct an entry without losing its review mark or screenshot, then review it now or later. **Export view** downloads the currently filtered and ordered changes as a Markdown QA report.
3. Check reviewed rows. Open the standalone **Settings** page to choose confirmation, immediate deletion, or auto-remove on review. **Undo delete** can restore the latest removed row for 30 seconds, including its screenshot and review mark, and remains available after a page reload while the window is open. **Clear reviewed** always asks before removing reviewed rows. `npx ai-qa-inbox clear` also removes only reviewed rows.

```sh
npx ai-qa-inbox add --summary "Show a clear count of changes waiting for review" --url http://localhost:4317/ --details "Add a pending change, confirm the count increments, then mark it reviewed and confirm the pending count decreases." --commit a9149a1
npx ai-qa-inbox serve
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

`add` ignores a commit already in the queue, so an agent can safely retry. When the default port is busy, `serve` tries the next free port and prints its URL. Use `serve --port 4318` for another project, or `serve --port 0` to let the operating system choose one.

## Agent setup

The package includes an [Agent Skill](skills/ai-qa-inbox/SKILL.md) with the queue instructions. `init` copies it into `.agents/skills/ai-qa-inbox/` so compatible coding agents can find it. If that path already contains a skill, `init` leaves it untouched.

```sh
npx ai-qa-inbox init
```

To update an existing copy after upgrading the package, replace its `SKILL.md` with the bundled file. On macOS or Linux:

```sh
cp node_modules/ai-qa-inbox/skills/ai-qa-inbox/SKILL.md .agents/skills/ai-qa-inbox/SKILL.md
```

On Windows PowerShell:

```powershell
Copy-Item -Force node_modules/ai-qa-inbox/skills/ai-qa-inbox/SKILL.md .agents/skills/ai-qa-inbox/SKILL.md
```

Tell your agent to use `ai-qa-inbox` for the project. After verifying each change, it records an entry and moves on. Leave review marks and cleanup to you.

## Commands

| Command | What it does |
| --- | --- |
| `ai-qa-inbox init` | Ignore the local database and install the agent skill without replacing an existing skill |
| `ai-qa-inbox add --summary <text> --url <http(s)://…> [--details <text> or --details-file <path>] [--image <path>] [--commit <sha> --commit-url <url>]` | Add optional notes, a PNG/JPEG/WebP screenshot (up to 3 MB), and a clickable code commit |
| `ai-qa-inbox serve [--port <port>]` | Open the local dashboard; the default moves to the next free port if needed |
| `ai-qa-inbox clear --dry-run` | Count reviewed rows that would be removed |
| `ai-qa-inbox clear` | Remove reviewed rows; pending rows stay |

Full flags, storage details, and troubleshooting: [Command reference](docs/commands.md) · [Troubleshooting](docs/troubleshooting.md).

## Requirements and privacy

- Node.js **22.13+** (uses the built-in `node:sqlite` module).
- Run commands from the same project root.
- Queue database: `.ai-qa-inbox/queue.sqlite`.
- Dashboard binds to `127.0.0.1`; entries stay local to the project.
- No runtime dependencies.

## Contributing and releases

Issues and pull requests are welcome. See [Contributing](CONTRIBUTING.md) for the short development and release workflow. The package is published from GitHub Actions; a `vX.Y.Z` tag must match `package.json`, and the workflow verifies installation from npm before creating the GitHub release.

[npm package](https://www.npmjs.com/package/ai-qa-inbox) · [GitHub repository](https://github.com/jjlmoya/ai-qa-inbox) · [Releases](https://github.com/jjlmoya/ai-qa-inbox/releases)
