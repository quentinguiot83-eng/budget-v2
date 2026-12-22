import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  salaryBudgetMonth,
  incomeBudgetMonth,
  addMonths,
  dues,
  stats,
  balance,
  personalEnvelope,
  personalBudgetEnvelope,
  validate,
  allocation,
  project,
  loanRemaining,
  ruleProgress,
  type Rule,
  today,
  month,
  monthEndAvailable,
  monthlyPlan,
  monthlyReview,
  budgetOverruns,
  shiftMonth,
  dateAt,
  dailyProjection,
  markIncomeSourceReceived,
  incomeSourceReceived,
  matchIncomeSource,
  matchDue,
  dailyAllowance,
  salaryReminderFor,
  pendingSalaryEstimate,
  savingsBasis,
  monthLabel,
  monthBudgetBalance,
  withTrackingStart,
  consecutiveBudgetOverruns,
  creditFinishedOn,
  creditSchedule,
  adaptiveSavings,
  habitualSavingsCapacity,
} from "./engine";
import {
  personalProjection,
  type PersonalState,
} from "./personal";
function fixture() {
  const s = emptyState();
  s.accounts = [
    {
      id: "current",
      name: "Courant",
      opening: 100000,
      date: "2020-01-01",
      group: "current",
      rate: 0,
      cap: 0,
      capType: "balance",
      contributed: 0,
      relay: "",
      allocation: 0,
    },
    {
      id: "save",
      name: "Épargne",
      opening: 0,
      date: "2020-01-01",
      group: "wealth",
      rate: 0,
      cap: 0,
      capType: "balance",
      contributed: 0,
      relay: "",
      allocation: 100,
    },
  ];
  s.categories = [
    {
      id: "food",
      name: "Courses",
      icon: "food",
      budgets: { "2020-01": 40000 },
    },
  ];
  s.income = 400000;
  return s;
}
// La courbe déduit l'épargne du mois suivant le jour du salaire qui la finance :
// en fin de mois, elle vaut la balance de trésorerie moins cette épargne.
const nextSavings = (s: ReturnType<typeof fixture>, m: string) => monthEndAvailable(s, shiftMonth(m, 1)).savings;

test("disponible : balance prévue en fin de mois, stable tant que tout se passe comme prévu", () => {
  const s = fixture();
  const m = month();
  // Rien n'est encore arrivé ni dépensé ce mois-ci : la balance prévue
  // s'appuie entièrement sur l'estimation habituelle (revenus, budgets,
  // épargne), dès le premier jour du mois.
  const start = monthEndAvailable(s);
  assert.equal(start.remainingIncome, 400000);
  assert.equal(start.savings, 360000);
  assert.equal(start.available, 100000);

  // Le salaire arrive : le solde augmente, le revenu encore attendu baisse
  // d'autant — la balance prévue ne bouge pas.
  s.transactions.push({ id: "salary", type: "income", amount: 400000, date: today(),
    budgetMonth: m, description: "Salaire", account: "current" });
  assert.equal(monthEndAvailable(s).available, start.available);

  // Les courses du mois sont achetées comme prévu : solde et budget restant
  // baissent de concert — toujours stable.
  s.transactions.push({ id: "courses", type: "expense", amount: 30000, date: today(),
    description: "Courses", account: "current", category: "food" });
  assert.equal(monthEndAvailable(s).available, start.available);

  // L'épargne du mois est versée comme prévu — stable, encore.
  s.transactions.push({ id: "saving", type: "transfer", amount: 360000, date: today(),
    description: "Épargne", account: "current", to: "save", savingMonth: m });
  assert.equal(monthEndAvailable(s).available, start.available);

  // Une dépense imprévue, elle, fait bien baisser la balance prévue.
  s.transactions.push({ id: "surprise", type: "expense", amount: 5000, date: today(),
    description: "Imprévu", account: "current" });
  assert.equal(monthEndAvailable(s).available, start.available - 5000);
});
test("disponible : les mois suivants partent de la balance prévue du mois précédent", () => {
  const s = fixture();
  const m0 = month();
  const m1 = shiftMonth(m0, 1);
  const m2 = shiftMonth(m0, 2);
  const current = monthEndAvailable(s, m0);
  // Rien n'a encore eu lieu pour ces mois-là : le solde de départ est la
  // balance prévue du mois d'avant, pas le solde réel d'aujourd'hui.
  assert.equal(monthEndAvailable(s, m1).cash, current.available);
  assert.equal(monthEndAvailable(s, m2).cash, monthEndAvailable(s, m1).available);
  // Même estimation reconduite chaque mois (fixture) : la balance se répète.
  assert.equal(monthEndAvailable(s, m1).available, current.available);

  // Une charge fixe propre au mois suivant s'y réserve, pas dans le mois en cours
  // ; l'épargne du mois suivant l'absorbe automatiquement, donc la balance
  // prévue reste stable (même logique que pour le mois en cours).
  s.rules = [{ id: "rent", name: "Loyer", account: "current", category: "food",
    amount: 10000, start: dateAt(m1, 1), interval: 1, count: 1, kind: "fixed" }];
  assert.equal(monthEndAvailable(s, m0).fixed, 0);
  assert.equal(monthEndAvailable(s, m1).fixed, 10000);
  assert.equal(monthEndAvailable(s, m1).available, current.available);
});
test("disponible : une échéance en retard du mois en cours n'est pas déduite deux fois du mois suivant", () => {
  const s = fixture();
  const m0 = month();
  const m1 = shiftMonth(m0, 1);
  s.rules = [{ id: "energy", name: "Énergie", account: "current", category: "food",
    amount: 5000, start: dateAt(m0, 1), interval: 1, count: 1, kind: "fixed" }];
  const current = monthEndAvailable(s, m0);
  assert.equal(current.fixed, 5000);
  // Le mois en cours a déjà réservé cette échéance en retard dans son propre
  // disponible ; le mois suivant part de ce disponible et ne doit pas la
  // reprendre une seconde fois dans son propre « fixed ».
  const next = monthEndAvailable(s, m1);
  assert.equal(next.cash, current.available);
  assert.equal(next.fixed, 0);
});
test("projection quotidienne : rejoint exactement la balance prévisionnelle en fin de mois", () => {
  const s = fixture();
  const m = month();
  const points = dailyProjection(s, m);
  const totals = monthEndAvailable(s, m);
  assert.equal(points.length, Number(totals.end.slice(8, 10)));
  assert.equal(points[points.length - 1].date, totals.end);
  assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m));
});
test("projection quotidienne : un mois suivant rejoint aussi sa balance prévisionnelle", () => {
  const s = fixture();
  const m1 = shiftMonth(month(), 1);
  s.rules = [{ id: "rent", name: "Loyer", account: "current", category: "food",
    amount: 10000, start: dateAt(m1, 5), interval: 1, count: 1, kind: "fixed" }];
  const points = dailyProjection(s, m1);
  const totals = monthEndAvailable(s, m1);
  assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m1));
  // Rien n'a encore eu lieu ce mois-là : tous les jours sont projetés.
  assert.ok(points.every((p) => !p.real));
  // L'échéance du 5 apparaît ce jour-là précisément, pas avant ni après.
  const dueDay = points.find((p) => p.date === dateAt(m1, 5));
  assert.ok(dueDay!.items.some((i) => i.title === "Loyer" && i.amount === -10000));
  assert.ok(points.filter((p) => p.date !== dateAt(m1, 5))
    .every((p) => !p.items.some((i) => i.title === "Loyer")));
});
test("projection quotidienne : les jours passés sont réels et valent le solde réel du jour", () => {
  const s = fixture();
  const m = month();
  const todayIndex = Number(today().slice(8, 10));
  const points = dailyProjection(s, m);
  for (let d = 1; d <= todayIndex; d++) {
    assert.equal(points[d - 1].real, true);
    assert.equal(points[d - 1].balance, balance(s, "current", dateAt(m, d)));
  }
  if (todayIndex < points.length) assert.equal(points[todayIndex].real, false);
});
test("projection quotidienne : les jours réels listent les vraies opérations du jour", () => {
  const s = fixture();
  const m = month();
  s.transactions.push({ id: "groceries", type: "expense", amount: 2500,
    date: today(), description: "Courses", category: "food", account: "current" });
  const points = dailyProjection(s, m);
  const todayIndex = Number(today().slice(8, 10));
  const todayPoint = points[todayIndex - 1];
  assert.equal(todayPoint.real, true);
  assert.ok(todayPoint.items.some((i) => i.title === "Courses" && i.amount === -2500));
});
test("projection quotidienne : budget variable restant réparti à parts égales, total exact", () => {
  const s = fixture();
  const m = month();
  const points = dailyProjection(s, m);
  const totals = monthEndAvailable(s, m);
  const totalFoodDrop = points.flatMap((p) => p.items)
    .filter((i) => i.title === "Courses")
    .reduce((sum, i) => sum - i.amount, 0);
  assert.equal(totalFoodDrop, totals.variableRemaining);
  // Ces parts estimées sont marquées pour être regroupées à l'affichage.
  assert.ok(points.flatMap((p) => p.items).filter((i) => i.title === "Courses").every((i) => i.kind === "budget"));
});
test("projection quotidienne : un mois passé est entièrement réel", () => {
  const s = fixture();
  const past = shiftMonth(month(), -1);
  const points = dailyProjection(s, past);
  assert.ok(points.every((p) => p.real));
  assert.ok(points.every((p) => p.items.length === 0));
});
test("disponible : payer une échéance ou l'épargne ne les déduit pas deux fois", () => {
  const s = fixture();
  const date = today();
  const m = month();
  s.rules = [{ id: "rent", name: "Loyer", account: "current", category: "food",
    amount: 10000, start: date, interval: 1, count: 1, kind: "fixed" }];
  s.transactions.push({ id: "salary", type: "income", amount: 400000,
    date, budgetMonth: m, description: "Salaire", account: "current" });
  const before = monthEndAvailable(s);
  assert.equal(before.fixed, 10000);
  assert.equal(before.savings, 350000);
  // 40000 de budget « Courses » (fixture) pas encore dépensé sont aussi réservés.
  assert.equal(before.variableRemaining, 40000);
  assert.equal(before.available, 100000);
  s.transactions.push({ id: "rent-paid", type: "expense", amount: 10000,
    date, description: "Loyer", account: "current", fixed: true,
    dueKey: dues(s, m)[0].key });
  assert.equal(monthEndAvailable(s).available, before.available);
  s.transactions.push({ id: "saving", type: "transfer", amount: 100000,
    date, description: "Épargne", account: "current", to: "save", savingMonth: m });
  assert.equal(monthEndAvailable(s).savings, 250000);
  assert.equal(monthEndAvailable(s).available, before.available);
});
test("disponible : salaire du mois suivant reçu en avance, et projet à financer", () => {
  const s = fixture();
  // Perçu aujourd'hui mais affecté au budget du mois prochain : l'argent est
  // réellement sur le compte, donc toujours compté ; l'estimation habituelle
  // (400000, fixture) reste ce qu'on attend encore pour CE mois-ci.
  s.transactions.push({ id: "next-salary", type: "income", amount: 400000,
    date: today(), budgetMonth: shiftMonth(month(), 1), incomeType: "Salaire",
    description: "Salaire suivant", account: "current" });
  const a = monthEndAvailable(s);
  assert.equal(a.remainingIncome, 400000);
  assert.equal(a.savings, 360000);
  assert.equal(a.available, 500000);

  // Un virement anticipé pour le mois prochain sort réellement de l'argent
  // du compte ce mois-ci : le disponible baisse d'autant, pour de vrai.
  s.transactions.push({ id: "next-saving", type: "transfer", amount: 50000,
    date: today(), savingMonth: shiftMonth(month(), 1), account: "current",
    to: "save", description: "Épargne du mois suivant" });
  const b = monthEndAvailable(s);
  assert.equal(b.available, a.available - 50000);

  // Un projet à financer ce mois-ci le réduit aussi ; soldé, il ne compte plus.
  s.projects.push({ id: "p", name: "Projet", type: "other", date: today(),
    amount: 120000, account: "current", active: true, settled: false });
  assert.equal(monthEndAvailable(s).available, b.available - 120000);
  s.projects[0].settled = true;
  assert.equal(monthEndAvailable(s).available, b.available);
});
test("disponible : un revenu du mois suivant déjà daté dans le futur de ce mois compte sans attendre sa date", (t) => {
  const s = fixture();
  const m = month();
  const futureDate = dateAt(m, 31);
  if (futureDate === today()) { t.skip("dernier jour du mois"); return; }
  const before = monthEndAvailable(s, m);
  // Salaire du mois prochain versé en avance, daté dans le futur (pas encore
  // sur le compte aujourd'hui) : l'argent arrivera bien avant la fin de ce
  // mois-ci, même s'il ne compte pas dans l'estimation habituelle de ce mois.
  s.transactions.push({ id: "next-salary-future", type: "income", amount: 400000,
    date: futureDate, budgetMonth: shiftMonth(m, 1), incomeType: "Salaire",
    description: "Salaire suivant", account: "current" });
  const after = monthEndAvailable(s, m);
  assert.equal(after.remainingIncome, before.remainingIncome);
  assert.equal(after.available, before.available + 400000);
});
test("disponible : un revenu déjà compté en avance ne double pas quand le mois concerné est atteint", () => {
  const s = fixture();
  const m = month();
  const m1 = shiftMonth(m, 1);
  const m2 = shiftMonth(m, 2);
  // Daté dans le mois suivant (m1), mais budgété pour celui d'après (m2).
  s.transactions.push({ id: "future-salary", type: "income", amount: 400000,
    date: dateAt(m1, 5), budgetMonth: m2, incomeType: "Salaire",
    description: "Salaire futur", account: "current" });
  const m1Totals = monthEndAvailable(s, m1);
  // m1 reçoit l'argent (futureIncome) sans que ça réduise sa propre estimation.
  assert.equal(m1Totals.remainingIncome, 400000);
  // m2 l'attend déjà (connu), donc son estimation habituelle est déjà couverte :
  // le disponible de m2 ne l'ajoute pas une deuxième fois.
  const m2Totals = monthEndAvailable(s, m2);
  assert.equal(m2Totals.remainingIncome, 0);
  assert.equal(m2Totals.cash, m1Totals.available);
  // Le disponible de m2 retombe sur son rythme habituel (même épargne et
  // budget variable que chaque mois) : le salaire n'est compté qu'une fois,
  // déjà reflété dans son solde de départ.
  assert.equal(m2Totals.available, 100000);
});
test("projection quotidienne : un revenu déjà daté apparaît à sa date, pas à la fin du mois", () => {
  const s = fixture();
  const m1 = shiftMonth(month(), 1);
  s.transactions.push({ id: "future-salary", type: "income", amount: 400000,
    date: dateAt(m1, 12), budgetMonth: shiftMonth(m1, 1), incomeType: "Salaire",
    description: "Salaire du mois d'après", account: "current" });
  const points = dailyProjection(s, m1);
  const totals = monthEndAvailable(s, m1);
  assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m1));
  const day12 = points.find((p) => p.date === dateAt(m1, 12));
  assert.ok(day12!.items.some((i) => i.title === "Salaire du mois d'après" && i.amount === 400000));
  // Pas de double comptage sur le dernier jour.
  assert.ok(!points[points.length - 1].items.some((i) => i.title === "Salaire du mois d'après"));
});
test("projection quotidienne : le salaire pas encore confirmé apparaît à son jour habituel, pas à la fin du mois", () => {
  const s = fixture();
  const m = month();
  // Fixture : salaryDay par défaut (27), salaire pas encore reçu ce mois-ci.
  const salaryDay = Math.min(31, Math.max(1, s.salaryDay ?? 27));
  const points = dailyProjection(s, m);
  const totals = monthEndAvailable(s, m);
  // Le total final ne change pas : seul l'endroit où il apparaît change.
  assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m));
  const salaryDate = dateAt(m, salaryDay);
  const salaryIndex = points.findIndex((p) => p.date === salaryDate);
  if (salaryIndex >= Number(today().slice(8, 10))) {
    assert.ok(points[salaryIndex].items.some(
      (i) => i.title === "Revenu attendu" && i.amount === totals.remainingIncome,
    ));
    // Pas une deuxième fois en fin de mois.
    assert.ok(!points[points.length - 1].items.some((i) => i.title === "Revenus restants"));
  }
});
test("projection quotidienne : des revenus habituels confirmés n'apparaissent plus comme à venir", () => {
  const s = fixture();
  const m = month();
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "n", name: "Salaire Manue", amount: 246000, day: 27, frequency: "monthly", receivedMonths: [] },
  ];
  s.income = 400000;
  const totals = monthEndAvailable(s, m);
  const points = dailyProjection(s, m);
  assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m));
  const salaryDay27Index = Number(dateAt(m, 27).slice(8, 10)) - 1;
  if (salaryDay27Index >= Number(today().slice(8, 10))) {
    const day27 = points[salaryDay27Index];
    assert.ok(day27.items.some((i) => i.title === "Salaire Quentin" && i.amount === 154000));
    assert.ok(day27.items.some((i) => i.title === "Salaire Manue" && i.amount === 246000));

    // Une fois confirmé pour ce mois, ce revenu ne doit plus être projeté à
    // son jour habituel : il attend d'être réellement saisi comme avant.
    s.incomeSources[0].receivedMonths = [m];
    const pointsAfter = dailyProjection(s, m);
    const day27After = pointsAfter[salaryDay27Index];
    assert.ok(!day27After.items.some((i) => i.title === "Salaire Quentin"));
    assert.ok(day27After.items.some((i) => i.title === "Salaire Manue" && i.amount === 246000));
    // La courbe suit le solde réel : cocher « déjà reçu » sans saisir de
    // transaction ne fait pas entrer d'argent sur le compte, donc son
    // dernier point baisse d'autant — contrairement à la balance
    // prévisionnelle (budget), qui elle ne bouge pas tant qu'aucune
    // transaction n'est saisie.
    assert.equal(monthEndAvailable(s, m).available, totals.available);
    assert.equal(pointsAfter[pointsAfter.length - 1].balance, totals.available - nextSavings(s, m) - 154000);
  }
});
test("projection quotidienne : un revenu qui finance le mois suivant apparaît quand même sur le compte à sa date", () => {
  const s = fixture();
  const m = month();
  // Le salaire du 27 finance le mois suivant (réglage par défaut) : la
  // balance prévisionnelle (budget) l'exclut donc du disponible de ce mois,
  // mais l'argent arrive bel et bien sur le compte le 27.
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] },
  ];
  s.income = 154000;
  // Un salaire du mois précédent, déjà reçu, finance déjà le budget de ce
  // mois-ci : le disponible de ce mois ne compte donc plus aucun revenu
  // restant, bien que le salaire du 27 ne soit pas encore arrivé.
  s.transactions.push({ id: "prev-salary", type: "income", amount: 154000,
    date: dateAt(shiftMonth(m, -1), 27), budgetMonth: m, incomeType: "Salaire",
    description: "Salaire du mois précédent", account: "current" });
  const totals = monthEndAvailable(s, m);
  assert.equal(totals.remainingIncome, 0);
  const points = dailyProjection(s, m);
  const salaryDay27Index = Number(dateAt(m, 27).slice(8, 10)) - 1;
  if (salaryDay27Index >= Number(today().slice(8, 10))) {
    const day27 = points[salaryDay27Index];
    assert.ok(day27.items.some((i) => i.title === "Salaire Quentin" && i.amount === 154000));
    // La courbe (solde réel) encaisse ce revenu, contrairement à la balance
    // prévisionnelle qui reste volontairement disciplinée.
    assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m) + 154000);
  }
});
test("projection quotidienne : le mois suivant repart du solde réel de fin de mois, salaire du 27 compris", () => {
  const s = fixture();
  const m = month();
  const m1 = shiftMonth(m, 1);
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] },
  ];
  s.income = 154000;
  s.transactions.push({ id: "prev-salary", type: "income", amount: 154000,
    date: dateAt(shiftMonth(m, -1), 27), budgetMonth: m, incomeType: "Salaire",
    description: "Salaire du mois précédent", account: "current" });
  const lastDay = Number(monthEndAvailable(s, m).end.slice(8, 10));
  if (Number(today().slice(8, 10)) < lastDay) {
    const current = dailyProjection(s, m);
    const next = dailyProjection(s, m1);
    // Le salaire du 27, sur le compte fin de mois, n'est pas perdu au
    // passage au mois suivant : l'écart avec la balance prévisionnelle
    // (qui l'exclut) se retrouve tel quel.
    assert.equal(current[current.length - 1].balance - monthEndAvailable(s, m).available, 154000 - nextSavings(s, m));
    assert.equal(next[next.length - 1].balance - monthEndAvailable(s, m1).available, 154000 - nextSavings(s, m1));
  }
});
test("revenu habituel reçu : marqué pour le mois où il tombe, rappel global synchronisé si tous le sont", () => {
  const s = fixture();
  const m = month();
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "n", name: "Salaire Manue", amount: 246000, day: 27, frequency: "monthly", receivedMonths: [] },
  ];
  s.salaryReceivedMonths = [];
  markIncomeSourceReceived(s, "q", m);
  assert.deepEqual(s.incomeSources.find((x) => x.id === "q")!.receivedMonths, [m]);
  assert.deepEqual(s.incomeSources.find((x) => x.id === "n")!.receivedMonths, []);
  // Un seul des deux revenus confirmé : le rappel global reste actif.
  assert.ok(!s.salaryReceivedMonths!.includes(m));

  markIncomeSourceReceived(s, "n", m);
  // Les deux sont confirmés pour ce mois : le rappel global l'est aussi.
  assert.ok(s.salaryReceivedMonths!.includes(m));

  // Idempotent : une deuxième confirmation du même revenu n'ajoute rien en double.
  markIncomeSourceReceived(s, "q", m);
  assert.deepEqual(s.incomeSources.find((x) => x.id === "q")!.receivedMonths, [m]);

  // Un identifiant inconnu est ignoré sans effet.
  const before = JSON.stringify(s.incomeSources);
  markIncomeSourceReceived(s, "inconnu", m);
  assert.equal(JSON.stringify(s.incomeSources), before);
});
test("revenu habituel reçu : confirmer un mois ne retire pas la confirmation d'un autre mois", () => {
  const s = fixture();
  const m = month();
  const m1 = shiftMonth(m, 1);
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [m] },
  ];
  s.salaryReceivedMonths = [m];
  // Un salaire versé en avance pour le mois suivant, daté dans celui-ci.
  markIncomeSourceReceived(s, "q", m1);
  assert.deepEqual(s.incomeSources[0].receivedMonths, [m, m1]);
  assert.ok(s.salaryReceivedMonths!.includes(m) && s.salaryReceivedMonths!.includes(m1));
});
test("disponible : budget variable restant réservé, sans double déduction", (t) => {
  const s = fixture();
  const m = month();
  const before = monthEndAvailable(s);
  // 40000 de budget « Courses » (fixture), rien dépensé : tout réservé.
  assert.equal(before.variableRemaining, 40000);
  assert.equal(before.available, 100000);

  // Une dépense courses déjà payée réduit d'autant le reste à réserver,
  // sans rien changer au total (le solde a déjà baissé du même montant).
  s.transactions.push({ id: "courses", type: "expense", amount: 15000,
    date: today(), description: "Courses", account: "current", category: "food" });
  const after = monthEndAvailable(s);
  assert.equal(after.variableRemaining, 25000);
  assert.equal(after.available, before.available);

  // Une dépense courses déjà saisie à l'avance (mais ce mois-ci) est prise en
  // compte une seule fois : via le budget restant, pas aussi via « committed ».
  const futureDate = dateAt(m, 31);
  if (futureDate === today()) { t.skip("dernier jour du mois"); return; }
  s.transactions.push({ id: "courses-future", type: "expense", amount: 10000,
    date: futureDate, description: "Courses de fin de mois",
    account: "current", category: "food" });
  const future = monthEndAvailable(s);
  // Comptée une fois dans « committed » (dépense déjà saisie) et une fois en
  // moins dans le budget restant : le total ne bouge pas (vérifié ci-dessous).
  assert.equal(future.committed, 10000);
  assert.equal(future.variableRemaining, 15000);
  assert.equal(future.available, after.available);
});
test("disponible : une charge fixe payée dans une catégorie budgétée n'entame pas son budget variable", () => {
  const s = fixture();
  const m = month();
  s.rules = [{ id: "rent", name: "Loyer", account: "current", category: "food",
    amount: 10000, start: today(), interval: 1, count: 1, kind: "fixed" }];
  const before = monthEndAvailable(s);
  assert.equal(before.fixed, 10000);
  assert.equal(before.variableRemaining, 40000);
  s.transactions.push({ id: "rent-paid", type: "expense", amount: 10000,
    date: today(), description: "Loyer", account: "current", category: "food",
    fixed: true, dueKey: dues(s, m)[0].key });
  const after = monthEndAvailable(s);
  assert.equal(after.fixed, 0);
  // Le budget « Courses » reste entier : le loyer n'est pas une dépense variable.
  assert.equal(after.variableRemaining, 40000);
  assert.equal(after.available, before.available);
});
test("disponible : une catégorie liée à un compte personnel n'est pas réservée deux fois", () => {
  const s = fixture();
  s.categories[0].personalOwner = "owner";
  const a = monthEndAvailable(s);
  assert.equal(a.variableRemaining, 0);
});
test("disponible : retards réservés, échéances annulées et comptes séparés exclus", () => {
  const s = fixture();
  const old = dateAt(shiftMonth(month(), -1), 1);
  s.rules = [{ id: "late", name: "Retard", account: "current", category: "food",
    amount: 20000, start: old, interval: 12, count: 1, kind: "credit" },
    { id: "wealth", name: "Épargne", account: "save", category: "food",
      amount: 30000, start: today(), interval: 12, count: 1, kind: "fixed" }];
  assert.equal(monthEndAvailable(s).fixed, 20000);
  s.cancelled.push(dues(s, month(old))[0].key);
  assert.equal(monthEndAvailable(s).fixed, 0);
  s.accounts.push({ ...s.accounts[0], id: "archive", opening: 900000, archived: true });
  assert.equal(monthEndAvailable(s).cash, 100000);
});
test("disponible : projet voyage déjà financé et épargne marquée faite", () => {
  const s = fixture();
  s.projects.push({ id: "p", name: "Voyage", type: "travel", date: today(),
    amount: 20000, account: "current", active: true, settled: false });
  s.trips.push({ id: "trip", name: "Voyage", start: today(), end: today(),
    budget: 20000, categories: [], projectId: "p" });
  s.transactions.push({ id: "fund", type: "transfer", date: today(), amount: 20000,
    account: "current", to: "save", trip: "trip", description: "Financement" });
  assert.equal(monthEndAvailable(s).projectReserve, 0);
  s.transactions.push({ id: "income", type: "income", date: today(), amount: 400000,
    account: "current", budgetMonth: month(), description: "Salaire" });
  s.savingDoneMonths = [month()];
  assert.equal(monthEndAvailable(s).savings, 0);
});
test("disponible : paiement futur réservé une seule fois et virement interne neutre", (t) => {
  const s = fixture();
  const futureDate = dateAt(month(), 31);
  if (futureDate === today()) { t.skip("dernier jour du mois"); return; }
  s.rules = [{ id: "due", name: "Charge", account: "current", category: "food",
    amount: 20000, start: futureDate, interval: 12, count: 1, kind: "fixed" }];
  const before = monthEndAvailable(s).available;
  s.transactions.push({ id: "future", type: "expense", date: futureDate, amount: 20000,
    account: "current", description: "Charge", dueKey: dues(s, month())[0].key });
  assert.equal(monthEndAvailable(s).fixed, 0);
  assert.equal(monthEndAvailable(s).committed, 20000);
  assert.equal(monthEndAvailable(s).available, before);
  s.accounts.push({ ...s.accounts[0], id: "second", opening: 0 });
  s.transactions.push({ id: "internal", type: "transfer", date: futureDate, amount: 10000,
    account: "current", to: "second", description: "Interne" });
  assert.equal(monthEndAvailable(s).available, before);
  s.transactions.push({ id: "salary", type: "income", date: today(), amount: 400000,
    account: "current", description: "Salaire" });
  const beforeSaving = monthEndAvailable(s).available;
  s.transactions.push({ id: "planned-saving", type: "transfer", date: futureDate, amount: 100000,
    account: "current", to: "save", savingMonth: month(), description: "Épargne programmée" });
  assert.equal(monthEndAvailable(s).available, beforeSaving);
});
test("bilan mensuel : dépenses payées, voyages et comptes personnels séparés", () => {
  const s = fixture();
  s.accounts.push({ ...s.accounts[0], id: "personal", group: "personal" });
  s.categories[0].archived = month();
  s.transactions.push(
    { id: "food", type: "expense", amount: 4200, date: today(), account: "current", category: "food", description: "Courses" },
    { id: "fixed", type: "expense", amount: 5000, date: today(), account: "current", fixed: true, description: "Charge" },
    { id: "trip", type: "expense", amount: 10000, date: today(), account: "current", trip: "trip", description: "Voyage" },
    { id: "personal", type: "expense", amount: 3000, date: today(), account: "personal", category: "food", description: "Perso" },
  );
  const r = monthlyReview(s, month());
  assert.equal(r.spending, 9200);
  assert.equal(r.travelSpending, 10000);
  assert.deepEqual(r.categories.map((c) => [c.name, c.amount]), [["Sans catégorie", 5000], ["Courses", 4200]]);
});
test("bilan mensuel : épargne au mois affecté, transferts internes exclus", () => {
  const s = fixture();
  s.transactions.push(
    { id: "saving", type: "transfer", amount: 15000, date: today(), account: "current", to: "save", savingMonth: shiftMonth(month(), 1), description: "Épargne" },
    { id: "internal", type: "transfer", amount: 4000, date: today(), account: "save", to: "current", description: "Retrait" },
    { id: "future", type: "transfer", amount: 10000, date: dateAt(shiftMonth(month(), 1), 1), account: "current", to: "save", description: "Futur" },
  );
  s.savingDoneMonths = [month()];
  assert.equal(monthlyReview(s, month()).savings, 0);
  assert.equal(monthlyReview(s, shiftMonth(month(), 1)).savings, 15000);
});
test("bilan mensuel : comparaison à durée comparable et mois terminés complets", () => {
  const s = fixture();
  const previous = shiftMonth(month(), -1);
  const comparable = dateAt(previous, Number(today().slice(8)));
  s.transactions.push(
    { id: "now", type: "expense", amount: 2000, date: today(), account: "current", description: "Actuel" },
    { id: "previous", type: "expense", amount: 1000, date: comparable, account: "current", description: "Comparable" },
  );
  if (comparable !== dateAt(previous, 31)) s.transactions.push({ id: "late", type: "expense", amount: 9000, date: dateAt(previous, 31), account: "current", description: "Fin de mois" });
  const r = monthlyReview(s, month());
  assert.equal(r.previousSpending, 1000);
  assert.equal(r.difference, 1000);
  assert.equal(r.previousCutoff, comparable);
  assert.equal(monthlyReview(s, previous).spending, comparable === dateAt(previous, 31) ? 1000 : 10000);
  assert.equal(monthlyReview(s, shiftMonth(previous, -1)).hasPreviousExpenses, false);
});
test("alerte budget : seuil strict et montant du dépassement actualisé", () => {
  const s = fixture();
  const tx = { id: "food", type: "expense" as const, amount: 40000, date: today(), account: "current", category: "food", description: "Courses" };
  s.transactions.push(tx);
  assert.deepEqual(budgetOverruns(s, month()), []);
  tx.amount = 42800;
  assert.equal(budgetOverruns(s, month())[0].excess, 2800);
  tx.amount = 46000;
  assert.equal(budgetOverruns(s, month())[0].excess, 6000);
  s.categories[0].budgets[month()] = 50000;
  assert.deepEqual(budgetOverruns(s, month()), []);
});
test("alerte budget : charges fixes, voyages, dates futures et comptes personnels exclus", () => {
  const s = fixture();
  s.accounts.push({ ...s.accounts[0], id: "personal", group: "personal" });
  const tx = { type: "expense" as const, amount: 90000, date: today(), account: "current", category: "food", description: "Dépense" };
  s.transactions.push({ ...tx, id: "fixed", fixed: true }, { ...tx, id: "trip", trip: "trip" },
    { ...tx, id: "personal", account: "personal" },
    { ...tx, id: "future", date: dateAt(shiftMonth(month(), 1), 1) });
  assert.deepEqual(budgetOverruns(s, month()), []);
});
test("alerte budget : budget zéro, suppression et catégories archivées", () => {
  const s = fixture();
  s.categories[0].budgets[month()] = 0;
  s.transactions.push({ id: "food", type: "expense", amount: 100, date: today(), account: "current", category: "food", description: "Courses" });
  assert.equal(budgetOverruns(s, month())[0].excess, 100);
  s.categories[0].archived = month();
  assert.deepEqual(budgetOverruns(s, month()), []);
  delete s.categories[0].archived;
  s.transactions = [];
  assert.deepEqual(budgetOverruns(s, month()), []);
});
test("31 janvier, février, mars et année bissextile", () => {
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(addMonths("2024-01-31", 2), "2024-03-31");
  assert.equal(addMonths("2025-01-31", 1), "2025-02-28");
});
test("échéances sans lissage et pas de double part fixe", () => {
  const s = fixture();
  s.rules = [
    {
      id: "annual",
      name: "Annuel",
      category: "food",
      account: "current",
      amount: 120000,
      start: "2025-01-15",
      interval: 12,
      count: 0,
      kind: "fixed",
    },
    {
      id: "quarter",
      name: "Trimestre",
      category: "food",
      account: "current",
      amount: 30000,
      start: "2025-11-30",
      interval: 3,
      count: 0,
      kind: "fixed",
    },
  ];
  assert.equal(stats(s, "2026-01").fixed, 120000);
  assert.equal(stats(s, "2026-02").fixed, 30000);
  assert.equal(stats(s, "2026-03").fixed, 0);
  assert.equal(stats(s, "2026-01").capacity, 240000);
  assert.equal(dues(s, "2026-02")[0].date, "2026-02-28");
});
test("virement équilibré et exclu des revenus/dépenses", () => {
  const s = fixture();
  s.transactions.push({
    id: "t",
    type: "transfer",
    account: "current",
    to: "save",
    amount: 30000,
    date: today(),
    description: "Épargne",
  });
  assert.equal(balance(s, "current"), 70000);
  assert.equal(balance(s, "save"), 30000);
  assert.equal(stats(s, month()).income, 0);
  assert.equal(stats(s, month()).spending, 0);
  assert.equal(balance(s, "current") + balance(s, "save"), 100000);
});
test("voyage hors enveloppes mais débité", () => {
  const s = fixture();
  s.trips = [
    {
      id: "trip",
      name: "Test",
      start: today(),
      end: today(),
      budget: 50000,
      categories: [],
    },
  ];
  s.transactions.push({
    id: "travel",
    type: "expense",
    account: "current",
    amount: 8000,
    date: today(),
    description: "Voyage",
    trip: "trip",
  });
  assert.equal(stats(s, month()).spending, 0);
  assert.equal(balance(s, "current"), 92000);
});
test("refus double validation échéance et référence inconnue", () => {
  const s = fixture();
  s.transactions = [
    {
      id: "one",
      type: "expense",
      account: "current",
      amount: 1000,
      date: today(),
      description: "Facture",
      dueKey: "r:2026-01-01",
    },
    {
      id: "two",
      type: "expense",
      account: "current",
      amount: 1000,
      date: today(),
      description: "Facture",
      dueKey: "r:2026-01-01",
    },
  ];
  assert.throws(() => validate(s), /déjà/);
  s.transactions.pop();
  s.transactions[0].account = "other-household";
  assert.throws(() => validate(s), /Compte inconnu/);
});
test("une dépense future isolée reste refusée ; une échéance ponctuelle est valide", () => {
  const s = fixture();
  const futureDate = dateAt(shiftMonth(month(), 1), 15);
  // Sans échéance correspondante, une dépense future reste bloquée :
  // c'est ce filet que « Dépense à venir » contourne en créant une échéance.
  s.transactions.push({ id: "orpheline", type: "expense", account: "current",
    amount: 5000, date: futureDate, description: "Dépense sans échéance" });
  assert.throws(() => validate(s), /crée une échéance/);
  s.transactions.pop();

  // Une échéance ponctuelle (une seule fois) satisfait l'état sans dépense
  // saisie : rien à valider tant qu'elle n'est pas due.
  s.rules = [{ id: "cadeau", name: "Cadeau anniversaire", account: "current",
    category: "food", amount: 5000, start: futureDate, interval: 1, count: 1, kind: "fixed" }];
  assert.doesNotThrow(() => validate(s));
  const due = dues(s, month(futureDate))[0];
  assert.equal(due.date, futureDate);
  assert.equal(due.paid, undefined);
});
test("un revenu futur reste valide sans échéance : il n'existe pas d'échéancier de revenus", () => {
  const s = fixture();
  const futureDate = dateAt(shiftMonth(month(), 1), 15);
  s.transactions.push({ id: "a-venir", type: "income", account: "current",
    amount: 50000, date: futureDate, description: "Remboursement attendu" });
  assert.doesNotThrow(() => validate(s));
  // Pas encore compté dans le solde actuel, puisqu'il n'est pas encore arrivé.
  assert.equal(balance(s, "current"), 100000);
});
test("avancement d'un échéancier : échéances payées, en cours et annulées", () => {
  const s = fixture();
  const start = dateAt(shiftMonth(month(), -1), 5);
  const rule: Rule = { id: "credit", name: "Canapé", account: "current",
    category: "food", amount: 10000, start, interval: 1, count: 4, kind: "credit" };
  s.rules = [rule];
  assert.deepEqual(ruleProgress(s, rule), { paid: 0, remainingCount: 4, remaining: 40000 });

  s.transactions.push({ id: "p1", type: "expense", account: "current", amount: 10000,
    date: start, description: "Canapé", dueKey: dues(s, shiftMonth(month(), -1))[0].key });
  assert.deepEqual(ruleProgress(s, rule), { paid: 1, remainingCount: 3, remaining: 30000 });

  // Une échéance annulée n'est ni payée ni comptée comme restant à régler.
  s.cancelled.push(dues(s, month())[0].key);
  assert.deepEqual(ruleProgress(s, rule), { paid: 1, remainingCount: 2, remaining: 20000 });
});
test("plafond de solde, de versements, relais et reliquat", () => {
  const s = fixture();
  s.accounts[1].cap = 10000;
  s.accounts[1].relay = "relay";
  s.accounts.push({
    ...s.accounts[1],
    id: "relay",
    relay: "",
    cap: 0,
    allocation: 0,
  });
  let p = allocation(s, 20000, { save: 5000, relay: 0 }, { save: 0, relay: 0 });
  assert.equal(p.amounts.save, 5000);
  assert.equal(p.amounts.relay, 15000);
  assert.equal(p.unused, 0);
  s.accounts[1].capType = "deposits";
  p = allocation(s, 20000, { save: 5000, relay: 0 }, { save: 9000, relay: 0 });
  assert.equal(p.amounts.save, 1000);
  assert.equal(p.amounts.relay, 19000);
  s.accounts[1].relay = "";
  p = allocation(s, 20000, { save: 0 }, { save: 10000 });
  assert.equal(p.unused, 20000);
});
test("refus boucle relais et répartition > 100%", () => {
  const s = fixture();
  s.accounts[1].relay = "save";
  assert.throws(() => validate(s), /boucle/);
  s.accounts[1].relay = "";
  s.accounts[1].allocation = 101;
  assert.throws(() => validate(s), /100/);
});
test("projection zéro rendement et crédits terminés", () => {
  const s = fixture();
  s.income = 10000;
  s.categories = [];
  s.rules = [
    {
      id: "credit",
      name: "Achat",
      category: "food",
      account: "current",
      amount: 5000,
      start: addMonths(today(), 1),
      interval: 1,
      count: 2,
      kind: "credit",
    },
  ];
  assert.equal(project(s, 1).at(-1)!.wealth, 110000);
});
test("prêt puis remboursement sans gonfler revenus", () => {
  const s = fixture();
  s.loans = [
    { id: "l", name: "Ami", amount: 30000, date: today(), account: "current" },
  ];
  s.transactions = [
    {
      id: "l1",
      type: "loan",
      amount: 30000,
      date: today(),
      account: "current",
      description: "Prêt",
      loanId: "l",
    },
    {
      id: "l2",
      type: "repay",
      amount: 10000,
      date: today(),
      account: "current",
      description: "Remboursement",
      loanId: "l",
    },
  ];
  assert.equal(loanRemaining(s, "l"), 20000);
  assert.equal(balance(s, "current"), 80000);
  assert.equal(stats(s, month()).income, 0);
  s.transactions[1].amount = 40000;
  assert.throws(() => validate(s), /dépasse/);
});
test("budgets historisés et archivage", () => {
  const s = fixture();
  s.categories[0].budgets["2026-03"] = 50000;
  assert.equal(stats(s, "2026-02").variable, 40000);
  assert.equal(stats(s, "2026-03").variable, 50000);
  s.categories[0].archived = "2026-04";
  assert.equal(stats(s, "2026-03").variable, 50000);
  assert.equal(stats(s, "2026-04").variable, 0);
});
test("projet financé non déduit, projet impossible explicite", () => {
  const s = fixture();
  s.categories = [];
  s.income = 0;
  s.accounts[1].opening = 10000;
  s.projects = [
    {
      id: "p",
      name: "Projet",
      type: "Autre",
      amount: 15000,
      account: "save",
      active: true,
      settled: false,
      date: addMonths(today(), 1),
    },
  ];
  assert.equal(project(s, 1).at(-1)!.wealth, 0);
  assert.equal(project(s, 1).at(-1)!.deficit, 5000);
  // La cause du manque est nommée : le projet, son compte et son premier mois.
  assert.deepEqual(project(s, 1).at(-1)!.deficitCauses,
    [{ kind: "project", label: "Projet", account: "save", amount: 5000, since: month(addMonths(today(), 1)) }]);
  s.projects[0].settled = true;
  assert.equal(project(s, 1).at(-1)!.deficitCauses, undefined);
  assert.equal(project(s, 1).at(-1)!.wealth, 10000);
});


test("épargne du mois : seuls les salaires comptent comme revenu", () => {
  const s = fixture();
  const m = month();
  s.transactions.push(
    { id: "salary", type: "income", amount: 300000, date: today(),
      budgetMonth: m, description: "Salaire", account: "current", incomeType: "Salaire" },
    { id: "refund", type: "income", amount: 50000, date: today(),
      description: "Remboursement", account: "current", incomeType: "Remboursement" },
    { id: "bonus", type: "income", amount: 20000, date: today(),
      description: "Prime", account: "current", incomeType: "Prime" },
  );
  const monthly = stats(s, m);
  // Les revenus du mois restent complets ; seule l'épargne est limitée aux salaires.
  assert.equal(monthly.income, 370000);
  assert.equal(monthly.salaryIncome, 300000);
  assert.equal(monthly.actualCapacity, 300000 - monthly.fixed - monthly.variable);
  assert.equal(monthlyPlan(s, m).amounts.save, 300000 - monthly.fixed - monthly.variable);
});

test("épargne du mois : un remboursement seul ne déclenche pas le calcul réel", () => {
  const s = fixture();
  const m = month();
  s.transactions.push({ id: "refund", type: "income", amount: 50000, date: today(),
    description: "Remboursement", account: "current", incomeType: "Remboursement" });
  const monthly = stats(s, m);
  assert.equal(monthly.salaryIncome, 0);
  // Sans salaire reçu, le plan reste basé sur l'estimation mensuelle.
  assert.equal(monthlyPlan(s, m).amounts.save, Math.max(0, monthly.capacity));
  // Le disponible en fin de mois, lui, réserve l'épargne dès le début du mois
  // sur cette même estimation : il ne doit pas attendre un salaire réel pour
  // ne pas chuter d'un coup le jour où celui-ci est saisi.
  assert.equal(monthEndAvailable(s).savings, Math.max(0, monthly.capacity));
});

test("mois budgétaire explicite du salaire", () => {
  const s = fixture();

  s.transactions.push({
    id: "salary-budget-month",
    type: "income",
    account: "current",
    amount: 200000,
    date: "2020-01-27",
    description: "Salaire",
    incomeType: "Salaire",
    budgetMonth: "2020-02",
  });

  assert.equal(stats(s, "2020-01").income, 0);
  assert.equal(stats(s, "2020-02").income, 200000);

  // Le solde bancaire utilise toujours la vraie date du 27 janvier.
  assert.equal(balance(s, "current", "2020-01-31"), 300000);
});


test("opérations antérieures au solde de départ : historique sans impact sur le solde", () => {
  const s = fixture();

  s.accounts[0].date = "2025-01-15";

  s.transactions = [
    {
      id: "old-expense",
      type: "expense",
      account: "current",
      amount: 5000,
      date: "2025-01-10",
      description: "Ancienne dépense",
      category: "food",
    },
    {
      id: "old-income",
      type: "income",
      account: "current",
      amount: 7000,
      date: "2025-01-12",
      description: "Ancien revenu",
      incomeType: "Autre",
    },
    {
      id: "new-expense",
      type: "expense",
      account: "current",
      amount: 10000,
      date: "2025-01-20",
      description: "Dépense après le solde",
      category: "food",
    },
  ];

  assert.doesNotThrow(() => validate(s));

  // Solde de départ 1000 €.
  // Les deux mouvements avant le 15 janvier sont ignorés.
  // Seule la dépense de 100 € du 20 janvier est déduite.
  assert.equal(balance(s, "current", "2025-01-31"), 90000);
});


test("compte perso, mensualité, avance et report", () => {

  const s = fixture();

  s.categories.push({
    id: "perso",
    name: "Perso Quentin",
    icon: "games",
    budgets: { "2020-01": 15000 },
  });

  s.accounts.push({
    id: "personal",
    name: "Compte perso Quentin",
    opening: 0,
    date: "2020-01-01",
    group: "personal",
    rate: 0,
    cap: 0,
    capType: "balance",
    contributed: 0,
    relay: "",
    allocation: 0,
    personalCategory: "perso",
  });

  s.rules.push({
    id: "phone",
    name: "Téléphone en 4 fois",
    category: "perso",
    account: "current",
    amount: 4000,
    start: "2020-01-10",
    interval: 1,
    count: 4,
    kind: "credit",
  });

  let envelope = personalEnvelope(s, "personal", "2020-01");

  assert.equal(envelope.base, 15000);
  assert.equal(envelope.committed, 4000);
  assert.equal(envelope.remaining, 11000);

  // Le paiement en plusieurs fois reste inclus dans les 150 €,
  // il ne transforme pas l'enveloppe en 190 €.
  assert.equal(stats(s, "2020-01").fixed, 4000);
  assert.equal(stats(s, "2020-01").variable, 51000);
  assert.equal(stats(s, "2020-01").capacity, 345000);

  s.transactions.push({
    id: "personal-transfer",
    type: "transfer",
    account: "current",
    to: "personal",
    amount: 11000,
    date: "2020-01-05",
    description: "Budget perso",
  });

  envelope = personalEnvelope(s, "personal", "2020-01");

  assert.equal(envelope.committed, 15000);
  assert.equal(envelope.remaining, 0);

  // Avance supplémentaire de 30 €.
  s.transactions.push({
    id: "advance",
    type: "transfer",
    account: "current",
    to: "personal",
    amount: 3000,
    date: "2020-01-20",
    description: "Avance perso",
  });

  envelope = personalEnvelope(s, "personal", "2020-01");

  assert.equal(envelope.carryOut, 3000);

  const february = personalEnvelope(s, "personal", "2020-02");

  // Février : 150 € - 30 € de report = 120 € disponibles.
  // La mensualité de 40 € laisse donc 80 € à virer.
  assert.equal(february.available, 12000);
  assert.equal(february.committed, 4000);
  assert.equal(february.remaining, 8000);

  // Une dépense faite depuis le compte perso ne revient pas
  // une deuxième fois dans le budget commun.
  s.transactions.push({
    id: "personal-expense",
    type: "expense",
    account: "personal",
    amount: 2500,
    date: "2020-02-12",
    description: "Jeu",
    category: "perso",
  });

  assert.equal(
    personalEnvelope(s, "personal", "2020-02").committed,
    4000,
  );

  assert.equal(balance(s, "personal", "2020-02-28"), 11500);

});


test("avance perso de 500 euros répartie sur 10 mois", () => {

  const s = fixture();

  s.categories.push({
    id: "perso-advance",
    name: "Loisirs Quentin",
    icon: "games",
    budgets: {
      "2026-10": 15000,
    },
    personalOwner: "quentin",
    personalSince: "2026-10",
  });

  s.transactions.push({
    id: "advance-500",
    type: "personal_transfer",
    amount: 50000,
    date: "2026-10-01",
    description: "Avance compte perso",
    account: "current",
    category: "perso-advance",
    personalOwner: "quentin",
    personalKind: "advance",
    personalMonths: 10,
    personalStartMonth: "2026-10",
  });

  const october =
    personalBudgetEnvelope(
      s,
      "quentin",
      "perso-advance",
      "2026-10",
    );

  assert.equal(
    october.base,
    15000,
  );

  assert.equal(
    october.committed,
    5000,
  );

  assert.equal(
    october.remaining,
    10000,
  );

  const july =
    personalBudgetEnvelope(
      s,
      "quentin",
      "perso-advance",
      "2027-07",
    );

  assert.equal(
    july.committed,
    5000,
  );

  assert.equal(
    july.remaining,
    10000,
  );

  const august =
    personalBudgetEnvelope(
      s,
      "quentin",
      "perso-advance",
      "2027-08",
    );

  assert.equal(
    august.committed,
    0,
  );

  assert.equal(
    august.remaining,
    15000,
  );

  // Les 500 € sortent bien immédiatement
  // du compte courant.
  assert.equal(
    balance(
      s,
      "current",
      "2026-10-01",
    ),
    50000,
  );

});


test("mensualité perso catégorisée incluse dans le budget perso sans double comptage", () => {

  const s = fixture();
  const currentMonth = month();
  const nextDate = addMonths(
    currentMonth + "-01",
    1,
  );

  s.categories.push({
    id: "perso",
    name: "Perso",
    icon: "other",
    budgets: {
      [currentMonth]: 15000,
    },
    personalOwner: "quentin",
    personalSince: currentMonth,
  });

  const p: PersonalState = {
    schema: 1,
    account: {
      id: "personal",
      name: "Revolut",
      opening: 0,
      date: currentMonth + "-01",
      category: "perso",
    },
    transactions: [],
    budgets: [
      {
        id: "sorties",
        name: "Sorties",
        amount: 5000,
        start: currentMonth,
      },
    ],
    rules: [
      {
        id: "credit-perso",
        name: "Achat",
        amount: 2000,
        start: nextDate,
        interval: 1,
        count: 3,
        budgetId: "sorties",
      },
    ],
  };

  const projection =
    personalProjection(
      p,
      s,
      "quentin",
      1,
    );

  // Le foyer verse 150 €.
  // Sorties prévoit 50 €, dont la mensualité de 20 €.
  // On obtient donc +100 € par mois, pas +80 €.
  // La projection part de la clôture estimée du mois en cours (+100 €)
  // puis ajoute le mois suivant (+100 €).
  assert.equal(
    projection.at(-1)?.balance,
    20000,
  );

});


test("fiscalité à la sortie du PEA sur la plus-value", () => {

  const s = fixture();

  s.categories = [];
  s.income = 0;

  const a =
    s.accounts.find(
      (x) => x.id === "save",
    )!;

  a.opening = 120000;
  a.contributed = 100000;
  a.rate = 0;
  a.allocation = 0;

  a.taxMode = "exit";
  a.taxRate = 18.6;

  const p =
    project(
      s,
      1,
    ).at(-1)!;

  // Valeur : 1 200 €
  // Versements : 1 000 €
  // Gains : 200 €
  // 18,6 % = 37,20 €
  assert.equal(
    p.taxEstimate,
    3720,
  );

  assert.equal(
    p.wealthNet,
    116280,
  );

});


test("livret fiscalisé capitalise après fiscalité", () => {

  const s = fixture();

  s.categories = [];
  s.income = 0;

  const a =
    s.accounts.find(
      (x) => x.id === "save",
    )!;

  a.opening = 100000;
  a.contributed = 100000;
  a.rate = 5;
  a.allocation = 0;

  a.taxMode = "yield";
  a.taxRate = 31.4;

  const p =
    project(
      s,
      10,
    ).at(-1)!;

  assert.ok(
    p.wealth >
      p.wealthNet,
  );

  assert.equal(
    p.taxEstimate,
    p.wealth -
      p.wealthNet,
  );

});

test("plusieurs comptes courants gardent leurs soldes individuels et un total consolidé", () => {
  const s=fixture();
  s.accounts.push({...s.accounts[0],id:"second-current",name:"Compte secondaire",opening:70000});
  assert.doesNotThrow(()=>validate(s));
  s.transactions.push({id:"interbank",type:"transfer",account:"current",to:"second-current",
    amount:15000,date:today(),description:"Virement entre comptes courants"});
  s.transactions.push({id:"card",type:"expense",account:"second-current",
    amount:2000,date:today(),description:"Achat",category:"food"});
  assert.equal(balance(s,"current"),85000);
  assert.equal(balance(s,"second-current"),83000);
  assert.equal(monthEndAvailable(s).cash,168000);
  assert.equal(s.accounts.filter(a=>a.group==="current").length,2);
});

test("renommer un compte bancaire conserve son ID, son solde et toutes ses opérations", () => {
  const s=fixture();
  s.transactions.push({id:"income-1",type:"income",account:"current",date:today(),
    amount:12345,description:"Revenu"});
  const before=balance(s,"current");
  s.accounts.find(a=>a.id==="current")!.name="Mon compte BoursoBank";
  assert.doesNotThrow(()=>validate(s));
  assert.equal(balance(s,"current"),before);
  assert.equal(s.transactions[0].account,"current");
  assert.equal(s.accounts.find(a=>a.id==="current")!.name,"Mon compte BoursoBank");
});

test("disponible : une hypothèse des Projections ne réserve rien", () => {
  const s = fixture();
  s.projects.push({ id: "h", name: "Hypothèse", type: "Autre", date: today(),
    amount: 20000, account: "current", active: true, settled: false, plan: true });
  assert.equal(monthEndAvailable(s).projectReserve, 0);
  s.projects[0].plan = false;
  assert.equal(monthEndAvailable(s).projectReserve, 20000);
});

test("salaire reçu : déduit de l'opération rattachée, et de nouveau attendu si on la supprime", () => {
  const s = fixture();
  const m = "2026-12";
  s.incomeSources = [{ id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] }];
  const src = s.incomeSources[0];
  assert.equal(incomeSourceReceived(s, src, m), false);
  s.transactions.push({ id: "sal", type: "income", amount: 153500, date: "2026-12-27",
    description: "VIR SALAIRE", account: "current", incomeType: "Salaire", incomeSource: "q" });
  assert.equal(incomeSourceReceived(s, src, m), true);
  // Le mois d'après reste attendu.
  assert.equal(incomeSourceReceived(s, src, "2027-01"), false);
  s.transactions = [];
  assert.equal(incomeSourceReceived(s, src, m), false);
  // Les anciennes confirmations manuelles restent valables.
  src.receivedMonths = [m];
  assert.equal(incomeSourceReceived(s, src, m), true);
});
test("saisie d'un revenu : le salaire habituel proche en montant et en date est proposé", () => {
  const s = fixture();
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "m", name: "Salaire Manue", amount: 248000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "p", name: "Prime annuelle", amount: 150000, day: 27, frequency: "annual", receivedMonths: [] },
  ];
  assert.equal(matchIncomeSource(s, 153000, "2026-12-26")?.id, "q");
  assert.equal(matchIncomeSource(s, 250000, "2026-12-29")?.id, "m");
  // Montant trop éloigné, date trop éloignée, ou montant invalide : rien.
  assert.equal(matchIncomeSource(s, 90000, "2026-12-27"), undefined);
  assert.equal(matchIncomeSource(s, 154000, "2026-12-05"), undefined);
  assert.equal(matchIncomeSource(s, 0, "2026-12-27"), undefined);
  // Déjà reçu ce mois-ci : plus proposé.
  s.transactions.push({ id: "sal", type: "income", amount: 154000, date: "2026-12-27",
    description: "Salaire", account: "current", incomeSource: "q" });
  assert.equal(matchIncomeSource(s, 154000, "2026-12-27"), undefined);
});
test("saisie d'une dépense : l'échéance fixe non payée du même compte est proposée", () => {
  const s = fixture();
  s.rules = [
    { id: "net", name: "Internet", amount: 3000, account: "current", start: "2026-01-08", interval: 1, count: 0, kind: "fixed" },
    { id: "loyer", name: "Loyer", amount: 80000, account: "current", start: "2026-01-01", interval: 1, count: 0, kind: "fixed" },
  ] as Rule[];
  const due = matchDue(s, 2999, "2026-12-09", "current");
  assert.equal(due?.rule.id, "net");
  assert.equal(due?.date, "2026-12-08");
  // Échéance de fin de mois réglée au début du mois suivant.
  assert.equal(matchDue(s, 80000, "2026-12-30", "current")?.date, "2027-01-01");
  // Autre compte, montant éloigné : rien.
  assert.equal(matchDue(s, 3000, "2026-12-08", "save"), undefined);
  assert.equal(matchDue(s, 6000, "2026-12-08", "current"), undefined);
  // Déjà payée : plus proposée.
  s.transactions.push({ id: "p", type: "expense", amount: 3000, date: "2026-12-08", description: "Internet",
    account: "current", fixed: true, dueKey: "net:2026-12-08" });
  assert.equal(matchDue(s, 3000, "2026-12-08", "current"), undefined);
});

test("import de relevé : rattachement automatique seulement si la ressemblance est nette", () => {
  const s = fixture();
  s.rules = [
    { id: "net", name: "Internet", amount: 3000, account: "current", start: "2026-01-08", interval: 1, count: 0, kind: "fixed" },
  ] as Rule[];
  s.incomeSources = [{ id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] }];
  // Montant exact à quelques jours : échéance reconnue.
  assert.equal(matchDue(s, 3000, "2026-12-10", "current", { strict: true })?.rule.id, "net");
  // Montant voisin (restaurant à 29,50 €) ou date trop loin : rien d'automatique.
  assert.equal(matchDue(s, 2950, "2026-12-08", "current", { strict: true }), undefined);
  assert.equal(matchDue(s, 3000, "2026-12-15", "current", { strict: true }), undefined);
  // Salaire à ±5 %, à 5 jours près.
  assert.equal(matchIncomeSource(s, 150000, "2026-12-26", { strict: true })?.id, "q");
  assert.equal(matchIncomeSource(s, 140000, "2026-12-27", { strict: true }), undefined);
  assert.equal(matchIncomeSource(s, 154000, "2026-12-20", { strict: true }), undefined);
});

test("reste par jour : réparti sur les jours restants, aujourd'hui compris", () => {
  // 13 décembre : 19 jours jusqu'au 31 inclus.
  assert.equal(dailyAllowance(56000, "2026-12", "2026-12-13"), 2947);
  // Dernier jour du mois : tout le reste.
  assert.equal(dailyAllowance(56000, "2026-12", "2026-12-31"), 56000);
  // Mois à venir : tout le mois (février 2027 = 28 jours).
  assert.equal(dailyAllowance(28000, "2027-02", "2026-12-13"), 1000);
  // Mois passé, reste nul ou dépassé : rien à afficher.
  assert.equal(dailyAllowance(56000, "2026-11", "2026-12-13"), null);
  assert.equal(dailyAllowance(0, "2026-12", "2026-12-13"), null);
  assert.equal(dailyAllowance(-2400, "2026-12", "2026-12-13"), null);
});

test("rappel de salaire : un rappel par revenu habituel non rattaché, à partir de sa date", () => {
  const s = fixture();
  const m = "2026-12";
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "m", name: "Salaire Manue", amount: 248000, day: 25, frequency: "monthly", receivedMonths: [] },
    { id: "p", name: "Prime annuelle", amount: 150000, day: 1, frequency: "annual", receivedMonths: [] },
  ];
  s.transactions = [];
  // Avant la date : rien.
  assert.equal(salaryReminderFor(s, m, "2026-12-24"), undefined);
  // Le 25 : Manue ; le revenu annuel n'est pas concerné.
  assert.equal(salaryReminderFor(s, m, "2026-12-25")?.source?.id, "m");
  assert.equal(salaryReminderFor(s, m, "2026-12-28")?.date, "2026-12-25");
  // Manue rattaché : c'est au tour de Quentin.
  s.transactions.push({ id: "a", type: "income", amount: 248000, date: "2026-12-25",
    description: "Salaire", account: "current", incomeType: "Salaire", incomeSource: "m" });
  assert.equal(salaryReminderFor(s, m, "2026-12-28")?.source?.id, "q");
  // Les deux rattachés : plus de rappel.
  s.transactions.push({ id: "b", type: "income", amount: 154000, date: "2026-12-27",
    description: "Salaire", account: "current", incomeType: "Salaire", incomeSource: "q" });
  assert.equal(salaryReminderFor(s, m, "2026-12-28"), undefined);
});

test("rappel de salaire : anciens usages conservés", () => {
  const s = fixture();
  const m = "2026-12";
  s.transactions = [];
  // Sans revenus habituels : jour de salaire réglé, éteint par un salaire saisi.
  s.incomeSources = [];
  s.salaryDay = 27;
  assert.equal(salaryReminderFor(s, m, "2026-12-26"), undefined);
  assert.equal(salaryReminderFor(s, m, "2026-12-27")?.date, "2026-12-27");
  s.transactions.push({ id: "a", type: "income", amount: 150000, date: "2026-12-27",
    description: "Salaire", account: "current", incomeType: "Salaire" });
  assert.equal(salaryReminderFor(s, m, "2026-12-28"), undefined);
  // Avec revenus habituels : un salaire saisi sans rattachement ou une
  // confirmation manuelle du mois éteignent aussi le rappel.
  s.incomeSources = [{ id: "q", name: "Salaire Quentin", amount: 154000, day: 27, frequency: "monthly", receivedMonths: [] }];
  assert.equal(salaryReminderFor(s, m, "2026-12-28"), undefined);
  s.transactions = [];
  assert.equal(salaryReminderFor(s, m, "2026-12-28")?.source?.id, "q");
  s.salaryReceivedMonths = [m];
  assert.equal(salaryReminderFor(s, m, "2026-12-28"), undefined);
});

test("épargne du mois : un salaire arrivé compte pour son montant réel, l'autre reste estimé", () => {
  const s = fixture();
  const m = month();
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 150000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "m", name: "Salaire Manue", amount: 250000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "p", name: "Prime annuelle", amount: 90000, day: 27, frequency: "annual", receivedMonths: [] },
  ];
  s.income = 400000;
  const charges = () => stats(s, m).fixed + stats(s, m).variable;
  const planned = () => Object.values(monthlyPlan(s, m).amounts).reduce((a, b) => a + b, 0);
  // Aucun salaire : estimation.
  assert.equal(pendingSalaryEstimate(s, m), 0);
  assert.equal(savingsBasis(s, m).estimated, true);
  assert.equal(savingsBasis(s, m).income, stats(s, m).plannedIncome);
  assert.equal(planned(), Math.max(0, 400000 - charges()));
  // Manue arrivée (2 480 €) : réel pour elle, estimé pour Quentin (1 500 €).
  s.transactions.push({ id: "a", type: "income", amount: 248000, date: today(), budgetMonth: m,
    description: "Salaire Manue", account: "current", incomeType: "Salaire", incomeSource: "m" });
  assert.equal(pendingSalaryEstimate(s, m), 150000);
  assert.equal(planned(), Math.max(0, 248000 + 150000 - charges()));
  // L'explication (i) et le contrôle des virements utilisent la même base.
  const basis = savingsBasis(s, m);
  assert.equal(basis.estimated, false);
  assert.equal(basis.received, 248000);
  assert.equal(basis.pending, 150000);
  assert.equal(basis.capacity, 398000 - charges());
  // Les deux arrivés : réel uniquement.
  s.transactions.push({ id: "b", type: "income", amount: 151000, date: today(), budgetMonth: m,
    description: "Salaire Quentin", account: "current", incomeType: "Salaire", incomeSource: "q" });
  assert.equal(pendingSalaryEstimate(s, m), 0);
  assert.equal(planned(), Math.max(0, 399000 - charges()));
  // Mois suivant, rien d'arrivé : estimation.
  assert.equal(Object.values(monthlyPlan(s, shiftMonth(m, 1)).amounts).reduce((a, b) => a + b, 0),
    Math.max(0, 400000 - stats(s, shiftMonth(m, 1)).fixed - stats(s, shiftMonth(m, 1)).variable));
});

test("épargne du mois : salaire saisi sans rattachement, ancien calcul (réel seulement)", () => {
  const s = fixture();
  const m = month();
  s.incomeSources = [
    { id: "q", name: "Salaire Quentin", amount: 150000, day: 27, frequency: "monthly", receivedMonths: [] },
    { id: "m", name: "Salaire Manue", amount: 250000, day: 27, frequency: "monthly", receivedMonths: [] },
  ];
  s.transactions.push({ id: "a", type: "income", amount: 248000, date: today(), budgetMonth: m,
    description: "Salaire", account: "current", incomeType: "Salaire" });
  assert.equal(pendingSalaryEstimate(s, m), 0);
});
test("projection quotidienne : l'épargne part le jour du salaire qui la finance", () => {
  const s = fixture();
  const m1 = shiftMonth(month(), 1);
  s.salaryDay = 27;
  const points = dailyProjection(s, m1);
  const day27 = points.find((p) => p.date === dateAt(m1, 27))!;
  // Salaire du 27 (finance m+2) et épargne de m+2 le même jour.
  const saving = day27.items.find((i) => i.title === "Épargne de " + monthLabel(shiftMonth(m1, 1)));
  assert.equal(saving?.amount, -nextSavings(s, m1));
  assert.ok(saving!.amount < 0);
  // Plus rien en fin de mois, et l'épargne de m1 n'est pas reprise (déjà partie le 27 du mois précédent).
  assert.ok(!points.at(-1)!.items.some((i) => i.title.startsWith("Épargne")));
  assert.ok(!points.flatMap((p) => p.items).some((i) => i.title === "Épargne du mois à verser"));
  // Mois en cours : l'épargne encore due part dès le premier jour projeté.
  const m = month();
  const current = dailyProjection(s, m);
  const due = monthEndAvailable(s, m).savings;
  const firstProjected = current.find((p) => !p.real);
  if (firstProjected && due > 0) assert.ok(firstProjected.items.some((i) => i.title === "Épargne du mois à verser" && i.amount === -due));
});
test("balance prévisionnelle : revenus − (dépenses faites + à venir + budget restant)", () => {
  const s = fixture();
  const m = month();
  // 4 000 € de revenus, 400 € de courses à dépenser : il reste 3 600 €.
  let b = monthBudgetBalance(s, m);
  assert.equal(b.income, 400000);
  assert.equal(b.spent, 0);
  assert.equal(b.budgetRemaining, 40000);
  assert.equal(b.balance, 360000);
  // Des courses dans le budget et le salaire prévu ne la font pas bouger.
  s.transactions.push({ id: "c", type: "expense", amount: 30000, date: today(), category: "food", account: "current", description: "Courses" });
  s.transactions.push({ id: "sal", type: "income", amount: 400000, date: today(), budgetMonth: m, incomeType: "Salaire", account: "current", description: "Salaire" });
  b = monthBudgetBalance(s, m);
  assert.equal(b.spent, 30000);
  assert.equal(b.budgetRemaining, 10000);
  assert.equal(b.balance, 360000);
  // Un dépassement de 150 € la fait baisser d'autant.
  s.transactions.push({ id: "c2", type: "expense", amount: 25000, date: today(), category: "food", account: "current", description: "Courses" });
  b = monthBudgetBalance(s, m);
  assert.equal(b.budgetRemaining, 0);
  assert.equal(b.balance, 345000);
  // Une échéance pas encore payée compte dans les dépenses à venir.
  s.rules.push({ id: "box", name: "Box", category: "food", account: "current", amount: 3000, start: m + "-28", interval: 1, count: 0, kind: "fixed" });
  b = monthBudgetBalance(s, m);
  assert.equal(b.upcoming, 3000);
  assert.equal(b.balance, 342000);
});

test("début du suivi : les mois d'avant sont ignorés par l'analyse, pas par les soldes", () => {
  const s = fixture();
  s.transactions.push(
    { id: "oct", type: "expense", amount: 5000, date: "2026-10-12", category: "food", account: "current", description: "Octobre incomplet" },
    { id: "sal-nov", type: "income", incomeType: "Salaire", budgetMonth: "2026-11", amount: 400000, date: "2026-10-27", account: "current", description: "Salaire de novembre" },
    { id: "nov", type: "expense", amount: 3000, date: "2026-11-03", category: "food", account: "current", description: "Novembre" },
  );
  assert.equal(withTrackingStart(s), s);
  s.trackingStart = "2026-11";
  const ids = withTrackingStart(s).transactions.map(t => t.id);
  assert.ok(!ids.includes("oct"));
  assert.ok(ids.includes("sal-nov"), "le salaire versé fin octobre finance novembre");
  assert.ok(ids.includes("nov"));
  // Le foyer complet n'est pas modifié : les soldes gardent l'opération d'octobre.
  assert.ok(s.transactions.some(t => t.id === "oct"));
  // Pas d'alerte « deux mois de suite » quand le mois de comparaison est avant le suivi.
  assert.deepEqual(consecutiveBudgetOverruns(s, "2026-12"), []);
});

test("budget perso en charge fixe : compté dans les fixes, pas dans les budgets du quotidien", () => {
  const s = fixture();
  const m = month();
  s.categories.push({ id: "perso", name: "Perso Quentin", icon: "games", budgets: { [m]: 30000 },
    personalOwner: "quentin", personalSince: m });
  const before = stats(s, m);
  const balanceBefore = monthBudgetBalance(s, m).balance;
  s.categories[1].personalFixed = true;
  const after = stats(s, m);
  assert.equal(after.fixed, before.fixed + 30000);
  assert.equal(after.variable, before.variable - 30000);
  assert.equal(after.capacity, before.capacity, "la capacité d'épargne ne change pas");
  let b = monthBudgetBalance(s, m);
  assert.equal(b.upcoming, 30000, "le virement pas encore fait est une dépense à venir");
  assert.equal(b.budgetRemaining, 40000, "seules les courses restent en budget du quotidien");
  assert.equal(b.balance, balanceBefore);
  // Une fois viré, il est compté comme une charge fixe payée.
  s.transactions.push({ id: "vir", type: "personal_transfer", amount: 30000, date: today(), description: "Virement perso",
    account: "current", category: "perso", personalOwner: "quentin", personalKind: "budget", personalStartMonth: m });
  assert.equal(stats(s, m).fixedPaid, 30000);
  b = monthBudgetBalance(s, m);
  assert.equal(b.upcoming, 0);
  assert.equal(b.spent, 30000);
  assert.equal(b.balance, balanceBefore);
});
test("budget perso en charge fixe : la courbe le déduit au jour du virement", () => {
  for (const day of [5, 28]) {
    const s = fixture();
    const m = month();
    s.categories.push({ id: "perso", name: "Perso Quentin", icon: "games", budgets: { [m]: 30000 },
      personalOwner: "quentin", personalSince: m, personalFixed: true, personalFixedDay: day });
    const m1 = shiftMonth(m, 1);
    const points = dailyProjection(s, m1);
    const totals = monthEndAvailable(s, m1);
    const transferDay = points.find((p) => p.date === dateAt(m1, day))!;
    assert.ok(transferDay.items.some((i) => i.title === "Virement Perso Quentin" && i.amount === -30000),
      "virement visible le " + day);
    assert.ok(points.filter((p) => p.date !== dateAt(m1, day))
      .every((p) => !p.items.some((i) => i.title === "Virement Perso Quentin")));
    // Le 28 (après le salaire du 27), le virement finance déjà le mois suivant.
    const nextPerso = day >= 27 ? 30000 : 0;
    assert.equal(points[points.length - 1].balance, totals.available - nextSavings(s, m1) - nextPerso);
    // Le mois en cours : la fin de courbe tient compte du reste à virer.
    const current = dailyProjection(s, m);
    assert.equal(current[current.length - 1].balance,
      monthEndAvailable(s, m).available - nextSavings(s, m) - nextPerso);
  }
});
test("crédit terminé : archivé à sa dernière échéance payée ou à son arrêt", () => {
  const r = { id: "c", start: "2026-01-10", interval: 1, count: 3 };
  const paid = new Set(["c:2026-01-10", "c:2026-02-10"]);
  const settled = (k: string) => paid.has(k);
  assert.equal(creditFinishedOn(r, settled, "2026-06-01"), undefined, "une échéance reste à payer");
  paid.add("c:2026-03-10");
  assert.equal(creditFinishedOn(r, settled, "2026-06-01"), "2026-03-10");
  // Arrêté avant la fin : terminé à la dernière échéance prévue avant l'arrêt.
  assert.equal(creditFinishedOn({ ...r, count: 12, end: "2026-04-15" }, settled, "2026-06-01"), "2026-04-10");
  // Arrêt dans le futur : encore en cours.
  assert.equal(creditFinishedOn({ ...r, count: 12, end: "2026-08-15" }, settled, "2026-06-01"), undefined);
  // Toutes les échéances annulées/payées dans une autre année.
  assert.equal(creditFinishedOn({ id: "d", start: "2025-11-05", interval: 1, count: 2 }, () => true, "2026-06-01"), "2025-12-05");
});
test("échéancier d'un crédit : payées, annulées, en retard et à venir", () => {
  const r = { id: "c", start: "2026-01-10", interval: 1, count: 5, amount: 5000, end: "2026-04-30" };
  const paid: Record<string, { date: string; amount: number }> = { "c:2026-01-10": { date: "2026-01-12", amount: 5000 } };
  const items = creditSchedule(r, (k) => paid[k], (k) => k === "c:2026-02-10", "2026-03-15");
  assert.deepEqual(items.map((d) => [d.date, d.status]), [
    ["2026-01-10", "paid"], ["2026-02-10", "cancelled"], ["2026-03-10", "late"], ["2026-04-10", "upcoming"],
  ], "la 5e échéance, après l'arrêt, n'apparaît pas");
  assert.equal(items[0].paidOn, "2026-01-12");
});
function comfortableFixture() {
  const s = fixture();
  s.accounts[0].opening += 1000000; // 10 000 € de plus sur le compte courant
  return s;
}
test("épargne adaptée : le compte ne descend pas sous le matelas, le surplus est épargné", () => {
  const s = comfortableFixture();
  s.savingsAdaptive = true;
  // Première période encore ouverte : c'est elle qui récupère le surplus actuel.
  const m = adaptiveSavings(s, month()) ? month() : shiftMonth(month(), 1);
  const a = adaptiveSavings(s, m)!;
  assert.ok(a, "la période est calculée");
  assert.equal(a.cushion, 20000);
  assert.ok(a.lowest > a.cushion, "fixture : le compte reste confortable");
  assert.equal(a.habitual, habitualSavingsCapacity(s, m));
  assert.equal(a.adjustment, a.lowest - a.cushion, "le surplus au-dessus du matelas s'ajoute");
  assert.equal(a.capacity, Math.max(a.habitual, a.alreadySaved) + a.lowest - a.cushion);
  assert.equal(savingsBasis(s, m).capacity, a.capacity);
  // Avec l'épargne déduite, le point bas de la période reste au-dessus du matelas.
  const months = [...new Set([month(a.from), month(a.to)])];
  const low = Math.min(...months.flatMap((k) => dailyProjection(s, k))
    .filter((p) => p.date >= a.from && p.date <= a.to).map((p) => p.balance));
  assert.ok(low >= a.cushion, "point bas " + low + " ≥ matelas");
  // Sans l'option, rien ne change.
  s.savingsAdaptive = false;
  assert.equal(adaptiveSavings({ ...s }, m), undefined);
});
test("épargne adaptée : un mois serré réduit l'épargne à zéro plutôt que de passer dans le rouge", () => {
  const s = fixture();
  s.savingsAdaptive = true;
  s.savingsCushion = 0;
  const m = shiftMonth(month(), 1);
  // Une grosse échéance pendant la période fait plonger le compte.
  s.rules.push({ id: "big", name: "Travaux", account: "current", category: "home",
    amount: 100000000, start: dateAt(m, 5), interval: 1, count: 1, kind: "fixed" });
  const a = adaptiveSavings(s, m)!;
  assert.ok(a.lowest < 0);
  assert.equal(a.capacity, a.alreadySaved);
  assert.equal(savingsBasis(s, m).capacity, 0);
  // Au-delà de deux ans, calcul habituel.
  assert.equal(adaptiveSavings(s, shiftMonth(month(), 30)), undefined);
});
test("épargne adaptée : les mois suivants gardent aussi le matelas au point le plus bas", () => {
  const s = comfortableFixture();
  s.savingsAdaptive = true;
  for (const k of [1, 2, 4]) {
    const m = shiftMonth(month(), k);
    const a = adaptiveSavings(s, m)!;
    assert.ok(a, "mois +" + k + " calculé");
    const low = Math.min(...[month(a.from), month(a.to)].flatMap((x) => dailyProjection(s, x))
      .filter((p) => p.date >= a.from && p.date <= a.to).map((p) => p.balance));
    assert.ok(low >= Math.min(a.cushion, Math.max(0, a.lowest)) - 1, "mois +" + k + " : point bas " + low);
    if (a.lowest > a.cushion) assert.ok(low <= a.cushion + 1, "mois +" + k + " : le surplus est épargné (" + low + ")");
  }
});
test("épargne adaptée : entre zéro et le matelas, l'épargne habituelle ne change pas", () => {
  const s = comfortableFixture();
  s.savingsAdaptive = true;
  const m = adaptiveSavings(s, month()) ? month() : shiftMonth(month(), 1);
  const lowest = adaptiveSavings({ ...s }, m)!.lowest;
  assert.ok(lowest > 0);
  // Matelas au-dessus du point bas : ni ajout ni retrait.
  const a = adaptiveSavings({ ...s, savingsCushion: lowest + 5000 }, m)!;
  assert.equal(a.adjustment, 0);
  assert.equal(a.capacity, Math.max(a.habitual, a.alreadySaved));
});
test("épargne adaptée : répartition incomplète, le surplus part quand même et ne s'accumule pas", () => {
  const s = comfortableFixture();
  s.savingsAdaptive = true;
  s.accounts.find((a) => a.id === "save")!.allocation = 50;
  for (const k of [0, 1, 2, 13]) {
    const m = shiftMonth(month(), k);
    const a = adaptiveSavings(s, m);
    if (!a) continue; // période déjà passée (fin de mois)
    const low = Math.min(...[month(a.from), month(a.to)].flatMap((x) => dailyProjection(s, x))
      .filter((p) => p.date >= a.from && p.date <= a.to).map((p) => p.balance));
    assert.ok(low >= Math.min(a.cushion, Math.max(0, a.lowest)) - 1, "mois +" + k + " : point bas " + low);
    assert.ok(low <= Math.max(a.cushion, a.lowest) + 1, "mois +" + k + " : rien ne s'accumule (" + low + ")");
  }
});
test("épargne adaptée : avec une répartition incomplète, la réduction évite vraiment le découvert", () => {
  const s = fixture();
  s.savingsAdaptive = true;
  s.accounts.find((a) => a.id === "save")!.allocation = 95;
  // Une dépense fait passer le compte sous zéro si l'épargne habituelle est versée.
  s.rules.push({ id: "car", name: "Garage", account: "current", category: "home",
    amount: 100000, start: dateAt(shiftMonth(month(), 1), 10), interval: 1, count: 1, kind: "fixed" });
  let reduced = 0;
  for (const k of [0, 1, 2]) {
    const a = adaptiveSavings(s, shiftMonth(month(), k));
    if (!a || a.adjustment >= 0 || a.placed <= 0) continue;
    reduced++;
    const low = Math.min(...[month(a.from), month(a.to)].flatMap((x) => dailyProjection(s, x))
      .filter((p) => p.date >= a.from && p.date <= a.to).map((p) => p.balance));
    assert.ok(low >= 0, "mois +" + k + " : point bas " + low + " ≥ 0");
  }
  assert.ok(reduced > 0, "au moins une période réduite");
});

test("Salaire reçu en avance (22 décembre) : il finance janvier, comme une saisie manuelle", () => {
  const s = emptyState();
  assert.equal(salaryBudgetMonth(s, "2026-12-22"), "2027-01");
  assert.equal(salaryBudgetMonth({ salaryBudget: "current" }, "2026-12-22"), "2026-12");
  const imported: Parameters<typeof incomeBudgetMonth>[0] = { id: "sal", type: "income", amount: 300000, date: "2026-12-22", description: "Salaire",
    account: "cc", incomeType: "Salaire", budgetMonth: salaryBudgetMonth(s, "2026-12-22") };
  assert.equal(incomeBudgetMonth(imported), "2027-01");
  // Sans mois mémorisé (ancien import), seule la règle du 27 s'appliquait : il restait en décembre.
  assert.equal(incomeBudgetMonth({ ...imported, budgetMonth: undefined }), "2026-12");
  // Un revenu qui n'est pas un salaire reste dans son mois de réception.
  assert.equal(incomeBudgetMonth({ ...imported, incomeType: "Autre", budgetMonth: undefined }), "2026-12");
});

test("épargne adaptée : un salaire du mois suivant reçu en avance n'est pas épargné dans la période", () => {
  const s = comfortableFixture();
  s.savingsAdaptive = true;
  const m = adaptiveSavings(s, month()) ? month() : shiftMonth(month(), 1);
  const before = adaptiveSavings(s, m)!;
  // Le salaire qui finance le mois suivant tombe dès le début de la période (versement anticipé).
  s.transactions = [...s.transactions, { id: "early", type: "income", amount: 400000, date: before.from,
    description: "Salaire", account: s.accounts[0].id, incomeType: "Salaire", budgetMonth: shiftMonth(m, 1) }];
  const after = adaptiveSavings(s, m)!;
  assert.equal(after.lowest, before.lowest, "le point bas de la période ignore le salaire réservé au mois suivant");
  assert.equal(after.adjustment, before.adjustment);
  assert.equal(after.capacity, before.capacity, "l'épargne de la période n'augmente pas");
});

