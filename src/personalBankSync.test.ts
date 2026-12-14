import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Tx } from "./engine.ts";
import { emptyPersonalState, personalBalance, validatePersonal } from "./personal.ts";
import { ignoreBankRows } from "./bankImport.ts";
import { applyPersonalBankReview, personalBankExisting, reconcilePersonalBankRows } from "./personalBankSync.ts";
import type { BankRow } from "./bankImport.ts";

function setup() {
  const s = emptyState();
  s.transactions = [{ id: "vir", type: "personal_transfer", account: "cc", amount: 30000, date: "2026-12-01",
    description: "Virement perso", category: "perso", personalOwner: "u" } as Tx];
  const ps = emptyPersonalState();
  ps.account = { id: "p", name: "Revolut", opening: 10000, date: "2026-11-01", category: "perso" };
  ps.budgets = [{ id: "sorties", name: "Sorties", amount: 10000, start: "2026-11" }];
  ps.transactions = [
    { id: "cine", type: "expense", amount: 1200, date: "2026-12-05", description: "Cinéma", paymentMethod: "bank" },
    { id: "retrait", type: "adjust", cashTransfer: true, amount: 2000, date: "2026-12-04", description: "Retrait" },
    { id: "cafe", type: "expense", amount: 1200, date: "2026-12-05", description: "Café", paymentMethod: "cash" },
  ];
  const rows: BankRow[] = [
    { index: 0, date: "2026-12-02", description: "Transfer from QUENTIN", type: "income", amount: 30000 },
    { index: 1, date: "2026-12-05", description: "UGC CINE", type: "expense", amount: 1200 },
    { index: 2, date: "2026-12-08", description: "BAR LE ZINC", type: "expense", amount: 2450 },
    { index: 3, date: "2026-12-09", description: "To pocket", type: "expense", amount: 5000 },
    { index: 4, date: "2026-12-04", description: "ATM RETRAIT", type: "expense", amount: 2000 },
  ];
  let n = 0;
  return { s, ps, rows, id: () => "new" + ++n };
}

test("Synchro perso : virements du foyer et dépenses par carte reconnus, espèces ignorées", () => {
  const { s, ps, rows } = setup();
  assert.deepEqual(reconcilePersonalBankRows(rows, ps, s, "u").map(r => r.status), ["possible", "possible", "new", "new", "possible"]);
  const candidates = reconcilePersonalBankRows(rows, ps, s, "u");
  assert.equal(candidates[1].status, "possible", "cinéma par carte");
  // Le café payé en espèces n'est jamais une correspondance ; le retrait l'est.
  assert.deepEqual(personalBankExisting(ps, s, "u").map(t => [t.id, t.type]).sort(),
    [["cine", "expense"], ["retrait", "expense"], ["vir", "income"]]);
});

test("Synchro perso : import, correspondances et lignes ignorées ne reviennent plus", () => {
  const { s, ps, rows, id } = setup();
  const first = reconcilePersonalBankRows(rows, ps, s, "u");
  const before = personalBalance(ps, s, "u", "2026-12-31");
  ignoreBankRows(ps, [first[3]], "personal");
  applyPersonalBankReview(ps, s, "u", rows,
    [{ key: first[2].key, budgetId: "sorties" }],
    [{ key: first[0].key, transactionId: "vir" }, { key: first[1].key, transactionId: "cine" }], id, "2026-12-14");
  assert.doesNotThrow(() => validatePersonal(ps));
  const added = ps.transactions.find(t => t.id === "new1")!;
  assert.deepEqual({ ...added }, { id: "new1", type: "expense", amount: 2450, date: "2026-12-08", description: "BAR LE ZINC",
    paymentMethod: "bank", bankImportKey: first[2].key, budgetId: "sorties" });
  assert.equal(personalBalance(ps, s, "u", "2026-12-31"), before - 2450, "seule la nouvelle dépense change le solde");
  assert.equal(s.transactions.length, 1, "le foyer n'est pas modifié");
  assert.deepEqual(reconcilePersonalBankRows(rows, ps, s, "u").map(r => r.status), ["matched", "matched", "matched", "ignored", "possible"]);
  // Rejouer les mêmes choix est refusé : rien n'entre deux fois.
  assert.throws(() => applyPersonalBankReview(ps, s, "u", rows, [{ key: first[2].key }], [], id, "2026-12-14"), /existe déjà/);
  assert.throws(() => applyPersonalBankReview(ps, s, "u", rows, [], [{ key: first[0].key, transactionId: "vir" }], id, "2026-12-14"), /plus valable/);
});

test("Synchro perso : un crédit externe devient un versement, hors période refusé", () => {
  const { s, ps, id } = setup();
  const rows: BankRow[] = [
    { index: 0, date: "2026-12-10", description: "Remboursement ami", type: "income", amount: 1500 },
    { index: 1, date: "2026-10-10", description: "Ancien", type: "expense", amount: 900 },
  ];
  const r = reconcilePersonalBankRows(rows, ps, s, "u");
  applyPersonalBankReview(ps, s, "u", rows, [{ key: r[0].key }], [], id, "2026-12-14");
  assert.equal(ps.transactions.at(-1)!.type, "adjust");
  assert.equal(ps.transactions.at(-1)!.amount, 1500);
  assert.throws(() => applyPersonalBankReview(ps, s, "u", rows, [{ key: r[1].key }], [], id, "2026-12-14"), /période/);
  assert.throws(() => applyPersonalBankReview(ps, s, "u", rows, [{ key: "x" }], [], id, "2026-12-14"), /existe déjà/);
});
