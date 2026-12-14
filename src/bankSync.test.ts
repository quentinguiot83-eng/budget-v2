import { test } from "node:test";
import assert from "node:assert/strict";
import { bankSyncFrom, bankSyncPeriodStart, enableBankingCents, enableBankingRows } from "./bankSync.ts";
import { reconcileBankRows } from "./bankImport.ts";
import type { Tx } from "./engine.ts";

test("Enable Banking : montants convertis en centimes entiers, formats douteux refusés", () => {
  assert.equal(enableBankingCents("12.34"), 1234);
  assert.equal(enableBankingCents("-0.5"), 50);
  assert.equal(enableBankingCents("1500"), 150000);
  assert.equal(enableBankingCents("0.00"), null);
  assert.equal(enableBankingCents("1,20"), null);
  assert.equal(enableBankingCents("12.345"), null);
  assert.equal(enableBankingCents(12.34), null);
});

test("Enable Banking : seules les opérations comptabilisées en euros deviennent des lignes", () => {
  const rows = enableBankingRows([
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "42.10" },
      booking_date: "2026-12-10", remittance_information: ["CARTE 09/12", "  CARREFOUR  "] },
    { status: "PDNG", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "5.00" }, booking_date: "2026-12-11" },
    { status: "BOOK", credit_debit_indicator: "CRDT", transaction_amount: { currency: "EUR", amount: "2480.00" },
      value_date: "2026-11-27", debtor: { name: "EMPLOYEUR SA" } },
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "USD", amount: "9.99" }, booking_date: "2026-12-01" },
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "3.00" }, booking_date: "2026-02-30" },
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "8.00" }, booking_date: "2026-12-20" },
  ], "2026-12-14");
  assert.deepEqual(rows, [
    { index: 0, date: "2026-12-10", description: "CARTE 09/12 CARREFOUR", type: "expense", amount: 4210 },
    { index: 1, date: "2026-11-27", description: "EMPLOYEUR SA", type: "income", amount: 248000 },
  ]);
});

test("Enable Banking : une synchro déjà importée ou saisie à la main n'est pas proposée comme nouvelle", () => {
  const rows = enableBankingRows([
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "42.10" }, booking_date: "2026-12-10", remittance_information: ["CARREFOUR"] },
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "18.00" }, booking_date: "2026-12-12", remittance_information: ["BOULANGERIE"] },
    { status: "BOOK", credit_debit_indicator: "DBIT", transaction_amount: { currency: "EUR", amount: "60.00" }, booking_date: "2026-12-13", remittance_information: ["ESSENCE"] },
  ], "2026-12-14");
  const first = reconcileBankRows(rows, [], "acc");
  const imported: Tx = { id: "t1", date: "2026-12-10", type: "expense", amount: 4210, description: "CARREFOUR", account: "acc", category: "food", bankImportKey: first[0].key } as Tx;
  const manual: Tx = { id: "t2", date: "2026-12-11", type: "expense", amount: 1800, description: "Pain", account: "acc", category: "food" } as Tx;
  const again = reconcileBankRows(rows, [imported, manual], "acc");
  assert.deepEqual(again.map(r => r.status), ["matched", "possible", "new"]);
});

test("Enable Banking : la synchro remonte 90 jours sans dépasser l'ouverture du compte", () => {
  assert.equal(bankSyncFrom("2026-12-14"), "2026-09-15");
  assert.equal(bankSyncFrom("2026-12-14", "2026-11-01"), "2026-11-01");
});

test("Enable Banking : période de synchro au choix (jour, semaine en cours, mois en cours)", () => {
  assert.equal(bankSyncPeriodStart("day", "2026-12-14"), "2026-12-14");
  assert.equal(bankSyncPeriodStart("week", "2026-12-14"), "2026-12-14", "lundi");
  assert.equal(bankSyncPeriodStart("week", "2026-12-13"), "2026-12-07", "dimanche → lundi précédent");
  assert.equal(bankSyncPeriodStart("week", "2026-12-17"), "2026-12-14");
  assert.equal(bankSyncPeriodStart("month", "2026-12-14"), "2026-12-01");
});
