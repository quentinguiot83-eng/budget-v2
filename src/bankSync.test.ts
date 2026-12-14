import { test } from "node:test";
import assert from "node:assert/strict";
import { bankBalanceGaps, bankSyncFrom, bankSyncPeriodStart, enableBankingCents, enableBankingRows, enableBankingSignedCents, isBankCardAccount, pickBankBalance } from "./bankSync.ts";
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

test("Soldes bancaires : montant signé, solde instantané privilégié, écarts au centime", () => {
  assert.equal(enableBankingSignedCents("-12.3"), -1230);
  assert.equal(enableBankingSignedCents("0.00"), 0);
  assert.equal(enableBankingSignedCents("-0"), 0);
  assert.equal(enableBankingSignedCents("1 200"), null);
  assert.deepEqual(pickBankBalance([
    { balance_type: "ITAV", balance_amount: { currency: "EUR", amount: "1300.00" } },
    { balance_type: "CLBD", balance_amount: { currency: "EUR", amount: "480.10" }, reference_date: "2026-12-13" },
    { balance_type: "XPCD", balance_amount: { currency: "EUR", amount: "452.60" }, reference_date: "2026-12-14" },
  ]), { amount: 45260, type: "XPCD", date: "2026-12-14" });
  assert.deepEqual(pickBankBalance([{ balance_type: "CLBD", balance_amount: { currency: "EUR", amount: "-35.00" } }]), { amount: -3500, type: "CLBD", date: "" });
  assert.equal(pickBankBalance([{ balance_type: "XPCD", balance_amount: { currency: "USD", amount: "1.00" } }]), null);
  const checks = [
    { scope: "household" as const, uid: "a", name: "Bourso", target: "cc", amount: 45260, type: "XPCD", date: "" },
    { scope: "household" as const, uid: "b", name: "Livret", target: "livret", amount: 1000000, type: "CLBD", date: "" },
    { scope: "personal" as const, uid: "c", name: "Revolut", target: "personal", amount: 12000, type: "XPCD", date: "" },
    { scope: "household" as const, uid: "d", name: "Ancien", target: "supprime", amount: 500, type: "CLBD", date: "" },
  ];
  const wimm: Record<string, number> = { cc: 45260, livret: 990000, personal: 12500 };
  assert.deepEqual(bankBalanceGaps(checks, c => wimm[c.target]).map(g => [g.uid, g.wimm, g.gap]), [["b", 990000, 10000], ["c", 12500, -500]]);
});

test("Soldes bancaires : Wimm compare le compte courant suivi, et la partie banque du compte perso (sans les espèces)", async () => {
  const { emptyState } = await import("./engine.ts");
  const { emptyPersonalState } = await import("./personal.ts");
  const { bankTargets, wimmTargetBalance } = await import("./bankBalances.ts");
  const s = emptyState();
  const base = { rate: 0, cap: 0, capType: "balance" as const, contributed: 0, relay: "", allocation: 0 };
  s.accounts = [
    { ...base, id: "cc", name: "Commun", opening: 100000, date: "2026-12-01", group: "current" },
    { ...base, id: "cash", name: "Espèces", opening: 5000, date: "2026-12-01", group: "current", isCash: true },
    { ...base, id: "livret", name: "Livret A", opening: 500000, date: "2026-12-01", group: "wealth" },
    { ...base, id: "old", name: "Ancien", opening: 0, date: "2026-12-01", group: "wealth", archived: true },
  ] as typeof s.accounts;
  s.transactions = [{ id: "t1", type: "expense", amount: 2500, date: "2026-12-02", description: "Courses", account: "cc", category: "food" } as typeof s.transactions[number]];
  const ps = emptyPersonalState();
  ps.account = { id: "p", name: "Revolut", opening: 20000, date: "2026-12-01", category: "perso" };
  ps.transactions = [
    { id: "p1", type: "expense", amount: 1000, date: "2026-12-03", description: "Café", paymentMethod: "cash" },
    { id: "p2", type: "adjust", cashTransfer: true, amount: 3000, date: "2026-12-02", description: "Retrait" },
    { id: "p3", type: "expense", amount: 2000, date: "2026-12-04", description: "Livre" },
  ];
  assert.deepEqual(bankTargets(s, ps).household.map(t => t.id), ["cc"], "comptes courants seulement");
  assert.deepEqual(bankTargets(s, ps).personal.map(t => t.id), ["personal"]);
  assert.equal(wimmTargetBalance(s, ps, "u", "cc"), 97500);
  assert.equal(wimmTargetBalance(s, ps, "u", "livret"), undefined, "livret non suivi");
  assert.equal(wimmTargetBalance(s, ps, "u", "old"), undefined);
  // 200 € − 30 € retirés − 20 € par carte = 150 € en banque (les 10 € de café sont payés en espèces).
  assert.equal(wimmTargetBalance(s, ps, "u", "personal"), 15000);
});

test("cartes bancaires masquées, comptes courants conservés", () => {
  assert.equal(isBankCardAccount({ cash_account_type: "CARD", product: "Visa" }), true);
  assert.equal(isBankCardAccount({ product: "immediat_debit" }), true);
  assert.equal(isBankCardAccount({ name: "delayed_debit" }), true);
  assert.equal(isBankCardAccount({ name: "immediat_debit" }), true);
  assert.equal(isBankCardAccount({ cash_account_type: "CACC", details: "CAV - BOURSOBANK", account_id: { iban: "FR7600000000000000000004445" } }), false);
  assert.equal(isBankCardAccount({ name: "CAV - BOURSOBANK •••• 4445" }), false);
  assert.equal(isBankCardAccount({ name: "Compte" }), false);
});
