import { monthLabel, dues, month, today, type Due } from "../engine";
import type { WimmView } from "../app/buildView";

// Un point par échéance : payée, à vérifier (date passée sans paiement) ou à venir.
type DueState = "paid" | "late" | "upcoming" | "cancelled";
const STATE_LABEL: Record<DueState, string> = { paid: "payée", late: "à vérifier", upcoming: "à venir", cancelled: "annulée" };
const dueState = (d: Due): DueState =>
  d.paid ? "paid" : d.cancelled ? "cancelled" : d.date <= today() ? "late" : "upcoming";

export default function CalendarScreen({ view }: { view: WimmView }) {
  const {
    alerts, dueList, explain, s, selectedMonth,
  } = view;
  return (
    <div className="ws-stack wimm-calendar">
      <section className="ws-card">
        <div className="ws-head">
          <h2 className="ws-card-title">À valider</h2>
          <span className="ws-muted">{alerts.length}</span>
        </div>
        {alerts.length ? (
          dueList(alerts)
        ) : (
          <p className="ws-muted">Tu es à jour : aucun paiement en attente de validation.</p>
        )}
      </section>
      <section className="ws-card ws-calendar">
        <div className="calendar-grid">
          {["L", "M", "M", "J", "V", "S", "D"].map((n, i) => (
            <span className="day-name" key={"n" + i}>
              {n}
            </span>
          ))}
          {Array.from(
            {
              length:
                (new Date(selectedMonth + "-01T12:00:00").getDay() +
                  6) %
                7,
            },
            (_, i) => (
              <div key={"empty" + i} />
            ),
          )}
          {Array.from(
            {
              length: new Date(
                Number(selectedMonth.slice(0, 4)),
                Number(selectedMonth.slice(5)),
                0,
              ).getDate(),
            },
            (_, i) => {
              const ds = dues(s, selectedMonth).filter(
                (d) => Number(d.date.slice(8)) === i + 1,
              );
              const dayIsToday = selectedMonth === month() && i + 1 === Number(today().slice(8));
              return (
                <button
                  key={i}
                  className={"day " + (ds.length ? "has-due " : "") + (dayIsToday ? "today" : "")}
                  aria-current={dayIsToday ? "date" : undefined}
                  aria-label={dayIsToday ? "Aujourd’hui, " + (i + 1) + " " + monthLabel(selectedMonth) : undefined}
                  onClick={() =>
                    ds.length &&
                    explain("Paiements du " + (i + 1), dueList(ds))
                  }
                >
                  <strong>{i + 1}</strong>
                  {ds.length > 0 && (
                    <span className="calendar-dots" aria-label={ds.length + " échéance" + (ds.length > 1 ? "s" : "") + " : " + ds.map(dueState).map(st => STATE_LABEL[st]).join(", ")}>
                      {ds.slice(0, 3).map(d => <i key={d.key} className={"calendar-dot is-" + dueState(d)} />)}
                    </span>
                  )}
                </button>
              );
            },
          )}
        </div>
        <div className="calendar-legend" aria-hidden="true">
          <span><i className="calendar-dot is-paid" />Payée</span>
          <span><i className="calendar-dot is-late" />À vérifier</span>
          <span><i className="calendar-dot is-upcoming" />À venir</span>
        </div>
      </section>
      <section className="ws-card">
        <h2 className="ws-card-title">Échéances de {monthLabel(selectedMonth)}</h2>
        <div>{dueList(dues(s, selectedMonth))}</div>
      </section>
    </div>
  );
}
