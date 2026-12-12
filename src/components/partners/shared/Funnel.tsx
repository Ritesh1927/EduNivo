import { ArrowDown } from "lucide-react";

// Conversion funnel as labelled horizontal bars (one hue: it shows
// magnitude), each with the step-to-step conversion rate. Plain HTML, so
// every value is readable text and no chart library is needed.

export function Funnel({ stages }: { stages: { stage: string; value: number }[] }) {
  const max = Math.max(1, ...stages.map((s) => s.value));
  return (
    <ol className="space-y-1.5">
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1].value : null;
        const rate = prev ? Math.round((s.value / prev) * 1000) / 10 : null;
        return (
          <li key={s.stage}>
            {i > 0 && (
              <p className="flex items-center gap-1.5 py-0.5 pl-1 text-[11.5px] text-muted-foreground">
                <ArrowDown className="h-3 w-3" aria-hidden />
                {rate === null ? "—" : rate > 100 ? "Includes direct promo-code sign-ups" : `${rate}% converted`}
              </p>
            )}
            <div className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-[12.5px] font-medium text-foreground sm:w-32">{s.stage}</span>
              <div className="h-7 flex-1 overflow-hidden rounded-lg bg-muted/70">
                <div className="h-full rounded-lg bg-primary transition-[width] duration-500" style={{ width: `${Math.max(s.value > 0 ? 2 : 0, (s.value / max) * 100)}%`, opacity: 1 - i * 0.12 }} />
              </div>
              <span className="w-14 shrink-0 text-right font-heading text-[14px] font-bold text-foreground tabular-nums">{s.value.toLocaleString("en-IN")}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
