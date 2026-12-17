"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";

export interface PickedSchool {
  schoolId: string;
  schoolName: string;
  schoolCode?: string;
  email?: string;
}

// Search-as-you-type school picker over /tenants (every school admin account).
export function SchoolPicker({ id, value, onChange, invalid }: { id?: string; value: PickedSchool | null; onChange: (s: PickedSchool | null) => void; invalid?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PickedSchool[]>([]);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setLoading(true);
      saRequest<{ data: PickedSchool[] }>(`/superadmin/subscriptions/tenants?limit=8&q=${encodeURIComponent(q)}`)
        .then((r) => !cancelled && setRows(r.data))
        .catch(() => !cancelled && setRows([]))
        .finally(() => !cancelled && setLoading(false));
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (value) {
    return (
      <div className="flex h-10 items-center gap-2 rounded-xl bg-muted/50 px-3 ring-1 ring-border">
        <Building2 className="h-4 w-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">
          {value.schoolName} {value.schoolCode && <span className="font-mono text-[12px] text-muted-foreground">· {value.schoolCode}</span>}
        </span>
        <button type="button" onClick={() => onChange(null)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Change school">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id={id}
        value={q}
        aria-invalid={invalid}
        aria-expanded={open}
        aria-autocomplete="list"
        role="combobox"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        placeholder="Search by school name, code or email"
        className="h-10 rounded-xl pl-9"
      />
      {open && (
        <ul role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl bg-popover p-1 shadow-lg ring-1 ring-border">
          {loading && rows.length === 0 ? (
            <li className="flex items-center gap-2 px-3 py-3 text-[13px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Searching…</li>
          ) : rows.length === 0 ? (
            <li className="px-3 py-3 text-[13px] text-muted-foreground">No schools found.</li>
          ) : (
            rows.map((r) => (
              <li key={r.schoolId} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => {
                    onChange({ schoolId: r.schoolId, schoolName: r.schoolName, schoolCode: r.schoolCode, email: r.email });
                    setOpen(false);
                    setQ("");
                  }}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted")}
                >
                  <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{r.schoolName}</span>
                    <span className="block truncate text-[11.5px] text-muted-foreground">{[r.schoolCode, r.email].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Check className="h-4 w-4 opacity-0" aria-hidden />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
