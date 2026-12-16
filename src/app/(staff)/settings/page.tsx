import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { openBankDetails, maskAccount } from "@/lib/bank";
import { emailConfigured } from "@/lib/email";
import { Flash } from "@/components/ui";
import { centsToInput } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { PLUGINS } from "@/lib/plugins";
import { saveCompany, saveBankDetails, addUser, deactivateUser, saveService } from "../../actions/admin";

export default async function Settings({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const u = await requireStaff();
  const sp = await searchParams;
  const o = await db.organization.findUniqueOrThrow({ where: { id: u.orgId } });
  const owner = u.role === "OWNER";
  const bank = owner ? openBankDetails(o.bankDetailsCipher) : null;
  const users = await db.user.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "asc" } });
  const services = await db.service.findMany({ where: { orgId: u.orgId }, orderBy: { code: "asc" } });
  return (
    <>
      <h1>Settings</h1>
      <Flash sp={sp} />
      {!emailConfigured() && <div className="flash warn">No email provider is set up, so emails wait in the Email outbox and nothing is sent. See README “Email”.</div>}
      <form className="card" action={saveCompany}>
        <h2 style={{ marginTop: 0 }}>Company (shown on every invoice)</h2>
        <fieldset disabled={!owner} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="grid3">
            {([
              ["name", "Display name", o.name], ["legalName", "Legal name", o.legalName], ["contactName", "Contact person", o.contactName],
              ["phone", "Phone (also the bank-change confirmation number)", o.phone], ["email", "Email", o.email], ["addressLine1", "Address", o.addressLine1],
              ["city", "City", o.city], ["state", "State", o.state], ["postalCode", "Postal code", o.postalCode],
              ["licenseNumber", "License number", o.licenseNumber], ["logoUrl", "Logo URL", o.logoUrl], ["defaultTermsDays", "Default terms (days)", String(o.defaultTermsDays)],
              ["lateFlagDays", "Late-payment flag after (days)", String(o.lateFlagDays)], ["checkPayee", "Check payee", o.checkPayee], ["checkMailingAddress", "Check mailing address", o.checkMailingAddress],
            ] as const).map(([k, l, v]) => <div className="field" key={k}><label>{l}</label><input name={k} defaultValue={v} /></div>)}
          </div>
          <div className="field"><label>Default terms and conditions</label><textarea name="defaultTermsText" defaultValue={o.defaultTermsText} /></div>
          {owner && <button>Save company settings</button>}
        </fieldset>
      </form>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Design plug-ins</h2>
        <table>
          <thead><tr><th>Plug-in</th><th>Status</th><th>How to use it</th></tr></thead>
          <tbody>
            {PLUGINS.map((pl) => (
              <tr key={pl.key}><td><b>{pl.name}</b></td><td className="small">{pl.status}</td><td className="small">{pl.how}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {owner && (
        <form className="card" action={saveBankDetails}>
          <h2 style={{ marginTop: 0 }}>ACH payment instructions (owner only)</h2>
          <p className="small muted">
            Stored encrypted. Shown only on a client&apos;s own invoice page and its private link; never in emails, reminders, logs or exports.
            {o.bankDetailsUpdated && <> Last changed {formatDate(o.bankDetailsUpdated)}.</>}
          </p>
          {bank && <p className="small">Current: {bank.bankName}, {bank.accountName}, routing {bank.routingNumber}, account {maskAccount(bank.accountNumber)}</p>}
          <div className="grid4">
            <div className="field"><label>Bank name</label><input name="bankName" defaultValue={bank?.bankName} required /></div>
            <div className="field"><label>Account name</label><input name="accountName" defaultValue={bank?.accountName ?? o.legalName} required /></div>
            <div className="field"><label>Routing number</label><input name="routingNumber" inputMode="numeric" required autoComplete="off" /></div>
            <div className="field"><label>Account number</label><input name="accountNumber" inputMode="numeric" required autoComplete="off" /></div>
          </div>
          <div className="row">
            <div className="field"><label>Type CHANGE to confirm</label><input name="confirm" autoComplete="off" style={{ width: 140 }} /></div>
            <label><input type="checkbox" name="notifyClients" defaultChecked /> Ask clients with open balances to confirm by phone</label>
            <button>Save bank details</button>
          </div>
        </form>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Users</h2>
        <table className="small"><tbody>
          {users.map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.email}</td><td>{x.role}</td><td>{x.active ? "active" : "inactive"}</td><td>{owner && x.active && x.id !== u.id && <form action={deactivateUser.bind(null, x.id)}><button className="danger small">Deactivate</button></form>}</td></tr>)}
        </tbody></table>
        {owner && (
          <form action={addUser} className="grid4" style={{ marginTop: 10 }}>
            <div className="field"><label>Name</label><input name="name" /></div>
            <div className="field"><label>Email</label><input name="email" type="email" required /></div>
            <div className="field"><label>Role</label><select name="role"><option>STAFF</option><option>BOOKKEEPER</option><option>OWNER</option></select></div>
            <div className="field"><label>&nbsp;</label><button className="secondary">Add user</button></div>
          </form>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Services</h2>
        <p className="small muted">From the CRM workbook&apos;s Services tab. Invoices and payments are reported by service on the P&amp;L.</p>
        <table className="small">
          <thead><tr><th>Code</th><th>Name</th><th>Pricing</th><th className="num">Default rate</th><th>Unit</th><th>Split</th><th>Active</th></tr></thead>
          <tbody>{services.map((s) => <tr key={s.id}><td>{s.code}</td><td>{s.name}</td><td>{s.pricingModel}</td><td className="num">{s.defaultRateCents != null ? `$${centsToInput(s.defaultRateCents)}` : ""}</td><td>{s.rateUnit}</td><td>{s.defaultSplit}</td><td>{s.active ? "Yes" : "No"}</td></tr>)}</tbody>
        </table>
        {owner && (
          <form action={saveService} className="grid4" style={{ marginTop: 10 }}>
            <div className="field"><label>Code (existing code updates it)</label><input name="code" required /></div>
            <div className="field"><label>Name</label><input name="name" required /></div>
            <div className="field"><label>Pricing model</label><input name="pricingModel" /></div>
            <div className="field"><label>Default rate ($)</label><input name="defaultRate" /></div>
            <div className="field"><label>Rate unit</label><input name="rateUnit" /></div>
            <div className="field"><label>Default split</label><input name="defaultSplit" placeholder="30/30/30/10" /></div>
            <div className="field"><label>&nbsp;</label><label><input type="checkbox" name="active" defaultChecked /> Active</label></div>
            <div className="field"><label>&nbsp;</label><button className="secondary">Save service</button></div>
          </form>
        )}
      </div>
    </>
  );
}
