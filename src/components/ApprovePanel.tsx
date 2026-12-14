import PrintButton from "./PrintButton";
import { Money } from "./ui";

export default function ApprovePanel({ status, totalCents, action, err }: { status: string; totalCents: number; action: (fd: FormData) => Promise<void>; err?: boolean }) {
  return (
    <aside className="panel">
      <div className="muted small">Total</div>
      <div className="due"><Money c={totalCents} /></div>
      <div className="actions" style={{ margin: "12px 0" }}>
        <PrintButton />
        <a className="btn secondary small" href="#comments">Comment</a>
      </div>
      {status === "SENT" ? (
        <form action={action}>
          <h3>Approve</h3>
          {err && <div className="flash err small">Type your full name and tick the box to approve.</div>}
          <div className="field"><label>Type your full name</label><input name="typedName" required /></div>
          <label className="small"><input type="checkbox" name="agree" required /> I approve this {`estimate`} and its terms. Typing my name is my electronic signature.</label>
          <p><button type="submit">Approve</button></p>
          <p className="small muted">We record your name, the date and time, and your IP address.</p>
        </form>
      ) : (
        <p className="small muted">Status: {status.toLowerCase()}</p>
      )}
    </aside>
  );
}
