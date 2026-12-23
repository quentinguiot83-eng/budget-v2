import { test } from "node:test";
import assert from "node:assert/strict";
import { accountMovements, compareWithBank, signedMovements } from "./bankComparison";
import { reconcileBankRows, type BankRow } from "./bankImport";
import type { State } from "./engine";

const state = (transactions: State["transactions"]): State => ({
  accounts: [{ id: "cc", name: "Compte commun", group: "current", opening: 100000, date: "2026-01-01" },
    { id: "liv", name: "Livret", group: "savings", opening: 0, date: "2026-01-01" }],
  transactions,
} as unknown as State);
const row = (index: number, date: string, description: string, type: BankRow["type"], amount: number): BankRow =>
  ({ index, date, description, type, amount });

test("comparaison banque / Wimm : les différences expliquent l'écart de solde", () => {
  const s = state([
    { id: "a", type: "expense", amount: 4590, date: "2026-12-03", description: "Courses", account: "cc" },
    // Saisie le 9, comptabilisée le 11 par la banque : même opération.
    { id: "b", type: "expense", amount: 2000, date: "2026-12-09", description: "Pharmacie", account: "cc" },
    { id: "c", type: "income", amount: 320000, date: "2026-12-22", description: "Salaire", account: "cc" },
    // Paiement encore en attente à la banque.
    { id: "d", type: "expense", amount: 1250, date: "2026-12-21", description: "Boulangerie", account: "cc" },
    // Virement vers le livret : sortie du compte courant.
    { id: "e", type: "transfer", amount: 10000, date: "2026-12-05", description: "Épargne", account: "cc", to: "liv" },
    // Hors période ou futur : ignorés.
    { id: "f", type: "expense", amount: 999, date: "2026-11-30", description: "Novembre", account: "cc" },
    { id: "g", type: "expense", amount: 777, date: "2026-12-28", description: "Prévu", account: "cc" },
  ] as State["transactions"]);
  const moves = accountMovements(s, "cc", "2026-12-01", "2026-12-23");
  assert.deepEqual(moves.map(m => [m.id, m.amount]), [["a", -4590], ["b", -2000], ["c", 320000], ["d", -1250], ["e", -10000]]);
  const rows = [
    row(0, "2026-12-03", "CARTE 02/12 COURSES", "expense", 4590),
    row(1, "2026-12-11", "PHARMACIE", "expense", 2000),
    row(2, "2026-12-22", "VIR SALAIRE", "income", 320000),
    row(3, "2026-12-05", "VIR LIVRET", "expense", 10000),
    row(4, "2026-12-15", "PRLV ABONNEMENT", "expense", 1599),
  ];
  const c = compareWithBank(rows, moves, "cc");
  assert.equal(c.matched, 4);
  assert.deepEqual(c.bankOnly.map(r => [r.description, r.signed]), [["PRLV ABONNEMENT", -1599]]);
  assert.deepEqual(c.wimmOnly.map(m => [m.id, m.amount]), [["d", -1250]]);
  // Banque − Wimm : la banque a 15,99 € de moins (abonnement) mais 12,50 € de plus (boulangerie pas encore passée).
  assert.equal(c.explained, -1599 - -1250);
});

test("comparaison banque / Wimm : un même montant n'est associé qu'une fois, et le lien d'import prime", () => {
  const rows = [row(0, "2026-12-10", "CAFE", "expense", 300), row(1, "2026-12-10", "CAFE", "expense", 300)];
  const moves = signedMovements([
    { id: "x", date: "2026-12-10", description: "Café", type: "expense", amount: 300 },
  ], "2026-12-01", "2026-12-31");
  const c = compareWithBank(rows, moves, "cc");
  assert.equal(c.matched, 1);
  assert.equal(c.bankOnly.length, 1, "le deuxième café manque dans Wimm");
  assert.equal(c.wimmOnly.length, 0);
  // Écart de date trop grand : pas la même opération.
  const far = compareWithBank([row(0, "2026-12-20", "CAFE", "expense", 300)], moves, "cc");
  assert.equal(far.matched, 0);
  assert.equal(far.explained, -300 - -300);
  // Lien mémorisé à l'import : associé même si la date saisie dans Wimm est éloignée.
  const key = reconcileBankRows([row(0, "2026-12-20", "CAFE", "expense", 300)], [], "cc")[0].key;
  const linked = compareWithBank([row(0, "2026-12-20", "CAFE", "expense", 300)], [{ ...moves[0], bankImportKey: key }], "cc");
  assert.equal(linked.matched, 1);
});
