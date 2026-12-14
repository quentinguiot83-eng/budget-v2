import { useMemo, useState, type KeyboardEvent, type TouchEvent } from "react";
import { CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthLabel, type project } from "./engine";
import { projectionMoney } from "./projectionMoney";
import { projectionChartSeries, sampleProjectionPoints } from "./projectionSeries";

type ProjectionPoint = ReturnType<typeof project>[number];
type EventState = { activeTooltipIndex?: number | string | null };

// Même présentation que la courbe de l'Accueil : une courbe principale,
// la valeur du mois choisi au-dessus, et peu de points pour rester fluide au doigt.
export default function ProjectionInteractiveChart({ points }: { points: ProjectionPoint[] }) {
  const data = useMemo(() => projectionChartSeries(sampleProjectionPoints(points)), [points]);
  const [selection, setSelection] = useState<number | null>(null);
  const index = selection !== null && selection >= 0 && selection < data.length ? selection : data.length - 1;
  const active = data[index];
  const ticks = useMemo(() => {
    if (!data.length) return [];
    const first = Number(data[0].date.slice(0, 4)), last = Number(data[data.length - 1].date.slice(0, 4));
    const stride = Math.max(1, Math.ceil((last - first) / 5));
    const keys: string[] = [];
    let seen = 0;
    for (const p of data) {
      const year = Number(p.date.slice(0, 4));
      if (year !== seen && (year - first) % stride === 0) { keys.push(p.date); seen = year; }
    }
    return keys;
  }, [data]);
  const showTravel = data.some((p) => p.travel > 0);

  const move = (event: EventState | undefined) => {
    if (event?.activeTooltipIndex == null) return;
    const n = Number(event.activeTooltipIndex);
    if (Number.isInteger(n) && n >= 0 && n < data.length) setSelection(n);
  };
  // Recharts ne fournit pas toujours activeTooltipIndex sur Safari iOS : on suit le doigt.
  const touch = (event: TouchEvent<HTMLDivElement>) => {
    const finger = event.touches[0];
    const svg = event.currentTarget.querySelector<SVGSVGElement>(".recharts-surface");
    if (!finger || !svg || data.length < 2) return;
    const rect = svg.getBoundingClientRect();
    const coordinateWidth = Number(svg.getAttribute("width")) || rect.width;
    const scale = rect.width / coordinateWidth;
    const plotLine = event.currentTarget.querySelector<SVGLineElement>(".recharts-cartesian-grid-horizontal line");
    const left = rect.left + (plotLine ? Number(plotLine.getAttribute("x1")) : 52) * scale;
    const right = rect.left + (plotLine ? Number(plotLine.getAttribute("x2")) : coordinateWidth - 10) * scale;
    const ratio = Math.max(0, Math.min(1, (finger.clientX - left) / Math.max(1, right - left)));
    setSelection(Math.round(ratio * (data.length - 1)));
  };
  const keyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") setSelection(0);
    else if (event.key === "End") setSelection(data.length - 1);
    else setSelection(Math.min(data.length - 1, Math.max(0, index + (event.key === "ArrowRight" ? 1 : -1))));
  };

  if (!active) return <p className="muted">Les prévisions ne sont pas encore disponibles.</p>;

  return (
    <div className="month-balance-chart projection-smooth-chart">
      <div className="month-balance-chart-day">
        <button type="button" className="icon" aria-label="Période précédente" disabled={index <= 0}
          onClick={() => setSelection(Math.max(0, index - 1))}><ChevronLeft size={19}/></button>
        <div className="month-balance-chart-day-label" aria-live="polite">
          <span className="ws-muted">{monthLabel(active.date)} · patrimoine hors voyage</span>
          <strong>{projectionMoney(active.patrimonyExcludingTravel)}</strong>
          <span className="ws-muted">
            {projectionMoney(active.patrimonyAfterTaxExcludingTravel)} après fiscalité
            {showTravel ? " · " + projectionMoney(active.travel) + " voyage" : ""}
          </span>
        </div>
        <button type="button" className="icon" aria-label="Période suivante" disabled={index >= data.length - 1}
          onClick={() => setSelection(Math.min(data.length - 1, index + 1))}><ChevronRight size={19}/></button>
      </div>
      <div className="month-balance-chart-plot" role="slider" tabIndex={0}
        aria-label="Parcourir la projection" aria-valuemin={0} aria-valuemax={data.length - 1}
        aria-valuenow={index} aria-valuetext={monthLabel(active.date)}
        onKeyDown={keyboard} onTouchStart={touch} onTouchMove={touch}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
            onMouseMove={move} onClick={move}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.5}/>
            <XAxis dataKey="date" ticks={ticks} tickFormatter={(v) => String(v).slice(0, 4)}
              tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }}/>
            <YAxis width={52} tickFormatter={(n) => Math.round(Number(n) / 100000) + " k€"}
              tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }}/>
            <Tooltip content={() => null} isAnimationActive={false}/>
            <Line type="monotone" dataKey="patrimonyExcludingTravel" stroke="var(--action, var(--accent-deep))" strokeWidth={3.2}
              dot={false} activeDot={false} isAnimationActive={false}/>
            {showTravel && <Line type="monotone" dataKey="travel" stroke="#8f75e9" strokeWidth={2.2}
              strokeDasharray="5 5" dot={false} activeDot={false} isAnimationActive={false}/>}
            <ReferenceDot x={active.date} y={active.patrimonyExcludingTravel} r={5} fill="var(--surface)"
              stroke="var(--action, var(--accent-deep))" strokeWidth={2.5}/>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
