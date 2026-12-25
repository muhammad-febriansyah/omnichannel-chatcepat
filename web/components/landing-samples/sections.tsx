"use client";

/* Page sections shared by the three samples: header, tables, pricing, FAQ, footer. */
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, LogIn, Mail, Menu, Package, Plug, Repeat2, Tags, Timer, Upload, UserPlus, UserRoundCheck, X, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { ChannelBadge } from "@/components/app/channel-icon";
import { FAQS } from "@/components/landing/faq";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PLATFORM_LOGO } from "@/lib/web-settings";
import { rupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CHANNEL_ROWS, PLAN_LIMITS, SECURITY, STEPS, TRIAL, USES, type SamplePlan } from "./content";
import { ring, soft, Yes } from "./screens";

const line = "border-[#d8dfec]";
export const wrap = "mx-auto w-full max-w-[1200px] px-5 sm:px-8";
export const section = cn(wrap, "scroll-mt-20 py-16 sm:py-24");
export const h2 = "text-balance text-[28px] font-semibold leading-[1.2] tracking-[-0.015em] sm:text-4xl";
export const lead = cn("mt-4 max-w-[60ch] text-pretty text-base leading-7 sm:text-lg", soft);
const button = cn("inline-flex h-12 items-center justify-center gap-2 rounded-[10px] px-5 text-[15px] font-semibold transition-colors active:translate-y-px", ring);
export const primary = cn(button, "bg-[#3a56d4] text-white hover:bg-[#2f49bd]");
export const secondary = cn(button, "border border-[#cfd6ea] bg-[#fbfcfe] text-brand-navy hover:bg-[#eaeef6]");
export const onDark = cn(button, "bg-[#fbfcfe] text-brand-navy hover:bg-[#dfe6f4]");
export const onDarkQuiet = cn(button, "border border-white/40 text-white hover:bg-white/10");

const LINKS = [
  ["#fitur", "Fitur"],
  ["#channel", "Channel"],
  ["#harga", "Harga"],
  ["#faq", "FAQ"],
];

export function SiteHeader({ logoUrl, siteName, dark = false }: { logoUrl: string; siteName: string; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const link = cn("rounded text-[15px] font-medium", ring, dark ? "hover:text-[#a9d9ff]" : "hover:text-[#3a56d4]");
  return (
    <header className={cn("relative z-20", dark ? "bg-[#161d45] text-white" : cn("border-b bg-[#f3f5fa] text-brand-navy", line))}>
      <div className={cn(wrap, "flex h-[72px] items-center gap-4 md:gap-6 lg:gap-10")}>
        <Link href="/" aria-label={siteName} className={cn("rounded", ring)}>
          <BrandLogo logoUrl={dark && logoUrl === PLATFORM_LOGO ? "/logo-white.png" : logoUrl} siteName={siteName} variant={dark ? "white" : "dark"} size={32} />
        </Link>
        <nav aria-label="Utama" className="hidden flex-1 gap-6 md:flex lg:gap-8">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className={link}>{label}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className={cn(link, "hidden h-10 items-center gap-2 px-3 sm:inline-flex")}>
            <LogIn className="size-4" /> Masuk
          </Link>
          <Link href="/register" className={cn(dark ? onDark : primary, "h-10 shrink-0 whitespace-nowrap px-4 text-sm max-[379px]:hidden")}>
            <UserPlus className="size-4" /> Coba gratis
          </Link>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            className={cn("grid size-10 place-items-center rounded-[10px] border md:hidden", ring, dark ? "border-white/30" : line)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Menu" className={cn("absolute inset-x-0 top-full border-b md:hidden", dark ? "border-white/15 bg-[#161d45]" : cn("bg-[#fbfcfe]", line))}>
          <div className={cn(wrap, "flex flex-col py-2")}>
            {[...LINKS, ["/login", "Masuk"]].map(([href, label]) => (
              <a key={href} href={href} onClick={() => setOpen(false)} className={cn(link, "py-3")}>{label}</a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}

/** Bold term and one line of detail, used beside every product view. */
export function Facts({ items, className }: { items: [string, string][]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-[#d8dfec] border-y", line, className)}>
      {items.map(([k, v]) => (
        <div key={k} className="py-3.5 text-[15px] leading-6">
          <dt className="font-semibold">{k}</dt>
          <dd className={soft}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ChannelTable() {
  const cols = ["Cara menghubungkan", "Chat dan AI", "Komentar", "Broadcast"];
  return (
    <>
      <table className="hidden w-full border-collapse text-left text-[15px] leading-6 md:table">
        <caption className="sr-only">Kemampuan tiap channel</caption>
        <thead>
          <tr className={cn("border-b text-sm", line, soft)}>
            <th scope="col" className="py-3 pr-6 font-medium">Channel</th>
            {cols.map((c) => <th key={c} scope="col" className="py-3 pr-6 font-medium last:pr-0">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {CHANNEL_ROWS.map((r) => (
            <tr key={r.name} className={cn("border-b align-top", line)}>
              <th scope="row" className="w-[24%] py-4 pr-6 font-semibold">
                <span className="flex items-center gap-3"><ChannelBadge type={r.type} size="md" />{r.name}</span>
              </th>
              <td className="w-[26%] py-4 pr-6">{r.connect}</td>
              <td className="w-[12%] py-4 pr-6"><Yes on /></td>
              <td className="w-[18%] py-4 pr-6">{r.comment || <Yes on={false} />}</td>
              <td className="py-4">{r.broadcast || <Yes on={false} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className={cn("divide-y divide-[#d8dfec] border-y md:hidden", line)}>
        {CHANNEL_ROWS.map((r) => (
          <li key={r.name} className="py-4 text-[15px] leading-6">
            <span className="flex items-center gap-3 font-semibold"><ChannelBadge type={r.type} size="md" />{r.name}</span>
            <dl className="mt-2 grid grid-cols-[104px_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className={soft}>Hubungkan</dt><dd>{r.connect}</dd>
              <dt className={soft}>Chat dan AI</dt><dd>Ya</dd>
              <dt className={soft}>Komentar</dt><dd>{r.comment || "Tidak"}</dd>
              <dt className={soft}>Broadcast</dt><dd>{r.broadcast || "Tidak"}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

const MORE: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: UserRoundCheck, title: "Ambil alih chat", text: "Begitu tim membalas, bot diam. Bot aktif lagi setelah 3 jam tanpa balasan tim." },
  { icon: Package, title: "Katalog produk", text: "Impor dari Excel. Pelanggan mengetik “katalog”, foto dan harga terkirim." },
  { icon: Tags, title: "Kontak dan tag", text: "Kontak tersimpan otomatis saat chat masuk. Beri tag untuk memilih penerima promo." },
  { icon: Repeat2, title: "Variasi balasan", text: "Tulis beberapa versi kalimat supaya balasan otomatis tidak selalu sama." },
  { icon: Timer, title: "Batas 24 jam WhatsApp", text: "Sisa waktu balas gratis terlihat di chat. Setelah lewat, gunakan template." },
  { icon: Upload, title: "Impor kontak", text: "Unggah daftar kontak milik Anda. Nomor ganda langsung ditandai." },
  { icon: Bot, title: "Balas otomatis per akun", text: "Nyalakan di Instagram saja, atau di semua akun sekaligus." },
  { icon: Plug, title: "Peringatan channel putus", text: "Dashboard memberi tahu saat ada channel yang perlu disambungkan ulang." },
];

export function MoreFeatures() {
  return (
    <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
      {MORE.map(({ icon: Icon, title, text }) => (
        <li key={title} className="text-[15px] leading-6">
          <Icon className="size-5 text-[#3a56d4]" strokeWidth={1.75} />
          <h3 className="mt-3 font-semibold">{title}</h3>
          <p className={cn("mt-1", soft)}>{text}</p>
        </li>
      ))}
    </ul>
  );
}

export function UseTable() {
  return (
    <ul className={cn("divide-y divide-[#d8dfec] border-y", line)}>
      {USES.map((u) => (
        <li key={u.who} className="grid gap-x-8 gap-y-1 py-5 leading-7 md:grid-cols-[200px_1fr_1.4fr]">
          <h3 className="font-semibold">{u.who}</h3>
          <p>{u.ask}</p>
          <p className={soft}>{u.does}</p>
        </li>
      ))}
    </ul>
  );
}

export function StepList({ className }: { className?: string }) {
  return (
    <ol className={cn("grid gap-8 md:grid-cols-3", className)}>
      {STEPS.map((s, i) => (
        <li key={s.title} className="leading-7">
          <span className="grid size-9 place-items-center rounded-full bg-[#3a56d4] text-[15px] font-semibold text-white">{i + 1}</span>
          <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
          <p className={cn("mt-1", soft)}>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

export function SecurityList({ className }: { className?: string }) {
  return (
    <ul className={cn("grid gap-x-12 gap-y-7 sm:grid-cols-2", className)}>
      {SECURITY.map((s) => (
        <li key={s.title} className="leading-7">
          <h3 className="font-semibold">{s.title}</h3>
          <p className={soft}>{s.text}</p>
        </li>
      ))}
    </ul>
  );
}

const price = (p: SamplePlan) => (p.priceIdr ? rupiah(p.priceIdr) : "Hubungi kami");
const per = (p: SamplePlan) => (p.priceIdr ? `per ${p.period === "year" ? "tahun" : "bulan"}` : "");

function Limit({ value }: { value: string | boolean }) {
  return typeof value === "string" ? <>{value}</> : <Yes on={value} />;
}

/** One table on desktop, one block per plan on phones. */
export function Pricing({ plans }: { plans: SamplePlan[] }) {
  // The limits table only fits the three standard plans; otherwise show each plan's own list.
  const standard = plans.length === 3;
  return (
    <section id="harga" className={section}>
      <h2 className={h2}>Harga dan isi paket</h2>
      <p className={lead}>{TRIAL}. Pilih paket setelah masa coba selesai.</p>
      {standard && (
        <table className="mt-10 hidden w-full table-fixed border-separate border-spacing-0 text-left text-[15px] leading-6 md:table">
          <caption className="sr-only">Perbandingan isi paket</caption>
          <thead>
            <tr className="align-top">
              <td className="w-[28%]" />
              {plans.map((p) => (
                <th key={p.id} scope="col" className={cn("px-6 pb-6 pt-6 font-normal", p.highlight && "rounded-t-2xl bg-[#e3e9f8]")}>
                  <span className="flex items-center gap-2 text-lg font-semibold">
                    {p.name}
                    {p.highlight && <span className="rounded bg-[#3a56d4] px-2 py-0.5 text-xs font-medium text-white">Populer</span>}
                  </span>
                  <span className="mt-3 block text-[28px] font-semibold leading-8 tabular-nums">{price(p)}</span>
                  <span className={cn("block text-sm", soft)}>{per(p)}</span>
                  <span className={cn("mt-3 block min-h-12 text-sm leading-6", soft)}>{p.description}</span>
                  <Link href="/register" className={cn(p.highlight ? primary : secondary, "mt-4 h-11 w-full")}>
                    <UserPlus className="size-4" /> Pilih {p.name}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PLAN_LIMITS.map((l, r) => (
              <tr key={l.label}>
                <th scope="row" className={cn("border-t py-3.5 pr-4 font-medium", line)}>{l.label}</th>
                {plans.map((p, i) => (
                  <td key={p.id} className={cn("border-t px-6 py-3.5 tabular-nums", line, p.highlight && "border-[#cbd6f0] bg-[#e3e9f8]", p.highlight && r === PLAN_LIMITS.length - 1 && "rounded-b-2xl")}>
                    <Limit value={l.values[i]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className={cn("mt-8 grid gap-4", standard ? "md:hidden" : "md:grid-cols-3")}>
        {plans.map((p, i) => (
          <div key={p.id} className={cn("rounded-2xl border p-5", p.highlight ? "border-[#3a56d4] bg-[#e3e9f8]" : line)}>
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="text-right">
                <span className="block text-xl font-semibold tabular-nums">{price(p)}</span>
                <span className={cn("block text-sm", soft)}>{per(p)}</span>
              </p>
            </div>
            <dl className="mt-4 text-sm leading-6">
              {standard
                ? PLAN_LIMITS.map((l) => (
                    <div key={l.label} className={cn("flex justify-between gap-4 border-t py-2", p.highlight ? "border-[#cbd6f0]" : line)}>
                      <dt>{l.label}</dt>
                      <dd className="shrink-0 font-medium"><Limit value={l.values[i]} /></dd>
                    </div>
                  ))
                : p.features.map((f) => <div key={f} className={cn("border-t py-2", line)}><dt>{f}</dt></div>)}
            </dl>
            <Link href="/register" className={cn(p.highlight ? primary : secondary, "mt-4 w-full")}>
              <UserPlus className="size-4" /> Pilih {p.name}
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Faq({ email }: { email: string }) {
  return (
    <section id="faq" className={cn(section, "grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.8fr]")}>
      <div>
        <h2 className={h2}>Pertanyaan umum</h2>
        {email && (
          <p className={cn("mt-4 leading-7", soft)}>
            Belum terjawab? Tulis ke{" "}
            <a href={`mailto:${email}`} className={cn("rounded font-medium text-[#3a56d4] underline underline-offset-4", ring)}>{email}</a>
          </p>
        )}
      </div>
      <Accordion multiple={false} defaultValue={["faq-0"]} className={cn("border-y", line)}>
        {FAQS.map((f, i) => (
          <AccordionItem key={f.q} value={`faq-${i}`} className={line}>
            <AccordionTrigger className="gap-4 py-4 text-base font-semibold hover:no-underline">{f.q}</AccordionTrigger>
            <AccordionContent className={cn("max-w-[64ch] pb-5 text-[15px] leading-7", soft)}>{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

export function Closing({ title, text, className }: { title: string; text: string; className?: string }) {
  return (
    <section className={cn("text-white", className)}>
      <div className={cn(wrap, "flex flex-col gap-8 py-14 sm:py-16 lg:flex-row lg:items-center lg:justify-between")}>
        <div>
          <h2 className={h2}>{title}</h2>
          <p className="mt-3 max-w-[56ch] leading-7 text-white/85">{text}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Link href="/register" className={onDark}>Coba gratis 14 hari <ArrowRight className="size-4" /></Link>
          <Link href="/contact" className={onDarkQuiet}><Mail className="size-4" /> Hubungi kami</Link>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter({ siteName, logoUrl }: { siteName: string; logoUrl: string }) {
  const groups: [string, string[][]][] = [
    ["Produk", LINKS],
    ["Akun", [["/register", "Daftar"], ["/login", "Masuk"], ["/contact", "Kontak"]]],
    ["Legal", [["/privacy", "Kebijakan privasi"], ["/terms", "Syarat & ketentuan"], ["/data-deletion", "Penghapusan data"]]],
  ];
  return (
    <footer className="text-[15px]">
      <div className={cn(wrap, "grid gap-10 py-12 sm:grid-cols-[1.6fr_1fr_1fr_1fr]")}>
        <div>
          <BrandLogo logoUrl={logoUrl} siteName={siteName} size={30} />
          <p className={cn("mt-4 max-w-[34ch] leading-7", soft)}>Inbox, AI Agent, dan broadcast untuk WhatsApp, Instagram, Facebook, dan Telegram.</p>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <p className="font-semibold">{title}</p>
            <ul className="mt-3 flex flex-col gap-2.5">
              {links.map(([href, label]) => (
                <li key={href}><a href={href} className={cn("rounded hover:text-[#3a56d4]", soft, ring)}>{label}</a></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className={cn(wrap, "border-t py-6 text-sm", line, soft)}>© {new Date().getFullYear()} {siteName}</p>
    </footer>
  );
}
