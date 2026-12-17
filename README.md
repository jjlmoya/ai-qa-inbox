<div align="center">

# AI QA Inbox

**A local review queue for AI coding agents.**

Let your coding agent keep working while finished changes wait in one place for your QA.

[![npm version](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![npm downloads](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![license](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![publish](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=publish)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/images/dashboard.png"><img src="docs/images/dashboard.png" alt="AI QA Inbox change queue with search, preview links, test notes, and review controls" width="100%"></a>
      <p align="center"><strong>One queue for finished changes</strong><br>Open previews, follow test notes, and track what still needs review.</p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="AI QA Inbox settings for deletion behavior, inbox order, status, and auto refresh" width="100%"></a>
      <p align="center"><strong>Make the review flow yours</strong><br>Set how rows are handled and choose your default inbox view.</p>
    </td>
  </tr>
</table>

</div>

When an AI coding agent finishes a change, AI QA Inbox gives it a place to leave a review handoff: a summary, a link to the running preview, and steps to try. Open the change whenever you're ready, follow the notes, and mark it reviewed. Your agent can keep working while finished changes wait in the local queue.

**Agent finishes a change → inbox entry appears → you open the preview and test notes → you mark it reviewed or export a QA report.**

## Get started

Requires **Node.js 22.13 or newer**. Run these commands from your project root:

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox serve
```

Open the local address printed by `serve` (usually <http://127.0.0.1:4317/>). `init` keeps the inbox database out of Git and installs the bundled Agent Skill, which teaches compatible coding agents how to leave review handoffs in this project.

To try the review flow manually, first start your app's preview server. Then add an entry from a second terminal, replacing the example URL with the actual page you want to review:

```sh
npx ai-qa-inbox add --summary "Try the new profile filter" --url http://localhost:3000/profile/ --details "Filter by role, then confirm every result matches."
```

The command records a link; it does not start your app's preview server. Keep that server running while you review the entry. In your coding agent, ask it to use the **ai-qa-inbox** skill in this project and include short, actionable test steps with every entry. You can also use **Copy agent setup prompt** in an empty inbox to copy ready-to-use instructions.

## Your review loop

1. **The agent records finished work.** Each entry includes a short summary, reachable preview URL, and clear test steps; screenshots and commit references are optional. Ask the agent to keep the preview server running while changes wait for review. AI QA Inbox records the link but does not manage your app server; if the server cannot stay running, the test notes should include the exact command to start it again.
2. **You review when it suits you.** Open the preview, expand **Details**, and follow the test notes. Search the inbox, then set the default status view and order in **Settings**.
3. **You choose what happens next.** Mark a row reviewed, export the current view as a Markdown QA report, or clear reviewed rows. **Undo delete** restores the latest single-row removal for 30 seconds, including its screenshot and review mark. This also covers a row auto-removed when marked reviewed. **Clear reviewed** is a separate, permanent bulk delete and always asks for confirmation.

## Make the inbox yours

The standalone **Settings** page keeps your review preferences together:

- **Default status:** show all changes, only changes to review, or reviewed changes.
- **Default order:** newest first or oldest first.
- **Auto refresh:** turn it off or check every 5 seconds to 5 minutes.
- **Single-row behavior:** ask before deleting, delete immediately, or remove a row when you mark it reviewed. Undo restores the latest single-row removal for 30 seconds, including auto-removed rows.

**Clear reviewed** is a separate bulk action: it always asks first and permanently removes checked rows. **Reset to defaults** restores the preferences above and clears the saved search. Preferences stay in this browser; review marks and queued changes stay in the project and survive reloads and restarts.

## Connect your agent

`init` installs the bundled [Agent Skill](skills/ai-qa-inbox/SKILL.md) into `.agents/skills/ai-qa-inbox/`. Compatible agents can use it to record a change after completing work, without waiting for you to finish reviewing earlier entries. If `init` finds an existing skill at that path, it leaves it unchanged.

To upgrade the local package and refresh the installed skill, run both commands from the project root:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --update-skill
```

A normal `init` keeps an existing skill unchanged; the explicit flag replaces it with the version shipped in the upgraded package.

## Commands

| Command | What it does |
| --- | --- |
| `ai-qa-inbox init [--update-skill]` | Ignore the local database and install the Agent Skill; replace an existing copy only with `--update-skill` |
| `ai-qa-inbox add --summary <text> --url <http(s)://…> [--details <text> or --details-file <path>] [--image <path>] [--commit <sha> --commit-url <url>]` | Add a change with optional test notes, PNG/JPEG/WebP screenshot (up to 3 MB), and clickable commit |
| `ai-qa-inbox serve [--port <port>]` | Open the local dashboard; if the default port is busy, use the next available one |
| `ai-qa-inbox clear --dry-run` | Count reviewed rows that would be removed |
| `ai-qa-inbox clear` | Remove reviewed rows; pending rows stay |

See the [command reference](docs/commands.md) for all flags and behavior, or [troubleshooting](docs/troubleshooting.md) for setup help.
For quick terminal guidance, run `npx ai-qa-inbox --help` or `npx ai-qa-inbox add --help` for the options on a specific command. Check the installed version with `npx ai-qa-inbox --version`.

## Requirements and privacy

- Node.js **22.13+**, which provides the built-in `node:sqlite` module.
- Run commands from the project root so the CLI finds the right inbox.
- No account or cloud sync. The dashboard binds to `127.0.0.1` and makes requests only to its local server.
- Queue entries and screenshots stay in `.ai-qa-inbox/queue.sqlite` in the project; review preferences stay in this browser.
- No runtime dependencies.

## Contributing and releases

Issues and pull requests are welcome. See [Contributing](CONTRIBUTING.md) for the development and release workflow. GitHub Actions publishes the package from a `vX.Y.Z` tag that matches `package.json`, then verifies the npm package before creating a GitHub release.

[npm package](https://www.npmjs.com/package/ai-qa-inbox) · [GitHub repository](https://github.com/jjlmoya/ai-qa-inbox) · [Releases](https://github.com/jjlmoya/ai-qa-inbox/releases)
