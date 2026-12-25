"use client";

/* Sample 2 "Perjalanan": scrolling walks one customer sideways from a comment to the next purchase. */
import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Tag } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import type { ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type OldSampleProps } from "./content";
import { gsap, Play, ScrollTrigger, STAGE, useScene } from "./motion";
import { AiPanel, AppWindow, BroadcastPanel, CommentPanel, FlowPanel, InboxScreen, ring, soft, TeamPanel } from "./screens";
import { ChannelTable, Closing, Facts, Faq, h2, lead, MoreFeatures, Pricing, primary, secondary, section, SecurityList, SiteFooter, SiteHeader, UseTable, wrap } from "./sections";

const JOURNEY: { id: string; short: string; when: string; type: ChannelType; event: string; title: string; text: string; facts: [string, string][]; view: React.ReactNode }[] = [
  {
    id: "komentar", short: "Komentar", when: "Senin, 09.20", type: "instagram", event: "Rina bertanya harga di komentar Instagram",
    title: "Komentar langsung dibalas",
    text: "Rina bertanya harga di postingan. ChatCepat membalas komentarnya, lalu mengirim DM.",
    facts: [["Kata kunci", "Balas hanya komentar yang berisi kata tertentu, seperti “harga”."], ["Pilih postingan", "Pasang di semua postingan atau beberapa saja."], ["Aturan Meta", "Satu DM per komentar, paling lambat 7 hari."]],
    view: <CommentPanel />,
  },
  {
    id: "tanya", short: "Tanya jawab", when: "Senin, 09.22", type: "instagram", event: "AI Agent menjawab stok dan garansi",
    title: "AI menjawab dari data toko",
    text: "Pertanyaan stok dan garansi dijawab dari katalog dan dokumen yang Anda unggah.",
    facts: [["Sumber", "PDF, Word, TXT, Excel, halaman website, atau tanya jawab."], ["Gaya bahasa", "Pilih gaya, lalu lihat contoh jawabannya."], ["Tidak tahu jawabannya", "AI mengirim pesan cadangan atau meneruskan ke tim."]],
    view: <AiPanel />,
  },
  {
    id: "alur", short: "Alur pesanan", when: "Senin, 09.23", type: "instagram", event: "Rina memilih “Lihat katalog”",
    title: "Pelanggan diarahkan ke langkah berikutnya",
    text: "Menu pilihan membawa Rina ke katalog, ke AI, atau ke orang. Anda yang menyusun alurnya.",
    facts: [["Tarik dan sambungkan", "Setiap langkah adalah kotak yang bisa dipindah."], ["Katalog", "Kirim foto dan harga semua produk atau satu kategori."], ["Simpan jawaban", "Nama dan alamat tersimpan untuk langkah berikutnya."]],
    view: <FlowPanel />,
  },
  {
    id: "tim", short: "Tim masuk", when: "Senin, 09.26", type: "instagram", event: "Dina mengambil alih untuk memastikan alamat",
    title: "Tim mengambil alih kapan saja",
    text: "Dina membuka chat yang sama, lengkap dengan riwayatnya. Klik “Ambil alih” dan bot berhenti membalas.",
    facts: [["Satu riwayat", "Tim membaca semua jawaban AI sebelum membalas."], ["Tidak dobel", "Bot diam selama tim menangani chat."], ["Kalau lupa", "Bot aktif lagi setelah 3 jam tanpa balasan tim."]],
    view: <AppWindow active="Inbox" className="[&>div:first-child]:hidden [&_[data-details]]:hidden"><InboxScreen /></AppWindow>,
  },
  {
    id: "promo", short: "Beli lagi", when: "Sabtu, 09.00", type: "wa_official", event: "Promo dikirim ke pembeli yang setuju",
    title: "Pembeli lama ditawari lagi",
    text: "Kontak WhatsApp dengan tag “Pembeli” menerima promo, asalkan sudah setuju.",
    facts: [["Penerima", "Pilih berdasarkan tag. Kontak tanpa persetujuan dilewati."], ["Hasil", "Terkirim, diterima, dibaca, sampai klik tombol."], ["Berhenti", "Balasan STOP langsung menghentikan promo berikutnya."]],
    view: <BroadcastPanel />,
  },
];

/** Lights up the history line in the hero, one event after the other. */
function drawHistory(root: HTMLElement) {
  gsap.timeline({ delay: 0.3 })
    .from("[data-line]", { scaleY: 0, transformOrigin: "50% 0", duration: 0.4, stagger: 0.45, ease: "none" }, 0.2)
    .from(gsap.utils.toArray("[data-dot]", root), { scale: 0.4, duration: 0.45, stagger: 0.45, ease: "power3.out" }, 0);
}

export function LandingPerjalanan({ logoUrl, siteName, email, plans }: OldSampleProps) {
  const [now, setNow] = useState(0);
  const [sideways, setSideways] = useState(false);
  const scene = useRef<gsap.core.Timeline | null>(null);
  const history = useScene("(prefers-reduced-motion: no-preference)", drawHistory);

  const walk = useCallback((root: HTMLElement) => {
    const $ = gsap.utils.selector(root);
    const track = $("[data-track]")[0] as HTMLElement;
    const steps = $("[data-steps]")[0] as HTMLElement;
    const last = JOURNEY.length - 1;
    const tl = gsap.timeline({
      defaults: { duration: 1, ease: "power2.inOut" },
      onUpdate: () => setNow(Math.round(gsap.utils.clamp(0, last, (tl.time() - 0.2) / 1.7))),
      scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.5, invalidateOnRefresh: true },
    });
    // Each step holds still for a moment before the next one moves in.
    for (let i = 1; i <= last; i++) {
      const at = i * 1.7 - 1;
      tl.to(track, { x: () => -i * track.clientWidth }, at)
        .to("[data-fill]", { scaleX: i / last }, at)
        .to("[data-rina]", { x: () => (i / JOURNEY.length) * steps.clientWidth }, at);
    }
    tl.to({}, { duration: 0.7 });
    scene.current = tl;
    setSideways(true);
    return () => {
      scene.current = null;
      setSideways(false);
    };
  }, []);
  const journey = useScene(STAGE, walk);

  // Stacked layout: mark the step under the sticky bar.
  const mark = useCallback((root: HTMLElement) => {
    gsap.utils.toArray<HTMLElement>("article", root).forEach((el, i) => {
      ScrollTrigger.create({ trigger: el, start: "top 40%", end: "bottom 40%", onToggle: (self) => self.isActive && setNow(i) });
    });
  }, []);
  const stacked = useScene(`not all and ${STAGE}`, mark);

  /** In the sideways layout a step is a scroll distance, not a place on the page. */
  function go(e: React.MouseEvent, i: number) {
    const st = scene.current?.scrollTrigger;
    if (!scene.current || !st) return;
    e.preventDefault();
    window.scrollTo({ top: st.start + ((i * 1.7 + 0.2) / scene.current.duration()) * (st.end - st.start), behavior: "smooth" });
  }

  return (
    <div className="bg-[#f3f5fa] text-brand-navy">
      <SiteHeader logoUrl={logoUrl} siteName={siteName} />
      <main>
        <div className="bg-[#dfe6f4]">
          <div className={cn(wrap, "grid items-center gap-x-16 gap-y-10 py-12 sm:py-20 lg:grid-cols-[1.1fr_1fr]")}>
            <div>
              <h1 className="text-balance text-[36px] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[52px]">Dari komentar Instagram sampai pembelian berikutnya</h1>
              <p className="mt-5 max-w-[52ch] text-pretty text-base leading-7 text-[#444e6e] sm:text-lg sm:leading-8">
                {siteName} membalas komentar, menjawab pertanyaan, mengirim katalog, dan mengoper chat ke tim Anda. Semua tercatat di satu inbox.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link href="/register" className={primary}>Coba gratis 14 hari <ArrowRight className="size-4" /></Link>
                <a href="#harga" className={secondary}><Tag className="size-4" /> Lihat harga</a>
              </div>
              <p className="mt-4 text-sm text-[#444e6e]">Semua fitur Pro, tanpa kartu kredit</p>
            </div>
            <div ref={history} className="rounded-2xl border border-[#c9d4ea] bg-[#fbfcfe] p-5 sm:p-7">
              <p className="font-semibold">Riwayat Rina Wulandari</p>
              <p className={cn("text-sm", soft)}>Contoh pelanggan Senja Tas</p>
              <ol className="mt-5">
                {JOURNEY.map((j, i) => (
                  <li key={j.id}>
                    <a href={`#${j.id}`} onClick={(e) => go(e, i)} className={cn("group relative flex gap-4 rounded-lg pb-5", i === JOURNEY.length - 1 && "pb-0", ring)}>
                      {i < JOURNEY.length - 1 && (
                        <span aria-hidden className="absolute bottom-0 left-[13px] top-7 w-0.5 bg-[#d8dfec]"><span data-line className="block h-full bg-[#3a56d4]" /></span>
                      )}
                      <span data-dot className="relative h-7"><ChannelBadge type={j.type} className="size-7 [&>svg]:size-3.5" /></span>
                      <span className="text-[15px] leading-6">
                        <span className="block font-medium group-hover:text-[#3a56d4]">{j.event}</span>
                        <span className={cn("block text-sm tabular-nums", soft)}>{j.when}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        <section id="fitur" ref={journey} className="stage:h-[620vh]">
          <div ref={stacked} className="flex flex-col stage:sticky stage:top-0 stage:h-dvh stage:overflow-hidden">
            <h2 className={cn(wrap, h2, "pt-16 stage:pt-8 stage:text-[28px]")}>Ikuti Rina, satu pelanggan dari awal</h2>
            <nav aria-label="Langkah" className="sticky top-0 z-10 mt-4 border-b border-[#d8dfec] bg-[#f3f5fa] stage:static stage:mt-6 stage:bg-transparent stage:border-0">
              <div className={cn(wrap, "overflow-x-auto stage:overflow-visible")}>
                <ol data-steps className="relative flex gap-1 py-2 stage:grid stage:grid-cols-5 stage:gap-0 stage:pb-0 stage:pt-4">
                  <li aria-hidden className="absolute left-0 right-[20%] top-0 hidden h-0.5 bg-[#d2dae9] stage:block"><span data-fill className="block h-full origin-left scale-x-0 bg-[#3a56d4]" /></li>
                  <li aria-hidden data-rina className="absolute left-0 top-0 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-brand-navy text-xs font-medium text-white ring-4 ring-[#f3f5fa] stage:grid">RW</li>
                  {JOURNEY.map((j, i) => (
                    <li key={j.id} className="shrink-0 stage:pt-2">
                      <a
                        href={`#${j.id}`}
                        onClick={(e) => go(e, i)}
                        aria-current={now === i ? "step" : undefined}
                        className={cn("flex h-10 items-center rounded-lg px-3 text-[15px] font-medium transition-colors stage:h-auto stage:flex-col stage:items-start stage:px-0 stage:py-1 stage:leading-5", ring, now === i ? "bg-[#dfe6f4] text-[#3a56d4] stage:bg-transparent" : cn("hover:text-[#3a56d4]", soft))}
                      >
                        {j.short}
                        <span className={cn("hidden text-[13px] font-normal tabular-nums stage:block", soft)}>{j.when}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </div>
            </nav>
            <div data-track className="stage:will-change-transform flex flex-col gap-16 pb-16 pt-10 stage:min-h-0 stage:flex-1 stage:flex-row stage:gap-0 stage:py-0">
              {JOURNEY.map((j, i) => (
                <article key={j.id} id={j.id} inert={sideways && now !== i} className="scroll-mt-20 stage:w-full stage:shrink-0">
                  <div className={cn(wrap, "grid items-center gap-x-12 gap-y-6 stage:h-full stage:grid-cols-12")}>
                    <div className="stage:col-span-4">
                      <h3 className="text-balance text-2xl font-semibold leading-8 sm:text-[28px] sm:leading-9">{j.title}</h3>
                      <p className={cn("mt-3 max-w-[60ch] text-pretty leading-7", soft)}>{j.text}</p>
                      <Facts items={j.facts} className="mt-5" />
                    </div>
                    <Play play={sideways ? now >= i : undefined} className="min-w-0 stage:col-span-8 stage:[--inbox-h:clamp(440px,calc(100dvh-240px),600px)]">{j.view}</Play>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <div className="bg-[#eaeef6]">
          <section className={cn(section, "grid items-center gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.3fr]")}>
            <div>
              <h2 className={h2}>Lihat siapa menangani apa</h2>
              <p className={lead}>Laporan tim menunjukkan jumlah pesan, waktu balas, dan chat yang sedang dipegang tiap orang.</p>
            </div>
            <TeamPanel />
          </section>
        </div>

        <section id="channel" className={section}>
          <h2 className={cn(h2, "mb-8")}>Yang bisa dilakukan di tiap channel</h2>
          <ChannelTable />
        </section>

        <section className={cn(section, "pt-0 sm:pt-0")}>
          <h2 className={cn(h2, "mb-8")}>Alur yang sama untuk bisnis lain</h2>
          <UseTable />
        </section>

        <section className={cn(section, "pt-0 sm:pt-0")}>
          <h2 className={cn(h2, "mb-10")}>Detail yang membantu setiap hari</h2>
          <MoreFeatures />
        </section>

        <div className="bg-[#dfe6f4]"><Pricing plans={plans} /></div>

        <section className={cn(section, "pb-0 sm:pb-0")}>
          <h2 className={cn(h2, "mb-8")}>Data dan izin pelanggan</h2>
          <SecurityList className="lg:grid-cols-4 lg:gap-x-8" />
        </section>

        <Faq email={email} />
        <Closing className="bg-brand-navy" title="Mulai dari komentar pertama" text="Hubungkan Instagram atau WhatsApp, isi info toko, lalu uji AI sebelum pelanggan memakainya." />
      </main>
      <SiteFooter siteName={siteName} logoUrl={logoUrl} />
    </div>
  );
}
