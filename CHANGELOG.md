# Changelog

All notable Caedora release changes should be recorded here before tagging.

## [Unreleased]

- Fixed the glow behind the homepage product tour ending in hard vertical edges on ultrawide screens.
- Redrew the 3D logo: a smoother porcelain head with proper ears, studio reflections, soft shadows and eyelids that close when it blinks. The still logo in the web app and the link preview image are now drawn from the same model.
- The homepage now arrives as finished HTML instead of waiting for its scripts, has a menu on phones, and shows product screenshots that match the theme and the screen size.
- Phones no longer show a status bar along the bottom. A tick at the top right shows whether the note is saved, and tapping it opens the file, branch, length, OKF check and link map in a sheet.
- Refreshed how the app looks. Notes use the app font with smaller, clearer headings, compact tables and plainer quotes, wide tables scroll on phones instead of breaking words, dashboards have white cards on a tinted page with stat cards two to a line on phones, and chart colours are easier to tell apart, including for colour blind people. The link map is drawn at screen size with readable labels, and tapping a concept on a phone now offers to open it.
- GitHub vaults open faster and use far fewer API requests. Caedora lists the whole repository in one request instead of one per folder, re-reads only the notes that changed since the last check, and reuses the browser's copy of unchanged notes when a vault is opened again.
- Pages download much less code. The vault page's first load falls from 764 kB to about 330 kB, because the git library now loads only for folder vaults, and dialogs, templates, the workout tracker and the editor load separately.
- Typing in long notes no longer lags. Each keystroke parsed the whole note twice more than it needed to.
- The workout tracker can now log bike and cross trainer sessions as well as runs, with minutes, distance, level and average heart rate instead of kg and reps. A programme exercise that is cardio (its name mentions the bike, cross trainer, treadmill or running, or its reps column is a time such as `5 min` with no muscle) shows a cardio form instead of set rows, so a bike warm up no longer asks for reps. Bike sessions go to the conditioning log as `cycle` where the log allows it, and cross trainer sessions as `other` with the machine in the notes.
- Links can now open Caedora straight to a note, Dataset or dashboard (`/vault/health/dashboard.md`, the `.md` is optional) or to the workout tracker on one planned workout (`/vault?workout=full-body-a`, by day value or label). The address bar follows the tracker as a workout starts and stops, so a reload carries on where it was. A link opened in a browser with no vault connected yet is kept for 30 minutes and opens once a vault is connected from the home page. The installed app reuses its open window for links where the browser hands them over.
- The Finish workout button in the workout tracker now sits at the bottom of the workout, after the last exercise, and scrolls with it instead of being pinned to the screen, leaving more room for the exercises.
- Rebuilt Connect external AI around Claude and ChatGPT, with steps for the computer, web and phone. It says where an assistant can only read, and one switch turns edits on for the settings and the GitHub token it links to.
- Added a Claude Desktop extension, downloaded from Connect external AI. It opens a vault folder or a GitHub vault from a settings form, with no Node.js or config file needed.
- Added a skill for Claude and matching instructions for ChatGPT that explain notes, Datasets, indexes and the log to an assistant.
- New vaults start with an AGENTS.md holding the same rules. Existing vaults can add or update it from Connect external AI, which shows the change first and keeps anything you wrote.
- Added a vault check for GitHub vaults, a GitHub Action that rebuilds the indexes and fails when a note or Dataset is broken.
- caedora-mcp 0.3.0: each change to a GitHub vault is one commit, authored as caedora-mcp and named after the change, and is replayed if someone else commits first. Repeated reads of a GitHub vault only fetch files that changed. Every tool says whether it reads, writes or can overwrite. Added `read_agent_instructions`, a `version` from `read_concept` and `expectedVersion` for `update_concept`.
- Folders whose name starts with a dot, such as `.github`, are now left out of generated indexes and vault checks.
- The workout tracker now fills in each exercise's kg box before the first set. It uses the plan's weight when the next session sheet or programme has a `kg` column, otherwise the same set from the last time the exercise was logged, otherwise an estimate from the last session of a similar exercise (such as Leg extension for Seated leg extension, shown as "estimated from" under the set), otherwise a weight written in the target text such as "16 kg". Later sets carry on from the weight just lifted.
- The workout tracker can now log runs, outdoors or on a treadmill. Tap Log a run on the start screen, or Add a run during a gym workout, then enter minutes and optionally distance, average heart rate and notes; the pace is worked out for you. Runs are added to the vault's conditioning log (any Dataset with a date and a minutes column and no exercise column) when the workout is finished, with type `run`, and a log kept newest first gets the new row at the top in date order.
- The workout tracker now shows how long the workout has been going beside the progress bar, and can send a phone notification when a rest ends while Caedora is in the background. Tap the bell in the workout header to turn rest alerts on. They work on Android and desktop browsers, and on iPhone and iPad (iOS 16.4 or later) once Caedora is added to the Home Screen. The timer runs in a small service worker on the device, so nothing about the workout is sent to a server. Caedora now has a web app manifest so it can be installed to the Home Screen.
- Added a table tools bar that appears above a table while the cursor is in it, with buttons to add a row above or below, add a column left or right, delete the current row or column, and delete the whole table. It works in notes and in the Source view of Datasets.
- The workout tracker now keeps each set on the device as it is logged, so a workout carries on with no signal and survives a reload, then shows the whole workout to check on Finish and adds it to the training log as one commit, waiting for the connection when it has to. A rest timer counts down after each set using the programme's `rest` column (or a `rest_s` number of seconds, 90 s when neither is set), with a buzz and beep when it ends. The tracker is redesigned for phones first, full screen with set rows showing last time, and works in in-app web views and on desktop.
- Added a workout tracker for logging sets live at the gym. Start a workout from the dumbbell button in the sidebar or the Start workout button on a training log, programme or next session Dataset, then pick a programme day or start an empty workout and add exercises as you go. Each set is appended to the training log as its own commit, with today's target, last time and cues shown beside each exercise, and logged sets can be edited or deleted. The tracker reads ordinary Datasets by their column names (date, exercise, set, kg, reps, rir), so the vault stays the record.
- Fixed GitHub vaults failing with 401 after a few days and needing to be removed and added again. GitHub App tokens now renew before they expire and after a 401, the single use refresh token is saved for every vault that shares it, and an expired connection shows a Reconnect GitHub button.
- Added portfolio features to dashboards: several values on one chart, reference lines and bands, a target marker on progress bars, `share()`, `change()` and `change_pct()` over a period, `drawdown()`, `rebase: true`, green and red for gains and losses with `highlight` for rows and bars, treemaps, waterfalls and joining two Datasets on a column.
- Descending table and list sorts now keep rows with equal values in file order.
- Dashboards now show how old their data is, such as "Data from 2 hours ago", from the oldest `generated.at` of the Datasets they read, with a warning when a Dataset is past its `stale_after` time.
- Added Dataset tools to caedora-mcp: `read_dataset`, `query_dataset` (using the dashboard expression language), `upsert_rows` and `update_row`, which check values against the schema and change only the cells involved, and `log_entry`. AGENTS.md files are now served as MCP resources and an `agent_instructions` prompt.
- Added `caedora-mcp lint --bundle <path>`, which exits non zero on invalid frontmatter, broken links or Dataset problems, and `caedora-mcp rebuild-indexes --bundle <path>`.
- Fixed a missing blank line between dates when a new day's entry is added to `log.md`.
- Added `edit` to dashboard tables, so a row can set a column such as `status` from the dashboard. Only that cell is rewritten, the row is found by the Dataset's key, and on GitHub each change is its own commit with a message naming the row.
- Fixed saves to GitHub vaults failing when another writer had committed to the same file. Caedora now merges changes to different lines and shows a "Changed on GitHub" banner with Reload and Keep mine when they overlap.
- Open notes and dashboards in GitHub vaults now update by themselves when another writer commits a new version of the note or of a Dataset the dashboard reads.
- Added Hide folder to the folder menu in the sidebar, with a Show hidden folders switch at the bottom of the sidebar. Dot folders such as `.github` are hidden by default, and a setting leaves hidden folders out of search and the link map.
- Added OKF folder export for browser vaults, alongside the JSON backup.
- Added full text search across note content with a Ctrl/Cmd+K dialog, highlighted snippets and `tag:` and `in:` filters.

## [0.1.0]

- Added optional Clerk-backed accounts while keeping Caedora usable without an account.
- Added account settings as a modal section with Account, GitHub, and Pricing screens.
- Added GitHub vault access from account settings without requiring a Caedora account.
- Added saved GitHub repository connections in account settings.
- Added Windows and Linux desktop download links backed by GitHub Release assets.
- Improved desktop editor toolbar collapse sizing on Windows.
- Initial public desktop release candidate.
