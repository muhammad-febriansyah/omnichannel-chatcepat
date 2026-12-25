"use client";

/* Photo sample 3 "Pilih Usaha": the visitor's own business, first. */
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BriefcaseBusiness, Check, ShoppingBag, Stethoscope, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChannelType } from "@/lib/format";
import { ChannelBadge } from "@/components/app/channel-icon";
import type { SampleProps } from "../content";
import { AiArt, BroadcastArt, CommentArt, FlowArt, ring, Say, soft, TeamArt } from "./arts";
import { Asked, HeroOwners } from "./heroes";
import { card, Closing, Extras, Heading, Page, Person, Price, Questions, section, Steps, wrap, type PersonName } from "./kit";
import { Rise } from "./motion-kit";

type Use = { who: string; hint: string; Icon: LucideIcon; tone: string; panel: string; person: PersonName; type: ChannelType; from: string; chat: React.ReactNode; does: string[] };
const USES: Use[] = [
  {
    who: "Toko online", hint: "Stok, harga, ongkir", Icon: ShoppingBag, tone: "bg-[#e3eaff] text-[#2347fa]", panel: "bg-[#dfe7ff]", person: "santai", type: "instagram", from: "Rina Wulandari",
    chat: <><Say from="customer">Tas kanvas yang cokelat masih ada?</Say><Say from="ai">Masih ada, Kak. Harganya Rp 189.000, stok 14.</Say></>,
    does: ["Menjawab dari katalog produk", "Mengirim foto, harga, dan stok"],
  },
  {
    who: "Kuliner", hint: "Menu dan reservasi", Icon: UtensilsCrossed, tone: "bg-[#fff0d1] text-[#a86400]", panel: "bg-[#ffe0a3]", person: "kuliner", type: "wa_official", from: "Hendra Wijaya",
    chat: <><Say from="customer">Bisa pesan meja untuk 6 orang?</Say><Say from="ai" name="Alur otomatis">Bisa, Kak. Untuk tanggal dan jam berapa?</Say><Say from="customer">Sabtu jam 19.00, atas nama Hendra</Say></>,
    does: ["Menanyakan tanggal, jam, dan nama", "Meneruskan reservasi ke tim"],
  },
  {
    who: "Klinik dan jasa", hint: "Layanan dan biaya", Icon: Stethoscope, tone: "bg-[#d9f3e4] text-[#12804a]", panel: "bg-[#d9f3e4]", person: "dokter", type: "facebook", from: "Maya Putri",
    chat: <><Say from="customer">Biaya konsultasinya berapa?</Say><Say from="ai">Konsultasi umum Rp 150.000, Kak. Mau saya sambungkan ke bagian pendaftaran?</Say><Say from="customer">Boleh, terima kasih</Say></>,
    does: ["Menjelaskan layanan dan biaya", "Mengoper kasus khusus ke orang yang tepat"],
  },
  {
    who: "Agency", hint: "Banyak brand", Icon: BriefcaseBusiness, tone: "bg-[#ffe1ea] text-[#c9265e]", panel: "bg-[#ffe1ea]", person: "tim", type: "telegram", from: "Agus Pratama",
    chat: <><Say from="customer">Promo bulan ini masih berlaku?</Say><Say from="ai">Saya teruskan ke tim brand-nya ya, Kak.</Say><Say from="agent" name="Dina">Halo Kak Agus, masih berlaku sampai tanggal 31.</Say></>,
    does: ["Tiap brand punya workspace sendiri", "Data antar brand terpisah"],
  },
];

function Uses() {
  const [open, setOpen] = useState(0);
  const u = USES[open];
  return (
    <section className={cn(wrap, section)}>
      <Heading title="Pilih usaha Anda, lihat cara kerjanya" text="Contoh percakapan dan pekerjaan yang ditangani." center />
      <div role="tablist" aria-label="Jenis usaha" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {USES.map((x, i) => (
          <button
            key={x.who} type="button" role="tab" id={`usaha-${i}`} aria-selected={i === open} aria-controls="usaha-panel" tabIndex={i === open ? 0 : -1} onClick={() => setOpen(i)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              const next = (i + step + USES.length) % USES.length;
              setOpen(next);
              document.getElementById(`usaha-${next}`)?.focus();
            }}
            className={cn("relative flex items-center gap-4 rounded-[20px] bg-white p-3.5 text-left max-sm:flex-col max-sm:items-start max-sm:gap-3 sm:p-5", ring)}
          >
            {i === open && <motion.span layoutId="usaha" transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-0 rounded-[20px] border-2 border-[#2347fa]" />}
            <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl sm:size-14", x.tone)}><x.Icon className="size-6 sm:size-7" strokeWidth={1.9} /></span>
            <span><span className="block text-[17px] font-semibold leading-6">{x.who}</span><span className={cn("block text-[15px] leading-5", soft)}>{x.hint}</span></span>
          </button>
        ))}
      </div>
      <div id="usaha-panel" role="tabpanel" aria-labelledby={`usaha-${open}`} className={cn(card, "mt-4 p-3")}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={open} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="grid lg:min-h-[480px] lg:grid-cols-[1fr_1.15fr]">
            <div className={cn("relative h-[320px] overflow-hidden rounded-[18px] sm:h-[400px] lg:h-auto", u.panel)}>
              <motion.div initial={{ y: 30 }} animate={{ y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-0"><Person name={u.person} className="absolute bottom-0 left-1/2 h-[94%] -translate-x-1/2" /></motion.div>
            </div>
            <div className="flex flex-col justify-center px-3 py-6 sm:px-8 lg:px-14">
              <p className="mb-5 flex items-center gap-3 font-semibold"><ChannelBadge type={u.type} size="lg" className="size-9 rounded-xl [&>svg]:size-5" /> {u.from}</p>
              <div className="grid gap-3">{u.chat}</div>
              <ul className="mt-7 grid gap-2.5 border-t border-[#e9edf7] pt-6">{u.does.map((d) => <li key={d} className="flex gap-3 leading-6"><Check className="mt-0.5 size-5 shrink-0 text-[#2347fa]" strokeWidth={2.5} />{d}</li>)}</ul>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

/** One wide row on top, then two and two. The colour is the card. */
const FEATURES: { title: string; text: string; art: React.ReactNode; look: string; dim: string; wide?: boolean }[] = [
  { title: "AI Agent membaca data usaha Anda dulu", text: "Unggah PDF, Word, Excel, ambil dari website, atau ketik tanya jawab. Bisa diuji sebelum dipakai pelanggan.", art: <AiArt />, look: "bg-[#2347fa] text-white", dim: "text-[#e1e7ff]", wide: true },
  { title: "Tim masuk, bot berhenti", text: "Ambil alih chat kapan saja. AI diam selama tim membalas.", art: <TeamArt />, look: "bg-[#ffe0a3]", dim: "text-[#5a4517]" },
  { title: "Komentar lanjut ke DM", text: "Komentar Instagram dan Facebook dijawab, lalu dilanjutkan di DM.", art: <CommentArt />, look: "bg-[#ffdce7]", dim: "text-[#6b3448]" },
  { title: "Alur otomatis tanpa coding", text: "Tarik kotak dan sambungkan. Mulai dari kata kunci atau klik tombol.", art: <FlowArt />, look: "bg-[#dfe7ff]", dim: "text-[#454b70]" },
  { title: "Broadcast ke yang setuju", text: "Atur jadwal, pilih penerima lewat tag, lihat hasil per pesan.", art: <BroadcastArt />, look: "bg-[#d3f0df]", dim: "text-[#2f5a43]" },
];

export function LandingUsaha({ ws, plans }: SampleProps) {
  return (
    <Page ws={ws}>
      <HeroOwners />
      <Asked />
      <Uses />
      <section id="fitur" className={cn(wrap, section)}>
        <Heading title="Satu dashboard, lima pekerjaan selesai" center />
        <div className="grid gap-4 lg:grid-cols-2">
          {FEATURES.map((f, i) => (
            <Rise key={f.title} delay={i ? ((i - 1) % 2) * 0.08 : 0} className={cn("rounded-[24px] p-6 sm:p-10", f.look, f.wide ? "grid items-center gap-8 lg:col-span-2 lg:grid-cols-2 lg:p-14" : "flex flex-col")}>
              <div>
                <h3 className={cn("text-balance font-semibold tracking-[-0.02em]", f.wide ? "text-[30px] leading-tight lg:text-[40px]" : "text-[26px] leading-8")}>{f.title}</h3>
                <p className={cn("mt-3 max-w-[48ch] text-pretty text-[17px] leading-7", f.dim)}>{f.text}</p>
              </div>
              <div className={cn("grid place-items-center", !f.wide && "mt-8 flex-1")}>{f.art}</div>
            </Rise>
          ))}
        </div>
      </section>
      <Extras />
      <Steps list />
      <Price plans={plans} table />
      <Questions email={ws.contact.email} />
      <Closing person="pelanggan" title="Pelanggan Anda sudah menunggu balasan" text="Coba gratis semua fitur Pro, tanpa kartu kredit." />
    </Page>
  );
}
