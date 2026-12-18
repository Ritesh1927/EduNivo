"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { Field } from "./IssueDialog";
import { libApi, fmtINR, type LibraryCaps, type LibrarySettings } from "./shared";

const FIELDS: { key: keyof LibrarySettings; label: string; hint: string; min: number; step?: number }[] = [
  { key: "loanDays", label: "Loan period (days)", hint: "Default due date when a book is issued or renewed.", min: 1 },
  { key: "maxBooksStudent", label: "Max books — students", hint: "How many a student can have out at once.", min: 1 },
  { key: "maxBooksStaff", label: "Max books — staff", hint: "Teaching and non-teaching staff.", min: 1 },
  { key: "maxBooksMember", label: "Max books — outside members", hint: "People who aren't students or staff here.", min: 1 },
  { key: "maxRenewals", label: "Renewals allowed per loan", hint: "0 turns renewing off.", min: 0 },
  { key: "finePerDay", label: "Late fine per day (₹)", hint: "0 = no late fines. Counted for each day past the due date.", min: 0, step: 0.5 },
];

export function RulesTab({ caps, settings, onSaved }: { caps: LibraryCaps; settings: LibrarySettings; onSaved: () => void }) {
  const { user } = useAuth();
  const [form, setForm] = useState<Record<keyof LibrarySettings, string>>(
    Object.fromEntries(FIELDS.map((f) => [f.key, String(settings[f.key])])) as Record<keyof LibrarySettings, string>,
  );
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const body = Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key])]));
    if (Object.values(body).some((v) => !Number.isFinite(v))) {
      toast.error("Every rule needs a number.");
      return;
    }
    setSaving(true);
    try {
      await libApi("/settings", { method: "PATCH", body });
      toast.success("Library rules saved.");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <Card>
        <CardContent className="space-y-5 p-6">
          <div>
            <h2 className="text-base font-semibold text-foreground">Lending rules</h2>
            <p className="text-sm text-muted-foreground">
              {caps.rules ? "Changes apply to new issues and renewals from now on." : "Only people allowed to change library rules can edit these."}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <Field label={f.label}>
                  <Input
                    type="number"
                    min={f.min}
                    step={f.step || 1}
                    value={form[f.key]}
                    disabled={!caps.rules}
                    onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  />
                </Field>
                <p className="mt-1 text-[11px] text-muted-foreground">{f.hint}</p>
              </div>
            ))}
          </div>
          {caps.rules && (
            <div className="flex justify-end border-t border-border pt-4">
              <Button onClick={save} disabled={saving} className="gap-1.5 bg-gradient-to-r from-primary to-accent border-0 text-white">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save rules
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-6 text-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground"><ShieldCheck className="h-4 w-4 text-primary" /> Who runs the library</h2>
          <p className="text-muted-foreground">Library access is given from <strong className="text-foreground">Roles &amp; Permissions</strong>:</p>
          <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
            <li><strong className="text-foreground">Non-teaching staff</strong> (e.g. a Librarian or Library Assistant role) — the <em>Library</em> section: Open, Create, Edit, Delete, plus <em>Issue &amp; return books</em>, <em>Collect &amp; waive fines</em> and <em>Change library rules</em>.</li>
            <li><strong className="text-foreground">Teachers</strong> — a Power Role&apos;s <em>Library</em> powers. These don&apos;t depend on class stages.</li>
          </ul>
          <p className="text-muted-foreground">Late fines: {settings.finePerDay > 0 ? `${fmtINR(settings.finePerDay)} per day` : "off"}.</p>
          {user?.role === "schooladmin" && (
            <Link href="/dashboard/roles-permissions" className="inline-block font-medium text-primary hover:underline">Open Roles &amp; Permissions →</Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
