"use client";

import { useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Searchable checklist for picking several items (campaign partners and
// promo codes). Selected items show as removable chips above the list.

export interface PickOption {
  id: string;
  label: string;
  hint?: string;
}

export function MultiPicker({
  options, selected, onChange, placeholder, emptyText, onSearch, loading,
}: {
  options: PickOption[];
  selected: PickOption[];
  onChange: (next: PickOption[]) => void;
  placeholder: string;
  emptyText: string;
  /** Server-side search (codes). Without it the options are filtered locally. */
  onSearch?: (q: string) => void;
  loading?: boolean;
}) {
  const [q, setQ] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIds = new Set(selected.map((s) => s.id));
  const shown = onSearch ? options : options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (o: PickOption) => onChange(selectedIds.has(o.id) ? selected.filter((s) => s.id !== o.id) : [...selected, o]);

  return (
    <div className="rounded-xl ring-1 ring-border">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-border/60 p-2">
          {selected.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 rounded-lg bg-primary/10 py-0.5 pr-1 pl-2 text-[12px] font-semibold text-primary">
              {s.label}
              <button type="button" onClick={() => toggle(s)} className="rounded p-0.5 hover:bg-primary/15" aria-label={`Remove ${s.label}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative border-b border-border/60">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            const next = e.target.value.trim();
            if (timer.current) clearTimeout(timer.current);
            if (onSearch) timer.current = setTimeout(() => onSearch(next), 300);
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-10 rounded-none border-0 pl-9 shadow-none focus-visible:ring-0"
        />
      </div>
      <ul className="max-h-44 overflow-y-auto p-1" role="listbox" aria-multiselectable>
        {loading && shown.length === 0 ? (
          <li className="px-3 py-3 text-[12.5px] text-muted-foreground">Loading…</li>
        ) : shown.length === 0 ? (
          <li className="px-3 py-3 text-[12.5px] text-muted-foreground">{emptyText}</li>
        ) : (
          shown.map((o) => {
            const on = selectedIds.has(o.id);
            return (
              <li key={o.id}>
                <button type="button" role="option" aria-selected={on} onClick={() => toggle(o)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-muted/70">
                  <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded border", on ? "border-primary bg-primary text-white" : "border-border")}>{on && <Check className="h-3 w-3" />}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{o.label}</span>
                  {o.hint && <span className="truncate text-[11.5px] text-muted-foreground">{o.hint}</span>}
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
