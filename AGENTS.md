# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Project

Caedora is a privacy-first personal wiki / "life OS". User markdown notes live in the user's own storage (local folder via the File System Access API, or a GitHub repo via PAT) - **never on our servers**. Argus is the built-in desktop assistant, and `packages/caedora-mcp` exposes vault data to MCP-aware AI assistants.

When proposing features or architecture, default to the no-server-side-data constraint. Anything that requires storing user content on our infrastructure is out of scope.

## Commands

```bash
npm run dev           # Next.js dev server (http://localhost:3000)
npm run build         # Production build
npm run lint          # ESLint (next lint)
npx tsc --noEmit      # Type check (matches CI)
npm run test:e2e      # Production server, API, Chromium, mobile WebKit
npm run test:api      # HTTP contracts only
npm run test:mobile   # Mobile WebKit flows only
npm run test:unit     # caedora-mcp tests and browserless logic tests in tests/unit
npm run test:e2e:ui   # Playwright UI mode
npx playwright test e2e/home.spec.ts          # Run a single spec
npx playwright test -g "name of test"         # Filter by test name
```

CI (`.github/workflows/ci.yml`) runs one job: type check, lint, unit tests, then build and e2e, all inside the official Playwright container (`mcr.microsoft.com/playwright:v1.59.1-noble`) with Chromium and mobile WebKit. Install both locally with `npx playwright install chromium webkit`. Desktop tags reuse this workflow before packaging.

## Architecture

### Provider abstraction (the central pattern)

`lib/types.ts` defines `VaultProvider` - a single interface implemented by:

- `lib/storage/local-provider.ts` (`LocalGitProvider`): wraps a `FileSystemDirectoryHandle` from the File System Access API and uses `isomorphic-git` against an `fs-adapter.ts` shim.
- `lib/storage/github-provider.ts` (`GitHubProvider`): GitHub Contents API; `writesAreCommits === true` so callers skip the explicit `commit()` step.

UI code (`components/vault/*`) only sees `VaultProvider` - it must not branch on `type` except via the existing `writesAreCommits` flag. Add new backends by implementing the interface and wiring them into `lib/storage/index.ts`.

The root layout wraps every page, so nothing it imports (`lib/vault-context.tsx`, `lib/settings-context.tsx`, `lib/storage/idb.ts`) may statically import `lib/storage/index.ts`, a provider or `lib/okf.ts`. Load those with `import()`. Vault dialogs go through `components/vault/lazy-dialogs.tsx` for the same reason.

### Vault state lifecycle

- `lib/vault-context.tsx` owns the singleton provider and `VaultStatus` state machine (`idle | connecting | permission-required | ready | error`). Mounted via `components/vault-provider-wrapper.tsx` inside the root layout.
- Persistence is **IndexedDB only** (`lib/storage/idb.ts`) - `FileSystemDirectoryHandle` for local, PAT/owner/repo for GitHub. Never write tokens to localStorage, cookies, or the server.
- On reload, `createProviderFromPersistedState()` may return `needsPermission: true` for local handles where the browser revoked permission; `requestPermissionAndCreate()` must be invoked from a user gesture (button click) to re-grant.

### Routing

App Router with two main routes:
- `/` - landing + connect dialog
- `/vault` and `/vault/[...path]` - both render `<VaultShell />`. The catch-all is the source of truth for the selected note; `VaultShell` syncs URL and selection and auto-selects the first note when landing on `/vault` bare.

### Editor

TipTap-based rich-text editor in `components/tiptap/`. The editor produces HTML; conversion to/from markdown lives in `lib/markdown.ts` (unified/remark) and persistence is handled by `lib/autosave.ts`. Toolbar buttons are split into one file per mark/node under `components/tiptap/toolbars/`.

### shadcn/ui convention

Components are **hand-coded into `components/ui/`**, not added via the shadcn CLI, because the project is sometimes pushed via the GitHub MCP which can't run the CLI. When adding a new shadcn component, copy the source from the shadcn registry into `components/ui/` directly. `components.json` uses the `default` style with `neutral` base color and Lucide icons.

### Styling

Tailwind CSS v4 (PostCSS plugin, no `tailwind.config.*` - config lives in `app/globals.css` via `@theme`). Dark mode via `next-themes` (`attribute="class"`, system default). Use the `cn()` helper from `@/lib/utils`.

## Testing

- New or changed UI ships with Playwright tests in the same PR. Cover the user flow the change adds or alters (what someone clicks and what they should see), not implementation details. A PR that adds UI without a test is not ready for review.
- Browser tests live in `e2e/*.spec.ts`. Use `createBrowserVault()` and the locators in `e2e/helpers.ts` to start from a fresh browser vault; every test gets its own browser context, so tests must not depend on each other or on run order.
- Prefer role and label locators (`getByRole`, `getByLabel`) and web-first assertions (`await expect(...).toBeVisible()`). Never use `waitForTimeout` or fixed sleeps; wait for a visible outcome such as a URL, a heading or the Saved pill instead. If a control has no accessible name, give it one rather than reaching for CSS selectors.
- Logic that needs no browser (OKF validation, search, markdown, zip and so on) goes in `tests/unit/*.test.ts`, which run in about a second without building the app.
- Before pushing UI work, run `npm run test:e2e` locally. To repeat a single spec while checking for flakiness: `npx playwright test e2e/vault.spec.ts --repeat-each=5`.

## Conventions

- Path alias `@/*` - repo root (see `tsconfig.json`).
- Workspace is configured for `packages/*`, currently including `packages/caedora-mcp`.
- Hosted at the production domain **[caedora.app](https://caedora.app)**; `vercel.json` is intentionally minimal.
