# Troubleshooting

## The command says Node is too old or `node:sqlite` is unavailable

Use Node.js 22.13 or newer, then check `node --version` in the same terminal where you run the CLI.

## The dashboard does not open

Run `npx ai-qa-inbox serve` from the project root and open the URL it prints. The default starts at port `4317` and tries higher ports if that one is occupied. If you request an explicit port with `--port` and it is occupied, choose another port or use `--port 0` for an operating-system-selected port.

## A change is missing

Run `npx ai-qa-inbox add` from the same project root used by `serve`. Check that `--url` is an absolute HTTP or HTTPS URL and that its local app is running. Select **Refresh** in the dashboard.

## A preview link does not open

The preview server may have stopped after the agent finished. Expand **Details** and run the provided start command, if available. Ask the agent to keep its preview server running for QA or add the exact command and URL to the entry.

## A review mark disappeared

Review marks are stored in `.ai-qa-inbox/queue.sqlite`. Make sure you are using the same project directory and that the folder has not been removed or replaced.

## A commit was not added twice

When `--commit` matches an existing entry, the retry is ignored to prevent duplicate rows. Use a new commit identifier for a different change.
