import { Pencil } from "lucide-react";
import { creditSchedule, dateLabel, money } from "./engine";

type Props = {
  schedule: ReturnType<typeof creditSchedule>;
  onEdit: () => void;
};

const STATUS = {
  late: "À valider",
  upcoming: "À venir",
  cancelled: "Annulée",
} as const;

/** Détail d'un crédit : échéances déjà payées puis celles qui restent. */
export default function CreditSchedule({ schedule, onEdit }: Props) {
  const paid = schedule.filter(d => d.status === "paid");
  const left = schedule.filter(d => d.status !== "paid");
  const paidTotal = paid.reduce((n, d) => n + d.amount, 0);
  const due = left.filter(d => d.status !== "cancelled");
  const leftTotal = due.reduce((n, d) => n + d.amount, 0);
  return (
    <div className="ws-stack credit-schedule">
      <div className="ws-budget-split" style={{ marginTop: 0 }}>
        <div><span className="ws-muted">Déjà payé</span><strong className="ws-figure">{money(paidTotal)}</strong>
          <span className="ws-muted">{paid.length} échéance{paid.length > 1 ? "s" : ""}</span></div>
        <div><span className="ws-muted">Reste à payer</span><strong className="ws-figure">{money(leftTotal)}</strong>
          <span className="ws-muted">{due.length} échéance{due.length > 1 ? "s" : ""}</span></div>
      </div>
      <div className="ws-list">
        <span className="ws-label">Échéances payées</span>
        {paid.map(d => (
          <div className="ws-row" key={d.key}>
            <span className="ws-row-main">
              <span className="ws-row-title">{dateLabel(d.date)}</span>
              {d.paidOn && d.paidOn !== d.date && <span className="ws-row-sub">Payée le {dateLabel(d.paidOn)}</span>}
            </span>
            <span className="ws-amount">{money(d.amount)}</span>
          </div>
        ))}
        {!paid.length && <p className="ws-muted ws-empty">Aucune échéance payée pour l’instant.</p>}
      </div>
      <div className="ws-list">
        <span className="ws-label">Échéances restantes</span>
        {left.map(d => (
          <div className="ws-row" key={d.key}>
            <span className="ws-row-main">
              <span className="ws-row-title">{dateLabel(d.date)}</span>
              <span className="ws-row-sub">{STATUS[d.status as keyof typeof STATUS]}</span>
            </span>
            <span className="ws-amount">{money(d.amount)}</span>
          </div>
        ))}
        {!left.length && <p className="ws-muted ws-empty">Plus aucune échéance : crédit terminé.</p>}
      </div>
      <button type="button" className="ws-pill" style={{ alignSelf: "flex-start" }} onClick={onEdit}>
        <Pencil size={16} aria-hidden="true"/>Modifier le crédit
      </button>
    </div>
  );
}
