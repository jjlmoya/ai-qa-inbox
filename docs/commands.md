# Command reference

Run commands from the project root. Node.js 22.13 or newer is required.

## `add`

```sh
npx ai-qa-inbox add --summary "What changed" --url http://localhost:3000/page/ [--commit <sha>]
```

| Option | Required | Details |
| --- | --- | --- |
| `--summary` | Yes | Short description shown in the inbox |
| `--url` | Yes | Absolute `http:` or `https:` URL for the running change |
| `--commit` | No | Commit identifier; duplicate identifiers are ignored |

## `serve`

```sh
npx ai-qa-inbox serve [--port 4317]
```

Serves the dashboard on `127.0.0.1`. Choose another port to run multiple project inboxes at once. Refresh the dashboard to load entries added since it was opened.

## `clear`

```sh
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

Both the dashboard’s **Clear reviewed** button and `clear` delete rows whose checkbox is checked. Pending rows remain. Use `--dry-run` to count the rows first.

## Data location

The SQLite database is `.ai-qa-inbox/queue.sqlite` under the current project root. Add `.ai-qa-inbox/` to `.gitignore` if the queue should stay out of version control. Removing the folder removes the local queue.
