import { monthLabel, money, dailyAllowance } from "../engine";
import { BlockInfo } from "../ui";
import { Wallet, ChevronRight, Plus, ArrowLeftRight } from "lucide-react";
import type { WimmView } from "../app/buildView";
import FixedExpensesScreen from "./FixedExpensesScreen";
import CalendarScreen from "./CalendarScreen";
import LoansPage from "../pages/LoansPage";

// Les onglets suivent la route : « Dépenses fixes », « Crédits et prêts » et
// « Calendrier » ouverts depuis l'accueil ou le menu arrivent directement sur
// le bon onglet.
export type BudgetTab = "budget" | "fixed" | "loans" | "calendar";
const TABS: [BudgetTab, string][] = [["budget", "Variables"], ["fixed", "Fixes"], ["loans", "Crédits"], ["calendar", "Calendrier"]];

const percent = (value: number, max: number) => max > 0 ? Math.min(100, Math.round(Math.max(0, value) / max * 100)) : 0;

export default function BudgetScreen({ view, tab = "budget" }: { view: WimmView; tab?: BudgetTab }) {
  const { navigate } = view;
  return (
    <div className={"ws-stack wimm-budget" + (tab === "budget" ? " ws-desktop-split" : "")}>
      <div className="ws-segmented" role="tablist" aria-label="Partie du budget">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id}
            onClick={() => tab !== id && navigate(id)}>{label}</button>
        ))}
      </div>
      {tab === "fixed" && <FixedExpensesScreen view={view}/>}
      {tab === "loans" && <LoansPage state={view.s} editRule={view.editRule}
        deleteCreditPlan={view.deleteCreditPlan} newLoan={view.newLoan} repay={view.repay} explain={view.explain}/>}
      {tab === "calendar" && <CalendarScreen view={view}/>}
      {tab === "budget" && <VariableBudget view={view}/>}
    </div>
  );
}

function VariableBudget({ view }: { view: WimmView }) {
  const {
    categoryCards, editCategory, navigate, s, selectedMonth, totals, variableSpent,
  } = view;
  const remaining = totals.variable - variableSpent;
  const perDay = dailyAllowance(remaining, selectedMonth);
  // Sur ordinateur : résumé et outils à gauche, catégories à droite (même ordre sur mobile).
  return (
    <>
      <div className="ws-desktop-main">
      <section className="ws-card ws-hero" data-tour="budget-summary"
        aria-label={"Budgets variables de " + monthLabel(selectedMonth)}>
        <span className="ws-muted">{remaining >= 0 ? "Il te reste" : "Budgets dépassés de"}</span>
        <span className={`ws-key${remaining < 0 ? " ws-negative" : ""}`}>
          {money(Math.abs(remaining))} <span className="ws-key-of">sur {money(totals.variable)}</span>
        </span>
        <span className={`ws-progress${remaining < 0 ? " is-over" : ""}`} aria-hidden="true">
          <span style={{ width: percent(variableSpent, totals.variable) + "%" }} />
        </span>
        <span className="ws-budget-foot">
          <span className="ws-muted">{money(variableSpent)} dépensés</span>
          {perDay !== null && <span className="ws-muted">Soit <strong>{money(perDay)}</strong> par jour</span>}
        </span>
      </section>

      <section className="ws-card ws-list ws-desktop-last" data-tour="budget-tools">
        <button type="button" className="ws-row" onClick={() => navigate("transactions")}>
          <span className="ws-icon-tile" aria-hidden="true"><ArrowLeftRight size={20}/></span>
          <span className="ws-row-main"><span className="ws-row-title">Toutes les opérations</span>
            <span className="ws-row-sub">Rechercher, filtrer, modifier</span></span>
          <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>
        </button>
        <button type="button" className="ws-row" data-tour="month-analysis-button" onClick={() => navigate("analysis")}>
          <span className="ws-icon-tile" aria-hidden="true"><Wallet size={20}/></span>
          <span className="ws-row-main"><span className="ws-row-title">Analyse financière</span>
            <span className="ws-row-sub">Répartition, tendances et bilan de tes dépenses</span></span>
          <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>
        </button>
      </section>
      </div>

      <div className="ws-desktop-side">
      <section className="ws-card ws-list ws-budget-list" data-tour="budget-categories" aria-label="Mes budgets">
        <div className="ws-head" style={{ paddingTop: 8 }}>
          <span className="ws-head-title">
            <h2 className="ws-card-title">Catégories</h2>
            <BlockInfo title="Comprendre tes budgets"><p>Toutes tes catégories sont réunies dans cette liste : budgets variables, fixes ou mixtes. Les charges fixes ne sont prises en compte que dans leur mois d’échéance. Touche une catégorie pour voir ses dépenses, glisse-la pour la modifier.</p></BlockInfo>
          </span>
          <button type="button" className="ws-link" data-tour="budget-add-category" onClick={() => editCategory()} aria-label="Ajouter une catégorie">
            <Plus size={16} aria-hidden="true"/>Catégorie
          </button>
        </div>
        {categoryCards(false)}
        {!s.categories.length && (
          <div className="ws-empty">
            <p className="ws-text"><strong>Un budget à ta mesure</strong></p>
            <p className="ws-muted">Maison, courses, sorties… Choisis tes budgets.</p>
            <button type="button" className="ws-pill is-solid" onClick={() => editCategory()}>Créer ma première catégorie</button>
          </div>
        )}
      </section>
      </div>
    </>
  );
}
