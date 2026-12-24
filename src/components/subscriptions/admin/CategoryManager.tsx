"use client";

import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, FolderTree, GripVertical, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { CATEGORY_KEY_RE, CATEGORY_TONES, type CategoryRecord, type CategoryTone } from "@/lib/subscriptions/options";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { FormField, fieldClass } from "@/components/partners/admin/forms";
import { TONE_DOT } from "@/components/subscriptions/shared/icons";
import { useDragOrder } from "./useDragOrder";

type Draft = { key: string; name: string; description: string; color: CategoryTone };
const keyFrom = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "c_$1").slice(0, 30);

/**
 * Super Admin category management: add, rename, recolour, reorder and
 * delete (only when empty, so no feature is ever orphaned). Keys are fixed
 * once created because features reference them.
 */
export function CategoryManager({ open, categories, onOpenChange, onChanged }: { open: boolean; categories: (CategoryRecord & { features?: number })[]; onOpenChange: (o: boolean) => void; onChanged: () => void }) {
  const [editing, setEditing] = useState<string | null>(null); // _id or "new"
  const [draft, setDraft] = useState<Draft>({ key: "", name: "", description: "", color: "indigo" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const order = useDragOrder(categories, (c) => String(c._id), async (ids) => {
    try {
      await saRequest("/superadmin/subscriptions/categories/reorder", { method: "PUT", body: { ids } });
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save the order.");
    }
  });

  const startEdit = (c: CategoryRecord | null) => {
    setErrors({});
    setEditing(c ? String(c._id) : "new");
    setDraft(c ? { key: c.key, name: c.name, description: c.description, color: c.color } : { key: "", name: "", description: "", color: "indigo" });
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (draft.name.trim().length < 2) errs.name = "Enter a name.";
    if (editing === "new" && !CATEGORY_KEY_RE.test(draft.key)) errs.key = "Lowercase letters, numbers and underscores.";
    if (editing === "new" && categories.some((c) => c.key === draft.key)) errs.key = "This key is already used.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const body = { name: draft.name.trim(), description: draft.description.trim(), color: draft.color };
      const res =
        editing === "new"
          ? await saRequest("/superadmin/subscriptions/categories", { method: "POST", body: { ...body, key: draft.key } })
          : await saRequest(`/superadmin/subscriptions/categories/${editing}`, { method: "PATCH", body });
      toast.success(res.message);
      setEditing(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: CategoryRecord) => {
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/categories/${c._id}`, { method: "DELETE" });
      toast.success(res.message);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete.");
    } finally {
      setBusy(false);
    }
  };

  const form = (
    <form onSubmit={save} noValidate className="space-y-3 rounded-2xl bg-muted/40 p-4 ring-1 ring-border/60">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Name" htmlFor="cat-name" error={errors.name}>
          <Input
            id="cat-name"
            value={draft.name}
            maxLength={40}
            aria-invalid={!!errors.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value, key: editing === "new" ? keyFrom(e.target.value) : d.key }))}
            className={fieldClass}
            autoFocus
          />
        </FormField>
        <FormField label="Key" htmlFor="cat-key" error={errors.key} hint={editing === "new" ? "Fixed once created." : "Can't change."}>
          <Input id="cat-key" value={draft.key} disabled={editing !== "new"} onChange={(e) => setDraft((d) => ({ ...d, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30) }))} className={cn(fieldClass, "font-mono")} />
        </FormField>
        <FormField label="Description" htmlFor="cat-desc" className="sm:col-span-2">
          <Input id="cat-desc" value={draft.description} maxLength={200} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} className={fieldClass} />
        </FormField>
      </div>
      <fieldset>
        <legend className="mb-2 text-[12.5px] font-semibold text-foreground/85">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_TONES.map((t) => (
            <button
              key={t}
              type="button"
              aria-label={t}
              aria-pressed={draft.color === t}
              onClick={() => setDraft((d) => ({ ...d, color: t }))}
              className={cn("h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-background transition", TONE_DOT[t], draft.color === t ? "ring-foreground/70" : "ring-transparent hover:ring-border")}
            />
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" className="h-9 rounded-xl" onClick={() => setEditing(null)} disabled={busy}>
          <X className="h-4 w-4" /> Cancel
        </Button>
        <Button type="submit" className={cn("h-9 px-4", PRIMARY_CTA)} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {editing === "new" ? "Add category" : "Save"}
        </Button>
      </div>
    </form>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[640px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <FolderTree className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="font-heading text-[18px] font-bold tracking-tight">Feature categories</DialogTitle>
            <DialogDescription className="text-[13px]">Group features for the catalog, package builder and the schools&apos; plan pages. Drag to reorder.</DialogDescription>
          </div>
        </header>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-5 sm:px-6">
          {editing === "new" ? form : (
            <Button variant="outline" className="h-10 w-full rounded-xl border-dashed" onClick={() => startEdit(null)}>
              <Plus className="h-4 w-4" /> New category
            </Button>
          )}
          <ul className="space-y-2" aria-label="Categories">
            {order.ordered.map((c) => {
              const id = String(c._id);
              if (editing === id) return <li key={id}>{form}</li>;
              return (
                <li
                  key={id}
                  {...order.rowProps(id)}
                  className="group flex items-center gap-2 rounded-2xl bg-card px-2 py-2.5 ring-1 ring-border/60 transition data-[dragging]:opacity-50 data-[dragging]:ring-primary/50"
                >
                  <span className="cursor-grab text-muted-foreground/60 active:cursor-grabbing" aria-hidden>
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", TONE_DOT[c.color] ?? TONE_DOT.slate)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold">{c.name}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      <span className="font-mono">{c.key}</span> · {c.features ?? 0} feature{c.features === 1 ? "" : "s"}
                      {c.description ? ` · ${c.description}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Move ${c.name} up`} disabled={order.isFirst(id)} onClick={() => order.move(id, -1)}>
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Move ${c.name} down`} disabled={order.isLast(id)} onClick={() => order.move(id, 1)}>
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Edit ${c.name}`} onClick={() => startEdit(c)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Delete ${c.name}`}
                      title={c.features ? "Move its features to another category first" : undefined}
                      disabled={busy || !!c.features}
                      onClick={() => remove(c)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}
