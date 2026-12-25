# Red Cell

Browser automation for AI agents, written in [Blood](https://github.com/anomalyco/blood). Red Cell drives Chrome over the DevTools Protocol, with auto-waiting clicks and fills, compact page snapshots and a built-in MCP server.

**Status: early and experimental.** Blood is pre-alpha, and Red Cell's API will change.

> **Warning:** Chrome currently starts with `--no-sandbox`. Only open pages you trust.

## Requirements

- Blood 0.0.22
- Clang 16 or newer (Xcode Command Line Tools on macOS)
- Google Chrome or Chromium
- Node.js, only for the Node client

Tested with Chrome 159 on macOS 27 (Apple Silicon) and Linux x86-64. Windows, Intel Macs and Linux arm64 are untested.

## Build

```sh
export BLOOD_TOOLCHAIN=0.0.22
# macOS. On Linux, use the path to your Chrome, such as /usr/bin/google-chrome.
export REDCELL_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

blood pkg fetch
blood build redcell.main -o ./redcell
```

## Use it

`./redcell mcp` is an MCP server over stdio with five tools: `open`, `snapshot`, `click`, `fill` and `evaluate`. Set `REDCELL_CHROME` in your MCP client's environment for it.

From Node.js:

```js
import { connect } from './node-client.mjs';

const page = connect('./redcell');
await page.goto('https://example.com');
console.log(await page.evaluate('document.title'));
await page.close();
```

Targets can be CSS selectors, snapshot refs such as `@e3`, or `role:button:Save`, `label:Email`, `placeholder:Search` and `text:Total`.

## Test

```sh
blood test

python3 -m http.server 8123 --bind 127.0.0.1 --directory site &
python3 -m http.server 8124 --bind localhost --directory site &
./redcell features http://127.0.0.1:8123 localhost:8124
node node-client.mjs ./redcell
node react.mjs

./redcell bench 10     # speed cases, in ms
./redcell tabs 25 4    # 25 tabs at once, 4 rounds each
./redcell soak 500     # long run; prints memory use on Linux only
./redcell crash        # kills a tab, then the browser
```

After changing `helper.js`, run `python3 build-helper.py` to regenerate `helper.blood`.

## Known limits

- A page only handles events while a command is running, so a dialog or network rule can wait until the next command.
- Clicks and `evaluate` are the only actions that work in cross-site iframes. Same-site iframes and shadow DOM can't be targeted yet.
- There are no contexts, cookies, downloads, uploads or tracing yet.
- Pages can detect the helper script (`window.__rc`).
- On macOS, Chrome takes about 300 ms to report a crashed tab.

## Licence

Red Cell is released under the [MIT licence](LICENSE). It includes a copy of React for testing, also MIT. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
