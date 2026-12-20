# CORE360 app

CORE360 is SENERGY360's app for running the SENERGY360 CORE Design Framework. This repo starts with the **Estimates & Invoicing** module, which replaces Houzz Pro for billing. Other CORE360 modules (materials library, projects, portal, estimator) share the same database and join this repo later, following the Starter Kit BUILD-SPEC.

## Read first
- `docs/STAGES.md`: what is built, what comes next, and the "Done when" checks Brian tests.
- `prisma/schema.prisma`: the data model. Tables follow the SENERGY360 CRM data workbook (Services, Clients, Projects, Proposals/Estimates, Billing schedule, Invoices, Payments, Expenses).

## Rules
- Money is integer cents. Dates that are calendar days (issue, due, received) are Postgres DATE, handled as UTC midnight; "today" uses APP_TIMEZONE.
- Issued invoices and approved estimates are locked. Corrections are void-and-reissue or a change order. Every change writes `audit_log`.
- Invoice numbers: `IN-` + issue date as MMDDYYYY, `-02`, `-03` for more the same day. Imported Houzz invoices keep their own numbers.
- Bank details live only in Settings, encrypted with BANK_DETAILS_KEY. Never put them in code, seed files, docs, emails, logs or CSV exports.
- No real client data in the repo or seed. Pilots (Vail Canyon, Roberts) are entered in the running app by Brian.
- Nothing sends email unless an email provider is configured; every email goes through `email_outbox`. Ask Brian before adding a paid service or turning on email.
- Never present products as health claims. Use "enclosure", not "envelope".
- Schema changes go through Prisma migrations in `prisma/migrations`.
- There are no stages (Brian, 2026-12-20): every module is built at the same time until CORE360 is complete. Brian tests each part himself as it is built.
