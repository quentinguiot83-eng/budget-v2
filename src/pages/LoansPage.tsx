import { BlockInfo } from "../ui";
import { Trash2, Pencil, Plus, ChevronRight } from "lucide-react";
import SwipeActions from "../SwipeActions";
import CreditSchedule from "../CreditSchedule";
import type { ReactNode } from "react";

import {
  type State,
  type Rule,
  today,
  money,
  dateLabel,
  loanRemaining,
  ruleProgress,
  creditFinishedOn,
  creditSchedule,
  monthLabel,
} from "../engine";

type LoansPageProps = {
  state: State;

  editRule: (
    rule?: Rule,
    kind?: Rule["kind"],
  ) => void;

  deleteCreditPlan: (rule: Rule) => void;

  newLoan: () => void;

  repay: (
    id: string,
  ) => void;

  explain: (title: string, body: ReactNode) => void;
};

export default function LoansPage({
  state,
  editRule,
  deleteCreditPlan,
  newLoan,
  repay,
  explain,
}: LoansPageProps) {

  const settled = (key: string) => state.cancelled.includes(key) || state.transactions.some(t => t.dueKey === key);
  const allCredits = state.rules.filter(r => r.kind === "credit")
    .map(r => ({ rule: r, finishedOn: creditFinishedOn(r, settled, today()) }));
  const credits = allCredits.filter(c => !c.finishedOn).map(c => c.rule);
  const finished = allCredits.filter(c => c.finishedOn).sort((a, b) => b.finishedOn!.localeCompare(a.finishedOn!));
  const openDetail = (r: Rule) => explain(r.name, (
    <CreditSchedule
      schedule={creditSchedule(r, key => state.transactions.find(t => t.dueKey === key), key => state.cancelled.includes(key))}
      onEdit={() => editRule(r, "credit")}/>
  ));
  const finishedYears = [...new Set(finished.map(c => c.finishedOn!.slice(0, 4)))];
  const totalCredits = credits.reduce((n, r) => n + ruleProgress(state, r).remaining, 0);
  const totalLent = state.loans.reduce((n, l) => n + loanRemaining(state, l.id), 0);

  return (
    <div className="ws-stack wimm-loans">
      <section className="ws-card ws-hero" aria-label="Résumé des crédits et prêts">
        <div className="ws-budget-split" style={{ marginTop: 0 }}>
          <div><span className="ws-muted">Reste à rembourser</span><strong className="ws-figure">{money(totalCredits)}</strong>
            <span className="ws-muted">{credits.length} crédit{credits.length > 1 ? "s" : ""} en cours</span></div>
          <div><span className="ws-muted">À récupérer</span><strong className="ws-figure">{money(totalLent)}</strong>
            <span className="ws-muted">{state.loans.length} prêt{state.loans.length > 1 ? "s" : ""}</span></div>
        </div>
      </section>

      <section className="ws-card ws-list ws-budget-list loans-credits-card" aria-label="Crédits et paiements en plusieurs fois">
        <div className="ws-head" style={{ paddingTop: 8 }}>
          <span className="ws-head-title">
            <h2 className="ws-card-title">Crédits</h2>
            <BlockInfo title="Paiements des crédits"><p>Ces achats ne débitent le compte qu’à validation des échéances. Les alertes apparaissent dans le calendrier. Touche une ligne pour voir ses échéances payées et restantes ; glisse-la pour la modifier ou la supprimer.</p></BlockInfo>
          </span>
          <button type="button" className="ws-link" onClick={() => editRule(undefined, "credit")}><Plus size={16} aria-hidden="true"/>Paiement en plusieurs fois</button>
        </div>
        {credits.map(r => {
          const { remaining, paid } = ruleProgress(state, r);
          return (
            <SwipeActions key={r.id} label={r.name} className="credit-swipe-row" actions={[
              { label: "Modifier", icon: <Pencil size={17}/>, onClick: () => editRule(r, "credit") },
              { label: "Supprimer", icon: <Trash2 size={17}/>, tone: "danger", onClick: () => deleteCreditPlan(r) },
            ]}>
              <button type="button" className="ws-row" onClick={() => openDetail(r)}>
                <span className="ws-row-main">
                  <span className="ws-row-title">{r.name}</span>
                  <span className="ws-row-sub">{money(r.amount)} / mois · {paid}/{r.count} échéances</span>
                </span>
                <span className="ws-amount">{money(remaining)}</span>
              </button>
            </SwipeActions>
          );
        })}
        {!credits.length && <p className="ws-muted ws-empty">Aucun crédit en cours.</p>}
      </section>

      {finished.length > 0 && (
        <details className="ws-card ws-list ws-archived loans-archived-card">
          <summary className="ws-row">
            <span className="ws-row-main"><span className="ws-row-title">Crédits terminés ({finished.length})</span></span>
            <ChevronRight size={18} className="ws-chevron" aria-hidden="true"/>
          </summary>
          {finishedYears.map(year => (
            <div key={year}>
              <span className="ws-label">{year}</span>
              {finished.filter(c => c.finishedOn!.startsWith(year)).map(({ rule: r, finishedOn }) => {
                const paidTotal = state.transactions.filter(t => t.dueKey?.startsWith(r.id + ":")).reduce((n, t) => n + t.amount, 0);
                return (
                  <SwipeActions key={r.id} label={r.name} className="credit-swipe-row" actions={[
                    { label: "Modifier", icon: <Pencil size={17}/>, onClick: () => editRule(r, "credit") },
                    { label: "Supprimer", icon: <Trash2 size={17}/>, tone: "danger", onClick: () => deleteCreditPlan(r) },
                  ]}>
                    <button type="button" className="ws-row" onClick={() => openDetail(r)}>
                      <span className="ws-row-main">
                        <span className="ws-row-title">{r.name}</span>
                        <span className="ws-row-sub">Terminé en {monthLabel(finishedOn!.slice(0, 7))} · {ruleProgress(state, r).paid}/{r.count} échéances</span>
                      </span>
                      <span className="ws-amount">{money(paidTotal)}</span>
                    </button>
                  </SwipeActions>
                );
              })}
            </div>
          ))}
        </details>
      )}

      <section className="ws-card ws-list loans-lent-card" aria-label="Argent prêté">
        <div className="ws-head" style={{ paddingTop: 8 }}>
          <h2 className="ws-card-title">Argent prêté</h2>
          <button type="button" className="ws-link" onClick={newLoan}><Plus size={16} aria-hidden="true"/>Prêt</button>
        </div>
        {state.loans.map(loan => {
          const remaining = loanRemaining(state, loan.id);
          return (
            <div className="ws-row" key={loan.id}>
              <span className="ws-row-main">
                <span className="ws-row-title">{loan.name}</span>
                <span className="ws-row-sub">Prêt de {money(loan.amount)} · {dateLabel(loan.date)}</span>
              </span>
              <span className="ws-row-end">
                <span className="ws-amount">{money(remaining)}</span>
                {remaining > 0 && <button type="button" className="ws-pill" onClick={() => repay(loan.id)}>Remboursé</button>}
              </span>
            </div>
          );
        })}
        {!state.loans.length && <p className="ws-muted ws-empty">Aucun prêt en cours.</p>}
      </section>
    </div>
  );
}
