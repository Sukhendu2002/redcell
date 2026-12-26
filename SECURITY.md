# Security

## Report a problem

Please don't open a public issue. Use **Report a vulnerability** in this repository's **Security** tab, and include the steps to reproduce it.

Red Cell is experimental, so only the latest code on `main` gets fixes.

## Known risks

Chrome's sandbox is on by default. `REDCELL_NO_SANDBOX=1` turns it off, and then a malicious page that exploits Chrome could reach everything Red Cell's user can. Only use it in a container or virtual machine, with pages you trust.

An agent using the MCP server can open any URL and run JavaScript in the page. Text on a page can also try to mislead the agent.

With `REDCELL_LOGINS` set, an agent can use every login in that folder. Whoever can read the files can use those accounts too.

Sessions keep websites' logins apart. They don't protect agents from each other: anything that has the address `redcell serve` prints can control the whole browser.
