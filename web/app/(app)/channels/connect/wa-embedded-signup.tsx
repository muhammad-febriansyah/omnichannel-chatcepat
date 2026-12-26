"use client";

import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/action-error";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Script from "next/script";
import { unstable_rethrow } from "next/navigation";
import { Check, ChevronDown, Loader2, ShieldCheck, MessageCircle, KeyRound, Smartphone, Sparkles } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { connectWhatsAppEmbedded } from "@/lib/actions";
import { ChannelIcon } from "@/components/app/channel-icon";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

// FB JS SDK global (di-load via next/script).
declare global {
  interface Window {
    FB?: {
      init: (opts: Record<string, unknown>) => void;
      login: (cb: (resp: { authResponse?: { code?: string } }) => void, opts: Record<string, unknown>) => void;
    };
    fbAsyncInit?: () => void;
  }
}

const APP_ID = process.env.NEXT_PUBLIC_FB_APP_ID ?? "";
const CONFIG_ID = process.env.NEXT_PUBLIC_WA_CONFIG_ID ?? "";
const GRAPH_VERSION = process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v23.0";

// bizApp = nomor dari aplikasi WhatsApp Business: Meta tidak mengirim phone_number_id.
type SignupSession = { wabaId?: string; phoneNumberId?: string; bizApp?: boolean };
const isComplete = (s: SignupSession) => Boolean(s.wabaId && (s.phoneNumberId || s.bizApp));

// Event FINISH (sessionInfo) bisa tiba sesudah callback FB.login → tunggu sebentar.
async function waitForSession(ref: { current: SignupSession }, ms = 4000): Promise<SignupSession> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (isComplete(ref.current)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return ref.current;
}

const EXISTING_POINTS = [
  "Nomor harus aktif di aplikasi WhatsApp Business versi terbaru. Masih WhatsApp biasa? Pindahkan dulu ke WhatsApp Business.",
  "Chat dari HP tetap jalan dan gratis. Balasan dari HP ikut tampil di Inbox, dan bot diam 3 jam di chat itu.",
  "Matikan pesan salam dan pesan di luar jam kerja di HP. Pesan itu bisa dianggap balasan Anda sehingga bot diam.",
  "Di HP, daftar siaran, pesan sementara, dan pesan sekali lihat dimatikan oleh Meta. Grup tidak masuk ke ChatCepat.",
  "Buka aplikasinya minimal sekali dalam 14 hari supaya sambungan tidak putus.",
  "Balas otomatis mati dulu supaya kontak lama tidak langsung dibalas bot. Nyalakan di menu Channel kalau sudah siap.",
];

const REJECTED_STEPS = [
  "Perbarui aplikasi WhatsApp Business di HP, lalu coba lagi.",
  "Nomor masih tersambung ke penyedia lain? Di HP buka Setelan > Akun > Platform Bisnis, lalu putuskan akunnya.",
  "Nomor tertaut ke Facebook Page? Buka Setelan Page > WhatsApp, lalu hapus nomornya.",
  "Muncul pesan gagal saat memasangkan? Cadangkan chat, pasang ulang WhatsApp Business, lalu ulangi.",
  "Masih ditolak? Meta belum mengizinkan nomor itu. Pakai nomor lain.",
];

export function WaEmbeddedSignup() {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [pending, start] = useTransition();
  // PIN verifikasi dua langkah (6 digit). Wajib bila nomor belum ter-register di Cloud API.
  const [pin, setPin] = useState("");
  // sessionInfo (waba_id, phone_number_id) datang via window 'message' event, terpisah dari code.
  const session = useRef<SignupSession>({});
  // Hanya mengatur penjelasan di halaman ini; pilihan sebenarnya dibuat di jendela Meta.
  const [existing, setExisting] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  // Init FB SDK setelah script load.
  const initSdk = useCallback(() => {
    if (!window.FB || !APP_ID) return;
    window.FB.init({ appId: APP_ID, autoLogAppEvents: true, xfbml: false, version: GRAPH_VERSION });
    setReady(true);
  }, []);

  useEffect(() => {
    window.fbAsyncInit = initSdk;
    // SDK mungkin sudah ter-load (navigasi balik) → init di microtask agar tak setState
    // sinkron di dalam body effect.
    if (window.FB) queueMicrotask(initSdk);
  }, [initSdk]);

  // Tangkap sessionInfo dari Embedded Signup (FINISH = sukses, CANCEL/ERROR = batal).
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (
        event.origin !== "https://www.facebook.com" &&
        event.origin !== "https://web.facebook.com"
      ) {
        return;
      }
      try {
        const data = JSON.parse(event.data);
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (data.event === "FINISH" || data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
          session.current = {
            wabaId: data.data?.waba_id,
            phoneNumberId: data.data?.phone_number_id,
            bizApp: data.event !== "FINISH",
          };
        } else if (data.event === "CANCEL" || data.event === "ERROR") {
          session.current = {};
          if (data.event === "ERROR" || data.data?.error_message) setShowHelp(true);
        }
      } catch {
        /* pesan non-JSON dari FB → abaikan */
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function launch() {
    if (!window.FB || !ready) {
      gooeyToast.error(t("SDK Facebook belum siap, tunggu sebentar"));
      return;
    }
    if (!CONFIG_ID) {
      gooeyToast.error(t("Konfigurasi WhatsApp belum di-set (NEXT_PUBLIC_WA_CONFIG_ID)"));
      return;
    }
    if (pin && !/^\d{6}$/.test(pin)) {
      gooeyToast.error(t("PIN harus 6 digit angka"));
      return;
    }
    setLaunching(true);
    session.current = {};
    window.FB.login(
      (resp) => {
        setLaunching(false);
        const code = resp?.authResponse?.code;
        if (!code) {
          gooeyToast.error(t("Login WhatsApp dibatalkan"));
          return;
        }
        start(async () => {
          const done = await waitForSession(session);
          const { wabaId, phoneNumberId } = done;
          if (!wabaId || !isComplete(done)) {
            gooeyToast.error(t("Nomor/WABA belum terpilih. Ulangi dan selesaikan langkahnya."));
            return;
          }
          try {
            await connectWhatsAppEmbedded({ code, wabaId, phoneNumberId, pin: pin || undefined });
            gooeyToast.success(t("WhatsApp terhubung"));
            window.location.href = "/channels?connected=1";
          } catch (e) {
            // redirect() (mis. dari requireSession) melempar NEXT_REDIRECT → biar Next handle.
            unstable_rethrow(e);
            gooeyToast.error(errorMessage(e) ?? t("Gagal menghubungkan WhatsApp"));
          }
        });
      },
      {
        config_id: CONFIG_ID,
        response_type: "code",
        override_default_response_type: true,
        // Jendela Meta menawarkan dua pilihan: nomor baru, atau nomor yang sudah aktif di
        // aplikasi WhatsApp Business (coexistence).
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
      },
    );
  }

  const busy = launching || pending;
  const steps = existing
    ? [
        t("Klik tombol di bawah, lalu login Facebook & pilih akun bisnis"),
        t("Pilih \"Connect your existing WhatsApp Business App\", lalu masukkan nomornya"),
        t("Buka pesan dari Facebook Business di HP, lalu scan QR yang tampil di layar"),
        t("Selesai — nomor dipakai di HP dan ChatCepat sekaligus"),
      ]
    : [
        t("Klik tombol di bawah, lalu login Facebook & pilih akun bisnis"),
        t("Pilih \"Start with a new phone number\", lalu masukkan nomor & kode OTP"),
        t("Selesai — pesan masuk langsung ke inbox"),
      ];
  const kinds = [
    { value: true, icon: Smartphone, title: t("Nomor yang sudah aktif"), desc: t("Tetap dipakai di HP") },
    { value: false, icon: Sparkles, title: t("Nomor baru"), desc: t("Tidak sedang aktif di WhatsApp") },
  ];

  return (
    <div className="space-y-4">
      <Script
        src="https://connect.facebook.net/en_US/sdk.js"
        strategy="afterInteractive"
        onLoad={initSdk}
      />

      <div role="radiogroup" aria-label={t("Nomor yang akan dihubungkan")} className="grid grid-cols-2 gap-2">
        {kinds.map((k) => (
          <button
            key={k.title}
            type="button"
            role="radio"
            aria-checked={existing === k.value}
            onClick={() => setExisting(k.value)}
            className={cn(
              "flex flex-col items-start gap-1 rounded-xl border p-3 text-left outline-none transition focus-visible:ring-3 focus-visible:ring-ring/50",
              existing === k.value ? "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-500/20 dark:bg-emerald-500/10" : "border-border hover:bg-muted/50",
            )}
          >
            <k.icon className={cn("size-4", existing === k.value ? "text-emerald-600" : "text-muted-foreground")} />
            <span className="text-sm font-semibold">{k.title}</span>
            <span className="text-xs text-muted-foreground">{k.desc}</span>
          </button>
        ))}
      </div>

      <ol className="space-y-2.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3 text-sm">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              {i + 1}
            </span>
            <span className="leading-snug text-muted-foreground">{s}</span>
          </li>
        ))}
      </ol>

      {existing ? (
        <div className="rounded-xl bg-muted/50 p-3.5">
          <p className="mb-2 text-sm font-medium">{t("Baca dulu sebelum menghubungkan")}</p>
          <ul className="space-y-1.5">
            {EXISTING_POINTS.map((p) => (
              <li key={p} className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                <span>{t(p)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div>
          <label htmlFor="wa-pin" className="mb-1.5 block text-sm font-medium">
            {t("PIN verifikasi dua langkah")} <span className="text-muted-foreground">{t("(untuk nomor baru)")}</span>
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="wa-pin"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              placeholder={t("6 digit")}
              className="h-11 w-full pl-11 pr-4 font-mono text-sm"
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t("Nomor yang belum aktif di Cloud API akan didaftarkan dengan PIN ini. Kalau nomor sudah punya PIN, isi PIN yang sama.")}
          </p>
        </div>
      )}

      <button
        onClick={launch}
        disabled={busy}
        className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#25d366] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1ebe5b] active:scale-[0.99] disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <ChannelIcon type="wa_official" className="size-5" />}
        {busy ? t("Menghubungkan…") : t("Hubungkan WhatsApp")}
      </button>

      <details open={showHelp} onToggle={(e) => setShowHelp(e.currentTarget.open)} className="group rounded-xl border border-border px-3.5 py-2.5">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          {t("Nomor ditolak Meta?")}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
          {REJECTED_STEPS.map((p) => (
            <li key={p}>{t(p)}</li>
          ))}
        </ol>
      </details>

      <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-snug text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <span>{t("Resmi via Meta WhatsApp Cloud API. Butuh akun WhatsApp Business & metode pembayaran aktif di Meta.")}</span>
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
        <MessageCircle className="size-3" />
        {t("Gratis menerima & membalas pesan dalam 24 jam. Kirim template berbayar.")}
      </div>
    </div>
  );
}
