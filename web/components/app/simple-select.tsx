"use client";

import { useT } from "@/components/i18n-provider";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type SelectOption = { value: string; label: string; icon?: React.ReactNode; disabled?: boolean };

// shadcn Select with a plain options list. "" = nothing selected (shows placeholder).
export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder,
  className,
  disabled,
  id,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}) {
  const t = useT();
  return (
    <Select
      value={value || null}
      onValueChange={(v) => onChange(v == null ? "" : String(v))}
      items={options}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={cn("w-full", className)}>
        <SelectValue className="block! truncate" placeholder={placeholder ?? t("Pilih…")} />
      </SelectTrigger>
      {/* Grow past a narrow trigger, and wrap instead of cutting long labels. */}
      <SelectContent alignItemWithTrigger={false} align="start" className="w-auto min-w-(--anchor-width) max-w-(--available-width)">
        <SelectGroup>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled} className="[&>div]:shrink [&>div]:whitespace-normal">
            {o.icon ? (
              <span className="flex items-center gap-2">
                {o.icon}
                {o.label}
              </span>
            ) : (
              o.label
            )}
          </SelectItem>
        ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
