"use client";

import { useState, type FormEvent } from "react";
import { Link2, Loader2, Plus, Puzzle, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { FEATURE_KEY_RE, MODULE_ROUTES, apiPathProblem, pagePathProblem, type CategoryRecord } from "@/lib/subscriptions/options";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { FormBlock, FormField, Segmented, fieldClass } from "@/components/partners/admin/forms";
import { FEATURE_ICON_NAMES, FeatureIcon } from "@/components/subscriptions/shared/icons";
import type { FeatureRecord } from "@/components/subscriptions/shared/types";

type Form = {
  key: string;
  name: string;
  description: string;
  highlights: string;
  category: string;
  icon: string;
  defaultPrice: string;
  monthlyPrice: string;
  yearlyPrice: string;
  status: string;
  visibility: "public" | "private";
  dependencies: string[];
  pagePaths: string[];
  apiPaths: string[];
  isCore: boolean;
  sortOrder: string;
};

function toForm(f: FeatureRecord | null, defaultCategory: string): Form {
  return {
    key: f?.key ?? "",
    name: f?.name ?? "",
    description: f?.description ?? "",
    highlights: (f?.highlights ?? []).join("\n"),
    category: f?.category ?? defaultCategory,
    icon: f?.icon ?? "Sparkles",
    defaultPrice: String(f?.defaultPrice ?? 0),
    monthlyPrice: f ? String(f.monthlyPrice) : "",
    yearlyPrice: f ? String(f.yearlyPrice) : "",
    status: f?.status ?? "active",
    visibility: f?.visibility ?? "public",
    dependencies: f?.dependencies ?? [],
    pagePaths: f?.pagePaths ?? [],
    apiPaths: f?.apiPaths ?? [],
    isCore: f?.isCore ?? false,
    sortOrder: String(f?.sortOrder ?? 0),
  };
}

const keyFrom = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1").slice(0, 40);

export function FeatureDialog({
  open,
  feature,
  catalog,
  categories,
  defaultCategory,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  feature: FeatureRecord | null;
  catalog: FeatureRecord[];
  categories: CategoryRecord[];
  defaultCategory?: string;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Form>(() => toForm(feature, defaultCategory || categories[0]?.key || "operations"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [keyTouched, setKeyTouched] = useState(false);
  const isEdit = !!feature;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!isEdit && !FEATURE_KEY_RE.test(form.key)) e.key = "Lowercase letters, numbers and underscores, starting with a letter.";
    if (!isEdit && catalog.some((c) => c.key === form.key)) e.key = "This key is already used.";
    if (form.name.trim().length < 2) e.name = "Enter a feature name.";
    if (!categories.some((c) => c.key === form.category)) e.category = "Choose a category.";
    for (const k of ["monthlyPrice", "yearlyPrice", "defaultPrice"] as const) {
      const n = Number(form[k]);
      if (form[k] === "" || Number.isNaN(n) || n < 0) e[k] = "Enter 0 or more.";
    }
    if (!e.monthlyPrice && !e.yearlyPrice && Number(form.yearlyPrice) > Number(form.monthlyPrice) * 12 && Number(form.monthlyPrice) > 0) e.yearlyPrice = "Yearly is higher than 12 × monthly.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    const body = {
      ...(isEdit ? {} : { key: form.key }),
      name: form.name.trim(),
      description: form.description.trim(),
      highlights: form.highlights.split("\n").map((h) => h.trim()).filter(Boolean).slice(0, 8),
      category: form.category,
      icon: form.icon,
      defaultPrice: Number(form.defaultPrice),
      monthlyPrice: Number(form.monthlyPrice),
      yearlyPrice: Number(form.yearlyPrice),
      status: form.status,
      visibility: form.visibility,
      dependencies: form.dependencies,
      pagePaths: form.pagePaths,
      apiPaths: form.apiPaths,
      isCore: form.isCore,
      sortOrder: Number(form.sortOrder) || 0,
    };
    try {
      const res = await saRequest(isEdit ? `/superadmin/subscriptions/features/${feature!._id}` : "/superadmin/subscriptions/features", { method: isEdit ? "PATCH" : "POST", body });
      toast.success(res.message || "Saved.");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const toggle = (k: "dependencies", v: string) => set(k, form[k].includes(v) ? form[k].filter((x) => x !== v) : [...form[k], v]);
  const presetOn = (k: string) => MODULE_ROUTES[k].paths.every((p) => form.pagePaths.includes(p)) && MODULE_ROUTES[k].apis.every((p) => form.apiPaths.includes(p));
  const togglePreset = (k: string) => {
    const m = MODULE_ROUTES[k];
    const on = presetOn(k);
    setForm((f) => ({
      ...f,
      pagePaths: on ? f.pagePaths.filter((p) => !m.paths.includes(p)) : [...new Set([...f.pagePaths, ...m.paths])],
      apiPaths: on ? f.apiPaths.filter((p) => !m.apis.includes(p)) : [...new Set([...f.apiPaths, ...m.apis])],
    }));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[760px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <FeatureIcon name={form.icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="font-heading text-[18px] font-bold tracking-tight">{isEdit ? `Edit ${feature!.name}` : "Add a feature"}</DialogTitle>
            <DialogDescription className="text-[13px]">Catalog features are the building blocks of packages and add-ons.</DialogDescription>
          </div>
        </header>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            <FormBlock icon={Puzzle} title="Details" description="What schools see in the store and plan pages.">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Feature name" htmlFor="ft-name" error={errors.name}>
                  <Input
                    id="ft-name"
                    value={form.name}
                    aria-invalid={!!errors.name}
                    onChange={(e) => {
                      set("name", e.target.value);
                      if (!isEdit && !keyTouched) set("key", keyFrom(e.target.value));
                    }}
                    className={fieldClass}
                    maxLength={60}
                  />
                </FormField>
                <FormField label="Key" htmlFor="ft-key" error={errors.key} hint={isEdit ? "The key can't change once created." : "Used in packages and licenses."}>
                  <Input
                    id="ft-key"
                    value={form.key}
                    disabled={isEdit}
                    aria-invalid={!!errors.key}
                    onChange={(e) => {
                      setKeyTouched(true);
                      set("key", e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 40));
                    }}
                    className={cn(fieldClass, "font-mono")}
                  />
                </FormField>
                <FormField label="Description" htmlFor="ft-desc" className="sm:col-span-2">
                  <Textarea id="ft-desc" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} rows={2} className="rounded-xl" />
                </FormField>
                <FormField label="Highlights (one per line)" htmlFor="ft-hl" hint="Shown under “Learn more”. Up to 8." className="sm:col-span-2">
                  <Textarea id="ft-hl" value={form.highlights} onChange={(e) => set("highlights", e.target.value)} rows={3} className="rounded-xl" />
                </FormField>
                <FormField label="Category" htmlFor="ft-cat" error={errors.category}>
                  <Select value={form.category} onValueChange={(v) => v && set("category", v)}>
                    <SelectTrigger id="ft-cat" className={cn(fieldClass, "w-full")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => <SelectItem key={c.key} value={c.key}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Status" htmlFor="ft-status">
                  <Select value={form.status} onValueChange={(v) => v && set("status", v)}>
                    <SelectTrigger id="ft-status" className={cn(fieldClass, "w-full")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="coming_soon">Coming soon</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
              <fieldset className="mt-4">
                <legend className="mb-2 text-[12.5px] font-semibold text-foreground/85">Icon</legend>
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_ICON_NAMES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={n}
                      aria-pressed={form.icon === n}
                      onClick={() => set("icon", n)}
                      className={cn("flex h-9 w-9 items-center justify-center rounded-lg ring-1 transition-colors", form.icon === n ? "bg-primary text-white ring-primary" : "text-muted-foreground ring-border hover:bg-muted")}
                    >
                      <FeatureIcon name={n} />
                    </button>
                  ))}
                </div>
              </fieldset>
            </FormBlock>

            <FormBlock icon={Save} title="Pricing" description="List prices before tax. Schools can be given their own price in School Pricing.">
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Monthly price (₹)" htmlFor="ft-m" error={errors.monthlyPrice}>
                  <Input id="ft-m" inputMode="decimal" value={form.monthlyPrice} aria-invalid={!!errors.monthlyPrice} onChange={(e) => set("monthlyPrice", e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
                </FormField>
                <FormField label="Yearly price (₹)" htmlFor="ft-y" error={errors.yearlyPrice}>
                  <Input id="ft-y" inputMode="decimal" value={form.yearlyPrice} aria-invalid={!!errors.yearlyPrice} onChange={(e) => set("yearlyPrice", e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
                </FormField>
                <FormField label="Default one-time price (₹)" htmlFor="ft-d" error={errors.defaultPrice} hint="0 = not sold one-time.">
                  <Input id="ft-d" inputMode="decimal" value={form.defaultPrice} aria-invalid={!!errors.defaultPrice} onChange={(e) => set("defaultPrice", e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
                </FormField>
              </div>
            </FormBlock>

            <FormBlock icon={Puzzle} title="Access & rules">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Visibility" htmlFor="ft-vis" hint={form.visibility === "private" ? "Only assignable by you, never shown in the store." : "Shown in the Add-on Store."}>
                  <Segmented value={form.visibility} onChange={(v) => set("visibility", v)} label="Visibility" options={[{ value: "public", label: "Public" }, { value: "private", label: "Private" }]} />
                </FormField>
                <div className="flex items-start justify-between gap-3 rounded-xl bg-muted/50 p-3 ring-1 ring-border/60">
                  <div>
                    <p className="text-[13px] font-semibold">Core feature</p>
                    <p className="text-[12px] text-muted-foreground">Included in every package, never sold alone.</p>
                  </div>
                  <Switch checked={form.isCore} onCheckedChange={(v) => set("isCore", v)} aria-label="Core feature" />
                </div>
              </div>
            </FormBlock>

            <FormBlock icon={Link2} title="What it unlocks" description="When feature access is enforced, schools without this feature can't open these pages or call these APIs. Leave empty for a feature that doesn't have a module yet.">
              <fieldset>
                <legend className="mb-2 text-[12.5px] font-semibold text-foreground/85">Existing modules</legend>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(MODULE_ROUTES).map(([k, m]) => (
                    <button key={k} type="button" aria-pressed={presetOn(k)} onClick={() => togglePreset(k)} className={cn("rounded-full px-3 py-1 text-[12px] font-medium ring-1 transition-colors", presetOn(k) ? "bg-primary/10 text-primary ring-primary/40" : "text-muted-foreground ring-border hover:bg-muted")}>
                      {m.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <PathList id="ft-pages" label="Dashboard pages" placeholder="/dashboard/hostel" value={form.pagePaths} onChange={(v) => set("pagePaths", v)} problem={pagePathProblem} />
                <PathList id="ft-apis" label="API routes" placeholder="/api/hostel" value={form.apiPaths} onChange={(v) => set("apiPaths", v)} problem={apiPathProblem} />
              </div>
            </FormBlock>

            <FormBlock icon={Puzzle} title="Dependencies">
              <fieldset>
                <legend className="mb-1 text-[12.5px] font-semibold text-foreground/85">Depends on</legend>
                <p className="mb-2 text-[11.5px] text-muted-foreground">Schools must have these before buying this feature; packages pull them in automatically.</p>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                  {catalog.filter((c) => c.key !== form.key).map((c) => (
                    <button key={c.key} type="button" aria-pressed={form.dependencies.includes(c.key)} onClick={() => toggle("dependencies", c.key)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium ring-1 transition-colors", form.dependencies.includes(c.key) ? "bg-primary/10 text-primary ring-primary/40" : "text-muted-foreground ring-border hover:bg-muted")}>
                      <FeatureIcon name={c.icon} className="h-3.5 w-3.5" />
                      {c.name}
                    </button>
                  ))}
                </div>
              </fieldset>
            </FormBlock>
          </div>
          <footer className="flex justify-end gap-2 border-t border-border/60 bg-muted/30 px-5 py-3.5 sm:px-6">
            <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" className={cn("h-10 px-5", PRIMARY_CTA)} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isEdit ? "Save feature" : "Add feature"}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A small list of route prefixes with inline validation. */
function PathList({ id, label, placeholder, value, onChange, problem }: { id: string; label: string; placeholder: string; value: string[]; onChange: (v: string[]) => void; problem: (p: string) => string | null }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const add = () => {
    const p = draft.trim().toLowerCase().replace(/\/+$/, "");
    if (!p) return;
    const why = problem(p);
    if (why) return setError(why);
    if (!value.includes(p)) onChange([...value, p]);
    setDraft("");
    setError("");
  };
  return (
    <FormField label={label} htmlFor={id} error={error} hint="Everything under the path is included.">
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          placeholder={placeholder}
          aria-invalid={!!error}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          className={cn(fieldClass, "font-mono text-[12.5px]")}
        />
        <Button type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-xl" onClick={add} aria-label={`Add ${label.toLowerCase()}`}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {value.map((p) => (
            <li key={p} className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 font-mono text-[11.5px]">
              {p}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== p))} aria-label={`Remove ${p}`} className="rounded text-muted-foreground hover:text-foreground">
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </FormField>
  );
}
