"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Send, ArrowLeft, Phone, User, Radio, Info } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { WaMessageEditor } from "@/components/app/wa-message-editor";
import { CHANNEL_META, type ChannelType } from "@/lib/format";
import { startConversation } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";

export type ComposeChannel = { id: string; name: string; type: string; status: string };
// channelId = channel (WABA) pemilik template; template hanya valid untuk channel itu.
export type ComposeTemplate = { name: string; body: string; language: string; channelId: string };

const inputCls =
  "h-11 w-full pl-10 pr-3 text-sm";

export function ComposeForm({
  channels,
  templates: allTemplates,
}: {
  channels: ComposeChannel[];
  templates: ComposeTemplate[];
}) {
  const router = useRouter();
  const tr = useT();
  const [pending, start] = useTransition();
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [preferredType, setMsgType] = useState<"text" | "template">("template");
  const [pickedTemplate, setTemplateName] = useState("");

  const selected = channels.find((c) => c.id === channelId);
  const templates = allTemplates.filter((t) => t.channelId === channelId);
  const templateName = templates.some((t) => t.name === pickedTemplate)
    ? pickedTemplate
    : (templates[0]?.name ?? "");
  const isWaOfficial = selected?.type === "wa_official";
  const tpl = templates.find((t) => t.name === templateName);
  const hasTemplates = templates.length > 0;
  const msgType = isWaOfficial ? preferredType : "text";

  // WA official: pesan pertama ke nomor baru WAJIB template (aturan Meta, di luar window 24 jam).
  // Teks bebas hanya jalan kalau nomor pernah chat <24 jam (customer sudah ada).
  const showTemplateToggle = isWaOfficial && hasTemplates;
  // Tanpa template approved, wa_official tak bisa memulai percakapan baru sama sekali.
  const blockedNoTemplate = isWaOfficial && !hasTemplates;

  function submit() {
    const digits = phone.replace(/\D/g, "");
    if (!channelId) return gooeyToast.error(tr("Pilih channel pengirim"));
    if (!digits) return gooeyToast.error(tr("Nomor telepon wajib diisi"));
    if (blockedNoTemplate)
      return gooeyToast.error(tr("WhatsApp resmi butuh template approved untuk pesan pertama"));
    if (msgType === "text" && !body.trim()) return gooeyToast.error(tr("Pesan tidak boleh kosong"));
    if (msgType === "template" && !templateName) return gooeyToast.error(tr("Pilih template"));

    start(async () => {
      try {
        const { conversationId } = await startConversation({
          channelId,
          phone: phone.trim(),
          name: name.trim() || undefined,
          type: msgType,
          body: msgType === "text" ? body.trim() : undefined,
          templateName: msgType === "template" ? templateName : undefined,
          templateLang: tpl?.language,
        });
        gooeyToast.success(tr("Percakapan dimulai"));
        router.push(`/inbox/${conversationId}`);
      } catch (err) {
        gooeyToast.error(errorMessage(err) ?? tr("Gagal memulai percakapan"));
      }
    });
  }

  return (
    <div className="w-full p-6">
      <Link
        href="/inbox"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {tr("Kembali ke Inbox")}
      </Link>

      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle>{tr("Pesan Baru")}</CardTitle>
          <CardDescription>{tr("Mulai percakapan baru ke satu nomor.")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {channels.length === 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>{tr("Belum ada channel terhubung. Hubungkan WhatsApp/Telegram di menu Channel dulu.")}</span>
            </div>
          ) : (
            <>
              {/* Channel pengirim */}
              <div>
                <label htmlFor="channel" className="mb-1.5 block text-sm font-medium text-foreground">
                  {tr("Kirim dari Channel")}
                </label>
                <div className="relative">
                  <Radio className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <NativeSelect
                    id="channel"
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    className={`${inputCls} appearance-none pr-8`}
                  >
                    {channels.map((c) => (
                      <NativeSelectOption key={c.id} value={c.id}>
                        {c.name} · {CHANNEL_META[c.type as ChannelType]?.label ?? c.type}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              {/* Nomor tujuan + nama */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Nomor Tujuan")}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="628123456789"
                      inputMode="tel"
                      className={inputCls}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{tr("Format internasional, mis. 628xxx.")}</p>
                </div>
                <div>
                  <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Nama")} <span className="text-muted-foreground">{tr("(opsional)")}</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Budi Santoso"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              {/* WA official tanpa template approved → tak bisa memulai percakapan baru */}
              {blockedNoTemplate && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {tr("WhatsApp resmi butuh template (HSM) approved tanpa variabel untuk pesan pertama ke nomor baru. Buat dulu di menu Template Pesan, atau pakai channel WhatsApp unofficial untuk teks bebas.")}
                  </span>
                </div>
              )}

              {/* Tipe pesan untuk WA official (ada template) */}
              {showTemplateToggle && (
                <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-brand-navy dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {tr("WhatsApp resmi: pesan pertama ke nomor baru wajib template (HSM). Teks bebas hanya terkirim bila nomor sudah pernah chat dalam 24 jam terakhir.")}
                  </span>
                </div>
              )}
              {showTemplateToggle && (
                <div className="flex gap-2">
                  {(["template", "text"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setMsgType(t)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                        msgType === t
                          ? "border-brand-blue bg-blue-50 text-brand-blue dark:bg-blue-500/10"
                          : "border-transparent bg-muted text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      {t === "text" ? tr("Teks bebas") : tr("Template HSM")}
                    </button>
                  ))}
                </div>
              )}

              {/* Body / template */}
              {blockedNoTemplate ? null : msgType === "template" && showTemplateToggle ? (
                <div>
                  <label htmlFor="template" className="mb-1.5 block text-sm font-medium text-foreground">
                    Template
                  </label>
                  <NativeSelect
                    id="template"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    className="h-11 w-full text-sm"
                  >
                    {templates.map((t) => (
                      <NativeSelectOption key={t.name} value={t.name}>
                        {t.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {tpl && (
                    <p className="mt-2 whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                      {tpl.body}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label htmlFor="body" className="mb-1.5 block text-sm font-medium text-foreground">
                    {tr("Pesan")}
                  </label>
                  <WaMessageEditor
                    id="body"
                    value={body}
                    onChange={setBody}
                    rows={4}
                    placeholder={tr("Tulis pesan pertama…")}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Link
            href="/inbox"
            className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/50"
          >
            {tr("Batal")}
          </Link>
          <Button onClick={submit} disabled={pending || channels.length === 0 || blockedNoTemplate}>
            <Send className="size-4" /> {pending ? tr("Mengirim…") : tr("Kirim Pesan")}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
