"use client";

/* Sample 4 "Orbit": a 3D moon collects every channel, then each feature gets its own coloured scene. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, CalendarClock, ChartColumn, Check, FileSpreadsheet, FileText, LogIn, Mail, Menu, MessageCircle, MessagesSquare, Minus, Package, Plug, Repeat2, Send, Tag, Tags, Timer, Upload, UserPlus, UserRoundCheck, X, Zap, type LucideIcon } from "lucide-react";
import { SplitText } from "gsap/SplitText";
import { BrandLogo } from "@/components/app/brand-logo";
import { ChannelBadge } from "@/components/app/channel-icon";
import { FAQS } from "@/components/landing/faq";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { rupiah, type ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CHATS, PLAN_LIMITS, SHOP, STEPS, TRIAL, type SamplePlan, type OldSampleProps } from "./content";
import { gsap, placeIn, ScrollTrigger, STAGE, useScene } from "./motion";
import type { OrbitState, Spot } from "./orbit3d";
import { Tote } from "./screens";

if (typeof window !== "undefined") gsap.registerPlugin(SplitText);

const MOTION = "(prefers-reduced-motion: no-preference)";
const STILL = "(prefers-reduced-motion: reduce)";

const wrap = "mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12";
const ring = "outline-none focus-visible:ring-2 focus-visible:ring-[#2347fa] focus-visible:ring-offset-2";
const button = cn("inline-flex h-13 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-base font-semibold transition-colors active:translate-y-px", ring);
const primary = cn(button, "bg-[#2347fa] text-white hover:bg-[#1a38d1]");
const quiet = cn(button, "bg-[#e5e9f2] text-[#23263f] hover:bg-[#d8deec]");
/** White, no border, no shadow, soft corners. */
const card = "rounded-[24px] bg-white";
const soft = "text-[#5b5f7a]";
const huge = "text-balance font-semibold leading-[1]! tracking-[-0.04em]";
const h2 = cn(huge, "text-[40px] sm:text-[60px] lg:text-[clamp(56px,5.6vw,88px)]");

const LINKS = [["#fitur", "Fitur"], ["#mulai", "Cara mulai"], ["#harga", "Harga"], ["#faq", "FAQ"]];

/* ---------- 3D canvas shared by the first and the last screen ---------- */

/** Moves one WebGL canvas between the `[data-sky]` boxes and draws only while one of them is on screen. */
function useOrbit() {
  const page = useRef<HTMLDivElement>(null);
  const state = useRef<OrbitState>({ moon: 0, line: 0, gather: 0, appear: 0 });

  useEffect(() => {
    const root = page.current;
    if (!root) return;
    const skies = [...root.querySelectorAll<HTMLElement>("[data-sky]")];
    const still = window.matchMedia(STILL).matches;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full";
    const pointer = { x: 0, y: 0 };
    let gone = false;
    let stop = () => {};

    import("./orbit3d").then(({ createOrbit }) => {
      if (gone) return;
      skies[0].append(canvas);
      const orbit = createOrbit(canvas);
      let current = skies[0];
      const closing: OrbitState = { moon: 0, line: 0, gather: 0, appear: 1 };

      const measure = () => {
        const stage = current.parentElement as HTMLElement;
        const spot = (el: HTMLElement): Spot => {
          const p = placeIn(el, stage);
          return { x: p.x + el.offsetWidth / 2, y: p.y + el.offsetHeight / 2, w: Math.min(el.offsetWidth, el.offsetHeight) };
        };
        const all = (name: string) => [...stage.querySelectorAll<HTMLElement>(`[data-${name}]`)].map(spot);
        orbit.resize();
        orbit.place({ moon: all("moon"), slots: all("slot") });
      };
      const draw = (time: number) => orbit.render(current === skies[0] ? state.current : closing, still ? 1.2 : time, pointer);

      let running = false;
      const run = (on: boolean) => {
        if (on === running) return;
        running = on;
        if (on) gsap.ticker.add(draw);
        else gsap.ticker.remove(draw);
      };
      const seen = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.target !== current) {
            current = e.target as HTMLElement;
            current.append(canvas);
          }
          if (e.target === current) {
            measure();
            if (still) draw(0);
            else run(e.isIntersecting);
          }
        }
      });
      skies.forEach((s) => seen.observe(s));
      const size = new ResizeObserver(() => {
        measure();
        draw(gsap.ticker.time);
      });
      size.observe(canvas);
      const move = (e: PointerEvent) => {
        pointer.x = (e.clientX / innerWidth) * 2 - 1;
        pointer.y = 1 - (e.clientY / innerHeight) * 2;
      };
      if (!still && window.matchMedia("(hover: hover)").matches) window.addEventListener("pointermove", move, { passive: true });

      if (still) state.current.appear = 1;
      else gsap.to(state.current, { appear: 1, duration: 2, ease: "power3.out" });

      stop = () => {
        run(false);
        seen.disconnect();
        size.disconnect();
        window.removeEventListener("pointermove", move);
        gsap.killTweensOf(state.current);
        orbit.dispose();
      };
    }).catch(() => void (root.dataset.flat = "")); // No WebGL: flat logos take over.

    return () => {
      gone = true;
      stop();
      canvas.remove();
    };
  }, []);

  return { page, state };
}

/* ---------- First screens: hero, four channels, one inbox ---------- */

const CHANNELS: { type: ChannelType; name: string; can: string }[] = [
  { type: "wa_official", name: "WhatsApp", can: "Chat, broadcast, template. Resmi atau scan QR." },
  { type: "instagram", name: "Instagram", can: "DM, balas komentar, lalu lanjut ke DM." },
  { type: "facebook", name: "Facebook", can: "Messenger dan komentar di Page Anda." },
  { type: "telegram", name: "Telegram", can: "Chat pelanggan lewat bot toko Anda." },
];

function tellStory(root: HTMLElement, state: OrbitState) {
  const $ = gsap.utils.selector(root);
  const title = SplitText.create($("[data-title]"), { type: "lines,words", mask: "lines", linesClass: "pb-[0.12em] -mb-[0.12em]" });
  gsap.from(title.words, { yPercent: 110, duration: 1.1, stagger: 0.07, ease: "power4.out", delay: 0.1 });
  gsap.from($("[data-disc]"), { scale: 0, duration: 1.4, ease: "power3.out" });
  gsap.from($("[data-note]"), { y: 40, autoAlpha: 0, duration: 0.9, ease: "power3.out", delay: 1.2 });
  gsap.from($("[data-under] > *"), { y: 24, autoAlpha: 0, duration: 0.9, stagger: 0.09, ease: "power3.out", delay: 0.55 });

  gsap.set($("[data-slotlabel], [data-window], [data-scene2], [data-scene3]"), { autoAlpha: 0 });
  gsap.set($("[data-row]"), { autoAlpha: 0, x: -40 });
  gsap.set($("[data-say]"), { autoAlpha: 0, y: 30, scale: 0.92 });
  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.8, invalidateOnRefresh: true },
  });
  // Four channels line up.
  tl.addLabel("line", 0.15)
    .to($("[data-hero]"), { yPercent: -28, autoAlpha: 0, duration: 0.6, ease: "power2.in" }, 0.1)
    .to($("[data-back]"), { scale: 0.6, autoAlpha: 0, duration: 0.6, ease: "power2.in" }, 0.1)
    .to(state, { moon: 1, duration: 1.2, ease: "power2.inOut" }, "line")
    .to(state, { line: 1, duration: 1.3, ease: "power2.inOut" }, "line")
    .fromTo($("[data-scene2]"), { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out" }, "line+=0.75")
    .fromTo($("[data-slotlabel]"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.12, ease: "power3.out" }, "line+=0.85");
  // They fly into the moon.
  tl.addLabel("gather", 2.6)
    .to($("[data-slotlabel], [data-scene2]"), { autoAlpha: 0, y: -40, duration: 0.4, stagger: 0.04 }, "gather")
    .to(state, { moon: 2, duration: 0.9, ease: "power2.inOut" }, "gather")
    .to(state, { gather: 1, duration: 1.3, ease: "power1.inOut" }, "gather+=0.15");
  // The moon hands over to the inbox.
  tl.addLabel("inbox", 3.75)
    .to(state, { moon: 3, duration: 0.9, ease: "power3.inOut" }, "inbox")
    .fromTo($("[data-window]"), { y: () => innerHeight * 0.8, autoAlpha: 1 }, { y: 0, autoAlpha: 1, duration: 1, ease: "power3.out" }, "inbox+=0.1")
    .fromTo($("[data-scene3]"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out" }, "inbox+=0.5")
    .to($("[data-row]"), { autoAlpha: 1, x: 0, duration: 0.35, stagger: 0.1, ease: "power3.out" }, "inbox+=0.6")
    .to($("[data-say]"), { autoAlpha: 1, y: 0, scale: 1, duration: 0.35, stagger: 0.4, ease: "power3.out" }, "inbox+=1")
    .to({}, { duration: 0.7 });
}

function Header({ logoUrl, siteName }: { logoUrl: string; siteName: string }) {
  const [open, setOpen] = useState(false);
  const link = cn("rounded text-[15px] font-medium transition-colors hover:text-[#2347fa]", ring);
  return (
    <header className="absolute inset-x-0 top-0 z-40">
      <div className={cn(wrap, "flex h-20 items-center gap-3 lg:gap-10")}>
        <Link href="/" aria-label={siteName} className={cn("shrink-0 rounded", ring)}>
          <BrandLogo logoUrl={logoUrl} siteName={siteName} size={30} />
        </Link>
        <nav aria-label="Utama" className="hidden flex-1 gap-8 lg:flex">
          {LINKS.map(([href, label]) => <a key={href} href={href} className={link}>{label}</a>)}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-5">
          <Link href="/login" className={cn(link, "hidden items-center gap-2 sm:inline-flex")}><LogIn className="size-4" /> Masuk</Link>
          <Link href="/register" className={cn(primary, "h-11 px-4 text-[15px] max-[379px]:hidden sm:px-5")}><UserPlus className="size-4" /> Coba gratis</Link>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Tutup menu" : "Buka menu"} className={cn("grid size-11 place-items-center rounded-full bg-[#e5e9f2] lg:hidden", ring)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Menu" className="mx-5 rounded-[24px] bg-white p-3 shadow-[0_16px_40px_-20px_rgba(35,38,63,0.35)] sm:mx-8 lg:hidden">
          {[...LINKS, ["/login", "Masuk"]].map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className={cn(link, "block px-4 py-3 text-lg")}>{label}</a>
          ))}
        </nav>
      )}
    </header>
  );
}

function Bubble({ from, children, className }: { from: "customer" | "ai" | "agent"; children: React.ReactNode; className?: string }) {
  return (
    <div data-say className={cn("w-fit max-w-[84%] rounded-[22px] px-4 py-3 text-[15px] leading-6", from === "customer" ? "rounded-bl-md bg-[#eef2fd]" : "ml-auto rounded-br-md bg-[#2347fa] text-white", className)}>
      {from === "ai" && <p className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-[#dfe5ff]"><Bot className="size-3.5" /> AI Agent</p>}
      {children}
    </div>
  );
}

function InboxWindow() {
  const chat = CHATS[0];
  return (
    <div className="grid h-full overflow-hidden rounded-t-[24px] bg-white shadow-[0_2px_24px_0_rgba(35,38,63,0.08)] md:grid-cols-[320px_1fr] xl:grid-cols-[340px_1fr_280px]">
      <div className="hidden border-r border-[#e5e9f2] md:block">
        <p className="flex items-baseline justify-between px-6 pb-3 pt-5 text-lg font-semibold">Inbox <span className="text-sm font-normal text-[#5b5f7a]">{SHOP}</span></p>
        <ul>
          {CHATS.map((c, i) => (
            <li key={c.name} data-row className={cn("mx-3 flex gap-3 rounded-2xl px-3 py-3", i === 0 && "bg-[#eef2fd]")}>
              <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-[#dfe6fd] text-sm font-semibold text-[#2347fa]">
                {c.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                <ChannelBadge type={c.type} size="md" className="absolute -bottom-1 -right-1 ring-2 ring-white" />
              </span>
              <span className="min-w-0 flex-1 text-[15px] leading-6">
                <span className="flex justify-between gap-2 font-medium"><span className="truncate">{c.name}</span><span className="shrink-0 text-[13px] font-normal text-[#5b5f7a]">{c.time}</span></span>
                <span className="block truncate text-sm text-[#5b5f7a]">{c.messages[c.messages.length - 1].text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-[#e5e9f2] px-5 py-3.5">
          <p className="flex min-w-0 items-center gap-3 font-semibold"><ChannelBadge type={chat.type} size="lg" /><span className="truncate">{chat.name}</span></p>
          <span className="flex shrink-0 items-center gap-2 rounded-full bg-[#e5e9f2] px-4 py-2 text-sm font-semibold"><UserRoundCheck className="size-4" /> Ambil alih</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-5">
          <Bubble from="customer">{chat.messages[0].text}</Bubble>
          <Bubble from="ai">
            Masih ada, Kak Rina. Stok 14, harganya Rp 189.000.
          </Bubble>
          <Bubble from="customer">{chat.messages[2].text}</Bubble>
          <Bubble from="ai">{chat.messages[3].text}</Bubble>
        </div>
        <p className={cn("m-4 mt-0 flex items-center justify-between rounded-full bg-[#f6f8fe] py-1.5 pl-5 pr-1.5 text-[15px]", soft)}>Tulis balasan <span className="grid size-10 place-items-center rounded-full bg-[#2347fa] text-white"><Send className="size-4" /></span></p>
      </div>
      <div className="hidden border-l border-[#e5e9f2] p-6 xl:block">
        <Tote className="aspect-[4/3] w-full rounded-2xl" />
        <p className="mt-4 text-lg font-semibold">Tas Kanvas Cokelat</p>
        <p className="text-[#5b5f7a]">Rp 189.000, stok 14</p>
        <p className="mt-6 text-sm text-[#5b5f7a]">Tag kontak</p>
        <p className="mt-2 w-fit rounded-full bg-[#eef2fd] px-3 py-1 text-sm">Tas kanvas</p>
      </div>
    </div>
  );
}

function Story() {
  return (
    <section data-story className="relative motion-safe:h-[620svh]">
      <div className="relative overflow-hidden motion-safe:sticky motion-safe:top-0 motion-safe:h-svh motion-safe:min-h-[600px]">
        {/* Boxes the moon travels through: hero, below the channels, centre, on top of the inbox. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 invisible">
          <div data-moon className="absolute left-1/2 top-[57svh] h-[36svh] w-[66vw] -translate-x-0 max-lg:ml-[-33vw] lg:left-auto lg:right-[4vw] lg:top-[18svh] lg:h-[min(66svh,600px)] lg:w-[36vw]" />
          <div data-moon className="absolute left-[calc(50%-15svh)] top-[92svh] size-[30svh] lg:left-[calc(50%-24svh)] lg:top-[86svh] lg:size-[48svh]" />
          <div data-moon className="absolute left-[calc(50%-min(35vw,24svh))] top-[calc(50%-min(35vw,24svh))] size-[min(70vw,48svh)]" />
          <div data-moon className="absolute right-[5vw] top-[14svh] size-[min(20svh,36vw)] lg:right-[max(12vw,calc(50vw-660px))] lg:top-[6svh] lg:size-[33svh]" />
        </div>

        <div data-back aria-hidden className="absolute left-1/2 top-[57svh] ml-[-42vw] grid h-[36svh] w-[84vw] place-items-center lg:left-auto lg:right-[4vw] lg:top-[18svh] lg:ml-0 lg:h-[min(66svh,600px)] lg:w-[36vw]">
          <span data-disc className="aspect-square h-[118%] rounded-full bg-[#dfe7ff]" />
        </div>
        <div data-hero className={cn(wrap, "relative flex flex-col pt-[104px] motion-safe:h-full motion-reduce:min-h-svh lg:justify-center lg:pt-10")}>
          <h1 data-title className={cn(huge, "text-[clamp(46px,13.4vw,72px)] lg:text-[clamp(64px,min(7vw,14.5svh),112px)]")}>
            {["Semua chat,", "satu tempat", "balas"].map((t) => <span key={t} className="block">{t} </span>)}
          </h1>
          <div data-under className="mt-5 lg:mt-9 lg:max-w-[40%]">
            <p className="max-w-[46ch] text-pretty text-[17px] leading-7 text-[#5b5f7a] lg:text-xl lg:leading-8">
              WhatsApp, Instagram, Facebook, dan Telegram masuk ke satu inbox. AI Agent menjawab dari data toko Anda, tim masuk saat dibutuhkan.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 lg:mt-8">
              <Link href="/register" className={primary}>Coba gratis 14 hari <ArrowRight className="size-5" /></Link>
              <a href="#harga" className={cn(quiet, "max-sm:hidden")}><Tag className="size-4" /> Lihat harga</a>
            </div>
          </div>
        </div>

        <div className="motion-safe:absolute motion-safe:inset-0 motion-reduce:py-16">
          <div className={cn(wrap, "flex h-full flex-col")}>
            <h2 data-scene2 className={cn(h2, "pt-[13svh] text-center lg:pt-[12svh]")}>Empat channel yang dipakai pelanggan Anda</h2>
            <ul className="mt-[5svh] grid grid-cols-2 gap-x-3 gap-y-5 lg:grid-cols-4 lg:gap-x-5">
              {CHANNELS.map((c) => (
                <li key={c.name} className="flex flex-col items-center text-center">
                  <span data-slot aria-hidden className="relative z-10 block size-[min(26vw,12svh)] lg:size-[min(13vw,22svh)]">
                    {/* Only without motion or without WebGL; otherwise the 3D logo stands here. */}
                    <ChannelBadge type={c.type} size="lg" className="hidden size-full motion-reduce:grid group-data-flat/page:grid [&>svg]:size-1/2" />
                  </span>
                  <div data-slotlabel className={cn(card, "-mt-[5svh] flex w-full flex-1 flex-col items-center px-3 pb-5 pt-[calc(5svh+14px)] lg:-mt-[9svh] lg:px-6 lg:pb-8 lg:pt-[calc(9svh+28px)]")}>
                    <h3 className="text-xl font-semibold lg:text-[28px]">{c.name}</h3>
                    <p className="mt-1.5 max-w-[24ch] text-pretty text-sm leading-5 text-[#5b5f7a] lg:text-base lg:leading-6">{c.can}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div data-sky aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:h-svh" />
        <div data-hero className="pointer-events-none absolute inset-x-0 top-0 hidden h-svh lg:block">
          <div data-note className={cn(card, "absolute bottom-[8svh] right-[30vw] w-[250px] p-5 shadow-[0_18px_50px_-24px_rgba(35,71,250,0.45)]")}>
            <p className="font-semibold">Chat hari ini</p>
            {[["AI Agent", 72, "bg-[#2347fa]"], ["Tim", 28, "bg-[#ffb648]"]].map(([who, n, tone]) => (
              <div key={who} className="mt-3 text-sm">
                <p className="flex justify-between"><span>{who}</span><span className={soft}>{n}%</span></p>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[#eef2fd]"><span className={cn("block h-full rounded-full", tone as string)} style={{ width: `${n}%` }} /></span>
              </div>
            ))}
            <p className={cn("mt-3 text-[13px]", soft)}>Contoh dari toko {SHOP}</p>
          </div>
        </div>

        <div className="motion-safe:absolute motion-safe:inset-0">
          <div className={cn(wrap, "relative h-full")}>
            <h2 data-scene3 className={cn(h2, "pt-[13svh] max-lg:max-w-[58%] max-lg:text-[32px] sm:max-lg:text-[52px] lg:max-w-[72%] lg:pt-[13svh]")}>Masuk ke satu inbox</h2>
            <div data-window className="inset-x-5 bottom-0 top-[31svh] mt-8 h-[70svh] motion-safe:absolute motion-safe:mt-0 motion-safe:h-auto sm:inset-x-8 lg:inset-x-12 lg:top-[33svh]"><InboxWindow /></div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- One sentence that lights up while scrolling ---------- */

function Pill({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span data-pill className={cn("mx-[0.08em] inline-flex h-[0.92em] items-center justify-center gap-[0.12em] rounded-full px-[0.24em] align-[0.06em]", className)}>{children}</span>;
}

function Statement() {
  return (
    <section data-statement className="relative py-[18svh] lg:py-[26svh]">
      <p className={cn(wrap, "text-pretty text-[34px] font-semibold leading-[1.22] tracking-[-0.03em] sm:text-[52px] lg:text-[clamp(56px,5.3vw,84px)]")}>
        <span data-words>Pelanggan bertanya</span> <Pill className="bg-[#ff7aa5] text-white"><MessageCircle className="size-[0.5em]" /></Pill>{" "}
        <span data-words>jam berapa saja. AI Agent</span> <Pill className="bg-[#2347fa] text-white"><Bot className="size-[0.56em]" /></Pill>{" "}
        <span data-words>mencari jawabannya di katalog</span> <Pill className="bg-[#efe6da] px-0"><Tote className="h-full w-[1.5em] rounded-full object-cover" /></Pill>{" "}
        <span data-words>dan dokumen toko Anda. Kalau pelanggan butuh orang, chat diteruskan ke tim</span> <Pill className="bg-[#ffb648] text-[#3a2300]"><UserRoundCheck className="size-[0.52em]" /></Pill>{" "}
        <span data-words>dan bot berhenti menjawab.</span>
      </p>
    </section>
  );
}

/* ---------- Four coloured scenes ---------- */

function AiArt() {
  const sources: [LucideIcon, string, string, string][] = [
    [FileText, "Aturan garansi", "PDF, 3 halaman", "-rotate-[7deg] bg-white text-[#23263f]"],
    [FileSpreadsheet, "Katalog produk", "Excel, 48 produk", "rotate-[3deg] bg-[#ffcb66] text-[#3a2300]"],
    [MessagesSquare, "Tanya jawab", "32 jawaban", "rotate-[9deg] bg-white text-[#23263f]"],
  ];
  return (
    <div className="relative mx-auto w-full max-w-[600px]">
      <p data-pop className="w-fit rounded-[28px] rounded-bl-lg bg-white px-6 py-4 text-lg font-medium text-[#23263f] lg:text-2xl">Tas kanvas cokelat masih ada?</p>
      <div className="mt-6 grid grid-cols-3 gap-3 lg:mt-8 lg:gap-4">
        {sources.map(([Icon, name, size, look]) => (
          <div key={name} data-card className={cn("flex aspect-[4/5] flex-col gap-3 rounded-[20px] p-3.5 lg:gap-4 lg:p-5", look)}>
            <Icon className="size-7 lg:size-9" strokeWidth={1.75} />
            <p className="text-[13px] font-semibold leading-tight [overflow-wrap:anywhere] lg:text-base">{name}<span className="mt-1 block font-normal">{size}</span></p>
          </div>
        ))}
      </div>
      <div data-pop className="relative ml-auto mt-4 flex w-[92%] items-center gap-4 rounded-[28px] rounded-br-lg bg-[#101f7d] p-4 text-white xl:mt-[-36px] lg:gap-6 lg:p-5">
        <Tote className="aspect-square w-[34%] shrink-0 rounded-2xl" />
        <div>
          <p className="flex items-center gap-2 text-sm text-[#c3cffe]"><Bot className="size-4" /> AI Agent</p>
          <p className="mt-1 text-lg font-medium leading-snug lg:text-2xl">Masih ada, Kak. Stok 14, Rp 189.000.</p>
        </div>
      </div>
    </div>
  );
}

function CommentArt() {
  return (
    <div className="relative mx-auto w-full max-w-[600px] pb-24 sm:pb-6">
      <div data-card className="w-[70%] -rotate-[4deg] overflow-hidden rounded-[24px] bg-white">
        <p className="flex items-center gap-2 px-5 py-3.5 font-semibold"><ChannelBadge type="instagram" size="lg" /> senjatas</p>
        <Tote className="aspect-square w-full" />
      </div>
      <p data-pop className="absolute right-0 top-[16%] w-[58%] rotate-[3deg] rounded-[24px] rounded-bl-lg bg-[#ff6c9b] px-4 py-3 font-medium leading-snug text-[#33000f] sm:px-5 sm:py-4 sm:text-lg lg:text-2xl">Harganya berapa kak?</p>
      <p data-pop className="absolute right-0 top-[36%] w-[60%] -rotate-[2deg] rounded-[24px] rounded-br-lg bg-white px-4 py-3 text-sm leading-snug sm:right-[4%] sm:top-[40%] sm:w-[54%] sm:px-5 sm:py-4 sm:text-base lg:text-lg"><span className="block text-sm font-semibold">Balasan komentar</span>Terima kasih, Kak. Detailnya kami kirim lewat DM.</p>
      <p data-pop className="absolute bottom-0 right-0 w-[66%] rotate-[2deg] rounded-[24px] rounded-br-lg bg-[#2347fa] px-4 py-3 text-sm leading-snug text-white sm:px-5 sm:py-4 sm:text-base lg:text-lg"><span className="flex items-center gap-2 text-sm font-semibold text-[#dbe3ff]"><Send className="size-4" /> DM otomatis</span>Halo Kak Rina, tas kanvasnya Rp 189.000. Mau lihat pilihan warnanya?</p>
    </div>
  );
}

function FlowArt() {
  const node = "absolute flex items-center gap-2 rounded-[18px] px-3 py-3 text-[13px] font-semibold leading-tight sm:gap-3 sm:rounded-[22px] sm:px-5 sm:py-4 sm:text-lg";
  return (
    <div className="relative mx-auto aspect-[6/8] w-full sm:aspect-[6/6.2] max-w-[600px]">
      <svg viewBox="0 0 600 620" preserveAspectRatio="none" fill="none" aria-hidden className="absolute inset-0 size-full" stroke="#22a565" strokeWidth="5" strokeLinecap="round">
        <path data-wire pathLength={1} d="M300 70V190" />
        <path data-wire pathLength={1} d="M300 250C300 340 110 300 110 400" />
        <path data-wire pathLength={1} d="M300 250V560" />
        <path data-wire pathLength={1} d="M300 250C300 340 490 300 490 400" />
      </svg>
      <div data-card className={cn(node, "left-[10%] top-[2%] w-[80%] sm:left-[14%] sm:w-[72%] bg-[#23263f] text-white")}><Zap className="size-6 shrink-0 text-[#ffcb66]" /> Pelanggan mengetik “katalog”</div>
      <div data-card className={cn(node, "left-[14%] top-[30%] w-[72%] bg-white")}><MessageCircle className="size-6 shrink-0 text-[#22a565]" /> Halo Kak, mau dibantu apa?</div>
      <div data-card className={cn(node, "left-0 top-[63%] w-[38%] flex-col !items-start bg-white")}><Package className="size-6 text-[#2347fa]" /> Kirim foto dan harga</div>
      <div data-card className={cn(node, "right-0 top-[63%] w-[38%] flex-col !items-start bg-white")}><UserRoundCheck className="size-6 text-[#e8457c]" /> Panggil tim</div>
      <div data-card className={cn(node, "bottom-0 left-[27%] w-[46%] bg-[#2347fa] text-white")}><Bot className="size-6 shrink-0" /> Tanya AI Agent</div>
    </div>
  );
}

const SENT = [
  { label: "Penerima", n: 1240, color: "#ffffff40" },
  { label: "Diterima", n: 1176, color: "#9db1ff" },
  { label: "Dibaca", n: 854, color: "#ffffff" },
  { label: "Klik tombol", n: 213, color: "#ffcb66" },
];

/** One dot per customer, filled in as the message is delivered, read and clicked. */
function fillDots(root: HTMLElement) {
  const el = root.querySelector("canvas");
  const ctx = el?.getContext("2d");
  if (!el || !ctx) return;
  const cols = 40;
  const rows = 31;
  const cell = 30;
  el.width = cols * cell;
  el.height = rows * cell;
  const fill = SENT.map((s, i) => ({ n: i ? 0 : s.n }));
  const draw = () => {
    ctx.clearRect(0, 0, el.width, el.height);
    for (let i = 0; i < cols * rows; i++) {
      const level = fill.findLastIndex((f) => i < f.n);
      ctx.fillStyle = SENT[Math.max(level, 0)].color;
      ctx.beginPath();
      ctx.arc((i % cols) * cell + cell / 2, Math.floor(i / cols) * cell + cell / 2, level === 3 ? 13 : 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  draw();
  if (window.matchMedia(STILL).matches) {
    SENT.forEach((s, i) => (fill[i].n = s.n));
    draw();
    return;
  }
  const tl = gsap.timeline({ onUpdate: draw, scrollTrigger: { trigger: root, start: "top 65%", once: true } });
  SENT.slice(1).forEach((s, i) => tl.to(fill[i + 1], { n: s.n, duration: 1.5, ease: "power2.inOut" }, 0.2 + i * 0.7));
}

function BroadcastArt() {
  const ref = useScene("all", fillDots);
  return (
    <div ref={ref} className="mx-auto w-full max-w-[640px]">
      <canvas role="img" aria-label="Contoh hasil broadcast: 1.240 penerima, 1.176 diterima, 854 dibaca, 213 klik tombol" className="aspect-[40/31] w-full" />
      <dl className="mt-6 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
        {SENT.map((s) => (
          <div key={s.label}>
            <dd className="text-2xl font-semibold tabular-nums tracking-[-0.02em] lg:text-[40px] lg:leading-[1.1]">{s.n.toLocaleString("id-ID")}</dd>
            <dt className="mt-1 flex items-center gap-2 text-[13px] lg:text-base"><span className="size-3 shrink-0 rounded-full" style={{ background: s.color }} />{s.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

const SCENES: { title: string; text: string; facts: string[]; look: string; art: React.ReactNode; flip?: boolean }[] = [
  { title: "AI yang hafal isi toko", text: "Unggah katalog dan dokumen Anda. AI Agent membacanya dulu sebelum menjawab pelanggan.", facts: ["PDF, Word, Excel, website, atau tanya jawab", "Enam gaya bahasa, dari ramah sampai singkat", "Bisa diuji dulu sebelum dinyalakan"], look: "bg-[#2347fa] text-white", art: <AiArt /> },
  { title: "Komentar jadi pembeli", text: "Komentar di Instagram dan Facebook dibalas, lalu percakapan lanjut di DM.", facts: ["Balas hanya komentar dengan kata tertentu", "Pasang di semua postingan atau beberapa saja", "Satu DM per komentar, sesuai aturan Meta"], look: "bg-[#ffe1ea]", art: <CommentArt />, flip: true },
  { title: "Alur jalan tanpa coding", text: "Tarik kotak, sambungkan, selesai. Pelanggan diarahkan ke katalog, AI, atau tim Anda.", facts: ["Mulai dari kata kunci, komentar, atau klik tombol", "Kirim teks, gambar, menu, dan katalog", "Oper ke tim di titik mana pun"], look: "bg-[#d9f3e4]", art: <FlowArt /> },
  { title: "Promo ke yang mau saja", text: "Broadcast WhatsApp hanya ke kontak yang setuju. Hasilnya terlihat per pesan.", facts: ["Pilih penerima lewat tag, atur jadwal WIB", "Balasan STOP langsung menghentikan promo", "Kontak tanpa persetujuan otomatis dilewati"], look: "bg-[#2347fa] text-white", art: <BroadcastArt />, flip: true },
];

function Scenes() {
  return (
    <div id="fitur" className="relative">
      {SCENES.map((s, i) => (
        <section key={s.title} data-scene className={cn("relative", i > 0 && "stage:-mt-[100vh]", i < SCENES.length - 1 ? "stage:h-[250vh]" : "stage:h-[150vh]")}>
          <div className="px-3 pb-4 sm:px-6 stage:sticky stage:top-0 stage:h-screen stage:py-6">
            <div data-panel className="mx-auto grid h-full max-w-[1480px] gap-3 rounded-[32px] bg-white p-3 shadow-[0_-24px_60px_-40px_rgba(35,71,250,0.5)] lg:grid-cols-2 lg:rounded-[40px] lg:p-4">
              <div className={cn("flex flex-col justify-center px-4 py-8 sm:px-10 lg:px-[clamp(32px,4vw,72px)]", s.flip && "lg:order-2")}>
                <h2 data-heading className={cn(huge, "text-[42px] sm:text-[60px] lg:text-[clamp(52px,min(5.4vw,11vh),92px)]")}>{s.title}</h2>
                <p className={cn("mt-6 max-w-[42ch] text-pretty text-lg leading-7 lg:text-xl lg:leading-8", soft)}>{s.text}</p>
                <ul className="mt-7 grid gap-3.5 text-[17px] leading-6">
                  {s.facts.map((f) => <li key={f} data-fact className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#2347fa] text-white"><Check className="size-3.5" strokeWidth={3} /></span>{f}</li>)}
                </ul>
              </div>
              <div data-art className={cn("grid place-items-center overflow-hidden rounded-[24px] px-4 py-10 sm:px-10 lg:rounded-[28px]", s.look)}>{s.art}</div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

/* ---------- Two rows of small cards that slide against each other ---------- */

const EXTRAS: [LucideIcon, string, string, string][][] = [
  [
    [UserRoundCheck, "Ambil alih chat", "Bot diam saat tim membalas", "bg-[#e3eaff] text-[#2347fa]"],
    [Package, "Katalog produk", "Impor langsung dari Excel", "bg-[#fff0d1] text-[#a86400]"],
    [Tags, "Kontak dan tag", "Tersimpan saat chat masuk", "bg-[#ffe1ea] text-[#c9265e]"],
    [Repeat2, "Variasi balasan", "Kalimat tidak selalu sama", "bg-[#d9f3e4] text-[#12804a]"],
    [Timer, "Batas 24 jam WhatsApp", "Sisa waktu terlihat di chat", "bg-[#dff2fd] text-[#0b76ad]"],
    [CalendarClock, "Jadwal broadcast", "Atur jam kirim dalam WIB", "bg-[#e3eaff] text-[#2347fa]"],
  ],
  [
    [Upload, "Impor kontak", "Nomor ganda langsung ditandai", "bg-[#d9f3e4] text-[#12804a]"],
    [Bot, "Balas otomatis per akun", "Pilih akun yang memakai AI", "bg-[#e3eaff] text-[#2347fa]"],
    [Plug, "Peringatan channel putus", "Muncul di dashboard Anda", "bg-[#ffe1ea] text-[#c9265e]"],
    [FileText, "Template pesan", "Siap dipakai berulang kali", "bg-[#dff2fd] text-[#0b76ad]"],
    [UserPlus, "Tugaskan chat", "Serahkan ke anggota tim", "bg-[#fff0d1] text-[#a86400]"],
    [ChartColumn, "Laporan", "Jumlah pesan dan waktu balas", "bg-[#e3eaff] text-[#2347fa]"],
  ],
];

function Extras() {
  return (
    <section data-extras className="overflow-hidden pt-24 lg:pt-36">
      <h2 data-heading className={cn(h2, wrap, "text-center")}>Fitur lain yang ikut siap</h2>
      <div className="mt-12 grid gap-4 lg:mt-16 lg:gap-5">
        {EXTRAS.map((row, r) => (
          <ul key={r} data-slide className="flex w-max gap-4 px-4 motion-reduce:w-auto motion-reduce:flex-wrap motion-reduce:justify-center lg:gap-5">
            {row.map(([Icon, title, text, tone]) => (
              <li key={title} className="flex w-[300px] items-center gap-4 rounded-[20px] bg-white p-5 lg:w-[360px] lg:p-6">
                <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl lg:size-16", tone)}><Icon className="size-7 lg:size-8" strokeWidth={1.9} /></span>
                <div>
                  <h3 className="font-semibold leading-6 lg:text-lg">{title}</h3>
                  <p className={cn("text-sm leading-5 lg:text-[15px]", soft)}>{text}</p>
                </div>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}

/* ---------- Start, price, questions ---------- */

function Start() {
  return (
    <section id="mulai" data-start className={cn(wrap, "py-24 lg:py-40")}>
      <h2 data-heading className={h2}>Siap dipakai dalam tiga langkah</h2>
      <ol className="mt-12 grid gap-4 lg:mt-16 lg:gap-5">
        {STEPS.map((s, i) => (
          <li key={s.title} data-step className={cn(card, "grid gap-x-10 gap-y-3 p-6 lg:grid-cols-[110px_1fr_1fr] lg:items-center lg:px-12 lg:py-9")}>
            <span className="text-[56px] font-semibold leading-none tracking-[-0.04em] text-[#2347fa] lg:text-[88px]">{i + 1}</span>
            <h3 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] lg:text-[44px]">{s.title}</h3>
            <p className="max-w-[46ch] text-pretty text-[17px] leading-7 text-[#5b5f7a] lg:text-lg">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const PLAN_LOOK = [
  { card: "bg-white", line: "border-[#e5e9f2]", quiet: soft, cta: quiet },
  { card: "bg-[#2347fa] text-white", line: "border-white/25", quiet: "text-[#e1e7ff]", cta: cn(button, "bg-white text-[#2347fa] hover:bg-[#e3eaff] focus-visible:ring-white") },
];

function Price({ plans }: { plans: SamplePlan[] }) {
  const standard = plans.length === 3;
  return (
    <section id="harga" className={cn(wrap, "scroll-mt-10 pb-24 lg:pb-40")}>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <h2 data-heading className={cn(h2, "max-w-[12ch]")}>Harga jelas per bulan</h2>
        <p className="max-w-[34ch] text-lg leading-7 text-[#5b5f7a]">{TRIAL}. Paket dipilih setelah masa coba selesai.</p>
      </div>
      <div className="mt-12 grid gap-4 lg:mt-16 lg:grid-cols-3 lg:gap-5">
        {plans.map((p, i) => {
          const look = PLAN_LOOK[p.highlight ? 1 : 0];
          return (
            <div key={p.id} data-plan className={cn("rounded-[24px] p-6 lg:p-8", look.card)}>
              <h3 className="flex items-center justify-between text-2xl font-semibold">{p.name}{p.highlight && <span className="rounded-full bg-[#ffcb66] px-3 py-1 text-sm font-medium text-[#3a2300]">Populer</span>}</h3>
              <p className={cn("mt-2 min-h-12 leading-6", look.quiet)}>{p.description}</p>
              <p className="mt-6 whitespace-nowrap text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums xl:text-[52px]">{p.priceIdr ? rupiah(p.priceIdr) : "Hubungi kami"}</p>
              {p.priceIdr > 0 && <p className={cn("mt-2", look.quiet)}>per {p.period === "year" ? "tahun" : "bulan"}</p>}
              <Link href="/register" className={cn(look.cta, "mt-7 w-full")}><UserPlus className="size-4" /> Pilih {p.name}</Link>
              <dl className="mt-7 text-[15px] leading-6">
                {standard
                  ? PLAN_LIMITS.map((l) => {
                      const v = l.values[i];
                      return (
                        <div key={l.label} className={cn("flex items-center justify-between gap-4 border-t py-2.5", look.line)}>
                          <dt className={look.quiet}>{l.label}</dt>
                          <dd className="shrink-0 font-semibold">{typeof v === "string" ? v : v ? <><Check className="size-5" strokeWidth={2.5} /><span className="sr-only">Ya</span></> : <><Minus className="size-5 opacity-50" /><span className="sr-only">Tidak</span></>}</dd>
                        </div>
                      );
                    })
                  : p.features.map((f) => <div key={f} className={cn("border-t py-2.5", look.line)}><dt>{f}</dt></div>)}
              </dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Questions({ email }: { email: string }) {
  return (
    <section id="faq" className={cn(wrap, "grid gap-x-20 gap-y-10 pb-24 lg:grid-cols-[1fr_1.4fr] lg:pb-36")}>
      <div>
        <h2 data-heading className={h2}>Yang sering ditanya</h2>
        {email && <a href={`mailto:${email}`} className={cn("mt-6 inline-flex items-center gap-2 rounded text-lg text-[#2347fa] underline underline-offset-4", ring)}><Mail className="size-5" /> {email}</a>}
      </div>
      <Accordion multiple={false} defaultValue={["faq-0"]} className="grid gap-3">
        {FAQS.map((f, i) => (
          <AccordionItem key={f.q} value={`faq-${i}`} className="rounded-[20px] border-0 bg-white px-5 lg:px-7">
            <AccordionTrigger className="items-center gap-4 py-5 text-lg font-semibold hover:no-underline lg:text-xl [&_svg]:size-5!">{f.q}</AccordionTrigger>
            <AccordionContent className="max-w-[62ch] pb-6 text-[17px] leading-7 text-[#5b5f7a]">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

function Ending({ siteName }: { siteName: string }) {
  const links = [...LINKS, ["/contact", "Kontak"], ["/privacy", "Kebijakan privasi"], ["/terms", "Syarat & ketentuan"], ["/data-deletion", "Penghapusan data"]];
  return (
    <footer>
      <section className="relative overflow-hidden rounded-t-[32px] bg-[#dfe7ff] lg:rounded-t-[40px]">
        <div aria-hidden className="pointer-events-none invisible absolute inset-0">
          <div data-moon className="absolute bottom-[-70px] left-[calc(50%-min(42vw,250px))] size-[min(84vw,500px)] lg:bottom-[-150px] lg:left-[calc(50%-340px)] lg:size-[680px]" />
        </div>
        <div className={cn(wrap, "flex flex-col items-center pb-[calc(84vw+40px)] pt-20 text-center sm:pb-[520px] lg:pb-[620px] lg:pt-28")}>
          <h2 data-heading className={cn(huge, "max-w-[13ch] text-[48px] sm:text-[80px] lg:text-[clamp(88px,8.6vw,140px)]")}>Toko tutup, chat tetap dibalas</h2>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/register" className={primary}>Coba gratis 14 hari <ArrowRight className="size-5" /></Link>
            <Link href="/contact" className={cn(quiet, "bg-white hover:bg-[#f6f8fe]")}><Mail className="size-4" /> Hubungi kami</Link>
          </div>
        </div>
        <div data-sky aria-hidden className="pointer-events-none absolute inset-0" />
      </section>
      <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-10 gap-y-5 pb-24 pt-10 text-[15px] text-[#5b5f7a]")}>
        <p>© {new Date().getFullYear()} {siteName}</p>
        <nav aria-label="Kaki halaman" className="flex flex-wrap gap-x-7 gap-y-3">
          {links.map(([href, label]) => <a key={href} href={href} className={cn("rounded hover:text-[#2347fa]", ring)}>{label}</a>)}
        </nav>
      </div>
    </footer>
  );
}

/* ---------- Page ---------- */

export function LandingOrbit({ logoUrl, siteName, email, plans }: OldSampleProps) {
  const { page, state } = useOrbit();

  useEffect(() => {
    const root = page.current;
    if (!root) return;
    const orbit = state.current;
    const mm = gsap.matchMedia(root);
    let live = true;
    // Text is split into lines, so wait for the typeface.
    document.fonts.ready.then(() => {
      if (!live) return;
      mm.add({ motion: MOTION, stage: STAGE }, (context) => {
        const { motion, stage } = context.conditions as { motion: boolean; stage: boolean };
        if (!motion) return;
        const all = (q: string, from: Element = root) => gsap.utils.toArray<HTMLElement>(q, from);
        tellStory(all("[data-story]")[0], orbit);

        const words = SplitText.create("[data-words]", { type: "words" }).words;
        const say = all("[data-statement]")[0];
        gsap.timeline({ scrollTrigger: { trigger: say, start: "top 65%", end: "bottom 75%", scrub: 0.5 } })
          .fromTo(words, { opacity: 0.16 }, { opacity: 1, stagger: 0.12, duration: 0.3, ease: "none" }, 0)
          .from("[data-pill]", { scale: 0, rotation: -30, duration: 0.5, stagger: { amount: 2.6 }, ease: "back.out(1.8)" }, 0.35);

        all("[data-scene]").forEach((scene, i, scenes) => {
          const heading = SplitText.create(all("[data-heading]", scene), { type: "lines,words", mask: "lines", linesClass: "pb-[0.12em] -mb-[0.12em]" });
          const tl = gsap.timeline({ defaults: { ease: "power4.out" }, scrollTrigger: { trigger: scene, start: "top 70%", once: true } });
          tl.from(heading.words, { yPercent: 110, duration: 0.95, stagger: 0.06 }, 0)
            .from(all("[data-fact]", scene), { x: -28, autoAlpha: 0, duration: 0.7, stagger: 0.09 }, 0.35)
            .from(all("[data-card]", scene), { y: 160, rotation: (n: number) => (n % 2 ? 16 : -16), autoAlpha: 0, duration: 1.1, stagger: 0.12 }, 0.1)
            .from(all("[data-pop]", scene), { scale: 0.5, y: 50, autoAlpha: 0, transformOrigin: "0% 100%", duration: 0.75, stagger: 0.32, ease: "back.out(1.5)" }, 0.5);
          const wires = all("[data-wire]", scene);
          if (wires.length) tl.fromTo(wires, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, stagger: 0.18, ease: "power2.inOut" }, 0.5);
          // The next scene slides over this one.
          if (stage && scenes[i + 1]) {
            gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: scenes[i + 1], start: "top bottom", end: "top top", scrub: true } })
              .to(all("[data-panel]", scene), { scale: 0.9, duration: 1 }, 0)
              .to(all("[data-panel]", scene), { autoAlpha: 0, duration: 0.15 }, 0.82);
          }
        });

        all("[data-extras], [data-start], #harga, #faq, footer").forEach((part) => {
          const heading = SplitText.create(all("[data-heading]", part), { type: "lines,words", mask: "lines", linesClass: "pb-[0.12em] -mb-[0.12em]" });
          gsap.from(heading.words, { yPercent: 110, duration: 0.95, stagger: 0.06, ease: "power4.out", scrollTrigger: { trigger: part, start: "top 70%", once: true } });
        });
        const over = (row: HTMLElement) => Math.max(row.offsetWidth - innerWidth, 0);
        gsap.utils.toArray<HTMLElement>("[data-slide]", root).forEach((row, i) => gsap.fromTo(row, { x: () => (i ? -over(row) : 0) }, { x: () => (i ? 0 : -over(row)), ease: "none", scrollTrigger: { trigger: "[data-extras]", start: "top bottom", end: "bottom top", scrub: 0.6, invalidateOnRefresh: true } }));
        all("[data-step]").forEach((step) => gsap.from(step, { y: 70, autoAlpha: 0, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: step, start: "top 85%", once: true } }));
        gsap.from("[data-plan]", { y: 120, rotation: (i: number) => (i - 1) * 5, autoAlpha: 0, duration: 1, stagger: 0.1, ease: "power3.out", scrollTrigger: { trigger: "[data-plan]", start: "top 85%", once: true } });
        return () => void Object.assign(orbit, { moon: 0, line: 0, gather: 0 });
      });
      ScrollTrigger.refresh();
    });
    return () => {
      live = false;
      mm.revert();
    };
  }, [page, state]);

  return (
    <div ref={page} className="group/page relative bg-[#f6f8fe] text-[#23263f] [overflow-x:clip]">
      <Header logoUrl={logoUrl} siteName={siteName} />
      <main>
        <Story />
        <Statement />
        <Scenes />
        <Extras />
        <Start />
        <Price plans={plans} />
        <Questions email={email} />
      </main>
      <Ending siteName={siteName} />
    </div>
  );
}
