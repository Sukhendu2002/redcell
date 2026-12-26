# Contributing

Thanks for helping with Red Cell. For anything bigger than a small fix, please open an issue first so we can agree on the approach.

## Set up

Follow the [quick start](README.md#quick-start). To run the tests you also need Node.js 20 or newer, Python 3 and curl.

New to Blood? Run `blood guide` and `blood guide language`. `blood guide traps` lists common mistakes.

## Test your change

```sh
./scripts/test.sh
```

It builds Red Cell and runs every check in about a minute, using a separate Chrome with its own temporary profile. Ports 8123 and 8124 must be free. If Chrome isn't in the usual place, set `REDCELL_CHROME`.

While you work, these are quicker (on macOS, the first needs `REDCELL_CHROME` set):

```sh
blood test       # browser tests in tests/cdp_tests.blood
blood check      # types and ownership only
```

If you change speed, tabs or connections, run these before and after:

```sh
./redcell bench 10     # speed cases, in ms
./redcell tabs 25 4    # 25 tabs at once, 4 rounds each
./redcell soak 500     # a long run; prints memory use on Linux only
./redcell crash        # crashes a tab, then kills the browser
```

`tabs` and `crash` always exit successfully, so read what they print.

## Where things go

| To change | Edit |
|---|---|
| Browser actions, such as click and fill | `src/cdp.blood` |
| Finding elements, waiting and snapshots | `src/helper.js`, then run `python3 scripts/build-helper.py` |
| MCP tools | `src/mcp.blood`, tested in `tests/mcp.mjs` |
| Commands | `src/main.blood` |
| Feature and speed checks | `src/lab/` |
| The Node.js client | `node/client.mjs` |
| The npm package and downloads | `node/`, `scripts/package.sh`, tested in `tests/package.mjs` |

Never edit `src/helper.blood` by hand. It is generated from `src/helper.js`, and both files should be in your commit.

## Release

1. Set the new version in `package.blood`, `node/package.json` and `VERSION` in `src/mcp.blood`, and push that to `main`.
2. Push a tag with the same version, such as `v0.1.0`. GitHub tests and builds every program, and makes a draft release.
3. Check the draft and publish it.
4. Download `redcell-VERSION-npm.tgz` from the release and run `npm publish` on it.

## Pull requests

- Keep each pull request to one change.
- Start commit messages and pull request titles with a [Conventional Commits](https://www.conventionalcommits.org) keyword: `feat:`, `fix:`, `perf:`, `docs:`, `test:`, `refactor:` or `chore:`. For example, `fix: close Chrome on Linux when Red Cell is killed`.
- Add a test that fails without your fix.
- Don't weaken or remove a check to make it pass.
- Say which system and Chrome version you tested on.
- Don't copy code from other projects unless its licence allows it. If you do, add it to `THIRD-PARTY-NOTICES.md`.

Your contribution is released under the project's [MIT licence](LICENSE).
