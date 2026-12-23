# Homepage screenshots

Run `npm run screenshots` from the repository root with Playwright Chromium installed.
The screenshot workflow builds a production server on 127.0.0.1:3200. Set
`SCREENSHOT_SKIP_BUILD=1` to reuse the current standalone build or
`SCREENSHOT_BASE_URL` to use an already-running local server.

The browser opens fictional research and portfolio vaults using the GitHub
test double. It drives the actual editor, search, graph, templates, external AI
setup and dashboard. It saves six high-resolution WebP captures in
`public/landing/`. Inspect the charts, selected note and graph before committing.

Never use a personal vault or credentials to generate marketing images.
