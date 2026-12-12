"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Partner Program charts (recharts). Loaded lazily through LazyCharts so
// the library only ships on pages that draw a chart.
//
// Palette (validated with the dataviz checker, light + dark):
//   series 1  var(--primary)          indigo
//   series 2  var(--coral) / #ef6a43  coral (dark step re-picked to stay in band)
// Two-series charts carry a legend; single-series charts don't. One y-axis
// only. Every chart has a hover tooltip and a screen-reader table.

const AXIS = { fill: "var(--muted-foreground)", fontSize: 12 };
const WRAP = "[--series-1:var(--primary)] [--series-2:var(--coral)] dark:[--series-2:#ef6a43]";

export interface SeriesDef {
  key: string;
  label: string;
}

const fmt = (v: number, money: boolean) => (money ? `₹${Math.round(v).toLocaleString("en-IN")}` : v.toLocaleString("en-IN"));
const compactTick = (money: boolean) => (v: number) => (money ? "₹" : "") + new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(v);

function TooltipBox({ active, payload, label, series, money }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string; series: SeriesDef[]; money: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-popover px-3 py-2 text-[12px] shadow-lg ring-1 ring-border">
      <p className="font-medium text-muted-foreground">{label}</p>
      {series.map((s, i) => {
        const p = payload.find((x) => x.dataKey === s.key);
        return (
          <p key={s.key} className="mt-0.5 flex items-center gap-2 text-foreground">
            {series.length > 1 && <span className="h-2 w-2 rounded-full" style={{ background: `var(--series-${i + 1})` }} aria-hidden />}
            <span className="text-muted-foreground">{s.label}</span>
            <span className="ml-auto font-heading font-bold tabular-nums">{fmt(p?.value ?? 0, money)}</span>
          </p>
        );
      })}
    </div>
  );
}

function Legend({ series }: { series: SeriesDef[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
      {series.map((s, i) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: `var(--series-${i + 1})` }} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function SrTable({ caption, data, series, money }: { caption: string; data: Record<string, string | number>[]; series: SeriesDef[]; money: boolean }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Month</th>
          {series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {data.map((d) => (
          <tr key={String(d.label)}>
            <th scope="row">{d.label}</th>
            {series.map((s) => <td key={s.key}>{fmt(Number(d[s.key]) || 0, money)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Change over time. First series is a soft area, the second a line on the same axis. */
export function TrendChart({ data, series, money = false, caption, height = 260 }: { data: Record<string, string | number>[]; series: SeriesDef[]; money?: boolean; caption: string; height?: number }) {
  const gradientId = `pc-fill-${series[0].key}`;
  return (
    <div className={WRAP}>
      <Legend series={series} />
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.24} />
                <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={52} tickFormatter={compactTick(money)} />
            <Tooltip content={<TooltipBox series={series} money={money} />} cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3", strokeWidth: 1 }} />
            <Area type="monotone" dataKey={series[0].key} stroke="var(--series-1)" strokeWidth={2} fill={`url(#${gradientId})`} dot={false} activeDot={{ r: 5, fill: "var(--series-1)", stroke: "var(--card)", strokeWidth: 2 }} />
            {series[1] && (
              <Line type="monotone" dataKey={series[1].key} stroke="var(--series-2)" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: "var(--series-2)", stroke: "var(--card)", strokeWidth: 2 }} />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption={caption} data={data} series={series} money={money} />
    </div>
  );
}

/** Counts per month, grouped bars (one or two series). */
export function MonthlyBars({ data, series, caption, height = 260 }: { data: Record<string, string | number>[]; series: SeriesDef[]; caption: string; height?: number }) {
  return (
    <div className={WRAP}>
      <Legend series={series} />
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
            <Tooltip content={<TooltipBox series={series} money={false} />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} />
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} fill={`var(--series-${i + 1})`} radius={[4, 4, 0, 0]} maxBarSize={22} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption={caption} data={data} series={series} money={false} />
    </div>
  );
}
