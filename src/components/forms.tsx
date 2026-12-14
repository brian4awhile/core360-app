import type { Client, Project } from "@prisma/client";
import { formatBps } from "@/lib/money";
import { ymd } from "@/lib/dates";

export function ClientFields({ c }: { c?: Partial<Client> }) {
  const f = (k: keyof Client) => (c?.[k] as string | undefined) ?? "";
  return (
    <>
      <h3>Primary contact</h3>
      <div className="grid4">
        <div className="field"><label>First name *</label><input name="primaryFirstName" defaultValue={f("primaryFirstName")} required /></div>
        <div className="field"><label>Last name *</label><input name="primaryLastName" defaultValue={f("primaryLastName")} required /></div>
        <div className="field"><label>Email (portal sign-in)</label><input name="primaryEmail" type="email" defaultValue={f("primaryEmail")} /></div>
        <div className="field"><label>Phone</label><input name="primaryPhone" defaultValue={f("primaryPhone")} /></div>
      </div>
      <h3>Second contact (optional)</h3>
      <div className="grid4">
        <div className="field"><label>First name</label><input name="secondaryFirstName" defaultValue={f("secondaryFirstName")} /></div>
        <div className="field"><label>Last name</label><input name="secondaryLastName" defaultValue={f("secondaryLastName")} /></div>
        <div className="field"><label>Email (portal sign-in)</label><input name="secondaryEmail" type="email" defaultValue={f("secondaryEmail")} /></div>
        <div className="field"><label>Phone</label><input name="secondaryPhone" defaultValue={f("secondaryPhone")} /></div>
      </div>
      <h3>Billing address</h3>
      <div className="grid3">
        <div className="field"><label>Line 1</label><input name="billingLine1" defaultValue={f("billingLine1")} /></div>
        <div className="field"><label>Line 2</label><input name="billingLine2" defaultValue={f("billingLine2")} /></div>
        <div className="field"><label>City</label><input name="billingCity" defaultValue={f("billingCity")} /></div>
        <div className="field"><label>State</label><input name="billingState" defaultValue={f("billingState")} maxLength={2} /></div>
        <div className="field"><label>Postal code</label><input name="billingPostalCode" defaultValue={f("billingPostalCode")} /></div>
        <div className="field"><label>Country</label><input name="billingCountry" defaultValue={f("billingCountry") || "US"} maxLength={2} /></div>
      </div>
      <div className="grid2">
        <div className="field"><label>Client since</label><input name="clientSince" type="date" defaultValue={c?.clientSince ? ymd(c.clientSince) : ""} /></div>
        <div className="field"><label>Private notes (staff only)</label><textarea name="notes" defaultValue={f("notes")} /></div>
      </div>
    </>
  );
}

const PROJECT_TYPES = ["NewConstruction", "Renovation", "Addition", "Remodel", "Commercial", "Residential", "Multi-Family", "CustomHome", "Other"];

export function ProjectFields({ p }: { p?: Partial<Project> }) {
  const f = (k: keyof Project) => (p?.[k] as string | undefined) ?? "";
  return (
    <>
      <div className="grid3">
        <div className="field"><label>Project name *</label><input name="name" defaultValue={f("name")} required /></div>
        <div className="field"><label>Status</label>
          <select name="status" defaultValue={f("status") || "In-Progress"}>{["Draft", "In-Progress", "Completed"].map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        <div className="field"><label>Project type</label>
          <select name="projectType" defaultValue={f("projectType")}><option value="">—</option>{PROJECT_TYPES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        <div className="field"><label>Site address</label><input name="siteLine1" defaultValue={f("siteLine1")} /></div>
        <div className="field"><label>City</label><input name="siteCity" defaultValue={f("siteCity")} /></div>
        <div className="field"><label>County</label><input name="siteCounty" defaultValue={f("siteCounty")} /></div>
        <div className="field"><label>State</label><input name="siteState" defaultValue={f("siteState")} maxLength={2} /></div>
        <div className="field"><label>Postal code</label><input name="sitePostalCode" defaultValue={f("sitePostalCode")} /></div>
        <div className="field"><label>Sales tax rate (%)</label><input name="taxRate" defaultValue={p?.taxRateBps ? formatBps(p.taxRateBps).replace("%", "") : "0"} /></div>
      </div>
      <div className="field"><label>Private notes (staff only)</label><textarea name="notes" defaultValue={f("notes")} /></div>
    </>
  );
}
