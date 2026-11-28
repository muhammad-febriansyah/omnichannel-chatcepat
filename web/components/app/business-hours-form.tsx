"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import { Save, Clock } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DAYS, type BusinessHours, type DayKey } from "@/lib/business-hours";
import { saveBusinessHours } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";

export function BusinessHoursForm({ initial }: { initial: BusinessHours }) {
  const [bh, setBh] = useState<BusinessHours>(initial);
  const [pending, start] = useTransition();
  const t = useT();

  function setDay(key: DayKey, patch: Partial<BusinessHours["days"][DayKey]>) {
    setBh((s) => ({ ...s, days: { ...s.days, [key]: { ...s.days[key], ...patch } } }));
  }

  function submit() {
    start(async () => {
      try {
        await saveBusinessHours(bh);
        gooeyToast.success(t("Jam kerja tersimpan"));
      } catch (err) {
        gooeyToast.error(errorMessage(err) ?? t("Gagal menyimpan jam kerja"));
      }
    });
  }

  const timeCls =
    "h-10 text-sm tabular-nums disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="w-full p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Clock className="size-5 text-brand-blue" /> {t("Jam Kerja")}
          </CardTitle>
          <CardDescription>
            {t("Atur jam operasional (WIB). Di luar jam, chat masuk ditandai luar-jam dan dibalas pesan out-of-office.")}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="divide-y divide-border rounded-xl border border-border">
            {DAYS.map(({ key, label }) => {
              const d = bh.days[key];
              return (
                <div key={key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <label className="flex w-32 cursor-pointer select-none items-center gap-2.5">
                    <Checkbox checked={d.enabled} onCheckedChange={(x) => setDay(key, { enabled: !!x })} />
                    <span className="text-sm font-medium">{t(label)}</span>
                  </label>

                  {d.enabled ? (
                    <div className="flex items-center gap-2">
                      <Input type="time" value={d.open} onChange={(e) => setDay(key, { open: e.target.value })} className={timeCls} />
                      <span className="text-sm text-muted-foreground">{t("s/d")}</span>
                      <Input type="time" value={d.close} onChange={(e) => setDay(key, { close: e.target.value })} className={timeCls} />
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground">{t("Tutup")}</span>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label htmlFor="ooo" className="mb-1.5 block text-sm font-medium text-foreground">
              {t("Pesan di luar jam operasional")}
            </label>
            <Textarea
              id="ooo"
              rows={3}
              value={bh.outOfOffice}
              onChange={(e) => setBh((s) => ({ ...s, outOfOffice: e.target.value }))}
              placeholder={t("Pesan otomatis saat di luar jam kerja…")}
              className="w-full p-3 text-sm"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">{t("Dikirim sekali saat kontak menghubungi di luar jam.")}</p>
          </div>
        </CardContent>

        <CardFooter className="justify-end border-t border-border">
          <Button onClick={submit} size="lg" disabled={pending} className="px-5">
            <Save className="size-4" /> {pending ? t("Menyimpan…") : t("Simpan Jam Kerja")}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
