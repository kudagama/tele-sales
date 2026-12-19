# ReferralHub | Tele-Sales Referral Management System

Contact Center Officers create, claim and close TeleLife/TeleHealth referrals. A confirmed sale is credited to the officer who closes it, while the original referrer is recorded separately.

## Configure MongoDB Atlas

1. Use your authorized existing MongoDB Atlas cluster. Create a dedicated database user with read/write access to a new database named `referralhub`. Configure Atlas network access for your approved application hosting/network. Do not expose the database unnecessarily.
2. In Atlas, obtain the application connection string for the MongoDB driver. Do **not** commit or share the URI or credentials.
3. Set the following **server-side** environment variables in Vercel (or create an ignored `.env.local` for local development, using `.env.example` as a template).

| Name | Value |
|---|---|
| `MONGODB_URI` | Your private Atlas connection string |
| `MONGODB_DB` | `referralhub` (or your chosen database name) |
| `RMS_BOOTSTRAP_TOKEN` | A private, randomly generated setup token of at least 32 characters |

Generate a setup token locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use a MongoDB replica set such as Atlas because atomic claim/opt-out workflows use transactions. Collections and indexes are initialized automatically after a connection. Do not configure a static output directory: this version is a Next.js server application with API routes.

## First sign-in

- Deploy the updated GitHub repository to Vercel using the Next.js framework preset and default build command. Set the private variables before redeploying. For a previously configured static export, remove the `out` output-directory override.
- Open the app. When the database is empty, use the one-time setup screen to enter the private setup token, Manager ID, display name and a strong password (at least 12 characters).
- Once the Manager account exists, the setup endpoint refuses subsequent setup requests. Remove `RMS_BOOTSTRAP_TOKEN` from Vercel after initialization and redeploy.
- Sign in as Manager and open **Users** to create Contact Center Officer and Team Leader accounts. Distribute strong initial passwords via an authorized secure channel.
- Sign out and sign in with an officer account to create or claim referrals. The Manager can view All referrals, All sales and Reports. A Team Leader can assign/reassign active referrals. A Contact Center Officer can both refer and convert.
- No default users or passwords are included. Browser-local demo records are not imported.

## Local development

Requires Node.js 22+, a configured MongoDB replica set, and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. If the URI is missing, the UI displays a connection/configuration error rather than falling back to local demo data.

```bash
npm test
npm run typecheck
npm run build
npm start
```

For an isolated integration test, use a **new, empty test database** for the running local test server, set `RMS_TEST_BOOTSTRAP_TOKEN` to that server's private bootstrap token, then run `npm run test:mongo`. This script accepts only a localhost URL and creates fictional accounts and referrals. Do not run it against your operational database.

## MongoDB collections

- `users`: officer ID, name, role, salted scrypt password hash
- `sessions`: hashed opaque session tokens, expiry (8 hours), automatic TTL cleanup
- `login_attempts`: persistent login throttle with TTL
- `referrals`: individual referral records, assignment, status, activity history, separate `createdBy` and `convertedBy`, confirmed sale reference
- `opt_out`: customer contact opt-outs
- `workspace_meta`: sequence and transactional workflow coordination

The API checks authenticated roles and derives the sale credit from the authenticated handling officer. A transaction serializes mutations across app instances, an updated-at check rejects stale forms, and a unique normalized sale-reference index prevents duplicate credit. Unclaimed referrals show masked phone and notes to unrelated officers. Browser data is refreshed automatically while idle and after updates.

## Operational scope

This is a MongoDB-backed application foundation, **not authorization to process real SLT customer information**. Until the organization approves it, use fictional data only. Review account lifecycle/password reset, SSO/MFA, least-privilege deployment credentials, backups, audit retention, secure logging, monitoring, privacy and security controls with the organization before production use. The current implementation provisions accounts but does not yet include a self-service password reset or account deactivation UI. Confirm policy terms, consent, sales evidence and retention rules. This app records referral and confirmed-sale references; it does not enroll customers, authorize claims, or connect to SLT billing/policy systems. Workload/report fetches currently load the user's visible records; pagination and load tests are recommended for larger volumes.

## Structure

- `app/page.tsx` — responsive workspace, login/setup, manager accounts, referrals and reports
- `app/api/auth/route.ts` — login, logout, one-time setup
- `app/api/workspace/route.ts` — role-checked workspace API and user provisioning
- `lib/server/` — MongoDB connection, auth and transactional workflow
- `lib/referrals.ts` — shared business rules and presentation utilities
- `tests/` — domain and isolated Mongo integration checks
