import {
  ResponsiveContainer,
  LineChart,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

import {
  money,
  monthLabel,
} from "./engine";


type PersonalPoint = {
  name: string;
  balance: number;
};


type ProjectionPoint = {
  date: string;
  current: number;
  wealth: number;
  wealthNet: number;
  travel: number;
};


type PiePoint = {
  name: string;
  value: number;
};


type AnalysisCategory = {
  id: string;
  name: string;
};


type AnalysisPoint =
  Record<
    string,
    string | number
  >;


type Props =
  | {
      kind: "personal";
      data: PersonalPoint[];
    }
  | {
      kind: "projection";
      data: ProjectionPoint[];
    }
  | {
      kind: "pie";
      data: PiePoint[];
      palette: string[];
    }
  | {
      kind: "analysis";
      data: AnalysisPoint[];
      cats: AnalysisCategory[];
      analysisCats:
        | string[]
        | null;
      palette: string[];
    }
  | {
      kind: "flows";
      data: { name: string; label: string; income: number; spent: number; savings: number }[];
    }
  | {
      kind: "financial-trend";
      data: AnalysisPoint[];
      series: { id: string; name: string; color: string }[];
      percent: boolean;
    };


export default function Charts(
  props: Props,
) {

  if (
    props.kind ===
    "personal"
  ) {

    return (
      <ResponsiveContainer
        width="100%"
        height="100%"
      >
        <LineChart
          data={props.data}
        >
          <CartesianGrid
            vertical={false}
          />

          <XAxis
            dataKey="name"
            tick={{
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />

          <YAxis
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            tickFormatter={(v) =>
              Math.round(
                Number(v) / 100,
              ) + " €"
            }
            width={70}
          />

          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--ink)" }}
            labelStyle={{ color: "var(--ink)", fontWeight: 700 }}
            itemStyle={{ color: "var(--ink)" }}
            formatter={(v) =>
              money(Number(v))
            }
          />

          <Line
            type="monotone"
            dataKey="balance"
            name="Solde projeté"
            strokeWidth={3}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    );

  }


  if (
    props.kind ===
    "projection"
  ) {

    const data =
      props.data.map(
        (p) => ({
          ...p,

          patrimoineTotal:
            p.current +
            p.wealth,

          patrimoineNet:
            p.current +
            p.wealthNet,
        }),
      );

    return (
      <ResponsiveContainer
        width="100%"
        height="100%"
      >
        <LineChart
          data={data}
          margin={{
            left: 0,
            right: 12,
            top: 20,
            bottom: 10,
          }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
          />

          <XAxis
            dataKey="date"
            tickFormatter={(d) =>
              String(d).slice(
                0,
                4,
              )
            }
            tick={{
              fill: "var(--muted)",
              fontSize: 12,
            }}
          />

          <YAxis
            tickFormatter={(n) =>
              (
                Number(n) /
                100000
              ).toFixed(0) +
              " k€"
            }
            width={60}
            tick={{
              fill: "var(--muted)",
              fontSize: 12,
            }}
          />

          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--ink)" }}
            labelStyle={{ color: "var(--ink)", fontWeight: 700 }}
            itemStyle={{ color: "var(--ink)" }}
            formatter={(v) => {

              const value =
                Number(v);

              if (
                window.matchMedia(
                  "(max-width: 560px)",
                ).matches
              ) {

                return (
                  new Intl.NumberFormat(
                    "fr-FR",
                    {
                      maximumFractionDigits: 0,
                    },
                  ).format(
                    value /
                      100000,
                  ) + " k€"
                );

              }

              return money(
                value,
              );

            }}
            labelFormatter={(d) =>
              monthLabel(
                String(d),
              )
            }
          />

          <Legend />

          <Line
            name="Patrimoine total"
            dataKey="patrimoineTotal"
            stroke="var(--chart)"
            strokeWidth={3}
            dot={false}
          />

          <Line
            name="Patrimoine après fiscalité"
            dataKey="patrimoineNet"
            stroke="#8d98a8"
            strokeWidth={2}
            strokeDasharray="7 6"
            dot={false}
          />

          <Line
            name="Voyages"
            dataKey="travel"
            stroke="#76aa9e"
            strokeWidth={3}
            dot={false}
          />

        </LineChart>
      </ResponsiveContainer>
    );

  }


  if (
    props.kind ===
    "pie"
  ) {

    return (
      <ResponsiveContainer
        width="100%"
        height="100%"
      >
        <PieChart>
          <defs>
            {props.data.map((_, i) => {
              const color = props.palette[i % props.palette.length];
              return <linearGradient key={i} id={`wimm-glass-slice-${i}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.77}/>
                <stop offset="48%" stopColor={color} stopOpacity={0.98}/>
                <stop offset="100%" stopColor={color} stopOpacity={0.84}/>
              </linearGradient>;
            })}
          </defs>
          <Pie
            data={props.data}
            dataKey="value"
            nameKey="name"
            innerRadius="57%"
            outerRadius="84%"
            paddingAngle={2.2}
            cornerRadius={5}
            stroke="var(--surface)"
            strokeWidth={3}
          >
            {props.data.map(
              (_, i) => (
                <Cell
                  key={i}
                  fill={`url(#wimm-glass-slice-${i})`}
                />
              ),
            )}
          </Pie>

          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--ink)" }}
            labelStyle={{ color: "var(--ink)", fontWeight: 700 }}
            itemStyle={{ color: "var(--ink)" }}
            formatter={(v) =>
              money(Number(v))
            }
          />
        </PieChart>
      </ResponsiveContainer>
    );

  }


  if (props.kind === "flows") {
    const many = props.data.length > 6;
    const short = (m: string) => {
      const name = new Date(m + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "short" });
      return many ? name.slice(0, 1).toUpperCase() : name;
    };
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={props.data} margin={{ top: 10, right: 4, left: 0, bottom: 4 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="name" tick={{ fill: "var(--muted)", fontSize: 11 }} tickLine={false} axisLine={false}
            tickFormatter={(value) => short(String(value))} interval={0} />
          <YAxis width={44} tick={{ fill: "var(--muted)", fontSize: 11 }} tickLine={false} axisLine={false}
            tickFormatter={(value) => Math.abs(Number(value)) >= 100000 ? Math.round(Number(value) / 100000) + " k" : Math.round(Number(value) / 100) + " €"} />
          <Tooltip cursor={{ fill: "color-mix(in srgb, var(--border) 45%, transparent)" }}
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--ink)" }}
            labelStyle={{ color: "var(--ink)", fontWeight: 700 }}
            labelFormatter={(value) => monthLabel(String(value))}
            formatter={(value, name) => [money(Number(value)), String(name)]} />
          <Bar dataKey="income" name="Revenus" fill="var(--ws-positive)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="spent" name="Dépenses" fill="var(--ws-negative)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="savings" name="Épargne" fill="var(--action, var(--accent-deep))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (props.kind === "financial-trend") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={props.data} margin={{ top: 14, right: 14, left: 2, bottom: 10 }}>
          <defs><linearGradient id="wimm-spending-glass-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9473e8" stopOpacity={0.23}/>
            <stop offset="68%" stopColor="#bba8ff" stopOpacity={0.08}/>
            <stop offset="100%" stopColor="#bba8ff" stopOpacity={0}/>
          </linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 11 }}
            minTickGap={22} interval="preserveStartEnd"
            tickFormatter={(value) => {
              const text = String(value);
              return text.includes(" – ") ? text.split(" ").slice(0, 2).join(" ") : text;
            }} />
          <YAxis width={66} tick={{ fill: "var(--muted)", fontSize: 11 }}
            tickFormatter={(value) => props.percent ? Math.round(Number(value)) + " %" :
              Math.round(Number(value) / 100) + " €"} />
          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--ink)" }}
            labelStyle={{ color: "var(--ink)", fontWeight: 700 }}
            itemStyle={{ color: "var(--ink)" }}
            formatter={(value, name) => [
              props.percent ? (Number(value) > 0 ? "+" : "") + Number(value).toLocaleString("fr-FR") + " %" :
                money(Number(value)),
              String(name),
            ]}
          />
          {props.series.some(series => series.id === "__total") && <Area type="monotone" dataKey="__total" stroke="none" fill="url(#wimm-spending-glass-area)" fillOpacity={1} activeDot={false} isAnimationActive={false} legendType="none"/>}
          {props.series.map(series => (
            <Line key={series.id} dataKey={series.id} name={series.name}
              stroke={series.id === "__total" ? "#7953d6" : series.color} strokeWidth={series.id === "__total" ? 3.5 : 2.5}
              type="monotone" dot={props.data.length <= 8 ? { r: 2.5 } : false}
              activeDot={{ r: 4 }} isAnimationActive={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
    >
      <LineChart
        data={props.data}
        margin={{ top: 12, right: 12, left: 0, bottom: 8 }}
      >
        <CartesianGrid
          vertical={false}
          stroke="var(--border)"
        />

        <XAxis
          dataKey="name"
          tickFormatter={(value) => new Date(String(value) + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "short", year: "2-digit" })}
          minTickGap={28}
          interval="preserveStartEnd"
          tick={{
              fill: "var(--muted)",
            fontSize: 11,
          }}
        />

        <YAxis
          tickFormatter={(v) =>
            Math.round(
              Number(v) /
                100,
            ) + " €"
          }
          width={65}
          tick={{
              fill: "var(--muted)",
            fontSize: 12,
          }}
        />

        <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--ink)" }}
            labelStyle={{ color: "var(--ink)", fontWeight: 700 }}
            itemStyle={{ color: "var(--ink)" }}
          isAnimationActive={false}
          position={{ x: 54, y: 0 }}
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            const entries = payload.filter(p => Number(p.value) > 0).sort((a,b) => Number(b.value) - Number(a.value));
            return <div className="spending-analysis-tooltip"><strong>{monthLabel(String(label))}</strong>{entries.length ? entries.slice(0,3).map(entry => <div key={String(entry.dataKey)}><span><i style={{background: entry.color}}/>{String(entry.name)}</span><b>{money(Number(entry.value))}</b></div>) : <p>Aucune dépense</p>}{entries.length > 3 && <div><span>{entries.length - 3} autres catégories</span><b>{money(entries.slice(3).reduce((sum,p) => sum + Number(p.value),0))}</b></div>}</div>;
          }}
        />

        {props.cats
          .filter(
            (c) =>
              props.analysisCats ===
                null ||
              props.analysisCats.includes(
                c.id,
              ),
          )
          .map((c) => (

            <Line
              key={c.id}
              name={c.name}
              dataKey={c.id}
              stroke={
                props.palette[
                  props.cats.findIndex(
                    (x) =>
                      x.id ===
                      c.id,
                  ) %
                    props.palette
                      .length
                ]
              }
              type="linear"
              strokeWidth={2.5}
              dot={props.data.length <= 12 ? { r: 2 } : false}
              activeDot={{ r: 4 }}
              isAnimationActive={props.data.length <= 24}
            />

          ))}

      </LineChart>
    </ResponsiveContainer>
  );

}
