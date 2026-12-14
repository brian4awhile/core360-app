// Small helpers for reading server-action FormData.
import { parseDollars } from "./money";
import { parseYmd } from "./dates";

export const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
export const int = (fd: FormData, k: string, d = 0) => {
  const n = parseInt(str(fd, k), 10);
  return Number.isFinite(n) ? n : d;
};
export const cents = (fd: FormData, k: string) => parseDollars(str(fd, k));
export const date = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v ? parseYmd(v) : null;
};
export const opt = (fd: FormData, k: string) => str(fd, k) || null;

export function errMsg(e: unknown): string {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  return e instanceof Error ? e.message : String(e);
}
