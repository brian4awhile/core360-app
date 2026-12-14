import { formatCents } from "@/lib/money";

export function Chip({ s }: { s: string }) {
  return <span className={`chip ${s}`}>{s.replace("_", " ")}</span>;
}

export function Money({ c }: { c: number | null | undefined }) {
  return <>{formatCents(c)}</>;
}

export function Flash({ sp }: { sp: { ok?: string; err?: string } }) {
  return (
    <>
      {sp.ok && <div className="flash ok">{sp.ok}</div>}
      {sp.err && <div className="flash err">{sp.err}</div>}
    </>
  );
}

export function clientName(c: { primaryFirstName: string; primaryLastName: string; secondaryFirstName?: string; secondaryLastName?: string }) {
  const a = `${c.primaryFirstName} ${c.primaryLastName}`.trim();
  const b = `${c.secondaryFirstName ?? ""} ${c.secondaryLastName ?? ""}`.trim();
  return b ? `${a} and/or ${b}` : a;
}
