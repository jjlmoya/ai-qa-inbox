# Troubleshooting

## The command says Node is too old or `node:sqlite` is unavailable

Use Node.js 22.13 or newer, then check `node --version` in the same terminal where you run the CLI.

## The dashboard does not open

Run `npx ai-qa-inbox serve` from the project root and open <http://127.0.0.1:4317/>. If the port is occupied, choose another one with `--port`, then use that port in the URL.

## A change is missing

Run `npx ai-qa-inbox add` from the same project root used by `serve`. Check that `--url` is an absolute HTTP or HTTPS URL and that its local app is running. Select **Refresh** in the dashboard.

## A review mark disappeared

Review marks are stored in `.ai-qa-inbox/queue.sqlite`. Make sure you are using the same project directory and that the folder has not been removed or replaced.

## A commit was not added twice

When `--commit` matches an existing entry, the retry is ignored to prevent duplicate rows. Use a new commit identifier for a different change.
