# Roadmap

Red Cell is browser automation built for AI agents first, with an API that will feel familiar if you know Playwright.

This is the order we plan to work in, not a promise. There are no dates. What works today is in the [README](README.md).

## Next: real work for agents

Done so far: pages keep running between commands, so a dialog or an iframe is handled as soon as it appears.

- **Tabs.** List, switch and close tabs, including ones a page opens.
- **Separate sessions.** Keep cookies and logins apart in one browser.
- **Stay logged in.** Save cookies and site storage, and load them again later.
- **Limits.** Let the person running an agent choose which sites it can open, and turn off `evaluate`.
- **Recovery.** Carry on with a new tab or browser after a crash, and tell the agent.
- **Iframe targets.** Use `role:`, `label:` and `text:` inside iframes, not only refs.

## Then: easier to install

- Ready-made downloads for macOS and Linux, so you don't need Blood or Clang.
- An npm package for the Node.js client.
- Find Chrome without setting `REDCELL_CHROME`.
- Tested on more systems: Docker and Linux arm64 first, then Windows.

## Later: closer to Playwright

The goal is that common Playwright scripts need few or no changes.

- Locators that can be chained, and checks that wait
- Uploads and downloads
- More control over network requests
- Traces for finding out why a run failed
- Published speed and memory comparisons that anyone can repeat

## Not planned

- Getting around bot checks, or hiding that a browser is automated.
- Firefox and Safari, for now. Red Cell uses the Chrome DevTools Protocol.

## Help shape it

If something here matters to you, or is missing, [open an issue](https://github.com/Sukhendu2002/redcell/issues) and say what you're trying to do. To work on an item, please open an issue first so we can agree on the approach.
