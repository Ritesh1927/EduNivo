"use client";

import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtNumber } from "@/components/super-admin/visitors/format";

// Visits over time for the Visitors page: one series in the brand hue (the
// panel's metric switch picks which), a solid hairline grid, a crosshair
// tooltip, the peak labelled, and a visually hidden table with every value
// for screen readers.

export interface TrafficPoint {
  key: string;
  visits: number;
  visitors: number;
  pageViews: number;
}
export type TrafficMetric = "visits" | "visitors" | "pageViews";

const UNITS: Record<TrafficMetric, [string, string]> = {
  visits: ["visit", "visits"],
  visitors: ["visitor", "visitors"],
  pageViews: ["page view", "page views"],
};

const AXIS = { fill: "var(--muted-foreground)", fontSize: 12 };
const IST = "Asia/Kolkata";

const hourLabel = (h: number) => (h === 0 ? "12 am" : h < 12 ? `${h} am` : h === 12 ? "12 pm" : `${h - 12} pm`);

function pointLabel(key: string, hourly: boolean, long: boolean): string {
  if (hourly) {
    const h = Number(key);
    return long ? `${hourLabel(h)} – ${hourLabel((h + 1) % 24)}` : hourLabel(h);
  }
  const d = new Date(`${key}T00:00:00+05:30`);
  return d.toLocaleDateString("en-IN", long ? { weekday: "short", day: "numeric", month: "short", timeZone: IST } : { day: "numeric", month: "short", timeZone: IST });
}

// In full below 10,000; compact on an axis that reaches it.
const tick = (v: number) => (v >= 10_000 ? `${Math.round(v / 1000)}K` : fmtNumber(v));

interface Row {
  label: string;
  full: string;
  value: number;
}

function TrafficTooltip({ active, payload, unit }: { active?: boolean; payload?: readonly { payload?: Row }[]; unit: [string, string] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-xl bg-popover px-3 py-2 text-[12px] shadow-lg ring-1 ring-border">
      <p className="font-heading text-[15px] font-bold text-foreground tabular-nums">
        {fmtNumber(row.value)} <span className="text-[12px] font-medium text-muted-foreground">{row.value === 1 ? unit[0] : unit[1]}</span>
      </p>
      <p className="mt-0.5 font-medium text-muted-foreground">{row.full}</p>
    </div>
  );
}

export function TrafficChart({ data, metric, hourly }: { data: TrafficPoint[]; metric: TrafficMetric; hourly: boolean }) {
  const rows: Row[] = data.map((d) => ({ label: pointLabel(d.key, hourly, false), full: pointLabel(d.key, hourly, true), value: d[metric] }));
  const peak = rows.reduce<Row | null>((best, r) => (r.value > (best?.value ?? 0) ? r : best), null);
  const unit = UNITS[metric];

  return (
    <>
      <div className="h-72" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 26, right: 14, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="sa-traffic-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.16} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={46} tickFormatter={tick} />
            <Tooltip content={<TrafficTooltip unit={unit} />} cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--primary)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="url(#sa-traffic-fill)"
              dot={false}
              activeDot={{ r: 5, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
            />
            {peak && (
              <ReferenceDot
                x={peak.label}
                y={peak.value}
                r={4}
                fill="var(--primary)"
                stroke="var(--card)"
                strokeWidth={2}
                label={{ value: fmtNumber(peak.value), position: "top", offset: 8, fill: "var(--foreground)", fontSize: 12, fontWeight: 600 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{`${unit[1][0].toUpperCase()}${unit[1].slice(1)} ${hourly ? "per hour today" : "per day"}`}</caption>
        <thead>
          <tr>
            <th scope="col">{hourly ? "Hour" : "Day"}</th>
            <th scope="col">{unit[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.full}>
              <th scope="row">{r.full}</th>
              <td>{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
