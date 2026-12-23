"use client";

/* Trust sections of the chosen landing: before and after, customer stories, data safety. */
import { Ban, Check, LockKeyhole, MailCheck, ShieldCheck, UserRound, X, type LucideIcon } from "lucide-react";
import { Marquee } from "@/components/ui/magicui/marquee";
import type { ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CHANGES, SECURITY } from "../content";
import { soft } from "./arts";
import { card, ChatCard, h2, Heading, Person, section, wrap } from "./kit";
import { Compare, Rise } from "./motion-kit";

const PILE: { type: ChannelType; name: string; text: string; wait: string; done: string; at: string }[] = [
  { type: "instagram", name: "Rina Wulandari", text: "Tas kanvas cokelat masih ada?", wait: "Belum dibalas", done: "Dibalas AI", at: "max-lg:bottom-3 left-3 lg:left-[4%] lg:top-[112px]" },
  { type: "wa_official", name: "Toko Sinar Jaya", text: "Ambil 200 pcs bisa harga khusus?", wait: "Belum dibalas 1 hari", done: "Diteruskan ke Dina", at: "max-lg:hidden lg:left-[7%] lg:top-[250px]" },
  { type: "telegram", name: "Agus Pratama", text: "Bisa bayar pakai QRIS?", wait: "Belum dibalas 5 jam", done: "Dibalas AI", at: "max-lg:hidden lg:left-[4%] lg:top-[388px]" },
  { type: "facebook", name: "Maya Putri", text: "Hari ini buka sampai jam berapa?", wait: "Belum dibalas 2 jam", done: "Dibalas AI", at: "max-lg:bottom-3 right-3 lg:right-[4%] lg:top-[112px]" },
  { type: "wa_official", name: "Hendra Wijaya", text: "Ongkir ke Bandung berapa?", wait: "Belum dibalas 40 menit", done: "Dibalas AI", at: "max-lg:hidden lg:right-[7%] lg:top-[250px]" },
  { type: "instagram", name: "Komentar baru", text: "Harganya berapa kak?", wait: "Terlewat", done: "DM otomatis terkirim", at: "max-lg:hidden lg:right-[4%] lg:top-[388px]" },
];

function Scene({ after }: { after?: boolean }) {
  return (
    <div className={cn("absolute inset-0", after ? "bg-[#2347fa]" : "bg-[#dfe4ef]")}>
      <span aria-hidden className={cn("absolute left-1/2 top-[90px] size-[620px] -translate-x-1/2 rounded-full", after ? "bg-[#3d5dfb]" : "bg-[#d3dae8]")} />
      <p className={cn("absolute top-5 rounded-full px-4 py-1.5 text-[15px] font-semibold leading-6 lg:top-7", after ? "right-3 bg-white text-[#2347fa] lg:right-[4%]" : "left-3 bg-white text-[#23263f] lg:left-[4%]")}>{after ? "Dengan" : "Tanpa"}<span className="max-sm:sr-only"> ChatCepat</span></p>
      <Person name={after ? "santai" : "pusing"} className="absolute bottom-0 left-1/2 h-[440px] -translate-x-1/2 sm:h-[520px]" />
      {PILE.map((p) => <ChatCard key={p.name} type={p.type} name={p.name} text={p.text} status={after ? p.done : p.wait} done={after} className={cn("absolute w-[calc(50%-18px)] max-lg:h-[140px] sm:max-lg:h-[116px] max-sm:[&>span]:hidden lg:w-[264px]", p.at)} />)}
    </div>
  );
}

/** Drag to compare, then the same five jobs as a list that is always readable. */
export function BeforeAfter() {
  return (
    <section id="perbandingan" className={cn(wrap, section)}>
      <Heading title="Apa yang berubah setelah dipakai" text="Geser garis putih untuk melihat bedanya." center />
      <Compare before={<Scene />} after={<Scene after />} label="Geser untuk membandingkan toko tanpa dan dengan ChatCepat" className="h-[540px] rounded-[24px] sm:h-[600px] lg:h-[560px] lg:rounded-[32px]" />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[false, true].map((after) => (
          <div key={String(after)} className={cn("rounded-[24px] p-3 sm:p-4 lg:rounded-[32px]", after ? "bg-[#2347fa] text-white" : "bg-[#e4e6ec]")}>
            <h3 className="px-3 pb-1 pt-3 text-xl font-semibold leading-7 sm:px-5">{after ? "Dengan" : "Tanpa"} ChatCepat</h3>
            <ul>
              {CHANGES.map(([was, now]) => (
                <li key={was} className="flex items-center gap-4 px-3 py-2.5 text-base font-medium leading-6 sm:min-h-[68px] sm:px-5 lg:min-h-14 lg:text-[17px]">
                  <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-white", after ? "text-[#2347fa]" : "text-[#c02552]")}>{after ? <Check className="size-[18px]" strokeWidth={2.75} /> : <X className="size-[18px]" strokeWidth={2.75} />}</span>
                  {after ? now : was}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export type Story = { quote: string; name: string; role: string };

/** Real customer stories only, published with their permission. The section stays hidden while this is empty. */
const STORIES: Story[] = [];

function StoryCard({ quote, name, role }: Story) {
  return (
    <figure className={cn(card, "w-[280px] shrink-0 rounded-[20px] p-5 transition-colors hover:bg-[#eef2fd] sm:w-[320px]")}>
      <figcaption className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e3eaff] text-[#2347fa]"><UserRound className="size-5" /></span>
        <span className="min-w-0 text-[15px] leading-5"><span className="block truncate font-semibold">{name}</span><span className={cn("block truncate text-sm", soft)}>{role}</span></span>
      </figcaption>
      <blockquote className={"mt-4 text-pretty text-base leading-6"}>{quote}</blockquote>
    </figure>
  );
}

export function Stories() {
  if (STORIES.length === 0) return null;
  const half = Math.ceil(STORIES.length / 2);
  return (
    <section id="testimoni" className="py-12 lg:py-16">
      <div className={wrap}>
        <Heading title="Cerita dari yang sudah pakai" center />
      </div>
      <div className="relative">
        <Marquee pauseOnHover className="[--duration:32s]">{STORIES.slice(0, half).map((s) => <StoryCard key={s.quote} {...s} />)}</Marquee>
        <Marquee pauseOnHover reverse className="[--duration:32s]">{STORIES.slice(half).map((s) => <StoryCard key={s.quote} {...s} />)}</Marquee>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-linear-to-r from-[#f6f8fe] to-transparent sm:w-32" />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-linear-to-l from-[#f6f8fe] to-transparent sm:w-32" />
      </div>
    </section>
  );
}

const SAFE: [LucideIcon, string][] = [
  [ShieldCheck, "bg-[#e3eaff] text-[#2347fa]"],
  [LockKeyhole, "bg-[#fff0d1] text-[#a86400]"],
  [MailCheck, "bg-[#d9f3e4] text-[#12804a]"],
  [Ban, "bg-[#ffe1ea] text-[#c9265e]"],
];

export function Safety() {
  return (
    <section id="keamanan" className={cn(wrap, section, "grid items-center gap-x-16 gap-y-10 lg:grid-cols-[0.8fr_1.2fr]")}>
      <Rise>
        <h2 className={h2}>Data pelanggan Anda tetap milik Anda</h2>
        <p className={cn("mt-4 max-w-[44ch] text-pretty text-lg leading-7", soft)}>Channel toko berisi chat dan nomor pelanggan. Ini cara ChatCepat menjaganya.</p>
      </Rise>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SECURITY.map((s, i) => {
          const [Icon, tone] = SAFE[i];
          return (
            <li key={s.title}>
              <Rise delay={(i % 2) * 0.08} className={cn(card, "h-full p-6")}>
                <span className={cn("grid size-14 place-items-center rounded-2xl", tone)}><Icon className="size-7" strokeWidth={1.9} /></span>
                <h3 className="mt-5 text-lg font-semibold leading-6">{s.title}</h3>
                <p className={cn("mt-1.5 text-pretty text-[15px] leading-6", soft)}>{s.text}</p>
              </Rise>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
