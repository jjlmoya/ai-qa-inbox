# Command reference

Run commands from the project root. Node.js 22.13 or newer is required.

## `init`

```sh
npx ai-qa-inbox init
```

Adds `.ai-qa-inbox/` to the project’s `.gitignore` and installs the bundled agent skill at `.agents/skills/ai-qa-inbox/SKILL.md`. Existing ignore rules and skills are left in place. Safe to run again.

## `add`

```sh
npx ai-qa-inbox add --summary "What changed" --url http://localhost:3000/page/ [--details "What to check" | --details-file ./qa/steps.md] [--image ./artifacts/screenshot.png] [--commit <sha> --commit-url https://github.com/org/project/commit/<sha>]
```

| Option | Required | Details |
| --- | --- | --- |
| `--summary` | Yes | Short description shown in the inbox |
| `--url` | Yes | Absolute `http:` or `https:` URL for the running change |
| `--details` | No | Plain-text description or test steps (up to 1,000 characters), shown in a collapsed disclosure |
| `--details-file` | No | Read up to 1,000 characters of plain-text notes from a project file; use instead of `--details` for multiline instructions |
| `--image` | No | PNG, JPEG, or WebP screenshot (up to 3 MB), copied into the local queue and shown in the disclosure |
| `--commit` | No | Commit identifier; duplicate identifiers are ignored |
| `--commit-url` | No | Absolute HTTP or HTTPS link to the commit page; requires `--commit` and makes the ID clickable |

## `serve`

```sh
npx ai-qa-inbox serve [--port <port>]
```

Serves the dashboard on `127.0.0.1`. The default port is `4317`; if it is occupied, the command tries higher ports until it finds one and prints the URL. An explicit port stays exact and reports an error if it is occupied. Use `--port 0` to let the operating system choose an available port. Choose another explicit port to run multiple project inboxes at once. Entries appear newest-first and show all review states by default. Change the order, status filter, and auto-refresh interval in the dashboard; auto-refresh defaults to 30 seconds and can be turned off. These preferences are saved in the current browser.

## `clear`

```sh
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

Both the dashboard’s **Clear reviewed** button and `clear` delete rows whose checkbox is checked. Pending rows remain. Use `--dry-run` to count the rows first.

## Data location

The SQLite database is `.ai-qa-inbox/queue.sqlite` under the current project root. Add `.ai-qa-inbox/` to `.gitignore` if the queue should stay out of version control. Removing the folder removes the local queue.
