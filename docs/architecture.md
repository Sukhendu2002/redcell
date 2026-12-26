# How Red Cell works

```text
MCP client or Node.js
        |  JSON-RPC over stdio
    mcp.blood
        |
    cdp.blood  ---- DevTools Protocol over a WebSocket ---->  Chrome
                                                                |
                                                            helper.js, in every page
```

## The parts

- **`src/main.blood`** reads the command, starts one Chrome with a temporary profile in `/tmp/redcell-*`, and removes both when it finishes.
- **`src/cdp.blood`** has the two main types. `Browser` starts and stops Chrome. `Page` is one tab and holds every action.
- **`src/helper.js`** is added to every page. It finds elements, waits until they're ready and builds snapshots. `src/helper.blood` is the generated copy that gets compiled in.
- **`src/mcp.blood`** turns MCP tool calls into `Page` actions.
- **`src/login.blood`** saves a session's logins to a file and loads them.
- **`src/lab/`** holds the feature, speed and stress checks.

## Choices worth knowing

- **A guard cleans up if Red Cell dies.** `Browser.launch` also starts a small shell that waits on a pipe from Red Cell. The pipe closes however Red Cell ends, even by a crash or `kill -9`, and then the shell closes Chrome and deletes the profile. MCP clients stop servers with a signal, so this runs in normal use.
- **Each tab has its own connection**, so separate tasks can drive tabs at the same time. Opening many at once can overflow Chrome's connection queue. macOS resets those connections, so `dial` tries them again.
- **Events are handled while a command waits.** `Page.pump` reads one message at a time and deals with dialogs, network rules and new iframes. Between commands, `Page.idle_until_input` sleeps until either standard input or the browser has something to read, so a dialog never holds a page up. That's why `dial_once` makes the connection by hand: `http.WsConn.connect` doesn't give out its socket.
- **A click is checked twice.** The helper waits until the element is ready, then Chrome sends real mouse input. If something else moved under the pointer, the helper blocks the click before the page sees it, and Red Cell tries again.
- **Actions report what they caused.** Chrome announces a new page before it answers the next command, so `Page.settle` sends one, waits for any page that is loading, and `Page.news` says what changed.
- **All of an agent's tabs share one connection**, because a dialog in one tab can freeze the tab that opened it. `Page.on_event` sends each event to the tab it belongs to by swapping that tab in for a moment, so the handlers only ever deal with `p.tab`.
- **A session is a Chrome browser context.** Chrome deletes it when the connection that made it ends, so an agent that is killed leaves nothing behind in a shared browser. `redcell mcp` always works in one, so it behaves the same in its own Chrome and in one from `redcell serve`.
- **Site storage is reached through an empty page.** Chrome only gives out a site's localStorage on a page of that site. `Page.on_blank_pages` opens one in a hidden tab and answers the request itself, so the site isn't contacted and none of its code runs. `Page.visited` remembers which sites to look at.
- **A tab that closes by itself** moves the agent to another one. If that happens between commands, the next action is refused, because it was meant for the old page.
- **Cross-site iframes are separate targets** in Chrome, so each has its own session. New iframes are only paused while loading if the tab has network rules, because pausing slows every page load.
- **Every iframe gets its own JavaScript context** named `redcell`, which holds the helper and the refs. Chrome returns the same context each time it's asked, until the iframe loads a new page.
- **A click in an iframe is checked from outside too.** Mouse input always goes to the main page, so `Page.locate` adds up the iframe's position and asks Chrome what is really at that point before clicking.
- **A tab with a cross-site iframe acts as the front tab** (focus emulation). Otherwise Chrome treats it as hidden once another tab opens, and the iframe stops getting clicks. Other tabs don't, because drawing them all slows many tabs at once.
- **Tabs run in parallel with `fork`**, not `par_map`, which runs only as many network waits at once as there are CPU cores.
