# Private console source

Serve this directory through a private authenticated host. The current deployed copy is owner-private on ChatGPT Sites. The account page uses Supabase Google sign-in with PKCE and stores its session only in memory. Its publishable key is intentionally public. Configure the site's exact origin in Supabase before signing in.

The admin API requires both live session and private admin membership. Dashboard access is recorded in app_private.admin_access_log. It displays account metadata and access events. It does not display credentials or expense contents. The access log is not an immutable audit archive. MCP tool events, suspension controls, token management, retention jobs and alerting are not integrated yet.

The original playground remains a standalone MCP client. Its session is separate from the account sign-in.
