"use client";

/* First screens of the three photo samples. */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Bot, Tag, UsersRound, Workflow, type LucideIcon } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { FlipWords } from "@/components/ui/aceternity/flip-words";
import { AnimatedBeam, type AnimatedBeamProps } from "@/components/ui/magicui/animated-beam";
import { Marquee } from "@/components/ui/magicui/marquee";
import { TypingAnimation } from "@/components/ui/magicui/typing-animation";
import { Switch } from "@/components/ui/switch";
import type { ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InboxWindow, ProductRow, soft } from "./arts";
import { Actions, card, CHANNELS, ChatCard, h1, Person, quiet, white, wrap, type PersonName } from "./kit";

const EASE = [0.16, 1, 0.3, 1] as const;

const TALKS: { type: ChannelType; name: string; ask: string; reply: string; product?: boolean }[] = [
  { type: "wa_official", name: "Rina Wulandari", ask: "Tas kanvas cokelat masih ada?", reply: "Masih ada, Kak.", product: true },
  { type: "instagram", name: "Hendra Wijaya", ask: "Kalau jahitannya lepas bisa ditukar?", reply: "Bisa, Kak. Ada garansi 7 hari untuk cacat produksi." },
  { type: "facebook", name: "Maya Putri", ask: "Hari ini buka sampai jam berapa?", reply: "Buka sampai jam 21.00, Kak." },
  { type: "telegram", name: "Agus Pratama", ask: "Bisa bayar pakai QRIS?", reply: "Bisa, Kak. Kami terima QRIS dan transfer bank." },
];

/** A beam (Magic UI) that starts at a fixed spot in the box, behind the people. */
function BeamFrom({ box, to, at, className, ...beam }: Omit<AnimatedBeamProps, "containerRef" | "fromRef" | "toRef"> & { box: RefObject<HTMLElement | null>; to: RefObject<HTMLElement | null>; at: CSSProperties }) {
  const from = useRef<HTMLSpanElement>(null);
  return (
    <>
      <span ref={from} aria-hidden className="absolute" style={at} />
      <AnimatedBeam containerRef={box} fromRef={from} toRef={to} pathWidth={3} className={cn("z-[1]", className)} {...beam} />
    </>
  );
}

const chip = "relative z-[2] flex items-center gap-4 rounded-[20px] bg-[#f6f8fe] p-2 max-lg:w-[84px] sm:max-lg:w-[116px] max-lg:flex-col max-lg:gap-1.5 max-lg:text-center sm:p-3 lg:p-4";

/** One stop in the diagram, joined to the middle by a beam (Magic UI). */
function Stop({ box, core, out, order, icon, title, text }: { box: RefObject<HTMLElement | null>; core: RefObject<HTMLElement | null>; out?: boolean; order: number; icon: React.ReactNode; title: string; text: string }) {
  const me = useRef<HTMLDivElement>(null);
  return (
    <li>
      <div ref={me} className={chip}>
        {icon}
        <p className="min-w-0"><span className="block font-semibold leading-6 max-lg:text-[13px] sm:max-lg:text-[15px] max-lg:leading-4 lg:text-[17px]">{title}</span><span className={cn("hidden text-[15px] leading-5 lg:block", soft)}>{text}</span></p>
      </div>
      <AnimatedBeam containerRef={box} fromRef={me} toRef={core} duration={4} delay={(out ? 1.6 : 0) + order * 0.35} pathWidth={3} pathColor="#c9d5ff" pathOpacity={1} gradientStartColor="#2347fa" gradientStopColor="#ffb648" className="z-[1]" />
    </li>
  );
}

const WORKERS: [LucideIcon, string, string, string][] = [
  [Bot, "AI Agent", "Menjawab dari data toko", "bg-[#e3eaff] text-[#2347fa]"],
  [Workflow, "Alur otomatis", "Menu, katalog, kata kunci", "bg-[#fff0d1] text-[#a86400]"],
  [UsersRound, "Tim Anda", "Ambil alih kapan saja", "bg-[#d9f3e4] text-[#12804a]"],
];
const icon = "size-14 shrink-0 rounded-2xl max-lg:size-11 max-lg:rounded-xl";

/** Four channels go in, three kinds of answers come out. */
function Hub() {
  const box = useRef<HTMLDivElement>(null);
  const core = useRef<HTMLDivElement>(null);
  return (
    <section aria-label="Cara chat mengalir di ChatCepat" className={cn(wrap, "relative -mt-10 lg:-mt-14")}>
      <div ref={box} className={cn(card, "relative isolate grid grid-cols-[auto_1fr_auto] items-center p-4 sm:p-8 lg:rounded-[32px] lg:p-10")}>
        <ul className="grid gap-3 lg:w-[290px]">{CHANNELS.map((c, i) => <Stop key={c.name} box={box} core={core} order={i} icon={<ChannelBadge type={c.type} size="lg" className={cn(icon, "[&>svg]:size-6 sm:[&>svg]:size-7")} />} title={c.name} text={c.can} />)}</ul>
        <div className="grid justify-items-center">
          <div ref={core} className="relative z-[2] grid size-[72px] place-items-center rounded-[22px] bg-[#e3eaff] ring-[6px] ring-white sm:size-28 sm:rounded-[32px] sm:ring-8"><Image src="/icon.png" alt="ChatCepat" width={128} height={128} className="size-11 object-contain sm:size-16" /></div>
        </div>
        <ul className="grid gap-3 sm:gap-6 lg:w-[310px]">{WORKERS.map(([Icon, title, text, tone], i) => <Stop key={title} out box={box} core={core} order={i} icon={<span className={cn("grid place-items-center", icon, tone)}><Icon className="size-6 sm:size-7" strokeWidth={1.9} /></span>} title={title} text={text} />)}</ul>
      </div>
    </section>
  );
}

/** Sample 1: one blue stage. A question comes in, the answer follows. */
export function HeroInbox() {
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref);
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!seen || still) return;
    const t = setInterval(() => setN((v) => (v + 1) % TALKS.length), 4800);
    return () => clearInterval(t);
  }, [seen, still]);
  const talk = TALKS[n];
  const channel = CHANNELS.find((c) => c.type === talk.type)?.name ?? "";
  return (
    <>
      <section ref={ref}>
        <div className="relative isolate overflow-hidden bg-[#0f0d5a] text-white">
          <div className={cn(wrap, "grid lg:h-[min(860px,calc(100svh-32px))] lg:min-h-[700px] lg:grid-cols-[1fr_1.08fr] lg:gap-8 lg:pt-20")}>
            <div className="relative z-10 pt-36 lg:self-center lg:pb-14 lg:pt-14">
              <p className="mb-5 flex items-center gap-2.5 text-base font-semibold sm:text-lg">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-6 shrink-0">
                  <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" />
                </svg>
                Official Meta Business Partner
              </p>
              <h1 className={cn(h1, "max-[374px]:text-[33px] lg:text-[48px] xl:text-[66px]")}>
                <span className="sr-only">Balas chat WhatsApp, Instagram, Facebook, dan Telegram dari satu tempat</span>
                <span aria-hidden>
                  <span className="block">Balas chat</span>
                  <TypingAnimation text={channel} className="block whitespace-nowrap text-[#ffcb66]" />
                  <span className="block">dari satu tempat</span>
                </span>
              </h1>
              <p className="mt-6 max-w-[46ch] text-pretty text-lg leading-8 text-[#e4e9ff]">AI Agent menjawab otomatis pesan WhatsApp, comment Instagram, DM Instagram, comment Facebook, Messenger, dan Telegram. Jika pelanggan butuh CS orang, tim ambil alih di inbox yang sama.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/register" className={cn(white, "focus-visible:ring-offset-[#0f0d5a]")}>Coba gratis <ArrowRight className="size-5" /></Link>
                <a href="#harga" className={cn(quiet, "bg-[#1a38d1] text-white hover:bg-[#162fb3] focus-visible:ring-white focus-visible:ring-offset-[#0f0d5a]")}><Tag className="size-4" /> Lihat harga</a>
              </div>
            </div>
            <div className="relative h-[520px] sm:h-[620px] lg:h-full">
              <span aria-hidden className="absolute -bottom-24 left-1/2 z-0 aspect-square h-[92%] -translate-x-1/2 rounded-full bg-[#211e80]" />
              <Person name="tim" first className="absolute bottom-0 left-1/2 z-[2] h-[73%] -translate-x-[46%] sm:h-[86%] lg:h-[72%] xl:h-[84%]" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={n} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }} className="absolute right-0 top-4 z-[3] w-[232px] rounded-[20px] rounded-br-md bg-white p-4 text-[#23263f] sm:top-[8%] sm:w-[260px] lg:right-[-16px] lg:top-[24%] lg:w-[208px] xl:right-[-8px] xl:top-[21%] xl:w-[260px]">
                    <p className="flex items-center gap-2.5 text-sm font-semibold"><ChannelBadge type={talk.type} size="lg" className="size-8 rounded-[10px] [&>svg]:size-[18px]" /> {talk.name}</p>
                    <p className="mt-2 text-[15px] leading-6">{talk.ask}</p>
                  </motion.div>
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.7, ease: EASE }} className="absolute bottom-16 left-0 z-[3] w-[260px] rounded-[20px] rounded-bl-md bg-[#ffcb66] p-4 text-[#23263f] sm:w-[290px] lg:bottom-[17%] lg:left-[-8px]">
                    <p className="flex items-center gap-2 text-sm font-semibold"><Bot className="size-5" /> AI Agent</p>
                    <p className="mt-1.5 text-[15px] leading-6">{talk.reply}</p>
                    {talk.product && <div className="mt-1"><p className="mb-1.5 text-[13px] leading-5">Data dari katalog:</p><ProductRow /></div>}
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>
      <Hub />
    </>
  );
}

const QUEUE: { type: ChannelType; name: string; text: string; wait: string; done: string; tilt: number; x: number }[] = [
  { type: "instagram", name: "Rina Wulandari", text: "Tas kanvas cokelat masih ada?", wait: "Belum dibalas 3 jam", done: "Dibalas AI", tilt: -5, x: -22 },
  { type: "wa_official", name: "Toko Sinar Jaya", text: "Ambil 200 pcs bisa harga khusus?", wait: "Belum dibalas 1 hari", done: "Diteruskan ke Dina", tilt: 4, x: 14 },
  { type: "telegram", name: "Agus Pratama", text: "Bisa bayar pakai QRIS?", wait: "Belum dibalas 5 jam", done: "Dibalas AI", tilt: -3, x: -12 },
];

/** Sample 2: the visitor switches the AI on, the whole screen changes. */
export function HeroSwitch() {
  const [on, setOn] = useState(false);
  const touched = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const agent = useRef<HTMLLabelElement>(null);
  useEffect(() => {
    const t = setTimeout(() => { if (!touched.current) setOn(true); }, 2400);
    return () => clearTimeout(t);
  }, []);
  return (
    <section className={cn("overflow-hidden transition-colors duration-700", on ? "bg-[#dbe4ff]" : "bg-[#e4e6ec]")}>
      <div ref={box} className={cn(wrap, "relative isolate lg:h-[min(820px,100svh)] lg:min-h-[660px]")}>
        {on && QUEUE.map((q, i) => <BeamFrom key={q.name} box={box} to={agent} at={{ right: 164, top: `calc(50% + ${i * 125 - 78}px)` }} reverse curvature={i * 125 - 335} duration={3.6} delay={0.5 + i * 0.5} pathColor="#2347fa" pathOpacity={0.3} gradientStartColor="#2347fa" gradientStopColor="#6f8bff" className="hidden lg:block" />)}
        <div className="relative z-10 pt-28 lg:flex lg:h-full lg:w-[44%] lg:flex-col lg:justify-center lg:pt-20">
          <h1 className={cn(h1, "max-[374px]:text-[33px] lg:text-[48px] xl:text-[66px]")}><span className="block">Chat numpuk?</span> Biar AI yang balas dulu</h1>
          <p className="mt-5 max-w-[42ch] text-pretty lg:max-xl:max-w-[35ch] text-lg leading-7 text-[#474b69]">WhatsApp, Instagram, Facebook, dan Telegram masuk ke satu inbox. Pertanyaan yang sama dijawab otomatis.</p>
          <Actions className="mt-7 [&>a:last-child]:bg-white" />
          <label ref={agent} className="mt-8 flex w-full max-w-[400px] cursor-pointer items-center gap-4 rounded-[20px] bg-white p-4 pr-5">
            <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl transition-colors duration-500", on ? "bg-[#2347fa] text-white" : "bg-[#e4e6ec] text-[#5b5f7a]")}><Bot className="size-6" /></span>
            <span className="flex-1"><span className="block text-[17px] font-semibold leading-6">AI Agent {on ? "menyala" : "mati"}</span><span className={cn("block text-[15px] leading-5", soft)}>{on ? "Klik untuk mematikan" : "Klik untuk menyalakan"}</span></span>
            <span className="grid w-12 shrink-0 justify-items-end"><Switch checked={on} onCheckedChange={(v) => { touched.current = true; setOn(v); }} aria-label="AI Agent" className="origin-right scale-150 data-checked:bg-[#2347fa] data-unchecked:bg-[#b4b9ca]" /></span>
          </label>
        </div>
        <div className="relative mt-2 h-[500px] sm:h-[600px] lg:absolute lg:inset-y-0 lg:right-8 lg:mt-0 lg:h-full lg:w-[56%]">
          <span aria-hidden className={cn("absolute -bottom-20 left-1/2 z-0 aspect-square h-[88%] -translate-x-1/2 rounded-full transition-colors duration-700 lg:left-[40%] lg:h-[78%]", on ? "bg-[#ffcb66]" : "bg-[#d2d5de]")} />
          {(["pusing", "santai"] as const).map((p) => <Person key={p} name={p} first className={cn("absolute bottom-0 left-1/2 z-[2] h-[92%] -translate-x-1/2 transition-opacity duration-500 lg:left-[40%] lg:h-[82%]", (p === "santai") !== on && "opacity-0")} />)}
          <ul className="absolute inset-x-0 bottom-4 z-[3] grid gap-3 sm:left-auto sm:w-[280px] lg:bottom-auto lg:top-1/2 lg:w-[264px] lg:-translate-y-[38%] lg:gap-4">
            {QUEUE.map((q, i) => (
              <motion.li key={q.name} initial={false} animate={on ? { rotate: 0, x: 0 } : { rotate: q.tilt, x: q.x }} transition={{ duration: 0.7, delay: i * 0.12, ease: EASE }} className={cn(i === 2 && "max-sm:hidden")}>
                <ChatCard type={q.type} name={q.name} text={q.text} status={on ? q.done : q.wait} done={on} />
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const OWNERS: { person: PersonName; who: string; ask: string; type: ChannelType; tone: string; at: string }[] = [
  { person: "kuliner", who: "Kuliner", ask: "Bisa pesan meja?", type: "wa_official", tone: "bg-[#ffcb66]", at: "-translate-x-1/2" },
  { person: "pelanggan", who: "Toko online", ask: "Stok masih ada?", type: "instagram", tone: "bg-[#2347fa]", at: "-translate-x-1/2" },
  { person: "dokter", who: "Klinik", ask: "Biayanya berapa?", type: "facebook", tone: "bg-[#9fdcb9]", at: "-translate-x-1/2" },
  { person: "tim", who: "Agency", ask: "Promo masih ada?", type: "telegram", tone: "bg-[#ffb3c8]", at: "-translate-x-[42%]" },
];

const ASKED: [ChannelType, string][] = [
  ["instagram", "Tas cokelat masih ada?"], ["wa_official", "Ongkir ke Bandung berapa?"], ["telegram", "Bisa bayar pakai QRIS?"], ["facebook", "Hari ini buka sampai jam berapa?"],
  ["wa_official", "Ambil 200 pcs bisa harga khusus?"], ["instagram", "Harganya berapa kak?"], ["facebook", "Biaya konsultasinya berapa?"], ["telegram", "Promo bulan ini masih ada?"],
];

/** Questions that come in every day. Stops when the pointer is over it. */
export function Asked() {
  const row = (list: typeof ASKED) => list.map(([type, text]) => <p key={text} className="flex shrink-0 items-center gap-3 rounded-full bg-white py-2.5 pl-3 pr-5 text-[15px] font-medium"><ChannelBadge type={type} size="lg" className="size-8 rounded-full [&>svg]:size-4" />{text}</p>);
  return (
    <section aria-label="Contoh pertanyaan pelanggan" className="relative pb-4">
      <Marquee pauseOnHover className="[--duration:44s]">{row(ASKED.slice(0, 4))}</Marquee>
      <Marquee pauseOnHover reverse className="[--duration:44s]">{row(ASKED.slice(4))}</Marquee>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-[#f6f8fe] to-transparent sm:w-32" />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-[#f6f8fe] to-transparent sm:w-32" />
    </section>
  );
}

/** Sample 3: four businesses, four channels, one inbox under them. */
export function HeroOwners() {
  return (
    <section className={cn(wrap, "pb-12 pt-28 text-center lg:pb-16 lg:pt-32")}>
      <h1 className={cn(h1, "mx-auto lg:text-[54px] xl:text-[60px]")}>
        <span className="sr-only">Chat usaha Anda tetap terjawab</span>
        <span aria-hidden>Chat <br className="sm:hidden" /><FlipWords words={["toko online", "rumah makan", "klinik", "agency"]} duration={2600} className="text-[#2347fa]" /><br />tetap terjawab</span>
      </h1>
      <p className={cn("mx-auto mt-4 max-w-[62ch] text-pretty text-lg leading-7", soft)}>AI Agent membalas pelanggan dari data usaha Anda. Semua channel masuk ke satu inbox, tim tinggal lanjutkan yang penting.</p>
      <Actions center className="mt-6" />
      <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 lg:grid-cols-4">
        {OWNERS.map((o, i) => (
          <li key={o.who} className="relative h-[270px] sm:h-[340px]">
            <span aria-hidden className={cn("absolute inset-x-0 bottom-0 top-12 rounded-b-[24px] rounded-t-[84px] sm:rounded-t-[160px] lg:rounded-t-[112px] xl:rounded-t-[140px]", o.tone)} />
            <div className="absolute inset-0 overflow-hidden rounded-b-[24px]">
              <motion.div initial={{ y: 60 }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: i * 0.08, ease: EASE }} className="absolute inset-0">
                <Person name={o.person} first className={cn("absolute left-1/2 top-0 h-[340px] sm:h-[450px]", o.at)} />
              </motion.div>
            </div>
            <div className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-3 rounded-[16px] bg-white p-2.5 text-left sm:inset-x-4 sm:bottom-4 sm:p-3">
              <ChannelBadge type={o.type} size="lg" className="size-10 rounded-xl max-sm:size-8 [&>svg]:size-5" />
              <p className="min-w-0 text-[13px] leading-[18px] sm:text-[15px] sm:leading-5"><span className={cn("block", soft)}>{o.who}</span><span className="block font-semibold">{o.ask}</span></p>
            </div>
          </li>
        ))}
      </ul>
      <div className={cn(card, "mt-4 lg:rounded-[32px]")}><InboxWindow /></div>
    </section>
  );
}
