# AI QA Inbox

Keep your coding agent moving. QA its changes when you're ready.

AI QA Inbox is a local QA queue for coding agents working in the background. Each finished change gets a summary, a test URL, and a checkbox for human review.

## Install

Requires Node.js 22.13 or later.

```sh
npm install --save-dev ai-qa-inbox
```

Add `.ai-qa-inbox/` to your project's Git ignore file to keep the queue local. Run all commands from the same project root.

## Record and review changes

```sh
npx ai-qa-inbox add --summary "Center the saga links on mobile" --url http://localhost:4321/sagas/ --commit abc123
npx ai-qa-inbox serve
```

Open the dashboard at <http://127.0.0.1:4317/>. Follow the test link for each change and check it when you're satisfied. Review marks survive reloads and restarts. Refresh the dashboard to load changes the agent added since you opened it.

Use `serve --port 4318` to open a second project's inbox alongside the first.

## Clear reviewed entries

```sh
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

Cleanup removes checked entries. Pending entries stay in the queue.

## Agent skill

Copy [the skill folder](skills/ai-qa-inbox) into your project's `.agents/skills/` directory and tell your coding agent to use it for the project. It is also included in the npm package under `skills/ai-qa-inbox`.

## Publish from GitHub

Add an npm token with publish access as the repository Actions secret
`NPM_TOKEN`. In GitHub, open **Actions**, select **Publish to npm**, and run
the workflow on `main`.

For subsequent releases, update the version in `package.json`, merge the
change, and push a matching tag such as `v0.2.0`. The workflow checks the tag
against the package version and publishes from the GitHub runner.

If npm stages the version, approve it with 2FA in the Staged Packages tab on
npmjs.com. Rerun the same GitHub workflow if its installation check has already
timed out. The workflow verifies a clean npm installation before creating a
GitHub release for a tagged run.
