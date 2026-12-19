# ReferralHub | Tele-Sales Referral Management System

A functional first-phase demonstration for a contact center insurance referral workflow. Contact center agents identify an interested customer and record consent, then the Tele-Sales team handles product explanations, follow-ups and sales outcomes.

## Run locally

Requires Node.js 22+ and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The workspace starts as a demo Team Leader. Use the role switch in the sidebar to try Contact Center Agent, Tele-Sales Agent and Manager views.

```bash
npm test
npm run typecheck
npm run build
```

## Demo workflow

1. Switch to Contact Center Agent (CC01), create a referral with fictional details and consent.
2. Switch to Team Leader, open the referral queue, and assign the referral to TS01 or TS02.
3. Switch to the assigned Tele-Sales Agent, open the referral, and update the call outcome. Schedule a follow-up if needed. Converted status requires a confirmed sale reference.
4. Switch back to the referrer to track its progress or to Manager to view analytics and export reports.

Features: role-specific views, customer callback consent, TeleLife/TeleHealth/Both product selection, duplicate active referral detection, assignment, status transitions, follow-up date/time validation, opt-out, activity history, searchable and filterable lists, in-app attention notices, aggregate dashboards, CSV export, responsive layout, and illustrative sales scripts.

## Deploy to Vercel

Import this repository, choose the Next.js preset, keep the default build command (`npm run build`), and deploy. The project uses a static Next.js export. No environment variables or external services are required for this demo. The custom domain and deployment have not been configured by this repository.

## Important scope and production requirements

- **This is a browser-local demonstration, not an authorized production system.** It contains synthetic seed records. Changes persist in the same browser's localStorage; they are not shared across devices or agents.
- Role switching is a UI simulation, not authentication or a secure access-control boundary. Never enter real customer information or insurance/policy details.
- Real deployment requires organization-approved authentication, database/API (e.g. Supabase PostgreSQL), server-side authorization, secure audit logs, retention and opt-out rules, approved insurance scripts, and verified policy terms.
- Confirm the assignment process, SLA and conversion evidence requirements with the operation owner before implementing production rules. A recorded conversion is only a manually entered confirmed-sale reference; this application does not enroll customers, verify policies or approve claims.
- No SLT system integration, live insurance tariffs, credentials, actual notifications, or real customer data are included.
- The UI is intentionally visually distinct, with a blue/green palette and an original ReferralHub identity. This is not an official SLT application.

## Structure

- `app/page.tsx` — responsive workspace, forms, reports and role simulation
- `app/globals.css` — UI styling
- `lib/referrals.ts` — referral model, access simulation, validation, workflow, metrics and CSV
- `tests/referrals.test.ts` — workflow and business-rule tests
