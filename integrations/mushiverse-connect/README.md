# MUSHIVERSE Connect

Operator-only. The original stdio service remains an offline capabilities probe.
The separate HTTP deployment uses the seven tools in operations.mjs. No tool accepts SQL, account or transaction identifiers, arbitrary URLs, credentials or mutation requests.

Run npm ci --ignore-scripts and npm test here. database-check.mjs runs in disposable WASM Postgres. Run node catalogue-build.mjs when the app lineup changes.

## Deployment order

1. Check the installed schema, operator intersection, single refund operator and MFA. Review the SQL emitted by node migration.mjs and apply once with migration name mv_connect_operator_read. This creates isolated, short-lived OAuth state. Existing game rows and roles do not change.
2. Deploy index.ts, http.mjs, operations.mjs, sources.mjs and catalogue.mjs to the existing project's mushiverse-connect Edge Function with platform JWT verification off only for this function. Its own OAuth bearer check uses a digest and an atomic permission/quota check. With MV_CONNECT_DISABLED=true only GET /health is available. Do not put a service key into Render, a client or this repository.
3. After verifying included Render bandwidth and pipeline limits, publish only the generated public directory as a static site from this branch. Build with node consent-build.mjs in this directory. Set MV_PUBLISHABLE_KEY to the existing project publishable key. Never enable automatic deploys. Verify the exact Render origin and /.well-known/oauth-authorization-server JSON MIME type, use no-store, X-Frame-Options DENY and CSP frame-ancestors 'none' on the consent page. Validate control of the site before binding the issuer in index.ts. Set MV_CONNECT_DISABLED=true and verify ready:false before retiring the site. Keep control of the hostname while clients are configured.
4. Confirm /resource metadata, 401 challenge at /mcp, PKCE S256 and restricted MFA approval. In ChatGPT add a private custom MCP server with OAuth using the resource in http.mjs. Use only the stable ChatGPT CIMD and callback with issuer identification. Require consent on every new connection. No refresh grant. Revocation by ending the operator session or deleting private grant rows. Do not publish to the directory.
5. Verify authenticated tools/list and mushiverse_report versus report.sql at the same instant. Check logout, expiry, scope rejection and replay. Never log request bodies, credentials or responses.

## Data boundary

The snapshot excludes deleted and anonymous accounts. Confirmation counts are separate. Null means unavailable. No price-based inference, activity tracking, personal exports or country inference. The app catalogue is a build snapshot. The 60/min token quota is shared across workers and the 180/min ingress guard is per worker. Logs contain only route class and status.

Any future gifts, events, moderation or emergency controls require a separate deployment and credentials. Never grant those capabilities to operations.read. Require operator MFA, action-specific approval, an idempotency key, and a durable audit trail before enabling any such service.

## Optional reports

MV_CONNECT_SALES may contain private JSON keyed by day, week and month. Each value must be the output of scripts/summarize-apple-japan-sales.py --worldwide for this app and period. Do not check financial data into Git. Alerts, missing exports or invalid data leave the affected amounts unavailable. Compare only the recorded reporting period. The goal gap is calculated for JPY-only months, without converting foreign amounts. Connect reads only the fixed repository’s five allowlisted branch heads (including dev/battle-first-navigation) and the state of PR #61. Results are refreshed on demand and cached per worker for ten minutes; unavailable branches or PR state are null and do not mask other verified results. No private repository credentials, commit messages, PR descriptions, or contributor data are used.

Private connection settings
- MCP https://jhowxtdemlsmetcwhekr.supabase.co/functions/v1/mushiverse-connect/mcp
- Issuer https://mushiverse-connect-consent.onrender.com
- Use OAuth with operations.read only. Never paste a database key into ChatGPT.
- After MFA, compare mushiverse_report with the database aggregates for the same JST window. A successful health response only means the handler is enabled.

## Pending purchase claims
Raw null-environment pending claims remain in the database. The unresolved count excludes only exact isolated Sandbox 100-coin ledger matches with no Production event, credit or checkout authorization. `pendingClaimsRawUnknownEnvironment` and `pendingClaimsSandboxLedgerMatched` preserve the audit breakdown. No claim, ledger, wallet, or release setting is updated. For existing installations replace only the private snapshot function with `node snapshot-update.mjs` after reviewing its SQL; do not rerun OAuth initialization. Deploy the matching Connect operations module after verifying the private snapshot and access controls.
