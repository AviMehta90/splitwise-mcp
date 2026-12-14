# Multi-user Splitwise MCP gateway

This gateway is separate from the original personal Cloudflare Worker. It never uses the owner's global `SPLITWISE_API_KEY` or `MCP_ACCESS_TOKEN`.

## User flow

1. Open the private console and sign in with Google.
2. Open Account and connect a personal Splitwise API key. The password field is cleared immediately after submission. The backend validates the key using Splitwise `get_current_user`, then stores it encrypted in Supabase Vault. It never returns a saved key.
3. The console discovers five live, read-only tools using the Google session. There is no automatic expense request. Review and confirm a tool call before running it.
4. For an agent supporting bearer headers, generate a named MCP token, choose an expiry, and copy it once into the agent's secret configuration. It is hidden after two minutes or when dismissed.
5. Revoke individual agent tokens from Account. Disconnecting Splitwise removes the encrypted key and revokes all tokens. Signing out clears browser identity, live connection, history, drafts and responses, including late in-flight responses.

The console starts in live setup, disconnected until authenticated. Demo mode is explicit, uses fictional tab-local data and exposes illustrative tools that differ from the five live read-only tools.

## Deployment

Apply SQL in order on the separate multi-user Supabase project.

- `database/multi_user_foundation.sql`
- `database/admin_overview.sql`
- `database/user_gateway.sql`

Deploy the three files in `supabase/functions/splitwise-gateway/` as the `splitwise-gateway` Edge Function. Set `verify_jwt=false` because the function itself verifies Google access tokens with Supabase Auth and verifies opaque agent tokens against the database. The platform's legacy JWT verifier cannot verify custom agent tokens. Disabling that gateway check does not remove authentication from the function body.

Supabase supplies `SUPABASE_URL` and the backend-only `SUPABASE_SERVICE_ROLE_KEY`. Never copy the service role key into the console or browser. The allowed console origin defaults to the existing private Sites origin; change `CONSOLE_ORIGIN` server-side and the console's endpoint configuration for another deployment. Preserve HTTPS, exact-origin validation and the console CSP.

Google callback and allowed redirect settings remain on Supabase Auth. This release does not enable Supabase's OAuth authorization server or implement ChatGPT OAuth consent. Do not choose “No authentication” in ChatGPT. A separate public onboarding deployment also requires an explicit audience change; the existing Site remains owner-private.

## API reference

Base URL `https://kuiysvmlddnghlwgcoyr.supabase.co/functions/v1/splitwise-gateway`

All endpoints use POST with `Content-Type: application/json`, HTTPS and `Authorization: Bearer <token>`. Tokens must not appear in URLs. Browser requests are accepted only from the configured console origin. Responses use `Cache-Control: no-store`.

| Path | Authentication | Body | Response |
| --- | --- | --- | --- |
| `/account/status` | Google session | `{}` | `connected`, token metadata without raw tokens or hashes |
| `/account/key` | Google session | `api_key` | `connected: true` after validation and encryption |
| `/account/disconnect` | Google session | `{}` | `connected: false`, all agent tokens revoked |
| `/account/tokens/create` | Google session | `name` (1–64 characters), `days` (1–90) | Raw `token` once, `id`, `expires_at`, `scope` |
| `/account/tokens/revoke` | Google session | `id` | `revoked: true` for an owned token |
| `/mcp` | Google session or MCP agent token | JSON-RPC 2.0 | MCP result or error |

The MCP transport supports stateless Streamable HTTP POST, initialization, initialized notification, ping, tools/list and tools/call. It does not issue session IDs or support background GET streams. Accepted versions are `2025-11-25`, `2025-06-18` and `2025-03-26`.

| Tool | Arguments |
| --- | --- |
| `get_current_user` | `{}` |
| `get_friends` | `{}` |
| `get_groups` | `{}` |
| `get_expense` | `expense_id`, positive integer |
| `get_expenses` | `limit` 1–50 (default 20), `offset` ≥0, optional `group_id` ≥0 or `friend_id` >0, optional ISO timestamps `dated_after` and `dated_before` |

Unknown fields and mutation tools are rejected. The upstream account's own Splitwise permissions determine which expense IDs can be retrieved.

HTTP errors include 401 invalid/expired/revoked authentication, 403 disallowed origin or agent attempting console management, 409 missing Splitwise connection, 413 size limit, 422 rejected Splitwise credentials, 429 account rate limit and 503 backend failure. JSON-RPC invalid methods/arguments return `error`; upstream tool failures return `result.isError`.

## Security and operations

Browser access tokens remain in the account iframe's memory. The parent can request only the fixed MCP endpoint through messages checked for exact origin and source window. Neither token nor API key is written to browser persistence. Same-origin scripts are still trusted and must remain free of unreviewed third-party code.

Only the backend service role can execute the gateway database API. It checks live session ownership, verified non-anonymous account state and account bans on every operation. Agent tokens contain 256 bits of randomness, have read-only scope and are stored as SHA-256 hashes. Expiry and revocation are checked for each request. An already-running request can complete when a token is revoked. Key replacement, disconnect and token generation are serialized per user.

Vault mappings, token hashes and rate counters live in a private schema with RLS and no browser table privileges. Disconnect or account deletion removes the Vault secret. The existing admin overview exposes account state and activity, never credentials or expense payloads. A platform administrator with database-level privileges can access decrypted Vault data; this is server-side encryption, not zero-knowledge storage.

An atomic database counter limits each account to 60 gateway requests per minute, shared by its tokens. Request bodies are capped at 16 KiB, upstream responses at 2 MiB, and network operations have timeouts. Request logs contain a generated request ID, fixed operation name, HTTP status and duration. Application audit rows record connection, token and MCP events with outcome. No request arguments, headers, keys, tokens or expense payloads are logged by application code.

Before broad public release, finish OAuth consent and client registration, test genuine two-user onboarding, add platform-level abuse controls for unauthenticated traffic, retention and deletion policies, alert routing and operational recovery procedures. The existing audit tables are access-controlled, but not tamper-proof against database administrators. Provider logs have plan-dependent retention. No unlimited free-tier claim is made.

## Validation

Run `npm run typecheck`, `npm test` and the Cloudflare deployment dry run. Gateway tests mock two separate users and cover token hashing, revocation, account management boundaries, CORS, rate limits, invalid arguments and upstream failures. SQL regression tests in `database/tests/user_gateway.sql` use disposable fixtures in a rollback transaction and check actual Vault lifecycle and database privileges. They never call Splitwise with real credentials.

Verify the deployed gateway rejects unauthenticated requests, accepts only the intended CORS origin, and discovers five tools with a valid own-account token. Validate real Splitwise calls only after the account owner enters their key through the protected account form.
