"use client";

import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { enUS, id } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLang, useT } from "@/components/i18n-provider";
import { localeOf } from "@/lib/i18n/core";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

// shadcn date picker. The value is a plain calendar day "YYYY-MM-DD" ("" = none), never a UTC instant.
export function DatePicker({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const date = value ? new Date(`${value}T00:00`) : undefined;

  const text = date ? date.toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" }) : t("Pilih tanggal");

  const pick = (d?: Date) => {
    onChange(d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : "");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            // A wrapping <label> would otherwise hide the chosen date from screen readers.
            aria-label={`${label}: ${text}`}
            className={cn("w-full justify-between rounded-(--field-radius) border-field-border bg-field px-4 font-normal", !date && "text-muted-foreground", className)}
          />
        }
      >
        <span className="truncate">{text}</span>
        <CalendarIcon data-icon="inline-end" className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-1 p-1">
        <Calendar mode="single" selected={date} defaultMonth={date} onSelect={(d) => pick(d ?? date)} locale={lang === "en" ? enUS : id} autoFocus className="[--cell-size:--spacing(9)]" />
        {date && (
          <Button type="button" variant="ghost" size="sm" onClick={() => pick()}>
            {t("Hapus tanggal")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
