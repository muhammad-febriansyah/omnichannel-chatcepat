"use client";

import { Eye } from "lucide-react";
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

// How the template looks in the customer's WhatsApp.
export function WaTemplateDialog({ template }: { template: WaTemplateRow }) {
  const t = useT();
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="warning" size="sm" />}>
        <Eye /> {t("Detail")}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="break-words">{template.name}</DialogTitle>
          <DialogDescription>
            {template.category} · {template.language} · {template.channelName}
          </DialogDescription>
        </DialogHeader>
        <WaTemplatePreview
          className="p-5 [&>div]:mx-auto"
          headerFormat={template.headerFormat}
          headerText={template.headerText}
          mediaUrl={template.headerExample}
          body={template.body}
          footer={template.footer}
          buttons={template.buttons}
        />
        <DialogFooter>
          <DialogClose className={buttonVariants({ variant: "secondary" })}>{t("Tutup")}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
