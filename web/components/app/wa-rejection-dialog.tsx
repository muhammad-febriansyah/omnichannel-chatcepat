"use client";

import { CircleAlert, ExternalLink, Info, Plus } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { WaTemplatePreview } from "@/components/app/wa-template-preview";
import type { WaTemplateRow } from "@/components/app/templates-tables";
import { useT } from "@/components/i18n-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { waRejection } from "@/lib/wa-rejection";

// Rejected template: why Meta said no, how to fix it, and what to do next.
export function WaRejectionDialog({ template }: { template: WaTemplateRow }) {
  const t = useT();
  const { title, explanation, fixes } = waRejection(template.rejectedReason);
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="destructive" size="sm" />}>
        <Info /> {t("Lihat alasan")}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] gap-6 overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <span className="mb-1 grid size-11 place-items-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300">
            <CircleAlert className="size-5" />
          </span>
          <DialogTitle>{t("Template ditolak Meta")}</DialogTitle>
          <DialogDescription className="break-words">
            {template.name} · {template.category} · {template.language} · {template.channelName}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-[1fr_300px]">
          <div className="min-w-0 space-y-5 text-sm leading-relaxed">
            <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              <h3 className="font-semibold">{t(title)}</h3>
              <p className="mt-1">{t(explanation)}</p>
              {template.rejectedReason && (
                <p className="mt-2 text-xs">
                  {t("Kode dari Meta:")} <code>{template.rejectedReason}</code>
                </p>
              )}
            </section>
            <section>
              <h3 className="font-semibold text-foreground">{t("Yang perlu diperbaiki")}</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground">
                {fixes.map((f) => (
                  <li key={f}>{t(f)}</li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="font-semibold text-foreground">{t("Langkah berikutnya")}</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
                <li>{t("Salin isi pesan di pratinjau, lalu perbaiki sesuai poin di atas.")}</li>
                <li>{t("Buat template baru dengan nama berbeda, karena nama lama masih terpakai.")}</li>
                <li>{t("Submit ke Meta dan tunggu hasilnya, paling lama sekitar 24 jam.")}</li>
              </ol>
              <p className="mt-3 text-muted-foreground">
                {t("Merasa isinya sudah benar? Ajukan banding lewat WhatsApp Manager.")}
              </p>
            </section>
          </div>
          <section>
            <h3 className="mb-2 text-sm font-semibold text-foreground">{t("Template yang ditolak")}</h3>
            <WaTemplatePreview
              headerFormat={template.headerFormat}
              headerText={template.headerText}
              mediaUrl={template.headerExample}
              body={template.body}
              footer={template.footer}
              buttons={template.buttons}
            />
          </section>
        </div>

        <DialogFooter>
          <DialogClose className={buttonVariants({ variant: "secondary" })}>{t("Tutup")}</DialogClose>
          <a
            href="https://business.facebook.com/wa/manage/message-templates/"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "success" })}
          >
            <ExternalLink className="size-4" /> {t("Buka WhatsApp Manager")}
          </a>
          <ActionLink href="/templates/new" size="default">
            <Plus className="size-4" /> {t("Buat Template Baru")}
          </ActionLink>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
