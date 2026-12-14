# CORE360: Estimates & Invoicing

SENERGY360's own billing system (replaces Houzz Pro): estimates, invoices, payment schedules, monthly recurring billing, a client portal, ACH payment instructions with manual payment logging, expenses and a P&L. Next.js + TypeScript + Postgres (Prisma). See `docs/STAGES.md` for scope and the test checklist.

## Run it locally

Needs Node 20+ and Postgres 14+.

```bash
cp .env.example .env          # then fill in DATABASE_URL, OWNER_EMAIL, BANK_DETAILS_KEY, CRON_SECRET
npm install
npx prisma migrate deploy     # create tables
npm run db:seed               # company shell, owner user, services, expense categories, a made-up sample client
npm run dev                   # http://localhost:3000
```

Sign in at `/login` with OWNER_EMAIL. With no email provider, development mode shows the sign-in link on screen. Clients sign in at `/portal/login` with the email on their client record.

```bash
npm test          # unit tests (numbering, schedules, statuses, aging, recurring dates)
npm run typecheck
```

## Deploy (Vercel + Supabase or Neon)

1. Create a Postgres database; copy its connection string to `DATABASE_URL`.
2. Import this repo in Vercel; set every variable from `.env.example` (`SEED_SAMPLE=0` for production).
3. Run `npx prisma migrate deploy` and `npm run db:seed` once against the production database.
4. `vercel.json` runs `/api/cron/daily` at 7 AM Arizona time (recurring drafts, reminders, late flags). Vercel sends the `CRON_SECRET` automatically.
5. Optional custom domain such as `pay.senergy360.com`.

## Email

Off by default: every email lands in **Email outbox** with status NOT_CONFIGURED and nothing leaves the app. To turn it on, set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` (a verified sender domain). Needs Brian's OK first, since it emails real clients. In production, sign-in links need email to be on.

## Security notes
- Bank details: Settings → owner only, typed confirmation, AES-256-GCM encrypted, change logged (last 4 only) and staff alerted; optional notice to clients with open balances to confirm by phone. Shown only on the client's own invoice page or private link.
- Magic links are single-use, expire in 20 minutes, and need a button press, so email scanners can't use them up.
- Private invoice links can be revoked from the invoice page.
