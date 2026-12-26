# Red Cell

Browser automation for AI agents, written in [Blood](https://github.com/anomalyco/blood).

Red Cell drives Chrome over the DevTools Protocol. It has a built-in MCP server, so an agent can open pages, read them as short text snapshots, click and type.

> **Early and experimental.** Blood is pre-alpha and Red Cell's API will change.

- [Features](#features)
- [Quick start](#quick-start)
- [Use it](#use-it)
- [Known limits](#known-limits)
- [Project layout](#project-layout)
- [Contributing](#contributing)

## Features

- **Waits for you.** Clicks and fills wait until an element is visible, enabled, still and uncovered.
- **Clear errors.** A failed action says why: not found, disabled, covered or still moving.
- **Short snapshots.** A page becomes one line per heading, control or piece of text, with refs such as `@e3` to act on. Iframes are included, and long pages come in parts.
- **Network rules, dialogs and popups**, and clicks inside cross-site iframes, from the Blood API.
- **One small program.** About 2 MB, plus your own Chrome.

## Quick start

You need:

- macOS on Apple Silicon, or Linux on x86-64
- [Blood](https://github.com/anomalyco/blood). `package.blood` pins version 0.0.22, which Blood downloads if you don't have it
- Clang 16 or newer (on macOS, run `xcode-select --install`)
- Google Chrome or Chromium

From the project folder:

```sh
blood pkg fetch
blood build redcell.main -o ./redcell
```

Then tell Red Cell where Chrome is:

```sh
# macOS
export REDCELL_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
# Linux
export REDCELL_CHROME=/usr/bin/google-chrome
```

### Docker and root

Chrome won't start with its sandbox on when it runs as root, which is common in containers. If you can't use a normal user, set `REDCELL_NO_SANDBOX=1`, and then only open pages you trust.

## Use it

### From an AI agent

`redcell mcp` is an MCP server over stdio. Add it to your MCP client's settings, using full paths:

```json
{
  "mcpServers": {
    "redcell": {
      "command": "/path/to/redcell",
      "args": ["mcp"],
      "env": { "REDCELL_CHROME": "/path/to/chrome" }
    }
  }
}
```

| Tool | What it does |
|---|---|
| `open` | Opens a URL and returns a snapshot. `new_tab` keeps the current page open. `session` keeps its cookies and logins apart from other sessions |
| `back` | Goes back one page and returns a snapshot |
| `snapshot` | Returns the page as short text. A long page comes in parts, and `part` picks one. `find` returns only the lines near some text |
| `click` | Clicks an element |
| `fill` | Replaces the text in a field |
| `type` | Types into a field one key at a time |
| `press` | Presses one key, such as Enter |
| `select` | Picks an option in a dropdown |
| `wait` | Waits for an element to appear or go away |
| `tabs` | Lists the open tabs, switches to one or closes it |
| `screenshot` | Returns a PNG of the visible page |
| `evaluate` | Runs JavaScript and returns JSON |
| `login` | Saves a login or loads a saved one. Only there if you [turn it on](#staying-logged-in) |

Each action also tells the agent what changed: the new page's title and address, a dialog that was answered, or a tab that opened or closed. Dialogs are cancelled unless the agent sets `accept` on a `click` or `press`. It doesn't send a new snapshot unless asked, which saves tokens.

### Staying logged in

Set `REDCELL_LOGINS` to a folder in the agent's `env`, such as `/Users/you/.redcell/logins`. The agent then gets a `login` tool. It saves the current session's cookies and localStorage under a name, and loads them in a later run so it doesn't have to sign in again.

- **A saved login works like a password.** Only your user account can read the files. Keep the folder out of Git, and delete a file when you no longer need it.
- **The agent never sees what's in a file.** While `REDCELL_LOGINS` is set, it can't open `file:` addresses either. An agent that can also run commands on your computer could still read the files.
- **Some logins can't be reused.** Sites can end them or tie them to one device, and a few keep them in IndexedDB, which isn't saved.

The files have the same form as Playwright's `storageState`, so each tool can load the other's.

### Several agents, one browser

Each `redcell mcp` starts its own Chrome. To save memory, agents can share one instead. Start it first, and leave it running:

```sh
redcell serve
```

It prints an address. Set `REDCELL_BROWSER` to that address in each agent's `env`. Agents work at the same time, and each has its own tabs, cookies and logins, which are gone when it disconnects.

The address gives full control of that browser, so only share it with agents you trust.

### From Node.js

```js
import { connect } from './node/client.mjs';

const page = connect('./redcell');
await page.goto('https://example.com');
console.log(await page.evaluate('document.title'));
await page.close();
```

### Choosing an element

| Target | Example |
|---|---|
| CSS selector | `#email` |
| Snapshot ref | `e3` or `@e3`, and `f1e3` in the first iframe |
| Role and name | `role:button:Save` |
| Label | `label:Email` |
| Placeholder | `placeholder:Search` |
| Text | `text:Total` |

## Known limits

- From an agent or Node.js, pages keep running between commands. A Blood program that drives a page itself has to call `Page.idle` for that.
- Snapshot refs are the only targets that reach into iframes and shadow DOM. The other kinds search the main page.
- An element inside an iframe that is scaled or rotated with CSS can't be clicked.
- Some sites block automated browsers or ask for proof that you're human. Red Cell doesn't try to get around that.
- Downloads are blocked, and the agent is told when a page tries one.
- There are no uploads or tracing yet.
- Pages can detect the helper script (`window.__rc`).
- On macOS, Chrome takes about 300 ms to report a crashed tab.
- Windows, Intel Macs and Linux arm64 are untested.

## Project layout

```text
src/            The program
src/lab/        Speed, stress and feature checks
node/           Node.js client
tests/          Blood and Node.js tests, and the pages they open
scripts/        Test and code generation scripts
docs/           How it works
```

[docs/architecture.md](docs/architecture.md) explains how the parts fit together.

## Contributing

Bug reports, fixes and ideas are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). [ROADMAP.md](ROADMAP.md) shows what's planned. To report a security problem, see [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). The tests include a copy of React, also MIT: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
