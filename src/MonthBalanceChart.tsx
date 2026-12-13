import { useMemo, useState, type KeyboardEvent, type TouchEvent } from "react";
import {
  CartesianGrid, Line, ComposedChart, ReferenceDot, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { dateLabel, money, today, type DailyProjectionPoint } from "./engine";
import { ChevronLeft, ChevronRight } from "lucide-react";

type ChartPoint = { date: string; day: number; real: number | null; projected: number | null };
type Hover = { activeTooltipIndex?: number | string | null };

// Insécables : l'axe ne doit jamais renvoyer « € » à la ligne.
const axisEuros = (cents: number) => new Intl.NumberFormat("fr-FR", {
  notation: "compact", maximumFractionDigits: 2,
}).format(Math.round(cents / 100)).replace(/\s/g, " ") + " €";

const weekday = (date: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long" })
  .format(new Date(date + "T12:00:00"));

export default function MonthBalanceChart({ points }: { points: DailyProjectionPoint[] }) {
  const lowestIndex = useMemo(() => points.reduce(
    (min, p, i) => p.balance < points[min].balance ? i : min, 0,
  ), [points]);
  const [selected, setSelected] = useState<number | null>(null);
  const index = selected !== null && selected >= 0 && selected < points.length ? selected : lowestIndex;
  const active = points[index];

  const data: ChartPoint[] = useMemo(() => points.map((p, i) => {
    const boundary = i > 0 && points[i - 1].real && !p.real;
    return {
      date: p.date,
      day: Number(p.date.slice(8, 10)),
      real: p.real || boundary ? p.balance : null,
      projected: !p.real || boundary ? p.balance : null,
    };
  }), [points]);

  const move = (event: Hover | undefined) => {
    if (event?.activeTooltipIndex == null) return;
    const n = Number(event.activeTooltipIndex);
    if (Number.isInteger(n) && n >= 0 && n < points.length) setSelected(n);
  };
  const touch = (event: TouchEvent<HTMLDivElement>) => {
    const finger = event.touches[0];
    const svg = event.currentTarget.querySelector<SVGSVGElement>(".recharts-surface");
    if (!finger || !svg || points.length < 2) return;
    const rect = svg.getBoundingClientRect();
    const coordinateWidth = Number(svg.getAttribute("width")) || rect.width;
    const scale = rect.width / coordinateWidth;
    const plotLine = event.currentTarget.querySelector<SVGLineElement>(".recharts-cartesian-grid-horizontal line");
    const left = rect.left + (plotLine ? Number(plotLine.getAttribute("x1")) : 44) * scale;
    const right = rect.left + (plotLine ? Number(plotLine.getAttribute("x2")) : coordinateWidth - 10) * scale;
    const ratio = Math.max(0, Math.min(1, (finger.clientX - left) / Math.max(1, right - left)));
    setSelected(Math.round(ratio * (points.length - 1)));
  };
  const keyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") setSelected(0);
    else if (event.key === "End") setSelected(points.length - 1);
    else setSelected(Math.min(points.length - 1, Math.max(0, index + (event.key === "ArrowRight" ? 1 : -1))));
  };

  if (!active) return <p className="muted">Aucune projection disponible.</p>;

  const lowest = points[lowestIndex];
  const todayIndex = points.findIndex((p) => p.date === today());
  const ticks = [1, 10, 20, data[data.length - 1].day].filter((v, i, a) => a.indexOf(v) === i);
  const dayChange = active.items.reduce((sum, item) => sum + item.amount, 0);
  // Les parts estimées des budgets variables tombent chaque jour : une seule
  // ligne suffit, le détail par catégorie encombre la liste.
  const budgetShare = active.items.filter((item) => item.kind === "budget");
  const dayItems = active.items.filter((item) => item.kind !== "budget");
  const budgetShareTotal = budgetShare.reduce((sum, item) => sum + item.amount, 0);
  const dayTitle = weekday(active.date).replace(/^./, (c) => c.toUpperCase()) + " " + Number(active.date.slice(8, 10));

  return (
    <div className="month-balance-chart">
      <div className="month-balance-chart-day">
        <button type="button" className="icon" aria-label="Jour précédent" disabled={index <= 0}
          onClick={() => setSelected(Math.max(0, index - 1))}><ChevronLeft size={19} /></button>
        <div className="month-balance-chart-day-label" aria-live="polite">
          <span className="ws-muted">{dayTitle} · {active.real ? "solde" : "solde prévu"}</span>
          <strong className={active.balance < 0 ? "ws-negative" : undefined}>{money(active.balance)}</strong>
        </div>
        <button type="button" className="icon" aria-label="Jour suivant" disabled={index >= points.length - 1}
          onClick={() => setSelected(Math.min(points.length - 1, index + 1))}><ChevronRight size={19} /></button>
      </div>
      <div className="month-balance-chart-plot" role="slider" tabIndex={0}
        aria-label="Parcourir les jours du mois" aria-valuemin={0} aria-valuemax={points.length - 1}
        aria-valuenow={index} aria-valuetext={weekday(active.date) + " " + active.date.slice(8, 10)}
        onKeyDown={keyboard} onTouchStart={touch} onTouchMove={touch}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
            onMouseMove={move} onClick={move}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
            <XAxis dataKey="day" ticks={ticks} tickLine={false} axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 10 }} />
            <YAxis width={52} tickFormatter={(v) => axisEuros(Number(v))}
              tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} />
            <Tooltip content={() => null} isAnimationActive={false} />
            {todayIndex >= 0 && <ReferenceLine x={data[todayIndex].day} stroke="var(--muted)" strokeOpacity={0.5} strokeDasharray="2 4" />}
            <ReferenceLine y={0} stroke="var(--border)" />
            <Line type="monotone" dataKey="real" stroke="var(--action, var(--accent-deep))" strokeWidth={3.2}
              dot={false} activeDot={false} isAnimationActive={false} connectNulls={false} />
            <Line type="monotone" dataKey="projected" stroke="var(--action, var(--accent-deep))" strokeWidth={2.4}
              strokeDasharray="5 5" dot={false} activeDot={false} isAnimationActive={false} connectNulls={false} />
            <ReferenceDot x={data[lowestIndex].day} y={lowest.balance} r={5}
              fill={lowest.balance < 0 ? "var(--negative, #d9534f)" : "var(--action, var(--accent-deep))"}
              stroke="var(--surface)" strokeWidth={2} />
            <ReferenceDot x={data[index].day} y={active.balance} r={5} fill="var(--surface)"
              stroke="var(--action, var(--accent-deep))" strokeWidth={2.5} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="ws-muted month-balance-chart-note">
        Plus bas le {dateLabel(lowest.date)} : <strong className={lowest.balance < 0 ? "ws-negative" : undefined}>{money(lowest.balance)}</strong>
        <span> · trait plein : réel, pointillés : prévu</span>
      </p>
      <div className="month-balance-chart-items" aria-label={"Mouvements du " + dateLabel(active.date)}>
        {dayItems.map((item, i) => (
          <div className="month-balance-chart-item" key={i}>
            <span className="month-balance-chart-item-main">
              <span>{item.title}</span>
              {item.sub && <span className="muted">{item.sub}</span>}
            </span>
            <strong className={item.amount < 0 ? "negative-money" : "positive-money"}>{money(item.amount)}</strong>
          </div>
        ))}
        {budgetShare.length > 0 && (
          <div className="month-balance-chart-item">
            <span className="month-balance-chart-item-main">
              <span>Dépenses du quotidien</span>
              <span className="muted">Estimation des budgets restants</span>
            </span>
            <strong className="negative-money">{money(budgetShareTotal)}</strong>
          </div>
        )}
        {active.items.length === 0
          ? <p className="muted">Aucun mouvement ce jour-là.</p>
          : dayItems.length + (budgetShare.length ? 1 : 0) > 1 && <div className="month-balance-chart-item month-balance-chart-total">
            <span>Total du jour</span>
            <strong className={dayChange < 0 ? "negative-money" : "positive-money"}>{money(dayChange)}</strong>
          </div>}
      </div>
    </div>
  );
}
