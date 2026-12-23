"use client";

/* Shared parts of the photo samples: navbar, buttons, cards, price, questions, footer. */
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { MotionConfig } from "framer-motion";
import { ArrowRight, Bot, CalendarClock, Check, FlaskConical, LogIn, Mail, Minus, Package, Plug, Repeat2, Tag, Tags, Timer, UserPlus, UserRoundCheck, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { ChannelBadge } from "@/components/app/channel-icon";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { MobileNav, MobileNavHeader, MobileNavMenu, MobileNavToggle, Navbar, NavBody, NavItems } from "@/components/ui/aceternity/resizable-navbar";
import { rupiah, type ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PLAN_ROWS, planValues, QUESTIONS, STEPS, TRIAL, type SamplePlan, type SampleProps } from "../content";
import { ring, soft } from "./arts";
import { FloatingContact, Footer } from "./footer";
import { Rise, SpotlightCard } from "./motion-kit";

export const wrap = "mx-auto w-full max-w-[1240px] px-5 sm:px-8";
export const section = "py-12 lg:py-16";
/** White, no border, no shadow. */
export const card = "rounded-[24px] bg-white";
const button = cn("inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 text-base font-semibold transition-colors active:translate-y-px", ring);
export const primary = cn(button, "bg-[#2347fa] text-white hover:bg-[#1a38d1]");
export const quiet = cn(button, "bg-[#e5e9f2] text-[#23263f] hover:bg-[#d8deec]");
export const white = cn(button, "bg-white text-[#2347fa] hover:bg-[#e9eeff] focus-visible:ring-white focus-visible:ring-offset-[#2347fa]");
export const h1 = "text-balance text-[38px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[52px] lg:text-[60px]";
export const h2 = "text-balance text-[30px] font-semibold leading-[1.18] tracking-[-0.025em] sm:text-[38px] lg:text-[44px]";

const PEOPLE = {
  pusing: [995, "Pemilik toko memegang kepala sambil melihat HP"],
  santai: [995, "Pemilik toko tersenyum sambil memegang teh dan HP"],
  pelanggan: [788, "Pelanggan mengetik pesan di HP"],
  tim: [1056, "Anggota tim memakai headset dan memegang laptop"],
  kuliner: [848, "Pemilik rumah makan membawa sepiring nasi"],
  dokter: [860, "Dokter memegang tablet"],
} as const;
export type PersonName = keyof typeof PEOPLE;

/** Cut-out photo. Give it a height, the width follows. */
export function Person({ name, className, first }: { name: PersonName; className?: string; first?: boolean }) {
  const [width, alt] = PEOPLE[name];
  return <Image src={`/landing-samples/${name}.png`} alt={alt} width={width} height={1300} sizes="(min-width: 1024px) 560px, 90vw" preload={first} className={cn("w-auto max-w-none select-none object-contain object-bottom", className)} />;
}

const LINKS = [
  { name: "Fitur", link: "#fitur" },
  { name: "Cara kerja", link: "#cara-kerja" },
  { name: "Harga", link: "#harga" },
  { name: "FAQ", link: "#faq" },
];

const outline = cn(button, "border border-[#2347fa]/40 text-[#2347fa] hover:bg-[#eef2fd]");

function Nav({ logoUrl, siteName }: { logoUrl: string; siteName: string }) {
  const [open, setOpen] = useState(false);
  const small = "h-10 px-4 text-[15px]";
  return (
    <Navbar className="px-3 sm:px-6">
      {/* The scrolled bar is 1080px wide, or the full row on narrower screens. */}
      <NavBody className="min-w-[min(1080px,100%)]! max-w-[1176px] border-0 bg-white py-2.5 pl-6 pr-2.5 text-[#23263f]">
        <Link href="/" aria-label={`${siteName} beranda`} className={cn("relative z-20 shrink-0 rounded", ring)}><BrandLogo logoUrl={logoUrl} siteName={siteName} size={28} /></Link>
        <NavItems items={LINKS} className="text-[15px] [&_a>div]:bg-[#eef2fd] [&_a]:rounded-full [&_a]:text-[#23263f]" />
        <div className="relative z-20 flex items-center gap-2">
          <Link href="/login" className={cn(outline, small)}><LogIn className="size-4" /> Masuk</Link>
          <Link href="/register" className={cn(primary, small)}><UserPlus className="size-4" /> Coba gratis</Link>
        </div>
      </NavBody>
      <MobileNav className="rounded-[2rem] border-0 bg-white text-[#23263f]">
        <MobileNavHeader className="px-4">
          <Link href="/" aria-label={`${siteName} beranda`} className={cn("shrink-0 rounded", ring)}><BrandLogo logoUrl={logoUrl} siteName={siteName} size={26} /></Link>
          <MobileNavToggle isOpen={open} onClick={() => setOpen(!open)} />
        </MobileNavHeader>
        <MobileNavMenu isOpen={open} onClose={() => setOpen(false)} className="top-16 rounded-[24px] border-0 bg-white p-4 text-[#23263f] shadow-[0_20px_50px_-20px_rgba(35,38,63,0.35)]">
          {LINKS.map((l) => <a key={l.link} href={l.link} onClick={() => setOpen(false)} className="w-full rounded-xl px-3 py-3 text-lg font-medium">{l.name}</a>)}
          <div className="grid w-full grid-cols-2 gap-2 pt-2">
            <Link href="/login" className={cn(outline, "px-3")}><LogIn className="size-4" /> Masuk</Link>
            <Link href="/register" className={cn(primary, "px-3")}><UserPlus className="size-4" /> Coba gratis</Link>
          </div>
        </MobileNavMenu>
      </MobileNav>
    </Navbar>
  );
}

export function Page({ ws, children }: Pick<SampleProps, "ws"> & { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative bg-[#f6f8fe] text-base leading-7 text-[#23263f] [&_section]:scroll-mt-16 [overflow-x:clip]">
        <Nav logoUrl={ws.logoUrl} siteName={ws.siteName} />
        <main>{children}</main>
        <Footer ws={ws} />
        <FloatingContact ws={ws} />
      </div>
    </MotionConfig>
  );
}

export function Actions({ className, center }: { className?: string; center?: boolean }) {
  return (
    <div className={cn("flex flex-wrap gap-3", center && "justify-center", className)}>
      <Link href="/register" className={primary}>Coba gratis <ArrowRight className="size-5" /></Link>
      <a href="#harga" className={quiet}><Tag className="size-4" /> Lihat harga</a>
    </div>
  );
}

export function Heading({ title, text, center }: { title: string; text?: string; center?: boolean }) {
  return (
    <Rise className={cn("mb-10 lg:mb-14", center && "mx-auto text-center")}>
      <h2 className={cn(h2, "max-w-[24ch]", center && "mx-auto")}>{title}</h2>
      {text && <p className={cn("mt-4 max-w-[58ch] text-pretty text-lg leading-7", soft, center && "mx-auto")}>{text}</p>}
    </Rise>
  );
}

/** Large icon on the left, short title, small grey line. */
export function IconCard({ icon, title, text, className }: { icon: React.ReactNode; title: string; text: string; className?: string }) {
  return (
    <SpotlightCard className={cn("h-full rounded-[20px] bg-white p-5", className)}>
      <div className="flex items-center gap-4">
        {icon}
        <div className="min-w-0"><h3 className="text-[17px] font-semibold leading-6">{title}</h3><p className={cn("text-pretty text-[15px] leading-5", soft)}>{text}</p></div>
      </div>
    </SpotlightCard>
  );
}

export const CHANNELS: { type: ChannelType; name: string; can: string }[] = [
  { type: "wa_official", name: "WhatsApp", can: "Chat dan broadcast" },
  { type: "instagram", name: "Instagram", can: "DM dan komentar" },
  { type: "facebook", name: "Facebook", can: "Chat dan komentar" },
  { type: "telegram", name: "Telegram", can: "Chat lewat bot toko" },
];
export const logo = (type: ChannelType) => <ChannelBadge type={type} size="lg" className="size-14 rounded-2xl [&>svg]:size-7" />;

export function Channels() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {CHANNELS.map((c, i) => <li key={c.name}><Rise delay={i * 0.06} className="h-full"><IconCard icon={logo(c.type)} title={c.name} text={c.can} /></Rise></li>)}
    </ul>
  );
}

/** Small floating card, like a message notification. */
export function ChatCard({ type, name, text, status, done, className }: { type: ChannelType; name: string; text: string; status: string; done?: boolean; className?: string }) {
  return (
    <div className={cn("flex gap-3 rounded-[18px] bg-white p-3.5 text-left text-[#23263f] shadow-[0_14px_34px_-22px_rgba(16,27,77,0.55)]", className)}>
      <ChannelBadge type={type} size="lg" className="size-10 rounded-xl [&>svg]:size-5" />
      <div className="min-w-0 flex-1 text-sm leading-5">
        <p className="truncate font-semibold">{name}</p>
        <p className={cn("line-clamp-2", soft)}>{text}</p>
        <p className={cn("mt-1.5 flex items-center gap-1.5 text-[13px] font-medium", done ? "text-[#12804a]" : "text-[#c02552]")}>{done ? <Bot className="size-4" /> : <Timer className="size-4" />}{status}</p>
      </div>
    </div>
  );
}

const EXTRAS: [LucideIcon, string, string, string][] = [
  [UserRoundCheck, "Ambil alih chat", "Bot diam saat tim membalas", "bg-[#e3eaff] text-[#2347fa]"],
  [Package, "Katalog produk", "Impor langsung dari Excel", "bg-[#fff0d1] text-[#a86400]"],
  [Tags, "Kontak dan tag", "Tersimpan saat chat masuk", "bg-[#ffe1ea] text-[#c9265e]"],
  [Repeat2, "Variasi balasan", "Kalimat tidak selalu sama", "bg-[#d9f3e4] text-[#12804a]"],
  [CalendarClock, "Jadwal broadcast", "Atur jam kirim dalam WIB", "bg-[#dff2fd] text-[#0b76ad]"],
  [Plug, "Peringatan channel putus", "Muncul di dashboard Anda", "bg-[#e3eaff] text-[#2347fa]"],
];

export function Extras({ title = "Fitur lain yang ikut siap" }: { title?: string }) {
  return (
    <section className={cn(wrap, section)}>
      <Heading title={title} center />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXTRAS.map(([Icon, name, text, tone], i) => (
          <li key={name}><Rise delay={(i % 3) * 0.06} className="h-full"><IconCard icon={<span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl", tone)}><Icon className="size-7" strokeWidth={1.9} /></span>} title={name} text={text} /></Rise></li>
        ))}
      </ul>
    </section>
  );
}

const STEP_ICONS: [LucideIcon, string][] = [[Plug, "bg-[#e3eaff] text-[#2347fa]"], [Package, "bg-[#fff0d1] text-[#a86400]"], [FlaskConical, "bg-[#d9f3e4] text-[#12804a]"]];

export function Steps({ list }: { list?: boolean }) {
  return (
    <section id="cara-kerja" className={cn(wrap, section, list && "grid gap-x-16 lg:grid-cols-[0.8fr_1.2fr]")}>
      <Heading title="Siap dipakai dalam tiga langkah" text="Tidak perlu coding. Semua diatur dari dashboard." center={!list} />
      <ol className={cn("grid gap-4", !list && "lg:grid-cols-3")}>
        {STEPS.map((s, i) => {
          const [Icon, tone] = STEP_ICONS[i];
          return (
            <li key={s.title}>
              <Rise delay={i * 0.08} className={cn(card, "h-full p-6 lg:p-8", list && "flex gap-5 lg:gap-7")}>
                <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl", tone)}><Icon className="size-7" strokeWidth={1.9} /></span>
                <div className={cn(!list && "mt-6")}><h3 className="text-xl font-semibold leading-7">{i + 1}. {s.title}</h3><p className={cn("mt-2 text-pretty", soft)}>{s.text}</p></div>
              </Rise>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Value({ v }: { v: string | boolean }) {
  if (typeof v === "string") return v;
  return v ? <><Check className="inline size-5 text-current" strokeWidth={2.5} /><span className="sr-only">Ya</span></> : <><Minus className="inline size-5 opacity-50" /><span className="sr-only">Tidak</span></>;
}
const per = (p: SamplePlan) => `per ${p.period === "year" ? "tahun" : "bulan"}`;

export function Price({ plans, table }: { plans: SamplePlan[]; table?: boolean }) {
  const compare = table && plans.length === 3;
  return (
    <section id="harga" className={cn(wrap, section)}>
      <Heading title="Harga jelas per bulan" text={`${TRIAL}. Paket dipilih setelah masa coba selesai.`} center />
      {compare && <PriceTable plans={plans} />}
        {plans.length === 0 && (
          <div className={cn(card, "mx-auto max-w-[520px] p-8 text-center")}>
            <p className={soft}>Daftar harga sedang tidak bisa ditampilkan. Hubungi kami untuk menanyakan paket.</p>
            <Link href="/contact" className={cn(primary, "mt-5")}><Mail className="size-4" /> Hubungi kami</Link>
          </div>
        )}
        <div className={cn("mx-auto grid gap-4", plans.length === 1 && "max-w-[420px]", plans.length === 2 && "max-w-[820px] lg:grid-cols-2", plans.length > 2 && "lg:grid-cols-3", compare && "lg:hidden")}>
          {plans.map((p, i) => {
            const on = p.highlight;
            const dim = on ? "text-[#e1e7ff]" : soft;
            return (
              <Rise key={p.id} delay={i * 0.08} className={cn("rounded-[24px] p-6 lg:p-8", on ? "bg-[#2347fa] text-white" : "bg-white")}>
                <h3 className="flex h-8 items-center justify-between text-2xl font-semibold">{p.name}{on && <span className="rounded-full bg-[#ffcb66] px-3 py-1 text-sm font-medium leading-5 text-[#3a2300]">Populer</span>}</h3>
                <p className={cn("mt-2 leading-6 lg:min-h-12", dim)}>{p.description}</p>
                <p className="mt-6 whitespace-nowrap text-[40px] font-semibold leading-none tracking-[-0.035em] tabular-nums">{p.priceIdr ? rupiah(p.priceIdr) : "Hubungi kami"}</p>
                {p.priceIdr > 0 && <p className={cn("mt-2", dim)}>{per(p)}</p>}
                <Link href={p.priceIdr ? "/register" : "/contact"} className={cn(on ? white : quiet, "mt-6 w-full")}>{p.priceIdr ? <><UserPlus className="size-4" /> Pilih {p.name}</> : <><Mail className="size-4" /> Hubungi kami</>}</Link>
                <dl className="mt-6 text-[15px] leading-6">
                  {planValues(p).map((r) => <div key={r.label} className={cn("flex items-center justify-between gap-4 border-t py-2.5", on ? "border-white/25" : "border-[#e9edf7]")}><dt className={dim}>{r.label}</dt><dd className="shrink-0 font-semibold"><Value v={r.value} /></dd></div>)}
                </dl>
              </Rise>
            );
          })}
        </div>
        <p className={cn("mx-auto mt-6 max-w-[60ch] text-pretty text-center text-[15px] leading-6", soft)}>Pesan template WhatsApp, misalnya promo, dikenai biaya oleh Meta di luar harga paket.</p>
    </section>
  );
}

function PriceTable({ plans }: { plans: SamplePlan[] }) {
  const values = plans.map(planValues);
  return (
    <Rise className={cn(card, "hidden p-5 lg:block")}>
      <table className="w-full border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <td className="w-[31%] p-5 align-bottom"><p className={cn("max-w-[24ch] leading-6", soft)}>Bandingkan isi tiap paket</p></td>
            {plans.map((p) => (
              <th key={p.id} scope="col" className={cn("rounded-t-[20px] p-5 align-top font-normal", p.highlight && "bg-[#eef2fd]")}>
                <span className="flex h-7 items-center gap-2 text-lg font-semibold">{p.name}{p.highlight && <span className="rounded-full bg-[#ffcb66] px-2.5 text-[13px] font-medium leading-6 text-[#3a2300]">Populer</span>}</span>
                <span className="mt-2 block whitespace-nowrap text-[28px] font-semibold leading-9 tracking-[-0.03em] tabular-nums">{p.priceIdr ? rupiah(p.priceIdr) : "Hubungi kami"}</span>
                {p.priceIdr > 0 && <span className={cn("block text-sm leading-5", soft)}>{per(p)}</span>}
                <Link href="/register" className={cn(p.highlight ? primary : quiet, "mt-4 h-11 w-full px-4 text-[15px]")}><UserPlus className="size-4" /> Pilih {p.name}</Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLAN_ROWS.map((l, r) => (
            <tr key={l.label}>
              <th scope="row" className={cn("border-t border-[#e9edf7] px-5 py-3 font-normal", soft)}>{l.label}</th>
              {values.map((v, i) => <td key={i} className={cn("border-t border-[#e9edf7] px-5 py-3 font-medium", plans[i].highlight && "border-[#dbe3fb] bg-[#eef2fd]", r === PLAN_ROWS.length - 1 && "rounded-b-[20px]")}><Value v={v[r].value} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Rise>
  );
}

export function Questions({ email }: { email: string }) {
  return (
    <section id="faq" className={cn(wrap, section, "grid gap-x-16 lg:grid-cols-[0.8fr_1.2fr]")}>
      <div className="mb-8">
        <h2 className={h2}>Yang sering ditanya</h2>
        {email && <p className={cn("mt-4 text-lg", soft)}>Ada pertanyaan lain?<a href={`mailto:${email}`} className={cn("mt-1 flex w-fit items-center gap-2 rounded font-medium text-[#2347fa] underline underline-offset-4", ring)}><Mail className="size-5" /> {email}</a></p>}
      </div>
      <Accordion multiple={false} defaultValue={["faq-0"]} className="grid gap-3">
        {QUESTIONS.map((f, i) => (
          <AccordionItem key={f.q} value={`faq-${i}`} className="rounded-[20px] border-0! bg-white px-5 lg:px-6">
            <AccordionTrigger className="items-center gap-4 py-4.5 text-[17px] font-semibold leading-6 hover:no-underline [&_svg]:size-5!">{f.q}</AccordionTrigger>
            <AccordionContent className={cn("max-w-[64ch] pb-5 text-base leading-7", soft)}>{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

/** Closing panel. The person stands on its lower edge. */
export function Closing({ person, title, text }: { person: PersonName; title: string; text: string }) {
  return (
    <section className={cn(wrap, "pb-10 pt-24 lg:pt-32")}>
      <div className="relative grid rounded-[32px] bg-[#2347fa] text-white lg:min-h-[400px] lg:grid-cols-[1.25fr_1fr]">
        <div className="self-center px-6 pt-10 sm:px-10 lg:py-14 lg:pl-16 lg:pr-0">
          <h2 className={cn(h2, "lg:text-[52px]")}>{title}</h2>
          <p className="mt-4 max-w-[44ch] text-pretty text-lg leading-7 text-[#e1e7ff]">{text}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className={white}>Coba gratis <ArrowRight className="size-5" /></Link>
            <Link href="/contact" className={cn(button, "bg-[#1a38d1] text-white hover:bg-[#142da9] focus-visible:ring-white focus-visible:ring-offset-[#2347fa]")}><Mail className="size-4" /> Hubungi kami</Link>
          </div>
        </div>
        <div className="relative mt-8 h-[320px] lg:mt-0 lg:h-auto">
          <Person name={person} className="absolute bottom-0 left-1/2 h-full -translate-x-1/2 lg:h-[480px]" />
        </div>
      </div>
    </section>
  );
}
