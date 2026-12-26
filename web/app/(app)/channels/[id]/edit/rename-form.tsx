"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { errorMessage } from "@/lib/action-error";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Req } from "@/components/ui/label";
import { ActionLink } from "@/components/app/action-link";
import { CHANNEL_META, type ChannelType } from "@/lib/format";
import { renameChannel } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";
import { PageHeader } from "@/components/app/page-header";

export function RenameChannelForm({ id, name: initial, type }: { id: string; name: string; type: string }) {
  const router = useRouter();
  const t = useT();
  const [name, setName] = useState(initial);
  const [pending, start] = useTransition();
  const meta = CHANNEL_META[type as ChannelType];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return gooeyToast.error(t("Nama channel wajib diisi"));
    start(async () => {
      try {
        await renameChannel(id, name);
        gooeyToast.success(t("Nama channel disimpan"));
        router.push("/channels");
      } catch (err) {
        gooeyToast.error(errorMessage(err) ?? t("Gagal menyimpan nama"));
      }
    });
  }

  return (
    <div className="w-full p-6">
      <ActionLink href="/channels" variant="ghost" size="sm" className="-ml-4 mb-4">
        <ArrowLeft className="size-4" /> {t("Kembali")}
      </ActionLink>
      <PageHeader
        title={t("Ubah nama channel")}
        description={`${meta?.label ?? type} · ${t("nama hanya tampil di dashboard dan Inbox")}`}
      />
      <form onSubmit={submit} className="space-y-4 rounded-[16px] border border-border bg-card p-5 shadow-sm">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">{t("Nama")} <Req /></span>
          <Input value={name} placeholder={t("mis. WhatsApp Toko Utama")} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus className="h-10" />
        </label>
        <div className="flex justify-end gap-2">
          <ActionLink href="/channels" variant="outline">
            {t("Batal")}
          </ActionLink>
          <Button type="submit" disabled={pending || !name.trim() || name.trim() === initial}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} {t("Simpan")}
          </Button>
        </div>
      </form>
    </div>
  );
}
