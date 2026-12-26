"use client";

import { Input } from "@/components/ui/input";
import { useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Link2, MessageCircle, Check } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Req } from "@/components/ui/label";
import { SectionCard } from "@/components/app/section-card";
import { useT } from "@/components/i18n-provider";

function CopyBtn({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const t = useT();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          gooeyToast.success(t("Disalin"));
          setTimeout(() => setCopied(false), 1500);
        } catch {
          gooeyToast.error(t("Gagal menyalin"));
        }
      }}
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium hover:bg-muted/50"
    >
      {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />} {t("Salin")}
    </button>
  );
}

export function AcquireTools({ slug }: { slug: string }) {
  const [origin, setOrigin] = useState("");
  const t = useT();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- baca window.location setelah mount (hindari mismatch SSR)
  useEffect(() => setOrigin(window.location.origin), []);
  const optInUrl = origin ? `${origin}/opt-in/${slug}` : `…/opt-in/${slug}`;

  const [wa, setWa] = useState("");
  const [msg, setMsg] = useState("Halo, saya mau tanya produk.");
  const waLink = useMemo(() => {
    const digits = wa.replace(/[^0-9]/g, "");
    if (!digits) return "";
    return `https://wa.me/${digits}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
  }, [wa, msg]);

  const inputCls =
    "h-11 w-full text-sm";

  return (
    <div className="space-y-5">
      <SectionCard
        title={
          <span className="flex items-center gap-2">
            <Link2 className="size-5 text-brand-blue" /> {t("Form Opt-in")}
          </span>
        }
        description={
          <>{t("Bagikan tautan ini. Kontak yang mengisi otomatis tercatat opted-in (boleh dikirimi broadcast).")}</>
        }
      >
        <div className="flex gap-2">
          <Input readOnly value={optInUrl} className={`${inputCls} font-mono text-xs`} onFocus={(e) => e.target.select()} />
          <CopyBtn value={optInUrl} />
          <a
            href={optInUrl}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium hover:bg-muted/50"
          >
            <ExternalLink className="size-4" /> {t("Buka")}
          </a>
        </div>
      </SectionCard>

      <SectionCard
        title={
          <span className="flex items-center gap-2">
            <MessageCircle className="size-5 text-[#25d366]" /> Click-to-WhatsApp
          </span>
        }
        description={t("Buat tautan wa.me dengan pesan pembuka. Pasang di bio/iklan/website.")}
        contentClassName="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wa" className="mb-1.5 block text-sm font-medium text-foreground">{t("Nomor WhatsApp bisnis")} <Req /></label>
            <Input id="wa" value={wa} onChange={(e) => setWa(e.target.value)} inputMode="tel" placeholder="6281234567890" className={inputCls} />
          </div>
          <div>
            <label htmlFor="msg" className="mb-1.5 block text-sm font-medium text-foreground">{t("Pesan pembuka")}</label>
            <Input id="msg" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t("Halo, saya mau tanya…")} className={inputCls} />
          </div>
        </div>
        {waLink ? (
          <div className="flex gap-2">
            <Input readOnly value={waLink} className={`${inputCls} font-mono text-xs`} onFocus={(e) => e.target.select()} />
            <CopyBtn value={waLink} />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t("Masukkan nomor untuk membuat tautan.")}</p>
        )}
      </SectionCard>
    </div>
  );
}
