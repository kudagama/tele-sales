# ReferralHub | Tele-Sales Referral Management System

A functional first-phase demonstration for a contact center insurance referral workflow. Contact Center Officers identify interested customers, create referrals and also perform Tele-Sales. The officer who closes a confirmed sale receives its sale credit; the original referring officer remains separately recorded.

## Run locally

Requires Node.js 22+ and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The workspace starts as a demo Team Leader. Use the role switch in the sidebar to try Contact Center Officer, Team Leader and Manager views.

```bash
npm test
npm run typecheck
npm run build
```

## Demo workflow

1. Switch to Contact Center Officer (CC01), create a referral with fictional details and consent.
2. Switch to another Contact Center Officer (CC02), open the shared referral queue, and claim the available referral. Alternatively the Team Leader can assign it.
3. As the handling officer, record customer contact, follow up if needed, and mark Converted with a unique confirmed sale reference. The system derives the sale credit from the logged-in demo officer, not the referring officer.
4. CC02 sees the sale under My sales. CC01 sees the outcome under My referrals, without receiving CC02's sales credit. Managers see both referral contribution and sales credited in Reports. Closed sales cannot be claimed or changed.

The Team Leader can assign or reassign active referrals, but cannot convert a referral on another officer's behalf. An officer can also claim and convert their own referral. The earlier fictional demo records are migrated to the new role structure and legacy sale attribution is retained using the former assigned officer.

Features: role-specific views, customer callback consent, TeleLife/TeleHealth/Both product selection, duplicate active referral detection, shared queue, exclusive in-browser claim, assignment/reassignment, sale attribution, status transitions, follow-up date/time validation, opt-out, activity history, searchable and filterable lists, in-app attention notices, aggregate dashboards, CSV export, responsive layout, and illustrative sales scripts.

## Deploy to Vercel

Import this repository, choose the Next.js preset, keep the default build command (`npm run build`), and deploy. The project uses a static Next.js export. No environment variables or external services are required for this demo. The custom domain and deployment have not been configured by this repository.

## Important scope and production requirements

- **This is a browser-local demonstration, not an authorized production system.** It contains synthetic seed records. Changes persist in the same browser's localStorage; they are not shared across devices or agents.
- Role switching is a UI simulation, not authentication or a secure access-control boundary. Never enter real customer information or insurance/policy details.
- Real deployment requires organization-approved authentication, database/API (e.g. Supabase PostgreSQL), server-side authorization, transactional claim and unique conversion enforcement across agents, secure audit logs, retention and opt-out rules, approved insurance scripts, and verified policy terms.
- Confirm the assignment process, SLA and conversion evidence requirements with the operation owner before implementing production rules. A recorded conversion is only a manually entered confirmed-sale reference; this application does not enroll customers, verify policies or approve claims.
- No SLT system integration, live insurance tariffs, credentials, actual notifications, or real customer data are included.
- The UI is intentionally visually distinct, with a blue/green palette and an original ReferralHub identity. This is not an official SLT application.

## Structure

- `app/page.tsx` — responsive workspace, forms, reports and role simulation
- `app/globals.css` — UI styling
- `lib/referrals.ts` — referral model, access simulation, validation, workflow, metrics and CSV
- `tests/referrals.test.ts` — workflow and business-rule tests
