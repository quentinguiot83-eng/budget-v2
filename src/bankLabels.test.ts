import { test } from "node:test";
import assert from "node:assert/strict";
import { bankLabelKey, bankLabelMemory, bankRowLabel, cleanBankLabel, importKeyLabel } from "./bankLabels.ts";
import { reconcileBankRows, type BankRow } from "./bankImport.ts";
import { suggestStatementCategories } from "./bankReview.ts";
import { applyPersonalBankReview } from "./personalBankSync.ts";
import { emptyState, type Tx } from "./engine.ts";
import { emptyPersonalState } from "./personal.ts";

test("Libellé bancaire nettoyé : sans date, carte, préfixe ni numéro de magasin", () => {
  const cases: [string, string][] = [
    ["CARTE 16/12/26 PAIN PAN ST BARN2 CB*1045", "Pain Pan St Barn"],
    ["PRLV SEPA BOUYGUES TELECOM", "Bouygues Telecom"],
    ["CARTE 06/12/26 ESSO STAUGUSTIN 2 CB*2266", "Esso Staugustin"],
    ["CARTE 02/12/26 Spotify P4A0536A4 CB*2266", "Spotify"],
    ["CARTE 10/12/26 PAYPAL *PAIEMENT CB*2266", "Paypal Paiement"],
    ["CARTE 11/12/26 LE FOURNIL D'ALL CB*1045", "Le Fournil D'all"],
    ["PRLV SEPA PayPal Europe S.a.r.l. et Cie", "PayPal Europe S.a.r.l. et Cie"],
    ["RETRAIT DAB 16/12/26 SAINT BARNA CB*1045", "Retrait Saint Barna"],
    ["VIR SEPA MGEN", "Virement Mgen"],
    ["VIR INST GUIOT GILLES", "Virement Guiot Gilles"],
    ["VIR Virement depuis Livret Bourso+", "Virement depuis Livret Bourso+"],
    ["CHQ. N.5809204", "Chèque n° 5809204"],
    ["*FRAIS OFFRE METAL 12/2026", "Frais Offre Metal 12/2026"],
    ["CARTE NOIRE CAFE", "Carte Noire Cafe"],
    ["Transfer from QUENTIN", "Transfer from Quentin"],
    ["", "Opération bancaire"],
  ];
  for (const [raw, clean] of cases) assert.equal(cleanBankLabel(raw), clean, raw);
});

test("Clé commerçant stable d'une opération à l'autre (date et carte ignorées)", () => {
  assert.equal(bankLabelKey("CARTE 16/12/26 PAIN PAN ST BARN2 CB*1045"), "pain pan st barn");
  assert.equal(bankLabelKey("CARTE 04/12/26 PAIN PAN ST BARN2 CB*2266"), "pain pan st barn");
  assert.equal(importKeyLabel("csv:cc:2026-12-16|expense|440|carte 16 12 26 pain pan st barn2 cb 1045:1"),
    "carte 16 12 26 pain pan st barn2 cb 1045");
  assert.equal(importKeyLabel(undefined), "");
});

function imported(row: BankRow, description: string, id: string): Tx {
  const key = reconcileBankRows([row], [], "cc")[0].key;
  return { id, type: row.type, account: "cc", amount: row.amount, date: row.date, description,
    category: "courses", bankImportKey: key } as Tx;
}

test("Mémoire des renommages : le nom choisi revient aux synchronisations suivantes", () => {
  const first: BankRow = { index: 0, date: "2026-12-04", description: "CARTE 03/12/26 PAIN PAN ST BARN2 CB*1045", type: "expense", amount: 150 };
  const next = "CARTE 16/12/26 PAIN PAN ST BARN2 CB*2266";
  // Sans renommage, le libellé est seulement nettoyé.
  assert.equal(bankRowLabel(next, "expense", bankLabelMemory([])), "Pain Pan St Barn");
  // Une ancienne importation au libellé brut inchangé n'apprend rien.
  assert.equal(bankRowLabel(next, "expense", bankLabelMemory([imported(first, first.description, "a")])), "Pain Pan St Barn");
  const memory = bankLabelMemory([imported(first, "Au Bon Pain", "a")]);
  assert.equal(bankRowLabel(next, "expense", memory), "Au Bon Pain");
  // Le dernier nom choisi l'emporte ; un crédit du même organisme garde son propre nom.
  const later: BankRow = { ...first, date: "2026-12-10", description: "CARTE 08/12/26 PAIN PAN ST BARN2 CB*1045" };
  assert.equal(bankRowLabel(next, "expense", bankLabelMemory([imported(later, "Boulangerie", "b"), imported(first, "Au Bon Pain", "a")])), "Boulangerie");
  const refund: BankRow = { index: 0, date: "2026-12-09", description: "VIR SEPA MGEN", type: "income", amount: 900 };
  const fee: BankRow = { index: 0, date: "2026-12-07", description: "PRLV SEPA MGEN 112", type: "expense", amount: 723 };
  const health = bankLabelMemory([imported(refund, "Remboursement mutuelle", "r"), imported(fee, "Mutuelle", "f")]);
  assert.equal(bankRowLabel("VIR SEPA MGEN", "income", health), "Remboursement mutuelle");
  assert.equal(bankRowLabel("PRLV SEPA MGEN 112", "expense", health), "Mutuelle");
});

test("Rapprochement inchangé : une opération importée sous un nouveau nom reste « déjà présente »", () => {
  const row: BankRow = { index: 0, date: "2026-12-16", description: "PRLV SEPA BOUYGUES TELECOM", type: "expense", amount: 4798 };
  const tx = imported(row, "Box internet", "t");
  assert.equal(reconcileBankRows([row], [tx], "cc")[0].status, "matched");
  // La catégorie est toujours suggérée d'après le commerçant, même renommé.
  const other: BankRow = { index: 0, date: "2027-01-16", description: "PRLV SEPA BOUYGUES TELECOM", type: "expense", amount: 4798 };
  const rows = reconcileBankRows([other], [tx], "cc");
  assert.deepEqual(suggestStatementCategories(rows, [tx], "cc", new Set(["courses"])), { 0: "courses" });
  const card: BankRow = { index: 0, date: "2026-12-16", description: "CARTE 15/12/26 PAIN PAN ST BARN2 CB*1045", type: "expense", amount: 240 };
  const bread = imported({ ...card, date: "2026-12-04", description: "CARTE 03/12/26 PAIN PAN ST BARN2 CB*2266" }, "CARTE 03/12/26 PAIN PAN ST BARN2 CB*2266", "p");
  assert.deepEqual(suggestStatementCategories(reconcileBankRows([card], [bread], "cc"), [bread], "cc", new Set(["courses"])), { 0: "courses" });
});

test("Synchro perso : l'opération ajoutée reçoit le libellé lisible, la clé reste le libellé brut", () => {
  const s = emptyState();
  const ps = emptyPersonalState();
  ps.account = { id: "p", name: "Revolut", opening: 10000, date: "2026-11-01", category: "perso" };
  const earlier: BankRow = { index: 0, date: "2026-11-20", description: "CARTE 19/11/26 BAR LE ZINC 2 CB*1045", type: "expense", amount: 800 };
  const key = reconcileBankRows([earlier], [], "personal")[0].key;
  ps.transactions = [{ id: "z", type: "expense", amount: 800, date: "2026-11-20", description: "Le Zinc", paymentMethod: "bank", bankImportKey: key }];
  const rows: BankRow[] = [
    { index: 0, date: "2026-12-08", description: "CARTE 07/12/26 BAR LE ZINC 2 CB*1045", type: "expense", amount: 2450 },
    { index: 1, date: "2026-12-09", description: "PRLV SEPA ORANGE SA-ORANGE", type: "expense", amount: 999 },
  ];
  const keys = reconcileBankRows(rows, [], "personal").map(r => r.key);
  let n = 0;
  applyPersonalBankReview(ps, s, "u", rows, keys.map(k => ({ key: k })), [], () => "n" + ++n, "2026-12-31");
  const added = ps.transactions.filter(t => t.id.startsWith("n"));
  assert.deepEqual(added.map(t => t.description), ["Le Zinc", "Orange Sa-Orange"]);
  assert.deepEqual(added.map(t => t.bankImportKey), keys);
});
