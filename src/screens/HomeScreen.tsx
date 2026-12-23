import { Suspense, useState } from "react";
import { dateLabel, money, balance, today, month, monthLabel, estimatedAnnualInterest, isPersonalBudgetExpense, expenseBudgetMonth, monthBudgetBalance } from "../engine";
import FirstSteps from "../FirstSteps";
import { Row } from "../ui";
import { Info, ChevronRight, ChevronDown, Coins, CalendarDays, Bell, Wallet, RefreshCw } from "lucide-react";
import { requestBankAutosync, useBankBalances, useBankStatus } from "../bankConnection";
import { wimmTargetBalance } from "../bankBalances";
import { bankBalanceGaps } from "../bankSync";
import type { WimmView } from "../app/buildView";
import { LazyMonthBalanceChart } from "../app/shared";
import { MonthPicker } from "../app/MonthPicker";

const chevron = <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>;
const calcLine = (label: string, value: number, sign: -1 | 1, sub?: string) => (
  <div className="calc-row">
    <span><span>{label}</span>{sub && <small>{sub}</small>}</span>
    <strong className={sign < 0 ? "negative-money" : "positive-money"}>{sign < 0 ? "− " : "+ "}{money(value)}</strong>
  </div>
);

export default function HomeScreen({ view }: { view: WimmView }) {
  const {
    alerts, availableInfoButton, confirmSalary, current, currentAccounts,
    currentBalance, declineRepeatedBudget, editSharedCash, exceededBudgets, explain,
    historical, historicalCategories, historicalExpenses, historicalIncome, historicalSavings,
    historicalTripExpense, homeMonthSections, householdCashBalance, interestDue,
    interestReviewYear, monthBalancePoints, navigate, raiseRepeatedBudget, recentTransactions,
    repeatedBudgetAlerts, reviewAccountInterest, s, salaryAlert, salaryPlannedDate, salaryToConfirm,
    savingMonthMarkedDone, savingsPanel, savingsTarget, selectedMonth, setMonth, moveViewingMonth, previousRecordedMonth, recordedMonths,
    setTxCategoryFilter, setTxFilter,
    totals, txDetails, txRows,
  } = view;

  const [chartOpen, setChartOpen] = useState(false);
  // Synchro bancaire facultative : visible seulement si une banque est connectée au foyer.
  const bankStatus = useBankStatus();
  const bankLink = bankStatus.connections.find(c => c.scope === "household");
  // Écart entre le solde réel d'un compte suivi (relevé à la dernière synchro) et son solde dans Wimm.
  // L'association actuelle prime : un compte qui n'est plus suivi ne crée plus d'alerte.
  const bankBalances = useBankBalances(bankStatus.connections.some(c => c.accounts.some(a => a.target)));
  const followed = new Map(bankStatus.connections.flatMap(c => c.accounts).filter(a => a.target).map(a => [a.uid, a.target]));
  const balanceGaps = bankBalances ? bankBalanceGaps(
    bankBalances.balances.filter(c => followed.has(c.uid)).map(c => ({ ...c, target: followed.get(c.uid)! })),
    c => wimmTargetBalance(s, view.ps, view.personalOwnerId, c.target)) : [];
  const lowestPoint = monthBalancePoints.reduce(
    (min, p) => p.balance < min.balance ? p : min, monthBalancePoints[0],
  );

  const showAvailable = selectedMonth >= month() && !!current;
  // Balance du mois : revenus − (dépenses faites + à venir + budget restant).
  const available = monthBudgetBalance(s, selectedMonth).balance;
  // Alerte : le point le plus bas de la courbe, à partir d'aujourd'hui, passe sous zéro.
  const upcomingLowest = monthBalancePoints.filter(p => p.date >= today()).reduce<typeof lowestPoint | undefined>(
    (min, p) => !min || p.balance < min.balance ? p : min, undefined,
  );
  const savingsGoal = totals.forecast?.savings ?? savingsTarget;
  const savingsToDo = !savingMonthMarkedDone && savingsGoal > totals.saved;
  const availableTooLow = showAvailable && !!upcomingLowest && upcomingLowest.balance < 0;
  const hasActions = salaryAlert || interestDue.length > 0 || alerts.length > 0 || savingsToDo
    || availableTooLow || repeatedBudgetAlerts.length > 0 || exceededBudgets.length > 0 || balanceGaps.length > 0;

  const balanceDetails = () => explain("Calcul du solde réel", <>
    <p>Solde des comptes courants, calculé depuis leur solde de départ et les mouvements validés.</p>
    {currentAccounts.map(a => <Row key={a.id} title={a.name} sub={dateLabel(a.date)} value={money(balance(s, a.id))}/>)}
    <p>Les échéances à venir ne sont pas incluses dans le solde actuel.</p>
    <button type="button" className="text" onClick={editSharedCash}>
      <Coins size={15} aria-hidden="true"/> {householdCashBalance > 0 ? "Modifier les espèces" : "Tu as des espèces ? Saisir un montant"}
    </button>
  </>);

  const monthBalance = historicalIncome - historicalExpenses;
  const showIncome = () => explain(
    "Revenus · "+monthLabel(selectedMonth),
    <div><p className="muted">Revenus réellement reçus et affectés à ce mois budgétaire ({historical.revenues.length} opération(s)).</p>
      {historical.revenues.length ? txRows(historical.revenues) : <p>Aucun revenu enregistré.</p>}</div>
  );
  const showExpenses = () => explain(
    "Dépenses · "+monthLabel(selectedMonth),
    <div><p className="muted">Achats enregistrés du mois, voyages inclus, sans virements entre comptes ({historical.expenses.length} opération(s)).</p>
      {historical.expenses.length ? txRows(historical.expenses) : <p>Aucune dépense enregistrée.</p>}</div>
  );
  const reviewInfo = () => explain("Bilan de " + monthLabel(selectedMonth), <>
    <p>Le bilan ne reprend que des opérations enregistrées, vérifiables sur le relevé.</p>
    <div className="calc-list">
      {calcLine("Revenus du mois", historicalIncome, 1, "Suivent le mois budgétaire : un salaire de fin de mois peut financer le mois suivant")}
      {calcLine("Dépenses du quotidien", historical.ordinarySpending, -1)}
      {historicalTripExpense > 0 && calcLine("Dépenses de voyages", historicalTripExpense, -1)}
    </div>
    <div className={"calc-total" + (monthBalance < 0 ? " is-negative" : "")}>
      <span>Balance du mois</span>
      <strong className={monthBalance < 0 ? "negative-money" : "positive-money"}>{money(monthBalance)}</strong>
    </div>
    <p className="calc-note">Les dépenses suivent leur date bancaire. Les virements internes ne sont pas des dépenses. L’épargne transférée est affichée à part.</p>
  </>);

  // Sur ordinateur : solde et bilan du mois à gauche, épargne, à faire et opérations à droite.
  const homeSide = homeMonthSections.showInteractiveDashboard || (homeMonthSections.showMonthlyReview && !!historicalCategories.length);
  return (
    <div className={"ws-stack wimm-home" + (homeSide ? " ws-desktop-split" : "")}>
      {homeMonthSections.showInteractiveDashboard && selectedMonth === month() && <FirstSteps view={view}/>}

      <div className="ws-desktop-main">

      {homeMonthSections.showAccountBalances && (
        <section className="ws-card ws-hero" data-tour="home-overview" aria-label="Solde et disponible">
          <span className="ws-head-title" data-tour="home-balance">
            <span className="ws-muted">{currentAccounts.length > 1 ? "Solde des comptes courants" : "Solde du compte commun"}</span>
            <button type="button" className="ws-info" aria-label="Détail du solde" onClick={balanceDetails}><Info size={16}/></button>
          </span>
          <span className={`ws-key${currentBalance < 0 ? " ws-negative" : ""}`}>{money(currentBalance)}</span>
          <span className="ws-muted">Solde actuel · {dateLabel(today())}</span>
          {bankLink && (
            <button type="button" className="ws-pill" style={{ justifySelf: "start", alignSelf: "flex-start" }} onClick={() => { if (!bankLink.expired) requestBankAutosync(); navigate("bank"); }}>
              <RefreshCw size={15} aria-hidden="true"/> {bankLink.expired ? "Reconnecter " + bankLink.aspsp : "Synchroniser " + bankLink.aspsp}
            </button>
          )}
        </section>
      )}

      <div className="page-heading home-month-heading">
        <MonthPicker selectedMonth={selectedMonth} setMonth={setMonth} moveViewingMonth={moveViewingMonth}
          previousRecordedMonth={previousRecordedMonth} recordedMonths={recordedMonths}/>
      </div>

      {homeMonthSections.showMonthlyReview && (
        <section className="ws-card home-month-card home-monthly-report" aria-label={"Bilan financier de "+monthLabel(selectedMonth)}>
          <div className="ws-hero-figures ws-hero-figures-3">
            <button type="button" className="is-income" onClick={showIncome} aria-label={"Revenus du mois : " + money(historicalIncome) + ". Voir les " + historical.revenues.length + " opération(s)"}>
              <span className="ws-muted">Revenus</span>
              <span className="ws-hero-figure ws-positive">{money(historicalIncome)}</span>
            </button>
            <button type="button" className="is-expense" onClick={showExpenses} aria-label={"Dépenses du mois : " + money(historicalExpenses) + ". Voir les " + historical.expenses.length + " opération(s)"}>
              <span className="ws-muted">Dépenses</span>
              <span className="ws-hero-figure">{money(historicalExpenses)}</span>
            </button>
            <button type="button" className="is-savings" onClick={() => navigate("wealth")} aria-label={"Épargne transférée : " + money(historicalSavings) + ". Voir le patrimoine"}>
              <span className="ws-muted">Épargne</span>
              <span className="ws-hero-figure">{money(historicalSavings)}</span>
            </button>
            <div className={monthBalance < 0 ? "is-negative" : monthBalance > 0 ? "is-positive" : undefined}>
              <span className="ws-head-title"><span className="ws-muted">Balance du mois</span>
                <button type="button" className="ws-info" aria-label="Détail du bilan" onClick={reviewInfo}><Info size={16}/></button></span>
              <span className={`ws-hero-figure${monthBalance > 0 ? " ws-positive" : monthBalance < 0 ? " ws-negative" : ""}`}>{money(monthBalance)}</span>
            </div>
          </div>
        </section>
      )}

      {homeMonthSections.showInteractiveDashboard && (
        <section className="ws-card home-month-card" aria-label={"Mois de " + monthLabel(selectedMonth)}>
            <div className="ws-hero-figures ws-hero-figures-3" data-tour="home-available">
              <button type="button" className="is-income" data-tour="home-income" onClick={() => { navigate("transactions"); setTxFilter("income"); }}
                aria-label={"Revenus du mois : " + money(totals.income) + ". Voir les revenus"}>
                <span className="ws-muted">Revenus</span>
                <span className="ws-hero-figure ws-positive">{money(totals.income)}</span>
              </button>
              <button type="button" className="is-expense" data-tour="home-expenses" onClick={() => { navigate("transactions"); setTxFilter("expense"); }}
                aria-label={"Dépenses du mois : " + money(totals.spending) + ". Voir les dépenses"}>
                <span className="ws-muted">Dépenses</span>
                <span className="ws-hero-figure">{money(totals.spending)}</span>
              </button>
              <button type="button" className="is-savings" data-tour="home-savings" onClick={() => navigate("wealth")}
                aria-label={"Épargne versée ce mois : " + money(totals.saved) + ". Voir le patrimoine"}>
                <span className="ws-muted">Épargne</span>
                <span className="ws-hero-figure">{money(totals.saved)}</span>
              </button>
              {showAvailable && (
                <div className={available < 0 ? "is-negative" : available > 0 ? "is-positive" : undefined}>
                  <span className="ws-head-title"><span className="ws-muted">Balance prévisionnelle</span> {availableInfoButton()}</span>
                  <span className={`ws-hero-figure${available > 0 ? " ws-positive" : available < 0 ? " ws-negative" : ""}`}>{money(available)}</span>
                </div>
              )}
            </div>
        </section>
      )}

      {homeMonthSections.showAccountBalances && !!current && !!lowestPoint && (
        <details id="home-balance-evolution" className="ws-card ws-collapsible" aria-label="Évolution du solde sur le mois"
          onToggle={e => setChartOpen(e.currentTarget.open)}>
          <summary>
            <div className="ws-head">
              <span className="ws-head-title"><h2 className="ws-card-title">Évolution du compte</h2></span>
              <ChevronDown size={20} className="ws-chevron ws-collapse-icon" aria-hidden="true"/>
            </div>
            <div className="month-balance-chart-lowest">
              <span className="ws-muted">Point le plus bas · {dateLabel(lowestPoint.date)}</span>
              <strong className={lowestPoint.balance < 0 ? "ws-negative" : undefined}>{money(lowestPoint.balance)}</strong>
            </div>
          </summary>
          {chartOpen && <Suspense fallback={<div className="chart-loading"/>}>
            <LazyMonthBalanceChart points={monthBalancePoints}/>
          </Suspense>}
        </details>
      )}
      </div>

      {homeSide && <div className="ws-desktop-side">
      {homeMonthSections.showMonthlyReview && (() => {
        return (<>
          {!!historicalCategories.length && (
            <section className="ws-card ws-list" aria-label={"Répartition des dépenses de " + monthLabel(selectedMonth)}>
              <h2 className="ws-card-title" style={{ paddingTop: 12 }}>Répartition des dépenses</h2>
              {historicalCategories.map(c => {
                const open = () => {
                  const list = c.tripId ? historical.expenses.filter(t => t.trip === c.tripId)
                    : historical.expenses.filter(t => !t.trip && "category:" + (t.category ?? "") === c.id);
                  explain(
                    (c.tripId ? "Dépenses du voyage · " : "Dépenses · ") + c.name,
                    <div>
                      <p className="muted">{list.length} dépense(s) enregistrée(s) pour {monthLabel(selectedMonth)} · {money(c.amount)}</p>
                      {list.length ? txRows(list) : <p>Aucune dépense enregistrée.</p>}
                    </div>,
                  );
                };
                const share = historicalExpenses > 0 ? Math.round(c.amount / historicalExpenses * 100) : 0;
                return (
                  <button type="button" className="ws-budget-item" key={c.id} onClick={open}
                    aria-label={`Voir les dépenses ${c.name} : ${money(c.amount)}`}
                    style={{ border: 0, background: "none", font: "inherit", textAlign: "left", width: "100%" }}>
                    <span className="ws-budget-foot">
                      <span className="ws-row-title">{c.name}</span>
                      <span className="ws-muted"><strong className="ws-amount" style={{ color: "var(--ink)" }}>{money(c.amount)}</strong> · {share} %</span>
                    </span>
                    <span className="ws-progress is-thin" aria-hidden="true"><span style={{ width: Math.min(100, share) + "%" }}/></span>
                  </button>
                );
              })}
            </section>
          )}
        </>);
      })()}

      {homeMonthSections.showInteractiveDashboard && (<>
        {/* Le compte perso s'ouvre avec le sélecteur Foyer · Perso · Pro en haut. */}

        {savingsPanel("home")}

        {hasActions && (
          <section className="ws-card ws-list" data-tour="home-actions" aria-label="À faire et alertes">
            <h2 className="ws-card-title" style={{ paddingTop: 12 }}>À faire</h2>
            {balanceGaps.map(g => {
              return (
                <button type="button" className="ws-row" key={"bank-gap-" + g.uid}
                  onClick={() => { if (g.target !== "personal" && bankLink && !bankLink.expired) requestBankAutosync(); navigate(g.target === "personal" ? "personal" : "bank"); }}>
                  <span className="ws-icon-tile is-warning" aria-hidden="true"><Bell size={20}/></span>
                  <span className="ws-row-main"><span className="ws-row-title">Solde différent de la banque · {g.name}</span>
                    <span className="ws-row-sub">Banque {money(g.amount)} · Wimm {money(g.wimm)} · écart {money(g.gap)} · synchro du {dateLabel(bankBalances!.checkedAt.slice(0, 10))}</span></span>
                  {chevron}
                </button>
              );
            })}
            {availableTooLow && upcomingLowest && (
              <button type="button" className="ws-row" onClick={() => {
                const chart = document.getElementById("home-balance-evolution") as HTMLDetailsElement | null;
                if (chart) { chart.open = true; chart.scrollIntoView({ behavior: "smooth", block: "start" }); }
              }}>
                <span className="ws-icon-tile is-warning" aria-hidden="true"><Bell size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">Le compte passera dans le rouge</span>
                  <span className="ws-row-sub">Point le plus bas prévu le {dateLabel(upcomingLowest.date)} : {money(upcomingLowest.balance)}</span></span>
                {chevron}
              </button>
            )}
            {repeatedBudgetAlerts.map(b => (
              <div className="ws-row" key={"repeat-" + b.id}>
                <span className="ws-icon-tile is-warning" aria-hidden="true"><Bell size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">{b.name} : dépassé deux mois de suite</span>
                  <span className="ws-row-sub">{money(b.previousSpent)} puis {money(b.spent)}. Augmenter le budget ?</span></span>
                <span className="ws-row-end">
                  <button type="button" className="ws-pill" onClick={() => declineRepeatedBudget(b.id)}>Non</button>
                  <button type="button" className="ws-pill is-solid" onClick={() => raiseRepeatedBudget(b)}>Oui</button>
                </span>
              </div>
            ))}
            {exceededBudgets.map(b => (
              <button type="button" className="ws-row" key={b.id} onClick={() => navigate("budget")}>
                <span className="ws-icon-tile is-warning" aria-hidden="true"><Bell size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">{b.name} : budget dépassé</span>
                  <span className="ws-row-sub">{money(b.spent)} sur {money(b.limit)} · +{money(b.excess)}</span></span>
                {chevron}
              </button>
            ))}
            {alerts.length > 0 && (
              <button type="button" className="ws-row" onClick={() => navigate("calendar")}>
                <span className="ws-icon-tile is-warning" aria-hidden="true"><CalendarDays size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">{alerts.length} paiement{alerts.length > 1 ? "s" : ""} à valider</span>
                  <span className="ws-row-sub">Vérifier les échéances sur ta banque</span></span>
                {chevron}
              </button>
            )}
            {salaryAlert && (
              <button type="button" className="ws-row" onClick={() => confirmSalary(salaryToConfirm?.source)}>
                <span className="ws-icon-tile" aria-hidden="true"><CalendarDays size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">{salaryToConfirm?.source ? "Confirmer " + salaryToConfirm.source.name : "Confirmer ton salaire"}</span>
                  <span className="ws-row-sub">Prévu le {dateLabel(salaryPlannedDate)}</span></span>
                {chevron}
              </button>
            )}
            {interestDue.map(a => (
              <button key={a.id} type="button" className="ws-row" onClick={() => reviewAccountInterest(a, interestReviewYear)}>
                <span className="ws-icon-tile" aria-hidden="true"><Coins size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">Vérifier les intérêts · {a.name}</span>
                  <span className="ws-row-sub">Année {interestReviewYear} · estimation {money(estimatedAnnualInterest(s, a, interestReviewYear))}</span></span>
                {chevron}
              </button>
            ))}
            {savingsToDo && (
              <button type="button" className="ws-row" onClick={() => navigate("wealth")}>
                <span className="ws-icon-tile" aria-hidden="true"><Wallet size={20}/></span>
                <span className="ws-row-main"><span className="ws-row-title">Verser l’épargne restante</span>
                  <span className="ws-row-sub">{money(savingsGoal - totals.saved)} à verser</span></span>
                {chevron}
              </button>
            )}
          </section>
        )}

        <section className="ws-card ws-list" aria-label="Dernières transactions du mois">
          <div className="ws-head" style={{ paddingTop: 8 }}>
            <h2 className="ws-card-title">Dernières transactions</h2>
            <button type="button" className="ws-link"
              onClick={() => { navigate("transactions"); setTxFilter(""); setTxCategoryFilter(""); }}>
              Tout voir <ChevronRight size={16} aria-hidden="true"/>
            </button>
          </div>
          {recentTransactions.length ? recentTransactions.map((tx) => (
            <button type="button" className="ws-row" key={tx.id} onClick={() => txDetails(tx)} title={tx.description}>
              <span className="ws-row-main">
                <span className="ws-row-title">{tx.description || (tx.type === "income" ? "Revenu" : "Dépense")}</span>
                <span className="ws-row-sub">{dateLabel(tx.date)} · {tx.type === "income"
                  ? "Revenu"
                  : tx.trip
                    ? s.trips.find((trip) => trip.id === tx.trip)?.name || "Projet"
                    : s.categories.find((category) => category.id === tx.category)?.name || "Autre"}
                  {isPersonalBudgetExpense(tx) && expenseBudgetMonth(tx) !== month(tx.date) ? " · budget " + monthLabel(expenseBudgetMonth(tx)) : ""}</span>
              </span>
              {tx.type === "income"
                ? <span className="ws-amount ws-positive">+{money(Math.abs(tx.amount))}</span>
                : <span className="ws-amount ws-negative">−{money(Math.abs(tx.amount))}</span>}
            </button>
          )) : <p className="ws-muted" style={{ padding: "8px 0 12px" }}>Aucune opération enregistrée pour ce mois.</p>}
        </section>
      </>)}
      </div>}
    </div>
  );
}
