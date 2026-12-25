"use client";

/* Photo sample 2 "Sebelum Sesudah": the shop owner's problem, first. */
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChannelType } from "@/lib/format";
import { CHANGES, type SampleProps } from "../content";
import { AiArt, BroadcastArt, CommentArt, FlowArt, Say, soft, TeamArt } from "./arts";
import { HeroSwitch } from "./heroes";
import { card, Channels, Closing, Extras, Heading, Page, Price, Questions, section, Steps, wrap } from "./kit";
import { Rise, StickyScroll, Timeline } from "./motion-kit";
import { ChannelBadge } from "@/components/app/channel-icon";

function feature(text: string, facts: string[]) {
  return (
    <>
      <p className={cn("mt-4 max-w-[46ch] text-pretty text-lg leading-7", soft)}>{text}</p>
      <ul className="mt-5 grid gap-2.5">{facts.map((f) => <li key={f} className="flex gap-3 leading-6"><Check className="mt-0.5 size-5 shrink-0 text-[#2347fa]" strokeWidth={2.5} />{f}</li>)}</ul>
    </>
  );
}
const FEATURES = [
  { title: "AI Agent menjawab dari data toko", body: feature("Unggah katalog dan dokumen. AI membacanya dulu sebelum menjawab pelanggan.", ["PDF, Word, Excel, website, atau tanya jawab", "Bisa diuji dulu sebelum dinyalakan"]), art: <AiArt />, tone: "bg-[#dfe7ff]" },
  { title: "Tim masuk, bot berhenti", body: feature("Chat yang butuh orang diteruskan ke tim. Begitu diambil alih, AI tidak ikut menjawab.", ["Tugaskan chat ke anggota tim", "Riwayat percakapan tetap utuh"]), art: <TeamArt />, tone: "bg-[#ffe7b8]" },
  { title: "Komentar dibalas, lanjut ke DM", body: feature("Komentar di Instagram dan Facebook dijawab, lalu pembeli diajak ngobrol di DM.", ["Balas hanya komentar dengan kata tertentu", "Satu DM per komentar, sesuai aturan Meta"]), art: <CommentArt />, tone: "bg-[#ffe1ea]" },
  { title: "Alur otomatis tanpa coding", body: feature("Tarik kotak, sambungkan, selesai. Pelanggan diarahkan ke katalog, AI, atau tim.", ["Mulai dari kata kunci, komentar, atau klik tombol", "Kirim teks, gambar, menu, dan katalog"]), art: <FlowArt />, tone: "bg-[#dcebff]" },
  { title: "Broadcast ke yang setuju", body: feature("Promo WhatsApp hanya dikirim ke kontak yang setuju. Hasilnya terlihat per pesan.", ["Pilih penerima lewat tag, atur jadwal WIB", "Balasan STOP langsung menghentikan promo"]), art: <BroadcastArt />, tone: "bg-[#d9f3e4]" },
];

function Moment({ type, from, children }: { type: ChannelType; from: string; children: React.ReactNode }) {
  return (
    <div className={cn(card, "p-5 lg:p-7")}>
      <p className="mb-4 flex items-center gap-3 font-semibold"><ChannelBadge type={type} size="lg" className="size-9 rounded-xl [&>svg]:size-5" /> {from}</p>
      <div className="grid gap-3">{children}</div>
    </div>
  );
}
const DAY = [
  { title: "08.11", note: "Toko baru buka", content: <Moment type="facebook" from="Maya Putri"><Say from="customer">Hari ini buka sampai jam berapa?</Say><Say from="ai">Hari ini kami buka sampai jam 21.00, Kak.</Say></Moment> },
  { title: "09.14", note: "Pesanan besar masuk", content: <Moment type="wa_official" from="Toko Sinar Jaya"><Say from="customer">Kalau ambil 200 pcs bisa harga khusus?</Say><Say from="agent" name="Dina">Halo, penawarannya saya siapkan sekarang.</Say></Moment> },
  { title: "13.30", note: "Anda sedang packing", content: <Moment type="instagram" from="Komentar dari rina.w"><Say from="customer">Harganya berapa kak?</Say><Say from="ai" name="DM otomatis">Halo Kak, tas kanvas cokelat Rp 189.000. Mau dikirim ke mana?</Say></Moment> },
  { title: "23.40", note: "Toko sudah tutup", content: <Moment type="telegram" from="Agus Pratama"><Say from="customer">Bisa bayar pakai QRIS?</Say><Say from="ai">Bisa, Kak. Kami terima QRIS dan transfer bank.</Say></Moment> },
];

export function LandingSebelum({ ws, plans }: SampleProps) {
  return (
    <Page ws={ws}>
      <HeroSwitch />

      <div className={cn(wrap, "pt-4")}><Channels /></div>

      <section className={cn(wrap, section)}>
        <Heading title="Apa yang berubah setelah dipakai" center />
        <Rise className="mx-auto max-w-[960px]">
          <table className={cn(card, "block w-full overflow-hidden p-3 text-left sm:p-4")}>
            <tbody className="grid gap-2">
              {CHANGES.map(([was, now]) => (
                <tr key={was} className="grid gap-2 sm:grid-cols-2">
                  <td className={cn("flex items-center gap-3 rounded-2xl bg-[#f6f8fe] px-4 py-3.5 leading-6 sm:px-5", soft)}><X className="size-5 shrink-0 text-[#c02552]" strokeWidth={2.5} /><span className="sr-only">Sebelum: </span>{was}</td>
                  <td className="flex items-center gap-3 rounded-2xl bg-[#e3eaff] px-4 py-3.5 font-medium leading-6 sm:px-5"><Check className="size-5 shrink-0 text-[#2347fa]" strokeWidth={2.5} /><span className="sr-only">Sesudah: </span>{now}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Rise>
      </section>

      <section id="fitur" className={cn(wrap, section)}>
        <Heading title="Lima pekerjaan yang diambil alih" text="Semua berjalan dari satu dashboard." />
        <StickyScroll items={FEATURES} />
      </section>

      <section className={cn(wrap, section)}>
        <Heading title="Satu hari di toko Anda" text="Contoh chat dari toko tas Senja Tas." center />
        <div className="mx-auto max-w-[960px]"><Timeline items={DAY} /></div>
      </section>

      <Extras />
      <Steps />
      <Price plans={plans} />
      <Questions email={ws.contact.email} />
      <Closing person="tim" title="Mulai dari chat yang masuk hari ini" text="Hubungkan satu channel dulu. Coba gratis semua fitur Pro." />
    </Page>
  );
}
