<div align="center">

# AI QA Inbox

**Keep your coding agent moving. QA its changes when you’re ready.**

[![npm version](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![npm downloads](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![license](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![publish](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=publish)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

For people running coding agents in the background. Each finished change lands in a local queue with a summary, a test link, optional test notes or screenshot, an optional commit link, and a review checkbox. Test it when you have time; the agent keeps going.

[![AI QA Inbox dashboard](docs/images/dashboard.png)](https://github.com/jjlmoya/ai-qa-inbox)

</div>

![Demo: agent changes arrive, you review one, then clear reviewed rows](docs/images/demo.gif)

## Try it in a project

Requires **Node.js 22.13 or newer**. From your project root:

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox add --summary "Try the new profile filter" --url http://localhost:3000/profile/ --details "Filter by role, then confirm every result matches."
npx ai-qa-inbox serve
```

`init` adds `.ai-qa-inbox/` to `.gitignore` and installs the agent skill at `.agents/skills/ai-qa-inbox/`. It keeps an existing skill untouched. Open the address printed by `serve` (usually <http://127.0.0.1:4317/>). Open the preview, expand **Details** for test notes or a screenshot, then check the change when you are done. Screenshots are optional PNG, JPEG, or WebP files up to 3 MB and are stored in the local queue. The inbox starts newest-first, shows all changes, and refreshes every 30 seconds; you can filter by review status, search summaries, notes, commits and URLs with `/` and `Escape`, and change those preferences. Auto-refresh intervals range from 5 seconds to 5 minutes or can be turned off. The last successful update time stays visible, and entries remain on screen if a refresh fails. Preferences stay in this browser. Review marks survive reloads and restarts. The queue stays on this machine.

## How it works

1. Your agent finishes a change and records its summary, local test URL, optional test notes, and commit.
2. The inbox links straight to the running change. Expand **Details** for context or test steps, use **Edit** to correct an entry without losing its review mark or screenshot, then review it now or later. **Export view** downloads the currently filtered and ordered changes as a Markdown QA report.
3. Check reviewed rows. Delete a single row from its **Delete** button; after confirmation, **Undo delete** can restore the last removed row for 30 seconds, including its screenshot and review mark. Undo remains available after a page reload while the window is open. **Clear reviewed** removes reviewed rows together after confirmation. `npx ai-qa-inbox clear` also removes only reviewed rows.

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
