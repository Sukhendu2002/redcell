# Red Cell

Browser automation for AI agents, written in Blood. [CONTRIBUTING.md](CONTRIBUTING.md) lists which file to edit for each kind of change. Read [docs/architecture.md](docs/architecture.md) before changing how tabs, events, clicks or iframes work.

## Before you edit

- **Any `.blood` file:** run `blood guide` and `blood guide language` first. Blood is too new for you to know, and it differs from Rust. `blood show SYMBOL` prints any function, including the standard library's.
- **`src/helper.js`:** run `python3 scripts/build-helper.py` afterwards and commit both files. `src/helper.blood` is generated.

## Done means

`./scripts/test.sh` ends with `All checks passed.` It needs ports 8123 and 8124 free. After changing speed, tabs or connections, also compare `./redcell bench 10` and `./redcell tabs 25 4` before and after.

For a bug, first write a test that fails because of it. If a check fails, fix the cause and keep the check as strict as it was.

## Traps

- `assert` in Blood stops the test at once and skips `defer`, which leaves Chrome running. In browser tests, use `need`, `same` or `holds`.
- `./redcell features`, `tabs` and `crash` exit with 0 even when something failed. Read what they print.
- An animation that is `pending` stands still for a few frames, so an unchanged position doesn't mean an element has stopped.
- The user's own Chrome may be open. Only stop processes whose command line contains `/tmp/redcell`.

## MCP tools

An agent pays for every word in `src/mcp.blood` on each session, so keep tool descriptions short. A tool's result says what changed, and an error says what to do next. Cover each tool in `tests/mcp.mjs`.
