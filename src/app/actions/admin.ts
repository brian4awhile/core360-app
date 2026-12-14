"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { nextNumber } from "@/lib/counters";
import { str, int, bool, date, cents, opt } from "@/lib/form";
import { sealBankDetails } from "@/lib/bank";
import { appUrl, notifyStaff, sendEmail } from "@/lib/email";
import { today } from "@/lib/dates";
import { listInvoices } from "@/lib/ledger";

const back = (path: string, kind: "ok" | "err", msg: string) => redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);

export async function saveCompany(fd: FormData) {
  const u = await requireStaff(["OWNER"]);
  await db.organization.update({
    where: { id: u.orgId },
    data: {
      name: str(fd, "name"),
      legalName: str(fd, "legalName"),
      contactName: str(fd, "contactName"),
      phone: str(fd, "phone"),
      email: str(fd, "email"),
      addressLine1: str(fd, "addressLine1"),
      city: str(fd, "city"),
      state: str(fd, "state"),
      postalCode: str(fd, "postalCode"),
      licenseNumber: str(fd, "licenseNumber"),
      logoUrl: str(fd, "logoUrl"),
      defaultTermsDays: int(fd, "defaultTermsDays", 10),
      defaultTermsText: str(fd, "defaultTermsText"),
      lateFlagDays: int(fd, "lateFlagDays", 30),
      checkPayee: str(fd, "checkPayee"),
      checkMailingAddress: str(fd, "checkMailingAddress"),
    },
  });
  await audit(u.orgId, u.email, "org.update", "organization", u.orgId);
  back("/settings", "ok", "Company settings saved");
}

/**
 * Owner only. Stored encrypted; the change is logged (without the numbers),
 * and clients with open balances get a heads-up to confirm by phone.
 */
export async function saveBankDetails(fd: FormData) {
  const u = await requireStaff(["OWNER"]);
  if (str(fd, "confirm") !== "CHANGE") back("/settings", "err", "Type CHANGE to confirm the new bank details.");
  const d = { bankName: str(fd, "bankName"), accountName: str(fd, "accountName"), routingNumber: str(fd, "routingNumber"), accountNumber: str(fd, "accountNumber") };
  if (!/^\d{9}$/.test(d.routingNumber)) back("/settings", "err", "Routing number must be 9 digits.");
  if (!/^\d{4,17}$/.test(d.accountNumber)) back("/settings", "err", "Account number must be 4 to 17 digits.");
  const org = await db.organization.findUniqueOrThrow({ where: { id: u.orgId } });
  const hadDetails = !!org.bankDetailsCipher;
  await db.organization.update({ where: { id: u.orgId }, data: { bankDetailsCipher: sealBankDetails(d), bankDetailsUpdated: new Date() } });
  await audit(u.orgId, u.email, "org.bank_details_changed", "organization", u.orgId, { last4: d.accountNumber.slice(-4) });
  await notifyStaff(u.orgId, "Bank details changed in CORE360", `${u.email} changed the ACH bank details (account ending ${d.accountNumber.slice(-4)}). If this wasn't you, sign in and change them back now.`);
  if (hadDetails && bool(fd, "notifyClients")) {
    const open = (await listInvoices({ orgId: u.orgId, status: { in: ["SENT", "VIEWED"] } })).filter((i) => i.balanceCents > 0);
    const clients = await db.client.findMany({ where: { id: { in: [...new Set(open.map((i) => i.clientId))] } } });
    for (const c of clients) {
      for (const to of [c.primaryEmail, c.secondaryEmail].filter(Boolean)) {
        await sendEmail({
          to,
          subject: `${org.name}: please confirm payment details by phone`,
          body: `Hello ${c.primaryFirstName},\n\nOur payment instructions have been updated. For your security they are only shown on your invoice page, never in email:\n${appUrl("/portal")}\n\nBefore your next payment, please call ${org.phone || "us"} to confirm them.\n`,
          kind: "bank_change_notice",
        });
      }
    }
  }
  back("/settings", "ok", "Bank details saved (encrypted).");
}

export async function addUser(fd: FormData) {
  const u = await requireStaff(["OWNER"]);
  const email = str(fd, "email").toLowerCase();
  if (!email) back("/settings", "err", "Email required");
  await db.user.upsert({
    where: { email },
    update: { active: true, role: (str(fd, "role") || "STAFF") as "STAFF", name: str(fd, "name") || email },
    create: { orgId: u.orgId, email, name: str(fd, "name") || email, role: (str(fd, "role") || "STAFF") as "STAFF" },
  });
  await audit(u.orgId, u.email, "user.upsert", "user", email);
  back("/settings", "ok", "User saved. They sign in with their email.");
}

export async function deactivateUser(id: string) {
  const u = await requireStaff(["OWNER"]);
  if (id === u.id) back("/settings", "err", "You can't deactivate yourself.");
  await db.user.update({ where: { id, orgId: u.orgId }, data: { active: false } });
  await db.session.deleteMany({ where: { userId: id } });
  await audit(u.orgId, u.email, "user.deactivate", "user", id);
  back("/settings", "ok", "User deactivated");
}

export async function saveService(fd: FormData) {
  const u = await requireStaff(["OWNER"]);
  const code = str(fd, "code").toUpperCase();
  if (!code) back("/settings", "err", "Service code required");
  const data = {
    name: str(fd, "name"),
    pricingModel: str(fd, "pricingModel"),
    defaultRateCents: cents(fd, "defaultRate"),
    rateUnit: str(fd, "rateUnit"),
    defaultSplit: str(fd, "defaultSplit"),
    active: bool(fd, "active"),
  };
  await db.service.upsert({ where: { orgId_code: { orgId: u.orgId, code } }, update: data, create: { ...data, orgId: u.orgId, code } });
  back("/settings", "ok", `Service ${code} saved`);
}

export async function saveExpense(fd: FormData) {
  const u = await requireStaff();
  const amount = cents(fd, "amount");
  const categoryId = opt(fd, "categoryId");
  if (!amount || !categoryId || !str(fd, "vendor")) back("/expenses", "err", "Date, vendor, category and amount are required.");
  const id = opt(fd, "id");
  const data = {
    date: date(fd, "date") ?? today(),
    vendor: str(fd, "vendor"),
    categoryId: categoryId!,
    projectId: opt(fd, "projectId"),
    description: str(fd, "description"),
    amountCents: amount!,
    reimbursable: bool(fd, "reimbursable"),
    paidWith: str(fd, "paidWith"),
    receiptUrl: str(fd, "receiptUrl"),
  };
  if (id) {
    await db.expense.update({ where: { id, orgId: u.orgId }, data });
    await audit(u.orgId, u.email, "expense.update", "expense", id);
  } else {
    const e = await db.expense.create({ data: { ...data, orgId: u.orgId, number: await nextNumber(u.orgId, "EXP") } });
    await audit(u.orgId, u.email, "expense.create", "expense", e.id);
  }
  back("/expenses", "ok", "Expense saved");
}

export async function deleteExpense(id: string) {
  const u = await requireStaff(["OWNER", "BOOKKEEPER"]);
  const e = await db.expense.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  await db.expense.delete({ where: { id } });
  await audit(u.orgId, u.email, "expense.delete", "expense", id, { number: e.number, amountCents: e.amountCents });
  back("/expenses", "ok", `Deleted ${e.number}`);
}

export async function saveCategory(fd: FormData) {
  const u = await requireStaff(["OWNER", "BOOKKEEPER"]);
  const name = str(fd, "name");
  if (!name) back("/expenses", "err", "Category name required");
  await db.expenseCategory.upsert({
    where: { orgId_name: { orgId: u.orgId, name } },
    update: { group: str(fd, "group") || "Operating", taxLine: str(fd, "taxLine") },
    create: { orgId: u.orgId, name, group: str(fd, "group") || "Operating", taxLine: str(fd, "taxLine") },
  });
  back("/expenses", "ok", "Category saved");
}
