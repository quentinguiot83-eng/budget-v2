import { useState } from "react";
import { Link2 } from "lucide-react";
import { dateLabel, euro, matchDue, matchIncomeSource, money, monthLabel, month, dues, shiftMonth, type State } from "./engine";

type Props = {
  state: State;
  type: "expense" | "income";
  values: Record<string, string>;
  apply: (values: Record<string, string>) => void;
};

const cents = (value: string | undefined) => {
  try { return value ? euro(value) : 0; } catch { return 0; }
};

/** Pendant la saisie, Wimm reconnaît un salaire attendu ou une échéance à
 * payer et propose de rattacher l'opération : le salaire compte alors comme
 * reçu, l'échéance comme payée, sans case à cocher ailleurs. */
export default function EntryMatch({ state, type, values, apply }: Props) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const amount = cents(values.amount);
  const date = values.date || "";

  if (type === "income") {
    const linked = (state.incomeSources ?? []).find((src) => src.id === values.matchSource);
    if (linked) return (
      <div className="entry-match is-linked" role="status">
        <Link2 size={17} aria-hidden="true"/>
        <span><strong>{linked.name}</strong> : compté comme reçu pour {monthLabel(month(date || undefined))}.</span>
        <button type="button" className="ws-link" onClick={() => { setDismissed((d) => [...d, linked.id]); apply({ matchSource: "" }); }}>Détacher</button>
      </div>
    );
    const src = matchIncomeSource(state, amount, date);
    if (!src || dismissed.includes(src.id)) return null;
    return (
      <div className="entry-match" role="group" aria-label="Revenu reconnu">
        <strong>C’est {src.name} ?</strong>
        <span className="ws-muted">Montant et date proches de ce qui est prévu ({money(src.amount)} le {src.day}). Si oui, il sera compté comme reçu.</span>
        <span className="entry-match-actions">
          <button type="button" className="ws-pill is-solid" onClick={() => apply({
            matchSource: src.id, incomeType: "Salaire", ...(values.description?.trim() ? {} : { description: src.name }),
          })}>Oui, c’est lui</button>
          <button type="button" className="ws-pill" onClick={() => setDismissed((d) => [...d, src.id])}>Non, autre revenu</button>
        </span>
      </div>
    );
  }

  if (values.expenseKind && values.expenseKind !== "once") return null;
  const m = month(date || undefined);
  const linkedDue = values.matchDue
    ? [shiftMonth(m, -1), m, shiftMonth(m, 1)].flatMap((x) => dues(state, x)).find((d) => d.key === values.matchDue)
    : undefined;
  if (linkedDue) return (
    <div className="entry-match is-linked" role="status">
      <Link2 size={17} aria-hidden="true"/>
      <span>Échéance <strong>{linkedDue.rule.name}</strong> du {dateLabel(linkedDue.date)} : elle passera en payée.</span>
      <button type="button" className="ws-link" onClick={() => { setDismissed((d) => [...d, linkedDue.key]); apply({ matchDue: "" }); }}>Détacher</button>
    </div>
  );
  const due = values.account ? matchDue(state, amount, date, values.account) : undefined;
  if (!due || dismissed.includes(due.key)) return null;
  return (
    <div className="entry-match" role="group" aria-label="Échéance reconnue">
      <strong>C’est l’échéance {due.rule.name} ?</strong>
      <span className="ws-muted">Prévue le {dateLabel(due.date)} pour {money(due.rule.amount)}. Si oui, elle passera en payée et ne sera pas comptée deux fois.</span>
      <span className="entry-match-actions">
        <button type="button" className="ws-pill is-solid" onClick={() => apply({
          matchDue: due.key, ...(values.description?.trim() ? {} : { description: due.rule.name }),
          ...(due.rule.category && !values.category ? { category: due.rule.category } : {}),
        })}>Oui, c’est elle</button>
        <button type="button" className="ws-pill" onClick={() => setDismissed((d) => [...d, due.key])}>Non</button>
      </span>
    </div>
  );
}
