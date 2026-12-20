# Estimates & Invoicing: build list

Source spec: "SENERGY360 Invoicing App, Feature Spec" (Claude Doc, Nov 24 2026). There are no stages (Brian, 2026-12-20): every CORE360 module, this one included, is built at the same time until the app is complete, and Brian tests each part as it is built. The headings below group the work; they are not a build order. The file keeps its name so existing links still work.

## Built (PR 1): billing that replaces Houzz Pro day to day

- Clients (two contacts, billing address) and projects, numbered CLI-0001 / PRJ-0001.
- Services catalog from the CRM workbook (CDF, OWR, TRV, D2B, HAB...).
- Estimates and change orders: lines (qty x unit x rate, group headers), payment split, send for approval, client approves on the portal with a typed name (name, time and IP stored), or staff record a signed agreement. Approved estimates set the contract value.
- Invoices in the IN-10079 layout: company block, bill-to, project title bar, group headers, billing basis under each line ("percentage payment : 50% payment"), totals, payment cards, terms, memo.
- Billing bases: fixed, % of contract, qty x rate (hours), $/SF x area. Contract value, billed to date and remaining shown per estimate and project.
- Payment schedules: one payment by default, deposit + balance, any number of payments, reorder; last line absorbs rounding. Locked once issued; void, or void and reissue.
- Monthly recurring billing: amount, first date (signing), day of month, minimum months, "then until" event, pause/resume (extends schedule), end. Drafts each month for review, or sends automatically.
- Client portal (magic-link sign-in, no passwords): all projects, estimates, invoices, balances, payment history; per-document private links that work without sign-in and can be revoked; comments both ways; Download PDF (print).
- Payments (Phase 1): ACH instructions on the client's invoice page only; check payee/address; "I've sent payment" button creates a pending notice; staff log payments (ACH, wire, check, cash) with reference; receipt email; balances update at once.
- Reminders 3 days before, on the due date, and 3/7/14 days late; per-invoice off switch. Late-payment flag on the project at 30 days (setting).
- Staff notices: viewed, comment, client reports payment, estimate approved, monthly draft ready.
- Accounting start: expenses by category (CRM workbook categories, with a tax-line field for the accountant) and a cash-basis Profit & Loss by month. Reports: P&L, AR aging, payments received, billed vs contract. All export to CSV.
- Roles: owner (settings, bank details, users), staff, bookkeeper (payments, expenses, reports).
- Email outbox: every email is recorded; nothing is sent until an email provider is configured.

### Done when (Brian's test)
1. Sign in by email link; set company details and bank details in Settings.
2. Add a client and project; create an estimate, send it, approve it from the client portal.
3. Bill 50% of it; split into deposit + balance; issue it. Number reads IN-MMDDYYYY.
4. Open the client link on a phone: layout matches the Houzz invoice; ACH box shows; "I've sent payment" works.
5. Log a partial payment, then the rest: status moves Sent → Partly paid → Paid; receipt is in the outbox.
6. Set up the Roberts-style series ($10,000/month, 9 months, then until permits issued); draft month 1 and 2.
7. Re-enter Vail Canyon IN-10079 with its Houzz number, void it, reissue as IN-102326 (type the number).
8. Add a few 2026 expenses; download the P&L CSV and check it with the accountant.

## Accounting (Brian, Dec 14: "accounting is important")
- Chart of accounts and a double-entry journal posted automatically from invoices, payments, expenses, credits.
- Balance sheet (cash, accounts receivable, liabilities, equity), P&L on cash and accrual basis, by year from 2026.
- Year-end package for the accountant (P&L, balance sheet, general ledger, 1099 vendor totals) as CSV/PDF.
- Bank statement CSV import and matching (suggests matches by amount and invoice number).
- QuickBooks Online plug-in: one-way push of customers, invoices, payments, expenses (as Houzz does), so the accountant can keep using their software.
- Retainers and project credits; overpayments become credits.
- Strategy Session credit ($500, expires 30 days after the session, applies to the first main-service invoice) — pending Brian's OK.
- $/SF fee lines with a minimum fee (D2B $34/SF, $50,000 min; HHDS & BSI $12/SF, $15,000 min) — pending Brian's OK.

## Online payments, time log and Houzz import
- Stripe online payments (card and ACH), fees per project, webhooks, failed-ACH and dispute alerts.
- Time Log (client, project, activity, source such as Zoom/email, review flag) feeding monthly invoices, replacing the Time & Billing tracker sheet.
- Houzz data import for all clients (PDFs + CSV per project), then cancel Houzz.
- Server-rendered PDF attachments; e-sign audit certificate.

## Design plug-ins (study): SketchUp and Polycam
Separate from billing; see `docs/PLUGINS.md`. Built: model/scan links with measured area on each project, Settings → Design plug-ins, and the CORE360 Link SketchUp extension (tag with product IDs, export takeoff CSV).

### Done when (Brian's test)
1. On a project, add a Polycam share link and a SketchUp/Trimble Connect link with a floor area; both list with the right source; remove one.
2. Install CORE360 Link in SketchUp, tag two components with product IDs, export the takeoff CSV and open it in Sheets.
3. Install Polycam's "Import from Polycam" extension and pull one scan into SketchUp.
