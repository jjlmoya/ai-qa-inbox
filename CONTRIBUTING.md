# Contributing

Issues and pull requests are welcome. Keep the tool local-first, dependency-light, and quick to use.

## Development

1. Use Node.js 22.13 or newer.
2. Clone the repository and run `node cli.js --help` from its root.
3. For dashboard changes, run `node cli.js serve --port 4317` and open <http://127.0.0.1:4317/>.
4. Run `npm test` for the HTTP route checks, then verify changed screens with a clean temporary project before opening a pull request.

The CI workflow runs on branch pushes and pull requests. If a pushed branch already has an open pull request, the push checks only detect that PR and leave the full test, visual, and package checks to the pull request event; branches without a PR still receive CI on push. Push and pull-request runs for the same branch share a concurrency group, so the newer event cancels an older run and the pull-request event owns the full checks. Manual workflow-dispatch runs stay separate. CI also renders Inbox, Settings, and the Before, After, and draggable Reveal comparison in Chromium at desktop, mobile, and narrow mobile widths. It checks for horizontal overflow, ensures agent-provided text stays inert, verifies the divider with mouse, touch, and arrow keys, and exercises Settings save, import, export, and reset behavior. To run that visual check locally, install the optional browser tooling with `npm install --no-save --package-lock=false playwright@1.66.1`, install Chromium with `npx playwright install chromium`, then run `npm run test:visual`. The same browser setup can refresh the README images with `npm run docs:screenshots` after changing the interface; review the images before committing them.

Keep changes focused. Use short conventional commit messages in English. Include the command output or a screenshot in pull requests when it helps reviewers verify the change.

## Releases

Update `package.json` and `CHANGELOG.md` to the same version, merge to `main`, and push a matching `vX.Y.Z` tag. Pushes to any branch and pull requests run tests on Linux, Windows, and macOS with Node.js 22.13 and 24, then install and smoke-test the packed tarball in a clean project. Publishing credentials are limited to the publish job, which runs only for a release tag or a manual dispatch on `main`; it verifies the registry installation before creating the GitHub release. Do not publish from a local machine.

Configure npm Trusted Publishing for GitHub Actions with owner `jjlmoya`, repository `ai-qa-inbox`, workflow `publish.yml`, and permission to run `npm publish`. The workflow requests `id-token: write` and uses Node.js 24 for npm's OIDC support; no long-lived npm publish token is needed. Do not add `registry-url` to `setup-node` in the publishing workflow: it writes an empty `_authToken` entry that prevents npm from using OIDC. To recheck the current registry package without publishing, run the **Verify npm installation** workflow.
