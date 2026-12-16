// Design plug-ins: SketchUp (in use today) and Polycam (being studied).
// Stage "plug-in for now": the app keeps links to models and scans on each
// project; nothing calls Polycam's or Trimble's servers. See docs/PLUGINS.md.

export type DesignSourceKey = "SKETCHUP" | "POLYCAM" | "OTHER";

export const DESIGN_KINDS = ["3D model", "Scan", "Floor plan", "Takeoff", "Other"] as const;

export const PLUGINS: { key: DesignSourceKey; name: string; status: string; how: string }[] = [
  {
    key: "SKETCHUP",
    name: "SketchUp",
    status: "Plug-in: links on each project, plus the CORE360 Link extension for SketchUp (takeoff CSV by CORE product ID).",
    how: "Save the model in Trimble Connect or Drive and paste its share link on the project. Install plugins/sketchup (see docs/PLUGINS.md) to tag components with CORE360 product IDs and export a takeoff.",
  },
  {
    key: "POLYCAM",
    name: "Polycam",
    status: "Plug-in for study on the Basic plan: links on each project, mesh exports to SketchUp. Floor plans and measurements need Business; the API needs Enterprise.",
    how: "In Polycam, share the capture and paste the link on the project. Measure the floor area in SketchUp (Basic has no Polycam measurements). To bring a scan into SketchUp, use Polycam's own \"Import from Polycam\" SketchUp extension.",
  },
];

const HOSTS: { source: DesignSourceKey; hosts: string[] }[] = [
  { source: "POLYCAM", hosts: ["poly.cam"] },
  { source: "SKETCHUP", hosts: ["sketchup.com", "trimble.com", "3dwarehouse.sketchup.com"] },
];

/** Checks a pasted link: https only, returns the cleaned URL or an error. */
export function parseDesignUrl(raw: string): { url: string } | { error: string } {
  const v = raw.trim();
  if (!v) return { error: "Paste a link to the model or scan" };
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return { error: "That doesn't look like a link (it should start with https://)" };
  }
  if (u.protocol !== "https:") return { error: "Only https:// links are accepted" };
  return { url: u.toString() };
}

/** Guesses the source from the link's host; staff can change it. */
export function detectSource(url: string): DesignSourceKey {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "OTHER";
  }
  for (const h of HOSTS) {
    if (h.hosts.some((x) => host === x || host.endsWith("." + x))) return h.source;
  }
  return "OTHER";
}

/** Whole square feet from text like "2,450" or "2450.6 sf"; null if blank or invalid. */
export function parseSqft(raw: string): number | null {
  const v = raw.replace(/,/g, "").replace(/\s*(sq\.?\s*ft\.?|sf|ft2|ft²)\s*$/i, "").trim();
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) return null;
  return Math.round(n);
}
