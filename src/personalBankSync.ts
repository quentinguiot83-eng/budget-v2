import { findBankDuplicateCandidates, ignoredBankKeys, reconcileBankRows, type BankRow, type ReconciledRow } from "./bankImport";
import { bankLabelMemory, bankRowLabel } from "./bankLabels";
import { today, type State, type Tx } from "./engine";
import type { PersonalState, PersonalTransaction } from "./personal";

/** Rapprochement du compte perso avec la banque (lecture seule).
 * Opérations déjà connues : dépenses et versements perso payés par la banque (pas les
 * espèces), et virements reçus du compte commun. Une ligne reliée, importée ou ignorée
 * n'est plus reproposée aux synchronisations suivantes.
 */
export const PERSONAL_BANK_ACCOUNT = "personal";

export function personalBankExisting(ps: PersonalState, s: State, ownerId: string): Tx[] {
  if (!ps.account) return [];
  const linked = new Map((ps.bankLinked ?? []).map(l => [l.transactionId, l.key]));
  // Un retrait d'espèces (cashTransfer positif) est un débit à la banque ; une dépense
  // payée en espèces n'apparaît pas sur le relevé.
  const mine: Tx[] = ps.transactions
    .filter(t => (t.cashTransfer || t.paymentMethod !== "cash") && t.amount !== 0 && t.date >= ps.account!.date)
    .map(t => ({
      id: t.id, date: t.date, description: t.description, account: PERSONAL_BANK_ACCOUNT,
      type: t.cashTransfer ? (t.amount > 0 ? "expense" : "income") : t.type === "expense" || t.amount < 0 ? "expense" : "income",
      amount: Math.abs(t.amount),
      bankImportKey: t.bankImportKey ?? linked.get(t.id),
    } as Tx));
  const transfers: Tx[] = s.transactions
    .filter(t => t.type === "personal_transfer" && t.personalOwner === ownerId && t.category === ps.account!.category && t.date >= ps.account!.date)
    .map(t => ({ id: t.id, date: t.date, description: t.description, account: PERSONAL_BANK_ACCOUNT,
      type: "income", amount: t.amount, bankImportKey: linked.get(t.id) } as Tx));
  return [...mine, ...transfers];
}

export function reconcilePersonalBankRows(rows: BankRow[], ps: PersonalState, s: State, ownerId: string): ReconciledRow[] {
  return reconcileBankRows(rows, personalBankExisting(ps, s, ownerId), PERSONAL_BANK_ACCOUNT, ignoredBankKeys(ps, PERSONAL_BANK_ACCOUNT));
}

export type PersonalBankDraft = { key: string; budgetId?: string };
export type PersonalBankLink = { key: string; transactionId: string };

/** Enregistre les choix de la vérification : nouvelles opérations et correspondances.
 * Tout est revérifié sur l'état le plus récent : aucune ligne ne peut entrer deux fois.
 */
export function applyPersonalBankReview(d: PersonalState, s: State, ownerId: string, rows: BankRow[],
  drafts: PersonalBankDraft[], links: PersonalBankLink[], newId: () => string, until = today()): number {
  if (!d.account) throw Error("Compte personnel indisponible.");
  const existing = personalBankExisting(d, s, ownerId);
  const eligible = new Map(reconcileBankRows(rows, existing, PERSONAL_BANK_ACCOUNT, ignoredBankKeys(d, PERSONAL_BANK_ACCOUNT))
    .filter(r => r.status === "new" || r.status === "possible").map(r => [r.key, r]));
  const used = new Set<string>(), usedTx = new Set<string>();
  for (const link of links) {
    const row = eligible.get(link.key);
    const tx = existing.find(t => t.id === link.transactionId);
    if (!row || used.has(link.key) || usedTx.has(link.transactionId) || !tx || tx.bankImportKey ||
        !findBankDuplicateCandidates(row, [tx], PERSONAL_BANK_ACCOUNT).length)
      throw Error("Une correspondance n’est plus valable. Relance la synchronisation.");
    used.add(link.key); usedTx.add(link.transactionId);
    d.bankLinked = [...(d.bankLinked ?? []), { key: link.key, transactionId: link.transactionId }];
  }
  const budgets = new Set((d.budgets ?? []).map(b => b.id));
  // Libellé lisible : nom déjà donné à ce commerçant, sinon libellé nettoyé. La clé reste le libellé brut.
  const labels = bankLabelMemory(existing);
  for (const draft of drafts) {
    const row = eligible.get(draft.key);
    if (!row || used.has(draft.key)) throw Error("Une opération existe déjà dans Wimm. Relance la synchronisation.");
    if (row.date < d.account.date || row.date > until) throw Error("Opération en dehors de la période du compte perso.");
    if (draft.budgetId && !budgets.has(draft.budgetId)) throw Error("Catégorie perso introuvable.");
    used.add(draft.key);
    const tx: PersonalTransaction = row.type === "expense"
      ? { id: newId(), type: "expense", amount: row.amount, date: row.date, description: bankRowLabel(row.description, row.type, labels),
          paymentMethod: "bank", bankImportKey: row.key, ...(draft.budgetId ? { budgetId: draft.budgetId } : {}) }
      : { id: newId(), type: "adjust", amount: row.amount, date: row.date, description: bankRowLabel(row.description, row.type, labels),
          paymentMethod: "bank", bankImportKey: row.key };
    d.transactions.push(tx);
  }
  return drafts.length + links.length;
}
