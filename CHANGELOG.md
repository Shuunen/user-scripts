# Changelog

## [Unreleased]

## [2.7.0] - 2026-12-03

### Fixed in 2.7.0

- The userscripts helper `warn` now logs to the console, it used to log nothing
- `pickDate` reads any month label (case, accents, abbreviations), ignores the days of the neighbour months and re-reads the calendar title at each step
- `runSteps` reports a stop requested during the last step, and `onPageChange` no longer runs twice at load with the `url` event
- tiime-auto-expenses : no more double run on double click, unexpected errors are shown, an empty list is valid, and a month skipped long ago is no longer proposed forever
- Shuutils version is back in sync with package.json (2.7.0)

### Added in 2.7.0

- Shuutils automation helpers, reusable in any userscript : `startAutomation` / `stopAutomation` / `endAutomation` / `runAutomation` (fake cursor, highlight on the targeted field, big stop button and escape key), `pointAt`, `clickLikeHuman`, `clickElement`, `clickByText`, `fillField`, `pickDate` and `checkSelectors`
- Shuutils shared buttons : `createButton`, `styleButton`, `updateButton` and a `theme`, so the user scripts do not design their own buttons anymore
- Shuutils page and clipboard helpers : `onPageChange(start, { events, wait })` runs a function at start then on scroll, url change, new elements, click or focus (debounced), `onUserReturn`, `watchClipboard`, `readClipboardSafe`, `parseClipboardTable`, `getClipboardErrorMessage`
- Shuutils small helpers : `animateSpawn`, `bringToFront`, `isReducedMotion`, `findByText`, `getElementByText`, `pause`, `plural`, `monthNames`, `getLastDay`, `getMonthLabel` and `formatDate`
- A lint rule that checks `Shuutils.version` has the same value as the version of `package.json`

### Changed in 2.7.0

- Shuutils `runSteps` gives the value of each step to the next one, returns the last result and stops by itself when the user stops the running automation
- All the user scripts use `utils.onPageChange` instead of their own scroll, url and mutation listeners, the former `onPageChange` is renamed `onUrlChange`
- lpb-ratings : the ratings are also injected on new elements, it used to listen to the `DOMNodeInserted` event which does not exist anymore
- tiime-auto-expenses : fix the css selectors broken by the new Tiime ui, the label is now chosen by its exact name and not the first search result
- tiime-auto-expenses : detect the next expense report to create from the list, the first forgotten month of the year or the month after the latest report, and date the expenses, the report and its creation date on the last day of its month
- tiime-auto-expenses : fill the title and the comment of the expense report, odd years use a dash ("Note de frais - 01-2027", "ndf 01-2027") to tell the years apart in the list
- tiime-auto-expenses : the add button is the primary one, only shown on the expense reports page, and tells why it can not be used (clipboard empty, not 5 expenses, wrong headers...), the extra "Mis à jour" column is ignored
- tiime-auto-expenses : while auto filling, a fake cursor moves from field to field and a big stop button stops it, the toasts and the errors are in french
- tiime-auto-expenses : add unit tests and include the script in the coverage
- Turn off the turbo update notifier
- Add the repo-check schema to its config
- Stop reporting the compressed size of the files at build time
- Color the VS Code window from the theme color: title bar, activity bar, status bar, badges and active tab
- Update the dev dependencies and pnpm (12.25.1), the new oxlint rules are fixed in the code (`=== 0` length checks, `TypeError`, JSDoc `@template` descriptions) and the intentional sequential awaits are documented

### Removed in 2.7.0

- Shuutils `findFirst`, it was the same as `findOne`, the 3 scripts that used it are migrated

## [2.6.7] - 2026-11-13

### Changed in 2.6.7

- Ignore the `*.tsbuildinfo` files in git
- Move the todo list from the README to a `TODOS.md` file
- Add a `VERSION` file
- Drop the redundant `run_install` option from the CI
- Test the shared `utils.js` helpers and drop an unreachable length check in `findAll`
- Exclude the userscripts from the coverage report
- Require 100% test coverage

## [2.6.6] - 2026-05-24

### Changed in 2.6.6

- Updates from monorepo: migrate tests to TypeScript, add internal lint tooling (`src/bin/lint.cli.ts`, `src/bin/lint.rules.ts`), refactor scripts to named PascalCase functions ([7e0f52c](https://github.com/Shuunen/user-scripts/commit/7e0f52cbcbf87f7fa0fa91e12f091f9d12c9868e))
- Update dependencies: typescript ~6.0.3, vite ^8.0.14, vitest ^4.1.7, turbo ^2.9.14, oxlint ^1.66.0 ([f843ab1](https://github.com/Shuunen/user-scripts/commit/f843ab124a90714ae3f5066abfe140df9955b23b))
- Update CI workflow: actions/checkout@v6, actions/setup-node@v6, pnpm/action-setup@v6, Node 24 ([f4949fc](https://github.com/Shuunen/user-scripts/commit/f4949fc2b63f54137ecd928ff768a05256ef4b14))
- Add `bun` to `onlyBuiltDependencies` in `pnpm-workspace.yaml` ([ad8841e](https://github.com/Shuunen/user-scripts/commit/ad8841e80f66206a4b5a6945d6c58f0727940232))
