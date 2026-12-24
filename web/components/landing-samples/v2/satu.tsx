"use client";

/* Photo sample 1 "Satu Inbox": what the product is, first. */
import { ContainerScroll } from "@/components/ui/aceternity/container-scroll-animation";
import { cn } from "@/lib/utils";
import type { SampleProps } from "../content";
import { AiArt, BroadcastArt, CommentArt, FlowArt, InboxWindow, soft, TeamArt } from "./arts";
import { HeroInbox } from "./heroes";
import { card, Closing, h2, Heading, Page, Person, Price, Questions, section, Steps, wrap, type PersonName } from "./kit";
import { Rise } from "./motion-kit";
import { BeforeAfter, Safety, Stories } from "./proof";

const FEATURES: { pro?: boolean; id: string; title: string; text: string; art: React.ReactNode; tone: string; span: string }[] = [
  { id: "fitur-ai", title: "AI yang hafal isi toko", text: "Unggah dokumen atau isi tanya jawab. AI membacanya dulu sebelum menjawab. Katalog produk tersedia mulai paket Pro.", art: <AiArt />, tone: "bg-[#dfe7ff]", span: "lg:col-span-6" },
  { pro: true, id: "fitur-komentar", title: "Komentar jadi pembeli", text: "Komentar Instagram dan Facebook dibalas, lalu percakapan lanjut di DM.", art: <CommentArt />, tone: "bg-[#ffe1ea]", span: "lg:col-span-6" },
  { pro: true, id: "fitur-alur", title: "Alur otomatis tanpa coding", text: "Tarik kotak dan sambungkan. Pelanggan diarahkan ke katalog, AI, atau tim Anda.", art: <FlowArt />, tone: "bg-[#dcebff]", span: "lg:col-span-6" },
  { id: "fitur-broadcast", title: "Broadcast ke yang setuju", text: "Pilih penerima lewat tag, atur jadwal, lalu lihat hasilnya per pesan.", art: <BroadcastArt />, tone: "bg-[#d9f3e4]", span: "lg:col-span-6" },
];

const FOR: { who: string; text: string; person: PersonName; tone: string }[] = [
  { who: "Toko online", text: "AI menjawab stok dan harga dari katalog. Foto produk dikirim lewat alur otomatis.", person: "pelanggan", tone: "bg-[#dfe7ff]" },
  { who: "Kuliner", text: "Alur otomatis menanyakan tanggal, jam, dan jumlah orang untuk reservasi.", person: "kuliner", tone: "bg-[#ffe7b8]" },
  { who: "Klinik dan jasa", text: "AI menjelaskan layanan. Kasus khusus dioper ke orang yang tepat.", person: "dokter", tone: "bg-[#d9f3e4]" },
];

export function LandingSatu({ ws, plans }: SampleProps) {
  return (
    <Page ws={ws}>
      <HeroInbox />
      <BeforeAfter />

      <section className={cn(wrap, section)}>
        <ContainerScroll titleComponent={<Heading title="Satu layar untuk semua percakapan" text="Klik salah satu chat untuk melihat cara AI dan tim membalas." center />}><InboxWindow /></ContainerScroll>
      </section>

      <section id="fitur" className={cn(wrap, section)}>
        <Heading title="Pekerjaan toko yang jadi otomatis" center />
        <div className="grid gap-4 lg:grid-cols-12">
          {FEATURES.map((f, i) => (
            <Rise key={f.title} id={f.id} delay={(i % 2) * 0.08} className={cn(card, "flex scroll-mt-28 flex-col p-3", f.span)}>
              <div className={cn("grid flex-1 place-items-center rounded-[18px] px-4 py-8 sm:px-8 lg:min-h-[440px]", f.tone)}>{f.art}</div>
              <div className="px-3 pb-4 pt-6 sm:px-5"><div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h3 className="text-2xl font-semibold leading-8 tracking-[-0.015em]">{f.title}</h3><span className={cn("rounded-full px-3 py-1 text-sm font-medium leading-5", f.pro ? "bg-[#fff0d1] text-[#6b4300]" : "bg-[#eef2fd] text-[#23263f]")}>{f.pro ? "Mulai paket Pro" : "Semua paket"}</span></div><p className={cn("mt-2 max-w-[52ch] text-pretty", soft)}>{f.text}</p></div>
            </Rise>
          ))}
        </div>
      </section>

      <section className="bg-[#101b4d] text-white">
        <div className={cn(wrap, "grid items-end gap-x-10 lg:grid-cols-[1fr_1.1fr]")}>
          <div className="order-2 h-[380px] sm:h-[480px] lg:order-1 lg:h-[600px] lg:pt-14"><Person name="tim" className="mx-auto h-full" /></div>
          <div className="order-1 pb-12 pt-16 lg:order-2 lg:self-center lg:py-20">
            <h2 className={h2}>Bot berhenti saat tim masuk</h2>
            <p className="mt-4 max-w-[50ch] text-pretty text-lg leading-7 text-[#cdd6fb]">Chat yang butuh orang diteruskan ke tim. Begitu diambil alih, AI diam sampai Anda menyalakannya lagi.</p>
            <div className="mt-8"><TeamArt /></div>
          </div>
        </div>
      </section>

      <section id="cocok" className={cn(wrap, section)}>
        <Heading title="Dipakai sesuai cara jualan Anda" center />
        <ul className="grid gap-4 lg:grid-cols-3">
          {FOR.map((f, i) => (
            <li key={f.who}>
              <Rise delay={i * 0.08} className={cn(card, "h-full p-3")}>
                <div className={cn("flex h-[300px] items-end justify-center overflow-hidden rounded-[18px]", f.tone)}><Person name={f.person} className="-mb-[130px] h-[400px]" /></div>
                <div className="px-3 pb-4 pt-5"><h3 className="text-xl font-semibold">{f.who}</h3><p className={cn("mt-1 text-pretty", soft)}>{f.text}</p></div>
              </Rise>
            </li>
          ))}
        </ul>
      </section>

      <Steps />
      <Safety />
      <Stories />
      <Price plans={plans} />
      <Questions email={ws.contact.email} />
      <Closing person="santai" title="Toko tutup, chat tetap dibalas" text="Hubungkan channel hari ini. Coba gratis semua fitur Pro." />
    </Page>
  );
}
