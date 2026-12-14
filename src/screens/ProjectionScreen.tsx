import { monthLabel, dateLabel, today, month, monthlyPlan } from "../engine";
import { linkedConcrete } from "../projectGoals";
import { projectionMoney } from "../projectionMoney";
import ProjectionPageStyles from "../ProjectionPageStyles";
import SwipeActions from "../SwipeActions";
import { BlockInfo } from "../ui";
import { AlertTriangle, Plus, Pencil, Trash2, Target, CalendarDays, ChevronRight, SlidersHorizontal } from "lucide-react";
import { Suspense, useState } from "react";
import { LazyProjectionInteractive } from "../app/shared";
import type { WimmView } from "../app/buildView";

export default function ProjectionScreen({ view }: { view: WimmView }) {
  // Projets à venir : hypothèses, et projets concrets non rattachés à une hypothèse.
  const upcoming = (p: { date: string; settled: boolean }) => !p.settled && p.date >= today();
  const {
    editProject, editPlan, deletePlan, finalProjection, navigate, projectionData, s,
    setSettingsCategory, setSettingsDetail, setYears, totals, years,
  } = view;
  const simulated = s.projects
    .filter((p) => upcoming(linkedConcrete(s, p) ?? p) && (p.plan || !p.linkedPlan))
    .sort((a, b) => a.date.localeCompare(b.date));
  // Le résumé suit le mois touché sur la courbe ; sinon, la fin de l'horizon.
  const [picked, setPicked] = useState<string | null>(null);
  const shownPoint = (picked && projectionData.find((p) => p.date === picked)) || finalProjection;
  const horizon = shownPoint ? monthLabel(shownPoint.date) : "";
  // Répartition de l'épargne, reprise du Patrimoine (lecture seule ici).
  const placements = s.accounts.filter((a) => !["current", "personal"].includes(a.group) && !a.archived);
  const plan = monthlyPlan(s, month());
  return (
    <div className="ws-stack wimm-projection projection-dashboard-v2">
      <ProjectionPageStyles/>
      <div className="ws-segmented" role="tablist" aria-label="Durée de la projection" data-tour="projection-horizon">
        {[1, 5, 10, 30].map(n => (
          <button type="button" role="tab" key={n} aria-selected={years === n} onClick={() => setYears(n)}>
            {n} an{n > 1 ? "s" : ""}
          </button>
        ))}
      </div>

      <section className="ws-card ws-hero" data-tour="projection-total" aria-label="Patrimoine estimé">
        <span className="ws-head-title">
          <span className="ws-muted">Patrimoine hors voyage{horizon ? " · " + horizon : ""}</span>
          <BlockInfo title="Comprendre les projections">
            <p>Wimm part de tes soldes actuels et rejoue chaque mois, jusqu’à l’horizon choisi :</p>
            <ul>
              <li>tes revenus et tes dépenses restent ceux d’aujourd’hui ;</li>
              <li>ton épargne est versée selon ta répartition, et chaque placement rapporte son rendement ;</li>
              <li>les charges fixes, les crédits et les projets tombent à leur date.</li>
            </ul>
            <p><strong>Après fiscalité</strong> : ce qu’il resterait une fois les impôts estimés sur les intérêts et les plus-values.</p>
            <p><strong>Épargne voyage</strong> : comptée à part, elle n’entre pas dans le patrimoine.</p>
            <p>L’inflation n’est pas prise en compte. Ce sont des estimations, pas des garanties.</p>
          </BlockInfo>
        </span>
        <span className="ws-key projection-main-amount">{shownPoint ? projectionMoney(shownPoint.current + shownPoint.wealth) : "—"}</span>
        <span className="ws-muted">Avant fiscalité estimée · comptes courants et placements</span>
        <div className="ws-budget-split" data-tour="projection-split">
          <div><span className="ws-muted">Après fiscalité</span><strong className="ws-figure">{shownPoint ? projectionMoney(shownPoint.current + shownPoint.wealthNet) : "—"}</strong></div>
          <div><span className="ws-muted">Épargne voyage</span><strong className="ws-figure">{shownPoint ? projectionMoney(shownPoint.travel) : "—"}</strong></div>
        </div>
        <div className="ws-projection-chart" data-tour="projection-chart">
          <Suspense fallback={<div className="chart-loading"/>}>
            <LazyProjectionInteractive key={years} points={projectionData} onSelect={setPicked}/>
          </Suspense>
        </div>
        {finalProjection && finalProjection.deficit > 0 && (
          <aside className="projection-cashflow-alert" aria-label="Argent manquant prévu">
            <div className="projection-cashflow-alert-heading">
              <AlertTriangle size={18} aria-hidden="true"/>
              <strong>Il manquera {projectionMoney(finalProjection.deficit)}{finalProjection.deficitSince ? " à partir de " + monthLabel(finalProjection.deficitSince) : ""}</strong>
            </div>
            <p>Certains mois, un compte n’aura pas assez pour payer ce qui est prévu. Wimm ne va pas chercher l’argent sur tes autres comptes à ta place.</p>
            {(finalProjection.deficitCauses ?? []).map((c) => {
              const account = s.accounts.find((a) => a.id === c.account)?.name;
              return (
                <div className="ws-detail-row" key={c.kind + c.label + c.account}>
                  <span className="ws-row-main"><span className="ws-row-title">{c.kind === "project" ? "Projet « " + c.label + " »" : "Dépenses courantes"}</span>
                    <span className="ws-row-sub">{account ? account + " · " : ""}dès {monthLabel(c.since)}</span></span>
                  <strong>{projectionMoney(c.amount)}</strong>
                </div>
              );
            })}
            <p>{(finalProjection.deficitCauses ?? []).some((c) => c.kind === "project")
              ? "Pour l’éviter : décale ou réduis le projet, change le compte qui le finance, ou verse davantage sur ce compte."
              : "Pour l’éviter : réduis tes budgets ou tes charges, ou vérifie ton revenu mensuel estimé."}</p>
          </aside>
        )}
      </section>

      <section className="ws-card ws-list ws-projection-more">
        <details className="ws-disclosure" data-tour="projection-projects">
          <summary className="ws-row">
            <span className="ws-icon-tile" aria-hidden="true"><Target size={20}/></span>
            <span className="ws-row-main"><span className="ws-row-title">Projets simulés{simulated.length ? " (" + simulated.length + ")" : ""}</span>
              <span className="ws-row-sub">Un voyage, un apport immobilier, un achat…</span></span>
            <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>
          </summary>
          <div className="ws-disclosure-body">
        {simulated.map(p => {
          // Une hypothèse rattachée est remplacée par son projet concret ; un concret non rattaché est simulé tel quel.
          const concrete = p.plan ? linkedConcrete(s, p) : undefined;
          const shown = concrete ?? p;
          return (
          <SwipeActions key={p.id} label={p.name} className="project-swipe-row"
            actions={[
              { label: "Modifier", icon: <Pencil size={17}/>, onClick: () => editProject(p) },
              ...(p.plan ? [{ label: "Supprimer", icon: <Trash2 size={17}/>, tone: "danger" as const, onClick: () => deletePlan(p) }] : []),
            ]}>
            <div className="ws-row ws-project-row">
              <span className="ws-row-main">
                <span className="ws-row-title">{p.name}</span>
                <span className="ws-row-sub">{dateLabel(shown.date)} · {
                  concrete ? "Remplacé par « " + concrete.name + " »"
                  : !p.plan ? "Projet concret"
                  : p.active ? "Hypothèse" : "Hypothèse exclue de la simulation"}</span>
              </span>
              <span className="ws-amount">{projectionMoney(shown.amount)}</span>
            </div>
          </SwipeActions>
          );
        })}
            {!simulated.length && <p className="ws-muted">Ajoute un projet daté pour voir son effet sur ton patrimoine. Il reste une hypothèse : il n’apparaît pas dans l’onglet Projets.</p>}
            <button type="button" className="ws-link" data-tour="projection-add" onClick={() => editPlan()}><Plus size={16} aria-hidden="true"/>Ajouter un projet simulé</button>
          </div>
        </details>

        <details className="ws-disclosure" data-tour="projection-years">
          <summary className="ws-row">
            <span className="ws-icon-tile" aria-hidden="true"><CalendarDays size={20}/></span>
            <span className="ws-row-main"><span className="ws-row-title">Détail des années</span>
              <span className="ws-row-sub">Soldes, versements, intérêts, fiscalité</span></span>
            <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>
          </summary>
        <div className="projection-annual-mobile">
          {projectionData.filter(p => p.date.endsWith("-01")).map(p => (
            <details key={p.date} className="projection-year-card">
              <summary>
                <span>{monthLabel(p.date)}</span>
                <strong>{projectionMoney(p.current + p.wealth)}</strong>
                <ChevronRight size={15}/>
              </summary>
              <div className="projection-year-details">
                <div><span>Après fiscalité (hors voyage)</span><strong>{projectionMoney(p.current + p.wealthNet)}</strong></div>
                <div><span>Épargne investie cumulée</span><strong>{projectionMoney(p.savedTotal)}</strong></div>
                <div><span>Intérêts année précédente</span><strong>{p.interest > 0 ? "+ " + projectionMoney(p.interest) : "—"}</strong></div>
                <div><span>Fiscalité estimée</span><strong>{projectionMoney(p.taxEstimate)}</strong></div>
                <div><span>Dont épargne voyage</span><strong>{projectionMoney(p.travel)}</strong></div>
              </div>
            </details>
          ))}
        </div>
        <div className="projection-annual-table">
          <table>
            <thead><tr><th>Date</th><th>Patrimoine hors voyage</th><th>Après fiscalité (hors voyage)</th><th>Intérêts année précédente</th><th>Épargne investie</th><th>Épargne voyage</th></tr></thead>
            <tbody>
              {projectionData.filter(p => p.date.endsWith("-01")).map(p => (
                <tr key={p.date}>
                  <td>{monthLabel(p.date)}</td>
                  <td><strong>{projectionMoney(p.current + p.wealth)}</strong></td>
                  <td>{projectionMoney(p.current + p.wealthNet)}</td>
                  <td>{p.interest > 0 ? "+ " + projectionMoney(p.interest) : "—"}</td>
                  <td>{projectionMoney(p.savedTotal)}</td>
                  <td>{projectionMoney(p.travel)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </details>

        <details className="ws-disclosure" data-tour="projection-settings">
          <summary className="ws-row">
            <span className="ws-icon-tile" aria-hidden="true"><SlidersHorizontal size={20}/></span>
            <span className="ws-row-main"><span className="ws-row-title">Paramètres de simulation</span>
              <span className="ws-row-sub">Revenus et répartition de l’épargne</span></span>
            <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>
          </summary>
          <div className="ws-disclosure-body">
            <button type="button" className="ws-row" onClick={() => { navigate("settings"); setSettingsCategory("foyer"); setSettingsDetail("salaire"); window.scrollTo(0, 0); }}>
              <span className="ws-row-main"><span className="ws-row-title">Revenus mensuels estimés</span>
                <span className="ws-row-sub">Repris de Réglages → Revenus</span></span>
              <span className="ws-amount">{projectionMoney(s.income)}</span>
              <ChevronRight size={18} aria-hidden="true"/>
            </button>
            <button type="button" className="ws-row" onClick={() => {
              navigate("wealth");
              // Ouvre le bloc « Épargne du mois » du Patrimoine, où se règle la répartition.
              setTimeout(() => {
                const panel = document.querySelector<HTMLElement>("[data-tour=\"wealth-savings\"]");
                if (panel instanceof HTMLDetailsElement) panel.open = true;
                panel?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 300);
            }}>
              <span className="ws-row-main"><span className="ws-row-title">Répartition de la capacité d’épargne</span>
                <span className="ws-row-sub">Reprise du Patrimoine · {projectionMoney(totals.capacity)} / mois</span></span>
              <ChevronRight size={18} aria-hidden="true"/>
            </button>
            {placements.map((a) => (
              <div className="ws-row" key={a.id}>
                <span className="ws-row-main"><span className="ws-row-title">{a.name}</span>
                  <span className="ws-row-sub">{a.allocation || 0} % de l’épargne</span></span>
                <span className="ws-amount">{projectionMoney(plan.amounts[a.id] || 0)} / mois</span>
              </div>
            ))}
          </div>
        </details>
      </section>
    </div>
  );
}
