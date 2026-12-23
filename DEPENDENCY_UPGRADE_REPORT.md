# SCANTY HOST — Dependency Upgrade Report

Date: 2026-12-23 · Repo: `g819480-ai/SCANTY-HOST` · Base: `main` @ `93d8822`
Branch: `chore/deps-upgrade-2026-12-23` · **Not deployed** (per instruction).

## Before → After (exact)

| Package | Before (`main`) | After (branch) | Notes |
|---|---|---|---|
| next | 15.5.29 | **16.5.3** (`^16.5.3`) | Turbopack default; middleware→proxy |
| react | 19.1.0 | **19.3.1** | |
| react-dom | 19.1.0 | **19.3.1** | |
| @whiskeysockets/baileys | 7.0.0-rc14 | **7.3.0** | rc → stable; via whatsmulti peer `>=7.0.0-rc14 <8` |
| mongodb | 6.12.0 | **7.10.1** | v8 assessed separately (below) |
| jose | 6.1.0 | **6.3.1** | HS256 + Google JWKS usage unchanged |
| pino | 9.6.0 | **10.4.0** | Not imported directly; Baileys dep `^9.6` nested remains |
| zod | 3.24.1 | **4.6.7** | Not imported in source; transitive vuln fixed |
| whatsmulti | 2.0.0 | 2.0.0 (unchanged) | Still latest; ESM, Baileys peer |
| bcryptjs | 3.0.2 | **3.0.3** (latest) | `hash/compare` unchanged |
| qrcode | 1.5.4 | 1.5.4 (unchanged) | Still latest |
| typescript (dev) | 5.7.2 | **5.9.3** | Latest 5.x stable (7.1.2 is `latest` tag — held back, see below) |
| @types/node (dev) | 22.10.2 | **22.20.8** | Latest 22.x (26.x held back — Node 22 runtime) |
| @types/react (dev) | 19.0.2 | **19.3.4** | |
| @types/react-dom (dev) | 19.0.2 | **19.3.0** | |
| @types/qrcode (dev) | 1.5.5 | **1.5.6** | |

Node: sandbox `v22.23.4`; `engines.node: 22.x` preserved. Next 16 requires Node ≥20.9 — satisfied.

## Vulnerabilities

**Before:** 4 (1 moderate, 2 high, 1 critical)
- `mongodb` **critical** — GHSA-qmhq-mh7j-xr7c (SRV validation redirect), GHSA-77w5-j825-v4qm (timeout exposes replies), GHSA-c5cf-gf4q-92vj (OIDC ENVIRONMENT confusion)
- `postcss <=8.5.22` **high** — GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-r28c-9q8g-f849 (via Next)
- `zod <4.6.6` **high** — GHSA-mrhx-c7xc-m3w5 (memory exhaustion)
- plus the moderate count from the same trees.

**After:** `npm audit` → **0 vulnerabilities** (also after clean `npm ci`).

## API-usage inspection (why each upgrade is safe)

- **Next 16:** App already uses async `cookies()` (`app/page.tsx`, `app/bots/page.tsx`) and `await context.params` (all `[id]`/`[sessionId]` routes) — the Next 15→16 async-request-API removal needs no code change. No `unstable_*`, no custom `webpack` config, no `next lint` — Turbopack-by-default build is unaffected. Icons/sitemap take no params. **One required change:** `middleware.ts` → `proxy.ts`, function `middleware` → `proxy` (official codemod change); build now reports `ƒ Proxy (Middleware)`.
- **React 19.3:** No deprecated APIs (`ReactDOM.render`, `defaultProps`, `findDOMNode` — none found). Next 16 peer `^19.0.0` satisfied.
- **Baileys 7.3.0:** App never imports Baileys directly — only via WhatsMulti (`lib/whatsapp.ts`: `WhatsMulti`, `mongoStorage`, `mongoLock`, events `qr`/`pairing.code`/`session.state`/`session.reconnecting`/`session.error`). WhatsMulti 2.0.0 declares peer `>=7.0.0-rc14 <8` and its compat layer guards Baileys v7 key types. Runtime import test: `makeWASocket` present. **Live WhatsApp pairing was NOT tested** (no credentials/number) — test on staging before deploy.
- **MongoDB 7.10.1:** Usage is `MongoClient` singleton (`lib/mongodb.ts`, options `{}`), `getDatabase()`, `ObjectId.isValid/new ObjectId`, and `startSession().withTransaction()` (engagement rewards, deploy wallet debit, Berrapay webhook) — all stable in v7. WhatsMulti adapter uses `findOne/updateOne/upsert` — stable. 7.9.x also fixes CVE-2026-126835.
- **jose 6.3.1:** `SignJWT`/`jwtVerify` HS256 (`lib/auth.ts`, `proxy.ts`) and `createRemoteJWKSet` + `jwtVerify<GoogleClaims>` (`lib/google-oauth.ts`) — unchanged API, runtime-tested.
- **zod 4.6.7 / pino 10.4.0:** Neither is imported in app source (verified by grep). Zod is a transitive dep whose high vuln is fixed by the bump; Pino comes via Baileys (`^9.6` nested copy remains under Baileys — expected, not a conflict). Both import-tested OK.
- **bcryptjs 3.0.3:** `hash(pw,12)`/`compare` in `lib/users.ts` — runtime-tested ($2b$12$).
- **qrcode 1.5.4:** `QRCode.toDataURL` in session route — runtime-tested.
- **whatsmulti 2.0.0:** Still latest. **TypeScript 7.1.2 / @types/node 26.x held back deliberately:** TS 7 is a new major (native port) and @types/node 26 targets Node 26 while production is Node 22.x — revisit when you move the runtime.

## MongoDB v8 compatibility (separate evaluation)

`mongodb@8.0.0` is now `latest` (bson ^8, connection-string-url ^8). Basic API test in isolation passed (`MongoClient`, `ObjectId.isValid`, `startSession` construct fine) and WhatsMulti's adapter calls are basic CRUD. **Not adopted now because:** v8 `engines.node >=22.24.0` vs your `22.x` pin / current 22.23.4 — Render/Vercel must be on Node ≥22.24 first. **Recommendation:** adopt 7.10.1 now (your target, security-fixed), then schedule v8 after confirming production Node ≥22.24, re-running the transaction paths.

## Preservation checklist

- WhatsApp bot + sessions (WhatsMulti unchanged, Baileys stable): code untouched.
- Google auth (`AUTH_GOOGLE_ID/SECRET`, JWKS verify): untouched, jose-tested.
- Berrapay + manual payments, wallet/referrals (`withTransaction` paths): untouched.
- AIC encrypted queue + NODE-02 routing (`app/api/aic/**`, `lib/aic-queue.ts`): untouched.
- Render management (`lib/render.ts`): untouched.
- Env var names (`MONGODB_URI`, `MONGODB_DB`, `AUTH_SECRET`, `ADMIN_EMAIL`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`): unchanged.
- Standalone build script (`next build && cp -R .next/static …`): unchanged and verified (`.next/standalone/server.js` produced).
- VPS worker code / infrastructure: untouched. No deploy performed.

## Changed files

- `package.json` — version bumps above (now `^` ranges; lockfile pins exact).
- `package-lock.json` — regenerated.
- `middleware.ts` → `proxy.ts` — Next 16 rename (function renamed to `proxy`; logic identical).
- `tsconfig.json`, `next-env.d.ts` — Next 16 auto-updates (`jsx: react-jsx`, route types imports).
- `.gitignore` — added `*.tsbuildinfo`.
- `DEPENDENCY_UPGRADE_REPORT.md` — this file.

## Tests actually run

| Check | Result |
|---|---|
| Baseline `npm install` + `npm audit` (main) | 4 vulns (1 mod, 2 high, 1 crit) |
| Baseline `npm run build` (Next 15.5.29) | ✅ exit 0 |
| Baseline `npx tsc --noEmit` | ✅ exit 0 |
| Upgraded `npm install` | ✅ 0 vulns |
| Upgraded `npm audit` | ✅ 0 vulns |
| Upgraded `npx tsc --noEmit` | ✅ exit 0 |
| Upgraded `npm run build` | ✅ exit 0, `ƒ Proxy (Middleware)` |
| Clean `rm -rf node_modules .next && npm ci` + audit + tsc + rebuild | ✅ all pass |
| Standalone smoke: `GET /login` → 200; `GET /admin` → 307→/login; `GET /api/health` → 503 graceful (no Mongo URI in sandbox) | ✅ |
| Node runtime tests: jose sign/verify + JWKS construct, bcrypt hash/compare, qrcode toDataURL, zod v4 parse, pino, WhatsMulti/Baileys imports | ✅ |
| MongoDB v8 isolated construct test | ✅ basic API (not adopted — Node engine) |
| Live WhatsApp pairing / Mongo-backed flows / Berrapay webhook | ⚠️ **NOT run** — no credentials in sandbox; verify on staging |

## Remaining issues / next steps

1. **Staging smoke test required** before merge/deploy: WhatsApp QR + pairing code, Google login, Berrapay webhook, wallet transaction.
2. **MongoDB v8:** schedule after Node ≥22.24 confirmed on Render/Vercel.
3. **TypeScript 7 / @types/node 26:** revisit with a future runtime-major move.
4. `npm` itself notes 12.2.3 available (sandbox tooling only — not a project dep).
