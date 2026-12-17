"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Subscription revenue chart (recharts), loaded lazily via LazyCharts.
// Same validated two-series palette as the rest of the console:
//   series 1 var(--primary) (subscriptions), series 2 var(--coral) (add-ons).
// Stacked bars on one axis, 2px surface gap between segments, legend +
// hover tooltip + a screen-reader table.

const AXIS = { fill: "var(--muted-foreground)", fontSize: 12 };
const WRAP = "[--series-1:var(--primary)] [--series-2:var(--coral)] dark:[--series-2:#ef6a43]";
const money = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const compact = (v: number) => `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(v)}`;

export interface RevenuePoint {
  label: string;
  subscriptions: number;
  addons: number;
  total: number;
}

const SERIES = [
  { key: "subscriptions", label: "Subscriptions" },
  { key: "addons", label: "Add-ons" },
] as const;

function Tip({ active, payload, label }: { active?: boolean; payload?: { payload: RevenuePoint }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl bg-popover px-3 py-2 text-[12px] shadow-lg ring-1 ring-border">
      <p className="font-medium text-muted-foreground">{label}</p>
      {SERIES.map((s, i) => (
        <p key={s.key} className="mt-0.5 flex items-center gap-2 text-foreground">
          <span className="h-2 w-2 rounded-full" style={{ background: `var(--series-${i + 1})` }} aria-hidden />
          <span className="text-muted-foreground">{s.label}</span>
          <span className="ml-auto pl-3 font-heading font-bold tabular-nums">{money(p[s.key])}</span>
        </p>
      ))}
      <p className="mt-1 flex justify-between border-t border-border pt-1 font-semibold text-foreground">
        <span>Total</span>
        <span className="tabular-nums">{money(p.total)}</span>
      </p>
    </div>
  );
}

export function RevenueBars({ data, caption, height = 260 }: { data: RevenuePoint[]; caption: string; height?: number }) {
  return (
    <div className={WRAP}>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
        {SERIES.map((s, i) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: `var(--series-${i + 1})` }} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={10} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={54} tickFormatter={compact} />
            <Tooltip content={<Tip />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} />
            <Bar dataKey="subscriptions" stackId="r" fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} maxBarSize={30} />
            <Bar dataKey="addons" stackId="r" fill="var(--series-2)" stroke="var(--card)" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={30} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Subscriptions</th>
            <th scope="col">Add-ons</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{money(d.subscriptions)}</td>
              <td>{money(d.addons)}</td>
              <td>{money(d.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
