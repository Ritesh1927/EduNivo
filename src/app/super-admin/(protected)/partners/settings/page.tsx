"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Save, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saRequest } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { useSaData } from "@/components/partners/admin/kit";
import { FormField, type PartnerSettingsRecord } from "@/components/partners/admin/forms";

function Toggle({ id, label, description, checked, onChange }: { id: string; label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="text-[13.5px] font-semibold text-foreground">{label}</label>
        <p className="text-[12.5px] text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

// Super Admin > Partner Management > Settings
export default function PartnerSettingsPage() {
  const { data, error, reload } = useSaData<PartnerSettingsRecord>("/superadmin/partners/settings");
  const [form, setForm] = useState<Record<keyof PartnerSettingsRecord, string | boolean> | null>(null);
  const [saving, setSaving] = useState(false);

  const [prevData, setPrevData] = useState<PartnerSettingsRecord | null>(null);
  if (data && data !== prevData) {
    setPrevData(data);
    setForm(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v)])) as Record<keyof PartnerSettingsRecord, string | boolean>);
  }

  const set = (k: keyof PartnerSettingsRecord, v: string | boolean) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const num = (k: keyof PartnerSettingsRecord) => (
    <Input id={`ps-${k}`} inputMode="decimal" value={String(form?.[k] ?? "")} onChange={(e) => set(k, e.target.value.replace(/[^\d.]/g, ""))} className="h-10 rounded-xl" />
  );
  const typeSelect = (k: "defaultCommissionType" | "defaultDiscountType") => (
    <Select value={String(form?.[k])} onValueChange={(v) => v && set(k, v)}>
      <SelectTrigger className="h-10 w-full rounded-xl" aria-label="Type"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="percentage">Percentage</SelectItem>
        <SelectItem value="flat">Flat (₹)</SelectItem>
      </SelectContent>
    </Select>
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "boolean" || k.endsWith("Type") || k.endsWith("Plan") ? v : Number(v)]));
      const json = await saRequest("/superadmin/partners/settings", { method: "PUT", body });
      toast.success(json.message);
      reload();
    } catch (err) {
      toast.error("Couldn't save settings", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <AdminPageHeader title="Partner Settings" description="Rules and defaults for the whole Partner Program." icon={Settings2} />
      {error && !data ? (
        <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>
      ) : !form ? (
        <div className="grid gap-6 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
      ) : (
        <form onSubmit={submit} className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <AdminPanel title="Program rules">
              <div className="divide-y divide-border/60">
                <Toggle id="ps-open" label="Accept new applications" description="Turn off to close the Become a Partner form." checked={!!form.applicationsOpen} onChange={(v) => set("applicationsOpen", v)} />
                <Toggle id="ps-auto" label="Auto-approve commissions" description="Credit wallets as soon as a referred school pays, without review." checked={!!form.autoApproveCommissions} onChange={(v) => set("autoApproveCommissions", v)} />
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <FormField label="Referral window (days)" hint="How long a referral link is remembered after a click." htmlFor="ps-referralWindowDays">{num("referralWindowDays")}</FormField>
                <FormField label="Minimum withdrawal (₹)" htmlFor="ps-minWithdrawal">{num("minWithdrawal")}</FormField>
                <FormField label="Campaign ending alert (days before)" htmlFor="ps-campaignEndingAlertDays">{num("campaignEndingAlertDays")}</FormField>
              </div>
            </AdminPanel>
            <AdminPanel title="Defaults for new promo codes" description="Pre-filled when approving partners or generating codes.">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Commission type">{typeSelect("defaultCommissionType")}</FormField>
                <FormField label="Commission value" htmlFor="ps-defaultCommissionValue">{num("defaultCommissionValue")}</FormField>
                <FormField label="Commission is paid on" className="sm:col-span-2">
                  <Select value={String(form.defaultCommissionPlan)} onValueChange={(v) => v && set("defaultCommissionPlan", v)}>
                    <SelectTrigger className="h-10 w-full rounded-xl" aria-label="Commission plan"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="first_payment">First payment only</SelectItem>
                      <SelectItem value="lifetime">Lifetime (first payment + renewals)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Discount type">{typeSelect("defaultDiscountType")}</FormField>
                <FormField label="Discount value" htmlFor="ps-defaultDiscountValue">{num("defaultDiscountValue")}</FormField>
              </div>
            </AdminPanel>
          </div>
          <div className="flex justify-end">
            <Button type="submit" className={PRIMARY_CTA} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Save settings</Button>
          </div>
        </form>
      )}
    </div>
  );
}
