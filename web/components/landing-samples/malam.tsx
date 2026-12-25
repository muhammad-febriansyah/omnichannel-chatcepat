"use client";

/* Sample 3 "24 Jam": scrolling runs one night from closing time to opening time while chats get answered. */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, Clock, Tag } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import type { ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type OldSampleProps } from "./content";
import { gsap, Play, STAGE, useScene } from "./motion";
import { AiPanel, AppWindow, BroadcastPanel, CommentPanel, DashboardScreen, FlowPanel, ring, soft, TeamPanel } from "./screens";
import type { ShopState } from "./shop";
import { ChannelTable, Closing, Facts, Faq, h2, lead, MoreFeatures, onDark, onDarkQuiet, Pricing, section, SecurityList, SiteFooter, SiteHeader, StepList, wrap } from "./sections";

const SHIFTS: { when: string; who: string; text: string; example: string; reply: string }[] = [
  { when: "Siang, tim di toko", who: "AI dan tim bersama", text: "AI menjawab pertanyaan yang berulang. Tim fokus ke pesanan dan pelanggan yang ragu.", example: "“Bisa bayar pakai QRIS?”", reply: "Dijawab AI" },
  { when: "Malam, toko tutup", who: "AI Agent", text: "Stok, harga, garansi, dan jam buka tetap terjawab dari data toko Anda.", example: "“Tas cokelat masih ada?”", reply: "Dijawab AI" },
  { when: "Kapan saja, butuh keputusan", who: "Tim Anda", text: "Harga khusus atau keluhan diteruskan. Chat menunggu di inbox dengan status “Menunggu”.", example: "“200 pcs bisa harga khusus?”", reply: "Menunggu tim" },
];

const TABS: { label: string; title: string; text: string; facts: [string, string][]; view: React.ReactNode }[] = [
  { label: "AI Agent", title: "Jawaban dari data toko", text: "AI membaca dokumen Anda sebelum menjawab.", facts: [["Sumber", "PDF, Word, TXT, Excel, website, dan tanya jawab."], ["Gaya bahasa", "Ramah, profesional, santai, singkat, empatik, atau promosi."], ["Uji AI", "Coba pengaturan baru sebelum disimpan."]], view: <AiPanel /> },
  { label: "Alur otomatis", title: "Langkah tanpa coding", text: "Tarik kotak, sambungkan, lalu aktifkan.", facts: [["Pemicu", "Kata kunci, pesan pertama, komentar, atau klik tombol."], ["Langkah", "Teks, gambar, katalog, menu, tag, dan AI."], ["Akhir alur", "Selesai otomatis atau dioper ke tim."]], view: <FlowPanel /> },
  { label: "Komentar", title: "Komentar jadi percakapan", text: "Untuk Instagram dan Facebook Page.", facts: [["Balasan publik", "Tulis beberapa variasi supaya tidak berulang."], ["DM otomatis", "Satu DM per komentar, sesuai aturan Meta."], ["Pilih postingan", "Semua postingan atau beberapa saja."]], view: <CommentPanel /> },
  { label: "Broadcast", title: "Promo ke yang setuju", text: "Khusus WhatsApp, dengan jadwal WIB.", facts: [["Penerima", "Pilih berdasarkan tag kontak."], ["Hasil", "Terkirim, diterima, dibaca, dan klik."], ["Berhenti", "Balasan STOP langsung diproses."]], view: <BroadcastPanel /> },
  { label: "Tim", title: "Kerja bareng, tidak dobel", text: "Setiap chat jelas siapa yang memegang.", facts: [["Ambil alih", "Bot diam selama tim membalas."], ["Tugaskan", "Serahkan chat ke anggota tim tertentu."], ["Kinerja", "Lihat jumlah pesan dan waktu balas."]], view: <TeamPanel /> },
];

/** One example night. `at` is minutes after closing time, 21.00. */
const NIGHT: { at: number; time: string; type: ChannelType; name: string; ask: string; reply: string; team?: boolean }[] = [
  { at: 14, time: "21.14", type: "wa_official", name: "Hendra", ask: "Masih buka, Kak?", reply: "Toko buka lagi jam 09.00. Saya bisa bantu cek stok atau harga sekarang." },
  { at: 160, time: "23.40", type: "instagram", name: "Rina", ask: "Tas kanvas cokelat masih ada?", reply: "Masih ada, stok 14. Harganya Rp 189.000." },
  { at: 315, time: "02.15", type: "telegram", name: "Agus", ask: "Bisa bayar pakai QRIS?", reply: "Bisa, Kak. Kami terima QRIS dan transfer bank." },
  { at: 510, time: "05.30", type: "wa_official", name: "Toko Sinar Jaya", ask: "Ambil 200 pcs bisa harga khusus?", reply: "Saya teruskan ke tim. Dibalas setelah toko buka.", team: true },
];
const NIGHT_LENGTH = 720;

// Fixed star positions in the right part and the top edge of the sky, away from the text.
const STARS = Array.from({ length: 70 }, (_, i) => {
  const noise = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;
  const a = noise(i + 1);
  const b = noise(i + 101);
  return i % 4 ? { x: 48 + a * 51, y: b * 92, r: 1 + (i % 3) * 0.4 } : { x: a * 100, y: 1 + b * 9, r: 1 };
});

/** Before the scene runs, and without motion: night, every chat already handled. */
const RESTING: ShopState = { day: 0, open: 0, chats: [1, 1, 1, 1], replied: [1, 1, 1, 1] };

function runNight(root: HTMLElement, state: React.RefObject<ShopState>, draw: () => void) {
  const shop = state.current;
  const $ = gsap.utils.selector(root);
  const moon = $("[data-moon]")[0] as HTMLElement;
  const air = moon.parentElement as HTMLElement;
  const clock = $("[data-clock]")[0] as HTMLElement;
  const DUSK = 1; // the headline leaves first
  const at = (minutes: number) => DUSK + (minutes / NIGHT_LENGTH) * 8;

  const tl = gsap.timeline({
    defaults: { ease: "none" },
    onUpdate: draw,
    scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true },
  });
  tl.to("[data-intro]", { y: -60, autoAlpha: 0, duration: 0.6 }, 0)
    .fromTo("[data-watch]", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.5 }, 0.6)
    // The four example chats of the first screen make room for the real night.
    .to(shop.chats, { 0: 0, 1: 0, 2: 0, 3: 0, duration: 0.5 }, 0)
    .to(shop.replied, { 0: 0, 1: 0, 2: 0, 3: 0, duration: 0.01 }, 0.6);

  const time = { m: 0 };
  tl.to(time, {
    m: NIGHT_LENGTH,
    duration: 8,
    onUpdate: () => {
      const m = Math.round(time.m) + 21 * 60;
      clock.textContent = `${String(Math.floor(m / 60) % 24).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;
    },
  }, DUSK).fromTo("[data-hours]", { scaleX: 0 }, { scaleX: 1, duration: 8 }, DUSK);

  NIGHT.forEach((n, i) => {
    const t = at(n.at);
    tl.from($("[data-night]")[i], { autoAlpha: 0, y: 16, duration: 0.35, ease: "power2.out" }, t)
      .to(shop.chats, { [i]: 1, duration: 0.35, ease: "back.out(1.4)" }, t)
      .from($("[data-reply]")[i], { autoAlpha: 0, duration: 0.3 }, t + 0.5)
      .to(shop.replied, { [i]: 1, duration: 0.1 }, t + 0.5)
      .to("[data-eye]", { scaleY: 0.1, transformOrigin: "50% 50%", duration: 0.07, yoyo: true, repeat: 1 }, t + 0.4);
  });

  // The moon crosses the sky and sets behind the shop.
  tl.to(moon, { x: () => moon.offsetWidth - air.clientWidth, duration: at(600) }, 0)
    .to(moon, { y: () => air.clientHeight * 0.38, duration: 3, ease: "power2.in" }, at(600) - 3)
    .to(moon, { autoAlpha: 0, duration: 0.7 }, at(600) - 0.7);

  // Midnight, first light, then opening time.
  tl.to("[data-sky]", { backgroundColor: "#0e1434", duration: 2 }, at(60))
    .to("[data-sky]", { backgroundColor: "#46588f", duration: 1.1 }, at(540))
    .to("[data-sky]", { backgroundColor: "#cdd8ec", duration: 0.7 }, at(640))
    .to("[data-stars]", { autoAlpha: 0, duration: 0.8 }, at(530))
    .to(shop, { day: 1, duration: 1.8, ease: "power1.inOut" }, at(540))
    .to("[data-watch]", { color: "#1b2559", duration: 0.2 }, at(652))
    .to("[data-team]", { color: "#7a4a10", duration: 0.2 }, at(652))
    .to("[data-closed]", { autoAlpha: 0, duration: 0.15 }, at(700))
    .fromTo("[data-open]", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, at(706))
    .to(shop, { open: 1, duration: 0.6, ease: "power2.inOut" }, at(700))
    .to({}, { duration: 0.9 });
  return () => {
    clock.textContent = "21.00";
    Object.assign(shop, structuredClone(RESTING));
    draw();
  };
}

/** Loads the 3D shop only on screens wide enough to show it. */
function useShop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<ShopState>(structuredClone(RESTING));
  const shop = useRef<ReturnType<typeof import("./shop").createShop> | null>(null);
  const draw = useCallback(() => shop.current?.draw(state.current), []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !window.matchMedia("(min-width: 64rem)").matches) return;
    let gone = false;
    const watch = new ResizeObserver(() => {
      shop.current?.resize();
      draw();
    });
    // Waiting for the font keeps the shop sign in the page's typeface.
    Promise.all([import("./shop"), document.fonts.load("600 72px Poppins")])
      .then(([{ createShop }]) => {
        if (gone) return;
        shop.current = createShop(el);
        draw();
        el.dataset.ready = "true";
        watch.observe(el);
      })
      .catch(() => {}); // No WebGL: the still picture behind the canvas stays.
    return () => {
      gone = true;
      watch.disconnect();
      shop.current?.dispose();
      shop.current = null;
    };
  }, [draw]);
  return { canvas, state, draw };
}

/** ChatCepat's moon mascot as vector, sharp at hero size. */
function Moon({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 430 420" aria-hidden="true" className={cn("overflow-visible", className)}>
      <defs>
        <linearGradient id={`${id}m`} x1="0.75" y1="0.1" x2="0.25" y2="0.9">
          <stop offset="0.1" stopColor="#3dafec" />
          <stop offset="0.85" stopColor="#4866e4" />
        </linearGradient>
        <mask id={`${id}b`}>
          <rect x="-20" y="-20" width="480" height="470" fill="#fff" />
          <circle cx="304" cy="172" r="151" fill="#000" />
          <path d="M212 270C217 305 214 334 203 356C236 361 257 342 271 308Z" fill="#000" />
          <path d="M12 315 113 261M30 358 127 307M76 379 100 360" stroke="#000" strokeWidth="58" strokeLinecap="round" />
        </mask>
      </defs>
      <circle cx="227" cy="209" r="209" fill={`url(#${id}m)`} mask={`url(#${id}b)`} />
      <path d="M12 315 113 261M30 358 127 307M76 379 100 360" stroke="#4866e4" strokeWidth="22" strokeLinecap="round" fill="none" />
      <g data-eye>
        <ellipse cx="283" cy="166" rx="24" ry="32" transform="rotate(-26 283 166)" fill="#4e7ce8" />
        <circle cx="286" cy="149" r="7.5" fill="#fff" />
        <circle cx="281" cy="185" r="3.5" fill="#fff" />
      </g>
      <g data-eye>
        <ellipse cx="361" cy="126" rx="24" ry="32" transform="rotate(-26 361 126)" fill="#41a6ec" />
        <circle cx="365" cy="110" r="7.5" fill="#fff" />
        <circle cx="360" cy="146" r="3.5" fill="#fff" />
      </g>
      <path d="M335 224Q386 247 393 194" fill="none" stroke="#4a8fe9" strokeWidth="13" strokeLinecap="round" />
    </svg>
  );
}

export function LandingMalam({ logoUrl, siteName, email, plans }: OldSampleProps) {
  const { canvas, state, draw } = useShop();
  const night = useScene(STAGE, useCallback((root: HTMLElement) => runNight(root, state, draw), [state, draw]));
  const [tab, setTab] = useState(0);
  const t = TABS[tab];

  return (
    <div className="bg-[#f3f5fa] text-brand-navy">
      <SiteHeader logoUrl={logoUrl} siteName={siteName} dark />
      <main>
        <div ref={night} className="bg-[#161d45] stage:h-[520vh]">
          <div data-stage className="relative overflow-hidden stage:sticky stage:top-0 stage:h-dvh">
            <div data-sky aria-hidden className="absolute inset-0 bg-[#161d45]">
              <div data-stars className="absolute inset-0 hidden lg:block">
                {STARS.map((s, i) => (
                  <span key={i} className="absolute rounded-full bg-[#c9d4ff]" style={{ left: `${s.x.toFixed(2)}%`, top: `${s.y.toFixed(2)}%`, width: s.r * 2, height: s.r * 2, opacity: 0.35 + (i % 4) * 0.15 }} />
                ))}
              </div>
            </div>
            <div className={cn(wrap, "relative grid items-center gap-x-12 text-[#eef1f8] lg:grid-cols-[1fr_1.05fr] stage:h-full")}>
              <div data-intro className="pt-12 sm:pt-20 lg:py-16 stage:col-start-1 stage:row-start-1 stage:py-0">
                <h1 className="text-balance text-[36px] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[52px]">Toko tutup jam 9, chat tetap dibalas</h1>
                <p className="mt-5 max-w-[48ch] text-pretty text-base leading-7 text-[#c9d2ec] sm:text-lg sm:leading-8">
                  AI Agent menjawab WhatsApp, Instagram, Facebook, dan Telegram dari data toko Anda. Yang butuh keputusan menunggu tim di pagi hari.
                </p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <Link href="/register" className={onDark}>Coba gratis 14 hari <ArrowRight className="size-4" /></Link>
                  <a href="#harga" className={onDarkQuiet}><Tag className="size-4" /> Lihat harga</a>
                </div>
                <p className="mt-4 text-sm text-[#c9d2ec]">Semua fitur Pro, tanpa kartu kredit</p>
              </div>

              <div aria-hidden className="relative mt-6 aspect-square w-full max-w-[420px] justify-self-center lg:mt-0 lg:h-[520px] lg:max-w-none lg:aspect-auto stage:col-start-2 stage:row-start-1 stage:h-full">
                <div data-moon className="absolute right-0 top-[4%] w-[26%] lg:top-[9%] lg:w-[132px]"><Moon className="block w-full" /></div>
                {/* eslint-disable-next-line @next/next/no-img-element -- still of the 3D shop for phones and browsers without WebGL */}
                <img src="/landing-samples/shop-night.png" alt="" className="absolute inset-0 size-full object-contain lg:has-[+[data-ready]]:hidden" />
                <canvas ref={canvas} className="absolute inset-0 hidden size-full lg:block" />
              </div>

              <div data-watch className="pb-14 sm:pb-20 lg:col-span-full stage:invisible stage:col-span-1 stage:col-start-1 stage:row-start-1 stage:pb-0">
                <div aria-hidden className="hidden stage:block">
                  <p data-clock className="text-[88px] font-semibold leading-none tracking-[-0.03em] tabular-nums">21.00</p>
                  <div className="relative mt-3 h-7 text-lg font-medium">
                    <p data-closed className="absolute">Toko tutup, AI Agent berjaga</p>
                    <p data-open className="absolute">Toko buka, tim tinggal membalas satu chat</p>
                  </div>
                  <div className="mt-5 h-1 bg-current/25"><div data-hours className="h-full origin-left bg-current" /></div>
                  <p className="mt-2 flex justify-between text-sm tabular-nums"><span>21.00</span><span>03.00</span><span>09.00</span></p>
                </div>
                <h2 className="text-xl font-semibold stage:sr-only">Contoh satu malam di Senja Tas</h2>
                <ol className="mt-4 divide-y divide-current/15 stage:mt-5">
                  {NIGHT.map((n) => (
                    <li key={n.time} data-night className="grid grid-cols-[52px_1fr] py-3 text-[15px] leading-6">
                      <span className="tabular-nums opacity-80">{n.time}</span>
                      <div>
                        <p className="flex items-start gap-2 font-medium"><ChannelBadge type={n.type} size="sm" className="mt-1" />{n.name}: {n.ask}</p>
                        <p data-reply className="mt-0.5 flex gap-2">
                          {n.team ? <Clock data-team className="mt-1 size-4 shrink-0 text-[#f0c987]" /> : <Bot className="mt-1 size-4 shrink-0" />}
                          <span className="opacity-85">{n.reply}</span>
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#cdd8ec]">
          <section className={section}>
            <h2 className={h2}>Pagi hari, semua sudah tercatat</h2>
            <p className={lead}>Buka dashboard dan lihat berapa chat yang sudah dijawab, berapa yang menunggu tim, dan jam berapa pelanggan paling ramai.</p>
            <Play className="mt-10"><AppWindow active="Dashboard"><DashboardScreen /></AppWindow></Play>
          </section>
        </div>

        <section className={section}>
          <h2 className={h2}>Siapa menjawab, dan kapan</h2>
          <p className={lead}>AI tidak menggantikan tim. Ini pembagiannya.</p>
          <ul className="mt-10 divide-y divide-[#d8dfec] border-y border-[#d8dfec]">
            {SHIFTS.map((s) => (
              <li key={s.when} className="grid gap-x-8 gap-y-2 py-6 leading-7 md:grid-cols-[220px_1fr_260px]">
                <div>
                  <p className={cn("text-[15px]", soft)}>{s.when}</p>
                  <h3 className="text-lg font-semibold">{s.who}</h3>
                </div>
                <p className={cn("max-w-[56ch]", soft)}>{s.text}</p>
                <p className="text-[15px]">
                  {s.example}
                  <span className={cn("block font-medium", s.reply === "Dijawab AI" ? "text-[#3a56d4]" : "text-amber-800")}>{s.reply}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <div id="fitur" className="scroll-mt-0 bg-[#eaeef6]">
          <section className={section}>
            <h2 className={h2}>Fitur yang bekerja bersama</h2>
            <div role="tablist" aria-label="Fitur" className="mt-8 flex gap-1 overflow-x-auto border-b border-[#cdd6e6]">
              {TABS.map((x, i) => (
                <button
                  key={x.label}
                  type="button"
                  role="tab"
                  id={`tab-${i}`}
                  aria-selected={i === tab}
                  aria-controls="panel-fitur"
                  tabIndex={i === tab ? 0 : -1}
                  onClick={() => setTab(i)}
                  onKeyDown={(e) => {
                    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                    if (!step) return;
                    const next = (tab + step + TABS.length) % TABS.length;
                    setTab(next);
                    document.getElementById(`tab-${next}`)?.focus();
                  }}
                  className={cn("-mb-px h-12 shrink-0 border-b-2 px-4 text-[15px] font-medium transition-colors focus-visible:ring-inset focus-visible:ring-offset-0", ring, i === tab ? "border-[#3a56d4] text-[#3a56d4]" : cn("border-transparent hover:text-brand-navy", soft))}
                >
                  {x.label}
                </button>
              ))}
            </div>
            <div id="panel-fitur" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-10 grid items-start gap-x-16 gap-y-8 lg:min-h-[540px] lg:grid-cols-12">
              <div className="lg:col-span-5">
                <h3 className="text-2xl font-semibold leading-8">{t.title}</h3>
                <p className={cn("mt-2 leading-7", soft)}>{t.text}</p>
                <Facts items={t.facts} className="mt-6" />
              </div>
              <Play key={tab} className="min-w-0 lg:col-span-7">{t.view}</Play>
            </div>
          </section>
        </div>

        <section id="channel" className={section}>
          <h2 className={cn(h2, "mb-8")}>Yang bisa dilakukan di tiap channel</h2>
          <ChannelTable />
        </section>

        <div className="bg-[#eaeef6]">
          <section className={section}>
            <h2 className={cn(h2, "mb-10")}>Siap berjaga dalam tiga langkah</h2>
            <StepList />
          </section>
        </div>

        <section className={section}>
          <h2 className={cn(h2, "mb-10")}>Detail yang membantu setiap hari</h2>
          <MoreFeatures />
        </section>

        <div className="border-t border-[#d8dfec]"><Pricing plans={plans} /></div>

        <section className={cn(section, "grid gap-x-16 gap-y-8 pt-0 sm:pt-0 lg:grid-cols-[1fr_1.8fr]")}>
          <h2 className={h2}>Data dan izin pelanggan</h2>
          <SecurityList />
        </section>

        <Faq email={email} />
        <Closing className="bg-[#161d45]" title="Nyalakan sebelum toko tutup nanti malam" text="Hubungkan satu channel, unggah info toko, dan uji jawabannya dulu." />
      </main>
      <SiteFooter siteName={siteName} logoUrl={logoUrl} />
    </div>
  );
}
