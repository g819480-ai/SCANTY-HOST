# SCANTY HOST Developer API Security Assessment

**Assessment date:** 2026-12-29  
**Scope:** Versioned Developer API, customer dashboard key management, deployment and webhook integration.

## Release decision

**Not production-ready until the infrastructure actions in this report are verified.** The application changes intentionally do not claim that Vercel WAF, distributed edge rate limiting, private NODE-01/NODE-02 networking, alert routing, or production deployment verification are complete. The API should remain disabled or protected by an environment-level feature flag until those controls are confirmed.

## Controls implemented in code

- API keys are generated with cryptographically secure random bytes, stored as SHA-256 hashes, and displayed only once. Revocation and regeneration invalidate prior keys.
- Every versioned endpoint requires a Bearer API key, resolves the customer owner, and queries deployments with both `userId` and deployment identifier. This prevents cross-customer IDOR access.
- Deployment creation uses the existing MongoDB transaction pattern: wallet balance is checked and debited atomically, a transaction record is written, the deployment is created, and the encrypted AIC job is queued on NODE-02. Duplicate requests require an `Idempotency-Key` and return the original deployment without a second charge.
- API deployments use the existing encrypted worker queue and do not create a second worker system. Worker credentials and encrypted payloads are never returned by public endpoints.
- Session IDs are accepted only as deployment input and are not included in public deployment responses, logs, audit responses, or webhook payloads.
- Request values are treated as strings and bounded by length/format validation. MongoDB filters use fixed field names and do not accept caller-supplied operators.
- API responses are `no-store` and include `nosniff`, `DENY`, strict referrer, and restrictive CSP headers.
- A distributed, MongoDB-backed request counter is used for API usage/rate enforcement. The application limit is 120 requests per minute per customer.
- Webhook URLs must be HTTPS. Payloads are signed with HMAC-SHA256 using `timestamp.rawBody`; delivery records store status but never the webhook secret.
- Existing AIC worker endpoints continue to require an authenticated worker token and encrypted AES-256-GCM payloads. No public endpoint exposes direct NODE-01/NODE-02 addresses.

## Required infrastructure actions before public launch

1. **Vercel WAF/DDoS:** Enable the Vercel Firewall/WAF for `scanty-host.vercel.app` (or the production custom domain) with managed rules, bot protection, and a rule limiting `/api/v1/*` abusive traffic. Confirm the project is on a plan/configuration that provides the required protection.
2. **Distributed rate limiting:** For multi-region production, move the MongoDB counter to an edge-safe shared rate-limit service or Vercel-supported distributed store and configure limits by API key plus IP. MongoDB auditing remains useful for usage history but should not be the only edge throttle under sustained attack.
3. **Worker isolation:** Confirm NODE-01 and NODE-02 accept traffic only from the private worker egress path and never expose manager/worker ports to the public internet. Rotate `AIC_WORKER_TOKEN` and `AIC_QUEUE_ENCRYPTION_KEY` if either has ever been exposed.
4. **Secrets:** Store all API, MongoDB, Berrapay, worker, and OAuth secrets only in Vercel encrypted environment variables or the approved secret manager. Remove secrets from logs, preview variables, shell history, and repository files.
5. **Monitoring and alerts:** Add administrator alerts for repeated invalid-key failures, rate-limit spikes, deployment charge failures, webhook delivery failures, worker authorization failures, and unusual deletion/restart volume. Retain security events with redacted IPs and no credentials.
6. **Dependency scanning:** Run `npm audit --omit=dev`, Dependabot or equivalent, and a lockfile review in CI on every pull request and at least weekly. Do not deploy on high/critical runtime dependency findings without an approved exception.
7. **Production verification:** Deploy through the existing Vercel project only, verify the production URL, run authenticated integration tests with a disposable customer, verify Berrapay/wallet invariants, and confirm existing WhatsApp hosting still works. Do not use a new repository, worker, VPS, or deployment architecture.

## Test plan required for sign-off

- Invalid, revoked, malformed, expired, and missing API keys return 401 without leaking account existence.
- A valid key cannot read, restart, delete, or retrieve logs for another customer’s deployment, including guessed IDs.
- Replaying the same `Idempotency-Key` does not create a second bot, worker job, or wallet debit; concurrent duplicate requests are tested.
- Insufficient wallet funds return 402 and leave balance and transaction history unchanged.
- Deployment deletion/restart is restricted to the owner and uses the existing queue.
- Session IDs, encrypted payloads, credentials, worker identifiers, node identifiers, and private runtime paths are absent from all public responses and webhook payloads.
- Rate limits work across multiple application instances and do not allow a single key/IP to exhaust the database.
- Webhook signatures reject altered bodies, altered timestamps, stale timestamps, and wrong secrets; delivery retries and failure alerts are verified.
- XSS payloads in project names, webhook URLs, and error messages are rendered inert; NoSQL operator payloads are rejected.
- Dependency audit and production build pass; existing auth, Berrapay, wallet, worker, deployment, and WhatsApp flows pass regression tests.

## Current verification

- `npm ci`: passed with 0 reported package vulnerabilities in the installed dependency audit.
- `npm run build`: run after implementation; any failure must be resolved before merge.
- Production deployment and live endpoint verification: **not performed by this change**.

## Residual risk

The API must not be described as operational until the infrastructure checklist and test plan are completed against the production Vercel project and the existing NODE-02 worker. In particular, application code cannot itself enable Vercel WAF policies or prove private worker network isolation.
