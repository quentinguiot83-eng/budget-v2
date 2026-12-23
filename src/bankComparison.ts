import { reconcileBankRows, type BankRow } from "./bankImport";
import type { State, Tx } from "./engine";

/** Comparaison des opérations de la banque et de celles de Wimm sur une même période,
 * pour comprendre un écart de solde. Lecture seule : rien n'est créé ni modifié.
 * Montants signés en centimes : positif = entrée sur le compte, négatif = sortie.
 */
export type WimmMovement = { id: string; date: string; description: string; amount: number; bankImportKey?: string };
export type BankOnlyRow = BankRow & { signed: number };

export type BankComparison = {
  /** Opérations présentes des deux côtés. */
  matched: number;
  /** À la banque, absentes de Wimm. */
  bankOnly: BankOnlyRow[];
  /** Dans Wimm, absentes du relevé. */
  wimmOnly: WimmMovement[];
  bankOnlyTotal: number;
  wimmOnlyTotal: number;
  /** Écart de solde que ces différences expliquent : banque − Wimm. */
  explained: number;
};

/** Jours d'écart tolérés entre la date saisie dans Wimm et la date comptable de la banque. */
export const COMPARISON_DAYS = 4;

const MOVES_IN = new Set(["income", "repay", "adjust", "interest"]);

/** Mouvements d'un compte courant du foyer, avec le même signe que `balance()`. */
export function accountMovements(s: State, accountId: string, from: string, until: string): WimmMovement[] {
  const account = s.accounts.find(a => a.id === accountId);
  if (!account) return [];
  const start = account.date > from ? account.date : from;
  return s.transactions
    .filter(t => t.date >= start && t.date <= until && (t.account === accountId || t.to === accountId))
    .map(t => ({
      id: t.id, date: t.date, description: t.description || "Opération", bankImportKey: t.bankImportKey,
      amount: (t.to === accountId ? t.amount : 0) + (t.account === accountId ? (MOVES_IN.has(t.type) ? t.amount : -t.amount) : 0),
    }))
    .filter(m => m.amount !== 0);
}

/** Opérations du compte perso déjà connues (voir personalBankExisting), en montants signés. */
export function signedMovements(list: Pick<Tx, "id" | "date" | "description" | "type" | "amount" | "bankImportKey">[], from: string, until: string): WimmMovement[] {
  return list.filter(t => t.date >= from && t.date <= until).map(t => ({
    id: t.id, date: t.date, description: t.description || "Opération", bankImportKey: t.bankImportKey,
    amount: t.type === "income" ? t.amount : -t.amount,
  }));
}

const dayOf = (d: string) => Date.parse(d + "T00:00:00Z") / 86400000;

/** Associe chaque ligne du relevé à une opération Wimm : d'abord le lien mémorisé à
 * l'import (même clé bancaire), puis le même montant signé à quelques jours près,
 * la date la plus proche l'emportant. Ce qui reste explique l'écart de solde.
 */
export function compareWithBank(rows: BankRow[], movements: WimmMovement[], account: string): BankComparison {
  const keys = reconcileBankRows(rows, [], account).map(r => r.key);
  const used = new Set<string>();
  const byKey = new Map(movements.filter(m => m.bankImportKey).map(m => [m.bankImportKey!, m]));
  const pending: { row: BankRow; signed: number }[] = [];
  let matched = 0;
  rows.forEach((row, i) => {
    const signed = row.type === "income" ? row.amount : -row.amount;
    const linked = byKey.get(keys[i]);
    if (linked && !used.has(linked.id)) { used.add(linked.id); matched++; return; }
    pending.push({ row, signed });
  });
  const bankOnly: BankOnlyRow[] = [];
  for (const { row, signed } of pending) {
    const day = dayOf(row.date);
    const best = movements
      .filter(m => !used.has(m.id) && m.amount === signed && Math.abs(dayOf(m.date) - day) <= COMPARISON_DAYS)
      .sort((a, b) => Math.abs(dayOf(a.date) - day) - Math.abs(dayOf(b.date) - day))[0];
    if (best) { used.add(best.id); matched++; } else bankOnly.push({ ...row, signed });
  }
  const wimmOnly = movements.filter(m => !used.has(m.id)).sort((a, b) => b.date.localeCompare(a.date));
  const bankOnlyTotal = bankOnly.reduce((n, r) => n + r.signed, 0);
  const wimmOnlyTotal = wimmOnly.reduce((n, m) => n + m.amount, 0);
  return { matched, bankOnly: bankOnly.sort((a, b) => b.date.localeCompare(a.date)), wimmOnly,
    bankOnlyTotal, wimmOnlyTotal, explained: bankOnlyTotal - wimmOnlyTotal };
}
