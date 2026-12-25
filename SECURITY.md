# Security

## Report a problem

Please don't open a public issue. Use **Report a vulnerability** in this repository's **Security** tab, and include the steps to reproduce it.

Red Cell is experimental, so only the latest code on `main` gets fixes.

## Known risk

Red Cell starts Chrome with `--no-sandbox`, so a malicious page that exploits Chrome could reach your computer. Only open pages you trust, or run Red Cell in a container or virtual machine.

An agent using the MCP server can open any URL and run JavaScript in the page. Text on a page can also try to mislead the agent.
