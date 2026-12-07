# Splitwise MCP

A private, read-only Model Context Protocol server for personal Splitwise expenses, hosted on Cloudflare Workers.

## Features

- Retrieve the current user, friends and balances, groups, and individual or paginated expenses.
- Filter expenses by group, friend or date range.
- Preserve original currency and share values. Exclude deleted records and settlements when calculating spending.
- Authenticate every MCP request with a separate, high-entropy bearer token.
- Test the endpoint with a standalone command-line client.

No expense mutation tools are exposed. The server does not persist expense data.

## Development

Requires Node.js 24 (22+ is the target minimum) and npm.

```sh
npm install
npm run typecheck
npm test
npx cf deploy --dry-run
```

Use the local Cloudflare CLI for development:

```sh
cp .dev.vars.example .dev.vars
chmod 600 .dev.vars
npx cf dev
```

Edit the ignored local secrets file and set SPLITWISE_API_KEY and MCP_ACCESS_TOKEN. Generate the latter with `openssl rand -hex 32`. Do not reuse the Splitwise API key as the MCP token.

## Browser management console

Open the Worker root URL or /console. The console displays liveness, connection status, discovered MCP tools, a JSON argument editor, results and latency. Enter your separate MCP access token to connect; it stays in page memory only. Disconnect or refresh clears the token and output. The shell is publicly reachable but all Splitwise requests go through the authenticated /mcp route. Never enter the Splitwise API key into the console.

This console is a diagnostic and read-only tool interface, not an expense editing UI or Cloudflare account administration panel.

## CLI

Set MCP_URL and MCP_ACCESS_TOKEN in your shell environment. Use HTTPS for remote endpoints.

```sh
npm run client
npm run client -- get_friends
npm run client -- get_expenses '{"limit":20,"offset":0}'
```

The first command discovers tools; the others invoke them. Output contains private data, so avoid sending it to public logs.

## Deployment

Cloudflare Workers Free is the intended hosting tier. No paid services or extra bindings are required. Check the account plan before deploying. GitHub Actions runs type checks, tests and a deployment dry run on PRs and main. Production deployment is opt-in and requires:

- Repository variable ENABLE_DEPLOY=true
- Repository variable CLOUDFLARE_ACCOUNT_ID
- Repository secret CLOUDFLARE_API_TOKEN, scoped to the intended account and Worker deployment permissions.

After the first deployment, add SPLITWISE_API_KEY and MCP_ACCESS_TOKEN as encrypted secrets in the Worker dashboard. The MCP endpoint fails closed until both are present. Never enter secrets in a GitHub issue, commit, chat or workflow log.

The endpoint is /mcp. /health reports liveness only. Verify that unauthorized calls return 401 after configuration. The bearer-token implementation is intended for personal clients; ChatGPT compatibility must be checked before connecting. If the client requires OAuth, implement standards-compliant single-user OAuth before enabling it. Never disable authentication.

## Workflow

Use feature branches and PRs, review successful CI checks, then merge to main. Deployment must remain disabled until credentials, free-tier settings, and authentication checks are verified.

The Python files on the initial branch are historical scaffolding; TypeScript is the active implementation. The initial release is under development. Dependency locking, CI execution, authenticated integration testing and deployment must be verified before production.

## References

- [Splitwise API](https://dev.splitwise.com/)
- [Cloudflare MCP handler](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)
- [Cloudflare CI](https://developers.cloudflare.com/cf/ci/)

Independent personal project by Avi Mehta. Not affiliated with Splitwise or OpenAI.
