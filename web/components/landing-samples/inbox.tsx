"use client";

/* Sample 1 "Inbox": scattered chats fly into one inbox while scrolling, then one product view per capability. */
import Link from "next/link";
import { ArrowRight, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { rupiah } from "@/lib/format";
import { CHATS, type OldSampleProps } from "./content";
import { gsap, placeIn, Play, STAGE, useScene } from "./motion";
import { AiPanel, AppWindow, BroadcastPanel, ChatRow, DashboardScreen, FlowPanel, InboxScreen, soft } from "./screens";
import { ChannelTable, Closing, Facts, Faq, h2, lead, MoreFeatures, Pricing, primary, secondary, section, SecurityList, SiteFooter, SiteHeader, StepList, UseTable, wrap } from "./sections";

const ROWS: { title: string; text: string; facts: [string, string][]; view: React.ReactNode }[] = [
  {
    title: "AI menjawab dari data toko Anda",
    text: "Anda yang menentukan sumbernya. Kalau jawabannya tidak ada, chat diteruskan ke tim.",
    facts: [
      ["Sumber yang bisa dibaca", "PDF, Word, TXT, Excel, halaman website, dan tanya jawab yang Anda ketik."],
      ["Peran dan gaya bahasa", "Pilih peran, seperti layanan pelanggan, penjualan, atau reservasi, lalu gaya bicaranya."],
      ["Uji sebelum dipakai", "Tanya AI dengan pengaturan terbaru sebelum pelanggan mencobanya."],
    ],
    view: <AiPanel />,
  },
  {
    title: "Alur otomatis tanpa coding",
    text: "Susun langkah dengan menarik kotak. Satu alur bisa dimulai dari chat, komentar, atau klik tombol.",
    facts: [
      ["Pemicu", "Kata kunci, pesan pertama, komentar, klik tombol, atau jadwal broadcast."],
      ["Langkah", "Kirim teks, gambar, katalog, menu pilihan, tag, kondisi, dan AI Agent."],
      ["Komentar jadi chat", "Balas komentar di depan umum, lalu kirim DM ke orang yang sama."],
    ],
    view: <FlowPanel />,
  },
  {
    title: "Broadcast yang bisa diukur",
    text: "Kirim promo WhatsApp ke kontak yang sudah setuju, lalu lihat hasilnya sampai ke klik tombol.",
    facts: [
      ["Pilih penerima", "Berdasarkan tag, untuk semua kontak yang setuju menerima promo."],
      ["Jadwalkan", "Tentukan tanggal dan jam kirim dalam WIB."],
      ["Lanjutkan percakapan", "Balasan dan klik tombol bisa langsung masuk ke alur otomatis."],
    ],
    view: <BroadcastPanel />,
  },
];

/** Where each loose chat starts, inside the right half of the hero. Same order as CHATS. */
const LOOSE = [
  { left: "0%", top: "4%", rotate: -5 },
  { left: "40%", top: "21%", rotate: 4 },
  { left: "4%", top: "42%", rotate: 3 },
  { left: "42%", top: "60%", rotate: -4 },
  { left: "2%", top: "80%", rotate: -2 },
];

/** What the scroll scene shows, in order. */
const CAPTIONS = [
  "Chat dari empat channel masuk ke satu inbox",
  "AI Agent menjawab stok, harga, dan garansi dari data toko",
  "Pelanggan butuh orang? Tim klik “Ambil alih”, bot berhenti",
];

function gatherChats(root: HTMLElement) {
  const $ = gsap.utils.selector(root);
  const stage = $("[data-stage]")[0] as HTMLElement;
  const app = $("[data-app]")[0] as HTMLElement;
  const cards = $("[data-card]") as HTMLElement[];
  const rows = $("[data-row]") as HTMLElement[];
  const captions = $("[data-caption]");
  // The top edge of the inbox shows at the bottom of the first screen.
  const below = () => stage.clientHeight - placeIn(app, stage).y - 96;
  const to = (axis: "x" | "y") => (i: number) => placeIn(rows[i], stage)[axis] - placeIn(cards[i], stage)[axis];

  gsap.set(rows, { autoAlpha: 0 });
  gsap.set("[data-anim=bubble]", { autoAlpha: 0, y: 16 });
  const tl = gsap.timeline({
    defaults: { ease: "power2.inOut" },
    scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true },
  });
  tl.to("[data-intro]", { y: -80, autoAlpha: 0, duration: 0.6 }, 0)
    .fromTo("[data-window]", { y: below }, { y: 0, duration: 1 }, 0)
    .to(cards, { x: to("x"), y: to("y"), rotation: 0, duration: 0.9, stagger: 0.12 }, 0.3)
    .to(rows, { autoAlpha: 1, duration: 0.01, stagger: 0.12 }, 1.2)
    .to(cards, { autoAlpha: 0, duration: 0.12, stagger: 0.12 }, 1.22)
    .fromTo(captions[0], { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 0.9)
    .to(captions[0], { autoAlpha: 0, y: -12, duration: 0.2 }, 1.75)
    .fromTo(captions[1], { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.2 }, 1.9)
    .to("[data-anim=bubble]", { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.28, ease: "power2.out" }, 1.95)
    .to(captions[1], { autoAlpha: 0, y: -12, duration: 0.2 }, 3.3)
    .fromTo(captions[2], { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.2 }, 3.5)
    .fromTo("[data-takeover]", { boxShadow: "0 0 0 0px rgba(58,86,212,0)" }, { boxShadow: "0 0 0 4px rgba(58,86,212,0.35)", duration: 0.2 }, 3.5)
    .to({}, { duration: 0.6 });
}

/** Each finished feature card shrinks a little while the next one slides over it. */
function stackCards(root: HTMLElement) {
  const cards = gsap.utils.toArray<HTMLElement>("[data-feature]", root);
  cards.slice(0, -1).forEach((card, i) => {
    gsap.to(card, { scale: 0.94, transformOrigin: "50% 0", ease: "none", scrollTrigger: { trigger: cards[i + 1], start: "top bottom", end: "top 40px", scrub: true } });
  });
}

export function LandingInbox({ logoUrl, siteName, email, plans }: OldSampleProps) {
  const hero = useScene(STAGE, gatherChats);
  const features = useScene(STAGE, stackCards);
  const from = Math.min(...plans.filter((p) => p.priceIdr > 0).map((p) => p.priceIdr));
  const glance = [
    ["4 channel", "WhatsApp, Instagram, Facebook, dan Telegram"],
    ["14 hari gratis", "Semua fitur Pro, tanpa kartu kredit"],
    [`Mulai ${rupiah(from)}`, "Per bulan, setelah masa coba"],
  ];
  return (
    <div className="bg-[#f3f5fa] text-brand-navy">
      <main>
        <div ref={hero} className="bg-[#d3dcee] stage:h-[400vh]">
          <div data-stage className="flex flex-col stage:sticky stage:top-0 stage:h-dvh stage:overflow-hidden">
            <SiteHeader logoUrl={logoUrl} siteName={siteName} />
            <div className="relative flex-1">
              <div className={cn(wrap, "grid items-center gap-x-16 gap-y-8 pt-12 sm:pt-16 lg:grid-cols-[1fr_1.05fr] stage:absolute stage:inset-0 stage:pb-24 stage:pt-0")}>
                <div data-intro>
                  <h1 className="text-balance text-[36px] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[52px]">Balas semua chat pelanggan dari satu inbox</h1>
                  <p className="mt-5 max-w-[48ch] text-pretty text-base leading-7 sm:text-lg sm:leading-8">
                    AI Agent menjawab pertanyaan stok, harga, dan cara bayar dari data toko Anda. Tim masuk saat pelanggan butuh orang.
                  </p>
                  <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                    <Link href="/register" className={primary}>Coba gratis 14 hari <ArrowRight className="size-4" /></Link>
                    <a href="#harga" className={secondary}><Tag className="size-4" /> Lihat harga</a>
                  </div>
                </div>
                <div aria-hidden className="relative z-20 hidden h-[480px] lg:block">
                  {CHATS.map((c, i) => (
                    <div key={c.name} data-card className="absolute flex w-[288px] gap-3 rounded-xl bg-[#fbfcfe] px-4 py-3 text-brand-navy shadow-[0_8px_24px_-10px_rgba(27,37,89,0.35)] will-change-transform" style={{ left: LOOSE[i].left, top: LOOSE[i].top, transform: `rotate(${LOOSE[i].rotate}deg)` }}>
                      <ChatRow c={c} />
                    </div>
                  ))}
                </div>
              </div>
              <div data-window className={cn(wrap, "relative z-10 flex flex-col justify-center py-10 stage:pointer-events-none stage:absolute stage:inset-0 stage:[transform:translateY(60dvh)] stage:py-0")}>
                <div className="mb-4 grid text-center text-lg font-semibold leading-7 stage:text-xl">
                  {CAPTIONS.map((c, i) => <p key={c} data-caption className={cn("text-balance stage:col-start-1 stage:row-start-1", i > 0 && "hidden stage:block stage:opacity-0")}>{c}</p>)}
                </div>
                <div data-app className="stage:pointer-events-auto stage:[--inbox-h:clamp(460px,calc(100dvh-190px),600px)]">
                  <AppWindow active="Inbox"><InboxScreen /></AppWindow>
                </div>
              </div>
            </div>
          </div>
        </div>

        <dl className={cn(wrap, "grid gap-x-8 gap-y-5 pt-12 sm:grid-cols-3")}>
          {glance.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xl font-semibold">{k}</dt>
              <dd className={cn("mt-1 text-[15px] leading-6", soft)}>{v}</dd>
            </div>
          ))}
        </dl>

        <section id="fitur" className={section}>
          <h2 className={h2}>Yang dikerjakan ChatCepat untuk toko Anda</h2>
          <div ref={features} className="mt-10 flex flex-col gap-6">
            {ROWS.map((r) => (
              <div key={r.title} data-feature className="grid items-center gap-x-12 gap-y-8 rounded-2xl border border-[#d8dfec] bg-[#eaeef6] p-5 sm:p-8 lg:grid-cols-12 lg:p-10 stage:sticky stage:top-10 stage:min-h-[600px]">
                <div className="lg:col-span-5">
                  <h3 className="text-balance text-2xl font-semibold leading-8 sm:text-[28px] sm:leading-9">{r.title}</h3>
                  <p className={cn("mt-3 text-pretty leading-7", soft)}>{r.text}</p>
                  <Facts items={r.facts} className="mt-6" />
                </div>
                <Play className="min-w-0 lg:col-span-7">{r.view}</Play>
              </div>
            ))}
          </div>
        </section>

        <div className="bg-[#eaeef6]">
          <section className={section}>
            <h2 className={h2}>Tahu kapan pelanggan paling ramai</h2>
            <p className={lead}>Dashboard menunjukkan volume chat, porsi yang dijawab otomatis, waktu balas, dan jam tersibuk untuk mengatur jadwal jaga tim.</p>
            <Play className="mt-10"><AppWindow active="Dashboard"><DashboardScreen /></AppWindow></Play>
          </section>
        </div>

        <section id="channel" className={section}>
          <h2 className={h2}>Yang bisa dilakukan di tiap channel</h2>
          <p className={cn(lead, "mb-8")}>Aturan tiap platform berbeda. Ini batasnya sebelum Anda mendaftar.</p>
          <ChannelTable />
        </section>

        <section className={cn(section, "pt-0 sm:pt-0")}>
          <h2 className={cn(h2, "mb-10")}>Detail yang membantu setiap hari</h2>
          <MoreFeatures />
        </section>

        <section className={cn(section, "pt-0 sm:pt-0")}>
          <h2 className={cn(h2, "mb-8")}>Contoh untuk bisnis Anda</h2>
          <UseTable />
        </section>

        <div className="bg-[#eaeef6]">
          <section className={section}>
            <h2 className={cn(h2, "mb-10")}>Mulai dalam tiga langkah</h2>
            <StepList />
          </section>
        </div>

        <Pricing plans={plans} />

        <section className={cn(section, "grid gap-x-16 gap-y-8 pt-0 sm:pt-0 lg:grid-cols-[1fr_1.8fr]")}>
          <h2 className={h2}>Data dan izin pelanggan</h2>
          <SecurityList />
        </section>

        <Faq email={email} />
        <Closing className="bg-[#2b3768]" title="Coba dengan chat toko Anda sendiri" text="Hubungkan satu channel dulu. Channel lain bisa menyusul kapan saja." />
      </main>
      <SiteFooter siteName={siteName} logoUrl={logoUrl} />
    </div>
  );
}
