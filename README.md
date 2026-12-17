<div align="center">

# AI QA Inbox

**Keep your coding agent moving. QA its changes when you’re ready.**

[![npm version](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![npm downloads](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![license](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![publish](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=publish)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

For people running coding agents in the background. Each finished change lands in a local queue with a summary, a test link, and a review checkbox. Test it when you have time; the agent keeps going.

[![AI QA Inbox dashboard](docs/images/dashboard.png)](https://github.com/jjlmoya/ai-qa-inbox)

</div>

![Demo: agent changes arrive, you review one, then clear reviewed rows](docs/images/demo.gif)

## Try it in a project

Requires **Node.js 22.13 or newer**. From your project root:

```sh
npm install --save-dev ai-qa-inbox
echo .ai-qa-inbox/ >> .gitignore
npx ai-qa-inbox add --summary "Try the new profile filter" --url http://localhost:3000/profile/ --details "Filter by role, then confirm every result matches."
npx ai-qa-inbox serve
```

Open <http://127.0.0.1:4317/>. Open the preview, expand **Details** for test notes, then check the change when you are done. The inbox starts newest-first and refreshes every 30 seconds; you can change the order or interval, and those preferences stay in this browser. Review marks survive reloads and restarts. Add `.ai-qa-inbox/` to `.gitignore`; the queue stays on this machine.

## How it works

1. Your agent finishes a change and records its summary, local test URL, optional test notes, and commit.
2. The inbox links straight to the running change. Expand **Details** for context or test steps, then review it now or later.
3. Check reviewed rows. **Clear reviewed** in the dashboard or `npx ai-qa-inbox clear` removes only those rows.

```sh
npx ai-qa-inbox add --summary "Show a clear count of changes waiting for review" --url http://localhost:4317/ --details "Add a pending change, confirm the count increments, then mark it reviewed and confirm the pending count decreases." --commit a9149a1
npx ai-qa-inbox serve
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

`add` ignores a commit already in the queue, so an agent can safely retry. Use `serve --port 4318` for another project.

## Add the agent skill

The package includes an [Agent Skill](skills/ai-qa-inbox/SKILL.md) with the queue instructions. Copy it into your project so compatible coding agents can find it:

```sh
mkdir -p .agents/skills
cp -R node_modules/ai-qa-inbox/skills/ai-qa-inbox .agents/skills/
```

On Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force .agents/skills | Out-Null
Copy-Item -Recurse node_modules/ai-qa-inbox/skills/ai-qa-inbox .agents/skills/
```

Tell your agent to use `ai-qa-inbox` for the project. After verifying each change, it records an entry and moves on. Leave review marks and cleanup to you.

## Commands

| Command | What it does |
| --- | --- |
| `ai-qa-inbox add --summary <text> --url <http(s)://…> [--details <text>] [--commit <sha>]` | Add a change with optional plain-text notes (up to 1,000 characters) |
| `ai-qa-inbox serve [--port 4317]` | Open the local dashboard |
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
