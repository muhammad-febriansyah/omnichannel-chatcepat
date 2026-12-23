"use client";

/* Footer, back to top and floating contact. All contact data comes from the website settings. */
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import { ArrowUp, Clock, Mail, MapPin, MessageCircle, MessageSquareText, Phone, X } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { ChannelBadge } from "@/components/app/channel-icon";
import { SOCIAL_ICONS } from "@/components/app/social-icons";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { copyrightText, socialLinks, telHref, waLink, type SocialKey, type WebSettings } from "@/lib/web-settings";
import { ring, soft } from "./arts";

const COLUMNS: [string, [string, string][]][] = [
  ["Fitur", [["#fitur-ai", "AI Agent"], ["#fitur-komentar", "Komentar ke DM"], ["#fitur-alur", "Alur otomatis"], ["#fitur-broadcast", "Broadcast WhatsApp"], ["#keamanan", "Keamanan data"]]],
  ["Cocok untuk", [["#cocok", "Toko online"], ["#cocok", "Kuliner"], ["#cocok", "Klinik dan jasa"]]],
  ["ChatCepat", [["#cara-kerja", "Cara kerja"], ["#harga", "Harga"], ["#faq", "Pertanyaan umum"], ["/contact", "Hubungi kami"], ["/login", "Masuk"]]],
  ["Ketentuan", [["/privacy", "Kebijakan privasi"], ["/terms", "Syarat & ketentuan"], ["/data-deletion", "Penghapusan data"]]],
];

/** Each network in its own colour. Instagram matches ChannelBadge. */
const SOCIAL_TONE: Record<SocialKey, string> = {
  instagram: "bg-[radial-gradient(circle_at_30%_110%,#fdf497_0%,#fd5949_45%,#d6249f_60%,#285aeb_90%)]",
  facebook: "bg-[#1877f2]",
  twitter: "bg-[#0f1419]",
  tiktok: "bg-[#010101]",
  youtube: "bg-[#ff0000]",
  linkedin: "bg-[#0a66c2]",
  telegram: "bg-[#229ed9]",
  whatsapp: "bg-[#25d366]",
};

const link = cn("rounded transition-colors hover:text-[#2347fa]", ring);
const dot = "grid size-10 shrink-0 place-items-center rounded-full bg-[#e3eaff] text-[#2347fa]";
const ask = (ws: WebSettings) => waLink(ws, `Halo ${ws.siteName}, saya mau tanya tentang produknya`);

export function Footer({ ws }: { ws: WebSettings }) {
  const wa = ask(ws);
  const tel = telHref(ws.contact.phone);
  const ways = [
    ws.contact.email && { Icon: Mail, text: ws.contact.email, href: `mailto:${ws.contact.email}` },
    wa && { Icon: MessageCircle, text: "Chat lewat WhatsApp", href: wa },
    ws.contact.phone && { Icon: Phone, text: ws.contact.phone, href: tel },
    ws.contact.address && { Icon: MapPin, text: ws.contact.address, href: null },
    ws.contact.hours && { Icon: Clock, text: ws.contact.hours, href: null },
  ].filter((w) => !!w);
  const socials = socialLinks(ws);
  return (
    <footer className="relative mt-10 overflow-hidden rounded-t-[32px] bg-white lg:mt-16 lg:rounded-t-[48px]">
      <span aria-hidden className="absolute inset-0 bg-[radial-gradient(640px_420px_at_0%_0%,#e3eaff,transparent),radial-gradient(700px_420px_at_100%_100%,#e3eaff,transparent)]" />
      <div className="relative mx-auto w-full max-w-[1240px] px-5 pb-28 pt-14 sm:px-8 lg:pb-10 lg:pt-20">
        <div className="grid gap-x-10 gap-y-12 lg:grid-cols-[1.5fr_2.5fr]">
          <div>
            <Link href="/" aria-label={`${ws.siteName} beranda`} className={cn("inline-block rounded", ring)}><BrandLogo logoUrl={ws.logoUrl} siteName={ws.siteName} size={34} /></Link>
            <p className={cn("mt-5 max-w-[38ch] text-pretty", soft)}>{ws.footer.about || ws.description}</p>
            <ul className="mt-6 grid gap-3">
              {ways.map(({ Icon, text, href }) => {
                const row = <><span className={dot}><Icon className="size-[18px]" /></span><span className="min-w-0 break-words font-medium">{text}</span></>;
                return <li key={text}>{href ? <a href={href} className={cn(link, "flex w-fit items-center gap-3")}>{row}</a> : <p className="flex items-center gap-3">{row}</p>}</li>;
              })}
            </ul>
            {socials.length > 0 && (
              <ul aria-label="Media sosial" className="mt-7 flex flex-wrap gap-2.5">
                {socials.map(({ key, label, href }) => {
                  const Icon = SOCIAL_ICONS[key];
                  return <li key={key}><a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className={cn("grid size-11 place-items-center rounded-full text-white transition-opacity hover:opacity-85", SOCIAL_TONE[key], ring)}><Icon className="size-5" /></a></li>;
                })}
              </ul>
            )}
          </div>
          <nav aria-label="Kaki halaman" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            {COLUMNS.map(([title, links]) => (
              <div key={title}>
                <h2 className="font-semibold">{title}</h2>
                <ul className={cn("mt-4 grid gap-3 text-[15px] leading-6", soft)}>{links.map(([href, label]) => <li key={label}><a href={href} className={link}>{label}</a></li>)}</ul>
              </div>
            ))}
          </nav>
        </div>
        <div className={cn("mt-14 flex flex-wrap gap-x-8 gap-y-2 border-t border-[#dbe3fb] pt-6 text-[15px] lg:pr-24", soft)}>
          <p>{copyrightText(ws)}</p>
          {ws.tagline && <p className="lg:ml-auto">{ws.tagline}</p>}
        </div>
      </div>
    </footer>
  );
}

function ToTop() {
  const { scrollY, scrollYProgress } = useScroll();
  const [show, setShow] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setShow(y > 600));
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          type="button" aria-label="Kembali ke atas" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.2 }}
          className={cn("relative grid size-12 place-items-center rounded-full bg-white text-[#2347fa] shadow-[0_10px_28px_-12px_rgba(16,27,77,0.5)] transition-colors hover:bg-[#eef2fd]", ring)}
        >
          {/* The ring shows how far down the page you are. */}
          <svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90" fill="none" strokeWidth="3"><circle cx="24" cy="24" r="22" stroke="#e3eaff" /><motion.circle cx="24" cy="24" r="22" stroke="#2347fa" strokeLinecap="round" style={{ pathLength: scrollYProgress }} /></svg>
          <ArrowUp className="size-5" strokeWidth={2.25} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

const row = cn("flex items-center gap-3.5 rounded-2xl p-3 text-left transition-colors", ring, "focus-visible:ring-offset-0");

export function FloatingContact({ ws }: { ws: WebSettings }) {
  const [open, setOpen] = useState(false);
  const wa = ask(ws);
  const line = (title: string, text: string) => <span className="min-w-0"><span className="block text-base font-semibold leading-6">{title}</span><span className={cn("block truncate text-[15px] leading-5", soft)}>{text}</span></span>;
  return (
    <div className="fixed bottom-4 right-4 z-40 grid justify-items-center gap-3 sm:bottom-6 sm:right-6">
      <ToTop />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger aria-label={open ? "Tutup pilihan kontak" : "Hubungi kami"} className={cn("grid size-15 place-items-center rounded-full border-2 border-white bg-[#2347fa] text-white shadow-[0_16px_36px_-14px_rgba(35,71,250,0.8)] transition-colors hover:bg-[#1a38d1] active:translate-y-px", ring)}>
          {open ? <X className="size-7" /> : <MessageSquareText className="size-7" />}
        </PopoverTrigger>
        <PopoverContent side="top" align="end" sideOffset={12} className="w-[min(340px,calc(100vw-32px))] gap-0 overflow-hidden rounded-[24px] bg-white p-0 text-[#23263f] shadow-[0_24px_60px_-24px_rgba(16,27,77,0.55)] ring-0">
          <div className="bg-[#2347fa] px-5 py-4 text-white">
            <PopoverTitle className="text-lg font-semibold leading-7">Ada yang mau ditanyakan?</PopoverTitle>
            <PopoverDescription className="text-[15px] leading-5 text-[#e1e7ff]">Pilih cara menghubungi kami</PopoverDescription>
          </div>
          <div className="grid gap-1 p-2">
            {/* The number is set in Admin, Pengaturan website. */}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={cn(row, "hover:bg-[#f6f8fe]")}><ChannelBadge type="wa_official" size="lg" className="size-12 rounded-2xl [&>svg]:size-6" />{line("WhatsApp", "Chat dengan tim kami")}</a>}
            {ws.contact.email && <a href={`mailto:${ws.contact.email}`} className={cn(row, "hover:bg-[#f6f8fe]")}><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#e3eaff] text-[#2347fa]"><Mail className="size-6" /></span>{line("Email", ws.contact.email)}</a>}
            <Link href="/contact" className={cn(row, "hover:bg-[#f6f8fe]")}><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#fff0d1] text-[#a86400]"><MapPin className="size-6" /></span>{line("Halaman kontak", "Semua cara menghubungi kami")}</Link>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
