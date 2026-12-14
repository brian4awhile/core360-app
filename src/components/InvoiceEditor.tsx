"use client";

import { useMemo, useState } from "react";

export type EditLine = {
  groupHeader: string;
  description: string;
  basis: "FIXED" | "PERCENT" | "QTY_RATE" | "PER_SF";
  percent: string; // "50"
  quantity: string;
  rate: string; // dollars
  amount: string; // dollars (FIXED)
  taxable: boolean;
};

export type EditSched = { label: string; amount: string; dueDate: string };

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const toCents = (s: string) => {
  const n = Number(String(s).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

function lineCents(l: EditLine, contract: number) {
  if (l.basis === "PERCENT") return Math.round((contract * Number(l.percent || 0)) / 100);
  if (l.basis === "QTY_RATE" || l.basis === "PER_SF") return Math.round(Number(l.quantity || 0) * toCents(l.rate));
  return toCents(l.amount);
}

function addDays(ymd: string, d: number) {
  const t = new Date(`${ymd}T00:00:00Z`).getTime() + d * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

export default function InvoiceEditor(props: {
  lines: EditLine[];
  schedule: EditSched[];
  contractByEstimate: Record<string, number>;
  estimateId: string;
  issueDate: string;
  termsDays: number;
  taxRateBps: number;
  estimates: { id: string; label: string }[];
}) {
  const [lines, setLines] = useState<EditLine[]>(props.lines.length ? props.lines : [blankLine()]);
  const [sched, setSched] = useState<EditSched[]>(props.schedule);
  const [estimateId, setEstimateId] = useState(props.estimateId);
  const contract = props.contractByEstimate[estimateId] ?? 0;

  const amounts = lines.map((l) => lineCents(l, contract));
  const subtotal = amounts.reduce((s, v) => s + v, 0);
  const tax = Math.round((lines.reduce((s, l, i) => s + (l.taxable ? amounts[i] : 0), 0) * props.taxRateBps) / 10000);
  const total = subtotal + tax;
  const schedSum = sched.reduce((s, x) => s + toCents(x.amount), 0);

  const payload = useMemo(
    () =>
      JSON.stringify({
        lines: lines.map((l) => ({
          groupHeader: l.groupHeader,
          description: l.description,
          basis: l.basis,
          percentBps: Math.round(Number(l.percent || 0) * 100),
          quantity: Number(l.quantity || 0),
          rateCents: toCents(l.rate),
          amountCents: toCents(l.amount),
          taxable: l.taxable,
        })),
        schedule: sched.map((s) => ({ label: s.label, amountCents: toCents(s.amount), dueDate: s.dueDate })),
      }),
    [lines, sched],
  );

  const set = (i: number, patch: Partial<EditLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = <T,>(arr: T[], i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const a = [...arr];
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  };
  const setS = (i: number, patch: Partial<EditSched>) => setSched(sched.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const dueDefault = addDays(props.issueDate, props.termsDays);

  function oneShot() {
    setSched([{ label: "Payment 1", amount: (total / 100).toFixed(2), dueDate: dueDefault }]);
  }
  function addDeposit(pct: number) {
    const dep = Math.round((total * pct) / 100);
    setSched([
      { label: "Deposit", amount: (dep / 100).toFixed(2), dueDate: props.issueDate },
      { label: "Payment 1", amount: ((total - dep) / 100).toFixed(2), dueDate: dueDefault },
    ]);
  }

  return (
    <>
      <input type="hidden" name="payload" value={payload} />
      <div className="field" style={{ maxWidth: 420 }}>
        <label>Bills against estimate (contract value)</label>
        <select name="estimateId" value={estimateId} onChange={(e) => setEstimateId(e.target.value)}>
          <option value="">None (one-off invoice)</option>
          {props.estimates.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
        {estimateId && <div className="small muted">Contract value {money(contract)}. Percentage lines bill a share of this.</div>}
      </div>

      <h3>Line items</h3>
      <table>
        <thead><tr><th style={{ width: "30%" }}>Group header / description</th><th>Billing basis</th><th></th><th className="num">Total</th><th></th></tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td>
                <input placeholder="Group header (optional)" value={l.groupHeader} onChange={(e) => set(i, { groupHeader: e.target.value })} style={{ marginBottom: 4 }} />
                <textarea placeholder="Description" value={l.description} onChange={(e) => set(i, { description: e.target.value })} style={{ minHeight: 44 }} />
              </td>
              <td style={{ width: 170 }}>
                <select value={l.basis} onChange={(e) => set(i, { basis: e.target.value as EditLine["basis"] })}>
                  <option value="FIXED">Fixed amount</option>
                  <option value="PERCENT" disabled={!estimateId}>% of contract</option>
                  <option value="QTY_RATE">Qty × rate (hours, each)</option>
                  <option value="PER_SF">$/SF × area</option>
                </select>
                <label style={{ marginTop: 6 }}><input type="checkbox" checked={l.taxable} onChange={(e) => set(i, { taxable: e.target.checked })} /> Taxable</label>
              </td>
              <td style={{ width: 220 }}>
                {l.basis === "FIXED" && <input placeholder="Amount $" value={l.amount} onChange={(e) => set(i, { amount: e.target.value })} />}
                {l.basis === "PERCENT" && <input placeholder="Percent, e.g. 50" value={l.percent} onChange={(e) => set(i, { percent: e.target.value })} />}
                {(l.basis === "QTY_RATE" || l.basis === "PER_SF") && (
                  <div className="row">
                    <input style={{ width: 90 }} placeholder={l.basis === "PER_SF" ? "SF" : "Qty"} value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
                    <input style={{ width: 100 }} placeholder="Rate $" value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} />
                  </div>
                )}
              </td>
              <td className="num">{money(amounts[i])}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <button type="button" className="secondary small" onClick={() => setLines(move(lines, i, -1))}>↑</button>{" "}
                <button type="button" className="secondary small" onClick={() => setLines(move(lines, i, 1))}>↓</button>{" "}
                <button type="button" className="secondary small" onClick={() => setLines(lines.filter((_, j) => j !== i))}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p><button type="button" className="secondary small" onClick={() => setLines([...lines, blankLine()])}>+ Add line</button></p>
      <table style={{ width: 320, marginLeft: "auto" }}>
        <tbody>
          <tr><td>Subtotal</td><td className="num">{money(subtotal)}</td></tr>
          <tr><td>Tax</td><td className="num">{money(tax)}</td></tr>
          <tr><td><b>Total</b></td><td className="num"><b>{money(total)}</b></td></tr>
        </tbody>
      </table>

      <h3>Payment schedule</h3>
      <p className="small muted">Leave as one payment, or split into a deposit and later payments. The last line absorbs any difference when you save.</p>
      <table>
        <thead><tr><th>Label</th><th>Amount ($)</th><th>Due date</th><th></th></tr></thead>
        <tbody>
          {sched.map((s, i) => (
            <tr key={i}>
              <td><input value={s.label} onChange={(e) => setS(i, { label: e.target.value })} /></td>
              <td style={{ width: 160 }}><input value={s.amount} onChange={(e) => setS(i, { amount: e.target.value })} /></td>
              <td style={{ width: 170 }}><input type="date" value={s.dueDate} onChange={(e) => setS(i, { dueDate: e.target.value })} /></td>
              <td style={{ whiteSpace: "nowrap" }}>
                <button type="button" className="secondary small" onClick={() => setSched(move(sched, i, -1))}>↑</button>{" "}
                <button type="button" className="secondary small" onClick={() => setSched(move(sched, i, 1))}>↓</button>{" "}
                <button type="button" className="secondary small" onClick={() => setSched(sched.filter((_, j) => j !== i))}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="actions" style={{ margin: "8px 0" }}>
        <button type="button" className="secondary small" onClick={oneShot}>One payment for the total</button>
        <button type="button" className="secondary small" onClick={() => addDeposit(50)}>50% deposit + balance</button>
        <button type="button" className="secondary small" onClick={() => setSched([...sched, { label: `Payment ${sched.length + 1}`, amount: "0", dueDate: dueDefault }])}>+ Add payment</button>
        <span className={schedSum === total ? "small muted" : "small"} style={schedSum === total ? {} : { color: "var(--warn)" }}>
          Schedule total {money(schedSum)} {schedSum === total ? "matches" : `(invoice total ${money(total)})`}
        </span>
      </div>
    </>
  );
}

function blankLine(): EditLine {
  return { groupHeader: "", description: "", basis: "FIXED", percent: "", quantity: "", rate: "", amount: "", taxable: false };
}
