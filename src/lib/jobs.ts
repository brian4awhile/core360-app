// Daily job: recurring invoices, payment reminders, late-payment flags.
// Called by /api/cron/daily (protected by CRON_SECRET). Safe to run more than once a day.

import { db } from "./db";
import { addDays, addMonthsClamped, daysBetween, formatDate, today as todayFn } from "./dates";
import { scheduleState } from "./billing";
import { createInvoice, ensureShareToken, sendInvoice } from "./invoices";
import { lineText } from "./recurring";
import { appUrl, notifyStaff, sendEmail } from "./email";
import { formatCents } from "./money";

export const REMINDER_OFFSETS = [-3, 0, 3, 7, 14];

export async function runRecurring(today = todayFn(), seriesId?: string) {
  const out: string[] = [];
  const series = await db.recurringSeries.findMany({
    where: { status: "ACTIVE", nextIssueDate: { lte: today }, ...(seriesId ? { id: seriesId } : {}) },
    include: { invoices: { where: { status: { not: "VOID" } } }, project: true },
  });
  for (const s of series) {
    const n = s.invoices.length + 1;
    const inv = await createInvoice({
      orgId: s.orgId,
      actor: "system",
      projectId: s.projectId,
      serviceId: s.serviceId,
      issueDate: s.nextIssueDate,
      termsDays: s.termsDays,
      seriesId: s.id,
      seriesMonth: n,
      lines: [{ description: lineText(s, n), basis: "FIXED", amountCents: s.amountCents }],
    });
    await db.recurringSeries.update({
      where: { id: s.id },
      data: { nextIssueDate: addMonthsClamped(s.nextIssueDate, 1, s.dayOfMonth) },
    });
    if (s.autoSend) {
      await sendInvoice(inv.id, "system");
    } else {
      await notifyStaff(
        s.orgId,
        `Draft ready: ${inv.number} (${s.project.name}, ${s.name} month ${n})`,
        `The monthly invoice is drafted for review: ${appUrl(`/invoices/${inv.id}`)}`,
      );
    }
    out.push(inv.number);
  }
  return out;
}

export async function runReminders(today = todayFn()) {
  let sent = 0;
  const invoices = await db.invoice.findMany({
    where: { status: { in: ["SENT", "VIEWED"] }, remindersEnabled: true },
    include: {
      schedule: { orderBy: { sort: "asc" }, include: { reminders: true } },
      payments: true,
      client: true,
      project: true,
      org: true,
    },
  });
  for (const inv of invoices) {
    const paid = inv.payments.reduce((s, p) => s + p.amountCents, 0);
    const states = scheduleState(inv.schedule, paid, today);
    for (const [i, line] of inv.schedule.entries()) {
      const st = states[i];
      if (st.status === "Paid") continue;
      const logged = new Set(line.reminders.map((r) => r.offsetDays));
      const due = REMINDER_OFFSETS.filter((o) => addDays(line.dueDate, o) <= today && !logged.has(o));
      if (!due.length) continue;
      const offset = Math.max(...due);
      await db.reminderLog.createMany({
        data: due.map((o) => ({ scheduleLineId: line.id, offsetDays: o })),
        skipDuplicates: true,
      });
      const token = await ensureShareToken(inv.id);
      const owed = line.amountCents - st.paidCents;
      const when =
        offset < 0 ? `is due on ${formatDate(line.dueDate)}` : offset === 0 ? "is due today" : `was due on ${formatDate(line.dueDate)} and is now ${daysBetween(line.dueDate, today)} days past due`;
      for (const to of [inv.client.primaryEmail, inv.client.secondaryEmail].filter(Boolean)) {
        await sendEmail({
          to,
          subject: `${offset > 0 ? "Past due" : "Reminder"}: ${inv.number} – ${line.label}`,
          body:
            `Hello ${inv.client.primaryFirstName},\n\n${line.label} on invoice ${inv.number} (${inv.project.name}), ${formatCents(owed)}, ${when}.\n\n` +
            `View the invoice and payment instructions: ${appUrl(`/i/${token}`)}\n\nIf you've already paid, thank you, and please ignore this note.\n`,
          kind: "reminder",
        });
        sent++;
      }
    }
  }
  return sent;
}

export async function runLateFlags(today = todayFn()) {
  const flagged: string[] = [];
  const projects = await db.project.findMany({
    include: {
      org: true,
      invoices: { where: { status: { in: ["SENT", "VIEWED"] } }, include: { schedule: { orderBy: { sort: "asc" } }, payments: true } },
    },
  });
  for (const p of projects) {
    const limit = p.org.lateFlagDays;
    const late = p.invoices.some((inv) => {
      const paid = inv.payments.reduce((s, x) => s + x.amountCents, 0);
      return scheduleState(inv.schedule, paid, today).some(
        (st) => st.status !== "Paid" && daysBetween(st.dueDate, today) > limit,
      );
    });
    if (late && !p.lateFlaggedAt) {
      await db.project.update({ where: { id: p.id }, data: { lateFlaggedAt: new Date() } });
      await notifyStaff(
        p.orgId,
        `Late payment flag: ${p.name}`,
        `A payment on ${p.name} is more than ${limit} days past due. Per the agreement, services may be paused.\n${appUrl(`/projects/${p.id}`)}`,
      );
      flagged.push(p.name);
    } else if (!late && p.lateFlaggedAt) {
      await db.project.update({ where: { id: p.id }, data: { lateFlaggedAt: null } });
    }
  }
  return flagged;
}

export async function runDaily(today = todayFn()) {
  const recurring = await runRecurring(today);
  const reminders = await runReminders(today);
  const lateFlags = await runLateFlags(today);
  return { recurring, reminders, lateFlags };
}
