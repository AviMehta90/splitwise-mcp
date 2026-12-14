# Private console source

Serve this directory through a private authenticated host. The current deployed copy is owner-private on ChatGPT Sites. The account page uses Supabase Google sign-in with PKCE and stores its session only in memory. Its publishable key is intentionally public. Configure the site's exact origin in Supabase before signing in.

The admin API requires both live session and private admin membership. Dashboard access is recorded in app_private.admin_access_log. It displays account metadata and access events. It does not display credentials or expense contents. Gateway connection, token and tool events appear in application activity. The access log is not an immutable audit archive. Suspension controls, retention jobs and alert routing remain pending.

The console starts disconnected in live setup. Connect a personal Splitwise key through the signed-in account form. The backend validates and encrypts it in Vault. The account iframe can then send authenticated requests only to the configured multi-user MCP endpoint. The parent never receives the Google token. Sign-out clears live requests and history, including in-flight responses.

Generate named, expiring, read-only tokens in Account for agents that support bearer headers. Raw tokens are shown once and stored only as hashes. Disconnecting Splitwise deletes the stored key and revokes all tokens. ChatGPT OAuth and public onboarding remain pending.

Demo mode is an explicit choice using simulated data. Other endpoints and their MCP tokens remain configurable for standalone use. See [the gateway setup and API reference](../docs/multi-user-gateway.md).

