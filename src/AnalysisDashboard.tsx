import { lazy, Suspense, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Send, Sparkles } from "lucide-react";
import { dateAt, money, month, monthLabel, shiftMonth, today, withTrackingStart, type State } from "./engine";
import { financialAnalysis, monthlyFlows, resolveAnalysisRange, type DashboardMode } from "./analysisDashboard";

const Chart = lazy(() => import("./Charts"));
const modes: { id: DashboardMode; label: string; step: number }[] = [
  { id: "1", label: "Mois", step: 1 }, { id: "3", label: "3 mois", step: 3 },
  { id: "12", label: "12 mois", step: 12 }, { id: "year", label: "Année", step: 12 },
];
const suggestions = [
  "Combien j’ai dépensé en courses ce mois-ci ?",
  "Pourquoi mes dépenses ont augmenté ?",
  "Combien on épargne en moyenne par mois ?",
  "Sur quoi je pourrais économiser ?",
];
// L'assistant s'affichera une fois branché (fonction serveur et clé d'API).
const ASSISTANT_READY = false;
const percent = (part: number, total: number) => total > 0 ? Math.round(part / total * 100) : 0;

export default function AnalysisDashboard({ state: fullState, selectedMonth }: { state: State; selectedMonth: string }) {
  // Les mois avant le début du suivi (Réglages → Foyer) sont ignorés.
  const state = useMemo(() => withTrackingStart(fullState), [fullState]);
  const anchorStart = selectedMonth <= month() ? selectedMonth : month();
  const [mode, setMode] = useState<DashboardMode>("1");
  const [anchor, setAnchor] = useState(month());
  const [customStart, setCustomStart] = useState(anchorStart + "-01");
  const [customEnd, setCustomEnd] = useState(() => anchorStart === month() ? today() : dateAt(anchorStart, 31));
  const [showAll, setShowAll] = useState(false);
  const range = useMemo(() => resolveAnalysisRange(mode, anchor, customStart, customEnd), [mode, anchor, customStart, customEnd]);
  // Comme l'accueil : les dépenses du foyer sont hors voyages ; les voyages sont rappelés à part.
  const analysis = useMemo(() => financialAnalysis(state, range, false), [state, range]);
  const flowMonths = useMemo(() => {
    if (!range.valid) return [];
    const months: string[] = [];
    const first = range.startMonth < range.endMonth ? range.startMonth : shiftMonth(range.endMonth, -5);
    for (let m = first; m <= range.endMonth; m = shiftMonth(m, 1)) months.push(m);
    return months.slice(-12);
  }, [range]);
  const flows = useMemo(() => monthlyFlows(state, flowMonths), [state, flowMonths]);

  const shortMonth = (m: string) => new Date(m + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
  const periodLabel = mode === "1" ? monthLabel(range.startMonth) + (range.endMonth === month() ? " · à ce jour" : "")
    : mode === "year" ? "Année " + range.startMonth.slice(0, 4)
    : shortMonth(range.startMonth) + " – " + shortMonth(range.endMonth);
  const step = modes.find(m => m.id === mode)?.step ?? 1;
  const move = (dir: -1 | 1) => setAnchor(a => {
    const next = shiftMonth(a, dir * step);
    return next > month() ? month() : next;
  });
  // Détail des voyages : par voyage, puis par compte débité.
  const travelDetail = useMemo(() => {
    if (!range.valid) return [];
    const trips = new Map<string, { id: string; name: string; total: number; accounts: Map<string, number> }>();
    for (const t of state.transactions) {
      if (t.type !== "expense" || !t.trip || t.date < range.start || t.date > range.end || t.date > today()) continue;
      const account = state.accounts.find(a => a.id === t.account);
      if (!account || account.group === "personal") continue;
      const trip = trips.get(t.trip) ?? { id: t.trip, name: state.trips.find(x => x.id === t.trip)?.name?.trim() || "Voyage supprimé", total: 0, accounts: new Map() };
      trip.total += t.amount;
      trip.accounts.set(account.name, (trip.accounts.get(account.name) ?? 0) + t.amount);
      trips.set(t.trip, trip);
    }
    return Array.from(trips.values()).sort((a, b) => b.total - a.total)
      .map(t => ({ ...t, accounts: Array.from(t.accounts, ([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount) }));
  }, [state, range]);
  const categories = analysis.categories.filter(c => c.total > 0 || c.previous > 0);
  const visible = showAll ? categories : categories.slice(0, 6);
  const change = analysis.previousSpent > 0 ? (analysis.spent - analysis.previousSpent) / analysis.previousSpent * 100 : null;
  const savingsRate = percent(analysis.savings, analysis.income);

  return <div className="ws-stack analysis-v2">
    <div className="analysis-v2-period">
      <div className="ws-segmented" role="tablist" aria-label="Période analysée">
        {modes.map(option => <button type="button" role="tab" key={option.id} aria-selected={mode === option.id}
          onClick={() => { setMode(option.id); setAnchor(month()); }}>{option.label}</button>)}
      </div>
      {mode === "custom" ? (
        <div className="analysis-v2-custom">
          <label>Du <input type="date" value={customStart} max={customEnd} onChange={e => setCustomStart(e.target.value)} /></label>
          <label>Au <input type="date" value={customEnd} min={customStart} max={today()} onChange={e => setCustomEnd(e.target.value)} /></label>
        </div>
      ) : (
        <div className="analysis-v2-nav">
          <button type="button" className="ws-icon-button" aria-label="Période précédente" disabled={!!fullState.trackingStart && range.startMonth <= fullState.trackingStart} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
          <strong>{periodLabel}</strong>
          <button type="button" className="ws-icon-button" aria-label="Période suivante" disabled={anchor >= month()} onClick={() => move(1)}><ChevronRight size={18} /></button>
        </div>
      )}
      <button type="button" className="ws-link analysis-v2-custom-link" onClick={() => setMode(mode === "custom" ? "1" : "custom")}>
        {mode === "custom" ? "Revenir aux périodes" : "Personnaliser les dates"}
      </button>
      {!range.valid && <p className="ws-negative" role="alert">{range.error}</p>}
    </div>

    {range.valid && <>
      <section className="ws-card" aria-label="Résumé de la période">
        <div className="ws-hero-figures ws-hero-figures-3">
          <span className="is-income"><span className="ws-muted">Revenus</span><span className="ws-hero-figure">{money(analysis.income)}</span></span>
          <span className="is-expense"><span className="ws-muted">Dépenses</span><span className="ws-hero-figure">{money(analysis.spent)}</span></span>
          <span className="is-savings"><span className="ws-muted">Épargne</span><span className="ws-hero-figure">{money(analysis.savings)}</span></span>
          <div>
            <span className="ws-muted">Taux d’épargne</span>
            <span className="ws-hero-figure">{savingsRate} %</span>
          </div>
        </div>
        <p className="ws-muted analysis-v2-compare">
          {change === null ? "Pas de dépenses sur la période précédente pour comparer."
            : <>Dépenses <strong className={change > 0 ? "ws-negative" : "ws-positive"}>{change > 0 ? "+" : ""}{Math.round(change)} %</strong> par rapport à la période précédente</>}
        </p>
      </section>

      {ASSISTANT_READY && <section className="ws-card analysis-v2-assistant" aria-label="Assistant Wimm">
        <span className="ws-head-title"><Sparkles size={18} aria-hidden="true" /><h2 className="ws-card-title">Demande à Wimm</h2><span className="ws-pill analysis-v2-soon">Bientôt</span></span>
        <form className="analysis-v2-ask" onSubmit={e => e.preventDefault()}>
          <input type="text" disabled placeholder="Pose une question sur tes revenus, dépenses ou épargne…" aria-label="Question à l’assistant" />
          <button type="submit" className="ws-icon-button" disabled aria-label="Envoyer"><Send size={17} /></button>
        </form>
        <div className="analysis-v2-chips">
          {suggestions.map(q => <button type="button" key={q} className="ws-pill" disabled>{q}</button>)}
        </div>
      </section>}

      <section className="ws-card ws-list" aria-label="Où va l’argent">
        <h2 className="ws-card-title" style={{ paddingTop: 12 }}>Où va l’argent</h2>
        {visible.length ? visible.map(c => {
          const diff = c.total - c.previous;
          return (
            <div className="ws-budget-item" key={c.id} style={{ cursor: "default" }}>
              <span className="ws-budget-foot">
                <span className="ws-row-title">{c.name}</span>
                <span className="ws-muted"><strong className="ws-amount" style={{ color: "var(--ink)" }}>{money(c.total)}</strong> · {percent(c.total, analysis.spent)} %</span>
              </span>
              <span className="ws-progress is-thin" aria-hidden="true"><span style={{ width: Math.min(100, percent(c.total, analysis.spent)) + "%" }} /></span>
              {c.previous > 0 && diff !== 0 && (
                <span className={"analysis-v2-diff " + (diff > 0 ? "ws-negative" : "ws-positive")}>
                  {diff > 0 ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}
                  {diff > 0 ? "+" : "−"}{money(Math.abs(diff))} par rapport à la période précédente
                </span>
              )}
            </div>
          );
        }) : <p className="ws-muted ws-empty">Aucune dépense sur la période.</p>}
        {analysis.travel > 0 && (
          <details className="analysis-v2-travel">
            <summary className="ws-muted">Voyages sur la période : <strong>{money(analysis.travel)}</strong> · non compris dans les dépenses du foyer <ChevronDown size={15} aria-hidden="true" /></summary>
            {travelDetail.map(trip => (
              <div className="analysis-v2-travel-trip" key={trip.id}>
                <span className="ws-budget-foot"><span className="ws-row-title">{trip.name}</span><strong>{money(trip.total)}</strong></span>
                {trip.accounts.map(a => <span className="ws-budget-foot ws-muted" key={a.name}><span>Payé depuis {a.name}</span><span>{money(a.amount)}</span></span>)}
              </div>
            ))}
          </details>
        )}
        {categories.length > 6 && (
          <button type="button" className="ws-link analysis-v2-more" onClick={() => setShowAll(v => !v)}>
            {showAll ? "Afficher moins" : "Voir les " + categories.length + " catégories"}
          </button>
        )}
      </section>

      <section className="ws-card" aria-label="Évolution mois par mois">
        <h2 className="ws-card-title">Évolution</h2>
        <div className="analysis-v2-legend" aria-hidden="true">
          <span><i className="is-income" />Revenus</span><span><i className="is-expense" />Dépenses</span><span><i className="is-savings" />Épargne</span>
        </div>
        <div className="analysis-v2-chart">
          <Suspense fallback={<div className="chart-loading" />}>
            <Chart kind="flows" data={flows} />
          </Suspense>
        </div>
      </section>
    </>}
  </div>;
}
