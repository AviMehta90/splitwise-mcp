# Multi-user database foundation

This SQL contains user-owned connection metadata and activity records. It does not store Splitwise credentials or implement OAuth, admin access, or an audit writer. The tables permit authenticated users to read only their own rows. Only trusted server-side code may write records. Keep the service role key out of browsers and never log credentials or expense contents. Audit events should not contain user-supplied free text.

This foundation is not a complete audit trail. Admin authorization, immutable audit retention, OAuth, credential storage, and cross-user tests are required before multi-user use.
