"use client";
export default function PrintButton() {
  return <button type="button" className="secondary small" onClick={() => window.print()}>Download PDF</button>;
}
