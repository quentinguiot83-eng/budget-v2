/** Conversion des opérations Enable Banking en lignes de relevé Wimm.
 * Partagé entre la fonction serveur et le navigateur : aucune dépendance,
 * montants en centimes entiers, jamais de calcul en euros flottants.
 */
export type BankSyncScope = "household" | "personal" | "pro";
export const BANK_SYNC_SCOPES: BankSyncScope[] = ["household", "personal", "pro"];
export const BANK_SYNC_SCOPE_LABELS: Record<BankSyncScope, string> = {
  household: "Foyer", personal: "Perso", pro: "Pro",
};

export type SyncedBankRow = { index: number; date: string; description: string; type: "expense" | "income"; amount: number };

export type EnableBankingTransaction = {
  transaction_amount?: { currency?: string; amount?: string };
  credit_debit_indicator?: string;
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  remittance_information?: string[] | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "12.34" ou "-12.3" → 1234 / 1230 centimes (valeur absolue). */
export function enableBankingCents(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const m = /^-?(\d{1,10})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  if (!m) return null;
  const value = Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0"));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function validDate(v: unknown): string | null {
  if (typeof v !== "string" || !DATE.test(v)) return null;
  const d = new Date(v + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

function label(t: EnableBankingTransaction, type: "expense" | "income"): string {
  const parts = (Array.isArray(t.remittance_information) ? t.remittance_information : [])
    .filter((v): v is string => typeof v === "string");
  const party = type === "expense" ? t.creditor?.name : t.debtor?.name;
  const text = (parts.join(" ").trim() || (typeof party === "string" ? party : "")).replace(/\s+/g, " ").trim();
  return (text || "Opération bancaire").slice(0, 180);
}

/** Garde uniquement les opérations comptabilisées en euros, dans l'ordre reçu.
 * Les opérations en attente (PDNG) changent souvent de libellé ou de date :
 * elles arriveront à la synchronisation suivante, une fois comptabilisées.
 */
export function enableBankingRows(list: EnableBankingTransaction[], until: string): SyncedBankRow[] {
  const rows: SyncedBankRow[] = [];
  for (const t of list) {
    if (t?.status !== "BOOK") continue;
    if ((t.transaction_amount?.currency || "EUR") !== "EUR") continue;
    const amount = enableBankingCents(t.transaction_amount?.amount);
    const date = validDate(t.booking_date) || validDate(t.value_date) || validDate(t.transaction_date);
    if (!amount || !date || date > until) continue;
    const type = t.credit_debit_indicator === "CRDT" ? "income" : t.credit_debit_indicator === "DBIT" ? "expense" : null;
    if (!type) continue;
    rows.push({ index: rows.length, date, description: label(t, type), type, amount });
  }
  return rows;
}

export type BankSyncPeriod = "day" | "week" | "month";
export const BANK_SYNC_PERIODS: { id: BankSyncPeriod; label: string }[] = [
  { id: "day", label: "Aujourd’hui" }, { id: "week", label: "Cette semaine" }, { id: "month", label: "Ce mois-ci" },
];
/** Premier jour de la période choisie : aujourd'hui, lundi de la semaine en cours ou 1er du mois. */
export function bankSyncPeriodStart(period: BankSyncPeriod, todayIso: string): string {
  if (period === "day") return todayIso;
  if (period === "month") return todayIso.slice(0, 8) + "01";
  const d = new Date(todayIso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

/** Date de début de synchronisation : 90 jours en arrière, sans dépasser l'ouverture du compte. */
export function bankSyncFrom(todayIso: string, accountStart?: string, days = 90): string {
  const d = new Date(todayIso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - days);
  const from = d.toISOString().slice(0, 10);
  return accountStart && accountStart > from ? accountStart : from;
}
