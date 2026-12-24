/* Login side panel: an example inbox. All names and messages are made up. */
import { ChannelBadge } from "@/components/app/channel-icon";
import type { ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";

type Lang = "ID" | "EN";

const CHATS: { name: string; time: string; type: ChannelType; text: Record<Lang, string> }[] = [
  { name: "Rina Wulandari", time: "09.25", type: "instagram", text: { ID: "Ke Bandung ya. Saya ambil dua.", EN: "To Bandung, please. I'll take two." } },
  { name: "Budi Santoso", time: "09.21", type: "wa_official", text: { ID: "Pesanan saya sudah dikirim?", EN: "Has my order shipped?" } },
  { name: "Toko Sinar Jaya", time: "09.14", type: "facebook", text: { ID: "Minta daftar harga grosir, Kak", EN: "Can I get the wholesale prices?" } },
  { name: "Dewi Lestari", time: "08.58", type: "wa_official", text: { ID: "Terima kasih, barangnya bagus", EN: "Thank you, it looks great" } },
  { name: "Agus Pratama", time: "08.40", type: "telegram", text: { ID: "Bisa bayar pakai QRIS?", EN: "Can I pay with QRIS?" } },
  { name: "Maya Putri", time: "08.32", type: "instagram", text: { ID: "Ukuran L ready kapan ya?", EN: "When is size L back?" } },
  { name: "Hendra Wijaya", time: "08.17", type: "facebook", text: { ID: "Oke, saya transfer sekarang", EN: "Okay, I'll transfer now" } },
  { name: "Sari Anggraini", time: "08.05", type: "wa_official", text: { ID: "Alamatnya sudah saya kirim, Kak", EN: "I've sent you the address" } },
  { name: "Yoga Permana", time: "07.52", type: "telegram", text: { ID: "Ada garansinya tidak?", EN: "Does it have a warranty?" } },
];

const THREAD: { mine: boolean; text: Record<Lang, string> }[] = [
  { mine: false, text: { ID: "Kak, tas yang warna cokelat masih ada?", EN: "Hi, is the brown bag still available?" } },
  { mine: true, text: { ID: "Masih ada, Kak. Mau dikirim ke mana?", EN: "Yes, it is. Where should we send it?" } },
  { mine: false, text: CHATS[0].text },
  { mine: true, text: { ID: "Siap, saya hitung ongkirnya dulu.", EN: "Sure, let me check the shipping cost." } },
];

export function InboxShowcase({ headline, lang }: { headline: string; lang: Lang }) {
  return (
    <aside className="hidden min-w-0 flex-col gap-12 overflow-hidden bg-brand-blue pl-[72px] pt-[72px] text-white lg:flex">
      <h2 className="max-w-[560px] pr-12 text-[44px] font-semibold leading-[1.15] tracking-tight">{headline}</h2>

      {/* contain-size: the example never makes the page taller than the form. */}
      <div aria-hidden="true" className="flex min-h-[420px] flex-1 overflow-hidden rounded-tl-[20px] bg-card text-foreground [contain:size]">
        <div className="w-[316px] shrink-0 border-r border-border">
          <p className="px-6 pb-4 pt-6 text-lg font-semibold">Inbox</p>
          {CHATS.map((c, i) => (
            <div key={c.name} className={cn("flex gap-3 px-6 py-3.5", i === 0 && "bg-accent")}>
              <ChannelBadge type={c.type} className="size-9 [&>svg]:size-[18px]" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm font-semibold">
                  <span className="truncate">{c.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">{c.time}</span>
                </div>
                <p className="truncate text-[13px] text-muted-foreground">{c.text[lang]}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex min-w-[300px] flex-1 flex-col bg-muted text-sm">
          <div className="border-b border-border bg-card px-7 py-5">
            <p className="text-[15px] font-semibold">{CHATS[0].name}</p>
            <p className="text-[13px] text-muted-foreground">Instagram</p>
          </div>
          <div className="flex flex-1 flex-col justify-end gap-3 p-7">
            {THREAD.map((m) => (
              <p
                key={m.text.ID}
                className={cn(
                  "max-w-[270px] rounded-2xl px-4 py-2.5",
                  m.mine ? "self-end rounded-br-sm bg-[#dfe5ff] text-brand-navy" : "self-start rounded-bl-sm bg-card",
                )}
              >
                {m.text[lang]}
              </p>
            ))}
          </div>
          <div className="mx-7 mb-7 flex items-center justify-between gap-3 rounded-[14px] bg-card py-3.5 pl-5 pr-3.5 text-muted-foreground">
            {lang === "ID" ? "Tulis balasan" : "Write a reply"}
            <span className="rounded-[10px] bg-brand-blue px-4 py-2 font-semibold text-white">{lang === "ID" ? "Kirim" : "Send"}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
