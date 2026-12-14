# Splitwise MCP

A read-only Splitwise MCP server and private management console, with a separate multi-user gateway backed by Supabase Auth and Vault.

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

The owner-private Sites console starts in live setup. Sign in with Google, connect your personal Splitwise key through the dedicated account form, then use the discovered read-only tools. The key is validated by the backend and encrypted in Supabase Vault. Google session tokens stay in the account iframe’s memory. A fixed-endpoint message bridge handles console calls without sending the session token to the parent page. Reloading requires signing in again.

Demo mode is explicit and simulated. Other MCP endpoints remain configurable with an in-memory MCP bearer token. The personal Cloudflare Worker remains separate from the multi-user gateway and never acts as a credential fallback. Its legacy shell is available only on loopback.

The server exposes read-only tools. Never paste a Splitwise key into MCP arguments or the MCP bearer-token field. Use only the signed-in account’s dedicated Splitwise connection form.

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

After the first deployment, add SPLITWISE_API_KEY and MCP_ACCESS_TOKEN as encrypted secrets in the Worker dashboard. Set CONSOLE_ORIGIN to the exact HTTPS origin of the private Sites console, without a trailing slash. The MCP endpoint fails closed until both are present. Never enter secrets in a GitHub issue, commit, chat or workflow log.

The endpoint is /mcp. /health requires the MCP bearer token. Verify that unauthorized calls return 401 after configuration. The bearer-token implementation is intended for personal clients; ChatGPT compatibility must be checked before connecting. If the client requires OAuth, implement standards-compliant single-user OAuth before enabling it. Never disable authentication.

## Workflow

Use feature branches and PRs, review successful CI checks, then merge to main. Deployment must remain disabled until credentials, free-tier settings, and authentication checks are verified.

The Python files on the initial branch are historical scaffolding; TypeScript is the active implementation. The initial release is under development. Live Splitwise integration and deployment must be verified before production.

## References

- [Splitwise API](https://dev.splitwise.com/)
- [Cloudflare MCP handler](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)
- [Cloudflare CI](https://developers.cloudflare.com/cf/ci/)

Independent personal project by Avi Mehta. Not affiliated with Splitwise or OpenAI.


## Multi-user gateway

See [gateway setup and API reference](docs/multi-user-gateway.md). Source is in `supabase/functions/splitwise-gateway/`. Apply `database/user_gateway.sql` after the foundation and admin schema. The gateway relies on Supabase's backend-only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. Never copy the service role key into frontend code.

The console uses Google sessions. Other supported clients can use named 256-bit random MCP tokens, stored only as SHA-256 hashes, with read-only scope, a 1–90 day expiry and individual revocation. Up to ten tokens can be active per user. Disconnecting Splitwise revokes all tokens and deletes the encrypted key. Rate limiting is 60 gateway requests per minute per account across all its clients.

ChatGPT OAuth consent, public onboarding, account suspension controls and alert routing are not yet implemented. The console remains owner-private. Google sign-in alone does not provide ChatGPT MCP OAuth compatibility. Do not select “No authentication” to work around this.
