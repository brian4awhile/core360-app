// Seed: company shell, owner user, Services catalog and expense categories
// (from the SENERGY360 CRM data workbook), plus one MADE-UP sample client.
// No real client data and no bank details here: bank details are entered by
// the owner in Settings and stored encrypted.

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const services = [
  ["CDF", "CORE Design Framework (Phases 1-4)", "Fixed fee", 1500000, "project minimum", "30/30/30/10"],
  ["OWR", "CORE360 Owner's Representation", "Hourly, monthly retainer", 25000, "per hour", "Monthly"],
  ["TRV", "Travel time", "Hourly", 8500, "per hour", "As incurred"],
  ["HHI", "Healthy Home Inspection / interior design evaluation", "Per SF", 800, "per SF", ""],
  ["D2B", "Design-to-Build design services", "Per SF", 3400, "per SF", "15/30/30/20/5"],
  ["CDB", "Complete Design & Build Service", "Per SF", 3000, "per SF (from)", ""],
  ["CBP", "CORE360 Healthy Home Build Program (beta)", "Annual", 1000000, "per year", "Annual"],
  ["PCR", "Professional Consulting Retainer", "Retainer", 1000000, "40 hrs @ $250", "Upfront"],
  ["LAB", "Laboratory testing", "Pass-through", null, "at cost", "As incurred"],
  ["RMB", "Reimbursable expenses", "Pass-through", null, "at cost", "As incurred"],
  ["HAB", "CORE360 Healthy Home Assessment, Design Specifications & Building Systems Integration", "Fixed fee", 500000, "Phase 1 minimum", "30/30/30/10"],
] as const;

const expenseCategories: [string, string][] = [
  ["Subconsultants", "Cost of services"],
  ["Laboratory testing", "Cost of services"],
  ["Travel", "Cost of services"],
  ["Software & subscriptions", "Operating"],
  ["Marketing & advertising", "Operating"],
  ["Insurance", "Operating"],
  ["Professional fees (legal / accounting)", "Operating"],
  ["Payroll & contract labor", "Operating"],
  ["Vehicle", "Operating"],
  ["Office & supplies", "Operating"],
  ["Education & certifications", "Operating"],
  ["Meals", "Operating"],
  ["Other", "Operating"],
];

async function main() {
  let org = await db.organization.findFirst();
  if (!org) {
    org = await db.organization.create({
      data: {
        name: "SENERGY360",
        legalName: "Senergy360, LLC.",
        defaultTermsDays: 10,
        defaultTermsText: "Payment is due by the date shown for each scheduled payment.",
        lateFlagDays: 30,
      },
    });
  }
  const ownerEmail = (process.env.OWNER_EMAIL || "owner@example.com").toLowerCase();
  await db.user.upsert({
    where: { email: ownerEmail },
    update: {},
    create: { orgId: org.id, email: ownerEmail, name: process.env.OWNER_NAME || "Owner", role: "OWNER" },
  });
  for (const [code, name, pricingModel, rate, rateUnit, split] of services) {
    await db.service.upsert({
      where: { orgId_code: { orgId: org.id, code } },
      update: {},
      create: { orgId: org.id, code, name, pricingModel, defaultRateCents: rate, rateUnit, defaultSplit: split },
    });
  }
  for (const [i, [name, group]] of expenseCategories.entries()) {
    await db.expenseCategory.upsert({
      where: { orgId_name: { orgId: org.id, name } },
      update: {},
      create: { orgId: org.id, name, group, sort: i },
    });
  }
  if (process.env.SEED_SAMPLE !== "0" && (await db.client.count()) === 0) {
    await db.counter.upsert({
      where: { orgId_key: { orgId: org.id, key: "CLI" } },
      update: { value: 1 },
      create: { orgId: org.id, key: "CLI", value: 1 },
    });
    await db.counter.upsert({
      where: { orgId_key: { orgId: org.id, key: "PRJ" } },
      update: { value: 1 },
      create: { orgId: org.id, key: "PRJ", value: 1 },
    });
    const client = await db.client.create({
      data: {
        orgId: org.id,
        number: "CLI-0001",
        primaryFirstName: "Sample",
        primaryLastName: "Client",
        primaryEmail: "sample.client@example.com",
        billingCity: "Phoenix",
        billingState: "AZ",
        notes: "Made-up test client. Delete once real clients are entered.",
      },
    });
    await db.project.create({
      data: {
        orgId: org.id,
        number: "PRJ-0001",
        name: "Sample Residence",
        clientId: client.id,
        projectType: "NewConstruction",
        siteCity: "Phoenix",
        siteState: "AZ",
      },
    });
  }
  console.log(`Seeded org ${org.name}; owner ${ownerEmail}`);
}

main().finally(() => db.$disconnect());
