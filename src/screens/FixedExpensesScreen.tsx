import { monthLabel, money, previousDate, today, dateLabel, personalBudgetEnvelope } from "../engine";
import { SortableList } from "../SortableList";
import SwipeActions from "../SwipeActions";
import { BlockInfo } from "../ui";
import { Plus, Pencil, Trash2, ArrowLeftRight } from "lucide-react";
import type { WimmView } from "../app/buildView";

export default function FixedExpensesScreen({ view }: { view: WimmView }) {
  const {
    change, confirmAction, editCategory, editRule, fixedRemaining, s, selectedMonth, showError, totals, transferPersonal,
  } = view;
  const personalFixed = totals.forecast ? [] : s.categories.filter(c => c.personalFixed && c.personalOwner && !c.archived);
  const percent = totals.fixed > 0 ? Math.round(totals.fixedPaid / totals.fixed * 100) : 0;
  const active = s.rules.filter(r => r.kind === "fixed" && (!r.end || r.end >= selectedMonth + "-01"));
  const rhythm = (n: number) => n === 1 ? "Mensuel" : n === 3 ? "Trimestriel" : "Annuel";
  return (
    <div className="ws-stack wimm-fixed">
      <section className="ws-card ws-hero" data-tour="fixed-summary" aria-label="Charges fixes restantes">
        <span className="ws-head-title">
          <span className="ws-muted">Reste à payer · {monthLabel(selectedMonth)}</span>
          <BlockInfo title="Charges fixes restantes">
            <p>Montant des charges fixes prévues pour le mois sélectionné qui ne sont pas encore enregistrées comme payées. Les échéances trimestrielles ou annuelles ne comptent que dans leur mois de prélèvement.</p>
          </BlockInfo>
        </span>
        <span className="ws-key">{money(fixedRemaining)}</span>
        <span className="ws-muted">sur {money(totals.fixed)} prévues</span>
        <span className="ws-progress" aria-hidden="true"><span style={{ width: Math.min(100, percent) + "%" }}/></span>
        <span className="ws-budget-foot"><span className="ws-muted">{money(totals.fixedPaid)} payés</span><span className="ws-muted">{percent} % réglé</span></span>
      </section>

      <section className="ws-card ws-list ws-budget-list ws-fixed-list" aria-label="Dépenses fixes">
        <div className="ws-head" style={{ paddingTop: 8 }}>
          <span className="ws-head-title">
            <h2 className="ws-card-title">Dépenses fixes</h2>
            <BlockInfo title="Dépenses fixes"><p>Chaque charge est comptée uniquement dans son mois d’échéance. Glisse une ligne pour la modifier ou l’arrêter.</p></BlockInfo>
          </span>
          <button type="button" className="ws-link" data-tour="fixed-add" onClick={() => editRule()}><Plus size={16} aria-hidden="true"/>Dépense fixe</button>
        </div>
        <SortableList items={active}>{ordered => ordered.map((r) => (
          <SwipeActions key={r.id} label={r.name} className="fixed-swipe-row" actions={[
            { label: "Modifier", icon: <Pencil size={17}/>, onClick: () => editRule(r) },
            { label: "Arrêter", icon: <Trash2 size={17}/>, tone: "danger" as const, onClick: () => confirmAction(
              "Arrêter " + r.name + " ?", "Les échéances futures seront arrêtées. Les paiements validés resteront dans l’historique.",
              async () => change(d => {
                const rule = d.rules.find(x => x.id === r.id);
                if (!rule) throw Error("Échéancier introuvable.");
                rule.end = previousDate(today());
              }, "Récurrence arrêtée")) },
          ]}>
            <button type="button" className="ws-row" onClick={() => editRule(r)}>
              <span className="ws-row-main">
                <span className="ws-row-title">{r.name}</span>
                <span className="ws-row-sub">{r.count === 1 ? "Un seul versement" : rhythm(r.interval)} · dès le {dateLabel(r.start)}</span>
              </span>
              <span className="ws-amount">{money(r.amount)}</span>
            </button>
          </SwipeActions>
        ))}</SortableList>
        {personalFixed.map(c => {
          const envelope = personalBudgetEnvelope(s, c.personalOwner!, c.id, selectedMonth, c.personalSince);
          return (
            <SwipeActions key={"perso-" + c.id} label={c.name} className="fixed-swipe-row" actions={[
              { label: "Modifier", icon: <Pencil size={17}/>, onClick: () => editCategory(c) },
              { label: "Variable", icon: <ArrowLeftRight size={17}/>, onClick: () => void change(d => {
                const target = d.categories.find(x => x.id === c.id);
                if (!target) throw Error("Budget introuvable.");
                delete target.personalFixed;
              }, c.name + " repasse en budget du quotidien").catch(showError) },
            ]}>
              <button type="button" className="ws-row" onClick={() => envelope.remaining > 0 ? transferPersonal(c) : editCategory(c)}>
                <span className="ws-row-main">
                  <span className="ws-row-title">{c.name}</span>
                  <span className="ws-row-sub">Virement le {c.personalFixedDay ?? 1} · {envelope.remaining > 0 ? money(envelope.remaining) + " à virer" : "viré ce mois-ci"}</span>
                </span>
                <span className="ws-amount">{money(envelope.available)}</span>
              </button>
            </SwipeActions>
          );
        })}
        {!s.rules.some((r) => r.kind === "fixed") && !personalFixed.length && (
          <div className="ws-empty">
            <p className="ws-text"><strong>Aucune charge fixe</strong></p>
            <p className="ws-muted">Loyer, assurance, abonnements…</p>
          </div>
        )}
      </section>

    </div>
  );
}
