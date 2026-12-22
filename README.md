# URL Shortener

Production-oriented URL-shortening platform. pnpm monorepo: Hono API on Cloudflare Workers,
React + Vite web app, shared Zod schemas/constants, Drizzle ORM on Neon PostgreSQL via Hyperdrive.

> Status: **Stage 9 (account settings)**. Guests and users can shorten links and get QR codes; users can register, log in, manage links, see click statistics, and manage their account (profile, password, devices, deletion). Deployment hardening is still to come.

## Layout

| Path            | Purpose                                                        |
| --------------- | -------------------------------------------------------------- |
| apps/api        | Hono API (Workers). Modules in src/modules, DB in src/db       |
| apps/web        | React + Vite + Tailwind + React Router + TanStack Query        |
| packages/shared | Zod schemas, API types, constants (source-only, no build step) |

## Getting started

Requires Node >= 22 and pnpm 9.

    pnpm install
    pnpm dev:api    # http://localhost:8787
    pnpm dev:web    # http://localhost:5173 (proxies /api to the API)

## Scripts

    pnpm format | format:check | lint | typecheck | test | build
    pnpm check      # format:check + lint + typecheck + test

## API

- GET /api/v1/health: liveness, never touches the database
- GET /api/v1/health/ready: readiness, runs select 1 (503 when the database is unreachable)

- POST /api/v1/guest/session: start (or resume) a guest session
- GET /api/v1/guest/me: current guest session (401 without a valid cookie)
- POST /api/v1/urls: shorten a URL (starts a guest session on first use, after validation)
- GET /api/v1/urls: the caller's own links (guest or user). Query: page, pageSize, q (matches
  destination or short code), status (active | disabled | expired), sortBy (createdAt |
  originalUrl), sortOrder (asc | desc)
- GET /api/v1/urls/summary: counts of the caller's links by status
- GET | PATCH | DELETE /api/v1/urls/:id: read, edit (originalUrl, isActive, expiresAt; the short
  code is immutable) or delete one of the caller's own links. Other people's links, unknown ids
  and malformed ids all answer 404, so ids cannot be probed. Edits take effect on the redirect
  immediately (there is no cache yet)
- POST /api/v1/auth/register, POST /api/v1/auth/login: create an account / sign in. If a valid guest
  cookie is sent, the guest's links are claimed in the same transaction (response includes
  claimedUrlCount) and the guest cookie is cleared
- POST /api/v1/auth/logout (204, revokes the session server-side), GET /api/v1/auth/me
- GET /api/v1/urls/:id/analytics?days=7|30|90: click statistics for one of the caller's links
  (totals, a zero-filled daily series, and top devices, browsers, operating systems, referrers
  and countries for the range)
- GET /api/v1/urls/:id/qr?format=svg|png&size=128..1024&download=1: the link's QR code, generated
  on demand (see "QR codes" below). Owner-only, like every per-link endpoint
- PATCH /api/v1/users/me: update the display name and/or email (changing the email needs the
  current password)
- POST /api/v1/users/me/password: change the password (needs the current one); signs out every
  other session
- DELETE /api/v1/users/me: permanently delete the account and everything it owns (needs the
  password)
- GET /api/v1/auth/sessions: the user's live sign-ins; DELETE /api/v1/auth/sessions/:id revokes
  one, DELETE /api/v1/auth/sessions revokes all others
- GET /:code: 302 redirect. 404 for unknown or disabled links, 410 for expired ones

Guest sessions: a 256-bit random token is set in an HttpOnly cookie; only its SHA-256 hash is
stored. The session id is always derived server-side from that cookie. Unsafe requests with a
foreign Origin header are rejected (CSRF defence), and CORS allows only WEB_ORIGIN.

Authentication: passwords are hashed with Argon2id (OWASP parameters m=19 MiB, t=2, p=1, encoded
in each hash) using @noble/hashes, because WebAssembly implementations such as hash-wasm are
blocked by the Workers runtime. Session tokens are 256-bit random values in an HttpOnly cookie;
only their SHA-256 hash is stored. Login answers identically (and takes the same time) for unknown
accounts and wrong passwords. Hashing costs roughly 0.2 s of CPU per attempt, so this needs the
Workers Paid plan (the free plan's 10 ms CPU limit is far too low).

Abuse protection: per-IP rate limits via Cloudflare rate-limit bindings (writes 20/min, reads and
redirects 120/min, register/login 10/min, health exempt; limits are per Cloudflare location and fail open if the limiter
errors). Request bodies are capped at 16 KB. Exceeding a limit returns 429 with Retry-After.

All responses use `{ data }` on success and `{ error: { code, message } }` on failure.

## Database and Hyperdrive

- **Runtime**: the Worker connects through the HYPERDRIVE binding with a request-scoped postgres.js
  client (src/db/client.ts). No global pools.
- **Local dev**: wrangler.jsonc sets localConnectionString (default: local Postgres on :5432).
- **Production**: create a Hyperdrive config pointing at the Neon _direct_ connection string
  (wrangler hyperdrive create), then put its id in env.production.hyperdrive in wrangler.jsonc.
- **Migrations**: run outside the Worker with drizzle-kit, using DATABASE_URL_MIGRATIONS
  (see apps/api/.dev.vars.example):

      cd apps/api && pnpm db:generate && pnpm db:migrate

## Configuration

Worker vars (apps/api/wrangler.jsonc): APP_ENV, WEB_ORIGIN (the one allowed browser origin) and
SHORT_URL_BASE (public base URL of short links). Replace the REPLACE_WITH_* placeholders in
env.production before deploying. The cookie uses SameSite=Lax, so the web app and API must be on
the same site (e.g. app.example.com and api.example.com).

## Analytics

Each human click on a short link records one row in click_events and increments that day's
counter in daily_url_stats, both in a single transaction, so the daily totals always equal the
events. Dashboards read the cheap daily counters; breakdowns read the (indexed) events.

- **Off the critical path.** Recording happens after the redirect is sent (waitUntil) and the
  database connection is kept open until it finishes. A failure never affects the visitor.
- **Not guaranteed durable.** waitUntil is best-effort: if the runtime is torn down or the
  database is unreachable, the click is lost (one retry is attempted for transient errors and
  failures are logged). Counts are therefore approximate, and the UI says so. A durable queue
  (Cloudflare Queues) is the upgrade path once volume or accuracy needs justify it.
- **Privacy.** No IP address, raw User-Agent or full referrer URL is ever stored. Country comes
  from Cloudflare's own geolocation (request.cf.country), the referrer is reduced to a host, and
  the browser, OS and device category come from parsing the User-Agent (bowser, MIT).
- **What counts.** Crawlers, link-preview fetchers (Slack, Facebook, ...) and requests with no
  User-Agent are detected (isbot) and not counted. HEAD requests and redirects that do not
  succeed (unknown, disabled or expired links) are not counted either.
- **Days are UTC.** Unique visitors are not tracked.

## QR codes

Generated on demand and never stored: the same link always yields the same bytes. The code
encodes the SHORT url (not the destination), so editing, disabling or expiring a link keeps
already-printed codes working. Owners can fetch the code of their own link in any state.

- **Formats.** SVG (vector, default) and PNG (1-bit grayscale). Both are rendered by small
  dependency-free renderers in apps/api/src/lib/qr from the matrix produced by uqr (MIT); the
  SVG is built purely from the boolean matrix, so it contains no user text, scripts or links.
- **Sizing.** PNGs use a whole number of pixels per module (crisp edges scan best). `size` is a
  target: the result is the nearest whole-pixel size, within half a module of the request, so it
  can be slightly larger or smaller. Level M error correction and the 4-module quiet zone the
  QR specification requires are always used.
- **Verified by decoding.** Tests decode the output with a real QR decoder (jsQR) and read PNGs
  with an independent PNG decoder (pngjs); both are dev-only dependencies.
- **Headers.** Private caching only, a restrictive Content-Security-Policy, nosniff, and an
  attachment filename when download=1.

## Account settings

- **Sensitive actions re-check the password**: changing the email or password and deleting the
  account all require the current password, so a stolen session alone cannot take an account
  over or destroy it. A wrong password is a field-level 400, not a 401, so the UI never mistakes
  it for being signed out. All of these endpoints share the strict credential rate limiter.
- **Password change** hashes the new password, then, in one transaction, stores it and revokes
  every other session. The device making the change stays signed in.
- **Devices.** Each session stores a coarse label such as "Chrome on macOS" (parsed from the
  User-Agent when signing in); the raw User-Agent and the IP address are never stored. "Last
  active" is refreshed at most hourly, in the background, so sessions do not cost a write per
  request. Revoking a session is scoped to its owner and answers 404 for anyone else's.
- **Account deletion** cascades in the database: sessions, links, click events and daily stats
  are deleted with the user, so their short links stop working immediately. A guest session the
  user had claimed is kept, with the claimer cleared. This is irreversible.

## Web app

apps/web is organised by feature (src/features/shorten-url). It validates input with the same
shared Zod schema as the API, calls the API only through src/services, and uses TanStack Query for
server state. In development Vite proxies /api to the Worker, so requests are same-origin.

## Schema

Tables (apps/api/src/db/schema): users, auth_sessions, anonymous_sessions, urls, click_events,
daily_url_stats. UUID primary keys, timestamptz timestamps, snake_case names.

- A URL has exactly one owner, enforced by the CHECK constraint urls_single_owner_check.
- Session tokens are stored only as hashes. Raw IP addresses are never stored.
- Short-code length, max URL length and device categories come from packages/shared, so the
  database and the validation schemas share one source of truth.
- Integration tests (apps/api/test/db) run the committed migrations against an in-process
  PostgreSQL (PGlite). Change the schema, then run pnpm db:generate and commit the migration.

## Conventions

kebab-case files (auth.service.ts), Prettier config at the repo root, TypeScript strict mode,
ESLint strict-type-checked. TypeScript is pinned to 6.x until typescript-eslint supports 7.
