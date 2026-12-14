"use client";

import { useMemo, useState } from "react";

export type EstLine = { groupHeader: string; description: string; quantity: string; unit: string; rate: string; taxable: boolean };

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const toCents = (s: string) => {
  const n = Number(String(s).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export default function EstimateEditor({ initial }: { initial: EstLine[] }) {
  const [lines, setLines] = useState<EstLine[]>(initial.length ? initial : [blank()]);
  const amt = (l: EstLine) => Math.round(Number(l.quantity || 0) * toCents(l.rate));
  const total = lines.reduce((s, l) => s + amt(l), 0);
  const payload = useMemo(
    () => JSON.stringify(lines.map((l) => ({ ...l, quantity: Number(l.quantity || 0), rateCents: toCents(l.rate) }))),
    [lines],
  );
  const set = (i: number, p: Partial<EstLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  return (
    <>
      <input type="hidden" name="lines" value={payload} />
      <table>
        <thead><tr><th>Group header / description</th><th>Qty</th><th>Unit</th><th>Rate ($)</th><th className="num">Total</th><th></th></tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td>
                <input placeholder="Group header (optional)" value={l.groupHeader} onChange={(e) => set(i, { groupHeader: e.target.value })} style={{ marginBottom: 4 }} />
                <textarea placeholder="Description" value={l.description} onChange={(e) => set(i, { description: e.target.value })} style={{ minHeight: 44 }} />
              </td>
              <td style={{ width: 90 }}><input value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} /></td>
              <td style={{ width: 120 }}>
                <select value={l.unit} onChange={(e) => set(i, { unit: e.target.value })}>
                  {["lump sum", "sf", "hours", "each", "month"].map((u) => <option key={u}>{u}</option>)}
                </select>
              </td>
              <td style={{ width: 120 }}><input value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} /></td>
              <td className="num">{money(amt(l))}</td>
              <td><button type="button" className="secondary small" onClick={() => setLines(lines.filter((_, j) => j !== i))}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ margin: "8px 0" }}>
        <button type="button" className="secondary small" onClick={() => setLines([...lines, blank()])}>+ Add line</button>
        <span className="spacer" />
        <b>Total {money(total)}</b>
      </div>
    </>
  );
}

function blank(): EstLine {
  return { groupHeader: "", description: "", quantity: "1", unit: "lump sum", rate: "", taxable: false };
}
