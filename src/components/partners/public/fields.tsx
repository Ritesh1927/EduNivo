import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Form controls for the public partner pages, styled like the marketing
// site's contact form (soft field, primary focus ring, 48px touch targets).

export const PUBLIC_INPUT =
  "h-12 w-full rounded-xl bg-[#F8F8FE] px-4 text-[15px] text-foreground ring-1 ring-foreground/10 outline-none transition-shadow placeholder:text-muted-foreground/70 focus:bg-white focus:ring-2 focus:ring-primary aria-[invalid=true]:ring-destructive";

export function PField({ id, label, optional, error, hint, children, className }: { id: string; label: string; optional?: boolean; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-foreground/80">
        {label} {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </label>
      {children}
      {error ? <p role="alert" id={`${id}-error`} className="text-[12.5px] text-destructive">{error}</p> : hint ? <p className="text-[12px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * Styled dropdown (the app's accessible base-ui Select, not the browser's
 * native list) with an optional icon before each option; the chosen
 * option's icon shows in the field too.
 */
export function PSelect({
  id, value, onChange, options, placeholder, invalid, icons,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | { value: string; label: string })[];
  placeholder: string;
  invalid?: boolean;
  icons?: Record<string, ReactNode>;
}) {
  return (
    <Select value={value || null} onValueChange={(v) => onChange((v as string | null) ?? "")}>
      <SelectTrigger
        id={id}
        aria-invalid={invalid || undefined}
        className={cn(
          "h-12 w-full gap-2.5 rounded-xl border-0 bg-[#F8F8FE] px-4 text-[15px] text-foreground ring-1 ring-foreground/10 transition-shadow outline-none data-[size=default]:h-12",
          "hover:ring-foreground/20 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-primary data-[popup-open]:bg-white data-[popup-open]:ring-2 data-[popup-open]:ring-primary",
          "aria-[invalid=true]:ring-destructive [&>svg:last-child]:size-[18px] [&>svg:last-child]:text-muted-foreground",
        )}
      >
        <SelectValue placeholder={<span className="text-muted-foreground/70">{placeholder}</span>} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} sideOffset={6} className="rounded-xl p-1.5 shadow-[0_18px_40px_-18px_rgba(16,24,40,0.35)] ring-foreground/10">
        {options.map((o) => {
          const opt = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <SelectItem
              key={opt.value}
              value={opt.value}
              // The shared SelectItem paints hover as solid accent with white text
              // (even on icons); here hover is a soft tint with readable dark text.
              className="cursor-pointer gap-2.5 rounded-lg py-2.5 pr-8 pl-2.5 text-[14.5px] text-foreground transition-colors focus:bg-primary/[0.08] focus:text-foreground not-data-[variant=destructive]:focus:**:text-inherit data-highlighted:bg-primary/[0.08] data-selected:font-semibold"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {icons?.[opt.value]}
                <span className="truncate">{opt.label}</span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

export function FormSection({ step, title, description, children }: { step: number; title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 flex items-center gap-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-[13px] font-bold text-primary">{step}</span>
        <span>
          <span className="block font-heading text-[17px] font-bold text-foreground">{title}</span>
          {description && <span className="block text-[13px] text-muted-foreground">{description}</span>}
        </span>
      </legend>
      {children}
    </fieldset>
  );
}
