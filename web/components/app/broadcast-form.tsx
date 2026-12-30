"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, FileText, Loader2, Plus, Send, Tags, UserCheck, Users, Zap } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Input } from "@/components/ui/input";
import { ActionLink } from "@/components/app/action-link";
import { BroadcastContactPicker, BroadcastNumberInputs } from "@/components/app/broadcast-recipients";
import { DatePicker } from "@/components/app/date-picker";
import { BroadcastMessageFields, Choice, Field } from "@/components/app/flow-builder/broadcast-config";
import { SectionCard } from "@/components/app/section-card";
import { SimpleSelect } from "@/components/app/simple-select";
import { errorMessage } from "@/lib/action-error";
import { previewAudience } from "@/lib/actions";
import { createBroadcast, type ContactOption } from "@/lib/broadcast-actions";
import { MAX_TYPED, formatWib, wibInputToIso, type BroadcastTemplates } from "@/lib/broadcast-flow";
import { defaultData, type NodeDataMap } from "@/lib/flow-graph";
import { cleanIDR } from "@/lib/format";
import { parsePhones } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n-provider";

type Message = NodeDataMap["broadcast_message"];
type Mode = "pick" | "tags" | "all";

const emptyMessage = (): Message => ({ ...(defaultData("broadcast_message") as Message), text: "" });

export function BroadcastForm({
  channels,
  tags,
  templates,
  waiting,
  failed,
}: {
  channels: { id: string; name: string; type: string }[];
  tags: string[];
} & BroadcastTemplates) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [channelId, setChannelId] = useState(channels.length === 1 ? channels[0].id : "");
  const [msg, setMsg] = useState<Message>(emptyMessage);
  const [mode, setMode] = useState<Mode>("pick");
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [numbers, setNumbers] = useState([""]);
  const [consent, setConsent] = useState(false);
  const [selTags, setSelTags] = useState<string[]>([]);
  const [scheduled, setScheduled] = useState(false);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("09:00");
  const [estimate, setEstimate] = useState<{ key: string; n: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const sent = useRef(false); // blocks a second click before the button turns off, and while the next page loads

  const channel = channels.find((c) => c.id === channelId) ?? null;
  const noTemplate = channel?.type === "wa_official" && !templates.some((x) => x.channelId === channel.id);
  const typed = parsePhones(numbers.join("\n"));
  const scheduleAt = scheduled ? wibInputToIso(`${day}T${time}`) : null;

  // "Semua" and "Tag" are counted on the server; picked people are counted here.
  const audienceKey = mode === "all" ? "all" : mode === "tags" && selTags.length ? `tags:${JSON.stringify(selTags)}` : "";
  useEffect(() => {
    if (!audienceKey) return;
    let live = true;
    previewAudience(audienceKey === "all" ? [] : JSON.parse(audienceKey.slice(5)))
      .then((n) => live && setEstimate({ key: audienceKey, n }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [audienceKey]);
  const pickedPhones = new Set([...contacts.map((c) => c.phone.replace(/^\+/, "")), ...typed.phones]);
  const count = mode === "pick" ? pickedPhones.size : !audienceKey ? 0 : estimate?.key === audienceKey ? estimate.n : null;

  // First thing still missing, shown next to the button. The server checks everything again.
  const missing = (() => {
    if (!name.trim()) return t("Isi nama broadcast");
    if (!channel) return t("Pilih akun WhatsApp pengirim");
    if (channel.type === "wa_official") {
      if (noTemplate) return t("Butuh template yang sudah disetujui Meta");
      if (!msg.template) return t("Pilih template WhatsApp");
      if (templates.some((x) => x.channelId === channel.id && x.name === msg.template && x.language === msg.language && x.unsupported)) return t("Pilih template lain");
      if (["IMAGE", "VIDEO", "DOCUMENT"].includes(msg.headerFormat) && !msg.headerUrl) return t("Isi media header template");
      if (msg.params.some((p) => p.source === "static" && !p.value.trim())) return t("Lengkapi bagian kosong di isi pesan");
    } else if (!msg.text.trim()) return t("Tulis isi pesan");
    if (mode === "pick") {
      if (typed.invalid.length) return t("Perbaiki nomor yang tidak valid");
      if (typed.phones.length > MAX_TYPED) return t("Maksimal {n} nomor yang diketik per broadcast", { n: MAX_TYPED });
      if (!pickedPhones.size) return t("Pilih kontak atau ketik nomor penerima");
      if (typed.phones.length && !consent) return t("Centang pernyataan izin untuk nomor yang diketik");
    }
    if (mode === "tags" && !selTags.length) return t("Pilih minimal satu tag");
    if (count === 0) return t("Belum ada kontak opt-in yang cocok");
    if (scheduled && !scheduleAt) return t("Pilih tanggal dan jam kirim");
    return null;
  })();

  function submit() {
    if (sent.current) return;
    sent.current = true;
    start(async () => {
      try {
        const { id } = await createBroadcast({
          name,
          channelId,
          text: msg.text,
          mediaUrl: msg.mediaUrl,
          template: msg.template
            ? { name: msg.template, lang: msg.language, header_url: msg.headerUrl, params: msg.params.map(({ source, value, fallback }) => ({ source, value, fallback })) }
            : null,
          scheduleAt,
          audience: mode === "all" ? { mode } : mode === "tags" ? { mode, tags: selTags } : { mode, contactIds: contacts.map((c) => c.id), numbers: numbers.join("\n"), consent },
        });
        gooeyToast.success(scheduled ? t("Broadcast dijadwalkan") : t("Broadcast mulai dikirim"));
        start(() => router.push(`/broadcasts/${id}`));
      } catch (err) {
        sent.current = false;
        setConfirming(false);
        gooeyToast.error(t(errorMessage(err) ?? "Gagal membuat broadcast"));
      }
    });
  }

  if (channels.length === 0) {
    return (
      <div className="rounded-[16px] border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        {t("Belum ada akun WhatsApp yang terhubung.")}{" "}
        <Link href="/channels/connect" className="font-medium text-brand-blue hover:underline">
          {t("Hubungkan dulu")}
        </Link>
      </div>
    );
  }

  const who = count === null ? "…" : cleanIDR(count);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <SectionCard title={t("1. Pesan")} contentClassName="space-y-5">
          <Field required label="Nama broadcast" hint="Hanya terlihat oleh tim Anda.">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} aria-label={t("Nama broadcast")} placeholder={t("mis. Promo akhir bulan")} className="h-10 text-sm" />
          </Field>
          <Field required label="Akun WhatsApp pengirim">
            <SimpleSelect
              value={channelId}
              onChange={(v) => {
                setChannelId(v);
                setMsg(emptyMessage()); // a template belongs to one account
              }}
              ariaLabel={t("Akun WhatsApp pengirim")}
              placeholder={t("— Pilih akun —")}
              options={channels.map((c) => ({ value: c.id, label: `${c.name} · ${c.type === "wa_official" ? "WA Official" : "WA"}` }))}
            />
          </Field>
          {channel?.type === "wa_unofficial" && (
            <p role="note" className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-snug text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {t("Kirim broadcast lewat WhatsApp Business API (akun WA Official) supaya nomor Anda tidak diblokir Meta. Nomor yang dihubungkan lewat QR berisiko diblokir.")}
            </p>
          )}
          {channel && noTemplate && <NoTemplate waiting={waiting.filter((id) => id === channel.id).length} failed={failed} />}
          {channel && !noTemplate && (
            <BroadcastMessageFields
              standalone
              d={msg}
              set={(patch) => setMsg((m) => ({ ...m, ...patch }))}
              channel={channel}
              templates={templates}
              waVars={[{ label: "nama", token: "{{nama}}" }]}
            />
          )}
        </SectionCard>

        <SectionCard title={t("2. Penerima")} description={t("Kontak yang berhenti berlangganan (STOP) otomatis dilewati.")} contentClassName="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <Choice active={mode === "pick"} onClick={() => setMode("pick")} icon={UserCheck} title="Pilih sendiri" desc="Pilih kontak atau ketik nomor" />
            <Choice active={mode === "tags"} onClick={() => setMode("tags")} icon={Tags} title="Per tag" desc="Kontak opt-in dengan tag tertentu" />
            <Choice active={mode === "all"} onClick={() => setMode("all")} icon={Users} title="Semua kontak opt-in" desc="Seluruh kontak yang setuju dikirimi" />
          </div>

          {mode === "pick" && (
            <>
              <Field label="Dari daftar kontak">
                <BroadcastContactPicker value={contacts} onChange={setContacts} />
              </Field>
              <Field label="Ketik nomor sendiri" hint="Nomor baru otomatis tersimpan di Kontak.">
                <BroadcastNumberInputs value={numbers} onChange={setNumbers} />
              </Field>
              {numbers.some((n) => n.trim()) && (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm">
                  <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
                  <span>
                    {t("Pemilik nomor-nomor ini sudah setuju menerima pesan promosi dari saya.")}
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t("Pernyataan ini dicatat. Mengirim tanpa izin bisa membuat nomor Anda diblokir.")}</span>
                  </span>
                </label>
              )}
            </>
          )}

          {mode === "tags" &&
            (tags.length ? (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const on = selTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelTags(on ? selTags.filter((x) => x !== tag) : [...selTags, tag])}
                      className={cn("rounded-full border px-3 py-1 text-sm", on ? "border-brand-blue bg-blue-50 text-brand-blue dark:bg-blue-500/10" : "border-border hover:bg-muted/60")}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("Belum ada tag.")}</p>
            ))}
        </SectionCard>

        <SectionCard title={t("3. Waktu kirim")} contentClassName="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Choice active={!scheduled} onClick={() => setScheduled(false)} icon={Zap} title="Kirim sekarang" desc="Mulai terkirim beberapa detik lagi" />
            <Choice active={scheduled} onClick={() => setScheduled(true)} icon={CalendarClock} title="Jadwalkan" desc="Pilih tanggal & jam (WIB)" />
          </div>
          {scheduled && (
            <div className="flex max-w-sm gap-2">
              <DatePicker label={t("Tanggal kirim")} value={day} onChange={setDay} className="min-w-0 flex-1" />
              <Input type="time" aria-label={t("Jam kirim")} value={time} onChange={(e) => setTime(e.target.value)} className="w-28 text-sm tabular-nums" />
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title={t("Ringkasan")} className="lg:sticky lg:top-24" contentClassName="space-y-4">
        <dl className="space-y-2.5 text-sm">
          <Row label={t("Pengirim")} value={channel?.name ?? "—"} />
          <Row label={t("Penerima")} value={t("{n} kontak", { n: who })} />
          <Row label={t("Waktu")} value={!scheduled ? t("Kirim sekarang") : scheduleAt ? formatWib(scheduleAt) : "—"} />
        </dl>
        <Button type="button" size="lg" className="w-full" disabled={!!missing || count === null || pending} onClick={() => setConfirming(true)}>
          <Send className="size-4" /> {scheduled ? t("Jadwalkan broadcast") : t("Kirim broadcast")}
        </Button>
        {missing && <p className="text-center text-xs text-muted-foreground">{missing}</p>}
        <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          {t("Butuh langkah otomatis khusus setelah kontak membalas?")}{" "}
          <Link href="/flows?tab=template&kat=broadcast" className="font-medium text-brand-blue hover:underline">
            {t("Buat lewat Automation")}
          </Link>
        </p>
      </SectionCard>

      <AlertDialog open={confirming} onOpenChange={(open) => !pending && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{scheduled ? t("Jadwalkan ke {n} kontak?", { n: who }) : t("Kirim ke {n} kontak sekarang?", { n: who })}</AlertDialogTitle>
            <AlertDialogDescription>
              {scheduled && scheduleAt
                ? t("Dikirim dari {account} pada {when}. Bisa dibatalkan sebelum waktunya.", { account: channel?.name ?? "", when: formatWib(scheduleAt) })
                : t("Dikirim dari {account}. Pesan yang sudah terkirim tidak bisa ditarik.", { account: channel?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t("Batal")}</AlertDialogCancel>
            <Button type="button" size="lg" disabled={pending} onClick={submit}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {scheduled ? t("Ya, jadwalkan") : t("Ya, kirim")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Meta only delivers approved templates, so the message can't be written until one exists.
function NoTemplate({ waiting, failed }: { waiting: number; failed: boolean }) {
  const t = useT();
  const [title, desc] = waiting
    ? [t("{n} template masih direview Meta", { n: waiting }), t("Broadcast bisa dikirim setelah template disetujui. Biasanya beberapa menit sampai 24 jam.")]
    : failed
      ? [t("Template gagal dimuat dari Meta"), t("Muat ulang halaman ini. Kalau masih gagal, cek koneksi akun WhatsApp di menu Channel.")]
      : [t("Buat template dulu"), t("Broadcast dari akun WA Official wajib memakai template yang disetujui Meta. Buat template, tunggu disetujui, lalu kembali ke sini.")];
  return (
    <div role="note" className="flex items-start gap-3 rounded-xl border border-dashed border-border p-4">
      <FileText className="mt-0.5 size-5 shrink-0 text-brand-blue" />
      <div className="space-y-3">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{desc}</p>
        </div>
        {waiting || failed ? (
          <ActionLink href="/templates" variant="outline" size="sm">
            {t("Cek status template")}
          </ActionLink>
        ) : (
          <ActionLink href="/templates/new" size="sm">
            <Plus className="size-3.5" /> {t("Buat template")}
          </ActionLink>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{value}</dd>
    </div>
  );
}
