import { decryptJson, encryptJson } from "./crypto";

export interface BankDetails {
  bankName: string;
  accountName: string;
  routingNumber: string;
  accountNumber: string;
}

export function sealBankDetails(d: BankDetails): string {
  return encryptJson(d);
}

export function openBankDetails(cipher: string | null | undefined): BankDetails | null {
  if (!cipher) return null;
  try {
    return decryptJson<BankDetails>(cipher);
  } catch {
    return null;
  }
}

export function maskAccount(n: string): string {
  return n.length <= 4 ? n : `•••• ${n.slice(-4)}`;
}
